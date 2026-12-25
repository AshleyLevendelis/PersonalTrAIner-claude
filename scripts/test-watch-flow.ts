/**
 * THE WATCH'S LIFTING FLOW, RUN (27 Nov 2026). His words: "next exercise up is ..., Log set, Next set, Start rest
 * timer, Next set, Next exercise", and his ruling "One tap, with options": Log set saves the set and starts the rest;
 * the rest offers Next set (or Next exercise when the next set is a new one) and, mid-exercise, Next exercise to move
 * on early, leaving that exercise's sets open on the phone.
 *
 * The decisions live in android/wear/.../LiftFlow.java, plain Java with no Android in it. This compiles THAT FILE as it
 * is, beside a stand-in for the watch's exercise record (just its fields), and plays a session through it with the
 * JDK. It needs `javac` and `java`; without them it fails, never skips.
 */
import { execFileSync } from 'child_process'
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { signedOutJson, signedInJson } from '../src/lib/watch-bridge'
import { computeRoundState } from '../src/lib/timer-engine'

let ran = 0
let failures = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== '' ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) }
}

const PKG = 'uk/co/personaltrainerapp/wear'
const dir = mkdtempSync(join(tmpdir(), 'watch-flow-'))
const src = join(dir, 'src', PKG)
mkdirSync(src, { recursive: true })
copyFileSync(`android/wear/src/main/java/${PKG}/LiftFlow.java`, join(src, 'LiftFlow.java'))
copyFileSync(`android/wear/src/main/java/${PKG}/IntervalFlow.java`, join(src, 'IntervalFlow.java'))
copyFileSync(`android/wear/src/main/java/${PKG}/PhoneTimer.java`, join(src, 'PhoneTimer.java'))
copyFileSync(`android/wear/src/main/java/${PKG}/ZoneClock.java`, join(src, 'ZoneClock.java'))
copyFileSync(`android/wear/src/main/java/${PKG}/TileWords.java`, join(src, 'TileWords.java'))
copyFileSync(`android/wear/src/main/java/${PKG}/Protocol.java`, join(src, 'Protocol.java'))
// The watch's exercise record, fields only (the real TodayStore reads Android's storage, which a JDK does not have).
writeFileSync(join(src, 'TodayStore.java'), `package uk.co.personaltrainerapp.wear;
final class TodayStore {
    static final class Exercise { String id; String name; int sets; String reps; String load; int restSeconds; boolean perSide; int nextReps = -1; boolean planOnly; int[] warmReps = new int[0]; double[] warmKg = new double[0]; int[] warmN; boolean[] warmSaved; int warmRest; boolean byFeel; double kg = -1; String part = ""; }
}
`)
// Plays a session: Bench 3 x 10 @ 100 kg (rest 2:00), Row 3 x 10 @ 60 kg (rest 1:30), Curl 2 x 12, no rest.
// Each line out is "key=value", read below.
writeFileSync(join(src, 'FlowCheck.java'), `package uk.co.personaltrainerapp.wear;
import java.util.*;
public final class FlowCheck {
    static final Map<String, Integer> done = new HashMap<>();
    static final Set<String> skipped = new HashSet<>();
    static final LiftFlow.State st = new LiftFlow.State() {
        public int done(TodayStore.Exercise x) { return done.getOrDefault(x.id, 0); }
        public boolean skipped(TodayStore.Exercise x) { return skipped.contains(x.id); }
        public String chosen() { return chosen; }
        public String now() { return now; }
        public boolean warmTicked(TodayStore.Exercise x, int n) { return warm.contains(x.id + ":" + n); }
        public boolean warmWaiting(TodayStore.Exercise x, int n) { return waiting.contains(x.id + ":" + n); }
        public boolean warmSkipped(TodayStore.Exercise x) { return warmSkip.contains(x.id); }
    };
    static final Set<String> warm = new HashSet<>();
    static final Set<String> waiting = new HashSet<>();
    static final Set<String> warmSkip = new HashSet<>();
    static String chosen;
    static String now;
    static TodayStore.Exercise ex(String id, String name, int sets, String reps, String load, int rest) {
        TodayStore.Exercise x = new TodayStore.Exercise();
        x.id = id; x.name = name; x.sets = sets; x.reps = reps; x.load = load; x.restSeconds = rest; return x;
    }
    static void out(String k, Object v) { System.out.println(k + "=" + v); }
    static String name(TodayStore.Exercise x) { return x == null ? "none" : x.name; }
    // The screens, as MainActivity draws them from LiftFlow.
    static void lift(String tag, List<TodayStore.Exercise> all) {
        TodayStore.Exercise x = LiftFlow.next(all, st);
        out(tag + ".exercise", name(x));
        if (x == null) return;
        int setNumber = st.done(x) + 1;
        out(tag + ".kicker", LiftFlow.liftKicker(setNumber));
        out(tag + ".log", LiftFlow.logLabel(x));
        out(tag + ".nextExercise", LiftFlow.after(all, x, st) != null);
    }
    static void logSet(List<TodayStore.Exercise> all) {
        TodayStore.Exercise x = LiftFlow.next(all, st);
        done.put(x.id, st.done(x) + 1);
        last = x.id;
    }
    static String last;
    static void rest(String tag, List<TodayStore.Exercise> all) {
        TodayStore.Exercise x = LiftFlow.next(all, st);
        out(tag + ".next", name(x));
        if (x == null) return;
        boolean same = x.id.equals(last);
        out(tag + ".line", LiftFlow.restLine(x, st.done(x) + 1, same));
        out(tag + ".button", LiftFlow.restButton(same));
        out(tag + ".moveOn", same && LiftFlow.after(all, x, st) != null);
    }
    public static void main(String[] a) {
        {   // A TIMED HOLD (his live session 4 Dec 2026): the watch's rule, sampled for the phone's to be compared.
            StringBuilder hb = new StringBuilder();
            for (int[] c : new int[][] { { 40, 0 }, { 30, 1 }, { 1, 0 } }) {
                for (long ms = 0; ms <= 2L * (LiftFlow.HOLD_READY_S + c[0]) * 1000L + 2000; ms += 700) {
                    int[] h = LiftFlow.holdAt(ms, c[0], c[1] == 1);
                    hb.append(h[0]).append(',').append(h[1]).append(',').append(h[2]).append(',').append(h[3]).append(';');
                }
                hb.append('|');
            }
            out("hold.at", hb);
            TodayStore.Exercise sp = ex("sp", "Side Plank", 2, "40-55s", "", 45); sp.perSide = true;
            TodayStore.Exercise pl = ex("pl", "Plank", 3, "30-45 s", "", 45);
            // THE FUNCTION THE APP USES (the lead's review M2): the next set's count, the phone's when it sent one.
            TodayStore.Exercise sp2 = ex("sp", "Side Plank", 2, "40-55s", "", 45); sp2.perSide = true; sp2.nextReps = 45;
            out("hold.target", LiftFlow.nextReps(sp) + "," + LiftFlow.nextReps(sp2) + "," + LiftFlow.nextReps(pl));
            out("hold.words", LiftFlow.holdStart(LiftFlow.nextReps(sp), true) + "|" + LiftFlow.holdStart(LiftFlow.nextReps(pl), false) + "|" + LiftFlow.setsLine(sp)
                + "|" + LiftFlow.setsLine(pl) + "|" + LiftFlow.prescription(sp) + "|" + LiftFlow.repsLine(40, sp.reps) + "|" + LiftFlow.timed("40-55s"));
            out("hold.kicker", LiftFlow.holdKicker(LiftFlow.holdAt(1000, 40, true), true) + "|" + LiftFlow.holdKicker(LiftFlow.holdAt(7000, 40, true), true) + "|"
                + LiftFlow.holdKicker(LiftFlow.holdAt(46000, 40, true), true) + "|" + LiftFlow.holdKicker(LiftFlow.holdAt(52000, 40, true), true) + "|" + LiftFlow.holdKicker(LiftFlow.holdAt(7000, 40, false), false));
            StringBuilder bz = new StringBuilder();
            for (long[] b : LiftFlow.holdBuzzes(40, true)) bz.append(b[0]).append(':').append(b[1]).append(' ');
            for (long[] b : LiftFlow.holdBuzzes(30, false)) bz.append(b[0]).append(':').append(b[1]).append(' ');
            out("hold.buzz", bz.toString().trim());
            // STOP AT EVERY STATE (the lead's review M1): {log, one side} for 40 s each side.
            StringBuilder st = new StringBuilder();
            for (long ms : new long[] { 2000, 20500, 46000, 50500, 60500, 92000 }) { int[] r = LiftFlow.holdStop(ms, 40, true); st.append(r[0]).append('/').append(r[1]).append(' '); }
            for (long ms : new long[] { 2000, 20500, 46000 }) { int[] r = LiftFlow.holdStop(ms, 40, false); st.append(r[0]).append('/').append(r[1]).append(' '); }
            out("hold.stop", st.toString().trim());
            // AN END AFTER MIDNIGHT (the lead's review S3): the day the workout started, in his zone.
            // In Sydney (far from this machine's UTC, so the zone binds): 23:30 on 4 Dec, and 01:30 on the 5th.
            java.util.TimeZone syd = java.util.TimeZone.getTimeZone("Australia/Sydney");
            out("hold.date", LiftFlow.workoutDate(1764851400000L, syd) + "," + LiftFlow.workoutDate(1764851400000L + 2L * 3600000L, syd));
        }
        {   // THE SCREEN KEPT ON (his watch report 4 Dec 2026): screen, running, resting, hold, timer live, cardio paused, ambient, idle ms.
            StringBuilder ko = new StringBuilder();
            Object[][] cases = {
                { "REST", true, true, false, false, false, false, 999999L }, { "REST", false, true, false, false, false, false, 0L }, { "REST", true, false, false, false, false, false, 0L },
                { "HOLD", true, false, true, false, false, false, 999999L }, { "HOLD", true, false, false, false, false, false, 0L },
                { "TIMER", false, false, false, true, false, false, 999999L }, { "TIMER", false, false, false, false, false, false, 0L },
                { "LOG", true, false, false, false, false, false, 0L }, { "LOG", true, false, false, false, false, false, 119000L }, { "LOG", true, false, false, false, false, false, 120000L },
                { "LOG", true, false, false, false, false, false, -5L }, { "EDIT", true, false, false, false, false, false, 30000L }, { "LOG", false, false, false, false, false, false, 0L },
                { "CARDIO", true, false, false, false, false, false, 0L }, { "CARDIO", true, false, false, false, true, false, 0L },
                { "HOME", true, true, true, true, false, false, 0L }, { "LIST", true, false, false, false, false, false, 0L }, { "SETUP", false, false, false, false, false, false, 0L },
                { "SUMMARY", true, false, false, false, false, false, 0L }, { "PAUSED", true, false, false, false, true, false, 0L },
                { "REST", true, true, false, false, false, true, 0L }, { "LOG", true, false, false, false, false, true, 0L },
            };
            for (Object[] c : cases) ko.append(LiftFlow.keepOnFor((String) c[0], (Boolean) c[1], (Boolean) c[2], (Boolean) c[3], (Boolean) c[4], (Boolean) c[5], (Boolean) c[6], (Long) c[7])).append(',');
            out("keepOn", ko.toString());
        }
        {   // A SWAP ON THE PHONE (his live session 4 Dec 2026): an exercise is still on the day only by its id AND name.
            List<TodayStore.Exercise> day = new ArrayList<>(List.of(ex("b", "Bench Press", 3, "10", "100 kg", 120), ex("r", "Row", 3, "10", "60 kg", 90)));
            out("onDay", LiftFlow.stillOnDay(ex("b", "Bench Press", 3, "10", "100 kg", 120), day) + "," + LiftFlow.stillOnDay(ex("b", "Incline Press", 3, "10", "80 kg", 120), day)
                + "," + LiftFlow.stillOnDay(ex("c", "Curl", 2, "12", "", 0), day) + "," + LiftFlow.stillOnDay(null, day) + "," + LiftFlow.stillOnDay(day.get(1), new ArrayList<>()));
        }
        List<TodayStore.Exercise> all = Arrays.asList(
            ex("bench", "Bench Press", 3, "10", "100 kg", 120),
            ex("row", "Cable Row", 3, "10", "60 kg", 90),
            ex("curl", "Curl", 2, "12", "", 0));
        lift("start", all);
        logSet(all); rest("rest1", all); lift("set2", all);
        logSet(all); logSet(all); rest("rest3", all); lift("row1", all);
        logSet(all); rest("rowRest", all);
        skipped.add("row");                       // "Next exercise" during the rest, Row's sets 2 and 3 left open
        lift("afterMoveOn", all);
        out("row.done", done.get("row"));
        logSet(all); rest("curlRest", all); logSet(all);
        lift("end", all);
        // The phone had already logged all of Bench: the watch starts at the next exercise.
        done.clear(); skipped.clear(); done.put("bench", 3);
        lift("phoneAhead", all);
        // "All exercises": he picks Curl first (the bench is taken); Bench comes back once Curl is done.
        done.clear(); skipped.clear(); chosen = "curl";
        lift("picked", all);
        done.put("curl", 2);
        lift("pickedDone", all);
        chosen = null;
        // Undo: the phone still counts 3 until it deletes the set; the watch shows 2, then follows the phone again.
        out("undo.held", LiftFlow.doneCount(3, -1, 3));
        out("undo.none", LiftFlow.doneCount(2, 1, 3) + "," + LiftFlow.doneCount(2, 0, 3));
        out("undo.capped", LiftFlow.doneCount(1, 5, 3) + "," + LiftFlow.doneCount(0, -1, 3));
        // His reps and weight (his ruling "Adjust reps and weight").
        out("reps.planned", LiftFlow.plannedReps("8-12"));
        out("reps.down", LiftFlow.stepReps(8, -1, "8-12"));
        out("reps.floor", LiftFlow.stepReps(1, -1, "10"));
        out("reps.timed", LiftFlow.timed("30s") + "," + LiftFlow.timed("8-12") + "," + LiftFlow.timed("45 s"));
        out("reps.timedStep", LiftFlow.stepReps(30, 1, "30s"));
        out("reps.text", LiftFlow.repsText(1, "10") + "|" + LiftFlow.repsText(8, "10") + "|" + LiftFlow.repsText(35, "30s"));
        out("kg.down", LiftFlow.kgText(LiftFlow.stepKg(100, -1, 2.5)));
        out("kg.dumbbell", LiftFlow.kgText(LiftFlow.stepKg(20, 1, 2)));
        out("kg.floor", LiftFlow.kgText(LiftFlow.stepKg(1, -1, 2.5)));
        // HIS REPORT, 3 Dec 2026: 14 kg dumbbells to 15 with one +; 90 kg to 91.25 with five turns of the bezel, shown as sent.
        double fine = 90;
        for (int i = 0; i < 5; i++) fine = LiftFlow.stepKg(fine, 1, LiftFlow.FINE_KG);
        out("kg.his", LiftFlow.kgText(LiftFlow.stepKg(14, 1, 1)) + "," + LiftFlow.kgText(LiftFlow.stepKg(15, -1, 1)) + "," + LiftFlow.kgText(fine) + "," + fine + "," + LiftFlow.kgText(LiftFlow.stepKg(91.25, 1, 2.5)));
        out("kg.load", LiftFlow.loadWith("100 kg", 97.5) + "|" + LiftFlow.loadWith("20 kg per hand", 18));
        // His mock's set line, "3 × 10 @ 100kg" (28 Nov 2026): the count alone, and the weight split three ways.
        out("count.text", LiftFlow.countText(8, "8-12") + "|" + LiftFlow.countText(35, "30s"));
        out("load.parts", String.join(",", LiftFlow.loadParts("100 kg", 97.5)) + "|" + String.join(",", LiftFlow.loadParts("16 kg (single side)", 14))
            + "|" + String.join(",", LiftFlow.loadParts("20 kg per hand", 18)) + "|" + String.join(",", LiftFlow.loadParts("", 40)));
        // One line across the face (his gym photo, 27 Nov 2026: "40kg" wrapped a letter a line): short at 26, longer smaller.
        // THE PHONE'S EXERCISE LEADS (his gym report 27 Nov 2026: "the watch and phone disagree"): a fresh three-exercise
        // day with the phone on the second, nothing picked on the watch: the watch is on the second too; a pick wins.
        {
            done.clear(); skipped.clear(); chosen = null;
            List<TodayStore.Exercise> day = Arrays.asList(ex("a", "Prone Y-T Raises", 2, "10", "", 20), ex("b", "Chin-Ups", 3, "7-9", "BW", 60), ex("c", "T-Bar Row", 2, "9-11", "35 kg", 60));
            now = "b";
            String follows = name(LiftFlow.next(day, st));
            chosen = "c";
            String picked = name(LiftFlow.next(day, st));
            chosen = null; done.put("b", 3);
            String doneThen = name(LiftFlow.next(day, st));
            out("now.lead", follows + "|" + picked + "|" + doneThen);
            now = null; done.clear();
        }
        out("line.sp", LiftFlow.setLineSp(3, "10", "40", "kg") + "," + LiftFlow.setLineSp(3, "12", "102.5", "kg") + "," + LiftFlow.setLineSp(4, "120s", "102.5", "kg"));
        // The rest: ±15s, never below zero or above ten minutes; the early buzz only on a rest of 30s or more.
        out("rest.plus", LiftFlow.nudgeRestMs(60_000, 1));
        out("rest.floor", LiftFlow.nudgeRestMs(10_000, -1));
        out("rest.cap", LiftFlow.nudgeRestMs(595_000, 1));
        out("rest.warn", LiftFlow.warnBeforeMs(90_000) + "," + LiftFlow.warnBeforeMs(20_000));
        // A PLANNED CARDIO SESSION (IntervalFlow): 4 x 3 min work, 1 min rest; and a steady 20 min.
        IntervalFlow.Phase pa = IntervalFlow.at(0, 4, 180, 60, 16);
        out("iv.start", pa.round + "," + pa.work + "," + pa.leftMs + "," + IntervalFlow.kicker(pa, "Hard") + "|" + IntervalFlow.line(pa, 16));
        IntervalFlow.Phase b = IntervalFlow.at(200_000, 4, 180, 60, 16);
        out("iv.rest", b.round + "," + b.work + "," + b.leftMs + "," + IntervalFlow.kicker(b, "Hard") + "|" + IntervalFlow.line(b, 16));
        IntervalFlow.Phase c = IntervalFlow.at(240_000, 4, 180, 60, 16);
        out("iv.round2", c.round + "," + c.work);
        out("iv.total", IntervalFlow.totalMs(4, 180, 60, 16));
        out("iv.done", IntervalFlow.at(900_000, 4, 180, 60, 16).done + "," + IntervalFlow.at(899_999, 4, 180, 60, 16).done);
        // ENDED EARLY (his report 11 Dec 2026): rounds done by the phone's rule. 5 x 3 min / 1 min: in the rest after round
        // 4; round 5 at 89 s of 180 (under half); at 90 s (half); round 1 at 89 s; a steady session; after the end.
        out("iv.roundsDone", IntervalFlow.roundsDone(4 * 180_000 + 3 * 60_000 + 30_000, 5, 180, 60) + "," + IntervalFlow.roundsDone(960_000 + 89_000, 5, 180, 60)
            + "," + IntervalFlow.roundsDone(960_000 + 90_000, 5, 180, 60) + "," + IntervalFlow.roundsDone(89_000, 5, 180, 60) + "," + IntervalFlow.roundsDone(600_000, 0, 0, 0)
            + "," + IntervalFlow.roundsDone(9_999_999, 5, 180, 60));
        IntervalFlow.Phase d = IntervalFlow.at(60_000, 0, 0, 0, 20);
        out("iv.steady", d.work + "," + d.leftMs + "," + IntervalFlow.kicker(d, "Easy") + "|" + IntervalFlow.line(d, 20));
        StringBuilder bz = new StringBuilder();
        for (IntervalFlow.Buzz z : IntervalFlow.buzzes(3, 60, 30, 4)) bz.append(z.atMs / 1000).append(z.kind.charAt(0)).append(' ');
        out("iv.buzz", bz.toString().trim());
        StringBuilder bz2 = new StringBuilder();
        for (IntervalFlow.Buzz z : IntervalFlow.buzzes(2, 30, 5, 2)) bz2.append(z.atMs / 1000).append(z.kind.charAt(0)).append(' ');
        out("iv.buzzShortRest", bz2.toString().trim());
        StringBuilder bz3 = new StringBuilder();
        for (IntervalFlow.Buzz z : IntervalFlow.buzzes(0, 0, 0, 20)) bz3.append(z.atMs / 1000).append(z.kind.charAt(0)).append(' ');
        out("iv.buzzSteady", bz3.toString().trim());
        out("duration.65s", LiftFlow.duration(65_000));
        out("duration.1h", LiftFlow.duration(3_723_000));
        // B11 (his device test, 29 Nov 2026): a walk at 100 bpm (zone 1), paused 34s-74s with readings of 160 (zone 3)
        // still arriving, one of them delivered late after Resume, then 75s-114s at 100 again, ended at 114s.
        ZoneClock zc = new ZoneClock();
        long t0 = 1_700_000_000_000L;
        for (int i = 0; i <= 34; i++) zc.reading(100, 1, t0 + i * 1000L);
        zc.pause(t0 + 34_500);
        int counted = 0;
        for (int i = 35; i < 74; i++) if (zc.reading(160, 3, t0 + i * 1000L)) counted++;
        zc.resume(t0 + 74_000);
        if (zc.reading(160, 3, t0 + 60_000)) counted++; // a paused reading delivered after Resume
        for (int i = 75; i <= 114; i++) zc.reading(100, 1, t0 + i * 1000L);
        long end = t0 + 114_000;
        out("zc.z1", zc.msIn(1, end));
        out("zc.z3", zc.msIn(3, end));
        out("zc.pausedCounted", counted);
        out("zc.avgMax", zc.averageBpm() + "," + zc.maxBpm() + "," + zc.readings());
        out("zc.mostly", zc.mostly(end));
        // THE LEAD'S REVIEW: readings taken BEFORE the Pause tap arrive AFTER it (5 s batches with the screen off).
        // 0-30s delivered at zone 1; Pause at 34.5s; then the batch 31-34s arrives (33 and 34 in zone 2); readings inside
        // the pause; Resume at 74s; 75-114s at zone 1.
        ZoneClock zl = new ZoneClock();
        for (int i = 0; i <= 30; i++) zl.reading(100, 1, t0 + i * 1000L);
        zl.pause(t0 + 34_500);
        for (int i = 31; i <= 34; i++) zl.reading(i >= 33 ? 125 : 100, i >= 33 ? 2 : 1, t0 + i * 1000L);
        out("zl.whilePaused", zl.msIn(1, t0 + 60_000) + "," + zl.msIn(2, t0 + 60_000));
        for (int i = 35; i < 74; i++) zl.reading(160, 3, t0 + i * 1000L);
        zl.resume(t0 + 74_000);
        zl.reading(100, 1, t0 + 34_200); // a straggler from just before the tap, after Resume: older than the resume
        for (int i = 75; i <= 114; i++) zl.reading(100, 1, t0 + i * 1000L);
        out("zl.end", zl.msIn(1, t0 + 114_000) + "," + zl.msIn(2, t0 + 114_000) + "," + zl.msIn(3, t0 + 114_000) + "," + zl.readings());
        // Ended while still paused, with the late batch in: counted up to the tap, never to End.
        ZoneClock ze = new ZoneClock();
        for (int i = 0; i <= 30; i++) ze.reading(100, 1, t0 + i * 1000L);
        ze.pause(t0 + 34_500);
        for (int i = 31; i <= 34; i++) ze.reading(100, 1, t0 + i * 1000L);
        out("ze.endPaused", ze.msIn(1, t0 + 200_000) + "," + ze.pauses(t0 + 200_000).size() + "," + ze.pauses(t0 + 200_000).get(0)[1]);
        // A batch arriving out of order never moves the clock back.
        ZoneClock zo = new ZoneClock();
        zo.reading(100, 1, t0); zo.reading(100, 1, t0 + 10_000);
        out("zo.older", zo.reading(170, 4, t0 + 5_000) + "," + zo.msIn(4, t0 + 20_000) + "," + zo.maxBpm());
        // Paused and left: the zone running stops at the pause, however long the pause.
        ZoneClock zp = new ZoneClock();
        zp.reading(100, 2, t0);
        zp.pause(t0 + 20_000);
        zp.pause(t0 + 40_000); // a second Pause tap changes nothing: the pause still began at 20s
        out("zc.latePaused", zp.reading(150, 4, t0 + 30_000));
        out("zc.heldWhilePaused", zp.msIn(2, t0 + 200_000) + "," + zp.paused());
        zp.resume(t0 + 200_000);
        out("zc.afterResume", zp.msIn(2, t0 + 260_000));
        // Without a pause the old counting stands: every reading up to the next, the last up to the end, capped.
        ZoneClock zn = new ZoneClock();
        zn.reading(120, 2, t0); zn.reading(120, 2, t0 + 10_000);
        out("zc.noPause", zn.msIn(2, t0 + 40_000) + "," + zn.msIn(2, t0 + 10 * 60_000));
        zn.reset();
        out("zc.reset", zn.readings() + "," + zn.msIn(2, t0 + 40_000));
        // SIGNED OUT ON THE PHONE (his device check, 29 Nov 2026): the phone's own note, and what must not wipe.
        out("so.phone", Protocol.signedOut(${JSON.stringify(signedOutJson(1_700_000_000_000))}));
        out("so.spaced", Protocol.signedOut("{ \\"signedOut\\": true }"));
        {
            // WHO IS SIGNED IN: the phone's own notes, in each order the two roads can bring them.
            String inA = ${JSON.stringify(signedInJson('aaaa000000000001', 100))}, inB = ${JSON.stringify(signedInJson('bbbb000000000002', 300))};
            String outAt200 = ${JSON.stringify(signedOutJson(200))};
            out("acct.parse", Protocol.account(inA) + "/" + Protocol.at(inA) + "/" + Protocol.account(outAt200) + "/" + Protocol.at(outAt200) + "/" + Protocol.account("{\\"account\\":\\"aaaa\\"}"));
            Protocol.Account none = new Protocol.Account(null, 0, 0);
            Protocol.Account s1 = Protocol.afterNote(none, inA);
            Protocol.Account s2 = Protocol.afterNote(s1, outAt200);
            Protocol.Account s3 = Protocol.afterNote(s2, inB);
            out("acct.inOrder", s1.tag + "/" + s2.tag + "/" + s3.tag);
            // A switch whose sign-in (t300) reaches the watch before the sign-out written earlier (t200).
            Protocol.Account late = Protocol.afterNote(Protocol.afterNote(s1, inB), outAt200);
            out("acct.lateOut", String.valueOf(late.tag));
            // A sign-in older than a sign-out already heard (A's note, late) signs nobody in.
            out("acct.lateIn", String.valueOf(Protocol.afterNote(s2, inA).tag));
            out("acct.junk", String.valueOf(Protocol.afterNote(s1, "{\\"name\\":\\"Legs\\"}").tag));
        }
        out("saved", String.join("|", LiftFlow.savedWords(true, "It's logged on your phone.")) + "/" + String.join("|", LiftFlow.savedWords(false, "It's logged on your phone.")));
        out("so.others", Protocol.signedOut("{\\"signedOut\\":false}") + "," + Protocol.signedOut("{\\"name\\":\\"Legs\\",\\"date\\":\\"2026-11-29\\"}") + "," + Protocol.signedOut(null));
        // W14: the dimmed screen's line during cardio.
        out("amb", LiftFlow.ambientElapsed(59_999, false) + "/" + LiftFlow.ambientElapsed(12 * 60_000 + 59_000, false) + "/" + LiftFlow.ambientElapsed(65 * 60_000, false) + "/" + LiftFlow.ambientElapsed(3 * 60_000, true));
        // The redesigned screens' words (28 Nov 2026).
        TodayStore.Exercise squat = ex("s", "Barbell Squats", 3, "9", "47.5 kg", 105);
        TodayStore.Exercise plank = ex("p", "Plank", 1, "30s", "BW", 60);
        out("ui.title", String.join("|", LiftFlow.titleLines("Lower Body & Core")) + "/" + String.join("|", LiftFlow.titleLines("Barbell Squats")) + "/" + String.join("|", LiftFlow.titleLines("Plank"))
            + "/" + String.join("|", LiftFlow.titleLines("Single-Arm Half-Kneeling Landmine Press")) + "/" + String.join("|", LiftFlow.titleLines("Assisted Pull-Up Machine")));
        out("ui.sets", LiftFlow.setsLine(squat) + "/" + LiftFlow.setsLine(plank));
        out("ui.session", LiftFlow.sessionLine(java.util.Arrays.asList(squat, plank)));
        out("ui.of", LiftFlow.exerciseOf(java.util.Arrays.asList(squat, plank), plank) + "/" + LiftFlow.setOf(2, 3));
        // WA1: his own workout's lifts beside the plan's are counted among themselves, under its name.
        TodayStore.Exercise ownPu = ex("own:h:1", "Push-Ups", 3, "10", "BW", 60); ownPu.part = "Hotel workout";
        TodayStore.Exercise ownPa = ex("own:h:2", "Band Pull-Aparts", 2, "15", "Band", 45); ownPa.part = "Hotel workout";
        out("ui.ofPart", LiftFlow.exerciseOf(java.util.Arrays.asList(squat, plank, ownPu, ownPa), ownPa) + "/" + LiftFlow.exerciseOf(java.util.Arrays.asList(squat, plank, ownPu, ownPa), plank)
            + "/" + LiftFlow.exerciseOf(java.util.Arrays.asList(ownPu, ownPa), ownPu));
        out("ui.previous", LiftFlow.previousLine(2, 52.5, 8, true, "9") + "/" + LiftFlow.previousLine(1, 52.5, 8, true, "9") + "/" + LiftFlow.previousLine(2, 0, 30, false, "30s"));
        out("ui.rest", LiftFlow.restNext(squat, 2, true) + "/" + LiftFlow.restNext(plank, 1, false) + "/" + LiftFlow.LAST_REST_LINE);
        StringBuilder z = new StringBuilder();
        for (int i = 0; i <= 5; i++) z.append(LiftFlow.zoneLine(i)).append(';');
        out("ui.zones", z.toString());
        out("ui.zoneSummary", LiftFlow.zoneSummary(1, 12) + "/" + LiftFlow.zoneSummary(4, 3) + "/" + LiftFlow.zoneSummary(0, 5) + "/" + LiftFlow.zoneSummary(2, 0));
        out("ui.summary", LiftFlow.summaryLine(18, 6) + "/" + LiftFlow.liftedLine(4860));
        out("ui.carry", LiftFlow.CARRY_CHANGED_SET_TO_NEXT_SET);
        out("ui.hold", LiftFlow.HOLD_TO_END_MS);
        out("ui.steps", LiftFlow.stepsLine(1234) + "/" + LiftFlow.stepsLine(1) + "/" + LiftFlow.stepsLine(0) + "/" + LiftFlow.stepsLine(-1));
        out("feel.shown", LiftFlow.kgShown(0, true) + "/" + LiftFlow.kgShown(12, true) + "/" + LiftFlow.kgShown(0, false) + "/" + LiftFlow.kgShown(47.5, false));
        out("feel.send", LiftFlow.sendsKg(true, true, false, 0, 0) + "/" + LiftFlow.sendsKg(true, true, true, 0, 0) + "/" + LiftFlow.sendsKg(true, true, false, 12, 0) + "/" + LiftFlow.sendsKg(true, false, false, 100, 100) + "/" + LiftFlow.sendsKg(true, false, false, 90, 100) + "/" + LiftFlow.sendsKg(false, false, true, 0, -1) + "/" + LiftFlow.sendsKg(true, true, false, 12, 12));
        StringBuilder bk = new StringBuilder();
        for (String sc : new String[] { "HOME", "NEXT", "LOG", "EDIT", "REST", "SUMMARY", "LIST", "CARDIO_START", "CARDIO", "PAUSED", "CARDIO_DONE", "EFFORT", "SENT" })
            bk.append(sc).append('>').append(LiftFlow.backTarget(sc, true, false, false)).append(';');
        out("back.lifting", bk.toString());
        out("back.cases", LiftFlow.backTarget("CARDIO_START", false, false, false) + "/" + LiftFlow.backTarget("LIST", true, true, true) + "/" + LiftFlow.backTarget("LOG", true, false, true));
        out("ui.joined", LiftFlow.joined("0.4 km", "512 steps") + "/" + LiftFlow.joined("84 kcal", "") + "/" + LiftFlow.joined("", "5 steps"));
        // THE BUILD-UP (his gym report, 1 Dec 2026: "deadlifts went straight to my working sets on the watch"). Trap Bar
        // Deadlift 3 x 6 @ 95 kg, rest 2:30, built up 40 x 8, 60 x 5, 80 x 3, then 2:00 before Set 1 (warmup-rest.ts).
        {
            done.clear(); skipped.clear(); chosen = null; now = null; warm.clear(); warmSkip.clear();
            TodayStore.Exercise dl = ex("dl", "Trap Bar Deadlift", 3, "6", "95 kg", 150);
            dl.warmReps = new int[] { 8, 5, 3 }; dl.warmKg = new double[] { 40, 60, 80 }; dl.warmRest = 120; dl.kg = 95;
            TodayStore.Exercise curl = ex("c", "Curl", 2, "12", "", 0);
            List<TodayStore.Exercise> day = Arrays.asList(dl, curl);
            StringBuilder seen = new StringBuilder();
            // Each screen in turn, as MainActivity draws it: a build-up row while one is due, else the working set.
            for (int step = 0; step < 6; step++) {
                TodayStore.Exercise x = LiftFlow.next(day, st);
                if (x == null) break;
                if (LiftFlow.onWarmup(x, st)) {
                    int n = LiftFlow.warmupNumber(x, st);
                    seen.append(LiftFlow.warmupOf(n, x.warmReps.length)).append(' ').append(LiftFlow.kgText(LiftFlow.warmupKg(x, n)))
                        .append('x').append(LiftFlow.warmupReps(x, n)).append(" [").append(LiftFlow.warmupLogLabel(x, st)).append("] rest=")
                        .append(LiftFlow.restAfterWarmupMs(x, st)).append(';');
                    warm.add(x.id + ":" + n);
                } else {
                    seen.append(LiftFlow.setOf(st.done(x) + 1, x.sets)).append(';');
                    done.put(x.id, st.done(x) + 1);
                }
            }
            out("wu.walk", seen.toString());
            // Warm-ups are never sets: three logged, no working set counted.
            done.clear(); warm.clear(); warm.add("dl:1"); warm.add("dl:2"); warm.add("dl:3");
            out("wu.notCounted", st.done(dl) + "," + LiftFlow.onWarmup(dl, st) + "," + LiftFlow.setOf(st.done(dl) + 1, dl.sets));
            // The phone logged one already: the watch opens on the second.
            warm.clear(); warm.add("dl:1");
            out("wu.phoneAhead", LiftFlow.warmupNumber(dl, st) + "," + LiftFlow.warmupsLeft(dl, st) + "," + LiftFlow.logAllLabel(LiftFlow.warmupsLeft(dl, st)));
            // Set 1 logged first (on the phone, warm-ups still open): the build-up is behind him, never shown again.
            warm.clear(); done.put("dl", 1);
            out("wu.afterWork", LiftFlow.onWarmup(dl, st) + "," + LiftFlow.warmupsLeft(dl, st));
            // "Skip warm-ups": straight to Set 1, nothing logged.
            done.clear(); warmSkip.add("dl");
            out("wu.skipped", LiftFlow.onWarmup(dl, st) + "," + warm.size() + "," + LiftFlow.SKIP_WARMUPS);
            warmSkip.clear();
            out("wu.logAll", LiftFlow.logAllLabel(3) + "|" + LiftFlow.logAllLabel(2) + "|" + LiftFlow.logAllLabel(1));
            out("wu.then", LiftFlow.warmupThen(dl, 95) + "|" + LiftFlow.warmupThen(dl, -1));
            out("wu.none", LiftFlow.onWarmup(curl, st) + "," + LiftFlow.warmupsLeft(curl, st));
            TodayStore.Exercise bw = ex("pu", "Pull-Ups", 3, "6", "BW", 90);
            bw.warmReps = new int[] { 3 }; bw.warmKg = new double[] { Double.NaN };
            out("wu.bodyweight", LiftFlow.warmupKg(bw, 1) + "," + LiftFlow.warmupReps(bw, 1) + "," + LiftFlow.warmupOf(1, 1) + "," + LiftFlow.warmupLogLabel(bw, st));
            // BY NUMBER (the lead's review S1): Warm-up 2 ticked alone on the phone leaves 1 and 3 open, in that order.
            warm.clear(); done.clear();
            dl.warmN = new int[] { 1, 2, 3 }; dl.warmSaved = new boolean[] { false, true, false };
            int[] open = LiftFlow.openWarmupNumbers(dl, st);
            out("wu.outOfOrder", LiftFlow.warmupNumber(dl, st) + "," + LiftFlow.warmupsLeft(dl, st) + "," + open.length + ":" + (open.length > 1 ? open[0] + "+" + open[1] : "")
                + "," + LiftFlow.warmupKg(dl, 3) + "," + LiftFlow.upNextSet(dl, st));
            // ...and the last open row (Warm-up 3, with Warm-up 2 already saved) is the one followed by the rest.
            warm.add("dl:1");
            out("wu.lastOpen", LiftFlow.warmupNumber(dl, st) + "," + LiftFlow.restAfterWarmupMs(dl, st) + "," + LiftFlow.warmupLogLabel(dl, st));
            // A HAND-ADDED ROW (number 4, no weight typed) on a loaded lift: "Weight by feel", never "Bodyweight" (S3).
            warm.clear();
            dl.warmN = new int[] { 1, 2, 3, 4 }; dl.warmSaved = new boolean[] { true, true, true, false };
            dl.warmReps = new int[] { 8, 5, 3, 3 }; dl.warmKg = new double[] { 40, 60, 80, Double.NaN };
            out("wu.added", LiftFlow.warmupNumber(dl, st) + "," + LiftFlow.warmupByFeel(dl, 4) + "," + LiftFlow.upNextLoad(dl, st, 95, 6) + "," + LiftFlow.warmupByFeel(bw, 1));
            // ...sent with no weight (the lead's review N3): the watch moves past it, never counting it done.
            dl.warmN = new int[] { 1, 2, 3, 4 }; dl.warmSaved = new boolean[] { false, true, true, false };
            dl.warmReps = new int[] { 8, 5, 3, 3 }; dl.warmKg = new double[] { 40, 60, 80, Double.NaN };
            waiting.add("dl:4");
            out("wu.waiting", LiftFlow.warmupNumber(dl, st) + "," + LiftFlow.warmupsLeft(dl, st) + "," + LiftFlow.warmDoneAt(dl, st, 3) + "," + LiftFlow.warmDoneAt(dl, st, 1) + "," + LiftFlow.TYPE_WEIGHT_ON_PHONE);
            waiting.clear();
            dl.warmN = null; dl.warmSaved = null; dl.warmReps = new int[] { 8, 5, 3 }; dl.warmKg = new double[] { 40, 60, 80 };
            warm.clear(); done.clear();
            // WHAT COMES NEXT, DURING THE REST (his watch report, 1 Dec 2026). The phone's next set is 24 kg x 10 (nudged
            // up, reps copied) where the plan printed 22 per hand: the rest says the phone's numbers.
            TodayStore.Exercise lc = ex("lc", "Dumbbell Leg Curl", 3, "8-10", "22 kg per hand", 60);
            out("up.first", LiftFlow.upNextSet(lc, st) + " · " + LiftFlow.upNextLoad(lc, st, 24, 10));
            done.put("lc", 1);
            out("up.same", LiftFlow.upNextSet(lc, st) + " · " + LiftFlow.upNextLoad(lc, st, 24, 10));
            out("up.line", LiftFlow.upNextLine(lc, st, 24, 10));
            done.clear();
            out("up.warm", LiftFlow.upNextSet(dl, st) + " · " + LiftFlow.upNextLoad(dl, st, 95, 6));
            warm.add("dl:1"); warm.add("dl:2"); warm.add("dl:3");
            out("up.afterWarm", LiftFlow.upNextSet(dl, st) + " · " + LiftFlow.upNextLoad(dl, st, 95, 6));
            warm.clear();
            TodayStore.Exercise pu2 = ex("pu2", "Push-Up", 3, "12", "BW", 60);
            TodayStore.Exercise pl = ex("pl", "Plank", 2, "30s", "BW", 45);
            TodayStore.Exercise wd = ex("wd", "Weighted Dip", 3, "8", "BW + 10 kg", 90);
            TodayStore.Exercise wc = ex("wc", "Dumbbell Woodchop", 3, "10", "", 60); wc.byFeel = true;
            out("up.bodies", LiftFlow.upNextLoad(pu2, st, -1, 12) + "|" + LiftFlow.upNextLoad(pl, st, -1, 35) + "|" + LiftFlow.upNextLoad(wd, st, -1, 8)
                + "|" + LiftFlow.upNextLoad(wc, st, 0, 10) + "|" + LiftFlow.upNextLoad(wc, st, 12, 10));
            done.put("lc", 3);
            out("up.cap", LiftFlow.upNextSet(lc, st));
            done.clear();
        }
        // THE PHONE'S TIMER ON THE WATCH (his report, 1 Dec 2026). 8 x 20/10 with a 10 s get-ready, started at T.
        {
            long T = 1_800_000_000_000L;
            PhoneTimer.State pr = pt("round", true, T, 0, 8, 20, 10, 10, 0, false);
            out("pt.ready", view(pr, T + 5_000));
            out("pt.work", view(pr, T + 12_000));
            out("pt.rest", view(pr, T + 33_000));
            out("pt.round2", view(pr, T + 40_000));
            out("pt.over", view(pr, T + 10_000 + 8 * 20_000 + 7 * 10_000 + 1));
            PhoneTimer.State fin = pt("round", false, 0, 240_000, 8, 20, 10, 10, 0, false); fin.done = true;
            out("pt.done", view(fin, T));
            PhoneTimer.State paused = pt("round", false, 0, 33_000, 8, 20, 10, 10, 0, false);
            out("pt.paused", view(paused, T + 999_999));
            out("pt.carried", view(pt("round", true, T, 0, 5, 20, 10, 0, 3, false), T + 1_000));
            out("pt.emom", view(pt("round", true, T, 0, 10, 60, 0, 0, 0, true), T + 61_000));
            PhoneTimer.State cd = pt("countdown", true, T, 0, 0, 0, 0, 0, 0, false); cd.countdownMs = 30_000; cd.name = "Easy jog";
            out("pt.countdown", view(cd, T + 10_000) + "|" + view(cd, T + 31_000));
            PhoneTimer.State sw = pt("stopwatch", true, T, 0, 0, 0, 0, 0, 0, false);
            PhoneTimer.State lp = pt("lap", false, 0, 65_000, 0, 0, 0, 0, 0, false);
            out("pt.clock", view(sw, T + 75_000) + "|" + view(lp, T));
            // RESUMED (the lead's review N1): a stopwatch, a lap timer and a countdown carry on from what was banked; a
            // round re-anchors (the phone moves its start), so its banked time is not added again.
            out("pt.resumed", view(pt("stopwatch", true, T, 60_000, 0, 0, 0, 0, 0, false), T + 5_000) + "#" + view(pt("lap", true, T, 60_000, 0, 0, 0, 0, 0, false), T + 5_000)
                + "#" + (PhoneTimer.elapsed(pt("countdown", true, T, 120_000, 0, 0, 0, 0, 0, false), T + 10_000)) + "#" + PhoneTimer.elapsed(pt("round", true, T, 33_000, 8, 20, 10, 10, 0, false), T + 5_000));
            PhoneTimer.State cdr = pt("countdown", true, T, 120_000, 0, 0, 0, 0, 0, false); cdr.countdownMs = 300_000;
            out("pt.cdResumed", view(cdr, T + 10_000));
            // DELAY AND CLOCK DIFFERENCE, FED SEPARATELY (the lead's review N4): a stopwatch started at T on the phone.
            // A note delivered 20 s late on an equal clock: 30 s on, the watch reads the phone's 30 s, not 10 s.
            PhoneTimer.State late = pt("stopwatch", true, T, 0, 0, 0, 0, 0, 0, false); late.sentAt = T;
            // A watch clock 2 s behind the phone, the note on time: the watch reads 28 s, out by the difference only.
            PhoneTimer.State skew = pt("stopwatch", true, T, 0, 0, 0, 0, 0, 0, false); skew.sentAt = T;
            out("pt.delay", PhoneTimer.elapsed(late, T + 30_000) + "," + PhoneTimer.elapsed(skew, T + 30_000 - 2_000));
            // WHEN IT MAY TAKE THE SCREEN (N2): changed since last shown; a finished one only in the minute it REALLY
            // finished (its own end), never because the phone re-sent it an hour later with a fresh send time.
            PhoneTimer.State fresh = pt("round", true, T, 0, 8, 20, 10, 10, 0, false); fresh.sentAt = T;
            PhoneTimer.State oldDone = pt("round", false, 0, 240_000, 8, 20, 10, 10, 0, false); oldDone.done = true; oldDone.endedAt = T + 240_000; oldDone.sentAt = T + 3_600_000;
            PhoneTimer.State ranOut = pt("round", true, T, 0, 8, 20, 10, 10, 0, false); ranOut.sentAt = T + 3_600_000;
            out("pt.autoShow", PhoneTimer.autoShow(fresh, T + 1_000, "") + "," + PhoneTimer.autoShow(fresh, T + 1_000, PhoneTimer.key(fresh)) + "," + PhoneTimer.autoShow(oldDone, T + 270_000, "")
                + "," + PhoneTimer.autoShow(oldDone, T + 3_601_000, "") + "," + PhoneTimer.autoShow(ranOut, T + 270_000, "") + "," + PhoneTimer.autoShow(ranOut, T + 3_601_000, "") + "," + PhoneTimer.planMs(fresh));
            // TODAY'S, FROM THE TIMER ITSELF (N2): midnight UTC at M. A round started at 23:58 is still shown at 00:01; a timer
            // paused yesterday morning and re-sent just now is not; one paused today is; one with no times at all is not.
            java.util.TimeZone utc = java.util.TimeZone.getTimeZone("UTC");
            long M = 1_764_806_400_000L;
            PhoneTimer.State night = pt("round", true, M - 120_000, 0, 8, 20, 10, 10, 0, false); night.sentAt = M - 120_000;
            PhoneTimer.State yest = pt("stopwatch", false, 0, 65_000, 0, 0, 0, 0, 0, false); yest.changedAt = M - 14 * 3_600_000L; yest.sentAt = M + 9 * 3_600_000L;
            PhoneTimer.State today = pt("stopwatch", false, 0, 65_000, 0, 0, 0, 0, 0, false); today.changedAt = M + 8 * 3_600_000L; today.sentAt = M + 9 * 3_600_000L;
            // S2: paused at 23:00 yesterday and re-sent at 00:30: within three hours, but paused, so it stays away.
            PhoneTimer.State lateNight = pt("stopwatch", false, 0, 65_000, 0, 0, 0, 0, 0, false); lateNight.changedAt = M - 3_600_000L; lateNight.sentAt = M + 1_800_000L;
            out("pt.freshPaused", String.valueOf(PhoneTimer.fresh(lateNight, M + 1_800_000L, utc)));
            out("pt.fresh", PhoneTimer.fresh(night, M + 60_000, utc) + "," + PhoneTimer.fresh(yest, M + 9 * 3_600_000L, utc) + "," + PhoneTimer.fresh(today, M + 9 * 3_600_000L, utc)
                + "," + PhoneTimer.fresh(new PhoneTimer.State(), M, utc) + "," + PhoneTimer.sameDay(M - 1_000, M + 1_000, utc));
            // AIMED AT ONE TIMER (W1), and WHETHER A START WAS ANSWERED (W2).
            PhoneTimer.State cdNew = pt("countdown", true, T + 1_500, 0, 0, 0, 0, 0, 0, false); cdNew.countdownMs = 300_000;
            PhoneTimer.State saidLate = new PhoneTimer.State(); saidLate.said = "too late"; saidLate.saidAt = T + 1_000;
            PhoneTimer.State saidOld = new PhoneTimer.State(); saidOld.said = "old"; saidOld.saidAt = T - 60_000;
            out("pt.target", PhoneTimer.target(pt("round", true, T, 0, 8, 20, 10, 10, 0, false)) + "," + PhoneTimer.target(pt("stopwatch", false, 0, 65_000, 0, 0, 0, 0, 0, false)));
            out("pt.answered", PhoneTimer.startAnswered(cdNew, "off", "countdown", T) + "," + PhoneTimer.startAnswered(new PhoneTimer.State(), "off", "countdown", T)
                + "," + PhoneTimer.startAnswered(saidLate, "off", "countdown", T) + "," + PhoneTimer.startAnswered(saidOld, "off", "countdown", T)
                + "," + PhoneTimer.startAnswered(pt("stopwatch", true, T + 1_500, 0, 0, 0, 0, 0, 0, false), "off", "countdown", T)
                + "," + PhoneTimer.startAnswered(cdNew, PhoneTimer.key(cdNew), "countdown", T));
            // STARTED AND STOPPED FROM THE WATCH (his words, 3 Dec 2026): the controls each state offers.
            PhoneTimer.State lpRun = pt("lap", true, T, 0, 0, 0, 0, 0, 0, false);
            // END AND LOG (11 Dec 2026): paused 5 s into round 1 (nothing done) offers no End and log.
            PhoneTimer.State pausedR1 = pt("round", false, 0, 15_000, 8, 20, 10, 10, 0, false);
            out("pt.endEarly", String.join(",", PhoneTimer.controls(pausedR1, PhoneTimer.at(pausedR1, T))) + "|" + PhoneTimer.commandOf("End and log"));
            out("pt.controls", String.join(",", PhoneTimer.controls(pr, PhoneTimer.at(pr, T + 12_000))) + "|" + String.join(",", PhoneTimer.controls(paused, PhoneTimer.at(paused, T)))
                + "|" + String.join(",", PhoneTimer.controls(fin, PhoneTimer.at(fin, T))) + "|" + String.join(",", PhoneTimer.controls(lpRun, PhoneTimer.at(lpRun, T + 5_000)))
                + "|" + PhoneTimer.commandOf("Resume") + "," + PhoneTimer.minutesLabel(5));
            PhoneTimer.State lpRun0 = pt("lap", true, T, 0, 0, 0, 0, 0, 0, false);
            // W-B, THE FULL-COLOUR ROUND TIMER: over the time, beside it, what's next, locked while running.
            StringBuilder wb = new StringBuilder();
            long[] at = { T + 5_000, T + 12_000, T + 33_000, T + 10_000 + 7 * 30_000 + 1_000 };
            for (long m : at) { PhoneTimer.View vv = PhoneTimer.at(pr, m); wb.append(PhoneTimer.headline(pr, vv)).append('/').append(PhoneTimer.phaseWord(vv)).append('/').append(PhoneTimer.next(pr, vv)).append('/').append(PhoneTimer.locked(pr, vv)).append('#'); }
            PhoneTimer.View fv = PhoneTimer.at(fin, T);
            wb.append(PhoneTimer.headline(fin, fv)).append('/').append(PhoneTimer.phaseWord(fv)).append('/').append(PhoneTimer.next(fin, fv)).append('/').append(PhoneTimer.locked(fin, fv)).append('#');
            PhoneTimer.View pv = PhoneTimer.at(paused, T);
            wb.append(PhoneTimer.next(paused, pv)).append('/').append(PhoneTimer.locked(paused, pv)).append('#');
            PhoneTimer.State em = pt("round", true, T, 0, 10, 60, 0, 0, 0, true);
            wb.append(PhoneTimer.headline(em, PhoneTimer.at(em, T + 61_000))).append('/').append(PhoneTimer.next(em, PhoneTimer.at(em, T + 61_000))).append('#').append(PhoneTimer.commandOf("Log session"));
            PhoneTimer.State car = pt("round", true, T, 0, 5, 20, 10, 0, 3, false);
            wb.append('#').append(PhoneTimer.headline(car, PhoneTimer.at(car, T + 1_000)));
            out("pt.wb", wb.toString());
            // W-C 5: wake the watch only for a timer JUST started (by its own start), not seen, still running.
            PhoneTimer.State justNow = pt("countdown", true, T, 0, 0, 0, 0, 0, 0, false); justNow.countdownMs = 300_000; justNow.sentAt = T;
            PhoneTimer.State resent = pt("stopwatch", true, T, 0, 0, 0, 0, 0, 0, false); resent.sentAt = T + 600_000;
            PhoneTimer.State pausedNow = pt("countdown", false, 0, 60_000, 0, 0, 0, 0, 0, false); pausedNow.countdownMs = 300_000; pausedNow.changedAt = T;
            out("pt.wake", PhoneTimer.wake(justNow, T + 2_000, "") + "," + PhoneTimer.wake(justNow, T + 2_000, PhoneTimer.key(justNow)) + "," + PhoneTimer.wake(resent, T + 600_000, "")
                + "," + PhoneTimer.wake(pausedNow, T + 2_000, "") + "," + PhoneTimer.wake(justNow, T + 301_000, ""));
            // W-C 6: asked once every working set of a lift the phone asks about is done, in the phone's words.
            out("lf.effort", LiftFlow.asksEffort(true, 3, 3) + "," + LiftFlow.asksEffort(true, 2, 3) + "," + LiftFlow.asksEffort(false, 3, 3) + "," + LiftFlow.asksEffort(true, 0, 0)
                + "|" + LiftFlow.EFFORT_ASK + "|" + LiftFlow.effortLabel("easy") + "/" + LiftFlow.effortLabel("right") + "/" + LiftFlow.effortLabel("hard") + "|" + String.join(",", LiftFlow.EFFORTS));
            // W-C 7: recovery since the set, shown and never judged.
            out("lf.recovery", LiftFlow.recovery(152, 130, 30_000) + "|" + LiftFlow.recovery(150, 154, 30_000) + "|" + LiftFlow.recovery(140, 140, 30_000) + "|" + LiftFlow.recovery(152, 130, 5_000)
                + "|" + LiftFlow.recovery(0, 130, 30_000) + "|" + LiftFlow.recovery(152, 0, 30_000));
            // W-C 8: the timer in ambient, never a count that would stand still.
            java.util.TimeZone utcA = java.util.TimeZone.getTimeZone("UTC");
            out("pt.ambient", String.join("/", PhoneTimer.ambient(pr, T + 12_000, utcA)) + "#" + String.join("/", PhoneTimer.ambient(paused, T, utcA)) + "#" + String.join("/", PhoneTimer.ambient(fin, T, utcA))
                + "#" + String.join("/", PhoneTimer.ambient(sw, T + 75_000, utcA)) + "#" + String.join("/", PhoneTimer.ambient(new PhoneTimer.State(), T, utcA)));
            // M1, THE WATCH'S END OF A LATE FLUSH: a timer command tapped 11 s ago by the watch's clock is not sent; 9 s is.
            long F = 1_800_000_000_000L;
            out("m1.flush", Protocol.staleTimerCmd(q("{'type':'timer-cmd','cmd':'start','kind':'round','key':'tabata','at':" + (F - 11_000) + "}"), F)
                + "," + Protocol.staleTimerCmd(q("{'type':'timer-cmd','cmd':'pause','at':" + (F - 9_000) + "}"), F)
                + "," + Protocol.staleTimerCmd(q("{'type':'timer-cmd','cmd':'start','at':" + (F - 20L * 60_000) + ",'account':'ab'}"), F)
                + "," + Protocol.staleTimerCmd(q("{'type':'set','at':" + (F - 3_600_000) + "}"), F)
                + "," + Protocol.staleTimerCmd(q("{'type':'timer-ask','at':" + (F - 3_600_000) + "}"), F)
                + "," + Protocol.staleTimerCmd(q("{'type':'timer-cmd','cmd':'start'}"), F));
            // FOLLOW-UPS a-c: the watch's answer not yet the phone's; a dropped Start or control in its own words; an early "done".
            PhoneTimer.State doneNow = pt("countdown", false, 0, 300_000, 0, 0, 0, 0, 0, false); doneNow.countdownMs = 300_000; doneNow.done = true;
            PhoneTimer.State resetNow = new PhoneTimer.State();
            PhoneTimer.State pausedMid = pt("countdown", false, 0, 120_000, 0, 0, 0, 0, 0, false); pausedMid.countdownMs = 300_000;
            out("fu.abc", LiftFlow.effortStatus("easy", "") + "|" + LiftFlow.effortStatus("easy", "easy") + "|" + LiftFlow.effortStatus("", "right")
                + "|" + Protocol.isTimerStart(q("{'type':'timer-cmd','cmd':'start'}")) + "," + Protocol.isTimerStart(q("{'type':'timer-cmd','cmd':'pause'}"))
                + "|" + PhoneTimer.endBuzzStillDue(doneNow, F + 2_000, F) + "," + PhoneTimer.endBuzzStillDue(doneNow, F + 5_000, F) + "," + PhoneTimer.endBuzzStillDue(resetNow, F + 1_000, F)
                + "," + PhoneTimer.endBuzzStillDue(pausedMid, F + 1_000, F) + "," + PhoneTimer.endBuzzStillDue(doneNow, F - 500, F));
            // M4: today's tile is asked again at local midnight (23:00 UTC: an hour and a second).
            out("m4.midnight", TileWords.msToMidnight(1_764_806_400_000L - 3_600_000L, java.util.TimeZone.getTimeZone("UTC")) + "," + TileWords.msToMidnight(1_764_806_400_000L, java.util.TimeZone.getTimeZone("UTC")));
            // S2: the app comes up for a START only, never a resume.
            PhoneTimer.State resumedSw = pt("stopwatch", true, T, 30_000, 0, 0, 0, 0, 0, false);
            PhoneTimer.State resumedRound = pt("round", true, T - 30_000, 0, 8, 20, 10, 0, 0, false); resumedRound.changedAt = T;
            PhoneTimer.State startedRound = pt("round", true, T, 0, 8, 20, 10, 10, 0, false); startedRound.changedAt = T;
            out("s2.wake", PhoneTimer.wake(resumedSw, T + 1_000, "") + "," + PhoneTimer.wake(resumedRound, T + 1_000, "") + "," + PhoneTimer.wake(startedRound, T + 1_000, ""));
            // S5: a typed 47.3 goes to the nearest grid value in the direction asked, never past it.
            out("s5.offgrid", LiftFlow.kgText(LiftFlow.stepKg(47.3, -1, 1)) + "," + LiftFlow.kgText(LiftFlow.stepKg(47.3, 1, 1)) + "," + LiftFlow.kgText(LiftFlow.stepKg(47.3, -1, LiftFlow.FINE_KG)));
            // W-C 4, THE TILES' WORDS.
            out("tile.today", String.join("|", TileWords.today("2026-12-03", "2026-12-03", "Push day", 6, null)) + "#" + String.join("|", TileWords.today("2026-12-03", "2026-12-03", "", 0, "Easy jog"))
                + "#" + String.join("|", TileWords.today("2026-12-03", "2026-12-03", "", 0, null)) + "#" + String.join("|", TileWords.today("2026-12-02", "2026-12-03", "Push day", 6, null))
                + "#" + String.join("|", TileWords.today("2026-12-03", "2026-12-03", "Pull", 1, null)));
            out("tile.timer", String.join("|", TileWords.timer(pr, T + 33_000)) + "#" + String.join("|", TileWords.timer(new PhoneTimer.State(), T)));
            // W-C 2: the button pauses or resumes, the bezel laps a running lap timer; neither does anything on a finished one.
            out("pt.hw", PhoneTimer.buttonCommand(pr, PhoneTimer.at(pr, T + 12_000)) + "," + PhoneTimer.buttonCommand(paused, PhoneTimer.at(paused, T)) + "," + PhoneTimer.buttonCommand(fin, PhoneTimer.at(fin, T))
                + "," + PhoneTimer.bezelCommand(lpRun0, PhoneTimer.at(lpRun0, T + 5_000)) + "," + PhoneTimer.bezelCommand(pr, PhoneTimer.at(pr, T + 12_000)) + "," + PhoneTimer.bezelCommand(lp, PhoneTimer.at(lp, T)));
            StringBuilder pbz = new StringBuilder();
            for (IntervalFlow.Buzz bb : PhoneTimer.buzzes(pt("round", true, T, 0, 3, 20, 10, 10, 0, false))) pbz.append(bb.atMs / 1000).append(bb.kind.charAt(0)).append(' ');
            out("pt.buzz", pbz.toString().trim());
            // W-C 1: what each feels like: round start and end a long triple, ten seconds left a sharp double, 3-2-1 one tick.
            StringBuilder pat = new StringBuilder();
            for (String k : new String[] { "work", "rest", "ten", "count", "end" }) { long[] q = IntervalFlow.pattern(k); pat.append(k).append('=').append(q.length / 2).append('x').append(q[1]).append(' '); }
            out("pt.patterns", pat.toString().trim());
            StringBuilder bz0 = new StringBuilder();
            for (IntervalFlow.Buzz bb : PhoneTimer.buzzes(pt("round", true, T, 0, 2, 30, 5, 0, 0, false))) bz0.append(bb.atMs / 1000).append(bb.kind.charAt(0)).append(' ');
            out("pt.buzzNoLead", bz0.toString().trim());
            StringBuilder bzc = new StringBuilder();
            for (IntervalFlow.Buzz bb : PhoneTimer.buzzes(cd)) bzc.append(bb.atMs / 1000).append(bb.kind.charAt(0)).append(' ');
            for (IntervalFlow.Buzz bb : PhoneTimer.buzzes(sw)) bzc.append("SW");
            out("pt.buzzOther", bzc.toString().trim());
            out("pt.keys", PhoneTimer.key(pr).equals(PhoneTimer.key(pt("round", true, T, 0, 8, 20, 10, 10, 0, false))) + "," + PhoneTimer.key(pr).equals(PhoneTimer.key(paused)) + "," + PhoneTimer.key(pr).equals(PhoneTimer.key(pt("round", true, T + 5, 0, 8, 20, 10, 10, 0, false))) + "," + PhoneTimer.live(new PhoneTimer.State()));
            out("pt.back", LiftFlow.backTarget("TIMER", true, false, false) + "/" + LiftFlow.backTarget("TIMER", false, false, false));
            // THE PHONE'S OWN ENGINE AND THIS ONE, MOMENT BY MOMENT: 5 x 40/20 with a 10 s get-ready; 6 x 30/0 (a continuous
            // run); 4 x 20/15 carried 2. Each line: phase, round, whole seconds left, every 1.5 s.
            for (int[] cf : new int[][] { { 5, 40, 20, 10, 0 }, { 6, 30, 0, 0, 0 }, { 4, 20, 15, 5, 2 } }) {
                StringBuilder cmp = new StringBuilder();
                PhoneTimer.State px = pt("round", true, T, 0, cf[0], cf[1], cf[2], cf[3], cf[4], false);
                for (long el = 0; el <= 360_000; el += 1_500) {
                    PhoneTimer.View v = PhoneTimer.at(px, T + el);
                    cmp.append(v.phase).append(',').append(v.round).append(',').append((v.ms + 999) / 1000).append(';');
                }
                out("pt.cmp." + cf[0] + "x" + cf[1] + "/" + cf[2] + "+" + cf[3] + "c" + cf[4], cmp.toString());
            }
        }
    }
    static String q(String singleQuoted) { return singleQuoted.replace('\\'', '"'); }
    static PhoneTimer.State pt(String kind, boolean running, long startedAt, long elapsed, int rounds, int work, int rest, int lead, int carried, boolean emom) {
        PhoneTimer.State s = new PhoneTimer.State();
        s.kind = kind; s.running = running; s.startedAt = startedAt; s.elapsedMs = elapsed; s.rounds = rounds; s.work = work; s.rest = rest; s.leadIn = lead; s.carried = carried; s.emom = emom;
        return s;
    }
    static String view(PhoneTimer.State s, long now) {
        PhoneTimer.View v = PhoneTimer.at(s, now);
        return PhoneTimer.kicker(s, v) + "|" + PhoneTimer.colour(v) + "|" + (v.ms + 999) / 1000 + "|" + PhoneTimer.line(s, v) + "|" + Math.round(PhoneTimer.filled(v) * 100);
    }
}
`)

