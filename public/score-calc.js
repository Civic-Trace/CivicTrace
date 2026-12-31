// "How it's calculated" for the five other scores, laid out the way unboughtCalc (public/app.js) lays out Big Money
// Independence: the formula with its terms in color, what goes in, the weights and curves in small cards, what it takes to
// get a grade, notes, this person's own numbers, and where the data comes from.
// Every number comes from the same constants the scores use, so a page can't drift from what's counted.
// scoreCalc(key, {pres, mine, graceMonths}) returns the HTML. pres is true on a president's tab, where a formula can differ;
// mine is the "This person's score" box (HTML), built by the caller from that person's own result.
import {TRUSTWORTHY,TRUTH_POINTS,PEOPLE_FIRST,EXECUTIVE_SPLIT,IDEOLOGY_FIRM,EFFECTIVENESS,ACROSS_MIN,PUSHES,ABOVE_BOARD,TRADE_CONFLICTS,leanLabel} from './six-scores.js';
import {HILL_POWER,CONFLICT_WEIGHTS,SHOWING_UP_PER_POINT,SHOWING_UP_MIN_VOTES,GET_IT_DONE_MIN_BILLS} from './integrity.js';
import {QPOINTS,MIN_POINTS,IDEOLOGY_MIN_CATEGORIES} from './question-scores.js';
import {ETHICS_COST,CASE_KIND,CASE_AGE,LATE_DAYS,MIN_PVP_ACTIONS,CORP_COMPROMISED,PROMISE_WEIGHT} from './grades.js';

