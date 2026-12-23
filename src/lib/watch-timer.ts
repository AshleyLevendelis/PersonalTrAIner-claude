// ---------------------------------------------------------------------------
// THE PHONE'S TIMER, FOR THE WATCH (his report, 1 Dec 2026: "When starting a timer or round timer on the phone you
// can't see that timer on the watch. Especially with a round timer, it would be able to see on the watch a similar
// screen to the phone that shows green amber red and the rounds").
//
// ONE SOURCE OF TRUTH FOR THE CLOCK: the phone's own record (useTimers, timer-store.ts) is the start anchor plus the
// plan of phases, and everything the round timer shows is derived from it (timer-engine.ts computeRoundState). The
// watch is sent exactly that, the anchor as a wall-clock instant (a paired watch keeps the phone's time) and the
// banked time while paused, and works the phase out by the same rule, so nothing is copied tick by tick and nothing
// drifts. "Done" is the phone's engine's own answer, sent, never re-guessed.
//
// THE WATCH SHOWS, THE PHONE CONTROLS: start, pause, skip and reset stay on the phone; every change to the record
// sends this again, and a reset sends "off", which takes the timer off the watch.
// ---------------------------------------------------------------------------
import { computeRoundState, protocolNameOf, type RoundConfig } from './timer-engine'
import type { TimerRecord } from './timer-store'
import { splitActivity } from './cardio-lines'

const EPOCH_ISO = new Date(0).toISOString()

export interface WatchTimer {
  v: 1
  kind: 'off' | 'round' | 'countdown' | 'stopwatch' | 'lap'
  running?: boolean
  /** Wall-clock ms the run is anchored to while running (its lead-in included); null while paused or stopped. */
  startedAt?: number | null
  /** Time banked while paused or stopped, ms. */
  elapsedMs?: number
  /** The phone's engine says it has finished. */
  done?: boolean
  round?: { rounds: number; workSeconds: number; restSeconds: number; leadInSeconds: number; carriedRounds: number; emom: boolean }
  countdownMs?: number
  /** What the phone calls it: the planned session, or the protocol ("Tabata"). */
  name?: string
  /** When the record last changed, and when a finished one really ended (wall-clock ms). The watch judges "today's"
   *  and "just finished" from these, never from `at`: a re-send on phone-app start carries a fresh `at` (N2 gap). */
  changedAt?: number
  endedAt?: number
  /** What the phone says back about a watch command, once (3 Dec 2026, the lead's W1, W2, W4). */
  said?: { text: string; at: number }
  at: number
}

function roundOf(c: RoundConfig): NonNullable<WatchTimer['round']> {
  return {
    rounds: Math.max(0, c.rounds), workSeconds: Math.max(0, c.workSeconds), restSeconds: Math.max(0, c.restSeconds),
    leadInSeconds: Math.max(0, c.leadInSeconds ?? 0), carriedRounds: Math.max(0, c.carried?.rounds ?? 0), emom: c.style === 'emom',
  }
}

/** Its name for the watch: a plan's EMOM is "EMOM", not its whole line of stations. */
const roundName = (c: RoundConfig) => (c.planned ? (c.stations ? splitActivity(c.planned.activity).name : c.planned.activity) : protocolNameOf(c))

/** What the watch is sent for the phone's timer as it stands; "off" when nothing is running, paused or finished. */
export function watchTimerFrom(r: TimerRecord | null | undefined, now: number): WatchTimer {
  const off: WatchTimer = { v: 1, kind: 'off', at: now }
  if (!r) return off
  const startedAt = r.running && r.startedAtIso ? new Date(r.startedAtIso).getTime() : null
  const elapsedMs = Math.max(0, r.accumulatedMs ?? 0)
  if (!r.running && elapsedMs <= 0) return off
  const ms = (iso: string | null | undefined) => { const t = iso ? new Date(iso).getTime() : NaN; return Number.isFinite(t) ? t : undefined }
  const changedAt = ms(r.changedAtIso)
  const base = { v: 1 as const, running: !!r.running && startedAt != null, startedAt, elapsedMs, ...(changedAt ? { changedAt } : {}), at: now }
  // A finished run's real end: its own record of it, else (a round finished before this was kept) its anchor plus length.
  const endedOf = (done: boolean) => {
    if (!done) return {}
    const end = ms(r.endedAtIso) ?? (r.startedAtIso ? (ms(r.startedAtIso) ?? 0) + elapsedMs : undefined)
    return end ? { endedAt: end } : {}
  }
  if (r.mode === 'round') {
    if (!r.roundConfig) return off
    const done = !base.running && computeRoundState(r.roundConfig, EPOCH_ISO, elapsedMs).isComplete
    return { ...base, ...endedOf(done), kind: 'round', done, round: roundOf(r.roundConfig), name: roundName(r.roundConfig) }
  }
  if (r.mode === 'countdown') {
    if (!(r.countdownMs && r.countdownMs > 0)) return off
    const done = !base.running && elapsedMs >= r.countdownMs
    return { ...base, ...endedOf(done), kind: 'countdown', done, countdownMs: r.countdownMs, name: r.countdownPlanned?.activity ?? 'Timer' }
  }
  return { ...base, kind: r.mode === 'lap' ? 'lap' : 'stopwatch', name: r.mode === 'lap' ? 'Lap timer' : 'Stopwatch' }
}
