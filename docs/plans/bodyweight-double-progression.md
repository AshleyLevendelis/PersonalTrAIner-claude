# A bodyweight lift moves on when he does (4 Dec 2026)

His report, week 3 of an adaptation block, Upper Pull & Core: *"This is week 3 and prescribed pull ups haven't gone up
at all. Is that correct?"* The card: Chin-Ups, main lift, BW, 3 x 8-10.

## What was true (each re-read here, not taken from the lead's note)

- Today's card asks the log about a lift only when it carries a weight: `todaysCardWeights` filters to
  `suggested_load_kg` or `suggested_added_load_kg`, the summary's "next session" list does the same, `asksEffort`
  needs `suggested_load_kg`, `setNudgeFor` returns nothing on a bodyweight carry, `beatTargetOffer` skips it. So 3 x 10
  or 3 x 15 logged on a chin-up changes nothing he sees.
- And the line under a bodyweight lift could not have shown anything anyway: `LoadChip` returns early when there is no
  load source, before it draws the progression note, and `AddedLoadChip` never draws it.
- The printed range climbs by one rep a week at generation only. A week the mesocycle does not hold falls back to the
  base plan with no word (`TodayPanel`'s `mesocycle.find(...)?.days || plan`).
- A belt arrives only by calendar, in a strength or power block, for intermediate and up. Never earned.
- Decided work kept: `getAddedLoadProgression` (double progression on a belt) and the `added_load_kg` column exist and
  are used unchanged; this builds the bodyweight half below them.

## The build (CSCS decisions are the lead's; basis in BACKLOG)

1. `src/lib/bodyweight-progression.ts`, pure: last session's working reps (and the one before), the range, the
   effort answer, whether added load is open to him. Order:
   - deload, testing week, first session back: nothing (the plan's own week stands);
   - from 28 weeks pregnant: hold;
   - two or more sets under the bottom, or "Too hard": hold, with the reason;
   - every set at the top, or "Too easy": move on. Added load open (the lift takes it, not a beginner, not pregnant,
     and the plan already loads it or his kit holds dumbbells, a kettlebell or a weighted bag): OFFER +2.5 kg, never
     applied, the slower lowering named beside it. Else first time at the top: a 3-second lowering, same range; at the
     top again: one more rep than his lowest set, at least one over the range;
   - in the range: beat one of last time's numbers.
2. `todaysCardWeights` reads it for every bodyweight rep lift on today's card, into the same notes map, so the screen
   and the coach read one answer. A chin-up whose last session carried a belt goes through `getAddedLoadProgression`.
3. The row draws the line (`bodyweight-next-step`) with "Add 2.5 kg today" on an offer; a tap puts +2.5 kg on today's
   row only (the box fills with it, the set logs it as added weight, and next time the belt's own double progression
   takes over). Nothing is written to the plan.
4. Effort question on bodyweight rep lifts, with its own words; the set nudge says "harder option" on the next set when
   a set beats the top by 3+, never a weight.
5. Coach: today's bodyweight lifts join `lift_doses` with the line as their source; a why-sheet entry.
6. The base-week fallback says so on the card and in the console.

## Not changed

No generation file: generated plans are identical by construction. Assisted pull-ups keep their own path (the
assistance is the lever). The block-start beat-target offer stays loaded-only.
