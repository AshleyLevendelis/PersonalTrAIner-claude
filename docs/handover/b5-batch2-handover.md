# Builder B5 handover, 12 Dec 2026

For the next builder session picking up B5's work. Read CLAUDE.md first (rulings, the CSCS review, mutation-testing),
then this.

## Where things stand

- **Batch 1** (`claude/b5-batch1`, tip `0ced395`): done, swept (362/363 green; `test:coach-exam-fresh` red on main too),
  reported to the lead, under the lead's review. CLAUDE.md has a "Builder B5, 12 Dec 2026" section; BACKLOG has the entry.
- **Batch 2** (`claude/b5-batch2`, branched from `0ced395`):
  - Plan: `docs/plans/b5-batch2.md` (A, B, C built; D planned only).
  - A + B built (`src/lib/hard-days.ts`, `cardio-days.ts`, `cardio-days-advice.ts`, `conditioning-week.ts`, the budget
    pass at the end of each week in `exercise-plan.ts` after `withCardioDays`). Gate `test:hard-days`.
  - C built (`src/lib/main-lift-variation.ts`, wired in `exercise-plan.ts` block rotation where `baseTiers === 'main'`,
    the scorer's `main_lift_changed_between_blocks`). Gate `test:exercise-consistency` re-anchored.
  - BACKLOG entry written. CLAUDE.md NOT yet updated for batch 2 (some gates read CLAUDE.md: update it after a sweep, then
    re-run the gates that read it: `grep -ln CLAUDE.md scripts/test-*.ts`).
  - A derived sweep (177 test gates + 12 drivers + `test:quality`) was started on `25abb6d`; check its log
    (`/tmp/claude-0/s/043645856734/scratchpad/sweep-*.log`, newest) if it is still there, else re-run.

## FIRST: the lead's review of batch 1 (12 Dec 2026, 07:09) — fix on `claude/b5-batch1`, then rebase batch 2 on it

Each fix gets a check whose fixture binds, mutation-tested. Reply to the lead when pushed.
- **1a (MUST)** `todays-card-weights.ts` ~300-308: the layoff branch `continue`s before `holdAnchors` is set (~319), so a
  28-week lifter who deloads at 65 then misses ~10 days is eased from 65 and held at 65 for the rest of the pregnancy.
  The anchor must apply on the layoff road too. `test-progression-rules.ts` §11 pins layoff 'none' with 7-day dates: add a
  10+ day gap case.
- **1b (MUST)** `useZoneBasis`: undefined-while-reading and null-on-error read as "no zones". `watch-session.ts` sends
  `estimatedMax` 0 then and the watch keeps the last sent, so opening the phone offline or mid-read blanks the watch's
  zones (`WorkoutService` reads the max once at start). Never send a basis the phone has not read (omit the field, keep
  the watch's last good); offline, fall back to the in-memory profile's age estimate as before B5; the coach hello and
  `RecordActivityCard` must wait for, or not depend on, a pending read (the same session must never store a different
  effort by network timing). Use `currentAge(date_of_birth, age)`, not raw age.
- **2c/3a (MUST)** `tooEasyBarredStep` ignores the small-load reps-first rule (6 kg -> 8 kg is +33%): apply it. And every
  sentence promising "about 10% heavier" on Too easy must be true for a barred lifter (say a step, or reps first):
  `stall-words.ts` (src and `_shared`), `progression-options.ts` (src and `_shared`, the how line),
  `_shared/plan-promise.ts` ~196/204, `app-decisions.ts` ~648. House style, plain factual correction.
- **3b (MUST)** the 28-week hold on edits: the swap (`mesocycle-edit.ts` ~819) never clamps the first late week to what
  she LIFTED when she has a log; the ban (~923) and every other `buildReplacementSlot` caller (`plan-adaptations`,
  `keep-his-lifts`, `ceiling-reconcile`, `session-rebuild`, `session-kind`) has no hold. Put the hold in ONE place every
  replacement road passes through, so printed late weeks never step past her held weight. Gate with a LOGGED-history
  fixture (`test-block-swap-reach` has no log, so the logged path never runs).
- **3c** `app-decisions.ts` ~398 "fat-loss carries one day at most" contradicts the new combat line (~216): reconcile.
- **3d** `exercise-plan.ts` ~7073 reads raw `fitness_goal` for the combat carry cap: use the same defaulted goal as the
  policy (~6981). And fix the stale "stretched by a session peak" comments (`heart-series.ts` ~13, `heart-trends.ts` ~131).

## The lead's answer on D (12 Dec 2026, 07:06)

Build items 1-4, 6 and 7 as planned (item 4 is covered by his 11 Dec approval of Decision 1). HOLD item 5: the block-start
offer stays as it is; the lead is asking him. Ramp wording: draft it in plain words, all in ONE place (the phrasebook,
`coach-voice.ts`), so a change after he sees screenshots is cheap. A-C are pushed as their own commits for review.

## Batch 2 sweep so far (on `25abb6d`)

`test:advanced-lifter` FAILS: "every loading week of pull-ups in a hypertrophy block has a belt" — []. Almost certainly C:
an advanced lifter's pull-ups become chin-ups in blocks 2 and 4. Decide: re-anchor the check on the main slot (pull-ups OR
its scheduled variation carries the belt), or check that chin-ups get the same belt rule. The rest of the sweep had not
finished; re-run it (`/tmp/...` logs do not survive this container).

## What is next (after the review fixes)

1. Finish batch 2's sweep; fix or re-anchor what it finds (the usual: checks pinned to the old "any sport = all steady"
   or "main lifts never change"). Revert `quality-report.txt` / `audit-report.txt` before committing.
2. CLAUDE.md lines for A, B, C (under the B5 section), then message the lead (`send_message` to the lead session) with
   the tip, gates, mutation counts, deploys (`chat-gemini` for the why-sheet) and what was not done.
3. **D, the calibration ramp**: build items 1-4, 6 and 7 of `docs/plans/b5-batch2.md` D, per the lead's answer above;
   item 5 (re-calibrating at a block start in place of the offer) stays HELD until the lead passes on his answer. Ramp
   lines in the phrasebook only. It changes what the printed plan says: run `test:quality` and the testing-week gates.
4. Named, not done: the scorer rule `hard_days_over_budget`; folding `days-ahead.ts dayBriefOf` and the conditioning
   week's legs regex onto `hard-days.ts isHeavyLegDay`; a tier-1 bench / overhead press / row variation in the catalogue.

## Tools that helped

- `/tmp/claude-0/s/043645856734/scratchpad/mut.sh FILE OLD NEW GATE` applies one mutation, runs the gate, restores on
  exit or a kill. Check `git status` after any interrupted run.
- A long gate (`test:lower-mains-alternate`, `test:quality`) runs past the 2-minute tool limit: run it in the background.
