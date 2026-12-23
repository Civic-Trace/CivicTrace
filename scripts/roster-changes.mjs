// Lists every change the House and Senate directories (public/house.json, public/senate.json) need to match the official
// roster (congress-legislators, public domain, no key), and writes nothing to them.
//   node scripts/roster-changes.mjs                  download the current roster files, print the changes, save the list
//   node scripts/roster-changes.mjs --dir <dir>      use copies already downloaded (same file names, .json)
//   node scripts/roster-changes.mjs --site <dir>     compare against house.json and senate.json in <dir> instead of public/
//   node scripts/roster-changes.mjs --apply          then run scripts/build-senate.mjs and scripts/build-house.mjs to make them
// Why: the directories were only rebuilt when a new Congress starts, so a mid-term swap (Kevin Hern, House to Senate, Nov. 30,
// 2026, with Mark Tedford taking his seat; Sherrod Brown joining the Senate Dec. 15) stayed wrong until Jan. 3. The daily job
// (scripts/autopilot.mjs, "roster") prints this list and saves it to data/roster-changes.json for the owner to look over; nothing
// is applied until --apply is added to that job's steps.
// Each change names the roster's own record as its source: the term's start date and how it began (election, appointment,
// special election), or the end of the last term for someone who left. Matching is by Bioguide ID, never by name.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {loadFiles} from './build-ids.mjs';
import {addSenators} from './build-senate.mjs';
import {addMembers} from './build-house.mjs';
import {removedList} from './remove-people.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const SRC='https://github.com/unitedstates/congress-legislators';
const seatOf=m=>m.seat||(m.district!=null?`${m.state}-${Number(m.district)||'AL'}`:m.state);
const FIELDS=[['party','party'],['state','state'],['district','district'],['termEnd','term end'],['nextElection','next election'],['class','Senate class']];

// current: the roster's legislators-current; historical: legislators-historical (for who left, and when). site: {senators, lostSeats}
// and {members, lostSeats} as the directory files have them now; next: what scripts/build-senate.mjs and build-house.mjs would write.
export function rosterChanges({current,historical,site,next,removed=new Set()}){
  const out=[],by=new Map([...current,...historical].map(x=>[x.id.bioguide,x]));
  const chamberOf=b=>{const t=by.get(b)?.terms?.at(-1);return t?.type==='sen'?'Senate':t?.type==='rep'?'House':null;};
  const how=b=>{const t=by.get(b)?.terms?.at(-1);return t?`${t.type==='sen'?'Senate':'House'} term from ${t.start}${t.how?` (${t.how})`:''} to ${t.end}`:'not in the roster';};
  for(const [chamber,key,lostKey] of [['Senate','senators','lostSeats'],['House','members','lostSeats']]){
    const now=new Map(site[chamber][key].map(m=>[m.bioguide,m])),then=new Map(next[chamber][key].map(m=>[m.bioguide,m]));
    for(const [b,m] of then)if(!now.has(b)){
      const other=chamber==='Senate'?site.House.members.find(x=>x.bioguide===b):site.Senate.senators.find(x=>x.bioguide===b);
      out.push({kind:other?'moved':'added',chamber,id:m.id,name:m.name,bioguide:b,party:m.party,seat:seatOf(m),from:other?`${other.name}'s ${chamber==='Senate'?'House':'Senate'} seat ${seatOf(other)}`:null,source:how(b)+` (${SRC})`});
    }
    for(const [b,m] of now)if(!then.has(b)){
      const gone=removed.has(b),c=chamberOf(b),to=c&&c!==chamber?c:null;
      out.push({kind:to?'moved-out':gone?'removed':'left',chamber,id:m.id,name:m.name,bioguide:b,party:m.party,seat:seatOf(m),to,source:to?how(b)+` (${SRC})`:`last term ${by.get(b)?.terms?.at(-1)?.start||'?'} to ${by.get(b)?.terms?.at(-1)?.end||'?'}, ${by.has(b)?'in the roster':'not in the roster'} (${SRC})`});
    }
    for(const [b,m] of then){
      const o=now.get(b);if(!o)continue;
      const diffs=FIELDS.filter(([k])=>String(o[k]??'')!==String(m[k]??'')).map(([k,l])=>`${l}: ${o[k]??'none'} → ${m[k]??'none'}`);
      if(diffs.length)out.push({kind:'relabeled',chamber,id:m.id,name:m.name,bioguide:b,party:m.party,seat:seatOf(m),changes:diffs,source:how(b)+` (${SRC})`});
    }
    // Seats of members who lost in 2026 and serve until their terms end.
    const lk=s=>`${s.state}|${s.district??''}`,ln=new Map(site[chamber][lostKey].map(s=>[lk(s),s])),lt=new Map(next[chamber][lostKey].map(s=>[lk(s),s]));
    for(const [k,s] of ln)if(!lt.has(k))out.push({kind:'lost-seat-closed',chamber,name:s.name||null,seat:seatOf(s),party:s.party,source:`the member no longer holds the seat in the roster (${SRC})`});
    for(const [k,s] of lt)if(!ln.has(k))out.push({kind:'lost-seat-added',chamber,name:s.name||null,seat:seatOf(s),party:s.party,source:`removed list (data/removed.json) and the roster still lists them (${SRC})`});
  }
  return out;
}
const LABEL={added:'joins',moved:'moves chambers (joins)','moved-out':'moves chambers (leaves)',left:'leaves the list',removed:'leaves the list (already taken off the site)',relabeled:'relabeled','lost-seat-closed':'lost seat dropped','lost-seat-added':'lost seat listed'};
export function describe(c){
  const who=c.name?`${c.name} (${c.party||'?'}-${c.seat})`:`${c.party||'?'} seat ${c.seat}`;
  const extra=c.kind==='relabeled'?` ${c.changes.join('; ')}`:c.kind==='moved'?` from ${c.from}`:c.kind==='moved-out'?` to the ${c.to}`:'';
  return `${c.chamber}: ${LABEL[c.kind]}: ${who}${extra}. Source: ${c.source}`;
}

