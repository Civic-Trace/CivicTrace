// Saves what the site knew about people being taken off it, before scripts/remove-people.mjs deletes it: one file a person in
// archive/not-returning-<date>/<id>.json (their entry in every data file, and their per-person files), and their portrait.
// Nothing reads archive/: no job, test or page loads it, and the roster check ignores it. To bring someone back, copy their entries
// from their file to the data files they came from. Written from a git ref, so it can run after the removal:
//   node scripts/archive-removed.mjs --ref origin/main --date 2026-12-31 --removed-on 2026-12-31
import fs from 'node:fs';
import path from 'node:path';
import {execSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const arg=(k,d)=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:d;};
const ref=arg('--ref','HEAD'),date=arg('--date'),on=arg('--removed-on',date);
if(!date){console.error('--date is required');process.exit(1);}
const git=(c,o={})=>execSync(`git -C ${ROOT} ${c}`,{maxBuffer:1<<30,stdio:['ignore','pipe','ignore'],...o});
const show=f=>{try{return git(`show ${ref}:${f}`);}catch{return null;}};
const removed=JSON.parse(fs.readFileSync(path.join(ROOT,'data/removed.json'),'utf8')).people.filter(p=>p.removedOn===on);
const ids=new Set(removed.map(p=>p.id)),bios=new Set(removed.map(p=>p.bioguide).filter(Boolean));
const out=Object.fromEntries(removed.map(p=>[p.id,{removed:p,files:{},perPerson:{}}]));
const put=(id,f,v)=>{(out[id].files[f]||=[]).push(v);};
const files=['public','data'].flatMap(d=>git(`ls-tree --name-only ${ref} ${d}/`).toString().split('\n').filter(f=>f.endsWith('.json')));
for(const f of files){
  const t=show(f);if(!t||t.length>60e6)continue;let j;try{j=JSON.parse(t);}catch{continue;}
  if(f==='public/research.json'){
    for(const l of ['members','cands'])for(const p of j[l]||[])if(ids.has(p.id))put(p.id,`${f}#${l}`,p);
    for(const l of ['votes','hvotes'])for(const v of j[l]||[])for(const k of Object.keys(v.pos||{}))if(ids.has(k))put(k,`${f}#${l}`,{vote:v.id,pos:v.pos[k]});
    for(const l of ['people','listed'])for(const [k,v] of Object.entries(j.bundled?.[l]||{}))if(ids.has(k))put(k,`${f}#bundled.${l}`,v);
    continue;
  }
  const people=j.people;
  if(people&&!Array.isArray(people)){for(const [k,v] of Object.entries(people))if(ids.has(k)||bios.has(k))put(ids.has(k)?k:removed.find(p=>p.bioguide===k).id,`${f}#people`,v);}
  else if(Array.isArray(people)){for(const p of people)if(ids.has(p.id))put(p.id,`${f}#people`,p);}
  for(const l of ['members','senators'])for(const m of Array.isArray(j[l])?j[l]:[])if(ids.has(m?.id))put(m.id,`${f}#${l}`,m);
  for(const e of Array.isArray(j.items)?j.items:[])for(const k of [e.id,...(e.ids||[])])if(ids.has(k))put(k,`${f}#items`,e);
  for(const e of Array.isArray(j.entries)?j.entries:[])for(const k of Object.keys(e.scores||{}))if(ids.has(k))put(k,`${f}#entries`,{date:e.date||e.at||null,scores:e.scores[k]});
}
// Per-person files and the portrait.
const dirs=[['public/question-evidence','bio'],['data/campaign-text'],['public/promises'],['public/state-records'],['data/state-records'],['data/fact-checks'],['data/pulse-statements'],['data/record-statements']];
const dest=path.join(ROOT,'archive',`not-returning-${date}`);fs.mkdirSync(path.join(dest,'portraits'),{recursive:true});
for(const p of removed){
  for(const [d,by] of dirs){const f=`${d}/${by==='bio'?p.bioguide:p.id}.json`;const t=p.id&&(by!=='bio'||p.bioguide)?show(f):null;if(t)try{out[p.id].perPerson[f]=JSON.parse(t);}catch{}}
  try{fs.writeFileSync(path.join(dest,'portraits',`${p.id}.webp`),git(`show ${ref}:public/portraits/${p.id}.webp`));}catch{}
  fs.writeFileSync(path.join(dest,`${p.id}.json`),JSON.stringify({about:`${p.name}: everything the site held on them before they were taken off on ${on} (${p.why}). Nothing reads this folder.`,...out[p.id]}));
}
fs.writeFileSync(path.join(dest,'README.md'),`# Not returning in the 120th Congress (${date})\n\nOne file per person (${removed.length}): their entry in every data file and their per-person files as they were the day before scripts/remove-people.mjs took them off the site, and their portrait in portraits/. Nothing in the site, the refresh jobs, the tests or the roster check reads this folder. To bring someone back: copy their entries back into the files named in their file, and take them out of data/removed.json.\n`);
console.log(`Archived ${removed.length} people to ${path.relative(ROOT,dest)}`);
