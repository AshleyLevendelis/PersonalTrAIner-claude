package uk.co.personaltrainerapp.wear;

/**
 * C1b · CARDIO START, NO GOAL (his approved design, 6 Dec 2026: claude.ai/artifact/QTRjZjnFMnMDmdvgwmykPb, the board
 * "C1b · Cardio start, no goal"). The violet edge ring with a mint dot at the top, CARDIO, the activity on two lines
 * (white over mint), the goal pill (road icon, the target, the GPS state, "Turn bezel for a target"), a Timers chip
 * and the mint Start button following the bottom of the circle.
 *
 * The bezel or a tap on the pill walks the targets (CardioGoal); the ‹ › arrows beside the title (or a tap on the
 * title) switch the activity (his "B, your recommendation", and his report the same day that nothing showed how to leave
 * Outdoor Run: the arrows say it); Timers opens T1. Every control's touch box is at least 64 face units each way.
 *
 * PLAIN JAVA, NO ANDROID: the layout and its drawing, issued to a WatchPen. test:watch-screens runs it with the JDK and
 * draws the same calls into SVG.
 */
final class CardioStart implements DrawnScreen {
    static final int TITLE = 0, PILL = 1, TIMERS = 2, START = 3, PREV = 4, NEXT = 5;
    /** GPS on the pill: none shown (a bike, a rower), looking, locked, or not allowed / switched off. */
    static final int GPS_NONE = 0, GPS_FINDING = 1, GPS_READY = 2, GPS_OFF = 3;

    interface Actions { void title(); void pill(); void timers(); void start(); void prev(); }

    String kicker = "CARDIO";
    String top = "Outdoor", bottom = "Run";
    /** The pill's two lines, and the button's verb. */
    String line1 = "Open run", line2 = "Turn bezel for a target", button = "Start run";
    int gps = GPS_FINDING;
    /** Whether there is another activity to switch to (the arrows show it). */
    boolean arrows = true;
    final Colors c;
    Actions actions;

    CardioStart(Colors c) { this.c = c; }

    /** The app's colours (WatchStyle on the watch, the same values in the checks). */
    static final class Colors {
        int bg, ring, mint, mintGlow, label, fg, pill, pillBorder, violet, chip, onChip, onMint, grey, ringDot;
    }

    // ---------------------------------------------------------------- the layout, in the face's 480 units

    static final float CX = 240, CY = 240;
    static final float RING_R = 231, RING_W = 9;
    static final float KICKER_Y = 42, TOP_Y = 103, BOTTOM_Y = 161, ONE_LINE_Y = 140, TITLE_SIZE = 54;
    static final float PILL_L = 35, PILL_T = 179, PILL_R = 445, PILL_B = 277;
    static final float TEXT_X = 118, LINE1_Y = 218, LINE2_Y = 251;
    static final float CHIP_L = 168, CHIP_T = 289, CHIP_R = 312, CHIP_B = 329;
    static final float START_T = 344, START_L = 85, START_R = 395, START_CORNER = 46, START_EDGE_R = 236;
    static final float MIN_TOUCH = 64;

    /** A control's visible box {l, t, r, b}. */
    /** The ‹ › arrows' centres, beside the title. */
    static final float ARROW_Y = 132, ARROW_L = 62, ARROW_R = 418;

    static float[] box(int target) {
        switch (target) {
            case PREV: return new float[] { ARROW_L - 20, ARROW_Y - 22, ARROW_L + 20, ARROW_Y + 22 };
            case NEXT: return new float[] { ARROW_R - 20, ARROW_Y - 22, ARROW_R + 20, ARROW_Y + 22 };
            case TITLE: return new float[] { 96, 60, 384, 172 };
            case PILL: return new float[] { PILL_L, PILL_T, PILL_R, PILL_B };
            case TIMERS: return new float[] { CHIP_L, CHIP_T, CHIP_R, CHIP_B };
            default: return new float[] { START_L, START_T, START_R, CY + START_EDGE_R };
        }
    }

    /** Its touch box: grown about its centre to at least MIN_TOUCH each way; the chip's held between pill and Start. */
    static float[] touch(int target) {
        float[] b = box(target);
        float cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
        float hw = Math.max(b[2] - b[0], MIN_TOUCH) / 2, hh = Math.max(b[3] - b[1], MIN_TOUCH) / 2;
        return new float[] { cx - hw, cy - hh, cx + hw, cy + hh };
    }

