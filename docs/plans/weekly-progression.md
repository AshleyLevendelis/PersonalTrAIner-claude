# Weights that go up week by week: investigation and plan (17 Dec 2026)

Ashley, 17 Dec 2026: *"Investigate why the weights are not progressing properly, why weights are staying and not
moving up week by week as they should do. Make sure the plans are working as a proper trainer would make a plan.
Don't change anything yet, just make a plan and report back."*

Nothing in the app was changed for this. Evidence: an engine trace of both surfaces (the printed plan and today's
card), `measure:load-progression` (90 simulated 16-week plans, 19,200 lift-sessions), its session-by-session trace for
three logging behaviours, and a dump of the printed plan week by week for the six Ashley-like profiles
(`measure-ashley-profiles.ts`).

## What we found

There are two places a weight is shown, and they behave differently.

### 1. The printed plan (the week view, Full Program, every day not yet trained) barely moves

Measured, every lift on the six profiles, one loading week to the next inside a block: **209 went up, 382 stayed
the same, 0 went down**. Of the 382, 365 held the weight and raised the target reps instead.

Bench press, base profile, as printed (week: kg x reps; c = testing week, d = deload):

    1c 90x8-10   2 90x9-11   3 90x10-12   4d 62.5
    5  95x6-8    6 97.5x6-8  7 97.5x7-9   8d 67.5
    9  87.5x10-12 10 87.5x11-13 11 90x10-12 12d 62.5
    13 95x6-8   14 97.5x6-8  15 97.5x7-9  16d 67.5

Weeks 13-15 are identical to weeks 5-7. Over 16 weeks the printed plan forecasts no strength gain at all. The squat
is the same: 117.5 kg in week 2 and 117.5 kg in week 11.

Causes, traced:
- **The estimate is a ceiling.** Each lift climbs one step a week until it reaches the app's strength estimate, then
  stops for good (`load-prescription.ts` ~2372-2380, `rampArrived`). The main lifts start AT the estimate (the testing
  week ramp), so they are flat from week 2. This is his 3 Dec "printed weights never past the estimate". The rulebook
  (Decision 1, approved 11 Dec) changed it to "the estimate is a hypothesis to test, not a ceiling". Only lifts that
  had the build-up ramp were changed.
- **Reps climb instead of weight.** When the weight is held, the reps go up one a week (8-10, 9-11, 10-12). That is
  fine for a small dumbbell, where one step is a big jump. It is not how a coach progresses a 90 kg bench, where
  2.5 kg is under 3%.
- **Every new block starts from the table again.** It does not start from where the last block finished. Accessories
  that don't ramp print the same weight in every block. A code comment claims they "catch up", and they never do.
- **Future weeks never follow his log.** The printed plan only moves to his real numbers through an offer
  (`progression-engine.ts` ~545). Logging alone never changes the forecast.

### 2. Today's card (after he logs) does go up, but stalls for most real loggers

When he logs and answers "Too easy", the card climbs every session. In the trace bench went 80 → 110 kg in a block
and caught up with his real strength by about week 7. The trouble is who doesn't get that:

- **Someone who ticks sets, or types the top of the range, and doesn't answer "how was it?"** For a lifter 20%
  stronger than the app guessed, the main lifts stay **about 25% too light for all 16 weeks** and never catch up (0 of
  5 lifts). A tick logs the top of the range, so the app never sees that he had 4 more reps in him. It adds one step a
  session, which only keeps pace with his natural gains.
- **The testing week under-reacts.** All sets "Easy" in the testing week still gives week 2 only one step more (bench
  77.5 → 80 kg, about 11% under where it should be).
- **A new block can go backwards.** Going from 7-9 reps to 10-12 reps, the conversion is cautious. The back squat in
  week 9 (100 kg) was LOWER than in week 2 (105 kg) and back level by week 11. The squat also swaps to the front squat
  for block 2, so the back squat goes six weeks without a gain.
- **Four smaller defects** (from the trace, to be re-measured before fixing):
  1. On a cable or machine stack around 50-62 kg, the step rounds up to 5 kg. That trips the "small load: reps first"
     rule, so the lift sits on reps while a 45 kg one steps up.
  2. Hitting the top of the range on every set can give a LOWER next weight than falling one rep short. On a 20 kg
     dumbbell press: top on all sets stays at 20, one short gets the printed 22.
  3. Sessions ticked before 11 Dec were logged at the BOTTOM of the range and read as "hold" until a new session is
     logged.
  4. No effort answer is counted as "nothing left in the tank" in two places, which holds the weight.

## What a proper trainer's plan does (the bar, CSCS)

- **A main lift's weight goes up across a block**, by a small step each week for an intermediate (2.5 kg on a bench,
  2.5-5 kg on a squat or deadlift). The rep range for that block is held, not crept up.
- **The next block starts ABOVE the last one**, read on estimated strength (e1RM). A heavier rep range carries the
  gain, and nothing is reset to the starting table.
- **Reps-first (double progression) is for small loads**, where one step is a big jump: dumbbells and light cable
  work. It is not for a barbell lift at 90 kg.
