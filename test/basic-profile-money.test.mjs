import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {openDatabase} from '../scripts/sqlite.mjs';
import {addFinance,statement,feedSignature} from '../src/refresh.mjs';
import {bulkPacKinds,pacKindsInner} from '../public/money-map.js';

const migration=await fs.readFile(new URL('../migrations/0001_initial.sql',import.meta.url),'utf8');
function database(){const db=openDatabase(':memory:');db.exec(migration);db.exec(`INSERT INTO metadata VALUES ('initialized','test fixture'),('feeds','${feedSignature()}')`);return db;}
const job=async(db,id)=>{const r=await statement(db,'SELECT args FROM jobs WHERE id=?',id).first();return r&&JSON.parse(r.args);};

test('a basic profile gets its gifts-by-state check once its committee is found, and it follows a new committee',async()=>{
  const db=database(),p={id:'schumer',state:'NY'};
  await addFinance(db,p,'C00100001',2026);
  assert.deepEqual(await job(db,'donor-states:schumer'),{committee:'C00100001',cycle:2026,state:'NY'});
  assert.ok(await job(db,'campaign:schumer'));
  await addFinance(db,p,'C00100002',2026);
  assert.equal((await job(db,'donor-states:schumer')).committee,'C00100002');
});
test('no committee found: no gifts-by-state check (unknown, not none)',async()=>{
  const db=database();await addFinance(db,{id:'x',state:'NY'},null,2026);
  assert.equal(await job(db,'donor-states:x'),null);
});
test('a person whose committee the config names keeps the feed\'s own check, untouched',async()=>{
  const db=database();await addFinance(db,{id:'y',state:'NY',fecCmte:'C00100009'},'C00100009',2026);
  assert.equal(await job(db,'donor-states:y'),null); // the feed plans it for them
});

