# New workout types: circuits, HIIT, classes, jump training (phase 3 of 3)

His ruling, 15 Dec 2026: **"One optional setup question (Recommended)"**. Setup asks "Any training you enjoy?" with four
taps (circuits, HIIT, classes, jump training) and Skip. The plan includes what he picks, inside his goal and his safety
rules; it can be changed on Profile or by asking the coach. Phases 1 and 2: `smart-blocks.md`, `readiness-checkin.md`.
Every training number below is mine under the CSCS delegation (basis in BACKLOG); every sentence a person reads is in
`coach-voice.ts` and is flagged for his review.

## Traced first (15 Dec 2026)

- **The week already has the slots.** The goal's conditioning (`recommendedCardio`, non-filler, on lifting days) is placed
  and its minutes are already paid for by the sizing passes; the cardio days (`cardio-days.ts`) take whole days out of
  lifting through ONE function (`running.ts liftingDaysFor`) and are added back week by week as `plannedActivity`.
- **The timers already run the formats.** The round timer has Tabata (8 x 20s/10s) and EMOM (`style: 'emom'`); a planned
  session with `rounds` gets Start and a one-tap log (`planned-rounds.ts`, `PlannedSessionHero`).
- **The hard-day reader already counts them.** `hard-days.ts isHardPlanDay` counts any planned session or non-filler
  conditioning at RPE 7+, and `withinHardDayBudget` eases what the app added. What it cannot do today is ease a FORMAT:
  it turns an added session into "Steady cardio" and loses the stations.
- **Jumps are already gated in places.** `pregnancy-rules.ts PREGNANCY_IMPACT`, `older-beginner.ts OLDER_ADULT_IMPACT`
  (from 65) and the beginner-from-60 impact rule. Box Jumps and Broad Jumps are catalogue `primer` entries.

## The stored answer

`profiles.enjoyed_training text[]` (default empty): any of `circuits`, `hiit`, `classes`, `jumps`. A migration FILE only.
Reads default in JS; writes go through the strip-on-missing-column helper; named in App.tsx's onboarding insert and in
`PLAN_INVALIDATING_FIELDS` (a change offers the rebuild, the road style and goal use). "Athletic / functional work" is
NOT a fifth tap: it is the existing Functional style ("Athletic movement & strength"); jump training is what it adds.

## The engine (`src/lib/workout-types.ts`, one post-pass, after the cardio days and before the hard-day budget)

### HIIT and circuits: the week's conditioning, in his format
- **In place first.** Each of the week's goal conditioning blocks takes a picked format at its OWN minutes (the time
  budget already holds them; a format is 8-20 minutes of work inside them). Both picked: they alternate, HIIT first.
- **Else one of its own.** A week with no conditioning gets ONE short session of its own (12 minutes, an independent
  session: never added to the lifting time) ON A HEAVY-LEG DAY where the week has one (CSCS: hard work kept together,
  so it adds no hard day and the easy days stay easy; the hard-day budget would ease it anywhere else), else the lifting
  day with the least lifting. (Corrected 16 Dec 2026: this line said "not heavy legs"; the code always did the opposite,
  and the code is the coach's answer.)
- **Stations** come only from the person's own allowed pool (the plan's equipment, injury, pregnancy, age and skill
  filters; style is the only stage skipped, as the swap list does): bike / rower / ski or a bodyweight mover, a squat or
  lunge pattern, a push, a pull or row, a hinge (kettlebell swing where held), a trunk move. Nothing outside the pool.
