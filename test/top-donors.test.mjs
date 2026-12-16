import {withRemovedResearch} from './fixtures/with-removed.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {topDonors,topDonorsCard} from '../public/top-donors.js';
import {pacTypeOf} from '../public/pac-types.js';

const research=withRemovedResearch(JSON.parse(fs.readFileSync(new URL('../public/research.json',import.meta.url),'utf8')));
const people=[...research.members,...research.cands];
const opts=s=>({bundled:research.bundled?.people?.[s.id],groups:{...Object.fromEntries((research.groupPos||[]).map(g=>[g.key,g.org])),...(research.bundled?.names||{})},conduits:research.bundled?.conduits||{},categories:research.categories||{},pacNames:research.pacNames,pacType:i=>pacTypeOf(research,i)});
const by=id=>people.find(p=>p.id===id);

test('Hickenlooper: AIPAC counts once, its passed-on gifts plus its own PAC check, and ranks first',()=>{
  const r=topDonors(by('hickenlooper'),opts(by('hickenlooper')));
  const first=r.tiers[0].list[0];
  assert.match(first.name,/AIPAC/);
  assert.ok(Math.abs(first.a-319743.52)<0.01,String(first.a));
  assert.match(first.parts,/233 gifts/);assert.match(first.parts,/\$10,000 PAC check/);
  // its own PAC line is not listed again as a second donor
  assert.equal(r.tiers.flatMap(t=>t.list).filter(d=>/AIPAC/i.test(d.name)).length,1);
});

test('a tie takes one place and lists its names; places are in order of amount',()=>{
  const s=by('ossoff'),r=topDonors(s,opts(s));
  assert.equal(r.tiers.length,3);
  assert.ok(r.tiers.every((t,i,a)=>!i||a[i-1].a>t.a),'strictly falling');
  const tie=r.tiers.find(t=>t.list.length>1);assert.ok(tie,'Ossoff has PACs tied at the limit');
  assert.ok(tie.list.every(d=>Math.abs(d.a-tie.a)<0.5));
  const html=topDonorsCard(s,opts(s));
  assert.match(html,new RegExp(`${tie.list.length} PACs tied`));assert.match(html,/each:/);
});

test('every profile: no NaN, at most three places, leadership committees left out, nothing listed twice',()=>{
  let n=0;
  for(const s of people){
    const r=topDonors(s,opts(s));if(!r)continue;n++;
    assert.ok(r.tiers.length<=3,s.id);
    const html=topDonorsCard(s,opts(s));
    assert.doesNotMatch(html,/NaN|undefined|Infinity/,s.id);
    const all=r.tiers.flatMap(t=>t.list);
    assert.ok(all.every(d=>d.kind!=='Leadership PACs & politician-affiliated committees'),s.id);
    assert.equal(new Set(all.map(d=>d.name)).size,all.length,`${s.id} lists a name twice`);
  }
  assert.ok(n>=30,`${n} cards`);
});

test('no campaign report: no card; no PAC lines read: says so and ranks only the groups; employers say not read yet',()=>{
  assert.equal(topDonorsCard({camp:{missing:true}},{}),'');
  const s={camp:{receipts:1000000,pac:50000},pac:{rows:[]}};
  const html=topDonorsCard(s,{bundled:{aipac:{routed:5000,n:12}},groups:{aipac:'AIPAC'},conduits:{aipac:['C1']}});
  assert.match(html,/PAC checks not read yet/);assert.match(html,/AIPAC/);assert.match(html,/by employer\): not read yet/);
  const none=topDonorsCard({camp:{receipts:1000000,pac:0},pac:{rows:[]}},{});
  assert.match(none,/No gifts from groups or PACs read yet/);
});
