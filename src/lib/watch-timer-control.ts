// ---------------------------------------------------------------------------
// TIMERS STARTED FROM THE WATCH (his words, 3 Dec 2026: "I want to be able to start timers from the watch").
//
// ONE CLOCK, THE PHONE'S. The watch sends a command; the phone's own timer store runs it through the same functions
// its buttons press (useTimers: startRound, startCountdown, startClock, pause, resume, reset, lap), and the mirror the
// watch already reads (watch-timer.ts) sends the result back. Nothing is timed on the watch that the phone does not
// hold, so the two can never disagree. The presets the watch offers are the phone's own (ROUND_PRESETS, his saved
// custom round, the countdown chips), sent with the timer note.
//
// A COMMAND THAT ARRIVES LATE IS DROPPED (mine): the watch queues events while the phone is out of reach, and a Start
// tapped twenty minutes ago would start a timer nobody is standing at. Older than a minute, it does nothing.
//
// Off the first paint: loaded only when a watch command arrives.
// ---------------------------------------------------------------------------
import { ROUND_PRESETS, presetForConfig, chipNumbers, totalRoundSeconds, roundEndedEarlySummary, type RoundConfig } from './timer-engine'
import type { TimerRecord } from './timer-store'
import { ROUNDS_MAX, ROUNDS_MIN, REST_STEPS, WORK_STEPS, withRest } from './round-setup'
import { watchCommandAnchor } from './watch-sync'

/** The countdown lengths the phone offers as chips (TimersPanel), in minutes. */
const WATCH_COUNTDOWN_MINUTES = [1, 2, 3, 5, 10, 15, 20, 30] as const

export interface WatchTimerPresets {
  rounds: { key: string; label: string; line: string }[]
  countdownMinutes: number[]
  /** The watch's round setup screen starts from the phone's last round (his chosen design, 4 Dec 2026). */
  setup?: { rounds: number; workSeconds: number; restSeconds: number; style?: 'emom' }
  /** The phone's own timer settings, shown on the setup screen: the get-ready seconds and the sound. */
  countdownSeconds?: number
  sound?: boolean
}

/** What the watch says when its setup's numbers are refused (out of the sheet's ranges, missing, or not whole). */
const WATCH_SETUP_REFUSED = "Your phone couldn't use those numbers, so nothing started."
const WATCH_NO_SUCH_ROUND = "Your phone doesn't have that round, so nothing started."

/** The round setups the phone offers, his own custom one first when he has one, then the protocols. */
export function watchTimerPresets(
  custom: RoundConfig | null | undefined,
  last?: RoundConfig | null,
  prefs?: { countdownSeconds: number; beepsOn: boolean },
): WatchTimerPresets {
  const own = custom && custom.rounds > 0 && custom.workSeconds > 0 && !presetForConfig(custom)
    ? [{ key: 'custom', label: 'My round', line: chipNumbers(custom) }] : []
  // The last round he ran or chose (an EMOM included: the watch reads its numbers), else his own, else none.
  const from = [last, custom].find(c => c && c.rounds > 0 && c.workSeconds > 0)
  return {
    rounds: [...own, ...ROUND_PRESETS.map(p => ({ key: p.key, label: p.label, line: chipNumbers(p.config, p.label) }))],
    countdownMinutes: [...WATCH_COUNTDOWN_MINUTES],
    // Its style travels with it (an EMOM opens as one); no rest is always an EMOM, the sheet's own rule (withRest).
    ...(from ? { setup: (({ rounds, workSeconds, restSeconds, style }) => ({ rounds, workSeconds, restSeconds, ...(style === 'emom' ? { style } : {}) }))(withRest(from, Math.max(0, from.restSeconds))) } : {}),
    ...(prefs ? { countdownSeconds: prefs.countdownSeconds, sound: prefs.beepsOn } : {}),
  }
}

/**
 * Numbers from the watch's setup screen, kept only when whole and inside the phone sheet's own ranges (round-setup.ts,
 * the same lists RoundSetup.java holds): rounds 1-50, work 10 s to 5:00, rest 0 to 2:00. No rest makes it an EMOM.
 */
