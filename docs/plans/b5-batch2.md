# Builder B5, batch 2 (12 Dec 2026): the rulebook's remaining training rules

Source: `docs/research/coaching-rulebook-2026-12-10.md` (Decision 1 and T8; Decision 2 and T10; Decision 8, C5, C6), and
his 11 Dec "yes, go ahead with all six changes" (Decisions 1, 2, 3, 4, 5 and 8; CLAUDE.md). Every coaching call below is
CSCS, mine, under the delegation, unless marked. What exists today was traced from the code first (three read-only
traces, 12 Dec 2026); the facts quoted here are theirs, with file and line in the traces' reports, re-checked where I
build.

Order of work: A (cardio quality session) and B (hard-day budget) first, one change; C (main-lift variation) second; D
(the calibration ramp) is PLANNED HERE AND NOT BUILT until the lead has read this section, because it changes what the
printed plan says.

---

## A. One quality cardio session when hard sport is light (Decision 8, C5, C6)

**Today.** `cardio-days.ts:108` gives NO interval day when any sport counts as load (`sportSessionsAWeek > 0`), so a
single weekly hard class blocks the quality session the rulebook allows; the coach's conditioning week
(`conditioning-week.ts`) already allows one at 0-1 classes, so the two paths disagree. Placement (`chooseCardioDays`)
never looks at sport days.

**Rule (CSCS, mine, the rulebook's numbers).**
- Hard sport days a week = days of activities that count as hard by the app's existing test (`activityCountsAsLoad`:
  stated hard, or combat more than twice a week; his 11 Dec "a sport costs a notch only when HARD"). One definition, not
  the rulebook's "session RPE 7", which the app cannot read per session.
- 2 or more hard sport days: every cardio day is steady (unchanged for heavy sport weeks).
- 0 or 1: at most ONE interval day a week (the usual count, capped at one with a hard sport day), never on a hard sport
  day, the day before it or the day after it (24 hours clear). Where no day is clear, it is steady.
- The coach's conditioning week reads the same counter and the same clearance (it allowed the day straight after a class).

## B. The weekly hard-day budget (C6: "no more than 3 hard days a week counting hard sport, hard intervals and heavy leg strength; never two consecutive")

**Today.** No counter exists anywhere; three different "heavy legs" readers (`days-ahead.ts dayBriefOf`, the conditioning
week's regex, `HEAVY_TRACKS`). Goal conditioning can put an RPE 8 HIIT or an RPE 7 rowing brief on any day.

**Rule (CSCS, mine).**
- ONE reader, `hard-days.ts`: a day is hard when it holds a hard sport session, an app-prescribed cardio or conditioning
  session at RPE 7 or more, or a heavy-leg lift (the day's main lift a lower-body compound, knee or hip dominant, in the
  loading phase of the week). The other readers move onto it.
- What the app CONTROLS is the hard cardio and conditioning it adds; lifting days and sport days are his. So the budget
  is enforced by easing what the app added: an added hard session that would make a fourth hard day, or sit next to
  another hard day, is prescribed steady (RPE 5) instead, with its own note. A heavy-leg day next to a hard class is
  left (his days); the existing class-day reorder already moves heavy days off class days where it can.
- The scorer gains `hard_days_over_budget` (added hard work past 3 days or next to another hard day). New rule: counts
  start today.

## C. Main-lift variation by level (Decision 2, T10)

**Today.** A main lift is the base week's lift in every block (`exercise-plan.ts` block rotation, `baseTiers === 'main'`
never rotates); the scorer flags any change (`main_lift_changed_between_blocks`); his 16 Nov 2026 ruling "main lifts for
the whole plan". **His 11 Dec approval of Decision 2 is later and narrows it**: same main lifts for beginners; variation
for the levels past it.

**Rule (CSCS, mine, the rulebook's T10 mapped to the app's four levels; there is no months-of-training field).**
- Beginner: the same main lifts all plan (unchanged).
- Novice: the base lift for blocks 1-2, a close variation for blocks 3-4.
- Intermediate and advanced: the base lift for blocks 1 and 3, a close variation for blocks 2 and 4 (a change every
  block, coming back to the base lift, the rulebook's "return to the base lift"; there is no test week in the plan).
- A CLOSE variation only, from an explicit map (same pattern, same implement family): Barbell Squats <-> Front Squat;
  Deadlifts <-> Trap Bar Deadlift / Sumo Deadlift; Pull-Ups <-> Chin-Ups; Barbell Bench Press -> Incline Barbell Bench
  Press. A main lift with no allowed variation (equipment, injuries, pregnancy, skill gate, his bans, a lift he swapped
  in himself) keeps the base lift; nothing else is ever invented.
- Load: a variation is a lift he has not done, so its first session is the card's existing find-your-weight session (the
  printed number is the variation's own estimate, `price_fraction` where it has one); the rulebook's "re-calibrate on a
  new variation" is D's ramp once it lands.
- The scorer's `main_lift_changed_between_blocks` flags only a change the schedule did not call for (its counts before
  today are not comparable for novice and above). The block offer and the block review read the base lift's history when
  the block is a variation's (to be checked: today a new lift has no history and the offer simply does not fire, which
  is the safe side).
