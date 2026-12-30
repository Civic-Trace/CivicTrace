// Money pledges (step 7): statements tagged "pledge" are checked again against the records on file (public/pledges.js),
// shown under the reviewed verdict, and flagged only when the records directly conflict with it.
import {withRemovedResearch} from './fixtures/with-removed.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {pledgeCheck,allPledges,reportTiming,pledgeSince,conflictWith,PLEDGE_KINDS} from '../public/pledges.js';
import {promiseScore} from '../public/grades.js';
const D=withRemovedResearch(JSON.parse(await fs.readFile(new URL('../public/research.json',import.meta.url),'utf8')));

const filings=[{report:'Q1',start:'2026-01-01',end:'2026-03-31',url:'u1'},{report:'Q2',start:'2026-04-01',end:'2026-06-30',url:'u2'},{report:'Y24',start:'2024-01-01',end:'2024-12-31',url:'u0'}];
// PAC names 0-5, with FEC records for 0-3 (4 and 5 not matched).
const base={pacNames:['Acme Corp PAC','Widget Makers Association PAC','Teamsters DRIVE','Clean Air Voters','Unnamed Fund','Steel Builders PAC'],
  pacIds:['C1','C2','C3','C4',null,null],pacCommittees:{C1:['ACME CORP PAC','Q','B','C'],C2:['WIDGET MAKERS','Q','U','T'],C3:['DRIVE','Q','U','L'],C4:['CLEAN AIR','N','U',null]}};
const said=date=>({text:'pledge',date,src:{t:'s',u:'u'}});

test('a report counts after a pledge only when it starts on or after the pledge date',()=>{
  assert.equal(reportTiming(filings[1],'2026-03-26'),'after');
  assert.equal(reportTiming(filings[0],'2026-03-26'),'during','the report covering the pledge date decides nothing');
  assert.equal(reportTiming(filings[2],'2026-03-26'),'before');
  assert.equal(reportTiming(filings[0],null),'after','no start date: the whole record on file counts');
  assert.equal(pledgeSince({said:said('2026-03-26'),pledge:{kind:'corporate-pac'}}),'2026-03-26');
  assert.equal(pledgeSince({said:said('2026-03-26'),pledge:{kind:'corporate-pac',since:null}}),null);
  assert.equal(pledgeSince({said:{date:'2025–2026'},pledge:{kind:'corporate-pac'}}),null,'a date that is not a day counts the whole record');
});

test('a corporate-PAC pledge counts only PACs the FEC records as a company\'s, after the pledge',()=>{
  const s={id:'x',pac:{filings,rows:[[0,5000,'manuf',1],[0,2500,'manuf',0],[0,1000,'manuf',2],[1,4000,'manuf',1],[2,5000,'labor',1],[3,1000,'ideo',1]]}};
  const x={assessment:'consistent',said:said('2026-03-26'),pledge:{kind:'corporate-pac'}};
  const r=pledgeCheck(base,s,x);
  assert.equal(r.outcome,'not-kept');assert.equal(r.after,5000);
  assert.deepEqual(r.totals,{after:5000,during:2500,before:1000,beside:4000,unknown:0,political:0},'the trade association is listed beside it, not counted');
  assert.equal(r.counted.after[0].type,'Corporate PAC');assert.equal(r.counted.after[0].url,'u2');
  assert.equal(r.conflict,true,'a reviewed "consistent" with company PAC money after the pledge is flagged');
  // Refunded checks named in the pledge come off.
  assert.equal(pledgeCheck(base,s,{...x,pledge:{kind:'corporate-pac',refunded:[{pac:'Acme Corp PAC',amount:5000}]}}).outcome,'kept');
  // Only money in the report covering the pledge date: kept, with that report shown apart.
  const d=pledgeCheck(base,{id:'x',pac:{filings,rows:[[0,2500,'manuf',0]]}},x);
  assert.equal(d.outcome,'kept');assert.equal(d.totals.during,2500);assert.equal(d.conflict,false);
});

