/**
 * test:watch-profiles — HIS REPORT OF 21 DEC 2026 (W9): sets logged on the watch for one profile's session never reached
 * the phone, which he uses with more than one profile. Traced: the phone's bridge confirmed (deleted) every event it
 * read, another profile's included, and its inbox then ignored every resend under the same id; a sign-out, switch or new
 * plan threw away whatever waited on both ends; and a set sent again after the phone switched profile was re-stamped with
 * the NEW profile, so it could land on that profile's same lift.
 *
 * Holds, on both ends: a set goes to exactly the profile whose session it was logged against, or waits, said plainly; it
 * is never thrown away for being another profile's, and never saved to the wrong one. The watch's half (WatchSync.java)
 * is compiled and run with the JDK; the phone's half (watch-bridge.ts) is run against a fake watch link that behaves
 * like the phone's inbox (WatchInbox.java: an id seen once is never taken again).
 */
import { execFileSync } from 'child_process'
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

const mem = new Map<string, string>()
;(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, String(v)) },
  removeItem: (k: string) => { mem.delete(k) }, clear: () => mem.clear(),
}
;(globalThis as { document?: unknown }).document = { visibilityState: 'hidden', addEventListener: () => {}, removeEventListener: () => {} }

let failures = 0
let ran = 0
function check(name: string, ok: boolean, detail?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? `\n        ${JSON.stringify(detail).slice(0, 600)}` : ''}`) }
}
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
const read = (p: string) => readFileSync(p, 'utf8')
const W = 'android/wear/src/main/java/uk/co/personaltrainerapp/wear/'
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

async function main() {
  const { watchAccountTag } = await import('../src/lib/watch-account')
  const A = '11111111-0000-4000-8000-00000000000a', B = '22222222-0000-4000-8000-00000000000b'
  const ta = watchAccountTag(A), tb = watchAccountTag(B)

  // ------------------------------------------------------------------------------------------ the watch's rules, run
  const PKG = 'uk/co/personaltrainerapp/wear'
  const dir = mkdtempSync(join(tmpdir(), 'watch-profiles-'))
  const src = join(dir, 'src', PKG)
  mkdirSync(src, { recursive: true })
  copyFileSync(`${W}WatchSync.java`, join(src, 'WatchSync.java'))
  copyFileSync(`${W}PhoneTimer.java`, join(src, 'PhoneTimer.java'))
  copyFileSync(`${W}IntervalFlow.java`, join(src, 'IntervalFlow.java'))
  const setA = `{"type":"set","date":"2026-12-21","exerciseId":"deadlift","setNumber":2,"account":"${ta}","id":"s1"}`
  const setB = `{"type":"set","date":"2026-12-21","exerciseId":"deadlift","setNumber":2,"account":"${tb}","id":"s2"}`
  const todayB = `{"v":1,"account":"${tb}","date":"2026-12-21","title":"Full Body Strength","exercises":[]}`
  const j = (s: string) => JSON.stringify(s)
  writeFileSync(join(src, 'ProfileCheck.java'), `package uk.co.personaltrainerapp.wear;
