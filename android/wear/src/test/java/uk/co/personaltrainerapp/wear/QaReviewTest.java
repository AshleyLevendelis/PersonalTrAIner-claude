package uk.co.personaltrainerapp.wear;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.os.SystemClock;
import android.view.View;
import androidx.health.services.client.data.ExerciseState;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.robolectric.shadows.ShadowPowerManager;
import java.util.*;

/**
 * THE SECOND ROUND'S FAULTS (23 Dec 2026), each as it was found: what a note from the phone may do to what he has just done
 * on the watch, whose count is right, and a workout that ends while nobody is looking.
 */
public class QaReviewTest extends QaBase {
    private List<JSONObject> got(String type) throws Exception { settle(); List<JSONObject> o = new ArrayList<>(); synchronized (received) { for (String s : received) { JSONObject j = new JSONObject(s); if (type.equals(j.optString("type"))) o.add(j); } } return o; }
    private static Object field(Object o, String n) throws Exception { java.lang.reflect.Field f = o.getClass().getDeclaredField(n); f.setAccessible(true); return f.get(o); }
    private void killed() throws Exception {
        try { ac.pause().stop(); } catch (Throwable ignored) { }
        for (Object[] h : new Object[][] { { workout, "main" }, { timer, "h" }, { a, "main" }, { a, "startWait" }, { a, "keepOnTimeout" } }) if (h[0] != null) ((android.os.Handler) field(h[0], (String) h[1])).removeCallbacksAndMessages(null);
        workout = null; timer = null; ac = null; FakeHealth.callbacks.clear(); freshProcess();
    }
    private void run() throws Exception { launch(); tap("Start run"); FakeHealth.update(150, 10, 10, 1, ExerciseState.ACTIVE); pump(); }
    private void endRun() { tap("Pause"); holdOn("Hold to end", 1700); }
    private void row(String t) { View v = find(root(), t, false); while (v != null && !v.isClickable()) v = (View) v.getParent(); assertNotNull(t + " in " + words(), v); moment(); v.performClick(); pump(); }
    private void step(String which) { moment(); layout(); View v = find(which); int[] p = new int[2]; v.getLocationInWindow(p); press(p[0] + v.getWidth() / 2f, p[1] + v.getHeight() / 2f, 60); }
    private void quick(String t, int after) { shadowOf(android.os.Looper.getMainLooper()).idleFor(java.time.Duration.ofMillis(after)); layout(); View v = find(t); int[] p = new int[2]; v.getLocationInWindow(p); press(p[0] + v.getWidth() / 2f, p[1] + v.getHeight() / 2f, 60); }

    /** The lower-body day as this build's phone sends it: the squat's sets done, its next set, and the sets it names as saved. */
    private JSONObject phone(int squats, boolean resting) throws Exception {
        JSONObject o = today("Lower Body", arr(with(ex("sq", "Barbell Back Squat", 3, "6-8", "102.5 kg", 102.5, 2.5, 150, squats), "bar", 20),
                ex("row", "Seated Cable Row", 3, "8-12", "47.5 kg", 47.5, 2.5, 90, 0), ex("lun", "Dumbbell Reverse Lunge", 3, "10-12", "20 kg per hand", 20.0, 1, 75, 0)));
        List<String> saved = new ArrayList<>();
        for (JSONObject j : got("set")) saved.add(j.getString("id"));
        for (JSONObject j : got("set-undo")) saved.add(j.getString("id"));
        with(o, "acks", 1, "acked", new JSONArray(saved), "now", o("id", "sq", "reps", 8, "kg", 102.5));
        if (WorkoutService.LIVE.startedAt > 0) with(o, "started", WorkoutService.LIVE.startedAt);
        if (resting) with(o, "rest", o("endsAt", now() + Math.max(0, WorkoutService.LIVE.restEndsAt - SystemClock.elapsedRealtime()), "totalMs", 150_000, "name", "Barbell Back Squat"));
        return o;
    }
    private void begin() throws Exception { sendToday(phone(0, false)); launch(); tap("Start workout"); }
    private JSONObject upper() { return today("Upper Push", arr(ex("bench", "Barbell Bench Press", 4, "8", "60 kg", 60.0, 2.5, 120, 0))); }
    private static void utc() { TimeZone.setDefault(TimeZone.getTimeZone("UTC")); }
    private static void dayOn() { TimeZone.setDefault(new SimpleTimeZone(TimeZone.getDefault().getRawOffset() + 1440 * 60_000, "QA3")); }
    private static void clockAt(int hour, int min) { Calendar c = Calendar.getInstance(TimeZone.getTimeZone("UTC")); TimeZone.setDefault(new SimpleTimeZone((hour * 60 + min - c.get(Calendar.HOUR_OF_DAY) * 60 - c.get(Calendar.MINUTE)) * 60_000, "QA")); }
    private static void minutesOn(int m) { TimeZone.setDefault(new SimpleTimeZone(TimeZone.getDefault().getRawOffset() + m * 60_000, "QA2")); }

    // ---------------------------------------------------------------- A. a note from the phone leaves his own moves alone
    @Test public void aNoteMidEditKeepsTheWeight() throws Exception {
        begin(); tap("Log set"); sendToday(phone(1, true)); skip(); tap("Weight 102.5 kg. Tap to change"); step("Increase"); step("Increase"); sendToday(phone(1, false));
        assertEquals("EDIT", scr()); back(); assertTrue(words(), words().contains("107.5")); tap("Log set"); JSONObject s = got("set").get(1);
        assertEquals(107.5, s.getDouble("kg"), 0.01); assertEquals(107.5, s.getJSONObject("saw").getDouble("kg"), 0.01); assertEquals(2, s.getInt("setNumber"));
    }
    @Test public void aNoteKeepsTheReps() throws Exception { begin(); tap("8 reps. Tap to change"); step("Decrease"); step("Decrease"); back(); sendToday(phone(0, false)); assertTrue(words(), words().contains("| 6 |")); }
    @Test public void aNoteKeepsTheLiftHePicked() throws Exception {
        begin(); tap("Log set"); sendToday(phone(1, true)); openList(); row("Seated Cable Row"); sendToday(phone(1, false)); assertTrue(words(), words().contains("Seated Cable Row"));
        tap("Log set"); assertEquals("row", got("set").get(1).getString("exerciseId"));
    }
    @Test public void aNoteKeepsHimOnTheNextExercise() throws Exception { begin(); tap("Log set"); sendToday(phone(1, true)); openList(); row("Next exercise"); sendToday(phone(1, false)); assertTrue(words(), words().contains("Row")); }
    @Test public void aNoteKeepsSkippedWarmUpsSkipped() throws Exception {
        JSONObject p = phone(0, false); p.getJSONArray("exercises").getJSONObject(0).put("warmups", arr(o("n", 1, "reps", 8, "kg", 40), o("n", 2, "reps", 5, "kg", 60))).put("warmupRest", 90);
        sendToday(p); launch(); tap("Start workout"); tap("Skip warm-ups"); sendToday(with(p, "started", now())); assertTrue(words(), words().contains("Set 1 of 3"));
    }
    @Test public void thePhoneChangingTheLiftWins() throws Exception {
        begin(); tap("Weight 102.5 kg. Tap to change"); step("Increase"); back(); assertTrue(words(), words().contains("| 105 |"));
        JSONObject lighter = phone(0, false); lighter.getJSONArray("exercises").getJSONObject(0).put("kg", 90).put("load", "90 kg"); lighter.getJSONObject("now").put("kg", 90); sendToday(lighter); assertTrue("the phone made it lighter: " + words(), words().contains("| 90 |"));
        tap("Weight 90 kg. Tap to change"); step("Increase"); back(); JSONObject one = phone(1, false); one.getJSONArray("exercises").getJSONObject(0).put("kg", 90).put("load", "90 kg"); one.getJSONObject("now").put("kg", 90); sendToday(one);
        assertTrue("a set of it logged on the phone: " + words(), words().contains("Set 2 of 3") && words().contains("| 90 |"));
    }
    @Test public void hisOwnSetArrivingIsNotThePhoneChangingTheLift() throws Exception {
        begin(); phoneInReach = false; tap("Log set"); settle(); skip(); tap("Weight 102.5 kg. Tap to change"); step("Increase"); phoneInReach = true; PhoneLink.flush(app); settle();
        JSONObject p = phone(1, false); p.getJSONObject("now").put("kg", 100); sendToday(p); assertEquals("EDIT", scr()); back(); assertTrue(words(), words().contains("| 105 |") && words().contains("Set 2 of 3"));
    }
    @Test public void anotherSessionStartsAfresh() throws Exception { begin(); tap("Barbell Back Squat"); row("Seated Cable Row"); JSONObject other = phone(0, false); sendToday(with(other, "title", "Full Body")); assertTrue(words(), words().contains("Squat")); }
    @Test public void tomorrowsNoteKeepsHisWeight() throws Exception { clockAt(23, 58); begin(); tap("Weight 102.5 kg. Tap to change"); step("Increase"); minutesOn(5); sendToday(phone(0, false)); back(); assertTrue(words(), words().contains("| 105 |")); }
    @Test public void aNoteUnderHisFingerLogsNothingUnseen() throws Exception {
        begin(); moment(); layout(); View v = find("Log set"); int[] p = new int[2]; v.getLocationInWindow(p); JSONObject n = phone(0, false); n.getJSONArray("exercises").getJSONObject(0).put("kg", 60).put("load", "60 kg"); n.getJSONObject("now").put("kg", 60); sendToday(n);
        press(p[0] + v.getWidth() / 2f, p[1] + v.getHeight() / 2f, 40); assertEquals("LOG", scr()); assertEquals(0, got("set").size()); tap("Log set"); assertEquals(60, got("set").get(0).getJSONObject("saw").getDouble("kg"), 0.01);
    }

