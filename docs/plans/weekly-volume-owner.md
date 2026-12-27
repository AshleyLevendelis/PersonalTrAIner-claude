# Wave 2: somebody in charge of weekly volume (design only, nothing built)

Tree read: p9, claude/plans-to-nine at bffa4ef3. Scripts and data in this folder. All people invented.

## 0. How a set is counted
One counter for everything: the FIRST muscle an exercise names counts 1, every other muscle it names counts 0.5 (catalogue
order, `muscleGroupsOf`, exercise-db.ts:7706). This is the coaching rulebook's T2 method. Warm-up drills, cardio rows and
conditioning rounds count nothing. "Big muscles": chest, back, quads, hamstrings, glutes, shoulders. Arms, calves and trunk
are measured, never enforced (arms are fed at half by presses and pulls; trunk already has its twice-a-week rule).
The app's present counter (`weeklySetsByMuscle`, edit-tradeoff.ts:84) gives a full set to every muscle named, so it cannot
be held against a target; it stays for the "a third of your chest work" sentence until the ledger replaces it.

## 1. Measured
640 seeded people (index 5003 + 37k; the kit/level cycle is 36, so no shared factor), real generator, weeks 1, 3, 7, 11, 15, 16.
2-6 lifting days, all kits, levels, lengths, injuries; not covered: running goals, runners' plans, starting-out walkers.

Week 3, people out of 640 (weeks 1, 7, 11, 15 are within about 2 points; week 16 is a deload, about 30% lower by design):

| Muscle | median | below 4 | below 6 | above 20 |
|---|---|---|---|---|
| chest | 7 | 20 | 27% | 14 |
| back | 11 | 9 | 10% | 54 |
| quads | 11 | 35 | 10% | 76 |
| hamstrings | 6 | 141 | 41% | 18 |
| glutes | 10.5 | 25 | 15% | 76 |
| shoulders | 9.5 | 67 | 22% | 66 |
| biceps | 5.5 | 153 | 52% | 2 |
| triceps | 6 | 163 | 45% | 19 |
| calves | 0 | 530 | 89% | 0 |
| trunk | 11 | 18 | 11% | 112 |

- Under their own floor (4; 8 for the muscle goal with 60+ min, 4+ days, not low recovery): 211 of 640 (33%). In 23 of them the
  only gap is shoulders beside a shoulder injury.
- Above 20 for a big muscle: 157 (25%). Above the ceiling proposed below: 307 (48%). Both ends in one week: 60.
- Counting only direct sets, 100 people are still over 20. Worst: chest 42, back 44.5, shoulders 47.5 a week.
- 191 have a day with over 10 sets for one muscle.
- Muscle goal, 60+ min, 4+ days, not low recovery (39 people): 16 (41%) under 8 somewhere, 38 (97%) over the ceiling somewhere.
  Not a shortage of work: work in the wrong place.

Who is low: two lifting days 72% (3 days 33%, 4 21%, 5 20%, 6 17%); 20-30 min 56%, 30-45 39%, 60-90 24%, 90+ 30%; low recovery
46%; beginner 42%; knees+shoulders 63%, one of knees, shoulders or wrists 45-48%, no injury 21%. Two-day weeks: with a
Conditioning & Core day 28 of 30 are low; two full-body days 19 of 40; every other pair 42 of 53.
Who is high: 60+ min 70-77%, five or six days 63-80%, novice 56%, beginner 54%, functional style 60%.
Spare time: 79% of the low people have 10+ minutes a week inside the TOP of their own range (median 30), 49% have it to the
midpoint. The high ones have more still (median 95 to the top).

Examples (invented): #500 novice, bands, sore shoulder: quads 39.5, chest 6. #270 intermediate bodybuilder, 90+ min, 4 days: chest 31,
shoulders 44.5, hamstrings 13. #603 beginner, 3 x 20-30: chest 4, back, quads, hamstrings and glutes 2. #493 beginner on low recovery, two
days, one of them conditioning: quads 2, hamstrings 1.

## 2. Why (src/lib/exercise-plan.ts)
Nothing on the road adds up a muscle's week. Sets are decided by day, slot and movement pattern, in this order:

Template week, `generateExercisePlan` 7437
1. `getSplitForDays` 2468: a combat or conditioning two-day week is one lifting day and one Conditioning & Core day; a bodybuilding
   two-day week is chest/triceps and back/biceps.
2. `getExerciseCountForDuration` 2566, `capCountsForLength` 2624: exercises by length and level (90+ has no cap).
3. `selectExercisesForTrack` 3260, `stageTimeCap` 2246 (called 7631).
4. `balanceWeeklyStructure` 5211 (called 7737): patterns, thigh 2.5x, trunk twice, last push, thin day. Patterns, not muscles.
5. `enforceDayDurationBudget` 6596 (called 7741); `trimLowRecoveryWeek` 7350 (called 7758).

