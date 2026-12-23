// The sentences the finder read the wrong way round (audit of Dec. 22, 2026): each must come out as no side, not a wrong one.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../src/promise-finder.mjs';
import {promiseScore} from '../public/grades.js';
import {reviewedFinderCheck} from '../scripts/build-promises.mjs';

const WRONG=[
  ['Warren','Over the course of this week, I am going to be spending a lot of time on the Senate floor talking about the problems with this bill and how it threatens working families and American taxpayers.'],
  ['Cornyn','We will be better informed, we will be better prepared, and we will be better able to prevent unintended consequences from taking a rash action like voting for the resolution today.'],
  ['Lee',"It has taken them 4 months to come up with it, and even though I have got grave concerns with the legislation and can't fathom a circumstance in which I will vote for it--although that said, that remains to be seen."],
  ['Young',"Before saying where I am going to come down on today's vote, I wish to discuss why I opposed S.J. Res. 54 in March, what has happened since then, and why I plan to vote the way I do today."],
  ['Sanders',"I hope very much we will vote against Senator Corker's motion to table, and I hope that after we do that, we will vote for the resolution that says it is time for the United States to get out of Yemen."],
  ['Kaptur','Because of the grievous harm the GROW Act imposes on workers, I strongly oppose its inclusion in the HEROES Act.'],
  ['Brown','My colleagues, when we vote today on whether we are going to pass this giveaway bill to Wall Street, just think about that.'],
  ['Warner','Let me be clear that I will do nothing and support no legislation that seriously undermines the protections that were put in place by title I and title II.'],
];
test('statements the first-cue reading got backwards now take no side',()=>{
  for(const [name,s] of WRONG){const c=F.commitmentIn(s,name);assert.ok(!c||c.side==='unclear',`${name}: ${c&&c.side}`);}
});
test('plain statements still read as before',()=>{
  assert.equal(F.commitmentIn("I can't vote for this bill as it is written.",'Lee').side,'oppose');
  assert.equal(F.commitmentIn('I will be supporting this resolution that will be coming before us this afternoon.','Durbin').side,'support');
});
test('two statements on one bill that take opposite sides both wait',()=>{
  const x=(side,u)=>({person:'lee',bill:'117-hr-3684',side,said:{date:'2021-08-01',src:{u}},flags:[],confidence:'high',draft:{assessment:'consistent',why:'x'}});
  const g=F.groupFindings([x('oppose','a'),x('support','b')]);
  assert.equal(g.length,2);assert.ok(g.every(i=>i.draft.assessment==='unclear'&&i.confidence==='low'));
});
test('an automatic "broken" check never counts toward a score',()=>{
  assert.equal(promiseScore([{assessment:'contradiction',found:{auto:true}},{assessment:'consistent'}]).clear,1);
  assert.equal(promiseScore([{assessment:'contradiction',found:{reviewed:'2026-12-22'}},{assessment:'consistent'}]).clear,2,'a reviewed one counts');
  const st={promise:true,assessment:'contradiction',said:{date:'2024-01-01',text:'x',src:{u:'https://a.gov/x'}},did:{text:'y',src:{u:'https://b.gov/y'}}};
  assert.equal(reviewedFinderCheck('p',{auto:true,at:'2026-12-22',statement:st}),null);
  assert.ok(reviewedFinderCheck('p',{at:'2026-12-22',statement:st}),'reviewed by a person');
});
