package uk.co.personaltrainerapp;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * WHAT THE WATCH SENT, KEPT ON THE PHONE UNTIL THE APP TAKES IT (27 Nov 2026, docs/plans/watch-app.md). The watch's
 * messages reach PhoneWatchListenerService even with the app closed; the app's web side is not running then, so each
 * event waits here and the app takes them all when it next opens (WatchBridgePlugin.drain). An event the phone has
 * already kept (the same "id", a resend from the watch) is ignored.
 */
final class WatchInbox {
    private WatchInbox() {}
    private static final String PREFS = "pt_watch_inbox";
    private static final int MAX_KEPT = 5000;
    private static final int IDS_REMEMBERED = 2000;
    private static final Object LOCK = new Object();

    static void add(Context c, String json) {
        synchronized (LOCK) {
            try {
                JSONObject o = new JSONObject(json);
                String id = o.optString("id", "");
                // WHEN A TIMER COMMAND REACHED THIS PHONE, on the phone's own clock (the lead's review S3): its age is
                // measured from here, never by comparing the watch's tap time with the phone's clock.
                if ("timer-cmd".equals(o.optString("type")) && !o.has("arrivedAt")) { o.put("arrivedAt", System.currentTimeMillis()); json = o.toString(); }
                SharedPreferences p = prefs(c);
                JSONArray seen = new JSONArray(p.getString("seen", "[]"));
                for (int i = 0; i < seen.length(); i++) if (id.length() > 0 && id.equals(seen.getString(i))) return;
                JSONArray box = new JSONArray(p.getString("box", "[]"));
                box.put(json);
                while (box.length() > MAX_KEPT) box.remove(0);
                if (id.length() > 0) seen.put(id);
                while (seen.length() > IDS_REMEMBERED) seen.remove(0);
                p.edit().putString("box", box.toString()).putString("seen", seen.toString()).commit();
            } catch (Exception ignored) { /* not an event of ours */ }
        }
    }

    /**
     * EVERYTHING WAITING, OLDEST FIRST, KEPT UNTIL THE APP SAYS IT APPLIED IT (10 Dec 2026, his sync report: "logging
     * sets on the watch sometimes doesn't log on the phone"). take() emptied the inbox before the app had applied a
     * thing, so an app closed in between lost what it had taken. The app now reads with peek() and confirms with ack().
     */
    static JSONArray peek(Context c) {
        synchronized (LOCK) {
            try { return new JSONArray(prefs(c).getString("box", "[]")); } catch (Exception e) { return new JSONArray(); }
        }
    }

    /** Takes off the events the app has applied, by id; anything without an id goes with them (it cannot be confirmed). */
    static int ack(Context c, java.util.Set<String> ids) {
        synchronized (LOCK) {
            SharedPreferences p = prefs(c);
            JSONArray box, kept = new JSONArray();
            try { box = new JSONArray(p.getString("box", "[]")); } catch (Exception e) { box = new JSONArray(); }
            int gone = 0;
            for (int i = 0; i < box.length(); i++) {
                String raw = box.optString(i);
                String id = "";
                try { id = new JSONObject(raw).optString("id", ""); } catch (Exception ignored) { /* unreadable: goes */ }
                if (id.isEmpty() || ids.contains(id)) gone++; else kept.put(raw);
            }
            p.edit().putString("box", kept.toString()).commit();
            return gone;
        }
    }

    /** Everything waiting, oldest first, and the inbox emptied (sign-out: thrown away, never applied). */
    static JSONArray take(Context c) {
        synchronized (LOCK) {
            SharedPreferences p = prefs(c);
            JSONArray box;
            try { box = new JSONArray(p.getString("box", "[]")); } catch (Exception e) { box = new JSONArray(); }
            p.edit().putString("box", "[]").commit();
            return box;
        }
    }

    private static SharedPreferences prefs(Context c) { return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
}
