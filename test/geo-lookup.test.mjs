import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseGeoQuery,resolve,afterSwitch,SWITCH_AT} from '../public/geo-lookup.js';
import {classify,seatOf,REDRAWN,SLIVER} from '../scripts/build-geo-lookup.mjs';

const data=JSON.parse(fs.readFileSync(new URL('../public/geo-lookup.json',import.meta.url),'utf8'));
const person=(st,d)=>({id:`${st}${d}`,name:`Rep ${st}${d}`,party:'D'});
const ctx=(now,seats=null)=>({data,now:new Date(now),house:person,lost:()=>null,senators:st=>st==='DC'?[]:[{id:'a'+st,name:'Sen A',party:'D'},{id:'b'+st,name:'Sen B',party:'R'}],seats});
const BEFORE='2026-12-28T12:00:00Z',AFTER='2027-01-05T12:00:00Z';

test('what counts as a ZIP or county search',()=>{
  assert.deepEqual(parseGeoQuery('90210'),{kind:'zip',zip:'90210'});
  assert.deepEqual(parseGeoQuery('90210-1234'),{kind:'zip',zip:'90210'});
  assert.equal(parseGeoQuery('902').kind,'zip-partial');
  assert.equal(parseGeoQuery('Texas'),null,'a state name stays a name search');
  assert.equal(parseGeoQuery('Harris'),null,'a county needs the word county, parish or borough');
  assert.deepEqual(parseGeoQuery('Harris County, TX'),{kind:'county',name:'harris county',st:'TX'});
  assert.deepEqual(parseGeoQuery('harris county texas'),{kind:'county',name:'harris county',st:'TX'});
});
test('a ZIP in one district names one House member and the two senators',()=>{
  const r=resolve('10001',ctx(BEFORE));
  assert.deepEqual(r.people.map(p=>p.id),['NY12','aNY','bNY']);
  assert.equal(r.multi,false);
});
test('a split ZIP lists every district, never picks one, and links the address lookup',()=>{
  const r=resolve('90210',ctx(BEFORE));
  assert.deepEqual(r.people.filter(p=>p.role==='House').map(p=>p.id),['CA32','CA36','CA30']);
  assert.match(r.people[2].sub,/small part/);
  assert.equal(r.multi,true);assert.equal(r.lookup,true);
  assert.ok(r.notes.some(n=>/split between 3/.test(n)));
});
test('a county name used in several states asks which state',()=>{
  const r=resolve('Washington County',ctx(BEFORE));
  assert.equal(r.kind,'pick');assert.ok(r.states.length>=30);
  const one=resolve(r.states.find(s=>s.st==='PA').query,ctx(BEFORE));
  assert.equal(one.kind,'result');assert.equal(one.title,'Washington County, PA');
});
test('a county lists all its districts',()=>{
  const r=resolve('Harris County, TX',ctx(BEFORE));
  assert.ok(r.people.filter(p=>p.role==='House').length>=7);assert.equal(r.multi,true);
});
test('DC and the territories show their delegate',()=>{
  assert.deepEqual(resolve('20002',ctx(BEFORE)).people.map(p=>p.id),['DC0']);
  assert.match(resolve('00901',ctx(BEFORE)).people[0].sub,/PR delegate/);
});
test('a ZIP with no district on file says so and offers the address lookup',()=>{
  const r=resolve('00000',ctx(BEFORE));assert.equal(r.kind,'notfound');assert.equal(r.lookup,true);
});
test('before Jan. 3, 2027 a redrawn state still shows who serves now, with a warning',()=>{
  const r=resolve('90210',ctx(BEFORE));assert.ok(r.notes.some(n=>/can't be confirmed for 2027/.test(n)));
  assert.equal(afterSwitch(new Date('2027-01-03T04:59:00Z')),false);assert.equal(afterSwitch(new Date(SWITCH_AT)),true);
});
test('from Jan. 3, 2027 a redrawn state shows only the senators and the address lookup',()=>{
  for(const zip of ['90210','77002']){
    const r=resolve(zip,ctx(AFTER));
    assert.deepEqual(r.people.map(p=>p.role),['Senate','Senate'],zip);assert.equal(r.lookup,true);
  }
  assert.deepEqual(resolve('Harris County, TX',ctx(AFTER)).people.map(p=>p.role),['Senate','Senate']);
});
test('from Jan. 3, 2027 other states show the new members from house-seats, and say when a seat is not called',()=>{
  const r=resolve('10001',ctx(AFTER,{'NY-12':{id:'newbie',name:'New Member',party:'D'}}));
  assert.equal(r.people[0].id,'newbie');
  const p=resolve('10001',ctx(AFTER,{'NY-12':{pending:'runoff'}}));
  assert.equal(p.people[0].id,undefined);assert.match(p.people[0].name,/not called/);
});
test('the redrawn list is the nine states with a confirmed new 2026 map (not MO, VA or MD)',()=>{
  assert.deepEqual([...REDRAWN].sort(),['AL','CA','FL','LA','NC','OH','TN','TX','UT']);
  assert.deepEqual(data.redrawn,REDRAWN,'public/geo-lookup.json is out of date: run npm run geo:lookup -- --cached');
});
test('the builder drops boundary slivers, keeps small parts, and never lets a tiny piece become the main one',()=>{
  assert.equal(seatOf('0698'),'CA0');
  assert.equal(seatOf('1198'),'DC0');assert.equal(seatOf('0200'),'AK0');assert.equal(seatOf('0632'),'CA32');
  const c=classify([{seat:'A1',land:9_000_000},{seat:'A2',land:300_000},{seat:'A3',land:SLIVER-1}]);
  assert.deepEqual(c,{main:['A1'],small:['A2']});
  assert.equal(classify([{seat:'A1',land:0}]),null);
});
test('MO, VA and MD keep their House members after Jan. 3, 2027 (their 2026 elections ran on the old lines)',()=>{
  const r=resolve('63101',ctx(AFTER,{'MO-1':{id:'mo1',name:'M One',party:'D'}}));
  assert.ok(r.people.some(p=>p.id==='mo1'));
  assert.deepEqual(resolve('10001',ctx(BEFORE)).notes.filter(n=>/confirmed/.test(n)),[]);
});
test('an independent city is found with its state, and the word city alone is still a name search',()=>{
  assert.deepEqual(parseGeoQuery('Richmond city, VA'),{kind:'county',name:'richmond city',st:'VA'});
  assert.equal(parseGeoQuery('Salt Lake City'),null);assert.equal(parseGeoQuery('New York city'),null);
  const r=resolve('Richmond city, VA',ctx(BEFORE));assert.equal(r.kind,'result');assert.equal(r.title,'Richmond city, VA');
  assert.equal(resolve('Baltimore city, MD',ctx(BEFORE)).kind,'result');assert.equal(resolve('St. Louis city, MO',ctx(BEFORE)).kind,'result');
});
