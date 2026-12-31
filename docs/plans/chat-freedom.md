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
