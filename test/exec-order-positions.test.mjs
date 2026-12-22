// Statements on a president's executive orders (scripts/exec-order-positions.mjs): matched only by exact number or full
// title, queued only when a worker group and a business group are both on record, nothing scored.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ordersNamed,possibleOrders,bothSides,articleLinks,readSource,buildOutputs,SOURCES,NOT_READ} from '../scripts/exec-order-positions.mjs';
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
test('groups that could not be read are listed as not read, not as silent; the job runs weekly',()=>{
  const {out}=buildOutputs({}, orders,[],'2026-12-22');
  assert.ok(out.notRead.some(n=>/Chamber/.test(n.org)),'unknown is not none');
  assert.equal(JOBS.find(j=>j.key==='exec-order-positions')?.when,'days:7');
  assert.ok(NOT_READ.every(n=>n.why));
});
