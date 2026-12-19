# Handover: builder H6, the coach decides the designer's routing (19 Dec 2026)

Branch `claude/workout-designer`. H5's commits after 688c735 are reverted (the lead: "ignore and replace it"). The
BACKLOG entry "WORKOUT DESIGNER ROUTING H6" is the full record. His ruling "B": automatic, the coach decides.

## Where things are
- `src/lib/offer-rules.ts` (synced to `_shared`): `awayFromGymToday` is the ONLY reader that moves a gym-session card
  (`noGymWorkout`, rule 'nogym'). `clauseIsHisActivity` (3c), `EXERCISE_AFTER` in `kitSaid` (N6).
- `supabase/functions/chat-gemini/index.ts`: `WHERE_TODAY`, in the four gym tools' and the own-workout tool's
  descriptions; §3d4 and the own-workout trigger.
- `scripts/fixtures/designer-routing-tuning.json` (161, everything the rule was tuned on) and
  `designer-routing-heldout.json` (41, never tuned on). A pattern changed after a held-out failure: move that set into
  tuning and get a FRESH batch of 40 from a new agent that never sees the code.
- `src/lib/designer-swaps.ts`: marks carry `workoutId`; `swapsToRelease`; the Exercise notice
  (`components/exercise/DesignerSwapNotice.tsx`). `own-workout-offer.ts`: `notHis` (N7).

## Open
1. The exam (12 `where-*` cases) must run after the `chat-gemini` deploy (his machine).
2. Held-out recall 0.75: a hotel or a relative's house without "I'm ... today" goes to the coach.
3. Swap marks live on the phone that applied them.
