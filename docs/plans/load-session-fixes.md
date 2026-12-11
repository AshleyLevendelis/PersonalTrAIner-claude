# Weight and session fixes (Builder B4, 11 Dec 2026)

Authorised by Ashley, 11 Dec 2026, in the lead's conversation: *"yes start the weight and session fixes"*, after the
lead listed: weights carry through deloads; a ticked set counts as the prescribed reps; a rising rep range never lowers
the weight; fix the "use what you lifted" offer and week 2; classes lower recovery only if hard; fewer exercises with
3+ sets; 8-10 min warm-ups; a 5-min cool-down. And his own words, 10 Dec 2026: *"I do want heart rates in that… know
what zone you're in"*, which REVERSES the lead's 5 Dec removal of zone wording from the coach and the plan (his, recorded
as his).

Evidence: `docs/audits/plan-audit-2026-12-10.md` (Auditor A1) and the numbers it names. Every fix must move
`measure:load-progression` or `measure:session-shape`; the before is run on `main` (f879cfc9) with A1's scripts.

Load prescription is safety-adjacent (CLAUDE.md): this plan comes before the build. The ceilings, the stated-kit
limits, the layoff easing, the pregnancy hold and the deload stay exactly as they are; nothing here can raise a weight
past `withWorkingLoadKg`'s clamp.

## Part 1: what the card shows after logging (L1-L8)

