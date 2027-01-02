// ---------------------------------------------------------------------------
// REPS FIRST ON A SMALL LOAD: THE NUMBER THE CARD PROMISES, AND THE RANGE IT CLIMBS (22 Dec 2026; docs/plans/weights-that-
// rise.md; the lead's decision, CSCS; the sizes mine). Where the implement's smallest step is a big share of the weight
// (smallLoadStepShare), reps carry the progress and the card says "17 on every set, then up". That number used to be
// worked out again each week from a printed range that climbs two reps a week, so it was almost never reached: 6 of 55
// kept inside a block, measured. Now it is a function of the weight, the step and the range the lift OPENED this weight
// at, so it stays where it was put.
//
// The size: THE TOP OF HIS RANGE, or the reps that leave him EIGHT at the next weight with two in reserve, where that is more: small work is not
// trained under eight (2 Jan 2027, the coach's page, after a second blind mark: "3 x 6" on a curl, a rear delt, a 69-year-old's press). Twenty is the most. Where
// twenty does not buy the step the weight waits, and the line says so.
//
// THE ROW IS A RANGE A COACH WOULD WRITE, NEVER A NUMBER OF ITS OWN: the lift's own range; 8-12 for as long as it takes after a big step; or, with the top done on
// every set and the next weight still too far, the next ordinary range up, 12-15 and then 15-20. (It had shown 3 x 6, 3 x 13, 3 x 7-12 and 3 x 14-15: what he got, what he opened at, what was left.)
// TWO SHAPES (3 Jan 2027, the lead's decision after a third blind mark: "a 20-rep overhead press to avoid a 2 kg jump"). A SMALL lift climbs as above. A lift of MORE
// THAN ONE JOINT never goes past fifteen: it takes the step for six or more, comes back at 6-10, and where even fifteen does not buy it (or the kit has nothing
// heavier) the same weight is done with a pause, which is the harder version everybody has (progression-engine.ts readClimb).
// Pure and import-free.
// ---------------------------------------------------------------------------

export const REPS_FIRST_CEILING = 20
/** What a step leaves him with two in reserve, and the fewest it ever may: seven with two in hand is eight with one. */
const FEWEST_AFTER_STEP = 8
export const FEWEST_EVER = 7
/** `most`: reps on every set, at most. `aimed` and `least`: what a step leaves with two in reserve, and the fewest it may. `after`: the range after a step that lands under the bottom of his own, until its top is on every set. */
export interface RepShape { most: number; aimed: number; least: number; after: readonly [number, number] }
export const SMALL_SHAPE: RepShape = { most: REPS_FIRST_CEILING, aimed: FEWEST_AFTER_STEP, least: FEWEST_EVER, after: [8, 12] }
/** More than one joint: fifteen at most, and six at the next weight is enough. */
export const BIG_SHAPE: RepShape = { most: 15, aimed: 6, least: 6, after: [6, 10] }
/** ...and for anybody whose sets are never under eight (a beginner, a pregnancy, a health tick, a joint on the list, anything not read). */
export const BIG_SHAPE_HELD: RepShape = { most: 15, aimed: 8, least: 7, after: [8, 12] }
/** The ranges past a lift's own. */
const NEXT_RANGES: readonly [number, number][] = [[8, 12], [12, 15], [15, REPS_FIRST_CEILING]]

/**
 * WHAT HE REACHED ON EVERY SET: the lowest, or with the last set a rep short, the others' (the last is the tired one, and waiting for it had held a bench for a month).
 * `strict`, the lowest whatever it is, for somebody held to one step at a time (catchUpBarred).
 */
export const reachOf = (reps: readonly number[], strict: boolean): number =>
  strict || reps.length < 2 ? Math.min(...reps) : Math.min(...reps.slice(0, -1), reps[reps.length - 1] + 1)

/** Reps on every set that earn one step of `stepKg` at `kg`, for a lift that opened at `[low, high]`. */
export function repsFirstTarget(kg: number, stepKg: number, [low, high]: readonly [number, number], shape: RepShape = SMALL_SHAPE): number {
  // (One number and not a range is a fast lift's dose: it is never built on.)
  if (low === high) return high
  // What he does now to do that much there, two in reserve both times (repsAfterStep, turned round).
  const then = Math.min(shape.aimed, low)
  const forTheStep = kg > 0 ? Math.ceil(30 * ((1 + (then + 1.5) / 30) * (1 + stepKg / kg) - 1) - 2 - 1e-9) : high
  return Math.max(high, Math.min(shape.most, forTheStep))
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
  /** The weight could not go up off the most reps, so it is done with a pause from here on. */
  paused?: true
}
export const lowerOf = (a: [number, number], b: [number, number]): [number, number] => (b[0] < a[0] ? b : a)

/**
 * He comes to a weight whose block asks for `range`: the range he is held to there, and the number that leaves it.
 * `named`: what this weight was given the last time he was on it (a try at the next weight that came back down, or the same
 * lift on his other day). A number once named at a weight never rises there: 17 on every set, a try at 16 kg, and back at
 * 14 kg it had said 20.
 */
export function openAt(was: Climb | null, kg: number, range: [number, number], stepKg: number, named?: Climb, shape: RepShape = SMALL_SHAPE): Climb {
  // (The harder way keeps its own range and number for as long as the weight stands.)
  if (was?.paused && was.kg === kg) return was
  if (named?.paused) return named
  const at = freshAt(was, kg, range, stepKg, shape)
  if (!named) return at
  return { ...at, opening: was?.kg === kg ? at.opening : lowerOf(at.opening, named.opening), target: Math.min(at.target, named.target) }
}
function freshAt(was: Climb | null, kg: number, range: [number, number], stepKg: number, shape: RepShape): Climb {
  const target = repsFirstTarget(kg, stepKg, range, shape)
  if (was && was.kg === kg) {
    // The same weight in a new block: a lower range counts, a higher one never moves the number away. (The range of a big step has done its work once its top is on every set.)
    const done = was.opening[0] < range[0] && was.opening[1] < range[1] && was.best >= was.opening[1]
    return { ...was, opening: done ? range : lowerOf(was.opening, range), target: Math.min(was.target, target) }
  }
  // Up a step that lands under his range: 8-12 until he is through it.
  const manages = was?.showed && was.kg < kg ? repsAfterStep(was.kg, was.showed.reps, was.showed.reserve, kg) : Infinity
  return { kg, opening: manages < range[0] && range[0] > shape.after[0] ? [...shape.after] : range, target, best: 0 }
}

/** The row while the weight holds: the range, or once every set has reached its top and the number is past it, the next ordinary range up. The number itself is in the line under it. */
export function repsFirstRow([low, high]: readonly [number, number], target: number, reached: number, shape: RepShape = SMALL_SHAPE): [number, number] {
  if (target <= high || reached < high) return [low, high]
  const next = NEXT_RANGES.filter(r => r[1] <= shape.most)
  return [...(next.find(r => r[1] > reached) ?? next[next.length - 1])]
}

/** AT THE HEAVIEST THE KIT HAS the weight cannot answer more reps, so they carry on past the top, to 20 (or the plan's own top). One number and not a range is a fast lift's dose, and stays. */
export const kitCeilingRow = (range: readonly [number, number], reached: number, shape: RepShape = SMALL_SHAPE): [number, number] =>
  range[0] === range[1] ? [range[0], range[1]] : repsFirstRow(range, Math.max(shape.most, range[1]), reached, shape)

/** What a pause is worth: about a tenth of the weight (CSCS: two seconds still at the hard end takes the bounce out). */
export const PAUSE_IS_WORTH = 1.1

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
