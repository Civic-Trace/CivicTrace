// One card at the bottom of every sitting member's Overview (Dec. 30, 2026, the owner's call), with a Score side switch between its two charts:
//   Lobby Money vs Voting Record  one lobby at a time, everyone in the member's chamber as a dot: across, what that lobby gave
//                                 their campaigns; up, how much they back its side (the lobby's own rating group, or for the
//                                 Pro-Israel Lobby our own question points, at least 5 of them).
//   Lobby Money vs Rating Groups  the same chart against any rating group that scores most of Congress.
// (They were two cards until the switch replaced them; the code still keeps a state per side.)
// The dividing line across is the median of the chamber's members who took any money from that lobby in that period (the same
// median the Tracking Lobby Money card colors against); the right edge is the most any of them got. The dollar scale runs from
// $0 to that top amount, stretched (square root) so small amounts spread out, so the squares are not equal. A member with no
// score, or whose money isn't read yet, gets no dot: unknown is never 0. Shown, not graded; nothing here feeds a score.

export const MIN_OWN_POINTS=5;
// When a group rates someone in two years, the newer one is used (a year may read "2025" or "119th Congress"; a rating with no
// year never beats one with a year). Returns true when `b` should replace `a`.
const yearNum=r=>{const t=String(r?.year??''),c=/(\d{2,3})(?:st|nd|rd|th) Congress/.exec(t),y=/\b(19|20)\d{2}\b/.exec(t);return c?1789+2*(Number(c[1])-1):y?Number(y[0]):-1;};
export const ratingNewer=(a,b)=>yearNum(b)>yearNum(a);
// Who took any, the median of them, and the most: values are one chamber's members' amounts (null or 0 are left out).
export const positiveStats=values=>{const v=(values||[]).filter(x=>x>0).sort((a,b)=>a-b),n=v.length;return n?{m:n%2?v[(n-1)/2]:(v[n/2-1]+v[n/2])/2,max:v[n-1],n}:null;};

export const PERIODS=[['career','Career total'],['five','Last 5 years'],['cycle','2026 Midterm election']];
export const PERIOD_PHRASE={career:'their career',five:'the last 5 years',cycle:'the 2026 midterm election'};
// The four lobbies a chart can be drawn for today, in the card's order. rec: where its "backs its side" comes from.
export const CHART_LOBBIES={
  union:{name:'Pro-Union',icon:'👷',rec:{avg:'union'},y:'Pro-Union Record',src:"The average of the AFL-CIO's and the CWA's own 2025 scores. The International Association of Fire Fighters is left out (about two-thirds of its bills are fire-service issues), and so are NEA and NFIB (NEA gives letter grades only; NFIB speaks for small business)",top:'a higher average of the AFL-CIO and CWA scores'},
  environment:{name:'Pro-Environment',icon:'🌳',rec:{avg:'environment'},y:'Pro-Environment Record',src:'The average of the League of Conservation Voters (2025), Center Action Fund (119th Congress) and American Energy Alliance (2025-2026) scores. American Energy Alliance rates the other way, so its score is flipped (100 minus its score)',top:'a higher average of those scores'},
  aipac:{name:'Pro-Israel',icon:'🇮🇱',rec:{own:'support-israel'},y:'Pro-Israel Record',src:'Our own points, not a group rating: votes and bills on "Should the U.S. keep supporting Israel?" (needs at least 5 points)',top:"backed the lobby's side on our points"},
  crypto:{name:'Crypto',icon:'🤑',rec:{avg:'crypto'},y:'Crypto Record',src:"Stand With Crypto's 2026 score (its own mix of votes and statements; method not published). It is the only crypto group with a number for almost every member, so this is its score alone",top:'rated highest by Stand With Crypto'}
};
// The rating groups averaged into each lobby's Voting Record (flip: the group rates the other way, so its score is 100 minus itself).
export const RECORD_GROUPS={union:[{g:'aflcio',n:'AFL-CIO'},{g:'cwa',n:'CWA'}],environment:[{g:'lcv',n:'LCV'},{g:'centeraction',n:'Center Action Fund'},{g:'aea',n:'American Energy Alliance',flip:true}],crypto:[{g:'standwithcrypto',n:'Stand With Crypto'}]};
export function averageRecord(lobby,scoreOf){const parts=[];for(const d of RECORD_GROUPS[lobby]||[]){const v=scoreOf(d.g);if(v==null||!Number.isFinite(Number(v)))continue;const x=d.flip?100-Number(v):Number(v);parts.push({org:d.n,score:Math.round(x),flip:!!d.flip});}
  return parts.length?{score:Math.round(parts.reduce((a,p)=>a+p.score,0)/parts.length),n:parts.length,parts}:null;}
