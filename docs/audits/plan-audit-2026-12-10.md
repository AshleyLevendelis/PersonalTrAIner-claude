# Plan audit, 10 Dec 2026 (Auditor A1, measure only)

Why: Ashley, training on the app himself: *"the weights are too light, and even after I've logged sets in previous weeks I'm still finding it too light"*; *"jumping between too many exercises… really long warm-ups… then my main lifts, then 2 sets on a machine"*; *"we never prescribe a warm-down or cool-down"*.

Nothing in the engine, the meal engine or the coach was changed. Two scripts were added so every number here can be re-run after a fix:

- `npm run measure:load-progression` (`-- --grid` adds a 24-profile full-gym sample; `-- --trace base [--all]` prints every session)
- `npm run measure:session-shape`
- shared: `scripts/measure-ashley-profiles.ts` (the Ashley approximations)

**How the numbers were made.** Everything runs through the app's own code. Plans come from `generateMesocycle`, seeded. Today's card comes from `todaysCardWeights` plus `liveRowExercise`. The set nudge is `setNudgeFor`. Effort answers are stored on the last set the way SetGrid stores them. The testing week's rewrite is `planCalibrationAnchors`, and the block offer is `checkForBeatTargetOffer` plus `patchBlockFromLiftedKg`. This is the same harness `sim:users` uses (FakeDb, no network). Durations come from the app's own model, `session-duration.ts`.

**Approximating Ashley.** The base profile is 36, male, 84 kg, advanced, full gym, hybrid, upper/lower, 4 lifting days (Mon/Wed/Fri/Sat), 45-60 min, fat loss, and Muay Thai Tue/Thu at intensity 0.8. It comes from the AI-tester persona on `origin/claude/builder-t1-testers`, adjusted to the brief. The other variants are 60-90 min, hypertrophy, intermediate, bodybuilding, and the persona's own Tue/Sat Muay Thai.

His real logs were **not** read. The app's production data is off limits, and this container has no database. Every Ashley figure here comes from a simulation of him, not from his own history.

---

## 1. Load progression after logging (the main question)

### The model (stated so it can be argued with)

- **The app's estimate, per lift.** This is the weight the *generated* plan prints in that lift's first loading week. It is read as the top of the rep range with 2 reps in reserve (RPE 8), which is what loading weeks aim at.
- **The lifter's true capacity.** His true one-rep max is that estimate × (1 + X), with X = 0, 10%, 20% or 35%. It grows each trained week at `sim:users`' own `WEEKLY_GAIN` (advanced is 0.3% a week).
- **gap** = the card's weight ÷ the weight he could lift for the top of today's range with 2 in reserve. 1.00 is right, and 0.80 is 20% too light. A lift has "caught up" when gap ≥ 0.95.

The behaviours below are the only things the simulated lifter decides:

