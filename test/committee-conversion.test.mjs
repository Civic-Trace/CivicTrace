// scripts/committee-conversion.mjs: when a campaign committee (form F3) became a PAC (form F3X), from its reports.
import test from 'node:test';
import assert from 'node:assert/strict';
import {conversion,conversionCycle} from '../scripts/committee-conversion.mjs';

const r=(form,type,start,end,file,pac)=>({form_type:form,report_type_full:type,coverage_start_date:`${start}T00:00:00`,coverage_end_date:`${end}T00:00:00`,file_number:file,other_political_committee_contributions_period:pac});
test('the last campaign report and the first PAC report after it',()=>{
  const c=conversion([r('F3X','JULY MONTHLY','2025-06-01','2025-06-30',4,500),r('F3N','YEAR-END','2024-10-17','2024-12-31',2,1000),r('F3','OCTOBER QUARTERLY','2024-07-01','2024-09-30',1,2000),r('F3X','AUGUST MONTHLY','2025-07-01','2025-07-31',5,0)]);
  assert.equal(c.lastCampaign.end,'2024-12-31');assert.equal(c.firstPac.end,'2025-06-30');
  assert.deepEqual(c.rows.map(x=>x.file),[1,2,4,5],'in date order');
});
test('a committee that never filed a campaign report, or never a PAC report',()=>{
  assert.equal(conversion([r('F3X','Q','2026-01-01','2026-03-31',9,1)]).lastCampaign,null);
  assert.equal(conversion([r('F3X','Q','2026-01-01','2026-03-31',9,1)]).firstPac.end,'2026-03-31');
  assert.equal(conversion([r('F3','Q','2026-01-01','2026-03-31',9,1)]).firstPac,null);
});
test('the cycle a campaign committee stopped being one, from its history',()=>{
  assert.deepEqual(conversionCycle([{cycle:2026,designation:'D'},{cycle:2024,designation:'P'},{cycle:2022,designation:'P'}]),{lastCampaignCycle:2024,firstOtherCycle:2026,designation:'D'});
  assert.equal(conversionCycle([{cycle:2026,designation:'U'}]),null,'never a campaign committee');
  assert.equal(conversionCycle([{cycle:2026,designation:'P'},{cycle:2024,designation:'P'}]),null,'still one');
});
