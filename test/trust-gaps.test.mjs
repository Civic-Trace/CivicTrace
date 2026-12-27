import test from 'node:test';
import assert from 'node:assert/strict';
import {gaps,unreadCampaignPages,ideologyGaps,campaignState,morningNote,closeOrder} from '../scripts/trust-gaps.mjs';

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
  assert.equal(run([person('b','6 decided of 7 promises found, 0 checked claims')],{queue:[{person:'b',kind:'promise',draft:{assessment:'consistent'}}]})[0].next,'review');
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

const Q=[...'abcdefghij'].map((c,i)=>({id:`q${c}`,cat:i<5?'x':'y',liberal:0})).concat([{id:'qnone',cat:'z',liberal:null}]);
const ip=(id,stances)=>({id,name:id,kind:'house',stances,scores:{ideology:{graded:false}}});
test('Ideology: only questions with a conservative side set count, and candidates are an upper bound',()=>{
  const r=ideologyGaps({coverage:{people:[ip('p',['qa','qb','qnone'])]},questions:Q,candidatesOf:()=>['qa','qc','qd','qnone','qf','qg']});
  assert.equal(r[0].questions,2);assert.equal(r[0].categories,1);assert.equal(r[0].candidates,4);
  assert.deepEqual(r[0].withCandidates,{q:6,c:2});
  assert.equal(r[0].next,'partial');   // 6 questions never reach 15
});
test('Ideology: a person with nothing saved to tag is "none"; graded and unread rows are skipped',()=>{
  const r=ideologyGaps({coverage:{people:[ip('p',['qa']),{id:'g',name:'g',stances:[],scores:{ideology:{graded:true}}},{id:'n',name:'n',scores:{ideology:{graded:false}}}]},questions:Q,candidatesOf:()=>[]});
  assert.equal(r.length,1);assert.equal(r[0].next,'none');
});
test('campaign state: unknown build date is null, never a count of none',()=>{
  assert.deepEqual(campaignState([{}, {built:'2026-12-01',campaigns:[{unread:['x']}]}]),{people:2,withUnread:1,built:'2026-12-01'});
  assert.equal(campaignState([]).built,null);
});
test('morning note: nothing without a coverage file',async()=>{assert.equal(await morningNote({coverage:null}),null);});

test('queued items the finder could not draft a verdict for are no step for a person',()=>{
  const queue=[{person:'b',kind:'promise',draft:{assessment:'unclear'}},{person:'b',kind:'promise',draft:{assessment:'pending'}}];
  assert.equal(run([person('b','6 decided of 7 promises found, 0 checked claims')],{queue})[0].queued,0);
  assert.equal(run([person('b','6 decided of 7 promises found, 0 checked claims')],{queue:[{person:'b',kind:'promise',draft:{assessment:'consistent'}}]})[0].next,'review');
});
test('close order: fewest promises needed first, least text first, and not those only waiting on votes',()=>{
  const rows=[{id:'a',next:'read',needPromises:2},{id:'b',next:'read',needPromises:1},{id:'c',next:'read',needPromises:1},{id:'d',next:'votes',needPromises:1},{id:'e',next:'read',needPromises:0}];
  assert.deepEqual(closeOrder(rows,{a:5,b:900,c:20}),['c','b','a']);
});
