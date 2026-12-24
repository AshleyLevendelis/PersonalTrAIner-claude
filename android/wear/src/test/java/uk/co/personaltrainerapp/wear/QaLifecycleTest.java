package uk.co.personaltrainerapp.wear;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.os.PowerManager;
import android.os.SystemClock;
import android.view.View;
import android.view.WindowManager;
import androidx.health.services.client.data.ExerciseState;
import com.google.android.wearable.compat.WearableActivityController;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowPowerManager;
import java.util.*;

/** A workout lived through: screens left, processes killed, midnight, taps too many. Each test states what should be true. */
public class QaLifecycleTest extends QaBase {
    private List<JSONObject> got(String type) throws Exception { settle(); List<JSONObject> o = new ArrayList<>(); synchronized (received) { for (String s : received) { JSONObject j = new JSONObject(s); if (type.equals(j.optString("type"))) o.add(j); } } return o; }
    private void lift() throws Exception { sendToday(today("Lower Body & Core", legDay())); launch(); tap("Start workout"); tap("Start"); }
    private void run() throws Exception { launch(); tap("Start run"); FakeHealth.update(150, 10, 10, 1, ExerciseState.ACTIVE); pump(); }
    private void endRun() { tap("Pause"); holdOn("Hold to end", 1700); }
    private static Object field(Object o, String n) throws Exception { java.lang.reflect.Field f = o.getClass().getDeclaredField(n); f.setAccessible(true); return f.get(o); }
    private boolean ticking() throws Exception { android.os.Handler h = (android.os.Handler) field(a, "main"); return h.hasCallbacks((Runnable) field(a, "ticker")) || h.hasCallbacks((Runnable) field(a, "timerTicker")) || h.hasCallbacks((Runnable) field(a, "holdTicker")); }
    private boolean keptOn() { return (a.getWindow().getAttributes().flags & WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) != 0; }
    private void killed() throws Exception {
        // The process dies: no onDestroy, every static gone; Health Services keeps recording in its own process.
        try { ac.pause().stop(); } catch (Throwable ignored) { }
        // ...and with it every buzz and tick it had queued.
        for (Object[] h : new Object[][] { { workout, "main" }, { timer, "h" }, { a, "main" }, { a, "startWait" }, { a, "keepOnTimeout" } }) if (h[0] != null) ((android.os.Handler) field(h[0], (String) h[1])).removeCallbacksAndMessages(null);
        workout = null; timer = null; ac = null; FakeHealth.callbacks.clear(); freshProcess();
    }
    private JSONObject timerNote(Object... kv) { return with(o("v", 1, "account", TAG, "kind", "round", "running", true, "at", now(), "changedAt", now(), "elapsedMs", 0, "name", "Tabata", "startedAt", now(),
            "round", o("rounds", 8, "workSeconds", 20, "restSeconds", 10, "leadInSeconds", 10, "carriedRounds", 0, "emom", false)), kv); }

    // ---------------------------------------------------------------- the ordinary road, held
    @Test public void aWholeSessionSavesEverySetOnce() throws Exception {
        lift(); for (int i = 0; i < 3; i++) { tap("Log set"); tap("Skip rest"); }
        List<JSONObject> s = got("set"); assertEquals(3, s.size()); Set<String> ids = new HashSet<>(); for (JSONObject j : s) { ids.add(j.getString("id")); assertEquals("sq", j.getString("exerciseId")); }
        assertEquals(3, ids.size()); assertEquals(1, got("lift-start").size());
    }
    @Test public void phoneOutOfReachThenBack() throws Exception {
        lift(); phoneInReach = false; for (int i = 0; i < 3; i++) { tap("Log set"); tap("Skip rest"); pass(70_000); }
        assertEquals(0, got("set").size()); phoneInReach = true; PhoneLink.flush(app); List<JSONObject> s = got("set"); assertEquals(3, s.size());
        for (int i = 0; i < 3; i++) assertEquals(i + 1, s.get(i).getInt("setNumber"));
        // the phone answers with its today; nothing is waiting any more
        JSONArray l = legDay(); l.getJSONObject(0).put("done", 3); sendToday(today("Lower Body & Core", l)); assertEquals("", PhoneLink.pendingLine(app, TodayStore.today()));
    }
    @Test public void restBuzzesWithTheScreenOffAndTheNextSetIsThere() throws Exception {
        lift(); tap("Log set"); ac.pause().stop();
        android.os.Vibrator v = app.getSystemService(android.os.Vibrator.class);
        pass(139_000); assertFalse(shadowOf(v).getPattern() != null && shadowOf(v).getPattern().length == 2 && shadowOf(v).getPattern()[1] == 900);
        pass(12_000); assertEquals(900, shadowOf(v).getPattern()[1]); PowerManager.WakeLock w = ShadowPowerManager.getLatestWakeLock(); assertFalse("wake lock let go", w.isHeld());
        ac.restart().start().resume(); pump(); assertEquals("LOG", scr()); assertTrue(words().contains("SET 2 OF 3"));
    }
    @Test public void endLeavesNothingRunning() throws Exception {
        run(); assertTrue(FakeHealth.recording); endRun(); FakeHealth.ended(); pump();
        assertFalse(FakeHealth.recording); assertTrue("callback cleared", FakeHealth.callbacks.isEmpty()); assertNull("service gone", workout); assertFalse(ticking());
    }
    @Test public void endWithNoLastUpdateStillStops() throws Exception { run(); endRun(); pass(9_000); assertNull(workout); assertTrue(FakeHealth.callbacks.isEmpty()); }
    @Test public void endTwiceIsOneEnd() throws Exception { run(); endRun(); WorkoutService.end(app); WorkoutService.end(app); pump(); FakeHealth.ended(); pump(); assertEquals(1, Collections.frequency(FakeHealth.calls, "endExerciseAsync")); assertNull(workout); }
    @Test public void startTwiceIsOneWorkout() throws Exception { run(); long s = WorkoutService.LIVE.startedAt; pass(5_000); app.startForegroundService(new android.content.Intent(app, WorkoutService.class).setAction(WorkoutService.ACTION_START).putExtra("kind", "cardio").putExtra("activity", "Run")); pump(); assertEquals(1, workoutStarts); assertEquals(1, Collections.frequency(FakeHealth.calls, "startExerciseAsync")); assertEquals(s, WorkoutService.LIVE.startedAt); assertTrue(problems.toString(), problems.isEmpty()); }
    @Test public void processKilledMidSetKeepsTheSets() throws Exception {
        lift(); tap("Log set"); tap("Skip rest"); tap("Log set"); settle(); killed(); launch(); assertEquals("HOME", scr()); assertTrue(words(), words().contains("Continue")); tap("Continue"); assertEquals("the rest he was in is still running", "REST", scr()); tap("Skip rest"); assertTrue(words(), words().contains("SET 3 OF 3")); assertEquals(2, got("set").size());
    }
    @Test public void processKilledMidSessionKeepsItsTime() throws Exception { lift(); long t = WorkoutService.LIVE.startedAt; tap("Log set"); pass(30 * 60_000); settle(); killed(); JSONArray l = legDay(); l.getJSONObject(0).put("done", 1); sendToday(with(today("Lower Body & Core", l), "started", t)); launch(); tap("Continue"); assertTrue("half an hour in, the watch's session clock reads " + LiftFlow.duration(now() - WorkoutService.LIVE.startedAt), now() - WorkoutService.LIVE.startedAt > 25 * 60_000); }
    @Test public void reopenedMidCardioAndMidRest() throws Exception { run(); ac.pause().stop(); pass(60_000); ac.restart().start().resume(); pump(); assertEquals("CARDIO", scr()); assertTrue(words(), words().contains("1:0")); }
    @Test public void screenRebuiltMidRest() throws Exception { lift(); tap("Log set"); ac.recreate(); a = ac.get(); pump(); assertEquals("REST", scr()); }

