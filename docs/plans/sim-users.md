# Simulated users, layer 1 (4 Dec 2026)

His request: *"Can we not simulate thousands of tests on different scenarios?"* — so that he stops being the one who
finds the bugs. His "Go" covered layer 1: thousands of simulated people living on the plan logic, offline (no
database, no model). Builder S1; findings go to the lead first, ranked by how many people each hits. Nothing in the
app was changed on this branch.

## What it does

`npm run sim:users` (`scripts/sim-users.ts`, about 4 minutes for 3,000 people on 4 cores).

1. **People** (`scripts/sim-users/people.ts`). Person *i* is the same person on every run: a seeded draw over goal,
   experience (beginner to advanced, and "says advanced" who is really a novice), sex, age 16-75, body weight 50-140,
   kit (full gym, home dumbbells with or without a stated limit, bodyweight only, three kit lists), 2-6 days,
   20-90 minute sessions, style, one or two injuries, a health condition, pregnancy with or without a due date (12 to
   34 weeks), a sport, cardio days. Each also has one habit (a persona): follows the card, always adds a set, skips
   the accessories, always taps "Too easy", misses a whole week (week 6), misses one session in four, swaps a machine
   lift in week 2 through the app's own swap, never takes an added-weight offer on a bodyweight lift, or goes well
   past the top of the range when he can. Each trains 8 to 16 weeks (by person number).
