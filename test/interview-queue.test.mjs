import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {problems,check,ISSUES} from '../scripts/interview-queue.mjs';

const people=new Set(['ossoff','collins']);
const ok={id:'ossoff-m4a-2020-10-01',person:'ossoff',issue:'M4A',side:'oppose',kind:'direct',asked:'Do you support Medicare for All?',quote:'No.',date:'2020-10-01',url:'https://www.axios.com/example/',outlet:'Axios',found:'2026-12-16',status:'pending'};

test('a complete item passes; the queue file on disk is clean', ()=>{
  assert.deepEqual(problems(ok,people,'2026-12-16'),[]);
  assert.deepEqual(check(JSON.parse(fs.readFileSync(new URL('../data/interview-queue.json',import.meta.url)))),[]);
});
test('the issues are the site\'s own list, no leans, no made-up people, no future dates', ()=>{
  assert.ok(ISSUES.includes('Raise Minimum Wage $15+')&&ISSUES.includes('Cancel Student Debt'));
  assert.ok(problems({...ok,issue:'Medicare'},people).length);
  assert.ok(problems({...ok,side:'lean-oppose'},people).length);
  assert.ok(problems({...ok,person:'smith'},people).length);
  assert.ok(problems({...ok,date:'2030-01-01'},people,'2026-12-16').length);
  assert.ok(problems({...ok,asked:''},people).length);
  assert.ok(problems({...ok,url:'http://x.com/a'},people).length);
});
test('the same answer found twice is flagged', ()=>{
  assert.equal(check({items:[ok,{...ok,id:'b',url:'https://other.com/x/'}]},people).length,1);
});

import {plan,apply} from '../scripts/apply-interviews.mjs';
const q=(o)=>({items:[{...ok,issue:'M4A',status:'approved',date:'2026-12-20',...o}]});
test('approved answers become statements on the issue\'s side; others are left out', ()=>{
  const d=plan(q({}),{});assert.equal(d[0].add[1],'single-payer');assert.deepEqual(d[0].add[2].slice(0,3),[1,'No.','2026-12-20']);
  assert.equal(plan(q({status:'pending'}),{}).length,0);
  assert.match(plan(q({issue:'End Citizens United'}),{})[0].skip,/narrower/);
  assert.match(plan(q({issue:'Cancel Student Debt'}),{})[0].skip,/no question/);
  assert.match(plan(q({kind:'reported'}),{})[0].skip,/quoted/);
  assert.ok(plan(q({kind:'reported',quoted:true}),{})[0].add);
});
test('one statement per question per campaign; the same link is not copied twice', ()=>{
  const said={ossoff:{'single-payer':[[0,'x','2026-03-01','https://a/','Campaign website, 2026: Health']]}};
  assert.match(plan(q({}),said)[0].skip,/2026 campaign/);
  assert.match(plan(q({}),{ossoff:{'single-payer':[[1,'No.','2026-12-20',ok.url,'Interview, Axios']]}})[0].skip,/already/);
  const s=apply({},plan(q({}),{}));assert.equal(s.ossoff['single-payer'].length,1);
});
