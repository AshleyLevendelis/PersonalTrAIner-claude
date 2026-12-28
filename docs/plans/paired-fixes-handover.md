# Handover: the paired mark's fixes, after the first batch (28 Dec 2026)

Branch `claude/plans-paired-fixes`, from main 559b40fa. BACKLOG's top entry says what was built (items 1 to 6 and 9). This is for whoever does the rest.

## Not done
- **7. The two-day full-body week leans to pulling** (back 16 to 22 sets against chest 4 to 8, hamstrings 0 to 4). Not traced. Start at `twoDaysOnceSplit` and `balanceWeeklyStructure` (template), then `settleBlockVolume`: the owner's bands let back reach 1.5 times
  chest, and a pull is added on press days. The rule wanted: each day a squat or a hinge, a push and a pull; push and pull inside the existing balance; six or more hamstring sets where the pool allows. Reproduce: Al in `scratchpad/pf-ppl/a.json` with `act_days.json`, weeks 5 and 9.
- **8. Token loads** (Hana 2 to 4 kg a hand, Bea 5 kg machines, Edna's 4 kg deadlift). Not traced in full. The pieces: the testing week's discount (`testingWeekFactor`, 0.55 a beginner, 0.70 a novice) with its floors for a held squat and a hand-weight row or hinge only (`testingWeekLeastKg`: no floor for a
  press, none from 60 or on a flagged joint), then `blockCarryKg` / `standInStepKg` (one step a block, beginners' compounds only) and the 8% small-load rule that buys reps instead. Never for anyone whose estimate is a ceiling. The pregnancy, health and flagged-joint rules must win.
- **1 on saved plans.** A plan already saved for someone with high blood pressure, a heart condition or diabetes keeps its heavier unlogged weights until "Update my plan". It fits SAFETY_FIX_VERSIONS (weights only, only lighter, never one lifted or chosen), as version 9's carry does (`plan-update.ts` carryRepriced, `repriced-lifts.ts`). DRAFT sentence, not
  approved: "Your main lifts were made lighter so you finish each set with three or four reps left." Version 11 is an ordinary offer until then.
- **The two weeks after a return**: only the first session back is smaller. `returnSetsFactor` (65% the first week, 85% the second) still has no caller.

## Next batch (nothing built), and what was learnt
- **Sport jumps**: `jump-gates.ts` is the hard list; with the lower back now on every jump, a sore back is ruled out by the catalogue as well.
- **Cardio across blocks**: minutes come from `cardio-days.ts` per week in block, not per block. `withIntervalsKept` (hard-days.ts) moves an eased day's rounds to a leg day, so growth belongs upstream of it.
- **Body-part splits for novices**: `getSplitForDays`. **No-kit progressions**: `first-block.ts` ladders.

## Tools
`scripts/test-paired-fixes.ts` (`ONLY=3` runs one section, `TREE=` runs an older checkout). The assessors' printer pointed at any tree: `scratchpad/pf-tool/p.sh <tree> <people> <seed> [action]`; `all.sh <tree> <outdir>` prints every person and change. It draws the plan as generated, so the due-date rest (App's) does not show in it.
