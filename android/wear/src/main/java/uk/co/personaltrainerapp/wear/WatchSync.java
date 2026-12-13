package uk.co.personaltrainerapp.wear;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;

/**
 * THE PHONE IS THE SESSION; THE WATCH IS ITS REMOTE (his report of 10 Dec 2026, six ways the two disagreed, and the
 * lead's ruling: every change is one message, acknowledged and never applied twice; both sides read time from one
 * shared start plus an offset, never from counting ticks; the two clocks' difference measured, not assumed).
 *
 * Three rules, plain Java with no Android in it, so scripts/test-watch-sync compiles and runs this file with the JDK:
 *
 *  1. THE CLOCK DIFFERENCE, MEASURED BY A ROUND TRIP. The watch sends "ping" at t0 on its clock; the phone answers at
 *     once, natively, with t1 on its clock; the reply lands at t2. The phone's clock minus the watch's is
 *     t1 - (t0 + t2) / 2, wrong by at most half the round trip. This answers the reason the old one-way correction was
 *     taken out (the lead's review N4, PhoneTimer.elapsed): a one-way note cannot tell a late delivery from a clock
 *     difference, a round trip can, because the delay is in it. The sample with the shortest round trip in the last
 *     half hour is the one used; with none, no correction (the old behaviour).
 *  2. A SET IS PENDING UNTIL THE PHONE SAYS IT SAVED IT. Each set keeps the id it was sent with; the phone's today names
 *     the ids it has saved ("acked"), and its count of sets done covers the rest. A set still pending is sent again,
 *     under the SAME id (so the phone, which keeps every id it has taken, never applies it twice), at most every
 *     RESEND_AFTER_MS and MAX_TRIES times. The watch says how many are waiting.
 *  3. A COUNT REDRAWS ON ITS OWN SECOND, NOT ON A TICK THAT STARTED WHENEVER THE SCREEN DID. A 250 ms or 500 ms ticker
 *     at a random phase shows each second up to that late, and the phone's own tick at another random phase is late by
 *     a different amount: the two read a second apart while agreeing on the time. The next redraw is set for just after
 *     the moment the shown second changes, counted from the timer's own anchor.
 */
final class WatchSync {
    private WatchSync() {}

    // ------------------------------------------------------------------------------------------------ 1. the clocks

    /** A round trip longer than this says more about the link than the clocks, and is not used. */
    static final long MAX_RTT_MS = 4_000;
    /** How long a measurement is trusted (a watch's crystal drifts well under 0.1 s in this time). */
    static final long KEEP_MS = 30 * 60_000L;
    /** How often a running timer or workout asks again, and the least time between two asks. */
    static final long PING_EVERY_MS = 5 * 60_000L;
    static final long PING_GAP_MS = 15_000L;
    /** A difference larger than this is not a clock difference between a paired phone and watch: never applied. */
    static final long MAX_OFFSET_MS = 10 * 60_000L;

    static final class Sample {
        final long offset;   // phone clock minus watch clock, ms
        final long rtt;      // the round trip, ms: the offset is right to within half of it
        final long at;       // when it was measured, watch clock
        Sample(long offset, long rtt, long at) { this.offset = offset; this.rtt = rtt; this.at = at; }
        String text() { return offset + "," + rtt + "," + at; }
        static Sample of(String s) {
            try { String[] p = s.split(","); return new Sample(Long.parseLong(p[0]), Long.parseLong(p[1]), Long.parseLong(p[2])); }
            catch (Exception e) { return null; }
        }
    }

    /** One round trip, or null when it cannot be read (out of order, too slow, or an impossible difference). */
    static Sample sample(long t0, long t1, long t2) {
        long rtt = t2 - t0;
        if (t0 <= 0 || t1 <= 0 || rtt < 0 || rtt > MAX_RTT_MS) return null;
        long offset = t1 - (t0 + t2) / 2;
        if (Math.abs(offset) > MAX_OFFSET_MS) return null;
        return new Sample(offset, rtt, t2);
    }