    // ---------------------------------------------------------------- B. the watch's count is the phone's, plus the sets on their way
    @Test public void aSetDeletedOnThePhoneIsGoneHere() throws Exception { begin(); tap("Log set"); sendToday(phone(1, true)); skip(); sendToday(phone(0, false)); assertTrue(words(), words().contains("Set 1 of 3")); tap("Log set"); assertEquals(1, got("set").get(1).getInt("setNumber")); }
    @Test public void aSetDeletedWhileAnotherIsOnItsWay() throws Exception {
        begin(); tap("Log set"); skip(); JSONObject one = phone(0, false); phoneInReach = false; tap("Log set"); skip(); assertTrue(words(), words().contains("Set 3 of 3"));
        sendToday(one); assertTrue("the first deleted there, the second still coming: " + words(), words().contains("Set 2 of 3"));
    }
    @Test public void thePhonesOwnThirdSetIsNotTheWatchs() throws Exception {
        begin(); phoneInReach = false; tap("Log set"); skip(); sendToday(phone(1, false)); assertTrue("one there, one waiting: " + words(), words().contains("Set 3 of 3")); assertNotEquals("", PhoneLink.pendingLine(app, TodayStore.today()));
    }
    @Test public void anOlderPhonesCountStillAnswers() throws Exception {
        begin(); tap("Log set"); skip(); JSONObject p = phone(1, false); p.remove("acks"); p.remove("acked"); sendToday(p); assertEquals("", PhoneLink.pendingLine(app, TodayStore.today())); assertTrue(words(), words().contains("Set 2 of 3"));
        p.getJSONArray("exercises").getJSONObject(0).put("done", 0); sendToday(p); assertTrue(words(), words().contains("Set 1 of 3"));
    }
    @Test public void undoneThenLoggedAgainWithThePhoneAway() throws Exception { // 7
        begin(); tap("Weight 102.5 kg. Tap to change"); step("Increase"); back(); tap("Log set"); skip(); sendToday(phone(1, false)); phoneInReach = false;
        double shown = 102.5; assertTrue(words(), words().contains("| 102.5 |")); tap("Log set"); openList(); row("Undo set 2"); assertTrue(words(), words().contains("Set 2 of 3")); assertTrue(words(), words().contains("| 102.5 |")); tap("Log set"); skip(); assertTrue(words(), words().contains("Set 3 of 3"));
        assertEquals("one waiting, not the one taken back", 1, waitingSets()); phoneInReach = true; PhoneLink.flush(app); List<JSONObject> s = got("set"); assertEquals(3, s.size()); assertEquals(s.get(1).getString("id"), got("set-undo").get(0).getString("undoes")); assertEquals(shown, s.get(2).getJSONObject("saw").getDouble("kg"), 0.01);
        sendToday(phone(2, false)); assertTrue(words(), words().contains("Set 3 of 3")); assertEquals("", PhoneLink.pendingLine(app, TodayStore.today()));
    }
    private int waitingSets() { String l = PhoneLink.pendingLine(app, TodayStore.today()).replaceAll("\\D+(\\d+).*", "$1").replaceAll("^(\\d+).*", "$1"); return l.isEmpty() ? 0 : Integer.parseInt(l); }
    @Test public void setsLoggedPastMidnightStayCounted() throws Exception {
        clockAt(23, 58); begin(); tap("Log set"); JSONObject before = phone(1, true); sendToday(before); minutesOn(5); JSONObject t = upper(); sendToday(t); skip(); tap("Log set"); skip(); assertTrue(words(), words().contains("Set 3 of 3"));
        List<String> ids = new ArrayList<>(); for (JSONObject j : got("set")) ids.add(j.getString("id")); sendToday(with(t, "acks", 1, "acked", new JSONArray(ids))); assertTrue("saved to its own day there, and still counted here: " + words(), words().contains("Set 3 of 3"));
    }