const f=(k,v,c='')=>`<span class="k">${k}</span><span>= ${v}${c?` <span class="c">${c}</span>`:''}</span>`;
const hr='<hr>';
const rows=(list,wide)=>`<div class="st-calc-rows two${wide?' wide':''}">${list.map(([a,b,ours])=>`<span>${a}</span><span class="n${ours?' ours':''}">${b}</span>`).join('')}</div>`;
const card=(title,sub,body)=>`<div class="st-calc-card">${title?`<b class="t">${title}</b>`:''}${sub?`<div class="sub">${sub}</div>`:''}${body}</div>`;
const grid=(...cards)=>`<div class="st-calc-grid">${cards.join('')}</div>`;
const ul=items=>`<ul>${items.map(i=>`<li>${i}</li>`).join('')}</ul>`;
const num=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:3});
const frac=n=>({0.25:'¼',0.5:'½',0.75:'¾',1:'1',0:'0'}[n]??num(n));
const wrap=(formula,rest,mine,src)=>`<div class="st-calc">
  <h4>The formula</h4><div class="st-calc-f">${formula}</div>
  ${rest}
  ${mine?`<h4>This person's score</h4>${mine}`:''}
  <h4>Where the data comes from</h4><p class="lead">${src}</p></div>`;
const pct=n=>`${Math.round(n*100)}%`;

// ---------- 1. Ideology ----------
function ideology({pres,mine}){
  const Q=QPOINTS,F=IDEOLOGY_FIRM;
  const formula=f('Overall lean','average of the category leans, from −100 (liberal) to +100 (conservative)',`placed with ${F.questions} questions across ${F.categories} categories`)
    +f('Category lean','average of its question leans')+f('Question lean','100 × stance, with the conservative side as plus')
    +f('Stance',`(points for one side − points for the other) ÷ all points`,`needs at least ${MIN_POINTS} points`)+hr
    +f('Ratings lean','average of ±(2 × score − 100)','a conservative group counts +, a liberal group −; a check beside the lean, not averaged in')
    +f('DW-NOMINATE lean','100 × their first-dimension score','a check beside the lean, not averaged in')
    +f('Your Match','share of their record on your side, by issue, weighted by how much each issue matters to you');
  const pts=pres
    ?[['Signing a bill into law',Q.signed],['Vetoing a bill',Q.vetoed],['The White House\'s formal position on a bill',`${Q.wh}`],['Executive order, once its side is approved','as a bill'],['Group rating on the question\'s topic',`up to ${Q.ratingMax}`],['Statement, beside a record on the question',Q.statementWithRecord],['Statement, with no record on it',Q.statement]]
    :[['Vote (Yea or Nay)',Q.vote],['Cosponsoring a bill',Q.c],['Sponsoring a bill or amendment',Q.s],['An official act',Q.act],['A vote in a state legislature',Q.state],['Group rating on the question\'s topic',`up to ${Q.ratingMax}`],['Statement, beside a record on the question',Q.statementWithRecord],['Statement, with no record on it',Q.statement]];
  const rest=`<h4>What goes in</h4>${ul([pres?'Bills they signed or vetoed, and the White House\'s formal positions on bills':'Roll-call votes, and the bills and amendments they sponsored or cosponsored','Official acts, and what they said: campaign websites, speeches, press releases and posts, each tagged to a question with its quote, date and link','The ratings groups gave them on a question\'s topic','Which side of each question a vote or bill takes, coded and cited','DW-NOMINATE (Voteview) and every group\'s scorecard, as the two checks'])}
  <h4>Weights</h4>${grid(card('Points for each kind of evidence',`Toward one side of a question`,rows(pts)),
    card('A group rating',`Counts on the question its scorecard is about`,rows([['Points','3 × |2 × score − 100| ÷ 100'],['Score above 50%','toward the group\'s side'],['Score below 50%','toward the other side']])+`<div class="key">A group that covers many topics counts only in the Ratings lean.</div>`))}
  <h4>Where the scale puts them</h4>${rows([['Very liberal','below −60'],['Liberal','−60 to −20'],['Moderate','−20 to +20'],['Conservative','+20 to +60'],['Very conservative','above +60']].map(([a,b])=>[a,b]))}
  <div class="key">Check: ${[-70,-40,0,40,70].map(v=>`${v>0?'+':v<0?'−':''}${Math.abs(v)} reads "${leanLabel(v)}"`).join(' · ')}.</div>
  <h4>What it takes to be placed</h4>${grid(card('Placed on the scale',null,rows([['Questions with a stance',`at least ${F.questions}`,true],['Categories with a stance',`at least ${F.categories}`,true],['Questions in each of those',`${F.perCategory} or more`,true]])),
    card('Provisional',null,rows([['Categories with a lean',`at least ${IDEOLOGY_MIN_CATEGORIES}`],['Shown as','the number, marked'],['Placed and ranked','no']],true)))}
  <h4>Notes</h4>${ul(['Liberal and conservative are shown neutrally. This is a position, not a grade, so it has no letter.','Each bill counts once, at its higher value. A bill brought back in a later Congress and cosponsored again counts once, and votes on the same bill in one Congress count once.','A statement counts less where there is a record, and is cancelled when a later vote on the question went the other way.','A question with no liberal side (it splits both parties, or has no left–right side) is shown, and counts in Your Match, but not in the lean.','With fewer than 3 points a question reads "Not on record". Missing is never read as the middle.',pres?'A president\'s signature counts like a Yea and a veto like a Nay, one per bill; a signature or veto on a bill wins over the White House\'s position on it.':'A state legislator\'s bills count the same way, once tagged to the question they decide; only the votes that decide a bill count.'])}`;
  return wrap(formula,rest,mine,'Votes: roll calls in Congress, and state votes for state legislators. Bills: what they sponsored and cosponsored. Statements: their campaign sites and reviewed speeches, press releases and posts. Each vote\'s side is coded and cited on its question. Group scorecards are read from each group\'s own site; DW-NOMINATE is from Voteview.');
}

// ---------- 2. Trustworthy ----------
function trustworthy({pres,mine,graceMonths=6}){
  const T=TRUSTWORTHY,P=PROMISE_WEIGHT;
  const formula=f('Trustworthy',`${pct(T.promises)} × Campaign Promises Kept + ${pct(T.truth)} × Truthful Statements`,'a part without enough drops out; the other counts in full')+hr
    +f('Campaign Promises Kept','100 × (kept + ½ × partially kept) ÷ (kept + partially kept + broken + allegedly broken)')
    +f('Truthful Statements','100 × (true + ¾ × mostly true + ½ × half true + ¼ × mostly false + vote claims that match the roll calls) ÷ checked claims')
    +(pres?f('A president\'s promises','PolitiFact\'s promise tracker counts too: Promise Kept 1 · Compromise ½ · Promise Broken 0','Stalled and In the Works wait'):'');
  const verd=[['Kept',frac(P.kept)],['Partially kept',frac(P.partly)],['Broken',frac(P.broken)],['Allegedly broken',`${frac(P.alleged)} once a reviewer confirms it`],['Not counted yet','left out']];
  const labels={'true':'True','mostly-true':'Mostly true','half-true':'Half true','mostly-false':'Mostly false','false':'False'};
  const claims=[...Object.entries(TRUTH_POINTS).map(([k,v])=>[labels[k]||k,frac(v)]),['What they say about a vote: matches the roll calls','1'],['What they say about a vote: doesn\'t match','0'],['A rating off this scale ("misleading")','left out']];
  const rest=`<h4>What goes in</h4>${ul(['Promises to voters in their own words ("I will…"), from campaign sites, speeches, press releases and signed pledges, each tagged to the question it is about','Implied promises: a position they ran on and were backed for, with the backing, the deciding action against it and their backers\' reaction, each sourced and approved by a reviewer','The votes, bills and amendments they sponsored or cosponsored on that question after the promise','Published fact-checks of claims they made, from fact-checkers whose terms allow showing the rating','What they say about how they voted, checked by a reviewer against the roll calls'])}
  <h4>Weights</h4>${grid(card('Promise verdicts','Points for each promise',rows(verd)),card('Claim ratings','Points for each checked claim',rows(claims)))}
  <h4>How a promise is decided</h4>${rows([['Kept','every action after the promise went its way, on at least 2 bills'],['Partially kept','they backed only part of it, or a compromise version'],['Broken','they voted against it on at least 2 bills, or backed it and then went against it on 2 later bills'],['Allegedly broken',`no action for ${graceMonths} months in office while others in their chamber acted`],['Not tested yet','one bill so far, no action yet, or not in office']],true)}
  <div class="key">A bill failing never counts against them; only their own vote or (co)sponsorship does.</div>
  <h4>What it takes to get a grade</h4>${grid(card('Campaign Promises Kept',null,rows([['Decided promises',`at least ${T.firm.promises}`,true],['Provisional from',`${3} decided`]])),
    card('Truthful Statements',null,rows([['Checked claims',`at least ${T.firm.claims}`,true],['…from published fact-checkers',`at least ${T.firm.factChecks}`,true],['Provisional from',`${T.minClaims} claims, ${T.minFactChecks} fact-check`]])))}
  <div class="key">What they say about their own votes can't grade them alone. Fact-checkers choose which claims to check, so the count is always shown.</div>
  <h4>Notes</h4>${ul(['A description of their record ("has fought for…") or a call on others isn\'t a promise.','Only actions dated after the promise are what they did; earlier ones are background.','Only claims they made count, not claims about them. The Washington Post\'s one to four Pinocchios count as mostly true to false.','Unknown is not none: a promise with nothing to test it against is listed, not counted as kept or broken.'])}`;
  return wrap(formula,rest,mine,'Promises: campaign websites (archived copies, dated), the Congressional Record, press releases, posts and signed pledges. Checked against: roll-call votes (Voteview) and the bills they sponsored or cosponsored (Congress.gov). Fact-checks: Google\'s Fact Check Tools, cleared publishers only. A president: PolitiFact\'s promise tracker.');
}

// ---------- 3. Productivity ----------
// A member's. A president's tab has its own panel (panePushes in app.js: pushes on Congress), so pres isn't used here.
function effectiveness({mine}){
  const E=EFFECTIVENESS,A=ACROSS_MIN;
  const formula=f('Productivity',`${E.attendance.toFixed(2)} × Attendance + ${E.lawmaking.toFixed(2)} × Bills Advanced + ${E.across.toFixed(2)} × Working Across the Aisle`,'a part without a record drops out; Attendance is required')+hr
    +f('Attendance',`100% − ${SHOWING_UP_PER_POINT} × the percentage of votes missed`,'missing 2% scores 90%')
    +f('Bills Advanced','Advance Rate','½ × min(1, Legislative Effectiveness Score ÷ benchmark) + ½ × Advance Rate once the Center allows its scores')
    +f('Advance Rate','100% × min(1, their share of bills advanced ÷ their party\'s typical share)')
    +f('Working Across the Aisle','½ × 100% × min(1, their bills with an other-party cosponsor ÷ typical) + ½ × 100% × min(1, their cosponsorships on the other party\'s bills ÷ typical)');
  const rest=`<h4>What goes in</h4>${ul(['Every recorded roll call from 2018 on, and the votes they missed','The bills they sponsored and how far each one got','Every bill and joint resolution this Congress with its sponsor and cosponsors, and each one\'s party','The typical member: their party\'s rate in their chamber for Bills Advanced, their chamber\'s median for Working Across the Aisle'])}
  <h4>Weights</h4>${grid(card('Share of the grade','Before any part drops out',rows([['Attendance',E.attendance.toFixed(2)],['Bills Advanced',E.lawmaking.toFixed(2)],['Working Across the Aisle',E.across.toFixed(2)]])),
    card('If a part has no record','The others count more',rows([['No cross-party record','Attendance 40% · Bills Advanced 60%'],['Attendance alone','shown "attendance only", ranked apart']],true)))}
  <h4>What it takes to get a grade</h4>${grid(card('Each part needs',null,rows([['Attendance',`${SHOWING_UP_MIN_VOTES} roll-call votes`,true],['Bills Advanced',`${GET_IT_DONE_MIN_BILLS} sponsored bills`,true],['Working Across the Aisle',`${A.bills} sponsored bills or ${A.cosponsored} cosponsorships`,true]])),
    card('Left out',null,rows([['Delegates and Puerto Rico\'s Resident Commissioner','not graded'],['Party leaders','no Working Across the Aisle'],['Excused absences','removed']],true)))}
  <h4>Notes</h4>${ul(['Productive isn\'t the same as good: passing a bill you dislike counts the same as passing one you like. Working Families First and Trustworthy cover what the bills do.','Each member is set against the typical member of their own party (Bills Advanced) or chamber (Working Across the Aisle), over the same years.','"Not voting", paired and announced votes count as missed; Present counts as there.','Bills and joint resolutions count; simple and concurrent resolutions don\'t. Independents count with the party they caucus with.','Unknown is not zero: without a record, a part drops out.'])}`;
  return wrap(formula,rest,mine,'Roll calls: Voteview. Sponsored bills: Congress.gov. Cosponsors: GovInfo\'s bill status files. The Center for Effective Lawmaking\'s scores (Volden and Wiseman, thelawmakers.org) wait for its permission.');
}

// ---------- 3b. A president's Productivity: pushes on Congress (approved Dec. 22, 2026) ----------
function pushes({mine}){
  const formula=f('Productivity (president)','100% × min(1, push success ÷ the median of the three completed terms)','Obama 2013–2017, Trump 2017–2021, Biden 2021–2025')+hr
    +f('Push success','Σ (weight × credit) ÷ Σ weight','over the pushes with an outcome')
    +f('Weight','1 + min(2, months from the first to the last call ÷ 6)','one call weighs 1; a year or more weighs 3')
    +f('Credit','law 1 · sourced partial win ½ · died 0','pending: no credit yet')
    +f('A push','a bill, or a family of bills that are the same push, the White House formally supported','each letter is a dated call');
  const rest=`<h4>What goes in</h4>${ul(['The White House\'s formal positions on bills (Statements of Administration Policy), from the American Presidency Project, back to 2013','What became of each bill, from GovInfo\'s bill status files: law, partly enacted, died or still pending','The same record for the completed terms before, as the comparison','Not counted yet: speeches and executive orders, until they are read for every term. An order will count only when its own text asks Congress for a named bill or goal.'])}
  <h4>Weights</h4>${grid(card('Weight of a push','Longer pushes count more',rows([['One call, or under a month','1'],['Pressed for 6 months','2'],['Pressed for a year or more','3']])),card('Credit for a push','Wins and failures found the same way',rows([['Became law in the term','1'],['A law passed part of the specific ask','½'],['Every bill died, its Congress ended','0'],['Its Congress is still sitting','pending']],true)))}
  <h4>What it takes to get a grade</h4>${card(null,null,rows([['Pushes with an outcome, in each of 4 terms',`at least ${PUSHES.minResolved}`,true],['A push still pending in the current term','the score waits and shows a range'],['A term not fully read','unknown, never zero'],['Days at personal properties','not scored']],true))}
  <h4>Notes</h4>${ul(['Productive isn\'t the same as good: a push for a bill you dislike counts the same as one you like. Working Families First and Trustworthy cover what the bills do.','Only bills and joint resolutions count: a simple or concurrent resolution can\'t become law.','Pending isn\'t failed: a bill in a Congress still sitting has no outcome. The score waits until it ends rather than counting only the wins so far.','Unknown is not zero. The same record is read for every term.'])}`;
  return wrap(formula,rest,mine,'Dated calls: Statements of Administration Policy, American Presidency Project. What became of each bill: GovInfo\'s bill status files, 113th Congress on. Each push with its letters is in data/president-pushes.json.');
}

// ---------- 5. Ethics Record ----------
function ethics({pres,mine}){
  const W=ABOVE_BOARD.weights,C=CONFLICT_WEIGHTS,T=TRADE_CONFLICTS.weights;
  const formula=f('Ethics Record',`100% − (${W.outside.toFixed(2)} × Outside Income & Conflicts + ${W.gifts.toFixed(2)} × Gifts & Travel + ${W.tradeConflicts.toFixed(2)} × Trade Conflicts + ${W.dodger.toFixed(2)} × Stock Disclosure Dodger) − Legal Trouble`,'each part is 0 to 100, higher is worse')+hr
    +f('Outside Income & Conflicts',`${C.income.toFixed(2)} × outside pay, board seats and job deals + ${C.lobbyistOverlap.toFixed(2)} × Lobbyist Overlap + ${C.contractsForDonors.toFixed(2)} × Contracts for Donors + ${C.foreignAgent.toFixed(2)} × Foreign Agent`,'from interested organizations only')
    +f('Gifts & Travel',`60 × Hill(value of gifts and paid trips, $10,000) + 10 per gift or trip`,'the second part at most 40')
    +f('Trade Conflicts',pres?`${T.nearVotes.toFixed(2)} × share near a related action + ${T.donors.toFixed(2)} × share in donor companies`:`${T.committees.toFixed(2)} × share in their committees' sectors + ${T.nearVotes.toFixed(2)} × share within 30 days of a related vote + ${T.donors.toFixed(2)} × share in donor companies`,pres?'no committee part for a president; these wait on matching trades to industries':`needs ${TRADE_CONFLICTS.minTrades} trades`)
    +f('Stock Disclosure Dodger',`0.70 × share of trade reports late (after ${LATE_DAYS} days) or missing + 0.30 × share of annual reports late`)
    +f('Legal Trouble','the points all cases take off, up to 100','each case: status × kind × age')+hr
    +`<span class="k">Hill(x, m)</span><span>= x<sup>${HILL_POWER}</sup> ÷ (m<sup>${HILL_POWER}</sup> + x<sup>${HILL_POWER}</sup>) <span class="c">half the maximum at m</span></span>`;
  const rest=`<h4>What goes in</h4>${ul(pres?['His OGE report: outside positions, agreements, every gift (Part 9) and the stock trade lines with their filing dates','Court, ethics and enforcement cases']:['Their annual financial disclosure: outside pay, board seats, job deals, gifts, paid trips','Their stock trade reports and the dates they were filed; annual report filing dates','Lobbying reports, federal contracts and foreign-agent filings, matched to their committees','Their committees and votes, for trades near a related vote','Court, ethics and enforcement cases: House Ethics, the Office of Congressional Conduct, Senate Ethics and FEC cases'])}
  <h4>Weights</h4>${grid(card('Share of the points taken off','Before any part drops out',rows([['Outside Income & Conflicts',W.outside.toFixed(2)],['Gifts & Travel',W.gifts.toFixed(2)],['Trade Conflicts',W.tradeConflicts.toFixed(2)],['Stock Disclosure Dodger',W.dodger.toFixed(2)],['Legal Trouble','taken off whole']])),
    card('Outside Income & Conflicts','Hill curves, 0 to 100 each',rows([['Income from interested organizations','60 × Hill(income, $50,000)'],['A board seat, or income with no amount','+20 each, at most 40'],['An agreement with one','+40'],['Lobbyist Overlap','100 × Hill(reviewed share, 25)'],['Contracts for Donors','100 × Hill(reviewed companies, 5)'],['Foreign Agent','25 per filing, at most 100']],true)))}
  <h4>Legal Trouble: points for each case</h4>${grid(card('Status',null,rows([['Confirmed finding',ETHICS_COST.finding],['Open investigation',ETHICS_COST.open],['Unresolved allegation',ETHICS_COST.allegation],['Closed without a finding',ETHICS_COST.closed]])),
    card('Kind and age','Status × kind, halved for an old closed case',rows([['Criminal',`× ${CASE_KIND.criminal}`],['Ethics or civil',`× ${CASE_KIND.ethics}`],['Technical (a late report)',`× ${CASE_KIND.technical}`],[`Closed over ${CASE_AGE.years} years ago`,`× ${CASE_AGE.factor}`]])))}
  <div class="key">Examples: a confirmed technical finding is ${ETHICS_COST.finding} × ${CASE_KIND.technical} = ${ETHICS_COST.finding*CASE_KIND.technical}; a pending criminal indictment is ${ETHICS_COST.open} × ${CASE_KIND.criminal} = ${ETHICS_COST.open*CASE_KIND.criminal}. Context (a reported tie with no accusation of breaking a rule) is shown and costs nothing.</div>
  <h4>What it takes to get a grade</h4>${card(null,null,rows([['A dated, sourced legal review','required',true],['Parts with their records read',`at least ${ABOVE_BOARD.minParts} of 4`,true],['Trade Conflicts',`at least ${TRADE_CONFLICTS.minTrades} trades`],['A missing part','drops out; the rest are rescaled']],true))}
  <h4>Notes</h4>${ul(['An interested organization is one that lobbies their committees, works in a sector their committees oversee, or holds contracts from an agency they oversee. It shows overlap, not proof; a confirmed case counts through Legal Trouble.','A trade report is late after '+LATE_DAYS+' days. A missing filing date is never assumed on time.','Trades inside a qualified blind trust aren\'t theirs to answer for and aren\'t counted.',pres?'A president has no committee to decide whose gifts matter, so every gift on his report counts.':'Outside Income & Conflicts and Gifts & Travel are read for sitting members with committee seats; for everyone else they aren\'t counted yet.','Unknown is not none: missing disclosures stay unknown, never a clean record. Being named in the Epstein files is shown and not scored.'])}`;
  return wrap(formula,rest,mine,'Disclosures: the House Clerk and Senate eFD (annual reports and periodic transaction reports), or the OGE for a president. Connections: lobbying reports (LDA.gov), federal contracts, foreign-agent filings. Legal records: House Ethics, the Office of Congressional Conduct, Senate Ethics, FEC enforcement cases and court records, each decided by its recorded outcome.');
}

