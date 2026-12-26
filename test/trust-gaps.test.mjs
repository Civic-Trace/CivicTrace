import test from 'node:test';
import assert from 'node:assert/strict';
import {gaps,unreadCampaignPages} from '../scripts/trust-gaps.mjs';

const person=(id,what,why='')=>({id,name:id,kind:'house',scores:{word:{graded:false,what,why}}});
const run=(people,o={})=>gaps({coverage:{people},promises:{people:o.promises||{}},promiseQueue:{items:o.queue||[]},extractQueue:{items:[]},claimQueue:{items:o.claims||[]},
  finder:{},campaignOf:()=>o.campaign||null,pendingOf:()=>o.unread||0});
test('a graded person is left out; a short one says how short',()=>{
  const r=run([{id:'a',name:'a',scores:{word:{graded:true}}},person('b','6 decided of 7 promises found, 0 checked claims')]);
  assert.equal(r.length,1);assert.equal(r[0].needPromises,1);assert.equal(r[0].found,7);
});
test('a queued vote claim does not close a promise gap',()=>{
  const r=run([person('b','6 decided of 7 promises found, 0 checked claims')],{claims:[{person:'b'}]});
  assert.equal(r[0].next,'none');
});
test('a queued promise that covers the gap goes to review; unread documents go to a read',()=>{
  assert.equal(run([person('b','6 decided of 7 promises found, 0 checked claims')],{queue:[{person:'b',kind:'promise'}]})[0].next,'review');
  assert.equal(run([person('b','0 decided of 0 promises found, 0 checked claims')],{unread:4})[0].next,'read');
});
test('promises still waiting on votes come before a read when they would close the gap',()=>{
  const r=run([person('b','6 decided of 7 promises found, 0 checked claims')],{unread:3,promises:{b:[{status:'not-tested'}]}});
  assert.equal(r[0].next,'votes');
});
test('campaign pages not read are counted, and only then',()=>{
  assert.equal(unreadCampaignPages({campaigns:[{unread:['x','y']},{more:true},{}]}),3);
  assert.equal(unreadCampaignPages(null),0);
});
