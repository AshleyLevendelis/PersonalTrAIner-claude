// ---------------------------------------------------------------------------
// WHEN YOUR FOOD TARGET HAS DRIFTED AWAY FROM YOUR MEALS
//
// A calorie target is DERIVED — from bodyweight, activity, goal and macro
// mode — so it moves on its own while the meals sit still. The meals are not
// frozen: assembleDay is pure and runs on every render, so a target move
// already re-searches the pool for the combination that fits best, and
// repair-scales the largest unpinned slot when nothing fits. That machinery
// absorbs a single step invisibly, and it should — one step of the weight
// anchor is ~12-19 kcal, and speaking about that would be a nag.
//
// WHAT IT CANNOT ABSORB is accumulation. Every option in the pool was accepted
// against slot budgets frozen at the last generation, assembly repairs at most
// ONE slot, and only on calories. A few kilos into a cut the day genuinely no
// longer fits, and today the Nutrition tab prints the gap as "60 over" with no
// account of why and no control but a full regenerate.
//
// ASHLEY'S RULINGS, 17 Sep 2026, two of them:
//   1. From four options — TELL HER AND OFFER TO REFIT. Not silently (that
//      breaks "nothing changes without a tap"), not automatically, and not by
//      swapping the meals out.
//   2. From three — STAY QUIET UNTIL THE DRIFT IS REAL, AND REFIT BY RESIZING.
//      Same meals, adjusted amounts, so the shopping list stays valid and
//      saying yes costs nothing.
//
// WHY REGENERATING WOULD BE THE WRONG TOOL, measured rather than assumed:
// handleRegenerateAllMeals costs a paid edge call, replaces the whole pool,
// clears every manual pick for the day, and leaves the grocery list naming
// ingredients for meals that no longer exist — under a caption that says it
// was built from them. Resizing touches none of that: same foods, same names,
// same picks, only the numbers move.
//
// THE TRIGGER IS THE GRADE'S OWN VERDICT, NEVER A CALORIE THRESHOLD INVENTED
// HERE. Since 11 Dec 2026 (the rulebook's Decision 4) that is meal-day-grade.ts:
// a day past green on calories or under the protein floor; the planner's
// tighter aim (assembleDay's `withinTolerance`) is no reason to offer anything.
// Asking the one module is what keeps this from disagreeing with the day line
// the first time a band moves.
// ---------------------------------------------------------------------------

import {
  assembleDay, computeSlotBudgets, skipsBreakfast,
  type PoolOption,
} from './meal-generation'
import { scaleToTarget } from './portion-scaler'
import { gradeDay } from './meal-day-grade'
import { computeMealMacros, type Macros100g } from './food-db'
import type { MealSlotName } from './meal-store'
import type { MacroTargets, UserProfile } from './types'

/** food-db speaks kcal; the rest of the app speaks calories. One conversion, here. */
const asTargets = (m: Macros100g): MacroTargets => ({
  calories: Math.round(m.kcal),
  protein: Math.round(m.protein),
  carbs: Math.round(m.carbs),
  fat: Math.round(m.fat),
})

const asMacros100g = (t: MacroTargets): Macros100g => ({
  kcal: t.calories, protein: t.protein, carbs: t.carbs, fat: t.fat,
})

export type MealPools = Partial<Record<MealSlotName, PoolOption[]>>

export interface SlotResize {
  slot: MealSlotName
  /** The meal's own name, unchanged — this is a resize, not a swap. */
  name: string
  before: MacroTargets
  after: MacroTargets
}

export interface MealRefit {
  /** Whether the day has drifted far enough to be worth saying anything about. */
  needed: boolean
  /** The day as it stands, and as it would stand after the resize. */
  before: { totals: MacroTargets; withinTolerance: boolean }
  after: { totals: MacroTargets; withinTolerance: boolean }
  /** The resized pools, ready to persist on a confirm. Identical to the input when nothing moved. */
  pools: MealPools
  /** Only the slots whose chosen meal actually changed size. */
  resized: SlotResize[]
  /** Slots left alone because the user pinned them. Named so the card can say why the fit is imperfect. */
  pinnedUntouched: MealSlotName[]
  /**
   * WHAT IT COULD NOT FIX, in plain words, or null. A resize has rails — a
   * meal cannot honestly shrink below 0.4x or grow past 2.5x — so some days
   * cannot be made to fit by portions alone. Saying so is the whole difference
   * between this and a card that claims success it did not achieve.
   */
  couldNotFix: string | null
}

