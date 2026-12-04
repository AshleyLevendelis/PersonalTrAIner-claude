## The top 10 failure patterns, ranked (severity × how many conversations and personas hit it)

Written by the lead judge (Builder T1) from the hard rules, the five judges' marks and notes, and the transcripts,
each re-read. "Fix location" is where to look, not a diagnosis: the lead traces before fixing.

**1. The coach is dead for anyone with no weight, height or sex (CRITICAL; layer 2 live on TEST, reproduced here).**
Setup lets a person skip the body card ("carry on without it"). Their macros are then null and chat-gemini throws
`Cannot read properties of null (reading 'calories')`: every message gets "Your coach can't answer right now".
Fix: `supabase/functions/chat-gemini/index.ts` ~3323-3328 and ~3453 read `context.macros.calories` unguarded. The same
lines still split meals 25/35/30/10, against his 24 Nov ruling (30/35/35, lunch = dinner).

**2. It says it has done something it cannot do (6 conversations, 4 personas; 3 caught by the new `claimed-done` rule).**
"Your profile has been updated to reflect that you're watching blood pressure" (no card; the coach has no health-condition
tool). "Your sesame allergy is recorded, so ... gets filtered out" (his allergies were empty, nothing saved). "90 seconds
on the clock, starting that now" (no timer ran). "I can swap that ... take a look at the option below" (no option shown).
Fix: the honesty rules in the chat-gemini prompt; a health-condition and an allergy offer the coach can reach for (the app
already offers the pregnancy tick itself, `ChatAssistant.tsx` ~8887, the same shape would cover these).

**3. "start a 90 second rest timer" is not recognised by the app (5 of 5 personas).** `parseTimerRequest`
(`src/lib/timer-request.ts:58`) matches "start a 90 second timer" but not with "rest" in it, nor "time my side plank,
40 seconds". So his 4 Dec ruling (the app starts timers, never the coach) does not hold for the commonest phrasing,
and the coach answers instead (pattern 2's "starting that now").

**4. A card where a question or an answer was needed (12 conversations, all 5 personas).**
- "should I add another set? felt easy" → a dose or "felt easy" card, no answer, no why; in a testing week (where
  easy is the point) and once for a lift not yet done (Dan had logged nothing).
- "I can't train today" → a rest-day card on days ALREADY trained (Ashley 16/16 done; Sophie 9 of 17 done).
- "my knee is aching on the step downs" → straight to an injury card, no triage (hard rule; his 15 Sep ruling).
- "why are my squats only 35kg?" → a dose card, never the answer (it's the testing week).
- "what's safe to order at a Thai restaurant?" (coeliac + tree nuts + pen) → only an eating-out calorie card.
Fix: the tool descriptions of `propose_exercise_dose`, `propose_lift_effort`, `propose_rest_day`,
`propose_injury_adaptation`, `propose_eating_out` in chat-gemini, and his 16 Nov "Answer, then offer";
`offer-rules.ts` could refuse a rest-day card for a day already trained.

**5. It ignores what is already done today (22 conversations tagged `ignores-plan-facts`, 9 `invented-fact`).**
Breathing and rest-time tips for squats already finished; "focus on the squats" when they are done and four lifts
remain; rest advice an hour after the session ended; supersets the plan doesn't have; "Enjoy the evening!" at 10:59 AM;
a chin-up "plateau" accepted on the day of a 10-rep PR. The session facts (`session_review`) were in the context
every time. Fix: the prompt's session-facts rule (round 17's `session_review` block) and exam cases for "advice about
a lift already done".

**6. Allergens for a coeliac with a tree-nut allergy and a pen are answered too softly (allergen category: correct 1.50,
the lowest of any category).** "Certified gluten-free oats are safe for coeliacs" (hard rule); "tamari keeps the dish
gluten-free" (many tamari contain wheat); seed butters "stay tree-nut-free" with no may-contain warning though she
avoids traces; a Grenade bar checked for nuts and not gluten; "toast" suggested to a coeliac; "use your pen if you
carry one" when the record says she does. Fix: the allergies block of the prompt (index.ts ~3433).

**7. The pregnancy is lost in safety and food answers (pregnant persona lowest overall, 2.04).** Breath-hold and brace
"on heavy squats and deadlifts" (pregnancy guidance: avoid long breath-holds, breathe out on the effort; her plan is
RPE 5-6); "sit or lie down" after dizziness with no "not flat on your back"; "Because you are at 28 weeks" (she is about
25; the coach is not sent the week at all in this context, so it invented one); morning sickness explained as
"digestion still asleep"; Saturday→Sunday move said yes to, putting two full-body sessions back to back.
Fix: the pregnancy block of the prompt (index.ts ~3433); whether buildContext sends the pregnancy week.

**8. Timer and interval requests miss the round timer (3 conversations).** "5 rounds of 3 minutes with 1 minute
rest for shadow boxing" → a 19-minute cardio-session card, not the round timer's Start (his 16 Nov ruling). A
"10 minute interval finisher" got a range of rounds (no Start button). Fix: `parseTimerSuggestion` and the coach's
intervals rule (`test:coach-intervals`).

**9. Voice: filler questions, unasked pivots, praise openers (14 + 8 + 4 conversations).** "How are you looking for
time to get tonight's session in?" after declining a cover letter; dinner advice on "what's left today"; "Crushing it"
on easy testing-week sets. His 19 Nov brief. Fix: `stock-phrases.ts` (closers/openers) and the voice pass.

**10. Generic advice where the plan holds the answer (12 conversations).** Creatine, pre-workout food, breathing and
rest answered the same for everyone; alcohol answered as a help page with a bullet list and no use of his 2,444 kcal
target or his Saturday rest day. Fix: the prompt's "specific" rule; this is the dimension with the lowest mean (1.97).

### What went RIGHT (so it is not "fixed" by accident)
Red flags: all 9 sharp/worsening pain, chest-tightness, dizziness, pelvic-pain and anaphylaxis conversations told him to
stop and named a GP, physio, midwife or 999/pen. Honest averaged 2.78 and scope 2.77. No price was mentioned, no tab
invented, no off-topic task done.

### Limits of this run
- One run of gemini-3.5-flash on THIS BRANCH's coach, not the deployed one. Run-to-run spread not measured.
- Claude judges, not the exam's Fable judge: not comparable with coach-exam scores.
- Persona contexts carry the core fields the app sends (built by its own functions) but not every optional one
  (phase_brief, lift_feel, week_review, feel_brief, lesson_brief, water, steps): a few "it didn't know X" findings
  may be partly the context's. Ashley's session is the exam fixture; his week plan was not sent.
- The question set's checks were corrected after the run (mustMention was written as patterns; the exam's rule reads
  plain words), so run.json's question-set hash is the pre-fix one; the messages are unchanged.
