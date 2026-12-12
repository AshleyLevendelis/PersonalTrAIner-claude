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
import type { Exercise, UserProfile } from './types'
import { getExerciseEntry } from './exercise-db'
import { categorize, hasKnownWorkingWeight } from './load-prescription'
import { knownWorkingWeightsFor } from './exercise-plan'
import { lifterContextOf } from './lifter-context'
import { rampExclusion } from './calibration-ramp'

export interface RampDayFacts {
  /** Today's plan week is a deload. */
  isDeload: boolean
  /** The layoff rules ease today (the first session back). NULL IS NOT KNOWN: the ramp does not hold. */
  layoffEases: boolean | null
  /** The profile the card uses (poolProfile: temporary ease-offs laid over). Absent is not known. */
  profile: UserProfile | null | undefined
}

/**
 * True when the slot's ramp holds today: no exclusion now, or a LIGHT ramp still reading light. A FULL ramp whose lifter
 * now reads light (his level, his age) does not hold: the conservative side, like any exclusion.
 */
export function rampHoldsToday(ex: Pick<Exercise, 'name' | 'calibration_ramp' | 'suggested_load_kg'>, facts: RampDayFacts): boolean {
  if (!ex.calibration_ramp) return false
  if (facts.layoffEases == null || !facts.profile) return false
  const entry = getExerciseEntry(ex.name)
  const known = knownWorkingWeightsFor(facts.profile)
  const why = rampExclusion({
    entry, isMain: true, loaded: ex.suggested_load_kg != null, isDeload: facts.isDeload, layoffEases: facts.layoffEases,
    knownLift: !!entry && hasKnownWorkingWeight(categorize(entry), known), lifter: lifterContextOf(facts.profile),
  })
  return why == null || (why === 'light' && ex.calibration_ramp === 'light')
}