export interface RefitOptions {
  mealsPerDay?: number
  /** Breakfast skipped (skipsBreakfast). */
  skipBreakfast: boolean | undefined
  includeSnacks?: boolean
  /** Slots the user pinned. Their portions are facts and are never resized. */
  pinned?: Partial<Record<MealSlotName, PoolOption>>
  softLikedFoods?: string[]
  /**
   * What the rotation counts as recently eaten for the day being judged.
   *
   * NOT OPTIONAL GARNISH. assembleDay picks a different day depending on this,
   * so a trial run without it judges the rotation's day 0 while the screen is
   * showing some other day — quoting before/after numbers for meals that are
   * not in front of the user, and potentially offering to resize a day that
   * already fits. Same class of bug as withholding softLikedFoods from the
   * shopping list.
   */
  recentNames?: Partial<Record<MealSlotName, string[]>>
}

/**
 * Would resizing help, and by how much? Pure: reads nothing, writes nothing,
 * and returns the resized pools rather than applying them, so the caller can
 * show them before the tap.
 */
export function checkMealRefit(
  pools: MealPools,
  targets: MacroTargets,
  opts: RefitOptions = { skipBreakfast: undefined },
): MealRefit {
  const { mealsPerDay, includeSnacks, skipBreakfast, pinned = {}, softLikedFoods = [], recentNames = {} } = opts

  const before = assembleDay(pools, targets, recentNames, softLikedFoods, pinned)
  const emptyResult = (reason: string | null): MealRefit => ({
    needed: false,
    before: { totals: before.totals, withinTolerance: before.withinTolerance },
    after: { totals: before.totals, withinTolerance: before.withinTolerance },
    pools, resized: [], pinnedUntouched: Object.keys(pinned) as MealSlotName[],
    couldNotFix: reason,
  })

  // THE ANTI-NAG HALF, and the reason this returns early rather than resizing
  // anyway. If the assembler says the day fits, it fits — by the same standard
  // the app uses everywhere else. A single anchor step lands here, silently,
  // which is Ashley's second ruling working as intended.
  if (gradeDay(before.totals, targets).ok) return emptyResult(null)
  // Nothing to resize is not the same as nothing wrong. A day with no meals at
  // all is a generation problem, and offering to resize it would be offering
  // something that cannot help.
  if (Object.values(pools).every(p => !p || p.length === 0)) {
    return emptyResult('There are no meals to resize yet.')
  }

  const budgets = computeSlotBudgets(targets, mealsPerDay, includeSnacks, skipBreakfast)
  const rejected: string[] = []
  /** Slots the profile's own meal split gives no share of the day to. */
  const unbudgeted: MealSlotName[] = []
  const next: MealPools = {}

  for (const slot of Object.keys(pools) as MealSlotName[]) {
    const options = pools[slot]
    if (!options || options.length === 0) { next[slot] = options; continue }
    // PINNED IS UNTOUCHABLE. Matching assembleDay, which refuses to scale a
    // pinned slot for the same reason: the user stated those portions, so they
    // are a fact about the day rather than a number the app may adjust.
    if (pinned[slot]) { next[slot] = options; continue }

    const budget = budgets[slot]
    // NO BUDGET IS NOT NOTHING TO SAY. computeSlotBudgets gives a slot a share
    // only if the profile's meal split includes it, so a snack sitting in the
    // pool of a profile that does not include snacks gets no budget — and used
    // to be skipped in silence while still counting towards the day's totals.
    // Found by reading a real screen: the card listed three meals and the
    // fourth quietly kept its old size. A resize that leaves a meal alone says
    // which one.
    if (!budget) { next[slot] = options; unbudgeted.push(slot); continue }

    next[slot] = options.map(option => {
      const scaled = scaleToTarget(
        option.ingredients,
        asMacros100g(option.macros),
        asMacros100g(budget),
      )
      if (scaled.rejectedReason) { rejected.push(option.name); return option }
      // RECOMPUTED, NOT MULTIPLIED. scaleIngredients rounds per unit — grams to
      // the nearest whole, counts to a floor of 1 — so the achieved size is not
      // the requested factor. Multiplying the old macros by that factor would
      // print a number the food was never going to deliver, which is exactly
      // the fabricated-figure rule load prescription already lives under.
      const recomputed = computeMealMacros(scaled.ingredients)
      return { ...option, ingredients: scaled.ingredients, macros: asTargets(recomputed) }
    })
  }

  const after = assembleDay(next, targets, recentNames, softLikedFoods, pinned)

  const lands = refitLands(after.totals, targets)
  const resized: SlotResize[] = []
  for (const slot of Object.keys(after.chosen) as MealSlotName[]) {
    const now = after.chosen[slot]
    const was = before.chosen[slot]
    if (!now || !was) continue
    // Reported only when the chosen meal is the SAME meal at a different size.
    // A different name here means assembly re-picked rather than resized, and
    // calling that a resize would be describing the wrong change.
    if (now.name !== was.name) continue
    if (now.macros.calories === was.macros.calories) continue
    // NO RESIZED OPTION CARRIED HERE, and that was a real dead end rather than
    // an omission: I added one on the way to a confirm that would write the
    // chosen meals slot by slot, then measured that only writing the WHOLE
    // resized pool reproduces `after` — assembly is free to pick a different
    // option, so a half-resized pool does not land where the card promised.
    // The confirm writes `pools`; this list is for the card to read.
    resized.push({ slot, name: now.name, before: was.macros, after: now.macros })
  }

  return {
    // OFFERED ONLY WHEN THE RESIZE ACTUALLY FIXES THE DAY, which is stricter
    // than "something changed" and was made stricter after measuring the goal
    // case. A goal change moves calories x1.36 while protein stays x1.00 (fat
    // loss 2,242/160g -> muscle growth 3,040/160g on the same body), so a
    // proportional resize that reaches the calorie target drags protein from
    // 157g to 239g against a 160g target — further outside the band than
    // before it started. That is not a fix, and offering it would be offering
    // harm with a Confirm button on it.
    //
    // A RESIZE ONLY EVER WORKS WHEN THE SHAPE HELD AND THE SIZE MOVED. That is
    // true of a weigh-in and an activity change, where every macro shifts with
    // bodyweight together. It is false of a goal change, which is why the goal
    // change regenerates instead — the meals there are the wrong shape, not
    // the wrong size, and no amount of portioning fixes a shape.
    //
    // FIXED MEANS THE GRADE'S GREEN (the lead's review, 11 Dec 2026): calories within 10% and protein MET, which is at
    // its floor and not past the 1.4x note. The trigger is the grade, so a success test of the planner's tighter band
    // left an amber day with no offer and no reason. A resize writes the plan, so protein past 1.4x is not counted as
    // fixed (the goal-change case above lands at 1.5x): the note is no miss on a day eaten, and no plan to write.
    needed: lands && resized.length > 0,
    before: { totals: before.totals, withinTolerance: before.withinTolerance },
    after: { totals: after.totals, withinTolerance: after.withinTolerance },
    pools: next,
    resized,
    pinnedUntouched: Object.keys(pinned) as MealSlotName[],
    couldNotFix: describeResidue(lands, rejected, Object.keys(pinned) as MealSlotName[], unbudgeted),
  }
}

