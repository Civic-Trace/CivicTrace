// The Center for Effective Lawmaking's scores (Volden and Wiseman, thelawmakers.org), as one local file keyed by Bioguide
// ID (scripts/import-cel.py writes .local/cel/cel-scores.json). The Center says its content "may not be reproduced,
// modified, or used without CEL's express written permission", so nothing here reads a published file, and no grade or page
// calls these functions yet: they are the rules in Scores/03_PRODUCTIVITY.md, written down and tested, waiting for the
// Center's yes and the owner's approval. scripts/cel-effect.mjs uses them to show what the rule would do to real grades.

// Bills Advanced's own minimum is 10 sponsored bills (public/integrity.js). The Center's score is held to the same one: a
// member who sponsored a handful of bills in a Congress, such as a party leader (Schumer, 6 bills, LES 0.02 against a
// benchmark of 0.85), has a score near 0 that says how few bills they put in, not how well they move them.
export const CEL_MIN_BILLS=10;

// One member's Center part for a Congress: 100 × min(1, LES 2.0 ÷ its benchmark). The benchmark is the score the Center
// expects of someone with their seniority, majority or minority party and chairs, so 1.0 means they met it and a
// first-term member in the minority isn't held to a chair's score. rec is one Congress of a member in the local file.
export function celPart(rec,{minBills=CEL_MIN_BILLS}={}){
  const none=why=>({complete:false,value:null,why,ratio:null,les:rec?.les2??null,benchmark:rec?.bench2??null,bills:rec?.bills??null});
  if(!rec)return none('Not in the Center\'s file for that Congress');
  const {les2,bench2,bills}=rec;
  if(!Number.isFinite(les2)||!Number.isFinite(bench2)||!(bench2>0))return none('The Center gives no score or benchmark');
  if(!(bills>=minBills))return none(`Sponsored fewer than ${minBills} bills in that Congress (${bills??0})`);
  const ratio=les2/bench2;
  return {complete:true,value:100*Math.min(1,ratio),ratio,les:les2,benchmark:bench2,bills,why:null};
}

// The Congress to read: the latest one the member has a row in, however old (owner's call, Dec. 24, 2026: "even if the latest is 2018, put it as the latest"). The 118th (2023–24) is the latest the Center has published. The page must say which Congress it is.
export function celCongress(byCongress,{latest=118,from=93}={}){
  for(let c=latest;c>=from;c--)if(byCongress?.[c])return {congress:c,rec:byCongress[c]};
  return null;
}

// Bills Advanced with the Center's score: half the Center's part, half the Advance Rate; either alone when the other has no
// record (a part without a record drops out). advance and cel are {complete,value}.
export function blendBillsAdvanced(advance,cel){
  const a=advance?.complete?advance.value:null,c=cel?.complete?cel.value:null;
  if(a!=null&&c!=null)return {value:(a+c)/2,basis:'both'};
  if(c!=null)return {value:c,basis:'center'};
  if(a!=null)return {value:a,basis:'advance'};
  return {value:null,basis:null};
}

// Productivity's weights (public/six-scores.js EFFECTIVENESS), repeated so this file stands alone: Attendance is required;
// a part without a record drops out and the others count for more.
const W={attendance:.30,lawmaking:.45,across:.25};
export function productivityWith(parts,billsAdvanced){
  const used=parts.map(p=>[p.key,p.key==='lawmaking'?billsAdvanced:p.value]).filter(([,v])=>v!=null&&Number.isFinite(v));
  if(!used.some(([k])=>k==='attendance'))return null;
  const w=used.reduce((t,[k])=>t+W[k],0);
  return Math.round(10*used.reduce((t,[k,v])=>t+W[k]/w*v,0))/10;
}

// ---------- state legislators (SLES): matching a person to a state legislator's row ----------
const SUFFIX=/\b(jr|sr|ii|iii|iv|v)\b\.?/g;
const fold=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,'').replace(/[^a-z ,]/g,' ');
// "Barnes, Ramona L." and "Ramona L. Barnes" both give {first:'ramona', middle:'l', last:'barnes'}.
export function nameParts(name){
  let s=fold(name).replace(SUFFIX,' ').replace(/\s+/g,' ').trim(),first,rest,last;
  if(s.includes(',')){const [l,f]=s.split(',',2);last=l.trim();rest=f.trim().split(' ').filter(Boolean);}
  else{const t=s.split(' ').filter(Boolean);last=t.pop();rest=t;}
  first=rest[0]||'';
  return {first,middle:rest.slice(1).join(' ').replace(/\s+/g,' ').trim()[0]||'',last:last.replace(/\s+/g,' ')};
}
// A person's rows among a state's legislators. A match needs the same state, the same last name and the same first name
// (not just the same initial: SLES has "Williams, William" and "Williams, Wendy"), middle initials that don't disagree,
// and the same party when both give one. More than one different person who fits is a namesake, so there is no match.
// people in rows are told apart by their SLES id (sles_id is per state and chamber); rows: [{state, name, sles_id, party, term …}].
export function matchStateLegislator(person,rows){
  const p=nameParts(person.name),fits=[],near=[];
  for(const r of rows){
    if(r.state!==person.state)continue;
    const q=nameParts(r.name);
    if(q.last!==p.last)continue;
    const sameFirst=q.first===p.first,middleOk=!p.middle||!q.middle||p.middle===q.middle,partyOk=!person.party||!r.party||person.party===r.party||['D','R'].indexOf(r.party)<0;
    (sameFirst&&middleOk&&partyOk?fits:near).push(r);
  }
  const people=new Map(fits.map(r=>[`${r.chamber}:${r.sles_id}`,r]));
  if(people.size===1)return {match:fits,namesakes:near.length};
  return {match:null,namesakes:near.length+Math.max(0,people.size),why:people.size?'Two or more state legislators fit the name':'No state legislator fits the name, state and party'};
}
