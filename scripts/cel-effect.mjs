// What the Center for Effective Lawmaking's scores would do to Productivity, on the real grades, without changing any:
// for every senator and House member with a grade, Bills Advanced as the site shows it today against the half-and-half
// rule in Scores/03_PRODUCTIVITY.md, and who among the candidates and members-elect without a roll-call record sat in a
// state legislature (the state files). Reads .local/cel/ (npm run cel:import first), which stays on this computer: the
// Center's content may not be used without its written permission. Writes .local/cel/effect.json; nothing is published.
//   npm run cel:effect                    the rule as written (10 bills minimum, the 118th Congress)
//   npm run cel:effect -- --min-bills 20  try another minimum
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {showsUp} from '../public/six-scores.js';
import {letter} from '../public/grades.js';
import {celPart,celCongress,blendBillsAdvanced,productivityWith,matchStateLegislator,CEL_MIN_BILLS} from '../src/cel.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8')),readIf=f=>{try{return read(f);}catch{return null;}};
export const CEL_DIR='.local/cel';

// One person's before and after. cel: that member's {congress: record} in the local file.
export function effectOf(person,files,cel,{minBills=CEL_MIN_BILLS}={}){
  const r=showsUp(person,{attendance:files.attendance,getItDone:files.getItDone,across:files.across,asOfYear:2026});
  if(r.pct==null)return null;
  const adv=r.law?.getItDone,found=celCongress(cel),part=found?celPart(found.rec,{minBills}):celPart(null);
  const blend=blendBillsAdvanced(adv?{complete:adv.complete,value:adv.value}:null,part);
  const pct=productivityWith(r.parts,blend.value);
  return {id:person.id,name:person.name,party:person.party,state:person.state,chamber:person.chamber,pct:r.pct,newPct:pct,
    letter:letter(r.pct),newLetter:letter(pct),billsAdvanced:adv?.complete?Math.round(adv.value*10)/10:null,newBillsAdvanced:blend.value==null?null:Math.round(blend.value*10)/10,
    basis:blend.basis,center:part.complete?{ratio:Math.round(part.ratio*100)/100,les:Math.round(part.les*100)/100,benchmark:Math.round(part.benchmark*100)/100,bills:part.bills,congress:found.congress}:{why:part.why}};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const i=process.argv.indexOf('--min-bills'),minBills=i>0?Number(process.argv[i+1]):CEL_MIN_BILLS;
  const celFile=readIf(`${CEL_DIR}/cel-scores.json`);
  if(!celFile){console.log(`No ${CEL_DIR}/cel-scores.json. Run npm run cel:import first.`);process.exit(1);}
  const files={attendance:read('public/attendance.json'),getItDone:read('public/get-it-done.json'),across:read('public/across.json')};
  const site=[...read('public/house.json').members.map(m=>({...m,chamber:'H'})),...read('public/senate.json').senators.map(m=>({...m,chamber:'S'}))];
  const rows=site.map(p=>effectOf(p,files,celFile.members[p.bioguide],{minBills})).filter(Boolean);
  const withCenter=rows.filter(r=>r.basis==='both'||r.basis==='center'),changed=rows.filter(r=>r.letter!==r.newLetter);
  const ds=withCenter.map(r=>r.newPct-r.pct).sort((a,b)=>a-b),q=x=>ds[Math.floor(x*(ds.length-1))];
  console.log(`Minimum ${minBills} bills in the 118th. ${rows.length} graded members; the Center's part counts for ${withCenter.length}, Advance Rate alone for ${rows.filter(r=>r.basis==='advance').length}, neither for ${rows.filter(r=>!r.basis).length}.`);
  console.log(`Productivity change for the ${withCenter.length}: lowest ${ds[0].toFixed(1)}, 10th percentile ${q(.1).toFixed(1)}, median ${q(.5).toFixed(1)}, 90th ${q(.9).toFixed(1)}, highest ${ds.at(-1).toFixed(1)}.`);
  console.log(`Letter changes: ${changed.length} (${changed.filter(r=>r.newPct>r.pct).length} up, ${changed.filter(r=>r.newPct<r.pct).length} down).`);
  fs.writeFileSync(path.join(ROOT,CEL_DIR,'effect.json'),JSON.stringify({minBills,rows}));
  // The state files: candidates and members-elect with no roll-call record who sat in a state legislature.
  const st=readIf(`${CEL_DIR}/state-scores.json`);
  if(st){
    const cov=read('data/score-coverage.json').people.filter(p=>!p.scores.showsup.graded&&['member-elect','candidate'].includes(p.kind));
    let hit=0,namesake=0;const found=[];
    for(const p of cov){const m=matchStateLegislator(p,st.rows);if(m.match){hit++;found.push([p.name,p.state,m.match.at(-1).term,m.match.at(-1).sles]);}else if(m.namesakes)namesake++;}
    console.log(`${cov.length} candidates and members-elect without a roll-call record: ${hit} match one state legislator by state, name and party; ${namesake} more have only namesakes (left alone).`);
    fs.writeFileSync(path.join(ROOT,CEL_DIR,'state-matches.json'),JSON.stringify(found));
  }
}
