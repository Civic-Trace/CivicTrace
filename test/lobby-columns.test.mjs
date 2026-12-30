// Tracking Lobby Money in two columns (approved 2026-11-28): what each lobby gave the campaign (which alone sets the mark)
// and what its own super PACs spent this cycle, + to help them win and − against them, — when it runs none.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {LOBBIES,CAUSES,TRACKER,trackerMoney} from '../public/trackers.js';

const read=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8');
const app=read('../public/app.js'),css=read('../public/remake.css');

test('the column heads are gone: each phone row carries its three periods',()=>{
  assert.ok(app.includes("const cols='';"));
  assert.ok(app.includes('<div class="lkx-only">${grid(lookouts(inp))}</div><div class="lk-rows-only">${cols}<ul class="lk-list">'),'the table on wide screens, the rows on phones');
  assert.ok(app.includes('<span class="lk-per">${LK_PERIODS.map(([p,l])=>`<span><span class="lk-pl">${l}</span>${periodCell(x,p)}</span>`).join(\'\')}</span>${split}${rivalsLine(x)}${tierTag(x)}</li>'));
  assert.ok(!app.includes('No PAC money or gifts from'));
});

test('super PAC spending still never sets the mark',()=>{
  assert.equal(trackerMoney(TRACKER.crypto,{pacLines:[]}).status,'none');
  assert.ok(app.includes('They never change the mark.'));
  const own=[...LOBBIES,...CAUSES].filter(t=>t.superPacs.length).map(t=>t.key);
  for(const k of ['aipac','crypto','tech'])assert.ok(own.includes(k),k);
});

test('four columns on every width, the + purple and the − amber',()=>{
  assert.match(css,/\.lk-list li \{ display: grid; grid-template-columns: 18px minmax\(0, 1fr\) 5\.4rem 5\.4rem;/);
  assert.match(css,/\.lk-cols \{ display: grid; grid-template-columns: 18px minmax\(0, 1fr\) 5\.4rem 5\.4rem;/);
  assert.ok(css.includes('.lookouts .lk-for { color: #9085e9; }')&&css.includes('.lookouts .lk-against { color: #c98500; }'));
});
