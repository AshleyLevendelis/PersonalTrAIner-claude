# All 850 exercises in and approved

Ashley, 2 Jan 2027: *"movekit had 850 exercises, make sure all are in"*, and *"A goal for the app is to have all 850 exercises as approved exercises."* This plan says what "in and approved" is for each kind, in what order they come, and how so many fit. The full sorting, name by name, is not in this repository (the maker's list may not be published as a set); it is handed on beside it.

**Approved means**: it is found in search, can be added, swapped in and logged; it has its joints, kit, level, how it is weighed and its pregnancy answer, each read by a person from how the move is done; and the hard stops hold on it on every road. Whether a PLAN picks it is a second question, asked one exercise at a time: only where it is the better choice for that person.

## The 850, sorted (2 Jan 2027, CSCS, every row read by name and kit; the clip is watched when its batch is built)

| | How many | What happens to them |
|---|---|---|
| Already ours, with its clip | 209 | done on the clips branch |
| The same movement as one of ours under another name | 46 | its clip joins ours; never a second entry, or a history splits in two |
| A version of one of ours (another grip, angle, stance or tool) | 204 | its own name and history, priced from the lift it is a version of, his to pick, never a plan's (his 3, 4 and 28 Nov 2026 rulings). About 55 of them are already in |
| New, and a plan should use it: **batch 1** | 55 | BUILT here (58 entries: three of ours have no clip) |
| New, and a plan, a circuit or a warm-up should use it: later batches | 101 | below |
| New, right for somebody who asks for it, and never a plan's first choice | 82 | own entry, searched, added and logged |
| A stretch, mobility drill or cardio | 87 | warm-up, cool-down and cardio lists |
| A top coach would not prescribe it | 66 | Ashley decides: find-and-log only, or leave out |

## Batches

1. **Home kit, straps and sore joints.** BUILT 2 Jan 2027.
2. **Clips that join ours, and the versions** (46 and about 145 still to add): names and parents only, on the shelf that loads after the app opens. Cheap, and the biggest step in the count.
3. **Everyday strength in a gym, and for a sore back**: sled, landmine and long-bar rows, medicine ball throws, racked carries, get-ups, the back-extension bench. This is the gap the sheets name first (a functional week for a sore back is led by machines).
4. **The rest of the straps, and sliders and a big ball.** A slider and a ball each need a tick, by the road below.
5. **Small jumps and landings**, easiest first, for the athletic styles and field sports: always behind the landing stops (joints, a health tick, pregnancy, from 65).
6. **Stretches, mobility and cardio** (87): the warm-up's and cool-down's own lists and the cardio list, not the lifting catalogue. Nothing is ever given FOR a neck (his ruling, 29 Aug 2026).
7. **Asked-for only** (82), then whatever Ashley decides about the 66.

## How so many fit (measured 2 Jan 2027)

- A full catalogue row costs the download 114 bytes compressed, 72 of them its words (four cues and a line on why). A version costs about 15.
- **Two shelves, and both exist.** The PLAN shelf loads with the app, because a plan is made, and a session opened, without waiting: `exercise-db.ts` and now `exercise-sheet-rows.ts`. The OPEN shelf loads once the app is open and is saved to the phone with the rest of it (`near-copies-loader.ts`, the offline list), so it works in a gym with no signal: versions today, and the 82 and the 66 when they come, each a short row that names its parent or carries its own stops.
- So about 100 more plan rows are 11 to 12 kB, and about 400 open-shelf rows about 20 kB that no first screen waits for. Nothing new had to be built for the size. If the plan shelf ever has to shrink, its words can move to the open shelf (they are two thirds of it): not worth doing yet.
- **The old generator never sees a new row** (`sheet_only`): its two filters over the catalogue leave them out, so a plan it made, or makes, does not move by an exercise.

## Kit

His 3 Nov 2026 ruling, "Known kit + a few". **Suspension straps are the tenth tick** of the kit list, on setup's one kit screen, on Profile and in what the coach may record. No home choice assumes them, no question was added, and nobody's plan changes until they are ticked or said. Sliders and a ball go the same way in batch 4: one line in `kit-list.ts`, one in each of the two functions' item lists.

## What each new plan row must answer, and where it is held

Its row (`exercise-sheet-rows.ts`): pattern, tier, muscles, kit, joints it loads, joints that keep it out, joints it is given for, level, price, our own words. Its pregnancy answer (`pregnancy-rules.ts`), read by the POSITION it is done in. Whether a starter waits for it (`first-block.ts`), and a beginner from 60 (`older-beginner.ts`). Which sheet slot may pick it and for whom (`session-blueprints.ts`, and `blueprints.md` (v) beside it). `test:exercises-home` holds a table of those answers written by hand, apart from the row, and fails for a row with none.