async function main(){
  const arg=n=>{const i=process.argv.indexOf(n);return i>0?process.argv[i+1]:null;};
  const files=await loadFiles(arg('--dir')),site=arg('--site')||path.join(ROOT,'public');
  const config=read(path.join(ROOT,'data/config.json')),research=read(path.join(ROOT,'public/research.json')),R=removedList(ROOT);
  const cur={Senate:read(path.join(site,'senate.json')),House:read(path.join(site,'house.json'))};
  const s=addSenators(files[0],structuredClone(config),research,R.bioguides),h=addMembers(files[0],structuredClone(config),research,R.bioguides);
  const changes=rosterChanges({current:files[0],historical:files[1],removed:R.bioguides,site:{Senate:cur.Senate,House:cur.House},next:{Senate:{senators:s.senators,lostSeats:s.lostSeats},House:{members:h.members,lostSeats:h.lostSeats}}});
  console.log(changes.length?`${changes.length} changes to the House and Senate lists:\n`+changes.map(c=>' - '+describe(c)).join('\n'):'The House and Senate lists match the roster.');
  const file=path.join(ROOT,'data','roster-changes.json'),prev=fs.existsSync(file)?read(file):null;
  // Only the default run saves the list (a run against another folder is a what-if), and only when it changed, so a quiet day leaves no diff.
  if(!arg('--site')){
    const body={about:'What the House and Senate lists need to match the official roster (scripts/roster-changes.mjs, daily). Empty once npm run house:build and npm run senate:build have been run.',checked:new Date().toISOString().slice(0,10),changes};
    if(!prev||JSON.stringify(prev.changes)!==JSON.stringify(changes))fs.writeFileSync(file,JSON.stringify(body,null,1)+'\n');
  }
  if(process.argv.includes('--apply')&&changes.length){
    const d=arg('--dir')?['--dir',arg('--dir')]:[];
    for(const sc of ['build-senate.mjs','build-house.mjs']){const r=spawnSync(process.execPath,[path.join(ROOT,'scripts',sc),...d],{stdio:'inherit'});if(r.status)process.exit(r.status);}
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