    @Test public void reopenedFromTheFaceMidSet() throws Exception { lift(); ac.pause().stop(); android.content.Intent i = new android.content.Intent(app, MainActivity.class); ac.restart().start().newIntent(i).resume(); pump(); assertEquals("LOG", scr()); }
    @Test public void finishedOnThePhoneEndsItHere() throws Exception { lift(); sendToday(with(today("Lower Body & Core", legDay()), "finished", true)); FakeHealth.ended(); pump(); assertFalse(WorkoutService.LIVE.running); assertNull(workout); assertFalse(FakeHealth.recording); }
    @Test public void signedOutMidWorkoutEndsIt() throws Exception { lift(); note("/pt/account", "{\"signedOut\":true,\"at\":" + now() + "}"); FakeHealth.ended(); pump(); assertNull(workout); assertNull(TodayStore.read(app)); }
    @Test public void undoTakesBackOneSet() throws Exception { lift(); tap("Log set"); tap("Skip rest"); tap("Log set"); tap("REST"); assertEquals("LIST", scr()); find("Undo set 2").performClick(); pump(); assertEquals(1, got("set-undo").size()); assertTrue(words(), words().contains("SET 2 OF 3")); }
    @Test public void intervalBuzzesWithTheScreenOff() throws Exception {
        sendToday(with(today("", new JSONArray()), "cardio", o("activity", "Bike Rounds", "name", "Bike Rounds", "effort", "Hard", "line", "x", "minutes", 3, "rounds", 2, "workSeconds", 30, "restSeconds", 30)));
        launch(); tap("Start intervals"); ac.pause().stop(); android.os.Vibrator v = app.getSystemService(android.os.Vibrator.class); pass(31_000); assertArrayEquals(IntervalFlow.pattern("rest"), shadowOf(v).getPattern()); pass(60_000); assertArrayEquals(IntervalFlow.pattern("end"), shadowOf(v).getPattern()); assertFalse(ShadowPowerManager.getLatestWakeLock().isHeld());
    }

