/**
 * THE WATCH'S C1b AND T1 SCREENS, AND A TIMER STARTED ON THE WATCH, RUN (6 Dec 2026).
 *
 * His approved design (claude.ai/artifact/QTRjZjnFMnMDmdvgwmykPb): C1b "Cardio start, no goal" and T1 "Timers"; his
 * picks "A and B your recommendations" (one bezel list of targets; tap the title to switch the activity); and his
 * report "when i start a timer on the watch it says sending to phone and i have to open the phone app for the watch
 * timer to start. Fix that".
 *
 * The screens' layout and drawing (CardioStart, TimersMenu), the targets (CardioGoal) and the watch's own timer
 * (WatchClock) are plain Java with no Android in them. This compiles THOSE FILES as they are and runs them with the
 * JDK: every control's touch box, every tile inside the round screen, every target's words and buzz rule, the timer's
 * pause, resume and reset, and when the phone's note takes over. It draws each state to SVG (the screen's own drawing
 * calls) and says where. It needs `javac` and `java`; without them it fails, never skips.
 */
import { execFileSync } from 'child_process'
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { ROUND_PRESETS } from '../src/lib/timer-engine'
import { DEFAULT_TIMER_PREFS } from '../src/lib/timer-store'

let ran = 0
let failures = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== '' ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) }
}
const bodyOf = (src: string, sig: string) => { const i = src.indexOf(sig); if (i < 0) return ''; let d = 0; for (let j = src.indexOf('{', i); j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) return src.slice(i, j + 1) } return '' }
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')

const PKG = 'uk/co/personaltrainerapp/wear'
const W = `android/wear/src/main/java/${PKG}/`
const dir = mkdtempSync(join(tmpdir(), 'watch-screens-'))
const src = join(dir, 'src', PKG)
const svgDir = join(dir, 'svg')
mkdirSync(src, { recursive: true })
mkdirSync(svgDir, { recursive: true })
for (const f of ['WatchPen', 'DrawnScreen', 'CardioGoal', 'CardioStart', 'TimersMenu', 'RoundSetup', 'PhoneTimer', 'IntervalFlow', 'WatchClock']) copyFileSync(`${W}${f}.java`, join(src, `${f}.java`))

