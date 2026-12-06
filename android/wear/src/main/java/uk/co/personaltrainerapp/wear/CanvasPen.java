package uk.co.personaltrainerapp.wear;

import android.content.Context;
import android.graphics.BlurMaskFilter;
import android.graphics.Canvas;
import android.graphics.CornerPathEffect;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;

/** WatchPen on an Android Canvas (the view scales the face's 480 units to the screen first). */
final class CanvasPen implements WatchPen {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Typeface[] faces;
    Canvas cv;

    CanvasPen(Context c) { faces = new Typeface[] { WatchStyle.medium(c), WatchStyle.semibold(c), WatchStyle.bold(c) }; }

    private void fill(int color) { paint.reset(); paint.setAntiAlias(true); paint.setStyle(Paint.Style.FILL); paint.setColor(color); }
    private void stroke(int color, float w) { paint.reset(); paint.setAntiAlias(true); paint.setStyle(Paint.Style.STROKE); paint.setStrokeWidth(w); paint.setStrokeCap(Paint.Cap.ROUND); paint.setStrokeJoin(Paint.Join.ROUND); paint.setColor(color); }

    @Override public void circle(float cx, float cy, float r, int f, int s, float sw) {
        if (f != 0) { fill(f); cv.drawCircle(cx, cy, r, paint); }
        if (s != 0) { stroke(s, sw); cv.drawCircle(cx, cy, r, paint); }
    }
    @Override public void roundRect(float l, float t, float r, float b, float rad, int f, int s, float sw) {
        RectF rect = new RectF(l, t, r, b);
        if (f != 0) { fill(f); cv.drawRoundRect(rect, rad, rad, paint); }
        if (s != 0) { stroke(s, sw); cv.drawRoundRect(new RectF(l + sw / 2, t + sw / 2, r - sw / 2, b - sw / 2), rad, rad, paint); }
    }
    @Override public void glow(float l, float t, float r, float b, float rad, int color, float blur) {
        fill(color);
        paint.setMaskFilter(new BlurMaskFilter(blur, BlurMaskFilter.Blur.NORMAL));
        cv.drawRoundRect(new RectF(l, t, r, b), rad, rad, paint);
        paint.setMaskFilter(null);
    }
    @Override public void line(float x1, float y1, float x2, float y2, float w, int color) { stroke(color, w); cv.drawLine(x1, y1, x2, y2, paint); }
    @Override public void arc(float cx, float cy, float r, float start, float sweep, float w, int color) {
        stroke(color, w);
        cv.drawArc(new RectF(cx - r, cy - r, cx + r, cy + r), start, sweep, false, paint);
    }
    @Override public void shape(float[] xy, float corner, int f, int s, float sw) {
        Path p = new Path();
        p.moveTo(xy[0], xy[1]);
        for (int i = 2; i < xy.length; i += 2) p.lineTo(xy[i], xy[i + 1]);
        p.close();
        if (f != 0) { fill(f); if (corner > 0) paint.setPathEffect(new CornerPathEffect(corner)); cv.drawPath(p, paint); }
        if (s != 0) { stroke(s, sw); if (corner > 0) paint.setPathEffect(new CornerPathEffect(corner)); cv.drawPath(p, paint); }
    }
    @Override public void text(String[] runs, int[] colors, int[] weights, float x, float baseline, float size, float spacing, int align) {
        float total = 0;
        float[] w = new float[runs.length];
        for (int i = 0; i < runs.length; i++) { w[i] = measure(runs[i], weights[i], size, spacing); total += w[i]; }
        float at = align < 0 ? x : align == 0 ? x - total / 2 : x - total;
        for (int i = 0; i < runs.length; i++) {
            font(weights[i], size, spacing);
            paint.setColor(colors[i]);
            cv.drawText(runs[i], at, baseline, paint);
            at += w[i];
        }
    }
    @Override public float measure(String text, int weight, float size, float spacing) { font(weight, size, spacing); return paint.measureText(text); }

    private void font(int weight, float size, float spacing) {
        paint.reset();
        paint.setAntiAlias(true);
        paint.setTypeface(faces[Math.max(0, Math.min(2, weight))]);
        paint.setTextSize(size);
        paint.setLetterSpacing(spacing);
    }
}
