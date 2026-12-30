// The upkeep that used to wait for someone to type a command (since Nov. 29, 2026): npm start (scripts/local.mjs) checks
// every hour and runs whatever is due, one job after another, in the order the README's upkeep list gives. Grades are
// figured from the files these write each time a profile opens, so they follow on their own. The conflicts (daily) and
// the promise finder (weekly) run apart, in scripts/local.mjs.
//   when    day: once each calendar day (the Mac's clock) · month: once each calendar month, from the 1st · quarter: once after each lobbying deadline (from Jan. 21,
//           Apr. 21, Jul. 21, Oct. 21) · year: once each January · election-december: from Dec. 1 or 15 of an
//           election year · new-congress: from Jan. 3 of an odd year · days:N: every N days · week: each week from
//           its weekday (day, 1 = Monday) at its hour (hour, default 7 AM)
//   steps   the scripts to run, in order, each [script, ...arguments] (or a function of the date that gives them)
//   until   a date (YYYY-MM-DD) from which the job is no longer due (since Dec. 10, 2026)
//   needs   an environment variable (a key in .dev.vars) without which the job is skipped, not failed (since Dec. 10, 2026)
//   wait    minutes to wait first when an FEC job ran just before it in the same run (the FEC's hourly allowance)
//   hours   how long a step may run before it's stopped (it picks up where it left off next time)
// A job whose script is already running (started by hand in another window) is left for the next day, never run twice.
// What a job can't do on its own becomes a reminder: printed, kept in .local/reminders.json, and on a Mac shown as a
// notification (at most once a day each): a job that failed twice in a row, a one-time setup it needs, and, unless
// AUTO_PUSH=true, data changed here that isn't on the live site yet. With AUTO_PUSH=true (in .dev.vars) it commits the
// changed data and public files every 4 hours (and right after a job runs), pulls, and pushes them itself.
import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {congressOn} from './build-across.mjs';

