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
        t.setBackground(GlassPill.of(u(40), unit, false));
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
    private static final int DIAL_FROM = 154, DIAL_TO = 266;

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
        int done = 0, total = 0, whole = 0;
        for (TodayStore.Exercise x : s.exercises) { int d = TodayStore.done(this, x); done += d; total += x.sets; if (d >= x.sets) whole++; }
        // FINISHED ON THE PHONE (or here): done, with whatever sets were left still his to go on with.
        boolean over = done >= total || TodayStore.finishedToday(TodayStore.rawToday(this));
        boolean circuit = s.circuitKey != null;
        boolean onPhone = done < total && phoneStartFollow(false) != WatchSync.FOLLOW_NONE;
        // THE PHONE'S HOME, ON THE GLASS: today's figure, the workout's name in front of its feet, cardio and timers either side.
        boolean body = s.figure != null && !circuit;
        if (body) {
            face.figure(s.figure);
            workoutTitle(s.title);
            String[] line = LiftFlow.sessionLines(s.exercises);
            say(320, 30, onPhone ? "Running on your phone" : over ? "Session done" : done > 0 ? whole + " of " + s.exercises.size() + " lifts done" : line[0] + ", " + line[1], onPhone ? MINT : LABEL, 24).max(270);
            sideKey(34, R.drawable.ic_run, "Cardio", v -> showCardioStart());
            sideKey(366, R.drawable.ic_timer, "Timers", v -> showTimers());
        } else if (onPhone) say(circuit ? 48 : 56, 30, "Running on your phone", MINT, 22); else cap(circuit ? 62 : 70, over ? "Today" : LiftFlow.dayName(java.util.Calendar.getInstance()), LABEL);
        if (body) { /* drawn above */ }
        else if (circuit) {
            title(s.title, 80, 48, 44);
            // HIS CIRCUIT AS WELL AS THE PLAN'S SESSION (WA1): one tap to its start screen.
            TextView circ = button(s.circuitName + " ›", 66, 180, 348, 64, 27, v -> showCircuit(TodayStore.read(this)));
            content.reach(circ, 0, 174, 480, KEYS_FROM);
        } else {
            title(s.title, 90, 58, 54);
            String[] line = LiftFlow.sessionLines(s.exercises);
            say(208, 32, over ? "Session done" : line[0] + ", " + line[1], LABEL, 25).max(380);
        }
        if (!body) homeKeys(true);
        if (over && done > 0 && done < total) edge("Continue", false, v -> startLift());
        else if (done < total) edge(onPhone ? "Follow it here" : done > 0 ? "Continue" : "Start workout", true, v -> startLift());
        else edge("Summary", false, v -> showSummary());
    }

    /** CARDIO AND TIMERS, the two side keys. Timers are the phone's own presets, on its own clock. */
    private void homeKeys(boolean cardio) {
        if (cardio) keyReach(iconPill(64, 252, 170, 78, R.drawable.ic_run, "Cardio", 26, v -> showCardioStart()), LEFT);
        keyReach(iconPill(cardio ? 246 : 155, 252, 170, 78, R.drawable.ic_timer, "Timers", 26, v -> showTimers()), cardio ? RIGHT : BOTH);
    }

    /** A round key beside the figure, answering to its own third of the glass. */
    private void sideKey(int x, int icon, String says, View.OnClickListener onClick) {
        ImageView b = round(x, 180, 80, icon, 20);
        b.setImageTintList(ColorStateList.valueOf(MINT));
        b.setContentDescription(says);
        b.setOnClickListener(onClick);
        content.reach(b, x < 240 ? 0 : 330, 160, x < 240 ? 150 : 480, 284);
    }

    /** The workout's name under its figure: one line while it reads large, else two. */
    private void workoutTitle(String words) {
        String[] t = LiftFlow.titleLines(words);
        float k = keeps(words, 290, 48, bold());
        if (t[0].isEmpty() || k * 48 >= 35) { at(261, 58).add(words, NUM, 48, bold()).glow(WatchStyle.GROUND).max(372); return; }
        float size = 38 * Math.min(1f, Math.min(keeps(t[0], 255, 38, bold()), keeps(t[1], 295, 38, bold())));
        at(236, 42).add(t[0], NUM, size, bold()).glow(WatchStyle.GROUND).max(390);
        at(277, 42).add(t[1], NUM, size, bold()).glow(WatchStyle.GROUND).max(380);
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
        cap(70, WorkoutService.paused() ? "Paused" : "In progress", MINT);
        String name = workoutName();
        boolean one = LiftFlow.titleLines(name)[0].isEmpty();
        title(name, 90, 54, 50);
        // A one-word name leaves room for a bigger clock.
        homeClock = one ? at(166, 80).add("", NUM, 72, bold()).glow(WatchStyle.GLOW).max(380) : at(200, 46).add("", NUM, 42, bold()).glow(WatchStyle.GLOW).max(380);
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
        cap(70, "In progress", MINT);
        title(workoutName(), 90, 52, 48);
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
        cap(68, "Your circuit", LABEL);
        title(s.circuitName, 84, 50, 46);
        if (!s.circuitLine.isEmpty()) say(184, 30, s.circuitLine, FG, 25).max(390);
        if (!s.circuitWarmUp.isEmpty()) say(212, 28, s.circuitWarmUp, LABEL, 22).max(390);
        homeKeys(true);
        final String key = s.circuitKey;
        edge("Start circuit", true, v -> sendTimer("start", "round", key, 0));
    }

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
        // THE LIFT OVER IT ALL, the heart rate under its name, then the set itself: as big as a long name leaves room for.
        float beats = head(x.name, v -> showList(), 24, NUMBERS_FROM, 3), middle = 186 + (beats - 103) * 0.35f, size = beats < 105 ? 112 : beats < 115 ? 106 : 96;
        // A LIFT ON A BAR SHOWS THE BAR (the phone's, 1 Jan 2027), where the name and what is still to be sent leave it room.
        String toSend = PhoneLink.pendingLine(this, s.date);
        boolean bar = x.bar > 0 && !x.byFeel && toSend.isEmpty() && beats < 115 && LoadedBar.side(kg, x.bar) != null;
        if (bar) { middle = beats + 62; size = beats < 105 ? 92 : 84; }
        face.heartAt(beats, 26f, false, WatchStyle.HEART);
        String[] load = x.kg >= 0 ? LiftFlow.loadParts(x.load, kg) : null;
        boolean hold = LiftFlow.timed(x.reps);
        String counted = hold ? "sec" : reps == 1 ? "rep" : "reps";
        if (load != null) {
            // WEIGHT × REPS, side by side (his "Build A"): a tap on either changes it, on a screen that logs the set too.
            Line[] n = pair(LiftFlow.kgShown(kg, x.byFeel), String.valueOf(reps), middle - size * 0.55f, size, MINT);
            say(bar ? middle + size * 0.42f : 240, bar ? 24 : 30, load[1] + (load[2].isEmpty() ? "" : " " + load[2]) + " × " + counted, LABEL, bar ? 20 : 23);
            if (bar) loadedBar(beats < 105 ? 251 : 255, 48).show(kg, x.bar);
            n[0].setOnClickListener(v -> showEdit(x, true));
            n[0].setContentDescription(x.byFeel && kg <= 0 ? "No weight set. Tap to set one" : "Weight " + LiftFlow.kgText(kg) + " kg. Tap to change");
            n[1].setOnClickListener(v -> showEdit(x, false));
            n[1].setContentDescription(LiftFlow.repsText(reps, x.reps) + ". Tap to change");
            float split = pairSplit;
            content.reach(n[0], 0, NUMBERS_FROM, split, NUMBERS_TO);
            content.reach(n[1], split, NUMBERS_FROM, 480, NUMBERS_TO);
        } else {
            // Bodyweight or a hold: the reps are the number that matters.
            Line big = at(middle - size * 0.55f, size * 1.1f).add(String.valueOf(reps), MINT, size, bold()).add(counted, LABEL, 30, semibold(), 10).glow(WatchStyle.alpha(MINT, 0.4f)).max(390);
            big.setOnClickListener(v -> showEdit(x, false));
            big.setContentDescription(LiftFlow.repsText(reps, x.reps) + ". Tap to change");
            content.reach(big, 0, NUMBERS_FROM, 480, NUMBERS_TO);
            say(240, 30, bodyLoad(x), LABEL, 23).max(380);
        }
        // UNDER THEM: the sets as bars and in words, then the set before as he did it; on a lift's first set, which lift this is.
        TodayStore.Logged before = TodayStore.setBefore(this, x, setNumber);
        String below = before == null ? "" : LiftFlow.previousLine(setNumber, before.kg, before.reps, x.kg >= 0 && !(x.byFeel && before.kg <= 0), x.reps);
        if (setNumber == 1) below = LiftFlow.exerciseOf(s.exercises, x);
        underLines(LiftFlow.setOf(setNumber, x.sets), SetBars.of(setStates(x)), below, toSend, bar);
        // A HOLD IS RUN, NOT TYPED (his live session 4 Dec 2026): "Start 40s", the countdown on the wrist, then logged.
        edge(hold ? LiftFlow.holdStart(reps, x.perSide) : "Log set", true, v -> { if (hold) showHold(x, reps); else setDone(s, x, kg, reps); });
        redrawLive();
        tick();
    }

    /**
     * Over the button: the sets as bars, which one this is, and one quiet line. SETS NOT YET SAVED ON THE PHONE (10 Dec 2026)
     * take the bars' place, said so a set that has not landed is never a surprise; with something for him to do ("... · open
     * the app on your phone") they take the quiet line as well.
     */
    private void underLines(String set, int[] bars, String below, String waiting, boolean low) {
        if (low) {
            bars(288, 216, bars);
            say(305, 26, set, FG, 23).max(240);
            if (!below.isEmpty()) say(330, 24, below, LABEL, 20).max(below.length() > 20 ? 236 : 200);
            return;
        }
        String[] w = waiting.split(" · ", 2);
        if (w.length > 1) {
            say(268, 26, w[0], LABEL, 21).max(300);
            say(294, 24, w[1], LABEL, 20).max(290);
            say(322, 28, set, FG, 23).max(210);
            return;
        }
        if (waiting.isEmpty()) bars(277, 270, bars); else say(268, 26, waiting, LABEL, 21).max(300);
        // The glass narrows toward the button: the longer of the two lines stands over the shorter.
        boolean wide = below.length() > 20;
        say(wide ? 317 : 293, 30, set, FG, wide ? 23 : 25).max(wide ? 200 : 240);
        if (!below.isEmpty()) say(wide ? 293 : 324, 26, below, LABEL, wide ? 21 : 20).max(wide ? 270 : 200);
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
        face.track(272, 260);
        holdKicker = at(72, 40).add("", LABEL, 29, bold()).max(300);
        holdClock = at(114, 150).add("", NUM, 150, bold()).add("s", LABEL, 40, semibold(), 8).glow(WatchStyle.GLOW).max(390);
        name(x.name, 292, 36, 27, LABEL, 380, null, 0, 0);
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
            face.progress(h[0] == LiftFlow.HOLD_ON ? 1f - h[2] / (float) Math.max(1, l.holdTarget) : 0f, MINT);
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
        cap(72, LiftFlow.ONE_SIDE_KICKER, LABEL);
        at(94, 116).add(String.valueOf(seconds), NUM, 112, bold()).add("s", LABEL, 38, semibold(), 8).glow(WatchStyle.GLOW).max(400);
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
     * and "Skip" sit beside it.
     */
    private void showWarmup(TodayStore.Session s, TodayStore.Exercise x) {
        begin(Screen.LOG);
        int total = x.warmReps.length;
        int n = LiftFlow.warmupNumber(x, state);
        int left = LiftFlow.warmupsLeft(x, state);
        float row = head(x.name, v -> showList(), 24, KEYS_FROM, 3), size = row < 105 ? 104 : row < 115 ? 96 : 88, y = 184 + (row - 103) * 0.4f - size * 0.55f;
        // The beats stand under what it builds toward, where the build-up leaves them room.
        face.heartAt(336f, 24f, false, WatchStyle.HEART);
        say(row - 17, 34, LiftFlow.warmupOf(LiftFlow.warmupPlace(x, n), total), WatchStyle.VIOLET, 25);
        double kg = LiftFlow.warmupKg(x, n);
        int reps = LiftFlow.warmupReps(x, n);
        if (kg >= 0) {
            String[] load = LiftFlow.loadParts(x.load, kg);
            pair(load[0], String.valueOf(reps), y, size, NUM);
            say(238, 28, load[1] + (load[2].isEmpty() ? "" : " " + load[2]) + " × reps", LABEL, 22).max(200);
        } else {
            at(y, size * 1.1f).add(reps > 0 ? String.valueOf(reps) : "—", NUM, size, bold()).add(reps == 1 ? "rep" : "reps", LABEL, 30, semibold(), 10).glow(WatchStyle.GLOW).max(390);
            // A row with no weight on a lift that takes one is "Weight by feel", as the rest screen says (review S3).
            say(238, 28, LiftFlow.warmupByFeel(x, n) ? "Weight by feel" : bodyLoad(x), LABEL, 22).max(200);
        }
        say(284, 32, LiftFlow.warmupThen(x, x.kg >= 0 ? TodayStore.kg(this, x) : -1), LABEL, 24).max(170);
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
            face.light(WatchStyle.LIGHT_REST);
            Line ask = say(70, 40, LiftFlow.EFFORT_ASK, FG, 27).max(300);
            ask.setOnClickListener(v -> showList());
            content.reach(ask, 0, 0, 480, 108);
            restClock = at(418, 32).add("", WatchStyle.VIOLET, 25, semibold()).foot().max(200);
            answers(LiftFlow.EFFORTS, e -> LiftFlow.effortLabel(e), e -> sendEffort(s, was, e));
            redrawLive();
            tick();
            return;
        }
        restWord = "";
        // WHAT COMES NEXT, ENOUGH TO SET UP WITHOUT THE PHONE (his watch report, 1 Dec 2026): which set, its weight and reps, the
        // numbers the next set's screen opens on; a new lift is announced here, by name, since its own screen went.
        boolean newLift = x != null && (was == null || !x.id.equals(was.id));
        String waiting = s == null ? "" : PhoneLink.pendingLine(this, s.date);
        if (waiting.isEmpty() && was != null) waiting = LiftFlow.effortStatus(felt, was.felt);
        boolean told = !waiting.isEmpty();
        face.light(WatchStyle.LIGHT_REST);
        // THE BEATS STAND OVER THE BUTTON; with something to say there, or a new lift to name, they take the heading's place.
        boolean beatsUp = told || newLift;
        face.heartAt(beatsUp ? 62f : 344f, 26f, false, WatchStyle.HEART);
        if (!beatsUp) cap(74, "Rest", WatchStyle.LILAC);
        face.track(newLift ? 158 : told ? 196 : 228, newLift ? 250 : 300);
        restClock = at(newLift ? 78 : told ? 80 : 86, newLift ? 74 : told ? 108 : 132).add("", NUM, newLift ? 78 : told ? 106 : 132, bold()).glow(WatchStyle.GLOW).max(390);
        restClock.setOnClickListener(v -> showList());
        // The whole of the clock and the name opens the list.
        content.reach(restClock, 0, 0, 480, KEYS_FROM);
        if (x == null) say(told ? 228 : 276, 40, LiftFlow.LAST_REST_LINE, MINT, 30).max(told ? 400 : 190);
        else {
            String load = LiftFlow.upNextLoad(x, state, workKg(x), TodayStore.reps(this, x)), up = LiftFlow.nextUp(x, state, newLift);
            if (newLift) {
                say(168, 24, up, WatchStyle.LILAC, 20);
                name(x.name, 186, 36, 32, FG, 400, null, 0, 0);
                lit(222, 34, load, 30, 390);
            } else {
                say(told ? 208 : 254, 30, up.replaceFirst("^Next, s", "S"), WatchStyle.LILAC, 25).max(told ? 400 : 190);
                if (told) lit(236, 34, load, 30, 230); else lit(284, 40, load, 34, 164);
            }
        }
        if (told) between(waiting);
        else if (newLift) say(284, 34, x.sets == 1 ? "1 set" : x.sets + " sets", LABEL, 26).max(180);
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
        int[] y = { 117, 226, 330 }, w = { 300, 324, 262 }, h = { 90, 90, 86 }, from = { 108, 217, 326 }, to = { 217, 326, 480 };
        for (int i = 0; i < 3; i++) {
            String e = all[i];
            content.reach(button(words.of(e), 240 - w[i] / 2, y[i], w[i], h[i], 33, v -> then.with(e)), 0, from[i], 480, to[i]);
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
    /** The two numbers as glass keys at the top, the one being changed lit: a lift with a weight has both. */
    private TextView editWeight, editCount;
    /** The numbers on the glass, and the set they are for: what Log set saves from here. */
    private double editKg;
    private int editReps, editingSet;
    /** The button names the seconds of a hold, so it is drawn again as they change. */
    private boolean editEdge;
    /** A held − or + repeats after this long, then this often. */
    private static final long REPEAT_AFTER_MS = 450, REPEAT_EVERY_MS = 120;

    private void showEdit(TodayStore.Exercise x, boolean kg) {
        begin(Screen.EDIT);
        settle(); // from one number to the other the screen is the same: a double tap must not come back
        editing = x; editingKg = kg; editingSet = TodayStore.done(this, x) + 1;
        boolean hold = LiftFlow.timed(x.reps);
        editWeight = editCount = null;
        if (x.kg >= 0) {
            if (!headFits(x.name)) cap(67, LiftFlow.setOf(editingSet, x.sets), LABEL); else head(x.name, null, 0, 0, 1);
            editWeight = numberKey(104, kg, v -> showEdit(x, true));
            editCount = numberKey(244, !kg, v -> showEdit(x, false));
            content.reach(editWeight, 0, 0, 240, DIAL_FROM);
            content.reach(editCount, 240, 0, 480, DIAL_FROM);
        } else {
            head(x.name, null, 0, 0, 3);
            say(128, 30, hold ? "seconds" : "reps", LABEL, 25);
        }
        editValue = place(127, 162, 226, 108).glow(WatchStyle.GLOW).max(222);
        content.reach(stepButton(38, R.drawable.ic_minus, "Decrease", -1), 0, DIAL_FROM, 140, DIAL_TO);
        content.reach(stepButton(354, R.drawable.ic_plus, "Increase", 1), 340, DIAL_FROM, 480, DIAL_TO);
        // THE BAR FOLLOWS THE WEIGHT; where there is none to draw, what the bezel does.
        editHint = cap(292, "Turn the bezel", MINT);
        editBar = kg && x.bar > 0 && !x.byFeel ? loadedBar(292, 46) : null;
        // Under it: whose weight this is ("per hand"), or the set before as he did it.
        String whose = kg ? LiftFlow.loadParts(x.load, 0)[2] : "";
        TodayStore.Logged before = TodayStore.setBefore(this, x, editingSet);
        String last = !whose.isEmpty() ? whose.substring(0, 1).toUpperCase(Locale.UK) + whose.substring(1) : before == null ? "" : LiftFlow.previousLine(editingSet, before.kg, before.reps, x.kg >= 0 && !(x.byFeel && before.kg <= 0), x.reps);
        editLast = last;
        editUnder = say(317, 30, last, LABEL, 22).max(250);
        drawEdit();
        edge(hold ? LiftFlow.holdStart(editReps, x.perSide) : "Log set", true, v -> logEdited());
        editEdge = hold;
    }

    private Line editHint, editUnder;
    private LoadedBar editBar;
    private String editLast = "";

    private void drawEdit() {
        if (editing == null || editValue == null) return;
        boolean hold = LiftFlow.timed(editing.reps);
        editKg = editing.kg >= 0 ? TodayStore.kg(this, editing) : 0;
        editReps = TodayStore.reps(this, editing);
        String weight = LiftFlow.kgShown(editKg, editing.byFeel);
        editValue.clear().add(editingKg ? weight : String.valueOf(editReps), NUM, 96, bold());
        if (editWeight != null) {
            String unitWord = LiftFlow.loadParts(editing.load, editKg)[1];
            numbered(editWeight, weight, unitWord, editingKg);
            numbered(editCount, String.valueOf(editReps), hold ? "sec" : "reps", !editingKg);
        }
        if (editBar != null) {
            boolean drawn = editBar.show(editKg, editing.bar);
            editHint.text(drawn ? "" : "Turn the bezel");
            editUnder.text(drawn ? LoadedBar.words(editKg, editing.bar) : editLast);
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
        drawEdit();
    }

    /** A big − or + that steps on press and repeats while held. */
    private View stepButton(int x, int icon, String words, int dir) {
        ImageView b = round(x, 172, 88, icon, 24);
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
        face.light(WatchStyle.LIGHT_DONE);
        Line kicker = cap(78, "Workout done", MINT);
        kicker.setOnClickListener(v -> showList());
        content.reach(kicker, 0, 0, 480, 226);
        String[] took = l.startedAt > 0 && l.endedAt > l.startedAt ? LiftFlow.timeTaken(l.endedAt - l.startedAt) : new String[] { "–", "" };
        at(98, 122).add(took[0], NUM, 120, bold()).add(took[1].startsWith("minute") ? "min" : took[1].startsWith("second") ? "sec" : took[1], LABEL, 34, semibold(), 10).glow(WatchStyle.GLOW).max(380);
        double lifted = TodayStore.lifted(this, s);
        figure(58, 238, 176, String.valueOf(sets), sets == 1 ? "set" : "sets", LiftFlow.summaryLine(sets, exercises));
        figure(246, 238, 176, lifted > 0 ? String.format(Locale.UK, "%,d", Math.round(lifted)) : String.valueOf(exercises), lifted > 0 ? "kg lifted" : exercises == 1 ? "lift" : "lifts", lifted > 0 ? LiftFlow.liftedLine(lifted) : "");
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
        if (savedSent) face.light(WatchStyle.LIGHT_DONE);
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
        // OUTDOOR SAVES HIS ROUTE, INDOOR LEAVES LOCATION OFF (his ruling 1 Jan 2027). Asked only where there is a route to save.
        boolean where = planned ? WorkoutService.isOnFoot(k.activity, k.onFoot) && !treadmill(k) : WorkoutService.isOnFoot(free[0], false);
        // TIMERS STAND AT THE TOP, one tap from a day with nothing to lift.
        content.reach(iconPill(168, 40, 144, 52, R.drawable.ic_timer, "Timers", 23, v -> showTimers()), 0, 0, 480, 112);
        String line = where && !inside() && !locationOn() ? "Location off, no route" : planned ? k.line : !where ? "No goal, just go" : inside() ? "Location stays off" : "Saves your route";
        // THE ARROWS TURN TO THE NEXT ONE, as the bezel does: beside a short name, or under the plan's long one.
        int y = planned ? where ? 196 : 256 : where ? 112 : 142, d = planned && where ? 48 : 76, from = planned && !where ? KEYS_FROM : 112, to = planned && !where ? EDGE_FROM : 236;
        for (int dir = -1; dir <= 1; dir += 2) {
            int x = planned ? where ? 32 : 70 : 66;
            ImageView turn = round(dir < 0 ? x : 480 - x - d, y, d, dir < 0 ? R.drawable.ic_prev : R.drawable.ic_next, d / 4);
            final int to1 = dir;
            turn.setContentDescription(dir < 0 ? "The activity before" : "Another activity");
            turn.setOnClickListener(v -> switchCardio(to1));
            content.reach(turn, dir < 0 ? 0 : 240, from, dir < 0 ? 240 : 480, to);
        }
        if (planned) {
            title(k.name, where ? 104 : 106, where ? 42 : 48, where ? 36 : 44);
            say(where ? 204 : 210, 32, line, LABEL, 24).max(where ? 300 : 400);
        } else {
            place(146, y - 14, 188, 104).add(free[1], NUM, 92, bold()).glow(WatchStyle.GLOW).max(184);
            say(y + 86, 32, line, LABEL, 24).max(380);
        }
        if (where) { wherePill("Outdoor", 62, false); wherePill("Indoor", 246, true); }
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
        TextView t = pill(words, 28, on ? NUM : LABEL, GlassPill.of(u(42), unit, on));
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
        fitAgain(t, 28, 172);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(172), u(84));
        lp.leftMargin = u(x); lp.topMargin = u(246);
        glass.addView(t, lp);
        content.reach(t, in ? 240 : 0, 236, in ? 480 : 240, EDGE_FROM);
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
    private SetBars zoneBars;

    private String distanceWords() {
        WorkoutService.Live l = WorkoutService.LIVE;
        if (l.distanceM >= 0) return String.format(Locale.UK, "%.2f km", l.distanceM / 1000);
        return l.kcal > 0 ? Math.round(l.kcal) + " kcal" : "";
    }

    private void showCardio() {
        begin(Screen.CARDIO);
        cardioKicker = cap(70, workoutName(), LABEL);
        clock = at(86, 116).add("0:00", NUM, 110, bold()).glow(WatchStyle.GLOW).max(390);
        // THE HEART RATE AND ITS ZONE, large (his zones, 29 Nov 2026), the five zones as bars under it; the plan's round shares the room.
        face.heartAt(planned() ? 226 : 229, planned() ? 48 : 54, true, 0);
        if (planned()) face.track(340, 190);
        goal = planned() ? say(258, 34, "", FG, 27).max(380) : null;
        zoneBars = planned() ? null : bars(266, 250, new int[5]);
        distance = at(planned() ? 296 : 287, planned() ? 30 : 36).add("", planned() ? LABEL : FG, planned() ? 23 : 29, bold()).max(planned() ? 290 : 250);
        steps = planned() ? null : say(322, 26, "", LABEL, 21).max(200);
        edge("Pause", false, v -> { WorkoutService.pause(this); showPaused(); });
        redrawLive();
        tick();
    }

    private void showPaused() {
        begin(Screen.PAUSED);
        cap(70, "Paused", WatchStyle.WARN);
        at(88, 104).add(LiftFlow.duration(WorkoutService.activeMs()), LABEL, 104, bold()).max(390);
        say(198, 36, LiftFlow.joined(distanceWords(), LiftFlow.stepsLine(WorkoutService.LIVE.steps)), LABEL, 27).max(400);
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
        String word = workoutName() + " done";
        face.light(WatchStyle.LIGHT_DONE);
        cap(72, word.length() > 16 ? "Session done" : word, MINT);
        long ms = (l.endedAt > 0 ? l.endedAt : System.currentTimeMillis()) - l.startedAt - l.pausedMs;
        at(88, 104).add(LiftFlow.duration(ms), NUM, 102, bold()).add(LiftFlow.minWord(ms), LABEL, 32, semibold(), 8).glow(WatchStyle.GLOW).max(390);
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
        say(70, 40, "How did it feel?", FG, 27);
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
        face.fill(WatchStyle.BG); // his own design, its ground included: the one this look was taken from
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
        timerControls.setClipChildren(false);
        timerControls.setClipToPadding(false);
        stage.addView(timerControls, wide());
        timerUnlock = line(44).add("Hold to unlock", FG, 22, semibold()).foot().max(300);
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
                across.setClipChildren(false); // the keys' shadows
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
        face.heartAt(62f, 28f, true, clockOnly ? 0 : ink);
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
                face.light(ph.done ? WatchStyle.LIGHT_DONE : work ? WatchStyle.LIGHT : WatchStyle.LIGHT_REST);
                face.progress(ph.done ? 1f : ph.phaseMs > 0 ? 1f - ph.leftMs / (float) ph.phaseMs : 0f, work ? MINT : WatchStyle.VIOLET);
            } else {
                clock.text(LiftFlow.duration(WorkoutService.activeMs()));
                // THE ZONE HE IS IN: the hand points at it, its bar is lit and the glass takes its colour; nothing when the phone sends no scale to read it by.
                int zone = fresh ? Zones.zoneOf(l.bpm, TodayStore.estimatedMax(this), TodayStore.restingBpm(this)) : 0;
                face.zones(zone);
                zoneBars.setVisibility(Zones.zoneOf(1, TodayStore.estimatedMax(this), TodayStore.restingBpm(this)) > 0 ? View.VISIBLE : View.INVISIBLE);
                zoneBars.show(SetBars.zones(zone));
                // STEPS ON FOOT (his report 29 Nov 2026, "the watch screen isn't showing steps"): under the distance.
                distance.text(distanceWords());
                steps.text(LiftFlow.stepsLine(l.steps));
            }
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
        face.fill(0);
        // WHILE LIFTING THE HEART RATE IS A NUMBER, NEVER A ZONE (his "Build A"): one colour whatever it reads. Cardio names the zone.
        if (next == Screen.LOG || next == Screen.REST) face.heartAt(103f, 26f, false, WatchStyle.HEART);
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

    /** A small heading, its middle at `y`, worded as the phone's are. */
    private Line cap(float y, String words, int color) { return at(y - 17, 34).add(words, color, 27, semibold()).max(330); }

    /** The one thing that matters here, lit mint. */
    private Line lit(float y, float h, String words, float size, float max) { return at(y, h).add(words, MINT, size, bold()).glow(WatchStyle.alpha(MINT, 0.38f)).max(max); }

    private SetBars bars(float y, float w, int[] colors) {
        SetBars b = new SetBars(this, unit);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(w + 2 * SetBars.GLOW), u(SetBars.HEIGHT + 2 * SetBars.GLOW));
        lp.leftMargin = u(240 - w / 2 - SetBars.GLOW); lp.topMargin = u(y - SetBars.GLOW);
        glass.addView(b, lp);
        return b.show(colors);
    }

    /** The bar as it should be loaded, its middle at `y`. */
    private LoadedBar loadedBar(float y, float h) {
        LoadedBar b = new LoadedBar(this, unit);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(LoadedBar.WIDTH), u(h));
        lp.leftMargin = u(240 - LoadedBar.WIDTH / 2f); lp.topMargin = u(y - h / 2);
        glass.addView(b, lp);
        return b;
    }

    /** One figure of the summary: the number over what it counts, on a quiet pill (a figure, not a key). */
    private void figure(int x, int y, int w, String number, String of, String says) {
        View back = new View(this);
        android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable();
        g.setCornerRadius(u(42));
        g.setColor(WatchStyle.alpha(WatchStyle.GLASS_EDGE, 0.42f));
        back.setBackground(g);
        back.setContentDescription(says);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(w), u(84));
        lp.leftMargin = u(x); lp.topMargin = u(y);
        glass.addView(back, lp);
        place(x, y + 8, w, 40).add(number, NUM, 34, bold()).max(w - 36).setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        place(x, y + 46, w, 26).add(of, LABEL, 21, medium()).max(w - 44).setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    /** One of the two numbers as a key at the top of the change screen. */
    private TextView numberKey(int x, boolean on, View.OnClickListener onClick) {
        TextView t = pill("", 26, NUM, GlassPill.of(u(31), unit, on));
        t.setSingleLine(false);
        t.setLineSpacing(0, 0.94f);
        t.setSelected(on);
        t.setOnClickListener(onClick);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(132), u(64));
        lp.leftMargin = u(x); lp.topMargin = u(86);
        glass.addView(t, lp);
        return t;
    }

    private void numbered(TextView t, String number, String unitWord, boolean on) {
        android.text.SpannableString w = new android.text.SpannableString(number + "\n" + unitWord);
        int n = number.length() + 1;
        w.setSpan(new android.text.style.RelativeSizeSpan(0.78f), n, w.length(), 0);
        w.setSpan(new android.text.style.ForegroundColorSpan(on ? MINT : LABEL), n, w.length(), 0);
        t.setText(w);
        t.setContentDescription(number + " " + unitWord + (on ? ", changing" : ". Tap to change"));
    }

    /** A glass key with a drawing and its word. */
    private TextView iconPill(int x, int y, int w, int h, int icon, String words, int size, View.OnClickListener onClick) {
        TextView t = button(words, x, y, w, h, size, onClick);
        int side = u(size * 1.15f), gap = u(8);
        Drawable d = getDrawable(icon).mutate();
        d.setTint(MINT);
        d.setBounds(0, 0, side, side);
        t.setCompoundDrawables(d, null, null, null);
        t.setCompoundDrawablePadding(gap);
        float wide = t.getPaint().measureText(words), room = u(w - 20) - side - gap;
        if (wide > room) { t.setTextSize(TypedValue.COMPLEX_UNIT_PX, t.getTextSize() * room / wide); wide = room; }
        t.setPadding(Math.max(0, Math.round((u(w) - side - gap - wide) / 2f)), 0, 0, 0);
        t.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
        return t;
    }

    /** Where a heading's rows stand, for one, two or three of them, and how big. */
    private static final float[][] HEAD_AT = { { 68 }, { 62, 86 }, { 62, 83, 104 } };
    private static final float[] HEAD_SIZE = { 27, 23.5f, 21.5f }, UNDER_HEAD = { 103, 113, 127 };

    /** How much of its size a row keeps at `y`, where the glass is narrow near the top. */
    private float keeps(String row, float y, float size) { return keeps(row, y, size, null); }

    private float keeps(String row, float y, float size, android.graphics.Typeface words) {
        android.text.TextPaint p = new android.text.TextPaint();
        p.setTypeface(words == null ? semibold() : words);
        p.setTextSize(100);
        float far = Math.abs(240 - y) + size * 0.36f, room = 2 * (float) Math.sqrt(Math.max(0, Line.INSIDE_RING * Line.INSIDE_RING - far * far));
        return Math.min(1f, room / (p.measureText(row) / 100 * size));
    }

    private boolean headFits(String name) { return keeps(name, HEAD_AT[0][0], HEAD_SIZE[0]) * HEAD_SIZE[0] >= HEAD_LEAST; }
    private static final float HEAD_LEAST = 18.5f;

    /**
     * A LIFT'S NAME AT THE TOP OF THE GLASS, over one row, or two or three for a long one (never cut, never
     * too small to read): "Neutral-Grip / Seated Cable Row". Returns the middle of the row that comes next.
     */
    private float head(String name, View.OnClickListener onClick, int from, int to, int most) {
        String[] w = name.trim().split("\\s+");
        String[] best = { name };
        int rows = 1;
        for (int n = 1; n <= Math.min(most, w.length); n++) {
            float kept = 0;
            String[] found = null;
            for (int a = 1; a <= w.length; a++) for (int b = a; b <= w.length; b++) {
                if (n == 1 && (a != w.length || b != w.length) || n == 2 && (a == w.length || b != w.length) || n == 3 && (a == b || b == w.length)) continue;
                String[] r = { join(w, 0, a), join(w, a, b), join(w, b, w.length) };
                float least = 1;
                for (int i = 0; i < n; i++) least = Math.min(least, keeps(r[i], HEAD_AT[n - 1][i], HEAD_SIZE[n - 1]));
                if (least > kept) { kept = least; found = r; }
            }
            if (found == null) break;
            best = found; rows = n;
            if (kept * HEAD_SIZE[n - 1] >= HEAD_LEAST) break;
        }
        Line first = null;
        for (int i = 0; i < rows; i++) {
            float h = HEAD_SIZE[rows - 1] * 1.15f;
            Line l = at(HEAD_AT[rows - 1][i] - h / 2, h).add(best[i], LABEL, HEAD_SIZE[rows - 1], semibold()).max(400);
            if (i == 0) first = l; else l.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        }
        first.setContentDescription(name); // read out whole
        if (onClick != null) { first.setOnClickListener(onClick); content.reach(first, 0, from, 480, to); }
        return UNDER_HEAD[rows - 1];
    }

    private static String join(String[] w, int from, int to) { StringBuilder b = new StringBuilder(); for (int i = from; i < to; i++) b.append(i > from ? " " : "").append(w[i]); return b.toString(); }

    /** A workout's name over two lines; one word stands alone, larger, in the middle of their room. */
    private void title(String words, int y, int h, int size) {
        String[] t = LiftFlow.titleLines(words);
        if (t[0].isEmpty()) { at(y + h * 0.3f, h * 1.3f).add(t[1], NUM, size * 1.3f, bold()).glow(WatchStyle.GLOW).max(400); return; }
        // BOTH LINES AT ONE SIZE, the one the longer needs, and as close together as that size asks.
        float same = size, top = y, pitch = h;
        for (int i = 0; i < 3; i++) {
            same = size * Math.min(keeps(t[0], top + pitch / 2f, size, bold()), keeps(t[1], top + pitch * 1.5f, size, bold()));
            pitch = Math.max(h * same / size, h * 0.62f);
            top = y + h - pitch;
        }
        at(top, pitch).add(t[0], NUM, same, bold()).glow(WatchStyle.GLOW).max(400);
        at(top + pitch, pitch).add(t[1], NUM, same, bold()).glow(WatchStyle.GLOW).max(400);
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
        // Already as large as the glass allows: the watch's large text makes them no bigger, or they run together.
        float h = drawn * 1.09f, x = 240 - all * drawn / 2;
        y += (size * 1.1f - h) / 2;
        Line one = place(x - 6, y, wa * drawn + 12, h).add(a, NUM, drawn, bold()).glow(WatchStyle.GLOW).max(600);
        x += (wa + gap) * drawn;
        place(x - 6, y, wx * drawn + 12, h).add("×", LABEL, drawn * 0.44f, medium()).max(600);
        pairSplit = x + wx * drawn / 2;
        x += (wx + gap) * drawn;
        return new Line[] { one, place(x - 6, y, wb * drawn + 12, h).add(b, second, drawn, bold()).glow(second == MINT ? WatchStyle.alpha(MINT, 0.42f) : WatchStyle.GLOW).max(600) };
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
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(172), u(92));
        lp.leftMargin = u(154); lp.topMargin = u(268);
        glass.addView(t, lp);
    }

    private android.graphics.Typeface medium() { return WatchStyle.medium(this); }
    private android.graphics.Typeface semibold() { return WatchStyle.semibold(this); }
    private android.graphics.Typeface bold() { return WatchStyle.bold(this); }

    private TextView pill(String words, int size, int color, GlassPill glassUnder) {
        TextView t = new TextView(this);
        t.setText(words);
        t.setTextSize(TypedValue.COMPLEX_UNIT_PX, size * unit);
        t.setTypeface(bold());
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        t.setIncludeFontPadding(false);
        t.setSingleLine(true);
        glassUnder.under(t);
        t.setClickable(true);
        t.setFocusable(true);
        return t;
    }

    /** THE ONE MAIN ACTION, on the foot of the glass (EdgeButton): `go` is the thing to do, else a way out of a wait. One a screen. */
    private void edge(String words, boolean go, View.OnClickListener onClick) {
        if (edge != null) glass.removeView(edge);
        edge = new EdgeButton(this, unit, words, go, 32);
        edge.setOnClickListener(onClick);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(480), u(EdgeButton.HEIGHT));
        lp.topMargin = u(EdgeButton.TOP);
        glass.addView(edge, lp);
        content.reach(edge, 0, EDGE_FROM, 480, 480);
    }
    private EdgeButton edge;

    /** The glass from the top down, shared so every control answers to 48 dp: the numbers, the side keys, the edge button. */
    private static final int NUMBERS_FROM = 146, NUMBERS_TO = 300, KEYS_FROM = 252, EDGE_FROM = 364;

    /** A side key: which half of its band it answers to. BOTH stands on the right with the whole band. */
    private static final int LEFT = 0, RIGHT = 1, BOTH = 2;

    private static int keyX(int side) { return side == LEFT ? 58 : 334; }

    private void keyReach(View v, int side) { content.reach(v, side == RIGHT ? 240 : 0, KEYS_FROM, side == LEFT ? 240 : 480, EDGE_FROM); }

    private TextView key(int side, String words, String says, View.OnClickListener onClick) {
        TextView t = button(words, keyX(side), 266, 88, 88, 28, onClick);
        t.setContentDescription(says);
        keyReach(t, side);
        return t;
    }

    /** A round key with a drawing on it. */
    private ImageView round(int x, int y, int d, int icon, int pad) {
        ImageView b = new ImageView(this);
        b.setImageResource(icon);
        b.setImageTintList(ColorStateList.valueOf(FG));
        b.setPadding(u(pad), u(pad), u(pad), u(pad));
        b.setScaleType(ImageView.ScaleType.FIT_CENTER);
        GlassPill.of(u(d / 2f), unit, false).under(b);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(d), u(d));
        lp.leftMargin = u(x); lp.topMargin = u(y);
        glass.addView(b, lp);
        return b;
    }

    /** A pill with words on it, placed on the glass. */
    private TextView button(String words, int x, int y, int w, int h, int size, View.OnClickListener onClick) {
        TextView t = pill(words, size, FG, GlassPill.of(u(h / 2f), unit, false));
        t.setOnClickListener(onClick);
        fitAgain(t, size, w);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(w), u(h));
        lp.leftMargin = u(x); lp.topMargin = u(y);
        glass.addView(t, lp);
        return t;
    }

    private TextView small(LinearLayout parent, String words, int width, View.OnClickListener onClick) {
        TextView t = pill(words, 28, FG, GlassPill.of(u(32), unit, false));
        t.setOnClickListener(onClick);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(u(width), u(64));
        lp.leftMargin = u(6); lp.rightMargin = u(6);
        fitAgain(t, 28, width);
        parent.addView(t, lp);
        return t;
    }

    /** A row of a list: the pill as designed, in a row a whole 48 dp tall that all answers to a finger. */
    private void listButton(String words, View.OnClickListener onClick) {
        TextView t = pill(words, 30, FG, GlassPill.of(u(48), unit, false));
        t.setOnClickListener(onClick);
        t.setContentDescription(words);
        fitAgain(t, 30, 380);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, Math.max(u(96), finger()));
        lp.topMargin = u(10);
        stage.addView(t, lp);
    }

    /** 48 dp, pixels. */
    private int finger() { return (int) Math.ceil(TouchLayout.MIN_DP * getResources().getDisplayMetrics().density); }

    /** A row of a list: a name, a line under it, a tick when it is done, lit mint where he is. */
    private void tile(String name, String sub, boolean finished, boolean here, View.OnClickListener onClick) {
        LinearLayout t = new LinearLayout(this);
        t.setGravity(Gravity.CENTER_VERTICAL);
        t.setMinimumHeight(Math.max(u(100), finger()));
        GlassPill.of(u(50), unit, here).under(t);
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