    // ---------------------------------------------------------------- where it should hold and is worth asking
    @Test public void processKilledMidRunKeepsTheRun() throws Exception {
        run(); pass(20 * 60_000); FakeHealth.update(150, 2400, 3000, 200, ExerciseState.ACTIVE); settle(); killed(); assertTrue("the watch's own exercise is still recording", FakeHealth.recording); launch();
        assertEquals("the run is offered back, not lost", "CARDIO", scr());
    }
    @Test public void killedRunIsHeardAgainAndEnds() throws Exception {
        run(); pass(60_000); FakeHealth.update(150, 300, 400, 20, ExerciseState.ACTIVE); pass(11_000); FakeHealth.update(151, 340, 450, 22, ExerciseState.ACTIVE); killed(); launch();
        assertEquals("one exercise, never a second start", 1, Collections.frequency(FakeHealth.calls, "startExerciseAsync")); assertEquals("its readings are heard again", 1, FakeHealth.callbacks.size());
        assertEquals(340, WorkoutService.LIVE.steps); FakeHealth.update(149, 900, 1100, 60, ExerciseState.ACTIVE); pump(); assertTrue(words(), words().contains("900 steps") && words().contains("1.1 km"));
        endRun(); FakeHealth.ended(); pump(); assertFalse("the sensor stops with it", FakeHealth.recording); assertNull(workout); tap("Save"); if (scr().equals("EFFORT")) tap("Easy"); JSONObject e = got("cardio-end").get(0); assertEquals(900, e.getInt("steps")); assertEquals(1, got("cardio-start").size());
    }
    @Test public void killedRunTheWatchGaveUpOnIsSavedToWhereItStopped() throws Exception {
        run(); for (int i = 0; i < 10; i++) { pass(60_000); FakeHealth.update(150, 200 * i, 250 * i, 10 * i, ExerciseState.ACTIVE); pump(); } long stopped = now(); long t0 = WorkoutService.LIVE.startedAt; killed(); FakeHealth.recording = false;
        for (int i = 0; i < 40; i++) SystemClock.setCurrentTimeMillis(now() + 60_000); launch(); assertEquals("CARDIO_DONE", scr()); assertTrue(words(), words().contains("Recording stopped at")); shot("life-run-cut-short"); assertFalse(WorkoutService.LIVE.running); assertNull("nothing left running", workout);
        tap("Save"); if (scr().equals("EFFORT")) tap("Easy"); JSONObject e = got("cardio-end").get(0); assertEquals("its real start", t0, e.getLong("startedAt")); assertTrue("ends at its last reading: " + (e.getLong("endedAt") - stopped), Math.abs(e.getLong("endedAt") - stopped) < 15_000); assertEquals(1800, e.getInt("steps"));
        killed(); launch(); assertEquals("saved once, not offered again", "CARDIO_START", scr());
    }
    @Test public void endedAndNotSavedSurvivesAKill() throws Exception { run(); pass(120_000); endRun(); FakeHealth.ended(); pump(); killed(); launch(); assertEquals("CARDIO_DONE", scr()); assertTrue(words(), words().contains("2:0")); tap("Discard"); killed(); launch(); assertEquals("CARDIO_START", scr()); }
    @Test public void pausedRunComesBackPaused() throws Exception { run(); pass(120_000); tap("Pause"); pass(60_000); killed(); launch(); assertEquals("PAUSED", scr()); assertTrue(words(), words().contains("2:0")); tap("Resume"); pass(5_000); assertTrue(words(), words().contains("2:0")); }
    @Test public void strayRecordingIsStopped() throws Exception { FakeHealth.recording = true; launch(); assertFalse("left recording with nothing on screen", FakeHealth.recording); }
    @Test public void restartedByAndroidWithTheScreenOff() throws Exception {
        run(); pass(60_000); FakeHealth.update(150, 300, 400, 20, ExerciseState.ACTIVE); pump(); assertEquals(android.app.Service.START_STICKY, shadowOf(workout) == null ? 0 : workout.onStartCommand(new android.content.Intent(WorkoutService.ACTION_REST).putExtra("restEnds", 0L), 0, 9)); killed();
        workoutC = org.robolectric.Robolectric.buildService(WorkoutService.class); workoutC.create(); workout = workoutC.get(); workout.onStartCommand(null, 0, 1); pump();
        assertTrue("the run is recorded again with nothing opened", WorkoutService.LIVE.running && FakeHealth.callbacks.size() == 1); assertNotNull("in the foreground", shadowOf(workout).getLastForegroundNotification());
    }
    @Test public void anotherAppTakingOverEndsTheRunWhereItStopped() throws Exception { run(); pass(60_000); FakeHealth.recording = false; FakeHealth.otherApp = true; FakeHealth.ended(); pump(); assertEquals("CARDIO_DONE", scr()); assertTrue(words(), words().contains("Recording stopped at")); }
    @Test public void killedMidLiftHeartRateComesBack() throws Exception { lift(); tap("Log set"); FakeHealth.update(120, -1, -1, 40, ExerciseState.ACTIVE); pump(); pass(11_000); FakeHealth.update(120, -1, -1, 44, ExerciseState.ACTIVE); killed(); FakeHealth.recording = false; launch(); assertTrue(words(), words().contains("IN PROGRESS")); shot("life-lift-in-progress"); assertTrue(FakeHealth.recording); FakeHealth.update(118, -1, -1, 5, ExerciseState.ACTIVE); pump(); assertEquals("the calories before it still count", 49, Math.round(WorkoutService.LIVE.kcal)); }
    @Test public void backFromARunDoesNotRestartIt() throws Exception {
        run(); pass(10 * 60_000); back(); shot("life-back-from-run"); System.out.println("BACK: " + scr() + " " + words());
        if (words().contains("Start run")) tap("Start run");
        shot("life-back-from-run-start-again");
        assertTrue("clock after ten minutes reads " + LiftFlow.duration(WorkoutService.activeMs()), WorkoutService.activeMs() > 9 * 60_000);
    }
    @Test public void oneTapBackIntoARun() throws Exception { run(); pass(60_000); back(); assertEquals("HOME", scr()); assertTrue(words(), words().contains("IN PROGRESS") && words().contains("1:0") && !words().contains("Start")); pass(5_000); assertTrue("its clock runs: " + words(), words().contains("1:0")); tap("Continue"); assertEquals("CARDIO", scr()); assertEquals(1, Collections.frequency(FakeHealth.calls, "startExerciseAsync")); }
    @Test public void aRunStillShowsOnHomeOnALiftingDay() throws Exception {
        sendToday(today("Lower Body & Core", legDay())); launch(); tap("Cardio ›"); tap("Start run"); pass(10 * 60_000); back(); shot("life-back-from-run-lifting-day");
        assertTrue("a way back to the run: " + words(), words().toLowerCase().contains("run"));
    }
    @Test public void cardioStartedWhileLiftingLeavesTheLiftAlone() throws Exception {
        lift(); tap("Log set"); tap("Skip rest"); back(); tap("Cardio ›"); tap("Start run"); pass(3_000); shot("life-cardio-over-lift");
        assertEquals("lift", WorkoutService.LIVE.kind);
    }
    @Test public void cardioStartedWhileLiftingIsReallyRecorded() throws Exception {
        lift(); tap("Log set"); tap("Skip rest"); back(); tap("Cardio ›"); tap("Start run"); assertEquals("LIFT_OPEN", scr()); shot("life-lift-open"); assertEquals(0, got("cardio-start").size());
        tap("Finish workout"); assertEquals("SUMMARY", scr()); tap("Save"); FakeHealth.ended(); pump(); assertEquals("the phone is told the lift ended", 1, got("lift-end").size()); tap("Done"); assertEquals("on to the cardio he wanted", "CARDIO_START", scr());
        tap("Start run"); pass(5 * 60_000); assertEquals("a run is recorded as a run", androidx.health.services.client.data.ExerciseType.RUNNING, FakeHealth.config.getExerciseType()); endRun(); FakeHealth.ended(); pump(); tap("Save"); if (scr().equals("EFFORT")) tap("Easy"); assertEquals(1, got("cardio-start").size()); assertEquals(1, got("cardio-end").size());
    }
    @Test public void keepGoingGoesBackToTheLift() throws Exception {
        lift(); tap("Log set"); tap("Skip rest"); back(); assertTrue("home leads with it: " + words(), words().contains("IN PROGRESS")); assertFalse("nothing here starts a second one", words().contains("Start workout")); tap("Cardio ›"); tap("Start run"); tap("Keep going"); assertEquals("LOG", scr()); assertTrue(words(), words().contains("SET 2 OF 3")); assertEquals("lift", WorkoutService.LIVE.kind);
    }
    @Test public void aNewWorkoutStraightAfterEndKeepsRunning() throws Exception {
        run(); endRun(); tap("Discard"); pass(2_000); tap("Start run"); pass(10_000);
        assertNotNull("the second workout's service is still up", workout); FakeHealth.active(140); pump(); assertEquals("its heart rate arrives", 140, WorkoutService.LIVE.bpm);
    }
    @Test public void aLateEndedNoteDoesNotEndTheNextWorkout() throws Exception {
        run(); endRun(); tap("Discard"); pass(1_000); tap("Start run"); pass(500); FakeHealth.ended(); pump(); assertNotNull(workout); assertTrue(WorkoutService.LIVE.running); assertEquals("CARDIO", scr());
    }
    @Test public void doubleTapOnStartLogsNothing() throws Exception {
        sendToday(today("Lower Body & Core", legDay())); launch(); tap("Start workout"); twice("Start"); System.out.println("DOUBLE START -> " + scr() + " " + words()); assertEquals(0, TodayStore.done(app, TodayStore.read(app).exercises.get(0)));
    }
    @Test public void doubleTapOnSkipRestLogsNothing() throws Exception { lift(); tap("Log set"); settle(); pass(3_000); twice("Skip rest"); System.out.println("DOUBLE SKIP -> " + scr() + " " + words()); assertEquals(1, TodayStore.done(app, TodayStore.read(app).exercises.get(0))); }
    @Test public void doubleTapOnLogSetLogsOne() throws Exception { lift(); twice("Log set"); System.out.println("DOUBLE LOG -> " + scr() + " " + words()); assertEquals(1, TodayStore.done(app, TodayStore.read(app).exercises.get(0))); assertEquals("REST", scr()); }
    private void twice(String t) { moment(); layout(); View v = find(t); int[] p = new int[2]; v.getLocationInWindow(p); float x = p[0] + v.getWidth() / 2f, y = Math.min(p[1] + v.getHeight() / 2f, root().getHeight() - 20); press(x, y, 50); shadowOf(android.os.Looper.getMainLooper()).idleFor(java.time.Duration.ofMillis(120)); layout(); press(x, y, 50); }

