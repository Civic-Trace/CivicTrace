// Every corporate PAC check, and every refund of one, for the people who get the +1 for pledging to refuse corporate
// PAC money (added Dec. 28, 2026). Read from the FEC's bulk files, with no key and no slow API: pas2 (each PAC's checks
// to candidate committees; a refund the PAC reports comes as a negative check) and cm (each committee's registration, for
// its type), cycle by cycle from the year of each pledge. A PAC is corporate by public/pac-types.js pacKind, the same
// rule as the site. Each check is put before / during / after the pledge date by its own date (pledgeSince,
// public/pledges.js). A refund only the campaign reported (the PAC hasn't) isn't in these files. The files are saved in
// .local/fec-bulk/. Writes public/pledge-corporate-checks.json, which the pledge check on each profile reads (public/pledges.js).
//   npm run pledges:corporate            (--from=2025 reads only 2025 on)
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {committeeKind,download,lines} from './build-corporate-pacs.mjs';
import {pacKind} from '../public/pac-types.js';
import {pledgeSince,reportTiming} from '../public/pledges.js';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),OUT='public/pledge-corporate-checks.json';

// Pure part (tested): the checks from one person's receipts, refunds and committee records.
//   receipts: [{cid, amount, date}]   checks from committees; a negative one is the PAC's report of a refund
//   refunds:  [{cid, amount, date}]   other refunds, if known
//   cmtes:    {cid: [name, committee type, designation, organization type]}
// Returns {checks:[{pac,cid,amount,date,when,refunded}], totals:{before,during,after,refunded}, unknown:[cids]}.
export function classifyChecks({receipts:all,refunds:given,cmtes,since,dated=true}){
  const receipts=all.filter(r=>r.amount>0),refunds=[...(given||[]),...all.filter(r=>r.amount<0).map(r=>({cid:r.cid,amount:-r.amount,date:r.date}))];
  const left=new Map();for(const r of refunds)left.set(r.cid,[...(left.get(r.cid)||[]),{...r}]);
  const checks=[],unknown=new Set();
  for(const r of [...receipts].sort((a,b)=>String(a.date).localeCompare(String(b.date)))){
    const rec=cmtes[r.cid];if(!rec){unknown.add(r.cid);continue;}
    if(pacKind(rec)!=='corporate')continue;
    // a refund of at least the amount, on or after the check, by the same PAC cancels it
    const list=left.get(r.cid)||[],i=list.findIndex(f=>f.amount>=r.amount-0.005&&String(f.date)>=String(r.date));
    const refunded=i>=0;if(refunded)list.splice(i,1);
    const when=!since?'after':r.date<since?'before':r.date===since?'during':'after';
    checks.push({pac:rec[0]||r.name,cid:r.cid,amount:r.amount,date:r.date,when,refunded,tp:rec[1]||null,org:rec[3]||null,conn:rec[4]||null});
  }
  const sum=f=>Math.round(checks.filter(f).reduce((t,c)=>t+c.amount,0)*100)/100;
  return {checks,totals:{before:sum(c=>!c.refunded&&c.when==='before'),during:sum(c=>!c.refunded&&c.when==='during'),after:sum(c=>!c.refunded&&c.when==='after'),refunded:sum(c=>c.refunded)},unknown:[...unknown]};
}
export {reportTiming};
// The last calendar quarter end on or before a date (YYYY-MM-DD): the reports for it are filed 15 days later.
export const lastQuarterEnd=d=>{const y=d.getUTCFullYear(),m=d.getUTCMonth();const q=[[2,31],[5,30],[8,30],[11,31]].filter(([mm,dd])=>Date.UTC(y,mm,dd)<=d.getTime()).at(-1);return q?`${y}-${String(q[0]+1).padStart(2,'0')}-${q[1]}`:`${y-1}-12-31`;};

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const research=JSON.parse(fs.readFileSync(path.join(ROOT,'public/research.json'),'utf8'));
  const dir=path.join(ROOT,'.local/fec-bulk');fs.mkdirSync(dir,{recursive:true});
  const iso=dt=>/^\d{8}$/.test(dt||'')?`${dt.slice(4)}-${dt.slice(0,2)}-${dt.slice(2,4)}`:'';
  const FROM=Number((process.argv.find(a=>a.startsWith('--from='))||'').slice(7))||0;
  const people=[...research.members,...research.cands,...(research.featured||[])].map(p=>({p,x:(p.statements||[]).find(s=>s.pledge?.kind==='corporate-pac')})).filter(q=>q.x&&q.p.camp?.cmteId);
  const startYear=({p,x})=>Math.max(2018,FROM,Number((pledgeSince(x)||x.said?.date||'2025').slice(0,4)));
  const cycles=new Set();
  for(const q of people)for(let y=startYear(q)%2?startYear(q)+1:startYear(q);y<=2026;y+=2)cycles.add(y);
  if(!cycles.size)cycles.add(2026);
  const byPerson=new Map(people.map(({p})=>[p.id,{receipts:[],cmtes:{}}]));
  for(const cy of [...cycles].sort()){
    const yy=String(cy).slice(2),old=cy<2026?Infinity:undefined,cm=await download(`cm${yy}.zip`,cy,dir,false,old),pas2=await download(`pas2${yy}.zip`,cy,dir,false,old);
    const rec=new Map(),candOf=new Map();
    for await(const line of lines(cm.file,'cm.txt')){const c=line.split('|'),k=committeeKind(line);if(k){rec.set(k[0],[c[1],c[9],c[8],c[12],c[13]||'']);if(k[3])candOf.set(k[0],k[3]);}}
    const want=new Map();for(const {p} of people){want.set(p.camp.cmteId,p.id);const cand=candOf.get(p.camp.cmteId);if(cand)want.set(cand,p.id);}
    for await(const line of lines(pas2.file,'itpas2.txt')){
      const c=line.split('|');if(c.length<22||(c[5]!=='24K'&&c[5]!=='24Z')||c[19])continue;
      const id=want.get(c[15])||want.get(c[16]);if(!id)continue;const amount=Number(c[14]);if(!amount)continue;
      const o=byPerson.get(id);o.receipts.push({cid:c[0],amount,date:iso(c[13])});if(rec.has(c[0]))o.cmtes[c[0]]=rec.get(c[0]);
    }
    console.log(`read ${cy}`);
  }
  const rows=[];
  for(const {p,x} of people){
    const since=pledgeSince(x),o=byPerson.get(p.id),first=`${String(since||x.said?.date||'2025').slice(0,4)}-01-01`;
    const res=classifyChecks({receipts:o.receipts.filter(r=>r.date>=first),refunds:[],cmtes:o.cmtes,since,dated:x.pledge.dated!==false});
    rows.push({id:p.id,name:p.name,pledge:x.said?.date||null,since,dated:x.pledge.dated!==false,committee:p.camp.cmteId,...res});
    const t=res.totals;console.log(`\n${p.name} (pledge ${since||'always'}${x.pledge.dated===false?', date is only when the page was seen':''}): before $${t.before.toLocaleString()}, during $${t.during.toLocaleString()}, after $${t.after.toLocaleString()}, refunded $${t.refunded.toLocaleString()}${res.unknown.length?`, ${res.unknown.length} giver(s) with no registration on file`:''}`);
    for(const c of res.checks)console.log(`    ${c.when.padEnd(6)} ${c.date} ${c.pac}: $${c.amount.toLocaleString()}${c.refunded?' (refunded)':''}`);
  }
  fs.writeFileSync(path.join(ROOT,OUT),JSON.stringify({about:'Corporate PAC checks for people with a corporate-PAC pledge, from the FEC bulk files pas2 and cm (scripts/pledge-corporate-checks.mjs). The pledge check reads it (public/pledges.js); through is the last quarter end whose reports have had time to be filed.',built:new Date().toISOString().slice(0,10),through:lastQuarterEnd(new Date(Date.now()-45*864e5)),people:rows},null,1)+'\n');
  console.log(`\nWrote ${OUT}.`);
}
