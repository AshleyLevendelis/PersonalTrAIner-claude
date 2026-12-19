# Handover: builder H4, the designer's routing made high precision (19 Dec 2026)

Branch `claude/workout-designer`. The BACKLOG entry "WORKOUT DESIGNER ROUTING, THE LEAD'S SECOND REVIEW FIXED" is the full
record (findings, CSCS call, checks, mutations, wording for his sign-off). Read H3's note (`h3-designer-review.md`) first.

## Where things are
- `src/lib/offer-rules.ts` (synced to `_shared`): `saysNoGym` (CANT_GO, GYM_HERE, HOME_ME, HOTEL, TRAVELLING), `formatSaid`
  (`formatAsked`: ASKED, NOUN_ASK, OPENS_WITH), `saysKitOnly` (KIT_ONLY), `weekdaysSaid` / `saysRecurring` (FOR_TODAY,
  WEEKLY), `kitSaid` (scoped negation `lacksRightBefore`, list carry, bench needs a determiner, BUSY tied to its piece),
  `designerWanted` (busy first, kit-only never at a gym), `itemsNamedByHim` (kit words count).
- `src/lib/workout-when.ts`: a plural weekday is no day; "today" wins.
- `src/lib/designer-stops.ts`: the stops (moved out of workout-designer.ts, which re-exports them) and `ownWorkoutHardStop`,
  read by the chat card, the screen's picker (OwnWorkoutSheet) and `planStopsOn`. Kept out of the designer so the first
  paint does not load it.
- `src/lib/designer-swaps.ts`: the weekly "Instead" marks (local), `staleDesignerSwaps`, `recheckDesignerSwaps`; the chat
  runs the recheck when the plan's shape changes. `daily-tracking.ts readSwappedFor`.
- `src/lib/own-workout-offer.ts`: `namedByHim`, `placeAllows`, the unpriced weight said. `own-workout-repeat.ts
  repeatStillAllowed` (Apply). `ChatAssistant.tsx`: `repeatLimits`, `placeKitAllowance`, Apply's skip / record / landedAll.

## Open
1. The corpus is the bar: any new routing word needs lines both ways in `scripts/test-designer-routing.ts`.
2. An exercise name in his words reads as kit ("barbell rows"). The swap marks live on the phone that applied them.
3. The exam must be re-run after the `chat-gemini` deploy (his machine).