    @Test public void finishedTimerLetsTheScreenSleep() throws Exception {
        launch(); note("/pt/timer", timerNote().toString()); assertEquals("TIMER", scr()); assertTrue(keptOn()); pass(4 * 60_000 + 5_000); assertTrue(words(), words().contains("DONE")); pass(30 * 60_000); assertFalse("half an hour after the round ended the screen is still held on", keptOn());
    }
    @Test public void pausedTimerLetsTheScreenSleep() throws Exception { launch(); note("/pt/timer", timerNote("running", false, "startedAt", JSONObject.NULL, "elapsedMs", 30_000).toString()); pass(30 * 60_000); assertFalse("half an hour paused and still held on", keptOn()); }
    @Test public void stopwatchLeftRunningLetsTheScreenSleep() throws Exception { launch(); note("/pt/timer", timerNote("kind", "stopwatch", "name", "Stopwatch").toString()); pass(60 * 60_000); assertFalse("an hour of stopwatch and still held on", keptOn()); }
    @Test public void nothingTicksWhileTheAppIsAway() throws Exception { lift(); ac.pause().stop(); pump(); assertFalse(ticking()); JSONArray l = legDay(); l.getJSONObject(0).put("done", 1); sendToday(today("Lower Body & Core", l)); assertFalse("a note from the phone set a hidden screen ticking", ticking()); }
    @Test public void ambientIsLetGoAfterTheWorkout() throws Exception { run(); assertEquals(1, WearableActivityController.live()); endRun(); FakeHealth.ended(); tap("Discard"); pump(); assertEquals("ambient still asked for on Home", 0, WearableActivityController.live()); }
    @Test public void ambientIsAskedForOnce() throws Exception { run(); endRun(); FakeHealth.ended(); tap("Discard"); tap("Start run"); pump(); assertEquals(1, WearableActivityController.live()); }

