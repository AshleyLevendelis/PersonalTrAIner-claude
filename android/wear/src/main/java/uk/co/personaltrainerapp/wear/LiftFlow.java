package uk.co.personaltrainerapp.wear;

import java.util.List;
import java.util.Locale;

/**
 * WHAT COMES NEXT IN A LIFTING SESSION ON THE WATCH, AND WHAT EACH SCREEN SAYS (27 Nov 2026). His words: "next exercise
 * up is ...; Log set; Next set; Start rest timer; Next set; Next exercise", and his ruling "One tap, with options":
 * Log set saves the set AND starts the rest; the rest offers Next set (or Next exercise when the next set is a new one)
 * and, mid-exercise, Next exercise to move on early.
 *
 * Plain Java with no Android in it, so scripts/test-watch-flow runs it on any machine with a JDK: the screens read
 * their words and their order from here, and the check plays whole sessions through it.
 */
final class LiftFlow {
    private LiftFlow() {}

    /** Sets done, "moved on from" and the one he picked, today, as the watch keeps them (TodayStore; a map in the check). */
    interface State {
        int done(TodayStore.Exercise x);
        boolean skipped(TodayStore.Exercise x);
        /** The exercise he picked from "All exercises" (the bench was taken), or null to go in the plan's order. */
        String chosen();
        /**
         * The exercise the PHONE is on (its Log set button's), or null (27 Nov 2026, his gym report: "the watch and phone
         * disagree with each other"). After his own pick, it outranks the plan's order, so both screens name one lift.
         */
        default String now() { return null; }
    }

    static boolean open(TodayStore.Exercise x, State st) { return st.done(x) < x.sets && !st.skipped(x); }

    /** The exercise he picked while it has sets left, else the phone's, else the first with sets left in the plan's order. */
    static TodayStore.Exercise next(List<TodayStore.Exercise> all, State st) {
        String pick = st.chosen();
        if (pick != null) for (TodayStore.Exercise x : all) if (x.id.equals(pick) && st.done(x) < x.sets) return x;
        String now = st.now();
        if (now != null) for (TodayStore.Exercise x : all) if (x.id.equals(now) && open(x, st)) return x;
        for (TodayStore.Exercise x : all) if (open(x, st)) return x;
        return null;
    }

    /**
     * Sets done on the watch's screens: the more of the phone's count and the watch's own, held down to `cap` after an
     * Undo until the phone has caught up (the phone's count still holds the undone set until it deletes it and sends
     * the session again). cap < 0: no undo waiting.
     */
    static int doneCount(int phoneDone, int watchDone, int cap, int sets) {
        int n = Math.max(phoneDone, watchDone);
        if (cap >= 0) n = Math.min(n, cap);
        return Math.max(0, Math.min(sets, n));
    }

    // ------------------------------------------------------------ the set as done (his ruling "Adjust reps and weight")

    /** A held exercise ("30s", "45 s"): its count is seconds, stepped in fives. */
    static boolean timed(String reps) { return reps != null && reps.trim().matches("\\d+(\\s*-\\s*\\d+)?\\s*s(ec.*)?"); }

