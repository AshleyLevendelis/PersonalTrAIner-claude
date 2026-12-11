// ---------------------------------------------------------------------------
// MEAL ROTATION — which of the week's days is today, and one answer for every
// surface that asks.
// ---------------------------------------------------------------------------
// assembleDay is pure and stores nothing, so the app has no record of which
// meals it showed yesterday. Without one, `recentNames` is always empty and
// the day-to-day variety preference has nothing to act on — every surface
// re-derives the same single best day, for ever.
//
// TWO WAYS TO GIVE IT A YESTERDAY, and the choice matters:
//
//   - what the user LOGGED. Honest, but somebody who does not log gets no
//     variety at all, and that is most people in their first weeks.
//   - the DATE. A fixed-length rotation walked from a clean history. Needs no
//     storage, works from day one, and is deterministic.
//
// The date won. `buildRotation` walks ROTATION_DAYS days once and keeps the
// history that preceded each one; today is `epochDay % ROTATION_DAYS`.
//
// PARITY HERE IS BY CONSTRUCTION, NOT BY INSPECTION. The Nutrition tab and the
// shopping list read the SAME rotation object rather than each deriving their
// own days, so the list cannot shop for a week the tab will not show. That was
// not a hypothetical: before this existed both surfaces independently derived
// one repeated day, and the "varied week" the shopping list was documented as
// building had a measured 1.11 distinct days out of 7.
//
// NOTHING HERE READS THE MACHINE CLOCK. The date arrives as the app's own
// `YYYY-MM-DD` string (dev-clock's getSessionDateContext, which the browser
// harness overrides), and the day number is pure UTC calendar arithmetic on
// its three components — never a local-midnight subtraction, so the DST bug
// fixed on 15 Sep 2026 cannot come back through this door.
// ---------------------------------------------------------------------------

import { oilyFishGrams, OILY_FISH_PORTION_G, OILY_FISH_PORTIONS_PER_WEEK } from './pregnancy-food'
import { assembleDay, computeSlotBudgets, dayVerdict, VARIETY_MEMORY_DAYS, type AssembledDay, type PoolOption } from './meal-generation'
import { newFromDate, isPinOnly, isAfterEaten } from './meal-new-from'
import type { Macros100g } from './food-db'
import { scaleToTarget, meetsProteinFloor } from './portion-scaler'
import { costStoredMeal } from './meal-costing'
import { USER_REQUESTED_TAG, type MealSlotName } from './meal-store'
import { holdAroundPins } from './hold-around-pins'
import { resizeDish, AROUND_EATEN_MIN } from './day-as-shown'
import { isEatingOut } from './eating-out'
import { menuFor } from './meal-menu'
import type { MacroTargets } from './types'
import { sameDish, resizedCopyBase, editedFrom, RESIZED_COPY_SUFFIX } from './meal-dish-identity'
import { assumedMealsOn, isCookedElsewhere, weekdayOfRotationIndex, hasMealsElsewhere, type MealsElsewhere } from './meals-elsewhere'

/**
 * How many days the rotation runs before it comes round again. Seven because
 * the week is the unit the shopping list already works in, and because the
 * pools are not deep enough to fill more: with five options a slot, a measured
 * ~4 of these 7 days come out genuinely different, so a longer cycle would
 * only add repeats.
 */
export const ROTATION_DAYS = 7

/**
 * How many days of history the rotation keeps per slot. Since 28 Sep 2026 this
 * is the whole of VARIETY_MEMORY_DAYS rather than the three days a repeat
 * counts as "recent" (VARIETY_REST_DAYS): the ranking now prefers the meal
 * that has rested LONGEST, which needs the rest of the week to see.
 */
export const RECENT_WINDOW = VARIETY_MEMORY_DAYS

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * Days since the epoch for a `YYYY-MM-DD` string.
 *
 * UTC BY CONSTRUCTION. Date.UTC on the parsed components cannot be moved by a
 * daylight-saving step, where `new Date(str).getTime() / 86400000` can: on the
 * clock-change day one local day is 23 or 25 hours long, and the fixed divisor
 * lands either side of the boundary depending on the hour. Consecutive
 * calendar dates must always be consecutive numbers here or the rotation skips
 * or repeats a day twice a year.
 *
 * An unparseable date returns 0, which puts it at rotation day 0 rather than
 * producing NaN and a blank screen.
 */
export function epochDay(date: string): number {
  const m = DATE_PATTERN.exec(date)
  if (!m) return 0
  return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000)
}

/**
 * `date` plus `n` calendar days, as `YYYY-MM-DD`. The same UTC-on-components
 * arithmetic as epochDay, so a daylight-saving change can neither skip nor
 * repeat a day. An unparseable date is returned unchanged rather than as NaN.
 */
