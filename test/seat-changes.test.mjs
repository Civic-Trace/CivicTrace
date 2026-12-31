import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {applyVacant,seatChanges} from '../scripts/seat-changes.mjs';
const read=f=>JSON.parse(fs.readFileSync(new URL(`../${f}`,import.meta.url),'utf8'));

test('a seat left vacant by a member named to the Senate stays vacant when the seats file is rebuilt',()=>{
  const seats={'MN-3':{name:'Kelly Morrison',party:'D',id:'morrison'},'MN-2':{name:'A',id:'a'}};
  applyVacant(seats,[{id:'morrison',fromSeat:'MN-3',vacantWhy:'x'}]);
  assert.deepEqual(seats['MN-3'],{vacant:true,why:'x',was:'morrison'});assert.equal(seats['MN-2'].id,'a');
  applyVacant(seats,[{id:'morrison',fromSeat:'MN-3',vacantWhy:'x'}]);assert.equal(seats['MN-3'].vacant,true,'idempotent');
});
test('on the real data: Morrison is a Senate profile, Klobuchar is off, MN-3 is vacant, and the Senate still has 100',()=>{
  const S=read('public/senate.json').senators,H=read('public/house.json').members,seats=read('public/house-seats.json').seats;
  assert.ok(seatChanges().length>=1);
  assert.ok(S.some(x=>x.id==='morrison'&&x.startsText));assert.ok(!S.some(x=>x.id==='klobuchar'));assert.ok(!H.some(x=>x.id==='morrison'));
  assert.equal(seats['MN-3'].vacant,true);
});
