// A candidate with several authorized committees (Moore): the live campaign job reads the FEC's candidate totals and
// leaves out money moved between the candidate's own committees. Built on a saved response shape; not run against the live FEC.
import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCandidateCampaign,normalizeCampaign} from '../src/sources.mjs';

const r={candidate_id:'S6AL00476',cycle:2026,coverage_start_date:'2025-01-01T00:00:00',coverage_end_date:'2026-11-23T00:00:00',receipts:5090301.51+270000,
  transfers_from_other_authorized_committee:270000,transfers_to_other_authorized_committee:260000,disbursements:4000000,individual_contributions:2984177.43,
  individual_itemized_contributions:2556660.98,individual_unitemized_contributions:427516.45,other_political_committee_contributions:1185197.83,
  political_party_committee_contributions:0,candidate_contribution:0,loans_made_by_candidate:0,last_cash_on_hand_end_period:100,last_debts_owed_by_committee:0};
test('candidate totals leave out money moved between the candidate\'s own committees',()=>{
  const x=normalizeCandidateCampaign(r,'C00720375','S6AL00476',2026);
  assert.equal(x.receipts,5090301.51);assert.equal(x.disbursements,3740000);assert.equal(x.pac,1185197.83);
  assert.deepEqual(x.internalTransfers,{in:270000,out:260000});assert.equal(x.totalsFrom,'candidate');assert.equal(x.committee,'C00720375');
});
test('a response for another candidate or cycle is refused',()=>{
  assert.throws(()=>normalizeCandidateCampaign({...r,candidate_id:'S0OTHER'},'C00720375','S6AL00476',2026));
  assert.throws(()=>normalizeCandidateCampaign({...r,cycle:2024},'C00720375','S6AL00476',2026));
});
test('one committee\'s totals are unchanged by this path',()=>{
  const y=normalizeCampaign({...r,committee_id:'C00720375'},'C00720375',2026);assert.equal(y.receipts,r.receipts);
});
