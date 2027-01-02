package uk.co.personaltrainerapp.wear;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.view.View;

import java.util.Locale;

/**
 * THE BAR AS IT SHOULD LOOK ON THE RACK (the phone's own drawing, LoadedBar.tsx; 1 Jan 2027): real plates in the gym's colours,
 * heaviest inside. Only for a lift the phone says is on a bar, and only where the plates make the weight exactly.
 */
final class LoadedBar extends View {
    private static final double[] PLATES = { 25, 20, 15, 10, 5, 2.5, 1.25 };
    private static final int[] COLOR = { Color.parseColor("#E5484D"), Color.parseColor("#3E7BFA"), Color.parseColor("#F2B93B"), Color.parseColor("#3FBF5F"), Color.parseColor("#F2F2F5"), Color.parseColor("#8C93A8"), Color.parseColor("#C9CCD8") };
    private static final float[] TALL = { 1f, 1f, .9f, .76f, .58f, .48f, .4f };
    static final int WIDTH = 356;

    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float unit;
    private int[] plates = new int[0];

    LoadedBar(Context c, float unit) { super(c); this.unit = unit; }

    /** The plates on one side, heaviest first, as indexes into PLATES; null where they do not make it. */
    static int[] side(double kg, double bar) {
        if (!(bar > 0) || !(kg >= bar)) return null;
        double left = (kg - bar) / 2;
        int[] out = new int[64];
        int n = 0;
        for (int i = 0; i < PLATES.length; i++) while (left + 1e-6 >= PLATES[i] && n < out.length) { out[n++] = i; left -= PLATES[i]; }
        return left > 0.005 ? null : java.util.Arrays.copyOf(out, n);
    }

    /** "Each side: 25, 5, 2.5", or "" where the plates do not make it. */
    static String words(double kg, double bar) {
        int[] s = side(kg, bar);
        if (s == null) return "";
        if (s.length == 0) return "Just the bar";
        StringBuilder b = new StringBuilder("Each side: ");
        for (int i = 0; i < s.length; i++) b.append(i > 0 ? ", " : "").append(LiftFlow.kgText(PLATES[s[i]]));
        return b.toString();
    }

    /** False, and nothing drawn, where the plates do not make it. */
    boolean show(double kg, double bar) {
        int[] s = side(kg, bar);
        setVisibility(s == null ? INVISIBLE : VISIBLE);
        if (s == null) return false;
        setContentDescription(String.format(Locale.UK, "The bar at %s kg. %s", LiftFlow.kgText(kg), words(kg, bar)));
        plates = s;
        invalidate();
        return true;
    }

    @Override
    protected void onDraw(Canvas c) {
        float h = getHeight() / unit, mid = h / 2, w = WIDTH, inner = 74;
        c.save();
        c.scale(unit, unit);
        p.setStyle(Paint.Style.FILL);
        p.setColor(WatchStyle.BAR);
        c.drawRoundRect(54, mid - 3.5f, w - 54, mid + 3.5f, 3.5f, 3.5f, p);
        for (float x : new float[] { 4, w - 72 }) c.drawRoundRect(x, mid - 5, x + 68, mid + 5, 4, 4, p);
        float wide = Math.min(14f, 66f / Math.max(1, plates.length) - 2), x = inner;
        for (int i : plates) {
            float pw = i < 5 ? wide : wide * .78f, ph = (h - 2) * TALL[i];
            x -= pw + 2;
            for (float at : new float[] { x, w - x - pw }) {
                p.setStyle(Paint.Style.FILL);
                p.setColor(COLOR[i]);
                c.drawRoundRect(at, mid - ph / 2, at + pw, mid + ph / 2, 3.5f, 3.5f, p);
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(1f);
                p.setColor(0x47FFFFFF);
                c.drawRoundRect(at, mid - ph / 2, at + pw, mid + ph / 2, 3.5f, 3.5f, p);
            }
        }
        c.restore();
    }
}
