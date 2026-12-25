package uk.co.personaltrainerapp.wear;

import androidx.health.services.client.data.ExerciseState;
import com.google.android.wearable.compat.WearableActivityController;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import java.util.TimeZone;
import static org.robolectric.Shadows.shadowOf;

/** Every screen the watch can show, reached the way he reaches it, drawn and measured. 44 mm; the subclasses redraw it. */
public class QaScreensTest extends QaBase {
    private void started(JSONObject t) throws Exception { sendToday(t); launch(); tap("Start workout"); }
    private void hr(int bpm) { FakeHealth.active(bpm); pump(); }

    @Test public void home() throws Exception {
        launch(); shot("01-home-nothing-sent");
        sendToday(today("Lower Body & Core", legDay())); shot("01b-home-session-arrives-while-open"); back(); shot("02-home-session");
        JSONArray l = legDay(); l.getJSONObject(0).put("done", 3); sendToday(today("Lower Body & Core", l)); shot("03-home-part-done");
        for (int i = 0; i < l.length(); i++) l.getJSONObject(i).put("done", l.getJSONObject(i).getInt("sets"));
        sendToday(today("Lower Body & Core", l)); shot("04-home-done");
        sendToday(today("Upper Body Hypertrophy & Shoulders", legDay())); shot("05-home-long-title");
        sendToday(today("Push", new JSONArray().put(legDay().get(0)))); shot("06-home-one-exercise");
    }
    @Test public void homeOther() throws Exception {
        JSONObject ahead = with(today("Rest", new JSONArray()), "days", arr(with(today("Pull", legDay()), "date", "2099-01-01")));
        sendToday(ahead); launch(); shot("07-home-rest-day");
        sendToday(with(today("Lower Body & Core", legDay()), "date", "2020-01-01")); shot("08-home-old-day");
        long t = now();
        // an old start on the phone: offered, never started by itself
        sendToday(with(today("Lower Body & Core", legDay()), "started", t - 20 * 60_000)); back(); shot("09-home-running-on-phone");
    }
    @Test public void circuit() throws Exception {
        JSONObject c = o("key", "circuit:p1", "name", "20-minute circuit", "line", "4 moves × 3 · 40s on, 20s off", "warmUp", "Warm up first, 5 min");
        sendToday(with(today("Lower Body & Core", legDay()), "circuit", c)); launch(); shot("10-home-session-and-circuit");
        tap("20-minute circuit ›"); shot("11-circuit-start");
        tap("Start circuit"); toastShot("12-circuit-sent");
        pass(6_000); toastShot("13-circuit-not-answered");
        sendToday(with(today("20-minute circuit", new JSONArray()), "circuit", c)); shot("14-circuit-only-day");
    }
    @Test public void ownWorkout() throws Exception {
        JSONArray l = new JSONArray(); JSONObject d = ex("p", "Push-Up", 1, "12", "BW", null, 2.5, 60, 1); l.put(d);
        l.put(with(ex("own:h:0", "Bulgarian Split Squat", 3, "10", "BW", null, 2.5, 45, 0), "part", "Hotel room workout"));
        l.put(with(ex("own:h:1", "Pike Push-Up", 3, "8", "BW", null, 2.5, 45, 0), "part", "Hotel room workout"));
        sendToday(today("Hotel room workout", l)); launch(); shot("15-own-home"); tap("Continue"); shot("16-own-next"); tap("Start"); hr(110); shot("17-own-log");
    }
    @Test public void lift() throws Exception {
        JSONArray l = legDay(); started(today("Lower Body & Core", l)); shot("20-next");
        tap("Start"); hr(128); shot("21-log-102_5"); tap("Log set"); shot("22-rest-sending"); 
        settle(); JSONArray k = legDay(); k.getJSONObject(0).put("done", 1); sendToday(today("Lower Body & Core", k)); shot("23-rest-phone-in-step"); hr(104); pass(15_000); hr(98); shot("24-rest-recovery");
        pass(65_000); shot("25-rest-waiting-line");
        tap("+15s"); tap("−15s");
        tap("Skip rest"); hr(101); shot("26-log-set2-previous");
        tap("102.5 kg"); shot("27-edit-kg"); bezel(1); bezel(1); shot("28-edit-kg-bezel"); tap("Increase"); tap("Done"); shot("29-log-changed");
        tap("× 8 reps"); shot("30-edit-reps"); tap("Decrease"); tap("Done"); tap("Log set"); tap("Skip rest"); tap("Log set");
        hr(140); shot("31-rest-effort-asked"); settle(); JSONArray k3 = legDay(); k3.getJSONObject(0).put("done", 3); sendToday(today("Lower Body & Core", k3)); shot("31b-rest-effort-phone-in-step"); tap("About right"); shot("32-rest-effort-answered");
        tap("Skip rest"); shot("33-next-long-name"); tap("Start"); hr(96); shot("34-log-long-name");
        tap("Neutral-Grip Seated Cable Row"); shot("35-list-top"); shot("36-list-mid", 330); shot("37-list-end", 5000);
    }
    private void on(int i) throws Exception { JSONArray l = legDay(); for (int k = 0; k < i; k++) l.getJSONObject(k).put("done", l.getJSONObject(k).getInt("sets")); JSONObject t = today("Lower Body & Core", l); sendToday(t); launch(); tap("Continue"); }
    @Test public void perHand() throws Exception { on(2); shot("40-next-per-hand"); tap("Start"); hr(120); shot("41-log-per-hand"); tap("Log set"); shot("42-rest-per-hand"); tap("Skip rest"); }
    @Test public void assisted() throws Exception { on(3); shot("43-next-assisted"); tap("Start"); hr(120); shot("44-log-assisted"); tap("40 kg"); shot("45-edit-assisted"); tap("Done"); tap("Log set"); shot("46-rest-assisted"); }
    @Test public void band() throws Exception { on(4); shot("47-next-band"); tap("Start"); hr(120); shot("48-log-band"); tap("Log set"); shot("49-rest-band"); }
    @Test public void holdEachSide() throws Exception {
        on(5); shot("50-next-hold"); tap("Start"); hr(120); shot("51-log-hold"); tap("Start 40s each side"); shot("52-hold-ready"); pass(7_000); shot("53-hold-on");
        pass(39_000); shot("54-hold-switch"); tap("Stop"); shot("55-hold-one-side"); tap("Log 40 s (one side)"); shot("56-hold-rest");
    }
    @Test public void bodyweightAndBelt() throws Exception {
        sendToday(today("Pull", arr(ex("a", "Pull-Ups", 3, "6-8", "BW + 7.5 kg", null, 2.5, 120, 0), ex("b", "Single-Arm Half-Kneeling Landmine Press", 3, "8-10", "22.5 kg (single side)", 22.5, 1.25, 90, 0),
                with(ex("c", "Dumbbell Woodchop", 3, "12", "Choose by feel", null, 1, 60, 0), "weighable", true), ex("d", "Push-Up", 1, "1", "", null, 2.5, 0, 0), ex("e", "Front Plank", 3, "30s", "BW", null, 2.5, 30, 0), ex("f", "Barbell Hip Thrust", 3, "3-5", "247.5 kg", 247.5, 2.5, 180, 0))));
        launch(); tap("Start workout"); shot("60-next-belt"); tap("Start"); hr(120); shot("61-log-belt"); tap("Log set"); shot("62-rest-belt"); tap("Skip rest");
        pick("Single-Arm Half-Kneeling Landmine Press"); shot("63-next-longest-name"); tap("Start"); hr(121); shot("64-log-longest-name"); tap("Log set"); shot("65-rest-longest-name"); tap("Skip rest");
        pick("Dumbbell Woodchop"); shot("66-next-by-feel"); tap("Start"); hr(121); shot("67-log-by-feel"); tap("— kg"); shot("68-edit-by-feel"); tap("Done"); tap("Log set"); shot("69-rest-by-feel"); tap("Skip rest");
        pick("Push-Up"); shot("70-next-bodyweight"); tap("Start"); hr(121); shot("71-log-one-rep"); tap("Log set"); shot("72-after-no-rest");
        pick("Front Plank"); tap("Start"); hr(121); shot("73-log-hold"); tap("30 s hold"); shot("74-edit-seconds"); tap("Done");
        pick("Barbell Hip Thrust"); tap("Start"); hr(171); shot("75-log-247_5"); tap("Log set"); shot("76-rest-247_5");
    }
    /** To the list, and an exercise from it. */
    private void pick(String name) throws Exception {
        TodayStore.Session s = TodayStore.read(a); String at = scr().equals("REST") ? "REST" : LiftFlow.next(s.exercises, st()).name;
        if (scr().equals("NEXT")) { android.view.View v = find(LiftFlow.titleLines(LiftFlow.next(s.exercises, st()).name)[1]); int[] p = new int[2]; moment(); layout(); v.getLocationInWindow(p); press(p[0] + v.getWidth() / 2f, p[1] + v.getHeight() / 2f, 40); }
        else tap(at);
        moment(); android.view.View t = tile(root(), name); layout(); scroll(root()).scrollTo(0, Math.max(0, t.getTop() - 150)); int[] p = new int[2]; t.getLocationInWindow(p); press(p[0] + t.getWidth() / 2f, p[1] + t.getHeight() / 2f, 40);
    }
    private static android.view.View tile(android.view.View v, String n) { if (v instanceof android.view.ViewGroup) { android.view.ViewGroup g = (android.view.ViewGroup) v; if (g.isClickable() && wordsOf(g).startsWith(n)) return g; for (int i = 0; i < g.getChildCount(); i++) { android.view.View r = tile(g.getChildAt(i), n); if (r != null) return r; } } return null; }
    private LiftFlow.State st() throws Exception { java.lang.reflect.Field f = MainActivity.class.getDeclaredField("state"); f.setAccessible(true); return (LiftFlow.State) f.get(a); }