2. **Training, through the app's own functions** (`scripts/sim-users/sim.ts`). The plan is `generateMesocycle`,
   seeded. Each training day: the app's clock is set to that day (the dev clock), the break status is read from the
   log (`getLastWorkingSessionDate`, `layoffStatus`), today's card is `todaysCardWeights` + `liveRowExercise` (what
   TodayPanel reads), each set is followed by `setNudgeFor`, the effort answer is stored on the set as SetGrid stores
   it (`EFFORT_RPE`, the testing week's `PROBE_RPE`), the testing week rewrites the plan through
   `planCalibrationAnchors`, and a swap goes through `getReplacementCandidates` + `swapExerciseInMesocycle`. The
   database is an in-memory stand-in (`fake-db.ts`) installed through the app's own test seam, and it filters as it
   is asked. The simulator chooses only inputs: what he answered in setup, how strong he truly is, how many reps he
   got and how it felt. It never assembles a number the app computes.
3. **The lifter** (`scripts/sim-users/truth.ts`). A hidden true strength per lift, written independently of the
   app's pricing so a wrong price can be seen (see "The strength model" below). Reps at a weight follow from it
   (Epley, inverted), half a rep of fatigue a set, plus or minus one rep of noise. He gets stronger each week he
   trains (beginner 2%, novice 1.2%, intermediate 0.6%, advanced 0.3%) and a little weaker in a week he misses.
4. **Coaching rules** (`scripts/sim-users/invariants.ts`), each asked of every person. The report counts how many
   people each one hits, with up to 20 examples (the people with most breaches first) and the lifts that recur.
   Reproduce one person: `npm run sim:users -- --only <number>` prints every session.

`npm run test:sim-users` (seconds, in the sweep) is the simulator's own gate: every rule fires on a planted fault and
stays quiet without it, the database filters as asked, and a slice of 48 people trains end to end without a crash,
with one person run twice giving the same record. It does not fail on what the simulation finds.

## The rules and their basis (CSCS)

| id | rule | basis |
|----|------|-------|
| P1 | a loaded lift he beats (top of the range on every set) 3 sessions running at one weight moves up | Double progression: the top of the range on every set is the signal to add load. Three sessions is generous (the app's own rule moves after one). Not counted at a ceiling or a pregnancy hold. |
| P2 | a bodyweight lift he beats 3 sessions running is answered from his log | The same overload principle with the body as the load: more reps, a slower tempo, a harder variation or added load. Bands are left out (resistance that can be raised). |
| P3 | no jump over 15% session to session, intensity measured as weight carried to the bottom of the range (Epley), from the heavier of what he was shown and what he lifted, unless the card says it is a find-your-weight day or the testing week's rewrite | A load step over about 10% between sessions is rarely justified for a working weight; 15% leaves room for rounding. Normalising by reps lets a block change from 10-12 to 6-8 rise without counting. |
| P4 | a deload is lighter than the loading session before it, lift by lift | A deload is a planned drop in load (the app's own rule, 70%). Equal is allowed at a light dumbbell or kettlebell (no step 30% down) or the implement floor; heavier never. |
| P5 | the first session back after a break is no heavier than his last | Detraining: his 8 Oct ruling, ease or hold. |
| L1 | his first prescription can be lifted for 75% of the bottom of the range by a typical person with his answers | A first weight must be safe for the person the app thinks he is. Judged against the population model without his own spread (what the app can know), and not for "says advanced" (L1t covers him). |
| L1t | after the testing week, the first card of each tested lift fits HIM (75% of the bottom of the range) | The testing week exists to find the person behind the answers: after it, the weight must be his. Overstaters included. |
| L1f | (information) a first weight at the implement's floor that is still too heavy | Nothing lighter exists on that implement; a coach would pick a different lift. |
| L2 | a bodyweight lift on his plan is one he can do at least half the bottom of the range of | A prescription he cannot start is not a prescription: a regression is needed. |
| L3 | a dumbbell pair costs no more than 0.95 of its bar twin, isolation lifts | The lead's ruling of 4 Dec 2026 (a pair takes 0.8 of the bar). The twin is the free bar (or EZ bar) of the same group and angle; a Smith machine only where no free bar exists (shrugs). |
| L3c | the same for compounds | Reported, not ruled: B3 left compounds unchanged on purpose. |
| L4 | no weight on the card or in a nudged set crosses the implement ceiling or a limit he stated | Safety ceilings and his own stated kit. |
| W1 | a warm-up drill shares a movement pattern with the day's lifts | Movement prep is specific (his Upper Pull day with Ankle Alphabet). A whole-body pulse raiser and a flagged joint's rehab drill are exempt. |
| W2 | every loading week squats, hinges, pushes and pulls, where his kit and injuries allow | Pattern coverage, the app's pattern floor. |
| W3 | a session never runs more than a minute past the time he set aside | His time cap. |
| W4 | no exercise his injuries, pregnancy or late pregnancy exclude, swaps included | The hard stops. |
| W5 | a main lift rests 90 s or more in a heavy block (60 in a light one), a second-tier compound over 30 s | His 18 Sep rest ruling and the house floors. |
| W6 | the same exercises all block, and each day's main lift for the whole plan | His 16 Nov ruling. Read on the plan as generated, so a swap he made is not counted. |
| P6 | a drop set never becomes the weight on the next card | His 19 Sep ruling: a drop is the easier half of one effort. Not counted when his own workout came between (P7) or the card says why it came down. |
| P7 | a lighter workout of his own does not pull the plan's next weight down | His own workout is his choice of a lighter day; the plan's evidence for a lift is the plan's sessions (CSCS: a deliberately light session says nothing about his working weight). Not counted after a hard or short plan session. |
| P8 | a block offer he took is a weight he can lift | The offer carries last block's best set into the new reps; it must still be liftable. Model-dependent. |
| P9 | a set added after Finish keeps his "Too easy" answer | His 8 Nov "Add to it" adds to the finished day; it must not erase what he said about the lift. |
| B1 | added weight on a bodyweight lift is never offered to a beginner or while pregnant | B3's gates (CSCS: a beginner owns the movement first; pregnancy holds load). |
| B2 | a bodyweight lift is never chased past 20 reps | The rep ceiling, 18 Nov 2026. |
| B3 | a belt he took moves up when he beats the top 3 sessions running at it | Double progression on the belt (getAddedLoadProgression). The offer only opens in strength and power blocks on six lifts, so few simulated people reach it. |
| B4 | after a bodyweight session he struggled with (two sets under the range, or "Too hard"), the next card does not step up | B3's hold rule. |
| T1 | a timed hold he beats by 10 s or more 3 sessions running, over two weeks or more, moves on | Overload for a hold is time or a harder variation; the plan moves holds by the week. |
| D1 | the card's weight, its label and its set boxes agree in one unit (a pair per hand, a bar in total) | What he loads must be what he logs. |
| D2 | a timed hold is prescribed and logged in seconds, a rep lift in reps | The set row's unit follows the prescription type. |

## The strength model (and why its counts carry a caveat)

One-rep max of the lift on its natural implement, as a multiple of a reference 80 kg intermediate man: squat 1.5,
deadlift 1.9, bench 1.15, overhead press 0.7, row 1.0, pulldown 0.9, shrug 1.7, and the rest by category. Scaled by
body weight to the 0.67 power, experience (beginner 0.55, novice 0.75, intermediate 1.0, advanced 1.25), sex (women
0.55 upper body, 0.7 lower; 0.7 for bodyweight upper-body work), age (minus 0.8% a year past 40, 0.9 under 18),
pregnancy 0.9, a per-person spread and a per-lift spread of about 15%. A dumbbell pair is 0.42 of the bar a hand
(0.5 for a dumbbell-native lift, 0.55 for a one-arm row); a landmine load is twice what the hands feel. Bodyweight
lifts: maximum reps at bodyweight from a reference table, scaled on the reps over bodyweight (anyone can stand up
from a chair; a strict pull-up has a threshold).

These are coaching rules of thumb, not measurements. The rules marked "[leans on the strength model]" in the report
(L1, L1t, L1f, L2) carry its error and are leads; the rest read only the app's own numbers and the person's logged
reps, and are facts about the app.

## Proven

- Run on `main` (2e7ca8f), 600 people, against Builder B3's branch (`claude/builder-b3-bodyweight`, which fixes the
  three faults found by hand that morning), same 600 people:
  - bodyweight lifts never answered from his log (P2): 67% of people on main, **0%** on B3;
  - a warm-up drill that does not suit the day (W1): 63% on main, **2%** on B3 (ankle drill on a day with no leg
    work: 8 people on main, 0 on B3);
  - a dumbbell pair priced at the bar, isolation lifts (L3): 24% on main, **1%** on B3; the advanced 85 kg man's
    dumbbell shrug at 15-18, RPE 6-7: 38 kg a hand on main, 30 on B3.
  Chin-ups alone are rare in P2 (1 person on main): few simulated people can beat the top of a chin-up range, which
  matches the population. Ashley's case is the bodyweight class, and the class is seen.
- Every rule fires on a planted fault and stays quiet without it (`test:sim-users`); mutation round in BACKLOG.

## Round 2 (the lead's, 4 Dec 2026)

- **Habits**, drawn from their own seed so every person's answers and persona stayed as they were (each about 18%):
  drop sets (a marked drop after the day's first loaded lift), one more set after Finish (hours later), moving a
  session a day later (the app's `sessionForDate` decides what each date holds), a workout of his own on a free day
  (two lifts from his plan at about 80% of his last), and saying yes to the new block's offer
  (`checkForBeatTargetOffer`, then `patchBlockFromLiftedKg`, the function the confirm runs after its claim). The
  database now answers an insert with its row, as the pending-action rail needs.
- **First working weight ÷ his true ten-rep weight**, by price category and level (median, 90th percentile, heaviest and
  lightest with the person's number), in every report. Model-dependent.
- **A delta line** against the last committed report (`git show HEAD:reports/...`), in the report and on the console.
  A different population size says so and compares rates only.
- `test:sim-users` is registered in package.json, so it is in every sweep (the sweep runs every `test:` script).

## Round 3 (4 Dec 2026, after B3 reached main)

- The simulated person takes the app's added-weight offer on a bodyweight lift (one tap) unless his persona never wears
  the belt; the effort question is asked on bodyweight rep lifts too (B3); timed holds are logged in seconds.
- Rules B1-B4 and T1. The baseline on main at aea8b56f is `reports/sim-users-2026-12-04.txt`.

## Not built (named, not omitted)

- **The coach**: no chat, no tools (layer 2). **Meals**: none of the nutrition path.
- **"I did it, not in the app"**, rest-day and missed-day marks: a missed day is simply skipped.
- A timed hold's own progression from the log: the app moves holds by the plan's week only, so T1 asks only that the
  week moves it.
