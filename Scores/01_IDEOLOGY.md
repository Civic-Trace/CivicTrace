# 1. Ideology (a position, not a grade)

**Purpose:** where they stand from liberal to conservative, overall and by topic. Leaning one way isn't treated as good or bad, so it gets a scale instead of a letter.

**What it uses:** their votes, sponsored and cosponsored bills, official acts, dated statements, interest-group ratings, and Voteview's DW-NOMINATE score.

**What the tab shows:**

- The overall lean on a scale from −100 to +100: very liberal, liberal, moderate, conservative or very conservative.
- A lean for each category of questions, with the evidence behind it.
- Group ratings, shown in opposing pairs. Each group's name is colored by its lean: red for a group that mostly helps Republicans, blue for one that mostly helps Democrats, grey for a bipartisan one (yellow is kept for groups that call themselves libertarian). The colors are shown, not scored.
- DW-NOMINATE.
- Your Match: you pick your own sides, and it shows how close they are to you.

**How it's calculated:**

1. **Each question gets a stance.** Their actions count toward a side:
   - **Votes and cosponsorships:** 1 point each.
   - **Sponsoring a bill or an official act:** 1.5.
   - **A group rating:** up to 3.
   - **A statement:** 3 when they have no record on the question, 1 when they do.
   - **Limits:** each bill counts once. A statement is cancelled by a later vote the other way.
   - **State legislators** (since Dec. 2, 2026): bills from their state legislature count the same way once tagged by hand to the question they decide. Only votes that decide a bill count (passage, third reading, enactment, concurring, a veto override); a "no" on a motion to table or postpone, amendments and committee votes don't. Their state record is listed on the profile, with each bill that counts marked. A sitting member's state legislature record from before Congress (the 229 members added by `npm run state:service`, Dec. 6, 2026) is shown on the profile only and counts in no score: counting it would change this rule and needs approval first.
   - **Reintroduced bills (since Dec. 3, 2026):** a bill introduced again under the name of one already coded for a question gets the same side with no one reviewing (`npm run bills:auto`), in Congress and within a state. The name must be an act's own name, coded one way only, and in Congress every bill with that name must have sponsors of one party and one policy area.
   - **Stance** = (points for one side − points for the other) ÷ all points. It needs at least 3 points.