| behaviour | what he does |
|---|---|
| `top-easy` | types the top of the range on every set; taps **Too easy** when 3+ reps were left, else answers honestly (the brief's case) |
| `top-silent` | types the top of the range; never answers the effort question |
| `ticks` | ticks every set without typing (the row's default, the bottom of the range); no answer |
| `honest` | types what he really got, stopping 2 short of failure (capped at top + 6); answers honestly |
| `rpe8` | X = 0; logs exactly as prescribed and answers About right |

**Proof the reading is sound.** With `rpe8` at X = 0, main lifts sit at a median gap of 1.03 in week 2 and 0% of sessions are under 0.90. So when the lifter matches the estimate, the measure reads "right". The detector proofs at the end of the script all pass: cards move up, hold, find-your-weight fires, and lifts catch up.

### Headline numbers (30 profiles: 6 Ashley + 24 full-gym grid; 16-week plans)

Denominators: 98 main lifts and 1,376 accessory lifts per row. That is 1,078 main and 6,155 accessory loading sessions per row.

| behaviour, X | main: median gap wk2 → wk3 | main: share of loading sessions < 0.90 | accessory: share < 0.90 | main lifts ever caught up | sessions to catch up (main, median) |
|---|---|---|---|---|---|
| rpe8, 0% | 1.03 → 1.05 | 0% | 32% | 98/98 | 1 |
| top-easy, 10% | 0.93 → 1.01 | 3% | 33% | 98/98 | 2 |
| top-easy, **20%** | 0.86 → 0.93 | **32%** | **61%** | 98/98 | 4 |
| top-easy, 35% | 0.76 → 0.83 | 72% | 79% | 88/98 | 8 |
| top-silent, 20% | 0.86 → 0.89 | 70% | 81% | 34/98 | 8 |
| ticks, 20% | 0.83 → 0.88 | **91%** | **94%** | 13/98 | 7 |
| honest, 20% | 0.86 → 0.98 | 29% | 42% | 98/98 | 2 |
| honest, 35% | 0.76 → 0.95 | 41% | 55% | 98/98 | 2 |

**Ashley base, top-easy, X = 20%.**
- Main lifts by week: 0.86 (wk2), 0.95 (wk3), **0.88 (wk5)**, 1.00 (wk7), 0.93 (wk9), 1.03 (wk11), **0.90 (wk13)**, 1.01 (wk15).
- Accessories by week: 0.83, 0.95, **0.83**, 1.01, **0.71**, 0.91, **0.71**, 0.90.
- 61% of his accessory sessions are noticeably light.
- He meets **43 different accessory lifts in 16 weeks**, and only 20 of them ever catch up.

**The shape is a sawtooth, not a slow climb.** Main lifts catch up within a block, then drop back about 10% at the start of every block. Accessories drop back about 30%. A lifter who never answers the effort question, or who ticks without typing, mostly never catches up at all.

The block offer that exists to stop the reset fired **0 times in 450 simulated plans** (see cause L6).

### Causes, in order of cost (each traced with file:line, and measured where it says so)

| # | Rule | Where | What it costs (measured unless marked) |
|---|---|---|---|
| L1 | **Each deload resets the next block to the printed number.** The first session after a deload is capped at `min(plan.printedKg, before + step)`. From block 2 the printed number is the standards estimate, held there by his 3 Dec "never past it" ruling (`load-prescription.ts:2320-2335`, `:2446`). | `progression-engine.ts:637-643`; note "Back from your deload: this block's weight" | Same lift, last loading session before the deload → first after it: median gap **0.99 → 0.88** for main lifts (n = 294) and **1.01 → 0.83** for accessories (n = 862). **73% of after-deload cards are under 0.90.** It happens 3 times in 16 weeks. |
| L2 | **Accessories change at each new block** (his 16 Nov ruling) and every new lift starts as a find-your-weight first session. It is priced at the testing week's discount (0.85 × estimate for intermediate/advanced) and capped at the printed number. | `todays-card-weights.ts:107-127`; the testing price is `load-prescription.ts:1563-1567`; the related-lift pricing covers only bench, overhead and row compounds (`related-lift-price.ts:65`, `:78`) | 817 new-at-block-2+ lifts: median first gap **0.72**, and 812 of the 817 were find-your-weight. Each accessory appears about once a week, so it spends 2 of its 3 loading sessions catching up. |
| L3 | **One small step a session unless Too easy is tapped.** "Hit the top on every set" gives +1 step: a main lift +3.5% rounded to 2.5 kg, an accessory +7.5%. More than one step needs either Too easy (+10%, a find-your-weight day) or every set ≥ top + max(3, half the range) (`outgrown.ts:25-35`). | `progression-engine.ts:542-553`; step size `load-prescription.ts:1355-1365` | `top-silent` versus `top-easy` at X = 20%: main lifts ever caught up **34/98 vs 98/98**, and 70% vs 32% of sessions light. |
| L4 | **Ticking without typing logs the bottom of the range**, so the "top of range" step never fires. The only step left is "About right twice running", and that needs an answer. | `SetGrid.tsx:636-645` (`defaultRepsFor`); `set-row.ts:118-130` | `ticks` at X = 20%: **91%** of main sessions light, and 13/98 main lifts ever catch up. *Caveat:* his 27 Nov "copy the last set" ruling changes what set 2+ default to. The sim ticks the bottom of the range every set, which is the first set's default and the worst case. |
| L5 | **A moving rep range is judged against TODAY's range.** The printed plan buys progress with reps when the weight is frozen (`exercise-plan.ts:9803-9879`; `periodization.ts:757` shifts the bottom rep up too). Last week's 6 reps on a 6-8 count as "short" against this week's 7-9: the weight holds, and twice running it goes **down**. That check runs before the Too easy check, so a Too easy tap is ignored. | `progression-engine.ts:503`, `:518-533` (before `:536`); the target range is `todays-card-weights.ts:73`, `:98`, `:169` | In 18,092 cards (top-easy + honest, X = 20%): "Held … short of N reps" **533**, "Hard two sessions running, so down" **389**, "Hard last time, so holding" 393. Seen in the trace: Front Squat logged 110 kg × 8,7,7,6 in week 14 on a 6-8, then was lowered to 105 kg in week 15 because the range became 7-9. |
| L6 | **The block-start offer can never fire.** It reads the previous block's *most recent* session, and that session is always the deload week. So the carried weight is the deload's, below the printed number, and `beatTargetInBlock` returns false. | `beat-target-offer.ts:213-216` (recent = deload) and `:101` | **0 offers in 450 runs** (top-easy and honest, X = 20%, with offers accepted). *Traced by reading plus the zero; not yet proven with a fix.* |
| L7 | **Testing week discount, then week 2 is capped.** Week 1 is 0.85 × estimate. Week 2 is set to `min(e1RM carried, heaviest × 1.1)`, and a missing "How was set 1?" answer is read as 0 in reserve. | `load-prescription.ts:1563-1567`, `:2298`; `calibration-anchor.ts:78`, `:107-109` | Week 2 median gap: main **0.86**, accessory 0.83 at X = 20%. Only block 1 is rewritten (`calibration-anchor.ts:261`, `:331`). |
| L8 | **An incomplete last session discards the log.** With fewer sets than prescribed, the card falls back to the printed number, with no note. | `progression-engine.ts:479-486` → `todays-card-weights.ts:171-178` | *Not exercised by this sim (every lifter completes every set).* Traced only. |
| L9 | **Each lift is trained once a week.** With 4 days, an upper/lower split and 4-week blocks (a testing week or deload inside), each lift gets **2-3 loading sessions per block**. | Plan structure | This is the multiplier on L1-L3: every "1 session" in this table is a week of his life. |

Equipment ceilings, rounding and the deload itself (0.7 ×) did not bind for a full-gym advanced man in this run. The set-to-set nudge needs a set *typed* at top + 3. It never fires for `top-easy` (he types the top) and helps only `honest`.

### Benchmark (from the same week-2 starting gap)

| X | start gap | linear progression (+2.5/5 kg a session, about 3.75%) | double progression (one step when the top is hit) | e1RM autoregulation (next load from the logged set's reps + reps in reserve) | the app, top-easy |
|---|---|---|---|---|---|
| 10% | 0.93 | 1 session | 1-2 | **1 session** | 2 |
| 20% | 0.86 | 3 sessions | 4 | **1 session** | 4, then reset each block |
| 35% | 0.76 | 7 sessions | 8+ | **1 session** | 8, never stays caught up (16/98) |

**What a CSCS coach would do instead (opinion):**
- (L1) Start the block after a deload from what was lifted before it, taken to the new rep range: the e1RM the offer already computes. Never go back to the printed number.
- (L2) Price a new accessory from the lift it replaces, or from the same movement's history, never from the testing-week discount.
- (L3, L4) Once a set is logged with its reps and how hard it felt, set next session's load from that set's estimated max at the target reps in reserve (autoregulation), with the 10% cap kept only as a safety rail on the first jump.
- (L5) Judge "short" against the range the set was *prescribed* at.
- (L6) Read the last *loading* session of the previous block, not the deload.

---

## 2. Session shape

Denominators: 1,024 grid plans (4 kits × 4 lengths × 4 styles × 4 levels × 4 goals, no injuries, 4 days, moderate recovery), 8,192 training days (week 2 and block 2's first week), 2,048 of them full gym. Ashley: 6 plans, 48 days. Minutes are the app's own model, and all values are medians.

**Full gym, by length × level:**

| | exercises | working sets | main lift | accessories | accessory rows at ≤ 2 sets | warm-up min (+prep) | work min | warm-up share |
|---|---|---|---|---|---|---|---|---|
| 45-60 advanced | 6 | 18 | 1 | 4 | 32% | 15.2 | 50.3 | 30% |
| 45-60 intermediate | 6 | 17 | 1 | 4 | 32% | 14.3 | 48.2 | 30% |
| 60-90 advanced | 9 | 27 | 1 | 7 | 15% | 16.7 | 70.6 | 24% |
| 30-45 advanced | 4 | 11 | 1 | 3 | 44% | 13.2 | 36.4 | 36% |

**Ashley approximations:**

| variant | exercises | working sets | share of rows at 2 sets | warm-up min | work min |
|---|---|---|---|---|---|
| base (45-60, fat loss, Muay Thai Tue/Thu) | 6 | **13** | **79%** | 15.5 | 52.1 |
| 60-90 | 9 | 20 | 86% | 17.1 | 66.8 |
| hypertrophy | 6 | 13 | 77% | 15.2 | 44.0 |
| Muay Thai Tue/Sat (persona) | 6 | 14 | 79% | 15.2 | 43.4 |

**His week (base, week 2).** Every day is 1 movement-prep drill + 1 main lift (3-4 sets) + 4-5 rows at 2 sets each:

| day | sets per row |
|---|---|
| Upper Pull & Core | 3,2,2,2,2,2 |
| Push & Press | 4,2,3,2,2,2 |
| Squat & Carry | 3,2,2,2,2,2 |
| Squat & Carry | 3,2,2,2,2,2 |

The split has two "Squat & Carry" days and no day named for the hinge. The "ai" split gives Pull & Hinge instead.

**Cause of "2 sets on a machine" (measured by ablation, 3 seeds each, week 2):**

| variant | working sets per day | accessory sets |
|---|---|---|
| base (Muay Thai 0.8) | 13 / 15 / 13 / 13 | mostly 2 |
| **no sport** | 19 / 17 / 17 / 17 | mostly 3 |
| Muay Thai at intensity 0.5 | 13 / 15 / 13 / 13 | mostly 2 |
| Muay Thai, recovery set to high | 17 / 19 / 17 / 17 | mostly 3 |

Two Muay Thai classes a week count as training load whatever their intensity. `activityCountsAsLoad` returns true for 2+ sessions (`concurrent-activity.ts:204-210`). That drops recovery one notch, moderate → **low** (`effectiveRecoveryCapacity`, `concurrent-activity.ts:221`, `:234`). Low recovery then:
- builds at 0.75 of the sets (`RECOVERY_SET_MULTIPLIER`, `goal-policies.ts:329-332`, read at `exercise-plan.ts:8719`);
- gets **no time top-up of sets** (`exercise-plan.ts:7656`).

So the session's time is the same (about 52 min) but holds 13 sets, not 17-19. The spare minutes go to conditioning (10 min in the base) and optional filler. Profile already offers a "keep full volume" reversal (`volumeNotice`, `concurrent-activity.ts:242-250`).

**Grid-wide.** Accessory rows at ≤ 2 sets are 30-45 min 43%, 45-60 35%, 60-90 22%, 90+ 25%. By level: beginner 63% (his 18-set cap), novice 18%, intermediate 18%, advanced 19%. Hybrid style is the highest at 39%.

**What a CSCS coach would do instead (opinion):**
- An intermediate or advanced lifter's accessories at 2 sets is below the effective dose for most goals. Two combat classes justify trimming *leg* volume or intensity next to the classes, not a flat 25% cut plus no top-up on every lift.
- Fewer exercises at 3 sets each beats 4-5 at 2. The time should go to sets, not to conditioning he already gets from Muay Thai.

---

## 3. Warm-up

| | warm-up min (general + mobility + build-up + 2 min overhead + prep drill) | build-up sets on the first main lift | prep drills a day | warm-up share of the session |
|---|---|---|---|---|
| 45-60 advanced | 15.2 (18.5 at 90 s a build-up set) | 5 (0/50/70/85/92%) | 1 | 30% |
| 45-60 beginner | 13.8 | 2 | 1 | 26% |
| 60-90 advanced | 16.7 (20.0) | 5 | 1 | 24% |
| 30-45 advanced | 13.2 (16.5) | 5 | 1 | 36% |
| Ashley base | 15.5 (18.8) | 5 (+3 on a second main lift) | 1 | 28% |

- The app prices a build-up set at **50 s** (`warmup.ts`, `SECONDS_PER_RAMP_SET`). At a more realistic 90 s (a set plus a plate change; the auditor's assumption), his warm-up is about **19 min of a 52-min session**.
- The advanced ramp is 5 steps including a 92% single (`warmup.ts:422-430`). A second main lift gets 3 more.
- The warm-up time is real, but it adds no working sets, so "really long warm-ups, then 2 sets" is the two findings meeting.

**CSCS (opinion):** for an advanced lifter at 8-12 reps, 3 build-up sets (50/70/85%) are enough. The 92% single belongs to strength or power blocks (1-5 reps). A 5-8 min general warm-up plus the ramp is about 10-12 min.

---

## 4. Cool-down

There is none.

- The only end-of-session parts are an **optional** close-out, and they exist only to fill a SHORT day: `applyDurationFiller`, `exercise-plan.ts:8393`; the mobility version is "Mobility & Movement Prep Flow", RPE 2, a name and a duration with no drills listed.
- There is also the goal's post-session conditioning. On a heavy day for the default goal that is "Easy Cooldown Walk", 8 min (`exercise-plan.ts:6272`). For fat loss it is rowing intervals at RPE 7 (`:6255`), the opposite of a cool-down.

Measured on full-gym grid days (n = 2,048):

| what follows the last working set | share of days |
|---|---|
| an optional close-out (filler cardio 596 days, mobility 96) | 33.8% |
| post-session conditioning | 27.4% |
| **nothing at all** | **50.4%** |

The most common last rows are trunk work (Russian Twist, Woodchop, Bird Dog, Side Plank).

**Where one would fit.** `WorkoutDay` already has `mobilityFiller` (`types.ts:637`). The screen draws a Finish section after the exercise list (`TodayPanel.tsx:2386-2467`, `FinisherRow.tsx`), and time is summed in `estimateDaySeconds` (`session-duration.ts:244-262`). A cool-down would be a non-elastic 3-5 min block in that slot.

**CSCS (opinion):** a short down-regulation (2-3 min easy cardio, 2-3 stretches for the day's prime movers) is good practice. The evidence for recovery or soreness benefit is weak, so keep it short, keep it labelled optional, and never let it take a working set's time.

---

## 5. Cardio and heart rate

**Prescribed** (all in effort words and RPE; no heart-rate target anywhere):
- Goal blocks: `conditioningForGoal`, `exercise-plan.ts:6250-6276`. For fat loss: dedicated day "HIIT Metabolic Circuit 8 × 30 s / 30 s" RPE 8; post-session "Incline Walk or Cycling" 20 min RPE 4; heavy-day "Rowing Intervals 6 × 20/40 s" RPE 7; rest day "Easy Aerobic Base" 35 min RPE 4.
- Cardio days: `cardio-days.ts`. Intervals are 6-10 rounds of 30-45 s at RPE 8 (7 on a deload or with a condition). Steady is 20-30 min (+5 a week) at RPE 5. A sport counting as load makes every cardio day steady (`:108`).
- Running ladder: `running.ts`.
- Effort words are Easy = RPE 3, Steady = 5, Hard = 7 (`cardio-effort.ts:37-39`).
- "Never a heart rate number" is stated in the generator (`exercise-plan.ts:6224-6226`) and the coach's prompt (`chat-gemini/index.ts:2696-2700`).

**Heart-rate data, as a planning input:**

| datum | stored | passed to the coach | used by plan or progression |
|---|---|---|---|
| avg/max HR per cardio log | `cardio_logs.avg_heart_rate`, `max_heart_rate` | yes, the last 6 sessions (`health-heart.ts:309-316` → `heart_rate_context`, `chat-gemini/index.ts:3576`) | **no** |
| avg/max HR per lifting session | `workout_sessions.*_heart_rate` | shown | no |
| resting HR | `daily_resting_heart_rate` | yes, the line plus the raised-3-mornings flag → "lighter session" offer (`heart-trends.ts:97-125`) | **no** (offer only) |
| zone time | computed on the fly (`heart-series.ts:113`) | no | no |
| strap live HR | not stored (only the session average lands on the log) | no | no |
| sleep | not stored, read each time | yes (`sleep_context`) | no (shares the lighter-session offer) |

The coach also gets: "easy session ran hard" (`heart-trends.ts:148-180`, today and yesterday only, never with a health condition) and the like-for-like steady HR fall (`:62-87`).

**Conclusion:** heart rate informs the coach's words and two offers. It never changes a prescription (`health-heart.ts:8`, "NOTHING IS PRESCRIBED BY IT").

**CSCS (opinion):** that is a defensible line for prescribing. One use that stays inside it: Muay Thai's measured load (session HR or duration × RPE) could replace the blanket "two classes = one notch of recovery" in section 2.

---

## Not done / caveats

- His real logs were not read, so whether he ticks, types or taps Too easy is unknown. The `ticks` row is his likely case if he ticks.
- The lifter model is a coarse Epley lifter with 0.5 reps of fatigue a set. A gap of ± 0.03 is noise.
- L8 (incomplete session) was not exercised. L6's cause is read from code; the zero is measured.
- No new gate was written, and the scripts are not mutation-tested. Each prints detector proofs (and exits 1 if any fails), which is the "prove the detector can fire" check, not a mutation round.
