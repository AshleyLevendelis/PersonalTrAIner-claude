# Handover: phase 3 workout types, the lead's review fixes (15 Dec 2026)

Branch `claude/p3-workout-types`, tip 8ef8cf9 plus this file. The first builder's context ran out before these fixes.
Read `docs/plans/workout-types.md` (as built) and the BACKLOG top entry first. The lead's list is in this order, with what
the first builder knows about where each lands.

## Map of what exists
- `src/lib/workout-types.ts`: the pass `withWorkoutTypes(days, profile, ctx)`. Steps in order: (1) class day
  (`classFormat`, ctx.classDay); (2) jump blocks (`withJumpBlocks` > `withJumpBlock`, inserted after the
  `tier_0_primer` drills, `jump_block: true`, `tier: 'tier_0_primer'`); (3) formats on goal conditioning
  (`buildFormat`, rotation by weekInBlock), else one own session (`own(true) ?? own(false)`: it PREFERS heavy legs);
  then the "keep one hard HIIT" step (review item 5 is this step).
- `src/lib/jump-gates.ts`: `jumpsHeldBack`, `personJumpsHeldLine`, `enjoyedTrainingContextLine`, `JUMP_INJURY_CODES`,
  `bmiOf`. Light (no catalogue).
- `src/lib/enjoyed-training.ts`: `WORKOUT_TYPES`, `enjoyedTrainingOf`, `classDayFrom` (used by `running.ts classDayOf`
  and `liftingDaysFor`; review item 9: the day is decided before any class format exists).
- `src/lib/training-format.ts`: `formatHow/formatActivity/formatRounds/easedFormat/formatStations`.
- `src/lib/hard-days.ts`: `easedPlanned`/`easedConditioning` keep a format (RPE 5). There is NO branch for 2+ hard sport
  days for app-added format sessions (review item 5).
- Generation: `exercise-plan.ts` ~9172 `typePool` = `getConstrainedPool(profile, exclusions, { skipStyle: true })`
  names. Review item 1: that pool does not apply `PREGNANCY_LATE_EXCLUDED` / the no-due-date late rule; the lifting road
  applies them at ~9473 (`pregnancyExclusionLate`). Easiest fix: filter `typePool` (and the jump move) through the same
  late-pregnancy check, plus `olderAdultExclusion` / beginner-60 impact, plus never-again bans (exclusions) and kit
  ceilings. Kettlebell Swings must be out while pregnant (ballistic).
- Coach: `coach-routes/enjoyed-training.ts`, `pending-action-executor.ts executeEnjoyedTraining`, ChatAssistant branches
  (search `propose_enjoyed_training`). `offer-still-holds.ts` currently shares the cardio-days case (fromWeek only): item 7
  wants a picks comparison like ChatAssistant's undo check (`pickKey`).
- Profile: `ProfileScreen.tsx` row "Training you enjoy" (each tap = `savePatch` = one rebuild offer per tap; lower item).

## The lead's items, with leads
1. Station pool hard stops (above). Replace test 5n's regex with the real `PREGNANCY_LATE_EXCLUDED` / impact / ballistic
   sets, a pregnant profile with NO due date.
2. Edit roads: add `settleFormatsAndJumps(weeks|days, profile)` that re-runs the station gates (ladder rung replaced from
   the same ladder, else the station dropped; a format left with <2 stations reverts to the plain conditioning) and
   removes any `jump_block` the gate now bars. Call it at the end of `settle-week.ts` (the shared tail, ~148 where
   `withinHardDayBudget` runs), the late-pregnancy single pass (`late-pregnancy-hold.ts`), and every rebuild road
   (`rebuildFromCurrentWeek`; keep-his-lifts `pregnancyBans` / undo).
3. Card-time stand-down: find `withRampStoodDown` (calibration ramp) and mirror it: today's card filters `jump_block`
   rows when `jumpsHeldBack(profileNow, …)` is non-null (use the person-level gate, block index from the plan).
4. Lighter/shorter roads (`lighter-today.ts`, readiness `readiness-controller.ts`, smart-blocks easier week and
   drop-the-extras, shorten / 20-30): drop `jump_block`; lighter caps `recommendedCardio.format` and class
   `plannedActivity` to RPE 7 and cuts rounds/minutes ~40% (use `easedFormat`-style rebuild, keep stations).