test('bulk kinds: sorted, leadership/party/candidate left out, nothing for no money',()=>{
  const l=bulkPacKinds({corporate:128500,labor:20000,leadership:5000,party:900,candidate:100,trade:0,lobbyist:7375});
  assert.deepEqual(l.map(x=>x.k),['corporate','labor','lobbyist']);
  assert.equal(l[0].align,'profit');assert.equal(l[1].align,'people');
  assert.equal(bulkPacKinds({}),null);assert.equal(bulkPacKinds({leadership:5}),null);assert.equal(bulkPacKinds(undefined),null);
});
const m={ins:[{k:'pac',a:162875}],pacKinds:[],pacLead:0};
test('PACs by kind for a basic profile: boxes and a dated note, not "no PAC lines read"',()=>{
  const html=pacKindsInner(m,{id:'schumer'},{bulkKinds:()=>({corporate:128500,labor:20000}),bulkThrough:'2026-11-19'});
  assert.match(html,/Corporate PACs/);assert.match(html,/\$128,500/);assert.match(html,/Nov 19, 2026/);assert.match(html,/reported giving/);
  assert.doesNotMatch(html,/No PAC lines read/);
  assert.equal((html.match(/class="pk-tile /g)||[]).length,2);
});
test('no bulk figures and no lines: still says nothing was read; a profile with lines never uses the bulk mix',()=>{
  assert.match(pacKindsInner(m,{id:'z'},{bulkKinds:()=>undefined}),/No PAC lines read/);
  const withLines={id:'q',pac:{rows:[[0,100,'tech']]}};
  assert.doesNotMatch(pacKindsInner(m,withLines,{bulkKinds:()=>({corporate:5})}),/reported giving/);
});

import {corporateLines} from '../scripts/build-corporate-pacs.mjs';
import {moneyMapBlock} from '../public/money-map.js';
test('corporate PAC lines per member: netted, largest first, no zero or negative lines, only known members',()=>{
  const names=new Map([['C1','HUMANA INC. POLITICAL ACTION COMMITTEE'],['C2','DOW INC. PAC']]),byCand=new Map([['S1','schumer']]);
  const l=corporateLines([{cand:'S1',cmte:'C2',amount:5000},{cand:'S1',cmte:'C1',amount:10000},{cand:'S1',cmte:'C1',amount:-2000},{cand:'S1',cmte:'C3',amount:3000},{cand:'S1',cmte:'C3',amount:-3000},{cand:'S9',cmte:'C1',amount:1}],names,byCand);
  assert.deepEqual(l,{schumer:[['C1','HUMANA INC. POLITICAL ACTION COMMITTEE',8000],['C2','DOW INC. PAC',5000]]});
});
const camp={receipts:1159716,unitemized:261547,itemized:418840,pac:162875,other:316453,disbursements:2629917,cash:7853430,end:'2026-09-30',start:'2025-01-01',cmte:'Friends of Schumer',cmteId:'C0'};
test('Corporate PAC donors card for a basic profile: names once saved, the old wording until then',()=>{
  const s={id:'schumer',camp},o={bulkKinds:()=>({corporate:128500}),bulkThrough:'2026-11-19',periods:null};
  const waiting=moneyMapBlock(s,{...o,bulkCorp:()=>undefined,v2:true});
  assert.match(waiting,/No PAC lines read yet/);
  const shown=moneyMapBlock(s,{...o,bulkCorp:()=>[['C1','HUMANA INC. POLITICAL ACTION COMMITTEE',10000],['C2','DOW INC. PAC',5000]],v2:true});
  assert.match(shown,/from 2 corporate PACs/);assert.match(shown,/\$15,000/);assert.match(shown,/Nov 19, 2026/);assert.doesNotMatch(shown,/No PAC lines read yet/);
});

test('kinds read from a campaign\'s own filed reports are labeled that way, not as the FEC bulk files',async()=>{
  const {campaignPeriodSources,withCampaignPeriod}=await import('../scripts/campaign-kinds.mjs');
  const file={members:{z:{start:'2025-01-01',end:'2025-12-31',kinds:{corporate:900}},b:{kinds:{labor:5}}}};
  const kinds=withCampaignPeriod({b:{labor:5,corporate:1}},file);
  assert.deepEqual(campaignPeriodSources(kinds,file),{z:{start:'2025-01-01',end:'2025-12-31'}});
  const m={ins:[{k:'pac',a:900}],pacKinds:[],pacLead:0};
  const html=pacKindsInner(m,{id:'z'},{bulkKinds:()=>kinds.z,bulkThrough:'2026-11-19',bulkFrom:()=>({start:'2025-01-01',end:'2025-12-31'})});
  assert.match(html,/own filed reports show from Jan 1, 2025 to Dec 31, 2025/);assert.doesNotMatch(html,/from the FEC's bulk files/);assert.doesNotMatch(html,/through Nov 19/);
});

import {sectorLines} from '../scripts/build-corporate-pacs.mjs';
test('named PAC lines by sector for a basic profile: netted, leadership and party apart, namesakes by committee ID, 25 largest',()=>{
  const names=new Map([['C1','HUMANA INC. POLITICAL ACTION COMMITTEE'],['C2','IBEW COPE'],['C3','FRIENDS OF X LEADERSHIP PAC'],['C4','DEMOCRATIC SENATORIAL CAMPAIGN COMMITTEE'],['C5','IBEW COPE'],['C6','X NOMINEE FUND']]);
  const tuples=new Map([['C1',['HUMANA INC. POLITICAL ACTION COMMITTEE','Q','U','C']],['C2',['IBEW COPE','Q','U','L']],['C5',['IBEW COPE','Q','U','L']]]);
  const by=new Map([['S1','slotkin']]);
  const ch=[{cand:'S1',cmte:'C1',amount:5000,kind:'corporate'},{cand:'S1',cmte:'C1',amount:-1000,kind:'corporate'},{cand:'S1',cmte:'C2',amount:2500,kind:'labor'},{cand:'S1',cmte:'C5',amount:1000,kind:'labor'},
    {cand:'S1',cmte:'C3',amount:8300,kind:'leadership'},{cand:'S1',cmte:'C4',amount:5000,kind:'party'},{cand:'S1',cmte:'C6',amount:900,kind:'unconnected'},{cand:'S9',cmte:'C1',amount:1,kind:'corporate'}];
  const out=sectorLines(ch,names,tuples,by);
  assert.deepEqual(Object.keys(out),['slotkin']);assert.equal(out.slotkin.lead,8300);
  const all=Object.values(out.slotkin.cats).flatMap(c=>c[2]);
  assert.deepEqual(all.map(x=>x[0]).sort(),['C1','C2','C5']); // two committees with one name stay two lines; party, nominee fund left out
  assert.equal(all.find(x=>x[0]==='C1')[2],4000);
  assert.equal(Object.values(out.slotkin.cats).reduce((t,c)=>t+c[0],0),7500);
});
test('PACs by kind for a basic profile with named lines: boxes, the named list and a dated note; leadership-only says so; lines never used with reviewed rows',()=>{
  const lines={lead:0,net:6000,cats:{labor:[2500,1,[['C2','IBEW COPE',2500]]],finance:[4000,1,[['C1','GOLDMAN SACHS PAC',4000]]]}};
  const html=pacKindsInner(m,{id:'slotkin',pac:{basic:true,rows:[]}},{basicLines:()=>lines,basicThrough:'2026-11-19',bulkKinds:()=>({corporate:4000}),categories:{labor:'Labor unions',finance:'Banking & finance'}});
  assert.match(html,/IBEW COPE/);assert.match(html,/Goldman Sachs PAC/);assert.match(html,/Every PAC check/);assert.doesNotMatch(html,/aren't listed here yet/);assert.match(html,/after refunds/);
  assert.equal((html.match(/class="pk-tile /g)||[]).length,2);
  const lead=pacKindsInner(m,{id:'mcconnell',pac:{basic:true,rows:[]}},{basicLines:()=>({lead:15000,cats:{}}),bulkKinds:()=>({leadership:15000})});
  assert.match(lead,/came from leadership PACs/);assert.doesNotMatch(lead,/No PAC lines read/);
  assert.doesNotMatch(pacKindsInner(m,{id:'q',pac:{rows:[[0,100,'tech']]}},{basicLines:()=>lines}),/IBEW/);
  assert.match(pacKindsInner(m,{id:'z',pac:{basic:true,rows:[]}},{basicLines:()=>lines,bulkFrom:()=>({start:'2025-01-01',end:'2025-12-31'}),bulkKinds:()=>({corporate:5})}),/before its committee became a PAC/);
});