let lines: string[] = []
try {
  const files = ['LiftFlow.java', 'IntervalFlow.java', 'PhoneTimer.java', 'ZoneClock.java', 'TileWords.java', 'Protocol.java', 'TodayStore.java', 'FlowCheck.java'].map(f => join(src, f))
  execFileSync('javac', ['-encoding', 'UTF-8', '-d', join(dir, 'out'), ...files], { stdio: 'pipe' })
  lines = execFileSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', join(dir, 'out'), 'uk.co.personaltrainerapp.wear.FlowCheck'], { encoding: 'utf8' }).trim().split(/\r?\n/)
} catch (e) {
  console.error(`  could not compile or run the watch's flow with the JDK: ${String((e as { stderr?: Buffer }).stderr ?? e).split("\n").filter(l => !/_OPTIONS/.test(l)).join("\n").slice(0, 1200)}`)
}
const got = Object.fromEntries(lines.map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)] }))
const is = (k: string, v: string) => got[k] === v

console.log('\n1. "Next exercise up is ..." and the one tap')
check('the session opens on its first exercise, as "next exercise up"', is('start.exercise', 'Bench Press') && is('start.kicker', 'NEXT EXERCISE UP'), got)
check('one tap logs the set and starts the plan\'s rest: "Log set · rest 2:00"', is('start.log', 'Log set · rest 2:00'))
check('"Next exercise" is offered while another exercise is still to come', is('start.nextExercise', 'true'))

