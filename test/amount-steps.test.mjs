import test from 'node:test';import assert from 'node:assert/strict';
import {amountSteps,stepOf,amountStepsBar} from '../public/seats.js';
test('eight steps hold about an eighth of the members each',()=>{
  const v=Array.from({length:400},(_,i)=>1000*(i+1));const s=amountSteps(v);
  assert.equal(s.count,8);const c=Array(8).fill(0);v.forEach(x=>c[stepOf(x,s)]++);
  c.forEach(n=>assert.ok(n>=45&&n<=55,String(c)));
});
test('one huge total does not squeeze everyone into the lightest step',()=>{
  const v=[...Array.from({length:99},(_,i)=>500+i*50),1e7];const s=amountSteps(v);
  assert.equal(stepOf(1e7,s),s.count-1);assert.ok(stepOf(2000,s)>0);
});
test('edges that round to the same number merge, so a lopsided lobby gets fewer steps',()=>{
  const v=[...Array(60).fill(1000),...Array(20).fill(1010),5000,9000,2e6];const s=amountSteps(v);
  assert.ok(s.count<8);assert.deepEqual(s.edges,[...new Set(s.edges)].sort((a,b)=>a-b));
});
test('no amounts gives no steps; legend lists the top step first',()=>{
  assert.equal(amountSteps([]),null);assert.equal(amountSteps([0,-5]),null);
  const h=amountStepsBar(amountSteps(Array.from({length:80},(_,i)=>(i+1)*1000)));
  assert.ok(h.indexOf('and up')<h.indexOf('Under'));
});
