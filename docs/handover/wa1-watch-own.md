# Handover: builder WA1, home and hotel workouts on the watch (19 Dec 2026)

Branch `claude/watch-own-workouts` (from `claude/workout-designer`). BACKLOG "WATCH SUPPORT FOR HOME AND HOTEL WORKOUTS
(WA1)" is the full record. Needs a phone app AND a watch app rebuild. No migration, no edge function deploy.

## Prompt for the Claude Code session on Ashley's machine

```
Goal: build and install the phone app and the Galaxy Watch app from branch claude/watch-own-workouts, so Ashley can
test home and hotel workouts on his watch. Until now the watch only ever got the plan's session: on a day he swapped
the plan's session for a hotel workout, the watch still showed the plan's session, and his own workouts never reached
it. This branch sends the watch the workout he will actually do (his own, alone, when it replaces the plan's; after
the plan's when it is "as well as"), saves the sets he logs on the watch into THAT workout, and lets the watch start a
designed circuit on the phone's round timer.

1. git fetch origin && git checkout claude/watch-own-workouts && git pull
2. npm ci
3. Run these and read the LAST line of each (do not count the word FAIL; read the exit code):
     npm run test:watch-own      -> "His own workouts reach the watch, and its sets reach his workout."
     npm run test:watch-flow     -> "The watch's lifting flow plays through as he set it out."
     npm run test:watch-app      -> "All watch-app checks passed."
     npm run test:watch-sync     -> "PASSED"
   test:watch-flow needs javac and java (Android Studio's bundled JDK is fine: set JAVA_HOME to its jbr folder).
4. npm run build && npx cap sync android
5. In android/: .\gradlew :app:assembleDebug :wear:assembleDebug
   This is the FIRST real compile of the watch changes (the cloud session can only compile the watch code without
   Google's Android libraries). The changed watch files are TodayStore.java (reads "part" and "circuit"),
   LiftFlow.java (exerciseOf names his workout) and MainActivity.java (showCircuit, a circuit line on Home). If it
   fails, fix only what the compiler names in those three files and report exactly what you changed.
6. Install both on his phone and his Galaxy Watch 7 with the same debug key as before (adb install -r the two APKs,
   or Run in Android Studio for each module). Do NOT uninstall first: that would wipe the phone's saved data.

Done means: both assemble tasks succeed, the four gates end on the lines above, and both apps are installed. Report
the four last lines, whether the compile needed any change, and the installed versions. Do not deploy anything,
push to main, or run any database command.
```

## What Ashley tests (about 10 minutes, phone and watch near each other)

1. **A hotel workout instead of the plan.** In the chat, ask for a hotel-room workout for today and tap **Instead of**
   today's session, then Apply. Open the watch app.
   *You should see:* the watch shows the hotel workout's name and its moves, not the plan's session. Bodyweight moves
   show no kg; a band move says "Band".
2. **Log a set on the watch.** Start, then **Log set** on the first move.
   *You should see:* on the phone, Exercise shows "Your workout · in progress" under the day, with that set counted.
   The plan's session count does not move.
3. **Finish on the watch.** End the workout on the watch.
   *You should see:* the phone's card for the hotel workout reads finished, and the watch shows it done (not the plan's
   session coming back).
4. **As well as.** On another day, ask for an extra short workout **as well as** the plan's session.
   *You should see:* on the watch, the plan's exercises first, then yours; yours say the workout's name above
   "1 OF 3".
5. **A circuit.** Ask for a 20-minute circuit for today, instead of the plan. Open the watch app.
   *You should see:* "YOUR CIRCUIT", its name, "4 moves × 3 · 40s on, 20s off" (your numbers), "Warm up first, 5 min",
   and **Start circuit**. Do the warm-up, tap Start circuit: the PHONE's round timer starts (with your countdown) and
   the watch shows it. At the end, Log session logs it under the circuit's name.

## Watch and phone wording for his sign-off

Watch: "YOUR CIRCUIT", "Start circuit", "<workout name> ›" (on Home, as well as the plan's), "Warm up first, N min",
"4 moves × 3 · 40s on, 20s off", "HOTEL WORKOUT · 2 OF 3".
Phone: "From your watch: <the plan's own stop sentence>" (a weight over the kit's ceiling, or reps under 8 while
pregnant), "From your watch: set N of X isn't on today's workout.", "From your watch: couldn't keep it on this phone.
Tap its tick in your workout."

## Named limits (not built)

- The watch's − / + is not capped at the kit's ceiling: a weight over it is refused on the phone with the reason, after
  the watch has ticked it.
- His own workout's rest runs on the watch only (the phone's sheet starts a rest only when tapped).
- Cardio items inside his own workout are not sent; the watch's own Cardio start is there for them.
- A circuit's shape is kept on the phone that made it; another phone sends its stations as lifts.
