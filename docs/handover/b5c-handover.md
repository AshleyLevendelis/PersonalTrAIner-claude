# Builder B5c handover, 12 Dec 2026: R1-R5 done, batch 2 rebased; D is next

For the next builder. Read CLAUDE.md first, then this, then `docs/handover/b5b-handover.md` from "Then batch 2 and D" on:
its trace of the code D touches is still right (line numbers have drifted a little; grep the names).

## Where things stand

- **`claude/b5-batch1`** (tip in the lead's message): R1-R5 of the lead's second review are built, gated and reported to
  the lead. BACKLOG "BUILDER B5c" has the detail, the mutation counts and the two equivalent mutants.
- **`claude/b5-batch2`**: rebased on that tip (BACKLOG conflict: both entries kept; nothing else conflicted). CLAUDE.md
  lines for A, B, C are written (under "Builder B5, 12 Dec 2026"), with the one late-pregnancy hold line beside them.
  Gate results: BACKLOG "B5c: BATCH 2 REBASED". One real defect found and fixed there (the variation made Chin-Ups +
  Pull-Up Negatives on one day); `test:coach-exam-fresh` stays red until a live exam run on Ashley's machine.
- **D: NOT STARTED. BUILD ALL OF IT, items 1-7** of `docs/plans/b5-batch2.md` D. Ashley ruled on item 5 on 12 Dec 2026:
  **"Go with the build-up in the session"** (it REVERSES his 10 Oct "Offer it" for MAIN lifts; accessories keep the
  offer). Record it in CLAUDE.md (mark the 10 Oct "Offer it" line reversed for main lifts, with his words and the date)
  and in BACKLOG. Ramp wording all in ONE place, the phrasebook (`coach-voice.ts`), plain words.

## What B5c added that D should use

- **`src/lib/late-pregnancy-hold.ts`**: the ONE answer to "is this plan week from 28 weeks pregnant"
  (`latePregnancyHold(profile, mesocycle, planCreatedAt)` then `weekIsLate(profile, hold, n)`), the pass over finished
  weeks (`holdLatePregnancyWeeks`) and its per-week core (generation calls it). D item 7 ("never from 28 weeks") should
  ask `weekIsLate` for a week and `lateInPregnancy(profile, today)` for today; never date a week as "today + its number".
- **`planWeekStartDate(planCreatedAt, n)`** (plan-week.ts): a plan week's first date from the plan start.
- **`buildReplacementSlot(..., planCalibrates, previousLoadingWeek, hold)`**: all three are required now. A new road that
  writes a replacement passes the hold and ends with `holdLatePregnancyWeeks`.
- **`liftedHoldAnchorKg`** (todays-card-weights.ts): what she lifted, read through the card's own readers (after a deload,
  the last loading session before it). The "last loading session before a deload" reader is now module-level
  (`lastLoadingBeforeReader`); D's read-back of a target set may want it.
- **`tooEasyMove`** has a fourth move, `'hold'`, from `latePregnant` in the lifter context. If D's ramp adds a Too easy
  path, read this one answer.

## Named, not done (B5c)

- An addition of a lift with NO log from 28 weeks is priced as before (the card has no hold for it either).
- The ban's tail pass is an equivalent mutant on the gate's fixture (each week priced alone off the anchor); a no-log
  late ban whose weeks are priced at different reps would be the binding case.
- `progressionFactLine`'s `next_goes_up` line for 'hold' has no check of its own (B5w covers the why-sheet, B5u the others).

## Tools (the scratchpad does not survive the container; recreate)

- A mutation harness: apply one exact replacement, assert the file changed, run the gate, count `ok:` + `FAIL:` lines
  (ran = both), restore in `finally` AND on SIGINT/SIGTERM. Refuse a baseline that fails or ran nothing.
- Run gate sets in a `git worktree` (symlink `node_modules`), split into 2-3 shards; `test:quality` alone is ~25 min.
- The derivation: `git diff --name-only`, then `grep -l "<basename>'" scripts/test-*.ts` per file, plus `bundle`,
  `no-dead-code`, `functions-parse`, and the drivers for any screen (grep `.tour-harness/*.mjs` for what is on screen).