// An SVG pen that also measures text, a little WIDER than Space Grotesk measured on his watch (6 Dec 2026: "Open run" at
// 30 bold ~0.54 em, "Finding GPS…" at 19 semibold ~0.51), so a line whole here is whole on the watch
// and records every run of text with its colour, so the checks read what was drawn.
writeFileSync(join(src, 'ScreensCheck.java'), `package uk.co.personaltrainerapp.wear;
import java.util.*;
public final class ScreensCheck {
    static final class Svg implements WatchPen {
        final StringBuilder b = new StringBuilder("<svg xmlns='http://www.w3.org/2000/svg' width='480' height='480' viewBox='0 0 480 480'>");
        final List<String> texts = new ArrayList<>();
        static String c(int v) { return v == 0 ? "none" : String.format("#%06X", v & 0xFFFFFF); }
        public void circle(float cx, float cy, float r, int f, int s, float sw) { b.append(String.format(Locale.UK, "<circle cx='%.1f' cy='%.1f' r='%.1f' fill='%s' stroke='%s' stroke-width='%.1f'/>", cx, cy, r, c(f), c(s), sw)); }
        public void roundRect(float l, float t, float r, float bt, float rad, int f, int s, float sw) { b.append(String.format(Locale.UK, "<rect x='%.1f' y='%.1f' width='%.1f' height='%.1f' rx='%.1f' fill='%s' stroke='%s' stroke-width='%.1f'/>", l, t, r - l, bt - t, rad, c(f), c(s), sw)); }
        public void glow(float l, float t, float r, float bt, float rad, int col, float blur) { b.append(String.format(Locale.UK, "<rect x='%.1f' y='%.1f' width='%.1f' height='%.1f' rx='%.1f' fill='%s' opacity='0.35'/>", l - blur / 2, t - blur / 2, r - l + blur, bt - t + blur, rad, c(col))); }
        public void line(float x1, float y1, float x2, float y2, float w, int col) { b.append(String.format(Locale.UK, "<line x1='%.1f' y1='%.1f' x2='%.1f' y2='%.1f' stroke='%s' stroke-width='%.1f' stroke-linecap='round'/>", x1, y1, x2, y2, c(col), w)); }
        public void arc(float cx, float cy, float r, float st, float sw, float w, int col) {
            double a0 = Math.toRadians(st), a1 = Math.toRadians(st + sw);
            b.append(String.format(Locale.UK, "<path d='M%.1f %.1f A%.1f %.1f 0 %d 1 %.1f %.1f' fill='none' stroke='%s' stroke-width='%.1f' stroke-linecap='round'/>",
                cx + r * Math.cos(a0), cy + r * Math.sin(a0), r, r, Math.abs(sw) > 180 ? 1 : 0, cx + r * Math.cos(a1), cy + r * Math.sin(a1), c(col), w));
        }
        public void shape(float[] xy, float corner, int f, int s, float sw) {
            StringBuilder p = new StringBuilder();
            for (int i = 0; i < xy.length; i += 2) p.append(i == 0 ? "M" : "L").append(String.format(Locale.UK, "%.1f %.1f ", xy[i], xy[i + 1]));
            b.append(String.format(Locale.UK, "<path d='%sZ' fill='%s' stroke='%s' stroke-width='%.1f'/>", p, c(f), c(s), sw));
        }
        public void text(String[] runs, int[] colors, int[] weights, float x, float base, float size, float sp, int align) {
            float total = 0; for (int i = 0; i < runs.length; i++) total += measure(runs[i], weights[i], size, sp);
            float at = align < 0 ? x : align == 0 ? x - total / 2 : x - total;
            for (int i = 0; i < runs.length; i++) {
                b.append(String.format(Locale.UK, "<text x='%.1f' y='%.1f' font-family='Space Grotesk' font-weight='%d' font-size='%.1f' fill='%s'>%s</text>", at, base, weights[i] == 2 ? 700 : weights[i] == 1 ? 600 : 500, size, c(colors[i]), runs[i].replace("&", "&amp;").replace("<", "&lt;")));
                texts.add(runs[i] + "@" + c(colors[i]) + "@" + Math.round(at) + "-" + Math.round(at + measure(runs[i], weights[i], size, sp)));
                at += measure(runs[i], weights[i], size, sp);
            }
        }
        public float measure(String t, int w, float size, float sp) { return t.length() * size * ((w == 2 ? 0.57f : w == 1 ? 0.54f : 0.50f) + sp); }
        String done() { return b.append("</svg>").toString(); }
    }
    static void out(String k, Object v) { System.out.println(k + "=" + v); }
    static void save(String dir, String name, Svg s) throws Exception { java.nio.file.Files.write(java.nio.file.Paths.get(dir, name + ".svg"), s.done().getBytes("UTF-8")); }
    static String box(float[] b) { return Math.round(b[0]) + "," + Math.round(b[1]) + "," + Math.round(b[2]) + "," + Math.round(b[3]); }

    static CardioStart.Colors cc() {
        CardioStart.Colors c = new CardioStart.Colors();
        c.bg = 0x1A1636; c.ring = 0x453C8E; c.mint = 0x5BE9C2; c.ringDot = 0x5BE9C2; c.mintGlow = 0x2A6F5C; c.label = 0xB3ADDB; c.fg = 0xF5F3FF;
        c.pill = 0x2E2766; c.pillBorder = 0x4A4090; c.violet = 0x9C8DFF; c.chip = 0x3B3387; c.onChip = 0xE7E3FF; c.onMint = 0x08281F; c.grey = 0x9A93C9;
        return c;
    }
    static TimersMenu.Colors tc() {
        TimersMenu.Colors c = new TimersMenu.Colors();
        c.bg = 0x1A1636; c.back = 0xB8AEFF; c.tile = 0x28225A; c.tileBorder = 0x4F44A8; c.tileIcon = 0xC2BCE8; c.tileLine = 0xB3ADDB; c.fg = 0xF5F3FF;
        c.sel = 0x0C4440; c.mint = 0x5BE9C2; c.mintGlow = 0x2A6F5C; c.label = 0xB3ADDB; c.lastText = 0xE7E3FF; c.onMint = 0x08281F;
        return c;
    }

    public static void main(String[] a) throws Exception {
        String svg = a[0];
        // ---- CardioGoal
        StringBuilder l = new StringBuilder();
        for (CardioGoal g : CardioGoal.options(true)) l.append(g.label("run")).append("|");
        out("goal.foot", l);
        l = new StringBuilder();
        for (CardioGoal g : CardioGoal.options(false)) l.append(g.label("ride")).append("|");
        out("goal.bike", l);
        StringBuilder h = new StringBuilder();
        for (CardioGoal g : CardioGoal.options(true)) h.append(g.hint()).append("|");
        out("goal.hints", h);
        out("goal.step", CardioGoal.step(9, 1, 10) + "," + CardioGoal.step(0, -1, 10) + "," + CardioGoal.step(3, 1, 10));
        CardioGoal t30 = new CardioGoal(CardioGoal.TIME, 1800), d5 = new CardioGoal(CardioGoal.DISTANCE, 5000), z2 = new CardioGoal(CardioGoal.ZONE, 2);
        out("goal.reached", t30.reached(1_799_999, -1) + "," + t30.reached(1_800_000, -1) + "," + d5.reached(0, 4999) + "," + d5.reached(0, 5000) + "," + d5.reached(9_999_999, -1) + "," + z2.reached(9_999_999, 99999) + "," + CardioGoal.NONE.reached(9_999_999, 99999));
        out("goal.progress", t30.progress(1_040_000, -1, 0) + "|" + t30.progress(1_800_000, -1, 0) + "|" + d5.progress(0, 2900, 0) + "|" + d5.progress(0, 5100, 0) + "|" + d5.progress(0, -1, 0)
            + "|" + z2.progress(0, -1, 2) + "|" + z2.progress(0, -1, 4) + "|" + z2.progress(0, -1, 1) + "|" + z2.progress(0, -1, 0));
        long T = 1_000_000;
        out("goal.nudge", z2.zoneNudge(2, 0, 0, T) + "," + z2.zoneNudge(4, T - 14_000, 0, T) + "," + z2.zoneNudge(4, T - 15_000, 0, T) + "," + z2.zoneNudge(1, T - 15_000, 0, T)
            + "," + z2.zoneNudge(4, T - 60_000, T - 20_000, T) + "," + z2.zoneNudge(4, T - 60_000, T - 30_000, T) + "," + z2.zoneNudge(0, T - 60_000, 0, T) + "," + t30.zoneNudge(4, T - 60_000, 0, T));

        // ---- CardioStart: touch boxes, hits, the Start shape, text fit, the drawing
        StringBuilder tb = new StringBuilder();
        boolean allBig = true, allHit = true;
        for (int t : CardioStart.TARGETS) {
            float[] b = CardioStart.touch(t), v = CardioStart.box(t);
            if (b[2] - b[0] < 64 || b[3] - b[1] < 64) allBig = false;
            CardioStart cs = new CardioStart(cc());
            if (cs.hit((v[0] + v[2]) / 2, (v[1] + v[3]) / 2) != t) allHit = false;
            tb.append(t).append(":").append(box(b)).append(" ");
        }
        out("cs.touch64", allBig); out("cs.hits", allHit); out("cs.touch", tb);
        out("cs.chipVsStart", CardioStart.touch(CardioStart.TIMERS)[3] < CardioStart.box(CardioStart.START)[1]);
        float maxR = 0;
        float[] so = CardioStart.startOutline();
        for (int i = 0; i < so.length; i += 2) maxR = Math.max(maxR, (float) Math.hypot(so[i] - 240, so[i + 1] - 240));
        out("cs.startInside", maxR <= 240.5f ? "yes" : "no:" + maxR);
        // The pill's farthest point from the centre: its corner circles' centres plus its radius.
        float pr = (CardioStart.PILL_B - CardioStart.PILL_T) / 2;
        float far = (float) Math.hypot(CardioStart.PILL_L + pr - 240, (CardioStart.PILL_T + CardioStart.PILL_B) / 2 - 240) + pr;
        out("cs.pillInsideRing", far <= CardioStart.RING_R - CardioStart.RING_W / 2 ? "yes" : "no:" + far);
        boolean fits = true;
        String worst = "";
        String[][] acts = { { "run", "true" }, { "walk", "true" }, { "ride", "false" }, { "row", "false" } };
        for (String[] act : acts) for (CardioGoal g : CardioGoal.options(Boolean.parseBoolean(act[1]))) for (int gps : new int[] { 0, 1, 2, 3 }) {
            if (gps != 0 && !Boolean.parseBoolean(act[1])) continue;
            CardioStart cs = new CardioStart(cc());
            cs.line1 = g.label(act[0]); cs.line2 = g.hint(); cs.gps = gps;
            Svg s = new Svg(); cs.draw(s);
            for (String tx : s.texts) { String[] p = tx.split("@"); String[] xs = p[2].split("-");
                if (p[0].equals(cs.line1) || p[0].equals(cs.gpsWords()) || p[0].equals(cs.line2)) if (Integer.parseInt(xs[1]) > CardioStart.PILL_R - 24) { fits = false; worst = tx; } }
            // The target's words drawn WHOLE (his watch cut "Open walk" to "Open w…"), never with an ellipsis.
            boolean whole = false;
            for (String tx : s.texts) if (tx.split("@")[0].equals(cs.line1)) whole = true;
            if (!whole) { fits = false; worst = "cut " + cs.line1 + " gps " + gps; }
        }
        out("cs.fits", fits + " " + worst);
        // The order: shrink first (Open walk keeps the whole "Finding GPS…"), then the short words ("GPS…"), never cut.
        CardioStart wk = new CardioStart(cc()); wk.line1 = "Open walk"; wk.gps = CardioStart.GPS_FINDING;
        Svg wks = new Svg(); wk.draw(wks);
        CardioStart lg = new CardioStart(cc()); lg.line1 = "Open walking"; lg.gps = CardioStart.GPS_FINDING;
        Svg lgs = new Svg(); lg.draw(lgs);
        out("cs.order", String.join("|", wks.texts).replaceAll("@[^|]*", "") + " / " + String.join("|", lgs.texts).replaceAll("@[^|]*", ""));
        // The drawing, in each GPS state and with a target.
        String[] gpsNames = { "none", "finding", "ready", "off" };
        for (int gps = 1; gps <= 3; gps++) {
            CardioStart cs = new CardioStart(cc()); cs.gps = gps;
            Svg s = new Svg(); cs.draw(s); save(svg, "c1b-gps-" + gpsNames[gps], s);
            out("cs.draw." + gpsNames[gps], String.join("|", s.texts));
        }
        { CardioStart cs = new CardioStart(cc()); CardioGoal g = CardioGoal.options(true).get(5); cs.line1 = g.label("run"); cs.line2 = g.hint(); cs.gps = 2;
          Svg s = new Svg(); cs.draw(s); save(svg, "c1b-target-3km", s); }
        { CardioStart cs = new CardioStart(cc()); cs.top = ""; cs.bottom = "Cycle"; cs.line1 = "Open ride"; cs.button = "Start ride"; cs.gps = 0;
          Svg s = new Svg(); cs.draw(s); save(svg, "c1b-cycle", s); out("cs.draw.cycle", String.join("|", s.texts)); }
        final String[] tapped = { "" };
        CardioStart act = new CardioStart(cc());
        act.actions = new CardioStart.Actions() {
            public void title() { tapped[0] += "title,"; } public void pill() { tapped[0] += "pill,"; }
            public void timers() { tapped[0] += "timers,"; } public void start() { tapped[0] += "start,"; } public void prev() { tapped[0] += "prev,"; } };
        for (int t : CardioStart.TARGETS) act.tap(t);
        act.tap(-1);
        out("cs.taps", tapped[0]);
        CardioStart ah = new CardioStart(cc());
        out("cs.arrowHits", ah.hit(CardioStart.ARROW_L, CardioStart.ARROW_Y) == CardioStart.PREV && ah.hit(CardioStart.ARROW_R, CardioStart.ARROW_Y) == CardioStart.NEXT
            && ah.hit(240, CardioStart.ARROW_Y) == CardioStart.TITLE && CardioStart.ARROW_L - 20 > 240 - Math.sqrt(240 * 240 - (CardioStart.ARROW_Y - 240) * (CardioStart.ARROW_Y - 240)));

        // ---- TimersMenu
        boolean inside = true; String clip = "";
        for (int t = TimersMenu.ROUND; t <= TimersMenu.LAP; t++) {
            float[] b = TimersMenu.box(t); float r = TimersMenu.TILE_R;
            float[][] cs = { { b[0] + r, b[1] + r }, { b[2] - r, b[1] + r }, { b[0] + r, b[3] - r }, { b[2] - r, b[3] - r } };
            for (float[] c : cs) { float d = (float) Math.hypot(c[0] - 240, c[1] - 240) + r; if (d > 236) { inside = false; clip = t + ":" + d; } }
        }
        out("t1.inside", inside + " " + clip);
        allBig = true; allHit = true; tb = new StringBuilder();
        for (int t = 0; t <= TimersMenu.START; t++) {
            float[] b = TimersMenu.touch(t), v = TimersMenu.box(t);
            if (b[2] - b[0] < 64 || b[3] - b[1] < 64) allBig = false;
            if (new TimersMenu(tc()).hit((v[0] + v[2]) / 2, (v[1] + v[3]) / 2) != t) allHit = false;
            tb.append(t).append(":").append(box(b)).append(" ");
        }
        out("t1.touch64", allBig); out("t1.hits", allHit); out("t1.touch", tb);
        out("t1.backAboveTiles", TimersMenu.touch(TimersMenu.BACK)[3] < TimersMenu.ROW_T[0]);
        TimersMenu m = new TimersMenu(tc());
        StringBuilder turns = new StringBuilder();
        for (int i = 0; i < 5; i++) { m.turn(1); turns.append(m.selected); }
        m.turn(-1); turns.append(",").append(m.selected); m.selected = 0; m.turn(-1); turns.append(m.selected);
        out("t1.turns", turns);
        m.last = TimersMenu.lastLine(4, 10, 10); m.countdown = TimersMenu.countdownOf(-1);
        out("t1.start", m.startWords() + "|" + m.repeats());
        TimersMenu none = new TimersMenu(tc()); none.countdown = 10;
        out("t1.startNone", none.startWords() + "|" + none.repeats());
        TimersMenu zero = new TimersMenu(tc()); zero.last = "x"; zero.countdown = TimersMenu.countdownOf(0);
        out("t1.startZero", zero.startWords());
        out("t1.last", TimersMenu.lastLine(4, 10, 10) + "|" + TimersMenu.lastLine(8, 20, 10) + "|" + TimersMenu.lastLine(10, 60, 0) + "|" + TimersMenu.lastLine(3, 180, 60) + "|" + TimersMenu.lastLine(0, 0, 0));
        out("t1.countdownOf", TimersMenu.countdownOf(-1) + "," + TimersMenu.countdownOf(0) + "," + TimersMenu.countdownOf(15) + "," + TimersMenu.DEFAULT_COUNTDOWN);
        StringBuilder pr2 = new StringBuilder();
        for (Object[] p : TimersMenu.PRESETS) pr2.append(p[0]).append(":").append(p[1]).append(",").append(p[2]).append(",").append(p[3]).append("|");
        out("t1.presets", pr2);
        Svg ms = new Svg(); m.selected = 0; m.draw(ms); save(svg, "t1-last", ms);
        out("t1.draw", String.join("|", ms.texts));
        boolean namesFit = true;
        for (String tx : ms.texts) { String[] p = tx.split("@"); for (int i = 0; i < 4; i++) if (p[0].equals(TimersMenu.NAMES[i])) {
            float[] b = TimersMenu.box(i); String[] xs = p[2].split("-"); if (Integer.parseInt(xs[1]) > b[2] - 10) namesFit = false; } }
        out("t1.namesFit", namesFit);
        Svg ns = new Svg(); none.selected = 2; none.draw(ns); save(svg, "t1-no-last", ns);
        out("t1.drawNone", String.join("|", ns.texts));
        final String[] t1tap = { "" };
        TimersMenu ta = new TimersMenu(tc());
        ta.actions = new TimersMenu.Actions() { public void open(int t) { t1tap[0] += "open" + t + ","; } public void back() { t1tap[0] += "back,"; } public void start() { t1tap[0] += "start,"; } };
        for (int t = 0; t <= TimersMenu.START; t++) ta.tap(t);
        ta.tap(-1);
        out("t1.taps", t1tap[0] + "sel" + ta.selected);

        // ---- WatchClock
        PhoneTimer.State r = WatchClock.round(3, 180, 60, 10, "Boxing", T);
        out("wc.round", r.local + "," + r.running + "," + PhoneTimer.live(r) + "," + PhoneTimer.at(r, T + 5_000).phase + "," + PhoneTimer.at(r, T + 15_000).phase + "," + PhoneTimer.at(r, T + 15_000).ms);
        PhoneTimer.State p = WatchClock.apply(r, "pause", T + 20_000);
        out("wc.pause", p.running + "," + p.elapsedMs + "," + PhoneTimer.elapsed(p, T + 90_000) + "," + p.changedAt + "," + p.local);
        PhoneTimer.State q = WatchClock.apply(p, "resume", T + 90_000);
        out("wc.resume", q.running + "," + PhoneTimer.elapsed(q, T + 91_000) + "," + q.changedAt);
        out("wc.reset", WatchClock.apply(q, "reset", T + 92_000) == null);
        out("wc.lap", WatchClock.apply(q, "lap", T + 92_000) == q);
        out("wc.pauseTwice", WatchClock.apply(p, "pause", T + 95_000) == p);
        PhoneTimer.State cd = WatchClock.countdown(60_000, T);
        PhoneTimer.State cdp = WatchClock.apply(cd, "pause", T + 10_000), cdr = WatchClock.apply(cdp, "resume", T + 40_000);
        out("wc.countdown", PhoneTimer.at(cdr, T + 45_000).ms + "," + PhoneTimer.at(cdr, T + 100_000).phase + "," + cd.name);
        PhoneTimer.State sw = WatchClock.clock("lap", T);
        out("wc.clock", sw.kind + "," + sw.name + "," + WatchClock.clock("stopwatch", T).name + "," + PhoneTimer.at(sw, T + 7_000).ms);
        PhoneTimer.State off = new PhoneTimer.State();
        PhoneTimer.State phoneJoin = WatchClock.copy(r); phoneJoin.local = false; phoneJoin.startedAt = T + 700; phoneJoin.changedAt = T + 700;
        PhoneTimer.State phoneOld = WatchClock.copy(r); phoneOld.local = false; phoneOld.startedAt = T - 600_000; phoneOld.changedAt = T - 600_000;
        PhoneTimer.State phonePausedNew = WatchClock.copy(p); phonePausedNew.local = false; phonePausedNew.changedAt = T + 30_000;
        PhoneTimer.State phonePausedOld = WatchClock.copy(p); phonePausedOld.local = false; phonePausedOld.changedAt = T - 60_000;
        PhoneTimer.State phoneSkew = WatchClock.copy(r); phoneSkew.local = false; phoneSkew.startedAt = T - 2_000; phoneSkew.changedAt = T - 2_000;
        out("wc.wins", WatchClock.phoneWins(null, off) + "," + WatchClock.phoneWins(phoneJoin, off) + "," + WatchClock.phoneWins(r, off) + "," + WatchClock.phoneWins(r, phoneOld)
            + "," + WatchClock.phoneWins(r, phoneJoin) + "," + WatchClock.phoneWins(r, phoneSkew) + "," + WatchClock.phoneWins(r, phonePausedNew) + "," + WatchClock.phoneWins(r, phonePausedOld));
    }
}
`)

