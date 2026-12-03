package uk.co.personaltrainerapp.wear;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;

/**
 * THE APP'S LOOK ON THE WATCH: the phone's Nightshift theme, as his approved watch design sets it out (28 Nov 2026,
 * claude.ai/artifact/QTRjZjnFMnMDmdvgwmykPb). Space Grotesk for every word and number (no monospace); mint for the one
 * main action and the key figure; violet for the current set and the rest; the weight's "kg" in light blue. One place,
 * so every screen draws from the same values.
 */
final class WatchStyle {
    private WatchStyle() {}

    static final int BG = Color.parseColor("#1A1636");
    static final int CARD = Color.parseColor("#241E4E");
    static final int CARD_2 = Color.parseColor("#221C4A");
    static final int SECONDARY = Color.parseColor("#2E2662");
    static final int BORDER = Color.parseColor("#453C8E");
    static final int FG = Color.parseColor("#F5F3FF");
    static final int MUTED = Color.parseColor("#9A93C9");
    static final int LABEL = Color.parseColor("#B3ADDB");
    static final int TERTIARY = Color.parseColor("#C2BCE8");
    static final int NUM = Color.parseColor("#E4FCF4");
    static final int ON_OUTLINE = Color.parseColor("#E7E3FF");
    static final int MINT = Color.parseColor("#5BE9C2");
    static final int MINT_2 = Color.parseColor("#3ED3AA");
    static final int MINT_LIT = Color.parseColor("#6FF0CB");
    static final int ON_MINT = Color.parseColor("#08281F");
    static final int VIOLET = Color.parseColor("#9C8DFF");
    static final int KG = Color.parseColor("#7CC8F0");
    static final int SEG_UPCOMING = Color.parseColor("#3E3584");
    static final int TRACK_DARK = SECONDARY;
    /** The phone's round timer phases (RoundField.tsx FIELD): get ready, rest (amber), done (red); work is MINT. */
    static final int PHASE_READY = Color.parseColor("#C7D2DD");
    static final int WARN = Color.parseColor("#FFB454");
    static final int RED = Color.parseColor("#FF5C7A");

    /** The colour of a phone-timer phase by PhoneTimer.colour's name. */
    // The ink on each phase's colour: the app's own (--phase-*-ink, RoundField's FIELD), held equal by test:watch-app.
    static final int INK_READY = Color.parseColor("#12202E");
    static final int INK_WORK = Color.parseColor("#053026");
    static final int INK_REST = Color.parseColor("#3A2205");
    static final int INK_DONE = Color.parseColor("#4A0716");

    /** The ink for a phase's full-colour screen (W-B, his mock-up of 3 Dec 2026). */
    static int phaseInk(String name) {
        switch (name) {
            case "ready": return INK_READY;
            case "rest": return INK_REST;
            case "done": return INK_DONE;
            default: return INK_WORK;
        }
    }

    static int phaseColor(String name) {
        switch (name) {
            case "ready": return PHASE_READY;
            case "rest": return WARN;
            case "done": return RED;
            default: return MINT;
        }
    }

    /** The five zones' colours (his brief): very easy, easy, moderate, hard, max. Zone 0 (no zone known) reads as 1. */
    static int zoneColor(int zone) {
        switch (zone) {
            case 2: return MINT;
            case 3: return Color.parseColor("#FFB547");
            case 4: return Color.parseColor("#FF7A6B");
            case 5: return Color.parseColor("#FF5577");
            default: return TERTIARY;
        }
    }

    static int alpha(int color, float a) {
        return Color.argb(Math.round(255 * a), Color.red(color), Color.green(color), Color.blue(color));
    }

    /** `t` of the way from a to b. */
    static int mix(int a, int b, float t) {
        return Color.rgb(Math.round(Color.red(a) + (Color.red(b) - Color.red(a)) * t),
                Math.round(Color.green(a) + (Color.green(b) - Color.green(a)) * t),
                Math.round(Color.blue(a) + (Color.blue(b) - Color.blue(a)) * t));
    }

    private static Typeface medium, semibold, bold;

    static Typeface medium(Context c) { if (medium == null) medium = load(c, R.font.space_grotesk_medium, Typeface.DEFAULT); return medium; }
    static Typeface semibold(Context c) { if (semibold == null) semibold = load(c, R.font.space_grotesk_semibold, Typeface.DEFAULT_BOLD); return semibold; }
    static Typeface bold(Context c) { if (bold == null) bold = load(c, R.font.space_grotesk_bold, Typeface.DEFAULT_BOLD); return bold; }

    private static Typeface load(Context c, int id, Typeface fallback) {
        try { return c.getResources().getFont(id); } catch (Exception e) { return fallback; }
    }

    /** The main action: the mint gradient pill (135 degrees), a ripple across it. `lit` is the brighter Log set mint. */
    static RippleDrawable mintPill(float radius, boolean lit) {
        GradientDrawable fill = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[] { lit ? MINT_LIT : MINT, MINT_2 });
        fill.setCornerRadius(radius);
        return new RippleDrawable(ColorStateList.valueOf(Color.argb(60, 255, 255, 255)), fill, null);
    }

    /** A secondary action: the card fill with the border's outline. */
    static RippleDrawable outlinePill(float radius, float stroke, int fillColor) {
        GradientDrawable fill = new GradientDrawable();
        fill.setCornerRadius(radius);
        fill.setColor(fillColor);
        fill.setStroke(Math.max(1, Math.round(stroke)), BORDER);
        GradientDrawable mask = new GradientDrawable();
        mask.setCornerRadius(radius);
        mask.setColor(Color.WHITE);
        return new RippleDrawable(ColorStateList.valueOf(Color.argb(40, 255, 255, 255)), fill, mask);
    }
}
