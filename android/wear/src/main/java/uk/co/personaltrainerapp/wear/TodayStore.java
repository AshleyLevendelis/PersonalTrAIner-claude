package uk.co.personaltrainerapp.wear;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * TODAY'S SESSION AS THE PHONE LAST SENT IT, kept on the watch, plus the sets ticked on the watch since. The phone's
 * numbers always win (decision 3 of docs/plans/watch-app.md): the watch shows the phone's prescription and only ticks
 * it; a different weight is changed on the phone. A session for another date is never shown.
 */
final class TodayStore {
    private TodayStore() {}
    private static final String PREFS = "pt_today";

    static final class Exercise {
        String id;
        String name;
        int sets;
        String reps;      // "10", "8-12", "30s"
        String load;      // "100 kg", "20 kg per hand", "BW", "" (none)
        int restSeconds;
        int phoneDone;    // sets done as the phone last saw them
        double kg = -1;   // the planned weight as a number (the "100" of "100 kg"); -1: no weight to change (BW, none)
        double step = 2.5; // the implement's notch, from the phone (2.5 a bar or a stack, 2 a dumbbell)
        int nextReps = -1;   // the phone's next set, when this is the exercise it is on: the reps its Log set would save
        double nextKg = Double.NaN; // ...and the weight; NaN: the plan's
        /** The set before was changed on the watch and the carry setting is off: this set opens on the plan's numbers. */
        boolean planOnly;
        /**
         * "Choose by feel" on a lift whose kit takes a weight (his watch report, 29 Nov 2026: a Dumbbell Woodchop had no
         * way to set one). The weight starts empty ("—", kg 0) or at the phone's next set; − / + and the bezel set it,
         * and it is sent only once he has set one. `feel` is the plan's own words for the announcement.
         */
        boolean byFeel;
        /** A hold done each side (a side plank): the watch runs it side by side (his live session 4 Dec 2026). */
        boolean perSide;
        String feel = "";
        /** The phone asks "How did that feel?" once this lift's sets are done (a loaded lift with a number, not a deload or testing week): W-C 6. */
        boolean askEffort;
        /** The answer the phone holds for it ("" for none): the watch's own that differs has not landed (M5). */
        String felt = "";
        /**
         * THE BUILD-UP (his gym report, 1 Dec 2026): each row's reps and weight (NaN: no weight), how many the phone has
         * logged, and the rest after the last one in seconds. Empty when the phone draws no build-up.
         */
        int[] warmReps = new int[0];
        double[] warmKg = new double[0];
        /** Each row's own number (its phone tick is "Warm-up n") and whether the phone has saved it (the lead's review S1). */
        int[] warmN = new int[0];
        boolean[] warmSaved = new boolean[0];
        int warmPhoneDone;
        int warmRest;
        /** Set 1's weight as he has said it on the phone (typed or logged), else NaN (the lead's review M1). */
        double set1Kg = Double.NaN;
    }

    /** The day's planned cardio session, run on the wrist (IntervalFlow) and logged under `activity`, the plan's name. */
    static final class Cardio {
        String activity;  // exactly what the phone logs it under, so the day reads done
        String name;      // "Assault Bike Rounds"
        String effort;    // "Hard", or "" for none
        String line;      // "4 × 3 min hard · 1 min rest"
        int minutes;
        int rounds;       // 0: a steady session of `minutes`
        int workSeconds;
        int restSeconds;
        boolean onFoot;   // steps and distance (the phone's tracksSteps)
    }

    static final class Session {
        String date;
        String title;
        int estimatedMax; // 0: no zones
        final List<Exercise> exercises = new ArrayList<>();
        Cardio cardio;    // null: no cardio planned
        String nowId;     // the exercise the phone is on, or null
    }