5. Keep-one-hard-HIIT step: skip when `hardSportDays(activities).size >= 2` (and ease formats to steady-style there);
   add sport (1 and 2+ hard days) and `cardio_days_per_week` fixtures to the test grid (section 5).
6. `jumpDays` cap: `effectiveRecoveryCapacity(profile)` (concurrent-activity.ts), not `recovery_capacity`.
7. `offer-still-holds.ts`: own case for `propose_enjoyed_training` comparing card `preconditions.before` to his picks.
8. Box Jumps / Broad Jumps need intermediate skill (catalogue skill demand), so a novice's or beginner's pick builds
   nothing silently. CSCS lead: a novice gets a low-skill jump only if one exists in the catalogue (check for a squat jump /
   pogo entry); otherwise add a `jumpsHeld` reason ("level") and say it. Fix test 3n to use the person's own pool.
9. Decide the class day only when `classFormat` returns a format (else lifting keeps the day). `classDayOf` would need
   the pool; simplest: a pure "has three class stations for this kit" check shared by both.
10. "Not known": App.tsx fills experience 'novice' and injuries [] when unread. Mirror `calibration-ramp.ts`'s reading
    (`lifter-context.ts lifterContextOf` / `catchUpBarred`), not the raw fields.

Lower: onboarding insert strip warning (App.tsx PENDING_COLUMNS path: say the picks did not save); Profile one offer for
the whole tap set (the 11 Dec days fix pattern); plan doc claims (`enjoyed_type_missing`, `jumps_when_barred`,
`measure:workout-types` do NOT exist: build or delete; own-session placement prefers heavy legs in code, doc says the
opposite: CSCS answer is heavy legs, hard work together, so fix the doc); Skater Bounds display (catalogued cardio,
prescribed 5-rep sets); test 5b oracle: independent literal cases (pregnant 20 weeks, 66, hips, beginner block 1, Other,
health condition) asserting no jump block and no barred station in generated plans.

## Rules the first builder followed (keep them)
- `test:workout-types` is ~40 s; mutation harness pattern in BACKLOG (prove baseline clean, count checks ran).
- `verify:workout-types` drives the real screens (real.tsx `?enjoy=`, profile.tsx `?enjoy=&age=`); setup fixtures in
  `.onb-harness/scripted.tsx` answer `enjoyedTraining: []`.
- No picks must stay byte-identical (192-plan hash vs main 8760ef9 matched).
- Bundle: keep the measured raise; lazy-loading the pass off first paint only if cheap.

## Status after builder P3b (16 Dec 2026): code in, NOTHING TESTED

P3b's context ran out. Everything below is committed and `tsc` is clean, but **no gate has been run, no new check
written, no mutation tested, no driver run, no BACKLOG entry, no doc fix**. The next builder starts by running
`test:workout-types` (expect failures where its old expectations changed: 2c, 3m, 3n, and possibly 5j/5o) and the
derived gates.

### Item by item
1. **Station pool hard stops: DONE in code, untested.** `workout-types.ts stationBarred(name, p)` + `gatedPool`. Pregnant
   at ANY stage (no due date included): pregnancy lists + `PREGNANCY_LATE_EXCLUDED` + anything ballistic/impact (swings
   out). Age: `olderAdultExclusion`, beginner-60 safeguards. Injuries not known or "Other": no impact/ballistic. Flagged
   joints: catalogue contraindications. Kit and bans come from the pool. `withWorkoutTypes` now uses the gated pool.
   REMAINS: replace test 5n with literal cases (pregnant, no due date: no Plank, Mountain Climbers, Kettlebell Swings,
   Walking Lunges, Push-Ups station).
2. **Edit roads: DONE in code, untested.** `settleFormatsAndJumps` (workout-types.ts): drops a jump block that is held
   back / not in `JUMP_MOVES` / ruled out; replaces a ruled-out station from its own ladder (easier rung first), else
   drops it; <2 stations reverts to `format.was` (new field: the conditioning it replaced; null = own session, removed;
   a class day becomes easy cardio, `W.classReverted`). Wired through `settle-week.ts settleWeekTypes / settlePlanTypes`
   into: settleWeek's tail (mayChange days, else the edited day; new `opts.exclusions`), the ban road (every week, the
   ban's exclusions), the ease-off loop (`plan-adaptations.ts`: a conflicting jump block is dropped never replaced; a
   day whose formats change counts as changed), `holdLatePregnancyWeeks` (pool-less settle), and `rebuildFromCurrentWeek`
   after keep-his-lifts (forward weeks, ease-offs laid over, trained days protected). REMAINS: tests per road;
   `undoKeepingPregnancyRules` not touched; kit-change road assumed to share the ease-off loop (CHECK).