export const CHART_KEYS=Object.keys(CHART_LOBBIES);
export const WAITING_LOBBIES=['Big Pharma','Insurers + PBMs','Big Oil','Big Tech + AI','Big Defense','Wall Street','Real Estate','Pro-Peace'];
// The group card opens on a different group than the first card where a sensible one exists.
export const DEFAULT_GROUP={union:'iaff',environment:'centeraction',aipac:'niac',crypto:'standwithcrypto'};
// What to know about a group before reading its chart (only where the group needs one).
// A group whose high score points AGAINST a lobby's side (NIAC Action scores restraint on Iran and a few arms-to-Israel votes), so
// the card says which way up points instead of leaving it to the reader.
export const OPPOSES_LOBBY={aipac:['niac']};
const opposes=(lobby,group)=>(OPPOSES_LOBBY[lobby]||[]).includes(group);
export const GROUP_NOTES={
  niac:"NIAC Action scores restraint on Iran (war powers resolutions, diplomacy) plus a few Israel arms votes: a HIGH score means they voted or cosponsored against war with Iran and for blocking weapons to Israel. It points AGAINST the Pro-Israel Lobby's usual side, so top is less aligned with this lobby. Its scorecard is mostly about Iran, not all of Israel policy.",
  iaff:"The firefighters' own scorecard, not a union-vs-business tally. About two-thirds of its bills are fire-service issues, and it may include bills that never had a vote; 33 of 47 Senate Republicans score 100.",
  standwithcrypto:"Stand With Crypto's own score (a mix of votes and statements; method not published).",
  humane:"Humane World Action Fund's animal-welfare scorecard. Only a loose match for environment money."
};

import {ISSUE_ORDER} from './rating-groups.js';
export const LOBBY_ISSUE={union:'Labor',environment:'Environment',aipac:'Israel, Palestine & Iran',crypto:'Crypto & tech'};
// An icon for each issue row of the Rating Groups page (the lobby tabs' own icons where an issue is a lobby's).
export const ISSUE_EMOJI={'Overall':'⭐','Taxes & spending':'💰','Labor':'👷','Guns':'🔫','Abortion':'🤰','Environment':'🌳','Civil rights':'✊','Immigration':'🛂','Seniors':'👵','Family & religion':'⛪','Money in politics':'🗳️','Animal welfare':'🐾','Crypto & tech':'🤑','Israel, Palestine & Iran':'🇮🇱','Policing':'👮','Marijuana':'🌿','Bipartisanship':'🤝','Foreign policy':'🌎','Other':'📋'};
const LEAN_WORD={liberal:'Liberal',conservative:'Conservative',none:'Nonpartisan'};
// The rating group menu, in the Rating Groups page's issue rows (the current lobby's own issue first), each group tagged with its lean.
export function groupOptions(groups,lobby,selected){
  const first=LOBBY_ISSUE[lobby],issues=[...new Set(groups.map(g=>g.issue||'Other'))].sort((a,b)=>(a===first?-1:b===first?1:0)||((ISSUE_ORDER.indexOf(a)+1||99)-(ISSUE_ORDER.indexOf(b)+1||99)));
  return issues.map(i=>`<optgroup label="${ISSUE_EMOJI[i]||'📋'} ${esc(i.toUpperCase())}${i===first?' (THIS LOBBY)':''}">${groups.filter(g=>(g.issue||'Other')===i).map(g=>`<option value="${esc(g.key)}"${g.key===selected?' selected':''}>${esc(g.label)} · ${LEAN_WORD[g.lean]||LEAN_WORD.none}${g.flat?' (little spread)':''}</option>`).join('')}</optgroup>`).join('');
}
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const compact=n=>n>=1e6?'$'+(Math.round(n/1e5)/10)+'M':n>=1e3?'$'+(Math.round(n/100)/10)+'K':'$'+Math.round(n);
const dollars=n=>'$'+Math.round(n).toLocaleString('en-US');
const partyOf=p=>p==='D'||p==='R'?p:'I';
const last=name=>String(name||'').replace(/\b(Jr|Sr|III|II)\b\.?/g,'').trim().split(/\s+/).pop();

