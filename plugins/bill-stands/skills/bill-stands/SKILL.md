---
name: bill-stands
description: Research which PACs and rating groups support or oppose the bills CivicTrace follows, from each group's own statements, and file them on the bill pages. Use when asked which groups back or oppose a bill, to fill "Who took a side", or on the schedule.
---

# Bill stands

The bill pages list "Who took a side": groups that supported or opposed a bill, each with a quote, link and date. Only 9 of 207 bills had any when this plugin was written. This skill researches the rest. `scripts/bill-stands.mjs` checks every finding and files the clear-cut ones by rule (Rule 1). Nothing here changes a score; a stand shows beside the bill and is never a vote.

**A stand is the group's own words about this bill.** Lobbying, donations, a sponsor's funders, a scorecard that doesn't name the bill, and a news story guessing at a view are not stands. A client that lobbied on a bill is only a name to look for.

## Run it

1. Merge origin/main. Run `node scripts/bill-stands.mjs --targets --limit 5`. It prints the next bills (those with saved roll calls or lobbying and the fewest groups filed; bills searched in the last 90 days are skipped), the groups on file with nothing for that bill, and the top lobbying clients (names to look for). If the owner names a bill, group or issue, do that instead.
2. For each bill, search for a group's own page about THIS bill. Order of work:
   - The group's own site: key-vote alerts and letters (Chamber `uschamber.com` letters, Heritage Action, AFL-CIO, NFIB, Club for Growth, LCV, NRA-ILA, Americans for Prosperity, NAR, ABA, AHA, AMA), scorecard "key vote" pages, press releases, testimony to a committee (congress.gov hearings). Search "<group> <bill number or title>" and open the page; never judge from a snippet.
   - Gov Relations `who_lobbies_on_bill` and Poliscope `get_bill_lobbying` give the clients that lobbied on it. Use them to pick groups to look for. Do not call the result a side.
   - Congress.gov/GovInfo for committee hearing witness statements by a group.
   - Primary page over news. A news article quoting the group is allowed only when the group's own page is not reachable; say so in `why` and mark `kind:"statement"`.
3. Never work around a paywall, a bot check or a login. A page you cannot read is "not read", not "no stand". Do not use groups that need permission (see the ratings-finder list).
4. For each stand write one object, taking the quote word for word (6 to 45 words) and writing `why` in your own words (one sentence, 240 characters or fewer):
   `{"bill":"119-hr-1","group":"nar","side":"support","kind":"press-release","date":"2025-07-07","ref":"One Big Beautiful Bill Act","title":"<the page's own title>","quote":"<exact words from the page>","why":"<our words>","url":"<the page>"}`
   - `group` is a key on file (the ones `--targets` lists, or `public/group-ratings.json`). A group that is not on file: still write it with its name in `group`; it will wait for the owner to add it.
   - `side` is `support` or `oppose`. A group that backs part and opposes part is not filed: put it in the report.
   - `ref` is how the source writes the bill: its number ("H.R. 1") or its title. The quote or the page title must contain it.
   - `kind` is `letter`, `key-vote-alert`, `press-release`, `testimony`, `statement` or `scorecard` (the group's own words), or `coalition-letter` (a letter many groups signed; it waits for a person).
   - `date` is the date on the page, YYYY-MM-DD. A statement about an earlier Congress's bill with the same number is not this bill.
5. Save `.local/bill-stands.json` as `{"run":"<date>","searched":["<every bill you searched>"],"stands":[…]}`. List every bill you searched, even with nothing found. Run `node scripts/bill-stands.mjs --dry-run` and read what waits and why; fix the file, never the checks. Then run `node scripts/bill-stands.mjs`. It adds the filed stands to `public/research.json` (billIndex[].groups), logs the searches in `data/bill-stands-log.json` and queues the rest in `data/bill-stands-queue.json`.
6. Run `npm test`. On "# fail 0", commit `public/research.json`, `data/bill-stands-log.json` and `data/bill-stands-queue.json` and push your branch. Never open a pull request. Do not add anything to `data/site-updates.md`.
7. Report in plain English: bills searched, stands filed (group, bill, side, the quote, link, date), what waits and why, and which bills had nothing found ("not found in what was searched"; never "no group took a side"). Then give the compare link and say "Create pull request → Merge pull request → Confirm merge", and on the Mac: Window 2: `git pull --no-rebase --no-edit --autostash`; only a browser refresh (public/ changed).

## Rules (Rule 1, the script enforces them)

- Filed by itself only when: the group is on file; the source is the group's own statement; the quote or the page title names this bill by number (H.R. 1 is not H.R. 12) or title; the date is in the bill's Congress; the link is https; the group has no other side on this bill and no disagreeing saved roll call position.
- Everything else waits in the queue: coalition letters, unknown groups, conflicts, dates outside the Congress. A person decides; never override.
- Unknown is not none: a bill searched with nothing found is logged "searched", never "no group took a side". A group missing from a bill's list has not been read, not stayed silent.
- A stand is association with a bill, not a cause of any vote. Never say a donation or lobbying produced a position.
- Matching names is the trap: same-named groups and state affiliates (a state chamber of commerce is not the U.S. Chamber), a group's PAC versus the group itself, and old and new bills with the same number. Use only the national group's own page.
- Never change a score, a formula or a minimum. Promoting a stand to a roll-call position (research.json groupPos) is the owner's call; do not do it from here.

## A group that isn't on file (since Jan. 1, 2027)
When a group's own statement is clear but the group isn't on the site, don't drop it: list it (group, bill, link, what was read) for the owner, and once the owner says to add it, run `node scripts/add-group.mjs` (its header says how) before filing the stand. It finds the PAC, stops on PAC names it would miss, writes the record, description, lean and money history, and prints what still needs a person. Note sites that refused an automated read in the report so the next run doesn't retry them; never work around a block.
