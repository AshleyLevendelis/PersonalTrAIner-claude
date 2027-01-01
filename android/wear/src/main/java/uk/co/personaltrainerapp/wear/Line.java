package uk.co.personaltrainerapp.wear;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.view.View;

import java.util.ArrayList;
import java.util.List;

/**
 * ONE LINE OF THE DESIGN'S TEXT, drawn as its HTML draws it (28 Nov 2026): a line box of the design's height with the
 * words centred in it, in one or more colours and sizes ("24:37" + "min"). A line
 * too wide for the round face shrinks to fit rather than wrapping or clipping. Sizes are in the design's 480 units.
 */
final class Line extends View {
    private static final class Part {
        final String text; final int color; final float size; final Typeface face; final float gap;
        Part(String text, int color, float size, Typeface face, float gap) { this.text = text; this.color = color; this.size = size; this.face = face; this.gap = gap; }
    }

    private final List<Part> parts = new ArrayList<>();
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
    private final float unit, height;
    private float maxWidth = 400f, spacing;
    private boolean caps, open;
    private int glow;

    Line(Context c, float unit, float height) {
        super(c);
        this.unit = unit;
        this.height = height;
    }

    Line add(String text, int color, float size, Typeface face) { return add(text, color, size, face, 0); }

    /** `gap`: space before this part, design units. */
    Line add(String text, int color, float size, Typeface face, float gap) {
        parts.add(new Part(text, color, size, face, gap));
        invalidate();
        return this;
    }

    Line clear() { parts.clear(); invalidate(); return this; }

    /** One part in the line's first style: the countdowns and clocks, redrawn as they run. */
    void text(String value) {
        if (parts.isEmpty()) return;
        Part f = parts.get(0);
        if (parts.size() == 1 && f.text.equals(value)) return;
        parts.set(0, new Part(value, f.color, f.size, f.face, f.gap));
        invalidate();
    }

    /** The first two parts at once: the round timer's time and the phase word beside it (W-B). */
    void text(String first, String second) {
        if (parts.size() < 2) { text(first); return; }
        Part f = parts.get(0), g = parts.get(1);
        if (f.text.equals(first) && g.text.equals(second)) return;
        parts.set(0, new Part(first, f.color, f.size, f.face, f.gap));
        parts.set(1, new Part(second, g.color, g.size, g.face, g.gap));
        invalidate();
    }

    /** Every part in one colour (the phase's ink, W-B). */
    void colorAll(int color) {
        boolean changed = false;
        for (int i = 0; i < parts.size(); i++) {
            Part f = parts.get(i);
            if (f.color != color) { parts.set(i, new Part(f.text, color, f.size, f.face, f.gap)); changed = true; }
        }
        if (changed) invalidate();
    }

    void color(int color) {
        if (parts.isEmpty() || parts.get(0).color == color) return;
        Part f = parts.get(0);
        parts.set(0, new Part(f.text, color, f.size, f.face, f.gap));
        invalidate();
    }

    String words() {
        StringBuilder b = new StringBuilder();
        for (Part p : parts) b.append(p.text).append(' ');
        return b.toString().trim();
    }

    /**
     * THE WATCH'S TEXT SIZE SETTING (23 Dec 2026): the words grow with it as far as this line's own box allows, and never
     * shrink with it. At the standard size nothing changes.
     */
    private float boost() {
        float scale = getResources().getConfiguration().fontScale, big = 0;
        for (Part p : parts) big = Math.max(big, p.size);
        return big <= 0 ? 1f : Math.max(1f, Math.min(scale, 0.916f * height / big));
    }

    /**
     * How the line is drawn: {letter spacing, size}. A line too wide for its place first closes up its letter spacing,
     * then shrinks. Its place is `max`, or less where the round glass (inside the ring on its edge) is narrower.
     */
    float[] fit() {
        float b = boost(), max = Math.min(maxWidth * unit, glassWidth());
        if (width(b, spacing) <= max) return new float[] { spacing, b };
        float tight = Math.min(spacing, 0.04f);
        float w = width(b, tight);
        if (w <= max) return new float[] { Math.max(tight, spacing - (width(b, spacing) - max) / Math.max(1f, width(b, spacing) - w) * (spacing - tight)), b };
        return new float[] { tight, b * max / w };
    }

