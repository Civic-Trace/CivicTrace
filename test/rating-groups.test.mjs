import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ratingGroupsModel,ratingGroupsHTML,ISSUE_ORDER} from '../public/rating-groups.js';
const file=JSON.parse(fs.readFileSync('public/group-ratings.json','utf8'));
const m=ratingGroupsModel(file);
test('every group in group-ratings.json lands in exactly one lean column and one issue row', () => {
  assert.equal(m.total,Object.keys(file.groups).length);
  let seen=0;for(const i of m.issues)for(const l of ['liberal','none','conservative'])seen+=m.cell(i,l).length;
  assert.equal(seen,m.total);
  assert.equal(m.count.liberal+m.count.none+m.count.conservative,m.total);
});
test('a group is "read" only when its ratings were matched; everything else says not read yet', () => {
  for(const g of m.groups)assert.equal(g.read,!!file.groups[g.key].rated);
  const html=ratingGroupsHTML(file);
  assert.equal((html.match(/<em>not read yet<\/em>/g)||[]).length,m.groups.filter(g=>!g.read).length);
  assert.ok(m.read<m.total,'some groups are still unread');
});
test('lean comes from the file: liberal, conservative, anything else nonpartisan', () => {
  assert.equal(m.groups.find(g=>g.key==='lcv').lean,'liberal');
  assert.equal(m.groups.find(g=>g.key==='heritage').lean,'conservative');
  assert.equal(m.groups.find(g=>g.key==='lugar').lean,'none');
});
test('issues keep the set order, and every group name carries its key so the shared hover card opens', () => {
  const idx=m.issues.map(i=>ISSUE_ORDER.indexOf(i)).filter(i=>i>=0);assert.deepEqual(idx,[...idx].sort((a,b)=>a-b));
  const html=ratingGroupsHTML(file);assert.ok(!/undefined|null/.test(html));
  for(const g of m.groups)assert.ok(html.includes(`data-rating="${g.key}"`),g.key);
});
test('escapes group names', () => {
  const html=ratingGroupsHTML({groups:{x:{org:'<b>Bad</b>',lean:'liberal',issue:'Labor',status:'none',url:'https://e.com/?a=1&b=2'}}});
  assert.ok(!html.includes('<b>Bad</b>')&&html.includes('&lt;b&gt;Bad'));
});
