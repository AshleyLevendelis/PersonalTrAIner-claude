package uk.co.personaltrainerapp.wear;

import android.content.Context;

/** Today's session on a tile (W-C 4); a tap opens the app's Home. */
public class TodayTile extends PtTile {
    @Override
    String[] words(Context c) {
        TodayStore.Session s = TodayStore.read(c);
        return TileWords.today(s == null ? null : s.date, TodayStore.today(), s == null ? null : s.title,
                s == null ? 0 : s.exercises.size(), s == null || s.cardio == null ? null : s.cardio.name);
    }

    @Override String opens() { return "home"; }

    /** Asked again at local midnight, so yesterday's session never stands as today's (M4). */
    @Override long freshnessMs() { return TileWords.msToMidnight(System.currentTimeMillis(), java.util.TimeZone.getDefault()); }
}
