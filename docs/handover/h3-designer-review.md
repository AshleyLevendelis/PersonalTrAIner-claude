# Handover: builder H3, the workout designer's review fixes (18 Dec 2026)

Branch `claude/workout-designer`. The BACKLOG entry "WORKOUT DESIGNER, THE LEAD'S REGRESSION REVIEW FIXED" is the full
record (every finding, the CSCS review, checks, mutations, the wording for his sign-off). Read H2's note
(`h2-workout-designer.md`) for where the designer lives.

## What changed, by file
- `src/lib/offer-rules.ts` (synced to `_shared`): `minutesSaid` (the total), `kitSaid` (clause by clause, `busy`),
  `saysKitOnly`, `formatSaid` (no class/train station, tabata 20/10/8, unitless "45 on"), `weekdaysSaid` (whole weekday
  words tied to every/each, plurals, weekly words), `saysRecurring`, `designerWanted` (three ways only; busy kit stays),
  `designAsked` (own-workout tool: kit named counts), `itemsNamedByHim` (every word of each name).
- `src/lib/workout-designer.ts`: `designerStopParts` (hard / advice), `loadFor` (the piece he has), `withKitWords`
  (read-back, unused kit, name, fixed-weight line), `priceStrength` and `fitStrength` (the app's clock and rests, fill and
  trim), honest circuit and short-block minutes.
- `src/lib/own-workout-offer.ts`: `stopsOn` over every date (`checkDates`), `designed` on the payload, Apply re-check on
  every repeat date, weekly Undo without its days; `rest_seconds` carried to the saved workout.
- `src/lib/own-workout-repeat.ts`: due date, plan end, pause left off and counted.
- `src/lib/daily-tracking.ts` `clearSwapIfNamed`; `OwnWorkoutDay.tsx` Take off / Delete release the swaps
  (`onDayChanged` from TodayPanel); `ChatAssistant.tsx` card, Apply rollback, Undo.
- `supabase/functions/chat-gemini/index.ts`: every argument forwarded. `scripts/coach-exam-hard-rules.ts`
  `appWorkoutArgs` builds the card as the phone does.

## Open
1. Take off / Delete putting the plan session back is not driven on a screen (source checks and the store-level Undo).
2. A weekly workout renamed after Apply no longer matches its swaps by name.
3. H2's open items stand. The exam must be re-run after the `chat-gemini` deploy.
