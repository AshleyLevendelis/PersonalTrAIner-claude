/**
 * PHONE AND WATCH, ONE SESSION (his report of 10 Dec 2026, six ways the two disagreed; the lead's ruling: the phone is
 * the session, the watch its remote; every change one message, acknowledged and never applied twice; both read time
 * from one shared start plus a measured clock difference, never from counting ticks).
 *
 * Runs the watch's rules (android/wear WatchSync.java, compiled AS IT IS with the JDK) and the phone's
 * (src/lib/watch-sync.ts), then holds the wiring on both sides. Needs `javac` and `java`; without them it fails.
 *
 *  1. The clock difference by a round trip, its limits, and the watch's timers read on the phone's clock.
 *  2. A set pending until the phone says saved; sent again under its own id; the phone applies an id once.
 *  3. Redraws on the count's own second, the same rule on both sides.
 *  4. A weights start from the watch starts today's session here; a rest from either side runs to one end.
 *  5. Today's list stays live in the phone app while a watch is in use (swaps and adds reach the watch; sets save).
 */
import { execFileSync } from 'child_process'
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

// A phone's storage, for the phone's rules (they keep what waits in localStorage).
const mem = new Map<string, string>()
;(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, String(v)) },
  removeItem: (k: string) => { mem.delete(k) }, clear: () => mem.clear(),
}

// The window's events, for the phone's announcements (a browser has them; Node does not).
if (typeof (globalThis as { dispatchEvent?: unknown }).dispatchEvent !== 'function') {
  const target = new EventTarget()
  Object.assign(globalThis, { addEventListener: target.addEventListener.bind(target), removeEventListener: target.removeEventListener.bind(target), dispatchEvent: target.dispatchEvent.bind(target) })
}

let ran = 0
let failures = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== '' ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
const read = (p: string) => readFileSync(p, 'utf8')
const W = 'android/wear/src/main/java/uk/co/personaltrainerapp/wear/'
const A = 'android/app/src/main/java/uk/co/personaltrainerapp/'

