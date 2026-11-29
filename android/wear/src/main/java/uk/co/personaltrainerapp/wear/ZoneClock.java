package uk.co.personaltrainerapp.wear;

import java.util.ArrayList;
import java.util.List;

/**
 * TIME IN EACH HEART RATE ZONE, AND THE AVERAGE, THAT STOP WHILE PAUSED (his device test, 29 Nov 2026, B11: Walk,
 * Pause about 40 s, Resume, End read "1:14 min" and "Zone 1 for 2 min"). A reading counts for the time until the next
 * one, never longer than {@link #LONGEST_HOLD_MS}; the last counts up to the end. A pause closes the zone running at
 * its start, readings timed inside a pause count for nothing (no zone time, no average, no highest), and no time is
 * carried across a pause. Plain Java with no Android in it, so test:watch-flow runs it with the JDK.
 */
final class ZoneClock {
    /** A reading counts for the time until the next one, never longer (the phone's LONGEST_HOLD_MS): a gap is not effort. */
    static final long LONGEST_HOLD_MS = 5 * 60 * 1000;

    private final long[] ms = new long[5];
    private int lastZone;
    private long lastAt;
    private long pausedAt;
    private final List<long[]> pauses = new ArrayList<>();
    private long sum;
    private int count;
    private int max;

    void reset() {
        java.util.Arrays.fill(ms, 0);
        lastZone = 0; lastAt = 0; pausedAt = 0; pauses.clear(); sum = 0; count = 0; max = 0;
    }

    /** The workout paused at `at` (wall clock): the zone running is counted up to here and then stops. */
    void pause(long at) {
        if (pausedAt > 0) return;
        credit(at);
        lastZone = 0;
        pausedAt = at;
    }

    /** The workout resumed at `at`: nothing counts until the next reading. */
    void resume(long at) {
        if (pausedAt == 0) return;
        pauses.add(new long[] { pausedAt, Math.max(pausedAt, at) });
        pausedAt = 0; // the zone was already closed at the pause, and paused readings never reopen it
    }

    boolean paused() { return pausedAt > 0; }

    /** True when `at` falls in a pause, the one still open included. */
    boolean inPause(long at) {
        if (pausedAt > 0 && at >= pausedAt) return true;
        for (long[] p : pauses) if (at >= p[0] && at < p[1]) return true;
        return false;
    }

    /** A reading of `bpm` in `zone` (0: no zone) at `at`. Returns false, and counts nothing, when it is inside a pause. */
    boolean reading(int bpm, int zone, long at) {
        if (inPause(at)) return false;
        credit(at);
        lastZone = zone; lastAt = at;
        sum += bpm; count++; max = Math.max(max, bpm);
        return true;
    }

    private void credit(long upTo) {
        if (lastZone > 0 && upTo > lastAt) ms[lastZone - 1] += Math.min(upTo - lastAt, LONGEST_HOLD_MS);
    }

    /** Time in a zone (1-5), the last reading counted up to `upTo` unless a pause has stopped it. */
    long msIn(int zone, long upTo) {
        if (zone < 1 || zone > 5) return 0;
        long m = ms[zone - 1];
        if (lastZone == zone && upTo > lastAt) m += Math.min(upTo - lastAt, LONGEST_HOLD_MS);
        return m;
    }

    /** The zone that held the most time, a tie to the lower (the phone's mostlyZone), or 0 under half a minute. */
    int mostly(long upTo) {
        int best = 0; long most = 0;
        for (int z = 1; z <= 5; z++) { long m = msIn(z, upTo); if (m > most) { most = m; best = z; } }
        return most >= 30_000 ? best : 0;
    }

    int readings() { return count; }
    int maxBpm() { return max; }
    /** The average of the readings that counted, or 0 with none. */
    long averageBpm() { return count > 0 ? Math.round(sum / (double) count) : 0; }
}
