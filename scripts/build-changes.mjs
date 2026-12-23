// Which numbers profiles show changed since yesterday, for the red dots (public/changes.js). Compares the figures the page
// would show now (Attendance's missed votes, Lawmaking's share of bills that advanced) with the snapshot saved last time
// (data/changes-snapshot.json), and adds what changed to public/changes.json, which keeps 14 days. The first run only saves
// the snapshot, so nothing shows as changed. Only outside data moves a figure: both days use the same formulas.
//   node scripts/build-changes.mjs
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {trackedValues,diffValues,mergeLog} from '../public/changes.js';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const rd=f=>{try{return JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));}catch{return null;}};
export const SNAP='data/changes-snapshot.json',OUT='public/changes.json';
export function run(at=new Date().toISOString()){
  const next=trackedValues(rd('public/attendance.json'),rd('public/get-it-done.json'));
  if(!Object.keys(next).length)throw new Error('No attendance or sponsored-bills records to compare');
  const prev=rd(SNAP)?.people,old=rd(OUT);
  const fresh=prev?diffValues(prev,next):[];
  const entries=mergeLog(old?.entries,fresh,at);
  fs.writeFileSync(path.join(ROOT,SNAP),JSON.stringify({about:'The figures public/changes.json compares against (scripts/build-changes.mjs).',at,people:next})+'\n');
  fs.writeFileSync(path.join(ROOT,OUT),JSON.stringify({about:'Numbers on profiles that changed in the last 14 days because new outside data came in, for the red dots (public/changes.js). Written by scripts/build-changes.mjs.',built:at,entries},null,1)+'\n');
  return {fresh:fresh.length,kept:entries.length,people:Object.keys(next).length};
}
if(process.argv[1]===fileURLToPath(import.meta.url))console.log(run());
