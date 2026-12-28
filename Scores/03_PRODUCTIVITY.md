# 3. Productivity

**Purpose:** whether they show up to vote, move their bills forward and work with the other party. It doesn't judge whether what they passed was good: Working Families First and Keeps Their Word cover that.

**Called Shows Up until November 29, 2026**, when it was `0.75 × Attendance + 0.25 × Get It Done`, and **Effectiveness** from then until December 24, 2026, when it became Productivity. Old `-showsup` and `-effectiveness` links still open the tab, and so do new `-productivity` links. The part once called Lawmaking is now Bills Advanced, and its Get It Done measure is the Advance Rate.

**What it uses:** Voteview roll-call records from 2018 on; Congress.gov's record of how far each sponsored bill got; GovInfo's bill status files for this Congress's bills and their cosponsors (free, no key); and, once the Center for Effective Lawmaking allows it, its Legislative Effectiveness Scores.

**What the tab shows:** the breakdown, a **Bills Advanced** card (the Center's score, waiting for its permission, and Bills Advanced as a bar against their party's typical rate), a **Working Across the Aisle** card (two bars against the typical member of their chamber), missed votes by year with any excused absences, and their sponsored and cosponsored bills.

**Each part in plain words** (the breakdown's rows: shown when a part's name is hovered, or on a phone at the top of its row once it's opened; `PART_MEANING` in `public/six-scores.js`; each section is 15 to 20 words, Dec. 28, 2026):

- **Attendance:** Measures the share of their roll-call votes they actually cast. Each 1% missed costs 5 points of this part. *Why: You can't represent anyone on a vote you skip, so missing votes means missing the job.* Example: Missing 2% of votes scores 90 on this part. Skipping a vote for a campaign trip is a missed vote.
- **Bills Advanced:** Compares how far their sponsored bills advance with the typical rate for others in their party. *Why: Writing a bill is easy. Getting it through committee and passed is the real job of a lawmaker.* Example: Bills that move through committee and get votes score well. Bills left stuck in committee do not.
- **Working Across the Aisle:** Measures how often their bills win cross-party cosponsors, and how often they cosponsor the other party's bills. *Why: Most laws need votes from both parties to pass, so working with the other side is part of the job.* Example: A Republican who cosponsors a Democrat's bill is reaching across. So is a Democrat whose bill wins a Republican cosponsor.

**How it's calculated:**

```text
Productivity = 0.30 × Attendance + 0.45 × Bills Advanced + 0.25 × Working Across the Aisle
Attendance    = 100% − 5 × (% of votes missed)                          e.g., missing 2% scores 90.0%
Bills Advanced = Advance Rate, until the Center for Effective Lawmaking allows its scores; then
                ½ × min(1, Legislative Effectiveness Score ÷ the Center's benchmark) + ½ × Advance Rate
Advance Rate   = 100% × min(1, their share of bills advanced ÷ their party's typical share in their chamber)
Working Across the Aisle = ½ × 100% × min(1, their share of bills with an other-party cosponsor ÷ typical)
                         + ½ × 100% × min(1, their share of cosponsorships on the other party's bills ÷ typical)
```

- **A part without a record drops out** and the others count more: with no cross-party record, Attendance counts 0.30 ÷ 0.75 = 40% and Bills Advanced 60%. Attendance is required.
- **Attendance only:** a grade with Attendance alone is marked "attendance only" on the tab, the home card and the Scores page, and the Rankings page ranks those apart.
- **Advanced** means reported by a committee or got further: put on a calendar, passed a chamber, or became law.
- **Working Across the Aisle** counts this Congress's bills and joint resolutions (not simple or concurrent resolutions). "Typical" is the median member of their chamber with at least 5 sponsored bills (for the first rate) or 10 cosponsorships (for the second); a member short of one is scored on the other alone. Independents count with the party they caucus with. A withdrawn cosponsorship doesn't count.
- **Party leaders** (the Speaker, the floor leaders and the whips) are left out of Working Across the Aisle and out of its typical rates: by custom they rarely sponsor or cosponsor bills, so it drops out for them rather than counting as 0. They're listed by Congress in `LEADERS` in `scripts/build-across.mjs`.
- **The Center for Effective Lawmaking's benchmark** is the score expected of a member given their seniority, majority or minority party and committee or subcommittee chairs, so a first-term member in the minority isn't held to a chair's score. It publishes after each two-year Congress ends (the 118th, 2023–24, is the latest); a member with no finished Congress would use Bills Advanced alone. It would be cited as Volden and Wiseman, with a link to thelawmakers.org.
- **Excused absences** are removed, such as a documented medical or family leave.
- **Minimums:** 50 roll-call votes for Attendance, 10 sponsored bills for Bills Advanced.
- **Not graded:** delegates (D.C., Guam, the Virgin Islands, American Samoa, the Northern Mariana Islands) and Puerto Rico's Resident Commissioner, who can't vote on most House roll calls, such as final passage.

**How often it refreshes:** since Dec. 6, 2026 the upkeep (`scripts/autopilot.mjs`) re-reads missed votes, bills advanced and working across the aisle every day (since Dec. 10, 2026; every 7 days from Dec. 6, monthly before), so a vote shows in the score within about a day. No rule or minimum changed.

**Rebuilding it:** `npm run attendance:build`, `npm run getitdone:build`, and `npm run bills:index -- --from 119 --to 119` then `npm run across:build` (writes `public/across.json`). The autopilot in `npm start` runs all of these monthly.

## THINGS STILL NOT ADDED, UPDATED, OR CALCULATED YET

- **The Center for Effective Lawmaking's scores:** its site says its content "may not be reproduced, modified, or used without CEL's express written permission", so they wait on its permission. Until then Bills Advanced is the Advance Rate alone. The Center's House, Senate and issue-area files and its state-legislature files were received Dec. 24, 2026 and read into `.local/cel/` on the owner's computer only (`scripts/import-cel.py`, `src/cel.mjs`, `npm run cel:effect`); nothing publishes or scores from them. A proposed minimum (10 sponsored bills in the 118th, the same as the Advance Rate's, so a leader who files few bills isn't scored near 0) is waiting for approval with the half-and-half rule.
- **Excused absences:** none has been reviewed yet for anyone, so every missed vote counts.
- **Bills Advanced for everyone:** read for all 497 members on Nov. 19, 2026, with typical rates for both parties in every Congress since 2017. Someone with fewer than 10 sponsored bills has no Bills Advanced part. Rerun `npm run getitdone:build` now and then to keep it current.
- **Working Across the Aisle is this Congress only:** earlier Congresses' cross-party work isn't counted yet.
- **Attendance is as of its last build:** `public/attendance.json` was built Nov. 8, 2026, so later roll calls aren't counted until `npm run attendance:build` runs again.
- **Former members running again (Dec. 18, 2026):** a candidate or member-elect who served in Congress before has their old roll calls read too, through `data/former-members.json` (site id to Bioguide ID): Luria, Carl, Allred and McAdams. No rule or minimum changed; they just have votes to count now.
- **Older votes:** roll calls are read from 2018 on. Earlier years can be added with `npm run attendance:build -- --from 2016`.
- **Committee hearing attendance** isn't counted: there's no complete public record of it. Neither is help for people back home.

## A president: Pushes on Congress (approved Dec. 22, 2026; replaces Agenda Enacted of Dec. 15, 2026)

**What it measures:** how often the president wins what they press Congress for, and how hard and how long they pressed for what they lost. It uses only formal, dated, sourced records and works the same for any president.

- **A push** is one bill or joint resolution the White House formally supported (a Statement of Administration Policy that supports it, from the American Presidency Project), or a family of bills that are the same push (`data/president-push-families.json`: the SAVE Act of 2025 and the SAVE America Act of 2026, the 2017-2020 abortion bills, the 2018 and 2019 border-wall bills). Each letter is a dated call. A simple or concurrent resolution can't become law, so it isn't a push. A push with one call counts, for wins and failures alike.
- **Weight** = 1 + min(2, months from its first to its last call ÷ 6): a push with one call weighs 1, one pressed for six months weighs 2, one pressed for a year or more weighs 3.
- **Credit:** 1 when any of its bills became law in the term; 0 when every bill is dead (its Congress ended with no law); 0.5 when a law passed part of the specific ask and the families file cites it (the border wall: the White House asked for $5.7 billion on Jan. 23, 2019, and Public Law 116-6 section 230(a)(1) gave $1.375 billion for fencing). A push whose Congress is still sitting is **pending**: it isn't called failed early and has no credit yet.
- **Push success** = Σ weight × credit ÷ Σ weight over the pushes with an outcome.
- **Productivity** = 100% × min(1, the term's push success ÷ the median of the three completed terms: Obama 2013-2017, Trump 2017-2021, Biden 2021-2025). Minimum 10 pushes with an outcome in each of the four terms.
- **Waits (never zero):** until every Congress in each term and the statements back to 2013 are read; while any push in the current term is pending (the 119th Congress ends Jan. 3, 2027, and then the pending ones are dead or law). While it waits, the tab shows the range: the score if none of the pending pushes pass, and the score leaving them out.
- **Evidence kept apart:** executive orders count as a call only if their own text asks Congress to enact a named bill or goal, and none is read in yet. Speeches (State of the Union addresses and joint sessions) are not counted until they are read for all four terms, so every term is held to the same evidence; they are listed in the review file `data/president-pushes.json` only through the letters that name each bill.
- **Same record for every term:** push success was 37.9% for Obama 2013-2017 (71 pushes), 43.1% for Trump 2017-2021 (80), 25.6% for Biden 2021-2025 (129); median 37.9%.
- **Days at personal properties are not scored.**

**Bill files and the first-term count (fixed Dec. 22, 2026):** the 2017 laws in Congress's own files record the signing as "Signed by President." (action type BecameLaw) with no "Became Public Law No." line, so 19 of them were not read as laws (13 congressional disapproval resolutions, the Tax Cuts and Jobs Act, the 2017 spending laws and others). `floorSteps` in `scripts/build-bill-index.mjs` now reads that action. Trump's first term went from 15 to 34 enacted of 84 supported bills, which also adds those laws to his Working Families First and Ideology records (`npm run bills:index -- --reparse`).

