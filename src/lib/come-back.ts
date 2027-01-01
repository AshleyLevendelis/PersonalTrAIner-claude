// ---------------------------------------------------------------------------
// THE FIRST SESSION BACK IS SMALLER AS WELL AS LIGHTER (28 Dec 2026, the lead's CSCS rule, from the paired mark). After three weeks or more
// away the weights were already eased (layoff.ts) and nothing else was: a 77-year-old who had last squatted 42.5 kg for eight came back to
// sets of 4-6 at RPE 8-9, because the plan's calendar had walked into its strength block without him, and an ordinary lifter to every set
// of a 75-minute session. BASIS: what hurts on a return is unaccustomed volume and near-limit loads, more than the weight itself.
//
// So, today only: about two thirds of each exercise's sets (layoff.ts returnSetsFactor's first-week share), never under two; a strength or
// peak block's low reps become 8-10 (from 60, anything under eight does), at the weight the printed set stands for there; and no harder
// than RPE 6-7. The exercises, their order and the rests stay.
//
// WHAT COMES AFTER IT is in come-back-plan.ts (two weeks at about 85% of the sets) and eased-log.ts (how the log of this one session is read).
//
// TWO PLACES, ONE FUNCTION. Every reader of today's rows asks `comeBackRow` (todays-card-weights.ts), so the card, Home, the coach and the
// watch agree at once; and App writes the same day into the plan when he opens it (come-back-plan.ts), so the sets counted against the session
// are the ones it asked for, tomorrow too. It is the mark "make it easier" leaves (lightened_from): "Put the full session back" undoes it.
// ---------------------------------------------------------------------------
import type { Exercise } from './types'
import { RETURN_WEEK1_SETS, easesWeights, type LayoffStatus } from './layoff'
import { getExerciseEntry } from './exercise-db'
import { impliedMaxKg, weightForMaxKg } from './load-prescription'
import { rebuildLoadForExercise } from './late-pregnancy-hold'

/** RPE 6-7 at most: "RPE 8-9" reads "RPE 6-7", an easier label stays. */
const easedIntensity = (label: Exercise['intensity']): Exercise['intensity'] => { const m = /^RPE (\d+)(?:-(\d+))?/.exec(label ?? ''); return m && Number(m[2] ?? m[1]) > 7 ? 'RPE 6-7' : label?.replace(/, last set .*/, '') as Exercise['intensity'] }
const BACK_REPS = '8-10'
const OLDER_FROM = 60
const LOWEST_REPS = 6, LOWEST_REPS_OLDER = 8

/** Is today a first session back that this makes smaller: a break of all training, three weeks or more. */
const comesBackSmaller = (s: LayoffStatus): boolean => easesWeights(s) && !s.perLift

/** One row of the first session back. The same object where nothing changes, or where it has been decided already (`eased_back`). */
export function comeBackRow(ex: Exercise, status: LayoffStatus, age: number | null | undefined): Exercise {
  if (!comesBackSmaller(status) || ex.eased_back != null || ex.tier === 'tier_0_primer' || ex.jump_block) return ex
  const entry = getExerciseEntry(ex.name)
  if (!entry || entry.mechanics_tier === 'primer' || entry.mechanics_tier === 'cardio') return ex
  const sets = ex.sets > 2 ? Math.max(2, Math.round(ex.sets * RETURN_WEEK1_SETS)) : ex.sets
  const range = (ex.prescription_type ?? 'reps') === 'reps' ? /^(\d+)(?:\s*-\s*\d+)?$/.exec(ex.reps) : null
  // (An age not known is read as from 60, the safe side.)
  const reps = range && Number(range[1]) < (age != null && age > 0 && age < OLDER_FROM ? LOWEST_REPS : LOWEST_REPS_OLDER) ? BACK_REPS : ex.reps
  const intensity = easedIntensity(ex.intensity)
  if (sets === ex.sets && reps === ex.reps && intensity === ex.intensity) return ex
  const row: Exercise = { ...ex, sets, reps, intensity, eased_back: true }
  if (ex.suggested_load_kg != null && ex.suggested_load_kg > 0) {
    const max = reps === ex.reps ? null : impliedMaxKg(ex.suggested_load_kg, ex.reps, ex.intensity)
    const kg = max == null ? ex.suggested_load_kg : Math.min(ex.suggested_load_kg, weightForMaxKg(max, reps, intensity) ?? ex.suggested_load_kg)
    // (One flat weight: a climbing top set belongs to the block he is not back in yet.)
    rebuildLoadForExercise(row, entry, kg)
    if (row.per_set_load && row.per_set_load.length > sets) row.per_set_load = row.per_set_load.slice(0, sets)
  }
  // A belt waits for the second session where the reps moved: it was priced for the low ones.
  if (reps !== ex.reps && row.suggested_added_load_kg != null) row.suggested_added_load_kg = undefined
  return row
}