console.log('\n1b. The build-up comes first (his gym report, 1 Dec 2026)')
check('a lift with a build-up shows each warm-up row, its own weight and reps, before Set 1; the short rest comes only after the last',
  is('wu.walk', 'WARM-UP 1 OF 3 40x8 [Log warm-up] rest=0;WARM-UP 2 OF 3 60x5 [Log warm-up] rest=0;WARM-UP 3 OF 3 80x3 [Log warm-up · rest 2:00] rest=120000;SET 1 OF 3;SET 2 OF 3;SET 3 OF 3;'), got['wu.walk'])
check('warm-ups never move "SET N OF M": three logged, still set 1 of 3, no working set counted', is('wu.notCounted', '0,false,SET 1 OF 3'), got['wu.notCounted'])
check('a warm-up logged on the phone is not shown again: the watch opens on warm-up 2, "Log all 2 warm-ups"', is('wu.phoneAhead', '2,2,Log all 2 warm-ups'), got['wu.phoneAhead'])
check('once a working set is logged the build-up never comes back (the phone\'s own rule)', is('wu.afterWork', 'false,0'), got['wu.afterWork'])
check('"Skip warm-ups" goes straight to Set 1 and logs nothing', is('wu.skipped', 'false,0,Skip warm-ups'), got['wu.skipped'])
check('"Log all N warm-ups" in the phone\'s words, only with two or more open', is('wu.logAll', 'Log all 3 warm-ups|Log all 2 warm-ups|'), got['wu.logAll'])
check('the row says what it builds toward', is('wu.then', 'Then set 1 of 3 · 95 kg|Then set 1 of 3'), got['wu.then'])
check('a lift with no build-up goes straight to its sets', is('wu.none', 'false,0'), got['wu.none'])
check('a bodyweight build-up row has reps and no weight, and no rest when nothing follows it', is('wu.bodyweight', '-1.0,3,WARM-UP 1 OF 1,Log warm-up'), got['wu.bodyweight'])

