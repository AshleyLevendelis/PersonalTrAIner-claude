package uk.co.personaltrainerapp.wear;

import android.content.Context;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ScrollView;

import java.util.ArrayList;
import java.util.List;

/**
 * A FINGER IS BIGGER THAN THE WORDS (23 Dec 2026). The approved screens draw controls as small as 19 dp high; Google asks for
 * 48 dp of touch, and a wet hand mid-set needs it. This holds the screen and decides which control a touch means, so the
 * look stays and the reach grows: a touch on a control is that control's; one beside it goes to the nearest whose 48 dp
 * box holds it. Where a screen packs several close together it says which band each one has (`reach`), so they share the
 * room on purpose and the main button never loses.
 */
final class TouchLayout extends FrameLayout {
    static final float MIN_DP = 48f;

    private static final class Band { final View v; final float l, t, r, b; Band(View v, float l, float t, float r, float b) { this.v = v; this.l = l; this.t = t; this.r = r; this.b = b; } }
    private final List<Band> bands = new ArrayList<>();
    private View held;

    TouchLayout(Context c) { super(c); }

    /** This control answers to the whole of this band of the face, in design units (480 across). */
    void reach(View v, float left, float top, float right, float bottom) { bands.add(new Band(v, left, top, right, bottom)); }

    void clear() { bands.clear(); held = null; removeAllViews(); }

    /** Where a view is drawn in this layout, pixels: {left, top, right, bottom}. */
    private float[] at(View v) {
        float x = 0, y = 0;
        for (View p = v; p != this && p != null; p = p.getParent() instanceof View ? (View) p.getParent() : null) { x += p.getLeft(); y += p.getTop(); }
        return new float[] { x, y, x + v.getWidth(), y + v.getHeight() };
    }

    private static boolean live(View v) { for (View p = v; p != null; p = p.getParent() instanceof View ? (View) p.getParent() : null) if (p.getVisibility() != VISIBLE) return false; return v.getWidth() > 0; }

    private static void controls(ViewGroup g, List<View> out) {
        for (int i = 0; i < g.getChildCount(); i++) {
            View v = g.getChildAt(i);
            if (v.getVisibility() != VISIBLE) continue;
            if (v.isClickable() || v.isLongClickable()) out.add(v);
            else if (v instanceof ViewGroup) controls((ViewGroup) v, out);
        }
    }

    /** The control a touch at (x, y) means, or null. */
    View targetAt(float x, float y) {
        float unit = Math.min(getWidth(), getHeight()) / 480f, min = MIN_DP * getResources().getDisplayMetrics().density;
        for (Band b : bands) if (live(b.v) && x >= b.l * unit && x < b.r * unit && y >= b.t * unit && y < b.b * unit) return b.v;
        List<View> all = new ArrayList<>();
        controls(this, all);
        View best = null;
        float nearest = Float.MAX_VALUE;
        for (View v : all) {
            if (banded(v)) continue;
            float[] r = at(v);
            float cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2, w = Math.max(min, r[2] - r[0]) / 2, h = Math.max(min, r[3] - r[1]) / 2;
            // At the edge of the glass the box moves in rather than hanging over it.
            cy = Math.max(h, Math.min(getHeight() - h, cy));
            // The button at the foot of the glass has everything under it.
            boolean foot = cy + h > getHeight() * 0.85f && y >= cy;
            if (Math.abs(x - cx) > w || (Math.abs(y - cy) > h && !foot)) continue;
            float dx = Math.max(0, Math.max(r[0] - x, x - r[2])), dy = Math.max(0, Math.max(r[1] - y, y - r[3])), d = dx * dx + dy * dy;
            if (d < nearest) { nearest = d; best = v; }
        }
        return best;
    }

    private boolean banded(View v) { for (Band b : bands) if (b.v == v) return true; return false; }

    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        // A list scrolls and its rows are tall enough: Android's own way there; so are the round setup's (its own reach).
        if (getChildCount() == 0 || getChildAt(0) instanceof ScrollView || getChildAt(0) instanceof RoundSetupView) return super.dispatchTouchEvent(ev);
        if (ev.getActionMasked() == MotionEvent.ACTION_DOWN) held = targetAt(ev.getX(), ev.getY());
        if (held == null) return true;
        // SLID AWAY: the press is let go, never finished somewhere else.
        if (ev.getActionMasked() != MotionEvent.ACTION_DOWN && ev.getActionMasked() != MotionEvent.ACTION_CANCEL && targetAt(ev.getX(), ev.getY()) != held) {
            MotionEvent off = MotionEvent.obtain(ev);
            off.setAction(MotionEvent.ACTION_CANCEL);
            held.dispatchTouchEvent(off);
            off.recycle();
            held = null;
            return true;
        }
        // The finger, as if on the control: moved into its box, so one that lands beside it still presses and releases it.
        float[] r = at(held);
        MotionEvent on = MotionEvent.obtain(ev);
        on.setLocation(Math.max(1, Math.min(held.getWidth() - 1, ev.getX() - r[0])), Math.max(1, Math.min(held.getHeight() - 1, ev.getY() - r[1])));
        held.dispatchTouchEvent(on);
        on.recycle();
        if (ev.getActionMasked() == MotionEvent.ACTION_UP || ev.getActionMasked() == MotionEvent.ACTION_CANCEL) held = null;
        return true;
    }
}
