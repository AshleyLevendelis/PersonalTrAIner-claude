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
 *     RESEND_AFTER_MS and MAX_TRIES times. The watch says how many are waiting. THE WATCH'S COUNT IS THE PHONE'S PLUS
 *     THE SETS STILL WAITING (23 Dec 2026): it kept a count of its own, which a set deleted on the phone never lowered.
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

    /** A set, or an Undo of one, sent to the phone and not yet confirmed there. */
    static final class Sent {
        final String id, date, exerciseId; final int setNumber; final boolean warmup; final String json;
        /** An Undo, and the id of the set it takes back (null: by its number alone). */
        final boolean undo; final String undoes;
        long lastTryAt; int tries;
        Sent(String id, String date, String exerciseId, int setNumber, boolean warmup, String json, long at) {
            this.id = id; this.date = date; this.exerciseId = exerciseId; this.setNumber = setNumber; this.warmup = warmup; this.json = json;
            this.undo = json != null && UNDO.matcher(json).find();
            java.util.regex.Matcher m = UNDOES.matcher(json == null ? "" : json);
            this.undoes = undo && m.find() ? m.group(1) : null;
            this.lastTryAt = at; this.tries = 1;
        }
    }
    private static final java.util.regex.Pattern UNDO = java.util.regex.Pattern.compile("\"type\"\\s*:\\s*\"set-undo\"");
    private static final java.util.regex.Pattern UNDOES = java.util.regex.Pattern.compile("\"undoes\"\\s*:\\s*\"([^\"]+)\"");

    static final long RESEND_AFTER_MS = 60_000L;
    static final int MAX_TRIES = 20;

    // ------------------------------------------------------------------- 2a. whose session a set is (W9, 21 Dec 2026)

    private static final java.util.regex.Pattern STAMP = java.util.regex.Pattern.compile("\"account\"\\s*:\\s*\"([0-9a-f]{1,64})\"");

    /** The profile a message is stamped with (a today's, or an event's), or null when it names none (an older phone). */
    static String stampOf(String json) {
        if (json == null) return null;
        java.util.regex.Matcher m = STAMP.matcher(json);
        return m.find() ? m.group(1) : null;
    }

    /** The events that belong to today's session: stamped with the session's profile, never with whoever is told now. */
    static boolean sessionEvent(String type) {
        return "set".equals(type) || "set-undo".equals(type) || "lift-effort".equals(type)
                || "lift-start".equals(type) || "lift-end".equals(type) || "rest".equals(type);
    }

    /**
     * THE PROFILE AN EVENT GOES OUT STAMPED WITH (his report 21 Dec 2026). An event already stamped keeps its stamp, so a
     * set sent again after the phone switched profile still names the profile it was logged for (it was re-stamped
     * with the new one, and could land on that profile's same lift). A session event takes the profile of the session
     * it was logged against when today's names one for its day; anything else takes the profile the phone told.
     */
    static String stampFor(String existing, String type, String eventDate, String todayStamp, String todayDate, String told) {
        if (existing != null && !existing.isEmpty()) return existing;
        if (sessionEvent(type) && todayStamp != null && eventDate != null && eventDate.equals(todayDate)) return todayStamp;
        return told;
    }

    /**
     * AFTER A SIGN-OUT, A SWITCH OR A NEW PLAN ON THE PHONE (W9): what waits to be sent is thrown away (the lead's review
     * of 29 Nov), EXCEPT his sets, undos and lift answers stamped with a profile: they reach that profile alone, so
     * keeping them can never put them on another, and throwing them away lost a morning's training.
     */
    static boolean keepAfterSignOut(String type, String stamp, String nowTag) {
        if (stamp == null || stamp.isEmpty()) return false;
        if (stamp.equals(nowTag)) return true;
        return "set".equals(type) || "set-undo".equals(type) || "lift-effort".equals(type);
    }

    // ------------------------------------------------------- 2a2. one person per phone (his ruling 21 Dec 2026)

    private static final java.util.regex.Pattern OWNER = java.util.regex.Pattern.compile("\"owner\"\\s*:\\s*\"([0-9a-f]{1,64})\"");

    /** The login an event is stamped with, or null (an event from before this build). */
    static String ownerOf(String json) {
        if (json == null) return null;
        java.util.regex.Matcher m = OWNER.matcher(json);
        return m.find() ? m.group(1) : null;
    }

    /**
     * THE LOGIN AN EVENT GOES OUT STAMPED WITH. A new event takes the login the phone told; one sent again keeps the
     * login it first went with, and an event first sent before this build (it names none) is never given one, so a
     * resend after a switch can never make another login's set look like this one's.
     */
    static String ownerFor(String existing, boolean isNew, String told) {
        if (existing != null && !existing.isEmpty()) return existing;
        return isNew ? told : null;
    }

    /**
     * ANOTHER PERSON'S (his ruling 21 Dec 2026, "One person per phone"): an event stamped with a login other than the
     * one signed in on the phone now is thrown away, never sent, never kept for a later sign-in. One naming no login (from
     * before this build) cannot be said to be anyone else's, and keeps W9's rule: its own profile only.
     */
    static boolean anotherLogin(String eventOwner, String nowOwner) {
        return nowOwner != null && eventOwner != null && !eventOwner.isEmpty() && !eventOwner.equals(nowOwner);
    }

    /**
     * After the phone's today: every set it names as saved, and every working set its count of that day's sets already
     * covers, is confirmed. `phoneDone` maps an exercise id to the sets done on the phone (only for `phoneDate`); a
     * warm-up is confirmed only by its id or by `warmSaved` (exercise id + ":" + its number).
     */
    static List<Sent> confirm(List<Sent> sent, Collection<String> acked, Map<String, Integer> phoneDone, Collection<String> warmSaved, String phoneDate) {
        return confirm(sent, acked, phoneDone, warmSaved, phoneDate, null);
    }

    /**
     * ...and a count confirms only a set of the SAME profile as the phone's today (W9): another profile's session with the
     * same lift and as many sets done never makes the watch think its set was saved. A saved id always confirms (ids are
     * the watch's own, never repeated). Either side naming no profile (an older build) counts as before.
     */
    static List<Sent> confirm(List<Sent> sent, Collection<String> acked, Map<String, Integer> phoneDone, Collection<String> warmSaved, String phoneDate, String phoneStamp) {
        return confirm(sent, acked, phoneDone, warmSaved, phoneDate, phoneStamp, false);
    }

    /**
     * ...and A PHONE THAT NAMES EVERY SET IT HAS SAVED (`byId`, 23 Dec 2026) is believed by name alone: its count of three
     * may be three sets of its own, while the watch's third is still on its way. An older phone's count still confirms; so
     * does a count that has gone below an Undo's number. An Undo confirmed takes its set with it.
     */
    static List<Sent> confirm(List<Sent> sent, Collection<String> acked, Map<String, Integer> phoneDone, Collection<String> warmSaved, String phoneDate, String phoneStamp, boolean byId) {
        List<Sent> out = new ArrayList<>();
        java.util.Set<Sent> gone = new java.util.HashSet<>();
        for (int i = 0; i < sent.size(); i++) {
            Sent s = sent.get(i);
            boolean landed = acked.contains(s.id);
            String mine = stampOf(s.json);
            boolean sameProfile = phoneStamp == null || mine == null || phoneStamp.equals(mine);
            if (!landed && sameProfile && s.date.equals(phoneDate)) {
                Integer d = phoneDone.get(s.exerciseId);
                if (s.warmup) landed = !s.undo && warmSaved.contains(s.exerciseId + ":" + s.setNumber);
                else if (!byId && d != null) landed = s.undo ? d < s.setNumber : d >= s.setNumber;
            }
            if (!landed) continue;
            gone.add(s);
            if (s.undo) { Sent was = undone(sent, i); if (was != null) gone.add(was); }
        }
        for (Sent s : sent) if (!gone.contains(s)) out.add(s);
        return out;
    }

    /** The set still waiting that the Undo at `at` takes back: the one it names, else the last one before it of that number. */
    private static Sent undone(List<Sent> sent, int at) {
        Sent u = sent.get(at), last = null;
        for (int i = 0; i < sent.size(); i++) {
            Sent s = sent.get(i);
            if (s.undo) continue;
            if (u.undoes != null) { if (u.undoes.equals(s.id)) return s; }
            else if (i < at && s.date.equals(u.date) && s.exerciseId.equals(u.exerciseId) && s.setNumber == u.setNumber && s.warmup == u.warmup) last = s;
        }
        return last;
    }

    /**
     * WORKING SETS OF A LIFT THE PHONE HAS NOT COUNTED YET (23 Dec 2026): one for each set still waiting, less one for each
     * Undo still waiting. Another profile's never count (`stamp`: today's session's own; either unnamed counts).
     */
    static int uncounted(Collection<Sent> sent, String date, String exerciseId, String stamp) {
        int n = 0;
        for (Sent s : sent) {
            if (s.warmup || !s.date.equals(date) || !s.exerciseId.equals(exerciseId)) continue;
            String mine = stampOf(s.json);
            if (stamp != null && mine != null && !stamp.equals(mine)) continue;
            n += s.undo ? -1 : 1;
        }
        return n;
    }

    /** How long an earlier day's set is still sent again: the phone saves it to its own day (23 Dec 2026). */
    static final long KEEP_SENDING_MS = 3 * 24 * 3600_000L;
    /** ...and how long one the phone never spoke for is kept at all. */
    static final long FORGET_AFTER_MS = 14 * 24 * 3600_000L;

    /** The sets to send again now, each marked as tried: today's, and an earlier day's for three days. */
    static List<Sent> due(List<Sent> sent, String today, long now) {
        List<Sent> out = new ArrayList<>();
        for (Sent s : sent) {
            if (s.tries >= MAX_TRIES || (!s.date.equals(today) && now - firstAt(s) > KEEP_SENDING_MS)) continue;
            if (now - s.lastTryAt >= RESEND_AFTER_MS) { s.lastTryAt = now; s.tries++; out.add(s); }
        }
        return out;
    }

    /** The sets still waiting for the phone, one he has undone left out: `today`'s, or every day's when it is null. */
    static List<Sent> waiting(List<Sent> sent, String today) {
        java.util.Set<Sent> back = new java.util.HashSet<>();
        for (int i = 0; i < sent.size(); i++) if (sent.get(i).undo) { Sent was = undone(sent, i); if (was != null) back.add(was); }
        List<Sent> out = new ArrayList<>();
        for (Sent s : sent) if (!s.undo && !back.contains(s) && (today == null || s.date.equals(today))) out.add(s);
        return out;
    }

    static int pending(List<Sent> sent, String today) { return waiting(sent, today).size(); }

    /** What the watch says while sets wait: "Saving 1 set on your phone", then, once one has waited a while, to open it. */
    static String pendingLine(List<Sent> sent, String today, long now) { return pendingLine(sent, today, now, null); }

    /**
     * ...and sets logged for another profile than the one open on the phone now (`told`) are said as such (W9): they save
     * only when that profile is open there, so "open the app" alone would send him to look in the wrong place.
     */
    static String pendingLine(List<Sent> sent, String today, long now, String told) {
        List<Sent> left = waiting(sent, today);
        int n = left.size();
        if (n == 0) return "";
        int other = 0;
        if (told != null) for (Sent s : left) { String st = stampOf(s.json); if (st != null && !st.equals(told)) other++; }
        if (other > 0) return (n == 1 ? "1 set" : n + " sets") + " waiting · open " + (other == n ? "that" : "the other") + " profile on your phone";
        long oldest = Long.MAX_VALUE;
        for (Sent s : left) oldest = Math.min(oldest, firstAt(s));
        String sets = n == 1 ? "1 set" : n + " sets";
        return now - oldest >= RESEND_AFTER_MS ? sets + " waiting · open the app on your phone" : "Saving " + sets + " on your phone";
    }

    private static final java.util.regex.Pattern AT = java.util.regex.Pattern.compile("\"at\"\\s*:\\s*(\\d+)");

    /** When a set was first sent: the moment it carries, else its last try less the gaps of the tries before it. */
    private static long firstAt(Sent s) {
        java.util.regex.Matcher m = AT.matcher(s.json == null ? "" : s.json);
        return m.find() ? Long.parseLong(m.group(1)) : s.lastTryAt - (long) (s.tries - 1) * RESEND_AFTER_MS;
    }

    /** What is still worth keeping: everything but what the phone has said nothing of for a fortnight. */
    static List<Sent> keepSent(List<Sent> sent, long now) {
        List<Sent> out = new ArrayList<>();
        for (Sent s : sent) if (now - firstAt(s) <= FORGET_AFTER_MS) out.add(s);
        return out;
    }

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

    /** How old a phone start may be and still be offered: a session left running since yesterday is not. */
    static final long FOLLOW_START_MAX_AGE_MS = 6 * 3600_000L;
    /**
     * How old a phone start may be and still be followed WITHOUT asking (the lead's review of W8, 13 Dec 2026, item 5):
     * a session he forgot to Finish on the phone hours ago must never start a backdated workout on the watch the next
     * time he opens it. A fresh start is followed at once; an older one waits for his tap (the home's Start).
     */
    static final long FOLLOW_AUTO_MS = 5 * 60_000L;
    /**
     * How close a phone start may be to one already followed (or started here) and still be the same start (item 2): a
     * workout started on the watch reaches the phone as the watch's moment plus the measured clock difference, so the
     * phone's start comes back a little off it. Ten seconds is many round trips; a real new session on the phone needs
     * a Finish and a Start between, never ten seconds.
     */
    static final long FOLLOW_MATCH_MS = 10_000L;

    static final int FOLLOW_NONE = 0, FOLLOW_AUTO = 1, FOLLOW_ASK = 2;

    /**
     * THE SCREENS A PHONE EVENT NEVER TAKES OVER (item 1: one rule for the phone's timer and the phone's start). The
     * timer's set: an edit, a cardio workout, its Save and effort, a summary, a saved note, a hold. A START also leaves
     * him where he is choosing something (the timers, a round setup, a cardio start, the exercise list): there it is
     * offered on the home instead.
     */
    static boolean busyScreen(String screen, boolean forStart) {
        if (screen == null) return false;
        switch (screen) {
            case "EDIT": case "CARDIO": case "PAUSED": case "CARDIO_DONE": case "EFFORT": case "SUMMARY": case "SENT": case "HOLD":
                return true;
            case "TIMERS": case "SETUP": case "CARDIO_START": case "LIST":
                return forStart;
            default:
                return false;
        }
    }

    /**
     * TODAY'S SESSION STARTED ON THE PHONE (his report 13 Dec 2026: "If I start it ... on the phone, it should immediately
     * update on the watch"). What the watch does with the phone's start:
     *  - NONE with no start, a finished one, another day's, a workout running OR ENDED UNSAVED here (`watchBusy`: Save
     *    would otherwise send a cardio end built from the lift), one within FOLLOW_MATCH_MS of a start already followed
     *    or begun here (`followedKey`: a workout he ended on the watch stays ended, and the watch's own start coming back
     *    from the phone is not a new one), one six hours old or more, or more than a minute ahead;
     *  - AUTO for a start under five minutes old with no busy screen showing (`screenBusy`): started at once;
     *  - ASK otherwise: the home's Start follows it, never started by itself.
     */
    static int phoneStartFollow(long phoneStarted, boolean finished, String phoneDate, String today, boolean watchBusy, boolean screenBusy, long followedKey, long phoneNow) {
        if (phoneStarted <= 0 || finished || watchBusy) return FOLLOW_NONE;
        if (phoneDate == null || !phoneDate.equals(today)) return FOLLOW_NONE;
        if (followedKey > 0 && Math.abs(phoneStarted - followedKey) <= FOLLOW_MATCH_MS) return FOLLOW_NONE;
        long age = phoneNow - phoneStarted;
        if (age < -60_000L || age >= FOLLOW_START_MAX_AGE_MS) return FOLLOW_NONE;
        return age < FOLLOW_AUTO_MS && !screenBusy ? FOLLOW_AUTO : FOLLOW_ASK;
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
