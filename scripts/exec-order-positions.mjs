// Who has spoken on each of a president's executive orders (since Dec. 22, 2026). Reads the news pages of the worker and
// business groups whose positions Working Families First counts, finds statements that name an order, and queues the
// orders where BOTH a worker group and a business group are on record, for the owner to approve. It never scores
// anything: a statement is only "on record"; whether it supports or opposes the order is read by a person.
//   - A statement names an order only by its exact number ("Executive Order 14251", "EO 14251") or its exact full title
//     (four or more words), never by topic, so one group's statement on a different order can't be pinned to this one.
//   - A group whose site refuses automated readers is listed as "not read", never as "no position" (unknown is not none).
//   node scripts/exec-order-positions.mjs [--pages 300] [--max-new 500] [--since 2025-01-20]
// Each source is read newest first until a whole page is older than --since (the start of the term), its list repeats
// (a site that ignores the page number), or the list ends. Pages already read are skipped without a fetch, so a run that
// was cut off by --max-new continues where it stopped.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const OUT='data/exec-order-positions.json',QUEUE='data/exec-order-positions-queue.json',SEEN='data/exec-order-positions-seen.json';
const UA='Mozilla/5.0 (compatible; CivicTrace research reader)';

// Groups read from their own news pages. list(p): the p-th page of the group's newest-first list; link: finds article links on it.
export const SOURCES=[
  {key:'aflcio',org:'AFL-CIO',side:'worker',list:p=>`https://aflcio.org/press/releases?page=${p}`,link:/href="(\/press\/releases\/[^"#?]+)"/g,base:'https://aflcio.org'},
  {key:'teamsters',org:'Teamsters',side:'worker',list:p=>p?`https://teamster.org/newsroom/page/${p+1}/`:'https://teamster.org/newsroom/',link:/href="(https:\/\/teamster\.org\/20\d\d\/\d\d\/[^"#?]+)"/g,base:''},
  {key:'cwa',org:'Communications Workers of America',side:'worker',list:p=>`https://cwa-union.org/news/releases?page=${p}`,link:/href="(\/(?:index%2Ephp\/)?news\/releases\/[^"#?]+)"/g,base:'https://cwa-union.org',fix:u=>u.replace('/index%2Ephp',''),skip:/^\/(?:index%2Ephp\/)?news\/releases\/?$/},
  {key:'nam',org:'National Association of Manufacturers',side:'business',list:p=>p?`https://nam.org/series/news/page/${p+1}/`:'https://nam.org/series/news/',link:/href="(https:\/\/nam\.org\/[a-z0-9][a-z0-9-]{25,}\/)"/g,base:''},
];
// Their pages refuse automated readers from the cloud (403 on Dec. 22, 2026), or have no list a script can read yet.
export const NOT_READ=[
  {org:'Economic Policy Institute',side:'worker',why:'its site refused automated readers (403)'},
  {org:'U.S. Chamber of Commerce',side:'business',why:'its site refused automated readers (403)'},
  {org:'NFIB',side:'business',why:'its site refused automated readers (403)'},
  {org:'Associated Builders and Contractors',side:'business',why:'its news list has no readable link pattern yet'},
  {org:'National Employment Law Project',side:'worker',why:'not read yet'},
];

const norm=s=>String(s||'').toLowerCase().replace(/&amp;/g,'and').replace(/['"\u2018\u2019\u201c\u201d]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
// The orders a statement's text names, by exact number or exact full title. orders: [{id:'eo-14251', number, title}].
export function ordersNamed(text,orders){
  const t=' '+norm(text)+' ',out=new Set();
  const nums=new Set([...String(text).matchAll(/(?:executive order|e\.?o\.?)\s*(?:no\.?|number)?\s*#?\s*(1[34]\d{3})(?!\d)/gi)].map(m=>m[1]));
  for(const o of orders){
    if(o.type&&o.type!=='executive_order')continue;
    if(nums.has(String(o.number))){out.add(o.id);continue;}
    const title=norm(o.title);if(title.split(' ').length>=4&&t.includes(' '+title+' '))out.add(o.id);
  }
  return [...out];
}
// Possible matches by date, for a person to read, never counted: a statement that says "executive order" in its title or
// opening and is dated 0 to 3 days after an order was signed that shares a distinctive word with it (best three). Statements often don't give the number or title.
export function possibleOrders(title,text,date,orders){
  if(!date||!/executive order/i.test(title+' '+String(text).slice(0,1500)))return [];
  const d=Date.parse(date);if(!Number.isFinite(d))return [];
  const near=orders.filter(o=>{const g=(d-Date.parse(o.signed))/864e5;return g>=0&&g<=3;});
  if(!near.length)return [];
  // Keep the ones that share a distinctive word (7+ letters) with the statement, best first; at most 3.
  const t=' '+norm(title+' '+text)+' ';
  const score=o=>norm(o.title).split(' ').filter(w=>w.length>=7&&t.includes(' '+w+' ')).length;
  const ranked=near.map(o=>[o,score(o)]).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]).slice(0,3);
  return ranked.map(([o])=>o.id);
}
export const textOf=html=>String(html).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ');
export const titleOf=html=>(/<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]||'').replace(/\s+/g,' ').trim();
export const dateOf=html=>/(?:article:published_time|datePublished)["']?\s*(?:content=|:)\s*["'](\d{4}-\d\d-\d\d)/i.exec(html)?.[1]||/<time[^>]*datetime="(\d{4}-\d\d-\d\d)/i.exec(html)?.[1]||null;
// Article links on one list page, absolute and in order, each once.
export function articleLinks(html,src){
  const seen=new Set(),out=[];
  for(const m of String(html).matchAll(src.link)){
    if(src.skip?.test(m[1]))continue;
    const u=(m[1].startsWith('http')?m[1]:src.base+m[1]).replace('/index%2Ephp','');if(!seen.has(u)){seen.add(u);out.push(u);}
  }
  return out;
}
// Orders where a worker group and a business group are both on record, from the statements found.
// found: {orderId: [{org, side, url, title, date}]}.
export function bothSides(found,orders){
  const byId=new Map(orders.map(o=>[o.id,o])),out=[];
  for(const [id,rows] of Object.entries(found)){
    const worker=rows.filter(r=>r.side==='worker'),business=rows.filter(r=>r.side==='business');
    if(worker.length&&business.length)out.push({order:id,title:byId.get(id)?.title||null,signed:byId.get(id)?.signed||null,worker,business});
  }
  return out.sort((a,b)=>String(a.signed).localeCompare(String(b.signed)));
}

export async function readSource(src,{fetchImpl,pages,maxNew,seen,orders,since='2025-01-20',log=()=>{},wait=250}){
  let fresh=0,known=0,pagesRead=0,failed=null;const listed=new Set();
  for(let p=0;p<pages;p++){
    let html;
    try{const r=await fetchImpl(src.list(p),{headers:{'user-agent':UA}});if(!r.ok){failed=`list page ${p} answered ${r.status}`;break;}html=await r.text();}catch(e){failed=e.message;break;}
    const links=articleLinks(html,src);if(!links.length)break;
    if(links.every(u=>listed.has(u)))break; // a site that ignores the page number, or the end of its list
    pagesRead++;
    links.forEach(u=>listed.add(u));
    for(const u of links){
      if(seen[u]){known++;continue;}
      if(fresh>=maxNew){failed=`stopped at ${maxNew} new pages; the next run continues`;return {fresh,known,pagesRead,failed};}
      try{const r=await fetchImpl(u,{headers:{'user-agent':UA}});if(!r.ok)continue;const h=await r.text();
        const title=titleOf(h),date=dateOf(h),text=textOf(h);seen[u]={org:src.org,side:src.side,title,date,orders:ordersNamed(text,orders),possible:possibleOrders(title,text,date,orders)};fresh++;}catch{}
      if(wait)await new Promise(r=>setTimeout(r,wait));
    }
    log(`${src.org}: page ${p+1}, ${fresh} new statements`);
    const dated=links.map(u=>seen[u]?.date).filter(Boolean);if(since&&dated.length*2>=links.length&&dated.filter(d=>d<since).length>=dated.length*0.8)break; // 80%: one pinned newer item can't keep a page of old ones going // the whole page is older than the term
  }
  return {fresh,known,pagesRead,failed};
}

// One line per group at the end of its reading, so none is ever skipped silently: read, up to date, or not read and why.
export function sourceLine(src,r){
  if(r.failed&&!r.pagesRead)return `${src.org}: NOT READ, ${r.failed}`;
  if(r.failed&&/^stopped at/.test(r.failed))return `${src.org}: read ${r.fresh} new statements, then ${r.failed}`;
  if(r.failed)return `${src.org}: read ${r.fresh} new statements from ${r.pagesRead} pages, then stopped: ${r.failed}`;
  return r.fresh?`${src.org}: read ${r.fresh} new statements (${r.pagesRead} pages)`:`${src.org}: up to date, nothing new (${r.pagesRead} pages, ${r.known} already read)`;
}
export function buildOutputs(seen,orders,sourceStatus,today){
  const found={},possible={};
  for(const [url,s] of Object.entries(seen)){
    for(const id of s.orders||[])(found[id]||(found[id]=[])).push({org:s.org,side:s.side,url,title:s.title,date:s.date});
    for(const id of (s.orders?.length?[]:s.possible||[]))(possible[id]||(possible[id]=[])).push({org:s.org,side:s.side,url,title:s.title,date:s.date});
  }
  const queue=bothSides(found,orders);
  return {
    out:{about:'Statements by worker and business groups that name a president\'s executive order, by its exact number or full title (scripts/exec-order-positions.mjs). "Not read" groups are unknown, not silent. "possibleByDate" are statements that say "executive order" within 3 days after the order was signed but do not name it: a person must read them. Nothing here is scored; whether a statement supports or opposes the order is read by a person.',built:today,sources:sourceStatus,notRead:NOT_READ,orders:found,possibleByDate:possible},
    queue:{about:'Orders where a worker group and a business group are both on record, oldest first, for the owner to approve. Nothing is scored until the owner approves the order.',built:today,orders:queue},
  };
}

const arg=(n,d)=>{const i=process.argv.indexOf(n);return i>0?process.argv[i+1]:d;};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const read=f=>{try{return JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));}catch{return null;}};
  const all=read('data/exec-actions.json')?.people||{};
  const orders=Object.values(all).flatMap(p=>(p.orders||[]).filter(o=>o.type==='executive_order').map(o=>({id:o.id,number:o.number,title:o.title,signed:o.signed,type:o.type})));
  const seen=read(SEEN)||{},today=new Date().toISOString().slice(0,10),status=[];
  const pages=+arg('--pages',300),maxNew=+arg('--max-new',500),since=arg('--since','2025-01-20');
  for(const src of SOURCES){
    const r=await readSource(src,{fetchImpl:fetch,pages,maxNew,seen,orders,since,log:console.log});
    console.log(sourceLine(src,r));
    status.push({org:src.org,side:src.side,pagesRead:r.pagesRead,newStatements:r.fresh,note:r.failed});
    fs.writeFileSync(path.join(ROOT,SEEN),JSON.stringify(seen)+'\n');
  }
  const {out,queue}=buildOutputs(seen,orders,status,today);
  fs.writeFileSync(path.join(ROOT,OUT),JSON.stringify(out,null,1)+'\n');fs.writeFileSync(path.join(ROOT,QUEUE),JSON.stringify(queue,null,1)+'\n');
  console.log(`${Object.keys(seen).length} statements read; ${Object.keys(out.orders).length} orders named; ${queue.orders.length} with both sides on record (${QUEUE}).`);
}
