package uk.co.personaltrainerapp.wear;

/**
 * THE ROUND TIMER'S SETUP ON THE WATCH (his chosen design, 4 Dec 2026, "this is better":
 * docs/design/watch/round-timer-setup-2026-12-04.png). One screen: ROUND TIMER, three pills (rounds, work, rest), the
 * selected value large between − and +, "WORK · TURN BEZEL", the bezel arc, the round preview bar, one summary line and
 * a curved START.
 *
 * PLAIN JAVA, NO ANDROID: the rules (steps, limits, total, the bezel's position) and the drawing itself, issued to a
 * Pen, live here. The watch's view hands it a Canvas pen; test:watch-flow runs the rules with the JDK and draws the
 * same calls into an SVG preview, so the preview is the screen's own geometry, not a copy of it. Colours come in from
 * WatchStyle (the app's tokens); there is no colour literal in this file.
 *
 * ONE SET OF LIMITS, THE PHONE SHEET'S (round-setup.ts, held equal by test:watch-app): rounds 1-50 in ones; work and
 * rest through the sheet's own step lists (work 10 s to 5:00, rest 0 to 2:00). A value off a list (a phone custom 25 s)
 * is kept as it is and steps to the nearest listed value in the direction tapped, as the sheet does. NO REST IS AN EMOM
 * (the sheet's withRest): rest 0 makes the round an EMOM, and its pill reads MINUTES (one-minute work) or INTERVALS.
 * The bezel moves one step a detent, through step().
 */
final class RoundSetup {
    static final int ROUNDS = 0, WORK = 1, REST = 2;
    static final String[] WORDS = { "ROUNDS", "WORK", "REST" };
    /** The phone sheet's own (round-setup.ts WORK_STEPS, REST_STEPS, ROUNDS_MIN, ROUNDS_MAX). */
    static final int[] WORK_STEPS = { 10, 15, 20, 30, 40, 45, 60, 90, 120, 180, 240, 300 };
    static final int[] REST_STEPS = { 0, 5, 10, 15, 20, 30, 45, 60, 90, 120 };
    static final int ROUNDS_MIN = 1, ROUNDS_MAX = 50;

    int rounds = 3, work = 180, rest = 60, selected = WORK;

    /** From the phone's last round, kept as it is inside the sheet's ranges; the Boxing round when there is none. */
    static RoundSetup of(int rounds, int work, int rest) {
        RoundSetup s = new RoundSetup();
        if (rounds > 0 && work > 0) {
            s.rounds = clamp(rounds, ROUNDS_MIN, ROUNDS_MAX);
            s.work = clamp(work, min(WORK), max(WORK));
            s.rest = clamp(rest, min(REST), max(REST));
        }
        return s;
    }

    static int clamp(int v, int lo, int hi) { return Math.max(lo, Math.min(hi, v)); }

    /** The sheet's stepThrough: the next listed value from `current` in `dir`, held at the ends. */
    static int stepThrough(int[] list, int current, int dir) {
        if (dir > 0) { for (int v : list) if (v > current) return v; return list[list.length - 1]; }
        for (int i = list.length - 1; i >= 0; i--) if (list[i] < current) return list[i];
        return list[0];
    }

    static int[] steps(int which) { return which == WORK ? WORK_STEPS : REST_STEPS; }
    static int min(int which) { return which == ROUNDS ? ROUNDS_MIN : steps(which)[0]; }
    static int max(int which) { return which == ROUNDS ? ROUNDS_MAX : steps(which)[steps(which).length - 1]; }

    /** No rest makes it an EMOM (the sheet's withRest). */
    boolean emom() { return rest == 0; }

    /** The first pill's word, as the sheet names its stepper: ROUNDS, or for an EMOM MINUTES (one-minute work) or INTERVALS. */
    String word(int which) {
        if (which == ROUNDS && emom()) return work == 60 ? "MINUTES" : "INTERVALS";
        return WORDS[which];
    }

    int value(int which) { return which == ROUNDS ? rounds : which == WORK ? work : rest; }

