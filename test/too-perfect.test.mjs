import test from 'node:test';
import assert from 'node:assert/strict';
import {itemBasis,conflictsBasis,analyse,render,flagged,legalBasis,entriesFor} from '../scripts/too-perfect.mjs';

const look=(v=2)=>({lobbying:{match:null,v:v===1?undefined:v},contracts:null});
const item=(source,extra={})=>({source,interested:false,why:'No lobbying filings in 2024–2025; no federal contracts in fiscal 2024–2025',...extra});

test('an item rests on what was actually looked up, not on what its reason says', ()=>{
  assert.equal(itemBasis(item('Acme Inc.'),{'Acme Inc.':look()}),'read');
  assert.equal(itemBasis(item('Acme Inc.'),{'Acme Inc.':look(1)}),'thin','a lookup under the earlier rules is stale');
  assert.equal(itemBasis(item('Acme Inc.'),{}),'nothing','a "no ties" reason with no lookup behind it was never looked up');
  assert.equal(itemBasis(item('Acme Inc.',{why:'a public employer or its pension plan'}),{}),'setaside');
  assert.equal(itemBasis(item('Acme Inc.',{interested:true,why:'Lobbied in 2024–2025'}),{}),'read');
  assert.equal(itemBasis(item('Acme Inc.'),{},{'Acme Inc.':{interested:false}}),'read','a decision by hand counts as read');
  assert.equal(itemBasis({sponsor:'Aspen Institute',interested:false,why:'x'},{'Aspen Institute':look()}),'read','travel names its organization as sponsor');
});

test('a part rests on the weakest item, but items a rule set aside do not count against looked-up ones', ()=>{
  const L={'A':look(),'B':look(1)};
  assert.equal(conflictsBasis({income:[],positions:[],agreements:[]},'outside',L).basis,'empty');
  assert.equal(conflictsBasis({income:[item('A'),item('Z')],positions:[],agreements:[]},'outside',L).basis,'nothing');
  assert.equal(conflictsBasis({income:[item('A'),item('B')],positions:[],agreements:[]},'outside',L).basis,'thin');
  assert.equal(conflictsBasis({income:[item('A'),item('Q',{why:'the member\'s own trust, account, holding or family foundation'})],positions:[],agreements:[]},'outside',L).basis,'read');
  assert.equal(conflictsBasis({agreements:[item('Q',{why:'a public employer or its pension plan'})],income:[],positions:[],travel:[item('A')]},'outside',L).basis,'setaside','only item in this part was set aside, though their travel was looked up');
  assert.equal(conflictsBasis({agreements:[item('Q',{why:'a public employer or its pension plan'})],income:[],positions:[],travel:[item('A')]},'gifts',L).basis,'read');
  assert.equal(conflictsBasis(null,'outside',L),null);
});

const e=(id,basis,perfect=true,value=perfect?0:30,kind=null)=>({score:'S',part:'P',id,name:id.toUpperCase(),value,perfect,basis,detail:'d',kind});

test('flags: nothing checked, thin, and a large share; names listed', ()=>{
  const rows=[...Array(12).fill(0).map((_,i)=>e('r'+i,'read')),e('n1','nothing'),e('s1','setaside'),e('t1','thin'),e('x','read',false),e('skip','nothing',false,null)];
  const [p]=analyse(rows);
  assert.equal(p.valued,16,'a person with no value is not counted');assert.equal(p.noValue,1);
  assert.equal(p.perfect,15);assert.deepEqual(p.basis,{read:12,empty:0,setaside:1,thin:1,nothing:1});
  assert.deepEqual(p.flags,['NOTHING CHECKED','THIN','LARGE SHARE']);
  assert.deepEqual(p.shaky.map(s=>s.id).sort(),['n1','s1','t1']);
  const text=render([p]);assert.match(text,/N1/);assert.match(text,/S1/);assert.match(text,/T1/);
});

test('a small or well-founded part is not flagged', ()=>{
  const [a]=analyse([e('a','read'),e('b','read'),e('c','read',false),e('d','read',false),e('f','read',false)]);
  assert.deepEqual(a.flags,[]);
  const [b]=analyse(Array.from({length:12},(_,i)=>e('p'+i,'empty')).concat([e('q','read',false)]));
  assert.deepEqual(b.flags,['LARGE SHARE'],'many perfect results are flagged for a look even when each rests on a read record');
  assert.equal(flagged([a,b]).length,1);
});

test('Legal Trouble: a hand review and the automatic search are counted apart; no review is nothing', ()=>{
  assert.deepEqual(legalBasis({ethicsSearched:'x'}).slice(0,1),['read']);
  assert.equal(legalBasis({ethicsSearched:'x',legalAuto:'2026-12-31'})[2],'automatic search only');
  assert.equal(legalBasis({})[0],'nothing');
});

test('entries come out per part, with a missing value left uncounted', ()=>{
  const p={id:'x',name:'Pat Doe',ethicsSearched:'y'};
  const x={aboveboard:{pct:100,used:['outside','gifts'],parts:[{key:'outside',label:'Outside Income & Conflicts',index:0},{key:'gifts',label:'Gifts & Travel',index:null},{key:'legal',label:'Legal Trouble',index:0}]}};
  const out=entriesFor(p,x,{conflicts:{people:{x:{income:[item('A')],positions:[],agreements:[],gifts:[],travel:[]}}},lookups:{A:look()},hand:{}});
  const by=Object.fromEntries(out.map(o=>[o.part,o]));
  assert.equal(by['Outside Income & Conflicts'].basis,'read');
  assert.equal(by['Gifts & Travel'].perfect,false);assert.equal(by['Gifts & Travel'].value,null);
  assert.equal(by['Legal Trouble'].basis,'read');
  assert.equal(by['Grade'].perfect,true);
});
