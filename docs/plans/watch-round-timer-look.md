# The watch: his round timer's look, everywhere (1 Jan 2027)

REPLACED the same day by `watch-body-look.md` (his "Build this watch look"); the layout rules stand.

His words: "use the ui ux pro max plugin and revamp the watch ui". Two drawings were turned down first ("Keep the current look" then "that wasn't very good. try again"; then "Try another
look"). The third took its look from the one watch screen he has always liked, his round timer's setup (`docs/design/watch/round-timer-setup-2026-12-04.png`), and he said **"Build this
look"**. It REPLACES the flat black of 31 Dec ("Build A"); that build's layout rules stand. Pictures of the built app: `docs/design/watch/round-timer-look/`.

## Approaches drawn
| | What it was | |
|---|---|---|
| C "Blocks" | Solid blocks of colour filling the glass | turned down |
| D "Plates" | Lifting plates as the progress ring | turned down |
| **E, built** | Violet ground lit from within, a ring of ticks, one glowing arc with a hand, glass keys, the curved button lit | his round timer's own look |

## What it is
- **Ground**: violet, lit a little above the middle. The light leans violet in a rest, teal when it is done, to the heart-rate zone's colour in cardio. Wrist down is pure black.
- **The hand says where he is**: half way into the set he is on; a rest draining; in cardio, the zone he is in; changing a number, a tick a step from where it opened.
- **The set**: the lift's name in small capitals over one to three rows (never cut), heart rate, weight x reps, the sets as bars, "Set 3 of 4", and the set before.
- **Changing a number**: both numbers as keys at the top, the one being changed lit.
- **Cardio's start**: arrows either side of the name (either way round), Outdoor / Indoor, and **Timers as a small key at the top** (not in the drawing: without it a day with nothing to
  lift had no way to the timers).
- **Cardio running**: the zone as a word, a lit bar and the hand's colour. The summary: two figures on quiet pills.

## Kept
One main action on the curved button; one tap logs a set and starts its rest; a number logged from the screen it was changed on; no zone while lifting; his zone names; hold to end; 48 dp of
touch in a workout at 44 mm, 40 mm and the largest text; every set not yet on the phone is said; the round timer's setup screen and its full-colour rounds, unchanged.

## The build
`FaceView` (ground, dial, arc, hand), `EdgeButton`, `GlassPill`, `SetBars`, `WatchStyle`, `MainActivity` (480-unit coordinates). A new screen uses these. `test:watch-real` runs and draws it all.
More of the screen is lit than on black, so it can use a little more battery while the app is open: NOT MEASURED, his watch is the proof. Watch rebuild only.
