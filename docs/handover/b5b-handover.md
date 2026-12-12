# Builder B5b handover, 12 Dec 2026: the lead's second review (R1-R5), then D

For the next builder. Read CLAUDE.md first (the CSCS review, mutation-testing, "a fixture may choose the input, never
assemble the output"), then this. B5b handed over here at about 250k context (lean pace).

## FIRST: the lead's re-review of ae16cfa (12 Dec 2026), on `claude/b5-batch1`, before more batch 2 work

1a, 1b, 3c/3d are confirmed. The minor item (re-read zones when the profile arrives or the phone comes back online) is
DONE (047e7b4). Still to do, each with a binding, mutation-tested check; message the lead (`send_message` "@parent" from
the lead's own session, or the session that created you) with the tip, then rebase batch 2 again:

- **R1 (MUST)** `buildReplacementSlot`'s date guess (`replacementWeekDate`, mesocycle-edit.ts: today + (week_number-1)
  weeks) is wrong mid-plan: at plan week 10 and 20 weeks pregnant a ban reads week 10 as 29 weeks and holds. Each week's
  real date comes from the PLAN START, the way generation and the card read it (the plan-week reader / `snapPlanStart`;
  `planDaysForDate` and `isTestingWeekDate` show the reading). Every caller: the ban (mesocycle-edit), plan-adaptations
  (x2), plan-adaptations-store, ceiling-reconcile, keep-his-lifts (x3), session-rebuild, session-kind. ONE answer to "is
  this week late". Most callers hold the mesocycle and the profile, but not `planCreatedAt`: thread it, or pass a week ->
  date function.
- **R2 (MUST)** `recomputeLoad`'s `holdAtLifted` uses `rec.lastWeightKg`, which after a deload is the deload's weight.
  Use the card's anchor, `deloadHoldAnchorKg` (todays-card-weights.ts), ONE function: it needs to know the last session
  was in a deload week (the plan-week reader again, so R1's date work serves this too) and the last loading session
  before it (`lastLoadingBefore` in todays-card-weights.ts).
- **R3 (MUST)** the "never above the loading week before it" clamp runs only on the swap (the only caller passing
  `previousLoadingWeek`); the ban, ease-off, rebuild and ceiling change price each week alone. The lead offers two shapes:
  build weeks in order everywhere, or MOVE THE HOLD TO ONE PASS OVER THE FINISHED WEEKS. Recommended: the pass
  (`holdLatePregnancyWeeks(mesocycle, profile, weekDate, heldAnchor)`): for each week from 28 weeks (R1's date), not a
  deload, each slot's working load is at most the same slot's load in the loading week before it and at most the held
  anchor (R2); a deload stays 70% of the last loading week. Run it at the end of every road that writes replacements
  (the shared tail `settle-week.ts` is the place every in-place edit already passes; check that every road above reaches
  it, and call the pass where one does not). Then `buildReplacementSlot`'s own clamp and `holdAtLifted` become the pass's
  job: remove the duplicates once the pass holds (CLAUDE.md: two mechanisms for one property, measure which works).
  `test:block-swap-reach` section 4 has the logged-history fake to extend (swap, ban, direct build); add a mid-plan case
  (week 10, 20 weeks pregnant: NOT held) for R1 and a deload-then-swap case for R2.
- **R4 (MUST)** `priceAddedLift` (mesocycle-edit.ts ~538) has no hold: the add card quotes 22.5 kg while the card holds
  at 20 from 28 weeks. Hold it through the same answer (today's date is known: the add is for today or a named day).
- **R5 (MUST)** Too easy wording is still false in two places.
  (a) From 28 weeks pregnant the card's hold returns the weight to last time, yet `effortLine('easy', 'step')` says "Next
  time goes up one step", and progression-options (src and _shared, the tellEffort how and the next_goes_up line),
  stall-words (`easyThen`), app-decisions (the barred line ~178) and plan-promise (~196) promise a step. Add a fourth
  move, `'hold'` (from 28 weeks pregnant: the weight holds), to `tooEasyMove` (progression-engine.ts) on the profile's
  date (`lateInPregnancy`), and have every sentence say it ("From 28 weeks your weights hold, so it stays at this weight."
  for the card line; the why-sheet and plan-promise lines name the hold). The `EasyMove` unions live in three files
  (progression-engine, progression-options, stall-words: the last two have NO IMPORTS and are synced to _shared by
  `npm run sync:shared`); the days-ahead pattern's `easy` and BOTH coach-moments parsers (src and
  supabase/functions/_shared, a hand-kept copy) must accept 'hold'.
  (b) `cardLoadFor`'s kept-up branch (progression-engine.ts ~919-924) replaces a reps-first answer (weight held,
  `repsTarget`) with the plan's printed number when a step is 8-12% of the weight. The reps-first answer must win
  (carry `repsTarget` and the held weight through that branch), or the line must not promise reps first. `test:lift-effort`
  B5h is the place; add a case where the printed number is one step above (so the kept-up branch binds).

## Then batch 2 and D

## Where things stand (batch 2 and D)

- **Batch 2** (`claude/b5-batch2`, tip 0eb925d or later): rebased on batch 1 at ae16cfa (BACKLOG conflict: both entries
  kept). `test:advanced-lifter` is re-anchored (chin-ups, the variation, keep the belt; measured: 10 kg belted in the
  hypertrophy blocks). It must be rebased AGAIN after R1-R5 land. Its derived gates (169, list:
  `git diff --name-only claude/b5-batch1..claude/b5-batch2`, the readers of each changed src file, plus bundle,
  no-dead-code, functions-parse) and `test:quality` were running at handover; if the BACKLOG has no "batch 2 gates"
  result, re-run them. CLAUDE.md lines for batch 2's A, B, C are NOT written yet (under the "Builder B5, 12 Dec 2026"
  section; some gates read CLAUDE.md: `grep -ln CLAUDE.md scripts/test-*.ts`, re-run them after). The handover's older
  note `docs/handover/b5-batch2-handover.md` (on batch 2) has A-C's detail and named-not-done items.
- **D: NOT STARTED. BUILD ALL OF IT, items 1-7.** Ashley ruled on item 5 on 12 Dec 2026 (relayed by the lead), in his
  words **"Go with the build-up in the session"** (option A, over keeping the offer). It REVERSES his 10 Oct "Offer it"
  for MAIN lifts: a block start (and a new variation, batch 2 C) re-calibrates with a short ramp to the target set from
  the carried estimate, and the block-start offer goes for main lifts (accessories keep it). Record it in CLAUDE.md (mark
  the 10 Oct "Offer it" line under "His rulings of 10 Oct 2026" reversed for main lifts, with his words and the date) and
  in BACKLOG. Order unchanged: R1-R5 first. Ramp wording all in ONE place, the
  phrasebook (`coach-voice.ts`), plain words, so a change after he sees screenshots is cheap.

## The code D touches (traced 12 Dec 2026)

- **The testing week**: `exercise-plan.ts` ~9475 (`isCalibrationWeek = weekCounter === 1 && !canSkipCalibration`).
  Its discount: `load-prescription.ts` `testingWeekFactor` (~1576), applied at ~2302 when `isCalibrationWeek && !fromKnownWeight`.
  Item 1 removes that discount for each day's MAIN lift only (one per primary pattern per day); accessories keep it.
- **The 3 Dec "never past the estimate" clamp**: the unverified ramp at `load-prescription.ts` ~2324
  (`unverifiedPreviousLoadingWeekKg`, `rampArrived`). Item 4 lifts it only for a lift with a calibrated estimated max.
- **The build-up ladder**: `warmup.ts` `rampSchemeFor` / `RAMP_BY_INTENSITY` (40/60/80 heavy, 40/65 moderate, 50 light;
  a beginner two rungs) and `buildWarmup` (first lift of a pattern full, later ones a feeler; short session at most two
  rungs, `SHORT_SESSION_WARMUP_SECONDS`). The calibration ramp is a different scheme for the main lift in the testing
  week: 8 light, then about 25% steps with reps falling, to the TARGET set (set 1) at 2-3 in reserve, 4-6 sets total.
  Keep it a PURE planner (`calibrationRampFor(estimateKg, reps, experience, entry)`), called by `buildWarmup` for the
  main lift when the week is a testing week; the gates call it. Beginners: two rungs, the empty bar first on a barbell lift.
  Short sessions (item 6): no extra rungs; set 1 is the calibration.
- **The card's probe**: `SetGrid.tsx` ~1264-1284 ("How was set N at X kg?" Easy / About right / Hard) moves the next
  set; it stays as it is and is asked on the target set.
- **The read-back**: `calibration-anchor.ts` `testingWeekEvidence` (~106: Epley with the reps left, carried to next
  week's top at 2 in reserve, capped 1.1x / 1.2x and one session's ceiling) rewrites block 1 only. Item 3 is ONE function
  that turns a logged target set + its answer into an estimated max (reuse this arithmetic, do not copy it).
- **Item 4, the printed plan follows**: every later printed week prices a calibrated lift from that estimated max at its
  week's reps and effort (not the standards table), capped per week by `sessionRaiseCeilingKg` (outgrown.ts: 10% lower-body
  compound, 5% else) from the week before, and by the kit ceilings. Unlogged lifts keep the 3 Dec rule. Where it lands:
  `planCalibrationAnchors` / `applyCalibrationAnchors` (calibration-anchor.ts ~304/485) already rewrite block 1 from the
  testing week; extend their reach past block 1 for main lifts with a ramp-calibrated max.
