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
- **A step down** is checked for size as a step up is: on a small load it is taken only when the reps he got fit the lighter
  weight better than this one. Two "Too hard" with the reps done still come down on an ordinary load (his 11 Nov ruling),
  and the line no longer says he lost reps. A testing-week set never counts as one of the two.
- **A close variation he has never logged** (`MAIN_LIFT_VARIATIONS`) is priced from its sister's last loading session:
  estimated max times a cautious share (front squat 0.80 of back squat, back squat 1.10 of front squat, every deadlift 0.90
  of another, a trap bar 1.00 of a deadlift), in today's reps with 2 left, rounded down, still a find-your-weight session.
  A barred lifter never above the printed number.
- **Two ranges for one lift**: the last session at today's range; if there is none, the other day's set said in today's reps
  through the estimated max, inside one session's cap. An easing after time away does the same, and never goes above what
  he last lifted.
- **At the heaviest his kit has** the reps carry on from where he got to, up to 20; a new block does not lower them.
- **A few easy sets of his own** are read past. His own session counts when it is heavier for reps in the range, when he
  failed at the plan's weight, or when it is a whole session at least as good as the last.

## Who is barred
Unchanged (`catchUpBarred`): beginner, a novice's spinal lift, a flagged joint, "Other", pregnancy, a health condition, or
anything not known. One step a session at most. The 28-week hold, the ceilings and the injury rules are untouched.

## What is measured
`npm run measure:weights-rise`: ten people, eight behaviours, 15 weeks, through the real card, box, nudge, testing week and
forecast. Kept promises, accessories that never rise, kilos and percent a month, moves above one session's cap (none), and
sessions short of the range (must not rise).
