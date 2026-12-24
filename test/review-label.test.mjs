import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewLabel,REVIEW_MIN_GRADES} from '../public/coverage.js';
const row=n=>Object.fromEntries(['ideology','word','showsup','aboveboard','peoplefirst'].map((k,i)=>[k,{graded:i<n}]));
test('reviewed research is only for hand-entered profiles',()=>{assert.equal(reviewLabel(false,null).key,'reviewed');});
test('basic profile: 3 full grades is graded from records',()=>{assert.equal(REVIEW_MIN_GRADES,3);assert.equal(reviewLabel(true,row(3)).key,'records');assert.equal(reviewLabel(true,row(5)).text,'Graded from records');});
test('basic profile: fewer than 3 is limited grades, never reviewed',()=>{for(const n of [0,1,2]){const l=reviewLabel(true,row(n));assert.equal(l.key,'limited');assert.equal(l.text,'Limited grades so far');}});
test('provisional scores do not count',()=>{const r=row(3);r.ideology={graded:false,provisional:true};assert.equal(reviewLabel(true,r).key,'limited');});
import {decidedBy,sourceLine} from '../public/coverage.js';
test('decidedBy splits person and rule decisions and ignores undecided',()=>{
  assert.deepEqual(decidedBy([{status:'kept',by:'person'},{status:'kept',by:'rule'},{status:'broken'},{status:'unclear',by:'person'}]),{person:1,rule:2});});
test('sourceLine lists only graded scores',()=>{
  const r={word:{graded:true},ideology:{graded:true},showsup:{graded:false}};
  assert.equal(sourceLine(r,[{status:'kept',by:'rule'}]),'Trustworthy: 1 promise decided, 0 by a person and 1 by a rule. Ideology: by rules from official records');
  assert.equal(sourceLine({},[]),'');});