function setupConfig(e: Record<string, unknown>): RoundConfig | null {
  const n = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) ? v : NaN)
  const rounds = n(e.rounds), work = n(e.workSeconds), rest = n(e.restSeconds)
  if (!(rounds >= ROUNDS_MIN && rounds <= ROUNDS_MAX && work >= WORK_STEPS[0] && work <= WORK_STEPS[WORK_STEPS.length - 1]
    && rest >= REST_STEPS[0] && rest <= REST_STEPS[REST_STEPS.length - 1])) return null
  return withRest({ rounds, workSeconds: work, restSeconds: rest }, rest)
}

/**
 * What the watch may ask. A control names the timer it was tapped on (`target`, the lead's review W1). `at` is the
 * moment it was tapped, on this phone's clock (watch-sync.ts watchCommandAnchor): the phone runs it AS OF then.
 */
export type WatchTimerCommand = ({ at?: number }) & (
  | { cmd: 'start'; kind: 'round'; key: string; config?: RoundConfig }
  | { cmd: 'start'; kind: 'countdown'; seconds: number }
  | { cmd: 'start'; kind: 'stopwatch' | 'lap' }
  | { cmd: 'pause' | 'resume' | 'reset' | 'lap' | 'log'; target: string }
  /** Arrived too late to act on: nothing is done, and the watch is told (W2). */
  | { cmd: 'late'; say: string }
  /** A setup the phone cannot use: nothing is done, and the watch is told why (the lead's review 3). */
  | { cmd: 'refused'; say: string })

/** The phone's own timer functions (useTimers), and the record and countdown lead-in as they stand. */
export interface WatchTimerApi {
  record: Pick<TimerRecord, 'mode' | 'running' | 'accumulatedMs' | 'startedAtIso' | 'roundConfig' | 'customRoundConfig' | 'countdownMs' | 'endedAtIso'>
  leadInSeconds: number
  startRound(c: RoundConfig, from: 'his' | 'plan'): void
  startCountdown(ms: number): void
  startClock(mode: 'stopwatch' | 'lap'): void
  pauseRound(): void
  resumeRound(): void
  stop(): void
  start(): void
  reset(): void
  lap(): void
  /** Opens the phone's own Log session for the finished round (Tools' sheet). */
  openLog(): void
  /**
   * A DESIGNED CIRCUIT OF HIS TODAY (WA1, watch-own.ts circuitRoundFor): the round for a `circuit:` key, read from what
   * this phone holds for that workout, with its name and day; null when the key names nothing on today.
   */
  circuitFor?(key: string): RoundConfig | null
}

/**
 * HOW LATE IS TOO LATE (the lead's review M1, CHANGED 10 Dec 2026 by his sync report). The watch still drops a command
 * tapped over 10 s ago on ITS clock before sending it (Protocol.staleTimerCmd): one that never left a watch away from
 * its phone. But one that DID reach this phone and waited here, the app asleep in a pocket, is no longer dropped after
 * 10 s: that was why "starting a timer on one doesn't always start it on the other". It runs AS OF ITS TAP (`at`, the
 * shared anchor, so phone and watch read the same time), up to ten minutes; a start whose whole run would be over by
 * now starts nothing and says so (applyWatchTimerCommand).
 */
const STALE_MS = 10 * 60_000
const WATCH_START_TOO_LATE = "That start reached your phone too late, so it didn't start. Tap it again."
const WATCH_START_OVER = "That timer would already have finished by the time your phone got it, so it didn't start."
const WATCH_CMD_TOO_LATE = 'That reached your phone too late, so nothing was done.'
const WATCH_TIMER_CHANGED = 'That timer had changed on your phone, so nothing was done.'

/**
 * The timer a control is aimed at: its kind and its anchor (the start while running, the banked time while stopped).
 * The watch works out the same words from the note it was sent (PhoneTimer.target).
 */
function timerTarget(r: Pick<TimerRecord, 'mode' | 'running' | 'startedAtIso' | 'accumulatedMs'>): string {
  const start = r.running && r.startedAtIso ? new Date(r.startedAtIso).getTime() : NaN
  return `${r.mode}:${Number.isFinite(start) ? 'r' + start : 'p' + Math.max(0, r.accumulatedMs ?? 0)}`
}

