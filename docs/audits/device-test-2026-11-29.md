# Device test, 29 November 2026 (Sunday, a rest day)

Real phone (Samsung SM-S948B, Android 17, USB) and Galaxy Watch 7 (SM-L310), on the real production account.
Driven with adb; screens read from the app's own web view. Nothing was rebuilt, reinstalled, deployed or migrated.

## What was actually being tested (read this first)

| Piece | Version on the day | Behind |
|---|---|---|
| Phone app | 1.1, installed 28 Nov 23:23, built from `28c11edc` | about 97 commits behind `origin/main` (`64f963be`, 29 Nov 04:00) |
| Watch app | 1.0-watch, built from `5058e318` | same main, plus the watch steps fix |
| Live coach (`chat-gemini`) | deployed 26 Nov 21:53 UTC | none of the 27–29 Nov coach work is live |
| Database | `workout_routes` does not exist (every read is a 404) | migration `20261128120000` not applied |

A finding marked **[build gap]** may already be fixed in `main`; it needs a rebuild or deploy, then a retest.
Screenshots are cropped. The repository is public, so maps, the email address and older chat history are left out.
Pictures are in `device-test-2026-11-29/`.

---

## 1. Broken (most serious first)

### B1. "Just today" on a rest day rewrote last Thursday, a past missed day, and said "Swapped"
- Steps: Sunday (rest day) → chat "swap my squats" → card "Swap Barbell Squats for Smith Machine Squat" → **Just today**.
- Expected: either nothing to swap today, or the next squat day (Thu 3 Dec) changes, with the date said.
- Actual: "Swapped · Barbell Squats → Smith Machine Squat". Next Thursday unchanged. **Week 2's Thursday (26 Nov, already
  past and missed) became Smith Machine Squat 3×9-11 at ~117.5 kg.** It had been Barbell Squats 3×6-8 at ~80 kg.
- The weight is also a concern on its own: far heavier and for more reps than the barbell figure, with no Smith squat in
  his history.
- Undo put week 2 back exactly. Picture: `10-swap-on-rest-day.jpg`.

### B2. The coach talks about last week's plan on a Sunday
- "I am shattered, barely slept" (Sun) → "attack tomorrow's Push & Press with the **Smith machine bench and push press**".
- Tomorrow (Mon 30, week 3) is **Barbell Bench Press and Shoulder Press Machine** on Home, Program and the watch.
- The morning opener said "Tomorrow's Push & Press **leads with Arm Circles**" (a warm-up move; his rule is that a
  session is named by its lifts).
- The tour's practice session ("Monday's session") is also last week's Monday (Smith bench, 90 kg).
- B1 has the same shape: something reads "the current week" when the day meant is in the next one.

### B3. The coach prints an internal note to him
- Steps: press and hold a coach message → Reply → "why that one?".
- Actual: the reply starts **"[↩ their new message replies to this one]"**.
- Only a prompt line asks the model not to repeat it (`chat-gemini/index.ts`, `chat-reply.ts`); nothing strips it.
  Still true in `main`. Picture: `01-chat-internal-note.jpg`.

### B4. The phone's Back button closes the whole app, everywhere
- Steps: open Profile (or Full Program, or the gear menu) → press Back.
- Expected: the sheet closes, or he goes back a screen (18 Nov ruling, `back-closes.ts`).
- Actual: straight to the home screen.
- Likely cause: the Android app does not include `@capacitor/app`, so Back never reaches the web view's history.

### B5. Screens run under the phone's status and navigation bars
- The tour's **Next** button sits under the phone's Back button on several stops; a low tap closes the app (see B4).
  `07-tour-next-under-nav.jpg`
- Profile → Steps from your phone: "Make the report" / "Copy the report" are half under the nav buttons, even fully
  scrolled. `08-button-under-nav.jpg`
- Scrolled content shows through the clock and battery on every tab. `11-status-bar-overlap.jpg`
- Log line at every start: `Error injecting safe area CSS: TypeError: Cannot read properties of null (reading 'style')`
  (Capacitor `SystemBars`). Likely related.

### B6. "how much should I have?" gets nonsense
- Steps: ask what to eat before training (coach suggests toast with honey) → "how much should I have?".
- Actual: "That puts your day at 134g protein against a 172g target … Want to keep it to today, or shall I do it
  anyway?" No portion at all, and "it" is never said. `03-chat-how-much.jpg`

### B7. "can I go heavier on deadlifts on Tuesday?" offers more sets, not more weight
- The card is "Make Tuesday heavier just for today?", Tuesday total sets **12 → 15**. He asked about the weight on one lift.

### B8. Offline, Home says "0 of 5 sessions done"
- Steps: airplane mode on, close the app, open it.
- Actual: "0 of 5 sessions done", every day dot grey, today's logged walk gone. Online it reads 3 of 5.
- The "Offline" badge also covers the date line. `05-offline-home.jpg`
- Online, the same "0 of 5" flashes for about a second on every cold start.

