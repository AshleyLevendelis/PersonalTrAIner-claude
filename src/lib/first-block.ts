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
//   - overhead: a pike push-up with the hands raised, never the full one, so the week keeps its pressing day;
//   - and for the heaviest beginners, no hanging or under-a-table rows, no hold on the hands, no landing move.
// ONE THING GETS HARDER AT A TIME (ladderReps): a new rung starts at the bottom of its reps and climbs from there, and a
// rung kept into the next block carries on climbing. A TRAINED LIFTER IS LEFT ALONE: body size never takes a pull-up or a
// push-up from an intermediate or advanced lifter (only a landing from a BMI of 35), nor from anyone who has logged one.
// Regression before progression is the standard order of teaching a movement (NSCA; ACSM's guidance for new exercisers).
// It chooses WHICH move, never how much of it. Knowing more (he logs the top of the range) is wave 3's.
//
// Catalogue names, read by exercise-plan.ts stageFirstBlockFilter for the pool and by the block rotation.
// ---------------------------------------------------------------------------
import type { UserProfile } from './types'
import { knownLevelOf } from './training-level'
import { isImpactMove } from './health-training'
import { provenMovesOf } from './training-base'
import { healthRepFloor } from './health-training'
import { estimatedMaxOfBodyweight, printedBackstopShare } from './load-prescription'

type Prof = Pick<UserProfile, 'training_experience' | 'age' | 'gender'> & Partial<Pick<UserProfile, 'id' | 'height_cm' | 'weight_kg' | 'proven_moves' | 'health_conditions'>>

function bmi(p: Prof): number | null {
  const h = Number(p.height_cm), w = Number(p.weight_kg)
  return h > 0 && w > 0 ? w / Math.pow(h / 100, 2) : null
}

/**
 * WHERE THIS PERSON STARTS: 'supported' (a beginner with a BMI of 35 or more), 'learning' (any other
 * beginner; a novice from a BMI of 30), or null (no rule: they train as before). A level not read is a beginner here, the
 * safe side. BMI is read as load on the arms and one leg, never as a comment on the person.
 */
export function firstBlockStart(p: Prof): 'supported' | 'learning' | null {
  const level = knownLevelOf(p) ?? 'beginner'
  const b = bmi(p) ?? 0
  if (level === 'beginner') return b >= 35 ? 'supported' : 'learning'
  return level === 'novice' && b >= 30 ? 'learning' : null
}

/** The push-up ladder, easiest first, and its wrist-straight twin (hands as fists) for sore wrists. */
export const PUSH_LADDER = ['Wall Push-Ups', 'Incline Push-Ups', 'Knee Push-Ups', 'Push-Ups'] as const
export const FIST_LADDER = ['Wall Push-Ups (Fists)', 'Incline Push-Ups (Fists)', 'Incline Push-Ups (Fists)', 'Push-Ups (Fists)'] as const
/** The overhead push for someone who cannot do a full pike push-up yet. */
export const RAISED_PIKE = 'Pike Push-Ups (Hands Raised)'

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
  // (A floor push-up he has logged is one he can do: never sent below it.)
  if (proven(p, 'Push-Ups')) return 3
  return Math.min(top, (start === 'supported' ? 0 : 1) + Math.max(0, blockIndex))
}
/** The fist ladder's rung, at every level: on a sore wrist everyone starts on the raised version and moves up a block later. */
function fistRung(p: Prof, blockIndex: number): number {
  return proven(p, 'Push-Ups (Fists)') ? 3 : pushRung(p, blockIndex) ?? (blockIndex < 1 ? 1 : 3)
}
const proven = (p: Prof, name: string) => provenMovesOf(p).includes(name)

/** Harder than a floor push-up, or most of the body on the arms: never in these plans by the plan's own choice. */
const HARD_PRESS = new Set(['Pike Push-Ups', 'Decline Push-Ups', 'Deficit Push-Ups', 'Archer Push-Ups', 'Wide Push-Ups', 'Close-Grip Push-Ups'])
/** One foot, or a lunge: after a block of two-footed and supported work. */
const LUNGE = new Set(['Reverse Lunge (Bodyweight)', 'Lateral Lunge (Bodyweight)', 'Dumbbell Reverse Lunge', 'Dumbbell Lateral Lunge', 'Barbell Reverse Lunge', 'Walking Lunges',
  'Goblet Reverse Lunge', 'Goblet Split Squat', 'Front-Foot-Elevated Split Squat', 'Split Squat Hold', 'Suspension Assisted Reverse Lunge', 'Suspension Assisted Lateral Lunge'])
