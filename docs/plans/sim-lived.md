# The plan as a person lives it, and the six weight faults it found (1 Jan 2027)

`npm run sim:lived` walks twelve made-up people through 11 weeks each: both plan sources, two habits, about 40 seconds. It measures and never fails.
Nothing it prints is an opinion of the app's: the card, the next set, the testing week, the block's build-up and the weeks-ahead forecast are the
app's own functions, run in the order a phone runs them. The strength is not the app's: `scripts/sim-users/truth.ts`, which the app never sees.

- **honest** says how each probe and each lift felt, and stops a set with a rep left.
- **ticker** never answers and never changes a weight. He ticks every set (the app logs the top of the range), and types what he got only where he
  could not reach the bottom.

`--save FILE` keeps a run, `--compare FILE` prints it beside this one and lists every card that is now heavier than it was. `--trace 7 "Deadlifts"`
is one lift, session by session. `--seeds s1,s2,s3` is three draws. The people are in `scripts/sim-lived/people.json`, all invented.

**How to read the table.** `10/61/229` is ten cards over 10% too heavy, 61 over 10% too light, of 229 loaded lifts that week. "Right" is his true max
at the top of the range with that week's effort left. "dips" counts sessions done in full, none Hard, whose next loading week was printed lighter.
**Named limit**: the strength model has every lift 15% either way of typical, so a card 10-15% off one lift can be the model, not the app. A hammer
curl at 14 kg a hand for an 82 kg intermediate is an ordinary weight; the model says 9.6.

## What was found, and what changed

1. **A weight called Too hard, and come down from, came back next session.** The reader took the heaviest set that reached the range, whatever he said
   of it (137.5 x 7 Hard, then 130 and 122.5: "Same 137.5kg"). Now the sets after it are what he can do (`progression-engine.ts` provedWeightKg), and
   after a block's build-up the card is the number the build-up wrote into the plan, as it already was after the testing week. Not on a small load: 10
   kg a hand to 8 is a fifth, so a Hard set that reached the range keeps its weight and the reps climb (the small-load rule).
2. **The weeks ahead dropped behind what he had just lifted.** Three causes, all in `reforecast.ts`. Taking an advanced lifter's climb back ("his log
   wins") also took back the build-up's own answer, 157.5 to 135. A lift the build-up had opened was never raised again that block. And the week was
   worked out in next week's longer range, so 16 kg x 12 printed 14, and only on the heavier of two days.
3. **A new lift opened far too heavy.** It took a share of the printed number, which had climbed for eight weeks with nobody lifting it; and the share was
   his log over a plan that follows his log, so always about 1. Now both sides are read against the unlogged estimate (`peer-price.ts`): a pulldown for a
   pulldown first, else the same movement, else today's other lifts. Never over the printed number or its own estimate, or by one session's move where
   two lifts agree. From 60, and for everyone barred from catching up, never over the printed number at all.
4. **A lift priced off a related one started at the empty bar.** It had read the related lift's DELOAD, then eased it for its age. It reads past a deload.
5. **The testing week ran out of sets before it found the weight.** The last set is never rated, and read as a tick. Where every answer was Easy and the last
   set was done to the top of the range, week 2 opens one step on. No new question. Not where week 2 asks more reps: that is two rises on one guess.
6. **Two rises on one climb.** 117.5 up to 157.5 in one session "hit the top on every set" and earned two steps. Only the sets at the weight count, one step
   at most; off the build-up, the number it wrote. The same over a deload.

**Not a fault**: small lifts "frozen" for five weeks (a 22.5 kg pulldown, a 20 kg Romanian deadlift, a 12.5 kg rear delt). Each sat within 7% of the true
weight, where one step is 10-20%, and had not reached the number its card named. Reps first is doing its job.

`test:weight-faults` holds each from its traced case.

## Before and after

Three draws of the twelve people, loading weeks 2-11 (too heavy / too light by over 10%):

| | cards | before | after |
|---|---|---|---|
| blueprint plans, honest | 5,451 | 364 / 960 | 320 / 874 |
| today's plans, honest | 4,956 | 370 / 1,333 | 386 / 1,222 |
| blueprint plans, ticker | 5,451 | 625 / 2,254 | 595 / 2,345 |
| today's plans, ticker | 4,956 | 364 / 3,275 | 329 / 3,425 |

- Sessions where he fell short of the range: honest 967 to 885, ticker 1,272 to 1,191 (of 10,407).
- A full session followed by a lighter printed week: 317 to 8.
- A lift's first card (one draw, honest): over 25% too heavy 21 to 10, over 25% too light 107 to 76.
- **What it costs.** Today's plans have 16 more cards over 10% heavy (one draw, week 5: 10 to 17), from first sessions priced off his own lifts of the same
  kind in place of a number that was held low. A ticker is a little lighter on new lifts (20.4% to 20.9% off on average): his log says only "at least this
  much", so what is priced from it is low too. He is never run past what he can do.
- **Who is pushed higher, and why** (each lift counted once, at its first heavier card): 378 first sessions priced from his other lifts, 244 week 2s after a
  testing week that ran out of sets, 4 build-up answers, 82 that follow from heavier sets he then did.

## Left as it is

- **The weeks ahead can stand far over the card, from his third session of a lift on.** (On the first two they come down: 2 Jan 2027, `reforecast.ts`.)
- A ticker climbs one step a session and stays about a fifth under what he could lift.
- (A price that could not be worked out in a second and a half left the printed number, the heavier of the two. Since 2 Jan 2027 it opens light.)

## The plan to read (2 Jan 2027)

`npm run sim:lived -- --people FILE --lived DIR` writes weeks 3, 7 and 11 (`--weeks` for others) of each person as they lived them: every lift's sets, reps, reps left, rest, the
weight the card showed and what was logged, with the cardio and the steps. `p01-A.txt` and `p01-B.txt` are the same person on the two kinds of plan, in an order drawn per person;
session titles and the coach's words are left out so the text does not say which is which, and `key.json` does. It is the first draw, the honest habit.

## The next round (2 Jan 2027)

Small weights, a miss answered, first prices and stalls: `docs/plans/session-blueprints/weights-8.md`, with its own table.
