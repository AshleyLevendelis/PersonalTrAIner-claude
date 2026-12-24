package uk.co.personaltrainerapp.wear;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

import com.google.android.gms.tasks.Tasks;
import com.google.android.gms.wearable.Node;
import com.google.android.gms.wearable.Wearable;

import org.json.JSONArray;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * EVERYTHING THE WATCH TELLS THE PHONE GOES THROUGH HERE, AND NOTHING IS LOST WHEN THE PHONE IS AWAY (W1 (c) of
 * docs/plans/watch-app.md: a phone left in a locker still gets the whole workout afterwards). Each event is written to
 * an outbox on the watch first, then sent; it leaves the outbox only once the phone's link has taken it. A failed send
 * is tried again on the next event and whenever a screen opens. Events carry a unique id, so a resend the phone has
 * already seen is ignored there.
 *
 * A LONG TIME AWAY COSTS LITTLE (27 Nov 2026, the watch leftovers): heart rate that piles up while the phone is out of
 * reach is folded into one waiting message (never the one being sent), one send runs at a time rather than one per
 * event, and the phone's next "today" (it sends one whenever its app opens) sends whatever waited.
 */
final class PhoneLink {
    private PhoneLink() {}
    private static final String TAG = "PtPhoneLink";
    private static final String PREFS = "pt_outbox";
    /** About three hours of heart rate in five-second batches, plus the rest: a full outbox drops its oldest. */
    private static final int MAX_WAITING = 3000;
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();
    /** Held while what waits and the phone's count change together (TodayStore.save, done), so no screen counts a set twice. */
    static final Object LOCK = new Object();
    /** Heart rate readings one waiting message may hold before a new one starts (about 15 minutes at one a second). */
    static final int MAX_SAMPLES_PER_MESSAGE = 900;
    private static final java.util.concurrent.atomic.AtomicBoolean SENDING = new java.util.concurrent.atomic.AtomicBoolean(false), ASKED = new java.util.concurrent.atomic.AtomicBoolean(false);

    /** The last try found no phone: heart rate is then written down less often (WorkoutService.sendBatch). */
    static volatile boolean away;

    private static final String ACCOUNT_PREFS = "pt_account";

    /** Who the phone last said is signed in (Protocol.Account). */
    static Protocol.Account account(Context c) {
        SharedPreferences p = c.getApplicationContext().getSharedPreferences(ACCOUNT_PREFS, Context.MODE_PRIVATE);
        return new Protocol.Account(p.getString("tag", null), p.getLong("inAt", 0), p.getLong("outAt", 0));
    }

    /** True when someone is signed in on the phone: what the watch records is kept and sent. */
    static boolean signedIn(Context c) { return account(c).tag != null; }

    /**
     * A note from the phone (signed in, signed out, or a switch). After a sign-out, what waited is thrown away unless it
     * is stamped with whoever is signed in now: it must never reach the next person. Returns true when nobody is
     * signed in after it.
     */
    static boolean onAccountNote(Context c, String json) { return applyNote(c, json)[0]; }

    /**
     * A SIGNED-IN note (ONE PERSON PER PHONE, his ruling 21 Dec 2026): when it names a login, everything waiting that
     * another login left (queued, or sent and not yet saved) is thrown away, on the watch as on the phone. Returns true
     * when the login is not the one the watch was told before: the caller lets go of the old login's today too.
     */
    static boolean onSignedInNote(Context c, String json) { return applyNote(c, json)[1]; }

    /** The login the phone last named; kept through a sign-out, so the next sign-in can tell if it is another person. */
    static String owner(Context c) {
        return c.getApplicationContext().getSharedPreferences(ACCOUNT_PREFS, Context.MODE_PRIVATE).getString("owner", null);
    }

