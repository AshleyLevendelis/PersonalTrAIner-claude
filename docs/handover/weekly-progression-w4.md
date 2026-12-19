# Handover: weights that go up, W4 → the next builder (19 Dec 2026)

Branch `claude/weekly-progression-4` (from `main` at 3ff77eb). Read CLAUDE.md's weights lines, the BACKLOG entry
"WEIGHTS THAT GO UP, W4" (top of the file) and `docs/plans/weekly-progression.md` first. W4 stopped at about 300k
context, as the brief asked.

## Done and pushed

- **Job A (the lead's review of W3), all items**: 6 held week = week before (`pinHeldWeek`), 7 "Too easy" strap limit
  (`improvisedStrapLimitKg`), 8 health list not read → "not known" to the coach + no strength/power block, 9 deload under
  a lowered limit + the phase on the edit roads, 10 round down where the estimate cap binds, and the trunk/isolation
  decision. `test:weekly-progression` (117 checks).
- **Job B step 2, "Update automatically"**: `src/lib/reforecast.ts` (planner, sweep, Undo), the App sweep beside the
  calibration sweep, `src/components/exercise/ReforecastLine.tsx` on Exercise, the block-start offer retired, two why-sheet
  lines. `test:reforecast` (20 checks).

## Not done (do these, in order)

1. **A `verify:` driver for the Exercise line** (`ReforecastLine`): the whole app (it boots App.tsx: see
   `grep -l app-boot .tour-harness/*.mjs` for the pattern), a plan past its first block's week 1, a logged session above
   the plan dated before today, open Exercise: the line names the lift and its from → to, the week view shows the new
   weights for next week and not this week, Undo puts the weeks back and the line says so; a second open does not
   re-forecast the same log. Screenshot at 390x844 and read it. Mutation-test it (drop the line, break the Undo).
2. **Step 3 (the ticker)**: two sessions running with every set at the top and no effort answer earn two steps, not one,
   inside the card's catch-up caps (10% lower-body compound / 5% a session) and its bars (beginner, a novice's spinal lift,
   a flagged joint, pregnancy, a level not known: `catchUpBarred`). The card's step logic: `todays-card-weights.ts`,
   `outgrown.ts` (`sessionRaiseCeilingKg`), `progression-engine.ts`. Measure before/after with `measure:load-progression`
   (the plan's target: a ticker 20% stronger than the guess within 10% by week 7).
3. **Step 6, the four small defects** in the plan (re-measure each first): cable stack ~50-62 kg step rounding to 5 kg
   tripping reps-first (`stepsEarned`, `tooEasyMove` still read the percentage step); top on all sets giving a LOWER next
   weight than one short (20 kg dumbbell press); pre-11 Dec ticks logged at the range bottom read as "hold"; no effort
   answer read as "nothing left in the tank" in two places.
4. **Full sweep on the final head**: every `test:` gate (`test:quality` alone takes ~22 min: long timeout) and every
   `verify:` driver in chunks under 2 hours each, in a separate `git worktree` with `node_modules` symlinked (never against a
   tree being edited). A script that does it: `sweep.sh` in W4's scratchpad is gone with the session; it ran each
   `npm run -s <script>` with `timeout 1200` and wrote PASS/FAIL lines to its own timestamped log.
   Known environmental: `test:meal-quality`, `test:schema-parity`, `verify:rls`, `test:coach-exam-fresh`.
   W4's `test:` sweep of job A (68ae983) FINISHED: 579 passed. Real failures: health-conditions, ramp-arrived, bundle,
   deploy-path, app-decisions (fixed in 2629109) and pregnancy-rules (re-anchored on the strict-true and "not known"
   reads, 2/2 mutations, fixed after). Environmental: meal-quality, schema-parity, coach-exam-fresh (stale by the rulebook
   line). Job B came AFTER that sweep and no browser driver has run: **sweep the final head, `test:` and `verify:`.**
5. **Report to the lead**: the CSCS review below, the wording for Ashley's sign-off (BACKLOG entry lists it), the deploys.

## Decisions W4 made (CSCS), for the next builder to keep or challenge

- The re-forecast only ever RAISES the weeks ahead; one bad day never lowers the printed plan (the card's "Too hard"
  and block-review hold, with their evidence bar). It touches only weeks AFTER the current plan week, which is how "never a
  trained or running day" is guaranteed without reading day dates.
- Today's session counts only once Finish is tapped (`finishedOn` in App); before that the sweep reads up to yesterday,
  so the plan never moves mid-workout.
- A block build-up (calibration ramp) lift is left to the ramp, read as the retired offer read it.
- Pregnant with no due date: no raise (read as late, fails safe).

## The five-question CSCS review (W4's answers)

1. Training effect: the printed weeks now climb from what he actually lifted, a step a week, as a coach's block does;
   held weeks really repeat (no stealth plate); held trunk/isolation work progresses by reps.
2. What it takes away: partial climbs are no longer labelled holds (so their "as far as the plan goes" sentence is gone
   where the weight still rose); a held compound still buys no rep; a cap that binds rounds down a plate, so a holding
   lifter can sit a plate under the estimate's nearest figure.
3. Fundamentals: pattern coverage untouched; overload now follows the log; recovery (deloads) keep their fraction; goal
   specificity unchanged.
4. Floors and ceilings: the backstop and the estimate ceiling mean the same; the kit limit now also pulls a deload that was
   under it. The re-forecast's cap is the backstop over the LOG's figure, not the table's.
5. Scope: nothing clinical; "not known" health is treated as cautious, with no new medical claim beyond the GP/midwife
   referral the app already makes.
