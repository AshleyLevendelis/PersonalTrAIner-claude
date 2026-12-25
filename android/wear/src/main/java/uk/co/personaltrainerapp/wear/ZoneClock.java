package uk.co.personaltrainerapp.wear;

import java.util.ArrayList;
import java.util.List;

/**
 * TIME IN EACH HEART RATE ZONE, AND THE AVERAGE, THAT STOP WHILE PAUSED (his device test, 29 Nov 2026, B11: Walk,
 * Pause about 40 s, Resume, End read "1:14 min" and "Zone 1 for 2 min"). A reading counts for the time until the next
 * one, never longer than {@link #LONGEST_HOLD_MS}; the last counts up to the end. A pause stops the zone running at
 * its start (a reading taken before the tap but delivered after it still counts, up to the tap and no further),
 * readings timed inside a pause count for nothing (no zone time, no average, no highest), no time is carried across a
 * pause, and a reading older than the latest one counted is dropped. Plain Java with no Android in it, so test:watch-flow runs it with the JDK.
 */
final class ZoneClock {
    /** A reading counts for the time until the next one, never longer (the phone's LONGEST_HOLD_MS): a gap is not effort. */
    static final long LONGEST_HOLD_MS = 5 * 60 * 1000;

    private final long[] ms = new long[5];
    /** The zone of the latest reading counted, and when it was taken. Kept while paused: the pause caps it. */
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

    /**
     * The workout paused at `at` (wall clock). The zone running stops here: nothing is counted past it. A reading taken
     * before the tap and delivered after it (the watch batches every 5 s with the screen off) still counts up to here.
     */
    void pause(long at) {
        if (pausedAt > 0) return;
        pausedAt = at;
    }

    /** The workout resumed at `at`: the time up to the pause is counted, and nothing until the next reading. */
    void resume(long at) {
        if (pausedAt == 0) return;
        credit(pausedAt);
        long end = Math.max(pausedAt, at);
        pauses.add(new long[] { pausedAt, end });
        pausedAt = 0;
        lastZone = 0;
        // Anything older than the resume is from before or inside the pause, and is already counted or never counts.
        lastAt = Math.max(lastAt, end);
    }

    boolean paused() { return pausedAt > 0; }

    /** True when `at` falls in the open pause. A reading from a closed pause is older than the resume, so it is dropped. */
    boolean inPause(long at) {
        return pausedAt > 0 && at >= pausedAt;
    }

    /**
     * A reading of `bpm` in `zone` (0: no zone) at `at`. Returns false, and counts nothing, when it is inside a pause or
     * older than the latest reading counted (a late batch can never move the clock back).
     */
    boolean reading(int bpm, int zone, long at) {
        if (inPause(at) || at < lastAt) return false;
        credit(at);
        lastZone = zone; lastAt = at;
        sum += bpm; count++; max = Math.max(max, bpm);
        return true;
    }

    /** The open pause, if any, caps every count. */
    private long capped(long upTo) { return pausedAt > 0 ? Math.min(upTo, pausedAt) : upTo; }

    private void credit(long upTo) {
        long to = capped(upTo);
        if (lastZone > 0 && to > lastAt) ms[lastZone - 1] += Math.min(to - lastAt, LONGEST_HOLD_MS);
    }

    /** Time in a zone (1-5), the last reading counted up to `upTo`, never past an open pause. */
    long msIn(int zone, long upTo) {
        if (zone < 1 || zone > 5) return 0;
        long m = ms[zone - 1];
        long to = capped(upTo);
        if (lastZone == zone && to > lastAt) m += Math.min(to - lastAt, LONGEST_HOLD_MS);
        return m;
    }

    /** The zone that held the most time, a tie to the lower (the phone's mostlyZone), or 0 under half a minute. */
    int mostly(long upTo) {
        int best = 0; long most = 0;
        for (int z = 1; z <= 5; z++) { long m = msIn(z, upTo); if (m > most) { most = m; best = z; } }
        return most >= 30_000 ? best : 0;
    }

    /** The pauses so far, [start, end] in wall-clock ms, the open one ending at `now`. Sent to the phone with End. */
    List<long[]> pauses(long now) {
        List<long[]> all = new ArrayList<>(pauses);
        if (pausedAt > 0) all.add(new long[] { pausedAt, Math.max(pausedAt, now) });
        return all;
    }

    /** Everything counted so far as one line, for a watch app closed mid-workout (23 Dec 2026), and read back. */
    String text() {
        StringBuilder b = new StringBuilder();
        for (long m : ms) b.append(m).append(',');
        b.append(lastZone).append(',').append(lastAt).append(',').append(pausedAt).append(',').append(sum).append(',').append(count).append(',').append(max);
        for (long[] p : pauses) b.append(',').append(p[0]).append(',').append(p[1]);
        return b.toString();
    }

    void restore(String text) {
        reset();
        if (text == null || text.isEmpty()) return;
        String[] v = text.split(",");
        for (int i = 0; i < 5; i++) ms[i] = Long.parseLong(v[i]);
        lastZone = Integer.parseInt(v[5]); lastAt = Long.parseLong(v[6]); pausedAt = Long.parseLong(v[7]);
        sum = Long.parseLong(v[8]); count = Integer.parseInt(v[9]); max = Integer.parseInt(v[10]);
        for (int i = 11; i + 1 < v.length; i += 2) pauses.add(new long[] { Long.parseLong(v[i]), Long.parseLong(v[i + 1]) });
    }

    int readings() { return count; }
    int maxBpm() { return max; }
    /** The average of the readings that counted, or 0 with none. */
    long averageBpm() { return count > 0 ? Math.round(sum / (double) count) : 0; }
}
