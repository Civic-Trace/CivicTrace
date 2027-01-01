// Laws the White House says the President signed (since Jan. 1, 2027): its "signed into law" briefings list each bill by number the day it is
// signed, days before GovInfo's bill files record the signing. The scan (scripts/scan-legislation.mjs) only sees a signing once GovInfo has
// it, so on Dec. 30, 2026 (73 laws signed) the tab was days behind. This job reads the White House's own lists and puts a signed law on the
// Legislation tab right away: a bill already listed is marked as signed, a bill not listed is added (Rule 1 still applies), both with
// "Public Law number not yet recorded"; the scan fills the number in once GovInfo has it. The source is shown on the bill (signedSrc).
// Official source only: the whitehouse.gov briefing, never a news story. Display only; nothing here counts toward a score.
//   node scripts/white-house-signed.mjs                      the briefings on whitehouse.gov/briefings-statements/ (the newest ten)
//   node scripts/white-house-signed.mjs --url <briefing>     one briefing
//   node scripts/white-house-signed.mjs --dry                print what would change
// Needs the bill index (npm run bills:index), which the daily "new-legislation" job reads first.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {scanBills,ruleOne,applyApproved,readIndex,billNum,RESEARCH,REVIEWS} from './scan-legislation.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='https://www.whitehouse.gov/briefings-statements/';
const TYPE={'H.R.':'hr','S.':'s','H.J.Res.':'hjres','S.J.Res.':'sjres'};
const MONTHS=['january','february','march','april','may','june','july','august','september','october','november','december'];
const text=h=>String(h).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,'\n')
  .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;|&quot;/g,'"').replace(/&#8217;|&#8216;|&rsquo;|&lsquo;/g,"'").replace(/&amp;/g,'&').replace(/&#\d+;|&[a-z]+;/g,' ');
const ymd=(y,m,d)=>`${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
// One briefing's page -> {title, date: "2026-12-30", bills: [{id: "119-s-4035", num: "S. 4035", name}]}. Only the bills it lists after
// "the President signed into law", each written "H.R. 197, the "Name"…". The date is the one the page states ("On Wednesday, December 30, 2026,
// the President signed…"), else the day it was published (New York time).
export function parseSigned(html,congress=119){
  const title=/<meta property="og:title" content="([^"]*)"/.exec(html)?.[1]||'';
  const t=text(html),at=t.search(/the President signed into law/i);
  if(at<0)return {title,date:null,bills:[]};
  const body=t.slice(at);
  const stated=/On\s+\w+,\s+([A-Z][a-z]+)\s+(\d{1,2}),\s+(\d{4}),?\s+the President signed into law/.exec(t.slice(Math.max(0,at-200),at+80));
  let date=stated&&MONTHS.indexOf(stated[1].toLowerCase())>=0?ymd(+stated[3],MONTHS.indexOf(stated[1].toLowerCase()),+stated[2]):null;
  if(!date){const p=/"datePublished":"([^"]+)"/.exec(html)?.[1];if(p){const d=new Date(p);date=new Date(d.getTime()-5*3600e3).toISOString().slice(0,10);}}
  const bills=[],seen=new Set();
  // each bill is its own paragraph: "H.R. 197, the "Name"…" or "H.R. 1234, to designate…" (no quoted name)
  for(const m of body.matchAll(/^[ \t]*(H\.R\.|S\.J\.Res\.|H\.J\.Res\.|S\.)\s*(\d+),\s*(.{0,220})/gm)){
    const id=`${congress}-${TYPE[m[1]]}-${Number(m[2])}`;if(seen.has(id))continue;seen.add(id);
    const q=/"([^"]{2,200})"/.exec(m[3]);
    bills.push({id,num:`${m[1]} ${m[2]}`,name:(q?q[1]:m[3]).trim()});
  }
  return {title,date,bills};
}
// The briefing pages on the listing page that list signed bills.
export function signedLinks(listing){
  const out=[];
  for(const m of String(listing).matchAll(/href="(https:\/\/www\.whitehouse\.gov\/briefings-statements\/20\d\d\/\d\d\/[^"]+)"/g)){
    const u=m[1],slug=u.split('/').filter(Boolean).pop();
    if(/vetoes|so-far/.test(slug))continue;
    if(/^president-trump-signed-\d+-congressional-bills?-into-law$|^congressional-bills?-.*signed-into-law$/.test(slug)&&!out.includes(u))out.push(u);
  }
  return out;
}
const noteOf=(date,url,s={})=>s.approx?`Reported signed in ${s.srcName} of ${date} (${url}); the exact signing date isn't confirmed. Congress.gov and GovInfo hadn't recorded its Public Law number yet, so it isn't shown; the daily scan will add it.`:`Signed ${date}, according to the White House's own list (${url}). Congress.gov and GovInfo hadn't recorded its Public Law number yet, so it isn't shown; the daily scan will add it.`;
const longDay=d=>{const [y,m,dd]=d.split('-').map(Number);const n=['Jan.','Feb.','March','April','May','June','July','Aug.','Sept.','Oct.','Nov.','Dec.'][m-1];return `${n} ${dd}, ${y}`;};
// Puts the listed signings on the tab. signed: [{id, num, name, date, url}]; indexBills: the bill index's records. Returns {research, reviews, done: [lines], skipped: [lines]}.
export function applySigned(signed,research,indexBills,reviews,at){
  const r=structuredClone(research);r.billIndex||=[];const by=new Map(indexBills.map(b=>[b.id,b])),done=[],skipped=[],decisions=[];
  for(const s of signed){
    const e=r.billIndex.find(x=>x.id===s.id||(x.versions||[]).includes(s.id));
    const src={t:s.srcName?`${s.srcName}, ${longDay(s.date)}`:`The White House: bills signed into law on ${longDay(s.date)}`,u:s.url};
    if(e){
      if(e.status==='law'&&(e.law||e.lawPending))continue;
      const b=by.get(s.id),num=(b?.steps||[]).find(x=>x.what==='law')?.law;
      Object.assign(e,{status:'law',date:s.date,signedSrc:src});delete e.stage;delete e.presented;
      if(num){e.law=`Public Law ${num}`;delete e.lawPending;}else{e.lawPending=true;if(s.approx)e.signedApprox=true;e.note=`${noteOf(longDay(s.date),s.url,s)} ${e.note||''}`.trim();}
      done.push(`${s.num}: now shows as signed ${longDay(s.date)}`);decisions.push({key:`${s.id}|signed`,decision:'auto',rule:'Rule 3: signed, per the White House list',at,id:s.id,title:e.title,rolls:[]});
      continue;
    }
    const b=by.get(s.id);
    if(!b){skipped.push(`${s.num} (${s.name}): not in the bill index yet`);continue;}
    const why=ruleOne(b);if(why){skipped.push(`${s.num} (${s.name}): left out by Rule 1, ${why}`);continue;}
    const withLaw={...b,steps:(b.steps||[]).some(x=>x.what==='law')?b.steps:[...(b.steps||[]),{date:s.date,ch:null,what:'law',roll:null,text:'Signed by President (White House list).'}]};
    const item=scanBills([withLaw],{from:s.date,to:s.date,research:r,amendments:[]}).items.find(x=>x.id===s.id&&x.kind==='new');
    if(!item){skipped.push(`${s.num} (${s.name}): couldn't be read from the bill index`);continue;}
    const ap=applyApproved([item],r);r.billIndex=ap.research.billIndex;
    const added=r.billIndex.find(x=>x.id===s.id);
    if(added){added.signedSrc=src;if(s.approx)added.signedApprox=true;if(added.lawPending&&!/White House|Senate Commerce|Reported signed/.test(String(added.note||'')))added.note=`${noteOf(longDay(s.date),s.url,s)} ${added.note||''}`.trim();}
    done.push(`${s.num} (${item.title}) added to the Legislation tab as signed ${longDay(s.date)}`);
    decisions.push({key:`${s.id}|signed`,decision:'auto',rule:'Rule 3: signed, per the White House list',at,id:s.id,title:item.title,rolls:[]});
  }
  return {research:r,reviews:{...reviews,decisions:[...(reviews.decisions||[]),...decisions]},done,skipped};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2),dry=args.includes('--dry'),only=args.flatMap((a,i)=>a==='--url'?[args[i+1]]:[]);
  const get=async u=>{const r=await fetch(u,{headers:{'user-agent':'CivicTrace-bot (public records)'}});if(!r.ok)throw new Error(`${u}: ${r.status}`);return r.text();};
  const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));
  const urls=only.length?only:signedLinks(await get(BASE));
  const signed=[];
  for(const u of urls){
    const p=parseSigned(await get(u));
    if(!p.date||!p.bills.length){console.log(`${u}: no signed bills read from it.`);continue;}
    console.log(`${u}: ${p.bills.length} bills signed ${p.date}`);
    for(const b of p.bills)signed.push({...b,date:p.date,url:u});
  }
  // official sources other than a White House briefing (a committee's own release), one entry each: data/signed-official.json
  try{for(const x of read('data/signed-official.json').items||[])signed.push(x);}catch{}
  const idx=readIndex(ROOT,[119]);
  if(!idx.bills.length){console.log('The bill index for the 119th Congress isn\'t here yet (npm run bills:index). Nothing changed.');process.exit(1);}
  const today=new Date().toISOString().slice(0,10),r=applySigned(signed,read(RESEARCH),idx.bills,read(REVIEWS),today);
  console.log(`\n${r.done.length} bill${r.done.length===1?'':'s'} marked signed or added${dry?' (--dry: nothing saved)':''}:\n${r.done.map(x=>'  '+x).join('\n')}`);
  if(r.skipped.length)console.log(`\nNot added (${r.skipped.length}):\n${r.skipped.map(x=>'  '+x).join('\n')}`);
  if(!dry&&r.done.length){fs.writeFileSync(path.join(ROOT,RESEARCH),JSON.stringify(r.research,null,2)+'\n');fs.writeFileSync(path.join(ROOT,REVIEWS),JSON.stringify(r.reviews,null,1)+'\n');}
}
