// The weekly new-legislation scan (scripts/scan-legislation.mjs), on the week the permitting law (BAAJA) was signed.
// The bills below are real: their titles, action lines, roll calls and dates are copied from Congress.gov's record
// (read Dec. 9, 2026), written out in GovInfo's BILLSTATUS layout and read by the bill index's own reader. Only the
// post office bill and the rule for debate at the end are made up, to show Rule 1.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {billRecord,floorSteps} from '../scripts/build-bill-index.mjs';
import {refreshPresented,lawOf,clipSummary,autoApplyLaws,scanBills,namesOf,acronym,ruleOne,addToQueue,decide,applyApproved,entryOf,itemKey,rollUrl,stageOf,describe} from '../scripts/scan-legislation.mjs';
import {billFamilies} from '../public/bills.js';
import {filterBills,legislationModel} from '../public/legislation-page.js';

const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
// A BILLSTATUS file. titles: [[type, title]]; actions: [[date, text, roll?, chamber?]] (a roll adds the recorded vote).
function xml({n,type='HR',c=119,title,titles=[],actions=[],area='',summary='',laws=''}){
  const acts=actions.map(([d,t,roll,ch])=>`<item><actionDate>${d}</actionDate><text>${esc(t)}</text>${roll?`<recordedVotes><recordedVote><rollNumber>${roll}</rollNumber><chamber>${ch}</chamber><congress>${c}</congress><date>${d}T20:00:00Z</date><sessionNumber>${Number(d.slice(0,4))%2===0?2:1}</sessionNumber></recordedVote></recordedVotes>`:''}</item>`).join('');
  return `<billStatus><bill><number>${n}</number><type>${type}</type><congress>${c}</congress><introducedDate>2025-03-25</introducedDate><title>${esc(title)}</title>
    <titles>${titles.map(([t,x])=>`<item><titleType>${t}</titleType><title>${esc(x)}</title></item>`).join('')}</titles>
    ${area?`<policyArea><name>${area}</name></policyArea>`:''}${summary?`<summaries><summary><actionDate>2026-12-03</actionDate><text>${esc(summary)}</text></summary></summaries>`:''}
    <actions>${acts}</actions>${laws}</bill></billStatus>`;
}
const BAAJA='Bipartisan American Affordability and Jobs Act of 2026';
const hr2347=billRecord(xml({n:2347,title:BAAJA,area:'Environmental Protection',
  summary:'Bipartisan American Affordability and Jobs Act of 2026 This bill modifies federal permitting processes to expedite a wide range of projects. It also excludes from federal income tax certain damages from lawsuits relating to sexual acts.',
  titles:[['Display Title',BAAJA],['Official Title as Introduced','To amend the Internal Revenue Code of 1986 to exclude from gross income any damages, other than punitive damages, received on account of any sexual acts or sexual contact.'],
    ['Short Titles as Introduced','Survivor Justice Tax Prevention Act'],['Short Title(s) as Passed Senate',BAAJA],['Short Title(s) as Enacted',BAAJA]],
  actions:[['2026-12-03','Became Public Law No: 119-155.'],['2026-12-03','Became Public Law No: 119-155.'],['2026-12-03','Signed by President.'],
    ['2026-12-01','Resolving differences -- House actions: On motion that the House agree to the Senate amendment Agreed to by the Yeas and Nays: 249 - 176 (Roll no. 332). (text: CR H6379)',332,'House'],
    ['2026-12-01','Motion to reconsider laid on the table Agreed to without objection.'],
    ['2026-11-19','Passed/agreed to in Senate: Passed Senate with an amendment by Yea-Nay Vote. 62 - 33. Record Vote Number: 270.',270,'Senate'],
    ['2026-11-18','Cloture on the measure invoked in Senate by Yea-Nay Vote. 65 - 31. Record Vote Number: 268. (CR S5736)',268,'Senate'],
    ['2026-11-18','Motion to waive all applicable budgetary discipline with respect to H.R. 2347 agreed to in Senate by Yea-Nay Vote. 70 - 26. Record Vote Number: 266. (CR S5735-5736)',266,'Senate'],
    ['2026-04-27','Passed/agreed to in House: On motion to suspend the rules and pass the bill, as amended Agreed to by voice vote. (text: CR H3110)'],
    ['2025-03-25','Introduced in House']],
  laws:'<laws><item><type>Public Law</type><number>119-155</number></item></laws>'}));