// One dot's place on the chart. v: dollars (0 sits in the strip on the left); st: the chamber's stats for this lobby and period.
export function geometry(S,st){
  const pad=38,W=S-pad-14,Hh=Math.round(W*(S<480?.9:.5)),IN=21,zw=26,h=Hh/2,B=pad+Hh,R=pad+W,x0=pad+IN+zw+8,x1=pad+W-IN,zx=pad+12+zw/2;
  const xm=st?x0+Math.sqrt(st.m/st.max)*(x1-x0):pad+W/2;
  const XS=v=>v<=0?zx:!st?xm:x0+Math.sqrt(Math.min(1,v/st.max))*(x1-x0);
  const Y=r=>pad+IN+(100-r)/100*(Hh-2*IN);
  return {pad,W,Hh,h,B,R,x0,x1,zx,xm,XS,Y};
}
// Everyone at about the same money and score, in the same party, becomes one bubble (the compass's way of keeping a pile readable).
export function bubbles(points,g){
  const spots=new Map();
  for(const p of points){const x=g.XS(p.money),y=g.Y(p.score),party=partyOf(p.party),k=`${Math.round(x/18)}|${Math.round(y/7)}|${party}`;
    const o=spots.get(k)||{x:0,y:0,party,n:0,first:p,list:[]};o.x+=x;o.y+=y;o.n++;o.list.push(p);spots.set(k,o);}
  return [...spots.values()].map(o=>({x:o.x/o.n,y:o.y/o.n,party:o.party,n:o.n,first:o.first,list:o.list}));
}
// The chart. points: [{id,name,party,money,score}] (only members with both); me: {id,name,party,money,score,src} or null.
let CLIPS=0;
export function chartSvg({S,st,points,me,yLabel,moneyLabel}){
  const cid=`mc-clip-${++CLIPS}`;
  const g=geometry(S,st),{pad,W,Hh,h,B,R,x1,zx,xm,XS,Y}=g,wl=xm-pad,wr=R-xm,phone=S<480;
  let s=`<rect class="cmp-q cmp-qtl" x="${pad}" y="${pad}" width="${wl}" height="${h}"/><rect class="cmp-q cmp-qtr" x="${xm}" y="${pad}" width="${wr}" height="${h}"/><rect class="cmp-q cmp-qbl" x="${pad}" y="${pad+h}" width="${wl}" height="${h}"/><rect class="cmp-q cmp-qbr" x="${xm}" y="${pad+h}" width="${wr}" height="${h}"/><path class="cmp-axis" d="M${pad} ${pad+h}H${R}M${xm} ${pad}V${B}"/><rect class="cmp-frame" x="${pad}" y="${pad}" width="${W}" height="${Hh}"/><path d="M${pad+12+26+4} ${pad}V${B}" stroke="currentColor" stroke-opacity=".18" stroke-dasharray="2 3"/>`;
  const T=(x,y,t,a)=>`<text class="cmp-lab" style="font-weight:500;font-size:10.5px" x="${x}" y="${y}" text-anchor="${a}">${t}</text>`;
  const T2=(x,y,n,w,a,bold)=>`<text class="cmp-lab" style="font-weight:${bold?700:500};font-size:10.5px" x="${x}" y="${y}" text-anchor="${a}">${n}<tspan x="${x}" dy="12" style="font-weight:500;font-size:9.5px">${w}</tspan></text>`;
  s+=T(pad+13,B+11,'$0','middle');
  if(st){
    const used=[zx,xm];
    for(const v of [1000,5000,10000,25000,50000,100000,250000,500000,1000000,2000000]){if(v>=st.max*.8)continue;const x=XS(v);if(used.some(u=>Math.abs(u-x)<(phone?100:58))||x>x1-60)continue;used.push(x);
      s+=`<path d="M${x} ${B}v4" stroke="currentColor" stroke-opacity=".4"/>`+T(x,B+11,v>=1e6?'$'+v/1e6+'M':'$'+v/1000+'K','middle');}
    s+=T2(xm,B+11,dollars(st.m),'(median)','middle',true)+T2(x1+10,B+11,compact(st.max),'(most)','end');
  }
  for(const v of [0,50,100])s+=T(pad-3,Y(v)+4,v,'end');
  if(!phone){const q=(x,y,t)=>`<text class="qlab" x="${x}" y="${y}" text-anchor="middle" opacity=".7">${t}</text>`,cl=pad+wl/2,cr=xm+wr/2;
    s+=(wl>130?q(cl,pad+h/2,'Less money · higher rating')+q(cl,pad+h*1.5,'Less money · lower rating'):'')+q(cr,pad+h/2,'More money · higher rating')+q(cr,pad+h*1.5,'More money · lower rating');}
  s+=`<text class="cmp-lab" x="${pad+W/2}" y="${B+(phone?46:40)}" text-anchor="middle">${esc(moneyLabel)} →</text><text class="cmp-lab" text-anchor="middle" transform="translate(${pad-28} ${pad+Hh/2}) rotate(-90)">${esc(yLabel)} →</text>`;
  const bub=bubbles(points,g);let dots='',counts='';
  for(const o of bub){const r=Math.min(28,4+Math.sqrt(o.n)*2.4);
    const who=o.list.slice().sort((a,b)=>b.money-a.money||String(a.name||'').localeCompare(String(b.name||''))).slice(0,8).map(p=>[p.id,p.name,p.money,p.score,p.n||0]);
    dots+=`<circle class="cmp-b cmp-${o.party}" role="${o.n===1?'link':'img'}" tabindex="0" data-n="${o.n}" data-who="${esc(JSON.stringify(who))}" cx="${o.x.toFixed(1)}" cy="${o.y.toFixed(1)}" r="${r.toFixed(1)}" fill-opacity="${o.n===1?.6:.3}" aria-label="${o.n===1?esc(o.first.name):o.n+' members'}"/>`;
    if(o.n>=10)counts+=`<text class="cmp-count" x="${o.x.toFixed(1)}" y="${(o.y+4).toFixed(1)}" text-anchor="middle">${o.n}</text>`;}
  let you='';
  if(me){const mx=XS(me.money),my=Y(me.score),lx=Math.min(Math.max(mx,pad+70),R-70),ty=my<pad+80?my+36:my-26,pc=partyOf(me.party);
    you=`<clipPath id="${cid}"><circle cx="${mx}" cy="${my}" r="17"/></clipPath><circle class="cmp-me-ring cmp-${pc}" cx="${mx}" cy="${my}" r="20"/>${me.src?`<image href="${esc(me.src)}" x="${mx-17}" y="${my-17}" width="34" height="34" preserveAspectRatio="xMidYMid slice" clip-path="url(#${cid})"/>`:`<text x="${mx}" y="${my+4}" text-anchor="middle" class="cmp-count">${esc((me.name||'?')[0])}</text>`}<text class="cmp-me-name" x="${lx}" y="${ty}" text-anchor="middle">${esc(last(me.name))} · ${dollars(me.money)}</text>`;}
  const H=B+(phone?66:58);
  return `<svg class="cmp-svg" viewBox="0 0 ${S} ${H}" width="${S}" height="${H}" role="group" aria-label="Every member of the chamber: lobby money against a score">${s}${dots}${counts}${you}</svg>`;
}