    void set(int which, int v) {
        v = clamp(v, min(which), max(which));
        if (which == ROUNDS) rounds = v; else if (which == WORK) work = v; else rest = v;
    }

    void select(int which) { if (which >= ROUNDS && which <= REST) selected = which; }

    /** − or + on the selected value; false when it was already at its limit (nothing changed). */
    boolean step(int dir) {
        int v = value(selected);
        int next = selected == ROUNDS ? v + Integer.signum(dir) : stepThrough(steps(selected), v, dir);
        set(selected, next);
        return value(selected) != v;
    }

    /** How far through its range the selected value is, 0 to 1, by value: the mint arc's length. */
    float arc() {
        int lo = min(selected), hi = max(selected);
        return (value(selected) - lo) / (float) (hi - lo);
    }

    /** The rounds' own time, as the phone counts it with no countdown: no rest after the last round. */
    int totalSeconds() { return rounds * work + Math.max(0, rounds - 1) * rest; }

    static String clock(int s) { return (s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60); }

    String pillValue(int which) { return which == ROUNDS ? String.valueOf(rounds) : clock(value(which)); }
    String big() { return pillValue(selected); }
    String hint() { return word(selected) + " · TURN BEZEL"; }

    /**
     * "Total 11:00", then "10s countdown · Sound on": the countdown and the sound are the phone's own timer settings,
     * said only when the phone sent them (leadIn or sound below 0: not sent, not said).
     */
    String[] summary(int leadIn, int sound) {
        String more = (leadIn < 0 ? "" : " · " + (leadIn > 0 ? leadIn + "s countdown" : "No countdown"))
                + (sound < 0 ? "" : " · " + (sound == 1 ? "Sound on" : "Sound off"));
        return new String[] { "Total ", clock(totalSeconds()), more };
    }

    // ---------------------------------------------------------------- the layout, in the face's 480 units

    static final float CX = 240, CY = 240;
    static final float TITLE_Y = 82;
    static final float PILL_T = 99, PILL_B = 154, PILL_W = 98, PILL_R = 20;
    static final float[] PILL_X = { 131, 240, 349 };
    static final float BIG_Y = 240, BIG_SIZE = 92;
    static final float BTN_Y = 210, BTN_R = 34;
    static final float[] BTN_X = { 103, 377 };
    static final float HINT_Y = 278;
    static final float BAR_L = 102, BAR_R = 378, BAR_Y = 300, BAR_H = 10, READY_W = 12;
    static final float SUMMARY_Y = 332;
    /** The ticks: from lower left round the top to lower right, leaving the bottom to START. The mint arc's track starts
     *  with them and runs to 3 o'clock, so 3:00 of work ends near 11 o'clock as in his design. */
    static final float ARC_START = 140, ARC_SWEEP = 220, TICK_SWEEP = 260, ARC_R = 211, TICK_OUT = 229;
    static final float START_TOP = 372, START_BOW = 650, START_HALF = 122, START_FOOT = 100, START_BOTTOM_R = 213, START_CORNER = 16;

    /** Tap targets: the pills, −, + and START. */
    static final int PILL_0 = 0, MINUS = 3, PLUS = 4, START = 5, NONE = -1;

    /** A target's visible box {left, top, right, bottom}. */
    static float[] box(int target) {
        if (target <= PILL_0 + 2) { float x = PILL_X[target]; return new float[] { x - PILL_W / 2, PILL_T, x + PILL_W / 2, PILL_B }; }
        if (target == MINUS || target == PLUS) { float x = BTN_X[target - MINUS]; return new float[] { x - BTN_R, BTN_Y - BTN_R, x + BTN_R, BTN_Y + BTN_R }; }
        return new float[] { CX - START_HALF, START_TOP, CX + START_HALF, CY + START_BOTTOM_R };
    }

    /** Its touch box: the visible box grown about its centre to at least `minUnits` each way (48 dp, in face units). */
    static float[] touch(int target, float minUnits) {
        float[] b = box(target);
        float cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
        float hw = Math.max(b[2] - b[0], minUnits) / 2, hh = Math.max(b[3] - b[1], minUnits) / 2;
        return new float[] { cx - hw, cy - hh, cx + hw, cy + hh };
    }