    static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }

    /**
     * A NEW SESSION FROM THE PHONE IS THE TRUTH (27 Nov 2026, his gym report: "the watch and phone disagree"). The watch's
     * own moves for today ("Next exercise", a pick from "All exercises", a changed reps or weight) are cleared, so it
     * follows the phone's exercise and next set; a set he logs on the watch reaches the phone and comes back in the next
     * one. The sets ticked on the watch and an Undo held down are kept (LiftFlow.doneCount).
     */
    static void save(Context c, String json) {
        SharedPreferences.Editor e = prefs(c).edit().putString("json", json);
        String day = today();
        for (String k : prefs(c).getAll().keySet()) {
            if (k.equals("chosen:" + day) || k.startsWith("skip:" + day + ":") || k.startsWith("reps:" + day + ":") || k.startsWith("kg:" + day + ":")) e.remove(k);
        }
        e.apply();
    }

    /** Everything the watch kept for him: the plan, the week ahead, his maximum, his choices and ticks. */
    static void clearAll(Context c) { prefs(c).edit().clear().commit(); }

    /** The phone says today's weights session is finished (its payload for today carries "finished"). */
    static boolean finishedToday(String json) {
        try { JSONObject o = new JSONObject(json); return today().equals(o.optString("date")) && o.optBoolean("finished", false); }
        catch (Exception e) { return false; }
    }

    /** The exercise the phone is on today, or null. */
    static String nowId(Context c) { Session s = read(c); return s == null ? null : s.nowId; }

    /** The reps a set of this exercise is offered at: the phone's next set where it is on it, else the plan's first. */
    static int plannedReps(Exercise x) { return LiftFlow.nextReps(x); }

    /**
     * ...and the weight: the phone's next set's, else (no working set logged yet) Set 1 as he typed it on the phone,
     * else the plan's. While warm-ups are open the phone's next set is a warm-up and names no weight, so the watch's
     * Set 1 and rest screens read the phone's Set 1 row, never the plan's figure (the lead's review).
     */
    static double plannedKg(Exercise x) {
        if (x.kg < 0 || x.planOnly) return x.kg;
        if (!Double.isNaN(x.nextKg)) return x.nextKg;
        return x.phoneDone == 0 && !Double.isNaN(x.set1Kg) && x.set1Kg > 0 ? x.set1Kg : x.kg;
    }

    /** His estimated maximum for the zones, from the last thing the phone sent, whatever its date; 0 for none. */
    static int estimatedMax(Context c) {
        try {
            String raw = prefs(c).getString("json", null);
            return raw == null ? 0 : new JSONObject(raw).optInt("estimatedMax", 0);
        } catch (Exception e) { return 0; }
    }

    /**
     * The phone's session for a date: today's own (with today's exact weights) when the phone sent it today, else the
     * day out of the week ahead it sent with it ("days"), so the watch has the plan when the phone is in the locker.
     * 27 Nov 2026, the gym-floor review: it had only ever had a session once Exercise was opened that very day.
     */
    static JSONObject dayFor(JSONObject sent, String date) {
        if (date.equals(sent.optString("date"))) return sent;
        JSONArray days = sent.optJSONArray("days");
        if (days == null) return null;
        for (int i = 0; i < days.length(); i++) {
            JSONObject d = days.optJSONObject(i);
            if (d != null && date.equals(d.optString("date"))) return d;
        }
        return null;
    }

    /** Today's session, or null when the phone sent none for today. */
    static Session read(Context c) {
        try {
            String raw = prefs(c).getString("json", null);
            if (raw == null) return null;
            JSONObject sent = new JSONObject(raw);
            JSONObject o = dayFor(sent, today());
            if (o == null) return null;
            Session s = new Session();
            s.date = o.optString("date");
            s.title = o.optString("title", "Today's session");
            s.estimatedMax = o.optInt("estimatedMax", 0);
            JSONObject cj = o.optJSONObject("cardio");
            if (cj != null && cj.optInt("minutes", 0) > 0) {
                Cardio k = new Cardio();
                k.activity = cj.optString("activity");
                k.name = cj.optString("name", k.activity);
                k.effort = cj.isNull("effort") ? "" : cj.optString("effort", "");
                k.line = cj.optString("line", "");
                k.minutes = cj.optInt("minutes");
                k.rounds = Math.max(0, cj.optInt("rounds", 0));
                k.workSeconds = Math.max(0, cj.optInt("workSeconds", 0));
                k.restSeconds = Math.max(0, cj.optInt("restSeconds", 0));
                k.onFoot = cj.optBoolean("onFoot", false);
                if (!k.activity.isEmpty()) s.cardio = k;
            }
            // Only today's own entry carries it: a day out of the week ahead has no "now".
            JSONObject now = o == sent ? o.optJSONObject("now") : null;
            if (now != null && !now.optString("id").isEmpty()) s.nowId = now.optString("id");
            JSONArray arr = o.optJSONArray("exercises");
            if ((arr == null || arr.length() == 0) && s.cardio == null) return null;
            if (arr != null) for (int i = 0; i < arr.length(); i++) {
                JSONObject e = arr.getJSONObject(i);
                Exercise x = new Exercise();
                x.id = e.optString("id");
                x.name = e.optString("name");
                x.sets = Math.max(1, e.optInt("sets", 1));
                x.reps = e.optString("reps", "");
                x.load = e.optString("load", "");
                x.restSeconds = Math.max(0, e.optInt("restSeconds", 60));
                x.phoneDone = Math.max(0, e.optInt("done", 0));
                x.kg = e.has("kg") && !e.isNull("kg") ? e.optDouble("kg", -1) : -1;
                x.step = e.optDouble("step", 2.5);
                x.askEffort = e.optBoolean("askEffort", false);
                x.felt = e.optString("felt", "");
                if (x.kg < 0 && e.optBoolean("weighable", false)) { x.byFeel = true; x.feel = x.load; x.load = ""; x.kg = 0; }
                x.perSide = e.optBoolean("perSide", false);
                x.planOnly = prefs(c).getBoolean(planKey(x.id), false);
                JSONArray wu = e.optJSONArray("warmups");
                if (wu != null && wu.length() > 0) {
                    x.warmReps = new int[wu.length()];
                    x.warmKg = new double[wu.length()];
                    x.warmN = new int[wu.length()];
                    x.warmSaved = new boolean[wu.length()];
                    for (int k = 0; k < wu.length(); k++) {
                        JSONObject w = wu.getJSONObject(k);
                        x.warmReps[k] = Math.max(0, w.optInt("reps", 0));
                        x.warmKg[k] = w.has("kg") && !w.isNull("kg") ? w.optDouble("kg", Double.NaN) : Double.NaN;
                        x.warmN[k] = Math.max(1, w.optInt("n", k + 1));
                        x.warmSaved[k] = w.optBoolean("done", false);
                    }
                    x.warmPhoneDone = Math.max(0, e.optInt("warmupsDone", 0));
                    x.warmRest = Math.max(0, e.optInt("warmupRest", 0));
                    if (e.has("set1Kg") && !e.isNull("set1Kg")) x.set1Kg = e.optDouble("set1Kg", Double.NaN);
                }
                if (x.id.equals(s.nowId)) {
                    x.nextReps = now.optInt("reps", -1);
                    if (now.has("kg") && !now.isNull("kg")) x.nextKg = now.optDouble("kg", Double.NaN);
                }
                s.exercises.add(x);
            }
            return s;
        } catch (Exception e) {
            return null;
        }
    }

    /** Sets done: the more of the phone's count and the watch's own ticks today, held down after an Undo (LiftFlow). */
    static int done(Context c, Exercise x) {
        int cap = prefs(c).getInt(capKey(x), -1);
        // The phone has caught up with the Undo (its count is back at or under the cap): nothing left to hold down.
        if (cap >= 0 && x.phoneDone <= cap) { prefs(c).edit().remove(capKey(x)).apply(); cap = -1; }
        return LiftFlow.doneCount(x.phoneDone, prefs(c).getInt(watchKey(x), 0), cap, x.sets);
    }

    static void tick(Context c, Exercise x) {
        int n = done(c, x) + 1;
        SharedPreferences.Editor e = prefs(c).edit().putInt(watchKey(x), n);
        if (prefs(c).contains(capKey(x))) e.putInt(capKey(x), n);
        e.apply();
    }

    /** Undo the last set logged on the watch: one fewer, held there until the phone has deleted it too. */
    static void untick(Context c, Exercise x) {
        int n = Math.max(0, done(c, x) - 1);
        prefs(c).edit().putInt(watchKey(x), n).putInt(capKey(x), n).apply();
    }

    // ---------------------------------------------------------------- the phone's timer (1 Dec 2026)

    /** The phone's timer as it last sent it (watch-timer.ts). */
    static void saveTimer(Context c, String json) { prefs(c).edit().putString("timer", json).apply(); }

    /** The answer to "How did that feel?" sent from the watch for a lift today ("easy", "right", "hard"), or "" (W-C 6). */
    static String effort(Context c, String date, String id) { return prefs(c).getString("effort:" + date + ":" + id, ""); }

    static void saveEffort(Context c, String date, String id, String effort) { prefs(c).edit().putString("effort:" + date + ":" + id, effort).apply(); }

    /** The last dropped timer command the screen has said (M1). */
    static long timerDropShown(Context c) { return prefs(c).getLong("timerDropShown", 0); }

    static void timerDropShown(Context c, long at) { prefs(c).edit().putLong("timerDropShown", at).apply(); }

    /** Whether any timer note is kept at all (none after a wipe or a fresh install). */
    static boolean hasTimer(Context c) { return prefs(c).getString("timer", null) != null; }

    /** The last thing the phone said about a command that the watch has shown, so it is said once (the lead's W1, W2, W4). */
    static long timerSaidShown(Context c) { return prefs(c).getLong("timerSaid", 0); }

    static void timerSaid(Context c, long at) { prefs(c).edit().putLong("timerSaid", at).apply(); }

    /** The timer key last shown on the watch, kept on disk so a resume never brings it back (the lead's review N2). */
    static String timerSeen(Context c) { return prefs(c).getString("timerSeen", ""); }

    static void seeTimer(Context c, String key) { prefs(c).edit().putString("timerSeen", key).apply(); }

    /** ...read back; "off" (kind) when nothing runs, the note is unreadable, or none came. */
    static PhoneTimer.State readTimer(Context c) {
        PhoneTimer.State s = new PhoneTimer.State();
        try {
            String raw = prefs(c).getString("timer", null);
            if (raw == null) return s;
            JSONObject o = new JSONObject(raw);
            String kind = o.optString("kind", "off");
            if (!kind.equals("round") && !kind.equals("countdown") && !kind.equals("stopwatch") && !kind.equals("lap")) return s;
            s.running = o.optBoolean("running", false) && !o.isNull("startedAt") && o.optLong("startedAt", 0) > 0;
            s.startedAt = o.optLong("startedAt", 0);
            s.elapsedMs = Math.max(0, o.optLong("elapsedMs", 0));
            s.done = o.optBoolean("done", false);
            s.countdownMs = Math.max(0, o.optLong("countdownMs", 0));
            s.name = o.optString("name", "");
            s.sentAt = o.optLong("at", 0);
            s.changedAt = o.optLong("changedAt", 0);
            s.endedAt = o.optLong("endedAt", 0);
            s.local = o.optBoolean("watch", false);
            JSONObject said = o.optJSONObject("said");
            if (said != null) { s.said = said.optString("text", ""); s.saidAt = said.optLong("at", 0); }
            // ANOTHER PERSON'S TIMER, OR ANOTHER DAY'S, IS NEVER SHOWN (the lead's review N2, N5): the note names the
            // account it was sent for, and a timer whose own start or last change was on another day is one left behind.
            String tag = PhoneLink.account(c).tag;
            // ...and the watch's own timer (WatchClock) is its account's, or, with nobody signed in on the phone yet, the
            // watch's: a timer started on the wrist always shows on the wrist.
            boolean ours = tag != null ? tag.equals(o.optString("account", "")) : s.local && o.optString("account", "").isEmpty();
            if (!ours) return new PhoneTimer.State();
            if (!PhoneTimer.fresh(s, System.currentTimeMillis(), java.util.TimeZone.getDefault())) return s;
            JSONObject r = o.optJSONObject("round");
            if (r != null) {
                s.rounds = Math.max(0, r.optInt("rounds", 0));
                s.work = Math.max(0, r.optInt("workSeconds", 0));
                s.rest = Math.max(0, r.optInt("restSeconds", 0));
                s.leadIn = Math.max(0, r.optInt("leadInSeconds", 0));
                s.carried = Math.max(0, r.optInt("carriedRounds", 0));
                s.emom = r.optBoolean("emom", false);
            }
            if (kind.equals("round") && (s.rounds <= 0 || s.work <= 0)) return s;
            if (kind.equals("countdown") && s.countdownMs <= 0) return s;
            s.kind = kind;
        } catch (Exception ignored) { /* an unreadable note shows nothing */ }
        return s;
    }

    /**
     * A NOTE FROM THE PHONE, kept (TodayListenerService): as sent, unless the watch is running its own timer and the
     * phone's note does not take over (WatchClock.phoneWins), when only the phone's presets are taken from it.
     */
    static void savePhoneTimer(Context c, String json) {
        // When the phone's last round CHANGES, noted on the watch's clock (lastRound compares it with the watch's own).
        try {
            JSONObject was = new JSONObject(prefs(c).getString("timer", "{}")).optJSONObject("presets");
            JSONObject now = new JSONObject(json).optJSONObject("presets");
            String a = was == null || was.optJSONObject("setup") == null ? "" : was.optJSONObject("setup").toString();
            String b = now == null || now.optJSONObject("setup") == null ? "" : now.optJSONObject("setup").toString();
            if (!b.isEmpty() && !a.equals(b)) prefs(c).edit().putLong("phoneSetupAt", System.currentTimeMillis()).apply();
        } catch (Exception ignored) { /* not a note of ours */ }
        PhoneTimer.State mine = readTimer(c);
        if (mine.local && PhoneTimer.live(mine)) {
            prefs(c).edit().putString("timer", json).commit();
            PhoneTimer.State theirs = readTimer(c);
            if (!WatchClock.phoneWins(mine, theirs)) {
                try {
                    JSONObject presets = new JSONObject(json).optJSONObject("presets");
                    saveLocalTimer(c, mine, presets);
                } catch (Exception e) { saveLocalTimer(c, mine, null); }
            }
            return;
        }
        saveTimer(c, json);
    }

    /** The watch's own timer (WatchClock), written as the phone's note is, marked "watch"; null clears it. */
    static void saveLocalTimer(Context c, PhoneTimer.State t) {
        JSONObject presets = null;
        try { presets = new JSONObject(prefs(c).getString("timer", "{}")).optJSONObject("presets"); } catch (Exception ignored) { /* none */ }
        saveLocalTimer(c, t, presets);
    }

    private static void saveLocalTimer(Context c, PhoneTimer.State t, JSONObject presets) {
        try {
            JSONObject o = new JSONObject();
            o.put("v", 1);
            o.put("account", PhoneLink.account(c).tag == null ? "" : PhoneLink.account(c).tag);
            o.put("at", System.currentTimeMillis());
            if (presets != null) o.put("presets", presets);
            if (t == null || !PhoneTimer.live(t)) { o.put("kind", "off"); prefs(c).edit().putString("timer", o.toString()).commit(); return; }
            o.put("kind", t.kind);
            o.put("watch", true);
            o.put("running", t.running);
            if (t.running) o.put("startedAt", t.startedAt); else o.put("startedAt", JSONObject.NULL);
            o.put("elapsedMs", t.elapsedMs);
            o.put("changedAt", t.changedAt);
            o.put("name", t.name);
            if ("round".equals(t.kind)) o.put("round", new JSONObject().put("rounds", t.rounds).put("workSeconds", t.work)
                    .put("restSeconds", t.rest).put("leadInSeconds", t.leadIn).put("carriedRounds", 0).put("emom", t.emom));
            if ("countdown".equals(t.kind)) o.put("countdownMs", t.countdownMs);
            prefs(c).edit().putString("timer", o.toString()).commit();
        } catch (Exception ignored) { /* our own object */ }
    }

    /** The last round started on the watch {rounds, work, rest}, and when (0: none). */
    static void watchRound(Context c, int rounds, int work, int rest) {
        prefs(c).edit().putString("watchRound", rounds + "," + work + "," + rest).putLong("watchRoundAt", System.currentTimeMillis()).apply();
    }

    /**
     * THE LAST ROUND FOR T1's "Last:" LINE AND START: what he actually used last, the watch's own start when it is newer
     * than the phone's last note, else the phone's last round (timerSetup). {rounds, work, rest}; rounds 0: none.
     */
    static int[] lastRound(Context c) {
        int[] phone = timerSetup(c);
        long phoneAt = prefs(c).getLong("phoneSetupAt", 0);
        String mine = prefs(c).getString("watchRound", null);
        long mineAt = prefs(c).getLong("watchRoundAt", 0);
        if (mine != null && (phone[0] <= 0 || mineAt >= phoneAt)) {
            String[] p = mine.split(",");
            try { return new int[] { Integer.parseInt(p[0]), Integer.parseInt(p[1]), Integer.parseInt(p[2]) }; } catch (Exception ignored) { /* fall through */ }
        }
        return new int[] { phone[0], phone[1], phone[2] };
    }

    /** The phone's round setups the watch can start ({key, label, line}), from the timer note (watch-timer-control.ts). */
    static java.util.List<String[]> timerRounds(Context c) {
        java.util.List<String[]> out = new java.util.ArrayList<>();
        try {
            JSONObject p = new JSONObject(prefs(c).getString("timer", "{}")).optJSONObject("presets");
            JSONArray r = p == null ? null : p.optJSONArray("rounds");
            if (r != null) for (int i = 0; i < r.length(); i++) {
                JSONObject o = r.getJSONObject(i);
                if (!o.optString("key").isEmpty()) out.add(new String[] { o.optString("key"), o.optString("label"), o.optString("line") });
            }
        } catch (Exception ignored) { /* none offered */ }
        return out;
    }

    /**
     * The round setup screen's starting point and the phone's own timer settings, from the timer note's presets:
     * {rounds, work s, rest s, countdown s, sound 1/0}. No note: rounds 0 (RoundSetup's Boxing default); a countdown or
     * sound the phone did not send is -1, and is not said (never an invented "10s countdown · Sound on").
     */
    static int[] timerSetup(Context c) {
        int[] out = { 0, 0, 0, -1, -1 };
        try {
            JSONObject p = new JSONObject(prefs(c).getString("timer", "{}")).optJSONObject("presets");
            JSONObject s = p == null ? null : p.optJSONObject("setup");
            if (s != null) { out[0] = s.optInt("rounds"); out[1] = s.optInt("workSeconds"); out[2] = s.optInt("restSeconds"); }
            if (p != null && p.has("countdownSeconds")) out[3] = Math.max(0, p.optInt("countdownSeconds", 0));
            if (p != null && p.has("sound")) out[4] = p.optBoolean("sound", true) ? 1 : 0;
        } catch (Exception ignored) { /* the defaults */ }
        return out;
    }

    /** ...and the countdown lengths, in minutes. */
    static int[] timerMinutes(Context c) {
        try {
            JSONObject p = new JSONObject(prefs(c).getString("timer", "{}")).optJSONObject("presets");
            JSONArray m = p == null ? null : p.optJSONArray("countdownMinutes");
            if (m == null) return new int[0];
            int[] out = new int[m.length()];
            for (int i = 0; i < out.length; i++) out[i] = m.optInt(i);
            return out;
        } catch (Exception e) { return new int[0]; }
    }

    // ---------------------------------------------------------------- the build-up (1 Dec 2026)

    /** Build-up row n of x sent from the watch today (by number; the phone's saved rows come in x.warmSaved). */
    static boolean warmTicked(Context c, Exercise x, int n) {
        return ("," + prefs(c).getString(warmKey(x), "") + ",").contains("," + n + ",");
    }

    /** Build-up row n sent with no weight, waiting for one on the phone (never counted done here). */
    static boolean warmWaiting(Context c, Exercise x, int n) {
        return ("," + prefs(c).getString("wwait:" + today() + ":" + x.id, "") + ",").contains("," + n + ",");
    }

    static void waitWarm(Context c, Exercise x, int n) {
        if (warmWaiting(c, x, n)) return;
        String k = "wwait:" + today() + ":" + x.id, was = prefs(c).getString(k, "");
        prefs(c).edit().putString(k, was.isEmpty() ? String.valueOf(n) : was + "," + n).apply();
    }

    static void tickWarm(Context c, Exercise x, int n) {
        if (warmTicked(c, x, n)) return;
        String was = prefs(c).getString(warmKey(x), "");
        prefs(c).edit().putString(warmKey(x), was.isEmpty() ? String.valueOf(n) : was + "," + n).apply();
    }

    /** "Skip warm-ups": kept on the watch only (the phone keeps the rows open, as it does when Set 1 is logged first). */
    static boolean warmSkipped(Context c, Exercise x) { return prefs(c).getBoolean(warmSkipKey(x), false); }

    static void skipWarm(Context c, Exercise x) { prefs(c).edit().putBoolean(warmSkipKey(x), true).apply(); }

    private static String warmKey(Exercise x) { return "wsent:" + today() + ":" + x.id; }

    // Not cleared when the phone sends again (save): his skip stands until Set 1, after which the build-up never returns.
    private static String warmSkipKey(Exercise x) { return "wskip:" + today() + ":" + x.id; }

    /** The exercise picked from "All exercises", today; picking one he had moved on from brings it back. */
    static String chosen(Context c) { return prefs(c).getString("chosen:" + today(), null); }

    static void chooseNone(Context c) { prefs(c).edit().remove("chosen:" + today()).apply(); }

    static void choose(Context c, Exercise x) {
        prefs(c).edit().putString("chosen:" + today(), x.id).remove(skipKey(x)).apply();
    }

    /** The reps and weight he set for this exercise today (carried to its next sets), or the plan's when unchanged. */
    static int reps(Context c, Exercise x) { return prefs(c).getInt("reps:" + today() + ":" + x.id, plannedReps(x)); }

    static double kg(Context c, Exercise x) {
        String v = prefs(c).getString("kg:" + today() + ":" + x.id, null);
        return v == null ? plannedKg(x) : Double.parseDouble(v);
    }

    static void setReps(Context c, Exercise x, int reps) { prefs(c).edit().putInt("reps:" + today() + ":" + x.id, reps).apply(); }

    static void setKg(Context c, Exercise x, double kg) { prefs(c).edit().putString("kg:" + today() + ":" + x.id, LiftFlow.kgText(kg)).apply(); }

    private static String capKey(Exercise x) { return "cap:" + today() + ":" + x.id; }

    /**
     * "Next exercise" moved on from this one today with sets left (his 27 Nov 2026 flow: "Log set, Next set, Start rest
     * timer, Next exercise"). Kept on the watch only: nothing is sent, so the phone's list keeps those sets open and
     * they can still be done there. Today only.
     */
    static boolean skipped(Context c, Exercise x) { return prefs(c).getBoolean(skipKey(x), false); }

    static void skip(Context c, Exercise x) { prefs(c).edit().putBoolean(skipKey(x), true).apply(); }

    private static String watchKey(Exercise x) { return "done:" + today() + ":" + x.id; }

    private static String skipKey(Exercise x) { return "skip:" + today() + ":" + x.id; }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    // ---------------------------------------------------------------- the redesign (28 Nov 2026): what the watch logged

    /** Sets logged on this watch today for x (the phone may hold more, logged on the phone). */
    static int watchDone(Context c, Exercise x) { return prefs(c).getInt(watchKey(x), 0); }

    /**
     * A set logged on the watch: kept for the "Set 1: 47.5 kg × 9" line and the summary's kilograms, and, with the carry
     * setting off (LiftFlow.CARRY_CHANGED_SET_TO_NEXT_SET), a changed set's numbers go back to the plan for the next set.
     */
    static void recordSet(Context c, Exercise x, double kg, int reps, boolean changed) {
        String vols = prefs(c).getString(volKey(x), "");
        double v = x.kg >= 0 ? Math.max(0, kg) * Math.max(0, reps) : 0;
        SharedPreferences.Editor e = prefs(c).edit()
                .putString(volKey(x), vols.isEmpty() ? String.valueOf(v) : vols + "," + v)
                .putString(lastKey(x), kg + "|" + reps);
        if (!LiftFlow.carryChange()) {
            e.remove("reps:" + today() + ":" + x.id).remove("kg:" + today() + ":" + x.id);
            if (changed) e.putBoolean(planKey(x.id), true); else e.remove(planKey(x.id));
        }
        e.apply();
        x.planOnly = !LiftFlow.carryChange() && changed;
    }

    /** An Undo: the last set's kilograms come off the summary again. */
    static void unrecordSet(Context c, Exercise x) {
        String vols = prefs(c).getString(volKey(x), "");
        int cut = vols.lastIndexOf(',');
        prefs(c).edit().putString(volKey(x), cut < 0 ? "" : vols.substring(0, cut)).remove(lastKey(x)).apply();
    }

    /** The last set logged on the watch for x today: {kg, reps}, or null. */
    static double[] lastSet(Context c, Exercise x) {
        String v = prefs(c).getString(lastKey(x), null);
        if (v == null) return null;
        try { String[] p = v.split("\\|"); return new double[] { Double.parseDouble(p[0]), Double.parseDouble(p[1]) }; }
        catch (Exception e) { return null; }
    }

    /**
     * Kilograms lifted today: the sets logged on the watch at what he did, and any the phone logged beyond them at the
     * plan's numbers (the phone does not send its own back).
     */
    static double lifted(Context c, Session s) {
        double total = 0;
        if (s == null) return 0;
        for (Exercise x : s.exercises) {
            if (x.kg < 0) continue;
            int mine = 0;
            for (String v : prefs(c).getString(volKey(x), "").split(",")) {
                if (v.isEmpty()) continue;
                try { total += Double.parseDouble(v); mine++; } catch (Exception ignored) { /* our own number */ }
            }
            int rest = Math.max(0, done(c, x) - mine);
            total += rest * x.kg * LiftFlow.plannedReps(x.reps);
        }
        return total;
    }

    private static String volKey(Exercise x) { return "vol:" + today() + ":" + x.id; }

    private static String lastKey(Exercise x) { return "last:" + today() + ":" + x.id; }

    private static String planKey(String id) { return "plan:" + today() + ":" + id; }
}
