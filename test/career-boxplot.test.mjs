// The box plot above Top Recipients (public/career-boxplot.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {bpSide,bpGroups,careerBoxPlotHTML,bpShort} from '../public/career-boxplot.js';
import {chamberCareer,periodHistory} from '../public/career.js';

const row=(name,party,total)=>({m:{name,party},total});
test('independents count with Democrats; anyone else is left out',()=>{
  assert.deepEqual(['D','I','R','X',undefined].map(bpSide),['D','D','R',null,null]);
  const g=bpGroups([row('A','D',1),row('B','I',2),row('C','R',3),row('D','X',4)]);
  assert.deepEqual(g,{D:[['A',1],['B',2]],R:[['C',3]]});
});
test('every member is one dot, colored by their ranking section, with members who took nothing in the None box',()=>{
  const rows=[row('A','D',0),row('B','D',250),row('C','D',30000),row('E','R',120000),row('F','R',700000),row('G','R',5.5e6),row('H','R',0)];
  const h=careerBoxPlotHTML(rows,{width:900,noun:'House members'});
  assert.equal((h.match(/<circle/g)||[]).length,7);
  for(const k of ['none','under','mid','six','half','club'])assert.match(h,new RegExp(`class="cb-dot cb-${k}[ "]`),k);
  assert.match(h,/1 of 3 took none/);assert.match(h,/1 of 4 took none/);
  assert.match(h,/H: took none|took none/);
});
test('the Party menu shows one row; nobody to draw gives nothing',()=>{
  const rows=[row('A','D',100),row('B','R',200),row('C','R',300)];
  assert.equal((careerBoxPlotHTML(rows,{side:'R'}).match(/<rect class="cb-box/g)||[]).length,1);
  assert.equal((careerBoxPlotHTML(rows,{}).match(/<rect class="cb-box/g)||[]).length,2);
  assert.equal(careerBoxPlotHTML([],{}),'');assert.equal(careerBoxPlotHTML(rows,{side:'I'}),'');
});
test('the phone layout stays inside its width',()=>{
  const h=careerBoxPlotHTML([row('A','D',100),row('B','R',5e6)],{width:330});
  assert.match(h,/viewBox="0 0 330 /);
  for(const x of h.matchAll(/cx="([\d.]+)"/g))assert.ok(Number(x[1])>=0&&Number(x[1])<=330);
});
test('real data: Pro-Israel Lobby, House, career',()=>{
  const h=JSON.parse(fs.readFileSync(new URL('../public/tracker-history.json',import.meta.url)));
  const hs=JSON.parse(fs.readFileSync(new URL('../public/house.json',import.meta.url))).members.filter(x=>!x.delegate);
  const T=chamberCareer(periodHistory(h,'career'),'aipac',hs),g=bpGroups(T.rows);
  assert.equal(g.D.length+g.R.length,T.rows.length);
  const html=careerBoxPlotHTML(T.rows,{width:900,noun:'House members'});
  assert.match(html,/Democrats/);assert.equal((html.match(/<circle/g)||[]).length,T.rows.length);
});
test('amounts read like the ranking',()=>{assert.deepEqual([5.55e6,54377,250].map(bpShort),['$5.55M','$54K','$250']);});