// ---- the cards ----
// ctx: {person:{id,name,party}, chamber:'S'|'H'|null, members:[{id,name,party}] (the person's chamber), amount(key,period,id): dollars or null,
//   stats(key,period): {m,max,n} or null, record(lobbyKey,id): {score,points?}|null, group(groupKey,id): score|null,
//   groups:[{key,label,flat,dem,rep}], portrait(id): image address or null}
export const cardTitle={record:'Lobby Money vs Voting Record',group:'Lobby Money vs Rating Groups'};
const SPACE='\u00a0';
function chamberWho(ch){return ch==='S'?'senators':'House members';}

export function cardState(mode,ctx){return {mode,lobby:'union',period:'five',group:DEFAULT_GROUP.union,about:false,tab:false};}

// The dots for one card: members of the chamber with both a score and a read amount.
export function pointsFor(st8,ctx){
  const key=st8.lobby,out=[];
  for(const m of ctx.members){const money=ctx.amount(key,st8.period,m.id);if(money==null)continue;
    const score=st8.mode==='record'?ctx.record(key,m.id)?.score:ctx.group(st8.group,m.id);if(score==null)continue;
    out.push({id:m.id,name:m.name,party:m.party,money,score,n:st8.mode==='record'?ctx.record(key,m.id)?.n:null});}
  return out;
}
export function meOf(st8,ctx){
  const p=ctx.person,money=ctx.amount(st8.lobby,st8.period,p.id),r=st8.mode==='record'?ctx.record(st8.lobby,p.id):{score:ctx.group(st8.group,p.id)};
  return {money,rec:r,dot:money!=null&&r?.score!=null?{id:p.id,name:p.name,party:p.party,money,score:r.score,src:ctx.portrait(p.id)}:null};
}

