# Handover: the paired mark's fixes (28 Dec 2026)

Branch `claude/plans-paired-fixes`, from main 559b40fa. BACKLOG's top entry says what was built (items 1 to 6 and 9). This is for whoever works on it next.

## Done since (items 7 and 8; test:paired-fixes sections 7 and 8, nine breaks caught)
- **7.** Cause: a change of days put a back day's lifts into a full-body day tier for tier (keep-his-lifts.ts), so rows took the squat's, the press's and the lunge's places; and two or three new days could all read the same old one. New plans were level already, but short of hamstrings: balanceWeeklyStructure swaps one lunge for a curl or a light hinge.
- **8.** Cause: the strength table is right (within a kilo or two of the published figures quoted in load-prescription.ts); the testing week's discount, the rounding and a block carry that kept the discount were not. The first weight is now the estimate rounded down on small loads, one bell from the floor is half a light lifter's deadlift, a small lift takes a real step at a new block, and a compound never inherits the weight of small work that stood in its slot.
  Left: curls, raises and kickbacks stay at 2 kg a hand for a small novice woman (the isolation shares of the bench); one block in twelve plans still loses its lighter hinge to a hip thrust.

## The review of d4b175f6: DONE (28 Dec 2026), with items 10 and 11. BACKLOG's top entry says what and why; this is where it lives.
- **Due date.** `due-date-rest.ts` draws (rested days are `drawn_rest`), App's `shownPlan` is the only caller, `mesocycle-shape.ts toRow` throws on a drawn week, `session-ref.ts editTarget` refuses an edit aimed past the date. **`mesocycle` is what an edit takes, `shownPlan` is what a screen reads**: a new reader on Exercise or in the chat takes `shownPlan`, a new edit, save, comparison or Undo takes `mesocycle` (check 5l fails otherwise). `plan-pause.ts pausedCardOn` is asked before rest and recovery.
- **Start-up chain.** `startupStage` in App: every open's plan writer goes into `startupWrites`; then the safety fix, then the first session back, one week, on the plan as it stands. Two guards, either enough alone: the order, and the write working on the live plan and saving one week.
- **The eased session.** `eased-log.ts` is the one place; `back_from` on the row holds what the card would have asked for the planned set. From 28 weeks pregnant nothing is converted.
- **The two weeks after** (`come-back-plan.ts planEasingBack`): from the session after the first one. The lead's words were "the second week back"; said in BACKLOG why it starts sooner.
- **Set cap on edits**: `settleWeekBalance` gives back only what the balance pass itself added.
- **A health tick and a logged lift**: `health-logged-price.ts`, the last six weeks' sets (`training-base.ts loggedMaxFrom`). A weight he only typed, with no set behind it, falls to the careful estimate on a rebuild, as on the live app: the lead's to rule on.
- **First pulls**: `load-prescription.ts stackPullFactor`. It raises the ESTIMATE, because 15 kg was over the old one for a 60 kg woman of 70 (10 kg).

Checked on the final code: tsc; `test:audit`; 491 gates (every one that reads a file changed since 559b40fa, `test:nobody-worse` and `test:weekly-volume` among them) but `test:quality`, `test:meal-quality`, `test:llm-review` and `test:schema-parity`; the drivers due-date-rest, due-date-rebuild, pregnancy-audit, app-boot, shorten-today, layoff, planned-rounds, cardio-days, watch-sets, gp-hold, moved-session.

Named limits: Home's due-date card has no "start again" button (as on the live app; Exercise has it). One lift on one invented person (short of the reps every session) stands a plate under the ordinary return in week 13. Curls, raises and kickbacks stay at 2 kg a hand for a small novice woman. One block in twelve plans still loses its lighter hinge to a hip thrust.

## The second review (of 90e4f674): DONE. BACKLOG's top entry says what and why; this is where it lives.
- (Start-up writers: replaced by the queue, next section.)
- **The return**: `back-sessions.ts trainedBacks` finds it, `todays-card-weights.ts backsInLog` keeps the answer for card, summary, forecast and coach, `eased-log.ts` reads it. `lightened_from.on` is the date he trained when that is not the plan day's own. Reads the last 1,000 sets once (`set-log-store.ts getTrainingRows`); where that read fails, the marks answer alone.
- **`drawn_without`** rides on the first day of a freshly drawn base week only; `generateMesocycle` weighs it and no plan carries it.
- **`guessed-climb.ts`** runs last in `buildMesocycle`, before the week's note. It never runs on an edit.
- Limits: opened with no signal nothing is written, so that day's card shows the printed sets at the eased weight; the log still reads it right afterwards. Once a set is logged nothing is written either.

