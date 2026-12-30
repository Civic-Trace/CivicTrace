// Luria has two FEC candidate IDs for the 2026 VA-02 race. Outside spending filed under the old one (H8VA02111, $2.46M, Aug–Oct 2026,
// election G2026, none of it the same record as the $4.81M under the current H6VA02198) is hers too.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mergeOutside} from '../src/sources.mjs';
import {twinIds} from '../src/refresh.mjs';
import config from '../data/config.json' with {type:'json'};

const seed=Object.fromEntries(fs.readFileSync(new URL('../data/seed/outside.jsonl',import.meta.url),'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l)).filter(r=>['luria','H8VA02111'].includes(r.subject)).map(r=>[r.subject,r.snapshot]));

test('the two outside lists are added with no expenditure counted twice',()=>{
  const m=mergeOutside(seed.luria,seed.H8VA02111);
  assert.equal(m.count,seed.luria.rows.length+seed.H8VA02111.rows.length);
  assert.equal(m.total,Math.round((seed.luria.total+seed.H8VA02111.total)*100)/100);
  assert.equal(m.support,Math.round((seed.luria.support+seed.H8VA02111.support)*100)/100);
  assert.equal(m.oppose,Math.round((seed.luria.oppose+seed.H8VA02111.oppose)*100)/100);
  assert.equal(m.support+m.oppose,m.total);
  // Merging again, or in the other order, changes nothing
  const again=mergeOutside(m,seed.H8VA02111);assert.equal(again.total,m.total);assert.equal(again.count,m.count);
  assert.equal(mergeOutside(seed.H8VA02111,seed.luria).total,m.total);
  assert.deepEqual(new Set(m.rows.map(r=>r.id)).size,m.rows.length);
});
test('the same record filed under both IDs is counted once',()=>{
  const row={id:'1',transaction:'T1',committee:'C1',date:'2026-10-01',amount:100,direction:'O'};
  const a={start:'2025-01-01',through:'2026-12-24',rows:[row],excluded:{duplicates:0},rowLimit:200},b={...a,rows:[{...row,id:'2'}]};
  const m=mergeOutside(a,b);assert.equal(m.count,1);assert.equal(m.total,100);assert.equal(m.excluded.duplicates,1);
});
test('the rule finds a person\'s other ID by name and race, and leaves everyone else alone',()=>{
  const luria=config.people.find(p=>p.id==='luria');
  assert.deepEqual(twinIds(luria),['H8VA02111']);
  assert.deepEqual(twinIds(config.people.find(p=>p.id==='mendoza')),[],'same candidate ID twice: nothing to add');
  assert.deepEqual(twinIds(config.people.find(p=>p.id==='moore')),[]);
  const all=config.people.filter(p=>twinIds(p).length);assert.deepEqual(all.map(p=>p.id).sort(),['H8VA02111','luria'],'only the two entries of this one person');
});