    @Test public void warmups() throws Exception {
        JSONArray l = legDay();
        l.getJSONObject(0).put("warmups", arr(o("n", 1, "reps", 8, "kg", 40), o("n", 2, "reps", 5, "kg", 60), o("n", 3, "reps", 3, "kg", 82.5))).put("warmupRest", 90);
        started(today("Lower Body & Core", l)); tap("Start"); hr(100); shot("80-warmup-1"); tap("Log warm-up"); shot("81-warmup-2-of-3"); tap("Log all 2"); shot("82-warmup-rest");
        tap("Skip rest"); shot("83-after-warmups");
    }
    @Test public void warmupByFeel() throws Exception {
        JSONArray l = legDay(); l.getJSONObject(1).put("warmups", arr(o("n", 1, "reps", 10))).put("warmupRest", 60); l.getJSONObject(0).put("done", 3);
        sendToday(today("Lower Body & Core", l)); launch(); tap("Continue"); tap("Start"); hr(100); shot("84-warmup-by-feel"); tap("Log warm-up · rest 1:00"); toastShot("85-warmup-type-weight-on-phone");
    }
    @Test public void theEnd() throws Exception {
        JSONArray l = legDay(); for (int i = 0; i < 5; i++) l.getJSONObject(i).put("done", l.getJSONObject(i).getInt("sets"));
        JSONArray two = arr(l.get(0), with(ex("curl", "EZ-Bar Curl", 2, "10-12", "25 kg", 25.0, 2.5, 60, 1), "askEffort", true));
        sendToday(today("Lower Body & Core", two)); launch(); tap("Continue"); hr(120); shot("86-last-set"); tap("Log set"); shot("87-rest-last-set");
        pass(5_000); tap("Finish workout"); shot("88-summary"); phoneInReach = false; tap("Save"); shot("89-saved-at-once"); pass(4_000); settle(); pass(1_000); shot("90-saved-after-3s-no-phone");
        phoneInReach = true; tap("Done"); shot("91-home-after-save"); tap("Summary"); shot("92-summary-again");
    }
    @Test public void longSession() throws Exception {
        JSONArray l = legDay(); sendToday(with(today("Lower Body & Core", l), "started", now() - 4 * 60_000)); launch(); shot("93-follows-phone");
        WorkoutService.LIVE.startedAt = now() - 74 * 60_000; tap("Start"); tap("Barbell Back Squat"); shot("93b-list-end", 5000);
        android.widget.ScrollView v = scroll(root()); layout(); v.scrollTo(0, 5000); tap("End workout"); shot("94-summary-over-an-hour-nothing-logged"); org.junit.Assert.assertFalse("1:14:00 is not minutes: " + words(), words().contains(" min"));
    }