| # | Rule now | Rule after | Where |
|---|---|---|---|
| L1 | First session after a deload: `min(printed, deloadKg/0.7 + step)`. From block 2 the printed number is the standards estimate, so it resets every block. | From the **last loading session before the deload**: its best set taken to today's range (Epley, the carry rule the block offer already uses), plus one step when that session was done (no set short, not Hard). Never `min(printed)`; the printed number wins only when he kept up with it. Ceilings and the kit limit still clamp (`withWorkingLoadKg`). Card only: the printed plan keeps his 3 Dec "never past it". The program view's today row reads the same function (`useTodaysCardRows`). | `progression-engine.ts cardLoadFor`, `todays-card-weights.ts` (reads the pre-deload session) |
| L8 | An incomplete last session returns nothing; the card falls back to the printed number, with no word. | It holds: the lower of what he lifted and the printed number, with a line saying the last session stopped after N of M sets. | `progression-engine.ts getDoubleProgressionRecommendation` |
| keptUp | Raises to the plan's next number when the last session kept up. | Kept: following the plan when he kept up is correct. Judged with L5's own-range reading. | unchanged |
| L4 | An untyped tick logs the bottom of the range. | Logs the **top** of the prescribed range (the target the loading weeks aim at, and "the prescribed reps" the lead's list names over the bottom). The faint number in the box shows it, so what is logged is what he sees. Build-up rows and drops unchanged. Time and distance keep their first number. It REVERSES his earlier "bottom of the range" for a ticked working set, by his 11 Dec authorisation. | `SetGrid.tsx defaultRepsFor` via one function in `set-row.ts` |
| L5 | "Short" is judged against TODAY's range, before the Too easy check. | Each session is judged against the range **prescribed on its own date**; a raised range with the weight held is never a miss and never overrides Too easy. "Hit the top" reads the logged range too. | `progression-engine.ts` (a `rangeOn(date)` reader in the context), `todays-card-weights.ts` |
| L6 | The block offer reads the previous block's most recent session, which is always the deload. | Reads the last **loading** session of the previous block (deload and testing weeks read past). | `beat-target-offer.ts` |
| L7 | Week 2 = `min(e1RM to the top of the range at 0 in reserve, heaviest × 1.1)`; an unanswered set reads as 0 in reserve. | Priced at the loading weeks' **target of 2 in reserve** (top of the range + 2), from the testing sets' e1RM. The cap is 1.1 × heaviest for an unanswered set (0 in reserve stays the safe read) and 1.2 × heaviest where he answered "How was set 1?" (his own RIR). | `calibration-anchor.ts testingWeekEvidence` |
| L3 | One step when every set reaches the top; more only via Too easy or far past the top on every set. | Rulebook T7: every set at the top, not Hard → +1 step; any set 2+ past the top → 2 steps; **catch-up**: up to 2 steps for a lift's first 3 logged sessions, or when the sets say the weight is >15% under; **per-session cap** 10% lower-body compounds, 5% everything else (never below one step); **small-load rule**: where one step is >8% of the load, reps first (top + 2 on every set, then the step); **no catch-up** for a beginner, a beginner's or novice's spine-loaded lift, a lift on a joint on his injuries list, or the first session back (the layoff path already holds). Too easy's +10% find-your-weight is unchanged. Every change says why in one line. | `progression-engine.ts` |

## Part 2: the session

| # | Rule after | Where |
|---|---|---|
| 7 | A concurrent sport lowers recovery a notch only when it is hard: stated intensity ≥ 0.7, or a combat class more than twice a week. Two easy classes no longer cut volume. Low recovery gets the same time top-up as everyone, bounded by its own (lower) ceiling, and the scorer's "low recovery is never under-filled" exemption goes with it. **`time_ratio` scores before 11 Dec 2026 are not comparable.** | `concurrent-activity.ts`, `exercise-plan.ts computeDurationTopUp`, `quality-score.ts` |
| 8 | Accessories default to 3 sets (main lift 3-5, beginners 2-3; secondary compound 3-4). The duration top-up fills existing exercises to their cap before a new exercise is added. Exercise-count caps (resistance exercises) by length × level from rulebook T3. Time-cap cut order: shorter warm-up → accessory supersets → accessory rest to 60 s (heavy main-lift sets never under about 2 min) → accessory sets to 2 → drop whole accessories keeping pattern coverage; never the main lift. | `exercise-plan.ts`, `goal-policies.ts` |
| 9 | Warm-up RAMP, 5-10 min for a gym session, 3-5 for 20-30 min. Build-up sets only on the first lift of each movement pattern: about 40% × 6-8, 60% × 3-5, 80% × 1-3 (3 sets heavy, 2 moderate, 1 light); 0-1 feeler set on later lifts of that pattern; none for light accessories; no near-max single outside a testing day; no static stretching; a build-up set priced at 75 s. | `warmup.ts` |
| 10 | A 3-5 min cool-down in the Finish section: easy movement to bring the heart rate down after conditioning or a hard session; after lifting, 2-3 stretches of 30-60 s for the muscles worked, from the catalogue's mobility entries. Framed honestly ("for how it feels and range of motion"). On by default for beginners and from 60; off by default but one tap to show for everyone else. The first thing dropped when time is short. | `exercise-plan.ts`, `TodayPanel`, a new `cool-down.ts` |
| 11 | Heart-rate zones, an opt-in Profile setting (default off): heart-rate reserve (Karvonen) when 3-7 mornings of resting HR exist; max HR from an observed peak, else Tanaka 208 − 0.7 × age (never 220 − age), shown ± 10 bpm; always with the talk-test words; wrist readings in rounds and skipping marked "indicative". When on, a cardio session reads "Easy · zone 2 (about 128-142) · you can talk in full sentences"; effort words stay the default. Reuses the app's existing zone model. | `heart-zones.ts` (new), Profile, the cardio session hero |

## CSCS review (the five questions)

1. **Training effect.** Every progression change moves the working weight toward what the lifter can do at the target
   2 in reserve, which is the stimulus the plan was written for; nothing changes the target itself.
2. **What it takes away.** The deload's reset (a block's first two sessions spent catching up) and the 2-set
   accessories. Counted in the same runs: after-deload gaps, catch-up exposures, sets per row and session minutes.
3. **Fundamentals.** Pattern coverage is protected in the cut order; progressive overload is faster but capped (10%/5%)
   and refused for beginners' spinal lifts and flagged joints; recovery is still cut for genuinely hard sport.
4. **Floors and ceilings.** No ceiling is changed. The 2-set accessory floor stays the floor of the cut order. The
   scorer's exemption is removed with its coupling, and the report says the time score is not comparable.
5. **Scope.** No diagnosis or rehab; heart-rate zones are descriptive guides with a talk test, never a medical claim.

## Not changed, by decision

- The printed plan's "never past the standards estimate" (his 3 Dec ruling): the card moves, the plan does not.
- The deload's own 0.7 and the layoff bands.
- "Too easy" → find-your-weight +10% (a test, not a step).
