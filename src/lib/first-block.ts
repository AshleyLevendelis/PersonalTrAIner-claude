// ---------------------------------------------------------------------------
// DOABLE ON DAY ONE (docs/plans/plans-to-nine.md wave 1, item 2; the lead's CSCS decision, 25 Dec 2026). A bodyweight
// move's load is the person's own weight, and body weight and level played no part in choosing one: a 130 kg beginner with
// no kit was given full push-ups 3x12-14, pike push-ups 4x12-14, step-downs and single-leg deadlifts in his first week, at
// "effort 5 to 6". He cannot do one of them.
//
// THE RULE: a beginner, or someone heavy for their height, starts on the version they can do, and the plan moves to the
// harder one at each new block:
//   - pressing: wall push-up, incline push-up, knee push-up, push-up. A floor push-up is about 64% of body weight, a knee
//     push-up about half, hands on a worktop about 40%, a wall much less (Ebben et al. 2011; Suprak et al. 2011);
//   - legs: two feet or a supported split (squats, step-ups, split squats) before lunges and one-leg work;
//   - and for the heaviest beginners, no hanging or under-a-table rows, no hold on the hands, no landing move.
// Regression before progression is the standard order of teaching a movement (NSCA; ACSM's guidance for new exercisers).
// It chooses WHICH move, never how much of it. Knowing more (he logs the top of the range) is wave 3's.
//
// Catalogue names, read by exercise-plan.ts stageFirstBlockFilter for the pool and by the block rotation.
// ---------------------------------------------------------------------------
import type { UserProfile } from './types'
import { knownLevelOf } from './training-level'
import { isImpactMove } from './health-training'

type Prof = Pick<UserProfile, 'training_experience' | 'age' | 'gender'> & Partial<Pick<UserProfile, 'height_cm' | 'weight_kg'>>

function bmi(p: Prof): number | null {
  const h = Number(p.height_cm), w = Number(p.weight_kg)
  return h > 0 && w > 0 ? w / Math.pow(h / 100, 2) : null
}

/**
 * WHERE THIS PERSON STARTS: 'supported' (a beginner with a BMI of 35 or more), 'learning' (any other
 * beginner; a novice from a BMI of 30; anyone from 35), or null (no rule: they train as before). A level not read is a
 * beginner here, the safe side. BMI is read as load on the arms and one leg, never as a comment on the person.
 */
export function firstBlockStart(p: Prof): 'supported' | 'learning' | null {
  const level = knownLevelOf(p) ?? 'beginner'
  const b = bmi(p) ?? 0
  if (level === 'beginner') return b >= 35 ? 'supported' : 'learning'
  return b >= 35 || (level === 'novice' && b >= 30) ? 'learning' : null
}

/** The push-up ladder, easiest first, and its wrist-straight twin (hands as fists) for sore wrists. */
export const PUSH_LADDER = ['Wall Push-Ups', 'Incline Push-Ups', 'Knee Push-Ups', 'Push-Ups'] as const
export const FIST_LADDER = ['Wall Push-Ups (Fists)', 'Incline Push-Ups (Fists)', 'Incline Push-Ups (Fists)', 'Push-Ups (Fists)'] as const

/** The push left when every press and push-up is out (a sore shoulder with no kit). */
export const LAST_PUSH = 'Cushion Chest Squeeze'

/**
 * THE RUNG FOR A BLOCK (0-3), or null with no rule. One rung a block; the plan alone never takes a 'supported' starter, a
 * woman new to training or a beginner from 60 past the knee push-up: a floor push-up is well over what the app's own strength standards put
 * a new lifter's press at, so the log decides that step.
 */
export function pushRung(p: Prof, blockIndex: number): number | null {
  const start = firstBlockStart(p)
  if (!start) return null
  const beginner = (knownLevelOf(p) ?? 'beginner') === 'beginner'
  const top = start === 'supported' || (beginner && (p.gender === 'female' || (typeof p.age === 'number' && p.age >= 60))) ? 2 : 3
  return Math.min(top, (start === 'supported' ? 0 : 1) + Math.max(0, blockIndex))
}

