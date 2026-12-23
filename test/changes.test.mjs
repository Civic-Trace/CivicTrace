import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {scoreFigures,moneyFigures,ratingFigures,tradeFigures,diffValues,mergeLog,activeChanges,menuDots,pageChanges,pageNotes,tabChanges,digestText,chipText,DIGEST_OVER,CHANGE_DAYS,FIGURES} from '../public/changes.js';
import {currentFigures,signature} from '../scripts/build-changes.mjs';

const x=(pct,note='1 of 100 votes missed (1.0%)')=>({ideology:{lean:-92.4},word:{pct:null},showsup:{pct,parts:[{key:'attendance',value:80,note},{key:'lawmaking',value:30.66},{key:'across',value:null}]},peoplefirst:{pct:100}});
const fig=(id,o)=>({[id]:o});

test('score figures are the numbers the profile shows, after rounding', ()=>{
  const f=scoreFigures(x(44.94));
  assert.equal(f.showsup.text,'44.9%');assert.equal(f.ideology.text,'−92');assert.equal(f.attendance.text,'1 of 100 (1.0%)');assert.equal(f.lawmaking.text,'30.7%');
  assert.equal(f.word,undefined,'no grade, no figure');assert.equal(f.across,undefined);
  assert.deepEqual(diffValues(fig('a',scoreFigures(x(44.94))),fig('a',scoreFigures(x(44.9449)))),[],'44.94 and 44.9449 both show 44.9%');
});
test('a change in the displayed number is a change', ()=>{
  const d=diffValues(fig('a',scoreFigures(x(44.94))),fig('a',scoreFigures(x(45.06))));
  assert.equal(d.length,1);assert.equal(d[0].key,'showsup');assert.equal(d[0].from,'44.9%');assert.equal(d[0].to,'45.1%');assert.equal(d[0].tab,'showsup');
  const e=diffValues(fig('a',scoreFigures(x(44.9))),fig('a',scoreFigures(x(44.9,'2 of 101 votes missed (2.0%)'))));
  assert.deepEqual(e.map(c=>[c.key,c.from,c.to]),[['attendance','1 of 100 (1.0%)','2 of 101 (2.0%)']]);
});
test('a person or figure with no earlier value is new, not changed', ()=>{
  assert.deepEqual(diffValues({},fig('a',scoreFigures(x(44)))),[]);assert.deepEqual(diffValues(null,fig('a',scoreFigures(x(44)))),[]);
  assert.deepEqual(diffValues(fig('a',{}),fig('a',scoreFigures(x(44)))),[]);
});
test('the campaign boxes read as the profile prints them', ()=>{
  assert.deepEqual(moneyFigures({receipts:14020000,cash:11520000,disbursements:8030000}),{raised:{key:'$14.02M',text:'$14.02M'},cash:{key:'$11.52M',text:'$11.52M'},spent:{key:'$8.03M',text:'$8.03M'}});
  assert.equal(moneyFigures({receipts:50000,cash:null,disbursements:1200}).spent.text,'$1,200');
  assert.deepEqual(moneyFigures({missing:true,receipts:1}),{});
  const d=diffValues(fig('a',moneyFigures({receipts:1.5e6})),fig('a',moneyFigures({receipts:1.5004e6})));assert.equal(d.length,0,'$1.50M both times');
});
test('a changed group rating names the group, and a new rating is not a change', ()=>{
  const a=ratingFigures([{group:'ntu',org:'National Taxpayers Union',score:22},{group:'lcv',org:'LCV',score:97}]),b=ratingFigures([{group:'ntu',org:'National Taxpayers Union',score:25},{group:'lcv',org:'LCV',score:97}]);
  const d=diffValues(fig('a',a),fig('a',b));assert.equal(d.length,1);assert.equal(d[0].from,'National Taxpayers Union 22');assert.equal(d[0].to,'National Taxpayers Union 25');
  assert.equal(diffValues(fig('a',a),fig('a',ratingFigures([...[{group:'ntu',org:'N',score:22},{group:'lcv',org:'LCV',score:97}],{group:'x',org:'X',score:1}]))).length,1,'a group added is seen: the page shows one more rating');
});
test('newly reported trades count the trades waiting', ()=>{
  const d=diffValues(fig('a',tradeFigures([{}])),fig('a',tradeFigures([{},{}])));assert.equal(d[0].to,'2 trades');assert.deepEqual(tradeFigures([]),{});
});
test('a tracker signature ignores dates and counters but moves with numbers', ()=>{
  assert.equal(signature({built:'a',years:{2026:{n:1}}}),signature({built:'b',years:{2026:{n:1}}}));
  assert.notEqual(signature({built:'a',years:{2026:{n:1}}}),signature({built:'a',years:{2026:{n:2}}}));
});
test('the log keeps the first "from", drops a figure that is back where it started, and forgets old entries', ()=>{
  const e1=mergeLog([],[{id:'a',key:'attendance',tab:'showsup',from:'1',to:'2'}],'2026-12-20T10:00:00Z');
  const e2=mergeLog(e1,[{id:'a',key:'attendance',tab:'showsup',from:'2',to:'3'}],'2026-12-21T10:00:00Z');
  assert.equal(e2.length,1);assert.equal(e2[0].from,'1');assert.equal(e2[0].to,'3');assert.equal(e2[0].date,'2026-12-21');
  assert.equal(mergeLog(e2,[{id:'a',key:'attendance',tab:'showsup',from:'3',to:'1'}],'2026-12-22T10:00:00Z').length,0);
  assert.equal(mergeLog(e1,[],'2027-01-03T10:00:00Z').length,0,'14 days after Dec. 20 it is gone');
});
const many=(n,date,key='attendance')=>Array.from({length:n},(_,i)=>({id:'p'+i,key,tab:FIGURES[key].tab,from:'1',to:'2',date,at:date+'T10:00:00Z'}));
test('more than 25 people on one figure in one refresh makes a digest, not dots', ()=>{
  const act=activeChanges({entries:[...many(DIGEST_OVER+1,'2026-12-20'),...many(3,'2026-12-22','lawmaking')]},'2026-12-23');
  assert.equal(act.digests.length,1);assert.equal(act.digests[0].count,26);assert.equal(act.people.length,3,'the small batch keeps its own dots');
  assert.equal(digestText(act.digests[0]),"Data refreshed Dec. 20: 26 members' missed-vote counts changed.");
  assert.equal(digestText({key:'attendance',date:'2026-12-20',count:1}),"Data refreshed Dec. 20: 1 member's missed-vote counts changed.");
  assert.equal(activeChanges({entries:many(DIGEST_OVER,'2026-12-20')},'2026-12-23').digests.length,0,'25 is still dots');
});
test('each figure puts its dot on the right menu pages', ()=>{
  const e=[...many(1,'2026-12-22','showsup'),...many(1,'2026-12-22','newtrades'),...many(1,'2026-12-22','ratings'),{id:'*',key:'trackers',from:'a',to:'tracker numbers changed',date:'2026-12-22',at:'2026-12-22T10:00:00Z'}];
  const act=activeChanges({entries:e},'2026-12-23'),d=menuDots(act,{});
  assert.deepEqual(d,{home:true,rankings:true,stocks:true,trackers:true,ratinggroups:true});
  assert.equal(menuDots(act,{'nav:stocks':'2026-12-22T10:00:00Z'}).stocks,false,'opening Stocks clears its dot');
  assert.equal(menuDots(activeChanges({entries:many(1,'2026-12-22','attendance')},'2026-12-23'),{}).rankings,false,'a part of a score is not a ranking');
  assert.equal(pageChanges(act,'trackers').length,1);
  assert.deepEqual(pageNotes(act,'trackers',{}),['Dec. 22: tracker numbers changed']);
});
test('dots clear once seen and entries expire after 14 days', ()=>{
  const file={entries:many(2,'2026-12-20')},act=activeChanges(file,'2026-12-23');
  assert.equal(menuDots(act,{}).home,true);assert.equal(menuDots(act,{'nav:home':'2026-12-20T10:00:00Z'}).home,false);
  assert.equal(tabChanges(act,'p0','showsup',{}).length,1);assert.equal(tabChanges(act,'p0','showsup',{'tab:p0:showsup':'2026-12-20T10:00:00Z'}).length,0);
  assert.equal(activeChanges(file,'2027-01-03').people.length,0);assert.equal(chipText(act.people[0]),'Updated Dec. 20');
});

