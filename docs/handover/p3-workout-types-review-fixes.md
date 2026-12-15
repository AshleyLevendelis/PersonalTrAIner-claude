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
