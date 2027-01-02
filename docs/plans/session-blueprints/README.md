# Coach-written sessions in place of scored picking (1 Jan 2027)

The owner: "why are we still getting exercise plans which are not good enough". The app's own scorer gives its plans 11.7 of 12; he gave six of them 5.7 of 10 and
blind markers 4.7 to 5.5. Sessions written by hand from his notes, in the same layout, unlabelled, marked by a fresh marker each time:

| Round | Coach-written | The app, same people | Better |
|---|---|---|---|
| 1, six people | 7.9 | 4.7 | 6 of 6 |
| 2, eight people, revised | 8.9 | 4.8 | 8 of 8 |

- `marks-baseline.md`: twelve of today's plans marked with nothing beside them (mean 5.25), with the faults that repeat.
- `weeks.md`: the eight weeks. `blueprints.md`: the system they come from, which the builder reads.
- All people are invented. Weights are not in the weeks: the markers' faults about weights and bodyweight reps are separate work.

**The pass mark from here on is an independent blind mark of finished plans (9), with the owner's own marks above it, never the app's scorer.** 

**Step 1 is built (1 Jan 2027), and changes nothing the app does.** `src/lib/session-blueprints.ts` (the sheet as data), `src/lib/blueprint-week.ts` (one person's week from it), `npm run print:blueprint-week` and
`test:session-blueprints`. `code-weeks.md` is what the code gives the twelve people in `scripts/blueprint-people.json`; they marked 8.8 of 10 blind against 5.1 for today's engine.

**Step 2 is built (1 Jan 2027), and is off.** With `PLAN_SOURCE=blueprint` a new plan is the sheet's sixteen weeks (`src/lib/blueprint-plan.ts`) and the engine's own weights, testing week, build-ups, lighter
week, caps and hard stops; with it unset (the default) every plan is what it was and none of the blueprint code is in the app's download. A day says which sheet it came from (`day_type`), an exercise which
slot (`slot`). `code-plans.txt` is weeks 3, 4, 7, 11 and 15 of the twelve people's plans with their weights: they marked 7.5 of 10 blind against 4.5 for today's engine. `round-3-faults.txt` is what the markers said of step 1.

**Step 3, weights, time and cardio (1 Jan 2027), still off.** What the markers said of `code-plans.txt`, fixed in the sheet: `blueprints.md` (i). One price table and one climb (`blueprint-load.ts`) in place of carrying, catching up and repairing. Nadia's and Callum's "49 to 57 minutes of 60 to 90"
was the marking's own people file, which gave them "60-75", a length the app does not have, so they were planned at 45-60; on 60-90 they were already at 61 to 72. `code-plans.txt` is regenerated and waits for a new blind mark. Not touched: how fast an advanced lifter climbs from intermediate weights (the owner's).

**Step 3b (1 Jan 2027), still off.** `code-plans.txt` of step 3 marked 8.0 blind against 4.6. What the markers said, fixed or refused with the reason: `blueprints.md` (j). `code-plans.txt` is regenerated and waits for a new blind mark.

**Step 4, changing a plan, and the advanced climb (1 Jan 2027), still off.** `src/lib/blueprint-edit.ts` and `test:blueprint-edits`; `blueprints.md` (k) and (l). NOT started: the owner's second ruling of the day, "Hold until the exercise has been ticked off" (the card's weight never rises because a date passed), which is for all plans.

**Step 4b, small sheet fixes (1 Jan 2027), still off.** `blueprints.md` (o). `code-plans.txt` is now made by `npm run print:blueprint-plans`, and waits for a new blind mark.

**Step 5, the other roads (1 Jan 2027), still off.** "Update my plan" from an old plan, a break, a new block, the check-in, another kind of session, an ache that ends, kit and limits, a block done again: `blueprints.md` (p), `test:blueprint-roads`. The coach's reasons (`app-decisions.ts`) are now worded to be true of both generators.

**Step 6, joined with the weight faults (2 Jan 2027), still off.** The six weight fixes (`docs/plans/sim-lived.md`) are in, with the weeks ahead coming down for a lift he is still finding and a first price that fails safe. `blueprints.md` (q): two short days press twice.

**Step 8, made general (2 Jan 2027), still off.** On thirty people it had never seen the sheet marked 6.7 (old engine 5.2). `blueprints.md` (r): the rules that came of it, held over a seeded crowd of 500. Runners are written now. Waits for a blind mark on new people; the weight half is a separate builder's.

**Step 9, the weights (2 Jan 2027).** For every plan, sheet or not: `weights-8.md`.

**SWITCHED ON (2 Jan 2027).** New plans come from the sheet by default; `PLAN_SOURCE=scored` gives the old generator. `handover-switch-on.md`.
