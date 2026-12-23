// Red dots for updated numbers (since Dec. 23, 2026, approved from the mockup). When new outside data changes a number a
// profile shows, a dot leads from the menu (People) to the profile's score card and tab to a small "Updated" chip on the
// figure. Only a change in the number as displayed counts (after rounding); our own code or rule edits never do, because
// the job compares the same formulas on both days. scripts/build-changes.mjs writes public/changes.json each day.
// Clearing, per browser: opening People clears the menu dot, opening a score tab clears that tab's (and its card's) dot and,
// after the chip has shown once, the chip. Anything unseen drops off after 14 days. When one refresh changes more than 25
// people on the same figure they get no dots of their own: People gets one dot and a single "Data refreshed" note.
import {showingUpComponent,getItDoneComponent} from './integrity.js';
export const CHANGE_DAYS=14,DIGEST_OVER=25;
export const FIGURES={
  attendance:{tab:'showsup',label:'Attendance',what:'missed-vote counts',pane:'Attendance'},
  lawmaking:{tab:'showsup',label:'Lawmaking',what:'shares of bills that advanced',pane:'Lawmaking'}
};
const n=v=>Number(v).toLocaleString('en-US');
// What each profile shows today for the tracked figures, from the files the page loads: {id: {attendance:{key,text}, lawmaking:{key,text}}}.
// "key" is the displayed number after rounding; a change in it is a change a visitor can see.
export function trackedValues(attendance,getItDone){
  const out={};
  const ids=new Set([...Object.keys(attendance?.people||{}),...Object.keys(getItDone?.people||{})]);
  for(const id of ids){
    const rec={},p={id};
    const a=showingUpComponent(p,attendance);
    if(a.complete)rec.attendance={key:`${a.missed}|${a.rate.toFixed(1)}`,text:`${n(a.missed)} of ${n(a.votes)} (${a.rate.toFixed(1)}%)`};
    const g=getItDoneComponent(p,getItDone);
    if(g.complete)rec.lawmaking={key:(g.rate*100).toFixed(1),text:`${(g.rate*100).toFixed(1)}% of bills advanced`};
    if(Object.keys(rec).length)out[id]=rec;
  }
  return out;
}
// Today's changes against the last snapshot: [{id,key,from,to}]. A person or figure with no earlier value is new, not changed.
export function diffValues(prev,next){
  const out=[];
  for(const [id,rec] of Object.entries(next||{}))for(const [key,v] of Object.entries(rec)){
    const o=prev?.[id]?.[key];if(!o||o.key===v.key)continue;
    out.push({id,key,tab:FIGURES[key].tab,from:o.text,to:v.text});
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
  return [...by.values()].sort((a,b)=>a.at<b.at?1:a.at>b.at?-1:a.id.localeCompare(b.id));
}
export const daysBetween=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/864e5);
// Entries still showing on a day, split into each person's own and the digests (a figure that changed for more than
// DIGEST_OVER people in one refresh).
export function activeChanges(file,today){
  const list=(file?.entries||[]).filter(e=>e.date<=today&&daysBetween(e.date,today)<CHANGE_DAYS&&FIGURES[e.key]);
  const batch=new Map();for(const e of list){const k=e.key+'|'+e.date;batch.set(k,(batch.get(k)||0)+1);}
  const big=e=>batch.get(e.key+'|'+e.date)>DIGEST_OVER;
  const digests=[...batch].filter(([,c])=>c>DIGEST_OVER).map(([k,count])=>{const [key,date]=k.split('|');return {key,date,count,at:list.filter(e=>e.key===key&&e.date===date).reduce((m,e)=>e.at>m?e.at:m,'')};}).sort((a,b)=>a.at<b.at?1:-1);
  return {people:list.filter(e=>!big(e)),digests};
}
export const isUnseen=(at,seen)=>!!at&&(!seen||at>seen);
// The People menu's dot: any unseen change, a person's or a digest's.
export const menuDot=(act,seen)=>[...act.people,...act.digests].some(e=>isUnseen(e.at,seen?.['nav:people']));
// One person's unseen changes on a tab.
export const tabChanges=(act,id,tab,seen)=>act.people.filter(e=>e.id===id&&e.tab===tab&&isUnseen(e.at,seen?.[`tab:${id}:${tab}`]));
export const digestText=d=>`Data refreshed ${fmtDay(d.date)}: ${n(d.count)} members' ${FIGURES[d.key].what} changed.`;
const MON=['Jan.','Feb.','March','April','May','June','July','Aug.','Sept.','Oct.','Nov.','Dec.'];
export const fmtDay=d=>`${MON[Number(d.slice(5,7))-1]} ${Number(d.slice(8,10))}`;
export const chipText=e=>`Updated ${fmtDay(e.date)}`;
