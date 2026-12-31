import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tipStop} from '../public/charts.js';
import {chartSvg} from '../public/money-charts.js';

// A tiny stand-in for a DOM element: just the calls tipStop makes.
const el=(tagName,attrs={})=>{const a={...attrs};return {tagName,dataset:{tip:'PACs: $1.2M'},setAttribute:(k,v)=>{a[k]=v;},getAttribute:k=>a[k]??null,a};};

test('a hover-card stop that is an SVG shape or plain element gets a role, so its aria-label is allowed',()=>{
  for(const tag of ['rect','circle','span','div','g']){const e=el(tag);tipStop(e);
    assert.equal(e.a.tabindex,'0');assert.equal(e.a['aria-label'],'PACs: $1.2M');assert.equal(e.a.role,'group',tag);}
});
test('a link, a button or something with its own role keeps it',()=>{
  for(const tag of ['A','BUTTON','SUMMARY']){const e=el(tag);tipStop(e);assert.equal(e.a.role,undefined,tag);}
  const e=el('rect',{role:'button'});tipStop(e);assert.equal(e.a.role,'button');
});
test('both hover binders (charts.js and app.js) call tipStop; only tipStop sets the aria-label from data-tip',()=>{
  const read=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8'),count=(t,x)=>t.split(x).length-1;
  const charts=read('../public/charts.js'),app=read('../public/app.js'),set="el.setAttribute('aria-label',el.dataset.tip)";
  assert.equal(count(charts,set),1);assert.equal(count(app,set),0);
  assert.equal(count(charts,'tipStop(el);'),1);assert.equal(count(app,'tipStop(el);'),1);
});
test('the Lobby Money charts are a group, not an image, because their dots are links you can tab to',()=>{
  const svg=chartSvg({S:600,st:{m:5000,max:100000,n:40},points:[{id:'a',name:'A One',party:'D',money:5000,score:60},{id:'b',name:'B Two',party:'R',money:90000,score:20}],me:null,yLabel:'Pro-Union Record',moneyLabel:'Union money'});
  assert.match(svg,/^<svg class="cmp-svg"[^>]* role="group"/);
  assert.match(svg,/role="link" tabindex="0"/);
  assert.ok(!/^<svg[^>]* role="img"/.test(svg));
});
test('the political compass is a group too (its dots are focusable)',()=>{
  const t=fs.readFileSync(new URL('../public/compass.js',import.meta.url),'utf8');
  assert.match(t,/<svg class="cmp-svg"[^>]* role="group"/);
});