// The Senate bill whose text went into H.R. 2347 (introduced, never voted on).
const s5653=billRecord(xml({n:5653,type:'S',title:BAAJA,titles:[['Short Titles as Introduced',BAAJA]],actions:[['2026-11-03','Introduced in Senate']]}));
// H.R. 185: introduced as the Responsible Legislating Act, passed the House as the Epstein Files Transparency Act II.
const EFTA2='Epstein Files Transparency Act II';
const hr185=billRecord(xml({n:185,title:EFTA2,area:'Law',titles:[['Display Title',EFTA2],['Short Titles as Introduced','Responsible Legislating Act'],['Short Title(s) as Passed House',EFTA2]],
  actions:[['2026-12-04','Presented to President.'],['2026-12-02','Passed/agreed to in Senate: Passed Senate without amendment by Unanimous Consent.'],
    ['2026-12-01','The title of the measure was amended. Agreed to without objection.'],
    ['2026-12-01','Passed/agreed to in House: On motion to suspend the rules and pass the bill, as amended Agreed to by the Yeas and Nays: (2/3 required): 419 - 4 (Roll no. 333). (text: CR H6451-6452)',333,'House'],
    ['2025-01-03','Introduced in House']]}));
const hjres210=billRecord(xml({n:210,type:'HJRES',area:'Environmental Protection',title:'Providing for congressional disapproval under chapter 8 of title 5, United States Code, of the rule submitted by the Environmental Protection Agency relating to "California State Nonroad Engine Pollution Control Standards; Ocean-Going Vessels At-Berth; Notice of Decision".',
  actions:[['2026-12-03','Passed/agreed to in Senate: Passed Senate without amendment by Yea-Nay Vote. 51 - 46. Record Vote Number: 288.',288,'Senate'],
    ['2026-09-15','Passed/agreed to in House: On passage Passed by the Yeas and Nays: 216 - 211 (Roll no. 306).',306,'House']]}));
const hr5267=billRecord(xml({n:5267,title:'American Franchise Act',area:'Labor and Employment',titles:[['Short Titles as Introduced','American Franchise Act'],['Short Title(s) as Passed House','American Franchise Act']],
  actions:[['2026-12-02','Passed/agreed to in House: On passage Passed by the Yeas and Nays: 231 - 187 (Roll no. 337).',337,'House']]}));
// made up: a post office naming that became law, and a rule for debate with a roll call
const office=billRecord(xml({n:9001,title:'To designate the facility of the United States Postal Service located at 1 Main Street in Anytown, Ohio, as the "Jane Doe Post Office".',
  actions:[['2026-12-03','Became Public Law No: 119-160.'],['2026-12-01','Passed/agreed to in House: On motion to suspend the rules and pass the bill Agreed to by voice vote.']]}));
const rule=billRecord(xml({n:9002,type:'HRES',title:'Providing for consideration of the bill (H.R. 5267) to preserve the franchise business model; and for other purposes.',
  actions:[['2026-12-02','Passed/agreed to in House: On agreeing to the resolution Agreed to by the Yeas and Nays: 215 - 205 (Roll no. 336).',336,'House']]}));
const ALL=[hr2347,s5653,hr185,hjres210,hr5267,office,rule];
const WEEK={from:'2026-11-30',to:'2026-12-06'};