const ONE_LEG = new Set(['Single-Leg RDL (Bodyweight)', 'Single-Leg Dumbbell RDL', 'Step-Down (Eccentric)', 'Bulgarian Split Squats', 'Single-Leg Glute Bridge', 'Cossack Squat (Bodyweight)', 'Single-Leg Sliding Leg Curl', 'Sissy Squat', 'Reverse Nordic Curl',
  'Dumbbell B-Stance Romanian Deadlift', 'Single-Leg Hamstring Bridge', 'Suspension Assisted Single-Leg Squat', 'Suspension Split Squat'])
/** Hanging, hauling or holding the whole body: not for a 'supported' starter. */
const WHOLE_BODY = new Set(['Pull-Ups', 'Chin-Ups', 'Pull-Up Negatives', 'Inverted Row', 'Table Row', 'Chair Dips', 'Tricep Dips', 'Chest Dips', 'Scapular Push-Ups', 'Plank Shoulder Taps', 'Hollow Body Hold', 'Copenhagen Plank', 'Bear Crawl', 'Mountain Climbers', 'Renegade Row',
  'Band-Assisted Pull-Up', 'Suspension Single-Arm Row', 'Suspension Chest Press', 'Suspension Triceps Extension', 'Suspension Kneeling Rollout', 'Suspension Knee Tuck'])
/** A pull-up is the whole body on the arms: a machine or a row first, for a beginner and a heavy novice. */
const PULL_UP = new Set(['Pull-Ups', 'Chin-Ups', 'Pull-Up Negatives', 'Band-Assisted Pull-Up'])

/** Every move a road may hold back for level or size, so his log can say he does it (plan-edit-context.ts readTrainingHistory). */
export const HELD_BACK_MOVES: readonly string[] = [...new Set([...PUSH_LADDER.slice(1), 'Push-Ups (Fists)', 'Plyo Push-Ups', ...HARD_PRESS, ...LUNGE, ...ONE_LEG, ...WHOLE_BODY, ...PULL_UP,
  'Barbell Squats', 'Barbell Bench Press', 'Barbell Rows', 'Romanian Deadlifts', 'Trap Bar Deadlift', 'Overhead Press', 'Push Press', 'Smith Machine Shoulder Press', 'Good Mornings'])]

/** Of those, the ones a rebuild takes out of a saved plan (exercise-plan.ts givesWayOnRebuild): their near-copies are read from his log too. */
export const GIVES_WAY_MOVES: readonly string[] = ['Chest Dips', 'Tricep Dips', 'Plyo Push-Ups', 'Overhead Press', 'Push Press', 'Smith Machine Shoulder Press', 'Good Mornings']

/** The one-rep press, as a share of body weight, behind about ten good push-ups, and behind about five good dips (CSCS). */
const PLYO_PRESS = 0.75, DIP_PRESS = 0.8
const UNASSISTED_DIPS: ReadonlySet<string> = new Set(['Chest Dips', 'Tricep Dips'])

/**
 * A MOVE HIS OWN PRESS SAYS IS OUT OF REACH, at any level (26 Dec 2026, the coaches' re-mark; CSCS). An explosive push-up needs a set of
 * plain ones: a trained woman's bench is put at 0.6 of her weight and one push-up costs 0.64, so she was to jump off a floor she
 * could not press away from. A dip is nearly the whole body on the arms: a machine or an assisted one comes first, and the
 * full one from the third block at the strength the plan expects by then.
 */
export function pastHisPress(p: Prof, ex: { name: string; parent?: string | null }, blockIndex = 0): boolean {
  const names = [ex.name, ex.parent ?? '']
  if (names.includes('Plyo Push-Ups')) return estimatedMaxOfBodyweight('bench', p) < PLYO_PRESS
  // (And past a BMI of 35 the strength table is no proof: 140 kg on two bent arms, where a floor press or a machine trains the same chest.
  // 28 Dec 2026, the lead's CSCS rule, as the pull-up and the explosive push-up already hold. A dip he has logged is his to keep.)
  if (names.some(n => UNASSISTED_DIPS.has(n)) && (bmi(p) ?? 0) >= 35) return true
  return names.some(n => UNASSISTED_DIPS.has(n)) && estimatedMaxOfBodyweight('bench', p) * (blockIndex >= 2 ? 1 + printedBackstopShare(p) : 1) < DIP_PRESS
}

