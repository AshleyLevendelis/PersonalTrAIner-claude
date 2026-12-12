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

## THE LEAD'S REVIEW OF 3d32785 (12 Dec 2026, 17:33): NOT MERGING YET. FIX ALL OF THIS ON `claude/b5-d`

B5g stopped here at about 300k context and handed over; nothing below is started. The rulings are CSCS, the lead's, and
every one FAILS SAFE. Line numbers are as of `3d32785`. Paths are `calibration-ramp.ts` / `calibration-anchor.ts` unless
named.

### HIGH
- **H1. One evidence reader.** `calibratedMaxKg` (:154) takes every non-warm-up set and reads an untyped tick as 0 in
  reserve. Ruling: the later-block max uses EXACTLY block 1's evidence rules (`testingWeekEvidence`,
  calibration-anchor :114-135):
  - an untyped tick is "done as prescribed", never extrapolated;
  - `repsLookImpossible` and confirmed outliers are left out;
  - drop sets are left out;
  - the max is capped at 1.1x/1.2x the heaviest weight lifted.
  One reader for both, never two answers. Suggested shape: factor the e1rm-with-the-rules out of `testingWeekEvidence`
  and have `calibratedMaxKg` call it.
- **H2. The block re-anchor and the offer skip key on the STORED mark.** `slotTests` (:147), `planBlockAnchors` (:309)
  and `beat-target-offer.ts` :220 re-check no exclusion. Ruling: at Finish, re-run `rampExclusion` on today's state:
  pregnancy, a flagged joint or ease-off, a layoff or first session back, a profile not read, a deload. If it is
  excluded, there is no re-anchor and the lift keeps the block-start offer. A layoff-eased session must never lower the
  block.
- **H3. Not known keeps the estimate.** `todays-card-weights.ts` :801: with the profile not read the ramp is dropped but
  the undiscounted estimate stays. Ruling: not known gets the testing week's discount, as the comment promises. The gate
  must assert the WEIGHT, not only that the mark is gone. (`testingWeekFactor` needs a profile: with none, use the
  smallest factor, 0.55.)

### MEDIUM-HIGH
- **M1. Finish does not see what the card saw.** Finish (App.tsx :2919) passes the raw profile, and the anchor hard-codes
  `layoffEases: false` / `knownLift: false` (:436-437). Ruling: Finish uses the same profile the card used
  (`poolProfile`, ease-offs included) and the real layoff and known-lift facts. The summary preview (TodayPanel's
  `planNow`) and the saved plan must agree.
- **M2. Estimated weeks are stamped as history.** `priceLaterBlocksFromMax` stamps the weeks it writes
  `load_from_log: true` (:500), which exempts them from the coherence clamps and lets the coach call them history.
  Ruling: these weeks are estimates. Give them their own source, never `load_from_log`. They stay inside the clamps, and
  the coach calls them "estimated from his testing week" (`coach-load-source.ts`). A ceiling hit there records a
  `load_hold`.
- **M3. The full ramp drops the testing week's age cap.** `rampPriced` drops `testingWeekFactor`, including the from-60
  0.70 cap (MUST 4). Ruling: from 60, or with age not known, the lift gets the LIGHT ramp. It aims at the discounted
  testing price and never prices later blocks, the same treatment as beginners. Add age 60+ and unknown-age fixtures.

### MEDIUM
- **M4. An edit wipes the ladder and keeps the mark.** Any edit to a ramp day (`settleWeek` -> `rebuildWarmup`)
  silently replaces the ramp ladder while the mark and the estimate price stay. Ruling: every edit path re-applies
  `withCalibrationRamp` after settling, or clears the mark AND restores the discounted price. Never the mark with the
  wrong sets.
- **M5. Later blocks are re-priced on every open.** `priceLaterBlocksFromMax` re-runs on every open and overwrites
  hand-set weeks. Ruling: the evidence is used once (the `calibration_anchored_kg` pattern), and it never overwrites
  `weight_set_by_user` or a lowering made by another road.
- **M6. An unrecognised level reads as known.** An unrecognised or mis-cased level reads as a known non-beginner (:99,
  against `catchUpBarred`). Ruling: normalise the case. Anything not one of the known levels is NOT known, so no ramp.

### LOW
- **L1. The deleted guard.** I deleted the guard checking that the base-slot index and the stamp agree after it bound
  on 0 of 324 plans. Either measure it on the 9,216 grid or restore it. A lift must never ship at the estimate without
  its mark.
- **L2. The time fallback.** It must also apply to a day already over his time (exercise-plan.ts :7724, the
  `estimateDaySeconds(day) <= maxSeconds` condition).
- **L3. Every surface draws what is shown.**
  - The cue must name the rows actually drawn after the set-1 re-work (SetGrid :346, the build-up re-derived toward a
    typed set 1).
  - Peek and the Week view must draw the stood-down form for conditions already known.
  - The warm-up chip's minutes must count what is drawn.