test('the index keeps every name and the steps that move a bill',()=>{
  assert.deepEqual(hr2347.steps.map(s=>[s.date,s.ch,s.what,s.roll,s.law||null]),[
    ['2026-04-27','H','passed',null,null],['2026-11-19','S','passed',270,null],['2026-12-01','H','agreed',332,null],['2026-12-03',null,'law',null,'119-155']],
    'cloture and the waiver are roll calls, not steps; the law is listed once');
  assert.ok(hr2347.names.some(x=>x.type==='Short Titles as Introduced'&&x.title==='Survivor Justice Tax Prevention Act'));
  assert.deepEqual(floorSteps([{actionDate:'2020-01-01',text:'Resolving differences -- House actions: On motion that the House disagree to the Senate amendment, and request a conference Agreed to without objection.'}]),[],'asking for a conference doesn\'t clear a bill');
  assert.equal(floorSteps([{actionDate:'2020-01-01',text:'Resolving differences -- Senate actions: Senate agreed to the House amendment to the Senate amendment by Unanimous Consent.'}])[0].what,'agreed');
  assert.equal(floorSteps([{actionDate:'2020-01-01',text:'Vetoed by President.'}])[0].what,'vetoed');
  assert.equal(floorSteps([{actionDate:'2017-12-22',type:'BecameLaw',text:'Signed by President.'}])[0].what,'law','2017 laws read "Signed by President." (the Tax Cuts and Jobs Act)');
  assert.deepEqual(floorSteps([{actionDate:'2017-12-22',type:'President',text:'Signed by President.'}]),[],'only the BecameLaw action is the signing');
});

test('BAAJA is caught: renamed, the Senate bill it carries, its old name kept, and the suggested short form',()=>{
  const n=namesOf(hr2347);
  assert.equal(n.headline,BAAJA);
  assert.deepEqual(n.aka,['Survivor Justice Tax Prevention Act']);
  assert.deepEqual(n.renamed,{from:'Survivor Justice Tax Prevention Act',to:BAAJA});
  assert.equal(acronym(BAAJA),'BAAJA');assert.equal(acronym('Epstein Files Transparency Act II'),'EFTA','a numeral isn\'t a letter of it');
  // the week before it was on the tab
  const r=scanBills(ALL,{...WEEK,research:{billIndex:[],votes:[],hvotes:[]}});
  const it=r.items.find(x=>x.id==='119-hr-2347');
  assert.equal(it.kind,'new');assert.equal(it.status,'law');assert.equal(it.law,'Public Law 119-155');assert.equal(it.date,'2026-12-03');
  assert.deepEqual(it.sameAs,['119-s-5653']);assert.equal(it.acronym,'BAAJA');
  assert.deepEqual(it.rolls.map(v=>[v.ch,v.roll]),[['H',332]],'only the roll call inside the week');
  assert.equal(it.rolls[0].url,'https://clerk.house.gov/Votes/2026332');
  assert.equal(r.items[0].id,'119-hr-2347','a new law comes first');
  // the week of the Senate vote, it's caught too, already under its new name
  const before=scanBills(ALL,{from:'2026-11-16',to:'2026-11-22',research:{billIndex:[]}}).items.find(x=>x.id==='119-hr-2347');
  assert.equal(before.status,'passed');assert.deepEqual(before.rolls.map(v=>v.roll),[266,268,270]);assert.ok(before.renamed);
  assert.equal(rollUrl(before.rolls[2]),'https://www.senate.gov/legislative/LIS/roll_call_votes/vote1192/vote_119_2_00270.htm');
});

test('a second bill renamed the same way (H.R. 185, now the Epstein Files Transparency Act II) is caught',()=>{
  const it=scanBills(ALL,{...WEEK,research:{billIndex:[]}}).items.find(x=>x.id==='119-hr-185');
  assert.equal(it.title,EFTA2);assert.deepEqual(it.renamed,{from:'Responsible Legislating Act',to:EFTA2});assert.deepEqual(it.aka,['Responsible Legislating Act']);
  assert.equal(it.status,'passed');
  assert.match(stageOf(it),/^Passed the House on Dec\. 1, 2026 \(roll call 333\); passed the Senate on Dec\. 2, 2026 by voice vote or unanimous consent\.$/);
});

