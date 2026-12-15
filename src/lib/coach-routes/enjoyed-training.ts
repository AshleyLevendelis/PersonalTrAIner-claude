// ---------------------------------------------------------------------------
// THE COACH'S ROAD TO "TRAINING YOU ENJOY" (his ruling 15 Dec 2026, "One optional setup question": changed on Profile
// or by asking the coach). propose_enjoyed_training carries what the model heard; the APP reads every type from HIS OWN
// WORDS (offer rule: his words must name a type he enjoys or wants dropped), so a type he never said is never added or
// taken away. Pure: the live profile and his words in; the patch and Profile's own offer words out. Apply goes down the
// one rebuild road (executeEnjoyedTraining), as Profile's change does.
// ---------------------------------------------------------------------------
import { enjoyedTrainingOf, isWorkoutType, WORKOUT_TYPES, type WorkoutType } from '../enjoyed-training'
import { detectPlanInvalidation } from '../plan-invalidation'
import { enjoyedTrainingNames } from '../coach-voice'
import type { UserProfile } from '../types'

/** Each type as he might say it. */
const SAID: Record<WorkoutType, RegExp> = {
  circuits: /\bcircuits?\b/i,
  hiit: /\bhiit\b|\btabata\b|\bemom\b|\bamrap\b|\bhigh[- ]intensity\b/i,
  classes: /\bclass(es)?\b|class[- ]style/i,
  jumps: /\bjump(s|ing)?\b|\bplyo(metrics?)?\b|\bbox jumps?\b/i,
}

/** The types his own words name. */
export function typesInHisWords(said: string): WorkoutType[] {
  return WORKOUT_TYPES.filter(t => SAID[t].test(said))
}

export const ENJOYED_TRAINING_REFUSALS = {
  which: 'Which would you like in your plan: circuits, HIIT, classes or jump training?',
  same: 'Your plan already has that.',
}

export type EnjoyedTrainingPlan =
  | { ok: true; picks: WorkoutType[]; before: WorkoutType[]; title: string; detail: string; row: { field: string; before: string; after: string } }
  | { ok: false; reason: string }

const listed = (xs: WorkoutType[]) => (xs.length ? enjoyedTrainingNames(xs).join(', ') : 'none')

/**
 * THE TRIAL. `add` and `remove` are what the model heard; only the types HIS message names survive (a type only the
 * model named is dropped). Nothing named, or nothing that changes his picks, refuses with the app's question.
 */
export function planEnjoyedTraining(profile: UserProfile, add: unknown, remove: unknown, userSaid: string): EnjoyedTrainingPlan {
  const his = new Set(typesInHisWords(userSaid))
  const read = (xs: unknown) => (Array.isArray(xs) ? xs : typeof xs === 'string' ? [xs] : []).map(x => String(x).toLowerCase().trim()).filter(isWorkoutType).filter(t => his.has(t))
  const adds = read(add), removes = read(remove).filter(t => !adds.includes(t))
  if (adds.length === 0 && removes.length === 0) return { ok: false, reason: ENJOYED_TRAINING_REFUSALS.which }
  const before = enjoyedTrainingOf(profile)
  const picks = WORKOUT_TYPES.filter(t => (before.includes(t) || adds.includes(t)) && !removes.includes(t))
  const offer = detectPlanInvalidation(profile, { enjoyed_training: picks })
  if (!offer) return { ok: false, reason: ENJOYED_TRAINING_REFUSALS.same }
  return { ok: true, picks, before, title: offer.title, detail: offer.detail, row: { field: 'Training you enjoy', before: listed(before), after: listed(picks) } }
}