    /** {nobody signed in after it, another login than before}. */
    private static boolean[] applyNote(Context c, String json) {
        Context app = c.getApplicationContext();
        synchronized (LOCK) {
            Protocol.Account before = account(app);
            Protocol.Account next = Protocol.afterNote(before, json);
            SharedPreferences.Editor e = app.getSharedPreferences(ACCOUNT_PREFS, Context.MODE_PRIVATE).edit()
                    .putLong("inAt", next.inAt).putLong("outAt", next.outAt);
            if (next.tag == null) e.remove("tag"); else e.putString("tag", next.tag);
            // Only a note the watch TOOK (the newer one wins) names the login: an older note never changes who it is.
            String owner = next != before && next.tag != null ? Protocol.owner(json) : null;
            String was = owner(app);
            if (owner != null) e.putString("owner", owner);
            // WHAT THE PHONE HAS LOGGED OF THE WATCH'S CARDIO (23 Dec 2026), from a phone that says so.
            if (next != before && next.tag != null) try {
                JSONObject o = new JSONObject(json);
                e.putBoolean("acks", o.optInt("acks", 0) > 0).putString("logged", o.optJSONArray("logged") == null ? "[]" : o.optJSONArray("logged").toString());
            } catch (Exception ignored) { /* an older phone */ }
            e.commit();
            if (Protocol.signedOut(json)) keepOnly(app, next.tag);
            if (owner != null) dropOtherLogins(app, owner);
            return new boolean[] { next.tag == null, owner != null && was != null && !was.equals(owner) };
        }
    }

    /** Whether the phone has logged this cardio workout: true from a phone too old to say. */
    static boolean cardioLogged(Context c, String id) {
        SharedPreferences p = c.getApplicationContext().getSharedPreferences(ACCOUNT_PREFS, Context.MODE_PRIVATE);
        return id == null || !p.getBoolean("acks", false) || p.getString("logged", "[]").contains("\"" + id + "\"");
    }

    /** Everything waiting, and every set sent and not yet saved, that names a login other than `owner`: thrown away. */
    private static void dropOtherLogins(Context app, String owner) {
        JSONArray box = read(app), kept = new JSONArray();
        for (int i = 0; i < box.length(); i++) {
            String raw = box.optString(i);
            if (!WatchSync.anotherLogin(WatchSync.ownerOf(raw), owner)) kept.put(raw);
        }
        if (kept.length() != box.length()) write(app, kept);
        java.util.List<WatchSync.Sent> sent = readSent(app), left = new java.util.ArrayList<>();
        for (WatchSync.Sent s : sent) if (!WatchSync.anotherLogin(WatchSync.ownerOf(s.json), owner)) left.add(s);
        if (left.size() != sent.size()) writeSent(app, left);
    }

    /** The waiting events stamped with `tag`; none when it is null. */
    private static void keepOnly(Context app, String tag) {
        JSONArray box = read(app), kept = new JSONArray();
        for (int i = 0; i < box.length(); i++) {
            String raw = box.optString(i);
            try {
                // HIS SETS STAMPED WITH A PROFILE STAY (W9): they reach that profile alone. The rest goes, unless it is
                // stamped with whoever is signed in now.
                JSONObject o = new JSONObject(raw);
                if (WatchSync.keepAfterSignOut(o.optString("type"), o.optString("account", null), tag)) kept.put(raw);
            }
            catch (Exception ignored) { /* unreadable: dropped */ }
        }
        write(app, kept);
    }

    /**
     * Queues an event ("type" plus its fields), stamped with the account signed in on the phone, and tries to send
     * everything waiting. Returns false, keeping nothing, when nobody is signed in there (the screen says "Not saved").
     */
    /**
     * ASKS THE PHONE FOR ITS TIMER (the lead's review N5 gap): after a wipe, a reinstall or a re-pair the watch holds
     * no timer note, and the phone holds back a note it thinks it already sent. The phone answers this every time.
     */
    static boolean askTimer(Context c) {
        try {
            JSONObject e = new JSONObject();
            e.put("type", "timer-ask");
            e.put("at", System.currentTimeMillis());
            return send(c, e);
        } catch (Exception ignored) { return false; }
    }

    static boolean send(Context c, JSONObject event) { return send(c, event, false); }

