---
name: coverage-audit
description: Check which senators, House members and members-elect the CivicTrace data jobs leave out, find the cause for each, and prepare a fix. Use when asked why a job skipped someone, to check coverage, or on the weekly coverage task.
---

# Coverage audit

`npm run roster:check` (scripts/roster-check.mjs) compares every per-person file with the one list of everyone on the site (scripts/roster.mjs: senators, House members, members-elect). It also runs daily on autopilot (job `roster-check`). It writes `data/coverage-gaps.json`.

## Run it

1. Work in the CivicTrace folder. Merge origin/main first, then `npm run roster:check`.
2. Read the summary. For each file it shows who it should hold, who it holds, who is left out with a reason, who is **open** (cause not found yet) and who is **LEFT OUT WITH NO REASON**.

## For each person left out with no reason, and each open one

1. Find the cause in the job's own list. Usual ones: the job reads only the 45 full profiles (`research.members` + `research.cands`); it skips `members-elect.json`; a person is on the wrong chamber's list; a name or ID doesn't match (a last name like "Hollen" for "Van Hollen", a candidate ID that changed when they ran for another office); the source has no row yet because they took office recently.
2. Decide which it is:
   - **A mistake in the job's list**: fix the job so it starts from `scripts/roster.mjs`, add a test, and replay it on the real data before saying it works.
   - **Left out on purpose** (no votes yet, no report filed, no committee in the source): add a rule to `RULES` in scripts/roster-check.mjs if it is clear-cut, so it decides itself. Otherwise add one line with the evidence to `data/coverage-reasons.json` under `files`.
   - **Cause not found**: put it under `open` with what you tried. Never write a guessed reason.
3. A file that omits someone can't tell "read, nothing found" from "never read". Say which, and say plainly when you can't tell.

## What merges by itself

A pushed `claude/*` branch that changes ONLY `data/coverage-reasons.json` and `data/coverage-gaps.json` is merged automatically by `.github/workflows/auto-merge-trades.yml` once `npm test` passes (the owner's call, Dec. 31, 2026). Any change to code, tests or other data waits for the owner: give the compare link. Keep a reasons-only fix on its own branch, separate from code changes, so it isn't held back.

## Rules

- Unknown is not none: a person who was not read shows as unknown or waiting, never as a clean record.
- Never change a score formula or a minimum. If a fix would change a grade, show the proposal with real numbers and ask.
- Use they/them for people whose pronouns aren't stated.
- Commit only when `npm test` shows `# fail 0`. Develop on the branch the session gives you; never open a pull request. After a push, give the compare link and say "Create pull request → Merge pull request → Confirm merge".
- Describe results in plain English: how many people, which files, which names, what you need from the owner.
