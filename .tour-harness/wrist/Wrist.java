package uk.co.personaltrainerapp.wear;

import com.google.android.gms.wearable.Wearable;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.PrintStream;

/**
 * A WRIST WITH NO SCREEN (23 Dec 2026, verify:watch-joined). The watch app's own classes decide everything here: what set is
 * next and at what numbers (LiftFlow, TodayStore), what a tap keeps and sends (SetLog), what waits and is sent again
 * (PhoneLink, WatchSync). This file only taps, hands over the phone's notes in the order TodayListenerService does, and
 * reads back what the set screen would show. One JSON command a line in, one answer a line out.
 */
public final class Wrist {
    static final android.content.Context c = new android.content.Context();
    static final LiftFlow.State st = new LiftFlow.State() {
        public int done(TodayStore.Exercise x) { return TodayStore.done(c, x); }
        public boolean skipped(TodayStore.Exercise x) { return TodayStore.skipped(c, x); }
        public String chosen() { return TodayStore.chosen(c); }
        public String now() { return TodayStore.nowId(c); }
        public boolean warmTicked(TodayStore.Exercise x, int n) { return TodayStore.warmTicked(c, x, n); }
        public boolean warmWaiting(TodayStore.Exercise x, int n) { return TodayStore.warmWaiting(c, x, n); }
        public boolean warmSkipped(TodayStore.Exercise x) { return TodayStore.warmSkipped(c, x); }
    };

    static TodayStore.Exercise find(TodayStore.Session s, String name) {
        for (TodayStore.Exercise e : s.exercises) if (e.name.equals(name)) return e;
        throw new IllegalArgumentException("no " + name + " on the watch");
    }

    /** What the set screen shows: the lift, its set number, and the weight and reps a tap on Log set would log. */
    static JSONObject screen() throws Exception {
        JSONObject o = new JSONObject();
        TodayStore.Session s = TodayStore.read(c);
        if (s == null) return o.put("date", JSONObject.NULL);
        o.put("date", s.date).put("title", s.title).put("pending", PhoneLink.pendingLine(c));
        JSONArray lifts = new JSONArray();
        for (TodayStore.Exercise e : s.exercises) {
            // `undo`: the set of this watch's an Undo would name now, if there is one.
            TodayStore.Logged last = TodayStore.setBefore(c, e, TodayStore.done(c, e) + 1);
            lifts.put(new JSONObject().put("name", e.name).put("id", e.id).put("done", TodayStore.done(c, e)).put("sets", e.sets).put("undo", last == null ? JSONObject.NULL : last.id));
        }
        o.put("lifts", lifts);
        TodayStore.Exercise x = LiftFlow.next(s.exercises, st);
        if (x == null) return o;
        return o.put("lift", x.name).put("set", TodayStore.done(c, x) + 1).put("of", x.sets).put("reps", TodayStore.reps(c, x))
                .put("kg", x.kg >= 0 ? TodayStore.kg(c, x) : 0).put("weighed", x.kg >= 0).put("step", x.step).put("warmUp", LiftFlow.onWarmup(x, st));
    }

    /** The id of the set or Undo just kept to be saved. */
    static String newest() throws Exception {
        JSONArray sent = new JSONArray(c.getSharedPreferences("pt_sets_sent", 0).getString("sent", "[]"));
        return sent.length() == 0 ? null : sent.getJSONObject(sent.length() - 1).getString("id");
    }

    /** When a set still kept here was done, as it is sent; 0 once it is not. */
    static long at(String id) throws Exception {
        JSONArray sent = new JSONArray(c.getSharedPreferences("pt_sets_sent", 0).getString("sent", "[]"));
        for (int i = 0; i < sent.length(); i++) if (id.equals(sent.getJSONObject(i).getString("id"))) return new JSONObject(sent.getJSONObject(i).getString("json")).getLong("at");
        return 0;
    }

    /** The weights workout this wrist is in, as WorkoutService keeps it: its day stays its own past midnight. */
    static long startedAt;

    static void run(JSONObject q, JSONObject r) throws Exception {
        TodayStore.Session s = TodayStore.read(c);
        TodayStore.Exercise x = s == null ? null : LiftFlow.next(s.exercises, st);
        String json = q.optString("json");
        switch (q.getString("cmd")) {
            case "clock": Clock.off = q.getLong("now") - System.currentTimeMillis(); break;
            case "account": PhoneLink.onSignedInNote(c, json); break;
            case "today": TodayStore.save(c, json); PhoneLink.afterToday(c, json); break;
            case "start": startedAt = Clock.now(); TodayStore.sessionDay = s.date; break;
            case "end": PhoneLink.send(c, new JSONObject().put("type", "lift-end").put("date", s.date).put("startedAt", startedAt).put("endedAt", Clock.now())); TodayStore.sessionDay = null; break;
            case "log": r.put("logged", SetLog.set(c, s, x, x.kg >= 0 ? TodayStore.kg(c, x) : 0, TodayStore.reps(c, x))).put("id", newest()); break;
            case "undo": SetLog.undo(c, s, find(s, q.getString("name"))); r.put("id", newest()); break;
            case "at": r.put("at", at(q.getString("id"))); break;
            case "warmUp": for (int n : LiftFlow.openWarmupNumbers(x, st)) SetLog.warmUp(c, s, x, n); break;
            case "skipWarmUp": TodayStore.skipWarm(c, x); break;
            case "choose": TodayStore.choose(c, find(s, q.getString("name"))); break;
            case "nextExercise": TodayStore.skip(c, x); TodayStore.chooseNone(c); break;
            case "kg": TodayStore.setKg(c, x, q.getDouble("v")); break;
            case "reps": TodayStore.setReps(c, x, q.getInt("v")); break;
            case "effort": PhoneLink.send(c, new JSONObject().put("type", "lift-effort").put("date", s.date).put("exerciseId", find(s, q.getString("name")).id).put("name", q.getString("name")).put("effort", q.getString("v")).put("at", Clock.now())); break;
            case "reach": Wearable.reachable = q.getBoolean("v"); PhoneLink.flush(c); break;
            case "sent": {
                // Until the link has taken everything, or with no phone in reach there is nothing to wait for.
                PhoneLink.flush(c);
                for (int i = 0; i < 400 && Wearable.reachable && PhoneLink.waiting(c) > 0; i++) { Thread.sleep(5); if (i % 40 == 39) PhoneLink.flush(c); }
                JSONArray events = new JSONArray();
                synchronized (Wearable.delivered) { for (String m : Wearable.delivered) events.put(new JSONObject(m)); Wearable.delivered.clear(); }
                r.put("events", events).put("outbox", PhoneLink.waiting(c));
                break;
            }
            case "screen": break;
            default: throw new IllegalArgumentException(q.getString("cmd"));
        }
    }

    public static void main(String[] a) throws Exception {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in, "UTF-8"));
        PrintStream out = new PrintStream(System.out, true, "UTF-8");
        for (String line; (line = in.readLine()) != null; ) {
            JSONObject r = new JSONObject();
            try { run(new JSONObject(line), r); r.put("screen", screen()); } catch (Exception e) { r.put("error", e.toString()); }
            out.println(r);
        }
        System.exit(0);
    }
}

/** The page's clock: the watch's classes are compiled with it in place of the machine's (nothing else in them is touched). */
final class Clock {
    static volatile long off;
    static long now() { return System.currentTimeMillis() + off; }
}

/** The screens, absent: what the watch's classes tell them goes nowhere. */
final class MainActivity {
    static void refreshIfOpen() {}
    static void outboxDrained() {}
}
