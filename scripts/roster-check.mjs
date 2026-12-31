// Who each job's output leaves out, and why (since Dec. 31, 2026). npm run roster:check
// Every per-person file below says who it is meant to cover (covers). Anyone it covers who isn't in it needs a reason, from one of
// the rules below (decided by themselves, "Rule 1") or from data/coverage-reasons.json (written by hand, one line each). A person
// left out with no reason is a failure: the job's list is wrong, or the person needs a rule. Unknown is not none: a file that simply
// omits someone can't tell "read, nothing found" from "never read", so the reason has to say which.
//   minShare: the smallest share of the people it covers that must be in the file (default 0.9), so a file that collapses fails even if every gap has a reason.
//   open: the people (or a whole file) known to be missing whose cause isn't found or fixed yet: listed every run but not failing. Say why in data/coverage-reasons.json "open".
//   covers: 'all' everyone · 'sitting' senators and House members · 'unprofiled' people without a full profile · 'sitting-unprofiled' · 'profiled-elect' full profiles and members-elect
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {loadRoster,seatCheck} from './roster.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url));
export const OUT='data/coverage-gaps.json',REASONS='data/coverage-reasons.json';
const read=f=>{try{return JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));}catch{return null;}};

// The people a file holds, as a set of ids: pick turns the parsed file into an object keyed by id.
export const FILES=[
  {file:'public/attendance.json',pick:d=>d.people,covers:'sitting',job:'attendance'},
  {file:'public/get-it-done.json',pick:d=>d.people,covers:'sitting',job:'get-it-done'},
  {file:'public/across.json',pick:d=>d.people,covers:'sitting',job:'across'},
  {file:'public/group-ratings.json',pick:d=>d.people,covers:'sitting',job:'groups ratings'},
  {file:'public/committees.json',pick:d=>d.people,covers:'sitting',job:'ids'},
  {file:'data/bmi-scores.json',pick:d=>d.scores,covers:'sitting',job:'bmi-scores'},
  {file:'public/business-donors.json',pick:d=>d.people,covers:'sitting',job:'corporate-pacs'},
  {file:'public/basic-pac-lines.json',pick:d=>d.people,covers:'sitting-unprofiled',job:'corporate-pacs'},
  {file:'public/employer-donors.json',pick:d=>d.people,covers:'sitting',job:'employers'},
  {file:'public/legal-checks.json',pick:d=>d.people,covers:'unprofiled',job:'legal'},
  {file:'data/disclosure-items.json',pick:d=>d.people,covers:'sitting',job:'senate-reports'},
  {file:'public/donor-periods.json',pick:d=>d.people,covers:'all',job:'donor-periods'},
  // The money map is for full profiles and members-elect (basic profiles get their money from the live refresh); each one left out says why in the file's own "why".
  {file:'public/money-periods.json',pick:d=>d.people,covers:'profiled-elect',job:'money-periods'},
  {file:'public/top-issues.json',pick:d=>d.people,covers:'all',job:'top-issues'},
  {file:'public/tracker-history.json',pick:d=>d.people,covers:'all',job:'corporate-pacs'},
  {file:'public/corporate-pacs.json',pick:d=>d.people,covers:'all',job:'corporate-pacs'},
  {file:'data/score-coverage.json',pick:d=>Object.fromEntries((d.people||[]).map(p=>[p.id,p])),covers:'all',job:'scores-monthly'},
  {file:'data/changes-snapshot.json',pick:d=>d.people,covers:'all',job:'changes'},
];

const covered=(p,c)=>c==='all'||(c==='sitting'&&p.sitting)||(c==='unprofiled'&&!p.profiled)||(c==='sitting-unprofiled'&&p.sitting&&!p.profiled)||(c==='profiled-elect'&&(p.profiled||p.chamber==='E'));

// Rules that decide a reason by themselves. Each gets (person, ctx, entry) and gives a sentence, or null when it doesn't apply.
export const RULES=[
  // a vote-based record can't exist for someone who hasn't voted
  (p,x,e)=>p.chamber==='E'&&['attendance','get-it-done','across','groups ratings','bmi-scores'].includes(e.job)?`member-elect: no votes or sitting-member record until they take office (${p.since||'Jan. 3, 2027'})`:null,
  // seated within the last 90 days: the daily jobs haven't had a record to read yet
  (p,x)=>p.sitting&&p.since&&(x.today-Date.parse(p.since))/864e5<90&&(x.today-Date.parse(p.since))>=0?`took office ${p.since}, under 90 days ago: records not built yet`:null,
  // the legal check holds anyone with an ethics record that waits for a person to read it
  (p,x,e)=>e.job==='legal'&&x.legalQueue[p.id]?`legal: ${x.legalQueue[p.id].found?.length||'a'} record naming them waits to be read (data/legal-review-queue.json)`:null,
  // the disclosure list says which reports aren't read, and why
  (p,x,e)=>e.job==='senate-reports'&&x.gaps[p.id]?`disclosure not read: ${x.gaps[p.id].why}`:null,
  // a file built from the FEC's PAC checks leaves out someone with no business PAC money this cycle: read, nothing found
  (p,x,e)=>['corporate-pacs','employers'].includes(e.job)&&x.corp[p.id]&&x.corp[p.id][0]===0&&x.corp[p.id][1]===0?'read, no PAC checks from companies this cycle (public/corporate-pacs.json: $0, 0 checks)':null,
  // top-issues lists everyone with a file of statements; no file means nothing has been collected for them yet
  (p,x,e)=>e.job==='top-issues'?'no speeches, releases, posts or campaign pages collected for them yet (a statements file is what puts someone on this list)':null,
  // money periods explain themselves per person
  (p,x,e)=>e.job==='money-periods'&&x.moneyWhy[p.id]?`money-periods: ${x.moneyWhy[p.id].career||x.moneyWhy[p.id].five}`:null,
  // a member-elect with no campaign money filed yet
  (p,x,e)=>p.chamber==='E'&&['donor-periods','top-issues','employers','corporate-pacs'].includes(e.job)&&x.corp[p.id]&&!x.corp[p.id][1]?'member-elect: no PAC checks on file yet':null,
];