### FIXTURES AND THE REST
- §5-6 of `test:calibration-ramp` run on one intermediate profile, age 34, with typed answers. Add: pregnant, a flagged
  joint, a temporary ease-off, a layoff, profile not read, age 66, age not known, untyped ticks, impossible reps, and a
  drop set.
- The driver: at least one stood-down case on screen (e.g. `&exp=` a known fixture plus a seeded layoff, or a temporary
  ease-off if the harness has one).
- Mutation-test every new check.
- `effective-constraints.ts` :89 turns an unknown injuries list into `[]` when an ease-off exists. Make it stay unknown.
- Update BACKLOG (the findings, the rulings with their basis) and this handover, push, and message the lead the tip.

### Tools that helped B5g
- `/tmp/claude-0/s/150740143992/scratchpad/mut.py FILE OLD NEW "GATE CMD"` applies one mutation, runs the gate and
  restores. Run mutations SERIALLY: two on one file at once clobber each other, and a mutation running during a sweep
  feeds the sweep mutated source. The scratchpad may not survive; it is 25 lines.
- The derived sweep: every `test:` script whose source names a changed module or CLAUDE.md (440 gates, about 70 min at
  `xargs -P 4`). Report files (`quality-report.txt`, `audit-report.txt`, `differentiation-audit-report.txt`) must be
  reverted before committing: the pre-commit hook refuses them.
- `test:quality` takes about 25 minutes. The harness rebuild before a driver is `npx vite build --config
  .tour-harness/vite.config.ts`.

## B5h (12 Dec 2026): THE LEAD'S REVIEW OF 3d32785, FIXED ON `claude/b5-d`

Every item above is done; BACKLOG's B5h entry has each fix, its basis and what was measured. In short:

| Item | Where | Gate |
|---|---|---|
| H1 one evidence reader (drops, impossible reps, ticks, the cap) | `calibration-ramp.ts readTestedSets`, `calibratedMaxKg` -> `RampEvidence`; `testingWeekEvidence` reads it | `test:calibration-ramp` §1b, §5 |
| H2 + M1 the card's question at Finish and the offer | `ramp-today.ts rampHoldsToday`; `planCalibrationAnchors(..., { layoffEases })`; App Finish passes `poolProfile`; `beat-target-offer.ts blockRampHolds` | §6, source checks |
| H3 not known keeps no estimate | `todays-card-weights.ts standDownFactor` (0.55) | §4 |
| M2 an estimate, never history; inside the clamps | `load_source: 'ramp_estimate'`, `shownLoadSource`, `coach-load-source.ts`; coherence on a copy | §5 |
| M3 light ramp from 60 or age not known | `rampExclusion` (`LifterContext.age`) | §2, §3 |
| M4 an edit keeps the ladder | `warmup.ts withRampLaddersKept` | §3 |
| M5 evidence once; never over another road | `ramp_priced_max_kg`; `otherRoad` in `priceLaterBlocksFromMax` | §5 |
| M6 level normalised; unknown is not known | `lifter-context.ts knownTrainingLevel` | §2 |
| L1 the guard, both ways | `exercise-plan.ts shipCalibrationRamp` | §3 |
| L2 the fallback on a day already over | `withCalibrationRamp` | §3 |
| L3 every surface draws what is shown | SetGrid `onBuildUpDrawn`, `ReadOnlyDayList rampFacts`, `warmupAsDrawn` | §3, §4, driver 13-19 |
| effective-constraints :89 | `injuries-known.ts` | §2 |

Harness: `real.tsx` gives the Exercise tab App's `poolProfile` and reads ease-offs on mount.

Decided here and flagged to the lead:
- H1's cap is applied to every later WEIGHT (and the max never implies more than the cap at the tested reps), not to a
  one-rep max literally (that would print later blocks lighter than the sets he did).
- The sweep (another logging road) passes no day facts, so it never re-anchors a block ramp or prices later blocks.
- Open for the lead: should the testing week itself cap at 0.70 when the age is not known? (`testingWeekFactor` reads a
  missing age as under 60; the stand-down follows it so the card and the program agree.)

Mutations: 56 on `test:calibration-ramp` and 4 on the driver, all caught. Sweep: 475 derived gates, 7 red fixed or named
(BACKLOG's B5h entry); 74 drivers, 3 red at B5g's tip fixed; `test:quality` 11.76, 0 under the floor. `test:audit` and
`test:session-length-change` and the three drivers were red at B5g's own tip `3d32785`, not only after B5h.

Still open: `test:coach-exam-fresh` (the exam on his machine); deploys: frontend on merge, `chat-gemini` (why-sheet).
No migration.
