// Statements on a president's executive orders (scripts/exec-order-positions.mjs): matched only by exact number or full
// title, queued only when a worker group and a business group are both on record, nothing scored.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ordersNamed,possibleOrders,bothSides,articleLinks,readSource,buildOutputs,sourceLine,robotsRules,allowedBy,SOURCES,NOT_READ} from '../scripts/exec-order-positions.mjs';
import {JOBS} from '../scripts/autopilot.mjs';

const orders=[
  {id:'eo-14251',number:'14251',title:'Exclusions From Federal Labor-Management Relations Programs',signed:'2025-03-27',type:'executive_order'},
  {id:'eo-14219',number:'14219',title:'Ensuring Lawful Governance and Implementing the President\'s "Department of Government Efficiency" Deregulatory Initiative',signed:'2025-02-19',type:'executive_order'},
  {id:'eo-14252',number:'14252',title:'Short title',signed:'2025-03-27',type:'executive_order'},
];
test('an order is named only by its exact number or its full title',()=>{
  assert.deepEqual(ordersNamed('Executive Order 14251 strips rights',orders),['eo-14251']);
  assert.deepEqual(ordersNamed('EO 14251 and E.O. No. 14219',orders).sort(),['eo-14219','eo-14251']);
  assert.deepEqual(ordersNamed('Executive Order 142510 is another',orders),[],'a longer number is not this one');
  assert.deepEqual(ordersNamed('The order, “Ensuring Lawful Governance and Implementing the President’s ‘Department of Government Efficiency’ Deregulatory Initiative,” directs',orders),['eo-14219'],'curly quotes still match the full title');
  assert.deepEqual(ordersNamed('a statement about federal labor relations in general',orders),[],'a topic is not a name');
  assert.deepEqual(ordersNamed('the short title order',orders),[],'a title under four words is not enough');
});
test('a date-only candidate needs "executive order", a close date and a shared distinctive word, and is never counted',()=>{
  const c=possibleOrders('AFL-CIO on Federal Collective Bargaining Executive Order','relations programs …','2025-03-28',orders);
  assert.deepEqual(c,['eo-14251']);
  assert.deepEqual(possibleOrders('Statement on a bill','relations programs','2025-03-28',orders),[],'no "executive order", no candidate');
  assert.deepEqual(possibleOrders('Executive Order statement','relations programs','2025-05-01',orders),[],'too long after the signing');
});
test('only orders with both a worker and a business group on record are queued',()=>{
  const found={'eo-14251':[{org:'AFL-CIO',side:'worker',url:'u1'}],'eo-14219':[{org:'AFL-CIO',side:'worker',url:'u2'},{org:'NAM',side:'business',url:'u3'}]};
  assert.deepEqual(bothSides(found,orders).map(q=>q.order),['eo-14219']);
});
test('a source is read newest first, each statement once, and known ones are skipped without a fetch',async()=>{
  const src={...SOURCES[0],list:p=>`https://x.test/list?page=${p}`,link:/href="(\/a\/[^"]+)"/g,base:'https://x.test'};
  const pages={'https://x.test/list?page=0':'<a href="/a/1"></a><a href="/a/2"></a>','https://x.test/list?page=1':'<a href="/a/1"></a><a href="/a/2"></a>','https://x.test/a/1':'<title>One</title>Executive Order 14251','https://x.test/a/2':'<title>Two</title>nothing'};
  const asked=[],f=async u=>{asked.push(u);return pages[u]?{ok:true,status:200,text:async()=>pages[u]}:{ok:false,status:404,text:async()=>''};};
  const seen={},r=await readSource(src,{fetchImpl:f,pages:5,maxNew:10,seen,orders,wait:0});
  assert.equal(r.fresh,2);assert.deepEqual(seen['https://x.test/a/1'].orders,['eo-14251']);
  const again=await readSource(src,{fetchImpl:f,pages:5,maxNew:10,seen,orders,wait:0});
  assert.equal(again.fresh,0);
  assert.deepEqual(articleLinks('<a href="/a/1"></a><a href="/a/1"></a>',src),['https://x.test/a/1']);
});
test('reading stops at a page older than the term, and at a list that repeats',async()=>{
  const src={...SOURCES[0],list:p=>`https://y.test/l?page=${p}`,link:/href="(\/a\/[^"]+)"/g,base:'https://y.test'};
  const p={'https://y.test/l?page=0':'<a href="/a/new"></a>','https://y.test/l?page=1':'<a href="/a/old"></a>','https://y.test/l?page=2':'<a href="/a/never"></a>',
    'https://y.test/a/new':'<meta property="article:published_time" content="2025-03-01T10:00:00Z"><title>N</title>','https://y.test/a/old':'<meta property="article:published_time" content="2024-12-01T10:00:00Z"><title>O</title>'};
  const asked=[],f=async u=>{asked.push(u);return p[u]?{ok:true,status:200,text:async()=>p[u]}:{ok:false,status:404,text:async()=>''};};
  const r=await readSource(src,{fetchImpl:f,pages:50,maxNew:10,seen:{},orders,since:'2025-01-20',wait:0});
  assert.equal(r.pagesRead,2,'page 3 is never asked for');assert.ok(!asked.some(u=>u.includes('page=2')));
  const same={...SOURCES[0],list:()=>'https://y.test/l?page=0',link:src.link,base:src.base},a2=[];
  const r2=await readSource(same,{fetchImpl:async u=>{a2.push(u);return f(u);},pages:50,maxNew:10,seen:{},orders,since:null,wait:0});
  assert.equal(r2.pagesRead,1,'a site that ignores the page number is read once, then stopped');
});
test('one pinned newer item does not keep a page of old statements going',async()=>{
  const src={...SOURCES[0],list:p=>`https://z.test/l?page=${p}`,link:/href="(\/a\/[^"]+)"/g,base:'https://z.test'};
  const art=d=>`<meta property="article:published_time" content="${d}T10:00:00Z"><title>t</title>`;
  const pages={'https://z.test/l?page=0':[1,2,3,4,5].map(i=>`<a href="/a/o${i}"></a>`).join('')+'<a href="/a/pinned"></a>','https://z.test/l?page=1':'<a href="/a/never"></a>'};
  for(let i=1;i<=5;i++)pages[`https://z.test/a/o${i}`]=art('2024-05-01');pages['https://z.test/a/pinned']=art('2025-06-01');
  const f=async u=>pages[u]?{ok:true,status:200,text:async()=>pages[u]}:{ok:false,status:404,text:async()=>''};
  const r=await readSource(src,{fetchImpl:f,pages:9,maxNew:50,seen:{},orders,since:'2025-01-20',wait:0});
  assert.equal(r.pagesRead,1);
});
test('every group prints a line: read, up to date, or not read and why',async()=>{
  const src={...SOURCES[0],list:()=>'https://q.test/l',link:/href="(\/a\/[^"]+)"/g,base:'https://q.test'};
  const refused=await readSource(src,{fetchImpl:async()=>({ok:false,status:403,text:async()=>''}),pages:5,maxNew:5,seen:{},orders,wait:0});
  assert.match(sourceLine(src,refused),/Teamsters: NOT READ, list page 0 answered 403/);
  const seen={'https://q.test/a/1':{date:'2025-03-01',orders:[]}};
  const page=async u=>u==='https://q.test/l'?{ok:true,status:200,text:async()=>'<a href="/a/1"></a>'}:{ok:false,status:404,text:async()=>''};
  const upToDate=await readSource(src,{fetchImpl:page,pages:5,maxNew:5,seen,orders,since:null,wait:0});
  assert.match(sourceLine(src,upToDate),/Teamsters: up to date, nothing new \(1 pages, 1 already read\)/);
  assert.match(sourceLine(src,{fresh:3,pagesRead:2,known:0,failed:null}),/read 3 new statements/);
});
test('a caught-up group stops at the first page it already has; an interrupted one goes on through known pages',async()=>{
  const src={...SOURCES[1],list:p=>`https://w.test/l?page=${p}`,link:/href="(\/a\/[^"]+)"/g,base:'https://w.test'};
  const pg={'https://w.test/l?page=0':'<a href="/a/1"></a>','https://w.test/l?page=1':'<a href="/a/2"></a>','https://w.test/l?page=2':'<a href="/a/3"></a>'};
  const art=`<meta property="article:published_time" content="2025-06-01T00:00:00Z"><title>t</title>`;
  const mk=asked=>async u=>{asked.push(u);const b=pg[u]||(/\/a\/3$/.test(u)?art:null);return b!=null?{ok:true,status:200,text:async()=>b}:{ok:false,status:404,text:async()=>''};};
  const known=()=>({'https://w.test/a/1':{date:'2025-06-01',orders:[]},'https://w.test/a/2':{date:'2025-06-01',orders:[]}});
  const a1=[],r1=await readSource(src,{fetchImpl:mk(a1),pages:9,maxNew:9,seen:known(),orders,since:null,wait:0,resume:false});
  assert.equal(r1.pagesRead,1,'caught up: the weekly run stops after the first page, and is complete');assert.equal(r1.complete,true);
  assert.ok(!a1.some(u=>u.includes('page=1')));
  const a2=[],r2=await readSource(src,{fetchImpl:mk(a2),pages:9,maxNew:9,seen:known(),orders,since:null,wait:0,resume:true});
  assert.ok(r2.pagesRead>=3&&r2.fresh===1,'an interrupted first read finishes: it goes on through pages already read to the one not read yet');
  const cut=await readSource(src,{fetchImpl:mk([]),pages:9,maxNew:0,seen:{},orders,since:null,wait:0});
  assert.equal(cut.complete,false,'a read cut off by the limit is not complete');
});
test('robots.txt: its crawl delay and disallowed paths are honored',()=>{
  const r=robotsRules('User-agent: Googlebot\nDisallow: /x/\nUser-agent: *\nCrawl-delay: 10\nDisallow: /admin/\nDisallow: /core/*.css$\n');
  assert.equal(r.delay,10);assert.deepEqual(r.disallow,['/admin/','/core/*.css$']);
  assert.equal(allowedBy(r,'https://a.test/core/a.css'),false);assert.equal(allowedBy(r,'https://a.test/core/a.png'),true);
  const wild=robotsRules('User-agent: *\nDisallow: /*?q=\n');assert.equal(allowedBy(wild,'https://a.test/news/releases/x'),true,'a wildcard rule does not close the whole site');assert.equal(allowedBy(wild,'https://a.test/news?q=1'),false);
  assert.equal(allowedBy(r,'https://a.test/admin/x'),false);assert.equal(allowedBy(r,'https://a.test/press/1'),true);
});
test('a group whose terms bar automated readers is not read',()=>{
  for(const org of ['AFL-CIO','National Association of Manufacturers']){assert.ok(!SOURCES.some(s=>s.org===org),org);assert.ok(NOT_READ.some(n=>n.org===org&&/terms/.test(n.why)),org);}
});
test('groups that could not be read are listed as not read, not as silent; the job is not on autopilot',()=>{
  const {out}=buildOutputs({}, orders,[],'2026-12-22');
  assert.ok(out.notRead.some(n=>/Chamber/.test(n.org)),'unknown is not none');
  assert.equal(JOBS.find(j=>j.key==='exec-order-positions'),undefined,'not on autopilot: no business group can be read, so it can never find a pair (Dec. 22, 2026)');
  assert.ok(NOT_READ.every(n=>n.why));
});
