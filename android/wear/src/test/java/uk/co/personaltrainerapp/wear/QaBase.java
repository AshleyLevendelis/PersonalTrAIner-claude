package uk.co.personaltrainerapp.wear;

import static org.robolectric.Shadows.shadowOf;

import android.app.Application;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.graphics.*;
import android.net.Uri;
import android.os.Looper;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;

import androidx.test.core.app.ApplicationProvider;

import com.google.android.gms.tasks.Tasks;
import com.google.android.gms.wearable.*;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.runner.RunWith;
import org.mockito.Mockito;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.android.controller.ServiceController;
import org.robolectric.annotation.*;
import org.robolectric.shadows.*;

import java.io.File;
import java.io.FileOutputStream;
import java.io.FileWriter;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;

/**
 * THE WATCH APP, RUN ON THE JVM: the real Activity, services, listener and tiles, with the screen drawn in real pixels.
 * What is a stand-in: Health Services (FakeHealth), the phone's Bluetooth link (Wearable's clients) and the ambient
 * library (WearableActivityController). Services are started by this class as Android would, one intent at a time.
 */
@RunWith(RobolectricTestRunner.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@LooperMode(LooperMode.Mode.PAUSED)
@Config(sdk = 36, shadows = { FakeHealth.ShadowHealthServices.class, QaBase.ShadowWearable.class },
        instrumentedPackages = { "androidx.health.services.client.HealthServices", "com.google.android.gms.wearable", "uk.co.personaltrainerapp.wear" })
public abstract class QaBase {
    static final String TAG = "abc123", OWNER = "0a1b2c";
    protected Application app;
    protected ActivityController<MainActivity> ac;
    protected MainActivity a;
    protected WorkoutService workout; protected ServiceController<WorkoutService> workoutC;
    protected TimerService timer; protected ServiceController<TimerService> timerC;
    protected final List<String> problems = new ArrayList<>();
    protected int workoutStarts;

    // ------------------------------------------------------------------ the phone's end of the link
    static boolean phoneInReach = true;
    /** Run once the watch has looked for its phone, before it hears the answer. */
    static volatile Runnable afterLook; static volatile int looked;
    static final List<String> received = Collections.synchronizedList(new ArrayList<>());

    @Implements(Wearable.class)
    public static class ShadowWearable {
        @Implementation public static NodeClient getNodeClient(Context c) {
            NodeClient n = Mockito.mock(NodeClient.class);
            Node phone = new Node() { public String getDisplayName() { return "Phone"; } public String getId() { return "p1"; } public boolean isNearby() { return true; } };
            List<Node> there = phoneInReach ? Collections.singletonList(phone) : Collections.<Node>emptyList();
            looked++; Runnable then = afterLook; afterLook = null; if (then != null) then.run();
            Mockito.when(n.getConnectedNodes()).thenReturn(Tasks.forResult(there));
            return n;
        }
        @Implementation public static MessageClient getMessageClient(Context c) {
            MessageClient m = Mockito.mock(MessageClient.class);
            Mockito.when(m.sendMessage(Mockito.anyString(), Mockito.anyString(), Mockito.any())).thenAnswer(i -> {
                String path = i.getArgument(1);
                if ("/pt/event".equals(path)) received.add(new String((byte[]) i.getArgument(2), StandardCharsets.UTF_8));
                return Tasks.forResult(1);
            });
            return m;
        }
    }

    @Before public void base() throws Exception {
        app = ApplicationProvider.getApplicationContext();
        SystemClock.setCurrentTimeMillis(System.currentTimeMillis());
        FakeHealth.reset(); received.clear(); phoneInReach = true; afterLook = null;
        com.google.android.wearable.compat.WearableActivityController.ALL.clear();
        freshProcess();
        size44(); size();
        grantAll();
        signIn();
    }
    /** Nothing cut, off the glass, overlapping, too small to read or too small to hit, on any screen this test drew. */
    @After public void nothingWrongOnScreen() { org.junit.Assert.assertTrue(String.join("\n", problems), problems.isEmpty()); }
    @After public void done() {
        if (ac != null) try { ac.pause().stop().destroy(); } catch (Throwable ignored) { }
        TimeZone.setDefault(ZONE);
    }
    private static final TimeZone ZONE = TimeZone.getDefault();

    /** What a killed and restarted process starts from: every static the app holds is new again; what is on disk stays. */
    static void freshProcess() throws Exception {
        java.lang.reflect.Constructor<?> k = WorkoutService.Live.class.getDeclaredConstructor(); k.setAccessible(true);
        Object fresh = k.newInstance();
        for (java.lang.reflect.Field f : WorkoutService.Live.class.getDeclaredFields()) {
            if (java.lang.reflect.Modifier.isStatic(f.getModifiers())) continue;
            f.setAccessible(true);
            if (f.getName().equals("zones")) { WorkoutService.LIVE.zones.reset(); continue; }
            f.set(WorkoutService.LIVE, f.get(fresh));
        }
        WorkoutService.setOnChange(null); WorkoutService.appVisible = false; TodayStore.sessionDay = null; TodayStore.sessionUntil = 0; PhoneLink.away = false;
        java.lang.reflect.Field kept = WorkoutService.class.getDeclaredField("keptAt"); kept.setAccessible(true); kept.setLong(null, 0);
        for (String s : new String[] { "cachedAt", "lastPingAt" }) { java.lang.reflect.Field f = PhoneLink.class.getDeclaredField(s); f.setAccessible(true); f.setLong(null, 0); }
        java.lang.reflect.Field up = WorkoutService.class.getDeclaredField("up"); up.setAccessible(true); up.set(null, null);
        java.lang.reflect.Field o = MainActivity.class.getDeclaredField("open"); o.setAccessible(true); o.set(null, new java.lang.ref.WeakReference<>(null));
    }

    // ------------------------------------------------------------------ the watch itself
    protected String sizeName = "44mm";
    protected void size44() { screen(480, 340, "44mm"); }
    protected void size40() { screen(432, 330, "40mm"); }
    private void screen(int px, int dpi, String name) {
        sizeName = name;
        int dp = Math.round(px * 160f / dpi);
        RuntimeEnvironment.setQualifiers("en-rGB-w" + dp + "dp-h" + dp + "dp-small-notlong-round-port-watch-notnight-" + dpi + "dpi-notouch".replace("-notouch", ""));
        ShadowDisplay d = shadowOf(ShadowDisplay.getDefaultDisplay());
        d.setWidth(px); d.setHeight(px); d.setRealWidth(px); d.setRealHeight(px);
        android.util.DisplayMetrics dm = app.getResources().getDisplayMetrics();
        dm.widthPixels = px; dm.heightPixels = px;
    }
    protected void size() { }
    protected void grantAll() {
        shadowOf(app).grantPermissions("android.permission.health.READ_HEART_RATE", "android.permission.BODY_SENSORS", "android.permission.ACTIVITY_RECOGNITION",
                "android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION", "android.permission.POST_NOTIFICATIONS", "android.permission.VIBRATE", "android.permission.WAKE_LOCK");
    }

    protected MainActivity launch() { return launch(null); }
    protected MainActivity launch(String openExtra) {
        Intent i = new Intent(app, MainActivity.class);
        if (openExtra != null) i.putExtra("open", openExtra);
        ac = Robolectric.buildActivity(MainActivity.class, i);
        a = ac.get();
        a.setTheme(android.R.style.Theme_DeviceDefault_NoActionBar); // a watch's own DeviceDefault has no title bar; the JVM's is a phone's
        ac.setup();
        a.getWindow().getDecorView().setPadding(0, 0, 0, 0);
        pump();
        return a;
    }

    /** Runs what is due, and starts, feeds and stops the services the app asked for, as Android does. */
    protected void pump() {
        for (int k = 0; k < 20; k++) {
            shadowOf(Looper.getMainLooper()).idle();
            Intent i = shadowOf(app).getNextStartedService();
            Intent stop = shadowOf(app).getNextStoppedService();
            if (stop != null && stop.getComponent() != null && stop.getComponent().getClassName().equals(TimerService.class.getName()) && timer != null) { timerC.destroy(); timer = null; }
            reap();
            if (i == null) { if (stop == null) break; else continue; }
            String cls = i.getComponent() == null ? "" : i.getComponent().getClassName();
            if (cls.equals(WorkoutService.class.getName())) {
                boolean fg = WorkoutService.ACTION_START.equals(i.getAction());
                if (workout == null) { workoutC = Robolectric.buildService(WorkoutService.class); workoutC.create(); workout = workoutC.get(); workoutStarts++; }
                workout.onStartCommand(i, 0, k + 1);
                if (fg && shadowOf(workout).getLastForegroundNotification() == null) problems.add("startForegroundService without startForeground (Android kills the app): " + i.getAction());
                if (fg && shadowOf(workout).isForegroundStopped()) problems.add("service started but not left in the foreground");
            } else if (cls.equals(TimerService.class.getName())) {
                if (timer == null) { timerC = Robolectric.buildService(TimerService.class); timerC.create(); timer = timerC.get(); }
                timer.onStartCommand(i, 0, k + 1);
            }
            reap();
        }
        shadowOf(Looper.getMainLooper()).idle();
        reap();
    }
    private void reap() {
        if (workout != null && shadowOf((Service) workout).isStoppedBySelf()) { workoutC.destroy(); workout = null; }
        if (timer != null && shadowOf((Service) timer).isStoppedBySelf()) { timerC.destroy(); timer = null; }
    }
    /** Time passes, a second at a time, so services and tickers run in order. */
    protected void pass(long ms) {
        long step = ms > 120_000 ? 5_000 : 1_000;
        while (ms > 0) { long d = Math.min(step, ms); shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(d)); pump(); ms -= d; }
    }
    /** The outbox is sent on its own thread: wait for it. */
    protected void settle() throws Exception {
        java.lang.reflect.Field f = PhoneLink.class.getDeclaredField("IO"); f.setAccessible(true);
        for (int i = 0; i < 4; i++) ((java.util.concurrent.ExecutorService) f.get(null)).submit(() -> { }).get();
        pump();
    }

    // ------------------------------------------------------------------ notes from the phone, through the real listener
    protected void note(String path, String json) throws Exception {
        TodayListenerService l = Robolectric.buildService(TodayListenerService.class).get();
        DataMap m = new DataMap(); m.putString("json", json);
        DataItem item = Mockito.mock(DataItem.class);
        Mockito.when(item.getUri()).thenReturn(Uri.parse("wear://p1" + path));
        Mockito.when(item.getData()).thenReturn(m.toByteArray());
        Mockito.when(item.getAssets()).thenReturn(new HashMap<>());
        Mockito.when(item.freeze()).thenReturn(item);
        DataEvent e = Mockito.mock(DataEvent.class);
        Mockito.when(e.getType()).thenReturn(DataEvent.TYPE_CHANGED);
        Mockito.when(e.getDataItem()).thenReturn(item);
        DataEventBuffer b = Mockito.mock(DataEventBuffer.class);
        Mockito.when(b.iterator()).thenAnswer(x -> Collections.singletonList(e).iterator());
        l.onDataChanged(b);
        pump();
    }
    protected void signIn() throws Exception { note("/pt/account", "{\"signedIn\":true,\"account\":\"" + TAG + "\",\"owner\":\"" + OWNER + "\",\"at\":" + (now() - 60_000) + "}"); }
    static long now() { return SystemClock.elapsedRealtime(); }
    static JSONObject o(Object... kv) { try { JSONObject o = new JSONObject(); for (int i = 0; i < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]); return o; } catch (Exception e) { throw new RuntimeException(e); } }
    static JSONArray arr(Object... v) { JSONArray a = new JSONArray(); for (Object x : v) a.put(x); return a; }
    static JSONObject ex(String id, String name, int sets, String reps, String load, Double kg, double step, int rest, int done) {
        JSONObject e = o("id", id, "name", name, "sets", sets, "reps", reps, "load", load, "restSeconds", rest, "done", done, "step", step);
        try { e.put("kg", kg == null ? JSONObject.NULL : kg); } catch (Exception ignored) { }
        return e;
    }
    static JSONObject with(JSONObject o, Object... kv) { try { for (int i = 0; i < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]); return o; } catch (Exception e) { throw new RuntimeException(e); } }
    static JSONObject today(String title, JSONArray exercises) { return o("v", 1, "account", TAG, "date", TodayStore.today(), "title", title, "estimatedMax", 186, "exercises", exercises); }
    static JSONArray legDay() {
        return arr(
            with(ex("sq", "Barbell Back Squat", 3, "6-8", "102.5 kg", 102.5, 2.5, 150, 0), "askEffort", true, "bar", 20),
            ex("row", "Neutral-Grip Seated Cable Row", 3, "8-12", "47.5 kg", 47.5, 2.5, 90, 0),
            ex("lun", "Dumbbell Reverse Lunge", 3, "10-12", "20 kg per hand", 20.0, 1, 75, 0),
            ex("pull", "Assisted Pull-Up Machine", 3, "8", "40 kg assist", 40.0, 5, 90, 0),
            ex("band", "Band Pull-Apart", 2, "15", "Band", null, 2.5, 45, 0),
            with(ex("plank", "Side Plank", 2, "40-55s", "BW", null, 2.5, 45, 0), "perSide", true));
    }
    protected void sendToday(JSONObject t) throws Exception { note("/pt/today", t.toString()); }

    // ------------------------------------------------------------------ what is on screen, and touching it
    protected String scr() { try { java.lang.reflect.Field f = MainActivity.class.getDeclaredField("screen"); f.setAccessible(true); return String.valueOf(f.get(a)); } catch (Exception e) { throw new RuntimeException(e); } }
    static String wordsOf(View v) {
        if (v instanceof Line) return ((Line) v).words();
        if (v instanceof EdgeButton) return ((EdgeButton) v).words();
        if (v instanceof TextView) return String.valueOf(((TextView) v).getText());
        if (v instanceof ViewGroup) { StringBuilder b = new StringBuilder(); for (int i = 0; i < ((ViewGroup) v).getChildCount(); i++) { String w = wordsOf(((ViewGroup) v).getChildAt(i)); if (!w.isEmpty()) b.append(b.length() > 0 ? " | " : "").append(w); } return b.toString(); }
        return v.getContentDescription() == null ? "" : "[" + v.getContentDescription() + "]";
    }
    protected View root() { return a.findViewById(android.R.id.content); }
    protected String words() { return wordsOf(root()); }
    protected View find(String text) { return find(root(), text, true); }
    static View find(View v, String text, boolean exact) {
        if (v.getVisibility() != View.VISIBLE) return null;
        if (v.isClickable() && text.equals(String.valueOf(v.getContentDescription()))) return v;
        if (v instanceof ViewGroup) { for (int i = 0; i < ((ViewGroup) v).getChildCount(); i++) { View r = find(((ViewGroup) v).getChildAt(i), text, exact); if (r != null) return r; } return null; }
        String w = wordsOf(v), d = String.valueOf(v.getContentDescription());
        return w.equals(text) || d.equals(text) || (!exact && (w.contains(text) || d.contains(text))) ? v : null;
    }
    /** A real finger, half a second after the last thing: down and up at the middle of the control, through the window. False when it cannot be reached there. */
    protected boolean tap(String text) {
        moment();
        layout();
        View v = find(text); if (v == null) v = find(root(), text, false);
        if (v == null) throw new AssertionError("no \"" + text + "\" on " + scr() + ": " + words());
        int[] at = new int[2]; v.getLocationInWindow(at);
        float x = at[0] + v.getWidth() / 2f, y = at[1] + v.getHeight() / 2f, r = root().getWidth() / 2f;
        boolean onGlass = Math.hypot(x - r, y - r) <= r;
        if (!onGlass) { problems.add(scr() + ": \"" + text + "\" centre is off the glass at " + Math.round(x) + "," + Math.round(y)); v.performClick(); pump(); return false; }
        press(x, y, 60); return true;
    }
    /** On from the rest, whatever its button says: the feel question is answered first where it is asked (its own screen since 31 Dec 2026). */
    protected void skip() { felt(); tap(words().contains("Start lift") ? "Start lift" : "Skip rest"); }
    protected void felt() { if (words().contains("Too easy")) tap("About right"); }
    /** The list of lifts, from the rest: a finger on the clock. */
    protected void openList() { moment(); layout(); float k = root().getWidth() / 480f; press(240 * k, 60 * k, 40); }
    /** Half a second: what a hand takes between two things it means. */
    protected void moment() { shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(500)); pump(); }
    protected void press(float x, float y, long holdMs) {
        long t = SystemClock.uptimeMillis();
        MotionEvent d = MotionEvent.obtain(t, t, MotionEvent.ACTION_DOWN, x, y, 0); a.dispatchTouchEvent(d);
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(holdMs));
        MotionEvent u = MotionEvent.obtain(t, SystemClock.uptimeMillis(), MotionEvent.ACTION_UP, x, y, 0); a.dispatchTouchEvent(u);
        pump();
    }
    protected void holdOn(String text, long ms) {
        moment(); layout(); View v = find(text); int[] at = new int[2]; v.getLocationInWindow(at);
        press(at[0] + v.getWidth() / 2f, at[1] + v.getHeight() / 2f, ms);
    }
    protected void bezel(int dir) {
        MotionEvent.PointerProperties p = new MotionEvent.PointerProperties(); p.id = 0;
        MotionEvent.PointerCoords c = new MotionEvent.PointerCoords(); c.setAxisValue(MotionEvent.AXIS_SCROLL, -dir);
        long t = SystemClock.uptimeMillis();
        MotionEvent e = MotionEvent.obtain(t, t, MotionEvent.ACTION_SCROLL, 1, new MotionEvent.PointerProperties[] { p }, new MotionEvent.PointerCoords[] { c }, 0, 0, 1, 1, 0, 0, android.view.InputDevice.SOURCE_ROTARY_ENCODER, 0);
        a.dispatchGenericMotionEvent(e); pump();
    }
    protected void back() { a.getOnBackPressedDispatcher().onBackPressed(); pump(); }

    // ------------------------------------------------------------------ pictures, and a reading of every one
    static final File OUT = new File(System.getProperty("qa.out", "build/qa"));
    protected void layout() {
        int w = app.getResources().getDisplayMetrics().widthPixels;
        View d = a.getWindow().getDecorView();
        d.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY));
        d.layout(0, 0, w, w);
    }
    protected void shot(String name) { shot(name, 0); }
    protected void shot(String name, int scrollTo) {
        pump(); layout();
        View c = root();
        android.widget.ScrollView sv = scroll(c);
        if (sv != null) sv.scrollTo(0, scrollTo);
        int w = c.getWidth();
        Bitmap b = Bitmap.createBitmap(w, w, Bitmap.Config.ARGB_8888);
        c.draw(new Canvas(b));
        save(round(b), name);
        audit(name, c, w);
    }
    static android.widget.ScrollView scroll(View v) {
        if (v instanceof android.widget.ScrollView) return (android.widget.ScrollView) v;
        if (v instanceof ViewGroup) for (int i = 0; i < ((ViewGroup) v).getChildCount(); i++) { android.widget.ScrollView r = scroll(((ViewGroup) v).getChildAt(i)); if (r != null) return r; }
        return null;
    }
    static Bitmap round(Bitmap b) {
        int w = b.getWidth(), m = 10;
        Bitmap o = Bitmap.createBitmap(w + 2 * m, w + 2 * m, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(o); c.drawColor(Color.rgb(60, 60, 60));
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        BitmapShader s = new BitmapShader(b, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP); Matrix t = new Matrix(); t.setTranslate(m, m); s.setLocalMatrix(t);
        p.setShader(s); c.drawCircle(m + w / 2f, m + w / 2f, w / 2f, p);
        return o;
    }
    /** How far a button's words stand out from the button itself (1 Jan 2027: a chosen pill was mint words on mint, and every check passed). */
    private static double inkOn(android.widget.TextView v) {
        Bitmap b = Bitmap.createBitmap(v.getWidth(), v.getHeight(), Bitmap.Config.ARGB_8888); Canvas c = new Canvas(b); c.drawColor(Color.BLACK);
        v.getBackground().setBounds(0, 0, v.getWidth(), v.getHeight()); v.getBackground().draw(c);
        double x = Color.luminance(b.getPixel(v.getWidth() / 2, v.getHeight() / 2)) + 0.05, y = Color.luminance(v.getCurrentTextColor()) + 0.05;
        return Math.round(Math.max(x, y) / Math.min(x, y) * 10) / 10.0;
    }
    protected void save(Bitmap b, String name) {
        try { File d = new File(OUT, sizeName + (suffix.isEmpty() ? "" : "-" + suffix)); d.mkdirs(); try (FileOutputStream f = new FileOutputStream(new File(d, name + ".png"))) { b.compress(Bitmap.CompressFormat.PNG, 100, f); } }
        catch (Exception e) { throw new RuntimeException(e); }
    }
    protected String suffix = "";

    /** Every word and control measured: outside the round glass, clipped by its own box, or a small target. */
    protected void audit(String name, View c, int w) {
        List<String> out = new ArrayList<>(); List<Object[]> targets = new ArrayList<>();
        walk(c, w, out, targets, scroll(c) != null);
        reach(c, out);
        float dp = app.getResources().getDisplayMetrics().density;
        if (scroll(c) == null) for (int i = 0; i < texts.size(); i++) for (int j = i + 1; j < texts.size(); j++) {
            RectF x = new RectF((RectF) texts.get(i)[1]), y = (RectF) texts.get(j)[1];
            if (x.intersect(y) && x.height() > 2 && x.width() > 2) out.add("WORDS COLLIDE " + texts.get(i)[0] + " / " + texts.get(j)[0] + " by " + Math.round(x.height()) + "px");
        }
        // NO WORDS UNDER A BUTTON THAT ARE NOT ITS OWN (31 Dec 2026): a long line ran under the side keys and nothing said so.
        if (scroll(c) == null) for (Object[] g : targets) {
            View b = (View) g[2]; if (b.getBackground() == null) continue;
            Rect r = (Rect) g[1]; float rad = Math.min(r.width(), r.height()) / 2f;
            for (Object[] x : texts) {
                if (g[0].equals(x[0])) continue;
                RectF t = (RectF) x[1]; float nx = Math.max(t.left, Math.min(t.right, r.exactCenterX())), ny = Math.max(t.top, Math.min(t.bottom, r.exactCenterY()));
                float mx = Math.max(r.left + rad, Math.min(r.right - rad, nx)); nx = Math.max(t.left, Math.min(t.right, mx));
                if (Math.hypot(nx - mx, ny - r.exactCenterY()) < rad - 1) out.add("WORDS UNDER A BUTTON " + x[0] + " / " + g[0]);
            }
        }
        // THE CURVED BUTTON BY ITS OWN SHAPE, never its box: no other control and no word reaches into the band.
        boolean edge = false; for (Object[] g : targets) edge |= g[2] instanceof EdgeButton;
        if (edge) {
            float k = w / 480f;
            for (Object[] x : texts) { RectF b = (RectF) x[1]; for (float px = b.left; px <= b.right; px += 4) if (inBand(px / k, b.bottom / k)) { out.add("WORDS UNDER THE BUTTON " + x[0]); break; } }
            for (Object[] g : targets) if (!(g[2] instanceof EdgeButton)) {
                Rect r = (Rect) g[1]; float rad = Math.min(r.width(), r.height()) / 2f;
                for (int d = 0; d < 360; d += 5) for (float cx : new float[] { r.left + rad, r.right - rad })
                    if (inBand((cx + rad * (float) Math.cos(Math.toRadians(d))) / k, (r.exactCenterY() + rad * (float) Math.sin(Math.toRadians(d))) / k)) { out.add("OVERLAP " + g[0] + " / the edge button"); d = 360; break; }
            }
        }
        texts.clear();
        for (int i = 0; i < targets.size(); i++) {
            Rect r = (Rect) targets.get(i)[1]; String t = (String) targets.get(i)[0];
            if (r.width() / dp < 47.5 || r.height() / dp < 47.5) out.add("SMALL " + t + " " + Math.round(r.width() / dp) + "x" + Math.round(r.height() / dp) + "dp");
            if (targets.get(i)[2] instanceof EdgeButton) continue;
            for (int j = i + 1; j < targets.size(); j++) if (!(targets.get(j)[2] instanceof EdgeButton) && Rect.intersects(r, (Rect) targets.get(j)[1])) out.add("OVERLAP " + t + " / " + targets.get(j)[0]);
        }
        for (String s : out) if (!s.startsWith("SMALL ") && !s.startsWith("SHRUNK ")) problems.add(sizeName + suffix + " " + name + ": " + s);
        try (FileWriter f = new FileWriter(new File(OUT, "audit.txt"), true)) { f.write(sizeName + suffix + " " + name + " [" + scr() + "] " + words() + "\n"); for (String s : out) f.write("    " + s + "\n"); }
        catch (Exception e) { throw new RuntimeException(e); }
    }
    private static boolean inBand(float x, float y) { double r = Math.hypot(x - 240, y - 240), a = Math.toDegrees(Math.atan2(Math.abs(x - 240), y - 240)); return r > EdgeButton.INNER && r < EdgeButton.OUTER && a < EdgeButton.HALF; }
    /** The room each control really answers to, asked of the app's own touch rule a pixel at a time. */
    private void reach(View c, List<String> out) {
        try {
            java.lang.reflect.Field f = MainActivity.class.getDeclaredField("content"); f.setAccessible(true);
            TouchLayout g = (TouchLayout) f.get(a);
            if (g.getVisibility() != View.VISIBLE || g.getChildCount() == 0 || g.getChildAt(0) instanceof RoundSetupView) return;
            float dp = app.getResources().getDisplayMetrics().density;
            List<View> all = new ArrayList<>(); clickable(g, all);
            for (View v : all) {
                int[] at = new int[2]; v.getLocationInWindow(at);
                int x = at[0] + v.getWidth() / 2, y = at[1] + v.getHeight() / 2, up = y, down = y, left = x, right = x;
                String t = wordsOf(v);
                if (scroll(c) != null) { if (v.getHeight() / dp < 47.5) out.add("TOO LOW TO HIT " + t + " " + Math.round(v.getHeight() / dp) + "dp"); continue; }
                if (g.targetAt(x, y) != v) { out.add("ANOTHER CONTROL ANSWERS FOR " + t + ": " + (g.targetAt(x, y) == null ? null : wordsOf(g.targetAt(x, y)))); continue; }
                while (up > 0 && g.targetAt(x, up - 1) == v) up--; while (down < g.getHeight() - 1 && g.targetAt(x, down + 1) == v) down++;
                while (left > 0 && g.targetAt(left - 1, y) == v) left--; while (right < g.getWidth() - 1 && g.targetAt(right + 1, y) == v) right++;
                float h = (down - up + 1) / dp, wd = (right - left + 1) / dp;
                // 48 dp for every control in a workout. Before or after one, never in the middle, a link beside the main button may have less.
                float need = t.endsWith("›") || t.equals("Discard") ? 32f : 47.5f;
                if (h < need || wd < need) out.add("TOO SMALL TO HIT \"" + t + "\" " + Math.round(wd) + "x" + Math.round(h) + "dp");
            }
        } catch (ReflectiveOperationException e) { throw new RuntimeException(e); }
    }
    private static void clickable(ViewGroup g, List<View> o) { for (int i = 0; i < g.getChildCount(); i++) { View v = g.getChildAt(i); if (v.getVisibility() != View.VISIBLE) continue; if (v.isClickable() || v.isLongClickable()) o.add(v); else if (v instanceof ViewGroup) clickable((ViewGroup) v, o); } }
    /** Words smaller than this, in the design's units (480 across: 8 dp at 44 mm), are not read at arm's length. The approved design's own smallest is 19. */
    static final float SMALLEST = 17.5f;
    private boolean banner(View v) { try { java.lang.reflect.Field f = MainActivity.class.getDeclaredField("said"); f.setAccessible(true); return f.get(a) == v; } catch (Exception e) { throw new RuntimeException(e); } }
    private final List<Object[]> texts = new ArrayList<>();
    private void walk(View v, int w, List<String> out, List<Object[]> targets, boolean scrolls) {
        if (v.getVisibility() != View.VISIBLE) return;
        int[] at = new int[2]; v.getLocationInWindow(at);
        final float r = w / 2f;
        String t = wordsOf(v);
        RectF box = null;
        if (v instanceof Line && !t.isEmpty()) {
            float[] m = lineBox((Line) v);
            float cx = at[0] + v.getWidth() / 2f, cy = at[1] + v.getHeight() / 2f;
            box = new RectF(cx - m[0] / 2, cy - m[1] / 2, cx + m[0] / 2, cy + m[1] / 2);
            if (((Line) v).drawnSize() < SMALLEST) out.add("TOO SMALL TO READ \"" + t + "\" " + Math.round(((Line) v).drawnSize()));
            if (m[2] < 0.995f) out.add("SHRUNK \"" + t + "\" to " + Math.round(m[2] * 100) + "% (" + Math.round(m[3]) + "px high)");
        } else if (v instanceof TextView && !t.isEmpty()) {
            TextView tv = (TextView) v; float lw = 0;
            for (int i = 0; i < tv.getLayout().getLineCount(); i++) lw = Math.max(lw, tv.getLayout().getLineWidth(i));
            float room = tv.getWidth() - tv.getCompoundPaddingLeft() - tv.getCompoundPaddingRight();
            if (!scrolls && tv.getTextSize() * 480f / w < SMALLEST) out.add("TOO SMALL TO READ \"" + t + "\" " + Math.round(tv.getTextSize() * 480f / w));
            if (tv.getBackground() != null && tv.isClickable() && inkOn(tv) < 3) out.add("UNREADABLE \"" + t + "\" on its own button, contrast " + inkOn(tv));
            if (!banner(v) && lw > room + 0.5) out.add("CLIPPED \"" + t + "\" needs " + Math.round(lw) + " has " + Math.round(room));
            if (tv.getMaxLines() > 0 && tv.getLayout().getLineCount() > tv.getMaxLines()) out.add("CUT LINES \"" + t + "\"");
            float cx = at[0] + tv.getWidth() / 2f, cy = at[1] + tv.getHeight() / 2f, h = tv.getTextSize() * 0.36f * tv.getLayout().getLineCount();
            box = new RectF(cx - Math.min(lw, room) / 2, cy - h, cx + Math.min(lw, room) / 2, cy + h);
        }
        if (box != null && !t.trim().isEmpty() && !banner(v)) texts.add(new Object[] { "\"" + t + "\"", box });
        if (v instanceof EdgeButton) {
            if (((EdgeButton) v).drawnSize() < 22) out.add("TOO SMALL TO READ \"" + t + "\" " + Math.round(((EdgeButton) v).drawnSize()));
        }
        if (v.getBackground() != null && v.isClickable() && !scrolls) {
            // a pill: the furthest point of its rounded ends from the middle of the glass
            float rad = Math.min(v.getHeight(), v.getWidth()) / 2f, cx1 = at[0] + rad, cx2 = at[0] + v.getWidth() - rad, cy = at[1] + v.getHeight() / 2f, far = 0;
            for (float cx : new float[] { cx1, cx2 }) far = Math.max(far, (float) Math.hypot(cx - r, cy - r) + rad);
            if (far > r + 1) out.add("BUTTON CUT BY THE GLASS \"" + t + "\" by " + Math.round(far - r) + "px of " + v.getHeight());
        }
        if (box != null && !scrolls) {
            float far = 0; for (float x : new float[] { box.left, box.right }) for (float y : new float[] { box.top, box.bottom }) far = Math.max(far, (float) Math.hypot(x - r, y - r));
            if (far > r) out.add("OFF GLASS \"" + t + "\" by " + Math.round(far - r) + "px");
        }
        if (v.isClickable()) {
            Rect b = new Rect(at[0], at[1], at[0] + v.getWidth(), at[1] + v.getHeight());
            targets.add(new Object[] { "\"" + t + "\"", b, v });
            if (!scrolls && (b.bottom > w || b.right > w || b.left < 0)) out.add("CONTROL OFF SCREEN \"" + t + "\" " + b);
        }
        if (v instanceof ViewGroup) for (int i = 0; i < ((ViewGroup) v).getChildCount(); i++) walk(((ViewGroup) v).getChildAt(i), w, out, targets, scrolls);
    }
    /** {width, cap height, shrink factor, drawn text size} as Line draws it. */
    static float[] lineBox(Line l) {
        try {
            java.lang.reflect.Field un = Line.class.getDeclaredField("unit"); un.setAccessible(true);
            float unit = un.getFloat(l), size = l.drawnSize() * unit;
            return new float[] { l.drawnWidth(), size * 0.72f, l.fit()[1], size };
        } catch (Exception e) { throw new RuntimeException(e); }
    }
    /** What the watch last said over the screen (its own banner), else Android's pop-up. */
    protected String toast() {
        try { java.lang.reflect.Field f = MainActivity.class.getDeclaredField("said"); f.setAccessible(true); TextView t = (TextView) f.get(a); if (t != null) return String.valueOf(t.getText()); } catch (Exception e) { throw new RuntimeException(e); }
        return ShadowToast.getTextOfLatestToast();
    }
    protected void toastShot(String name) { try (FileWriter f = new FileWriter(new File(OUT, "audit.txt"), true)) { f.write(sizeName + suffix + " TOAST " + name + ": " + toast() + "\n"); } catch (Exception e) { throw new RuntimeException(e); } shot(name); }
}
