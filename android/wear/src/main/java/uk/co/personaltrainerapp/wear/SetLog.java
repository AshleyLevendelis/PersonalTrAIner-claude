package uk.co.personaltrainerapp.wear;

import android.content.Context;

import org.json.JSONObject;

import java.util.UUID;

/**
 * A SET LOGGED, UNDONE OR WARMED UP ON THE WATCH: what is kept here and what goes to the phone (taken out of the screen on
 * 23 Dec 2026, so the check that joins the watch to the whole phone app runs this and never a copy of it).
 *
 * WHAT HE SAW GOES WITH THE SET ("saw"): the weight and reps on the screen he tapped. The phone saves those, not a number of
 * its own he was never shown: with the phone away, or a set taken back, the two had drifted (a set done at 40 kg was saved
 * at 42.5). "reps" and "kg" stay for a number he CHANGED, which is also what an older phone reads.
 */
final class SetLog {
    private SetLog() {}

    /** Logs x's next working set at `kg` (0 with no weight) and `reps`, as shown. False, nothing kept: nobody signed in. */
    static boolean set(Context c, TodayStore.Session s, TodayStore.Exercise x, double kg, int reps) {
        int number = TodayStore.done(c, x) + 1;
        boolean sendReps = x.planOnly || reps != TodayStore.plannedReps(x);
        boolean sendKg = LiftFlow.sendsKg(x.kg >= 0, x.byFeel, x.planOnly, kg, TodayStore.plannedKg(x));
        boolean changed = reps != TodayStore.plannedReps(x) || (x.kg >= 0 && kg != TodayStore.plannedKg(x));
        String id = UUID.randomUUID().toString();
        try {
            JSONObject e = of("set", s, x, number).put("id", id);
            JSONObject saw = new JSONObject().put("reps", reps);
            if (x.kg >= 0 && !(x.byFeel && kg <= 0)) saw.put("kg", kg);
            else if (x.kg < 0 && !Double.isNaN(x.added)) saw.put("added", x.added); // the belt's, which the watch shows and does not change
            e.put("saw", saw);
            // WHERE HE CHANGED IT (his "Adjust reps and weight"), or where this set went back to the plan after a changed one.
            if (sendReps) e.put("reps", reps);
            if (sendKg) e.put("kg", kg);
            // THE REST IT STARTS, ON THE PHONE'S CLOCK (10 Dec 2026): the phone's rest for this set ends when the
            // watch's does, however late the phone saves it, so the two never read seconds apart.
            if (x.restSeconds > 0) e.put("restEndsAt", PhoneLink.phoneNow(c) + x.restSeconds * 1000L).put("restMs", x.restSeconds * 1000L);
            if (!PhoneLink.sendSet(c, e)) return false;
        } catch (Exception impossible) { return false; }
        TodayStore.recordSet(c, x, id, number, x.kg >= 0 ? kg : 0, reps, changed);
        return true;
    }

    /**
     * Takes back x's last set: one fewer here at once, and the phone takes it off its list (or out of the queue if it never
     * got there). The set is NAMED where it is this watch's own, since the phone may have put it on another row.
     */
    static void undo(Context c, TodayStore.Session s, TodayStore.Exercise x) {
        int number = TodayStore.done(c, x);
        TodayStore.Logged last = TodayStore.setBefore(c, x, number + 1);
        if (last != null) TodayStore.unrecordSet(c, x);
        try {
            JSONObject e = of("set-undo", s, x, number);
            if (last != null) e.put("undoes", last.id);
            PhoneLink.sendSet(c, e);
        } catch (Exception ignored) { /* our own object */ }
        TodayStore.choose(c, x);
    }

    /**
     * Build-up row n, sent as a "set" with "warmup": true, so the phone presses that row's own tick and stores it as a
     * warm-up. A row with no weight waits for one on the phone (the lead's review N3): true, and it is moved past here,
     * never counted done until the phone has saved it.
     */
    static boolean warmUp(Context c, TodayStore.Session s, TodayStore.Exercise x, int n) {
        boolean waits = LiftFlow.warmupByFeel(x, n);
        try {
            JSONObject saw = new JSONObject().put("reps", LiftFlow.warmupReps(x, n));
            if (LiftFlow.warmupKg(x, n) >= 0) saw.put("kg", LiftFlow.warmupKg(x, n));
            if (!PhoneLink.sendSet(c, of("set", s, x, n).put("warmup", true).put("saw", saw))) return false;
        } catch (Exception impossible) { return false; }
        if (waits) TodayStore.waitWarm(c, x, n); else TodayStore.tickWarm(c, x, n);
        return waits;
    }

    private static JSONObject of(String type, TodayStore.Session s, TodayStore.Exercise x, int number) throws org.json.JSONException {
        return new JSONObject().put("type", type).put("date", s.date).put("exerciseId", x.id).put("name", x.name).put("setNumber", number).put("at", System.currentTimeMillis());
    }
}
