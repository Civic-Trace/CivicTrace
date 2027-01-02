// The money map's time switch, "The last 5 years" and "Career total" (since Dec. 18, 2026). Each member's campaign money by
// cycle from the FEC's candidate summary files (webl<yy>.zip, one small file a cycle since 1982, no API key): raised, from
// individuals (all gift sizes together; the files don't split itemized from unitemized), PACs, party committees, the candidate's
// own money, transfers from their other committees, spent, and cash at the end. Writes public/money-periods.json:
//   people: {member id: {five|career: {receipts, indiv, pac, party, transfers, candidate, other, disbursements, cash, start, end, cycles}}}
//   why:    {member id: {five|career: what is missing}}   a member the file can't add up (see below) is listed here, not guessed
// A candidate's summary file has a row only for a cycle they were a candidate in, so a senator has none for the two cycles
// of a term they weren't on the ballot, though their committee kept raising. A period with a cycle missing from the
// middle is therefore left out and says so; those need the committee totals the refresh reads (npm start). Unknown is not none.
//   npm run money:periods
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {membersByCandidate,careerIds,lines,download} from './build-corporate-pacs.mjs';
import {FIVE} from './build-donor-periods.mjs';
import {profilesWithCampaign,readSeedCampaign,siteIds} from './profiles-with-campaign.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const FIRST=1982;
const n=v=>Number(v)||0,r2=x=>Math.round(x*100)/100;
const iso=d=>{const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(d||'');return m?`${m[3]}-${m[1].padStart(2,'0')}-${m[2].padStart(2,'0')}`:'';};
// One summary row (the split line) -> the amounts this map uses.
export function summaryRow(c){
  return {receipts:n(c[5]),transfers:n(c[6]),disbursements:n(c[7]),cash:n(c[10]),own:n(c[11])+n(c[12]),indiv:n(c[17]),pac:n(c[25]),party:n(c[26]),end:iso(c[27])};
}
// One committee summary row (committee_summary_<year>.csv, already split into {column name: value}) -> the same shape as summaryRow.
// The FEC has this row for every cycle a committee filed in, on the ballot or not, so it fills the cycles the candidate files skip (2008 on).
export function committeeRow(r){
  const x=k=>n(r[k]),d=r.CVG_END_DT||'';
  return {receipts:x('TTL_RECEIPTS'),transfers:x('TRANF_FROM_OTHER_AUTH_CMTE'),disbursements:x('TTL_DISB'),cash:x('COH_COP'),own:x('CAND_CNTB')+x('CAND_LOAN'),indiv:x('INDV_CONTB'),pac:x('OTH_CMTE_CONTB'),party:x('PTY_CMTE_CONTB'),
    end:/^\d{8}$/.test(d)?`${d.slice(0,4)}-${d.slice(4,6)}-${d.slice(6)}`:iso(d)};
}
// A quoted CSV line -> fields.
export function csvLine(l){const o=[];let i=0;while(i<=l.length){if(l[i]==='"'){let j=i+1,t='';for(;j<l.length;j++){if(l[j]==='"'){if(l[j+1]==='"'){t+='"';j++;continue;}break;}t+=l[j];}o.push(t);i=j+2;}else{let j=l.indexOf(',',i);if(j<0)j=l.length;o.push(l.slice(i,j));i=j+1;}}return o;}
// The cycles a period asks for, for a person whose first filing was in cycle first: a cycle before it isn't a gap, they weren't running
// (a 2026 first-timer has no 2022 or 2024 campaign), so the period starts when they first filed. Unknown stays unknown after that.
export const sinceFirst=(cycles,first)=>first==null?cycles:cycles.filter(c=>c>=first);
// Fill a person's missing cycles from their principal committee's summary rows. getRow(cycle)->row or null. Cycles with no row stay missing.
export function fillFromCommittees(byCycle,cycles,getRow){
  const out={...byCycle};
  for(const cy of cycles)if(!out[cy]){const r=getRow(cy);if(r&&r.length)out[cy]=r;}
  return out;
}
// byCycle: {cycle: row or rows (a person with two candidate IDs in one cycle)}; cycles: the ones the period asks for, oldest first.
// -> {camp} (the fields moneyMap reads, summed over the cycles) or {why}.
export function addUp(byCycle,cycles){
  const miss=cycles.filter(cy=>!byCycle[cy]);
  if(miss.length)return {why:`the FEC's candidate summaries list only the cycles a person was on the ballot, and none is on file for ${miss.map(c=>`${c-1}–${c}`).join(', ')}, so their campaign committee's totals for ${miss.length>1?'those cycles':'that cycle'} weren't read`};
  const t={receipts:0,transfers:0,disbursements:0,own:0,indiv:0,pac:0,party:0};
  for(const cy of cycles)for(const x of byCycle[cy])for(const k of Object.keys(t))t[k]+=x[k];
  const last=byCycle[cycles.at(-1)],rest=t.receipts-t.indiv-t.pac-t.party-t.transfers-t.own;
  return {camp:{receipts:r2(t.receipts),indiv:r2(t.indiv),pac:r2(t.pac),party:r2(t.party),transfers:r2(t.transfers),candidate:r2(t.own),loans:0,other:Math.max(0,r2(rest)),
    disbursements:r2(t.disbursements),cash:r2(last.reduce((a,x)=>a+x.cash,0)),debts:0,start:`${cycles[0]-1}-01-01`,end:last.map(x=>x.end).sort().at(-1)||'',cycles}};
}
// The career: from the first cycle on file to the latest; a cycle missing in between is a gap.
export function careerCyclesOf(byCycle,latest){
  const have=Object.keys(byCycle).map(Number).sort((a,b)=>a-b);if(!have.length)return [];
  const out=[];for(let cy=have[0];cy<=latest;cy+=2)out.push(cy);return out;
}
async function main(){
  const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,'public',f),'utf8'));
  const research=read('research.json'),elect=read('members-elect.json'),hist=read('tracker-history.json');
  const byCand=membersByCandidate(read('senate.json'),read('house.json'),[...(elect.members||[]),...(research.cands||[])]);
  const {both}=careerIds(byCand,hist.linked);
  const withCamp=profilesWithCampaign({research,elect,seed:readSeedCampaign(path.join(ROOT,'data','seed','campaign.jsonl')),ids:siteIds(read)});
  const cycle=Math.max(...(hist.cycles||[2026])),dir=path.join(ROOT,'.local','fec-bulk');fs.mkdirSync(dir,{recursive:true});
  const recent=cy=>cy>=cycle-2?86400000:Infinity;
  const by={};
  for(let cy=FIRST;cy<=cycle;cy+=2){
    const yy=String(cy).slice(2).padStart(2,'0'),f=await download(`webl${yy}.zip`,cy,dir,false,recent(cy));
    for await(const l of lines(f.file,`webl${yy}.txt`)){const c=l.split('|'),m=both.get(c[0]);if(!m||!withCamp.has(m))continue;const row=summaryRow(c),list=((by[m]??={})[cy]??=[]);
      // A member listed under two candidate IDs (a House and a Senate run on one committee) has the same figures on both rows: counted once.
      if(!list.some(q=>q.receipts===row.receipts&&q.disbursements===row.disbursements&&q.end===row.end))list.push(row);}
  }
  // The cycles each period asks for. One before the person's first filing isn't a gap (sinceFirst); a cycle after it with no candidate row
  // is read from their principal campaign committee's summary row (committee_summary_<year>.csv, 2008 on), found through the FEC's
  // committee-to-candidate links (ccl<yy>.zip, designation P).
  const want=new Map(),gaps=new Set();
  for(const [id] of withCamp){
    const bc=by[id]||{},have=Object.keys(bc).map(Number).sort((a,b)=>a-b),first=have[0];
    const cs={five:sinceFirst(FIVE,first),career:careerCyclesOf(bc,cycle)};want.set(id,cs);
    for(const list of Object.values(cs))for(const cy of list)if(!bc[cy]&&cy>=2008&&cy<=cycle)gaps.add(cy);
  }
  const idsOf={};for(const [k,v] of both)(idsOf[v]??=[]).push(k);
  const principal={},summary={};
  for(const cy of [...gaps].sort()){
    const yy=String(cy).slice(2).padStart(2,'0'),f=await download(`ccl${yy}.zip`,cy,dir,false,recent(cy)),m=principal[cy]={};
    const mine=new Map();for(const [id,list] of Object.entries(idsOf))if(withCamp.has(id))for(const k of list)mine.set(k,id);
    for await(const l of lines(f.file,'ccl.txt')){const c=l.split('|'),id=mine.get(c[0]);if(id&&c[5]==='P')((m[id]??=new Set()).add(c[3]));}
    const sf=await download(`committee_summary_${cy}.csv`,cy,dir,false,recent(cy)),rows=fs.readFileSync(sf.file,'utf8').split(/\r?\n/),head=csvLine(rows[0]),sm=summary[cy]={};
    for(const l of rows.slice(1)){if(!l)continue;const c=csvLine(l),o={};head.forEach((k,i)=>o[k]=c[i]);sm[o.CMTE_ID]=o;}
  }
  const people={},why={};let off=0,filled=0;
  for(const [id,p] of withCamp){
    const bc0=by[id]||{},{five,career}=want.get(id);
    // The profile's own committee is the fallback when the links list none for a cycle (a committee that filed but wasn't linked yet).
    const rowFor=cy=>{const ids=new Set(principal[cy]?.[id]||[]);const own=p.camp?.cmteId||p.fecCmte;if(!ids.size&&own)ids.add(own);
      return [...ids].map(c=>summary[cy]?.[c]).filter(Boolean).map(committeeRow);};
    const bc=fillFromCommittees(bc0,[...five,...career],cy=>cy>=2008?rowFor(cy):null);
    for(const [period,cycles] of [['five',five],['career',career]]){
      const x=cycles.length?addUp(bc,cycles):{why:'no FEC candidate summary found'};
      if(x.camp){
        // The 2026 figures must be the same ones the profile shows for this cycle; if the candidate's are not (a second committee, an older report), don't show it.
        const now=bc[cycle]?.reduce((a,q)=>a+q.receipts,0),cur=Number(p.camp.receipts);
        if(now!=null&&cur&&Math.abs(now-cur)/cur>0.02){(why[id]??={})[period]=`the FEC's candidate total for ${cycle-1}–${cycle} ($${Math.round(now).toLocaleString('en-US')}) differs from the committee's on the profile ($${Math.round(cur).toLocaleString('en-US')})`;off++;continue;}
        if(cycles.some(cy=>!bc0[cy]))filled++;
        (people[id]??={})[period]=x.camp;
      }else(why[id]??={})[period]=x.why;
    }
  }
  const out={about:"Each member's campaign money for the last 5 years (2022, 2024 and 2026 cycles) and their career (every cycle since they first filed, from 1982), added up from the FEC's candidate summary files, and for a cycle they weren't on the ballot, from their campaign committee's own summary (2008 on). A period starts when the person first filed. See scripts/build-money-periods.mjs. A member in 'why' hasn't been read for that period.",
    built:new Date().toISOString().slice(0,10),people,why};
  fs.writeFileSync(path.join(ROOT,'public','money-periods.json'),JSON.stringify(out)+'\n');
  const cnt=k=>Object.values(people).filter(q=>q[k]).length;
  console.log(`Wrote public/money-periods.json: ${withCamp.size} profiles with a campaign; last 5 years ${cnt('five')}, career ${cnt('career')}; ${filled} periods use a committee's own summary for a cycle with no candidate row; ${off} left out for not matching the profile's total.`);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exit(1);});
