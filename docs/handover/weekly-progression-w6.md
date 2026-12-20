# Handover: weights that go up, W6 → the lead (19 Dec 2026)

Branch `claude/weekly-progression-4` (main merged in at the start). Read BACKLOG's "WEIGHTS THAT GO UP, W6" entry first;
W5's handover (`weekly-progression-w5.md`) is the one before.

## Done and pushed

All eleven items of the lead's review of W4+W5, and the playbook's "That looked easy" question (section 4). Every item
has a check that fails on the old behaviour, proven by putting the old behaviour back:

| Gate | Checks | Mutations |
| --- | --- | --- |
| `test:reforecast` (rewritten on real sets) | 64 | 24 of 25 (the 25th: a duplicate cap, deleted) |
| `test:ticker-steps` (question added) | 42 | 10 of 11 (the 11th equivalent: a barred lifter's one-step ceiling) |
| `verify:easy-ask` (new, 390x844, screenshots read) | 11 | 7 of 7 |
| `verify:reforecast-line` (unchanged, re-run) | 27 | — |

`test:standards-panel`: identical to W5's head. `measure:load-progression`: unchanged except the never-answering ticker's
main lifts (caught up 2/5 → 1/5 by week 15), the intended cost of asking instead of jumping.

## Decisions made here (CSCS), to keep or challenge

- The question is asked when the larger step fits one session's cap; otherwise one step and no question (an upper-body
  accessory under ~100 kg rarely gets the question: its percentage step already fills 5%).
- Shown before an answer: what the rules earn without the question (two steps where his 11 Dec "2 past the top" already
  gives them). The outgrown jump (more than two steps) is replaced by the question where the question applies.
- The re-forecast's break test reads his last session of the lift of ANY kind (deload included), 10 days.
- Own workouts: the card's rule exactly (a lighter one is read past; at least as heavy it counts).
- "Not known" health on the red-flag sentence keeps the ordinary 999 / 111 / GP words (reach everyone); no new wording.

## Named limits

- A rebuild that regenerates rows drops the Undo mark; the same session could re-forecast once more after it.
- His answer to the question is kept on the phone for that date (as the bodyweight offer is), not on the plan.
- The coach offers the question in words only; no coach card for it.

## Wording for Ashley's sign-off (W4, W5 and W6)

W4 (the weeks ahead): "Your next weeks now follow what you lifted: Barbell Bench Press 85 → 90 kg." · "Your next weeks now
follow what you lifted: 3 lifts go up (A 1 → 2 kg, B 3 → 4 kg, …)." · "Undo" / "Putting back…" · "Put back as it was. It
moves again after your next logged session." · "Your plan has changed since, so there is nothing to put back." · "That
didn't save. Try Undo again." · W4's two why-sheet lines and its "not known" health wording (BACKLOG W4).

W5: "Hit 10 reps on every set two sessions running, so two steps: up to 105kg…" — RETIRED by W6 (the question replaces it).

W6 (new):
- Card question: "That looked easy last time. Go up 2.5 kg or 5 kg today?" — buttons "+2.5 kg (92.5 kg)" / "+5 kg (95 kg)".
- Card line above it: "Well past 6 reps on your last set last time: pick your step below." / "Every set at 10 reps two
  sessions running: pick your step below."
- Card, kept-up path stopping short: "Last session done as planned — 105kg today, on the way to this week's 110kg."
- Weeks-ahead line, failure: "Your next weeks couldn't be updated from your log just now, so they're as they were. It tries
  again after your next session." · partial: "Only part of that saved: weeks 6, 7 changed and the rest didn't. Reopen the
  app to see your plan as stored."
- Coach's facts: forecast source "the plan's forecast from your own logged sets: about a step a week from what you lifted, a
  target until you lift it"; and "Today the card asks him: "<question>" He picks on the card; if he asks about this weight,
  offer the same two steps, never another number".
- Why-sheet: the progression line (adds the question, "a health condition" to the one-step list) and the re-forecast line
  (one session's move a week, 10%/20% over the heaviest, outliers / own lighter workout / 10-day break never move it, the
  28-week hold, Undo remembered on every phone).

## Deploys

Frontend on merge. `chat-gemini` for the why-sheet lines and the cautious health gates. No migration.

## Full sweep

See the line under the W6 BACKLOG entry (test lanes, `test:quality`, every `verify:` driver).
