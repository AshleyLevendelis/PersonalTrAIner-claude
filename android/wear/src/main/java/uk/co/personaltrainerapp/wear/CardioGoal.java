package uk.co.personaltrainerapp.wear;

/**
 * A TARGET FOR A FREE CARDIO WORKOUT (his C1b design, 6 Dec 2026, with my recommendation he took: "one bezel list").
 * The bezel or a tap on the goal pill walks one list: Open run, 20 / 30 / 45 / 60 min, 3 / 5 / 10 km, Zone 2, Zone 3.
 * No pace targets (his brief). Distance only on foot, where the watch's GPS measures it; a bike or a rower is offered
 * time and zones. What a target does while running (mine): time and distance buzz once when reached and the workout
 * carries on until End; a zone buzzes when the heart rate has been out of it for 15 s, at most every 30 s, two short
 * above and one long below.
 *
 * PLAIN JAVA, NO ANDROID: test:watch-screens runs it with the JDK.
 */
final class CardioGoal {
    static final String OPEN = "open", TIME = "time", DISTANCE = "distance", ZONE = "zone";

    final String kind;
    /** Seconds for time, metres for distance, the zone (1-5) for a zone; 0 when open. */
    final int value;

    CardioGoal(String kind, int value) { this.kind = kind; this.value = value; }

    static final CardioGoal NONE = new CardioGoal(OPEN, 0);

    static final int[] MINUTES = { 20, 30, 45, 60 };
    static final int[] KM = { 3, 5, 10 };
    static final int[] ZONES = { 2, 3 };

    /** Every target offered, in bezel order: open first. Distance only on foot. */
    static java.util.List<CardioGoal> options(boolean onFoot) {
        java.util.List<CardioGoal> out = new java.util.ArrayList<>();
        out.add(NONE);
        for (int m : MINUTES) out.add(new CardioGoal(TIME, m * 60));
        if (onFoot) for (int k : KM) out.add(new CardioGoal(DISTANCE, k * 1000));
        for (int z : ZONES) out.add(new CardioGoal(ZONE, z));
        return out;
    }

    /** The next target `dir` steps along the list from `index`, wrapping round. */
    static int step(int index, int dir, int count) { return ((index + dir) % count + count) % count; }

    boolean open() { return OPEN.equals(kind); }

    /** Line 1 of the goal pill: "Open run", "30 min", "5 km", "Zone 2". `verb` is the activity's ("run", "walk", "ride", "row"). */
    String label(String verb) {
        switch (kind) {
            case TIME: return (value / 60) + " min";
            case DISTANCE: return km(value) + " km";
            case ZONE: return "Zone " + value;
            default: return "Open " + verb;
        }
    }

    /** Line 2 of the goal pill: what turning the bezel does, or what this target does. */
    String hint() {
        switch (kind) {
            case TIME: return "Buzzes at " + (value / 60) + " min";
            case DISTANCE: return "Buzzes at " + km(value) + " km";
            case ZONE: return "Buzzes if you leave it";
            default: return "Turn bezel for a target";
        }
    }

    static String km(double metres) {
        double k = metres / 1000.0;
        return k == Math.rint(k) ? String.valueOf((long) k) : String.format(java.util.Locale.UK, "%.1f", k);
    }

    /** Whether a time or distance target is reached: moving time in ms, distance in metres (-1: not measured). */
    boolean reached(long movingMs, double metres) {
        if (TIME.equals(kind)) return movingMs >= value * 1000L;
        if (DISTANCE.equals(kind)) return metres >= value;
        return false;
    }

    /** The line under the clock while it runs: "Goal 30 min · 12:40 to go", "Goal reached", "Zone 2 · in zone". */
    String progress(long movingMs, double metres, int zoneNow) {
        switch (kind) {
            case TIME: {
                long left = value * 1000L - movingMs;
                return left <= 0 ? "Goal reached · " + (value / 60) + " min" : "Goal " + (value / 60) + " min · " + clock(left + 999) + " to go";
            }
            case DISTANCE: {
                if (metres < 0) return "Goal " + km(value) + " km";
                double left = value - metres;
                return left <= 0 ? "Goal reached · " + km(value) + " km" : "Goal " + km(value) + " km · " + String.format(java.util.Locale.UK, "%.1f", left / 1000.0) + " km to go";
            }
            case ZONE: {
                if (zoneNow <= 0) return "Zone " + value + " goal · waiting for heart rate";
                if (zoneNow == value) return "Zone " + value + " · in zone";
                return "Zone " + value + " goal · " + (zoneNow > value ? "ease off" : "pick it up");
            }
            default: return "";
        }
    }

    static String clock(long ms) {
        long s = Math.max(0, ms / 1000);
        return s >= 3600 ? (s / 3600) + ":" + two((s / 60) % 60) + ":" + two(s % 60) : (s / 60) + ":" + two(s % 60);
    }

    private static String two(long v) { return (v < 10 ? "0" : "") + v; }

    /** How long out of the zone before the first buzz, and the shortest gap between buzzes, ms. */
    static final long ZONE_GRACE_MS = 15_000, ZONE_GAP_MS = 30_000;

    /**
     * Whether a zone target buzzes now: "above", "below" or null. `outSince` is when the heart rate left the zone (0:
     * it is in it), `lastBuzz` the last zone buzz (0: none). No reading (zone 0) never buzzes.
     */
    String zoneNudge(int zoneNow, long outSince, long lastBuzz, long now) {
        if (!ZONE.equals(kind) || zoneNow <= 0 || zoneNow == value || outSince <= 0) return null;
        if (now - outSince < ZONE_GRACE_MS) return null;
        if (lastBuzz > 0 && now - lastBuzz < ZONE_GAP_MS) return null;
        return zoneNow > value ? "above" : "below";
    }

    /** The buzz for a reached target, and for leaving a zone above (two short) or below (one long). */
    static long[] pattern(String what) {
        if ("above".equals(what)) return new long[] { 0, 150, 120, 150 };
        if ("below".equals(what)) return new long[] { 0, 500 };
        return new long[] { 0, 400, 150, 400, 150, 400 };
    }
}
