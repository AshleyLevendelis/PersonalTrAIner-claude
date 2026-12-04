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

/** A catalogue note written for someone with an injury or in rehab: the catalogue says so (coach_note_for_injury). */
export function injuryWrittenNote(entry: ExerciseEntry): boolean {
  return entry.coach_note_for_injury === true
}

export function whyInYourPlan(
  entry: ExerciseEntry,
  slot: Pick<Exercise, 'tier' | 'swapped_for'> | null | undefined,
  profile: Pick<UserProfile, 'injuries' | 'age' | 'training_experience'> | null | undefined,
): string | null {
  return whyInYourPlanFor(entry, slot, profile)?.text ?? null
}

/**
 * The same reason, and whether it says why THIS exercise is in HIS plan (`specific`: his swap, the main lift, a joint on
 * his list, balance for his age) or only what kind of thing it is (a warm-up drill, the catalogue's description). The
 * coach may give a specific reason as the app's; for the rest it says it cannot see why the app chose it (his live
 * report, 4 Dec 2026: "Why is ankle alphabet a warm up on my upper pull & Core day?" got an invented injury story).
 */
export function whyInYourPlanFor(
  entry: ExerciseEntry,
  slot: Pick<Exercise, 'tier' | 'swapped_for'> | null | undefined,
  profile: Pick<UserProfile, 'injuries' | 'age' | 'training_experience'> | null | undefined,
): { text: string; specific: boolean } | null {
  // NOT IN HIS PLAN, NO REASON (the lead's review, 3 Dec 2026): an exercise opened from his history or a search is
  // not "in your plan", so the box is not drawn.
  if (!slot) return null
  if (slot?.swapped_for) return { text: `You swapped it in, in place of ${slot.swapped_for}.`, specific: true }
  if (slot?.tier === 'tier_1_primary') return { text: 'The main lift of the day: the session is built around it, and it moves on week by week.', specific: true }
  const flagged = getFlaggedJoints(profile?.injuries ?? [])
  const forHim = (entry.indicated_joints ?? []).filter(j => flagged.has(j))
  if (forHim.length > 0) {
    const note = entry.coach_note_swap ? ` ${entry.coach_note_swap}` : ''
    return { text: `It is there for your ${jointListDisplay(forHim)}.${note}`, specific: true }
  }
  if (entry.name === BALANCE_HOLD && profile && needsBalanceWork({ age: profile.age, training_experience: profile.training_experience })) {
    return { text: 'Balance work, for your age: it trains the reflex that keeps you steady on one leg.', specific: true }
  }
  const own = entry.coach_note_swap && !injuryWrittenNote(entry) ? entry.coach_note_swap : null
  if (entry.mechanics_tier === 'primer') return { text: `Part of the warm-up, to get you ready for the work.${own ? ` ${own}` : ''}`, specific: false }
  return own ? { text: own, specific: false } : null
}
