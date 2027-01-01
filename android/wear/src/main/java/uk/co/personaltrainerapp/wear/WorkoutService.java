package uk.co.personaltrainerapp.wear;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import androidx.wear.ongoing.OngoingActivity;
import androidx.wear.ongoing.Status;
import androidx.health.services.client.ExerciseClient;
import androidx.health.services.client.ExerciseUpdateCallback;
import androidx.health.services.client.HealthServices;
import androidx.health.services.client.data.Availability;
import androidx.health.services.client.data.BatchingMode;
import androidx.health.services.client.data.CumulativeDataPoint;
import androidx.health.services.client.data.DataPointContainer;
import androidx.health.services.client.data.DataType;
import androidx.health.services.client.data.ExerciseCapabilities;
import androidx.health.services.client.data.ExerciseConfig;
import androidx.health.services.client.data.ExerciseLapSummary;
import androidx.health.services.client.data.ExerciseType;
import androidx.health.services.client.data.ExerciseUpdate;
import androidx.health.services.client.data.LocationData;
import androidx.health.services.client.data.SampleDataPoint;

import com.google.common.util.concurrent.FutureCallback;
import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.ListenableFuture;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * ONE WORKOUT AT A TIME, RECORDED BY THE WATCH ITSELF (W1-W3 of docs/plans/watch-app.md). Health Services reads the
 * heart sensor about once a second while an exercise runs, which is the only way to get live heart rate from a Galaxy
 * Watch (Samsung passes a phone app its readings late). This service owns that exercise, keeps it running with the
 * screen off (a foreground service of the health type), sends each few seconds of heart rate to the phone (PhoneLink),
 * and keeps the figures the screens draw: the clock, heart rate and its zone, and on foot the steps and distance.
 *
 * Walk and run record steps and distance; a bike, the "Other" choice and a lifting session record heart rate and
 * calories only (the phone's rule: steps for work on foot only). Nothing here judges a reading or prescribes a zone.
 */
public class WorkoutService extends Service {
    private static final String TAG = "PtWorkout";
    static final String ACTION_START = "uk.co.personaltrainerapp.wear.START";
    static final String ACTION_END = "uk.co.personaltrainerapp.wear.END";
    static final String ACTION_REST = "uk.co.personaltrainerapp.wear.REST";
    static final String ACTION_HOLD = "uk.co.personaltrainerapp.wear.HOLD";
    static final String EXTRA_HOLD_FROM = "holdFrom", EXTRA_HOLD_SECONDS = "holdSeconds", EXTRA_HOLD_EACH = "holdEach";
    // PAUSE AND RESUME A CARDIO SESSION (28 Nov 2026, his approved design C2/C3): the watch's own workout pauses too, so
    // a paused minute adds no distance, steps or calories.
    static final String ACTION_PAUSE = "uk.co.personaltrainerapp.wear.PAUSE";
    static final String ACTION_RESUME = "uk.co.personaltrainerapp.wear.RESUME";
    static final String EXTRA_REST_ENDS = "restEnds";  // on the elapsed clock; 0 cancels
    static final String EXTRA_REST_NEXT = "restNext";  // what comes next, for the notification
    static final String EXTRA_STARTED_AT = "startedAt"; // wall clock of a start made elsewhere (the phone's); 0: now
    static final String EXTRA_FROM_PHONE = "fromPhone";  // started because the phone's session runs: no lift-start back
    static final String EXTRA_AGAIN_FROM = "againFrom";  // a weights workout that ended by itself, taken up again: when it had ended
    static final String EXTRA_KIND = "kind";         // "cardio" or "lift"
    static final String EXTRA_ACTIVITY = "activity"; // "Walk", "Run", "Bike", "Other", or the session's name
    // A PLANNED CARDIO SESSION (27 Nov 2026): its rounds, or minutes, run here so the buzzes come with the screen off.
    static final String EXTRA_ROUNDS = "rounds", EXTRA_WORK = "work", EXTRA_REST = "rest", EXTRA_MINUTES = "minutes", EXTRA_ON_FOOT = "onFoot";
    /** Indoors (his ruling 1 Jan 2027): location is never switched on; time, heart rate and steps as ever. */
    static final String EXTRA_INSIDE = "inside";
    private static final String CHANNEL = "workout";
    private static final int NOTIFICATION_ID = 41;
    /**
     * How often readings go to the phone: every second while the app is on screen (the phone's number keeps up with the
     * wrist), every ten with it away or the screen off (27 Nov 2026, his "draining my watch battery fast": a Bluetooth
     * message a second for a whole session). The phone holds a watch reading 15 seconds (WATCH_STALE_MS).
     */
    private static final long BATCH_VISIBLE_MS = 1000;
    private static final long BATCH_HIDDEN_MS = 10_000;
    /** ...and with the phone out of reach, where each message only rewrites what is waiting on the watch (23 Dec 2026). */
    private static final long BATCH_AWAY_MS = 30_000;
    /** The watch app is on screen (MainActivity's resume and pause). */
    static volatile boolean appVisible;
    /**
     * A WEIGHTS WORKOUT LEFT RUNNING ENDS ITSELF (27 Nov 2026, the battery): a session finished on the phone and never on
     * the watch kept the heart rate sensor and the workout going for hours. No set or rest for this long ends it.
     */
    static final long LIFT_IDLE_END_MS = 90 * 60 * 1000;
    /** How long a reading stays on screen through a sensor skip: the phone's WATCH_STALE_MS (strap-live.ts). */
    static final long HR_HOLD_MS = 15_000;

    /** What the screens draw. Read on the main thread only. */
    static final class Live {
        boolean running;
        /** A TIMED HOLD running (his live session 4 Dec 2026): its exercise, start (elapsedRealtime), seconds and sides. */
        String holdId, holdName;
        long holdStartedAt;
        int holdTarget;
        boolean holdPerSide;
        long lastActionAt; // elapsedRealtime of the last start, set or rest (a weights workout ends itself when idle)
        String kind = "";
        String activity = "";
        long startedAt;
        /**
         * When End was tapped (wall clock), 0 while running. THE WORKOUT ENDS THERE (27 Nov 2026, the cardio tail): the
         * summary, the logged time and the zones read this, never the moment Log was tapped a while later.
         */
        long endedAt;
        /** He said it is indoors: no location for this workout, here or when it is picked up again. */
        boolean inside;
        /** The GPS route kept for this workout: its length along the kept points, and when its first and last were. */
        double routeMetres;
        long firstRouteAt, lastRouteAt;
        int bpm;
        long bpmAt;
        long steps = -1;      // -1: not recorded for this activity
        double distanceM = -1;
        double kcal = -1;
        /** Zone time, the average and the highest: they stop while paused (ZoneClock, his device test B11). */
        final ZoneClock zones = new ZoneClock();
        // THE REST, held by the service so it runs and buzzes with the screen off (27 Nov 2026, the gym-floor review:
        // the arm drops, the screen sleeps, and a buzz from the screen's own timer never came).
        long restEndsAt;      // on the elapsed clock; 0: no rest running
        long restTotalMs;
        String restAfterId;   // the exercise whose set was logged last
        String restNext;      // what the rest's notification says comes next
        long phoneRestKey;    // the last phone rest seen (its end on the phone's clock): never started twice
        // A planned cardio session's program (IntervalFlow): minutes 0 = none, a free workout
        int pRounds, pWork, pRest, pMinutes;
        long pStartedAt;      // on the elapsed clock
        String effort = "";
        /**
         * ENDED AND NOT YET SAVED (his report 13 Dec 2026: "if you exit the timer on the watch ... it's not easy to get
         * back to it"): a cardio workout between End and Save or Discard. Reopening the app lands on its Save screen.
         */
        boolean unsaved;
        /** The day it began: everything it sends is dated by it, past midnight too (23 Dec 2026). */
        String day;
        /** Kilocalories from before the watch app was closed (each time it was), when a weights workout's sensor had to be started again. */
        double kcalBefore;
        /** When the watch's sensor last sent anything (wall clock): where a workout it stopped recording really ends. */
        long heardAt;
        /** It stopped recording by itself: the Save screen says when. */
        boolean cutShort;
        /** A planned interval session ended before its last round: the rounds done, of how many; -1 otherwise. */
        int endedRounds = -1, endedRoundsOf;
        /** A weights workout that has ended here and not yet told the phone (Save does), and one the phone already knows of. */
        boolean liftUnsent, endTold;
        /** IT ENDED BY ITSELF, not by his Save: one more set takes it up again (`again`). */
        boolean byItself;
        /** The phone's "finished" ends this workout. Not one taken up again, until the phone has stopped saying it of the end before. */
        boolean heedFinish = true;
        /** Read back after the watch app was closed mid-workout, and not yet picked up by the service. */
        boolean recovered;
        /** This run of the app has looked for one. */
        boolean looked;
        String display = "";  // the plan's short name for the screens ("Assault Bike Rounds"); "" for a free workout
        long pausedAt;        // wall clock of the pause, 0 while not paused
        long pausedMs;        // paused time so far, wall clock
    }

    /** Time moving: since the start, less every pause (the cardio clock). */
    static long activeMs() {
        Live l = LIVE;
        long upTo = l.endedAt > 0 ? l.endedAt : System.currentTimeMillis();
        long paused = l.pausedMs + (l.pausedAt > 0 ? upTo - l.pausedAt : 0);
        return Math.max(0, upTo - l.startedAt - paused);
    }

    static boolean paused() { return LIVE.pausedAt > 0; }

    static void pause(Context c) {
        if (!LIVE.running || LIVE.pausedAt > 0) return;
        LIVE.pausedAt = System.currentTimeMillis();
        LIVE.zones.pause(LIVE.pausedAt);
        keep(c);
        c.startService(new Intent(c, WorkoutService.class).setAction(ACTION_PAUSE));
    }

    static void resume(Context c) {
        if (!LIVE.running || LIVE.pausedAt == 0) return;
        long now = System.currentTimeMillis();
        long away = now - LIVE.pausedAt;
        LIVE.zones.resume(now);
        LIVE.pausedMs += away;
        LIVE.pausedAt = 0;
        // A planned session's program moves on by the pause, so its rounds pick up where they stopped.
        LIVE.pStartedAt += away;
        keep(c);
        c.startService(new Intent(c, WorkoutService.class).setAction(ACTION_RESUME));
    }

    /** Whole minutes in a zone (1-5), the last reading counted up to the end, as mostlyZone counts it. */
    static int zoneMinutes(int zone) {
        if (zone < 1 || zone > 5) return 0;
        Live l = LIVE;
        long upTo = l.endedAt > 0 ? l.endedAt : System.currentTimeMillis();
        return (int) Math.round(l.zones.msIn(zone, upTo) / 60_000.0);
    }
    static final Live LIVE = new Live();
    private static Runnable onChange;
    static void setOnChange(Runnable r) { onChange = r; }

    // ---------------------------------------------------------------- KEPT ON THE WATCH, for an app closed mid-workout

    /*
     * A WORKOUT OUTLIVES THE APP (23 Dec 2026): Android closed the app, it crashed, or an update came mid-run, and the run
     * was gone while the watch went on recording it. What the workout is and what it has counted is kept on the watch,
     * read back when anything of the app next runs, and the service takes hold of the watch's own exercise again.
     */
    private static final String KEPT = "pt_live";
    private static final long KEEP_EVERY_MS = 10_000;
    private static long keptAt;

    private static android.content.SharedPreferences keptIn(Context c) { return c.getApplicationContext().getSharedPreferences(KEPT, MODE_PRIVATE); }

    static void forget(Context c) { keptIn(c).edit().clear().apply(); }

    static void keep(Context c) {
        Live l = LIVE;
        keptAt = SystemClock.elapsedRealtime();
        if (!l.running && !l.unsaved && !l.liftUnsent && !l.byItself) { forget(c); return; }
        long toWall = System.currentTimeMillis() - SystemClock.elapsedRealtime();
        try {
            JSONObject o = new JSONObject();
            o.put("running", l.running).put("unsaved", l.unsaved).put("liftUnsent", l.liftUnsent).put("cutShort", l.cutShort);
            o.put("kind", l.kind).put("activity", l.activity).put("display", l.display).put("effort", l.effort).put("day", l.day);
            o.put("startedAt", l.startedAt).put("endedAt", l.endedAt).put("pausedAt", l.pausedAt).put("pausedMs", l.pausedMs).put("heardAt", l.heardAt);
            o.put("steps", l.steps).put("distanceM", l.distanceM).put("kcal", l.kcal).put("kcalBefore", l.kcalBefore).put("zones", l.zones.text());
            o.put("routeMetres", l.routeMetres).put("firstRouteAt", l.firstRouteAt).put("lastRouteAt", l.lastRouteAt).put("inside", l.inside);
            o.put("rounds", l.pRounds).put("work", l.pWork).put("rest", l.pRest).put("minutes", l.pMinutes).put("programAt", l.pStartedAt + toWall);
            o.put("endedRounds", l.endedRounds).put("endedRoundsOf", l.endedRoundsOf);
            o.put("restEndsAt", l.restEndsAt > 0 ? l.restEndsAt + toWall : 0).put("restTotalMs", l.restTotalMs).put("restAfterId", l.restAfterId).put("restNext", l.restNext);
            o.put("actionAt", l.lastActionAt + toWall);
            // ENDED BY ITSELF, STILL HIS TO GO ON WITH (25 Dec 2026): a watch that closed the app in between started a second
            // session, on the next day past midnight. And whether the phone was told, so it hears that its End no longer stands.
            o.put("byItself", l.byItself).put("sessionUntil", TodayStore.sessionUntil).put("endTold", l.endTold);
            keptIn(c).edit().putString("live", o.toString()).apply();
        } catch (Exception e) { Log.w(TAG, "keep", e); }
    }

    /** What was under way when the app was last closed, back in LIVE; once per run of the app, never over anything newer. */
    static void restore(Context c) {
        Live l = LIVE;
        if (l.looked) return;
        l.looked = true;
        String raw = keptIn(c).getString("live", null);
        if (raw == null || l.running || l.unsaved) return;
        long toElapsed = SystemClock.elapsedRealtime() - System.currentTimeMillis();
        try {
            JSONObject o = new JSONObject(raw);
            l.unsaved = o.optBoolean("unsaved"); l.liftUnsent = o.optBoolean("liftUnsent"); l.cutShort = o.optBoolean("cutShort");
            l.kind = o.optString("kind"); l.activity = o.optString("activity"); l.display = o.optString("display"); l.effort = o.optString("effort");
            l.day = o.has("day") ? o.optString("day") : null;
            l.startedAt = o.optLong("startedAt"); l.endedAt = o.optLong("endedAt"); l.pausedAt = o.optLong("pausedAt"); l.pausedMs = o.optLong("pausedMs"); l.heardAt = o.optLong("heardAt");
            l.steps = o.optLong("steps", -1); l.distanceM = o.optDouble("distanceM", -1); l.kcal = o.optDouble("kcal", -1); l.kcalBefore = o.optDouble("kcalBefore", 0); l.zones.restore(o.optString("zones"));
            l.routeMetres = o.optDouble("routeMetres", 0); l.firstRouteAt = o.optLong("firstRouteAt"); l.lastRouteAt = o.optLong("lastRouteAt"); l.inside = o.optBoolean("inside");
            l.pRounds = o.optInt("rounds"); l.pWork = o.optInt("work"); l.pRest = o.optInt("rest"); l.pMinutes = o.optInt("minutes"); l.pStartedAt = o.optLong("programAt") + toElapsed;
            l.endedRounds = o.optInt("endedRounds", -1); l.endedRoundsOf = o.optInt("endedRoundsOf");
            long rest = o.optLong("restEndsAt") > System.currentTimeMillis() ? o.optLong("restEndsAt") + toElapsed : 0;
            l.restEndsAt = rest; l.restTotalMs = o.optLong("restTotalMs"); l.restAfterId = o.has("restAfterId") ? o.optString("restAfterId") : null; l.restNext = o.has("restNext") ? o.optString("restNext") : null;
            l.lastActionAt = o.optLong("actionAt") + toElapsed;
            l.running = o.optBoolean("running"); l.recovered = l.running;
            if (l.running && "lift".equals(l.kind)) TodayStore.sessionDay = l.day;
            long until = o.optLong("sessionUntil");
            if (!l.running && o.optBoolean("byItself") && until > System.currentTimeMillis()) { l.byItself = true; l.endTold = o.optBoolean("endTold"); TodayStore.sessionDay = l.day; TodayStore.sessionUntil = until; }
        } catch (Exception e) { Log.w(TAG, "restore", e); }
    }

    /**
     * THE APP IS OPEN AGAIN on a workout read back: the service takes hold of it. With the permission gone (switching it off
     * closes the app) nothing can be recorded, so it ends where the readings stopped.
     */
    static void pickUp(Context c) {
        restore(c);
        if (!LIVE.recovered) { WorkoutService s = up; if (s != null && s.noRoute) s.regainRoute(); return; }
        try {
            if (MainActivity.heartAllowed(c)) ContextCompat.startForegroundService(c, new Intent(c, WorkoutService.class).setAction(ACTION_PICK_UP));
            else c.startService(new Intent(c, WorkoutService.class).setAction(ACTION_LOST));
        } catch (IllegalStateException | SecurityException e) { Log.w(TAG, "pick up refused", e); }
    }

    static final String ACTION_PICK_UP = "uk.co.personaltrainerapp.wear.PICK_UP";
    static final String ACTION_LOST = "uk.co.personaltrainerapp.wear.LOST";

    /**
     * NOTHING RECORDS UNSEEN (23 Dec 2026): opened with no workout under way, the app ends any exercise of its own the
     * watch is still running, left by an app closed before this one kept its workouts.
     */
    static void stopStray(Context c) {
        restore(c);
        if (LIVE.running) return;
        try {
            ExerciseClient client = HealthServices.getClient(c).getExerciseClient();
            Futures.addCallback(client.getCurrentExerciseInfoAsync(), new FutureCallback<androidx.health.services.client.data.ExerciseInfo>() {
                @Override public void onSuccess(androidx.health.services.client.data.ExerciseInfo info) {
                    if (ours(info) && !LIVE.running) client.endExerciseAsync();
                }
                @Override public void onFailure(@NonNull Throwable t) { Log.w(TAG, "stray", t); }
            }, ContextCompat.getMainExecutor(c));
        } catch (RuntimeException e) { Log.w(TAG, "stray", e); }
    }

    private static boolean ours(androidx.health.services.client.data.ExerciseInfo info) {
        return info != null && info.getExerciseTrackedStatus() == androidx.health.services.client.data.ExerciseTrackedStatus.OWNED_EXERCISE_IN_PROGRESS;
    }

    private void pickUp() {
        Live l = LIVE;
        l.recovered = false;
        onFootPlanned = l.steps >= 0;
        gps = "cardio".equals(l.kind) && !l.inside && isOnFoot(l.activity, onFootPlanned) && locationAllowed();
        estimatedMax = TodayStore.estimatedMax(this);
        restingBpm = TodayStore.restingBpm(this);
        try { goForeground(l.activity); }
        catch (IllegalStateException | SecurityException e) {
            Log.w(TAG, "pick up", e);
            // WHERE HE IS MAY NOT BE READ UNSEEN (Android asks for the app on screen): the workout is recorded without its
            // route until he opens the app, never let go for it.
            boolean again = false;
            if (gps) { gps = false; noRoute = true; try { goForeground(l.activity); again = true; } catch (IllegalStateException | SecurityException e2) { Log.w(TAG, "pick up, no route", e2); } }
            // ANDROID WILL NOT LET IT RUN UNSEEN: it stays kept, and opening the app picks it up.
            if (!again) { l.recovered = true; stopSelf(); return; }
        }
        if (l.endTold) { finish(); return; } // ended on the phone meanwhile
        showRunning();
        if (l.restEndsAt > 0) scheduleRest(l.restEndsAt, l.restNext);
        if (l.pMinutes > 0 && l.pausedAt == 0) scheduleProgram();
        exercise = HealthServices.getClient(this).getExerciseClient();
        Futures.addCallback(exercise.getCurrentExerciseInfoAsync(), new FutureCallback<androidx.health.services.client.data.ExerciseInfo>() {
            @Override public void onSuccess(androidx.health.services.client.data.ExerciseInfo info) {
                if (!LIVE.running || finishing) return;
                if (ours(info)) listen();
                else gone(info != null && info.getExerciseTrackedStatus() == androidx.health.services.client.data.ExerciseTrackedStatus.OTHER_APP_IN_PROGRESS);
            }
            @Override public void onFailure(@NonNull Throwable t) { Log.w(TAG, "current exercise", t); if (LIVE.running && !finishing) gone(false); }
        }, ContextCompat.getMainExecutor(this));
        changed();
    }

    /** Recorded without its route since a start Android let no location into; back once the app is on screen. */
    private boolean noRoute;

    private void regainRoute() {
        noRoute = false;
        gps = true;
        try { goForeground(LIVE.activity); showRunning(); } catch (IllegalStateException | SecurityException e) { gps = false; noRoute = true; Log.w(TAG, "route again", e); }
    }

    /** The watch no longer records it: a weights session carries on with its sensor started again, cardio ends where it stopped. */
    private void gone(boolean toAnotherApp) {
        if (!"lift".equals(LIVE.kind)) { lost(); return; }
        if (toAnotherApp) return; // starting ours would end theirs: the sets carry on without a heart rate
        LIVE.kcalBefore = Math.max(0, LIVE.kcal);
        record("lift", LIVE.activity, false);
    }

    /** CARDIO THAT CANNOT GO ON: it ends at its last reading, is offered to save, and the Save screen says when it stopped. */
    private void lost() {
        Live l = LIVE;
        if (!l.running) { stopSelf(); return; }
        l.recovered = false;
        if (l.endedAt == 0) l.endedAt = l.pausedAt > 0 ? l.pausedAt : Math.max(l.startedAt, l.heardAt);
        if (l.pRounds > 0) endRounds(l.endedAt);
        l.cutShort = "cardio".equals(l.kind);
        finish();
    }

    /** ROUNDS DONE of a planned session ended (or stopped) at `wallMs`, before the service lets the plan go: "4 of 5 rounds". */
    static void endRounds(long wallMs) {
        Live l = LIVE;
        l.endedRounds = -1; l.endedRoundsOf = 0;
        if (l.pRounds <= 0) return;
        long pausedNow = l.pausedAt > 0 ? Math.max(0, wallMs - l.pausedAt) : 0;
        long ran = SystemClock.elapsedRealtime() - (System.currentTimeMillis() - wallMs) - l.pStartedAt - pausedNow;
        int done = IntervalFlow.roundsDone(ran, l.pRounds, l.pWork, l.pRest);
        if (done < l.pRounds) { l.endedRounds = done; l.endedRoundsOf = l.pRounds; }
    }

    private final Handler main = new Handler(Looper.getMainLooper());
    private ExerciseClient exercise;
    private final JSONArray pending = new JSONArray();
    private long lastBatchAt;
    private int estimatedMax;
    private int restingBpm;

    static void start(Context c, String kind, String activity) { start(c, kind, activity, false); }

    static void start(Context c, String kind, String activity, boolean inside) {
        if (LIVE.running) return; // one at a time: nothing of the one in progress is touched
        tellLiftEnd(c);
        LIVE.lastActionAt = SystemClock.elapsedRealtime();
        LIVE.pMinutes = 0; LIVE.pRounds = 0; LIVE.display = "";
        Intent i = new Intent(c, WorkoutService.class).setAction(ACTION_START).putExtra(EXTRA_KIND, kind).putExtra(EXTRA_ACTIVITY, activity).putExtra(EXTRA_INSIDE, inside);
        ContextCompat.startForegroundService(c, i);
    }

    /**
     * TODAY'S SESSION STARTED ON THE PHONE (his report 13 Dec 2026): the watch's weights workout, as of the phone's start
     * read onto this watch's clock (`watchStartedAt`), so the two session clocks show the same time. Its start is never
     * sent back to the phone (it came from there).
     */
    static boolean startFromPhone(Context c, String title, long watchStartedAt) {
        if (LIVE.running) return false;
        tellLiftEnd(c);
        Intent i = new Intent(c, WorkoutService.class).setAction(ACTION_START).putExtra(EXTRA_KIND, "lift").putExtra(EXTRA_ACTIVITY, title)
                .putExtra(EXTRA_STARTED_AT, watchStartedAt).putExtra(EXTRA_FROM_PHONE, true);
        // NEVER A CRASH (the lead's re-review of W8, item 1): Android refuses a foreground start from the background
        // (ForegroundServiceStartNotAllowedException, an IllegalStateException) or for want of the health type's
        // permission (SecurityException). Refused, nothing is changed and the caller offers "Follow it here" instead.
        try {
            ContextCompat.startForegroundService(c, i);
        } catch (IllegalStateException | SecurityException e) {
            android.util.Log.w("PtWorkout", "phone start refused", e);
            return false;
        }
        LIVE.lastActionAt = SystemClock.elapsedRealtime();
        LIVE.pMinutes = 0; LIVE.pRounds = 0; LIVE.display = "";
        return true;
    }

    /** The day's planned cardio: logged under its plan name, with its rounds or minutes run and buzzed here. */
    static void startPlanned(Context c, TodayStore.Cardio k, boolean inside) {
        if (LIVE.running) return;
        tellLiftEnd(c);
        LIVE.pRounds = k.rounds; LIVE.pWork = k.workSeconds; LIVE.pRest = k.restSeconds; LIVE.pMinutes = k.minutes;
        LIVE.pStartedAt = SystemClock.elapsedRealtime(); LIVE.effort = k.effort == null ? "" : k.effort;
        LIVE.display = k.name == null ? "" : k.name;
        Intent i = new Intent(c, WorkoutService.class).setAction(ACTION_START).putExtra(EXTRA_KIND, "cardio").putExtra(EXTRA_ACTIVITY, k.activity)
                .putExtra(EXTRA_ROUNDS, k.rounds).putExtra(EXTRA_WORK, k.workSeconds).putExtra(EXTRA_REST, k.restSeconds)
                .putExtra(EXTRA_MINUTES, k.minutes).putExtra(EXTRA_ON_FOOT, k.onFoot).putExtra(EXTRA_INSIDE, inside);
        ContextCompat.startForegroundService(c, i);
    }

    static void end(Context c) { endAt(c, System.currentTimeMillis()); }

    /** End the workout as of `wallMs` (an idle weights workout ends at its last set or rest, not when it was noticed). */
    static void endAt(Context c, long wallMs) {
        if (LIVE.running && LIVE.endedAt == 0) LIVE.endedAt = wallMs;
        // A pause still open ends here, now, so the screen that shows at once already leaves it out of the time.
        if (LIVE.pausedAt > 0 && LIVE.endedAt > 0) { LIVE.pausedMs += Math.max(0, LIVE.endedAt - LIVE.pausedAt); LIVE.pausedAt = 0; }
        // ITS SERVICE IS NOT UP (the app was closed mid-workout): it ends here, on the watch's own record. Android refuses to
        // start one from the phone's note, and the ended workout came back as in progress (23 Dec 2026).
        if (LIVE.running && up == null) { close(c, false); stopStray(c); return; }
        try { c.startService(new Intent(c, WorkoutService.class).setAction(ACTION_END)); }
        catch (IllegalStateException e) { Log.w(TAG, "end waits for the app", e); }
    }

    /** The service while it is up. */
    private static volatile WorkoutService up;

    @Override public void onCreate() { super.onCreate(); up = this; }

    /** How long after it ended by itself a session can be taken up again: the phone's own wait for a late set (STILL_ON_MS). */
    static final long AGAIN_FOR_MS = 3 * 3600_000L;

    /** The session is his no longer: the watch is on today. */
    static void dayOver() { LIVE.byItself = false; TodayStore.sessionDay = null; TodayStore.sessionUntil = 0; }

    /** ...and it does not come back with the app opened again. One read back and still going on is not touched. */
    static void dayOver(Context c) {
        restore(c);
        if (LIVE.recovered) return;
        dayOver();
        keep(c);
    }

    /**
     * ONE MORE SET AFTER THE AUTOMATIC END (the third round, 23 Dec 2026): Save left untapped for three minutes, he does
     * another set, and it ran in no workout at all, with no buzz at the end of its rest and, past midnight, on no session. The
     * same session goes on: its day, its start, its count. The phone is told its End no longer stands. False: nothing to take up.
     */
    static boolean again(Context c) {
        Live l = LIVE;
        if (l.running || !l.byItself || l.day == null || !l.day.equals(TodayStore.day())) return false;
        Intent i = new Intent(c, WorkoutService.class).setAction(ACTION_START).putExtra(EXTRA_KIND, "lift").putExtra(EXTRA_ACTIVITY, l.activity).putExtra(EXTRA_AGAIN_FROM, Math.max(1, l.endedAt));
        try { ContextCompat.startForegroundService(c, i); }
        catch (IllegalStateException | SecurityException e) { Log.w(TAG, "again refused", e); return false; }
        l.lastActionAt = SystemClock.elapsedRealtime();
        return true;
    }

    private void goOn(long endedAt) {
        Live l = LIVE;
        long now = System.currentTimeMillis();
        main.removeCallbacks(stopNow); main.removeCallbacks(saveWait);
        finishing = false;
        while (pending.length() > 0) pending.remove(0);
        TodayStore.sessionDay = l.day; TodayStore.sessionUntil = 0;
        boolean told = l.endTold;
        l.running = true; l.byItself = false; l.liftUnsent = false; l.endTold = false; l.recovered = false; l.unsaved = false; l.endedAt = 0;
        l.heedFinish = !told;
        l.kcalBefore = Math.max(0, l.kcal);
        l.zones.pause(endedAt); l.zones.resume(now); // the time between is no effort
        estimatedMax = TodayStore.estimatedMax(this);
        restingBpm = TodayStore.restingBpm(this);
        if (told) try {
            JSONObject e = new JSONObject();
            e.put("type", "lift-start").put("date", l.day).put("startedAt", l.startedAt).put("resumedAt", now).put("at", now);
            PhoneLink.send(this, e);
        } catch (Exception ignored) { /* our own object */ }
        keep(this);
        PtTile.refresh(this);
        record("lift", l.activity, false);
        changed();
    }

    /** The workout is over: what everything on the watch reads, at once, whatever is still being let go of. */
    private static void close(Context c, boolean stillHere) {
        Live l = LIVE;
        l.running = false; l.recovered = false;
        l.unsaved = "cardio".equals(l.kind);
        l.liftUnsent = "lift".equals(l.kind) && !l.endTold;
        l.byItself = stillHere && "lift".equals(l.kind);
        if (l.byItself) TodayStore.sessionUntil = System.currentTimeMillis() + AGAIN_FOR_MS; else dayOver();
        l.restEndsAt = 0; l.holdId = null;
        l.pMinutes = 0; l.pRounds = 0;
        keep(c);
        PtTile.refresh(c);
        Runnable r = onChange;
        // Not on a service's own handler: one that ends now clears it, and the screen would never hear of the end.
        if (r != null) new Handler(Looper.getMainLooper()).post(r);
    }

    /**
     * A WEIGHTS WORKOUT NOBODY HAS TOUCHED FOR AN HOUR AND A HALF IS OVER, at its last set or rest, whoever asks (23 Dec
     * 2026): the app opening, a note from the phone, the tile. It had been noticed only as the sensor sent a reading, and
     * with another app's workout holding the sensor none came: the watch stood on that day for good, today's session hidden.
     */
    static void endIdle(Context c) {
        restore(c);
        Live l = LIVE;
        long idle = SystemClock.elapsedRealtime() - l.lastActionAt;
        if (!l.running || !"lift".equals(l.kind) || idle <= LIFT_IDLE_END_MS) return;
        Log.i(TAG, "weights workout idle, ending it");
        if (l.endedAt == 0) l.endedAt = Math.max(l.startedAt, System.currentTimeMillis() - idle);
        close(c, MainActivity.onSession(true));
        WorkoutService s = up;
        if (s != null) s.main.post(s::letGo); else stopStray(c);
    }

    /** The end of a weights workout that ended here, to the phone, once; kept to tell again if nobody is signed in there. */
    static void tellLiftEnd(Context c) {
        Live l = LIVE;
        if (l.endTold || !(l.liftUnsent || (l.running && "lift".equals(l.kind)))) return;
        try {
            JSONObject e = new JSONObject();
            e.put("type", "lift-end");
            // THE DAY IT STARTED (the lead's review S3): an End after midnight finishes that day's session.
            e.put("date", l.day != null ? l.day : l.startedAt > 0 ? LiftFlow.workoutDate(l.startedAt, java.util.TimeZone.getDefault()) : TodayStore.today());
            if (l.kcal > 0) e.put("kcal", Math.round(l.kcal));
            e.put("startedAt", l.startedAt);
            e.put("endedAt", l.endedAt > 0 ? l.endedAt : System.currentTimeMillis());
            if (!PhoneLink.send(c, e)) return;
        } catch (Exception impossible) { return; }
        l.endTold = true; l.liftUnsent = false;
        if (!l.running) keep(c); // nothing, unless he may still go on with it
    }

    /** A finished session's Save left untapped this long: the phone is told, and the sensors are let go. */
    static final long SAVE_WAIT_MS = 3 * 60_000;
    static final String ACTION_SUMMARY = "uk.co.personaltrainerapp.wear.SUMMARY";

    /** The summary is on screen, Save waiting: the workout ended there (`endedAt`), and ends for good in SAVE_WAIT_MS. */
    static void finished(Context c) {
        if (!LIVE.running || !"lift".equals(LIVE.kind)) return;
        if (LIVE.endedAt == 0) LIVE.endedAt = System.currentTimeMillis();
        keep(c);
        try { c.startService(new Intent(c, WorkoutService.class).setAction(ACTION_SUMMARY)); } catch (IllegalStateException e) { Log.w(TAG, "summary", e); }
    }

    private final Runnable saveWait = this::saveWaited;

    private void saveWaited() {
        Live l = LIVE;
        if (!l.running || !"lift".equals(l.kind) || l.endedAt == 0) return; // saved, or he went back to lifting
        long left = SAVE_WAIT_MS - (System.currentTimeMillis() - l.endedAt);
        if (left > 0) { main.removeCallbacks(saveWait); main.postDelayed(saveWait, left); return; }
        tellLiftEnd(this);
        finish(MainActivity.onSession(false));
    }

    /**
     * ANOTHER PERSON HAS SIGNED IN ON THE PHONE (one person per phone, his ruling 21 Dec 2026): a workout of the last one's,
     * running or waiting to be saved, stops here, and what it had recorded goes to neither of them.
     */
    static void discard(Context c) {
        Live l = LIVE;
        boolean was = l.running;
        if (was) { l.endTold = true; close(c, false); } else dayOver();
        l.unsaved = false; l.liftUnsent = false;
        forget(c);
        WorkoutService s = up;
        if (s != null) s.main.post(s::dropped); else if (was) stopStray(c);
    }

    private void dropped() {
        if (exercise != null && callback != null) exercise.clearUpdateCallbackAsync(callback);
        callback = null; // its last words are not heard, nor what it still held sent (letGo)
        letGo();
    }

    /**
     * A TIMED HOLD (his live session 4 Dec 2026): its buzzes (each hold starting, the last ending) scheduled here, so
     * they come with the screen off as the rest's do. seconds 0 cancels them (Stop, Back).
     */
    static void hold(Context c, long fromElapsed, int seconds, boolean perSide) { hold(c, fromElapsed, seconds, perSide, null, null); }

    /** ...and the hold itself kept here, like the rest, so a screen-off or a recreated screen picks it up where it is. */
    static void hold(Context c, long fromElapsed, int seconds, boolean perSide, String exerciseId, String name) {
        LIVE.holdId = seconds > 0 ? exerciseId : null;
        LIVE.holdName = name;
        LIVE.holdStartedAt = fromElapsed; LIVE.holdTarget = seconds; LIVE.holdPerSide = perSide;
        c.startService(new Intent(c, WorkoutService.class).setAction(ACTION_HOLD).putExtra(EXTRA_HOLD_FROM, fromElapsed)
                .putExtra(EXTRA_HOLD_SECONDS, seconds).putExtra(EXTRA_HOLD_EACH, perSide));
    }

    /** Start, move or (endsAt 0) cancel the rest: a short buzz LiftFlow.warnBeforeMs before the end, a long one at it. */
    static void rest(Context c, long endsAt, long totalMs, String afterId, String next) {
        LIVE.lastActionAt = SystemClock.elapsedRealtime();
        LIVE.restEndsAt = endsAt; LIVE.restTotalMs = totalMs; if (afterId != null) LIVE.restAfterId = afterId;
        if (next != null) LIVE.restNext = next;
        if (LIVE.running) keep(c);
        c.startService(new Intent(c, WorkoutService.class).setAction(ACTION_REST).putExtra(EXTRA_REST_ENDS, endsAt).putExtra(EXTRA_REST_NEXT, next));
    }

    /**
     * THE PHONE'S REST, HERE (10 Dec 2026, his sync report: a rest started on one did not always start on the other).
     * The phone's today carries its running rest's end on its own clock; a weights workout running here follows it to
     * the same end (WatchSync.restFromPhone). Returns true when the watch's rest changed.
     */
    static boolean followPhoneRest(Context c, long phoneEndsAt, long totalMs) {
        Live l = LIVE;
        boolean seen = phoneEndsAt > 0 && phoneEndsAt == l.phoneRestKey;
        long nowER = SystemClock.elapsedRealtime();
        long end = WatchSync.restFromPhone(phoneEndsAt > 0 ? PhoneLink.toWatch(c, phoneEndsAt) : 0, System.currentTimeMillis(), nowER,
                l.restEndsAt, l.running && "lift".equals(l.kind), seen);
        if (phoneEndsAt > 0 && l.running && "lift".equals(l.kind)) l.phoneRestKey = phoneEndsAt;
        if (end < 0) return false;
        rest(c, end, Math.max(totalMs, end - nowER), null, l.restNext == null ? "Rest" : l.restNext);
        return true;
    }

    /** The phone's running rest as its last today says (TodayStore), followed here: a start from the phone runs it too. */
    static void followTodayRest(Context c) {
        try {
            org.json.JSONObject rest = TodayStore.rawToday(c) == null ? null : new org.json.JSONObject(TodayStore.rawToday(c)).optJSONObject("rest");
            if (rest != null) followPhoneRest(c, rest.optLong("endsAt", 0), rest.optLong("totalMs", 0));
        } catch (Exception ignored) { /* no rest */ }
    }

    private PowerManager.WakeLock restLock;
    private boolean onFootPlanned;
    private final java.util.List<Runnable> programBuzzes = new java.util.ArrayList<>();
    private final java.util.List<Runnable> holdBuzzes = new java.util.ArrayList<>();
    private PowerManager.WakeLock holdLock;

    /** Every buzz of a planned session, on time with the screen off (the CPU held for the session plus a minute). */
    private void scheduleProgram() {
        Live l = LIVE;
        long total = IntervalFlow.totalMs(l.pRounds, l.pWork, l.pRest, l.pMinutes);
        if (restLock == null) {
            restLock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "pt:rest");
            restLock.setReferenceCounted(false);
        }
        restLock.acquire(total + 60_000L);
        long since = SystemClock.elapsedRealtime() - l.pStartedAt;
        for (IntervalFlow.Buzz b : IntervalFlow.buzzes(l.pRounds, l.pWork, l.pRest, l.pMinutes)) {
            long in = b.atMs - since;
            if (in < 0) continue;
            long[] pattern = IntervalFlow.pattern(b.kind);
            Runnable r = () -> { vibrate(pattern); changed(); if ("end".equals(b.kind)) releaseRestLock(); };
            programBuzzes.add(r);
            main.postDelayed(r, in);
        }
    }
    private final Runnable warnBuzz = () -> vibrate(new long[] { 0, 120 });
    // ONE LONG BUZZ AT 0:00 (his brief 28 Nov 2026), and the screen goes straight to the next set.
    private final Runnable endBuzz = () -> { vibrate(new long[] { 0, 900 }); releaseRestLock(); showRunning(); changed(); };

    private void scheduleRest(long endsAt, String next) {
        main.removeCallbacks(warnBuzz);
        main.removeCallbacks(endBuzz);
        long left = endsAt - SystemClock.elapsedRealtime();
        if (endsAt <= 0 || left <= 0) { releaseRestLock(); showRunning(); return; }
        // The CPU stays awake for the rest (a few minutes at most) so the buzz is on time with the screen off.
        if (restLock == null) {
            restLock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "pt:rest");
            restLock.setReferenceCounted(false);
        }
        restLock.acquire(left + 15_000L);
        long warn = LiftFlow.warnBeforeMs(LIVE.restTotalMs);
        if (warn > 0 && left > warn) main.postDelayed(warnBuzz, left - warn);
        main.postDelayed(endBuzz, left);
        // The watch's own workout notification counts the rest down, and a tap on it opens the app.
        notify(LIVE.activity, next == null || next.isEmpty() ? "Rest" : next, System.currentTimeMillis() + left);
    }

    private void releaseRestLock() { if (restLock != null && restLock.isHeld()) restLock.release(); }

    private void showRunning() { notify(LIVE.activity, "Workout running", 0); }

    private void vibrate(long[] pattern) { buzz(this, pattern); }

    /** One buzz, the rest's, a planned session's or the phone's timer's. */
    static void buzz(Context c, long[] pattern) {
        Vibrator v = c.getSystemService(Vibrator.class);
        if (v == null || !v.hasVibrator()) return;
        // AS AN ALARM, so Do Not Disturb, Bedtime or Theatre mode does not swallow the end of his rest (27 Nov 2026).
        if (Build.VERSION.SDK_INT >= 33) v.vibrate(VibrationEffect.createWaveform(pattern, -1), android.os.VibrationAttributes.createForUsage(android.os.VibrationAttributes.USAGE_ALARM));
        else v.vibrate(VibrationEffect.createWaveform(pattern, -1), new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_ALARM).build());
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (intent == null || ACTION_PICK_UP.equals(action)) {
            // ANDROID CLOSED THE APP MID-WORKOUT and starts the service again (no intent), or he opened the app on it.
            endIdle(this);
            if (LIVE.running && exercise == null) pickUp();
            else if (!LIVE.running) { if (action != null) goForeground(LIVE.activity); stopSelf(); return START_NOT_STICKY; }
        } else if (ACTION_SUMMARY.equals(action)) {
            if (LIVE.running) saveWaited(); else stopSelf();
        } else if (ACTION_LOST.equals(action)) {
            lost();
            return START_NOT_STICKY;
        } else if (ACTION_START.equals(action)) {
            if (LIVE.running) return START_STICKY; // one at a time
            String kind = intent.getStringExtra(EXTRA_KIND);
            String activity = intent.getStringExtra(EXTRA_ACTIVITY);
            onFootPlanned = intent.getBooleanExtra(EXTRA_ON_FOOT, false);
            // GPS ON FOOT ONLY, and only with his permission (a location service without it is refused by the watch).
            LIVE.inside = intent.getBooleanExtra(EXTRA_INSIDE, false);
            gps = "cardio".equals(kind) && !LIVE.inside && isOnFoot(activity, onFootPlanned) && locationAllowed();
            goForeground(activity);
            if (intent.hasExtra(EXTRA_AGAIN_FROM)) { goOn(intent.getLongExtra(EXTRA_AGAIN_FROM, 0)); showRunning(); return START_STICKY; }
            boolean fromPhone = intent.getBooleanExtra(EXTRA_FROM_PHONE, false);
            begin(kind == null ? "cardio" : kind, activity == null ? "Workout" : activity, intent.getLongExtra(EXTRA_STARTED_AT, 0), fromPhone);
            // ...and a rest the phone is already running runs here to the same end (its today arrived before this start).
            if (fromPhone) followTodayRest(this);
            showRunning(); // again, now the workout's start is known: the face's clock counts from it
            if (intent.getIntExtra(EXTRA_MINUTES, 0) > 0) scheduleProgram();
        } else if (ACTION_END.equals(action)) {
            finish();
        } else if (ACTION_PAUSE.equals(action)) {
            if (exercise != null) Futures.addCallback(exercise.pauseExerciseAsync(), logFailure("pause"), ContextCompat.getMainExecutor(this));
            for (Runnable r : programBuzzes) main.removeCallbacks(r);
            programBuzzes.clear();
            // Paused, no buzz is due: the CPU is let go (Resume schedules again and takes it again).
            releaseRestLock();
            notify(LIVE.activity, "Paused", 0);
            changed();
        } else if (ACTION_RESUME.equals(action)) {
            if (exercise != null) Futures.addCallback(exercise.resumeExerciseAsync(), logFailure("resume"), ContextCompat.getMainExecutor(this));
            if (LIVE.pMinutes > 0) scheduleProgram();
            showRunning();
            changed();
        } else if (ACTION_HOLD.equals(action)) {
            for (Runnable r : holdBuzzes) main.removeCallbacks(r);
            holdBuzzes.clear();
            int seconds = intent.getIntExtra(EXTRA_HOLD_SECONDS, 0);
            if (LIVE.running && seconds > 0) {
                long from = intent.getLongExtra(EXTRA_HOLD_FROM, SystemClock.elapsedRealtime());
                boolean each = intent.getBooleanExtra(EXTRA_HOLD_EACH, false);
                long last = 0;
                for (long[] b : LiftFlow.holdBuzzes(seconds, each)) {
                    long[] pattern = IntervalFlow.pattern(b[1] == 1 ? "end" : "work");
                    Runnable r = () -> vibrate(pattern);
                    holdBuzzes.add(r);
                    long in = Math.max(0, from + b[0] - SystemClock.elapsedRealtime());
                    last = Math.max(last, in);
                    main.postDelayed(r, in);
                }
                // Its own wake lock, so a rest starting or ending never cuts the hold's buzzes short (the lead's review S9).
                if (holdLock == null) {
                    holdLock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "pt:hold");
                    holdLock.setReferenceCounted(false);
                }
                holdLock.acquire(last + 15_000L);
            } else {
                if (holdLock != null && holdLock.isHeld()) holdLock.release();
                if (!LIVE.running) stopSelf();
            }
        } else if (ACTION_REST.equals(action)) {
            if (LIVE.running) scheduleRest(intent.getLongExtra(EXTRA_REST_ENDS, 0), intent.getStringExtra(EXTRA_REST_NEXT));
            else stopSelf(); // no workout running: never leave a plain service behind
        }
        // STARTED AGAIN IF ANDROID CLOSES IT mid-workout (23 Dec 2026), never once it has ended.
        return LIVE.running ? START_STICKY : START_NOT_STICKY;
    }

    private void goForeground(String activity) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Workout", NotificationManager.IMPORTANCE_LOW));
        }
        Notification n = notification(activity, "Workout running", 0);
        // LOCATION BEFORE ANDROID 14 TOO (23 Dec 2026): without it an older watch stops the route with the screen off.
        int type = (Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH : 0) | (gps ? ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION : 0);
        promote(n, type);
    }

    /** Android's own say in it: refused, it throws. */
    void promote(Notification n, int type) { ServiceCompat.startForeground(this, NOTIFICATION_ID, n, type); }

    /** The ongoing notification; with countdownTo set (wall clock) it counts the rest down. */
    private Notification notification(String title, String text, long countdownTo) {
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(iconFor(LIVE.kind, title))
                .setContentTitle(title)
                .setContentText(text)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setCategory(NotificationCompat.CATEGORY_WORKOUT)
                .setContentIntent(open);
        if (countdownTo > 0) b.setWhen(countdownTo).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true);
        // ON THE WATCH FACE WHILE IT RUNS (27 Nov 2026, the watch leftovers): an ongoing activity puts the workout's
        // icon on the face and at the top of the recent apps, one tap back into it, as Samsung's own workouts do. It
        // shows the workout's clock, or the rest counting down. A failure here never costs the notification.
        try {
            long now = SystemClock.elapsedRealtime();
            boolean resting = LIVE.restEndsAt > now;
            Status status = resting
                    ? new Status.Builder().addTemplate("Rest #time#").addPart("time", new Status.TimerPart(LIVE.restEndsAt)).build()
                    : new Status.Builder().addTemplate("#type# #time#")
                        .addPart("type", new Status.TextPart(title == null ? "Workout" : title))
                        .addPart("time", new Status.StopwatchPart(now - (System.currentTimeMillis() - LIVE.startedAt))).build();
            new OngoingActivity.Builder(this, NOTIFICATION_ID, b)
                    .setStaticIcon(iconFor(LIVE.kind, LIVE.activity))
                    .setTouchIntent(open)
                    .setCategory(NotificationCompat.CATEGORY_WORKOUT)
                    .setStatus(status)
                    .build()
                    .apply(this);
        } catch (Exception e) {
            Log.w(TAG, "ongoing activity", e);
        }
        return b.build();
    }

    /** The workout's own icon (the home screen's): weights, walk, run, bike, else the general one. */
    static int iconFor(String kind, String activity) {
        if ("lift".equals(kind)) return R.drawable.ic_lift;
        String a = activity == null ? "" : activity.toLowerCase(java.util.Locale.UK);
        // A bike first: "Assault Bike Sprints" is a bike, not a run (28 Nov 2026).
        if (a.matches(".*\\b(bike|cycl|spin).*")) return R.drawable.ic_bike;
        if (a.matches(".*\\b(run|jog|sprint).*")) return R.drawable.ic_run;
        if (a.matches(".*\\b(walk|hik).*")) return R.drawable.ic_walk;
        return R.drawable.ic_other;
    }

    private void notify(String title, String text, long countdownTo) {
        if (!LIVE.running) return;
        getSystemService(NotificationManager.class).notify(NOTIFICATION_ID, notification(title, text, countdownTo));
    }

    private void begin(String kind, String activity, long startedAt, boolean fromPhone) {
        Live l = LIVE;
        tellLiftEnd(this); // one that ended by itself, not saved yet: the phone hears of it before this one takes its place
        // STARTED WITHIN THE LAST ONE'S LAST SECONDS (23 Dec 2026): its closing-down is called off, or it would close this one.
        main.removeCallbacks(stopNow);
        finishing = false;
        while (pending.length() > 0) pending.remove(0);
        dayOver();
        l.heedFinish = true;
        if ("lift".equals(kind)) { TodayStore.Session ts = TodayStore.read(this); l.day = ts != null ? ts.date : TodayStore.today(); TodayStore.sessionDay = l.day; }
        else l.day = TodayStore.today();
        l.kcalBefore = 0; l.cutShort = false; l.liftUnsent = false; l.endTold = false; l.recovered = false; l.endedRounds = -1; l.endedRoundsOf = 0;
        long nowWall = System.currentTimeMillis();
        l.running = true; l.kind = kind; l.activity = activity; l.startedAt = startedAt > 0 && startedAt <= nowWall ? startedAt : nowWall; l.endedAt = 0; l.routeMetres = 0; l.firstRouteAt = 0; l.lastRouteAt = 0;
        l.pausedAt = 0; l.pausedMs = 0; l.unsaved = false;
        l.bpm = 0; l.bpmAt = 0; l.heardAt = l.startedAt;
        l.zones.reset();
        boolean onFoot = "cardio".equals(kind) && isOnFoot(activity, onFootPlanned);
        while (route.length() > 0) route.remove(0);
        lastRouteAt = 0; lastKeptLat = Double.NaN; lastKeptLng = Double.NaN;
        l.steps = onFoot ? 0 : -1; l.distanceM = onFoot ? 0 : -1; l.kcal = 0;
        estimatedMax = TodayStore.estimatedMax(this);
        restingBpm = TodayStore.restingBpm(this);
        changed();

        if ("cardio".equals(kind)) {
            try {
                JSONObject e = new JSONObject();
                e.put("type", "cardio-start"); e.put("activity", activity); e.put("startedAt", l.startedAt);
                PhoneLink.send(this, e);
            } catch (Exception ignored) { /* our own object */ }
        } else if ("lift".equals(kind) && !fromPhone) {
            // ITS OWN START IS ALREADY FOLLOWED (the lead's review of W8, item 2): the phone starts its session as of this
            // moment and sends that start back; after an End here it must never start a phantom workout again.
            TodayStore.followedStart(this, PhoneLink.toPhone(this, l.startedAt));
            // A WEIGHTS WORKOUT STARTED ON THE WATCH STARTS TODAY'S SESSION ON THE PHONE (his report 10 Dec 2026: it
            // did not). The phone starts it at this moment, on its own clock (the event carries the clock difference),
            // and never over a session already running or finished there.
            try {
                JSONObject e = new JSONObject();
                e.put("type", "lift-start");
                e.put("date", l.day);
                e.put("startedAt", l.startedAt);
                e.put("at", l.startedAt);
                PhoneLink.send(this, e);
            } catch (Exception ignored) { /* our own object */ }
        }
        PhoneLink.pingIfDue(this);
        keep(this);
        PtTile.refresh(this);
        record(kind, activity, onFoot);
    }

    /** Hears this workout's updates, and no longer the last one's. */
    private void listen() {
        callback = new Updates();
        exercise.setUpdateCallback(ContextCompat.getMainExecutor(this), callback);
    }

    /** The watch's own exercise, asked for and listened to. */
    private void record(String kind, String activity, boolean onFoot) {
        ExerciseType type = exerciseTypeFor(kind, activity);
        exercise = HealthServices.getClient(this).getExerciseClient();
        listen();
        Futures.addCallback(exercise.getCapabilitiesAsync(), new FutureCallback<ExerciseCapabilities>() {
            @Override public void onSuccess(ExerciseCapabilities caps) {
                Set<DataType<?, ?>> want = new HashSet<>();
                want.add(DataType.HEART_RATE_BPM);
                want.add(DataType.CALORIES_TOTAL);
                if (onFoot) { want.add(DataType.STEPS_TOTAL); want.add(DataType.DISTANCE_TOTAL); }
                if (gps) want.add(DataType.LOCATION);
                // A TYPE THIS WATCH DOES NOT LIST is asked for as a general workout: asking for its capabilities would
                // throw here, on the main thread, and take the app down (27 Nov 2026 review).
                // A run indoors is the watch's own treadmill run where it has one: its distance comes from his stride, not a route.
                ExerciseType own = LIVE.inside && type == ExerciseType.RUNNING && caps.getSupportedExerciseTypes().contains(ExerciseType.RUNNING_TREADMILL) ? ExerciseType.RUNNING_TREADMILL : type;
                ExerciseType use = caps.getSupportedExerciseTypes().contains(own) ? own : ExerciseType.WORKOUT;
                if (!caps.getSupportedExerciseTypes().contains(use)) { Log.w(TAG, "no supported exercise type"); return; }
                Set<DataType<?, ?>> supported = caps.getExerciseTypeCapabilities(use).getSupportedDataTypes();
                want.retainAll(supported);
                // The watch's GPS, for the route: only when this watch can give a location for this kind of workout.
                boolean withGps = gps && want.contains(DataType.LOCATION);
                ExerciseConfig.Builder builder = new ExerciseConfig.Builder(use)
                        .setDataTypes(want)
                        .setIsAutoPauseAndResumeEnabled(false)
                        .setIsGpsEnabled(withGps);
                // HEART RATE EVERY FIVE SECONDS WITH THE SCREEN OFF (27 Nov 2026, his first walk: "when the watch screen
                // is off ... I think that might also be happening"). Left alone, the watch holds its readings back while
                // the screen is off and hands them over in long batches, so the phone's number went blank between them.
                // This override exists for exactly this, an app showing heart rate live on another device; it costs
                // battery, so only while a workout runs, and only where the watch says it can.
                // CARDIO ONLY (27 Nov 2026, the battery): Google's own note says this costs battery; a weights session's
                // heart rate on the phone can wait for the watch's ordinary batches.
                if ("cardio".equals(kind) && caps.getSupportedBatchingModeOverrides().contains(BatchingMode.HEART_RATE_5_SECONDS)) {
                    builder.setBatchingModeOverrides(java.util.Collections.singleton(BatchingMode.HEART_RATE_5_SECONDS));
                }
                ExerciseConfig config = builder.build();
                // An exercise left running by an earlier crash makes a new start fail: end it, then start once more.
                Futures.addCallback(exercise.startExerciseAsync(config), new FutureCallback<Void>() {
                    @Override public void onSuccess(Void r) {}
                    @Override public void onFailure(@NonNull Throwable t) {
                        Log.w(TAG, "start, ending any earlier exercise and trying once more", t);
                        Futures.addCallback(exercise.endExerciseAsync(), new FutureCallback<Void>() {
                            @Override public void onSuccess(Void r) {
                                if (LIVE.running) Futures.addCallback(exercise.startExerciseAsync(config), logFailure("start again"), ContextCompat.getMainExecutor(WorkoutService.this));
                            }
                            @Override public void onFailure(@NonNull Throwable t2) { Log.w(TAG, "end before restart", t2); }
                        }, ContextCompat.getMainExecutor(WorkoutService.this));
                    }
                }, ContextCompat.getMainExecutor(WorkoutService.this));
            }
            @Override public void onFailure(@NonNull Throwable t) { Log.w(TAG, "capabilities", t); }
        }, ContextCompat.getMainExecutor(this));
    }

    /** Walk, run and bike are the watch's own kinds; anything else is a general workout, a lifting session weights. */
    private static ExerciseType exerciseTypeFor(String kind, String activity) {
        if ("lift".equals(kind)) return ExerciseType.WEIGHTLIFTING;
        // A planned session is named by the plan ("Easy jog", "Assault Bike Rounds"): read by its words.
        String a = activity == null ? "" : activity.toLowerCase(java.util.Locale.UK);
        // A bike first: "Assault Bike Sprints" is a bike, not a run (28 Nov 2026).
        if (a.matches(".*\\b(bike|cycl|spin).*")) return ExerciseType.BIKING;
        if (a.matches(".*\\b(run|jog|sprint).*")) return ExerciseType.RUNNING;
        if (a.matches(".*\\b(walk|hik).*")) return ExerciseType.WALKING;
        if (a.matches(".*\\b(row|rowing|erg).*")) return ExerciseType.ROWING_MACHINE;
        return ExerciseType.WORKOUT;
    }

    /** One workout's updates: an earlier one's last words never count in the next (23 Dec 2026). */
    private Updates callback;

    private final class Updates implements ExerciseUpdateCallback {
        @Override public void onExerciseUpdateReceived(@NonNull ExerciseUpdate update) {
            if (this != callback || (!LIVE.running && !finishing)) return;
            if (!finishing && update.getExerciseStateInfo().getState().isEnded()) { onEndedByTheWatch(); return; }
            DataPointContainer m = update.getLatestMetrics();
            Instant boot = Instant.ofEpochMilli(System.currentTimeMillis() - SystemClock.elapsedRealtime());
            List<SampleDataPoint<Double>> hr = m.getData(DataType.HEART_RATE_BPM);
            for (SampleDataPoint<Double> p : hr) onHeartRate((int) Math.round(p.getValue()), p.getTimeInstant(boot).toEpochMilli());
            List<SampleDataPoint<LocationData>> where = m.getData(DataType.LOCATION);
            for (SampleDataPoint<LocationData> p : where) onLocation(p.getValue(), p.getTimeInstant(boot).toEpochMilli());
            CumulativeDataPoint<Long> steps = m.getData(DataType.STEPS_TOTAL);
            if (steps != null && LIVE.steps >= 0) LIVE.steps = steps.getTotal();
            CumulativeDataPoint<Double> distance = m.getData(DataType.DISTANCE_TOTAL);
            if (distance != null && LIVE.distanceM >= 0) LIVE.distanceM = distance.getTotal();
            CumulativeDataPoint<Double> kcal = m.getData(DataType.CALORIES_TOTAL);
            if (kcal != null) LIVE.kcal = LIVE.kcalBefore + kcal.getTotal();
            LIVE.heardAt = System.currentTimeMillis();
            sendBatch(finishing);
            sendRoute(finishing);
            if (LIVE.running && SystemClock.elapsedRealtime() - keptAt >= KEEP_EVERY_MS) keep(WorkoutService.this);
            changed();
            // THE WATCH'S LAST READINGS ARRIVE AFTER END (27 Nov 2026, the cardio tail): it hands over what it still
            // held with the ended update, so the service listens until then and sends them, calories included.
            if (finishing && update.getExerciseStateInfo().getState().isEnded()) { main.removeCallbacks(stopNow); stopNow.run(); return; }
            if (LIVE.endedAt > 0) saveWaited(); // the timer sleeps with the watch; a reading wakes it
            else endIdle(WorkoutService.this);
        }
        @Override public void onLapSummaryReceived(@NonNull ExerciseLapSummary summary) {}
        @Override public void onRegistered() {}
        @Override public void onRegistrationFailed(@NonNull Throwable t) { Log.w(TAG, "registration", t); }
        @Override public void onAvailabilityChanged(@NonNull DataType<?, ?> type, @NonNull Availability availability) {}
    }

    /**
     * THE WATCH SAYS IT HAS ENDED AND HE HAS NOT (another app's workout took over, or a permission went): asked, since the
     * last workout's own end can arrive now, and only a real one ends cardio, where it stopped, to save.
     */
    private void onEndedByTheWatch() {
        if (exercise == null || !"cardio".equals(LIVE.kind)) return;
        Futures.addCallback(exercise.getCurrentExerciseInfoAsync(), new FutureCallback<androidx.health.services.client.data.ExerciseInfo>() {
            @Override public void onSuccess(androidx.health.services.client.data.ExerciseInfo info) {
                if (info == null || ours(info) || !LIVE.running || finishing) return;
                buzz(WorkoutService.this, IntervalFlow.pattern("end"));
                lost();
            }
            @Override public void onFailure(@NonNull Throwable t) { Log.w(TAG, "ended by the watch", t); }
        }, ContextCompat.getMainExecutor(this));
    }

    private void onHeartRate(int bpm, long at) {
        if (bpm < 30 || bpm > 230) return; // the phone's own believable range (heart-series.ts)
        Live l = LIVE;
        if (l.endedAt > 0 && at > l.endedAt) return; // after End: not part of the workout
        // A reading taken while paused counts for nothing: no zone time, no average, not sent (B11). The live number on
        // the Paused screen still moves (the lead's review: a frozen heart rate read as broken).
        boolean counted = l.zones.reading(bpm, Zones.zoneOf(bpm, estimatedMax, restingBpm), at);
        if (at >= l.bpmAt) { l.bpm = bpm; l.bpmAt = at; }
        if (!counted) return;
        pending.put(new JSONArray().put(at).put(bpm));
    }

    // ---------------------------------------------------------------- the route (his ruling 28 Nov 2026, "Save the route")

    /** A route this long or longer is a walk's, not GPS jitter at a door or indoors. */
    static final double REAL_ROUTE_MIN_M = 200;

    /**
     * THE ROUTE'S OWN LENGTH, OR -1 (the lead's second review, 28 Nov 2026): only a real route is a distance. At least
     * 200 m along the kept points, and the points spanning at least half the workout so far, so a fix caught at the
     * door, or jitter indoors, is never sent as a distance. Health Services' DISTANCE_TOTAL is not this.
     */
    static long realRouteMetres(Live l, long now) {
        long upTo = l.endedAt > 0 ? l.endedAt : now;
        long elapsed = upTo - l.startedAt;
        if (l.routeMetres < REAL_ROUTE_MIN_M || l.firstRouteAt == 0 || elapsed <= 0) return -1;
        return (l.lastRouteAt - l.firstRouteAt) * 2 >= elapsed ? Math.round(l.routeMetres) : -1;
    }

    /** GPS on for this workout: on foot, with his permission. */
    private boolean gps;
    /** Points not yet sent: [ms, lat, lng]. */
    private final JSONArray route = new JSONArray();
    private long lastRouteAt;
    private double lastKeptLat = Double.NaN, lastKeptLng = Double.NaN;
    /** A point is kept once he has moved this far from the last one kept: GPS jitter standing still is not a route. */
    static final double ROUTE_STEP_M = 5;
    /** How often the route goes to the phone: every half minute, and once more at the end. */
    static final long ROUTE_EVERY_MS = 30_000;

    /** Walk, jog, run and hike are on foot, by name (the watch's own Walk and Run included); a planned session says so itself. */
    static boolean isOnFoot(String activity, boolean plannedOnFoot) {
        if (plannedOnFoot) return true;
        String a = activity == null ? "" : activity.toLowerCase(java.util.Locale.UK);
        // Never "sprint" alone: "Assault Bike Sprints" is not on foot.
        return a.matches(".*\\b(walk|run|jog|hik).*");
    }

    private boolean locationAllowed() {
        return checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }

    private void onLocation(LocationData d, long at) {
        if (d == null || LIVE.endedAt > 0 && at > LIVE.endedAt) return;
        double lat = d.getLatitude(), lng = d.getLongitude();
        if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat == 0 && lng == 0)) return;
        if (!Double.isNaN(lastKeptLat) && metres(lastKeptLat, lastKeptLng, lat, lng) < ROUTE_STEP_M) return;
        if (!Double.isNaN(lastKeptLat)) LIVE.routeMetres += metres(lastKeptLat, lastKeptLng, lat, lng);
        if (LIVE.firstRouteAt == 0) LIVE.firstRouteAt = at;
        LIVE.lastRouteAt = at;
        lastKeptLat = lat; lastKeptLng = lng;
        try { route.put(new JSONArray().put(at).put(round5(lat)).put(round5(lng))); } catch (Exception ignored) { /* a number that will not go in is skipped */ }
    }

    static double round5(double v) { return Math.round(v * 100_000d) / 100_000d; }

    /** Metres between two points (haversine): the phone's metresBetween. */
    static double metres(double lat1, double lng1, double lat2, double lng2) {
        double r = Math.PI / 180, dLat = (lat2 - lat1) * r, dLng = (lng2 - lng1) * r;
        double h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
    }

    /** The route's new points go to the phone every half minute, and all that is left at the end. */
    private void sendRoute(boolean force) {
        long now = SystemClock.elapsedRealtime();
        if (route.length() == 0 || (!force && now - lastRouteAt < ROUTE_EVERY_MS)) return;
        lastRouteAt = now;
        try {
            JSONObject e = new JSONObject();
            e.put("type", "route");
            e.put("activity", LIVE.activity);
            e.put("startedAt", LIVE.startedAt);
            e.put("date", LIVE.day == null ? TodayStore.today() : LIVE.day);
            e.put("points", new JSONArray(route.toString()));
            PhoneLink.send(this, e);
        } catch (Exception ignored) { /* our own object */ }
        while (route.length() > 0) route.remove(0);
    }

    /** Heart rate goes to the phone every few seconds, as one event. */
    private void sendBatch(boolean force) {
        long now = SystemClock.elapsedRealtime();
        // The last message goes even with no new readings: it carries the workout's final calories.
        if ((pending.length() == 0 && !(force && finishing)) || (!force && now - lastBatchAt < (PhoneLink.away ? BATCH_AWAY_MS : appVisible ? BATCH_VISIBLE_MS : BATCH_HIDDEN_MS))) return;
        lastBatchAt = now;
        try {
            JSONObject e = new JSONObject();
            e.put("type", "hr");
            // WHAT THE WORKOUT HAS COUNTED SO FAR rides with its heart rate (27 Nov 2026, his "didn't log any calories"):
            // a session ended on the phone, never on the watch, still has the watch's calories.
            e.put("kind", LIVE.kind);
            e.put("activity", LIVE.activity);
            e.put("startedAt", LIVE.startedAt);
            e.put("date", LIVE.day == null ? TodayStore.today() : LIVE.day);
            if (LIVE.kcal > 0) e.put("kcal", Math.round(LIVE.kcal));
            // ITS STEPS AND DISTANCE TOO (his report 28 Nov 2026, "The watch and phone steps disagree"): the phone's card
            // shows the watch's count while it runs, and End on the phone keeps it, never the phone's own sensor.
            if (LIVE.steps > 0) e.put("steps", LIVE.steps);
            if (LIVE.distanceM > 0) e.put("distanceM", Math.round(LIVE.distanceM));
            // Stamped with the watch's own time, so the phone knows WHEN this count was (never one sent after End).
            e.put("at", System.currentTimeMillis());
            // The GPS route's own length, only when it is a real route: the one distance the phone prefers.
            long routeM = realRouteMetres(LIVE, System.currentTimeMillis());
            if (routeM > 0) e.put("routeM", routeM);
            if (finishing) e.put("final", true); // the workout's last count: the phone saves it at once
            e.put("samples", new JSONArray(pending.toString()));
            PhoneLink.send(this, e);
        } catch (Exception ignored) { /* our own object */ }
        while (pending.length() > 0) pending.remove(0);
    }

    /** Between End and the watch's ended update: still listening for the readings it held back. */
    private boolean finishing;
    /** Stop listening and close the service: on the ended update, or after a few seconds if it never comes. */
    private final Runnable stopNow = () -> {
        finishing = false;
        if (exercise != null && callback != null) exercise.clearUpdateCallbackAsync(callback);
        exercise = null; callback = null;
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    };
    private static final long LAST_READINGS_WAIT_MS = 8_000;

    private void finish() { finish(false); }

    /** ...`stillHere`: it ends by itself, with him still on its screens. */
    private void finish(boolean stillHere) {
        if (finishing) return;
        Live l = LIVE;
        if (l.running) {
            if (l.endedAt == 0) l.endedAt = System.currentTimeMillis();
            if (l.pausedAt > 0) { l.pausedMs += Math.max(0, l.endedAt - l.pausedAt); l.pausedAt = 0; }
            close(this, stillHere);
        }
        letGo();
    }

    /** What an ended workout still holds here is let go: its last readings sent, its buzzes and locks, the watch's own exercise. */
    private void letGo() {
        if (finishing || LIVE.running) return;
        for (Runnable r : programBuzzes) main.removeCallbacks(r);
        programBuzzes.clear();
        // A hold running at End goes with the workout (the lead's review S9).
        for (Runnable r : holdBuzzes) main.removeCallbacks(r);
        holdBuzzes.clear();
        if (holdLock != null && holdLock.isHeld()) holdLock.release();
        main.removeCallbacks(saveWait);
        main.removeCallbacks(warnBuzz);
        main.removeCallbacks(endBuzz);
        releaseRestLock();
        if (callback != null) {
            sendBatch(true);
            sendRoute(true);
            finishing = true;
            Futures.addCallback(exercise.endExerciseAsync(), logFailure("end"), ContextCompat.getMainExecutor(this));
            main.postDelayed(stopNow, LAST_READINGS_WAIT_MS);
            return;
        }
        // Never heard from here (the app was closed mid-workout, or another person's): the watch's exercise ends all the same.
        if (exercise != null) Futures.addCallback(exercise.endExerciseAsync(), logFailure("end"), ContextCompat.getMainExecutor(this));
        else stopStray(this);
        stopNow.run();
    }

    /** The zone that held the most time, a tie to the lower (the phone's mostlyZone), or 0 under half a minute. */
    static int mostlyZone() {
        Live l = LIVE;
        // The last reading counts up to the end (or now), as every reading counts up to the next one.
        return l.zones.mostly(l.endedAt > 0 ? l.endedAt : System.currentTimeMillis());
    }

    private <T> FutureCallback<T> logFailure(String what) {
        return new FutureCallback<T>() {
            @Override public void onSuccess(T r) {}
            @Override public void onFailure(@NonNull Throwable t) { Log.w(TAG, what, t); }
        };
    }

    private void changed() {
        Runnable r = onChange;
        // Not on this service's own handler: one that ends now clears it, and the screen would never hear of the end.
        if (r != null) new Handler(Looper.getMainLooper()).post(r);
    }

    /**
     * EVERY EXIT LETS THE CPU GO (the battery audit, 4 Dec 2026): stopped, killed or crashed out, no buzz is left queued
     * and neither wake lock is held. Each lock also carries a timeout, so even a path that never reaches here cannot hold
     * it past its own countdown.
     */
    @Override public void onDestroy() {
        main.removeCallbacksAndMessages(null);
        programBuzzes.clear();
        holdBuzzes.clear();
        releaseRestLock();
        if (holdLock != null && holdLock.isHeld()) holdLock.release();
        if (up == this) up = null;
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
