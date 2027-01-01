package uk.co.personaltrainerapp.wear;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.view.View;

/**
 * THE ROUND FACE BEHIND EVERY SCREEN (his "Build this look", 1 Jan 2027: the dial of his own round timer, everywhere). Violet
 * lit from within, a ring of ticks that leaves the foot of the glass to the curved button, and one glowing arc with a hand at
 * its end. Drawn in the design's own units, a 480-unit circle, scaled to the screen (a 44mm Galaxy Watch 7 is 480 pixels
 * across, so one unit is one pixel there):
 *
 *  SEGMENTS  how far through the sets, build-up or lifts he is; the hand stands half way along the one he is on.
 *  PROGRESS  a rest draining in violet, a planned cardio or a hold filling.
 *  ZONES     cardio: the hand points at the heart-rate zone he is in, in its colour.
 *  DIAL      changing a number: the hand starts at the top and turns with it, a tick a step.
 *  HEART     "♥ 128" where the screen puts it: small and alone while lifting, large with its zone's one word in cardio.
 *            Hidden when there is no fresh reading.
 *  AMBIENT   black, with one thin dim arc while a rest runs (the screens draw the words in grey).
 */
public class FaceView extends View {
    enum Mode { NONE, PROGRESS }

    /** The dial: where it starts (degrees from twelve o'clock), how far round it goes, its ticks, and the arc inside them. */
    static final float FROM = -138f, SPAN = 276f, RIM = 231f, RADIUS = 212f, WIDTH = 7f;
    static final int TICKS = 46;

    private Mode mode = Mode.NONE;
    private float fraction, ambientFraction;
    private int arcColor = WatchStyle.MINT, light = WatchStyle.LIGHT, shaded;
    private int bpm, heartZone, heartInk;
    private float heartY = 103f, heartSize = 26f;
    private boolean heartOn, heartNamed, ambient, bare;
    /** The whole face in one colour (the round timer's phase, W-B); 0 for the app's own ground. */
    private int fillColor;
    private RadialGradient ground;

    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.DITHER_FLAG);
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

    /** A fresh screen: the dial with nothing on it, the ordinary light, and the heart rate back in its small place. */
    void none() { mode = Mode.NONE; bare = false; light(WatchStyle.LIGHT); heartAt(103f, 26f, false, 0); invalidate(); }

    /** A list that scrolls: the ground alone. */
    void bare() { none(); bare = true; }

    /** Only the arc goes; the heart rate stays where it is. */
    void noRing() { if (mode != Mode.NONE) { mode = Mode.NONE; invalidate(); } }

    void fill(int color) { if (color != fillColor) { fillColor = color; invalidate(); } }

    /** The colour the ground's light leans to. */
    void light(int color) { if (color != light) { light = color; invalidate(); } }

    static final int UPCOMING = 0, CURRENT = 1, DONE = 2;

    /** How far along: each UPCOMING, CURRENT or DONE (items can be done out of order: the bench was taken); half way into the one he is on. */
    void segments(int[] states, int color) {
        float f = 0;
        for (int st : states) f += st == DONE ? 1f : st == CURRENT ? 0.5f : 0f;
        progress(states.length == 0 ? 0f : f / states.length, color);
    }

    void progress(float f, int color) {
        f = Math.max(0f, Math.min(1f, f));
        if (mode == Mode.PROGRESS && f == fraction && color == arcColor) return;
        mode = Mode.PROGRESS; fraction = f; arcColor = color; invalidate();
    }

    /** The zone he is in; `current` 0 lights nothing. */
    void zones(int current) {
        light(current > 1 ? WatchStyle.lightOf(WatchStyle.zoneColor(current)) : WatchStyle.LIGHT);
        progress(current > 0 ? (current - 0.5f) / 5f : 0f, WatchStyle.zoneColor(current));
    }

    /** `steps` from the number the screen opened on, a tick each. */
    void dial(int steps) { progress(Math.max(0.03f, Math.min(0.97f, 0.5f + steps / (float) TICKS)), WatchStyle.MINT); }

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
        if (fillColor == 0) {
            drawGround(canvas);
            if (!bare) drawDial(canvas);
        }
        if (heartOn) drawHeart(canvas);
        canvas.restore();
    }

    private void arc(Canvas c, float startFromTop, float sweep, int color, float width) {
        p.setStrokeWidth(width);
        p.setColor(color);
        c.drawArc(box, startFromTop - 90, sweep, false, p);
    }

    private void drawGround(Canvas c) {
        if (ground == null || shaded != light) {
            ground = new RadialGradient(240, 202, 367, new int[] { light, WatchStyle.GROUND_MID, WatchStyle.GROUND }, new float[] { 0f, 0.52f, 1f }, Shader.TileMode.CLAMP);
            shaded = light;
        }
        fill.setShader(ground);
        c.drawCircle(240, 240, 241, fill);
    }

    /** A point on the glass: degrees from twelve o'clock, and how far from the middle. */
    private static float px(float deg, float r) { return 240 + r * (float) Math.sin(Math.toRadians(deg)); }
    private static float py(float deg, float r) { return 240 - r * (float) Math.cos(Math.toRadians(deg)); }

    private void drawDial(Canvas c) {
        boolean lit = mode == Mode.PROGRESS && fraction > 0f;
        int behind = WatchStyle.alpha(arcColor, 0.5f);
        for (int i = 0; i <= TICKS; i++) {
            float at = FROM + SPAN * i / TICKS;
            boolean major = i % 6 == 5 || i == TICKS / 2;
            p.setColor(lit && i / (float) TICKS <= fraction ? behind : WatchStyle.TICK);
            p.setStrokeWidth(major ? 4f : 3f);
            float in = RIM - (major ? 22f : 16f);
            c.drawLine(px(at, RIM), py(at, RIM), px(at, in), py(at, in), p);
        }
        if (!lit) return;
        // THE ARC AND ITS LIGHT. Full, it closes; on the way there, a hand stands at its end.
        float end = FROM + SPAN * fraction;
        p.setShadowLayer(12f, 0, 0, WatchStyle.alpha(arcColor, 0.85f));
        arc(c, FROM, SPAN * fraction, arcColor, WIDTH);
        if (fraction < 1f) {
            p.setStrokeWidth(10f);
            c.drawLine(px(end, 229f), py(end, 229f), px(end, 200f), py(end, 200f), p);
        }
        p.clearShadowLayer();
    }

    /** "♥ 128", and in cardio the zone's one word beside it, centred on the glass. */
    private void drawHeart(Canvas c) {
        int color = heartInk != 0 ? heartInk : WatchStyle.zoneColor(heartZone);
        String beats = String.valueOf(bpm), name = heartNamed ? LiftFlow.zoneLine(heartZone) : "";
        // IN CARDIO THE BEATS ARE THE NUMBER, in white, with the heart and the zone's word in the zone's colour.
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
        p.setStyle(Paint.Style.FILL_AND_STROKE);
        c.drawPath(heart, p);
        p.setStyle(Paint.Style.STROKE);
        c.restore();
        if (heartNamed && heartInk == 0) text.setColor(WatchStyle.NUM);
        c.drawText(beats, x + icon + gap, baseline, text);
        text.setColor(color);
        if (name.isEmpty()) return;
        text.setTextSize(word);
        c.drawText(name, x + icon + gap + beatsW + gap, baseline, text);
    }
}
