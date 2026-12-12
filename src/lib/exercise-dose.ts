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

import { getRoleSetCeiling, getRoleSetFloor, reconcilePerSetLoads, loadingSetFloor } from './exercise-plan'
import { getExerciseEntry, getVolumeRole } from './exercise-db'
import { isMovementPrepRow } from './session-duration'
import { isPregnant, lateInPregnancy } from './health-conditions'
import { PREGNANCY_REP_FLOOR } from './pregnancy-rules'
import { formatLoad, labelModeForEntry, prescribeLoad } from './load-prescription'
import { plannedWeightCeiling, plannedWeightStop } from './weight-ceiling'
import type { SwapScope } from './mesocycle-edit'
import type { Exercise, MesocycleWeek, UserProfile, WorkoutDay } from './types'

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

/**
 * WHERE THE SAME LIFT SITS IN A LATER WEEK (the review, 28 Nov 2026): at the same place, or, when that week was
 * reordered or had something added, wherever that movement is on the day. -1 when the day does not hold it.
 */
function slotIndexIn(exercises: readonly Exercise[], exIndex: number, target: Exercise): number {
  // The NAME first, where it was and then anywhere on the day; only then a variant of it (the block's own rotation),
  // so a neighbour of the same movement group is never taken for it.
  if (exercises[exIndex]?.name === target.name) return exIndex
  const byName = exercises.findIndex(e => e.name === target.name)
  if (byName >= 0) return byName
  if (exercises[exIndex] && sameMovement(exercises[exIndex], target)) return exIndex
  return exercises.findIndex(e => sameMovement(e, target))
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
export function doseAdvice(ex: Exercise, sets: number, reps: RepRange | null, profile: UserProfile, mainLift?: Exercise | null,
  /** A loading week (not a deload or testing week): the floor is the one generation gave the slot (the lead's review). */
  loadingWeek = true): string[] {
  const out: string[] = []
  const entry = getExerciseEntry(ex.name)
  const role = entry ? getVolumeRole(entry) : null
  const isLong = (profile.session_duration_preference || '45-60') === '90+'
  const main = ex.tier === 'tier_1_primary'
  if (role && !isMovementPrepRow(ex)) {
    // THE FLOOR GENERATION GAVE IT (the lead's review, 11 Dec 2026): in a loading week an accessory past beginner starts at
    // 3 (exercise-plan.ts loadingSetFloor), so 2 is under it; a deload or testing week keeps the role's own floor.
    const floor = loadingWeek ? Math.max(getRoleSetFloor(role), loadingSetFloor(entry, profile)) : getRoleSetFloor(role)
    const ceiling = getRoleSetCeiling(role, isLong)
    if (sets > ceiling) out.push(`${sets} sets is more than the ${ceiling} your plan gives ${ex.name}. Past that, the extra sets add tiredness faster than they add results, and the rest of the session pays for it.`)
    if (sets < floor) out.push(`${sets} set${sets === 1 ? '' : 's'} is under the ${floor} your plan keeps for ${ex.name}, so it will do less for you. It still counts.`)
    // MORE SETS THAN THE DAY'S MAIN LIFT (the review, 28 Nov 2026; the 26 Nov rule "no accessory holds more sets than
    // its day's main lift", said instead of enforced, because he asked for it).
    if (!main && mainLift && mainLift.name !== ex.name && sets > mainLift.sets) out.push(`That's more sets than ${mainLift.name} gets (${mainLift.sets}), the day's main lift. Extra work on ${ex.name} uses energy the main lift needs; the main lift is where the day's progress comes from.`)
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
  const setStep = sets - target.sets
  const lowStep = reps && was ? reps.low - was.low : 0
  const highStep = reps && was ? reps.high - was.high : 0
  // HIS HARD STOP (his ruling 28 Nov 2026, the four hard stops): while pregnant every WORKING set stays at 8 reps or
  // more. Asked only of reps he moved: a warm-up drill's 5 is generation's own (its floor covers working sets), and
  // adding a set to it must not be refused over a number he never touched (the review, 28 Nov 2026).
  if (reps && (lowStep !== 0 || highStep !== 0) && !isMovementPrepRow(target) && isPregnant(profile) && reps.low < PREGNANCY_REP_FLOOR) {
    return { mesocycle, changed: false, refusal: `While you're pregnant your plan keeps every set at ${PREGNANCY_REP_FLOOR} reps or more, so ${writeRepRange(reps)} can't be saved.`, advice: [] }
  }
  if (setStep === 0 && lowStep === 0 && highStep === 0) return { mesocycle, changed: false, refusal: 'Those are the numbers it already has.', advice: [] }

  const reach = weeksReached(mesocycle, weekNumber, scope)
  let changed = false
  const next = mesocycle.map(w => {
    if (!reach.has(w.week_number)) return w
    const d = w.days.find(x => x.day === dayName)
    const at = d ? slotIndexIn(d.exercises, exIndex, target) : -1
    const slot = d?.exercises[at]
    if (!d || !slot) return w
    const slotReps = readRepRange(slot.reps)
    // THIS WEEK takes his numbers exactly; a later week moves by the same step from its own.
    const isThis = w.week_number === weekNumber
    const newSets = isThis ? sets : Math.min(MAX_SETS, Math.max(1, slot.sets + setStep))
    let newReps = slot.reps
    if (reps && slotReps) {
      const low = isThis ? reps.low : Math.max(1, slotReps.low + lowStep)
      const high = isThis ? reps.high : Math.min(MAX_REPS, Math.max(low, slotReps.high + highStep))
      const floor = isPregnant(profile) && !isMovementPrepRow(slot) ? PREGNANCY_REP_FLOOR : 1
      newReps = writeRepRange({ low: Math.max(floor, low), high: Math.max(high, floor) })
    }
    if (newSets === slot.sets && newReps === slot.reps) return w
    changed = true
    // THE PER-SET WEIGHTS FOLLOW THE SET COUNT (the review: 3 chips over 5 boxes), through the generator's own pass.
    const changedEx: Exercise = { ...slot, sets: newSets, reps: newReps, per_set_load: slot.per_set_load ? [...slot.per_set_load] : slot.per_set_load }
    reconcilePerSetLoads([{ day: d.day, focus: d.focus, exercises: [changedEx] } as WorkoutDay])
    const exercises = d.exercises.map((e, i) => (i === at ? changedEx : e))
    return { ...w, days: w.days.map(x => (x.day === dayName ? { ...x, exercises } : x)) }
  })
  const mainLift = week?.days.find(d => d.day === dayName)?.exercises.find(e => e.tier === 'tier_1_primary') ?? null
  const advice = doseAdvice(target, sets, reps, profile, mainLift, !!week && !week.is_deload && !week.isCalibrationWeek)
  return changed ? { mesocycle: next, changed: true, advice } : { mesocycle, changed: false, refusal: "I couldn't find that exercise on that day.", advice: [] }
}

// ---------------------------------------------------------------------------
// CHANGING ONE EXERCISE'S WEIGHT (item 12, its second half, 28 Nov 2026).
//
// THE HARD STOP is the plan's own load ceiling for that lift with his kit, asked of prescribeLoad itself (the one place
// the table, a stated limit and a bag's strap limit all live; beat-target-offer.ts's reachableKg does the same). Over
// it is refused with the number it can be.
//
// TODAY'S CARD SHOWS IT: the slot is marked `weight_set_by_user`, which the card's live progression and the week's
// settle passes leave alone (without it the log's number wins on most days, measured by trace: TodayPanel's
// progression and cardLoadFor). Only this week's slot carries the mark, so his next session reads his log as usual.
// THE BLOCK scales every later week of the block by the same ratio, rounded to the implement and capped at the same
// ceiling, so a deload stays its fraction of the week before (CSCS, mine).
// ---------------------------------------------------------------------------


export interface WeightChangeParams {
  mesocycle: MesocycleWeek[]
  profile: UserProfile
  weekNumber: number
  dayName: string
  exIndex: number
  kg: number
  scope: SwapScope
  /**
   * The weight the card SHOWS now (the lead's review, MUST 3): on today's card it is the log's progression or the
   * break-eased number, not the plan's stored one. The advice and the block's ratio are measured from it.
   */
  fromKg: number
  /**
   * THE LAST DAY THE CHANGE REACHES (MUST 1, swapHardStop's own contract): the day itself for "Just today", the block's
   * last day for "Whole block". The from-28-weeks hold binds any week the change lands in.
   */
  latestDate: string
  /** Why the card's number is lower than the plan's (back after a break), said again when he goes past it. */
  easedNote?: string | null
}

/** The weight rounded to what the implement can be (a plate, a dumbbell pair, a pin), as the plan prescribes it. */
function reachableWeightFor(name: string, kg: number, profile: UserProfile): number | null {
  const entry = getExerciseEntry(name)
  if (!entry) return null
  return prescribeLoad(entry, profile, { forceStartingWeightKg: kg }).starting_weight_kg ?? null
}

/** " per hand", " per leg", " (single side)" or nothing: how the plan says this lift's weight. */
export function unitWord(name: string): string {
  const entry = getExerciseEntry(name)
  const mode = entry ? labelModeForEntry(entry) : 'total'
  return mode === 'per_hand' ? ' per hand' : mode === 'per_leg' ? ' per leg' : mode === 'single_side' ? ' (single side)' : ''
}

/** What a new weight costs, measured from the number he was shown. */
export function weightAdvice(name: string, fromKg: number, kg: number): string[] {
  if (fromKg <= 0) return []
  const change = (kg - fromKg) / fromKg
  const u = unitWord(name)
  if (change > 0.2) return [`That's ${Math.round(change * 100)}% more than the ${fromKg} kg${u} on your card. A jump that size at once raises the risk of a strain; two smaller steps over two sessions gets you there with less.`]
  if (change < -0.3) return [`That's well under the ${fromKg} kg${u} on your card, so it will do less for you. On a rough day it still counts; the plan picks up from what you lift.`]
  return []
}

function withWeight(ex: Exercise, kg: number, mark: boolean, profile: UserProfile): Exercise {
  const entry = getExerciseEntry(ex.name)
  const was = ex.suggested_load_kg ?? kg
  const ratio = was > 0 ? kg / was : 1
  return {
    ...ex,
    suggested_load_kg: kg,
    suggested_load: entry ? formatLoad(kg, labelModeForEntry(entry)) : `~${kg}kg`,
    // EACH SET'S WEIGHT ROUNDED TO THE IMPLEMENT, as the plan prescribes it (SHOULD 6), never to a half kilo.
    per_set_load: ex.per_set_load ? ex.per_set_load.map(s => {
      const k = reachableWeightFor(ex.name, s.load_kg * ratio, profile) ?? s.load_kg
      return { ...s, load_kg: k, display: entry ? formatLoad(k, labelModeForEntry(entry)) : `~${k}kg` }
    }) : ex.per_set_load,
    // His week: whatever held the old number no longer does, and the explainer says it is his. A later week keeps
    // the plan's own hold and words (SHOULD 6).
    ...(mark ? { weight_set_by_user: true, load_hold: undefined, load_guidance: 'You set this weight.' } : {}),
  }
}

export function changeExerciseWeight(p: WeightChangeParams): DoseChangeResult {
  const { mesocycle, profile, weekNumber, dayName, exIndex, kg, scope, fromKg, latestDate, easedNote } = p
  const week = mesocycle.find(w => w.week_number === weekNumber)
  const target = week?.days.find(d => d.day === dayName)?.exercises[exIndex]
  if (!target) return { mesocycle, changed: false, refusal: "I couldn't find that exercise on that day.", advice: [] }
  if (target.suggested_load_kg == null) return { mesocycle, changed: false, refusal: `${target.name} has no weight to set: it is your body weight. Its reps and sets can change.`, advice: [] }
  if (!Number.isFinite(kg) || kg <= 0) return { mesocycle, changed: false, refusal: 'Type a weight above 0 kg.', advice: [] }
  // HIS HARD STOP (the load ceilings): one ceiling with every other path (weight-ceiling.ts). An exercise the app cannot
  // find (a near-copy that did not load offline) is FAILED CLOSED: refused, never written unrounded (MUST 2).
  const ceiling = plannedWeightCeiling(target.name, profile)
  const set = ceiling.known ? reachableWeightFor(target.name, kg, profile) : null
  if (!ceiling.known || set == null) return { mesocycle, changed: false, refusal: `The app can't find ${target.name} right now, so it can't check a weight against your kit. Try again with a signal, or change its sets and reps.`, advice: [] }
  const over = plannedWeightStop(target.name, kg, ceiling)
  if (over) return { mesocycle, changed: false, refusal: over, advice: [] }
  // HIS HARD STOP (the pregnancy rules): from 28 weeks the plan holds every weight, on the LAST day the change reaches.
  if (lateInPregnancy(profile, latestDate) && set > fromKg) {
    return { mesocycle, changed: false, refusal: `From 28 weeks pregnant your plan holds every weight where it is, so ${target.name} can't go above ${fromKg} kg${unitWord(target.name)}${scope === 'permanent' ? ' in any week this reaches' : ''}. Lighter can.`, advice: [] }
  }
  if (set === fromKg && set === target.suggested_load_kg) return { mesocycle, changed: false, refusal: 'That is the weight it already has.', advice: [] }
  // A TESTING WEEK'S NUMBER IS A SEARCH, NOT A PRESCRIPTION (MUST 3): later weeks are set from what he lifts in it, so a
  // block change from it would compound its discount. Only this week moves, and that is said.
  const testing = !!week?.isCalibrationWeek
  const reach = weeksReached(mesocycle, weekNumber, testing ? 'today' : scope)
  // LATER WEEKS MOVE FROM THE PLAN'S OWN NUMBER, never the card's (the lead's re-review, MUST A): the card's number can
  // carry a break's easing or the log's progression, and a ratio to it would compound into every later week (after a
  // break, setting the plan's own 100 kg over a card's 90 would have put next week's 102.5 at 112.5). When the card
  // shows the plan's own number the ratio is his change; when it does not, the later weeks stay as the plan has them,
  // and that is said.
  const cardIsPlan = fromKg === target.suggested_load_kg
  const ratio = cardIsPlan && fromKg > 0 ? set / fromKg : 1
  let changed = false
  const next = mesocycle.map(w => {
    if (!reach.has(w.week_number)) return w
    const d = w.days.find(x => x.day === dayName)
    const at = d ? slotIndexIn(d.exercises, exIndex, target) : -1
    const slot = d?.exercises[at]
    if (!d || !slot || slot.suggested_load_kg == null) return w
    const isThis = w.week_number === weekNumber
    const kgHere = isThis ? set : Math.min(ceiling.kg, reachableWeightFor(slot.name, slot.suggested_load_kg * ratio, profile) ?? slot.suggested_load_kg)
    changed = true
    const exercises = d.exercises.map((e, i) => (i === at ? withWeight(e, kgHere, isThis, profile) : e))
    return { ...w, days: w.days.map(x => (x.day === dayName ? { ...x, exercises } : x)) }
  })
  const advice = weightAdvice(target.name, fromKg, set)
  if (set !== kg) advice.unshift(`${kg} kg isn't a weight your kit makes, so it's set at ${set} kg${unitWord(target.name)}.`)
  if (easedNote && set > fromKg) advice.push(easedNote)
  if (!cardIsPlan && !testing && scope === 'permanent' && reach.size > 1) advice.push(`The weeks after this one stay as your plan has them: today's ${fromKg} kg came from your recent lifting${easedNote ? ' and time off' : ''}, not the plan, so they follow what you lift.`)
  if (testing && scope === 'permanent') advice.push('This is your testing week, so only this week changes: the weeks after it are set from what you lift here.')
  return changed ? { mesocycle: next, changed: true, advice } : { mesocycle, changed: false, refusal: "I couldn't find that exercise on that day.", advice: [] }
}