    static final int[] TARGETS = { TITLE, PILL, TIMERS, START, PREV, NEXT };

    @Override public int hit(float x, float y) {
        // The chip sits between the pill and Start: its grown box wins there (it is checked first), the rest by box.
        for (int t : new int[] { TIMERS, PILL, START, PREV, NEXT, TITLE }) {
            float[] b = touch(t);
            if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) return t;
        }
        return -1;
    }

    @Override public void tap(int target) {
        if (actions == null) return;
        if (target == TITLE) actions.title();
        else if (target == PILL) actions.pill();
        else if (target == TIMERS) actions.timers();
        else if (target == START) actions.start();
        else if (target == NEXT) actions.title();
        else if (target == PREV) actions.prev();
    }

    /** The Start button's outline: rounded top corners, straight sides, then the face's own curve below. */
    static float[] startOutline() {
        java.util.List<Float> p = new java.util.ArrayList<>();
        float r = START_CORNER;
        for (int i = 0; i <= 8; i++) { double a = Math.toRadians(180 + 90 * i / 8.0); p.add((float) (START_L + r + r * Math.cos(a))); p.add((float) (START_T + r + r * Math.sin(a))); }
        for (int i = 0; i <= 8; i++) { double a = Math.toRadians(270 + 90 * i / 8.0); p.add((float) (START_R - r + r * Math.cos(a))); p.add((float) (START_T + r + r * Math.sin(a))); }
        // Down the right side to the circle, round the bottom of the face, up the left side.
        double right = Math.toDegrees(Math.acos((START_R - CX) / START_EDGE_R)), left = Math.toDegrees(Math.acos((START_L - CX) / START_EDGE_R));
        for (int i = 0; i <= 24; i++) { double a = Math.toRadians(right + (left - right) * i / 24.0); p.add((float) (CX + START_EDGE_R * Math.cos(a))); p.add((float) (CY + START_EDGE_R * Math.sin(a))); }
        float[] out = new float[p.size()];
        for (int i = 0; i < out.length; i++) out[i] = p.get(i);
        return out;
    }

    // ---------------------------------------------------------------- the drawing

    @Override public void draw(WatchPen pen) {
        pen.circle(CX, CY, 240, c.bg, 0, 0);
        pen.circle(CX, CY, RING_R, 0, c.ring, RING_W);
        // The mint dot at the top of the ring, with its glow.
        pen.circle(CX, CY - RING_R, 12, c.mintGlow, 0, 0);
        pen.circle(CX, CY - RING_R, 7, c.ringDot, 0, 0);

        pen.text(new String[] { kicker }, new int[] { c.label }, new int[] { 1 }, CX, KICKER_Y, 22, 0.18f, 0);
        if (top.isEmpty()) {
            pen.text(new String[] { bottom }, new int[] { c.mint }, new int[] { 2 }, CX, ONE_LINE_Y, TITLE_SIZE, -0.01f, 0);
        } else {
            pen.text(new String[] { top }, new int[] { c.fg }, new int[] { 2 }, CX, TOP_Y, TITLE_SIZE, -0.01f, 0);
            pen.text(new String[] { bottom }, new int[] { c.mint }, new int[] { 2 }, CX, BOTTOM_Y, TITLE_SIZE, -0.01f, 0);
        }

        // ‹ › beside the title: the activity can be changed.
        if (arrows) {
            pen.line(ARROW_L + 6, ARROW_Y - 13, ARROW_L - 6, ARROW_Y, 4, c.label);
            pen.line(ARROW_L - 6, ARROW_Y, ARROW_L + 6, ARROW_Y + 13, 4, c.label);
            pen.line(ARROW_R - 6, ARROW_Y - 13, ARROW_R + 6, ARROW_Y, 4, c.label);
            pen.line(ARROW_R + 6, ARROW_Y, ARROW_R - 6, ARROW_Y + 13, 4, c.label);
        }

        // The goal pill: road icon, the target and the GPS state, then what the bezel does.
        pen.roundRect(PILL_L, PILL_T, PILL_R, PILL_B, (PILL_B - PILL_T) / 2, c.pill, c.pillBorder, 2);
        road(pen, 78, 228);
        // NEVER CUT (his watch, 6 Dec 2026: "Open w…" beside "Finding GPS…"): the target's line shrinks a little first,
        // then the GPS words take their short form, and only then is anything cut.
        float room = PILL_R - 30 - TEXT_X;
        float size = 30;
        shortGps = false;
        while (size > 25 && pen.measure(line1, 2, size, 0f) + (gps == GPS_NONE ? 0 : gpsWidth(pen) + 14) > room) size -= 1;
        if (gps != GPS_NONE && pen.measure(line1, 2, size, 0f) + gpsWidth(pen) + 14 > room) shortGps = true;
        String l1 = fit(pen, line1, 2, size, room - (gps == GPS_NONE ? 0 : gpsWidth(pen) + 14));
        pen.text(new String[] { l1 }, new int[] { c.fg }, new int[] { 2 }, TEXT_X, LINE1_Y, size, 0f, -1);
        if (gps != GPS_NONE) {
            float x = TEXT_X + pen.measure(l1, 2, size, 0f) + 14;
            boolean ready = gps == GPS_READY;
            int dot = ready ? c.mint : c.grey;
            if (ready) pen.circle(x + 5, LINE1_Y - 7, 10, c.mintGlow, 0, 0);
            pen.circle(x + 5, LINE1_Y - 7, 5, dot, 0, 0);
            pen.text(new String[] { gpsWords() }, new int[] { ready ? c.mint : c.grey }, new int[] { 1 }, x + 17, LINE1_Y - 1, 19, 0f, -1);
        }
        pen.text(new String[] { fit(pen, line2, 0, 21, PILL_R - 34 - TEXT_X) }, new int[] { c.label }, new int[] { 0 }, TEXT_X, LINE2_Y, 21, 0f, -1);

        // Timers ›
        pen.roundRect(CHIP_L, CHIP_T, CHIP_R, CHIP_B, (CHIP_B - CHIP_T) / 2, c.chip, 0, 0);
        pen.text(new String[] { "Timers" }, new int[] { c.onChip }, new int[] { 1 }, CX - 9, 316, 20, 0f, 0);
        float tw = pen.measure("Timers", 1, 20, 0f);
        float ax = CX - 9 + tw / 2 + 12;
        pen.line(ax, 302, ax + 5, 309, 2.5f, c.onChip);
        pen.line(ax + 5, 309, ax, 316, 2.5f, c.onChip);

        // Start: the mint button, following the circle below.
        pen.shape(startOutline(), 0, c.mint, 0, 0);
        pen.text(new String[] { button }, new int[] { c.onMint }, new int[] { 2 }, CX, 410, 40, 0f, 0);
    }

    /** Set while drawing when the line is tight: the GPS words' short form ("GPS\u2026" while finding). */
    private boolean shortGps;

    String gpsWords() { return gps == GPS_READY ? "GPS ready" : gps == GPS_OFF ? "GPS off" : shortGps ? "GPS\u2026" : "Finding GPS\u2026"; }

    private float gpsWidth(WatchPen pen) { return 17 + pen.measure(gpsWords(), 1, 19, 0f); }

    /** The road icon: a violet road narrowing to the horizon, its centre line dashed in the pill's colour. */
    private void road(WatchPen pen, float cx, float cy) {
        pen.shape(new float[] { cx - 6, cy - 18, cx + 6, cy - 18, cx + 15, cy + 18, cx - 15, cy + 18 }, 3, c.violet, 0, 0);
        pen.line(cx, cy - 12, cx, cy - 6, 2.5f, c.pill);
        pen.line(cx, cy - 1, cx, cy + 5, 2.5f, c.pill);
        pen.line(cx, cy + 10, cx, cy + 16, 2.5f, c.pill);
    }

    /** Text cut with an ellipsis to fit `width` (a long planned session's line). */
    static String fit(WatchPen pen, String s, int weight, float size, float width) {
        if (pen.measure(s, weight, size, 0f) <= width) return s;
        String t = s;
        while (t.length() > 1 && pen.measure(t + "\u2026", weight, size, 0f) > width) t = t.substring(0, t.length() - 1);
        return t.trim() + "\u2026";
    }
}
