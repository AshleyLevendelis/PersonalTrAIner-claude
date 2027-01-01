// ---------------------------------------------------------------------------
// WHAT HIS HEART DID WHILE A ROUND OR A PLANNED COUNTDOWN RAN (his words 1 Jan 2027: "When i start a round timer and then
// log it as an exercise we should also see the heart rate zones like we do when I log a cardio session like a walk. It
// would also be good to see calories burned").
//
// THE WALK'S OWN ROAD, GIVEN A WINDOW. A recorded walk is two instants and the phone fills them (activity-recording.ts
// gatherFigures, watch-workouts.ts readWatchHeart). A timer that has stopped is the same two instants, so this file only
// says WHEN it ran and hands that to the same readers. Nothing here works out a zone or a calorie.
//
// THE WINDOW is the time the timer really ran, work and rest both, the get-ready countdown left out. A PAUSE is left out
// as the watch's pause is (heart-series.ts PauseWindow): its readings are in no zone, no average and no calorie.
//
// NEVER IN FRONT OF THE LOG. The log saves at his tap with whatever has been read by then; what arrives later is put into
// that same log (addRunFigures), and what the watch syncs later still is filled by Home, as a walk's is.
//
// ON THE WEBSITE NOTHING: with no phone app there is nothing to read, and every function here answers empty.
//
// In the first download (the timer and the log rows call it), so the readers themselves are fetched when one stops.
// ---------------------------------------------------------------------------
import { useSyncExternalStore } from 'react'
import { roundsDoneAt } from './timer-engine'
import type { TimerRecord } from './timer-store'
import type { HeartReading, PauseWindow } from './heart-series'
import type { GatheredFigures } from './activity-recording'
import { addRunFigures, type CardioLogInput, type CardioLogView } from './cardio-log-store'
import { isPhoneApp } from './steps-store'

export interface TimedRun { startedAt: string; endedAt: string; pauses: PauseWindow[] }

/**
 * When the stopped round or countdown ran, or null (still running, never run, a stopwatch). Worked back from its end: the
 * time trained is the timer's own reading (the countdown and the pauses already out of it, a switched protocol's first
 * rounds already in it), and each pause inside it moves the start back by its own length.
 */
export function timedRunOf(r: TimerRecord): TimedRun | null {
  const stopped = r.stoppedAtIso ? Date.parse(r.stoppedAtIso) : NaN
  // A running timer holds no stop (withStops clears it).
  if (!Number.isFinite(stopped)) return null
  const trained = r.mode === 'round' && r.roundConfig ? roundsDoneAt(r.roundConfig, r.accumulatedMs).seconds * 1000
    : r.mode === 'countdown' ? r.accumulatedMs : 0
  if (!(trained > 0)) return null
  let start = stopped - trained
  const pauses: PauseWindow[] = []
  for (const p of [...(r.pauses ?? [])].reverse()) {
    if (p.end <= start) break
    start -= p.end - p.start
    pauses.unshift(p)
  }
  return { startedAt: new Date(start).toISOString(), endedAt: new Date(stopped).toISOString(), pauses }
}

/** The record as the timer stops or goes on: when it stopped, and each pause once it has ended. One place, for every road. */
export function withStops(before: TimerRecord, next: TimerRecord, now: number): TimerRecord {
  if (before.running && !next.running && next.mode === before.mode) {
    // A round or countdown that ran out stopped when it ran out, however much later the app noticed.
    const ranOut = next.endedAtIso && next.endedAtIso !== before.endedAtIso ? next.endedAtIso : null
    return { ...next, stoppedAtIso: ranOut ?? new Date(now).toISOString() }
  }
  if (next.running && next.stoppedAtIso) {
    return { ...next, stoppedAtIso: null, pauses: [...(next.pauses ?? []), { start: Date.parse(next.stoppedAtIso), end: Math.max(now, Date.parse(next.stoppedAtIso)) }] }
  }
  return next
}

