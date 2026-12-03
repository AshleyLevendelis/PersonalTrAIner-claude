package uk.co.personaltrainerapp.wear;

import android.content.Context;
import android.graphics.BlurMaskFilter;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.view.View;

/**
 * THE ROUND FACE BEHIND EVERY SCREEN (28 Nov 2026, his approved design, claude.ai/artifact/QTRjZjnFMnMDmdvgwmykPb). Drawn
 * in the design's own units, a 480-unit circle, scaled to the screen (a 44mm Galaxy Watch 7 is 480 pixels across, so
 * one unit is one pixel there). It holds what lives on the edge:
 *
 *  SEGMENTS  one arc per set or exercise: done glowing mint, current glowing violet, upcoming dark violet. With the
 *            heart-rate pill showing, the arcs leave the top of the circle to it.
 *  PROGRESS  one glowing arc from twelve o'clock over a dark track: the rest draining in violet, cardio filling in mint.
 *  DIAL      tick marks every 5 degrees with a mint marker at the top (changing a weight or reps); the ticks turn with
 *            the bezel, the marker stays.
 *  PILL      the heart-rate badge wrapping the top of the screen: heart with a pulse line, "138 bpm", the zone's name,
 *            a deep zone-tinted fill, a thin bright border and a soft glow; the edge ring breaks round it. Hidden when
 *            there is no fresh reading.
 *  AMBIENT   black, nothing on the edge (the screens draw the time and the rest countdown in grey).
 */
public class FaceView extends View {
    enum Mode { NONE, SEGMENTS, PROGRESS, DIAL }

    private Mode mode = Mode.NONE;
    /** One state a segment: 0 upcoming, 1 current, 2 done. */
    private int[] seg = new int[0];
    private float radius = 226f;
    private float fraction;
    private int arcColor = WatchStyle.MINT, trackColor = WatchStyle.TRACK_DARK;
    private boolean glow = true;
    private int dialSteps;
    private int pillBpm, pillZone;
    private boolean pillOn, ambient, pillDimmed;
    /** The whole face in one colour (the round timer's phase, W-B); 0 for the app's own background. */
    private int fillColor;

    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint blur = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF box = new RectF();
    private final Path pill = new Path();
    private final Path heart;
    private final Path pulse = new Path();

    public FaceView(Context c) {
        super(c);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        blur.setStyle(Paint.Style.STROKE);
        blur.setStrokeCap(Paint.Cap.ROUND);
        Path h;
        try { h = androidx.core.graphics.PathParser.createPathFromPathData(
                "M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.2 4.3 2.5h2c.7-1.3 2.2-2.5 4.3-2.5 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z"); }
        catch (Exception e) { h = new Path(); h.addCircle(12, 12, 9, Path.Direction.CW); }
        heart = h;
        // M4.5 12.5h3.2l1.6-2.6 2.2 5.2 1.6-3.8h6.4
        pulse.moveTo(4.5f, 12.5f); pulse.rLineTo(3.2f, 0); pulse.rLineTo(1.6f, -2.6f); pulse.rLineTo(2.2f, 5.2f);
        pulse.rLineTo(1.6f, -3.8f); pulse.rLineTo(6.4f, 0);
        // The badge (his design, "wraps the top of the round screen"): its top edge follows the screen just inside the
        // edge, the sides slope in with rounded corners, the bottom a flatter curve. The design's own path:
        // M126 43.7 A227 227 0 0 1 354 43.7 C362 55.7 356 84 338 84 Q240 78 142 84 C124 84 118 55.7 126 43.7 Z
        float half = (float) Math.toDegrees(Math.asin(114.0 / 227.0));
        pill.moveTo(126f, 43.7f);
        pill.arcTo(new RectF(240 - 227, 240 - 227, 240 + 227, 240 + 227), -90 - half, 2 * half);
        pill.cubicTo(362f, 55.7f, 356f, 84f, 338f, 84f);
        pill.quadTo(240f, 78f, 142f, 84f);
        pill.cubicTo(124f, 84f, 118f, 55.7f, 126f, 43.7f);
        pill.close();
    }

    // ---------------------------------------------------------------- what the screens set

    void none() { mode = Mode.NONE; invalidate(); }

    void fill(int color) { if (color != fillColor) { fillColor = color; invalidate(); } }

    static final int UPCOMING = 0, CURRENT = 1, DONE = 2;

    /** One arc per item, each UPCOMING, CURRENT or DONE (items can be done out of order: the bench was taken). */
    void segments(int[] states, float r) {
        mode = Mode.SEGMENTS; seg = states.length == 0 ? new int[] { UPCOMING } : states.clone(); radius = r; invalidate();
    }

    void progress(float f, int color, int track, float r, boolean withGlow) {
        mode = Mode.PROGRESS; fraction = Math.max(0f, Math.min(1f, f)); arcColor = color; trackColor = track; radius = r; glow = withGlow;
        invalidate();
    }

    void dial(int steps) { mode = Mode.DIAL; dialSteps = steps; invalidate(); }

    void pill(boolean on, int bpm, int zone) {
        if (on == pillOn && bpm == pillBpm && zone == pillZone) return;
        pillOn = on; pillBpm = bpm; pillZone = zone; invalidate();
    }

    /** The paused screen's badge sits back. */
    void pillDim(boolean dim) { if (dim != pillDimmed) { pillDimmed = dim; invalidate(); } }

    void ambient(boolean on) { ambient = on; invalidate(); }

    // ---------------------------------------------------------------- drawing

