// Three key points for each bill on the Legislation tab (since Jan. 1, 2027): up to 10 words each, drawn only from the
// bill's official summary (the Congressional Research Service's, in public/research.json). Shown on the card between the
// summary and the Votes section, and under the summary on the bill's page. Display only; nothing here is in a score.
// A bill with no official summary on file gets no points (listed as "no summary" below), never points made up from its title.
// Saved in public/bill-points.json: {points: {<bill id>: {p: [3 points], h: a short hash of the summary they were drawn from}}}.
// When a bill's summary changes, its hash no longer matches and it waits for new points.
//   node scripts/bill-points.mjs              with ANTHROPIC_API_KEY in .dev.vars: write points for the bills waiting (up to 200 a run); without a key: count them
//   node scripts/bill-points.mjs --list 50    print the next 50 waiting bills (id and summary) for Claude to write in a session
//   node scripts/bill-points.mjs --list-text 50   the same for bills with no summary, from their GovInfo text
//   node scripts/bill-points.mjs --add FILE   check and save points from a file, one bill a line: id<TAB>point<TAB>point<TAB>point
import fs from 'node:fs';
import crypto from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
export const OUT='public/bill-points.json',MAX_WORDS=10,MODEL=process.env.BILL_POINTS_MODEL||'claude-sonnet-5-5';
const read=p=>JSON.parse(fs.readFileSync(root+p,'utf8'));
export const hashOf=s=>crypto.createHash('sha1').update(String(s)).digest('hex').slice(0,10);
export const words=s=>String(s).trim().split(/\s+/).filter(Boolean);
// Why a set of points can't be saved, or null when it can: exactly three, each 1 to 10 words, no empty or repeated one.
export function problem(p){
  if(!Array.isArray(p)||p.length!==3)return 'needs exactly 3 points';
  for(const x of p){if(typeof x!=='string'||!x.trim())return 'an empty point';if(words(x).length>MAX_WORDS)return `over ${MAX_WORDS} words: "${x}"`;}
  if(new Set(p.map(x=>x.toLowerCase())).size<3)return 'a repeated point';
  return null;
}
// Every figure in a point must be in the summary it came from: a number a summary doesn't contain is not drawn from it.
export function unsupportedNumber(p,summary){
  const nums=s=>String(s).match(/\d[\d,.]*/g)||[];
  const clean=n=>n.replace(/[.,]+$/,''),has=new Set(nums(summary).flatMap(n=>[clean(n),clean(n).replace(/\.\d+$/,'')]));   // 551.14 may be written "about 551"
  return p.flatMap(nums).map(n=>n.replace(/[.,]+$/,'')).find(n=>!has.has(n))||null;
}
// Every name in a point (a capitalized word after the first, or an all-capitals word) must come from the bill's summary or
// title: a place or agency a summary doesn't mention is not drawn from it. Acronyms may be the initials of words there (VA for
// Veterans Affairs); other names match by their first four letters (China, Chinese). Returns the first word that fails, or null.
const SMALL=new Set(['of','the','and','for','on','to','in','a','with']),SPELLED={AI:'artificial intelligence',WWII:'world war ii'};
export function unsupportedName(p,summary,title=''){
  const text=`${summary} ${title}`,toks=text.split(/[^A-Za-z0-9$%]+/).filter(Boolean),low=toks.map(t=>t.toLowerCase());
  const initials=[];let run='';
  for(const t of toks){if(/^[A-Z]/.test(t))run+=t[0];else if(!SMALL.has(t.toLowerCase())){initials.push(run);run='';}}
  initials.push(run);
  for(const x of p)for(const [i,w] of words(x).entries()){
    for(const t of w.split(/[^A-Za-z0-9]+/).filter(Boolean)){
      const acro=/^[A-Z]{2,}$/.test(t);
      if(!acro&&(i===0||!/^[A-Z]/.test(t)))continue;
      const l=t.toLowerCase(),k=Math.min(l.length,4);
      if(low.some(h=>h===l||(!acro&&h.slice(0,k)===l.slice(0,k)&&h.length>=k)))continue;
      if(acro&&(initials.some(r=>r.includes(t))||(SPELLED[t]&&text.toLowerCase().includes(SPELLED[t]))))continue;
      return t;
    }
  }
  return null;
}
// The bills with a summary: [{id,title,summary}] (the same summaries the cards show).
export async function billsWithSummary(){
  const {billFamilies}=await import('../public/bills.js');
  const data=read('public/research.json');
  return billFamilies(data).filter(b=>b.summary).map(b=>({id:b.id,title:b.title,summary:b.summary}));
}
export const load=()=>fs.existsSync(root+OUT)?read(OUT):{about:'',points:{}};
export const waiting=(bills,doc)=>bills.filter(b=>doc.points[b.id]?.h!==hashOf(b.summary));
export function save(doc,total){
  const ids=Object.keys(doc.points).sort();
  const out={about:'Three key points for each bill on the Legislation tab, up to 10 words each, drawn only from the bill\'s official summary (the Congressional Research Service\'s), or, where no summary is on file, from the official bill text on GovInfo. Display only; never counted toward a score. A bill with neither has none. Written by scripts/bill-points.mjs.',
    asof:new Date().toISOString().slice(0,10),count:ids.length,points:Object.fromEntries(ids.map(k=>[k,doc.points[k]]))};
  fs.writeFileSync(root+OUT,JSON.stringify(out,null,1)+'\n');
}
// Merge lines "id<TAB>p1<TAB>p2<TAB>p3" after checking each. Returns {added, rejected:[[id,why]]}.
export function addLines(text,bills,doc){
  const by=new Map(bills.map(b=>[b.id,b])),rejected=[];let added=0;
  for(const line of String(text).split('\n')){
    if(!line.trim())continue;
    const [id,...p]=line.split('\t').map(x=>x.trim()),b=by.get(id);
    const why=!b?'not a bill with a summary':problem(p)||(unsupportedNumber(p,b.summary)&&`a number not in the summary: ${unsupportedNumber(p,b.summary)}`)||(unsupportedName(p,b.summary,b.title)&&`a name not in the summary: ${unsupportedName(p,b.summary,b.title)}`);
    if(why){rejected.push([id,why]);continue;}
    doc.points[id]=b.src?{p,h:hashOf(b.summary),src:b.src}:{p,h:hashOf(b.summary)};added++;
  }
  return {added,rejected};
}
// A bill with no official summary falls back to its official text on GovInfo (the latest version there). The text is then
// what its points must come from, and what the checks run against. Saved with src:'text'; if a summary appears later, the hash no longer matches and the bill waits for points drawn from it.
const VERSIONS={hr:['enr','eh','rh','ih','pcs'],s:['enr','es','rs','is','pcs'],hres:['eh','rh','ih'],sres:['ats','rs','is','es'],hconres:['eh','rh','ih'],sconres:['es','rs','is','ats'],sjres:['enr','es','is','rs'],hjres:['enr','eh','ih','rh']};
const strip=h=>h.replace(/<(script|style)[\s\S]*?<\/\1>/gi,'').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/&[a-z#0-9]+;/g,' ').replace(/\s+/g,' ').trim();
export function textParts(plain){
  const x=plain,i=x.search(/Be it enacted[^.]*?assembled,/);let body;
  if(i>=0)body=x.slice(i).replace(/^Be it enacted[^.]*?assembled,\s*/,'');
  else{const w=x.search(/Whereas/),m=[...x.matchAll(/(Resolved[^,]*,|RESOLUTION\s)/g)],k=m.length?m[m.length-1].index:-1;body=w>=0?x.slice(w):(k>=0?x.slice(k):x);}
  body=body.replace(/``|''/g,'"');
  const hs=[...body.matchAll(/SEC(?:TION|\.)\s*\d+[A-Za-z]?\.\s+([A-Z][A-Z0-9 ,;:'"&()\/\-\u2013]{5,}?)\.\s/g)].map(m=>m[1].trim()).filter(h=>!/^(SHORT TITLE|TABLE OF CONTENTS|FINDINGS|DEFINITIONS)$/.test(h));
  const r=body.search(/Resolved/);
  return {body,digest:hs.length>=2?'SECTIONS: '+hs.join('; '):(r>=0?body.slice(r):body)};
}
export async function govinfoText(id,fetchImpl=fetch){
  const [c,t,n]=id.split('-');
  for(const v of VERSIONS[t]||[]){
    try{const r=await fetchImpl(`https://www.govinfo.gov/content/pkg/BILLS-${c}${t}${n}${v}/html/BILLS-${c}${t}${n}${v}.htm`,{redirect:'manual',signal:AbortSignal.timeout(20000)});
      if(r.status===200)return textParts(strip(await r.text()));}catch{}
  }
  return null;
}
// Bills with no summary and no points yet, each with its GovInfo text as summary (so the same checks apply); bills whose text can't be read are left out.
export async function billsWithText(ids=null){
  const {billFamilies}=await import('../public/bills.js'),doc=load();
  const bills=billFamilies(read('public/research.json')).filter(b=>!b.summary&&(ids?ids.includes(b.id):!doc.points[b.id]));
  const out=[];let i=0;
  await Promise.all(Array.from({length:6},async()=>{while(i<bills.length){const b=bills[i++],t=await govinfoText(b.id);if(t)out.push({id:b.id,title:b.title,summary:t.body,digest:t.digest,src:'text'});}}));
  return out.sort((a,b)=>a.id.localeCompare(b.id));
}
export const RULES=`You write three key points for a bill from its official summary. Each point is at most 10 words, a plain fragment with no final period, and says one thing the bill does. Use only facts stated in the summary: no opinions, no predictions, no numbers or names that are not in it. Three different points, most important first. Reply with only JSON: {"points":["...","...","..."]}`;
export async function callClaude(b,{key=process.env.ANTHROPIC_API_KEY}={}){
  const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'x-api-key':key,'anthropic-version':'2023-06-01','content-type':'application/json'},
    body:JSON.stringify({model:MODEL,max_tokens:300,system:RULES,messages:[{role:'user',content:b.src?`${b.title}\n\nOfficial bill text (no summary exists; it may be only an outline or the start of the text):\n${b.digest.slice(0,3500)}`:`${b.title}\n\n${b.summary}`}]})});
  if(!r.ok)throw new Error(`Anthropic API ${r.status}: ${(await r.text()).slice(0,200)}`);
  const t=((await r.json()).content||[]).filter(c=>c.type==='text').map(c=>c.text).join(''),a=t.indexOf('{'),z=t.lastIndexOf('}');
  try{return JSON.parse(t.slice(a,z+1)).points;}catch{return null;}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2),i=f=>args.indexOf(f);
  const bills=await billsWithSummary(),doc=load(),todo=waiting(bills,doc);
  if(i('--list-text')>=0){
    for(const b of (await billsWithText()).slice(0,Number(args[i('--list-text')+1])||50))console.log(`${b.id}\t${b.title}\n${b.digest.slice(0,500)}\n`);
  }else if(i('--list')>=0){
    for(const b of todo.slice(0,Number(args[i('--list')+1])||50))console.log(`${b.id}\t${b.title}\n${b.summary}\n`);
  }else if(i('--add')>=0){
    const text=fs.readFileSync(args[i('--add')+1],'utf8'),known=new Set(bills.map(b=>b.id));
    const extra=text.split('\n').map(l=>l.split('\t')[0].trim()).filter(id=>id&&!known.has(id));
    const {added,rejected}=addLines(text,[...bills,...(extra.length?await billsWithText(extra):[])],doc);
    save(doc);console.log(`saved ${added}; rejected ${rejected.length}`);for(const [id,why] of rejected)console.log(`  ${id}: ${why}`);
  }else if(!process.env.ANTHROPIC_API_KEY){
    const noText=(await billsWithText()).length;
    console.log(`Bill key points: ${todo.length} of ${bills.length} bills with a summary are waiting, and ${noText} with no summary are waiting on their bill text (no ANTHROPIC_API_KEY in .dev.vars; ask Claude in a session: node scripts/bill-points.mjs --list 50 or --list-text 50).`);
  }else{
    let added=0,failed=0;
    for(const b of todo.slice(0,200)){
      try{const p=await callClaude(b);if(problem(p)||unsupportedNumber(p,b.summary)||unsupportedName(p,b.summary,b.title)){failed++;continue;}doc.points[b.id]={p:p.map(x=>x.trim()),h:hashOf(b.summary)};added++;}
      catch(e){console.log(`${b.id}: ${e.message}`);failed++;}
    }
    for(const b of (await billsWithText()).slice(0,100)){
      try{const p=await callClaude(b);if(problem(p)||unsupportedNumber(p,b.summary)||unsupportedName(p,b.summary,b.title)){failed++;continue;}doc.points[b.id]={p:p.map(x=>x.trim()),h:hashOf(b.summary),src:'text'};added++;}
      catch(e){console.log(`${b.id}: ${e.message}`);failed++;}
    }
    save(doc);console.log(`Bill key points: wrote ${added}, ${failed} failed and stay waiting, ${todo.length-added-failed} more with a summary waiting.`);
  }
}
