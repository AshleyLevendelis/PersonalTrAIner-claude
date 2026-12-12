# Builder B5d handover, 12 Dec 2026: the late-pregnancy hold's third review (F1-F5) done

Branch `claude/b5-batch2` (contains batch 1). BACKLOG "BUILDER B5d" has the detail; CLAUDE.md's 28-week line is extended.

## What changed (`src/lib/late-pregnancy-hold.ts` and its callers)
- F1: `latePregnancyHold(profile, mesocycle, planCreatedAt)` has no "today" fallback: no start, null, no change. Session
  rebuild, session kind and `executeSessionRebuild` take `planCreatedAt` (required field / argument); every caller passes
  App's `planCreatedAt ?? profile.created_at`.
- F2/F3: the core skips `weight_set_by_user` rows and whole calibration weeks (generation passes `isCalibrationWeek`).
- Keying: per lift, each week recording the lift's HEAVIEST number (not per rep range, not per day: both measured wrong).
- Pass reach: `holdLatePregnancyWeeks(m, profile, hold, isProtected?)` never rewrites a week before `hold.liveWeek`, and each
  road hands its own protection (trained, before the asked date, not regenerated, not the edited day).
- F4: `resumeAfterDeloadFor` (progression-engine) is the card's resume; `liftedHoldAnchorKg` returns `resumeKg` for the
  slot's range; `recomputeLoad` prices min(resumeKg, anchor) after a deload.
- F5: `planWeekIsLate(profile, planStart, n)` is the one question; `generateMesocycle(..., planStartAt?)` dates weeks from
  it (default `snapPlanStart(now, baseWeek)`); plan-adaptations passes the plan's start and its due-date shift is gone.

## Checks
`test:block-swap-reach` §5 (5a-5o): 17 checks, 14 mutations caught. Full derived sweep (179) and `test:quality` green.

## Named, not done
- Session kind's F1 wiring has no check of its own (same lines as the rebuild's, which are checked).
- F4 is resume-then-anchor; the card can differ on a NEW range where its printed number beats the resume (`keptUp`).
- Generation's snap reads the base week; App reads week 1 (same day names). Not testable here: the harness can't pick
  today's weekday.
- D (batch 2 D items 1-7) is still not started; it was not this builder's scope.
