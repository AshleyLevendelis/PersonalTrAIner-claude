# Handover: U5's branch after the lead's second review (12 Dec 2026)

Branch `claude/builder-u5-update-plan`, tip `7b100a8` plus this handover commit. main was `7ba0fcf` at the last merge.
The previous builder (U5) stopped here because its context was past the lead's limit. Read CLAUDE.md first, then
BACKLOG.md's top entry ("THE LEAD'S REVIEW OF bec6c52"), then this file.

## Constraints (unchanged)

- Push only to `claude/builder-u5-update-plan`. Never deploy, migrate or touch production. No model names in the repo.
- B4 owns these files; do not edit them: `ProfileScreen.tsx`, `exercise-plan.ts`, `warmup.ts`, `set-row.ts`,
  `progression-engine.ts`, `quality-score.ts`, and `exercise/` TodayPanel, SetGrid, PlannedSessionHero, FinisherRow,
  CardioZoneLine.
  - Exception: the lead allowed `min` and `max` on the due-date input (done).
  - Entries in `supabase/functions/_shared/app-decisions.ts` go at the END.
- Import-only, never edit: `beat-target-offer`, `block-review`, `calibration-anchor`, `concurrent-activity`,
  `cool-down`, `heart-zones`, `progression-options`, `todays-card-weights`, `profile/HeartZonesSection.tsx`.
- Every new check is mutation-tested. The harness is `scratchpad/mutate.py` in the old session; any harness that
  checks the file changed, the run count matches the baseline, and the baseline is zero failures will do.

## 1. Take P (the pause redesign) out of this branch

The lead's decision: revert to main's pause behaviour, and keep only what stands alone. The v2 plan, with the review's
findings, is `docs/plans/pause-resume-v2.md`.

Revert these, which came in with `552a5d1` and `4da3201`:

- **Plan-position wiring:**
  - `src/lib/plan-position.ts`: delete the file.
  - Its imports and uses in `calculations.ts` (`getActiveMesocycleWeek` back to plain days),
    `plan-guard.ts` (`planDayDate`, `planWeeksOnDate`), `hooks/useActiveSession.tsx` (the `planPauseKey` dep) and
    `App.tsx` (`setPlanPausePeriods`, `planElapsedDays`, `planOwedOnResume`, and the owed-moves block in
    `handlePlanPause`).
- **The start shift from `552a5d1`.** `4da3201` already removed `shiftPlanStart` and `resumeShiftDays`, so nothing
  more to do here; just confirm neither name comes back.
- **The pause windows (`plan_pauses` column, `PauseWindow`, `isPausedOn(..., past)`, `pastPauses` in
  `useTrainingWeek`, migration 20261211190000).** These came from `552a5d1` too. "Revert to main" removes them.
  Ask the lead whether to keep them as display-only (days inside an old pause read "paused", not "missed" after
  resuming). That part does not touch plan position. If they go, delete the migration file too; it is unapplied.
- **The Dashboard `liveWeek` dep fix (`activeSession.liveWeek`) is harmless.** Keep it unless the lead says otherwise.
- **Keep, if they stand alone without the credit:**
  - `PAUSE_WORDS.notLive` returned on 'not-yet', with nothing changed locally;
  - `PAUSE_WORDS.notLoaded` when resuming with no plan loaded;
  - the due-date resume offering the postnatal restart. This is `PlanInvalidation.restart` plus
    `handleConfirmRebuild` calling `handleRestartPlan`; the preview effect skips a restart.
  - `loggedOrClosedDates` in `plan-edit-context.ts` exists only for owed sessions: delete it.
- **Update the gates and records:**
  - `test:pause-resume` and `verify:pause-resume` return to main's shape, or are deleted with their package.json
    lines if main has none.
  - `test:plan-pause` was re-anchored to `getAppNow((?:profile\.)?id)` and `return (?:said ?? )?PAUSE_WORDS.notLive`.
    Keep that loose form or re-anchor again.
  - In `app-boot.tsx` the `?plan-days-ago=` param is harmless; keep it.
  - The app-decisions pause entry (anchor `plan-position.ts`, token `pauseCreditDays`) must go or be re-anchored, or
    `test:app-decisions` fails.
  - CLAUDE.md's new line ("A rebuild carries identity... a pause never moves the plan") and BACKLOG's top entry: strike
    the pause half, and say it moved to v2.

## 2. Fix on this branch (the lead's list; each gets a gate, mutation-tested)

