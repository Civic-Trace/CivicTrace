// Which numbers pages show changed since yesterday, for the red dots (public/changes.js). Works out the figures the pages would show
// now, as the pages do (the scores from public/scoring.js, so excused absences and every rule count the same; the campaign boxes
// from the research or the refresh's campaign records in data/seed/; interest-group ratings; newly reported trades; the trackers),
// compares them with the snapshot saved last time (data/changes-snapshot.json) and adds what changed to public/changes.json, which
// keeps 14 days. The first run only saves the snapshot, so nothing shows as changed. Only outside data moves a figure: both days
// use the same formulas. Not covered: Big Money Independence and Ethics Record (the page works them out from disclosures it reads
// in the browser), and the Stocks, Rankings and Trackers pages' own tables beyond the dot and note.
//   node scripts/build-changes.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {makeScorer,gradedPeople,sixContext,markBasic,withPresident} from '../public/scoring.js';
import {personStances} from '../public/question-scores.js';
import {sixFiles} from './scores-monthly.mjs';
import {SEED_DIR,seedFileNames,kindOfFile,fileLines} from './seed-files.mjs';
import {scoreFigures,moneyFigures,ratingFigures,tradeFigures,diffValues,mergeLog} from '../public/changes.js';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const rd=f=>{try{return JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));}catch{return null;}};
export const SNAP='data/changes-snapshot.json',OUT='public/changes.json';
// The refresh's campaign records by FEC candidate id, shaped as the profile's refreshedCamp (public/app.js) reads them.
export function seedCamps(root=ROOT){
  const out={};
  for(const f of seedFileNames(root))if(kindOfFile(f)==='campaign')for(const line of fileLines(path.join(root,SEED_DIR,f))){
    const j=JSON.parse(line),k=j.snapshot;if(!(k&&Number(k.receipts)>=0&&k.start&&k.end))continue;
    out[j.subject]={receipts:k.receipts,cash:k.cash??null,disbursements:k.disbursements??null};
  }
  return out;
}
const VOLATILE=/^(about|built|asof|checked|read|refreshed|updated|generated|through)$/;
const strip=v=>Array.isArray(v)?v.map(strip):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).filter(([k])=>!VOLATILE.test(k)).map(([k,x])=>[k,strip(x)])):v;
export const signature=(...files)=>crypto.createHash('sha1').update(JSON.stringify(files.map(strip))).digest('hex').slice(0,16);
// {id: {figure: {key,text}}}, as the pages show them today.
export function currentFigures(root=ROOT,today=new Date().toISOString().slice(0,10),{adjust=null}={}){
  const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8')),readIf=f=>{try{return read(f);}catch{return null;}};
  const files=sixFiles(),research=withPresident(read('public/research.json'),files);
  const scorer=makeScorer(research,read('public/committees.json'),read('public/committee-sectors.json').committees||{},readIf('public/vote-party.json')?.votes||null,{statePvp:files.statePvp||null});
  const Q=read('public/questions.json'),ctx=sixContext({...files,today,questions:{list:Q.questions,categories:Q.categories}});
  const elect=(readIf('public/members-elect.json')?.members||[]).map(x=>({...x,chamber:x.chamber||'H'}));
  const people=gradedPeople(research,{senate:files.senate?.senators||[],house:files.house?.members||[],legal:readIf('public/legal-checks.json')});
  const have=new Set(people.map(p=>p.id));for(const e of elect)if(!have.has(e.id)){have.add(e.id);people.push(markBasic(e));}
  const QS=readIf('public/question-stances.json')||{people:{}},ratings=readIf('public/group-ratings.json')?.people||{};
  const said=readIf('public/question-statements.json')?.people||{},state=readIf('public/question-state.json')?.people||{};
  if(adjust)adjust(people);
  const camps=seedCamps(root),trades=readIf('public/new-trades.json')?.people||{};
  const out={};
  for(const p of people){
    if(p.office)continue; // a president's page works other figures
    p.qst=personStances(QS.people?.[p.bioguide]||null,p.evidence||{},{ratings:ratings[p.id]||null,questions:Q.questions,said:said[p.id]||null,state:state[p.id]||null});
    let x;try{x=scorer.six(p,ctx);}catch{continue;}
    // The profile's own campaign when it has one (reviewed profiles), else the refresh's record for their FEC candidate id.
    const camp=p.camp&&!p.camp.missing?p.camp:camps[p.fecCand]||null;
    out[p.id]={...scoreFigures(x),...moneyFigures(camp),...ratingFigures(ratings[p.id]),...tradeFigures(trades[p.id])};
  }
  const sig=signature(readIf('public/midterm-trackers.json'),readIf('public/tracker-history.json'));
  out['*']={trackers:{key:sig,text:'tracker numbers changed'}};
  return out;
}
export function run(at=new Date().toISOString()){
  const next=currentFigures(ROOT,at.slice(0,10));
  if(Object.keys(next).length<100)throw new Error('Too few people to compare: the records did not load');
  const prev=rd(SNAP)?.people,old=rd(OUT);
  const fresh=prev?diffValues(prev,next):[];
  const entries=mergeLog(old?.entries,fresh,at);
  fs.writeFileSync(path.join(ROOT,SNAP),JSON.stringify({about:'The figures public/changes.json compares against (scripts/build-changes.mjs).',at,people:next})+'\n');
  fs.writeFileSync(path.join(ROOT,OUT),JSON.stringify({about:'Numbers pages show that changed in the last 14 days because new outside data came in, for the red dots (public/changes.js). Written by scripts/build-changes.mjs.',built:at,entries},null,1)+'\n');
  return {fresh:fresh.length,kept:entries.length,people:Object.keys(next).length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(run());
