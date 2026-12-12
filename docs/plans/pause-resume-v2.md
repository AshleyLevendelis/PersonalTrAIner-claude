# Pause and resume, v2 (a separate build)

Split out of `claude/builder-u5-update-plan` by the lead on 12 Dec 2026. The re-review of `7b100a8` found that the
pause redesign touches every reader of plan position, which is too much to land with the rebuild fixes. This file
records what was built, what the review found, and what v2 must do. The rulings are the lead's (CSCS).

## The ruling v2 must meet (the lead, 11 Dec 2026, approved design)

- He resumes in the SAME plan week he paused in. Nothing he did is repeated (no deload or testing week twice), and a
  testing week he had not finished is never skipped.
- The plan's start date never moves. Block date ranges, history, moves and missed marks are stored by date and stay
  true.
- Credit for a pause: the paused span in whole weeks, rounded DOWN (never more than he was away; nothing under a week).
  A date inside a pause reads "paused", never "missed".
- Owed sessions: for the TESTING week only. One per free day, never two in a day, and never the day before a hard
  session of his sport when another day is free. A deload session is never owed. Loading weeks get no catch-up
  (rulebook T13); the return-after-a-break easing handles them.
- Before the migration, it says "not switched on yet" and changes nothing locally. A resume refuses if the plan has
  not loaded. A failed rollback is reported, never swallowed.
- After a due-date pause, resuming does NOT give back the pregnancy-era plan. It offers the postnatal restart (week 1
  with a testing week, without the pregnancy settings).

## What v1 built (commits 552a5d1, 4da3201 on the U5 branch; being reverted there)

- `552a5d1`: on resume, the start moved forward by the pause in whole weeks, rounded UP. The pause was kept in
  `plan_pauses` (migration 20261211190000), so days inside it read "paused" after resuming. The lead's review rejected
  the shift: it rewinds into earlier weeks, has no upper bound, and breaks block dates and history.
- `4da3201` (the approved design, v1): `src/lib/plan-position.ts` held a registry of ended pauses keyed by the plan's
  start, and each pause's credit (whole weeks, rounded down).
  - `getActiveMesocycleWeek` subtracted the credit.
  - `planDayDate` and `planWeeksOnDate` added it back.
  - `useActiveSession` re-stamped the live week on resume (`planPauseKey`).
  - `planOwedOnResume` worked out the owed testing sessions, written as session moves before the pause ended and put
    back if it could not end.
  - Gates: `test:pause-resume` 36 checks, 17/17 mutations caught; `verify:pause-resume` 19 checks, 3/3 caught.
  - The code is in git at `4da3201` for reference.

## What the re-review found (findings 1, 2, 5, 6, 7, 10)

1. **Cross-week moves resolve against the wrong week.** A move's from-date and to-date fall on opposite sides of a
   credit, so `planRowsOnDate` reads the moved session from the wrong plan week.
2. **Calibration anchoring.** The testing week's anchors are found by date (`calibration-anchor.ts`, which is
   import-only for U5), and they did not ask the pause-aware position.
5. **Owed testing sessions** (moot on U5 once P is out; v2 must keep them inside the hard stops). Every owed or placed
   day must still pass the rebuild's hard stops.
6. **Readers that are not pause-aware.** These read the plan's start directly instead of going through the position
   rule:
   - block date ranges;
   - calibration's 14-day sweep;
   - `block-swap-until` (the day the next block starts);
   - `rebuild-card`'s next-week line;
   - `program-calendar`;
   - `moment-facts`;
   - the generation due-date shift in `rebuildAgainstProfile`, which reads the plan's start as week 1 and so ignores
     credits.
   Every one must go through ONE date-to-plan-position function.
7. **Each reader got its own route to the plan start**, so the agreement held only where someone remembered to route
   it. v2 should make the plain start unreachable for position questions, or give every reader one shared helper.
10. **The fixture could not see any of this.** `test:pause-resume` checked the three functions it routed, and
    `verify:pause-resume` read only the Exercise and Home week labels. A v2 gate needs:
    - a fixture where a move, a calibration anchor, a block boundary, a "next block starts" date, the program calendar
      and a coach fact each sit AFTER a credited pause;
    - an assertion that each reads the same plan week as `getActiveMesocycleWeek`;
    - a check derived by grep that no file reads the plan start for a position question outside the one function.

## Suggested v2 order

1. One position function (`plan-position.ts` from `4da3201` is a fair start), and a grep-derived gate listing every
   reader of `planCreatedAt` or `mesocycleCreatedAt` that turns a date into a week or a week into a date.
2. Route every reader in finding 6 through it (B4's and import-only files need the lead's word).
3. Credit, then owed testing sessions, then the resume write order (moves, then the pause, then put-back on failure).
4. Fixtures from finding 10, mutation-tested.
5. A browser driver that reads every screen named in finding 6 after a credited pause.