test('Rule 1 leaves out rules for debate and namings; Rule 4 lists a bill that passed by voice vote; the site\'s own bills get only what\'s new',()=>{
  assert.equal(ruleOne(office),'naming a post office or building');assert.equal(ruleOne(rule),'a rule for debate');
  assert.equal(ruleOne(hr5267),null);assert.equal(ruleOne(hjres210),null,'a disapproval resolution is a real vote');
  assert.equal(ruleOne({t:'hr',title:'To designate Mexican drug cartels as foreign terrorist organizations.'}),null,'designating isn\'t naming a building');
  const voiceOnly=billRecord(xml({n:9003,title:'Some Act',titles:[['Short Titles as Introduced','Some Act']],actions:[['2026-12-01','Passed/agreed to in House: On motion to suspend the rules and pass the bill Agreed to by voice vote.']]}));
  const r=scanBills([...ALL,voiceOnly],{...WEEK,research:{billIndex:[]}});
  assert.deepEqual(r.ruleOne.map(x=>[x.id,x.why]),[['119-hr-9001','naming a post office or building'],['119-hres-9002','a rule for debate']]);
  assert.deepEqual(r.voiceOnly.map(x=>x.id),['119-hr-9003']);
  assert.deepEqual(r.items.map(x=>x.id).slice(0,2),['119-hr-2347','119-hr-185'],'the law, then the renamed bill, then the rest');
  assert.equal(r.items.find(x=>x.id==='119-hr-9003').status,'passed','a voice-vote bill is an item now (Rule 4)');
  assert.deepEqual(r.items.map(x=>x.id).sort(),['119-hr-185','119-hr-2347','119-hr-5267','119-hr-9003','119-hjres-210'].sort());
  // once H.R. 2347 is on the tab with both votes on the key-vote list, nothing about it is queued; a vote not on the list is
  const research={billIndex:[{id:'119-hr-2347',title:'BAAJA',status:'law'}],votes:[{id:'119-2-270'}],hvotes:[{id:'h-119-2-332'}]};
  assert.equal(scanBills(ALL,{...WEEK,research}).items.some(x=>x.id==='119-hr-2347'),false);
  const upd=scanBills(ALL,{...WEEK,research:{...research,hvotes:[]}}).items.find(x=>x.id==='119-hr-2347');
  assert.equal(upd.kind,'update');assert.deepEqual(upd.rolls.map(v=>v.roll),[332]);assert.equal(upd.law,undefined,'the tab already says law');
  // a bill on the tab under another number but the same name is flagged, not skipped
  const maybe=scanBills(ALL,{...WEEK,research:{billIndex:[{id:'118-hr-1',title:'American Franchise Act'}]}}).items.find(x=>x.id==='119-hr-5267');
  assert.deepEqual(maybe.maybeOnSite,['118-hr-1']);
  // a House and Senate pair with the same name is a companion, not text that moved (seen in the first real run, Dec. 9)
  const s3525=billRecord(xml({n:3525,type:'S',title:'American Franchise Act',titles:[['Short Titles as Introduced','American Franchise Act']],actions:[['2025-10-01','Introduced in Senate']]}));
  const pair=scanBills([...ALL,s3525],{...WEEK,research:{billIndex:[]}}).items.find(x=>x.id==='119-hr-5267');
  assert.deepEqual(pair.companions,['119-s-3525']);assert.equal(pair.sameAs,undefined);
});

