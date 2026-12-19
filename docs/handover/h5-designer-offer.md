# Handover: builder H5, the designer offered, never assumed (19 Dec 2026)

Branch `claude/workout-designer`. The BACKLOG entry "WORKOUT DESIGNER: NO SILENT REROUTE" is the full record. Read H4's
note (`h4-designer-routing.md`) for what came before.

## The rule now
- Shorten, rebuild and train-today are never rerouted (as on `main`). `offer-rules.ts noGymWorkout` returns null for them.
- The different-session card goes to the designer only on a clear ask (`designExplicitlyAsked`).
- Every gym-session card (`GYM_SESSION_TOOLS`) carries the button "Not at the gym? Get a workout for where you are" when
  `designerHintWanted` reads a place or kit-only words. `ChatAssistant` adds it before the card is stored; the tap is a
  message `DESIGNER_WORDS.hintPrompt`, intercepted in `sendMessage`, which builds `propose_own_workout` from
  `designedWorkoutArgs(<his previous message>)` and processes it under his previous message.

## Where things are
- `src/lib/offer-rules.ts` (synced to `_shared`): `designerHintWanted`, `designExplicitlyAsked`, `designedWorkoutArgs`,
  `placeWordsOnly` (N6), `repeatClauses` / `OTHER_ACTIVITY` (3c), `FOR_TODAY` now has tomorrow.
- `src/lib/designer-swaps.ts`: marks carry `workoutId`; `releasePlanFor`; `forgetDesignerSwaps(..., id)`; the recheck keeps
  'not-ours' and 'failed' marks and writes the Exercise notice (`swapReleasedLine`, `readSwapNotice`, `SWAP_NOTICE_EVENT`).
- `src/components/exercise/TodayPanel.tsx`: the notice line. `OwnWorkoutDay.tsx`: release by id.
- `src/lib/own-workout-offer.ts`: `strictItems` on the payload, read by `ownWorkoutStopAtApply` (N7).

## Open
1. The corpus is the bar (`scripts/test-designer-routing.ts`): any new routing or hint word gets lines both ways.
2. After the tap, the original card stays live beside the designed one.
3. The exam must be re-run after the `chat-gemini` deploy (his machine).
