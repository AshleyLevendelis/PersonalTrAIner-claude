# The body look (phone)

His pick, 1 Jan 2027: look "I, The body", then "Build the body look". Turned down on the way: dials everywhere, pictures
everywhere ("too many icons and looks too childish"), a plain one. The one thing he liked in the first was the plate
calculator's loaded bar, so the bar is in this one. The drawing: `docs/design/phone/body-look.png`.

## What it is
- **One figure, today's.** It stands at the top of Home and beside the session on Exercise, and lights the muscles today's
  lifts are aimed at; what only helps is dim. Push day chest and shoulders, leg day cropped on the legs, pull day the
  back, a rest day unlit. A woman's app draws a woman. Read off the same muscle map as the exercise sheets.
- **No boxes round the main thing.** The session's name, large, in one colour, on the page; panels are glass with depth.
- **The set he is on, in big**: weight and reps with − and +, and the bar as it should be loaded. It types into the row's
  own boxes; it holds no numbers itself.
- **The rest is the watch's violet**, a bar that drains.
- One lettering everywhere (the watch's), figures of even width. The typewriter face is gone.
- Every theme draws the figure from its own colours, light ones included.

## Rules it keeps
His earlier rulings: no rings on today's workout, Start as the one big button, 44px taps, nothing removed, "N of M weeks"
and never a streak, the week list only when asked. The figure fades before the words begin, so they always read.

## Order
1. Home, Exercise, lifting, rest, the tab bar, the shared card. **Built.**
2. Nutrition: four tall bars in place of the five rings (this replaces his 11 Nov "one circle with all the rings"), the
   calories as the big number. 3. Chat. 4. Tools. Then a full sweep before any merge.

## Held by
`test:body-look` (the figure over generated plans, the bar's sum, the themes), `verify:body-look` (the whole app booted).
The women's figure is from react-native-body-highlighter (MIT, licence in the file), as the man's is.

## Part 2, built 2 Jan 2027: Nutrition, the chat and Tools (his "now do nutrition, chat and tools")
- **Nutrition**: the calories left as the big number on the page, then a tall bar each for protein, carbs, fat and water; the planned day and the week rows use the same bars. Meals in one glass panel.
  One wide "Log food or a drink" button, on the first screen; the drawing had it under the meals, where it would be a scroll away.
- **Chat**: no avatar or line in the header, his bubbles plain as he ruled, a glass message box. An answer to HIS message that names exactly one lift carries that lift's muscles (`src/lib/reply-lift.ts`). Never on a
  message he did not ask for, an offer, or a turn about pain, a symptom or seeing somebody.
- **Tools**: the plate calculator first, large, with the loaded bar; four timer tiles showing what each is set to; a small figure, both sides, of the last seven days beside Your program and Session history.
- Labels in sentence case on all three, and wherever the app's shared label style is used.
- **The page light is on the app's ground, not a layer of the page**: a layer trapped the meal sheet under the tab bar, and "I ate this" could not be tapped. `verify:nutrition-3a` 21 caught it.

## Part 3, built 2 Jan 2027: setup and Profile (his "now do profile and setup")
- **Welcome, and the wait while a plan is built**: two people, a man from the front and a woman from the back, because the app does not know yet who it is talking to. They take the room the words leave, so they
  have faded where the words begin on any phone and text size. While the plan is built their muscles brighten and dim (still under reduced motion).
- **Setup's questions**: no figure, by decision, and never beside injuries or health. Glass answers, the mint pill for Next, his last answer plain as in the chat, the summary as a list with its answers on the right.
- **Profile**: the name large, the three numbers, and his body (or hers) lit by what this week's plan trains, in place of an initial in a ring. Glass groups and keys; no emoji on the injury and diet choices, as setup has none.
- Presentation only: no question, answer, row or control added, moved or removed.

## Part 4, built 2 Jan 2027: his comments on the design (then "Build them into the app")
- **Nutrition**: one circle of rings again, protein, carbs, fat and water, each named beside it with its number and what is left. The planned day and the week rows use the same circle.
- **Lifting**: his old rows in the new look. A row per set: weight, reps, a tick; done is tinted, the one to do is outlined and its tick filled. The big − / + panel and the bar are gone. One "Plate calculator"
  button under the sets opens it at the next set's weight.
- **Tools**: the timers first, the plate calculator under them, its weight written on every plate at both ends.
- Picture: `docs/design/phone/body-look-part4-built.png`.

## Part 5, built 2 Jan 2027: the review's eight (his "fix all eight and show me pictures first", then "Put them live")
Pictures: `docs/design/phone/review-exercise.png`, `review-nutrition.png`, `review-home-large-text.png`.
- **The list comes sooner.** Exercise: one Trainer at a time before a session starts (the plan's offer, else the line about the sets), the week's note as
  its first whole sentence with "More", the other notes inside it. Nutrition: "+ Water" beside the number, smaller rings, a slim resize offer with its
  meals behind "Details", the planned total and Freestyle under the meals.
- **A gap is said once.** While the offer names the calorie gap the total says none; a gap the offer does not name (protein) is still said.
- **No label under 12px, none in capitals** (the round timer's big words aside). Five tabs and the chat's name fit 360px at the largest text.
- **Not by colour alone**: a tick is done, a cross missed, a dot to come, a dash rest, on Home and Exercise.
- **"Bodyweight" said once**; an empty box reads "No weight", or "Assisted" on an assisted lift.
Held by `test:body-look` ("the review's eight"), `verify:body-look`, `test:home-2c`, `verify:day-verdict` 4, `verify:meal-refit` 1d2.
