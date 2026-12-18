// ---------------------------------------------------------------------------
// JUMP TRAINING'S HARD LIST (workout-types.ts; CSCS, mine, basis in BACKLOG), in a module light enough for Profile and
// the coach's facts: no exercise catalogue, no plan engine.
// ---------------------------------------------------------------------------
import type { UserProfile } from './types'
import { WORKOUT_TYPE_WORDS as W } from './coach-voice'
import { hasHealthCondition, healthConditionsKnown } from './health-conditions'
import { injuriesKnown } from './injuries-known'
import { partitionInjuries } from './onboarding-slots'
import { knownLevelOf } from './training-level'
import { enjoyedTrainingOf } from './enjoyed-training'

type Prof = Pick<UserProfile, 'training_experience' | 'injuries' | 'health_conditions' | 'age' | 'session_duration_preference'>
  & Partial<Pick<UserProfile, 'height_cm' | 'weight_kg' | 'enjoyed_training'>>
const level = (p: Prof) => knownLevelOf(p)

/** The injuries-list codes whose joints take a landing (INJURED_JOINTS: knees, ankles, hips, lower back), read here by
 *  code so Profile need not load the exercise catalogue (test:workout-types holds the two equal). */
export const JUMP_INJURY_CODES: readonly string[] = ['knees', 'ankles', 'hips', 'lower_back']

export function bmiOf(p: Prof): number | null {
  const h = Number(p.height_cm), w = Number(p.weight_kg)
  return h > 0 && w > 0 ? w / Math.pow(h / 100, 2) : null
}

export type JumpHeld = 'level' | 'testing_week' | 'age' | 'pregnant' | 'joint' | 'health' | 'not_known' | 'body_mass' | 'short_session'

/**
 * WHY JUMP TRAINING IS HELD BACK, or null when it may go in (CSCS, mine; the hard list in the plan). Every gate fails
 * safe: a level, an age or an injuries list the app could not read holds it back (App's 'novice' and [] fills are marked
 * not read: knownLevelOf, injuriesKnown).
 */
export function jumpsHeldBack(p: Prof, ctx: { blockIndex: number; isCalibrationWeek?: boolean }): JumpHeld | null {
  // A health list not read holds jumps back too (the lead's third review): pregnancy lives in it.
  if (!injuriesKnown(p) || !level(p) || !healthConditionsKnown(p)) return 'not_known'
  if (hasHealthCondition(p)) return (p.health_conditions ?? []).includes('pregnancy') ? 'pregnant' : 'health'
  const age = typeof p.age === 'number' && Number.isFinite(p.age) && p.age > 0 ? p.age : null
  if (age == null) return 'not_known'
  if (age >= 65 || (age >= 60 && level(p) === 'beginner')) return 'age'
  const { codes, unrecognised } = partitionInjuries([...(p.injuries ?? [])])
  if (unrecognised.length > 0) return 'joint'
  if (codes.some(c => JUMP_INJURY_CODES.includes(c))) return 'joint'
  // INTERMEDIATE AND UP (P3b, the lead's review item 8; CSCS, mine): the catalogue's only jumps with a real landing (box
  // and broad jumps) ask for intermediate skill, and it holds no low-skill jump (no squat jump, no pogo hop). A beginner or
  // novice building nothing silently was the defect: they are held back, and told why.
  if (level(p) === 'beginner' || level(p) === 'novice') return 'level'
  const bmi = bmiOf(p)
  if (bmi != null && bmi >= 35) return 'body_mass'
  if (p.session_duration_preference === '20-30') return 'short_session'
  if (ctx.isCalibrationWeek) return 'testing_week'
  return null
}

/** Why jump training is held back for this PERSON, whatever the week (Profile's line): not the testing week, which
 *  passes on its own. */
export function personJumpsHeldLine(p: Prof): string | null {
  if (!enjoyedTrainingOf(p).includes('jumps')) return null
  const held = jumpsHeldBack(p, { blockIndex: 99 })
  return held ? W.jumpsHeld[held] : null
}

/** The coach's line for the turn: his picks and, where it applies, why jump training is held back. Empty when none. */
export function enjoyedTrainingContextLine(p: Prof): string {
  const picks = enjoyedTrainingOf(p)
  if (picks.length === 0) return ''
  const held = personJumpsHeldLine(p)
  return `Training they enjoy (built into their plan; change with propose_enjoyed_training): ${picks.join(', ')}.${held ? ` Jump training is held back: ${held}` : ''}`
}
