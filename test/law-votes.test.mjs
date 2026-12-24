// The roll calls on the Legislation tab's bills that aren't saved key votes (scripts/build-law-votes.mjs, public/law-votes.json):
// display only. They never go into research.json votes/hvotes, which the scores read.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {wantedRolls,voiceSteps,record,savedKeys} from '../scripts/build-law-votes.mjs';
import {legislationModel,voiceLines,unreadLines,cardHTML} from '../public/legislation-page.js';
import {billFamilies} from '../public/bills.js';

const research={billIndex:[{id:'119-hr-1',title:'A'},{id:'119-hr-2',title:'B'}],votes:[{congress:119,session:1,number:5}],hvotes:[{year:2025,roll:10}]};
const bills=[{id:'119-hr-1',c:119,votes:[{ch:'H',roll:10,date:'2025-03-01'},{ch:'H',roll:355,date:'2026-12-11',session:2},{ch:'S',roll:5,date:'2025-04-01',session:1},{ch:'S',roll:317,date:'2026-12-18',session:2}],
    steps:[{what:'passed',ch:'H',roll:355,date:'2026-12-11'},{what:'passed',ch:'S',roll:317,date:'2026-12-18'}]},
  {id:'119-hr-2',c:119,votes:[],steps:[{what:'passed',ch:'H',roll:null,date:'2026-11-19'},{what:'agreed',ch:'S',roll:null,date:'2026-11-20'},{what:'law',ch:null,date:'2026-12-01'}]}];

test('only roll calls that aren\'t saved key votes are wanted, and a voice vote is told apart from a missing record',()=>{
  assert.deepEqual([...savedKeys(research)].sort(),['H:2025:10','S:119:1:5']);
  assert.deepEqual(wantedRolls(research,bills).map(w=>w.key),['H:2026:355','S:119:2:317']);
  assert.deepEqual(voiceSteps(research,bills),{'119-hr-2':[{ch:'H',date:'2026-11-19'},{ch:'S',date:'2026-11-20'}]});
});
test('a record carries the result with its count, the party split and only Yea and Nay positions, and is not a key vote',()=>{
  const r=record({bill:'119-hr-1',ch:'H',roll:355,date:'2026-12-11',session:2,c:119},{date:'2026-12-11',title:'Farm bill',question:'On Passage',result:'Passed',
    positions:{a:'Yea',b:'Nay',c:'Not Voting',d:'Present'},byParty:{R:{Yea:168,Nay:43},D:{Yea:207},I:{Yea:1}},source:'https://clerk.house.gov/evs/2026/roll355.xml'});
  assert.equal(r.result,'Passed 376-43');assert.deepEqual(r.pos,{a:'Yea',b:'Nay'});assert.equal(r.year,2026);assert.equal(r.roll,355);
});
test('the tab shows law votes under their bill, and says so when a chamber passed it by voice vote or could not be read',()=>{
  const data={billIndex:[{id:'119-hr-1',title:'A',status:'law',date:'2026-12-18'}],votes:[],hvotes:[],
    lawVotes:{votes:[{id:'119-2-317',lawBill:'119-hr-1',date:'2026-12-18',short:'A',question:'Bill passed',result:'Passed 88-9',pos:{x:'Yea'},party:{R:{Yea:40,Nay:9}},congress:119,session:2,number:317}],hvotes:[]}};
  const [b]=legislationModel(data,{scored:[],voice:{'119-hr-1':[{ch:'H',date:'2026-12-11'}]},unread:[{bill:'119-hr-1',ch:'S',roll:9,date:'2026-12-01'}]});
  assert.deepEqual(b.votes.map(v=>[v.chamber,v.result]),[['Senate','Passed 88-9']]);
  assert.match(voiceLines(b.voice)[0],/House passed or agreed to it by voice vote or unanimous consent on Dec 11, 2026, so no lawmaker's vote was recorded/);
  assert.match(unreadLines(b.unread)[0],/Senate roll call 9/);
  assert.match(cardHTML(b),/Senate · Passed 88-9/);
  const none=legislationModel({...data,lawVotes:null},{scored:[],voice:{'119-hr-1':[{ch:'H',date:'2026-12-11'}]}})[0];
  assert.match(cardHTML(none),/passed or agreed to it by voice vote/);
});
test('the saved file: law votes never overlap the saved key votes the scores read',()=>{
  const r=JSON.parse(fs.readFileSync(new URL('../public/research.json',import.meta.url),'utf8')),l=JSON.parse(fs.readFileSync(new URL('../public/law-votes.json',import.meta.url),'utf8'));
  const keys=savedKeys(r);
  for(const v of l.hvotes)assert.ok(!keys.has(`H:${v.year}:${v.roll}`),v.id);
  for(const v of l.votes)assert.ok(!keys.has(`S:${v.congress}:${v.session}:${v.number}`),v.id);
  assert.ok(!('lawVotes' in r),'research.json carries no law votes');
});