test('a corporate-PAC pledge waits while a PAC after it has no FEC type on file',()=>{
  const s={id:'x',pac:{filings,rows:[[5,5000,'manuf',1],[4,1000,'lead',1],[2,5000,'labor',1]]}};
  const x={assessment:'consistent',said:said('2026-03-26'),pledge:{kind:'corporate-pac'}};
  const r=pledgeCheck(base,s,x);
  assert.equal(r.outcome,'waiting');assert.equal(r.totals.unknown,5000,'leadership and labor PACs by name are never a company\'s');assert.equal(r.conflict,false);
  // Before the PAC types are saved, every business-sector or unclassified PAC after the pledge waits.
  const none={pacNames:base.pacNames};
  assert.equal(pledgeCheck(none,{id:'x',pac:{filings,rows:[[0,5000,'manuf',1]]}},x).outcome,'waiting');
  assert.equal(pledgeCheck(none,{id:'x',pac:{filings,rows:[[2,5000,'labor',1]]}},x).outcome,'kept');
  assert.equal(pledgeCheck(none,{id:'x',pac:{filings,rows:[[0,5000,'manuf',2]]}},x).outcome,'kept','money before the pledge doesn\'t count');
  assert.equal(pledgeCheck(none,{id:'x'},x).outcome,'none');
});

test('a single-issue PAC pledge counts ideological PACs and bundled gifts after it',()=>{
  const s={id:'x',pac:{filings,rows:[[3,1000,'ideo',2],[3,500,'ideo',0]]}};
  const x={assessment:'changed',said:said('2026-03-26'),pledge:{kind:'single-issue-pac'}};
  let r=pledgeCheck(base,s,x);
  assert.equal(r.outcome,'kept');assert.deepEqual([r.totals.before,r.totals.during],[1000,500]);
  const withBundled=m=>({...base,groupPos:[{key:'aipac',org:'AIPAC'}],bundled:{people:{x:{aipac:{routed:9000,src:'b',...m}}}}});
  r=pledgeCheck(withBundled({byMonth:{'2025-11':4000,'2026-03':2000,'2026-05':3000}}),s,x);
  assert.equal(r.outcome,'not-kept');assert.equal(r.after,3000);
  assert.deepEqual(r.bundled.map(b=>[b.when,b.amount]),[['after',3000],['during',2000],['before',4000]]);
  r=pledgeCheck(withBundled({}),s,x);
  assert.equal(r.outcome,'kept','bundled gifts without months saved decide nothing');assert.equal(r.bundled[0].when,'undated');
});

test('a stock-trading pledge is checked against the bans\' sponsors, cosponsors and votes',()=>{
  const data={billIndex:[{id:'119-s-9',title:'Ban',reform:['stock-trading'],versions:['117-s-3'],cosponsors:[{person:'x',bill:'119-s-9',sponsor:true,date:'2025-05-01'}]},
    {id:'119-hr-7',title:'Limit',reform:['stock-trading']},{id:'119-hr-8',title:'Revolving door',reform:['lobbying'],cosponsors:[{person:'x',bill:'119-hr-8'}]}],
    votes:[{congress:119,session:2,number:253,date:'2026-09-30',question:'Cloture',bill:{measure:'H.R. 7 (119th Congress)'},pos:{x:'Nay',y:'Yea'}}],hvotes:[]};
  const x={assessment:'unclear',said:said('2022-01-12'),pledge:{kind:'stock-trading'}};
  let r=pledgeCheck(data,{id:'x',bills:[{congress:117,num:'S. 3'}]},x);
  assert.equal(r.outcome,'mixed');assert.equal(r.forBills,1,'a bill and its earlier version are one bill');assert.equal(r.againstBills,1);
  assert.deepEqual(r.actions.map(a=>a.what),['Voted Nay (Cloture)','Sponsored','Sponsored']);
  assert.match(r.actions[0].src.u,/vote_119_2_00253\.htm$/);assert.match(r.actions[1].src.u,/119th-congress\/senate-bill\/9$/);
  assert.equal(pledgeCheck(data,{id:'y'},x).outcome,'kept');
  assert.equal(pledgeCheck(data,{id:'z'},x).outcome,'none');
  assert.equal(pledgeCheck(data,{id:'x'},{...x,pledge:{kind:'lobbying'}}).outcome,'kept','each pledge reads its own bills');
  // Voting against a ban is only flagged when the review called the pledge kept.
  assert.equal(conflictWith('consistent','against'),true);assert.equal(conflictWith('unclear','against'),false);assert.equal(conflictWith('partial','mixed'),false);
  assert.equal(conflictWith('contradiction','kept'),true);
});

