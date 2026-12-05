# Tidy-up proposal: the watch, the tour, settings and Home (batches 3 and 4)

Builder U2, 4 Dec 2026. DESIGN ONLY: nothing here is built. Pictures are 390x844 mock-ups drawn with the app's own
styles (`.tour-harness/tidy-mock.tsx`, photographed by `tidy-shots.mjs`); they are sketches, not the real screens.
Each item: **the recommendation**, then the alternatives. Source: the app map's findings (app-inventory.md) and U1's list.

## Batch 3: the watch app, and a tour that shows what the app does

### 1. Where the watch app is explained — `watch-sheet.png`, `web-phone-watch.png`, `home-watch-card.png`
- **Recommend: a "Watch app" row on Profile (new "Phone & watch" group) + a tour stop that opens it (phone app only) +
  the coach told (E8).** The sheet says what the watch does in one line, four install steps (phone app from Google
  Play; on the watch, Play Store, "Apps on your phone", Personal TrAIner, Install, same Google account; open Exercise
  once a day), what it works with (Wear OS, e.g. Galaxy Watch 4+, Android phone; not Apple Watch yet), and when the
  watch was last heard from. On the website the group is one row, "Needs the phone app", saying what it adds and where
  to get it.
- Alt A: also a one-time Home card in the Android phone app ("Got a Wear OS watch? · Set it up · Not now"), gone for
  good once dismissed or once the watch app is seen. Not recommended: his 30 Oct "less is more" on Home, and the app
  cannot know who owns a watch.
- Alt B: Profile row only, no tour stop.

### 2. The tour, 22 → 27 stops (26 on the website) — `tour-list.png`, `tour-grocery.png`, `tour-start.png`
Every new stop OPENS what it describes (his 22 Nov ruling), as the existing ones do.
- **New**: Shopping list, opened (after the meal sheet) · Start a workout, opened: your own workout or cardio with
  steps and heart rate picked up (after What happened?) · Tools rows: program, session history, shopping · Reminders,
  opened (after Profile) · Phone & watch, opened, phone app only (after Reminders).
- **Changed**: the Exercise stop says "today and the next six days; the arrows or a swipe go back and forward" (it
  says "this week's days", stale since 15 Nov). The plate stop: "set the bar to your handle's weight and it works for
  adjustable dumbbells too" (true: the bar weight is editable; it was a bare claim). The Profile stop names the new groups.
- Alt A (shorter, 24): fold the three About tabs into one stop and the Tools rows into the timers stop.
- Alt B: add only shopping list, Start a workout and the watch (25), leaving reminders to the Profile stop's words.

## Batch 4: settings, Home and the small things

### 3. Profile groups and names — `profile.png`, `profile-2.png`, `profile-3.png`
- **Recommend:** every row opens a sheet with the row's own name, and things live where you'd look:
  - Body & goals gains **Daily activity** (activity level + daily steps, out of "Style & recovery"; both set calories
    and the steps goal, not training). "Injuries" becomes **Injuries & health** (it already holds health conditions).
  - Training gains **Pause my plan** (moved up from the footer).
  - Food gains **Calories & macros: Shown / Hidden** (the "Show numbers" switch, out of "Meals & shopping").
  - **Your Personal TrAIner**: **What it remembers** (row and sheet, was "Remembers" / "What your Personal TrAIner
    remembers"), **Reminders** (moved here: they are the coach texting you), **Chat replies** (was "Reply speed",
    opening "Tone"; the sheet loses the "Tone" heading).
  - **Phone & watch** (new group, was one row "Steps from your phone" hiding five things): Steps · Heart rate & strap ·
    Watch workouts & sleep · Watch app (with "Check what your watch shares" inside it).
  - **App**: Appearance · Replay the tour (also kept in the gear) · Help test the app.
  - **Your data**: Download my data · Start a new plan · then Delete everything on its own, red.
- Alt A: keep today's groups, rename only (Reply speed → Chat replies, Remembers → What it remembers, Steps from your
  phone → Health & watch). Smallest change, fixes the names, not the hidden rows.
- Alt B: as recommended but keep "Show numbers" inside Meals & shopping, renamed "Calories & macros".

### 4. "Start a new plan" looks as dangerous as "Delete everything" — `data-footer.png`
- **Recommend:** a plain outline button in Your data with one honest line: "Answers setup again and builds a fresh
  plan. Your current plan and history stay saved but can't be opened from here." Its confirm dialog is unchanged.
  Only Delete everything stays red.
- Alt: keep it red but move it beside Delete, so the two dangerous things sit together.

### 5. Home tiles that look tappable and do nothing — `home-tiles.png`
- **Recommend:** each opens the obvious thing. A week cell → Exercise on that date. Latest PR → that lift's About
  sheet on History. Tomorrow → Exercise on tomorrow's date. The weeks-on-plan pill → a small sheet: "A week counts when
  you train three quarters of its sessions. Missed weeks never reset it", with the last 12 weeks as blocks.
- Alt: make them look like read-outs (no card edge, no pill border), tapping nothing.

### 6. Share the list sends an empty message — `small-copy.png`
- **Recommend:** share the unticked items as text grouped by aisle ("Shopping list · 18 items", then each aisle).
- Alt: share everything, ticked items marked ✓.

### 7. Own workouts: "once the update is switched on" — `small-copy.png`
- **Recommend:** "Saved on this phone. Another phone won't show them yet." (true until the migration; then the line goes.)
- Alt: no line at all.

### 8. The Undo line vanishes with no word — `small-copy.png`
- **Recommend:** the line goes after 8 seconds as now, and for the 10 minutes the change can still be undone the
  exercise's ⋮ offers "Undo the swap". After that the ⋮ says "Too long ago to undo: swap it back instead."
- Alt: the line itself stays up for the full 10 minutes (it sits over the session).

### 9. Date of birth on Profile accepts 13-15 — `small-copy.png`
- **Recommend:** the picker stops at 16, as setup's stop does. (Mechanical, his 26 Nov "16+" ruling; no choice needed.)
- Alt: allow it and show the under-16 stop screen.

### 10. Add a memory by hand — `memory.png`
- **Recommend:** a box at the top of "What it remembers": "Something your trainer should know", +, saved in his words
  as a note, editable and deletable below like the coach's ones.
- Alt: only the coach adds memories (today), with a line saying "Tell the chat and it'll remember".

### 11. Weight or steps for a past day, and fixing a wrong weigh-in — `past-weigh-in.png`
- **Recommend:** the weigh-in gets day chips (Today, Yesterday, the last 7 days, Pick…); each reading in the weekly list
  has Edit (change or Delete, with Undo). Steps' box gets the same chips. The surprising-weigh-in question and "a week
  of readings" before targets move apply to a past reading as to today's.
- Alt: yesterday only.

### 12. A past day's food — NOT drawn here
Nutrition is Builder N1's area. **Recommend** (for N1 to build or reject): the Nutrition day strip pages back a week
the way the Exercise strip does, and a past day's meals can be ticked or unticked as eaten. U2 will not touch it.

### 13. Start and finish a session from the chat (the screen half) — `chat-start.png`
- **Recommend:** "start my workout" gets a **Start it** button under the reply that starts the session and opens
  Exercise, exactly as Home's Start. "Finish it" gets **Finish session · Not yet**; Finish opens Exercise's own finish
  check, never finishes silently. The coach's understanding and words are E8's.
- Alt: open Exercise only (no start), as today's "open my program" does.

## After approval
Build in that order, `verify:` drivers with screenshots read for each visible change, `test:app-tour` and
`verify:tour-real` updated for the new stops, mutation-tested; the coach's app map changes sent to E8.
