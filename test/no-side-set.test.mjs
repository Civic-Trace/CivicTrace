import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {NO_SIDE_SET} from '../public/rating-groups.js';
import {RATING_SET} from '../scripts/build-group-lean.mjs';
const ratings=JSON.parse(fs.readFileSync(new URL('../public/group-ratings.json',import.meta.url),'utf8'));
test('every Nonpartisan rating group without a stated reason is marked "no side set"; none with a reason is',()=>{
  const none=Object.entries(ratings.groups).filter(([,g])=>g.lean==='none').map(([k])=>k);
  const unexplained=none.filter(k=>!RATING_SET[k]);
  assert.deepEqual([...NO_SIDE_SET].sort(),unexplained.sort());
  assert.ok(!none.filter(k=>RATING_SET[k]).some(k=>NO_SIDE_SET.has(k)));
});
