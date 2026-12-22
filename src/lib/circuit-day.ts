// ---------------------------------------------------------------------------
// A CIRCUIT'S SCORE, ITS LOG, ITS SETS AND ITS WORKOUT MOVE TOGETHER (the audit of 22 Dec 2026). He saved a score and
// Exercise still said "Planned · Start"; he undid the log and the score stayed. A scored circuit is four things kept in
// four places: the score (circuit-score.ts), the day's log (cardio-log-store.ts), the sets of its weighted stations, and
// his own workout for the day. This is the one place that keeps them in step. Fetched only when a circuit is scored,
// changed or taken off.
// ---------------------------------------------------------------------------
import { getExerciseId } from './exercise-db'
import { getAppNow, getLocalDateString } from './dev-clock'
import { deleteSet, putBackCircuitSet, type SaveSetInput } from './set-log-store'
import { readCardioLogsForDate, removeCardioLog, type CardioLogView } from './cardio-log-store'
import { hasAnythingSaved, ownWorkoutsOn, removeOwnWorkout, saveOwnWorkout } from './own-workout'
import { ownPlansOn, workoutFromPlan } from './own-workout-plans'
import {
  circuitScores, putCircuitScore, removeCircuitScore, removedCircuitScores, scoreForLog, scoreLine,
  type CircuitScoreRecord, type CircuitSetMark,
} from './circuit-score'

const now = () => new Date().toISOString()

export const weekdayOf = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' })

/**
 * THE WORKOUT IS DONE FOR THE DAY, whichever road its score came by: the one he opened is finished, and one only put on
 * the day (started from the chat, so never opened) gets its finished copy. No gym session is opened or closed by this.
 */
export function closeWorkout(profileId: string, name: string, date: string, score: string): void {
  const at = getAppNow(profileId).toISOString()
  const open = ownWorkoutsOn(profileId, date).filter(w => w.name === name)
  const mine = open.find(w => w.scoreLine) ?? open.find(w => !w.finishedAtIso) ?? open[0]
  if (mine) { saveOwnWorkout(profileId, { ...mine, finishedAtIso: mine.finishedAtIso ?? at, scoreLine: score }); return }
  const plan = ownPlansOn(profileId, date).find(p => p.name === name)
  if (plan) saveOwnWorkout(profileId, { ...workoutFromPlan(plan, date, isToday(profileId, date) ? 'live' : 'after', at, () => []), finishedAtIso: at, scoreLine: score })
}

/** The score has gone: the workout is his to do again, on the day as it was put there. */
function reopenWorkout(profileId: string, name: string, date: string): void {
  const w = ownWorkoutsOn(profileId, date).find(x => x.name === name && x.scoreLine)
  if (!w) return
  if (w.planId && !hasAnythingSaved(w) && ownPlansOn(profileId, date).some(p => p.id === w.planId)) { removeOwnWorkout(profileId, w.id); return }
  saveOwnWorkout(profileId, { ...w, finishedAtIso: null, scoreLine: undefined })
}

export function deleteMarkedSets(profileId: string, marks: readonly CircuitSetMark[]): void {
  for (const m of marks) deleteSet({ userId: profileId, date: m.date, exerciseId: m.exerciseId, setNumber: m.setNumber, isWarmup: false, dropIndex: 0, byItsScore: true })
}

/** The day's log for a score, or null when it has none (taken off on another phone, or never sent). */
export async function logOfScore(profileId: string, r: CircuitScoreRecord): Promise<CardioLogView | null> {
  const logs = (await readCardioLogsForDate(profileId, r.date)).rows.filter(l => l.activity_name === r.name)
  return logs.find(l => scoreForLog([r], l) && l.notes?.startsWith(scoreLine(r.score))) ?? logs[0] ?? null
}

/** Its log went (Undo, Remove, or the coach's card): the score, its sets and the workout's "done" go with it. */
export function circuitLogRemoved(log: CardioLogView): void {
  const r = scoreForLog(circuitScores(log.user_id), log)
  if (!r) return
  removeCircuitScore(log.user_id, r.id, now())
  deleteMarkedSets(log.user_id, r.circuitSets)
  reopenWorkout(log.user_id, r.name, r.date)
}

