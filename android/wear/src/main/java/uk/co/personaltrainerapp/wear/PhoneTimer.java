package uk.co.personaltrainerapp.wear;

/**
 * THE PHONE'S TIMER, SHOWN ON THE WATCH (his report, 1 Dec 2026: "When starting a timer or round timer on the phone you
 * can't see that timer on the watch. Especially with a round timer, it would be able to see on the watch a similar
 * screen to the phone that shows green amber red and the rounds").
 *
 * The phone sends its timer's anchor and plan (src/lib/watch-timer.ts); this works out, by the phone's own rule
 * (timer-engine.ts computeRoundState: the get-ready is an offset on the same anchor, no rest after the last round),
 * where the timer is at any moment. The rounds themselves are IntervalFlow's, the watch's planned-interval clock, so
 * there is one round clock on the watch, not two. The phone's colours: get ready its pale grey, work mint, rest amber,
 * done red (RoundField.tsx FIELD). The watch shows; the phone controls.
 *
 * Plain Java with no Android in it, so scripts/test-watch-flow compiles and runs it with the JDK.
 */
final class PhoneTimer {
    private PhoneTimer() {}

    /** What the phone sent: null-free, "off" when there is nothing to show. */
    static final class State {
        String kind = "off";     // off, round, countdown, stopwatch, lap
        boolean running;
        long startedAt;          // wall clock, while running
        long elapsedMs;          // banked while paused
        boolean done;            // the phone's engine says it has finished (part of the anchor's key only: a finished
                                 // round arrives at its whole length, so the clock below already reads done)
        int rounds, work, rest, leadIn, carried;
        boolean emom;
        long countdownMs;
        String name = "";
        /** When the phone sent it, on the phone's clock (watch-timer.ts `at`). */
        long sentAt;
        /** The phone's clock minus the watch's, worked out from `at` on arrival (0 when unknown): the lead's review N4. */
        long offsetMs;
    }

    /** Where it stands: ready, work, rest, done, or clock (a stopwatch counting up); time left (or elapsed); the round. */
    static final class View {
        String phase;
        long ms;                 // left in this phase, or the stopwatch's elapsed time
        long phaseMs;            // the whole of this phase (0: no ring to fill)
        int round, rounds;       // counted over the session, rounds carried from a switch included
    }

    static boolean live(State s) { return s != null && !"off".equals(s.kind); }

    /** The anchor's key: a new start (or a resume, which re-anchors) is a new key; a pause, a stop or off has its own. */
    static String key(State s) { return s == null ? "off" : s.kind + ":" + (s.running ? s.startedAt : -1) + ":" + s.done; }

    /**
     * The time on it, by the phone's own rule (the lead's review N1): a round is anchored on its start alone (a resume
     * re-anchors it, timer-engine computeRoundState); a stopwatch, lap timer or countdown is what was banked before
     * this run PLUS the run (timer-engine computeStopwatchElapsedMs), so a resumed one carries on where it stopped.
     * `now` is the watch's clock, moved onto the phone's by the offset.
     */
    static long elapsed(State s, long now) {
        if (!s.running) return Math.max(0, s.elapsedMs);
        long run = Math.max(0, now + s.offsetMs - s.startedAt);
        return "round".equals(s.kind) ? run : Math.max(0, s.elapsedMs) + run;
    }

    /**
     * The clock difference worth correcting (the lead's review N4): the phone's send time minus the watch's arrival
     * time. A note can also arrive late (the watch was out of reach), which reads exactly like a clock difference, so
     * anything over 30 seconds is taken for a delay and ignored: paired clocks are seconds apart, not minutes.
     */
    static long clockOffset(long sentAt, long receivedAt) {
        if (sentAt <= 0 || receivedAt <= 0) return 0;
        long d = sentAt - receivedAt;
        return Math.abs(d) <= 30_000 ? d : 0;
    }

    /** Whether two instants fall on the same local day (a timer from another day is never shown: the lead's review N2). */
    static boolean sameDay(long a, long b, java.util.TimeZone zone) {
        java.util.Calendar x = java.util.Calendar.getInstance(zone), y = java.util.Calendar.getInstance(zone);
        x.setTimeInMillis(a); y.setTimeInMillis(b);
        return x.get(java.util.Calendar.YEAR) == y.get(java.util.Calendar.YEAR) && x.get(java.util.Calendar.DAY_OF_YEAR) == y.get(java.util.Calendar.DAY_OF_YEAR);
    }

    /**
     * WHETHER IT MAY TAKE THE SCREEN BY ITSELF (the lead's review N2): only when it has changed since the watch last
     * showed it (`seenKey`, kept on disk, so a resume never brings back the same timer), and a finished one only in the
     * minute it finished, never a finished one left from earlier.
     */
    static boolean autoShow(State s, long now, String seenKey) {
        if (!live(s) || key(s).equals(seenKey)) return false;
        if (!"done".equals(at(s, now).phase)) return true;
        return s.sentAt > 0 && Math.abs(now + s.offsetMs - s.sentAt) <= 60_000;
    }

