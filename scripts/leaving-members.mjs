// Lists the sitting senators and House members who will not serve in the 120th Congress and are still on the site, and
// (with --apply) adds them to data/removed.json so scripts/remove-people.mjs takes them off. Added Dec. 31, 2026.
//   node scripts/leaving-members.mjs            print who leaves and why, and who was left alone and why; write nothing
//   node scripts/leaving-members.mjs --apply    append them to data/removed.json (then run node scripts/remove-people.mjs)
// A member leaves when the site's own records say someone else takes their seat on Jan. 3, 2027 and they take no other seat:
//   House: public/members-elect.json names who each new member replaces ("Open seat; replacing X", "Defeated X in a
//     primary", "Defeated X"), and public/research.json's races say when the sitting member is not on the ballot (an
//     open seat, a member who withdrew or is running for governor).
//   Senate: a senator up in 2026 whose seat's race was won by someone else.
// Kept: anyone who won a seat in either chamber (a House member who won a Senate race moves chambers and sits in the 120th),
// anyone whose race isn't decided in the records, and anyone running in a different district (listed for a person to check).
// Names are matched by state, last name and first name (a nickname or middle name counts, a different first name does not):
// two members of one state can share a last name. Anything that matches none or more than one is reported, never guessed.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));
export const norm=x=>String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z ]/g,' ').replace(/\b(jr|sr|ii|iii|iv)\b/g,'').replace(/\s+/g,' ').trim();
const NICK={mike:'michael',tom:'thomas',bill:'william',jan:'janice',jerry:'jerrold',chuy:'jesus',andy:'andrew',steve:'steven',dan:'daniel',tim:'timothy',jim:'james',jeff:'jeffrey',ron:'ronald',don:'donald',chip:'charles',chuck:'charles',buddy:'earl',rick:'eric',bob:'robert',ben:'benjamin',joe:'joseph',vern:'vernon',al:'albert',greg:'gregory',gus:'gus'};
// Two names for one person: same last word, and the first name of one is a name or a nickname inside the other.
export function sameName(a,b){
  const x=norm(a).split(' '),y=norm(b).split(' ');
  if(!x.length||!y.length||x.at(-1)!==y.at(-1))return false;
  const f=x[0],g=y[0];
  return f===g||NICK[f]===g||NICK[g]===f||y.includes(f)||x.includes(g)||y.includes(NICK[f])||x.includes(NICK[g]);
}
export function predecessor(how){
  const m=/(?:replacing|Defeated)\s+([^(;,]+?)(?:\s*\(|,|;|$|\s+in a )/.exec(how||'');
  return m?m[1].trim():null;
}
export const kindOf=how=>/in a primary/.test(how||'')?'lost a primary':/^\W*Defeated/.test(how||'')?'lost the general election':/redistricted/.test(how||'')?'open seat (redistricted)':'open seat';

export function leavers({house,senate,research,elect,seats,removed}){
  const gone=new Set((removed?.people||[]).map(p=>p.id)),goneBio=new Set((removed?.people||[]).map(p=>p.bioguide).filter(Boolean));
  const out=[],kept=[],problems=[];
  const winners=new Set([...(research.races||[]),...(research.liteRaces||[])].filter(r=>r.chamber==='S').map(r=>r.result?.winner).filter(Boolean));
  const profiled=new Set([...(research.members||[]),...(research.cands||[])].map(p=>p.id));
  const raceOf=m=>(research.races||[]).find(r=>(r.keys||[]).includes(m.id)||r.inc===m.id)?.id||null;
  const add=(m,chamber,why,detail)=>{
    if(gone.has(m.id)||goneBio.has(m.bioguide)||out.some(o=>o.id===m.id))return;
    if(winners.has(m.id)){kept.push({id:m.id,name:m.name,why:'won a Senate seat, so they sit in the 120th Congress'});return;}
    out.push({id:m.id,name:m.name,party:m.party,chamber,bioguide:m.bioguide||null,fecCand:m.fecCand||null,profile:profiled.has(m.id)?'full':'basic',race:raceOf(m),inOffice:true,why,detail});
  };
  // House: public/house-seats.json says who won each of the 435 seats (a member who moved districts holds their new seat).
  // A sitting member who holds none of them, and won no Senate seat, is not in the 120th. The six delegates aren't in it.
  const holders=new Set(Object.values(seats?.seats||{}).map(x=>x.id).filter(Boolean));
  const predOf=new Map();
  for(const e of elect?.members||[]){const pred=predecessor(e.how);if(!pred)continue;
    const hits=house.members.filter(m=>m.state===e.state&&sameName(pred,m.name));
    if(hits.length===1)predOf.set(hits[0].id,e);else if(hits.length>1)problems.push(`${e.seat}: "${pred}" matches ${hits.map(h=>h.id).join(', ')}`);}
  const TERR=new Set(['AS','GU','MP','PR','VI','DC']);
  for(const m of house.members){
    if(m.delegate||TERR.has(m.state)||holders.has(m.id))continue;
    const e=predOf.get(m.id);
    if(e)add(m,'H',kindOf(e.how),`${e.seat}: ${e.how}; takes office: ${e.name}`);
    else add(m,'H','holds no seat in the 120th (another member holds theirs, or they were not on the ballot)',`${m.seat}: not among house-seats.json's winners`);
  }
  // Senate: senators whose term ends Jan. 3, 2027 and whose seat's race someone else won.
  for(const m of senate.senators.filter(s=>s.termEnd==='2027-01-03')){
    const races=[...(research.races||[]),...(research.liteRaces||[])].filter(r=>r.chamber==='S'&&String(r.state||r.id.split('-')[1]).slice(0,2).toUpperCase()===m.state||r.id==='S-'+m.state);
    const race=races.find(r=>(r.keys||[]).includes(m.id)||r.inc===m.id||(r.nominees||[]).some(n=>sameName(n.name,m.name)))||(races.length===1?races[0]:null);
    const w=race?.result?.winner;
    if(!race||!w){kept.push({id:m.id,name:m.name,why:'no decided 2026 race for their seat in the records'});continue;}
    if(w===m.id||(race.nominees||[]).some(n=>n.incumbent&&sameName(n.name,m.name)&&n.fecCand&&w===n.id))continue;
    const onBallot=(race.keys||[]).includes(m.id)||(race.nominees||[]).some(n=>sameName(n.name,m.name));
    if(onBallot){kept.push({id:m.id,name:m.name,why:'on the ballot and the race result does not name a different person clearly'});continue;}
    add(m,'S','not on the ballot (retiring or ran for another office)',`${race.id}: won by ${w}`);
  }
  return {out,kept,problems};
}

function main(){
  const apply=process.argv.includes('--apply');
  const removed=read('data/removed.json');
  const r=leavers({house:read('public/house.json'),senate:read('public/senate.json'),research:read('public/research.json'),elect:read('public/members-elect.json'),seats:read('public/house-seats.json'),removed});
  const by={};for(const o of r.out)(by[o.chamber+' · '+o.why]||=[]).push(o);
  for(const [k,v] of Object.entries(by))console.log(`\n${k} (${v.length})\n`+v.map(o=>`  ${o.name} (${o.party}) · ${o.detail}`).join('\n'));
  console.log(`\n${r.out.length} would leave. Kept:`);for(const k of r.kept)console.log(`  ${k.name}: ${k.why}`);
  if(r.problems.length)console.log('\nNeeds a person:\n'+r.problems.map(x=>'  '+x).join('\n'));
  if(!apply){console.log('\nNothing written (add --apply).');return;}
  const people=r.out.map(({detail,...o})=>({...o}));
  removed.people.push(...people);
  fs.writeFileSync(path.join(ROOT,'data/removed.json'),JSON.stringify(removed,null,1)+'\n');
  console.log(`\nAdded ${people.length} to data/removed.json (${removed.people.length} in all). Now run: node scripts/remove-people.mjs`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main();
