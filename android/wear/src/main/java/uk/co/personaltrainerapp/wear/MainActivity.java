package uk.co.personaltrainerapp.wear;

import android.Manifest;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Color;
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
 * THE WATCH'S SCREENS, REBUILT TO HIS APPROVED DESIGN (28 Nov 2026, claude.ai/artifact/QTRjZjnFMnMDmdvgwmykPb). Plain
 * views laid out in the design's own units (a 480-unit round face, scaled to the screen), one screen at a time:
 *
 *  HOME          "TODAY · FRIDAY", the session's name, its length; Start workout. "Cardio" under it.
 *  NEXT          "EXERCISE 1 OF 6", name, sets × reps, weight; Start.
 *  LOG           heart pill, "SET 1 OF 3", name, the prescribed weight huge, "× 9 reps", the set before; Log set.
 *                Tap the weight or the reps to change them; tap the name for the list, Undo and End workout.
 *  EDIT          the dial: − / + (held, they repeat) or the bezel, one haptic tick a step; Done.
 *  REST          heart pill, the countdown, what comes next, −15s / +15s, Skip rest; at 0:00 straight to the next set.
 *                After the last set: "That was your last set", Finish workout, and at 0:00 the summary by itself.
 *  SUMMARY       time, sets and exercises, kilograms lifted; Save.
 *  CARDIO_START  the activity (bezel or tap switches it), its goal; Start.
 *  CARDIO        heart pill, the clock, distance; Pause.  PAUSED  Resume, or Hold to end.  CARDIO_DONE  Save.
 *
 * Kept from before (his earlier rulings): one tap logs a set and starts its rest; a set is changed on the watch; any
 * order, "Next exercise" and Undo (now behind the exercise's name); the rest buzzes from the service with the screen
 * off; every set goes to the phone as it is logged. The decisions are LiftFlow's, which test:watch-flow runs.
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
            else if ((a.screen == Screen.NEXT || a.screen == Screen.LOG) && a.resting()) a.showRest();
            else if (a.screen == Screen.NEXT || a.screen == Screen.LOG) a.showLift();
            // A SWAP OR REMOVAL ON THE PHONE (his live session 4 Dec 2026): the list shows the phone's day as it is now, and
            // an exercise being changed that the phone no longer has is left, said, never logged under its old name.
            else if (a.screen == Screen.LIST) a.showList();
            // ...and a hold for an exercise the phone no longer has stops, said, never logged under its old name (S7).
            else if (a.screen == Screen.HOLD && WorkoutService.LIVE.holdId != null && a.holdExercise() == null) { WorkoutService.hold(a, 0, 0, false); a.toast("That exercise changed on your phone"); a.showLift(); }
            else if (a.screen == Screen.EDIT && a.editing != null && !LiftFlow.stillOnDay(a.editing, a.todayExercises())) { a.toast("That exercise changed on your phone"); a.showLift(); }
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
            case SUMMARY: case LIST: case NEXT: case LOG: case EDIT: case REST: case HOLD: case HOME: case LIFT_OPEN: return true;
            default: return false;
        }
    }

    private enum Screen { HOME, NEXT, LOG, EDIT, REST, SUMMARY, LIST, CARDIO_START, CARDIO, PAUSED, CARDIO_DONE, EFFORT, SENT, TIMER, TIMERS, SETUP, HOLD, LIFT_OPEN }
    private Screen screen = Screen.HOME;
    private final Handler main = new Handler(Looper.getMainLooper());

    private FaceView face;
    private TouchLayout content;
    private FrameLayout root;
    private LinearLayout stage;
    private ScrollView scroll;
    private LinearLayout ambientView;
    private Line ambientTop, ambientClock, ambientRest;
    /** Design units to pixels: the face is 480 units across. */
    private float unit = 1f;

    private static final int FG = WatchStyle.FG;
    private static final int MINT = WatchStyle.MINT;
    private static final int MUTED = WatchStyle.MUTED;
    private static final int LABEL = WatchStyle.LABEL;
    private static final int TERTIARY = WatchStyle.TERTIARY;
    private static final int NUM = WatchStyle.NUM;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getOnBackPressedDispatcher().addCallback(this, back);
        android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
        unit = Math.min(dm.widthPixels, dm.heightPixels) / 480f;
        root = new FrameLayout(this);
        face = new FaceView(this);
        face.setLayerType(View.LAYER_TYPE_SOFTWARE, null); // the glows are blurred
        root.addView(face, match());
        content = new TouchLayout(this);
        root.addView(content, match());
        ambientView = new LinearLayout(this);
        ambientView.setOrientation(LinearLayout.VERTICAL);
        ambientView.setGravity(Gravity.CENTER);
        // AMBIENT (W-C 8): grey on black, no fills (burn-in), three lines: what it is, the time of day, what comes next.
        ambientTop = new Line(this, unit, 40).add("", Color.parseColor("#999999"), 26, WatchStyle.medium(this)).spacing(0.12f).max(340);
        ambientClock = new Line(this, unit, 120).add("", Color.parseColor("#BBBBBB"), 104, WatchStyle.medium(this));
        ambientRest = new Line(this, unit, 48).add("", Color.parseColor("#999999"), 34, WatchStyle.medium(this)).max(360);
        ambientView.addView(ambientTop, wide());
        ambientView.addView(ambientClock, wide());
        ambientView.addView(ambientRest, wide());
        ambientView.setVisibility(View.GONE);
        root.addView(ambientView, match());
        root.setBackgroundColor(WatchStyle.BG);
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
        } else if (l.byItself && !l.running && (screen == Screen.NEXT || screen == Screen.LOG)) {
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
        TodayStore.Exercise x = s == null ? null : nextExercise(s);
        // A home of its own to go back to: today's lifting, his circuit, or a workout in progress.
        if (screen == Screen.LIFT_OPEN) return "CARDIO_START";
        if (screen == Screen.HOME && circuitOpen && s != null && !s.exercises.isEmpty()) return "HOME";
        boolean home = s != null && (!s.exercises.isEmpty() || s.circuitKey != null) || WorkoutService.LIVE.running;
        return LiftFlow.backTarget(screen.name(), home, resting(), x != null && TodayStore.done(this, x) > 0);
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
            case "NEXT": startedId = null; showLift(); return;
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
        boolean inIt = screen == Screen.HOME && homeClock != null || screen == Screen.NEXT || screen == Screen.LOG || screen == Screen.EDIT || screen == Screen.REST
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
    private static final int DIAL_FROM = 226, DIAL_TO = 336;

    private void drawAmbient() {
        SimpleDateFormat hm = new SimpleDateFormat("HH:mm", Locale.UK);
        ambientClock.text(hm.format(new Date()));
        long left = WorkoutService.LIVE.restEndsAt - SystemClock.elapsedRealtime();
        String top = "", bottom = "";
        // Ambient redraws about once a minute: when something ends on the clock, never a count that would stand still.
        if (screen == Screen.TIMER) {
            String[] a = PhoneTimer.ambient(TodayStore.readTimer(this), PhoneLink.phoneNow(this), java.util.TimeZone.getDefault());
            top = a[0]; bottom = a[1];
        } else if (resting() && left > 0) {
            top = "REST";
            bottom = "Rest ends " + new SimpleDateFormat("HH:mm:ss", Locale.UK).format(new Date(System.currentTimeMillis() + left));
        } else if ("cardio".equals(WorkoutService.LIVE.kind) && WorkoutService.LIVE.running) {
            // Cardio: the time moving under the clock (W14), in whole minutes because ambient redraws once a minute.
            top = WorkoutService.LIVE.activity == null ? "" : WorkoutService.LIVE.activity.toUpperCase(Locale.UK);
            bottom = LiftFlow.ambientElapsed(WorkoutService.activeMs(), WorkoutService.paused());
        } else if ("lift".equals(WorkoutService.LIVE.kind) && WorkoutService.LIVE.running) {
            // Lifting between sets: the lift he is on and which set is next, so a glance needs no wake.
            TodayStore.Session s = TodayStore.read(this);
            TodayStore.Exercise x = s == null ? null : nextExercise(s);
            if (x != null) { top = x.name.toUpperCase(Locale.UK); bottom = LiftFlow.upNextSet(x, state); }
        }
        ambientTop.text(top);
        ambientRest.text(bottom);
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
        face.segments(exerciseStates(s), 226);
        // FINISHED ON THE PHONE (or here): done, with whatever sets were left still his to go on with.
        boolean over = done >= total || TodayStore.finishedToday(TodayStore.rawToday(this));
        boolean circuit = s.circuitKey != null;
        space(circuit ? 52 : 62);
        boolean onPhone = done < total && phoneStartFollow(false) != WatchSync.FOLLOW_NONE;
        line(circuit ? 24 : 28).add(onPhone ? "RUNNING ON YOUR PHONE" : over ? "TODAY" : LiftFlow.todayKicker(java.util.Calendar.getInstance()), onPhone ? MINT : LABEL, 22, semibold()).spacing(0.18f);
        space(circuit ? 4 : 8);
        String[] name = LiftFlow.titleLines(s.title);
        int title = circuit ? 46 : 54, size = circuit ? 42 : 50;
        if (!name[0].isEmpty()) line(title).add(name[0], FG, size, bold()).max(380);
        line(title).add(name[1], MINT, size, bold()).max(400);
        if (circuit) {
            // HIS CIRCUIT AS WELL AS THE PLAN'S SESSION (WA1): one tap to its start screen, in the length line's place.
            Line circ = line(48).add(s.circuitName + " ›", LABEL, 26, semibold()).max(400);
            circ.setOnClickListener(v -> showCircuit(TodayStore.read(this)));
            content.reach(circ, 0, 160, 480, 234);
            space(16);
        } else {
            space(4);
            line(36).add(over ? "Session done" : LiftFlow.sessionLine(s.exercises), TERTIARY, 30, semibold()).max(400);
        }
        if (name[0].isEmpty()) space(title); // a one-line name leaves the rest where it is
        homeLinks(circuit ? 234 : 226, true);
        grow();
        if (over && done > 0 && done < total) outline("Continue", 300, 92, 34, v -> startLift());
        else if (done < total) mint(onPhone ? "Follow it here" : done > 0 ? "Continue" : "Start workout", 300, 92, 38, false, 0, v -> startLift());
        else outline("Summary", 300, 92, 34, v -> showSummary());
        space(52);
    }

    /**
     * CARDIO AND TIMERS, which the design's Start screen has no button for: side by side above the main button (23 Dec
     * 2026: one under the other, they pushed Start off the glass). Timers are the phone's own presets, on its own clock.
     */
    private void homeLinks(int from, boolean cardio) {
        LinearLayout r = row();
        if (cardio) {
            Line c = new Line(this, unit, 48).add("Cardio ›", LABEL, 26, semibold()).max(170);
            c.setOnClickListener(v -> showCardioStart());
            r.addView(c, centred(180, 48));
            content.reach(c, 0, from, 240, 336);
        }
        Line t = new Line(this, unit, 48).add("Timers ›", LABEL, 26, semibold()).max(170);
        t.setOnClickListener(v -> showTimers());
        r.addView(t, centred(180, 48));
        content.reach(t, cardio ? 240 : 0, from, 480, 336);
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
        if (lift && s != null && !s.exercises.isEmpty()) face.segments(exerciseStates(s), 226);
        else face.progress(0f, MINT, WatchStyle.SEG_UPCOMING, 226, false);
        space(62);
        line(28).add(WorkoutService.paused() ? "PAUSED" : "IN PROGRESS", MINT, 22, semibold()).spacing(0.18f);
        space(8);
        String[] name = LiftFlow.titleLines(workoutName());
        if (!name[0].isEmpty()) line(54).add(name[0], FG, 50, bold()).max(380);
        line(54).add(name[1], MINT, 50, bold()).max(400);
        // A one-word name leaves room for a bigger clock.
        homeClock = name[0].isEmpty() ? line(86).add("", NUM, 76, bold()).max(380) : line(48).add("", NUM, 44, bold()).max(380);
        homeLinks(256, lift);
        grow();
        mint(lift && (s == null || nextExercise(s) == null) ? "Finish workout" : "Continue", 300, 92, 36, false, 0, v -> backToWorkout());
        space(52);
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
        face.progress(0f, MINT, WatchStyle.SEG_UPCOMING, 226, false);
        space(62);
        line(28).add("IN PROGRESS", MINT, 22, semibold()).spacing(0.18f);
        space(8);
        String[] name = LiftFlow.titleLines(workoutName());
        if (!name[0].isEmpty()) line(54).add(name[0], FG, 50, bold()).max(380);
        line(54).add(name[1], MINT, 50, bold()).max(400);
        space(4);
        line(34).add("Finish it before your cardio?", TERTIARY, 28, semibold()).max(400);
        grow();
        TextView finish = mint("Finish workout", 300, 84, 34, false, 0, v -> { cardioNext = true; WorkoutService.rest(this, 0, 0, null, null); showSummary(); });
        space(12);
        TextView keep = outline("Keep going", 250, 68, 30, v -> backToWorkout());
        space(38);
        content.reach(finish, 0, 252, 480, 366);
        content.reach(keep, 0, 366, 480, 480);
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
        space(56);
        line(28).add("YOUR CIRCUIT", LABEL, 22, semibold()).spacing(0.18f);
        space(8);
        String[] name = LiftFlow.titleLines(s.circuitName);
        if (!name[0].isEmpty()) line(54).add(name[0], FG, 50, bold()).max(380);
        line(54).add(name[1], MINT, 50, bold()).max(400);
        space(2);
        if (!s.circuitLine.isEmpty()) line(34).add(s.circuitLine, TERTIARY, 28, semibold()).max(400);
        if (!s.circuitWarmUp.isEmpty()) line(34).add(s.circuitWarmUp, LABEL, 28, semibold()).max(400);
        if (name[0].isEmpty()) space(54);
        homeLinks(256, true);
        grow();
        final String key = s.circuitKey;
        mint("Start circuit", 300, 92, 36, false, 0, v -> sendTimer("start", "round", key, 0));
        space(52);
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

    /** The exercise whose "Start" he tapped, so a redraw does not go back to its announcement. */
    private String startedId;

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

    /** The next thing to do: an exercise's announcement before its first set, else its set. */
    private void showLift() {
        TodayStore.Session s = TodayStore.read(this);
        TodayStore.Exercise x = s == null ? null : nextExercise(s);
        if (s == null || s.exercises.isEmpty()) { showHome(); return; }
        if (x == null) { showSummary(); return; }
        if (WorkoutService.LIVE.running) WorkoutService.LIVE.endedAt = 0; // lifting: a summary he came back from has not ended it
        if (TodayStore.done(this, x) == 0 && !x.id.equals(startedId)) showNext(s, x); else showLog();
    }

    private void showNext(TodayStore.Session s, TodayStore.Exercise x) {
        begin(Screen.NEXT);
        face.segments(exerciseStates(s), 226);
        space(56);
        // "HOTEL ROOM WORKOUT · 1 OF 2" is two lines where the glass is narrow: the count, then whose it is.
        String[] of = LiftFlow.exerciseOf(s.exercises, x).split(" · ", 2);
        line(28).add(of.length > 1 ? of[1] : of[0], LABEL, 22, semibold()).spacing(0.18f);
        if (of.length > 1) line(24).add(of[0], LABEL, 22, semibold()).spacing(0.12f).max(360); else space(14);
        String[] name = LiftFlow.titleLines(x.name);
        if (!name[0].isEmpty()) line(54).add(name[0], FG, 50, bold()).max(400);
        Line last = line(54).add(name[1], MINT, 50, bold()).max(400);
        last.setOnClickListener(v -> showList());
        content.reach(last, 0, 90, 480, 212);
        space(6);
        line(36).add(LiftFlow.setsLine(x), TERTIARY, 30, semibold()).max(400);
        space(4);
        line(36).add(x.kg >= 0 ? loadWords(x, TodayStore.kg(this, x)) : bodyLoad(x), MINT, 30, semibold()).max(380);
        grow();
        mint("Start", 300, 92, 38, false, 0, v -> { startedId = x.id; showLog(); });
        space(52);
    }

    /** "BW" or nothing reads as "Bodyweight"; anything else the phone sent, as sent. */
    private static String bodyLoad(TodayStore.Exercise x) {
        return x.load == null || x.load.isEmpty() || x.load.equalsIgnoreCase("BW") ? "Bodyweight" : x.load;
    }

    private String loadWords(TodayStore.Exercise x, double kg) {
        if (x.byFeel && kg <= 0) return x.feel.isEmpty() ? "Choose by feel" : x.feel;
        String[] p = LiftFlow.loadParts(x.load, kg);
        return p[0] + " " + p[1] + (p[2].isEmpty() ? "" : " " + p[2]);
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
        startedId = x.id;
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
        String[] load = x.kg >= 0 ? LiftFlow.loadParts(x.load, kg) : null;
        if (load != null) load[0] = LiftFlow.kgShown(kg, x.byFeel);
        face.segments(setStates(x), 222);
        // THE ROOM ON THIS SCREEN IS SHARED (23 Dec 2026): name, weight, reps and Log set each answer to a band 48 dp tall.
        space(86);
        line(22).add(LiftFlow.setOf(setNumber, x.sets) + (load != null && !load[2].isEmpty() ? " · " + load[2].toUpperCase(Locale.UK) : ""), LABEL, 22, semibold()).spacing(0.18f).max(360);
        name(x.name, 38, 34, FG, 390, v -> showList(), 36, 146);
        View weighed, counted = null;
        if (load != null) {
            // THE PRESCRIBED WEIGHT, huge; a tap changes it.
            Line weight = line(94).add(load[0], FG, 94, bold()).add(load[1], WatchStyle.KG, 38, bold(), 6)
                    .glow(14, WatchStyle.alpha(NUM, 0.35f)).max(390);
            weight.setOnClickListener(v -> showEdit(x, true));
            weight.setContentDescription(x.byFeel && kg <= 0 ? "No weight set. Tap to set one" : "Weight " + load[0] + " kilograms. Tap to change");
            weighed = weight;
            counted = repsTap(x, reps, 40);
            stage.addView(counted, wide());
        } else {
            // Bodyweight or a hold: the reps are the number that matters.
            Line big = line(94).add(LiftFlow.countText(reps, x.reps), FG, 94, bold())
                    .add(LiftFlow.timed(x.reps) ? "hold" : reps == 1 ? "rep" : "reps", WatchStyle.KG, 38, bold(), 8).glow(14, WatchStyle.alpha(NUM, 0.35f));
            big.setOnClickListener(v -> showEdit(x, false));
            weighed = big;
            line(46).add(bodyLoad(x), MINT, 34, bold()).max(380);
        }
        TodayStore.Logged before = TodayStore.setBefore(this, x, setNumber);
        String previous = before == null ? "" : LiftFlow.previousLine(setNumber, before.kg, before.reps, x.kg >= 0 && !(x.byFeel && before.kg <= 0), x.reps);
        if (!previous.isEmpty()) line(24).add(previous, MUTED, 22, medium()).max(360);
        // SETS NOT YET SAVED ON THE PHONE (10 Dec 2026): said, so a set that has not landed is never a surprise.
        String waiting = PhoneLink.pendingLine(this, s.date);
        if (!waiting.isEmpty()) line(24).add(waiting, MUTED, 20, medium()).max(400);
        grow();
        // A HOLD IS RUN, NOT TYPED (his live session 4 Dec 2026): "Start 40s", the countdown on the wrist, then logged.
        boolean hold = LiftFlow.timed(x.reps);
        mint(hold ? LiftFlow.holdStart(reps, x.perSide) : "Log set", hold && x.perSide ? 300 : 290, 80, hold ? 32 : 36, true, 0, v -> { if (hold) showHold(x, reps); else setDone(s, x, kg, reps); });
        space(34);
        content.reach(weighed, 0, 146, 480, counted != null ? 256 : 366);
        if (counted != null) content.reach(counted, 0, 256, 480, 366);
        redrawLive();
        tick();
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

    /** "GET READY", then the hold counting down; the hold and its buzzes live in the workout service, like the rest. */
    private void showHold(TodayStore.Exercise x, int target) {
        WorkoutService.hold(this, SystemClock.elapsedRealtime(), Math.max(1, target), x.perSide, x.id, x.name);
        drawHold();
    }

    private void drawHold() {
        TodayStore.Exercise x = holdExercise();
        if (x == null) { WorkoutService.hold(this, 0, 0, false); showLift(); return; }
        holdOneSide = 0;
        begin(Screen.HOLD);
        space(104);
        holdKicker = line(30).add("", LABEL, 24, bold()).spacing(0.16f).max(360);
        holdClock = line(124).add("", NUM, 120, bold()).add("s", LABEL, 34, semibold(), 8).max(400);
        name(x.name, 34, 26, FG, 360, null, 0, 0);
        grow();
        mint("Stop", 220, 80, 34, false, 0, v -> stopHold());
        space(40);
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
        space(110);
        line(30).add(LiftFlow.ONE_SIDE_KICKER, LABEL, 24, bold()).spacing(0.16f).max(360);
        line(124).add(String.valueOf(seconds), NUM, 120, bold()).add("s", LABEL, 34, semibold(), 8).max(400);
        name(x.name, 34, 26, FG, 360, null, 0, 0);
        grow();
        TextView one = mint(LiftFlow.oneSideLabel(seconds), 310, 76, 28, false, 0, v -> logHold(x, seconds));
        space(10);
        LinearLayout more = row();
        TextView drop = small(more, "Discard", v -> { holdOneSide = 0; showLog(); });
        space(36);
        content.reach(one, 0, 260, 480, 370);
        content.reach(drop, 0, 370, 480, 480);
    }

    private void logHold(TodayStore.Exercise x, int seconds) {
        WorkoutService.hold(this, 0, 0, false);
        holdOneSide = 0;
        if (x == null || seconds <= 0) { showLift(); return; }
        setDone(TodayStore.read(this), x, x.kg >= 0 ? TodayStore.kg(this, x) : 0, seconds);
    }

    /**
     * A BUILD-UP ROW (his gym report, 1 Dec 2026: "deadlifts went straight to my working sets on the watch").
     * "WARM-UP 1 OF 3" over the lift, the row's own weight and reps as the phone prints them (the phone's numbers win,
     * so they are shown, not changed here), what it builds toward, and the one tap. "Log all N warm-ups" (the phone's
     * own words, his 2 Nov ruling) and "Skip warm-ups" sit under it. The ring counts the build-up rows, not the sets.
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
        face.segments(ring, 222);
        space(86);
        line(22).add(LiftFlow.warmupOf(LiftFlow.warmupPlace(x, n), total), WatchStyle.VIOLET, 22, semibold()).spacing(0.18f).max(360);
        name(x.name, 38, 34, FG, 390, v -> showList(), 36, 200);
        double kg = LiftFlow.warmupKg(x, n);
        int reps = LiftFlow.warmupReps(x, n);
        if (kg >= 0) {
            String[] load = LiftFlow.loadParts(x.load, kg);
            line(76).add(load[0], FG, 78, bold()).add(load[1], WatchStyle.KG, 34, bold(), 6).max(390);
            line(38).add(LiftFlow.repsLine(reps, x.reps), WatchStyle.VIOLET, 36, bold()).max(380);
        } else {
            line(76).add(reps > 0 ? String.valueOf(reps) : "—", FG, 78, bold()).add(reps == 1 ? "rep" : "reps", WatchStyle.KG, 34, bold(), 8);
            // A row with no weight on a lift that takes one is "Weight by feel", as the rest screen says (review S3).
            line(38).add(LiftFlow.warmupByFeel(x, n) ? "Weight by feel" : bodyLoad(x), WatchStyle.VIOLET, 32, bold()).max(380);
        }
        line(24).add(LiftFlow.warmupThen(x, x.kg >= 0 ? TodayStore.kg(this, x) : -1), MUTED, 22, medium()).max(400);
        grow();
        TextView log = mint(LiftFlow.warmupLogLabel(x, state), 340, 72, 32, true, 0, v -> warmupDone(s, x, 1));
        content.reach(log, 0, 260, 480, 370);
        space(12);
        LinearLayout more = row();
        TextView all = null;
        if (!LiftFlow.logAllLabel(left).isEmpty()) {
            all = small(more, "Log all " + left, v -> warmupDone(s, x, left));
            all.setContentDescription(LiftFlow.logAllLabel(left));
            content.reach(all, 0, 370, 240, 480);
        }
        TextView skip = small(more, "Skip", v -> { settle(); TodayStore.skipWarm(this, x); showLog(); });
        skip.setContentDescription(LiftFlow.SKIP_WARMUPS);
        content.reach(skip, all != null ? 240 : 0, 370, 480, 480);
        space(38);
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

    private Line repsTap(TodayStore.Exercise x, int reps, int size) {
        Line r = new Line(this, unit, 46).add(LiftFlow.repsLine(reps, x.reps), MINT, size, bold()).glow(9, WatchStyle.alpha(MINT, 0.35f));
        r.setOnClickListener(v -> showEdit(x, false));
        r.setContentDescription(reps + " reps. Tap to change");
        return r;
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

    /** The rest is over (0:00, or Skip): straight to the next set, a new exercise's announcement, or the summary. */
    private void endRest() {
        WorkoutService.rest(this, 0, 0, null, null);
        showLift();
    }

    private boolean resting() { return WorkoutService.LIVE.restEndsAt > 0; }

    private Line restClock, restRecovery;

    private void showRest() {
        begin(Screen.REST);
        TodayStore.Session s = TodayStore.read(this);
        TodayStore.Exercise x = s == null ? null : nextExercise(s);
        // HOW DID THAT FEEL (W-C 6): after the last working set of a lift the phone would ask about, its three answers. While
        // it is asked it takes the place of the set line and the saving line (23 Dec 2026), so what ends the rest is whole;
        // answered, they are back.
        TodayStore.Exercise was = s == null ? null : exerciseById(s, WorkoutService.LIVE.restAfterId);
        String felt = was == null ? "" : TodayStore.effort(this, s.date, was.id);
        boolean asks = was != null && felt.isEmpty() && LiftFlow.asksEffort(was.askEffort, TodayStore.done(this, was), was.sets);
        space(86);
        Line kicker = line(22).add("REST", LABEL, 22, semibold()).spacing(0.18f);
        kicker.setOnClickListener(v -> showList());
        // The whole of the clock and the name opens the list.
        content.reach(kicker, 0, 84, 480, asks ? 224 : 260);
        restClock = line(80).add("", NUM, 92, bold()).glow(14, WatchStyle.alpha(NUM, 0.35f)).max(390);
        restRecovery = asks ? null : line(22).add("", LABEL, 22, semibold()).max(400);
        // WHAT COMES NEXT, ENOUGH TO SET UP WITHOUT THE PHONE (his watch report, 1 Dec 2026): the lift, then which set,
        // its weight and reps, the numbers the next set's screen opens on.
        name(x == null ? LiftFlow.LAST_REST_LINE : x.name, 34, 30, MINT, 400, null, 0, 0);
        if (asks) {
            line(24).add(LiftFlow.EFFORT_ASK, LABEL, 22, semibold()).max(400);
            LinearLayout feel = row();
            float[] at = { 0, 175, 305, 480 };
            int i = 0;
            for (String e : LiftFlow.EFFORTS) {
                TextView chip = effortChip(feel, LiftFlow.effortLabel(e), v -> sendEffort(s, was, e));
                content.reach(chip, at[i], 224, at[++i], 300);
            }
        } else {
            if (x != null) {
                line(36).add(LiftFlow.upNextSet(x, state) + " · ", LABEL, 26, semibold())
                        .add(LiftFlow.upNextLoad(x, state, workKg(x), TodayStore.reps(this, x)), FG, 32, bold()).max(400);
            }
            String waiting = s == null ? "" : PhoneLink.pendingLine(this, s.date);
            if (waiting.isEmpty() && was != null) waiting = LiftFlow.effortStatus(felt, was.felt);
            if (!waiting.isEmpty()) line(22).add(waiting, MUTED, 20, medium()).max(400);
        }
        grow();
        LinearLayout nudge = row();
        TextView less = small(nudge, "−15s", v -> nudgeRest(-1));
        TextView more = small(nudge, "+15s", v -> nudgeRest(1));
        space(8);
        if (x == null) mint("Finish workout", 270, 72, 32, true, 0, v -> skipRest());
        else outline("Skip rest", 250, 72, 34, v -> skipRest());
        space(32);
        // WHERE THE ROOM RUNS OUT (the answers, −15s and +15s together), Skip rest or Finish workout keeps its whole 48 dp.
        float from = asks ? 300 : 260;
        content.reach(less, 0, from, 240, 370);
        content.reach(more, 240, from, 480, 370);
        redrawLive();
        tick();
    }

    private TodayStore.Exercise exerciseById(TodayStore.Session s, String id) {
        if (id == null) return null;
        for (TodayStore.Exercise e : s.exercises) if (id.equals(e.id)) return e;
        return null;
    }

    /** One of the three answers, smaller than a control so three fit across the face. */
    private TextView effortChip(LinearLayout parent, String words, View.OnClickListener onClick) {
        TextView t = pill(words, 20, WatchStyle.ON_OUTLINE, WatchStyle.outlinePill(u(28), 1.5f * unit, WatchStyle.CARD_2));
        t.setOnClickListener(onClick);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(u(122), u(56));
        lp.leftMargin = u(4); lp.rightMargin = u(4);
        fit(t, 122, 12);
        parent.addView(t, lp);
        return t;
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
        startedId = x.id;
        if (WorkoutService.LIVE.running) WorkoutService.LIVE.endedAt = 0;
        endRest();
    }

    // ---------------------------------------------------------------- EDIT: one number, − / + and the bezel

    private TodayStore.Exercise editing;
    private boolean editingKg;
    private Line editValue;
    private int dialSteps;
    /** A held − or + repeats after this long, then this often. */
    private static final long REPEAT_AFTER_MS = 450, REPEAT_EVERY_MS = 120;

    private void showEdit(TodayStore.Exercise x, boolean kg) {
        begin(Screen.EDIT);
        editing = x; editingKg = kg;
        face.dial(dialSteps);
        space(56);
        line(28).add("TURN BEZEL OR TAP", LABEL, 22, semibold()).spacing(0.18f);
        space(4);
        String[] name = LiftFlow.titleLines(x.name);
        if (x.name.length() > 26) name(x.name, 42, 32, FG, 380, null, 0, 0);
        else {
            Line n = line(36).max(380);
            if (!name[0].isEmpty()) n.add(name[0] + " ", FG, 32, bold());
            n.add(name[1], MINT, 32, bold());
        }
        space(2);
        editValue = line(112).glow(14, WatchStyle.alpha(NUM, 0.35f)).max(390);
        space(10);
        LinearLayout r = row();
        content.reach(stepButton(r, R.drawable.ic_minus, "Decrease", -1), 0, DIAL_FROM, 240, DIAL_TO);
        content.reach(stepButton(r, R.drawable.ic_plus, "Increase", 1), 240, DIAL_FROM, 480, DIAL_TO);
        grow();
        mint("Done", 300, 92, 36, false, 0, v -> showLog());
        space(52);
        drawEdit();
    }

    private void drawEdit() {
        if (editing == null || editValue == null) return;
        editValue.clear();
        if (editingKg) {
            double ekg = TodayStore.kg(this, editing);
            String[] load = LiftFlow.loadParts(editing.load, ekg);
            editValue.add(LiftFlow.kgShown(ekg, editing.byFeel), NUM, 112, bold()).add(load[1], LABEL, 34, semibold(), 8);
        } else {
            int reps = TodayStore.reps(this, editing);
            editValue.add(String.valueOf(reps), NUM, 112, bold()).add(LiftFlow.timed(editing.reps) ? "sec" : reps == 1 ? "rep" : "reps", LABEL, 34, semibold(), 8);
        }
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
    private View stepButton(LinearLayout parent, int icon, String words, int dir) {
        ImageView b = new ImageView(this);
        b.setImageResource(icon);
        int pad = u(19);
        b.setPadding(pad, pad, pad, pad);
        b.setScaleType(ImageView.ScaleType.FIT_CENTER);
        b.setBackground(WatchStyle.outlinePill(u(36), 1.5f * unit, WatchStyle.CARD));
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
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(u(150), u(72));
        lp.leftMargin = u(7); lp.rightMargin = u(7);
        parent.addView(b, lp);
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
        if (screen != Screen.LIST) settle();
        homeClock = null; circuitOpen = false; cardioIsHome = false;
        screen = Screen.LIST;
        stopTimers();
        applyKeepOn();
        content.clear();
        face.pill(false, 0, 0);
        face.none();
        scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false);
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        list.setGravity(Gravity.CENTER_HORIZONTAL);
        list.setPadding(u(50), u(56), u(50), u(110));
        scroll.addView(list);
        content.addView(scroll, match());
        stage = list;
        TodayStore.Session s = TodayStore.read(this);
        line(28).add("ALL EXERCISES", LABEL, 22, semibold()).spacing(0.14f).max(320);
        space(10);
        if (s == null) { listButton("Back", v -> showHome()); return; }
        for (TodayStore.Exercise e : s.exercises) {
            int done = TodayStore.done(this, e);
            boolean finished = done >= e.sets;
            String sub = finished ? "Done" : (TodayStore.skipped(this, e) ? "Moved on · " : "") + done + " of " + e.sets + " sets";
            tile(e.name, sub, finished, finished ? null : v -> { TodayStore.choose(this, e); startedId = null; WorkoutService.rest(this, 0, 0, null, null); showLift(); });
        }
        TodayStore.Exercise x = nextExercise(s);
        if (x != null && exerciseAfter(s, x) != null) listButton("Next exercise", v -> moveOn(x));
        TodayStore.Exercise last = find(s, WorkoutService.LIVE.restAfterId);
        if (last != null && TodayStore.done(this, last) > 0) listButton("Undo set " + TodayStore.done(this, last), v -> undoLast(s, last));
        // The phone's timer, back on screen after he left it (his report, 1 Dec 2026).
        if (PhoneTimer.live(TodayStore.readTimer(this))) listButton("Phone timer", v -> showTimer());
        if (WorkoutService.LIVE.running) listButton("End workout", v -> { WorkoutService.rest(this, 0, 0, null, null); showSummary(); });
        listButton("Back", v -> { if (resting()) showRest(); else showLift(); });
    }

    /** "Next exercise": leave x's remaining sets (the phone keeps them open) and go straight to what comes after. */
    private void moveOn(TodayStore.Exercise x) {
        settle();
        TodayStore.skip(this, x);
        TodayStore.chooseNone(this);
        startedId = null;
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
        face.progress(1f, MINT, WatchStyle.BORDER, 226, false);
        space(56);
        Line kicker = line(28).add("WORKOUT DONE", LABEL, 22, semibold()).spacing(0.18f);
        kicker.setOnClickListener(v -> showList());
        space(14);
        boolean timed = l.startedAt > 0 && l.endedAt > l.startedAt;
        long took = l.endedAt - l.startedAt;
        line(96).add(timed ? LiftFlow.duration(took) : "–", NUM, 96, bold())
                .add(timed ? LiftFlow.minWord(took) : "", LABEL, 34, semibold(), 8).glow(14, WatchStyle.alpha(NUM, 0.35f)).max(400);
        space(6);
        line(36).add(LiftFlow.summaryLine(sets, exercises), TERTIARY, 30, semibold()).max(400);
        space(4);
        double lifted = TodayStore.lifted(this, s);
        line(36).add(lifted > 0 ? LiftFlow.liftedLine(lifted) : "", MINT, 30, semibold()).max(400);
        grow();
        mint("Save", 300, 92, 38, false, R.drawable.ic_check, v -> endLift());
        space(52);
    }

    private void endLift() {
        WorkoutService.Live l = WorkoutService.LIVE;
        // ITS CALORIES GO TO THE PHONE (his request 27 Nov 2026: "my watch was on the weight session ... it didn't log
        // any calories burned"), kept with the day's session and shown on its summary. AND THE END ITSELF, always (his
        // live session 4 Dec 2026: the watch said "Session done" while the phone still read "IN PROGRESS"): the phone
        // finishes its session the way its own Finish does, once the watch's sets are saved.
        WorkoutService.tellLiftEnd(this);
        if (l.running) WorkoutService.end(this); else WorkoutService.dayOver(this);
        startedId = null;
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
        face.progress(savedSent ? 1f : 0f, MINT, WatchStyle.BORDER, 226, false);
        space(savedSent ? 110 : 150);
        if (savedSent) {
            ImageView ic = new ImageView(this);
            ic.setImageResource(R.drawable.ic_check);
            ic.setImageTintList(ColorStateList.valueOf(MINT));
            stage.addView(ic, centred(80, 80));
            space(16);
        }
        line(48).add(head, savedSent ? FG : WatchStyle.WARN, 40, bold()).max(380);
        name(detail, 52, 26, TERTIARY, 400, null, 0, 0);
        grow();
        outline(kept ? "Back" : "Done", 260, 80, 34, v -> { boolean on = cardioNext; cardioNext = false; if (on) showCardioStart(); else showHome(); });
        space(52);
    }

    // ---------------------------------------------------------------- CARDIO

    /** 0 is the day's planned cardio when there is one, then Run, Walk, Cycle, Row. */
    private int cardioIndex;
    private static final String[][] FREE = { { "Run", "Outdoor", "Run", "run" }, { "Walk", "Outdoor", "Walk", "walk" }, { "Bike", "", "Cycle", "ride" }, { "Row", "", "Row", "row" } };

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
        face.progress(0.003f, MINT, WatchStyle.SEG_UPCOMING, 226, false);
        space(56);
        line(28).add(planned ? "TODAY · CARDIO" : "CARDIO", LABEL, 22, semibold()).spacing(0.18f);
        space(14);
        String[] name = planned ? LiftFlow.titleLines(k.name) : new String[] { free[1], free[2] };
        if (!name[0].isEmpty()) line(54).add(name[0], FG, 50, bold()).max(380);
        Line last = line(54).add(name[1], MINT, 50, bold()).max(400);
        last.setOnClickListener(v -> switchCardio(1));
        content.reach(last, 0, 70, 480, 262);
        space(4);
        line(36).add(planned ? k.line : "No goal · just go", TERTIARY, 30, semibold()).max(400);
        if (name[0].isEmpty()) space(54);
        line(30).add("Bezel or tap to switch", MUTED, 20, medium());
        homeLinks(262, false);
        grow();
        String verb = planned ? (k.rounds > 0 ? "intervals" : "session") : free[3];
        mint("Start " + verb, 300, 92, 38, false, 0, v -> { if (planned) startPlannedCardio(k); else startCardio(free[0]); });
        space(52);
    }

    /** The planned session: logged under the plan's own name; its rounds or minutes run and buzz in the service. */
    private void startPlannedCardio(TodayStore.Cardio k) {
        if (WorkoutService.LIVE.running) { beside(); return; }
        if (!hasHeartPermission()) { askForHeart(); return; }
        WorkoutService.startPlanned(this, k);
        running(k.activity);
        showCardio();
    }

    /** A workout is already running: a lift is asked about, cardio is gone back to. Never started over. */
    private void beside() { if ("lift".equals(WorkoutService.LIVE.kind)) showLiftOpen(); else backToWorkout(); }

    private void startCardio(String activity) {
        if (WorkoutService.LIVE.running) { beside(); return; }
        if (!hasHeartPermission()) { askForHeart(); return; }
        WorkoutService.start(this, "cardio", activity);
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

    private Line cardioKicker, clock, distance, goal;

    private String cardioWord() {
        WorkoutService.Live l = WorkoutService.LIVE;
        if (!l.display.isEmpty() && planned()) return l.display.toUpperCase(Locale.UK);
        return "Bike".equals(l.activity) ? "CYCLE" : l.activity.toUpperCase(Locale.UK);
    }

    private String distanceWords() {
        WorkoutService.Live l = WorkoutService.LIVE;
        if (l.distanceM >= 0) return String.format(Locale.UK, "%.1f km", l.distanceM / 1000);
        return l.kcal > 0 ? Math.round(l.kcal) + " kcal" : "";
    }

    private void showCardio() {
        begin(Screen.CARDIO);
        space(100);
        cardioKicker = line(28).add(cardioWord(), LABEL, 22, semibold()).spacing(0.18f).max(360);
        clock = line(112).add("0:00", NUM, 112, bold()).glow(14, WatchStyle.alpha(NUM, 0.35f)).max(390);
        space(6);
        distance = line(38).add("", MINT, 32, bold()).max(380);
        goal = line(30).add("", TERTIARY, 26, semibold()).max(360);
        grow();
        outline("Pause", 250, 80, 34, v -> { WorkoutService.pause(this); showPaused(); });
        space(40);
        redrawLive();
        tick();
    }

    private void showPaused() {
        begin(Screen.PAUSED);
        space(90);
        line(26).add("PAUSED", LABEL, 22, semibold()).spacing(0.18f);
        line(100).add(LiftFlow.duration(WorkoutService.activeMs()), TERTIARY, 104, bold()).max(390);
        line(32).add(LiftFlow.joined(distanceWords(), LiftFlow.stepsLine(WorkoutService.LIVE.steps)), MUTED, 30, semibold()).max(380);
        grow();
        content.reach(mint("Resume", 290, 84, 36, true, 0, v -> { WorkoutService.resume(this); showCardio(); }), 0, 256, 480, 366);
        space(12);
        content.reach(holdToEnd(), 0, 366, 480, 480);
        space(36);
        redrawLive();
        tick();
    }

    /** Ending takes a press and hold, with ticks as it goes, so a wet wrist cannot end a run. */
    private View holdToEnd() {
        TextView b = pill("Hold to end", 30, WatchStyle.ON_OUTLINE, WatchStyle.outlinePill(u(36), 1.5f * unit, WatchStyle.CARD_2));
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
        stage.addView(b, centred(240, 72));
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
        face.progress(1f, MINT, WatchStyle.BORDER, 226, false);
        space(60);
        String word = cardioWord() + " DONE";
        line(26).add(word.length() > 14 ? "SESSION DONE" : word, LABEL, 22, semibold()).spacing(0.18f).max(360);
        space(6);
        long ms = (l.endedAt > 0 ? l.endedAt : System.currentTimeMillis()) - l.startedAt - l.pausedMs;
        line(90).add(LiftFlow.duration(ms), NUM, 92, bold()).add(LiftFlow.minWord(ms), LABEL, 34, semibold(), 8).glow(14, WatchStyle.alpha(NUM, 0.35f)).max(400);
        space(2);
        line(34).add(LiftFlow.joined(distanceWords(), LiftFlow.stepsLine(l.steps)), MINT, 30, semibold()).max(400);
        int zone = WorkoutService.mostlyZone();
        int minutes = WorkoutService.zoneMinutes(zone);
        String heart = l.zones.readings() > 0 ? "avg " + l.zones.averageBpm() + " bpm" : "";
        // IT STOPPED BY ITSELF (the app was closed, or another app took over): said, with when, so the time above is no surprise.
        if (l.cutShort) line(32).add("Recording stopped at " + new SimpleDateFormat("HH:mm", Locale.UK).format(new Date(l.endedAt)), WatchStyle.WARN, 26, semibold()).max(400);
        else line(32).add(LiftFlow.joined(heart, LiftFlow.zoneSummary(zone, minutes)), TERTIARY, 30, semibold()).max(400);
        // An accidental start must be droppable: quiet, above the one main button.
        Line discard = new Line(this, unit, 56).add("Discard", MUTED, 26, semibold());
        discard.setOnClickListener(v -> { WorkoutService.LIVE.unsaved = false; WorkoutService.forget(this); showHome(); });
        stage.addView(discard, wide());
        content.reach(discard, 0, 250, 480, 338);
        grow();
        mint("Save", 300, 90, 38, false, R.drawable.ic_check, v -> {
            if (zone > 0) logCardio(zone <= 2 ? "easy" : zone == 3 ? "steady" : "hard", zone);
            else showEffort();
        });
        space(52);
    }

    /** With no zone to read the effort from, the phone still needs one: Easy, Steady or Hard. */
    private void showEffort() {
        begin(Screen.EFFORT);
        face.progress(1f, MINT, WatchStyle.BORDER, 226, false);
        space(62);
        line(28).add("HOW DID IT FEEL?", LABEL, 22, semibold()).spacing(0.14f);
        space(14);
        for (String e : new String[] { "Easy", "Steady", "Hard" }) {
            outline(e, 280, 80, 34, v -> logCardio(e.toLowerCase(Locale.UK), 0));
            space(30);
        }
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
        if (screen != Screen.TIMERS) settle();
        homeClock = null; circuitOpen = false; cardioIsHome = false;
        screen = Screen.TIMERS;
        stopTimers();
        applyKeepOn();
        content.clear();
        face.pill(false, 0, 0);
        face.none();
        scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false);
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        list.setGravity(Gravity.CENTER_HORIZONTAL);
        list.setPadding(u(50), u(56), u(50), u(110));
        scroll.addView(list);
        content.addView(scroll, match());
        stage = list;
        line(28).add("TIMERS", LABEL, 22, semibold()).spacing(0.14f).max(320);
        space(10);
        // HIS CHOSEN SETUP SCREEN (4 Dec 2026): rounds, work and rest set on the watch, first in the list.
        tile("Round timer", "Set rounds, work and rest", false, v -> showRoundSetup());
        for (String[] r : TodayStore.timerRounds(this)) tile(r[1], r[2], false, v -> sendTimer("start", "round", r[0], 0));
        for (int m : TodayStore.timerMinutes(this)) tile(PhoneTimer.minutesLabel(m), "Countdown", false, v -> sendTimer("start", "countdown", null, m * 60));
        tile("Stopwatch", "Counts up", false, v -> sendTimer("start", "stopwatch", null, 0));
        tile("Lap timer", "Counts up, with laps", false, v -> sendTimer("start", "lap", null, 0));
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
        face.pill(false, 0, 0);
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
     * own ink, "ROUND 1 OF 8" over a big time, the phase word beside it, one "what's next" line, the heart rate pill on
     * top. While it runs the controls are locked ("Hold to unlock", a long press shows them for a few seconds) so a
     * sleeve never pauses it; done, a round offers Log session (the phone logs it its own way) and Reset.
     */
    private void showTimer() {
        PhoneTimer.State t = TodayStore.readTimer(this);
        if (!PhoneTimer.live(t)) { leaveTimer(); return; }
        TodayStore.seeTimer(this, PhoneTimer.key(t));
        begin(Screen.TIMER);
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
        if (clockOnly) face.progress(0f, WatchStyle.MINT, WatchStyle.SECONDARY, 222, false); else face.none();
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

    private boolean pillScreen() {
        return screen == Screen.LOG || screen == Screen.REST || screen == Screen.CARDIO || screen == Screen.PAUSED || screen == Screen.TIMER;
    }

    private void redrawLive() {
        WorkoutService.Live l = WorkoutService.LIVE;
        ambientWhileRunning();
        applyKeepOn();
        // The pill shows only a fresh reading (his brief "Hide the pill if there's no reading").
        boolean fresh = l.running && l.bpm > 0 && System.currentTimeMillis() - l.bpmAt <= WorkoutService.HR_HOLD_MS;
        face.pill(pillScreen() && fresh, l.bpm, fresh ? Zones.zoneOf(l.bpm, TodayStore.estimatedMax(this), TodayStore.restingBpm(this)) : 0);
        face.pillDim(screen == Screen.PAUSED);
        if (inAmbient) { drawAmbient(); return; }
        if (screen == Screen.HOME && homeClock != null) homeClock.text(LiftFlow.duration("lift".equals(l.kind) && l.endedAt == 0 ? System.currentTimeMillis() - l.startedAt : WorkoutService.activeMs()));
        if (screen == Screen.REST && restClock != null) {
            // The service buzzes (10s before and at the end, screen on or off); the screen only shows it.
            long left = Math.max(0, l.restEndsAt - SystemClock.elapsedRealtime());
            restClock.text(LiftFlow.duration(left + 999));
            // How far the heart rate has come down since the set (W-C 7): shown, never judged; blank without readings.
            if (restRecovery != null) restRecovery.text(LiftFlow.recovery(l.restStartBpm, fresh ? l.bpm : 0, SystemClock.elapsedRealtime() - l.restStartedAt));
            face.progress(l.restTotalMs > 0 ? left / (float) l.restTotalMs : 0f, WatchStyle.VIOLET, WatchStyle.SECONDARY, 222, true);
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
                face.progress(ph.done ? 1f : ph.phaseMs > 0 ? 1f - ph.leftMs / (float) ph.phaseMs : 0f, work ? MINT : WatchStyle.VIOLET, WatchStyle.SECONDARY, 222, true);
            } else {
                clock.text(LiftFlow.duration(WorkoutService.activeMs()));
                face.progress(0f, MINT, WatchStyle.SECONDARY, 222, true);
                // STEPS ON FOOT (his report 29 Nov 2026, "the watch screen isn't showing steps"): under the distance.
                distance.text(distanceWords());
                goal.text(LiftFlow.stepsLine(l.steps));
            }
        }
        if (screen == Screen.PAUSED) {
            float f = planned() ? Math.min(1f, WorkoutService.activeMs() / (l.pMinutes * 60_000f)) : 0f;
            face.progress(f, WatchStyle.VIOLET, WatchStyle.SECONDARY, 222, true);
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

    /** A fresh screen: the old one's timers stopped, the face cleared, a column the size of the round screen. */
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
        if (!pillScreen()) face.pill(false, 0, 0);
        stage = new LinearLayout(this);
        stage.setOrientation(LinearLayout.VERTICAL);
        stage.setGravity(Gravity.CENTER_HORIZONTAL);
        stage.setClipChildren(false); // the tail of a "g" may hang below its own line
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(u(480), u(480), Gravity.CENTER);
        content.addView(stage, lp);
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
    private void name(String words, int height, int size, int color, int max, View.OnClickListener onClick, int from, int to) {
        Line one = new Line(this, unit, height).add(words, color, size, bold()).max(max);
        String[] halves = LiftFlow.evenLines(words);
        boolean two = !halves[0].isEmpty() && one.drawnSize() < 21.5f;
        View taps = one;
        if (!two) stage.addView(one, wide());
        else {
            for (String half : halves) taps = line(Math.round(height * 0.58f)).add(half, color, Math.max(22, size * 0.68f), bold()).max(max);
            taps.setContentDescription(words); // read out whole
        }
        if (onClick == null) return;
        taps.setOnClickListener(onClick);
        content.reach(taps, 0, from, 480, to);
    }

    /** The words of a button made to fit inside it: grown by the text size setting where there is room, shrunk where there is not. */
    private void fit(TextView t, int width) { fit(t, width, 26); }

    private void fit(TextView t, int width, int inset) {
        float size = t.getTextSize() * textScale(), room = u(width - inset) - t.getPaddingLeft() - t.getPaddingRight();
        android.text.TextPaint p = new android.text.TextPaint(t.getPaint());
        p.setTextSize(size);
        float w = p.measureText(t.getText().toString());
        t.setTextSize(TypedValue.COMPLEX_UNIT_PX, w > room ? size * room / w : size);
    }

    private Line line(int height) {
        Line l = new Line(this, unit, height);
        stage.addView(l, wide());
        return l;
    }

    private android.graphics.Typeface medium() { return WatchStyle.medium(this); }
    private android.graphics.Typeface semibold() { return WatchStyle.semibold(this); }
    private android.graphics.Typeface bold() { return WatchStyle.bold(this); }

    private LinearLayout row() {
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setGravity(Gravity.CENTER);
        stage.addView(r, wide());
        return r;
    }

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

    /** The one mint button on a screen; `lit` is the brighter mint of Log set, Resume and Finish. */
    private TextView mint(String words, int w, int h, int size, boolean lit, int icon, View.OnClickListener onClick) {
        TextView t = pill(words, size, WatchStyle.ON_MINT, WatchStyle.mintPill(u(h / 2f), lit));
        t.setOnClickListener(onClick);
        if (icon != 0) {
            Drawable d = getDrawable(icon);
            if (d != null) {
                d = d.mutate();
                d.setTint(WatchStyle.ON_MINT);
                d.setBounds(0, 0, u(40), u(40));
                t.setCompoundDrawables(d, null, null, null);
                t.setCompoundDrawablePadding(u(10));
                t.setPadding(u(72), 0, u(72), 0);
            }
        }
        t.setElevation(u(16));
        t.setOutlineSpotShadowColor(MINT);
        t.setOutlineAmbientShadowColor(MINT);
        fit(t, w);
        stage.addView(t, centred(w, h));
        return t;
    }

    private TextView outline(String words, int w, int h, int size, View.OnClickListener onClick) {
        TextView t = pill(words, size, WatchStyle.ON_OUTLINE, WatchStyle.outlinePill(u(h / 2f), 1.5f * unit, WatchStyle.CARD_2));
        t.setOnClickListener(onClick);
        fit(t, w);
        stage.addView(t, centred(w, h));
        return t;
    }

    private TextView small(LinearLayout parent, String words, View.OnClickListener onClick) { return small(parent, words, 140, onClick); }

    private TextView small(LinearLayout parent, String words, int width, View.OnClickListener onClick) {
        TextView t = pill(words, 28, WatchStyle.ON_OUTLINE, WatchStyle.outlinePill(u(32), 1.5f * unit, WatchStyle.CARD_2));
        t.setOnClickListener(onClick);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(u(width), u(64));
        lp.leftMargin = u(6); lp.rightMargin = u(6);
        fit(t, width);
        parent.addView(t, lp);
        return t;
    }

    /** A row of a list: the pill as designed, in a row a whole 48 dp tall that all answers to a finger. */
    private void listButton(String words, View.OnClickListener onClick) {
        TextView t = pill(words, 28, WatchStyle.ON_OUTLINE, WatchStyle.outlinePill(u(36), 1.5f * unit, WatchStyle.CARD_2));
        t.setClickable(false); t.setFocusable(false);
        FrameLayout row = new FrameLayout(this);
        row.setOnClickListener(onClick);
        row.setContentDescription(words);
        fit(t, 370);
        row.addView(t, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, u(76), Gravity.CENTER));
        stage.addView(row, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, finger()));
    }

    /** 48 dp, pixels. */
    private int finger() { return (int) Math.ceil(TouchLayout.MIN_DP * getResources().getDisplayMetrics().density); }

    private void tile(String name, String sub, boolean finished, View.OnClickListener onClick) {
        LinearLayout t = new LinearLayout(this);
        t.setOrientation(LinearLayout.VERTICAL);
        t.setGravity(Gravity.CENTER);
        t.setMinimumHeight(finger());
        t.setBackground(WatchStyle.outlinePill(u(34), 1.5f * unit, WatchStyle.CARD));
        t.setPadding(u(18), u(10), u(18), u(12));
        TextView n = new TextView(this);
        n.setText(name);
        n.setTextSize(TypedValue.COMPLEX_UNIT_PX, 28 * unit * textScale());
        n.setTypeface(bold());
        n.setTextColor(finished ? MUTED : FG);
        n.setGravity(Gravity.CENTER);
        TextView s = new TextView(this);
        s.setText(sub);
        s.setTextSize(TypedValue.COMPLEX_UNIT_PX, 22 * unit * textScale());
        s.setTypeface(medium());
        s.setTextColor(finished ? MINT : LABEL);
        s.setGravity(Gravity.CENTER);
        t.addView(n);
        t.addView(s);
        if (onClick != null) t.setOnClickListener(onClick);
        LinearLayout.LayoutParams lp = wide();
        lp.topMargin = u(10);
        stage.addView(t, lp);
    }
}
