import test from 'node:test';
import assert from 'node:assert/strict';
import {rosterChanges,describe} from '../scripts/roster-changes.mjs';

const id=b=>({bioguide:b});
const person=(b,first,last,terms)=>({id:{bioguide:b},name:{first,last},terms});
const hern=person('H1','Kevin','Hern',[{type:'rep',start:'2025-01-03',end:'2026-11-30',state:'OK',district:1},{type:'sen',start:'2026-11-30',end:'2027-01-03',how:'special-election',state:'OK',class:2}]);
const ted=person('T1','Mark','Tedford',[{type:'rep',start:'2026-11-30',end:'2027-01-03',state:'OK',district:1}]);
const arm=person('A1','Alan','Armstrong',[{type:'sen',start:'2026-03-24',end:'2026-11-30',state:'OK',class:2}]);
const m=(b,name,party,extra)=>({...id(b),id:name.toLowerCase().split(' ').pop(),name,party,...extra});

test('a mid-term swap: a House member who joins the Senate, the member who takes their seat, and the senator they replace',()=>{
  const site={Senate:{senators:[m('A1','Alan Armstrong','R',{state:'OK',class:2})],lostSeats:[]},House:{members:[m('H1','Kevin Hern','R',{state:'OK',district:1,seat:'OK-1'})],lostSeats:[]}};
  const next={Senate:{senators:[m('H1','Kevin Hern','R',{state:'OK',class:2})],lostSeats:[]},House:{members:[m('T1','Mark Tedford','R',{state:'OK',district:1,seat:'OK-1'})],lostSeats:[]}};
  const c=rosterChanges({current:[hern,ted],historical:[arm],site,next});
  const kinds=c.map(x=>`${x.chamber}:${x.kind}:${x.name}`).sort();
  assert.deepEqual(kinds,['House:added:Mark Tedford','House:moved-out:Kevin Hern','Senate:left:Alan Armstrong','Senate:moved:Kevin Hern']);
  assert.match(describe(c.find(x=>x.kind==='left')),/last term 2026-03-24 to 2026-11-30/,'a source for each change');
  assert.equal(c.find(x=>x.kind==='moved-out').to,'Senate');
  assert.match(c.find(x=>x.kind==='moved').source,/special-election/);
});

test('matched by Bioguide ID, never by name: a namesake in the same seat is a different person',()=>{
  const site={Senate:{senators:[],lostSeats:[]},House:{members:[m('X1','Jim Smith','R',{state:'TX',district:3,seat:'TX-3'})],lostSeats:[]}};
  const next={Senate:{senators:[],lostSeats:[]},House:{members:[m('X2','Jim Smith','R',{state:'TX',district:3,seat:'TX-3'})],lostSeats:[]}};
  assert.deepEqual(rosterChanges({current:[],historical:[],site,next}).map(x=>x.kind).sort(),['added','left']);
});

test('a changed term is a relabel, and a lost seat closes when its member leaves office early',()=>{
  const site={Senate:{senators:[m('M1','Ashley Moody','R',{state:'FL',class:3,termEnd:'2026-11-03',nextElection:2026})],lostSeats:[{state:'OH',party:'R',until:null}]},House:{members:[],lostSeats:[{state:'CA',district:34,party:'D',until:'2027-01-03'}]}};
  const next={Senate:{senators:[m('M1','Ashley Moody','R',{state:'FL',class:3,termEnd:'2029-01-03',nextElection:2028})],lostSeats:[]},House:{members:[],lostSeats:[]}};
  const c=rosterChanges({current:[],historical:[],site,next});
  assert.deepEqual(c.find(x=>x.kind==='relabeled').changes,['term end: 2026-11-03 → 2029-01-03','next election: 2026 → 2028']);
  assert.deepEqual(c.filter(x=>x.kind==='lost-seat-closed').map(x=>x.seat).sort(),['CA-34','OH']);
  assert.deepEqual(rosterChanges({current:[],historical:[],site:next,next}),[],'nothing to change when they match');
});
