import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {checkStand,context,run,namesBill,numberForm,targets,congressYears} from '../scripts/bill-stands.mjs';

const research=()=>({
  billIndex:[{id:'119-hr-1',title:'One Big Beautiful Bill Act',groups:[{group:'hrc',pos:'oppose'}]},{id:'119-hr-12',title:'Some other act'},{id:'117-hr-1319',title:'American Rescue Plan Act of 2021'}],
  groupPos:[{key:'nar',positions:[]},{key:'hrc',positions:[]},{key:'chamber',positions:[{voteId:'119-1-372',wanted:'Nay'}]}],
  votes:[{id:'119-1-372',bill:{measure:'H.R. 1 (119th Congress)'},measureKey:'S:H.R.1(119thCongress)',congress:119}],hvotes:[],bills:[]});
const S=o=>({bill:'119-hr-1',group:'nar',side:'support',kind:'press-release',date:'2025-07-07',ref:'H.R. 1',title:'NAR statement on H.R. 1',
  quote:'NAR applauds Congress for passing H.R. 1, which makes permanent the 199A pass-through deduction',why:'Backs it for the small-business deduction.',url:'https://www.nar.realtor/x',...o});
const check=(o,r=research())=>checkStand(S(o),context(r),'2026-12-29');

test('a clear-cut statement in the group\'s own words is filed in the shape the bill page reads',()=>{
  const r=check({});assert.ok(r.ok);
  assert.deepEqual(Object.keys(r.entry).sort(),['date','group','kind','pos','quote','src','why']);
  assert.equal(r.entry.pos,'support');assert.equal(r.entry.src.u,'https://www.nar.realtor/x');
});
test('H.R. 1 is not H.R. 12, and the number must be in the quote or the source title',()=>{
  assert.ok(!check({quote:'NAR applauds Congress for passing H.R. 12, which makes permanent the deduction today',title:'NAR on H.R. 12'}).ok);
  assert.ok(!check({quote:'NAR applauds Congress for passing the bill, which makes permanent the 199A pass-through deduction',title:'NAR statement'}).ok);
  assert.ok(check({ref:'One Big Beautiful Bill Act',title:'NAR on the One Big Beautiful Bill Act',quote:'NAR applauds Congress for the new law, which makes permanent the 199A pass-through deduction'}).ok);
  assert.equal(numberForm('H.R. 1'),numberForm('HR 1'));assert.notEqual(numberForm('H.R. 1'),numberForm('H.R. 11'));
  assert.ok(!namesBill(S({ref:'H.R. 1',title:'Plans 1 and S. 1',quote:'one two three four five six seven'}),{title:'x'}));
});
test('the same bill number in another Congress is held: the date must fall in this Congress',()=>{
  assert.deepEqual(congressYears(119),['2025-01-01','2026-12-31']);
  const r=check({date:'2017-12-20'});assert.ok(!r.ok);assert.match(r.why,/outside the 119th/);
  assert.match(check({date:'2027-03-01'}).why,/future|outside/);
});
test('only the group\'s own statement files itself; a coalition letter, an unknown group and a mixed view wait',()=>{
  assert.match(check({kind:'coalition-letter'}).why,/coalition/);
  assert.match(check({kind:'news-report'}).why,/own statement/);
  assert.match(check({group:'nobody'}).why,/not a group on file/);
  assert.match(check({side:'mixed'}).why,/support or oppose/);
  assert.match(check({url:'http://x.org/a'}).why,/https/);
  assert.match(check({quote:'too short'}).why,/words/);
});
test('a second side for the same group on the bill, or against its saved roll call position, waits',()=>{
  assert.match(check({group:'hrc',side:'support'}).why,/conflict/);
  assert.ok(check({group:'hrc',side:'oppose'}).dup);
  assert.match(check({group:'chamber',side:'support'}).why,/roll call 119-1-372/);
  assert.ok(check({group:'chamber',side:'oppose'}).ok);
});
test('a run files the clear ones, holds the rest, and never files two for one group',()=>{
  const r=run({stands:[S({}),S({}),S({group:'hrc',side:'support'})],searched:['119-hr-1','119-hr-12','999-hr-1']},research(),'2026-12-29');
  assert.equal(r.filed.length,1);assert.equal(r.dups.length,1);assert.equal(r.held.length,1);assert.equal(r.searched.length,2);
  assert.equal(r.searched.find(s=>s.bill==='119-hr-12').found,0);       // searched, nothing found: logged as searched
});
test('lobbying clients are names to look for, never sides; a bill checked lately is left alone',()=>{
  const inf={bills:{'119-hr-1':{lobbying:{reports:50,top:[{name:'Exxon',reports:26}]}}}};
  const t=targets(research(),inf,{checked:{}},{now:'2026-12-29'});
  assert.equal(t[0].id,'119-hr-1');assert.deepEqual(t[0].alsoLobbied,['Exxon (26 reports)']);
  assert.ok(!t[0].lookFor.includes('hrc')&&!t[0].lookFor.includes('chamber'));
  assert.ok(!targets(research(),inf,{checked:{'119-hr-1':{date:'2026-12-01'}}},{now:'2026-12-29'}).some(x=>x.id==='119-hr-1'));
});
test('the real bill list takes a real stand: Heritage Action on H.R. 1 is already there, a second side is held',()=>{
  const real=JSON.parse(fs.readFileSync(new URL('../public/research.json',import.meta.url),'utf8'));
  const r=run({stands:[S({group:'heritage',side:'support',date:'2025-07-03',ref:'One Big Beautiful Bill Act',title:'Heritage Action Labels Big, Beautiful Bill a Key Vote',quote:'Heritage Action is labeling the One Big Beautiful Bill Act a key vote on the final House vote'}),
    S({group:'heritage',side:'oppose',date:'2025-07-03',ref:'One Big Beautiful Bill Act',title:'x One Big Beautiful Bill Act',quote:'Heritage Action is labeling the One Big Beautiful Bill Act a key vote on the final House vote'})]},real,'2026-12-29');
  assert.equal(r.dups.length,1);assert.equal(r.held.length,1);assert.match(r.held[0].why,/conflict/);
});
