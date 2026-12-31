// How far the House trade-report re-read has got (since Dec. 31, 2026): reports filed in 2025 or later that the site
// couldn't read, which haven't been tried again by the current reader (no reader version on them). It is 0 when the
// re-read has finished. Reads this computer's records (.local/records.sqlite); with --seed, the bundled snapshot in
// data/seed/ instead (what the repo holds).
//   npm run house:reread -- --now     also makes every House trade check due now, so npm start starts the re-read at its next
//                                     minute instead of when each check's day is up (they run once a day, and work through
//                                     the reports a few pages a minute: with 800 or so to read, expect a few hours)
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {PTR_READER,PTR_RETRY_FROM} from '../src/feeds.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const payloads=process.argv.includes('--seed')
  ?fs.readFileSync(path.join(root,'data','seed','trades-house.jsonl'),'utf8').split('\n').filter(Boolean).map(l=>{const j=JSON.parse(l);return {who:j.subject,snap:j.snapshot};})
  :new DatabaseSync(path.join(root,'.local','records.sqlite'),{readOnly:true}).prepare("SELECT j.subject who,s.payload FROM jobs j JOIN snapshots s ON s.job_id=j.id WHERE j.kind='trades-house'").all().map(r=>({who:r.who,snap:JSON.parse(r.payload)}));
if(process.argv.includes('--now')&&!process.argv.includes('--seed')){
  const db=new DatabaseSync(path.join(root,'.local','records.sqlite'));
  db.exec('PRAGMA busy_timeout=10000');
  const r=db.prepare("UPDATE jobs SET next_due=0 WHERE kind='trades-house' AND status!='blocked'").run();
  console.log(`${r.changes} House trade checks are now due; npm start picks them up within a minute.`);
  db.close();
}
let waiting=0,people=0,tried=0;
for(const {who,snap} of payloads){
  const un=(snap?.unread||[]).filter(u=>String(u.filed||'')>=PTR_RETRY_FROM);
  const left=un.filter(u=>u.v!==PTR_READER).length;
  waiting+=left;tried+=un.length-left;if(left)people++;
}
console.log(`House trade reports filed since ${PTR_RETRY_FROM} that still wait for the new reader: ${waiting} (${people} members). Tried again and still unreadable (paper, mostly): ${tried}.`);
console.log(waiting===0?'The re-read has finished.':'Not finished: let npm start keep running and run this again later.');
