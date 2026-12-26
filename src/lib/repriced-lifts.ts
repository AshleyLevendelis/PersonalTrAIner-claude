// ---------------------------------------------------------------------------
// A WEIGHT THE APP ONLY GUESSED, AT A PRICE IT HAS SINCE CORRECTED (26 Dec 2026, the review of the coaches' re-mark; CSCS). A rebuild
// carries the weights a plan has moved up to, and could not tell one he lifted from one the old table printed: after "Update my
// plan" a novice squatting 55 kg still had a 135 kg belt squat, and a 74-year-old a dip with 22.5 kg on a belt, with nothing logged.
// So on these lifts a weight above anything today's plan would print comes along only where his own sets stand behind it
// (training-base.ts provenKgOf). Every other lift carries as it did. The row's own "from your log" mark is not asked: a
// rebuild used to put it on any weight it carried.
// ---------------------------------------------------------------------------
import type { Exercise, UserProfile } from './types'
import { EXERCISE_DATABASE, logOnlyExercises, machineVersions, type ExerciseEntry } from './exercise-db'
import { plateStepKg, loadingMode, prescribeLoad, printedBackstopShare } from './load-prescription'
import { provenKgOf } from './training-base'

const REPRICED: readonly string[] = ['Hack Squat', 'Belt Squat', 'Good Mornings']
/** Those names, and every near-copy or machine version of one: a set is stored under the name he logged. Needs ensureNearCopies first. */
export function withVersions(names: readonly string[]): string[] {
  const of = new Set(names)
  return [...new Set([...names, ...[...machineVersions(), ...logOnlyExercises()].filter(e => e.parent && of.has(e.parent)).map(e => e.name)])]
}
/**
 * The lifts whose logged weights a rebuild reads: those, the ones that wear a belt, and every version of either, FROM THE CATALOGUE. Typed
 * by hand the list missed "Barbell Good Morning" and "Parallel Bar Dips", so what he had lifted on them read as never lifted.
 */
export const weightReadLifts = (): string[] => withVersions([...REPRICED, ...EXERCISE_DATABASE.filter(e => e.accepts_added_load).map(e => e.name)])

/** Which of the corrected lifts this is (a machine version or near-copy is its parent's), or null. */
export function repricedName(entry: Pick<ExerciseEntry, 'name' | 'parent'>): string | null {
  return REPRICED.find(n => n === entry.name || n === entry.parent) ?? null
}

/** His sets came within a tenth of it. */
const proven = (profile: UserProfile, name: string, kg: number) => provenKgOf(profile, name) >= kg * 0.9

/** Is `kg` on this lift an old guess: over what today's plan could print him at these reps, with no set of his behind it? */
export function oldGuess(entry: ExerciseEntry, profile: UserProfile, kg: number | null | undefined, row?: Pick<Exercise, 'reps' | 'intensity' | 'weight_set_by_user'>): boolean {
  if (kg == null || kg <= 0 || row?.weight_set_by_user || !repricedName(entry)) return false
  const now = prescribeLoad(entry, profile, { targetRpeLabel: row?.intensity || 'RPE 8', repRangeLabel: row?.reps || '8-10' }).starting_weight_kg
  return now != null && kg > now * (1 + printedBackstopShare(profile)) + plateStepKg(loadingMode(entry)) && !proven(profile, entry.name, kg)
}

/** Does his row wear a heavier belt than the plan built today gives him, with no set of his behind it? */
export function oldBelt(his: Pick<Exercise, 'name' | 'suggested_added_load_kg'>, fresh: Pick<Exercise, 'suggested_added_load_kg'> | undefined, profile: UserProfile): boolean {
  const kg = his.suggested_added_load_kg ?? 0
  return kg > (fresh?.suggested_added_load_kg ?? 0) && !proven(profile, his.name, kg)
}
