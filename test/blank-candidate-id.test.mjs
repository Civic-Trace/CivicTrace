import test from 'node:test';
import assert from 'node:assert/strict';
import {fillBlankCandidates,nameKey} from '../scripts/ie-candidates.mjs';
import {refreshOutside} from '../scripts/build-outside-spending.mjs';

const row=(o)=>({ele_type:'G',sup_opp:'O',can_office:'H',can_office_state:'VA',can_office_dis:'02',exp_amo:'1000',...o});
const bulk=[
  row({cand_id:'H6VA02198',cand_name:'LURIA, ELAINE'}),
  row({cand_id:'H2VA02064',cand_name:'KIGGANS, JEN'}),
  row({cand_id:'H1XX00001',cand_name:'SMITH, JOHN'}),row({cand_id:'H1XX00002',cand_name:'SMITH, JOHN'}),
];
test('a blank ID is filled only when name, office, state and district fit exactly one candidate',()=>{
  const {rows,stats}=fillBlankCandidates([...bulk,
    row({cand_id:'',cand_name:'Luria, Elaine'}),              // same person, other capitalisation
    row({cand_id:'',cand_name:'LURIA, ELAINE G'}),            // middle initial the file never shows: unclear, left out
    row({cand_id:'',cand_name:'LURIA, ELAINE',can_office_dis:'03'}), // other district
    row({cand_id:'',cand_name:'SMITH, JOHN'}),                // two IDs under that exact name: ambiguous
    row({cand_id:'',cand_name:'Nobody, Ann'}),
  ]);
  const filled=rows.slice(4);
  assert.equal(filled[0].cand_id,'H6VA02198');assert.equal(filled[0].cand_by,'name');
  for(const r of filled.slice(1))assert.equal(r.cand_id,'');
  assert.deepEqual([stats.blank,stats.matched,stats.ambiguous,stats.unmatched],[5,1,1,3]);
});
test('rows that are not general-election support or oppose rows are not touched',()=>{
  const {rows,stats}=fillBlankCandidates([...bulk,row({cand_id:'',cand_name:'LURIA, ELAINE',ele_type:'P'}),row({cand_id:'',cand_name:'LURIA, ELAINE',sup_opp:'X'})]);
  assert.equal(stats.blank,0);assert.equal(rows.slice(4).every(r=>!r.cand_id),true);
});
test('nameKey ignores case, periods and spacing but keeps middle names and suffixes',()=>{
  assert.equal(nameKey('Luria,  Elaine'),nameKey('LURIA, ELAINE'));
  assert.notEqual(nameKey('LURIA, ELAINE G'),nameKey('LURIA, ELAINE'));
});
test('the same spend filed once with an ID and once without is counted once',()=>{
  const base={spe_id:'C1',spe_nam:'SOME PAC',ele_type:'G',sup_opp:'O',can_office:'H',can_office_state:'VA',can_office_dis:'02',exp_amo:'5000',exp_date:'05-OCT-26',dissem_dt:'07-OCT-26',receipt_dat:'08-OCT-26',pur:'MAIL',prev_file_num:''};
  const raw=[{...base,cand_id:'H6VA02198',cand_name:'LURIA, ELAINE',file_num:'1',tran_id:'A1'},
    {...base,cand_id:'',cand_name:'LURIA, ELAINE',file_num:'2',tran_id:'B1',receipt_dat:'09-OCT-26'},       // listed again, another report
    {...base,cand_id:'',cand_name:'LURIA, ELAINE',file_num:'3',tran_id:'C1',exp_amo:'7000',dissem_dt:'08-OCT-26'}];
  const research={ie:{cm:[],purp:[],cands:{},rows:{'H-VA-02':[]},raceTotal:{}},members:[],cands:[],races:[]};
  const {rows}=fillBlankCandidates(raw);
  const {research:D,stats}=refreshOutside(research,rows,{});
  assert.equal(D.ie.rows['H-VA-02'].length,2);                         // the 5,000 once, the 7,000 once
  assert.equal(stats.named.repeat,1);
  assert.equal(D.ie.rows['H-VA-02'].reduce((t,r)=>t+r[4],0),12000);
});
