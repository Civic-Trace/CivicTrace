import test from 'node:test';import assert from 'node:assert/strict';
import {check,researchProblem,ALLOWED} from '../scripts/auto-merge-guard.mjs';
const rs=(bills)=>JSON.stringify({votes:[1],billIndex:bills});
test('queue files merge',()=>{assert.equal(check({changed:['data/claim-check-queue.json','data/interview-queue.json'],read:()=>''}).ok,true);});
test('a score input or code waits',()=>{
  for(const f of ['data/question-statements.json','public/promises.json','public/exec-actions.json','data/exec-order-codes.json','scripts/x.mjs','.github/workflows/auto-merge-data.yml','data/site-updates.md'])
    assert.equal(check({changed:['data/claim-check-queue.json',f],read:()=>''}).ok,false,f);
});
test('nothing changed does not merge',()=>{assert.equal(check({changed:[],read:()=>''}).ok,false);});
test('no score input is on the list',()=>{for(const f of ALLOWED)assert.ok(!/question-statements|promises|exec-|legal-reviews|record-claims/.test(f),f);});
test('research.json: a new stand is fine',()=>{
  const b=rs([{id:'a',title:'A',groups:[{group:'x',pos:'support'}]},{id:'b',title:'B'}]);
  const h=rs([{id:'a',title:'A',groups:[{group:'x',pos:'support'},{group:'y',pos:'oppose'}]},{id:'b',title:'B',groups:[{group:'z',pos:'oppose'}]}]);
  assert.equal(researchProblem(b,h),null);});
test('research.json: another key, a changed stand, a removed stand, a changed title all wait',()=>{
  const b=rs([{id:'a',title:'A',groups:[{group:'x',pos:'support'}]}]);
  assert.match(researchProblem(b,JSON.stringify({votes:[2],billIndex:[{id:'a',title:'A',groups:[{group:'x',pos:'support'}]}]})),/outside/);
  assert.match(researchProblem(b,rs([{id:'a',title:'A',groups:[{group:'x',pos:'oppose'}]}])),/existing stand/);
  assert.match(researchProblem(b,rs([{id:'a',title:'A',groups:[]}])),/existing stand/);
  assert.match(researchProblem(b,rs([{id:'a',title:'A2',groups:[{group:'x',pos:'support'}]}])),/outside/);
  assert.match(researchProblem(b,rs([])),/outside|removed/);});