let got: Record<string, string> = {}
try {
  const files = ['WatchPen', 'DrawnScreen', 'CardioGoal', 'CardioStart', 'TimersMenu', 'RoundSetup', 'PhoneTimer', 'IntervalFlow', 'WatchClock', 'ScreensCheck'].map(f => join(src, `${f}.java`))
  execFileSync('javac', ['-encoding', 'UTF-8', '-d', join(dir, 'out'), ...files], { stdio: 'pipe' })
  const out = execFileSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-Dsun.stdout.encoding=UTF-8', '-cp', join(dir, 'out'), 'uk.co.personaltrainerapp.wear.ScreensCheck', svgDir], { encoding: 'utf8' })
  for (const line of out.split('\n')) { const i = line.indexOf('='); if (i > 0) got[line.slice(0, i)] = line.slice(i + 1).trim() }
} catch (e) {
  console.error(`  FAIL: the watch's screen files compile and run with the JDK — ${String((e as { stderr?: Buffer }).stderr ?? e).slice(0, 800)}`)
  got = {}
}
const is = (k: string, v: string) => got[k] === v

console.log('C1b targets (CardioGoal):')
check('one bezel list on foot: Open run, 20/30/45/60 min, 3/5/10 km, Zone 2, Zone 3 (his "A, your recommendation")',
  is('goal.foot', 'Open run|20 min|30 min|45 min|60 min|3 km|5 km|10 km|Zone 2|Zone 3|'), got['goal.foot'])
