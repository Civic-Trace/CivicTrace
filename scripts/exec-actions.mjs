// A president's official acts, read every week (since Dec. 10, 2026; npm run exec:actions, through scripts/autopilot.mjs):
// the bills they signed into law or vetoed, and their executive orders, proclamations and memoranda.
//
// Where it reads:
//   - Laws and vetoes: the bill index (.local/bills/<congress>-<type>.jsonl, scripts/build-bill-index.mjs, from GovInfo's
//     BILLSTATUS files, no key), which the weekly bills job reads again first. A bill whose "Became Public Law" step falls
//     in one of the president's terms is signed (or became law without a signature, when the record says so); a
//     "Vetoed by President" step in a term is a veto, even when Congress overrode it.
//   - Orders: the Federal Register's API (no key), presidential documents signed by them.
//
// What counts, and what doesn't yet:
//   - Working Families First (an approved rule, Scores/06): signing a scored bill counts for its side, a veto for the
//     other side. Those go in public/exec-actions.json "scored", and the profile adds them to the record it already scores
//     (public/boot.js). A scored executive order counts the same way once a reviewer scores it as a bill on file.
//   - Ideology (approved Dec. 15, 2026): signing a bill coded to an alignment question counts like a Yea on it, a veto like a
//     Nay (the other side), and the White House's formal position on a coded bill (scripts/exec-statements.mjs) counts half
//     as much, once per bill (a signature or veto on the bill wins). They go in public/exec-actions.json "ideology", which
//     the profile reads (public/question-scores.js personStances).
//   - Working Families First: the White House's position on a scored bill counts as the president's statement on it, at the
//     half weight statements already have (public/exec-actions.json "statements").
//   - Every order goes in data/exec-actions.json, and each one not yet coded waits in data/exec-order-queue.json for the
//     executive-order coding skill (a reviewer approves each code; nothing is coded on its own).
//
//   npm run exec:actions               read everything and write the files
//   npm run exec:actions -- --no-fetch the laws and vetoes only (no Federal Register call), from the index on this computer
//   npm run exec:actions -- --list     the orders waiting to be coded
//   npm run exec:actions -- --code eo-14251 --question union-rights --side 1 --why "Removes bargaining rights…"
//                                      saves a reviewer-approved code in data/exec-order-codes.json (repeat --question/--side
//                                      for more questions; --wff people|profit --why-wff "…" for Working Families First;
//                                      --lean <question> marks that question's code as a lean (half weight: the order takes a
//                                      side but does not make it binding, e.g. duties set and then waived);
//                                      --none "why" when the order is about none of the questions). Codes are saved only:
//                                      a president's orders count for Ideology once the owner approves that rule, and for
//                                      Working Families First once the order is scored as a bill on file.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {billScore} from '../public/grades.js';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const OUT='public/exec-actions.json',ALL='data/exec-actions.json',QUEUE='data/exec-order-queue.json',CODES='data/exec-order-codes.json',PUSHES_FILE='data/president-pushes.json';
// Each president's terms, from inauguration to the end of the term (the day the next one is sworn in, at noon: a bill
// signed on that day before noon is rare enough that the day goes to the incoming president).
// The presidents whose terms Effectiveness compares a profiled president with, who have no profile of their own: the two
// completed terms (Obama's second, Biden's) before Trump's second; Trump's first term is his own (Dec. 15, 2026).
export const BENCHMARKS={obama:{name:'Barack Obama',terms:[['2013-01-20','2017-01-20']]},biden:{name:'Joe Biden',terms:[['2021-01-20','2025-01-20']]}};
export const TERMS={trump:{name:'Donald J. Trump',federalRegister:'donald-trump',terms:[['2017-01-20','2021-01-20'],['2025-01-20','2029-01-20']]}};
// The Congresses a president's terms cover (the 115th sat Jan. 3, 2017, a term from Jan. 20, 2017 to Jan. 20, 2021 spans the
// 115th and 116th; Jan. 20, 2025 on is the 119th, since a Congress begins Jan. 3 of an odd year), up to the one sitting.
export const congressOf=date=>{const y=Number(String(date).slice(0,4)),c=Math.floor((y-1789)/2)+1;return y%2===1&&String(date).slice(5)<'01-03'?c-1:c;};
export function congressesFor(terms,today){
  const out=new Set();
  for(const [a,b] of terms){for(let c=congressOf(a);c<=congressOf(b<today?b:today);c++)out.add(c);}
  return [...out].sort((x,y)=>x-y);
}
// The Congresses a term needs that have no bill files here (unread: their laws and vetoes are unknown, never none).
export const unreadCongresses=(terms,have,today)=>congressesFor(terms,today).filter(c=>!have.has(c));
export const DOC_TYPES=['executive_order','proclamation','memorandum'];
const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8')),readIf=f=>{try{return read(f);}catch{return null;}};
const writeJSON=(f,v)=>{const p=path.join(ROOT,f);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,JSON.stringify(v,null,1)+'\n');};