3. **Card stand-down: DONE in code, untested.** `withTypesStoodDown` in TodayPanel (`useMemo` over the resolved
   workout) and ChatAssistant's `resolveChatToday`. No profile = jump block stands down. REMAINS: a driver.
4. **Lighter/shorter roads: DONE in code, untested.** `training-format.ts lighterFormat / lighterTypesDay` (jump block
   dropped, format ~60% rounds, RPE <= 7, `lightened` flag, `W.lighterFormat` line). Wired: lighter-today, coach volume
   today (`volumeStepForWeek`), `readinessLighterDay`, `easierWeek`, `dropExtras` (jump block is an extra),
   `shortenDayTo` (before the filler yield). REMAINS: tests; check undo of lighter-today restores the jump block (it
   uses the pre-change day, so it should).
5. **2+ hard sport days: DONE in code, untested.** Keep-one-hard-HIIT skipped and every format/class eased
   (`easedConditioning`/`easedPlanned`, now exported from hard-days.ts). REMAINS: sport fixtures (1 and 2+ hard days)
   and `cardio_days_per_week` in grid section 5.
6. **Jump days cap on `effectiveRecoveryCapacity`: DONE, untested.**
7. **offer-still-holds: DONE, untested.** Own case comparing live picks to `payload.before` (ChatAssistant now puts
   `before` in the payload). REMAINS: a check.
8. **Jump skill: DONE, untested. CSCS decision (record in BACKLOG):** the catalogue has no low-skill jump (no squat jump
   or pogo), box and broad jumps need intermediate, so a beginner or novice is held back with new reason `level`
   (`first_block` removed: unreachable). Contacts row for beginners removed. Skater Bounds taken out of the jump ladder
   (`JUMP_MOVES` = Box, Broad): it is catalogued as timed cardio. REMAINS: tests 2c, 3m, 3n rewritten; Profile and coach
   line now say the level reason.
9. **Class day only when a class can be built: DONE, untested.** `exercise-plan.ts classSessionPossible(profile,
   exclusions)` (gated pool + `classFormat`), passed as `canHoldClass` through `liftingDaysFor`/`classDayOf`/
   `classDayFrom` (default true for other callers). REMAINS: a test (thin pool keeps its lifting day).
10. **Not known: DONE, untested.** `training-level.ts LEVEL_NOT_READ` + `knownLevelOf`; App marks a missing level and
    injuries list (both columns are NOT NULL, so a no-op in practice); `jump-gates` and `lifter-context` read
    `knownLevelOf`. REMAINS: a test.

### Lower items
- Onboarding insert strip warning: DONE, untested (`W.picksNotSaved` banner when `enjoyed_training` was dropped).
- Profile one offer per tap set: DONE in code, untested, NOT driven (draft + "Save" button + commit on sheet change,
  the days pattern). `verify:workout-types` and any driver tapping the picks must tap Save now. CHECK the commit-on-
  sheet-change effect: it runs on mount with no draft (harmless), but confirm the row's sheet really changes `sheet`.
- Plan doc claims and heavy-legs placement: NOT STARTED. Code places an own session on heavy legs first (comment
  updated); fix the doc's "not heavy legs" line, delete `enjoyed_type_missing`, `jumps_when_barred`,
  `measure:workout-types` (or build them), fix the jump table (beginner/novice now none; advanced box > broad).
- Skater Bounds display: resolved by removal from the ladder (above).
- Test 5b independent literal cases: NOT STARTED.

### New wording for Ashley (coach-voice `WORKOUT_TYPE_WORDS`)
`jumpsHeld.level`, `classReverted`, `lighterFormat`, `picksNotSaved`, `savePicks`.

### Not run
tsc only (clean). No `test:`, `verify:`, bundle, no-dead-code, functions-parse, app-decisions, coach-prompt-budget or
quality run. Watch `test:bundle` (TodayPanel and ChatAssistant now import workout-types statically) and settleWeek's
cost (it builds a pool only for weeks holding a format or jump block).

