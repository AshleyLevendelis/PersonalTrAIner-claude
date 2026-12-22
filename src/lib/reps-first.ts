// ---------------------------------------------------------------------------
// REPS FIRST ON A SMALL LOAD: THE NUMBER THE CARD PROMISES, AND THE RANGE IT CLIMBS (22 Dec 2026; docs/plans/weights-that-
// rise.md; the lead's decision, CSCS; the sizes mine). Where the implement's smallest step is a big share of the weight
// (smallLoadStepShare), reps carry the progress and the card says "17 on every set, then up". That number used to be
// worked out again each week from a printed range that climbs two reps a week, so it was almost never reached: 6 of 55
// kept inside a block, measured. Now it is a function of the weight, the step and the range the lift OPENED this weight
// at, so it stays where it was put.
//
// The size: the usual two reps past the top, or more where the step is bigger. After the step he should still manage
// within two reps of the bottom at the same effort (Epley), so a 5 kg cable raise with a 2.5 kg pin goes on to 20 and a
// 20 kg dumbbell to 14. Never past 20: beyond that more reps train endurance (the ceiling every loaded lift here keeps).
// Pure and import-free.
// ---------------------------------------------------------------------------

export const REPS_FIRST_CEILING = 20
/** Reps under the bottom of the range the first session after the step may start at. */
const AFTER_STEP_SLACK = 2
/** How far today's aim is past last time's lowest set, on the way to the number. */
const AIM_AHEAD = 2

/** Reps on every set that earn one step of `stepKg` at `kg`, for a lift that opened at `[low, high]`. */
export function repsFirstTarget(kg: number, stepKg: number, [low, high]: readonly [number, number]): number {
  const usual = high + 2
  const forTheStep = kg > 0 ? Math.ceil(30 * ((1 + (low - AFTER_STEP_SLACK) / 30) * (1 + stepKg / kg) - 1) - 1e-9) : usual
  return Math.min(Math.max(REPS_FIRST_CEILING, high), Math.max(usual, forTheStep))
}

/** What the sessions on a lift come to, read in order: the weight, the range it is held to there, and the number. */
export interface Climb {
  kg: number
  /** The range the lift opened this weight at. */
  opening: [number, number]
  target: number
  /** The best lowest set at this weight since the last session that was Hard or short: at the number, the step is earned. */
  best: number
}
export const lowerOf = (a: [number, number], b: [number, number]): [number, number] => (b[0] < a[0] ? b : a)

/**
 * He comes to a weight whose block asks for `range`: the range he is held to there, and the number that leaves it.
 * `named`: what this weight was given the last time he was on it (a try at the next weight that came back down, or the same
 * lift on his other day). A number once named at a weight never rises there: 17 on every set, a try at 16 kg, and back at
 * 14 kg it had said 20.
 */
export function openAt(was: Climb | null, kg: number, range: [number, number], stepKg: number, named?: Climb): Climb {
  const at = freshAt(was, kg, range, stepKg)
  if (!named) return at
  const opening = lowerOf(at.opening, named.opening)
  return { ...at, opening, target: Math.min(at.target, named.target) }
}
function freshAt(was: Climb | null, kg: number, range: [number, number], stepKg: number): Climb {
  if (was && was.kg === kg) {
    // The same weight in a new block: a lower range counts, a higher one never moves the number away.
    const opening = lowerOf(was.opening, range)
    return { ...was, opening, target: Math.min(was.target, repsFirstTarget(kg, stepKg, range)) }
  }
  // Up a step: the block's own range where he can still manage near its bottom, else the range he came from (a step earned
  // at 12 reps cannot open a block that asks for 15).
  const manages = was && was.kg < kg ? 30 * (((1 + was.target / 30) * was.kg) / kg - 1) : Infinity
  const opening = was && range[0] > manages + AFTER_STEP_SLACK ? lowerOf(was.opening, range) : range
  return { kg, opening, target: repsFirstTarget(kg, stepKg, opening), best: 0 }
}

/** The row's range while the weight holds: the opening bottom, up to today's aim. */
export function repsFirstRow([low, high]: readonly [number, number], target: number, reached: number): [number, number] {
  return [low, Math.max(low, Math.min(target, Math.max(high, reached + AIM_AHEAD)))]
}

/** The row's range on the first session after the step: reps back at the bottom. */
export function afterStepRow([low, high]: readonly [number, number]): [number, number] {
  return [low, Math.min(high, low + AIM_AHEAD)]
}

/**
 * AFTER TOO HARD, OR A SESSION SHORT OF ITS RANGE OR ITS SETS, THE ROW ASKS FOR WHAT HE GOT: his lowest set, inside the
 * range, never more. The number that moves the weight stands in the line as the goal; the box does not ask for it.
 */
export function heldRow([low, high]: readonly [number, number], reached: number): [number, number] {
  return [low, Math.max(low, Math.min(high, reached))]
}

/**
 * AT THE HEAVIEST THE KIT HAS, the weight cannot answer more reps, so the reps carry on from the lowest set he got last
 * time, by one, from the range his block opened at, up to 20 (or the plan's own top where that is higher). `top` is that
 * one more, or, after Too hard or a short session, what he got.
 */
export function kitCeilingRow([low, high]: readonly [number, number], top: number): [number, number] {
  const to = Math.max(low, Math.min(Math.max(REPS_FIRST_CEILING, high), top))
  return [Math.max(low, to - (high - low)), to]
}

/** FAR SHORT OF THE RANGE: three or more reps under its bottom, or half of it or fewer. The weight is not his today. */
function farShort(reps: number, low: number): boolean {
  return reps <= low - 3 || reps <= low / 2
}

/**
 * A SESSION SAYS THE WEIGHT IS TOO HEAVY where half his sets at it or more were far short: 1 rep of an 8-10, or 8 and then
 * three 3s of a 6-8. A last set that gave out after good ones is a hard day. One rule for a bar, a belt and the first
 * session after a deload.
 */
export function outOfReach(reps: readonly number[], low: number): boolean {
  return reps.length > 0 && 2 * reps.filter(r => farShort(r, low)).length >= reps.length
}

/**
 * IS ONE STEP DOWN THE RIGHT SIZE? Far short of the range it always is, however big the step (4 kg curls for 8-10, done
 * for one: 2 kg). A NEAR miss is checked: the weight that fits the reps he got (his lowest set, said at the bottom of the
 * range) must be nearer the lighter weight than this one. 8 reps on a 10-15 at 5 kg fits 4.8 kg: half is no answer.
 */
export function stepDownFits(kg: number, stepKg: number, lowestReps: number, low: number): boolean {
  if (!(kg > 0) || !(stepKg > 0)) return false
  if (farShort(lowestReps, low)) return true
  const fits = (kg * (1 + lowestReps / 30)) / (1 + low / 30)
  return fits <= kg - stepKg / 2
}
