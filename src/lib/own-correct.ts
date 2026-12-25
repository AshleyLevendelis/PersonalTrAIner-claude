// ---------------------------------------------------------------------------
// "NO, 3x10 DEADLIFTS", SAID OF A WORKOUT OF HIS OWN (25 Dec 2026). Its sets are numbered apart from the plan's
// (circuit-sets.ts), and the correction looked only among the plan's: his three stayed as they were and three more were
// logged on the plan's own rows, ticking a session he never did. The app decides which three he means: the lift's sets he
// logged last, his own workout's or the plan's. His workout's own record (its ticks, reps and weights) follows the log.
// ---------------------------------------------------------------------------
import type { ExerciseSetLog } from './types'
import type { SaveSetInput } from './set-log-store'
import { loadOwnWorkouts, ownWorkoutsOn, saveOwnWorkout, type OwnSet } from './own-workout'

const isLift = (l: ExerciseSetLog, id: string, name: string) => (l.exercise_id ? l.exercise_id === id : l.exercise_name === name)

/** His own working sets of a lift that day, of the workout he logged it in last, and every number the lift has in use. */
export function ownSetsOf(profileId: string, date: string, logs: readonly ExerciseSetLog[], exerciseId: string, name: string): { rows: ExerciseSetLog[]; taken: number[] } {
  const lift = logs.filter(l => isLift(l, exerciseId, name))
  const own = lift.filter(l => l.own && !l.is_warmup && !l.circuit && !(l.drop_index ?? 0)).sort((a, b) => a.set_number - b.set_number)
  const last = own.length ? own.reduce((a, b) => (doneAt(b) >= doneAt(a) ? b : a)) : null
  // Another phone's log has no record of the workout: then they are all one.
  const numbers = last && ownWorkoutsOn(profileId, date).flatMap(w => w.items).flatMap(i => (i.kind === 'lift' && i.exerciseId === exerciseId ? [i.sets.filter(s => s.done).map(s => s.setNumber)] : [])).find(n => n.includes(last.set_number))
  return { rows: numbers ? own.filter(l => numbers.includes(l.set_number)) : own, taken: lift.map(l => l.set_number) }
}

const doneAt = (l: ExerciseSetLog) => Date.parse(l.completed_at ?? '') || 0
/** Of two groups of a lift's sets, whether the first was logged after the second. */
export const loggedLater = (a: readonly ExerciseSetLog[], b: readonly ExerciseSetLog[]): boolean =>
  a.length > 0 && (b.length === 0 || Math.max(...a.map(doneAt)) > Math.max(...b.map(doneAt)))

/** What a correction did to his own workout's sets: the numbers it took off, and what it wrote. */
export interface OwnCorrection { exerciseId: string; was: number[]; now: Pick<SaveSetInput, 'setNumber' | 'weightKg' | 'repsCompleted'>[] }
/** One exercise of a workout's record, before and after. */
export interface OwnRecordChange { workoutId: string; itemKey: string; before: OwnSet[]; after: OwnSet[] }

/** The workout's record made to say what the log now says. Null: this phone holds no record of those sets. */
export function followOwnCorrection(profileId: string, date: string, c: OwnCorrection): OwnRecordChange | null {
  for (const w of ownWorkoutsOn(profileId, date)) for (const item of w.items) {
    if (item.kind !== 'lift' || item.exerciseId !== c.exerciseId || !item.sets.some(s => s.done && c.was.includes(s.setNumber))) continue
    const after = item.sets.map(s => (s.done && c.was.includes(s.setNumber) ? { ...s, done: false } : s))
    c.now.forEach((n, i) => {
      const set: OwnSet = { setNumber: n.setNumber, weight: n.weightKg > 0 ? String(n.weightKg) : '', reps: String(n.repsCompleted), done: true }
      const at = i < c.was.length ? after.findIndex(s => s.setNumber === c.was[i]) : after.findIndex(s => !s.done && s.setNumber === n.setNumber)
      if (at >= 0) after[at] = set; else after.push(set)
    })
    putSets(profileId, w.id, item.key, after)
    return { workoutId: w.id, itemKey: item.key, before: item.sets, after }
  }
  return null
}

/** The record as it was before the correction; where he has changed it since, only what the correction had written is taken back. */
export function undoOwnRecord(profileId: string, c: OwnRecordChange): void {
  const item = loadOwnWorkouts(profileId).find(w => w.id === c.workoutId)?.items.find(i => i.key === c.itemKey)
  if (item?.kind !== 'lift') return
  if (JSON.stringify(item.sets) === JSON.stringify(c.after)) return putSets(profileId, c.workoutId, c.itemKey, c.before)
  putSets(profileId, c.workoutId, c.itemKey, item.sets.map((s, i) => (c.after[i] && c.before[i] !== undefined && JSON.stringify(s) === JSON.stringify(c.after[i]) ? c.before[i] : s)))
}

function putSets(profileId: string, workoutId: string, itemKey: string, sets: OwnSet[]): void {
  const w = loadOwnWorkouts(profileId).find(x => x.id === workoutId)
  if (w) saveOwnWorkout(profileId, { ...w, items: w.items.map(i => (i.key === itemKey && i.kind === 'lift' ? { ...i, sets } : i)) })
}