    /** The count the phone's own box would save untouched: the first number of "8-12" (SetGrid's defaultRepsFor). */
    static int plannedReps(String reps) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\\d+").matcher(reps == null ? "" : reps);
        return m.find() ? Integer.parseInt(m.group()) : 0;
    }

    /** One step of the count: a rep, or five seconds; never below one step. */
    static int stepReps(int value, int dir, String reps) {
        int step = timed(reps) ? 5 : 1;
        return Math.max(step, value + dir * step);
    }

    /** One step of the weight on the implement's own notch (2.5 kg a bar or a stack, 2 kg a dumbbell); never below 0. */
    static double stepKg(double kg, int dir, double step) {
        double s = step > 0 ? step : 2.5;
        double v = Math.round((kg + dir * s) * 2) / 2.0;
        return Math.max(0, v);
    }

    /**
     * What the watch says after End (the lead's review, 29 Nov 2026: it said "Saved" while nothing was kept, signed out
     * on the phone). `sent`: the phone has someone signed in and the event is queued for it.
     */
    static String[] savedWords(boolean sent, String saved) {
        return sent ? new String[] { "Saved", saved } : new String[] { "Not saved", "Sign in on your phone." };
    }

    /** The weight on the watch: "—" while a "by feel" lift has none set yet, else the number. */
    static String kgShown(double kg, boolean byFeel) { return byFeel && kg <= 0 ? "—" : kgText(kg); }

    /**
     * Whether a set sends its weight to the phone: only for a lift with a weight, only where he changed it (or the set
     * went back to the plan after a changed one), and never the empty weight of a "by feel" lift he has not set.
     */
    static boolean sendsKg(boolean weighted, boolean byFeel, boolean planOnly, double kg, double planned) {
        if (!weighted || (byFeel && kg <= 0)) return false;
        return planOnly || kg != planned;
    }

    /**
     * WHERE BACK GOES FROM EACH SCREEN (his watch report, 29 Nov 2026: Back did not step back). "exit" lets Wear OS close
     * the app (Home only, and the cardio start when there is no lifting, which is the home then); "stay" keeps the ended
     * cardio's screen, because leaving there loses the log. It never ends or discards a workout: a running one keeps
     * running on Home.
     */
    static String backTarget(String screen, boolean hasLifting, boolean resting, boolean liftHasSets) {
        switch (screen) {
            case "HOME": return "exit";
            case "CARDIO_START": return hasLifting ? "HOME" : "exit";
            case "EDIT": return "LOG";
            case "LIST": return resting ? "REST" : "LIFT";
            case "LOG": return liftHasSets ? "HOME" : "NEXT";
            case "EFFORT": return "CARDIO_DONE";
            case "CARDIO_DONE": return "stay";
            default: return "HOME";
        }
    }

    /** "100", "47.5": the weight as the phone's box takes it. */
    static String kgText(double kg) {
        return kg == Math.rint(kg) ? String.valueOf((long) kg) : String.valueOf(Math.round(kg * 10) / 10.0);
    }

    /** The load line with the weight he chose: "100 kg" becomes "90 kg", "20 kg per hand" "18 kg per hand". */
    static String loadWith(String load, double kg) {
        if (load == null || load.isEmpty()) return kgText(kg) + " kg";
        return load.replaceFirst("^\\s*\\d+(\\.\\d+)?", kgText(kg));
    }

    /** The count alone, as the set line prints it beside "3 ×": "10", or "30s" for a hold (28 Nov 2026, his mock). */
    /**
     * The set line's number size, so "3 × 10 @ 100kg" fits across the round face on ONE line (his gym photo, 27 Nov 2026:
     * a weight that did not fit wrapped one letter per line, "4 / 0 / k / g"). Counted in characters of the mono face,
     * the unit at half size: 26sp up to 10, 22sp up to 13, else 18sp.
     */
    static int setLineSp(int sets, String count, String kg, String unit) {
        double chars = (sets + " ×").length() + count.length() + 1 + kg.length() + (unit == null ? 0 : unit.length() / 2.0);
        return chars <= 10 ? 26 : chars <= 13 ? 22 : 18;
    }

    static String countText(int value, String reps) {
        return timed(reps) ? value + "s" : String.valueOf(value);
    }

    /**
     * The weight split for the set line (his mock, "3 × 10 @ 100kg"): the number he can tap, its unit small beside it,
     * and what else the load says ("per hand", "single side") for the line under it. "16 kg (single side)" gives
     * {"16", "kg", "single side"}; an empty load gives {number, "kg", ""}.
     */
    static String[] loadParts(String load, double kg) {
        String rest = load == null ? "" : load.replaceFirst("^\\s*\\d+(\\.\\d+)?\\s*", "").trim();
        String unit = "kg", extra = "";
        if (!rest.isEmpty()) {
            int sp = rest.indexOf(' ');
            unit = sp < 0 ? rest : rest.substring(0, sp);
            extra = sp < 0 ? "" : rest.substring(sp + 1).replaceAll("[()]", "").trim();
        }
        return new String[] { kgText(kg), unit, extra };
    }

    /** The count as words: "10 reps", "1 rep", "30s". */
    static String repsText(int value, String reps) {
        if (timed(reps)) return value + "s";
        return value == 1 ? "1 rep" : value + " reps";
    }

    // ------------------------------------------------------------ rest

    /** The rest after a nudge (his −15s / +15s): never below zero left, never above ten minutes in all. */
    static long nudgeRestMs(long leftMs, int dir) {
        long v = leftMs + dir * 15_000L;
        return Math.max(0, Math.min(600_000L, v));
    }

    /** A short buzz this long before the rest ends, so he is under the bar when it does; none on a rest under 30s. */
    static long warnBeforeMs(long totalMs) { return totalMs >= 30_000L ? 10_000L : 0; }

    /** The exercise after x with sets left: where "Next exercise" goes, or null when x is the last one left. */
    static TodayStore.Exercise after(List<TodayStore.Exercise> all, TodayStore.Exercise x, State st) {
        boolean past = false;
        for (TodayStore.Exercise e : all) {
            if (past && open(e, st)) return e;
            if (e.id.equals(x.id)) past = true;
        }
        return null;
    }

    /** The lift screen's kicker: "next exercise up" on a new exercise's first set, "next set" on the rest of it. */
    static String liftKicker(int setNumber) { return setNumber == 1 ? "NEXT EXERCISE UP" : "NEXT SET"; }

    /** The one tap: "Log set · rest 2:00", or "Log set" when the plan gives this exercise no rest. */
    static String logLabel(TodayStore.Exercise x) {
        return x.restSeconds > 0 ? "Log set · rest " + duration(x.restSeconds * 1000L) : "Log set";
    }

    /** The rest's main button: more of the same exercise, or the next one. */
    static String restButton(boolean same) { return same ? "Next set" : "Next exercise"; }

    /** The line under the rest clock. */
    static String restLine(TodayStore.Exercise x, int setNumber, boolean same) {
        return same ? "Then set " + setNumber + " of " + x.sets + " · " + x.name
            : "Next exercise up: " + x.name + " · " + prescription(x);
    }

    /** "3 × 10 @ 100 kg", "3 × 8-12", "3 × 30s" — the phone's prescription, as the Exercise tab prints it. */
    static String prescription(TodayStore.Exercise x) {
        String base = x.sets + " × " + x.reps;
        return x.load == null || x.load.isEmpty() ? base : base + " @ " + x.load;
    }

    /** "1:05", "12:30", "1:02:03". */
    static String duration(long ms) {
        long s = Math.max(0, ms / 1000);
        if (s >= 3600) return String.format(Locale.UK, "%d:%02d:%02d", s / 3600, (s / 60) % 60, s % 60);
        return String.format(Locale.UK, "%d:%02d", s / 60, s % 60);
    }

    /**
     * THE TIME MOVING, WRIST DOWN (his device test, 29 Nov 2026, W14: during cardio the dimmed screen showed only the
     * clock). Ambient redraws once a minute, so whole minutes ("12 min", "1 h 05 min"), never seconds that would stand
     * still; a pause says so.
     */
    static String ambientElapsed(long activeMs, boolean paused) {
        long m = Math.max(0, activeMs / 60_000);
        String t = m >= 60 ? String.format(Locale.UK, "%d h %02d min", m / 60, m % 60) : m + " min";
        return paused ? "Paused · " + t : t;
    }

    // ------------------------------------------------------------ the redesigned screens (28 Nov 2026, his approved design)

    /**
     * SET 3 AFTER A CHANGED SET 2 (his brief 28 Nov 2026: "use the PLAN for now, behind one clearly named setting ... I
     * haven't decided"). false: every set opens on the plan's reps and weight, whatever the set before it was changed to.
     * true: a number changed on the watch carries to the exercise's next sets (the watch as it was before the redesign).
     * Changing it means a new watch build.
     */
    static final boolean CARRY_CHANGED_SET_TO_NEXT_SET = false;

    /** "Lower Body & Core" as two lines, the second drawn in mint: split before "&", else at the last space. */
    static String[] titleLines(String title) {
        String t = title == null ? "" : title.trim();
        int amp = t.indexOf(" & ");
        if (amp > 0) return new String[] { t.substring(0, amp), t.substring(amp + 1) };
        int cut = t.lastIndexOf(' ');
        if (cut > 0) return new String[] { t.substring(0, cut), t.substring(cut + 1) };
        return new String[] { "", t };
    }

    /** "TODAY · FRIDAY". */
    static String todayKicker(java.util.Calendar day) {
        String[] names = { "SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY" };
        return "TODAY · " + names[day.get(java.util.Calendar.DAY_OF_WEEK) - 1];
    }

    /**
     * The session's length, about (the phone sends none): each set about 40 seconds of work and its rest, rounded to the
     * minute. "~42 min".
     */
    static int estimateMinutes(List<TodayStore.Exercise> all) {
        long s = 0;
        for (TodayStore.Exercise x : all) s += (long) x.sets * (40 + Math.max(0, x.restSeconds));
        return (int) Math.max(1, Math.round(s / 60.0));
    }

    static String sessionLine(List<TodayStore.Exercise> all) {
        return "~" + estimateMinutes(all) + " min · " + all.size() + (all.size() == 1 ? " exercise" : " exercises");
    }

    /** "EXERCISE 1 OF 6": where this exercise sits in the plan's order. */
    static String exerciseOf(List<TodayStore.Exercise> all, TodayStore.Exercise x) {
        int i = 0;
        for (int k = 0; k < all.size(); k++) if (all.get(k).id.equals(x.id)) i = k;
        return "EXERCISE " + (i + 1) + " OF " + all.size();
    }

    /** "3 sets × 9 reps", "3 sets × 8-12 reps", "3 sets × 30s". */
    static String setsLine(TodayStore.Exercise x) {
        String reps = x.reps == null ? "" : x.reps.trim();
        String count = timed(reps) ? plannedReps(reps) + "s" : reps + (reps.equals("1") ? " rep" : " reps");
        return x.sets + (x.sets == 1 ? " set × " : " sets × ") + count;
    }

    /** "SET 1 OF 3". */
    static String setOf(int setNumber, int sets) { return "SET " + setNumber + " OF " + sets; }

    /** "× 9 reps", "× 1 rep", "× 30s". */
    static String repsLine(int value, String reps) { return "× " + repsText(value, reps); }

    /** The grey line under the set: the set before it as done on the watch ("Set 1: 47.5 kg × 9"), or nothing. */
    static String previousLine(int setNumber, double kg, int reps, boolean weighted, String plannedReps) {
        if (setNumber <= 1 || reps <= 0) return "";
        String count = timed(plannedReps) ? reps + "s" : String.valueOf(reps);
        return "Set " + (setNumber - 1) + ": " + (weighted ? kgText(kg) + " kg × " : "× ") + count;
    }

    /** The line under the rest clock: "Next: set 2 of 3", or the next exercise's name. */
    static String restNext(TodayStore.Exercise next, int setNumber, boolean same) {
        return same ? "Next: set " + setNumber + " of " + next.sets : "Next: " + next.name;
    }

    static final String LAST_REST_LINE = "That was your last set";

    /** "1,234 steps", or "" when this activity records none (steps < 0: a bike, a row). */
    static String stepsLine(long steps) {
        if (steps < 0) return "";
        return String.format(Locale.UK, "%,d %s", steps, steps == 1 ? "step" : "steps");
    }

    /** The parts that are there, joined: "0.4 km · 512 steps". */
    static String joined(String a, String b) { return a.isEmpty() ? b : b.isEmpty() ? a : a + " · " + b; }

    /** "18 sets · 6 exercises". */
    static String summaryLine(int sets, int exercises) {
        return sets + (sets == 1 ? " set · " : " sets · ") + exercises + (exercises == 1 ? " exercise" : " exercises");
    }

    /** "4,860 kg lifted". */
    static String liftedLine(double kg) { return String.format(Locale.UK, "%,d kg lifted", Math.round(kg)); }

    /** The heart-rate pill's second line, one short word that fits the curved pill (his ruling, 29 Nov 2026: "go with Base ·
     *  Tempo · Threshold · Peak", over "Warm-Up, Fat Burn, Aerobic" the same day; zone 1 Recovery, from the same list). */
    static String zoneName(int zone) {
        switch (zone) {
            case 1: return "Recovery";
            case 2: return "Base";
            case 3: return "Tempo";
            case 4: return "Threshold";
            case 5: return "Peak";
            default: return "";
        }
    }

    static String zoneLine(int zone) { return zone <= 0 ? "" : zoneName(zone); }

    /** The summary's line: "Base for 12 min", in the zone's own word (his device check, 29 Nov 2026: it said "Zone 1"). */
    static String zoneSummary(int zone, int minutes) { return zone > 0 && minutes > 0 ? zoneName(zone) + " for " + minutes + " min" : ""; }

    /** A hold this long ends a paused cardio session ("Hold to end", so a wet wrist cannot). */
    static final long HOLD_TO_END_MS = 1500;

    /** The weight and reps a fresh set opens on: the plan's unless the setting carries his change. */
    static boolean carryChange() { return CARRY_CHANGED_SET_TO_NEXT_SET; }
}