    /** ...and, `kept`, written down in the same breath as waiting to be saved (a set, a build-up row, an Undo). */
    private static boolean send(Context c, JSONObject event, boolean kept) {
        Context app = c.getApplicationContext();
        String tag = account(app).tag;
        if (tag == null) return false; // nobody to send it to
        try {
            // A STABLE ID (10 Dec 2026, his sync report): a set is sent again under the id it first went with, so the
            // phone, which keeps every id it has taken, never applies it twice.
            if (!event.has("id")) event.put("id", UUID.randomUUID().toString());
            // WHOSE LOGIN (one person per phone, 21 Dec 2026): a new event takes the login the phone named; one sent again
            // keeps its own, and one from before this build gets none (WatchSync.ownerFor).
            boolean isNew = !event.has("sentFrom");
            String owner = WatchSync.ownerFor(event.optString("owner", null), isNew, owner(app));
            if (owner != null) event.put("owner", owner); else event.remove("owner");
            event.put("sentFrom", "watch");
            // WHOSE IT IS (W9, his report 21 Dec 2026): a set keeps the profile it was first sent for, and a session event
            // takes the profile of the session it was logged against, never just whoever the phone has open now.
            String today = TodayStore.rawToday(app);
            event.put("account", WatchSync.stampFor(event.optString("account", null), event.optString("type"), event.optString("date", null),
                    WatchSync.stampOf(today), TodayStore.dateOf(today), tag));
            // THE CLOCK DIFFERENCE, as measured (WatchSync): the phone reads every watch time onto its own clock with it.
            WatchSync.Sample best = clockBest(app);
            if (best != null) { event.put("skew", best.offset); event.put("skewErr", best.rtt / 2); }
        } catch (Exception ignored) { return false; }
        synchronized (LOCK) {
            JSONArray box = read(app);
            // FOLDED INTO THE LAST WAITING HEART RATE MESSAGE when it is of the same workout and is not the one that may
            // be on its way (the first): the send loop only ever takes the first, so the last is safe to change.
            JSONObject merged = box.length() >= 2 ? fold(box.optString(box.length() - 1), event) : null;
            boolean folded = false;
            if (merged != null) {
                try { box.put(box.length() - 1, merged.toString()); folded = true; }
                catch (Exception e) { /* not folded: it goes as its own message instead */ }
            }
            if (!folded) box.put(event.toString());
            while (box.length() > MAX_WAITING) box.remove(0);
            write(app, box);
            if (kept) {
                java.util.List<WatchSync.Sent> sent = readSent(app);
                sent.add(new WatchSync.Sent(event.optString("id"), event.optString("date"), event.optString("exerciseId"), event.optInt("setNumber"),
                        event.optBoolean("warmup"), event.toString(), System.currentTimeMillis()));
                while (sent.size() > 200) sent.remove(0);
                writeSent(app, sent);
            }
        }
        flush(app);
        return true;
    }

    /** `next` added to the waiting heart rate message `tail`, or null when they are not the same workout's heart rate. */
    static JSONObject fold(String tail, JSONObject next) {
        try {
            if (!"hr".equals(next.optString("type"))) return null;
            JSONObject t = new JSONObject(tail);
            if (!"hr".equals(t.optString("type")) || t.optBoolean("final")) return null;
            if (t.optLong("startedAt") != next.optLong("startedAt") || !t.optString("kind").equals(next.optString("kind"))) return null;
            JSONArray a = t.optJSONArray("samples"), b = next.optJSONArray("samples");
            if (a == null || b == null || a.length() + b.length() > MAX_SAMPLES_PER_MESSAGE) return null;
            for (int i = 0; i < b.length(); i++) a.put(b.get(i));
            if (next.has("kcal")) t.put("kcal", next.get("kcal")); // the latest count
            if (next.optBoolean("final")) t.put("final", true);
            t.put("id", next.getString("id")); // a new message: the phone has never seen this id
            return t;
        } catch (Exception e) {
            return null;
        }
    }

