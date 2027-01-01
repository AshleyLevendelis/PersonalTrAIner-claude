package uk.co.personaltrainerapp.wear;

import android.Manifest;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.Toast;
import android.widget.ScrollView;
import android.widget.TextView;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.wear.ambient.AmbientLifecycleObserver;

import org.json.JSONArray;
import org.json.JSONObject;

import java.lang.ref.WeakReference;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * THE WATCH'S SCREENS (his "Build A", 31 Dec 2026, docs/plans/watch-edge-button.md): black, a ring that shows progress, and
 * the one main action on the curved button at the foot of the glass, always in the same place. Plain views placed by the
 * design's own coordinates (a 480-unit round face, scaled to the screen), one screen at a time:
 *
 *  HOME          the day, the session's name, its lifts and length; Start workout. Cardio and Timers are the side keys.
 *  LOG           heart rate, the lift's name, "Set 3 of 4", weight × reps side by side, the set before; Log set. A build-up
 *                row is the same screen with All and Skip. Tap the name for the list (any order, Undo, End workout).
 *  EDIT          one number: − / + (held, they repeat) or the bezel, the other number a tap away, and Log set.
 *  REST          the countdown, what comes next (a new lift by name), −15 / +15, Skip rest or Start lift; at 0:00 straight
 *                on. After a lift's last set it asks how that felt first. After the last of all: Finish workout.
 *  SUMMARY       time, sets and lifts, kilograms lifted; Save.
 *  CARDIO_START  the activity (bezel or tap switches it); Start.
 *  CARDIO        the clock, heart rate in its zone, distance; Pause.  PAUSED  Resume, or Hold to end.  CARDIO_DONE  Save.
 *
 * Kept from before (his earlier rulings): one tap logs a set and starts its rest; a set is changed on the watch; the rest
 * buzzes from the service with the screen off; every set goes to the phone as it is logged. The decisions are LiftFlow's,
 * which test:watch-flow runs; test:watch-real runs and draws these screens.
 */
public class MainActivity extends ComponentActivity {
    private static WeakReference<MainActivity> open = new WeakReference<>(null);
    /** A note from the phone came while the screen was away: drawn at the next look. */
    private boolean missedNote;
    /**
     * ON SCREEN NOW: true from onResume to onPause. `open` outlives onPause (a stopped screen is still redrawn), so a
     * workout is only ever started from here while this is true (the lead's re-review of W8, item 1: a foreground start
     * from a stopped screen is refused by Android and crashed the app; the listener's notification wakes it instead).
     */
    private boolean visible;

    /** Today's session changed on the phone: redraw the home or lift screen if it is showing. */
    static void refreshIfOpen() {
        MainActivity a = open.get();
        // THE LIFT SCREENS FOLLOW THE PHONE (27 Nov 2026, his gym report): a set or a swap on the phone must not leave the
        // watch naming another exercise. An edit and the list are left as they are; a rest is redrawn, its clock untouched.
        if (a != null) a.runOnUiThread(() -> {
            // OFF SCREEN: nothing is redrawn (it set a hidden screen ticking, 23 Dec 2026); the next look draws it as it is.
            if (!a.visible) { a.missedNote = true; return; }
            // TODAY'S SESSION STARTED ON THE PHONE (his report 13 Dec 2026): the workout starts here, on the session.
            if (a.followPhoneStart()) { a.onPhoneTimer(); a.refreshBack(); return; }
            if (a.circuitOpen && a.screen == Screen.HOME && a.circuitToday() != null) a.showCircuit(a.circuitToday());
            else if (a.screen == Screen.HOME || (a.screen == Screen.CARDIO_START && a.cardioIsHome && !a.choosing())) a.showHome();
            // A REST THE PHONE STARTED (a set logged there, 10 Dec 2026) shows here as a rest.
            else if (a.screen == Screen.LOG && a.resting()) a.showRest();
            else if (a.screen == Screen.LOG) a.showLift();
            // A SWAP OR REMOVAL ON THE PHONE (his live session 4 Dec 2026): the list shows the phone's day as it is now, and
            // an exercise being changed that the phone no longer has is left, said, never logged under its old name.
            else if (a.screen == Screen.LIST) a.showList();
            // ...and a hold for an exercise the phone no longer has stops, said, never logged under its old name (S7).
            else if (a.screen == Screen.HOLD && WorkoutService.LIVE.holdId != null && a.holdExercise() == null) { WorkoutService.hold(a, 0, 0, false); a.toast("That exercise changed on your phone"); a.showLift(); }
            else if (a.screen == Screen.EDIT && a.editing != null) a.editFollowsPhone();
            // ...and the rest's "what comes next" takes the phone's next set as it arrives (the nudged weight, the
            // copied reps: his 1 Dec report), the clock running on in the workout service.
            else if (a.screen == Screen.REST && a.resting()) a.showRest();
            // THE PHONE IS BACK IN REACH (it just sent this): an End that waited on the watch now says it reached the phone.
            else if (a.screen == Screen.SENT && a.savedSent) a.main.postDelayed(() -> { if (a.screen == Screen.SENT) a.drawSaved(); }, 1_500);
            // THE PHONE'S TIMER (his report, 1 Dec 2026): shown when it starts, followed while it runs, gone when it ends.
            a.onPhoneTimer();
            // A plan that arrived can change where Back goes (the cardio start was the home, and is not now).
            a.refreshBack();
        });
    }

    /** He is on the weights session's screens (`now`: and looking at them), so a session that ends by itself can be gone on with. */
    static boolean onSession(boolean now) {
        MainActivity a = open.get();
        if (a == null || now && !a.visible) return false;
        switch (a.screen) {
            case SUMMARY: case LIST: case LOG: case EDIT: case REST: case HOLD: case HOME: case LIFT_OPEN: return true;
            default: return false;
        }
    }

    private enum Screen { HOME, LOG, EDIT, REST, SUMMARY, LIST, CARDIO_START, CARDIO, PAUSED, CARDIO_DONE, EFFORT, SENT, TIMER, TIMERS, SETUP, HOLD, LIFT_OPEN }
    private Screen screen = Screen.HOME;
    private final Handler main = new Handler(Looper.getMainLooper());

    private FaceView face;
    private TouchLayout content;
    private FrameLayout root;
    /** The screen being drawn: placed by the design's coordinates. A list (and the running timer) is a column instead. */
    private FrameLayout glass;
    private LinearLayout stage;
    private ScrollView scroll;
    private LinearLayout ambientView;
    private Line ambientTop, ambientClock, ambientRest, ambientLoad;
    /** Design units to pixels: the face is 480 units across. */
    private float unit = 1f;