check('...a bike or rower is offered no distance (the watch measures it on foot, by GPS)', is('goal.bike', 'Open ride|20 min|30 min|45 min|60 min|Zone 2|Zone 3|'), got['goal.bike'])
check('...no pace target anywhere (his brief)', !/pace|\/km|min\/|per k/i.test((got['goal.foot'] ?? '') + (got['goal.hints'] ?? '')) && (got['goal.hints'] ?? '').startsWith('Turn bezel for a target|'), got['goal.hints'])
check('the bezel wraps round the list both ways', is('goal.step', '0,9,4'), got['goal.step'])
check('time and distance are reached at exactly their value; no distance measured never reaches; a zone or open never "reaches"',
  is('goal.reached', 'false,true,false,true,false,false,false'), got['goal.reached'])
check('the line under the run clock: time to go, reached, distance to go, the zone and which way to go',
  is('goal.progress', 'Goal 30 min · 12:40 to go|Goal reached · 30 min|Goal 5 km · 2.1 km to go|Goal reached · 5 km|Goal 5 km|Zone 2 · in zone|Zone 2 goal · ease off|Zone 2 goal · pick it up|Zone 2 goal · waiting for heart rate'), got['goal.progress'])
check('a zone buzzes only after 15 s out, two short above / one long below, at most every 30 s, never with no reading or on another target',
  is('goal.nudge', 'null,null,above,below,null,above,null,null'), got['goal.nudge'])

