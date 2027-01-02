package uk.co.personaltrainerapp.wear;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Shader;

import androidx.core.graphics.PathParser;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.List;

/**
 * THE PHONE'S FIGURE ON THE WATCH (his "make the watch ui match the phone", 1 Jan 2027): the same body, his or hers, with the
 * muscles today's lifts are aimed at lit and what only helps dim. The PHONE says which (session-muscles.ts); the watch never
 * works it out. Its shapes are written from the phone's own (scripts/gen-watch-body.ts). Drawn once to a picture, then shown.
 */
final class BodyFigure {
    /** As the phone sends it. */
    static final class Lit {
        boolean female, back, lower;
        List<String> on, dim;
        String key() { return female + "|" + back + "|" + lower + "|" + on + "|" + dim; }
    }

    private BodyFigure() {}

    /** The whole body this tall, in the design's 480 units: shoulders to hips, or the legs, fill the room over the name. */
    private static final float TALL = 706f;
    /** The picture stands over the name: this much of the glass, fading at its foot. */
    static final int HEIGHT = 284;

    private static String madeFor = "";
    private static Bitmap made;

    /** The picture, `unit` pixels to a design unit; null when the shapes cannot be read (the screen then has none). */
    static Bitmap of(Context c, Lit lit, float unit) {
        String key = lit.key() + "|" + unit;
        if (key.equals(madeFor)) return made;
        Bitmap b = null;
        try { b = draw(c, lit, unit); } catch (Exception | OutOfMemoryError e) { android.util.Log.w("BodyFigure", "not drawn", e); /* the words stand */ }
        madeFor = key; made = b;
        return b;
    }

    private static Bitmap draw(Context c, Lit lit, float unit) throws Exception {
        String view = lit.back ? "back" : "front";
        Path off = new Path(), dim = new Path(), on = new Path();
        float cx = 0, top = 0, tall = 1;
        try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getResources().openRawResource(lit.female ? R.raw.body_female : R.raw.body_male)))) {
            for (String row = r.readLine(); row != null; row = r.readLine()) {
                String[] f = row.split("\\|", 3);
                if (f.length < 3) continue;
                if (f[0].equals("crop")) {
                    if (!f[1].equals(view)) continue;
                    String[] n = f[2].split(" ");
                    cx = Float.parseFloat(n[0]) + Float.parseFloat(n[2]) / 2f; top = Float.parseFloat(n[1]); tall = Float.parseFloat(n[3]);
                } else if (f[0].equals(view)) (lit.on.contains(f[1]) ? on : lit.dim.contains(f[1]) ? dim : off).addPath(PathParser.createPathFromPathData(f[2]));
            }
        }
        int w = Math.round(480 * unit), h = Math.round(HEIGHT * unit);
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas to = new Canvas(b);
        float s = TALL / tall, startY = lit.lower ? -258f : 14f;
        to.save();
        to.scale(unit, unit);
        to.translate(240 - cx * s, startY - top * s);
        to.scale(s, s);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.DITHER_FLAG);
        p.setShader(new LinearGradient(0, top, 0, top + tall * 0.82f, WatchStyle.BODY_HI, WatchStyle.BODY_LO, Shader.TileMode.CLAMP));
        to.drawPath(off, p);
        p.setShader(null);
        p.setColor(WatchStyle.BODY_DIM);
        to.drawPath(dim, p);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(1.8f);
        p.setColor(WatchStyle.BODY_EDGE);
        to.drawPath(off, p);
        p.setColor(WatchStyle.alpha(WatchStyle.MINT, 0.4f));
        to.drawPath(dim, p);
        p.setStyle(Paint.Style.FILL);
        p.setColor(WatchStyle.MINT);
        p.setShadowLayer(34f, 0, 0, WatchStyle.alpha(WatchStyle.MINT, 0.75f));
        to.drawPath(on, p);
        p.clearShadowLayer();
        // Lit from above, over the part of the body in view.
        float seen = top - startY / s;
        p.setShader(new LinearGradient(0, seen, 0, seen + 260f / s, WatchStyle.BODY_ON, WatchStyle.GO_B, Shader.TileMode.CLAMP));
        to.drawPath(on, p);
        p.setShader(null);
        p.setStyle(Paint.Style.STROKE);
        p.setColor(WatchStyle.alpha(WatchStyle.NUM, 0.5f));
        to.drawPath(on, p);
        to.restore();
        // IT FADES BEFORE THE NAME BEGINS (and, cropped on the legs, in from the top of the glass).
        Paint fade = new Paint();
        fade.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_IN));
        fade.setShader(new LinearGradient(0, 0, 0, h, new int[] { lit.lower ? 0x50000000 : 0xFF000000, 0xFF000000, 0xFF000000, 0x30000000, 0 }, new float[] { 0f, 0.2f, 0.66f, 0.87f, 1f }, Shader.TileMode.CLAMP));
        to.drawRect(0, 0, w, h, fade);
        return b;
    }
}
