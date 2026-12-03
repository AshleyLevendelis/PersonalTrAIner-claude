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
import { ROUND_PRESETS, presetForConfig, chipNumbers, type RoundConfig } from './timer-engine'
import type { TimerRecord } from './timer-store'

/** The countdown lengths the phone offers as chips (TimersPanel), in minutes. */
export const WATCH_COUNTDOWN_MINUTES = [1, 2, 3, 5, 10, 15, 20, 30] as const

export interface WatchTimerPresets {
  rounds: { key: string; label: string; line: string }[]
  countdownMinutes: number[]
}

/** The round setups the phone offers, his own custom one first when he has one, then the protocols. */
export function watchTimerPresets(custom: RoundConfig | null | undefined): WatchTimerPresets {
  const own = custom && custom.rounds > 0 && custom.workSeconds > 0 && !presetForConfig(custom)
    ? [{ key: 'custom', label: 'My round', line: chipNumbers(custom) }] : []
  return {
    rounds: [...own, ...ROUND_PRESETS.map(p => ({ key: p.key, label: p.label, line: chipNumbers(p.config, p.label) }))],
    countdownMinutes: [...WATCH_COUNTDOWN_MINUTES],
  }
}

/** What the watch may ask. */
export type WatchTimerCommand =
  | { cmd: 'start'; kind: 'round'; key: string }
  | { cmd: 'start'; kind: 'countdown'; seconds: number }
  | { cmd: 'start'; kind: 'stopwatch' | 'lap' }
  | { cmd: 'pause' | 'resume' | 'reset' | 'lap' }

/** The phone's own timer functions (useTimers), and the record and countdown lead-in as they stand. */
export interface WatchTimerApi {
  record: Pick<TimerRecord, 'mode' | 'running' | 'accumulatedMs' | 'roundConfig' | 'customRoundConfig'>
  leadInSeconds: number
  startRound(c: RoundConfig): void
  startCountdown(ms: number): void
  startClock(mode: 'stopwatch' | 'lap'): void
  pauseRound(): void
  resumeRound(): void
  stop(): void
  start(): void
  reset(): void
  lap(): void
}

const STALE_MS = 60_000

/** Reads a watch event into a command, or null when it is not one, is malformed, or is over a minute old. */
export function watchTimerCommand(e: Record<string, unknown>, now: number): WatchTimerCommand | null {
  const at = typeof e.at === 'number' ? e.at : NaN
  if (!(Number.isFinite(at) && now - at <= STALE_MS && at - now <= STALE_MS)) return null
  if (e.cmd === 'start') {
    if (e.kind === 'round' && typeof e.key === 'string') return { cmd: 'start', kind: 'round', key: e.key }
    if (e.kind === 'countdown' && typeof e.seconds === 'number' && e.seconds > 0 && e.seconds <= 24 * 3600) return { cmd: 'start', kind: 'countdown', seconds: Math.round(e.seconds) }
    if (e.kind === 'stopwatch' || e.kind === 'lap') return { cmd: 'start', kind: e.kind }
    return null
  }
  return e.cmd === 'pause' || e.cmd === 'resume' || e.cmd === 'reset' || e.cmd === 'lap' ? { cmd: e.cmd } : null
}

/** Runs a command through the phone's own timer functions. Returns what it did, or why it did nothing. */
export function applyWatchTimerCommand(c: WatchTimerCommand, api: WatchTimerApi): string {
  const r = api.record
  const round = r.mode === 'round'
  if (c.cmd === 'start') {
    if (c.kind === 'round') {
      const config = c.key === 'custom' ? api.record.customRoundConfig : ROUND_PRESETS.find(p => p.key === c.key)?.config
      if (!config) return 'no such round'
      // The countdown he chose, written onto the run as the phone's own Start does (RoundTimerSheet).
      api.startRound({ ...config, leadInSeconds: api.leadInSeconds })
      return `round ${c.key}`
    }
    if (c.kind === 'countdown') { api.startCountdown(c.seconds * 1000); return `countdown ${c.seconds}s` }
    api.startClock(c.kind)
    return c.kind
  }
  if (c.cmd === 'pause') {
    if (!r.running) return 'not running'
    if (round) api.pauseRound(); else api.stop()
    return 'paused'
  }
  if (c.cmd === 'resume') {
    if (r.running || !(r.accumulatedMs > 0)) return 'nothing to resume'
    if (round) api.resumeRound(); else api.start()
    return 'resumed'
  }
  if (c.cmd === 'lap') {
    if (r.mode !== 'lap' || !r.running) return 'not a running lap timer'
    api.lap()
    return 'lap'
  }
  api.reset()
  return 'reset'
}
