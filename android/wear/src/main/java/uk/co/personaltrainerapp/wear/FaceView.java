package uk.co.personaltrainerapp.wear;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.view.View;

/**
 * THE ROUND FACE BEHIND EVERY SCREEN (his "Build A", 31 Dec 2026: black, and a ring that leaves the foot of the glass to the
 * curved button). Drawn in the design's own units, a 480-unit circle, scaled to the screen (a 44mm Galaxy Watch 7 is 480
 * pixels across, so one unit is one pixel there):
 *
 *  SEGMENTS  one arc per set, warm-up or lift: done mint, the current one white, upcoming dark violet.
 *  PROGRESS  one arc over a dark track: the rest draining in violet, a planned cardio filling.
 *  ZONES     cardio's five heart-rate zones round the edge, the one he is in lit and thicker.
 *  DIAL      tick marks with a mint marker at the top (changing a number); the ticks turn with the bezel, the marker stays.
 *  HEART     "♥ 128" where the screen puts it: small and alone while lifting, large with its zone's one word in cardio.
 *            Hidden when there is no fresh reading.
 *  AMBIENT   black, with one thin dim arc while a rest runs (the screens draw the words in grey).
 */
public class FaceView extends View {
    enum Mode { NONE, SEGMENTS, PROGRESS, ZONES, DIAL }

    /** The ring: where it starts (degrees from twelve o'clock), how far round it goes, and the room between two arcs. */
    static final float FROM = -133f, SPAN = 266f, GAP = 8f, RADIUS = 227f, WIDTH = 10f;

    private Mode mode = Mode.NONE;
    /** One state a segment: 0 upcoming, 1 current, 2 done. */
    private int[] seg = new int[0];
    private float fraction, ambientFraction;
    private int arcColor = WatchStyle.MINT, zone, dialSteps;
    private int bpm, heartZone, heartInk;
    private float heartY = 51f, heartSize = 28f;
    private boolean heartOn, heartNamed, ambient;
    /** The whole face in one colour (the round timer's phase, W-B); 0 for the app's own ground. */
    private int fillColor;

    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF box = new RectF(240 - RADIUS, 240 - RADIUS, 240 + RADIUS, 240 + RADIUS);
    private final Path heart;

    public FaceView(Context c) {
        super(c);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeJoin(Paint.Join.ROUND);
        Path h;
        try { h = androidx.core.graphics.PathParser.createPathFromPathData(
                "M12 20s-7-4.4-8.9-8.8C1.7 7.9 3.6 4.8 6.9 4.8c2.2 0 4 1.3 5.1 3 1.1-1.7 2.9-3 5.1-3 3.3 0 5.2 3.1 3.8 6.4C19 15.6 12 20 12 20z"); }
        catch (Exception e) { h = new Path(); h.addCircle(12, 12, 9, Path.Direction.CW); }
        heart = h;
    }

    // ---------------------------------------------------------------- what the screens set

    /** A fresh screen: no ring, and the heart rate back in its small place at the top. */
    void none() { mode = Mode.NONE; heartAt(51f, 28f, false, 0); invalidate(); }

    /** Only the ring goes; the heart rate stays where it is. */
    void noRing() { if (mode != Mode.NONE) { mode = Mode.NONE; invalidate(); } }

    void fill(int color) { if (color != fillColor) { fillColor = color; invalidate(); } }

    static final int UPCOMING = 0, CURRENT = 1, DONE = 2;

    /** One arc per item, each UPCOMING, CURRENT or DONE (items can be done out of order: the bench was taken). */
    void segments(int[] states) { mode = Mode.SEGMENTS; seg = states.length == 0 ? new int[] { UPCOMING } : states.clone(); invalidate(); }

    void progress(float f, int color) { mode = Mode.PROGRESS; fraction = Math.max(0f, Math.min(1f, f)); arcColor = color; invalidate(); }

    /** The five zones; `current` 0 lights none. */
    void zones(int current) { mode = Mode.ZONES; zone = current; invalidate(); }

    void dial(int steps) { mode = Mode.DIAL; dialSteps = steps; invalidate(); }

    /** Where this screen puts the heart rate: its middle, its size, whether the zone is named, and an ink of its own (0: the zone's colour). */
    void heartAt(float y, float size, boolean named, int ink) {
        if (y == heartY && size == heartSize && named == heartNamed && ink == heartInk) return;
        heartY = y; heartSize = size; heartNamed = named; heartInk = ink; invalidate();
    }

    void heart(boolean on, int beats, int zoneNow) {
        if (on == heartOn && beats == bpm && zoneNow == heartZone) return;
        heartOn = on; bpm = beats; heartZone = zoneNow; invalidate();
    }

    void ambient(boolean on) { ambient = on; invalidate(); }

    /** What is left of a rest, on the wrist-down screen; 0 draws nothing. */
    void ambientLeft(float f) { ambientFraction = f; invalidate(); }

