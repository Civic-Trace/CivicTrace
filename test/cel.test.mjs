// The Center for Effective Lawmaking rules (src/cel.mjs), on made-up numbers: no file from the Center is used here.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {celPart,celCongress,blendBillsAdvanced,productivityWith,nameParts,matchStateLegislator,CEL_MIN_BILLS} from '../src/cel.mjs';

test('the Center part is 100 × the share of the benchmark met, at most 100',()=>{
  assert.equal(celPart({les2:0.5,bench2:1,bills:30}).value,50);
  assert.equal(celPart({les2:3,bench2:1.2,bills:30}).value,100);
  assert.equal(celPart({les2:0,bench2:1,bills:30}).value,0);
  assert.equal(celPart({les2:0.9,bench2:1.2,bills:30}).ratio,0.75);
});
test('the Center part needs the same 10 sponsored bills as Bills Advanced, so a leader who files few bills is not scored 0',()=>{
  assert.equal(CEL_MIN_BILLS,10);
  const leader=celPart({les2:0.02,bench2:0.85,bills:6});
  assert.equal(leader.complete,false);assert.equal(leader.value,null);assert.match(leader.why,/fewer than 10 bills/);
  assert.equal(celPart({les2:0.02,bench2:0.85,bills:10}).complete,true);
});
test('a missing score, benchmark or row has no part (unknown is not zero)',()=>{
  assert.equal(celPart(null).complete,false);
  assert.equal(celPart({les2:null,bench2:1,bills:20}).complete,false);
  assert.equal(celPart({les2:1,bench2:0,bills:20}).complete,false);
});
test('the Congress read is the latest finished one, never an older break',()=>{
  assert.equal(celCongress({118:{a:1},116:{a:2}}).congress,118);
  assert.equal(celCongress({116:{a:2}}),null,'someone out of Congress in the 118th uses Bills Advanced alone');
  assert.equal(celCongress({119:{a:9}}),null,'the 119th is not finished and not in the Center\'s file');
  assert.equal(celCongress({116:{a:2}},{from:115}).congress,116);
});
test('Bills Advanced is half the Center part and half the Advance Rate, either alone when the other has no record',()=>{
  assert.deepEqual(blendBillsAdvanced({complete:true,value:100},{complete:true,value:40}),{value:70,basis:'both'});
  assert.deepEqual(blendBillsAdvanced({complete:false,value:null},{complete:true,value:40}),{value:40,basis:'center'});
  assert.deepEqual(blendBillsAdvanced({complete:true,value:80},{complete:false,value:null}),{value:80,basis:'advance'});
  assert.deepEqual(blendBillsAdvanced({complete:false},{complete:false}),{value:null,basis:null});
});
test('Productivity re-weights the parts that have a record, and needs Attendance',()=>{
  const parts=[{key:'attendance',value:90},{key:'lawmaking',value:100},{key:'across',value:60}];
  assert.equal(productivityWith(parts,100),0.30*90+0.45*100+0.25*60);
  assert.equal(productivityWith(parts,70),Math.round(10*(0.30*90+0.45*70+0.25*60))/10);
  assert.equal(productivityWith([{key:'attendance',value:80},{key:'lawmaking',value:null},{key:'across',value:null}],null),80);
  assert.equal(productivityWith([{key:'lawmaking',value:50}],50),null);
});
test('names read the same either way round, without suffixes',()=>{
  assert.deepEqual(nameParts('Barnes, Ramona L.'),{first:'ramona',middle:'l',last:'barnes'});
  assert.deepEqual(nameParts('Ramona L. Barnes'),{first:'ramona',middle:'l',last:'barnes'});
  assert.deepEqual(nameParts('Nicholas J. Begich III'),{first:'nicholas',middle:'j',last:'begich'});
  assert.deepEqual(nameParts('Ocasio-Cortez, Alexandria'),{first:'alexandria',middle:'',last:'ocasio-cortez'.replace('-',' ')});
});
const rows=[
  {state:'AK',chamber:'lower',sles_id:1,name:'Williams, William',party:'D',term:'2023_2024'},
  {state:'AK',chamber:'lower',sles_id:2,name:'Williams, Wendy',party:'D',term:'2023_2024'},
  {state:'AK',chamber:'upper',sles_id:3,name:'Moore, Ann M.',party:'R',term:'2023_2024'},
  {state:'AK',chamber:'upper',sles_id:3,name:'Moore, Ann M.',party:'R',term:'2021_2022'},
  {state:'AK',chamber:'lower',sles_id:4,name:'Moore, Ann Q.',party:'R',term:'2023_2024'},
  {state:'IA',chamber:'lower',sles_id:1,name:'Williams, William',party:'R',term:'2023_2024'}];
test('a state legislator matches on state, last name and first name, not the initial alone',()=>{
  const m=matchStateLegislator({name:'William Williams',state:'AK',party:'D'},rows);
  assert.equal(m.match.length,1);assert.equal(m.match[0].sles_id,1);assert.equal(m.namesakes,1,'Wendy is a namesake, not a match');
  assert.equal(matchStateLegislator({name:'W. Williams',state:'AK',party:'D'},rows).match,null,'an initial is not a first name');
});
test('the same name in another state or another party is not them',()=>{
  assert.equal(matchStateLegislator({name:'William Williams',state:'AK',party:'R'},rows).match,null);
  assert.equal(matchStateLegislator({name:'William Williams',state:'IA',party:'R'},rows).match[0].state,'IA');
  assert.equal(matchStateLegislator({name:'William Williams',state:'TX',party:'D'},rows).match,null);
});
test('a middle initial that disagrees is a different person; one terms list per person',()=>{
  const a=matchStateLegislator({name:'Ann M. Moore',state:'AK',party:'R'},rows);
  assert.equal(a.match.length,2,'both of her terms');assert.ok(a.match.every(r=>r.sles_id===3));
  const none=matchStateLegislator({name:'Ann Z. Moore',state:'AK',party:'R'},rows);
  assert.equal(none.match,null);
  const two=matchStateLegislator({name:'Ann Moore',state:'AK',party:'R'},rows);
  assert.equal(two.match,null,'no middle initial fits two different Ann Moores: not guessed');
  assert.match(two.why,/Two or more/);
});
