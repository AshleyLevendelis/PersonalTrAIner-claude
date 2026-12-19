# Handover: builder H7, the app never overrides the coach (19 Dec 2026)

Branch `claude/workout-designer`. BACKLOG "WORKOUT DESIGNER ROUTING H7" is the full record.

## The rule
- Shorten, rebuild and train today: the coach's choice stands, for every message. `test:designer-routing` §1 holds it
  over 558 messages on the app's route, the server's route (`home-route.ts`) and the checkpoint.
- The session-kind card: moved exactly as main moves it (`noGymForKindCard` in `src/lib/offer-rules.ts`, main's reader
  word for word; §2 holds it equal to a frozen copy). Add nothing to it.
- Where he trains is the coach's judgement: `WHERE_TODAY` in `supabase/functions/chat-gemini/index.ts`.

## Where things are
- Minutes: `minutesStated` (with a unit) and `minutesSaid` (plus a bare "cut it to 30"); the designer's order is in
  `ChatAssistant.tsx` `buildOwnWorkoutProposal`.
- Home kit: `homeKitHolds` and `designForProfile({ homeKit })` in `src/lib/workout-designer.ts`.
- Swaps: `designer-swaps.ts` (notice `activities`), `daily-tracking.ts clearSwapIfNamed(…, workoutId)` (reads the marks'
  key directly, to keep the coach's code off first paint), the recheck gated on `readOk` in `ChatAssistant.tsx`.

## Open
1. The exam (19 `where-*` cases) after the `chat-gemini` deploy (his machine). `test:coach-exam-fresh` is red until then.
2. Swap marks live on the phone that applied them.
