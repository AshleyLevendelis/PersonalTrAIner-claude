// ---------------------------------------------------------------------------
// WHO IS LIFTING, FOR HOW FAR ONE SESSION MAY MOVE A WEIGHT (the lead's review of 7132010, 11 Dec 2026, S1 and H2).
//
// Catch-up (two steps after a lift's first sessions, an under-loaded lift, a weight clearly outgrown, a new lift priced
// above the plan from his other lifts) is for someone whose evidence can be trusted to move fast. The lead's rule, CSCS:
// NEVER a beginner, never a joint on his injuries list (lasting, or a TEMPORARY ease-off, laid over the profile before
// the card sees it), never "Other (describe)" (a pain the app cannot place on a joint bars every lift), never while
// pregnant, and a novice's spinal lift only one step. AND IT FAILS SAFE: a missing level or a missing injuries list is
// NOT KNOWN, and not known means no catch-up, on every route (the card, the swap, the summary).
//
// Built once, from the profile the card is given (App hands Exercise the profile with temporary ease-offs laid over it,
// effective-constraints.ts), so every caller reads the same answer.
// ---------------------------------------------------------------------------
import { getAppNow, getLocalDateString } from './dev-clock'
import { getFlaggedJoints } from './exercise-plan'
import { partitionInjuries } from './onboarding-slots'
import { isPregnant, lateInPregnancy, healthConditionsKnown, hasHealthCondition } from './health-conditions'
import { injuriesKnown } from './injuries-known'
import { knownLevelOf } from './training-level'

export interface LifterContext {
  experience: string | null
  /** Joints on his injuries list (lasting and temporary): a lift loading any of them never catches up. Null when the list
   *  could not be read (NOT KNOWN: no catch-up on any lift, catchUpBarred). */
  flaggedJoints: readonly string[] | null
  /** An injury in his own words the app cannot place on a joint ("Other"): no lift catches up. */
  otherInjury: boolean
  pregnant: boolean
  /** The health-conditions list was read (healthConditionsKnown). False: not known, which holds (pregnancy lives there). */
  healthKnown?: boolean
  /** A condition under "What a doctor has said to watch" (item 11): no catch-up (catchUpBarred), one step at a time. */
  healthCondition?: boolean
  /** From 28 weeks pregnant by the due date, today (lateInPregnancy): the weights hold, so "Too easy" holds too. */
  latePregnant: boolean
  /** His age, or null when not known (M3: the calibration ramp is light from 60 and when it is not known). Absent is not
   *  known. */
  age?: number | null
}

// THE LEVEL AS THE APP KNOWS IT lives in a leaf module (item 5: load-prescription reads it too); re-exported here.
export { knownTrainingLevel, type KnownLevel } from './training-level'

/** His lifting context, or null when there is no profile (not known: no catch-up). */
export function lifterContextOf(profile: { id?: string; age?: number | null; training_experience?: string | null; injuries?: readonly string[] | null; health_conditions?: readonly string[] | null; due_date?: string | null } | null | undefined): LifterContext | null {
  if (!profile) return null
  // A MISSING INJURIES LIST IS NOT KNOWN, NEVER "NONE" (the lead's review of 8893e70, item 5): read as an empty list, it
  // let catch-up through for someone whose sore joint the app simply failed to read.
  const known = injuriesKnown(profile)
  const { codes, unrecognised } = partitionInjuries(known ? [...profile.injuries!] : [])
  return {
    experience: knownLevelOf(profile),
    flaggedJoints: known ? [...getFlaggedJoints(codes)] : null,
    otherInjury: unrecognised.length > 0,
    pregnant: isPregnant(profile),
    healthKnown: healthConditionsKnown(profile),
    healthCondition: hasHealthCondition(profile),
    latePregnant: lateInPregnancy(profile, getLocalDateString(getAppNow(profile.id))),
    age: typeof profile.age === 'number' && Number.isFinite(profile.age) && profile.age > 0 ? profile.age : null,
  }
}

/**
 * DOES THE ESTIMATE STAY A CEILING ON THE PRINTED PLAN FOR THIS LIFT? (17 Dec 2026; the lead's review, 18 Dec 2026, CSCS.)
 * ONE predicate for generation and every edit road. True (held at the estimate) for a lifter the app may not progress
 * freely: not known (no context, level or injuries list not read), "Other", pregnant at any stage, a health condition (its
 * sets are capped at RPE 8; a forecast past the estimate without a logged set would ask for more), or a lift loading a
 * flagged joint.
 * WHY IT DIFFERS FROM catchUpBarred: that bars the CARD's fast moves (two steps, 10%) off evidence that may not be
 * trustworthy. This decides whether a printed forecast may run linearly, one capped step a week, past the estimate. A
 * beginner and a novice's spinal lift are barred from catch-up (they misjudge reps in reserve) but keep the linear climb:
 * linear progression is the beginner method, and the backstop (printedBackstopShare) stops it before a set is logged.
 */
export function printedCeilingHolds(ctx: LifterContext | null, entry: { loads_joints?: readonly string[] }, healthCondition: boolean): boolean {
  if (!ctx || ctx.experience == null || ctx.flaggedJoints == null || ctx.otherInjury || ctx.pregnant || healthCondition || ctx.healthKnown === false) return true
  return (entry.loads_joints ?? []).some(j => (ctx.flaggedJoints ?? []).includes(j))
}