2. **Category lean** = the average of its questions' leans.
3. **Overall lean** = the average of the categories. To be placed (since Dec. 3, 2026, the owner's call), it needs stances on at least 15 questions, spread over at least 5 categories with 2 or more in each. With fewer, a lean from at least 3 categories (the old minimum) shows as provisional: the number, marked, not placed on the scale and not ranked. One answer per category was too thin to place someone.
4. **Two independent checks,** shown beside the lean but not averaged in:
   - The ratings lean: a conservative group's score counts as 2 × score − 100, a liberal group's as the reverse.
   - DW-NOMINATE × 100.

## Summary: Stance on Mainstream Issues (since Dec. 10, 2026)

A tab under "Evidence: positions and outside ratings" marks 27 issues the owner picked (15 liberal, 12 conservative; 6 added later on Dec. 10, 2026). Shown, never scored. Each reads one existing question's record with the same points (`public/mainstream-issues.js`):

- **Supports / Opposes:** at least 3 points (the question minimum) and a stance of at least 0.2 toward one side. Shown dark green / dark red.
- **Leans supports / Leans opposes** (approved Dec. 10, 2026): under 3 points, more on one side. Shown light green / light red.
- **Mixed record:** a stance between −0.2 and +0.2.
- **No evidence yet:** nothing on record. Never shown as opposes.
- **Not tracked yet:** no question covers the issue (Cancel Student Debt, Recognize Gaza Genocide, Ban Transgenderism in Sports, Deport All Undocumented Immigrants, Require Ten Commandments displays in schools, Eliminate Tax on Tips and Overtime).
- **Narrowed issues:** Arms Embargo on Israel counts only the bills on arms for Israel in "arms sales to countries accused of human rights abuses"; End Citizens United counts only the constitutional amendments on campaign money in "a limit on how much one donor can give". Expand the Court counts only the bills on the number of Supreme Court seats in "more seats and term limits for justices" (not the term-limit bills); Ban on Semi-Automatic Weapons counts only the bans on semiautomatic or assault weapons in "ban assault weapons or buy them back" (not magazine limits, buybacks or taxes); National concealed carry counts only the concealed-carry reciprocity bills in "Should buying a gun come with more restrictions?". Their bill lists are written to `public/mainstream-issues.json` by `scripts/build-question-record.mjs`.
- **Closest-question issues:** Wealth Tax for Billionaires reads "taxes on the wealthy go up"; Raise Minimum Wage $15+ reads "minimum wage go up" (the $15 level isn't checked); Federalize Voter ID law reads "voters have to show a photo ID"; Federally legalize Marijuana reads "Should marijuana be legal?" (medical-marijuana and decriminalization bills count too); More Drilling and "Energy Dominance" reads "expand offshore oil drilling".
- **Known limit:** a vote on a package bill counts on each question it's coded to. Example: Sanders voted no on the 2024 Ukraine-Israel-Taiwan package over the Israel aid, which counts 1 point toward "Stop U.S. aid to Ukraine" (he still shows Opposes, 1 point to 3).

## THINGS STILL NOT ADDED, UPDATED, OR CALCULATED YET

- **Statements for most people:** 61 people have tagged statements. The 500-plus basic profiles are placed from their votes, sponsorships, group ratings and DW-NOMINATE, without what they've said.
- **38 of the 58 rating groups aren't read yet:**
  - 9 need a reader built (among them NTU, CWA, Common Cause and ADA).
  - 6 sites turn automated reading away (among them NFIB, the AFL-CIO and NRDC).
  - 4 post their scorecards only as images, and 3 are out of date.
  - 10 publish no scorecard.
  - The ACLU's and HRC's need their permission.
  - Giffords rates only state lawmakers; the Chamber of Commerce's wasn't found; the NRA's has no list; and one can't be read.
- **The four issues added Nov. 14, 2026** (civil liberties, criminal justice, housing, and Social Security and Medicare) count sponsorships only:
  - no roll-call votes on them yet;
  - no conservative-side housing bill yet;
  - few profiled sponsors on the Social Security bills.
- **Decisions waiting:**
  - the smallest record that gets a position bar (one action or statement for now);
  - a review of the liberal and conservative marks on the key votes;
  - whether the Republican Liberty Caucus counts as libertarian (yellow). No group is yellow yet.
- **Video and audio** (debates, interviews) aren't read for statements. This is on hold.

**How often new bills are read (since Dec. 6, 2026):** the upkeep re-reads the current Congress's bills, codes reintroduced ones and rebuilds the question record every day (since Dec. 10, 2026; every 7 days from Dec. 6, once a quarter before). No rule or minimum changed.

## Ratings read through a browser

Groups that `npm run ratings:collect` can't read (no reader yet, or the site turns scripts away) can be read by the ratings-finder plugin (`plugins/ratings-finder`) in the browser on the owner's Mac and added with `npm run ratings:import`. The rules: the group's own public page only; the newest year it names; ratings kept as the group gives them, with year and link; a member the page lists without a score is left out, never counted as 0; a group on the permission list or behind a bot check is never read; a picture is read only once the owner has checked the names and scores; a file with fewer than 20 usable rows is refused. Ratings never enter a grade.

## A president (approved Dec. 15, 2026)

- A signature on a bill with an alignment code counts like a Yea; a veto counts like a Nay (1 point each, one per bill).
- A White House formal position (statement of administration policy) counts at half weight, one credit per question, side and Congress (the latest), so repeated statements do not stack.
- Executive orders count once their codes are approved (code-executive-orders skill).
- The usual minimum applies: 3 points to place a question, 15 questions across 5 categories to grade.
