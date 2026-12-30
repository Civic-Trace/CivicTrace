// The Overview's two lobby-money charts (public/money-charts.js): the median and top amount, where the dividing line falls,
// the counted bubbles, and the cases with nothing to draw (unknown is never $0, nobody is guessed).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {positiveStats,geometry,bubbles,chartSvg,cardHTML,pointsFor,meOf,MIN_OWN_POINTS,DEFAULT_GROUP,CHART_KEYS} from '../public/money-charts.js';

test('stats: the median of the members who took any, and the most; $0 and not-read are left out',()=>{
  assert.deepEqual(positiveStats([0,0,10,20,30,null]),{m:20,max:30,n:3});
  assert.deepEqual(positiveStats([5,15]),{m:10,max:15,n:2});
  assert.equal(positiveStats([0,0,null]),null);
});
test('the Tracking Lobby Money card colors against the same median',()=>{
  const app=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/positiveStats\(careerOf\(key,chOf,p\)\.rows\.map\(r=>r\.total\)\)/);
});
test('the median line sits at its true spot on a stretched scale, so the squares are not equal',()=>{
  const g=geometry(600,{m:61000,max:570500,n:94});
  assert.ok(g.xm>g.x0&&g.xm<g.x1);
  assert.equal(Math.round(g.XS(61000)),Math.round(g.xm));
  assert.equal(Math.round(g.XS(570500)),Math.round(g.x1));
  assert.ok(Math.abs((g.xm-g.pad)-(g.R-g.xm))>20,'left and right squares differ');
  assert.ok(g.XS(0)<g.x0&&g.XS(0)>g.pad,'$0 sits in its strip on the left');
  assert.equal(g.Y(100)<g.Y(50)&&g.Y(50)<g.Y(0),true);
});
test('bubbles: people at about the same money and score in one party merge, parties stay apart',()=>{
  const g=geometry(600,{m:61000,max:570500,n:94});
  const pts=[...Array(12)].map((_,i)=>({id:'d'+i,party:'D',money:60000+i*10,score:100})).concat([{id:'r1',party:'R',money:60000,score:100},{id:'r2',party:'R',money:500000,score:0}]);
  const b=bubbles(pts,g);
  assert.equal(b.length,3);assert.deepEqual(b.map(x=>x.n).sort((x,y)=>y-x),[12,1,1]);
  const svg=chartSvg({S:600,st:{m:61000,max:570500,n:94},points:pts,me:null,yLabel:'Score',moneyLabel:'Money'});
  assert.match(svg,/\$61,000<tspan[^>]*>\(median\)/);assert.match(svg,/\$570\.5K<tspan[^>]*>\(most\)/);assert.match(svg,/>12<\/text>/);
});
const ctxFor=(over={})=>({person:{id:'me',name:'Pat Jones',party:'D'},chamber:'S',members:[{id:'me',name:'Pat Jones',party:'D'},{id:'a',name:'A',party:'R'},{id:'b',name:'B',party:'D'}],groups:[{key:'iaff',short:'IAFF',label:'IAFF (119th Congress)',flat:false},{key:'lcv',short:'LCV',label:'LCV (2025)',flat:true,dem:97,rep:1}],
  amount:(k,p,id)=>({me:5000,a:0,b:null})[id]??null,stats:()=>({m:5000,max:9000,n:2}),record:(k,id)=>({me:{score:90},a:{score:10},b:{score:80}})[id]||null,group:(g,id)=>({me:70,a:20})[id]??null,portrait:()=>null,...over});