## Status after builder P3c (16 Dec 2026): tested, two fixes, sweep pending in this file's last lines

- `test:workout-types` 81 checks (was 55): 2c, 2l, 3m, 3n rewritten for the level gate; 3o (no Skater Bounds); 5q seven
  literal cases on generated plans (pregnant 20 weeks, pregnant no due date, 66, hips, beginner block 1, "Other", high
  blood pressure) against a hand-written barred list, never the gate; section 7, one check per review item on the real
  road functions (settleWeek, the ban, the knee ease-off, the late-pregnancy pass, lighter today, readiness, easier week,
  drop extras, shorten, the coach's tap check, classSessionPossible, LEVEL_NOT_READ). 7m, 7u, 7x are source-only.
- Fix 1 (CSCS, P3c): from 65 (a beginner from 60) no impact STATION (skipping, jumping jacks, burpees, high knees);
  swings stay. Fix 2: the why-sheet's jump line said beginners get jumps from block 2; corrected, plus lines for the
  station gate and the lighter day (`test:app-decisions` required one for training-format.ts).
- `verify:workout-types` 13 checks: D3/D4 drive the Save button (one offer for two taps); C3 is today's card at 66 on a
  plan made at 30 (`real.tsx ?liveAge=`).
- Bundle ceilings raised to measured +1 (595 / 751 / 1986 / 4319). `test:hard-days` 8h accepted `exclusions` on the ban road.
- Full sweep done (see the BACKLOG entry): everything green except no-database gates and the stale coach exam (also red
  on main). Quality identical to main. Left: the picks-not-saved banner and the coach's reading of today are
  source-checked only; the coach exam needs a run after the `chat-gemini` deploy.

## P3d, the re-review's gaps (16 Dec 2026)

Each item, where it landed, and its check (`test:workout-types` section 8 unless named):
- A. Undo after the due-date rebuild: `keep-his-lifts.ts undoKeepingPregnancyRules` ends in `settlePlanTypes` from
  `fromWeek` (App passes `context.isProtected`). 8a.
- B. Bans from one source: `standing-exclusions.ts` (App sets it where it compiles the bans); `settleFormatsAndJumps`
  joins it in its `ok()`, pool or not; `exercise-plan.ts typesPoolFor` joins it for generation, the class day and the
  low-recovery days. 8b, 8c.
- C. `workout-types.ts barredByBan`: catalogue family, else a version's parent, never the substitution group. 7k
  corrected (the heavy swing is no replacement), 8d.
- D. `ReadOnlyDayList typesFacts` (stand-down plus each row's stored index), the peek (`peekDrawn`, `peekTypesFacts`), the
  week view and Program (`drawn`). 8e/8f source; `verify:workout-types` C4-C6.
- E. `stationBarred`: a level not read at 60-64 is barred. 8g.
- F. Class days on lighter-today, readiness, easierWeek, dropExtras, shortenDayTo (10 minutes at least); the
  "no set left" refusal still eases the format. 8h, 8i.
- G. `plan-adaptations.ts withFormatBack` on an ease-off ending. 8j.
- H. `daysDroppedForRecovery(profile, exclusions)`, generation passes them. 8k.
- I. `format.was === undefined`: easy cardio at its minutes (`W.formatReverted`), never deleted. 8l.
- J. The grid varies sport and cardio days (5r). It found a class day alone, in a deload, with two hard sport days left
  at RPE 6: the easing now runs after every step, class day included.
- Profile's held line reads the draft (`verify:workout-types` E1); closing the dialog with a tap unsaved saves it and
  offers the rebuild (E2: it already did, now held). "yet" gone from `jumpsHeld.level` and the why-sheet (8m).
- Mutations: logic 19 tried, 18 caught, 1 equivalent (simplified away); screens 6 tried, 6 caught; the re-anchored
  `test:day-length` pin 1 of 1.
- Bundle ceilings at today's measured size + 1 (596 / 752 / 1989 / 4322).
- Sweep: see the BACKLOG entry (576 of 585 logic gates green at 95ea94d, every red explained or fixed and re-run;
  `test:quality` green alone; 129 drivers green, four of them only alone).
- Not done: a real phone; the index mapping in the read-only list (a menu edit from a stood-down day reaches the stored
  row) is held by code and a source check only, no driver taps an edit on such a day.
