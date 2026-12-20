# Handover: weights that go up, W7 → the lead (19 Dec 2026)

Branch `claude/weekly-progression-4` (main merged in at the start: the 26 themes). Read BACKLOG's "WEIGHTS THAT GO UP, W7"
entry first; W6's handover (`weekly-progression-w6.md`) is the one before.

## Done and pushed

Every item of the lead's re-review of W6. Each has a check that fails on the old code, proven by putting it back:

| Item | Gate | Mutations |
| --- | --- | --- |
| N1 the forecast reads the card's hold (Hard, short, cut short, red flag; own day's row) | `test:forecast-holds` §1-4 (new) | 9 of 9 |
| N2 the coach sees his pick | `test:session-review` 6t-6y | 6 of 6 |
| Item 5 + N3 carried forecasts stay forecasts; a forecast over a lifted row keeps the lifted mark | `test:forecast-holds` §5 | 5 of 5 |
| Item 7 save-back all or nothing, failure never overwritten | `test:reforecast` item 7 | 3 of 3 |
| Item 4 pregnancy not known: the eat-less check (advice half only) | `test:pregnancy-eating` §2b | 5 of 5 |
| Item 2 the buttons are the clamped weights; one weight is no question; "a hand" | `test:ticker-steps` 2s-2y, `verify:easy-ask` | 7 of 7 |
| Fixtures §3 tick and §5 barred bind | `test:reforecast` | 2 of 2 |

`test:standards-panel`: identical to W6's head (585 checks, 46 soft, 0 hard).

## Decisions made here (CSCS), to keep or challenge

- A session ended by a red flag: no forecast while the 48-hour quiet holds, and that day's session never raises a week.
  The red flag's day is read from this phone's red-flag record (a red flag raised on another phone is not seen).
- A forecast over a lifted row keeps `load_from_log` (the floor), with `load_source: 'log_forecast'`; the coach reads the
  forecast first for a week ahead, today's card first for today.
- Pregnancy not known: the eat-less refusal only; no professional demanded, no floor of the app's (his band).

## Named limits

- The coach still has no card for the "That looked easy" question (words only).
- A rebuild carrying an earned number that was neither lifted nor forecast (the plan's own estimate) still stamps it as
  lifted, as before: unchanged here, worth a look (the coach would call it "your own logged sets").

## Wording for Ashley's sign-off (new in W7)

- Question on a dumbbell lift: "That looked easy last time. Go up 2 kg or 4 kg a hand today?"; buttons "+4 kg (24 kg a hand)".
- When the kit leaves one answer: "Every set at 10 reps two sessions running: up to 24 kg a hand today, the heaviest you
  have." / "...: held at 24 kg a hand, the heaviest you have. The reps go up instead."
- Why-sheet, re-forecast line: adds "or a session that earned no step (too hard, short, or stopped for a symptom)".
- Coach-facing only: "He picked 55 kg today on the card's "That looked easy" question: that is today's weight"; the
  not-known eating retry note.

## Deploys

Frontend on merge. `chat-gemini` (item 4, the why-sheet line). No migration.