    private void cardio(String word) { for (int i = 0; i < 6 && !words().contains("Start " + word); i++) bezel(1); }
    @Test public void cardioFree() throws Exception {
        launch(); shot("100-cardio-run"); bezel(1); shot("101-cardio-walk"); bezel(1); shot("102-cardio-cycle"); bezel(1); shot("103-cardio-row");
        cardio("run"); tap("Start run"); shot("104-run-no-heart"); FakeHealth.update(152, 412, 398, 21, ExerciseState.ACTIVE); pass(3_000); shot("105-run-live");
        pass(20_000); shot("106-run-heart-stale"); pass(75 * 60_000); FakeHealth.update(171, 12934, 11840, 702, ExerciseState.ACTIVE); pump(); shot("107-run-over-an-hour");
        tap("Pause"); shot("108-paused"); holdOn("Hold to end", 600); shot("109-paused-let-go"); holdOn("Hold to end", 1700); shot("110-run-done-zone"); 
        settle(); phoneInReach = false; tap("Save"); pass(4_000); shot("111-saved-on-watch");
    }
    @Test public void cardioNoHeart() throws Exception {
        launch(); cardio("ride"); tap("Start ride"); pass(3_000); FakeHealth.update(-1, -1, -1, 12, ExerciseState.ACTIVE); pass(60_000); shot("112-ride-kcal"); tap("Pause"); holdOn("Hold to end", 1700); shot("113-ride-done-no-zone");
        tap("Save"); shot("114-effort"); tap("Steady"); settle(); pass(4_000); shot("115-saved");
        tap("Done"); cardio("walk"); tap("Start walk"); pass(2_000); tap("Pause"); holdOn("Hold to end", 1700); shot("116-short-walk-done"); tap("Discard"); shot("117-after-discard");
    }
    @Test public void notSignedIn() throws Exception {
        note("/pt/account", "{\"signedOut\":true,\"at\":" + now() + "}"); launch(); cardio("walk"); tap("Start walk"); pass(2_000); tap("Pause"); holdOn("Hold to end", 1700); tap("Save"); tap("Easy"); shot("118-not-saved");
    }
    private JSONObject plannedDay(JSONObject c) { return with(today("", new JSONArray()), "cardio", c); }
    @Test public void intervals() throws Exception {
        sendToday(plannedDay(o("activity", "Assault Bike Rounds", "name", "Assault Bike Rounds", "effort", "Hard", "line", "4 × 3 min hard · 1 min rest", "minutes", 15, "rounds", 4, "workSeconds", 180, "restSeconds", 60)));
        launch(); shot("120-planned-start"); tap("Start intervals"); shot("121-interval-work"); FakeHealth.update(161, -1, -1, 33, ExerciseState.ACTIVE); pass(3_000); shot("122-interval-work-heart");
        pass(180_000); shot("123-interval-rest"); tap("Pause"); shot("124-interval-paused"); tap("Resume"); pass(9 * 60_000 + 30_000); shot("125-interval-last-round"); pass(4 * 60_000); shot("126-intervals-over");
        tap("Pause"); shot("127-over-paused"); holdOn("Hold to end", 1700); shot("128-interval-done");
    }
    @Test public void steadyPlanned() throws Exception {
        sendToday(plannedDay(o("activity", "Easy conversational jog around the park", "name", "Easy conversational jog around the park", "effort", "Easy", "line", "40 min at a pace you can talk at", "minutes", 40, "rounds", 0, "onFoot", true)));
        launch(); shot("130-steady-start"); tap("Start session"); pass(2_000); FakeHealth.update(121, 1840, 1510, 88, ExerciseState.ACTIVE); pump(); shot("131-steady-run"); tap("Pause"); holdOn("Hold to end", 1700); shot("132-steady-done");
    }

