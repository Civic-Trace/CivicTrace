import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {partyCompare,groupOf} from '../scripts/party-compare.mjs';
import {bioFrom} from '../scripts/member-bio.mjs';
import {partiesHTML,money,curve} from '../public/parties.js';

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
  assert.equal((html.match(/conic-gradient/g)||[]).length,2);assert.match(html,/White \/ Caucasian/);assert.match(html,/Show racial makeup as donut charts/);assert.match(html,/class="pt-rnums"/);
  assert.match(partiesHTML(null),/haven't been built yet/);
  assert.equal(money(1234567),'$1.2M');assert.equal(money(null),'—');
});
test('the built file matches the repo: both parties, every score, race slices add up', ()=>{
  const d=JSON.parse(fs.readFileSync(new URL('../public/party-compare.json',import.meta.url)));
  for(const g of ['D','R']){assert.ok(d.parties[g].members>200);assert.equal(Object.keys(d.parties[g].scores).length,6);
    assert.equal(d.race.parties[g].slices.reduce((t,x)=>t+x.count,0),d.race.parties[g].total);}
  assert.deepEqual(d.left,[]);
});
test('each row has its own graph: ideology gap, age pyramid, net worth bars, stock squares, trades lines, range bars, donuts', async ()=>{
  const {hist,skew,quantile}=await import('../scripts/party-compare.mjs');
  assert.deepEqual(hist([-100,-95,0,100],-100,100,50),[2,0,1,1]);
  assert.ok(skew([1,1,1,1,10])>0);assert.ok(skew([-10,1,1,1,1])<0);
  assert.equal(quantile([1,2,3,4,5],.5),3);assert.equal(quantile([0,10],.25),2.5);assert.equal(quantile([],.5),null);
  const d=JSON.parse(fs.readFileSync(new URL('../public/party-compare.json',import.meta.url)));
  const html=partiesHTML(d);
  for(const t of ['Show how ideology is spread','Show how ages are spread','Show how net worth is spread','Show how many stocks members hold','Show trades month by month','Show how Working Families First is spread','Show how Ethics Record is spread','Show how Productivity is spread','Show racial makeup as donut charts'])assert.match(html,new RegExp(t),t);
  assert.match(html,/nobody between −2 and \+9/,'the empty middle of the ideology scale is named');
  assert.equal((html.match(/class="pt-pr"/g)||[]).length>10,true);assert.equal((html.match(/class="pt-sbar"/g)||[]).length,2);
  assert.equal((html.match(/class="pt-wf"/g)||[]).length,2);assert.equal((html.match(/class="pt-bp"/g)||[]).length,['showsup','aboveboard','peoplefirst','unbought'].filter(k=>d.parties.D.dist[k]&&d.parties.R.dist[k]).length,'one standing box plot per score tab that has grades');assert.equal((html.match(/class="pt-ring"/g)||[]).length,2);
  assert.equal(d.parties.D.dist.ideology.bins.reduce((t,x)=>t+x,0),d.parties.D.scores.ideology.graded,'every graded person is in the graph');
  const trades=html.slice(html.indexOf('Show trades month by month'));assert.equal((trades.slice(0,trades.indexOf('</details>')).match(/<circle/g)||[]).length,24,'12 months for each party');
  for(const k of ['showsup','aboveboard','peoplefirst'])assert.equal(d.parties.D.dist[k].pts.length,d.parties.D.dist[k].n,'a dot for every graded member');
  const wf=html.match(/class="pt-wf">(.*?)<\/div>/s)[1];assert.equal((wf.match(/<i /g)||[]).length,d.parties.D.dist.stocks.n,'one square per member read');
});
test('the monthly trades graph has a dotted average of the completed months', ()=>{
  const d=JSON.parse(fs.readFileSync(new URL('../public/party-compare.json',import.meta.url)));
  for(const g of ['D','R']){const t=d.parties[g].dist.trades,cur=Number(d.built.slice(5,7))-1,done=t.bins.slice(0,cur);
    if(cur===0)assert.equal(t.avg,null,'in January no month is complete, so there is no average (not 0, not NaN)');
    else assert.ok(Math.abs(t.avg-done.reduce((a,b)=>a+b,0)/cur)<.06);}
  assert.equal((partiesHTML(d).match(/avg \d/g)||[]).length,Number(d.built.slice(5,7))>1?2:0);
});

