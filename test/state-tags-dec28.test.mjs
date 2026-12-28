// Dec. 28, 2026 weekly run: 12 clearly one-sided state bills tagged once for everyone (data/question-state-acts.json "bills") to
// the electric-vehicle question ("Should the federal government help people buy electric vehicles and pay for charging
// stations?", side 0 = Yes: rebates, tax credits, a state charging-station plan or state-built charging stations), so two sitting
// House members who were one category short of an Ideology grade (Olszewski, Mannion) reach it. Each tag is checked against the
// real data: the bill is on their exported state record, its title says what the tag says, they acted on it, and the stance
// shows in public/question-state.json with at least 3 points (the minimum for a stance).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=f=>JSON.parse(fs.readFileSync(new URL('../'+f,import.meta.url),'utf8'));
const tags=read('data/question-state-acts.json').bills,site=read('public/question-state.json').people;
// [bill key, person who acted on it, words its title must have]
const CASES=[
  ['MD-HB1345-2014','olszewski',/electric vehicles and recharging equipment - rebates and tax credits/i],
  ['MD-SB908-2014','olszewski',/electric vehicles and recharging equipment - rebates and tax credits/i],
  ['MD-HB791-2013','olszewski',/tax credits - electric vehicles/i],
  ['MD-HB163-2011','olszewski',/tax credit for electric vehicle recharging equipment/i],
  ['MD-HB164-2011','olszewski',/pilot program for charging electric vehicles/i],
  ['MD-SB179-2011','olszewski',/pilot program for charging electric vehicles/i],
  ['MD-HB167-2011','olszewski',/electric vehicle infrastructure council/i],
  ['MD-SB176-2011','olszewski',/electric vehicle infrastructure council/i],
  ['NY-A8869-2023','mannion',/electric vehicle fast charging station implementation plan/i],
  ['NY-S489-2023','mannion',/electric vehicle fast charging station implementation plan/i],
  ['NY-S1535-2023','mannion',/state owned and operated parking facilities to install and maintain charging stations/i],
  ['NY-S370-2021','mannion',/state owned and operated parking garages.*install and maintain charging stations/i],
];
test('each Dec. 28 tag matches its bill, its question and what the member did',()=>{
  const Q=new Set(read('public/questions.json').questions.map(q=>q.id));
  assert.ok(Q.has('ev-support'));
  for(const [key,who,re] of CASES){
    assert.deepEqual(tags[key],[['ev-support',0]],`${key} is tagged ev-support side 0`);
    const b=read(`data/state-records/${who}.json`).bills.find(x=>x.key===key);
    assert.ok(b,`${key} is on ${who}'s state record`);assert.match(b.title,re,key);
    assert.ok(b.role==='sponsor'||b.role==='cosponsor'||(b.votes||[]).some(v=>/^(yes|no)$/i.test(v.option)),`${who} acted on ${key}`);
    assert.ok((site[who]?.['ev-support']||[]).some(it=>String(it[3]).includes(b.identifier)),`${who}'s ev-support stance shows ${key}`);
  }
});
test('Olszewski and Mannion have at least 3 points on the electric-vehicle question, all on the Yes side',()=>{
  for(const who of ['olszewski','mannion']){
    const items=site[who]['ev-support'];
    assert.ok(items.length>=3,`${who}: ${items.length} state actions`);
    assert.ok(items.every(it=>it[0]===0),`${who}: every action takes the Yes side`);
  }
});