Each block, `generateMesocycle` 9667
6. `sizeBlockToRestBudget` 8818 (called 10224): cuts sets, then exercises, for that block's rests.
7. `computeDurationTopUp` 8476 (called 10290): fills the clock with accessory sets up to 4 and isolation up to 3 each. No muscle total.

Each week
8. Role clamp and multipliers 10434-10482; `enforceSetHierarchy` 4592.
9. An even week 11665-11674; `enforceWeeklyPatternBalance` 6063 (called 11675): push:pull, then chest:back at 1.25.
10. Chest four and back four 11689-11717 (pattern counts; the only floors there are). `balanceThigh` 11723.
11. `capBeginnerSets` 9274 (called 11776); the light day takes sets 11800-11845.
12. 20-30 trim 8743; a pull added on press days 11955; last clock check 12006; spare press dropped 12022-12040.
13. Same exercises all block 12180-12231.

Where it goes wrong, 128 traced people:
- LOW: of 70 gaps, 41 the template never held a direct move for that muscle (hamstrings 18, shoulders 18, glutes 5); 26 the template held
  one and was already short; only 3 were cut later. The floor is lost at selection, not in the trims.
- HIGH: of 122, 78 were already over in the template (a day named after a muscle, filled with it); 44 were pushed over by steps 7-11.
In the prototype, moving sets alone takes "under the floor" from 33% only to 24%. The template step is needed too.

## 3. Design

### 3.1 The numbers (CSCS; rulebook T2, fractional sets)
- FLOOR: 4 a week. 8 where the goal is muscle, 60+ min, 4+ lifting days and not low recovery. AIM (used to choose who gets a spare
  set, never a failure): 6, and 10 for that muscle group.
- CEILING: 20 intermediate and advanced, 16 novice, 14 beginner; three quarters of that on low recovery (15 / 12 / 10). The rulebook has
  beginners at 6-10, so 14 is the loose side. A level not known is read as novice. The two lower rows are what
  moves 157 people to 307, so they are the choice to confirm.
- TWO DAYS: a floor muscle is spread over two days where the week allows; a preference for where a new row goes, not a promise.
  76% of two-day and 65% of four-day plans keep some big muscle on one day (28% of three-day); the split decides that, not the set count.

