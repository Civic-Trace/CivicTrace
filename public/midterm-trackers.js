// The tracker cards on the Super PACs page (approved 2026-11-26): the share of the candidates a tracker's super PACs
// backed who won, and how it compares with the election before (two years earlier). The numbers come from public/midterm-trackers.json
// (scripts/build-midterm-trackers.mjs); public/app.js draws the cards.

// A share from fewer candidates than this says "Too few candidates to say" instead (approved 2026-11-26).
export const MIN_CANDIDATES=5;
// For a lobby without its own super PACs, a super PAC counts as backing its candidates once it gave this much.
export const FUNDED_CUTOFF=100000;
// The share of the candidates they backed who won, of those whose race is called: {pct, n, open, few}, or null when
// none is. few: under MIN_CANDIDATES, so not shown as a share.
export function winShare(x,min=MIN_CANDIDATES){
  const s=x?.supported,n=(s?.n||0)-(s?.open||0);
  return n>0?{pct:Math.round(100*s.won/n),n,open:s.open||0,few:n<min}:null;
}
// This election's share against the one before: {dir: 'up' | 'down' | 'same' | 'new' | 'few', delta (percentage points, for
// up, down and same), text}, or null when there's
// nothing to compare (no election before, or too few candidates now). before: the earlier share; hadBefore: the tracker
// had super PAC money in that election (so no share then means too few candidates, not none).
export function versus(now,before,prevYear,hadBefore=!!before){
  if(!now||now.few||!prevYear)return null;
  if(!before||before.few)return hadBefore?{dir:'few',text:`Too few candidates in ${prevYear} to compare`}:{dir:'new',text:`New this election: none in ${prevYear}`};
  const delta=now.pct-before.pct;
  if(delta>0)return {dir:'up',delta,text:`Up from ${before.pct}% in ${prevYear}`};
  if(delta<0)return {dir:'down',delta,text:`Down from ${before.pct}% in ${prevYear}`};
  return {dir:'same',delta:0,text:`Same as ${prevYear} (${before.pct}%)`};
}
// The elections to offer: those with any tracker super PAC money, newest first.
export const electionYears=d=>Object.keys(d?.years||{}).filter(y=>Object.keys(d.years[y].trackers||{}).length).map(Number).sort((a,b)=>b-a);
// The election before one in the file (with or without money), for the comparison.
export const prevElection=(d,year)=>{const all=Object.keys(d?.years||{}).map(Number).sort((a,b)=>b-a);return all[all.indexOf(Number(year))+1]??null;};
// The arrow's color (approved 2026-11-26): greener the more the share went up, redder the more it went down, from a
// light tint at 1 point to the full color at TREND_FULL points or more. A CSS color for the arrow and its label.
export const TREND_FULL=30;
export function trendColor(delta,vars={}){
  if(!delta)return null;
  const {good='--good',crit='--crit',mid='--ink-2'}=vars;
  const k=Math.round(35+65*Math.min(1,Math.abs(delta)/TREND_FULL));
  return `color-mix(in oklab, var(${delta>0?good:crit}) ${k}%, var(${mid}))`;
}
// Points as the label under the arrow shows them: "+12 pts", "−35 pts".
export const trendPoints=delta=>`${delta>0?'+':'−'}${Math.abs(delta)} pt${Math.abs(delta)===1?'':'s'}`;
// Whether a tracker had any super PAC money in an election: its own super PACs spent, or its companies gave.
export const hadMoney=x=>!!x&&((x.for||0)+(x.against||0)+(x.gave||0)>0);
// The orders a reader can pick for the cards (approved 2026-11-27).
export const SORTS=[['az','A to Z'],['increase','Biggest increase'],['decline','Biggest decline'],['most','Highest % won'],['least','Lowest % won'],['money','Most money'],['little','Least money']];
// The trackers in the order picked, for one election (Y: its trackers; P: the election before's). By the arrow's points,
// the share who won (not one from too few candidates) or the money the bars show (spent, or a funded tracker's share).
// A card without that number goes after the others; ties and those go A to Z.
export function orderTrackers(trackers,Y,P,how='az'){
  const az=(a,b)=>a.name.localeCompare(b.name);
  if(!SORTS.some(([k])=>k===how)||how==='az')return [...trackers].sort(az);
  const val=t=>{const x=Y?.[t.key];if(!hadMoney(x))return null;const w=winShare(x);
    if(how==='increase'||how==='decline'){const v=versus(w,P?winShare(P[t.key]):null,'before',hadMoney(P?.[t.key]));return typeof v?.delta==='number'?v.delta:null;}
    if(how==='most'||how==='least')return w&&!w.few?w.pct:null;
    return (x.for||0)+(x.against||0);};
  const dir=['decline','least','little'].includes(how)?1:-1;
  return [...trackers].sort((a,b)=>{const x=val(a),y=val(b);if(x==null&&y==null)return az(a,b);if(x==null)return 1;if(y==null)return -1;return dir*(x-y)||az(a,b);});
}
// Names the FEC files under initials, as people know them.
export const SUPER_PAC_NAMES={C00571703:'Senate Leadership Fund',C00504530:'Congressional Leadership Fund',C00495028:'House Majority PAC',
  C00484642:'Senate Majority PAC',C00865444:'WinSenate',C00892471:'MAGA Inc.',C00825851:'Make America Great Again Inc.',
  C00687103:'Americans for Prosperity Action',C00799031:'United Democracy Project',C00669259:'Future Forward PAC',C00492140:'American Bridge 21st Century',
  C00710848:'DMFI PAC',C00528554:'RJC Victory Fund',C00936724:'Elect Chicago Women',C00935049:'Affordable Chicago Now'};

