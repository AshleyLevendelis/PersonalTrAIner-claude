# How the blueprints enter the engine (1 Jan 2027, read by code, nothing run)

**Blueprint plan. Read by code only; nothing was run. Unless a file is named, lines are in `src/lib/exercise-plan.ts`.**

## 1. The seam

**Order today**
- `generateExercisePlan` (7834) filters the pool and picks the split (7946-7972). It then fills, trims and balances the base week (8005-8178).
- `generateMesocycle` (10517) calls `buildMesocycle` (10534). Per block it rotates names (10915) and sizes time (11105).
- Per week it rewrites sets, reps, rest and effort (11282), prices loads (about 11690-12060), then runs about 20 repairs (12260-12985).
- Each block ends with `settleWeeksVolume` (13129).

**Two entry points. The first alone fails, because 11282 rewrites the dose.**
- **A:** after available days are known, `blueprintWeek(profile, pool)` replaces 7966-8178.
- **B:** replace 10915-11171 with `blueprintBlock(block)`. At 11282-11600, take sets, reps, rest and effort from the slot. Loads then run unchanged.

**Keep**
- Hard stops: equipment, injury, rehab-only, pregnancy, easy-cardio, skill, older-beginner and first-block filters; bans; `pickRehabMovement`.
- Before the week: `withRestDay`, `liftingDaysFor`, `daysDroppedForRecovery`.
- Loads: `prescribeLoad`, `blockCarryKg`, assistance and added load, `ladderReps`, the never-drops floor (12320), `settleWeekLoads`, `reconcilePerSetLoads`, `holdGuessedClimb`, `shipCalibrationRamp`, the deload weight.
- Health: effort ceilings, `holdLatePregnancyWeek`, `holdLateWeekSets`, late swaps (10990), pelvic floor, `applyPathwayWeek`, `walksOnly`.
- Caps: `sessionSetCap`, applied by dropping bottom slots. `easeIntoTraining` and `easeFirstBlock`, as dose reductions.
- Cardio: `withRunDays`, `withCardioDays`, `withWorkoutTypes`, `withinHardDayBudget`, `withIntervalsKept`, `shortDaysInsideTime`.
- Tidying: `clearOrphanedSupersetLabels`, coach notes.

