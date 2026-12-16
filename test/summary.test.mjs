// The Overview's Summary (Dec. 16, 2026): Top 3 donors, Top 3 issues, Rated by groups and the stance on mainstream issues.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {topRatedCard,ratedPlaces} from '../public/top-rated.js';

const rows=[
  {org:'A',group:'a',issue:'Taxes',score:100,year:2025},{org:'B',group:'b',issue:'Abortion',grade:'A',year:2025},{org:'C',group:'c',issue:'Guns',score:97,year:2025},
  {org:'D',group:'d',issue:'Guns',score:91,year:2025},{org:'E',group:'e',issue:'Env',score:0,year:2025},{org:'F',group:'f',issue:'Env',grade:'F',year:2025},
  {org:'G',group:'g',issue:'Overall',score:6,year:2025},{org:'H',group:'h',issue:'Overall',score:31,year:2025},{org:'L',group:'l',issue:'Env',lifetime:2,year:2025},
];

test('Rated by groups: top and bottom 3 places, ties share a place, a letter grade converts, lifetime-only is left out', ()=>{
  const hi=ratedPlaces(rows,1),lo=ratedPlaces(rows,-1);
  assert.deepEqual(hi.map(t=>[t.v,t.list.map(x=>x.org)]),[[100,['A','B']],[97,['C']],[91,['D']]]);
  assert.deepEqual(lo.map(t=>[t.v,t.list.map(x=>x.org)]),[[0,['E','F']],[6,['G']],[31,['H']]]);
  const html=topRatedCard(rows);
  assert.match(html,/Top 3 highest rated by/);assert.match(html,/Bottom 3 lowest rated by/);assert.match(html,/2 groups tied/);
  assert.match(html,/8 groups rate them/);
});

test('Rated by groups: nobody read yet says so, never an empty list', ()=>{
  assert.match(topRatedCard(undefined),/No group ratings read yet/);
  assert.doesNotMatch(topRatedCard([]),/Top 3 highest/);
});

test('the Summary is on the Overview, and the cards are no longer on their old tabs', ()=>{
  const app=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/\$\{summaryHTML\(s\)\}<div class="overview-links">/,'Summary sits below "Three things to know"');
  assert.match(app,/topDonorsCard\(s,\{\.\.\.mmFor\(s\)/);assert.match(app,/topIssuesCard\(s\.id,window\.TOP_ISSUES/);assert.match(app,/topRatedCard\(window\.GROUP_RATINGS/);
  assert.match(app,/mountMainstream\(s,pane\.querySelector\('#mi-host'\)\);hoverTips\(pane\)/);
  assert.doesNotMatch(app,/under:topIssuesCard/,'Top 3 issues left the Trustworthy tab');
  assert.doesNotMatch(app,/evidence:`<div id="mi-host">/,'Stance on Mainstream Issues left the Ideology tab');
});