/**
 * Reads a watch event into a command, or null when it is not one, is malformed, or is over a minute old. ITS AGE is
 * measured from when it reached this phone (`arrivedAt`, stamped by the phone's WatchInbox on its own clock: the lead's
 * review S3), never by setting the watch's tap time against the phone's clock; an event with no stamp (an older phone
 * build) falls back to `at`.
 */
export function watchTimerCommand(e: Record<string, unknown>, now: number): WatchTimerCommand | null {
  const arrived = typeof e.arrivedAt === 'number' ? e.arrivedAt : NaN
  if (!Number.isFinite(arrived)) return null
  const at = watchCommandAnchor(e, now) ?? arrived
  let c: WatchTimerCommand | null = null
  if (e.cmd === 'start') {
    if (e.kind === 'round' && e.key === 'setup') { const config = setupConfig(e); c = config ? { cmd: 'start', kind: 'round', key: 'setup', config } : { cmd: 'refused', say: WATCH_SETUP_REFUSED } }
    else if (e.kind === 'round' && typeof e.key === 'string') c = { cmd: 'start', kind: 'round', key: e.key }
    else if (e.kind === 'countdown' && typeof e.seconds === 'number' && e.seconds > 0 && e.seconds <= 24 * 3600) c = { cmd: 'start', kind: 'countdown', seconds: Math.round(e.seconds) }
    else if (e.kind === 'stopwatch' || e.kind === 'lap') c = { cmd: 'start', kind: e.kind }
  } else if ((e.cmd === 'pause' || e.cmd === 'resume' || e.cmd === 'reset' || e.cmd === 'lap' || e.cmd === 'log') && typeof e.target === 'string' && e.target) {
    c = { cmd: e.cmd, target: e.target }
  }
  if (c && now - at > STALE_MS) return { cmd: 'late', say: c.cmd === 'start' ? WATCH_START_TOO_LATE : WATCH_CMD_TOO_LATE }
  return c && c.cmd !== 'refused' ? { ...c, at } : c
}

/**
 * A RESET TAPPED AS IT FINISHED (the lead's review S1): the watch aimed it at the running timer, and the phone's "done"
 * note had not reached it yet. A finished round keeps its start; a finished countdown its end, inside its length.
 */
function justFinished(r: WatchTimerApi['record'], target: string): boolean {
  const m = /^(round|countdown):r(\d+)$/.exec(target)
  if (!m || r.mode !== m[1] || r.running || !(r.accumulatedMs > 0)) return false
  const start = Number(m[2])
  if (r.mode === 'round') return !!r.startedAtIso && new Date(r.startedAtIso).getTime() === start
  const end = r.endedAtIso ? new Date(r.endedAtIso).getTime() : NaN
  return Number.isFinite(end) && end > start && end <= start + (r.countdownMs ?? 0) + 1_000
}

const sameRound = (a: RoundConfig | null | undefined, b: RoundConfig) => !!a && a.rounds === b.rounds && a.workSeconds === b.workSeconds
  && a.restSeconds === b.restSeconds && (a.style ?? 'intervals') === (b.style ?? 'intervals')