    @Test public void summaryLeftThenSavedStillEndsThePhone() throws Exception {
        lift(); tap("Log set"); tap("Skip rest"); tap("Barbell Back Squat"); View e = find("End workout"); e.performClick(); pump(); assertEquals("SUMMARY", scr());
        for (int i = 0; i < 100; i++) { pass(60_000); FakeHealth.update(90, -1, -1, 200, ExerciseState.ACTIVE); pump(); }
        System.out.println("IDLE: running=" + WorkoutService.LIVE.running); tap("Save"); assertTrue(words(), words().contains("Saved")); assertEquals("Save tells the phone the session ended", 1, got("lift-end").size());
    }
    @Test public void intervalsEndedEarlyKeepTheirRoundsWhenReopened() throws Exception {
        sendToday(with(today("", new JSONArray()), "cardio", o("activity", "Bike Rounds", "name", "Bike Rounds", "effort", "Hard", "line", "x", "minutes", 15, "rounds", 4, "workSeconds", 180, "restSeconds", 60)));
        launch(); tap("Start intervals"); FakeHealth.active(150); pass(5 * 60_000 + 30_000); endRun(); FakeHealth.ended(); pump(); ac.recreate(); a = ac.get(); pump(); assertEquals("CARDIO_DONE", scr()); tap("Save"); if (scr().equals("EFFORT")) tap("Hard");
        assertTrue("2 of 4 rounds reach the phone: " + got("cardio-end"), got("cardio-end").get(0).has("rounds"));
    }