    /** Sends whatever is waiting, oldest first, stopping at the first failure so the order holds. One send at a time. */
    static void flush(Context c) {
        Context app = c.getApplicationContext();
        // The running send carries on through everything waiting; one that has just found no phone is followed by another, or
        // what is told "the phone is back" at that moment would wait for his next tap.
        if (!SENDING.compareAndSet(false, true)) { ASKED.set(true); return; }
        IO.execute(() -> {
            boolean sentAll = false;
            ASKED.set(false);
            try {
                List<Node> nodes = Tasks.await(Wearable.getNodeClient(app).getConnectedNodes(), 10, TimeUnit.SECONDS);
                Node phone = null;
                for (Node n : nodes) if (n.isNearby()) { phone = n; break; }
                if (phone == null && !nodes.isEmpty()) phone = nodes.get(0);
                away = phone == null;
                while (phone != null) { // none in reach: everything waits
                    String next = null;
                    synchronized (LOCK) {
                        JSONArray box = read(app);
                        if (box.length() == 0) { sentAll = true; break; }
                        next = box.getString(0);
                        // TOO OLD TO SEND (the lead's review M1): a timer command tapped over 10 s ago, by this
                        // watch's clock, is dropped and he is told, never started late on the phone.
                        if (Protocol.staleTimerCmd(next, System.currentTimeMillis())) {
                            box.remove(0);
                            write(app, box);
                            prefs(app).edit().putLong("timerDropped", System.currentTimeMillis()).putBoolean("timerDroppedStart", Protocol.isTimerStart(next)).apply();
                            MainActivity.refreshIfOpen();
                            continue;
                        }
                    }
                    if (next == null) break;
                    Tasks.await(Wearable.getMessageClient(app).sendMessage(phone.getId(), Protocol.EVENT_PATH, next.getBytes(StandardCharsets.UTF_8)), 10, TimeUnit.SECONDS);
                    synchronized (LOCK) {
                        JSONArray box = read(app);
                        if (box.length() > 0 && box.getString(0).equals(next)) box.remove(0);
                        write(app, box);
                    }
                }
            } catch (Exception e) {
                away = true;
                Log.w(TAG, "send waits for the phone: " + e.getMessage());
            } finally {
                SENDING.set(false);
            }
            // An event queued while the last send was finishing would wait for the next one: send it now. (When the
            // phone is out of reach this returns at once: the node lookup finds no phone and nothing is sent.)
            if ((ASKED.get() || sentAll) && waiting(app) > 0) flush(app);
            // ...and once it is empty, an End still saying "Saved on watch" says it reached the phone (the lead's review
            // of W8, item 7: it waited for the phone's next today, which may never come).
            else if (sentAll) MainActivity.outboxDrained();
        });
    }

    // ---------------------------------------------------------------- the clocks (WatchSync rule 1)

    static final String CLOCK_PING_PATH = "/pt/clock-ping";
    static final String CLOCK_PONG_PATH = "/pt/clock-pong";
    private static final String CLOCK_PREFS = "pt_clock";
    private static volatile WatchSync.Sample cachedBest;
    private static volatile long cachedAt;
    private static volatile long lastPingAt;

    /** The measurement to use now, read from storage at most every few seconds. */
    static WatchSync.Sample clockBest(Context c) {
        long now = System.currentTimeMillis();
        if (now - cachedAt < 5_000) return cachedBest;
        java.util.List<WatchSync.Sample> all = readSamples(c.getApplicationContext());
        cachedBest = WatchSync.best(all, now);
        cachedAt = now;
        return cachedBest;
    }

    /** The phone's clock, read on the watch: every phone timer, rest and anchor on the watch is read against this. */
    static long phoneNow(Context c) { return WatchSync.phoneNow(System.currentTimeMillis(), clockBest(c)); }

    /** A time on the phone's clock, on the watch's. */
    static long toWatch(Context c, long phoneMs) { return WatchSync.toWatch(phoneMs, clockBest(c)); }

    /** A time on the watch's clock, on the phone's (the moment a weights workout started here, as the phone will read it). */
    static long toPhone(Context c, long watchMs) { return WatchSync.phoneNow(watchMs, clockBest(c)); }

    private static java.util.List<WatchSync.Sample> readSamples(Context app) {
        java.util.List<WatchSync.Sample> out = new java.util.ArrayList<>();
        String raw = app.getSharedPreferences(CLOCK_PREFS, Context.MODE_PRIVATE).getString("samples", "");
        for (String s : raw.split(";")) { if (!s.isEmpty()) { WatchSync.Sample x = WatchSync.Sample.of(s); if (x != null) out.add(x); } }
        return out;
    }