// ---------- 6. Working Families First ----------
function families({pres,mine}){
  const P=PEOPLE_FIRST,CW=P.cciWeights,x=EXECUTIVE_SPLIT;
  const formula=f('Working Families First',pres?`${(P.action*(1-x)).toFixed(3)} × Legislative Action + ${(P.action*x).toFixed(3)} × Executive Action + ${P.cci.toFixed(2)} × (100 − Corporation Compromised)`:`${P.action.toFixed(2)} × Legislative Action + ${P.cci.toFixed(2)} × (100 − Corporation Compromised)`,'a part that is waiting drops out; the others count alone')+hr
    +f('Legislative Action','100% × worker-side points ÷ (worker-side + profit-side points)','each bill counts at |its score| ÷ 100')
    +(pres?f('Executive Action','100% × worker-side points ÷ (worker + profit points) on scored executive orders',`each order counts once, at its strength; at least ${MIN_PVP_ACTIONS} scored orders`):'')
    +f('Corporation Compromised',`${CW.businessVotes} × Business-Funder Voting + ${CW.lobbiedBills} × Lobbied Bills`,pres?'not read for a president yet':'0 to 100, higher is worse')
    +f('Business-Funder Voting',`how far above their party they vote with business funders`,`${CORP_COMPROMISED.voteCeiling} points above = 100; needs 5 compared votes`)
    +f('Lobbied Bills','share of scored bills they acted on, lobbied by one of their top 20 business donors, where they took the profit side',`needs ${P.minLobbied} bills`)
    +f('A bill\'s score','from −100 (profit side) to +100 (worker side)','half from a cited study of who gains, half from who took sides');
  const rest=`<h4>What goes in</h4>${ul([pres?'A president\'s signatures and vetoes on scored bills, and the White House\'s formal positions (half weight)':'Their votes and sponsorships on scored bills','Executive orders, once scored the way a bill is',pres?null:'For a candidate or member-elect with no federal actions: the state bills they acted on, scored only from who took a side',...['Worker groups and business groups\' positions on each bill','Cited nonpartisan studies of who gains','Their business funders (PACs of companies and trade associations) and the lobbying reports that name the scored bills'].map(t=>t)].filter(Boolean))}
  <h4>Weights</h4>${grid(card('Share of the grade','Before a part waits',rows(pres?[['Legislative Action',(P.action*(1-x)).toFixed(3)],['Executive Action',(P.action*x).toFixed(3)],['100 − Corporation Compromised',P.cci.toFixed(2)]]:[['Legislative Action',P.action.toFixed(2)],['100 − Corporation Compromised',P.cci.toFixed(2)]])),
    card('Corporation Compromised',null,rows([['Business-Funder Voting',CW.businessVotes],['Lobbied Bills',CW.lobbiedBills],['One part alone','counts in full']])))}
  <h4>What it takes to get a grade</h4>${grid(card('A number',null,rows([['Scored actions',`at least ${MIN_PVP_ACTIONS}`,true]])),card('A grade, ranked',null,rows([['Scored actions',`at least ${P.firm.actions}`,true],['On different bills',`at least ${P.firm.bills}`,true],['Short of that','provisional: no letter, not ranked']],true)))}
  <h4>Notes</h4>${ul(['A disputed bill is shown but left unscored. Each scored bill counts once, across its versions.','A state bill is scored only when both a worker group and a business group took a side; both on the same side scores 0 and isn\'t scored.','Corporation Compromised compares their votes with business funders against their own party\'s, leaving their own vote out. It keeps only how they act, since Big Money Independence counts where the money comes from.','A lobbying report doesn\'t say which side the client was on, so Lobbied Bills shows how often they sided with profit, not whether they did what a donor wanted.','Outside spending is left out: candidates can\'t control it.'])}`;
  return wrap(formula,rest,mine,'Votes and bills: Congress.gov and Voteview. Positions: each worker and business group\'s published key votes, letters and scorecards, and the nonpartisan studies cited on each bill. Funders: the FEC. Lobbying: LDA.gov reports. State bills: Iowa\'s lobbyist declarations and Maryland\'s committee testimony.');
}