    private JSONObject presets() { return o("rounds", arr(o("key", "custom", "label", "My round", "line", "6 × 2:00 · 45s rest"), o("key", "tabata", "label", "Tabata", "line", "8 × 20s · 10s rest"), o("key", "boxing", "label", "Boxing rounds", "line", "3 × 3:00 · 1:00 rest")), "countdownMinutes", arr(1, 3, 5, 10, 20), "setup", o("rounds", 6, "workSeconds", 120, "restSeconds", 45), "countdownSeconds", 10, "sound", true); }
    private JSONObject timerNote(Object... kv) { return with(with(o("v", 1, "account", TAG, "kind", "round", "running", true, "at", now(), "changedAt", now(), "elapsedMs", 0, "name", "Tabata",
            "round", o("rounds", 8, "workSeconds", 20, "restSeconds", 10, "leadInSeconds", 10, "carriedRounds", 0, "emom", false), "presets", presets()), "startedAt", now()), kv); }
    @Test public void phoneRound() throws Exception {
        launch(); note("/pt/timer", timerNote().toString()); shot("140-timer-ready"); pass(12_000); shot("141-timer-work"); pass(20_000); shot("142-timer-rest");
        moment(); layout(); android.view.View u = find("Hold to unlock"); int[] p = new int[2]; u.getLocationInWindow(p); press(p[0] + u.getWidth() / 2f, p[1] + u.getHeight() / 2f, 900); shot("143-timer-unlocked"); pass(6_000); 
        note("/pt/timer", timerNote("running", false, "startedAt", JSONObject.NULL, "elapsedMs", 75_000).toString()); shot("144-timer-paused-can-log");
        note("/pt/timer", timerNote("running", false, "startedAt", JSONObject.NULL, "elapsedMs", 14_000).toString()); shot("145-timer-paused-first-round");
        note("/pt/timer", timerNote("running", false, "startedAt", JSONObject.NULL, "elapsedMs", 240_000, "done", true, "endedAt", now()).toString()); shot("146-timer-done"); tap("Log session"); toastShot("147-timer-log-tapped");
    }
    @Test public void phoneOther() throws Exception {
        launch(); JSONObject emom = o("rounds", 20, "workSeconds", 60, "restSeconds", 0, "leadInSeconds", 0, "carriedRounds", 0, "emom", true);
        note("/pt/timer", timerNote("round", emom, "name", "EMOM", "startedAt", now() - 65_000).toString()); shot("150-emom");
        note("/pt/timer", timerNote("kind", "countdown", "countdownMs", 20 * 60_000, "name", "Easy jog", "startedAt", now() - 5_000).toString()); shot("151-countdown");
        note("/pt/timer", timerNote("kind", "countdown", "running", false, "startedAt", JSONObject.NULL, "done", true, "elapsedMs", 300_000, "countdownMs", 300_000, "endedAt", now(), "name", "Timer").toString()); shot("152-countdown-done");
        note("/pt/timer", timerNote("kind", "stopwatch", "startedAt", now() - 3_725_000L, "name", "Stopwatch").toString()); shot("153-stopwatch-over-an-hour");
        note("/pt/timer", timerNote("kind", "lap", "startedAt", now() - 65_000, "name", "Lap timer").toString()); shot("154-lap-locked");
        moment(); layout(); android.view.View u = find("Hold to unlock"); int[] p = new int[2]; u.getLocationInWindow(p); press(p[0] + u.getWidth() / 2f, p[1] + u.getHeight() / 2f, 900); shot("155-lap-unlocked");
        note("/pt/timer", timerNote("kind", "off", "said", o("text", "Tabata is already running on your phone.", "at", now())).toString()); toastShot("156-timer-off-said");
    }
    @Test public void timersList() throws Exception {
        note("/pt/timer", timerNote("kind", "off").toString()); launch(); tap("Timers ›"); shot("160-timers-top"); shot("161-timers-mid", 420); shot("162-timers-end", 9000); scroll(root()).scrollTo(0, 0);
        tapTile("Round timer"); shot("163-setup"); 
        android.view.View v = ((android.view.ViewGroup) root()).getChildAt(0); float k = root().getWidth() / 480f; moment();
        press(131 * k, 126 * k, 40); shot("164-setup-rounds"); for (int i = 0; i < 60; i++) bezel(1); shot("165-setup-50-rounds"); press(240 * k, 126 * k, 40); for (int i = 0; i < 14; i++) press(377 * k, 210 * k, 20); shot("166-setup-work-max");
        press(349 * k, 126 * k, 40); for (int i = 0; i < 14; i++) press(103 * k, 210 * k, 20); shot("167-setup-no-rest-emom"); press(240 * k, 430 * k, 40); toastShot("168-setup-start-tapped"); pass(6_000); toastShot("169-setup-not-answered");
    }
    private void tapTile(String n) { moment(); android.view.View t = tile(root(), n); layout(); int[] p = new int[2]; t.getLocationInWindow(p); press(p[0] + t.getWidth() / 2f, p[1] + t.getHeight() / 2f, 40); }
    @Test public void swapWhileEditing() throws Exception {
        started(today("Lower Body & Core", legDay())); tap("Start"); tap("102.5 kg"); JSONArray l = legDay(); l.put(0, ex("sq2", "Hack Squat", 3, "8", "80 kg", 80.0, 5, 120, 0)); sendToday(today("Lower Body & Core", l)); toastShot("170-swapped-while-editing");
    }

