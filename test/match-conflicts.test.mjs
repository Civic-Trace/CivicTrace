import test from 'node:test';
import assert from 'node:assert/strict';
import {itemSkip,clientMatch,ldaLookup,autoDecision,orgOf,nameCandidates,notAnInterest,itemAmount,buildRecord,fullCommittee} from '../scripts/match-conflicts.mjs';
import {conflictsComponent} from '../public/integrity.js';

test('organization names keep every word; lookups try the name without the city', ()=>{
  assert.equal(orgOf({source:'Emory Healthcare Atlanta, GA'}),'Emory Healthcare Atlanta, GA');
  assert.equal(orgOf({terms:'Penguin Random House LLC New York, New York · Royalty Agreement · Advance'}),'Penguin Random House LLC New York, New York');
  assert.deepEqual(nameCandidates('Emory Healthcare Atlanta, GA'),['Emory Healthcare Atlanta','Emory Healthcare']);
  assert.ok(nameCandidates("St. Martin's Publishing Group New York, NY").includes("St. Martin's Publishing Group"));
  assert.ok(nameCandidates('Chipotle Mexican Grill, Inc. Newport Beach, CA').includes('Chipotle Mexican Grill, Inc.'));
  assert.deepEqual(nameCandidates('Aspen Institute'),['Aspen Institute']);
  assert.equal(fullCommittee('SSAF13'),'SSAF');
});

test('public employers, own trusts and churches are never interested', ()=>{
  assert.ok(notAnInterest('Colorado PERA DC Plan Denver, CO',{name:'John Hickenlooper'}));
  assert.ok(notAnInterest("2001 Grandchildren's Trust FBO Omaha, NE",{name:'Pete Ricketts'}));
  assert.ok(notAnInterest('First Methodist Church',{name:'A B'}));
  assert.equal(notAnInterest('Chipotle Mexican Grill, Inc. Newport Beach, CA',{name:'John Hickenlooper'}),null);
});

test('Senate spouse income "over $1,000" has no amount', ()=>{
  assert.equal(itemAmount('income',{amounts:[1000],text:'Spouse · Salary · Emory · &gt; $1,000 · n/a'}),null);
  assert.equal(itemAmount('income',{amounts:[12000,500],text:'Board fees'}),12500);
  assert.equal(itemAmount('gifts',{value:7609.61}),7609.61);
  assert.equal(itemAmount('travel',{}),null);
});

const member={id:'x',name:'Pat Doe',report:{year:2025,url:'https://example.gov/r'},items:[
  {kind:'income',year:2025,x:{source:'Acme Corp Denver, CO',type:'Director fees',amounts:[40000],text:'Acme · $40,000'}},
  {kind:'positions',year:2025,x:{position:'Director',org:'Acme Corp Denver, CO'}},
  {kind:'travel',year:2024,x:{source:'Aspen Institute',from:'04/18/2024',to:'04/26/2024'}},
  {kind:'positions',year:2025,x:{position:'Trustee',org:'Doe Family Trust'}}]};

test('a record is built only when every organization has a decision', ()=>{
  assert.deepEqual(buildRecord(member,{'Acme Corp Denver, CO':{interested:true,why:'lobbies AGR'}},'2026-11-25',{name:'Pat Doe'}),{missing:['Aspen Institute']});
  const rec=buildRecord(member,{'Acme Corp Denver, CO':{interested:true,why:'lobbies AGR'},'Aspen Institute':{interested:false,why:'no lobbying'}},'2026-11-25',{name:'Pat Doe'});
  assert.equal(rec.income[0].amount,40000);
  assert.equal(rec.positions.filter(p=>p.interested).length,1);
  assert.equal(rec.positions[1].interested,false);
  assert.equal(rec.travel[0].dates,'04/18/2024 – 04/26/2024');
  const x=conflictsComponent({id:'x'},{people:{x:rec}});
  assert.equal(x.complete,true);
  assert.ok(x.value<100&&x.value>0);
});

test('an interested income source with no amount counts 20, like a board seat', ()=>{
  const x=conflictsComponent({id:'h'},{people:{h:{report:{year:2025},reviewed:{at:'2026-11-25'},
    income:[{source:'A',amount:null,interested:true},{source:'B',amount:null,interested:true},{source:'C',amount:null,interested:false}],positions:[],agreements:[],gifts:[],travel:[]}}});
  assert.equal(x.income.unstated,2);
  assert.equal(x.outside,40);
  assert.equal(x.value,76);
});

