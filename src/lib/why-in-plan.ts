import type { Exercise, UserProfile } from './types'
import { getFlaggedJoints } from './exercise-plan'
import { jointListDisplay, type ExerciseEntry } from './exercise-db'
import { needsBalanceWork, BALANCE_HOLD } from './pathway'

// ---------------------------------------------------------------------------
// "WHY IT'S IN YOUR PLAN" SAYS WHY IT IS IN *HIS* PLAN (beta prep, batch 3, 3 Dec 2026; mechanical, with the
// injury rule his standing one: the app never assumes a condition he has not told it).
//
// About this exercise > How to printed the catalogue's fixed coach_note_swap under that heading. For Single-Leg
// Balance Hold it said "an ankle loses after a sprain" to a man with no ankle injury; 10 of 266 notes are written for
// an injury or rehab. The heading now carries a reason read from THIS slot and THIS person, first match wins:
//   his own swap (swapped_for) -> the day's main lift (tier_1_primary) -> a drill for a joint ON HIS LIST -> the
//   balance hold for his age (needsBalanceWork: 65 and over, or a beginner from 60) -> warm-up prep (a primer) -> the catalogue note, but only when it does
//   not assume an injury -> nothing.
// An injury-written note is shown only when one of that exercise's joints is on his list. The swap and add sheets show
// the catalogue note as a DESCRIPTION, never under this heading.
// ---------------------------------------------------------------------------

/** A catalogue note written for someone with an injury or in rehab: never shown as a reason to someone without one. */
const INJURY_WRITTEN = /sprain|injur(?!y risk)|rehab|after (?:a|an|your) |surgery|post-op|\bpain\b|\bsore\b|physio/i

export function injuryWrittenNote(note: string | undefined | null): boolean {
  return !!note && INJURY_WRITTEN.test(note)
}

export function whyInYourPlan(
  entry: ExerciseEntry,
  slot: Pick<Exercise, 'tier' | 'swapped_for'> | null | undefined,
  profile: Pick<UserProfile, 'injuries' | 'age' | 'training_experience'> | null | undefined,
): string | null {
  if (slot?.swapped_for) return `You chose it, in place of ${slot.swapped_for}.`
  if (slot?.tier === 'tier_1_primary') return 'It is the main lift of the day: the session is built around it, and it is the one the plan moves on week by week.'
  const flagged = getFlaggedJoints(profile?.injuries ?? [])
  const forHim = (entry.indicated_joints ?? []).filter(j => flagged.has(j))
  if (forHim.length > 0) {
    const note = entry.coach_note_swap ? ` ${entry.coach_note_swap}` : ''
    return `It is there for your ${jointListDisplay(forHim)}.${note}`
  }
  if (entry.name === BALANCE_HOLD && profile && needsBalanceWork({ age: profile.age, training_experience: profile.training_experience })) {
    return 'Balance work is in your plan for your age: it trains the reflex that keeps you steady on one leg.'
  }
  const own = entry.coach_note_swap && !injuryWrittenNote(entry.coach_note_swap) ? entry.coach_note_swap : null
  if (entry.mechanics_tier === 'primer') return `It is part of the warm-up, to get you ready for the work that follows.${own ? ` ${own}` : ''}`
  return own
}
