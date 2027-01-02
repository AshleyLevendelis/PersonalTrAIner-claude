# Weights that fit the kit and the person (2 Jan 2027)

**Overtaken the same day in four places** (blueprints.md (s)): reps climb to what the next weight needs, not "three over the printed top"; a big step opens at six or more on any lift; the sheet's ranges no longer change each block; only his log raises a weight.

Built on `claude/blueprints`. The lead's decisions (CSCS); the details marked "mine" are the builder's. For both plan types unless it says "sheet".

## The rules

- **Gym dumbbells go up in ones to 10 kg, then twos.** A home set keeps twos. One function (`src/lib/dumbbell-rack.ts`), set from the person wherever a weight is rounded, stepped or offered, the watch included (it shows the weight the phone sends; its own buttons already moved dumbbells in ones). Kit not known is twos, the coarser and so the safer guess.
- **A pin is 2.5 kg at the bottom** (it was 5), so a cable or machine price can land there.
- **Reps climb to the smaller of 15 and three over the printed top**, never under the printed top. It was 20. The reason for a rep target is a step in weight; past 15 on a small lift it is a different session.
- **The step is earned at that number even when it is a big one.** The first card at the new weight asks for the reps he can really do there with two in reserve: not under 6 on a small lift, 5 on a compound, 8 while pregnant. The card says why in one line.
- **Where even that is not possible the weight holds**, and the card says so. "Too easy" twice running there is a step, whatever the sum says (mine: he knows more than the sum).
- **A weight that was too much today is not offered again today.** Set 1 at 6 kg got 3 of 10, 4 kg was Easy, and the app itself went back to 6. Now: hold, a couple more reps. "Too much" is two or more short of the range, or called Hard and come down from.
- **A testing week's Easy on a small load** raises next week only if he would still reach within two reps of its range.
- **First prices**: nine small lifts moved (curls, calf raise, triceps, cable raises; table in `session-blueprints.ts`, `PRICES`). Landmine rotation stops at a third of body weight: a fast lift is not loaded until it is slow.
- **Two figures for one movement**: one logged lift of the same movement is now enough to price its sister (it asked for two).
- **Sheet: a bigger supporting lift changes its reps each block** (10-12, 8-10, 6-8, 8-10). Honest lifters at their real limit were asked for the same weight at the same reps in weeks 3, 7 and 11. When a block asks for more reps than the last, the weight comes down to suit.
- **"Barbell RDL" is the barbell Romanian deadlift** in the chat and the swap search, with one history. A bare "RDL" is the one on today's card; with both there, he is asked.

## Before and after

`sim:lived`, 62 people, 3 seeds. "Honest" answers what the card asks; "ticking" only ever presses the tick. Heavy and light are against the simulator's hidden strength.

| | cards | over 10% heavy | over 25% | over 10% light | over 25% light | mean | sessions short | same kg and reps, wk 3/7/11 |
|---|---|---|---|---|---|---|---|---|
| sheet, honest | 24,234 to 24,114 | 1,650 to 663 | 338 to 31 | 3,782 to 4,422 | 1,890 to 2,300 | -1.1 to -3.4% | 2,725 to 1,470 | 89 to 28 |
| sheet, ticking | | 3,086 to 2,006 | 431 to 20 | 10,563 to 12,658 | 5,932 to 7,539 | -10.1 to -15.5% | 3,846 to 2,723 | 26 to 16 |
| today's, honest | 20,740 | 1,550 to 880 | 371 to 246 | 5,770 to 5,952 | 2,857 to 3,029 | -5.3 to -6.4% | 1,249 to 782 | 25 to 37 |
| today's, ticking | | 1,484 to 1,115 | 313 to 226 | 14,450 to 15,137 | 9,637 to 10,465 | -22.4 to -25.3% | 1,152 to 938 | 20 to 57 |

Cards asking over 15 reps: sheet 2,052 to 31 (honest), 4,235 to 0; today's 5,621 to 2,940 and 7,009 to 3,153 (ranges the old generator prints). **Lighter is the cost**, and some of it is the measure: a row that asks for 15 and not 20 reads as lighter for the same weight.

Generation with the switch off, 400 seeded people: 176 plans changed, 5,497 of 90,560 weights moved (2,049 up, 3,448 down; 2.1% down on average where they moved, 0.13% over all); 748 days drew another lift. **Load figures from before 2 Jan 2027 are not comparable for small dumbbell and cable lifts.**

## Left

- **Somebody who only ticks is still too light**, and a little more so. Proposal, not built: when a lift has had every set at the top for two sessions and no answer, put the "Too easy / About right / Too hard" question in front of the next one, and until it is answered read the second such session as 3 in reserve, not 2. Never for a beginner, a sore joint, pregnancy or a level not known.
- An extra set, or a slower or paused rep, where no step is possible: not built. The sets count is read in many places, and the app holds "nothing slows a lift the plan does not".
- At the kit's heaviest, reps still climb to 20 (22 Dec ruling).
- Today's generator still prints 13 to 20 on small lifts.
- Home kits stuck at very small dumbbells (two kilo steps at 4 to 6 kg) hold for weeks.
- The prices came from the builder's knowledge of published standards and the notes already in the code; the site could not be reached from here to check them.
- Simulator figures that look wrong, left alone: dumbbell and hammer curls low (women most), dumbbell front squat under the goblet squat, one-arm landmine row counted twice, carries.
