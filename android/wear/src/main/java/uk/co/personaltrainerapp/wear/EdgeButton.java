package uk.co.personaltrainerapp.wear;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.view.View;

/**
 * THE ONE MAIN ACTION, A BAND THAT HUGS THE FOOT OF THE GLASS (his "Build A", 31 Dec 2026; the shape is his own round timer's
 * START). Always in the same place, so a thumb finds it without looking. Mint for the thing to do; dark for a way out of a
 * wait (Skip rest, Pause). Its words follow the curve and shrink to stay on it. Drawn in the design's units, 480 across; it
 * stands in the bottom 140 of them. Lit mint with a glow round it, its words in capitals, as his round timer's START is
 * (his "Build this look", 1 Jan 2027).
 */
final class EdgeButton extends View {
    /** Where the view starts, and the band's own shape: outer and inner radius, half its angle, its corners. */
    static final int TOP = 340, HEIGHT = 140;
    static final float OUTER = 230f, INNER = 146f, HALF = 38f, CORNER = 9f;
    /** The words keep this much of the band's angle, either side of the middle. */
    private static final float WORDS_HALF = 35.5f, SPACED = 0.065f;

    private final String words, caps;
    private final Shader fill;
    private final boolean main;
    private final float unit, size;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path band = band(), line = new Path();
    private final float drawn;

    EdgeButton(Context c, float unit, String words, boolean main, float size) {
        super(c);
        this.unit = unit;
        this.words = words;
        caps = words.toUpperCase(java.util.Locale.UK);
        fill = new LinearGradient(98, 355, 268, 470, main ? WatchStyle.GO_A : WatchStyle.WAIT_A, main ? WatchStyle.GO_B : WatchStyle.WAIT_B, Shader.TileMode.CLAMP);
        this.main = main;
        paint.setTypeface(WatchStyle.bold(c));
        paint.setTextSize(size * Math.min(1.12f, Math.max(1f, c.getResources().getConfiguration().fontScale)));
        // A LONG NAME IS SET A LITTLE SMALLER, then closes up, and only then shrinks to fit.
        float room = room(size);
        paint.setLetterSpacing(SPACED);
        if (paint.measureText(caps) * 0.82f > room) paint.setLetterSpacing(0.01f);
        float w = paint.measureText(caps);
        this.size = size;
        drawn = w > room ? paint.getTextSize() * room / w : paint.getTextSize();
        float r = baseline(size);
        line.addArc(new RectF(240 - r, 240 - r, 240 + r, 240 + r), 90 + 60, -120);
        setContentDescription(words);
        setClickable(true);
        setFocusable(true);
    }

    String words() { return words; }
    /** The size the words are drawn at, design units (the tests hold it to a floor). */
    float drawnSize() { return drawn; }

    private static float baseline(float size) { return (OUTER + INNER) / 2 + size * 0.35f; }
    private static float room(float size) { return (float) Math.toRadians(2 * WORDS_HALF) * (INNER + OUTER) / 2; }

    /** A point on the glass: degrees clockwise from its foot, and how far from the middle. */
    private static float px(float deg, float r) { return 240 - r * (float) Math.sin(Math.toRadians(deg)); }
    private static float py(float deg, float r) { return 240 + r * (float) Math.cos(Math.toRadians(deg)); }

    private static Path band() {
        float in = (float) Math.toDegrees(CORNER / INNER), out = (float) Math.toDegrees(CORNER / OUTER);
        RectF inner = new RectF(240 - INNER, 240 - INNER, 240 + INNER, 240 + INNER), outer = new RectF(240 - OUTER, 240 - OUTER, 240 + OUTER, 240 + OUTER);
        Path p = new Path();
        // Along the inside from left to right, round the corner, back along the glass from right to left.
        p.arcTo(inner, 90 + HALF - in, -2 * (HALF - in), true);
        p.quadTo(px(-HALF, INNER), py(-HALF, INNER), px(-HALF, INNER + CORNER), py(-HALF, INNER + CORNER));
        p.lineTo(px(-HALF, OUTER - CORNER), py(-HALF, OUTER - CORNER));
        p.quadTo(px(-HALF, OUTER), py(-HALF, OUTER), px(-HALF + out, OUTER), py(-HALF + out, OUTER));
        p.arcTo(outer, 90 - HALF + out, 2 * (HALF - out), false);
        p.quadTo(px(HALF, OUTER), py(HALF, OUTER), px(HALF, OUTER - CORNER), py(HALF, OUTER - CORNER));
        p.lineTo(px(HALF, INNER + CORNER), py(HALF, INNER + CORNER));
        p.quadTo(px(HALF, INNER), py(HALF, INNER), px(HALF - in, INNER), py(HALF - in, INNER));
        p.close();
        return p;
    }

    @Override
    protected void drawableStateChanged() { super.drawableStateChanged(); invalidate(); }

    @Override
    protected void onDraw(Canvas canvas) {
        canvas.save();
        canvas.scale(unit, unit);
        canvas.translate(0, -TOP);
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(WatchStyle.MINT);
        paint.setShader(fill);
        if (main) paint.setShadowLayer(13f, 0, 0, WatchStyle.alpha(WatchStyle.MINT, 0.5f));
        canvas.drawPath(band, paint);
        paint.setShader(null);
        paint.clearShadowLayer();
        if (isPressed()) { paint.setColor(WatchStyle.alpha(WatchStyle.FG, 0.25f)); canvas.drawPath(band, paint); }
        if (!main) {
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(2f);
            paint.setColor(WatchStyle.WAIT_EDGE);
            canvas.drawPath(band, paint);
            paint.setStyle(Paint.Style.FILL);
        }
        paint.setColor(main ? WatchStyle.ON_MINT : WatchStyle.NUM);
        paint.setTextSize(drawn);
        paint.setTextAlign(Paint.Align.CENTER);
        canvas.drawTextOnPath(caps, line, 0, (drawn - size) * 0.35f, paint);
        canvas.restore();
    }

    @Override
    public CharSequence getAccessibilityClassName() { return android.widget.Button.class.getName(); }
}