check('a warm-up ticked out of order on the phone: the watch opens on the first OPEN row by its number, and lists exactly the open rows (1 and 3)',
  is('wu.outOfOrder', '1,2,2:1+3,80.0,Warm-up 1 of 3'), got['wu.outOfOrder'])
check('...the last OPEN row (3, with 2 saved on the phone) is the one followed by the rest before Set 1',
  is('wu.lastOpen', '3,120000,Log warm-up · rest 2:00'), got['wu.lastOpen'])
check('a row added on the phone with no weight, on a loaded lift, reads "Weight by feel", never "Bodyweight"; a bodyweight lift\'s row is not by feel',
  is('wu.added', '4,true,Weight by feel × 3,false'), got['wu.added'])

check('a row sent with no weight (N3) is moved past with "Type its weight on your phone", and is NEVER counted done; a saved row is', is('wu.waiting', '1,1,false,true,Type its weight on your phone'), got['wu.waiting'])
console.log('\n1c. What comes next, during the rest (his watch report, 1 Dec 2026)')
check('the rest names the set, the weight with its unit and "per hand", and the reps: the phone\'s next set (24 x 10), never the plan\'s 22',
  is('up.first', 'Set 1 of 3 · 24 kg per hand × 10'), got['up.first'])
check('...the same lift again: "Set 2 of 3 · 24 kg per hand × 10"', is('up.same', 'Set 2 of 3 · 24 kg per hand × 10'), got['up.same'])
check('...the screen-off line carries the lift as well', is('up.line', 'Dumbbell Leg Curl · Set 2 of 3 · 24 kg per hand × 10'), got['up.line'])
check('...a build-up row next says so, with its own weight and reps', is('up.warm', 'Warm-up 1 of 3 · 40 kg × 8'), got['up.warm'])
check('...and after the build-up, Set 1 at the working numbers', is('up.afterWarm', 'Set 1 of 3 · 95 kg × 6'), got['up.afterWarm'])
check('...bodyweight, a hold, added weight and "by feel" each read right',
  is('up.bodies', 'Bodyweight × 12|Bodyweight × 35s|BW + 10 kg × 8|Weight by feel × 10|12 kg × 10'), got['up.bodies'])
