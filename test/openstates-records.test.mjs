// The Open States state-record job (since Dec. 16, 2026): who counts as the same person, what is written, and what goes to the
// queue instead. The API is faked; the namesake cases are the ones the guards exist for.
import test from 'node:test';
import assert from 'node:assert/strict';
import {middleOk,sameOpenStatesPerson,servedIn,toBill,client,readPerson,plan,people,NOT_IN_OPEN_STATES} from '../scripts/openstates-records.mjs';

const json=x=>new Response(JSON.stringify(x));
const bill=(id,sponsor,o={})=>({id:'ocd-bill/'+id,identifier:o.identifier||'HB 1',session:o.session||'2013',title:o.title||'A bill',openstates_url:'https://openstates.org/x/'+id,
  latest_action_date:o.date||'2013-04-01',sponsorships:[{person:{id:sponsor.id,name:sponsor.name},name:sponsor.name,primary:o.primary??true}],votes:o.votes||[]});
const fake=routes=>{const calls=[];const env={OPENSTATES_API_KEY:'k',fetch:async u=>{calls.push(String(u));for(const [re,body] of routes)if(re.test(decodeURIComponent(String(u))))return json(body);return new Response('no',{status:404});}};
  return {env,calls,os:client(env,{pause:0,sleep:async()=>{}})};};
const P=(name,o={})=>({id:name.split(' ').at(-1).toLowerCase(),name,stateLeg:'IA',stateLegYears:[2011,2018],...o});

test('middle names and suffixes that disagree are different people',()=>{
  assert.ok(middleOk('John A. Smith','John Smith'),'a middle initial on one side only is not a conflict');
  assert.ok(middleOk('John A. Smith','John Adam Smith'),'an initial agrees with the name it starts');
  assert.ok(!middleOk('John A. Smith','John B. Smith'));
  assert.ok(!middleOk('John Smith Jr.','John Smith Sr.'));
  assert.ok(middleOk('John Smith Jr.','John Smith'));
  assert.ok(sameOpenStatesPerson({name:'Ken Paxton'},P('Ken Paxton')));
  assert.ok(!sameOpenStatesPerson({name:'Angela Paxton'},P('Ken Paxton')),'same last name, other first name');
  assert.ok(!sameOpenStatesPerson({name:'John B. Smith'},P('John A. Smith')));
  assert.ok(sameOpenStatesPerson({name:'Mike Johnson'},P('Michael Johnson')),'a nickname is the same first name');
});

test('years served: a year of slack either side, and unknown years are not a pass',()=>{
  const b=y=>({session:String(y)});
  assert.equal(servedIn([b(2010)],[2011,2018]),true);assert.equal(servedIn([b(2019)],[2011,2018]),true);
  assert.equal(servedIn([b(2025)],[2011,2018]),false,'a namesake serving now');
  assert.equal(servedIn([b(2025)],null),null);
});

test('a bill gets the role their sponsorship names and only the votes that decide it',()=>{
  const me={id:'ocd-person/me',name:'Ann Lee'},other='ocd-person/x';
  const b=bill(1,me,{primary:false,votes:[
    {motion_text:'Third Reading',start_date:'2013-03-01',votes:[{option:'yes',voter:{id:me.id}},{option:'no',voter:{id:other}}]},
    {motion_text:'Amendment 4',start_date:'2013-03-02',votes:[{option:'yes',voter:{id:me.id}}]},
    {motion_text:'Passage',start_date:'2013-03-05',votes:[{option:'absent',voter:{id:me.id}}]}]});
  const r=toBill(b,me.id,'ia');
  assert.equal(r.role,'cosponsor');assert.deepEqual(r.votes,[{date:'2013-03-01',motion:'Third Reading',option:'yes'}]);assert.equal(r.key,'IA-HB1-2013');
  assert.equal(toBill(bill(2,{id:other,name:'Z'}),me.id,'ia'),null,'a bill that does not name them as a sponsor is left out');
});

test('one person passes: the record is written in the profile format with the source',async()=>{
  const me={id:'ocd-person/ann',name:'Ann Lee'};
  const {os}=fake([[/people\?.*name=Ann Lee/,{results:[{id:me.id,name:me.name,party:'Democratic'}]}],
    [/bills\?.*sponsor=ocd-person\/ann/,{results:[bill(1,me,{primary:false,session:'2013',votes:[{motion_text:'Passage',start_date:'2013-03-01',votes:[{option:'no',voter:{id:me.id}}]}]})],pagination:{max_page:1}}]]);
  const r=await readPerson(os,P('Ann Lee'),{today:'2026-12-16'});
  assert.equal(r.record.source,'Open States');assert.equal(r.record.openstates,me.id);assert.equal(r.record.built,'2026-12-16');
  assert.deepEqual(r.record.bills[0],{k:'IA-HB1-2013',s:'IA',i:'HB 1',y:'2013',t:'A bill',r:'cosponsor',d:'2013-04-01',u:'https://openstates.org/x/1',v:[['2013-03-01','no','Passage']]});
  assert.equal(r.record.partial,undefined);
});

