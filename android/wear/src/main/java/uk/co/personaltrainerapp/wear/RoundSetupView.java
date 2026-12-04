package uk.co.personaltrainerapp.wear;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.CornerPathEffect;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;

/**
 * The round timer's setup screen (RoundSetup draws it; this hands it a Canvas). The face's 480 units are scaled to the
 * screen; taps go to RoundSetup.hit with 48 dp touch boxes; the bezel arrives from MainActivity as turn().
 */
final class RoundSetupView extends View {
    interface Listener { void onStart(RoundSetup s); }

    final RoundSetup setup;
    private int leadIn, sound;
    private int downTarget = RoundSetup.NONE;
    private float downX, downY;
    private final Listener listener;
    private final RoundSetup.Palette palette = new RoundSetup.Palette();
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Typeface[] faces;
    private float scale = 1f;

    RoundSetupView(Context c, RoundSetup setup, int leadIn, int sound, Listener listener) {
        super(c);
        this.setup = setup;
        this.leadIn = leadIn;
        this.sound = sound;
        this.listener = listener;
        faces = new Typeface[] { WatchStyle.medium(c), WatchStyle.semibold(c), WatchStyle.bold(c) };
        RoundSetup.Palette p = palette;
        p.bg = WatchStyle.BG; p.card = WatchStyle.CARD; p.border = WatchStyle.BORDER; p.fg = WatchStyle.FG;
        p.label = WatchStyle.LABEL; p.num = WatchStyle.NUM; p.mint = WatchStyle.MINT;
        p.mintDim = WatchStyle.mix(WatchStyle.ON_MINT, WatchStyle.MINT, 0.15f); p.onMint = WatchStyle.ON_MINT;
        p.violet = WatchStyle.VIOLET; p.warn = WatchStyle.WARN; p.glow = WatchStyle.alpha(WatchStyle.MINT, 0.18f);
        setContentDescription("Round timer setup");
    }

    /** A new note from the phone: its countdown and sound (below 0: not sent). His rounds, work and rest are kept. */
    void settings(int leadIn, int sound) {
        if (leadIn == this.leadIn && sound == this.sound) return;
        this.leadIn = leadIn;
        this.sound = sound;
        invalidate();
    }

    /** The bezel: one step a detent. */
    void turn(int dir) {
        if (setup.step(dir)) performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);
        invalidate();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        scale = Math.min(getWidth(), getHeight()) / 480f;
        canvas.save();
        canvas.translate((getWidth() - 480 * scale) / 2, (getHeight() - 480 * scale) / 2);
        canvas.scale(scale, scale);
        setup.draw(pen(canvas), palette, leadIn, sound);
        canvas.restore();
    }

    /** The control under a touch, in face units, with 48 dp touch boxes. */
    private int target(MotionEvent e) {
        if (scale <= 0) return RoundSetup.NONE;
        float x = (e.getX() - (getWidth() - 480 * scale) / 2) / scale, y = (e.getY() - (getHeight() - 480 * scale) / 2) / scale;
        float min = 48 * getResources().getDisplayMetrics().density / scale;
        return RoundSetup.hit(x, y, min);
    }

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        int action = e.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) { downTarget = target(e); downX = e.getX(); downY = e.getY(); return true; }
        if (action == MotionEvent.ACTION_CANCEL) { downTarget = RoundSetup.NONE; return true; }
        if (action != MotionEvent.ACTION_UP) return true;
        // A TAP, NOT A DRAG: down and up on the same control, and the finger never travelled past the touch slop.
        float slop = android.view.ViewConfiguration.get(getContext()).getScaledTouchSlop();
        int t = target(e);
        boolean tap = RoundSetup.isTap(downTarget, t, Math.hypot(e.getX() - downX, e.getY() - downY), slop);
        downTarget = RoundSetup.NONE;
        if (!tap) return true;
        performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
        if (t == RoundSetup.START) { listener.onStart(setup); return true; }
        if (t == RoundSetup.MINUS) setup.step(-1);
        else if (t == RoundSetup.PLUS) setup.step(1);
        else setup.select(t - RoundSetup.PILL_0);
        invalidate();
        return true;
    }

    private RoundSetup.Pen pen(Canvas cv) {
        return new RoundSetup.Pen() {
            private void fill(int color) { paint.reset(); paint.setAntiAlias(true); paint.setStyle(Paint.Style.FILL); paint.setColor(color); }
            private void stroke(int color, float w) { paint.reset(); paint.setAntiAlias(true); paint.setStyle(Paint.Style.STROKE); paint.setStrokeWidth(w); paint.setStrokeCap(Paint.Cap.ROUND); paint.setColor(color); }

            @Override public void circle(float cx, float cy, float r, int f, int s, float sw) {
                if (f != 0) { fill(f); cv.drawCircle(cx, cy, r, paint); }
                if (s != 0) { stroke(s, sw); cv.drawCircle(cx, cy, r, paint); }
            }
            @Override public void roundRect(float l, float t, float r, float b, float rad, int f, int s, float sw) {
                RectF rect = new RectF(l, t, r, b);
                if (f != 0) { fill(f); cv.drawRoundRect(rect, rad, rad, paint); }
                if (s != 0) { stroke(s, sw); cv.drawRoundRect(rect, rad, rad, paint); }
            }
            @Override public void line(float x1, float y1, float x2, float y2, float w, int color) { stroke(color, w); cv.drawLine(x1, y1, x2, y2, paint); }
            @Override public void arc(float cx, float cy, float r, float start, float sweep, float w, int color) {
                stroke(color, w);
                cv.drawArc(new RectF(cx - r, cy - r, cx + r, cy + r), start, sweep, false, paint);
            }
            @Override public void shape(float[] xy, float corner, int f) {
                Path p = new Path();
                p.moveTo(xy[0], xy[1]);
                for (int i = 2; i < xy.length; i += 2) p.lineTo(xy[i], xy[i + 1]);
                p.close();
                fill(f);
                paint.setPathEffect(new CornerPathEffect(corner));
                cv.drawPath(p, paint);
            }
            @Override public void text(String[] runs, int[] colors, int[] weights, float cx, float baseline, float size, float spacing) {
                float total = 0;
                float[] w = new float[runs.length];
                for (int i = 0; i < runs.length; i++) { font(weights[i], size, spacing); w[i] = paint.measureText(runs[i]); total += w[i]; }
                float x = cx - total / 2;
                for (int i = 0; i < runs.length; i++) {
                    font(weights[i], size, spacing);
                    paint.setColor(colors[i]);
                    cv.drawText(runs[i], x, baseline, paint);
                    x += w[i];
                }
            }
            private void font(int weight, float size, float spacing) {
                paint.reset();
                paint.setAntiAlias(true);
                paint.setTypeface(faces[Math.max(0, Math.min(2, weight))]);
                paint.setTextSize(size);
                paint.setLetterSpacing(spacing);
            }
        };
    }
}
