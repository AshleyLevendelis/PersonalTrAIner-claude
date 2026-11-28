// ---------------------------------------------------------------------------
// CHANGING ONE EXERCISE'S SETS OR REPS (advise, then allow, item 12; his ruling 28 Nov 2026: "users can add or remove
// or change workouts, days' workouts, single exercises, whatever they want, and we just guide them").
//
// He picks the numbers; the app says what they cost and then does it. The only refusal here is a hard stop of his
// (the pregnancy rep floor), and the shapes that have no sets or reps to change (a timed hold, a carry, intervals).
//
// TODAY changes this week's slot. THE BLOCK moves every later week of the block by the SAME STEP (CSCS, mine): the
// plan's weeks differ on purpose (a deload is lighter, a later week may climb), so writing one number into every week
// would flatten the block's shape. Two sets more today means two sets more in each week, never below one set or one
// rep. A later week whose slot holds a different movement is left alone (the slot rule removal and swap use).
//
// NO SETTLE PASS. The shared tail would put an accessory back under its day's main lift, which silently undoes what he
// asked for; the cost is said instead (`advice`).
// ---------------------------------------------------------------------------

import { getRoleSetCeiling, getRoleSetFloor } from './exercise-plan'
import { getExerciseEntry, getVolumeRole } from './exercise-db'
import { isMovementPrepRow } from './session-duration'
import { isPregnant } from './health-conditions'
import { PREGNANCY_REP_FLOOR } from './pregnancy-rules'
import type { SwapScope } from './mesocycle-edit'
import type { Exercise, MesocycleWeek, UserProfile } from './types'

export interface RepRange { low: number; high: number }

/** "8-10" -> 8..10, "12" -> 12..12; null for a time, a distance or anything else. */
export function readRepRange(reps: string | undefined | null): RepRange | null {
  const m = String(reps ?? '').trim().match(/^(\d+)\s*(?:[-–]\s*(\d+))?$/)
  if (!m) return null
  const low = Number(m[1])
  const high = m[2] ? Number(m[2]) : low
  return low >= 1 && high >= low ? { low, high } : null
}

export function writeRepRange(r: RepRange): string {
  return r.low === r.high ? String(r.low) : `${r.low}-${r.high}`
}

/** The most sets or reps the screen offers: a bound on a typing slip, not a training rule. */
export const MAX_SETS = 10
export const MAX_REPS = 50

export interface DoseChangeParams {
  mesocycle: MesocycleWeek[]
  profile: UserProfile
  weekNumber: number
  dayName: string
  exIndex: number
  sets: number
  reps: RepRange | null
  scope: SwapScope
}

export interface DoseChangeResult {
  mesocycle: MesocycleWeek[]
  changed: boolean
  refusal?: string
  /** What the new numbers cost, in the order a coach would say it. Shown before the tap, never a block. */
  advice: string[]
}

function sameMovement(slot: Exercise, target: Exercise): boolean {
  if (slot.name === target.name) return true
  const a = getExerciseEntry(slot.name)?.substitution_group
  const b = getExerciseEntry(target.name)?.substitution_group
  return !!a && a === b
}

function weeksReached(mesocycle: MesocycleWeek[], weekNumber: number, scope: SwapScope): Set<number> {
  if (scope === 'today') return new Set([weekNumber])
  const current = mesocycle.find(w => w.week_number === weekNumber)
  if (!current) return new Set([weekNumber])
  return new Set(mesocycle.filter(w => w.block_number === current.block_number && w.week_number >= weekNumber).map(w => w.week_number))
}

/** A lift with something to make heavier: a weight on it, or a machine, cable or band. */
function canBeMadeHeavier(ex: Exercise): boolean {
  if ((ex.suggested_load_kg ?? 0) > 0 || (ex.suggested_added_load_kg ?? 0) > 0) return true
  const eq = getExerciseEntry(ex.name)?.equipment ?? []
  return eq.some(e => /machine|cable|band|barbell|dumbbell|kettlebell|smith/i.test(String(e)))
}

/**
 * The advice for new numbers on one exercise (CSCS, mine; basis in BACKLOG). Each line says what the change does to
 * the training effect and the better option; none refuses.
 */
