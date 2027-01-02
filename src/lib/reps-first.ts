// ---------------------------------------------------------------------------
// REPS FIRST ON A SMALL LOAD: THE NUMBER THE CARD PROMISES, AND THE RANGE IT CLIMBS (22 Dec 2026; docs/plans/weights-that-
// rise.md; the lead's decision, CSCS; the sizes mine). Where the implement's smallest step is a big share of the weight
// (smallLoadStepShare), reps carry the progress and the card says "17 on every set, then up". That number used to be
// worked out again each week from a printed range that climbs two reps a week, so it was almost never reached: 6 of 55
// kept inside a block, measured. Now it is a function of the weight, the step and the range the lift OPENED this weight
// at, so it stays where it was put.
//
// The size: THE TOP OF HIS RANGE, or the reps that leave him EIGHT at the next weight with two in reserve, where that is more. FIFTEEN IS THE MOST
// (2 Jan 2027, the lead's CSCS decision; it was 20). Where fifteen does not buy eight he takes the step at the reps he can really do there (repsAfterStep), six at the
// least, and builds them back. Where even that is out of reach the weight waits, and the line says so. (It also asked two reps past
// every top, stopped three past it, and let a step land at five or six by kind of lift: three sizes for one question, gone 2 Jan 2027.)
// Pure and import-free.
// ---------------------------------------------------------------------------

export const REPS_FIRST_CEILING = 20
/** The most reps that are ever asked for before a weight goes up, and how far past the printed top that may be. */
const STEP_BY_REPS = 15
/** What an ordinary step leaves him, and the fewest a big one may (six to ten for a block, then back to his range). */
export const FEWEST_AFTER_STEP = 8, FEWEST_EVER = 6
/** A row is never wider than this: 10-15, not 6-15. */
const ROW_WIDTH = 5
export const windowTo = (low: number, top: number): [number, number] => [Math.max(low, top - ROW_WIDTH), top]

/** Reps on every set that earn one step of `stepKg` at `kg`, for a lift that opened at `[low, high]`. */
export function repsFirstTarget(kg: number, stepKg: number, [low, high]: readonly [number, number]): number {
  // (One number and not a range is a fast lift's dose: it is never built on.)
  if (low === high) return high
  // What he does now to do that much there, two in reserve both times (repsAfterStep, turned round).
  const then = Math.min(FEWEST_AFTER_STEP, low)
  const forTheStep = kg > 0 ? Math.ceil(30 * ((1 + (then + 1.5) / 30) * (1 + stepKg / kg) - 1) - 2 - 1e-9) : high
  return Math.max(high, Math.min(STEP_BY_REPS, forTheStep))
}

/** Reps he can do at `toKg` with two in reserve, off `reps` at `kg` with `reserve` left (Epley). */
export function repsAfterStep(kg: number, reps: number, reserve: number, toKg: number): number {
  return Math.round(30 * (((1 + (reps + reserve) / 30) * kg) / toKg - 1) - 2)
}

/** What the sessions on a lift come to, read in order: the weight, the range it is held to there, and the number. */
export interface Climb {
  kg: number
  /** The range the lift opened this weight at. */
  opening: [number, number]
  target: number
  /** The best lowest set at this weight since the last session that was Hard or short: at the number, the step is earned. */
  best: number
  /** What he showed there: his lowest set, and the reps he had left. */
  showed?: { reps: number; reserve: number }
  /** Sessions in a row at the number. */
  topped?: number
  /** ...and called too easy each time. */
  easies?: number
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
  // Up a step, the bottom of his range is what he can really do there, where that is under the block's.
  const manages = was?.showed && was.kg < kg ? repsAfterStep(was.kg, was.showed.reps, was.showed.reserve, kg) : Infinity
  const opening: [number, number] = range[0] > manages ? [Math.min(range[0], Math.max(FEWEST_EVER, manages)), range[1]] : range
  return { kg, opening, target: repsFirstTarget(kg, stepKg, opening), best: 0 }
}

/**
 * The row's range while the weight holds: THE SAME ONE EVERY WEEK, from the bottom he opened at to the number. Where that is wider than a row may be (8 to 15 on the way to a big step),
 * it is the lower half until every set is in the upper one. (It had climbed two reps past last time's lowest set each week, so no two weeks read alike.)
 */
export function repsFirstRow([low, high]: readonly [number, number], target: number, reached: number): [number, number] {
  return target - low <= ROW_WIDTH ? [low, target] : reached >= target - ROW_WIDTH ? [target - ROW_WIDTH, target] : windowTo(low, Math.min(high, low + ROW_WIDTH))
}

/**
 * AFTER TOO HARD, OR A SESSION SHORT OF ITS RANGE OR ITS SETS, THE ROW ASKS FOR WHAT HE GOT: his lowest set, inside the
 * range, never more. The number that moves the weight stands in the line as the goal; the box does not ask for it.
 */
export function heldRow([low, high]: readonly [number, number], reached: number): [number, number] {
  return windowTo(low, Math.max(low, Math.min(high, reached)))
}

/**
 * AT THE HEAVIEST THE KIT HAS, the weight cannot answer more reps, so the reps carry on from the lowest set he got last
 * time, by one, from the range his block opened at, up to 20 (or the plan's own top where that is higher). `top` is that
 * one more, or, after Too hard or a short session, what he got.
 */
export function kitCeilingRow([low, high]: readonly [number, number], top: number): [number, number] {
  const to = Math.max(low, Math.min(Math.max(REPS_FIRST_CEILING, high), top))
  return windowTo(low, to)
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
