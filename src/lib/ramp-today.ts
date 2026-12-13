// ---------------------------------------------------------------------------
// DOES A PRINTED CALIBRATION RAMP STILL HOLD TODAY? One answer for the card, the Finish anchor, the summary's preview
// and the block-start offer (the lead's review of 3d32785, H2 and M1; CSCS, every item fails safe).
//
// Generation stamps a ramp on a slot from what it could see when the plan was made. By the session, a break, a joint
// flagged since (a temporary ease-off is laid over the profile the card is given), pregnancy, a lift he has since given,
// a level, an age or a profile not known can each rule it out. The card already stood the ramp down for these
// (withRampStoodDown); the anchor and the offer keyed on the STORED mark, so a layoff-eased session could re-anchor (and
// lower) a block, and a lift the card had stood down was never offered. Now all four ask this.
// ---------------------------------------------------------------------------
import type { Exercise, UserProfile, WorkoutDay } from './types'
import type { LayoffStatus } from './layoff'
import { getExerciseEntry } from './exercise-db'
import { categorize, hasKnownWorkingWeight } from './load-prescription'
import { knownWorkingWeightsFor } from './exercise-plan'
import { lifterContextOf } from './lifter-context'
import { rampExclusion } from './calibration-ramp'

export interface RampDayFacts {
  /** Today's plan week is a deload. */
  isDeload: boolean
  /**
   * Whether the card eases THIS lift today (the lead's re-review of f88f3f0, item 1): the whole break OR the lift's own
   * gap (liftLayoff, factor < 1; the 10-20 day hold band is not easing). One fact for the card, Finish, the preview and
   * the offer (rampEasedOf builds it from the card's weights). NULL IS NOT KNOWN (a read that has not landed or failed,
   * item 2): the ramp does not hold.
   */
  liftEased: (name: string) => boolean | null
  /** The profile the card uses (poolProfile: temporary ease-offs laid over). Absent is not known, and so is a profile
   *  whose ease-off read has not landed or failed (item 2): callers pass null then. */
  profile: UserProfile | null | undefined
}

/** What a surface knows about today's ramps: the per-lift easing and the profile (null: not known). */
export type RampToday = Pick<RampDayFacts, 'liftEased' | 'profile'>

/** Nothing known (another day's facts, a read not landed): every ramp stands down (the lead's re-review, items 2 and 7). */
export const RAMP_NOT_KNOWN_TODAY: RampToday = { liftEased: () => null, profile: null }

/**
 * THE ONE PER-LIFT ANSWER FROM WHAT A CALLER HOLDS (items 1-2): the card's `rampEased` (todaysCardWeights) once it has
 * landed, and whether the break read landed; the profile only once the ease-off read landed (`adaptationsKnown`). Any of
 * them not landed, or a slot the card did not answer for: NOT KNOWN, so the ramp stands down.
 */
/**
 * WHICH SESSION AN ANSWER WAS WORKED OUT FOR, AS A KEY (13 Dec 2026, the review of 068ba02..5036896, item 2). The card's
 * kept answer had been matched on the workout OBJECT, and a week re-read or an in-place edit rebuilds that object for the
 * same session, so the ramp stood down and came back mid-session. The session is its day and its focus: a moved or added
 * session on the same date is another key (another session), a rebuilt copy of the same one is not.
 */
function cardSessionKey(workout: WorkoutDay | null | undefined): string | null {
  return workout ? `${workout.day}|${workout.focus}` : null
}

/** A kept answer, and what it was worked out for: the session's key, the date and the break read it was asked with. */
export interface KeptCardAnswer<T> { session: string | null; today: string; layoff: LayoffStatus; value: T }

export function keepCardAnswer<T>(workout: WorkoutDay | null | undefined, today: string, layoff: LayoffStatus, value: T): KeptCardAnswer<T> {
  return { session: cardSessionKey(workout), today, layoff, value }
}

/**
 * The kept answer, while it is for THIS session, date and break; else null (not known). The break is matched on its read
 * (the object a landed read wrote), so the render after a new break read never uses the old one's answer (the lead's
 * third review, E); the session on its key, so a rebuilt copy of the same session keeps it (item 2).
 */
export function keptCardAnswerFor<T>(kept: KeptCardAnswer<T> | null, workout: WorkoutDay | null | undefined, today: string, layoff: LayoffStatus): T | null {
  return kept && kept.layoff === layoff && kept.today === today && kept.session === cardSessionKey(workout) ? kept.value : null
}

export function rampTodayOf(
  rampEased: Record<string, boolean> | null | undefined,
  layoffKnown: boolean,
  profile: UserProfile | null | undefined,
  adaptationsKnown: boolean,
): RampToday {
  return {
    liftEased: name => (layoffKnown && rampEased && name in rampEased ? rampEased[name] : null),
    profile: adaptationsKnown ? profile : null,
  }
}

/**
 * True when the slot's ramp holds today: no exclusion now, or a LIGHT ramp still reading light. A FULL ramp whose lifter
 * now reads light (his level, his age) does not hold: the conservative side, like any exclusion.
 */
export function rampHoldsToday(ex: Pick<Exercise, 'name' | 'calibration_ramp' | 'suggested_load_kg'>, facts: RampDayFacts): boolean {
  if (!ex.calibration_ramp) return false
  const eased = facts.liftEased(ex.name)
  if (eased == null || !facts.profile) return false
  const entry = getExerciseEntry(ex.name)
  const known = knownWorkingWeightsFor(facts.profile)
  const why = rampExclusion({
    entry, isMain: true, loaded: ex.suggested_load_kg != null, isDeload: facts.isDeload, layoffEases: eased,
    knownLift: !!entry && hasKnownWorkingWeight(categorize(entry), known), lifter: lifterContextOf(facts.profile),
  })
  return why == null || (why === 'light' && ex.calibration_ramp === 'light')
}