test('banks, trust companies and publishers are looked up, not set aside as "own trust" (Jan. 1, 2027)',()=>{
  for(const n of ['Northern Trust Company Wilmington, DE','State Street Bank & Trust','Raymond James Trust Company of New Hampshire St. Petersburg, FL','Jim Jordan and Post Hill Press, LLC Royalty agreement'])
    assert.equal(notAnInterest(n,{name:n.includes('Jordan')?'Jim Jordan':'Pat Doe'}),null,n);
  assert.ok(notAnInterest('CHAS SCHWAB & CO IRA ROLLOVER #1 SAN FRANCISCO, CA',{name:'Angus King'}));
  assert.ok(notAnInterest('TRUST UNDER CLAUSE SEVENTH OF WILL OF ROGER C KLINE NEW YORK, NY',{name:'Angus King'}));
  assert.ok(notAnInterest('Hagerty Consulting Nashville, TN',{name:'Bill Hagerty'}),'the member\'s own business');
  assert.equal(notAnInterest('BRP Group Rollover Equity granted as part of an asset purchase',{name:'Scott Franklin'}),null,'"Rollover Equity" is not an IRA');
});

test('public employers: counties, school districts, state teachers and state universities (not foundations, not private universities)',()=>{
  for(const n of ['DeKalb County, GA','California State Teachers','University of Missouri Columbia, MO','University of Maryland College Park, MD','Springfield School District'])assert.ok(notAnInterest(n,{name:'A B'}),n);
  for(const n of ['Fort Hays State University Foundation Hays, KS','Catholic University Washington, DC','University of Pennsylvania'])assert.equal(notAnInterest(n,{name:'A B'}),null,n);
});

const filing=(name,state,codes,y=2025)=>({client:{name,state},filing_year:y,lobbying_activities:codes.map(c=>({general_issue_code:c}))});
const fake=table=>async(name,y)=>(table[name.replace(/,?\s+(Inc|LLC|LLP|Corp|Corporation|Co|Ltd)\.?$/i,'')]||[]).map(f=>({...f,filing_year:y}));
test('name matching: a company-style suffix may differ, a city-cut piece of another name may not',async()=>{
  assert.equal(clientMatch('John Hancock Life Insurance Co.','JOHN HANCOCK LIFE INSURANCE COMPANY (U.S.A.)'),'loose');
  assert.equal(clientMatch('University of Missouri','THE UNIVERSITY OF MISSOURI SYSTEM'),'loose');
  assert.equal(clientMatch('New York','NEW YORK UNIVERSITY (NYU)'),null);
  assert.equal(clientMatch('Broad Street LLC','BROAD STREET MINISTRY'),null);
  assert.equal(clientMatch('Financial Services','FINANCIAL SERVICES FORUM'),null);
  assert.equal(clientMatch('Theodore Roosevelt Association','THEODORE ROOSEVELT CONSERVATION PARTNERSHIP'),null);
  const L=await ldaLookup('Catholic University Washington, DC',[2025],fake({'Catholic University':[filing('THE CATHOLIC UNIVERSITY OF AMERICA','DC',['EDU'])]}));
  assert.deepEqual(L.match,['THE CATHOLIC UNIVERSITY OF AMERICA']);assert.deepEqual(L.issues,['EDU']);
  const nyt=await ldaLookup('New York Times New York, NY',[2025],fake({'New York':[filing('NEW YORK UNIVERSITY (NYU)','NY',['EDU'])],'New York Times':[]}));
  assert.equal(nyt.match,null,'New York Times is not New York University');
});

test('same name, different state: held for a person, never "no ties"',async()=>{
  const L=await ldaLookup('Main Street Management Nashville, TN',[2025],fake({'Main Street':[filing('MAIN STREET AMERICA','IL',['BAN'])]}));
  assert.equal(L.match,null);assert.deepEqual(L.review,['MAIN STREET AMERICA (IL)']);
  assert.equal(autoDecision({lobbying:L,contracts:null},['SSBK']),null,'no decision: the member waits');
  const J=await ldaLookup('Johnson County Prosecutors Office Franklin, Indiana',[2025],fake({'Johnson County':[filing('JOHNSON COUNTY, KS','KS',['BUD'])]}));
  assert.equal(J.match,null);
  const nt=await ldaLookup('Northern Trust Company Wilmington, DE',[2025],fake({'Northern Trust Company':[filing('NORTHERN TRUST CORPORATION','IL',['BAN'])]}));
  assert.ok(nt.review,'a two-word name in another state is held');
  const big=await ldaLookup('Chipotle Mexican Grill, Inc. Newport Beach, CA',[2025],fake({'Chipotle Mexican Grill':[filing('CHIPOTLE MEXICAN GRILL, INC.','CO',['FOO'])]}));
  assert.ok(big.match,'a three-word name matches across states');
});