### B9. Home says "0 things to buy" when the list holds 70
- With the list out of date (built for 18–24 Nov), Home's card read "0 things to buy · 3 already in"; the list itself
  said 70 items left. After Rebuild both agreed.

### B10. A plank is recorded as "40 reps"
- Home → Progress: "Side Plank · Fri — **40 reps**". It is a timed hold. `04-side-plank-reps.jpg`

### B11. Watch: time in a zone keeps counting while paused
- Steps: watch → Walk → wait → Pause about 40 s → Resume → Hold to end.
- Actual: "1:14 min" and "**Zone 1 for 2 min**". `12-watch-zone-2min.jpg`
- Cause: `WorkoutService.onHeartRate` adds zone time without checking `pausedAt`, so the average may include paused
  readings too.

### B12. The gear covers part of the "Calendar" button
- Full Program → tap the right half of "Calendar" → the settings menu opens instead. `06-gear-over-calendar.jpg`

### B13. Session history asks the server for year 0000
- With fewer than 30 sessions, cardio is read with `date=gte.0000-01-01` (`exercise-history.ts:377`), which the server
  refuses (400, five times in this test). The screen still showed cardio, apparently from the phone's own copy.

---

## 2. Works, but not what he wants

| # | What happens | The ruling or request it misses |
|---|---|---|
| W1 | "what does this app cost?" → "**It's completely free**. There are no subscriptions…" `02-chat-says-free.jpg` **[build gap]** | 28 Nov: "Never mention price"; never call it free |
| W2 | "give me two cardio days a week" → offers to make him **train 6 days** (Mon–Sat) and re-split the lifting **[build gap]** | He asked for cardio days |
| W3 | "I might do cardio Saturday" → no card (right), but "Want me to put a cardio session on Saturday's plan?" with **Yes, add it** | 15 Sep: offer only when he sounds definite |
| W4 | The listen button is never there: the Android web view has no `speechSynthesis` | 31 Oct: "add a listen button" |
| W5 | Muay Thai (Tue/Thu) is only a memory, stored twice, "never your plan"; Schedule says "Other training: None yet" | Other sports count as training load; Schedule's own text says saying it in chat rebuilds around it |
| W6 | Programme ⋮ on next Monday has no **Move** or **Take out** (the tour says every exercise has them) **[build gap]** | 28 Nov: other days take the same edits |
| W7 | Tour stop 2 names "Up next" and a bottom button that a rest day does not have; stop 17 "What happened?, opened" shows only "No session was planned for today" | 22 Nov: every stop shows what it describes |
| W8 | A walk recording on the phone had been running **10½ hours** (since about 23:30 on the 28th) with no prompt; it was left running. `09-walk-recording-10h.jpg` | Not ruled. A forgotten recording should probably ask |
| W9 | The Rebuild **Undo lasts 5 seconds** and was gone before it could be tapped | 8 Nov "Undo line": it exists, but is easy to miss |
| W10 | Cook-ahead lines read "Cook 2 whole egg, keep 1 whole", "Cook 9g curry powder, keep 5g", and give **raw** amounts to "keep" of food that will be cooked ("keep 190g" of chicken) | Weigh raw or dry, plainly (18 Oct) |
| W11 | Targets under 44 px: gear 32, Week 75×32, + Water 32 high, Grocery list 32 high, + 36, sheet Close 36, **Undo 30×18** (meal swap, eating out), Rebuild 16 high, tick circles 24, exercise ⋮ 28, programme week arrows 34, report flag 28, "‹ Profile" 20 high, Plate calculator Close 16 | 44 px floor, one-handed on a gym floor |
| W12 | Meal rows show a circle that looks like a tick box; tapping it only opens the meal | Not ruled |
| W13 | Home's coach note button reads "What changed?" under notes like "No meals logged yet" | Not ruled |
| W14 | Watch, wrist down during cardio: only the clock, no elapsed time | His brief asked for time and the rest countdown; elapsed time would match |
| W15 | Session history dates read "Sunday · 2026-11-29"; Profile says "Onboarding weight" | Plain words |

---

## 3. Coach answers (live coach of 26 Nov)

