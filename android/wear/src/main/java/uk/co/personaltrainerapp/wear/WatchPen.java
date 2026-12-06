package uk.co.personaltrainerapp.wear;

/**
 * WHAT A DRAWN SCREEN IS PAINTED WITH (C1b and T1, 6 Dec 2026): a Canvas on the watch (CanvasPen), SVG in the checks
 * (test:watch-screens), so the preview is the screen's own geometry. Coordinates are the face's 480 units; weights 0
 * medium, 1 semibold, 2 bold. RoundSetup keeps its own Pen; this one adds left-aligned text and a soft glow.
 */
interface WatchPen {
    void circle(float cx, float cy, float r, int fill, int stroke, float strokeW);
    void roundRect(float l, float t, float r, float b, float radius, int fill, int stroke, float strokeW);
    /** A soft glow behind a rounded rectangle: the colour blurred out by `blur` units. */
    void glow(float l, float t, float r, float b, float radius, int color, float blur);
    void line(float x1, float y1, float x2, float y2, float w, int color);
    void arc(float cx, float cy, float r, float startDeg, float sweepDeg, float w, int color);
    /** A closed outline, filled; `stroke` 0 for none. */
    void shape(float[] xy, float corner, int fill, int stroke, float strokeW);
    /** Runs of text side by side; align -1 left at x, 0 centred on x, 1 right at x. Letter spacing in ems. */
    void text(String[] runs, int[] colors, int[] weights, float x, float baseline, float size, float spacing, int align);
    /** How wide a run of text is, in face units. */
    float measure(String text, int weight, float size, float spacing);
}
