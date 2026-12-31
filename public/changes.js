// Red dots for updated numbers (since Dec. 23, 2026, approved from the mockup). When new outside data changes a number a
// page shows, a dot leads from the menu to the profile's score card or fact and its tab to a small "Updated" chip on the
// figure. Only a change in the number as displayed counts (after rounding); our own code or rule edits never do, because
// the job compares the same formulas on both days. scripts/build-changes.mjs writes public/changes.json each day.
// Clearing, per browser: opening a menu page clears its dot, opening a profile tab clears that tab's (and its card's) dot and,
// after the chip has shown once, the chip. Anything unseen drops off after 14 days. When one refresh changes more than 25
// people on the same figure they get no dots of their own: the menu gets one dot and the page a single "Data refreshed" note.
export const CHANGE_DAYS=14,DIGEST_OVER=25;
// Each figure: the profile tab it shows on (card: the overview's score card, pane: the score part's row, fact: the
// overview's money box), the menu pages it also puts a dot on, and what the digest note calls it. page: true is a
// figure for a whole page, not a person (id '*').
export const FIGURES={
  ideology:{tab:'ideology',label:'Ideology',card:'Ideology',pages:['rankings'],what:'Ideology scores'},
  word:{tab:'word',label:'Trustworthy',card:'Trustworthy',pages:['rankings'],what:'Trustworthy grades'},
  showsup:{tab:'showsup',label:'Productivity',card:'Productivity',pages:['rankings'],what:'Productivity grades'},
  attendance:{tab:'showsup',label:'Attendance',pane:'Attendance',pages:[],what:'missed-vote counts'},
  lawmaking:{tab:'showsup',label:'Bills Advanced',pane:'Bills Advanced',pages:[],what:'Bills Advanced scores'},
  across:{tab:'showsup',label:'Working Across the Aisle',pane:'Working Across the Aisle',pages:[],what:'Working Across the Aisle scores'},
  peoplefirst:{tab:'peoplefirst',label:'Working Families First',card:'Working Families First',pages:['rankings'],what:'Working Families First grades'},
  raised:{tab:'overview',label:'Raised',fact:'Raised',pages:[],what:'campaign totals raised'},
  cash:{tab:'overview',label:'Campaign Money Left',fact:'Campaign Money Left',pages:[],what:'campaign cash on hand'},
  spent:{tab:'overview',label:'Spent',fact:'Spent',pages:[],what:'campaign totals spent'},
  ratings:{tab:'ideology',label:'Group ratings',pages:['ratinggroups'],what:'interest-group ratings'},
  newtrades:{tab:'unbought',label:'Newly reported trades',pages:['stocks'],what:'newly reported stock trades'},
  trackers:{page:true,pages:['trackers'],what:'tracker numbers'}
};
export const NAV_PAGES=['home','rankings','stocks','trackers','ratinggroups'];
const n=v=>Number(v).toLocaleString('en-US');
const pct1=v=>`${Number(v).toFixed(1)}%`;
const signed=v=>`${v>0?'+':v<0?'−':''}${Math.abs(Math.round(v))}`;
export const profileAmount=v=>v==null?null:Math.abs(v)>=1e6?'$'+(v/1e6).toFixed(2)+'M':'$'+Math.round(v).toLocaleString('en-US');
// What a profile shows for the tracked score figures, from the page's own scoring result (public/scoring.js six):
// {figure: {key, text}}. "key" is the displayed number after rounding; a change in it is a change a visitor can see.
export function scoreFigures(x){
  const out={},put=(k,text)=>{if(text!=null)out[k]={key:text,text};};
  if(x?.ideology?.lean!=null)put('ideology',signed(x.ideology.lean));
  for(const k of ['word','showsup','peoplefirst'])if(x?.[k]?.pct!=null)put(k,pct1(x[k].pct));
  for(const p of x?.showsup?.parts||[])if(p.value!=null&&FIGURES[p.key])put(p.key,p.key==='attendance'?String(p.note).replace(/ votes missed/,''):pct1(p.value));
  return out;
}
// The campaign boxes (Raised, Campaign Money Left, Spent) as the profile shows them.
export function moneyFigures(camp){
  const out={};if(!camp||camp.missing)return out;
  for(const [k,v] of [['raised',camp.receipts],['cash',camp.cash],['spent',camp.disbursements]]){const t=profileAmount(v);if(t)out[k]={key:t,text:t};}
  return out;
}
// The interest-group ratings a profile shows: {figure:'ratings', key, text, map:{group:{org,score}}}.
export function ratingFigures(list){
  const rows=(list||[]).filter(r=>r&&r.group&&Number.isFinite(Number(r.score)));if(!rows.length)return {};
  const map=Object.fromEntries(rows.map(r=>[r.group,{org:r.org||r.group,score:Number(r.score)}])),key=Object.keys(map).sort().map(g=>`${g}:${map[g].score}`).join(',');
  return {ratings:{key,text:`${rows.length} ratings`,map}};
}
export const tradeFigures=list=>Array.isArray(list)&&list.length?{newtrades:{key:String(list.length),text:`${list.length} ${list.length===1?'trade':'trades'}`}}:{};
const ratingsDiff=(a,b)=>{
  const ch=[];for(const g of new Set([...Object.keys(a.map||{}),...Object.keys(b.map||{})])){const x=a.map?.[g],y=b.map?.[g];if(x?.score!==y?.score)ch.push([(y||x).org,x?.score,y?.score]);}
  const fmt=(i)=>ch.slice(0,3).map(([o,...s])=>`${o} ${s[i]==null?'none':s[i]}`).join(', ')+(ch.length>3?` +${ch.length-3} more`:'');
  return {from:fmt(0),to:fmt(1)};
};
// Today's changes against the last snapshot: [{id,key,tab,from,to}]. A person or figure with no earlier value is new, not changed.
export function diffValues(prev,next){
  const out=[];
  for(const [id,rec] of Object.entries(next||{}))for(const [key,v] of Object.entries(rec)){
    const o=prev?.[id]?.[key];if(!o||o.key===v.key||!FIGURES[key])continue;
    const d=key==='ratings'?ratingsDiff(o,v):{from:o.text,to:v.text};
    out.push({id,key,tab:FIGURES[key].tab??null,...d});
  }
  return out;
}
// The log kept in public/changes.json: today's changes added, entries older than CHANGE_DAYS dropped. A figure that changes
// again inside the window keeps its first "from"; if it is back where it started the entry goes.
export function mergeLog(entries,fresh,at){
  const day=at.slice(0,10),kept=(entries||[]).filter(e=>daysBetween(e.date,day)<CHANGE_DAYS),by=new Map(kept.map(e=>[e.id+'|'+e.key,e]));
  for(const f of fresh){
    const k=f.id+'|'+f.key,old=by.get(k);
    if(old){if(old.from===f.to)by.delete(k);else by.set(k,{...old,to:f.to,at,date:day});}
    else by.set(k,{...f,at,date:day});
  }
  return [...by.values()].sort((a,b)=>a.at<b.at?1:a.at>b.at?-1:a.id.localeCompare(b.id)||a.key.localeCompare(b.key));
}
export const daysBetween=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/864e5);
// Entries still showing on a day: each person's own, the digests (a figure that changed for more than DIGEST_OVER people in
// one refresh) and the whole-page ones.
export function activeChanges(file,today){
  const list=(file?.entries||[]).filter(e=>e.date<=today&&daysBetween(e.date,today)<CHANGE_DAYS&&FIGURES[e.key]),pages=list.filter(e=>FIGURES[e.key].page),own=list.filter(e=>!FIGURES[e.key].page);
  const batch=new Map();for(const e of own){const k=e.key+'|'+e.date;batch.set(k,(batch.get(k)||0)+1);}
  const big=e=>batch.get(e.key+'|'+e.date)>DIGEST_OVER;
  const digests=[...batch].filter(([,c])=>c>DIGEST_OVER).map(([k,count])=>{const [key,date]=k.split('|');return {key,date,count,at:own.filter(e=>e.key===key&&e.date===date).reduce((m,e)=>e.at>m?e.at:m,'')};}).sort((a,b)=>a.at<b.at?1:-1);
  return {people:own.filter(e=>!big(e)),digests,pages};
}
export const isUnseen=(at,seen)=>!!at&&(!seen||at>seen);
// Everything an unseen dot on a menu page stands for: 'home' (People) takes any person's or digest's change, the others the
// figures that list them in "pages", and a whole-page figure.
export function pageChanges(act,nav){
  if(nav==='home')return [...act.people,...act.digests];
  return [...act.people,...act.digests,...act.pages].filter(e=>FIGURES[e.key].pages.includes(nav));
}
export const menuDots=(act,seen)=>Object.fromEntries(NAV_PAGES.map(p=>[p,pageChanges(act,p).some(e=>isUnseen(e.at,seen?.['nav:'+p]))]));
export const newestAt=list=>list.reduce((m,e)=>e.at>m?e.at:m,'');
// One person's unseen changes on a tab.
export const tabChanges=(act,id,tab,seen)=>act.people.filter(e=>e.id===id&&e.tab===tab&&isUnseen(e.at,seen?.[`tab:${id}:${tab}`]));
const MON=['Jan.','Feb.','March','April','May','June','July','Aug.','Sept.','Oct.','Nov.','Dec.'];
export const fmtDay=d=>`${MON[Number(d.slice(5,7))-1]} ${Number(d.slice(8,10))}`;
export const chipText=e=>`Updated ${fmtDay(e.date)}`;
// The note at the top of a menu page for its unseen changes: one line per figure and day.
export function pageNotes(act,nav,seen){
  const un=pageChanges(act,nav).filter(e=>isUnseen(e.at,seen?.['nav:'+nav])),by=new Map();
  for(const e of un){if(nav==='home'&&!e.count)continue;const k=e.key+'|'+e.date,c=by.get(k)||{key:e.key,date:e.date,count:0,to:e.to};c.count+=e.count||1;by.set(k,c);}
  return [...by.values()].map(c=>FIGURES[c.key].page?`${fmtDay(c.date)}: ${c.to||FIGURES[c.key].what+' updated'}`:digestText(c));
}
export const digestText=d=>`Data refreshed ${fmtDay(d.date)}: ${d.count===1?'1 member\'s':n(d.count)+' members\''} ${FIGURES[d.key].what} changed.`;