test('the money pledges on file are tagged, checked, and never change the Promise score',()=>{
  const all=allPledges(D);
  assert.equal(all.length,31);
  for(const {statement:x,check:c} of all){assert.ok(PLEDGE_KINDS[x.pledge.kind]);assert.ok(c.outcomeLabel);}
  const by=Object.fromEntries(all.map(({person,statement,check})=>[`${person.id}:${statement.pledge.kind}`,check]));
  assert.deepEqual(Object.keys(by).sort(),['ager:stock-trading','andrews:corporate-pac','andrews:stock-trading','booker:corporate-pac','booker:single-issue-pac','brooks:stock-trading',
    'cognetti:corporate-pac','cognetti:stock-trading','colom:citizens-united','colom:stock-trading','conley:corporate-pac','cooke:citizens-united',
    'cooke:stock-trading','dandiya:stock-trading','elsayed:corporate-pac','hinson:stock-trading','lawrence:corporate-pac','luria:stock-trading',
    'marshall:stock-trading','mgp:stock-trading','ojeda:corporate-pac','ossoff:corporate-pac','ossoff:stock-trading','pappas:dark-money','pappas:stock-trading','ricketts:stock-trading',
    'stratton:corporate-pac','tronegarriott:citizens-united','tronegarriott:corporate-pac','tronegarriott:stock-trading','villegas:corporate-pac']);
  assert.equal(by['ossoff:stock-trading'].outcome,'mixed','sponsored bans, and voted against the Stop Insider Trading Act');
  assert.ok(by['ossoff:stock-trading'].actions.some(a=>a.measure==='S. 3494'),'his 2022 ban counts as a version of S. 1879');
  for(const k of ['mgp','hinson','pappas','ricketts'])assert.equal(by[`${k}:stock-trading`].outcome,'kept',k);
  assert.equal(by['booker:single-issue-pac'].outcome,'kept','no ideological PAC money in the reports after March 26, 2026');
  // Until the FEC PAC types are saved, the corporate-PAC checks wait rather than guess.
  if(!Array.isArray(D.pacIds))for(const k of ['ossoff','booker','stratton','conley','elsayed'])assert.equal(by[`${k}:corporate-pac`].outcome,'waiting',k);
  assert.ok(D.billIndex.find(b=>b.id==='119-hr-7008').reform.includes('stock-trading'));
  assert.ok(!D.billIndex.find(b=>b.id==='119-hr-7008').issue,'the Stop Insider Trading Act still stays out of Your match');
  // The Promise score reads only the reviewed verdicts.
  for(const {person} of all){const strip=person.statements.map(({pledge,...x})=>x);assert.deepEqual(promiseScore(person.statements),promiseScore(strip));}
});