/** The score that holds a set, asked BEFORE the set is deleted (the delete lets its mark go), for that delete's Undo. */
export function scoreHolding(profileId: string, date: string, set: Pick<CircuitSetMark, 'exerciseId' | 'setNumber'>): string | null {
  return circuitScores(profileId).find(r => r.circuitSets.some(m => m.date === date && m.exerciseId === set.exerciseId && m.setNumber === set.setNumber))?.id ?? null
}

/**
 * ONE SET OF A CIRCUIT, DELETED AND THEN PUT BACK: its mark goes back on its score and the set back as that circuit's, so
 * it still counts for nothing but the circuit. False when its score has gone since: there is nothing left to put it back on.
 */
export function putBackSetOfScore(profileId: string, scoreId: string | null, set: Omit<SaveSetInput, 'circuit'>): boolean {
  if (scoreId) {
    const r = circuitScores(profileId).find(x => x.id === scoreId)
    if (!r) return false
    putCircuitScore(profileId, { ...r, circuitSets: [...r.circuitSets, { date: set.date, exerciseId: set.exerciseId, setNumber: set.setNumber }], updatedAt: now() })
  }
  putBackCircuitSet(set)
  return true
}

/** Its log was put back: the score as it was, the same sets under the same numbers, and the workout done again. */
export function circuitLogRestored(log: CardioLogView): void {
  const r = scoreForLog(removedCircuitScores(log.user_id), log)
  if (!r) return
  putCircuitScore(log.user_id, { ...r, deleted: false, updatedAt: now() })
  for (const m of r.circuitSets) {
    const st = r.stations.find(s => s.unit === 'kg_reps' && getExerciseId(s.name) === m.exerciseId)
    if (!st || !(st.kg && st.kg > 0) || !(st.value && st.value > 0)) continue
    putBackCircuitSet({
      userId: log.user_id, date: m.date, weekNumber: null, day: weekdayOf(m.date), exerciseId: m.exerciseId, exerciseName: st.name,
      setNumber: m.setNumber, weightKg: st.kg, repsCompleted: Math.round(st.value), unit: 'reps', ...pastStamp(log.user_id, m.date),
    })
  }
  closeWorkout(log.user_id, r.name, r.date, scoreLine(r.score))
}

/** A set told about a past day is done on that day (its noon), never now. */
export function pastStamp(profileId: string, date: string): { completedAtIso?: string } {
  return isToday(profileId, date) ? {} : { completedAtIso: new Date(`${date}T12:00:00`).toISOString() }
}
const isToday = (profileId: string, date: string) => getLocalDateString(getAppNow(profileId)) === date

/**
 * DELETE A SCORE: its log comes off first, because that is the write that can fail (it needs a signal once it is saved);
 * when it does, nothing has changed and the caller says so. The rest follows the log.
 */
export async function deleteCircuitScore(profileId: string, r: CircuitScoreRecord): Promise<boolean> {
  const log = await logOfScore(profileId, r)
  if (log) return await removeCardioLog(log).catch(() => false)
  removeCircuitScore(profileId, r.id, now())
  deleteMarkedSets(profileId, r.circuitSets)
  reopenWorkout(profileId, r.name, r.date)
  return true
}

/**
 * A WHOLE SESSION DELETED FROM HISTORY took the circuit's sets with it (its log and score stay, as the day's cardio does):
 * the score lets go of those set numbers, or they would mark sets he logs there later as a circuit's. Undo hands them back.
 */
export function releaseMarksOn(profileId: string, date: string): { id: string; marks: CircuitSetMark[] }[] {
  const held = circuitScores(profileId).filter(r => r.date === date && r.circuitSets.length > 0)
  for (const r of held) putCircuitScore(profileId, { ...r, circuitSets: [], updatedAt: now() })
  return held.map(r => ({ id: r.id, marks: r.circuitSets }))
}
export function restoreMarks(profileId: string, kept: readonly { id: string; marks: CircuitSetMark[] }[]): void {
  for (const k of kept) {
    const r = circuitScores(profileId).find(x => x.id === k.id)
    if (r) putCircuitScore(profileId, { ...r, circuitSets: k.marks, updatedAt: now() })
  }
}
