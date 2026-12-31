# The coach answers what is asked (his report, 31 Dec 2026)

His words, with nine screenshots: "So many issues with the chat. The chat isn't acting like a smart AI. It seems like it can only give pre prepared
responses rather than respond to whatever is asked." He was right: he asked for ONE thing, his missed push day today instead of legs, and never got it.

## The conversation (a training Thursday with "Squat & Carry"; Monday's "Push & Press" was missed; Saturday a rest day)
1. "Could I have a upper body worjout for today instead?" -> offered a "bodybuilding session" that OPENS WITH BARBELL SQUATS.
2. "Move Monday's push session to tofay" -> "I can only swap meals between today and the next six days". A typo sent it to the MEAL tool.
3. "Move Monday's push session to today" -> "I can move Monday's Push & Press ... It'll swap places with today's Squat & Carry ... Want me to?" and no card.
4. "Move last Monday's push session to today" -> "Thursday already has a session, so Saturday is the next day free". It had just offered the opposite.
5. "No. Do push and press today" -> the squat session again, with "There's no Push & Press in the app's exercise list".
6. "Move Saturdays workout to today" -> a canned paragraph about reps and weights with "It's felt easy / About right / It's been hard".
7. (asked again) -> "I can swap those two around. Want me to?" -> "Yes, swap them" -> the SAME question again -> "Yes please".
The Exercise screen offered only "Do it Saturday", never today.

## Causes found so far (the lead, reading 559b40fa)
- A move only ever takes the next FREE day (session-move.ts, his 8 Sep ruling), though his 28 Nov ruling ALLOWS a busy day with a warning. No tool swaps two days.
  So the coach offers in words what it has no tool for; plan-promise.ts turns that into another offer; his yes finds no card; it loops.
- plan-promise.ts PLAN_SCHEME_FLOOR replaced an answer about moving a day with a paragraph about weights: a false match, and a canned last resort that answers nothing.
- session-kind.ts reads a session's NAME as an exercise, and "upper body" as the kind "bodybuilding", keeping leg lifts.
- The meal-day tool has no check that his words are about food.

## Measured live (31 Dec 2026, the real handler and model, the real chat, an invented person; 570 model calls)
His nine messages, five times, and 62 everyday messages. Before: Push & Press reached today 0 of 5, one run swapped a DINNER on his "Yes please".
After: a correct card for it on screen by his third message in 5 of 5; the yes that follows applies whichever card is open.
The model invented a tool ("propose_session_day_move") because two real ones had half the name each; the retry then went to the meal tool.

## What was built
- Server: `hand-back.ts`. One more go with the tools on for: a tool that does not exist, a meal tool on words with no food, a tool his words do not license,
  an offer in words where he asked for the thing, a yes that called nothing. `tool_refused` from the phone. A busy model (503, 429) is asked once more.
- Checks: `strip` on the plan-promise and main-lift checks; then his question asked again; the canned paragraphs are no longer reachable there.
- App: `planDayChange` (session-move.ts), `writeDayChange` / `undoDayChange` / `dayChangeStands` (daily-tracking.ts); the same move column, no migration.
- After the independent review: the phone's reading of his words into a session (`sessionHeSays`) is deleted, the tool descriptions say it; a day given to an
  activity or a chosen rest gives that mark up (said on the card, back with Undo); "both" with a later session rests that session's own day.
- Deleted: the "a day cannot take a second session" rule from the prompt and the tool.

## Left open
- Two asks in one message: only the first tool runs. The present model with low thinking sends both calls; running both is not built.
- A session stays inside its plan week, so a plan that began mid-week still cannot bring last week's Monday forward.
- No thinking or model was changed. With low thinking the present model's FIRST call was right on 8 of 8 hard messages against 3 of 8 without; the owner's cost to approve.
