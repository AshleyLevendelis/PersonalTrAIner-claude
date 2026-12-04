# Dumbbell persona (Dan, 42, home dumbbells + bench, fat loss): screenshot findings

Read by a Claude reader (all 40 screenshots, notes.txt, profile.json); saved by Builder T1. Path: real app build, the
harness's in-browser database (fake-DB path), setup by the harness stand-in coach, every AI reply down (Gemini 402).

**Walker gap:** the fixed test date (Wed 16 Sept 2026) was a rest day for this persona (Mon/Tue/Thu/Fri), so the lifting
flow (start, ⋮ swap, log sets, Add set, Finish, rating) and Profile's session length / Delete were not reached. Not an
app fault. Also the walker ticked only "Flat bench" on the Minimalist kit screen and its max-dumbbell answer was never
asked, so finding 3 is partly the walker's answers.

## Top 8
1. S2 — 22-home.png / 24-exercise-open.png: both week strips show "–" (rest) on Thursday and Friday, which are training
   days, while the same screens say "Pull & Hinge · Tomorrow".
2. S2 — 22-home.png: "0 of 0 sessions done", with Thursday and Friday still due this week (should be 0 of 2).
3. S2 — 07/09 setup + profile.json: setup cannot record "dumbbells + flat bench": Minimalist says "no barbell or bench"
   and pre-ticks kettlebell, bands, pull-up bar and weighted bag; nothing asked the heaviest dumbbell, so
   max_dumbbell_kg is null.
4. S2 — 37-meal-swapped.png: swapping breakfast (+9 kcal) also replaced lunch with a different dish ("BBQ wrap is now
   Cobb salad"); his 10 Oct "Resize, else leave" says the other meals are resized or left, never swapped.
5. S2 — 31-chat-2.png / 32-chat-3.png: after the first failure, later chat errors say only "The AI service is
   temporarily unavailable", without "your plan, logging and meals still work" (his 1 Dec ruling).
6. S2 — 32-chat-3.png: "start a 90 second rest timer" went to the coach and failed: the app's own timer command does
   not recognise "rest timer" (also found by layer 3).
7. S2 — 30-chat-1.png: the coach-down answer to "I've only got 20 minutes tonight" says only "Today is a rest day"; no
   pointer to the optional cardio or "Train anyway" the Exercise screen offers.
8. S3 — 17-setup-dietaryPreferences.png: the "None — next" button overlaps the text box; the heading touches the
   progress bar.

## More (S3)
- 04–18: setup's progress total jumps from "of 14" to "of 15" partway.
- 09: the kit summary line is cut off ("…Weig...").
- 14: date of birth field in US format (mm/dd/yyyy); a birthday (3 Sep 1984) the user never typed is saved (likely the
  stand-in coach).
- 29: chat says "Fri 4 Dec" while every screen says Wed 16 Sept; Home says "Afternoon" beside 7:44 PM timestamps
  (likely the harness clock; confirm).
- 22/24: "Zone 2 Aerobic Base … ~60-70% max HR" is jargon for a novice with no heart-rate device.
- 25: three overlapping ways to log rest-day cardio (the card's own row at 35 min, Walk/Cycle/Swim chips at 30 min,
  "Make Wednesday a cardio day").
- 24–28: Exercise header truncated ("B1 · …"), hiding the phase name.
- 36: "I ate this" stays pinned over the swap list and would log the current meal, not the one browsed.
- 33: "0 of 4 meals" after "3 meals" was answered; the added snack is unexplained on Nutrition.
- 38: "Freestyle this day" floats with no clear meaning.