export function addDays(date: string, n: number): string {
  if (!DATE_PATTERN.test(date)) return date
  const d = new Date((epochDay(date) + n) * 86_400_000)
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

/** `count` consecutive dates starting at `from`, inclusive — the strip's days and a list's horizon. */
export function datesFrom(from: string, count: number): string[] {
  return Array.from({ length: Math.max(0, count) }, (_, i) => addDays(from, i))
}

/**
 * The pool as it stands on `date`: every option whose first day has come, and never one made for one day.
 * Returns THE SAME OBJECT when nothing is held back — the rotation's
 * same-inputs shortcut, and every memo keyed on the pools, depend on that.
 */
export function poolsServedOn(
  pools: Partial<Record<MealSlotName, PoolOption[]>>,
  date: string,
): Partial<Record<MealSlotName, PoolOption[]>> {
  // A meal made for one day is never searched for: only the pick that names it serves it (isPinOnly).
  const held = (o: PoolOption) => { if (isPinOnly(o)) return true; const from = newFromDate(o); return from !== null && from > date }
  if (!Object.values(pools).some(opts => opts?.some(held))) return pools
  const out: Partial<Record<MealSlotName, PoolOption[]>> = {}
  for (const [slot, opts] of Object.entries(pools) as [MealSlotName, PoolOption[] | undefined][]) {
    if (opts) out[slot] = opts.filter(o => !held(o))
  }
  return out
}

/**
 * The user's picks for one date (slot -> meal name) as the options assembly
 * pins. A pick naming a meal no longer in the pool simply does not pin — the
 * rule App has always applied to today's picks, now shared so the strip's
 * upcoming days and the shopping list apply exactly the same one.
 */
export function pinsFromPicks(
  picks: Partial<Record<MealSlotName, string>> | undefined,
  pools: Partial<Record<MealSlotName, PoolOption[]>>,
): Partial<Record<MealSlotName, PoolOption>> {
  const out: Partial<Record<MealSlotName, PoolOption>> = {}
  for (const [slot, name] of Object.entries(picks ?? {}) as [MealSlotName, string][]) {
    const pick = pools[slot]?.find(o => o.name === name)
    if (pick) out[slot] = pick
  }
  return out
}

/** Which day of the rotation a date falls on. Always in [0, ROTATION_DAYS). */
export function rotationIndexFor(date: string): number {
  const d = epochDay(date) % ROTATION_DAYS
  return d < 0 ? d + ROTATION_DAYS : d
}

export interface Rotation {
  /** The rotation's days in order, assembled with no pins. */
  days: AssembledDay[]
  /**
   * The names to treat as recently eaten when assembling rotation day
   * `index` — the meals the preceding RECENT_WINDOW days of the rotation
   * chose. Exposed so a caller that needs to re-assemble a day with extra
   * inputs (today's pinned meals) gets the same day back rather than a
   * different one.
   */
  historyFor(index: number): Partial<Record<MealSlotName, string[]>>
  /**
   * The exact inputs this rotation was assembled from, so a caller asking for
   * a day with THE SAME inputs gets the day already worked out (see
   * assembleRotationDay). Compared by identity, never by value.
   */
  builtFrom: { pools: Partial<Record<MealSlotName, PoolOption[]>>; targets: MacroTargets; softLikedFoods: string[]; shape: MealShape }
  /**
   * The slots this day serves as leftovers from the day before — empty on most
   * days, and always empty when batch cooking is off or at the rotation's
   * seam. Returned as a pin map so a caller re-assembling one day gets the
   * same answer the rotation already reached.
   */
  leftoverFor(index: number): Partial<Record<MealSlotName, PoolOption>>
  /** The pools rotation day `index` chose from: the built pools, or (pregnant) those with too much oily fish left out. */
  poolsFor(index: number): Partial<Record<MealSlotName, PoolOption[]>>
  /**
   * The meals cooked for him elsewhere on this day (meals-elsewhere.ts): assumed meals, as a pin map, empty on most
   * profiles. Kept apart from the leftovers because the two are told apart everywhere a day is re-assembled: a
   * leftover is re-made from the dinner actually served, a meal cooked elsewhere never is.
   */
  elsewhereFor(index: number): Partial<Record<MealSlotName, PoolOption>>
}

function extendHistory(
  history: Partial<Record<MealSlotName, string[]>>,
  chosen: Partial<Record<MealSlotName, PoolOption>>,
): Partial<Record<MealSlotName, string[]>> {
  const next: Partial<Record<MealSlotName, string[]>> = {}
  for (const [slot, names] of Object.entries(history) as [MealSlotName, string[]][]) next[slot] = names
  for (const [slot, option] of Object.entries(chosen) as [MealSlotName, PoolOption][]) {
    // A meal cooked for him elsewhere is not one of the plan's dishes: it takes no place in what was served lately.
    if (isCookedElsewhere(option)) continue
    next[slot] = [...(next[slot] ?? []), option.name].slice(-RECENT_WINDOW)
  }
  return next
}

/**
 * The history the cycle's LAST day is assembled with: the days before it, with the first day's dishes placed just
 * behind yesterday's, because the first day is the one served next. See buildRotation.
 */
function historyAcrossSeam(
  history: Partial<Record<MealSlotName, string[]>>,
  firstDay: Partial<Record<MealSlotName, PoolOption>>,
): Partial<Record<MealSlotName, string[]>> {
  const next: Partial<Record<MealSlotName, string[]>> = { ...history }
  for (const [slot, option] of Object.entries(firstDay) as [MealSlotName, PoolOption][]) {
    if (isCookedElsewhere(option)) continue
    const names = history[slot] ?? []
    // Still no more than the window every other day remembers: the oldest name makes room.
    next[slot] = [...names.slice(0, -1), option.name, ...names.slice(-1)].slice(-RECENT_WINDOW)
  }
  return next
}

/**
 * What the day after `date`'s cycle serves, for buildRotation's `nextFirstDay`: undefined when the same menu simply
 * comes round again (the cycle's own first day), otherwise the next menu's first day, which is assembled with no
 * history and no pins, exactly as buildRotation assembles its day 0. Every caller that builds a rotation for a date
 * passes this, so the screen's rotation and the strip's are the same days.
 */
export function firstDayAfter(
  pools: Partial<Record<MealSlotName, PoolOption[]>>,
  date: string,
  menu: Partial<Record<MealSlotName, PoolOption[]>>,
  targets: MacroTargets,
  softLikedFoods: string[] = [],
  /** The shape the rotation is built with: a first day holding a meal cooked elsewhere is assembled around it. */
  shape: MealShape = { skipBreakfast: undefined },
): Partial<Record<MealSlotName, PoolOption>> | undefined {
  const next = addDays(date, ROTATION_DAYS - rotationIndexFor(date))
  // THE POOL AS IT STOOD ON `date`, not as it will stand next week. A meal added later carries a first day, and every
  // day before it must be worked out from the pool as it was (28 Sep 2026, "keep today"): reading next week's pool
  // here would let a top-up move the Wednesday he has already shopped for. The cost is one handover, the first after
  // new meals start, where the next first day is guessed from the old pool; from the cycle after, it is exact again.
  const nextMenu = menuFor(poolsServedOn(pools, date), next, softLikedFoods)
  if (nextMenu === menu) return undefined
  return assembleDay(nextMenu, targets, {}, softLikedFoods, elsewhereByIndex(nextMenu, targets, shape)(0)).chosen
}

/**
 * The assumed meals of each rotation day (meals-elsewhere.ts), for buildRotation and for anything that must assemble
 * a day exactly as it does. Nothing cooked for him: every day is the same empty map, and no budget is worked out.
 */
function elsewhereByIndex(
  pools: Partial<Record<MealSlotName, PoolOption[]>>,
  targets: MacroTargets,
  shape: MealShape,
): (index: number) => Partial<Record<MealSlotName, PoolOption>> {
  if (!hasMealsElsewhere(shape.elsewhere)) return () => NO_PINS
  const budgets = computeSlotBudgets(targets, shape.mealsPerDay, shape.includeSnacks, shape.skipBreakfast)
  const planSlots = (Object.keys(pools) as MealSlotName[]).filter(s => (pools[s]?.length ?? 0) > 0)
  return index => assumedMealsOn(shape.elsewhere, weekdayOfRotationIndex(index), budgets, planSlots)
}
const NO_PINS: Partial<Record<MealSlotName, PoolOption>> = Object.freeze({})

/**
 * Only the pools of the meals this shape's day holds. The same object when nothing is dropped, because the week's
 * serving keys its cached rotations on the pool object.
 */
export function poolsForShape(
  pools: Partial<Record<MealSlotName, PoolOption[]>>,
  targets: MacroTargets,
  shape: MealShape,
): Partial<Record<MealSlotName, PoolOption[]>> {
  // Only what the profile SAYS: a shape that never said whether snacks are on keeps the snack (older profiles and saved
  // shapes leave it unset, and a snack pool was always served). An unset meal count reads as three, which drops nothing
  // a three-meal pool holds (a separate guard for it measured as doing nothing: a MISSED mutation, deleted).
  const active = new Set(Object.keys(computeSlotBudgets(targets, shape.mealsPerDay, shape.includeSnacks, shape.skipBreakfast)))
  if (shape.includeSnacks == null) active.add('snack')
  const keys = Object.keys(pools) as MealSlotName[]
  if (keys.every(k => active.has(k))) return pools
  return Object.fromEntries(keys.filter(k => active.has(k)).map(k => [k, pools[k]])) as Partial<Record<MealSlotName, PoolOption[]>>
}

const asMacros100g = (t: MacroTargets): Macros100g => ({
  kcal: t.calories, protein: t.protein, carbs: t.carbs, fat: t.fat,
})

/**
 * The parts of a profile that decide the SHAPE of a day's meals. One object
 * rather than three arguments because the Nutrition tab and the shopping list
 * must pass identical values or they build different weeks — the failure this
 * whole module exists to prevent, and one a long argument list invites.
 */
export interface MealShape {
  mealsPerDay?: number
  includeSnacks?: boolean
  /**
   * Breakfast skipped (Sal/Margaret, 14 Nov 2026): on two meals a day the day is lunch and dinner. Required (undefined
   * allowed) so every surface that builds a shape says, and the tab and the list cannot build two different days.
   */
  skipBreakfast: boolean | undefined
  /**
   * Cook once, eat twice. UNDEFINED READS AS ON: Ashley's ruling of 19 Sep
   * 2026 was "a setting, on by default", and every profile that predates the
   * column has no value stored.
   */
  batchCooking?: boolean
  /**
   * Meals cooked for him elsewhere, by weekday (Ashley, 11 Nov 2026). HERE, on the shape, because every surface that
   * builds a week already passes this one object: the tab, the shopping list and every trial card get the answer by
   * construction. Undefined or empty: nothing is cooked for him.
   */
  elsewhere?: MealsElsewhere
  /**
   * HOW MUCH HE IS HAPPY TO REPEAT (his 13 Nov 2026 strategy, slice 4e). Undefined reads as 'variety', today's rules.
   * It sets how many days back the day's search remembers, and nothing else: the day's targets still decide first.
   */
  variety?: MealVariety
  /**
   * THE FIRST DAY OF HIS MEALS, a local date (15 Nov 2026, Marcus: the plan's first day served a lunch labelled as last
   * night's dinner, and there was no last night on the plan). On the shape so the tab and the shopping list read the
   * same day. On and before it, the night before is not one of his plan's dinners: lunch is cooked fresh.
   */
  firstDay?: string
  /**
   * PREGNANT: THE WEEK THE APP CHOOSES HOLDS AT MOST TWO PORTIONS OF OILY FISH (his ruling 1 Dec 2026, "Build new
   * plans under it", the NHS limit). A cap on the rotation's own choices, never on a meal she picked: a pin is served
   * and counted as before, and Nutrition still says when a week goes over.
   */
  pregnant?: boolean
}

export type MealVariety = 'variety' | 'some' | 'same'

/**
 * THE HISTORY THE DAY'S SEARCH SEES, for his variety setting. 'variety' keeps today's memory (six days, a dish rests
 * three); 'some' remembers only yesterday, so a dish can come back after one day off; 'same' remembers nothing, so the
 * best-fitting dishes can come back every day and a week can be built from a few staples. Variety is a sort key inside
 * the day's tolerance bands, so no setting can buy a day off target.
 */
export function historyForVariety(
  history: Partial<Record<MealSlotName, string[]>>,
  shape: MealShape | undefined,
): Partial<Record<MealSlotName, string[]>> {
  const v = shape?.variety ?? 'variety'
  if (v === 'variety') return history
  if (v === 'same') return {}
  const out: Partial<Record<MealSlotName, string[]>> = {}
  for (const [slot, names] of Object.entries(history) as [MealSlotName, string[]][]) out[slot] = names.slice(-1)
  return out
}

/** Is batch cooking on for this shape? Undefined means yes. */
export function batchCookingOn(shape: MealShape | undefined): boolean {
  return (shape?.batchCooking ?? true) === true
}

/**
 * Last night's dinner, re-portioned as today's lunch — or null when it cannot
 * honestly be one.
 *
 * WHY IT IS STILL RE-PORTIONED. Until 24 Nov 2026 lunch took a bigger share
 * of the day than dinner (0.40 against 0.30 on a three-meal split), so the
 * leftover was scaled up about a third. Lunch and dinner now share equally on
 * three meals (protein spread evenly, meal-generation.ts), so on that shape the
 * factor is about 1; a two- or four-meal day can still differ.
 *
 * RECOMPUTED, NOT MULTIPLIED, the same rule meal-refit lives under: scaling
 * rounds per ingredient, so the achieved size is never exactly the requested
 * factor, and multiplying the old macros would print a number the food was
 * never going to deliver.
 *
 * REFUSED RATHER THAN FORCED. A rescale the portion-scaler rejects, or one
 * that lands under the lunch protein floor, returns null and that day simply
 * gets an ordinary lunch. Measured: 6.7% of dinners fall out here, all of them
 * on protein — none on portion size. Batch cooking is a preference, not a
 * constraint the pool has to satisfy.
 */
export function leftoverLunchFrom(
  dinner: PoolOption | null | undefined,
  lunchBudget: MacroTargets | undefined,
): PoolOption | null {
  if (!dinner || !lunchBudget || lunchBudget.calories <= 0) return null
  if (dinner.ingredients.length === 0 || dinner.macros.calories <= 0) return null
  // A dinner somebody else cooked leaves nothing in his own pan: never the source of tomorrow's lunch.
  if (isCookedElsewhere(dinner)) return null

  const scaled = scaleToTarget(dinner.ingredients, asMacros100g(dinner.macros), asMacros100g(lunchBudget))
  if (scaled.rejectedReason) return null

  // COSTED BY THE DINNER'S OWN RULE (18 Oct 2026, runs 7-10, H36): from its lines when they cost as well as a new
  // meal's would, else the dinner's numbers scaled by the same factor. It used to be re-costed from the lines with no
  // such check while the dinner kept its stored numbers, so one dish read 456 kcal at dinner and 818 as lunch.
  const f = scaled.scaleFactor
  const costing = costStoredMeal(scaled.ingredients, {
    calories: dinner.macros.calories * f, protein: dinner.macros.protein * f, carbs: dinner.macros.carbs * f, fat: dinner.macros.fat * f,
  })
  if (!meetsProteinFloor(costing.macros.protein, lunchBudget.protein)) return null

  const lunch: PoolOption = {
    ...dinner,
    slot: 'lunch',
    ingredients: scaled.ingredients,
    macros: { calories: Math.round(costing.macros.calories), protein: Math.round(costing.macros.protein), carbs: Math.round(costing.macros.carbs), fat: Math.round(costing.macros.fat) },
    leftoverFrom: 'dinner',
  }
  // The dinner's own "cook both portions" line belongs to the dinner. A lunch
  // made from a dinner that carries it must not say it too.
  delete lunch.reusedTomorrow
  delete lunch.keepForTomorrow
  return lunch
}

/**
 * Walks the whole rotation once. Pure, and deterministic for fixed pools and
 * targets, so two surfaces calling it with the same inputs get the same week.
 *
 * DELIBERATELY UNPINNED. A pinned meal is a fact about ONE date, and folding
 * it in here would bend the other six days around a choice made for today.
 * Today's pins are applied by re-assembling that one day with `historyFor`.
 */
/** Grams of oily fish the rotation may still choose today (pregnant), after the week so far and today's pins. */
function oilyAllowanceG(shape: MealShape, usedG: number, pinned: Partial<Record<MealSlotName, PoolOption>>): number | null {
  if (!shape.pregnant) return null
  const pinnedG = Object.values(pinned).reduce((n, m) => n + oilyFishGrams(m), 0)
  // HALF THE LIMIT PER CYCLE: any seven days in a row span parts of two cycles (each week can serve a different menu),
  // so one portion a cycle is what keeps EVERY week Nutrition can count at two or under. The NHS advice also asks for
  // one portion of oily fish a week, which this still serves.
  return (OILY_FISH_PORTIONS_PER_WEEK / 2) * OILY_FISH_PORTION_G - usedG - pinnedG
}

/**
 * The pools with every dish that would take the week past its oily fish left out. A dinner counts twice when batch
 * cooking makes it tomorrow's lunch too. A meal whose every option is over keeps its options (a day is never left
 * without a meal); the counter on Nutrition then says so, as for any week over. The same object when nothing is left out.
 */
function oilyCapped(pools: Partial<Record<MealSlotName, PoolOption[]>>, allowanceG: number | null, dinnerTwice: boolean): Partial<Record<MealSlotName, PoolOption[]>> {
  if (allowanceG == null) return pools
  let changed = false
  const out: Partial<Record<MealSlotName, PoolOption[]>> = {}
  for (const [slot, list] of Object.entries(pools) as [MealSlotName, PoolOption[] | undefined][]) {
    if (!list) continue
    // ONE PORTION PER SERVING DAY (the lead's review, 3 Dec 2026): a dinner is counted once, tonight. Doubling it for a
    // batch cook kept every oily-fish dinner out of her week, so she was never served the one portion a week the NHS
    // asks for. Its leftover lunch is what yields instead: when tomorrow cannot take the fish, lunch is cooked fresh
    // (see the rotation loop), so any seven days still hold two portions at most.
    // ...except the cycle's last dinner, whose leftover is next cycle's first lunch, out of reach of the check below.
    const kept = list.filter(o => oilyFishGrams(o) * (slot === 'dinner' && dinnerTwice ? 2 : 1) <= allowanceG + 5)
    if (kept.length > 0 && kept.length < list.length) { out[slot] = kept; changed = true } else out[slot] = list
  }
  return changed ? out : pools
}

export function buildRotation(
  pools: Partial<Record<MealSlotName, PoolOption[]>>,
  targets: MacroTargets,
  softLikedFoods: string[] = [],
  shape: MealShape = { skipBreakfast: undefined },
  /**
   * What is served the day AFTER this cycle's last day, when that is not this cycle's own first day: a deep pool
   * serves each week from a different menu, so the day after a Wednesday is the NEXT menu's first day (firstDayAfter).
   * Left out, the cycle comes round to its own first day.
   */
  nextFirstDay?: Partial<Record<MealSlotName, PoolOption>>,
): Rotation {
  const histories: Partial<Record<MealSlotName, string[]>>[] = []
  const leftovers: Partial<Record<MealSlotName, PoolOption>>[] = []
  const elsewheres: Partial<Record<MealSlotName, PoolOption>>[] = []
  const elsewhereAt = elsewhereByIndex(pools, targets, shape)
  const days: AssembledDay[] = []
  let history: Partial<Record<MealSlotName, string[]>> = {}

  // Only worked out when batch cooking is on and the profile's own meal split
  // actually has a lunch — a two-meal day is breakfast and dinner, with
  // nowhere for last night's dinner to go.
  const lunchBudget = batchCookingOn(shape)
    ? computeSlotBudgets(targets, shape.mealsPerDay, shape.includeSnacks, shape.skipBreakfast).lunch
    : undefined
  let previousDinner: PoolOption | null = null
  const poolsByDay: Partial<Record<MealSlotName, PoolOption[]>>[] = []
  let oilyUsedG = 0

  for (let i = 0; i < ROTATION_DAYS; i++) {
    // THE LAST DAY OF THE CYCLE IS FOLLOWED BY A FIRST DAY (11 Nov 2026). A cycle's first day is assembled with no
    // history, and nothing told the last day what that first day had chosen, so the same dish could be served on a
    // Wednesday and again on the Thursday. Measured over 140 served days on deep pools: 6 of 18 next-day repeats sat
    // on exactly that pair of days, and with a full set of his own meals 10 of 10 did, because his meals are on every
    // week's menu and a rested one is the first thing a day reaches for. The first day served next (this cycle's own,
    // or the next menu's: see `nextFirstDay`) is put into the last day's history just behind yesterday's: one of its
    // dishes then costs what a dish from two days ago costs (varietyCost's `repeats`, the key straight after "not
    // yesterday's"), which every other preference ranks below. A first day needs no history to work out, so this
    // looks FORWARD and there is nothing to chase backwards. `histories` holds what the day was really assembled
    // with, so a caller re-assembling the day gets the same day back.
    const after = nextFirstDay ?? days[0]?.chosen
    const dayHistory = i === ROTATION_DAYS - 1 && after ? historyAcrossSeam(history, after) : history
    histories.push(dayHistory)
    // THE CYCLE HAS A SEAM AT DAY 0, ON PURPOSE. Day 0's "yesterday" is day 6
    // of the previous turn of the rotation, and pinning lunches changes which
    // dinners get chosen — so seeding day 0 from a first pass would promise a
    // leftover from a dinner the second pass might not serve. One day a week
    // lunch is cooked fresh, always consistently, instead of a fixed point
    // that is nearly right. Chasing that fixed point was considered and
    // rejected: "nearly right" is the worst state for a promise made the
    // night before.
    //
    // The `i === 0` is belt and braces: previousDinner is still null on the
    // first pass, so removing it creates no defect — measured, a mutation
    // doing exactly that came back MISSED and was right to. It stays because
    // the seam is a decision, and a decision the code does not state is one
    // the next reader will "tidy away" the moment previousDinner gains a seed.
    // MEALS COOKED FOR HIM ELSEWHERE ARE PART OF THE DAY (11 Nov 2026): pinned like a leftover, so the free meals are
    // chosen around them. A lunch cooked for him takes the lunch, so that day has no leftover lunch at all.
    const away = elsewhereAt(i)
    elsewheres.push(away)
    const pinned: Partial<Record<MealSlotName, PoolOption>> = { ...away }
    const leftoverRaw = i === 0 || away.lunch ? null : leftoverLunchFrom(previousDinner, lunchBudget)
    // PREGNANT: a leftover that would take the week past its oily fish is not carried; lunch is cooked fresh.
    const leftoverAllowance = leftoverRaw ? oilyAllowanceG(shape, oilyUsedG, {}) : null
    const leftover = leftoverRaw && leftoverAllowance != null && oilyFishGrams(leftoverRaw) > leftoverAllowance + 5 ? null : leftoverRaw
    if (leftover) pinned.lunch = leftover
    leftovers.push(leftover ? { lunch: leftover } : {})

    const dayPools = oilyCapped(pools, oilyAllowanceG(shape, oilyUsedG, pinned), batchCookingOn(shape) && i === ROTATION_DAYS - 1)
    poolsByDay.push(dayPools)
    let day = assembleDay(dayPools, targets, historyForVariety(dayHistory, shape), softLikedFoods, pinned)

    // COOK ONCE, EAT TWICE — NOT TWICE TODAY.
    //
    // Found by looking at a real screen, not by reading this code: with the
    // leftover pinned at lunch, the assembler was free to choose the SAME dish
    // again for dinner, and did. The person was shown a roast chicken tray
    // bake for lunch and a roast chicken tray bake for dinner, four hours
    // apart, under a feature whose promise is that it saves cooking rather
    // than that it feeds you one plate all day.
    //
    // THE LEFTOVER YIELDS, NOT THE RULE. The day gives up its leftover and
    // cooks lunch fresh, because "you are eating this twice today" is a worse
    // day than "you cook one extra lunch this week".
    //
    // A SECOND MECHANISM WAS TRIED HERE AND DELETED: adding the leftover's
    // name to the dinner slot's recent list, so the ordinary variety sort
    // steered away from it. It reads well and does nothing. Variety is a sort
    // key INSIDE tolerance, so it cannot help on the days that need help; and
    // measured with it in and out, across a 200-profile grid and this
    // module's own gate fixtures, not one day changed. A mutation removing it
    // came back MISSED against every check, which is what sent me to measure.
    // Two mechanisms for one property, one of them inert, is worse than one.
    // THE SAME DISH, not the same name: a dinner she edited is a copy of its
    // base and would serve the leftover's dish twice all the same.
    if (leftover && day.chosen.dinner && sameDish(pools.dinner, day.chosen.dinner.name, leftover.name)) {
      delete pinned.lunch
      leftovers[leftovers.length - 1] = {}
      day = assembleDay(dayPools, targets, historyForVariety(dayHistory, shape), softLikedFoods, pinned)
    }
    // TWO FISH MEALS IN ONE DAY CAN EACH FIT AND TOGETHER NOT (the lead's review, 3 Dec 2026: a salmon lunch and a salmon
    // dinner, 270 g against a 140 g allowance). The cap is per meal, so the day is checked whole; over, dinner is chosen
    // again without oily fish (a pinned or leftover meal is never the one moved).
    const dayAllowance = oilyAllowanceG(shape, oilyUsedG, {})
    if (dayAllowance != null && Object.values(day.chosen).reduce((n, m) => n + oilyFishGrams(m), 0) > dayAllowance + 5 && !pinned.dinner) {
      const noFishDinner = (dayPools.dinner ?? []).filter(o => oilyFishGrams(o) === 0)
      if (noFishDinner.length > 0) {
        const narrowed = { ...dayPools, dinner: noFishDinner }
        // The day is served from what it chose from (poolsFor), so the served day re-chooses the same dinner.
        poolsByDay[poolsByDay.length - 1] = narrowed
        day = assembleDay(narrowed, targets, historyForVariety(dayHistory, shape), softLikedFoods, pinned)
      }
    }
    days.push(day)
    if (shape.pregnant) for (const m of Object.values(day.chosen)) oilyUsedG += oilyFishGrams(m)
    history = extendHistory(history, day.chosen)
    previousDinner = day.chosen.dinner ?? null
  }

  const wrap = (index: number) =>
    Number.isFinite(index) ? ((Math.trunc(index) % ROTATION_DAYS) + ROTATION_DAYS) % ROTATION_DAYS : -1

  return {
    days,
    builtFrom: { pools, targets, softLikedFoods, shape },
    historyFor(index: number) {
      const w = wrap(index)
      return w < 0 ? {} : histories[w]
    },
    leftoverFor(index: number) {
      const w = wrap(index)
      return w < 0 ? {} : leftovers[w]
    },
    poolsFor(index: number) {
      const w = wrap(index)
      return w < 0 ? pools : poolsByDay[w] ?? pools
    },
    elsewhereFor(index: number) {
      const w = wrap(index)
      return w < 0 ? {} : elsewheres[w]
    },
  }
}

/**
 * Today's assembled day: the rotation's day for this date, re-assembled so any
 * meals pinned for today are honoured.
 *
 * ONE CALCULATION. The worry that stood here was that returning
 * `rotation.days[i]` would be a second path that could quietly stop agreeing
 * with re-assembly. It is only returned when every input is the IDENTICAL
 * object the rotation was assembled from, which makes it the same pure call's
 * answer rather than a second path; test:meal-variety proves the two agree.
 */
export function assembleRotationDay(
  rotation: Rotation,
  date: string,
  pools: Partial<Record<MealSlotName, PoolOption[]>>,
  targets: MacroTargets,
  softLikedFoods: string[] = [],
  pinned: Partial<Record<MealSlotName, PoolOption>> = {},
  opts: {
    /**
     * The dinner actually served the night before, when the caller knows it;
     * undefined when it does not (today, whose yesterday is not worked out).
     */
    previousDinner?: PoolOption | null
    /** Undo was tapped on this date's "resized to fit around your change": hold at the planned sizes. */
    keepHeldSizes?: boolean
    /**
     * Was last night's dinner one HE chose (a pin on the date before)? When it was not (the plan's first day, or a
     * dinner the plan itself served differently), a re-made lunch is the plan's own doing: the day is searched as any
     * day is, and no line says it was fitted "around your change". Undefined keeps the hold (a caller that cannot tell).
     */
    lastNightWasHis?: boolean
  } = {},
): AssembledDay {
  const index = rotationIndexFor(date)
  // A LEFTOVER COMES FROM THE DINNER ACTUALLY COOKED (28 Sep 2026). The
  // rotation planned this lunch as the leftover of the dinner IT chose. When
  // the dinner served last night was a different dish (a swap, or the last
  // day before newer meals start), the card would have said "Last night's
  // dinner." about food nobody cooked. The lunch is now that real dinner's
  // leftover instead, re-portioned the same way; if it cannot honestly be one,
  // lunch is cooked fresh. Only a lunch the rotation planned as a leftover is
  // re-made: a day it planned fresh (the weekly seam, batch cooking off) stays
  // fresh.
  const planned = rotation.leftoverFor(index)
  // Cooked for him elsewhere on this day. A meal he picked himself for the date still wins (he is at home that day).
  const away = rotation.elsewhereFor(index)
  let leftover = planned
  // A dinner made bigger or smaller (a calorie move, 20 Oct 2026) is still the dish the lunch is the leftovers of, so
  // the lunch is not re-made under the copy's name: compared by the dish a copy was made from.
  const replanned = opts.previousDinner !== undefined
    && planned.lunch !== undefined
    && planned.lunch.name !== (opts.previousDinner ? resizedCopyBase(opts.previousDinner) : undefined)
  if (replanned) {
    const shape = rotation.builtFrom.shape
    const lunchBudget = batchCookingOn(shape) ? computeSlotBudgets(targets, shape.mealsPerDay, shape.includeSnacks, shape.skipBreakfast).lunch : undefined
    const fromActual = leftoverLunchFrom(opts.previousDinner, lunchBudget)
    leftover = fromActual ? { lunch: fromActual } : {}
  }
  // THE LEFTOVER IS PART OF THE DAY, so today has to get the one the rotation
  // already decided on rather than re-deriving a different answer. A meal the
  // USER pinned still wins — their choice outranks the plan's, which is the
  // rule everywhere else in the app.
  // THE DAY CHOOSES FROM WHAT THE ROTATION CHOSE FROM (pregnant: oily fish over the week's limit left out).
  const choosing = rotation.builtFrom.pools === pools ? rotation.poolsFor(index) : pools
  const dayFor = (pinned: Partial<Record<MealSlotName, PoolOption>>): AssembledDay => {
    const withLeftover = { ...leftover, ...away, ...pinned }
    // THE SAME CALCULATION, NOT A SECOND PATH (28 Sep 2026). With no pin of the
    // caller's own and the very inputs the rotation was built from, assembleDay
    // would be handed exactly what buildRotation handed it for this index, and
    // it is pure, so its answer is the day the rotation already holds. The note
    // that stood here called the repeat "cheap"; at seven options a slot it was
    // most of a week's cost on a phone. Identity, not value, is the test: any
    // doubt about an input and the day is worked out afresh.
    const b = rotation.builtFrom
    const sameInputs = !replanned && Object.keys(pinned).length === 0 && b.pools === pools && b.targets === targets && b.softLikedFoods === softLikedFoods
    let day = sameInputs && rotation.days[index]
      ? rotation.days[index]
      : assembleDay(choosing, targets, historyForVariety(rotation.historyFor(index), rotation.builtFrom.shape), softLikedFoods, withLeftover)
    // COOK ONCE, EAT TWICE — NOT TWICE TODAY, the rule buildRotation keeps for
    // its own leftovers, now kept for every day: the leftover yields rather than
    // sit beside the same dish at dinner. Reached by a re-made leftover, and by
    // a dinner she swapped to the very dish her lunch is — which served it
    // twice in one day before 28 Sep 2026.
    if (leftover.lunch && !pinned.lunch && day.chosen.dinner && sameDish(pools.dinner, day.chosen.dinner.name, leftover.lunch.name)) {
      day = assembleDay(choosing, targets, historyForVariety(rotation.historyFor(index), rotation.builtFrom.shape), softLikedFoods, { ...away, ...pinned })
    }
    return day
  }
  let day = dayFor(pinned)

  // A SWAP KEEPS THE DAY'S OTHER DISHES (runs 3-4, M34; Ashley 10 Oct 2026,
  // "Resize, else leave", scope "Plan's own dishes only"). When every pin on
  // this date is one of the plan's own dishes, the other meals hold the dishes
  // the day served with no pins, re-sized together within about 25%, else
  // left as planned with the gap said (hold-around-pins.ts). A pin of her own
  // (by name, fridge, edited) re-plans the day as before: her 1 Sep "plan the
  // rest of my meals". A pin set aside for a restriction is not a pin.
  const live = (Object.entries(pinned) as [MealSlotName, PoolOption | undefined][])
    .filter((e): e is [MealSlotName, PoolOption] => e[1] != null && !e[1].breaksRestriction)
  let plannedForOut: AssembledDay | undefined
  // AND A LUNCH RE-MADE FROM A SWAPPED DINNER HOLDS THE REST OF ITS DAY (his ruling 14 Nov 2026, "Ask, and hold
  // Tuesday"): Monday's dinner swapped, Tuesday's lunch is the new dinner's leftovers (or cooked fresh), and Tuesday's
  // other meals keep the dishes the plan served, re-sized together as a same-day swap does. Priya's whole Tuesday changed.
  // HELD ONLY AROUND A CHANGE OF HIS (QA walk Q2, 11 Dec 2026): on the sign-up day, with no pin at all, the app re-made
  // lunch itself (there was no dinner the night before) and then said "Kept your breakfast, dinner and snack as
  // planned: fitting them around your change would take more than a 25% change" to someone who had changed nothing.
  const hisChange = live.length > 0 || (replanned && opts.lastNightWasHis !== false)
  if (hisChange && !live.some(([, o]) => isHerOwnDish(o, pools))) {
    // The day he SAW: on a re-made lunch that was the plan's own doing (the sign-up day), that is the day as searched,
    // never the rotation's planned leftover day he was never shown.
    const plannedDay = replanned && opts.lastNightWasHis !== false
      ? assembleDay(choosing, targets, historyForVariety(rotation.historyFor(index), rotation.builtFrom.shape), softLikedFoods, { ...planned, ...away })
      : dayFor({})
    plannedForOut = plannedDay
    // THE OTHER MEALS ARE THE ONES HE SAW (11 Dec 2026, the lead's sweep: verify:first-day). On a day whose lunch is
    // re-made (cooked fresh on the sign-up day, or the leftovers of a dinner other than the planned one), the lunch, and
    // the dinner the no-duplicate fallback takes, were taken from the day searched WITH his pin. So swapping breakfast
    // re-picked lunch ("Prawn and chorizo potato hash" became "Chicken and avocado quinoa bowl"), and swapping lunch
    // could put back a dinner he never saw. Latent since 14 Nov; the wider planner band of 11 Dec made the re-search
    // land elsewhere. Now the day WITHOUT his pins is worked out first, exactly as the screen showed it, and whatever it
    // fixed (the re-made lunch, the fallback dinner, a meal cooked for him) stays fixed under his pins; the rest holds
    // as before. Only when that would put his pinned dish on the plate twice does the pinned day's answer stand.
    const holdWith = (pins: Partial<Record<MealSlotName, PoolOption>>, from: AssembledDay) => {
      const fixed: Partial<Record<MealSlotName, PoolOption>> = { ...pins }
      // A leftover lunch is last night's dinner, already portioned: it stays as
      // it is. Taken from the day WITH her pin, which already knows whether the
      // leftover yields to a dinner of the same dish (cook once, not twice today).
      if (!fixed.lunch && (from.chosen.lunch?.leftoverFrom === 'dinner' || replanned) && from.chosen.lunch) fixed.lunch = from.chosen.lunch
      // A meal cooked for him is the kitchen's portion, not his: it is never one of the meals re-sized around a swap.
      for (const [s, o] of Object.entries(away) as [MealSlotName, PoolOption][]) if (!fixed[s]) fixed[s] = o
      const held = holdAroundPins({ planned: plannedDay, fixed, targets, keepSizes: opts.keepHeldSizes })
      if (held) return { held, fixed }
      // The re-made lunch is the very dish the plan served for dinner that day: only the dinner changes (to the one the
      // day picked without it), and breakfast and snacks still hold. Never the same dish twice in a day.
      if (replanned && from.chosen.dinner && !fixed.dinner) {
        const withDinner = { ...fixed, dinner: from.chosen.dinner }
        const again = holdAroundPins({ planned: plannedDay, fixed: withDinner, targets, keepSizes: opts.keepHeldSizes })
        if (again) return { held: again, fixed: withDinner }
      }
      // AND THE OTHER WAY ROUND (QA walk Q2, 11 Dec 2026): the dinner he swapped in is the very dish the plan's lunch is
      // the leftovers of (his Wednesday salmon moved to Friday, whose lunch was Thursday's salmon). The leftovers yield
      // (never the same dish twice today), so only the lunch changes, to the one the day picked without it; breakfast
      // and snacks still hold. It re-planned all four meals.
      const plannedLunch = plannedDay.chosen.lunch
      if (!fixed.lunch && pins.dinner && plannedLunch?.leftoverFrom === 'dinner' && from.chosen.lunch
        && sameDish(pools.dinner, resizedCopyBase(pins.dinner), plannedLunch.name)) {
        const withLunch = { ...fixed, lunch: from.chosen.lunch }
        const again = holdAroundPins({ planned: plannedDay, fixed: withLunch, targets, keepSizes: opts.keepHeldSizes })
        if (again) return { held: again, fixed: withLunch }
      }
      return null
    }
    const pins: Partial<Record<MealSlotName, PoolOption>> = Object.fromEntries(live)
    let held: AssembledDay | null = null
    if (replanned && live.length > 0) {
      const unpinned = dayFor({})
      const seen = holdWith({}, unpinned)
      // LAST NIGHT'S LEFTOVERS ARE FOOD IN THE FRIDGE, NOT A PICK (his 28 Sep "cook once, eat twice"): when they gave way
      // only because tonight's dinner was the same dish, and his pin takes that dinner away, they come back as lunch.
      // That is the one lunch his pin may change, and it is never a re-pick: it is the dinner he actually cooked.
      const seenFixed = seen && !pins.lunch && day.chosen.lunch?.leftoverFrom === 'dinner' ? { ...seen.fixed, lunch: day.chosen.lunch } : seen?.fixed
      held = seen
        ? holdAroundPins({ planned: plannedDay, fixed: { ...seenFixed, ...pins }, targets, keepSizes: opts.keepHeldSizes })
        // The day without his pins was the search's own answer (nothing could hold): its dishes are what he saw.
        : holdAroundPins({ planned: unpinned, fixed: { ...away, ...pins }, targets, keepSizes: opts.keepHeldSizes })
      // EVERY MEAL FIXED, NOTHING LEFT TO HOLD (QA walk Q2, 11 Dec 2026): on two meals a day the lunch he saw and the
      // dinner he pinned are the whole day, so the hold had nothing to do, returned nothing, and the fallback below
      // re-searched the day with his pin: today's Tuna pasta became a Turkey wrap when he swapped the dinner.
      const whole = seen ? { ...seenFixed, ...pins } : null
      if (!held && whole && (Object.keys(day.chosen) as MealSlotName[]).every(s => whole[s])) {
        const chosen = Object.fromEntries((Object.keys(day.chosen) as MealSlotName[]).map(s => [s, whole[s]!])) as Partial<Record<MealSlotName, PoolOption>>
        const totals = (Object.values(chosen) as PoolOption[]).reduce((a, o) => ({
          calories: a.calories + o.macros.calories, protein: a.protein + o.macros.protein, carbs: a.carbs + o.macros.carbs, fat: a.fat + o.macros.fat,
        }), { calories: 0, protein: 0, carbs: 0, fat: 0 })
        held = { ...day, chosen, totals, withinTolerance: dayVerdict(totals, targets).onTarget }
      }
    }
    if (!held) held = holdWith(pins, day)?.held ?? null
    if (held) day = held
  }
  if (live.some(([, o]) => isEatingOut(o))) day = shrinkAroundEatingOut(day, Object.fromEntries(live), targets, plannedForOut)

  // PROMISE TOMORROW'S LUNCH ONLY WHEN IT IS ACTUALLY PROMISED. The rotation
  // worked out tomorrow's leftover from the dinner IT chose; if the user has
  // swapped tonight's dinner for something else, that leftover is no longer
  // coming out of tonight's pan and the card must not say it is. Comparing
  // the names is what makes the promise conditional on the swap not having
  // happened, rather than on nobody having tried.
  const tomorrowsLunch = rotation.leftoverFor(index + 1).lunch
  const dinner = day.chosen.dinner
  if (tomorrowsLunch && dinner && tomorrowsLunch.name === resizedCopyBase(dinner)) {
    return { ...day, chosen: { ...day.chosen, dinner: { ...dinner, reusedTomorrow: true, keepForTomorrow: tomorrowsLunch.ingredients } } }
  }
  return day
}

/**
 * Is this pinned dish one she asked for herself (by name, from the fridge, edited), which re-plans the rest of the
 * day (her 1 Sep ruling), rather than one of the plan's own, which the day holds around (her 10 Oct "Plan's own
 * dishes only")? A plan dish resized to another meal by a swap or a move ("X (as lunch)"), or made bigger or smaller by a
 * calorie move ("X (smaller)", 20 Oct 2026), is still the plan's own: it
 * is tagged as her request only so a regenerate keeps it. FIXED 18 Oct 2026 (runs 7-10, H36): the card's trial held
 * the day around the untagged copy and the saved, tagged copy re-planned it, so the meals around a swap came out at
 * other sizes than the card said (test:meal-day-move §13). The copy's dish is found by name, as dish identity does.
 */
function isHerOwnDish(option: PoolOption, pools: Partial<Record<MealSlotName, PoolOption[]>>): boolean {
  if (!option.tags?.includes(USER_REQUESTED_TAG)) return false
  // A MEAL OUT (12 Nov 2026) is stored with that mark, as every added meal is (so a regenerate keeps it), and is still
  // not a dish of hers to plan the day around: the day keeps its dishes and shrinks (shrinkAroundEatingOut). Measured:
  // re-planning changed that day's dinner and with it the next day's meals, which the card had not said.
  if (isEatingOut(option)) return false
  // AN EDIT MADE AFTER EATING is judged by the meal it was made from (Ashley, 2 Nov 2026, "Same dishes"): a plan's own
  // dish corrected after logging holds the rest of the day, as the logged meal itself does. Edited from a dish that is
  // her own, or from one this day's pool no longer holds (an edit made before eating), it re-plans as before.
  if (isAfterEaten(option)) {
    const every = Object.values(pools).flatMap(o => o ?? [])
    const from = editedFrom(option.name, every.map(o => o.name))
    const base = from === null ? undefined : every.find(o => o.name === from)
    return !base || isHerOwnDish(base, pools)
  }
  const resized = RESIZED_COPY_SUFFIX.exec(option.name)
  if (!resized) return true
  const baseName = option.name.slice(0, resized.index)
  const base = Object.values(pools).flatMap(o => o ?? []).find(o => o.name === baseName)
  return !base || isHerOwnDish(base, pools)
}

/**
 * A MEAL OUT SHRINKS THE REST OF THE DAY (his 12 Nov 2026 ruling, "Ask: light/normal/big": the size "drives how much
 * the rest of the day shrinks"). The day's other meals keep their dishes (the hold above, his 10 Oct "Resize, else
 * leave"), so no other meal and no other day changes dish; when the day still runs over on calories, they are made
 * smaller together by one factor, never more than a quarter (the app's own "still the same dish" limit,
 * AROUND_EATEN_MIN), and what is left over is said by the day's verdict. CSCS delegation, population nutrition: no meal
 * is skipped or halved to "earn" a night out, and protein is mostly kept. The hold's own note is dropped: the meal
 * out's line already says the day fits around it, and after this step the hold's "how far over" would be stale.
 * Never touches a pin, a leftover lunch or a meal cooked for him.
 */
/** The share of the protein target a day with a meal out keeps (the plan's own protein floor, 0.95). */
const EATING_OUT_PROTEIN_FLOOR = 0.95

function shrinkAroundEatingOut(held: AssembledDay, pins: Partial<Record<MealSlotName, PoolOption>>, targets: MacroTargets, planned?: AssembledDay): AssembledDay {
  const shrunk = shrinkAroundEatingOutCalories(planned ? neverBiggerThanPlanned(held, pins, planned, targets) : held, pins, targets)
  return planned ? keepProteinAroundEatingOut(shrunk, pins, targets, planned) : shrunk
}

/**
 * PROTEIN KEPT, AFTER THE FIT (his 13 Nov 2026 strategy, slice 5; CSCS, mine). The fit around the meal out (the hold,
 * then the shrink) trims the other dishes, and their protein goes with them: measured on real dishes, a night out's day
 * fell to 87-92% of its protein target. So when the day is under 95% of protein, the other dishes grow back together
 * toward their PLANNED size, only as far as the protein needs and never past the size they were planned at. Calories
 * may then sit a little over target on that day, which the same-day budget allows. Never a pin, a leftover or a meal
 * cooked for him.
 */
function keepProteinAroundEatingOut(day: AssembledDay, pins: Partial<Record<MealSlotName, PoolOption>>, targets: MacroTargets, planned: AssembledDay): AssembledDay {
  const slots = Object.keys(day.chosen) as MealSlotName[]
  const free = slots.filter(s => {
    const o = day.chosen[s]
    const p = planned.chosen[s]
    return o && p && !pins[s] && o.leftoverFrom !== 'dinner' && !isCookedElsewhere(o) && p.name === o.name && p.macros.calories > o.macros.calories
  })
  if (free.length === 0) return day
  const protein = (ss: MealSlotName[]) => ss.reduce((n, s) => n + (day.chosen[s]?.macros.protein ?? 0), 0)
  const freeP = protein(free)
  const fixedP = protein(slots.filter(s => !free.includes(s)))
  const need = targets.protein * EATING_OUT_PROTEIN_FLOOR
  if (fixedP + freeP >= need || freeP <= 0) return day
  const room = Math.min(...free.map(s => planned.chosen[s]!.macros.calories / day.chosen[s]!.macros.calories))
  const factor = Math.min(room, (need - fixedP) / freeP)
  if (!(factor > 1)) return day
  // WHOLE GRAMS ROUND (24 Nov 2026, found when protein was spread evenly): a 2% bigger portion rounds back to the same
  // grams, so the step that promised 95% changed nothing and the day sat at 94%. Asked a step bigger, never past the
  // planned size, until the protein holds.
  let chosen = { ...day.chosen }
  for (let f = factor; f <= room + 1e-9; f = Math.min(room, f + 0.01)) {
    chosen = { ...day.chosen }
    for (const s of free) chosen[s] = resizeDish(day.chosen[s]!, f) ?? day.chosen[s]
    if (fixedP + free.reduce((n, s) => n + (chosen[s]?.macros.protein ?? 0), 0) >= need || f >= room) break
  }
  const totals = (Object.values(chosen) as PoolOption[]).reduce((a, o) => ({
    calories: a.calories + o.macros.calories, protein: a.protein + o.macros.protein, carbs: a.carbs + o.macros.carbs, fat: a.fat + o.macros.fat,
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 })
  return { ...day, chosen, totals, withinTolerance: dayVerdict(totals, targets).onTarget }
}

/**
 * NEVER BIGGER (QA, 14 Nov 2026; his 12 Nov ruling: the other meals "are made smaller together"). The hold re-sizes the
 * day's other dishes toward the target both ways, so a day already under target GREW them around a big night out
 * (breakfast 581 to 708 kcal). Around a meal out each other dish is held at most at the size it was planned at.
 */
function neverBiggerThanPlanned(held: AssembledDay, pins: Partial<Record<MealSlotName, PoolOption>>, planned: AssembledDay, targets: MacroTargets): AssembledDay {
  const chosen = { ...held.chosen }
  let changed = false
  for (const s of Object.keys(chosen) as MealSlotName[]) {
    const o = chosen[s]
    const p = planned.chosen[s]
    if (!o || !p || pins[s] || o.leftoverFrom === 'dinner' || isCookedElsewhere(o) || p.name !== o.name) continue
    if (o.macros.calories > p.macros.calories) { chosen[s] = p; changed = true }
  }
  if (!changed) return held
  const totals = (Object.values(chosen) as PoolOption[]).reduce((a, o) => ({
    calories: a.calories + o.macros.calories, protein: a.protein + o.macros.protein, carbs: a.carbs + o.macros.carbs, fat: a.fat + o.macros.fat,
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 })
  return { ...held, chosen, totals, withinTolerance: dayVerdict(totals, targets).onTarget }
}

function shrinkAroundEatingOutCalories(held: AssembledDay, pins: Partial<Record<MealSlotName, PoolOption>>, targets: MacroTargets): AssembledDay {
  const { heldAround: _note, ...day } = held
  const slots = Object.keys(day.chosen) as MealSlotName[]
  const free = slots.filter(s => {
    const o = day.chosen[s]
    return o && !pins[s] && o.leftoverFrom !== 'dinner' && !isCookedElsewhere(o)
  })
  const kcal = (ss: MealSlotName[]) => ss.reduce((n, s) => n + (day.chosen[s]?.macros.calories ?? 0), 0)
  const freeKcal = kcal(free)
  const fixedKcal = kcal(slots.filter(s => !free.includes(s)))
  if (free.length === 0 || freeKcal <= 0 || fixedKcal + freeKcal <= targets.calories * 1.05) return day
  // PROTEIN KEPT (his 13 Nov 2026 strategy, slice 5; CSCS, mine): the other meals stop shrinking where the day would
  // fall below 95% of its protein target (the plan's own protein floor). Shrinking a dish shrinks its protein with it,
  // and measured on real dishes that took a night out's day to 87% of target. Calories may then sit a little over the
  // target, which the same-day budget allows; protein is the macro that protects muscle on a lighter day.
  const prot = (ss: MealSlotName[]) => ss.reduce((n, s) => n + (day.chosen[s]?.macros.protein ?? 0), 0)
  const freeProtein = prot(free)
  const proteinFloor = freeProtein > 0 ? (targets.protein * EATING_OUT_PROTEIN_FLOOR - prot(slots.filter(s => !free.includes(s)))) / freeProtein : 0
  const factor = Math.max(AROUND_EATEN_MIN, (targets.calories - fixedKcal) / freeKcal, proteinFloor)
  if (!(factor < 1)) return day
  const chosen = { ...day.chosen }
  // WHOLE ITEMS ROUND (a wrap, an egg): measured 13 Nov 2026, a lunch asked for 75% came back at 72%. The cap is a
  // promise about the plate, so a dish that rounds under it is asked again a step bigger until it holds.
  for (const s of free) chosen[s] = resizeAtLeast(day.chosen[s]!, factor, AROUND_EATEN_MIN) ?? day.chosen[s]
  const totals = (Object.values(chosen) as PoolOption[]).reduce((a, o) => ({
    calories: a.calories + o.macros.calories, protein: a.protein + o.macros.protein, carbs: a.carbs + o.macros.carbs, fat: a.fat + o.macros.fat,
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 })
  return { ...day, chosen, totals, withinTolerance: dayVerdict(totals, targets).onTarget }
}

/** resizeDish at `factor`, stepped up (never past its own size) until the dish holds at least `floor` of its size. */
function resizeAtLeast(dish: PoolOption, factor: number, floor: number): PoolOption | null {
  const base = dish.macros.calories
  for (let f = factor; f < 1; f += 0.01) {
    const r = resizeDish(dish, f)
    if (!r || base <= 0 || r.macros.calories >= base * floor - 1) return r
  }
  return dish
}

/** One date's meals, and the pool and rotation that served them. */
export interface ServedDay {
  date: string
  day: AssembledDay
  /** The pool as it stood on this date (see poolsServedOn). */
  pools: Partial<Record<MealSlotName, PoolOption[]>>
  /** The rotation that served this date: its history is what a trial of this day must use. */
  rotation: Rotation
}

/**
 * EVERY SURFACE'S DAYS, FROM ONE FUNCTION — the Nutrition tab (today and the
 * strip), the shopping list, the coach's view of the week and the resize
 * offer. Each date gets the pool as it stood that day and the rotation that
 * pool builds, and a run of dates is served in order so each day knows the
 * dinner actually served the night before.
 *
 * `rotation` is the one already built from `pools` with these inputs; when
 * given, it is reused rather than rebuilt. A date that holds back newer
 * options gets a rotation of its own, built once per distinct pool.
 */
export function serveDates(input: {
  dates: string[]
  pools: Partial<Record<MealSlotName, PoolOption[]>>
  targets: MacroTargets
  softLikedFoods?: string[]
  shape?: MealShape
  pinsByDate?: Record<string, Partial<Record<MealSlotName, PoolOption>>>
  rotation?: Rotation | null
  /** The dinner served the night before the first date, when known. */
  previousDinner?: PoolOption | null
  /** Dates where Undo kept the planned sizes around a swap (held-sizes-kept.ts). */
  keepHeldSizes?: string[]
  /**
   * THAT DATE'S TARGET, where it differs from `targets` (the lead's review, 11 Dec 2026): a maintenance break covers
   * some dates and not others, and each day is sized to its own. The week's choice of dishes stays the base targets'.
   */
  targetsFor?: (date: string) => MacroTargets | null | undefined
}): ServedDay[] {
  const { dates, targets, softLikedFoods = [], shape = { skipBreakfast: undefined }, pinsByDate = {} } = input
  // THE DAY SERVES THE MEALS HIS PROFILE ASKS FOR, NEVER WHATEVER POOLS EXIST (Sal/Margaret, 14 Nov 2026). A pool left
  // from an earlier answer (three meals then two, or breakfast now skipped) used to be served as a fourth meal.
  const pools = poolsForShape(input.pools, targets, shape)
  const kept = new Set(input.keepHeldSizes ?? [])
  const rotations = new Map<Partial<Record<MealSlotName, PoolOption[]>>, Rotation>()
  // Reused only when it was built from these very inputs; anything else and
  // the whole pool builds its own, exactly as a held-back pool does.
  const given = input.rotation?.builtFrom
  // Since 9 Nov 2026 a rotation is built from a WEEK'S MENU (meal-menu.ts), so the one given may have been built from
  // a menu rather than the whole pool: it is reused for whichever date's menu it was built from.
  if (input.rotation && given && given.targets === targets && given.softLikedFoods === softLikedFoods && given.shape === shape) {
    rotations.set(given.pools, input.rotation)
  }
  // Pools held back on different dates are different objects with the same
  // contents; keyed by what they hold so each distinct pool builds once.
  const byContent = new Map<string, Partial<Record<MealSlotName, PoolOption[]>>>()
  const canonical = (p: Partial<Record<MealSlotName, PoolOption[]>>) => {
    if (p === pools) return p
    const key = (Object.keys(p) as MealSlotName[]).sort().map(s => `${s}:${(p[s] ?? []).map(o => o.name).join('|')}`).join('#')
    const known = byContent.get(key)
    if (known) return known
    byContent.set(key, p)
    return p
  }

  const served: ServedDay[] = []
  let previousDinner = input.previousDinner
  // Whether last night's dinner was one HE chose: a pin of his on the date before (unknown before the first date).
  let lastNightWasHis: boolean | undefined = undefined
  dates.forEach((date, i) => {
    // Only a CONSECUTIVE run chains; after a gap, last night is unknown.
    if (i > 0 && addDays(dates[i - 1], 1) !== date) { previousDinner = undefined; lastNightWasHis = undefined }
    // The plan's first day has no night before on the plan: no dinner was served for its lunch to be the leftovers of.
    if (shape.firstDay && date <= shape.firstDay) { previousDinner = null; lastNightWasHis = false }
    // The pool as it stood that day, then that week's menu out of it (the same object when the pool is not deep).
    const dayPools = canonical(menuFor(poolsServedOn(pools, date), date, softLikedFoods))
    let rotation = rotations.get(dayPools)
    if (!rotation) {
      rotation = buildRotation(dayPools, targets, softLikedFoods, shape, firstDayAfter(pools, date, dayPools, targets, softLikedFoods, shape))
      rotations.set(dayPools, rotation)
    }
    const day = assembleRotationDay(rotation, date, dayPools, input.targetsFor?.(date) ?? targets, softLikedFoods, pinsByDate[date] ?? {}, { previousDinner, keepHeldSizes: kept.has(date), lastNightWasHis })
    // THE POOLS THE DAY CHOSE FROM (the lead's review, 3 Dec 2026): pregnant, those with the week's extra oily fish left
    // out, so a refit trial on this day re-chooses inside the same cap the day was built under.
    served.push({ date, day, pools: rotation.builtFrom.pools === dayPools ? rotation.poolsFor(rotationIndexFor(date)) : dayPools, rotation })
    previousDinner = day.chosen.dinner ?? null
    const pinnedDinner = pinsByDate[date]?.dinner
    lastNightWasHis = !!pinnedDinner && !pinnedDinner.breaksRestriction
  })

  // "COOK BOTH PORTIONS TOGETHER" FOLLOWS THE NEXT DAY ACTUALLY SERVED. Where
  // the next date is in this run, the dinner carries the line only when that
  // day's lunch really is this dinner's leftover; the last date keeps the
  // rotation's own answer, the only one there is.
  for (let i = 0; i + 1 < served.length; i++) {
    if (addDays(served[i].date, 1) !== served[i + 1].date) continue
    const dinner = served[i].day.chosen.dinner
    if (!dinner) continue
    const lunch = served[i + 1].day.chosen.lunch
    const reused = lunch?.leftoverFrom === 'dinner' && lunch.name === resizedCopyBase(dinner)
    // The keep lines are the lunch ACTUALLY served tomorrow (its portion, as the screen shows it), so they are set
    // whenever the promise is, not only when the flag flips.
    if (!reused && dinner.reusedTomorrow !== true && !dinner.keepForTomorrow) continue
    if (reused && dinner.reusedTomorrow === true && dinner.keepForTomorrow === lunch!.ingredients) continue
    const plain: PoolOption = { ...dinner }
    delete plain.reusedTomorrow
    delete plain.keepForTomorrow
    served[i] = { ...served[i], day: { ...served[i].day, chosen: { ...served[i].day.chosen, dinner: reused ? { ...plain, reusedTomorrow: true, keepForTomorrow: lunch!.ingredients } : plain } } }
  }
  return served
}

/**
 * THE NUTRITION TAB'S WEEK — today and the strip's upcoming days, served in
 * ONE run so tomorrow's lunch knows tonight's dinner, with today's own pins
 * (her swaps) on today. useMealDays memoises this and App reads today from
 * it; it lives here, not in the hook, so a gate can call it.
 */
export function serveMealWeek(input: {
  today: string
  dates: string[]
  todaysPins: Partial<Record<MealSlotName, PoolOption>>
  pinsByDate: Record<string, Partial<Record<MealSlotName, PoolOption>>>
  pools: Partial<Record<MealSlotName, PoolOption[]>>
  targets: MacroTargets | null
  softLikedFoods: string[]
  shape: MealShape
  rotation: Rotation | null
  /** Dates where Undo kept the planned sizes around a swap. */
  keepHeldSizes?: string[]
  /** That date's own target where it differs (a maintenance break): serveDates. */
  targetsFor?: (date: string) => MacroTargets | null | undefined
}): ServedDay[] {
  if (!input.targets) return []
  return serveDates({
    dates: input.dates, pools: input.pools, targets: input.targets, softLikedFoods: input.softLikedFoods,
    shape: input.shape, rotation: input.rotation, keepHeldSizes: input.keepHeldSizes, targetsFor: input.targetsFor,
    pinsByDate: { ...input.pinsByDate, [input.today]: input.todaysPins },
  })
}
