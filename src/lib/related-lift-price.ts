// ---------------------------------------------------------------------------
// A LIFT NEVER LOGGED, PRICED FROM ONE HE HAS (30 Nov 2026, his push day). Barbell Bench Press was printed at 52.5 kg
// for 3 x 6-8 from strength standards alone; he had never logged it, but had logged Neutral-Grip Dumbbell Press at
// 24-25 kg per hand for 9-10. Nothing in the app read one lift's log to price another: today's card asks the log by
// the lift's own id, finds nothing and keeps the printed estimate.
//
// CSCS, mine (basis in BACKLOG, 30 Nov 2026):
//  - RELATED means the same lift on the other free-weight implement: the same load category, the same movement
//    pattern and pressing or pulling angle, a compound, barbell <-> a pair of dumbbells. Never a machine, a cable or a
//    Smith (their friction and leverage vary by make), never an isolation, never across angles (an incline press does
//    not price a flat one).
//  - THE SET IS READ AS TAKEN TO THE LIMIT (the app's standing safe read, working-weight.ts): estimated max by Epley
//    from the best working set of the last session of the related lift, sets of 1-15 reps only, within 8 weeks.
//  - THE CONVERSION IS THE LOW END. A pair of dumbbells usually moves 80-90% of what the barbell does for the same
//    reps. Going dumbbells -> barbell divides by the high end (0.9, so x1.11, rounded down to x1.1); barbell ->
//    dumbbells multiplies by the low end (0.8). Either way the new lift starts at the lighter of the readings.
//  - A LIGHTER VARIANT (close-grip, floor press) keeps its own price_fraction off the converted number.
//  - THE WEIGHT IS FOR THE TOP OF TODAY'S RANGE WITH TWO REPS LEFT (RPE 8), rounded DOWN to a real step.
//  - It only ever RAISES a printed estimate: a related lift that reads lighter is noise about this one (his dumbbells
//    may have been a pump finisher), and the printed estimate is already the cautious number. It never replaces a
//    number he told us at setup, one he set himself, or one from this lift's own log.
// ---------------------------------------------------------------------------

import { EXERCISE_DATABASE, type ExerciseEntry } from './exercise-db'
import { categorize, isExternallyLoaded, loadingMode, plateStepKg, variantPriceFraction } from './load-prescription'
import { percentOf1RM, LIFT_SET_MAX_REPS } from './working-weight'

/** Dumbbells -> barbell: a pair moves at most 90% of the barbell, so the barbell is at least 1/0.9 of the pair. */
export const DUMBBELL_PAIR_TO_BARBELL = 1.1
/** Barbell -> dumbbells: a pair moves at least 80% of the barbell. */
export const BARBELL_TO_DUMBBELL_PAIR = 0.8
/** A related lift's log older than this says nothing about today. */
export const RELATED_LOG_MAX_AGE_DAYS = 56
/** The effort the converted number is for: two reps left. */
const TARGET_RPE = 8

type FreeMode = 'barbell' | 'dumbbell'
const MACHINE = /machine|cable|smith|landmine/i
const freeMode = (e: ExerciseEntry): FreeMode | null => {
  // A Smith bar loads like a barbell and moves on rails: never free weight (measured, 30 Nov 2026: it was related).
  if (e.equipment.some(q => MACHINE.test(q))) return null
  const m = loadingMode(e)
  return m === 'barbell' || m === 'dumbbell' ? m : null
}
const isCompound = (e: ExerciseEntry) => e.mechanics_tier === 'tier1_compound' || e.mechanics_tier === 'tier2_compound'

/** The catalogue lifts whose log can price `target`: same lift, the other free-weight implement. */
export function relatedLiftsFor(target: ExerciseEntry): ExerciseEntry[] {
  const mode = freeMode(target)
  const cat = categorize(target)
  if (!mode || !cat || !isCompound(target) || target.unilateral || !isExternallyLoaded(target)) return []
  return EXERCISE_DATABASE.filter(e =>
    e.id !== target.id
    && freeMode(e) != null && freeMode(e) !== mode
    && isCompound(e) && !e.unilateral && isExternallyLoaded(e)
    && categorize(e) === cat
    && e.movement_pattern === target.movement_pattern
    && e.angle_vector === target.angle_vector)
}

export interface RelatedSet { weight_kg: number; reps_completed: number; is_bodyweight?: boolean; is_warmup?: boolean }
export interface RelatedPrice {
  kg: number
  fromName: string
  fromKg: number
  fromReps: number
  fromPerHand: boolean
}

const topOfRange = (repsLabel: string): number | null => {
  const n = (repsLabel.match(/\d+/g) ?? []).map(Number).filter(x => x > 0)
  return n.length === 0 || /[a-z]/i.test(repsLabel.replace(/reps?/i, '')) ? null : Math.max(...n)
}

/**
 * Today's weight for `target` from the related lifts' last sessions, or null. `sessions` holds, per related lift, its
 * last session's working sets and that session's date. The best reading among them is used, then the printed number
 * must be beaten for it to count (the caller passes `printedKg`).
 */
export function priceFromRelatedLift(
  target: ExerciseEntry,
  repsLabel: string,
  printedKg: number,
  sessions: { entry: ExerciseEntry; sets: readonly RelatedSet[]; daysAgo: number }[],
  /** A stated kit limit for the target (statedCeilingKg): the converted number never passes it. */
  ceilingKg: number | null = null,
): RelatedPrice | null {
  const tMode = freeMode(target)
  const top = topOfRange(repsLabel)
  if (!tMode || top == null || top > LIFT_SET_MAX_REPS) return null
  let best: RelatedPrice | null = null
  for (const s of sessions) {
    const mode = freeMode(s.entry)
    if (!mode || mode === tMode || !(s.daysAgo >= 0) || s.daysAgo > RELATED_LOG_MAX_AGE_DAYS) continue
    for (const set of s.sets) {
      const w = Number(set.weight_kg), r = Number(set.reps_completed)
      if (set.is_warmup || set.is_bodyweight || !(w > 0) || !Number.isInteger(r) || r < 1 || r > LIFT_SET_MAX_REPS) continue
      const e1rm = w * (1 + r / 30)
      // Into the target's own unit: a dumbbell log is per hand, a barbell log is the bar.
      const targetE1rm = mode === 'dumbbell' ? (e1rm * 2) * DUMBBELL_PAIR_TO_BARBELL : (e1rm * BARBELL_TO_DUMBBELL_PAIR) / 2
      // A lighter variant (close-grip, floor press) keeps its own discount off the parent's price (price_fraction).
      const raw = targetE1rm * variantPriceFraction(target) * percentOf1RM(top, TARGET_RPE) / 100
      const step = plateStepKg(tMode)
      const capped = ceilingKg != null ? Math.min(raw, ceilingKg) : raw
      const kg = Math.floor(capped / step + 1e-9) * step
      if (!best || kg > best.kg) best = { kg, fromName: s.entry.name, fromKg: w, fromReps: r, fromPerHand: mode === 'dumbbell' }
    }
  }
  return best && best.kg > printedKg ? best : null
}
