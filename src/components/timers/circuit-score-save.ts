// ---------------------------------------------------------------------------
// SAVING A CIRCUIT'S SCORE: ONE FUNCTION FOR THE SHEET AND THE COACH (circuit scoring, 19 Dec 2026, item 6: "the coach
// can log a score he tells it through the same function"). In order: the score with the marks of the circuit sets it
// will log (a set saved before its mark could be read by the card's next weight in the gap), the circuit sets (kg × reps
// stations only, each marked circuit), and the workout's cardio row under its own name so the day reads done.
// ---------------------------------------------------------------------------
import { getExerciseId, getExerciseEntry } from '@/lib/exercise-db'
import { blockShape, type RoundConfig } from '@/lib/timer-engine'
import type { EffortKey } from '@/lib/cardio-effort'
import type { ExerciseSetLog } from '@/lib/types'
import type { SaveSetInput } from '@/lib/set-log-store'
import type { CardioLogView } from '@/lib/cardio-log-store'
import { removeCardioLog } from '@/lib/cardio-log-store'
import { logCircuitWorkout } from '@/components/exercise/CardioSetRow'
import {
  circuitFormatOf, sameWorkoutKey, lastScoreFor, circuitScores, compareLine, scoreIsValid, scoreLine, planCircuitSets,
  putCircuitScore, removeCircuitScore, newScoreId, type CircuitScore, type StationEntry, type CircuitSetMark,
} from '@/lib/circuit-score'

const weekdayOf = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' })

export interface SavedCircuitScore { id: string; line: string; sets: CircuitSetMark[]; cardio: CardioLogView | null }

export function saveCircuitScore(args: {
  profileId: string
  date: string
  name: string
  config: RoundConfig
  score: CircuitScore
  /** The stations as he wrote them down; empty when he did not (the coach's route never has them). */
  entries: readonly StationEntry[]
  effort: EffortKey | null
  minutes: number
  liveWeek: number | null
  logs: readonly ExerciseSetLog[]
  logSet: (input: SaveSetInput) => ExerciseSetLog | null
  nowIso: string
}): SavedCircuitScore | null {
  if (!scoreIsValid(args.score)) return null
  const format = circuitFormatOf(args.config)
  const key = sameWorkoutKey(format, args.config.stations ?? [])
  const last = lastScoreFor(circuitScores(args.profileId), key, args.date)
  const taken = (id: string) => args.logs.filter(l => (l.exercise_id ?? '') === id && l.date === args.date).map(l => l.set_number)
  const sets = planCircuitSets({ config: args.config, score: args.score, entries: args.entries, idOf: n => (getExerciseEntry(n) ? getExerciseId(n) : null), takenOn: taken })
  const marks = sets.map(s => ({ date: args.date, exerciseId: s.exerciseId, setNumber: s.setNumber }))
  const id = newScoreId()
  const ok = putCircuitScore(args.profileId, {
    id, key, name: args.name, date: args.date, format, score: args.score, stations: [...args.entries], circuitSets: marks, updatedAt: args.nowIso,
  })
  if (!ok) return null
  for (const s of sets) {
    args.logSet({
      userId: args.profileId, date: args.date, weekNumber: args.liveWeek, day: weekdayOf(args.date), exerciseId: s.exerciseId,
      exerciseName: s.exerciseName, setNumber: s.setNumber, weightKg: s.weightKg, repsCompleted: s.reps, unit: 'reps', circuit: true,
    })
  }
  const cardio = logCircuitWorkout({ profileId: args.profileId, date: args.date, name: args.name, minutes: args.minutes, note: `${scoreLine(args.score)} · ${blockShape(args.config)}`, effort: args.effort })
  if (!cardio) { removeCircuitScore(args.profileId, id, args.nowIso); return null }
  return { id, line: compareLine(last?.score ?? null, args.score), sets: marks, cardio }
}

/** The coach receipt's Undo: the score off (a tombstone) and the workout's cardio row off. False when either failed. */
export async function undoCircuitScore(profileId: string, saved: { id: string; cardio: CardioLogView | null }, nowIso: string): Promise<boolean> {
  const scoreOff = removeCircuitScore(profileId, saved.id, nowIso)
  const cardioOff = saved.cardio ? await removeCardioLog(saved.cardio) : true
  return scoreOff && cardioOff
}
