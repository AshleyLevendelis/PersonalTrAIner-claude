// ---------------------------------------------------------------------------
// HIS LOGS AND HIS PLAN, READ INTO progression-options.ts (Builder E15, 10 Dec 2026).
//
// One reader for the two places a stuck lift is spoken about: the coach's facts each chat turn (ChatAssistant) and the
// reach-out's pattern (dashboard-data.ts -> days-ahead.ts -> coach-reach-out). Both start from coach-patterns.ts's own
// stall rule (three sessions, same top weight, no rep gained, not the plan holding it), then ask progression-options
// what it is and what the app can do about it. The app's step and floor come from load-prescription, the same numbers
// progression-engine moves the weight by.
// ---------------------------------------------------------------------------
import { getExerciseEntry } from './exercise-db'
import { categorize, getLoadIncrementKg, isExternallyLoaded, getEquipmentFloorKg, smallestStepKg } from './load-prescription'
import { stuckLifts, patternSets, type PatternSet, type PrescribedFor } from './coach-patterns'
import { readProgression, type LiftSession, type ProgressionRead, type WeekKind } from './progression-options'
import { tooEasyMove, isSmallLoad, repShapeFor } from './progression-engine'
import { repsFirstTarget } from './reps-first'
import type { LifterContext } from './lifter-context'

/** A lift's sessions, oldest first, working sets only (the same filter coach-patterns uses). */
function liftSessionsOf(sets: readonly (PatternSet & { rpe?: number | null; set_number?: number })[], name: string): LiftSession[] {
  const byDate = new Map<string, LiftSession>()
  const rows = patternSets(sets)
    .filter(s => s.exercise_name === name && !s.is_warmup && !((Number(s.drop_index) || 0) > 0) && Number(s.weight_kg) > 0 && Number(s.reps_completed) > 0 && (!s.unit || s.unit === 'reps'))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.set_number ?? 0) - (b.set_number ?? 0))
  for (const s of rows) {
    const day = byDate.get(s.date) ?? { date: s.date, sets: [] }
    day.sets.push({ w: Number(s.weight_kg), r: Number(s.reps_completed), rpe: s.rpe ?? null })
    byDate.set(s.date, day)
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

/** The app's own step for a lift at a weight, and its implement's lightest. */
function stepAndFloor(name: string, kg: number): { step: number | null; floor: number } {
  const entry = getExerciseEntry(name)
  if (!entry || !isExternallyLoaded(entry)) return { step: null, floor: 0 }
  return { step: getLoadIncrementKg(entry, categorize(entry), kg), floor: getEquipmentFloorKg(entry) }
}

/**
 * Every lift coach-patterns calls stuck, read for what it is and what the app can do. `weekKind` is THIS week's (a deload
 * or testing week turns every stall into "not now"); `mainLift` says whether the plan has it as a day's main lift.
 */
export function stuckLiftReads(input: {
  sets: readonly (PatternSet & { rpe?: number | null; set_number?: number })[]
  prescribed: PrescribedFor
  weekKind: WeekKind | null
  mainLift: (name: string) => boolean
  today: string
  /** The number the card names for a lift (todays-card-weights.ts cardGoalReps), where it has been read: said as it stands.
   *  Without it the number is worked out below, from the range the lift opened this weight at. */
  cardGoal?: (name: string) => number | null | undefined
  /** Who is lifting (lifter-context.ts): what Too easy does for him. Null is NOT KNOWN: one step, the safe side. */
  lifter: LifterContext | null
}): ProgressionRead[] {
  return stuckLifts(input.sets, 3, input.prescribed).map(s => {
    const sessions = liftSessionsOf(input.sets, s.name)
    const last = sessions[sessions.length - 1]
    // THE NUMBER THE CARD NAMES (22 Dec 2026, reps-first.ts): the range the lift opened this weight at, not this week's
    // climbed one, and on a small load the reps that earn its step. One lift, one number, in the chat and on the card.
    const asked = sessions.filter(x => Math.max(...x.sets.map(y => y.w)) === s.weightKg).map(x => input.prescribed(s.name, x.date)).filter(x => x != null)
    const p = asked.sort((a, b) => a.repsMin - b.repsMin)[0] ?? (last ? input.prescribed(s.name, input.today) : null)
    const entry = getExerciseEntry(s.name)
    const repsTop = input.cardGoal?.(s.name) ?? (p && entry && isExternallyLoaded(entry) && isSmallLoad(s.weightKg, s.name) ? repsFirstTarget(s.weightKg, smallestStepKg(entry, s.weightKg), [p.repsMin, p.repsMax], repShapeFor(s.name, input.lifter ?? {})) : p?.repsMax ?? null)
    const { step, floor } = stepAndFloor(s.name, s.weightKg)
    return readProgression({
      lift: s.name, sessions, repsMin: p?.repsMin ?? null, repsTop,
      weekKind: input.weekKind, mainLift: input.mainLift(s.name), stepKg: step, floorKg: floor,
      // WHAT TOO EASY WILL DO FOR HIM (the lead's review of batch 1, 2c/3a): the card's own answer, so no line promises 10%.
      easyMove: tooEasyMove(s.weightKg, s.name, input.lifter ?? {}),
    })
  })
}

/** This week's kind, from the plan week's own flags. */
export function weekKindOf(week: { is_deload?: boolean | null; isCalibrationWeek?: boolean | null } | null | undefined): WeekKind | null {
  if (!week) return null
  if (week.is_deload) return 'deload'
  if (week.isCalibrationWeek) return 'testing'
  return 'loading'
}