/** Is this move too hard for this person in this block (0 = the first)? */
export function tooHardYet(p: Prof, ex: { name: string; parent?: string | null }, blockIndex = 0): boolean {
  // A MOVE HE HAS LOGGED IS NOT TOO HARD FOR HIM, whatever his size or level.
  if (proven(p, ex.name)) return false
  if (ex.name === 'Push-Ups (Fists)' && fistRung(p, blockIndex) < 3) return true
  if (ex.name === 'Incline Push-Ups (Fists)' && fistRung(p, blockIndex) < 1) return true
  const start = firstBlockStart(p)
  // THE EXPLOSIVE PUSH-UP is past every rung of the ladder, and a landing on the hands for someone heavy.
  if (ex.name === 'Plyo Push-Ups' && (start || (bmi(p) ?? 0) >= 35)) return true
  if (pastHisPress(p, ex, blockIndex)) return true
  if (!start) return false
  const is = (s: ReadonlySet<string>) => s.has(ex.name) || (!!ex.parent && s.has(ex.parent))
  const rung = (PUSH_LADDER as readonly string[]).indexOf(ex.name)
  // (A 'learning' starter has the knee push-up beside the incline one from the start, so a chest day has two to use; the
  // floor waits for its block.)
  if (rung > Math.max(pushRung(p, blockIndex)!, start === 'learning' ? 2 : 0)) return true
  if (is(HARD_PRESS)) return true
  // (A novice under a BMI of 35 meets the lowering half of a pull-up in the third block, as on the leg moves below.)
  if (is(PULL_UP)) return blockIndex < 2 || knownLevelOf(p) !== 'novice' || (bmi(p) ?? 0) >= 35
  if (is(ONE_LEG)) return start === 'supported' || blockIndex < 1
  if (is(LUNGE)) return blockIndex < (start === 'supported' ? 2 : 1)
  return start === 'supported' && (is(WHOLE_BODY) || isImpactMove(ex))
}

/**
 * THE VERSIONS THIS RULE BROUGHT TO THE CATALOGUE. The plan never picks one for its own sake: it plans the week from the moves
 * there always were, and one of these stands in where the person cannot do the move yet (exercise-plan.ts).
 */
export const DAY_ONE_VERSIONS: ReadonlySet<string> = new Set(['Wall Push-Ups', ...FIST_LADDER, RAISED_PIKE, LAST_PUSH])

/** Is this a push-up the ladder decides for this person (any rung, or one harder than the floor)? */
export function onPushLadder(p: Prof, name: string): boolean {
  return firstBlockStart(p) != null && ((PUSH_LADDER as readonly string[]).includes(name) || FLOOR_AND_HARDER.has(name)) && !(FLOOR_AND_HARDER.has(name) && proven(p, name))
}
const FLOOR_AND_HARDER = new Set(['Decline Push-Ups', 'Deficit Push-Ups', 'Archer Push-Ups', 'Wide Push-Ups', 'Close-Grip Push-Ups', 'Plyo Push-Ups'])

/**
 * THE RUNGS TO TRY FOR A PUSH-UP SLOT, best first: this block's own, then for a day's second push-up the nearest one he can do,
 * then the nearest above it. Null off the ladder.
 */
export function pushRungOrder(p: Prof, name: string, blockIndex: number): string[] | null {
  if (!onPushLadder(p, name)) return null
  const rung = pushRung(p, blockIndex)!
  const cost = (i: number) => (i === rung ? 0 : Math.abs(i - rung) + (tooHardYet(p, { name: PUSH_LADDER[i] }, blockIndex) ? 2 : 0) + (i === 0 ? 3 : 0) + (i > rung ? 0.5 : 0))
  return PUSH_LADDER.map((n, i) => ({ n, c: cost(i) })).sort((a, b) => a.c - b.c).map(x => x.n)
}
/** Did a push-up slot move up a rung? */
export function isStepUpLadder(now: string, was: string): boolean {
  return [PUSH_LADDER, FIST_LADDER].some(l => { const a = (l as readonly string[]).lastIndexOf(now), b = (l as readonly string[]).lastIndexOf(was); return b >= 0 && a > b })
}

