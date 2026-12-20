// ---------------------------------------------------------------------------
// A SET FROM THE WATCH FOR A WORKOUT OF HIS OWN (builder WA1, 19 Dec 2026). Saved through the own workout's own tick
// (own-workout-tick.ts: the reading, the save, the set number after the day's), into THAT workout, never onto the plan's
// session; once (a set already saved there is done, whatever the watch sends again); an "Undo set N" on the watch takes
// it off with the session's own delete.
//
// A WORKOUT PUT ON TODAY AND NOT YET STARTED is started by its first set from the watch, exactly as its Start button
// starts it on the phone (workoutFromPlan, live), so the watch is the phone's remote and never a second record.
//
// THE PLAN'S HARD STOPS HOLD ON NUMBERS CHANGED ON THE WATCH (his ruling 28 Nov 2026, "Same hard stop as the plan", for
// a workout of his own): a weight over the kit's ceiling for that lift, or reps under 8 while pregnant, is not saved and
// is said on the phone with the reason (ownPlanHardStop, one rule with the saved-workout editor and the chat's card).
// Numbers the watch did not change are the workout's own, which met those stops when it was made.
// ---------------------------------------------------------------------------
import type { UserProfile } from './types'
import type { SaveSetInput } from './set-log-store'
import type { ExerciseSetLog } from './types'
import type { WatchSet } from './watch-session'
import { type OwnWorkout } from './own-workout'
import { type OwnPlan, workoutFromPlan, ownPlanHardStop } from './own-workout-plans'
import { tickOwnSet } from './own-workout-tick'
import { readOwnRowId } from './watch-own'

export interface OwnWatchCtx {
  profileId: string
  today: string
  nowIso: string
  workouts: readonly OwnWorkout[]
  plans: readonly OwnPlan[]
  profile: UserProfile | null | undefined
  weekNumber: number | null
  day: string
  logOwnSet: (input: SaveSetInput) => ExerciseSetLog | null
  deleteSet: (p: { userId: string; date: string; exerciseId: string; setNumber: number; isWarmup: boolean; dropIndex: number }) => unknown
  /** The set numbers already used on that date for an exercise (the session's own logs). */
  taken: (exerciseId: string) => number[]
}

export type OwnWatchStep =
  | { done: true; workout?: OwnWorkout }
  | { done: false; why: 'missing' | 'typed' | 'refused'; say: string }

const refOf = (w: Pick<OwnWorkout, 'id' | 'planId'>) => w.planId ?? w.id

/** True when a watch set names a row of a workout of his own (own:<ref>:<item>). */
export function isOwnWatchSet(s: Pick<WatchSet, 'exerciseId'>): boolean { return readOwnRowId(s.exerciseId) != null }

/** What to do with one set from the watch for a workout of his own (see the top). Returns the workout to keep, if any. */
export function ownWatchSetStep(s: WatchSet, ctx: OwnWatchCtx): OwnWatchStep {
  const at = readOwnRowId(s.exerciseId)
  if (!at || s.date !== ctx.today) return { done: false, why: 'missing', say: `From your watch: set ${s.setNumber} of ${s.name} isn't on today's workout.` }
  // An own workout has no build-up rows and no "How did that feel?": nothing to save, so nothing waits.
  if (s.warmup || s.effort) return { done: true }
  let w = ctx.workouts.find(x => x.date === ctx.today && refOf(x) === at.ref) ?? null
  if (!w) {
    if (s.undo) return { done: true }
    const plan = ctx.plans.find(p => !p.deleted && p.id === at.ref && p.onDates.includes(ctx.today))
    if (!plan) return { done: false, why: 'missing', say: `From your watch: set ${s.setNumber} of ${s.name} isn't on today's workout.` }
    w = workoutFromPlan(plan, ctx.today, 'live', ctx.nowIso, ctx.taken)
  }
  const item = w.items[at.itemIndex]
  if (!item || item.kind !== 'lift' || item.name !== s.name) return { done: false, why: 'missing', say: `From your watch: set ${s.setNumber} of ${s.name} isn't on today's workout.` }
  const index = s.setNumber - 1
  const existing = item.sets[index]
  if (s.undo) {
    if (!existing?.done) return { done: true }
    ctx.deleteSet({ userId: ctx.profileId, date: w.date, exerciseId: item.exerciseId, setNumber: existing.setNumber, isWarmup: false, dropIndex: 0 })
    return { done: true, workout: { ...w, items: w.items.map((it, k) => (k === at.itemIndex && it.kind === 'lift' ? { ...it, sets: it.sets.map((x, j) => (j === index ? { ...x, done: false } : x)) } : it)) } }
  }
  // ONCE: a set already saved on that row is done, however often the watch sends it.
  if (existing?.done) return { done: true }
  const numbers = { ...(s.reps != null ? { reps: s.reps } : {}), ...(s.kg != null ? { kg: s.kg } : {}) }
  if (ctx.profile && (s.reps != null || s.kg != null)) {
    const stop = ownPlanHardStop([{ kind: 'lift', key: 'watch', name: item.name, exerciseId: item.exerciseId, sets: 1, restSeconds: item.restSeconds,
      reps: s.reps != null ? String(s.reps) : '', weight: s.kg != null ? String(s.kg) : '' }], ctx.profile)
    if (stop) return { done: false, why: 'refused', say: `From your watch: ${stop}` }
  }
  const out = tickOwnSet(w, at.itemIndex, index, { logOwnSet: ctx.logOwnSet, taken: ctx.taken }, { userId: ctx.profileId, weekNumber: ctx.weekNumber, day: ctx.day }, numbers)
  if (!out.ok) return { done: false, why: out.why === 'refused' ? 'refused' : 'typed', say: `From your watch: set ${s.setNumber} of ${s.name}: ${out.say}` }
  return { done: true, workout: out.workout }
}

/**
 * A WORKOUT OF HIS STARTED ON THE WATCH: the one put on today, begun as of the watch's moment (its Start button's own
 * road). Null when there is nothing to begin (it is begun already, or names nothing on today).
 */
export function ownWorkoutStartedOnWatch(ref: string, startedAtMs: number, ctx: Pick<OwnWatchCtx, 'today' | 'workouts' | 'plans' | 'taken'>): OwnWorkout | null {
  if (ctx.workouts.some(x => x.date === ctx.today && refOf(x) === ref)) return null
  const plan = ctx.plans.find(p => !p.deleted && p.id === ref && p.onDates.includes(ctx.today))
  return plan ? workoutFromPlan(plan, ctx.today, 'live', new Date(startedAtMs).toISOString(), ctx.taken) : null
}
