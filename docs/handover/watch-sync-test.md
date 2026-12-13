# Phone and watch in step: a 10-minute test on your watch

For your report of 10 Dec 2026 (six ways the phone and watch disagreed). Do this after **both** the phone app and the
watch app have been rebuilt and installed from this branch. Phone in your hand, watch on your wrist, both near each other.
Open the phone app once before you start, on any screen.

Each step says what to do, then what you should see. If a step doesn't match, note the step number and what you saw.

1. **Start on the watch.** On the phone, go to **Home** (not Exercise). On the watch, open today's session and tap
   **Start**.
   *You should see:* within a few seconds the phone's Exercise tab shows today's session **running**, its clock
   starting from when you tapped the watch, not from when you looked at the phone.

2. **Log a set on the watch, phone on Home.** Stay on Home on the phone. On the watch, tap **Log set**.
   *You should see:* the watch shows "Saving 1 set on your phone" for a moment, then the line goes. Open Exercise on the
   phone: the set is there, ticked, and nothing says it is waiting.

3. **Rest timers agree.** After step 2 both show a rest. Hold the phone next to the watch.
   *You should see:* the same seconds on both, changing together (no more than a blink apart). Watch for 20 seconds.

4. **Nudge the rest on the watch.** Tap **+15s** on the watch.
   *You should see:* the phone's rest jumps by 15 seconds too, and the two still change together.

5. **Skip the rest on the watch.** Tap **Skip rest**.
   *You should see:* the phone's rest bar goes as well.

6. **Log a set on the phone.** On the phone, tick the next set of the same exercise.
   *You should see:* the watch's set count goes up and the watch starts the same rest as the phone, the same seconds.

7. **Swap an exercise from the chat.** On the phone, go to the **chat** and ask to swap one of today's exercises for
   something else, then tap **Apply**. Don't open Exercise.
   *You should see:* within a few seconds the watch's exercise list (tap the exercise name) shows the new exercise in
   its place, and the sets you already logged are still logged.

8. **Add an exercise.** On the phone, add an exercise to today (from the Exercise tab's ＋ Add, or ask the chat).
   *You should see:* the watch's list gains it at once, in the same place as the phone's.

9. **A round timer, started on the watch with the phone asleep.** Lock the phone and put it in your pocket. On the
   watch, open **Timers** and start **Tabata**. Wait 15 seconds, then unlock the phone and open the app.
   *You should see:* the watch may first say to open the app on your phone; once it's open the round timer runs on both,
   **at the same second**, counted from when you tapped the watch, not restarted from the top. (A timer that would
   already have finished by then doesn't start, and the watch says so.)

10. **Bluetooth off and on.** Turn the phone's Bluetooth off. Log two sets on the watch.
    *You should see:* the watch says "2 sets waiting · open the app on your phone" after about a minute. Turn Bluetooth
    back on, wake the watch's screen, and open the app on the phone: both sets save, once each (check Exercise shows each set once), and the watch's line goes.

When done, finish the workout on the watch and check the phone's summary looks right.

---

# Your report of 13 Dec 2026: four more checks (about 10 minutes)

After **both** the phone app and the watch app are rebuilt and installed from branch `claude/w8-watch-live-sync`. Open
the watch app once on your wrist first, then leave it; open the phone app.

**1. Edits reach the watch at once, even when the watch has been quiet.**
   a. Don't touch the watch for a few minutes. On the phone, open **Home** (not Exercise), go to the chat, ask it to
      swap one of today's exercises, tap **Apply**.
   *You should see:* the watch's exercise list (tap the exercise name on the watch) shows the new exercise within a few
   seconds, at its new weight, sets already logged still logged.
   b. On the phone's Exercise tab, **remove** an exercise, then **add** one, then **Undo** the add.
   *You should see:* each change on the watch's list within a few seconds. If the watch was on the removed exercise,
   it says "That exercise changed on your phone" and moves on.

**2. Starting on the phone starts the watch, on the same clock.**
   a. Watch app closed (on the watch face). On the phone, Exercise, tap **Start session**.
   *You should see:* within a few seconds the watch buzzes with "Started on your phone · tap to follow it here"; tap
   it and the watch is on today's first exercise with its workout running, its clock the same as the phone's (a second
   at most apart). The weights icon sits on the watch face (one tap back in).
   b. Tick a set on the phone.
   *You should see:* the watch shows the same rest, the same seconds, counting together.
   c. Start a round timer (Tools) on the phone, then pause it, resume it and reset it.
   *You should see:* each change on the watch within a couple of seconds, the same time left on both.
   d. End the workout **on the watch** (Save) while the phone session is still open.
   *You should see:* the watch stays ended; it does not start itself again from the phone.
   e. **Start on the watch** this time (phone on Home), log one set, then **End** on the watch before opening the
      phone's Exercise tab.
   *You should see:* the watch stays ended (no workout starts again by itself, no heart-rate icon on the face); open
   Exercise on the phone and it finishes the session there.
   f. On the phone, start the session, then wait **more than 5 minutes** before opening the watch app.
   *You should see:* the watch does NOT start a workout by itself; its home says "RUNNING ON YOUR PHONE" with
   **Follow it here**. Tap it: the workout runs, on the phone's clock.
   g. On the watch, open **Timers** (or Cardio ›), then start the session on the phone.
   *You should see:* the watch stays on the list you were in; go back to its home and it offers **Follow it here**.
   h. On the watch, start a walk, **End** it but don't Save, then start the session on the phone.
   *You should see:* the watch stays on the walk's Save screen; Save logs the walk (never a weights session).

   i. Open the watch app, then press the side button so the watch face shows (app in the background). Start the session
      on the phone.
   *You should see:* the watch app does not crash; a "Started on your phone · tap to follow it here" alert appears, and
   tapping it opens the session with its workout running.
   j. Start today's session on the watch, **End** it there, then tap **Continue** on the watch and log another set on the
   phone.
   *You should see:* the watch's workout keeps running (it does not end by itself after the phone's set).

**3. Getting back to the watch app.**
   a. Start a round timer on the phone, open it on the watch, then press the watch's side button to leave the app.
      Open the app again from the app list.
   *You should see:* it opens on the timer, not the home screen. (The timer icon on the watch face does the same.)
   a2. Start a stopwatch on the phone, pause it, and leave it for more than 2 hours. Open the watch app.
   *You should see:* the home screen, not the old paused stopwatch (it is still under Timers).
   b. Start a walk on the watch, **End** it, then leave the app *before* tapping Save. Open the app again.
   *You should see:* the Save screen for that walk, not the home screen.

**4. Ending with no internet.**
   a. Phone in airplane mode **with Bluetooth turned back on** (so the watch can still reach it). Do a set, then
      **Finish** the session on the phone.
   *You should see:* the summary within about 8 seconds in all, never stuck. Turn airplane mode off: the session still says
   finished, and History shows it once the signal is back.
   b. Phone in airplane mode. Start a walk from Exercise, **End**, pick the effort.
   *You should see:* the effort buttons appear within about 8 seconds and the walk logs.
   c. Phone's Bluetooth **off**. On the watch, start a walk, End, Save.
   *You should see:* "Saved on watch · It goes to your phone when it's back in reach." Turn Bluetooth on and open the
   phone app: the walk is logged once, and the watch's line changes to "Saved" (within a few seconds, even if the phone
   sends nothing back).

If a step doesn't match, note the step number and what you saw.
