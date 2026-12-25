// ---------------------------------------------------------------------------
// WHOSE WORK IS ON A DAY: THE PLAN'S SESSION, OR A WORKOUT OF HIS OWN (23 Dec 2026).
//
// A hotel workout done INSTEAD of the plan's session was forgotten after its first set: the day went back to "Squat &
// Legs, 0 of 4", and after Finish it read "not finished" with the hotel's sets listed under the plan's session. His
// ruling of 8 Nov is "Count it as a session". Every reader had its own idea of what a logged set meant.
//
// ONE FACT, READ HERE AND NOWHERE ELSE:
//   - A SET is his own workout's when it carries an own workout's number (circuit-sets.ts, OWN_SET_FROM: on the row itself,
//     so another phone and next month agree), or when this phone's record of the workout holds it (the ones logged before
//     the numbers had a band of their own). `withOwnMarks` says so on each row (`own`), and the plan's count skips it.
//   - A DAY is his own workout's when it was swapped for one by name. It is to do, under way, or done.
//
// So sets logged on the plan's session before he swapped stay the plan's, a swap taken back leaves the plan's session with
// exactly its own sets, and a workout done AS WELL AS the plan's never ticks, finishes or closes it.
// ---------------------------------------------------------------------------
import { isOwnNumber } from './circuit-sets'
import { loadOwnWorkouts, ownWorkoutsOn, type OwnWorkout } from './own-workout'
import { ownPlans, type OwnPlan } from './own-workout-plans'
import { readDesignerSwaps } from './designer-swaps'
import type { CardioLog, ExerciseSetLog } from './types'

const keyOf = (exerciseId: string | null | undefined, setNumber: number) => `${exerciseId ?? ''}#${setNumber}`
const savedKeys = (w: OwnWorkout) => w.items.flatMap(i => (i.kind === 'lift' ? i.sets.filter(s => s.done).map(s => keyOf(i.exerciseId, s.setNumber)) : []))

type OwnRow = Pick<ExerciseSetLog, 'set_number' | 'exercise_id' | 'date' | 'is_warmup'> & { own?: boolean }

/** The day's rows, each of his own workouts' sets marked `own`. A build-up row is never one (his own has none). */
export function withOwnMarks<R extends OwnRow>(profileId: string | null | undefined, rows: R[]): R[] {
  if (rows.length === 0) return rows
  const mine = new Map<string, Set<string>>()
  if (profileId) {
    for (const w of loadOwnWorkouts(profileId)) {
      const keys = savedKeys(w)
      if (keys.length > 0) mine.set(w.date, new Set([...(mine.get(w.date) ?? []), ...keys]))
    }
  }
  let changed = false
  const out = rows.map(r => {
    const own = !r.is_warmup && (isOwnNumber(r.set_number) || !!mine.get(r.date)?.has(keyOf(r.exercise_id, r.set_number)))
    if (own === !!r.own) return r
    changed = true
    return { ...r, own }
  })
  return changed ? out : rows
}

/** A working set of the PLAN'S session: not a build-up, not a circuit's, not his own workout's. */
export function isPlanSet(l: Pick<ExerciseSetLog, 'is_warmup' | 'circuit' | 'own'>): boolean {
  return !l.is_warmup && !l.circuit && !l.own
}

/** His own workout standing in for a day's session: still to do (the plan it is saved as), begun, or done. */
export type OwnInstead =
  | { state: 'todo'; name: string; plan: OwnPlan }
  | { state: 'open' | 'done'; name: string; workout: OwnWorkout }

/**
 * THE WORKOUT OF HIS OWN A DAY WAS SWAPPED FOR, or null when it was swapped for something else. By the name the swap
 * wrote, or by the saved workout behind it, so renaming either one does not lose the day.
 */
export function ownInsteadOf(profileId: string, date: string, swappedFor: string | null | undefined): OwnInstead | null {
  if (!swappedFor) return null
  // A saved workout renamed since keeps its days: the swap's own mark holds its id (designer-swaps.ts).
  const id = readDesignerSwaps(profileId).find(m => m.date === date && m.activity === swappedFor)?.workoutId
  const plan = ownPlans(profileId).find(p => p.onDates.includes(date) && (p.name === swappedFor || p.id === id)) ?? null
  const done = [...ownWorkoutsOn(profileId, date)].reverse()
  const w = done.find(x => x.name === swappedFor) ?? (plan ? done.find(x => x.planId === plan.id) : undefined)
  if (w) return { state: w.finishedAtIso ? 'done' : 'open', name: w.name || swappedFor, workout: w }
  return plan ? { state: 'todo', name: plan.name, plan } : null
}

/** How far the thing a day was swapped for has got. */
export type SwapStanding = 'todo' | 'started' | 'done'

/**
 * IS WHAT HE SWAPPED THE DAY FOR DONE? (his ruling 8 Nov 2026, "Count it as a session": done, it counts.)
 *
 * A workout of his own is done once it is finished, and only with work behind it: a finish whose sets were deleted since
 * is not one. Left open on a day gone by, with sets in it, it was done (the plan's own session left open is closed the
 * same way). A walk logged that morning is not the hotel workout. Anything else he swapped for is done once a cardio log
 * is on the day, as before. On a phone that never saw the workout, its sets on the day are all there is to go on.
 */
export function swapStanding(input: {
  profileId?: string; date: string; today: string; swappedFor: string | null | undefined
  workingLogs: readonly ExerciseSetLog[]; cardioLogs: readonly Pick<CardioLog, 'activity_name'>[]
}): SwapStanding {
  const { profileId, date, today, swappedFor, cardioLogs } = input
  const ownRows = input.workingLogs.filter(l => l.own)
  const instead = profileId ? ownInsteadOf(profileId, date, swappedFor) : null
  if (!instead) return cardioLogs.length > 0 || ownRows.length > 0 ? 'done' : 'todo'
  if (instead.state === 'todo') {
    // Sets another workout of his logged on this phone are that one's.
    const others = new Set(ownWorkoutsOn(profileId!, date).flatMap(savedKeys))
    const named = cardioLogs.some(c => c.activity_name === instead.name)
    return named || ownRows.some(l => !others.has(keyOf(l.exercise_id, l.set_number))) || (date < today && cardioLogs.length > 0) ? 'done' : 'todo'
  }
  const w = instead.workout
  // Its own sets, or ones no other workout of his claims (moved since to the exercise he really did).
  const others = new Set(ownWorkoutsOn(profileId!, date).filter(x => x.id !== w.id).flatMap(savedKeys))
  const worked = !!w.scoreLine || w.items.some(i => i.kind === 'cardio' && i.done) || ownRows.some(l => !others.has(keyOf(l.exercise_id, l.set_number)))
  if (!worked) return 'todo'
  return instead.state === 'done' || date < today ? 'done' : 'started'
}