    static final int[] TARGETS = { PILL_0, PILL_0 + 1, PILL_0 + 2, MINUS, PLUS, START };

    /** What a tap at (x, y) in face units hits: of the touch boxes holding it, the one whose centre is nearest. */
    static int hit(float x, float y, float minUnits) {
        int best = NONE;
        float bestD = Float.MAX_VALUE;
        for (int t : TARGETS) {
            float[] b = touch(t, minUnits);
            if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
            float dx = x - (b[0] + b[2]) / 2, dy = y - (b[1] + b[3]) / 2, d = dx * dx + dy * dy;
            if (d < bestD) { bestD = d; best = t; }
        }
        return best;
    }

    /** A tap acts only when it went down and came up on the same control without travelling past the slop. */
    static boolean isTap(int down, int up, double travelled, float slop) {
        return down != NONE && down == up && travelled <= slop;
    }

    /**
     * The preview bar: {kind, left, right} per segment, kind 0 get ready, 1 work, 2 rest. Work and rest in proportion
     * to their seconds; the get ready a short fixed dot; the gaps narrow when there are many rounds.
     */
    float[][] bar(int leadIn) {
        int rests = rest > 0 ? rounds - 1 : 0;
        int n = rounds + rests + (leadIn > 0 ? 1 : 0);
        float width = BAR_R - BAR_L;
        float gap = n > 1 ? Math.min(6f, width * 0.3f / (n - 1)) : 0;
        float ready = leadIn > 0 ? READY_W : 0;
        float perSec = (width - gap * (n - 1) - ready) / Math.max(1, rounds * work + rests * rest);
        float[][] out = new float[n][];
        float x = BAR_L;
        int i = 0;
        if (ready > 0) { out[i++] = new float[] { 0, x, x + ready }; x += ready + gap; }
        for (int r = 0; r < rounds; r++) {
            out[i++] = new float[] { 1, x, x + work * perSec }; x += work * perSec + gap;
            if (rest > 0 && r < rounds - 1) { out[i++] = new float[] { 2, x, x + rest * perSec }; x += rest * perSec + gap; }
        }
        return out;
    }

    /** The START shape's outline, points {x0, y0, x1, y1, ...}: a bowed top, slanted sides, the face's curve below. */
    static float[] startOutline() {
        java.util.List<Float> p = new java.util.ArrayList<>();
        for (int i = 0; i <= 12; i++) {
            float x = CX - START_HALF + 2 * START_HALF * i / 12f;
            float dx = x - CX;
            p.add(x); p.add(START_TOP + (START_BOW - (float) Math.sqrt(START_BOW * START_BOW - dx * dx)));
        }
        double a0 = Math.toDegrees(Math.acos(START_FOOT / START_BOTTOM_R));
        for (int i = 0; i <= 12; i++) {
            double a = Math.toRadians(a0 + (180 - 2 * a0) * i / 12.0);
            p.add((float) (CX + START_BOTTOM_R * Math.cos(a))); p.add((float) (CY + START_BOTTOM_R * Math.sin(a)));
        }
        float[] out = new float[p.size()];
        for (int i = 0; i < out.length; i++) out[i] = p.get(i);
        return out;
    }

    // ---------------------------------------------------------------- the drawing

    /** What the screen is drawn with: a Canvas on the watch, SVG in the preview. Weights: 0 medium, 1 semibold, 2 bold. */
    interface Pen {
        void circle(float cx, float cy, float r, int fill, int stroke, float strokeW);
        void roundRect(float l, float t, float r, float b, float radius, int fill, int stroke, float strokeW);
        void line(float x1, float y1, float x2, float y2, float w, int color);
        void arc(float cx, float cy, float r, float startDeg, float sweepDeg, float w, int color);
        void shape(float[] xy, float corner, int fill);
        /** Runs of text side by side, the whole centred on cx; letter spacing in ems. */
        void text(String[] runs, int[] colors, int[] weights, float cx, float baseline, float size, float spacing);
    }

