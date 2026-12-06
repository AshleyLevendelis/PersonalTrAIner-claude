package uk.co.personaltrainerapp.wear;

/** A screen drawn in the face's 480 units (C1b, T1): DrawnView hosts it on the watch; test:watch-screens runs it plain. */
interface DrawnScreen {
    void draw(WatchPen pen);
    /** The control under (x, y) in face units, or -1. */
    int hit(float x, float y);
    void tap(int target);
}
