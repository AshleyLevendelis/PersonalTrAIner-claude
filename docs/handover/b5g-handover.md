# Builder B5g handover, 12 Dec 2026: the first-session calibration ramp (batch 2 D)

Read CLAUDE.md first (the B5 section's two new lines), then BACKLOG's B5g entry, then this.

## Where things stand

- Branch `claude/b5-d`, cut from `claude/b5-batch2` at `3ce598d4` (B5f's tip; batch 2 had been rewritten, so my first
  commit was cherry-picked onto it, never merged). Pushed. Not merged anywhere.
- Built: items 1-7 of `docs/plans/b5-batch2.md` D. Item 2 (the LIGHT ramp for a beginner or a novice's spinal lift) per
  the lead's ruling, after my first report (see BACKLOG's B5g entry).
- `PLAN_ENGINE_VERSION` 3 -> 4 (if the lead bumps for batch 2 too, one bump covers both).

## What was built, by file

- `src/lib/calibration-ramp.ts` (new, pure): `FIRST_RAMP` (40x8, 60x5, 80x3), `BLOCK_RAMP` (50x5, 75x3),
  `calibrationRampScheme` (null on a 20-30 minute session), `mainLiftSlots` (the first tier-1 lift of each pattern),
  `rampExclusion` (the lead's hard list, one place), `setEstimatedMaxKg` (moved here from calibration-anchor.ts; the ONE
  Epley-with-reserve), `calibratedMaxKg`, `reserveFromIntensity`, `priceFromMaxKg`, `rampIsShort`, `rampCueFor`.
- `exercise-plan.ts`: `rampKind` per week ('first' on the testing week, 'block' on week 1 of blocks 2-4); a testing-week
  ramp slot is priced with `isCalibrationWeek: false, calibrationRamp: true` (the estimate); `withCalibrationRamp` stamps
  `calibration_ramp` and the ladder on the week as it ships (after every pass), keeps the warm-up block's rows and
  minutes in step, and falls back to the short form where the extra rungs would take a day past the time he has.
  `buildProgressionNote` gains `ramps` (the testing week's note).
- `load-prescription.ts`: `calibrationRamp` option (changes the "Why this weight" line only); `testingWeekFactor`
  exported for the card's stand-down.
- `calibration-anchor.ts`: `slotTests` (the testing week, or a `calibration_ramp: 'block'` slot) lets a block start's
  ramp re-anchor its block; `planCalibrationAnchors` = the old body (`planBlockAnchors`) + `laterBlocksFollowTheRamp` ->
  `priceLaterBlocksFromMax` (every later block of a ramp lift from its max, one session's move a week, kit ceilings via
  prescribeLoad's forced door, the deload its fraction; skipped if an exclusion now holds).
- `todays-card-weights.ts`: `withRampStoodDown` at the top of `liveRowExercise` (a layoff, a joint flagged since, a
  barred lifter, a profile not read -> the usual build-up, and on the first ramp the testing week's discount).
- `beat-target-offer.ts`: the block-start offer skips a `'block'` ramp slot (his ruling).
- Card: `ExerciseRow.tsx` (the cue until set 1 is in), `CalibrationCue.tsx` (`text` prop), `TodayPanel.tsx` (the nudge
  reads the row's ramp cue; a block-ramp row is a find-your-weight row; Finish runs the anchor on a block-ramp day).
- Words: `coach-voice.ts` `rampCueText`, `RAMP_PRICE_BASIS` (all ramp lines in one place, as the lead asked);
  `first-run-intro.ts` (`buildsUp`); the testing week's note (exercise-plan.ts); why-sheet; the coach's app map
  (chat-gemini index.ts and `_shared/coach-rules.ts`, synced).

## Decided (mine) and flagged to the lead

- The lead's ruling on item 2 (it arrived after my first report): a beginner or a novice's spinal lift gets the light
  ramp (`rampExclusion` -> 'light', `LIGHT_RAMP_BARBELL` / `LIGHT_RAMP`, `calibration_ramp: 'light'`), aim discounted,
  no later-block pricing, no block-start ramp; "Other", pregnancy, level or injuries not known: none.
- Late pregnancy is inside "pregnancy at any stage" (barred): a separate input was measured equivalent and removed.
- The block-start offer only ever covered main lifts (`isMainLiftSlot`); the task's "accessories keep the offer" has no
  object. What keeps the offer: a main lift the ramp excludes.
- A guard re-checking by name that a testing-week ramp was priced as one bound 0 times in 792 ramp slots (324 plans):
  deleted, per the repo's rule for unkillable code.

## Every new user-facing sentence (for the lead to show him)

0. Light ramp (beginner, novice squat or deadlift): "Build up to set 1 at about X for N reps: the empty bar, then one step
   between. Stop the build-up early if it feels heavy, then tell us how set 1 felt." ("a light set" off a barbell; "the
   empty bar first" where only one row is drawn; at an aim that IS the bar: "Set 1 finds your weight: start at about X
   for N reps, and stop early if it feels heavy. Then tell us how it felt.")

1. "Build up to about X for N reps, 2 or 3 left in the tank. That's set 1: tell us how it felt and we'll set the rest."
2. "New block: build up to about X for N reps, 2 or 3 left in the tank. How set 1 feels sets this block's weights."
3. "Set 1 finds your weight: aim for about X for N reps, 2 or 3 left in the tank. Then tell us how it felt and we'll set
   the next one." (20-30 minute sessions, and a day the full ladder would push past its time)
4. Why this weight: "Where we expect you to land: build up to it, and how set 1 feels sets your weights from here."
5. Week 1 note: "Main lifts build up in the session to set 1; other loads start light: find the weight where the last
   rep feels like RPE 7 (3 reps left), log it, and next week builds from YOUR numbers."
6. First chat: "Your first week finds your working weights: you'll build up to each main lift in the session and the
   rest start light on purpose, then the loads climb, and every block ends with an easier week so the work actually
   sticks."
7. Why-sheet (said by the coach in its own words): three new lines (`FIRST_RAMP`, `priceLaterBlocksFromMax`,
   `BLOCK_RAMP`), two edited (the testing-week discount, the block offer). App map: one clause.

## Gates

- `test:calibration-ramp` NEW, 73 checks. Mutations: 38 sites (44 runs), 36 caught, 2 equivalent and deleted (above).
- `verify:calibration-ramp` NEW, 13 checks (4 at beginner level), 8/8 mutations caught. Screenshots
  `.tour-harness/calibration-ramp-week1.png`, `calibration-ramp-beginner.png`.
- Re-anchored (each mutation-tested, all caught): `test:calibration-search` (later blocks keep every lift but the ramp
  lift; saved weeks = the moved ones), `test:lift-plausibility` (a flagged lift prices week 1 as if never given; the
  old "< 150" proxy failed on a trap-bar estimate of 152.5 the flag had no part in), `test:exercise-today` (the cue's
  two sources), `test:block-swap-reach` 5b-5c (a day whose main lift has no ramp; fixture change only),
  `test:session-length` (the fallback; it caught a real 30-45 overrun), `test:week-note` (note shortened to fit 260).
- Budgets: `test:bundle` raised to measured plus a margin (575/579, 731/735, 1929/1932, 4204/4207).
- Derived sweep: 440 `test:` gates reading a changed file (or CLAUDE.md): 431 green on the first pass; 7 fixed above;
  `test:meal-quality` needs the live database (never runs in a cloud sweep); `test:coach-exam-fresh` red (red on main
  too, and any prompt change keeps it red until the exam is re-run on his machine). A targeted 34-gate re-run after the
  late edits: green after the two fixes; the 26 readers of quality-score.ts and 45 readers of CLAUDE.md, green after the
  last edits. Drivers: `verify:calibration-ramp` + 10 for the touched screens, all green.
- `test:quality`: 11.76 / 12 (committed 11.73), 0 of 9,216 under 7.2. First run failed its rise check
  (`calibration_not_conservative` 0 -> 2,293, `load_not_progressing` 0 -> 1,260: the scorer reading a ramp lift by the
  old design); the scorer now exempts a `calibration_ramp: 'first'` lift from both (proved to bind, 3/3 mutations).
  Both counts before 12 Dec are not comparable (CLAUDE.md says so).

## Not done / next

- The block ramp re-anchors on Finish only; `sweepCalibrationWeek` (other logging roads) reads the testing week only.
- A rebuild ("Update my plan", Profile, injuries) regenerates later blocks from the standards table, losing the ramp's
  later-block prices until the next ramp session. keep-his-lifts carries logged weights, not these.
- The ramp at a stated kit limit falls back to the testing week's stated-limit cue (no new words written for it).
- Deploys: frontend on merge; `chat-gemini` (why-sheet, app map). No migration.
