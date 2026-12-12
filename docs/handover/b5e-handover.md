# Builder B5e handover, 12 Dec 2026: the lead's review of batch 2 (F1-F8 and the deload-anchor input) done

Branch `claude/b5-batch2` (origin/main merged in first). BACKLOG "BUILDER B5e" has the detail.

- F1: `layoff.ts slotLastDate` + `todays-card-weights.ts mainSlotLastDate`: a lift's gap is its main slot's (the lift or
  its close variations). `test:progression-rules` §12.
- F7: `keep-his-lifts.ts` main slot follows the fresh plan's base-or-variation on HIS base lift (`scheduledBaseOf`).
  `test:plan-update` 8b.
- F6: `hard-days.ts isHardPlanDay` / `plansWithinHardDayBudget`; conditioning-week reads it; budget runs in settle-week,
  `executeCardioSession` (`appSuggested` -> `app_suggested`) and the rebuild splice. `test:hard-days` [6]-[7].
- F8: `generateMesocycle` re-dates a new pregnant plan from the finished week 1's start. `test:block-swap-reach` §6.
- F2: `find_weight_price` on a find-your-weight priced slot; the hold skips it; a lifted weight clears it. §5b.
- F3: `ceiling-reconcile.ts weeksChangedBy` saves every changed week. `test:ceiling-reconcile` §6.
- F4/F5: hard-days gate widened (cardio shapes, levels/recovery/kit/effort); consistency gate proves novice blocks 3-4.
- Minor: a swap's deload anchor reads the week's printed number for the lift. `test:progression-rules` 11j.

Checks: derived sweep (204 + bundle, no-dead-code, functions-parse) and `test:quality` green. Bundle budgets raised by 3 kB
over measured. Deploys: frontend only. Not done: D (not this builder's).
