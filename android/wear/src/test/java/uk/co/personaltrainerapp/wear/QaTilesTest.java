package uk.co.personaltrainerapp.wear;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.graphics.*;
import android.view.View;
import android.widget.FrameLayout;
import androidx.wear.protolayout.ResourceBuilders;
import androidx.wear.tiles.RequestBuilders;
import androidx.wear.tiles.TileBuilders;
import androidx.wear.tiles.renderer.TileRenderer;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.robolectric.Robolectric;
import java.io.*;

/** The two tiles, the notifications and the pop-up messages. */
public class QaTilesTest extends QaBase {
    private void tile(PtTile t, String name) throws Exception {
        TileBuilders.Tile tile = t.onTileRequest(new RequestBuilders.TileRequest.Builder().build()).get();
        TileRenderer r = new TileRenderer(app, Runnable::run, s -> { });
        FrameLayout f = new FrameLayout(app); int w = app.getResources().getDisplayMetrics().widthPixels;
        com.google.common.util.concurrent.ListenableFuture<View> v = r.inflateAsync(tile.getTileTimeline().getTimelineEntries().get(0).getLayout(), new ResourceBuilders.Resources.Builder().setVersion("1").build(), f);
        for (int i = 0; i < 10 && !v.isDone(); i++) shadowOf(android.os.Looper.getMainLooper()).idle();
        f.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY)); f.layout(0, 0, w, w);
        Bitmap b = Bitmap.createBitmap(w, w, Bitmap.Config.ARGB_8888); Canvas c = new Canvas(b); c.drawColor(Color.BLACK); f.draw(c); save(round(b), name); whole(f, f, w, name);
        log("TILE " + name + ": " + String.join(" | ", t.words(app)) + " fresh " + tile.getFreshnessIntervalMillis());
    }
    /** Every word of a tile inside the glass and drawn whole. */
    private void whole(View v, View top, int w, String name) {
        if (v instanceof android.view.ViewGroup) for (int i = 0; i < ((android.view.ViewGroup) v).getChildCount(); i++) whole(((android.view.ViewGroup) v).getChildAt(i), top, w, name);
        if (!(v instanceof android.widget.TextView)) return;
        android.text.Layout l = ((android.widget.TextView) v).getLayout(); String t = String.valueOf(((android.widget.TextView) v).getText());
        if (l.getLineEnd(l.getLineCount() - 1) < t.length() || l.getEllipsisCount(l.getLineCount() - 1) > 0) problems.add(sizeName + suffix + " " + name + ": CUT \"" + t + "\"");
        float x = 0, y = 0; for (View p = v; p != top; p = (View) p.getParent()) { x += p.getLeft(); y += p.getTop(); }
        for (int i = 0; i < l.getLineCount(); i++) for (float cx : new float[] { l.getLineLeft(i), l.getLineRight(i) }) for (float cy : new float[] { l.getLineTop(i), l.getLineBottom(i) })
            if (Math.hypot(x + v.getPaddingLeft() + cx - w / 2f, y + cy - w / 2f) > w / 2f) { problems.add(sizeName + suffix + " " + name + ": OFF GLASS \"" + t + "\""); return; }
    }
    private void log(String s) throws Exception { OUT.mkdirs(); try (FileWriter f = new FileWriter(new File(OUT, "audit.txt"), true)) { f.write(sizeName + " " + s + "\n"); } }
    private JSONObject timerNote(Object... kv) { return with(o("v", 1, "account", TAG, "kind", "round", "running", true, "at", now(), "changedAt", now(), "elapsedMs", 0, "name", "Tabata", "startedAt", now(), "round", o("rounds", 8, "workSeconds", 20, "restSeconds", 10, "leadInSeconds", 10, "carriedRounds", 0, "emom", false)), kv); }
    @Test public void tiles() throws Exception {
        TodayTile t = Robolectric.buildService(TodayTile.class).create().get(); TimerTile m = Robolectric.buildService(TimerTile.class).create().get();
        tile(t, "200-tile-nothing"); sendToday(today("Lower Body & Core", legDay())); tile(t, "201-tile-session");
        JSONArray l = legDay(); for (int i = 0; i < l.length(); i++) l.getJSONObject(i).put("done", l.getJSONObject(i).getInt("sets")); sendToday(with(today("Lower Body & Core", l), "finished", true)); tile(t, "202-tile-session-finished");
        sendToday(with(today("", new JSONArray()), "cardio", o("activity", "Easy conversational jog", "name", "Easy conversational jog", "minutes", 40, "rounds", 0))); tile(t, "203-tile-cardio");
        sendToday(with(today("Rest", new JSONArray()), "days", arr(with(today("Pull", legDay()), "date", "2099-01-01")))); tile(t, "204-tile-rest-day");
        sendToday(with(today("20-minute circuit", new JSONArray()), "circuit", o("key", "circuit:p1", "name", "20-minute circuit", "line", "4 moves × 3", "warmUp", ""))); tile(t, "205-tile-circuit-day");
        sendToday(today("Upper Body Hypertrophy & Shoulders", legDay())); tile(t, "206-tile-long-title");
        tile(m, "207-tile-timer-none"); note("/pt/timer", timerNote("startedAt", now() - 40_000).toString()); tile(m, "208-tile-timer-running"); note("/pt/timer", timerNote("running", false, "startedAt", JSONObject.NULL, "elapsedMs", 75_000).toString()); tile(m, "209-tile-timer-paused");
    }
    @Test public void tiles40() throws Exception { size40(); tiles(); }
    @Test public void tilesLargestText() throws Exception { org.robolectric.RuntimeEnvironment.setFontScale(1.24f); suffix = "largest-text"; tiles(); }

    private void notes(String when) throws Exception {
        for (Notification n : shadowOf(app.getSystemService(NotificationManager.class)).getAllNotifications())
            log("NOTIFICATION " + when + ": \"" + n.extras.getCharSequence("android.title") + "\" / \"" + n.extras.getCharSequence("android.text") + "\" chrono=" + n.extras.getBoolean("android.showChronometer") + " down=" + n.extras.getBoolean("android.chronometerCountDown") + " full=" + (n.fullScreenIntent != null) + " ongoing=" + ((n.flags & Notification.FLAG_ONGOING_EVENT) != 0));
    }
    @Test public void notifications() throws Exception {
        sendToday(today("Lower Body & Core", legDay())); launch(); tap("Start workout"); notes("lift running"); tap("Start"); tap("Log set"); notes("resting"); pass(151_000); notes("rest over");
        ac.pause().stop(); note("/pt/timer", timerNote().toString()); notes("phone timer started, app away, lift running");
    }
    @Test public void sessionWake() throws Exception { WorkoutService.appVisible = false; sendToday(with(today("Lower Body & Core", legDay()), "started", now() - 4_000)); notes("phone session started, app closed"); }

    /** Everything the watch says over a screen, whole: nothing cut, nothing off the glass (Android's own pop-up stopped at two lines). */
    @Test public void whatIsSaidIsSaidWhole() throws Exception { said("44mm"); }
    @Test public void whatIsSaidIsSaidWholeLargestTextSmallestWatch() throws Exception { size40(); org.robolectric.RuntimeEnvironment.setFontScale(1.24f); suffix = "largest-text"; said("40mm"); }
    private void said(String size) throws Exception {
        launch(); java.lang.reflect.Method m = MainActivity.class.getDeclaredMethod("toast", String.class); m.setAccessible(true);
        for (String s : new String[] { "Heart rate is off for this app. Switch it on in the watch's Settings, Apps, Personal TrAIner, Permissions.", PhoneTimer.SETUP_NOT_STARTED, "Your phone was out of reach, so that timer didn't start", "That didn't reach your phone in time, so nothing changed", "That exercise changed on your phone", "Save it, or tap Discard", PhoneTimer.OPEN_PHONE, "That timer waited too long, so it didn't start." }) {
            m.invoke(a, s); pump(); layout(); assertEquals(s, toast()); android.widget.TextView t = (android.widget.TextView) find(s); int w = root().getWidth();
            assertEquals("every word drawn: " + s, s.length(), t.getLayout().getLineEnd(t.getLayout().getLineCount() - 1));
            assertTrue("it fits its own box", t.getLayout().getHeight() + t.getPaddingTop() + t.getPaddingBottom() <= t.getHeight() + 1);
            assertTrue(size + " inside the glass: " + s + " " + t.getHeight(), Math.hypot(t.getWidth() / 2f - t.getPaddingLeft(), t.getHeight() / 2f - t.getPaddingTop()) <= w / 2f); shot("said-" + s.split(" ")[1]);
        }
        pass(10_000); assertNull("and then it goes", find("That timer waited too long, so it didn't start."));
    }
    @Test public void tilesSayTheDayAsItIs() throws Exception {
        TodayTile t = Robolectric.buildService(TodayTile.class).create().get();
        sendToday(today("Lower Body & Core", legDay())); assertEquals("6 exercises · Tap to start", t.words(app)[2]);
        launch(); tap("Start workout"); assertArrayEquals(new String[] { "IN PROGRESS", "Lower Body & Core", "Tap to open" }, t.words(app)); WorkoutService.LIVE.endTold = true; WorkoutService.end(app); pump(); FakeHealth.ended(); pump();
        sendToday(with(today("Lower Body & Core", legDay()), "finished", true)); assertEquals("Session done", t.words(app)[2]);
        sendToday(with(today("Rest", new JSONArray()), "days", arr())); assertArrayEquals(new String[] { "TODAY", "Rest day", "Nothing planned" }, t.words(app));
        sendToday(with(today("x", new JSONArray()), "circuit", o("key", "k", "name", "20-minute circuit", "line", "", "warmUp", ""))); assertArrayEquals(new String[] { "TODAY", "20-minute circuit", "Tap to open" }, t.words(app));
    }
    @Test public void theTimersFaceIconIsWhiteOnClear() throws Exception {
        launch(); note("/pt/timer", timerNote().toString());
        for (Notification n : shadowOf(app.getSystemService(NotificationManager.class)).getAllNotifications()) assertNotEquals("a coloured app icon", R.mipmap.ic_launcher, n.getSmallIcon().getResId());
        assertEquals(R.drawable.ic_timer, shadowOf(timer).getLastForegroundNotification().getSmallIcon().getResId());
    }
}
