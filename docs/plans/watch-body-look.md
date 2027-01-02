# The watch: the phone's body look (1-2 Jan 2027)

His words: "make the watch ui match the phone", then of the drawing (`docs/design/watch/body-look-2027-01-01.png`), **"Build this watch look"**. It replaces the dial of `watch-round-timer-look.md`.
Real screens: `docs/design/watch/body-look/built.png`.

## What it is
- **Home**: today's figure, cropped to shoulders or legs, fading before the workout's name; cardio and timers as round keys beside it. No figure (nothing to lift, or an older phone): the name large, as before.
- **The set**: weight x reps, the loaded bar, the sets as bars. The bar gives way where the lift's name is long or a set is still to be sent.
- **Changing it**: the bar follows the weight, with "Each side: 25, 15, 2.5". Where plates do not make it, no bar.
- **A rest, a hold, planned cardio**: one thick bar. Violet for a rest.
- Sentence case. His round timer's setup and its full-colour phases are not touched.

## Who knows what
The PHONE sends, for today and each day ahead, `figure` (whose body, which side, where cropped, lit, dim: `session-muscles.ts`, Home's own reader) and a lift's `bar` (`drawnBarKg`). The watch only draws.
The shapes are written from the phone's by `scripts/gen-watch-body.ts` and held equal by `test:body-look`. Either app may be older than the other.