export function doseAdvice(ex: Exercise, sets: number, reps: RepRange | null, profile: UserProfile): string[] {
  const out: string[] = []
  const entry = getExerciseEntry(ex.name)
  const role = entry ? getVolumeRole(entry) : null
  const isLong = (profile.session_duration_preference || '45-60') === '90+'
  const main = ex.tier === 'tier_1_primary'
  if (role && !isMovementPrepRow(ex)) {
    const floor = getRoleSetFloor(role)
    const ceiling = getRoleSetCeiling(role, isLong)
    if (sets > ceiling) out.push(`${sets} sets is more than the ${ceiling} your plan gives ${ex.name}. Past that, the extra sets add tiredness faster than they add results, and the rest of the session pays for it.`)
    if (sets < floor) out.push(`${sets} set${sets === 1 ? '' : 's'} is under the ${floor} your plan keeps for ${ex.name}, so it will do less for you. It still counts.`)
  }
  if (reps) {
    if (reps.high > 20 && canBeMadeHeavier(ex)) out.push(`Past 20 reps this trains stamina more than strength or size. A heavier weight for fewer reps keeps what it's in your plan for.`)
    if (reps.low < 6 && !main && !isMovementPrepRow(ex)) out.push(`Under 6 reps is heavy work, which your plan keeps for the day's main lift. Here it costs more recovery than it gives back.`)
    const was = readRepRange(ex.reps)
    if (was && (reps.low !== was.low || reps.high !== was.high) && canBeMadeHeavier(ex)) {
      out.push(reps.low > was.high
        ? `The weight was set for ${writeRepRange(was)} reps, so it will feel heavier for ${writeRepRange(reps)}: go a little lighter.`
        : reps.high < was.low
          ? `The weight was set for ${writeRepRange(was)} reps, so ${writeRepRange(reps)} can take a little more.`
          : '')
    }
  }
  return out.filter(Boolean)
}

/**
 * Change one exercise's sets and reps, today or for the rest of the block. Advice comes back with the result, before
 * anything is saved by the caller; the one hard stop is the pregnancy rep floor.
 */
export function changeExerciseDose(p: DoseChangeParams): DoseChangeResult {
  const { mesocycle, profile, weekNumber, dayName, exIndex, sets, reps, scope } = p
  const week = mesocycle.find(w => w.week_number === weekNumber)
  const target = week?.days.find(d => d.day === dayName)?.exercises[exIndex]
  if (!target) return { mesocycle, changed: false, refusal: "I couldn't find that exercise on that day.", advice: [] }
  const was = readRepRange(target.reps)
  if (reps && !was) return { mesocycle, changed: false, refusal: `${target.name} is done for ${target.reps}, not a number of reps, so only its sets can change.`, advice: [] }
  if (!Number.isInteger(sets) || sets < 1 || sets > MAX_SETS) return { mesocycle, changed: false, refusal: `Sets go from 1 to ${MAX_SETS}. To skip it today, take it out of the session instead.`, advice: [] }
  if (reps && (reps.low < 1 || reps.high > MAX_REPS || reps.low > reps.high)) return { mesocycle, changed: false, refusal: `Reps go from 1 to ${MAX_REPS}, the lower number first.`, advice: [] }
  // HIS HARD STOP (his ruling 28 Nov 2026, the four hard stops): while pregnant every set stays at 8 reps or more.
  if (reps && isPregnant(profile) && reps.low < PREGNANCY_REP_FLOOR) {
    return { mesocycle, changed: false, refusal: `While you're pregnant your plan keeps every set at ${PREGNANCY_REP_FLOOR} reps or more, so ${writeRepRange(reps)} can't be saved.`, advice: [] }
  }
  const setStep = sets - target.sets
  const lowStep = reps && was ? reps.low - was.low : 0
  const highStep = reps && was ? reps.high - was.high : 0
  if (setStep === 0 && lowStep === 0 && highStep === 0) return { mesocycle, changed: false, refusal: 'Those are the numbers it already has.', advice: [] }

  const reach = weeksReached(mesocycle, weekNumber, scope)
  let changed = false
  const next = mesocycle.map(w => {
    if (!reach.has(w.week_number)) return w
    const d = w.days.find(x => x.day === dayName)
    const slot = d?.exercises[exIndex]
    if (!d || !slot || !sameMovement(slot, target)) return w
    const slotReps = readRepRange(slot.reps)
    // THIS WEEK takes his numbers exactly; a later week moves by the same step from its own.
    const isThis = w.week_number === weekNumber
    const newSets = isThis ? sets : Math.min(MAX_SETS, Math.max(1, slot.sets + setStep))
    let newReps = slot.reps
    if (reps && slotReps) {
      const low = isThis ? reps.low : Math.max(1, slotReps.low + lowStep)
      const high = isThis ? reps.high : Math.min(MAX_REPS, Math.max(low, slotReps.high + highStep))
      newReps = writeRepRange({ low: isPregnant(profile) ? Math.max(PREGNANCY_REP_FLOOR, low) : low, high: Math.max(high, isPregnant(profile) ? PREGNANCY_REP_FLOOR : 1) })
    }
    if (newSets === slot.sets && newReps === slot.reps) return w
    changed = true
    const exercises = d.exercises.map((e, i) => (i === exIndex ? { ...e, sets: newSets, reps: newReps } : e))
    return { ...w, days: w.days.map(x => (x.day === dayName ? { ...x, exercises } : x)) }
  })
  const advice = doseAdvice(target, sets, reps, profile)
  return changed ? { mesocycle: next, changed: true, advice } : { mesocycle, changed: false, refusal: "I couldn't find that exercise on that day.", advice: [] }
}
