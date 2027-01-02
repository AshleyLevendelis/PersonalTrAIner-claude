# Exercise demonstrations: MoveKit Complete

**His decision, 1 Jan 2027: "Yes" to MoveKit's Complete Pack** ($319 in that day's sale, $399 normally; he buys it himself). Over the
Gym pack (604, full list not visible), hand-picked YouTube videos, filming our own and AI-made video. NOT BUILT, not yet confirmed bought.

**Both, on every exercise: his decision, 2 Jan 2027, "have the movekit and a youtube video, both options"**. How to shows the MoveKit clip
first and "Find a video on YouTube" under it. The button stays on every exercise, with a clip or without one; an exercise with no usable
clip shows the button alone. The button is the existing one (his 17 Nov "YouTube search"): a search in a new tab, not a hand-picked video.

- **Coverage, matched by NAME only** (their sitemap, 850 names): 109 of our 272 exactly, about 229 (84%) with close names, 133 of the
  148 the blueprints use (90%). Each close match must be LOOKED AT before it is wired: a wrong movement is worse than none.
- **No match, keep the YouTube button**: Deficit Push-Ups, Table Row, Single-Leg Sliding Leg Curl, Iso-Lateral Kneeling Leg Curl,
  Multi-Hip Machine, Spanish Squat, Banded Terminal Knee Extension, Chair Leg Extension, Seated Short-Arc Quad Set, Overhead Carry, Loaded
  Backpack Walk, Farmer Squat Hold, Calf Raises (Bodyweight), Band Tricep Pushdown, Ab Wheel Rollout, Ankle Alphabet, Banded Ankle
  Dorsiflexion, Wrist Circles, Banded Wrist Extension, Banded Wrist Flexion, Isometric Grip Squeeze, Side-Lying Hip Abduction, Bodyweight
  Squat Marches, Band Pull-Aparts, Single-Arm Band Pulldown, Prone Hamstring Curl, Reverse Nordic Curl, Wall Sit March, Single-Leg Calf Raise
  Hold, Cushion Chest Squeeze, the four Backpack raises, shrug and press, Cable Y-Raise, Single-Leg Leg Extension, Landmine Rotation,
  Half-Kneeling Single-Arm Dumbbell Press, Dumbbell Woodchop, Dumbbell Squeeze Press, Suitcase Deadlift, Smith Machine Romanian Deadlift,
  Smith Machine Hip Thrust.
- **Licence (v1.3, movekit.com/license)**: perpetual, commercial, one branded app; offline playback inside the app is allowed (section 3).
  Forbidden: publishing the files as a list, feed, directory or REPOSITORY. This repository is public, so the files NEVER go in it: not in
  `public/exercise-demos`, not on a branch. Private storage, signed addresses for playback, kept on the phone once seen.
- **Files**: H.264 MP4, 1936 x 1072, 7-10 s, no-sound loops, plus a poster. Two sample clips at 480 px wide came to 18 and 36 kB, so the
  whole wired set should be around 10 MB.
- **To build, after the blueprints work**: an upload script for his machine (shrinks, renames, uploads to a private bucket on both
  projects), a migration for the bucket and its read rule, a name map on the catalogue, the player on How to with the poster first and
  reduced motion respected, an offline copy of this week's exercises, and a check that no clip file is ever committed.

## Checked by eye, 1 Jan 2027 (replaces the name-only counts above)

Bought the same day; its API key is saved on the cloud environment (never in the repo). Every candidate clip was looked at as still frames:
203 show the exercise, 15 more show it with a harmless difference to caption (`differs`), 54 have none and keep the YouTube button: **218
of 272, and 126 of the 148 the blueprints use (85%)**. The map is `exercise-demonstrations-map.json`. The lead re-read 30 of the 126 at
random: 30 right. Rejected as misleading: the library's chin-up (looks like a wide pull-up), one-arm landmine press (presses sideways),
both-sides clips for one-sided moves, a diamond push-up for a close-grip one.
Shrunk to 640 px the 216 clips and posters are 15 MB in all. Stills cannot prove tempo: play each once before it ships.
The API answers 403 (a checkpoint) after a burst: ask for about 50 links a request and wait.
