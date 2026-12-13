/**
 * THE WATCH FOLLOWS THE PHONE AT ONCE, AND NOTHING WAITS ON THE INTERNET (his report of 13 Dec 2026, his words: "If I
 * swap, add or remove an exercise on the phone, it should automatically immediately appear on the watch. If I start
 * it, start a timer or use a timer on the phone, it should immediately update on the watch ... if you exit the timer on
 * the watch (say you close the app), it's not easy to get back to it ... when you don't have an internet connection,
 * you can't end your workout.").
 *
 *  1. Plan edits reach the watch: today's list (which sends the watch every change) stays live whenever a watch is in
 *     reach, not only for four hours after the watch last spoke.
 *  2. The session's start on the phone reaches the watch, which starts its weights workout as of that moment (so its
 *     rest follows the phone's too); never twice, never after he ended it on the watch.
 *  3. Back into the watch app: a running timer and an ended-but-unsaved cardio workout are where it reopens.
 *  4. Ending with no connection: every read or write in front of an End has a time limit, and the watch's End says
 *     "Saved on watch" while it waits there, never "on your phone".
 *
 * Runs the watch's rules (WatchSync.java, PhoneTimer.java, LiftFlow.java) with the JDK and the phone's in Node, then
 * holds the wiring. Needs `javac` and `java`; without them it fails, never skips.
 */
import { execFileSync } from 'child_process'
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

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

