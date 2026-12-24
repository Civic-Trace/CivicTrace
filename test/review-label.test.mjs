import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewLabel,REVIEW_MIN_GRADES} from '../public/coverage.js';
const row=n=>Object.fromEntries(['ideology','word','showsup','aboveboard','peoplefirst'].map((k,i)=>[k,{graded:i<n}]));
test('reviewed research is only for hand-entered profiles',()=>{assert.equal(reviewLabel(false,null).key,'reviewed');});
test('basic profile: 3 full grades is graded from records',()=>{assert.equal(REVIEW_MIN_GRADES,3);assert.equal(reviewLabel(true,row(3)).key,'records');assert.equal(reviewLabel(true,row(5)).text,'Graded from records');});
test('basic profile: fewer than 3 is limited grades, never reviewed',()=>{for(const n of [0,1,2]){const l=reviewLabel(true,row(n));assert.equal(l.key,'limited');assert.equal(l.text,'Limited grades so far');}});
test('provisional scores do not count',()=>{const r=row(3);r.ideology={graded:false,provisional:true};assert.equal(reviewLabel(true,r).key,'limited');});
