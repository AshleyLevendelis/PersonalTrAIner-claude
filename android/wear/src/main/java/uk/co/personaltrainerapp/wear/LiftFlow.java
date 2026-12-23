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
        /** Build-up row n of x logged on the watch today (sent to the phone; the phone's own saved rows come in x.warmSaved). */
        default boolean warmTicked(TodayStore.Exercise x, int n) { return false; }
        /**
         * Build-up row n sent from the watch with NO WEIGHT (the lead's review N3): waiting for its weight on the phone.
         * The watch moves past it but never counts it done; the phone's save makes it done.
         */
        default boolean warmWaiting(TodayStore.Exercise x, int n) { return false; }
        /** "Skip warm-ups" tapped on the watch for x today: straight to Set 1, nothing logged. */
        default boolean warmSkipped(TodayStore.Exercise x) { return false; }
    }

    static boolean open(TodayStore.Exercise x, State st) { return st.done(x) < x.sets && !st.skipped(x); }

    /** The exercise he picked while it has sets left, else the phone's, else the first with sets left in the plan's order. */
    // ------------------------------------------------------------ a timed hold (his live session 4 Dec 2026)

    /*
     * "Side Plank 2 x 40-55s" showed "Log set" and "40", which reads as reps. A hold is seconds, and the watch runs it:
     * "Start 40s" (the low end of the range), a get-ready, the hold counting down, a buzz at the start and the end,
     * then the set is logged with the seconds held; Stop logs the seconds reached. Per side: one side, a get-ready to
     * switch, the other, and the set holds the shorter side. The phone's row runs the same rule (hold-countdown.ts),
     * held equal by test:watch-flow.
     */
    static final int HOLD_READY_S = 5;
    static final int HOLD_READY = 0, HOLD_ON = 1, HOLD_DONE = 2;

    /** A hold's seconds as words: "40-55s" is "40-55 s", "30s" is "30 s". */
    static String holdRange(String reps) { return reps.trim().replaceAll("\\s*s(ec.*)?$", "").replaceAll("\\s*-\\s*", "-") + " s"; }

    /**
     * THE NEXT SET'S COUNT, the one rule the phone's box uses (the lead's review M2): the phone's next set when it sent
     * one (and the carry setting is on), else the plan's (plannedReps). A hold's seconds are this number.
     */
    static int nextReps(TodayStore.Exercise x) { return x.nextReps > 0 && !x.planOnly ? x.nextReps : plannedReps(x.reps); }

    /**
     * WHAT STOP LOGS (the lead's review M1), {seconds to log, seconds held on ONE side to offer}: a two-sided hold logs
     * the shorter side, so a side never held is never logged as held. Stopped on side 1, during the switch, or in side
     * 2's first second, only one side was held: {0, seconds} and the watch asks "Log 40 s (one side)" or "Discard".
     * Before any hold, nothing.
     */
    static int[] holdStop(long ms, int target, boolean perSide) {
        int[] h = holdAt(ms, target, perSide);
        if (h[0] == HOLD_DONE) return new int[] { target, 0 };
        if (!perSide) return new int[] { h[0] == HOLD_ON ? h[3] : 0, 0 };
        if (h[1] == 1) return new int[] { 0, h[0] == HOLD_ON ? h[3] : 0 };
        int second = h[0] == HOLD_ON ? h[3] : 0;
        return second > 0 ? new int[] { Math.min(target, second), 0 } : new int[] { 0, target };
    }

    static final String ONE_SIDE_KICKER = "ONE SIDE ONLY";

    /** The choice after Stop with one side held: "Log 40 s (one side)". */
    static String oneSideLabel(int seconds) { return "Log " + seconds + " s (one side)"; }

    /** The day a workout belongs to: the local date it STARTED (an End after midnight finishes that day's session). */
    static String workoutDate(long startedAtWallMs, java.util.TimeZone zone) {
        java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US);
        f.setTimeZone(zone);
        return f.format(new java.util.Date(startedAtWallMs));
    }

    /** {phase, side (1 or 2), seconds left in the phase, seconds held so far} at `ms` after Start. */
    static int[] holdAt(long ms, int target, boolean perSide) {
        int sides = perSide ? 2 : 1;
        long seg = (HOLD_READY_S + (long) target) * 1000L;
        int side = (int) Math.min(sides, Math.max(0, ms) / seg + 1);
        if (ms >= seg * sides) return new int[] { HOLD_DONE, sides, 0, target };
        long t = Math.max(0, ms) - (side - 1) * seg;
        if (t < HOLD_READY_S * 1000L) {
            return new int[] { HOLD_READY, side, (int) ((HOLD_READY_S * 1000L - t + 999) / 1000), side > 1 ? target : 0 };
        }
        int held = (int) ((t - HOLD_READY_S * 1000L) / 1000);
        return new int[] { HOLD_ON, side, target - held, side > 1 ? Math.min(target, held) : held };
    }

    /** The hold's buzzes: {ms after Start, 0 a hold starting / 1 the last one ending}. */
    static long[][] holdBuzzes(int target, boolean perSide) {
        int sides = perSide ? 2 : 1;
        long seg = (HOLD_READY_S + (long) target) * 1000L;
        long[][] out = new long[sides + 1][];
        for (int i = 0; i < sides; i++) out[i] = new long[] { i * seg + HOLD_READY_S * 1000L, 0 };
        out[sides] = new long[] { sides * seg, 1 };
        return out;
    }

    /** The Log button on a hold: "Start 40s", "Start 40s each side". */
    static String holdStart(int target, boolean perSide) { return "Start " + target + "s" + (perSide ? " each side" : ""); }

    /** Over the countdown: "GET READY", "HOLD", per side "SIDE 1 · HOLD" and "SWITCH SIDES". */
    static String holdKicker(int[] h, boolean perSide) {
        if (h[0] == HOLD_DONE) return "DONE";
        if (h[0] == HOLD_READY) return perSide && h[1] > 1 ? "SWITCH SIDES" : "GET READY";
        return perSide ? "SIDE " + h[1] + " · HOLD" : "HOLD";
    }

    /** The exercise is still on the phone's day, by its id and name (a swap keeps neither). */
    static boolean stillOnDay(TodayStore.Exercise x, List<TodayStore.Exercise> all) {
        if (x == null || all == null) return false;
        for (TodayStore.Exercise y : all) if (y.id.equals(x.id) && y.name.equals(x.name)) return true;
        return false;
    }

    static TodayStore.Exercise next(List<TodayStore.Exercise> all, State st) {
        String pick = st.chosen();
        if (pick != null) for (TodayStore.Exercise x : all) if (x.id.equals(pick) && st.done(x) < x.sets) return x;
        String now = st.now();
        if (now != null) for (TodayStore.Exercise x : all) if (x.id.equals(now) && open(x, st)) return x;
        for (TodayStore.Exercise x : all) if (open(x, st)) return x;
        return null;
    }

    /**
     * Sets done on the watch's screens: the phone's count and the sets it does not hold yet (an Undo it has not heard is one
     * fewer), never below none or past the lift's sets.
     */
    static int doneCount(int phoneDone, int uncounted, int sets) { return Math.max(0, Math.min(sets, phoneDone + uncounted)); }

    // ------------------------------------------------------------ the build-up (his gym report, 1 Dec 2026)

    /*
     * "THE WATCH DOESN'T SHOW WARM UP SETS. For example deadlifts went straight to my working sets on the watch." The
     * phone draws a box for every set, the build-up first and marked, never counted (his 17 Sep ruling). The watch now
     * follows it: each build-up row comes before Set 1, labelled "WARM-UP 1 OF 3", with its own weight and reps, and is
     * never counted in "SET N OF M". Logged on the watch, it is saved by the phone row's own "Warm-up N" tick, so it is
     * stored as a warm-up and never counts toward the weight going up, a best or volume.
     *
     * Only BEFORE the first working set, as the phone's own build-up rest is (warmup-rest.ts): once Set 1 is logged,
     * anywhere, the build-up is behind him and the watch never goes back to it.
     */

    /*
     * BY NUMBER, NEVER A COUNT (1 Dec 2026, the lead's review S1). The phone sends each row it draws with its number
     * (its tick is "Warm-up n") and whether it is saved; a row is open until the phone has saved it or the watch has
     * sent it. Ticking Warm-up 2 alone on the phone leaves 1 and 3 open here, as there.
     */

    /** Row i's number ("Warm-up n"): the phone's, else its place. */
    static int warmNumberAt(TodayStore.Exercise x, int i) { return x.warmN != null && i < x.warmN.length ? x.warmN[i] : i + 1; }

    /** Row i is still to do: not saved on the phone, not sent from the watch. */
    static boolean warmOpenAt(TodayStore.Exercise x, State st, int i) {
        boolean saved = x.warmSaved != null && i < x.warmSaved.length && x.warmSaved[i];
        int n = warmNumberAt(x, i);
        return !saved && !st.warmTicked(x, n) && !st.warmWaiting(x, n);
    }

    /** Row i is done: saved on the phone or logged from the watch, never one only waiting for its weight. */
    static boolean warmDoneAt(TodayStore.Exercise x, State st, int i) {
        boolean saved = x.warmSaved != null && i < x.warmSaved.length && x.warmSaved[i];
        return saved || st.warmTicked(x, warmNumberAt(x, i));
    }

    /** What the watch says when a row with no weight is sent: the phone asks for it. */
    static final String TYPE_WEIGHT_ON_PHONE = "Type its weight on your phone";

    /** Build-up rows still to do on the watch before Set 1: 0 once a working set is logged or he skipped them. */
    static int warmupsLeft(TodayStore.Exercise x, State st) {
        int total = x.warmReps == null ? 0 : x.warmReps.length;
        if (total == 0 || st.done(x) > 0 || st.warmSkipped(x)) return 0;
        int left = 0;
        for (int i = 0; i < total; i++) if (warmOpenAt(x, st, i)) left++;
        return left;
    }

    /** Whether x's next row is a build-up row. */
    static boolean onWarmup(TodayStore.Exercise x, State st) { return warmupsLeft(x, st) > 0; }

    /** The build-up row due: the first open one's own number (its tick's), 1 for the first. */
    static int warmupNumber(TodayStore.Exercise x, State st) {
        for (int i = 0; i < x.warmReps.length; i++) if (warmOpenAt(x, st, i)) return warmNumberAt(x, i);
        return warmNumberAt(x, Math.max(0, x.warmReps.length - 1));
    }

    /** The open rows' numbers in order: what "Log all" logs, exactly the phone's open rows. */
    static int[] openWarmupNumbers(TodayStore.Exercise x, State st) {
        int[] out = new int[warmupsLeft(x, st)];
        int k = 0;
        for (int i = 0; i < x.warmReps.length && k < out.length; i++) if (warmOpenAt(x, st, i)) out[k++] = warmNumberAt(x, i);
        return out;
    }

    /** The array index of row number n, or -1. */
    static int warmIndexOf(TodayStore.Exercise x, int n) {
        for (int i = 0; i < x.warmReps.length; i++) if (warmNumberAt(x, i) == n) return i;
        return -1;
    }

    /** Where row n sits among the rows ("WARM-UP 2 OF 3"): its place, 1 for the first. */
    static int warmupPlace(TodayStore.Exercise x, int n) { return warmIndexOf(x, n) + 1; }

    /** "WARM-UP 1 OF 3": its own count, never the working sets'. */
    static String warmupOf(int n, int total) { return "WARM-UP " + n + " OF " + total; }

    /** The row's weight, or -1 when it has none (a bodyweight build-up). */
    static double warmupKg(TodayStore.Exercise x, int n) {
        int i = warmIndexOf(x, n);
        return x.warmKg == null || i < 0 || i >= x.warmKg.length || Double.isNaN(x.warmKg[i]) ? -1 : x.warmKg[i];
    }

    static int warmupReps(TodayStore.Exercise x, int n) { int i = warmIndexOf(x, n); return i < 0 ? 0 : x.warmReps[i]; }

    /**
     * A BUILD-UP ROW WITH NO WEIGHT ON A LIFT THAT TAKES ONE (the lead's review S3): one he added on the phone and has
     * not typed. Its tick waits for a weight there, so the watch says "Weight by feel" (as the rest screen does), never
     * "Bodyweight", and does not count it done until the phone has saved it.
     */
    static boolean warmupByFeel(TodayStore.Exercise x, int n) { return warmupKg(x, n) < 0 && (x.kg >= 0 || x.byFeel); }

    /**
     * The rest after build-up row n, ms. None between build-up rows (the next is changing plates, not resting); after the
     * LAST one, the phone's short rest before Set 1 (warmup-rest.ts, sent as warmRest). Skippable like any rest.
     */
    static long restAfterWarmupMs(TodayStore.Exercise x, State st) {
        return warmupsLeft(x, st) <= 1 ? Math.max(0, x.warmRest) * 1000L : 0;
    }

    /** The one tap on the build-up row due. */
    static String warmupLogLabel(TodayStore.Exercise x, State st) {
        long rest = restAfterWarmupMs(x, st);
        return rest > 0 ? "Log warm-up · rest " + duration(rest) : "Log warm-up";
    }

    /**
     * ALL OF THE BUILD-UP IN ONE TAP, the phone's own words (his 2 Nov 2026 ruling, "One tap for all": "Log all N
     * warm-ups" logs every open row as written). Offered, as on the phone, only with two or more rows open; else "".
     */
    static String logAllLabel(int left) { return left >= 2 ? "Log all " + left + " warm-ups" : ""; }

    /** Straight to Set 1, nothing logged: what the phone allows by ticking Set 1 with the build-up still open. */
    static final String SKIP_WARMUPS = "Skip warm-ups";

    /** The line under a build-up row: what it builds toward. "Then set 1 of 3 · 95 kg". */
    static String warmupThen(TodayStore.Exercise x, double workingKg) {
        String base = "Then set 1 of " + x.sets;
        return workingKg >= 0 ? base + " · " + kgText(workingKg) + " kg" : base;
    }

    // ------------------------------------------------------------ the set as done (his ruling "Adjust reps and weight")

    /** A held exercise ("30s", "45 s"): its count is seconds, stepped in fives. */
    static boolean timed(String reps) { return reps != null && reps.trim().matches("\\d+(\\s*-\\s*\\d+)?\\s*s(ec.*)?"); }

    /**
     * The count the phone's own box would save untouched (set-row.ts tickedRepsFor): the TOP of a rep range, "8-12" is 12
     * (his 11 Dec 2026, "a ticked set counts as the prescribed reps"; the watch still offered the bottom on a lift the phone
     * was not on, and 23 Dec 2026 it is what gets saved); a time or a distance keeps its first number.
     */
    static int plannedReps(String reps) {
        String label = reps == null ? "" : reps.trim();
        java.util.regex.Matcher r = java.util.regex.Pattern.compile("(\\d+)\\s*-\\s*(\\d+)").matcher(label);
        if (r.matches()) return Integer.parseInt(r.group(2));
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\\d+").matcher(label);
        return m.find() ? Integer.parseInt(m.group()) : 0;
    }

    /** One step of the count: a rep, or five seconds; never below one step. */
    static int stepReps(int value, int dir, String reps) {
        int step = timed(reps) ? 5 : 1;
        return Math.max(step, value + dir * step);
    }

    /**
     * One step of the weight; never below 0. ANY WEIGHT THE PHONE WOULD TAKE CAN BE REACHED (his report, 3 Dec 2026: "If
     * it's on 14kg and I want to log 15kg I can't, it jumps to 16kg. Or if I want to log 91.25kg I can't"): the − / +
     * move by the lift's usual jump (the phone sends 1 kg for dumbbells and kettlebells, 2.5 kg for bars and machines),
     * the bezel by FINE_KG, and the weight sits on a quarter-kilo grid (it was rounded to the half, so 91.25 was out of
     * reach whatever the step).
     */
    static double stepKg(double kg, int dir, double step) {
        double s = step > 0 ? step : 2.5;
        // A TYPED WEIGHT OFF THE GRID (47.3) goes first to the nearest grid value in that direction, never past it
        // (the lead's S5): 47.25 on −, 47.5 on +.
        double grid = kg * 4;
        if (Math.abs(grid - Math.rint(grid)) > 1e-6) return Math.max(0, (dir > 0 ? Math.ceil(grid) : Math.floor(grid)) / 4.0);
        double v = Math.round((kg + dir * s) * 4) / 4.0;
        return Math.max(0, v);
    }

    /** The bezel's step for a weight: a quarter kilo, so 15 from 14 and 91.25 from 90 are both a few clicks away. */
    static final double FINE_KG = 0.25;

    /**
     * What the watch says after End (the lead's review, 29 Nov 2026: it said "Saved" while nothing was kept, signed out
     * on the phone). `sent`: the phone has someone signed in and the event is queued for it.
     */
    static String[] savedWords(boolean sent, String saved) { return savedWords(sent, 0, "", saved); }

    /**
     * ...and NEVER "on your phone" FOR WHAT THE PHONE HAS NOT SAVED (his report 13 Dec 2026: ending with no connection;
     * 23 Dec 2026: a phone in reach with the app closed). `waiting`: events still in the watch's outbox, gone to the phone
     * when the two are back in reach. `left`: what the phone has been sent and not saved yet, in words ("" for nothing).
     */
    static String[] savedWords(boolean sent, int waiting, String left, String saved) {
        if (!sent) return new String[] { "Not saved", "Sign in on your phone." };
        if (waiting > 0) return new String[] { "Saved on watch", "It goes to your phone when it's back in reach." };
        return left.isEmpty() ? new String[] { "Saved", saved } : new String[] { "Saved on watch", left };
    }

    /** A cardio workout the phone has been sent, its app closed. */
    static final String OPEN_TO_LOG = "Open the app on your phone to log it.";

    /** Nobody is signed in on the phone: said, and nothing is counted. */
    static final String NOT_SENT = "Not sent: sign in on your phone";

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
     * THE SCREEN STAYS ON WHILE IT IS BEING USED FOR A WORKOUT (his watch report, 4 Dec 2026: "The watch screen goes off
     * too quickly when using it. We need to keep it awake"), and only then (his "make sure it doesn't drain the battery"):
     * a countdown he is watching stays on until it ends (a rest, a hold, the phone's running timer: each ends on its own);
     * a set being logged or edited and live cardio stay on for KEEP_ON_IDLE_MS after his last touch or the screen
     * changing, then the watch's own timeout takes it to the ambient view, which still shows the workout. Home, lists,
     * setup, summaries: the watch's normal timeout. Ambient itself never keeps the screen on.
     */
    static final long KEEP_ON_IDLE_MS = 2 * 60 * 1000;

    /** `timerLive`: the phone's timer is counting (PhoneTimer.counting), never one paused or finished. */
    /** How much longer the screen is kept on from now (ms), 0 for the watch's normal timeout, -1 for "until it ends". */
    static long keepOnFor(String screen, boolean workoutRunning, boolean resting, boolean holdRunning, boolean timerLive,
                          boolean cardioPaused, boolean ambient, long sinceActivityMs) {
        if (ambient) return 0;
        boolean countdown = ("REST".equals(screen) && workoutRunning && resting)
                || ("HOLD".equals(screen) && workoutRunning && holdRunning)
                || ("TIMER".equals(screen) && timerLive);
        if (countdown) return -1;
        // A TIMER PAUSED OR FINISHED (23 Dec 2026) is held for the two minutes only, never until someone presses Reset.
        boolean using = (("LOG".equals(screen) || "EDIT".equals(screen)) && workoutRunning) || "TIMER".equals(screen)
                || ("CARDIO".equals(screen) && workoutRunning && !cardioPaused);
        if (!using) return 0;
        long left = KEEP_ON_IDLE_MS - Math.max(0, sinceActivityMs);
        return left > 0 ? left : 0;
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
            case "TIMER": return hasLifting ? "LIFT" : "HOME";
            case "SETUP": return "TIMERS";
            default: return "HOME";
        }
    }

    /** "100", "47.5": the weight as the phone's box takes it. */
    static String kgText(double kg) {
        // To the hundredth, so the number shown is the number sent (91.25 was shown "91.3": his report 3 Dec 2026).
        return kg == Math.rint(kg) ? String.valueOf((long) kg) : String.valueOf(Math.round(kg * 100) / 100.0);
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
        return timed(reps) ? value + " s" : String.valueOf(value);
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
        if (timed(reps)) return value + " s hold";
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
        String base = x.sets + " × " + (timed(x.reps) ? holdRange(x.reps) : x.reps);
        return x.load == null || x.load.isEmpty() ? base : base + " @ " + x.load;
    }

    /** Beside a time taken: "min", or nothing once it reads in hours ("1:14:00 min" said minutes of an hour and touched the ring). */
    static String minWord(long ms) { return ms >= 3_600_000L ? "" : "min"; }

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
        // A LONG NAME IS SHARED BETWEEN THE LINES (23 Dec 2026): "Single-Arm Half-Kneeling Landmine" over "Press" shrank
        // the first line to under half its size.
        if (cut > LONG_LINE) return evenLines(t);
        if (cut > 0) return new String[] { t.substring(0, cut), t.substring(cut + 1) };
        return new String[] { "", t };
    }

    /** A first line longer than this is shared out over both. */
    static final int LONG_LINE = 18;

    /** Broken at the space that leaves the longer line shortest; one line when there is no space. */
    static String[] evenLines(String t) {
        int best = -1, longest = Integer.MAX_VALUE;
        for (int i = t.indexOf(' '); i > 0; i = t.indexOf(' ', i + 1)) {
            int l = Math.max(i, t.length() - i - 1);
            if (l < longest) { longest = l; best = i; }
        }
        return best < 0 ? new String[] { "", t } : new String[] { t.substring(0, best), t.substring(best + 1) };
    }

    /** "Assisted Pull-Up Machine", "40 kg assist": the weight takes some of him off the bar, so it is never weight lifted. */
    static boolean assisted(TodayStore.Exercise x) { return x.load != null && x.load.toLowerCase(Locale.UK).contains("assist"); }

    /** The workout's name on screen: the watch's own "Bike" is "Cycle"; anything else as it is. */
    static String activityName(String activity) { return "Bike".equals(activity) ? "Cycle" : activity == null ? "" : activity; }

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
        // A WORKOUT OF HIS OWN BESIDE THE PLAN'S (WA1, 19 Dec 2026): its lifts are counted among themselves, under its
        // name ("HOTEL WORKOUT · 1 OF 4"), so he can see which workout he is in.
        String part = x.part == null ? "" : x.part.trim();
        int i = 0, n = 0;
        for (TodayStore.Exercise e : all) {
            if (!part.equals(e.part == null ? "" : e.part.trim())) continue;
            if (e.id.equals(x.id)) i = n;
            n++;
        }
        boolean mixed = false;
        for (TodayStore.Exercise e : all) if (!part.equals(e.part == null ? "" : e.part.trim())) mixed = true;
        if (!part.isEmpty() && mixed) return part.toUpperCase(java.util.Locale.UK) + " · " + (i + 1) + " OF " + n;
        return "EXERCISE " + (i + 1) + " OF " + n;
    }

    /** "3 sets × 9 reps", "3 sets × 8-12 reps", a hold "2 sets × 40-55 s" ("each side" where the plan holds each side). */
    static String setsLine(TodayStore.Exercise x) {
        String reps = x.reps == null ? "" : x.reps.trim();
        String count = timed(reps) ? holdRange(reps) + (x.perSide ? " each side" : "") : reps + (reps.equals("1") ? " rep" : " reps");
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

    /*
     * WHAT COMES NEXT, DURING THE REST, ENOUGH TO SET UP WITHOUT THE PHONE (his watch report, 1 Dec 2026: "The watch
     * doesn't show what the next exercise [is] during a rest, so you still have to look at the phone to prepare for the
     * next set or exercise"). The rest showed only "Next: Dumbbell Leg Curl". Now: which set, the weight with its unit
     * ("per hand" where the phone says it) and the reps, the SAME numbers the next set's screen opens on (the phone's
     * next set: the nudged weight, the copied reps), never the plan's raw figure where the phone shows another.
     */

    /** "Set 2 of 3", or "Warm-up 1 of 2" when the next row is a build-up row. */
    static String upNextSet(TodayStore.Exercise x, State st) {
        if (onWarmup(x, st)) return "Warm-up " + warmupPlace(x, warmupNumber(x, st)) + " of " + x.warmReps.length;
        return "Set " + Math.min(x.sets, st.done(x) + 1) + " of " + x.sets;
    }

    /**
     * "22 kg per hand × 9", "100 kg × 6", "Bodyweight × 12", "BW + 10 kg × 8", "Bodyweight × 30s". `workKg` and
     * `workReps` are the next working set's as its screen shows them (workKg < 0: no weight); a build-up row brings its own.
     */
    static String upNextLoad(TodayStore.Exercise x, State st, double workKg, int workReps) {
        boolean warm = onWarmup(x, st);
        double kg = warm ? warmupKg(x, warmupNumber(x, st)) : workKg;
        int reps = warm ? warmupReps(x, warmupNumber(x, st)) : workReps;
        String count = timed(x.reps) ? reps + "s" : String.valueOf(reps);
        if (kg >= 0 && !(x.byFeel && kg <= 0)) {
            String[] p = loadParts(x.load, kg);
            return p[0] + " " + p[1] + (p[2].isEmpty() ? "" : " " + p[2]) + " × " + count;
        }
        if (x.byFeel || (warm && warmupByFeel(x, warmupNumber(x, st)))) return "Weight by feel × " + count;
        String body = x.load == null || x.load.isEmpty() || x.load.equalsIgnoreCase("BW") ? "Bodyweight" : x.load;
        return body + " × " + count;
    }

    /** One line, for the rest's notification with the screen off: "Dumbbell Leg Curl · Set 1 of 3 · 22 kg × 9". */
    static String upNextLine(TodayStore.Exercise x, State st, double workKg, int workReps) {
        return x.name + " · " + upNextSet(x, st) + " · " + upNextLoad(x, st, workKg, workReps);
    }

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

    /*
     * HOW DID THAT FEEL, ON THE WATCH (W-C 6, the lead's list): the phone's own question after a lift's last working
     * set, the same three answers in its words (coach-voice effortLabel). The answer goes to the phone, which presses
     * that lift's own answer button, so it is saved where the phone's is (lift-effort, the last working set's effort).
     */
    static final String EFFORT_ASK = "How did that feel?";
    static final String[] EFFORTS = { "easy", "right", "hard" };

    static String effortLabel(String effort) { return "easy".equals(effort) ? "Too easy" : "right".equals(effort) ? "About right" : "Too hard"; }

    /** Asked once every working set of a lift the phone would ask about is done. */
    static boolean asksEffort(boolean ask, int done, int sets) { return ask && sets > 0 && done >= sets; }

    /**
     * HEART RATE RECOVERY IN THE REST (W-C 7, the lead's list): how far the heart rate has come down since the set
     * ended, "−22 bpm", shown and never judged (no "good" or "slow"). Only with a reading at the set's end and a fresh
     * one now, and from 10 s into the rest (before that it is still the set). A rise shows as one ("+4 bpm").
     */
    static String recovery(int startBpm, int nowBpm, long sinceMs) {
        if (startBpm <= 0 || nowBpm <= 0 || sinceMs < 10_000) return "";
        int d = nowBpm - startBpm;
        return (d < 0 ? "\u2212" + (-d) : d > 0 ? "+" + d : "\u00b10") + " bpm since your set";
    }

    /** Under the three answers: said when the watch's own answer is not yet the one the phone holds (the lead's M5). */
    static String effortStatus(String sent, String phoneHolds) {
        return sent == null || sent.isEmpty() || sent.equals(phoneHolds) ? "" : "Not saved on your phone yet";
    }
}
