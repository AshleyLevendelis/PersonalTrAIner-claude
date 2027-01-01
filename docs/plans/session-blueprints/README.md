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
`test:session-blueprints`. `code-weeks.md` is what the code gives the twelve people in `scripts/blueprint-people.json`; it waits for its own blind mark before step 2.