    /** The measurement to use now: the shortest round trip among those still fresh, else null. */
    static Sample best(Collection<Sample> samples, long now) {
        Sample best = null;
        for (Sample s : samples) {
            if (s == null || now - s.at > KEEP_MS || s.at - now > MAX_RTT_MS) continue;
            if (best == null || s.rtt < best.rtt || (s.rtt == best.rtt && s.at > best.at)) best = s;
        }
        return best;
    }

    /** The samples worth keeping: the fresh ones, newest last, at most `max`. */
    static List<Sample> keep(List<Sample> samples, long now, int max) {
        List<Sample> out = new ArrayList<>();
        for (Sample s : samples) if (s != null && now - s.at <= KEEP_MS) out.add(s);
        while (out.size() > max) out.remove(0);
        return out;
    }

    /** The phone's clock, read on the watch. With no measurement, the watch's own (the old behaviour). */
    static long phoneNow(long watchNow, Sample best) { return best == null ? watchNow : watchNow + best.offset; }

    /** A time on the phone's clock, on the watch's. */
    static long toWatch(long phoneMs, Sample best) { return best == null ? phoneMs : phoneMs - best.offset; }

    /** Whether to ask the phone again: never measured or the measurement is getting old, and not asked just now. */
    static boolean pingDue(Sample best, long lastPingAt, long now) {
        if (now - lastPingAt < PING_GAP_MS) return false;
        return best == null || now - best.at >= PING_EVERY_MS;
    }

    // ---------------------------------------------------------------------------------------------- 2. the sets

    /** A set sent to the phone and not yet confirmed saved there. */
    static final class Sent {
        final String id, date, exerciseId; final int setNumber; final boolean warmup; final String json;
        long lastTryAt; int tries;
        Sent(String id, String date, String exerciseId, int setNumber, boolean warmup, String json, long at) {
            this.id = id; this.date = date; this.exerciseId = exerciseId; this.setNumber = setNumber; this.warmup = warmup; this.json = json;
            this.lastTryAt = at; this.tries = 1;
        }
    }

    static final long RESEND_AFTER_MS = 60_000L;
    static final int MAX_TRIES = 20;

    /**
     * After the phone's today: every set it names as saved, and every working set its count of that day's sets already
     * covers, is confirmed. `phoneDone` maps an exercise id to the sets done on the phone (only for `phoneDate`); a
     * warm-up is confirmed only by its id or by `warmSaved` (exercise id + ":" + its number).
     */
    static List<Sent> confirm(List<Sent> sent, Collection<String> acked, Map<String, Integer> phoneDone, Collection<String> warmSaved, String phoneDate) {
        List<Sent> out = new ArrayList<>();
        for (Sent s : sent) {
            if (acked.contains(s.id)) continue;
            if (s.date.equals(phoneDate)) {
                if (s.warmup) { if (warmSaved.contains(s.exerciseId + ":" + s.setNumber)) continue; }
                else { Integer d = phoneDone.get(s.exerciseId); if (d != null && d >= s.setNumber) continue; }
            }
            out.add(s);
        }
        return out;
    }

    /** An undo on the watch: the set it takes back is no longer waiting to be saved (the undo goes on its own). */
    static List<Sent> undo(List<Sent> sent, String date, String exerciseId, int setNumber, boolean warmup) {
        List<Sent> out = new ArrayList<>();
        for (Sent s : sent) if (!(s.date.equals(date) && s.exerciseId.equals(exerciseId) && s.setNumber == setNumber && s.warmup == warmup)) out.add(s);
        return out;
    }

    /** The sets to send again now, each marked as tried. A set from an earlier day is dropped: its day has gone. */
    static List<Sent> due(List<Sent> sent, String today, long now) {
        List<Sent> out = new ArrayList<>();
        for (Sent s : sent) {
            if (!s.date.equals(today) || s.tries >= MAX_TRIES) continue;
            if (now - s.lastTryAt >= RESEND_AFTER_MS) { s.lastTryAt = now; s.tries++; out.add(s); }
        }
        return out;
    }

