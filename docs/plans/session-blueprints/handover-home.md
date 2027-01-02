# Handover: the sheets at home, with an injury, and a style that means something (3 Jan 2027)

Branch `claude/blueprints`, pushed. What changed and why is `blueprints.md` (u); the decisions and who made them are the top BACKLOG entry. Nothing is merged or deployed. Needs the `chat-gemini` deploy for the coach's words (why-sheet lines). The plan version stays 12: it has not been live.

## Measured (`npm run sim:lived -- --source blueprint`, honest lifter, weeks 3, 7 and 11)

32 people made for this (kit at home, minimal kit and injuries oversampled, 8 healthy gym controls), and 22 more not looked at until the work was done. Before, then after.

| | light kit | injured | healthy, gym | the unseen 22, all |
|---|---|---|---|---|
| a big lift asked for more than 15 reps | 8.1% > 0 | 5.2% > 0 | 0.7% > 0 | 3.4% > 0 |
| a big lift with every set at the top | 13.8 > 9.9 | 14.1 > 11.1 | 7.2 > 4.3 | 9.6 > 7.1 |
| a big lift short of its range | 0.7 > 0 | 0 > 0 | 0.7 > 0 | 0.7 > 0.2 |
| the same kilos in weeks 3, 7 and 11 | 35 > 36 | 32 > 29 | 41 > 48 | 29 > 30 |
| a day led by the legs with no trunk work or carry | 30 > 5 | 16 > 8 | 32 > 0 | 30 > 7 |
| lifts that change in a day at a new block | 0.6 > 0.1 | 1.2 > 0.3 | 2.0 > 0.4 | 1.3 > 0.3 |
| weeks with more presses than pulls | 4 of 16 > 2 | 0 > 0 of 10 | 1 > 1 of 8 | 4 > 2 of 22 |
| barbell bench and squat, weeks 3 to 11 | none | +3.1% > +2.4% | +5.0 > +5.8 | +4.6 > +6.2 |

The card is as near the right weight as it was (8.3% away on average, now 8.4; the unseen 22, 8.5 and now 8.1). Somebody who only ticks is 19.6% away (it was 21.1). **The same kilos did not come down**, which is the one thing asked for that was not reached.

The made-up lifters gain 0.3 to 1.2% a week (2% a beginner), and a home dumbbell step is 12 to 17%, so about a third of big lifts still read the same kilos in weeks 3 and 11 with their reps climbing. Nothing here moves that but a smaller step. Counting reps past fifteen, sets all at the top and sets short of the range says more about whether a lift is stuck.

## Gates and drivers

Every gate that reads a changed file was run on the finished tree (120), with the bundle (689 of 696 kB a deploy; the total's line moved 5,112 to 5,120 with its reason), no-dead-code, functions-parse and the typecheck. **Not run**: `test:quality`, `test:audit`, a full sweep. Do one before a merge.

Breaks tried on the new checks: 23, all caught (two only after a check was added for them: the harder way's own number, and no build-up before a light pair).

**Changed on purpose, and said in the gate**: `test:nobody-worse` is measured again. 45 of 229 invented people read as having less of something; each was looked at, two real faults came out of it and were fixed (no overhead press in short weeks, and none for a field sport), and nobody lost a whole pattern. First prices that were the old rule's: weights-that-rise, weights-truth, weights-that-fit, testing-week-both-ways, blueprint-roads, steady-ranges.

Browser drivers on this tree, one at a time: reps-cap, set-nudge, easy-ask, lift-effort, load-session, one-number, exercise-add, watch-sets, layoff, plan-update, swap-request, calibration-search, exercise-week, why-in-plan and rest-day-in-plan pass (the last now allows a 40-minute session, as the sheet prints).

`verify:watch-joined` Q2 to Q4 pass. Cause: the reps the box suggests now move with the weight typed in it, so a watch set that typed a new weight was left one rep out, never pressed, and asked about for ever. Both boxes are typed together (`watch-ticks.ts watchSetNeedsFill`). Part A4 typed the weight the watch already showed and was re-anchored. **The driver has not had one all-green full run on the final tree**: 76 of 77, the red one being D:104, which says its random day held no tap on the phone (0), not that anything went wrong. It passed in the full run before that on the same app code, and alone. C9 also failed once under load and passed in both later full runs. `test:plan-queue` failed once in the batch and passes alone (62 of 62).

## Look at these first

1. **A home gym's dumbbells now go up in ones to 10 kg** (`dumbbell-rack.ts`, one line). It changes the 2 January decision, for somebody with a bench only. Nothing asks what dumbbells he has; if the owner would rather not assume it, put the line back.
2. **The two-second hold** is new wording on a card ("Same 6kg, done a harder way: hold each rep still for 2 seconds at the bottom"). Never for a pregnancy, a health tick, a sore joint or "Other".
3. **A style still changes little** for a beginner who trains for fat loss, a conditioning goal, and nothing at all with no kit. Profile offers the rebuild to them too.
4. **CLAUDE.md lines that now read differently**: 16 Nov "accessories change at a new block" is one a day on the sheets; 2 Jan "a home set keeps twos"; "up to 20" is for small lifts.

## Left, in order of worth

- A sore joint opens light (the safety price) and climbs one step at a time: the injured group's biggest remaining fault, and not mine to change.
- A functional week in a gym for a sore back is led by machines (chest press, shoulder press): the supported lists do not know the style.
- Two presses in a half-hour week of four days give seven press sets to seven pulls only when the overhead press fits; where it does not, nobody presses overhead that week at 20 to 30 minutes.
- Somebody who only ticks stays about a fifth light: the easy question is the only signal.
- The band pulldown's weight is not known, so a home pull is only ever "a stronger band".
- Carries are never read from the log.

## Tools (scratch, `hom/`)

`people.json` (32) and `cold.json` (22, not looked at until the work was done), `run.sh NAME [people]`, `an.py BEFORE AFTER [people]`, `show.py`/`w3.py` (a plan on a screen), `mut.py` (the breaks), `gates.sh` (every gate that reads a changed file).
