// The one list of everyone on the site (since Dec. 31, 2026): every senator, House member and House member-elect, with their
// current office. Jobs that build per-person data should start from this instead of reading public/house.json, senate.json and
// members-elect.json each in their own way (the way some jobs ended up with only the 45 full profiles, a member still marked as
// a House member after moving to the Senate, or no members-elect). scripts/roster-check.mjs compares each job's output with it.
//   chamber  'S' senator · 'H' House member · 'E' House member-elect (takes office Jan. 3, 2027)
//   sitting  true for 'S' and 'H'
//   profiled true when the person has a full profile (a reviewed record in public/research.json)
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';

const ROOT=new URL('../',import.meta.url);
const readFile=f=>JSON.parse(fs.readFileSync(fileURLToPath(new URL(f,ROOT)),'utf8'));
const readIf=f=>{try{return readFile(f);}catch{return null;}};

// lists: {senators, members, elect} arrays, so the tests can pass their own; by default the files in public/.
export function buildRoster({senators=[],members=[],elect=[]}){
  const out=new Map(),problems=[];
  const add=(p,chamber)=>{
    if(!p?.id)return;
    if(out.has(p.id)){problems.push(`${p.id} is on two lists: ${out.get(p.id).chamber} and ${chamber}`);return;}
    out.set(p.id,{id:p.id,name:p.name,short:p.short,party:p.party,state:p.state,chamber,sitting:chamber!=='E',profiled:!!p.profiled,since:p.since||p.takesOffice||null,
      bioguide:p.bioguide||null,fecCand:p.fecCand||null});
  };
  senators.forEach(p=>add(p,'S'));members.forEach(p=>add(p,'H'));elect.forEach(p=>add(p,'E'));
  return {people:[...out.values()],problems};
}
export function loadRoster(){
  return buildRoster({senators:readFile('public/senate.json').senators,members:readFile('public/house.json').members,elect:readIf('public/members-elect.json')?.members||[]});
}
// Everyone, or only those who match: roster({sitting:true}), roster({unprofiled:true}).
export function everyone({sitting=false,unprofiled=false}={}){
  return loadRoster().people.filter(p=>(!sitting||p.sitting)&&(!unprofiled||!p.profiled));
}
