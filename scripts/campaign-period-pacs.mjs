// PAC money by type for members whose campaign committee later became a PAC (since Dec. 30, 2026, the owner's call). The FEC's
// candidate files show nothing for them once the committee is a PAC, so Big Money Independence waited. The committee's reports
// from the campaign period (form F3, from Jan. 1 of the cycle's first year until the first PAC report, form F3X) still hold every
// check. This reads them from the FEC's filed reports (docquery.fec.gov/dcdev/posted/<filing>.fec, line 11C rows, memo rows left
// out; scripts/fill-pac-lines.mjs rawPacRecords), and counts only the campaign period: money a leadership PAC or other PAC took after
// the switch is not campaign money. A member is written only when EVERY campaign-period report's checks add up to that report's own
// PAC total (line 11C) to within $1; otherwise nothing is written for them and the PAC part keeps waiting.
// Each check's giver is sorted by the FEC's committee registration (cm file, public/pac-types.js pacKind); a giver with no committee
// ID, or none on file, is counted as "other". party committees are left out, as the FEC's PAC total leaves them out.
// scripts/build-corporate-pacs.mjs puts each member's kinds into public/corporate-pacs.json (kinds) when the bulk files show none.
//   npm run campaign:pacs                    (FEC_API_KEY in .dev.vars)
// Reads data/converted-committees.json; writes data/campaign-period-pacs.json: {built, members: {id: {committee, start, end,
// subtotal, retrieved, nChecks, reports: [{report, filing, start, end, subtotal, retrieved, n}], kinds: {kind: dollars}}}}.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {requestSource} from '../src/sources.mjs';
import {rawPacRecords} from './fill-pac-lines.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const FEC='https://api.open.fec.gov/v1/';
const REPORT={Q1:'APR Q',Q2:'JUL Q',Q3:'OCT Q',YE:'YEAR-END','12P':'PRE-PRIMARY','12G':'PRE-GENERAL','12R':'PRE-RUNOFF','12S':'PRE-SPECIAL','30G':'POST-GENERAL','30R':'POST-RUNOFF','30S':'POST-SPECIAL',TER:'TERMINATION'};
const day=d=>String(d||'').slice(0,10);
// The form a filed report is: its second line starts with F3 (a campaign's report) or F3X (a PAC's or party's).
export const formOf=text=>{const l=String(text).split('\n',2)[1]||'';return (l.split('\x1c')[0]||'').trim();};
export const isCampaignForm=f=>/^F3(?!X)/.test(f)&&!/^F3L/.test(f);
// Line 11C of a campaign report's own summary (field 36 in format 8.x), to check the checks against.
export const summaryPac=text=>{const h=String(text).split('\n',2)[1]||'';const v=Number((h.split('\x1c')[36]||'').trim());return Number.isFinite(v)&&(h.split('\x1c')[36]||'').trim()!==''?v:null;};
// Each report once (the highest filing number of each type and start date), oldest first, from the cycle's start.
export function latestReports(reports,from){
  const best=new Map();
  for(const r of reports){if(day(r.coverage_end_date)<from)continue;const k=`${r.report_type}|${day(r.coverage_start_date)}`,o=best.get(k);if(!o||Number(r.file_number)>Number(o.file_number))best.set(k,r);}
  return [...best.values()].sort((a,b)=>day(a.coverage_start_date).localeCompare(day(b.coverage_start_date)));
}
const reportName=r=>`${REPORT[r.report_type]||r.report_type} ${r.report_year||day(r.coverage_end_date).slice(0,4)}`.trim();
const cents=x=>Math.round(x*100)/100;
// One committee's campaign period. reports: the FEC's report list; read(filing): the filed report's text; kindOf(committeeId): the
// giver's kind or null. Returns {ok:true, ...entry} or {ok:false, why}.
export async function campaignPeriod(committee,reports,read,kindOf,from){
  const reps=latestReports(reports,from);if(!reps.length)return {ok:false,why:'no reports in the period'};
  const kept=[],kinds={};let firstPac=null;
  for(const r of reps){
    const text=await read(r.file_number),form=formOf(text);
    if(!isCampaignForm(form)){firstPac??=r;continue;}
    if(firstPac)return {ok:false,why:`a campaign report (${reportName(r)}) comes after a PAC report (${reportName(firstPac)}), so the switch date is unclear`};
    const rows=rawPacRecords(text,r);if(!rows)return {ok:false,why:`${reportName(r)}: the filed report's layout isn't one this reads`};
    const subtotal=summaryPac(text),got=cents(rows.filter(x=>x.memo_code!=='X').reduce((t,x)=>t+x.contribution_receipt_amount,0));
    if(subtotal==null||Math.abs(got-subtotal)>=1)return {ok:false,why:`${reportName(r)}: its checks add up to $${got} but its PAC total is ${subtotal==null?'unreadable':'$'+subtotal}`};
    for(const x of rows){if(x.memo_code==='X')continue;const kind=x.contributor_id?(kindOf(x.contributor_id)||'other'):'other';if(kind==='party')continue;kinds[kind]=(kinds[kind]||0)+x.contribution_receipt_amount;}
    kept.push({report:reportName(r),filing:String(r.file_number),start:day(r.coverage_start_date),end:day(r.coverage_end_date),subtotal,retrieved:got,n:rows.filter(x=>x.memo_code!=='X').length});
  }
  if(!kept.length)return {ok:false,why:'no campaign (F3) reports in the period'};
  for(const k of Object.keys(kinds)){kinds[k]=cents(kinds[k]);if(!(kinds[k]>0))delete kinds[k];}
  return {ok:true,committee,start:kept[0].start,end:kept.at(-1).end,subtotal:cents(kept.reduce((t,x)=>t+x.subtotal,0)),retrieved:cents(kept.reduce((t,x)=>t+x.retrieved,0)),
    nChecks:kept.reduce((t,x)=>t+x.n,0),reports:kept,kinds,switchedAfter:firstPac?{report:reportName(firstPac),start:day(firstPac.coverage_start_date)}:null};
}
// The kinds to add to corporate-pacs.json: only for a member the bulk files show nothing for.
export function withCampaignPeriod(kinds,file){
  const out={...kinds};
  for(const [id,m] of Object.entries(file?.members||{})){if(!Object.values(out[id]||{}).some(a=>a>0)&&Object.keys(m.kinds||{}).length)out[id]=m.kinds;}
  return out;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const env=process.env,sleep=ms=>new Promise(r=>setTimeout(r,ms));
  if(!env.FEC_API_KEY){console.log('FEC_API_KEY is needed (in .dev.vars).');process.exit(1);}
  const get=async u=>{for(let k=0;;k++){await sleep(300);try{return await requestSource(u,env);}catch(e){if(k>=3)throw e;await sleep(/\b429\b/.test(e.message)?65000:2000*3**k);}}};
  const fetchText=async u=>{for(let k=0;;k++){try{const res=await fetch(u);if(!res.ok)throw new Error(`HTTP ${res.status}`);return new TextDecoder('latin1').decode(await res.arrayBuffer());}catch(e){if(k>=2)throw e;await sleep(3000*(k+1));}}};
  const cfg=JSON.parse(fs.readFileSync(path.join(ROOT,'data','converted-committees.json'),'utf8')),file=path.join(ROOT,'data','campaign-period-pacs.json');
  let prev={};try{prev=JSON.parse(fs.readFileSync(file,'utf8'));}catch{}
  // The committee master file (kind of each giver), from the FEC's bulk files, the same download scripts/build-corporate-pacs.mjs uses.
  const {download,lines,committeeKind}=await import('./build-corporate-pacs.mjs');
  const dir=path.join(ROOT,'.local','fec-bulk');fs.mkdirSync(dir,{recursive:true});
  const cycle=2026,from=`${cycle-1}-01-01`,cm=await download('cm26.zip',cycle,dir,false);
  const kinds=new Map();for await(const l of lines(cm.file,'cm.txt')){const k=committeeKind(l);if(k)kinds.set(k[0],k[1]);}
  const members={},failed={};
  for(const [id,cmte] of Object.entries(cfg.members)){
    try{
      const reports=[];let url=`${FEC}committee/${cmte}/reports/?cycle=${cycle}&per_page=100&sort=-coverage_end_date`;
      for(let page=1;url&&page<10;page++){const d=await get(url);reports.push(...(d.results||[]));url=d.pagination?.pages>page?`${FEC}committee/${cmte}/reports/?cycle=${cycle}&per_page=100&sort=-coverage_end_date&page=${page+1}`:null;}
      const reps=latestReports(reports,from).map(r=>String(r.file_number)).join(','),old=prev.members?.[id];
      if(old&&old.reportKey===reps&&old.switchedAfter!==undefined){members[id]=old;console.log(`${id}: unchanged since the last read`);continue;}
      const res=await campaignPeriod(cmte,reports,f=>fetchText(`https://docquery.fec.gov/dcdev/posted/${f}.fec`),c=>kinds.get(c),from);
      if(!res.ok){failed[id]=res.why;console.log(`${id}: not written: ${res.why}`);continue;}
      const {ok,...entry}=res;members[id]={...entry,reportKey:reps};
      console.log(`${id}: ${entry.reports.length} campaign reports (${entry.start} – ${entry.end}), ${entry.nChecks} checks, $${Math.round(entry.retrieved).toLocaleString('en-US')} of $${Math.round(entry.subtotal).toLocaleString('en-US')} in the reports' PAC totals${entry.switchedAfter?`; became a PAC with the ${entry.switchedAfter.report} report`:''}`);
    }catch(e){failed[id]=e.message;console.log(`${id}: ${e.message}; the last read is kept`);if(prev.members?.[id])members[id]=prev.members[id];}
  }
  fs.writeFileSync(file,JSON.stringify({about:'PAC money by type for members whose campaign committee became a PAC: the checks in its campaign-period reports only. See scripts/campaign-period-pacs.mjs.',built:new Date().toISOString().slice(0,10),members,failed},null,2)+'\n');
  console.log('\nWrote data/campaign-period-pacs.json. Now run npm run corporate:pacs (or wait for the weekly run) to put the kinds into public/corporate-pacs.json.');
}