- **The station gate (the lead's review, 16 Dec 2026)**: on top of the pool, every station passes what the lifting road
  adds after it: pregnant at ANY stage (a due date or not) takes the late-pregnancy list (split stance, single leg,
  face-down planks and push-ups, mountain climbers), lying flat, impact and anything ballistic (swings); from 65, and a
  beginner from 60, no impact station (skipping, jumping jacks, burpees, high knees: CSCS, P3c; swings stay, as on the
  lifts); "Other" or an injuries list not read, nothing ballistic or impact; a flagged joint, the catalogue's
  contraindications. The same gate runs on every edit road (below), never only at generation.

| Format | Shape | Week 1 > 2 > 3 of a block | Deload | Who |
|---|---|---|---|---|
| EMOM | a set number of reps each minute, rest the remainder | 10 > 12 > 14 minutes | 8 min | everyone; the beginner's and any capped format |
| AMRAP | as many rounds as possible of 3-4 stations, steady pace | 8 > 10 > 12 minutes | 6 min | past beginner |
| Tabata | 8 x 20s on / 10s off, 1 min between blocks | 2 > 3 > 3 blocks (week 3 adds a station) | 1 block | intermediate and advanced only |
| Circuit | 4-6 stations, work:rest, rounds | 2 rounds 30:30 > 3 rounds 35:25 > 3 rounds 40:20 | 2 rounds 30:30 | everyone (beginner 4 stations) |

- **Progression is density and variation, never just more.** Inside a block: minutes or work:rest (density). Across
  blocks: the format rotates (EMOM > AMRAP > Tabata, by level) and a station moves to its harder variation where the pool
  holds one (incline push-up > push-up, goblet squat > step-up > reverse lunge; a station is never a jump).
- **Effort.** RPE 8 (Tabata: "hard, never all-out" at 8-9 is the protocol, kept to 8 here). A health condition, pregnancy
  or a beginner: RPE 7, EMOM and circuits only, rests never shorter than the work.
- **Deload.** The block's deload week keeps the format at its deload line and RPE 6 (under the hard-day line).
- **Rotation.** A week with fewer conditioning slots than formats picked rotates them week by week, so every pick comes round each block.

### Classes: a class-style session of its own
- **It takes a training day only where lifting keeps three.** With 4+ lifting days left after any cardio days, one becomes
  a class-style session (`liftingDaysFor`, the one function that already takes cardio days out). Fewer, and the pick
  shapes the conditioning as a class-style circuit (the circuit row above). Never with a running goal (runs win days).
- **The session**: 40 minutes (30 on 30-45 sessions, 20 on 20-30): a 6-minute warm-up, then three blocks of 4 stations
  (lower, push, pull, trunk or cardio), 40s:20s x 3 rounds, a minute between blocks, a 4-minute cool-down. RPE 7.
  Progression: week 1 > 3 rounds 30:30 > 35:25 > 40:20; later blocks rotate the stations to harder variations. Deload:
  2 rounds 30:30, RPE 6. Started on the round timer from the day's card like any planned session.

### Jump training: a short plyometric block before the main lift
- **Where**: after the warm-up, before the first lift, on heavy-leg days only (so it adds no hard day), at most two days a
  week, never two days running. A week with no heavy-leg day gets none.
- **Dose by foot contacts** (NSCA's contact counts scaled down for a block that precedes heavy lifting):

| Level | Block 1 > 2 > 3+ moves | Contacts a session, week 1 > 2 > 3 | Deload |
|---|---|---|---|
| beginner, novice | none (held back, and told why: "level") | - | - |
| intermediate | box jump > broad jump | 20 > 25 > 30 | 12 |
| advanced | box jump > broad jump | 24 > 30 > 36 | 15 |

  (Corrected 16 Dec 2026, the lead's review item 8: the catalogue has no low-skill jump, no squat jump or pogo, and box
  and broad jumps ask for intermediate skill, so a beginner's or novice's pick built nothing, silently. They are held
  back with a reason. Skater Bounds is out of the ladder: it is catalogued as timed cardio, and a 5-rep set of it drew as
  an interval row. A 30-35 body-mass index stays on the box, stepping down.)

  Sets of 5, 45 s rest, "step down from the box, land softly". It goes after the warm-up drills and replaces nothing:
  the day's optional filler pays first, then the block shrinks (to two sets); a day it still does not fit skips it. The
  block-consistency pass leaves it alone (the testing week holds none).
- **NEVER** (the hard list; any one and no jumps at all, and the coach is told why): a beginner or novice; the testing
  week; from 60 a beginner and from 65 anyone (the existing impact rules); pregnant (any stage); a knee, ankle, hip or
  lower back on the injuries list, an ease-off on those joints, or "Other"; a health condition; injuries or level not
  known; a body-mass index of 35 or more (30-35: box jumps only, stepping down); a 20-30 minute session; low recovery
  (read as the plan reads it: a hard sport takes a notch) gets one jump day at most.

## The hard-day budget (`hard-days.ts`, extended, not copied)

- HIIT, circuit and class sessions at RPE 7+ are hard days through the reader that exists (`isHardPlanDay`).
- Jumps add no hard day (they live only on heavy-leg days, which are already hard).
- **Easing keeps the format.** When the budget eases a session the app added, a format session is eased to the SAME
  stations at an easy, conversational effort (RPE 5, the circuit's work:rest at 30:30), with the existing eased line.
  Nothing he placed himself and no sport day is ever touched (unchanged).

## 20-30 minute sessions
No finisher after lifting (unchanged rule); HIIT and circuits come as a 10-minute session of their own; a class day is 20
minutes; no jump block.

## The quality scorer
No grid profile carries a pick, so the 9,216-profile rules cannot move. (Corrected 16 Dec 2026: this section named two
scorer rules and a `measure:workout-types` script that were never built. Both properties are held instead by
`test:workout-types` over its own picked grid: 5f/5g, a pick present in every block, and 5b/5q, no jump block for anyone
on the hard list, from literal cases.) Hard-day faults stay the existing rules.

## Every edit road (the lead's review, 16 Dec 2026)
- **One settle** (`settleFormatsAndJumps`, through `settle-week.ts settleWeekTypes / settlePlanTypes`) at the end of the
  shared tail, the never-again ban, the injury ease-off, the late-pregnancy pass and every rebuild: a jump block his
  rules now hold back goes; a ruled-out station is replaced from its own ladder, the easier rung first, else dropped; a
  format left with under two stations goes back to the conditioning it replaced (a session of its own goes; a class day
  becomes easy cardio, said). A trained or running day is never touched.
- **Today's card** stands the same things down whatever the stored plan holds (`withTypesStoodDown`, Exercise and the coach).
- **Lighter and shorter days** (lighter today, the readiness check-in, an easier week, keep the main lifts, shorten):
  no jump block; his format at about 60% of its rounds and RPE 7 at most.
- **Two or more hard sport days**: every format comes at an easy pace; no hard HIIT is added on top.
- **A class day** is taken only when his own pool can build the class (`classSessionPossible`); else lifting keeps it.
- **The coach's card** is checked against his picks at the tap; a level or injuries list App filled in reads as not known.
- **Profile**: the taps are a draft with a Save button, one rebuild offer for the whole set; setup says when the picks
  did not save (the column's migration still to run).

## Surfaces
- **Setup**: one optional screen after the cardio question, four taps (multi-select) and Skip; wording in the onboarding
  file, flagged. Not asked on the starting-out pathway (it has its own question).
- **Profile**: Training, "Training you enjoy", the same four ticks; a change offers the rebuild (`plan-invalidation.ts`).
- **The day**: a format session shows its stations and Start (the round timer at its numbers); a jump block shows its
  moves, contacts and landing cue.
- **The coach**: `propose_enjoyed_training` (a row in `COACH_ACTIONS`, an offer rule: his words must name a type he
  enjoys or wants dropped; a refusalTurn entry), Apply / Not now, then the same rebuild road. Told the picks and, for
  jumps, why they are held back. A why-sheet line in `app-decisions.ts`. Parity: both surfaces.

## Not in phase 3 (named)
- A format for the cardio days (they stay low-impact bike / rower intervals).
- A class-style day for a 2-3 day lifter (the pick shapes conditioning instead).
- Whether the model offers `propose_enjoyed_training` when it should is model behaviour (needs `chat-gemini` and an exam).

## As built (15 Dec 2026)
- Measured on an 80-plan grid: 2,120 format sessions, 1,268 hard and 852 eased by the hard-day budget; 270 jump blocks;
  120 class weeks. A class day next to heavy legs is always eased (its stations at an easy pace), by the budget's rule.
- No picks: the plan is byte-for-byte what it was (192 varied plans hashed against main).
- `test:workout-types` 55 checks (32 mutations tried over three rounds, 30 caught; the 2 missed were a dead filter,
  removed, and a redundant exclusion, removed). `verify:workout-types` 11 checks on the real screens.
