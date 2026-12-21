// ---------------------------------------------------------------------------
// A DESIGNED CIRCUIT, OPENED ON EXERCISE, IS ONE CIRCUIT (his live report, 21 Dec 2026, 06:21). He asked the coach for a
// hotel circuit; it built and started "a 37-minute circuit", and the workout screen drew it as five exercise cards of six
// "[ kg ] × 40" rows each: thirty ticks, a kg box on push-ups, the 40 SECONDS of work reading as 40 reps, and a screen
// that said "do six sets of push-ups, then move on". That is not a circuit.
//
// TRACED: the shape was never lost. The chat's card hands it on (stations, rounds, seconds on and off, names, a weight per
// station, an AMRAP / EMOM / For Time's targets), the saved workout keeps it (OwnWorkout.circuit, WA1), and the watch
// already reads it as one Start (watch-own.ts). Only the phone's workout screen never asked.
//
// So this is the one reader the screen asks: the shape in one line, the warm-up first, the stations in order with their
// time or target (a weight only where the station carries one), the same round config the chat's Start and the watch's
// Start run (circuitRoundConfig), the round counter while it runs, and the score once it is saved. Pure.
// ---------------------------------------------------------------------------
import { circuitRoundConfig, circuitFormatOf, sameWorkoutKey, type CircuitOnDay, type CircuitScoreRecord } from './circuit-score'
import type { RoundConfig } from './timer-engine'
import type { OwnWorkout } from './own-workout'
import { isOwnCircuit, circuitShapeLine, plural } from './own-circuit-line'

export { isOwnCircuit, circuitCardLine } from './own-circuit-line'

export interface OwnCircuitStation { name: string; detail: string }

export interface OwnCircuitView {
  /** "6 rounds · 5 moves · 40s on, 20s off" / "AMRAP 20 min · 4 moves". */
  shape: string
  /** "5 min: march, arm circles, leg swings" — done before Start (the timer runs the stations). */
  warmUp: string | null
  stations: OwnCircuitStation[]
  /** What the round timer is handed (circuitRoundConfig reads it): the same object the chat's Start builds. */
  onDay: CircuitOnDay
}

const WARM = /^warm-?up\b[:\s]*/i

/** The stations in order: the names the card handed on, else the workout's own items after the warm-up (another phone). */
function stationNames(w: OwnWorkout): string[] {
  const c = w.circuit!
  const named = c.scored?.names ?? c.names
  if (named && named.length > 0) return [...named]
  return w.items.filter(i => !(i.kind === 'cardio' && WARM.test(i.activity))).map(i => (i.kind === 'lift' ? i.name : i.activity))
}

export function ownCircuitView(w: OwnWorkout): OwnCircuitView | null {
  if (!isOwnCircuit(w)) return null
  const c = w.circuit!
  const names = stationNames(w)
  const warm = w.items.find(i => i.kind === 'cardio' && WARM.test(i.activity))
  const warmMins = warm && warm.kind === 'cardio' ? Number(warm.minutes) : NaN
  const warmWhat = warm && warm.kind === 'cardio' ? warm.activity.replace(WARM, '').trim() : ''
  const stations = names.map((name, k) => {
    const target = c.scored?.targets[k] ?? `${c.workSeconds}s`
    const kg = c.kg?.[k]
    return { name, detail: kg != null && kg > 0 ? `${target} · ${kg} kg` : target }
  })
  return {
    shape: circuitShapeLine(c, names.length),
    warmUp: warm ? [Number.isFinite(warmMins) && warmMins > 0 ? `${warmMins} min` : '', warmWhat].filter(Boolean).join(': ') || 'Warm up' : null,
    stations,
    onDay: {
      name: w.name || 'Circuit', date: w.date, stations: names.length, rounds: c.rounds, workSeconds: c.workSeconds, restSeconds: c.restSeconds,
      names, ...(c.kg ? { kg: [...c.kg] } : {}), ...(c.scored ? { scored: { ...c.scored, names } } : {}),
    },
  }
}

/** The Start button: what pressing it does, with his get-ready countdown (round-setup.ts startLabel's words). */
export function startCircuitLabel(countdownSeconds: number): string {
  return countdownSeconds > 0 ? `Start circuit · ${countdownSeconds}s countdown` : 'Start circuit now'
}

/** The round config its Start runs, with his own get-ready countdown. */
export function ownCircuitConfig(view: OwnCircuitView, leadInSeconds: number): RoundConfig {
  return circuitRoundConfig(view.onDay, leadInSeconds)
}

/** The running round is THIS circuit: tagged with its name and day (circuitRoundConfig's `planned`). */
export function roundIsThisCircuit(config: RoundConfig | null | undefined, view: OwnCircuitView): boolean {
  return !!config?.planned && config.planned.activity === view.onDay.name && config.planned.date === view.onDay.date
}

/**
 * THE ROUND COUNTER while its timer runs: a rounds circuit counts whole rounds of every station (the timer's intervals
 * divided by the moves), an EMOM its minutes, an AMRAP the rounds he has tapped, a For Time the round he is on.
 */
export function ownCircuitCounter(view: OwnCircuitView, t: { config: RoundConfig; currentRound: number; tally: number; complete: boolean }): string {
  const format = circuitFormatOf(t.config)
  const of = view.onDay.rounds
  if (format === 'amrap') return `${plural(t.tally, 'round')} so far`
  if (format === 'emom') return t.complete ? `${t.config.rounds} of ${t.config.rounds} minutes done` : `Minute ${t.currentRound} of ${t.config.rounds}`
  if (format === 'fortime') return `Round ${Math.min(of, t.tally + 1)} of ${of}`
  if (t.complete) return `${of} of ${of} rounds done`
  const moves = Math.max(1, view.stations.length)
  return `Round ${Math.min(of, Math.ceil(Math.max(1, t.currentRound) / moves))} of ${of}`
}

/** The score saved for it today, from either road (the timer's Log session, or Log it without the timer). */
export function ownCircuitScore(records: readonly CircuitScoreRecord[], view: OwnCircuitView): CircuitScoreRecord | null {
  const config = circuitRoundConfig(view.onDay, 0)
  const key = sameWorkoutKey(circuitFormatOf(config), config.stations ?? [])
  return records.find(r => !r.deleted && r.key === key && r.date === view.onDay.date && r.name === view.onDay.name) ?? null
}

