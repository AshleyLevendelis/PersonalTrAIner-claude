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
import { isPregnant, lateInPregnancy } from './health-conditions'
import { injuriesKnown } from './injuries-known'

export interface LifterContext {
  experience: string | null
  /** Joints on his injuries list (lasting and temporary): a lift loading any of them never catches up. Null when the list
   *  could not be read (NOT KNOWN: no catch-up on any lift, catchUpBarred). */
  flaggedJoints: readonly string[] | null
  /** An injury in his own words the app cannot place on a joint ("Other"): no lift catches up. */
  otherInjury: boolean
  pregnant: boolean
  /** From 28 weeks pregnant by the due date, today (lateInPregnancy): the weights hold, so "Too easy" holds too. */
  latePregnant: boolean
  /** His age, or null when not known (M3: the calibration ramp is light from 60 and when it is not known). Absent is not
   *  known. */
  age?: number | null
}

/**
 * THE LEVEL AS THE APP KNOWS IT, or null (the lead's review of 3d32785, M6): the case is normalised ("Intermediate",
 * " novice "), and anything that is not one of the four levels is NOT KNOWN, never read as a known non-beginner.
 */
const LEVELS = ['beginner', 'novice', 'intermediate', 'advanced'] as const
export type KnownLevel = typeof LEVELS[number]
export function knownTrainingLevel(raw: string | null | undefined): KnownLevel | null {
  const v = (raw ?? '').trim().toLowerCase()
  return (LEVELS as readonly string[]).includes(v) ? v as KnownLevel : null
}

/** His lifting context, or null when there is no profile (not known: no catch-up). */
export function lifterContextOf(profile: { id?: string; age?: number | null; training_experience?: string | null; injuries?: readonly string[] | null; health_conditions?: readonly string[] | null; due_date?: string | null } | null | undefined): LifterContext | null {
  if (!profile) return null
  // A MISSING INJURIES LIST IS NOT KNOWN, NEVER "NONE" (the lead's review of 8893e70, item 5): read as an empty list, it
  // let catch-up through for someone whose sore joint the app simply failed to read.
  const known = injuriesKnown(profile)
  const { codes, unrecognised } = partitionInjuries(known ? [...profile.injuries!] : [])
  return {
    experience: knownTrainingLevel(profile.training_experience),
    flaggedJoints: known ? [...getFlaggedJoints(codes)] : null,
    otherInjury: unrecognised.length > 0,
    pregnant: isPregnant(profile),
    latePregnant: lateInPregnancy(profile, getLocalDateString(getAppNow(profile.id))),
    age: typeof profile.age === 'number' && Number.isFinite(profile.age) && profile.age > 0 ? profile.age : null,
  }
}
