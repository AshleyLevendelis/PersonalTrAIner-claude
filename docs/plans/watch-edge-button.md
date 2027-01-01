# The watch revamp: A, the edge button (31 Dec 2026)

His words: "lets revamp the watch app and make the ui better", then **"Build A"**, over B and over today's look. Drawn first on
a Design canvas (16 screens); pictures of the built screens are in `docs/design/watch/edge-button/`.

## Approaches
| | What it is | Trade-off |
|---|---|---|
| Today | Violet ground, a pill button, a heart badge at the top | Small numbers; three taps to change and log a set |
| **A, picked** | Black, one curved button on the glass's edge (his own round timer's START), big numbers | Fewer words on screen |
| B | The whole face in the state's colour | Readable across a room; bright in a dark gym, more battery |

## What A is
- **One main action, always in the same place**: the curved button at the foot of the glass. Mint for the thing to do, dark for
  a way out of a wait (Skip rest, Pause). Two side keys beside it at most.
- **The set**: weight × reps side by side. Tap a number, turn the bezel, and log from that same screen (no Done).
- **The "next exercise" screen is gone.** The rest before a new lift shows its name, weight and reps and "Start lift". A lift
  with no rest before it opens on its own first set, which says which lift it is ("Lift 2 of 6", or his own workout's name).
- **"How did that feel?" is a screen of its own**; −15, +15 and Skip rest are back once it is answered.
- **Lifting shows the heart rate, never its zone; "−16 bpm since your set" is gone.** Cardio keeps the zone (his names).
- The ring leaves the foot of the glass to the button: sets, warm-ups, the rest, a cardio's zones.
- **The round timer's setup screen is untouched** (his "this is better", 4 Dec 2026), violet ground included.

## Kept (earlier rulings)
One tap logs a set and starts its rest; what is saved is what was on the glass; every set not yet on the phone is said; the
build-up by row, All, Skip; −/+ by the lift's jump, the bezel by 0.25 kg; hold to end; the second tap inside 0.4 s; 48 dp of
touch for every control in a workout at 44 mm, 40 mm and the largest text.

## The build
`EdgeButton` (new), `FaceView` (ring, heart, zones, dial), `MainActivity` (screens placed by the design's own coordinates, 480
across), `LiftFlow` (the words). Checked by `test:watch-real`, which runs and draws the real app; `test:watch-flow`;
`test:watch-app`. Watch rebuild only.
