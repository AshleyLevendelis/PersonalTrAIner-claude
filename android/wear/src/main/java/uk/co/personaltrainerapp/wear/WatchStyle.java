package uk.co.personaltrainerapp.wear;

import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;

/**
 * THE APP'S LOOK ON THE WATCH: the phone's Nightshift theme, as his approved watch design sets it out (28 Nov 2026,
 * claude.ai/artifact/QTRjZjnFMnMDmdvgwmykPb). Space Grotesk for every word and number (no monospace); mint for the one
 * main action and the key figure; violet for the rest and a build-up; white for the numbers and where he is. One place,
 * so every screen draws from the same values.
 */
final class WatchStyle {
    private WatchStyle() {}

    /**
     * WHAT EVERY SCREEN STANDS ON: the phone's violet light (his "make the watch ui match the phone", 1 Jan 2027, over the dial of
     * the same morning), brightest a little above the middle and dark at the glass. It leans to what he is doing: brighter
     * violet for a rest, teal when it is done, the heart rate's own colour in cardio. Wrist down stays black.
     */
    static final int LIGHT = Color.parseColor("#41358A"), LIGHT_REST = Color.parseColor("#5444A8"), LIGHT_DONE = Color.parseColor("#215A63");
    static final int GROUND_MID = Color.parseColor("#170F36"), GROUND = Color.parseColor("#130E2B");
    /** The phone's figure: unlit from its head down, its edge, what only helps, and the top of what is lit. */
    static final int BODY_HI = Color.parseColor("#5D4EAB"), BODY_LO = Color.parseColor("#2A2158"), BODY_EDGE = Color.parseColor("#59A79BF0"), BODY_DIM = Color.parseColor("#2C5E69"), BODY_ON = Color.parseColor("#9AF5DA");
    /** The steel of the loaded bar, and a rest's words and its bar. */
    static final int BAR = Color.parseColor("#918CC8"), LILAC = Color.parseColor("#D0C6FF");
    /** A bar not lit. */
    static final int OFF = Color.parseColor("#463B8C");
    /** The glass keys: lit, their body, their edge, their shadow; and the chosen one. */
    static final int GLASS_LIT = Color.parseColor("#54459F"), GLASS = Color.parseColor("#2D2362"), GLASS_EDGE = Color.parseColor("#6557B4"), SHADOW = Color.parseColor("#80080420");
    static final int CHOSEN_LIT = Color.parseColor("#1C6B5B"), CHOSEN = Color.parseColor("#133F3A");
    /** The curved button, upper left to lower right: mint, and the dark one. */
    static final int GO_A = Color.parseColor("#7AF3D2"), GO_B = Color.parseColor("#3FD3AB"), WAIT_A = Color.parseColor("#54459F"), WAIT_B = Color.parseColor("#2D2362"), WAIT_EDGE = Color.parseColor("#6557B4");
    /** The soft light round a big number. */
    static final int GLOW = Color.parseColor("#57C4E8FF");

    /** The ground's light leaning to a colour: a heart-rate zone's. */
    static int lightOf(int color) { return mix(BG, color, 0.26f); }
    /** Wrist down: thin and grey-violet on black, nothing bright held in one place. */
    static final int AMBIENT = Color.parseColor("#A9A4C4"), AMBIENT_BIG = Color.parseColor("#C9C6DA"), AMBIENT_ARC = Color.parseColor("#5A5480");
    /** The app's own violet ground: the round timer's setup keeps it, exactly as he approved it (4 Dec 2026). */
    static final int BG = Color.parseColor("#1A1636");
    static final int CARD = Color.parseColor("#241E4E");
    static final int SECONDARY = Color.parseColor("#2E2662");
    static final int BORDER = Color.parseColor("#453C8E");
    static final int FG = Color.parseColor("#F5F3FF");
    static final int MUTED = Color.parseColor("#9A93C9");
    static final int LABEL = Color.parseColor("#B3ADDB");
    static final int TERTIARY = Color.parseColor("#C2BCE8");
    static final int NUM = Color.parseColor("#E4FCF4");
    static final int MINT = Color.parseColor("#5BE9C2");
    static final int ON_MINT = Color.parseColor("#08281F");
    /** The heart rate while lifting: one colour, whatever the zone. */
    static final int HEART = Color.parseColor("#FF7A6B");
    static final int VIOLET = Color.parseColor("#9C8DFF");
    /** The phone's round timer phases (RoundField.tsx FIELD): get ready, rest (amber), done (red); work is MINT. */
    static final int PHASE_READY = Color.parseColor("#C7D2DD");
    static final int WARN = Color.parseColor("#FFB454");
    static final int RED = Color.parseColor("#FF5C7A");

    /** The colour of a phone-timer phase by PhoneTimer.colour's name. */
    // The ink on each phase's colour: the app's own (--phase-*-ink, RoundField's FIELD), held equal by test:watch-app.
    static final int INK_READY = Color.parseColor("#12202E");
    static final int INK_WORK = Color.parseColor("#08281F");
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
}