## The third review (of 4110e9d4): DONE. BACKLOG's top entry says what and why; this is where it lives.
- **EVERY WRITE TO THE PLAN GOES THROUGH `plan-live.ts`; `mesocycle-persistence.ts sendToStore` is the only code that touches the table.** `test:plan-queue` section 6 fails on another road.
  - The APP'S OWN write: `writeForApp(id, given, async plan => ({ next, value }) or null)`. Work only from the `plan` it hands you. Mark, stamp or say something only when `landed`.
  - HIS edit: `onLatestPlan(id, given, plan => ...)` round the whole edit, and its save says `from: plan`. The function may run up to three times, so whatever is not the plan (a preference, a profile field) must be safe to write twice or sit outside it. A row he pointed at: `rowNow`.
  - A controller built from the plan (update, smart blocks, readiness): `onNewestPlan`. An Undo: `takeBack`.
  - App draws `onPlanInHand` and nothing else; `drawPlan` in App is that plan. A plan nobody holds (a test, a harness page) is saved as given.
- **The return**: `todays-card-weights.ts readsOffRows` answers a past day's card off the rows already read; `back-sessions.ts` hands each return the ones before it. `eased-log.ts fellShort`.
- **Logged lifts and the climb rule**: `generateMesocycle`'s last argument, and `training-base.ts loggedMaxOf`.
- **Drivers to run on the merged code** (all passed on 28 Dec, before main was merged in): edit-at-startup, due-date-rebuild, due-date-rest, app-boot, layoff, moved-session, gym-offline, session-edit, reforecast-line, plan-update, calibration-ramp, lift-effort, watch-sets, exercise-add, smart-blocks, pregnancy-audit, shorten-today, edit-undo, ban-running-session, remove-added-session, readiness, kit-ticks, workout-scenarios, workout-scenarios-chat; and, for main's day changes beside the queue, session-move, what-happened, chat-freedom. `edit-at-startup` takes `ONLY=2` and `RUN=<words of one run>`.
- Limits: no answer in 6 seconds counts as failed; two phones are not covered; a late log that closes the gap takes the return away.

## The queue's review (of 5036c167, 1 Jan 2027): DONE. BACKLOG's top entry says what and why; this is where it lives.
- **Who an app write is for**: App calls `holdPerson` (profile, pool, bans) in a layout effect. `writeForApp(id, given, asked, async (plan, who) => ...)`: work from `who`, never from the profile in scope (`test:plan-queue` 6f fails otherwise); `asked` is only the fallback where App holds nobody. `onNewestPlan` hands `(plan, who)` to its maker. What counts as "changed since" is `standing` (the person, today's first set or start); what ends a write is `halts` (red flag, GP hold).
- **Days trained since a context was read**: `PlanEditContext.again`, asked through `contextNow`. A context a test makes has none and stands as given.
- **What is sent** is `asOf(id, job)`: the plan in hand without his later changes still waiting. **What is on the phone** after a failure is written from the plan in hand; `owed` is what has not landed.
- **Kept edits**: `holdPlan` lays what is on the phone over the first plan of a visit (the boot copy is written later than the edit). `sendWeeks` sends only what is still waiting. His `keepOffline` edit answers 'kept' after `SAVE_WAIT_MS` and stays in the queue.
- **Which day is today's**: `daily-tracking.ts dayMarkStamp` counts every day mark written from this phone; a new writer of a day's mark returns through `marked`.
- **Waits**: `SAVE_WAIT_MS` plus `sendingMs(rows)`; `inTime` is round both requests. `startup-step.ts noLongerThan` bounds the start-up chain.
- **Logged at all**: `training-base.ts hasLogged`, from `loggedLifts`. `loggedMaxOf` stays for the health-tick price only.
- **Drivers** (all passed on the code of the re-review, 1 Jan 2027; run them again after a merge of main): all in the third review's list above, and for the screens touched since, exercise-add, session-edit, edit-undo, remove-added-session, exercise-week, tradeoff, hurts, adaptation-line, chat-freedom.
- Limits: a day MOVED while an app write is being worked out is seen only by the two that read their context again (weights over a stated limit, an ease-off ending). A save whose answer was lost is put right by three more tries (`sendAgain`), then not until that week is next saved.

## Not done
- **1 on saved plans.** A plan already saved for someone with high blood pressure, a heart condition or diabetes keeps its heavier unlogged weights until "Update my plan". It fits SAFETY_FIX_VERSIONS (weights only, only lighter, never one lifted or chosen), as version 9's carry does (`plan-update.ts` carryRepriced, `repriced-lifts.ts`). DRAFT sentence, not
  approved: "Your main lifts were made lighter so you finish each set with three or four reps left." Version 11 is an ordinary offer until then.

## Next batch (nothing built), and what was learnt
- **Sport jumps**: `jump-gates.ts` is the hard list; with the lower back now on every jump, a sore back is ruled out by the catalogue as well.
- **Cardio across blocks**: minutes come from `cardio-days.ts` per week in block, not per block. `withIntervalsKept` (hard-days.ts) moves an eased day's rounds to a leg day, so growth belongs upstream of it.
- **Body-part splits for novices**: `getSplitForDays`. **No-kit progressions**: `first-block.ts` ladders.

## Tools
`scripts/test-paired-fixes.ts` (`ONLY=3` runs one section, `TREE=` runs an older checkout). The assessors' printer pointed at any tree: `scratchpad/pf-tool/p.sh <tree> <people> <seed> [action]`; `all.sh <tree> <outdir>` prints every person and change. It draws the plan as generated, so the due-date rest (App's) does not show in it.