/** Runs a command through the phone's own timer functions. Returns what it did, and anything the watch must be told. */
export function applyWatchTimerCommand(c: WatchTimerCommand, api: WatchTimerApi, now = Date.now()): { did: string; say?: string } {
  const r = api.record
  // A START WHOSE WHOLE RUN WOULD BE OVER BY NOW (10 Dec 2026): run as of its tap, it would be finished already.
  const over = (runMs: number) => c.at != null && runMs > 0 && now - c.at >= runMs
  const round = r.mode === 'round'
  if (c.cmd === 'late') return { did: 'too late', say: c.say }
  if (c.cmd === 'refused') return { did: 'refused', say: c.say }
  if (c.cmd === 'start') {
    if (c.kind === 'round') {
      const preset = ROUND_PRESETS.find(p => p.key === c.key)
      // His own circuit today (WA1): the phone's own numbers for it, never the watch's.
      const circuit = c.key.startsWith('circuit:') ? api.circuitFor?.(c.key) ?? null : null
      // The setup screen's own numbers (4 Dec 2026), else a tile's preset or his saved round.
      const config = circuit ?? (c.key === 'setup' ? c.config : c.key === 'custom' ? api.record.customRoundConfig : preset?.config)
      if (!config) return { did: 'no such round', say: WATCH_NO_SUCH_ROUND }
      // A SECOND TAP ON A TILE (the lead's review W4) never restarts the round running on it.
      if (round && r.running && sameRound(r.roundConfig, config)) return { did: 'already running', say: `${circuit?.planned?.activity ?? preset?.label ?? 'Your round'} is already running on your phone.` }
      // ...and on that round PAUSED part-way, carries it on rather than throwing the rounds away (the lead's review S4).
      if (round && !r.running && r.roundConfig && sameRound(r.roundConfig, config) && r.accumulatedMs > 0 && r.accumulatedMs < totalRoundSeconds(r.roundConfig) * 1000) {
        api.resumeRound()
        return { did: 'resumed', say: `${circuit?.planned?.activity ?? preset?.label ?? 'Your round'} was paused on your phone, so it carried on from there.` }
      }
      if (over(totalRoundSeconds({ ...config, leadInSeconds: api.leadInSeconds }) * 1000)) return { did: 'too late', say: WATCH_START_OVER }
      // The countdown he chose, written onto the run as the phone's own Start does (RoundTimerSheet).
      api.startRound({ ...config, leadInSeconds: api.leadInSeconds }, circuit ? 'plan' : 'his')
      return { did: `round ${c.key}` }
    }
    if (c.kind === 'countdown') {
      if (r.mode === 'countdown' && r.running && r.countdownMs === c.seconds * 1000) return { did: 'already running', say: 'That countdown is already running on your phone.' }
      if (over(c.seconds * 1000)) return { did: 'too late', say: WATCH_START_OVER }
      api.startCountdown(c.seconds * 1000)
      return { did: `countdown ${c.seconds}s` }
    }
    if (r.mode === c.kind && r.running) return { did: 'already running', say: `The ${c.kind === 'lap' ? 'lap timer' : 'stopwatch'} is already running on your phone.` }
    api.startClock(c.kind)
    return { did: c.kind }
  }
  // A CONTROL TAPPED ON ONE TIMER never acts on another (the lead's review W1): a queued Pause meets a newer timer.
  if (c.target !== timerTarget(r) && !((c.cmd === 'reset' || c.cmd === 'log') && justFinished(r, c.target))) return { did: 'changed', say: WATCH_TIMER_CHANGED }
  if (c.cmd === 'pause') {
    if (!r.running) return { did: 'not running' }
    if (round) api.pauseRound(); else api.stop()
    return { did: 'paused' }
  }
  if (c.cmd === 'resume') {
    if (r.running || !(r.accumulatedMs > 0)) return { did: 'nothing to resume' }
    if (round) api.resumeRound(); else api.start()
    return { did: 'resumed' }
  }
  if (c.cmd === 'log') {
    // LOG SESSION FROM THE WATCH (W-B): one route, the phone's own Log session, for a round that has finished...
    if (!round || !r.roundConfig) return { did: 'not finished' }
    if (!r.running && r.accumulatedMs >= totalRoundSeconds(r.roundConfig) * 1000) { api.openLog(); return { did: 'log' } }
    // ...or END AND LOG on the watch (11 Dec 2026): a round ended before its last, once one counts, paused here and
    // logged as what was done, down the same road (Tools works the summary out from the paused round).
    const elapsed = r.running && r.startedAtIso ? Math.min(c.at ?? now, now) - new Date(r.startedAtIso).getTime() : r.accumulatedMs
    if (!roundEndedEarlySummary(r.roundConfig, Math.max(0, elapsed))) return { did: 'not finished' }
    if (r.running) api.pauseRound()
    api.openLog()
    return { did: 'log early' }
  }
  if (c.cmd === 'lap') {
    if (r.mode !== 'lap' || !r.running) return { did: 'not a running lap timer' }
    api.lap()
    return { did: 'lap' }
  }
  api.reset()
  return { did: 'reset' }
}