const BUILD={pushes,ideology,word:trustworthy,showsup:effectiveness,aboveboard:ethics,peoplefirst:families};
// One plain sentence per score, shown between "The formula" title and the equation box (Big Money Independence's is used by unboughtCalc in app.js).
export const FORMULA_SUMMARY={
  unbought:'Everyone starts at 75%, gains points for small-donor support, turning down corporate PAC and lobby money, owning no individual stocks, and backing reform, and loses points for PAC money, bundled donations, and owning or trading stocks.',
  ideology:'The lean is the average of their leans on each issue category, where each question\'s lean comes from which side their votes, bills, official acts, group ratings and statements take, from −100 (liberal) to +100 (conservative).',
  word:'Trustworthy blends how many of their campaign promises they kept (their votes and bills after the promise decide it) with how truthful their checked statements are, and a part without enough evidence drops out.',
  showsup:'Productivity blends how many votes they show up for, how far their bills get compared with a typical member of their party and chamber, and how often they work with the other party.',
  pushes:'A president\'s Productivity is how often the bills the White House formally pushed Congress for became law, with longer pushes counting more, compared with the median of the three completed terms.',
  aboveboard:'Everyone starts at 100% and loses points for outside income and conflicts, gifts and trips, stock trades that overlap their committees or donors, and late or missing stock reports, plus points off for confirmed or open ethics and legal cases.',
  peoplefirst:'Working Families First is the share of their scored votes and bills that sided with workers over corporate profit, combined with how closely they vote with their business funders and on bills those funders lobbied for.'
};
const withSummary=(key,opts,html)=>html&&FORMULA_SUMMARY[key]?html.replace('<h4>The formula</h4>',`<h4>The formula</h4><p class="lead st-calc-sum">${FORMULA_SUMMARY[key]}</p>`):html;
export const scoreCalc=(key,opts={})=>withSummary(key,opts,BUILD[key]?.(opts)||'');