    // ---------------------------------------------------------------- C. "on your phone" is said once it is
    @Test public void onYourPhoneOnlyOnceItIs() throws Exception {
        begin(); tap("Log set"); openList(); row("End workout"); tap("Save"); FakeHealth.ended(); settle(); pass(4_000); assertTrue(words(), words().contains("Saved on watch") && words().contains("1 set") && !words().contains("Your sets are on your phone")); shot("review-saved-on-watch");
        sendToday(phone(1, false)); pass(2_000); assertTrue(words(), words().contains("Your sets are on your phone"));
    }
    /** "Run" and "Walk", with outdoors or indoors chosen under the name; a bike or a rower has no route, so is never asked (his, 1 Jan 2027). */
    @Test public void onlyWorkOnFootAsksWhere() throws Exception {
        launch(); StringBuilder seen = new StringBuilder();
        for (int i = 0; i < 4; i++) { assertEquals("CARDIO_START", scr()); String w = " | " + words() + " | "; boolean foot = w.contains(" | Run | ") || w.contains(" | Walk | "); assertEquals(w, foot, w.contains("Outdoor") && w.contains("Indoor")); seen.append(w); tap("Another activity"); }
        tap("The activity before"); assertTrue("and back again: " + words(), words().contains("| Row |"));
        tap("Timers"); assertEquals("the timers are one tap from a day with nothing to lift", "TIMERS", scr());
        for (String n : new String[] { "Run", "Walk", "Cycle", "Row" }) assertTrue(n + " in " + seen, seen.toString().contains(" | " + n + " | "));
    }
    /** Outdoor is where it starts, and records the route. */
    @Test public void outdoorsSavesTheRoute() throws Exception { launch(); assertTrue(words(), words().contains("Saves your route")); tap("Start run"); pump(); assertTrue(FakeHealth.config.isGpsEnabled()); assertTrue(FakeHealth.config.getDataTypes().contains(androidx.health.services.client.data.DataType.LOCATION)); }
    /** Indoor never switches location on, still counts steps and distance, is kept for next time, and Outdoor brings the route back. */
    @Test public void indoorsLeavesLocationOff() throws Exception {
        launch(); tap("Indoor"); assertTrue(words(), words().contains("Location stays off")); shot("review-indoor-run"); tap("Start run"); pump();
        noRouteAsked(); assertTrue(FakeHealth.config.getDataTypes().contains(androidx.health.services.client.data.DataType.STEPS_TOTAL)); assertTrue(FakeHealth.config.getDataTypes().contains(androidx.health.services.client.data.DataType.HEART_RATE_BPM));
        FakeHealth.update(150, 400, 300, 20, ExerciseState.ACTIVE); pass(60_000); assertEquals(400, WorkoutService.LIVE.steps);
        killed(); launch(); pump(); assertTrue(WorkoutService.LIVE.running && WorkoutService.LIVE.inside);
        assertEquals("still no location once picked up", 0, workout.getForegroundServiceType() & android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
        endRun(); FakeHealth.ended(); pump(); tap("Save"); if (scr().equals("EFFORT")) tap("Easy"); settle(); assertEquals("Run", got("cardio-end").get(0).getString("activity"));
    }
    @Test public void theChoiceIsKeptAndChangedBack() throws Exception { launch(); tap("Indoor"); tap("Another activity"); assertTrue(words(), words().contains("Walk") && words().contains("Location stays off")); tap("Outdoor"); tap("Start walk"); pump(); assertTrue(FakeHealth.config.isGpsEnabled()); }
    private void planned(String name) throws Exception { sendToday(with(today("", new JSONArray()), "cardio", o("activity", name, "name", name, "effort", "Easy", "line", "30 min, easy", "minutes", 30, "rounds", 0, "onFoot", true))); launch(); }
    @Test public void aPlannedJogIsAskedToo() throws Exception { planned("Easy jog"); tap("Indoor"); assertTrue(words(), words().contains("30 min, easy")); shot("review-planned-jog-indoor"); tap("Start session"); pump(); noRouteAsked(); }
    @Test public void aPlannedTreadmillSessionIsIndoors() throws Exception { planned("Incline treadmill walk"); assertFalse(words(), words().contains("Outdoor")); tap("Start session"); pump(); noRouteAsked(); }
    @Test public void outdoorsWithLocationOffSaysSo() throws Exception { shadowOf(app).denyPermissions("android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION"); launch(); assertTrue(words(), words().contains("Location off, no route")); shot("review-location-off"); tap("Start run"); pump(); noRouteAsked(); assertTrue(WorkoutService.LIVE.running); }
    private void noRouteAsked() { assertFalse(FakeHealth.config.isGpsEnabled()); assertFalse(FakeHealth.config.getDataTypes().contains(androidx.health.services.client.data.DataType.LOCATION)); assertEquals(0, workout.getForegroundServiceType() & android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION); }
    @Test public void aRunIsOnThePhoneOnceItIsLogged() throws Exception {
        run(); pass(60_000); endRun(); FakeHealth.ended(); pass(1_000); note("/pt/account", signedIn(TAG, OWNER, "").toString()); tap("Save"); if (scr().equals("EFFORT")) tap("Easy"); settle(); pass(4_000); assertTrue(words(), words().contains("Saved on watch") && words().replace(" | ", " ").contains("Open the app on your phone")); shot("review-run-on-watch");
        pass(1_000); note("/pt/account", signedIn(TAG, OWNER, got("cardio-end").get(0).getString("id")).toString()); pass(2_000); assertTrue(words(), words().contains("It's logged on your phone"));
    }
    private JSONObject signedIn(String tag, String owner, String logged) { return o("signedIn", true, "account", tag, "owner", owner, "acks", 1, "logged", arr(logged), "at", now()); }

    // ---------------------------------------------------------------- D. a workout left open
    private void left(boolean otherApp) throws Exception { utc(); begin(); tap("Log set"); skip(); FakeHealth.active(120); pump(); if (otherApp) { FakeHealth.recording = false; FakeHealth.otherApp = true; FakeHealth.ended(); pump(); ac.pause().stop(); } }
    private void nextDay() { SystemClock.setCurrentTimeMillis(now() + 24 * 3600_000L); dayOn(); }
    @Test public void aLiftAnotherAppCutOffLetsTheNextDayThrough() throws Exception {
        left(true); String day = TodayStore.today(); long acted = now(); nextDay(); sendToday(upper()); assertEquals("Upper Push", new TodayTile().words(app)[1]);
        ac.restart().start().resume(); pump(); assertFalse(WorkoutService.LIVE.running); assertNull(TodayStore.sessionDay); assertTrue(words(), words().contains("Upper") && words().contains("Start workout"));
        assertEquals(1, got("lift-end").size()); JSONObject e = got("lift-end").get(0); assertEquals(day, e.getString("date")); assertTrue("it ended at his last set", Math.abs(e.getLong("endedAt") - acted) < 60_000); FakeHealth.ended(); pump(); assertNull(workout);
    }
    @Test public void theTileAloneNoticesIt() throws Exception { left(true); nextDay(); app.getSharedPreferences("pt_today", 0).edit().putString("json", upper().toString()).commit(); assertEquals("Today", new TodayTile().words(app)[0]); assertFalse(WorkoutService.LIVE.running); }
    @Test public void theAppAloneNoticesIt() throws Exception { left(true); SystemClock.setCurrentTimeMillis(now() + 2 * 3600_000L); ac.restart().start().resume(); pump(); assertEquals("the same day: here to save", "SUMMARY", scr()); tap("Save"); assertEquals(1, got("lift-end").size()); }
    @Test public void leftOnScreenItEndsToo() throws Exception { left(false); FakeHealth.recording = false; FakeHealth.otherApp = true; back(); tap("Continue"); pass(95 * 60_000); assertEquals("SUMMARY", scr()); }
    @Test public void aKilledLiftOpenedTheNextDay() throws Exception { // 4
        left(false); settle(); String day = TodayStore.today(); killed(); FakeHealth.recording = false; nextDay(); sendToday(upper()); assertEquals("Upper Push", new TodayTile().words(app)[1]); launch(); assertTrue(words(), words().contains("Upper") && words().contains("Start workout"));
        assertEquals(1, got("lift-end").size()); assertEquals(day, got("lift-end").get(0).getString("date")); assertNull(workout); assertFalse(FakeHealth.recording);
    }
    @Test public void aKilledLiftAndThePhoneStartsTheNext() throws Exception {
        left(false); settle(); killed(); FakeHealth.recording = false; nextDay(); sendToday(with(upper(), "started", now() - 3000)); launch(); pass(2_000); assertTrue("today's session, followed: " + scr() + " " + words(), WorkoutService.LIVE.running && words().contains("Bench")); assertEquals(TodayStore.today(), WorkoutService.LIVE.day);
    }

    // ---------------------------------------------------------------- 3. ended from the phone while the home shows it
    @Test public void finishedOnThePhoneWhileOnHome() throws Exception { begin(); tap("Log set"); skip(); back(); assertTrue(words(), words().contains("In progress")); sendToday(with(phone(1, false), "finished", true)); FakeHealth.ended(); pump(); assertFalse(words(), words().contains("In progress")); assertTrue(words(), words().contains("Session done") && words().contains("Continue")); shot("review-finished-on-phone"); assertNull(workout); }
    @Test public void finishedOnThePhoneMidSet() throws Exception { begin(); tap("Log set"); skip(); sendToday(with(phone(1, false), "finished", true)); FakeHealth.ended(); pump(); assertEquals("HOME", scr()); assertEquals(0, got("lift-end").size()); }
    @Test public void signedOutWhileOnHome() throws Exception { begin(); back(); back(); note("/pt/account", "{\"signedOut\":true,\"at\":" + now() + "}"); FakeHealth.ended(); pump(); assertEquals("CARDIO_START", scr()); assertFalse(words(), words().contains("Continue")); }

    // ---------------------------------------------------------------- a finished session whose Save is never tapped
    private void toSummary() throws Exception { begin(); tap("Log set"); openList(); row("End workout"); assertEquals("SUMMARY", scr()); }
    @Test public void saveNeverTapped() throws Exception {
        toSummary(); long ended = WorkoutService.LIVE.endedAt; pass(170_000); assertEquals(0, got("lift-end").size()); assertTrue(WorkoutService.LIVE.running); pass(15_000); FakeHealth.ended(); pump(); assertEquals(1, got("lift-end").size()); assertEquals(ended, got("lift-end").get(0).getLong("endedAt"));
        assertFalse("the sensor is let go", FakeHealth.recording); assertNull(workout); tap("Save"); assertTrue(words(), words().contains("Saved")); assertEquals("told once", 1, got("lift-end").size());
    }
    @Test public void saveNeverTappedWithTheWatchAsleep() throws Exception { toSummary(); ac.pause().stop(); ((android.os.Handler) field(workout, "main")).removeCallbacksAndMessages(null); SystemClock.setCurrentTimeMillis(now() + 200_000); FakeHealth.active(80); FakeHealth.ended(); pump(); assertEquals(1, got("lift-end").size()); assertFalse(FakeHealth.recording); }
    @Test public void backToLiftingFromTheSummaryIsNotEnded() throws Exception { toSummary(); tap("Workout done"); row("Seated Cable Row"); pass(5 * 60_000); assertEquals("LOG", scr()); assertTrue(WorkoutService.LIVE.running); assertEquals(0, got("lift-end").size()); }

    // ---------------------------------------------------------------- the third round: one more set after the automatic end
    /** Save left untapped until the session ends by itself, then back to the squat from its summary. */
    private void oneMore(int seconds) throws Exception {
        pass(seconds * 1000L); FakeHealth.ended(); pump(); assertEquals("SUMMARY", scr()); assertFalse(WorkoutService.LIVE.running); tap("Workout done"); row("Barbell Back Squat"); assertEquals("LOG", scr()); tap("Log set");
    }
    /** Off the "Saved" screen, whichever word its button has while the last message is still on its way (a busy machine is slow to send it). */
    private void saidSaved() throws Exception { settle(); pump(); if (find("Done") != null) tap("Done"); else tap("Back"); }
    private JSONObject last(String type) throws Exception { List<JSONObject> l = got(type); return l.get(l.size() - 1); }
    @Test public void oneMoreSetAfterTheAutomaticEnd() throws Exception {
        toSummary(); long began = WorkoutService.LIVE.startedAt; oneMore(200); assertEquals("REST", scr()); assertTrue("the workout goes on", WorkoutService.LIVE.running); assertEquals("the same one", began, WorkoutService.LIVE.startedAt); assertTrue(FakeHealth.recording);
        JSONObject on = last("lift-start"); assertEquals(began, on.getLong("startedAt")); assertTrue("the phone hears that its End no longer stands", on.getLong("resumedAt") >= got("lift-end").get(0).getLong("endedAt"));
        pass(155_000); assertEquals("its rest buzzes", 900, shadowOf(app.getSystemService(android.os.Vibrator.class)).getPattern()[1]); assertEquals("LOG", scr());
        tap("Barbell Back Squat"); row("End workout"); tap("Save"); assertEquals(2, got("lift-end").size()); assertEquals(began, last("lift-end").getLong("startedAt")); assertTrue(last("lift-end").getLong("endedAt") > on.getLong("resumedAt"));
    }
    @Test public void oneMoreSetPastMidnightIsItsOwnDays() throws Exception {
        clockAt(23, 57); String day = TodayStore.today(); toSummary(); minutesOn(10); assertNotEquals(day, TodayStore.today()); sendToday(upper()); oneMore(200);
        assertEquals(day, last("set").getString("date")); assertEquals("sq", last("set").getString("exerciseId")); assertEquals(day, WorkoutService.LIVE.day); assertTrue(words(), scr().equals("REST") && words().contains("| Set 3 of 3 |"));
        openList(); row("End workout"); tap("Save"); assertEquals(day, last("lift-end").getString("date")); assertNull("saved: today is today", TodayStore.sessionDay); saidSaved(); assertTrue(words(), words().contains("Upper"));
    }
    @Test public void oneMoreSetAfterAnHourAndAHalf() throws Exception {
        begin(); tap("Log set"); skip(); idleHere(); FakeHealth.ended(); pump(); assertEquals("SUMMARY", scr()); tap("Workout done"); row("Barbell Back Squat"); tap("Log set"); assertTrue(WorkoutService.LIVE.running); assertEquals("REST", scr()); assertEquals("nothing was said to the phone, so there is nothing to take back", 0, got("lift-end").size()); assertEquals(1, got("lift-start").size());
        FakeHealth.active(90); pump(); assertEquals("REST", scr());
    }
    @Test public void theSummaryAsleepAndWokenGoesOnToo() throws Exception {
        toSummary(); ac.pause().stop(); SystemClock.setCurrentTimeMillis(now() + 400_000); FakeHealth.active(80); FakeHealth.ended(); pump(); assertFalse(WorkoutService.LIVE.running); ac.restart().start().resume(); pump(); assertEquals("SUMMARY", scr());
        tap("Workout done"); row("Seated Cable Row"); ac.pause().stop().restart().start().resume(); pump(); assertEquals("LOG", scr()); tap("Log set"); assertTrue(WorkoutService.LIVE.running); assertEquals("row", last("set").getString("exerciseId"));
    }
    @Test public void theEndBeforeDoesNotEndItAgain() throws Exception {
        toSummary(); oneMore(200); sendToday(with(phone(2, false), "finished", true)); assertTrue("the phone's answer to the first End", WorkoutService.LIVE.running); sendToday(phone(2, false)); assertTrue(WorkoutService.LIVE.running);
        sendToday(with(phone(2, false), "finished", true)); assertFalse("finished on the phone since", WorkoutService.LIVE.running);
    }
    @Test public void itsLastReadingsLeaveHimWhereHeIs() throws Exception { toSummary(); pass(183_000); assertFalse(WorkoutService.LIVE.running); tap("Workout done"); row("Barbell Back Squat"); assertEquals("LOG", scr()); FakeHealth.ended(); pump(); assertEquals("LOG", scr()); }
    @Test public void notTakenBackToTheSummaryHeLeft() throws Exception { begin(); tap("Log set"); skip(); for (int i = 0; i < 95 && WorkoutService.LIVE.running; i++) { pass(60_000); FakeHealth.update(90, -1, -1, 200, ExerciseState.ACTIVE); pump(); } assertEquals("SUMMARY", scr()); tap("Workout done"); row("Barbell Back Squat"); FakeHealth.ended(); pump(); assertEquals("LOG", scr()); ac.pause().stop().restart().start().resume(); pump(); assertEquals("LOG", scr()); }
    @Test public void theTimeBetweenIsNoEffort() throws Exception {
        begin(); tap("Log set"); for (int i = 0; i < 10; i++) { pass(1000); FakeHealth.active(150); } pump(); openList(); row("End workout"); oneMore(200); for (int i = 0; i < 10; i++) { pass(1000); FakeHealth.active(150); } pump();
        long all = 0; for (int z = 1; z <= 5; z++) all += WorkoutService.LIVE.zones.msIn(z, now()); assertTrue("some: " + all, all > 10_000); assertTrue("never the wait between: " + all, all < 60_000);
    }
    @Test public void savedAfterItEndedItselfIsOver() throws Exception { clockAt(23, 57); toSummary(); minutesOn(10); sendToday(upper()); pass(200_000); FakeHealth.ended(); pump(); assertNotNull(TodayStore.sessionDay); tap("Save"); assertNull(TodayStore.sessionDay); saidSaved(); assertTrue(words(), words().contains("Upper")); }
    // THE APP CLOSED BY THE WATCH BETWEEN THE AUTOMATIC END AND HIS NEXT SET (25 Dec 2026).
    @Test public void oneMoreSetAfterAKill() throws Exception {
        clockAt(23, 57); String day = TodayStore.today(); toSummary(); long began = WorkoutService.LIVE.startedAt; minutesOn(10); sendToday(upper()); pass(200_000); FakeHealth.ended(); pump(); assertEquals(1, got("lift-end").size());
        killed(); launch(); assertEquals("still on that day", day, TodayStore.day()); assertFalse(words(), words().contains("Upper"));
        tap("Continue"); if (find("Start") != null) assertEquals("LOG", scr()); if (!WorkoutService.LIVE.running) pump(); tap("Log set"); assertTrue(WorkoutService.LIVE.running); assertEquals("the same session", began, WorkoutService.LIVE.startedAt); assertEquals(day, last("set").getString("date"));
        assertEquals("the phone hears that its End no longer stands", began, last("lift-start").getLong("startedAt")); assertTrue(last("lift-start").has("resumedAt")); assertEquals(2, got("lift-start").size());
    }
    @Test public void toldAfterMidnightItIsStillHisAfterAKill() throws Exception {
        clockAt(23, 0); String day = TodayStore.today(); begin(); tap("Log set"); skip(); idleHere(); FakeHealth.ended(); pump(); minutesOn(60); assertNotEquals(day, TodayStore.today()); assertEquals("ended by itself, nothing told yet", 0, got("lift-end").size());
        ac.pause().stop().restart().start().resume(); pump(); assertEquals("told on the day after", 1, got("lift-end").size()); killed(); launch(); assertEquals(day, TodayStore.day()); assertTrue(WorkoutService.LIVE.byItself);
    }
    @Test public void afterItsThreeHoursAKilledOneIsOver() throws Exception { toSummary(); pass(200_000); FakeHealth.ended(); pump(); killed(); SystemClock.setCurrentTimeMillis(now() + 4 * 3600_000L); launch(); assertFalse(WorkoutService.LIVE.byItself); assertNull(TodayStore.sessionDay); }
    @Test public void savedAfterItEndedItselfStaysOverAfterAKill() throws Exception { toSummary(); pass(200_000); FakeHealth.ended(); pump(); tap("Save"); saidSaved(); killed(); launch(); assertFalse(WorkoutService.LIVE.byItself); assertNull(TodayStore.sessionDay); }
    @Test public void savedByHimIsOver() throws Exception { toSummary(); tap("Save"); FakeHealth.ended(); pump(); saidSaved(); long began = WorkoutService.LIVE.startedAt; pass(5_000); tap("Continue"); assertTrue("a new one", WorkoutService.LIVE.startedAt > began); assertFalse(last("lift-start").has("resumedAt")); }
    @Test public void theNextMorningIsTheNextDays() throws Exception {
        utc(); toSummary(); pass(200_000); FakeHealth.ended(); pump(); ac.pause().stop(); SystemClock.setCurrentTimeMillis(now() + 9 * 3600_000L); dayOn(); sendToday(upper()); assertEquals("Upper Push", new TodayTile().words(app)[1]); ac.restart().start().resume(); pump(); assertEquals("HOME", scr()); assertTrue(words(), words().contains("Upper"));
    }
    @Test public void backHomeAndOnWithIt() throws Exception { toSummary(); long began = WorkoutService.LIVE.startedAt; pass(200_000); FakeHealth.ended(); pump(); back(); if (!scr().equals("HOME")) back(); assertEquals("HOME", scr()); tap("Continue"); assertTrue(WorkoutService.LIVE.running); assertEquals(began, WorkoutService.LIVE.startedAt); }
    @Test public void theBeltHeSawGoesWithTheSet() throws Exception {
        JSONObject t = today("Pull", arr(with(ex("pu", "Pull-Ups", 3, "6-8", "BW + 10 kg", null, 2.5, 120, 0), "added", 10), ex("di", "Dips", 3, "8", "BW", null, 2.5, 90, 0))); sendToday(t); launch(); tap("Start workout"); tap("Log set");
        assertEquals(10, last("set").getJSONObject("saw").getDouble("added"), 0.01); assertFalse(last("set").has("kg")); openList(); row("Dips"); tap("Log set"); assertFalse("an older phone says nothing of a belt", last("set").getJSONObject("saw").has("added"));
    }

    // ---------------------------------------------------------------- 5, 6. one workout after another, one person after another
    private void idleHere() { for (int i = 0; i < 95; i++) { pass(60_000); FakeHealth.update(90, -1, -1, 200, ExerciseState.ACTIVE); pump(); } }
    @Test public void aRunAfterALiftThatEndedItself() throws Exception { begin(); tap("Log set"); skip(); idleHere(); assertEquals("SUMMARY", scr()); back(); tap("Cardio"); tap("Start run"); pass(60_000); assertEquals("the phone is told the lift ended", 1, got("lift-end").size()); assertEquals("lift-end first", "lift-end", ends().get(0)); }
    private List<String> ends() throws Exception { settle(); List<String> l = new ArrayList<>(); synchronized (received) { for (String s : received) { String t = new JSONObject(s).optString("type"); if (t.equals("lift-end") || t.equals("cardio-start")) l.add(t); } } return l; }
    @Test public void selfEndedYesterdayIsToldQuietly() throws Exception {
        utc(); begin(); String day = TodayStore.today(); tap("Log set"); skip(); ac.pause().stop(); idleHere(); assertTrue(WorkoutService.LIVE.liftUnsent); FakeHealth.ended(); pump(); dayOn(); sendToday(upper()); assertEquals("with the app closed", 1, got("lift-end").size());
        ac.restart().start().resume(); pump(); assertEquals(1, got("lift-end").size()); assertEquals(day, got("lift-end").get(0).getString("date")); assertTrue(words(), words().contains("Upper"));
    }
    @Test public void selfEndedYesterdayOpenedBeforeThePhoneSpeaks() throws Exception {
        utc(); begin(); String day = TodayStore.today(); tap("Log set"); skip(); ac.pause().stop(); idleHere(); FakeHealth.ended(); pump(); dayOn();
        ac.restart().start().resume(); pump(); assertNotEquals("yesterday's is not asked about", "SUMMARY", scr()); assertEquals(1, got("lift-end").size()); assertEquals(day, got("lift-end").get(0).getString("date"));
    }
    @Test public void anotherPersonMidRun() throws Exception {
        run(); pass(60_000); FakeHealth.update(150, 300, 400, 20, ExerciseState.ACTIVE); settle(); pass(1_000); FakeHealth.update(152, 305, 405, 20, ExerciseState.ACTIVE); settle(); received.clear(); FakeHealth.update(153, 306, 406, 20, ExerciseState.ACTIVE); note("/pt/account", signedIn("ffff01", "ffff02", "").toString()); assertFalse(WorkoutService.LIVE.running); FakeHealth.update(150, 310, 420, 21, ExerciseState.ACTIVE); pass(11_000); FakeHealth.ended(); settle();
        assertEquals("nothing of the first person's goes on: " + received, 0, got("hr").size() + got("cardio-end").size() + got("route").size()); assertEquals("CARDIO_START", scr()); assertNull(workout); assertFalse(FakeHealth.recording); assertTrue(FakeHealth.callbacks.isEmpty()); killed(); launch(); assertEquals("CARDIO_START", scr());
    }
    @Test public void signedOutUnseenThenAnotherPerson() throws Exception {
        run(); pass(60_000); FakeHealth.update(150, 300, 400, 20, ExerciseState.ACTIVE); pass(11_000); FakeHealth.update(150, 310, 410, 21, ExerciseState.ACTIVE); settle(); killed(); pass(1000); note("/pt/account", "{\"signedOut\":true,\"at\":" + now() + "}"); assertNull("no service is asked for that Android would refuse", workout);
        pass(1000); received.clear(); note("/pt/account", signedIn("ffff01", "ffff02", "").toString()); launch(); assertEquals("CARDIO_START", scr()); assertEquals(0, got("hr").size()); assertFalse(FakeHealth.recording);
    }

    // ---------------------------------------------------------------- 9. the rest, once answered
    @Test public void theSetLineIsBackOnceAnswered() throws Exception {
        JSONObject p = phone(2, false); p.getJSONArray("exercises").getJSONObject(0).put("askEffort", true); sendToday(p); launch(); tap("Continue"); tap("Log set"); assertTrue(words(), words().contains("How did that feel?") && !words().contains("Set 1 of 3")); tap("About right");
        assertTrue(words(), words().contains("Next lift") && words().contains("47.5 kg × ") && !words().contains("How did that feel?")); shot("review-answered");
    }

    // ---------------------------------------------------------------- small ones: a second kill, the dial, a refused location
    @Test public void anEndedLiftDoesNotComeBack() throws Exception { begin(); tap("Log set"); FakeHealth.active(120); settle(); JSONObject over = phone(1, false); over.remove("started"); killed(); int starts = workoutStarts; sendToday(with(over, "finished", true)); assertNull(workout); assertEquals("Android starts no service for a note unseen", starts, workoutStarts); killed(); launch(); assertFalse(words(), words().contains("In progress")); assertFalse(FakeHealth.recording); }
    @Test public void caloriesAfterTwoKills() throws Exception {
        begin(); FakeHealth.update(120, -1, -1, 100, ExerciseState.ACTIVE); pump(); pass(11_000); FakeHealth.update(120, -1, -1, 100, ExerciseState.ACTIVE); killed(); FakeHealth.recording = false; launch(); FakeHealth.update(120, -1, -1, 20, ExerciseState.ACTIVE); pump(); pass(11_000); FakeHealth.update(120, -1, -1, 20, ExerciseState.ACTIVE);
        killed(); launch(); FakeHealth.update(120, -1, -1, 25, ExerciseState.ACTIVE); pump(); assertEquals(125, WorkoutService.LIVE.kcal, 1);
    }
    // ---------------------------------------------------------------- his "Build A", 31 Dec 2026
    private Object view(String n) throws Exception { java.lang.reflect.Field v = MainActivity.class.getDeclaredField(n); v.setAccessible(true); return v.get(a); }
    private Object face(String f) throws Exception { java.lang.reflect.Field v = MainActivity.class.getDeclaredField("face"); v.setAccessible(true); java.lang.reflect.Field g = FaceView.class.getDeclaredField(f); g.setAccessible(true); return g.get(v.get(a)); }
    /** THE NUMBERS ON THE GLASS ARE THE ONES SAVED, from the screen they were changed on, once, and the rest starts. */
    @Test public void aNumberIsLoggedFromTheScreenItWasChangedOn() throws Exception {
        begin(); tap("Weight 102.5 kg. Tap to change"); step("Increase"); tap("8 reps. Tap to change"); step("Decrease"); assertTrue(words(), words().contains("| 7 |") && words().contains("105\nkg")); tap("Log set");
        assertEquals("REST", scr()); assertEquals(1, got("set").size()); assertEquals(105, last("set").getDouble("kg"), 0); assertEquals(7, last("set").getInt("reps")); assertEquals("sq", last("set").getString("exerciseId"));
    }
    /** THE PHONE SAVED THAT SET WHILE HE WAS CHANGING IT: said, and on to the next one; never a second copy of it. */
    @Test public void aSetSavedOnThePhoneWhileHeChangesItIsNotLoggedAgain() throws Exception {
        begin(); tap("Weight 102.5 kg. Tap to change"); sendToday(phone(1, false)); assertEquals("LOG", scr()); assertTrue(words(), words().contains("Set 2 of 3") && words().contains("already saved on your phone")); assertEquals(0, got("set").size());
    }
    /** THE LIFT AFTER THIS ONE is named while he rests, and Start lift opens its set: no screen in between. */
    @Test public void aNewLiftIsNamedInTheRest() throws Exception {
        begin(); tap("Log set"); assertTrue(words(), words().contains("| Set 2 of 3 |") && !words().contains("Next lift") && words().contains("Skip rest")); skip(); tap("Log set"); skip(); tap("Log set"); felt();
        String next = TodayStore.read(app).exercises.get(1).name; assertTrue(words(), words().contains("Next lift") && words().contains(next) && words().contains("Start lift")); tap("Start lift"); assertEquals("LOG", scr()); assertTrue(words(), words().contains(next) && words().contains("Set 1 of 3") && words().contains("Lift 2 of"));
    }
    /** NO ZONE WHILE LIFTING, on the set or in the rest, however high it reads; a run names it. */
    @Test public void theZoneIsNamedInCardioAndNeverWhileLifting() throws Exception {
        begin(); FakeHealth.active(175); pump(); assertEquals(true, face("heartOn")); assertEquals(false, face("heartNamed")); assertEquals(WatchStyle.HEART, face("heartInk")); tap("Log set"); FakeHealth.active(100); pump(); assertEquals(true, face("heartOn")); assertEquals(false, face("heartNamed")); assertEquals(WatchStyle.HEART, face("heartInk"));
        killed(); for (String f : new String[] { "pt_live", "pt_today" }) app.getSharedPreferences(f, 0).edit().clear().commit(); FakeHealth.reset(); run(); FakeHealth.active(150); pump(); assertEquals(true, face("heartNamed")); assertEquals("the zone's own colour", 0, face("heartInk"));
    }
    /** The colour drawn at a point of the glass, in the design's units. */
    private int glass(int x, int y) { pump(); layout(); android.view.View c = root(); int w = c.getWidth(); android.graphics.Bitmap b = android.graphics.Bitmap.createBitmap(w, w, android.graphics.Bitmap.Config.ARGB_8888); c.draw(new android.graphics.Canvas(b)); return b.getPixel(x * w / 480, y * w / 480); }
    /** IN CARDIO THE GLASS TAKES HIS ZONE'S COLOUR and that zone's bar is lit; no reading, the ordinary violet. */
    @Test public void theGlassTakesHisZone() throws Exception {
        sendToday(today("", new JSONArray())); launch(); tap("Start run");
        for (int[] z : new int[][] { { 100, 1 }, { 138, 3 }, { 178, 5 } }) { FakeHealth.active(z[0]); pass(1_000); assertEquals("zone " + z[1], z[1] == 1 ? WatchStyle.LIGHT : WatchStyle.lightOf(WatchStyle.zoneColor(z[1])), face("light")); }
        pass(40_000); assertEquals("no fresh reading", WatchStyle.LIGHT, face("light"));
    }
    // ---------------------------------------------------------------- the watch matches the phone, 1 Jan 2027
    static JSONObject figure(String sex, String view, String region, String lit, String dim) { return o("sex", sex, "view", view, "region", region, "lit", new JSONArray(java.util.Arrays.asList(lit.split(","))), "dim", new JSONArray(java.util.Arrays.asList(dim.split(",")))); }
    private static boolean mint(int c) { return android.graphics.Color.green(c) > 170 && android.graphics.Color.green(c) > android.graphics.Color.red(c) + 40; }
    /** TODAY'S BODY, AS THE PHONE SENDS IT: the chest lit on a push day, the thighs on a leg day, hers for a woman, nothing for an older phone; and Cardio and Timers still one tap away. */
    @Test public void theFigureIsTheDaysOwn() throws Exception {
        int k = 0;
        for (Object[] d : new Object[][] { { "Push & Press", figure("male", "front", "upper", "chest,deltoids,triceps", "abs,trapezius"), 222, 148, true }, { "Lower Body & Core", figure("male", "front", "lower", "quadriceps", "abs,calves"), 198, 150, true },
                { "Upper Pull & Core", figure("male", "back", "upper", "upper-back,trapezius", "biceps"), 222, 148, true }, { "Push & Press", figure("female", "front", "upper", "chest,deltoids", "abs"), 218, 200, true }, { "Full Body Strength & Conditioning", null, 222, 148, false } }) {
            killed(); app.getSharedPreferences("pt_today", 0).edit().clear().commit(); app.getSharedPreferences("pt_live", 0).edit().clear().commit(); FakeHealth.reset();
            JSONObject t = today((String) d[0], legDay()); if (d[1] != null) with(t, "figure", d[1]); sendToday(t); launch();
            int at = glass((int) d[2], (int) d[3]); shot("body-home-" + k++); assertEquals(d[0] + " lit at its muscle: " + Integer.toHexString(at), d[4], mint(at)); if (k == 4) assertFalse("her body, not his", mint(glass(222, 148)));
            assertTrue(words(), words().contains("Start workout") && words().replace(" | ", " ").contains((String) d[0])); tap("Timers"); assertEquals("TIMERS", scr()); back(); tap("Cardio"); assertEquals("CARDIO_START", scr());
        }
    }
    /** THE BAR IS THE WEIGHT ON THE GLASS, follows it as it is changed, and is not drawn where the plates do not make it. */
    @Test public void theBarIsTheWeightOnTheGlass() throws Exception {
        assertEquals("Each side: 25, 15, 1.25", LoadedBar.words(102.5, 20)); assertEquals("Just the bar", LoadedBar.words(20, 20)); assertEquals("", LoadedBar.words(103, 20)); assertEquals("", LoadedBar.words(15, 20)); assertEquals("not on a bar", "", LoadedBar.words(60, 0));
        begin(); assertTrue(words(), words().contains("The bar at 102.5 kg. Each side: 25, 15, 1.25")); shot("body-log");
        tap("Weight 102.5 kg. Tap to change"); step("Increase"); assertTrue(words(), words().contains("Each side: 25, 15, 2.5") && words().contains("The bar at 105 kg.") && !words().contains("Turn the bezel")); shot("body-edit");
        tap("Log set"); assertEquals(105, last("set").getDouble("kg"), 0); shot("body-rest"); assertEquals("the rest drains on its bar", true, (float) face("trackY") > 0 && (float) face("fraction") > 0.9f); int y = Math.round((float) face("trackY")), on = glass(110, y); assertTrue("lit: " + Integer.toHexString(on), android.graphics.Color.blue(on) > 200); int once = glass(240, 30);
        for (int i = 0; i < 2; i++) { ((FaceView) view("face")).progress(0f, WatchStyle.VIOLET); int gone = glass(110, y); assertTrue("run out: " + Integer.toHexString(gone), android.graphics.Color.blue(gone) < 190); assertEquals("an empty bar never dims the glass", once, glass(240, 30)); }
    }
    /** A LIFT'S NAME IS NEVER CUT: every word of it over one to three rows, each big enough to read, and the heart rate clear under it. */
    @Test public void aLongLiftNameIsWholeAtTheTop() throws Exception {
        for (String n : new String[] { "Dip", "Bench Press", "Barbell Back Squat", "Neutral-Grip Seated Cable Row", "Single-Arm Half-Kneeling Landmine Press", "Dumbbell Single-Leg Romanian Deadlift", "Chest-Supported Dumbbell Rear Delt Fly" }) {
            killed(); app.getSharedPreferences("pt_today", 0).edit().clear().commit(); app.getSharedPreferences("pt_live", 0).edit().clear().commit(); FakeHealth.reset();
            sendToday(today("Push", arr(ex("a", n, 3, "8", "82.5 kg", 82.5, 2.5, 90, 0)))); launch(); tap("Start workout"); FakeHealth.active(128); pump(); layout();
            String w = words(); assertTrue(n + " in " + w, w.replace(" | ", " ").startsWith(n + " ")); shot("review-name-" + n.length());
            assertNotNull("read out whole: " + n, find(n));
        }
    }
    /** HIS ROUND TIMER'S LOOK EVERYWHERE (1 Jan 2027, over the black of 31 Dec): violet ground, wrist down pure black, and the round timer's own setup screen keeps the one he approved on 4 Dec. */
    @Test public void theGroundIsHisVioletWristDownIsBlackAndTheRoundSetupKeepsItsOwn() throws Exception {
        begin(); assertEquals(0, face("fillColor")); int lit = glass(240, 145); assertTrue("violet, not black: " + Integer.toHexString(lit), android.graphics.Color.blue(lit) > 50 && android.graphics.Color.blue(lit) > android.graphics.Color.green(lit) * 1.8);
        com.google.android.wearable.compat.WearableActivityController.enter(); for (int[] at : new int[][] { { 240, 20 }, { 60, 240 }, { 240, 440 }, { 420, 240 } }) assertEquals("wrist down", android.graphics.Color.BLACK, glass(at[0], at[1])); com.google.android.wearable.compat.WearableActivityController.exit();
         back(); tap("Timers"); tap("Round timer"); assertEquals("SETUP", scr()); assertEquals(WatchStyle.BG, face("fillColor"));
    }

    @Test public void theDialIsNeverLetFall() throws Exception {
        begin(); tap("Weight 102.5 kg. Tap to change"); quick("Increase", 100); assertTrue(words(), words().contains("105")); for (int i = 0; i < 7; i++) quick("Increase", 60); assertTrue(words(), words().contains("122.5"));
        quick("Log set", 100); assertEquals("logged from the screen it was changed on", "REST", scr()); quick("Skip rest", 200); assertEquals("a tap that soon after is let fall", "REST", scr()); assertEquals(122.5, got("set").get(0).getDouble("kg"), 0);
    }
    @Test public void whereRefusedUnseenTheRunGoesOn() throws Exception {
        run(); pass(60_000); FakeHealth.update(150, 300, 400, 20, ExerciseState.ACTIVE); pass(11_000); FakeHealth.update(150, 310, 410, 21, ExerciseState.ACTIVE); killed(); refuseLocation = true; LocationShy.asked.clear();
        LocationShy s = org.robolectric.Robolectric.buildService(LocationShy.class).create().get(); s.onStartCommand(null, 0, 1); shadowOf(android.os.Looper.getMainLooper()).idle(); assertTrue("recorded again", WorkoutService.LIVE.running && !WorkoutService.LIVE.recovered && FakeHealth.callbacks.size() == 1);
        assertEquals(2, LocationShy.asked.size()); assertEquals("health alone", 0, LocationShy.asked.get(1) & android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
        refuseLocation = false; WorkoutService.pickUp(app); assertNotEquals("its route again once he looks", 0, LocationShy.asked.get(LocationShy.asked.size() - 1) & android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
    }
    static boolean refuseLocation;
    /** Android 14 and later: a service started with the app off screen may not ask for location. */
    public static class LocationShy extends WorkoutService {
        static final List<Integer> asked = new ArrayList<>();
        @Override void promote(android.app.Notification n, int type) { asked.add(type); if (refuseLocation && (type & android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION) != 0) throw new SecurityException("not from the background"); }
    }

    // ---------------------------------------------------------------- the first round's gaps
    @Test public void pausesAreKeptAfterAKill() throws Exception { run(); pass(60_000); tap("Pause"); pass(300_000); tap("Resume"); pass(60_000); killed(); launch(); assertEquals(120_000, WorkoutService.activeMs(), 5_000); }
    @Test public void theRestBuzzesAfterAKill() throws Exception { begin(); tap("Log set"); pass(20_000); settle(); killed(); launch(); ac.pause().stop(); pass(135_000); android.os.Vibrator v = app.getSystemService(android.os.Vibrator.class); assertNotNull(shadowOf(v).getPattern()); assertEquals(900, shadowOf(v).getPattern()[1]); assertFalse(ShadowPowerManager.getLatestWakeLock().isHeld()); }
    @Test public void theAverageAfterAKill() throws Exception { run(); for (int i = 0; i < 20; i++) { pass(1000); FakeHealth.active(150); } pump(); WorkoutService.keep(app); killed(); launch(); for (int i = 0; i < 20; i++) { pass(1000); FakeHealth.active(130); } assertEquals(140, WorkoutService.LIVE.zones.averageBpm(), 2); }
    @Test public void aSavedLiftIsNotAskedAboutAgain() throws Exception { toSummary(); tap("Save"); FakeHealth.ended(); pump(); saidSaved(); ac.pause().stop().restart().start().resume(); pump(); assertEquals("HOME", scr()); killed(); launch(); assertEquals("HOME", scr()); assertEquals(1, got("lift-end").size()); }
    @Test public void locksAreLetGo() throws Exception { begin(); tap("Log set"); assertTrue(ShadowPowerManager.getLatestWakeLock().isHeld()); sendToday(with(phone(1, false), "finished", true)); FakeHealth.ended(); pump(); assertFalse(ShadowPowerManager.getLatestWakeLock().isHeld()); assertNull(workout); }
    @Test public void aHoldsLockIsLetGoOnSignOut() throws Exception { sendToday(today("Core", arr(with(ex("pl", "Side Plank", 2, "40-55s", "BW", null, 2.5, 45, 0), "perSide", true)))); launch(); tap("Start workout"); tap("Start 40s each side"); assertTrue(ShadowPowerManager.getLatestWakeLock().isHeld()); note("/pt/account", "{\"signedOut\":true,\"at\":" + now() + "}"); FakeHealth.ended(); pump(); assertFalse(ShadowPowerManager.getLatestWakeLock().isHeld()); assertNull(workout); }
    @Test public void setsLoggedWithThePhoneAwaySurviveAKill() throws Exception { begin(); phoneInReach = false; tap("Log set"); settle(); skip(); tap("Log set"); killed(); phoneInReach = true; launch(); assertEquals(2, got("set").size()); assertEquals(2, TodayStore.done(app, TodayStore.read(app).exercises.get(0))); }

    @Test public void thePhoneBackAsItLooksForIt() throws Exception { begin(); phoneInReach = false; afterLook = () -> { phoneInReach = true; PhoneLink.flush(app); }; tap("Log set"); settle(); assertEquals("not left for his next tap", 1, got("set").size()); }
    @Test public void thePhoneStillAwayIsNotLookedForForEver() throws Exception { begin(); phoneInReach = false; afterLook = () -> PhoneLink.flush(app); tap("Log set"); settle(); int once = looked; settle(); settle(); assertEquals(once, looked); assertEquals(0, got("set").size()); }

    // ---------------------------------------------------------------- a phone that behaves, a hand that does anything
    static final class PSet { int reps; double kg; String by; }
    static final class PEx { String id, name; double kg; int reps, sets, rest; TreeMap<Integer, PSet> done = new TreeMap<>(); }
    private List<PEx> plan; private int applied, swaps, deleted; private String lastEx; private Set<String> seen; private List<String> acked; private boolean newPhone;
    private JSONObject phoneSays() {
        JSONArray l = new JSONArray(); JSONObject now = null; PEx on = null;
        for (PEx p : plan) if (p.id.equals(lastEx) && p.done.size() < p.sets) on = p;
        if (on == null) for (PEx p : plan) if (p.done.size() < p.sets) { on = p; break; }
        for (PEx p : plan) l.put(ex(p.id, p.name, p.sets, p.reps + "-" + (p.reps + 2), LiftFlow.kgText(p.kg) + " kg", p.kg, 2.5, p.rest, p.done.size()));
        JSONObject o = today("Fuzz Day", l);
        if (on != null) { PSet s = next(on); with(o, "now", o("id", on.id, "reps", s.reps, "kg", s.kg)); }
        if (newPhone) with(o, "acks", 1);
        return with(o, "acked", new JSONArray(acked), "started", WorkoutService.LIVE.startedAt);
    }
    private PSet next(PEx p) { PSet s = new PSet(); s.reps = p.reps; s.kg = p.kg; if (!p.done.isEmpty()) { PSet q = p.done.lastEntry().getValue(); s.reps = q.reps; s.kg = q.kg; } return s; }
    /** As WatchLink does it: a set to its own row, else the first open one; an Undo to the set it names, else by its rank. */
    private String phoneApplies() throws Exception {
        settle(); List<JSONObject> all = new ArrayList<>(); synchronized (received) { for (int i = applied; i < received.size(); i++) all.add(new JSONObject(received.get(i))); applied = received.size(); }
        for (JSONObject j : all) {
            String t = j.optString("type"); if (!t.equals("set") && !t.equals("set-undo")) continue; if (!seen.add(j.getString("id"))) continue;
            PEx p = null; for (PEx q : plan) if (q.id.equals(j.getString("exerciseId"))) p = q; if (p == null) return "a set for a lift that is gone: " + j;
            int n = j.getInt("setNumber"); acked.add(j.getString("id"));
            if (t.equals("set-undo")) {
                Integer at = null; for (Map.Entry<Integer, PSet> e : p.done.entrySet()) if (j.optString("undoes").equals(e.getValue().by)) at = e.getKey();
                if (at == null || !newPhone) at = p.done.containsKey(n) && !newPhone ? (Integer) n : p.done.size() >= n ? (Integer) new ArrayList<>(p.done.keySet()).get(n - 1) : null;
                if (at == null) return "undo of a set the phone has not got: " + j; p.done.remove(at); continue;
            }
            if (p.done.containsKey(n)) { if (!newPhone) return "the phone already has " + p.id + " set " + n + ": " + j; n = 1; while (p.done.containsKey(n)) n++; if (n > p.sets) return "no room for " + j; }
            PSet s = next(p); s.by = j.getString("id"); JSONObject saw = newPhone ? j.getJSONObject("saw") : j; if (saw.has("reps")) s.reps = saw.getInt("reps"); if (saw.has("kg")) s.kg = saw.getDouble("kg"); p.done.put(n, s); lastEx = p.id;
        }
        return null;
    }
    private String fuzz(long seed, boolean echoes, boolean phoneOps, int steps) throws Exception {
        Random r = new Random(seed); StringBuilder log = new StringBuilder("seed " + seed + ": ");
        plan = new ArrayList<>(); String[] nm = { "Squat", "Row", "Lunge", "Curl" }; for (int i = 0; i < 4; i++) { PEx p = new PEx(); p.id = "e" + i; p.name = nm[i]; p.kg = 40 + 10 * i; p.reps = 6 + i; p.sets = 3; p.rest = i == 3 ? 0 : 60 + 30 * i; plan.add(p); }
        applied = 0; lastEx = null; seen = new HashSet<>(); acked = new ArrayList<>(); swaps = 0; received.clear(); phoneInReach = true;
        Map<String, List<String>> want = new HashMap<>(); // what he saw himself log, by lift
        if (ac != null) { killed(); for (String f : new String[] { "pt_live", "pt_today", "pt_outbox", "pt_sets_sent" }) app.getSharedPreferences(f, 0).edit().clear().commit(); FakeHealth.reset(); }
        sendToday(phoneSays()); launch(); if (!scr().equals("LOG")) tap("Start workout");
        for (int k = 0; k < steps; k++) {
            String s = scr(), w = words(); int d = r.nextInt(100);
            if (d < 6) { log.append("KILL "); settle(); killed(); launch(); continue; }
            if (d < 9) { phoneInReach = !phoneInReach; log.append(phoneInReach ? "BACK-IN-REACH " : "AWAY "); if (phoneInReach) PhoneLink.flush(app); continue; }
            if (d < 24 && phoneInReach) { String bad = phoneApplies(); if (bad != null) return log + bad; if (echoes) { sendToday(phoneSays()); log.append("ECHO "); } continue; }
            if (d < 27 && phoneOps && phoneInReach) {
                String bad = phoneApplies(); if (bad != null) return log + bad; PEx p = plan.get(r.nextInt(4));
                if (p.done.isEmpty()) { p.id = "s" + ++swaps; p.name = "Swap" + swaps; p.kg += 5; log.append("PHONE-SWAP "); }
                else if (newPhone) { int at = new ArrayList<>(p.done.keySet()).get(r.nextInt(p.done.size())); PSet gone = p.done.remove(at); want.get(p.name).remove(LiftFlow.kgText(gone.kg) + "x" + gone.reps); deleted++; log.append("PHONE-DELETE(" + p.name + at + ") "); }
                sendToday(phoneSays()); continue;
            }
            if (d < 30) { log.append("LEAVE "); ac.pause().stop(); pass(1 + r.nextInt(100_000)); ac.restart().start().resume(); pump(); continue; }
            if (d < 33) { ac.recreate(); a = ac.get(); pump(); log.append("REBUILT "); continue; }
            if (d < 36) { back(); log.append("Back "); if (a.isFinishing()) { killed(); launch(); } continue; }
            switch (s) {
                case "HOME": if (w.contains("Finish workout")) tap("Finish workout"); else if (w.contains("Continue")) tap("Continue"); else if (w.contains("Start workout")) tap("Start workout"); else return log + "END " + check(want); log.append("Home> "); break;
                case "LOG": {
                    java.util.regex.Matcher q = java.util.regex.Pattern.compile("(\\w+) \\| ([0-9.]+) \\| × \\| (\\d+) \\| kg × reps \\|.*?Set (\\d) of 3").matcher(w); if (!q.find()) return log + "cannot read " + w;
                    if (d > 85) { tap(r.nextBoolean() ? "Weight " + q.group(2) + " kg. Tap to change" : q.group(3) + " reps. Tap to change"); log.append("Edit "); break; }
                    if (d > 80) { row(q.group(1)); log.append("List "); break; }
                    tap("Log set"); want.computeIfAbsent(q.group(1), z -> new ArrayList<>()).add(q.group(2) + "x" + q.group(3)); log.append("LOG(" + q.group(1) + q.group(4) + " " + q.group(2) + "x" + q.group(3) + ") "); break; }
                case "REST": if (d > 70) { openList(); log.append("List "); } else if (d > 60) { pass(200_000); log.append("Wait "); } else if (w.contains("Finish workout")) { tap("Finish workout"); log.append("Fin "); } else { skip(); log.append("Skip "); } break;
                case "EDIT": if (r.nextInt(3) == 0) {
                        java.util.regex.Matcher e = java.util.regex.Pattern.compile("(\\w+) \\| ([0-9.]+)\\nkg \\| (\\d+)\\nreps \\| ([0-9.]+) \\|").matcher(w); if (!e.find()) return log + "cannot read " + w;
                        String kg = e.group(2), reps = e.group(3); if (!e.group(4).equals(kg) && !e.group(4).equals(reps)) return log + "the big number is neither: " + w;
                        tap("Log set"); want.computeIfAbsent(e.group(1), z -> new ArrayList<>()).add(kg + "x" + reps); log.append("EDIT-LOG(" + e.group(1) + " " + kg + "x" + reps + ") "); break; }
                    if (r.nextInt(3) > 0) { step("Increase"); log.append("+ "); } else { back(); log.append("Back "); } break;
                case "LIST": { int c = r.nextInt(4);
                    if (c == 0 && w.contains("Undo set")) { TodayStore.Exercise u = null; for (TodayStore.Exercise e : TodayStore.read(app).exercises) if (e.id.equals(WorkoutService.LIVE.restAfterId)) u = e; List<String> l = want.get(u.name);
                        TodayStore.Logged own = TodayStore.setBefore(app, u, TodayStore.done(app, u) + 1); String gone = own != null ? LiftFlow.kgText(own.kg) + "x" + own.reps : l.get(l.size() - 1); l.remove(l.lastIndexOf(gone)); row("Undo set"); log.append("UNDO(" + u.name + ") "); }
                    else if (c == 1 && w.contains("Next exercise")) { row("Next exercise"); log.append("NextEx "); }
                    else if (c == 2) { List<TodayStore.Exercise> e = TodayStore.read(app).exercises; TodayStore.Exercise x = e.get(r.nextInt(e.size())); if (TodayStore.done(app, x) < x.sets) { row(x.name); log.append("Pick(" + x.name + ") "); } }
                    else { row("Back"); log.append("ListBack "); } break; }
                case "SUMMARY": log.append("SUMMARY "); if (r.nextBoolean()) { back(); break; } return log + last(want);
                default: return log + "?? " + s + " " + w;
            }
        }
        return log + last(want);
    }
    private String last(Map<String, List<String>> want) throws Exception { phoneInReach = true; PhoneLink.flush(app); String bad = phoneApplies(); if (bad != null) return bad; sendToday(phoneSays()); return check(want); }
    private String check(Map<String, List<String>> want) {
        StringBuilder b = new StringBuilder();
        for (PEx p : plan) {
            List<String> has = new ArrayList<>(); for (PSet s : p.done.values()) has.add(LiftFlow.kgText(s.kg) + "x" + s.reps); List<String> w = new ArrayList<>(want.getOrDefault(p.name, new ArrayList<>())); Collections.sort(has); Collections.sort(w);
            // An older phone keeps numbers of its own for a set he left as it stood: there, only the sets themselves are held.
            if (newPhone ? !has.equals(w) : has.size() != w.size()) b.append("MISMATCH " + p.name + " he logged " + w + ", the phone has " + has + "; ");
            for (TodayStore.Exercise e : TodayStore.read(app).exercises) if (e.id.equals(p.id) && TodayStore.done(app, e) != p.done.size()) b.append("the watch counts " + TodayStore.done(app, e) + " of " + p.name + ", the phone " + p.done.size() + "; ");
        }
        return b.length() == 0 ? "OK" : b.toString();
    }
    private void sessions(boolean echoes, boolean ops, int from) throws Exception {
        List<String> bad = new ArrayList<>(); int sets = 0; deleted = 0;
        for (int i = from; i < from + 40; i++) { String o; try { o = fuzz(i, echoes, ops, 60); } catch (Throwable t) { o = "seed " + i + " THREW " + t + " at " + Arrays.asList(t.getStackTrace()).subList(0, Math.min(6, t.getStackTrace().length)); } sets += o.split("LOG\\(").length - 1; if (!o.endsWith("OK")) bad.add(o); }
        assertTrue("the sessions really lift: " + sets + " sets", sets > 200); if (ops && newPhone) assertTrue("and the phone really deletes: " + deleted, deleted > 10); assertTrue(bad.size() + " of 40 wrong: " + String.join("\n", bad), bad.isEmpty());
    }
    @Test public void anySessionWithThePhoneSilent() throws Exception { newPhone = true; sessions(false, false, 1); }
    @Test public void anySessionWithThePhoneAnswering() throws Exception { newPhone = true; sessions(true, false, 1000); }
    @Test public void anySessionWithThePhoneChangingIt() throws Exception { newPhone = true; sessions(true, true, 2000); }
    @Test public void anySessionWithAnOlderPhone() throws Exception { newPhone = false; sessions(true, false, 3000); }
}
