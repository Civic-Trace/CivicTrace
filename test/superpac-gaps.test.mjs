// The gap check (Dec. 23, 2026): filers on no tracker's list, flagged by a name that points to a tracker or by size.
import test from 'node:test';
import assert from 'node:assert/strict';
import {nameLeads,gapsFor,GAP_FLOOR} from '../scripts/superpac-gaps.mjs';
import fs from 'node:fs';

test('names that point to a tracker, on whole words, and the namesakes that sit in other names',()=>{
  assert.deepEqual(nameLeads('Republican Jewish Coalition'),['aipac']);
  assert.deepEqual(nameLeads('NextGen Climate Action Committee'),['environment']);
  assert.deepEqual(nameLeads('Pro-Israel America Inc'),['aipac']);
  assert.deepEqual(nameLeads('Palestinian Rights PAC'),['peace']);
  // not a word: COALITION holds COAL, HERITAGE holds nothing we look for, GREENWAVE isn't GREENPEACE
  assert.deepEqual(nameLeads('Brighter Future Coalition'),[]);
  assert.deepEqual(nameLeads('HERITAGE ACTION FOR AMERICA'),[]);
  assert.deepEqual(nameLeads('GREENWAVE'),[]);
  assert.deepEqual(nameLeads('Training Aids Inc'),[]);
});

const rec=(spe,name,cand,amt,so='O')=>({spe_id:spe,spe_nam:name,cand_id:cand,exp_amo:String(amt),sup_opp:so,file_num:'1',tran_id:`${spe}${cand}${amt}`,image_num:'1',exp_date:'01-JAN-18'});
test('who is reported: unknown filers by name at any size, others from the floor, never a listed super PAC or a presidential race',()=>{
  const g=gapsFor([
    rec('C90018284','Jewish Democratic Council of America','S2ND00099',866384),
    rec('C90012063','Republican Jewish Coalition','S2ND00099',866384), // on the Pro-Israel list since Dec. 23, 2026
    rec('C00999999','Peace Now Action','H8NY01234',23000,'S'),
    rec('C00111111','Some Big PAC','H8NY01234',GAP_FLOOR),
    rec('C00222222','Some Small PAC','H8NY01234',GAP_FLOOR-1),
    rec('C00799031','United Democracy Project','H8NY01234',1e6),
    rec('C00333333','Peace Presidential','P80001571',9e6)]);
  assert.deepEqual(g.map(x=>[x.id,x.flag]),[['C90018284','name'],['C00111111','big'],['C00999999','name']]);
  assert.deepEqual(g[0].leads,['aipac']);
  assert.ok(!g.some(x=>['C90012063','C00547349','C00804187','C00804732'].includes(x.id)),'the five added on Dec. 23, 2026 are listed now');
});

test('it runs on its own monthly, is reported only, and counts nothing',()=>{
  const ap=fs.readFileSync(new URL('../scripts/autopilot.mjs',import.meta.url),'utf8'),pkg=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url),'utf8'));
  assert.match(ap,/key:'superpac-gaps',when:'month'/);
  assert.equal(pkg.scripts['superpacs:gaps'],'node --import ./scripts/watch-typed-runs.mjs scripts/superpac-gaps.mjs');
  const src=fs.readFileSync(new URL('../scripts/superpac-gaps.mjs',import.meta.url),'utf8');
  assert.ok(!/superPacIds\.push|writeFileSync\([^)]*trackers\.js/.test(src),'it never edits a tracker\'s list');
});
