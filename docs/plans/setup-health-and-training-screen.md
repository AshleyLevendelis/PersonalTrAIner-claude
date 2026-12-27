# One short health and training screen in setup (plan, 25 Dec 2026)

**His ruling, 25 Dec 2026: "Yes, add the screen to setup"** (asked one question, with my recommendation, after the
research report scored health screening 5.5 of 10). It narrows two rulings of 14 Nov for this one screen: "setup should
get shorter" and "fold into injuries, no new question". The five condition taps stay on the injuries card.

**The GP and 999 message below is approved: his ruling, 27 Dec 2026, "Yes, use that GP message as written".** Use it word
for word. Any other new medical wording (the clearance tap's words among it) is still his to sign off before it ships.

## The screen (right after the injuries card, before kit)
Title: "Quick check before I plan anything"
1. **"Do you ever get any of these?"** Chest pain or tightness / Dizzy spells or fainting / Out of breath more than the
   effort explains / None of these. Must be answered. It is safety, so no Skip and never a default: an answer not given
   is "not known", never "none" (the HEALTH_NOT_READ rule).
2. **"How often are you training right now?"** Not at the moment / Once or twice a week / Three times or more. Must be
   answered.
3. **"Do you play a sport or go to classes?"** (optional): a sport typed or picked, its days, and Hard or Easy. Empty is fine.

If any symptom is ticked, under it: "Please see your GP before you start training, and don't push through any of these. If you get
chest pain that doesn't go away, call 999. Until your GP has said you're fine to train, I'll start you with easy walks."

## What each answer does (CSCS mine; ACSM pre-participation screen: active now, known disease, symptoms)
- **A symptom ticked**: nothing is diagnosed and nothing is refused. The plan is the existing walking start, easy effort,
  no strength circuit, no intervals. Profile and Exercise show "My GP says I'm fine to train", which offers the rebuild
  to the plan their other answers earn. Stored as asked, with the date. The coach is told and may not lift it by chat
  without the same tap.
- **Not training now**: experience still picks the exercises; weekly sets start lower for the first block and hard
  cardio waits. With one of the five conditions as well, the GP line shows and hard work stays at 7 out of 10. No walking
  hold: UK guidance does not ask for clearance for stable conditions.
- **Training three times or more**: no change from today.
- **Sport**: the existing `otherSports` answer and its hard-day rules, asked instead of waiting to be volunteered.
- Food is not changed.

## The build
1. Migration (his to run): symptoms, symptom date, cleared date, current training; written through the retry helper,
   read with `select('*')`; every reader of the profile table grepped, the coach's server included.
2. One card holding three slots, in setup's own row and chip components; the summary lists each; Profile edits each.
   Existing users are asked nothing; Profile shows them as not answered.
3. Engine: one reader for "waits for a GP" used by generation, every rebuild, swaps, adds, own workouts, the workout
   designer, watch cardio and the coach. A hold that one road forgets is worse than none, so the check walks every road.
4. Coach: the safety record carries it. `onboarding-chat` and `chat-gemini` deploys.
5. Checks: the card in a real browser, a symptom plan on every road, clearing it, the not-known state, all broken on
   purpose; `measure:personas` before and after. Then an independent review.

Built after the weekly-volume wave of plans-to-nine lands, on top of it: both change the first block.