/** Is this push-up version below what this person does by now (a wall push-up for a trained lifter)? */
export function tooEasyNow(p: Prof, name: string, blockIndex = 0): boolean {
  const rung = pushRung(p, blockIndex)
  const i = (PUSH_LADDER as readonly string[]).indexOf(name)
  // (The version before stays, for a day that holds two; the wall goes as soon as he is past it.)
  if (i >= 0) return i === 0 ? rung !== 0 : rung != null && i < rung - 1
  if (name === RAISED_PIKE) return rung == null
  const fist = (FIST_LADDER as readonly string[]).lastIndexOf(name)
  return fist >= 0 && fist < fistRung(p, blockIndex)
}

/** The push-up a slot holds in this block, for one that started on a ladder: the block's own rung. Null off the ladders. */
export function pushUpForBlock(p: Prof, name: string, blockIndex: number): string | null {
  if ((FIST_LADDER as readonly string[]).includes(name)) return FIST_LADDER[fistRung(p, blockIndex)]
  const rung = pushRung(p, blockIndex)
  return rung != null && (PUSH_LADDER as readonly string[]).includes(name) ? PUSH_LADDER[rung] : null
}

/**
 * THE REPS A LADDER MOVE IS DONE FOR (25 Dec 2026, the lead's CSCS decision), or null for any other move or person. The
 * block's own rep scheme put a new, harder version and the plan's highest reps in the same week (knee push-ups 10-12, then
 * floor push-ups 12-14), and dropped the reps on a rung that had not moved. So: a version new this block starts at the
 * bottom of its range (six for the floor, which asks about a third more than the knees; eight for the others; ten in the
 * first block, on the version chosen because he can do it), climbs two reps a loading week, and a version kept into the
 * next block starts two above where it started. A lighter week takes the block's first range. Never past 20.
 */
export function ladderReps(p: Prof, name: string, blockIndex: number, weekInBlock: number, isDeload = false): string | null {
  // LOWERING ONLY IS DONE FOR A FEW SLOW REPS (CSCS): the weight-lowering half is loaded past what they can lift, so the plan's
  // 13-15 of them was neither possible nor useful. Three to five, one more a week; six where a health tick sets the floor.
  if (name === 'Pull-Up Negatives') {
    const low = Math.max(3, healthRepFloor(p)) + (isDeload ? 0 : Math.max(0, Math.min(2, weekInBlock - 1)))
    return `${low}-${low + 2}`
  }
  const at = (b: number) => (name === RAISED_PIKE ? (firstBlockStart(p) ? RAISED_PIKE : null) : pushUpForBlock(p, name, b))
  const rung = pushRung(p, blockIndex), here = (PUSH_LADDER as readonly string[]).indexOf(name)
  if (at(blockIndex) !== name) {
    // A second push that day: the version above his rung starts low, the one below it carries on high.
    if (rung == null || here < 0) return null
    const low = Math.max(healthRepFloor(p), here < rung ? 12 : 6) + (isDeload ? 0 : 2 * Math.max(0, Math.min(2, weekInBlock - 1)))
    return `${low}-${low + 2}`
  }
  let since = blockIndex
  while (since > 0 && at(since - 1) === name) since--
  const floor = name === 'Push-Ups' || name === 'Push-Ups (Fists)'
  // Never under the reps a health tick or pregnancy sets for every lift (8 while pregnant).
  const start = Math.max(healthRepFloor(p), since === 0 ? (name === RAISED_PIKE || floor ? 8 : 10) : floor ? 6 : 8)
  // (The floor push-up stops at 12-14: past that the log and a harder version decide, never the calendar.)
  const low = Math.min(floor ? 12 : 18, start + 2 * (blockIndex - since) + (isDeload ? 0 : 2 * Math.max(0, Math.min(2, weekInBlock - 1))))
  return `${low}-${low + 2}`
}

/** "Why this exercise" for a rung new this plan, and for the bar coming back (exercise-plan.ts rotation). */
export function ladderNote(now: string, was: string): string {
  return `${now}: a step up from ${was}, with more of your weight on your arms. The reps start low and build from there.`
}
export function barBackNote(now: string, was: string): string {
  return `${now} from this block: you've built up with ${was}, and the bar on its own weighs 20 kg. Keep the reps smooth.`
}
