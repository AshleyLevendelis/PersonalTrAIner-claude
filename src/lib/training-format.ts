// ---------------------------------------------------------------------------
// A PICKED FORMAT'S WORDS AND NUMBERS (workout-types.ts), on its own so hard-days.ts can ease a format without importing
// the pass that builds it (workout-types.ts imports hard-days.ts).
// ---------------------------------------------------------------------------
import type { TrainingFormat, WorkoutDay } from './types'
import { WORKOUT_TYPE_WORDS as W } from './coach-voice'
import { isSensibleRoundConfig, type RoundConfig } from './timer-engine'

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

/**
 * WHAT THE ROUND TIMER RUNS FOR IT, STATIONS NAMED (the audit of 22 Dec 2026: the plan's own EMOM, AMRAP and circuit were
 * a plain 14-minute countdown). An EMOM is a minute a station in turn with its reps; an AMRAP counts its minutes down with
 * a rounds tally; a circuit, a Tabata and a class run at their work and rest. `at`: his change for today to the rounds or
 * seconds (planned-rounds.ts), which keeps the stations.
 */
export function formatRoundConfig(f: TrainingFormat, at?: { rounds: number; workSeconds: number; restSeconds: number } | null): RoundConfig | null {
  const stations = [...f.stations]
  if (stations.length === 0) return null
  const targets = f.reps && !f.eased ? { targets: stations.map(() => `${f.reps} reps`) } : {}
  if (f.kind === 'amrap' && !f.eased) return { rounds: 1, workSeconds: f.minutes * 60, restSeconds: 0, style: 'amrap', stations, ...targets }
  if (f.kind === 'emom' && !f.eased) return { rounds: f.minutes, workSeconds: 60, restSeconds: 0, style: 'emom', stations, ...targets }
  const r = at ?? { rounds: f.rounds, workSeconds: f.workSeconds, restSeconds: f.restSeconds }
  if (!isSensibleRoundConfig(r)) return null
  // A class works its first four stations over before the next four: each interval says which one it is.
  const blocks = f.kind === 'class' && !f.eased ? Math.max(1, f.blocks ?? 1) : 1
  if (blocks > 1 && r.rounds % stations.length === 0) {
    const inBlock = Math.ceil(stations.length / blocks)
    const per = Math.floor(r.rounds / blocks)
    const stationOrder = Array.from({ length: r.rounds }, (_, i) => {
      const b = Math.min(blocks - 1, Math.floor(i / per)), here = Math.min(inBlock, stations.length - b * inBlock)
      return b * inBlock + ((i - b * per) % here)
    })
    return { ...r, stations, stationOrder }
  }
  return { ...r, stations }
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

// ---------------------------------------------------------------------------
// A LIGHTER OR SHORTER DAY (P3b, the lead's review item 4; CSCS, mine). "Make it easier", the readiness check-in, an easier
// week, drop-the-extras and shorten all lighten the LIFTING; his format and jump block rode through untouched, so a tired
// day kept a 14-minute EMOM at RPE 8 and 30 jumps. A lighter day keeps the format he enjoys at about 60% of its rounds and
// RPE 7 at most (the same share the readiness check-in takes off accessories), and drops the jump block: jumps are worth
// doing fresh or not at all (power work under fatigue is where landings go wrong).
// ---------------------------------------------------------------------------
const LIGHTER_SHARE = 0.6
export const LIGHTER_FORMAT_RPE = 7

/** The same format and stations, about 60% of the work (never under one round or block). */
export function lighterFormat(f: TrainingFormat): TrainingFormat {
  if (f.lightened) return f
  const cut = (n: number, floor = 1) => Math.max(floor, Math.round(n * LIGHTER_SHARE))
  switch (f.kind) {
    case 'emom': { const m = cut(f.minutes, 4); return { ...f, minutes: m, rounds: m, lightened: true } }
    case 'amrap': { const m = cut(f.minutes, 4); return { ...f, minutes: m, workSeconds: m * 60, lightened: true } }
    case 'tabata': { const b = cut(f.blocks ?? 1); return { ...f, blocks: b, rounds: b * 8, minutes: b * 4 + (b - 1), lightened: true } }
    case 'class': {
      const blocks = Math.max(1, f.blocks ?? 1)
      const per = Math.max(1, Math.round(f.rounds / (blocks * 4)))
      const np = cut(per)
      return { ...f, rounds: np * blocks * 4, minutes: cut(f.minutes, 10), lightened: true }
    }
    default: {
      const n = Math.max(1, f.stations.length)
      const per = Math.max(1, Math.round(f.rounds / n))
      const np = cut(per)
      return { ...f, rounds: np * n, minutes: Math.max(1, Math.round((f.minutes * np) / per)), lightened: true }
    }
  }
}

/** The day made lighter or shorter: no jump block, his format at about 60% and RPE 7 at most. The same object when it
 *  holds neither. */
export function lighterTypesDay(day: WorkoutDay): WorkoutDay {
  let out = day
  if (day.exercises.some(e => e.jump_block)) out = { ...out, exercises: out.exercises.filter(e => !e.jump_block) }
  const rc = out.recommendedCardio
  if (rc?.format && !rc.format.lightened) {
    const f = lighterFormat(rc.format)
    out = { ...out, recommendedCardio: { ...rc, activity: formatActivity(f), duration: f.minutes, targetRpe: Math.min(rc.targetRpe, LIGHTER_FORMAT_RPE), format: f, reason: `${rc.reason.replace(formatHow(rc.format), formatHow(f))} ${W.lighterFormat}` } }
  }
  const pa = out.plannedActivity
  if (pa?.format && !pa.format.lightened) {
    const f = lighterFormat(pa.format)
    out = { ...out, plannedActivity: { ...pa, duration: f.minutes, rounds: formatRounds(f), targetRpe: Math.min(pa.targetRpe ?? LIGHTER_FORMAT_RPE, LIGHTER_FORMAT_RPE), format: f, reason: `${(pa.reason ?? '').replace(formatHow(pa.format), formatHow(f))} ${W.lighterFormat}`.trim() } }
  }
  return out
}
