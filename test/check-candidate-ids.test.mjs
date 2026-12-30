// A giver sometimes codes a check with a candidate ID that isn't the member's (Dec. 30, 2026 audit): the check still went to
// the member's own committee, so it counts for them. Real lines from the FEC's 2026 file (itpas2).
import test from 'node:test';
import assert from 'node:assert/strict';
import {committeeCheck,careerIds} from '../scripts/build-corporate-pacs.mjs';

// itpas2.txt: cmte|amndt|rpt|pgi|image|type|entity|name|city|state|zip|employer|occupation|date|amount|other id|cand id|tran id|file|memo|memo text|sub id
const line=(to,cand,amt=5000,giver='C00215285')=>[giver,'N','M10','P2026','1','24K','CCM','FRIENDS OF MARK WARNER','WILLIAMSBURG','VA','23185','','','09102025',amt,to,cand,'SB23.1','1','','','9'].join('|');
const cmteCand=new Map([['C00438713','S6VA00093'],['C00832436','S6NE00129']]);

test("Warner's committee is paid under his 2008 presidential ID: counted for him once the caller names the IDs it counts",()=>{
  const byCand=new Map([['S6VA00093','warner']]);
  assert.equal(committeeCheck(line('C00438713','P80003023'),cmteCand).cand,'P80003023','without a list of IDs it is left as filed');
  const x=committeeCheck(line('C00438713','P80003023'),cmteCand,byCand);
  assert.equal(x.cand,'S6VA00093');assert.equal(byCand.get(x.cand),'warner');assert.equal(x.amount,5000);
});
test("Ricketts's committee is paid under an ID in no candidate file: counted for him",()=>{
  const byCand=new Map([['S6NE00129','ricketts']]);
  assert.equal(committeeCheck(line('C00832436','S4NE00173'),cmteCand,byCand).cand,'S6NE00129');
});
test("a check coded to an ID the caller counts stays with that ID; one paid to a committee that isn't a member's stays unknown",()=>{
  const byCand=new Map([['S6VA00093','warner'],['H6MN02131','craig']]);
  assert.equal(committeeCheck(line('C00438713','H6MN02131'),cmteCand,byCand).cand,'H6MN02131','a known ID is never moved');
  assert.equal(committeeCheck(line('C00999999','S9XX00001'),cmteCand,byCand).cand,'S9XX00001','not a counted candidate: left as filed, and the caller drops it');
  assert.equal(committeeCheck(line('C00438713','P80003023'),cmteCand,new Map([['H6MN02131','craig']])).cand,'P80003023','the committee names a candidate the caller does not count');
});
test("Craig's Senate campaign ID comes from congress-legislators when the candidate files spell her first name differently",()=>{
  const byCand=new Map([['H6MN02131','craig']]);
  const {both,linked}=careerIds(byCand,{},{craig:['H6MN02131','S6MN00499']});
  assert.equal(both.get('S6MN00499'),'craig');assert.deepEqual(linked,{craig:['S6MN00499']});
});
