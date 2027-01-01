// ---------------------------------------------------------------------------
// SAVING A CIRCUIT'S SCORE: ONE FUNCTION FOR THE SHEET AND THE COACH (circuit scoring, 19 Dec 2026, item 6: "the coach
// can log a score he tells it through the same function"). In order: the score with the marks of the circuit sets it
// will log (a set saved before its mark could be read by the card's next weight in the gap), the circuit sets (kg × reps
// stations only, each marked circuit), the workout's cardio row under its own name, and the workout closed for the day.
//
// A WORKOUT HAS ONE SCORE A DAY (the audit of 22 Dec 2026: "4 rounds" and then "4 plus 6" to the coach logged 40 hard
// minutes for 20). Saving again CHANGES it: the same record, its log changed in place, its sets written again.
// ---------------------------------------------------------------------------
import { getExerciseId, getExerciseEntry } from '@/lib/exercise-db'
import { blockShape, type RoundConfig } from '@/lib/timer-engine'
import type { EffortKey } from '@/lib/cardio-effort'
import type { ExerciseSetLog } from '@/lib/types'
import type { SaveSetInput } from '@/lib/set-log-store'
import { amendCardioLog, type CardioLogView } from '@/lib/cardio-log-store'
import { circuitNote } from '@/lib/circuit-note'
import { runColumns, runLogged, type TimedRun } from '@/lib/timed-run'
import { logCircuitWorkout, circuitRpe } from '@/components/exercise/CardioSetRow'
import { closeWorkout, deleteCircuitScore, deleteMarkedSets, logOfScore, pastStamp, weekdayOf } from '@/lib/circuit-day'
import {
  circuitFormatOf, sameWorkoutKey, lastScoreFor, circuitScores, compareLine, scoreIsValid, scoreLine, planCircuitSets, runOf, scoreOnDay,
  circuitLength, circuitMinutes, configOfRecord, putCircuitScore, removeCircuitScore, newScoreId,
  type CircuitScore, type CircuitScoreRecord, type StationEntry, type CircuitSetMark,
} from '@/lib/circuit-score'

export interface SavedCircuitScore { id: string; line: string; sets: CircuitSetMark[]; cardio: CardioLogView | null; /** What it said before, when this changed one. */ before: CircuitScoreRecord | null }

/** Why nothing was saved, for the sheet to say. */
export type ScoreRefusal = 'not_saved' | 'day_unread'

export interface SaveScoreArgs {
  profileId: string
  date: string
  name: string
  config: RoundConfig
  score: CircuitScore
  /** The stations as he wrote them down; empty when he did not; null leaves what is there (the coach never sees them). */
  entries: readonly StationEntry[] | null
  /** His tap; null when he left it blank; undefined leaves what is there. */
  effort: EffortKey | null | undefined
  /** The timer's own minutes when it ran. */
  timerMinutes: number | null
  /** When the timer ran it, for its heart rate and calories (timed-run.ts); none when it was scored by hand. */
  run?: TimedRun | null
  /** What the plan prescribed, for a finisher of the plan's own (RPE 7 for one designed in the chat). */
  prescribedRpe?: number
  liveWeek: number | null
  /** Set numbers already used that day, by exercise; null when that day could not be read. */
  taken: ((exerciseId: string) => readonly number[]) | null
  /** Saves a set WITHOUT opening a gym session (useActiveSession logOwnSet). */
  logOwnSet: (input: SaveSetInput) => ExerciseSetLog | null
  nowIso: string
}

