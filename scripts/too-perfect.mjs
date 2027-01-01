// "Too perfect" check (since Jan. 1, 2027): for every part of the six scores, how many people have a perfect or clean
// result, and what each of those results rests on. Born from Conflicts of Interest, where 327 of 369 people had 100 and
// 38 of them had nothing looked up.
//
// A result rests on one of five things (BASIS):
//   read      evidence that was actually read and supports it (a lookup that found no tie, 20 decided promises)
//   empty     the record was read and lists nothing (a report with no outside income)
//   setaside  every item was set aside by a rule (a pension, a public employer, their own trust)
//   thin      evidence below the minimum, or looked up under rules since replaced
//   nothing   nothing was looked up or read: a perfect result here is "unknown", not "clean"
// Flags: NOTHING CHECKED (a perfect result resting on `nothing` or `setaside`: the one to act on), THIN (resting on `thin`) and
// LARGE SHARE (half or more of the people with a value in that part are perfect, at least 10 people: worth a look, not
// necessarily wrong).
// Reads only files in the repo (no network, no key), changes no score. The trade parts are read on the profile page from the
// update service, so they are not covered here.
//   npm run scores:perfect              prints the report
//   npm run scores:perfect -- --save    also writes data/too-perfect.json
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {orgOf} from './match-conflicts.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const OUT='data/too-perfect.json';
export const LARGE_SHARE=.5,LARGE_MIN_PEOPLE=10,NAMES_SHOWN=6;
export const BASIS=['read','empty','setaside','thin','nothing'];
export const NOT_EVIDENCE=new Set(['setaside','thin','nothing']);   // what is listed by name under a flagged part
const near=(v,target)=>Number.isFinite(v)&&Math.abs(v-target)<.05;

