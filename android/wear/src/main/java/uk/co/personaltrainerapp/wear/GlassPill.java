package uk.co.personaltrainerapp.wear;

import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.Outline;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RadialGradient;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.View;

/**
 * A KEY OF VIOLET GLASS (his "Build this look", 1 Jan 2027: his round timer's pills, on every screen): lit from its upper
 * left, a fine edge, a soft shadow under it. CHOSEN is the same glass in deep mint, with a mint edge and a glow.
 */
final class GlassPill extends Drawable {
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final boolean chosen;
    private final float unit, radius;
    private final RectF r = new RectF();
    private Shader fill;

    private GlassPill(float radius, float unit, boolean chosen) { this.radius = radius; this.unit = unit; this.chosen = chosen; }

    /** `radius` and `unit` in pixels: the corner, and how big one of the design's 480 units is here. */
    static GlassPill of(float radius, float unit, boolean chosen) { return new GlassPill(radius, unit, chosen); }

    /** Puts it under `v`, and the light of a touch over it (a ripple round the glass itself would cut its shadow square). */
    void under(View v) {
        GradientDrawable mask = new GradientDrawable();
        mask.setCornerRadius(radius);
        mask.setColor(Color.WHITE);
        v.setBackground(this);
        v.setForeground(new RippleDrawable(ColorStateList.valueOf(Color.argb(56, 255, 255, 255)), null, mask));
    }

    @Override
    protected void onBoundsChange(Rect b) {
        fill = new RadialGradient(b.left + b.width() * (chosen ? 0.4f : 0.35f), b.top + b.height() * 0.22f, Math.max(1f, Math.max(b.width(), b.height()) * 0.75f),
                chosen ? WatchStyle.CHOSEN_LIT : WatchStyle.GLASS_LIT, chosen ? WatchStyle.CHOSEN : WatchStyle.GLASS, Shader.TileMode.CLAMP);
    }

    @Override
    public void draw(Canvas c) {
        float line = (chosen ? 3f : 2f) * unit;
        r.set(getBounds());
        r.inset(line / 2, line / 2);
        p.setStyle(Paint.Style.FILL);
        p.setShader(fill);
        if (chosen) p.setShadowLayer(12 * unit, 0, 0, WatchStyle.alpha(WatchStyle.MINT, 0.5f));
        else p.setShadowLayer(9 * unit, 0, 5 * unit, WatchStyle.SHADOW);
        c.drawRoundRect(r, radius, radius, p);
        p.clearShadowLayer();
        p.setShader(null);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(line);
        p.setColor(chosen ? WatchStyle.MINT : WatchStyle.GLASS_EDGE);
        c.drawRoundRect(r, radius, radius, p);
    }

    /** No outline: its shadow is its own. */
    @Override public void getOutline(Outline o) { o.setEmpty(); }
    @Override public void setAlpha(int a) { }
    @Override public void setColorFilter(ColorFilter f) { }
    @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
}