    /** Today's sets still waiting for the phone. */
    static int pending(List<Sent> sent, String today) {
        int n = 0;
        for (Sent s : sent) if (s.date.equals(today)) n++;
        return n;
    }

    /** What the watch says while sets wait: "Saving 1 set on your phone", then, once one has waited a while, to open it. */
    static String pendingLine(List<Sent> sent, String today, long now) {
        int n = pending(sent, today);
        if (n == 0) return "";
        long oldest = Long.MAX_VALUE;
        for (Sent s : sent) if (s.date.equals(today)) oldest = Math.min(oldest, firstAt(s));
        String sets = n == 1 ? "1 set" : n + " sets";
        return now - oldest >= RESEND_AFTER_MS ? sets + " waiting · open the app on your phone" : "Saving " + sets + " on your phone";
    }

    /** When a set was first sent: its last try, less the gaps of the tries after the first. */
    private static long firstAt(Sent s) { return s.lastTryAt - (long) (s.tries - 1) * RESEND_AFTER_MS; }

    // ------------------------------------------------------------------------------------ 2b. the phone's rest

    /**
     * The watch's rest, given the phone's (the phone is the session). `phoneEndWall` is the phone's rest end read onto
     * the watch's wall clock (0: no rest running there). Returns the watch's new rest end on its elapsed-realtime clock,
     * or -1 to leave the watch as it is:
     *  - only while a weights workout runs here, and only for a rest with a second or more left;
     *  - resting here: brought to the phone's end when the two are more than 300 ms apart;
     *  - not resting here: started, unless this phone rest was seen before (one the watch skipped is never restarted).
     */
    static long restFromPhone(long phoneEndWall, long nowWall, long nowER, long watchRestEndsER, boolean liftRunning, boolean seenBefore) {
        if (phoneEndWall <= 0 || !liftRunning) return -1;
        long left = phoneEndWall - nowWall;
        if (left < 1000) return -1;
        long end = nowER + left;
        if (watchRestEndsER > 0) return Math.abs(watchRestEndsER - end) > 300 ? end : -1;
        return seenBefore ? -1 : end;
    }

    // ------------------------------------------------------------------------------------ 2c. the phone's start

    /** How old a phone start may be and still be followed: a session left running since yesterday is not. */
    static final long FOLLOW_START_MAX_AGE_MS = 6 * 3600_000L;

    /**
     * TODAY'S SESSION STARTED ON THE PHONE (his report 13 Dec 2026: "If I start it ... on the phone, it should immediately
     * update on the watch"). True when the watch should start its weights workout as of the phone's start:
     *  - the phone's today names a start (its own clock, `phoneStarted`), is today's, and is not finished;
     *  - no workout runs here;
     *  - this start was never followed or seen running here (`followedKey`): a workout he ended on the watch is never
     *    started again by the same phone session;
     *  - the start is under six hours old (read on the phone's clock, `phoneNow`), and not more than a minute ahead.
     */
    static boolean followPhoneStart(long phoneStarted, boolean finished, String phoneDate, String today, boolean watchRunning, long followedKey, long phoneNow) {
        if (phoneStarted <= 0 || finished || watchRunning) return false;
        if (phoneDate == null || !phoneDate.equals(today)) return false;
        if (phoneStarted == followedKey) return false;
        long age = phoneNow - phoneStarted;
        return age >= -60_000L && age < FOLLOW_START_MAX_AGE_MS;
    }

    // ------------------------------------------------------------------------------------------ 3. the redraws

    /**
     * How long until the shown second changes, plus a few ms so the redraw lands just after it. `elapsed` is the time
     * run since the timer's anchor (a count down shows its seconds rounded up, a count up rounded down: both change on
     * the same whole seconds of elapsed time). Never under 20 ms or over a second.
     */
    static long nextRedrawMs(long elapsedMs) {
        long into = ((elapsedMs % 1000) + 1000) % 1000;
        return Math.max(20, Math.min(1000, 1000 - into + 15));
    }
}
