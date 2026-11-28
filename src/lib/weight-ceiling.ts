// ---------------------------------------------------------------------------
// THE MOST A WEIGHT HE PLANS CAN BE (his hard stop, "Same hard stop as the plan", 28 Nov 2026): ONE function for every
// path that lets him type or pick a weight for the plan or a workout of his own (the sets/reps/weight sheet, his own
// workout's editor, the coach's own-workout card). Three copies had drifted (one with a bag's strap limit, two
// without; one asking only of loaded lifts), the lead's review of 28 Nov 2026.
//
// A KNOWN LIFT: the plan's own ceiling for it with his kit, asked of prescribeLoad so a stated limit and a bag's strap
// limit both count (beat-target-offer.ts's reachableKg does the same).
// AN EXERCISE THE APP DOES NOT KNOW (a name he typed, a near-copy that did not load offline): it FAILS CLOSED to the
// heaviest weight any lift his kit holds could take, never no limit at all. Logged sets are not this: a set he did is
// a record, kept with the existing "is that right?" ask (the lead's ruling, 28 Nov 2026).
// ---------------------------------------------------------------------------

import { EXERCISE_DATABASE, getExerciseEntry } from './exercise-db'
import { categorize, effectiveLoadingCeilingKg, isExternallyLoaded, prescribeLoad } from './load-prescription'
import { isEquipmentAllowed } from './exercise-plan'
import type { UserProfile } from './types'

export interface PlannedWeightCeiling {
  kg: number
  /** True when the app knows the exercise; false is the fail-closed ceiling of his kit's heaviest lift. */
  known: boolean
}

/** The heaviest any externally loaded catalogue lift may be given with his kit (a typed name's fail-closed ceiling). */
function heaviestForKit(profile: UserProfile): number {
  let most = 0
  for (const e of EXERCISE_DATABASE) {
    if (e.retired || !isExternallyLoaded(e) || !isEquipmentAllowed(e, profile)) continue
    most = Math.max(most, effectiveLoadingCeilingKg(e, categorize(e), profile))
  }
  return most
}

/** The most this weight can be for this exercise with his kit; never unbounded. */
export function plannedWeightCeiling(name: string, profile: UserProfile): PlannedWeightCeiling {
  const entry = getExerciseEntry(name)
  if (!entry || !isExternallyLoaded(entry)) return { kg: heaviestForKit(profile), known: false }
  const ceiling = effectiveLoadingCeilingKg(entry, categorize(entry), profile)
  // Then whatever prescribeLoad itself still takes off (a bag's strap limit).
  const kg = prescribeLoad(entry, profile, { forceStartingWeightKg: ceiling }).starting_weight_kg ?? ceiling
  return { kg, known: true }
}

/** The sentence for a weight over it, in the screen's voice. */
export function overCeilingLine(name: string, kg: number, c: PlannedWeightCeiling): string {
  return c.known
    ? `${name}: ${kg} kg is over ${c.kg} kg, the most your plan would ever give it with your kit, so it can't be saved. ${c.kg} kg or less can.`
    : `${name}: ${kg} kg is over ${c.kg} kg, the heaviest any lift with your kit is given, so it can't be saved. ${c.kg} kg or less can.`
}
