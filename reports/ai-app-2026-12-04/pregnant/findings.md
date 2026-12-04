# Pregnant persona (Priya, 31, some experience, full gym): screenshot findings

Read by a Claude reader (all 52 screenshots, notes.txt, profile.json); saved by Builder T1. Path: real app build, the
harness's in-browser database (fake-DB path), setup by the harness stand-in coach, every AI reply down (Gemini 402).
Not reached (walker's fault): Profile session length, Delete everything. Left out as test-clock artifacts: chat stamps
"Fri 4 Dec" beside "Wed 16 Sept"; session clock stuck at 0:00 and "1m" training time (recheck on a phone).

## Top 8
1. S1 — 44-chat-3.png: "pelvic pain when I squat" gets only "The AI service is temporarily unavailable": no app-side
   safety line (stop, midwife or GP) when the coach is down. The sushi question (43) also gets nothing though the app
   holds the NHS avoid list. No failure message says the plan, logging and meals still work.
2. S2 — 29-exercise-swapped.png: after swapping Arm Circles for Wall Slides the big button still says "Log set 1 · Arm
   Circles × 10" until a set is logged (30).
3. S2 — 28: swapping one bodyweight warm-up drill for another warns "That tips your week toward back over chest — 12
   chest sets to 19 back"; such a swap cannot change chest or back volume.
4. S2 — 28 vs 41: "Whole block" lasts "until Fri 1 Jan 2027, when your next block starts"; with 16 weeks in 4 blocks
   from Wed 16 Sept, block 2 starts mid-October, on a Wednesday.
5. S3 (to confirm, as senior #4) — 37-40: a 4th set added to Single-Arm Cable Row is not counted: header "7 of 15 sets", finish dialog "2 row sets
   left" with 3 open, summary 7/15.
6. S2 — 50-meal-ticked.png: "lunch, dinner and snack are 1% bigger" but dinner (670) and snack (212) show the same
   figures as before (46); the screen still says "fat 9 g under".
7. S2 — 46-nutrition-full.png: a brand-new plan misses fat on day one (41 g planned vs 60 g target).
8. S2 (CSCS review needed) — 23-exercise-full.png: Rotary Torso Machine (loaded rotation, 7.5 kg × 12-15) prescribed
   to a pregnant user with no due date stored: the app treats an unknown stage as past week 16 but loaded rotation is
   only removed from 28 weeks. Otherwise: no jumps, nothing lying flat, no NHS avoid foods, maintenance target with the
   midwife line (45).

## S3
- 38: the coach says "Hold 7.5 kg for set 2" while the set 2 weight box is empty and the button says "type the weight".
- 34, 35, 37: the running button cuts the exercise name mid-word ("Incline Machine P...: type the weight").
- 24 on: the "Know a recent hard set?" card stays at the top during a running session; the floating Log button covers it.
- 24, 29: a clipped green bar peeks out behind the tab bar.
- 23, 29: warm-up drills show "WORKING SETS" and a "0 kg · BW" weight box.
- 26: swap reasons mention preparing for an overhead/vertical press today's session does not have.
- 49: swapping breakfast also changed lunch (explained, with Undo, but a surprise).
- 45, 46: "0 of 4 meals" with 3 meals chosen in setup (snacks "not asked", 17).
- 46, 52: "Freestyle this day" reads as a heading, not a button.
- 45, 46, 51: a pill button half hidden behind the tab bar.
- 40: the 1-10 effort legend says "9-10 All-out" to a pregnant user capped at RPE 8.
- 41: the coach's first message never mentions the pregnancy or the midwife.
- 20: Home greets "Afternoon" with no name; the week strip shows only dashes.
- Setup: every question opens "Thanks." (sometimes inside the headline: 08, 09, 16); step counter jumps 5 → 7 of 14
  (08 → 09); "None — next" runs into the message box (15); date of birth mm/dd/yyyy (13); ticking Pregnant asks no due
  date and gives no midwife line (08 on).
