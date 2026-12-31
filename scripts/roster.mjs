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
// winners: people who won a seat on Nov. 3, 2026 and have only a candidate profile (research.cands), not a page of senators, House members
// or members-elect. They join as chamber 'E' (they take office Jan. 3, 2027) with seat: 'S-MS' or 'H-AZ-6'. Someone already listed (a
// House member who won a Senate seat) is not added twice; they only get the seat noted (winsSeat).
export function buildRoster({senators=[],members=[],elect=[],winners=[]}){
  const out=new Map(),problems=[];
  const add=(p,chamber)=>{
    if(!p?.id)return;
    if(out.has(p.id)){problems.push(`${p.id} is on two lists: ${out.get(p.id).chamber} and ${chamber}`);return;}
    out.set(p.id,{id:p.id,name:p.name,short:p.short,party:p.party,state:p.state,chamber,sitting:chamber!=='E',profiled:!!p.profiled,since:p.since||p.takesOffice||null,
      bioguide:p.bioguide||null,fecCand:p.fecCand||null});
  };
  senators.forEach(p=>add(p,'S'));members.forEach(p=>add(p,'H'));elect.forEach(p=>add(p,'E'));
  for(const w of winners){
    if(!w?.id)continue;
    if(out.has(w.id)){const o=out.get(w.id);o.winsSeat=[...(o.winsSeat||[]),w.seat];continue;}
    // a candidate profile is a reviewed record in public/research.json (research.cands), so they count as profiled
    add({...w,takesOffice:'2027-01-03',profiled:true},'E');out.get(w.id).seat=w.seat;
  }
  return {people:[...out.values()],problems};
}
// Who won each Senate race (public/research.json races and liteRaces) and each House seat (public/house-seats.json), as {id,seat,...}.
// A winner is looked up in the candidate profiles (research.cands); the race's nominee may name a profile id of its own.
// public/house-seats.json keeps its seats as an object keyed by district ("AK-0"); this gives them as a list with the district in seat.
export function houseSeats(){const o=readIf('public/house-seats.json')?.seats||{};return (Array.isArray(o)?o:Object.entries(o).map(([k,v])=>({seat:k,...v})));}
export function seatWinners(){
  const r=readIf('public/research.json')||{},cands=Object.fromEntries((r.cands||[]).map(c=>[c.id,c])),out=[],missing=[];
  const nominees=[...(r.races||[]),...(r.liteRaces||[])].filter(x=>x.chamber==='S'&&x.result?.winner);
  const seen=new Set();
  for(const x of nominees){
    if(seen.has(x.id))continue;seen.add(x.id);
    const n=(x.nominees||[]).find(n=>n.id===x.result.winner),id=n?.profile||x.result.winner;
    if(cands[id])out.push({...cands[id],seat:x.id});else out.push({id,seat:x.id,noProfile:true});
  }
  for(const s of houseSeats()){
    if(s.vacant)continue;
    if(cands[s.id])out.push({...cands[s.id],seat:'H-'+s.seat});
    else out.push({id:s.id,seat:'H-'+s.seat,noProfile:true});
  }
  return out;
}
export function loadRoster(){
  const winners=seatWinners();
  const base={senators:readFile('public/senate.json').senators,members:readFile('public/house.json').members,elect:readIf('public/members-elect.json')?.members||[]};
  // a winner with no candidate profile and no place on the other lists can't be added: seatCheck reports them
  const known=new Set([...base.senators,...base.members,...base.elect].map(p=>p.id));
  return buildRoster({...base,winners:winners.filter(w=>!w.noProfile||known.has(w.id))});
}

// Every seat has exactly one person: the House's 435 (public/house-seats.json) plus 6 delegates, and 2 senators for each of the 50 states
// (the 83 senators who stay plus the 17 winners). Returns the problems; empty means all 541 seats are covered.
export function seatCheck(roster=loadRoster(),{senators=readFile('public/senate.json').senators,seats=houseSeats(),winners=seatWinners()}={}){
  const byId=new Map(roster.people.map(p=>[p.id,p])),problems=[];
  const DELEGATES=['AS','DC','GU','MP','PR','VI'];
  if(seats.length!==435)problems.push(`House: ${seats.length} seats in public/house-seats.json, not 435`);
  const held=new Map();
  for(const s of seats){
    if(s.vacant)continue;
    if(!s.id||!byId.has(s.id)){problems.push(`House ${s.seat}: ${s.name||'no winner'} is not on the site's list of people`);continue;}
    if(held.has(s.id))problems.push(`House ${s.seat}: ${s.id} also holds ${held.get(s.id)}`);held.set(s.id,s.seat);
  }
  for(const st of DELEGATES){const n=roster.people.filter(p=>p.state===st&&p.chamber==='H').length;if(n!==1)problems.push(`Delegate ${st}: ${n} people, not 1`);}
  const states={};
  for(const s of senators)(states[s.state]=states[s.state]||new Set()).add(s.id);
  for(const w of winners){const st=String(w.seat).startsWith('S-')?w.seat.slice(2,4):null;if(!st)continue;
    if(!byId.has(w.id)){problems.push(`Senate ${st}: winner ${w.id} is not on the site's list of people`);continue;}
    (states[st]=states[st]||new Set()).add(w.id);}
  const STATES='AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');
  for(const st of STATES){const n=states[st]?.size||0;if(n!==2)problems.push(`Senate ${st}: ${n} people for 2 seats (${[...(states[st]||[])].join(', ')})`);}
  return problems;
}
// Everyone, or only those who match: roster({sitting:true}), roster({unprofiled:true}).
export function everyone({sitting=false,unprofiled=false}={}){
  return loadRoster().people.filter(p=>(!sitting||p.sitting)&&(!unprofiled||!p.profiled));
}
