/**
 * ONE SET OF HIS OWN WORKOUT, TICKED (builder WA1, 19 Dec 2026, his request "build watch support for home and hotel
 * workouts"). The own workout's tick, taken out of its sheet so the watch saves through exactly the same road: the same
 * reading of the boxes, the same save (the session's logOwnSet, with its "more than anyone lifts" refusal), the same
 * set number (numbered after the day's, so it never writes over the plan's sets), the same record kept on the phone.
 * The sheet's tick and a set from the watch both call `tickOwnSet`; nothing else writes an own workout's set.
 */
import type { ExerciseSetLog } from './types'
import type { SaveSetInput } from './set-log-store'
import { type OwnWorkout, type OwnLift, nextOwnSetNumber, readWeight, readReps, ownSetUnit, withAnotherSet } from './own-workout'

export interface OwnTickDeps {
  logOwnSet: (input: SaveSetInput) => ExerciseSetLog | null
  /** The set numbers already used on that date for an exercise (the plan's, an earlier workout's, this one's). */
  taken: (exerciseId: string) => number[]
}

export type OwnTickResult =
  | { ok: true; workout: OwnWorkout; setNumber: number }
  | { ok: false; why: 'reps' | 'weight' | 'refused' | 'missing'; say: string }

/**
 * Saves set `index` (0-based) of the lift at `itemIndex`, with `numbers` typed over the boxes when given (the watch's
 * reps and weight). A set past the lift's last is added first, as the sheet's "Add set" does. Returns the workout as it
 * now stands; nothing is kept on the phone here (the caller saves it, as the sheet's update does).
 */
export function tickOwnSet(
  w: OwnWorkout, itemIndex: number, index: number, deps: OwnTickDeps,
  ctx: { userId: string; weekNumber: number | null; day: string },
  numbers?: { reps?: number; kg?: number },
): OwnTickResult {
  const item = w.items[itemIndex]
  if (!item || item.kind !== 'lift' || index < 0) return { ok: false, why: 'missing', say: "That exercise isn't in this workout." }
  let lift: OwnLift = item
  while (lift.sets.length <= index) lift = withAnotherSet(lift, deps.taken(lift.exerciseId))
  const s = lift.sets[index]
  const weight = numbers?.kg != null ? numbers.kg : readWeight(s.weight)
  const reps = numbers?.reps != null ? numbers.reps : readReps(s.reps)
  if (reps == null || !(reps > 0)) return { ok: false, why: 'reps', say: `Type the ${ownSetUnit(lift.name).word} first.` }
  if (weight == null || !Number.isFinite(weight) || weight < 0) return { ok: false, why: 'weight', say: "That weight doesn't read as a number." }
  // ITS NUMBER WAS CHOSEN WHEN THE WORKOUT BEGAN (25 Dec 2026): another workout of his, or the plan's session for one begun
  // under the old numbers, may have a set logged there since, and this one was written over it. It takes the next one free.
  const used = deps.taken(lift.exerciseId)
  const setNumber = !s.done && used.includes(s.setNumber) ? nextOwnSetNumber(used, lift) : s.setNumber
  const saved = deps.logOwnSet({
    userId: ctx.userId, date: w.date, weekNumber: ctx.weekNumber, day: ctx.day, exerciseId: lift.exerciseId, exerciseName: lift.name,
    setNumber, weightKg: weight, repsCompleted: reps, isBodyweight: weight === 0, unit: ownSetUnit(lift.name).unit,
  })
  if (!saved) return { ok: false, why: 'refused', say: "That weight is more than anyone lifts, so it wasn't saved." }
  const sets = lift.sets.map((x, j) => (j === index
    ? { ...x, setNumber, done: true, ...(numbers?.kg != null ? { weight: String(numbers.kg) } : {}), ...(numbers?.reps != null ? { reps: String(numbers.reps) } : {}) }
    : x))
  return { ok: true, setNumber, workout: { ...w, items: w.items.map((it, k) => (k === itemIndex ? { ...lift, sets } : it)) } }
}