test('the queue: decided items never come back, a rejected bill comes back once as a law, approving puts it on the tab',()=>{
  const found=scanBills(ALL,{from:'2026-11-16',to:'2026-11-22',research:{billIndex:[]}}).items;
  let {queue}=addToQueue({items:[]},found,{decisions:[]});
  assert.equal(queue.items.length,1);assert.equal(queue.items[0].n,1);
  let d=decide(queue,{decisions:[]},[1],'rejected','2026-11-23');
  assert.equal(addToQueue(d.queue,found,d.reviews).added,0,'rejected while moving: not asked again while moving');
  const week=scanBills(ALL,{...WEEK,research:{billIndex:[]}}).items;
  const q2=addToQueue(d.queue,week,d.reviews);
  assert.ok(q2.queue.items.some(x=>x.id==='119-hr-2347'&&x.status==='law'),'asked again once it became law');
  const n=q2.queue.items.find(x=>x.id==='119-hr-2347').n;
  const a=decide(q2.queue,d.reviews,[n],'approved','2026-12-07');
  assert.ok(a.reviews.decisions.some(x=>x.key===itemKey(a.chosen[0])));
  const research={billIndex:[{id:'115-hr-1',title:'Tax Cuts and Jobs Act',status:'law'}],votes:[],hvotes:[]};
  const out=applyApproved(a.chosen,research,{aka:['BAAJA']});
  const e=out.research.billIndex.at(-1);
  assert.equal(e.id,'119-hr-2347');assert.equal(e.title,BAAJA);assert.deepEqual(e.aka,['Survivor Justice Tax Prevention Act','BAAJA']);
  assert.equal(e.status,'law');assert.equal(e.law,'Public Law 119-155');assert.equal(e.date,'2026-12-03');assert.equal(e.area,'Energy & environment');
  assert.equal(e.summarySrc.u,'https://www.govinfo.gov/bulkdata/BILLSTATUS/119/hr/BILLSTATUS-119hr2347.xml');
  assert.match(e.note,/introduced as the Survivor Justice Tax Prevention Act.*carries the text of S\. 5653/);
  assert.equal(research.billIndex.length,1,'the original isn\'t changed');
  // and the tab's search finds it by either name and by the short form
  const bills=legislationModel(out.research);
  for(const q of ['BAAJA','survivor justice','affordability and jobs'])assert.deepEqual(filterBills(bills,{q}).map(b=>b.id),['119-hr-2347'],q);
  assert.equal(applyApproved(a.chosen,out.research).done[0],'H.R. 2347: already on the tab, left as it is');
  // next week's scan doesn't ask about the roll call it was approved with, only a newer one
  const next=scanBills(ALL,{...WEEK,research:out.research}).items;
  assert.deepEqual(next.filter(x=>x.id==='119-hr-2347').map(x=>x.kind),['update'],'its House vote isn\'t on the key-vote list');
  assert.equal(addToQueue(a.queue,next.filter(x=>x.id==='119-hr-2347'),a.reviews).added,0,'but it was shown when it was approved');
});

