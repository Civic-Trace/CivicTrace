// Saves every senator's and House member's Big Money Independence grade to data/bmi-scores.json (since Dec. 24, 2026), so the
// Parties page can average them. The grade is worked out by the page itself from the running local server's records
// (the same numbers the Rankings page shows), so this opens the Rankings page in a headless browser (Playwright, the same
// one the Senate reports use) and reads what it worked out. Someone not graded (provisional, or still waiting on records) is
// saved as null: unknown is not zero, and the Parties page leaves them out of the average.
//   npm run bmi:scores      (with npm start running)
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const OUT='data/bmi-scores.json';
const read=f=>JSON.parse(fs.readFileSync(fileURLToPath(new URL(`../${f}`,import.meta.url)),'utf8'));
// rows: the Rankings page's rows ([{id, scores:{unbought}}]); only sitting senators and House members are kept.
export function pick(rows,ids){
  const out={};
  for(const r of rows){if(!ids.has(r.id))continue;const v=r.scores?.unbought;out[r.id]=Number.isFinite(v)?Math.round(v*10)/10:null;}
  return out;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  const base=process.env.LEDGER_URL||`http://127.0.0.1:${process.env.PORT||8787}`;
  try{const r=await fetch(`${base}/api/finance-overview`,{cache:'no-store'});if(!r.ok)throw new Error(`HTTP ${r.status}`);}
  catch(e){console.log(`The local server isn't answering at ${base} (${e.message}). Start it with npm start, then run this again.`);process.exit(1);}
  let chromium;try{({chromium}=await import('playwright'));}catch{console.log("Playwright isn't installed. In Terminal: npm install && npx playwright install chromium");process.exit(1);}
  const ids=new Set([...read('public/senate.json').senators,...read('public/house.json').members].map(p=>p.id));
  const browser=await chromium.launch();let rows;
  try{
    const page=await browser.newPage();
    await page.goto(`${base}/#rankings`,{waitUntil:'load'});
    await page.waitForFunction(()=>window.__civicRanks?.withRecords,null,{timeout:120000});
    rows=await page.evaluate(()=>window.__civicRanks.rows.map(r=>({id:r.id,scores:{unbought:r.scores.unbought}})));
  }catch(e){console.log(`Couldn't read the Rankings page's grades: ${e.message.split('\n')[0]}`);process.exit(1);}
  finally{await browser.close();}
  const scores=pick(rows,ids),graded=Object.values(scores).filter(v=>v!=null).length;
  if(!graded){console.log('No Big Money Independence grade came back, so nothing was saved (the old file stays).');process.exit(1);}
  const file=fileURLToPath(new URL(`../${OUT}`,import.meta.url));
  fs.writeFileSync(file,JSON.stringify({about:"Each sitting senator's and House member's Big Money Independence grade (a percentage; null = not graded yet), as the Rankings page worked it out from the records of the computer that runs npm start (npm run bmi:scores, monthly on autopilot). The Parties page averages these.",
    built:new Date().toISOString().slice(0,10),graded,members:Object.keys(scores).length,scores},null,1)+'\n');
  console.log(`Saved ${OUT}: ${graded} of ${Object.keys(scores).length} members graded.`);
}
