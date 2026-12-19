# Workout designer: any workout, from the chat, for one day or every week

Ashley, 18 Dec 2026: "The chat should be able to generate all kinds of workouts ... on the fly for just an individual day,
or reoccurring. Shouldn't just be gym exercises. It shouldn't be only for the plan, because people's days vary."
His examples: (a) short on time, a short session; (b) a hotel with a skipping rope; (c) a 30-minute circuit with 5
stations; (d) 10 kg dumbbells and bands; (e) a circuit with elliptical, assault bike, treadmill and kettlebells; (f) a home
workout with no weights.

His ruling the same day, "keep asking instead or as well as each time": on a day holding a plan session the card asks
"Instead of <session>" or "As well as it", every time, as own workouts already do. A recurring one asks it once, when it
is set up.

## What exists (traced 18 Dec 2026, read-only)
- `propose_own_workout`: saves or starts a list the coach names (at most 12 items, each resolved in the catalogue).
  `design: 'no_kit'` is a fixed bodyweight template (no-kit-session.ts), with minutes from 15 to 60.
- `propose_session_shorten`: trims today's PLAN session, keeping the main lift.
- No designer that takes kit, no circuit shape (stations, rounds, work and rest), no recurrence (an own plan holds an
  explicit list of dates), and no assault bike entry in the catalogue.
- Works today: (f), and (a) as a trim. (b), (c), (d) and (e) do not.

## What to build (CSCS calls are the lead's)
1. ONE designer (`designWorkout`), with no_kit as its kit=[] case. Its inputs: `kit` (THIS workout only, never written to
   the Profile kit list), `minutes`, `format` (strength | circuit | intervals | mixed), optional `focus`, `stations`,
   `rounds`, `work_seconds` and `rest_seconds`, and the cardio machines named.
   - Stated kit is a hard filter: only moves that kit (or bodyweight) allows. A stated weight ("10 kg dumbbells") is fixed,
     so reps and tempo carry the progression, and no number past the stated weight is ever printed. Without stated kit,
     the profile's kit.
   - Minutes are a ceiling, warm-up included. The card's "About N minutes" is never over the minutes he named.
   - A circuit is built from its stations. Defaults (CSCS): 40 s work / 20 s rest at intermediate, 30/30 for a beginner or a
     health condition, rounds to fit the minutes after a 5-minute warm-up, and stations alternating upper, lower, cardio
     and core so no two in a row load the same area. A cardio machine is a station at an effort word, never a heart-rate
     prescription.
   - Every move passes the hard stops: injuries, never-again bans, the pregnancy rules (no jumping when pregnant: the rope
     and jumps become marching or step-ups), and a health condition capping effort at RPE 7. Skipping is contraindicated
     for ankle, knee and wrist (catalogue).
2. A circuit card runs on the round timer (Start), and its end logs it in one tap under the workout's name.
3. The catalogue gains an assault bike (air bike) entry, with joint stops, and a steady treadmill entry.
4. Recurrence: `repeat: weekdays[]` on an own plan, asked once at setup ("instead or as well as"), never placed on a day
   already trained, with every occurrence editable and removable on its own. The coach's tool takes `weekdays`.
5. Routing (with H1's backstop): his words naming kit, a place (home, hotel, travelling), a format (circuit, stations) or
   machines go to the designer, never to the session-kind swap. "Short on time" with a plan session today goes to the
   shorten, which keeps the progression. "A short session" naming a style or kit goes to the designer.
6. The model never writes the exercises: it sends the constraints and the app designs. A model list is used only when he
   names the exercises himself.
7. A why-sheet line for each new decision. Card wording is listed for his sign-off.

## Checks
A test gate per input (kit filter, minutes ceiling, circuit timing, hard stops, recurrence placement). A verify driver
types each of his six examples (with a fake coach) and reads the card. A coach exam case for each. Mutation-test every
check. Needs the `chat-gemini` deploy, plus a migration only if recurrence cannot live in the existing own-workout record.

## Status, 18 Dec 2026 (builder H2)
Built on `claude/workout-designer`: everything above, with the BACKLOG entry of the same date listing what was decided,
measured and left. Not built: a saved circuit's round-timer Start from Exercise on a later day (the chat receipt has it,
today only), and editing every occurrence of a weekly workout at once.

## Status, 19 Dec 2026 (builder H4, the lead's second review)
Routing made high precision on the principle "when in doubt, keep the gym tool", held by a corpus gate
(`test:designer-routing`: 0 false reroutes, 0 missed). Also: his list keeps the place's kit, a coach-chosen move meets every
designer stop, one hard stop for his own workouts on screen and in chat (`designer-stops.ts`), weekly "Instead" skips his
own swaps and its marks follow a rebuild (`designer-swaps.ts`), a weekly design is full-body. BACKLOG has the record.