check('...never a set past the last', is('up.cap', 'Set 3 of 3'), got['up.cap'])

console.log('\n2. The rest: "Next set" or "Next exercise"')
check('after set 1 the rest says what comes next and offers "Next set"', is('rest1.line', 'Then set 2 of 3 · Bench Press') && is('rest1.button', 'Next set'))
check('...and "Next exercise" to move on early', is('rest1.moveOn', 'true'))
check('set 2 is "next set", not a new exercise', is('set2.kicker', 'NEXT SET'))
check('after the last set of an exercise the rest names the next one, its sets, reps and weight', is('rest3.line', 'Next exercise up: Cable Row · 3 × 10 @ 60 kg') && is('rest3.button', 'Next exercise'))
check('...and offers no second "Next exercise" (the main button already is it)', is('rest3.moveOn', 'false'))
check('the next exercise opens on its first set', is('row1.exercise', 'Cable Row') && is('row1.kicker', 'NEXT EXERCISE UP'))

console.log('\n3. Moving on early')
check('"Next exercise" mid-exercise goes to the one after', is('afterMoveOn.exercise', 'Curl'))
check('...and the sets left behind are not counted as done (they stay open on the phone)', is('row.done', '1'))
check('the last exercise offers no "Next exercise"', is('afterMoveOn.nextExercise', 'false'))
check('an exercise with no rest says "Log set" alone', is('afterMoveOn.log', 'Log set'))
check('the session ends once every exercise is done or moved on from', is('end.exercise', 'none'))

console.log('\n4. The phone wins')
check('sets the phone already logged are skipped on the watch', is('phoneAhead.exercise', 'Cable Row'))
console.log('\n5. Any order ("All exercises")')
check('a picked exercise comes first, out of the plan\'s order', is('picked.exercise', 'Curl') && is('picked.kicker', 'NEXT EXERCISE UP'))
check('...and once it is done the plan\'s order resumes', is('pickedDone.exercise', 'Bench Press'))

console.log('\n6. Undo')
check('an undone set is held off the count until the phone has deleted it', is('undo.held', '2'))
check('THE COUNT IS THE PHONE\'S PLUS THE SETS STILL WAITING (23 Dec 2026): 2 saved and 1 on its way is 3; a set deleted on the phone is 2 again', is('undo.none', '3,2'))
check('never more than the sets prescribed, nor below none', is('undo.capped', '3,0'))

console.log('\n7. Reps and weight as done (his "Adjust reps and weight")')
check('the planned count is the TOP of a range, as the phone\'s box shows and saves it (his 11 Dec 2026)', is('reps.planned', '12'))
check('a rep step is one, never below one', is('reps.down', '7') && is('reps.floor', '1'))
check('a held exercise counts in seconds, stepped in fives', is('reps.timed', 'true,false,true') && is('reps.timedStep', '35'))
check('the count reads as words ("1 rep", "8 reps", a hold "35 s hold": his live session 4 Dec 2026)', is('reps.text', '1 rep|8 reps|35 s hold'), got['reps.text'])
check('the weight steps by the implement\'s notch (2.5 a bar, 2 a dumbbell), never below zero', is('kg.down', '97.5') && is('kg.dumbbell', '22') && is('kg.floor', '0'))
check('HIS REPORT: 14 kg goes to 15 with one + on a dumbbell (1 kg) and back; five bezel clicks take 90 to 91.25, shown as 91.25 exactly what is sent; a 2.5 step from 91.25 is 93.75 (no snapping back to the half)',
  is('kg.his', '15,14,91.25,91.25,93.75'), got['kg.his'])
check('the load keeps its words ("97.5 kg", "18 kg per hand")', is('kg.load', '97.5 kg|18 kg per hand'))

check('the set line prints the count alone ("8", "35 s")', is('count.text', '8|35 s'), got['count.text'])
check('the weight splits into the number he taps, its unit, and its other words ("single side", "per hand")',
  is('load.parts', '97.5,kg,|14,kg,single side|18,kg,per hand|40,kg,'), got['load.parts'])
  check('the watch is on the PHONE\'s exercise; his own pick still wins; a finished one falls back to the plan\'s order', got['now.lead'] === 'Chin-Ups|T-Bar Row|Prone Y-T Raises', got['now.lead'])
  check('the set line fits on one line: 26sp for "3 × 10 @ 40kg", smaller as it grows (his gym photo, "40kg" wrapped a letter a line)', got['line.sp'] === '26,22,18', got['line.sp'])

console.log('\n8. The rest')
check('+15s adds fifteen seconds', is('rest.plus', '75000'))
check('−15s never goes below zero, +15s never past ten minutes', is('rest.floor', '0') && is('rest.cap', '600000'))
check('a short buzz 10s before the end, on a rest of 30s or more only', is('rest.warn', '10000,0'))
console.log('\n9. A planned cardio session on the wrist (IntervalFlow)')
check('it opens on round 1 of work, the whole 3 minutes left, "WORK" and "Round 1 of 4"', is('iv.start', '1,true,180000,WORK|Round 1 of 4'))
check('20s into the rest: "REST", 40s left, and what comes next', is('iv.rest', '1,false,40000,REST|Next: round 2 of 4'))
check('a minute\'s rest later it is round 2 of work', is('iv.round2', '2,true'))
check('the session is 4 × 3 min with three rests between (no rest after the last): 15 min', is('iv.total', '900000'))
check('...and it is done at 15 minutes, not a moment before', is('iv.done', 'true,false'))
check('a steady session counts its minutes down under its effort', is('iv.steady', 'true,1140000,EASY|20 min session'))
check('the buzzes: ten seconds left (t) in a work or rest of 20 s or more, rest at each round\'s end, 3-2-1 before work after a rest of 10s or more, work, and the end', is('iv.buzz', '50t 60r 80t 87c 88c 89c 90w 140t 150r 170t 177c 178c 179c 180w 230t 240e'), got['iv.buzz'])
check('...no countdown after a rest under 10s', is('iv.buzzShortRest', '20t 30r 35w 55t 65e'), got['iv.buzzShortRest'])
check('...and a steady session buzzes once, at its end', is('iv.buzzSteady', '1200e'))
check('times read as the app prints them (1:05, 1:02:03)', is('duration.65s', '1:05') && is('duration.1h', '1:02:03'))

console.log('\n9b. Zone time and the average stop while paused (his device test, 29 Nov 2026, B11)')
check('zone 1 counts the 34.5s before the pause and the 39s after it, never the 40s paused (73.5s, not about 2 min)', is('zc.z1', '73500'), got['zc.z1'])
check('readings taken while paused add no zone time', is('zc.z3', '0'), got['zc.z3'])
check('...none of them counts, the one delivered late after Resume included', is('zc.pausedCounted', '0'), got['zc.pausedCounted'])
check('the average and the highest leave the paused readings out (100 average, 100 highest, 75 readings)', is('zc.avgMax', '100,100,75'), got['zc.avgMax'])
check('...so the workout is mostly zone 1', is('zc.mostly', '1'))
check('a batch taken before Pause but delivered after it counts, up to the tap and no further (zone 1 to 33s, zone 2 33-34.5s)', is('zl.whilePaused', '33000,1500'), got['zl.whilePaused'])
check('...and after Resume nothing of the pause comes back, a straggler from before it included (72s, 1.5s, 0s, 75 readings)', is('zl.end', '72000,1500,0,75'), got['zl.end'])
check('ended while paused: counted to the tap, never to End; the pause is sent as one window ending at End', is('ze.endPaused', `34500,1,${1_700_000_000_000 + 200_000}`), got['ze.endPaused'])
check('a reading older than the latest counted is dropped (no zone, not the highest)', is('zo.older', 'false,0,100'), got['zo.older'])
check('a second Pause leaves the pause where it began, so a reading from inside it never counts', is('zc.latePaused', 'false'))
check('a zone running at the pause stops there, however long he stays paused', is('zc.heldWhilePaused', '20000,true'), got['zc.heldWhilePaused'])
check('...and nothing is carried across the pause once he resumes', is('zc.afterResume', '20000'), got['zc.afterResume'])
check('with no pause: each reading counts to the next, the last to the end, never more than 5 minutes', is('zc.noPause', '40000,310000'), got['zc.noPause'])
check('a new workout starts from nothing', is('zc.reset', '0,0'), got['zc.reset'])

console.log('\n9d. Signed out on the phone: the watch reads the phone\'s note, and nothing else wipes it')
check('the phone\'s own "signed out" note is read as one', is('so.phone', 'true'), got['so.phone'])
check('...spaced out too', is('so.spaced', 'true'))
check('a plan, a "false", or nothing never wipes the watch', is('so.others', 'false,false,false'), got['so.others'])

console.log('\n9c. Wrist down during cardio: the time moving under the clock (W14)')
check('whole minutes, an hour as "1 h 05 min", and a pause said', is('amb', '0 min/12 min/1 h 05 min/Paused · 3 min'), got['amb'])

