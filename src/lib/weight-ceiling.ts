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
import { categorize, effectiveLoadingCeilingKg, isExternallyLoaded, prescribeLoad } from './load-prescription'
import type { UserProfile } from './types'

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
