// ---------------------------------------------------------------------------
// THE MAIN LIFT'S VARIATION BY LEVEL (Builder B5, 12 Dec 2026; the rulebook's Decision 2 and T10, his 11 Dec "yes, go ahead
// with all six changes"; it NARROWS his 16 Nov "main lifts for the whole plan" for the levels past beginner;
// docs/plans/b5-batch2.md C). CSCS, mine, mapping the rulebook's months of training onto the app's four levels:
//   - beginner: the same main lifts all plan (skill and the first strength gains come from repeating one lift);
//   - novice: the base lift for blocks 1-2, a close variation for blocks 3-4;
//   - intermediate and advanced: the base lift in blocks 1 and 3, a close variation in blocks 2 and 4 (a change every
//     block that comes back to the base lift; the plan has no test week to return to).
// A CLOSE VARIATION ONLY, from this explicit map (same pattern and the same kind of kit); a lift with no allowed variation
// in the plan's own pool (equipment, injuries, pregnancy, skill, style, his bans) keeps the base lift. Nothing is invented.
// Why vary at all: the same joints under the same lift for 16 weeks, a lift that stalls, and interest; the evidence does
// not say variation builds more muscle or strength by itself, so it is never sold as that.
// ---------------------------------------------------------------------------
import type { TrainingExperience } from './types'

/** Base lift -> its close variations, most preferred first (the trap bar before the sumo pull: kinder to the back). MAIN
 *  LIFTS ONLY (catalogue tier 1): an incline bench is catalogued as a secondary lift, and in the main slot the plan's later
 *  passes re-tiered it and the day lost its main lift (measured on the first run), so the bench, the overhead press and
 *  the barbell row have no variation until the catalogue holds a main-lift one (a pause bench, a push press at tier 1). */
export const MAIN_LIFT_VARIATIONS: Readonly<Record<string, readonly string[]>> = {
  'Barbell Squats': ['Front Squat'],
  'Front Squat': ['Barbell Squats'],
  'Deadlifts': ['Trap Bar Deadlift', 'Sumo Deadlift'],
  'Trap Bar Deadlift': ['Deadlifts'],
  'Sumo Deadlift': ['Deadlifts'],
  'Pull-Ups': ['Chin-Ups'],
  'Chin-Ups': ['Pull-Ups'],
}

/**
 * THE SHARE OF ONE LIFT'S MAX HIS FIRST SESSION ON ITS CLOSE VARIATION IS PRICED AT (22 Dec 2026, docs/plans/weights-that-
 * rise.md; the lead's decision, the shares CSCS, mine). It had opened at the testing week's light price, a median 0.63 of
 * what he could do, with weeks of his own log on the sister lift unread. The low end of what lifters show: a front squat is
 * usually 80-85% of the back squat; a trap bar deadlift is as heavy as the straight bar or a little heavier; sumo and
 * conventional trade 5-10% either way until the stance is practised. Keyed new lift, then the lift he has logged.
 */
export const VARIATION_SHARE: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  'Front Squat': { 'Barbell Squats': 0.8 },
  'Barbell Squats': { 'Front Squat': 1.1 },
  'Trap Bar Deadlift': { 'Deadlifts': 1 },
  'Sumo Deadlift': { 'Deadlifts': 0.9 },
  'Deadlifts': { 'Trap Bar Deadlift': 0.9, 'Sumo Deadlift': 0.9 },
}

/** Does this block (0-based) take the main lift's variation, for this level? */
export function blockTakesVariation(experience: TrainingExperience | string | null | undefined, blockIndex: number): boolean {
  if (experience === 'novice') return blockIndex >= 2
  if (experience === 'intermediate' || experience === 'advanced') return blockIndex % 2 === 1
  return false // beginner, and a level not known: the conservative side
}

/**
 * The main lift this block, from the base lift: its first variation that the plan's pool allows and the day does not
 * already hold, on a block that takes one; else the base lift.
 */
export function mainLiftForBlock(baseName: string, experience: TrainingExperience | string | null | undefined, blockIndex: number,
  allowed: (name: string) => boolean): string {
  if (!blockTakesVariation(experience, blockIndex)) return baseName
  return (MAIN_LIFT_VARIATIONS[baseName] ?? []).find(allowed) ?? baseName
}

/** The line a variation's slot carries ("Why this exercise"), in plain words. */
export function variationNote(variation: string, base: string): string {
  return `${variation} this block in place of ${base}: a close variation, so the same muscles work with a different stress on the joints and a fresh number to build. ${base} comes back in a later block.`
}

/** The base lift a slot is this block's SCHEDULED variation of (its "Why this exercise" line names it), else undefined. */
export function scheduledBaseOf(slot: { name: string; selection_note?: string | null }): string | undefined {
  return (Object.keys(MAIN_LIFT_VARIATIONS)).find(b => (MAIN_LIFT_VARIATIONS[b] ?? []).includes(slot.name) && slot.selection_note === variationNote(slot.name, b))
}
