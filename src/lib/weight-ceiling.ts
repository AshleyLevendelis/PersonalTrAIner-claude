// ---------------------------------------------------------------------------
// THE MOST A WEIGHT HE PLANS CAN BE (his hard stop, "Same hard stop as the plan", 28 Nov 2026): ONE function for every
// path that lets him type or pick a weight for the plan or a workout of his own (the sets/reps/weight sheet, his own
// workout's editor, the coach's own-workout card). Three copies had drifted (one with a bag's strap limit, two
// without; one asking only of loaded lifts), the lead's review of 28 Nov 2026.
//
// A KNOWN EXERCISE: its own ceiling with his kit (the table, a stated limit), and for a loaded lift whatever
// prescribeLoad still takes off (a bag's strap limit). That includes ADDED weight on a body-weight move (a belt on
// pull-ups or dips), whose table ceiling is its own (the lead's re-review: treating those as unknown refused a 10 kg
// belt on a body-weight kit and allowed 400 kg on a full gym).
// AN EXERCISE THE APP DOES NOT KNOW (a name he typed, a near-copy that did not load offline): NO weight can be planned
// for it, with the reason, rather than a guessed maximum (the re-review: "the heaviest lift his kit holds" was a leg
// press's 400 kg and ignored strap limits). Logged sets are not this: a set he did is a record, kept with the existing
// "is that right?" ask (the lead's ruling, 28 Nov 2026).
// ---------------------------------------------------------------------------

import { getExerciseEntry } from './exercise-db'
import { categorize, effectiveLoadingCeilingKg, isExternallyLoaded, prescribeLoad, DELOAD_LOAD_FRACTION } from './load-prescription'
import type { UserProfile, MesocycleWeek } from './types'

export type PlannedWeightCeiling = { known: true; kg: number } | { known: false }

/** The most a weight he plans for this exercise can be with his kit, or `known: false` when the app cannot say. */
export function plannedWeightCeiling(name: string, profile: UserProfile): PlannedWeightCeiling {
  const entry = getExerciseEntry(name)
  if (!entry) return { known: false }
  const ceiling = effectiveLoadingCeilingKg(entry, categorize(entry), profile)
  if (!isExternallyLoaded(entry)) return { known: true, kg: ceiling }
  // Then whatever prescribeLoad itself still takes off (a bag's strap limit).
  return { known: true, kg: prescribeLoad(entry, profile, { forceStartingWeightKg: ceiling }).starting_weight_kg ?? ceiling }
}

/** The sentence for a weight that cannot be planned, in the screen's voice; null when it can. */
export function plannedWeightStop(name: string, kg: number, c: PlannedWeightCeiling): string | null {
  if (!c.known) return `${name}: the app doesn't know this exercise, so it can't check a weight for it against your kit. Pick it from the list, or leave the weight blank.`
  return kg > c.kg ? `${name}: ${kg} kg is over ${c.kg} kg, the most your plan would ever give it with your kit, so it can't be saved. ${c.kg} kg or less can.` : null
}

/**
 * A DELOAD ROW UNDER A LOWERED LIMIT KEEPS ITS FRACTION (the lead's third review, 18 Dec 2026): clamping a deload row to
 * the limit itself printed a "recovery week" at the limit, as heavy as the loading week clamped beside it. The deload is
 * a fraction of its loading week, so it keeps that fraction of the CLAMPED loading weight: the lift's last loading week
 * before it (its heaviest row there), brought down to the limit, times the row's own share of it (DELOAD_LOAD_FRACTION
 * where no loading week holds the lift). The kit road and the open-time sweep both call this.
 */
export function deloadUnderCeilingKg(weeks: readonly MesocycleWeek[], deloadWeekNumber: number, name: string, deloadKg: number, ceilingKg: number): number {
  const before = [...weeks].filter(w => w.week_number < deloadWeekNumber && !w.is_deload && !w.isCalibrationWeek).sort((a, b) => b.week_number - a.week_number)
  for (const w of before) {
    const rows = w.days.flatMap(d => d.exercises).filter(e => e.name === name && typeof e.suggested_load_kg === 'number' && e.suggested_load_kg > 0)
    if (rows.length === 0) continue
    const loadingKg = Math.max(...rows.map(e => e.suggested_load_kg!))
    const share = deloadKg < loadingKg ? deloadKg / loadingKg : DELOAD_LOAD_FRACTION
    return Math.min(loadingKg, ceilingKg) * share
  }
  return ceilingKg * DELOAD_LOAD_FRACTION
}

/**
 * A DELOAD ROW UNDER THE LIMIT WHOSE LOADING WEEK WAS OVER IT (the lead's review of W3, item 9, 19 Dec 2026; CSCS, the
 * lead's): the loading week comes down to the limit, so a deload row that was already under the limit (70 kg under an
 * 80 kg limit, after a 100 kg week) would sit at 87% of its clamped week, barely a recovery week. It keeps its fraction of
 * the CLAMPED loading weight too (deloadUnderCeilingKg). The target when the lift's last loading week before the deload
 * is over the limit and the row stands above its share; null otherwise (nothing to change).
 */
export function deloadPulledByCeilingKg(weeks: readonly MesocycleWeek[], deloadWeekNumber: number, name: string, deloadKg: number, ceilingKg: number): number | null {
  const before = [...weeks].filter(w => w.week_number < deloadWeekNumber && !w.is_deload && !w.isCalibrationWeek).sort((a, b) => b.week_number - a.week_number)
  for (const w of before) {
    const rows = w.days.flatMap(d => d.exercises).filter(e => e.name === name && typeof e.suggested_load_kg === 'number' && e.suggested_load_kg > 0)
    if (rows.length === 0) continue
    if (Math.max(...rows.map(e => e.suggested_load_kg!)) <= ceilingKg + 1e-9) return null
    const kg = deloadUnderCeilingKg(weeks, deloadWeekNumber, name, deloadKg, ceilingKg)
    return kg < deloadKg - 1e-9 ? kg : null
  }
  return null
}
