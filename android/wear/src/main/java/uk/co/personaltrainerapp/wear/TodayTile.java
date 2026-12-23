package uk.co.personaltrainerapp.wear;

import android.content.Context;

/** Today's session on a tile (W-C 4); a tap opens the app's Home. */
public class TodayTile extends PtTile {
    @Override
    String[] words(Context c) {
        WorkoutService.endIdle(c); // a workout left open is not today's
        TodayStore.Session s = TodayStore.read(c);
        WorkoutService.Live l = WorkoutService.LIVE;
        boolean done = false;
        if (s != null && !s.exercises.isEmpty()) {
            done = true;
            for (TodayStore.Exercise x : s.exercises) if (TodayStore.done(c, x) < x.sets) done = false;
            if (TodayStore.finishedToday(TodayStore.rawToday(c))) done = true;
        }
        return TileWords.today(s == null ? null : s.date, TodayStore.day(), s == null ? null : s.title,
                s == null ? 0 : s.exercises.size(), s == null || s.cardio == null ? null : s.cardio.name,
                s == null ? null : s.circuitKey == null ? null : s.circuitName, done,
                l.running ? (l.display.isEmpty() ? LiftFlow.activityName(l.activity) : l.display) : null);
    }

    @Override String opens() { return "home"; }

    /** Asked again at local midnight, so yesterday's session never stands as today's (M4). */
    @Override long freshnessMs() { return TileWords.msToMidnight(System.currentTimeMillis(), java.util.TimeZone.getDefault()); }
}