// ---------- A tracker over the years (approved 2026-12-23, Option D of the mockup) ----------
// The share of the candidates a tracker's super PACs opposed who lost, of those whose race is called: {pct, n, lost, open, few},
// or null when none is (or the file has no list yet). The list is x.opposed: [[name, profile, party, seat, dollars, elections, won]].
export function lossShare(x,min=MIN_CANDIDATES){
  const o=x?.opposed;if(!Array.isArray(o))return null;
  const open=o.filter(c=>c[6]==null).length,n=o.length-open,lost=o.filter(c=>c[6]===0).length;
  return n>0?{pct:Math.round(100*lost/n),n,lost,open,few:n<min}:null;
}
// One tracker in every election in the file, oldest first: [{year, results, through, money, backed (winShare), opposed (lossShare)}].
// backed and opposed are null when nobody was backed or opposed with a race called; few: under MIN_CANDIDATES, never drawn as a share.
export function trackerSeries(d,key){
  return Object.keys(d?.years||{}).map(Number).sort((a,b)=>a-b).map(year=>{
    const Y=d.years[year],x=Y.trackers?.[key];
    return {year,results:Y.results||null,allCalled:!!Y.allCalled,through:Y.through||null,money:hadMoney(x),gave:x?.kind==='funded'?x.gave||0:null,backed:winShare(x)&&{...winShare(x),won:x.supported.won},opposed:lossShare(x)};});
}
// How one side's share compares with the election before, as the cards say it (versus): {dir,delta,text} or null.
export function seriesChange(series,i,side){
  const now=series[i]?.[side],before=i>0?series[i-1]?.[side]:null,prev=series[i-1];
  if(!prev)return null;
  return versus(now,before,prev.year,prev.money);
}
// A gift total as the page says it: $80.5K, $1.2M.
const gaveText=v=>v>=1e6?'$'+(v/1e6).toFixed(1).replace(/\.0$/,'')+'M':v>=1e3?'$'+(v/1e3).toFixed(1).replace(/\.0$/,'')+'K':'$'+Math.round(v);
export {gaveText};
// The lines of a year's hover card, each a list of [text, delta]: both shares, each with its change from the election before.
// delta (points) is set on the arrow and its points only, so the page can color them (trendColor).
export function yearTipLines(series,i){
  const r=series[i],part=(side,label)=>{const w=r[side];
    if(!r.money)return [[`${label}: no super PAC money that year`]];
    if(!w)return [[side==='backed'&&r.gave>0?`${label}: none (it gave ${gaveText(r.gave)} to super PACs, but none got ${gaveText(FUNDED_CUTOFF)} or more)`:`${label}: none with a race called`]];
    if(w.few)return [[`${label}: too few candidates to say (${w.n})`]];
    const head=`${w.pct}% ${label} (${side==='backed'?w.won:w.lost} of ${w.n})`;
    const v=seriesChange(series,i,side);
    if(!v)return [[head]];
    if(v.dir==='up'||v.dir==='down')return [[head+' · '],[`${v.dir==='up'?'▲ +':'▼ −'}${Math.abs(v.delta)} pt${Math.abs(v.delta)===1?'':'s'}`,v.delta],[` from ${series[i-1][side].pct}% in ${series[i-1].year}`]];
    return [[head+' · '+(v.dir==='same'?`same as ${series[i-1].year}`:v.text.charAt(0).toLowerCase()+v.text.slice(1))]];};
  return [[[`${r.year}${r.results==='site'?(r.allCalled?' (every race called)':' (race calls, not official)'):''}`]],part('backed','Backed won'),part('opposed','Opposed lost')];
}
// The same hover as structured data for the card: {year, calls (the site's own race calls, not official), blocks: [{side, label, pct, count, n,
// change: {dir, delta, from, fromYear, text} | null, note}]}. A side with nothing to show carries only a note.
export function yearTipCard(series,i){
  const r=series[i],block=(side,label)=>{const w=r[side],b={side,label};
    if(!r.money){b.note='No super PAC money that year';return b;}
    if(!w){b.note=side==='backed'&&r.gave>0?`None (it gave ${gaveText(r.gave)} to super PACs, but none got ${gaveText(FUNDED_CUTOFF)} or more)`:'None with a race called';return b;}
    if(w.few){b.note=`Too few candidates to say (${w.n})`;return b;}
    b.pct=w.pct;b.n=w.n;b.count=`${side==='backed'?w.won:w.lost} of ${w.n}`;
    const v=seriesChange(series,i,side);
    if(v&&(v.dir==='up'||v.dir==='down'))b.change={dir:v.dir,delta:v.delta,from:series[i-1][side].pct,fromYear:series[i-1].year};
    else if(v)b.change={dir:v.dir,text:v.dir==='same'?`Same as ${series[i-1].year}`:v.text,fromYear:series[i-1].year};
    return b;};
  return {year:r.year,calls:r.results==='site'&&!r.allCalled,allCalled:r.results==='site'&&!!r.allCalled,blocks:[block('backed','Backed won'),block('opposed','Opposed lost')]};
}
// The same as plain text, one line each.
export const yearTip=(series,i)=>yearTipLines(series,i).map(l=>l.map(x=>x[0]).join('')).join('\n');
