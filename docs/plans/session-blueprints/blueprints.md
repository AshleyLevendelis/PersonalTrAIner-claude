# Session blueprints: the system the six weeks come from

How to read it: a week is a **split** (a); each day of the split is a **day type**, an ordered list of **slots** (b); each slot has a job, a dose and an ordered list of exercises per kit; the app takes the first exercise on the list that the person's kit, injuries and bans allow. The week is then checked once against the **set targets and must-haves** (c) and the **never rules** (f). Nothing is scored and nothing is corrected afterwards: if a slot cannot be filled, it is left out and the next one takes its time.

Names in `code type` are exact catalogue names.

**The sheet and the code agree (1 Jan 2027).** `src/lib/session-blueprints.ts` is this sheet as data and `src/lib/blueprint-week.ts` resolves it; the tables marked *from the data* are printed from that file. Change both in the same edit. `test:session-blueprints` holds the two together. What was decided where the first draft was impossible or open is listed in (h).

---

## (a) The weekly split

| Days | Who | Split (in order through the week) |
|---|---|---|
| 2 | everyone | Full Body A, Full Body B |
| 3 | everyone | Full Body A, Full Body B, Full Body C |
| 3, with hard sport nights between them | conditioning / combat | see the sport rule in (f): one Hard Gym Day (heavy legs + the week's intervals), one Upper + Power day with no loaded legs, one Easy day |
| 4 | beginner | Full Body A, B, C, then A again with its row as a pulldown |
| 4 | novice and up | Upper A, Lower A, Upper B, Lower B |
| 5 | muscle gain, intermediate and up | Push, Pull (row-led), Lower A, rest, Upper B (with CHEST-ISO in place of V-PRESS), Lower B |
| 5 | everyone else | Upper A, Lower A, Easy Aerobic, Upper B, Lower B (a beginner: A, B, Easy Aerobic, C, A again) |
| 6 | muscle gain, intermediate and up | Push, Pull, Lower A, Push (incline-led), Pull (row-led), Lower B |
| 6 | everyone else | Upper A, Lower A, Easy Aerobic, Upper B, Lower B, then the goal's own cardio (a beginner: both are easy) |
| 1 or 7, a runner, the walking pathway, enjoyed circuits, classes or jumps, a body-part split | | not written here: the old engine keeps them, and the code says so |

"Beginner" in this sheet includes a novice from 60. A split the person chose is respected where it is written (full body 2-4 days, upper/lower 4-6, push/pull/legs 3 and 6), else the old engine keeps the week.

Placing days:
- Lower A and Lower B (and Full Body A and B) never on back-to-back days when the calendar allows; at least 48 h between two sessions that lead with the same pattern.
- A full-body split alternates what leads: squat, hinge, glute or single-leg. Never the same squat leading two days.
- **Every week prints its cardio, walking and steps, as its own line or its own day. It is never left implied and never "optional extras" for a goal that needs it.**

| Goal | What the week must say |
|---|---|
| Muscle gain | a steps line (7,000-8,000 a day). One easy 20-30 min session if they tolerate or like cardio; none if they avoid it. Hybrid style, intermediate and up, 60 minutes or more: one short planned piece after Lower B plus one easy session |
| Fat loss | two easy 25-40 min sessions on named non-lifting days (a beginner: two optional walks, (m)), logged like lifting, plus a rising step target. Somebody who loves cardio has both as set sessions on lifting days at another time: 16 minutes of rounds after the last leg day, and the easy one; a third is offered on a day off |
| Functional | two easy 20-30 min sessions on named days, plus steps. From 60: about 90 min of easy aerobic work a week, rising to 150, with 8-12 min closing each gym day |
| Conditioning / sport | the sport rule in (f); with no sport, two easy sessions and one interval session on days of their own |

Effort for cardio is always a talk-test line and a number out of 10, never a heart-rate zone.
- Low recovery: same split, three quarters of the sets, by removing whole slots from the bottom, never by thinning a slot to one set.

---

## (b) Day types

### The slots, and what fills them

First name that the person can do wins. "Home gym" is dumbbells, bench and bands: a bar, rack, pull-up bar, kettlebell or ball counts only once the person has said they have it. Where a cell is short, that is deliberate. *From the data.*

| Slot | Full gym | Home gym | Dumbbells only | No kit |
|---|---|---|---|---|
| SQUAT | `Barbell Squats`, `Hack Squat`, `Leg Press` | `Goblet Squats`, `Dumbbell Front Squat` | `Goblet Squats`, `Dumbbell Front Squat` | `Tempo Air Squat`, `Split Squat (Bodyweight)` |
| SIT-TO-STAND | `Goblet Squats` | `Goblet Squats` | `Goblet Squats` | `Box Squat (Bodyweight)` |
| HINGE | `Romanian Deadlifts` | `Romanian Deadlifts`, `Single-Leg Dumbbell RDL` | `Romanian Deadlifts`, `Single-Leg Dumbbell RDL` | `Single-Leg RDL (Bodyweight)`, `Bodyweight Good Morning` |
| THRUST | `Hip Thrust`, `Machine Hip Thrust`, `Smith Machine Hip Thrust` | `Dumbbell Hip Thrust`, `Single-Leg Glute Bridge` | `Single-Leg Glute Bridge`, `Glute Bridge` | `Single-Leg Glute Bridge`, `Glute Bridge` |
| SINGLE-LEG | `Bulgarian Split Squats`, `Walking Lunges`, `Step-Ups` | `Bulgarian Split Squats`, `Dumbbell Reverse Lunge` | `Dumbbell Reverse Lunge`, `Walking Lunges` | `Reverse Lunge (Bodyweight)`, `Split Squat (Bodyweight)` |
| QUAD-2 | `Leg Press`, `Hack Squat` | `Goblet Squats`, `Dumbbell Front Squat` | `Goblet Squats`, `Dumbbell Front Squat` | none |
| QUAD-ISO | `Leg Extensions` | `Reverse Nordic Curl` | `Reverse Nordic Curl` | `Reverse Nordic Curl` |
| CURL * | `Seated Leg Curl`, `Lying Leg Curl` | `Seated Band Leg Curl`, `Dumbbell Leg Curl`, `Sliding Leg Curl` | `Seated Band Leg Curl`, `Dumbbell Leg Curl`, `Sliding Leg Curl` | `Sliding Leg Curl`, `Prone Hamstring Curl (Bodyweight)` |
| H-PRESS | `Dumbbell Bench Press`, `Chest Press Machine` | `Dumbbell Bench Press`, `Push-Ups` | `Dumbbell Floor Press`, `Push-Ups` | `Push-Ups`, `Deficit Push-Ups` |
| INCLINE | `Incline Dumbbell Press`, `Incline Machine Press`, `Incline Barbell Bench Press` | `Incline Dumbbell Press`, `Decline Push-Ups` | `Decline Push-Ups`, `Push-Ups` | `Decline Push-Ups`, `Wide Push-Ups` |
| V-PRESS | `Dumbbell Shoulder Press`, `Shoulder Press Machine`, `Landmine Press`, `Overhead Press` | `Dumbbell Shoulder Press`, `Half-Kneeling Single-Arm Dumbbell Press` | `Dumbbell Shoulder Press`, `Arnold Press` | `Pike Push-Ups` |
| ONE-ARM PRESS | `Half-Kneeling Single-Arm Dumbbell Press`, `Landmine Press` | `Half-Kneeling Single-Arm Dumbbell Press`, `Landmine Press` | `Half-Kneeling Single-Arm Dumbbell Press`, `Landmine Press` | `Half-Kneeling Single-Arm Dumbbell Press`, `Landmine Press` |
| ROW | `Chest-Supported Row`, `Seated Cable Row`, `Seated Machine Row` | `Dumbbell Rows`, `Chest-Supported Row` | `Bent-Over Dumbbell Row`, `Single-Arm Kettlebell Row` | `Table Row`, `Towel Row` |
| V-PULL | `Lat Pulldown`, `Close-Grip Lat Pulldown` | `Band Lat Pulldown`, `Kneeling Band Lat Pulldown` | `Band Lat Pulldown`, `Kneeling Band Lat Pulldown` | `Pull-Ups`, `Chin-Ups`, `Pull-Up Negatives` |
| LAT-ISO | `Straight-Arm Pulldown`, `Single-Arm Cable Row` | `Dumbbell Pullover` | none | none |
| CHEST-ISO * | `Cable Flyes`, `Pec Deck Machine` | `Dumbbell Flyes` | none | none |
| SIDE DELT * | `Lateral Raises`, `Cable Lateral Raises`, `Machine Lateral Raise` | `Lateral Raises`, `Band Lateral Raise` | `Lateral Raises`, `Band Lateral Raise` | none |
| REAR DELT * | `Reverse Pec Deck`, `Face Pulls`, `Cable Rear Delt Fly` | `Rear Delt Flyes` | `Rear Delt Flyes` | `Prone Y-T Raises` |
| BICEPS * | `Incline Dumbbell Curls`, `Cable Curls`, `Preacher Curl (EZ bar)`, `Hammer Curls` | `Dumbbell Curls`, `Hammer Curls`, `Band Curl` | `Dumbbell Curls`, `Hammer Curls` | `Backpack Curl` |
| TRICEPS * | `Rope Tricep Pushdown`, `Overhead Tricep Extension`, `Skull Crushers` | `Lying Dumbbell Tricep Extension`, `Overhead Tricep Extension`, `Band Tricep Pushdown` | `Overhead Tricep Extension`, `Band Tricep Pushdown` | `Chair Dips`, `Close-Grip Push-Ups` |
| CALF | `Standing Calf Raise Machine`, `Seated Calf Raises` | `Single-Leg Dumbbell Calf Raise`, `Calf Raises (Bodyweight)` | `Single-Leg Dumbbell Calf Raise`, `Calf Raises (Bodyweight)` | `Single-Leg Calf Raise (Bodyweight)`, `Calf Raises (Bodyweight)` |
| HIP-SIDE | `Hip Abduction Machine` | none | none | none |
| TRUNK | `Cable Crunch`, `Hanging Leg Raises`, `Reverse Crunch` | `Dead Bug`, `Side Plank`, `Reverse Crunch` | `Dead Bug`, `Side Plank`, `Reverse Crunch` | `Dead Bug`, `Side Plank`, `Reverse Crunch` |
| ANTI-ROTATION | `Pallof Press`, `Side Plank` | `Pallof Press`, `Side Plank` | `Pallof Press`, `Side Plank` | `Side Plank`, `Bird Dog` |
| ROTATION | `Landmine Rotation`, `Cable Woodchops` | `Dumbbell Woodchop` | `Dumbbell Woodchop` | none |
| POWER | `Medicine Ball Slams` | `Medicine Ball Slams`, `Kettlebell Swings` | `Medicine Ball Slams`, `Kettlebell Swings` | `Medicine Ball Slams` |
| JUMP | `Box Jumps`, `Broad Jumps` | `Broad Jumps` | `Broad Jumps` | `Broad Jumps` |
| CARRY | `Suitcase Carry` | `Suitcase Carry` | `Suitcase Carry` | `Loaded Backpack Walk` |
| BALANCE | `Single-Leg Balance Hold` | `Single-Leg Balance Hold` | `Single-Leg Balance Hold` | `Single-Leg Balance Hold` |

\* In a gym these do the same job equally well: which comes first is the person's own, and never changes.

| Slot | When it leads the day | Supported order | A novice from 50 | In a pair | When nothing on the list is allowed | Then |
|---|---|---|---|---|---|---|
| SQUAT | home: `Barbell Squats`, `Goblet Squats` | `Leg Press`, `Goblet Squats`, `Box Squat (Bodyweight)` |  |  | `Goblet Squats`, `Spanish Squat`, `Box Squat (Bodyweight)`, `Wall Sit` |  |
| SIT-TO-STAND |  |  |  |  | `Box Squat (Bodyweight)`, `Low Box Step-Up` |  |
| HINGE | gym: `Trap Bar Deadlift`, `Deadlifts`; home: `Trap Bar Deadlift`, `Deadlifts` |  |  |  |  | THRUST and CURL |
| THRUST | home: `Hip Thrust`, `Dumbbell Hip Thrust` | `Machine Hip Thrust`, `Smith Machine Hip Thrust`, `Dumbbell Hip Thrust`, `Glute Bridge` |  |  | `Glute Bridge`, `Multi-Hip Machine` |  |
| SINGLE-LEG |  | `Step-Ups`, `Low Box Step-Up`, `Split Squat (Bodyweight)` | `Step-Ups`, `Split Squat (Bodyweight)`, `Dumbbell Reverse Lunge` |  | `Low Box Step-Up`, `Split Squat (Bodyweight)` |  |
| QUAD-2 |  |  |  |  |  | SINGLE-LEG |
| CURL |  |  |  |  | `Seated Band Leg Curl`, `Sliding Leg Curl` |  |
| H-PRESS | gym: `Barbell Bench Press`; home: `Barbell Bench Press`, `Dumbbell Bench Press` | `Chest Press Machine`, `Dumbbell Bench Press`, `Dumbbell Floor Press`, `Incline Push-Ups` |  |  | `Neutral-Grip Dumbbell Press`, `Dumbbell Floor Press`, `Incline Push-Ups`, `Push-Ups (Fists)`, `Incline Push-Ups (Fists)`, `Incline Dumbbell Press`, `Knee Push-Ups`, `Wall Push-Ups`, `Cushion Chest Squeeze` |  |
| INCLINE |  | `Incline Dumbbell Press`, `Incline Machine Press`, `Incline Push-Ups` |  |  | `Push-Ups`, `Knee Push-Ups`, `Incline Push-Ups`, `Neutral-Grip Dumbbell Press`, `Dumbbell Floor Press`, `Incline Push-Ups (Fists)`, `Chest Press Machine` |  |
| V-PRESS |  | `Shoulder Press Machine`, `Dumbbell Shoulder Press` |  |  | `Pike Push-Ups (Hands Raised)`, `Landmine Press`, `Band Shoulder Press` |  |
| ONE-ARM PRESS |  |  |  |  | `Pike Push-Ups`, `Pike Push-Ups (Hands Raised)` |  |
| ROW | gym: `T-Bar Rows` | `Chest-Supported Row`, `Dumbbell Rows`, `Seated Machine Row` |  | `Seated Cable Row`, `Chest-Supported Row`, `Dumbbell Rows` | `Dumbbell Rows`, `Single-Arm Cable Row`, `Table Row`, `Towel Row` |  |
| V-PULL | gym: `Pull-Ups`; home: `Pull-Ups`; dumbbell: `Pull-Ups` |  |  |  | `Pull-Ups (Assisted)`, `Kneeling Band Lat Pulldown`, `Dumbbell Pullover` | ROW |
| CHEST-ISO |  | `Pec Deck Machine` |  |  | `Wide Push-Ups`, `Knee Push-Ups`, `Incline Push-Ups` |  |
| REAR DELT |  |  |  |  | `Rear Delt Flyes`, `Band Pull-Aparts` |  |
| BICEPS |  |  |  |  | `Cable Curls`, `Band Curl` |  |
| TRICEPS |  |  |  |  | `Rope Tricep Pushdown`, `Band Tricep Pushdown` |  |
| CALF |  | `Leg Press Calf Raise`, `Seated Calf Raises` |  |  | `Calf Raises (Bodyweight)` |  |
| TRUNK |  | `Dead Bug`, `Side Plank` |  |  | `Dead Bug`, `Side Plank`, `Bird Dog` |  |
| ANTI-ROTATION |  |  |  |  | `Side Plank`, `Bird Dog` |  |
| CARRY |  |  |  |  |  | ANTI-ROTATION |

`Nordic Hamstring Curl` and `Pistol Squat Progression` are advanced only and sit on no list. `Cable Pull-Through` loads the lower back by the app's own tags and sits on no list either.

Picking within a list:
- The day's lead lifts are chosen first, so no accessory takes a later day's main lift.
- The same slot on two days takes **different** names, and no exercise fills two slots in a week. A list with one name repeats it.
- A slot keeps its exercise for a whole block. Main lifts stay all plan; from novice every other slot moves to the next name at a new block.
- **The supported order** is for beginners, novices from 60 and a sore lower back. Beginners and novices from 60 also keep one name per slot all week and all plan.
- A body-weight move has to be within reach by the app's own strength estimate (about six clean pull-ups; a set of push-ups). If it is not, the next name is used.
- A leg press or squat for a sore back prints its depth: only as deep as the lower back stays flat.

### Dose by slot tier, goal and level

Tier 1 = slot 1 of a day (the main lift). Tier 2 = the other compound slots. Tier 3 = isolation, trunk, carry.

| | Tier 1 | Tier 2 | Tier 3 |
|---|---|---|---|
| Everybody | 3-4 x 8-12, rest 120-180 s, 2 left | 3 x 8-12, rest 90-120 s, 2 left | 3 x 10-15 (shoulders' light end and calves 12-15), rest 45-75 s, 2 left, last set 1 past a beginner |
| Advanced, conditioning goal | 4 x 4-6 | as above | as above |

**Exact sets** (tier 1 / 2 / 3). A novice from 60 uses the beginner's row, and so does anyone from 60 in 20-30 minutes. *From the data.*

| Goal | Level | 20-30 | 30-45 | 45-60 | 60-90 | 90+ |
|---|---|---|---|---|---|---|
| hypertrophy | beginner | 3/2/2 | 3/3/3 | 3/3/3 | 3/3/3 | 3/3/3 |
| hypertrophy | novice | 3/3/2 | 3/3/3 | 3/3/3 | 4/3/3 | 4/4/3 |
| hypertrophy | intermediate | 3/3/2 | 3/3/3 | 3/3/3 | 4/3/3 | 4/4/3 |
| hypertrophy | advanced | 3/3/2 | 4/3/3 | 4/3/3 | 4/3/3 | 5/4/4 |
| fat_loss | beginner | 3/2/2 | 3/3/3 | 3/3/3 | 3/3/3 | 3/3/3 |
| fat_loss | novice | 3/3/2 | 3/3/3 | 3/3/3 | 4/3/3 | 4/4/3 |
| fat_loss | intermediate | 3/3/2 | 3/3/3 | 3/3/3 | 4/3/3 | 4/4/3 |
| fat_loss | advanced | 3/3/2 | 3/3/3 | 4/3/3 | 4/3/3 | 5/4/3 |
| functional | beginner | 3/2/2 | 3/3/3 | 3/3/3 | 3/3/3 | 3/3/3 |
| functional | novice | 3/3/2 | 3/3/3 | 3/3/3 | 3/3/3 | 4/4/3 |
| functional | intermediate | 3/3/2 | 3/3/3 | 3/3/3 | 4/3/3 | 4/4/3 |
| functional | advanced | 3/3/2 | 3/3/3 | 4/3/3 | 4/3/3 | 4/4/3 |
| conditioning | beginner | 3/2/2 | 3/3/3 | 3/3/3 | 3/3/3 | 3/3/3 |
| conditioning | novice | 3/3/2 | 3/3/3 | 3/3/3 | 4/3/3 | 4/4/3 |
| conditioning | intermediate | 3/3/2 | 3/3/3 | 4/3/3 | 4/3/3 | 4/4/3 |
| conditioning | advanced | 3/3/2 | 3/3/3 | 4/3/3 | 4/3/3 | 4/4/3 |

A place in (b) can carry its own count, or "+1": *muscle* = muscle gain from novice, 45 minutes up; *recovery* = advanced, or intermediate at high recovery, 60 minutes up. Never past four, and the two halves of a pair always have the same sets.

**Exact reps (2 Jan 2027; the tables that changed a range each block are gone, see (s)).** One range a kind of lift, the same in every block, none wider than five reps.

| Kind | Range |
|---|---|
| Every bigger lift | 8-12 (a beginner's first block 10-12) |
| A pull-up | 6-10 |
| The lead of an advanced athlete with a conditioning goal | 4-6 |
| Small lifts | 10-15 |
| Side and rear delts, calves | 12-15 |
| A leg lift with a sore knee, back or hip | 10-15 |
| Body weight: two legs / one leg / press and overhead / row / small | 12-15 / 8-12 / 6-10 / 8-12 / 8-12 |
| A band | 12-15 |

Level moves it:
- **Beginner:** every slot 2-3 sets, 2-3 left in the first block and 2 after, rest 60-90 s (120 s on the lead lift with 45 minutes or more), nothing under 8 reps, at most 18 working sets and 5-7 slots a session, no POWER or JUMP slot. For muscle gain the small lifts take two sets each, so chest, arms and calves all fit under the 18; that cap, not the clock, is what ends a beginner's day.
- **Novice:** 3 sets; 2 left on everything, isolation included (a novice's "1 left" is not reliable).
- **Intermediate:** as the table.
- **Advanced:** tier 1 takes four sets from 45 minutes and five at 90; tier 3 to 1, last set 0.
- **60 and over:** nothing under 6 reps, a balance hold in every session. Beginners and novices: 2-3 left, 10-12 reps, everything supported. A trained lifter keeps their own level's reps.
- **Timed work** (holds, carries, balance) never says "reps left": its effort line is "stop with 10 s in hand" (balance: "steady, not a struggle").
- A per-side move counts its time twice. A lower-body compound never rests under 90 s, whatever the window.

### Time: which slots a session holds

Slots are listed in priority order in each day type below; a shorter window takes fewer from the top. **Aim at the middle of the window and never plan into its last three minutes**; if the targets in (c) do not fit, first pair the day's tier 2 press and pull (rule 5 in (f)), then drop the lowest slot. Sets on a slot never drop below 2; whole slots go instead, from the bottom.

| Window | Most slots | Plan to | Shape |
|---|---|---|---|
| 20-30 | 4 | 28 min | main lift alone with full rest, then one push-pull pair, then one 2-set finisher. Two build-up sets, no more |
| 30-45 | 6 | 42 min | 2-3 sets each; the press and pull paired from novice |
| 45-60 | 7 (8 with three pairs) | 57 min | the full-body days run their press and pull as a rested pair |
| 60-90 | 8 (9 with three pairs) | 87 min | tier 1 takes its fourth set |
| 90+ | 9 | 117 min | the first tier 2 takes a fourth set. Never a tenth slot |

These are the app's own windows. The clock: 3.5 s a rep at the top of the range, both sides counted; 50 s setup for a big lift and 30 s for others; 50 s a build-up set; every rest.

**A day that ends early stays short and says why**: a beginner's 18 sets are about 46 minutes however long the window, and 90 minutes is never filled. A day whose essentials alone overrun says the real time.

Slots marked **E** are essential: the day is not that day without them, and they survive every cut, including "I only have 25 minutes".

### The day types

Listed in the order trained and kept: cuts come from the bottom, essentials (**E**) last. Unpaired trunk work, then a carry, then balance always finish the day. Of two tier 1 places the first that applies leads. "Learner" is the beginner's day, "older" a beginner or novice from 60, "build" muscle gain and fat loss from novice, "perform" functional and conditioning goals from novice. *From the data.*

- **A learner** (Full Body A): SQUAT **E**, H-PRESS **E**, ROW **E**, CURL **E** (pair B) [fat_loss/functional/conditioning], SIDE DELT (pair B) [fat_loss/functional/conditioning], TRUNK [fat_loss/functional/conditioning], CURL **E** (pair B) x 2 [hypertrophy], CHEST-ISO (pair B) x 2 [hypertrophy], TRICEPS (pair C) x 2 [hypertrophy], CALF (pair C) x 2 [hypertrophy]
- **B learner** (Full Body B): HINGE **E**, QUAD-2 **E** [hypertrophy; not 20-30], SINGLE-LEG **E** [fat_loss/functional/conditioning; not 20-30], V-PULL **E**, V-PRESS **E**, BICEPS x 2 [hypertrophy], REAR DELT (pair B) x 2, TRUNK (pair B) x 2
- **C learner** (Full Body C): THRUST **E** [a bench or body weight only], SQUAT **E** from `Dumbbell Front Squat` [dumbbells only], INCLINE **E**, ROW **E**, SQUAT x 2 at 4 left [fat_loss/functional/conditioning; a bench or body weight only], THRUST x 2 [dumbbells only], CURL **E** [fat_loss/functional/conditioning], CARRY x 2 [fat_loss/functional/conditioning], CURL **E** (pair B) x 2 [hypertrophy], SIDE DELT (pair B) x 2 [hypertrophy], BICEPS (pair C) x 2 [hypertrophy], TRICEPS (pair C) x 2 [hypertrophy]
- **A older** (Full Body A): SQUAT **E**, H-PRESS **E**, ROW **E**, CURL **E** [not 20-30], TRUNK x 2 [45 minutes and up], REAR DELT x 2, BALANCE **E** (first), CALF x 2
- **B older** (Full Body B): HINGE **E**, SINGLE-LEG **E** [45-60, 60-90, 90+], SINGLE-LEG [30-45], V-PULL **E**, V-PRESS **E**, CARRY **E** x 2, BALANCE **E** (first)
- **C older** (Full Body C): SIT-TO-STAND **E**, THRUST **E**, INCLINE **E**, ROW **E**, CURL x 2, ANTI-ROTATION x 2, BALANCE **E** (first)
- **A build** (Full Body A): SQUAT **E**, H-PRESS **E** (pair A) +1 muscle, ROW **E** (pair A) +1 muscle, CURL **E**, SIDE DELT (pair B), TRICEPS (pair B), TRUNK x 2, CHEST-ISO [60-90, 90+], CALF [60-90, 90+]
- **B build** (Full Body B): HINGE **E** from `Romanian Deadlifts`, QUAD-2 **E** [hypertrophy; not 20-30], SINGLE-LEG **E** [fat_loss; not 20-30], V-PULL **E** (pair A), V-PRESS **E** (pair A), CHEST-ISO x 2 [two-day week], REAR DELT (pair B), BICEPS (pair B) [hypertrophy], CARRY x 2 [fat_loss; hybrid/functional/combat style], CALF (pair C) x 2, TRUNK (pair C) x 2 [three days or more]
- **C build** (Full Body C): THRUST **E** [a bench or body weight only], SQUAT **E** from `Dumbbell Front Squat` [dumbbells only], CURL **E** (pair B), QUAD-ISO (pair B), INCLINE **E** (pair A), ROW **E** (pair A), BICEPS (pair C) x 2 [hypertrophy], TRICEPS (pair C) x 2 [hypertrophy], SIDE DELT [fat_loss], CALF x 2
- **A perform** (Full Body A): SQUAT **E**, H-PRESS **E** (pair A), ROW **E** (pair A), CURL **E**, ANTI-ROTATION x 2, REAR DELT, CALF
- **B perform** (Full Body B): HINGE **E**, SINGLE-LEG **E** [not 20-30], V-PULL **E** (pair A), V-PRESS **E** (pair A) [not 20-30], ONE-ARM PRESS **E** (pair A) [20-30], REAR DELT, CALF [60-90, 90+], CARRY **E** x 2
- **C perform** (Full Body C): SINGLE-LEG **E** [intermediate/advanced], THRUST **E** [novice; a bench or body weight only], SQUAT **E** from `Dumbbell Front Squat` [novice; dumbbells only], CURL **E**, INCLINE **E** (pair A), ROW **E** (pair A), SIDE DELT, ANTI-ROTATION x 2, CALF [60-90, 90+], CARRY **E** x 2 [not 20-30]
- **Upper A** (Upper A (Chest and Back)): H-PRESS **E**, ROW **E** x as the lead, CHEST-ISO **E** +1 recovery [not 20-30], V-PULL **E** [hypertrophy; 45-60, 60-90, 90+], V-PULL **E** x 2 [hypertrophy; not 45-60, 60-90, 90+], V-PULL **E** x 2 [fat_loss], SIDE DELT +1 recovery, BICEPS (pair B), TRICEPS (pair B), REAR DELT [bodybuilding style; 60-90, 90+], REAR DELT [hybrid/functional/combat style; 90+]
- **Upper B** (Upper B (Back and Upper Chest)): V-PULL **E**, INCLINE **E** x as the lead, ROW **E**, V-PRESS from `Landmine Press` [hypertrophy; hybrid/functional/combat style; no Push day], V-PRESS [hypertrophy; bodybuilding style; no Push day], V-PRESS [fat_loss; 60-90, 90+; no Push day], V-PRESS x 2 [fat_loss; 45-60; no Push day], CHEST-ISO [with a Push day], REAR DELT (pair B), SIDE DELT (pair B) [not fat_loss in 45-60], BICEPS (pair C), TRICEPS (pair C), CHEST-ISO [90+; no Push day]
- **Lower A** (Lower A (Squat-led)): JUMP x 3 [intermediate/advanced; hybrid/functional/combat style; 45-60, 60-90, 90+], SQUAT **E**, HINGE **E**, SINGLE-LEG from `Walking Lunges` [fat_loss; hybrid/functional/combat style], QUAD-2 [fat_loss; bodybuilding style], QUAD-2 [hypertrophy; hybrid/functional/combat style], QUAD-2 from `Hack Squat` [hypertrophy; bodybuilding style], CURL **E** +1 recovery, QUAD-ISO [hypertrophy; bodybuilding style; 60-90, 90+], CALF +1 recovery, TRUNK [no Push day]
- **Lower B** (Lower B (Hip-led)): HINGE **E** [intermediate/advanced; hybrid/functional/combat style], HINGE **E** [dumbbells only], THRUST **E**, SINGLE-LEG **E**, CURL **E** +1 recovery, QUAD-ISO, CALF +1 recovery, CARRY x 2 [hybrid/functional/combat style], TRUNK, HIP-SIDE [60-90, 90+; when THRUST leads]
- **Upper A perform** (Upper A (Chest and Back)): H-PRESS **E**, ROW **E**, ANTI-ROTATION **E** x 2, V-PRESS, V-PULL x 2 [45-60, 60-90, 90+], REAR DELT (pair B), SIDE DELT (pair B)
- **Upper B perform** (Upper B (Back and Upper Chest)): V-PULL **E**, INCLINE **E**, ROW **E**, ONE-ARM PRESS, CHEST-ISO [45-60, 60-90, 90+], REAR DELT (pair B), TRUNK (pair B)
- **Lower A perform** (Lower A (Squat-led)): SQUAT **E**, HINGE **E** from `Romanian Deadlifts`, QUAD-2, CURL **E**, CALF, TRUNK x 2 [60-90, 90+]
- **Lower B perform** (Lower B (Hip-led)): HINGE **E** [intermediate/advanced], HINGE **E** [dumbbells only], THRUST **E**, SINGLE-LEG **E**, THRUST [intermediate/advanced; 60-90, 90+], CURL **E**, QUAD-ISO, CALF, HIP-SIDE [60-90, 90+], CARRY **E** x 2 [not 20-30]
- **Push** (Push (Chest, Shoulders, Triceps)): H-PRESS **E**, V-PRESS **E** +1 recovery, CHEST-ISO **E** +1 recovery, SIDE DELT **E** +1 recovery, TRICEPS +1 recovery, TRICEPS +1 recovery
- **Push 2** (Push (Upper Chest-led)): INCLINE **E**, H-PRESS **E**, CHEST-ISO **E**, SIDE DELT **E**, TRICEPS, TRICEPS
- **Pull** (Pull (Back, Rear Delts, Biceps)): ROW **E**, V-PULL **E** +1 recovery, LAT-ISO, REAR DELT **E** +1 recovery, BICEPS **E**, BICEPS, TRUNK
- **Pull 2** (Pull (Pull-Up-led)): V-PULL **E**, ROW **E**, LAT-ISO, REAR DELT **E**, BICEPS **E**, BICEPS
- **Hard Gym** (Heavy Legs, Row, Carry and Rounds (the hard gym day)): SQUAT **E**, HINGE **E** from `Romanian Deadlifts`, SINGLE-LEG x 2, CURL **E**, ROW, CARRY x 3
- **Upper and Power** (Upper Strength and Rotational Power (no loaded legs)): POWER x 3 [intermediate/advanced], ROTATION x 3, H-PRESS **E**, V-PULL **E** x as the lead from `Pull-Ups`, the same all plan, V-PRESS from `Landmine Press`, REAR DELT
- **Easy Day** (Easy Day (Row, Light Press, Easy Aerobic)): ROW **E** x as the lead at 3 left, INCLINE **E** at 3 left, REAR DELT (pair B), TRUNK (pair B) at 3 left
- **A2 learner** (Full Body A): SQUAT **E**, H-PRESS **E**, V-PULL **E**, CURL **E** (pair B) [fat_loss/functional/conditioning], SIDE DELT (pair B) [fat_loss/functional/conditioning], TRUNK [fat_loss/functional/conditioning], CURL **E** (pair B) x 2 [hypertrophy], SIDE DELT (pair B) x 2 [hypertrophy], TRICEPS (pair C) x 2 [hypertrophy], CALF (pair C) x 2 [hypertrophy]
- **A2 older** (Full Body A): SQUAT **E**, H-PRESS **E**, V-PULL **E**, CURL **E** [not 20-30], TRUNK x 2 [45 minutes and up], REAR DELT x 2, BALANCE **E** (first), CALF x 2
- **A2 build** (Full Body A): SQUAT **E**, H-PRESS **E** (pair A) +1 muscle, V-PULL **E** (pair A) +1 muscle, CURL **E**, SIDE DELT (pair B), TRICEPS (pair B), TRUNK x 2, CHEST-ISO [60-90, 90+], CALF [60-90, 90+]
- **A2 perform** (Full Body A): SQUAT **E**, H-PRESS **E** (pair A), V-PULL **E** (pair A), CURL **E**, ANTI-ROTATION x 2, REAR DELT, CALF

**The three sport-week days (combat or any hard sport; placement in rule 9 of (f))**

*Hard Gym Day* (at most 6 slots, plus the intervals)
1. SQUAT **E**, tier 1
2. HINGE **E**, tier 2
3. SINGLE-LEG, 2 sets
4. CURL **E**
5. ROW
6. CARRY
7. the week's one interval piece, shaped to the sport's rounds (3 min hard, 1 min easy for a striker), on a machine that spares what the sport batters

*Upper + Power* (no loaded legs)
1. POWER (`Medicine Ball Slams`)
2. ANTI-ROTATION as rotational power (`Landmine Rotation`) for a striker
3. H-PRESS **E**, tier 1 at low reps
4. V-PULL **E**
5. V-PRESS (`Landmine Press` first)
6. REAR DELT
7. 10 easy minutes

*Easy Day* (everything at 3 left)
1. ROW on a chest pad
2. INCLINE, light
3. REAR DELT + TRUNK as a pair
4. 25-40 min easy on `Elliptical`, `Rowing Machine` or `Treadmill (Steady)` at talking pace

No loaded legs, carries, swings, jumps, intervals or shadow boxing on the Easy Day.

---

## (c) Weekly set targets and must-haves

Working sets a week in a loading week of block 1, counting a secondary muscle at half. These are checks on the finished week, not a reason to add a tenth exercise: if the window cannot hold them, say so and keep the sessions honest.

| | Chest, back, quads, hamstrings | Glutes | Side delts, rear delts, biceps, triceps | Calves | Trunk |
|---|---|---|---|---|---|
| Muscle gain, beginner | 6-8 | 6-8 | whatever the compounds give | 0-3 | 2-4 |
| Muscle gain, novice | 8-10 | 6-10 | 4-8, with biceps and triceps at 5 or more direct | 5-6 | 4-6 |
| Muscle gain, intermediate | 10-16 | 8-12 | 6-12 | 6-8 | 4-8 |
| Muscle gain, advanced | 12-20 | 8-14 | 8-14 | 6-10 | 4-8 |
| Fat loss | the row for their level, lower end | same | same | 0-4 | 2-6 |
| Functional | 6-10 | 6-10 | 3-6 (rear delts at the top of that) | 0-4 | 4-6 plus one carry |
| Conditioning / combat | 6-10, back at least 1.25 x chest | 6-8 | rear delts 4-6, the rest from compounds | 0 | 4-6 plus one carry |

Two-day and 20-30 minute plans fall under these; the floor there is **3 hard sets a week for each of squat, hinge, push and pull**.

Must-haves, every week, every goal:
1. **A hinge and a knee curl.** Hamstring sets at least two thirds of quad sets. Neither slot is ever rotated out in a later block: the 20-30 minute day keeps its curl in every block. A sore back or hip has no loaded hinge, so a hip thrust and a curl take its place.
2. **A horizontal row as well as a vertical pull.** Rows are 40-60% of back sets; never more than two thirds of back work in one plane.
3. **Back sets at least equal to chest sets, and no more than 3 direct sets above them** (a striker excepted). Rear-delt sets count toward that gap from the fourth.
4. **Rear delts trained directly** from novice up (2-3 sets is enough for functional goals).
5. **Muscle gain from novice up:** direct biceps and triceps on two days, calves twice, side delts directly (twice from intermediate).
5b. **Functional goal:** a single-leg lift, an anti-rotation move and a carry every week (a two-day, 20-30 plan gets the one-arm half-kneeling press and the carry, and is offered a third day for the rest). From 60: a sit-to-stand, a carry and balance before any arm isolation.
6. **Press angles differ across the week** (flat, incline, overhead) and a day holds **at most two presses**.
7. **Trunk sets never exceed chest sets**, and trunk plus carry is about 8 a week (9 at most in a long window). No shrug slot: rows, hinges and carries train the traps.
8. **Each muscle at least twice a week** wherever there are 3 or more days.

---

## (d) Across the four blocks (4 weeks each: three loading, one lighter)

| | Block 1 | Block 2 | Block 3 | Block 4 |
|---|---|---|---|---|
| Tier 1 reps (muscle gain, fat loss; never under 5) | 8-10 (intermediate and advanced 6-8) | 6-8 | 5-7, plus a set | 6-8 at 1-2 left |
| Tier 1 reps (functional) | 6-8 | 5-7 | 4-6 | 4-6 with one heavier top set |
| Tier 1 reps (conditioning / combat) | 4-6 | 3-5 | 3-5 | 3 x 3-4, hold strength while the sport peaks |
| Beginner | 10-12 at 3 left, small lifts as tier 3 | the same | the same | the same: the weight is what climbs |
| Tier 2 | 8-10 (novice 10-12) | 8-10 | 8-10 | 8-10 |
| Tier 3 | 10-12 | 12-15 at the same weight | 10-12 with the next weight | 12-15, last set to 0-1 left (advanced only) |
| Effort | 2 left (beginner 3) | 2 left | 1-2 left on tier 2 and 3 | as block 3 |

- **Week 1** of the plan finds the weights. **Week 4 of every block** keeps the exercises at about two thirds of the sets (two at least; one on a small lift). The weight comes down by the app's own rule, about 30%.
- **Main lifts stay for the whole plan.** Intermediate and advanced may take a close variation in blocks 2 and 4 (`Front Squat` for `Barbell Squats`, `Chin-Ups` for `Pull-Ups`, `Sumo Deadlift` or `Trap Bar Deadlift` for `Deadlifts`).
- **Accessories change at a new block**, each for the next name on **its own slot's** list. A slot is never replaced by a different slot: the curl stays a curl, the hinge stays a hinge, the row stays a row.
- **A place one block has no room for is left out of all four**, so a day keeps its shape for the whole plan. A later block's names may run two minutes longer; that never costs a place.
- **Block 3's extra set** goes to the day's lead lift, from intermediate, where the day has the time; never past five.
- **Volume** grows by about one set per muscle per block for intermediate and up (added to tier 2, not as a new exercise); beginners and novices hold sets and add load and reps.
- **Progress, with nothing logged yet:** one climb for every lift ((i) 2).
- **Body weight:** never more reps than the person's own estimated strength allows; under the least worth doing, the next name is used.

---

## (e) Warm-up by day type

Five to eight minutes (four in a 20-30 session), in this order: 2-4 min easy pulse-raiser, two or three drills for **today's** patterns, then build-up sets of slot 1 (tier 1: two or three rising sets; one for a beginner or a machine lift). Later lifts get one lighter set only when they open a new pattern.

| Day | Pulse | Drills |
|---|---|---|
| Squat-led (Full Body A, Lower A) | `Rowing Machine` or `Assault Bike` | `Leg Swings`, `Air Squat` (`Box Squat (Bodyweight)` for a beginner); `Band Pull-Aparts` on a full-body day |
| Hinge-led (Full Body B, Lower B) | `Elliptical` or `Assault Bike` | `Bodyweight Good Morning` (`Bodyweight Hip Hinge to Wall` for a beginner), `Glute Bridge`, `Leg Swings` |
| Glute-led (Full Body C) | `Rowing Machine` | `Glute Bridge`, `Leg Swings`, `Band Pull-Aparts` |
| Upper A, Push | `Rowing Machine` | `Band Pull-Aparts`, `Band Dislocates`, `Scapular Push-Ups` |
| Upper B, Pull | `Rowing Machine` | `Scapular Pull-Ups`, `Band Dislocates`, `Wall Slides` |
| Home, no machine | `Lateral Step Touches` or `Jumping Jacks` | as the row above for the day |
| 60 and over, or a sore back | `Treadmill (Steady)` walk | add `Bird Dog`; balance work goes in the session, not the warm-up |

A warm-up never holds a drill for a joint the day does not train, a loaded lift, or anything tiring. A wrist or ankle drill on a pull day is wrong.

---

## (f) What never goes where

1. **Name = contents.** A day called Pull holds no press, no front raise, no chest work. A day called Upper names its lead ("Chest and Back", "Back and Shoulders"). A full-body day is named by its three lead lifts.
2. **No front raises, anywhere**, unless he asks: presses cover front delts.
3. **Never three presses in a day**, never the same press angle on every day, never two lifts from one slot in a day except on Push and Pull where the slot is listed twice.
4. **A core-row hybrid is trunk work, not a row** (`Renegade Row`, `Plank Shoulder Taps`, `Bear Crawl`): it never fills ROW and never counts toward back sets.
5. **Pairs only where they cost nothing.** Allowed: two tier 3 moves for different muscles; a curl with a leg extension on machines; one push-pull pair a day of stable tier 2 lifts (dumbbell or machine press with a cable, pulldown or supported row) with 75 s after each (45 s in a 20-30 session), so each lift still gets two to three minutes between its own sets. Every pair's rests are printed and counted in the minutes. Never paired: any tier 1 lift, barbell bench, T-bar or barbell rows, deadlifts and Romanian deadlifts, squats, loaded lunges and split squats, any carry, anything with grip in both (carry + row, pull-up + deadlift).
6. **Rest is paid for in exercises.** Lower-body compounds 90 s or more, tier 1 150 s or more. If the day does not fit, a slot goes. A combat or conditioning lifter still gets at most 6 slots.
7. **Order:** power, then tier 1, then tier 2 (all the leg compounds before any upper lift on a full-body day; on an upper day the main press before the overhead press), then isolation (calves never ahead of a compound), then trunk, then carry, then cardio. Trunk and grip work never come before a lift that needs them.
8. **The same lead squat never appears on two days of a week** (a beginner's fourth day repeats day A on purpose). A second squat exposure is a different slot (QUAD-2 or SINGLE-LEG) or two easy practice sets for a beginner.
9. **Sport nights.** A hard class (effort 0.7 or more) counts as a hard day and as that week's hard conditioning.
   - **Hard days hard, easy days easy.** Where the person can lift on a class day, the Hard Gym Day goes on it, lifting earlier and class later, and the days either side are the Easy Day or rest.
   - Where the gym days are fixed and none is a class day: stack all the hard gym work (heavy legs and the intervals) onto **one** day, the one directly after a hard night that has the most rest days after it. The day **before** a hard night gets Upper + Power with no loaded legs. A day **between** two hard nights is the Easy Day.
   - The app says this once and offers the better week (lift on the class days, in the morning) rather than silently accepting the worse one.
   - Two gym days: the Hard Gym Day and the Easy Day. Four or more: the three, and easy aerobic on the rest.
   - Any other goal with a hard sport keeps its normal split, the leg days placed on or after the class days by the app's own rule.
   - The gym adds **at most one** hard interval piece a week, on the Hard Gym Day, shaped to the sport's rounds, on a machine that spares what the sport batters (bike for a striker).
   - Weekly leg volume is cut by about a third against a non-sport peer, by dropping QUAD-2 and CALF first. A striker gets rotational power and rear delts every week.
10. **Kit is real.** A home plan never names a T-bar, landmine, cable or machine move; a bar move needs the bar and rack ticks. If the list for a slot is empty for that kit, the slot is skipped and said, not filled with something from another slot.
11. **Jumps** are for intermediate and advanced, first in the squat-led day, 45 minutes or more, three sets of four: never a beginner, from 65, pregnant, with a health tick or a sore joint (the app's own stops).
12. **Beginners:** no Nordic curls, barbell hinges from the floor, pull-up negatives, jumps or swings. One new pattern per slot, repeated for 16 weeks.

---

## (g) What the app still decides

The blueprint gives the slot, the order, the dose and the preference list. The app keeps:
- **Weights** (by the shares and the climb in (i)), build-up ladders, progression from the log, the testing week, deload weights.
- **Injuries:** its own exclusion lists remove names from every slot list before picking. For a flagged lower back the order inside the lists flips to supported first (SQUAT: `Leg Press`, `Goblet Squats`; HINGE: none is allowed, so THRUST and CURL take its place; ROW: `Chest-Supported Row`, `Seated Machine Row`; V-PRESS and H-PRESS: machine or back-supported; CURL unchanged and required). Whether and when a sore joint takes load again is the app's injury rules, never this sheet. No rehab drill is prescribed from here.
- **Pregnancy, age (60 and 65 rules), health conditions:** its existing hard stops and caps, applied to the list before the first pick.
- **Kit ticks and bans:** a banned or unowned move is struck from the list; the next name takes the slot. It must also know which catalogue names can be done with which implement (for example whether `Romanian Deadlifts` and `Chest-Supported Row` are available with dumbbells and a bench): this sheet assumes they are.
- **Which name on two equal days**, exercise swaps he asks for, and "today only" changes (shorten: drop from the bottom of the day's slot list, essentials last).
- **The honest minutes**, on its own clock; if the essentials alone overrun the window it says the real time.
- **Sport entries, recovery and time of day** as inputs to the sport rule in (f).
- **The words** on every card.

What it should stop doing: scoring candidates, rotating accessories by seed, filling time with extra trunk, shrug or mobility slots, and balancing push and pull after the fact. The slot order already is the balance.

---

## (h) What was decided when the sheet became code (1 Jan 2027, CSCS)

1. **The app's injury exclusions stand.** A sore lower back gets THRUST plus CURL for its hinge, never the cable pull-through.
2. **A press or a pull with nothing left on its list has real second choices** (floor press, neutral-grip press, raised push-ups, a landmine press; a row for a pulldown). A fly, side raise or curl with nothing left is left out and said.
3. **A home kit nobody asked about is dumbbells, a bench and bands.** Anything else needs the tick.
4. **Dumbbells only, a beginner's row is the bent-over dumbbell row**: no supported row exists without a bench, and a light one is the hinge they are already learning.
5. **The knee curl never alternates** with a single-leg lift in a 20-30 minute week (must-have 1 wins over the old note).
6. **A beginner's fourth day is day A with a pulldown for its row**, and the days do not shift from block to block: rows and pulldowns come out even and the calendar stays put.
7. **Lower B is led by the hinge for hybrid style, functional and conditioning goals from intermediate; by the hip thrust for everyone else**, because Lower A already holds a Romanian deadlift.
8. **Two gym days a week of muscle gain or fat loss** take a second, small chest exposure in place of the second trunk slot.
9. **A 90-minute window is not filled.** Nine slots is a full session.
10. **Low recovery** keeps three quarters of the places, never under four.
11. **A strong enough test for pull-ups and push-ups**, from the app's own estimate: under it, the pulldown or the raised push-up is used.
12. **The power move is slams only**: the day sits beside a hard sport night, where jumps and swings are out.
13. **Trunk work lives on leg days and the pull day**, never on both lower days and the pull day at once.
14. **Style shows.** Hybrid, functional and combat styles get the jump, the carry, the work on one leg and, for muscle gain at 60 minutes, a short strong conditioning piece after the last leg day. Bodybuilding gets a second press angle, leg extensions beside the squat, rear delts on both upper days and no carry. Fat loss gets its conditioning inside the week.
15. **Equal names are shared out by person**, never by chance: two people on the same day may start on a different curl or fly, and each keeps theirs.
16. **Dumbbells and no bench: a front squat leads the third day.** No hip thrust in the catalogue can be loaded without a bench, and a floor bridge to 20 is no main lift for a heavy person. The bridge stays as small work.
17. **A low-recovery person's walk sits on a training day, at another time**: the owner's ruling of 14 November gives them no cardio on a rest day. A beginner's are in (m), on his later ruling. Everybody else's rest-day cardio is optional.
18. **The cardio a full day cannot hold is a session of its own** at another time that day, never squeezed in over the hour.

---

## (i) Weights, the climb, and the time (1 Jan 2027, CSCS, after the first blind mark of whole plans)

Weights are an estimate nobody has lifted. The testing week's discount for the level, the kit, his own limits, the injury and pregnancy rules and the age rules all come after everything here.

1. **One person, one strength.** The app prices each lift from a table of five. Read against the published strength tables, some of its lifts were out of step with the same person's others: a hip thrust was priced as a Romanian deadlift (half a deadlift, so under the squat), every curl off one figure, a woman's small lifts off her bench press, which is the weakest of her lifts, and the bench itself a tenth under the pulls. The first table is what each lift takes of the app's own price; the second is what every plan is then held to.
   - **Nothing goes up** for a health tick, a pregnancy, a lift that works a joint on the injuries list, or anything about the person not read. A sore lower back's hip thrust stands at the squat, not over it, and its goblet squat is not raised.
   - A hand weight for a small lift is never taken to 2 kg by the testing week where the estimate reaches 3: the step under it is the discount.
   - Somebody whose dumbbell would be the lightest pair does side delts and curls on a pin, which climbs in smaller steps.
2. **One climb for every lift.** A week's weight is the lift's estimate at that week's reps and effort, times a share that starts at the testing week's discount and ends a tenth over the estimate in week 15, quicker early on. Every lift is at the same share in the same week, so one that arrives in block 3 agrees with the ones already there. Advanced is read at intermediate all plan, as the testing week reads it. Somebody the app may not push climbs a fifth over their first weight at most, and a tenth on a lift that works a sore joint; from 75 or with a health tick, one real step a block; from 28 weeks pregnant, nothing.
3. **Double progression where a step is too big for a week.** Small lifts go 10-12, then 12-15 at the same weight, then 10-12 with the next. The next weight is taken only within two fifths of its price (four fifths after two blocks at the top of the range). Never past 15.
4. **Where there is no weight to add**, the third block does it a harder way and the reps start again: a stronger band, a higher step, hands a step lower, feet further out. Holds go up five seconds a block. A carry takes 2 kg a block and goes from 30 to 40 metres inside it.
5. **The time asked for, on the app's own clock.** A day under the window gets one more set on its small lifts and then its middle ones, never past four, never on rows or pulldowns (the week's pulling is already in step), trunk, carries or balance. Not for a beginner (18 sets), low recovery, or a 90-minute window: those say why they are short. A beginner's muscle-gain week puts its walk there.
6. **Every first lift is built up to**: a hip thrust, a pair of dumbbells, a pull-up with a belt (one set of five at body weight).
7. **A pull-up with a belt is not rotated into a pulldown** on the fighter's strength day; the belt goes up at block 3 and stays up.
8. **No fifth set for a fighter**: two classes and the hard gym day are enough.

| Lift | Men | Women | A beginner on top | A novice on top | Sore lower back, at most | Stops at |
|---|---|---|---|---|---|---|
| `Hip Thrust` | 1.8 | 1.8 |  |  | 1.4 |  |
| `Smith Machine Hip Thrust` | 1.8 | 1.8 | 1.2 |  | 1.4 |  |
| `Machine Hip Thrust` | 1.8 | 1.8 | 1.3 |  | 1.4 | 100 kg |
| `Dumbbell Hip Thrust` | 1.35 | 1.4 | 1.2 |  | 1.1 | 30 kg |
| `Romanian Deadlifts` | 1.12 | 1.3 | 1.15 |  |  |  |
| `Leg Press` | 0.85 | 1 | 1.15 | 1.1 |  |  |
| `Hack Squat` | 0.95 | 1 |  |  |  |  |
| `Goblet Squats` | 1.25 | 1.3 |  |  | 1 | 40 kg |
| `Dumbbell Front Squat` | 1.3 | 1.35 |  |  |  |  |
| `Step-Ups` | 1 | 1 | 0.7 | 0.7 |  |  |
| `Leg Extensions` | 1.3 | 1.5 |  |  |  |  |
| `Seated Leg Curl` | 1.15 | 1.5 |  |  |  |  |
| `Lying Leg Curl` | 1.05 | 1.35 |  |  |  |  |
| `Hip Abduction Machine` | 1 | 1.5 |  |  |  |  |
| `Standing Calf Raise Machine` | 1.1 | 1.3 |  |  |  |  |
| `Seated Calf Raises` | 1 | 1.15 |  |  |  |  |
| `Leg Press Calf Raise` | 1.1 | 1.5 |  |  |  |  |
| `Barbell Bench Press` | 1.1 | 1.1 |  |  |  |  |
| `Dumbbell Bench Press` | 1.1 | 1.1 |  |  |  |  |
| `Dumbbell Floor Press` | 1.05 | 1.05 |  |  |  |  |
| `Chest Press Machine` | 1.15 | 1.2 |  |  |  |  |
| `Incline Dumbbell Press` | 1 | 1 |  |  |  |  |
| `Incline Machine Press` | 1 | 1.05 |  |  |  |  |
| `Incline Barbell Bench Press` | 1.1 | 1.1 |  |  |  |  |
| `Dumbbell Shoulder Press` | 1.2 | 1.25 |  |  |  |  |
| `Shoulder Press Machine` | 1.15 | 1.3 |  |  |  |  |
| `Half-Kneeling Single-Arm Dumbbell Press` | 1.1 | 1.1 |  |  |  |  |
| `Overhead Press` | 1.05 | 1.1 |  |  |  |  |
| `Arnold Press` | 1.05 | 1.1 |  |  |  |  |
| `Lat Pulldown` | 1.15 | 1.2 |  |  |  |  |
| `Close-Grip Lat Pulldown` | 1.15 | 1.2 |  |  |  |  |
| `Seated Cable Row` | 1.05 | 1.2 |  |  |  |  |
| `Seated Machine Row` | 1.05 | 1.2 |  |  |  |  |
| `Chest-Supported Row` | 1 | 1.05 |  |  |  |  |
| `Pec Deck Machine` | 1.3 | 1.6 |  |  |  |  |
| `Cable Flyes` | 1 | 1.3 |  |  |  |  |
| `Dumbbell Flyes` | 1 | 1.2 |  |  |  |  |
| `Straight-Arm Pulldown` | 1.1 | 1.3 |  |  |  |  |
| `Lateral Raises` | 1.05 | 1.05 |  |  |  |  |
| `Cable Lateral Raises` | 0.9 | 0.9 |  |  |  |  |
| `Machine Lateral Raise` | 1.4 | 1.6 |  |  |  |  |
| `Rear Delt Flyes` | 1.05 | 1.05 |  |  |  |  |
| `Cable Rear Delt Fly` | 0.95 | 1 |  |  |  |  |
| `Face Pulls` | 1.5 | 2 |  |  |  |  |
| `Reverse Pec Deck` | 1.6 | 2 |  |  |  |  |
| `Hammer Curls` | 1.5 | 1.8 |  |  |  |  |
| `Dumbbell Curls` | 1.4 | 1.7 |  |  |  |  |
| `Incline Dumbbell Curls` | 1.2 | 1.5 |  |  |  |  |
| `Cable Curls` | 1.15 | 1.5 |  |  |  |  |
| `Preacher Curl (EZ bar)` | 1.05 | 1.25 |  |  |  |  |
| `Cable Crunch` | 1.5 | 1.7 |  |  |  |  |
| `Dumbbell Woodchop` | 0.7 | 0.9 |  |  |  |  |
| `Cable Woodchops` | 0.6 | 0.7 |  |  |  |  |
| `Landmine Rotation` | 0.7 | 0.7 |  |  |  |  |
| `Front Squat` | 1.02 | 1.02 |  |  |  |  |
| `Deadlifts` | 0.93 | 0.93 |  |  |  |  |
| `Rope Tricep Pushdown` | 1 | 1.35 |  |  |  |  |
| `Overhead Tricep Extension` | 1 | 1.25 |  |  |  |  |
| `Lying Dumbbell Tricep Extension` | 1.1 | 1.4 |  |  |  |  |
| `Skull Crushers` | 1 | 1.25 |  |  |  |  |

| First lift | The other | Stands at | Why |
|---|---|---|---|
| `Barbell Squats` | `Hip Thrust`, `Smith Machine Hip Thrust`, `Machine Hip Thrust` | 1.1 to 1.7 | the hips move more in a thrust than a squat, never less |
| `Barbell Squats` | `Romanian Deadlifts` | 0.65 to 1.1 | a pair of dumbbells, held by the grip |
| `Barbell Squats` | `Leg Press` | 1.5 to 2.5 | seated, a short range, nothing to balance |
| `Barbell Squats` | `Front Squat` | 0.75 to 0.88 | the upper back gives out first: never above the back squat |
| `Barbell Bench Press` | `Dumbbell Bench Press`, `Incline Dumbbell Press`, `Chest Press Machine` | 0.7 to 1.15 | each arm steadies its own; a machine steadies itself |
| `Barbell Bench Press` or `Chest Press Machine` | `Chest-Supported Row`, `Seated Cable Row`, `Seated Machine Row` | 0.75 to 1.35 | press and row are near equal, a woman rows a little more |
| `Incline Dumbbell Press` | `Dumbbell Shoulder Press` | 0.65 to 1 | overhead sits just under incline |
| `Barbell Bench Press` | `Incline Barbell Bench Press` | 0.72 to 0.88 | four fifths of the flat press |
| `Dumbbell Shoulder Press` | `Lateral Raises`, `Rear Delt Flyes` | 0.25 to 0.52 | one joint on a long arm: a third to a half of the press |
| `Trap Bar Deadlift` | `Deadlifts` | 0.9 to 0.96 | the trap bar sits closer and starts higher |
| `Goblet Squats` | `Dumbbell Front Squat` | 0.95 to 1.4 | two at the shoulders are never lighter than one at the chest |
| `Preacher Curl (EZ bar)` or `Cable Curls` | `Hammer Curls`, `Incline Dumbbell Curls`, `Dumbbell Curls` | 0.7 to 1.45 | the pair together is near the bar |
| `Rope Tricep Pushdown` or `Skull Crushers` | `Preacher Curl (EZ bar)`, `Cable Curls` | 0.65 to 1.25 | front and back of the arm are close |

---

## (j) What changed after the blind mark of 1 January (8.0 of 10; CSCS)

Where this differs from the tables above, this wins.

1. **A raise or a rear-delt fly is a third to a half of the press, per hand.** One joint on a long arm: the published tables put a lateral raise at 0.3 to 0.5 of the dumbbell shoulder press. The rule that lifted a 2 kg testing-week dumbbell to 3 (which the app rounds to 4) is gone. At 2 kg the reps climb 12-15, 15-18, 18-20, never past 20.
2. **An incline bar is four fifths of the flat bar** at equal reps. A front squat stays at 0.75 to 0.88 of the back squat of the same week. Two dumbbells at the shoulders are never lighter than one at the chest.
3. **The weight goes up before the reps do.** One range a slot all plan, and the next real weight as soon as it is within a fifth of its price; the reps climb a range only where it is further off. One real step a block for a small lift, a tenth a week at most for the others (a jump of a quarter is a new injury risk and reads as a mistake).
4. **A pull-up belt climbs 2.5 kg a block**, for anybody the plan may push, as the bars do.
5. **Effort builds.** Three left for the lifts of more than one joint at the start for a beginner, two to three for a novice or an intermediate, two for the advanced; the third block is the hardest; the small lifts run one ahead. The first block of a cut is one easier. A novice from 50 builds as an older one does.
6. **One lift a week peaks.** Muscle gain from intermediate: the week's first main lift does 5 x 5-7 in the third block, every other stays at 4 x 6-8. A cut has none. Three lifts at five heavy sets in one week outruns moderate recovery.
7. **Accessories hold long enough to be seen to climb.** A novice's, and everyone's second-tier lifts, move on once, at the third block. Small lifts still change at each block from intermediate. This keeps the owner's "accessories change at a new block".
8. **A machine asks no skill**, so a beginner (women 1.5, men 1.2) and a novice (1.12, 1.05) are priced nearer a trained person on a two-handed pin than under a bar, half of that from 60. Basis: an untrained woman of 20 to 30 leg-presses about 1.4 times her body weight once on an upright machine, a man 1.9 (fitness-test norms, from memory: no copy is in this repository), about a fifth more on a sloped sled, and adds about a third in four months. The testing-week discount and every hold still come after it; nothing rises for a health tick, a pregnancy or a joint on the list. Trunk work is not in it.
9. **Two side-delt slots a week for muscle gain**, and for a cut on four days, three sets each. A beginner's muscle week gets loaded trunk work (a cable crunch).
10. **Push, pull, legs, upper, lower**: the push day has two chest presses at two angles and five triceps sets; the week stands at about 108 sets and no day is filled past its hour. Hip abduction is out.
11. **Lower B is led by a deadlift for every style from intermediate**; a bodybuilder's hip thrust comes second. Nobody asked for a glute-led day.
12. **A landmine press is never the week's overhead press**, a loaded calf raise never becomes a bodyweight one, and jumps are for cutting, functional and conditioning goals, two sets.
13. **A sore lower back is taught the hinge with nothing in the hands** (`Bodyweight Hip Hinge to Wall`), which the exclusion list allows, in place of the day's leg curl. The kettlebell deadlift is excluded and stays out.
14. **A pulldown that is only a band**: the day after the hinge pulls a dumbbell row, and the band goes beside the light press. Rear delts once a week.
15. **From 50, functional**: one balance hold a week, one walk set on a training day, and an unloaded split squat is called practice (four left).
16. **Rounds after a deadlift are on the bike**, never the rower. Easy cardio for somebody who loves it goes on a day off (optional, the owner's rule), so a squat day keeps to its hour.
17. **The fighter** gets trunk work that resists a twist in place of a second rear-delt slot, three squat sets from the third block, and landmine rotation as the fast lift: a woodchop was being priced as strength work.

**Marked faults not taken.** Front squat "too heavy" for one man: it was compared with a back squat four weeks older; against the same week it is 80%. The knee curl in a 20-30 minute week stays: it is the week's only one. 45-second pairs at that length stay: each half still rests over a minute while the other is done, and the effort is now lower. A 61-year-old's leg press with a sore back stays near 70 kg: depth, not weight, is what his back limits. A second programmed walk on a rest day, and how fast the advanced climb, are the owner's.

---

## (k) An advanced lifter's climb (the owner, 1 Jan 2027: "Close half the gap each block", over keeping it cautious)

1. **Who**: the advanced level, under 60, with nothing that holds the plan back for that lift: no health tick, no pregnancy, no sore joint it works, and level, age, injuries and health all read. A lift he gave a number for at setup keeps its own rule.
2. **What**: block 1 is untouched (an intermediate's start, the testing week's discount). Each new block then moves half of what is left from block 1's loading weight to what his own advanced row prices at that block's reps and effort: a half, three quarters, seven eighths. Rounded down to a real step, never over his own price, never down. A lift that arrives late stands where it would have.
3. **Cost, said plainly**: the first step is the largest. A bench of 65 or 70 kg in week 3 is 85 to 90 in week 7. The effort words are the brake, and his log is the fix.
4. **His log wins**: the plan keeps the ordinary weight beside the climbed one, and puts it back in the weeks ahead the day he logs the lift. It never climbs on its own again.
5. **Dumbbell presses stop at 0.88 of the table's advanced row**: that table's bench outruns its row, and nobody presses heavier dumbbells than they row. The pull-up belt keeps its 2.5 kg a block.

## (l) A plan changed after it was made (step 4; CSCS)

1. **A day from the sheet stays one.** A swap, a ban or an ache takes the place's own next name at the sheet's reps and weight, and keeps the place's sets, effort and pair. No old pass fills, trims, balances or reorders it.
2. **The weight of a lift brought in** is what the plan would have reached had it been there from the start, so it agrees with the same lift on another day.
3. **A shorter day** gives up the places it can do without, lowest first, a pair together; then a set off each lift under the first, down to two; then its other lifts while three are left. The first lift keeps every set and no rest is cut.
4. **A rebuild is the sheet again** for the new answer. His swaps, additions and logged weights go back on. Nothing changed gives the identical plan.
5. **An old plan stays on the old generator** in every one of these, whatever the switch says.

## (m) A beginner's two optional walks (the owner, 1 Jan 2027: "Yes, add the optional walks"; the details CSCS)

1. **Who and what**: every beginner, whatever the goal or age, gets two optional easy walks a week on rest days, 20 minutes in block 1 rising to 30 in block 4, at a pace they can talk at. It narrows the 14 November ruling for beginners; anybody low on recovery, said or from a hard class, still gets nothing on a rest day.
2. **Where**: never on two days running, never on a class day, the day before a leg day last, and one rest day always left empty. Where only one fits (five training days) there is one; where none does (six) there is none.
3. **Optional means optional**: the rest-day card the app already has. Never due, never missed, never counted.
4. **Lifting days keep to the time asked for**: a beginner's fat-loss walks at another time of a lifting day are gone. A walk stays after the lifting only where the time asked for has room for 12 minutes or more.
5. **From 60, and pregnant**: the same two, not two more. The walk a beginner over 60 had set on a lifting day goes with the rest; a novice over 60 keeps theirs.
6. **Basis**: the activity guidelines (WHO 2020, ACSM) ask about 150 minutes a week, and three short sessions reach a fraction of it. An easy walk is the lightest dose there is and costs the next session nothing. **Cost, said plainly**: a beginner losing fat who skips the walks has only the steps target beside the lifting.

## (n) The card waits for a ticked set (the owner, 1 Jan 2027: "Hold until the exercise has been ticked off"; the details CSCS)

Every plan, not only these. The weeks ahead are a forecast; today's weight for a lift with nothing ticked is what its first loading week asked, in this block's reps and effort, without the weekly steps, the block's gain or (k)'s climb. So (k) is seen in the weeks ahead and never on the card of somebody who logs nothing, and a log puts a lift on its own sets. Basis: a load nobody has lifted yet has produced no adaptation to build on.

## (o) Small sheet fixes (1 Jan 2027, CSCS, after the third look at whole plans)

Where this differs from anything above, this wins.

1. **A pull-up or chin-up is built up to with their own body weight**, one set of five (three where the work is fives or fewer, or has nothing added). The printed plan had called it an empty bar; the card never did.
2. **Two left is the hardest a lift of more than one joint is asked for**, in any block. One to two only for the advanced, muscle gain, high recovery, third block. A small lift stays at two left and takes its **last set** to one ("RPE 8, last set 9"). An advanced lifter's first block is untouched on the big lifts, so the effort no longer builds for them: the weight does.
3. **A minute after each half of a pair**, at every length. A press with a pull takes 75 s from 45 minutes, comes down to the minute first when the day is over its time, and then the small pair gives a set off both halves, never under two. A few minutes over is answered that way before a place is dropped. Cost: a 20-30 minute day is two sets of its press and pull, not three.
4. **A front squat is 80 to 85% of the back squat of the same block, a trap bar 5 to 10% over a straight bar at equal reps** (the straight bar came down 7%; the trap bar did not go up). A front squat in week 7 can still match the back squat of week 3: that is (k), four weeks on, not a front squat priced as a back squat.
5. **Nobody from 60, nor a novice from 50 training for everyday strength, has a walk set on a lifting day.** Both of the week's walks are on days off, so they show as optional, as everything on a day off does.
6. **Balance opens the day**, on fresh legs, as part of the warm-up. Never last, never in a pair.
7. **Single-leg work meets a weight before it works with one.** From 50, a novice goes from a split squat with nothing in the hands (block 1) to a light pair with four left (block 2) to a working pair (block 3). A sore lower back still gets no kettlebell deadlift, raised or not: the exclusion list rules it out.
8. **A twist for speed is light and has no effort number**: "fast, stop when it slows", at about half of what could be turned slowly, and it holds there. Woodchops left the anti-rotation place, which a side plank shares with the band press. The fighter's hard gym day opens with two sets of three small jumps, outside the count of places.
9. **A raise stops at fifteen reps.** At fifteen it takes the next dumbbell once that is half of what they press overhead or less; until then it holds at fifteen.
10. **Calves twice a week for a three-day novice** (the second trunk drill gave way), **curls twice for a muscle-gain beginner** (the rear-delt fly gave way: three rows a week already train it, and the 18 sets are full), and a five-day week near 105 sets: 75 s rests on small lifts from an hour up, and no extra set on a straight-arm pulldown.

## (p) The roads a plan is changed by (1 Jan 2027)

Held over the twelve people, off the sheet or on it, by `test:blueprint-roads`.

- **"Update my plan", from a plan the old generator made.** This is how everybody who already has a plan gets the sheet. Days trained, this week's running session, logs, place in the plan, "never again", exercises swapped in or added, and every weight that came from the person are kept; the sessions ahead are the sheet's, whole, so most exercises are new, and the card says so. The old generator's own guesses at a weight are not carried: the sheet prices those. Undo puts back the old plan to the letter. Asked again it says up to date. A safety fix never brings the new kind of plan with it.
- **A block done again** is that block again (`sheet_block` on the day), never a second testing week, and the blocks after it keep their own exercises and efforts through any later change.
- **After a break, a poor check-in, a lighter week:** the day's first lift is its main lift whatever it is (a leg press, a hip thrust), so it keeps its two sets; "last set 9" goes before anything else does.
- **A new block's offer, its build-up, a stated limit:** the climb behind a weight moves with the weight, and a build-up that proves one lift leaves the others where the sheet put them.
- **Another kind of session** is priced by the sheet. **An ache that ends** gives back the pairs as well as the exercises.
- **Opening the app moves nothing.** The repair that puts a late press back with the big lifts was moving a leg curl written to follow a hip thrust.
- **A week's note never says "close to failure"**: nothing on the sheet but a small lift's last set is.

## (q) Two short days still press twice (2 Jan 2027)

Measured over 5,120 low-recovery 20-30 minute weeks (four goals, four levels, two to six days, four kits, two ages, all four blocks): 64 held under four hard sets of pressing, none under four of pulling. All were one week: **two days, body weight only, novice**. They cannot do a pike push-up yet, so the overhead place on the second day was empty and the week's pressing was one pair of push-up sets. The same hole was in their longer sessions too (two or three sets).

- **A second push-up takes the overhead place, in a two-day week only** (`twoDayStandIn`): four sets a week at 20-30 minutes, the row beside it in a pair, so pulling is four as well. Three days have a third to press on.
- **What gives way is the day's trunk hold, and only where the clock is short.** A push-up is held by the trunk as well; nothing else in the week presses.
- The pair rests stay. Two sets twice a week is thin but enough to hold and, at this level, to build: four hard sets a week is the low end of what still grows a muscle (Schoenfeld 2017's under-five group, Iversen 2021 on training short of time), and frequency and effort carry it. Every other short low-recovery week was already at four to nine sets of pressing and four to eleven of pulling.
- Not touched: 24 of those weeks have a day of 36 to 39 minutes in the last two blocks, all body weight and aged 64 with an everyday-strength or conditioning goal, where an unloaded lift takes 15 to 20 reps. The day says so.


## (r) General rules, after thirty new people (2 Jan 2027; CSCS, the lead's decisions, the details the builder's)

The sheet marked 8.0 on the twelve people it was written for and **6.7 on thirty it had never seen**. Each fault below is fixed as a rule, held over a seeded crowd of 500 (`scripts/blueprint-crowd.ts`, `test:session-blueprints` 2b), not for the person it was found on. Where this differs from anything above, this wins.

1. **Pregnant.** Pelvic floor work is in every training day's warm-up (the owner's ruling; the sheet's own drills had overwritten it). No hip thrust or bridge at any stage: nothing heavy on the lap, nothing lying back. That day is led by the legs (`Leg Press`, or dumbbells held at the shoulders), and the glutes get a `Cable Pull-Through`, a `Hip Abduction Machine` or a `Glute Kickback Machine`. No lift changes as the weeks go on, so a trap bar is never traded for a straight one.
2. **Rehab for every joint on the list, every session** (the owner's ruling; a knee's on leg days only): one small drill each in the warm-up, the gentlest the catalogue marks for it.
3. **A sore back or hip.** The hinge with nothing in the hands is a warm-up drill and never a working lift. A hip thrust leads one day a week, the legs lead the third full-body day, and the curl takes a fourth set.
4. **Rest follows the exercise it is after**: nothing in the hands, or a band, 45 to 75 seconds. The main lift of a 20-30 minute day, two minutes.
5. **Body weight.** Whole body every day, so every day pushes and pulls. Every slot has a ladder, one step harder each block, and the reps start again: `Knee Push-Ups`, `Push-Ups`, a pause, feet raised (`Decline Push-Ups`), `Archer Push-Ups`; two legs, `Split Squat (Bodyweight)`, back foot raised; `Reverse Lunge (Bodyweight)`, `Step-Ups (Bodyweight)`, `Cossack Squat (Bodyweight)`; `Sliding Leg Curl` to `Single-Leg Sliding Leg Curl`; a `Table Row` with the knees bent, then straight, then the feet raised. The step a person starts on is their level's, one lower for most women's presses and from 50. The card says what is harder where the weight would be. `Plank Shoulder Taps` in place of a bird dog.
6. **The Romanian deadlift is done with a bar** (`Barbell Romanian Deadlift (RDL)`) from novice where there is one: three quarters of the deadlift. A beginner keeps the dumbbells, and one from 60, for whom those are out, a `Kettlebell Deadlift`.
7. **A bigger lift stays for the plan**; small ones change at a new block. This NARROWS the owner's 16 November "accessories change at a new block" to the small lifts: a press or a row swapped in week 9 has no finish line, and it was the swap that turned a 34 kg floor press into push-ups.
8. **Never from a weight to none**, and no band or body-weight move leads a day that holds a loaded one: the two change places.
9. **Days asked for.** A novice's five or six days for muscle are five of lifting (push, pull, legs, upper, lower); a beginner's six at high recovery are four whole-body days and one of shoulders and arms.
10. **20 to 30 minutes for muscle**: three press-and-pull pairs a week at three sets, a leg press leading the third day, and a side delt and a curl in place of the second leg curl.
11. **Fat loss** has trunk work every week. **Muscle gain** has biceps and triceps both, from 45 minutes, before the second side delt; a small lift on two sets takes a third from the second block where the time allows. A carry goes further each block.
12. **The sport week's hard day keeps five lifts**; its rounds are a session of their own later that day when both do not fit. A fighter whose recovery is low only because of the classes is not cut twice.
13. **Low recovery** keeps five places from 45 minutes.
14. **Runners** are written here now. The runs are running.ts's; the lifting days it leaves are `Run A` and `Run B` (or one `Run One`, or an upper day as the third). On these plans the week's long run is longer from the first week, in walk-run too (30, 32, 33 ... 41, then 43 to 50 minutes by week 11), where the ladder had three sessions of 26 to 29 minutes for ten weeks. One easy optional ride where there are two runs, never a third run.

Not fixed: body weight only at 60 minutes or more runs 45 to 55; a sore back's 17 sets end a long day early; dumbbells only with sore knees is led by a band-braced squat hold.

## (s) The coach's page (2 Jan 2027; CSCS, from hand-written plans marked 8 to 8.5 blind beside ours at 5.25)

The lead's spec is one page of rules a coach wrote six plans by. Following it let a good deal go.

**Taken out.** Five families of rep rows, each with its own numbers a block. The learner's own splits. The third block's own reps on the peak lift. Dumbbell front squats as a second squat. The hybrid muscle plan's hard cardio after leg day. Low recovery losing whole places. Cardio "at another time of the day" for low recovery. And off the card (shared with today's plans): the plan's own next number raising a weight; a step over a deload for a session that only reached the bottom; "About right" twice running; "two reps past every top" before a light lift moves; three different fewest-reps-after-a-step; rows that climb two reps past last time.

**One rule for a weight.** Every prescribed set at the top of its range, or Too easy: the next step. Hard, or a set short: the same again; twice running, a step down. The plan's printed number never raises it, and added weight on a pull-up obeys it too (bodyweight to the top of the range first, then the smallest plate; a chin-up and a pull-up are one strength). Where a step is big the number is the reps that leave eight at the next weight, fifteen at most; then the step is taken for six or more. Body weight is chased to fifteen too (it was twenty); the next block's harder version is the step.

**What a week holds now.**
- Four days are upper and lower for everybody under 60, a beginner too.
- An upper day keeps biceps, triceps and side delts at three sets before a fly or an overhead press; 30 to 45 minutes does too.
- A full-body week for muscle trains each of those twice. Low recovery keeps every place and does two sets of the small lifts.
- Dumbbells and no bar, past a novice: a split squat leads and the goblet squat follows. A dumbbell-only third day is led by a lunge. A goblet squat may come twice a week.
- Functional days carry twice, work one leg twice, jump, throw and twist; a fifth day is conditioning. A sore back is taught the hinge with nothing in the hands.
- A conditioning goal is trained in every session (a five-minute finisher at least). With no kit and half an hour it is two pairs on 30 seconds' rest and the finisher.
- A fighter's fourth day is a steady 42 minutes at effort 6, not an easy half hour.
- Fat loss from 30 minutes: the time left in each session is easy cardio. Under 45 minutes the clock wins over a small lift.
- A runner's one gym day has a pulldown and trunk work. Between five-minute blocks and running without a walk come four eights and three elevens.
- For a sore joint the kind version first: no hack squat for a knee, no flyes, pullovers, boxing or gripped pressing for an elbow, no band dislocates for a shoulder. Nobody who does push-ups is given knee push-ups.

**Still off the coach's page, and why.** The owner's rulings: 18 working sets for a beginner (his session has 23), cardio on a day off is only ever optional and low recovery gets none there, accessories change at a new block, 20 to 30 minute sessions hold three or four lifts, no slowed lowering on a loaded lift. The injury stops: no pulldown of any kind for a shoulder, no loaded hinge for a back. Not done: smaller home dumbbell steps (the kit has none), rounds off the heaviest leg day for a fighter (at most three hard days a week, and the class nights are two of them).

## (t) What a coach does and the card did not (2 Jan 2027; CSCS, after twelve people nobody had built for were marked 6.3 against 8.4)

**The weight goes up when the work is done.** Every set at the top, or the last one a rep short of it, is the next step: the last set is the tired one, and waiting for it had held a bench for a month. Somebody held to one step at a time (a beginner, a flagged joint, "Other", pregnancy, a health tick, a level not known) still does every set. A set of the build-up called Hard with the top of its range done holds the weight; it used to take back the step just earned, every block. Easy at the top of the range in the testing week is a fifth more, and 5 kg at least on a heavy leg lift, so the light weeks are over sooner. The box aims one past last time and two over the bottom at a new weight.

**A row is a range a coach would write.** The lift's own range, 8-12 after a big step until twelve is on every set, or the next ordinary range up (12-15, 15-20). Never one number, never 13-17, never under eight on small work: a step waits until it leaves eight (seven at the least), to twenty reps at most, and then the same weight stays. A body-weight lift opens at a range that holds what was done last time (3-6, 4-8, 6-10). A fast lift's fixed number is never built on.

**The big lifts stay.** No fourth-month variation of the squat, press, row or hinge on these sheets: the same names, sixteen weeks. Small lifts still change at a new block.

**A field sport is run.** Football, rugby, hockey, netball and the like do their hard rounds running (6 to 8 of 60 seconds), unless a knee or ankle, a health tick or pregnancy says otherwise; the day before a match is the easy one; the hard gym day trains the hamstrings with a leg curl and the groin with a `Hip Adduction Machine` or `Copenhagen Plank`, and has no carry.

**A joint on the list.** No incline curl and no front squat for a shoulder, and the kind version rule reaches the drills too. Without a hinge the third day is led by a squat or a leg press, not by step-ups.

**Short days.** Twenty to thirty minutes holds five places: three pairs, arms in them, 45 seconds between the halves (about two minutes before the same muscle again), three minutes' rest down to two and a half on the long ones. Trunk work is never the first thing dropped. Fat loss has its overhead press from 45 minutes.

**The easy cardio a fat-loss week holds on its rest days is part of the plan** (the lead, 2 Jan 2027; it narrows (m), and the owner's "only as optional" of 14 Nov, for fat loss on these sheets). Two sessions, 20 minutes in the first block, then 25, 30 and 35, effort 4, able to talk; beginners too; one where recovery is low; never two days running, and a day of the week left empty. It is drawn as the day's cardio with Start and the one tap, and it is not called optional. It is one flag on the day (`recommendedCardio.in_plan`) and it makes nothing due: skipping one is never a missed workout, never counts against the week, and no reminder mentions it; a logged one shows as done. None of it is new while pregnant.

**Not done, and why.** A sore joint or a health tick opens light (a leg press at 32 kg beside a true 92 for a sore back): that is the safety price, not a fault to fix here. No box squat for a hip and no breathing cue for blood pressure: both are new wording in a medical place. Carries do not climb from the log. A body-weight move that reaches the top of its range says so and the next block's harder rung answers it; nothing swaps the move mid-block.

## (u) At home, with an injury, and what a style is (3 Jan 2027; CSCS, the lead's decisions, after eight people were marked 6.7 against 8.2)

**A big lift is not chased into the twenties.** A lift of more than one joint stops at fifteen. Its next weight is taken for six good reps or more (it was eight), at 6-10 until ten are on every set; for a beginner, a pregnancy, a health tick, a sore joint or anything not read it still waits for seven or eight. Where fifteen does not buy the step, or the kit has nothing heavier, the same weight is done with two seconds' hold in each rep and the reps start again at 8-12 (never for a pregnancy, a health tick or a sore joint). Small lifts are as they were.

**The log moves it sooner.** The top on every set two sessions running, with how it felt said, is two steps inside the session's most. The last set a rep short counts for a beginner and a novice's squat too; only the body (a joint, a tick, a pregnancy, not read) asks for every set. The first session at the plan's own weight that falls short comes down a step at once. Nothing is offered past his heaviest. Calf raises open about a fifth heavier; a home gym's dumbbells go up in ones to 10 kg (an adjustable pair); a pair or two with no bench stays in twos.

**A style is a different week.** Functional: the `perform` days whatever the goal (arms kept for a muscle goal), a bar that leads for 5-8 and dumbbells for 6-10, a jump and a throw, one leg twice, two carries. Hybrid: a bar leads for 6-10, a carry, fewer flyes. Bodybuilding: 8-12 throughout, a fly, arms and side delts where the others have a carry and a throw. A beginner's week changes in its small work only. With no kit a style changes nothing but a beginner's small work: there is one way to do each pattern. `Kettlebell Swings` throw where there is a kettlebell and no ball; a dumbbell twist where there is neither.

**One small lift a day moves on at a new block** (the owner's "accessories change at a new block", kept): to the next name on its own list that is nowhere else in the week, a different place each block. The rest stay. A novice's moves once, at the third block. Trunk drills move the same way.

**The week.** Rows and pulldowns level with presses, and no extra set for a press past the day's pulling. The same loaded leg lift on two days at most; a sore back's third day is led by a goblet squat, not a third leg press. Trunk work or a carry on every day the legs lead, from 45 minutes. A press keeps its third set before a calf raise does. On functional days spare minutes go to the big lifts first. Every row banned with no kit: the back of the shoulders, so no day that rowed is without a pull.

**Cardio for fat loss** goes 20, 30, 35, 40 minutes a block (20, 25, 30, 35 from 60, with a health tick or on low recovery), and a day of the week stays empty. **No build-up** before anything held in the hands under 10 kg; one set under 20.

**An exercise he adds** to a sheet plan is priced off the sheet, and at the plan's own weight where the week already holds it at those reps.

**Not done, and why.** Loads that read the same in weeks 3, 7 and 11 are still about a third of big lifts, because the made-up lifters gain 0.3 to 1.2% a week and a dumbbell step is 12 to 17%: their reps climb. Taking the step at ten reps instead brought it from 36% to 33% and put half as many cards again over 10% too heavy, so it was not kept. A sore joint still opens light, which is the safety price.

## (v) More to choose from at home and for a sore joint (2 Jan 2027; CSCS, docs/plans/exercises-850.md, batch 1)

58 exercises the old generator never sees. The sheets name one only where it is the better choice for that person; nobody in a gym with nothing sore has a different lift. The rest are found by search, added, swapped in and logged.

**Dumbbells and a bench with no bar are the home kit.** The engine's word for that kit is its dumbbell one, so a bench owner was pressed off the floor and rowed bent over. The home lists are used as soon as a bench is ticked.

| Slot | What is new | For whom |
|---|---|---|
| QUAD-2 | `Heels-Elevated Goblet Squat` first at home | the week's second squat was the first one again |
| THRUST | `Dumbbell Glute Bridge` before the bridges | dumbbells and no bench: a weight, where there was none |
| HINGE | `Dumbbell B-Stance Romanian Deadlift` (a second hinge where the one-leg one is out), `Kettlebell Romanian Deadlift`, `Band Romanian Deadlift` | light dumbbells and a sore ankle; one kettlebell; bands only |
| SINGLE-LEG | `Goblet Reverse Lunge`, `Goblet Split Squat` before the low step | one weight |
| ROW | `Chair-Supported Row`, then `Band Row`, before a table or a towel | a beginner or a sore back with no bench; bands and a sore shoulder |
| V-PULL | `Band-Assisted Pull-Up` | a bar and a band, past a beginner, and strong enough (about nine tenths of body weight pulled once, by the engine's estimate) |
| H-PRESS, V-PRESS | `Kettlebell Floor Press` for a sore shoulder with no dumbbells; `Single-Arm Kettlebell Press` | one kettlebell |
| BICEPS | `Kettlebell Curl`; `Towel Curl Hold` last of all (never with a health tick: a hard hold) | one kettlebell; nothing |
| TRICEPS | `Dumbbell Tricep Kickback` last of all | dumbbells and a sore shoulder, where the place was left out |
| ROTATION, LAT-ISO, GLUTE-ISO | `Band Woodchop`, `Band Straight-Arm Pulldown`, `Band Pull-Through`, `Frog Pump` | bands, or nothing |
| TRUNK | `Marching Glute Bridge` for a sore back; `Bicycle Crunch` with no kit; `Suspension Knee Tuck`, `Suspension Kneeling Rollout` with straps | a third choice where there were two |
| CURL | `Single-Leg Hamstring Bridge`, `Long-Lever Hamstring Bridge` | after the sliding curl |
| REAR DELT | `Suspension Face Pull`, `Suspension Y Raise` | straps and no dumbbells |

**Suspension straps are a tick of their own** (no equipment choice at home assumes them) and have their own ladders, a step a block, made harder by where the feet stand: `Suspension Row` then `Suspension Single-Arm Row`; `Suspension Chest Press`; `Suspension Assisted Squat`, `Suspension Assisted Reverse Lunge`, `Suspension Assisted Single-Leg Squat`, `Suspension Split Squat`; `Suspension Hamstring Curl`; `Suspension Triceps Extension`; and `Suspension Biceps Curl`. Only where nothing with a weight does the job.

**Warm-up drills for a sore joint** come from the catalogue's own marks, and there are more of them: three for the ankle, and small ones for the shoulder, hip and knee. None for the neck: his ruling of 29 Aug 2026 stands.
