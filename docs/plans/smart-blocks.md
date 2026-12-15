# Smarter blocks (phase 1 of 3)

His rulings, 15 Dec 2026: **"Smarter blocks first"**, and for a block that went badly: **"Offer, one tap"** — the app
says what it saw and suggests repeating the block, with Repeat / Move on; nothing changes until he taps (the long-break
restart offer's shape). On BOTH surfaces (the screen and a coach tool), one controller (the meal-refit pattern).

Rulebook: T11 (deloads), T12 (plateaus), T13 (missed sessions and returns), Part 8 ranks 15 and 19.

## Today (traced 15 Dec 2026)

- Blocks are 4 weeks; week 4 is a deload for everyone (`exercise-plan.ts`, `isDeload = w === 4`).
- The plan runs on by date. Nothing repeats or extends a block.
- `block-consistency.ts` holds sets when under 2/3 of the block was done; `block-review.ts` holds a stalled main lift's
  weight. Both run silently at a block's first week.
- `layoff.ts` eases the first session back (weights only), and offers a restart at 12+ weeks.
- No reactive deload. No block-end decision. A missed week is simply gone.

## What gets built (phase 1)

One module, `smart-blocks.ts`, reads facts the app already keeps and decides; one module, `smart-blocks-apply.ts`,
changes the plan; one controller, `smart-blocks-controller.ts`, holds the trial, Apply and Undo for both surfaces.

### 1. The block-end review (CSCS, mine)

At the first week of a block after the first, before any session of that week is trained, the ended block is read:
sessions done against scheduled, and each main lift's estimated max over the block.

| Reading | Decision |
|---|---|
| Under a quarter of the block's sessions done | **Reset**: offer to start the plan again from week 1 with a testing week (the existing restart road) |
| A quarter to under 60% done | **Repeat**: offer to repeat the block |
| 60% to under two thirds done AND the main lifts went down | **Repeat** |
| Anything else | **Move on** (nothing said; the existing holds still apply) |

"Main lifts went down": of the main lifts with at least 2 sessions in the block, more fell than rose (estimated max,
the last session against the first), and at least one fell by 5% or more.

**Basis.** T13: missing more than a third of a block means the stimulus was not received; under half done, the next
block's step up (more load or a new rep range) is built on work that did not happen. Under a quarter is a month of
mostly not training: T13's "4 to 8 weeks" row, where calibration is the safe answer. **Flat main lifts alone are NOT a
repeat** (narrowing the brief's "main lifts flat/down", recorded): with the block done, a flat lift is T12's plateau,
and T12 step 6, a new rep range for a block, is exactly what moving on gives; repeating the same block repeats the
stimulus that stalled. `block-review.ts` already holds the stalled lift's weight. A lift that FELL while sessions were
missed is detraining plus missed work, which the repeat answers.

**Repeat means**, defined once and fail safe:
- The ended block's four weeks are copied, exercises, sets, reps and printed weights as they were, and put in front of
  the block that was about to start. Every later week moves back four weeks and keeps its content. The plan is four
  weeks longer ("Week 5 of 20"). Today's card still prices every lift off his log, so the weights follow what he lifted.
- The copy is never a testing week (`isCalibrationWeek` off); a testing-week ramp in the copy becomes a block ramp, so
  its first session still builds up to set 1. The copy keeps its own deload week.
- Not offered while pregnant (her weeks decide her moves and weights by date; a copied block could carry a move or
  weight from before 28 weeks past it). Not offered when any day of the new block's first week is already trained (the
  block has started), paused, due-date paused, within 48 hours of a red flag, or with the layoff restart on offer.
- Undo for ten minutes while the plan is as the Repeat left it, the plan-update rules.

### 2. Deloads by need

- **Beginners skip the week-4 deload of blocks 1 and 3** (T11: "do not schedule a deload every block; a lighter week
  about every 6 to 8 weeks"). Their lighter weeks are weeks 8 and 16. Everyone else keeps every week 4.
  *Phase 1: the reactive offer below ships first; the generation change lands in its own commit with test:quality
  numbers, or is handed over.*
- **An easier week, offered when signs appear** (T11's reactive triggers, any two):
  1. reps falling two sessions running on a main lift at the same weight;
  2. resting heart rate 5+ above his usual three mornings running (heart-trends.ts's own reader);
  3. a run of short nights (sleep: two or more short nights, the coach's existing reading);
  4. the last two rated sessions at 9 or 10 out of 10.
  The offer turns the rest of this week (days not yet trained) into a lighter week: about 40% fewer working sets per
  exercise (never under 1, a main lift never under 2), the same weights, effort 3 reps further from failure. Not offered
  in a deload or testing week, the first session back from a break, more than once a block, or while pregnant.
  **Basis**: T11's deload content (sets down 30-50%, load within 10%, 3+ reps in reserve, same frequency).

### 3. Missed sessions (T13)

- One missed: nothing (already true: the plan runs on, nothing doubles up).
- Two or more missed in this week: offer "keep the main lifts, drop the extras" for the rest of this week. Each day
  ahead keeps its warm-up, its main lift and one compound per pattern; isolation, trunk and finisher work goes.
  **Basis**: never catch up by stacking (T13); a busy week is protected by making the sessions left shorter, with the
  main-lift progression kept.
- Last week missed entirely (two or more sessions scheduled, none done, not a deload or testing week): offer to repeat
  it. The missed week is copied in front of this one and every later week moves back one; the plan is one week longer.
  Weights are the layoff hold's (10-20 days: last time's weight, no step).
- 4+ weeks off: the first two weeks back are lighter in SETS as well as weights (T13's "volume about 60 to 70% for week
  1, back to plan over 2 weeks"): week 1 back about 65% of the working sets, week 2 about 85%, never under 1 a lift. A
  derived reading (`layoff.ts`), today only, like the weight easing. *Phase 1 builds the reader; the card wiring may be
  handed to phase 2.*

### One offer at a time

Priority, highest first: the layoff restart (existing), reset, repeat block, repeat week, easier week, drop extras.
Only the first that applies is offered. None while paused, due-date paused, within 48 hours of a red flag, while
pregnant, or in the testing week. "Move on" (or "Not now") is remembered on this phone for that block or week.

## Surfaces

- Screen: one card on Exercise (beside the plan-update line), "what I saw" in plain words, the change, and two buttons
  (Repeat / Move on, or the offer's own pair). After Apply, one line with Undo.
- Coach: `propose_block_decision` (no arguments the model can fill with numbers: the app reads the facts). Courier
  shape; the card's words are the controller's. Offer rules: offered on a question or a complaint about the plan, never
  on a passing mention. Why-sheet lines for each decision.

## Not in phase 1 (named)

- A reactive deload in weeks 2-3 does not drop that block's own week-4 deload.
- Sleep and resting heart rate are phone-app signals only; on the website the easier-week offer has two signals.
- Reset has no Undo (the restart road has none today).

## Built in phase 1 (15 Dec 2026)

Everything above except: the beginners' deload change in generation, the fewer-sets return wired into today's card (the
reader `returnSetsFactor` exists and is gated), and sleep / resting heart rate passed to the controller (absent = not
read; the lighter week runs on reps and ratings today). Hand-over: `docs/handover/smart-blocks-phase1.md`.