test('only members with both a score and a read amount get a dot; not-read money is never $0',()=>{
  const st={mode:'record',lobby:'union',period:'five',group:'iaff'};
  const pts=pointsFor(st,ctxFor());
  assert.deepEqual(pts.map(p=>p.id),['me','a']);          // b's money isn't read: left off, not plotted at $0
  assert.equal(pts.find(p=>p.id==='a').money,0);          // a really took $0 and is plotted at $0
});
test('a politician without money read or without a score gets a plain note, no dot and no guess',()=>{
  const st={mode:'record',lobby:'aipac',period:'career',group:'iaff'};
  const noMoney=cardHTML(st,ctxFor({amount:()=>null}));assert.match(noMoney,/isn't read yet<\/b>, so there is no dot/);assert.match(noMoney,/not read yet/);assert.doesNotMatch(noMoney,/\$0<\/span>/);
  const few=cardHTML(st,ctxFor({record:(k,id)=>id==='me'?{score:null,points:4}:{score:50}}));assert.match(few,new RegExp(`4 of ${MIN_OWN_POINTS} points needed`));
  assert.equal(meOf(st,ctxFor({record:()=>({score:null,points:4})})).dot,null);
});
test('someone who is not a sitting member gets an empty card, not a chart',()=>{
  const html=cardHTML({mode:'record',lobby:'union',period:'five',group:'iaff'},ctxFor({chamber:null}));
  assert.match(html,/isn't a sitting member/);assert.doesNotMatch(html,/mc-box/);
  assert.match(cardHTML({mode:'group',lobby:'union',period:'five',group:'iaff'},ctxFor({chamber:null,noChart:'No chart: delegates have no vote.'})),/delegates have no vote/);
});
test('a group whose high score points against the lobby says so on the card and the axis',()=>{
  const ctx=ctxFor({groups:[{key:'niac',short:'NIAC Action',label:'NIAC Action (119th Congress)',flat:false}]});
  const html=cardHTML({mode:'group',lobby:'aipac',period:'five',group:'niac'},ctx);
  assert.match(html,/<details class="mc-about"/);assert.doesNotMatch(html,/<details class="mc-about"[^>]* open/);assert.match(html,/high score = against this lobby/);assert.match(html,/points AGAINST the Pro-Israel Lobby's usual side/);
  assert.match(cardHTML({mode:'group',lobby:'aipac',period:'five',group:'niac',about:true},ctx),/<details class="mc-about" data-mc-about open>/);assert.match(html,/which points AGAINST this lobby/);
  assert.match(html,/NIAC Action score \(high = against this lobby\)/);
  assert.doesNotMatch(cardHTML({mode:'group',lobby:'union',period:'five',group:'niac'},ctx),/points AGAINST this lobby/);
});
test('the Fire Fighters note says its score is mostly fire-service bills',()=>{
  assert.match(cardHTML({mode:'group',lobby:'union',period:'five',group:'iaff'},ctxFor()),/two-thirds of its bills are fire-service issues/);
});
test('the group card labels a group with little spread and opens on a different group than the first card',()=>{
  const html=cardHTML({mode:'group',lobby:'union',period:'five',group:'lcv'},ctxFor());
  assert.match(html,/LCV \(2025\)[^<]*\(little spread\)/);assert.match(html,/nearly every Democrat scores about 97 and nearly every Republican about 1/);
  assert.equal(DEFAULT_GROUP.union,'iaff');assert.deepEqual(CHART_KEYS,['union','environment','aipac','crypto']);
  assert.match(cardHTML({mode:'record',lobby:'crypto',period:'five',group:'iaff'},ctxFor()),/Crypto money is PAC checks only/);
});

test('every dot carries the people in it so hovering can name them', async()=>{
  const {bubbles,geometry}=await import('../public/money-charts.js');
  const g=geometry(550,{m:100,max:1000});
  const b=bubbles([{id:'a',name:'A',party:'D',money:50,score:90},{id:'b',name:'B',party:'D',money:50,score:90},{id:'c',name:'C',party:'R',money:900,score:5}],g);
  assert.equal(b.reduce((n,o)=>n+o.list.length,0),3);
  assert.deepEqual(b.find(o=>o.n===2).list.map(p=>p.id).sort(),['a','b']);
});

test('one card: a Score side switch, and the title follows the side', async()=>{
  const {cardHTML,cardState,cardTitle}=await import('../public/money-charts.js');
  const ctx={person:{id:'x',name:'A B',party:'D'},chamber:'S',members:[],amount:()=>null,stats:()=>null,record:()=>null,group:()=>null,groups:[{key:'iaff',label:'IAFF',short:'IAFF'}],portrait:()=>null};
  const rec=cardHTML({...cardState('record'),mode:'record'},ctx),grp=cardHTML({...cardState('group'),mode:'group',group:'iaff'},ctx);
  assert.match(rec,/<h3>Lobby Money vs Voting Record<\/h3>/);assert.match(grp,/<h3>Lobby Money vs Rating Groups<\/h3>/);
  for(const h of [rec,grp]){assert.match(h,/data-mc-side="record"/);assert.match(h,/data-mc-side="group"/);}
  assert.doesNotMatch(rec,/data-mc-group/);assert.match(grp,/data-mc-group/);
  assert.equal(cardTitle.record,'Lobby Money vs Voting Record');
});

test('the rating group menu is grouped by issue, the lobby\'s own issue first, each group tagged with its lean', async()=>{
  const {groupOptions}=await import('../public/money-charts.js');
  const groups=[{key:'a',label:'A (2025)',issue:'Environment',lean:'liberal'},{key:'b',label:'B (2025)',issue:'Labor',lean:'liberal',flat:true},{key:'c',label:'C (2025)',issue:'Labor',lean:'none'},{key:'d',label:'D',issue:'Crypto & tech',lean:'conservative'}];
  const html=groupOptions(groups,'union','c');
  assert.ok(html.indexOf('LABOR (THIS LOBBY)')<html.indexOf('ENVIRONMENT"'));
  assert.ok(html.indexOf('ENVIRONMENT"')<html.indexOf('CRYPTO &amp; TECH"'));
  assert.match(html,/value="c" selected>C \(2025\) · Nonpartisan/);assert.match(html,/B \(2025\) · Liberal \(little spread\)/);assert.match(html,/D · Conservative/);
});

test('the Voting Record is the average of the lobby\'s own-side groups; a group that rates the other way is flipped; unread groups are left out', async()=>{
  const {averageRecord,RECORD_GROUPS}=await import('../public/money-charts.js');
  const env=averageRecord('environment',g=>({lcv:97,centeraction:100,aea:0})[g]);
  assert.equal(env.n,3);assert.equal(env.score,99);assert.ok(env.parts.find(p=>p.org==='American Energy Alliance').flip);
  assert.equal(averageRecord('environment',g=>({lcv:20,centeraction:0,aea:100})[g]).score,7);
  assert.equal(averageRecord('union',g=>({aflcio:33,cwa:25})[g]).score,29);
  const one=averageRecord('union',g=>g==='aflcio'?100:null);assert.equal(one.n,1);assert.equal(one.score,100);
  assert.equal(averageRecord('union',()=>null),null);
  assert.ok(!RECORD_GROUPS.union.some(d=>['iaff','nfib','nea'].includes(d.g)));
  assert.deepEqual(RECORD_GROUPS.crypto.map(d=>d.g),['standwithcrypto']);
});

test('every focusable dot has a role, so its name is read out (a circle with only an aria-label is an accessibility error)',()=>{
  const pts=[{id:'a',name:'Ann A',party:'D',money:1000,score:50},{id:'b',name:'Bo B',party:'R',money:50000,score:20},{id:'c',name:'Cy C',party:'R',money:50000,score:20}];
  const svg=chartSvg({S:600,st:{m:20000,max:60000,n:3},points:pts,me:null,yLabel:'Score',moneyLabel:'Money'});
  const dots=svg.match(/<circle class="cmp-b[^>]*>/g);
  assert.equal(dots.length,2);
  for(const d of dots)assert.match(d,/ role="(link|img)"/);
  assert.match(dots.find(d=>/data-n="1"/.test(d)),/role="link"/);
});

test('mounting the card leaves no page-wide listener behind once its profile is left',async()=>{
  const {mountMoneyCharts}=await import('../public/money-charts.js');
  const added=[],removed=[];
  const el=()=>({className:'',hidden:false,style:{},appendChild(){},set innerHTML(v){this.firstElementChild={querySelector:()=>null};},get innerHTML(){return '';}});
  globalThis.document={createElement:el,addEventListener:(t,f)=>added.push([t,f]),removeEventListener:(t,f)=>removed.push([t,f])};
  globalThis.addEventListener=()=>{};globalThis.removeEventListener=()=>{};
  const host={isConnected:true,innerHTML:'',querySelector:()=>null,prepend(){},appendChild(){},addEventListener(){},contains:()=>false};
  const ctx={person:{id:'x',name:'A B',party:'D'},chamber:'S',members:[],amount:()=>null,stats:()=>null,record:()=>null,group:()=>null,groups:[],portrait:()=>null};
  try{
    mountMoneyCharts(host,ctx);
    const [, handler]=added.find(([t])=>t==='pointerdown');
    host.isConnected=false;handler({target:{}});
    assert.equal(removed.filter(([t,f])=>t==='pointerdown'&&f===handler).length,1);
  }finally{delete globalThis.document;delete globalThis.addEventListener;delete globalThis.removeEventListener;}
});

test('when a group rates someone in two years the newer rating wins, however they are listed',async()=>{
  const {ratingNewer}=await import('../public/money-charts.js');
  assert.equal(ratingNewer({year:2024},{year:2025}),true);
  assert.equal(ratingNewer({year:2025},{year:2024}),false);
  assert.equal(ratingNewer({year:'118th Congress'},{year:'119th Congress'}),true);
  assert.equal(ratingNewer({year:'119th Congress (2025-2026)'},{year:2025}),false);
  assert.equal(ratingNewer({year:2025},{year:undefined}),false);
  assert.equal(ratingNewer({year:undefined},{year:2023}),true);
});
