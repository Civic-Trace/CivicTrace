import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {partyCompare,groupOf} from '../scripts/party-compare.mjs';
import {bioFrom} from '../scripts/member-bio.mjs';
import {partiesHTML,money} from '../public/parties.js';

const house={members:[{id:'a',name:'A',party:'D',bioguide:'A1',chamber:'H'},{id:'b',name:'B',party:'R',bioguide:'B1'},{id:'c',name:'C',party:'R',bioguide:'C1'}],
  lostSeats:[{name:'L',party:'R',bioguide:'L1'},{name:'Kay',party:'I',bioguide:'K1'}]};
const senate={senators:[{id:'s',name:'Sand',party:'I',bioguide:'S1'},{id:'z',name:'Zed',party:'I',bioguide:'Z1'}],lostSeats:[]};
const bio={A1:['F','1960-01-01','D'],B1:['M','1970-01-01','R'],C1:['F','1980-01-01','R'],L1:['M','1950-01-01','R'],K1:['M','1975-01-01','R'],S1:['M','1941-09-08','D'],Z1:['M','1960-01-01','']};
const cov=id=>({id,scores:{ideology:{graded:true,value:-80},word:{graded:false,value:null},showsup:{graded:true,value:80},unbought:{graded:null,value:null},aboveboard:{graded:true,value:90},peoplefirst:{graded:true,value:100}}});
const base={house,senate,bio,coverage:[cov('a'),cov('s')],campaign:{},corpPacs:{a:[1000,2]},netWorth:{a:{low:1000,high:3000,assets:[{code:'ST'},{code:'MF'}]},b:{unreadable:true}},
  trades:{a:{rows:[{traded:'2026-03-01',type:'sale'},{traded:'2025-03-01',type:'purchase'}]}},today:'2026-12-24',
  race:{source:'CRS',url:'u',asOf:'2025-08-04',note:'n',members:{D:10,R:20},groups:{black:{label:'Black',D:3,R:1},hispanic:{label:'Hispanic',D:2,R:2}}}};