// Rules 1 to 4 (Dec. 28, 2026).
import {looksPolitical,moneyBroken,refundedPacMoney} from '../public/pledges.js';
import {unboughtPledges} from '../public/six-scores.js';
test('Rule 2: plain candidate, party and club committees are not company PACs; other names stay unknown',()=>{
  for(const n of ['FRIENDS OF MICHELLE HARRIS','Citizens for Michelle Harris','COMMITTEE TO ELECT JEFF GOLDEN','VDC DEMOCRAT GROUP','SALUDA COUNTY DEMOCRATIC PARTY','Northern Beaufort Democratic Club','DEMOCRATS OF SUN CITY','FAYETTE COUNTY DEMOCRATIC CENTRAL COMMITTEE','JULIE MORRISON FOR STATE SENATE','RHODA PIERCE CAMPAIGN COMMITTEE'])assert.equal(looksPolitical(n),true,n);
  for(const n of ['PIERMONT UNITED','Cortlandt 2025','HEALTH CARE COUNCIL OF ILLINOIS PAC','Acme Corp PAC','CROKE FOR ILLINOIS'])assert.equal(looksPolitical(n),false,n);
  const names={...base,pacNames:[...base.pacNames,'FRIENDS OF JANE DOE'],pacIds:[...base.pacIds,null]};
  const x={assessment:'consistent',said:said('2026-03-26'),pledge:{kind:'corporate-pac'}};
  const r=pledgeCheck(names,{id:'x',pac:{filings,rows:[[6,500,'manuf',1],[2,5000,'labor',1]]}},x);
  assert.equal(r.outcome,'kept');assert.equal(r.totals.political,500);assert.equal(r.totals.unknown,0);
  assert.equal(pledgeCheck(names,{id:'x',pac:{filings,rows:[[4,500,'manuf',1]]}},x).outcome,'waiting','an unnamed fund still waits');
});
test('Rule 1: company PAC money after the pledge, not refunded, takes the +1 away',()=>{
  const st=(pledge)=>({assessment:'partial',said:said('2026-03-26'),pledge});
  const p={id:'x',pac:{filings,rows:[[0,3000,'manuf',1]]},statements:[st({kind:'corporate-pac'})]};
  assert.deepEqual([...moneyBroken(base,p)],['corporate-pac']);
  let u=unboughtPledges(p,[],{moneyBroken:moneyBroken(base,p)}).find(q=>q.kind==='corporate-pac');
  assert.equal(u.points,0);assert.equal(u.via,'broken');
  assert.equal(unboughtPledges(p,[]).find(q=>q.kind==='corporate-pac').points,1,'without the records check it still counts');
  const refunded={...p,statements:[st({kind:'corporate-pac',refunded:[{pac:'Acme Corp PAC',amount:3000}]})]};
  assert.equal(moneyBroken(base,refunded).size,0,'a refunded check does not break it');
  assert.deepEqual(refundedPacMoney(refunded),{'acme corp pac':3000});
  const before={...p,pac:{filings,rows:[[0,3000,'manuf',2]]}};
  assert.equal(moneyBroken(base,before).size,0,'money before the pledge does not break it');
});
test('Rule 4: a pledge dated only by the day a web page was seen waits when company PAC money is before that day',()=>{
  const s={id:'x',pac:{filings,rows:[[0,2000,'manuf',2]]}};
  const x={assessment:'unclear',said:said('2026-03-26'),pledge:{kind:'corporate-pac',dated:false}};
  const r=pledgeCheck(base,s,x);
  assert.equal(r.outcome,'waiting');assert.equal(r.undatedBefore,2000);
  assert.equal(pledgeCheck(base,s,{...x,pledge:{kind:'corporate-pac'}}).outcome,'kept');
});

import {classifyChecks} from '../scripts/pledge-corporate-checks.mjs';
test('the FEC script sorts corporate checks by their date and cancels a refunded one',()=>{
  const cmtes={C1:['ACME CORP PAC','Q','B','C'],C2:['TEAMSTERS','Q','B','L'],C3:['PEANUT SHELLERS','Q','B','C']};
  const receipts=[{cid:'C1',amount:5000,date:'2025-12-10'},{cid:'C2',amount:5000,date:'2026-01-02'},{cid:'C3',amount:3000,date:'2026-02-01'},{cid:'C1',amount:1000,date:'2026-05-01'},{cid:'C9',amount:100,date:'2026-05-01'}];
  const r=classifyChecks({receipts,refunds:[{cid:'C3',amount:3000,date:'2026-03-01'}],cmtes,since:'2026-01-01'});
  assert.deepEqual(r.totals,{before:5000,during:0,after:1000,refunded:3000},'the union PAC is not corporate; the refunded check is out');
  assert.deepEqual(r.unknown,['C9']);
  assert.equal(r.checks.find(c=>c.cid==='C3').refunded,true);
  assert.equal(classifyChecks({receipts,refunds:[{cid:'C3',amount:1000,date:'2026-03-01'}],cmtes,since:'2026-01-01'}).totals.refunded,0,'a smaller refund does not cancel a larger check');
});
test('the FEC script reads a negative check from a PAC as its own refund',()=>{
  const cmtes={C1:['ACME CORP PAC','Q','B','C']};
  const r=classifyChecks({receipts:[{cid:'C1',amount:2500,date:'2026-02-01'},{cid:'C1',amount:-2500,date:'2026-03-01'},{cid:'C1',amount:1000,date:'2026-04-01'}],cmtes,since:'2026-01-01'});
  assert.deepEqual(r.totals,{before:0,during:0,after:1000,refunded:2500});
});

