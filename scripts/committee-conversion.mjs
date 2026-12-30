// When a member's campaign committee became a PAC (since Dec. 30, 2026). Zinke, Julie Johnson, Watson Coleman and Everton Blair
// Jr. have no PAC-by-type total because the FEC's 2026 files link their candidate IDs to PACs, not campaign committees (Zinke's
// 2024 "ZINKE FOR CONGRESS" is now the Commander Zinke Leadership Fund; Johnson's is Don't Mess With Texas Action Fund; Watson
// Coleman's is Because Women Can PAC; Blair's C00901157 was never a campaign committee). This reads each committee's history and
// reports from the FEC (FEC_API_KEY in .dev.vars) and prints when it stopped filing campaign reports (form F3) and started filing
// PAC reports (form F3X), with each report's coverage dates and PAC-contribution line, so the campaign's own period can be told
// from the PAC's. Read-only: nothing is written.
//   npm run committees:convert
//   npm run committees:convert -- C00778159,C00843003      other committees
import {pathToFileURL} from 'node:url';
import {requestSource} from '../src/sources.mjs';

const FEC='https://api.open.fec.gov/v1/';
export const DEFAULTS={'Zinke':'C00778159','Julie Johnson':'C00843003','Watson Coleman':'C00558437','Everton Blair Jr.':'C00901157'};
// The committee's reports in date order, each with the kind of committee that filed it: F3 is a candidate's campaign report,
// F3X a PAC or party report. The FEC's reports often don't name the form (blank below); then the committee's history (name, type and
// designation by cycle, P = a candidate's principal campaign committee) is the evidence, and conversionCycle reads it. converted: the first F3X report after the last F3 one (null if it never filed an F3, or never an F3X).
export function conversion(reports){
  const rows=[...reports].map(r=>({form:String(r.form_type||''),type:r.report_type_full||r.report_type,start:String(r.coverage_start_date||'').slice(0,10),end:String(r.coverage_end_date||'').slice(0,10),
    file:r.file_number,pac:r.other_political_committee_contributions_period??r.other_political_committee_contributions??null,receipts:r.total_receipts_period??null})).sort((a,b)=>a.end.localeCompare(b.end));
  const isCampaign=r=>/^F3(?!X)/.test(r.form),isPac=r=>/^F3X/.test(r.form);
  const lastF3=[...rows].reverse().find(isCampaign)||null,firstF3X=rows.find(r=>isPac(r)&&(!lastF3||r.end>lastF3.end))||null;
  return {rows,lastCampaign:lastF3,firstPac:firstF3X};
}
// From the committee's history ([{cycle, designation}]): the cycle it last was a principal campaign committee (P), and the first cycle
// after that it was something else; null when it never was a campaign committee, or still is.
export function conversionCycle(history){
  const h=[...history].filter(x=>x.cycle).sort((a,b)=>a.cycle-b.cycle),lastP=[...h].reverse().find(x=>x.designation==='P');
  if(!lastP)return null;
  const next=h.find(x=>x.cycle>lastP.cycle&&x.designation!=='P');
  return next?{lastCampaignCycle:lastP.cycle,firstOtherCycle:next.cycle,designation:next.designation}:null;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const env=process.env,sleep=ms=>new Promise(r=>setTimeout(r,ms));
  if(!env.FEC_API_KEY){console.log('FEC_API_KEY is needed (in .dev.vars).');process.exit(1);}
  const get=async u=>{for(let k=0;;k++){await sleep(300);try{return await requestSource(u,env);}catch(e){if(k>=3)throw e;await sleep(/\b429\b/.test(e.message)?65000:2000*3**k);}}};
  const arg=process.argv[2]&&/^C\d{8}/.test(process.argv[2])?process.argv[2].split(','):null;
  const list=arg?arg.map(id=>[id,id]):Object.entries(DEFAULTS).map(([n,id])=>[n,id]);
  for(const [name,id] of list){
    console.log(`\n${name} (${id})`);
    try{
      const h=await get(`${FEC}committee/${id}/history/?per_page=100&sort=-cycle`);
      for(const x of h.results||[])console.log(`  ${x.cycle}: ${x.name} | type ${x.committee_type} | designation ${x.designation} | filing ${x.filing_frequency||'?'}`);
      const cv=conversionCycle(h.results||[]);
      console.log(cv?`  history: last a campaign committee in ${cv.lastCampaignCycle}; since ${cv.firstOtherCycle} designation ${cv.designation}`:'  history: never a principal campaign committee in the FEC history, or still is');
      const reports=[];
      for(const cycle of [2024,2026]){try{const d=await get(`${FEC}committee/${id}/reports/?cycle=${cycle}&per_page=100&sort=-coverage_end_date`);reports.push(...(d.results||[]));}catch(e){if(!/\b404\b/.test(e.message))throw e;console.log(`  no reports filed for ${cycle}`);}}
      const c=conversion(reports);
      for(const r of c.rows)console.log(`  ${(r.form||'-').padEnd(5)} ${String(r.type).padEnd(24)} ${r.start} – ${r.end}  filing ${r.file}  other PAC money ${r.pac==null?'n/a':'$'+Math.round(r.pac).toLocaleString('en-US')}  receipts ${r.receipts==null?'n/a':'$'+Math.round(r.receipts).toLocaleString('en-US')}`);
      console.log(c.lastCampaign?`  last campaign (F3) report ends ${c.lastCampaign.end}; ${c.firstPac?`first PAC (F3X) report covers ${c.firstPac.start} – ${c.firstPac.end}`:'no PAC reports after it'}`:'  the FEC names no form on these reports; go by the history line above');
    }catch(e){console.log(`  ${e.message}`);}
  }
}
