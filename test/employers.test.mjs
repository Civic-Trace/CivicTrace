import test from 'node:test';
import assert from 'node:assert/strict';
import {employerOf} from '../scripts/employers.mjs';
import {giftLine,addGift,newTally,summarize,fetchToFile} from '../scripts/build-employers.mjs';

test('the same company written several ways counts once; a non-answer is never an employer',()=>{
  for(const s of ['GOOGLE','Google LLC','GOOGLE INC.','Alphabet Inc'])assert.equal(employerOf(s).label,'Google',s);
  for(const s of ['Delta Air Lines','DELTA AIR LINES, INC.','Delta Airlines'])assert.equal(employerOf(s).label,'Delta Air Lines',s);
  assert.equal(employerOf('Goldman Sachs & Co.').key,employerOf('GOLDMAN SACHS').key);
  for(const s of ['RETIRED','Self-Employed','SELF EMPLOYED','NONE','N/A','Not Employed','HOMEMAKER','Information Requested','','  ','12345','ATTORNEY'])assert.equal(employerOf(s),null,s);
});

test('names that only look alike stay apart',()=>{
  assert.notEqual(employerOf('Delta Dental').key,employerOf('Delta Air Lines').key);
  assert.notEqual(employerOf('Delta').key,employerOf('Delta Air Lines').key,'"Delta" alone could be any Delta');
  assert.notEqual(employerOf('Google Fiber').key,employerOf('Google').key);
  assert.notEqual(employerOf('Morgan Stanley').key,employerOf('Morgan Stanley Smith Barney').key);
  assert.notEqual(employerOf('Johns Hopkins University').key,employerOf('Johns Hopkins Hospital').key);
});

test('a gift line: individuals only, memo lines left out, refunds taken off, other transaction types ignored',()=>{
  const ln=(tp,ent,amt,memo='',emp='GOOGLE')=>['C00718866','N','12G','P','img',tp,ent,'DOE, JANE','ATLANTA','GA','30301',emp,'ENGINEER','10092026',String(amt),'','tid','1',memo,'','sub'].join('|');
  assert.deepEqual(giftLine(ln('15','IND',250)),{cmte:'C00718866',amount:250,employer:'GOOGLE',date:'10092026'});
  assert.equal(giftLine(ln('15E','IND',100)).amount,100);
  assert.equal(giftLine(ln('22Y','IND',50)).amount,-50,'a refund is taken off');
  assert.equal(giftLine(ln('15','ORG',250)),null,'an organization is not an individual');
  assert.equal(giftLine(ln('15','IND',250,'X')),null,'a memo line is a copy of another line');
  assert.equal(giftLine(ln('24T','IND',250)),null);
  assert.equal(giftLine('short|line'),null);
});

test('a member\'s top employers: employers added up across spellings, refunds netted, no-employer apart, largest first',()=>{
  const t=newTally();
  for(const [e,a] of [['GOOGLE',1000],['Google LLC',500],['Alphabet Inc',-200],['Delta Air Lines',1200],['RETIRED',5000],['Tiny Co',50]])addGift(t,{amount:a,employer:e});
  const r=summarize(t);
  assert.deepEqual(r.top.map(x=>x.slice(0,2)),[['Google',1300],['Delta Air Lines',1200],['Tiny',50]]);
  assert.equal(r.none,5000,'retirees are counted apart, not as an employer');
  assert.equal(r.total,7550);
  assert.equal(summarize(t,2).top.length,2);
  assert.deepEqual(summarize(newTally()),{total:0,gifts:0,none:0,top:[]});
});

test('an employer that is a street address behind one or two gifts is not ranked',async()=>{
  const {identifiesDonor}=await import('../scripts/employers.mjs');
  assert.equal(identifiesDonor('5 Perry Street',1),true);
  assert.equal(identifiesDonor('1635 Chestnut St',2),true);
  assert.equal(identifiesDonor('5 Perry Street',3),false,'three gifts: not one donor');
  const {hashLabel}=await import('../scripts/employers.mjs');
  const made=new Set([hashLabel('Zelda Q Pemberton')]);
  assert.equal(identifiesDonor('Zelda Q. Pemberton',1,made),true,'a reviewed name is withheld, punctuation aside');
  assert.equal(identifiesDonor('Zelda Q Pemberton',3,made),false);
  assert.equal(identifiesDonor('Zelda Q Pemberton',1),false,'a name not on the list is shown');
  assert.ok(JSON.parse((await import('node:fs')).readFileSync(new URL('../data/employer-withheld.json',import.meta.url),'utf8')).hashes.every(x=>/^[0-9a-f]{64}$/.test(x)),'only hashes in the data file');
  for(const n of ['Google','Quinn Emanuel','Y Combinator','3M','Route 66 Diner','Hess Corp'])assert.equal(identifiesDonor(n,1),false,n);
});

// The FEC's 2.7 GB gifts file: a connection that drops partway ("terminated") carries on from the saved bytes instead of failing.
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const DATA=Buffer.from('0123456789'.repeat(100));
function fakeServer({dropAt=[],honorRange=true}={}){
  const calls=[];const drops=[...dropAt];
  const fetchFn=async(url,opt={})=>{
    const m=/bytes=(\d+)-/.exec(opt.headers?.Range||'');const start=m&&honorRange?Number(m[1]):0;calls.push(m?Number(m[1]):0);
    if(start>=DATA.length)return {ok:false,status:416,body:null};
    const drop=drops.length?drops.shift():null;
    const chunk=DATA.subarray(start,drop==null?DATA.length:drop);
    let sent=false;const body=new ReadableStream({pull(c){if(!sent){sent=true;c.enqueue(new Uint8Array(chunk));return;}return new Promise(r=>setTimeout(()=>{if(drop!=null)c.error(new TypeError('terminated'));else c.close();r();},20));}});
    return {ok:true,status:m&&honorRange?206:200,body};
  };
  return {fetchFn,calls};
}
const tmp=()=>path.join(fs.mkdtempSync(path.join(os.tmpdir(),'emp-')),'indiv26.zip');
const quiet={log(){},wait:async()=>{}};

test('a download that drops twice resumes from the bytes saved and ends with the whole file',async()=>{
  const {fetchFn,calls}=fakeServer({dropAt:[300,700]});const f=tmp();
  await fetchToFile('http://x/indiv26.zip',f,{fetchFn,...quiet});
  assert.deepEqual(fs.readFileSync(f),DATA);assert.deepEqual(calls,[0,300,700]);assert.equal(fs.existsSync(f+'.part'),false);
});
test('a server that ignores Range starts the file again rather than gluing two copies together',async()=>{
  const {fetchFn}=fakeServer({dropAt:[300],honorRange:false});const f=tmp();
  await fetchToFile('http://x/a',f,{fetchFn,...quiet});assert.deepEqual(fs.readFileSync(f),DATA);
});
test('a connection that keeps dropping without any progress still fails (no endless loop), and an HTTP 404 fails at once',async()=>{
  const dead=async()=>{throw new TypeError('terminated');};let n=0;
  await assert.rejects(fetchToFile('http://x/a',tmp(),{fetchFn:async()=>{n++;return dead();},retries:3,...quiet}),/terminated/);assert.equal(n,4);
  let m=0;await assert.rejects(fetchToFile('http://x/a',tmp(),{fetchFn:async()=>{m++;return {ok:false,status:404,body:null};},...quiet}),/HTTP 404/);assert.equal(m,1);
});
