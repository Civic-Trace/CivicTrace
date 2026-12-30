// A forwarded gift is one or the other: the PAC's passed-on gift (read from its payments) or its check, never both
// (Dec. 30, 2026 audit: J Street's 62 "EARMARKED BY ..." lines to Biss, $34,219, are 62 of its 366 Schedule B payments).
import test from 'node:test';
import assert from 'node:assert/strict';
import {committeeCheck,isEarmark} from '../scripts/build-corporate-pacs.mjs';

// itpas2 fields: 0 giver, 5 type, 13 date, 14 amount, 15 recipient committee, 16 candidate, 19 memo code, 20 memo text
const line=(giver,{type='24K',amount=1000,memo='',text='',cand='H6PA03000',cmte='C00905307'}={})=>{
  const c=Array(22).fill('');c[0]=giver;c[5]=type;c[13]='12042025';c[14]=String(amount);c[15]=cmte;c[16]=cand;c[19]=memo;c[20]=text;return c.join('|');};
const JSTREET='C00441949',AIPAC='C00797670',passedOn=new Set([JSTREET]);

test('a read group\'s "EARMARKED BY" line is its passed-on gift, not also its check',()=>{
  const e=line(JSTREET,{text:'EARMARKED BY MARTIN HELLMAN'}),own=line(JSTREET,{amount:5000});
  assert.equal(isEarmark(e),true);assert.equal(isEarmark(own),false);
  assert.equal(committeeCheck(e,null,null,passedOn),null,'counted as a passed-on gift instead');
  assert.equal(committeeCheck(own,null,null,passedOn).amount,5000,'its own check still counts');
});
test('without the group read, or for another giver, an earmark line stays in the checks (no money dropped)',()=>{
  const e=line(JSTREET,{text:'EARMARK OF SANFORD PERL. TRANSMITTED BY CHECK/EFT',amount:7000});
  assert.equal(committeeCheck(e).amount,7000,'no list');
  assert.equal(committeeCheck(e,null,null,new Set()).amount,7000,'group not read');
  assert.equal(committeeCheck(e,null,null,new Set([AIPAC])).amount,7000,'another group read');
  assert.equal(committeeCheck(line('C00123456',{text:'EARMARKED BY X'}),null,null,passedOn).amount,1000,'a giver that isn\'t one of the read groups');
});
test('the cycle\'s refund of an earmark is left out with it',()=>{
  assert.equal(committeeCheck(line(AIPAC,{amount:-6,text:'VOID: REFUNDED EARMARK OF HOWARD WELINSKY. TRANSMITTED BY CHECK/EFT'}),null,null,new Set([AIPAC])),null);
});

test('donor periods: a kept committee carries its earmark dollars by cycle as a fifth item',async()=>{
  const {topPlaces}=await import('../scripts/build-donor-periods.mjs');
  const names={C1:'J STREET PAC',C2:'SOME PAC'},keep=new Set(['C1']);
  const rows=topPlaces({C1:39219,C2:5000},names,keep,3,{C1:{2026:39219}},{C1:{2026:34219}});
  assert.deepEqual(rows[0],['C1','J STREET PAC',39219,{2026:39219},{2026:34219}]);
  assert.deepEqual(rows[1],['C2','SOME PAC',5000],'a PAC that isn\'t a group is unchanged');
  assert.deepEqual(topPlaces({C1:1},names,keep,3,{C1:{2026:1}})[0],['C1','J STREET PAC',1,{2026:1}],'no earmarks: the row is as before');
});
