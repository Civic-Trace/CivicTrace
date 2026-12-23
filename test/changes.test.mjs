import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {trackedValues,diffValues,mergeLog,activeChanges,menuDot,tabChanges,digestText,chipText,DIGEST_OVER,CHANGE_DAYS} from '../public/changes.js';

const att=(missed,votes)=>({source:'x',people:{a:{years:{2025:{votes,missed}}}}});
const gid=(s,adv)=>({medians:{119:{S:{D:.1}}},people:{a:{congresses:{119:{chamber:'S',party:'D',sponsored:s,advanced:adv}}}}});

test('a count that changes the displayed figure is a change; votes ticking up alone is not', ()=>{
  const a=trackedValues(att(100,2000),null),same=trackedValues(att(100,2001),null),more=trackedValues(att(101,2001),null);
  assert.deepEqual(diffValues(a,same),[],'5.0% of 2,000 and 4.998% of 2,001 both show 100 missed and 5.0%');
  const d=diffValues(a,more);
  assert.equal(d.length,1);assert.equal(d[0].from,'100 of 2,000 (5.0%)');assert.equal(d[0].to,'101 of 2,001 (5.0%)');
});
test('a person or figure with no earlier value is new, not changed', ()=>{
  assert.deepEqual(diffValues({},trackedValues(att(1,100),null)),[]);
  assert.deepEqual(diffValues(null,trackedValues(att(1,100),null)),[]);
});
test('Lawmaking changes when the shown percentage of bills that advanced changes', ()=>{
  const d=diffValues(trackedValues(null,gid(20,4)),trackedValues(null,gid(20,5)));
  assert.equal(d.length,1);assert.equal(d[0].key,'lawmaking');assert.equal(d[0].to,'25.0% of bills advanced');
});
test('the log keeps the first "from", drops a figure that is back where it started, and forgets old entries', ()=>{
  const e1=mergeLog([],[{id:'a',key:'attendance',tab:'showsup',from:'1',to:'2'}],'2026-12-20T10:00:00Z');
  const e2=mergeLog(e1,[{id:'a',key:'attendance',tab:'showsup',from:'2',to:'3'}],'2026-12-21T10:00:00Z');
  assert.equal(e2.length,1);assert.equal(e2[0].from,'1');assert.equal(e2[0].to,'3');assert.equal(e2[0].date,'2026-12-21');
  assert.equal(mergeLog(e2,[{id:'a',key:'attendance',tab:'showsup',from:'3',to:'1'}],'2026-12-22T10:00:00Z').length,0);
  assert.equal(mergeLog(e1,[],`2027-01-${String(3+CHANGE_DAYS-14).padStart(2,'0')}T10:00:00Z`).length,0,'14 days later it is gone');
});
const many=(n,date,key='attendance')=>Array.from({length:n},(_,i)=>({id:'p'+i,key,tab:'showsup',from:'1',to:'2',date,at:date+'T10:00:00Z'}));
test('more than 25 people on one figure in one refresh makes a digest, not dots', ()=>{
  const act=activeChanges({entries:[...many(DIGEST_OVER+1,'2026-12-20'),...many(3,'2026-12-22','lawmaking')]},'2026-12-23');
  assert.equal(act.digests.length,1);assert.equal(act.digests[0].count,26);
  assert.equal(act.people.length,3,'the small batch keeps its own dots');
  assert.equal(digestText(act.digests[0]),"Data refreshed Dec. 20: 26 members' missed-vote counts changed.");
  assert.equal(activeChanges({entries:many(DIGEST_OVER,'2026-12-20')},'2026-12-23').digests.length,0,'25 is still dots');
});
test('dots clear once seen and entries expire after 14 days', ()=>{
  const file={entries:many(2,'2026-12-20')},act=activeChanges(file,'2026-12-23');
  assert.equal(menuDot(act,{}),true);
  assert.equal(menuDot(act,{'nav:people':'2026-12-20T10:00:00Z'}),false);
  assert.equal(tabChanges(act,'p0','showsup',{}).length,1);
  assert.equal(tabChanges(act,'p0','showsup',{'tab:p0:showsup':'2026-12-20T10:00:00Z'}).length,0);
  assert.equal(activeChanges(file,'2027-01-03').people.length,0);
  assert.equal(chipText(act.people[0]),'Updated Dec. 20');
});
test('the real files give a figure for most people', ()=>{
  const v=trackedValues(JSON.parse(fs.readFileSync('public/attendance.json','utf8')),JSON.parse(fs.readFileSync('public/get-it-done.json','utf8')));
  assert.ok(Object.keys(v).length>300);
  assert.match(v.cmurphy.attendance.text,/ of [\d,]+ \(\d+\.\d%\)/);
});
