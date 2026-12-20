# Circuit scoring: AMRAP, EMOM, For Time, and a score at the end

His request, 19 Dec 2026 (from Gemini's research on circuit loggers): "build the circuit scoring after the current work".
The lead's design (Builder C1). CSCS calls are the lead's; every sentence the app says is listed in BACKLOG for his sign-off.

## What exists (traced 19 Dec 2026)
- The designer (`workout-designer.ts`) builds strength, circuit and intervals designs. A circuit is saved as an own
  workout and its chat receipt has a Start that runs the round timer tagged `planned: { activity: name, date }`.
- The round timer already has EMOM as a style (rest 0, "Minute 3 of 10"), no AMRAP and no For Time.
- A designed circuit's round end was NOT logged under its name: ToolsTab only matches the plan's own planned session, so
  the end fell through to the generic "What was this block?" sheet. The score sheet replaces that for a designed workout.
- Own-workout sets are read past by progression only when the plan day does not hold the lift (`planSessionSets`); a
  circuit station on a plan day holding the same lift would have counted. Circuit sets need their own mark.

## What to build
1. **Formats.** `amrap`, `emom` and `fortime` beside strength, circuit and intervals. His words ("AMRAP", "EMOM",
   "for time", "as many rounds") are a design ask (`formatSaid`), and the coach's tool takes the three formats.
   - AMRAP N minutes: 3-5 stations each with a rep target, as many rounds as he can; the timer counts down with a rounds
     tally (+1 round).
   - EMOM N minutes: one station a minute in turn, reps sized to about 40 s of work (30 s for a beginner or the health
     caution), so the rest of the minute is rest; the timer beeps each minute and names the minute's station.
   - For Time: N rounds as fast as he can, ALWAYS with a cap; the timer counts up to the cap, "Done" stops it.
   - CSCS (the lead's): every move passes the designer's hard stops; a beginner or the health caution gets RPE 7, a
     30 s EMOM, an AMRAP with 30 s rest after each round, and a For Time cap that is a pace, not a race.
2. **A score, one tap.** AMRAP rounds + reps, For Time the time (or "capped" with rounds done), EMOM and rounds the rounds
   completed. Pre-filled from the timer, so one tap saves. Saved with the workout and shown beside last time's for the
   same workout ("Last time 5 + 12 · today 6 + 3"). No judgement word. A first time says nothing about last time. The same
   workout is its format and stations (a weekly one, or the same design asked again).
3. **Stations, optional, after the score.** Each in its own unit (reps, kg × reps, seconds, kcal, metres), pre-filled
   from the design, never required.
4. **Weighted stations go to the lift's history** and count for personal bests; marked as circuit sets (a `circuit`
   column, and the score's own record as the phone's backup before the migration), and the progression readers skip
   them (`isCircuitSet`). They never move the card's next weight or the forecast.
5. **The watch:** WA1 has not merged; a follow-up.
6. **The coach** logs a score he tells it ("did the circuit, 6 rounds plus 3") through the same function: the score is
   read from HIS words by the app, the workout is today's designed one, Apply / Not now.

## Storage
Migration file only (`20261219120000_circuit_scoring.sql`): `exercise_set_logs.circuit boolean default false` and a
`circuit_scores` table. The phone keeps every score first (a gym with no signal) and sends it when it can; reads merge
by id. Before the migration: a set write strips `circuit` and retries, and the score's station record marks the set on
this phone.

## Checks
`test:circuit-scoring` (formats, sizing, score lines, last-time, the circuit-set reader, the progression readers skip
it, the coach's score reader, migration tolerance), `verify:circuit-scoring` (the sheet at the end of a designed
AMRAP, the score saved and shown against last time, stations optional, a weighted station in history). Mutation-tested.
