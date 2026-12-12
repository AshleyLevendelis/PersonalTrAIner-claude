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

## Results (measured 11 Dec 2026, before = `main` f879cfc with A1's scripts, after = this branch)

`measure:load-progression --grid` (gap = the card's weight over what he can lift at the target reserve; "light" < 0.80):

| | before | after |
|---|---|---|
| main lifts light after a deload | 74% | 0% |
| a ticker's main sessions light | 91% | 32% |
| a ticker's lifts that ever caught up | 13 of 98 | 98 of 98 |
| top-silent main sessions light | 70% | 32% |
| honest logger's main sessions light | 29% | 1% |
| block offers taken | 0 | 60 |
| accessory new at a block, first gap (L2) | 0.72 | 0.83 |
| top-easy accessory sessions light | 61% | 40% |
| top-silent accessory sessions light | 81% | 72% |
| honest accessory sessions light | 42% | 24% |
| week 2 main gap, top-easy (rpe 8) | 0.86 (1.03) | 0.83 (1.00) |

`measure:session-shape`, his own week (Tue-Sat, 60-90, intermediate, two Muay Thai classes at stated effort): rows at
2 sets 94% -> about 6%; sets a session 13 -> 15-18; warm-up 15.5 -> 11.5-12 minutes (2 minutes of overhead included).
Grid: 45-60 advanced accessory rows at 2 sets or fewer 32% -> 12%; a cool-down offered on 86% of full-gym days,
median 3.3 minutes. `measure:short-sessions`, 20-30: exercises a session 3.34 -> 3.47, none over the maximum.

## Named residues

- **20-30 sessions are still about 3.5 exercises, not 4-5**: the time cap runs before the pairing, so pairs that would
  have saved the time are formed on what is left. Re-ordering the two passes is the next step.
- **Low recovery at 45-60 trains the same sets**: the notch takes one exercise where the count cap binds, and at 45-60
  it rarely does (76 -> 76 sets a week); at 60-90 it is 101 -> 86, 90+ 143 -> 122. A floor of 2 sets for low recovery
  was tried and reverted: it put his own base week back to 15 of 19 rows at 2 sets.
- **Top-silent accessories stay light (72%)**: a lifter who never types and never answers the effort question gives
  the app nothing past the tick; the tick now logs the top, which is the most the card can read from it.
- **The bodyweight chase stops at 20** (or the plan's own top) on a lift that takes no added weight: a tick logging the
  top and the row widening to the target had a ticker climbing a rep a session (sim:users B2). Past 20, a harder
  variation is the coach's answer and the app has no card for it yet.

## The lead's review of 7132010 (11 Dec 2026): two hard stops, six silent defaults, the trim

Rulings are the lead's (CSCS). Everything fails SAFE: a value not known is read the cautious way.

- **H1, zones fail safe.** No zone line unless the profile read SUCCEEDED and holds no condition; a failed read, a
  missing row or a missing column is "not known", never "none" (`zoneBasis` takes the conditions as required, and only
  an array of none passes). Test 5h used `'pregnant'`; the stored code is `'pregnancy'`.
- **S3, one zone source.** Profile's table and the cardio card both read `useZoneBasis` (`src/hooks/useZoneBasis.ts`),
  the same three reads and the same function. A session peak counts only within 15 above the age estimate (and not
  more than 10 under it); with no age, only a level two sessions reached (the second-highest peak), at most 210.
- **H2, a first exposure priced from his other lifts** may sit above the printed number only for someone who may catch
  up (`catchUpBarred`): never a beginner, a joint on his injuries list (temporary ease-offs are laid over the profile
  before the card sees it), an injury in his own words ("Other"), pregnancy, or a level not known. For those the
  peers can only lower it and F8 holds (no more than the testing week's price), and the note no longer says "from
  your other lifts" when the testing price set it. The 28-week hold reaches a 'first' or 'related' result, held at the
  printed number (it has no "last time"). READING, named: "a flagged joint" is read per lift (a flagged knee bars a leg
  extension, not a bench), as the catch-up rule already read it; "Other" bars every lift.
- **H3, the block-start offer** is not raised from 28 weeks pregnant (with a known due date, as the weight hold), nor
  with no profile to read; one raised before and tapped after writes nothing.
- **S1, one lifter context** (`src/lib/lifter-context.ts`): the card, the session summary (it now reads the card's own
  builder, `cardCtxReader`) and a swapped-in lift (`mesocycle-edit.ts`, with the slot's sets for L8) all pass who is
  lifting; a missing level or injuries list means no catch-up.
- **S2, resume after a deload**: a session cut short before the deload holds (L8, its prescribed sets are read); a new
  range is carried by the estimated max but never past one session's ceiling (the review's +22%: 3 x 15 at 100 before a
  3-5 block had carried to 122.5, now 105 upper body, 110 a lower-body compound, 102.5 barred); the printed-number
  branch is held to the same ceiling and to a finished session.
- **S6, one definition of a session's move** (`outgrown.ts sessionRaiseCeilingKg`): 10% a lower-body compound, 5% else,
  one step when barred. The card, `outgrownWeightKg`, the resume, the set nudge and the testing week's anchor all use
  it. The set nudge's chain is held from the weight the SESSION started at (the card's number for set 1). COST, named:
  the testing week can no longer move week 2 more than 5% (upper body) or 10% (lower-body compound) over the heaviest
  tested weight, or one step for a beginner, so the 20% answered cap rarely binds now; a too-light week 2 is then
  corrected by the card's catch-up for those who may catch up.
- **S5, the testing week**: a set at exactly the testing range's top with no answer is read as a tick, "done as
  prescribed": it supports its own weight toward a week asking no more reps, and is never extrapolated as 0 in reserve
  (40 x 12 before a 6-8 week priced 42; now 40). The 20% cap needs answers and no Hard answer.
- **S4, sports**: one table (`src/lib/sport-demands.ts`) gives a sport's movement demands from its name for setup,
  Profile and the coach's card (the coach's own estimate kept beside the table's). A sport with no effort rating keeps
  the old count (two sessions a week or any combat class counts); the coach's card no longer stores a made-up 0.6. Stale
  comments in `concurrent-activity.ts`, `cardio-days.ts`, `quality-score.ts`, `setup-sports.ts` and `types.ts` fixed.
- **Small**: the cool-down reads "heavy" off the range's BOTTOM (the warm-up's `workIntensity`); the hip flexor stretch
  loads the hip, so "Hips & pelvis" leaves it out; pregnancy takes a standing version of a kneeling or floor stretch and
  every stretch to a mild stretch only (CSCS, mine: relaxin loosens the joints). The dose sheet's set-floor advice uses
  the floor generation gave the slot in a loading week (3 for an accessory past beginner).

## The QA walkers' findings (11 Dec 2026, after the lead's review)

Q1: (a) the finish card's next session is the next session's card; (b) "easy sets" only of sets answered Easy; (c) the
second lower day of an upper/lower week leads with the hinge ("Hinge & Legs", never a fallback day); (d) a swap keeps the
same movement first, and the hip machines are `isolation_hip`; (e) sim:users P4.

Q2: (B) Profile's schedule saves its day taps together and asks to rebuild once; (E) a testing-week lift with its working
sets logged drops "Find your weight", START HERE and the start hint; (F) a hypertrophy week's squat day trades its carry
for a chest press or a row ("Squat & Legs"; chest when chest places sit below back places past 1:1.25), a fat-loss week
carries on one day at most, a six-day upper/lower week alternates, and the scorer gains `short_hypertrophy_upper_starved`
and `carries_more_than_goal_needs`. CSCS review in BACKLOG (B4's entry).