async function main() {
  // ------------------------------------------------------------------------------------- the watch's rules, run
  const PKG = 'uk/co/personaltrainerapp/wear'
  const dir = mkdtempSync(join(tmpdir(), 'watch-sync-'))
  const src = join(dir, 'src', PKG)
  mkdirSync(src, { recursive: true })
  copyFileSync(`${W}WatchSync.java`, join(src, 'WatchSync.java'))
  copyFileSync(`${W}PhoneTimer.java`, join(src, 'PhoneTimer.java'))
  copyFileSync(`${W}IntervalFlow.java`, join(src, 'IntervalFlow.java'))
  writeFileSync(join(src, 'SyncCheck.java'), `package uk.co.personaltrainerapp.wear;
import java.util.*;
public final class SyncCheck {
    static void out(String k, Object v) { System.out.println(k + "=" + v); }
    static WatchSync.Sample s(long o, long r, long at) { return new WatchSync.Sample(o, r, at); }
    public static void main(String[] a) {
        // 1. Watch 700 ms behind the phone, 100 ms each way: t0 10000 (watch), the phone answers at its 10800, back at 10200.
        WatchSync.Sample even = WatchSync.sample(10_000, 10_800, 10_200);
        out("even.offset", even.offset); out("even.rtt", even.rtt);
        // The same 700 ms with an uneven link (50 ms out, 250 back): wrong by at most half the round trip.
        WatchSync.Sample uneven = WatchSync.sample(10_000, 10_750, 10_300);
        out("uneven.offset", uneven.offset); out("uneven.rtt", uneven.rtt);
        out("slow", WatchSync.sample(10_000, 12_000, 10_000 + WatchSync.MAX_RTT_MS + 1) == null);
        out("backwards", WatchSync.sample(10_000, 12_000, 9_000) == null);
        out("absurd", WatchSync.sample(10_000, 10_000 + WatchSync.MAX_OFFSET_MS + 5_000, 10_100) == null);
        out("unset", WatchSync.sample(0, 10_000, 100) == null);
        long now = 100_000_000L;
        List<WatchSync.Sample> all = Arrays.asList(s(900, 400, now - 60_000), s(700, 120, now - 120_000), s(650, 80, now - WatchSync.KEEP_MS - 1));
        WatchSync.Sample best = WatchSync.best(all, now);
        out("best.offset", best.offset);
        out("best.none", WatchSync.best(Arrays.asList(s(1, 1, now - WatchSync.KEEP_MS - 1)), now) == null);
        out("keep", WatchSync.keep(new ArrayList<>(all), now, 12).size());
        out("keep.max", WatchSync.keep(new ArrayList<>(Arrays.asList(s(1,1,now), s(2,1,now), s(3,1,now))), now, 2).get(0).offset);
        out("phoneNow", WatchSync.phoneNow(now, best)); out("phoneNow.none", WatchSync.phoneNow(now, null));
        out("toWatch", WatchSync.toWatch(now + 700, best));
        out("ping.never", WatchSync.pingDue(null, 0, now)); out("ping.justAsked", WatchSync.pingDue(null, now - 1_000, now));
        out("ping.fresh", WatchSync.pingDue(s(700, 100, now - 60_000), 0, now)); out("ping.old", WatchSync.pingDue(s(700, 100, now - WatchSync.PING_EVERY_MS), 0, now));
        // A countdown the phone started, read on the watch with and without the measured difference: same second?
        PhoneTimer.State t = new PhoneTimer.State(); t.kind = "countdown"; t.running = true; t.countdownMs = 60_000; t.startedAt = now;
        int sameWith = 0, sameWithout = 0, n = 0;
        WatchSync.Sample m = WatchSync.sample(now - 50, now + 700, now + 50); // the watch 700 ms behind, measured
        for (long phoneMs = now; phoneMs < now + 30_000; phoneMs += 10) {
            long watchMs = phoneMs - 700;
            long shownPhone = (PhoneTimer.at(t, phoneMs).ms + 999) / 1000;
            long shownWith = (PhoneTimer.at(t, WatchSync.phoneNow(watchMs, m)).ms + 999) / 1000;
            long shownWithout = (PhoneTimer.at(t, watchMs).ms + 999) / 1000;
            n++; if (shownWith == shownPhone) sameWith++; if (shownWithout == shownPhone) sameWithout++;
        }
        out("timer.n", n); out("timer.sameWith", sameWith); out("timer.sameWithout", sameWithout);
        // 2. Sets.
        List<WatchSync.Sent> sent = new ArrayList<>();
        sent.add(new WatchSync.Sent("a", "2026-12-10", "bench", 1, false, "{}", 1_000));
        sent.add(new WatchSync.Sent("b", "2026-12-10", "bench", 2, false, "{}", 2_000));
        sent.add(new WatchSync.Sent("w", "2026-12-10", "bench", 1, true, "{}", 500));
        sent.add(new WatchSync.Sent("c", "2026-12-10", "row", 1, false, "{}", 3_000));
        sent.add(new WatchSync.Sent("y", "2026-12-09", "row", 1, false, "{}", 3_000));
        Map<String, Integer> done = new HashMap<>(); done.put("bench", 1); done.put("row", 0);
        List<WatchSync.Sent> left = WatchSync.confirm(sent, new HashSet<>(Arrays.asList("c")), done, new HashSet<>(), "2026-12-10");
        StringBuilder ids = new StringBuilder(); for (WatchSync.Sent x : left) ids.append(x.id); out("confirm", ids);
        List<WatchSync.Sent> left2 = WatchSync.confirm(left, new HashSet<>(), done, new HashSet<>(Arrays.asList("bench:1")), "2026-12-10");
        ids = new StringBuilder(); for (WatchSync.Sent x : left2) ids.append(x.id); out("confirm.warm", ids);
        // A count on ANOTHER day never confirms (yesterday's row 1 against today's count of 1).
        Map<String, Integer> rowDone = new HashMap<>(); rowDone.put("row", 1);
        ids = new StringBuilder(); for (WatchSync.Sent x : WatchSync.confirm(left2, new HashSet<>(), rowDone, new HashSet<>(), "2026-12-10")) ids.append(x.id); out("confirm.day", ids);
        {   // AN UNDO WAITS AS A SET DOES, and NAMES the set it takes back (23 Dec 2026): set 2 here, the watch's count one
            // lower since (a set deleted on the phone), so its own number says 1.
            List<WatchSync.Sent> u = new ArrayList<>(left2);
            u.add(new WatchSync.Sent("ub", "2026-12-10", "bench", 1, false, "{\\"type\\":\\"set-undo\\",\\"undoes\\":\\"b\\"}", 4_000));
            StringBuilder g = new StringBuilder(); for (WatchSync.Sent x : WatchSync.waiting(u, "2026-12-10")) g.append(x.id);
            g.append('/'); for (WatchSync.Sent x : WatchSync.confirm(u, new HashSet<>(Arrays.asList("ub")), new HashMap<>(), new HashSet<>(), "2026-12-10")) g.append(x.id);
            out("undo", g + "/" + WatchSync.uncounted(left2, "2026-12-10", "bench", null) + "," + WatchSync.uncounted(u, "2026-12-10", "bench", null));
            // A PHONE THAT NAMES EVERY SET: its count of 2 is not the watch's set 2 until it says so.
            Map<String, Integer> two = new HashMap<>(); two.put("bench", 2); g = new StringBuilder();
            for (WatchSync.Sent x : WatchSync.confirm(left2, new HashSet<>(), two, new HashSet<>(), "2026-12-10", null, true)) g.append(x.id);
            g.append('/'); for (WatchSync.Sent x : WatchSync.confirm(left2, new HashSet<>(), two, new HashSet<>(), "2026-12-10", null, false)) g.append(x.id);
            out("byId", g); }
        out("pending", WatchSync.pending(left2, "2026-12-10"));
        out("line.fresh", WatchSync.pendingLine(Arrays.asList(new WatchSync.Sent("p", "d", "x", 1, false, "{}", 10_000), new WatchSync.Sent("q", "d", "x", 2, false, "{}", 20_000)), "d", 30_000));
        out("line.old", WatchSync.pendingLine(Arrays.asList(new WatchSync.Sent("p", "d", "x", 1, false, "{}", 10_000)), "d", 10_000 + WatchSync.RESEND_AFTER_MS));
        out("line.none", "[" + WatchSync.pendingLine(new ArrayList<>(), "d", 0) + "]");
        final long T = 1_000_000_000L;
        List<WatchSync.Sent> r = new ArrayList<>(); r.add(new WatchSync.Sent("p", "d", "x", 1, false, "{}", T)); r.add(new WatchSync.Sent("o", "old", "x", 1, false, "{\\"at\\":" + (T - WatchSync.KEEP_SENDING_MS) + "}", 0));
        out("due.early", WatchSync.due(r, "d", T + WatchSync.RESEND_AFTER_MS - 1).size());
        List<WatchSync.Sent> d1 = WatchSync.due(r, "d", T + WatchSync.RESEND_AFTER_MS);
        out("due.now", d1.size() + ":" + (d1.isEmpty() ? "" : d1.get(0).id) + ":" + r.get(0).tries);
        out("due.again", WatchSync.due(r, "d", T + WatchSync.RESEND_AFTER_MS + 1).size());
        r.get(0).tries = WatchSync.MAX_TRIES; out("due.cap", WatchSync.due(r, "d", T + 9_990_000).size());
        List<WatchSync.Sent> y = new ArrayList<>(); y.add(new WatchSync.Sent("y", "yesterday", "x", 1, false, "{\\"at\\":" + T + "}", T));
        out("due.late", WatchSync.due(y, "d", T + 80_000).size() + "," + WatchSync.pending(y, "d") + "," + WatchSync.pending(y, null) + "," + WatchSync.keepSent(y, T + WatchSync.FORGET_AFTER_MS).size() + "," + WatchSync.keepSent(y, T + 1 + WatchSync.FORGET_AFTER_MS).size());
        // 3. Redraws.
        out("redraw.0", WatchSync.nextRedrawMs(0)); out("redraw.250", WatchSync.nextRedrawMs(250)); out("redraw.999", WatchSync.nextRedrawMs(999));
        out("redraw.neg", WatchSync.nextRedrawMs(-250)); out("redraw.big", WatchSync.nextRedrawMs(123_456));
        // 4. The phone's rest.
        long er = 5_000_000L;
        out("rest.noLift", WatchSync.restFromPhone(now + 60_000, now, er, 0, false, false));
        out("rest.over", WatchSync.restFromPhone(now + 900, now, er, 0, true, false));
        out("rest.start", WatchSync.restFromPhone(now + 60_000, now, er, 0, true, false));
        out("rest.seen", WatchSync.restFromPhone(now + 60_000, now, er, 0, true, true));
        out("rest.align", WatchSync.restFromPhone(now + 60_000, now, er, er + 61_000, true, true));
        out("rest.close", WatchSync.restFromPhone(now + 60_000, now, er, er + 60_250, true, true));
        out("rest.none", WatchSync.restFromPhone(0, now, er, er + 60_000, true, true));
    }
}
`)
  let lines: string[] = []
  try {
    execFileSync('javac', ['-encoding', 'UTF-8', '-d', join(dir, 'out'), ...['WatchSync.java', 'PhoneTimer.java', 'IntervalFlow.java', 'SyncCheck.java'].map(f => join(src, f))], { stdio: 'pipe' })
    lines = execFileSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', join(dir, 'out'), 'uk.co.personaltrainerapp.wear.SyncCheck'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim().split(/\r?\n/)
  } catch (e) {
    check('the watch\'s sync rules compile and run with the JDK', false, String((e as { stderr?: Buffer }).stderr ?? e).replace(/Picked up[^\n]*\n/g, "").slice(0, 600))
  }
  const v: Record<string, string> = Object.fromEntries(lines.map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
  check('1a. a round trip measures the difference: the watch 700 ms behind, an even link reads 700', v['even.offset'] === '700' && v['even.rtt'] === '200', v)
  check('1b. ...an uneven link is wrong by no more than half its round trip (600 of 700, round trip 300)', v['uneven.offset'] === '600' && v['uneven.rtt'] === '300')
  check('1c. a round trip over 4 s, one that runs backwards, an impossible difference, or no send time is never used', v.slow === 'true' && v.backwards === 'true' && v.absurd === 'true' && v.unset === 'true')
  check('1d. the measurement used is the shortest fresh round trip; a stale one is never used; with none fresh, none', v['best.offset'] === '700' && v['best.none'] === 'true' && v.keep === '2' && v['keep.max'] === '2', v)
  check('1e. the phone\'s clock on the watch is the watch\'s plus the difference, and the watch\'s own with no measurement; and back', v.phoneNow === String(100_000_000 + 700) && v['phoneNow.none'] === '100000000' && v.toWatch === '100000000')
  check('1f. asked again only when never measured or the measurement is 5 minutes old, never twice in 15 s', v['ping.never'] === 'true' && v['ping.justAsked'] === 'false' && v['ping.fresh'] === 'false' && v['ping.old'] === 'true')
  check('1g. HIS REPORT (2): a phone countdown read on a watch 700 ms behind shows the phone\'s second at every moment with the measurement, and a different second for 70% of the time without it',
    v['timer.n'] === '3000' && v['timer.sameWith'] === '3000' && Number(v['timer.sameWithout']) < 1000, { n: v['timer.n'], with: v['timer.sameWith'], without: v['timer.sameWithout'] })
  check('2a. a set stops waiting when the phone names it saved, or its count of that lift covers it; a later set, another lift\'s or a warm-up still waits', v.confirm === 'bwy', v.confirm)
  check('2b. ...a warm-up only by its own saved row; a count on another day never confirms', v['confirm.warm'] === 'by' && v['confirm.day'] === 'by', v)
  check('2c. an undo takes its set out of what waits and out of the count, by the set it names, and goes with it once the phone has done it', v.undo === '/y/1,0', v)
  check('2c2. a phone that names every set it saves is believed by name alone; an older one\'s count still confirms', v.byId === 'by/y', v)
  check('2d. the watch says what waits: "Saving N sets on your phone", then, after a minute, to open the app; nothing when nothing waits',
    v['line.fresh'] === 'Saving 2 sets on your phone' && v['line.old'] === '1 set waiting · open the app on your phone' && v['line.none'] === '[]', v)
  check('2e. a set still waiting is sent again after a minute, once per minute, at most MAX_TRIES times; one from an earlier day for three days, kept a fortnight (it is saved to its own day, 23 Dec 2026)',
    v['due.early'] === '0' && v['due.now'] === '1:p:2' && v['due.again'] === '0' && v['due.cap'] === '0' && v['due.late'] === '1,0,1,1,0', v)
  check('3a. a redraw lands just after the shown second changes: 15 ms past the next whole second of the run, never under 20 ms or over 1 s',
    v['redraw.0'] === '1000' && v['redraw.250'] === '765' && v['redraw.999'] === '20' && v['redraw.neg'] === '265' && v['redraw.big'] === '559', v)
  check('4a. the phone\'s rest: only in a weights workout, only with a second left; started when new, never one seen before (a skipped rest is not restarted); brought to the phone\'s end when 300 ms or more apart; left alone otherwise',
    v['rest.noLift'] === '-1' && v['rest.over'] === '-1' && v['rest.start'] === String(5_060_000) && v['rest.seen'] === '-1'
    && v['rest.align'] === String(5_060_000) && v['rest.close'] === '-1' && v['rest.none'] === '-1', v)

  // --------------------------------------------------------------------------------------- the phone's rules
  const sync = await import('../src/lib/watch-sync')
  const now = 2_000_000_000_000
  check('1h. a watch time onto the phone\'s clock: plus its measured difference; an absurd one (over 10 minutes) is never applied',
    sync.phoneTimeOf({ skew: 700 }, 1_000) === 1_700 && sync.phoneTimeOf({}, 1_000) === 1_000 && sync.phoneTimeOf({ skew: 11 * 60_000 }, 1_000) === 1_000)
  check('1i. a command\'s moment: its tap read across when that lands just before its arrival; else its arrival; never after now',
    sync.watchCommandAnchor({ at: now - 5_000, skew: 300, arrivedAt: now - 4_000 }, now) === now - 4_700
    && sync.watchCommandAnchor({ at: now - 5_000, arrivedAt: now - 4_000 }, now) === now - 4_000
    && sync.watchCommandAnchor({ at: now - 60_000, skew: 0, arrivedAt: now - 1_000 }, now) === now - 1_000
    && sync.watchCommandAnchor({}, now) === null)
  mem.clear()
  sync.noteApplied(['e1', 'e2'])
  check('2f. an event id applied once is known applied, a new one is not, a blank id never is', sync.alreadyApplied('e1') && sync.alreadyApplied('e2') && !sync.alreadyApplied('e3') && !sync.alreadyApplied(''))
  const savedIds = await import('../src/lib/watch-saved')
  savedIds.noteWatchSaved('2026-12-10', ['s1']); savedIds.noteWatchSaved('2026-12-10', ['s2', 's1'])
  const day1 = savedIds.watchSavedIds('2026-12-10')
  savedIds.noteWatchSaved('2026-12-11', ['t1'])
  check('2g. the ids saved, each once, ride to the watch for as long as it keeps them, fourteen days (an earlier day\'s set saved late stops waiting there too)', day1.length === 2 && day1.includes('s1') && day1.includes('s2')
    && savedIds.watchSavedIds('2026-12-11').sort().join() === 's1,s2,t1' && savedIds.watchSavedIds('2026-12-25').join() === 't1' && savedIds.watchSavedIds('2026-12-24').sort().join() === 's1,s2,t1' && savedIds.watchSavedIds('2026-12-10').sort().join() === 's1,s2', day1)
  const ws = await import('../src/lib/watch-session')
  const pay = JSON.parse(ws.watchTodayPayload({ date: '2026-12-10', title: 'Push', estimatedMax: null, rows: [{ id: 'bench', name: 'Bench Press', sets: 3, reps: '8', suggestedLoad: '~80kg', restSeconds: 120, done: 1 }], acked: ['s1'], rest: { endsAt: now + 90_000, totalMs: 120_000, name: 'Bench Press' } }) ?? '{}')
  const bare = JSON.parse(ws.watchTodayPayload({ date: '2026-12-10', title: 'Push', estimatedMax: null, rows: [{ id: 'bench', name: 'Bench Press', sets: 3, reps: '8', suggestedLoad: '~80kg', restSeconds: 120, done: 1 }] }) ?? '{}')
  check('2h. today\'s session carries the saved ids and the phone\'s running rest (the watch reads "acked" and "rest"); neither when there is none',
    pay.acked?.join() === 's1' && pay.rest?.endsAt === now + 90_000 && pay.rest?.name === 'Bench Press' && !('acked' in bare) && !('rest' in bare))
  check('4b. a weights start from the watch: today\'s idle session starts; running or finished, it is dropped (never a second start); another day\'s is dropped or waits; with no session drawn yet it waits',
    sync.watchStartStep({ date: '2026-12-10', startedAt: 1 }, '2026-12-10', 'idle', true) === 'start'
    && sync.watchStartStep({ date: '2026-12-10', startedAt: 1 }, '2026-12-10', 'running', true) === 'drop'
    && sync.watchStartStep({ date: '2026-12-10', startedAt: 1 }, '2026-12-10', 'finished', true) === 'drop'
    && sync.watchStartStep({ date: '2026-12-09', startedAt: 1 }, '2026-12-10', 'idle', true) === 'drop'
    && sync.watchStartStep({ date: '2026-12-11', startedAt: 1 }, '2026-12-10', 'idle', true) === 'wait'
    && sync.watchStartStep({ date: '2026-12-10', startedAt: 1 }, '2026-12-10', 'idle', false) === 'wait'
    && sync.watchStartStep(null, '2026-12-10', 'idle', true) === 'none')
  mem.clear()
  const t0 = Date.now()
  sync.noteWatchRest({ name: 'Bench Press', endsAt: t0 + 100_000, totalMs: 120_000, at: t0 - 20_000 }, t0)
  sync.noteWatchRest({ name: 'Bench Press', endsAt: t0 + 115_000, totalMs: 135_000, at: t0 - 5_000 }, t0)
  sync.noteWatchRest({ name: 'Bench Press', endsAt: t0 + 1, totalMs: 1, at: t0 - 30_000 }, t0) // older: never wins
  const unarmed = sync.restForStart('Bench Press', t0)
  sync.armWatchPress('Cable Row', t0)
  const otherLift = sync.restForStart('Bench Press', t0)
  sync.armWatchPress('Bench Press', t0)
  const late = sync.restForStart('Bench Press', t0 + 5_000)
  sync.armWatchPress('Bench Press', t0)
  const got = sync.restForStart('Bench Press', t0 + 500)
  sync.armWatchPress('Bench Press', t0)
  const again = sync.restForStart('Bench Press', t0 + 500)
  check('4c. a tick the list pressed for the watch rests to the watch\'s end (the newest by the watch\'s tap), once; the phone\'s own tick, another lift\'s, or a press over 4 s before never does',
    unarmed === null && otherLift === null && late === null && got?.endsAt === t0 + 115_000 && got?.totalMs === 135_000 && again === null, { unarmed, otherLift, late, got, again })
  mem.clear()
  sync.noteWatchRest({ name: 'Squat', endsAt: t0 + 60_000, totalMs: 90_000, at: t0 - 11 * 60_000 }, t0 - 11 * 60_000)
  sync.armWatchPress('Squat', t0)
  check('4d. a rest from the watch over ten minutes old is never used', sync.restForStart('Squat', t0) === null)
  mem.clear()
  sync.noteWatchRest({ name: 'Deadlift', endsAt: t0 + 60_000, totalMs: 90_000, at: t0 - 1_000 }, t0)
  sync.armWatchPress('Deadlift', t0)
  const first = sync.restForStart('Deadlift', t0 + 100)
  sync.noteWatchRest({ name: 'Deadlift', endsAt: t0 + 70_000, totalMs: 90_000, at: t0 + 200 }, t0 + 200)
  const unarmedAfter = sync.restForStart('Deadlift', t0 + 300)
  check('4d2. one press, one rest: the phone\'s own next tick of that lift (not armed again) runs the phone\'s rest, even with a newer rest from the watch waiting', first?.endsAt === t0 + 60_000 && unarmedAfter === null, { first, unarmedAfter })
  check('4e. the phone\'s running rest for the watch: its end and length; none once it has ended or with none',
    JSON.stringify(sync.phoneRestForWatch(new Date(now + 30_000).toISOString(), 90_000, 'Squat', now)) === JSON.stringify({ endsAt: now + 30_000, totalMs: 90_000, name: 'Squat' })
    && sync.phoneRestForWatch(new Date(now - 1).toISOString(), 90_000, 'Squat', now) === null && sync.phoneRestForWatch(null, null, null, now) === null)
  const javaRedraw = [0, 250, 999, -250, 123_456].map(e => v[`redraw.${e === 0 ? '0' : e === 250 ? '250' : e === 999 ? '999' : e === -250 ? 'neg' : 'big'}`])
  const tsRedraw = [0, 250, 999, -250, 123_456].map(e => String(sync.nextAlignedDelay(now + e, now)))
  check('3b. the phone redraws by the watch\'s rule: the same delay for the same moment of the shared anchor', javaRedraw.join() === tsRedraw.join(), { javaRedraw, tsRedraw })
  check('5a. today\'s list stays live in the phone app for four hours from the watch\'s last word; never on the website, never with no watch heard',
    sync.keepExerciseLive(true, now - 3_600_000, now) && !sync.keepExerciseLive(true, now - sync.WATCH_LIVE_MS, now) && !sync.keepExerciseLive(false, now, now) && !sync.keepExerciseLive(true, null, now))

  // The bridge, applied: a lift start and a rest from the watch land where the list and the session read them.
  mem.clear()
  const bridge = await import('../src/lib/watch-bridge')
  const heard: string[] = []
  globalThis.addEventListener?.(sync.WATCH_REST, () => heard.push('rest'))
  globalThis.addEventListener?.(sync.WATCH_START, () => heard.push('start'))
  const res = await bridge.applyWatchEvents([
    { id: 'l1', type: 'lift-start', date: '2026-12-10', startedAt: 1_000_000, skew: 400 },
    { id: 'r1', type: 'rest', name: 'Bench Press', endsAt: t0 + 80_000, totalMs: 100_000, at: t0, skew: 0 },
    { id: 's1', type: 'set', date: '2026-12-10', exerciseId: 'row', name: 'Cable Row', setNumber: 1, at: t0, restEndsAt: t0 + 60_000, restMs: 60_000 },
  ], { profileId: 'p', body: {} as never })
  sync.armWatchPress('Bench Press', t0 + 10); const benchRest = sync.restForStart('Bench Press', t0 + 10)
  sync.armWatchPress('Cable Row', t0 + 10); const rowRest = sync.restForStart('Cable Row', t0 + 10)
  check('4f. the bridge keeps a weights start from the watch at its moment on the phone\'s clock, and announces it', sync.pendingWatchStart()?.startedAt === 1_000_400 && heard.includes('start') && res.started === 1, { p: sync.pendingWatchStart(), heard, res })
  check('4g. ...a rest moved on the watch is kept and announced to a rest running here; a set carries the rest it started', benchRest?.endsAt === t0 + 80_000 && heard.includes('rest') && rowRest?.endsAt === t0 + 60_000 && res.sets === 1, { benchRest, rowRest })

  // ------------------------------------------------------------------------------------------- the wiring
  const link = strip(read(`${W}PhoneLink.java`)), act = strip(read(`${W}MainActivity.java`)), lis = strip(read(`${W}TodayListenerService.java`))
  const svc = strip(read(`${W}WorkoutService.java`)), tsvc = strip(read(`${W}TimerService.java`)), wman = read('android/wear/src/main/AndroidManifest.xml')
  check('W1. every event keeps the id it was first sent with, and carries the measured difference', /if \(!event\.has\("id"\)\) event\.put\("id", UUID\.randomUUID\(\)\.toString\(\)\);/.test(link)
    && /if \(best != null\) \{ event\.put\("skew", best\.offset\); event\.put\("skewErr", best\.rtt \/ 2\); \}/.test(link))
  const setDone = act.slice(act.indexOf('private void setDone('), act.indexOf('private void startRest('))
  const warmDone = act.slice(act.indexOf('private void warmupDone('), act.indexOf('private Line repsTap('))
  const log = strip(read(`${W}SetLog.java`)), store = strip(read(`${W}TodayStore.java`))
  check('W2. a working set and a build-up row are sent as sets the watch keeps until saved (sendSet), never plain events; a set carries its rest\'s end on the phone\'s clock',
    /SetLog\.set\(this, s, x, kg, reps\)/.test(setDone) && !/PhoneLink\./.test(setDone) && /SetLog\.warmUp\(this, s, x, n\)/.test(warmDone) && !/PhoneLink\./.test(warmDone)
    && (log.match(/PhoneLink\.sendSet\(c, /g) ?? []).length === 3 && !/PhoneLink\.send\(/.test(log) && /static boolean sendSet\(Context c, JSONObject set\) \{ return send\(c, set, true\); \}/.test(link)
    && /e\.put\("restEndsAt", PhoneLink\.phoneNow\(c\) \+ x\.restSeconds \* 1000L\)/.test(log))
  check('W3. the phone\'s today confirms sets and is followed for its rest, after it is kept; the clock answer is read', /TodayStore\.save\(this, json\);[\s\S]{0,900}?PhoneLink\.afterToday\(this, json\);[\s\S]{0,300}WorkoutService\.followPhoneRest\(/.test(lis) && lis.indexOf('TodayStore.save(this, json);') < lis.indexOf('PhoneLink.afterToday(this, json);')
    && /if \(PhoneLink\.CLOCK_PONG_PATH\.equals\(event\.getPath\(\)\)\) PhoneLink\.onPong\(/.test(lis) && /android:path="\/pt\/clock-pong"/.test(wman) && /CLOCK_PONG_PATH = "\/pt\/clock-pong"/.test(link))
  check('W4. sets confirmed by today\'s ids and counts, those still waiting sent again under their own id', /WatchSync\.confirm\(sent, acked, done, warm, o\.optString\("date", ""\), WatchSync\.stampOf\(todayJson\), o\.optInt\("acks", 0\) > 0\)/.test(link) && /synchronized \(PhoneLink\.LOCK\) \{[\s\S]{0,200}PhoneLink\.confirm\(c, json\);[\s\S]{0,120}putString\("json"/.test(store) && /for \(WatchSync\.Sent s : again\) send\(app, new JSONObject\(s\.json\)\);/.test(link))
  check('W5. every phone timer on the watch is read on the phone\'s clock: no PhoneTimer reading takes the watch\'s own', !/PhoneTimer\.\w+\(t, System\.currentTimeMillis\(\)/.test(act + tsvc + lis) && /PhoneTimer\.at\(t, PhoneLink\.phoneNow\(this\)\)/.test(act))
  check('W6. the timer screen and the rest redraw on their own second (WatchSync.nextRedrawMs), never a 250 or 500 ms ticker',
    /main\.postDelayed\(this, PhoneTimer\.live\(t\) \? WatchSync\.nextRedrawMs\(PhoneTimer\.elapsed\(t, PhoneLink\.phoneNow\(MainActivity\.this\)\)\) : 250\);/.test(act)
    && /main\.postDelayed\(this, screen == Screen\.REST && resting\(\) \? WatchSync\.nextRedrawMs\(-left\) : 500\);/.test(act))
  check('W7. a weights workout started on the watch tells the phone (lift-start, its moment and day)', /\} else if \("lift"\.equals\(kind\)(?: && !fromPhone)?\) \{[\s\S]{0,700}e\.put\("type", "lift-start"\);[\s\S]{0,300}e\.put\("startedAt", l\.startedAt\);[\s\S]{0,80}PhoneLink\.send\(this, e\);/.test(svc))
  check('W8. a nudge or a skip on the watch sends where the rest now ends; a rest that ran out sends nothing', /startRest\(next, total, TodayStore\.read\(this\)\);\s*sendRest\(next, total\);/.test(act)
    && /private void skipRest\(\) \{\s*if \(resting\(\)\) sendRest\(0, WorkoutService\.LIVE\.restTotalMs\);\s*endRest\(\);/.test(act) && /e\.put\("type", "rest"\);[\s\S]{0,200}e\.put\("endsAt", PhoneLink\.phoneNow\(this\) \+ Math\.max\(0, leftMs\)\);/.test(act))
  check('W9. an undo names its set and waits to be done as a set does; waiting sets are said on the set and rest screens', /if \(last != null\) e\.put\("undoes", last\.id\);\s*PhoneLink\.sendSet\(c, e\);/.test(log) && /SetLog\.undo\(this, s, x\);/.test(act) && (act.match(/PhoneLink\.pendingLine\(this, s\.date\)/g) ?? []).length === 2)
  const pls = strip(read(`${A}PhoneWatchListenerService.java`)), inbox = strip(read(`${A}WatchInbox.java`)), plug = strip(read(`${A}WatchBridgePlugin.java`))
  check('P1. the phone answers a clock ping at once, natively, with its clock, to the watch that asked', /if \(CLOCK_PING_PATH\.equals\(event\.getPath\(\)\)\) \{\s*long t1 = System\.currentTimeMillis\(\);[\s\S]{0,400}\.put\("t1", t1\)[\s\S]{0,200}sendMessage\(event\.getSourceNodeId\(\), CLOCK_PONG_PATH, pong\)/.test(pls))
  check('P2. the inbox keeps every event until the app acks it by id (peek leaves it; ack takes only the ids named)', /static JSONArray peek\(Context c\) \{\s*synchronized \(LOCK\) \{\s*try \{ return new JSONArray\(prefs\(c\)\.getString\("box", "\[\]"\)\); \}/.test(inbox)
    && /if \(id\.isEmpty\(\) \|\| ids\.contains\(id\)\) gone\+\+; else kept\.put\(raw\);/.test(inbox) && /public void peek\(PluginCall call\)/.test(plug) && /public void ack\(PluginCall call\)/.test(plug))
  const bridgeT = strip(read('src/lib/watch-bridge.ts'))
  check('P3. the app reads with peek, applies only ids it has not applied, notes them, and only then acks', /if \(a\.peek && a\.ack\) \{ try \{ raw = await a\.peek\(\); confirm = true \}/.test(bridgeT)
    && /\.filter\(e => !alreadyApplied\(idOf\(e\)\)\)/.test(bridgeT) && /await applyWatchEvents\(events, ctx\) \}\s*noteApplied\(events\.map\(idOf\)\.filter\(Boolean\)\)[\s\S]{0,300}if \(confirm\) \{ await a\.ack!\(idsToConfirm\(raw, tag, at(, owner)?\)\)/.test(bridgeT))
  const appT = strip(read('src/App.tsx')), tick = strip(read('src/hooks/useDeadlineTick.ts')), sess = strip(read('src/hooks/useActiveSession.tsx')), link2 = strip(read('src/components/exercise/WatchLink.tsx')), timers = strip(read('src/hooks/useTimers.tsx'))
  check('P4. the Exercise tab is kept drawn (hidden) on every tab while a watch is in use, in the phone app', /<TabsContent value="exercise" \{\.\.\.\(exerciseLive \? \{ forceMount: true as const, className: 'data-\[state=inactive\]:hidden' \} : \{\}\)\}>/.test(appT)
    && /useState\(\(\) => keepExerciseLive\(isPhoneApp\(\), watchLastSeen\(\), Date\.now\(\)\)\)/.test(appT) && /addEventListener\?\.\(WATCH_SEEN, check\)/.test(appT))
  check('P5. the phone\'s round, countdown and rest redraw on their own second from their anchor', /if \(alignTo != null && Number\.isFinite\(alignTo\)\) \{[\s\S]{0,200}nextAlignedDelay\(Date\.now\(\), alignTo, intervalMs\)/.test(tick)
    && /useDeadlineTick\(record\.running, record\.mode === 'round' \|\| record\.mode === 'countdown' \? 1000 : 100,\s*record\.mode === 'round' \|\| record\.mode === 'countdown' \? anchorMs : null\)/.test(timers)
    && /useDeadlineTick\(!!restEndsAt, 1000, restEndsAt \? new Date\(restEndsAt\)\.getTime\(\) : null\)/.test(sess))
  check('P6. a rest started by a watch set\'s tick ends where the watch\'s does; one the watch already finished starts nothing; a rest moved on the watch moves the running one',
    /const fromWatch = restForStart\(label, Date\.now\(\)\)\s*if \(fromWatch && fromWatch\.endsAt <= Date\.now\(\)\) return/.test(sess) && /fromWatch \? fromWatch\.endsAt : getAppNow/.test(sess)
    && /addEventListener\?\.\(WATCH_REST, on\)/.test(sess) && /if \(!rec\?\.restEndsAt \|\| rec\.restLabel !== r\.name\) return/.test(sess))
  check('P7. the list arms the press before a watch set\'s tick, says what it saved, starts a watch\'s weights start as of its moment, and sends the rest',
    /placeWatchSet\(w, tickNumber\(found\.tick\) \?\? w\.setNumber\);[^}]{0,90}armWatchPress\(w\.name\); stampWatchPress\(w\.name, watchSetTime\(w\)\); found\.tick\.click\(\);/.test(link2) && /noteWatchSaved\(today, savedToday\)/.test(link2) && /if \(step === 'start' && s\) \{ noteWatchStart\(null\); startSessionAt\(new Date\(s\.startedAt\)\.toISOString\(\)\) \}/.test(link2)
    && /acked: savedTick >= 0 \? \[\.\.\.new Set\(\[\.\.\.watchSavedIds\(today\), \.\.\.heldWatchIds\(today, \[\.\.\.todayLogs, \.\.\.\(own\?\.done \?\? \[\]\)\]\)\]\)\] : \[\], rest: phoneRestForWatch\(restEndsAt, restTotalMs, restLabel\)/.test(link2))
  sync.stampWatchPress('Bench', 'T', 1000)
  const stamped = [sync.watchPressTime('Squat', 1100), (sync.stampWatchPress('Bench', 'T', 1000), sync.watchPressTime('Bench', 1100)), sync.watchPressTime('Bench', 1200), (sync.stampWatchPress('Bench', 'T', 1000), sync.watchPressTime('Bench', 9000))]
  check('P7b. the set it saves was done when he tapped the watch: that lift\'s, once, and only just pressed', stamped.join() === [undefined, 'T', undefined, undefined].join() && /completedAtIso: given\.completedAtIso \?\? watchPressTime\(given\.exerciseName\)/.test(sess), stamped)
  check('P8. a start from the watch is as of its moment, never later than now; the Start button (an event, not a string) starts now',
    /const at = typeof atIso === 'string' \? Date\.parse\(atIso\) : NaN\s*const now = new Date\(Number\.isFinite\(at\) && at < appNow \? at : appNow\)\.toISOString\(\)/.test(sess) && /startSession: \(\) => startSession\(\),/.test(sess))

  // WA1: his own workout's sets are said back to the watch the same way, and its start begins HIS workout.
  check('P9 (WA1). a set from the watch saved into his own workout is said to the watch as saved (the same ack), and the watch\'s start begins his workout when it is today\'s, never the plan\'s session',
    /if \(done\.length\) \{ noteWatchSaved\(today, done\); setSavedTick\(n => n \+ 1\); dropWatchSets\(done\) \}/.test(link2)
    && /if \(instead && own\?\.ref && profileId\) \{[\s\S]{0,700}ownWorkoutStartedOnWatch\(own\.ref, s\.startedAt,[\s\S]{0,300}return\s*\}\s*const step = watchStartStep\(s, today, status, rows\.length > 0\)/.test(link2))

  // The gate's detector, proven: a check that reads a Java pin fails on a copy with the pin removed.
  check('the gate can fail: the id pin rejects the old fresh-id-every-send line', !/if \(!event\.has\("id"\)\) event\.put\("id", UUID\.randomUUID\(\)\.toString\(\)\);/.test('event.put("id", UUID.randomUUID().toString());'))

  console.log(`${ran} checks ran`)
  if (failures > 0) { console.error(`${failures} FAILED`); process.exit(1) }
  console.log('PASSED')
}

main().catch(e => { console.error('crashed', e); console.log(`${ran} checks ran`); process.exit(1) })