- **Item 7, never for**: a deload, a first session back (layoff band not 'none'), from 28 weeks pregnant
  (`lateInPregnancy`), a lift on a flagged joint (`flaggedJointLoadFactor` / `catchUpBarred`), a lift with a known weight
  he gave (`fromKnownWeight`). Those keep today's testing week.

## Gates D needs (each mutation-tested; a fixture binds)

A pure-planner gate (ramp sets per experience and intensity, the target set's reps, 4-6 sets, never a maximal single,
beginner two rungs, short session none extra); generation: the testing week's main lift is priced at the estimate (no
0.55-0.85) while an accessory still has the discount (contrast); item 7's exclusions each with a contrast; item 4 with a
FAKE LOG (a calibrated max lifts later printed weeks past the standards estimate, capped per week; an unlogged lift does
not move); a `verify:` driver for week 1's card (the ramp rows, "aim for about X"). Re-run every testing-week gate
(`grep -ln "isCalibrationWeek\|testing week" scripts/test-*.ts`), `test:quality` (it changes printed weights: on-plan
load figures before D are not comparable, say so in BACKLOG and CLAUDE.md), the tour and the why-sheet (new entry).

## Costs to report

A week-1 main-lift session gets about 2-4 minutes longer; the copy for "testing week" (tour, coach map, why-sheet)
changes. Deploys: `chat-gemini` for the why-sheet; frontend on merge.

## Tools

- `/tmp/claude-0/s/778969476518/scratchpad/mut.py FILE OLD NEW CMD` applies one mutation, runs CMD, restores (also on a
  kill); prints the checks that ran and failed. Check `git status` after any interrupted run. Scratchpad files do not
  survive the container.
- `rungates.sh DIR LIST LOG` runs `scripts/test-<name>.ts` for each name in LIST. Never edit the tree a run is reading:
  use a `git worktree` (symlink node_modules) for parallel work.