export const STATE='.local/autopilot.json',REMINDERS='.local/reminders.json',TIMES='.local/job-times.jsonl';
// The jobs failing right now, with the end of each one's output (since Dec. 9, 2026): in data/ so AUTO_PUSH takes it to
// GitHub, where the daily auto-fix task reads it. Only jobs that are failing are listed; a job that succeeds is taken off.
export const FAILURES='data/autopilot-failures.json';
const FEC=new Set(['corporate-pacs','superpac-races','outside','money','bundled','campaign-sites','legal','pac-types','pac-lines','campaign-pacs']);
export const JOBS=[
  // How often (since Dec. 10, 2026, the owner's call): daily wherever the source can change daily, otherwise as soon as
  // the source publishes. Daily: Voteview's roll calls, Congress.gov and GovInfo's bill files, press releases and posts,
  // fact-checks, Senate reports, the FEC's independent-expenditure file and API totals (about 90 calls), the FEC's
  // enforcement search and the ethics committees (about one call a last name, under the key's 1,000 an hour), and the
  // 2028 news. Weekly: the FEC's big bulk files (corporate PACs, group lean; the FEC says its files update "daily to
  // weekly", and this one runs up to 10 hours) and LegiScan, which rebuilds its datasets on Sunday mornings (so Monday).
  // Monthly: the IRS's 990 batches, interest-group scorecards (published at different times of year), and the monthly
  // grade log. Quarterly: lobbying, from the day after each deadline. The daily ones come first, so a long FEC job never
  // holds them up.
  {key:'attendance',when:'day',what:'Productivity: missed votes',steps:[['scripts/build-attendance.mjs']]},
  {key:'get-it-done',when:'day',what:'Productivity: bills advanced',steps:[['scripts/build-get-it-done.mjs']]},
  // This Congress's bills read again, then who worked across the aisle on them.
  {key:'across',when:'day',what:'Productivity: working across the aisle',hours:2,
    steps:now=>{const c=String(congressOn(now));return [['scripts/build-bill-index.mjs','--from',c,'--to',c],['scripts/build-across.mjs','--congress',c]];}},
  // and since Dec. 3, 2026 the statements the rules make sure are tagged with no one reviewing (npm run statements:auto).
  {key:'statements-export',when:'day',what:'press releases and posts, and the campaign promises tagged automatically',steps:[['scripts/export-statements.mjs'],['scripts/auto-statements.mjs'],['scripts/apply-interviews.mjs'],['scripts/question-statements.mjs'],['scripts/build-promises.mjs']]},
  // The Trustworthy tab's Top 3 issues they talk about, from what the refresh read of their speeches and posts (since Dec. 8, 2026).
  // Since Dec. 8, 2026: members' press releases and newsletters from America's Political Pulse (needs PULSE_KEY in .dev.vars),
  // saved as issue counts for the Top 3 just below. Its own job, so the Top 3 is still rebuilt when this one can't run.
  {key:'pulse-congress',when:'day',what:'Trustworthy: press releases and newsletters for the top 3 issues (America\'s Political Pulse)',hours:2,steps:[['scripts/pulse-congress.mjs']]},
  {key:'top-issues',when:'day',what:'Trustworthy: the top 3 issues each person talks about',steps:[['scripts/top-issues.mjs']]},
  // Claude reads the new speeches, releases and posts for pledges (since Dec. 6, 2026): they pass the same checks and, since Dec. 18, 2026 (the owner's call), are approved with no one reviewing (the --approve step just after it). Needs ANTHROPIC_API_KEY in .dev.vars.
  {key:'promise-finder',when:'day',what:'Trustworthy: pledges Claude finds in new speeches and press releases, queued for review',steps:[['scripts/find-promises-ai.mjs'],['scripts/promise-extractions.mjs','--approve'],['scripts/question-statements.mjs'],['scripts/build-promises.mjs']]},
  // Fact-checks of what they said, for Trustworthy's Truthful Statements (since Dec. 2, 2026).
  {key:'truth',when:'day',what:'Trustworthy: fact-checked claims, and vote claims decided automatically',steps:[['scripts/export-truth.mjs'],['scripts/find-record-claims.mjs'],['scripts/check-vote-claims.mjs'],['scripts/auto-vote-claims.mjs'],['scripts/build-truth.mjs']]},
  // Since Dec. 3, 2026 a bill introduced again under the name of one already coded gets its side with no one reviewing.
  {key:'bills',when:'day',what:'Ideology and Working Families First: new bills on the questions, reintroduced ones coded automatically',hours:4,steps:now=>{const c=String(congressOn(now));return [['scripts/build-bill-index.mjs','--from',c,'--to',c],['scripts/auto-bill-coding.mjs'],['scripts/build-question-record.mjs'],['scripts/build-promises.mjs'],['scripts/build-bill-issues.mjs']];}},
  // Since Dec. 18, 2026 (the owner's call): the candidate bills for each alignment question (npm run bills:candidates), from the bill
  // index the job above just rebuilt. Writes only .local/question-candidates/, for whoever codes the next bills by hand.
  {key:'question-candidates',when:'week',day:1,hour:7,what:'Ideology: candidate bills for each alignment question, for coding',steps:[['scripts/question-bills.mjs']]},
  // Added Dec. 10, 2026 (the owner's call): jobs that waited for someone to type them. The Legislation tab's issue tags
  // (bills:issues) are rebuilt as the last step of the bills job above, since its automatic coding can add a bill.
  // The Congressional Record's floor speeches (GovInfo, no key), every day Congress meets: the days not read yet.
  {key:'floor-record',when:'day',what:'Trustworthy and Ideology: floor speeches from the Congressional Record',hours:3,steps:[['scripts/collect-record.mjs']]},
  // Party splits and each member's position on the saved roll calls (Voteview and the House Clerk, no key): seconds when
  // nothing is new; matters after a roll call is added and when new members take their seats.
  {key:'vote-positions',when:'day',what:'party splits and members\' positions on the saved roll calls',steps:[['scripts/build-vote-party.mjs'],['scripts/fill-vote-positions.mjs']]},
  // The members-elect and the House's 435 seats (Wikipedia and the FEC's bulk files, no key), daily until the new House
  // sits on Jan. 3, 2027, when the new-congress job takes over. A race on data/members-elect-skip.json still waits there.
  {key:'members-elect',when:'day',until:'2027-01-03',what:'House members-elect and who won each seat',steps:[['scripts/build-members-elect.mjs'],['scripts/build-house-seats.mjs']]},
  // Since Dec. 22, 2026: the House and Senate lists against the official roster, daily. It only lists what is out of date (data/roster-changes.json,
  // printed in the job's log) for the owner to look over; add '--apply' to its steps to have the lists rebuilt automatically.
  {key:'roster',when:'day',what:'House and Senate lists: members who joined, moved or left mid-term (list only)',steps:[['scripts/roster-changes.mjs']]},
  // Who sponsored and cosponsored the bills on file (Congress.gov, CONGRESS_API_KEY): members sign on every week.
  {key:'cosponsors',when:'week',day:1,hour:7,what:'Working Families First: sponsors and cosponsors of the bills on file',steps:[['scripts/fill-bill-cosponsors.mjs']]},
  // New 2028 launches, exploratory committees, retirements and challengers (since Dec. 9, 2026): Claude searches the news
  // (needs ANTHROPIC_API_KEY in .dev.vars) and each item, with its dated link, waits in data/race-2028-queue.json for review.
  // New legislation (since Dec. 9, 2026; daily since Dec. 10): this Congress's bills read again, then the bills that
  // became law or had a roll call since the last scan and aren't on the Legislation tab, including ones renamed when their text was
  // replaced (like BAAJA). Since Dec. 24, 2026 (Rule 3) a law goes on the tab by itself; bills still moving and new roll calls wait in
  // data/legislation-queue.json for review (npm run bills:scan -- --list). No key needed.
  {key:'new-legislation',when:'day',what:'Legislation: new laws added to the Legislation tab; moving bills and roll calls queued for review',hours:2,
    steps:now=>{const c=String(congressOn(now));return [['scripts/build-bill-index.mjs','--from',c,'--to',c],['scripts/scan-legislation.mjs']];}},
  // Roll calls on the bills the Legislation tab lists (since Dec. 24, 2026): who voted Yea or Nay, from the House Clerk and Voteview (no key),
  // and which bills passed by voice vote. Shown on the tab only (public/law-votes.json); never counted toward a score.
  {key:'law-votes',when:'day',what:'Legislation: roll calls and voice votes on the listed bills',hours:2,steps:[['scripts/build-law-votes.mjs']]},
  // The president's record, as often as each source publishes (since Dec. 10, 2026, the owner's call: daily wherever the
  // source allows). Laws, vetoes and orders: GovInfo's bill files and the Federal Register both update every weekday;
  // signed or vetoed scored bills count for Working Families First, the rest is saved for review (scripts/exec-actions.mjs).
  {key:'exec-actions',when:'days:1',what:'President: laws signed, vetoes and executive orders',hours:2,
    // From the 113th (the comparison terms for Productivity, from Jan. 2013) on: older Congresses are read once and kept, only the current one again.
    steps:now=>{const c=String(congressOn(now));return [['scripts/build-bill-index.mjs','--from','113','--to',c],['scripts/exec-actions.mjs']];}},
  // The White House's formal positions on bills (Statements of Administration Policy), saved only until their weight is approved.
  {key:'exec-statements',when:'days:1',what:'President: the White House\'s formal positions on bills',hours:4,steps:[['scripts/exec-statements.mjs'],['scripts/exec-actions.mjs','--rebuild-public']]},
  // The president's trades: Disclosed Capitol's dataset of OGE reports is rebuilt nightly.
  {key:'exec-trades',when:'days:1',what:'President: stock trades from OGE reports',steps:[['scripts/build-exec-trades.mjs']]},
  // The president's holdings and gifts from the OGE report text on file (data/oge-text/): quick, local, and unchanged until a new
  // year's report is read: scripts/oge-report.mjs downloads a new annual report and reads it with Tesseract (on the owner's Mac).
  {key:'exec-oge-reports',when:'days:1',what:'President: holdings and gifts from the OGE 278e text on file',steps:[['scripts/oge-report.mjs'],['scripts/build-exec-holdings.mjs'],['scripts/build-exec-gifts.mjs']],hours:3},
  // PolitiFact's promise trackers change whenever a promise is re-rated; two pages a day.
  {key:'president-money',when:'days:7',what:'President: campaign money by cycle, for Big Money Independence',hours:6,steps:[['scripts/president-money.mjs']]},
  {key:'trackers',when:'days:1',what:'Trustworthy: the president\'s PolitiFact promise-tracker counts',steps:[['scripts/refresh-trackers.mjs']]},
  // Court dockets naming the president (CourtListener, daily; needs COURTLISTENER_API_TOKEN) and the yearly OGE 278e
  // (looked for daily in May and June, monthly otherwise). Saved as leads for review.
  {key:'president-legal',when:'days:1',what:'President: new court dockets and OGE reports, saved for review',steps:[['scripts/president-legal.mjs']]},
  {key:'race-2028-scan',when:'day',what:'2028 race: new launches, exploratory committees, retirements and challengers, queued for review',steps:[['scripts/scan-2028.mjs']]},
  // The Senate's disclosure site can't be read by the refresh: a batch of 30 pages a day, imported after.
  {key:'senate-reports',when:'day',what:'Senate annual and trade reports',hours:3,steps:[['scripts/efd-browser.mjs','--batch','30','--import']]},
  // Who has no financial disclosure read, and why (scanned image, text the refresh hasn't read, backlog, not filed). The scanned
  // ones are read by the disclosure-reader plugin; this only keeps the list and the reasons current.
  {key:'disclosure-gaps',when:'days:7',what:'Ethics: which disclosures are unread and why',hours:1,steps:[['scripts/disclosure-gaps.mjs']]},
  {key:'corporate-pacs',when:'days:7',what:'PAC checks, trackers and seating charts (FEC bulk files)',hours:10,steps:[['scripts/build-corporate-pacs.mjs'],['scripts/build-business-donors.mjs'],['scripts/build-lobbied-bills.mjs','--offline']]},
  // Since Dec. 28, 2026: every company PAC check since each corporate-PAC pledge, for the pledge check on the profiles (FEC bulk
  // files, no key; the current cycle's are fetched again after a week, the older ones kept).
  {key:'pledge-checks',when:'days:7',what:'Corporate-PAC pledges: every company PAC check since each pledge (FEC bulk files)',hours:2,steps:[['scripts/pledge-corporate-checks.mjs']]},
  // Since Dec. 22, 2026: the sides business funders are inferred to take on votes with no stated position (from their own sourced
  // record on the same question), written into research.json, then every profile's funders rebuilt from them.
  {key:'infer-positions',when:'days:7',what:'Corporation Compromised: inferred funder positions',hours:1,steps:[['scripts/infer-positions.mjs','--write'],['scripts/build-funders.mjs']]},
  // Since Dec. 16, 2026: where each member's individual donors work, from the FEC's itemized gifts file (no key; streamed).
  {key:'employers',when:'days:7',what:'Top 3 donors: where each campaign\'s individual donors work (FEC bulk file)',hours:4,steps:[['scripts/build-employers.mjs']]},
  {key:'employer-industries',when:'days:30',needs:'SEC_CONTACT',what:'Hover cards: the industry of donors\' employers that file with the SEC',hours:1,steps:[['scripts/employer-industries.mjs']]},
  // Since Dec. 18, 2026: every PAC's checks over the last 5 years and the career, for Top 3 donors' time switch (FEC bulk files, no key).
  {key:'donor-periods',when:'days:7',what:'Top 3 donors: the last 5 years and career totals (FEC bulk files)',hours:1,steps:[['scripts/build-donor-periods.mjs']]},
  // Since Dec. 18, 2026: the money map's time switch (the last 5 years and the career), from the FEC's candidate summary files (small, no key).
  {key:'money-periods',when:'days:7',what:'Money map: the last 5 years and career totals (FEC candidate summary files)',hours:1,steps:[['scripts/build-money-periods.mjs']]},
  {key:'groups-lean',when:'days:7',what:'which way each group leans',steps:[['scripts/build-group-lean.mjs']]},
  // Since Dec. 18, 2026: which party each PAC mainly gives to, for the line under its name on the hover card. Monthly: gifts change slowly.
  {key:'pacs-lean',when:'days:30',what:'which party each PAC mainly gives to (FEC bulk files)',hours:2,steps:[['scripts/build-pac-lean.mjs']]},
  {key:'superpac-races',when:'day',what:'super PAC spending for and against each candidate',hours:4,steps:[['scripts/build-super-pac-races.mjs']]},
  {key:'outside',when:'day',what:'outside spending on the profiles',hours:4,steps:[['scripts/build-outside-spending.mjs']]},
  {key:'state-export',when:'week',day:1,hour:7,what:'who served in a state legislature, and their records, for tagging and the profiles',hours:8,steps:[['scripts/state-service.mjs','--wikidata'],['scripts/export-state-records.mjs','--legiscan'],['scripts/auto-bill-coding.mjs'],['scripts/state-acts.mjs'],
    // Since Dec. 10, 2026: which groups were for and against each state bill (Iowa, Maryland), then those bills scored.
    ['scripts/collect-state-positions.mjs','--state','IA'],['scripts/collect-state-positions.mjs','--state','MD'],['scripts/build-state-pvp.mjs']]},
  // Since Dec. 16, 2026: state legislature records read straight from Open States (needs its free key), for the people the weekly
  // export doesn't cover: up to 40 a day, 450 requests at most, each person's record at most every 30 days.
  {key:'state-openstates',when:'day',needs:'OPENSTATES_API_KEY',what:'Before Congress: state legislature bills read from Open States',hours:3,steps:[['scripts/openstates-records.mjs']]},
  {key:'money',when:'day',what:'campaign totals (FEC)',wait:60,hours:4,steps:[['scripts/update-campaign-money.mjs']]},
  // The legal record checked automatically (since Dec. 3, 2026), an hour after the FEC money job: no case in the ethics committees' or the FEC's records.
  {key:'legal',when:'day',what:'Ethics: legal records checked automatically (ethics committees, FEC enforcement)',hours:2,wait:60,steps:[['scripts/legal-check.mjs']]},
  // Split off Dec. 18, 2026 (the owner's call): the gifts groups forward took 7 hours on average and 7 of 10 runs hit the
  // 12-hour limit and lost everything. It now saves after each person, reads only this cycle and the one before it (closed
  // cycles once a month), and runs weekly: forwarded gifts only change when new FEC reports come in.
  {key:'bundled',when:'week',day:2,hour:7,what:'money routed through groups (FEC)',wait:60,hours:12,steps:[['scripts/build-bundled.mjs']]},
  // Blind trusts and stock holdings the annual reports make sure (since Dec. 3, 2026), from the reports the refresh read.
  // The 2028 presidential race page's Filed column, from the FEC's candidate totals (since Dec. 9, 2026; needs FEC_API_KEY).
  {key:'race-2028',when:'day',what:'2028 race: who has filed to run for president (FEC)',steps:[['scripts/build-race-2028.mjs']]},
  {key:'holdings',when:'day',what:'Ethics: blind trusts and stock holdings set from the annual reports',steps:[['scripts/review-holdings.mjs','--auto']]},
  // Since Dec. 18, 2026 (the owner's call): the interview answers' review queue is checked every day (npm run interviews:check): a bad
  // entry fails the job, so it shows as a reminder and in data/autopilot-failures.json instead of sitting there unseen.
  {key:'interviews-check',when:'day',what:'Ideology: the interview answers queue checked for bad entries',steps:[['scripts/interview-queue.mjs']]},
  // Since Dec. 20, 2026: the bundled snapshot every install loads on start (data/seed/, scripts/export-seed.mjs), so a copy
  // opened for the first time shows its records at once instead of filling over a day. After the daily jobs above, and only
  // on the computer that publishes the site (AUTO_PUSH=true); the live-site push takes it to GitHub with the rest of data/.
  {key:'seed',when:'day',what:'the bundled snapshot new copies of the site open with (data/seed/)',steps:[['scripts/export-seed.mjs','--publishing']]},
  // Since Dec. 23, 2026: which numbers pages show changed with the day's new records, for the red dots (public/changes.js). After the seed job, which saves the campaign totals it reads.
  {key:'changes',when:'day',hours:1,what:'red dots: which shown numbers changed (scores, campaign totals, ratings, trades, trackers)',steps:[['scripts/build-changes.mjs']]},
  // Since Dec. 16, 2026 (the owner's call): the hosted copy on Cloudflare is only as fresh as its last upload, so each day, after
  // the daily jobs above, the tests run, every /api answer is saved again and the site is uploaded (npm run deploy:saved). Needs
  // `npx wrangler login` done once on this computer. A failed test stops the upload, and the site keeps yesterday's copy.
  // Daily (weekly Dec. 26, 2026; daily since Dec. 30, 2026, the owner's call): the PAC lines of every profile under the 80% bar, read from the FEC's processed
  // reports (the FEC takes a few weeks to process a filing, so a profile can need several passes), then each group's PAC gifts rebuilt
  // from them. A profile already at 80% is skipped, so a pass with nothing to read costs no calls. Needs FEC_API_KEY.
  {key:'pac-lines',when:'day',needs:'FEC_API_KEY',what:'Big Money Independence: PAC lines for the profiles under 80% read, and the funders rebuilt',wait:60,hours:4,steps:[['scripts/fill-pac-lines.mjs'],['scripts/build-funders.mjs']]},
  // Daily (since Dec. 30, 2026, the owner's call): PAC money by type for members whose campaign committee became a PAC (data/converted-committees.json),
  // read from the committee's campaign-period filed reports, only when every report's checks add up to its PAC total; the kinds reach
  // public/corporate-pacs.json with the weekly corporate-pacs run. A read that hasn't changed costs one FEC call a member. Needs FEC_API_KEY.
  {key:'campaign-pacs',when:'day',needs:'FEC_API_KEY',what:'Big Money Independence: PAC money by type for members whose campaign committee became a PAC',hours:2,steps:[['scripts/campaign-period-pacs.mjs']]},
  {key:'deploy-saved',when:'day',what:'the hosted copy of the site on Cloudflare (tests, saved answers, upload)',hours:2,steps:[['scripts/deploy-saved.mjs']]},
  // Each PAC's FEC ID and type (shown only; since Dec. 10, 2026), an hour after another FEC job.
  {key:'pac-types',when:'month',what:'each PAC\'s FEC committee ID and type',wait:60,hours:2,steps:[['scripts/build-pac-types.mjs']]},
  // What each member's Big Money Independence grade waits on, from npm start's own records, saved to data/bmi-coverage.json
  // (since Dec. 10, 2026); before the monthly coverage count, which reads it.
  {key:'trackaipac-check',when:'month',what:'cross-check of pro-Israel lobby career totals against TrackAIPAC',steps:[['scripts/check-trackaipac.mjs']]},
  // Since Dec. 18, 2026 (the owner's call): a free-licensed Wikipedia photo for whoever still shows initials (npm run portraits:fetch; no key).
  // It saves the photo and its credit only; the cut-out the site shows still comes from scripts/build-portraits.py (the Mac's .local/pv).
  {key:'portraits-fetch',when:'month',what:'portraits: free-licensed photos for people still on initials (Wikipedia and Wikimedia Commons)',hours:2,steps:[['scripts/fetch-portrait-photos.mjs']]},
  // Since Dec. 23, 2026 (the owner's call): the cut-out portraits are rebuilt each Monday, so a new official portrait (the House
  // members-elect once they sit on Jan. 3, 2027) shows within a week of unitedstates/images adding it. Needs the Mac's .local/pv Python.
  {key:'portraits-build',when:'week',day:1,hour:8,what:'portraits: cut-outs rebuilt, so new official portraits and fetched free photos show',hours:2,steps:[['scripts/build-portraits.mjs']]},
  {key:'bmi-why',when:'month',what:'Big Money Independence: what each member\'s grade waits on',steps:[['scripts/bmi-coverage.mjs','--save']]},
  // Since Dec. 24, 2026: each member's Big Money Independence grade itself, read from the Rankings page in a headless browser, so the Parties page can average it.
  {key:'bmi-scores',when:'month',what:'Big Money Independence: each member\'s grade, for the Parties page',steps:[['scripts/bmi-scores.mjs']]},
  {key:'scores-monthly',when:'month',what:'the monthly grade log, and who has each grade yet',steps:[['scripts/scores-monthly.mjs'],['scripts/integrity-preview-monthly.mjs'],['scripts/score-coverage.mjs']]},
  // Since Dec. 24, 2026: the Parties page (#parties). Gender, birth dates and caucus come from the public congress-legislators file, then
  // the party averages are worked out from the records the site already has (scores come from scores-monthly just above).
  {key:'party-compare',when:'month',what:'the Parties page: Democrats and Republicans side by side',steps:[['scripts/member-bio.mjs'],['scripts/party-compare.mjs']]},
  // Quarterly, after the lobbying deadlines; 990s monthly, as the IRS posts them.
  {key:'lobbying',when:'quarter',what:'Working Families First: bills their donors lobbied on',hours:4,steps:[['scripts/build-lobbied-bills.mjs']]},
  {key:'nonprofits',when:'month',what:'nonprofits\' 990 filings',hours:4,steps:[['scripts/build-990.mjs']]},
  // Scorecards monthly (each group publishes on its own schedule); yearly, and around elections and a new Congress.
  {key:'ratings',when:'month',what:'Ideology: interest-group scorecards',hours:4,steps:[['scripts/collect-ratings.mjs']]},
  // What each group's scorecard pages serve, plain and in a headless browser (since Dec. 10, 2026), so a reader can be
  // written or fixed when a page changes. Nothing is scored from these; the browser needs Playwright, as the Senate reports do.
  // Fetches the scorecard files that are PDFs or pictures (NSSF, NETWORK, Defenders) and reads the ones with real text; then keeps those read from their own text (source:pdf). A real picture read by `npm run ratings:ai` is never kept by itself: it waits for you to set confirmed:true.
  {key:'ratings-pictures',when:'month',what:'Ideology: scorecard files that are pictures or PDFs, fetched and read',hours:2,steps:[['scripts/ratings-pictures.mjs'],['scripts/ratings-lugar.mjs'],['scripts/ratings-afa.mjs'],['scripts/ratings-import.mjs','.local/ratings-pulled/nssf.json','.local/ratings-pulled/network.json','.local/ratings-pulled/lugar.json','.local/ratings-pulled/ncpssm.json','.local/ratings-pulled/nfib.json','.local/ratings-pulled/afa.json']]},
  {key:'ratings-pages',when:'month',what:'Ideology: what the scorecard pages serve, for writing their readers',hours:3,steps:[['scripts/ratings-probe.mjs'],['scripts/ratings-browse.mjs']]},
  // Statement–action consistency (since Dec. 10, 2026): the next 20 statement and action pairs read by the model, at the
  // confidence and margin already set (scripts/consistency/cli.py), then the profiles' file. Uses the owner's OpenAI key,
  // so it runs only when OPENAI_API_KEY is in .dev.vars, and is skipped quietly otherwise.
  {key:'consistency',when:'week',day:3,hour:7,needs:'OPENAI_API_KEY',what:'statement–action consistency on the profiles',steps:[['scripts/consistency.mjs','prepare'],['scripts/consistency.mjs','run'],['scripts/consistency.mjs','export']]},
  // Confirmed Bluesky accounts (no key; since Dec. 10, 2026): accounts change rarely. Only ones linked from their own
  // website are saved; a verified badge with a matching name can be a namesake, so it's listed, not saved.
  {key:'bluesky',when:'quarter',what:'confirmed Bluesky accounts',steps:[['scripts/find-bluesky.mjs','--write','--linked-only']]},
  // Every election's tracker cards on the Super PACs page, 2018 on, from fresh FEC bulk files (since Dec. 10, 2026): the
  // current cycle is rebuilt weekly inside corporate-pacs; the past ones change only as the FEC finishes processing and
  // publishes official results, so once each January (and once now, when this job is first seen). Several GB.
  {key:'superpacs-history',when:'year',what:'the Super PACs page\'s tracker cards for every election since 2018',hours:8,steps:[['scripts/build-midterm-trackers.mjs','--refresh']]},
  // The gap check (Dec. 23, 2026): filers of independent expenditures since 2018 on no tracker's list of super PACs, flagged by a
  // name that points to a tracker or by size. Writes data/superpac-gaps.json for the owner to look at; nothing is counted from it.
  {key:'superpac-gaps',when:'month',what:'super PACs that are on no tracker\'s list (the gap check)',wait:30,hours:2,steps:[['scripts/superpac-gaps.mjs']]},
  {key:'labor-pacs',when:'year',what:'the union committees for Pro-Union',steps:[['scripts/build-labor-pacs.mjs']]},
  {key:'campaign-sites',when:'election-december',day:1,what:'campaign websites from the Wayback Machine',hours:48,
    steps:now=>[['scripts/collect-campaign-text.mjs','--everyone','--from',String(now.getFullYear()-4),'--pages','8']]},
  // Weekly (since Dec. 22, 2026): campaign pages the Wayback Machine was too slow for (--finish: only campaigns with pages "not read" or
  // more pages than the cap, up to 30 pages each; never given up on, shown as not read until read; nothing to do once caught up).
  // It stops itself after 5 hours (CAMPAIGN_MAX_HOURS), before the 6-hour limit kills it: it used to default to 10 hours, so a slow
  // Wayback Machine got it killed and counted as a failure (Dec. 28, 2026). What it read is saved; the next week carries on.
  // It stops itself after 5 hours (CAMPAIGN_MAX_HOURS), before the 6-hour limit kills it: it used to default to 10 hours, so a slow
  // Wayback Machine got it killed and counted as a failure (Dec. 28, 2026). What it read is saved; the next week carries on.
  // It can't run beside a hand-started collect-campaign-text run (autopilot waits while one is running).
  {key:'campaign-sites-retry',when:'week',day:0,hour:3,what:'campaign websites: pages the Wayback Machine was too slow for',hours:6,env:{CAMPAIGN_MAX_HOURS:'5'},env:{CAMPAIGN_MAX_HOURS:'5'},
    steps:now=>[['scripts/collect-campaign-text.mjs','--everyone','--from',String(now.getFullYear()-4),'--pages','30','--finish']]},
  {key:'new-congress',when:'new-congress',what:'the House and the Senate as the new Congress sits',steps:[['scripts/build-house.mjs'],['scripts/build-senate.mjs']]},
];

