// Who leaves the site on Dec. 31, 2026 (scripts/leaving-members.mjs): sitting members who hold no seat in the 120th Congress.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {sameName,predecessor,kindOf,leavers} from '../scripts/leaving-members.mjs';
import {removedList} from '../scripts/remove-people.mjs';

test('names match on last name plus first name or nickname, never a different first name',()=>{
  assert.ok(sameName('Buddy Carter','Earl L. "Buddy" Carter'));
  assert.ok(sameName('Jan Schakowsky','Janice D. Schakowsky'));
  assert.ok(sameName('Chuy García','Jesús G. "Chuy" García'));
  assert.ok(!sameName('Mike Rogers','Dale Rogers'),'same last name, different first name');
  assert.ok(!sameName('Barry Moore','Blake D. Moore'));
});
test('the predecessor a member-elect replaces, and how',()=>{
  assert.equal(predecessor('Open seat; replacing Nancy Pelosi (D)'),'Nancy Pelosi');
  assert.equal(predecessor('Defeated Diana DeGette (D) in a primary'),'Diana DeGette');
  assert.equal(kindOf('Defeated Diana DeGette (D) in a primary'),'lost a primary');
  assert.equal(kindOf('Defeated Brad Finstad (R)'),'lost the general election');
  assert.equal(kindOf('Open seat; replacing Nancy Pelosi (D)'),'open seat');
});
test('a member leaves when they hold no seat; a member who moved districts or won a Senate seat stays',()=>{
  const house={members:[{id:'a',name:'Ann Lee',state:'TX',district:1,party:'D'},{id:'b',name:'Bob Roe',state:'TX',district:2,party:'R'},{id:'c',name:'Cy Moved',state:'TX',district:3,party:'D'},{id:'d',name:'Di Senate',state:'TX',district:4,party:'R'},{id:'del',name:'Del Egate',state:'PR',delegate:true}]};
  const seats={seats:{'TX-1':{id:'a'},'TX-2':{id:'x'},'TX-5':{id:'c'}}};
  const research={races:[{id:'S-TX',chamber:'S',state:'TX',keys:['d'],result:{winner:'d'}}],liteRaces:[]};
  const r=leavers({house,senate:{senators:[]},research,elect:{members:[]},seats,removed:{people:[]}});
  assert.deepEqual(r.out.map(o=>o.id),['b'],'Bob holds no seat; Cy holds a different district; Di won the Senate race');
  assert.deepEqual(r.kept.map(k=>k.id),['d']);
});
test('on the real data: everyone listed is off the site, nobody who sits in the 120th is',()=>{
  const read=f=>JSON.parse(fs.readFileSync(new URL(`../${f}`,import.meta.url),'utf8'));
  const R=removedList(),seats=Object.values(read('public/house-seats.json').seats).map(x=>x.id).filter(Boolean);
  for(const id of seats)assert.ok(!R.ids.has(id),`${id} holds a House seat in the 120th`);
  const left=R.people.filter(p=>p.removedOn==='2026-12-31');
  assert.equal(left.filter(p=>p.chamber==='S').length,13);assert.equal(left.filter(p=>p.chamber==='H').length,67);
  const again=leavers({house:read('public/house.json'),senate:read('public/senate.json'),research:read('public/research.json'),elect:read('public/members-elect.json'),seats:read('public/house-seats.json'),removed:read('data/removed.json')});
  assert.deepEqual(again.out,[],'run again, nobody else leaves');
});

test('their saved records are kept in archive/, which nothing reads, so they can come back',()=>{
  const R=removedList(),dir=new URL('../archive/not-returning-2026-12-31/',import.meta.url);
  for(const p of R.people.filter(p=>p.removedOn==='2026-12-31')){
    const f=new URL(`${p.id}.json`,dir);assert.ok(fs.existsSync(f),`${p.id} is archived`);
    const a=JSON.parse(fs.readFileSync(f,'utf8'));assert.equal(a.removed.id,p.id);assert.ok(Object.keys(a.files).length>=5,`${p.id}: their entries in the data files were saved`);
  }
  assert.ok(fs.existsSync(new URL('README.md',dir)));
});
