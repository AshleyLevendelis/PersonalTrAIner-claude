package uk.co.personaltrainerapp.wear;

/**
 * T1 · TIMERS (his approved design, 6 Dec 2026: claude.ai/artifact/QTRjZjnFMnMDmdvgwmykPb, the board "T1 · Timers").
 * "‹ TIMERS" back at the top, a 2 × 2 grid of tiles kept inside the round screen (Round, Timer, Stopwatch, Lap), the
 * last round setup under it, and a mint START that repeats it with the countdown. The bezel moves the selection, a
 * tap opens a tile. With no last setup START reads "START" and opens the Round setup instead.
 *
 * PLAIN JAVA, NO ANDROID: the layout and its drawing, issued to a WatchPen; test:watch-screens runs it with the JDK.
 */
final class TimersMenu implements DrawnScreen {
    static final int ROUND = 0, TIMER = 1, STOPWATCH = 2, LAP = 3, BACK = 4, START = 5;
    static final String[] NAMES = { "Round", "Timer", "Stopwatch", "Lap" };
    static final String[] LINES = { "Tabata, EMOM", "Counts down", "Counts up", "Records laps" };

    interface Actions { void open(int tile); void back(); void start(); }

    int selected = ROUND;
    /** "Custom · 1:10 · 4 × 10s / 10s", or null with no last round. */
    String last;
    /** The phone's get-ready seconds (-1: not known). */
    int countdown = -1;
    final Colors c;
    Actions actions;

    TimersMenu(Colors c) { this.c = c; }

    static final class Colors {
        int bg, back, tile, tileBorder, tileIcon, tileLine, fg, sel, mint, mintGlow, label, lastText, onMint;
    }

    // ---------------------------------------------------------------- the layout, in the face's 480 units

    static final float CX = 240, CY = 240;
    static final float BACK_Y = 56;
    static final float[] COL_L = { 68, 250 }, ROW_T = { 80, 196 };
    static final float TILE_W = 162, TILE_H = 106, TILE_R = 28;
    static final float LAST_Y = 328;
    static final float START_L = 100, START_T = 344, START_R = 380, START_B = 427;
    static final float MIN_TOUCH = 64;

    static float[] box(int target) {
        if (target <= LAP) { float l = COL_L[target % 2], t = ROW_T[target / 2]; return new float[] { l, t, l + TILE_W, t + TILE_H }; }
        if (target == BACK) return new float[] { 170, 30, 310, 66 };
        return new float[] { START_L, START_T, START_R, START_B };
    }

    static float[] touch(int target) {
        float[] b = box(target);
        float cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
        float hw = Math.max(b[2] - b[0], MIN_TOUCH) / 2, hh = Math.max(b[3] - b[1], MIN_TOUCH) / 2;
        // The back control's box stops at the tiles below it.
        if (target == BACK) return new float[] { cx - hw, ROW_T[0] - 1 - MIN_TOUCH, cx + hw, ROW_T[0] - 1 };
        return new float[] { cx - hw, cy - hh, cx + hw, cy + hh };
    }

