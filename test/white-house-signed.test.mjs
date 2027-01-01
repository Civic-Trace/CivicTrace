// The White House's "signed into law" lists put a signed law on the Legislation tab before GovInfo records it (since Jan. 1, 2027).
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSigned,signedLinks,applySigned} from '../scripts/white-house-signed.mjs';

const page=(body,extra='')=>`<html><head><meta property="og:title" content="President Trump Signed 3 Congressional Bills Into Law" />${extra}</head><body><p>Other text S. 999, the "Not A Law"</p>${body}</body></html>`;
const LIST=`<p class="wp-block-paragraph">On Wednesday, December 30, 2026, the President signed into law:</p>
<p>H.R. 197, the &#8220;Lake Winnibigoshish Land Exchange Act of 2025,&#8221; which directs an exchange;</p>
<p>S. 4035, the “Discouraging Exploitative Assassination, Tragedy, and Harm Betting in Event Trading Systems Act”</p>
<p>H.R. 255, which names the clinic in Lubbock, Texas, as the Lieutenant General Bernie Mittemeyer VA Clinic;</p>`;

test('a briefing page is read: its date, and each bill it lists by number',()=>{
  const p=parseSigned(page(LIST));
  assert.equal(p.date,'2026-12-30');
  assert.deepEqual(p.bills.map(b=>b.id),['119-hr-197','119-s-4035','119-hr-255'],'only the list after "signed into law", not a bill mentioned earlier');
  assert.equal(p.bills[0].name,'Lake Winnibigoshish Land Exchange Act of 2025,');
  // no date in the text: the day it was published, New York time
  const q=parseSigned(page('<p>The President signed into law:</p><p>H.R. 1, the "A Act"</p>','<script>{"datePublished":"2026-12-30T22:56:31+00:00"}</script>'));
  assert.equal(q.date,'2026-12-30');
  assert.deepEqual(parseSigned('<html>nothing</html>').bills,[]);
});

test('the listing page: only the briefings that list signed bills, not vetoes or the running total',()=>{
  const l=['president-trump-signed-7-congressional-bills-into-law','congressional-bills-h-r-8481-and-h-r-9237-signed-into-law','congressional-bill-h-r-11270-signed-into-law','president-trump-signed-103-congressional-bills-into-law-and-issued-3-vetoes','presidential-message-on-christmas-6995']
    .map(s=>`<a href="https://www.whitehouse.gov/briefings-statements/2026/12/${s}/">x</a>`).join('');
  assert.equal(signedLinks(l+l).length,3);
});

const bill=(n,title,steps=[{date:'2026-12-10',ch:'S',what:'passed',roll:null,text:'Passed'}],extra={})=>({id:`119-hr-${n}`,c:119,t:'hr',n,title,short:[title],names:[{type:'Short Title(s) as Introduced',title}],steps,votes:[],latest:null,...extra});
test('a listed bill is marked signed with its source, a new one is added, a naming is left out, and a second run changes nothing',()=>{
  const research={billIndex:[{id:'119-hr-197',title:'Lake Act',status:'not',stage:'Passed the House',presented:'2026-12-22'}]};
  const signed=[{id:'119-hr-197',num:'H.R. 197',name:'Lake',date:'2026-12-30',url:'https://www.whitehouse.gov/x/'},
    {id:'119-hr-300',num:'H.R. 300',name:'New Act',date:'2026-12-30',url:'https://www.whitehouse.gov/x/'},
    {id:'119-hr-255',num:'H.R. 255',name:'clinic',date:'2026-12-30',url:'https://www.whitehouse.gov/x/'},
    {id:'119-hr-999',num:'H.R. 999',name:'Unread',date:'2026-12-30',url:'https://www.whitehouse.gov/x/'}];
  const index=[bill(197,'Lake Act'),bill(300,'New Act'),bill(255,'To name the Department of Veterans Affairs community-based outpatient clinic in Lubbock, Texas, as the "Bernie Mittemeyer VA Clinic".')];
  const out=applySigned(signed,research,index,{decisions:[]},'2027-01-01');
  const lake=out.research.billIndex.find(e=>e.id==='119-hr-197');
  assert.deepEqual([lake.status,lake.lawPending,lake.date,lake.stage,lake.presented],['law',true,'2026-12-30',undefined,undefined]);
  assert.match(lake.signedSrc.u,/whitehouse\.gov/);assert.match(lake.note,/White House/);
  const added=out.research.billIndex.find(e=>e.id==='119-hr-300');
  assert.deepEqual([added.status,added.lawPending,added.signedSrc.u],['law',true,'https://www.whitehouse.gov/x/']);
  assert.equal(out.research.billIndex.some(e=>e.id==='119-hr-255'),false,'Rule 1: a naming stays off');
  assert.equal(out.skipped.length,2);assert.match(out.skipped.join(' '),/Rule 1/);assert.match(out.skipped.join(' '),/not in the bill index/);
  assert.equal(out.reviews.decisions.length,2);
  const again=applySigned(signed,out.research,index,out.reviews,'2027-01-02');
  assert.equal(again.done.length,0);
  // once GovInfo has the Public Law number, the listed bill shows it
  const withNum=applySigned([signed[0]],{billIndex:[{id:'119-hr-197',title:'Lake Act',status:'not'}]},[bill(197,'Lake Act',[{date:'2026-12-30',ch:null,what:'law',law:'119-170',text:'Became Public Law'}])],{decisions:[]},'2027-01-01');
  assert.equal(withNum.research.billIndex[0].law,'Public Law 119-170');assert.equal(withNum.research.billIndex[0].lawPending,undefined);
});

test('a source other than the White House (a committee\'s release) is marked as reported, its signing date not confirmed',()=>{
  const out=applySigned([{id:'119-hr-7613',num:'H.R. 7613',name:'ROTOR Act',date:'2026-12-31',url:'https://www.commerce.senate.gov/x/',srcName:'the Senate Commerce Committee\'s release',approx:true}],
    {billIndex:[{id:'119-hr-7613',title:'ROTOR Act',status:'not',stage:'Passed the Senate'}]},[bill(7613,'ROTOR Act')],{decisions:[]},'2027-01-01');
  const e=out.research.billIndex[0];
  assert.match(e.note,/Reported signed in the Senate Commerce Committee's release/);assert.match(e.note,/exact signing date isn't confirmed/);
  assert.match(e.signedSrc.t,/Senate Commerce/);
});
