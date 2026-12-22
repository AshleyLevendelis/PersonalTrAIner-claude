# Weights that rise when he earned it (22 Dec 2026)

Load prescription, so the rule is written before the build. Findings: the audit of 22 Dec 2026 (weights, small loads, the
reps box). The decisions are the lead's (CSCS); the numbers marked "mine" are the builder's (CSCS), chosen on the
measurement at the foot.

## What was wrong
1. The box offered LAST TIME's reps when the weight had not changed, under today's range. A tick saved them, the next set
   was cut for being short, and a lift whose job was "one more rep" never got one.
2. "17 on every set, then up" named a number that moved two reps away every week, because the printed range climbs and the
   card worked the number out again from it. The deload and a missed week wiped it.
3. For a beginner or a sore joint, "Too easy" on a light lift gave less than "About right".
4. One heavy single, or a set he fell short on, became next week's weight for every set.
5. A main lift handed to its close variation started from nothing.
6. The same lift on two days swapped weights between the days. At his heaviest dumbbell the reps fell each block. A few easy
   sets of his own took back a step he had earned.

## The rule
- **The box** (`set-row.ts blankWorkingRepsFor`, one function for the box, the tick, the Log set button and the watch): the
  first set offers the top of today's range; later sets copy the last set, never under the bottom of the range. Last time
  stays a hint. So an untyped tick is never under the range and never cuts a weight.
- **The range the card holds a lift to** is the block's opening one, small step or not. The printed weeks climb two reps a
  week; asked for on the card they made a set he had done as told read "short", and held a weight he had earned.
- **The base weight** is the heaviest he did, in the PRESCRIBED sets, for at least the bottom of the range. Extra sets,
  heavy singles and short sets are history.