    @Override
    protected void onDraw(Canvas canvas) {
        float s = Math.min(getWidth(), getHeight()) / 480f;
        canvas.drawColor(ambient ? Color.BLACK : fillColor != 0 ? fillColor : WatchStyle.BG);
        if (ambient) return;
        canvas.save();
        canvas.translate((getWidth() - 480 * s) / 2f, (getHeight() - 480 * s) / 2f);
        canvas.scale(s, s);
        switch (mode) {
            case SEGMENTS: drawSegments(canvas); break;
            case PROGRESS: drawProgress(canvas); break;
            case DIAL: drawDial(canvas); break;
            default: break;
        }
        if (pillOn) {
            if (pillDimmed) canvas.saveLayerAlpha(0, 0, 480, 480, 166);
            drawPill(canvas);
            if (pillDimmed) canvas.restore();
        }
        canvas.restore();
    }

    private void arc(Canvas c, float startFromTop, float sweep, int color, boolean lit) {
        box.set(240 - radius, 240 - radius, 240 + radius, 240 + radius);
        if (lit) {
            blur.setStrokeWidth(14f);
            blur.setColor((color & 0x00FFFFFF) | 0x99000000);
            blur.setMaskFilter(new BlurMaskFilter(7f, BlurMaskFilter.Blur.NORMAL));
            c.drawArc(box, startFromTop - 90, sweep, false, blur);
        }
        p.setStrokeWidth(12f);
        p.setColor(color);
        c.drawArc(box, startFromTop - 90, sweep, false, p);
    }

    private void drawSegments(Canvas c) {
        // Free of the pill's 36 degrees at the top when it shows (the design's Log set ring), else all the way round.
        float from = pillOn ? 18f : 0f, span = pillOn ? 324f : 360f;
        float gap = pillOn ? 8f : 6f;
        int n = seg.length;
        float each = (span - (pillOn ? gap * (n - 1) : gap * n)) / n;
        for (int i = 0; i < n; i++) {
            float start = pillOn ? from + i * (each + gap) : from + gap / 2f + i * (each + gap);
            boolean done = seg[i] == DONE, current = seg[i] == CURRENT;
            int color = done ? WatchStyle.MINT : current ? WatchStyle.VIOLET : (pillOn ? WatchStyle.SEG_UPCOMING : WatchStyle.BORDER);
            arc(c, start, each, color, done || current);
        }
    }

    private void drawProgress(Canvas c) {
        box.set(240 - radius, 240 - radius, 240 + radius, 240 + radius);
        p.setStrokeWidth(12f);
        p.setColor(trackColor);
        c.drawArc(box, 0, 360, false, p);
        if (fraction <= 0f) return;
        arc(c, 0f, 360f * fraction, arcColor, glow);
    }

    private void drawDial(Canvas c) {
        p.setColor(WatchStyle.BORDER);
        float rot = (dialSteps % 72) * 5f;
        for (int i = 0; i < 72; i++) {
            boolean major = i % 6 == 0;
            double a = Math.toRadians(i * 5f + rot);
            float in = major ? 208f : 214f, out = major ? 232f : 231.5f;
            p.setStrokeWidth(major ? 4f : 3f);
            float sx = (float) Math.sin(a), cy = (float) -Math.cos(a);
            c.drawLine(240 + sx * in, 240 + cy * in, 240 + sx * out, 240 + cy * out, p);
        }
        p.setColor(WatchStyle.MINT);
        p.setStrokeWidth(7f);
        c.drawLine(240, 6, 240, 34, p);
    }

    private void drawPill(Canvas c) {
        int zc = WatchStyle.zoneColor(pillZone);
        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        // The zone's soft glow, then a dark rim that breaks the edge ring, the deep fill, its tint and a thin border.
        fill.setColor(WatchStyle.alpha(zc, 0.35f));
        fill.setMaskFilter(new BlurMaskFilter(9f, BlurMaskFilter.Blur.NORMAL));
        c.drawPath(pill, fill);
        fill.setMaskFilter(null);
        p.setShader(null);
        p.setStrokeWidth(12f); p.setColor(WatchStyle.BG); p.setStrokeJoin(Paint.Join.ROUND);
        c.drawPath(pill, p);
        fill.setColor(Color.parseColor("#1E1840"));
        c.drawPath(pill, fill);
        fill.setShader(new LinearGradient(0, 13, 0, 84, WatchStyle.alpha(zc, 0.40f), WatchStyle.alpha(zc, 0.14f), Shader.TileMode.CLAMP));
        fill.setColor(Color.WHITE);
        c.drawPath(pill, fill);
        fill.setShader(null);
        p.setStrokeWidth(1.6f); p.setColor(WatchStyle.alpha(zc, 0.5f));
        c.drawPath(pill, p);

        // "♥ 138 bpm" centred, the heart with its pulse line, and the zone's name under it.
        text.setTypeface(WatchStyle.bold(getContext()));
        text.setTextSize(26f);
        text.setColor(zc);
        String bpm = pillBpm + " bpm";
        float w = text.measureText(bpm), heartW = 24f, gap = 6f;
        boolean named = pillZone > 0;
        float baseline = named ? 46f : 58f;
        float left = 240 - (heartW + gap + w) / 2f;
        c.save();
        c.translate(left, baseline - 21f);
        fill.setColor(zc);
        c.drawPath(heart, fill);
        p.setStrokeWidth(1.7f); p.setColor(WatchStyle.mix(Color.BLACK, zc, 0.24f));
        c.drawPath(pulse, p);
        c.restore();
        c.drawText(bpm, left + heartW + gap, baseline, text);
        if (named) {
            text.setTypeface(WatchStyle.semibold(getContext()));
            text.setTextSize(19f);
            text.setColor(WatchStyle.alpha(zc, 0.9f));
            String z = LiftFlow.zoneLine(pillZone);
            c.drawText(z, 240 - text.measureText(z) / 2f, 72f, text);
        }
    }
}
