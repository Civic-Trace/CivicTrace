// Every corporate PAC check, and every refund of one, for the people who get the +1 for pledging to refuse corporate
// PAC money (added Dec. 28, 2026): read from the FEC's itemized receipts (Schedule A) and refunds (Schedule B) of each
// person's campaign committee, from the year of their pledge on. A PAC is corporate by public/pac-types.js pacKind (the
// FEC committee record), the same rule as the site. Each check is put before / during / after the pledge date by its
// own date (pledgeSince, public/pledges.js); a check a refund by the same PAC (same amount or more, after it) cancels is
// marked refunded. Needs FEC_API_KEY (.dev.vars), or FEC_API_KEY=header in a cloud session. Writes
// data/pledge-corporate-checks.json (nothing else) and prints a table; it changes no score or pledge entry.
//   npm run pledges:corporate
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {pacKind} from '../public/pac-types.js';
import {pledgeSince,reportTiming} from '../public/pledges.js';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),OUT='data/pledge-corporate-checks.json';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

// Pure part (tested): the checks from one person's receipts, refunds and committee records.
//   receipts: [{cid, name, amount, date}]   checks from committees (Schedule A)
//   refunds:  [{cid, amount, date}]          refunds the campaign paid to committees (Schedule B)
//   cmtes:    {cid: [name, committee type, designation, organization type]}
// Returns {checks:[{pac,cid,amount,date,when,refunded}], totals:{before,during,after,refunded}, unknown:[cids]}.
export function classifyChecks({receipts,refunds,cmtes,since,dated=true}){
  const left=new Map();for(const r of refunds||[])left.set(r.cid,[...(left.get(r.cid)||[]),{...r}]);
  const checks=[],unknown=new Set();
  for(const r of [...receipts].sort((a,b)=>String(a.date).localeCompare(String(b.date)))){
    const rec=cmtes[r.cid];if(!rec){unknown.add(r.cid);continue;}
    if(pacKind(rec)!=='corporate')continue;
    // a refund of at least the amount, on or after the check, by the same PAC cancels it
    const list=left.get(r.cid)||[],i=list.findIndex(f=>f.amount>=r.amount-0.005&&String(f.date)>=String(r.date));
    const refunded=i>=0;if(refunded)list.splice(i,1);
    // the day is the report's whole span here: a check dated before the pledge day is before it
    const when=!since?'after':r.date<since?'before':r.date===since?'during':'after';
    checks.push({pac:rec[0]||r.name,cid:r.cid,amount:r.amount,date:r.date,when,refunded,undatedPledge:!dated&&when==='before'});
  }
  const sum=f=>Math.round(checks.filter(f).reduce((t,c)=>t+c.amount,0)*100)/100;
  return {checks,totals:{before:sum(c=>!c.refunded&&c.when==='before'),during:sum(c=>!c.refunded&&c.when==='during'),after:sum(c=>!c.refunded&&c.when==='after'),refunded:sum(c=>c.refunded)},unknown:[...unknown]};
}
export {reportTiming};

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const key=process.env.FEC_API_KEY;if(!key){console.error('FEC_API_KEY is not set (put it in .dev.vars, see .dev.vars.example).');process.exit(1);}
  // --from=2025 reads only 2025 on (the big campaigns' older years are slow at the FEC).
  const FROM=Number((process.argv.find(a=>a.startsWith('--from='))||'').slice(7))||0;
  const research=JSON.parse(fs.readFileSync(path.join(ROOT,'public/research.json'),'utf8'));
  const url=(p,q)=>`https://api.open.fec.gov/v1/${p}?${key==='header'?'':`api_key=${encodeURIComponent(key)}&`}${new URLSearchParams(q)}`;
  // Each request gives up after 60 seconds and is asked again (a slow FEC query once hung for 5 minutes and killed the run).
  const get=async u=>{for(let t=0;t<6;t++){let r;try{r=await fetch(u,{signal:AbortSignal.timeout(60000)});}catch(e){console.log(`    (no answer, asking again ${t+1} of 6)`);await sleep(3000*(t+1));continue;}if(r.ok)return r.json();if(r.status===429||r.status>=500){await sleep(4000*(t+1));continue;}throw new Error(`${r.status} ${u.replace(/api_key=[^&]+/,'api_key=…')}`);}throw new Error('FEC kept refusing '+u.replace(/api_key=[^&]+/,'api_key=…'));};
  // Schedule A / B, keyset-paged (100 a page).
  async function pages(p,q){console.log(`    reading ${p.replace('schedules/','')} ${q.two_year_transaction_period}…`);const out=[];let last={};for(let n=0;n<200;n++){const j=await get(url(p,{...q,per_page:100,...last}));out.push(...(j.results||[]));const li=j.pagination?.last_indexes;if(!li||!(j.results||[]).length)break;last=li;await sleep(300);}return out;}
  const cmteCache={};
  async function cmte(cid){if(cmteCache[cid])return cmteCache[cid];const j=await get(url(`committee/${cid}/`,{}));const c=(j.results||[])[0];await sleep(300);return cmteCache[cid]=c?[c.name,c.committee_type,c.designation,c.organization_type]:null;}
  const people=[...research.members,...research.cands,...(research.featured||[])];
  const rows=[];
  console.log('Reading the FEC for each person with a corporate-PAC pledge (the file is saved after each person)…');
  for(const p of people){
    const x=(p.statements||[]).find(s=>s.pledge?.kind==='corporate-pac');if(!x||!p.camp?.cmteId)continue;
    const since=pledgeSince(x),from=Math.max(2018,FROM,Number((since||x.said?.date||'2025').slice(0,4)));
    const periods=[];for(let y=from%2?from+1:from;y<=2026;y+=2)periods.push(y);if(!periods.length)periods.push(2026);
    const receipts=[],refunds=[];
    for(const per of periods){
      for(const r of await pages('schedules/schedule_a/',{committee_id:p.camp.cmteId,two_year_transaction_period:per,line_number:'F3-11C'}))
        if(r.contributor_id&&!r.memo_code&&r.contribution_receipt_amount>0)receipts.push({cid:r.contributor_id,name:r.contributor_name,amount:r.contribution_receipt_amount,date:(r.contribution_receipt_date||'').slice(0,10)});
      for(const r of await pages('schedules/schedule_b/',{committee_id:p.camp.cmteId,two_year_transaction_period:per,disbursement_description:'REFUND'}))
        if(r.recipient_committee_id)refunds.push({cid:r.recipient_committee_id,amount:r.disbursement_amount,date:(r.disbursement_date||'').slice(0,10)});
    }
    const cmtes={};for(const cid of new Set(receipts.map(r=>r.cid)))cmtes[cid]=await cmte(cid);
    const res=classifyChecks({receipts,refunds,cmtes,since,dated:x.pledge.dated!==false});
    rows.push({id:p.id,name:p.name,pledge:x.said?.date||null,since,dated:x.pledge.dated!==false,committee:p.camp.cmteId,periods,...res});
    fs.writeFileSync(path.join(ROOT,OUT),JSON.stringify({about:'Corporate PAC checks and refunds for people with a corporate-PAC pledge, from the FEC (scripts/pledge-corporate-checks.mjs). Not used by any score.',built:new Date().toISOString().slice(0,10),people:rows},null,1)+'\n');
    const t=res.totals;console.log(`${p.name.padEnd(22)} since ${since||'always'}: before $${t.before.toLocaleString()}, during $${t.during.toLocaleString()}, after $${t.after.toLocaleString()}, refunded $${t.refunded.toLocaleString()}`);
    for(const c of res.checks)console.log(`    ${c.when.padEnd(6)} ${c.date} ${c.pac}: $${c.amount.toLocaleString()}${c.refunded?' (refunded)':''}`);
  }
  fs.writeFileSync(path.join(ROOT,OUT),JSON.stringify({about:'Corporate PAC checks and refunds for people with a corporate-PAC pledge, from the FEC (scripts/pledge-corporate-checks.mjs). Not used by any score.',built:new Date().toISOString().slice(0,10),people:rows},null,1)+'\n');
  console.log(`\nWrote ${OUT}.`);
}
