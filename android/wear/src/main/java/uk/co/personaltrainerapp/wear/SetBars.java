package uk.co.personaltrainerapp.wear;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.View;

/** A ROW OF SHORT LIT BARS, one each: the sets of a lift (done, this one, still to come), or cardio's five zones. */
final class SetBars extends View {
    static final float HEIGHT = 13f, GAP = 7f, GLOW = 16f;
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float unit;
    private int[] colors = new int[0];

    SetBars(Context c, float unit) { super(c); this.unit = unit; setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO); }

    /** One colour a bar; 0 for one that is not lit. */
    SetBars show(int[] each) {
        if (!java.util.Arrays.equals(each, colors)) { colors = each.clone(); invalidate(); }
        return this;
    }

    /** What a face's states look like as bars. */
    static int[] of(int[] states) {
        int[] o = new int[states.length];
        for (int i = 0; i < o.length; i++) o[i] = states[i] == FaceView.DONE ? WatchStyle.MINT : states[i] == FaceView.CURRENT ? WatchStyle.NUM : 0;
        return o;
    }

    static int[] zones(int zone) {
        int[] o = new int[5];
        if (zone > 0) o[zone - 1] = WatchStyle.zoneColor(zone);
        return o;
    }

    /** The view stands GLOW clear of its bars on every side, so their light is never cut. */
    @Override
    protected void onDraw(Canvas c) {
        int n = colors.length;
        if (n == 0) return;
        c.save();
        c.scale(unit, unit);
        float w = getWidth() / unit - 2 * GLOW, gap = n > 10 ? 3f : GAP, each = (w - gap * (n - 1)) / n;
        for (int i = 0; i < n; i++) {
            float x = GLOW + i * (each + gap);
            p.setColor(colors[i] == 0 ? WatchStyle.OFF : colors[i]);
            if (colors[i] != 0) p.setShadowLayer(8f, 0, 0, WatchStyle.alpha(colors[i], 0.6f)); else p.clearShadowLayer();
            c.drawRoundRect(x, GLOW, x + each, GLOW + HEIGHT, HEIGHT / 2, HEIGHT / 2, p);
        }
        c.restore();
    }
}