### 3.2 One owner
New file `src/lib/weekly-volume.ts`, pure:
- `muscleShare(entry)`, `weekLedger(days)`: the one counter (the scorer, the gates, the coach's fact and edit-tradeoff read it);
- `volumeBand(profile, liftingDays, pool)`: floor, aim, ceiling per muscle; floor 0 where his pool holds no move for it.
And in exercise-plan.ts, because it needs the roles and the clock:

A. **Template step** (`balanceWeeklyStructure`, after the thigh step, before trunk work at about 5865): each big muscle whose pool holds a
   direct move and whose week holds none, or whose share cannot reach the floor, gets one: first in place of a second exercise for
   a muscle over its aim, else added on the emptiest day that does not train it yet, inside the exercise cap, clock and set cap. The
   name joins `protectedNames`, so later trims keep it. Its weights, reps, rest and warm-up then come from the ordinary road.
B. **`settleBlockVolume(weeks of the block, profile, band)`**, run ONCE A BLOCK, last, straight after "same exercises all block" (12231), on
   the three loading weeks together. A move is taken only if it holds in all three, so sets stay flat and week 3's longer reps are paid
   for. Nothing after it may add a set. (The 20-30 trim in the pair clean-up, 12242, only cuts; it must run before.)
   - Over the ceiling: a set off the muscle's largest accessory, heaviest day first, to the role's floor of 2; then a whole accessory where the
     day keeps another direct exercise for that muscle, four exercises and ten sets.
   - Under the floor: a set on the row that trains it most directly; else moved from a muscle over its aim on the same day.
   - The deload never holds more sets of a row than the loading weeks do, and loses a row they lost.
   - After it: filler re-sized (`yieldFillerTo`, then `applyDurationFiller`), `reconcilePerSetLoads`.
C. The four-chest and four-back passes (11689-11717) come OUT; B does their job. The push:pull, thigh, light-day and cap passes stay, and B
   may not leave any of them worse. `computeDurationTopUp` additionally stops buying sets for a muscle at its ceiling (44 of 122 start there).

Hard limits on every move: day inside the top of the range they chose; beginner 18 and bad-back 22 (14 and 17 on low recovery);
push:pull, thigh 2.5x no worse; the main lift never cut, never under an accessory, never a row with a build-up test; no last
carrier of a pattern, rehab drill or required name removed; rests never touched; injuries, bans, kit and pregnancy through the pool;
low recovery only MOVES sets, its week never grows; a muscle inside its band is never cut under 8 (10) to pay for another's cut.
That last one was found by the first prototype, which took one person's chest from 8 to 4.

### 3.3 What the prototype did (proto.ts, over the shipped weeks; a stand-in, not app code)
2,560 block weeks, 62% changed:

| | now | after |
|---|---|---|
| under own floor | 32.7% | 14.0% |
| under 4 | 30.5% | 13.3% |
| over own ceiling | 46.1% | 13.7% (4.4% by more than 2, week 3) |
| sets a week, mean | 59.0 | 54.2 |
| required minutes a week, mean | 177 | 168 |
| days over the time / over the cap | 4 / 0 | 3 / 0 |
| push:pull worse / low-recovery week grew | | 0 / 0 |

No injury, not low recovery, 3+ days: under the floor 11% -> 3%. Hamstrings short, block weeks: 572 -> 92; quads 158 -> 45. (It adds rows at
invented reps and rests, so the time cost of a real added lift is approximate; re-measure when built.)

### 3.4 What it takes away
- Mean 5 sets a week; 90+ minute plans 81 -> 68 sets and 62 -> 56 required minutes a day; six-day plans 97 -> 82; the muscle group 110 -> 89.
- Days whose required work is under their own minimum before optional work: 990 -> 1,150 of 2,397. The gap goes to optional mobility or cardio.
- 13% of people lose over 15% on a muscle that was inside its band (never under 8). Biggest losers: quads, back, glutes.
- No squat, hinge, press or pull pattern is lost; no rest is cut.

### 3.5 Who still cannot reach the floor, and why (361 of 2,560 block weeks before the guard, same shape after)
- Shoulders, wrists, knees+shoulders injured: no move, or one squeeze or towel row at its ceiling. 24 of 640 people have no direct move at all.
- Two days on low recovery: 23% of low-recovery people stay short, by his three-quarters rule.
- 20-30 minutes: 24% stay short, beginners' 18 sets and two-day splits with a conditioning day.
- They are SAID (a week note through the shortfall road, words his), and the scorer exempts a muscle with no move or no legal set.
The two-day combat and conditioning split is the largest healthy cause. Step 4 makes both days full body, the second ending
in the conditioning block.

### 3.6 Edit roads
| Road | What it does |
|---|---|
| New plan, "update my plan", rebuild by profile | full owner; then again SETS ONLY after his lifts and swaps are put back (keep-his-lifts, `settleWeek` at 344, 506, 565), on days not trained |
| Swap or ban for the block | sets only, that day; a swapped-away lift is never topped up (`swappedAway`, 6083) |
| Remove, move, "just today", add | never re-fills and moves no other day; the card says what it does to the muscle: "back drops to 3 sets this week; the plan aims for 4 or more" |
| Add past the ceiling | allowed, with one line (28 Nov, advise then allow) |
| Shorten, lighter today, readiness, smart-block lighter week, ease-off, pause, deload | exempt: less on purpose |
| Coach "more" or "less" volume | his choice, marked on the rows (`sets_by_person`): the owner leaves them alone in the plan's own weeks. NOT across a rebuild (the lead, 27 Dec 2026): a rebuild carries which lifts are his, never the prescription, so the mark and the count go with the old rows |
| An exercise he added or swapped in, on a rebuild | the owner takes a set from it only where nothing else can bring the muscle under its ceiling; it never comes off. Then each day comes inside its set cap (18 a beginner, 22 a bad back; 14 and 17 on low recovery), and the lighter week inside the loading weeks |
| His own workouts | never counted, never changed |
`settleWeek` does not call the owner by default; roads opt in, so no today-only edit can re-plan his week.

### 3.7 The scorer
Two rules, read from the same ledger in every loading week, one finding a plan each with the muscle, the figure and the week:
`muscle_under_floor` (skipped where `volumeBand` says 0, or no legal set exists) and `muscle_over_ceiling`. They change what the score measures:
scores before are not comparable, and the first run will fall. Print the rate per muscle-week beside the per-plan count.

### 3.8 Gates
`test:weekly-volume` (about 45 checks):
- the ledger on hand-built days (half sets, drills, cardio); the band per level, recovery, unknown level, no move in pool;
- people the measured faults named, seeded: #500 (quads 39.5), #270 (chest 31, shoulders 44.5), #383 (back 44.5), #300 (chest 38.5), #603 (3 x 20-30, at 2s),
  #493 (two days, low recovery), #382 (20-30, combat), #242 (no shoulder move), #64 (home beginner, 4 days, quads 4), #583 (glutes 32.5);
- constructed days: at 18 sets with a muscle at 2; at the last second of 45 minutes; push:pull at exactly 1.5; every row at its ceiling;
  every row at its floor and still over; a ramp row; a swapped-away lift; a week that fits in week 1 and not week 3;
- 200 seeded people before and after: no day over time, cap or band that was not before; sets equal across the three loading weeks; low
  recovery never grows; nobody inside a band falls under 8;
- mutations: owner off, ceiling off, floor off, template step off, only week 1 asked, low-recovery rule off, bystander guard off, shares all 1.
Re-run: nobody-worse, low-recovery-trim, short-session, thin-day, muscle-balance, session-length, older-beginner, rebuild-*, keep-*, bundle, dead code, quality.
`test:nobody-worse` WILL GO RED: on its own people (one seed) the prototype trips a volume figure for 93 of 229. Do not list 93 exceptions and
do not move the baseline. Change the comparison: a fall counts as worse unless the muscle was over the ceiling before and is still at least 8 (10) now.
Whatever it still names is a real loss.

### 3.9 Later: the log moves sets (second step, not in this build)
At a block's end only, per muscle, from the readers that exist (`repsFallingTwiceRunning`, session tally, effort, soreness):
two or more of its lifts climbed, 80% of sessions done, no red flag, not a deficit: +2 sets, on existing rows; both lifts slipped or recovery signs off: -2.
Never outside the band, never on low recovery up, in pregnancy, or under a health caution. Stored as a per-muscle offset the band reads, so a rebuild keeps it.
OFFERED, one tap (his smart-blocks ruling), one offer at a time.

## 4. Conflicts with his rulings
1. "Session length" and "fill the time": long sessions lift about 6 minutes a day less, more goes to optional work. In line with "protect the rest, do less",
   but he will see it on 60+ minute plans.
2. Low recovery at three quarters (11 Dec): kept, so it wins over the floor; 23% stay short.
3. Beginner 18 a session (21 Nov): kept; it wins over the floor.
4. 20-30 at 3-4 exercises (11 Dec): kept; a two- or three-day short week cannot give six muscles four sets.
5. Same exercises all block, main lifts all plan (16 Nov): kept, because the owner works on the whole block. The new template pick changes which accessories a new plan holds.
6. 18 Sep "the session sheds an accessory, never the last of a pattern": kept.
7. "Nobody comes out worse" (the lead's bar): needs 3.8's reading.
8. His "4 to 6 on two days": sets met for most; two days not promised.
9. Edit-tradeoff's "no invented target" note is replaced by a target, from the rulebook he approved.
None needs him to answer before building, except the wording of new sentences and, if wanted, the beginner ceiling.

## 5. Build steps
1. `weekly-volume.ts` + ledger gate; `measure:weekly-volume` committed (this folder's scripts). No behaviour change.
2. Template step A. Re-measure floors. 3. Owner B, top-up ceiling, remove the two old floors. 4. Two-day splits.
5. nobody-worse comparison; scorer rules; quality run and new report. 6. Edit roads and the card line; `sets_by_person`. 7. Shortfall note (words his).
8. Bump `PLAN_ENGINE_VERSION` to 9 (an offer, not a safety fix); why-sheet line; BACKLOG with the basis; full sweep.
Steps 2 and 3 ship together: step 3 alone reaches 24%, step 2 alone adds sets to weeks already at the ceiling.

## 6. Risks
- Catalogue order now decides the count (kettlebell deadlift names glutes first, so it is half a hamstring set). Review the order for about 40 leg and hinge entries first; a
  wrong order moves real sets.
- Fractional counting lets half-sets from squats or presses fill glutes and shoulders. Shoulders can read 9 with no direct work: accepted.
- A per-block decision reads three weeks at once: running and class days must be asked for the shortest week.
- Generation time: the owner costs about 40 ms a block unoptimised (mostly re-cloning days); hold it to 10.
- Not measured: running plans, seven-day crash cases, home screens, real people. The counts say the plan is in a sensible range, not that it works better.

## 7. What the review of 27 Dec 2026 changed
- The top-up gives the day's main lift its sets first: four whatever the ceiling says, five where the accessories can pay (3.2 B takes the excess off them).
- Spare time puts no leg, hip or calf work on a day named for the upper body, nor a hinge beside another hinge day; a small move never stands for a compound pattern; no improvised version while the better one is his.
- A day named for pulling keeps two pulls; work added to fill time is the first to go.
- On rebuilds the owner runs round his own exercises first, then each day is capped and the lighter week held to the loading weeks (3.6).
- `edit-tradeoff.ts` reads the ledger, so 3.2's "one counter" is now true of the card and the coach's question.
- The second review, the same day: spare work stops at 1.4 times the week's middle day and twenty leg and hip sets (`spareWorkFits`); a day's compounds reach three sets before its isolation work (`compoundsFirst`); on low recovery a main lift's four sets are promised once per muscle a week.
- From 28 weeks pregnant `holdLateWeekSets` runs after the owner: no block above the week before it, a light one included. An ease-off's days take the rebuilds' set cap (`capWrittenDays`) and its record gives every set back when it ends.