test('Big Money Independence grades saved from the Mac are averaged; a null stays unknown, not zero', async()=>{
  const {pick}=await import('../scripts/bmi-scores.mjs');
  assert.deepEqual(pick([{id:'a',scores:{unbought:71.26}},{id:'s',scores:{unbought:null}},{id:'x',scores:{unbought:50}}],new Set(['a','s'])),{a:71.3,s:null});
  const r=partyCompare({...base,bmi:{scores:{a:60,s:null}}});
  assert.equal(r.parties.D.scores.unbought.avg,60);assert.equal(r.parties.D.scores.unbought.graded,1);assert.equal(r.parties.D.scores.unbought.of,2);
  assert.equal(partyCompare(base).parties.D.scores.unbought.avg,null,'with no saved grades the row stays unknown');
});

test('net worth Q-Q plot: one dot per rank, debt shown with a minus, nothing drawn without data', async()=>{
  const {netWorthQQ,money}=await import('../public/parties.js');
  const q=[-5e5,1e5,2e6],d={qq:q},r={qq:[1e5,5e5,4e6]};
  const svg=netWorthQQ(d,r);assert.equal((svg.match(/<circle/g)||[]).length,3);
  assert.equal(money(-549201),'−$549K');assert.equal(netWorthQQ({},r),'');
});

test('box plot statistics: whiskers stop at the furthest member within 1.5 box-heights, the rest are outliers', async()=>{
  const {boxStats}=await import('../public/parties.js');
  const b=boxStats([1,2,3,4,5,6,7,8,9,100]);
  assert.equal(b.med,5.5);assert.equal(b.hi,9);assert.equal(b.lo,1);assert.equal(boxStats([]),null);
});

test('each dot in a score box plot is colored by that member\'s own grade', async()=>{
  const {boxPlots}=await import('../public/parties.js');
  const svg=boxPlots({pts:[['Ann',98],['Bo',40],['Cy',75]]},{pts:[['Di',85]]});
  assert.match(svg,/fill="var\(--g-ap\)"/);assert.match(svg,/data-tip="Ann: 98, grade A\+"/);assert.match(svg,/var\(--g-f\)/);
});

test('each score box plot has a dotted line at the median of everyone graded in Congress', async()=>{
  const {boxPlots}=await import('../public/parties.js');
  const svg=boxPlots({pts:[['a',10],['b',20]]},{pts:[['c',80],['d',90]]});
  assert.match(svg,/stroke-dasharray="2 5"/);assert.match(svg,/Congress median 50/);
});

test('chamber filter: House and Senate add up to both chambers, and race stays unknown for one chamber', ()=>{
  const d=JSON.parse(fs.readFileSync(new URL('../public/party-compare.json',import.meta.url)));
  for(const g of ['D','R']){
    const H=d.byChamber.H.parties[g],S=d.byChamber.S.parties[g],B=d.parties[g];
    assert.equal(H.members+S.members,B.members);assert.equal(H.gender.women+S.gender.women,B.gender.women);assert.equal(H.trades.count+S.trades.count,B.trades.count);
    assert.equal(H.senate,0);assert.equal(S.house,0);
  }
  const house=partiesHTML(d,'H'),senate=partiesHTML(d,'S'),both=partiesHTML(d);
  assert.match(house,/data-chamber="H" aria-checked="true"/);assert.match(both,/data-chamber="both" aria-checked="true"/);
  assert.match(house,new RegExp(`${d.byChamber.H.parties.D.members} House members`));assert.match(senate,new RegExp(`${d.byChamber.S.parties.D.members} Senate members`));
  for(const g of ['D','R']){
    const w=(c)=>d.byChamber[c].race.parties[g].slices.map(x=>x.count);
    assert.deepEqual(w('H').map((v,i)=>v+w('S')[i]),d.race.parties[g].slices.map(x=>x.count),'House and Senate race counts add up to the whole Congress');
  }
  assert.match(house,/Five House members belong to two groups/);assert.match(senate,/No Senator belongs to two groups/);
  assert.equal(partiesHTML({...d,byChamber:undefined},'H').includes('data-chamber'),false,'no filter without per-chamber numbers');
});
