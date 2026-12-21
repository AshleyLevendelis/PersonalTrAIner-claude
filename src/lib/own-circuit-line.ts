// ---------------------------------------------------------------------------
// A DESIGNED CIRCUIT'S SHAPE IN ONE LINE (own-circuit.ts has the rest). Its own file with no imports, because the Exercise
// tab's day card (on the path to first paint) asks it, and the circuit reader brings the scoring and timer modules with it.
// ---------------------------------------------------------------------------
import type { OwnWorkout } from './own-workout'

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** A workout the screen draws as a circuit: it carries a designed shape with something to run. */
export function isOwnCircuit(w: Pick<OwnWorkout, 'circuit'>): boolean {
  const c = w.circuit
  return !!c && c.rounds > 0 && c.workSeconds > 0 && (c.stations > 0 || (c.scored?.names.length ?? 0) > 0)
}

/** The shape in one line. New wording, for his sign-off. */
export function circuitShapeLine(c: NonNullable<OwnWorkout['circuit']>, moves: number): string {
  const m = plural(moves, 'move')
  const s = c.scored
  if (s?.format === 'amrap') return `AMRAP ${s.blockMinutes} min · ${m}`
  if (s?.format === 'emom') return `EMOM ${s.blockMinutes} min · ${m}, one a minute`
  if (s?.format === 'fortime') return `${plural(c.rounds, 'round')} for time · ${m} · ${s.blockMinutes} min cap`
  return `${plural(c.rounds, 'round')} · ${m} · ${c.workSeconds}s on${c.restSeconds > 0 ? `, ${c.restSeconds}s off` : ''}`
}

/** What a card for it says on Exercise: a circuit's shape, never "5 exercises · 30 sets" (null: not a circuit). */
export function circuitCardLine(w: { circuit?: OwnWorkout['circuit'] }): string | null {
  const c = w.circuit
  if (!c || !isOwnCircuit(w)) return null
  return circuitShapeLine(c, (c.scored?.names ?? c.names)?.length || c.stations)
}
