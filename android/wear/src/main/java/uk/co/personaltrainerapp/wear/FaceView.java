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
 * THE ROUND FACE BEHIND EVERY SCREEN, the phone's look on the wrist (his "make the watch ui match the phone", 1 Jan 2027: it
 * replaces the dial of the same morning). Violet lit from within; on Home, today's figure; and where something runs out or
 * fills up, one thick bar where the screen puts it, as the phone's rest has. Drawn in the design's own units, a 480-unit
 * circle, scaled to the screen (a 44mm Galaxy Watch 7 is 480 pixels across, so one unit is one pixel there):
 *
 *  FIGURE    the body with today's muscles lit (BodyFigure), over the workout's name.
 *  TRACK     a rest draining in violet, a planned cardio or a hold filling.
 *  HEART     "♥ 128" where the screen puts it: small and alone while lifting, large with its zone's one word in cardio.
 *            Hidden when there is no fresh reading.
 *  AMBIENT   black, with one thin dim arc while a rest runs (the screens draw the words in grey).
 */
public class FaceView extends View {
    enum Mode { NONE, PROGRESS }

    /** The wrist-down arc: where it starts (degrees from twelve o'clock), how far round it goes, and how far out. */
    static final float FROM = -138f, SPAN = 276f, RADIUS = 212f;
    private static final float TRACK_TALL = 16f;

    private Mode mode = Mode.NONE;
    private float fraction, ambientFraction;
    private int arcColor = WatchStyle.MINT, light = WatchStyle.LIGHT, shaded;
    private int bpm, heartZone, heartInk;
    private float heartY = 103f, heartSize = 26f;
    private boolean heartOn, heartNamed, ambient;
    /** The bar's middle and width, design units; 0: this screen has none. */
    private float trackY, trackW;
    private TodayStore.Lit figure;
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

    /** A fresh screen: no figure, no bar, the ordinary light, and the heart rate back in its small place. */
    void none() { mode = Mode.NONE; trackY = 0; figure = null; light(WatchStyle.LIGHT); heartAt(103f, 26f, false, 0); invalidate(); }

    /** Where this screen's bar stands. */
    void track(float y, float w) { trackY = y; trackW = w; invalidate(); }

    /** Today's body over the name; null for none. */
    void figure(TodayStore.Lit lit) { figure = lit; invalidate(); }

    void fill(int color) { if (color != fillColor) { fillColor = color; invalidate(); } }

    /** The colour the ground's light leans to. */
    void light(int color) { if (color != light) { light = color; invalidate(); } }

    static final int UPCOMING = 0, CURRENT = 1, DONE = 2;

    /** How far this screen's bar has run. */
    void progress(float f, int color) {
        f = Math.max(0f, Math.min(1f, f));
        if (mode == Mode.PROGRESS && f == fraction && color == arcColor) return;
        mode = Mode.PROGRESS; fraction = f; arcColor = color; invalidate();
    }

    /** The glass takes the colour of the zone he is in; `current` 0 is the ordinary light. */
    void zones(int current) { light(current > 1 ? WatchStyle.lightOf(WatchStyle.zoneColor(current)) : WatchStyle.LIGHT); }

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
            drawFigure(canvas, s);
            drawTrack(canvas);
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
            ground = new RadialGradient(240, 176, 372, new int[] { light, WatchStyle.mix(WatchStyle.GROUND_MID, light, 0.3f), WatchStyle.GROUND }, new float[] { 0f, 0.58f, 1f }, Shader.TileMode.CLAMP);
            shaded = light;
        }
        fill.setColor(Color.BLACK); // whole strength: a bar drawn before may have left it faint
        fill.setShader(ground);
        c.drawCircle(240, 240, 241, fill);
    }

    private void drawFigure(Canvas c, float s) {
        android.graphics.Bitmap b = figure == null ? null : BodyFigure.of(getContext(), figure, s);
        if (b != null) c.drawBitmap(b, null, new RectF(0, 0, 480, BodyFigure.HEIGHT), new Paint(Paint.FILTER_BITMAP_FLAG));
    }

    private void drawTrack(Canvas c) {
        if (trackY == 0 || mode != Mode.PROGRESS) return;
        float x = 240 - trackW / 2, r = TRACK_TALL / 2;
        fill.setShader(null);
        fill.setColor(WatchStyle.alpha(WatchStyle.FG, 0.14f));
        c.drawRoundRect(x, trackY - r, x + trackW, trackY + r, r, r, fill);
        if (fraction <= 0f) return;
        fill.setColor(Color.BLACK); // a shader is drawn at its paint's own strength
        boolean violet = arcColor == WatchStyle.VIOLET;
        fill.setShader(new android.graphics.LinearGradient(x, 0, x + trackW * fraction, 0, violet ? WatchStyle.VIOLET : WatchStyle.GO_B, violet ? WatchStyle.LILAC : WatchStyle.GO_A, Shader.TileMode.CLAMP));
        c.drawRoundRect(x, trackY - r, x + Math.max(TRACK_TALL, trackW * fraction), trackY + r, r, r, fill);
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