    @Override public int hit(float x, float y) {
        for (int t : new int[] { ROUND, TIMER, STOPWATCH, LAP, BACK, START }) {
            float[] b = touch(t);
            if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) return t;
        }
        return -1;
    }

    @Override public void tap(int target) {
        if (actions == null || target < 0) return;
        if (target <= LAP) { selected = target; actions.open(target); }
        else if (target == BACK) actions.back();
        else actions.start();
    }

    /** The bezel: the selection moves one tile a detent, round the four. */
    void turn(int dir) { selected = ((selected + dir) % 4 + 4) % 4; }

    /** The phone's own default get-ready (timer-store DEFAULT_TIMER_PREFS), used until the phone sends his setting. */
    static final int DEFAULT_COUNTDOWN = 10;

    /** His countdown: the phone's setting when sent, else its default. */
    static int countdownOf(int phoneSetting) { return phoneSetting >= 0 ? phoneSetting : DEFAULT_COUNTDOWN; }

    /** START's words: "START (10s)" with a last setup and a known countdown, "START" otherwise. */
    String startWords() { return last != null && countdown > 0 ? "START (" + countdown + "s)" : "START"; }

    /** Whether START repeats the last round (true) or opens the Round setup (false). */
    boolean repeats() { return last != null; }

    // ---------------------------------------------------------------- the drawing

    @Override public void draw(WatchPen pen) {
        pen.circle(CX, CY, 240, c.bg, 0, 0);
        // ‹ TIMERS
        float tw = pen.measure("TIMERS", 2, 20, 0.14f);
        float tx = CX + 10;
        float cx = tx - tw / 2 - 14;
        pen.line(cx + 4, BACK_Y - 15, cx - 3, BACK_Y - 8, 3, c.back);
        pen.line(cx - 3, BACK_Y - 8, cx + 4, BACK_Y - 1, 3, c.back);
        pen.text(new String[] { "TIMERS" }, new int[] { c.back }, new int[] { 2 }, tx, BACK_Y, 20, 0.14f, 0);

        for (int i = ROUND; i <= LAP; i++) {
            float[] b = box(i);
            boolean on = i == selected;
            if (on) pen.glow(b[0], b[1], b[2], b[3], TILE_R, c.mintGlow, 14);
            pen.roundRect(b[0], b[1], b[2], b[3], TILE_R, on ? c.sel : c.tile, on ? c.mint : c.tileBorder, on ? 3 : 2);
            int ink = on ? c.mint : c.tileIcon;
            icon(pen, i, b[0] + 31, b[1] + 28, ink);
            pen.text(new String[] { NAMES[i] }, new int[] { c.fg }, new int[] { 2 }, b[0] + 18, b[1] + 72, nameSize(pen, NAMES[i]), -0.01f, -1);
            pen.text(new String[] { LINES[i] }, new int[] { on ? c.mint : c.tileLine }, new int[] { 0 }, b[0] + 18, b[1] + 94, 17, 0f, -1);
        }

        if (last != null) pen.text(new String[] { "Last: ", last }, new int[] { c.label, c.lastText }, new int[] { 0, 1 }, CX, LAST_Y, 16, 0f, 0);

        pen.glow(START_L + 8, START_T + 10, START_R - 8, START_B + 4, (START_B - START_T) / 2, c.mintGlow, 18);
        pen.roundRect(START_L, START_T, START_R, START_B, (START_B - START_T) / 2, c.mint, 0, 0);
        String w = startWords();
        float ww = pen.measure(w, 2, 30, 0.02f);
        float left = CX - (ww + 26) / 2;
        float my = (START_T + START_B) / 2;
        pen.shape(new float[] { left, my - 10, left + 16, my, left, my + 10 }, 2, c.onMint, 0, 0);
        pen.text(new String[] { w }, new int[] { c.onMint }, new int[] { 2 }, left + 26, my + 11, 30, 0.02f, -1);
    }

    /** The name's size: 26, smaller only if it would not fit the tile (Stopwatch on a narrow screen). */
    static float nameSize(WatchPen pen, String name) {
        float size = 26;
        while (size > 20 && pen.measure(name, 2, size, -0.01f) > TILE_W - 30) size -= 0.5f;
        return size;
    }

    /** The tile icons, 26 units across, centred on (x, y): a circling arrow, an hourglass, a stopwatch, a flag. */
    private void icon(WatchPen pen, int which, float x, float y, int ink) {
        float s = 2.6f;
        switch (which) {
            case ROUND: {
                // A clock face with a counter-clockwise arrow round it (the design's "history" icon).
                pen.arc(x, y, 11, 250, 290, s, ink);
                double a = Math.toRadians(180);
                float ex = (float) (x + 11 * Math.cos(a)), ey = (float) (y + 11 * Math.sin(a));
                pen.line(ex, ey, ex - 4, ey - 5, s, ink);
                pen.line(ex, ey, ex + 4, ey - 5, s, ink);
                pen.line(x, y - 6, x, y + 1, s, ink);
                pen.line(x, y + 1, x + 5, y + 4, s, ink);
                break;
            }
            case TIMER:
                pen.line(x - 9, y - 13, x + 9, y - 13, s, ink);
                pen.line(x - 9, y + 13, x + 9, y + 13, s, ink);
                pen.line(x - 7, y - 13, x + 7, y + 13, s, ink);
                pen.line(x + 7, y - 13, x - 7, y + 13, s, ink);
                break;
            case STOPWATCH:
                pen.circle(x, y + 3, 10, 0, ink, s);
                pen.line(x - 4, y - 12, x + 4, y - 12, s, ink);
                pen.line(x, y - 12, x, y - 7, s, ink);
                pen.line(x, y + 3, x + 4, y - 2, s, ink);
                break;
            default:
                pen.line(x - 8, y - 12, x - 8, y + 13, s, ink);
                pen.shape(new float[] { x - 8, y - 12, x + 9, y - 12, x + 4, y - 5, x + 9, y + 2, x - 8, y + 2 }, 2, 0, ink, s);
        }
    }

    /**
     * The last round in the design's words: "Custom · 1:10 · 4 × 10s / 10s" (a preset's own name when the numbers are
     * one of the phone's, ROUND_PRESETS; an EMOM "Custom · 10:00 · 10 × 60s EMOM"). The time is the rounds' own, no
     * rest after the last, as RoundSetup.totalSeconds counts it. Null with no round.
     */
    static String lastLine(int rounds, int work, int rest) {
        if (rounds <= 0 || work <= 0) return null;
        RoundSetup s = RoundSetup.of(rounds, work, rest);
        String numbers = s.rest > 0 ? s.rounds + " \u00d7 " + secs(s.work) + " / " + secs(s.rest) : s.rounds + " \u00d7 " + secs(s.work) + " EMOM";
        return presetName(s.rounds, s.work, s.rest) + " \u00b7 " + RoundSetup.clock(s.totalSeconds()) + " \u00b7 " + numbers;
    }

    static String secs(int s) { return s >= 60 && s % 60 == 0 ? (s / 60) + " min" : s + "s"; }

    /** The phone's preset names (timer-engine ROUND_PRESETS, numbers held equal by test:watch-screens). */
    static final Object[][] PRESETS = {
        { "Tabata", 8, 20, 10 }, { "40/20", 8, 40, 20 }, { "30/30", 10, 30, 30 }, { "Boxing", 3, 180, 60 },
        { "EMOM", 10, 60, 0 }, { "E2MOM", 10, 120, 0 },
    };

    static String presetName(int rounds, int work, int rest) {
        for (Object[] p : PRESETS) if ((int) p[1] == rounds && (int) p[2] == work && (int) p[3] == rest) return (String) p[0];
        return "Custom";
    }
}