import java.util.*;
public final class ProfileCheck {
    static void out(String k, Object v) { System.out.println(k + "=" + v); }
    public static void main(String[] x) {
        String ta = ${j(ta)}, tb = ${j(tb)};
        out("stamp.today", WatchSync.stampOf(${j(todayB)}));
        out("stamp.none", WatchSync.stampOf("{\\"v\\":1,\\"date\\":\\"2026-12-21\\"}"));
        // A SET SENT AGAIN after the phone was told another profile keeps the profile it was logged for.
        out("resend", WatchSync.stampFor(WatchSync.stampOf(${j(setB)}), "set", "2026-12-21", ta, "2026-12-21", ta));
        // A NEW set takes the profile of the session it was logged against (today's stamp), not whoever was told.
        out("new.session", WatchSync.stampFor(null, "set", "2026-12-21", tb, "2026-12-21", ta));
        out("new.effort", WatchSync.stampFor("", "lift-effort", "2026-12-21", tb, "2026-12-21", ta));
        out("new.start", WatchSync.stampFor(null, "lift-start", "2026-12-21", tb, "2026-12-21", ta));
        // ...only for its own day's session; a heart rate, or an older phone's unstamped today, takes the told one.
        out("new.otherDay", WatchSync.stampFor(null, "set", "2026-12-20", tb, "2026-12-21", ta));
        out("new.hr", WatchSync.stampFor(null, "hr", "2026-12-21", tb, "2026-12-21", ta));
        out("new.oldPhone", WatchSync.stampFor(null, "set", "2026-12-21", null, "2026-12-21", ta));
        // AFTER A SIGN-OUT (nobody now): his stamped sets stay; heart rate and unstamped events go.
        out("keep.set", WatchSync.keepAfterSignOut("set", tb, null));
        out("keep.undo", WatchSync.keepAfterSignOut("set-undo", tb, null));
        out("keep.effort", WatchSync.keepAfterSignOut("lift-effort", tb, null));
        out("keep.hr", WatchSync.keepAfterSignOut("hr", tb, null));
        out("keep.unstamped", WatchSync.keepAfterSignOut("set", null, null));
        out("keep.hrNow", WatchSync.keepAfterSignOut("hr", ta, ta));
        // CONFIRMED BY A COUNT only on the same profile's today: profile A's deadlifts at 2 sets done never confirm B's set 2.
        List<WatchSync.Sent> sent = new ArrayList<>();
        sent.add(new WatchSync.Sent("s2", "2026-12-21", "deadlift", 2, false, ${j(setB)}, 1000));
        Map<String, Integer> done = new HashMap<>(); done.put("deadlift", 2);
        out("confirm.other", WatchSync.confirm(sent, new HashSet<>(), done, new HashSet<>(), "2026-12-21", ta).size());
        out("confirm.same", WatchSync.confirm(sent, new HashSet<>(), done, new HashSet<>(), "2026-12-21", tb).size());
        out("confirm.id", WatchSync.confirm(sent, new HashSet<>(Arrays.asList("s2")), done, new HashSet<>(), "2026-12-21", ta).size());
        out("confirm.oldPhone", WatchSync.confirm(sent, new HashSet<>(), done, new HashSet<>(), "2026-12-21", null).size());
        // SAID on the watch: waiting for the other profile, not just "open the app".
        out("line.other", WatchSync.pendingLine(sent, "2026-12-21", 1000 + WatchSync.RESEND_AFTER_MS, ta));
        out("line.same", WatchSync.pendingLine(sent, "2026-12-21", 1000 + WatchSync.RESEND_AFTER_MS, tb));
    }
}
`)
  let lines: string[] = []
  try {
    execFileSync('javac', ['-encoding', 'UTF-8', '-d', join(dir, 'out'), ...['WatchSync.java', 'PhoneTimer.java', 'IntervalFlow.java', 'ProfileCheck.java'].map(f => join(src, f))], { stdio: 'pipe' })
    lines = execFileSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', join(dir, 'out'), 'uk.co.personaltrainerapp.wear.ProfileCheck'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim().split(/\r?\n/)
  } catch (e) {
    check('the watch\'s rules compile and run with the JDK', false, String((e as { stderr?: Buffer }).stderr ?? e).slice(0, 600))
  }
  const v: Record<string, string> = Object.fromEntries(lines.map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
  check('W1. the watch reads the profile a today is stamped with, and none from an older phone\'s', v['stamp.today'] === tb && v['stamp.none'] === 'null', v)
  check('W2. HIS REPORT: a set sent again after the phone switched profile keeps the profile it was logged for (it was re-stamped with the new one)', v.resend === tb, v.resend)
  check('W3. a new set, lift answer or start takes the profile of the session it was logged against, not whoever the phone told last',
    v['new.session'] === tb && v['new.effort'] === tb && v['new.start'] === tb, v)
  check('W4. ...only for that day\'s session: another day, a heart rate, or an older phone\'s unstamped today take the told profile',
    v['new.otherDay'] === ta && v['new.hr'] === ta && v['new.oldPhone'] === ta, v)
  check('W5. after a sign-out, switch or new plan, his stamped sets, undos and lift answers stay waiting; heart rate and anything unstamped go',
    v['keep.set'] === 'true' && v['keep.undo'] === 'true' && v['keep.effort'] === 'true' && v['keep.hr'] === 'false' && v['keep.unstamped'] === 'false' && v['keep.hrNow'] === 'true', v)
  check('W6. another profile\'s today with the same lift and as many sets done never confirms the set; the same profile\'s does; a saved id always does; an older phone counts as before',
    v['confirm.other'] === '1' && v['confirm.same'] === '0' && v['confirm.id'] === '0' && v['confirm.oldPhone'] === '0', v)
  check('W7. the watch says a set waits for the other profile, in its own words; the same profile\'s keeps "open the app"',
    v['line.other'] === '1 set waiting · open that profile on your phone' && v['line.same'] === '1 set waiting · open the app on your phone', v)

  // ------------------------------------------------------------------------------------------ the phone's rules, run
  const wb = await import('../src/lib/watch-bridge')
  const ws = await import('../src/lib/watch-session')
  const now = Date.now()
  const ev = (o: Record<string, unknown>) => ({ type: 'set', date: '2026-12-21', exerciseId: 'deadlift', name: 'Deadlift', setNumber: 1, at: now - 60_000, ...o })
  check('P1. a set, undo or lift answer stamped with another profile is held; this profile\'s, an unstamped one, a heart rate or one over 3 days old is not',
    wb.heldForAnotherProfile(ev({ id: 'x', account: tb }), ta, now) && wb.heldForAnotherProfile(ev({ id: 'y', type: 'set-undo', account: tb }), ta, now)
    && wb.heldForAnotherProfile(ev({ id: 'z', type: 'lift-effort', account: tb }), ta, now)
    && !wb.heldForAnotherProfile(ev({ id: 'x', account: ta }), ta, now) && !wb.heldForAnotherProfile(ev({ id: 'x' }), ta, now)
    && !wb.heldForAnotherProfile({ type: 'hr', id: 'h', account: tb, at: now }, ta, now)
    && !wb.heldForAnotherProfile(ev({ id: 'x', account: tb, at: now - wb.HELD_FOR_MS - 1 }), ta, now)
    && wb.heldForAnotherProfile(ev({ id: 'x', account: tb }), null, now))

  // THE MORNING, REPLAYED: the phone open on profile A; the watch's sets for B's session waiting in the phone's inbox.
  type Ev = Record<string, unknown> & { id: string }
  let box: Ev[] = []
  const seen = new Set<string>()
  const published: string[] = []
  const inboxAdd = (e: Ev) => { if (seen.has(e.id)) return; seen.add(e.id); box.push(e) } // WatchInbox.add
  ;(globalThis as { __watchBridgeForTest?: unknown }).__watchBridgeForTest = {
    publishToday: async (json: string) => { published.push(`today:${json}`) },
    publishAccount: async (json: string) => { published.push(`account:${json}`) },
    drain: async () => { const b = box; box = []; return b },
    peek: async () => [...box],
    ack: async (ids: string[]) => { const s = new Set(ids); box = box.filter(e => !s.has(e.id)) },
    onWaiting: async () => () => {},
    status: async () => ({ connected: true }),
  }
  const morning: Ev[] = [1, 2, 3].map(n => ev({ id: `b${n}`, setNumber: n, account: tb, at: now - 600_000 + n }) as Ev)
  morning.push({ type: 'hr', id: 'hrb', account: tb, at: now } as Ev)
  morning.push(ev({ id: 'a1', exerciseId: 'press', name: 'Floor Press', account: ta }) as Ev)
  morning.forEach(inboxAdd)
  let profile = A
  const stop = wb.startWatchBridge(() => ({ profileId: profile, body: { weightKg: 80, age: 40, gender: 'male' } }))
  await sleep(50)
  const queued = () => ws.waitingWatchSets().map(s => s.id).sort().join()
  check('P2. on profile A, only A\'s set is saved; B\'s three sets stay waiting in the phone\'s inbox (they were deleted), B\'s heart rate goes',
    queued() === 'a1' && box.map(e => e.id).sort().join() === 'b1,b2,b3', { queued: queued(), box: box.map(e => e.id) })
  check('P3. ...and the Exercise screen is told how many wait for another profile', wb.watchSetsHeldElsewhere() === 3, wb.watchSetsHeldElsewhere())
  // The watch sends them again (same ids): the phone's inbox ignores them, so the ones it holds are what count.
  morning.slice(0, 3).forEach(inboxAdd)
  check('P4. a resend under the same id adds nothing (WatchInbox), and nothing is lost', box.length === 3)
  // He opens profile B (a new plan, or a switch): B's sets are taken, into B alone.
  stop()
  mem.delete('fitplan_watch_sets')
  profile = B
  const stop2 = wb.startWatchBridge(() => ({ profileId: profile, body: { weightKg: 80, age: 40, gender: 'male' } }))
  await sleep(50)
  check('P5. opened on profile B, B\'s three sets are saved there, once, and nothing is left waiting', queued() === 'b1,b2,b3' && box.length === 0 && wb.watchSetsHeldElsewhere() === 0,
    { queued: queued(), box: box.map(e => e.id) })
  stop2()

  // A sign-out, switch or new plan keeps his stamped sets for their profile; everything else waiting goes.
  box = []; seen.clear()
  ;[ev({ id: 'k1', account: tb }) as Ev, { type: 'hr', id: 'k2', account: tb, at: now } as Ev, ev({ id: 'k3' }) as Ev].forEach(inboxAdd)
  await wb.clearWatchOnSignOut(now)
  check('P6. a sign-out, switch or new plan keeps the sets stamped with a profile; heart rate and unstamped events go', box.map(e => e.id).join() === 'k1', box.map(e => e.id))
  check('P7. ...and the watch is still told to let go of the old profile (today and account roads)', published.filter(p => p.includes('"signedOut":true')).length === 2, published.slice(-2))
  delete (globalThis as { __watchBridgeForTest?: unknown }).__watchBridgeForTest

  // Today's session carries the profile it is for, and the Exercise screen stamps it.
  const pay = JSON.parse(ws.watchTodayPayload({ date: '2026-12-21', title: 'Full Body Strength', estimatedMax: null, rows: [{ id: 'deadlift', name: 'Deadlift', sets: 3, reps: '5', suggestedLoad: '~100kg', restSeconds: 180, done: 0 }], account: tb }) ?? '{}')
  const bare = JSON.parse(ws.watchTodayPayload({ date: '2026-12-21', title: 'Full Body Strength', estimatedMax: null, rows: [{ id: 'deadlift', name: 'Deadlift', sets: 3, reps: '5', suggestedLoad: '~100kg', restSeconds: 180, done: 0 }] }) ?? '{}')
  check('P8. today\'s session names its profile (the watch stamps sets with it); none when not given', pay.account === tb && !('account' in bare))
  const link = strip(read('src/components/exercise/WatchLink.tsx'))
  check('P9. the Exercise screen stamps today\'s session with its own profile', /\.\.\.\(profileId \? \{ account: watchAccountTag\(profileId\) \} : \{\}\)/.test(link))
  check('P10. ...says plainly when the watch\'s sets are another profile\'s, and when one arrived after its day (never dropped unsaid)',
    /held > 0 && <p data-testid="watch-held-elsewhere">\{heldElsewhereLine\(held\)\}<\/p>/.test(link) && /why === 'late' \? lateWords\(set\.date\)/.test(link)
    && /const waiting: NeedYou\[\] = late\.map\(set => \(\{ set, why: 'late' as const \}\)\)/.test(link) && !/dropWatchSets\(sets\.filter\(x => x\.date < today/.test(link) && /const lateOwn: NeedYou\[\] = ownLate\.filter\(x => !x\.undo\)\.map\(set => \(\{ set, why: 'late' as const \}\)\)/.test(link))
  check('P11. the words: how many, why, and what to do', ws.heldElsewhereLine(3) === "Your watch has 3 sets from another profile's session on this phone, so they weren't saved to this one. Open that profile today to save them."
    && ws.lateWords('2026-12-20').startsWith('from Sun 20 Dec reached this phone after its day'), [ws.heldElsewhereLine(3), ws.lateWords('2026-12-20')])
  const app = strip(read('src/App.tsx'))
  const reset = app.slice(app.indexOf("localStorage.removeItem('fitplan_watch_saved')"), app.indexOf("localStorage.removeItem('fitplan_watch_saved')") + 400)
  check('P12. a new plan tells the watch to let go of the old profile', /if \(isPhoneApp\(\)\) void import\('@\/lib\/watch-bridge'\)\.then\(m => m\.clearWatchOnSignOut\(\)\)/.test(reset), reset)
  const linkJ = strip(read(`${W}PhoneLink.java`))
  check('P13. the watch\'s send stamps through stampFor, its sign-out keep through keepAfterSignOut, its confirm with today\'s profile, its line with the told one',
    /event\.put\("account", WatchSync\.stampFor\(/.test(linkJ) && (linkJ.match(/event\.put\("account",/g) ?? []).length === 1 && /WatchSync\.keepAfterSignOut\(/.test(linkJ)
    && /WatchSync\.confirm\(readSent\(app\), acked, done, warm, date, WatchSync\.stampOf\(todayJson\)\)/.test(linkJ) && /WatchSync\.pendingLine\(readSent\(app\), today, System\.currentTimeMillis\(\), told\)/.test(linkJ))

  console.log(`\n${ran} checks ran`)
  if (failures > 0) { console.log(`${failures} failure(s)`); process.exit(1) }
  console.log('A watch set reaches the profile whose session it was, or waits and says so.')
}
main().catch(e => { console.error(e); process.exit(1) })
