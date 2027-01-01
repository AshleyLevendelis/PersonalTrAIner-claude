// ---------------------------------------------------------------------------
// THE CARD'S WEIGHT HOLDS UNTIL THE LIFT HAS BEEN DONE (the owner, 1 Jan 2027: "Hold until the exercise has been ticked off", over climbing by
// date). The plan's weeks ahead are a forecast and keep climbing; what he is asked to lift TODAY does not go up because a week went by. A lift with
// no set ticked stays at the weight its first loading week asked, said in a later block's own reps and effort. Read by todays-card-weights.ts only,
// so the card, its build-up, the coach, the watch and the program's today row all show the one number. Pure; loaded on demand.
// ---------------------------------------------------------------------------
import type { Exercise, MesocycleWeek } from './types'
import { getExerciseEntry } from './exercise-db'
import { DELOAD_LOAD_FRACTION, impliedMaxKg, loadingMode, roundDownToPlate, weightForMaxKg } from './load-prescription'

const HOLDS = ', so the weight holds. Tick a set and it starts to move.'
export const NO_SETS_LINE = `No sets logged for this exercise yet${HOLDS}`
export const NOT_SINCE_LINE = `Not ticked since last time${HOLDS}`

export interface Held {
  kg?: number
  /** A belt: 0 where the first week asked for none. */
  addedKg?: number
  /** Help on an assisted lift, which holds UP. */
  assistKg?: number
  /** A loading week before this one already asked for the lift. */
  earlier: boolean
}

/** What the lift's first loading week after `after` (0: the whole plan) asked, as today's week would say it. Never over today's printed number. `price`: what
 *  a first session of it is priced at for those reps and effort, where that is lower. Said at the reps its block opened at, so it stays put as they climb. */
export function heldUntilDone(ex: Exercise, mesocycle: readonly MesocycleWeek[] | null | undefined, week: MesocycleWeek | undefined, after = 0, price?: (reps: string, intensity: string) => number | null): Held | null {
  if (!week || week.isCalibrationWeek) return null
  const day = (week.days ?? []).find(d => d.exercises.includes(ex) || d.exercises.some(e => e.name === ex.name && e.reps === ex.reps))?.day
  const weeks = (mesocycle ?? []).filter(w => w.week_number > after && w.week_number <= week.week_number && !w.is_deload && !w.isCalibrationWeek).sort((a, b) => a.week_number - b.week_number)
  const firstOf = (of: readonly MesocycleWeek[]) => {
    for (const own of [true, false]) for (const w of of) for (const d of w.days ?? []) {
      const row = !own || d.day === day ? d.exercises.find(e => e.name === ex.name) : undefined
      if (row) return { w, row }
    }
    return null
  }
  const first = firstOf(weeks), entry = getExerciseEntry(ex.name)
  if (!first || !entry) return null
  const open = firstOf(weeks.filter(w => w.block_number === week.block_number))?.row ?? ex
  const out: Held = { earlier: first.w.week_number < week.week_number }
  if (ex.suggested_added_load_kg != null) out.addedKg = Math.min(ex.suggested_added_load_kg, first.row.suggested_added_load_kg ?? 0)
  if (ex.suggested_assistance_kg != null || ex.assistance_ready_to_graduate) out.assistKg = Math.max(ex.suggested_assistance_kg ?? 0, first.row.suggested_assistance_kg ?? 0)
  const from = first.row.climb_from ?? { kg: first.row.suggested_load_kg, reps: first.row.reps }
  if (ex.suggested_load_kg != null && from.kg != null) {
    let kg = Math.min(from.kg, price?.(from.reps, first.row.intensity ?? '') ?? Infinity)
    if (first.w.block_number !== week.block_number && (ex.prescription_type ?? 'reps') === 'reps') {
      const max = impliedMaxKg(kg, from.reps, first.row.intensity), now = max == null ? null : weightForMaxKg(max, open.climb_from?.reps ?? open.reps, open.intensity)
      if (now != null) kg = roundDownToPlate(now, loadingMode(entry))
    }
    if (week.is_deload) kg = roundDownToPlate(kg * DELOAD_LOAD_FRACTION, loadingMode(entry))
    out.kg = Math.min(ex.suggested_load_kg, kg)
  }
  return out
}
