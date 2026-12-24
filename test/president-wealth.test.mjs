// A president's Wealth boxes come from his OGE files, with unknown shown as unknown (public/president-wealth.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {presidentWealth} from '../public/president-wealth.js';
import {lineRange,netWorthPartsFrom} from '../scripts/build-exec-holdings.mjs';

test('a line\'s value range keeps an open top as null',()=>{
  assert.deepEqual(lineRange('Axos Bank Trump Tower (mortgage) Over $50,000,000 2022'),[50000001,null]);
  assert.deepEqual(lineRange('Bank (mortgage) $5,000,001 - $25,000,000 2018'),[5000001,25000000]);
  assert.equal(lineRange('no value on this line'),null);
});

test('the debts page is read apart from the assets pages',()=>{
  const text=['Part 6: Other Assets and income','ACME CORP $1,001 - $15,000','\f','Part 8: Liabilities','Bank (mortgage) $5,000,001 - $25,000,000','Other Over $50,000,000'].join('\n');
  const n=netWorthPartsFrom(text);
  assert.equal(n.assetsLow,1001);assert.equal(n.debtsLow,5000001+50000001);assert.equal(n.debtsHigh,25000000);assert.equal(n.debtsOpen,1);
});

test('his boxes: net worth can\'t be told when a debt has no top number, stocks are a floor, trades come from the reports',()=>{
  const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
  const p={id:'trump',execHoldings:read('public/exec-holdings.json')},w=presidentWealth(p,read('public/exec-trades.json'));
  assert.equal(w.net.value,'Can\'t tell');assert.ok(w.net.wait);assert.match(w.net.note,/no top number/);
  assert.match(w.stocks.value,/^At least \$\d/);assert.match(w.trades.value,/^\d{1,3}(,\d{3})+$/);
  const none=presidentWealth({id:'trump'},null);
  assert.equal(none.net.value,'Not read yet');assert.equal(none.stocks.value,'Not read yet');assert.equal(none.trades.value,'Not read yet');
});