const DAY=864e5,RETRY=6*3600e3;
// The start of the period a job is due in, for the date given (a Date), or null when it isn't due at all yet.
// week (since Dec. 9, 2026): from the job's weekday (day: 0 Sunday, 1 Monday…) at its hour (default 7 AM), the Mac's clock.
export function periodStart(when,now,day=1,hour=7){
  const y=now.getFullYear(),m=now.getMonth();
  if(when==='week'){const d=new Date(y,m,now.getDate(),hour);d.setDate(d.getDate()-((now.getDay()-day+7)%7));if(d>now)d.setDate(d.getDate()-7);return d;}
  if(when==='day')return new Date(y,m,now.getDate());
  if(when==='month')return new Date(y,m,1);
  if(when==='quarter'){const starts=[0,3,6,9].map(q=>new Date(y,q,21)).filter(d=>d<=now);return starts.at(-1)||new Date(y-1,9,21);}
  if(when==='year')return new Date(y,0,1);
  if(when==='election-december'){const ey=y%2===0?y:y-1,d=new Date(ey,11,day);return d<=now?d:new Date(ey-2,11,day);}
  if(when==='new-congress'){const cy=y%2===1?y:y-1,d=new Date(cy,0,3);return d<=now?d:new Date(cy-2,0,3);}
  return null;
}
// Is it due? state[key] = {at: last success, failedAt, failures}. A failed job waits 6 hours before it's tried again (a day until Dec. 6, 2026).
export function isDue(job,st={},now=new Date()){
  if(st.failedAt&&now-new Date(st.failedAt)<RETRY)return false;
  // until (since Dec. 10, 2026): the last day a job runs is the day before this date (the Mac's clock).
  if(job.until&&now>=new Date(`${job.until}T00:00:00`))return false;
  const last=st.at?new Date(st.at):null;
  const days=/^days:(\d+)$/.exec(job.when);
  if(days)return !last||now-last>=Number(days[1])*DAY;
  const start=periodStart(job.when,now,job.day,job.hour);
  return !last||last<start;
}
// The first time: everything counts as just done, so nothing runs at once and each job waits for its next date.
export function seed(now=new Date()){return Object.fromEntries(JOBS.map(j=>[j.key,{at:now.toISOString()}]));}
export const dueJobs=(state,now=new Date())=>JOBS.filter(j=>isDue(j,state[j.key],now));