- Costs, named: the day label must name the variation (the label reads the day's own exercises); a whole-block swap he
  made is a block's only, so nothing of his is overridden.

## D. The first-session calibration ramp (T8; Decision 1's printed-plan half). PLAN ONLY, NOT BUILT

**What exists (traced).**
- One testing week, week 1 of the plan only (`exercise-plan.ts:9460`), skipped only with known lifts, not a beginner and
  a stated body weight. Its weights are the standards estimate times 0.55 (beginner), 0.70 (novice), 0.85 (intermediate,
  advanced), 0.70 at most from 60. The card's "How was set N?" (Easy / About right / Hard) moves the next set; the sets
  are read back (`calibration-anchor.ts testingWeekEvidence`: Epley with the reps left, carried to next week's top at 2 in
  reserve, capped 1.1x / 1.2x what he lifted and one session's ceiling) and rewrite the rest of BLOCK 1 only.
- The build-up ladder is a fixed share of the printed weight (40/60/80% heavy, 40/65 moderate, 50 light); it never aims at
  a target effort.
- The printed plan's unverified ramp (`load-prescription.ts:2338`) holds every unlogged number at or under the standards
  estimate (his 3 Dec rule). No estimated max is stored per lift; blocks 2-4 are priced from the standards table again.
- A never-logged lift's first session on the card is a find-your-weight session at the testing week's price.

**Gaps against T8.** (1) The testing week is one week at a discount, not a ramp in a session. (2) Nothing re-calibrates at
a block start or on a new variation. (3) Blocks 2-4 forget what block 1 found (the card follows his log, the printed plan
does not). (4) Short sessions get no special case.

**Proposal (CSCS, mine; the lead to read before I build).**
1. **The ramp replaces the discounted testing set for each day's MAIN lift** (one per pattern per day, the rulebook's
   "per primary pattern"): the card's build-up for that lift becomes a calibration ramp: 8 light, then about 25% steps
   with the reps falling, to a TARGET set of the day's reps at 2-3 in reserve, about 4-6 sets, 6-8 minutes. Set 1 of the
   working sets IS the target set; "How was it?" (the existing Easy / About right / Hard) is asked there, as today. The
   printed weight beside it becomes the estimate (no 0.55-0.85 discount on that lift), shown as "aim for about X".
   Accessories keep the testing week as it is (a discount and the probe): a ramp per accessory would cost the session.
2. **Beginners**: the ramp is the only test (no testing-week discount on the main lift either), with the lighter beginner
   ladder (two rungs) and a "stop the ramp early if it feels heavy" line; the barbell's empty-bar start where the lift is
   a barbell lift. Never a maximal set.
3. **Stored, not recomputed**: the target set's estimated max is kept with the set (an `e1rm_kg` read from the log, no
   new column: computed from the logged set and its answer, the existing Epley-with-reserve, in one function).
4. **The printed plan follows it**: once a lift has a calibrated estimated max, every later printed week prices that
   lift from it (at that week's reps and effort), not from the standards table, and the 3 Dec "never past the estimate"
   clamp no longer applies to that lift. Still capped per week by one session's ceiling (10% lower-body compound, 5%
   else) from the week before, and by the kit ceilings. Unlogged lifts keep the 3 Dec rule.
5. **Re-calibrate at each block start and on a new variation (C)**: the first session of a block's main lift (or of its
   variation) is a short ramp to the target set from the carried estimate (two rungs); its answer re-anchors the block.
   This REPLACES the block-start OFFER for main lifts (his 10 Oct "Offer it": the offer existed because nothing tested
   the number; a ramp that tests it in the session is the professional answer, and the printed number only moves from
   what he lifts). **This reverses one of his rulings, so it is flagged for him through the lead before it is built.**
6. **Short sessions (20-30 minutes)**: no extra ramp sets; the first working set is the calibration (the rulebook's
   exception), its answer adjusting the next sets as the probe does today.
7. **Never for**: a deload, a first session back from a long break (the layoff rules already ease it), pregnancy from 28
   weeks (weights hold), a lift with a flagged joint (the testing week's discount and the probe stay: the conservative
   side), or a lift with a known weight he gave.

**Costs, named.** A week-1 main-lift session gets about 2-4 minutes longer than today's discounted set 1 (the ramp has
one or two more rungs than the build-up it replaces); the 20-30 minute rule keeps short days whole. "Testing week" copy,
the tour line, the coach's app map and the why-sheet all change. Printed weights for calibrated lifts will rise past the
standards estimate where he proved more (the point of Decision 1), so on-plan load figures before this are not
comparable.

**Gates it will need.** A pure planner (ramp sets for a lift), its use on the card (`verify:` driver: week 1 shows the
ramp and the aim), the printed plan pricing from a calibrated max (generation with a fake log), the block-start
re-calibration, and every testing-week gate re-read.

**Questions for the lead (decisions that are not training science):** whether item 5's change to his "Offer it" goes to
him first (my recommendation: yes); the wording of the ramp's lines (his band).