test('an independent counts with the party they caucus with; one with no caucus is left out', ()=>{
  assert.equal(groupOf({party:'I',bioguide:'S1'},bio),'D');
  assert.equal(groupOf({party:'I',bioguide:'K1'},bio),'R');
  assert.equal(groupOf({party:'I',bioguide:'Z1'},bio),null);
  const r=partyCompare(base);
  assert.equal(r.parties.D.members,2);assert.deepEqual(r.parties.D.independents,['Sand']);
  assert.equal(r.parties.R.members,4);assert.deepEqual(r.parties.R.independents,['Kay']);
  assert.deepEqual(r.left,['Zed']);
});
test('members who lost in November count in the demographics only', ()=>{
  const r=partyCompare(base);
  assert.equal(r.parties.R.lostSeats,2);
  assert.equal(r.parties.R.gender.women+r.parties.R.gender.men,4);
  assert.equal(r.parties.R.netWorth.unread,2,'a member with an unreadable report and one with none are unknown, not zero');
  assert.equal(r.parties.R.stocks.read,0);
});
test('a score average counts only graded people and says how many; unread is unknown, not zero', ()=>{
  const r=partyCompare(base);
  assert.deepEqual(r.parties.D.scores.ideology,{avg:-80,graded:2,of:2});
  assert.equal(r.parties.D.scores.unbought.avg,null);assert.equal(r.parties.D.scores.unbought.graded,0);
  assert.equal(r.parties.R.scores.ideology.avg,null,'no one graded: unknown');
  assert.equal(r.parties.R.scores.ideology.of,0);
});
test('net worth uses the midpoint of the range, stocks and trades count what was read', ()=>{
  const r=partyCompare(base);
  assert.equal(r.parties.D.netWorth.median,2000);assert.equal(r.parties.D.netWorth.n,1);
  assert.equal(r.parties.D.stocks.owners,1);assert.equal(r.parties.D.stocks.holdings,1);
  assert.deepEqual([r.parties.D.trades.traders,r.parties.D.trades.count,r.parties.D.trades.sales,r.parties.D.trades.buys],[1,1,1,0],'only this year\'s trades');
});
test('race: White is everyone not in a listed group', ()=>{
  const r=partyCompare(base);
  assert.equal(r.race.parties.D.slices[0].count,5);assert.equal(r.race.parties.R.slices[0].count,17);
  assert.equal(r.race.parties.D.slices.reduce((t,x)=>t+x.count,0),10);
});
test('the congress-legislators file is read into gender, birth date and caucus', ()=>{
  const p=bioFrom([{id:{bioguide:'X1'},bio:{gender:'F',birthday:'1960-02-03'},terms:[{caucus:'Democrat'}]},{id:{bioguide:'X2'},bio:{gender:'M'},terms:[]}]);
  assert.deepEqual(p,{X1:['F','1960-02-03','D']});
});
test('the page shows few-graded marks, unknown, the independents and both pies', ()=>{
  const d={built:'2026-12-24',sources:{},...partyCompare(base)};
  const html=partiesHTML(d);
  assert.match(html,/few graded/);assert.match(html,/Unknown/);assert.match(html,/Sand with the Democrats/);
  assert.equal((html.match(/conic-gradient/g)||[]).length,2);assert.match(html,/White \/ Caucasian/);assert.match(html,/Show racial makeup as pie charts/);assert.match(html,/class="pt-rnums"/);
  assert.match(partiesHTML(null),/haven't been built yet/);
  assert.equal(money(1234567),'$1.2M');assert.equal(money(null),'—');
});
test('the built file matches the repo: both parties, every score, race slices add up', ()=>{
  const d=JSON.parse(fs.readFileSync(new URL('../public/party-compare.json',import.meta.url)));
  for(const g of ['D','R']){assert.ok(d.parties[g].members>200);assert.equal(Object.keys(d.parties[g].scores).length,6);
    assert.equal(d.race.parties[g].slices.reduce((t,x)=>t+x.count,0),d.race.parties[g].total);}
  assert.deepEqual(d.left,[]);
});
test('the spread graphs: a histogram on a shared scale, with the median and skew', async ()=>{
  const {hist,skew}=await import('../scripts/party-compare.mjs');
  assert.deepEqual(hist([-100,-95,0,100],-100,100,50),[2,0,1,1]);
  assert.ok(skew([1,1,1,1,10])>0,'a long tail to the right is positive');assert.ok(skew([-10,1,1,1,1])<0);
  const d=JSON.parse(fs.readFileSync(new URL('../public/party-compare.json',import.meta.url)));
  const html=partiesHTML(d);
  assert.match(html,/Show how ideology is spread/);assert.match(html,/Show how ages are spread/);
  assert.ok((html.match(/class="pt-hbars"/g)||[]).length>=4&&(html.match(/class="pt-hbars"/g)||[]).length%2===0,'two graphs, one per party, for each opened tab');
  assert.equal(d.parties.D.dist.ideology.bins.reduce((t,x)=>t+x,0),d.parties.D.scores.ideology.graded,'every graded person is in a bar');
});
test('the spread graphs draw a smooth line through the bar tops', async ()=>{
  const {linePath}=await import('../public/parties.js');
  const p=linePath([0,5,10,5],10);
  assert.match(p,/^M12\.50,100\.00 C/);assert.equal((p.match(/C/g)||[]).length,3,'one curve between each pair of bars');
  assert.equal(linePath([],0),'');
  assert.match(partiesHTML(JSON.parse(fs.readFileSync(new URL('../public/party-compare.json',import.meta.url)))),/class="pt-hline d"/);
});
test('the monthly trades graph has a dotted average of the completed months', ()=>{
  const d=JSON.parse(fs.readFileSync(new URL('../public/party-compare.json',import.meta.url)));
  for(const g of ['D','R']){const t=d.parties[g].dist.trades,cur=Number(d.built.slice(5,7))-1,done=t.bins.slice(0,cur);assert.ok(Math.abs(t.avg-done.reduce((a,b)=>a+b,0)/cur)<.06);}
  assert.equal((partiesHTML(d).match(/class="pt-avg"/g)||[]).length,2);
});
