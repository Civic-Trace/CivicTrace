// scripts/add-group.mjs: the checks that stop a group being added half-done, and that no group on a bill shows plain.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validKey,validAbout,defaultMatch,nearMisses,matched,insertAfter,groupRecord,NO_PAC_NOTE} from '../scripts/add-group.mjs';
import {EXTRA_GROUPS,groupInfo} from '../public/bills.js';
import {GROUP_ABOUT} from '../public/orgs.js';
import {BILL_GROUPS} from '../public/grades.js';

const research=JSON.parse(fs.readFileSync(new URL('../public/research.json',import.meta.url),'utf8'));

test('a key, a name and a description must be usable',()=>{
  assert.ok(validKey('alpa'));assert.ok(!validKey('Alpa'));assert.ok(!validKey('a'));assert.ok(!validKey('1abc'));
  assert.ok(validAbout('Labor union of about 80,000 airline pilots. It lobbies Congress on aviation safety.')===null);
  assert.match(validAbout('Short.'),/under 40/);assert.match(validAbout('A long enough description with no full stop at the end of it'),/period/);
});

test('the PAC-name match: default, and the spellings that slipped past it for the pilots\' union',()=>{
  assert.equal(defaultMatch('The Air Line Pilots Association'),'^Air\\s+Line\\s+Pilots');
  const names=["Air Line Pilots Assn Int'l PAC",'Air Line Pilots Association PAC',"Air Line Pilots Assoc. Int'l Political",'Air Line Pilots Associate PAC','United Postmasters and Managers of Amer'];
  assert.deepEqual(nearMisses('Air Line Pilots Association','^Air Line Pilots Association',names).sort(),["Air Line Pilots Assn Int'l PAC","Air Line Pilots Assoc. Int'l Political",'Air Line Pilots Associate PAC'].sort());
  assert.deepEqual(nearMisses('Air Line Pilots Association','^Air Line Pilots',names),[]);
});

test('the match counts real rows: the pilots\' union, all its spellings',()=>{
  const g=research.groupPos.find(x=>x.key==='alpa'),m=matched(research,g.pacMatch[0]);
  assert.ok(m.rows>=20&&m.people>=15&&m.dollars>100000,JSON.stringify(m));
  assert.deepEqual(nearMisses(g.org,g.pacMatch[0],research.pacNames),[],'a PAC name that looks like its own is missed');
});

test('a line is added right after the object opens, and a record has the shape build-funders reads',()=>{
  assert.equal(insertAfter('a\nexport const X={\n  b:1};\n','export const X={','  c:2,'),'a\nexport const X={\n  c:2,\n  b:1};\n');
  assert.throws(()=>insertAfter('nothing','export const X={','x'));
  const r=groupRecord({key:'k',org:'K',ids:[{id:'C00000001',name:'K PAC'}],match:'^K',notFound:'n'});
  for(const f of ['key','org','committees','scorecards','status','notFound','dropped','nPositions','fecIds','pacMatch','positions'])assert.ok(f in r,f);
});

test('no group on a bill shows plain: each has a name and a description, and a group with no PAC says so',()=>{
  const keys=new Set();
  for(const b of research.billIndex)for(const e of b.groups||[])keys.add(e.group);
  for(const g of research.groupPos)keys.add(g.key);
  for(const k of keys){
    const info=groupInfo(research,k);
    assert.ok(info.org&&info.org!==k,`${k} has no name`);
    assert.ok(GROUP_ABOUT[k]||EXTRA_GROUPS[k]?.about||BILL_GROUPS[k]||info.about,`${k} has no description`);
  }
  for(const [k,g] of Object.entries(EXTRA_GROUPS)){
    if(k==='aclu')continue;   // a rating group: its scorecard is its record
    assert.ok(g.about.endsWith(NO_PAC_NOTE),`${k} does not say it has no PAC`);
  }
});