**Bypass now, delete at the end**
- Picking: `stageStyleFilter` (29 listed names lack the bodybuilding tag), `splitBesideCardio`, `goalTracksFor`, `getViableTrack`, `reorderTracksForClassDays`, `placeLegDaysForHardSport`, `selectExercisesForTrack`, `scoreCandidate`, `orderCandidates`, `dayOneVersionPicker`, `rotateVariation`, `substituteFloorClampedIsolation`, `buildSupersetPairs`.
- Time: `stageTimeCap`, `enforceDayDurationBudget`, `sizeBlockToRestBudget`, `computeDurationTopUp`, `trimWeekRestForBudget`, `trimShortSessionSets`, `applyDurationFiller`, `fillShortDays`, `yieldFillerTo`, `trimLowRecoveryWeek`.
- Balance:
  - `enforceSetHierarchy` (it would undo Priya's 4-set press over a 3-set squat)
  - `balanceWeeklyStructure`, `enforceWeeklyPatternBalance`
  - even week (12572), `balanceThigh`, light day (12676)
  - both push/pull repairs (12838, 12901)
  - same-exercises repair (13068)
  - `settleBlockVolume`, `keepFinisher`
  - the hamstring double draw (7832, 10517)
- Other: `assignConditioningNotes`, `progressConditioningWeek`, `applyTempoPrescription`, the rest-floor passes, `withBalanceWork` (now a slot).

`rebuildWarmup` keeps its ramps and injury filter; its drills come from the day type.

## 2. The data

One file, `session-blueprints.ts`: data only, about 400 lines.
- **Slot:** id, ordered names per kit, supported-first order, `orElse` slot.
- **Day type:** label, pulse, drills, ordered places. A place is a slot, tier, essential flag, pair letter, goal/level condition, and "start at name n".
- **Split:** keyed by days, goal and level.
- **Dose:** tier by goal by level by block, with exact set counts.
- **Cardio line** per goal. **Window** to slot count.

**Resolving a slot**
1. Allowed names = `getConstrainedPool(..., {skipStyle: true, block})` (7470).
2. Use supported-first order for a beginner, age 60+, or a sore back. Use the paired order if the place is paired.
3. Skip names already on that day. A second day starts one name on, unless the place says "same".
4. Skip a bodyweight move they cannot do (section 4).
5. Main lifts use one index all plan. Accessories move on one name per block.
6. Empty list: try `orElse` once, otherwise leave the slot out and record `{slot, reason}` for the card. A day with no essentials changes type. Nothing else ever fills a gap.

**Stored:** two optional fields, `slot` on the exercise and `day_type` on the day. Saved plans without them stay on the old road, so the row decides, not the switch.

## 3. The other roads

One helper, `slotAlternatives(row, day, profile, exclusions)`, used only when the row has a slot.

| Road | Smallest change |
|---|---|
| Swap, ban | `getReplacementCandidates` (mesocycle-edit.ts:61) puts the slot's list first. `pickAutomaticReplacement` (:279) takes its first name or drops the slot |
| Injury, kit, ease-off | Already go through that picker (plan-adaptations.ts:265). Undo restores the stored row |
| Add | `getAdditionCandidates` (exercise-add-candidates.ts:181) offers the day's dropped slots first. His own addition has no slot and is never rebalanced |
| Remove | No refill |
| Move | Unchanged |
| Shorten | `shortenDayTo` (9744): drop from the bottom, essentials last, rests untouched |
| `settleWeek` (settle-week.ts:75) | For slotted weeks skip `enforceSetHierarchy` and `settleWeekBalance`. Keep loads, warm-up, formats, hard days |
| Day rebuild, class session | session-rebuild.ts:113 refills from `day_type`. session-kind.ts:319 stays for sessions he asks for |
| Rebuild, plan update | `keepHisLifts` (keep-his-lifts.ts:243) matches by slot; on old plans, map name to slot. `settleRebuiltVolume` (9590) keeps only caps, easing and the pregnancy hold |
| Block rotation | Replaced at B |

## 4. Weights faults

**Bodyweight reps**
- Cause: reps come only from the phase range (about 11580). `tooHardYet` (first-block.ts:114) returns false for most trained lifters. Only dips and explosive push-ups are checked against strength (:104).
- Fix: one capacity function from `estimatedMaxOfBodyweight` (load-prescription.ts:574) and `BODY_LIFT_OF_BAR` (:3331). It caps reps, or moves to the next name.
- Check: Nadia works out at 0.6 x 1.6 = 0.96 of body weight, so no pull-ups.

**Related lifts disagree**
- Cause: a staying lift carries its own discounted history (`blockCarryKg`), while a lift arriving later is priced largely from the table.
- The one-leg deadlift shares the two-leg category (load-prescription.ts:745) with no `price_fraction`.
- Fix: one strength factor per family (history against table) applied to every newcomer, plus that fraction.

**Advanced at novice weights**
- Cause: the testing week reads Advanced as Intermediate (:2274), takes 0.85 of it (:1791), climbs a step a week, then gains 1% a block (10470). Unlogged, he never reaches his own row.
- Fix: keep the testing week, and close half the gap to his own row at each new block. **This narrows the 21 December safety ruling, so it needs sign-off.**

**Half an empty bar**
- Cause: rungs are stored as raw percentages (warmup.ts:435). The app's card already floors them (session-derive.ts:353), so this is mostly the printed review sheet.
- Fix: drop rungs below the bar in `buildRampSetsFor`, give carries none, and print through `formatRampSets`.

## 5. Tests

About 155 of the test files generate plans. Expected good failures:
- **Scoring and split:** chosen-not-shuffled, style-does-not-starve, band-slots, day-purpose, shoulders-day, movement-families, lower-mains-alternate.
- **Volume and balance:** weekly-volume, muscle-balance, push-pull-score, pattern-floor, paired-fixes, warmup-swap-balance.
- **Time and filler:** session-length, filler-yields, thin-day, block-rest-sizing, low-recovery-trim, session-shape-rules.
- **Dose:** rest-floors, block-phases, tempo, rep-ceiling, and quality-score totals.
- **Edit roads:** rebuild-keeps-lifts, edit-tradeoff, session-rebuild.

**Must stay green:** injury, pregnancy, GP hold, bans, kit, load ceilings, testing week, deload, trained days, round trips.

**Replacement, one file:** every row's name is on its slot's list; sets, reps, rest and effort equal the dose; order equals the day type; every gap has a reason; minutes fit the window; must-haves hold; re-running gives the same plan; a no-op edit changes nothing. Run on the eight people plus a grid of kit, injury, level and days.

## 6. Build order

One switch, `PLAN_SOURCE`, default scored.
1. **Within a day:** the data file, resolver and a print script. Print the eight people's week 3 without loads in the weeks.md layout, and blind-mark it. No app code changes.
2. Entry points A and B behind the switch. Mark weeks 3, 7 and 11 with loads.
3. Weights fixes, each its own merge. Bodyweight and lead-ins first; they help today's plans too.
4. Edit roads: `settleWeek`, swap/ban, shorten, rebuild/update, then the rest.
5. Thirty new people covering injuries, pregnancy, 60+, home and no kit. Pass: mean 9, nobody under 8, no safety fault.
6. Switch on for new plans and raise `PLAN_ENGINE_VERSION` (plan-version.ts:43). Offer it to saved plans only after step 4 passes.
7. Delete the bypass list, `TRACKS`, `STYLE_CONFIGS`, the split tables, block-volume.ts and the old tests. Edits to old saved plans need a fallback until they are rebuilt.

**Risks**
- 62 files mention `.focus`; `isLegDay` and its relatives must read `day_type`.
- Load history is indexed by day and row position (11112), so a day's list must not change inside a block.
- Runners, enjoyed formats, "starting out", and 1 or 7 days are not in the sheet. Leave them scored until written.

## Problems in blueprints.md

My tag check read the catalogue, not the engine. Every exercise name exists.

**Impossible**
- **Sore-back hinge:** `Cable Pull-Through` is excluded for a lower back, as are all four full-gym hinges. Alan's Wednesday as written breaks the app's rule. Use THRUST plus CURL; do not loosen the tag.
- **Dumbbells only has no bench:** THRUST, V-PULL and CHEST-ISO are empty. Use bands and bridges. `Step-Ups` need a box that neither home nor dumbbell kit has.
- **Bodyweight has no backpack or bar:** V-PULL, SIDE DELT, BICEPS and CARRY are empty.
- **Sore shoulder, full gym:** H-PRESS, INCLINE, CHEST-ISO, SIDE DELT and V-PULL are empty. Sore knee: SINGLE-LEG is empty. These need `orElse` entries.
- `Nordic Hamstring Curl` is gated to advanced, not intermediate.
- Swings, slams, jumps, `Band Face Pulls`, `Band Pull-Aparts`, `Prone Y-T Raises` and the balance hold are warm-up tier. They get two light sets (4328) unless the slot overrides it.

**Ambiguous**
- "First name wins" does not reproduce the marked weeks: Priya has dumbbell bench and cable row, not the first names. A paired order is needed.
- "3-4 sets" has no rule for choosing, and "most supported" has no ranking.
- The app's windows are 60-90 and 90+, not 60-75 and 75-90.
- The app's home gym assumes a bar and rack unless told otherwise; the sheet assumes ticks.
- "Curl never rotated out" conflicts with CURL alternating with SINGLE-LEG.
- A beginner's four-day week starting on B next week breaks fixed days within a block. Alternate by block.
- "Second day takes a different name" fails on one-name lists.
- A person who chose a body-part or push/pull/legs split is not covered. **The owner needs to decide.**

### Critical Files for Implementation
- src/lib/exercise-plan.ts
- src/lib/load-prescription.ts
- src/lib/settle-week.ts
- src/lib/mesocycle-edit.ts
- src/lib/keep-his-lifts.ts