// ---------------------------------------------------------------------------
// Him, as the phone holds him: weight, age and sex for the walk's estimate, and his age and health answers for the zones.
// Noted by App as it draws (as gp-hold-now.ts is), because the log rows hold only his id.
// ---------------------------------------------------------------------------
export interface Runner { id?: string; weight_kg?: number | null; age?: number | null; date_of_birth?: string | null; gender?: string | null; health_conditions?: readonly string[] | null }
let runner: Runner | null = null
export function noteRunner(p: Runner | null | undefined): void { runner = p ?? null }
export const runnerNow = (profileId: string | null | undefined): Runner | null => (runner && runner.id === profileId ? runner : null)

// ---------------------------------------------------------------------------
// The reading of a run, made once and kept for this visit: the sheet before the log and the summary after it are one read.
// ---------------------------------------------------------------------------
export interface RunRead { figures: GatheredFigures; samples: HeartReading[] }
interface Kept { value: RunRead | null; promise: Promise<RunRead | null> }
const reads = new Map<string, Kept>()
const keyOf = (run: TimedRun) => `${run.startedAt}|${run.endedAt}`

/** What has been read for this run so far; null until the phone answers. */
export const runReadNow = (run: TimedRun): RunRead | null => reads.get(keyOf(run))?.value ?? null

/** Asks the phone for the run's figures, through the walk's own readers. Never throws; null when nothing could be asked. */
export function readRun(run: TimedRun, activity: string, profileId: string | null | undefined, again = false): Promise<RunRead | null> {
  const held = reads.get(keyOf(run))
  if (held && !again) return held.promise
  const him = runnerNow(profileId)
  const kept: Kept = { value: held?.value ?? null, promise: Promise.resolve(null) }
  kept.promise = (async () => {
    if (!isPhoneApp()) return null
    try {
      const [{ gatherFigures }, { readWatchHeart }, { bodyForEstimate }, { watchCardioKcalFor }] = await Promise.all([
        import('./activity-recording'), import('./watch-workouts'), import('./activity-figures'), import('./session-calories')])
      const [read, samples] = await Promise.all([gatherFigures({ activity, ...run }, bodyForEstimate(him)), readWatchHeart({ start: run.startedAt, end: run.endedAt })])
      // The watch's own count where it ran this same workout: over none or the estimate, never over a device figure (the walk's rule).
      const watch = read.kcal == null || read.kcalEstimated ? watchCardioKcalFor(activity, run.startedAt, run.endedAt) : null
      const figures = watch != null ? { ...read, kcal: watch, kcalEstimated: false } : read
      kept.value = { figures, samples }
      return kept.value
    } catch { return null }
  })()
  reads.set(keyOf(run), kept)
  return kept.promise
}

/** The walk's columns for a log of this run: its window always, and the figures once they are read (steps only where
 *  the reader found work on foot). */
export function runColumns(run: TimedRun | null | undefined): Partial<CardioLogInput> {
  if (!run || !isPhoneApp()) return {}
  const f = runReadNow(run)?.figures
  return {
    startedAt: run.startedAt, endedAt: run.endedAt,
    ...(f ? {
      avgHeartRate: f.avgHeartRate, maxHeartRate: f.maxHeartRate, activeKcal: f.kcal, kcalEstimated: f.kcalEstimated,
      steps: f.steps, distanceKm: f.distanceKm,
    } : {}),
  }
}

/** The run just logged, for its summary: on Tools under "Logged", and under the log's own row, until he taps Done. */
export interface LoggedRun { log: CardioLogView; run: TimedRun; activity: string; minutes: number; rounds: boolean }
let last: LoggedRun | null = null
const listeners = new Set<() => void>()
const setLast = (l: LoggedRun | null) => { last = l; for (const f of listeners) f() }
export const doneWithRun = () => setLast(null)
export function useLoggedRun(): LoggedRun | null {
  return useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, () => last, () => null)
}

/** After the log is saved: its summary stays, its pauses are kept for a late sync, and figures still being read go into it. */
export function runLogged(log: CardioLogView | null, run: TimedRun | null | undefined, about: { activity: string; minutes: number; rounds: boolean }): void {
  if (!log) return
  if (!run || !isPhoneApp()) { if (last) setLast(null); return }
  setLast({ log, run, ...about })
  if (run.pauses.length) void import('./activity-recording').then(m => m.keepPauses(run.startedAt, run.pauses)).catch(() => {})
  if (!runReadNow(run)) void readRun(run, about.activity, log.user_id).then(r => { if (r) addRunFigures(log, runColumns(run)) })
}