    /** Asks the phone for its clock when a measurement is due. Straight to the phone, never through the outbox. */
    static void pingIfDue(Context c) {
        Context app = c.getApplicationContext();
        long now = System.currentTimeMillis();
        if (!WatchSync.pingDue(clockBest(app), lastPingAt, now)) return;
        lastPingAt = now;
        IO.execute(() -> {
            try {
                List<Node> nodes = Tasks.await(Wearable.getNodeClient(app).getConnectedNodes(), 10, TimeUnit.SECONDS);
                for (Node n : nodes) {
                    byte[] ping = ("{\"t0\":" + System.currentTimeMillis() + "}").getBytes(StandardCharsets.UTF_8);
                    Tasks.await(Wearable.getMessageClient(app).sendMessage(n.getId(), CLOCK_PING_PATH, ping), 10, TimeUnit.SECONDS);
                }
            } catch (Exception e) { Log.w(TAG, "clock ping waits for the phone: " + e.getMessage()); }
        });
    }

    /** The phone's answer: one more measurement kept, the cache refreshed. */
    static void onPong(Context c, String json) {
        long t2 = System.currentTimeMillis();
        try {
            JSONObject o = new JSONObject(json);
            WatchSync.Sample s = WatchSync.sample(o.getLong("t0"), o.getLong("t1"), t2);
            if (s == null) return;
            Context app = c.getApplicationContext();
            synchronized (LOCK) {
                java.util.List<WatchSync.Sample> all = readSamples(app);
                all.add(s);
                StringBuilder b = new StringBuilder();
                for (WatchSync.Sample x : WatchSync.keep(all, t2, 12)) b.append(x.text()).append(';');
                app.getSharedPreferences(CLOCK_PREFS, Context.MODE_PRIVATE).edit().putString("samples", b.toString()).commit();
            }
            cachedAt = 0;
        } catch (Exception ignored) { /* not ours */ }
    }

    // ---------------------------------------------------------------- the sets, until the phone saves them (rule 2)

    private static final String SETS_PREFS = "pt_sets_sent";

