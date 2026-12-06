package uk.co.personaltrainerapp.wear;

/**
 * A TIMER STARTED ON THE WATCH RUNS ON THE WATCH (his report, 6 Dec 2026: "when i start a timer on the watch it says
 * sending to phone and i have to open the phone app for the watch timer to start. Fix that").
 *
 * The phone's timer lives in its app, and Android does not let a closed app start itself, so a watch Start waited for
 * him to open the phone. Now the watch starts its own timer at the tap, kept in the same note the phone sends
 * (PhoneTimer.State, marked `local`), so the timer screen, the buzzes, the face and the tiles all read it unchanged.
 * The command still goes to the phone: with the phone app open it starts its own timer, and the phone's note takes
 * over (phoneWins), so the two show one clock; with it closed the watch carries on alone. A watch timer's controls
 * act on the watch; once the phone's note has taken over they go to the phone, as before.
 *
 * PLAIN JAVA, NO ANDROID: test:watch-screens runs it with the JDK.
 */
final class WatchClock {
    private WatchClock() {}

    static PhoneTimer.State round(int rounds, int work, int rest, int leadIn, String name, long now) {
        PhoneTimer.State s = fresh("round", name, now);
        s.rounds = rounds; s.work = work; s.rest = rest; s.leadIn = Math.max(0, leadIn); s.emom = rest <= 0;
        return s;
    }

    static PhoneTimer.State countdown(long ms, long now) {
        PhoneTimer.State s = fresh("countdown", "Timer", now);
        s.countdownMs = ms;
        return s;
    }

    static PhoneTimer.State clock(String kind, long now) { return fresh(kind, "lap".equals(kind) ? "Lap timer" : "Stopwatch", now); }

    private static PhoneTimer.State fresh(String kind, String name, long now) {
        PhoneTimer.State s = new PhoneTimer.State();
        s.kind = kind; s.name = name == null ? "" : name; s.local = true;
        s.running = true; s.startedAt = now; s.elapsedMs = 0; s.changedAt = now; s.sentAt = now;
        return s;
    }

    /**
     * A control on a watch timer, by the phone's own rules (timer-engine): a pause banks the time; a resume re-anchors
     * (a round on its start alone, a clock or countdown carrying what it banked); a reset clears it. Null for "off".
     * A lap changes nothing kept (the watch shows no lap list) and returns it as it was.
     */
    static PhoneTimer.State apply(PhoneTimer.State t, String cmd, long now) {
        PhoneTimer.State s = copy(t);
        PhoneTimer.View v = PhoneTimer.at(t, now);
        switch (cmd) {
            case "pause":
                if (!t.running || "done".equals(v.phase)) return t;
                s.elapsedMs = PhoneTimer.elapsed(t, now); s.running = false; s.startedAt = 0; s.changedAt = now;
                return s;
            case "resume":
                if (t.running) return t;
                s.running = true; s.changedAt = now;
                if ("round".equals(t.kind)) s.startedAt = now - t.elapsedMs; else s.startedAt = now;
                return s;
            case "reset":
                return null;
            default:
                return t;
        }
    }

    /**
     * WHETHER THE PHONE'S NOTE TAKES OVER FROM THE WATCH'S OWN TIMER. Yes when the watch has none; when the phone's
     * timer started at or after the watch's (it is the same start, joined, or a newer one); or when the phone changed
     * its timer after the watch last changed its own. No for an "off" or an older note: a phone opened later, which
     * never heard the start in time, must not wipe the timer running on the wrist.
     */
    static boolean phoneWins(PhoneTimer.State local, PhoneTimer.State phone) {
        if (local == null || !local.local || !PhoneTimer.live(local)) return true;
        if (phone == null || !PhoneTimer.live(phone)) return false;
        if (phone.running && phone.startedAt >= local.changedAt - JOIN_SLACK_MS) return true;
        return phone.changedAt > 0 && phone.changedAt > local.changedAt + JOIN_SLACK_MS;
    }

    /** How far before the watch's tap the phone's start may be anchored and still be the same start (clocks differ). */
    static final long JOIN_SLACK_MS = 3_000;

    static PhoneTimer.State copy(PhoneTimer.State t) {
        PhoneTimer.State s = new PhoneTimer.State();
        s.kind = t.kind; s.running = t.running; s.startedAt = t.startedAt; s.elapsedMs = t.elapsedMs; s.done = t.done;
        s.rounds = t.rounds; s.work = t.work; s.rest = t.rest; s.leadIn = t.leadIn; s.carried = t.carried; s.emom = t.emom;
        s.countdownMs = t.countdownMs; s.name = t.name; s.sentAt = t.sentAt; s.changedAt = t.changedAt; s.endedAt = t.endedAt;
        s.local = t.local;
        return s;
    }
}
