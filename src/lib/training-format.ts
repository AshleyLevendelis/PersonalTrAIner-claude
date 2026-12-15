// ---------------------------------------------------------------------------
// A PICKED FORMAT'S WORDS AND NUMBERS (workout-types.ts), on its own so hard-days.ts can ease a format without importing
// the pass that builds it (workout-types.ts imports hard-days.ts).
// ---------------------------------------------------------------------------
import type { TrainingFormat } from './types'
import { WORKOUT_TYPE_WORDS as W } from './coach-voice'

/** The card's "how" line for a format (coach-voice.ts words). */
export function formatHow(f: TrainingFormat): string {
  if (f.eased) return W.easedHow
  switch (f.kind) {
    case 'emom': return W.how.emom(f.minutes, f.reps ?? 10)
    case 'amrap': return W.how.amrap(f.minutes)
    case 'tabata': return W.how.tabata(f.blocks ?? 1)
    case 'class': return W.how.class(f.blocks ?? 1, Math.round(f.rounds / Math.max(1, (f.blocks ?? 1) * 4)), f.workSeconds, f.restSeconds)
    default: return W.how.circuit(Math.max(1, Math.round(f.rounds / Math.max(1, f.stations.length))), f.workSeconds, f.restSeconds)
  }
}

/** The activity line a format is written as: its name, minutes and stations. */
export function formatActivity(f: TrainingFormat): string {
  return `${W.formatName[f.kind]} · ${f.minutes} min: ${f.stations.join(', ')}`
}

/** The round timer's numbers for a format, where it is one the timer runs (an AMRAP is a single countdown). */
export function formatRounds(f: TrainingFormat): { rounds: number; workSeconds: number; restSeconds: number } | undefined {
  if (f.kind === 'amrap' || f.kind === 'emom') return undefined
  return { rounds: f.rounds, workSeconds: f.workSeconds, restSeconds: f.restSeconds }
}

/** The same stations at an easy, conversational effort (the hard-day budget's easing keeps his format). */
export function easedFormat(f: TrainingFormat): TrainingFormat {
  const rounds = Math.max(1, Math.floor((f.minutes + 1) / Math.max(1, f.stations.length + 1)))
  return { ...f, kind: 'circuit', eased: true, rounds: rounds * f.stations.length, workSeconds: 30, restSeconds: 30, blocks: undefined, reps: undefined }
}


/** The stations as the card's line. */
export function formatStations(f: TrainingFormat): string {
  return W.stations(f.stations)
}
