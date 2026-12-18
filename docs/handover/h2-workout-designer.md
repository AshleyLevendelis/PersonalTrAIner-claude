# Handover: builder H2, the workout designer (18 Dec 2026)

Branch `claude/workout-designer`, from `main` at 239670c. The BACKLOG entry "WORKOUT DESIGNER BUILT, AND THE HOME-FIX
REVIEW (JOB A)" is the full record; this note is where to pick up.

## Where things are
- `src/lib/offer-rules.ts` (synced to `supabase/functions/_shared/`): `saysNoGym` (fixed), `kitSaid`, `formatSaid`,
  `weekdaysSaid`, `designerWanted`, `itemsNamedByHim`, `designOf`, `GYM_SESSION_TOOLS` (four tools), `noGymWorkout`.
  Run `npm run sync:shared` after any edit.
- `src/lib/workout-designer.ts`: `designForProfile` (the chat's one call), `designWorkout`, `designerStop`,
  `circuitSafe`, `arrangeStations`, `shortBlock`. The no-kit case delegates to `no-kit-session.ts` unchanged.
- `src/lib/own-workout-repeat.ts`: weekly dates, eight weeks, trained days skipped.
- `src/lib/exercise-db.ts` `DESIGNER_STATIONS`: Assault Bike, Treadmill (Steady), resolved by `getExerciseEntry`, outside
  the generator's pool.
- `src/components/ChatAssistant.tsx` `buildOwnWorkoutProposal` (design, card rows, recurrence ask), the
  `propose_own_workout` apply (multi-day Instead, all or none) and undo (`insteadOfAll`), and the `start-circuit` button
  after the receipt.
- Wording: `designer-words.ts` `DESIGNER_WORDS` (all listed for his sign-off in BACKLOG).
- Coach: `chat-gemini/index.ts` own-workout tool (design 'designed', format, stations, rounds, work/rest, weekdays).

## Checks
`test:workout-designer` (103), `verify:workout-designer` (46), `test:home-workout` (56), seven `designer-*` exam cases.
Mutation harness used: a scratch script that applies one string edit, asserts it applied, runs the gate, and counts a
catch only with more failures than the zero baseline and as many checks run. A `verify:` driver prints its failures to
stderr: read both streams or every catch reads as a miss (it did, once, here).

## Open
1. A saved circuit started from Exercise on a later day: no round-timer Start there; its stations show "40" in the reps
   box. Either a Start on the own-workout card for an item set marked as a circuit, or store stations as cardio items.
2. Edit every occurrence of a weekly workout at once.
3. The 'nogym' backstop sentence offers a "no-kit workout" even when he named kit (only seen if the route misses).
4. The real model's choice: unproven until the exam runs after the `chat-gemini` deploy.
