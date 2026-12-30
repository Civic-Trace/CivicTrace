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
