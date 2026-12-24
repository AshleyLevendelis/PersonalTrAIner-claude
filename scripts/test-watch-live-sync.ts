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

const resumeOf = (a: string) => a.slice(a.indexOf('protected void onResume()'), a.indexOf('protected void onNewIntent('))

async function main() {
  // ------------------------------------------------------------------------------------- the watch's rules, run
  const PKG = 'uk/co/personaltrainerapp/wear'
  const dir = mkdtempSync(join(tmpdir(), 'watch-live-'))
  const src = join(dir, 'src', PKG)
  mkdirSync(src, { recursive: true })
  for (const f of ['WatchSync.java', 'PhoneTimer.java', 'IntervalFlow.java', 'LiftFlow.java']) copyFileSync(`${W}${f}`, join(src, f))
  writeFileSync(join(src, 'TodayStore.java'), `package uk.co.personaltrainerapp.wear;
final class TodayStore {
    static final class Exercise { String id; String name; int sets; String reps; String load; int restSeconds; boolean perSide; int nextReps = -1; boolean planOnly; int[] warmReps = new int[0]; double[] warmKg = new double[0]; int[] warmN; boolean[] warmSaved; int warmRest; boolean byFeel; double kg = -1; String part = ""; }
}
`)
  writeFileSync(join(src, 'LiveCheck.java'), `package uk.co.personaltrainerapp.wear;
public final class LiveCheck {
    static void out(String k, Object v) { System.out.println(k + "=" + v); }
    public static void main(String[] a) {
        long now = 1_765_620_000_000L, st = now - 120_000L;
        // 2. The phone's start: one rule (phoneStartFollow) for the screen, the home's Start and the listener's wake.
        String d = "2026-12-13";
        out("start.go", WatchSync.phoneStartFollow(st, false, d, d, false, false, 0, now));
        out("start.none", WatchSync.phoneStartFollow(0, false, d, d, false, false, 0, now));
        out("start.finished", WatchSync.phoneStartFollow(st, true, d, d, false, false, 0, now));
        out("start.otherDay", WatchSync.phoneStartFollow(st, false, "2026-12-12", d, false, false, 0, now));
        out("start.busyWorkout", WatchSync.phoneStartFollow(st, false, d, d, true, false, 0, now));
        out("start.busyWorkoutAndScreen", WatchSync.phoneStartFollow(st, false, d, d, true, true, 0, now));
        out("start.followed", WatchSync.phoneStartFollow(st, false, d, d, false, false, st, now));
        // The watch's OWN start, read back by the phone a few seconds off (the clock difference): the same start.
        out("start.ownBack", WatchSync.phoneStartFollow(st, false, d, d, false, false, st - 3_000L, now));
        out("start.ownBackLate", WatchSync.phoneStartFollow(st, false, d, d, false, false, st + WatchSync.FOLLOW_MATCH_MS, now));
        out("start.newAfterFollowed", WatchSync.phoneStartFollow(st, false, d, d, false, false, st - WatchSync.FOLLOW_MATCH_MS - 1, now));
        out("start.old", WatchSync.phoneStartFollow(now - WatchSync.FOLLOW_START_MAX_AGE_MS, false, d, d, false, false, 0, now));
        out("start.nearlyOld", WatchSync.phoneStartFollow(now - WatchSync.FOLLOW_START_MAX_AGE_MS + 1, false, d, d, false, false, 0, now));
        out("start.stale", WatchSync.phoneStartFollow(now - WatchSync.FOLLOW_AUTO_MS, false, d, d, false, false, 0, now));
        out("start.fresh", WatchSync.phoneStartFollow(now - WatchSync.FOLLOW_AUTO_MS + 1, false, d, d, false, false, 0, now));
        out("start.busyScreen", WatchSync.phoneStartFollow(st, false, d, d, false, true, 0, now));
        out("start.ahead", WatchSync.phoneStartFollow(now + 120_000L, false, d, d, false, false, 0, now));
        out("start.skewAhead", WatchSync.phoneStartFollow(now + 30_000L, false, d, d, false, false, 0, now));
        out("start.nullDate", WatchSync.phoneStartFollow(st, false, null, d, false, false, 0, now));
        out("auto", WatchSync.FOLLOW_AUTO); out("ask", WatchSync.FOLLOW_ASK); out("none", WatchSync.FOLLOW_NONE);
        StringBuilder timerBusy = new StringBuilder(), startBusy = new StringBuilder();
        for (String sc : new String[] { "HOME", "NEXT", "LOG", "EDIT", "REST", "SUMMARY", "LIST", "CARDIO_START", "CARDIO", "PAUSED", "CARDIO_DONE", "EFFORT", "SENT", "TIMER", "TIMERS", "SETUP", "HOLD" }) {
            if (WatchSync.busyScreen(sc, false)) timerBusy.append(sc).append(',');
            if (WatchSync.busyScreen(sc, true)) startBusy.append(sc).append(',');
        }
        out("busy.timer", timerBusy); out("busy.start", startBusy);
        // 3. Reopening on a timer.
        PhoneTimer.State run = new PhoneTimer.State(); run.kind = "countdown"; run.running = true; run.startedAt = now - 10_000; run.countdownMs = 60_000;
        PhoneTimer.State paused = new PhoneTimer.State(); paused.kind = "stopwatch"; paused.running = false; paused.elapsedMs = 42_000;
        PhoneTimer.State over = new PhoneTimer.State(); over.kind = "countdown"; over.running = true; over.startedAt = now - 120_000; over.countdownMs = 60_000;
        PhoneTimer.State doneFlag = new PhoneTimer.State(); doneFlag.kind = "round"; doneFlag.done = true; doneFlag.rounds = 2; doneFlag.work = 20; doneFlag.rest = 10; doneFlag.elapsedMs = 60_000;
        PhoneTimer.State off = new PhoneTimer.State();
        PhoneTimer.State pausedOld = new PhoneTimer.State(); pausedOld.kind = "stopwatch"; pausedOld.running = false; pausedOld.elapsedMs = 42_000; pausedOld.changedAt = now - PhoneTimer.REOPEN_PAUSED_MAX_MS;
        PhoneTimer.State pausedRecent = new PhoneTimer.State(); pausedRecent.kind = "lap"; pausedRecent.running = false; pausedRecent.elapsedMs = 42_000; pausedRecent.changedAt = now - PhoneTimer.REOPEN_PAUSED_MAX_MS + 60_000;
        PhoneTimer.State countingOld = new PhoneTimer.State(); countingOld.kind = "stopwatch"; countingOld.running = true; countingOld.startedAt = now - PhoneTimer.REOPEN_COUNTING_MAX_MS;
        PhoneTimer.State countingRecent = new PhoneTimer.State(); countingRecent.kind = "lap"; countingRecent.running = true; countingRecent.startedAt = now - 3_600_000L;
        out("reopen.pausedOld", PhoneTimer.reopenOn(pausedOld, now)); out("reopen.pausedRecent", PhoneTimer.reopenOn(pausedRecent, now));
        out("reopen.countingOld", PhoneTimer.reopenOn(countingOld, now)); out("reopen.countingRecent", PhoneTimer.reopenOn(countingRecent, now));
        out("reopen.running", PhoneTimer.reopenOn(run, now)); out("reopen.paused", PhoneTimer.reopenOn(paused, now));
        out("reopen.over", PhoneTimer.reopenOn(over, now)); out("reopen.done", PhoneTimer.reopenOn(doneFlag, now));
        out("reopen.off", PhoneTimer.reopenOn(off, now)); out("reopen.null", PhoneTimer.reopenOn(null, now));
        // 4. What End says.
        out("saved.sent", String.join("|", LiftFlow.savedWords(true, 0, "", "It's logged on your phone.")));
        out("saved.waiting", String.join("|", LiftFlow.savedWords(true, 3, "", "It's logged on your phone.")));
        out("saved.out", String.join("|", LiftFlow.savedWords(false, 3, "", "It's logged on your phone.")));
        out("saved.left", String.join("|", LiftFlow.savedWords(true, 0, "2 sets waiting · open the app on your phone", "Your sets are on your phone.")) + "/" + String.join("|", LiftFlow.savedWords(true, 0, LiftFlow.OPEN_TO_LOG, "It's logged on your phone.")));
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
    check('the watch\'s rules compile and run with the JDK', false, String((e as { stderr?: Buffer }).stderr ?? e).replace(/Picked up[^\n]*\n/g, "").slice(0, 600))
  }
  const v: Record<string, string> = Object.fromEntries(lines.map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))

  const AUTO = v['auto'], ASK = v['ask'], NONE = v['none']
  check('2a. a fresh phone start today, not finished, nothing running or unsaved, no busy screen: followed at once', v['start.go'] === AUTO && AUTO !== ASK && AUTO !== NONE, v)
  check('2b. ...never with no start, a finished one, another day\'s, or one the watch has no date for', [v['start.none'], v['start.finished'], v['start.otherDay'], v['start.nullDate']].every(x => x === NONE), v)
  check('2c. ...never over a workout running OR ENDED UNSAVED here, busy screen or not (review item 1)', v['start.busyWorkout'] === NONE && v['start.busyWorkoutAndScreen'] === NONE, v)
  check('2d. ...never the same phone start twice; a start clearly after it is followed', v['start.followed'] === NONE && v['start.newAfterFollowed'] === AUTO, v)
  check('2d2. ...nor the watch\'s own start read back by the phone a few seconds off (review item 2: no phantom workout after an End here)', v['start.ownBack'] === NONE && v['start.ownBackLate'] === NONE, v)
  check('2e. ...never one six hours old or more; one a moment under is still offered', v['start.old'] === NONE && v['start.nearlyOld'] === ASK, v)
  check('2e2. ...over five minutes old it is ASKED about, never started by itself; a moment under five it is followed (review item 5)', v['start.stale'] === ASK && v['start.fresh'] === AUTO, v)
  check('2e3. ...a busy screen asks rather than takes over', v['start.busyScreen'] === ASK, v)
  check('2f. ...a start up to a minute ahead (clock difference) is followed; two minutes ahead is not', v['start.skewAhead'] === AUTO && v['start.ahead'] === NONE, v)
  check('2i. one busy-screen rule: the timer never takes an edit, cardio, its Save or effort, a summary, a saved note or a hold; a start also leaves the timers, a setup, a cardio start and the list',
    v['busy.timer'] === 'EDIT,SUMMARY,CARDIO,PAUSED,CARDIO_DONE,EFFORT,SENT,HOLD,' && v['busy.start'] === 'EDIT,SUMMARY,LIST,CARDIO_START,CARDIO,PAUSED,CARDIO_DONE,EFFORT,SENT,TIMERS,SETUP,HOLD,', v)
  check('3a. the app reopens on a phone timer running or paused', v['reopen.running'] === 'true' && v['reopen.paused'] === 'true', v)
  check('3c. ...never on a paused timer untouched for two hours, or a stopwatch or lap timer counting for six (review item 8)',
    v['reopen.pausedOld'] === 'false' && v['reopen.pausedRecent'] === 'true' && v['reopen.countingOld'] === 'false' && v['reopen.countingRecent'] === 'true', v)
  check('3b. ...never on one that has finished (by its clock or its flag), or none', v['reopen.over'] === 'false' && v['reopen.done'] === 'false' && v['reopen.off'] === 'false' && v['reopen.null'] === 'false', v)
  check('4a. End says "Saved" and the phone\'s line once nothing waits on the watch', v['saved.sent'] === "Saved|It's logged on your phone.", v)
  check('4b. ..."Saved on watch" while it still waits there, never "on your phone"', v['saved.waiting'] === "Saved on watch|It goes to your phone when it's back in reach." && !/phone\./.test(v['saved.waiting']?.split('|')[0] ?? 'phone.'), v)
  check('4b2. (23 Dec 2026) ...and what the phone has been sent and not saved (its app closed) is never "on your phone" either: it says what to do', v['saved.left'] === 'Saved on watch|2 sets waiting · open the app on your phone/Saved on watch|Open the app on your phone to log it.', v)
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
  check('2g2. ...and none while the watch\'s End waits for this phone\'s Finish (review item 2)',
    sync.phoneStartForWatch('running', new Date(now).toISOString(), true) === null && sync.phoneStartForWatch('running', new Date(now).toISOString(), false) === now)
  const session = await import('../src/lib/watch-session')
  const row = { id: 'bench', name: 'Bench Press', sets: 3, reps: '8', suggestedLoad: '80 kg', restSeconds: 90, done: 0 }
  const base = { date: '2026-12-13', title: 'Push', estimatedMax: null, rows: [row] }
  const withStart = JSON.parse(session.watchTodayPayload({ ...base, started: now }) ?? '{}')
  const finished = JSON.parse(session.watchTodayPayload({ ...base, started: now, finished: true }) ?? '{}')
  const idle = JSON.parse(session.watchTodayPayload({ ...base, started: null }) ?? '{}')
  check('2h. today\'s note carries the start the watch follows; none when idle; none once finished', withStart.started === now && !('started' in idle) && !('started' in finished) && finished.finished === true, { withStart, idle, finished })

  // RE-REVIEW ITEM 2: End on the watch, then Continue there. The newer start is a resume: the End no longer stands.
  const end = { date: '2026-12-13', endedAt: now }
  check('2i. a watch start at or after its own End (same day) supersedes it; an earlier start, another day or nothing does not',
    session.watchFinishSuperseded(end, { date: '2026-12-13', startedAt: now + 5_000 }) && session.watchFinishSuperseded(end, { date: '2026-12-13', startedAt: now })
    && !session.watchFinishSuperseded(end, { date: '2026-12-13', startedAt: now - 1 }) && !session.watchFinishSuperseded(end, { date: '2026-12-14', startedAt: now + 5_000 })
    && !session.watchFinishSuperseded(null, { date: '2026-12-13', startedAt: now + 5_000 }) && !session.watchFinishSuperseded(end, null))
  {
    const bridgeS = strip(read('src/lib/watch-bridge.ts'))
    const liftStart = bridgeS.slice(bridgeS.indexOf("e.type === 'lift-start'"), bridgeS.indexOf("e.type === 'rest'"))
    const liftEnd = bridgeS.slice(bridgeS.indexOf("e.type === 'lift-end'"), bridgeS.indexOf("e.type === 'route'"))
    check('2j. the phone applies it: a lift-start that supersedes the pending End clears it (so "finished" stops going to the watch); both times on the phone\'s clock',
      /const start = \{ date: e\.date, startedAt: phoneTimeOf\(e, num\(e\.startedAt\)!\) \}/.test(liftStart)
      && /if \(watchFinishSuperseded\(pendingWatchFinish\(\), \{ \.\.\.start, startedAt: num\(e\.resumedAt\) != null \? phoneTimeOf\(e, num\(e\.resumedAt\)!\) : start\.startedAt \}\)\) noteWatchFinish\(null\)/.test(liftStart)
      && /endedAt: num\(e\.endedAt\) != null \? phoneTimeOf\(e, num\(e\.endedAt\)!\) : Date\.now\(\)/.test(liftEnd))
  }

  const limit = await import('../src/lib/time-limit')
  const never = new Promise<string>(() => {})
  const t0 = Date.now()
  const late = await limit.withinTime(never, 50).then(() => 'resolved', () => 'timed out')
  const quick = await limit.withinTime(Promise.resolve('yes'), 50)
  const fails = await limit.withinTime(Promise.reject(new Error('no')), 1000).then(() => 'resolved', (e: Error) => e.message)
  check('4d. a request that never answers is given up on at its limit; an answer or a failure inside it passes through unchanged',
    late === 'timed out' && Date.now() - t0 < 1000 && quick === 'yes' && fails === 'no', { late, quick, fails })
  // One budget across several requests (review item 6): the second gets what the first left, never a fresh limit.
  const within = limit.endBudget(120)
  const b0 = Date.now()
  await within(new Promise(r => setTimeout(r, 80)))
  const second = await within(never).then(() => 'resolved', (e: unknown) => (e instanceof limit.TimedOut ? 'timed out' : 'other'))
  const took = Date.now() - b0
  check('4f. requests in front of one End share ONE budget: the second times out when the first spent most of it, and says it timed out (not failed)',
    second === 'timed out' && took < 200, { second, took })
  check('4e. the limit is seconds, not a minute: past it the phone carries on', limit.END_PATH_LIMIT_MS >= 3000 && limit.END_PATH_LIMIT_MS <= 15000, limit.END_PATH_LIMIT_MS)

  // --------------------------------------------------------------------------------------------- the wiring
  const appT = strip(read('src/App.tsx')), bridgeT = strip(read('src/lib/watch-bridge.ts')), linkT = strip(read('src/components/exercise/WatchLink.tsx'))
  check('W1. App asks whether a watch is in reach (only once our watch app has been heard) and keeps the list live on the answer, on open, on return and each minute',
    /if \(seen == null\) return\s*void import\('@\/lib\/watch-bridge'\)\.then\(m => m\.watchConnected\(\)\)\.then\(connected => \{\s*connectedNow = connected\s*if \(!gone\) setExerciseLive\(keepExerciseLive\(true, watchLastSeen\(\), Date\.now\(\), connected\)\)/.test(appT)
    && /document\.addEventListener\('visibilitychange', onVisible\)/.test(appT) && /setInterval\(check, 60_000\)/.test(appT))
  // NO FLICKER (review item 3): every setExerciseLive inside the check passes a connected answer, the last known one
  // before the new one lands. Read off every call, so a three-argument call anywhere in it fails.
  const liveCheck = appT.slice(appT.indexOf('let connectedNow = false'), appT.indexOf("globalThis.addEventListener?.(WATCH_SEEN, check)"))
  const liveCalls = liveCheck.match(/setExerciseLive\(keepExerciseLive\((?:[^()]|\(\))*\)\)/g) ?? []
  const fourArgs = (c: string) => /keepExerciseLive\(true, [^,]+, Date\.now\(\), (connectedNow|connected)\)/.test(c)
  check('W1b. the list never flickers false-then-true: each check draws it with the last known "in reach" answer first',
    liveCalls.length === 2 && liveCalls.every(fourArgs) && /setExerciseLive\(keepExerciseLive\(true, seen, Date\.now\(\), connectedNow\)\)/.test(liveCheck), liveCalls)
  check('the gate can fail: W1b rejects the three-argument call that flickered', !fourArgs('setExerciseLive(keepExerciseLive(true, seen, Date.now()))'))
  check('W2. "in reach" is the phone link\'s own connected answer, false on any failure', /export async function watchConnected\(\): Promise<boolean> \{[\s\S]{0,120}try \{ return \(await a\.status\(\)\)\.connected === true \} catch \{ return false \}/.test(bridgeT))
  check('W3. the list sends its session\'s start with today\'s note, none while the watch\'s End waits here, and that End reads to the watch as finished',
    /started: instead \? \(endedOnWatch \? null : own!\.started\) : phoneStartForWatch\(status, startedAtIso, endedOnWatch\)/.test(linkT) && /startedAtIso, restEndsAt/.test(linkT)
    // WA1: his own workout today ends as its own (instead); the plan's session as before.
    && /finished: instead \? own!\.finished \|\| endedOnWatch : finished \|\| endedOnWatch,/.test(linkT) && /started: instead \? \(endedOnWatch \? null : own!\.started\)/.test(linkT) && /setEndedOnWatch\(pendingWatchFinish\(\)\?\.date === today\); f\(\); return subscribeWatchSets\(f\)/.test(linkT))
  const lis = strip(read(`${W}TodayListenerService.java`)), act = strip(read(`${W}MainActivity.java`)), svc = strip(read(`${W}WorkoutService.java`)), store = strip(read(`${W}TodayStore.java`))
  check('W4. the watch notes a phone start already part of its workout, and otherwise wakes once per start only for a FRESH one, by the same rule, never over a running or unsaved workout, never without heart permission',
    /if \(phoneStart > 0 && WorkoutService\.LIVE\.running && "lift"\.equals\(WorkoutService\.LIVE\.kind\)\) TodayStore\.followedStart\(this, phoneStart\);/.test(lis)
    && /phoneStart != TodayStore\.startWoken\(this\) && MainActivity\.heartAllowed\(this\)\s*&& WatchSync\.phoneStartFollow\(phoneStart,[\s\S]{0,200}WorkoutService\.LIVE\.running \|\| WorkoutService\.LIVE\.unsaved, false,[\s\S]{0,120}\) == WatchSync\.FOLLOW_AUTO\) \{\s*TodayStore\.startWoken\(this, phoneStart\);\s*wakeForSession\(this, json\);/.test(lis)
    && lis.indexOf('TodayStore.save(this, json);') < lis.indexOf('TodayStore.phoneStarted(json)'))
  const follow = act.slice(act.indexOf('private boolean followPhoneStart()'), act.indexOf('private void showLift()'))
  check('W5. the screen follows it by the one rule (running OR unsaved, its busy screens), only when AUTO; joining marks it followed and starts as of the phone\'s start, never without heart permission',
    /if \(phoneStartFollow\(WatchSync\.busyScreen\(cardioIsHome && !choosing\(\) \? "HOME" : screen\.name\(\), true\)\) != WatchSync\.FOLLOW_AUTO\) return false;\s*return joinPhoneStart\(\);/.test(follow)
    && /WatchSync\.phoneStartFollow\(TodayStore\.phoneStarted\(json\),[\s\S]{0,200}l\.running \|\| l\.unsaved, screenBusy,/.test(follow)
    && /!hasHeartPermission\(\)\) return false;/.test(follow) && /TodayStore\.followedStart\(this, started\);\s*if \(!WorkoutService\.startFromPhone\(this, s\.title, PhoneLink\.toWatch\(this, started\)\)\) \{[\s\S]{0,200}\}\s*showLift\(\);/.test(follow))
  // RE-REVIEW ITEM 1: a stopped screen is still `open`, and a foreground start from it crashed the app. Joining needs the
  // screen ON SCREEN (set in onResume, cleared in onPause); a refused start is caught, un-followed, and asked about.
  const pauseW13 = act.slice(act.indexOf('protected void onPause()'), act.indexOf('private final OnBackPressedCallback back'))
  const startFP = svc.slice(svc.indexOf('static boolean startFromPhone('), svc.indexOf('static void startPlanned('))
  check('W13. a phone start is joined only while the watch screen is ON SCREEN: set on resume, cleared on pause, checked before any start (re-review item 1)',
    /super\.onResume\(\);\s*WorkoutService\.appVisible = true;\s*visible = true;/.test(resumeOf(act)) && /super\.onPause\(\);\s*WorkoutService\.appVisible = false;\s*visible = false;/.test(pauseW13)
    && /if \(!visible \|\| started <= 0 \|\|/.test(follow) && follow.indexOf('!visible') < follow.indexOf('WorkoutService.startFromPhone('))
  check('W13b. Android refusing the start never crashes: caught (background and permission), false back, the start un-followed and the home shown with "Follow it here"',
    /try \{\s*ContextCompat\.startForegroundService\(c, i\);\s*\} catch \(IllegalStateException \| SecurityException e\) \{[\s\S]{0,120}return false;\s*\}/.test(startFP)
    && startFP.indexOf('return false;') < startFP.indexOf('LIVE.lastActionAt')
    && /if \(!WorkoutService\.startFromPhone\([^)]*\)\)\) \{\s*TodayStore\.followedStart\(this, before\);\s*showHome\(\);\s*return true;\s*\}/.test(follow))
  check('the gate can fail: W13 rejects a join with no on-screen check', !/if \(!visible \|\| started <= 0 \|\|/.test('if (started <= 0 || s == null) return false;'))
  const resumeW6 = act.slice(act.indexOf('protected void onResume()'), act.indexOf('protected void onNewIntent('))
  check('W6. on every resume (before the running check) the start is followed AND its lift screen stays (review item 4: never the home or timer over it); also whenever a today arrives with the app open',
    /boolean followed = followPhoneStart\(\);\s*if \(followed\) \{[^{}]*\} else if \(/.test(resumeW6) && /if \(a\.followPhoneStart\(\)\) \{/.test(act))
  check('W6b. the home asks about an older or crowded-out phone start ("Running on your phone", "Follow it here") and its Start joins it, never a second start',
    /if \(WorkoutService\.LIVE\.running\) \{ showInProgress\(s\); return; \}/.test(act) && /boolean onPhone = done < total && phoneStartFollow\(false\) != WatchSync\.FOLLOW_NONE;/.test(act) && /onPhone \? "Follow it here"/.test(act)
    && /if \(phoneStartFollow\(false\) != WatchSync\.FOLLOW_NONE && joinPhoneStart\(\)\) return;\s*if \(WorkoutService\.again\(this\)\) \{ showLift\(\); return; \}\s*WorkoutService\.start\(this, "lift", s\.title\);/.test(act))
  check('W6c. a weights workout started on the watch records its own start (on the phone\'s clock) as followed before telling the phone (review item 2)',
    /\} else if \("lift"\.equals\(kind\) && !fromPhone\) \{\s*TodayStore\.followedStart\(this, PhoneLink\.toPhone\(this, l\.startedAt\)\);/.test(svc))
  check('W6d. the timer and the start read one busy-screen rule', /boolean busy = WatchSync\.busyScreen\(screen\.name\(\), false\);/.test(act) && !/screen == Screen\.EDIT \|\| screen == Screen\.CARDIO/.test(act))
  check('W7. a start from the phone keeps its moment, follows the phone\'s rest at once, and never sends a lift-start back',
    /l\.startedAt = startedAt > 0 && startedAt <= nowWall \? startedAt : nowWall;/.test(svc) && /if \(fromPhone\) followTodayRest\(this\);/.test(svc) && /\} else if \("lift"\.equals\(kind\) && !fromPhone\) \{/.test(svc)
    && /putExtra\(EXTRA_STARTED_AT, watchStartedAt\)\.putExtra\(EXTRA_FROM_PHONE, true\)/.test(svc) && /static long phoneStarted\(String json\)/.test(store))
  const resume = act.slice(act.indexOf('protected void onResume()'), act.indexOf('protected void onNewIntent('))
  check('W8. reopening: an ended, unsaved cardio workout lands on Save; with nothing running, a live timer lands on the timer, else the home',
    /\} else if \(l\.unsaved && "cardio"\.equals\(l\.kind\) && screen != Screen\.CARDIO_DONE && screen != Screen\.EFFORT && screen != Screen\.SETUP\) \{\s*showCardioDone\(\);/.test(resume)
    && /if \(PhoneTimer\.reopenOn\(TodayStore\.readTimer\(this\), PhoneLink\.phoneNow\(this\)\)\) showTimer\(\); else showHome\(\);/.test(resume))
  check('W9. "unsaved" is set at a cardio End, cleared at a start, a save that was sent (one that was not keeps it, 23 Dec 2026) and a discard',
    /l\.running = false;[^;]*;\s*l\.unsaved = "cardio"\.equals\(l\.kind\);/.test(svc) && /l\.pausedAt = 0; l\.pausedMs = 0; l\.unsaved = false;/.test(svc)
    && /if \(sent\) \{ l\.unsaved = false; WorkoutService\.forget\(this\); \}/.test(act) && /discard\.setOnClickListener\(v -> \{ WorkoutService\.LIVE\.unsaved = false; WorkoutService\.forget\(this\); showHome\(\); \}\);/.test(act))
  check('W10. both Ends say what is still waiting on the watch, and say it again when the phone is heard or the outbox empties (review item 7)',
    (act.match(/showSaved\(/g) ?? []).length >= 3 && /LiftFlow\.savedWords\(savedSent, PhoneLink\.waiting\(this\), left, savedDetail\)/.test(act) && /cardioSent == null \? PhoneLink\.pendingLine\(this\) : PhoneLink\.cardioLogged\(this, cardioSent\)/.test(act) && /else if \(a\.screen == Screen\.SENT && a\.savedSent\)/.test(act) && !/LiftFlow\.savedWords\(sent, "It's logged/.test(act)
    && /else if \(sentAll\) MainActivity\.outboxDrained\(\);/.test(strip(read(`${W}PhoneLink.java`)))
    && /static void outboxDrained\(\) \{[\s\S]{0,200}if \(a\.screen == Screen\.SENT && a\.savedSent\) a\.drawSaved\(\);/.test(act))
  const sess = strip(read('src/hooks/useActiveSession.tsx')), sets = strip(read('src/lib/set-log-store.ts')), cardio = strip(read('src/lib/cardio-log-store.ts')), zones = strip(read('src/hooks/useZoneBasis.ts'))
  const finishFn = sess.slice(sess.indexOf('const within = endBudget()'), sess.indexOf('const retryUnclosedSession'))
  check('W11. Finish has ONE budget: the day\'s sets read and the server close share it (review item 6)',
    /const within = endBudget\(\)\s*const allSets = await getSetsForDate\(identity\.profileId, identity\.date, \{ within \}\)/.test(finishFn)
    && /const sessionId = await within\(ensureSessionSynced\(identity\.profileId, identity\.date, 'training'\)\)/.test(finishFn) && /closing = markSessionCompleted\(sessionId, new Date\(finishedAtIso\), minutes\)\s*await within\(closing\)/.test(finishFn)
    && !/withinTime\(/.test(finishFn))
  check('W11b. a close that TIMED OUT may still land: when it does the marker goes and the summary is told; a retried close writes the same minutes',
    /if \(closing && e instanceof TimedOut\) \{[\s\S]{0,160}closing\.then\(\(\) => closeSynced\(profileId, date\)/.test(finishFn)
    && /serverCloseMinutes: serverCloseFailed && minutes > 0 \? minutes : undefined/.test(finishFn)
    && /markSessionCompleted\(sessionId, new Date\(record\.finishedAtIso \?\? record\.serverCloseFailedAt\), record\.serverCloseMinutes\)/.test(sess)
    && /function closeSynced\(profileId: string, date: string\): void \{[\s\S]{0,300}window\.dispatchEvent\(new Event\(SESSION_CLOSE_SYNCED_EVENT\)\)/.test(sess))
  const fetch = sets.slice(sets.indexOf('async function fetchServerSets('), sets.indexOf('function settleRead('))
  check('W12. the day\'s sets read (Finish reads it; its two requests share one budget) and the cardio read (a watch End and the End card read it) have time limits; the End card\'s zone read too',
    (fetch.match(/await within\(supabase/g) ?? []).length === 2 && /async function fetchServerSets\(userId: string, date: string, within: Within = endBudget\(\)\)/.test(fetch)
    && /const LAST_SESSION_READ_MS = END_PATH_LIMIT_MS \/ 2/.test(sets) && /export async function getSetsForDate\(userId: string, date: string, opts: \{ within\?: Within \} = \{\}\)[\s\S]{0,200}fetchServerSets\(userId, date, opts\.within\)/.test(sets) && /await withinTime\(query\.order\('completed_at'/.test(cardio) && /withinTime\(readZoneBasis\(profileId, date\)\)\.then\(/.test(zones))

  // The gate's detectors, proven on the shape they must reject.
  check('the gate can fail: W12 rejects a set read with no limit', !((('const { data } = await supabase.from(x)').match(/await within\(supabase/g) ?? []).length === 2))

  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
}

main().catch(e => { console.error(e); process.exit(1) })
