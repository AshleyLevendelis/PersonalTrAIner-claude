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

    /** Today's session changed on the phone: redraw the home or lift screen if it is showing. */
    static void refreshIfOpen() {
        MainActivity a = open.get();
        // THE LIFT SCREENS FOLLOW THE PHONE (27 Nov 2026, his gym report): a set or a swap on the phone must not leave the
        // watch naming another exercise. An edit and the list are left as they are; a rest is redrawn, its clock untouched.
        if (a != null) a.runOnUiThread(() -> {
            if (a.screen == Screen.HOME || (a.screen == Screen.CARDIO_START && !a.hasLifting())) a.showHome(); else if (a.screen == Screen.NEXT || a.screen == Screen.LOG) a.showLift();
            // A SWAP OR REMOVAL ON THE PHONE (his live session 4 Dec 2026): the list shows the phone's day as it is now, and
            // an exercise being changed that the phone no longer has is left, said, never logged under its old name.
            else if (a.screen == Screen.LIST) a.showList();
            // ...and a hold for an exercise the phone no longer has stops, said, never logged under its old name (S7).
            else if (a.screen == Screen.HOLD && WorkoutService.LIVE.holdId != null && a.holdExercise() == null) { WorkoutService.hold(a, 0, 0, false); a.toast("That exercise changed on your phone"); a.showLift(); }
            else if (a.screen == Screen.EDIT && a.editing != null && !LiftFlow.stillOnDay(a.editing, a.todayExercises())) { a.toast("That exercise changed on your phone"); a.showLift(); }
            // ...and the rest's "what comes next" takes the phone's next set as it arrives (the nudged weight, the
            // copied reps: his 1 Dec report), the clock running on in the workout service.
            else if (a.screen == Screen.REST && a.resting()) a.showRest();
            // THE PHONE'S TIMER (his report, 1 Dec 2026): shown when it starts, followed while it runs, gone when it ends.
            a.onPhoneTimer();
            // A plan that arrived can change where Back goes (the cardio start was the home, and is not now).
            a.refreshBack();
        });
    }

    private enum Screen { HOME, NEXT, LOG, EDIT, REST, SUMMARY, LIST, CARDIO_START, CARDIO, PAUSED, CARDIO_DONE, EFFORT, SENT, TIMER, TIMERS, SETUP, HOLD, COUNTDOWNS, ROUND_LOG }
    private Screen screen = Screen.HOME;
    private final Handler main = new Handler(Looper.getMainLooper());

    private FaceView face;
    private FrameLayout content;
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
        FrameLayout root = new FrameLayout(this);
        face = new FaceView(this);
        face.setLayerType(View.LAYER_TYPE_SOFTWARE, null); // the glows are blurred
        root.addView(face, match());
        content = new FrameLayout(this);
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
        askPermissions();
        // AFTER A WIPE, A REINSTALL OR A RE-PAIR the watch holds no timer note, and the phone would not re-send one it
        // thinks the watch already has (the lead's review N5 gap): ask, and the phone always answers.
        PhoneLink.askTimer(this);
    }

    @Override
    protected void onResume() {
        super.onResume();
        WorkoutService.appVisible = true;
        open = new WeakReference<>(this);
        WorkoutService.setOnChange(this::onLive);
        PhoneLink.flush(this);
        WorkoutService.Live l = WorkoutService.LIVE;
        if (l.running) {
            if ("lift".equals(l.kind)) {
                if (resting()) { if (l.restEndsAt > SystemClock.elapsedRealtime()) showRest(); else endRest(); }
                else if (l.endedAt > 0) showSummary();
                // A HOLD RUNNING picks up where its clock says, on a fresh screen too (the lead's review S8); a hold
                // stopped with one side held keeps asking.
                else if (l.holdId != null) { if (screen == Screen.HOLD) { main.removeCallbacks(holdTicker); holdTicker.run(); } else drawHold(); }
                else if (screen != Screen.EDIT && screen != Screen.LIST && screen != Screen.SETUP && screen != Screen.HOLD) showLift();
            } else if (WorkoutService.paused()) showPaused(); else showCardio();
        } else if (screen == Screen.CARDIO_START && hasLifting()) {
            showCardioStart(); // drawn again, so its GPS look starts again (onPause stopped it)
        } else if (screen != Screen.CARDIO_DONE && screen != Screen.EFFORT && screen != Screen.SUMMARY && screen != Screen.SENT && screen != Screen.SETUP
                && screen != Screen.TIMERS && screen != Screen.COUNTDOWNS && screen != Screen.ROUND_LOG) {
            showHome();
        }
        onPhoneTimer();
        // OPENED FROM A TILE (W-C 4): the timer tile opens the running timer, or the Timers list; the today tile Home.
        String opened = getIntent() == null ? null : getIntent().getStringExtra("open");
        if (opened != null) {
            getIntent().removeExtra("open");
            if ("timers".equals(opened) && !WorkoutService.LIVE.running) {
                if (PhoneTimer.live(TodayStore.readTimer(this))) showTimer(); else showTimers();
            }
        }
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
        WorkoutService.setOnChange(null);
        // OFF SCREEN: nothing of ours keeps it on or redraws it (his "make sure it doesn't drain the battery", 4 Dec 2026).
        // onResume draws the screen again, which restarts its own ticker.
        keepOn(0);
        stopTimers();
        stopGpsWatch(); // the GPS look of the cardio start never runs off screen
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
        return LiftFlow.backTarget(screen.name(), s != null && !s.exercises.isEmpty(), resting(), x != null && TodayStore.done(this, x) > 0);
    }

    /** Back is ours on every screen but the home (LiftFlow.backTarget's "exit"): set on every screen and when a plan arrives. */
    private void refreshBack() { back.setEnabled(!"exit".equals(backTargetHere())); }

    private void stepBack() {
        // Off the phone's timer: back where he was, and not shown again until the phone starts or changes it.
        if (screen == Screen.TIMER) { leaveTimer(); return; }
        if (screen == Screen.SETUP || screen == Screen.COUNTDOWNS) { showTimers(); return; }
        // T1's "‹ TIMERS" and the swipe: back where the Timers were opened from (the cardio start, or Home).
        if (screen == Screen.TIMERS) { leaveTimers(); return; }
        if (screen == Screen.ROUND_LOG) { showTimer(); return; }
        if (screen == Screen.HOLD) { holdOneSide = 0; WorkoutService.hold(this, 0, 0, false); showLog(); return; }
        switch (backTargetHere()) {
            case "LOG": showLog(); return;
            case "NEXT": startedId = null; showLift(); return;
            case "LIFT": showLift(); return;
            case "REST": showRest(); return;
            case "CARDIO_DONE": showCardioDone(); return;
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
        // A rest that ran out while another screen was up still ends on the next set.
        if (screen == Screen.REST && resting() && WorkoutService.LIVE.restEndsAt <= SystemClock.elapsedRealtime()) { endRest(); return; }
        redrawLive();
    }

    private void toast(String words) { android.widget.Toast.makeText(this, words, android.widget.Toast.LENGTH_LONG).show(); }

    // ---------------------------------------------------------------- AMBIENT: the time, when the rest ends, and cardio's time moving

    private boolean ambientOn, inAmbient;

    private final AmbientLifecycleObserver ambient = androidx.wear.ambient.AmbientLifecycleObserverKt.AmbientLifecycleObserver(this, new AmbientLifecycleObserver.AmbientLifecycleCallback() {
        @Override public void onEnterAmbient(@NonNull AmbientLifecycleObserver.AmbientDetails details) { ambient(true); }
        @Override public void onUpdateAmbient() { drawAmbient(); }
        @Override public void onExitAmbient() { ambient(false); }
    });

    /** Ambient only while a workout runs: a screen left on Home goes back to the watch face as any app does. */
    private void ambientWhileRunning() {
        boolean want = WorkoutService.LIVE.running || (screen == Screen.TIMER && PhoneTimer.live(TodayStore.readTimer(this)));
        if (want == ambientOn) return;
        ambientOn = want;
        if (want) getLifecycle().addObserver(ambient); else getLifecycle().removeObserver(ambient);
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
        else if (screen == Screen.CARDIO || screen == Screen.PAUSED || screen == Screen.REST || screen == Screen.LOG) tick();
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
                screen == Screen.TIMER && PhoneTimer.live(TodayStore.readTimer(this)), WorkoutService.paused(), inAmbient,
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

    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        if (ev.getActionMasked() == MotionEvent.ACTION_DOWN) used();
        return super.dispatchTouchEvent(ev);
    }

    private void drawAmbient() {
        SimpleDateFormat hm = new SimpleDateFormat("HH:mm", Locale.UK);
        ambientClock.text(hm.format(new Date()));
        long left = WorkoutService.LIVE.restEndsAt - SystemClock.elapsedRealtime();
        String top = "", bottom = "";
        // Ambient redraws about once a minute: when something ends on the clock, never a count that would stand still.
        if (screen == Screen.TIMER) {
            String[] a = PhoneTimer.ambient(TodayStore.readTimer(this), System.currentTimeMillis(), java.util.TimeZone.getDefault());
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

    private void showHome() {
        TodayStore.Session s = TodayStore.read(this);
        // NOTHING TO LIFT (a cardio day, or nothing from the phone yet): straight to cardio, with no words about the
        // phone (his "we dont need it. Clean it up", 28 Nov 2026).
        if ((s == null || s.exercises.isEmpty()) && !WorkoutService.LIVE.running) { cardioIndex = 0; showCardioStart(); return; }
        begin(Screen.HOME);
        if (s == null || s.exercises.isEmpty()) { showCardioStart(); return; }
        int done = 0, total = 0;
        for (TodayStore.Exercise x : s.exercises) { done += TodayStore.done(this, x); total += x.sets; }
        face.segments(exerciseStates(s), 226);
        space(56);
        line(28).add(done >= total ? "TODAY" : LiftFlow.todayKicker(java.util.Calendar.getInstance()), LABEL, 22, semibold()).spacing(0.18f);
        space(14);
        String[] name = LiftFlow.titleLines(s.title);
        if (!name[0].isEmpty()) line(54).add(name[0], FG, 50, bold()).max(380);
        line(54).add(name[1], MINT, 50, bold()).max(400);
        space(10);
        line(36).add(done >= total ? "Session done" : LiftFlow.sessionLine(s.exercises), TERTIARY, 30, semibold()).max(400);
        // Cardio, which the design's Start screen has no button for: the bezel, or this word (64 units tall).
        Line cardio = new Line(this, unit, 64).add("Cardio ›", LABEL, 26, semibold());
        cardio.setOnClickListener(v -> showCardioStart());
        stage.addView(cardio, wide());
        // TIMERS FROM THE WATCH (his words, 3 Dec 2026): the phone's own presets, started on the phone's own clock.
        Line timers = new Line(this, unit, 56).add("Timers ›", LABEL, 26, semibold());
        timers.setOnClickListener(v -> { timersFrom = Screen.HOME; showTimers(); });
        stage.addView(timers, wide());
        grow();
        if (done < total) mint(done > 0 ? "Continue" : "Start workout", 300, 92, 38, false, 0, v -> startLift());
        else outline("Summary", 300, 92, 34, v -> showSummary());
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
        if (!WorkoutService.LIVE.running && nextExercise(s) != null) {
            if (!hasHeartPermission()) { askForHeart(); return; }
            WorkoutService.start(this, "lift", s.title);
            WorkoutService.LIVE.startedAt = System.currentTimeMillis();
            WorkoutService.LIVE.endedAt = 0;
            // NEVER mark it running here: the service's one-at-a-time guard would then refuse to start (and Android
            // kills an app whose foreground service never starts). The service marks it.
        }
        showLift();
    }

    /** The next thing to do: an exercise's announcement before its first set, else its set. */
    private void showLift() {
        TodayStore.Session s = TodayStore.read(this);
        TodayStore.Exercise x = s == null ? null : nextExercise(s);
        if (s == null) { showHome(); return; }
        if (x == null) { showSummary(); return; }
        if (TodayStore.done(this, x) == 0 && !x.id.equals(startedId)) showNext(s, x); else showLog();
    }

    private void showNext(TodayStore.Session s, TodayStore.Exercise x) {
        begin(Screen.NEXT);
        face.segments(exerciseStates(s), 226);
        space(56);
        line(28).add(LiftFlow.exerciseOf(s.exercises, x), LABEL, 22, semibold()).spacing(0.18f);
        space(14);
        String[] name = LiftFlow.titleLines(x.name);
        View top = null;
        if (!name[0].isEmpty()) top = line(54).add(name[0], FG, 50, bold()).max(380);
        Line last = line(54).add(name[1], MINT, 50, bold()).max(400);
        if (top != null) top.setOnClickListener(v -> showList());
        last.setOnClickListener(v -> showList());
        space(6);
        line(36).add(LiftFlow.setsLine(x), TERTIARY, 30, semibold()).max(400);
        space(6);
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

    private void showLog() {
        TodayStore.Session s = TodayStore.read(this);
        TodayStore.Exercise x = s == null ? null : nextExercise(s);
        if (x == null) { showLift(); return; }
        startedId = x.id;
        // THE BUILD-UP COMES FIRST (his gym report, 1 Dec 2026): its own screen, never counted as a set.
        if (LiftFlow.onWarmup(x, state)) { showWarmup(s, x); return; }
        begin(Screen.LOG);
        int setNumber = TodayStore.done(this, x) + 1;
        int reps = TodayStore.reps(this, x);
        double kg = x.kg >= 0 ? TodayStore.kg(this, x) : 0;
        String[] load = x.kg >= 0 ? LiftFlow.loadParts(x.load, kg) : null;
        if (load != null) load[0] = LiftFlow.kgShown(kg, x.byFeel);
        face.segments(setStates(x), 222);
        space(96);
        line(28).add(LiftFlow.setOf(setNumber, x.sets) + (load != null && !load[2].isEmpty() ? " · " + load[2].toUpperCase(Locale.UK) : ""), LABEL, 22, semibold()).spacing(0.18f).max(360);
        space(2);
        Line name = line(40).add(x.name, FG, 34, bold()).max(390);
        name.setOnClickListener(v -> showList());
        if (load != null) {
            // THE PRESCRIBED WEIGHT, huge; a tap changes it.
            Line weight = line(94).add(load[0], FG, 94, bold()).add(load[1], WatchStyle.KG, 38, bold(), 6)
                    .glow(14, WatchStyle.alpha(NUM, 0.35f)).max(390);
            weight.setOnClickListener(v -> showEdit(x, true));
            weight.setContentDescription(x.byFeel && kg <= 0 ? "No weight set. Tap to set one" : "Weight " + load[0] + " kilograms. Tap to change");
            stage.addView(repsTap(x, reps, 40), tapMargins(2));
        } else {
            // Bodyweight or a hold: the reps are the number that matters.
            Line big = line(94).add(LiftFlow.countText(reps, x.reps), FG, 94, bold())
                    .add(LiftFlow.timed(x.reps) ? "hold" : reps == 1 ? "rep" : "reps", WatchStyle.KG, 38, bold(), 8).glow(14, WatchStyle.alpha(NUM, 0.35f));
            big.setOnClickListener(v -> showEdit(x, false));
            line(46).add(bodyLoad(x), MINT, 34, bold()).max(380);
        }
        double[] before = TodayStore.watchDone(this, x) == setNumber - 1 ? TodayStore.lastSet(this, x) : null;
        String previous = before == null ? "" : LiftFlow.previousLine(setNumber, before[0], (int) before[1], x.kg >= 0 && !(x.byFeel && before[0] <= 0), x.reps);
        space(load != null ? 0 : 2);
        line(26).add(previous, MUTED, 22, medium()).max(340);
        grow();
        // A HOLD IS RUN, NOT TYPED (his live session 4 Dec 2026): "Start 40s", the countdown on the wrist, then logged.
        boolean hold = LiftFlow.timed(x.reps);
        mint(hold ? LiftFlow.holdStart(reps, x.perSide) : "Log set", 290, 88, hold ? 32 : 36, true, 0, v -> { if (hold) showHold(x, reps); else setDone(s, x); });
        space(40);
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
        line(34).add(x.name, FG, 26, semibold()).max(360);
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
        line(34).add(x.name, FG, 26, semibold()).max(360);
        grow();
        mint(LiftFlow.oneSideLabel(seconds), 300, 84, 28, false, 0, v -> logHold(x, seconds));
        LinearLayout more = row();
        small(more, "Discard", v -> { holdOneSide = 0; showLog(); });
        space(30);
    }

    private void logHold(TodayStore.Exercise x, int seconds) {
        WorkoutService.hold(this, 0, 0, false);
        holdOneSide = 0;
        if (x == null || seconds <= 0) { showLift(); return; }
        TodayStore.setReps(this, x, seconds);
        setDone(TodayStore.read(this), x);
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
        space(80);
        line(28).add(LiftFlow.warmupOf(LiftFlow.warmupPlace(x, n), total), WatchStyle.VIOLET, 22, semibold()).spacing(0.18f).max(360);
        space(2);
        Line name = line(40).add(x.name, FG, 34, bold()).max(390);
        name.setOnClickListener(v -> showList());
        double kg = LiftFlow.warmupKg(x, n);
        int reps = LiftFlow.warmupReps(x, n);
        if (kg >= 0) {
            String[] load = LiftFlow.loadParts(x.load, kg);
            line(86).add(load[0], FG, 86, bold()).add(load[1], WatchStyle.KG, 34, bold(), 6).max(390);
            line(44).add(LiftFlow.repsLine(reps, x.reps), WatchStyle.VIOLET, 36, bold()).max(380);
        } else {
            line(86).add(reps > 0 ? String.valueOf(reps) : "—", FG, 86, bold()).add(reps == 1 ? "rep" : "reps", WatchStyle.KG, 34, bold(), 8);
            // A row with no weight on a lift that takes one is "Weight by feel", as the rest screen says (review S3).
            line(44).add(LiftFlow.warmupByFeel(x, n) ? "Weight by feel" : bodyLoad(x), WatchStyle.VIOLET, 32, bold()).max(380);
        }
        line(26).add(LiftFlow.warmupThen(x, x.kg >= 0 ? TodayStore.kg(this, x) : -1), MUTED, 22, medium()).max(340);
        grow();
        mint(LiftFlow.warmupLogLabel(x, state), 290, 80, 32, true, 0, v -> warmupDone(s, x, 1));
        space(8);
        LinearLayout more = row();
        if (!LiftFlow.logAllLabel(left).isEmpty()) {
            small(more, "Log all " + left, v -> warmupDone(s, x, left));
            more.getChildAt(more.getChildCount() - 1).setContentDescription(LiftFlow.logAllLabel(left));
        }
        small(more, "Skip", v -> { TodayStore.skipWarm(this, x); showLog(); });
        more.getChildAt(more.getChildCount() - 1).setContentDescription(LiftFlow.SKIP_WARMUPS);
        space(30);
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
        int[] open = LiftFlow.openWarmupNumbers(x, state);
        if (open.length == 0) {
            // Nothing left to log: the phone saved them meanwhile. Said, never a silent tap.
            Toast.makeText(this, "Already logged on your phone", Toast.LENGTH_SHORT).show();
            showLog();
            return;
        }
        boolean restAfter = false;
        for (int i = 0; i < Math.min(count, open.length); i++) {
            int n = open[i];
            restAfter = LiftFlow.restAfterWarmupMs(x, state) > 0;
            // A row with no weight waits for one on the phone (the lead's review N3): sent, said, moved past, and never
            // counted done here; the phone's save makes it done.
            if (LiftFlow.warmupByFeel(x, n)) { TodayStore.waitWarm(this, x, n); toast(LiftFlow.TYPE_WEIGHT_ON_PHONE); }
            else TodayStore.tickWarm(this, x, n);
            try {
                JSONObject e = new JSONObject();
                e.put("type", "set");
                e.put("warmup", true);
                e.put("date", s.date);
                e.put("exerciseId", x.id);
                e.put("name", x.name);
                e.put("setNumber", n);
                e.put("at", System.currentTimeMillis());
                PhoneLink.send(this, e);
            } catch (Exception ignored) { /* our own object */ }
        }
        long rest = restAfter && !LiftFlow.onWarmup(x, state) ? Math.max(0, x.warmRest) * 1000L : 0;
        if (rest <= 0) { showLog(); return; }
        WorkoutService.LIVE.restAfterId = x.id;
        WorkoutService.LIVE.endedAt = 0;
        startRest(rest, rest, TodayStore.read(this));
        showRest();
    }

    private Line repsTap(TodayStore.Exercise x, int reps, int size) {
        Line r = new Line(this, unit, 46).pad(9).add(LiftFlow.repsLine(reps, x.reps), MINT, size, bold()).glow(9, WatchStyle.alpha(MINT, 0.35f));
        r.setOnClickListener(v -> showEdit(x, false));
        r.setContentDescription(reps + " reps. Tap to change");
        return r;
    }

    private void setDone(TodayStore.Session s, TodayStore.Exercise x) {
        int setNumber = TodayStore.done(this, x) + 1;
        int reps = TodayStore.reps(this, x);
        double kg = TodayStore.kg(this, x);
        // Read before recordSet, which moves what "the plan" means for the next set.
        boolean sendReps = x.planOnly || reps != TodayStore.plannedReps(x);
        boolean sendKg = LiftFlow.sendsKg(x.kg >= 0, x.byFeel, x.planOnly, kg, TodayStore.plannedKg(x));
        boolean changed = reps != TodayStore.plannedReps(x) || (x.kg >= 0 && kg != TodayStore.plannedKg(x));
        TodayStore.tick(this, x);
        try {
            JSONObject e = new JSONObject();
            e.put("type", "set");
            e.put("date", s.date);
            e.put("exerciseId", x.id);
            e.put("name", x.name);
            e.put("setNumber", setNumber);
            // What he did, where he changed it (his "Adjust reps and weight"): unchanged, the phone saves its own number
            // for the set. EXCEPT when this set went back to the plan after a changed one (the carry setting off): the
            // phone's own number would be the changed set copied, so the watch's figures go with it.
            if (sendReps) e.put("reps", reps);
            if (sendKg) e.put("kg", kg);
            e.put("at", System.currentTimeMillis());
            PhoneLink.send(this, e);
        } catch (Exception ignored) { /* our own object */ }
        TodayStore.recordSet(this, x, x.kg >= 0 ? kg : 0, reps, changed);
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
        space(70);
        Line kicker = line(28).add("REST", LABEL, 22, semibold()).spacing(0.18f);
        kicker.setOnClickListener(v -> showList());
        restClock = line(102).add("", NUM, 102, bold()).glow(14, WatchStyle.alpha(NUM, 0.35f));
        restRecovery = line(30).add("", LABEL, 22, semibold()).max(340);
        space(2);
        // WHAT COMES NEXT, ENOUGH TO SET UP WITHOUT THE PHONE (his watch report, 1 Dec 2026): the lift, then which set,
        // its weight and reps, the numbers the next set's screen opens on.
        Line next = line(36).add(x == null ? LiftFlow.LAST_REST_LINE : x.name, MINT, 30, bold()).max(380);
        next.setOnClickListener(v -> showList());
        if (x != null) {
            line(40).add(LiftFlow.upNextSet(x, state) + " · ", LABEL, 26, semibold())
                    .add(LiftFlow.upNextLoad(x, state, workKg(x), TodayStore.reps(this, x)), FG, 32, bold()).max(390);
        }
        // HOW DID THAT FEEL (W-C 6): after the last working set of a lift the phone would ask about, its three answers.
        TodayStore.Exercise was = s == null ? null : exerciseById(s, WorkoutService.LIVE.restAfterId);
        if (was != null && LiftFlow.asksEffort(was.askEffort, TodayStore.done(this, was), was.sets)) {
            String said = TodayStore.effort(this, s.date, was.id);
            line(28).add(LiftFlow.EFFORT_ASK, LABEL, 22, semibold()).max(360);
            LinearLayout feel = row();
            for (String e : LiftFlow.EFFORTS) effortChip(feel, LiftFlow.effortLabel(e), e.equals(said), v -> sendEffort(s, was, e));
            String status = LiftFlow.effortStatus(said, was.felt);
            if (!status.isEmpty()) line(26).add(status, MUTED, 20, semibold()).max(340);
        }
        space(8);
        LinearLayout nudge = row();
        small(nudge, "−15s", v -> nudgeRest(-1));
        small(nudge, "+15s", v -> nudgeRest(1));
        grow();
        if (x == null) mint("Finish workout", 290, 84, 34, true, 0, v -> endRest());
        else outline("Skip rest", 250, 80, 34, v -> endRest());
        space(36);
        redrawLive();
        tick();
    }

    private TodayStore.Exercise exerciseById(TodayStore.Session s, String id) {
        if (id == null) return null;
        for (TodayStore.Exercise e : s.exercises) if (id.equals(e.id)) return e;
        return null;
    }

    /** One of the three answers, smaller than a control so three fit across the face; the chosen one lit. */
    private void effortChip(LinearLayout parent, String words, boolean lit, View.OnClickListener onClick) {
        TextView t = pill(words, 20, lit ? WatchStyle.ON_MINT : WatchStyle.ON_OUTLINE,
                lit ? WatchStyle.outlinePill(u(28), 1.5f * unit, WatchStyle.MINT) : WatchStyle.outlinePill(u(28), 1.5f * unit, WatchStyle.CARD_2));
        t.setOnClickListener(onClick);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(u(122), u(56));
        lp.leftMargin = u(4); lp.rightMargin = u(4);
        parent.addView(t, lp);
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
        if (!sent) { toast("Not sent: sign in on your phone"); return; }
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
        redrawLive();
    }

    /**
     * Undo the last set: one fewer on the watch, and a "set-undo" to the phone, which takes the set off its list (or
     * out of the queue if it never got there). Back to that set, rest cancelled.
     */
    private void undoLast(TodayStore.Session s, TodayStore.Exercise x) {
        int setNumber = TodayStore.done(this, x);
        TodayStore.untick(this, x);
        TodayStore.unrecordSet(this, x);
        TodayStore.choose(this, x);
        try {
            JSONObject e = new JSONObject();
            e.put("type", "set-undo");
            e.put("date", s.date);
            e.put("exerciseId", x.id);
            e.put("name", x.name);
            e.put("setNumber", setNumber);
            e.put("at", System.currentTimeMillis());
            PhoneLink.send(this, e);
        } catch (Exception ignored) { /* our own object */ }
        startedId = x.id;
        WorkoutService.LIVE.endedAt = 0;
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
        Line n = line(36).max(360);
        if (!name[0].isEmpty()) n.add(name[0] + " ", FG, 32, bold());
        n.add(name[1], MINT, 32, bold());
        space(4);
        editValue = line(112).glow(14, WatchStyle.alpha(NUM, 0.35f)).max(390);
        space(10);
        LinearLayout r = row();
        stepButton(r, R.drawable.ic_minus, "Decrease", -1);
        stepButton(r, R.drawable.ic_plus, "Increase", 1);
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
    private void stepButton(LinearLayout parent, int icon, String words, int dir) {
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
            // C1b: the bezel walks the targets (a planned session has its own, so there it switches the activity).
            if (screen == Screen.CARDIO_START) { if (plannedShown()) switchCardio(dir); else stepGoal(dir); content.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK); return true; }
            // T1: the bezel moves the selection between the four tiles, a tick each step.
            if (screen == Screen.TIMERS && timersMenu != null) { timersMenu.turn(dir); timersView.invalidate(); content.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK); return true; }
            if (screen == Screen.HOME) { if (dir > 0) showCardioStart(); return true; }
            if ((screen == Screen.LIST || screen == Screen.COUNTDOWNS) && scroll != null) { scroll.smoothScrollBy(0, dir * u(90)); return true; }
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
        PhoneTimer.View v = PhoneTimer.at(t, System.currentTimeMillis());
        String cmd = button ? PhoneTimer.buttonCommand(t, v) : PhoneTimer.bezelCommand(t, v);
        if (cmd == null) return;
        if (!button) {
            long now = SystemClock.elapsedRealtime();
            if (now - lastBezelLap < PhoneTimer.BEZEL_LAP_GAP_MS) return;
            lastBezelLap = now;
        }
        content.performHapticFeedback(HapticFeedbackConstants.CONFIRM);
        timerControl(cmd, PhoneTimer.target(t));
    }

    /**
     * A timer control: on the watch's own timer it acts here (WatchClock.apply; Log session asks the effort and logs
     * the round from the watch), on the phone's it is the phone's command, aimed at that timer, as before.
     */
    private void timerControl(String cmd, String aim) {
        PhoneTimer.State t = TodayStore.readTimer(this);
        if (t.local && PhoneTimer.live(t)) {
            if ("log".equals(cmd)) { showRoundLog(); return; }
            PhoneTimer.State next = WatchClock.apply(t, cmd, System.currentTimeMillis());
            TodayStore.saveLocalTimer(this, next);
            TimerService.sync(this);
            TimerService.resync();
            PtTile.refresh(this);
            if (next == null) { leaveTimer(); return; }
            showTimer();
            return;
        }
        sendTimer(cmd, null, null, 0, aim);
        if ("log".equals(cmd)) toast("Finish logging it on your phone");
    }

    /** A round finished on the watch's own timer, logged from the watch: how it felt, then sent as a cardio log. */
    private void showRoundLog() {
        begin(Screen.ROUND_LOG);
        face.progress(1f, MINT, WatchStyle.BORDER, 226, false);
        space(64);
        line(30).add("HOW DID IT FEEL?", LABEL, 22, semibold()).spacing(0.14f);
        space(20);
        for (String e : new String[] { "Easy", "Steady", "Hard" }) {
            outline(e, 280, 80, 34, v -> logRound(e.toLowerCase(Locale.UK)));
            space(14);
        }
    }

    /** The round's work and rest, from the end of its get-ready to its end, logged as Intervals (the phone's cardio log). */
    private void logRound(String effort) {
        PhoneTimer.State t = TodayStore.readTimer(this);
        boolean sent = false;
        if (t.local && "round".equals(t.kind)) {
            try {
                long from = (t.running ? t.startedAt : System.currentTimeMillis() - t.elapsedMs) + t.leadIn * 1000L;
                long to = from + PhoneTimer.planMs(t) - t.leadIn * 1000L;
                JSONObject e = new JSONObject();
                e.put("type", "cardio-end");
                e.put("activity", "Intervals");
                e.put("startedAt", from);
                e.put("endedAt", to);
                e.put("movingMs", Math.max(0, to - from));
                e.put("effort", effort);
                sent = PhoneLink.send(this, e);
            } catch (Exception ignored) { /* our own object */ }
            TodayStore.saveLocalTimer(this, null);
            TimerService.sync(this);
            PtTile.refresh(this);
        }
        String[] words = LiftFlow.savedWords(sent, "It's logged on your phone.");
        showSent(words[0], words[1]);
    }

    // ---------------------------------------------------------------- LIST: any order, move on, Undo, end

    private void showList() {
        screen = Screen.LIST;
        stopTimers();
        applyKeepOn();
        content.removeAllViews();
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
        TodayStore.skip(this, x);
        TodayStore.chooseNone(this);
        startedId = null;
        WorkoutService.rest(this, 0, 0, null, null);
        showLift();
    }

    // ---------------------------------------------------------------- SUMMARY

    private void showSummary() {
        TodayStore.Session s = TodayStore.read(this);
        WorkoutService.Live l = WorkoutService.LIVE;
        // THE WORKOUT ENDS WHERE THE SUMMARY STARTS: its time stops here; Save sends it.
        if (l.running && l.endedAt == 0) l.endedAt = System.currentTimeMillis();
        if (resting()) WorkoutService.rest(this, 0, 0, null, null);
        begin(Screen.SUMMARY);
        int sets = 0, exercises = 0;
        if (s != null) for (TodayStore.Exercise x : s.exercises) { int d = TodayStore.done(this, x); sets += d; if (d > 0) exercises++; }
        face.progress(1f, MINT, WatchStyle.BORDER, 226, false);
        space(56);
        Line kicker = line(28).add("WORKOUT DONE", LABEL, 22, semibold()).spacing(0.18f);
        kicker.setOnClickListener(v -> showList());
        space(14);
        boolean timed = l.startedAt > 0 && l.endedAt > l.startedAt;
        line(96).add(timed ? LiftFlow.duration(l.endedAt - l.startedAt) : "–", NUM, 96, bold())
                .add(timed ? "min" : "", LABEL, 34, semibold(), 8).glow(14, WatchStyle.alpha(NUM, 0.35f)).max(400);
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
        if (l.running) {
            try {
                JSONObject e = new JSONObject();
                e.put("type", "lift-end");
                // THE DAY IT STARTED (the lead's review S3): an End after midnight finishes that day's session.
                e.put("date", l.startedAt > 0 ? LiftFlow.workoutDate(l.startedAt, java.util.TimeZone.getDefault()) : TodayStore.today());
                if (l.kcal > 0) e.put("kcal", Math.round(l.kcal));
                e.put("startedAt", l.startedAt);
                e.put("endedAt", l.endedAt > 0 ? l.endedAt : System.currentTimeMillis());
                PhoneLink.send(this, e);
            } catch (Exception ignored) { /* our own object */ }
        }
        if (l.running) WorkoutService.end(this);
        startedId = null;
        String[] words = LiftFlow.savedWords(PhoneLink.signedIn(this), "Your sets are on your phone.");
        showSent(words[0], words[1]);
    }

    private void showSent(String head, String detail) {
        begin(Screen.SENT);
        face.progress(1f, MINT, WatchStyle.BORDER, 226, false);
        space(110);
        ImageView ic = new ImageView(this);
        ic.setImageResource(R.drawable.ic_check);
        ic.setImageTintList(ColorStateList.valueOf(MINT));
        stage.addView(ic, centred(80, 80));
        space(16);
        line(48).add(head, FG, 40, bold()).max(380);
        line(34).add(detail, TERTIARY, 24, medium()).max(400);
        grow();
        outline("Done", 260, 80, 34, v -> showHome());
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
        goalIndex = 0;
        showCardioStart();
    }

    private int goalIndex;
    private CardioStart cardioStart;
    private DrawnView cardioView;

    /** Whether the cardio start shows today's planned session (index 0 when there is one). */
    private boolean plannedShown() { return plannedCardio() != null && cardioIndex == 0; }

    /** The free activity shown, {activity, top line, bottom line, verb}; null on the planned session. */
    private String[] freeShown() {
        int offset = plannedCardio() != null ? 1 : 0;
        if (cardioIndex >= FREE.length + offset) cardioIndex = 0;
        return plannedShown() ? null : FREE[cardioIndex - offset];
    }

    private static boolean freeOnFoot(String[] free) { return free != null && ("Run".equals(free[0]) || "Walk".equals(free[0])); }

    private List<CardioGoal> goalOptions() { return CardioGoal.options(freeOnFoot(freeShown())); }

    private CardioGoal goalShown() {
        List<CardioGoal> o = goalOptions();
        if (goalIndex >= o.size()) goalIndex = 0;
        return o.get(goalIndex);
    }

    /** The bezel or a tap on the pill: the next target (CardioGoal's one list). */
    private void stepGoal(int dir) {
        goalIndex = CardioGoal.step(goalIndex, dir, goalOptions().size());
        drawCardioStart();
    }

    /**
     * C1b · CARDIO START (his approved design, 6 Dec 2026): CardioStart lays it out and paints it; the bezel or the pill
     * walks the targets, the title switches the activity, Timers opens T1, Start starts it with the target. While it is
     * open on a walk or run the watch looks for a GPS lock, so the pill can say "GPS ready" (he can start without one).
     */
    private void showCardioStart() {
        begin(Screen.CARDIO_START);
        face.none();
        face.pill(false, 0, 0);
        content.removeAllViews();
        cardioStart = new CardioStart(cardioColors());
        cardioStart.actions = new CardioStart.Actions() {
            @Override public void title() { switchCardio(1); }
            @Override public void pill() { if (plannedShown()) switchCardio(1); else stepGoal(1); }
            @Override public void timers() { timersFrom = Screen.CARDIO_START; showTimers(); }
            @Override public void start() { startShown(); }
            @Override public void prev() { switchCardio(-1); }
        };
        cardioView = new DrawnView(this, cardioStart, "Cardio start");
        content.addView(cardioView, match());
        TodayStore.Cardio k = plannedCardio();
        boolean onFoot = plannedShown() ? (k.onFoot || WorkoutService.isOnFoot(k.activity, false)) : freeOnFoot(freeShown());
        if (onFoot) startGpsWatch(); else stopGpsWatch();
        drawCardioStart();
    }

    private void drawCardioStart() {
        if (cardioStart == null || screen != Screen.CARDIO_START) return;
        TodayStore.Cardio k = plannedCardio();
        CardioStart v = cardioStart;
        if (plannedShown()) {
            String[] name = LiftFlow.titleLines(k.name);
            v.kicker = "TODAY \u00b7 CARDIO"; v.top = name[0]; v.bottom = name[1];
            v.line1 = k.line; v.line2 = "Today's plan";
            v.button = "Start " + (k.rounds > 0 ? "intervals" : "session");
            v.gps = (k.onFoot || WorkoutService.isOnFoot(k.activity, false)) ? gpsState() : CardioStart.GPS_NONE;
        } else {
            String[] free = freeShown();
            CardioGoal g = goalShown();
            v.kicker = "CARDIO"; v.top = free[1]; v.bottom = free[2];
            v.line1 = g.label(free[3]); v.line2 = g.hint();
            v.button = "Start " + free[3];
            v.gps = freeOnFoot(free) ? gpsState() : CardioStart.GPS_NONE;
        }
        cardioView.invalidate();
    }

    private void startShown() {
        TodayStore.Cardio k = plannedCardio();
        if (plannedShown()) startPlannedCardio(k);
        else startCardio(freeShown()[0], goalShown());
    }

    private CardioStart.Colors cardioColors() {
        CardioStart.Colors c = new CardioStart.Colors();
        c.bg = WatchStyle.BG; c.ring = WatchStyle.BORDER; c.mint = MINT; c.ringDot = MINT; c.mintGlow = WatchStyle.alpha(MINT, 0.35f);
        c.label = LABEL; c.fg = FG; c.pill = Color.parseColor("#2E2766"); c.pillBorder = Color.parseColor("#4A4090");
        c.violet = WatchStyle.VIOLET; c.chip = Color.parseColor("#3B3387"); c.onChip = WatchStyle.ON_OUTLINE;
        c.onMint = WatchStyle.ON_MINT; c.grey = MUTED;
        return c;
    }

    // ---------------------------------------------------------------- GPS before the start (C1b)

    private android.location.LocationManager gpsManager;
    private android.location.LocationListener gpsListener;
    private long gpsFixAt;

    /** GPS ready: a fix no older than this, and no less accurate than GPS_ACCURACY_M. */
    private static final long GPS_FRESH_MS = 15_000;
    private static final float GPS_ACCURACY_M = 30f;

    private int gpsState() {
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) return CardioStart.GPS_OFF;
        android.location.LocationManager m = getSystemService(android.location.LocationManager.class);
        if (m == null || !m.isProviderEnabled(android.location.LocationManager.GPS_PROVIDER)) return CardioStart.GPS_OFF;
        return gpsFixAt > 0 && SystemClock.elapsedRealtime() - gpsFixAt <= GPS_FRESH_MS ? CardioStart.GPS_READY : CardioStart.GPS_FINDING;
    }

    /** Looks for a lock while the cardio start is open (the run's own GPS then starts warm); stopped when it closes. */
    @SuppressWarnings("MissingPermission")
    private void startGpsWatch() {
        if (gpsListener != null) return;
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) return;
        gpsManager = getSystemService(android.location.LocationManager.class);
        if (gpsManager == null || !gpsManager.isProviderEnabled(android.location.LocationManager.GPS_PROVIDER)) return;
        gpsListener = loc -> {
            if (loc != null && loc.hasAccuracy() && loc.getAccuracy() <= GPS_ACCURACY_M) gpsFixAt = SystemClock.elapsedRealtime();
            drawCardioStart();
        };
        try {
            gpsManager.requestLocationUpdates(android.location.LocationManager.GPS_PROVIDER, 1000L, 0f, gpsListener, Looper.getMainLooper());
        } catch (Exception e) { gpsListener = null; }
        main.removeCallbacks(gpsTick);
        main.postDelayed(gpsTick, 2000);
    }

    /** A lock that goes stale turns the pill back to "Finding GPS…". */
    private final Runnable gpsTick = new Runnable() {
        @Override public void run() {
            if (gpsListener == null || screen != Screen.CARDIO_START) return;
            drawCardioStart();
            main.postDelayed(this, 2000);
        }
    };

    private void stopGpsWatch() {
        main.removeCallbacks(gpsTick);
        if (gpsManager != null && gpsListener != null) { try { gpsManager.removeUpdates(gpsListener); } catch (Exception ignored) { /* gone */ } }
        gpsListener = null;
    }

    /** The planned session: logged under the plan's own name; its rounds or minutes run and buzz in the service. */
    private void startPlannedCardio(TodayStore.Cardio k) {
        if (!hasHeartPermission()) { askForHeart(); return; }
        WorkoutService.startPlanned(this, k);
        running(k.activity);
        showCardio();
    }

    private void startCardio(String activity, CardioGoal goal) {
        if (!hasHeartPermission()) { askForHeart(); return; }
        stopGpsWatch();
        WorkoutService.start(this, "cardio", activity, goal);
        running(activity);
        showCardio();
    }

    /** The service sets itself up on its own (and marks itself running); draw the screen from these at once. */
    private void running(String activity) {
        WorkoutService.Live l = WorkoutService.LIVE;
        l.activity = activity; l.kind = "cardio"; l.startedAt = System.currentTimeMillis(); l.endedAt = 0;
        l.pausedAt = 0; l.pausedMs = 0;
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
        space(100);
        line(28).add("PAUSED", LABEL, 22, semibold()).spacing(0.18f);
        line(104).add(LiftFlow.duration(WorkoutService.activeMs()), TERTIARY, 104, bold()).max(390);
        line(32).add(LiftFlow.joined(distanceWords(), LiftFlow.stepsLine(WorkoutService.LIVE.steps)), MUTED, 30, semibold()).max(380);
        grow();
        mint("Resume", 290, 84, 36, true, 0, v -> { WorkoutService.resume(this); showCardio(); });
        space(12);
        holdToEnd();
        space(36);
        redrawLive();
        tick();
    }

    /** Ending takes a press and hold, with ticks as it goes, so a wet wrist cannot end a run. */
    private void holdToEnd() {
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
    }

    private void endCardio() {
        stopTimers();
        WorkoutService.end(this);
        if (WorkoutService.LIVE.endedAt == 0) WorkoutService.LIVE.endedAt = System.currentTimeMillis();
        showCardioDone();
    }

    private void showCardioDone() {
        begin(Screen.CARDIO_DONE);
        WorkoutService.Live l = WorkoutService.LIVE;
        face.progress(1f, MINT, WatchStyle.BORDER, 226, false);
        space(56);
        line(28).add(cardioWord() + " DONE", LABEL, 22, semibold()).spacing(0.18f).max(360);
        space(14);
        long ms = (l.endedAt > 0 ? l.endedAt : System.currentTimeMillis()) - l.startedAt;
        line(96).add(LiftFlow.duration(ms - l.pausedMs), NUM, 96, bold()).add("min", LABEL, 34, semibold(), 8).glow(14, WatchStyle.alpha(NUM, 0.35f)).max(400);
        space(6);
        line(36).add(LiftFlow.joined(distanceWords(), LiftFlow.stepsLine(l.steps)), MINT, 30, semibold()).max(400);
        int zone = WorkoutService.mostlyZone();
        int minutes = WorkoutService.zoneMinutes(zone);
        space(4);
        String heart = l.zones.readings() > 0 ? "avg " + l.zones.averageBpm() + " bpm" : "";
        line(36).add(LiftFlow.joined(heart, LiftFlow.zoneSummary(zone, minutes)), TERTIARY, 30, semibold()).max(400);
        // An accidental start must be droppable: quiet, above the one main button.
        Line discard = new Line(this, unit, 64).add("Discard", MUTED, 24, semibold());
        discard.setOnClickListener(v -> showHome());
        stage.addView(discard, wide());
        grow();
        mint("Save", 300, 92, 38, false, R.drawable.ic_check, v -> {
            if (zone > 0) logCardio(zone <= 2 ? "easy" : zone == 3 ? "steady" : "hard", zone);
            else showEffort();
        });
        space(52);
    }

    /** With no zone to read the effort from, the phone still needs one: Easy, Steady or Hard. */
    private void showEffort() {
        begin(Screen.EFFORT);
        face.progress(1f, MINT, WatchStyle.BORDER, 226, false);
        space(64);
        line(30).add("HOW DID IT FEEL?", LABEL, 22, semibold()).spacing(0.14f);
        space(20);
        for (String e : new String[] { "Easy", "Steady", "Hard" }) {
            outline(e, 280, 80, 34, v -> logCardio(e.toLowerCase(Locale.UK), 0));
            space(14);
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
        } catch (Exception ignored) { /* our own object */ }
        String[] words = LiftFlow.savedWords(sent, "It's logged on your phone.");
        showSent(words[0], words[1]);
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
        boolean busy = screen == Screen.EDIT || screen == Screen.CARDIO || screen == Screen.PAUSED || screen == Screen.CARDIO_DONE
                || screen == Screen.EFFORT || screen == Screen.SUMMARY || screen == Screen.SENT || screen == Screen.HOLD;
        if (!busy && PhoneTimer.autoShow(t, System.currentTimeMillis(), TodayStore.timerSeen(this))) showTimer();
    }

    private void leaveTimer() {
        WorkoutService.Live l = WorkoutService.LIVE;
        if (l.running && "lift".equals(l.kind)) { if (resting()) showRest(); else showLift(); } else showHome();
    }

    private TimersMenu timersMenu;
    private DrawnView timersView;
    /** Where T1 was opened from, for its back control and the swipe. */
    private Screen timersFrom = Screen.HOME;

    private void leaveTimers() { if (timersFrom == Screen.CARDIO_START) showCardioStart(); else showHome(); }

    /**
     * T1 · TIMERS (his approved design, 6 Dec 2026): TimersMenu lays it out and paints it. The bezel moves the
     * selection, a tap opens a tile (Round: the setup; Timer: the countdown lengths; Stopwatch and Lap start at once),
     * and START repeats the last round with the countdown, or opens the Round setup when there is none.
     */
    private void showTimers() {
        begin(Screen.TIMERS);
        face.none();
        face.pill(false, 0, 0);
        content.removeAllViews();
        timersMenu = new TimersMenu(timersColors());
        int[] last = TodayStore.lastRound(this);
        int[] phone = TodayStore.timerSetup(this);
        timersMenu.last = TimersMenu.lastLine(last[0], last[1], last[2]);
        timersMenu.countdown = TimersMenu.countdownOf(phone[3]);
        timersMenu.actions = new TimersMenu.Actions() {
            @Override public void open(int tile) {
                if (tile == TimersMenu.ROUND) showRoundSetup();
                else if (tile == TimersMenu.TIMER) showCountdowns();
                else startWatchTimer(WatchClock.clock(tile == TimersMenu.LAP ? "lap" : "stopwatch", System.currentTimeMillis()), tile == TimersMenu.LAP ? "lap" : "stopwatch", null, 0, null);
            }
            @Override public void back() { leaveTimers(); }
            @Override public void start() {
                if (!timersMenu.repeats()) { showRoundSetup(); return; }
                int[] r = TodayStore.lastRound(MainActivity.this);
                startRound(r[0], r[1], r[2]);
            }
        };
        timersView = new DrawnView(this, timersMenu, "Timers");
        content.addView(timersView, match());
    }

    private TimersMenu.Colors timersColors() {
        TimersMenu.Colors c = new TimersMenu.Colors();
        c.bg = WatchStyle.BG; c.back = Color.parseColor("#B8AEFF"); c.tile = Color.parseColor("#28225A");
        c.tileBorder = Color.parseColor("#4F44A8"); c.tileIcon = WatchStyle.TERTIARY; c.tileLine = LABEL; c.fg = FG;
        c.sel = Color.parseColor("#0C4440"); c.mint = MINT; c.mintGlow = WatchStyle.alpha(MINT, 0.30f); c.label = LABEL;
        c.lastText = WatchStyle.ON_OUTLINE; c.onMint = WatchStyle.ON_MINT;
        return c;
    }

    /** A round, started on the watch at once (WatchClock), the countdown the phone's own. Remembered for T1's Last. */
    private void startRound(int rounds, int work, int rest) {
        int lead = TimersMenu.countdownOf(TodayStore.timerSetup(this)[3]);
        TodayStore.watchRound(this, rounds, work, rest);
        startWatchTimer(WatchClock.round(rounds, work, rest, lead, TimersMenu.presetName(rounds, work, rest), System.currentTimeMillis()),
                "round", "setup", 0, new int[] { rounds, work, rest });
    }

    /** T1's Timer tile: the countdown lengths the phone offers. A list the bezel scrolls; Back to T1. */
    private void showCountdowns() {
        screen = Screen.COUNTDOWNS;
        stopTimers();
        refreshBack();
        applyKeepOn();
        content.removeAllViews();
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
        line(28).add("TIMER", LABEL, 22, semibold()).spacing(0.14f).max(320);
        space(10);
        int[] minutes = TodayStore.timerMinutes(this);
        if (minutes.length == 0) minutes = new int[] { 1, 2, 3, 5, 10, 15, 20, 30 };
        for (int m : minutes) tile(PhoneTimer.minutesLabel(m), "Counts down", false,
                v -> startWatchTimer(WatchClock.countdown(m * 60_000L, System.currentTimeMillis()), "countdown", null, m * 60, null));
        listButton("Back", v -> showTimers());
    }

    /**
     * A TIMER STARTED ON THE WATCH STARTS ON THE WATCH (his report, 6 Dec 2026; WatchClock): kept at once as the
     * watch's own note, its buzzes and face from TimerService, the timer screen opened; and the same command goes to
     * the phone, which joins it when its app is open (the phone's note then takes over).
     */
    private void startWatchTimer(PhoneTimer.State t, String kind, String key, int seconds, int[] round) {
        TodayStore.saveLocalTimer(this, t);
        TimerService.sync(this);
        sendTimer("start", kind, key, seconds, null, round);
        showTimer();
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
        content.removeAllViews();
        setupView = new RoundSetupView(this, RoundSetup.of(last[0], last[1], last[2]), last[3], last[4],
                s -> startRound(s.rounds, s.work, s.rest));
        content.addView(setupView, match());
    }

    private void sendTimer(String cmd, String kind, String key, int seconds, String target) { sendTimer(cmd, kind, key, seconds, target, null); }

    private void sendTimer(String cmd, String kind, String key, int seconds, String target, int[] round) {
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
        // A START RUNS ON THE WATCH ALREADY (WatchClock, his report 6 Dec 2026): the phone joins it when its app is
        // open, and nothing is waited for or said ("Sending to your phone", "Open the app" are gone with the wait).
    }

    private Line timerNext, timerUnlock;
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
        timerControls = row();
        timerUnlock = line(44).add("Hold to unlock", FG, 22, semibold()).max(300);
        timerUnlock.setOnLongClickListener(v -> { unlockedUntil = SystemClock.elapsedRealtime() + PhoneTimer.UNLOCK_MS; drawTimer(); return true; });
        // Each control aimed at THIS timer (the lead's review W1): the phone ignores it if the timer has changed since.
        String aim = PhoneTimer.target(t);
        for (String c : PhoneTimer.controls(t, PhoneTimer.at(t, System.currentTimeMillis()))) small(timerControls, c, v -> timerControl(PhoneTimer.commandOf(c), aim));
        space(30);
        unlockedUntil = 0;
        drawTimer();
        timerTicker.run();
    }

    private final Runnable timerTicker = new Runnable() {
        @Override public void run() {
            if (screen != Screen.TIMER || inAmbient) return;
            drawTimer();
            main.postDelayed(this, 250);
        }
    };

    private void drawTimer() {
        if (timerClock == null) return;
        PhoneTimer.State t = TodayStore.readTimer(this);
        if (!PhoneTimer.live(t)) return;
        PhoneTimer.View v = PhoneTimer.at(t, System.currentTimeMillis());
        boolean clockOnly = "clock".equals(v.phase);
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
            if (screen != Screen.CARDIO && screen != Screen.PAUSED && screen != Screen.REST && screen != Screen.LOG) return;
            if (inAmbient) return; // ambient redraws once a minute on its own; resumeTickers starts this again
            if (screen == Screen.REST && resting() && WorkoutService.LIVE.restEndsAt <= SystemClock.elapsedRealtime() && !inAmbient) {
                // 0:00: the service buzzes long; the screen goes straight on.
                endRest();
                return;
            }
            redrawLive();
            main.postDelayed(this, 500);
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
        face.pill(pillScreen() && fresh, l.bpm, fresh ? Zones.zoneOf(l.bpm, TodayStore.estimatedMax(this)) : 0);
        face.pillDim(screen == Screen.PAUSED);
        if (inAmbient) { drawAmbient(); return; }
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
                // A TARGET (C1b): the line under the distance says how it stands; the steps join the distance.
                if (!l.goal.open()) {
                    boolean freshHr = l.bpm > 0 && System.currentTimeMillis() - l.bpmAt <= WorkoutService.HR_HOLD_MS;
                    distance.text(LiftFlow.joined(distanceWords(), LiftFlow.stepsLine(l.steps)));
                    goal.text(l.goal.progress(WorkoutService.activeMs(), WorkoutService.goalMetres(), freshHr ? Zones.zoneOf(l.bpm, TodayStore.estimatedMax(this)) : 0));
                    if (CardioGoal.TIME.equals(l.goal.kind)) face.progress(Math.min(1f, WorkoutService.activeMs() / (l.goal.value * 1000f)), MINT, WatchStyle.SECONDARY, 222, true);
                    else if (CardioGoal.DISTANCE.equals(l.goal.kind) && WorkoutService.goalMetres() > 0) face.progress((float) Math.min(1.0, WorkoutService.goalMetres() / l.goal.value), MINT, WatchStyle.SECONDARY, 222, true);
                } else {
                    distance.text(distanceWords());
                    goal.text(LiftFlow.stepsLine(l.steps));
                }
            }
        }
        if (screen == Screen.PAUSED) {
            float f = planned() ? Math.min(1f, WorkoutService.activeMs() / (l.pMinutes * 60_000f)) : 0f;
            face.progress(f, WatchStyle.VIOLET, WatchStyle.SECONDARY, 222, true);
        }
    }

    // ---------------------------------------------------------------- permissions

    private boolean hasHeartPermission() {
        return checkSelfPermission(heartPermission()) == PackageManager.PERMISSION_GRANTED;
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
        want.add(Manifest.permission.ACCESS_FINE_LOCATION);
        if (Build.VERSION.SDK_INT >= 33) want.add(Manifest.permission.POST_NOTIFICATIONS);
        List<String> missing = new ArrayList<>();
        for (String p : want) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) missing.add(p);
        if (!missing.isEmpty()) requestPermissions(missing.toArray(new String[0]), 7);
    }

    // ---------------------------------------------------------------- drawing, in the design's units

    /** A fresh screen: the old one's timers stopped, the face cleared, a column the size of the round screen. */
    private void begin(Screen next) {
        if (screen != next) { restClock = null; clock = null; lastActivityAt = SystemClock.elapsedRealtime(); }
        if (next != Screen.CARDIO_START) stopGpsWatch();
        screen = next;
        refreshBack();
        stopTimers();
        content.removeAllViews();
        scroll = null;
        face.none();
        face.fill(0);
        if (!pillScreen()) face.pill(false, 0, 0);
        stage = new LinearLayout(this);
        stage.setOrientation(LinearLayout.VERTICAL);
        stage.setGravity(Gravity.CENTER_HORIZONTAL);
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

    private LinearLayout.LayoutParams tapMargins(int top) {
        LinearLayout.LayoutParams lp = wide();
        lp.topMargin = u(top - 9);
        lp.bottomMargin = -u(9);
        return lp;
    }

    private void space(int units) { stage.addView(new View(this), new LinearLayout.LayoutParams(1, u(units))); }

    /** The design's "margin-top: auto": what is below sits at the foot of the face. */
    private void grow() { stage.addView(new View(this), new LinearLayout.LayoutParams(1, 0, 1f)); }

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
                t.setPadding(u(80), 0, u(80), 0);
            }
        }
        t.setElevation(u(16));
        t.setOutlineSpotShadowColor(MINT);
        t.setOutlineAmbientShadowColor(MINT);
        stage.addView(t, centred(w, h));
        return t;
    }

    private TextView outline(String words, int w, int h, int size, View.OnClickListener onClick) {
        TextView t = pill(words, size, WatchStyle.ON_OUTLINE, WatchStyle.outlinePill(u(h / 2f), 1.5f * unit, WatchStyle.CARD_2));
        t.setOnClickListener(onClick);
        stage.addView(t, centred(w, h));
        return t;
    }

    private void small(LinearLayout parent, String words, View.OnClickListener onClick) {
        TextView t = pill(words, 28, WatchStyle.ON_OUTLINE, WatchStyle.outlinePill(u(32), 1.5f * unit, WatchStyle.CARD_2));
        t.setOnClickListener(onClick);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(u(150), u(64));
        lp.leftMargin = u(7); lp.rightMargin = u(7);
        parent.addView(t, lp);
    }

    private void listButton(String words, View.OnClickListener onClick) {
        TextView t = pill(words, 28, WatchStyle.ON_OUTLINE, WatchStyle.outlinePill(u(36), 1.5f * unit, WatchStyle.CARD_2));
        t.setOnClickListener(onClick);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, u(72));
        lp.topMargin = u(10);
        stage.addView(t, lp);
    }

    private void tile(String name, String sub, boolean finished, View.OnClickListener onClick) {
        LinearLayout t = new LinearLayout(this);
        t.setOrientation(LinearLayout.VERTICAL);
        t.setGravity(Gravity.CENTER);
        t.setBackground(WatchStyle.outlinePill(u(34), 1.5f * unit, WatchStyle.CARD));
        t.setPadding(u(18), u(10), u(18), u(12));
        TextView n = new TextView(this);
        n.setText(name);
        n.setTextSize(TypedValue.COMPLEX_UNIT_PX, 28 * unit);
        n.setTypeface(bold());
        n.setTextColor(finished ? MUTED : FG);
        n.setGravity(Gravity.CENTER);
        n.setMaxLines(2);
        TextView s = new TextView(this);
        s.setText(sub);
        s.setTextSize(TypedValue.COMPLEX_UNIT_PX, 22 * unit);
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