    // ---------------------------------------------------------------- drawing

    @Override
    protected void onDraw(Canvas canvas) {
        float s = Math.min(getWidth(), getHeight()) / 480f;
        canvas.drawColor(ambient ? Color.BLACK : fillColor != 0 ? fillColor : WatchStyle.GROUND);
        canvas.save();
        canvas.translate((getWidth() - 480 * s) / 2f, (getHeight() - 480 * s) / 2f);
        canvas.scale(s, s);
        if (ambient) {
            if (ambientFraction > 0f) arc(canvas, FROM, SPAN * ambientFraction, WatchStyle.AMBIENT_ARC, 4f);
            canvas.restore();
            return;
        }
        switch (mode) {
            case SEGMENTS: drawSegments(canvas); break;
            case PROGRESS:
                arc(canvas, FROM, SPAN, WatchStyle.SECONDARY, WIDTH);
                if (fraction > 0f) arc(canvas, FROM, SPAN * fraction, arcColor, WIDTH);
                break;
            case ZONES: drawZones(canvas); break;
            case DIAL: drawDial(canvas); break;
            default: break;
        }
        if (heartOn) drawHeart(canvas);
        canvas.restore();
    }

    private void arc(Canvas c, float startFromTop, float sweep, int color, float width) {
        p.setStrokeWidth(width);
        p.setColor(color);
        c.drawArc(box, startFromTop - 90, sweep, false, p);
    }

    private void drawSegments(Canvas c) {
        int n = seg.length;
        float each = (SPAN - GAP * (n - 1)) / n;
        for (int i = 0; i < n; i++) arc(c, FROM + i * (each + GAP), each, seg[i] == DONE ? WatchStyle.MINT : seg[i] == CURRENT ? WatchStyle.FG : WatchStyle.SECONDARY, WIDTH);
    }

    private void drawZones(Canvas c) {
        float each = (SPAN - GAP * 4) / 5;
        for (int z = 1; z <= 5; z++) if (z != zone) arc(c, FROM + (z - 1) * (each + GAP), each, WatchStyle.mix(WatchStyle.GROUND, WatchStyle.zoneColor(z), 0.32f), WIDTH);
        if (zone < 1 || zone > 5) return;
        box.inset(3, 3);
        arc(c, FROM + (zone - 1) * (each + GAP), each, WatchStyle.zoneColor(zone), 18f);
        box.inset(-3, -3);
    }

    /** The ticks leave the foot to the button and the sides to − and +. */
    private void drawDial(Canvas c) {
        p.setColor(WatchStyle.BORDER);
        float rot = (dialSteps % 72) * 5f;
        for (int i = 0; i < 72; i++) {
            float at = i * 5f + rot;
            at = ((at + 180) % 360 + 360) % 360 - 180;
            float side = Math.abs(at);
            if (side > 131 || side > 63 && side < 102 || side < 3) continue;
            boolean major = i % 6 == 0;
            double a = Math.toRadians(at);
            float in = major ? 210f : 217f, sx = (float) Math.sin(a), cy = (float) -Math.cos(a);
            p.setStrokeWidth(major ? 5f : 3f);
            c.drawLine(240 + sx * in, 240 + cy * in, 240 + sx * 232f, 240 + cy * 232f, p);
        }
        p.setColor(WatchStyle.MINT);
        p.setStrokeWidth(8f);
        c.drawLine(240, 8, 240, 30, p);
    }

    /** "♥ 128", and in cardio the zone's one word beside it, centred on the glass. */
    private void drawHeart(Canvas c) {
        int color = heartInk != 0 ? heartInk : WatchStyle.zoneColor(heartZone);
        String beats = String.valueOf(bpm), name = heartNamed ? LiftFlow.zoneLine(heartZone) : "";
        float icon = heartSize * (heartNamed ? 0.72f : 0.86f), gap = heartSize * 0.24f, word = Math.max(24f, heartSize * 0.58f);
        text.setTypeface(WatchStyle.bold(getContext()));
        text.setColor(color);
        text.setTextSize(word);
        float nameW = name.isEmpty() ? 0 : gap + text.measureText(name);
        text.setTextSize(heartSize);
        float beatsW = text.measureText(beats), x = 240 - (icon + gap + beatsW + nameW) / 2f, baseline = heartY + heartSize * 0.35f;
        c.save();
        c.translate(x, heartY - icon / 2f);
        c.scale(icon / 24f, icon / 24f);
        p.setColor(color);
        p.setStrokeWidth(2.6f);
        c.drawPath(heart, p);
        c.restore();
        c.drawText(beats, x + icon + gap, baseline, text);
        if (name.isEmpty()) return;
        text.setTextSize(word);
        c.drawText(name, x + icon + gap + beatsW + gap, baseline, text);
    }
}