    static View at(State s, long now) {
        View v = new View();
        long e = elapsed(s, now);
        if ("round".equals(s.kind)) {
            v.rounds = s.carried + s.rounds;
            long lead = s.leadIn * 1000L;
            if (e < lead) { v.phase = "ready"; v.ms = lead - e; v.phaseMs = lead; v.round = s.carried + 1; return v; }
            IntervalFlow.Phase p = IntervalFlow.at(e - lead, s.rounds, s.work, s.rest, 0);
            v.round = s.carried + p.round;
            if (p.done) { v.phase = "done"; v.ms = 0; v.round = v.rounds; return v; }
            v.phase = p.work ? "work" : "rest"; v.ms = p.leftMs; v.phaseMs = p.phaseMs;
            return v;
        }
        if ("countdown".equals(s.kind)) {
            long left = Math.max(0, s.countdownMs - e);
            v.phase = s.done || left == 0 ? "done" : "work"; v.ms = left; v.phaseMs = s.countdownMs;
            return v;
        }
        v.phase = "clock"; v.ms = e;
        return v;
    }

    /** The word over the clock, in the phone's own words for its phases. */
    static String kicker(State s, View v) {
        switch (v.phase) {
            case "ready": return "GET READY";
            case "work": return "countdown".equals(s.kind) ? "TIMER" : "WORK";
            case "rest": return "REST";
            case "done": return "DONE";
            default: return "lap".equals(s.kind) ? "LAP TIMER" : "STOPWATCH";
        }
    }

    /** The line under the clock: "Round 3 of 8" (a minute for an EMOM), what it is, and that it is paused on the phone. */
    static String line(State s, View v) {
        String base;
        if ("round".equals(s.kind)) {
            String noun = s.emom ? "Minute " : "Round ";
            base = "done".equals(v.phase) ? "All " + v.rounds + (s.emom ? " minutes" : " rounds") + " done" : noun + v.round + " of " + v.rounds;
        } else base = s.name == null || s.name.isEmpty() ? "" : s.name;
        boolean paused = !s.running && !"done".equals(v.phase);
        return paused ? (base.isEmpty() ? "Paused" : base + " · paused") : base;
    }

    /** The phone's phase colour, by name: ready, work, rest, done (WatchStyle holds them as the app's tokens). */
    static String colour(View v) { return "clock".equals(v.phase) ? "work" : v.phase; }

    /** How much of this phase has gone, for the ring; a stopwatch has none. */
    static float filled(View v) {
        if ("done".equals(v.phase)) return 1f;
        return v.phaseMs > 0 ? 1f - v.ms / (float) v.phaseMs : 0f;
    }

    /**
     * Every buzz, ms after the anchor: IntervalFlow's (work long, rest two short, 3-2-1 before a work round after a rest
     * of 10 s or more, the end), moved past the get-ready, with a 3-2-1 and a work buzz where the get-ready ends. A
     * countdown buzzes at its end; a stopwatch never.
     */
    static java.util.List<IntervalFlow.Buzz> buzzes(State s) {
        java.util.List<IntervalFlow.Buzz> out = new java.util.ArrayList<>();
        if ("round".equals(s.kind) && s.rounds > 0) {
            long lead = s.leadIn * 1000L;
            if (lead > 0) {
                for (int k = 3; k >= 1; k--) if (lead - k * 1000L >= 0) out.add(new IntervalFlow.Buzz(lead - k * 1000L, "count"));
                out.add(new IntervalFlow.Buzz(lead, "work"));
            }
            for (IntervalFlow.Buzz b : IntervalFlow.buzzes(s.rounds, s.work, s.rest, 0)) out.add(new IntervalFlow.Buzz(lead + b.atMs, b.kind));
        } else if ("countdown".equals(s.kind) && s.countdownMs > 0) {
            out.add(new IntervalFlow.Buzz(s.countdownMs, "end"));
        }
        return out;
    }

    /*
     * STARTED AND STOPPED FROM THE WATCH TOO (his words, 3 Dec 2026: "I want to be able to start timers from the
     * watch"). One clock, the phone's: each control sends a command the phone runs with its own timer functions
     * (watch-timer-control.ts), and the screen follows the note the phone sends back.
     */

    /** The controls under the clock, in order: Reset only when it has finished; Lap first on a running lap timer. */
    static String[] controls(State s, View v) {
        if ("done".equals(v.phase)) return new String[] { "Reset" };
        if (s.running) return "lap".equals(s.kind) ? new String[] { "Lap", "Pause", "Reset" } : new String[] { "Pause", "Reset" };
        return new String[] { "Resume", "Reset" };
    }

    /** The command a control sends: "pause", "resume", "reset", "lap". */
    static String commandOf(String control) { return control.toLowerCase(java.util.Locale.UK); }

    /** A countdown preset's words: "5 min". */
    static String minutesLabel(int minutes) { return minutes + " min"; }
}
