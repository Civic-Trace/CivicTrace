// Members already named to another member's seat (data/seat-changes.json): the site shows the seat as it will sit.
//   node scripts/seat-changes.mjs --apply   move each named member to the Senate list, leave their House seat vacant
// Idempotent. public/house-seats.json is rebuilt daily (scripts/build-house-seats.mjs), which calls applyVacant to keep the
// vacant seat; the House and Senate directories are rebuilt from the roster when the new Congress sits.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const root=new URL('../',import.meta.url);
const read=f=>JSON.parse(fs.readFileSync(new URL(f,root),'utf8')),write=(f,d)=>fs.writeFileSync(new URL(f,root),JSON.stringify(d,null,1)+'\n');
export const seatChanges=()=>{try{return read('data/seat-changes.json').moves||[];}catch{return [];}};
// Marks each moved member's House seat vacant (in place).
export function applyVacant(seats,moves=seatChanges()){
  for(const m of moves)if(seats[m.fromSeat]&&seats[m.fromSeat].id!==undefined&&!seats[m.fromSeat].vacant)seats[m.fromSeat]={vacant:true,why:m.vacantWhy,was:m.id};
  return seats;
}
export function apply(){
  const moves=seatChanges(),house=read('public/house.json'),senate=read('public/senate.json');let changed=0;
  for(const m of moves){
    const person=house.members.find(x=>x.id===m.id);
    if(person){
      house.members=house.members.filter(x=>x.id!==m.id);
      senate.senators.push({id:person.id,profiled:person.profiled,name:person.name,short:person.short,party:person.party,state:person.state,stateName:person.stateName,
        bioguide:person.bioguide,lis:null,class:1,since:person.since,termEnd:null,nextElection:2027,site:person.site,fecCand:person.fecCand,how:m.how,startsText:m.startsText});
      changed++;
    }
    const n=senate.senators.length;senate.senators=senate.senators.filter(x=>x.id!==m.replaces);changed+=n-senate.senators.length;
  }
  senate.senators.sort((a,b)=>a.state.localeCompare(b.state)||String(a.name).localeCompare(b.name));
  write('public/house.json',house);write('public/senate.json',senate);
  const hs=read('public/house-seats.json');applyVacant(hs.seats,moves);write('public/house-seats.json',hs);
  return changed;
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href){if(process.argv.includes('--apply'))console.log(`${apply()} changes`);else console.log('Pass --apply.');}
