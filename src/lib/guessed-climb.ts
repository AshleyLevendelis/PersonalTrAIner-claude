// ---------------------------------------------------------------------------
// A WEIGHT NOBODY HAS LIFTED YET CLIMBS ONE STEP A BLOCK (28 Dec 2026, the second review; the lead's CSCS rule). A new plan's later blocks are the
// app's estimate and nothing else, and a new block's fewer reps let it jump: rear delt flyes for a 79-year-old printed 6 kg a hand, then 10, and a
// goblet squat with high blood pressure ticked 18, then 22. So, with no log behind them:
//   - a small move of one joint (12 kg or less) goes up by the smallest step there is, a block;
//   - from 75, or with a health condition ticked, every lift does.
// His log moves them on at once, as ever (the card and the forecast do not ask this). A weight he gave us is his. BASIS: tendon and joint tolerance
// falls faster with age than the tables do, and on a small load one step is already a tenth or more. Only ever LOWERS, on a plan being drawn.
// ---------------------------------------------------------------------------
import type { MesocycleWeek, UserProfile } from './types'
import { getExerciseEntry, type ExerciseEntry } from './exercise-db'
import { hasHealthCondition } from './health-conditions'
import { smallestStepKg } from './load-prescription'
import { lowerTo } from './no-rise-on-rebuild'

const SMALL_KG = 12
const FROM_AGE = 75

/** Every lift, and not only the small ones, goes up one step a block. */
export const climbsSlowly = (profile: Pick<UserProfile, 'age' | 'health_conditions'>): boolean => Number(profile.age) >= FROM_AGE || hasHealthCondition(profile)

/** In place: `weeks` is the plan as drawn, `stated` whether he gave a weight that prices this lift. */
export function holdGuessedClimb(weeks: MesocycleWeek[], profile: Pick<UserProfile, 'age' | 'health_conditions'>, stated: (entry: ExerciseEntry) => boolean): void {
  const every = climbsSlowly(profile)
  const names = new Set(weeks.flatMap(w => w.days.flatMap(d => d.exercises.filter(e => (e.suggested_load_kg ?? 0) > 0).map(e => e.name))))
  for (const name of names) {
    const entry = getExerciseEntry(name)
    if (!entry || entry.mechanics_tier === 'primer' || stated(entry) || !(every || /isolation/.test(entry.mechanics_tier))) continue
    const step = smallestStepKg(entry), rowsOf = (w: MesocycleWeek) => w.days.flatMap(d => d.exercises.filter(e => e.name === name && (e.suggested_load_kg ?? 0) > 0))
    const top = (w: MesocycleWeek) => Math.max(0, ...rowsOf(w).map(e => e.suggested_load_kg!))
    let was: number | null = null
    for (const block of [...new Set(weeks.map(w => w.block_number ?? 1))].sort((a, b) => a - b)) {
      const mine = weeks.filter(w => (w.block_number ?? 1) === block), loading = mine.filter(w => !w.is_deload && !w.isCalibrationWeek && top(w) > 0)
      if (loading.length === 0) continue
      // (From the block before it that held the lift; in its first, from the block's own first loading week.)
      const from: number = was ?? top(loading[0]), most = from + step
      if (every || from <= SMALL_KG) for (const w of mine) {
        if (top(w) <= most + 0.01) continue
        w.days = w.days.map(d => (d.exercises.some(e => e.name === name && (e.suggested_load_kg ?? 0) > most + 0.01) ? { ...d, exercises: d.exercises.map(e => (e.name === name && !e.weight_set_by_user && (e.suggested_load_kg ?? 0) > most + 0.01 ? lowerTo(e, most) ?? e : e)) } : d))
      }
      was = Math.max(...loading.map(top))
    }
  }
}