async function main() {
  // ------------------------------------------------------------------------------------- the watch's rules, run
  const PKG = 'uk/co/personaltrainerapp/wear'
  const dir = mkdtempSync(join(tmpdir(), 'watch-live-'))
  const src = join(dir, 'src', PKG)
  mkdirSync(src, { recursive: true })
  for (const f of ['WatchSync.java', 'PhoneTimer.java', 'IntervalFlow.java', 'LiftFlow.java']) copyFileSync(`${W}${f}`, join(src, f))
  writeFileSync(join(src, 'TodayStore.java'), `package uk.co.personaltrainerapp.wear;
final class TodayStore {
    static final class Exercise { String id; String name; int sets; String reps; String load; int restSeconds; boolean perSide; int nextReps = -1; boolean planOnly; int[] warmReps = new int[0]; double[] warmKg = new double[0]; int[] warmN; boolean[] warmSaved; int warmRest; boolean byFeel; double kg = -1; }
}
`)
  writeFileSync(join(src, 'LiveCheck.java'), `package uk.co.personaltrainerapp.wear;
public final class LiveCheck {
    static void out(String k, Object v) { System.out.println(k + "=" + v); }
    public static void main(String[] a) {
        long now = 1_765_620_000_000L, st = now - 120_000L;
        // 2. The phone's start.
        out("start.go", WatchSync.followPhoneStart(st, false, "2026-12-13", "2026-12-13", false, 0, now));
        out("start.none", WatchSync.followPhoneStart(0, false, "2026-12-13", "2026-12-13", false, 0, now));
        out("start.finished", WatchSync.followPhoneStart(st, true, "2026-12-13", "2026-12-13", false, 0, now));
        out("start.otherDay", WatchSync.followPhoneStart(st, false, "2026-12-12", "2026-12-13", false, 0, now));
        out("start.running", WatchSync.followPhoneStart(st, false, "2026-12-13", "2026-12-13", true, 0, now));
        out("start.followed", WatchSync.followPhoneStart(st, false, "2026-12-13", "2026-12-13", false, st, now));
        out("start.newAfterFollowed", WatchSync.followPhoneStart(st + 1, false, "2026-12-13", "2026-12-13", false, st, now));
        out("start.old", WatchSync.followPhoneStart(now - WatchSync.FOLLOW_START_MAX_AGE_MS, false, "2026-12-13", "2026-12-13", false, 0, now));
        out("start.nearlyOld", WatchSync.followPhoneStart(now - WatchSync.FOLLOW_START_MAX_AGE_MS + 1, false, "2026-12-13", "2026-12-13", false, 0, now));
        out("start.ahead", WatchSync.followPhoneStart(now + 120_000L, false, "2026-12-13", "2026-12-13", false, 0, now));
        out("start.skewAhead", WatchSync.followPhoneStart(now + 30_000L, false, "2026-12-13", "2026-12-13", false, 0, now));
        out("start.nullDate", WatchSync.followPhoneStart(st, false, null, "2026-12-13", false, 0, now));
        // 3. Reopening on a timer.
        PhoneTimer.State run = new PhoneTimer.State(); run.kind = "countdown"; run.running = true; run.startedAt = now - 10_000; run.countdownMs = 60_000;
        PhoneTimer.State paused = new PhoneTimer.State(); paused.kind = "stopwatch"; paused.running = false; paused.elapsedMs = 42_000;
        PhoneTimer.State over = new PhoneTimer.State(); over.kind = "countdown"; over.running = true; over.startedAt = now - 120_000; over.countdownMs = 60_000;
        PhoneTimer.State doneFlag = new PhoneTimer.State(); doneFlag.kind = "round"; doneFlag.done = true; doneFlag.rounds = 2; doneFlag.work = 20; doneFlag.rest = 10; doneFlag.elapsedMs = 60_000;
        PhoneTimer.State off = new PhoneTimer.State();
        out("reopen.running", PhoneTimer.reopenOn(run, now)); out("reopen.paused", PhoneTimer.reopenOn(paused, now));
        out("reopen.over", PhoneTimer.reopenOn(over, now)); out("reopen.done", PhoneTimer.reopenOn(doneFlag, now));
        out("reopen.off", PhoneTimer.reopenOn(off, now)); out("reopen.null", PhoneTimer.reopenOn(null, now));
        // 4. What End says.
        out("saved.sent", String.join("|", LiftFlow.savedWords(true, 0, "It's logged on your phone.")));
        out("saved.waiting", String.join("|", LiftFlow.savedWords(true, 3, "It's logged on your phone.")));
        out("saved.out", String.join("|", LiftFlow.savedWords(false, 3, "It's logged on your phone.")));
        out("saved.old", String.join("|", LiftFlow.savedWords(true, "Your sets are on your phone.")));
    }
}
`)
  let lines: string[] = []
  try {
    const files = ['WatchSync.java', 'PhoneTimer.java', 'IntervalFlow.java', 'LiftFlow.java', 'TodayStore.java', 'LiveCheck.java'].map(f => join(src, f))
    execFileSync('javac', ['-encoding', 'UTF-8', '-d', join(dir, 'out'), ...files], { stdio: 'pipe' })
    lines = execFileSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', join(dir, 'out'), 'uk.co.personaltrainerapp.wear.LiveCheck'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim().split(/\r?\n/)
  } catch (e) {
    check('the watch\'s rules compile and run with the JDK', false, String((e as { stderr?: Buffer }).stderr ?? e).slice(0, 600))
  }
  const v: Record<string, string> = Object.fromEntries(lines.map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))

  check('2a. a phone session started today, not finished, with nothing running on the watch, is followed', v['start.go'] === 'true', v)
  check('2b. ...never with no start, a finished one, another day\'s, or one the watch has no date for', v['start.none'] === 'false' && v['start.finished'] === 'false' && v['start.otherDay'] === 'false' && v['start.nullDate'] === 'false', v)
  check('2c. ...never over a workout already running on the watch', v['start.running'] === 'false', v)
  check('2d. ...never the same phone start twice (a workout he ended on the watch stays ended); a new start is followed', v['start.followed'] === 'false' && v['start.newAfterFollowed'] === 'true', v)
  check('2e. ...never one six hours old or more; one a moment under is', v['start.old'] === 'false' && v['start.nearlyOld'] === 'true', v)
  check('2f. ...a start up to a minute ahead (clock difference) is followed; two minutes ahead is not', v['start.skewAhead'] === 'true' && v['start.ahead'] === 'false', v)
  check('3a. the app reopens on a phone timer running or paused', v['reopen.running'] === 'true' && v['reopen.paused'] === 'true', v)
  check('3b. ...never on one that has finished (by its clock or its flag), or none', v['reopen.over'] === 'false' && v['reopen.done'] === 'false' && v['reopen.off'] === 'false' && v['reopen.null'] === 'false', v)
  check('4a. End says "Saved" and the phone\'s line once nothing waits on the watch', v['saved.sent'] === "Saved|It's logged on your phone.", v)
  check('4b. ..."Saved on watch" while it still waits there, never "on your phone"', v['saved.waiting'] === "Saved on watch|It goes to your phone when it's back in reach." && !/phone\./.test(v['saved.waiting']?.split('|')[0] ?? 'phone.'), v)
  check('4c. ...and "Not saved" with nobody signed in, whatever waits; the old two-word call reads as nothing waiting', v['saved.out'] === 'Not saved|Sign in on your phone.' && v['saved.old'] === 'Saved|Your sets are on your phone.', v)

  // ------------------------------------------------------------------------------------- the phone's rules, run
  const sync = await import('../src/lib/watch-sync')
  const now = 1_765_620_000_000
  check('1a. today\'s list stays live with a watch in reach that has run our app here, however long since it spoke',
    sync.keepExerciseLive(true, now - 3 * 24 * 3600_000, now, true) && !sync.keepExerciseLive(true, now - 3 * 24 * 3600_000, now, false))
  check('1b. ...never on the website, never with our watch app never heard on this phone, connected or not',
    !sync.keepExerciseLive(false, now, now, true) && !sync.keepExerciseLive(true, null, now, true))
  check('1c. ...and still for four hours after the watch last spoke, with none connected', sync.keepExerciseLive(true, now - 3_600_000, now) && !sync.keepExerciseLive(true, now - sync.WATCH_LIVE_MS, now))
  check('2g. the phone sends its session\'s start while it runs; nothing idle, finished or unread',
    sync.phoneStartForWatch('running', new Date(now).toISOString()) === now && sync.phoneStartForWatch('finished', new Date(now).toISOString()) === null
    && sync.phoneStartForWatch('idle', new Date(now).toISOString()) === null && sync.phoneStartForWatch('running', null) === null && sync.phoneStartForWatch('running', 'nonsense') === null)
  const session = await import('../src/lib/watch-session')
  const row = { id: 'bench', name: 'Bench Press', sets: 3, reps: '8', suggestedLoad: '80 kg', restSeconds: 90, done: 0 }
  const base = { date: '2026-12-13', title: 'Push', estimatedMax: null, rows: [row] }
  const withStart = JSON.parse(session.watchTodayPayload({ ...base, started: now }) ?? '{}')
  const finished = JSON.parse(session.watchTodayPayload({ ...base, started: now, finished: true }) ?? '{}')
  const idle = JSON.parse(session.watchTodayPayload({ ...base, started: null }) ?? '{}')
  check('2h. today\'s note carries the start the watch follows; none when idle; none once finished', withStart.started === now && !('started' in idle) && !('started' in finished) && finished.finished === true, { withStart, idle, finished })

  const limit = await import('../src/lib/time-limit')
  const never = new Promise<string>(() => {})
  const t0 = Date.now()
  const late = await limit.withinTime(never, 50).then(() => 'resolved', () => 'timed out')
  const quick = await limit.withinTime(Promise.resolve('yes'), 50)
  const fails = await limit.withinTime(Promise.reject(new Error('no')), 1000).then(() => 'resolved', (e: Error) => e.message)
  check('4d. a request that never answers is given up on at its limit; an answer or a failure inside it passes through unchanged',
    late === 'timed out' && Date.now() - t0 < 1000 && quick === 'yes' && fails === 'no', { late, quick, fails })
  check('4e. the limit is seconds, not a minute: past it the phone carries on', limit.END_PATH_LIMIT_MS >= 3000 && limit.END_PATH_LIMIT_MS <= 15000, limit.END_PATH_LIMIT_MS)

  // --------------------------------------------------------------------------------------------- the wiring
  const appT = strip(read('src/App.tsx')), bridgeT = strip(read('src/lib/watch-bridge.ts')), linkT = strip(read('src/components/exercise/WatchLink.tsx'))
  check('W1. App asks whether a watch is in reach (only once our watch app has been heard) and keeps the list live on the answer, on open, on return and each minute',
    /if \(seen == null\) return\s*void import\('@\/lib\/watch-bridge'\)\.then\(m => m\.watchConnected\(\)\)\.then\(connected => \{\s*if \(!gone\) setExerciseLive\(keepExerciseLive\(true, watchLastSeen\(\), Date\.now\(\), connected\)\)/.test(appT)
    && /document\.addEventListener\('visibilitychange', onVisible\)/.test(appT) && /setInterval\(check, 60_000\)/.test(appT))
  check('W2. "in reach" is the phone link\'s own connected answer, false on any failure', /export async function watchConnected\(\): Promise<boolean> \{[\s\S]{0,120}try \{ return \(await a\.status\(\)\)\.connected === true \} catch \{ return false \}/.test(bridgeT))
  check('W3. the list sends its session\'s start with today\'s note', /started: phoneStartForWatch\(status, startedAtIso\)/.test(linkT) && /startedAtIso, restEndsAt/.test(linkT))
  const lis = strip(read(`${W}TodayListenerService.java`)), act = strip(read(`${W}MainActivity.java`)), svc = strip(read(`${W}WorkoutService.java`)), store = strip(read(`${W}TodayStore.java`))
  check('W4. the watch notes a phone start already part of its workout, and otherwise brings the app up once per start when it should follow',
    /if \(phoneStart > 0 && WorkoutService\.LIVE\.running && "lift"\.equals\(WorkoutService\.LIVE\.kind\)\) TodayStore\.followedStart\(this, phoneStart\);/.test(lis)
    && /phoneStart != TodayStore\.startWoken\(this\)\s*&& WatchSync\.followPhoneStart\(phoneStart,[\s\S]{0,300}\) \{\s*TodayStore\.startWoken\(this, phoneStart\);\s*wakeForSession\(this, json\);/.test(lis)
    && lis.indexOf('TodayStore.save(this, json);') < lis.indexOf('TodayStore.phoneStarted(json)'))
  const follow = act.slice(act.indexOf('private boolean followPhoneStart()'), act.indexOf('private void showLift()'))
  check('W5. the screen follows it: by the same rule, marked followed, started as of the phone\'s start on the watch\'s clock, never without heart permission',
    /WatchSync\.followPhoneStart\(started,/.test(follow) && /!hasHeartPermission\(\)\) return false;/.test(follow) && /TodayStore\.followedStart\(this, started\);\s*WorkoutService\.startFromPhone\(this, s\.title, PhoneLink\.toWatch\(this, started\)\);/.test(follow))
  check('W6. ...on every resume (before the running check) and whenever a today arrives with the app open',
    /PhoneLink\.flush\(this\);\s*followPhoneStart\(\);\s*WorkoutService\.Live l = WorkoutService\.LIVE;/.test(act) && /if \(a\.followPhoneStart\(\)\) \{/.test(act))
  check('W7. a start from the phone keeps its moment, follows the phone\'s rest at once, and never sends a lift-start back',
    /l\.startedAt = startedAt > 0 && startedAt <= nowWall \? startedAt : nowWall;/.test(svc) && /if \(fromPhone\) followTodayRest\(this\);/.test(svc) && /\} else if \("lift"\.equals\(kind\) && !fromPhone\) \{/.test(svc)
    && /putExtra\(EXTRA_STARTED_AT, watchStartedAt\)\.putExtra\(EXTRA_FROM_PHONE, true\)/.test(svc) && /static long phoneStarted\(String json\)/.test(store))
  const resume = act.slice(act.indexOf('protected void onResume()'), act.indexOf('protected void onNewIntent('))
  check('W8. reopening: an ended, unsaved cardio workout lands on Save; with nothing running, a live timer lands on the timer, else the home',
    /\} else if \(l\.unsaved && "cardio"\.equals\(l\.kind\) && screen != Screen\.CARDIO_DONE && screen != Screen\.EFFORT && screen != Screen\.SETUP\) \{\s*showCardioDone\(\);/.test(resume)
    && /if \(PhoneTimer\.reopenOn\(TodayStore\.readTimer\(this\), PhoneLink\.phoneNow\(this\)\)\) showTimer\(\); else showHome\(\);/.test(resume))
  check('W9. "unsaved" is set at a cardio End, cleared at a start, a save and a discard',
    /l\.running = false;\s*l\.unsaved = "cardio"\.equals\(l\.kind\);/.test(svc) && /l\.pausedAt = 0; l\.pausedMs = 0; l\.unsaved = false;/.test(svc)
    && /private void logCardio\(String effort, int zone\) \{\s*WorkoutService\.LIVE\.unsaved = false;/.test(act) && /discard\.setOnClickListener\(v -> \{ WorkoutService\.LIVE\.unsaved = false; showHome\(\); \}\);/.test(act))
  check('W10. both Ends say what is still waiting on the watch, and say it again when the phone is heard',
    (act.match(/showSaved\(/g) ?? []).length >= 3 && /drawSaved\(sent \? PhoneLink\.waiting\(this\) : 0\);/.test(act) && /else if \(a\.screen == Screen\.SENT && a\.savedSent\)/.test(act) && !/LiftFlow\.savedWords\(sent, "It's logged/.test(act))
  const sess = strip(read('src/hooks/useActiveSession.tsx')), sets = strip(read('src/lib/set-log-store.ts')), cardio = strip(read('src/lib/cardio-log-store.ts')), zones = strip(read('src/hooks/useZoneBasis.ts'))
  check('W11. Finish\'s server close has a time limit (past it: a failed close, finished here, retried later)',
    /const sessionId = await withinTime\(ensureSessionSynced\(identity\.profileId, identity\.date, 'training'\)\)/.test(sess) && /await withinTime\(markSessionCompleted\(sessionId,/.test(sess))
  const fetch = sets.slice(sets.indexOf('async function fetchServerSets('), sets.indexOf('function settleRead('))
  check('W12. the day\'s sets read (Finish reads it) and the cardio read (a watch End and the End card read it) have time limits; the End card\'s zone read too',
    (fetch.match(/await withinTime\(supabase/g) ?? []).length === 2 && /await withinTime\(query\.order\('completed_at'/.test(cardio) && /withinTime\(readZoneBasis\(profileId, date\)\)\.then\(/.test(zones))

  // The gate's detectors, proven on the shape they must reject.
  check('the gate can fail: W12 rejects a set read with no limit', !((('const { data } = await supabase.from(x)').match(/await withinTime\(supabase/g) ?? []).length === 2))

  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
}

main().catch(e => { console.error(e); process.exit(1) })