const readJSON=(f,d)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'));}catch{return d;}};
const writeJSON=(f,v)=>{fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,JSON.stringify(v,null,1)+'\n');};
const lastLine=s=>String(s||'').trim().split('\n').filter(Boolean).at(-1)||'';
// Why a step failed: the error itself when it crashed ("TypeError: fetch failed"), not the lines Node prints after it
// (its stack, the source line and the "Node.js v26.7.0" it ends with), with its cause when it has one (a network error's
// "getaddrinfo ENOTFOUND www.fec.gov"); otherwise its last line that says something. Node also prints an error as
// "[TypeError: fetch failed] {", "DOMException [TimeoutError]: …" or "UnhandledPromiseRejection: …", each followed by
// its properties and a closing "}": a lone "}" was all a job's reminder showed until Dec. 9, 2026.
const ERR=/^\[?((?:\w*(?:Error|Exception|Rejection))(?:\s\[\w+\])?: .+?)(?:\]\s*\{?)?$/;
export function errorLine(s){
  const lines=String(s||'').split('\n').map(l=>l.trimEnd()).filter(l=>l.trim());
  const err=lines.map(l=>ERR.exec(l.trim())?.[1]).filter(Boolean).at(-1);
  const cause=lines.map(l=>/^\s*\[?cause\]?: (?:\w*(?:Error|Exception)(?:\s\[\w+\])?: )?(.+?)[ {]*$/.exec(l)?.[1]).filter(Boolean).at(-1);
  const why=/The promise rejected with the reason "(.*)"\.?\]?$/.exec(err||'');if(why)return `Unhandled rejection: ${why[1]}`;
  if(err)return err.trim()+(cause&&!err.includes(cause)?` (${cause})`:'');
  return (lines.filter(l=>!/^(Node\.js v\d|\s+at |\s*\^+\s*$|file:\/\/|node:internal\/)/.test(l)&&!/^\s*[{}\[\](),]+\s*$/.test(l)&&!/^\s+[\w$\[\]]+: /.test(l)).at(-1)||'').trim();
}
const took=ms=>{const m=Math.round(ms/60000);return m<60?`${m} min`:`${Math.floor(m/60)} h ${m%60} min`;};

// A step, in its own process: node with the flags the scripts need, the environment npm start has (.dev.vars).
export const runStep=(root,[script,...args],hours=2,env={})=>new Promise(done=>execFile(process.execPath,['--no-warnings=ExperimentalWarning',path.join(root,script),...args],
  {cwd:root,env:{...process.env,...env},timeout:hours*3600_000,maxBuffer:256*1024*1024},(error,stdout,stderr)=>done({error,out:String(stdout||''),err:String(stderr||'')})));
const git=(root,args)=>new Promise(done=>execFile('git',args,{cwd:root,timeout:10*60_000,maxBuffer:64*1024*1024},(error,stdout,stderr)=>done({error,out:String(stdout||'').trim(),err:String(stderr||'').trim()})));

// Reminders: kept in a file, printed, and on a Mac a notification, each at most once a day.
export function remind(root,key,text,{notify=process.platform==='darwin',now=new Date()}={}){
  const file=path.join(root,REMINDERS),all=readJSON(file,{});
  const old=all[key],fresh=!old||old.text!==text||now-new Date(old.shown||0)>=DAY;
  all[key]={text,since:old?.since||now.toISOString(),shown:fresh?now.toISOString():old.shown};
  writeJSON(file,all);
  if(!fresh)return false;
  console.log(`Reminder: ${text}`);
  if(notify)execFile('osascript',['-e',`display notification ${JSON.stringify(text.slice(0,220))} with title "CivicTrace"`],()=>{});
  return true;
}
// Keys, tokens and passwords never leave the Mac: the values of .dev.vars' secrets, api_key=… in a link, a Bearer token
// and a home folder's user name are hidden before a log goes into data/autopilot-failures.json.
export function scrub(s,env=process.env){
  let t=String(s||'');
  for(const [k,v] of Object.entries(env))if(/KEY|TOKEN|SECRET|PASSWORD|PASS\b/i.test(k)&&v&&String(v).length>=6)t=t.split(String(v)).join('[hidden]');
  return t.replace(/((?:api[_-]?key|apikey|token|key|access_token|secret)=)[^&\s"']+/gi,'$1[hidden]')
    .replace(/(Bearer\s+)[\w.\-~+\/]+=*/gi,'$1[hidden]').replace(/(x-api-key["']?\s*[:=]\s*["']?)[^\s"',}]+/gi,'$1[hidden]')
    .replace(/\/(Users|home)\/[^\/\s]+/g,'~');
}
// The last lines a failed step printed (its error output, then what it printed before), cut to what's useful.
export function logTail(r,lines=40){
  const all=[...String(r?.out||'').split('\n'),...String(r?.err||'').split('\n')].map(l=>l.trimEnd()).filter(l=>l.trim());
  return scrub(all.slice(-lines).join('\n')).slice(-6000);
}
// data/autopilot-failures.json from the state: every job with a failure since its last success. Written only when it changes.
export function writeFailures(root,state,logs={},{now=new Date()}={}){
  const file=path.join(root,FAILURES),old=readJSON(file,{});
  const jobs={};
  for(const j of JOBS){const st=state[j.key];if(!st?.failures)continue;
    const prev=old.jobs?.[j.key]||{};
    jobs[j.key]={what:j.what,failures:st.failures,since:st.since||prev.since||st.failedAt,lastFailedAt:st.failedAt,error:scrub(st.error||''),
      step:logs[j.key]?.step||prev.step||null,log:logs[j.key]?.log??prev.log??null};}
  const next={note:'Autopilot jobs failing on the computer that runs npm start, written by scripts/autopilot.mjs. Empty when every job is working.',jobs};
  if(JSON.stringify({...old,updated:undefined})===JSON.stringify({...next,updated:undefined}))return false;
  if(!Object.keys(jobs).length&&!fs.existsSync(file))return false;
  writeJSON(file,{...next,updated:now.toISOString()});return true;
}
// A restart is how a fix arrives (git pull, then npm start again), so it lifts the 6-hour wait (since Dec. 10, 2026): each
// failing job runs again at the first check after the start, and its reminder goes away when it works. Its count of
// failures stays, so a job that still fails reminds again at once. Returns the keys of the jobs that will be tried again.
export function retryAfterRestart(root){
  const file=path.join(root,STATE),state=readJSON(file,null);if(!state)return [];
  // A job counts while it still has failures: a second restart before its retry (within 30 minutes) found no failedAt left
  // and printed "Waiting on you" for a job that was about to run again (fixed Dec. 22, 2026).
  const keys=Object.keys(state).filter(k=>state[k]?.failedAt||(state[k]?.failures>0&&state[k]?.lastFailedAt));
  const lift=keys.filter(k=>state[k].failedAt);
  if(lift.length){for(const k of lift){const {failedAt,...rest}=state[k];state[k]={...rest,lastFailedAt:failedAt};}writeJSON(file,state);}
  return keys;
}
// The "this copy is on <branch>" reminder is saved, so it was printed again after switching back to main (Dec. 22, 2026).
// At startup it's dropped when this copy is on main now. Returns true if it was dropped.
export async function dropStaleBranchReminder(root){
  const file=path.join(root,REMINDERS),r=readJSON(file,{})['live-site'];
  if(!r||!/^Automatic pushes only happen on the main branch/.test(r.text||''))return false;
  if((await git(root,['rev-parse','--abbrev-ref','HEAD'])).out!=='main')return false;
  clearReminder(root,'live-site');return true;
}
export function clearReminder(root,key){const file=path.join(root,REMINDERS),all=readJSON(file,{});if(all[key]){delete all[key];writeJSON(file,all);}}

// One run: every job that's due, in order. run(step, hours) is runStep unless a test gives its own.
// Is a script already running on this computer (pgrep, on a Mac or Linux)?
export const scriptRunning=script=>new Promise(done=>execFile('pgrep',['-f',path.basename(script)],(error,stdout)=>done(!error&&String(stdout).trim().split('\n').some(p=>Number(p)!==process.pid))));
export async function runDue(root,{now=()=>new Date(),run=(step,hours,env)=>runStep(root,step,hours,env),running=scriptRunning,sleep=ms=>new Promise(z=>setTimeout(z,ms)),log=console.log,notify,only}={}){
  const file=path.join(root,STATE);let state=readJSON(file,null);
  if(!state){state=seed(now());writeJSON(file,state);log('Autopilot: on. Monthly, quarterly and yearly upkeep will run here when each is due.');return [];}
  const jobs=dueJobs(state,now()).filter(j=>!only||j.key===only),ran=[],logs={};let fecJustRan=false;
  for(const job of jobs){
    // A job whose key isn't set here is skipped, not failed: said once a day.
    if(job.needs&&!String(process.env[job.needs]||'').trim()){const day=now().toISOString().slice(0,10),st=state[job.key]||{};
      if(st.skipNoted!==day){log(`Autopilot: ${job.key} skipped: it needs ${job.needs} in .dev.vars.`);state[job.key]={...st,skipNoted:day};writeJSON(file,state);}
      continue;}
    const steps=typeof job.steps==='function'?job.steps(now()):job.steps,busy=[];for(const [script] of steps)if(await running(script))busy.push(path.basename(script));
    // Started by hand and still running: checked again each hour, so it starts within the hour after that run ends; said once a day.
    if(busy.length){const day=now().toISOString().slice(0,10),st=state[job.key]||{};
      if(st.waitNoted!==day){log(`Autopilot: ${job.key} waits: ${busy.join(', ')} is already running here; it starts within the hour after that run ends.`);state[job.key]={...st,waitNoted:day};writeJSON(file,state);}
      continue;}
    if(job.wait&&fecJustRan){log(`Autopilot: waiting ${job.wait} minutes for the FEC's hourly allowance before ${job.key}…`);await sleep(job.wait*60_000);}
    log(`Autopilot: ${job.key} (${job.what})…`);const t0=now();let failed=null;
    const stepMs=[];
    for(const step of steps){const t1=now(),r=await run(step,job.hours||2,job.env);stepMs.push([step[0].replace(/^scripts\//,''),now()-t1,!r.error]);if(r.error){failed=r.error.killed?`stopped after ${job.hours||2} hours, its time limit (it was still working: ${lastLine(r.out)||'no output'})`:(errorLine(r.err)||lastLine(r.out)||String(r.error.message).split('\n')[0]);logs[job.key]={step:step.join(' '),log:logTail(r)||String(r.error.message||'').slice(0,2000)};break;}}
    const st=state[job.key]||{};
    // How long each step took, kept in .local/job-times.jsonl (npm run jobs:times prints them).
    try{fs.mkdirSync(path.join(root,'.local'),{recursive:true});fs.appendFileSync(path.join(root,TIMES),JSON.stringify({job:job.key,at:t0.toISOString(),ms:now()-t0,ok:!failed,steps:stepMs})+'\n');}catch{}
    if(failed){
      state[job.key]={...st,since:st.since||(st.failures?st.failedAt:now().toISOString()),failedAt:now().toISOString(),failures:(st.failures||0)+1,error:failed.slice(0,300)};
      log(`Autopilot: ${job.key} failed (tried again in 6 hours): ${failed.slice(0,200)}`);
      if(state[job.key].failures>=2)remind(root,`job:${job.key}`,`${job.what} (${job.key}) failed ${state[job.key].failures} times in a row: ${failed.slice(0,160)}`,{notify});
      if(job.key==='senate-reports'&&/Playwright isn't installed|Playwright is installed but its Chromium|Cannot find (package|module) 'playwright'|Executable doesn't exist|browserType\.launch/i.test(`${failed}\n${logs[job.key]?.log||''}`))
        remind(root,'setup:playwright','The Senate reports need a browser once: in Terminal, npm install && npx playwright install chromium',{notify});
    }else{
      state[job.key]={at:now().toISOString()};clearReminder(root,`job:${job.key}`);if(job.key==='senate-reports')clearReminder(root,'setup:playwright');
      log(`Autopilot: ${job.key} done in ${took(now()-t0)}.`);
    }
    fecJustRan=FEC.has(job.key);writeJSON(file,state);ran.push(job.key);
    try{writeFailures(root,state,logs,{now:now()});}catch{}
  }
  try{writeFailures(root,state,logs,{now:now()});}catch{}
  return ran;
}

// Why a git command failed. Git sometimes fails with nothing on stdout or stderr (it was stopped after its 10 minutes, was
// killed, or is waiting for a sign-in it can't ask for here); the reminder then said only "failed:" with nothing after it (Dec. 24, 2026).
export const gitWhy=r=>lastLine(r.err||r.out)||(r.error?.killed?`git was stopped after 10 minutes with no output. It may be waiting for a GitHub sign-in or stuck on a very large push; run "git push" in Terminal to see`:r.error?.signal?`git was stopped by ${r.error.signal}`:String(r.error?.message||'git gave no reason').split('\n')[0]);
// The live site: with AUTO_PUSH=true the changed data and public files go up by themselves, every 4 hours and right after a job runs; otherwise a
// reminder says how many are waiting. Only on the main branch, and a pull that conflicts is undone and reported.
// A pull or push that failed because GitHub couldn't be reached (no internet, or the name didn't resolve), not because of
// a conflict (since Dec. 3, 2026): the commit stays here and goes up on the next try.
export const offline=err=>/Could not resolve host|unable to access|Failed to connect|Connection (?:timed out|refused|reset)|Network is unreachable|Operation timed out|Temporary failure in name resolution|Could not read from remote/i.test(String(err||''));
export async function liveSite(root,{auto=process.env.AUTO_PUSH==='true',notify,today=new Date().toISOString().slice(0,10)}={}){
  const st=await git(root,['status','--porcelain','--','data','public']);if(st.error)return null;
  const files=st.out.split('\n').filter(Boolean);
  // Commits made here that never went up (an earlier try couldn't reach GitHub): pushed now too, even with nothing new.
  const ahead=auto?Number((await git(root,['rev-list','--count','@{u}..HEAD'])).out)||0:0;
  if(!files.length&&!ahead){clearReminder(root,'live-site');return 0;}
  if(!auto){remind(root,'live-site',`${files.length} data file${files.length===1?'':'s'} changed here aren't on the live site yet. In Terminal: git add data public && git commit -m "Data update" && git pull --no-rebase --no-edit --autostash && git push (or set AUTO_PUSH=true in .dev.vars to do this daily)`,{notify});return files.length;}
  const br=await git(root,['rev-parse','--abbrev-ref','HEAD']);
  if(br.out!=='main'){remind(root,'live-site',`Automatic pushes only happen on the main branch; this copy is on ${br.out}.`,{notify});return files.length;}
  const n=files.length||ahead,waiting=`Automatic push waiting: GitHub couldn't be reached`;
  if(files.length){await git(root,['add','--','data','public']);
    const c=await git(root,['commit','-m',`Automatic data update ${today}`]);if(c.error&&!/nothing to commit/.test(c.out+c.err)){remind(root,'live-site',`Automatic commit failed: ${gitWhy(c)}`,{notify});return n;}}
  const p=await git(root,['pull','--no-rebase','--no-edit','--autostash']);
  if(p.error&&offline(p.err||p.out)){remind(root,'live-site',`${waiting} (${gitWhy(p)}). The data is committed here and goes up on the next try; nothing to do.`,{notify});return n;}
  if(p.error){await git(root,['merge','--abort']);remind(root,'live-site',`Automatic push stopped: pulling GitHub's changes conflicted (${gitWhy(p)}). Resolve it by hand, or ask Claude.`,{notify});return n;}
  const u=await git(root,['push']);
  if(u.error&&offline(u.err||u.out)){remind(root,'live-site',`${waiting} (${gitWhy(u)}). The data is committed here and goes up on the next try; nothing to do.`,{notify});return n;}
  if(u.error){remind(root,'live-site',`Automatic push failed: ${gitWhy(u)}`,{notify});return n;}
  clearReminder(root,'live-site');console.log(files.length?`Live site: pushed ${files.length} changed data file${files.length===1?'':'s'}.`:`Live site: pushed the data committed here earlier.`);return 0;
}
