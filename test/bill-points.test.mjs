// Three key points per bill (scripts/bill-points.mjs and the card): each point is at most 10 words, says only what
// the bill's summary says, and shows between the summary and the Votes section; a bill with no summary shows none.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {problem,unsupportedNumber,unsupportedName,hashOf,waiting,addLines,billsWithSummary,load} from '../scripts/bill-points.mjs';
import {legislationModel,cardHTML,pointsHTML} from '../public/legislation-page.js';

const S='This bill extends the Act to 15 days and requires the Federal Communications Commission (FCC) to report on Alaska.';
test('a point is checked for count, length, numbers and names',()=>{
  assert.equal(problem(['a b','c d','e f']),null);
  assert.match(problem(['a','b']),/3/);
  assert.match(problem(['one two three four five six seven eight nine ten eleven','b','c']),/over 10/);
  assert.equal(unsupportedNumber(['Extends to 15 days'],S),null);
  assert.ok(unsupportedNumber(['Extends to 30 days'],S));
  assert.equal(unsupportedName(['Requires FCC report on Alaska'],S,'Act'),null);
  assert.ok(unsupportedName(['Requires report on Texas'],S,'Act'));
});
test('points wait for a new summary and are saved only when they pass',()=>{
  const bills=[{id:'119-hr-1',title:'A',summary:S}];
  const doc={points:{}};
  assert.equal(waiting(bills,doc).length,1);
  addLines(`119-hr-1\tExtends Act to 15 days\tRequires FCC report\tCovers Alaska`,bills,doc);
  assert.equal(waiting(bills,doc).length,0);
  assert.equal(doc.points['119-hr-1'].h,hashOf(S));
  assert.equal(waiting([{...bills[0],summary:S+' More.'}],doc).length,1);
  const bad={points:{}};addLines(`119-hr-1\tExtends to 99 days\tb\tc`,bills,bad);
  assert.equal(Object.keys(bad.points).length,0);
});
test('the card shows the points between the summary and Votes, and none for a bill without them',()=>{
  const data={billIndex:[{id:'119-hr-1',title:'A',status:'law',date:'2026-12-18',summary:S},{id:'119-hr-2',title:'B',status:'law',date:'2026-12-18'}],votes:[],hvotes:[]};
  const points={'119-hr-1':{p:['Extends Act to 15 days','Requires FCC report','Covers Alaska']}};
  const [a,b]=legislationModel(data,{scored:[],points});
  const html=cardHTML(a);
  const s=html.indexOf('lg-sum'),p=html.indexOf('lg-pts'),v=html.indexOf('lg-votes');
  assert.ok(s>-1&&p>s&&v>p);
  assert.equal((html.match(/<li>/g)||[]).length,3);
  assert.equal(pointsHTML(b),'');assert.ok(!cardHTML(b).includes('lg-pts'));
});
test('every saved point set that matches its bill\'s current summary is valid and supported by it',async()=>{
  const bills=await billsWithSummary(),doc=load();
  for(const b of bills){const e=doc.points[b.id];if(e&&e.h===hashOf(b.summary)){assert.equal(problem(e.p),null,b.id);assert.equal(unsupportedNumber(e.p,b.summary),null,b.id);assert.equal(unsupportedName(e.p,b.summary,b.title),null,b.id);}}
  assert.ok(Object.keys(doc.points).length>1000);
});
test('every saved point set, including those read from bill text, has three valid points',()=>{
  const doc=load();
  for(const [id,e] of Object.entries(doc.points))assert.equal(problem(e.p),null,id);
  assert.ok(Object.values(doc.points).some(e=>e.src==='text'));
});
test('bill text is reduced to its body and an outline of its section headings',async()=>{
  const {textParts}=await import('../scripts/bill-points.mjs');
  const t=textParts('[S. 1 IS] AN ACT To fix X. Be it enacted by the Senate and House of Representatives of the United States of America in Congress assembled, SECTION 1. SHORT TITLE. This Act may be cited as the ``Fix Act\'\'. SEC. 2. FIRST THING. The Secretary shall act. SEC. 3. SECOND THING. Not later than 1 year.');
  assert.ok(t.body.startsWith('SECTION 1.'));assert.ok(!t.body.includes('Be it enacted'));
  assert.match(t.digest,/^SECTIONS: FIRST THING; SECOND THING/);
  assert.match(textParts('RESOLUTION Whereas a. Resolved, That the Senate honors b.').digest,/^Whereas|Resolved/);
});