/** A resized day counts as fixed: calories green and protein met (at its floor, not past the 1.4x note). */
function refitLands(totals: MacroTargets, targets: MacroTargets): boolean {
  const g = gradeDay(totals, targets)
  return g.calories === 'green' && g.protein === 'met'
}

/**
 * The honest half. Null when the refit lands the day inside tolerance with
 * nothing left over; otherwise one sentence naming what is still off and why,
 * in the terms a person would use.
 */
function describeResidue(
  /** The resized day is green by the grade with protein met (refitLands). */
  fits: boolean,
  rejected: string[],
  pinnedSlots: MealSlotName[],
  unbudgeted: MealSlotName[],
): string | null {
  if (fits && rejected.length === 0 && unbudgeted.length === 0) return null

  // A PIN IS THE MOST LIKELY REASON AND THE ONE WORTH NAMING FIRST, because
  // it is the only one the reader can act on: unpin it, or accept the miss.
  if (!fits && pinnedSlots.length > 0) {
    return `Resizing gets close but not all the way — the meals you pinned stay exactly as you set them, so there is only so far the rest can move.`
  }
  if (!fits) {
    return `Resizing gets close but not all the way. Some of these meals are the wrong shape for your new numbers rather than the wrong size, so portions alone cannot finish the job.`
  }
  // A SLOT YOUR MEAL SPLIT DOES NOT COVER, named first among the tolerance-
  // reached cases because it is the one with an obvious fix: it is a setting,
  // not a limit of portioning.
  if (unbudgeted.length > 0) {
    const names = unbudgeted.join(' and ')
    return `Everything fits now except your ${names} — your meal split doesn't give ${unbudgeted.length === 1 ? 'it' : 'them'} a share of the day, so ${unbudgeted.length === 1 ? 'it stays' : 'they stay'} exactly as before.`
  }
  // Tolerance reached, but something could not be scaled honestly. Still worth
  // saying: the day fits and one meal is not the size it should be.
  return rejected.length === 1
    ? `Everything fits now except ${rejected[0]}, which would have had to change size too far to be a sensible portion.`
    : `Everything fits now except ${rejected.length} meals that would have had to change size too far to be sensible portions.`
}