test('a moving bill\'s entry reads as passed on the tab; the list is readable',()=>{
  const it=scanBills(ALL,{...WEEK,research:{billIndex:[]}}).items.find(x=>x.id==='119-hr-5267');
  const e=entryOf(it);
  assert.equal(e.status,'not');assert.equal(e.stage,'Passed the House on Dec. 2, 2026 (roll call 337).');assert.equal(e.area,'Labor & workers');
  const [fam]=billFamilies({billIndex:[e]});
  const {billStatus}=awaitStatus;assert.equal(billStatus(fam).label,'Passed the House');
  const line=describe({...scanBills(ALL,{...WEEK,research:{billIndex:[]}}).items.find(x=>x.id==='119-hr-2347'),n:1});
  assert.match(line,/^1\. H\.R\. 2347: Bipartisan American Affordability and Jobs Act of 2026\. Became Public Law 119-155 on 2026-12-03\./);
  assert.match(line,/RENAMED: introduced as "Survivor Justice Tax Prevention Act"/);assert.match(line,/same name as 119-s-5653/);
  assert.match(line,/suggested short form \(not in records; check it's used\): BAAJA/);
});
import * as awaitStatus from '../public/legislation-page.js';

test('the queue files start out valid and empty',()=>{
  for(const f of ['data/legislation-queue.json','data/legislation-reviews.json']){
    const d=JSON.parse(fs.readFileSync(new URL('../'+f,import.meta.url),'utf8'));assert.ok(typeof d.note==='string',f);}
});

test('Rules 3 and 4: a law or a bill that passed a chamber goes on the tab by itself, a bill that only failed a vote waits, and the enrolled name wins when a bill\'s text was replaced',()=>{
  const law={kind:'new',id:'119-hr-1520',num:'H.R. 1520',congress:119,title:'Spending law',status:'law',law:'Public Law 119-163',date:'2026-12-12',links:{actions:'https://x.gov/a',status:'https://x.gov/s'},rolls:[]};
  const moving={kind:'new',id:'119-hr-5',num:'H.R. 5',congress:119,title:'Failed a vote',status:'voted',steps:[],links:{actions:'https://x.gov/a',status:'https://x.gov/s'},rolls:[]};
  const listed={kind:'update',id:'119-hr-9',site:'119-hr-9',num:'H.R. 9',title:'Listed',law:'Public Law 119-170',date:'2026-12-20',rolls:[{ch:'H',roll:7,date:'2026-12-01'}],links:{}};
  const out=autoApplyLaws({items:[law,moving,listed].map((x,i)=>({...x,n:i+1}))},{decisions:[]},{billIndex:[{id:'119-hr-9',title:'Listed',status:'not',stage:'Passed the House'}]},'2026-12-24');
  assert.deepEqual(out.research.billIndex.map(b=>[b.id,b.status]),[['119-hr-9','law'],['119-hr-1520','law']]);
  assert.deepEqual(out.queue.items.map(x=>x.id),['119-hr-5','119-hr-9'],'the failed bill and the listed bill\'s new roll call still wait');
  assert.equal(out.queue.items[1].law,undefined);
  assert.deepEqual(out.reviews.decisions.map(d=>d.decision),['auto','auto']);
  const names=namesOf({title:'To prohibit discrimination in organ transplants.',t:'hr',names:[{type:'Short Title(s) as Introduced',title:'Charlotte Woodward Act'},{type:'Short Titles from ENR (Enrolled) bill text',title:'Further Continuing Appropriations Act, 2027'},{type:'Short Titles for portions of this bill from ENR (Enrolled) bill text',title:'Legislative Branch Appropriations Act, 2027'}]});
  assert.equal(names.headline,'Further Continuing Appropriations Act, 2027');
});

test('a long summary is cut at a full sentence, or else at a whole word, never mid-word',()=>{
  const sent='This bill does a thing. '.repeat(40);
  assert.ok(clipSummary(sent).endsWith('thing.')&&clipSummary(sent).length<=600);
  const longOne='word '.repeat(300),c=clipSummary(longOne);
  assert.ok(c.endsWith('word …')&&c.length<=602);
  assert.equal(clipSummary('Short.'),'Short.');
});

test('a signing recorded as "Signed by President" before its Public Law number is added reads as signed, number not recorded yet, never "Public Law undefined"',()=>{
  const steps=floorSteps([{actionDate:'2026-12-28',text:'Signed by President.',type:'BecameLaw'}]);
  assert.equal(steps[0].what,'law');assert.equal(steps[0].law,undefined);
  assert.deepEqual(lawOf(steps[0]),{lawPending:true,date:'2026-12-28'});
  assert.deepEqual(lawOf({what:'law',law:'119-163',date:'2026-12-12'}),{law:'Public Law 119-163',date:'2026-12-12'});
  const item={kind:'new',id:'119-hr-9237',num:'H.R. 9237',congress:119,title:'A veterans act',status:'law',lawPending:true,date:'2026-12-28',links:{actions:'https://x.gov/a',status:'https://x.gov/s'},rolls:[]};
  const e=entryOf(item);
  assert.equal(e.status,'law');assert.equal(e.lawPending,true);assert.equal(e.law,undefined);assert.match(e.note,/Public Law number yet/);
  const out=autoApplyLaws({items:[{...item,n:1}]},{decisions:[]},{billIndex:[]},'2026-12-30');
  assert.equal(JSON.stringify(out.research).includes('undefined'),false);
  assert.equal(out.research.billIndex[0].lawPending,true);
  // a bill already on the tab as not passed becomes "signed, number pending"
  const up={kind:'update',id:'119-hr-1',site:'119-hr-1',num:'H.R. 1',title:'T',lawPending:true,date:'2026-12-28',rolls:[],links:{}};
  const o2=autoApplyLaws({items:[{...up,n:1}]},{decisions:[]},{billIndex:[{id:'119-hr-1',title:'T',status:'not',stage:'Passed the House'}]},'2026-12-30');
  assert.deepEqual([o2.research.billIndex[0].status,o2.research.billIndex[0].lawPending,o2.research.billIndex[0].law],['law',true,undefined]);
});

test('a law GovInfo records late is still caught: signed Dec. 30, first seen by a scan whose window starts Dec. 31',()=>{
  const late={id:'119-s-1744',c:119,t:'s',n:1744,title:'PORCUPINE Act',short:['PORCUPINE Act'],names:[{type:'Short Title(s) as Enacted',title:'PORCUPINE Act'}],
    steps:[{date:'2025-12-11',ch:'S',what:'passed',roll:null,text:'Passed Senate by Unanimous Consent.'},{date:'2026-12-30',ch:null,what:'law',roll:null,text:'Signed by President.'}],votes:[]};
  const scan=(from,to)=>scanBills([late],{from,to,research:{billIndex:[],votes:[],hvotes:[]}}).items.find(x=>x.id==='119-s-1744');
  const it=scan('2026-12-31','2027-01-01');
  assert.ok(it,'found although the signing is a day before the window');assert.equal(it.status,'law');assert.equal(it.date,'2026-12-30');
  assert.equal(scan('2027-02-01','2027-02-02'),undefined,'a signing from weeks ago is not pulled back in');
  const onTab={billIndex:[{id:'119-s-1744',title:'PORCUPINE Act',status:'not'}],votes:[],hvotes:[]};
  assert.equal(scanBills([late],{from:'2026-12-31',to:'2027-01-01',research:onTab}).items[0].kind,'update','a listed bill not yet shown as law is updated');
  assert.equal(scanBills([late],{from:'2026-12-31',to:'2027-01-01',research:{billIndex:[{id:'119-s-1744',title:'PORCUPINE Act',status:'law',law:'Public Law 119-1'}],votes:[],hvotes:[]}}).items.length,0,'already law on the tab: nothing');
});

test('refreshPresented: the date a listed bill was sent to the President is kept on it, and dropped once it is law',()=>{
  const research={billIndex:[{id:'119-s-4035',status:'not'},{id:'119-s-1',status:'law',presented:'2026-12-01'},{id:'119-s-2',status:'not'}]};
  const changed=refreshPresented(research,[{id:'119-s-4035',presented:'2026-12-22'},{id:'119-s-1',presented:'2026-12-01'},{id:'119-s-2'}]);
  assert.deepEqual(changed,['119-s-4035','119-s-1']);
  assert.equal(research.billIndex[0].presented,'2026-12-22');assert.equal('presented' in research.billIndex[1],false);assert.equal('presented' in research.billIndex[2],false);
  assert.deepEqual(refreshPresented(research,[{id:'119-s-4035',presented:'2026-12-22'}]),[],'nothing to change the second time');
});