export function check({roster,files,reasons={},open={},ctx={},today=Date.now(),entries=FILES}){
  const x={today,legalQueue:{},gaps:{},corp:{},moneyWhy:{},...ctx};
  const gaps={},unexplained=[],counts={};
  for(const e of entries){
    const data=files[e.file];if(!data){gaps[e.file]={error:'file not found'};unexplained.push({file:e.file,id:'*',name:'the whole file',why:'file not found'});continue;}
    const held=new Set(Object.keys(e.pick(data)||{}));
    const want=roster.people.filter(p=>covered(p,e.covers)),missing=[];
    for(const p of want){
      if(held.has(p.id))continue;
      const why=reasons[e.file]?.[p.id]||RULES.map(r=>r(p,x,e)).find(Boolean)||null;
      const note=!why&&(open[e.file]?.[p.id]||e.open)||null;
      missing.push({id:p.id,name:p.name,chamber:p.chamber,why,...(note?{open:note}:{})});
      if(!why&&!note)unexplained.push({file:e.file,job:e.job,id:p.id,name:p.name,chamber:p.chamber});
    }
    counts[e.file]={covers:e.covers,expected:want.length,held:want.length-missing.length,explained:missing.filter(m=>m.why).length,open:missing.filter(m=>!m.why&&m.open).length,unexplained:missing.filter(m=>!m.why&&!m.open).length};
    // A file far smaller than the people it should hold fails as a whole (the money map held 6 of 590), even when each missing person has a reason,
    // unless the file is marked open. minShare: the share of those expected that must be in the file (default 0.9).
    const share=e.minShare??0.9,inFile=want.length-missing.length;
    if(!e.open&&want.length&&inFile<Math.floor(want.length*share)){unexplained.push({file:e.file,job:e.job,id:'*',name:'the whole file',chamber:'-',why:`only ${inFile} of the ${want.length} people it should hold (under ${Math.round(share*100)}%)`});counts[e.file].tooSmall=true;}
    if(missing.length)gaps[e.file]=missing;
  }
  return {gaps,unexplained,counts};
}

export function run(){
  const roster=loadRoster();
  const files=Object.fromEntries(FILES.map(e=>[e.file,read(e.file)]));
  const corpPeople=files['public/corporate-pacs.json']?.people||{};
  const ctx={legalQueue:read('data/legal-review-queue.json')?.people||{},gaps:Object.fromEntries(Object.values(read('data/disclosure-gaps.json')?.people||{}).map(p=>[p.id,p])),corp:corpPeople,moneyWhy:files['public/money-periods.json']?.why||{}};
  const r=check({roster,files,reasons:read(REASONS)?.files||{},open:read(REASONS)?.open||{},ctx});
  // every one of the 541 seats (435 House, 6 delegates, 100 Senate) has exactly one person on the list
  return {roster,seatProblems:seatCheck(roster),...r};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {roster,gaps,unexplained,counts,seatProblems}=run();
  const today=new Date().toISOString().slice(0,10);
  if(roster.problems.length)console.log('Roster problems:\n  '+roster.problems.join('\n  '));
  console.log(`${roster.people.length} people on the site (${roster.people.filter(p=>p.chamber==='H').length} House, ${roster.people.filter(p=>p.chamber==='S').length} Senate, ${roster.people.filter(p=>p.chamber==='E').length} members-elect).`);
  for(const [f,c] of Object.entries(counts))console.log(`  ${f}: ${c.held} of ${c.expected} (${c.covers})${c.explained?`, ${c.explained} left out with a reason`:''}${c.open?`, ${c.open} OPEN (not explained yet, not failing)`:''}${c.unexplained?`, ${c.unexplained} LEFT OUT WITH NO REASON`:''}${c.tooSmall?', TOO SMALL':''}`);
  fs.writeFileSync(path.join(ROOT,OUT),JSON.stringify({about:'Who each job\'s output leaves out, and why (scripts/roster-check.mjs). A person with no reason is a gap to fix; anyone listed with a reason is left out on purpose.',built:today,counts,unexplained,gaps},null,1)+'\n');
  if(seatProblems.length){console.log(`\nSeats with no one, or the wrong number of people (${seatProblems.length}):\n  `+seatProblems.join('\n  '));process.exitCode=1;}
  else console.log('\nAll 541 seats have a person on the list (435 House, 6 delegates, 100 Senate).');
  if(unexplained.length||roster.problems.length){
    console.log(`\n${unexplained.length} left out with no reason:`);
    for(const u of unexplained.slice(0,60))console.log(`  ${u.file}: ${u.id} (${u.name}, ${u.chamber})`);
    if(unexplained.length>60)console.log(`  …and ${unexplained.length-60} more (data/coverage-gaps.json)`);
    console.log(`\nFix the job's list, or add a rule in scripts/roster-check.mjs, or a one-line reason in ${REASONS}.`);
    process.exitCode=1;
  }else console.log('\nNo one is left out without a reason.');
}