- **A small load** is one where the implement's smallest step is over 8% of the weight, 12% for a main lift: one line for
  the card and the printed plan (`smallLoadStepShare`). It goes by reps first (`reps-first.ts`):
  - THE NUMBER is worked out once, from the range the lift opened this weight at (the block's first loading week), and kept
    while the weight is the same: two reps past that top, or more where the step is bigger, so that after the step he can
    still do within two reps of the bottom at the same effort; never past 20. A later block may bring it down, never up.
  - Reach it on every prescribed set, not Too hard, and the next session is one real step heavier, reps back at the bottom.
    Once earned it is kept until given: through the deload, a new block, and a missed week (up to 14 days since the lift;
    longer, the first session back repeats the weight and the step comes after it).
  - The row's range is that opening range's bottom to today's aim (two more than last time, up to the number). The printed
    climb is not used against him: a set in the opening range is not "short".
- **Too easy** is never less than any other answer. Barred lifters: one step where the step is ordinary, the reps-first rule
  where it is not. From 28 weeks pregnant the weights hold, unchanged.
- **A step down**: three or more reps short of the range, or half of it or fewer, is always one real step, in the session and,
  where half his sets at that weight or more were that far short (`outOfReach`), at the next one: stopped early or not, on a
  belt too, and over a deload. One last set that gave out is a hard day. A NEAR miss is checked for size as a step up is: on a small
  load it is taken only when the reps he got fit the lighter weight better than this one, and it takes two sessions running.
  Two "Too hard" with the reps done still come down on an ordinary load (his 11 Nov ruling),
  and the line no longer says he lost reps. The between-sets nudge makes the same check, up and down. A testing-week set never counts as one of the two.
- **A close variation he has never logged** (`MAIN_LIFT_VARIATIONS`) is priced from its sister's last loading session:
  estimated max times a cautious share (front squat 0.80 of back squat, back squat 1.10 of front squat, every deadlift 0.90
  of another, a trap bar 1.00 of a deadlift), in today's reps with 2 left, rounded down, still a find-your-weight session.
  A barred lifter never above the printed number.
- **Two ranges for one lift**: the last session at today's range; if there is none, the other day's set said in today's reps
  through the estimated max, inside one session's cap. An easing after time away does the same, and never goes above what
  he last lifted.
- **After Too hard, or a session short of its range or its sets**, the row asks for his lowest set, inside the range, never
  more. The number stays the goal; the box does not ask for it, and the set nudge does not move the weight up that day.
- **At the heaviest his kit has** the reps carry on by one from the lowest set he got, from the block's opening range, up to
  20 (the same reps after Too hard or a short session); a new block does not lower them.
- **A weight he tried and could not do is not on the next card**: it spends the step the lighter weight had earned, and
  neither the plan's next number nor the first session after a deload gives it back until it is earned again.
- **A number named at a weight never rises there**: not after a try at the next weight, not on the lift's other day.
- **Belts and bodyweight lifts** are held to the block's opening range too, and the belt's own gate reads that range.
- **From 28 weeks pregnant** her row only ever comes down, like her weights: a new block that opens higher does not take it
  up, a lift that sat out a block comes back at the range she had, and no line promises a weight that will move. The card and
  the judging of her session read that one row.
- **Short of the row he was shown is never a raise**, even answered "Too easy".
- **Less than a whole session of his own** (fewer sets than the plan asks) is read past. A whole one counts when it is heavier for reps in the range, when he
  failed at the plan's weight, or when it is a whole session at least as good as the last.

## Who is barred
Unchanged (`catchUpBarred`): beginner, a novice's spinal lift, a flagged joint, "Other", pregnancy, a health condition, or
anything not known. One step a session at most. The 28-week hold, the ceilings and the injury rules are untouched.

## What is measured
`npm run measure:weights-rise` (about a minute): ten people, eight behaviours, 15 weeks, through the real card, box, nudge,
testing week and forecast. "Ticks" is the tester who only presses the tick; "honest" logs what he can do; "weak" is weaker
than his plan thinks. Main on the left; on the right, after the review's fixes (22 Dec 2026).

| | ticks | honest | beats | weak | stalls | strong | easy | misses |
|---|---|---|---|---|---|---|---|---|
| "N, then up" kept in the block | 0/6, 163/163 | 8/55, 32/32 | 5/16, 56/56 | 6/47, 27/27 | 2/38, 11/11 | 6/68, 22/22 | 0/62, 18/18 | 8/38, 25/25 |
| kept over a deload or missed week | 1/1, 20/20 | 8/16, 12/12 | 3/5, 6/6 | 2/11, 12/12 | 3/11, 7/7 | 6/15, 19/19 | 7/17, 5/5 | 7/11, 8/8 |
| the number moved away | 69%, 0% | 84%, 0% | 66%, 0% | 77%, 0% | 83%, 0% | 72%, 0% | 75%, 0% | 85%, 0% |
| accessories that never rose | 79%, 28% | 20%, 12% | 17%, 15% | 28%, 22% | 29%, 25% | 19%, 5% | 16%, 2% | 25%, 12% |
| sessions short of the range | 21%, 5% | 27%, 11% | 25%, 7% | 38%, 22% | 34%, 18% | 17%, 7% | 19%, 14% | 24%, 11% |

- Moves above one session's cap: 11, now 0. The box under today's range: 358 of 1,754 tapped sessions, now 0. A weight cut
  after a plain tick: 264, now 0. A close variation's first card: median 0.63 of what he can lift, now 0.80.
- Rate a month, main then here. Ticks: main lower-body lifts 8.3% then 7.9%, other compounds 0.7% then 6.1%, isolation
  -1.0% then 3.7%. Honest: 12.7 then 10.8, 8.6 then 7.9, 9.7 then 7.1. Strong, other compounds: 11.2 then 14.0.
- The cost, named: someone who BEATS his reps on small loads climbs slower (more than 15% too light: 22% then 25% of
  sessions), because the reps are now finished before the step. The kilos he keeps are ones he can lift: his sessions short
  of the range fell from 25% to 7%.
- The review's own run (twelve people, eight behaviours, 17,176 pairs of sessions; before its fixes, then after): Too hard with
  every rep done and the next box asking for more, 825 of 1,928 then 6 of 1,935; at the kit's heaviest a row asking two or more
  over his lowest set, 190 of 574 then 0 of 584; from 28 weeks a line promising a step, 66 then 0; a rise after a set
  short of the row outside the testing week, 5 then 0; weeks ahead brought down after a session the card counts as done, 41 of
  84 sampled then 2 of 1,064, both the same lift on the week's other day.
- The re-check's run (the same twelve people, seven behaviours, 13,404 pairs): the next card back at a weight he had just
  fallen far short with, 114 then 1; two sessions running, 22 then 0.
- `measure:load-progression` had its ticker press a tick that logged the wrong reps; it now logs what the box holds. Its
  accessories more than 10% too light: 44% then 39% of loading sessions.

## Not covered
- The weeks ahead still print climbing reps (their weights are read as the card reads them).
- A lift the plan rotates out for five to ten weeks still comes back eased to 90% or 80% (the recorded rule for a gap).
- An unbarred "Too easy" on a small load still searches one step up at a time.
- At the kit's ceiling the row asks one more than his LOWEST set, so after 8, 7, 7, 6 it reads 7, under last time's 8 (the rule above).