- **The plan follows what he actually lifts.** The future weeks are a forecast and are re-forecast from his log.
- **"Ticked at the top every set, every session" is a signal to push faster**, not a reason to hold the pace.
- The deload, the testing week, the hard stops (injuries, pregnancy, the kit ceilings) and "Too hard means hold" stay
  exactly as they are.

## The plan (nothing built yet)

1. **Printed plan, main and loaded compound lifts:** one step a loading week inside a block, with the reps held. Each
   new block is priced from the last block's best e1RM plus the expected gain for his level, never from the table.
   The estimate stops being a ceiling for every lift; it was already only for the ramp lifts (Decision 1, approved).
   Reps-first stays only where one step is over ~8-10% of the load.
2. **Re-forecast the future weeks from his log** after each logged session. **His decision, below.**
3. **Ticks and silent top-of-range sessions:** two sessions running with every set at the top and no effort answer
   earn two steps instead of one. The card's own catch-up rules and caps (10% lower body, 5% upper) still apply, and
   catch-up is still barred for a beginner, a flagged joint or pregnancy.
4. **The testing week:** "Easy" on set 1 sets week 2 at the full estimate, not one step over the discounted price.
5. **Block changes:** convert the last block's best set to the new rep range without the extra discount. The back
   squat after a front-squat block carries the front squat's gain (CSCS ratio).
6. **The four smaller defects** above, each re-measured first.
7. **Accessories that don't ramp:** carry the last block's weight forward instead of re-pricing from the table.

**How we'll know it worked**, measured before and after with `measure:load-progression` and the printed-plan dump:
- Printed plan: no main lift identical across blocks; e1RM forecast rising block on block; "held weight, reps climbed"
  only where a step is over the small-load threshold.
- Card: a ticker 20% stronger than the guess within 10% by week 7. Today he is still 25% under at week 15.
- `test:quality` floor held, and no rise in the load-ceiling, deload or "Too hard" counts.

New gates come with it, each mutation-tested.

**Order:** 1, 4 and 5 first (the forecast), then 3 (the ticker), then 6 and 7. Item 2 waits on his answer. One builder
at a time; engine work, so on the top model.

## His decision, 17 Dec 2026: "Update automatically"

Asked whether the weeks ahead should change on their own as he logs or be offered first, he chose **automatic** (my
recommendation). The future weeks are re-forecast from his log after each logged session, with one plain line saying
what moved; no offer, no tap. It REPLACES his 10 Oct "Offer it" for the block-start carry. The days already trained,
the hard stops (injuries, bans, pregnancy, kit ceilings), deloads, the testing week and "Too hard holds" are untouched.

## Built, job 1 (steps 1, 4, 5 and 7), 17-18 Dec 2026, branch `claude/weekly-progression`

- **Step 1.** A lift with its own history in the printed plan goes up one real step every loading week, past the
  estimate, its reps held: a main lift's percentage step (2.5 kg on a 90 kg bench, 5 kg on a squat), an accessory's
  smallest real step. The estimate stays a ceiling only for a lift new to the slot, a carry (distance is its lever), and
  a lifter the app may not progress freely (pregnant, level or injuries not known, "Other", a lift on a flagged joint).
  A loaded compound climbs by load whatever the goal. ONE small-load line: the implement's smallest step over 8% of the
  weight (the card's number), 12% for a main lift (2.5 kg on a 30 kg deadlift is a beginner's linear step). Each new
  block starts from the last block's average loading week (as a max, not the testing week, not the best week) plus the
  level's block gain (5 / 3.5 / 2 / 1%), at the new reps and effort; never from the table.
- **Step 4.** All Easy in the testing week, on a lift priced at the testing discount: week 2 at the discount taken off,
  at week 2's reps and effort. Not for a lifter barred from catch-up.
- **Step 5.** No extra discount at a block change (the carry is the same %1RM relationship both ways); a main lift back
  after its close variation's block carries the gain for every block since.
- **Step 7.** Lifts that climb reps first carry their block forward the same way, never re-priced from the table.
- **Measured** (`measure:printed-progression --grid=37`): see BACKLOG for before and after. Base profile bench:
  90, 92.5, 95 / 100, 102.5, 105 / 92.5, 95, 97.5 (10-12) / 105, 107.5, 112.5 (it was flat at 90 / 97.5 and weeks 13-15
  repeated weeks 5-7).
- **Not done:** step 2 (re-forecast from his log, his ruling; retire the block-start offer), steps 3 and 6 (job 2). The
  card's own small-load test (`stepsEarned`, `tooEasyMove`) still reads the percentage step: defect 1, job 2.

## The lead's review of job 1, fixed (18 Dec 2026)

Every stored week comes down to a lowered kit limit; the printed climb has a backstop with no logged set (10% trained,
15% novice, 20% beginner over the estimate) and a capped weekly step (2.5 kg upper, 5 kg lower main lifts); a health
condition holds at the estimate; one predicate (`printedCeilingHolds`) and one step (`printedWeeklyStepKg`) for
generation, swap and ban. Step 4's "full estimate" route was removed: held to one session's move from what he lifted, it
was inert beside the card's own all-Easy rule. Details and numbers: BACKLOG.