console.log('\n10. The redesigned screens\' words (28 Nov 2026)')
check('a name is two lines, split before "&" or at the last space, and a long one shared evenly (23 Dec 2026: "Single-Arm Half-Kneeling Landmine" over "Press" was unreadable)', is('ui.title', 'Lower Body|& Core/Barbell|Squats/|Plank/Single-Arm Half-Kneeling|Landmine Press/Assisted Pull-Up|Machine'), got['ui.title'])
check('"3 sets × 9 reps", and a hold in seconds ("30 s")', is('ui.sets', '3 sets × 9 reps/1 set × 30 s'), got['ui.sets'])
check('the start screen\'s length is about each set\'s work and rest', is('ui.session', '~9 min · 2 exercises'), got['ui.session'])
check('"EXERCISE 2 OF 2" and "SET 2 OF 3"', is('ui.of', 'EXERCISE 2 OF 2/SET 2 OF 3'))
check('WA1: his workout beside the plan\'s session is named and counted on its own ("HOTEL WORKOUT · 2 OF 2"), the plan\'s lifts among the plan\'s; his workout alone reads as any session',
  is('ui.ofPart', 'HOTEL WORKOUT · 2 OF 2/EXERCISE 2 OF 2/EXERCISE 1 OF 2'))
check('the set before is shown from set 2 on, a hold in seconds and no weight', is('ui.previous', 'Set 1: 52.5 kg × 8//Set 1: × 30s'), got['ui.previous'])
check('the rest says the next set, the next exercise, or that it was the last', is('ui.rest', 'Next: set 2 of 3/Next: Plank/That was your last set'), got['ui.rest'])
check('the five zones are named his way (29 Nov 2026: one short word each, for the curved pill), and none without a zone', is('ui.zones', ';Recovery;Base;Tempo;Threshold;Peak;'), got['ui.zones'])
check('the done screen names the zone in its word, never "Zone 1" (his device check, 29 Nov 2026)', is('ui.zoneSummary', 'Recovery for 12 min/Threshold for 3 min//'), got['ui.zoneSummary'])
check('...and the watch\'s done screen draws that line', /LiftFlow\.zoneSummary\(zone, minutes\)/.test(readFileSync('android/wear/src/main/java/uk/co/personaltrainerapp/wear/MainActivity.java', 'utf8')) && !/"Zone " \+ zone/.test(readFileSync('android/wear/src/main/java/uk/co/personaltrainerapp/wear/MainActivity.java', 'utf8')))
check('the summary says sets, exercises and kilograms', is('ui.summary', '18 sets · 6 exercises/4,860 kg lifted'), got['ui.summary'])
check('each set opens on the plan\'s numbers until he decides otherwise (one named setting)', is('ui.carry', 'false'))
check('ending cardio takes a 1.5 s hold', is('ui.hold', '1500'))
check('steps are counted in words, and not shown for an activity that records none', is('ui.steps', '1,234 steps/1 step/0 steps/'), got['ui.steps'])
check('distance and steps join with a dot, either alone without one', is('ui.joined', '0.4 km · 512 steps/84 kcal/5 steps'), got['ui.joined'])


// 10. "CHOOSE BY FEEL" ON KIT THAT TAKES A WEIGHT (his watch report, 29 Nov 2026: a Dumbbell Woodchop had no way to set one)
check('a "by feel" weight shows "—" until he sets one, then the number; a planned weight is unchanged', is('feel.shown', '—/12/0/47.5'), got['feel.shown'])
check('...and its weight is sent only once he has set one (never the empty 0, even on a set back on the plan; the phone saves its own figure when it already holds his last weight)', is('feel.send', 'false/false/true/false/true/false/false'), got['feel.send'])
{
  const W = (f: string) => readFileSync(`android/wear/src/main/java/uk/co/personaltrainerapp/wear/${f}`, 'utf8')
  const store = W('TodayStore.java'), act = W('MainActivity.java')
  check('the watch reads "weighable" as a weight starting empty, never on a lift that has a number', /if \(x\.kg < 0 && e\.optBoolean\("weighable", false\)\) \{ x\.byFeel = true;[^}]*x\.kg = 0; \}/.test(store))
  check('...and a set sends the weight through sendsKg, with the lift\'s by-feel flag', /boolean sendKg = LiftFlow\.sendsKg\(x\.kg >= 0, x\.byFeel, x\.planOnly, kg, TodayStore\.plannedKg\(x\)\)/.test(W('SetLog.java')) && /if \(!SetLog\.set\(this, s, x, kg, reps\)\)/.test(act))
  check('...the set screen and the − / + screen draw it with kgShown', /load\[0\] = LiftFlow\.kgShown\(kg, x\.byFeel\)/.test(act) && /LiftFlow\.kgShown\(ekg, editing\.byFeel\)/.test(act))
  const { watchTodayPayload } = await import('../src/lib/watch-session')
  const row = (name: string, load: string | null) => ({ id: name, name, sets: 3, reps: '8', suggestedLoad: load, restSeconds: 60, done: 0 })
  const sent = JSON.parse(watchTodayPayload({ date: '2026-11-29', title: 'T', estimatedMax: null, rows: [row('Dumbbell Woodchop', 'Choose by feel'), row('Push-Up', 'BW'), row('Cable Woodchops', null), row('Dumbbell Woodchop', '~8kg'), row('Walking Lunges', 'BW'), row('Forearm Pronation-Supination', 'Choose by feel'), row('Calf Raises', 'Bodyweight'), row('Plank', null)] }) ?? '{}')
  const w = (sent.exercises ?? []).map((e: { name: string; weighable?: boolean; kg: number | null }) => `${e.name}:${e.weighable === true}:${e.kg}`).join('/')
  check('the phone marks a lift weighable by its own rule (isExternallyLoaded) and its own label: a lift listing bodyweight beside a dumbbell or machine that the phone labels bodyweight is never weighed (the lead\'s review)', w === 'Dumbbell Woodchop:true:null/Push-Up:false:null/Cable Woodchops:true:null/Dumbbell Woodchop:false:8/Walking Lunges:false:null/Forearm Pronation-Supination:true:null/Calf Raises:false:null/Plank:false:null', w)
}