export function cardHTML(st8,ctx){
  const L=CHART_LOBBIES[st8.lobby],mode=st8.mode,who=esc(last(ctx.person.name)),cw=chamberWho(ctx.chamber);
  const who1=ctx.chamber==='S'?'senator':'House member',vs=mode==='record'?'how much they back its side':"any rating group's score";
  const head=`<header class="mc-h"><h3>${cardTitle[mode]}</h3><p>${ctx.chamber?`What each lobby gave ${who}'s campaigns, against ${vs}, next to every ${who1}.`:`What each lobby gave a member's campaigns, against ${vs}.`} Shown, not graded.</p></header>`;
  if(!ctx.chamber)return `<div class="mc-card" data-mc="${mode}" data-person="${esc(ctx.person.id)}"><div class="mc-top">${head}</div><div class="mc-bottom"><p class="mc-empty">${esc(ctx.noChart||`No chart: ${last(ctx.person.name)} isn't a sitting member of the House or Senate yet, so there is no chamber to compare with.`)}</p></div></div>`;
  const stt=ctx.stats(st8.lobby,st8.period),me=meOf(st8,ctx),pts=pointsFor(st8,ctx);
  const tabs=`<div class="mc-tabs" role="group" aria-label="Lobby">${CHART_KEYS.map(k=>`<button type="button" class="mc-tab${k===st8.lobby?' on':''}" data-mc-lobby="${k}" aria-pressed="${k===st8.lobby}">${CHART_LOBBIES[k].icon}${SPACE}${CHART_LOBBIES[k].name}</button>`).join('')}</div>`;
  const periods=`<div class="mc-ctl"><span class="mc-lab">Money</span><span class="mc-seg" role="group" aria-label="Money period">${PERIODS.map(([k,l])=>`<button type="button" data-mc-period="${k}" class="${k===st8.period?'on':''}" aria-pressed="${k===st8.period}">${l}</button>`).join('')}</span></div>`;
  const grp=mode==='group'?ctx.groups.find(g=>g.key===st8.group):null;
  const menu=mode==='group'?`<div class="mc-ctl"><label class="mc-lab" for="mc-g-${ctx.person.id}">Rating group</label><select class="mc-sel" id="mc-g-${ctx.person.id}" data-mc-group>${groupOptions(ctx.groups,st8.lobby,st8.group)}</select></div>`:'';
  const against=mode==='group'&&opposes(st8.lobby,st8.group),yLabel=mode==='record'?L.y:`${grp?grp.short:'Rating group'} score${against?' (high = against this lobby)':''}`;
  const moneyNum=me.money==null?'<span class="mc-n muted">not read yet</span>':`<span class="mc-n">${dollars(me.money)}</span>`;
  const how=r=>r&&r.n?`<br><span class="muted small">${r.n===1?'from 1 group':`average of ${r.n} groups`}: ${r.parts.map(p=>`${esc(p.org)} ${p.score}${p.flip?' (flipped)':''}`).join(', ')}</span>`:'';
  const scoreNum=me.rec?.score==null?'':(mode==='record'&&me.rec.points!=null?`${me.rec.score}% of ${me.rec.points} points`:`${me.rec.score} / 100`);
  const nums=`<div class="mc-nums"><span>${L.name} money, ${PERIOD_PHRASE[st8.period]}<br>${moneyNum}</span>${scoreNum?`<span>${esc(yLabel)}<br><span class="mc-n">${scoreNum}</span>${mode==='record'?how(me.rec):''}</span>`:''}</div>`;
  let wait='';
  if(me.money==null)wait=`<div class="mc-wait"><b>${L.name} money for ${PERIOD_PHRASE[st8.period]} isn't read yet</b>, so there is no dot for ${who}. It is not $0.</div>`;
  else if(me.rec?.score==null)wait=`<div class="mc-wait"><b>${mode==='record'?(me.rec&&me.rec.points!=null?`${me.rec.points} of ${MIN_OWN_POINTS} points needed`:`${who} has no ${esc(L.y)} on file`):`${esc(grp?grp.label:'This group')} has no score for ${who}`}</b>, so there is no dot for them. We don't guess.</div>`;
  const legend=`<div class="cmp-legend"><span><i class="cmp-dot cmp-D"></i>Democrats</span><span><i class="cmp-dot cmp-R"></i>Republicans</span><span><i class="cmp-dot cmp-I"></i>Independents</span></div><p class="mc-small">Compared with ${pts.length} ${cw} that have both numbers${stt?`; ${pts.filter(p=>p.money>0).length} of them took any ${L.name} money in this period and the rest are at $0`:''}. Most = the most any ${ctx.chamber==='S'?'senator':'House member'} got. Bigger bubble = more people at that spot; numbers show 10 or more. Top = ${mode==='record'?L.top:`a higher score from ${esc(grp?grp.short:'the group')}${against?', which points AGAINST this lobby':''}`}.</p>`;
  const box=(label,body,hint)=>`<details class="mc-about" data-mc-about${st8.about?' open':''}><summary><b>${label}</b>${hint?` <span class="mc-hint">${esc(hint)}</span>`:''}</summary><p>${body}</p></details>`;
  const note=mode==='record'?box('About this score',`${esc(L.src)}.${st8.lobby==='aipac'?' Votes, cosponsoring and sponsoring count; statements do not.':''}`):mode==='group'?box('About this rating',esc(GROUP_NOTES[st8.group]||(grp?.flat?`Little spread: nearly every Democrat scores about ${grp.dem} and nearly every Republican about ${grp.rep}, so the dots stack in two rows and the chart mostly shows party.`:`${grp?grp.label:'This group'}'s own scorecard.`)),against?'high score = against this lobby':grp?.flat?'little spread':''):'';
  const crypto=st8.lobby==='crypto'?' Crypto money is PAC checks only; super PAC spending (Fairshake and others) is not money the campaign took, so it is not counted.':'';
  let table='';
  if(mode==='record'){
    const rows=CHART_KEYS.map(k=>{const l=CHART_LOBBIES[k],mo=ctx.amount(k,st8.period,ctx.person.id),r=ctx.record(k,ctx.person.id);
      const score=r?.score!=null?(r.points!=null?`${r.score}% of ${r.points} points`:`${r.score} / 100${r.n>1?` <span class="muted small">(average of ${r.n})</span>`:''}`):r&&r.points!=null?`<span class="muted">${r.points} of ${MIN_OWN_POINTS} points needed</span>`:'<span class="muted">no rating</span>';
      return `<tr><td>${l.icon}${SPACE}${l.name}<br><span class="muted small">${esc(l.src)}</span></td><td class="n">${mo==null?'<span class="muted">not read yet</span>':dollars(mo)}</td><td class="n">${score}</td></tr>`;}).join('');
    table=`<div class="mc-tw"><table class="mc-rows"><thead><tr><th scope="col">${who}'s lobbies</th><th scope="col" class="n">Gave them, ${PERIOD_PHRASE[st8.period]}</th><th scope="col" class="n">Backs its side</th></tr></thead><tbody>${rows}</tbody></table></div><p class="mc-small">Not enough data to place yet:</p><div class="mc-chips">${WAITING_LOBBIES.map(w=>`<span class="mc-chip">${w}</span>`).join('')}</div>`;
  }else{
    table=`<div class="mc-tw"><table class="mc-rows"><thead><tr><th scope="col">${L.name} money, ${PERIOD_PHRASE[st8.period]}</th><th scope="col" class="n">Median (took any)</th><th scope="col" class="n">Most</th><th scope="col" class="n">Took any</th></tr></thead><tbody><tr><td>${ctx.chamber==='S'?'Senators':'House members'}</td><td class="n">${stt?dollars(stt.m):'—'}</td><td class="n">${stt?dollars(stt.max):'—'}</td><td class="n">${stt?`${stt.n} of ${ctx.members.length}`:'—'}</td></tr></tbody></table></div>`;
  }
  table=`<details class="mc-about" data-mc-tab${st8.tab?' open':''}><summary><b>${mode==='record'?`${esc(who)}'s numbers for all four lobbies`:`${esc(L.name)} money across the whole chamber`}</b></summary>${table}</details>`;
  const foot=`<p class="mc-foot"><b>Sources:</b> ${mode==='record'?esc(L.src):esc(grp?grp.label:'')+", its own scorecard (any group can be picked, whether or not it matches this lobby)"}; money from FEC bulk files.${crypto} A member with no score, or whose money isn't read yet, has no dot (unknown, never 0). The dividing lines are the median of ${cw} who took any money from this lobby in that period, and 50 on the score.</p>`;
  return `<div class="mc-card" data-mc="${mode}" data-person="${esc(ctx.person.id)}"><div class="mc-top">${head}<div class="mc-ctl"><span class="mc-lab">Score side</span><span class="mc-seg mc-side" role="group" aria-label="Score side"><button type="button" data-mc-side="record" class="${mode==='record'?'on':''}" aria-pressed="${mode==='record'}">Voting Record</button><button type="button" data-mc-side="group" class="${mode==='group'?'on':''}" aria-pressed="${mode==='group'}">Rating Group</button></span></div>${tabs}${periods}${menu}${nums}${wait}${note}</div><div class="mc-bottom"><div class="cmp-box mc-box"></div>${legend}${table}<div class="mc-caveat"><b>This chart does not show that money changed a vote.</b> Lobbies mostly give to people who already side with them.${mode==='record'?' For the union and environment ratings, nearly every Democrat scores high and nearly every Republican scores near 0, so the chart mostly shows party.':''}</div>${foot}</div></div>`;
}
// Draw the chart into a card that is already on the page (it needs the box's width).
export function drawCard(card,st8,ctx){
  const box=card.querySelector('.mc-box');if(!box||!ctx.chamber)return;
  const S=Math.max(280,Math.min(box.clientWidth||600,960)),me=meOf(st8,ctx),grp=st8.mode==='group'?ctx.groups.find(g=>g.key===st8.group):null,L=CHART_LOBBIES[st8.lobby];
  const pts=pointsFor(st8,ctx).filter(p=>!(me.dot&&p.id===me.dot.id));
  box.innerHTML=chartSvg({S,st:ctx.stats(st8.lobby,st8.period),points:pts,me:me.dot,yLabel:st8.mode==='record'?L.y:`${grp?grp.short:'Rating group'} score${opposes(st8.lobby,st8.group)?(S<480?' (high = against)':' (high = against this lobby)'):''}`,moneyLabel:S<480?`${L.name} money vs. typical`:`${L.name} money to their campaigns`});
}
// The card. host: the empty section; it keeps each card's own choices and draws again when the window changes size.
export function mountMoneyCharts(host,ctx){
  const one=cardState('record');one.mode='record';if(ctx.groups.length&&!ctx.groups.some(g=>g.key===one.group))one.group=ctx.groups[0].key;
  const states={record:one,group:one};
  const useDefault=()=>{if(one.mode==='group'&&ctx.groups.some(g=>g.key===DEFAULT_GROUP[one.lobby]))one.group=DEFAULT_GROUP[one.lobby];};
  const paint=()=>{const old=host.querySelector('[data-mc]'),tmp=document.createElement('div');tmp.innerHTML=cardHTML(one,ctx);const nu=tmp.firstElementChild;
    if(old)old.replaceWith(nu);else host.prepend(nu);drawCard(nu,one,ctx);};
  host.innerHTML='';paint();
  host.addEventListener('click',e=>{const sb=e.target.closest('[data-mc-side]'),lb=e.target.closest('[data-mc-lobby]'),pb=e.target.closest('[data-mc-period]');
    if(sb){one.mode=sb.dataset.mcSide;useDefault();paint();}
    else if(lb){one.lobby=lb.dataset.mcLobby;useDefault();paint();}
    else if(pb){one.period=pb.dataset.mcPeriod;paint();}});
  host.addEventListener('change',e=>{const sel=e.target.closest('[data-mc-group]');if(!sel)return;one.group=sel.value;paint();});
  const tip=document.createElement('div');tip.className='mc-tip';tip.hidden=true;host.appendChild(tip);
  let tipFor=null,touch=false,wasShown=false;const hide=()=>{tip.hidden=true;tipFor=null;};
  const show=c=>{let who;try{who=JSON.parse(c.dataset.who);}catch{return;}const n=+c.dataset.n,card=c.closest('[data-mc]'),st8=states[card.dataset.mc],mode=st8.mode;
    const row=w=>`<div class="mc-tip-r"><b>${esc(w[1])}</b><span>${dollars(w[2])} · score ${w[3]}${w[4]>1?` (avg of ${w[4]})`:''}</span></div>`;
    tip.innerHTML=`<div class="mc-tip-h">${n===1?(touch?'Tap again to open their profile':'Click to open their profile'):n+' members at about this spot'}</div>${who.map(row).join('')}${n>who.length?`<div class="mc-tip-m">and ${n-who.length} more</div>`:''}`;
    tip.hidden=false;tipFor=c;const hr=host.getBoundingClientRect(),cr=c.getBoundingClientRect(),tw=tip.offsetWidth;
    let x=cr.left+cr.width/2-hr.left-tw/2;x=Math.max(0,Math.min(x,hr.width-tw));let y=cr.top-hr.top-tip.offsetHeight-8;if(y<0)y=cr.bottom-hr.top+8;
    tip.style.left=x+'px';tip.style.top=y+'px';};
  host.addEventListener('mouseover',e=>{if(touch)return;const c=e.target.closest?.('.cmp-b');if(c&&host.contains(c))show(c);else hide();});
  host.addEventListener('mouseleave',()=>{if(!touch)hide();});host.addEventListener('focusin',e=>{const c=e.target.closest?.('.cmp-b');if(c)show(c);});host.addEventListener('focusout',hide);
  host.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const c=e.target.closest?.('.cmp-b');if(c&&c.dataset.n==='1'){e.preventDefault();try{location.hash=JSON.parse(c.dataset.who)[0][0];}catch{}}});
  host.addEventListener('pointerdown',e=>{touch=e.pointerType==='touch'||e.pointerType==='pen';const c=e.target.closest?.('.cmp-b');wasShown=!!c&&c===tipFor;if(!c)hide();});
  host.addEventListener('click',e=>{const c=e.target.closest?.('.cmp-b');if(!c)return;if(touch&&!wasShown){show(c);return;}if(c.dataset.n==='1'){try{location.hash=JSON.parse(c.dataset.who)[0][0];}catch{}}});
  // On the page itself, so it goes when the profile is left (the host is no longer in the page), or each visit would leave one behind.
  const outside=e=>{if(!host.isConnected){document.removeEventListener('pointerdown',outside);return;}if(!tip.hidden&&!host.contains(e.target))hide();};
  document.addEventListener('pointerdown',outside);
  let t=0;const redraw=()=>{clearTimeout(t);t=setTimeout(()=>{if(!host.isConnected){removeEventListener('resize',redraw);return;}const c=host.querySelector('[data-mc]');if(c)drawCard(c,one,ctx);},120);};
  host.addEventListener('toggle',e=>{const d=e.target.closest?.('[data-mc-about],[data-mc-tab]');if(!d)return;if(d.hasAttribute('data-mc-about'))one.about=d.open;else one.tab=d.open;},true);
  addEventListener('resize',redraw);
  return states;
}
