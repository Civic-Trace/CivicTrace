// Tracking Lobby Money turned around (Nov. 28, 2026): in the main column under the score over time; on wide screens the
// lobbies across the top and Gave the campaign, Super PACs spent and Career rank down the side; phones keep the rows.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8');
const app=read('../public/app.js'),css=read('../public/remake.css');

test('in the main column, under the score over time; the bundled gifts stay beside the score',()=>{
  assert.ok(app.includes("const lobbyFor=d=>s.office?'':lookoutsBox(s,lookoutInputs(s,d,period,sp));"));
  assert.ok(app.includes("under:s.office?'':unboughtTrendHTML(s,live,trend,period)+lobbyFor(d)"));
  assert.ok(app.includes('<header class="st2-ch"><span class="st2-ico" aria-hidden="true">⚑</span><div><h3>Tracking Lobby Money</h3>'),'a card header like the rest');
});

test('the table: a column for each lobby, a row for each of the three periods, notes under it',()=>{
  assert.ok(app.includes("const LK_PERIODS=[['career','Career total'],['five','Last 5 years'],['cycle','2026 Midterm election']];"));
  assert.ok(app.includes('${LK_PERIODS.map(([p,l])=>`<tr><th scope="row">${l}</th>'));
  assert.ok(app.includes('<tr><th scope="row">Career rank</th>')&&!app.includes('<th scope="row">Super PACs spent</th>'),'career rank stays; the super PAC row is gone');
  assert.ok(app.includes('<button type="button" class="lkx-h" data-tracker-open="${x.key}"${lobbyTip(x.key,SHORT[x.key]||x.name)}>'),'each lobby opens its tracker');
  assert.ok(app.includes('<ul class="lkx-notes small muted">'),'spending against an opponent and passed-on gifts as notes');
});

test('a period that is not read says so; it is never $0',()=>{
  assert.ok(app.includes("if(!careerDone(x.key))return null;const c=careerAmount(histOf(p),x.key,s.id);return c?c.total:null;"));
  assert.ok(app.includes('aren\'t read yet`)}">not read yet</span>`;'));
});

test('the mark is an X when any of the three rows shows money, a check only when all are read and $0',()=>{
  assert.ok(app.includes("return v.some(a=>a>0)||x.status==='took'?'took':v.every(a=>a===0)&&x.status==='none'?'none':'waiting';"));
});

test('the table on wide screens only; phones keep the rows',()=>{
  assert.match(css,/\.lkx-only \{ display: none; \}\n@media \(min-width: 901px\) \{\n  \.st2-main \.lkx-only \{ display: block; \}\n  \.st2-main \.lk-rows-only \{ display: none; \}/);
});

test('the Overview tile and the shared card score Big Money Independence the way its tab does (joint fundraising credited back), Dec. 30, 2026 audit',()=>{
  assert.ok(app.includes("const x=unboughtFor(s,unboughtInputs(s,d),d,'this');if(!d)x.why='The update service is offline';fillSixTile(u,x);"));
  assert.ok(app.includes("const u=s.office?unbought(s):unboughtFor(s,unboughtInputs(s,d),d,'this');"));
  assert.ok(!app.includes("unbought(s,{...unboughtInputs(s,d),sizes:d?.sizes||null,snapshot:d?.netWorth||null,trades:d?.trades||null})"),'no surface scores it without the joint fundraising credit');
});

test('a home card grades the Ethics Record from the same trades as the profile, never the static number that leaves them out', () => {
  const app=read('../public/app.js'),fin=read('../src/finance.mjs');
  // the cards payload carries their official trades in the shape the Ethics Record reads, with the industries matched
  assert.match(fin,/const ethics=merged\.slice\(0,1500\)/);
  assert.match(fin,/mergeTrades\(lists,\[\],sectors,/);
  // the home card fills with the profile's own calculation; with nothing read it is not graded, never a clean record
  assert.match(app,/fillSixTile\(e,cardEthics\(s,/);
  assert.match(app,/function cardEthics\(s,b\)\{[\s\S]*?if\(!b\?\.trades\)return \{\.\.\.sixOf\(s\)\.aboveboard,pct:null[\s\S]*?aboveBoard\(s,\{trades:aboveBoardInputs\(s,d\)/);
  // the Rankings page waits for the disclosure snapshot instead of using the static number
  assert.match(app,/function ethicsFor\(s,fin,d\)\{[\s\S]*?if\(!fin\)return \{\.\.\.sixOf\(s\)\.aboveboard,pct:null/);
});

test('one career total everywhere: the maps count checks, passed-on gifts and named donors like the card, and show ads apart (Dec. 30, 2026)',()=>{
  const app=read('../public/app.js');
  const cm=app.slice(app.indexOf('function careerMap('),app.indexOf('function seatAmount('));
  assert.doesNotMatch(cm,/c\.ie|c\.against/,'ads are not in the total');
  assert.match(cm,/return c;/);
  const sc=app.slice(app.indexOf('function seatCareer('),app.indexOf('// This cycle\'s checks, for the hover card'));
  assert.match(sc,/named donors \$\{m\$\(cm\.donors\)\}/);
  assert.match(sc,/Ads, not in the total:/);
  // no page says the ads are part of the number
  assert.doesNotMatch(app,/ads for and against\), from the last/);
  assert.doesNotMatch(app,/and \(where read\) the ads and mail its committees paid for them/);
  assert.doesNotMatch(app,/the ads and mail its committees paid for in their favor/);
});

test('every lobby and cause group has its hover card',async()=>{
  const {LOBBY_TIPS}=await import('../public/tracker-about.js');
  const keys=['aipac','pharma','insurers','oil','tech','crypto','defense','wallstreet','union','environment','peace'];
  for(const k of keys){const t=LOBBY_TIPS[k];assert.ok(t&&t.what&&t.counts,k);assert.equal(Array.isArray(t.critics)&&t.critics.length===3,!['union','environment','peace'].includes(k),`${k}: lobbies have 3 critic bullets, cause groups none`);}
});

test('phones get a small i button beside each name that opens the hover card, while the name still opens the tracker',()=>{
  const app=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.ok(app.includes('<button type="button" class="lk-name" data-tracker-open="${x.key}">'),'the name has no hover card of its own');
  assert.ok(app.includes('<button type="button" class="lk-i"${lobbyTip(x.key,SHORT[x.key]||x.name,1)}>i</button>'),'the i button carries the card');
});
