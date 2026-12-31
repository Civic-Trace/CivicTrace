// The one list of everyone (scripts/roster.mjs) and the check of who each job leaves out (scripts/roster-check.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {buildRoster,loadRoster,seatCheck,seatWinners} from '../scripts/roster.mjs';
import {check,FILES,RULES} from '../scripts/roster-check.mjs';
import {JOBS} from '../scripts/autopilot.mjs';

const roster=buildRoster({senators:[{id:'a',name:'A',since:'2001-01-03'}],members:[{id:'b',name:'B',since:'2020-01-03'},{id:'c',name:'C',since:'2026-12-01',profiled:true}],elect:[{id:'d',name:'D',takesOffice:'2027-01-03'}]});
const ent=(o={})=>[{file:'f.json',pick:d=>d.people,covers:'sitting',job:'x',minShare:0,...o}];
const today=Date.parse('2026-12-31');

test('the roster has every chamber, marks who sits and keeps a person on one list only',()=>{
  assert.deepEqual(roster.people.map(p=>[p.id,p.chamber,p.sitting]),[['a','S',true],['b','H',true],['c','H',true],['d','E',false]]);
  const dup=buildRoster({senators:[{id:'x'}],members:[{id:'x'}]});
  assert.equal(dup.people.length,1);assert.match(dup.problems[0],/x is on two lists: S and H/);
});
test('someone a file should hold but doesn\'t, with no reason, is reported',()=>{
  const r=check({roster,files:{'f.json':{people:{a:1}}},entries:ent(),today});
  assert.deepEqual(r.unexplained.map(u=>u.id),['b']);  // c took office 29 days ago: explained by the new-member rule
  assert.equal(r.counts['f.json'].expected,3);
});
test('a reason in the reasons file, or an open note, stops it failing but stays on the list',()=>{
  const files={'f.json':{people:{a:1}}};
  const withReason=check({roster,files,entries:ent(),reasons:{'f.json':{b:'because'}},today});
  assert.equal(withReason.unexplained.length,0);assert.equal(withReason.gaps['f.json'].find(m=>m.id==='b').why,'because');
  const open=check({roster,files,entries:ent(),open:{'f.json':{b:'looking into it'}},today});
  assert.equal(open.unexplained.length,0);assert.equal(open.counts['f.json'].open,1);
});
test('members-elect are not expected in a file of sitting members, and are in one that covers all',()=>{
  const files={'f.json':{people:{a:1,b:1,c:1}}};
  assert.equal(check({roster,files,entries:ent(),today}).unexplained.length,0);
  assert.deepEqual(check({roster,files,entries:ent({covers:'all'}),today}).unexplained.map(u=>u.id),['d']);
});
test('a file that is not there fails the check rather than passing as empty',()=>{
  const r=check({roster,files:{},entries:ent(),today});assert.equal(r.unexplained[0].why,'file not found');
});
test('"covers unprofiled" leaves out full profiles',()=>{
  const r=check({roster,files:{'f.json':{people:{}}},entries:ent({covers:'unprofiled'}),today});
  assert.deepEqual(r.unexplained.map(u=>u.id).sort(),['a','b','d']);
});
test('every file the check reads exists, and the daily job is on autopilot',()=>{
  for(const e of FILES)assert.ok(fs.existsSync(new URL(`../${e.file}`,import.meta.url)),e.file);
  assert.ok(RULES.length>3);
  assert.ok(JOBS.some(j=>j.key==='roster-check'&&j.when==='day'));
});
test('the real roster has no person on two lists',()=>{assert.deepEqual(loadRoster().problems,[]);});

test('a file that collapses fails as a whole even when each gap has a reason; an open file does not',()=>{
  const reasons={'f.json':{a:'x',b:'x',c:'x'}};
  const r=check({roster,files:{'f.json':{people:{}}},entries:ent({minShare:0.9}),reasons,today});
  assert.equal(r.unexplained.length,1);assert.equal(r.unexplained[0].id,'*');assert.match(r.unexplained[0].why,/only 0 of the 3/);
  assert.equal(check({roster,files:{'f.json':{people:{}}},entries:ent({minShare:0.9,open:'being rebuilt'}),reasons,today}).unexplained.length,0);
  assert.equal(check({roster,files:{'f.json':{people:{a:1,b:1}}},entries:ent({minShare:0.5}),reasons,today}).unexplained.length,0);
});

test('"profiled-elect" expects full profiles and members-elect, not basic sitting members',()=>{
  const r=check({roster,files:{'f.json':{people:{}}},entries:ent({covers:'profiled-elect'}),today});
  assert.deepEqual(r.unexplained.map(u=>u.id),['d']);  // c (a full profile) took office 29 days ago: explained by the new-member rule; a and b are basic sitting members
});

test('a seat winner with only a candidate profile joins the list once, as a member-elect; one already listed is not doubled',()=>{
  const r=buildRoster({senators:[{id:'s1',state:'AK'}],members:[{id:'h1',state:'WY'}],winners:[{id:'w1',seat:'S-AK',state:'AK'},{id:'h1',seat:'S-WY',state:'WY'},{id:'w1',seat:'S-AK'}]});
  assert.deepEqual(r.problems,[]);
  assert.deepEqual(r.people.map(p=>[p.id,p.chamber]),[['s1','S'],['h1','H'],['w1','E']]);
  assert.equal(r.people.find(p=>p.id==='w1').profiled,true);
  assert.deepEqual(r.people.find(p=>p.id==='h1').winsSeat,['S-WY']);
});
test('the real list holds a person for every one of the 540 seats (541 less one: Morrison takes Klobuchar seat), and the seat check fails when one is missing',()=>{
  const real=loadRoster();
  assert.deepEqual(seatCheck(real),[]);
  assert.equal(real.people.length,540);
  const noWinner=buildRoster({senators:real.people.filter(p=>p.chamber==='S').map(p=>({id:p.id,state:p.state})),members:real.people.filter(p=>p.chamber==='H').map(p=>({id:p.id,state:p.state})),elect:[]});
  const problems=seatCheck(noWinner);
  assert.ok(problems.some(x=>/^Senate [A-Z]{2}: 1 people for 2 seats/.test(x)));
  assert.ok(problems.some(x=>/^House [A-Z]{2}-\d+: .* is not on the site's list/.test(x)));
});
test('every Senate and House winner the site records resolves to a candidate profile or a listed person',()=>{
  assert.deepEqual(seatWinners().filter(w=>w.noProfile&&!loadRoster().people.some(p=>p.id===w.id)).map(w=>w.seat),[]);
});