/**
 * Does this profile's day need a refit? The thin wrapper App and the coach both
 * call, so neither has to know how the decision is made.
 */
export function refitNeeded(
  pools: MealPools,
  targets: MacroTargets | null,
  profile: Pick<UserProfile, 'meals_per_day' | 'include_snacks' | 'breakfast_style'>,
  pinned?: Partial<Record<MealSlotName, PoolOption>>,
): boolean {
  if (!targets) return false
  return checkMealRefit(pools, targets, {
    mealsPerDay: profile.meals_per_day,
    skipBreakfast: skipsBreakfast(profile),
    includeSnacks: profile.include_snacks,
    pinned,
  }).needed
}

// ---------------------------------------------------------------------------
// SAYING NO, AND HAVING THAT REMEMBERED
// ---------------------------------------------------------------------------
// Ashley's first ruling has a quiet half: an offer that reappears on every
// load after she declined it is not an offer, it is a nag. The other two
// standing offers (weight basis, beat-target) persist their answer in a table
// — the right shape for a decision that changes a PLAN. This one gates a
// nudge, so it follows goal-proximity.ts instead and stays device-local.
//
// KEYED ON THE TARGETS, NOT ON A DATE OR AN ID, and that is the whole design.
// "I don't want my meals resized" is only ever true of the numbers that were
// on screen when she said it. When the target moves again the key changes, the
// decline no longer matches, and the app is free to ask about the NEW gap —
// which is exactly right, and is the behaviour a per-profile flag would have
// silently prevented for ever.
const DECLINED_KEY_PREFIX = 'fitplan_meal_refit_declined_v1'

/** The identity of a decline: whose day, and against which numbers. */
const declineKey = (profileId: string, targets: MacroTargets): string =>
  `${DECLINED_KEY_PREFIX}:${profileId}:${Math.round(targets.calories)}-${Math.round(targets.protein)}-${Math.round(targets.carbs)}-${Math.round(targets.fat)}`

export function isRefitDeclined(profileId: string, targets: MacroTargets | null): boolean {
  if (!targets) return false
  try {
    return localStorage.getItem(declineKey(profileId, targets)) === '1'
  } catch {
    // Best-effort, same as every other dismissal in the app: a storage that
    // refuses to read means the offer can appear again, never that it is
    // suppressed by accident.
    return false
  }
}

export function declineRefit(profileId: string, targets: MacroTargets | null): void {
  if (!targets) return
  try {
    localStorage.setItem(declineKey(profileId, targets), '1')
  } catch { /* best-effort — a failed decline just means the offer can return */ }
}