    /** The app's colours, from WatchStyle (held equal to its tokens by test:watch-app). */
    static final class Palette {
        int bg, card, border, fg, label, num, mint, mintDim, onMint, violet, warn, glow;
    }

    void draw(Pen pen, Palette c, int leadIn, int sound) {
        pen.circle(CX, CY, 240, c.bg, 0, 0);
        // The bezel: ticks round the track, the mint arc to the selected value's place, a bar across its end.
        for (int i = 0; i <= 52; i++) {
            double a = Math.toRadians(ARC_START + TICK_SWEEP * i / 52f);
            float len = i % 4 == 0 ? 15 : 9;
            pen.line((float) (CX + (TICK_OUT - len) * Math.cos(a)), (float) (CY + (TICK_OUT - len) * Math.sin(a)),
                    (float) (CX + TICK_OUT * Math.cos(a)), (float) (CY + TICK_OUT * Math.sin(a)), 3, c.border);
        }
        float sweep = Math.max(1.5f, ARC_SWEEP * arc());
        pen.arc(CX, CY, ARC_R, ARC_START, sweep, 14, c.glow);
        pen.arc(CX, CY, ARC_R, ARC_START, sweep, 5, c.mint);
        double end = Math.toRadians(ARC_START + sweep);
        pen.line((float) (CX + (ARC_R - 10) * Math.cos(end)), (float) (CY + (ARC_R - 10) * Math.sin(end)),
                (float) (CX + (ARC_R + 13) * Math.cos(end)), (float) (CY + (ARC_R + 13) * Math.sin(end)), 5, c.mint);

        pen.text(new String[] { "ROUND TIMER" }, new int[] { c.label }, new int[] { 1 }, CX, TITLE_Y, 19, 0.16f);
        for (int i = ROUNDS; i <= REST; i++) {
            boolean on = i == selected;
            float[] b = box(PILL_0 + i);
            pen.roundRect(b[0], b[1], b[2], b[3], PILL_R, on ? c.mintDim : c.card, on ? c.mint : c.border, on ? 2.5f : 1.5f);
            pen.text(new String[] { pillValue(i) }, new int[] { on ? c.num : c.fg }, new int[] { 2 }, PILL_X[i], 131, 21, 0f);
            pen.text(new String[] { word(i) }, new int[] { on ? c.mint : c.label }, new int[] { 1 }, PILL_X[i], 147, 11, 0.12f);
        }
        for (int i = 0; i < 2; i++) {
            pen.circle(BTN_X[i], BTN_Y, BTN_R, c.card, c.border, 1.5f);
            pen.line(BTN_X[i] - 11, BTN_Y, BTN_X[i] + 11, BTN_Y, 4, c.fg);
            if (i == 1) pen.line(BTN_X[i], BTN_Y - 11, BTN_X[i], BTN_Y + 11, 4, c.fg);
        }
        pen.text(new String[] { big() }, new int[] { c.num }, new int[] { 2 }, CX, BIG_Y, BIG_SIZE, -0.02f);
        pen.text(new String[] { hint() }, new int[] { c.mint }, new int[] { 1 }, CX, HINT_Y, 17, 0.14f);
        for (float[] s : bar(leadIn)) {
            int col = s[0] == 0 ? c.violet : s[0] == 1 ? c.mint : c.warn;
            pen.roundRect(s[1], BAR_Y - BAR_H / 2, s[2], BAR_Y + BAR_H / 2, Math.min(BAR_H / 2, (s[2] - s[1]) / 2), col, 0, 0);
        }
        pen.text(summary(leadIn, sound), new int[] { c.label, c.fg, c.label }, new int[] { 0, 2, 0 }, CX, SUMMARY_Y, 17, 0f);
        pen.shape(startOutline(), START_CORNER, c.mint);
        pen.text(new String[] { "START" }, new int[] { c.onMint }, new int[] { 2 }, CX, 432, 38, 0.08f);
    }
}