test('a report where every item is set aside has nothing checked, and no Conflicts of Interest number',async()=>{
  const {conflictsComponent}=await import('../public/integrity.js');
  const m={id:'x',name:'Pat Doe',report:{year:2025,url:'https://example.gov/r'},committees:['SSBK'],items:[{kind:'income',year:2025,x:{source:'State of Delaware Office of Pensions Wilmington, DE',amounts:[100],paidTo:'Self',text:''}}]};
  const rec=buildRecord(m,{},'2027-01-01',m,{});
  assert.equal(rec.nothingChecked,true);
  const c=conflictsComponent({id:'x'},{people:{x:rec}});assert.equal(c.complete,false);assert.match(c.why,/nothing was checked/);
  const empty=buildRecord({...m,items:[]},{},'2027-01-01',m,{});assert.ok(!empty.nothingChecked,'an empty report read in full is not "nothing checked"');
  assert.equal(conflictsComponent({id:'x'},{people:{x:empty}}).value,100);
});

test('a pension paid out by a bank or insurer is the plan\'s paying agent, set aside; a former employer paying directly still counts (Jan. 1, 2027)',()=>{
  const inc=(org,type)=>({kind:'income',year:2025,x:{source:org,type,amounts:[2112],text:''}});
  const P={name:'Pat Doe'};
  assert.match(itemSkip(inc('Northern Trust Company Wilmington, DE','Pension'),P),/paying agent/);
  assert.match(itemSkip(inc('John Hancock Life Insurance Co. Boston, MA','Pension'),P),/paying agent/);
  assert.equal(itemSkip(inc('Pitney Bowes Inc.','Retirement'),P),null);
  assert.equal(itemSkip(inc('Northern Trust Company Wilmington, DE','Salary'),P),null,'pay for work is not a pension');
  assert.equal(itemSkip({kind:'agreements',year:2025,x:{terms:'The Anschutz Corporation Denver, CO · Continuing participation in an employee benefit plan'}},P),null);
});

test('a half whose every item is set aside has no number, even when the other half was looked up (Jan. 1, 2027)',async()=>{
  const {conflictsComponent}=await import('../public/integrity.js');
  const m={id:'x',name:'Pat Doe',report:{year:2025,url:'https://example.gov/r'},committees:['SSBK'],items:[
    {kind:'agreements',year:2025,x:{terms:'Kentucky Employees Retirement System · State pension'}},
    {kind:'travel',year:2025,x:{source:'Aspen Institute',from:'2025-01-01',to:'2025-01-03',value:500}}]};
  const decisions={'Aspen Institute':{interested:false,why:'No lobbying filings in 2024–2025; no federal contracts in fiscal 2024–2025',auto:true}};
  const rec=buildRecord(m,decisions,'2027-01-01',m,{});
  assert.ok(!rec.nothingChecked,'the travel was looked up, so the report as a whole was checked');
  assert.equal(rec.outsideNothingChecked,true);assert.ok(!rec.giftsNothingChecked);
  const c=conflictsComponent({id:'x'},{people:{x:rec}});
  assert.equal(c.complete,true);assert.equal(c.outside,null,'no Outside Income & Conflicts number');assert.match(c.outsideWhy,/nothing was checked/);
  assert.equal(c.gifts,0);assert.equal(c.value,100,'the gifts half alone still scores');
  const both=buildRecord({...m,items:[m.items[0]]},{},'2027-01-01',m,{});
  assert.equal(both.nothingChecked,true);
  const none=conflictsComponent({id:'x'},{people:{x:{...rec,giftsNothingChecked:true}}});
  assert.equal(none.complete,false);assert.match(none.why,/nothing was checked/);
  const empty=buildRecord({...m,items:[]},{},'2027-01-01',m,{});assert.ok(!empty.outsideNothingChecked&&!empty.giftsNothingChecked,'an empty half read in full is not "nothing checked"');
});
