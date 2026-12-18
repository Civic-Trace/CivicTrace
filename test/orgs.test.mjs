import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {makeOrgs,GROUP_ABOUT,EMPLOYER_ABOUT} from '../public/orgs.js';
const data=JSON.parse(await fs.readFile(new URL('../public/research.json',import.meta.url),'utf8'));
const orgs=makeOrgs(data);

test('every group whose positions are collected has a description',()=>{
  for(const g of data.groupPos)assert.ok(GROUP_ABOUT[g.key],g.key);
  assert.equal(orgs.about(data.groupPos[0].org),orgs.group(data.groupPos[0].key));
  assert.match(orgs.group(data.groupPos[0].key),/\n• Who: /);
});
test('outside spenders: the researched note first, then what kind of committee it is',()=>{
  const noted=data.ie.cm.find(c=>c[3]&&c[2]==='super_pac');
  const a=orgs.spender(noted);assert.ok(a.includes(noted[3].split(/(?<=[.!?])\s/)[0].replace(/\.$/,'')));assert.match(a,/Super PAC/);
  const party=data.ie.cm.find(c=>c[2]==='party');assert.match(orgs.spender(party),/Party committee/);
  assert.match(orgs.about('Nrsc'),/Republican Party's committee for Senate races/);
});
test('PACs: built from the assigned sector and stated orientation; employers say they are employees\' giving',()=>{
  const i=Object.keys(data.pacOrient).map(Number).find(n=>data.members.some(s=>s.pac.rows.some(r=>r[0]===n)));
  assert.match(orgs.pac(i),new RegExp(`Orientation: ${data.pacOrient[i].replace(/[()]/g,'\\$&')}`));
  const labor=data.members.flatMap(s=>s.pac.rows).find(r=>r[2]==='labor');
  assert.match(orgs.pac(labor[0]),/Who: PAC of a labor union[\s\S]*People-aligned/);
  assert.equal(orgs.about('Anything Inc','employer'),EMPLOYER_ABOUT);
  assert.equal(orgs.about('A name found nowhere'),null,'no description is made up for an unknown name');
});

test('hover cards: a header line, then titled bullets; a trade is named only when the PAC\'s name says it',()=>{
  const lean={groupLean:{cycles:['2022','2024','2026'],groups:{},ratings:{}},pacLean:{cycles:['2022','2024','2026'],pacs:{}}};
  const idx=n=>data.pacNames.findIndex(x=>x.startsWith(n));
  const fire=idx('International Association of Firefighters'),id=data.pacIds[fire];
  lean.pacLean.pacs[id]={R:100000,D:400000,lean:'democrat',rShare:20};
  const o=makeOrgs(data,lean),c=o.pac(fire);
  assert.match(c,/^\n\(Mainly gives to Democrats: 80% of \$500K, 2022–2026\)\n• Who: PAC of a labor union or employee association for firefighters\n/);
  assert.match(c,/• FEC type: Labor union PAC/);
  // A PAC not in the lean file says "not read yet", never a side; too few gifts says so; no gifts says none.
  assert.match(makeOrgs(data,{pacLean:{pacs:{}}}).pac(fire),/^\n\(Who they back: not read yet\)/);
  lean.pacLean.pacs[id]={R:300,D:200,lean:null,rShare:60};assert.match(o.pac(fire),/Too few gifts to say: \$500/);
  lean.pacLean.pacs[id]={R:0,D:0,lean:null,rShare:null};assert.match(o.pac(fire),/No gifts to candidates found/);
  assert.match(orgs.about('Anything Inc','employer'),/\n• Example: /);
});
test('Heritage Action\'s card uses the owner\'s wording',()=>{
  assert.match(orgs.rating('heritage'),/• Who: Conservative advocacy group, the lobbying arm of the Heritage Foundation\n• What it rates: Votes on spending, taxes, regulation, immigration and judges/);
});
