# Meal bands, the rulebook's way (Builder M2, 11 Dec 2026)

Authorisation: Ashley, 11 Dec 2026, in the lead's conversation, "yes, go ahead with all six changes", approving the
coaching rulebook's verdict on his decision 4 (`docs/research/coaching-rulebook-2026-12-10.md`, Part 2 Decision 4;
Part 3 N6, N9, N11; Part 8 rank 9). It REPLACES his 18 Oct 2026 "Tighter meals, 10%" (calories ±5%, protein
0.95-1.10×, carbs and fat ±10%) as the way a day is JUDGED for him.

## The map: one set of bands was doing two jobs

`meal-generation.ts` held one definition (`macroOnTarget` / `dayVerdict`) used for two different things:

| Job | Readers | What it should be |
|---|---|---|
| **The planner's aim**: which days and dishes the engine accepts | `assembleDay` search tier, the quiet-resize estimate, `meal-rotation` days, `hold-around-pins` and `day-as-shown` (resize the rest of a day?), fresh-fit and top-up "fit" (`meal-generation:902`, `meal-top-up:83`), `describeOtherChanges` "a different dish so the day still fits" | Aims close, but never rejects a day for a carb/fat split the rulebook calls fine |
| **The grade said to him**: "on target", a named miss, a warning, an offer | `dayVerdictLabel` (Nutrition's planned line, the upcoming day card, the Week view rows), `namedMiss`, the day-move / knock-on / rebalance "drifts off target" warnings, the refit offer's trigger, MealPlan's lit protein, the week average line (Nutrition and the coach) | The rulebook: calories in colour bands, protein a floor, carbs and fat shown, never graded |

So the two are split: the planner keeps its own bands; everything said to him reads a new grade.

## The grade (new, `src/lib/meal-day-grade.ts`, no imports but types)

- **Calories, one day**: green within ±10% of target, amber 10-20%, red beyond 20%.
- **Protein is a floor**: met at 0.90× target or more; under it the day is at least amber and the line names it;
  above about 1.40× a neutral note ("protein high"), never a miss. No upper penalty below that.
- **Carbs and fat**: shown (rings, rows, the planned macros), never graded, never named as a miss.
- **The day's band** = the calorie band, raised to amber when protein is under the floor.
- **The week** (Monday to Sunday, his 15 Oct ruling, the existing `weeklyAverage` reader): the mean calories of the
  finished days he logged; **on track** within ±10% of target; the verdict words only from 3 logged days (a mean of one
  or two days is a day, not a week). Protein's mean against the floor. The weight trend decides whether the plan works:
  the coach is told so, nothing in the app grades a week red.
- One label function (`dayGradeLabel`): "on target" | "on target · protein high" | "320 kcal over" | "protein 18 g
  under". Calories are named whenever they are past green.

Numbers chosen within the rulebook's ranges, mine (nutrition at the population level, CSCS delegation):
- the week band at **10%**, not 7%: a week of green days must never read "off", and logging error is 10-20%;
- the week verdict from **3 logged days**.

## The planner's aim (changed, still in `meal-generation.ts`)

| | Before (18 Oct) | After |
|---|---|---|
| Calories | ±5% | ±5% (unchanged: a planner aims close) |
| Protein | 0.95-1.10× | 0.95-1.20× (floor kept with margin over the 0.90 grade floor; the upper widened because a little more protein is never a fault, kept at 1.20 so the plan does not lean on protein for calories) |
| Carbs | ±10% | ±25% (his chosen split still honoured, loosely; the pre-18-Oct band) |
| Fat | ±10% | ±25% |

The fit score still pulls every day toward all four numbers, so among accepted days the closest split still wins
after variety and likes. Basis: N6 (after protein, carbs and fat are a flexible split; matched-calorie trials show no
difference in fat loss), N11 (swaps keep the profile within about 10% is about a swap, not a day).

## CSCS / nutrition review (the five questions)

1. **Effect**: the plan still aims at ±5% calories and the protein floor; what loosens is the carb/fat split, which
   matched-calorie, matched-protein trials say does not change body composition. The grade stops punishing logging
   noise and honest high days.
2. **What it takes away**: a guarantee that a planned day sits within 10% of his chosen carb/fat split. Bounded at 25%.
   A day may read "on target" at +9% calories; the week mean catches drift.
3. **Fundamentals**: protein (the deficit's protected number) keeps its 0.95 floor in the planner and 0.90 in the
   grade; energy balance is judged on the week, which is what body composition follows.
4. **Redefines a floor**: YES, deliberately and stated: "on target" now means the rulebook's bands. **On-target counts
   before 11 Dec 2026 are not comparable** with counts after, for both the planner (`withinTolerance`) and the grade.
5. **Scope**: population-level performance nutrition; no clinical diet. Kidney disease (the one reason to cap protein)
   is the GP's, as the rulebook says.

## Collision with an earlier ruling, put to the lead for Ashley

His 12 Nov 2026 ruling: a day's miss is **never amber** on Nutrition (the warning amber reads as the carbs colour). The
rulebook asks for green / amber / red bands. Built so both hold: the bands are marks, not the amber colour — green is
mint (as "on target" already was), amber is a hollow ring in the ordinary text colour, red is the warning triangle he
already has. The band is also spoken (aria) and carried as `data-band`. If he wants true amber and red colours, that
reverses his 12 Nov ruling and is his call.

## Surfaces

- Nutrition, today's planned line and an upcoming day's card: the band mark and the grade's words.
- The Week view: each day's band mark and words; a line under the days with the planned week's mean calories and
  "on track" or how far off a day on average.
- The week-so-far line (Nutrition and the coach's facts): mean, "on track" or "about N kcal a day over/under",
  protein against its floor.
- Refit offer: only when today's planned day is not green (the anti-nag ruling, now at the grade).
- Day-move, knock-on and rebalance warnings: only when a day goes from green to not green, and never name carbs or fat.
- Home shows rings and no verdict: unchanged.
- Coach: the rulebook (`COACH_RULES`) gets one short paragraph (day loose, week decides, protein a floor, carbs and fat a
  free split); `app-decisions` gets the new lines. Needs the `chat-gemini` deploy.

## Not changed, named

- Freestyle keeps its own line; its protein floor moves 0.95 -> 0.90 and its calorie band stays 10%, read from the grade
  module, so the app has one protein floor and one day band.
- The coach's "low protein three days running" pattern stays at 80%: it is a nudge threshold, not a grade.
- Eating-out "never below 95% of its protein" is a sizing rule for the other meals, unchanged.

## Measures (before and after, same tree otherwise)

`measure:meal-variety`, `measure:meal-repeats`, `measure:deep-pool`, `measure:meal-fresh-fit`, and days on target
under the old and new definitions side by side (a new `measure:meal-bands`).
