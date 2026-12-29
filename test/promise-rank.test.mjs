import test from 'node:test';
import assert from 'node:assert/strict';
import {promiseWording,rankScore} from '../scripts/promise-rank.mjs';

test('counts distinct first-person promise sentences and skips code', () => {
  const text='I will fight to lower the cost of prescription drugs. I will fight to lower the cost of prescription drugs. The weather was nice today in town. Chris believes in schools and jobs for everyone. createElement("p",{className:"x"},"I will do things in the code");';
  assert.equal(promiseWording([text]),1);
});
test('ranks much wording and few pledges found first', () => {
  assert.ok(rankScore(20,0)>rankScore(20,6));
  assert.ok(rankScore(30,2)>rankScore(10,2));
});
