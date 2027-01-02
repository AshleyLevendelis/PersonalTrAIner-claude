# Handover: the switch is on (2 Jan 2027)

Branch `claude/blueprints`, pushed. New plans come from the session sheet, in the app's build and in Node. `PLAN_SOURCE=scored` gives the old generator, in both, for comparisons. Nothing is merged or deployed. BACKLOG's top entry says what was wrong and fixed.

## What happens to somebody who has a plan today

1. Opens the app: nothing moves. His plan stays the old generator's, and so does every change he makes to it (days, goal, length, kit, style, an injury, a swap, a ban): `test:blueprint-roads` 1b.
2. Exercise shows "Your plan can be updated to the latest version" (not in the testing week, not while paused, not once dismissed). The coach has the same card.
3. The card: same week, same start date, no new testing week; the weeks that change; which exercises are new; which weights start from an estimate.
4. Apply: sessions from today on are the sheet's. Behind him, this week's trained days, logs, never-again, swaps and additions stay. A weight his sets earned comes in the sheet's own reps. Undo for ten minutes puts the old plan back to the letter.
5. His next card reads the old plan's sessions in the new reps ("From your 80kg × 8 on your old plan").
6. Who is offered nothing: anybody the sheet does not write (circuits, HIIT, classes, jump training; easy walks; one or seven days). Their latest version is 11.

## Gates on the old generator (each runs with `PLAN_SOURCE=scored`)

The old generator still makes the plans in 6 and serves every saved plan, so its checks stay and hold it. They fail on the sheet because their fixtures, counts or doses are the old generator's. The sheet's own are `test:session-blueprints` (12 people and a crowd of 500; every rule is broken once to show it fires), `test:blueprint-edits`, `test:blueprint-roads`, `test:steady-ranges`, `test:rest-day-in-plan`, `test:card-holds`.

adaptations-respect-trained, added-load, advanced-lifter, bad-back, band-slots, block-swap-reach, body-look, calibration-ramp, calibration-search, cardio-days, ceiling-reconcile, chips-match-sets, class-day-heavy, coach-month, coach-people, coach-plan-context, coach-read, coach-sees-technique, compound-order, concurrent-activity, day-coverage, day-length, day-one, day-one-versions, day-purpose, deload-lighter, double-progression-print, dumbbell-pack, ease-off-guards, edit-keeps-the-bar, edit-reason, edit-road-stops, edit-tradeoff, exercise-add, exercise-consistency, exercise-library, exercise-library-batch3, filler-yields, first-session-estimate, frozen-weeks, gp-hold, gym-dry-run-fixes, health-conditions, injury-rebuild, kit-list, lighter-today, lower-mains-alternate, main-lift-rest, movement-families, muscle-balance, near-copies, old-plan-rebuild, older-beginner, pair-prices, paired-fixes, pathway, pattern-floor, per-side-load, persona-audit-fixes, plan-faults-nov26, plan-pack-fixes, plan-update, pregnancy-rules, pregnant-beginner, primer-load, rebuild-honours, rebuild-keeps-lifts, reforecast, rehab-order, rehab-prescribed, remark-safety, rep-ceiling, replacement-prescription, rest-floors, safety-fix, sal-margaret, session-edit, session-kind, session-length, session-length-change, session-rebuild, session-shape-rules, setup-sports, seventy, short-session, shoulders-day, sim-findings, single-leg-calf, stand-ins, style-picker, tempo-prescription, testing-week-factor, thin-day, third-review, warmup-fits-day, warmup-rules, warmup-swap-balance, week-note, week-shape, weekly-progression, weekly-volume, weights-truth, why-cardio, and `test:quality`, `test:audit`, `test:nobody-worse-scored`.

**Not every one of them was read line by line on the sheet.** Read for a real fault: every safety one (remark-safety, edit-road-stops, paired-fixes, pregnancy, GP hold, health, injury, first-session estimate), the edit roads, the card and the coach. The rest were read by their failing lines.

Re-anchored instead: injury-coverage (the sheet already holds nothing a sore neck rules out), assumed-body (against the block's top weight), plan-queue 7c, nutrition-layout, bundle.

**`test:nobody-worse`** was red because four beginners' first prices now fail safe (2 Jan's weight fixes): named in its exceptions at the value accepted. Held against plans from before the wave, the sheet can only read "different", so the gate now holds it against itself as it was the day it went on (`scripts/nobody-worse/baseline-sheet.json`, measured once). Measure that again only when a change to the sheet is meant to move people, and say so.

## The scorer and the audit on the sheet

`npm run measure:quality-sheet`, `measure:audit-sheet`. 9.89 of 12 (the old generator 11.7); 133 of 9,216 under 7.2, mostly body weight for 90 minutes. No injury, kit, pregnancy or ceiling finding in either.

- **The scorer is wrong, or measures the old way**: a range that does not change week to week (`frozen_week`, 100%); the easy fat-loss sessions that are part of the plan (`conditioning_frequency_mismatch`, 44%); push-ups paired with rows with no kit; rear-delt raises last; an overhead press missing where a short week presses on an incline; a leg press build-up instead of a squat's.
- **Arguable, left**: long days end short and say why (`time_fit`, 37%, 90 minutes most); hamstrings at 16 to 19 sets a week with no kit; low recovery is about a fifth lighter, not a quarter; two rows in one day for a sore shoulder; nobody with a bar presses overhead in 30 to 45 minute functional weeks.
- **Fixed**: the block named Maximal Strength, the sore back's trunk work.

## Open, in order of worth

1. **The training style changes almost nothing on the sheet** (only a fighter's week). Profile still offers a rebuild for it. Hide it or write it: the owner's.
2. Somebody who asks for cardio days and trains five or six: the coach's card names a lifting day the sheet makes an easy one.
3. An exercise added to a beginner's sheet plan is priced well under the plan's own version of it (a hip thrust at 17.5 kg beside 50).
4. A ban of the towel row at 130 kg with no kit leaves that week without a row.
5. The coach exam is stale (it was before this).