console.log('C1b layout and drawing (CardioStart):')
check('every control (title, goal pill, Timers chip, Start) has a touch box of at least 64 units each way', is('cs.touch64', 'true'), got['cs.touch'])
check('...and a tap at the middle of each control hits that control', is('cs.hits', 'true'))
check('the Timers chip\'s grown box stops above the Start button', is('cs.chipVsStart', 'true'))
check('Start follows the bottom of the circle and never leaves the face', is('cs.startInside', 'yes'), got['cs.startInside'])
check('the goal pill sits inside the edge ring', is('cs.pillInsideRing', 'yes'), got['cs.pillInsideRing'])
check('every target, on every activity and in every GPS state, fits the pill uncut', (got['cs.fits'] ?? '').startsWith('true'), got['cs.fits'])
check('a tight line shrinks first ("Open walk" keeps the whole "Finding GPS…"), then takes the short "GPS…", and is never cut',
  /\|Open walk\|Finding GPS…\|/.test(got['cs.order'] ?? '') && /\|Open walking\|GPS…\|/.test(got['cs.order'] ?? ''), got['cs.order'])
const ready = got['cs.draw.ready'] ?? '', finding = got['cs.draw.finding'] ?? '', gpsOff = got['cs.draw.off'] ?? ''
check('it draws CARDIO, Outdoor (white) / Run (mint), Open run, Turn bezel for a target, Timers and Start run',
  /CARDIO@#B3ADDB/.test(ready) && /Outdoor@#F5F3FF/.test(ready) && /\|Run@#5BE9C2/.test(ready) && /Open run@#F5F3FF/.test(ready) && /Turn bezel for a target@#B3ADDB/.test(ready) && /Timers@/.test(ready) && /Start run@#08281F/.test(ready), ready)
check('GPS: mint "GPS ready" with a lock, grey "Finding GPS…" before one, grey "GPS off" without permission or location',
  /GPS ready@#5BE9C2/.test(ready) && /Finding GPS…@#9A93C9/.test(finding) && !/GPS ready/.test(finding) && /GPS off@#9A93C9/.test(gpsOff), { ready, finding, gpsOff })
check('a bike shows no GPS state, one title line, and its own verb', !/GPS/.test(got['cs.draw.cycle'] ?? '') && /Cycle@#5BE9C2/.test(got['cs.draw.cycle'] ?? '') && /Start ride@/.test(got['cs.draw.cycle'] ?? ''), got['cs.draw.cycle'])
check('each control runs its own action, ‹ steps the activity back and › forward (as the title does), and a miss runs none', is('cs.taps', 'title,pill,timers,start,prev,title,'), got['cs.taps'])
const csSrc = strip(readFileSync(`${W}CardioStart.java`, 'utf8'))
const csDrawSrc = csSrc.slice(csSrc.indexOf('public void draw(WatchPen pen)'))
check('the ‹ › arrows are drawn beside the title whenever there is another activity (his report: nothing showed how to leave Outdoor Run)',
  /if \(arrows\) \{\s*pen\.line\(ARROW_L[\s\S]{0,300}pen\.line\(ARROW_R[\s\S]{0,120}pen\.line\(ARROW_R/.test(csDrawSrc) && /boolean arrows = true;/.test(csSrc) && is('cs.arrowHits', 'true'), got['cs.arrowHits'])

console.log('T1 layout and drawing (TimersMenu):')
check('all four tiles sit inside the round screen, no corner clipped', (got['t1.inside'] ?? '').startsWith('true'), got['t1.inside'])
check('every control (four tiles, ‹ TIMERS, START) has a touch box of at least 64 units each way', is('t1.touch64', 'true'), got['t1.touch'])
check('...a tap at the middle of each hits it, and ‹ TIMERS\' box stops above the tiles', is('t1.hits', 'true') && is('t1.backAboveTiles', 'true'), got['t1.touch'])
check('the bezel moves the selection one tile a step, round the four, both ways', is('t1.turns', '12301,03'), got['t1.turns'])
check('with a last round START reads "START (10s)" and repeats it; with none "START" opens the Round setup; no countdown, no "(0s)"',
  is('t1.start', 'START (10s)|true') && is('t1.startNone', 'START|false') && is('t1.startZero', 'START'), [got['t1.start'], got['t1.startNone'], got['t1.startZero']])
check('"Last:" says it in the design\'s words: "Custom · 1:10 · 4 × 10s / 10s"; a preset by its name; an EMOM as one; nothing with no round',
  is('t1.last', 'Custom · 1:10 · 4 × 10s / 10s|Tabata · 3:50 · 8 × 20s / 10s|EMOM · 10:00 · 10 × 1 min EMOM|Boxing · 11:00 · 3 × 3 min / 1 min|null'), got['t1.last'])
check('the countdown is his phone setting when sent, else the phone\'s own default (timer-store DEFAULT_TIMER_PREFS)',
  is('t1.countdownOf', `${DEFAULT_TIMER_PREFS.countdownSeconds},0,15,${DEFAULT_TIMER_PREFS.countdownSeconds}`), got['t1.countdownOf'])
const presets = ROUND_PRESETS.map(p => `${p.label}:${p.config.rounds},${p.config.workSeconds},${p.config.restSeconds}|`).join('')
check('the preset names are the phone\'s own (ROUND_PRESETS), held equal', got['t1.presets'] === presets, { watch: got['t1.presets'], phone: presets })
const t1 = got['t1.draw'] ?? ''
check('it draws ‹ TIMERS, the four tiles with their lines, Round selected in mint, the Last line and START (10s)',
  /TIMERS@#B8AEFF/.test(t1) && ['Round', 'Timer', 'Stopwatch', 'Lap'].every(n => new RegExp(`\\|${n}@#F5F3FF`).test(t1) || t1.startsWith(`${n}@`))
  && /Tabata, EMOM@#5BE9C2/.test(t1) && /Counts down@#B3ADDB/.test(t1) && /Counts up@#B3ADDB/.test(t1) && /Records laps@#B3ADDB/.test(t1)
  && /Last: @#B3ADDB/.test(t1) && /Custom · 1:10 · 4 × 10s \/ 10s@#E7E3FF/.test(t1) && /START \(10s\)@#08281F/.test(t1), t1)
check('...every tile name fits its tile', is('t1.namesFit', 'true'))
check('with no last round there is no Last line, and the selected tile\'s line is the mint one', !/Last:/.test(got['t1.drawNone'] ?? '') && /Counts up@#5BE9C2/.test(got['t1.drawNone'] ?? '') && /Tabata, EMOM@#B3ADDB/.test(got['t1.drawNone'] ?? ''), got['t1.drawNone'])
check('a tap on a tile selects and opens it; ‹ TIMERS goes back; START starts; a miss does nothing', is('t1.taps', 'open0,open1,open2,open3,back,start,sel3'), got['t1.taps'])

console.log('A timer started on the watch runs on the watch (WatchClock):')
check('a round starts at the tap, on the watch, with its get-ready first', is('wc.round', 'true,true,true,ready,work,175000'), got['wc.round'])
check('pause banks the time and holds it; it stays the watch\'s', is('wc.pause', 'false,20000,20000,1020000,true'), got['wc.pause'])
check('resume carries on from where it stopped', is('wc.resume', 'true,21000,1090000'), got['wc.resume'])
check('reset clears it; a lap keeps it; a second pause changes nothing', is('wc.reset', 'true') && is('wc.lap', 'true') && is('wc.pauseTwice', 'true'))
check('a countdown banks across a pause (45 s left of 60 after 15 s run) and finishes on its own time', is('wc.countdown', '45000,done,Timer'), got['wc.countdown'])
check('a stopwatch and a lap timer count up from the tap, named as the phone names them', is('wc.clock', 'lap,Lap timer,Stopwatch,7000'), got['wc.clock'])
check('the phone\'s note takes over when the watch has none, joins the same start, or changed later; an "off" or older note never wipes the watch\'s timer',
  is('wc.wins', 'true,true,false,false,true,true,true,false'), got['wc.wins'])

console.log('Wired into the watch app:')
const main = strip(readFileSync(`${W}MainActivity.java`, 'utf8')), store = strip(readFileSync(`${W}TodayStore.java`, 'utf8'))
const listener = strip(readFileSync(`${W}TodayListenerService.java`, 'utf8')), service = strip(readFileSync(`${W}WorkoutService.java`, 'utf8'))
check('a phone timer note goes through the merge (savePhoneTimer → WatchClock.phoneWins), never straight over the watch\'s own',
  /TodayStore\.savePhoneTimer\(this, tj\);/.test(listener) && !/TodayStore\.saveTimer\(/.test(listener) && /if \(!WatchClock\.phoneWins\(mine, theirs\)\)/.test(store))
check('on the cardio start the bezel walks the targets with a tick (the planned session switches activity); on T1 it moves the tile with a tick',
  /if \(screen == Screen\.CARDIO_START\) \{ if \(plannedShown\(\)\) switchCardio\(dir\); else stepGoal\(dir\); content\.performHapticFeedback\(HapticFeedbackConstants\.CLOCK_TICK\);/.test(main)
  && /if \(screen == Screen\.TIMERS && timersMenu != null\) \{ timersMenu\.turn\(dir\); timersView\.invalidate\(\); content\.performHapticFeedback\(HapticFeedbackConstants\.CLOCK_TICK\);/.test(main))
check('the title switches the activity, the pill steps the target, Timers opens T1, Start starts with the target',
  /public void title\(\) \{ switchCardio\(1\); \}/.test(main) && /public void pill\(\) \{ if \(plannedShown\(\)\) switchCardio\(1\); else stepGoal\(1\); \}/.test(main)
  && /WorkoutService\.start\(this, "cardio", activity, goal\);/.test(main))
check('the GPS look runs only while the cardio start is open: stopped by any other screen and by the app going off screen',
  /if \(next != Screen\.CARDIO_START\) stopGpsWatch\(\);/.test(main) && /stopGpsWatch\(\);/.test(bodyOf(main, 'protected void onPause()')) && /gpsManager\.removeUpdates\(gpsListener\)/.test(main))
const goalRun = service.slice(service.indexOf('private final Runnable goalCheck'), service.indexOf('static double goalMetres()'))
check('the service buzzes a reached target once and a zone nudge by CardioGoal\'s rule, CPU held while a target is set, stopped at End',
  /if \(!l\.goalReached && l\.goal\.reached\(activeMs\(\), goalMetres\(\)\)\) \{\s*l\.goalReached = true;\s*vibrate\(CardioGoal\.pattern\("reached"\)\);/.test(goalRun)
  && /String nudge = l\.goal\.zoneNudge\(zone, l\.zoneOutSince, l\.zoneBuzzAt, now\);\s*if \(nudge != null\) \{ l\.zoneBuzzAt = now; vibrate\(CardioGoal\.pattern\(nudge\)\); \}/.test(goalRun)
  && /if \(l\.pausedAt == 0\)/.test(goalRun) && /goalLock\.acquire\(/.test(service) && /stopGoalChecks\(\);/.test(service.slice(service.indexOf('private void finish()'))), goalRun.slice(0, 200))
check('the run screen shows the target\'s line under the clock', /goal\.text\(l\.goal\.progress\(WorkoutService\.activeMs\(\), WorkoutService\.goalMetres\(\)/.test(main))

console.log(`\n  previews: ${svgDir}`)
console.log(`${ran} checks ran`)
if (failures > 0 || ran === 0) { console.error(`${failures} of ${ran} failed`); process.exit(1) }
console.log('all passed')