// Corporate-PAC pledges read the FEC bulk-file results when they have the person (Dec. 28, 2026).
test('the pledge check reads the FEC file: company checks after the pledge count; refunded, recent, political and unclear ones never break it',()=>{
  const ck=(pac,amount,date,extra={})=>({pac,cid:'C'+pac.length,amount,date,refunded:false,tp:'Q',org:'C',conn:'SPONSOR',...extra});
  const file={through:'2026-09-30',people:[{id:'x',checks:[
    ck('ACME CORP PAC',2500,'2026-05-27'),                                   // counts
    ck('OLD CORP PAC',1000,'2026-01-01'),                                    // before the pledge
    ck('RETURNED CORP PAC',5000,'2026-06-01',{refunded:true}),               // the PAC reported a refund
    ck('PRINCETON COMMUNITY DEMOCRATIC ORGANIZATION - HEADQUARTERS FUND',750,'2026-06-02'), // a local party group
    ck('NEW CORP PAC',5000,'2026-09-23'),                                    // too recent: could still be returned
    ck("THE WINNER'S CIRCLE PAC",2000,'2026-06-03',{tp:'N',conn:''})         // no sponsor named
  ]}]};
  const s={id:'x'},x={assessment:'consistent',said:said('2026-03-26'),pledge:{kind:'corporate-pac'}};
  const r=pledgeCheck({pledgeFile:file},s,x);
  assert.equal(r.outcome,'not-kept');assert.equal(r.after,2500);assert.equal(r.totals.before,1000);assert.equal(r.totals.political,750);
  assert.equal(r.totals.unknown,7000);assert.equal(r.refunded.length,1);assert.equal(r.waitingWhy.length,2);
  // Without the counting check, what waits makes it wait, never broken.
  const w=pledgeCheck({pledgeFile:{...file,people:[{id:'x',checks:file.people[0].checks.slice(1)}]}},s,x);
  assert.equal(w.outcome,'waiting');assert.equal(w.after,0);
  // The entry's own recorded refund and a hand "not a company" both take a check out.
  assert.equal(pledgeCheck({pledgeFile:file},s,{...x,pledge:{kind:'corporate-pac',refunded:[{pac:'ACME CORP',amount:2500}]}}).outcome,'waiting');
  assert.equal(pledgeCheck({pledgeFile:file},s,{...x,pledge:{kind:'corporate-pac',notCompany:['C13']}}).totals.after,0);
  // A person the file doesn't have is checked the old way.
  assert.equal(pledgeCheck({pledgeFile:file},{id:'y'},x).source,undefined);
  // The score's +1 goes only on "not-kept".
  const p={id:'x',statements:[x]};
  assert.equal(unboughtPledges(p,[],{moneyBroken:moneyBroken({pledgeFile:file},p)}).find(q=>q.kind==='corporate-pac').points,0);
});

test('a donation platform\'s PAC (Democracy Engine) never counts as a company\'s',()=>{
  const file={through:'2026-09-30',people:[{id:'x',checks:[{pac:'DEMOCRACY ENGINE, INC., PAC',cid:'C00468314',amount:250,date:'2026-05-01',refunded:false,tp:'N',org:'C',conn:'DEMOCRACY ENGINE, INC.'}]}]};
  const r=pledgeCheck({pledgeFile:file},{id:'x'},{assessment:'consistent',said:said('2026-03-26'),pledge:{kind:'corporate-pac'}});
  assert.equal(r.outcome,'kept');assert.equal(r.after,0);
});

test('a corporate-PAC pledge made after the last FEC reports read waits; it is never "kept" by a file that cannot see it yet',()=>{
  const file={through:'2026-09-30',people:[{id:'x',checks:[]}]};
  const mk=d=>({assessment:'consistent',said:said(d),pledge:{kind:'corporate-pac'}});
  const late=pledgeCheck({pledgeFile:file},{id:'x'},mk('2026-11-13'));
  assert.equal(late.outcome,'waiting');assert.match(late.waitingWhy.join(' '),/after the last FEC reports read/);
  // A pledge the file does cover, with nothing after it, is still kept.
  assert.equal(pledgeCheck({pledgeFile:file},{id:'x'},mk('2026-03-26')).outcome,'kept');
  // A check after the pledge still breaks it, however late the pledge.
  const f2={through:'2026-09-30',people:[{id:'x',checks:[{pac:'ACME CORP PAC',cid:'C1',amount:500,date:'2026-08-20',refunded:false,tp:'Q',org:'C',conn:'ACME'}]}]};
  assert.equal(pledgeCheck({pledgeFile:f2},{id:'x'},mk('2026-08-15')).outcome,'not-kept');
});
