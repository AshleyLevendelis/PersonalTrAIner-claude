package uk.co.personaltrainerapp.wear;

/**
 * WHAT THE TWO TILES SAY (W-C 4, the lead's list): a kicker, a title and one line each, worked out here in plain Java
 * so scripts/test-watch-flow runs it. "Today" names the day's session (or says it is a rest day, or that nothing has
 * come from the phone yet); "Timer" shows the phone's timer while it runs, else offers to start one.
 */
final class TileWords {
    private TileWords() {}

    /** Today's tile: {kicker, title, line}. `sessionDate` is the date the phone's session is for; `today` today's. */
    static String[] today(String sessionDate, String today, String title, int exercises, String cardio) {
        if (sessionDate == null || !sessionDate.equals(today)) return new String[] { "TODAY", "Open the app on your phone", "to send today's session" };
        if (exercises > 0) return new String[] { "TODAY", title == null || title.isEmpty() ? "Your session" : title, exercises + (exercises == 1 ? " exercise" : " exercises") + " · Tap to start" };
        if (cardio != null && !cardio.isEmpty()) return new String[] { "TODAY", cardio, "Tap to start" };
        return new String[] { "TODAY", "Rest day", "Nothing planned" };
    }

    /**
     * ...as the day really stands (23 Dec 2026): a workout in progress first (a tap goes back to it, never a second
     * start), a session already done never "Tap to start", and his circuit named on a day that is only that.
     */
    static String[] today(String sessionDate, String today, String title, int exercises, String cardio, String circuit, boolean done, String inProgress) {
        if (inProgress != null) return new String[] { "IN PROGRESS", inProgress.isEmpty() ? "Your session" : inProgress, "Tap to open" };
        String[] w = today(sessionDate, today, title, exercises, cardio);
        if (sessionDate == null || !sessionDate.equals(today)) return w;
        if (exercises > 0) return done ? new String[] { w[0], w[1], "Session done" } : w;
        return circuit != null ? new String[] { "TODAY", circuit, "Tap to open" } : w;
    }

    /** The timer tile: the phone's timer as it stands ("WORK", "Round 3 of 8"), else "Timers" and how to start one. */
    static String[] timer(PhoneTimer.State s, long now) {
        if (!PhoneTimer.live(s)) return new String[] { "TIMERS", "Start a timer", "Rounds, countdowns, stopwatch" };
        PhoneTimer.View v = PhoneTimer.at(s, now);
        String line = PhoneTimer.line(s, v);
        return new String[] { PhoneTimer.kicker(s, v), s.name == null || s.name.isEmpty() ? "Phone timer" : s.name, line.isEmpty() ? "Tap to open" : line };
    }

    /**
     * HOW LONG TODAY'S TILE STAYS TRUE (the lead's review M4): to the next local midnight (and a second), so yesterday's
     * session is never shown as today's; it asks again then, and reads "Open the app on your phone" until a new one comes.
     */
    static long msToMidnight(long now, java.util.TimeZone zone) {
        java.util.Calendar c = java.util.Calendar.getInstance(zone);
        c.setTimeInMillis(now);
        c.add(java.util.Calendar.DAY_OF_YEAR, 1);
        c.set(java.util.Calendar.HOUR_OF_DAY, 0); c.set(java.util.Calendar.MINUTE, 0); c.set(java.util.Calendar.SECOND, 0); c.set(java.util.Calendar.MILLISECOND, 0);
        return Math.max(1_000, c.getTimeInMillis() - now + 1_000);
    }
}