// ---- Conflicts of Interest: what each perfect result rests on, item by item ----
// An item's organization was looked up when data/conflict-lookups.json has it under the current rules (lobbying.v 2); a lookup
// under the earlier rules (no v) is stale; an item with neither and a reason that reads like a rule is set aside; a reviewed
// decision by hand counts as read. Anything else (a "no ties" reason with no lookup behind it) was never looked up.
const RULE_REASON=/^(a public employer|the member's own|a house of worship|a bank or insurer paying)/i;
export function itemBasis(item,lookups,hand={}){
  const org=orgOf({source:item.source??item.org??item.sponsor});
  if(item.interested===true)return 'read';
  const l=lookups?.[org];
  if(l?.lobbying&&l.contracts!==undefined)return l.lobbying.v>=2?'read':'thin';
  if(hand?.[org])return 'read';
  if(RULE_REASON.test(String(item.why||'')))return 'setaside';
  return 'nothing';
}
// One member's basis for a group of items ('outside' = income, positions, agreements; 'gifts' = gifts, travel).
export function conflictsBasis(rec,group,lookups,hand){
  if(!rec)return null;
  const items=group==='outside'?[...(rec.income||[]),...(rec.positions||[]),...(rec.agreements||[])]:[...(rec.gifts||[]),...(rec.travel||[])];
  if(!items.length)return {basis:'empty',detail:'the report lists none'};
  const by={};for(const it of items){const b=itemBasis(it,lookups,hand);by[b]=(by[b]||0)+1;}
  const words=Object.entries(by).map(([b,n])=>`${n} ${{read:'looked up',thin:'looked up under old rules',setaside:'set aside by a rule',nothing:'never looked up'}[b]}`).join(', ');
  // Items a rule set aside don't count against a member whose other items were looked up; one never looked up, or looked up under the
  // earlier rules, does.
  const order=['nothing','thin','read','setaside'];
  return {basis:order.find(b=>by[b])||'read',detail:`${items.length} item${items.length===1?'':'s'}: ${words}`};
}

// Legal Trouble: a reviewed legal record (by hand) or the automatic search of the official ethics and FEC records, which doesn't search
// court records or news. Both are evidence read; the second is narrower, so it's counted apart.
export const legalBasis=p=>p.ethicsSearched?(p.legalAuto?['read','automatic search of official ethics and FEC records only (court records and news not searched)','automatic search only']:['read','legal record reviewed by hand','reviewed by hand']):['nothing','no legal review','none'];

// ---- Entries: one per person per part ----
// {score, part, id, name, value (null = no value, not counted), perfect, basis, detail}
export function entriesFor(p,x,ctx={}){
  const out=[],add=(score,part,value,perfect,basis,detail,kind=null)=>out.push({score,part,id:p.id,name:p.name,value,perfect:value==null?false:perfect,basis,detail,kind});
  const prov=(o)=>o?.provisional?'thin':'read';
  // Trustworthy
  if(x.word){add('Trustworthy','Grade',x.word.pct,near(x.word.pct,100),prov(x.word),`${x.word.score?.clear??0} decided promises, ${x.word.truth?.n??0} checked claims`);
    for(const pt of x.word.parts||[]){if(pt.key==='promises'){const n=x.word.score?.clear??0;add('Trustworthy','Campaign Promises Kept',pt.value,near(pt.value,100),n>=7?'read':'thin',`${n} decided promises`);}
      if(pt.key==='truth'){const n=x.word.truth?.n??0,f=x.word.truth?.factChecked??0;add('Trustworthy','Truthful Statements',pt.value,near(pt.value,100),n>=10&&f>=3?'read':'thin',`${n} checked claims, ${f} from fact-checkers`);}}}
  // Productivity
  if(x.showsup){add('Productivity','Grade',x.showsup.pct,near(x.showsup.pct,100),'read','');
    const votes=x.showsup.detail?.votes??0,sponsored=x.showsup.detail?.getItDone?.sponsored??0,acB=x.showsup.across?.bills?.n??0,acC=x.showsup.across?.cross?.n??0;
    for(const pt of x.showsup.parts||[]){
      if(pt.key==='attendance')add('Productivity','Attendance',pt.value,near(pt.value,100),votes>=50?'read':'thin',`${votes} roll calls`);
      if(pt.key==='lawmaking')add('Productivity','Bills Advanced',pt.value,near(pt.value,100),sponsored>=10?'read':'thin',`${sponsored} bills sponsored`);
      if(pt.key==='across')add('Productivity','Working Across the Aisle',pt.value,near(pt.value,100),Math.max(acB,acC)>=10?'read':'thin',`${acB} bills sponsored, ${acC} cosponsorships`);}}
  // Big Money Independence (from data/bmi-scores.json: graded only when the disclosures were read)
  if(ctx.bmi){const v=ctx.bmi.scores?.[p.id];if(v!==undefined)add('Big Money Independence','Grade',v,near(v,100),'read','graded only when their disclosures were read');}
  // Ethics Record (best = lowest points taken off)
  if(x.aboveboard){add('Ethics Record','Grade',x.aboveboard.pct,near(x.aboveboard.pct,100),x.aboveboard.pct==null?'nothing':'read',`${x.aboveboard.used?.length??0} of the 2 conflicts parts read here; the trade parts are read on the profile page`,`${x.aboveboard.used?.length??0} parts read`);
    const rec=ctx.conflicts?.people?.[p.id];
    for(const pt of x.aboveboard.parts||[]){
      if(pt.key==='outside'||pt.key==='gifts'){const cb=conflictsBasis(rec,pt.key,ctx.lookups,ctx.hand);
        add('Ethics Record',pt.label,pt.index,near(pt.index,0),cb?.basis||'nothing',cb?.detail||'no reviewed report');}
      else if(pt.key==='legal'){add('Ethics Record',pt.label,pt.index,near(pt.index,0),...legalBasis(p));}}
    if(x.aboveboard.legal&&!(x.aboveboard.parts||[]).some(pt=>pt.key==='legal'))add('Ethics Record','Legal Trouble',x.aboveboard.legal.index,near(x.aboveboard.legal.index,0),...legalBasis(p));}
  // Working Families First
  if(x.peoplefirst){add('Working Families First','Grade',x.peoplefirst.pct,near(x.peoplefirst.pct,100),prov(x.peoplefirst),`${x.peoplefirst.v?.n??0} scored actions`);
    for(const pt of x.peoplefirst.parts||[]){if(pt.key==='action'){const n=x.peoplefirst.v?.n??0;add('Working Families First','Legislative Action',pt.value,near(pt.value,100),x.peoplefirst.provisional?'thin':'read',`${n} scored actions`);}}}
  // Ideology has no best end; the extremes (all the way left or right) on thin evidence are what to look at.
  if(x.ideology){const l=x.ideology.lean;add('Ideology','At an extreme (-100 or 100)',l==null?null:Math.abs(l),l!=null&&near(Math.abs(l),100),prov(x.ideology),`${(p.qst&&Object.values(p.qst).filter(q=>q?.s!=null).length)||0} questions with a stance`);}
  return out;
}

// ---- Analysis ----
export function analyse(entries){
  const groups=new Map();
  for(const e of entries){const k=`${e.score}\u0000${e.part}`;if(!groups.has(k))groups.set(k,{score:e.score,part:e.part,all:[]});groups.get(k).all.push(e);}
  const parts=[];
  for(const g of groups.values()){
    const valued=g.all.filter(e=>e.value!=null),perfect=valued.filter(e=>e.perfect);
    const basis=Object.fromEntries(BASIS.map(b=>[b,perfect.filter(e=>e.basis===b).length]));
    const shaky=perfect.filter(e=>NOT_EVIDENCE.has(e.basis));
    const share=valued.length?perfect.length/valued.length:0;
    const kinds={};for(const e of perfect)if(e.kind)kinds[e.kind]=(kinds[e.kind]||0)+1;
    const flags=[];
    if(perfect.some(e=>e.basis==='nothing'||e.basis==='setaside'))flags.push('NOTHING CHECKED');
    if(perfect.some(e=>e.basis==='thin'))flags.push('THIN');
    if(perfect.length>=LARGE_MIN_PEOPLE&&share>=LARGE_SHARE)flags.push('LARGE SHARE');
    parts.push({score:g.score,part:g.part,people:g.all.length,valued:valued.length,noValue:g.all.length-valued.length,perfect:perfect.length,share:Math.round(share*1000)/10,basis,kinds,flags,note:PART_NOTES[`${g.score}: ${g.part}`]||null,
      shaky:shaky.map(e=>({id:e.id,name:e.name,basis:e.basis,detail:e.detail})),sample:perfect.filter(e=>e.basis==='read'||e.basis==='empty').slice(0,3).map(e=>({id:e.id,name:e.name,basis:e.basis,detail:e.detail}))});
  }
  return parts;
}
// Parts where a perfect result is the design, not a sign of trouble (said once, so the report doesn't cry wolf).
export const PART_NOTES={'Productivity: Bills Advanced':'100 means at or above their party\'s typical rate: the part is capped there by design.',
  'Ethics Record: Grade':'Worked out here from the two conflicts parts and Legal Trouble only; the profile page adds the trade parts from the update service, so the live grade can be lower.'};
export const flagged=parts=>parts.filter(p=>p.flags.length);

export function render(parts,{built=''}={}){
  const L=[`Too-perfect check${built?` (${built})`:''}: ${parts.length} parts of the six scores.`,''];
  const w=parts.reduce((n,p)=>Math.max(n,`${p.score}: ${p.part}`.length),0);
  L.push(`${'Part'.padEnd(w)}  valued  perfect  share   read empty setaside thin nothing  flags`);
  for(const p of parts)L.push(`${`${p.score}: ${p.part}`.padEnd(w)}  ${String(p.valued).padStart(6)}  ${String(p.perfect).padStart(7)}  ${(p.share.toFixed(1)+'%').padStart(6)}  ${BASIS.map(b=>String(p.basis[b]).padStart(b==='setaside'?8:b==='nothing'?7:b==='read'?4:b==='thin'?5:5)).join('')}  ${p.flags.join(', ')}`);
  for(const p of flagged(parts)){
    L.push('',`${p.score}: ${p.part} — ${p.flags.join(' and ')}`);
    L.push(`  ${p.perfect} of ${p.valued} people with a value are perfect (${p.share}%)${p.noValue?`; ${p.noValue} have no value and are not counted`:''}.`);
    const by={};for(const s of p.shaky)(by[s.basis]??=[]).push(s);
    for(const [b,list] of Object.entries(by)){
      L.push(`  ${list.length} rest on ${{setaside:'items a rule set aside, with nothing else in this part checked',thin:'evidence below the minimum (for Conflicts of Interest: organizations looked up under the earlier rules, which npm run conflicts:lookup redoes)',nothing:'nothing looked up or read'}[b]}:`);
      for(const s of list.slice(0,NAMES_SHOWN))L.push(`    ${s.name} (${s.detail})`);
      if(list.length>NAMES_SHOWN)L.push(`    …and ${list.length-NAMES_SHOWN} more`);}
    if(Object.keys(p.kinds).length)L.push(`  Of the ${p.perfect}: ${Object.entries(p.kinds).map(([k,n])=>`${n} ${k}`).join(', ')}.`);
    if(p.note)L.push(`  Note: ${p.note}`);
    if(!p.shaky.length&&p.sample.length){L.push('  What the perfect results rest on (examples):');for(const s of p.sample)L.push(`    ${s.name}: ${s.detail||s.basis}`);}
  }
  return L.join('\n');
}

// ---- Run on the repo's data ----
export async function scoreEveryone(){
  const {makeScorer,gradedPeople,sixContext,markBasic,withPresident}=await import('../public/scoring.js');
  const {applyLegalCheck}=await import('../public/legal-checks.js');
  const {personStances}=await import('../public/question-scores.js');
  const {sixFiles}=await import('./scores-monthly.mjs');
  const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8')),readIf=f=>{try{return read(f);}catch{return null;}};
  const files=sixFiles(),research=withPresident(read('public/research.json'),files),today=new Date().toISOString().slice(0,10);
  const scorer=makeScorer(research,read('public/committees.json'),read('public/committee-sectors.json').committees||{},readIf('public/vote-party.json')?.votes||null,{statePvp:files.statePvp||null});
  const Q=read('public/questions.json'),sctx=sixContext({...files,today,questions:{list:Q.questions,categories:Q.categories}});
  const elect=(readIf('public/members-elect.json')?.members||[]).map(x=>({...x,chamber:x.chamber||'H'}));
  const legal=readIf('public/legal-checks.json');
  const people=gradedPeople(research,{senate:files.senate?.senators||[],house:files.house?.members||[],legal});
  const have=new Set(people.map(p=>p.id));for(const e of elect)if(!have.has(e.id)){have.add(e.id);people.push(applyLegalCheck(markBasic(e),legal));}
  const QS=readIf('public/question-stances.json')||{people:{}},ratings=readIf('public/group-ratings.json')?.people||{};
  const said=readIf('public/question-statements.json')?.people||{},state=readIf('public/question-state.json')?.people||{};
  const ctx={conflicts:readIf('public/conflicts.json'),lookups:readIf('data/conflict-lookups.json')?.orgs||{},bmi:readIf('data/bmi-scores.json'),
    hand:Object.assign({},...Object.values(readIf('data/conflict-reviews.json')?.people||{}).map(r=>r.orgs||{}))};
  const entries=[];
  for(const p of people){
    p.qst=personStances(QS.people?.[p.bioguide]||null,p.evidence||{},{ratings:ratings[p.id]||null,questions:Q.questions,said:said[p.id]||null,state:state[p.id]||null});
    let x;try{x=scorer.six(p,sctx);}catch(e){console.error(`${p.id}: ${e.message}`);continue;}
    entries.push(...entriesFor(p,x,ctx));
  }
  return {entries,people:people.length,today};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {entries,people,today}=await scoreEveryone(),parts=analyse(entries);
  console.log(render(parts,{built:`${today}, ${people} people`}));
  if(process.argv.includes('--save')){fs.writeFileSync(path.join(ROOT,OUT),JSON.stringify({about:'Too-perfect check: for every part of the six scores, how many people are perfect and what each rests on (scripts/too-perfect.mjs).',built:today,people,parts})+'\n');console.log(`\nSaved ${OUT}.`);}
  process.exitCode=0;
}
