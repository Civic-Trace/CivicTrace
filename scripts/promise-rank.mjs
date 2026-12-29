// Who to read next for promises (used by the nightly pledge task; npm run promises:rank).
// Ranks people with unread saved text by first-person promise wording ("I will", "I'll", "I pledge", "I support", "I oppose"...)
// divided by promises already found, so people with a lot of wording and few pledges tagged come first. The count only sets the
// order: nobody is marked read because of it. Needs data/score-coverage.json (node scripts/score-coverage.mjs).
//   node scripts/promise-rank.mjs [--limit 10]
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {pendingDocs,STATE} from './find-promises-ai.mjs';
import {gaps,load} from './trust-gaps.mjs';

const WORDING=/\b(I will|I'll|I’ll|I’m going to|I'm going to|I pledge|I promise|I won’t|I won't|I support|I oppose|I am committed to|I'm committed to)\b/;
// How many different promise-sounding sentences a text has (sentences of 30 to 700 characters, not code).
export function promiseWording(texts,seen=new Set()){
  let n=0;
  for(const text of texts)for(const s of String(text).split(/(?<=[.!?])\s+|\n+/)){
    const t=s.trim();
    if(t.length>=30&&t.length<=700&&!/[{};]|createElement/.test(t)&&WORDING.test(t)&&!seen.has(t)){seen.add(t);n++;}
  }
  return n;
}
// Higher is better: much wording, few promises found so far (people who could reach a grade come first, then this).
export const rankScore=(wording,found)=>wording/((found||0)+2);

// People who could get to the 7 decided promises a grade needs come first: decided now plus about 3 in 10 of the promise-sounding
// sentences (most are vague or already tagged). 1 = could reach it, 0 = unlikely from one read.
export const reachable=x=>x.decided+0.3*x.wording>=7?1:0;

export function rank({limit=10}={}){
  const state=JSON.parse(fs.readFileSync(STATE,'utf8')),d=load();
  d.finder=state;d.pendingOf=(id,s)=>pendingDocs(id,s,{campaign:true}).length;
  const rows=gaps(d).filter(r=>r.next==='read'&&r.needPromises>0);
  return rows.map(r=>{const docs=pendingDocs(r.id,state,{campaign:true});return {id:r.id,wording:promiseWording(docs.map(x=>x.text)),found:r.found,decided:r.decided,need:r.needPromises,docs:docs.length};})
    .filter(x=>x.docs>0&&x.wording>=5).map(x=>({...x,reach:reachable(x)}))
    .sort((a,b)=>b.reach-a.reach||rankScore(b.wording,b.found)-rankScore(a.wording,a.found)).slice(0,limit);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const i=process.argv.indexOf('--limit'),limit=i>0?Number(process.argv[i+1])||10:10;
  const top=rank({limit});
  console.log(`Read next (${top.length}): promise wording, promises found, decided, still needed`);
  for(const x of top)console.log(`${x.id}\twording ${x.wording}\tfound ${x.found}\tdecided ${x.decided}\tneed ${x.need}\tdocs ${x.docs}`);
}