    // ---------------------------------------------------------------- midnight
    /** The clock on the wall is the machine's: move the time zone so it is just before midnight, then just after. */
    private void clockAt(int hour, int min) { Calendar c = Calendar.getInstance(TimeZone.getTimeZone("UTC")); int nowMin = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE); base = nowMin; TimeZone.setDefault(new SimpleTimeZone((hour * 60 + min - nowMin) * 60_000, "QA")); }
    private int base;
    private void minutesOn(int m) { TimeZone.setDefault(new SimpleTimeZone(TimeZone.getDefault().getRawOffset() + m * 60_000, "QA2")); }
    @Test public void aSessionCarriesOnPastMidnight() throws Exception {
        clockAt(23, 58); JSONObject t = today("Lower Body & Core", legDay()); String day = TodayStore.today();
        sendToday(t); launch(); tap("Start workout"); tap("Start"); tap("Log set"); minutesOn(5); pass(150_000); pass(2_000); shot("life-after-midnight");
        assertNotEquals(day, TodayStore.today()); assertTrue("still on set 2 of the squat: " + scr() + " " + words(), words().contains("SET 2 OF 3"));
    }
    @Test public void aSessionPastMidnightNeverTurnsIntoTomorrows() throws Exception {
        clockAt(23, 58); JSONObject t = today("Lower Body & Core", legDay()); String day = TodayStore.today(); minutesOn(1440); String tomorrow = TodayStore.today(); minutesOn(-1440);
        t.put("days", arr(o("date", tomorrow, "title", "Upper Push", "exercises", arr(ex("bench", "Barbell Bench Press", 4, "8", "60 kg", 60.0, 2.5, 120, 0)))));
        sendToday(t); launch(); tap("Start workout"); tap("Start"); tap("Log set"); minutesOn(5); pass(152_000); shot("life-after-midnight-tomorrow");
        assertFalse("tomorrow's session took over: " + words(), words().contains("Bench"));
    }

    @Test public void tomorrowsPlanArrivingMidSessionLeavesItAlone() throws Exception {
        clockAt(23, 58); String day = TodayStore.today(); sendToday(today("Lower Body & Core", legDay())); launch(); tap("Start workout"); tap("Start"); tap("Log set"); minutesOn(5);
        sendToday(today("Upper Push", arr(ex("bench", "Barbell Bench Press", 4, "8", "60 kg", 60.0, 2.5, 120, 0)))); tap("Skip rest"); assertTrue(words(), words().contains("SET 2 OF 3") && words().contains("Squat")); tap("Log set");
        for (JSONObject j : got("set")) assertEquals("saved to the day it began", day, j.getString("date")); tap("Barbell Back Squat"); tapRow("End workout"); tap("Save"); FakeHealth.ended(); pump(); assertEquals(day, got("lift-end").get(0).getString("date"));
        tap("Done"); assertTrue("ended, the new day's plan is there: " + words(), words().contains("Upper") && words().contains("Start workout"));
    }
    private void tapRow(String t) { moment(); layout(); View v = find(t); QaBase.scroll(root()).scrollTo(0, Math.max(0, v.getTop() - 150)); tap(t); }

    // ---------------------------------------------------------------- more of the same faults, from their other sides
    @Test public void aFinishedRunsLastReadingsNeverCountInTheNext() throws Exception {
        run(); FakeHealth.update(150, 5000, 6000, 300, ExerciseState.ACTIVE); pump(); androidx.health.services.client.ExerciseUpdateCallback old = FakeHealth.callbacks.get(0); endRun(); tap("Discard"); tap("Start run");
        List<androidx.health.services.client.ExerciseUpdateCallback> now = new ArrayList<>(FakeHealth.callbacks); FakeHealth.callbacks.clear(); FakeHealth.callbacks.add(old); FakeHealth.update(150, 5010, 6010, 301, ExerciseState.ACTIVE); FakeHealth.callbacks.clear(); FakeHealth.callbacks.addAll(now); pump();
        assertTrue("the last run's steps in this one: " + WorkoutService.LIVE.steps, WorkoutService.LIVE.steps < 100);
    }
    @Test public void doubleTapOnSaveAndEndIsOneOfEach() throws Exception { lift(); tap("Log set"); tap("REST"); tapRow("End workout"); twice("Save"); assertEquals("SENT", scr()); assertEquals(1, got("lift-end").size()); }
    @Test public void doubleTapOnAWarmUpLogsOne() throws Exception {
        JSONArray l = legDay(); l.getJSONObject(0).put("warmups", arr(o("n", 1, "reps", 8, "kg", 40), o("n", 2, "reps", 5, "kg", 60), o("n", 3, "reps", 3, "kg", 82.5))).put("warmupRest", 90);
        sendToday(today("Lower Body & Core", l)); launch(); tap("Start workout"); tap("Start"); twice("Log warm-up"); assertTrue(words(), words().contains("WARM-UP 2 OF 3")); assertEquals(1, got("set").size());
    }
    @Test public void doubleTapWithNoRestLogsOneSet() throws Exception { sendToday(today("Push", arr(ex("p", "Push-Up", 3, "12", "BW", null, 2.5, 0, 0)))); launch(); tap("Start workout"); tap("Start"); twice("Log set"); assertTrue(words(), words().contains("SET 2 OF 3")); }
    @Test public void aRestRunningOutUnderAFingerLogsNothing() throws Exception { lift(); tap("Log set"); layout(); View v = find("Skip rest"); int[] p = new int[2]; v.getLocationInWindow(p); pass(149_000); shadowOf(android.os.Looper.getMainLooper()).idleFor(java.time.Duration.ofMillis(1_050)); assertEquals("LOG", scr()); press(p[0] + v.getWidth() / 2f, p[1] + v.getHeight() / 2f, 40); assertEquals(1, TodayStore.done(app, TodayStore.read(app).exercises.get(0))); }
    @Test public void twoQuickTapsOnPlus15AreBoth() throws Exception { lift(); tap("Log set"); moment(); long was = WorkoutService.LIVE.restEndsAt; twice("+15s"); assertEquals(30_000, WorkoutService.LIVE.restEndsAt - was, 50); }
    @Test public void aFingerSlidOffAButtonDoesNothing() throws Exception {
        lift(); moment(); layout(); View v = find("Log set"); int[] p = new int[2]; v.getLocationInWindow(p); float x = p[0] + v.getWidth() / 2f, y = p[1] + 20; long t = android.os.SystemClock.uptimeMillis();
        a.dispatchTouchEvent(android.view.MotionEvent.obtain(t, t, 0, x, y, 0)); a.dispatchTouchEvent(android.view.MotionEvent.obtain(t, t + 50, 2, x, y - 150, 0)); a.dispatchTouchEvent(android.view.MotionEvent.obtain(t, t + 90, 1, x, y - 150, 0)); pump(); assertEquals("LOG", scr());
    }
    @Test public void backFromTheSummaryIsStillTheSameWorkout() throws Exception { lift(); long t = WorkoutService.LIVE.startedAt; tap("Log set"); tap("REST"); tapRow("End workout"); pass(60_000); back(); assertTrue(words(), words().contains("IN PROGRESS")); tap("Continue"); assertEquals("LOG", scr()); assertEquals(0, WorkoutService.LIVE.endedAt); assertEquals(t, WorkoutService.LIVE.startedAt); assertEquals(0, got("lift-end").size()); }
    @Test public void aLiftEndedByItselfIsThereToSave() throws Exception { lift(); tap("Log set"); tap("Skip rest"); ac.pause().stop(); for (int i = 0; i < 100; i++) { pass(60_000); FakeHealth.update(90, -1, -1, 200, ExerciseState.ACTIVE); pump(); } assertFalse(WorkoutService.LIVE.running); killed(); launch(); assertEquals("SUMMARY", scr()); tap("Save"); assertEquals(1, got("lift-end").size()); tap("Done"); killed(); launch(); assertEquals("once", "HOME", scr()); }
    @Test public void aLiftFinishedOnThePhoneIsNotAskedAboutAgain() throws Exception { lift(); sendToday(with(today("Lower Body & Core", legDay()), "finished", true)); FakeHealth.ended(); pump(); ac.pause().stop().restart().start().resume(); pump(); assertNotEquals("SUMMARY", scr()); assertFalse(WorkoutService.LIVE.liftUnsent); }
    @Test public void notSavedKeepsTheWorkout() throws Exception { run(); pass(60_000); endRun(); FakeHealth.ended(); note("/pt/account", "{\"signedOut\":true,\"at\":" + now() + "}"); tap("Save"); if (scr().equals("EFFORT")) tap("Easy"); assertTrue(words(), words().contains("Not saved")); assertFalse("a tick over Not saved", pictured(root())); tap("Back"); assertEquals("CARDIO_DONE", scr()); pass(1000); signInAt(now()); tap("Save"); if (scr().equals("EFFORT")) tap("Easy"); assertEquals(1, got("cardio-end").size()); }
    private static boolean pictured(View v) { if (v instanceof android.widget.ImageView) return true; if (v instanceof android.view.ViewGroup) for (int i = 0; i < ((android.view.ViewGroup) v).getChildCount(); i++) if (pictured(((android.view.ViewGroup) v).getChildAt(i))) return true; return false; }
    private void signInAt(long at) throws Exception { note("/pt/account", "{\"signedIn\":true,\"account\":\"" + TAG + "\",\"owner\":\"" + OWNER + "\",\"at\":" + at + "}"); }
    @Test public void anotherLoginNeverGetsTheLastOnesRun() throws Exception { run(); pass(60_000); endRun(); FakeHealth.ended(); pump(); pass(1000); note("/pt/account", "{\"signedIn\":true,\"account\":\"ffff01\",\"owner\":\"ffff02\",\"at\":" + now() + "}"); assertFalse(WorkoutService.LIVE.unsaved); killed(); launch(); assertEquals("CARDIO_START", scr()); }
    @Test public void theHeartPermissionTakenAwayMidRun() throws Exception { run(); pass(60_000); FakeHealth.update(150, 300, 400, 20, ExerciseState.ACTIVE); pass(11_000); FakeHealth.update(150, 310, 410, 21, ExerciseState.ACTIVE); killed(); shadowOf(app).denyPermissions("android.permission.health.READ_HEART_RATE"); launch(); assertEquals("CARDIO_DONE", scr()); assertTrue(words(), words().contains("310 steps") && words().contains("Recording stopped at")); assertNull(workout); assertFalse(FakeHealth.recording); }
    @Test public void aPhoneNoteBringsNothingBackToLifeWrongly() throws Exception { run(); killed(); sendToday(with(today("Lower Body & Core", legDay()), "started", now() - 4_000)); assertEquals("the run is still the workout", "cardio", WorkoutService.LIVE.kind); assertTrue(WorkoutService.LIVE.running); launch(); assertEquals("CARDIO", scr()); }
    @Test public void plannedRoundsComeBackWhereTheyAre() throws Exception {
        sendToday(with(today("", new JSONArray()), "cardio", o("activity", "Bike Rounds", "name", "Bike Rounds", "effort", "Hard", "line", "x", "minutes", 15, "rounds", 4, "workSeconds", 180, "restSeconds", 60))); launch(); tap("Start intervals"); FakeHealth.active(150); pass(4 * 60_000 + 30_000); killed(); launch(); assertTrue(words(), words().contains("Round 2 of 4"));
        android.os.Vibrator v = app.getSystemService(android.os.Vibrator.class); pass(141_000); // ten seconds before round 2 ends: a buzz of its own, never the one already felt at its start
        assertArrayEquals("its buzzes too", IntervalFlow.pattern("ten"), shadowOf(v).getPattern());
    }
    @Test public void theCircuitScreenStaysUnderAPhoneNote() throws Exception {
        JSONObject c = o("key", "circuit:p1", "name", "20-minute circuit", "line", "x", "warmUp", ""); sendToday(with(today("Lower Body & Core", legDay()), "circuit", c)); launch(); tap("20-minute circuit ›"); sendToday(with(today("Lower Body & Core", legDay()), "circuit", c)); assertTrue(words(), words().contains("Start circuit"));
        back(); assertTrue("Back is the session's home: " + words(), words().contains("Start workout"));
    }
    @Test public void choosingCardioIsNotTakenAway() throws Exception { launch(); bezel(1); sendToday(today("Lower Body & Core", legDay())); assertEquals("CARDIO_START", scr()); ac.pause().stop().restart().start().resume(); pump(); assertTrue(words(), words().contains("Start workout")); }
    @Test public void theScreenStaysOnForATimerThatCounts() throws Exception { launch(); note("/pt/timer", timerNote("kind", "countdown", "countdownMs", 20 * 60_000, "name", "Timer").toString()); pass(19 * 60_000); assertTrue(keptOn()); pass(90_000); assertTrue("done: two minutes to see it", keptOn()); pass(120_000); assertFalse(keptOn()); }
    @Test public void theScreenStaysOnForAStopwatchInUse() throws Exception { launch(); note("/pt/timer", timerNote("kind", "stopwatch", "name", "Stopwatch").toString()); pass(20 * 60_000); assertTrue(keptOn()); }
    @Test public void whereIsAskedForBothWays() throws Exception { shadowOf(app).denyPermissions("android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION"); launch(); List<String> p = Arrays.asList(shadowOf(a).getLastRequestedPermission().requestedPermissions); assertTrue(p.toString(), p.contains("android.permission.ACCESS_FINE_LOCATION") && p.contains("android.permission.ACCESS_COARSE_LOCATION")); }
    @Test public void aPhoneFarAwayCostsLittle() throws Exception {
        run(); phoneInReach = false; pass(5_000); settle(); int[] n = { 0 }; android.content.SharedPreferences box = app.getSharedPreferences("pt_outbox", 0); android.content.SharedPreferences.OnSharedPreferenceChangeListener l = (s, k) -> n[0]++; box.registerOnSharedPreferenceChangeListener(l);
        for (int i = 0; i < 600; i++) { pass(1_000); FakeHealth.update(140 + i % 9, 10 + i, 10 + i, 1, ExerciseState.ACTIVE); } settle(); box.unregisterOnSharedPreferenceChangeListener(l); assertTrue("written " + n[0] + " times in ten minutes", n[0] <= 25);
        phoneInReach = true; pass(31_000); FakeHealth.update(141, 700, 700, 9, ExerciseState.ACTIVE); int samples = 0; for (JSONObject j : got("hr")) samples += j.getJSONArray("samples").length(); assertTrue("and none is lost: " + samples, samples >= 600);
    }
    @Test public void finishedOnThePhoneInAmbientComesBackWhole() throws Exception { lift(); WearableActivityController.enter(); sendToday(with(today("Lower Body & Core", legDay()), "finished", true)); FakeHealth.ended(); pump(); WearableActivityController.exit(); pump(); assertEquals(View.VISIBLE, ((View) field(a, "content")).getVisibility()); assertEquals("and ambient is let go", 0, WearableActivityController.live()); }
    @Test public void aLiftLeftOpenOnScreenEndsOnItsSummary() throws Exception { lift(); tap("Log set"); tap("Skip rest"); for (int i = 0; i < 100; i++) { pass(60_000); FakeHealth.update(90, -1, -1, 200, ExerciseState.ACTIVE); pump(); } assertEquals("SUMMARY", scr()); tap("Save"); assertEquals(1, got("lift-end").size()); }
    @Test public void finishedOnThePhoneWhileTheAppWasClosed() throws Exception { lift(); tap("Log set"); FakeHealth.active(120); settle(); killed(); JSONArray l = legDay(); l.getJSONObject(0).put("done", 1); sendToday(with(today("Lower Body & Core", l), "finished", true)); launch(); FakeHealth.ended(); pump(); assertFalse(WorkoutService.LIVE.running); assertFalse(FakeHealth.recording); assertEquals("the phone knows already", 0, got("lift-end").size()); }
    @Test public void theWatchsTextSizeIsFollowed() throws Exception {
        org.robolectric.RuntimeEnvironment.setFontScale(1.24f); sendToday(today("Lower Body & Core", legDay())); launch(); layout(); Line l = (Line) find("~34 min · 6 exercises"); assertTrue("30 at the standard size, now " + l.drawnSize(), l.drawnSize() > 32); android.widget.TextView b = (android.widget.TextView) find("Start workout"); assertTrue("the button's words too: " + b.getTextSize(), b.getTextSize() > 39);
    }
    @Test public void anAnswerThenSkipAtOnceAreBoth() throws Exception {
        lift(); for (int i = 0; i < 2; i++) { tap("Log set"); tap("Skip rest"); } tap("Log set"); moment(); layout(); View q = find("About right"), k = find("Skip rest"); int[] a1 = new int[2], b1 = new int[2]; q.getLocationInWindow(a1); k.getLocationInWindow(b1);
        press(a1[0] + q.getWidth() / 2f, a1[1] + q.getHeight() / 2f, 40); layout(); press(b1[0] + k.getWidth() / 2f, b1[1] + k.getHeight() / 2f, 40); assertEquals("a redraw of the same screen lets nothing fall", "NEXT", scr()); assertEquals(1, got("lift-effort").size());
    }
    @Test public void doubleTapOnATimersStartSendsOne() throws Exception { sendToday(with(today("20-minute circuit", new JSONArray()), "circuit", o("key", "circuit:p1", "name", "20-minute circuit", "line", "x", "warmUp", ""))); launch(); int before = got("timer-cmd").size(); twice("Start circuit"); assertEquals(1, got("timer-cmd").size() - before); }
    @Test public void anEndAndroidRefusedIsDoneAtTheNextOpen() throws Exception { lift(); tap("Log set"); settle(); killed(); WorkoutService.restore(app); WorkoutService.LIVE.endTold = true; launch(); FakeHealth.ended(); pump(); assertFalse(WorkoutService.LIVE.running); assertFalse(FakeHealth.recording); assertNull(workout); }
    @Test public void nothingStartsASecondWorkoutFromThePhone() throws Exception { run(); assertFalse(WorkoutService.startFromPhone(app, "Lower Body", now())); assertEquals("Run", WorkoutService.LIVE.activity); }

    // ---------------------------------------------------------------- a first open
    @Test public void aSessionThatArrivesWhileTheAppIsOpenIsShown() throws Exception { launch(); sendToday(today("Lower Body & Core", legDay())); assertTrue("on screen: " + words(), words().contains("Start workout")); }
    @Test public void aSessionThatArrivedIsShownOnTheNextWristRaise() throws Exception { launch(); sendToday(today("Lower Body & Core", legDay())); ac.pause().stop().restart().start().resume(); pump(); assertTrue("on screen: " + words(), words().contains("Start workout")); }
    @Test public void aPhoneStartReachesAWatchLeftOnCardio() throws Exception { launch(); sendToday(with(today("Lower Body & Core", legDay()), "started", now() - 5_000)); assertNotEquals("nothing on the watch says the session is running: " + words(), "CARDIO_START", scr()); assertTrue("it follows it here", WorkoutService.LIVE.running); }
    @Test public void circuitOnlyDayIsShown() throws Exception { sendToday(with(today("20-minute circuit", new JSONArray()), "circuit", o("key", "circuit:p1", "name", "20-minute circuit", "line", "4 moves × 3 · 40s on, 20s off", "warmUp", "Warm up first, 5 min"))); launch(); assertTrue(words(), words().contains("Start circuit")); }
    @Test public void whatThePhoneSaysWithNoTimerIsShown() throws Exception { launch(); note("/pt/timer", o("v", 1, "account", TAG, "kind", "off", "at", now(), "said", o("text", "That timer waited too long, so it didn't start.", "at", now())).toString()); assertNotNull("said by the phone, shown by nobody", toast()); }
    @Test public void assistanceIsNotKilogramsLifted() throws Exception { sendToday(today("Pull", arr(ex("pull", "Assisted Pull-Up Machine", 1, "8", "40 kg assist", 40.0, 5, 0, 0)))); launch(); tap("Start workout"); tap("Start"); tap("Log set"); assertFalse("summary: " + words(), words().contains("320 kg lifted")); }

    // ---------------------------------------------------------------- what Android is told
    @Test public void foregroundTypes() throws Exception { run(); assertEquals(android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH | android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION, workout.getForegroundServiceType()); assertTrue(FakeHealth.config.isGpsEnabled()); }
    @Test @Config(sdk = 33) public void routeKeepsRecordingOnWearOS4() throws Exception { run(); assertTrue(FakeHealth.config.isGpsEnabled()); assertNotEquals("no location type, so Android 11-13 cuts GPS off with the screen", 0, workout.getForegroundServiceType() & android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION); }
    @Test @Config(sdk = 34) public void wearOS5Launches() throws Exception { lift(); tap("Log set"); assertEquals("REST", scr()); }
    @Test public void timerBuzzesThroughDoNotDisturb() throws Exception {
        launch(); note("/pt/timer", timerNote().toString()); pass(11_000); android.os.Vibrator v = app.getSystemService(android.os.Vibrator.class);
        Object at = shadowOf(v).getVibrationAttributesFromLastVibration(); System.out.println("TIMER BUZZ " + at); assertTrue("as an alarm, like the rest's buzz: " + at, at instanceof android.os.VibrationAttributes && ((android.os.VibrationAttributes) at).getUsage() == android.os.VibrationAttributes.USAGE_ALARM);
    }
    @Test public void outboxCostOnTheMainThread() throws Exception {
        run(); phoneInReach = false; long t0 = 0, worst = 0; int n = 3 * 3600;
        for (int i = 0; i < n; i++) { SystemClock.setCurrentTimeMillis(now() + 1000); long s = System.nanoTime(); FakeHealth.update(140 + i % 9, 10 + i, 10 + i, 1, ExerciseState.ACTIVE); long d = System.nanoTime() - s; if (i > n - 600) { t0 += d; worst = Math.max(worst, d); } }
        settle(); String box = app.getSharedPreferences("pt_outbox", 0).getString("box", "");
        System.out.println("OUTBOX after 3 h away: " + box.length() / 1024 + " kB rewritten on the main thread each second, average " + t0 / 600 / 1000 + " us, worst " + worst / 1000 + " us on this machine; messages " + PhoneLink.waiting(app));
    }
}