    private static java.util.List<WatchSync.Sent> readSent(Context app) {
        java.util.List<WatchSync.Sent> out = new java.util.ArrayList<>();
        try {
            JSONArray a = new JSONArray(app.getSharedPreferences(SETS_PREFS, Context.MODE_PRIVATE).getString("sent", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                WatchSync.Sent s = new WatchSync.Sent(o.getString("id"), o.getString("date"), o.getString("exerciseId"), o.getInt("setNumber"),
                        o.optBoolean("warmup"), o.getString("json"), o.getLong("lastTryAt"));
                s.tries = o.optInt("tries", 1);
                out.add(s);
            }
        } catch (Exception ignored) { /* nothing kept */ }
        return out;
    }

    private static void writeSent(Context app, java.util.List<WatchSync.Sent> sent) {
        JSONArray a = new JSONArray();
        try {
            for (WatchSync.Sent s : sent) {
                a.put(new JSONObject().put("id", s.id).put("date", s.date).put("exerciseId", s.exerciseId).put("setNumber", s.setNumber)
                        .put("warmup", s.warmup).put("json", s.json).put("lastTryAt", s.lastTryAt).put("tries", s.tries));
            }
        } catch (Exception ignored) { /* our own objects */ }
        app.getSharedPreferences(SETS_PREFS, Context.MODE_PRIVATE).edit().putString("sent", a.toString()).commit();
    }

    /**
     * A set, a build-up row or an Undo for the phone: sent like any event, and kept as pending until the phone's today says
     * it is done. Returns what send returns.
     */
    static boolean sendSet(Context c, JSONObject set) { return send(c, set, true); }

    /** Sets of a lift on a day that the phone's count does not hold yet (WatchSync.uncounted). Read under LOCK. */
    static int uncounted(Context c, String date, String exerciseId) {
        Context app = c.getApplicationContext();
        synchronized (LOCK) {
            String raw = app.getSharedPreferences(SETS_PREFS, Context.MODE_PRIVATE).getString("sent", "[]");
            // Asked for every lift on every redraw: read out of storage only when it has changed.
            if (!raw.equals(countedFrom)) { counted = readSent(app); countedFrom = raw; }
            return WatchSync.uncounted(counted, date, exerciseId, WatchSync.stampOf(TodayStore.rawFor(app, date)));
        }
    }
    private static String countedFrom;
    private static java.util.List<WatchSync.Sent> counted = new java.util.ArrayList<>();

    /**
     * THE PHONE'S TODAY, what it says of the watch's sets: those it names as saved (or, an older phone, covers by its
     * count) stop waiting. Returns them. Called by TodayStore.save under LOCK, with the count they are now part of.
     */
    static java.util.List<WatchSync.Sent> confirm(Context c, String todayJson) {
        Context app = c.getApplicationContext();
        try {
            JSONObject o = new JSONObject(todayJson);
            java.util.Set<String> acked = new java.util.HashSet<>();
            JSONArray a = o.optJSONArray("acked");
            if (a != null) for (int i = 0; i < a.length(); i++) acked.add(a.optString(i));
            java.util.Map<String, Integer> done = new java.util.HashMap<>();
            java.util.Set<String> warm = new java.util.HashSet<>();
            JSONArray ex = o.optJSONArray("exercises");
            if (ex != null) for (int i = 0; i < ex.length(); i++) {
                JSONObject x = ex.getJSONObject(i);
                done.put(x.optString("id"), x.optInt("done", 0));
                JSONArray w = x.optJSONArray("warmups");
                if (w != null) for (int j = 0; j < w.length(); j++) { JSONObject r = w.getJSONObject(j); if (r.optBoolean("done")) warm.add(x.optString("id") + ":" + r.optInt("n")); }
            }
            synchronized (LOCK) {
                java.util.List<WatchSync.Sent> sent = readSent(app);
                java.util.List<WatchSync.Sent> left = WatchSync.confirm(sent, acked, done, warm, o.optString("date", ""), WatchSync.stampOf(todayJson), o.optInt("acks", 0) > 0);
                java.util.Set<String> still = new java.util.HashSet<>();
                for (WatchSync.Sent s : left) still.add(s.id);
                java.util.List<WatchSync.Sent> landed = new java.util.ArrayList<>();
                for (WatchSync.Sent s : sent) if (!still.contains(s.id)) landed.add(s);
                writeSent(app, WatchSync.keepSent(left, System.currentTimeMillis()));
                return landed;
            }
        } catch (Exception ignored) { return new java.util.ArrayList<>(); /* not a today we can read */ }
    }

    /** After the phone's today is kept: the sets that have waited long enough are sent again under their own ids. */
    static void afterToday(Context c, String todayJson) {
        Context app = c.getApplicationContext();
        try {
            java.util.List<WatchSync.Sent> again;
            synchronized (LOCK) {
                java.util.List<WatchSync.Sent> left = readSent(app);
                again = WatchSync.due(left, TodayStore.dateOf(todayJson), System.currentTimeMillis());
                writeSent(app, left);
            }
            for (WatchSync.Sent s : again) send(app, new JSONObject(s.json));
        } catch (Exception ignored) { /* our own objects */ }
    }

    /** "Saving 2 sets on your phone", or after a while to open the app; "" when nothing waits. */
    static String pendingLine(Context c, String today) {
        Context app = c.getApplicationContext();
        String told = account(app).tag;
        synchronized (LOCK) { return WatchSync.pendingLine(readSent(app), today, System.currentTimeMillis(), told); }
    }

    /** ...and of every day: what End says while the phone has not saved them all. */
    static String pendingLine(Context c) { return pendingLine(c, null); }

    /** When a timer command was last dropped as too old (M1), for the screen to say so once; 0 if never. */
    static long timerDropped(Context c) { return prefs(c.getApplicationContext()).getLong("timerDropped", 0); }

    /** Whether the command last dropped was a Start (its own words: "didn't start", else "didn't reach your phone in time"). */
    static boolean timerDroppedStart(Context c) { return prefs(c.getApplicationContext()).getBoolean("timerDroppedStart", true); }

    static int waiting(Context c) { synchronized (LOCK) { return read(c.getApplicationContext()).length(); } }

    private static JSONArray read(Context c) {
        try { return new JSONArray(prefs(c).getString("box", "[]")); } catch (Exception e) { return new JSONArray(); }
    }
    private static void write(Context c, JSONArray box) { prefs(c).edit().putString("box", box.toString()).commit(); }
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
}
