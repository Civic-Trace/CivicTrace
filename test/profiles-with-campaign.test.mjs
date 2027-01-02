import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {profilesWithCampaign,readSeedCampaign,siteIds} from '../scripts/profiles-with-campaign.mjs';

const read=f=>JSON.parse(fs.readFileSync(new URL(`../public/${f}`,import.meta.url),'utf8'));
const seed=new Map([['basicone',{receipts:1000,committee:'C1'}],['zero',{receipts:0,committee:'C2'}],['H0TX15124',{receipts:5000,committee:'C3'}],['fullone',{receipts:9,committee:'CX'}]]);

test('a basic profile (no campaign in research.json) gets its campaign from the saved campaign record',()=>{
  const m=profilesWithCampaign({research:{members:[{id:'fullone',camp:{receipts:77,cmteId:'CF'}}],cands:[]},elect:{members:[{id:'elected',camp:{receipts:50,cmteId:'CE'}}]},seed,ids:new Set(['basicone','zero','fullone','elected'])});
  assert.deepEqual([...m.keys()].sort(),['basicone','elected','fullone']);
  assert.equal(m.get('basicone').camp.receipts,1000);assert.equal(m.get('basicone').camp.cmteId,'C1');
  // a full profile keeps its own figures, never the seed's
  assert.equal(m.get('fullone').camp.receipts,77);
});
test('a record saved under an FEC candidate ID, or with $0 raised, is not a person with a campaign (unknown stays unknown)',()=>{
  const m=profilesWithCampaign({research:{},elect:{},seed,ids:new Set(['basicone','zero'])});
  assert.ok(!m.has('zero'));assert.ok(!m.has('H0TX15124'));
});
test('readSeedCampaign skips a missing file and bad lines',()=>{
  assert.equal(readSeedCampaign('/no/such/file.jsonl').size,0);
  const f=new URL('../data/seed/campaign.jsonl',import.meta.url);
  const m=readSeedCampaign(f);assert.ok(m.size>300);
});

// The real files: every basic profile with a saved campaign has its last 5 years and career read, or a reason it could not be (never silently absent).
test('the real files: a basic profile such as Schumer has PACs by kind and money for the time switch, or says why not',()=>{
  const ids=siteIds(read),seedMap=readSeedCampaign(new URL('../data/seed/campaign.jsonl',import.meta.url)),
    research=read('research.json'),elect=read('members-elect.json'),
    who=profilesWithCampaign({research,elect,seed:seedMap,ids}),
    dp=read('donor-kinds.json'),mp=read('money-periods.json');
  assert.ok(who.size>=500,`only ${who.size} people with a campaign`);
  const missingKinds=[],missingMoney=[];
  for(const id of who.keys()){
    if(!dp.kinds[id])missingKinds.push(id);
    for(const period of ['five','career'])if(!mp.people[id]?.[period]&&!mp.why[id]?.[period])missingMoney.push(`${id}:${period}`);
  }
  // Someone with no PAC check at all in the FEC's files has no kinds entry (nothing to show, not unread): allow only a handful.
  assert.ok(missingKinds.length<=10,`no PACs-by-kind entry for ${missingKinds.length}: ${missingKinds.slice(0,8)}`);
  assert.deepEqual(missingMoney,[],'every person with a campaign has each period read or a reason');
  for(const id of ['schumer','scalise','murkowski']){
    assert.ok(dp.kinds[id]?.five?.cats&&Object.keys(dp.kinds[id].five.cats).length>5,`${id}: PACs by kind, last 5 years`);
    assert.ok(mp.people[id]?.five?.receipts>1e6,`${id}: money, last 5 years`);
  }
});

test('the PACs-by-kind lists are their own file, so donor-periods.json (loaded on every visit) stays small',()=>{
  const dp=read('donor-periods.json'),dk=read('donor-kinds.json');
  assert.equal(dp.kinds,undefined);assert.ok(Object.keys(dk.kinds).length>500);assert.ok(dp.people.schumer);
});