/** Harder than a floor push-up, or most of the body on the arms: never in these plans by the plan's own choice. */
const HARD_PRESS = new Set(['Pike Push-Ups', 'Decline Push-Ups', 'Deficit Push-Ups', 'Archer Push-Ups', 'Wide Push-Ups', 'Close-Grip Push-Ups'])
/** One foot, or a lunge: after a block of two-footed and supported work. */
const LUNGE = new Set(['Reverse Lunge (Bodyweight)', 'Lateral Lunge (Bodyweight)', 'Dumbbell Reverse Lunge', 'Dumbbell Lateral Lunge', 'Barbell Reverse Lunge', 'Walking Lunges'])
const ONE_LEG = new Set(['Single-Leg RDL (Bodyweight)', 'Single-Leg Dumbbell RDL', 'Step-Down (Eccentric)', 'Bulgarian Split Squats', 'Single-Leg Glute Bridge', 'Cossack Squat (Bodyweight)', 'Single-Leg Sliding Leg Curl', 'Sissy Squat', 'Reverse Nordic Curl'])
/** Hanging, hauling or holding the whole body: not for a 'supported' starter. */
const WHOLE_BODY = new Set(['Pull-Ups', 'Chin-Ups', 'Pull-Up Negatives', 'Inverted Row', 'Table Row', 'Chair Dips', 'Tricep Dips', 'Chest Dips', 'Scapular Push-Ups', 'Plank Shoulder Taps', 'Hollow Body Hold', 'Copenhagen Plank', 'Bear Crawl', 'Mountain Climbers', 'Renegade Row'])
/** A pull-up is the whole body on the arms: a machine or a row first. */
const PULL_UP = new Set(['Pull-Ups', 'Chin-Ups', 'Pull-Up Negatives'])

/** Is this move too hard for this person in this block (0 = the first)? */
export function tooHardYet(p: Prof, ex: { name: string; parent?: string | null }, blockIndex = 0): boolean {
  const start = firstBlockStart(p)
  if (!start) return false
  const is = (s: ReadonlySet<string>) => s.has(ex.name) || (!!ex.parent && s.has(ex.parent))
  const rung = (PUSH_LADDER as readonly string[]).indexOf(ex.name)
  // (A 'learning' starter has the knee push-up beside the incline one from the start, so a chest day has two to use; the
  // floor waits for its block.)
  if (rung > Math.max(pushRung(p, blockIndex)!, start === 'learning' ? 2 : 0)) return true
  if (ex.name === 'Push-Ups (Fists)' && pushRung(p, blockIndex)! < 3) return true
  if (ex.name === 'Incline Push-Ups (Fists)' && pushRung(p, blockIndex)! < 1) return true
  if (is(HARD_PRESS) || is(PULL_UP)) return true
  if (is(ONE_LEG)) return start === 'supported' || blockIndex < 1
  if (is(LUNGE)) return blockIndex < (start === 'supported' ? 2 : 1)
  return start === 'supported' && (is(WHOLE_BODY) || isImpactMove(ex))
}

/** Is this push-up version below what this person does by now (a wall push-up for a trained lifter)? */
export function tooEasyNow(p: Prof, name: string, blockIndex = 0): boolean {
  const rung = pushRung(p, blockIndex)
  const i = (PUSH_LADDER as readonly string[]).indexOf(name)
  // (The version before stays, for a day that holds two; the wall goes as soon as he is past it.)
  if (i >= 0) return i === 0 ? rung !== 0 : rung != null && i < rung - 1
  return name === 'Wall Push-Ups (Fists)' && (rung ?? 3) > 0
}

/** The push-up a slot holds in this block, for one that started on a ladder: the block's own rung. Null off the ladders. */
export function pushUpForBlock(p: Prof, name: string, blockIndex: number): string | null {
  const rung = pushRung(p, blockIndex)
  if (rung == null) return null
  if ((PUSH_LADDER as readonly string[]).includes(name)) return PUSH_LADDER[rung]
  return (FIST_LADDER as readonly string[]).includes(name) ? FIST_LADDER[rung] : null
}