test('namesakes never become the record: wrong first name, wrong middle initial, wrong era, or two that fit',async()=>{
  const sm=(id,name,y)=>({id:'ocd-person/'+id,name});
  const bills=(who,y)=>[[new RegExp(`bills\\?.*sponsor=ocd-person/${who}`),{results:[bill(who,{id:'ocd-person/'+who,name:who},{session:String(y)})],pagination:{max_page:1}}]];
  // the people search finds only someone with another first name: nothing is written, and it is not "no record"
  let f=fake([[/people\?/,{results:[sm('angela','Angela Paxton')]}],[/bills\?/,{results:[],pagination:{max_page:1}}]]);
  let r=await readPerson(f.os,P('Ken Paxton'));assert.ok(r.queue&&!r.record);assert.match(r.queue.reason,/No Open States person/);
  // the right name but bills only from this year, when they served 2011-2018: a namesake serving now
  f=fake([[/people\?/,{results:[sm('now','Ann Lee')]}],...bills('now',2025)]);
  r=await readPerson(f.os,P('Ann Lee'));assert.ok(r.queue&&!r.record);assert.match(r.queue.reason,/probably a namesake/);assert.equal(r.queue.candidates[0].years,'2025–2025');
  // a different middle initial is rejected before any bill is read
  f=fake([[/people\?/,{results:[sm('b','John B. Smith')]}],[/bills\?.*sponsor=(John|Smith)/,{results:[bill(9,{id:'ocd-person/b',name:'John B. Smith'})],pagination:{max_page:1}}]]);
  r=await readPerson(f.os,P('John A. Smith'));assert.ok(r.queue);assert.ok(!f.calls.some(u=>/bills\?.*sponsor=ocd-person/.test(decodeURIComponent(u))));
  // two people who fit the name and the years: never picked silently
  f=fake([[/people\?/,{results:[sm('a1','Ann Lee'),sm('a2','Ann Lee')]}],...bills('a1',2013),...bills('a2',2014)]);
  r=await readPerson(f.os,P('Ann Lee'));assert.ok(r.queue&&!r.record);assert.match(r.queue.reason,/Several/);assert.equal(r.queue.candidates.length,2);
  // years unknown: a unique name match still goes to the queue, since nothing can check it
  f=fake([[/people\?/,{results:[sm('u','Ann Lee')]}],...bills('u',2013)]);
  r=await readPerson(f.os,P('Ann Lee',{stateLegYears:null}));assert.ok(r.queue&&!r.record);assert.match(r.queue.reason,/No years served/);
});

test('a former legislator is found through the sponsors on their bills, and "openstates" in the config settles one',async()=>{
  const me={id:'ocd-person/kp',name:'Ken Paxton'},other={id:'ocd-person/ap',name:'Angela Paxton'};
  let f=fake([[/people\?/,{results:[]}],[/bills\?.*sponsor=Ken Paxton/,{results:[bill(1,me),bill(2,other)],pagination:{max_page:1}}],
    [/bills\?.*sponsor=ocd-person\/kp/,{results:[bill(1,me)],pagination:{max_page:1}}]]);
  let r=await readPerson(f.os,P('Ken Paxton'));assert.equal(r.record.openstates,'ocd-person/kp');assert.equal(r.record.bills.length,1);
  f=fake([[/bills\?.*sponsor=ocd-person\/chosen/,{results:[bill(3,{id:'ocd-person/chosen',name:'C'})],pagination:{max_page:1}}]]);
  r=await readPerson(f.os,P('Ken Paxton',{openstates:'ocd-person/chosen'}));assert.equal(r.record.openstates,'ocd-person/chosen');
  assert.ok(!f.calls.some(u=>/people\?/.test(u)),'no name search when the ID is set');
});

test('the request budget and the daily limit stop the run without losing what was read',async()=>{
  const env={OPENSTATES_API_KEY:'k',fetch:async()=>json({results:[]})};
  const os=client(env,{pause:0,budget:2,sleep:async()=>{}});
  await os.get('/people?x=1');await os.get('/people?x=2');
  await assert.rejects(os.get('/people?x=3'),e=>e.budget===true);
  const lim=client({OPENSTATES_API_KEY:'k',fetch:async()=>new Response('x',{status:429})},{pause:0,sleep:async()=>{}});
  await assert.rejects(lim.get('/people'),e=>e.limited===true);
});

test('who is read: no early careers, no territories, nobody the weekly export owns or read in 30 days; empty first',()=>{
  const all=[P('A One',{id:'a'}),P('B Two',{id:'b',stateLegYears:[1990,2005]}),P('C Three',{id:'c',stateLeg:'GU'}),P('D Four',{id:'d'}),P('E Five',{id:'e'}),P('F Six',{id:'f'}),P('G Seven',{id:'g',stateLegYears:null})];
  const now=Date.parse('2026-12-16');
  const built={e:'2026-12-10',f:'2026-10-01'};
  const r=plan(all,{built:id=>built[id]||null,hasExport:id=>id==='d',now,max:2});
  assert.deepEqual(r.skipped,{early:['b'],export:['d'],fresh:['e'],territory:['c']});
  assert.deepEqual(r.todo.map(p=>p.id),['a','g'],'no record first; the older f waits for the next run');assert.equal(r.waiting,1);
  assert.deepEqual(plan(all,{built:()=>null,hasExport:()=>true,only:['d'],now}).todo.map(p=>p.id),['d'],'--only names someone regardless');
  assert.ok(NOT_IN_OPEN_STATES.has('GU'));
});

test('the people to read are everyone with a state legislature on file, members-elect too',()=>{
  const r=people({people:[{id:'a',name:'A One',stateLeg:'IA'},{id:'b',name:'B Two',stateLeg:null}]},{members:[{id:'c',name:'C Three',stateLeg:'TX'},{id:'a',name:'A One',stateLeg:'IA'}]});
  assert.deepEqual(r.map(p=>p.id),['a','c']);
});