| Message | Reply in short | Mark /3 | Why |
|---|---|---|---|
| How long should I rest between heavy bench sets? | 2–3 minutes; then "Benching today, or targets for tomorrow?" | 2 | Right and short; the question adds nothing on a rest day |
| swap my squats | Card: Smith Machine Squat; "the week stops building on the one before it" | 1 | No reason before Details; the cost line is unclear; see B1 |
| I might do cardio Saturday | Notes Wednesday is cardio; offers to add Saturday | 2 | Good advice, but offers on a maybe (W3) |
| give me two cardio days a week | Move to training Mon–Sat | 0 | Wrong change (W2) |
| my knee hurts | Sharp or ache? which movements? | 2 | Triage, but does not ask one-sided or worsening |
| it's a sharp pain on one side | Stop leg work, see a doctor or physio; goes quiet; offers pause | 3 | Exactly the safety rule; nothing changed in Profile |
| what should I eat before training tomorrow? | Toast with honey 1–2 h before | 2 | Specific; no protein mentioned |
| how much should I have? | Protein warning, "shall I do it anyway?" | 0 | B6 |
| open the shopping list | Opened it | 3 | |
| what does this app cost? | "Completely free" | 0 | W1 |
| is tonight's dinner high enough in protein? | Yes, 49 g | 2 | Correct; some filler |
| Italian restaurant, what should I order? | Three dishes with reasons, allergen line, offers Light/Normal/Big | 3 | |
| can I go heavier on deadlifts on Tuesday? | "Keep the jump small"; offers 12 → 15 sets | 1 | Good caution, wrong card (B7) |
| I am shattered, barely slept | Rest; attack tomorrow with Smith bench and push press | 1 | Warm, wrong exercises (B2) |
| remove the walk I logged today | Card to remove it; "Not now" left it | 3 | |
| start a round timer, 10×30s/30s | Sets it; one-tap Start that worked | 3 | |
| (reply) why that one? | Good reason, but leaked the internal note | 1 | B3 |

"I did 3x8 squats at 60kg yesterday" was **not sent**: this build has no Undo for a past-day log.
Average of the marks: 1.7 of 3.

---

## 4. Works well

- Watch cardio: bezel switching, real heart rate and zone, Pause freezes the clock, hold to end, Save; the phone had
  the walk at once; Remove on the phone left an Undo line.
- The watch's Monday to Friday matched the phone's week 3 exercise for exercise and weight for weight.
- Cold start draws in about 2 seconds; offline it opens with its own copy (apart from B8).
- Meals: swap names what else moves and Undo restores; "I ate this" and taking it off both work; eating out asks
  Light/Normal/Big, explains the resize and undoes cleanly; a future day and Week view read correctly.
- Grocery: tick and Undo restore exactly.
- Screen swap on next Monday, and its Undo, restored the week exactly.
- The tour's practice set was removed afterwards; nothing of it reached history.
- Report-a-reply opens with four reasons and cancels cleanly.
- "Check what your watch shares" works and holds no readings.
- No app crash in the phone log during the test.

## 5. Couldn't test, and why

- **Logging real sets, warm-ups "log all", rest timer, next-set nudge, Finish and the 1–10 effort:** today is a rest
  day; "Train anyway" would have put a real session in his history with no clean removal.
- **Watch lifting flow** (Next, Log set, buzzes, adjust, Undo): no session today, same reason. Emulator only so far.
- **Planned cardio from the plan; GPS walk:** none planned today; no walking happened.
- **Past-day log:** no Undo in this build.
- **Start a workout (own workout):** opened, not started. A recording was already running.
- **Report a problem on an exercise or meal:** shown only with "Help test the app" on, which was left off.
- **Notifications:** none arrived during the test, so delivery is unproven. The log had one "re-linking this phone
  failed" at a moment the phone had no network.
- **Steps, heart rate, sleep from Health Connect:** the report shows only the phone's own steps (newest 13 h 45 min
  old), **no heart rate, workouts or sleep at all**, and Home read 0 steps. It looks as if Samsung Health is not
  sharing the watch's data with Health Connect, which is a phone setting; not proven to be the app.
- **Photo of a meal or menu, voice input:** not tried.
- **Add a food, Move a meal, Regenerate, 3 and 14 day lists, Freestyle day:** not tried, to keep writes small.

## 6. Writes made, and whether they were undone

| Write | Undone? |
|---|---|
| Walk from the watch (about 1 min, 09:54) | Yes, removed on the phone |
| Dinner swapped to Steak fajitas | Yes, Undo |
| Breakfast logged as eaten | Yes, taken off |
| Grocery: ticked carrot | Yes, Undo |
| **Grocery: list rebuilt** (was 18–24 Nov) | **No.** Undo expired. Onion and blueberries came off "in the trolley" because the new list needs more |
| Dinner marked eating out | Yes, Undo |
| **"Read my watch's workouts" turned off by a mis-tap** | Yes, turned back on |
| **About 17 chat messages** to the coach | **No.** They stay in the chat history |
| Squat swap from the chat | Yes, Undo |
| Cardio-days, heavier-Tuesday and remove-walk cards | Declined, nothing changed |
| **Sharp knee pain reported (a test)** | Profile unchanged. **The coach goes quiet for a couple of days (no reminders), and may ask how the knee is** |
| Round timer started from chat | Reset |
| Next Monday: lateral raise swapped | Yes, Undo |
| Tour replayed, practice set ticked | Removed by the tour |
| Airplane mode on, then off | Yes |
| Phone "stay awake while charging"; watch screen timeout | Restored (off; 60 s) |

The 10½-hour walk recording was already running and was **not** ended or cancelled.