export async function saveCircuitScore(args: SaveScoreArgs): Promise<SavedCircuitScore | ScoreRefusal> {
  const { profileId, date, name, config, score } = args
  if (!scoreIsValid(score)) return 'not_saved'
  const format = circuitFormatOf(config)
  const key = sameWorkoutKey(format, config.stations ?? [])
  const records = circuitScores(profileId)
  const before = scoreOnDay(records, name, date, key)
  const entries = args.entries ?? before?.stations ?? []
  const effort = args.effort === undefined ? before?.run?.effort ?? null : args.effort
  const minutes = circuitMinutes(config, score, args.timerMinutes ?? (before?.run?.timed ? before.run.minutes : null))
  const mine = new Set((before?.circuitSets ?? []).map(m => `${m.exerciseId}|${m.setNumber}`))
  const taken = (id: string) => (args.taken?.(id) ?? []).filter(n => !mine.has(`${id}|${n}`))
  const sets = planCircuitSets({ config, score, entries, idOf: n => (getExerciseEntry(n) ? getExerciseId(n) : null), takenOn: taken })
  // NEVER OVER THAT DAY'S REAL SETS: with the day unread their numbers are not known, so no set is numbered.
  if (sets.length > 0 && !args.taken) return 'day_unread'

  const prescribedRpe = args.prescribedRpe ?? before?.run?.prescribedRpe
  const run = { ...runOf(config, effort, minutes), ...(prescribedRpe != null ? { prescribedRpe } : {}), ...(args.timerMinutes != null || before?.run?.timed ? { timed: true } : {}) }
  const marks = sets.map(s => ({ date, exerciseId: s.exerciseId, setNumber: s.setNumber }))
  const id = before?.id ?? newScoreId()
  const note = circuitNote({ score: scoreLine(score), shape: blockShape(config), effortSaid: effort != null })
  const oldLog = before ? await logOfScore(profileId, before) : null
  if (!putCircuitScore(profileId, { id, key, name, date, format, score, stations: [...entries], circuitSets: marks, run, updatedAt: args.nowIso })) return 'not_saved'
  if (before) deleteMarkedSets(profileId, before.circuitSets)
  for (const s of sets) {
    args.logOwnSet({
      userId: profileId, date, weekNumber: args.liveWeek, day: weekdayOf(date), exerciseId: s.exerciseId,
      exerciseName: s.exerciseName, setNumber: s.setNumber, weightKg: s.weightKg, repsCompleted: s.reps, unit: 'reps', circuit: true, ...pastStamp(profileId, date),
    })
  }
  const amended = !!oldLog && amendCardioLog(oldLog, { notes: note, durationMinutes: minutes, intensityRpe: circuitRpe(effort, prescribedRpe) }, runColumns(args.run))
  const cardio = amended ? { ...oldLog!, notes: note, duration_minutes: minutes } : logCircuitWorkout({ profileId, date, name, minutes, note, effort, prescribedRpe, run: args.run })
  if (!cardio) {
    if (before) putCircuitScore(profileId, before); else removeCircuitScore(profileId, id, args.nowIso)
    deleteMarkedSets(profileId, marks)
    return 'not_saved'
  }
  if (args.run) runLogged(cardio, args.run, { activity: name, minutes, rounds: true })
  closeWorkout(profileId, name, date, scoreLine(score))
  const length = circuitLength(format, run)
  return { id, line: compareLine(lastScoreFor(records, key, date, length, id), score, length), sets: marks, cardio, before }
}

/**
 * The coach receipt's Undo: a first score goes with its log (deleteCircuitScore); a change goes back to what it said
 * before. False when it could not be done, and then the receipt keeps its button.
 */
export async function undoCircuitScore(profileId: string, saved: { id: string; before?: CircuitScoreRecord | null }, logOwnSet: SaveScoreArgs['logOwnSet'], nowIso: string): Promise<boolean> {
  const r = circuitScores(profileId).find(x => x.id === saved.id)
  if (!r) return false
  const was = saved.before
  if (!was) return deleteCircuitScore(profileId, r)
  const config = configOfRecord(was)
  if (!config) return false
  const back = await saveCircuitScore({
    profileId, date: was.date, name: was.name, config, score: was.score, entries: was.stations, effort: was.run?.effort ?? null, prescribedRpe: was.run?.prescribedRpe, timerMinutes: was.run?.timed ? was.run.minutes : null,
    liveWeek: null, taken: id => was.circuitSets.filter(m => m.exerciseId === id).length > 0 ? [Math.min(...was.circuitSets.filter(m => m.exerciseId === id).map(m => m.setNumber)) - 1] : [], logOwnSet, nowIso,
  })
  return typeof back !== 'string'
}
