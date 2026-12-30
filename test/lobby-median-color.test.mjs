// Tracking Lobby Money amounts colored against the median (approved 2026-12-30): among the senators (or House members) who took
// something from that lobby in that period, amber above the median, green at or below it; $0 and "not read yet" stay plain.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8');
const app=read('../public/app.js'),css=read('../public/remake.css'),charts=read('../public/money-charts.js');

test('every amount cell goes through one function that colors it by the median',()=>{
  assert.ok(app.includes("const hi=v>md.m;"));
  assert.ok(app.includes("const md=v>0?medianOf(x.key,p):null;if(!md)return `<b class=\"num\">${fmtFull(v)}</b>`;"),'$0 and unread stay plain');
  assert.ok(app.includes('positiveStats(careerOf(key,chOf,p).rows.map(r=>r.total))'),'the median counts only members who took something, through the helper the Overview charts share');
  assert.ok(charts.includes('filter(x=>x>0)'));
  assert.ok(app.includes("const chOf=SENATE.some(x=>x.id===s.id)?'S':HOUSE.some(x=>x.id===s.id)?'H':null"),'senators against senators, House members against House members');
  // the table and the phone rows both use periodCell
  assert.ok(app.includes('<td>${periodCell(x,p)}</td>')&&app.includes('${periodCell(x,p)}</span>`).join'));
});

test('the median is the middle value, or the mean of the two middle ones',()=>{
  const med=v=>{v=[...v].sort((a,b)=>a-b);const n=v.length;return n%2?v[(n-1)/2]:(v[n/2-1]+v[n/2])/2;};
  assert.equal(med([1,5,9]),5);assert.equal(med([2,4,6,8]),5);
  assert.ok(charts.includes('n%2?v[(n-1)/2]:(v[n/2-1]+v[n/2])/2'));
});

test('amber above, green at or below, with a light-theme pair and a key under the card',()=>{
  assert.match(css,/\.lookouts \.lk-hi \{ color: #f0b24a; \}/);assert.match(css,/\.lookouts \.lk-lo \{ color: #5fcf8a; \}/);
  assert.ok(css.includes(':root[data-theme=light] .lookouts .lk-hi')&&css.includes(':root[data-theme=light] .lookouts .lk-lo'));
  assert.ok(app.includes('${medianKey}${causes}'));
});
