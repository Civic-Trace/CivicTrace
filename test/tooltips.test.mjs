import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('trade hover card: late/on-time tag, full name, fact rows; cut-off names finished',()=>{
  const c=read('public/charts.js');
  assert.match(c,/data-tip-trade=/);
  assert.match(c,/fullName=n=>/);
  assert.match(c,/\['Traded',when\(r\.traded\)\]/);
});
test('plain hover text is one card style on charts and the Parties page, and the Parties page shows only one card',()=>{
  assert.match(read('public/tip-text.js'),/export function fillTipText/);
  assert.match(read('public/parties.js'),/fillTipText\(box,t\)/);
  assert.match(read('public/charts.js'),/if\(el\.closest\('\.pt'\)\)return;/);
});
test('the trade pages name the Ethics Record, not the retired Integrity grade',()=>{
  const l=read('public/live.js');
  assert.ok(!/Integrity grade/.test(l));
  assert.match(l,/counts toward the Ethics Record only after review/);
});
test('the stock trades table is an open/close row',()=>{
  assert.match(read('public/live.js'),/<details class="tv"><summary>All stock trades in a table/);
});
test('hover facts bold the numbers, dates and trade words a reader looks for',()=>{
  const t=read('public/tip-text.js');
  assert.match(t,/function bold\(/);
  assert.match(t,/bought\|sold\|exchanged/);
  assert.match(read('public/remake.css'),/\.tip-lines \.tt-l b\{/);
});
test('the Overview legal card is named Ethics Record; its old #...-integrity link still works',()=>{
  const a=read('public/app.js');
  assert.match(a,/ovCard\('Ethics Record','Legal & ethics records'/);
  assert.match(a,/Details and sources in Ethics Record →/);
  assert.match(a,/integrity:\['overview'\]/);
});