    /** Inside the ring on the watch's edge, design units from the centre. */
    static final float INSIDE_RING = 205f;

    /** How wide the glass is where this line sits, pixels; no limit in a list that scrolls. */
    private float glassWidth() {
        float top = 0, big = 0;
        if (open) return Float.MAX_VALUE;
        View v = this;
        while (true) {
            top += v.getTop();
            if (!(v.getParent() instanceof View) || v.getId() == android.R.id.content) break;
            v = (View) v.getParent();
            if (v instanceof android.widget.ScrollView) return Float.MAX_VALUE;
        }
        for (Part p : parts) big = Math.max(big, p.size);
        // From the glass's middle to the far edge of the capitals.
        float middle = top + getHeight() / 2f - v.getTop(), far = Math.abs(middle - v.getHeight() / 2f) + big * 0.36f * unit, r = INSIDE_RING * unit;
        return v.getHeight() <= 0 || far >= r ? Float.MAX_VALUE : 2f * (float) Math.sqrt(r * r - far * far);
    }

    /** The size its biggest words are drawn at, design units (the tests hold it to a floor). */
    float drawnSize() {
        float big = 0;
        for (Part p : parts) big = Math.max(big, p.size);
        return big * fit()[1];
    }

    /** How far it had to shrink to fit, 1 for not at all. */
    float shrink() { return fit()[1]; }

    /** ...and how wide they are drawn, pixels. */
    float drawnWidth() { float[] f = fit(); return width(f[1], f[0]); }

    Line max(float units) { maxWidth = units; return this; }
    Line spacing(float em) { spacing = em; return this; }
    /** A SMALL HEADING IN SPACED CAPITALS, as his round timer's are; it is still read out as written. */
    Line caps() { caps = true; spacing = 0.12f; return this; }
    /** A soft light round the words: the one big number on a screen. */
    Line glow(int color) { glow = color; return this; }
    /** Below the curved button's line, where the edge has no ring to keep clear of. */
    Line foot() { open = true; return this; }

    private String drawn(Part p) { return caps ? p.text.toUpperCase(java.util.Locale.UK) : p.text; }

    @Override
    protected void onMeasure(int w, int h) {
        setMeasuredDimension(MeasureSpec.getSize(w), Math.round(height * unit));
    }

    @Override
    protected void onDraw(Canvas canvas) {
        if (parts.isEmpty()) return;
        float[] f = fit();
        float gap = f[0], k = f[1];
        float x = (getWidth() - width(k, gap)) / 2f;
        Part big = parts.get(0);
        for (Part p : parts) if (p.size > big.size) big = p;
        style(big, k, gap);
        Paint.FontMetrics fm = paint.getFontMetrics();
        float baseline = getHeight() / 2f - (fm.ascent + fm.descent) / 2f;
        for (Part p : parts) {
            style(p, k, gap);
            x += p.gap * unit * k;
            if (glow != 0) paint.setShadowLayer(13 * unit, 0, 0, glow); else paint.clearShadowLayer();
            canvas.drawText(drawn(p), x, baseline, paint);
            x += paint.measureText(drawn(p));
        }
    }

    private float width(float k, float letterGap) {
        float w = 0;
        for (Part p : parts) { style(p, k, letterGap); w += p.gap * unit * k + paint.measureText(drawn(p)); }
        return w;
    }

    private void style(Part p, float k, float letterGap) {
        paint.setColor(p.color);
        paint.setTypeface(p.face);
        paint.setTextSize(p.size * unit * k);
        paint.setLetterSpacing(letterGap);
    }

    @Override
    public CharSequence getAccessibilityClassName() { return android.widget.TextView.class.getName(); }

    @Override
    public void onInitializeAccessibilityNodeInfo(android.view.accessibility.AccessibilityNodeInfo info) {
        super.onInitializeAccessibilityNodeInfo(info);
        info.setText(words());
    }
}
