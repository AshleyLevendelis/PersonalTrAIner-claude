package uk.co.personaltrainerapp.wear;

import android.content.Context;

/** The phone's timer on a tile, or a way to start one (W-C 4); a tap opens the timer, or the Timers list. */
public class TimerTile extends PtTile {
    @Override
    String[] words(Context c) { return TileWords.timer(TodayStore.readTimer(c), System.currentTimeMillis()); }

    @Override String opens() { return "timers"; }

    /** A running timer's words move with its phases: asked again every 30 s (the face's ongoing activity counts the seconds). */
    @Override long freshnessMs() { return 30_000; }
}