// 11. BACK STEPS BACK A SCREEN (his watch report, 29 Nov 2026: Back did not go to the screen before)
check('every screen\'s Back: Home exits, the rest step back, an ended cardio stays, nothing ends a workout', is('back.lifting', 'HOME>exit;NEXT>HOME;LOG>NEXT;EDIT>LOG;REST>HOME;SUMMARY>HOME;LIST>LIFT;CARDIO_START>HOME;CARDIO>HOME;PAUSED>HOME;CARDIO_DONE>stay;EFFORT>CARDIO_DONE;SENT>HOME;'), got['back.lifting'])
check('...the cardio start is the home with no lifting; the list goes back to a running rest; a set already logged goes Home', is('back.cases', 'exit/REST/HOME'), got['back.cases'])
{
  const act = readFileSync('android/wear/src/main/java/uk/co/personaltrainerapp/wear/MainActivity.java', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  check('Back goes through the dispatcher (Android 16 never calls onBackPressed), registered at start', /getOnBackPressedDispatcher\(\)\.addCallback\(this, back\)/.test(act) && /handleOnBackPressed\(\) \{ stepBack\(\); \}/.test(act))
  check('...no onBackPressed override is left to look as if it works', !/public void onBackPressed\(\)/.test(act))
  check('...and the callback is off only where Back exits, set on every screen', /screen = next;[^}]*?refreshBack\(\);/.test(act))
  const step = act.slice(act.indexOf('private void stepBack()'), act.indexOf('private boolean hasLifting()'))
  check('...and no Back ends or discards a workout', step.length > 50 && !/endCardio|discard|WorkoutService\.end|rest\(this, 0/.test(step), step.slice(0, 80))
}


// 12. WHO IS SIGNED IN (the lead's review, 29 Nov 2026): the newer note wins, and "Saved" is never said for nothing
check('the watch reads the phone\'s signed-in and signed-out notes: the account, and when each was written', is('acct.parse', 'aaaa000000000001/100/null/200/null'), got['acct.parse'])
check('in order: signed in A, signed out, signed in B', is('acct.inOrder', 'aaaa000000000001/null/bbbb000000000002'), got['acct.inOrder'])
check('a switch whose sign-in arrives before the earlier sign-out keeps B signed in', is('acct.lateOut', 'bbbb000000000002'), got['acct.lateOut'])
check('...and a sign-in older than a sign-out already heard signs nobody in; a plan is not a note', is('acct.lateIn', 'null') && is('acct.junk', 'aaaa000000000001'), [got['acct.lateIn'], got['acct.junk']])
check('the watch says "Not saved · Sign in on your phone" when nobody is signed in, and "Saved" only when it is kept', is('saved', "Saved|It's logged on your phone./Not saved|Sign in on your phone."), got['saved'])
{
  const act = readFileSync('android/wear/src/main/java/uk/co/personaltrainerapp/wear/MainActivity.java', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  check('...the cardio end says what send() did, and the lift end what the account is', /sent = PhoneLink\.send\(this, e\);[\s\S]{0,260}showSaved\(sent, "It's logged on your phone\."\)/.test(act) && /showSaved\(PhoneLink\.signedIn\(this\), "Your sets are on your phone\."\)/.test(act) && /String\[\] words = LiftFlow\.savedWords\(savedSent, PhoneLink\.waiting\(this\), left, savedDetail\);/.test(act) && !/showSent\("Saved"/.test(act))
  check('Back is set again when a plan arrives (the cardio start stops being the home)', /a\.refreshBack\(\);/.test(act) && /private void refreshBack\(\) \{ back\.setEnabled\(!"exit"\.equals\(backTargetHere\(\)\)\); \}/.test(act))
}

// 13. THE PHONE'S TIMER ON THE WATCH (his report, 1 Dec 2026: "you can't see that timer on the watch ... green amber red
// and the rounds")
check('the get-ready: GET READY in the phone\'s get-ready colour, its seconds, round 1 next', is('pt.ready', 'GET READY|ready|5|Round 1 of 8|50'), got['pt.ready'])
check('work is WORK in mint (the phone\'s green), the time left, "Round 1 of 8"', is('pt.work', 'WORK|work|18|Round 1 of 8|10'), got['pt.work'])
check('rest is REST in amber, its time left', is('pt.rest', 'REST|rest|7|Round 1 of 8|30'), got['pt.rest'])
check('the next work round counts on', is('pt.round2', 'WORK|work|20|Round 2 of 8|0'), got['pt.round2'])
check('past the last work round (no rest after it) it is DONE, in red', is('pt.over', 'DONE|done|0|All 8 rounds done|100'), got['pt.over'])
check('...and a finished round the phone holds (its banked whole length) is DONE', is('pt.done', 'DONE|done|0|All 8 rounds done|100'), got['pt.done'])
check('paused (on the phone or the watch): held where it stopped, whatever the time, and it says so', is('pt.paused', 'REST|rest|7|Round 1 of 8 · paused|30'), got['pt.paused'])
check('rounds carried from a protocol switch are counted (round 4 of 8, as the phone says)', is('pt.carried', 'WORK|work|19|Round 4 of 8|5'), got['pt.carried'])
check('an EMOM counts minutes', is('pt.emom', 'WORK|work|59|Minute 2 of 10|2'), got['pt.emom'])
check('a countdown: TIMER, its time left, its name; DONE in red at zero', is('pt.countdown', 'TIMER|work|20|Easy jog|33|DONE|done|0|Easy jog|100'), got['pt.countdown'])
check('a stopwatch counts up; a paused lap timer says so', is('pt.clock', 'STOPWATCH|work|75||0|LAP TIMER|work|65|Paused|0'), got['pt.clock'])
check('RESUMED (N1): a stopwatch and a lap timer carry on from 1:00 (1:05 five seconds later), a countdown from what was banked; a round re-anchors and never adds it again',
  is('pt.resumed', 'STOPWATCH|work|65||0#LAP TIMER|work|65||0#130000#5000'), got['pt.resumed'])
check('...a 5:00 countdown paused at 3:00 left and resumed shows 2:50 ten seconds later, not 5:00', is('pt.cdResumed', 'TIMER|work|170||43'), got['pt.cdResumed'])
check('N4, DELAY AND CLOCK DIFFERENCE FED SEPARATELY: a note 20 s late on an equal clock reads the phone\'s 30 s (no 20 s error); a watch 2 s behind reads 28 s, out by the difference and no more',
  is('pt.delay', '30000,28000'), got['pt.delay'])
check('WHEN IT MAY TAKE THE SCREEN (N2): a new timer yes; the same one again no; a finished one in the minute it REALLY ended yes, an hour later no though the phone re-sent it just now; a round that ran out with the app closed the same; the plan is 240 s',
  is('pt.autoShow', 'true,false,true,false,true,false,240000'), got['pt.autoShow'])
check('TODAY\'S FROM THE TIMER ITSELF (N2): a round started 23:58 still shows at 00:01; paused yesterday and re-sent today, no; paused today, yes; no times, no',
  is('pt.fresh', 'true,false,true,false,false'), got['pt.fresh'])
check('S2: a timer PAUSED at 23:00 yesterday does not take the watch at 00:30 (the midnight grace is for a running one only)', is('pt.freshPaused', 'false'), got['pt.freshPaused'])
check('W1: a control names its timer by kind and anchor (the start while running, the banked time while stopped)', is('pt.target', 'round:r1800000000000,stopwatch:p65000'), got['pt.target'])
check('W2: a start is answered by a new running timer of that kind, or by the phone saying something after the tap; nothing back, an old remark, another kind or the same timer is not an answer',
  is('pt.answered', 'true,false,true,false,false,false'), got['pt.answered'])
check('controls from the watch: Pause and Reset while it runs, Resume, End and log and Reset paused with a round done (11 Dec 2026), a finished round Log session and Reset, Lap first on a running lap timer', is('pt.controls', 'Pause,Reset|Resume,End and log,Reset|Log session,Reset|Lap,Pause,Reset|resume,5 min'), got['pt.controls'])
check('End and log on the watch: not offered paused with no round done; it sends the phone\'s "log"', is('pt.endEarly', 'Resume,Reset|log'), got['pt.endEarly'])
check('rounds done when a planned session is ended early: the phone\'s rule (4 in the rest after round 4; 89 s of 180 does not count, 90 s does; none for a steady session; capped at the rounds)', is('iv.roundsDone', '4,4,5,0,0,5'), got['iv.roundsDone'])
check('W-B: ROUND n OF 8 over the time, the phase word beside it, one line on what is next (rest next, the next round when this hits zero, Last round), locked while it runs; done says ALL 8 ROUNDS and offers logging; paused unlocked; an EMOM counts minutes; rounds carried from a switch count (4 of 8); Log session sends "log"',
  is('pt.wb', 'ROUND 1 OF 8/READY/Round 1 starts when this hits zero/true#ROUND 1 OF 8/WORK/10s rest next/true#ROUND 1 OF 8/REST/Round 2 starts when this hits zero/true#ROUND 8 OF 8/WORK/Last round/true#ALL 8 ROUNDS/DONE/Log it on your phone, or reset/false#Paused/false#MINUTE 2 OF 10/Minute 3 starts when this hits zero#log#ROUND 4 OF 8'), got['pt.wb'])
check('the buzzes: 3-2-1 and work as the get-ready ends, then the planned flow\'s own (rest, 3-2-1 before work after a 10 s rest, the end)',
  is('pt.buzz', '7c 8c 9c 10w 20t 30r 37c 38c 39c 40w 50t 60r 67c 68c 69c 70w 80t 90e'), got['pt.buzz'])
check('M1, A LATE FLUSH: a timer command tapped over 10 s ago on the WATCH\'s clock is dropped before sending (one from 20 minutes ago never starts the phone\'s timer); under 10 s it goes; sets and the timer ask are never dropped; no tap time, dropped',
  is('m1.flush', 'true,false,true,false,false,true'), got['m1.flush'])
check('FOLLOW-UPS: the watch says "Not saved on your phone yet" while its answer is not the phone\'s; a dropped Start is told apart from a control; an early "done" still lets the end buzz play within 3 s, never for a reset or a pause',
  is('fu.abc', 'Not saved on your phone yet||' + '|true,false|2000,-1,-1,-1,-1'), got['fu.abc'])
check('M4: today\'s tile is asked again at local midnight', is('m4.midnight', '3601000,86401000'), got['m4.midnight'])
check('S2: the watch app comes up for a timer START only: never a resumed stopwatch or a resumed round; a round just started, yes', is('s2.wake', 'false,false,true'), got['s2.wake'])
check('S5: a typed 47.3 steps to the nearest quarter in the direction asked (47.25 down, 47.5 up), never skipping past it', is('s5.offgrid', '47.25,47.5,47.25'), got['s5.offgrid'])
check('W-C 8: the timer in ambient: what it is over the clock, and when the phase ENDS on the clock (a time, never a count that would stand still), Paused, Done, or a stopwatch Running; nothing for no timer',
  is('pt.ambient', 'WORK · ROUND 1 OF 8/Ends 08:00:30#REST · ROUND 1 OF 8/Paused#DONE/Done#STOPWATCH/Running#/'), got['pt.ambient'])
check('W-C 7: heart rate recovery in the rest, "−22 bpm since your set" (a rise as "+4", no change "±0"), from 10 s in, and nothing without a reading at the set\'s end or now; no word judges it',
  is('lf.recovery', '\u221222 bpm since your set|+4 bpm since your set|\u00b10 bpm since your set|||'), got['lf.recovery'])
check('W-C 6: "How did that feel?" once every working set of a lift the phone asks about is done (not before, not on a lift it does not ask about), with the phone\'s three answers',
  is('lf.effort', 'true,false,false,false|How did that feel?|Too easy/About right/Too hard|easy,right,hard'), got['lf.effort'])
check('W-C 5: the watch app is brought up for a timer the phone JUST started, not one already shown, a re-send ten minutes on, a pause, or one already over',
  is('pt.wake', 'true,false,false,false,false'), got['pt.wake'])
check('W-C 4: today\'s tile names the session and its exercises, a cardio day its session, a rest day as one, and a session from another day is never shown as today\'s',
  is('tile.today', 'TODAY|Push day|6 exercises · Tap to start#TODAY|Easy jog|Tap to start#TODAY|Rest day|Nothing planned#TODAY|Open the app on your phone|to send today\'s session#TODAY|Pull|1 exercise · Tap to start'), got['tile.today'])
check('...the timer tile shows the phone\'s timer as it stands, else offers to start one', is('tile.timer', 'REST|Phone timer|Round 1 of 8#TIMERS|Start a timer|Rounds, countdowns, stopwatch'), got['tile.timer'])
check('W-C 2: the button pauses a running timer and resumes a paused one, nothing on a finished one; the bezel takes a lap only on a RUNNING lap timer',
  is('pt.hw', 'pause,resume,null,lap,null,null'), got['pt.hw'])
check('W-C 1: a round starting or ending is a long triple (the session\'s end the longest), ten seconds left a sharp double, the 3-2-1 one short tick',
  is('pt.patterns', 'work=3x400 rest=3x400 ten=2x60 count=1x60 end=3x600'), got['pt.patterns'])
check('...with no get-ready nothing before round 1, and no 3-2-1 after a rest under 10 s', is('pt.buzzNoLead', '20t 30r 35w 55t 65e'), got['pt.buzzNoLead'])
check('...a countdown buzzes at its end, a stopwatch never', is('pt.buzzOther', '30e'), got['pt.buzzOther'])
check('a new start or a pause is a new anchor (so the buzzes are set again); the same note is not; nothing sent is nothing shown', is('pt.keys', 'true,false,false,false'), got['pt.keys'])
check('Back from the timer goes to the lift, or Home', is('pt.back', 'LIFT/HOME'), got['pt.back'])
{
  // ONE CLOCK: the phone's own engine (timer-engine.ts computeRoundState) and the watch's, at the same moments.
  const phaseOf = (st: ReturnType<typeof computeRoundState>) => st.isComplete ? 'done' : st.currentPhase === 'lead_in' ? 'ready' : st.currentPhase
  const cases: [string, { rounds: number; workSeconds: number; restSeconds: number; leadInSeconds: number; carried?: { rounds: number; seconds: number } }][] = [
    ['5x40/20+10c0', { rounds: 5, workSeconds: 40, restSeconds: 20, leadInSeconds: 10 }],
    ['6x30/0+0c0', { rounds: 6, workSeconds: 30, restSeconds: 0, leadInSeconds: 0 }],
    ['4x20/15+5c2', { rounds: 4, workSeconds: 20, restSeconds: 15, leadInSeconds: 5, carried: { rounds: 2, seconds: 70 } }],
  ]
  for (const [k, cfg] of cases) {
    let phone = ''
    for (let e = 0; e <= 360_000; e += 1_500) {
      const st = computeRoundState(cfg, new Date(0).toISOString(), e)
      const round = (cfg.carried?.rounds ?? 0) + (st.isComplete ? cfg.rounds : st.currentRound)
      phone += `${phaseOf(st)},${round},${Math.ceil((st.isComplete ? 0 : st.phaseRemainingMs) / 1000)};`
    }
    const watch = got[`pt.cmp.${k}`] ?? ''
    const firstOff = phone.split(';').findIndex((p, i) => p !== watch.split(';')[i])
    check(`the watch and the phone's engine agree at every moment (${k}: phase, round, seconds left, 241 moments)`, watch.length > 0 && watch === phone, { firstOff, phone: phone.split(';')[firstOff], watch: watch.split(';')[firstOff] })
  }
}


{
  // THE SAME HOLD ON BOTH (his live session 4 Dec 2026): the phone's row (hold-countdown.ts) and the watch agree.
  const { holdAt: phoneHold } = await import('../src/lib/hold-countdown')
  let phone = ''
  for (const [t, each] of [[40, false], [30, true], [1, false]] as const) {
    for (let ms = 0; ms <= 2 * (5 + t) * 1000 + 2000; ms += 700) {
      const h = phoneHold(ms, t, each)
      phone += `${h.phase === 'ready' ? 0 : h.phase === 'hold' ? 1 : 2},${h.side},${h.left},${h.held};`
    }
    phone += '|'
  }
  check('a hold runs the same on the watch and the phone at every moment (40 s, 30 s each side, 1 s: phase, side, seconds left, held)', !!got['hold.at'] && got['hold.at'] === phone,
    { at: (got['hold.at'] ?? '').split(';').findIndex((x, i) => x !== phone.split(';')[i]) })
  check('...a get-ready, the hold counting down, held = seconds reached; each side holds the shorter side', is('hold.at', phone) && phone.startsWith('0,1,5,0;0,1,5,0;0,1,4,0;') && phone.includes('1,1,40,0;') && phone.includes('2,1,0,40;') && /1,2,\d+,(\d+);/.test(phone))
}
check('a hold reads as seconds: "Start 40s each side", "Start 30s", "2 sets × 40-55 s each side", "3 sets × 30-45 s", "2 × 40-55 s", "× 40 s hold"',
  is('hold.words', 'Start 40s each side|Start 30s|2 sets × 40-55 s each side|3 sets × 30-45 s|2 × 40-55 s|× 40 s hold|true'), got['hold.words'])
{
  // STOP AT EVERY STATE, the phone's rule against the watch's (the lead's review M1).
  const { holdStop: phoneStop } = await import('../src/lib/hold-countdown')
  const phone = [...[2000, 20500, 46000, 50500, 60500, 92000].map(ms => phoneStop(ms, 40, true)), ...[2000, 20500, 46000].map(ms => phoneStop(ms, 40, false))].map(r => `${r.log}/${r.oneSide}`).join(' ')
  check('Stop at every state of a two-sided 40 s hold: get-ready nothing; side 1 mid, the switch and side 2\'s first second ask "one side" (15 s, 40 s, 40 s); side 2 mid logs the shorter side (10 s in, so 10 s); done 40; one-sided: nothing, 15, 40',
    is('hold.stop', '0/0 0/15 0/40 0/40 10/0 40/0 0/0 15/0 40/0') && got['hold.stop'] === phone, { watch: got['hold.stop'], phone })
}
check('the hold\'s seconds are the next set\'s count, the function the app uses: the plan\'s low end, or the phone\'s next set', is('hold.target', '40,45,30'), got['hold.target'])
check('a workout started at 23:30 in Sydney belongs to that day; 01:30 is the next (an End after midnight is dated by its start, in his zone)', is('hold.date', '2025-12-04,2025-12-05'), got['hold.date'])
check('...GET READY, SIDE 1 · HOLD, SWITCH SIDES, SIDE 2 · HOLD; HOLD alone for a two-sided one', is('hold.kicker', 'GET READY|SIDE 1 · HOLD|SWITCH SIDES|SIDE 2 · HOLD|HOLD'), got['hold.kicker'])
check('...a buzz as each hold starts and as the last ends (from the workout service, so with the screen off)', is('hold.buzz', '5000:0 50000:0 90000:1 5000:0 35000:1'), got['hold.buzz'])
check('THE SCREEN KEPT ON (4 Dec 2026): a rest, a hold and the phone\'s running timer until they end (-1); a timer paused or finished (23 Dec 2026), a set being logged or edited and live cardio for 2 min after the last touch or screen change; never Home, a list, setup, a summary, paused cardio, with no workout, or in ambient',
  is('keepOn', '-1,0,0,-1,0,-1,120000,120000,1000,0,120000,90000,0,120000,0,0,0,0,0,0,0,0,'), got['keepOn'])
check('a swap or removal on the phone: an exercise is still on the watch\'s day only by the same id and name', is('onDay', 'true,false,false,false,false'), got['onDay'])
console.log('\n11. The round timer setup screen (his chosen design, 4 Dec 2026, "this is better")')
{
  // RoundSetup.java is the screen's rules AND its drawing (to a Pen). Run with the JDK; the drawing goes to an SVG pen,
  // which is also the preview committed beside his design (npm run preview:watch-setup).
  const style = readFileSync(`android/wear/src/main/java/${PKG}/WatchStyle.java`, 'utf8')
  const hex = (n: string) => /^#[0-9A-F]{6}$/i.test(new RegExp(`${n} = Color\\.parseColor\\("(#[0-9A-Fa-f]{6})"\\)`).exec(style)?.[1] ?? '') ? new RegExp(`${n} = Color\\.parseColor\\("(#[0-9A-Fa-f]{6})"\\)`).exec(style)![1] : '#FF00FF'
  copyFileSync(`android/wear/src/main/java/${PKG}/RoundSetup.java`, join(src, 'RoundSetup.java'))
  writeFileSync(join(src, 'SetupCheck.java'), `package uk.co.personaltrainerapp.wear;
import java.util.*;
public final class SetupCheck {
    static void out(String k, Object v) { System.out.println("su." + k + "=" + v); }
    static int rgb(String h) { return 0xFF000000 | Integer.parseInt(h.substring(1), 16); }
    static int mix(int a, int b, float t) { int r = 0xFF000000; for (int sh = 16; sh >= 0; sh -= 8) { int x = (a >> sh) & 255, y = (b >> sh) & 255; r |= Math.round(x + (y - x) * t) << sh; } return r; }
    static String css(int c) { return String.format("rgba(%d,%d,%d,%.3f)", (c >> 16) & 255, (c >> 8) & 255, c & 255, ((c >>> 24) & 255) / 255f); }
    static final RoundSetup.Palette P = new RoundSetup.Palette();
    static {
        P.bg = rgb("${hex('BG')}"); P.card = rgb("${hex('CARD')}"); P.border = rgb("${hex('BORDER')}"); P.fg = rgb("${hex('FG')}");
        P.label = rgb("${hex('LABEL')}"); P.num = rgb("${hex('NUM')}"); P.mint = rgb("${hex('MINT')}"); P.onMint = rgb("${hex('ON_MINT')}");
        P.violet = rgb("${hex('VIOLET')}"); P.warn = rgb("${hex('WARN')}"); P.mintDim = mix(P.onMint, P.mint, 0.15f); P.glow = (P.mint & 0xFFFFFF) | (46 << 24);
    }
    /** Draws to SVG, and keeps what was drawn for the checks. */
    static final class Svg implements RoundSetup.Pen {
        final StringBuilder b = new StringBuilder();
        final List<String> rects = new ArrayList<>();
        final List<String> texts = new ArrayList<>();
        final List<Float> arcs = new ArrayList<>();
        String paint(int f, int s, float w) { return "fill=\\"" + (f == 0 ? "none" : css(f)) + "\\" stroke=\\"" + (s == 0 ? "none" : css(s)) + "\\" stroke-width=\\"" + w + "\\""; }
        public void circle(float cx, float cy, float r, int f, int s, float w) { b.append("<circle cx=\\"" + cx + "\\" cy=\\"" + cy + "\\" r=\\"" + r + "\\" " + paint(f, s, w) + "/>\\n"); }
        public void roundRect(float l, float t, float r, float bt, float rad, int f, int s, float w) {
            rects.add(Math.round((l + r) / 2) + ":" + Math.round(bt - t) + ":" + (s == P.mint ? "mint" : s == 0 ? "none" : "border") + ":" + (f == P.mint ? "mint" : f == P.warn ? "warn" : f == P.violet ? "violet" : f == P.mintDim ? "dim" : "card"));
            b.append("<rect x=\\"" + l + "\\" y=\\"" + t + "\\" width=\\"" + (r - l) + "\\" height=\\"" + (bt - t) + "\\" rx=\\"" + rad + "\\" " + paint(f, s, w) + "/>\\n");
        }
        public void line(float x1, float y1, float x2, float y2, float w, int c) { b.append("<line x1=\\"" + x1 + "\\" y1=\\"" + y1 + "\\" x2=\\"" + x2 + "\\" y2=\\"" + y2 + "\\" stroke=\\"" + css(c) + "\\" stroke-width=\\"" + w + "\\" stroke-linecap=\\"round\\"/>\\n"); }
        public void arc(float cx, float cy, float r, float st, float sw, float w, int c) {
            if (c == P.mint) arcs.add(sw);
            double a0 = Math.toRadians(st), a1 = Math.toRadians(st + sw);
            b.append("<path d=\\"M" + (cx + r * Math.cos(a0)) + " " + (cy + r * Math.sin(a0)) + " A" + r + " " + r + " 0 " + (sw > 180 ? 1 : 0) + " 1 " + (cx + r * Math.cos(a1)) + " " + (cy + r * Math.sin(a1)) + "\\" fill=\\"none\\" stroke=\\"" + css(c) + "\\" stroke-width=\\"" + w + "\\" stroke-linecap=\\"round\\"/>\\n");
        }
        public void shape(float[] xy, float corner, int f) {
            StringBuilder p = new StringBuilder();
            for (int i = 0; i < xy.length; i += 2) p.append(xy[i]).append(',').append(xy[i + 1]).append(' ');
            b.append("<polygon points=\\"" + p + "\\" fill=\\"" + css(f) + "\\" stroke=\\"" + css(f) + "\\" stroke-width=\\"" + corner + "\\" stroke-linejoin=\\"round\\"/>\\n");
        }
        public void text(String[] runs, int[] colors, int[] weights, float cx, float y, float size, float spacing) {
            texts.add(String.join("", runs));
            b.append("<text x=\\"" + cx + "\\" y=\\"" + y + "\\" font-size=\\"" + size + "\\" letter-spacing=\\"" + (spacing * size) + "\\" text-anchor=\\"middle\\">");
            for (int i = 0; i < runs.length; i++) b.append("<tspan fill=\\"" + css(colors[i]) + "\\" font-weight=\\"" + (weights[i] == 2 ? 700 : weights[i] == 1 ? 600 : 500) + "\\">" + runs[i] + "</tspan>");
            b.append("</text>\\n");
        }
    }
    static String walk(int which, int from, int dir) {
        RoundSetup s = new RoundSetup(); s.select(which); s.set(which, from);
        StringBuilder b = new StringBuilder().append(s.value(which));
        for (int i = 0; i < 80; i++) { if (!s.step(dir)) break; b.append(',').append(s.value(which)); }
        return b.toString();
    }
    static String bar(RoundSetup s, int lead) {
        StringBuilder b = new StringBuilder();
        for (float[] g : s.bar(lead)) b.append((int) g[0]);
        return b.toString();
    }
    /** The bezel as the watch runs it: RoundSetupView.turn hands each detent to step(dir). */
    static void bezel(RoundSetup s, int detents) { for (int i = 0; i < Math.abs(detents); i++) s.step(Integer.signum(detents)); }
    public static void main(String[] a) throws Exception {
        out("upWork", walk(RoundSetup.WORK, 10, 1));
        out("downRest", walk(RoundSetup.REST, 120, -1));
        out("rounds", walk(RoundSetup.ROUNDS, 48, 1) + "|" + walk(RoundSetup.ROUNDS, 2, -1));
        RoundSetup e = new RoundSetup(); e.select(RoundSetup.WORK);
        e.set(RoundSetup.WORK, 25); e.step(1); String b1 = "" + e.work; e.set(RoundSetup.WORK, 25); e.step(-1); b1 += "," + e.work;
        e.select(RoundSetup.REST); e.set(RoundSetup.REST, 40); e.step(1); b1 += "," + e.rest;
        out("offList", b1);
        RoundSetup o1 = RoundSetup.of(30, 25, 40), o2 = RoundSetup.of(70, 900, 500), o3 = RoundSetup.of(0, 0, 0), o4 = RoundSetup.of(8, 20, 10), o5 = RoundSetup.of(3, 5, -3);
        out("of", o1.rounds + "/" + o1.work + "/" + o1.rest + " " + o2.rounds + "/" + o2.work + "/" + o2.rest + " " + o3.rounds + "/" + o3.work + "/" + o3.rest + " " + o4.rounds + "/" + o4.work + "/" + o4.rest + " " + o5.rounds + "/" + o5.work + "/" + o5.rest);
        RoundSetup em = RoundSetup.of(10, 60, 0), e2 = RoundSetup.of(10, 120, 0);
        String emo = em.emom() + ":" + em.word(RoundSetup.ROUNDS) + ":" + e2.word(RoundSetup.ROUNDS) + ":" + RoundSetup.of(3, 60, 15).word(RoundSetup.ROUNDS);
        em.select(RoundSetup.ROUNDS); emo += ":" + em.hint() + ":" + bar(em, 0) + ":" + em.totalSeconds();
        RoundSetup toZero = RoundSetup.of(5, 60, 5); toZero.select(RoundSetup.REST); toZero.step(-1); emo += ":" + toZero.emom() + toZero.word(RoundSetup.ROUNDS);
        out("emom", emo);
        RoundSetup d = RoundSetup.of(3, 180, 60);
        out("total", d.totalSeconds() + "," + RoundSetup.of(1, 45, 30).totalSeconds() + "," + RoundSetup.of(10, 60, 0).totalSeconds() + "," + RoundSetup.clock(d.totalSeconds()));
        out("summary", String.join("|", d.summary(10, 1)) + "#" + String.join("|", d.summary(0, 0)) + "#" + String.join("|", d.summary(-1, -1)) + "#" + String.join("|", d.summary(5, -1)));
        out("pill", d.selected + ":" + d.big() + ":" + d.hint());
        d.select(RoundSetup.REST); String p2 = d.big() + ":" + d.hint(); d.select(RoundSetup.ROUNDS); p2 += "/" + d.big() + ":" + d.hint() + ":" + d.pillValue(RoundSetup.WORK); d.select(9); p2 += "/" + d.selected;
        out("pillSelect", p2);
        RoundSetup t = RoundSetup.of(3, 180, 60); bezel(t, 3); String tb = "" + t.work; bezel(t, -2); tb += "," + t.work; bezel(t, -100); tb += "," + t.work; t.select(RoundSetup.REST); bezel(t, -100); tb += "," + t.rest + "," + t.work; t.select(RoundSetup.ROUNDS); bezel(t, 100); tb += "," + t.rounds;
        out("turn", tb);
        RoundSetup ar = RoundSetup.of(3, 180, 60);
        String arcs = String.format("%.3f", ar.arc());
        ar.set(RoundSetup.WORK, 10); arcs += "," + String.format("%.3f", ar.arc()); ar.set(RoundSetup.WORK, 300); arcs += "," + String.format("%.3f", ar.arc());
        ar.select(RoundSetup.ROUNDS); ar.set(RoundSetup.ROUNDS, 1); arcs += "," + String.format("%.3f", ar.arc()); ar.set(RoundSetup.ROUNDS, 50); arcs += "," + String.format("%.3f", ar.arc());
        ar.select(RoundSetup.REST); ar.set(RoundSetup.REST, 0); arcs += "," + String.format("%.3f", ar.arc());
        out("arc", arcs);
        RoundSetup bb = RoundSetup.of(3, 180, 60);
        out("bar", bar(bb, 10) + "," + bar(RoundSetup.of(2, 30, 0), 0) + "," + bar(RoundSetup.of(1, 60, 60), 5) + "," + bar(RoundSetup.of(2, 30, 15), -1));
        float[][] g = bb.bar(10);
        out("barRatio", String.format("%.2f", (g[1][2] - g[1][1]) / (g[2][2] - g[2][1])));
        boolean fits = true;
        for (RoundSetup z : new RoundSetup[] { RoundSetup.of(50, 300, 120), RoundSetup.of(50, 10, 0), RoundSetup.of(50, 10, 120), bb }) {
            float[][] h = z.bar(15); float last = RoundSetup.BAR_L - 0.01f;
            for (float[] q : h) { if (q[1] < last - 0.01f || q[2] <= q[1] || q[2] > RoundSetup.BAR_R + 0.01f) fits = false; last = q[2]; }
        }
        out("barFits", fits);
        // Galaxy Watch 7, 480 px at 340 dpi: 48 dp = 102 px = 102 face units.
        float min = 48 * 340f / 160f;
        StringBuilder hits = new StringBuilder(); boolean big = true, inFace = true;
        for (int tg : RoundSetup.TARGETS) {
            float[] tb2 = RoundSetup.touch(tg, min), bx = RoundSetup.box(tg);
            if (tb2[2] - tb2[0] < min - 0.01f || tb2[3] - tb2[1] < min - 0.01f) big = false;
            float cx = (bx[0] + bx[2]) / 2, cy = (bx[1] + bx[3]) / 2;
            if (Math.hypot(cx - 240, cy - 240) > 225) inFace = false;
            hits.append(RoundSetup.hit(cx, cy, min)).append(',');
        }
        out("hitCentres", hits);
        out("touch48", big + "," + inFace);
        out("hitNear", RoundSetup.hit(131, 82, min) + "," + RoundSetup.hit(349, 170, min) + "," + RoundSetup.hit(60, 215, min) + "," + RoundSetup.hit(240, 445, min) + "," + RoundSetup.hit(240, 20, min) + "," + RoundSetup.hit(240, 300, min));
        // A drag ending on START never starts it: down and up on the same control, inside the slop.
        int S = RoundSetup.START, M = RoundSetup.MINUS;
        out("tap", RoundSetup.isTap(S, S, 3, 8) + "," + RoundSetup.isTap(M, S, 3, 8) + "," + RoundSetup.isTap(RoundSetup.NONE, S, 0, 8) + "," + RoundSetup.isTap(S, S, 40, 8) + "," + RoundSetup.isTap(S, S, 8, 8));
        // The drawing, as the watch draws it: his design's moment (3 rounds, work 3:00 selected, rest 1:00, 10 s, sound on).
        RoundSetup shot = RoundSetup.of(3, 180, 60);
        Svg svg = new Svg(); shot.draw(svg, P, 10, 1);
        out("rects", String.join(" ", svg.rects.subList(0, 3)));
        out("texts", String.join("|", svg.texts));
        out("arcSweep", String.format("%.1f", svg.arcs.get(svg.arcs.size() - 1)));
        Svg svg2 = new Svg(); shot.select(RoundSetup.REST); shot.draw(svg2, P, 10, 1);
        out("rects2", String.join(" ", svg2.rects.subList(0, 3)) + " " + String.format("%.1f", svg2.arcs.get(svg2.arcs.size() - 1)));
        out("barColours", String.join(" ", svg.rects.subList(3, svg.rects.size())));
        String font = a.length > 1 ? "@font-face{font-family:SG;src:url('" + a[1] + "/space_grotesk_medium.ttf');font-weight:500}@font-face{font-family:SG;src:url('" + a[1] + "/space_grotesk_semibold.ttf');font-weight:600}@font-face{font-family:SG;src:url('" + a[1] + "/space_grotesk_bold.ttf');font-weight:700}" : "";
        java.nio.file.Files.writeString(java.nio.file.Path.of(a[0]), "<svg xmlns=\\"http://www.w3.org/2000/svg\\" viewBox=\\"0 0 480 480\\" width=\\"480\\" height=\\"480\\"><style>" + font + "text{font-family:SG,'Space Grotesk',sans-serif}</style><rect width=\\"480\\" height=\\"480\\" fill=\\"#0b0a18\\"/>\\n" + svg.b + "<text x=\\"240\\" y=\\"474\\" font-size=\\"9\\" fill=\\"#666\\" text-anchor=\\"middle\\">PREVIEW: drawn by RoundSetup.java, not a watch screenshot</text></svg>");
    }
}
`)
  let su: Record<string, string> = {}
  const svgOut = process.env.WATCH_SETUP_SVG || join(dir, 'round-setup.svg')
  try {
    execFileSync('javac', ['-encoding', 'UTF-8', '-d', join(dir, 'out2'), join(src, 'RoundSetup.java'), join(src, 'SetupCheck.java')], { stdio: 'pipe' })
    const fontDir = process.env.WATCH_SETUP_SVG ? `file://${process.cwd()}/android/wear/src/main/res/font` : ''
    const outLines = execFileSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', join(dir, 'out2'), 'uk.co.personaltrainerapp.wear.SetupCheck', svgOut, ...(fontDir ? [fontDir] : [])], { encoding: 'utf8' }).trim().split(/\r?\n/)
    su = Object.fromEntries(outLines.map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)] }))
  } catch (e) {
    console.error(`  could not compile or run the setup screen with the JDK: ${String((e as { stderr?: Buffer }).stderr ?? e).split('\n').filter(l => !/_OPTIONS/.test(l)).join('\n').slice(0, 1200)}`)
  }
  const sis = (k: string, v: string) => su[`su.${k}`] === v
  const W_STEPS = [10, 15, 20, 30, 40, 45, 60, 90, 120, 180, 240, 300], R_STEPS = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120]
  check('work steps through the phone sheet\'s own list, 10 s to 5:00, and stops there', sis('upWork', W_STEPS.join(',')), su['su.upWork'])
  check('rest steps down the sheet\'s list to 0', sis('downRest', [...R_STEPS].reverse().join(',')), su['su.downRest'])
  check('rounds 1-50 in ones, stopping at both ends (a 30-round phone setup is never cut)', sis('rounds', '48,49,50|2,1'), su['su.rounds'])
  check('a value off the list (a phone custom 25 s, a 40 s rest) is kept and steps to the nearest listed value in the direction tapped, as the sheet does',
    sis('offList', '30,20,45'), su['su.offList'])
  check('the phone\'s last round is kept as it is inside the sheet\'s ranges (30 x 0:25 / 0:40 untouched), held to them outside; none gives the Boxing round',
    sis('of', '30/25/40 50/300/120 3/180/60 8/20/10 3/10/0'), su['su.of'])
  check('NO REST IS AN EMOM (the sheet\'s withRest): its first pill reads MINUTES for one-minute work, INTERVALS otherwise; no rest bars; rest stepped to 0 makes one',
    sis('emom', 'true:MINUTES:INTERVALS:ROUNDS:MINUTES · TURN BEZEL:1111111111:600:trueMINUTES'), su['su.emom'])
  check('the total is rounds of work plus the rests between them (none after the last), as the phone counts it: 3 x 3:00 + 2 x 1:00 = 11:00',
    sis('total', '660,45,600,11:00'), su['su.total'])
  check('the summary says the phone\'s countdown and sound only when the phone sent them, never an invented "10s countdown · Sound on"',
    sis('summary', 'Total |11:00| · 10s countdown · Sound on#Total |11:00| · No countdown · Sound off#Total |11:00|#Total |11:00| · 5s countdown'), su['su.summary'])
  check('it opens on WORK: the big value "3:00" and "WORK · TURN BEZEL"', sis('pill', '1:3:00:WORK · TURN BEZEL'), su['su.pill'])
  check('a pill tapped selects it: the big value and the bezel line follow; a pill that is not there changes nothing',
    sis('pillSelect', '1:00:REST · TURN BEZEL/3:ROUNDS · TURN BEZEL:3:00/0'), su['su.pillSelect'])
  check('the bezel, as the watch runs it (each detent one step()), moves the selected value along its list, stopping at its limits', sis('turn', '300,180,10,0,10,50'), su['su.turn'])
  check('the mint arc is the value\'s place in its range: 3:00 of 0:10-5:00 is 0.586; the ends empty and full',
    sis('arc', '0.586,0.000,1.000,0.000,1.000,0.000'), su['su.arc'])
  check('the preview bar: get ready, then work and rest by turn with no rest after the last; no rest bar when rest is 0; no get ready when the phone sent no countdown',
    sis('bar', '012121,11,01,121'), su['su.bar'])
  check('...work and rest in proportion to their time (3:00 is three times 1:00)', sis('barRatio', '3.00'), su['su.barRatio'])
  check('...and every bar fits its track in order, even at 50 rounds', sis('barFits', 'true'), su['su.barFits'])
  check('every control is at least 48 dp each way on a Galaxy Watch 7, with its centre well inside the round face', sis('touch48', 'true,true'), su['su.touch48'])
  check('each control\'s centre taps that control (rounds, work, rest, −, +, START)', sis('hitCentres', '0,1,2,3,4,5,'), su['su.hitCentres'])
  check('a tap near a control reaches it; the big number and the empty top reach nothing', sis('hitNear', '0,2,3,5,-1,-1'), su['su.hitNear'])
  check('a tap acts only when it goes down and up on the same control inside the slop: a drag from − onto START, or a long slide on START, starts nothing',
    sis('tap', 'true,false,false,false,true'), su['su.tap'])
  check('drawn: the selected pill is filled dim mint with a mint outline, the others outlined', sis('rects', '131:55:border:card 240:55:mint:dim 349:55:border:card'), su['su.rects'])
  check('...and selecting REST moves the outline and the arc', (su['su.rects2'] ?? '').startsWith('131:55:border:card 240:55:border:card 349:55:mint:dim') && su['su.rects2'] !== su['su.rects'] && !(su['su.rects2'] ?? '').endsWith(su['su.arcSweep'] ?? 'x'), su['su.rects2'])
  check('drawn top to bottom in his order: ROUND TIMER, the pills, 3:00, WORK · TURN BEZEL, the summary, START',
    sis('texts', 'ROUND TIMER|3|ROUNDS|3:00|WORK|1:00|REST|3:00|WORK · TURN BEZEL|Total 11:00 · 10s countdown · Sound on|START'), su['su.texts'])
  check('the bar\'s colours: violet get ready, mint work, amber rest', /^\d+:10:none:violet( \d+:10:none:mint \d+:10:none:warn){2} \d+:10:none:mint$/.test(su['su.barColours'] ?? ''), su['su.barColours'])
  check('the mint arc drawn to the value: 3:00 is 129 of the track\'s 220 degrees', sis('arcSweep', '129.0'), su['su.arcSweep'])
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.error(`${failures} failure(s)`); process.exit(1) }
console.log('The watch\'s lifting flow plays through as he set it out.')