    @Test public void permissions() throws Exception {
        shadowOf(app).denyPermissions("android.permission.health.READ_HEART_RATE", "android.permission.ACTIVITY_RECOGNITION", "android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION", "android.permission.POST_NOTIFICATIONS");
        sendToday(today("Lower Body & Core", legDay())); launch();
        org.robolectric.shadows.ShadowActivity.PermissionsRequest r = shadowOf(a).getLastRequestedPermission();
        try (java.io.FileWriter f = new java.io.FileWriter(new java.io.File(OUT, "audit.txt"), true)) { f.write("PERMISSIONS ASKED " + java.util.Arrays.toString(r.requestedPermissions) + "\n"); }
        tap("Start workout"); toastShot("180-permission-refused");
    }

    @Test public void ambient() throws Exception {
        started(today("Lower Body & Core", legDay())); tap("Start"); hr(120); WearableActivityController.enter(); shot("190-ambient-lift"); WearableActivityController.exit();
        tap("Log set"); WearableActivityController.enter(); shot("191-ambient-rest"); pass(60_000); WearableActivityController.update(); shot("192-ambient-rest-later"); WearableActivityController.exit(); shot("193-back-from-ambient");
    }
    @Test public void ambientCardio() throws Exception {
        launch(); cardio("run"); tap("Start run"); pass(125_000); WearableActivityController.enter(); shot("194-ambient-run"); WearableActivityController.exit();
        note("/pt/timer", timerNote().toString()); 
    }
    @Test public void ambientTimer() throws Exception {
        launch(); note("/pt/timer", timerNote("startedAt", now() - 14_000).toString()); WearableActivityController.enter(); shot("195-ambient-timer"); WearableActivityController.exit(); shot("196-timer-after-ambient");
    }
}