    private static final int FG = WatchStyle.FG;
    private static final int MINT = WatchStyle.MINT;
    private static final int MUTED = WatchStyle.MUTED;
    private static final int LABEL = WatchStyle.LABEL;
    private static final int NUM = WatchStyle.NUM;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getOnBackPressedDispatcher().addCallback(this, back);
        android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
        unit = Math.min(dm.widthPixels, dm.heightPixels) / 480f;
        root = new FrameLayout(this);
        face = new FaceView(this);
        root.addView(face, match());
        content = new TouchLayout(this);
        root.addView(content, match());
        ambientView = new LinearLayout(this);
        ambientView.setOrientation(LinearLayout.VERTICAL);
        ambientView.setGravity(Gravity.CENTER);
        // AMBIENT (W-C 8): grey on black, no fills (burn-in): what it is or when the rest ends, the time of day, what comes next.
        ambientTop = new Line(this, unit, 40).add("", WatchStyle.AMBIENT, 28, WatchStyle.medium(this)).max(360);
        ambientClock = new Line(this, unit, 128).add("", WatchStyle.AMBIENT_BIG, 118, WatchStyle.medium(this));
        ambientRest = new Line(this, unit, 42).add("", WatchStyle.AMBIENT, 30, WatchStyle.medium(this)).max(390);
        ambientLoad = new Line(this, unit, 42).add("", WatchStyle.AMBIENT_BIG, 34, WatchStyle.medium(this)).max(360);
        ambientView.addView(ambientTop, wide());
        ambientView.addView(ambientClock, wide());
        ambientView.addView(ambientRest, wide());
        ambientView.addView(ambientLoad, wide());
        ambientView.setVisibility(View.GONE);
        root.addView(ambientView, match());
        root.setBackgroundColor(WatchStyle.GROUND);
        setContentView(root);
        // A WORKOUT THE APP WAS CLOSED ON comes back; with none, nothing of the app's is left recording (23 Dec 2026).
        WorkoutService.endIdle(this);
        if (!WorkoutService.LIVE.running) WorkoutService.stopStray(this);
        askPermissions();
        // AFTER A WIPE, A REINSTALL OR A RE-PAIR the watch holds no timer note, and the phone would not re-send one it
        // thinks the watch already has (the lead's review N5 gap): ask, and the phone always answers.
        PhoneLink.askTimer(this);
    }

    @Override
    protected void onResume() {
        super.onResume();
        WorkoutService.appVisible = true;
        visible = true;
        // THE CLOCKS (10 Dec 2026, WatchSync rule 1): measured again when the last measurement is getting old.
        PhoneLink.pingIfDue(this);
        open = new WeakReference<>(this);
        WorkoutService.setOnChange(this::onLive);
        PhoneLink.flush(this);
        // A SESSION STARTED ON THE PHONE while the watch app was away (his report 13 Dec 2026): started here as of it, and
        // its lift screen is the one shown (the lead's review of W8, item 4: the start is asynchronous, so "running" is
        // still false below and the home or timer drew over it).
        boolean was = WorkoutService.LIVE.running;
        WorkoutService.endIdle(this);
        // OPENED ON ANOTHER DAY than the session that ended by itself, just now by the line above or hours ago: it is over.
        if (!WorkoutService.LIVE.running && WorkoutService.LIVE.byItself && !TodayStore.today().equals(WorkoutService.LIVE.day) && (was || TodayStore.day().equals(TodayStore.today()))) {
            WorkoutService.dayOver(this);
            if (screen == Screen.SUMMARY || screen == Screen.LIST) screen = Screen.HOME;
        }
        boolean recovered = WorkoutService.LIVE.recovered;
        WorkoutService.pickUp(this);
        WorkoutService.Live l = WorkoutService.LIVE;
        if (l.liftUnsent && !TodayStore.today().equals(l.day)) WorkoutService.tellLiftEnd(this); // an earlier day's, ended by itself: told, not asked about
        boolean followed = followPhoneStart();
        if (followed) {
            // drawn by followPhoneStart
        } else if (recovered && l.running && "lift".equals(l.kind)) {
            showHome(); // the workout in progress, one tap back in
        } else if (l.liftUnsent && screen != Screen.SUMMARY && screen != Screen.LIST && summedUp != l.endedAt) {
            showSummary(); // it ended by itself after an hour and a half: here it is to save
        } else if (l.byItself && !l.running && screen == Screen.LOG) {
            showLift(); // going on with it: the next set takes it up again
        } else if (l.running) {
            if ("lift".equals(l.kind)) {
                if (resting()) { if (l.restEndsAt > SystemClock.elapsedRealtime()) showRest(); else endRest(); }
                else if (l.endedAt > 0) showSummary();
                // A HOLD RUNNING picks up where its clock says, on a fresh screen too (the lead's review S8); a hold
                // stopped with one side held keeps asking.
                else if (l.holdId != null) { if (screen == Screen.HOLD) { main.removeCallbacks(holdTicker); holdTicker.run(); } else drawHold(); }
                else if (screen != Screen.EDIT && screen != Screen.LIST && screen != Screen.SETUP && screen != Screen.HOLD) showLift();
            } else if (WorkoutService.paused()) showPaused(); else showCardio();
        } else if (l.unsaved && "cardio".equals(l.kind) && screen != Screen.CARDIO_DONE && screen != Screen.EFFORT && screen != Screen.SETUP) {
            // ENDED, NOT YET SAVED (his report 13 Dec 2026): back on its Save screen, never the home.
            showCardioDone();
        } else if (screen != Screen.CARDIO_DONE && screen != Screen.EFFORT && screen != Screen.SUMMARY && screen != Screen.SENT && screen != Screen.SETUP && screen != Screen.TIMER && !(screen == Screen.CARDIO_START && !cardioIsHome) && !(screen == Screen.HOME && circuitOpen)) {
            // A TIMER RUNNING (his report 13 Dec 2026): the app opens on it, never the home it would have to be found from.
            if (PhoneTimer.reopenOn(TodayStore.readTimer(this), PhoneLink.phoneNow(this))) showTimer(); else showHome();
        }
        onPhoneTimer();
        // OPENED FROM A TILE (W-C 4): the timer tile opens the running timer, or the Timers list; the today tile Home.
        String opened = getIntent() == null ? null : getIntent().getStringExtra("open");
        if (opened != null) {
            getIntent().removeExtra("open");
            if ("timers".equals(opened) && !WorkoutService.LIVE.running && !WorkoutService.LIVE.unsaved) {
                if (PhoneTimer.live(TodayStore.readTimer(this))) showTimer(); else showTimers();
            }
        }
        if (missedNote) { missedNote = false; refreshIfOpen(); }
        applyKeepOn(); // a screen not redrawn above (Edit, a list, setup) asks again too
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
    }

    @Override
    protected void onPause() {
        super.onPause();
        WorkoutService.appVisible = false;
        visible = false;
        WorkoutService.setOnChange(null);
        // OFF SCREEN: nothing of ours keeps it on or redraws it (his "make sure it doesn't drain the battery", 4 Dec 2026).
        // onResume draws the screen again, which restarts its own ticker.
        keepOn(0);
        stopTimers();
    }

    /**
     * BACK STEPS BACK A SCREEN, never out of a workout (27 Nov 2026 review; LiftFlow.backTarget says where). Through the
     * Back dispatcher: the watch targets Android 16, where the system no longer calls onBackPressed, so the old override
     * never ran and Back closed the app from every screen (his watch report, 29 Nov 2026). Only Home leaves the callback
     * off, so Wear OS closes the app there as it expects. Swipe-to-close is off in the theme; the swipe is a Back.
     */
    private final OnBackPressedCallback back = new OnBackPressedCallback(true) {
        @Override public void handleOnBackPressed() { stepBack(); }
    };

    private String backTargetHere() {
        TodayStore.Session s = TodayStore.read(this);
        // A home of its own to go back to: today's lifting, his circuit, or a workout in progress.
        if (screen == Screen.LIFT_OPEN) return "CARDIO_START";
        if (screen == Screen.HOME && circuitOpen && s != null && !s.exercises.isEmpty()) return "HOME";
        boolean home = s != null && (!s.exercises.isEmpty() || s.circuitKey != null) || WorkoutService.LIVE.running;
        return LiftFlow.backTarget(screen.name(), home, resting());
    }

    /** Back is ours on every screen but the home (LiftFlow.backTarget's "exit"): set on every screen and when a plan arrives. */
    private void refreshBack() { back.setEnabled(!"exit".equals(backTargetHere())); }

    private void stepBack() {
        // Off the phone's timer: back where he was, and not shown again until the phone starts or changes it.
        if (screen == Screen.TIMER) { leaveTimer(); return; }
        if (screen == Screen.SETUP) { showTimers(); return; }
        if (screen == Screen.HOLD) { holdOneSide = 0; WorkoutService.hold(this, 0, 0, false); showLog(); return; }
        switch (backTargetHere()) {
            case "LOG": showLog(); return;
            case "LIFT": showLift(); return;
            case "REST": showRest(); return;
            case "CARDIO_DONE": showCardioDone(); return;
            case "CARDIO_START": showCardioStart(); return;
            case "stay": toast("Save it, or tap Discard"); return;
            case "exit": back.setEnabled(false); getOnBackPressedDispatcher().onBackPressed(); return;
            default: showHome();
        }
    }

    /** Today's exercises as the phone last sent them (empty with none). */
    private java.util.List<TodayStore.Exercise> todayExercises() {
        TodayStore.Session s = TodayStore.read(this);
        return s == null ? new java.util.ArrayList<>() : s.exercises;
    }

    private boolean hasLifting() {
        TodayStore.Session s = TodayStore.read(this);
        return s != null && !s.exercises.isEmpty();
    }

    private void onLive() {
        WorkoutService.Live l = WorkoutService.LIVE;
        // CARDIO ENDED BY ITSELF (the watch stopped recording it, or it was ended elsewhere): its Save screen, never a dead clock.
        if (!l.running && l.unsaved && "cardio".equals(l.kind) && (screen == Screen.CARDIO || screen == Screen.PAUSED || screen == Screen.HOME)) { showCardioDone(); return; }
        // ...and a weights workout that ended by itself, its summary to save; one ended from the phone (finished there, signed
        // out, another person's) leaves the home as it now is, never "Continue" on something over (23 Dec 2026).
        boolean inIt = screen == Screen.HOME && homeClock != null || screen == Screen.LOG || screen == Screen.EDIT || screen == Screen.REST
                || screen == Screen.HOLD || screen == Screen.LIFT_OPEN || screen == Screen.CARDIO || screen == Screen.PAUSED;
        if (!l.running && l.startedAt > 0 && inIt) {
            if (l.liftUnsent && summedUp != l.endedAt) showSummary(); else if (!l.byItself || screen == Screen.HOME) showHome();
            return;
        }
        // A rest that ran out while another screen was up still ends on the next set.
        if (screen == Screen.REST && resting() && WorkoutService.LIVE.restEndsAt <= SystemClock.elapsedRealtime()) { endRest(); return; }
        redrawLive();
    }

    private TextView said;

    /**
     * SAID OVER THE SCREEN, WHOLE (23 Dec 2026): Android's own pop-up shows two lines at most, which cut "Heart rate is off
     * ... Switch it on" before it said where. The same few seconds, longer for a long one, and touches go through it.
     */
    private void toast(String words) {
        if (!visible) { Toast.makeText(this, words, Toast.LENGTH_LONG).show(); return; }
        if (said != null) root.removeView(said);
        final TextView t = said = new TextView(this);
        t.setText(words);
        t.setTextSize(TypedValue.COMPLEX_UNIT_PX, 26 * unit * textScale());
        t.setTypeface(semibold());
        t.setTextColor(FG);
        t.setGravity(Gravity.CENTER);
        t.setBackground(WatchStyle.outlinePill(u(40), 1.5f * unit, WatchStyle.CARD));
        t.setPadding(u(28), u(20), u(28), u(20));
        t.setElevation(u(24));
        t.setHyphenationFrequency(android.text.Layout.HYPHENATION_FREQUENCY_NONE);
        t.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER);
        t.setMaxWidth(u(400));
        root.addView(t, lp);
        t.postDelayed(() -> { root.removeView(t); if (said == t) said = null; }, Math.max(3_500, 65L * words.length()));
    }

    private float textScale() { return Math.max(1f, getResources().getConfiguration().fontScale); }

    // ---------------------------------------------------------------- AMBIENT: the time, when the rest ends, and cardio's time moving

    private boolean ambientOn, inAmbient;

    private AmbientLifecycleObserver ambient;

    private AmbientLifecycleObserver newAmbient() { return androidx.wear.ambient.AmbientLifecycleObserverKt.AmbientLifecycleObserver(this, new AmbientLifecycleObserver.AmbientLifecycleCallback() {
        @Override public void onEnterAmbient(@NonNull AmbientLifecycleObserver.AmbientDetails details) { ambient(true); }
        @Override public void onUpdateAmbient() { drawAmbient(); }
        @Override public void onExitAmbient() { ambient(false); }
    }); }

    /** Ambient only while a workout runs: a screen left on Home goes back to the watch face as any app does. */
    private void ambientWhileRunning() {
        boolean want = WorkoutService.LIVE.running || (screen == Screen.TIMER && PhoneTimer.live(TodayStore.readTimer(this)));
        if (want == ambientOn) return;
        if (!want && inAmbient) return; // let go once the wrist is up again, or the way out of ambient is never heard
        ambientOn = want;
        if (want) { ambient = newAmbient(); getLifecycle().addObserver(ambient); return; }
        // LET GO, not only unhooked (23 Dec 2026): the observer told that its screen has gone, or the watch keeps this app in
        // ambient after the workout, and a second workout asked for it twice.
        getLifecycle().removeObserver(ambient);
        ambient.onPause(this); ambient.onStop(this); ambient.onDestroy(this);
        ambient = null;
    }

    private void ambient(boolean on) {
        inAmbient = on;
        // In ambient the app is not being looked at: heart rate to the phone every 10 s, not every second.
        WorkoutService.appVisible = !on;
        applyKeepOn();
        face.ambient(on);
        content.setVisibility(on ? View.INVISIBLE : View.VISIBLE);
        ambientView.setVisibility(on ? View.VISIBLE : View.GONE);
        if (on) drawAmbient();
        else if (screen == Screen.REST && resting() && WorkoutService.LIVE.restEndsAt <= SystemClock.elapsedRealtime()) endRest();
        else { redrawLive(); resumeTickers(); }
    }

    /**
     * THE TICKERS STOP IN AMBIENT (the battery audit, 4 Dec 2026): ambient redraws once a minute through onUpdateAmbient,
     * and a 200-500 ms ticker drawing the ambient view in between kept the watch busy for nothing. Back on, the screen's
     * own ticker starts again here.
     */
    private void resumeTickers() {
        if (screen == Screen.TIMER) { main.removeCallbacks(timerTicker); timerTicker.run(); }
        else if (screen == Screen.HOLD) { main.removeCallbacks(holdTicker); holdTicker.run(); }
        else if (screen == Screen.CARDIO || screen == Screen.PAUSED || screen == Screen.REST || screen == Screen.LOG || (screen == Screen.HOME && homeClock != null)) tick();
    }

    // ---------------------------------------------------------------- KEEP THE SCREEN ON while it is used (LiftFlow.keepOnFor)

    private long lastActivityAt = SystemClock.elapsedRealtime();
    private boolean keptOn;
    private final Handler keepOnTimeout = new Handler(Looper.getMainLooper());
    private final Runnable keepOnCheck = this::applyKeepOn;

    /** A touch, a bezel turn or a new screen: he is using it. */
    private void used() { lastActivityAt = SystemClock.elapsedRealtime(); applyKeepOn(); }

    private void applyKeepOn() {
        WorkoutService.Live l = WorkoutService.LIVE;
        long ms = LiftFlow.keepOnFor(screen.name(), l.running, resting(), l.holdId != null && holdOneSide == 0,
                screen == Screen.TIMER && PhoneTimer.counting(TodayStore.readTimer(this), PhoneLink.phoneNow(this), SystemClock.elapsedRealtime() - lastActivityAt), WorkoutService.paused(), inAmbient,
                SystemClock.elapsedRealtime() - lastActivityAt);
        keepOn(ms);
    }

    /** The window flag only (no wake lock for the screen): on for ms (-1: until the screen's countdown changes it), else off. */
    private void keepOn(long ms) {
        keepOnTimeout.removeCallbacks(keepOnCheck);
        boolean on = ms != 0;
        if (on != keptOn) {
            keptOn = on;
            if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
        // A kept-on screen asks again when its time is up, and a countdown every few seconds (it ends on its own).
        if (ms > 0) keepOnTimeout.postDelayed(keepOnCheck, ms + 50);
        else if (ms < 0) keepOnTimeout.postDelayed(keepOnCheck, 5_000);
    }

    /**
     * A SECOND TAP IS THE SAME TAP (23 Dec 2026): a double tap on Start landed on Log set and logged a set nobody did. For a
     * moment after a tap changes what is on the glass, or the screen goes on by itself, touches are let fall.
     */
    static final long SETTLE_MS = 400;
    private long settledAt;
    private boolean letFall;

    private void settle() { settledAt = SystemClock.uptimeMillis() + SETTLE_MS; }

    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        if (ev.getActionMasked() == MotionEvent.ACTION_DOWN) { used(); letFall = ev.getEventTime() < settledAt && !onDial(ev); }
        return letFall || super.dispatchTouchEvent(ev);
    }

    /** − and + on the edit screen are never let fall: a number is changed there and nothing saved, and he taps them fast. */
    private boolean onDial(MotionEvent ev) {
        float y = (ev.getY() - (root.getHeight() - u(480)) / 2f) / unit;
        return screen == Screen.EDIT && y >= DIAL_FROM && y < DIAL_TO;
    }
    private static final int DIAL_FROM = 130, DIAL_TO = 252;

    private void drawAmbient() {
        SimpleDateFormat hm = new SimpleDateFormat("HH:mm", Locale.UK);
        ambientClock.text(hm.format(new Date()));
        WorkoutService.Live l = WorkoutService.LIVE;
        long left = l.restEndsAt - SystemClock.elapsedRealtime();
        String top = "", bottom = "", load = "";
        float arc = 0;
        // Ambient redraws about once a minute: when something ends on the clock, never a count that would stand still.
        if (screen == Screen.TIMER) {
            String[] a = PhoneTimer.ambient(TodayStore.readTimer(this), PhoneLink.phoneNow(this), java.util.TimeZone.getDefault());
            top = a[0]; bottom = a[1];
        } else if ("cardio".equals(l.kind) && l.running) {
            // Cardio: the time moving under the clock (W14), in whole minutes because ambient redraws once a minute.
            top = workoutName();
            bottom = LiftFlow.ambientElapsed(WorkoutService.activeMs(), WorkoutService.paused());
        } else if ("lift".equals(l.kind) && l.running) {
            // Lifting: when the rest ends, else the lift he is on; then which set is next and its load, so a glance needs no wake.
            TodayStore.Session s = TodayStore.read(this);
            TodayStore.Exercise x = s == null ? null : nextExercise(s);
            boolean rests = resting() && left > 0;
            if (rests) arc = l.restTotalMs > 0 ? left / (float) l.restTotalMs : 0;
            if (rests) top = "Rest ends " + new SimpleDateFormat("HH:mm:ss", Locale.UK).format(new Date(System.currentTimeMillis() + left));
            else if (x != null) top = x.name;
            if (x != null) { bottom = LiftFlow.upNextSet(x, state); load = LiftFlow.upNextLoad(x, state, workKg(x), TodayStore.reps(this, x)); }
            else if (rests) bottom = LiftFlow.LAST_REST_LINE;
        }
        ambientTop.text(top);
        ambientRest.text(bottom);
        ambientLoad.text(load);
        face.ambientLeft(arc);
    }

    // ---------------------------------------------------------------- HOME

    /** The cardio screen standing in as the home (nothing to lift today): a session arriving takes its place. */
    private boolean cardioIsHome;
    /** His circuit's start screen is up (it is a kind of home). */
    private boolean circuitOpen;
    private long switchedAt;
    /** He is turning through the cardio choices right now: not taken away from under his finger. */
    private boolean choosing() { return switchedAt > 0 && SystemClock.elapsedRealtime() - switchedAt < 10_000; }

    private TodayStore.Session circuitToday() {
        TodayStore.Session s = TodayStore.read(this);
        return s != null && s.circuitKey != null ? s : null;
    }

    private void showHome() {
        TodayStore.Session s = TodayStore.read(this);
        // THE WORKOUT IN PROGRESS LEADS (23 Dec 2026): Back from a run landed on "Start run", and one tap lost the run.
        if (WorkoutService.LIVE.running) { showInProgress(s); return; }
        // ENDED AND NOT SAVED: its Save and Discard, never a home that could start over it.
        if (WorkoutService.LIVE.unsaved && "cardio".equals(WorkoutService.LIVE.kind)) { showCardioDone(); return; }
        // A CIRCUIT OF HIS TODAY AND NOTHING TO LIFT (WA1, 19 Dec 2026): its own start screen; Start runs the phone's
        // round timer at the design's numbers, named for the workout, so its end logs it there in one tap.
        if (s != null && s.exercises.isEmpty() && s.circuitKey != null) { showCircuit(s); return; }
        // NOTHING TO LIFT (a cardio day, or nothing from the phone yet): straight to cardio, with no words about the
        // phone (his "we dont need it. Clean it up", 28 Nov 2026).
        if (s == null || s.exercises.isEmpty()) { cardioIndex = 0; switchedAt = 0; showCardioStart(); cardioIsHome = true; return; }
        begin(Screen.HOME);
        int done = 0, total = 0;
        for (TodayStore.Exercise x : s.exercises) { done += TodayStore.done(this, x); total += x.sets; }
        face.segments(exerciseStates(s));
        // FINISHED ON THE PHONE (or here): done, with whatever sets were left still his to go on with.
        boolean over = done >= total || TodayStore.finishedToday(TodayStore.rawToday(this));
        boolean circuit = s.circuitKey != null;
        boolean onPhone = done < total && phoneStartFollow(false) != WatchSync.FOLLOW_NONE;
        say(circuit ? 46 : 66, 34, onPhone ? "Running on your phone" : over ? "Today" : LiftFlow.dayName(java.util.Calendar.getInstance()), onPhone ? MINT : LABEL, 28);
        if (circuit) {
            title(s.title, 80, 48, 46);
            // HIS CIRCUIT AS WELL AS THE PLAN'S SESSION (WA1): one tap to its start screen.
            TextView circ = button(s.circuitName + " ›", 60, 182, 360, 66, 28, v -> showCircuit(TodayStore.read(this)));
            content.reach(circ, 0, 174, 480, KEYS_FROM);
        } else {
            title(s.title, 108, 64, 60);
            String[] line = LiftFlow.sessionLines(s.exercises);
            say(248, 36, over ? "Session done" : line[0], FG, 30).max(300);
            if (!over) say(286, 34, line[1], LABEL, 26).max(188);
        }
        homeKeys(true);
        if (over && done > 0 && done < total) edge("Continue", false, v -> startLift());
        else if (done < total) edge(onPhone ? "Follow it here" : done > 0 ? "Continue" : "Start workout", true, v -> startLift());
        else edge("Summary", false, v -> showSummary());
    }

    /** CARDIO AND TIMERS, the two side keys. Timers are the phone's own presets, on its own clock. */
    private void homeKeys(boolean cardio) {
        if (cardio) iconKey(LEFT, R.drawable.ic_run, "Cardio", v -> showCardioStart());
        iconKey(cardio ? RIGHT : MIDDLE, R.drawable.ic_timer, "Timers", v -> showTimers());
    }

    private Line homeClock;

    /**
     * THE HOME WHILE A WORKOUT RUNS (23 Dec 2026): its name, its clock, and one tap back into it. Nothing here starts a
     * second one: a run offers no lifting, and cardio beside an open lift asks first (showLiftOpen).
     */
    private void showInProgress(TodayStore.Session s) {
        begin(Screen.HOME);
        WorkoutService.Live l = WorkoutService.LIVE;
        boolean lift = "lift".equals(l.kind);
        if (lift && s != null && !s.exercises.isEmpty()) face.segments(exerciseStates(s));
        else face.progress(0f, MINT);
        say(56, 34, WorkoutService.paused() ? "Paused" : "In progress", MINT, 28);
        String name = workoutName();
        boolean one = LiftFlow.titleLines(name)[0].isEmpty();
        title(name, 94, 56, 52);
        // A one-word name leaves room for a bigger clock.
        homeClock = one ? at(176, 80).add("", FG, 76, bold()).max(380) : at(206, 46).add("", FG, 44, bold()).max(380);
        homeKeys(lift);
        edge(lift && (s == null || nextExercise(s) == null) ? "Finish workout" : "Continue", true, v -> backToWorkout());
        redrawLive();
        tick();
    }

    /** What the workout in progress is called: the session's title, the plan's cardio by its name, or the watch's own. */
    private String workoutName() {
        WorkoutService.Live l = WorkoutService.LIVE;
        return l.display.isEmpty() ? LiftFlow.activityName(l.activity) : l.display;
    }

    /** Back into the workout in progress, wherever it is. */
    private void backToWorkout() {
        cardioNext = false;
        WorkoutService.Live l = WorkoutService.LIVE;
        if (!l.running) { showHome(); return; }
        if (!"lift".equals(l.kind)) { if (WorkoutService.paused()) showPaused(); else showCardio(); return; }
        TodayStore.Session s = TodayStore.read(this);
        if (s != null && nextExercise(s) != null) l.endedAt = 0; // back to lifting from its summary: it has not ended
        if (resting()) showRest(); else showLift();
    }

    /** What he was about to start when the open lift was found, for after it is saved. */
    private boolean cardioNext;

    /** CARDIO WITH A LIFT STILL OPEN (23 Dec 2026): finish and save the lift first, or carry on with it. Never both at once. */
    private void showLiftOpen() {
        begin(Screen.LIFT_OPEN);
        face.progress(0f, MINT);
        say(56, 34, "In progress", MINT, 28);
        title(workoutName(), 94, 52, 48);
        say(202, 36, "Finish it before your cardio?", LABEL, 26);
        TextView keep = button("Keep going", 100, 256, 280, 84, 32, v -> backToWorkout());
        content.reach(keep, 0, KEYS_FROM, 480, EDGE_FROM);
        edge("Finish workout", true, v -> { cardioNext = true; WorkoutService.rest(this, 0, 0, null, null); showSummary(); });
    }

    /**
     * HIS CIRCUIT'S START (WA1, 19 Dec 2026): its name, the design's shape, the warm-up line before Start (the timer runs
     * the stations, not the warm-up), and Start, which asks the PHONE to start its round timer for this workout (the
     * phone reads the numbers from its own record, never from the watch). Cardio and Timers stay one tap away.
     */
    private void showCircuit(TodayStore.Session s) {
        if (s == null || s.circuitKey == null) { showHome(); return; }
        begin(Screen.HOME);
        circuitOpen = true;
        refreshBack();
        face.progress(0f, MINT);
        say(50, 34, "Your circuit", LABEL, 28);
        title(s.circuitName, 86, 54, 50);
        if (!s.circuitLine.isEmpty()) say(198, 34, s.circuitLine, FG, 26).max(410);
        if (!s.circuitWarmUp.isEmpty()) say(230, 30, s.circuitWarmUp, LABEL, 24).max(400);
        homeKeys(true);
        final String key = s.circuitKey;
        edge("Start circuit", true, v -> sendTimer("start", "round", key, 0));
    }

    /** One segment per exercise: done in mint, the next one violet, the rest dark. */
    private int[] exerciseStates(TodayStore.Session s) {
        int[] out = new int[s.exercises.size()];
        TodayStore.Exercise next = nextExercise(s);
        for (int i = 0; i < out.length; i++) {
            TodayStore.Exercise x = s.exercises.get(i);
            out[i] = TodayStore.done(this, x) >= x.sets ? FaceView.DONE : next != null && next.id.equals(x.id) ? FaceView.CURRENT : FaceView.UPCOMING;
        }
        return out;
    }

    /** One segment per set of x. */
    private int[] setStates(TodayStore.Exercise x) {
        int done = TodayStore.done(this, x);
        int[] out = new int[x.sets];
        for (int i = 0; i < x.sets; i++) out[i] = i < done ? FaceView.DONE : i == done ? FaceView.CURRENT : FaceView.UPCOMING;
        return out;
    }

    // ---------------------------------------------------------------- LIFT: next exercise, log set

    /** Today's sets done, moved on from and picked, as this watch keeps them: what LiftFlow decides with. */
    private final LiftFlow.State state = new LiftFlow.State() {
        @Override public int done(TodayStore.Exercise x) { return TodayStore.done(MainActivity.this, x); }
        @Override public boolean skipped(TodayStore.Exercise x) { return TodayStore.skipped(MainActivity.this, x); }
        @Override public String chosen() { return TodayStore.chosen(MainActivity.this); }
        @Override public String now() { return TodayStore.nowId(MainActivity.this); }
        @Override public boolean warmTicked(TodayStore.Exercise x, int n) { return TodayStore.warmTicked(MainActivity.this, x, n); }
        @Override public boolean warmWaiting(TodayStore.Exercise x, int n) { return TodayStore.warmWaiting(MainActivity.this, x, n); }
        @Override public boolean warmSkipped(TodayStore.Exercise x) { return TodayStore.warmSkipped(MainActivity.this, x); }
    };

    private TodayStore.Exercise nextExercise(TodayStore.Session s) { return LiftFlow.next(s.exercises, state); }

    private TodayStore.Exercise exerciseAfter(TodayStore.Session s, TodayStore.Exercise x) { return LiftFlow.after(s.exercises, x, state); }

    private TodayStore.Exercise find(TodayStore.Session s, String id) {
        if (s == null || id == null) return null;
        for (TodayStore.Exercise e : s.exercises) if (e.id.equals(id)) return e;
        return null;
    }

    private void startLift() {
        TodayStore.Session s = TodayStore.read(this);
        if (s == null) { showHome(); return; }
        if (WorkoutService.LIVE.running && !"lift".equals(WorkoutService.LIVE.kind)) { backToWorkout(); return; }
        if (!WorkoutService.LIVE.running && nextExercise(s) != null) {
            if (!hasHeartPermission()) { askForHeart(); return; }
            // THE PHONE'S SESSION, ASKED ABOUT (the lead's review of W8, item 5): his tap here joins it, never a second start.
            if (phoneStartFollow(false) != WatchSync.FOLLOW_NONE && joinPhoneStart()) return;
            // THE SESSION THAT ENDED BY ITSELF, gone on with: the same one, never a second.
            if (WorkoutService.again(this)) { showLift(); return; }
            WorkoutService.start(this, "lift", s.title);
            WorkoutService.LIVE.startedAt = System.currentTimeMillis();
            WorkoutService.LIVE.endedAt = 0;
            // NEVER mark it running here: the service's one-at-a-time guard would then refuse to start (and Android
            // kills an app whose foreground service never starts). The service marks it.
        }
        showLift();
    }

    /**
     * TODAY'S SESSION, STARTED ON THE PHONE (his report 13 Dec 2026: "If I start it ... on the phone, it should immediately
     * update on the watch"): the watch's weights workout starts as of the phone's start (WatchSync.phoneStartFollow says
     * when), once per phone start, and the lift screen shows. Without heart-rate permission it starts nothing (the home's
     * Start asks for it). Returns true when it started.
     */
    private boolean followPhoneStart() {
        if (phoneStartFollow(WatchSync.busyScreen(cardioIsHome && !choosing() ? "HOME" : screen.name(), true)) != WatchSync.FOLLOW_AUTO) return false;
        return joinPhoneStart();
    }

    /**
     * What to do with the phone's start now: one rule (WatchSync.phoneStartFollow) for the screen, the home's Start and
     * the listener's wake. A workout running OR ENDED UNSAVED here is never followed over (the lead's review of W8,
     * item 1); a busy screen, or a start over five minutes old, is asked about, never started by itself (item 5).
     */
    private int phoneStartFollow(boolean screenBusy) {
        String json = TodayStore.rawToday(this);
        WorkoutService.Live l = WorkoutService.LIVE;
        return WatchSync.phoneStartFollow(TodayStore.phoneStarted(json), TodayStore.finishedToday(json), TodayStore.dateOf(json), TodayStore.today(),
                l.running || l.unsaved, screenBusy, TodayStore.followedStart(this), PhoneLink.phoneNow(this));
    }

    /** Starts the watch's workout as part of the phone's session, as of its start, and shows its lift screen. */
    private boolean joinPhoneStart() {
        long started = TodayStore.phoneStarted(TodayStore.rawToday(this));
        TodayStore.Session s = TodayStore.read(this);
        if (!visible || started <= 0 || s == null || s.exercises.isEmpty() || !hasHeartPermission()) return false;
        long before = TodayStore.followedStart(this);
        TodayStore.followedStart(this, started);
        if (!WorkoutService.startFromPhone(this, s.title, PhoneLink.toWatch(this, started))) {
            // REFUSED BY ANDROID: not followed, so the home says "Running on your phone" with "Follow it here".
            TodayStore.followedStart(this, before);
            showHome();
            return true;
        }
        showLift();
        return true;
    }

    /** The next thing to do: the next lift's set (or its build-up row), or the summary. */
    private void showLift() {
        TodayStore.Session s = TodayStore.read(this);
        TodayStore.Exercise x = s == null ? null : nextExercise(s);
        if (s == null || s.exercises.isEmpty()) { showHome(); return; }
        if (x == null) { showSummary(); return; }
        if (WorkoutService.LIVE.running) WorkoutService.LIVE.endedAt = 0; // lifting: a summary he came back from has not ended it
        showLog();
    }

    /** "BW" or nothing reads as "Bodyweight"; anything else the phone sent, as sent. */
    private static String bodyLoad(TodayStore.Exercise x) {
        return x.load == null || x.load.isEmpty() || x.load.equalsIgnoreCase("BW") ? "Bodyweight" : x.load;
    }

    private static String idOf(TodayStore.Exercise x) { return x == null ? null : x.id; }

    /** The set on the log screen: what Log set saves, whatever arrives from the phone between the look and the tap. */
    private String shownSet = "";

    private void showLog() {
        TodayStore.Session s = TodayStore.read(this);
        // BACK FROM CHANGING A NUMBER: on the lift he changed it for, wherever the phone went meanwhile.
        if (s != null && screen == Screen.EDIT && editing != null && LiftFlow.stillOnDay(editing, s.exercises) && TodayStore.done(this, editing) < editing.sets
                && !editing.id.equals(idOf(nextExercise(s)))) TodayStore.choose(this, editing);
        TodayStore.Exercise x = s == null ? null : nextExercise(s);
        if (x == null) { showLift(); return; }
        // THE BUILD-UP COMES FIRST (his gym report, 1 Dec 2026): its own screen, never counted as a set.
        if (LiftFlow.onWarmup(x, state)) { showWarmup(s, x); return; }
        int setNumber = TodayStore.done(this, x) + 1;
        int reps = TodayStore.reps(this, x);
        double kg = x.kg >= 0 ? TodayStore.kg(this, x) : 0;
        // ANOTHER SET UNDER HIS FINGER (a note from the phone moved this screen on): a tap meant for the one before is let fall.
        String shown = x.id + "|" + setNumber + "|" + kg + "|" + reps;
        if (screen == Screen.LOG && !shown.equals(shownSet)) settle();
        shownSet = shown;
        begin(Screen.LOG);
        face.segments(setStates(x));
        String[] load = x.kg >= 0 ? LiftFlow.loadParts(x.load, kg) : null;
        name(x.name, 78, 42, 36, FG, 390, v -> showList(), 24, NUMBERS_FROM);
        say(120, 34, LiftFlow.setOf(setNumber, x.sets) + (load != null && !load[2].isEmpty() ? ", " + load[2] : ""), LABEL, 26).max(380);
        boolean hold = LiftFlow.timed(x.reps);
        if (load != null) {
            // WEIGHT × REPS, side by side (his "Build A"): a tap on either changes it, on a screen that logs the set too.
            Line[] n = pair(LiftFlow.kgShown(kg, x.byFeel), String.valueOf(reps), 154, 110, MINT);
            under(n[0], 268, load[1]);
            under(n[1], 268, hold ? "sec" : reps == 1 ? "rep" : "reps");
            n[0].setOnClickListener(v -> showEdit(x, true));
            n[0].setContentDescription(x.byFeel && kg <= 0 ? "No weight set. Tap to set one" : "Weight " + LiftFlow.kgText(kg) + " kg. Tap to change");
            n[1].setOnClickListener(v -> showEdit(x, false));
            n[1].setContentDescription(LiftFlow.repsText(reps, x.reps) + ". Tap to change");
            float split = pairSplit;
            content.reach(n[0], 0, NUMBERS_FROM, split, NUMBERS_TO);
            content.reach(n[1], split, NUMBERS_FROM, 480, NUMBERS_TO);
        } else {
            // Bodyweight or a hold: the reps are the number that matters.
            Line big = at(152, 120).add(String.valueOf(reps), MINT, 118, bold()).add(hold ? "sec" : reps == 1 ? "rep" : "reps", LABEL, 30, semibold(), 10).max(390);
            big.setOnClickListener(v -> showEdit(x, false));
            big.setContentDescription(LiftFlow.repsText(reps, x.reps) + ". Tap to change");
            content.reach(big, 0, NUMBERS_FROM, 480, NUMBERS_TO);
            say(268, 32, bodyLoad(x), FG, 28).max(380);
        }
        // UNDER THEM: the set before as he did it; on a lift's first set, which lift this is (its own screen went).
        TodayStore.Logged before = TodayStore.setBefore(this, x, setNumber);
        String below = before == null ? "" : LiftFlow.previousLine(setNumber, before.kg, before.reps, x.kg >= 0 && !(x.byFeel && before.kg <= 0), x.reps);
        if (setNumber == 1) below = LiftFlow.exerciseOf(s.exercises, x);
        underLines(below, PhoneLink.pendingLine(this, s.date));
        // A HOLD IS RUN, NOT TYPED (his live session 4 Dec 2026): "Start 40s", the countdown on the wrist, then logged.
        edge(hold ? LiftFlow.holdStart(reps, x.perSide) : "Log set", true, v -> { if (hold) showHold(x, reps); else setDone(s, x, kg, reps); });
        redrawLive();
        tick();
    }

    /**
     * The two quiet lines over the button: `below`, and SETS NOT YET SAVED ON THE PHONE (10 Dec 2026), said so a set that
     * has not landed is never a surprise. Something for him to do ("... · open the app on your phone") takes both lines.
     */
    private void underLines(String below, String waiting) {
        String[] w = waiting.split(" · ", 2);
        if (w.length > 1) { say(302, 26, w[0], LABEL, 22).max(380); say(328, 24, w[1], LABEL, 20).max(370); return; }
        if (!below.isEmpty()) say(waiting.isEmpty() ? 310 : 300, 30, below, LABEL, 24).max(380);
        if (!waiting.isEmpty()) say(330, 22, waiting, MUTED, 20).max(370);
    }

    // ---------------------------------------------------------------- HOLD: a timed set, run on the wrist (4 Dec 2026)

    private Line holdKicker, holdClock;
    /** Above 0: Stop came with only one side held, and the screen asks whether to log it (the lead's review M1). */
    private int holdOneSide;

    /** The exercise the running hold is for, by its id AND name, on the phone's day as it is now; null when gone. */
    private TodayStore.Exercise holdExercise() {
        WorkoutService.Live l = WorkoutService.LIVE;
        if (l.holdId == null) return null;
        for (TodayStore.Exercise y : todayExercises()) if (y.id.equals(l.holdId) && y.name.equals(l.holdName)) return y;
        return null;
    }

    /** "Get ready", then the hold counting down; the hold and its buzzes live in the workout service, like the rest. */
    private void showHold(TodayStore.Exercise x, int target) {
        WorkoutService.hold(this, SystemClock.elapsedRealtime(), Math.max(1, target), x.perSide, x.id, x.name);
        drawHold();
    }

    private void drawHold() {
        TodayStore.Exercise x = holdExercise();
        if (x == null) { WorkoutService.hold(this, 0, 0, false); showLift(); return; }
        holdOneSide = 0;
        begin(Screen.HOLD);
        face.progress(0f, MINT);
        holdKicker = at(72, 40).add("", LABEL, 32, bold()).max(360);
        holdClock = at(126, 150).add("", FG, 150, bold()).add("s", LABEL, 40, semibold(), 8).max(400);
        name(x.name, 292, 36, 28, LABEL, 380, null, 0, 0);
        edge("Stop", true, v -> stopHold());
        holdTicker.run();
    }

    private final Runnable holdTicker = new Runnable() {
        @Override public void run() {
            WorkoutService.Live l = WorkoutService.LIVE;
            if (screen != Screen.HOLD || holdOneSide > 0 || l.holdId == null || inAmbient) return;
            int[] h = LiftFlow.holdAt(SystemClock.elapsedRealtime() - l.holdStartedAt, l.holdTarget, l.holdPerSide);
            if (h[0] == LiftFlow.HOLD_DONE) { logHold(holdExercise(), h[3]); return; }
            holdKicker.text(LiftFlow.holdKicker(h, l.holdPerSide));
            holdKicker.color(h[0] == LiftFlow.HOLD_ON ? MINT : LABEL);
            holdClock.text(String.valueOf(h[2]), "s");
            main.postDelayed(this, 200);
        }
    };

    /** Stop: the shorter side's seconds; one side only, asked; nothing held yet, nothing logged. */
    private void stopHold() {
        WorkoutService.Live l = WorkoutService.LIVE;
        TodayStore.Exercise x = holdExercise();
        int[] r = LiftFlow.holdStop(SystemClock.elapsedRealtime() - l.holdStartedAt, l.holdTarget, l.holdPerSide);
        WorkoutService.hold(this, 0, 0, false);
        if (x == null) { showLift(); return; }
        if (r[0] > 0) { logHold(x, r[0]); return; }
        if (r[1] > 0) { showHoldChoice(x, r[1]); return; }
        showLog();
    }

    /** Only one side held (stopped on side 1, at the switch, or in side 2's first second): log it as one side, or not. */
    private void showHoldChoice(TodayStore.Exercise x, int seconds) {
        begin(Screen.HOLD);
        holdOneSide = seconds;
        face.progress(0f, MINT);
        say(56, 36, LiftFlow.ONE_SIDE_KICKER, LABEL, 28);
        at(96, 116).add(String.valueOf(seconds), FG, 116, bold()).add("s", LABEL, 38, semibold(), 8).max(400);
        name(x.name, 214, 34, 26, LABEL, 380, null, 0, 0);
        TextView drop = button("Discard", 130, 262, 220, 80, 32, v -> { holdOneSide = 0; showLog(); });
        content.reach(drop, 0, KEYS_FROM, 480, EDGE_FROM);
        edge(LiftFlow.oneSideLabel(seconds), true, v -> logHold(x, seconds));
    }

    private void logHold(TodayStore.Exercise x, int seconds) {
        WorkoutService.hold(this, 0, 0, false);
        holdOneSide = 0;
        if (x == null || seconds <= 0) { showLift(); return; }
        setDone(TodayStore.read(this), x, x.kg >= 0 ? TodayStore.kg(this, x) : 0, seconds);
    }

    /**
     * A BUILD-UP ROW (his gym report, 1 Dec 2026: "deadlifts went straight to my working sets on the watch").
     * "Warm-up 1 of 3" under the lift, the row's own weight and reps as the phone prints them (the phone's numbers win,
     * so they are shown, not changed here), what it builds toward, and the one tap. "All" (every open row, his 2 Nov ruling)
     * and "Skip" sit beside it. The ring counts the build-up rows, not the sets.
     */
    private void showWarmup(TodayStore.Session s, TodayStore.Exercise x) {
        begin(Screen.LOG);
        int total = x.warmReps.length;
        int n = LiftFlow.warmupNumber(x, state);
        int left = LiftFlow.warmupsLeft(x, state);
        int at = LiftFlow.warmIndexOf(x, n);
        int[] ring = new int[total];
        // By row, as the phone has them: a row saved there (in any order) is done here.
        for (int i = 0; i < total; i++) ring[i] = i == at ? FaceView.CURRENT : LiftFlow.warmDoneAt(x, state, i) ? FaceView.DONE : FaceView.UPCOMING;
        face.segments(ring);
        name(x.name, 78, 42, 36, FG, 390, v -> showList(), 24, KEYS_FROM);
        say(120, 34, LiftFlow.warmupOf(LiftFlow.warmupPlace(x, n), total), WatchStyle.VIOLET, 26);
        double kg = LiftFlow.warmupKg(x, n);
        int reps = LiftFlow.warmupReps(x, n);
        if (kg >= 0) {
            String[] load = LiftFlow.loadParts(x.load, kg);
            pair(load[0], String.valueOf(reps), 156, 92, FG);
            say(250, 30, load[1] + (load[2].isEmpty() ? "" : " " + load[2]) + " × reps", LABEL, 24).max(200);
        } else {
            at(156, 100).add(reps > 0 ? String.valueOf(reps) : "—", FG, 92, bold()).add(reps == 1 ? "rep" : "reps", LABEL, 30, semibold(), 10).max(390);
            // A row with no weight on a lift that takes one is "Weight by feel", as the rest screen says (review S3).
            say(250, 30, LiftFlow.warmupByFeel(x, n) ? "Weight by feel" : bodyLoad(x), LABEL, 24).max(200);
        }
        say(290, 30, LiftFlow.warmupThen(x, x.kg >= 0 ? TodayStore.kg(this, x) : -1), LABEL, 24).max(196);
        // "All" is every open row in one tap (his 2 Nov ruling); offered, as on the phone, only with two or more left.
        if (!LiftFlow.logAllLabel(left).isEmpty()) key(LEFT, "All", LiftFlow.logAllLabel(left), v -> warmupDone(s, x, left));
        key(LiftFlow.logAllLabel(left).isEmpty() ? BOTH : RIGHT, "Skip", LiftFlow.SKIP_WARMUPS, v -> { settle(); TodayStore.skipWarm(this, x); showLog(); });
        edge("Log warm-up", true, v -> warmupDone(s, x, 1));
        redrawLive();
        tick();
    }

    /**
     * `count` build-up rows logged from the one due, each sent as its own "set" with "warmup": true, so the phone presses
     * that row's "Warm-up N" tick and stores it as a warm-up. Nothing typed is sent: the phone saves its own row. Then
     * the next row at once, or after the last, the phone's short rest before Set 1.
     */
    private void warmupDone(TodayStore.Session s, TodayStore.Exercise x, int count) {
        // EXACTLY THE PHONE'S OPEN ROWS, by number (the lead's review S1): the one due, or all of them for "Log all".
        settle();
        int[] open = LiftFlow.openWarmupNumbers(x, state);
        if (open.length == 0) {
            // Nothing left to log: the phone saved them meanwhile. Said, never a silent tap.
            toast("Already logged on your phone");
            showLog();
            return;
        }
        boolean restAfter = false;
        for (int i = 0; i < Math.min(count, open.length); i++) {
            int n = open[i];
            restAfter = LiftFlow.restAfterWarmupMs(x, state) > 0;
            if (SetLog.warmUp(this, s, x, n)) toast(LiftFlow.TYPE_WEIGHT_ON_PHONE);
        }
        WorkoutService.again(this);
        long rest = restAfter && !LiftFlow.onWarmup(x, state) ? Math.max(0, x.warmRest) * 1000L : 0;
        if (rest <= 0) { showLog(); return; }
        WorkoutService.LIVE.restAfterId = x.id;
        WorkoutService.LIVE.endedAt = 0;
        startRest(rest, rest, TodayStore.read(this));
        showRest();
    }

    /** Log set: the numbers on the screen he tapped, never ones that arrived since (SetLog). */
    private void setDone(TodayStore.Session s, TodayStore.Exercise x, double kg, int reps) {
        settle(); // a lift with no rest goes straight to its next set: one tap, one set
        if (!SetLog.set(this, s, x, kg, reps)) { toast(LiftFlow.NOT_SENT); return; }
        WorkoutService.again(this); // it had ended by itself: this set is in it, with its rest
        WorkoutService.LIVE.restAfterId = x.id;
        WorkoutService.LIVE.endedAt = 0;
        TodayStore.Session after = TodayStore.read(this);
        if (x.restSeconds <= 0) { showLift(); return; }
        startRest(x.restSeconds * 1000L, x.restSeconds * 1000L, after);
        showRest();
    }

    /** The rest runs in the workout service, so it counts and buzzes with the screen off. */
    private void startRest(long leftMs, long totalMs, TodayStore.Session s) {
        TodayStore.Exercise next = s == null ? null : nextExercise(s);
        String line = next == null ? LiftFlow.LAST_REST_LINE : LiftFlow.upNextLine(next, state, workKg(next), TodayStore.reps(this, next));
        WorkoutService.rest(this, leftMs > 0 ? SystemClock.elapsedRealtime() + leftMs : 0, totalMs, null, line);
    }

    /** The rest is over (0:00, or Skip): straight to the next set, or the summary. */
    private void endRest() {
        WorkoutService.rest(this, 0, 0, null, null);
        showLift();
    }

    private boolean resting() { return WorkoutService.LIVE.restEndsAt > 0; }

    private Line restClock;
    /** Before the countdown while it asks how that felt: "Rest 1:48". */
    private String restWord = "";

    private void showRest() {
        begin(Screen.REST);
        TodayStore.Session s = TodayStore.read(this);
        TodayStore.Exercise x = s == null ? null : nextExercise(s);
        TodayStore.Exercise was = s == null ? null : exerciseById(s, WorkoutService.LIVE.restAfterId);
        String felt = was == null ? "" : TodayStore.effort(this, s.date, was.id);
        // HOW DID THAT FEEL (W-C 6): after the last working set of a lift the phone would ask about, its three answers, on a
        // screen of their own (his "Build A"); answered, the rest is back with its −15, +15 and Skip rest.
        boolean asks = was != null && felt.isEmpty() && LiftFlow.asksEffort(was.askEffort, TodayStore.done(this, was), was.sets);
        if (asks) {
            restWord = "Rest ";
            restClock = at(28, 36).add("", WatchStyle.VIOLET, 28, bold()).max(250);
            restClock.setOnClickListener(v -> showList());
            content.reach(restClock, 0, 0, 480, 110);
            say(66, 40, LiftFlow.EFFORT_ASK, FG, 32);
            answers(LiftFlow.EFFORTS, e -> LiftFlow.effortLabel(e), e -> sendEffort(s, was, e));
            redrawLive();
            tick();
            return;
        }
        restWord = "";
        // WHAT COMES NEXT, ENOUGH TO SET UP WITHOUT THE PHONE (his watch report, 1 Dec 2026): which set, its weight and reps, the
        // numbers the next set's screen opens on; a new lift is announced here, by name, since its own screen went.
        boolean newLift = x != null && (was == null || !x.id.equals(was.id));
        restClock = at(newLift ? 68 : 70, newLift ? 88 : 112).add("", FG, newLift ? 100 : 130, bold()).max(390);
        restClock.setOnClickListener(v -> showList());
        // The whole of the clock and the name opens the list.
        content.reach(restClock, 0, 0, 480, KEYS_FROM);
        if (x == null) say(196, 46, LiftFlow.LAST_REST_LINE, MINT, 32);
        else {
            String load = LiftFlow.upNextLoad(x, state, workKg(x), TodayStore.reps(this, x)), up = LiftFlow.nextUp(x, state, newLift);
            if (newLift) {
                say(156, 32, up, LABEL, 26);
                name(x.name, 188, 40, 38, FG, 410, null, 0, 0);
                at(228, 40).add(load, MINT, 34, bold()).max(400);
            } else {
                say(184, 34, up, LABEL, 26);
                at(216, 44).add(load, MINT, 40, bold()).max(410);
            }
        }
        String waiting = s == null ? "" : PhoneLink.pendingLine(this, s.date);
        if (waiting.isEmpty() && was != null) waiting = LiftFlow.effortStatus(felt, was.felt);
        if (!waiting.isEmpty()) between(waiting);
        else if (newLift) say(284, 34, x.sets == 1 ? "1 set" : x.sets + " sets", LABEL, 26).max(196);
        key(LEFT, "−15", "−15s", v -> nudgeRest(-1));
        key(RIGHT, "+15", "+15s", v -> nudgeRest(1));
        if (x == null) edge("Finish workout", true, v -> skipRest());
        else edge(newLift ? "Start lift" : "Skip rest", false, v -> skipRest());
        redrawLive();
        tick();
    }

    /** "How did that feel?": three answers, each a whole finger tall, one under the other. */
    private interface Words { String of(String answer); }
    private interface Answered { void with(String answer); }
    private void answers(String[] all, Words words, Answered then) {
        int[] y = { 112, 224, 336 }, w = { 340, 370, 300 }, from = { 110, 221, 332 }, to = { 221, 332, 480 };
        for (int i = 0; i < 3; i++) {
            String e = all[i];
            content.reach(button(words.of(e), 240 - w[i] / 2, y[i], w[i], 88, 34, v -> then.with(e)), 0, from[i], 480, to[i]);
        }
    }

    private TodayStore.Exercise exerciseById(TodayStore.Session s, String id) {
        if (id == null) return null;
        for (TodayStore.Exercise e : s.exercises) if (id.equals(e.id)) return e;
        return null;
    }

    /** The answer to the phone, which presses that lift's own button (saved where the phone's is); the same answer again takes it back there. */
    private void sendEffort(TodayStore.Session s, TodayStore.Exercise x, String effort) {
        boolean sent = false;
        try {
            JSONObject e = new JSONObject();
            e.put("type", "lift-effort");
            e.put("date", s.date);
            e.put("exerciseId", x.id);
            e.put("name", x.name);
            e.put("effort", effort);
            e.put("at", System.currentTimeMillis());
            sent = PhoneLink.send(this, e);
        } catch (Exception ignored) { /* our own object */ }
        // LIT ONLY ONCE IT IS ON ITS WAY (the lead's M5): nobody signed in on the phone, it is said and nothing lights.
        if (!sent) { toast(LiftFlow.NOT_SENT); return; }
        TodayStore.saveEffort(this, s.date, x.id, effort);
        content.performHapticFeedback(HapticFeedbackConstants.CONFIRM);
        settle(); // the rest is back where the answers were: a double tap on "Too hard" is never "Skip rest"
        showRest();
    }

    /** The next working set's weight as its screen shows it, or -1 for a lift with no weight. */
    private double workKg(TodayStore.Exercise x) { return x.kg >= 0 ? TodayStore.kg(this, x) : -1; }

    private void nudgeRest(int dir) {
        long left = Math.max(0, WorkoutService.LIVE.restEndsAt - SystemClock.elapsedRealtime());
        long next = LiftFlow.nudgeRestMs(left, dir);
        long total = Math.max(WorkoutService.LIVE.restTotalMs + dir * 15_000L, next);
        startRest(next, total, TodayStore.read(this));
        sendRest(next, total);
        redrawLive();
    }

    /**
     * THE REST, TO THE PHONE (10 Dec 2026, his sync report: one rest, never two that read seconds apart). A nudge or a
     * skip on the watch sends where the rest now ends, on the phone's clock, named by the lift it follows; the phone's
     * rest for that lift ends there too. One message for both, so its order does not matter.
     */
    private void sendRest(long leftMs, long totalMs) {
        TodayStore.Session s = TodayStore.read(this);
        TodayStore.Exercise was = s == null ? null : exerciseById(s, WorkoutService.LIVE.restAfterId);
        if (s == null || was == null) return;
        try {
            JSONObject e = new JSONObject();
            e.put("type", "rest");
            e.put("date", s.date);
            e.put("exerciseId", was.id);
            e.put("name", was.name);
            e.put("endsAt", PhoneLink.phoneNow(this) + Math.max(0, leftMs));
            e.put("totalMs", Math.max(0, totalMs));
            e.put("at", System.currentTimeMillis());
            PhoneLink.send(this, e);
        } catch (Exception ignored) { /* our own object */ }
    }

    /** Skip rest (or Finish workout from the rest): the phone's rest ends too. A rest that ran out sends nothing. */
    private void skipRest() {
        if (resting()) sendRest(0, WorkoutService.LIVE.restTotalMs);
        endRest();
    }

    /**
     * Undo the last set: one fewer on the watch, and a "set-undo" to the phone, which takes the set off its list (or
     * out of the queue if it never got there). Back to that set, rest cancelled.
     */
    private void undoLast(TodayStore.Session s, TodayStore.Exercise x) {
        SetLog.undo(this, s, x);
        if (WorkoutService.LIVE.running) WorkoutService.LIVE.endedAt = 0;
        endRest();
    }

    // ---------------------------------------------------------------- EDIT: one number, − / + and the bezel

    private TodayStore.Exercise editing;
    private boolean editingKg;
    private Line editValue;
    private TextView editOther;
    /** The numbers on the glass, and the set they are for: what Log set saves from here. */
    private double editKg;
    private int editReps, editingSet;
    /** The button names the seconds of a hold, so it is drawn again as they change. */
    private boolean editEdge;
    private int dialSteps;
    /** A held − or + repeats after this long, then this often. */
    private static final long REPEAT_AFTER_MS = 450, REPEAT_EVERY_MS = 120;

    private void showEdit(TodayStore.Exercise x, boolean kg) {
        begin(Screen.EDIT);
        settle(); // from one number to the other the screen is the same: a double tap must not come back
        editing = x; editingKg = kg; editingSet = TodayStore.done(this, x) + 1;
        face.dial(dialSteps);
        boolean hold = LiftFlow.timed(x.reps);
        name(x.name, 52, 42, 34, FG, 360, null, 0, 0);
        String[] load = LiftFlow.loadParts(x.load, 0);
        say(96, 34, (kg ? load[1] + (load[2].isEmpty() ? "" : " " + load[2]) : hold ? "seconds" : "reps") + ", turn the bezel", LABEL, 26).max(350);
        editValue = place(116, 142, 248, 108).max(222);
        content.reach(stepButton(24, R.drawable.ic_minus, "Decrease", -1), 0, DIAL_FROM, 140, DIAL_TO);
        content.reach(stepButton(364, R.drawable.ic_plus, "Increase", 1), 340, DIAL_FROM, 480, DIAL_TO);
        // THE OTHER NUMBER, one tap away: a lift with a weight has two.
        editOther = null;
        if (x.kg >= 0) {
            editOther = button("", 140, 264, 200, 80, 34, v -> showEdit(x, !kg));
            content.reach(editOther, 0, DIAL_TO, 480, EDGE_FROM);
        }
        drawEdit();
        edge(hold ? LiftFlow.holdStart(editReps, x.perSide) : "Log set", true, v -> logEdited());
        editEdge = hold;
    }

    private void drawEdit() {
        if (editing == null || editValue == null) return;
        boolean hold = LiftFlow.timed(editing.reps);
        editKg = editing.kg >= 0 ? TodayStore.kg(this, editing) : 0;
        editReps = TodayStore.reps(this, editing);
        String weight = LiftFlow.kgShown(editKg, editing.byFeel);
        editValue.clear().add(editingKg ? weight : String.valueOf(editReps), MINT, 104, bold());
        if (editOther != null) {
            String other = editingKg ? "× " + LiftFlow.repsText(editReps, editing.reps) : weight + " " + LiftFlow.loadParts(editing.load, editKg)[1];
            editOther.setText(other);
            editOther.setContentDescription(other + ". Tap to change");
            fitAgain(editOther, 34, 200);
        }
        // A HOLD'S START NAMES ITS SECONDS ("Start 45s"), so it follows them.
        if (hold && editEdge) edge(LiftFlow.holdStart(editReps, editing.perSide), true, v -> logEdited());
    }

    /**
     * LOGGED FROM THE SCREEN IT WAS CHANGED ON (his "Build A"): the numbers on the glass, for the set he was changing. If the
     * phone has saved that set meanwhile, or no longer has the lift, nothing is logged and it is said.
     */
    private void logEdited() {
        TodayStore.Session s = TodayStore.read(this);
        TodayStore.Exercise x = s == null ? null : find(s, editing.id);
        if (x == null || !LiftFlow.stillOnDay(editing, s.exercises)) { toast("That exercise changed on your phone"); showLift(); return; }
        if (editMoved(x)) return;
        if (!x.id.equals(idOf(nextExercise(s)))) TodayStore.choose(this, x);
        if (LiftFlow.timed(x.reps)) showHold(x, editReps); else setDone(s, x, editKg, editReps);
    }

    /** The set he is changing the numbers of was saved on the phone meanwhile: said, and on to the one that is next. */
    private boolean editMoved(TodayStore.Exercise x) {
        if (TodayStore.done(this, x) + 1 == editingSet) return false;
        toast("Set " + editingSet + " is already saved on your phone");
        showLift();
        return true;
    }

    /** A note from the phone while a number is being changed: the screen always shows what a tap would save. */
    private void editFollowsPhone() {
        TodayStore.Exercise x = find(TodayStore.read(this), editing.id);
        if (x == null || !LiftFlow.stillOnDay(editing, todayExercises())) { toast("That exercise changed on your phone"); showLift(); return; }
        if (editMoved(x)) return;
        double kg = x.kg >= 0 ? TodayStore.kg(this, x) : 0;
        if (kg != editKg || TodayStore.reps(this, x) != editReps) settle();
        editing = x;
        drawEdit();
    }

    private void stepEdit(int dir) { stepEdit(dir, false); }

    /** `fine`: the bezel, which moves a weight by a quarter kilo (his report 3 Dec 2026); the − / + by the lift's jump. */
    private void stepEdit(int dir, boolean fine) {
        if (editing == null) return;
        if (editingKg) TodayStore.setKg(this, editing, LiftFlow.stepKg(TodayStore.kg(this, editing), dir, fine ? LiftFlow.FINE_KG : editing.step));
        else TodayStore.setReps(this, editing, LiftFlow.stepReps(TodayStore.reps(this, editing), dir, editing.reps));
        dialSteps += dir;
        face.dial(dialSteps);
        drawEdit();
    }

    /** A big − or + that steps on press and repeats while held. */
    private View stepButton(int x, int icon, String words, int dir) {
        ImageView b = round(x, 150, 92, icon, 22);
        b.setContentDescription(words);
        b.setClickable(true);
        Runnable repeat = new Runnable() {
            @Override public void run() {
                stepEdit(dir);
                b.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);
                main.postDelayed(this, REPEAT_EVERY_MS);
            }
        };
        b.setOnTouchListener((v, ev) -> {
            int a = ev.getActionMasked();
            if (a == MotionEvent.ACTION_DOWN) {
                v.setPressed(true);
                stepEdit(dir);
                v.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);
                main.postDelayed(repeat, REPEAT_AFTER_MS);
            } else if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) {
                v.setPressed(false);
                main.removeCallbacks(repeat);
            }
            return true;
        });
        return b;
    }

    /** The bezel (a Galaxy Watch's touch bezel and a crown send the same events). */
    @Override
    public boolean dispatchGenericMotionEvent(MotionEvent ev) {
        if (ev.getAction() == MotionEvent.ACTION_SCROLL && ev.isFromSource(InputDevice.SOURCE_ROTARY_ENCODER)) {
            used();
            float delta = -ev.getAxisValue(MotionEvent.AXIS_SCROLL);
            if (delta == 0) return true;
            int dir = delta > 0 ? 1 : -1;
            if (screen == Screen.EDIT) { stepEdit(dir, true); content.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK); return true; }
            if (screen == Screen.CARDIO_START) { switchCardio(dir); content.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK); return true; }
            if (screen == Screen.HOME) { if (dir > 0) showCardioStart(); return true; }
            if ((screen == Screen.LIST || screen == Screen.TIMERS) && scroll != null) { scroll.smoothScrollBy(0, dir * u(90)); return true; }
            if (screen == Screen.TIMER) { timerHardware(false); return true; }
            if (screen == Screen.SETUP && setupView != null) { setupView.turn(dir); return true; }
            return true;
        }
        return super.dispatchGenericMotionEvent(ev);
    }

    /** A hardware button on a watch that has one free for apps (not the Galaxy Watch's Home or Back keys). */
    @Override
    public boolean onKeyDown(int keyCode, android.view.KeyEvent event) {
        boolean stem = keyCode == android.view.KeyEvent.KEYCODE_STEM_1 || keyCode == android.view.KeyEvent.KEYCODE_STEM_2 || keyCode == android.view.KeyEvent.KEYCODE_STEM_3;
        if (stem && screen == Screen.TIMER && event.getRepeatCount() == 0) { timerHardware(true); return true; }
        return super.onKeyDown(keyCode, event);
    }

    private long lastBezelLap;

    /** The button pauses or resumes, the bezel takes a lap (W-C 2): the on-screen controls' own commands, aimed at this timer. */
    private void timerHardware(boolean button) {
        PhoneTimer.State t = TodayStore.readTimer(this);
        PhoneTimer.View v = PhoneTimer.at(t, PhoneLink.phoneNow(this));
        String cmd = button ? PhoneTimer.buttonCommand(t, v) : PhoneTimer.bezelCommand(t, v);
        if (cmd == null) return;
        if (!button) {
            long now = SystemClock.elapsedRealtime();
            if (now - lastBezelLap < PhoneTimer.BEZEL_LAP_GAP_MS) return;
            lastBezelLap = now;
        }
        content.performHapticFeedback(HapticFeedbackConstants.CONFIRM);
        sendTimer(cmd, null, null, 0, PhoneTimer.target(t));
    }

    // ---------------------------------------------------------------- LIST: any order, move on, Undo, end

    private void showList() {
        beginList(Screen.LIST, "Lifts");
        TodayStore.Session s = TodayStore.read(this);
        if (s == null) { listButton("Back", v -> showHome()); return; }
        TodayStore.Exercise x = nextExercise(s);
        for (TodayStore.Exercise e : s.exercises) {
            int done = TodayStore.done(this, e);
            boolean finished = done >= e.sets;
            String sub = (!finished && TodayStore.skipped(this, e) ? "Moved on, " : "") + done + " of " + e.sets + (e.sets == 1 ? " set" : " sets");
            tile(e.name, sub, finished, x != null && x.id.equals(e.id), finished ? null : v -> { TodayStore.choose(this, e); WorkoutService.rest(this, 0, 0, null, null); showLift(); });
        }
        if (x != null && exerciseAfter(s, x) != null) listButton("Next exercise", v -> moveOn(x));
        TodayStore.Exercise last = find(s, WorkoutService.LIVE.restAfterId);
        if (last != null && TodayStore.done(this, last) > 0) listButton("Undo set " + TodayStore.done(this, last), v -> undoLast(s, last));
        // The phone's timer, back on screen after he left it (his report, 1 Dec 2026).
        if (PhoneTimer.live(TodayStore.readTimer(this))) listButton("Phone timer", v -> showTimer());
        if (WorkoutService.LIVE.running) listButton("End workout", v -> { WorkoutService.rest(this, 0, 0, null, null); showSummary(); });
        listButton("Back", v -> { if (resting()) showRest(); else showLift(); });
    }

    /** A list the bezel scrolls: a heading and its rows. */
    private void beginList(Screen next, String heading) {
        if (screen != next) settle();
        homeClock = null; circuitOpen = false; cardioIsHome = false;
        screen = next;
        stopTimers();
        applyKeepOn();
        content.clear();
        face.heart(false, 0, 0);
        face.none();
        face.fill(0);
        scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false);
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        list.setGravity(Gravity.CENTER_HORIZONTAL);
        list.setPadding(u(40), u(36), u(40), u(120));
        scroll.addView(list);
        content.addView(scroll, match());
        stage = list;
        line(40).add(heading, LABEL, 30, semibold()).max(320);
        space(4);
    }

    /** "Next exercise": leave x's remaining sets (the phone keeps them open) and go straight to what comes after. */
    private void moveOn(TodayStore.Exercise x) {
        settle();
        TodayStore.skip(this, x);
        TodayStore.chooseNone(this);
        WorkoutService.rest(this, 0, 0, null, null);
        showLift();
    }

    // ---------------------------------------------------------------- SUMMARY

    /** The end the summary was last shown for: he is not taken back to it once he has gone on. */
    private long summedUp;

    private void showSummary() {
        TodayStore.Session s = TodayStore.read(this);
        WorkoutService.Live l = WorkoutService.LIVE;
        // THE WORKOUT ENDS WHERE THE SUMMARY STARTS: its time stops here; Save sends it, or, left untapped, the service does.
        if (resting()) WorkoutService.rest(this, 0, 0, null, null);
        WorkoutService.finished(this);
        summedUp = l.endedAt;
        begin(Screen.SUMMARY);
        int sets = 0, exercises = 0;
        if (s != null) for (TodayStore.Exercise x : s.exercises) { int d = TodayStore.done(this, x); sets += d; if (d > 0) exercises++; }
        face.progress(1f, MINT);
        Line kicker = say(62, 38, "Workout done", LABEL, 30);
        kicker.setOnClickListener(v -> showList());
        content.reach(kicker, 0, 0, 480, 226);
        String[] took = l.startedAt > 0 && l.endedAt > l.startedAt ? LiftFlow.timeTaken(l.endedAt - l.startedAt) : new String[] { "–", "" };
        at(102, 126).add(took[0], FG, 134, bold()).max(390);
        say(226, 34, took[1], LABEL, 28);
        double lifted = TodayStore.lifted(this, s);
        say(272, 42, LiftFlow.summaryLine(sets, exercises), FG, 34).max(400);
        at(316, 38).add(lifted > 0 ? LiftFlow.liftedLine(lifted) : "", MINT, 30, bold()).max(380);
        edge("Save", true, v -> endLift());
    }

    private void endLift() {
        WorkoutService.Live l = WorkoutService.LIVE;
        // ITS CALORIES GO TO THE PHONE (his request 27 Nov 2026: "my watch was on the weight session ... it didn't log
        // any calories burned"), kept with the day's session and shown on its summary. AND THE END ITSELF, always (his
        // live session 4 Dec 2026: the watch said "Session done" while the phone still read "IN PROGRESS"): the phone
        // finishes its session the way its own Finish does, once the watch's sets are saved.
        WorkoutService.tellLiftEnd(this);
        if (l.running) WorkoutService.end(this); else WorkoutService.dayOver(this);
        cardioSent = null;
        showSaved(PhoneLink.signedIn(this), "Your sets are on your phone.");
    }

    /** What End kept, said honestly: "Saved" once the phone has it, "Saved on watch" while it waits here (13 Dec 2026). */
    private boolean savedSent;
    private String savedDetail = "";
    /** The cardio workout just saved, by the id it went to the phone with; null after a weights workout. */
    private String cardioSent;
    private void showSaved(boolean sent, String saved) {
        savedSent = sent; savedDetail = saved;
        // A MOMENT FOR THE SEND (PhoneLink.flush runs at once), then said as it stands; again whenever the phone is heard.
        drawSaved();
        if (sent) main.postDelayed(() -> { if (screen == Screen.SENT) drawSaved(); }, 3_000);
    }
    /** Everything waiting on the watch has reached the phone: an End still on screen says so (item 7). */
    static void outboxDrained() {
        MainActivity a = open.get();
        if (a != null) a.runOnUiThread(() -> { if (a.screen == Screen.SENT && a.savedSent) a.drawSaved(); });
    }

    /** "On your phone" only once the phone says it has saved it (23 Dec 2026): reaching a phone whose app is closed is not saved. */
    private void drawSaved() {
        String left = cardioSent == null ? PhoneLink.pendingLine(this) : PhoneLink.cardioLogged(this, cardioSent) ? "" : LiftFlow.OPEN_TO_LOG;
        String[] words = LiftFlow.savedWords(savedSent, PhoneLink.waiting(this), left, savedDetail);
        showSent(words[0], words[1]);
    }

    private void showSent(String head, String detail) {
        begin(Screen.SENT);
        // NOT SAVED LOOKS NOT SAVED (23 Dec 2026): no tick and no mint ring; the workout is still here to save, or to discard.
        boolean kept = !savedSent && WorkoutService.LIVE.unsaved;
        face.progress(savedSent ? 1f : 0f, MINT);
        if (savedSent) {
            ImageView ic = new ImageView(this);
            ic.setImageResource(R.drawable.ic_check);
            ic.setImageTintList(ColorStateList.valueOf(MINT));
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(96), u(96));
            lp.leftMargin = u(192); lp.topMargin = u(76);
            glass.addView(ic, lp);
        }
        at(savedSent ? 184 : 148, 54).add(head, savedSent ? FG : WatchStyle.WARN, 46, bold()).max(390);
        name(detail, savedSent ? 246 : 212, 56, 30, LABEL, 400, null, 0, 0);
        edge(kept ? "Back" : "Done", false, v -> { boolean on = cardioNext; cardioNext = false; if (on) showCardioStart(); else showHome(); });
    }

    // ---------------------------------------------------------------- CARDIO

    /** 0 is the day's planned cardio when there is one, then Run, Walk, Cycle, Row. "Run" and "Walk", with outdoors or indoors chosen under the name (his, 1 Jan 2027). */
    private int cardioIndex;
    private static final String[][] FREE = { { "Run", "Run", "run" }, { "Walk", "Walk", "walk" }, { "Bike", "Cycle", "ride" }, { "Row", "Row", "row" } };

    private TodayStore.Cardio plannedCardio() {
        TodayStore.Session s = TodayStore.read(this);
        return s == null ? null : s.cardio;
    }

    private void switchCardio(int dir) {
        int n = FREE.length + (plannedCardio() != null ? 1 : 0);
        cardioIndex = ((cardioIndex + dir) % n + n) % n;
        boolean home = cardioIsHome;
        showCardioStart();
        cardioIsHome = home;
        switchedAt = SystemClock.elapsedRealtime();
    }

    private void showCardioStart() {
        begin(Screen.CARDIO_START);
        TodayStore.Cardio k = plannedCardio();
        int offset = k != null ? 1 : 0;
        if (cardioIndex >= FREE.length + offset) cardioIndex = 0;
        boolean planned = k != null && cardioIndex == 0;
        String[] free = planned ? null : FREE[cardioIndex - offset];
        // The ring is where he is among the choices; the bezel turns through them.
        int[] at = new int[FREE.length + offset];
        at[cardioIndex] = FaceView.CURRENT;
        face.segments(at);
        say(66, 34, planned ? "Today's cardio" : "Cardio", LABEL, 28);
        // OUTDOOR SAVES HIS ROUTE, INDOOR LEAVES LOCATION OFF (his ruling 1 Jan 2027). Asked only where there is a route to save.
        boolean where = planned ? WorkoutService.isOnFoot(k.activity, k.onFoot) && !treadmill(k) : WorkoutService.isOnFoot(free[0], false);
        if (where) {
            if (planned) title(k.name, 99, 40, 38); else at(98, 70).add(free[1], MINT, 66, bold()).max(390);
            wherePill("Outdoor", 76, false);
            wherePill("Indoor", 244, true);
            between(!inside() && !locationOn() ? "Location off, no route" : planned ? k.line : inside() ? "Location stays off" : "Saves your route");
        } else {
            title(planned ? k.name : free[1], 98, 60, 58);
            say(222, 34, planned ? k.line : "No goal, just go", LABEL, 26).max(400);
        }
        // THE NAME AND THE KEY BOTH TURN TO THE NEXT ONE, as the bezel does.
        View next = key(LEFT, "Next", "Another activity", v -> switchCardio(1));
        next.setContentDescription("Another activity");
        iconKey(RIGHT, R.drawable.ic_timer, "Timers", v -> showTimers());
        String verb = planned ? (k.rounds > 0 ? "intervals" : "session") : free[2];
        edge("Start " + verb, true, v -> { if (planned) startPlannedCardio(k); else startCardio(free[0]); });
    }

    /** Kept from one workout to the next: somebody who runs on a treadmill says so once. */
    private boolean inside() { return getSharedPreferences("pt_cardio", MODE_PRIVATE).getBoolean("inside", false); }

    private boolean locationOn() { return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED; }

    /** A session the plan names a treadmill's is indoors without asking. */
    private static boolean treadmill(TodayStore.Cardio k) { return ((k.name == null ? "" : k.name) + " " + (k.activity == null ? "" : k.activity)).toLowerCase(Locale.UK).contains("treadmill"); }

    /** One half of the choice; each answers to 48 dp, above the side keys. */
    private void wherePill(String words, int x, boolean in) {
        boolean on = inside() == in;
        TextView t = pill(words, 30, on ? WatchStyle.GROUND : LABEL, WatchStyle.outlinePill(u(31), 2 * unit, on ? FG : WatchStyle.CARD)); // white, not mint: mint is the one button that starts
        t.setSelected(on);
        t.setContentDescription(words + (on ? ", chosen" : ""));
        t.setOnClickListener(v -> {
            getSharedPreferences("pt_cardio", MODE_PRIVATE).edit().putBoolean("inside", in).apply();
            boolean home = cardioIsHome;
            // Outdoors with location off: the watch's own question. Saying no only means no route.
            if (!in && !locationOn()) askPermissions();
            showCardioStart();
            cardioIsHome = home;
        });
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(160), u(62));
        lp.leftMargin = u(x); lp.topMargin = u(184);
        glass.addView(t, lp);
        content.reach(t, in ? 240 : 0, 140, in ? 480 : 240, KEYS_FROM);
    }

    /** The planned session: logged under the plan's own name; its rounds or minutes run and buzz in the service. */
    private void startPlannedCardio(TodayStore.Cardio k) {
        if (WorkoutService.LIVE.running) { beside(); return; }
        if (!hasHeartPermission()) { askForHeart(); return; }
        WorkoutService.startPlanned(this, k, inside() || treadmill(k));
        running(k.activity);
        showCardio();
    }

    /** A workout is already running: a lift is asked about, cardio is gone back to. Never started over. */
    private void beside() { if ("lift".equals(WorkoutService.LIVE.kind)) showLiftOpen(); else backToWorkout(); }

    private void startCardio(String activity) {
        if (WorkoutService.LIVE.running) { beside(); return; }
        if (!hasHeartPermission()) { askForHeart(); return; }
        WorkoutService.start(this, "cardio", activity, inside());
        running(activity);
        showCardio();
    }

    /** The service sets itself up on its own (and marks itself running); draw the screen from these at once. */
    private void running(String activity) {
        WorkoutService.Live l = WorkoutService.LIVE;
        l.activity = activity; l.kind = "cardio"; l.startedAt = System.currentTimeMillis(); l.endedAt = 0;
        l.pausedAt = 0; l.pausedMs = 0;
        l.steps = -1; l.distanceM = -1; l.kcal = -1; l.zones.reset(); // the last workout's figures are not this one's
    }

    private boolean planned() { return WorkoutService.LIVE.pMinutes > 0; }

    private IntervalFlow.Phase phaseNow() {
        WorkoutService.Live l = WorkoutService.LIVE;
        return IntervalFlow.at(SystemClock.elapsedRealtime() - l.pStartedAt, l.pRounds, l.pWork, l.pRest, l.pMinutes);
    }

    private Line cardioKicker, clock, distance, goal, steps;

    private String distanceWords() {
        WorkoutService.Live l = WorkoutService.LIVE;
        if (l.distanceM >= 0) return String.format(Locale.UK, "%.2f km", l.distanceM / 1000);
        return l.kcal > 0 ? Math.round(l.kcal) + " kcal" : "";
    }

    private void showCardio() {
        begin(Screen.CARDIO);
        cardioKicker = say(50, 38, workoutName(), LABEL, 30).max(330);
        clock = at(90, 116).add("0:00", FG, 114, bold()).max(395);
        // THE HEART RATE AND ITS ZONE, large (his zones, 29 Nov 2026); the plan's round shares the room under it.
        face.heartAt(planned() ? 232 : 245, planned() ? 50 : 58, true, 0);
        goal = planned() ? say(264, 34, "", FG, 28).max(390) : null;
        distance = at(planned() ? 300 : 284, planned() ? 32 : 46).add("", planned() ? LABEL : FG, planned() ? 24 : 40, bold()).max(370);
        steps = planned() ? null : say(328, 26, "", LABEL, 24).max(260);
        edge("Pause", false, v -> { WorkoutService.pause(this); showPaused(); });
        redrawLive();
        tick();
    }

    private void showPaused() {
        begin(Screen.PAUSED);
        say(50, 38, "Paused", WatchStyle.WARN, 30);
        at(88, 100).add(LiftFlow.duration(WorkoutService.activeMs()), MUTED, 108, bold()).max(390);
        say(194, 38, LiftFlow.joined(distanceWords(), LiftFlow.stepsLine(WorkoutService.LIVE.steps)), LABEL, 30).max(400);
        content.reach(holdToEnd(), 0, KEYS_FROM, 480, EDGE_FROM);
        edge("Resume", true, v -> { WorkoutService.resume(this); showCardio(); });
        redrawLive();
        tick();
    }

    /** Ending takes a press and hold, with ticks as it goes, so a wet wrist cannot end a run. */
    private View holdToEnd() {
        TextView b = button("Hold to end", 90, 254, 300, 88, 34, v -> { });
        Runnable end = () -> { b.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS); endCardio(); };
        Runnable tickHaptic = new Runnable() {
            @Override public void run() { b.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK); main.postDelayed(this, 300); }
        };
        b.setOnTouchListener((v, ev) -> {
            int a = ev.getActionMasked();
            if (a == MotionEvent.ACTION_DOWN) {
                v.setPressed(true);
                b.setText("Keep holding…");
                main.postDelayed(tickHaptic, 0);
                main.postDelayed(end, LiftFlow.HOLD_TO_END_MS);
            } else if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) {
                v.setPressed(false);
                b.setText("Hold to end");
                main.removeCallbacks(end);
                main.removeCallbacks(tickHaptic);
            }
            return true;
        });
        return b;
    }

    private void endCardio() {
        stopTimers();
        // ROUNDS DONE, read before the service forgets the plan at End: the phone logs "4 of 5 rounds" from them. Kept with
        // the workout (23 Dec 2026), so a screen drawn again before Save still sends them.
        WorkoutService.endRounds(System.currentTimeMillis());
        WorkoutService.end(this);
        if (WorkoutService.LIVE.endedAt == 0) WorkoutService.LIVE.endedAt = System.currentTimeMillis();
        showCardioDone();
    }

    private void showCardioDone() {
        begin(Screen.CARDIO_DONE);
        WorkoutService.Live l = WorkoutService.LIVE;
        face.progress(1f, MINT);
        String word = workoutName() + " done";
        say(50, 36, word.length() > 20 ? "Session done" : word, LABEL, 28).max(330);
        long ms = (l.endedAt > 0 ? l.endedAt : System.currentTimeMillis()) - l.startedAt - l.pausedMs;
        at(84, 104).add(LiftFlow.duration(ms), FG, 104, bold()).add(LiftFlow.minWord(ms), LABEL, 32, semibold(), 8).max(400);
        at(190, 38).add(LiftFlow.joined(distanceWords(), LiftFlow.stepsLine(l.steps)), MINT, 30, bold()).max(410);
        int zone = WorkoutService.mostlyZone();
        int minutes = WorkoutService.zoneMinutes(zone);
        String heart = l.zones.readings() > 0 ? "avg " + l.zones.averageBpm() + " bpm" : "";
        // IT STOPPED BY ITSELF (the app was closed, or another app took over): said, with when, so the time above is no surprise.
        if (l.cutShort) say(230, 34, "Recording stopped at " + new SimpleDateFormat("HH:mm", Locale.UK).format(new Date(l.endedAt)), WatchStyle.WARN, 26).max(410);
        else say(230, 34, LiftFlow.joined(heart, LiftFlow.zoneSummary(zone, minutes)), LABEL, 26).max(410);
        // An accidental start must be droppable: quiet, above the one main button.
        TextView discard = button("Discard", 150, 280, 180, 66, 28, v -> { WorkoutService.LIVE.unsaved = false; WorkoutService.forget(this); showHome(); });
        content.reach(discard, 0, 268, 480, EDGE_FROM);
        edge("Save", true, v -> {
            if (zone > 0) logCardio(zone <= 2 ? "easy" : zone == 3 ? "steady" : "hard", zone);
            else showEffort();
        });
    }

    /** With no zone to read the effort from, the phone still needs one: Easy, Steady or Hard. */
    private void showEffort() {
        begin(Screen.EFFORT);
        face.progress(1f, MINT);
        say(58, 42, "How did it feel?", FG, 32);
        answers(new String[] { "Easy", "Steady", "Hard" }, e -> e, e -> logCardio(e.toLowerCase(Locale.UK), 0));
    }

    private void logCardio(String effort, int zone) {
        WorkoutService.Live l = WorkoutService.LIVE;
        boolean sent = false;
        try {
            JSONObject e = new JSONObject();
            e.put("type", "cardio-end");
            e.put("activity", l.activity);
            e.put("startedAt", l.startedAt);
            // When End was held, not when Save was (27 Nov 2026). Since 29 Nov (the lead's review, S4) the REAL End, with
            // the time moving beside it and the pauses below, so the phone reads its figures over the whole window and
            // logs the time moving; a phone older than this reads the End as the workout's end, as before.
            long end = l.endedAt > 0 ? l.endedAt : System.currentTimeMillis();
            e.put("endedAt", end);
            e.put("movingMs", Math.max(0, end - l.startedAt - l.pausedMs));
            e.put("effort", effort);
            if (l.endedRounds >= 0 && l.endedRoundsOf > 0) { e.put("rounds", l.endedRounds); e.put("roundsOf", l.endedRoundsOf); }
            if (zone > 0) e.put("zone", zone);
            if (l.steps >= 0) e.put("steps", l.steps);
            if (l.distanceM >= 0) e.put("distanceM", Math.round(l.distanceM));
            long routeM = WorkoutService.realRouteMetres(l, System.currentTimeMillis());
            if (routeM > 0) e.put("routeM", routeM); // the length of its own real GPS route
            if (l.kcal > 0) e.put("kcal", Math.round(l.kcal));
            if (l.zones.readings() > 0) { e.put("avgBpm", l.zones.averageBpm()); e.put("maxBpm", l.zones.maxBpm()); }
            // THE PAUSES, [start, end] wall-clock ms (B11, the lead's review): so the phone's zone chart can leave them
            // out as the watch does, never holding a reading across one.
            JSONArray pauses = new JSONArray();
            for (long[] p : l.zones.pauses(l.endedAt > 0 ? l.endedAt : System.currentTimeMillis())) pauses.put(new JSONArray().put(p[0]).put(p[1]));
            if (pauses.length() > 0) e.put("pauses", pauses);
            sent = PhoneLink.send(this, e);
            cardioSent = e.optString("id", null);
        } catch (Exception ignored) { /* our own object */ }
        // SAVED NOW: reopening goes to the home again. Not sent (nobody signed in on the phone), it is kept to save later.
        if (sent) { l.unsaved = false; WorkoutService.forget(this); }
        showSaved(sent, "It's logged on your phone.");
    }

    // ---------------------------------------------------------------- TIMER: the phone's timer, shown (1 Dec 2026)

    /*
     * HIS REPORT, 1 Dec 2026: "When starting a timer or round timer on the phone you can't see that timer on the watch.
     * Especially with a round timer, it would be able to see on the watch a similar screen to the phone that shows green
     * amber red and the rounds." The phone sends its timer's anchor and plan whenever it changes (watch-timer.ts); this
     * screen works out the phase from it (PhoneTimer, IntervalFlow's rounds), in the phone's colours, and buzzes as the
     * planned intervals do. The watch shows, the phone controls: Start, Pause, Skip and Reset are the phone's.
     */
    private String timerKey = "off";        // the anchor last acted on
    private Line timerKicker, timerClock;

    /** A note from the phone (or the app opening): follow it. */
    private void onPhoneTimer() {
        // A TIMER TAPPED WHILE THE PHONE WAS OUT OF REACH was not sent (the lead's review M1): said once.
        long dropped = PhoneLink.timerDropped(this);
        if (dropped > TodayStore.timerDropShown(this) && System.currentTimeMillis() - dropped < 600_000) {
            TodayStore.timerDropShown(this, dropped);
            toast(PhoneLink.timerDroppedStart(this) ? "Your phone was out of reach, so that timer didn't start" : "That didn't reach your phone in time, so nothing changed");
        }
        PhoneTimer.State t = TodayStore.readTimer(this);
        // WHAT THE PHONE SAID about a command (a start too late, a timer that had changed, one already running): once.
        if (t.saidAt > TodayStore.timerSaidShown(this) && !t.said.isEmpty() && Math.abs(System.currentTimeMillis() - t.saidAt) <= 60_000) {
            TodayStore.timerSaid(this, t.saidAt);
            toast(t.said);
        }
        // THE SETUP SCREEN OPEN (the lead's review 4): the phone's countdown and sound follow its new note; his edits stay.
        if (screen == Screen.SETUP && setupView != null) { int[] now = TodayStore.timerSetup(this); setupView.settings(now[3], now[4]); }
        String key = PhoneTimer.key(t);
        // The buzzes and the watch face live in TimerService (W-C 3), so they carry on with the app closed.
        // Recorded only once the service took it: a start Android refused is tried again on the next resume (M3).
        if (!key.equals(timerKey) && TimerService.sync(this)) timerKey = key;
        if (!PhoneTimer.live(t)) { if (screen == Screen.TIMER) leaveTimer(); return; }
        if (screen == Screen.TIMER) { showTimer(); return; }
        // Shown by itself only when it has changed since the watch last showed it (kept on disk: a resume or a set note
        // never brings back the same timer), and never over something the timer must not take away.
        boolean busy = WatchSync.busyScreen(screen.name(), false);
        if (!busy && PhoneTimer.autoShow(t, PhoneLink.phoneNow(this), TodayStore.timerSeen(this))) showTimer();
    }

    private void leaveTimer() {
        WorkoutService.Live l = WorkoutService.LIVE;
        if (l.running) backToWorkout(); else showHome();
    }

    /**
     * THE TIMERS HE CAN START FROM THE WATCH (his words, 3 Dec 2026): the phone's round setups (his own first), the
     * countdown lengths the phone offers, the stopwatch and the lap timer. A list the bezel scrolls. Each starts the
     * PHONE's timer (one clock); the timer screen opens when the phone's note comes back.
     */
    private void showTimers() {
        beginList(Screen.TIMERS, "Timers");
        // HIS CHOSEN SETUP SCREEN (4 Dec 2026): rounds, work and rest set on the watch, first in the list.
        tile("Round timer", "Set rounds, work and rest", false, false, v -> showRoundSetup());
        for (String[] r : TodayStore.timerRounds(this)) tile(r[1], r[2], false, false, v -> sendTimer("start", "round", r[0], 0));
        for (int m : TodayStore.timerMinutes(this)) tile(PhoneTimer.minutesLabel(m), "Countdown", false, false, v -> sendTimer("start", "countdown", null, m * 60));
        tile("Stopwatch", "Counts up", false, false, v -> sendTimer("start", "stopwatch", null, 0));
        tile("Lap timer", "Counts up, with laps", false, false, v -> sendTimer("start", "lap", null, 0));
        listButton("Back", v -> showHome());
        refreshBack();
    }

    /** A command for the phone's timer (watch-timer-control.ts reads it); the phone's note brings the screen. */
    private void sendTimer(String cmd, String kind, String key, int seconds) { sendTimer(cmd, kind, key, seconds, null); }

    private RoundSetupView setupView;

    /**
     * THE ROUND TIMER'S SETUP (his chosen design, 4 Dec 2026, "this is better"): drawn by RoundSetup, starting from the
     * phone's last round; the countdown and sound shown are the phone's own settings (shown only when the phone sent them,
     * changed on the phone). Kept as he left it through a screen-off (onResume leaves SETUP alone).
     * START sends the numbers to the phone, which starts its own round timer (one clock); the full-colour timer screen
     * opens when the phone's note comes back.
     */
    private void showRoundSetup() {
        int[] last = TodayStore.timerSetup(this);
        begin(Screen.SETUP);
        face.fill(WatchStyle.BG); // his own design, its ground included
        content.clear();
        setupView = new RoundSetupView(this, RoundSetup.of(last[0], last[1], last[2]), last[3], last[4],
                s -> sendTimer("start", "round", "setup", 0, null, new int[] { s.rounds, s.work, s.rest }));
        content.addView(setupView, match());
    }

    private final Handler startWait = new Handler(Looper.getMainLooper());

    private void sendTimer(String cmd, String kind, String key, int seconds, String target) { sendTimer(cmd, kind, key, seconds, target, null); }

    private void sendTimer(String cmd, String kind, String key, int seconds, String target, int[] round) {
        settle(); // one tap, one command
        long tapped = System.currentTimeMillis();
        try {
            JSONObject e = new JSONObject();
            e.put("type", "timer-cmd");
            e.put("cmd", cmd);
            if (kind != null) e.put("kind", kind);
            if (key != null) e.put("key", key);
            if (seconds > 0) e.put("seconds", seconds);
            if (target != null) e.put("target", target);
            if (round != null) { e.put("rounds", round[0]); e.put("workSeconds", round[1]); e.put("restSeconds", round[2]); }
            e.put("at", tapped);
            PhoneLink.send(this, e);
        } catch (Exception ignored) { /* our own object */ }
        if (!"start".equals(cmd)) return;
        // NEVER SAYS IT STARTED (the lead's review W2): "Sending", and if the phone has not answered within a few
        // seconds (its app closed), the watch says to open it. The timer screen opens when the phone's note comes back.
        toast("Sending to your phone");
        String before = PhoneTimer.key(TodayStore.readTimer(this));
        startWait.removeCallbacksAndMessages(null);
        startWait.postDelayed(() -> {
            if (!PhoneTimer.startAnswered(TodayStore.readTimer(this), before, kind, tapped)) toast("setup".equals(key) ? PhoneTimer.SETUP_NOT_STARTED : PhoneTimer.OPEN_PHONE);
        }, PhoneTimer.START_WAIT_MS);
    }

    private Line timerNext, timerUnlock;
    private boolean wasCounting;
    private LinearLayout timerControls;
    private long unlockedUntil;

    /**
     * THE PHONE'S TIMER, IN FULL COLOUR (W-B, his mock-up of 3 Dec 2026): the whole face in the phase's colour with its
     * own ink, "ROUND 1 OF 8" over a big time, the phase word beside it, one "what's next" line, the heart rate on
     * top. While it runs the controls are locked ("Hold to unlock", a long press shows them for a few seconds) so a
     * sleeve never pauses it; done, a round offers Log session (the phone logs it its own way) and Reset.
     */
    private void showTimer() {
        PhoneTimer.State t = TodayStore.readTimer(this);
        if (!PhoneTimer.live(t)) { leaveTimer(); return; }
        TodayStore.seeTimer(this, PhoneTimer.key(t));
        begin(Screen.TIMER);
        stage = new LinearLayout(this);
        stage.setOrientation(LinearLayout.VERTICAL);
        stage.setGravity(Gravity.CENTER_HORIZONTAL);
        stage.setClipChildren(false); // the tail of a "g" may hang below its own line
        glass.addView(stage, new FrameLayout.LayoutParams(u(480), u(480)));
        space(96);
        timerKicker = line(30).add("", LABEL, 24, bold()).spacing(0.16f).max(360);
        timerClock = line(124).add("0:00", NUM, 120, bold()).add("", NUM, 26, bold(), 10).max(400);
        timerNext = line(34).add("", FG, 26, semibold()).max(360);
        grow();
        timerControls = new LinearLayout(this);
        timerControls.setOrientation(LinearLayout.VERTICAL);
        stage.addView(timerControls, wide());
        timerUnlock = line(44).add("Hold to unlock", FG, 22, semibold()).max(300);
        timerUnlock.setOnLongClickListener(v -> { unlockedUntil = SystemClock.elapsedRealtime() + PhoneTimer.UNLOCK_MS; drawTimer(); return true; });
        // Each control aimed at THIS timer (the lead's review W1): the phone ignores it if the timer has changed since.
        String aim = PhoneTimer.target(t);
        // TWO AT MOST SIDE BY SIDE, a third under them (23 Dec 2026): three across were cut by the round glass.
        String[] all = PhoneTimer.controls(t, PhoneTimer.at(t, PhoneLink.phoneNow(this)));
        boolean two = all.length > 2;
        LinearLayout across = null;
        for (int i = 0; i < all.length; i++) {
            String c = all[i];
            if (i % 2 == 0) {
                across = new LinearLayout(this);
                across.setGravity(Gravity.CENTER);
                LinearLayout.LayoutParams lp = wide();
                lp.topMargin = i > 0 ? u(16) : 0;
                timerControls.addView(across, lp);
            }
            boolean alone = i == all.length - 1 && i % 2 == 0;
            TextView b = small(across, c, alone ? 170 : 172, v -> {
                sendTimer(PhoneTimer.commandOf(c), null, null, 0, aim);
                if ("Log session".equals(c) || "End and log".equals(c)) toast("Finish logging it on your phone");
            });
            float top = two && i > 1 ? 370 : 258, bottom = two && i < 2 ? 370 : 480;
            content.reach(b, alone || i % 2 == 0 ? 0 : 240, top, alone || i % 2 == 1 ? 480 : 240, bottom);
        }
        // Where the pills stand: their middle at the glass's widest that leaves the words above alone.
        timerControls.setPadding(0, 0, 0, two ? u(8) : u(34));
        space(30);
        unlockedUntil = 0;
        drawTimer();
        timerTicker.run();
    }

    private final Runnable timerTicker = new Runnable() {
        @Override public void run() {
            if (screen != Screen.TIMER || inAmbient) return;
            drawTimer();
            // ON THE TIMER'S OWN SECOND (10 Dec 2026, WatchSync rule 3), read on the phone's clock: the watch and the
            // phone change second together, never a ticker's random phase apart.
            PhoneTimer.State t = TodayStore.readTimer(MainActivity.this);
            main.postDelayed(this, PhoneTimer.live(t) ? WatchSync.nextRedrawMs(PhoneTimer.elapsed(t, PhoneLink.phoneNow(MainActivity.this))) : 250);
        }
    };

    private void drawTimer() {
        if (timerClock == null) return;
        PhoneTimer.State t = TodayStore.readTimer(this);
        if (!PhoneTimer.live(t)) return;
        PhoneTimer.View v = PhoneTimer.at(t, PhoneLink.phoneNow(this));
        boolean clockOnly = "clock".equals(v.phase);
        // IT JUST FINISHED: the two minutes the screen stays on count from now, so he sees it done.
        boolean counting = PhoneTimer.counting(t, PhoneLink.phoneNow(this), 0);
        if (wasCounting && !counting) lastActivityAt = SystemClock.elapsedRealtime();
        wasCounting = counting;
        // A stopwatch or lap timer keeps the app's own look; the phases fill the face with their colour and ink.
        int fill = clockOnly ? 0 : WatchStyle.phaseColor(PhoneTimer.colour(v));
        int ink = clockOnly ? NUM : WatchStyle.phaseInk(PhoneTimer.colour(v));
        face.fill(fill);
        face.heartAt(60f, 30f, true, clockOnly ? 0 : ink);
        timerKicker.text(PhoneTimer.headline(t, v));
        timerKicker.color(clockOnly ? LABEL : ink);
        timerClock.text(LiftFlow.duration(clockOnly ? v.ms : v.ms + 999), PhoneTimer.phaseWord(v));
        timerClock.colorAll(ink);
        timerNext.text(PhoneTimer.next(t, v));
        timerNext.color(clockOnly ? FG : ink);
        boolean locked = PhoneTimer.locked(t, v) && SystemClock.elapsedRealtime() > unlockedUntil;
        timerControls.setVisibility(locked ? View.GONE : View.VISIBLE);
        timerUnlock.setVisibility(locked ? View.VISIBLE : View.GONE);
        timerUnlock.color(clockOnly ? FG : ink);
        if (clockOnly) face.progress(0f, MINT); else face.noRing();
        redrawLive();
    }

    // ---------------------------------------------------------------- live figures

    private void tick() {
        main.removeCallbacks(ticker);
        main.postDelayed(ticker, 500);
    }

    private final Runnable ticker = new Runnable() {
        @Override public void run() {
            if (screen != Screen.CARDIO && screen != Screen.PAUSED && screen != Screen.REST && screen != Screen.LOG && homeClock == null) return;
            if (inAmbient) return; // ambient redraws once a minute on its own; resumeTickers starts this again
            WorkoutService.endIdle(MainActivity.this); // left on screen with no reading coming in to notice it
            if (screen == Screen.REST && resting() && WorkoutService.LIVE.restEndsAt <= SystemClock.elapsedRealtime() && !inAmbient) {
                // 0:00: the service buzzes long; the screen goes straight on.
                endRest();
                return;
            }
            redrawLive();
            // A REST REDRAWS ON ITS OWN SECOND (WatchSync rule 3), so it changes with the phone's.
            long left = WorkoutService.LIVE.restEndsAt - SystemClock.elapsedRealtime();
            main.postDelayed(this, screen == Screen.REST && resting() ? WatchSync.nextRedrawMs(-left) : 500);
        }
    };

    private void stopTimers() { main.removeCallbacksAndMessages(null); }

    /** The screens that show the heart rate; only while something runs, and only a fresh reading. */
    private boolean heartScreen() {
        return screen == Screen.LOG || screen == Screen.REST && restWord.isEmpty() || screen == Screen.CARDIO || screen == Screen.TIMER;
    }

    private void redrawLive() {
        WorkoutService.Live l = WorkoutService.LIVE;
        ambientWhileRunning();
        applyKeepOn();
        // Only a fresh reading is shown (his brief "Hide the pill if there's no reading").
        boolean fresh = l.running && l.bpm > 0 && System.currentTimeMillis() - l.bpmAt <= WorkoutService.HR_HOLD_MS;
        face.heart(heartScreen() && fresh, l.bpm, fresh ? Zones.zoneOf(l.bpm, TodayStore.estimatedMax(this), TodayStore.restingBpm(this)) : 0);
        if (inAmbient) { drawAmbient(); return; }
        if (screen == Screen.HOME && homeClock != null) homeClock.text(LiftFlow.duration("lift".equals(l.kind) && l.endedAt == 0 ? System.currentTimeMillis() - l.startedAt : WorkoutService.activeMs()));
        if (screen == Screen.REST && restClock != null) {
            // The service buzzes (10s before and at the end, screen on or off); the screen only shows it.
            long left = Math.max(0, l.restEndsAt - SystemClock.elapsedRealtime());
            restClock.text(restWord + LiftFlow.duration(left + 999));
            face.progress(l.restTotalMs > 0 ? left / (float) l.restTotalMs : 0f, WatchStyle.VIOLET);
        }
        if (screen == Screen.CARDIO && clock != null) {
            if (planned()) {
                IntervalFlow.Phase ph = phaseNow();
                boolean work = ph.work || ph.done;
                cardioKicker.text(IntervalFlow.kicker(ph, l.effort));
                cardioKicker.color(work ? MINT : WatchStyle.VIOLET);
                // Done: the clock shows the whole session; otherwise this round's time left.
                clock.text(LiftFlow.duration(ph.done ? WorkoutService.activeMs() : ph.leftMs + 999));
                goal.text(IntervalFlow.line(ph, l.pMinutes));
                distance.text(LiftFlow.joined(distanceWords(), LiftFlow.stepsLine(l.steps)));
                face.progress(ph.done ? 1f : ph.phaseMs > 0 ? 1f - ph.leftMs / (float) ph.phaseMs : 0f, work ? MINT : WatchStyle.VIOLET);
            } else {
                clock.text(LiftFlow.duration(WorkoutService.activeMs()));
                // THE FIVE ZONES ROUND THE EDGE, the one he is in lit; a plain ring when the phone sends no scale to read them by.
                boolean known = Zones.zoneOf(1, TodayStore.estimatedMax(this), TodayStore.restingBpm(this)) > 0;
                if (known) face.zones(fresh ? Zones.zoneOf(l.bpm, TodayStore.estimatedMax(this), TodayStore.restingBpm(this)) : 0); else face.progress(0f, MINT);
                // STEPS ON FOOT (his report 29 Nov 2026, "the watch screen isn't showing steps"): under the distance.
                distance.text(distanceWords());
                steps.text(LiftFlow.stepsLine(l.steps));
            }
        }
        if (screen == Screen.PAUSED) {
            float f = planned() ? Math.min(1f, WorkoutService.activeMs() / (l.pMinutes * 60_000f)) : 0f;
            face.progress(f, WatchStyle.VIOLET);
        }
    }

    // ---------------------------------------------------------------- permissions

    private boolean hasHeartPermission() { return heartAllowed(this); }

    /** Whether the watch may read heart rate (a weights workout starts nothing without it). */
    static boolean heartAllowed(android.content.Context c) {
        return c.checkSelfPermission(heartPermission()) == PackageManager.PERMISSION_GRANTED;
    }

    /** Wear OS 6 (Android 16) reads heart rate under a health permission; older under BODY_SENSORS. */
    private static String heartPermission() {
        return Build.VERSION.SDK_INT >= 36 ? "android.permission.health.READ_HEART_RATE" : Manifest.permission.BODY_SENSORS;
    }

    /**
     * Start was tapped without the heart-rate permission: ask, and if the watch will no longer ask (he said "don't ask
     * again"), say where to switch it on rather than doing nothing (27 Nov 2026 review).
     */
    private void askForHeart() {
        if (asked && !shouldShowRequestPermissionRationale(heartPermission())) {
            toast("Heart rate is off for this app. Switch it on in the watch's Settings, Apps, Personal TrAIner, Permissions.");
            return;
        }
        askPermissions();
    }

    private boolean asked;

    private void askPermissions() {
        asked = true;
        List<String> want = new ArrayList<>();
        want.add(heartPermission());
        want.add(Manifest.permission.ACTIVITY_RECOGNITION);
        // Location for the route of a walk, jog or run (his ruling 28 Nov 2026, "Save the route"). Saying no only means
        // no map: the workout still records.
        // BOTH, never precise alone (23 Dec 2026, Android's own rule since 12): some watches ignored the question otherwise.
        want.add(Manifest.permission.ACCESS_FINE_LOCATION);
        want.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        if (Build.VERSION.SDK_INT >= 33) want.add(Manifest.permission.POST_NOTIFICATIONS);
        List<String> missing = new ArrayList<>();
        for (String p : want) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) missing.add(p);
        if (!missing.isEmpty()) requestPermissions(missing.toArray(new String[0]), 7);
    }

    // ---------------------------------------------------------------- drawing, in the design's units

    /** A fresh screen: the old one's timers stopped, the face cleared, an empty round of glass. */
    private void begin(Screen next) {
        if (screen != next) { restClock = null; clock = null; lastActivityAt = SystemClock.elapsedRealtime(); settle(); }
        screen = next;
        homeClock = null; circuitOpen = false; cardioIsHome = false;
        refreshBack();
        stopTimers();
        content.clear();
        scroll = null;
        face.none();
        // WHILE LIFTING THE HEART RATE IS A NUMBER, NEVER A ZONE (his "Build A"): one colour whatever it reads. Cardio names the zone.
        if (next == Screen.LOG || next == Screen.REST) face.heartAt(51f, 28f, false, WatchStyle.HEART);
        face.fill(0);
        if (!heartScreen()) face.heart(false, 0, 0);
        edge = null; stage = null;
        glass = new FrameLayout(this);
        glass.setClipChildren(false); // the tail of a "g" may hang below its own line
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(480), u(480), Gravity.CENTER);
        content.addView(glass, lp);
        ambientWhileRunning();
        redrawLive();
        applyKeepOn();
    }

    private int u(float units) { return Math.round(units * unit); }

    private static FrameLayout.LayoutParams match() { return new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT); }

    private static LinearLayout.LayoutParams wide() { return new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT); }

    private LinearLayout.LayoutParams centred(int w, int h) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(u(w), u(h));
        lp.gravity = Gravity.CENTER_HORIZONTAL;
        return lp;
    }

    private void space(int units) { stage.addView(new View(this), new LinearLayout.LayoutParams(1, u(units))); }

    /** The design's "margin-top: auto": what is below sits at the foot of the face. */
    private void grow() { stage.addView(new View(this), new LinearLayout.LayoutParams(1, 0, 1f)); }

    /**
     * A name that may be long: on one line while it reads at two thirds of its size or more, else shared over two inside the
     * same height, so "Single-Arm Half-Kneeling Landmine Press" is never drawn too small to read. `onClick` with the band of
     * the face it answers to (from, to), or null.
     */
    private void name(String words, float y, float height, int size, int color, int max, View.OnClickListener onClick, int from, int to) {
        String[] halves = LiftFlow.evenLines(words);
        Line one = new Line(this, unit, height).add(words, color, size, bold()).max(max);
        View taps;
        if (halves[0].isEmpty() || size * one.shrink() >= Math.min(size, 24)) taps = at(y, height).add(words, color, size, bold()).max(max);
        else {
            float h = height * 0.62f, small = Math.max(22, size * 0.68f);
            at(y - height * 0.16f, h).add(halves[0], color, small, bold()).max(max);
            taps = at(y - height * 0.16f + h, h).add(halves[1], color, small, bold()).max(max);
            taps.setContentDescription(words); // read out whole
        }
        if (onClick == null) return;
        taps.setOnClickListener(onClick);
        content.reach(taps, 0, from, 480, to);
    }

    private void fitAgain(TextView t, float size, int width) {
        float px = size * unit * textScale(), room = u(width - 26);
        android.text.TextPaint p = new android.text.TextPaint(t.getPaint());
        p.setTextSize(px);
        float w = p.measureText(t.getText().toString());
        t.setTextSize(TypedValue.COMPLEX_UNIT_PX, w > room ? px * room / w : px);
    }

    private Line line(int height) {
        Line l = new Line(this, unit, height);
        stage.addView(l, wide());
        return l;
    }

    /** An empty line across the glass, its box `h` tall from `y` (the design's own coordinates). */
    private Line at(float y, float h) { return place(0, y, 480, h); }

    private Line place(float x, float y, float w, float h) {
        Line l = new Line(this, unit, h);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(w), FrameLayout.LayoutParams.WRAP_CONTENT);
        lp.leftMargin = u(x); lp.topMargin = u(y);
        glass.addView(l, lp);
        return l;
    }

    private Line say(float y, float h, String words, int color, float size) { return at(y, h).add(words, color, size, semibold()).max(400); }

    /** A workout's name over two lines, the second in mint; one word stands alone, larger, in the middle of their room. */
    private void title(String words, int y, int h, int size) {
        String[] t = LiftFlow.titleLines(words);
        if (t[0].isEmpty()) { at(y + h * 0.3f, h * 1.3f).add(t[1], MINT, size * 1.3f, bold()).max(400); return; }
        at(y, h).add(t[0], FG, size, bold()).max(400);
        at(y + h, h).add(t[1], MINT, size, bold()).max(410);
    }

    /** Where the weight's half of the glass ends and the reps' begins. */
    private float pairSplit;

    /** "82.5 × 8", big and side by side, both the same size, as large as the glass allows here. Returns the two numbers. */
    private Line[] pair(String a, String b, float y, float size, int second) {
        android.text.TextPaint p = new android.text.TextPaint();
        p.setTypeface(bold());
        p.setTextSize(100);
        float wa = p.measureText(a) / 100, wb = p.measureText(b) / 100, wx = p.measureText("×") / 100 * 0.5f, gap = 0.15f;
        float all = wa + wb + wx + 2 * gap, far = Math.abs(y + size * 0.55f - 240) + size * 0.36f;
        float drawn = Math.min(size, (2 * (float) Math.sqrt(Line.INSIDE_RING * Line.INSIDE_RING - far * far) - 6) / all);
        float h = size * 1.1f, x = 240 - all * drawn / 2;
        Line one = place(x - 6, y, wa * drawn + 12, h).add(a, FG, drawn, bold()).max(600);
        x += (wa + gap) * drawn;
        place(x - 6, y, wx * drawn + 12, h).add("×", MUTED, drawn * 0.5f, bold()).max(600);
        pairSplit = x + wx * drawn / 2;
        x += (wx + gap) * drawn;
        return new Line[] { one, place(x - 6, y, wb * drawn + 12, h).add(b, second, drawn, bold()).max(600) };
    }

    /** The unit under one of the two numbers. */
    private void under(Line number, float y, String unitWord) {
        FrameLayout.LayoutParams n = (FrameLayout.LayoutParams) number.getLayoutParams();
        place((n.leftMargin + n.width / 2f) / unit - 60, y, 120, 30).add(unitWord, LABEL, 26, semibold()).max(116);
    }

    /** Words between the two side keys, over as many lines as they need. */
    private void between(String words) {
        TextView t = new TextView(this);
        t.setText(words);
        t.setTextSize(TypedValue.COMPLEX_UNIT_PX, 20 * unit);
        t.setTypeface(semibold());
        t.setTextColor(LABEL);
        t.setGravity(Gravity.CENTER);
        t.setIncludeFontPadding(false);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(200), u(92));
        lp.leftMargin = u(140); lp.topMargin = u(268);
        glass.addView(t, lp);
    }

    private android.graphics.Typeface medium() { return WatchStyle.medium(this); }
    private android.graphics.Typeface semibold() { return WatchStyle.semibold(this); }
    private android.graphics.Typeface bold() { return WatchStyle.bold(this); }

    private TextView pill(String words, int size, int color, Drawable background) {
        TextView t = new TextView(this);
        t.setText(words);
        t.setTextSize(TypedValue.COMPLEX_UNIT_PX, size * unit);
        t.setTypeface(bold());
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        t.setIncludeFontPadding(false);
        t.setSingleLine(true);
        t.setBackground(background);
        t.setClickable(true);
        t.setFocusable(true);
        return t;
    }

    /** THE ONE MAIN ACTION, on the foot of the glass (EdgeButton): `go` is the thing to do, else a way out of a wait. One a screen. */
    private void edge(String words, boolean go, View.OnClickListener onClick) {
        if (edge != null) glass.removeView(edge);
        edge = new EdgeButton(this, unit, words, go, 36);
        edge.setOnClickListener(onClick);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(480), u(EdgeButton.HEIGHT));
        lp.topMargin = u(EdgeButton.TOP);
        glass.addView(edge, lp);
        content.reach(edge, 0, EDGE_FROM, 480, 480);
    }
    private EdgeButton edge;

    /** The glass from the top down, shared so every control answers to 48 dp: the numbers, the side keys, the edge button. */
    private static final int NUMBERS_FROM = 146, NUMBERS_TO = 300, KEYS_FROM = 252, EDGE_FROM = 364;

    /** A side key: which half of its band it answers to. BOTH stands on the right with the whole band; MIDDLE in the middle. */
    private static final int LEFT = 0, RIGHT = 1, MIDDLE = 2, BOTH = 3;

    private static int keyX(int side) { return side == LEFT ? 48 : side == MIDDLE ? 196 : 344; }

    private void keyReach(View v, int side) { content.reach(v, side == RIGHT ? 240 : 0, KEYS_FROM, side == LEFT ? 240 : 480, EDGE_FROM); }

    private TextView key(int side, String words, String says, View.OnClickListener onClick) {
        TextView t = button(words, keyX(side), 266, 88, 88, 28, onClick);
        t.setContentDescription(says);
        keyReach(t, side);
        return t;
    }

    private void iconKey(int side, int icon, String says, View.OnClickListener onClick) {
        ImageView b = round(keyX(side), 266, 88, icon, 22);
        b.setContentDescription(says);
        b.setOnClickListener(onClick);
        keyReach(b, side);
    }

    /** A round key with a drawing on it. */
    private ImageView round(int x, int y, int d, int icon, int pad) {
        ImageView b = new ImageView(this);
        b.setImageResource(icon);
        b.setImageTintList(ColorStateList.valueOf(FG));
        b.setPadding(u(pad), u(pad), u(pad), u(pad));
        b.setScaleType(ImageView.ScaleType.FIT_CENTER);
        b.setBackground(WatchStyle.outlinePill(u(d / 2f), 2 * unit, WatchStyle.CARD));
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(d), u(d));
        lp.leftMargin = u(x); lp.topMargin = u(y);
        glass.addView(b, lp);
        return b;
    }

    /** A pill with words on it, placed on the glass. */
    private TextView button(String words, int x, int y, int w, int h, int size, View.OnClickListener onClick) {
        TextView t = pill(words, size, FG, WatchStyle.outlinePill(u(h / 2f), 2 * unit, WatchStyle.CARD));
        t.setOnClickListener(onClick);
        fitAgain(t, size, w);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(w), u(h));
        lp.leftMargin = u(x); lp.topMargin = u(y);
        glass.addView(t, lp);
        return t;
    }

    private TextView small(LinearLayout parent, String words, int width, View.OnClickListener onClick) {
        TextView t = pill(words, 28, FG, WatchStyle.outlinePill(u(32), 2 * unit, WatchStyle.CARD));
        t.setOnClickListener(onClick);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(u(width), u(64));
        lp.leftMargin = u(6); lp.rightMargin = u(6);
        fitAgain(t, 28, width);
        parent.addView(t, lp);
        return t;
    }

    /** A row of a list: the pill as designed, in a row a whole 48 dp tall that all answers to a finger. */
    private void listButton(String words, View.OnClickListener onClick) {
        TextView t = pill(words, 30, FG, WatchStyle.outlinePill(u(48), 2 * unit, WatchStyle.GROUND));
        t.setOnClickListener(onClick);
        t.setContentDescription(words);
        fitAgain(t, 30, 380);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, Math.max(u(96), finger()));
        lp.topMargin = u(10);
        stage.addView(t, lp);
    }

    /** 48 dp, pixels. */
    private int finger() { return (int) Math.ceil(TouchLayout.MIN_DP * getResources().getDisplayMetrics().density); }

    /** A row of a list: a name, a line under it, a tick when it is done, a white outline where he is. */
    private void tile(String name, String sub, boolean finished, boolean here, View.OnClickListener onClick) {
        LinearLayout t = new LinearLayout(this);
        t.setGravity(Gravity.CENTER_VERTICAL);
        t.setMinimumHeight(Math.max(u(100), finger()));
        t.setBackground(WatchStyle.outlinePill(u(50), 2 * unit, WatchStyle.CARD, here ? FG : WatchStyle.CARD));
        t.setPadding(u(36), u(10), u(30), u(12));
        LinearLayout words = new LinearLayout(this);
        words.setOrientation(LinearLayout.VERTICAL);
        TextView n = new TextView(this);
        n.setText(name);
        n.setTextSize(TypedValue.COMPLEX_UNIT_PX, 30 * unit * textScale());
        n.setTypeface(bold());
        n.setTextColor(finished ? LABEL : FG);
        n.setIncludeFontPadding(false);
        TextView s = new TextView(this);
        s.setText(sub);
        s.setTextSize(TypedValue.COMPLEX_UNIT_PX, 23 * unit * textScale());
        s.setTypeface(medium());
        s.setTextColor(finished ? MINT : LABEL);
        words.addView(n);
        words.addView(s);
        t.addView(words, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        if (finished) {
            ImageView ic = new ImageView(this);
            ic.setImageResource(R.drawable.ic_check);
            ic.setImageTintList(ColorStateList.valueOf(MINT));
            t.addView(ic, new LinearLayout.LayoutParams(u(44), u(44)));
        }
        if (onClick != null) t.setOnClickListener(onClick);
        LinearLayout.LayoutParams lp = wide();
        lp.topMargin = u(10);
        stage.addView(t, lp);
    }
}