- **#3 Ease-off ending** (expiry and End now; `plan-adaptations.ts` around 389-391, `revertAdaptationChanges`):
  - Never restore `change.was` whole. Restore identity through the keep rules:
    - `hardStops`;
    - the K1 load rules (fresh pricing unless the cause is load-neutral; an ending is not);
    - a failed read refuses.
  - `bringBackStandIns` must get the WEEK's profile with the other ease-offs still running. Today it gets
    `live.profile` in `plan-adaptations-store.ts` `revertAdaptation`; build it like `profileForWeeks` with the other
    live adaptations.
- **#4 `hardStops` means only HIS hard stops** (his ruling 28 Nov: injuries list and running ease-offs, bans, kit he
  lacks, load ceilings, pregnancy rules).
  - Today it uses `getConstrainedPool(..., { skipStyle: true })`, which also applies the generator's skill and level
    filters. Drop those.
  - Machine versions and near-copies he chose must pass: look them up through `getExerciseEntry`, which knows the
    versions.
  - `standInReason` (in `keep-his-lifts.ts`, now file-local) must never produce 'level'. Remove 'level' from
    `StandInReason` in `types.ts`.
- **#5** Moot once P is out. Every owed or placed day still passes `hardStops` on a rebuild (`stopsOnKeptDays`,
  already built and gated).
- **#8 Ceiling reconcile** (`ceiling-reconcile.ts`):
  - Count only rows the rebuild can change: from today, not protected, not trained.
  - Reprice owed or placed rows over the limit through `prescribeLoad` too.
  - No loop: a second open finds nothing, and the message is true.
- **#9 `loadRuleApplies`** (`keep-his-lifts.ts`): its ceiling test is `reachable < kg - 0.01`, so plate rounding reads
  as a ceiling. Compare with a plate-step tolerance, or test the stated and table ceilings directly. The main-lift floor
  (`floorMainLift`) must never come back lighter through rounding.
- **#12 Kit ticked back on and an injury cleared by the coach both bring stand-ins back**, whether or not he takes the
  rebuild. These are the kit-change modes in `kit-change.ts`, and the coach's recovered card. Call `bringBackStandIns`
  on the plan with the profile after the change, over days not protected.
- **#13 Validate the due date in Profile's save.**
  - `savePatch` is in `ProfileScreen.tsx` (B4's file): ask the lead whether you may touch it.
  - Otherwise validate in App before the write lands. Today ProfileScreen writes directly, so it needs a hook in
    `onProfileChanged`, or the lead's word.
  - Use the chat's reader (`dueDateSaid` in `due-date-ask.ts`; range: tomorrow to 42 weeks). Out of range is refused
    with words, never saved.
- **#11 The start-up chain** (App's load): each step gets its own catch, so one refusal does not silently skip the
  rest. The likely spot is around the adaptation sweep (`checkAndRevertExpiredAdaptations`), which now throws
  `REBUILD_READ_FAILED` through `rebuildAgainstProfile`.
- **#14 Due-date resume:** write the pause first, then Pregnant off. On failure, leave both as they were and say so.
  Today `handlePlanPause` does `updateProfileField(pregnancyOff)` BEFORE `savePlanPause`.
- **#15 Save race:** the latest request must win in the DATABASE too. Today the automatic due-date rebuild discards a
  stale result before writing (`isCurrent` in `rebuildPlanFrom`), but two saves can still interleave. Add a token check
  immediately before `saveMesocycle`, or a version on the plan row (a version column would need a migration: ask
  first).

Then merge main, run the derived gates (grep `scripts/*.ts` and `.tour-harness/*.mjs` for every changed file, plus
`test:bundle` and `test:no-dead-code`), and send the lead the tip.

## What is done and gated on this branch (keep)

| Gate | Checks | Mutations caught | What it holds |
|---|---|---|---|
| `test:keep-identity` | 30 | 15/15 | K1: identity, never prescription; earned weight carries only on days, length, goal, style, experience, an injury elsewhere, and the plan update; never past a load rule |
| `test:kept-day-stops` | 25 | 10/11 (11th inert, deleted) | K2 |
| `test:stand-ins` | 24 | 12/12 | K3, plus `previous` on the due-date and health causes, and the kit card wording |
| `test:rebuild-guards` | 25 | 14/15 (miss is equivalent) | R3, R5, U1, D1 |

Also kept:
- K4: kit, ceiling and injury roads pass the week's profile. `rebuildAgainstProfile` shifts the due date by (today −
  plan start) so generation reads her real weeks. Finding 6 says this shift is not pause-aware; that matters only once
  v2 lands.
- The why-sheet entries at the end of `app-decisions.ts`.

## Deploys the work needs (all Ashley's)

- The due_date migration, if not yet applied.
- The plan_pauses migration 20261211190000 ONLY if the pause windows are kept.
- `chat-gemini`, for the coach halves.
- The frontend, on merge.
