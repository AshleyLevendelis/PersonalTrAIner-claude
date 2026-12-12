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

## What is next

1. Finish batch 2's sweep; fix or re-anchor what it finds (the usual: checks pinned to the old "any sport = all steady"
   or "main lifts never change"). Revert `quality-report.txt` / `audit-report.txt` before committing.
2. CLAUDE.md lines for A, B, C (under the B5 section), then message the lead (`send_message` to the lead session) with
   the tip, gates, mutation counts, deploys (`chat-gemini` for the why-sheet) and what was not done.
3. **D, the calibration ramp**: do NOT build until the lead answers the two questions in `docs/plans/b5-batch2.md` D
   (the block-start offer change reverses his 10 Oct "Offer it"; the ramp's wording is his band).
4. Named, not done: the scorer rule `hard_days_over_budget`; folding `days-ahead.ts dayBriefOf` and the conditioning
   week's legs regex onto `hard-days.ts isHeavyLegDay`; a tier-1 bench / overhead press / row variation in the catalogue.

## Tools that helped

- `/tmp/claude-0/s/043645856734/scratchpad/mut.sh FILE OLD NEW GATE` applies one mutation, runs the gate, restores on
  exit or a kill. Check `git status` after any interrupted run.
- A long gate (`test:lower-mains-alternate`, `test:quality`) runs past the 2-minute tool limit: run it in the background.
