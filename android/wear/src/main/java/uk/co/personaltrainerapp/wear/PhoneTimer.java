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
        /** When the phone sent it, on the phone's clock (watch-timer.ts `at`). A RE-SEND carries a fresh one, so this
         *  never says when the timer itself changed (the lead's review N2 gap): `changedAt` and `endedAt` do. */
        long sentAt;
        /** When the phone's record last changed (a start, pause, resume), and when a finished one really ended
         *  (its anchor plus its length, even when the phone noticed late). 0 from an older phone. */
        long changedAt, endedAt;
        /** Something the phone said back about a command (a stale start, a changed timer, one already running). */
        String said = "";
        long saidAt;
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
    /**
     * REOPENING THE APP LANDS ON THE TIMER while it runs or is paused (his report 13 Dec 2026: "if you exit the timer on
     * the watch ... it's not easy to get back to it"); never on one that has finished.
     */
    static boolean reopenOn(State s, long now) {
        if (!live(s) || s.done || "done".equals(at(s, now).phase)) return false;
        // NOT ONE LEFT BEHIND (the lead's review of W8, item 8): a paused timer untouched for two hours, or a stopwatch or
        // lap timer left counting for six, is no longer what he came back for; the Timers list still has it.
        if (!s.running) { long ref = s.changedAt > 0 ? s.changedAt : s.sentAt; return ref <= 0 || now - ref < REOPEN_PAUSED_MAX_MS; }
        if (!"round".equals(s.kind) && !"countdown".equals(s.kind)) return now - s.startedAt < REOPEN_COUNTING_MAX_MS;
        return true;
    }
    /**
     * WHETHER IT IS COUNTING, so the screen stays on for it (23 Dec 2026): never paused or finished. A stopwatch or lap
     * timer has no end of its own, so one nobody has touched for half an hour lets the watch's own timeout have it.
     */
    static boolean counting(State s, long now, long sinceUseMs) {
        if (!live(s) || !s.running) return false;
        View v = at(s, now);
        return "clock".equals(v.phase) ? sinceUseMs < CLOCK_KEEP_ON_MS : !"done".equals(v.phase);
    }
    static final long CLOCK_KEEP_ON_MS = 30 * 60_000L;

    static final long REOPEN_PAUSED_MAX_MS = 2 * 3600_000L;
    static final long REOPEN_COUNTING_MAX_MS = 6 * 3600_000L;

    static String key(State s) { return s == null ? "off" : s.kind + ":" + (s.running ? s.startedAt : -1) + ":" + s.done; }

    /**
     * The time on it, by the phone's own rule (the lead's review N1): a round is anchored on its start alone (a resume
     * re-anchors it, timer-engine computeRoundState); a stopwatch, lap timer or countdown is what was banked before
     * this run PLUS the run (timer-engine computeStopwatchElapsedMs), so a resumed one carries on where it stopped.
     *
     * `now` IS THE PHONE'S CLOCK, READ ON THE WATCH (10 Dec 2026, his sync report: WatchSync rule 1). Every caller passes
     * PhoneLink.phoneNow, the watch's clock plus the difference measured by a ROUND TRIP, which separates the delay from
     * the difference and so answers N4 below; with no measurement it is the watch's own clock, as before.
     *
     * NO CLOCK CORRECTION (the lead's review N4, 3 Dec 2026; now true only of the one-way note). The watch's clock is read as the phone's. A one-way note
     * cannot tell a late delivery from a clock difference (send time minus arrival is the difference MINUS the delay),
     * so the old per-note offset made a note 20 s late run the watch 20 s behind for the whole timer. The least-delayed
     * of several notes would estimate it, but a timer usually has one note (its start), so one late note would still
     * set the error. A paired Wear OS watch takes its time from the phone and the network, so the real difference is
     * well under a second: a delay is now never an error, and a clock difference shows as itself, no larger.
     */
    static long elapsed(State s, long now) {
        if (!s.running) return Math.max(0, s.elapsedMs);
        long run = Math.max(0, now - s.startedAt);
        return "round".equals(s.kind) ? run : Math.max(0, s.elapsedMs) + run;
    }

    /** The whole run, ms: a round's get-ready and rounds (no rest after the last); a countdown's length; 0 for a clock. */
    static long planMs(State s) {
        if ("round".equals(s.kind)) return s.leadIn * 1000L + s.rounds * (s.work + s.rest) * 1000L - s.rest * 1000L;
        if ("countdown".equals(s.kind)) return s.countdownMs;
        return 0;
    }

    /** When it finishes or finished, on the clock: the timer's OWN end (start plus what is left), never the send time. */
    static long endAt(State s) {
        if (s.running) return planMs(s) > 0 ? s.startedAt + ("round".equals(s.kind) ? planMs(s) : planMs(s) - Math.max(0, s.elapsedMs)) : 0;
        return s.endedAt > 0 ? s.endedAt : s.changedAt;
    }

    /**
     * WHETHER IT IS STILL TODAY'S (the lead's review N2 gap): judged from the timer itself, never from when the phone
     * last sent it (a re-send on phone-app start is fresh), so a timer left from yesterday stays away. Running, from its
     * start; otherwise from when it ended or last changed. A RUNNING one started within three hours also counts, so a
     * round running across midnight does not vanish at 00:00; a paused or finished one from yesterday never does (S2).
     */
    static boolean fresh(State s, long now, java.util.TimeZone zone) {
        long ref = s.running ? s.startedAt : (s.endedAt > 0 ? s.endedAt : s.changedAt);
        if (ref <= 0) ref = s.sentAt;
        if (ref <= 0) return false;
        return sameDay(ref, now, zone) || (s.running && now >= ref && now - ref < 3 * 3_600_000L);
    }

    /**
     * The timer a control is aimed at (the lead's review W1): its kind and its anchor, the start while running or the
     * banked time while stopped. The phone runs a Pause, Resume, Reset or Lap only on the timer it names
     * (watch-timer-control.ts timerTarget, the same words), so a queued Pause never pauses a newer one.
     */
    static String target(State s) { return s.kind + ":" + (s.running ? "r" + s.startedAt : "p" + Math.max(0, s.elapsedMs)); }

    /**
     * WHETHER A START WAS ANSWERED (the lead's review W2): a running timer of that kind with a new anchor came back,
     * or the phone said something about it after the tap. Not answered within a few seconds, the watch says to open
     * the app, never that it started.
     */
    static boolean startAnswered(State s, String keyBefore, String kind, long tappedAt) {
        if (live(s) && s.running && kind.equals(s.kind) && !key(s).equals(keyBefore)) return true;
        return s.saidAt > 0 && s.saidAt >= tappedAt - 2_000;
    }

    /** What the watch says when a start was not answered in time. */
    static final String OPEN_PHONE = "Open the app on your phone to start it";
    /** ...and for the setup screen's own numbers, which an older phone app cannot run (the lead's review 3). */
    static final String SETUP_NOT_STARTED = "Your phone didn't start it. Open the app on your phone, or update it";
    /** How long a start waits for the phone's answer before saying so. */
    static final long START_WAIT_MS = 5_000;

    /** Whether two instants fall on the same local day (a timer from another day is never shown: the lead's review N2). */
    static boolean sameDay(long a, long b, java.util.TimeZone zone) {
        java.util.Calendar x = java.util.Calendar.getInstance(zone), y = java.util.Calendar.getInstance(zone);
        x.setTimeInMillis(a); y.setTimeInMillis(b);
        return x.get(java.util.Calendar.YEAR) == y.get(java.util.Calendar.YEAR) && x.get(java.util.Calendar.DAY_OF_YEAR) == y.get(java.util.Calendar.DAY_OF_YEAR);
    }

    /**
     * WHETHER IT MAY TAKE THE SCREEN BY ITSELF (the lead's review N2): only when it has changed since the watch last
     * showed it (`seenKey`, kept on disk, so a resume never brings back the same timer), and a finished one only in the
     * minute it finished, judged from its own end (start plus its length), never from when the phone re-sent it.
     */
    static boolean autoShow(State s, long now, String seenKey) {
        if (!live(s) || key(s).equals(seenKey)) return false;
        if (!"done".equals(at(s, now).phase)) return true;
        long end = endAt(s);
        return end > 0 && Math.abs(now - end) <= 60_000;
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

    /*
     * THE ROUND TIMER IN FULL COLOUR (W-B, his mock-up of 3 Dec 2026, with the lead): the whole screen in the phase's
     * colour, a big time, "ROUND 1 OF 8" over it, the phase word beside it, one "what's next" line, the heart rate pill
     * on top, "Hold to unlock" while it runs, and "Log session" plus Reset when it is done. The words follow the phone's
     * own (timer-engine roundSubline), shortened for the wrist.
     */

    /** Over the time: "ROUND 3 OF 8" ("MINUTE" for an EMOM); a countdown or a clock says what it is. */
    static String headline(State s, View v) {
        if ("round".equals(s.kind)) {
            if ("done".equals(v.phase)) return "ALL " + v.rounds + (s.emom ? " MINUTES" : " ROUNDS");
            return (s.emom ? "MINUTE " : "ROUND ") + v.round + " OF " + v.rounds;
        }
        return kicker(s, v);
    }

    /** Beside the time: the phase in a word, the phone's (Get ready, Work, Rest, Done); none for a clock. */
    static String phaseWord(View v) {
        switch (v.phase) {
            case "ready": return "READY";
            case "work": return "WORK";
            case "rest": return "REST";
            case "done": return "DONE";
            default: return "";
        }
    }

    /** One line on what happens next: "30s rest next", "Round 9 starts when this hits zero", "Last round". */
    static String next(State s, View v) {
        boolean paused = !s.running && !"done".equals(v.phase);
        if (paused) return "Paused";
        if (!"round".equals(s.kind)) return "done".equals(v.phase) ? "Time's up" : "countdown".equals(s.kind) ? "Ends when this hits zero" : "";
        String noun = s.emom ? "Minute " : "Round ";
        switch (v.phase) {
            case "ready": return noun + v.round + " starts when this hits zero";
            case "work":
                if (v.round >= v.rounds) return s.emom ? "Last minute" : "Last round";
                if (s.emom || s.rest <= 0) return noun + (v.round + 1) + " starts when this hits zero";
                return s.rest + "s rest next";
            case "rest": return noun + Math.min(v.round + 1, v.rounds) + " starts when this hits zero";
            default: return "Log it on your phone, or reset";
        }
    }

    /** Locked against a stray touch while it runs (W-B): the controls show only after "Hold to unlock". */
    static boolean locked(State s, View v) { return s.running && !"done".equals(v.phase); }

    /*
     * BUTTON AND BEZEL (W-C 2): with the screen locked, a hardware button pauses or resumes the timer on screen and a
     * turn of the bezel takes a lap on a running lap timer, so nothing needs a touch mid-set. Each is the same command
     * the on-screen control sends, aimed at this timer.
     */

    /** What a hardware button does on the timer: "pause" while it runs, "resume" while paused, nothing once done. */
    static String buttonCommand(State s, View v) {
        if (!live(s) || "done".equals(v.phase)) return null;
        return s.running ? "pause" : "resume";
    }

    /** What a turn of the bezel does: a lap on a running lap timer, nothing else. */
    static String bezelCommand(State s, View v) { return live(s) && s.running && "lap".equals(s.kind) ? "lap" : null; }

    /** A bezel turn sends many steps: one lap per this long at most, ms. */
    static final long BEZEL_LAP_GAP_MS = 1_000;

    /**
     * WHETHER TO OPEN THE WATCH APP FOR IT (W-C 5): a timer the phone has JUST started (its own start, or its last
     * change, within the last minute, by its anchor and never the send time) and that the watch has not shown yet.
     * A pause, a finish or a re-send never wakes the watch.
     */
    static boolean wake(State s, long now, String seenKey) {
        if (!live(s) || !s.running || key(s).equals(seenKey) || "done".equals(at(s, now).phase)) return false;
        // A START, never a resume, a lap or a change (the lead's S2): a clock with nothing banked, a round whose anchor
        // is the moment it changed (a resumed round is anchored back by what it had run).
        boolean start = "round".equals(s.kind) ? s.changedAt <= 0 || Math.abs(s.changedAt - s.startedAt) <= 2_000 : s.elapsedMs <= 0;
        return start && s.startedAt > 0 && now >= s.startedAt - 5_000 && now - s.startedAt <= 60_000;
    }

    /** How long the controls stay unlocked after a hold, ms. */
    static final long UNLOCK_MS = 5_000;

    /** The controls under the clock, in order: a finished round offers Log session and Reset; Lap first on a running lap timer. */
    static String[] controls(State s, View v) {
        if ("done".equals(v.phase)) return "round".equals(s.kind) ? new String[] { "Log session", "Reset" } : new String[] { "Reset" };
        if (s.running) return "lap".equals(s.kind) ? new String[] { "Lap", "Pause", "Reset" } : new String[] { "Pause", "Reset" };
        // END AND LOG (11 Dec 2026): a paused round with a round done offers what the phone's card offers.
        if (canEndEarly(s, v)) return new String[] { "Resume", "End and log", "Reset" };
        return new String[] { "Resume", "Reset" };
    }

    /** A paused round in work or rest with at least one round counted by the phone's rule (half a work interval counts). */
    static boolean canEndEarly(State s, View v) {
        if (!"round".equals(s.kind) || s.running || !("work".equals(v.phase) || "rest".equals(v.phase))) return false;
        return s.carried + IntervalFlow.roundsDone(Math.max(0, s.elapsedMs) - s.leadIn * 1000L, s.rounds, s.work, s.rest) >= 1;
    }

    /** The command a control sends: "pause", "resume", "reset", "lap", "log" (Log session and End and log: the phone logs it its own way). */
    static String commandOf(String control) { return "Log session".equals(control) || "End and log".equals(control) ? "log" : control.toLowerCase(java.util.Locale.UK); }

    /** A countdown preset's words: "5 min". */
    static String minutesLabel(int minutes) { return minutes + " min"; }

    /**
     * THE TIMER IN AMBIENT (W-C 8): ambient redraws about once a minute, so it never shows a count that would stand
     * still. Over the clock, what it is ("WORK · ROUND 3 OF 8"); under it, when this phase ends on the clock
     * ("Ends 14:32:10"), "Paused", "Done", or for a stopwatch that it is running. {top, bottom}.
     */
    static String[] ambient(State s, long now, java.util.TimeZone zone) {
        if (!live(s)) return new String[] { "", "" };
        View v = at(s, now);
        String top = "round".equals(s.kind) && !"done".equals(v.phase) ? kicker(s, v) + " · " + headline(s, v) : kicker(s, v);
        String bottom;
        if ("done".equals(v.phase)) bottom = "Done";
        else if (!s.running) bottom = "Paused";
        else if ("clock".equals(v.phase)) bottom = "Running";
        else {
            java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.UK);
            f.setTimeZone(zone);
            bottom = "Ends " + f.format(new java.util.Date(now + v.ms));
        }
        return new String[] { top, bottom };
    }

    /**
     * THE PHONE'S "DONE" ARRIVING A MOMENT BEFORE THE WATCH'S OWN END BUZZ (the lead's follow-up c): ms until that buzz
     * should still play, or -1. Only for a note that says the timer finished (never a reset, an off or a pause), and only
     * within 3 s of the end the watch had scheduled.
     */
    static long endBuzzStillDue(State s, long scheduledEnd, long now) {
        if (scheduledEnd <= 0 || !live(s) || !"done".equals(at(s, now).phase)) return -1;
        long in = scheduledEnd - now;
        return in >= 0 && in <= 3_000 ? in : -1;
    }
}