export const inTerm=(date,terms)=>!!date&&terms.some(([a,b])=>date>=a&&date<b);
// The president's action on one bill from the index, or null: {bill, kind: 'signed'|'vetoed'|'unsigned', date, law, title}.
export function billAction(b,terms){
  const steps=b?.steps||[],veto=steps.find(s=>s.what==='vetoed'&&inTerm(s.date,terms));
  if(veto)return {bill:b.id,kind:'vetoed',date:veto.date,law:steps.find(s=>s.what==='law')?.law||null,title:b.short?.[0]||b.title||b.id};
  const law=steps.find(s=>s.what==='law'&&inTerm(s.date,terms));
  if(!law)return null;
  return {bill:b.id,kind:/without (his |the President's )?signature/i.test(law.text||'')?'unsigned':'signed',date:law.date,law:law.law||null,title:b.short?.[0]||b.title||b.id};
}
// Congress.gov's page for a bill id ("119-hr-1").
const CG={hr:'house-bill',s:'senate-bill',hjres:'house-joint-resolution',sjres:'senate-joint-resolution',hconres:'house-concurrent-resolution',sconres:'senate-concurrent-resolution',hres:'house-resolution',sres:'senate-resolution'};
const ord=n=>{const s=['th','st','nd','rd'],v=n%100;return n+(s[(v-20)%10]||s[v]||s[0]);};
export const billUrl=id=>{const [c,t,n]=String(id).split('-');return CG[t]?`https://www.congress.gov/bill/${ord(Number(c))}-congress/${CG[t]}/${n}`:null;};

// Every law and veto in the terms, from the index rows given (any iterable of bills), with the matches:
// marks: Map bill key -> scored Working Families First bill (its id, side, weight); coded: {question: {bill: [side, why]}}.
export function lawActions(bills,terms,{marks=new Map(),coded={}}={}){
  const byBill=new Map();
  for(const [q,list] of Object.entries(coded||{}))if(q!=='about'&&list&&typeof list==='object')for(const [bill,v] of Object.entries(list))
    (byBill.get(bill)||byBill.set(bill,[]).get(bill)).push({question:q,side:Array.isArray(v)?v[0]:null});
  const acts=[],scored=[],codedOut=[];
  for(const b of bills){
    const a=billAction(b,terms);if(!a)continue;acts.push(a);
    const m=marks.get(a.bill);
    // A bill that became law without a signature is the president's choice not to act: not counted either way.
    if(m&&a.kind!=='unsigned')scored.push({bill:a.bill,credit:m.id,kind:a.kind,date:a.date,law:a.law,title:a.title,side:m.side});
    for(const c of byBill.get(a.bill)||[])codedOut.push({...c,bill:a.bill,kind:a.kind,date:a.date,title:a.title});
  }
  const by=(x,y)=>String(y.date).localeCompare(String(x.date))||String(x.bill).localeCompare(String(y.bill));
  return {acts:acts.sort(by),scored:scored.sort(by),coded:codedOut.sort(by)};
}
// The Federal Register's rows as orders: {id: "eo-14251" | "proc-10887" | "memo-<document number>", type, number, title,
// signed, published, url}.
export function orderRows(results){
  const out=[];
  for(const r of results||[]){
    const t=r.presidential_document_type||r.subtype||'',kind=/executive.order/i.test(t)?'executive_order':/proclamation/i.test(t)?'proclamation':/memorandum/i.test(t)?'memorandum':null;
    if(!kind||!r.html_url)continue;
    const num=kind==='executive_order'?r.executive_order_number:kind==='proclamation'?r.proclamation_number:null;
    const id=kind==='executive_order'&&num?`eo-${num}`:kind==='proclamation'&&num?`proc-${num}`:`memo-${r.document_number}`;
    out.push({id,type:kind,number:num?String(num):null,title:String(r.title||'').trim(),signed:r.signing_date||null,published:r.publication_date||null,url:r.html_url,doc:r.document_number||null});
  }
  return out;
}
// Orders not coded yet (codes: {id: {...}} from data/exec-order-codes.json), oldest first, for the coding skill.
export const waiting=(orders,codes)=>orders.filter(o=>!codes?.[o.id]).sort((a,b)=>String(a.signed||a.published).localeCompare(String(b.signed||b.published)));

export async function fetchOrders(slug,terms,{fetchImpl=fetch,log=console.log}={}){
  const rows=[];
  for(const [from,to] of terms){
    const u=new URL('https://www.federalregister.gov/api/v1/documents.json');
    u.searchParams.set('per_page','1000');u.searchParams.set('order','oldest');
    u.searchParams.append('conditions[president][]',slug);u.searchParams.append('conditions[type][]','PRESDOCU');
    for(const t of DOC_TYPES)u.searchParams.append('conditions[presidential_document_type][]',t);
    u.searchParams.set('conditions[signing_date][gte]',from);u.searchParams.set('conditions[signing_date][lte]',to);
    // presidential_document_type is a search condition, not a field it returns: asking for it answered 400 (Dec. 10,
    // 2026). The kind comes back as subtype ("Executive Order", "Proclamation", "Memorandum").
    for(const f of ['document_number','title','type','subtype','executive_order_number','proclamation_number','signing_date','publication_date','html_url'])u.searchParams.append('fields[]',f);
    let next=u.href,pages=0;
    while(next&&pages<20){
      const r=await fetchImpl(next,{headers:{accept:'application/json'}});
      if(!r.ok)throw new Error(`Federal Register answered ${r.status} for ${slug} (${from} to ${to})`);
      const d=await r.json();if(!Array.isArray(d.results))throw new Error('Federal Register results missing');
      rows.push(...d.results);next=d.next_page_url||null;pages++;
    }
    log(`Federal Register: ${rows.length} presidential documents so far (${from} to ${to})`);
  }
  return orderRows(rows);
}
export const indexCongresses=dir=>new Set(fs.existsSync(dir)?fs.readdirSync(dir).map(f=>/^(\d+)-[a-z]+\.jsonl$/.exec(f)?.[1]).filter(Boolean).map(Number):[]);
// Passes the bills through, handing each to fn on the way.
function* tap(gen,fn){for(const b of gen){fn(b);yield b;}}
function* indexBills(dir){
  if(!fs.existsSync(dir))return;
  for(const f of fs.readdirSync(dir).filter(f=>/^\d+-[a-z]+\.jsonl$/.test(f)&&Number(f.split('-')[0])>=113)){
    for(const line of fs.readFileSync(path.join(dir,f),'utf8').split('\n'))if(line.trim()){try{yield JSON.parse(line);}catch{}}
  }
}

export async function run({root=ROOT,fetchOrdersImpl=fetchOrders,noFetch=false,log=console.log,today=new Date().toISOString().slice(0,10)}={}){
  const R=readIf('public/research.json')||{},bills=(R.bills||[]).map(b=>({...b,...billScore(b)}));
  const marks=new Map(bills.filter(b=>b.status==='scored').flatMap(b=>[b.id,...(b.versions||[])].map(k=>[k,b])));
  const coded=readIf('data/question-bills.json')||{},codes=readIf(CODES)?.codes||{},old=readIf(ALL)||{people:{}};
  const index=path.join(root,'.local','bills');
  if(!fs.existsSync(index))throw new Error('No bill index on this computer yet (.local/bills). Run npm run bills:index first; the weekly bills job keeps it current.');
  const pub={about:'What a president\'s signatures, vetoes and the White House\'s formal positions add to the scores (approved rules, Dec. 15, 2026): "scored" the signed or vetoed bills Working Families First scores, "statements" the White House\'s positions on those bills, "ideology" the items on the bills coded to alignment questions. From the bill index (GovInfo) and scripts/exec-statements.mjs. Written by scripts/exec-actions.mjs every day.',built:today,people:{}};
  const all={about:'Every law signed, bill vetoed and order issued in each president\'s terms (scripts/exec-actions.mjs). "coded" lists the signed or vetoed bills coded to an Ideology question (they count, public/exec-actions.json "ideology").',built:today,people:{}};
  const queue={about:'Executive orders, proclamations and memoranda not coded yet, oldest first, for the executive-order coding skill. A code is saved in data/exec-order-codes.json only after a reviewer approves it.',built:today,people:{}};
  const lawDate=new Map(),known=new Set(),stFile=readIf('data/exec-statements.json')||{statements:[]};
  for(const [id,p] of Object.entries(TERMS)){
    const bills=tap(indexBills(index),b=>{known.add(b.id);const d=(b.steps||[]).find(x=>x.what==='law')?.date;if(d)lawDate.set(b.id,d);});
    const {acts,scored,coded:codedActs}=lawActions(bills,p.terms,{marks,coded});
    // A term's Congress with no bill files here says nothing about its laws: unknown, not none (Dec. 15, 2026: the first term's
    // 0 laws were just the 115th and 116th Congress files not being read). The weekly job now reads them all.
    const unread=unreadCongresses(p.terms,indexCongresses(index),today);
    if(unread.length)log(`WARNING: no bill files for the ${unread.map(c=>`${c}th`).join(', ')} Congress: their laws and vetoes are unknown, not none. Run npm run bills:index -- --from ${unread[0]} --to ${unread.at(-1)}`);
    let orders=old.people?.[id]?.orders||[];
    if(!noFetch)orders=await fetchOrdersImpl(p.federalRegister,p.terms,{log});
    const n=k=>acts.filter(a=>a.kind===k).length;
    log(`${p.name}: ${n('signed')} bills signed, ${n('vetoed')} vetoed, ${n('unsigned')} became law unsigned; ${scored.length} on Working Families First's scored list; ${codedActs.length} coded to Ideology questions (saved, not counted); ${orders.length} orders`);
    pub.people[id]=publicFor(id,{acts,scored,statements:readIf('data/exec-statements.json')?.statements,marks,coded,orders,codes});
    all.people[id]={name:p.name,terms:p.terms,unreadCongresses:unread,counts:{signed:n('signed'),vetoed:n('vetoed'),unsigned:n('unsigned'),orders:orders.length},laws:acts,coded:codedActs,orders};
    queue.people[id]=waiting(orders,codes).map(o=>({id:o.id,type:o.type,title:o.title,signed:o.signed,url:o.url}));
  }
  pub.effectiveness=pushStats(stFile.statements,lawDate,known,indexCongresses(index),{from:stFile.readFrom||null,today,families:readIf('data/president-push-families.json')});
  // The full list of pushes (each with its calls, weight and outcome) is for review and stays out of the public file.
  writeJSON(PUSHES_FILE,{about:'Every push on Congress behind a president\'s Effectiveness (pushStats in scripts/exec-actions.mjs): the bills, the dated White House letters (urls), weight and outcome. Built '+today+'.',built:today,terms:pub.effectiveness.terms.map(t=>({id:t.id,label:t.label,rate:t.rate,rateIfPendingFailed:t.rateIfPendingFailed,list:t.list}))});
  pub.effectiveness={...pub.effectiveness,terms:pub.effectiveness.terms.map(({list,...t})=>t)};
  writeJSON(OUT,pub);writeJSON(ALL,all);writeJSON(QUEUE,queue);
  return {pub,all,queue};
}

// A president's pushes on Congress (approved Dec. 22, 2026; replaces Agenda Enacted, the share of supported bills that became law).
// A push is one bill the White House formally supported (a Statement of Administration Policy with the position "support"), or one
// family of bills that are the same push (data/president-push-families.json: the SAVE Act in 2025 and the SAVE America Act in
// 2026). Its dated calls are those statements. Weight = 1 + min(2, months from the first to the last call ÷ 6), so a push with one
// call weighs 1 and one held a year or more weighs 3. Credit: 1 when any of its bills became law in the term, 0 when every bill
// is dead (its Congress ended with no law, so a pending bill is never called failed early), a partial credit from the families
// file when a sourced law passed part of the ask, and no credit yet (pending) while a Congress is still sitting.
// Only bills and joint resolutions count (a simple or concurrent resolution can't become law).
// statements: saved statements; lawDate: Map bill -> the date it became law; known: Set of bills in the bill index; have: the
// Congresses with bill files; from: how far back the statements have been read; families: data/president-push-families.json.
export const AGENDA_TERMS=[{id:'obama2',person:'obama',label:'Obama 2013–2017',range:BENCHMARKS.obama.terms[0],benchmark:true},
  {id:'trump1',person:'trump',label:'Trump 2017–2021',range:TERMS.trump.terms[0],benchmark:true},
  {id:'biden',person:'biden',label:'Biden 2021–2025',range:BENCHMARKS.biden.terms[0],benchmark:true},
  {id:'trump2',person:'trump',label:'Trump 2025–',range:TERMS.trump.terms[1]}];
export const PUSH={minResolved:10};
export const congressEnds=c=>`${1789+2*c}-01-03`;
const LAW_TYPES=new Set(['hr','s','hjres','sjres']);
const DAYS=864e5;
export const pushWeight=(first,last)=>1+Math.min(2,(Date.parse(last)-Date.parse(first))/DAYS/30.44/6);
export function pushStats(statements,lawDate,known,have,{from=null,today,families=null}){
  const fam=new Map();
  for(const f of families?.families||[])for(const b of f.bills||[])fam.set(b,f);
  return {current:'trump2',terms:AGENDA_TERMS.map(t=>{
    const groups=new Map();
    for(const st of statements||[]){
      if(st.person!==t.person||st.pos!=='support'||!inTerm(st.date,[t.range]))continue;
      for(const b of st.bills||[]){
        if(!LAW_TYPES.has(b.split('-')[1]))continue;
        const f=fam.get(b),key=f?f.id:b;
        const g=groups.get(key)||groups.set(key,{id:key,title:f?.title||st.title.replace(/^Statement of Administration Policy:\s*/,''),bills:new Set(),calls:new Map(),family:f||null}).get(key);
        g.bills.add(b);g.calls.set(`${st.date}|${st.url}`,{date:st.date,url:st.url});
      }
    }
    const list=[];let unknown=0;
    for(const g of groups.values()){
      const bills=[...g.bills].sort(),calls=[...g.calls.values()].sort((x,y)=>x.date.localeCompare(y.date));
      if(!bills.every(b=>known.has(b))){unknown++;continue;}
      const laws=bills.map(b=>lawDate.get(b)).filter(d=>d&&inTerm(d,[t.range])).sort();
      const dead=bills.every(b=>congressEnds(Number(b.split('-')[0]))<=today);
      const first=calls[0].date,last=calls.at(-1).date;
      let credit=null,why;
      if(laws.length){credit=1;why=`Became law ${laws[0]}`;}
      else if(g.family?.partial&&dead){credit=g.family.partial.credit;why=`Partly enacted: ${g.family.partial.why}`;}
      else if(dead){credit=0;why='Died: no law before its Congress ended';}
      else why='Pending: its Congress is still sitting';
      list.push({id:g.id,title:g.title,bills,first,last,calls:calls.length,weight:Math.round(pushWeight(first,last)*100)/100,credit,why,urls:calls.map(c=>c.url)});
    }
    list.sort((x,y)=>x.first.localeCompare(y.first)||x.id.localeCompare(y.id));
    const done=list.filter(p=>p.credit!=null),sum=(l,f)=>l.reduce((a,p)=>a+p.weight*f(p),0);
    const W=sum(done,()=>1),rate=W?sum(done,p=>p.credit)/W:null;
    const all=sum(list,()=>1),rateIfFailed=all?sum(list,p=>p.credit||0)/all:null;
    return {id:t.id,label:t.label,benchmark:!!t.benchmark,pushes:list.length,resolved:done.length,pending:list.length-done.length,unknownBills:unknown,
      rate,rateIfPendingFailed:rateIfFailed,unread:unreadCongresses([t.range],have,today),statementsUnread:!(from&&from<=t.range[0]),list};
  })};
}
// The Ideology items from a president's laws and vetoes (acts: [{bill, kind, date, title, law}]) and the White House's
// formal positions (statements: [{date, title, bills: ["119-hr-1"], pos: 'support'|'oppose'|null, url}]), on the bills coded
// to a question (coded: data/question-bills.json): [{question, bill, kind: 'signed'|'vetoed'|'wh'|'lean' (an order that leans a side without binding it, half weight), date, side: the
// question's side the item points to, title, law, url}]. A veto, and a position against a bill, point to the other side.
export function ideologyItems(acts,statements,coded,orders=[],codes={}){
  const byBill=new Map();
  for(const [q,list] of Object.entries(coded||{}))if(q!=='about'&&list&&typeof list==='object')for(const [bill,v] of Object.entries(list)){
    const side=Array.isArray(v)?v[0]:null;if(side!==0&&side!==1)continue;
    (byBill.get(bill)||byBill.set(bill,[]).get(bill)).push({question:q,side});
  }
  const out=[];
  for(const a of acts||[]){
    if(a.kind!=='signed'&&a.kind!=='vetoed')continue;
    for(const c of byBill.get(a.bill)||[])out.push({question:c.question,bill:a.bill,kind:a.kind,date:a.date,side:a.kind==='vetoed'?1-c.side:c.side,title:a.title,law:a.law||null,url:billUrl(a.bill)});
  }
  for(const st of statements||[]){
    if(st.pos!=='support'&&st.pos!=='oppose')continue;
    for(const bill of st.bills||[])for(const c of byBill.get(bill)||[])out.push({question:c.question,bill,kind:'wh',date:st.date,side:st.pos==='support'?c.side:1-c.side,title:st.title,law:null,url:st.url});
  }
  // An executive order a reviewer coded to a question: signing it takes that side (saved codes only; --none is no item).
  for(const o of orders||[]){
    for(const c of codes?.[o.id]?.questions||[])if(c&&(c.side===0||c.side===1))out.push({question:c.question,bill:o.id,kind:c.lean?'lean':'signed',date:o.signed,side:c.side,title:o.title,law:null,url:o.url});
  }
  const by=(x,y)=>String(y.date).localeCompare(String(x.date))||x.question.localeCompare(y.question);
  return out.sort(by);
}
// The White House's positions on the bills Working Families First scores: [{bill, pos, date, title, url}], newest first.
export function scoredPositions(statements,marks){
  const out=[];
  for(const st of statements||[]){
    if(st.pos!=='support'&&st.pos!=='oppose')continue;
    for(const bill of st.bills||[])if(marks.has(bill))out.push({bill,pos:st.pos,date:st.date,title:st.title,url:st.url});
  }
  return out.sort((x,y)=>String(y.date).localeCompare(String(x.date)));
}
// A president's part of public/exec-actions.json.
export function publicFor(id,{acts,scored,statements,marks,coded,orders=[],codes={}}){
  const mine=(statements||[]).filter(s=>s.person===id);
  return {scored:scored.map(s=>({...s,src:{t:`Congress.gov: ${s.title}${s.law?` (Public Law ${s.law})`:''}`,u:billUrl(s.bill)}})),
    statements:scoredPositions(mine,marks),ideology:ideologyItems(acts,mine,coded,orders,codes)};
}

// Rebuilds public/exec-actions.json from the saved data/exec-actions.json (its laws and vetoes) and the statements saved
// since, with no bill files or network: after the statements job, or a change to the bills scored or coded.
export function rebuildPublic({today=new Date().toISOString().slice(0,10)}={}){
  const R=readIf('public/research.json')||{},bills=(R.bills||[]).map(b=>({...b,...billScore(b)}));
  const marks=new Map(bills.filter(b=>b.status==='scored').flatMap(b=>[b.id,...(b.versions||[])].map(k=>[k,b])));
  const coded=readIf('data/question-bills.json')||{},all=readIf(ALL)||{people:{}},statements=readIf('data/exec-statements.json')?.statements||[];
  const old=readIf(OUT)||{},pub={about:old.about||'',built:today,people:{}};
  if(old.effectiveness)pub.effectiveness=old.effectiveness;
  for(const id of Object.keys(all.people)){
    const acts=all.people[id].laws||[],scored=acts.filter(a=>a.kind!=='unsigned'&&marks.has(a.bill)).map(a=>({bill:a.bill,credit:marks.get(a.bill).id,kind:a.kind,date:a.date,law:a.law,title:a.title,side:marks.get(a.bill).side}));
    pub.people[id]=publicFor(id,{acts,scored,statements,marks,coded,orders:all.people[id].orders||[],codes:readIf(CODES)?.codes||{}});
  }
  writeJSON(OUT,pub);return pub;
}

// A reviewer-approved code for one order, from the command line's arguments. questions: the alignment question ids
// (public/questions.json) and the side index (0 or 1) the order takes on each.
export function addCode(codes,id,{questions=[],wff=null,none=null,today}){
  if(!/^(eo|proc|memo)-[\w-]+$/.test(id))throw new Error(`Not an order id: ${id} (eo-14251, proc-10887 or memo-<document number>)`);
  for(const q of questions)if(![0,1].includes(q.side)||!q.question||!q.why)throw new Error('Each --question needs --side 0 or 1 and a --why');
  if(wff&&!['people','profit'].includes(wff.side))throw new Error('--wff is people or profit');
  if(!questions.length&&!wff&&!none)throw new Error('Give at least one --question, a --wff or --none "why"');
  return {...codes,[id]:{questions,wff,none,coded:today}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const argv=process.argv,all=k=>argv.flatMap((a,i)=>a===k?[argv[i+1]]:[]),one=k=>all(k)[0]??null;
  if(argv.includes('--rebuild-public')){const pub=rebuildPublic();for(const [id,x] of Object.entries(pub.people))console.log(`${id}: ${x.scored.length} scored signatures, ${x.statements.length} White House positions on scored bills, ${x.ideology.length} Ideology items`);}
  else if(one('--code')){
    const qs=all('--question'),sides=all('--side').map(Number),whys=all('--why');
    const file=readIf(CODES)||{about:'Reviewer-approved codes for a president\'s orders: the alignment questions each takes a side on, and its Working Families First side. Saved only, not counted yet (scripts/exec-actions.mjs --code).',codes:{}};
    file.codes=addCode(file.codes,one('--code'),{questions:qs.map((q,i)=>({question:q,side:sides[i],why:whys[i],...(all('--lean').includes(q)?{lean:true}:{})})),wff:one('--wff')?{side:one('--wff'),why:one('--why-wff')}:null,none:one('--none'),today:new Date().toISOString().slice(0,10)});
    writeJSON(CODES,file);console.log(`Saved the code for ${one('--code')} in ${CODES}.`);
  }else if(process.argv.includes('--list')){
    const q=readIf(QUEUE)?.people||{};
    for(const [id,list] of Object.entries(q)){console.log(`${id}: ${list.length} orders waiting to be coded`);for(const o of list.slice(0,40))console.log(`  ${o.id}  ${o.signed||''}  ${o.title}`);}
  }else await run({noFetch:process.argv.includes('--no-fetch')});
}