// The job uses the page's own scoring, so a figure always matches the profile, excused absences included.
test('the attendance figure follows the profile: an excused absence changes it, with the same rule as the page', {timeout:120000}, ()=>{
  const base=currentFigures().cmurphy.attendance.text;
  const att=JSON.parse(fs.readFileSync('public/attendance.json','utf8')).people.cmurphy;
  const day=Object.keys(att.missed).filter(d=>d>='2025-01-01').sort()[0];
  assert.ok(day,'the real file has a missed vote to excuse');
  const excused=currentFigures(undefined,undefined,{adjust:people=>{people.find(p=>p.id==='cmurphy').absences=[{from:day,to:day,reason:'medical',src:'https://example.gov/leave'}];}}).cmurphy.attendance.text;
  assert.notEqual(excused,base);
  const m=s=>/^([\d,]+) of ([\d,]+) \(/.exec(s).slice(1).map(v=>Number(v.replace(/,/g,'')));
  const [m0,v0]=m(base),[m1,v1]=m(excused);assert.ok(m1<m0&&v1<v0,'the excused day leaves both the votes and the misses');
});
test('every sitting senator and House member gets a score figure from the real files', {timeout:120000}, ()=>{
  const f=currentFigures();assert.ok(Object.keys(f).length>500);assert.match(f.cmurphy.attendance.text,/ of [\d,]+ \(\d+\.\d%\)/);assert.ok(f['*'].trackers.key);
});
