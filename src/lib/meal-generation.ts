// ---------------------------------------------------------------------------
// MEAL GENERATION (M1) — pool builder: AI proposes, code verifies & enforces
// ---------------------------------------------------------------------------
// generate-meals (the edge function) is a pure proposal engine: given slot
// macro budgets, it returns named dishes with quantified ingredient strings.
// It is NOT trusted for macros or dietary safety — every proposal goes
// through this module's verification pipeline before it's allowed anywhere
// near meal_plan_slots:
//
//   1. Parse ingredient strings -> structured lines (portion-scaler.ts)
//   2. Resolve every line against food-db.ts; reject if resolved-mass
//      coverage < MIN_COVERAGE (an under-resolved meal's real macros are
//      unknowable, not just imprecise)
//   3. validateMealAgainstDiet — any violation rejects outright (diet-rules.ts
//      fails closed on unresolved ingredients too, so this also catches most
//      cases 2 already caught, redundantly and intentionally)
//   4. Compute REAL macros from food-db — the AI's own claimed numbers are
//      never read, only its ingredient list
//   5. Scale portions to the slot budget (portion-scaler.ts); an absurd
//      scale factor (>2.5x or <0.4x) rejects rather than forcing
//   6. Recompute macros on the SCALED ingredients and require the result
//      within CALORIE_TOLERANCE of target calories and at/above target
//      protein
//
// A proposal surviving all six is accepted into a slot's pool. Filling a
// pool is bounded-retry (a few generation rounds, not infinite) — a slot
// that can't reach its target pool size keeps whatever passed and logs the
// shortfall; it is never padded with a placeholder claiming false macros.
// ---------------------------------------------------------------------------

import { isSimpleDish, mayAddComplicated, namesOfLines } from './meal-effort'
import { checkMethod, type MethodRules } from './meal-method-check'
import { supabase, resolveEnv } from './supabase'
import { computeMealMacros, kindsItCouldBe, lookupIngredient, toTasteLine, type Macros100g } from './food-db'
import { asWeighedLines } from './as-weighed'
import { validateMealAgainstDiet } from './diet-rules'
import { containsPhrase } from './meal-ingredients'
import { parseIngredientLines, scaleToTarget, isWithinCalorieTolerance, meetsProteinFloor, settlePieces, unrealisticPlate, MIN_SCALE_FACTOR, MAX_SCALE_FACTOR } from './portion-scaler'
import type { MacroTargets, CookingTimePreference, BreakfastStyle } from './types'
import { getPools, USER_REQUESTED_TAG, FAVOURITE_TAG, MY_MEAL_TAG, type MealSlotName } from './meal-store'
import { isMissingColumnError } from './missing-column'
import { tagsNewFrom, tagsPinOnly } from './meal-new-from'
import { dishKeysFor, dishKeyOf } from './meal-dish-identity'
import { chooseFromLibrary, loadMealLibrary, sinksAsStandIn, STAND_IN_FLOOR } from './meal-library'
import { MIN_COVERAGE } from './meal-costing'
import { MENU_SIZE, menuForSlot } from './meal-menu'
import { dayGradeLabel, gradeMiss } from './meal-day-grade'
/**
 * SEVEN OPTIONS A MEAL — Ashley's ruling, 28 Sep 2026, from three options
 * (keep five, seven, ten). At five, a week of 28 servings was 11 dishes and
 * about 3 of every 4 remaining next-day repeats were FORCED: the pool simply
 * had no other dish that fitted the day. Measured on the modelled pools
 * (measure:meal-repeats): seven gives about 15 dishes a week, next-day
 * repeats roughly halved, and more days on target, not fewer. Ten was
 * rejected as twice the generation for a little more.
 */
/**
 * THE SHARE OF ITS MEAL'S PROTEIN A DAY-TESTED DISH MUST CARRY (15 Nov 2026, the coeliac nurse: a vegan, gluten-free
 * lunch had to carry about 7.6 g of protein per 100 kcal, which our library's bean, lentil and grain dishes do not).
 * Only for a meal that would otherwise be EMPTY (the library fallback), and only for a dish that also lands a whole day
 * on target (protein 0.95-1.10x of the day), so the day's protein is unchanged and nobody else's pools move.
 * MEASURED in measure:empty-meals: the nurse's lunches 2 -> 3, dinners 6 -> 7; the other diets unchanged.
 */
export const DAY_TESTED_PROTEIN_FLOOR = 0.85

export const DEFAULT_POOL_SIZE = 7
export const MAX_GENERATION_ROUNDS = 3

/**
 * HOW DEEP A MEAL'S POOL GROWS FROM THE LIBRARY (9 Nov 2026; Ashley: "We need a much deeper pool of meals to choose
 * from not only 14"). Every library dish that passes her checks and lands a day, up to this many a meal. A ceiling,
 * not a target, set by what a phone carries: the start-up copy (boot-cache.ts) is dropped whole past 1.5 MB, and a
 * full deep pool is about 224 kB of it (measured 9 Nov 2026: 400 dishes, about 560 characters each). The day
 * picker never searches the pool, only a week's menu (meal-menu.ts), so this number costs nothing at serving time.
 */
export const DEEP_POOL_SIZE = 100

/** How many pool rows a refit re-portions at once (persistResizedPools). */
const RESIZE_WRITES_AT_ONCE = 8

const ALL_SLOTS: MealSlotName[] = ['breakfast', 'lunch', 'dinner', 'snack']

/** Ratios of the daily target each active slot gets, by meals-per-day (snack-less base case). Mirrors the interim placeholder plan's SLOT_RATIOS but keyed to this module's slot set. */
const BASE_RATIOS: Record<2 | 3 | 4, Partial<Record<MealSlotName, number>>> = {
  // Two meals are breakfast and dinner (his ruling 14 Nov 2026, "A"), unless breakfast is skipped: see TWO_MEALS_NO_BREAKFAST.
  2: { breakfast: 0.45, dinner: 0.55 },
  // LUNCH AND DINNER EQUAL (his "Build it", 24 Nov 2026; the split is mine, CSCS). Every macro takes the meal's calorie
  // share, and lunch was 0.40, so lunch carried 36% of the day's protein with a snack: a 67 g lunch on a 188 g day
  // (about 240 g of raw tuna), and last night's dinner came back as a lunch a third bigger. Protein spread across the
  // day's meals serves muscle better than one big serving (Areta 2013, Mamerow 2014, Schoenfeld & Aragon 2018).
  // Measured (measure:meal-protein-spread, real library, 28 days, leftovers on): his lunch 72 -> 63 g on average, the
  // largest meal anyone is served 86 -> 75 g, days on target 99% -> 100%, pools unchanged. An exactly even split of
  // protein was measured too and NOT kept: 3 g more off lunch, for a heavier breakfast and a fifth fewer breakfasts
  // (vegan 53 -> 40). Cook once, eat twice is two equal portions; the day's calories are unchanged.
  3: { breakfast: 0.30, lunch: 0.35, dinner: 0.35 },
  4: { breakfast: 0.25, lunch: 0.30, dinner: 0.30, snack: 0.15 },
}

/**
 * TWO MEALS WITH BREAKFAST SKIPPED ARE LUNCH AND DINNER (Sal/Margaret, 14 Nov 2026). "Usually skip" breakfast only ever
 * told the meal writer to make breakfast "extremely light" while the day still gave it 45% of the calories, so a light
 * breakfast could never land the day. With three or four meals a day the answer keeps its old meaning (a light
 * breakfast): he asked for that many meals.
 */
const TWO_MEALS_NO_BREAKFAST: Partial<Record<MealSlotName, number>> = { lunch: 0.45, dinner: 0.55 }

/** Does this profile skip breakfast? The one reading of the answer every surface that sizes a day passes on. */
export function skipsBreakfast(profile: { breakfast_style?: string | null } | null | undefined): boolean {
  return profile?.breakfast_style === 'skip'
}

function scaleTargets(targets: MacroTargets, ratio: number): MacroTargets {
  return {
    calories: Math.round(targets.calories * ratio),
    protein: Math.round(targets.protein * ratio),
    carbs: Math.round(targets.carbs * ratio),
    fat: Math.round(targets.fat * ratio),
  }
}

/**
 * Slot budgets for a day, derived from daily targets + meals_per_day +
 * include_snacks. mealsPerDay outside {2,3,4} falls back to 3 (the onboarding
 * default). include_snacks on a 2/3-meal profile carves out a flat 10% for a
 * snack slot and proportionally shrinks the others to make room for it;
 * 4-meal profiles already have a snack slot in their base ratios, so an
 * explicit "no snacks" there does the symmetric thing — removes it and gives
 * its share back to the other slots, rather than being silently ignored.
 */
export function computeSlotBudgets(
  targets: MacroTargets,
  mealsPerDay: number | undefined,
  includeSnacks: boolean | undefined,
  /** Required on purpose (undefined allowed): every caller must say, or two surfaces size two different days. */
  skipBreakfast: boolean | undefined,
): Partial<Record<MealSlotName, MacroTargets>> {
  const mpd: 2 | 3 | 4 = mealsPerDay === 2 ? 2 : mealsPerDay === 4 ? 4 : 3
  let ratios: Partial<Record<MealSlotName, number>> = { ...(mpd === 2 && skipBreakfast ? TWO_MEALS_NO_BREAKFAST : BASE_RATIOS[mpd]) }

  if (includeSnacks && ratios.snack == null) {
    const snackShare = 0.10
    const scale = 1 - snackShare
    const scaled: Partial<Record<MealSlotName, number>> = {}
    for (const slot of Object.keys(ratios) as MealSlotName[]) {
      scaled[slot] = (ratios[slot] ?? 0) * scale
    }
    scaled.snack = snackShare
    ratios = scaled
  } else if (includeSnacks === false && ratios.snack != null) {
    // Only mealsPerDay=4 reaches here (2/3 never carry a base snack slot, so
    // this branch is a no-op for them either way). A profile that explicitly
    // declined snacks was still getting BASE_RATIOS[4]'s hardcoded 15% snack
    // — measured live, not theoretical. Redistribute it proportionally
    // across the remaining slots, the mirror image of the add path above.
    const snackShare = ratios.snack
    const nonSnackEntries = (Object.entries(ratios) as [MealSlotName, number][]).filter(([slot]) => slot !== 'snack')
    const nonSnackTotal = nonSnackEntries.reduce((sum, [, r]) => sum + r, 0)
    const redistributed: Partial<Record<MealSlotName, number>> = {}
    for (const [slot, r] of nonSnackEntries) {
      redistributed[slot] = r + (r / nonSnackTotal) * snackShare
    }
    ratios = redistributed
  }

  const budgets: Partial<Record<MealSlotName, MacroTargets>> = {}
  for (const slot of ALL_SLOTS) {
    const ratio = ratios[slot]
    if (ratio != null) budgets[slot] = scaleTargets(targets, ratio)
  }
  return budgets
}

/** Does a day of theirs have a snack to put something in? The plan's own split says. */
export const hasSnackSlot = (p: { meals_per_day?: number; include_snacks?: boolean }): boolean =>
  computeSlotBudgets({ calories: 0, protein: 0, carbs: 0, fat: 0 }, p.meals_per_day, p.include_snacks, undefined).snack != null

export interface PoolOption {
  slot: MealSlotName
  name: string
  ingredients: { name: string; quantity: number; unit: string }[]
  macros: MacroTargets
  tags: string[]
  /**
   * How to cook it — technique only, never amounts. OPTIONAL on purpose: pools
   * stored before this existed have none, and several option builders
   * (custom meals, a food added or swapped within a meal) legitimately produce
   * a meal with no method at all. An absent method renders as no method, which
   * is honest; a wrong one would not be.
   */
  prep?: string
  /**
   * Set when this option breaks one of her CURRENT restrictions or foods to
   * avoid: a meal kept from before the change (a heart, or one she asked for
   * by name, survives a regenerate unchecked). Derived fresh on every render
   * (markRestrictionBreakers) and never persisted. What it does: a like never
   * favours this option, so "they never override what you avoid" stays true.
   * What it does NOT do: take the meal off the plan. That is the older,
   * separate question of kept meals that break a later restriction, and it
   * is in the allergen path, so it is not changed here.
   */
  breaksRestriction?: true
  /**
   * Set when this option is a portion of another slot's meal — today's lunch
   * being last night's dinner, under the batch-cooking preference.
   *
   * NEVER PERSISTED, and that is deliberate rather than an omission: a
   * leftover is derived fresh from the rotation on every render, exactly as
   * the rest of the assembled day is, so storing one would create a second
   * copy that could disagree with the dinner it came from. It exists so the
   * card can SAY where the meal came from — a repeat the app cannot explain
   * is indistinguishable from the repeat bug fixed the same morning.
   */
  leftoverFrom?: MealSlotName
  /**
   * Set on tonight's dinner when tomorrow's lunch is going to be a portion of
   * it, so the card can promise the repeat BEFORE it happens rather than
   * explaining it afterwards. Derived, never persisted, for the same reason
   * `leftoverFrom` is.
   */
  reusedTomorrow?: boolean
  /**
   * WHAT TO KEEP FOR TOMORROW'S LUNCH, line by line (runs 7-10, H37, 20 Oct 2026): set beside `reusedTomorrow`, the
   * leftover lunch's own ingredient lines, so the dinner card can say "cook X in all, keep Y" from one batch. The lunch
   * takes the lunch's share of the day, so it can be bigger than the dinner; this makes that a fact on the card rather
   * than a surprise the next day. Derived, never persisted.
   */
  keepForTomorrow?: PoolOption['ingredients']
  /**
   * SET WHEN A SWAP HELD THIS DISH AND RE-SIZED IT (runs 3-4, M34): the factor
   * applied to the planned dish. Derived, never persisted. Read by today's
   * fit-around-what-was-eaten so the two re-sizes together stay inside her
   * "about 25% either way" of the dish as planned.
   */
  heldBy?: number
  /**
   * COOKED FOR HIM ELSEWHERE (Ashley, 11 Nov 2026, meals-elsewhere.ts): 'assumed' is that meal's own share of his day
   * with no foods, derived and never stored; 'estimate' is a menu he told the coach. Either way the meal is fixed:
   * never resized, never shopped for, never the source of a leftover. Read through elsewhereState, which also knows
   * a stored estimate by its tag.
   */
  elsewhere?: 'assumed' | 'estimate'
}

export interface RawProposal {
  slot: string
  name: string
  ingredients: string[]
  prep: string
  cuisine: string
}

/** What the generator is told she likes. */
export interface SteeringLikes {
  foods: string[]
  favouriteMeals: string[]
}

/**
 * HER LIKES, MINUS ANYTHING THE APP WOULD REFUSE ANYWAY — before the generator
 * hears them.
 *
 * A like never outranks a restriction or a dislike: verifyProposal still
 * rejects any proposal that breaks one, whatever the prompt said. But asking
 * the generator for peanut butter on behalf of someone who is peanut-free
 * spends a paid round on dishes that are refused on arrival, and is the
 * wrong thing to have asked in the first place. So a like is left out when
 * it matches a disliked food by the same matcher the dislike filter uses,
 * or when it is a food the database knows and a restriction forbids. A like
 * the database does not know ("Thai curry") is kept: it names a kind of
 * dish, and the dish that comes back is checked like any other.
 */
export function steeringLikes(likedFoods: string[], favouriteMeals: string[], dislikedFoods: string[], dietaryPreferences: string[]): SteeringLikes {
  // ONE DIRECTION ONLY: the like contains what she avoids ("mushroom risotto"
  // against "mushroom"), with the like itself as its own ingredient so a
  // category dislike reaches it through the food database's tags ("salmon"
  // against "fish"). Never the reverse: "chicken" is not inside "chicken
  // liver" in any sense that matters, and dropping a broad like because a
  // narrower dislike mentions it would silently lose the like.
  const clashes = (phrase: string) => {
    if (dislikedFoods.some(d => containsPhrase(phrase, [phrase], d))) return true
    if (dietaryPreferences.length > 0 && lookupIngredient(phrase)) {
      return !validateMealAgainstDiet([{ name: phrase, quantity: 100, unit: 'g' }], dietaryPreferences).ok
    }
    return false
  }
  const clean = (xs: string[]) => {
    const seen = new Set<string>()
    const out: string[] = []
    for (const raw of xs) {
      const x = raw.trim()
      const key = x.toLowerCase()
      if (!x || seen.has(key)) continue
      seen.add(key)
      if (!clashes(x)) out.push(x)
    }
    return out
  }
  return { foods: clean(likedFoods), favouriteMeals: clean(favouriteMeals) }
}

/**
 * THE MOST DISHES ONE REQUEST ASKS FOR. The meal function's reply has a fixed
 * length, and a reply cut off mid-dish cannot be read at all, so the WHOLE
 * round is lost, not its last dish. Every round asks the same size, so a
 * plan that overflows once overflows three times and arrives empty. 28 is
 * what the first round asked for at five options a meal with three meals and
 * a snack (seven a slot, spares included), the size live plans have come back
 * whole from. Seven options asks 36, which goes as two requests sent at once
 * instead: each well inside the limit, and quicker than one long reply.
 */
export const MAX_DISHES_PER_REQUEST = 28

/**
 * Splits one round's per-slot counts into as few requests as keep each at or
 * under `max` dishes, as evenly as possible (two requests of 18, never 27 and
 * 9, because the longest reply sets how long the round takes). A slot is
 * never split across requests: the model is asked for "N different dishes"
 * per slot, and two halves of that would not know about each other.
 */
export function splitSlotRequests(
  slotCounts: Partial<Record<MealSlotName, number>>,
  max = MAX_DISHES_PER_REQUEST,
): Partial<Record<MealSlotName, number>>[] {
  const slots = (Object.entries(slotCounts) as [MealSlotName, number][]).filter(([, n]) => n > 0)
  const total = slots.reduce((sum, [, n]) => sum + n, 0)
  if (total === 0) return []
  const bySize = [...slots].sort((a, b) => b[1] - a[1])
  for (let parts = Math.max(1, Math.ceil(total / max)); parts <= slots.length; parts++) {
    const chunks: [MealSlotName, number][][] = Array.from({ length: parts }, () => [])
    const sums = new Array<number>(parts).fill(0)
    for (const entry of bySize) {
      const k = sums.indexOf(Math.min(...sums))
      chunks[k].push(entry)
      sums[k] += entry[1]
    }
    const fits = chunks.every((c, k) => sums[k] <= max || c.length === 1)
    if (fits || parts === slots.length) {
      // Each request keeps the slots in the order they were asked for.
      const order = slots.map(([s]) => s)
      return chunks
        .filter(c => c.length > 0)
        .map(c => Object.fromEntries([...c].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])))) as Partial<Record<MealSlotName, number>>[]
    }
  }
  return [Object.fromEntries(slots)]
}

async function requestProposals(
  slotCounts: Partial<Record<MealSlotName, number>>,
  budgets: Partial<Record<MealSlotName, MacroTargets>>,
  dietaryPreferences: string[],
  cookingTimePreference: CookingTimePreference | undefined,
  favoriteCuisines: string[],
  dislikedFoods: string[],
  breakfastStyle: BreakfastStyle | undefined,
  profileId: string,
  likes: SteeringLikes = { foods: [], favouriteMeals: [] },
): Promise<RawProposal[]> {
  const slots = (Object.entries(slotCounts) as [MealSlotName, number][])
    .filter(([, count]) => count > 0)
    .map(([slot, count]) => {
      const budget = budgets[slot]!
      return { slot, calories: budget.calories, protein: budget.protein, carbs: budget.carbs, fat: budget.fat, count }
    })

  if (slots.length === 0) return []

  // Dual-context env resolution (browser Vite vs. a plain-Node tsx script —
  // the quality harness calls this same pipeline outside Vite) mirrors
  // supabase.ts's own resolveClient, which needed the identical fallback.
  const env = resolveEnv()
  const apiUrl = `${env.VITE_SUPABASE_URL}/functions/v1/generate-meals`
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 45000)
  try {
    // Surfacing round — this used to swallow EVERY failure (non-ok HTTP,
    // network exception, abort/timeout, malformed body) into a bare `[]`,
    // which made "the AI genuinely proposed nothing" and "the call never
    // happened" indistinguishable to every caller above this function. Now
    // only a genuinely empty/malformed `meals` array resolves to `[]` — that
    // IS a completed call, just one with nothing usable in it. Everything
    // else throws, so generateMealPools' generatorReached flag means what it
    // says: at least one round's call actually completed.
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        // Keys the per-caller side of the spend cap (audit §1.3). Without it
        // every request from every user counts against one shared IP bucket,
        // which would throttle a household or an office off one person's use.
        profile_id: profileId,
        slots,
        dietary_preferences: dietaryPreferences,
        cooking_time_preference: cookingTimePreference,
        favorite_cuisines: favoriteCuisines,
        disliked_foods: dislikedFoods,
        breakfast_style: breakfastStyle,
        // Steering, like the cuisines: the generator is ASKED to build some
        // options around them, and verifyProposal still decides what is
        // accepted. Already cleared of anything clashing — see steeringLikes.
        liked_foods: likes.foods,
        favourite_meals: likes.favouriteMeals,
      }),
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`generate-meals responded ${response.status}`)
    const data = await response.json()
    return Array.isArray(data.meals) ? data.meals : []
  } finally {
    clearTimeout(timeout)
  }
}

function macrosToTargets(m: Macros100g): MacroTargets {
  return { calories: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat }
}

// ---------------------------------------------------------------------------
// Slot appropriateness (meal-realism round) — the generate-meals prompt now
// steers toward slot-correct dishes (SLOT_GUIDANCE in the edge function), but
// prompt steering is a nicety, not a guard (same split as diet-rules.ts vs
// buildDietarySafetyBlock). This keyword heuristic is the actual reject gate.
// No keyword list is exhaustive, so it only rejects CLEAR mismatches — a dish
// name/prep that reads unmistakably as a heavy dinner dish landing in
// breakfast, or a multi-component dish landing in snack. Ambiguous cases pass
// through: a false reject just costs a generation round, a false accept is a
// realism nit, not a safety issue, so this errs permissive.
// ---------------------------------------------------------------------------
const DINNER_STYLE_KEYWORDS = [
  'curry', 'stew', 'casserole', 'roast', 'bourguignon', 'tagine', 'braised',
  'biryani', 'paella', 'risotto', 'lasagna', 'moussaka', 'goulash',
  'chili con carne', 'pot pie', "shepherd's pie", 'cottage pie', 'ramen',
  'pho', 'schnitzel', 'mapo tofu', 'pad thai', 'gochujang', 'bibimbap', 'jambalaya',
]

const BREAKFAST_SIGNAL_KEYWORDS = [
  'egg', 'oat', 'yog', 'toast', 'pancake', 'waffle', 'smoothie', 'granola',
  'muffin', 'hash brown', 'omelette', 'omelet', 'frittata', 'shakshuka',
  'porridge', 'cereal', 'bagel', 'crepe',
]

const MAX_SNACK_INGREDIENTS = 5

// ---------------------------------------------------------------------------
// Cuisine coherence (meal-realism round) — mirrors generate-meals/index.ts's
// FAMILIAR_CUISINES/EXOTIC_CUISINES split. Kept in sync by hand: the edge
// function is a separate Deno deploy target with no shared import surface
// with src/lib. Used to cap POOL COMPOSITION, not to reject a proposal
// outright — an exotic dish is a perfectly fine proposal, just not more than
// one per slot's pool (see the exotic-cap check in generateMealPools below).
// ---------------------------------------------------------------------------
export const EXOTIC_CUISINES = new Set([
  'Thai', 'Middle Eastern (Persian, Moroccan)', 'Korean', 'Indian (North Indian, South Indian)',
  'Caribbean (Jamaican, Cuban)', 'Japanese', 'Vietnamese', 'Ethiopian',
  'Spanish (Basque, Catalan)', 'Brazilian', 'West African (Nigerian, Ghanaian)',
  'Peruvian', 'Filipino', 'Georgian', 'Cajun / Creole', 'Scandinavian (Nordic)',
])

/** tags[0] is always the cuisine (see verifyProposal) — undefined/'' cuisine never counts as exotic. */
export function isExoticOption(option: PoolOption): boolean {
  return EXOTIC_CUISINES.has(option.tags[0] ?? '')
}

/** Returns a rejection reason, or null if the proposal reads as fitting its slot. */
export function checkSlotAppropriate(
  name: string,
  prep: string,
  slot: MealSlotName,
  ingredientCount: number,
): string | null {
  const lower = `${name} ${prep}`.toLowerCase()

  if (slot === 'breakfast') {
    const isDinnerStyle = DINNER_STYLE_KEYWORDS.some(kw => lower.includes(kw))
    const hasBreakfastSignal = BREAKFAST_SIGNAL_KEYWORDS.some(kw => lower.includes(kw))
    if (isDinnerStyle && !hasBreakfastSignal) {
      return 'reads as a dinner-style dish, not breakfast food'
    }
  }

  if (slot === 'snack' && ingredientCount > MAX_SNACK_INGREDIENTS) {
    return `${ingredientCount} ingredients is too composed to be a snack (snacks should be simple — yoghurt, a shake, nuts, fruit+protein, a bar)`
  }

  return null
}

/**
 * A quantity of FOOD appearing in prose: a number followed by a mass or volume
 * unit. Deliberately does not match times ("simmer for 10 minutes") or oven
 * temperatures ("200C"), which are not amounts of an ingredient and are the
 * most useful things a method can tell you.
 */
const FOOD_QUANTITY_IN_PROSE =
  /\b\d+(?:[.,]\d+)?\s*(?:g|gram|grams|kg|kilo|kilos|kilogram|kilograms|ml|millilitre|millilitres|milliliter|milliliters|l|litre|litres|liter|liters|tbsp|tablespoon|tablespoons|tsp|teaspoon|teaspoons|oz|ounce|ounces|lb|lbs|pound|pounds|cup|cups)\b/i

/**
 * The method, if it is safe to show beside the ingredient list — otherwise
 * nothing.
 *
 * WHY A METHOD CAN BE UNSAFE. The model proposes roughly the right portions
 * and `scaleToTarget` then multiplies every ingredient to hit the slot budget,
 * by as much as 2.5x. A method that says "fry the 200g of chicken" is
 * therefore describing an amount the ingredient list beside it no longer
 * contains — the app printing a number it did not verify, next to numbers it
 * did. That is the thing load-prescription.ts forbids in its own domain and
 * the reason this exists.
 *
 * THE WHOLE METHOD GOES, NOT THE OFFENDING SENTENCE. Removing one step leaves
 * instructions that skip something; a meal with no method is a smaller loss
 * than a meal whose method quietly disagrees with its own ingredients. The
 * generation prompt asks for technique without amounts, so this should be the
 * rare case rather than the common one — but the prompt is a request to a
 * model and this is the check.
 */
export function methodSafeToShow(prep: string | undefined): string {
  const text = (prep ?? '').trim()
  if (text.length === 0) return ''
  return FOOD_QUANTITY_IN_PROSE.test(text) ? '' : text
}

/**
 * The method as it may be shown to THIS person: the amount rule above, then
 * the check on what the steps name (meal-method-check.ts, 11 Oct 2026): a
 * method naming a food she must not eat, or a food the dish does not have, is
 * not shown, and the meal stays. Called at verification and again at display,
 * the way the dietary re-check runs twice, so a restriction added after a meal
 * was made hides its steps at once.
 */
export function methodToShow(prep: string | undefined, ingredients: readonly (string | { name: string })[], rules: MethodRules = {}): string {
  const safe = methodSafeToShow(prep)
  if (!safe) return ''
  return checkMethod(safe, ingredients.map(i => (typeof i === 'string' ? i : i.name)), rules).text
}

/**
 * Runs one proposal through the full verification pipeline. Returns the
 * accepted PoolOption, or null with a logged reason if it fails any stage.
 */
/** Exported so tests (and the vegan-fixture rejection test in particular) can run a synthetic AI proposal through the exact verification pipeline without hitting the network. */
export function verifyProposal(
  proposal: RawProposal,
  slot: MealSlotName,
  budget: MacroTargets,
  dietaryPreferences: string[],
  rejectLog: string[],
  dislikedFoods: string[] = [],
  /**
   * Surfacing round — mirrors rejectLog's shared-mutable-array idiom rather
   * than widening the return type, since there's a single call site. A Set
   * because every proposal in every round hits the identical unrecognised
   * value(s) for as long as the profile stays broken — generateMealPools
   * dedupes for free by using one Set across the whole run.
   */
  unrecognisedOut?: Set<string>,
  /**
   * CUSTOM-MEAL MODE — the user's own stated portions are facts, not
   * suggestions (Ashley, 1 Sep 2026: the app should ask how much of each
   * food she's having and calculate, not decide for her). keepPortions
   * skips exactly two stages: scaleToTarget, and the slot-budget calorie/
   * protein bands — the day-level rebalance in assembleDay (pinned slots)
   * is what fits the rest of the day around this meal instead.
   *
   * WHAT IT NEVER SKIPS, and the reason the mode lives INSIDE this function
   * rather than beside it: ingredient resolution, the coverage floor, the
   * dislike filter and validateMealAgainstDiet. A parallel "custom" path
   * with its own subset of the checks is how the almond butter got through
   * the swap path — one pipeline, one place to be wrong.
   *
   * checkSlotAppropriate is also skipped in this mode: it polices what the
   * GENERATOR proposes for a slot, and the user's own usual breakfast is
   * not the generator's business.
   */
  keepPortions = false,
  /**
   * A SHARE OF THE MEAL'S PROTEIN A DISH MAY CARRY (15 Nov 2026, the coeliac nurse). 1 everywhere except a dish that
   * must also land a whole day on target (the library's mustFit path): there the day's own protein band is the guard,
   * so a dish a little under its meal's share is fine when the other meals carry the rest.
   */
  proteinFloorFactor = 1,
): PoolOption | null {
  // ONE STATE (18 Oct 2026, runs 7-10, H36/M64): every line a new dish carries is weighed raw or dry, at the weight
  // that carries the same energy, so the card, the day, the leftovers and the list all see the state it is bought in.
  // A seasoning with no amount is kept as a pinch of it (18 Nov 2026, food-db.ts toTasteLine), never asked about.
  const parsed = asWeighedLines(parseIngredientLines(proposal.ingredients)).map(toTasteLine)
  if (parsed.length === 0) {
    rejectLog.push(`[${slot}] "${proposal.name}": no ingredients parsed`)
    return null
  }

  const slotIssue = keepPortions ? null : checkSlotAppropriate(proposal.name, proposal.prep, slot, parsed.length)
  if (slotIssue) {
    rejectLog.push(`[${slot}] "${proposal.name}": not slot-appropriate — ${slotIssue}`)
    return null
  }

  // Onboarding's disliked_foods is a hard filter, not steering (favorite
  // cuisines/breakfast_style only nudge the prompt) — substring match
  // against the parsed ingredient names, same fail-permissive spirit as
  // checkSlotAppropriate: a food the user didn't actually use isn't matched
  // just because it shares a common word, but we don't try to be clever
  // about it either (e.g. "mushroom" disliked also rejects "mushroom soup").
  if (dislikedFoods.length > 0) {
    // ONE matcher, shared with the coach's reader and the swap path.
    // This was its own inline `n.includes(food)` — a third copy of the rule,
    // and the one that decided what got GENERATED. When containsPhrase
    // learned plurals and category words (audit §2.3) this copy would not
    // have, so "no dairy" would have kept cheese out of a swap and let it
    // straight into a freshly generated pool. Two copies of a filter is how
    // the almond butter got through; three would have been worse.
    const names = parsed.map(l => l.name)
    const hit = dislikedFoods.find(food => food.trim() && containsPhrase(proposal.name, names, food))
    if (hit) {
      rejectLog.push(`[${slot}] "${proposal.name}": contains disliked food "${hit}"`)
      return null
    }
  }

  const computed = computeMealMacros(parsed)
  // AN AMOUNT THAT CANNOT BE UNDERSTOOD REFUSES THE MEAL, in every mode (1 Oct 2026; her ruling: "understood" means
  // the food AND the amount). Coverage cannot see this: it is weighted by mass, and an unread amount has no
  // trustworthy mass, so a meal with 8 oz of chicken read as 8 g scored 99% covered with 70 g of protein missing.
  // keepPortions is no exception: her own amounts are facts, so one the app cannot read is asked about, never costed.
  if (!computed.amountsUnderstood) {
    rejectLog.push(`[${slot}] "${proposal.name}": an amount could not be read — ${computed.unreadAmounts.map(l => `"${l}"`).join('; ')}`)
    return null
  }
  if (computed.coverage < MIN_COVERAGE) {
    // A FOOD ASKED ABOUT FOR ITS KIND THAT IS OUT WHATEVER THE ANSWER (10 Nov 2026, bare "calamari" for someone
    // shellfish-free). The uncounted line would be reported as a coverage gap and he would be asked "breaded or
    // plain?" about a food neither answer lets him eat. The definite clash is the reason, so it is the one logged.
    const outEitherWay = validateMealAgainstDiet(parsed, dietaryPreferences).violations.filter(v => !v.unidentified && kindsItCouldBe(v.ingredient) != null)
    if (outEitherWay.length > 0) {
      rejectLog.push(`[${slot}] "${proposal.name}": diet violation(s) — ${outEitherWay.map(v => v.reason).join('; ')}`)
      return null
    }
    // Two different gaps, kept apart so the sentence built from this line can
    // tell them apart: a food the table does not know, and a known food whose
    // AMOUNT could not be read ("2 hummus", "1 bowl pasta").
    const unknownFoods = computed.unmatched.filter(n => !computed.amountUnknown.includes(n))
    rejectLog.push(`[${slot}] "${proposal.name}": coverage ${(computed.coverage * 100).toFixed(0)}% below ${MIN_COVERAGE * 100}% floor — unmatched: ${unknownFoods.join(', ')}${computed.amountUnknown.length > 0 ? ` — amount unknown: ${computed.amountUnknown.join(', ')}` : ''}`)
    return null
  }

  const dietResult = validateMealAgainstDiet(parsed, dietaryPreferences)
  if (!dietResult.ok) {
    // An unrecognised restriction is a DATA problem, not a bad proposal —
    // every meal will fail identically until the value is fixed, so it gets
    // its own message rather than being buried in a per-meal violation list
    // that reads like generation just kept getting unlucky.
    if (dietResult.unrecognisedPreferences.length > 0) {
      rejectLog.push(`[${slot}] unrecognised dietary restriction(s): ${dietResult.unrecognisedPreferences.join(', ')} — nothing can be generated until these are corrected in Profile.`)
      for (const p of dietResult.unrecognisedPreferences) unrecognisedOut?.add(p)
      return null
    }
    rejectLog.push(`[${slot}] "${proposal.name}": diet violation(s) — ${dietResult.violations.map(v => v.reason).join('; ')}`)
    return null
  }

  if (keepPortions) {
    // As stated, exactly. The macros are computeMealMacros' answer for the
    // user's own quantities — 3 eggs stay 3 eggs whatever the slot budget
    // says. No post-scale re-checks either: nothing was scaled.
    return {
      slot,
      name: proposal.name,
      ingredients: parsed,
      macros: macrosToTargets(computed),
      tags: [proposal.cuisine, 'own recipe'].filter(Boolean),
    }
  }

  const target100g: Macros100g = { kcal: budget.calories, protein: budget.protein, carbs: budget.carbs, fat: budget.fat }
  const scaled = scaleToTarget(parsed, { kcal: computed.kcal, protein: computed.protein, carbs: computed.carbs, fat: computed.fat }, target100g)
  if (scaled.rejectedReason) {
    rejectLog.push(`[${slot}] "${proposal.name}": ${scaled.rejectedReason}`)
    return null
  }

  // A PLATE SOMEBODY WOULD EAT (18 Nov 2026, portion-scaler.ts): pieces in halves, and no dish served as a kilo and a
  // half of food or two and a half bagels. His own portions never reach here (they were returned above, as stated).
  scaled.ingredients = settlePieces(scaled.ingredients)
  const plate = unrealisticPlate(scaled.ingredients, slot === 'snack')
  if (plate) {
    rejectLog.push(`[${slot}] "${proposal.name}": not a realistic portion — ${plate}`)
    return null
  }

  const finalComputed = computeMealMacros(scaled.ingredients)
  if (finalComputed.coverage < MIN_COVERAGE) {
    rejectLog.push(`[${slot}] "${proposal.name}": post-scale coverage dropped below floor (unexpected — scaling shouldn't change resolution)`)
    return null
  }
  if (!isWithinCalorieTolerance(finalComputed.kcal, budget.calories) || !meetsProteinFloor(finalComputed.protein, budget.protein * proteinFloorFactor)) {
    rejectLog.push(`[${slot}] "${proposal.name}": post-scale result (${finalComputed.kcal} kcal, ${finalComputed.protein}g protein) missed target (${budget.calories} kcal, ${budget.protein}g protein) even at a sane scale factor (${scaled.scaleFactor.toFixed(2)}x) — likely a macro-ratio mismatch scaling alone can't fix`)
    return null
  }
  // A per-meal protein ceiling was tried here and reverted: an earlier round
  // of the generate-meals prompt steered every proposal to MAXIMISE protein
  // density, so a same-ratio ceiling rejected the large majority of
  // proposals and collapsed pool sizes app-wide (confirmed live: 86 -> 52
  // accepted options, pool_size failures 2 -> 23). The macro-accuracy round
  // reframed that prompt guidance around hitting the stated target rather
  // than maximising it (see macroTargetGuidance in generate-meals/index.ts),
  // which reduces the root cause without needing a per-meal gate here — the
  // day-level band in assembleDay (DAY_PROTEIN_UPPER_RATIO) is still the
  // actual backstop against whatever overshoot gets through.

  const prepBand = /\b(1[0-5]|[1-9])\s*(min|minute)/i.test(proposal.prep) ? 'quick' : proposal.prep.length > 0 ? 'standard' : 'unspecified'

  return {
    slot,
    name: proposal.name,
    ingredients: scaled.ingredients,
    macros: macrosToTargets(finalComputed),
    // Fixed order: [cuisine, prepBand]. This array is rendered directly as
    // chips in MealPlan.tsx (fix 4.5, ux-sweep) — keyProtein's raw
    // ingredient name and a literal 'slot_appropriate' marker used to be
    // appended here too, with nothing anywhere actually reading either one
    // back out (confirmed: no tags[2]/tags[3] consumer exists), so they
    // existed purely to leak into the UI as meaningless chips. Every option
    // reaching here already passed checkSlotAppropriate above regardless.
    tags: [proposal.cuisine, prepBand].filter(Boolean),
    // Technique only. A method naming an amount is dropped rather than shown
    // next to the rescaled ingredients it would contradict — see
    // methodSafeToShow.
    // ...and a method naming a food she must not eat, or a food this dish
    // does not have, is not shown either (methodToShow).
    prep: methodToShow(proposal.prep, scaled.ingredients, { dietaryPreferences, avoidFoods: dislikedFoods }),
  }
}

export interface GenerateMealPoolsResult {
  accepted: Partial<Record<MealSlotName, PoolOption[]>>
  rejectionLog: string[]
  shortfalls: { slot: MealSlotName; requested: number; filled: number }[]
  /** Surfacing round — every DietValidationResult.unrecognisedPreferences value seen across the whole run, deduped, sorted. Empty when nothing was unrecognised. */
  unrecognisedPreferences: string[]
  /**
   * True the moment any round's generate-meals call completes (with or
   * without usable meals in the response) — false only if every round's call
   * threw. This is what lets a caller tell "the generator ran, and honestly
   * couldn't fit your targets" (deterministic — retrying won't help, loosen
   * something) apart from "the generator was unreachable" (transient —
   * retrying might help). Before this, both collapsed into the same silent
   * `[]`.
   */
  generatorReached: boolean
}

/**
 * Builds a full week's worth of meal pools for a profile: for every active
 * slot (per meals_per_day/include_snacks), requests candidate dishes in
 * bounded rounds, verifies each, and returns whatever passed. Persists
 * accepted options into meal_plan_slots, replacing that profile's existing
 * pool for each touched slot (regenerate-per-slot semantics — Part 5's UI
 * control calls this with a single slot to avoid nuking the whole week).
 */
export async function generateMealPools(params: {
  profileId: string
  targets: MacroTargets
  dietaryPreferences: string[]
  mealsPerDay?: number
  /** Breakfast skipped (skipsBreakfast): a two-meal plan is lunch and dinner. Required so no caller forgets it. */
  skipBreakfast: boolean | undefined
  includeSnacks?: boolean
  cookingTimePreference?: CookingTimePreference
  poolSize?: number
  /** Restrict generation to these slots only (per-slot regenerate). Omit to fill every active slot. */
  onlySlots?: MealSlotName[]
  /** Steering only — nudges generate-meals's cuisine selection, never enforced in code. */
  favoriteCuisines?: string[]
  /** Hard filter — see the dislikedFoods check in verifyProposal. */
  dislikedFoods?: string[]
  /**
   * Memory & goals (VISION-ARCHITECTURE.md §1.2) — slot-scoped timing rules
   * only ("no eggs at breakfast"). Training-anchored rules ("no eggs before
   * training") are NOT applied here: doing so correctly needs day-context
   * (is today a training day?) that `assembleDay`/`generateMealPools` don't
   * have — the vision doc's own §1.1 conflict note flags this as a future
   * `ctx.dayContext` addition. Those rules are recorded (fact-compiler.ts
   * still returns them) but the memory screen must show them as not yet
   * applied rather than silently pretending they're honoured.
   */
  timingRules?: import('./fact-compiler').CompiledTimingRule[]
  /** Steering only — nudges the breakfast slot's prompt guidance. */
  breakfastStyle?: BreakfastStyle
  /**
   * Foods and dishes she has said she likes, and the names of meals she has
   * hearted (Ashley, 27 Sep 2026: "new meals are made with your likes in
   * mind"). Steering only, like the cuisines; see steeringLikes for what is
   * left out before the generator hears them.
   */
  likedFoods?: string[]
  favouriteMeals?: string[]
  /**
   * ADD to the slot's existing pool instead of replacing it — the "you've seen
   * them all, want me to find some new ones?" path. The default (false) is a
   * regenerate: persistPools deletes the slot's rows first, which is right
   * when the user asked for a fresh set and catastrophic when they asked for
   * MORE. With this set, the existing options are loaded up front so the
   * duplicate-name and cuisine-coherence checks see them too — otherwise
   * "find me something new" could return the four meals already sitting there.
   */
  appendToExisting?: boolean
  /**
   * With appendToExisting: the first date the added meals may be served on
   * (`YYYY-MM-DD`). Every day before it is worked out from the pool as it
   * was, so it stays exactly as shown — Ashley's "Button, keep today",
   * 28 Sep 2026. See meal-new-from.ts.
   */
  servedFrom?: string
  /**
   * With appendToExisting: the added meals are MADE FOR ONE DAY (meal-new-from.ts, pin-only). No day's search can
   * find them; only a pick that names one serves it. "Regenerate" on one meal (his ruling 10 Nov 2026, "Only that
   * meal") adds its new dish this way, so no other meal of the week moves.
   */
  madeForOneDay?: boolean
  /**
   * The library of original dishes (meal-library-data.ts) is used first when
   * appendToExisting is set. Pass `false` to ask only the meal writer, or a
   * list to use instead of the real library (a gate's small fixture).
   */
  library?: readonly RawProposal[] | false
  /**
   * Seed the pool from the library up to DEEP_POOL_SIZE a meal, on a new plan as well as when asking for more
   * (9 Nov 2026, his "much deeper pool"). On by default; a gate that pins the old seven-dish shape passes false.
   */
  deepLibrary?: boolean
}): Promise<GenerateMealPoolsResult> {
  const poolSize = params.poolSize ?? DEFAULT_POOL_SIZE
  const budgets = computeSlotBudgets(params.targets, params.mealsPerDay, params.includeSnacks, params.skipBreakfast)
  const activeSlots = (Object.keys(budgets) as MealSlotName[]).filter(
    s => !params.onlySlots || params.onlySlots.includes(s)
  )

  // What they already have, when appending. Never written back — only used to
  // stop the generator handing them the same meals again.
  const existingBySlot: Partial<Record<MealSlotName, PoolOption[]>> = params.appendToExisting
    ? await getPools(params.profileId)
    : {}

  const accepted: Partial<Record<MealSlotName, PoolOption[]>> = {}
  const rejectionLog: string[] = []
  const unrecognisedPreferences = new Set<string>()
  let generatorReached = false
  for (const slot of activeSlots) accepted[slot] = []

  /**
   * SAVE WHAT EACH ROUND WON, BEFORE ASKING FOR THE NEXT ONE.
   *
   * Until 7 Sep 2026 persistence happened once, after the whole loop. That is
   * survivable on a desktop and quietly catastrophic on a phone: on 6 Sep
   * Ashley's onboarding ran two rounds — 14.1s and 8.3s, both HTTP 200, both
   * producing meals — and then the page went away before the third finished.
   * Every one of those meals was discarded. She woke up to "No meal plan
   * generated yet" and no way to know a thing had ever happened. The edge
   * function logs and the empty slot table both say so.
   *
   * Her ruling when asked what a partial plan should do: keep what it got, and
   * say which meals are missing. So each round commits its own winnings and
   * the next round can only add to them.
   *
   * Only slots that actually GREW are rewritten — persistPools is a
   * read-delete-insert per slot, and re-writing an unchanged slot is three
   * round trips to say nothing. A slot whose write fails is not retried unless
   * a later round grows it again, which matches what persistPools already does
   * with a per-slot failure: log it and leave that slot alone.
   */
  // WHAT IS ON DISK, BY DISH, not by count (2 Nov 2026): a round can now drop a dish that cannot be served (see
  // dropUnservable below), so a slot can hold the same number of dishes as before and different ones. A count
  // would leave the dropped dish saved.
  const persistedNames: Partial<Record<MealSlotName, string>> = {}
  const namesOf = (slot: MealSlotName) => (accepted[slot] ?? []).map(o => o.name).join('\u0000')
  const commitProgress = async () => {
    const grown: Partial<Record<MealSlotName, PoolOption[]>> = {}
    for (const slot of activeSlots) {
      if ((accepted[slot]?.length ?? 0) > 0 && namesOf(slot) !== (persistedNames[slot] ?? '')) grown[slot] = accepted[slot]!
    }
    if (Object.keys(grown).length === 0) return
    await persistPools(params.profileId, grown)
    for (const slot of Object.keys(grown) as MealSlotName[]) persistedNames[slot] = namesOf(slot)
  }

  /**
   * ONE PROPOSAL, THROUGH EVERY CHECK. Everything that arrives — from the meal
   * writer or, when she is asking for more, from the library — goes through the
   * same function, so a dish is never accepted by a route that skips a rule
   * (30 Sep 2026: the loop that used to sit inline in the round below).
   */
  /**
   * DOES THIS DISH LAND ONE OF HER DAYS ON TARGET? (19 Oct 2026, runs 7-10, H35.) The fit test the offer itself
   * counts with (fittingCounts: the dish pinned, the rest chosen by the search, the day it would serve inside the
   * bands), against what she has now plus what this run has accepted. Null when a meal has nothing to judge with.
   */
  const fitsADay = (slot: MealSlotName, option: PoolOption): boolean | null => {
    const daySlots = Object.keys(budgets) as MealSlotName[]
    const usable: Partial<Record<MealSlotName, PoolOption[]>> = {}
    for (const s of daySlots) usable[s] = [...(existingBySlot[s] ?? []), ...(accepted[s] ?? [])].filter(o => !o.breaksRestriction)
    if (daySlots.some(s => s !== slot && usable[s]!.length === 0)) return null
    // A DEEP POOL IS JUDGED AGAINST A MENU (9 Nov 2026): the search is a product over the meals, so the other meals
    // are a menu's worth each (the first week's), never the whole pool; the dish being judged is pinned anyway.
    for (const s of daySlots) if (s !== slot && usable[s]!.length > MENU_SIZE) usable[s] = menuForSlot(usable[s]!, 0)
    return assembleDay(usable, params.targets, {}, [], { [slot]: option }).withinTolerance
  }

  const considerProposal = (proposal: RawProposal, mustFit = false, cap = poolSize, deep = false, leeway = false): void => {
    const slot = proposal.slot as MealSlotName
    if (!activeSlots.includes(slot)) return
    // A deep pass counts what she already has as well: DEEP_POOL_SIZE is a ceiling on the meal, not on one run.
    if ((deep ? (existingBySlot[slot]?.length ?? 0) : 0) + (accepted[slot]?.length ?? 0) >= cap) return

    const budget = budgets[slot]
    if (!budget) return

    const existing = existingBySlot[slot] ?? []
    const isExoticProposal = EXOTIC_CUISINES.has(proposal.cuisine)
    const poolAlreadyHasExotic = (accepted[slot]?.some(isExoticOption) ?? false) || existing.some(isExoticOption)
    // A deep pool is not capped here: its MENU is (meal-menu.ts, one adventurous cuisine a meal on a week's menu).
    if (isExoticProposal && poolAlreadyHasExotic && !deep) {
      rejectionLog.push(`[${slot}] "${proposal.name}": pool already has an exotic-cuisine option — cuisine coherence cap (${proposal.cuisine})`)
      return
    }

    // Fix 4.3 (ux-sweep) — nothing here checked for a same-named proposal
    // already in the pool, so a proposal round could (and did, live) add
    // "Greek Yoghurt Pancakes" twice at slightly different kcal, which
    // then broke the swap UI downstream: its by-name filter for "options
    // other than the chosen one" only strips ONE reading of a duplicate
    // name, so the other duplicate survived as an "option" that was
    // actually just the meal already showing, with a stale delta against
    // itself, and the "N options" count coming out of the same list —
    // wrong in lockstep with it. Rejecting the duplicate at its actual
    // source keeps that whole downstream chain honest without needing to
    // special-case it again at render time.
    const normalizedName = proposal.name.trim().toLowerCase()
    if (accepted[slot]?.some(o => o.name.trim().toLowerCase() === normalizedName)
      || existing.some(o => o.name.trim().toLowerCase() === normalizedName)) {
      rejectionLog.push(`[${slot}] "${proposal.name}": duplicate name already in this slot's pool`)
      return
    }

    const slotTimingDislikes = (params.timingRules ?? [])
      .filter(r => r.anchor === 'slot' && r.slot === slot)
      .map(r => r.subject)
    const effectiveDislikes = [...(params.dislikedFoods ?? []), ...slotTimingDislikes]
    const option = verifyProposal(proposal, slot, budget, params.dietaryPreferences, rejectionLog, effectiveDislikes, unrecognisedPreferences, false, mustFit && leeway ? DAY_TESTED_PROTEIN_FLOOR : 1)
    // A LIBRARY DISH IS ADDED ONLY IF IT CAN BE SERVED (19 Oct 2026, H35). Passing the checks is not landing a day:
    // under the 10% bands a "more options" run could add six dishes and leave the week on the same two. The library
    // has hundreds to choose from, so one that cannot land her day is passed over; the meal writer fills the rest.
    if (option && mustFit && fitsADay(slot, option) === false) {
      rejectionLog.push(`[${slot}] "${proposal.name}": accepted, but no day of hers lands on target with it`)
      return
    }
    if (option) {
      // A MEAL HE SAID HE USUALLY EATS COUNTS AS HIS OWN (Sal/Margaret, 14 Nov 2026). Setup keeps his usual meals as
      // likes and the writer makes one option that IS each meal; until now nothing marked it as his, so "My usual meals
      // first" never reached what he typed in setup. Marked as his own meal, it takes its share of the week.
      if (isHisUsualMeal(option.name, params.likedFoods ?? []) && !(option.tags ?? []).includes(MY_MEAL_TAG)) {
        option.tags = [...(option.tags ?? []), MY_MEAL_TAG]
      }
      accepted[slot]!.push(params.appendToExisting && params.madeForOneDay
        ? { ...option, tags: tagsPinOnly(option.tags) }
        : params.appendToExisting && params.servedFrom
          ? { ...option, tags: tagsNewFrom(option.tags, params.servedFrom) }
          : option)
    }
  }

  /**
   * A NEW PLAN'S DISHES MUST LAND A DAY ON HER NUMBERS (2 Nov 2026; Ashley, on a plan the app had just written:
   * "Only 2 of your 7 breakfasts fit... why, when I've not made any changes?"). verifyProposal checks each dish
   * against its OWN meal's calories and a protein floor and never its carbs or fat, so under the 10% day bands
   * (her 18 Oct ruling) a writer's dish could pass every check and serve no day on target. Only a library dish was
   * asked the day question (fitsADay, 19 Oct); a fresh plan and a regenerate never were.
   * So after each round, every dish in a meal is asked it, against everything accepted so far, and one that cannot
   * land a day is dropped so the next round asks the writer for another. Two guards keep it from making things
   * worse: a meal where NOTHING fits keeps everything (the fault is in another meal, or in the targets, and dropping
   * would only empty the plan), and the last round drops nothing (a dish kept is still a dish; the offer on
   * Nutrition says honestly when fewer than three fit).
   */
  const dropUnservable = (round: number): void => {
    for (const slot of activeSlots) {
      const options = accepted[slot] ?? []
      if (options.length < 2) continue
      const fits = options.map(o => fitsADay(slot, o))
      if (!fits.some(f => f === true)) continue
      const kept = options.filter((_, i) => fits[i] !== false)
      for (const [i, o] of options.entries()) {
        if (fits[i] === false) rejectionLog.push(`[${slot}] "${o.name}": dropped after round ${round}, no day of hers lands on target with it`)
      }
      accepted[slot] = kept
    }
  }

  /**
   * THE LIBRARY FIRST, WHEN SHE IS ASKING FOR MORE (30 Sep 2026; Ashley: "add
   * hundreds more meals", docs/plans/meal-library.md). The original dishes in
   * the library cost nothing to fetch and work offline; each goes through
   * considerProposal like any other, so the diet check, her dislikes, the food
   * database and the slot budget all still decide. The meal writer is asked
   * only for what the library could not supply, by the loop below: `remaining`
   * is worked out from what has been accepted.
   *
   * Only the add path. A fresh plan and a regenerate still ask the writer,
   * whose steering (cuisines, cooking time, likes) is the plan's first shape;
   * whether the library should seed those too is hers to rule.
   */
  const deepLibrary = params.deepLibrary !== false && params.library !== false
  const libraryPass = async (deep: boolean, slots: MealSlotName[] = activeSlots, leeway = false): Promise<void> => {
    try {
      const library = params.library === false ? [] : (params.library ?? await loadMealLibrary())
      const liked = steeringLikes(params.likedFoods ?? [], params.favouriteMeals ?? [], params.dislikedFoods ?? [], params.dietaryPreferences).foods
      for (const slot of slots) {
        const existing = existingBySlot[slot] ?? []
        // Someone who eats meat (or dairy) gets the dishes built on it (18 Nov 2026, meal-library.ts).
        const wants = {
          slot,
          haveNames: existing.map(o => o.name),
          haveCuisines: existing.map(o => o.tags[0] ?? ''),
          exoticCuisines: EXOTIC_CUISINES,
          favoriteCuisines: params.favoriteCuisines,
          cookingTime: params.cookingTimePreference,
          likedFoods: liked,
          rotation: existing.length,
          budget: budgets[slot],
          eatsMeat: !params.dietaryPreferences.some(p => p === 'vegetarian' || p === 'vegan' || p === 'pescatarian'),
          eatsDairy: !params.dietaryPreferences.some(p => p === 'vegan' || p === 'dairy-free' || p === 'paleo'),
        }
        const candidates = chooseFromLibrary(library, wants)
        // A run asks for `poolSize` more (the top-up asks for up to DEEP_POOL_SIZE less what she has); a new plan's
        // seed asks for the whole DEEP_POOL_SIZE. Never past DEEP_POOL_SIZE a meal either way.
        const cap = !deep ? poolSize : params.appendToExisting ? Math.min(DEEP_POOL_SIZE, existing.length + poolSize) : DEEP_POOL_SIZE
        // A dish built on a stand-in for a food he eats anyway is taken only while the meal is thin (STAND_IN_FLOOR).
        // A dish that needs a recipe is taken only up to the share her cooking answer allows, then only while the meal
        // is thin (23 Nov 2026, meal-effort.ts): the chooser has already put every simple dish ahead of them.
        const isSimple = (o: PoolOption) => isSimpleDish(o.slot, o.ingredients.map(i => i.name), o.prep)
        const held = [...(deep ? existing : []), ...(accepted[slot] ?? [])]
        let simpleHeld = held.filter(isSimple).length
        let complicatedHeld = held.length - simpleHeld
        for (const dish of candidates) {
          const simple = isSimpleDish(dish.slot, namesOfLines(dish.ingredients), dish.prep)
          if (!simple && !mayAddComplicated(params.cookingTimePreference, simpleHeld, complicatedHeld)) continue
          const had = accepted[slot]?.length ?? 0
          considerProposal(dish, true, sinksAsStandIn(dish, wants) ? Math.min(cap, STAND_IN_FLOOR) : cap, deep, leeway)
          if ((accepted[slot]?.length ?? 0) > had) { if (simple) simpleHeld++; else complicatedHeld++ }
        }
      }
    } catch (err) {
      // The library is a convenience. Without it the meal writer is asked for everything, as before.
      rejectionLog.push(`[library] could not be read: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  // DEEP ONLY WHEN THE MEALS WILL BE DEEPER THAN A MENU: a pool of MENU_SIZE or fewer IS its own menu (meal-menu.ts),
  // so the one-adventurous-cuisine cap must stay on the pool there. A small "more options" ask keeps the 30 Sep rules.
  const willBeDeep = activeSlots.some(slot => (existingBySlot[slot]?.length ?? 0) + poolSize > MENU_SIZE)
  if (params.appendToExisting && params.library !== false) await libraryPass(deepLibrary && willBeDeep)

  for (let round = 0; round < MAX_GENERATION_ROUNDS; round++) {
    const remaining: Partial<Record<MealSlotName, number>> = {}
    for (const slot of activeSlots) {
      let need = poolSize - (accepted[slot]?.length ?? 0)
      // ASKING FOR MORE, WITH THE LIBRARY DEEP: the writer is asked only to bring a meal the library left thin up to
      // the plan's usual size, never for the deep count (that would be a hundred dishes from a model call).
      if (params.appendToExisting && deepLibrary) need = Math.min(need, DEFAULT_POOL_SIZE - (existingBySlot[slot]?.length ?? 0) - (accepted[slot]?.length ?? 0))
      if (need > 0) remaining[slot] = need
    }
    if (Object.keys(remaining).length === 0) break

    // Ask for a couple of spares beyond what's needed per round, since some
    // proposals will fail verification — cheaper than a strict 1:1 retry loop.
    const requestCounts: Partial<Record<MealSlotName, number>> = {}
    for (const [slot, need] of Object.entries(remaining) as [MealSlotName, number][]) {
      requestCounts[slot] = need + 2
    }

    // Surfacing round — requestProposals now throws on a genuine infra
    // failure instead of silently resolving to []. Caught HERE (not left to
    // propagate out of generateMealPools) so one bad round doesn't lose
    // whatever earlier rounds already accepted — MAX_GENERATION_ROUNDS
    // already exists to smooth over exactly this kind of transient blip.
    //
    // SPLIT WHEN THE ROUND IS BIG (see MAX_DISHES_PER_REQUEST). One request
    // failing costs only ITS slots: the others' meals are still used, the
    // same "keep what it got" rule the rounds already follow.
    const chunks = splitSlotRequests(requestCounts)
    const likes = steeringLikes(params.likedFoods ?? [], params.favouriteMeals ?? [], params.dislikedFoods ?? [], params.dietaryPreferences)
    const settled = await Promise.allSettled(chunks.map(chunk => requestProposals(
      chunk,
      budgets,
      params.dietaryPreferences,
      params.cookingTimePreference,
      params.favoriteCuisines ?? [],
      params.dislikedFoods ?? [],
      params.breakfastStyle,
      params.profileId,
      likes,
    )))
    const proposals: RawProposal[] = []
    settled.forEach((r, k) => {
      if (r.status === 'fulfilled') {
        proposals.push(...r.value)
        generatorReached = true
      } else {
        const which = chunks.length > 1 ? ` (${Object.keys(chunks[k]).join(', ')})` : ''
        rejectionLog.push(`[round ${round + 1}] generate-meals call failed${which}: ${r.reason instanceof Error ? r.reason.message : String(r.reason)}`)
      }
    })
    if (settled.every(r => r.status === 'rejected')) continue
    for (const proposal of proposals) considerProposal(proposal)
    // A ROUND IS JUDGED BY THE DAYS IT CAN SERVE, while there is a round left to replace what it drops.
    if (round < MAX_GENERATION_ROUNDS - 1) dropUnservable(round + 1)

    // The whole point: this round's meals are on disk before the next request
    // goes out, so losing the page from here on costs the REST of the plan
    // rather than all of it. Skipped for the append path — see below.
    if (!params.appendToExisting) await commitProgress()
  }

  // A NEW PLAN IS SEEDED FROM THE LIBRARY TOO (9 Nov 2026, his "much deeper pool", which settles his open "seeding
  // fresh plans" question): the writer's dishes first, as the plan's own shape (her cuisines, cooking time, likes),
  // then every library dish that passes her checks and lands a day, up to DEEP_POOL_SIZE a meal.
  // ONLY WHERE THE WRITER DELIVERED: a meal the writer could not refresh keeps what she had (the 17 Sep rule a
  // regenerate stands on), so the seed never turns a failed run into a replaced meal.
  // A MEAL THE WRITER LEFT EMPTY IS FILLED FROM THE LIBRARY when nothing is saved for it (15 Nov 2026, the coeliac
  // nurse: lunch and dinner came back empty and the plan showed breakfast and a snack). Never over saved meals: a
  // regenerate the writer could not refresh keeps what she had (the 17 Sep rule), so a failed read of what is saved
  // fills nothing either.
  if (!params.appendToExisting && params.library !== false) {
    const empty = activeSlots.filter(slot => (accepted[slot]?.length ?? 0) === 0)
    if (empty.length > 0) {
      const saved = await getPools(params.profileId).catch(() => null)
      const nothingSaved = saved ? empty.filter(slot => (saved[slot]?.length ?? 0) === 0) : []
      if (nothingSaved.length > 0) {
        await libraryPass(false, nothingSaved, true)
        await commitProgress()
      }
    }
  }

  if (!params.appendToExisting && deepLibrary) {
    const delivered = activeSlots.filter(slot => (accepted[slot]?.length ?? 0) > 0)
    if (delivered.length > 0) {
      await libraryPass(true, delivered)
      await commitProgress()
    }
  }

  const shortfalls = activeSlots
    .map(slot => ({ slot, requested: poolSize, filled: accepted[slot]?.length ?? 0 }))
    .filter(s => s.filled < s.requested)

  if (shortfalls.length > 0) {
    console.warn('generateMealPools: some slots did not reach target pool size', shortfalls, rejectionLog)
  }

  // "Find more options" stays a single write at the end. It is short, the user
  // is watching it, and appendPools bases its pool_index on the slot length it
  // read up front — writing it once per round would collide on that index.
  if (params.appendToExisting) await appendPools(params.profileId, accepted, existingBySlot)

  return { accepted, rejectionLog, shortfalls, unrecognisedPreferences: [...unrecognisedPreferences].sort(), generatorReached }
}

/** A row as this module writes it. `prep` is the only key that can be absent from the database — see insertPoolRows. */
type PoolRowInsert = {
  profile_id: string
  slot: string
  pool_index: number
  name: string
  ingredients: unknown
  macros: unknown
  tags: unknown
  prep: string
}

/**
 * THE ONE PLACE THIS MODULE WRITES POOL ROWS, so a database that has not run
 * 20260919120000 costs a cooking method and never a meal.
 *
 * PostgREST rejects the WHOLE statement when a payload names a column it does
 * not know, so before the migration lands every one of these inserts fails —
 * and the callers below treat a failed insert as "the slot could not be
 * saved", which is exactly right and exactly what nobody wants to happen
 * because of a text field.
 *
 * WHY A RETRY AND NOT `addedLoadPayload`'S OMIT-WHEN-EMPTY, measured rather
 * than assumed: omitting an empty `prep` only helps while generate-meals has
 * not been deployed, because a deployed generator fills the field on every
 * option. The live risk is the other order — the function deployed, the
 * migration pending — and omit-when-empty does nothing for it. So the retry
 * is the mechanism that works and it is the only one kept (CLAUDE.md: two
 * mechanisms for one property, measure which one works before keeping both).
 *
 * One extra round trip before the migration, none after, and it self-heals.
 */
async function insertPoolRows(rows: PoolRowInsert[], what: string): Promise<{ error: { code?: string; message?: string } | null }> {
  const { error } = await supabase.from('meal_plan_slots').insert(rows)
  if (!error || !isMissingColumnError(error, 'prep')) return { error }
  console.warn(
    `[Meals] the prep column is not present — ${what} was saved WITHOUT its cooking method. ` +
    'Run `npm run db:push-both` to apply migration 20260919120000.'
  )
  const { error: retryError } = await supabase
    .from('meal_plan_slots')
    .insert(rows.map(({ prep: _prep, ...rest }) => rest))
  return { error: retryError }
}

/** One stored pool row, as persistPools reads it back and may have to write it again unchanged. */
interface PoolRowSnapshot {
  pool_index: number
  name: string
  ingredients: unknown
  macros: unknown
  tags?: string[] | null
  prep?: string | null
}

/**
 * Adds newly accepted options ON TOP of what the slot already holds, at the
 * next pool_index. The counterpart to persistPools, and deliberately a
 * separate function rather than a flag inside it: the difference between the
 * two is a DELETE, and a flag that decides whether a user's meals survive is
 * one misread argument away from wiping them.
 */
async function appendPools(
  profileId: string,
  accepted: Partial<Record<MealSlotName, PoolOption[]>>,
  existing: Partial<Record<MealSlotName, PoolOption[]>>,
): Promise<void> {
  for (const [slot, options] of Object.entries(accepted) as [MealSlotName, PoolOption[]][]) {
    if (options.length === 0) continue
    const base = existing[slot]?.length ?? 0
    const rows = options.map((opt, i) => ({
      profile_id: profileId,
      slot,
      pool_index: base + i,
      name: opt.name,
      ingredients: opt.ingredients,
      macros: { kcal: opt.macros.calories, protein: opt.macros.protein, carbs: opt.macros.carbs, fat: opt.macros.fat },
      tags: opt.tags,
      prep: opt.prep ?? '',
    }))
    const { error } = await insertPoolRows(rows, `the extra options for ${slot}`)
    if (error) console.error(`Failed to append pool options for slot ${slot}:`, error)
  }
}

/**
 * Replaces a profile's stored pool for each touched slot with the newly
 * accepted options.
 *
 * DELETE-THEN-INSERT, WITH THE OLD POOL HELD IN HAND. There is no atomic
 * "replace these rows" through PostgREST, so for a moment the slot has no
 * meals in it at all — and until 5 Sep 2026 a failed insert left it that way,
 * logged to a console nobody reads, with the Nutrition tab showing an empty
 * dinner and no path back. Every step is checked now, and the ordering is
 * chosen so each failure stops somewhere survivable: a read that fails deletes
 * nothing, a delete that fails inserts nothing, and an insert that fails puts
 * the old pool back exactly as it was.
 */
/**
 * Does this stored meal survive "Regenerate all"?
 *
 * KEPT: meals asked for by name, and meals hearted. Both are the user saying
 * "this one stays", and regeneration replaces what the APP suggested — Ashley,
 * 3 Sep 2026, after asking the coach for steak and watching a regenerate take
 * it away.
 *
 * A FUNCTION RATHER THAN A CONDITION INSIDE THE LOOP, because a gate needs to
 * ask this and reading a filter body with a regex is how three checks ended up
 * pinned to one line of JSX earlier the same day. The two tags stay separate:
 * "I asked for this by name" and "I like this" are different facts, and one
 * tag meaning both makes either impossible to count later.
 */
export function survivesRegeneration(tags: string[] | null | undefined): boolean {
  const list = tags ?? []
  // A ONE-DAY MEAL SURVIVES TOO (QA, 14 Nov 2026): a meal out, a freestyle meal, a meal cooked for him and a moved
  // meal are pin-only, served on their own date only; a regenerate deleted them and left that date's pick naming
  // nothing, so a night out he had marked quietly turned back into a planned dinner.
  return list.includes(USER_REQUESTED_TAG) || list.includes(FAVOURITE_TAG) || list.includes('pin-only')
}

async function persistPools(profileId: string, accepted: Partial<Record<MealSlotName, PoolOption[]>>): Promise<void> {
  for (const [slot, options] of Object.entries(accepted) as [MealSlotName, PoolOption[]][]) {
    if (options.length === 0) continue

    // MEALS THE USER ASKED FOR SURVIVE THE DELETE. Read them out before
    // wiping the slot and re-insert them after the new options.
    //
    // Ashley, 3 Sep 2026: she asked the coach for steak, it was added, then
    // "Regenerate all" replaced the whole pool and the steak was gone. Her
    // ruling: regeneration replaces what the APP suggested, not what she
    // asked for by name. This is the one place the delete happens, so fixing
    // it here means regenerate-all and regenerate-one-slot both honour that
    // — rather than one button keeping her meals and the other not.
    // Filtered in JS rather than with a .contains() array predicate. The
    // first cut used .contains('tags', [...]) — correct against Postgres, but
    // the test harness's Supabase mock has no such method, so every meal gate
    // crashed and the quality sweep produced empty pools. A predicate the
    // suite cannot execute is one the suite cannot check; reading the slot's
    // rows and filtering here needs nothing beyond .select().eq(), which
    // every path already relies on.
    const { data: keepRows, error: readError } = await supabase
      .from('meal_plan_slots')
      // `*` rather than a column list — see missing-column.ts. Naming `prep`
      // before the migration lands makes this read fail, and a failed read
      // here means the slot is skipped entirely: regeneration would silently
      // do nothing rather than lose a meal, which is the safe half of a
      // failure nobody would have been told about.
      .select('*')
      .eq('profile_id', profileId)
      .eq('slot', slot)
    // NOT a shrug-and-carry-on. This read is the only thing that knows which
    // meals the user asked for by name, so proceeding without it would delete
    // them — silently, and for the second time (see Ashley's steak above).
    // Leaving the slot as it is costs a stale pool; carrying on costs meals.
    if (readError) {
      console.error(`Couldn't read the existing pool for slot ${slot} — leaving it untouched rather than replacing it blind:`, readError)
      continue
    }
    const previous = (keepRows ?? []) as PoolRowSnapshot[]
    const keep = previous.filter(row => survivesRegeneration(row.tags))

    const { error: deleteError } = await supabase.from('meal_plan_slots').delete().eq('profile_id', profileId).eq('slot', slot)
    if (deleteError) {
      // The old pool is still there and still coherent. Inserting on top of
      // it would collide on pool_index at best and double the slot at worst.
      console.error(`Couldn't clear the old pool for slot ${slot} — keeping it rather than inserting alongside it:`, deleteError)
      continue
    }

    // A FRESH OPTION NAMED LIKE A KEPT ONE IS DROPPED, and the kept one wins:
    // it is the meal she chose, at her portions. The generator is told her
    // hearted dishes by name (27 Sep 2026), so asking for "Chicken tikka
    // masala" can bring one back, and the duplicate check it would otherwise
    // meet never sees kept rows on a plain regenerate. Two rows of one name in
    // a slot is the swap-list breakage Fix 4.3 above exists to stop.
    const keptNames = new Set(keep.map(row => row.name.trim().toLowerCase()))
    const fresh = options.filter(opt => !keptNames.has(opt.name.trim().toLowerCase()))
    const rows = fresh.map((opt, i) => ({
      profile_id: profileId,
      slot,
      pool_index: i,
      name: opt.name,
      ingredients: opt.ingredients,
      macros: { kcal: opt.macros.calories, protein: opt.macros.protein, carbs: opt.macros.carbs, fat: opt.macros.fat },
      tags: opt.tags,
      prep: opt.prep ?? '',
    }))
    // Appended AFTER the fresh options, keeping pool_index contiguous. Their
    // macros are re-inserted exactly as stored — a meal she chose is not
    // re-costed or re-portioned behind her back.
    const keptRows = keep.map((row, i) => ({
      profile_id: profileId,
      slot,
      pool_index: fresh.length + i,
      name: row.name,
      ingredients: row.ingredients,
      macros: row.macros,
      tags: row.tags,
      prep: row.prep ?? '',
    }))
    const { error } = await insertPoolRows([...rows, ...keptRows], `the new pool for ${slot}`)
    if (error) {
      console.error(`Failed to persist pool for slot ${slot}:`, error)
      // The delete already landed, so doing nothing here leaves the slot
      // empty. Put back exactly what was there, pool_index included.
      if (previous.length > 0) {
        const { error: restoreError } = await insertPoolRows(
          previous.map(row => ({
            profile_id: profileId,
            slot,
            pool_index: row.pool_index,
            name: row.name,
            ingredients: row.ingredients,
            macros: row.macros,
            tags: row.tags,
            prep: row.prep ?? '',
          })),
          `the previous pool for ${slot}`,
        )
        if (restoreError) console.error(`...and restoring the previous pool for slot ${slot} failed too:`, restoreError)
      }
    }
  }
}

/**
 * RE-PORTIONS WHAT IS ALREADY STORED, AND CHANGES NOTHING ELSE.
 *
 * The write half of meal-refit.ts. Ashley's ruling of 17 Sep 2026 is "same
 * meals, adjusted amounts", and the shape of this function is that sentence:
 * it UPDATES the ingredients and macros of rows that already exist, matched by
 * name within the slot. It never inserts, never deletes, and never touches a
 * row whose name is not in the resized set.
 *
 * DELIBERATELY NOT persistPools. That function is a delete-then-insert, and
 * its own doc comment lists the three failure modes it has to defend against
 * because of it — a slot with no meals in it for a moment, a failed insert
 * leaving it that way, a restore path for when it does. None of those exist
 * here, because nothing is ever removed. It also preserves `user-requested`
 * rows at their ORIGINAL macros on purpose, which would be exactly wrong for a
 * resize: the whole point is that every option is re-sized to the new budget.
 *
 * Matched on NAME rather than position. readPools orders by pool_index and
 * then discards it, so the caller's array index is only a proxy for the stored
 * index and would silently mis-assign the moment a pool had a gap in its
 * indices. The name is what every other meal path already treats as the
 * option's identity — picks are stored by name, nextPoolOption finds by name.
 *
 * Returns what actually happened rather than throwing: a partial write is a
 * real outcome here and the caller has to be able to tell the person about it.
 */
export async function persistResizedPools(
  profileId: string,
  pools: Partial<Record<MealSlotName, PoolOption[]>>,
): Promise<{ updated: number; failed: number }> {
  let updated = 0
  let failed = 0
  for (const [slot, options] of Object.entries(pools) as [MealSlotName, PoolOption[]][]) {
    if (!options || options.length === 0) continue

    const { data, error } = await supabase
      .from('meal_plan_slots')
      .select('pool_index, name')
      .eq('profile_id', profileId)
      .eq('slot', slot)
    if (error || !data) {
      // Nothing was written for this slot, and nothing was destroyed either.
      console.error(`Couldn't read the stored pool for slot ${slot} — leaving its portions as they are:`, error)
      failed += options.length
      continue
    }

    const indexByName = new Map<string, number>()
    for (const row of data as { pool_index: number; name: string }[]) {
      // FIRST WINS. A duplicate name inside one slot should not happen and is
      // not worth failing over; updating the first is the same choice
      // nextPoolOption makes when it resolves a name to an option.
      if (!indexByName.has(row.name)) indexByName.set(row.name, row.pool_index)
    }

    // A FEW AT A TIME, NOT ONE AFTER ANOTHER (9 Nov 2026): a deep pool holds up to DEEP_POOL_SIZE dishes a meal, and
    // one awaited update each was 400 round trips in a row on a phone. Each row is still its own update (a partial
    // upsert would trip the table's required columns), so the count of what landed and what did not is unchanged.
    const work = options
      .map(option => ({ option, poolIndex: indexByName.get(option.name) }))
      // An option that is not in the database is one assembly invented or one
      // added since the read. Skipped rather than inserted: this function
      // re-portions, and quietly growing the pool would be a different verb.
      .filter((w): w is { option: PoolOption; poolIndex: number } => w.poolIndex !== undefined)
    for (let i = 0; i < work.length; i += RESIZE_WRITES_AT_ONCE) {
      const results = await Promise.all(work.slice(i, i + RESIZE_WRITES_AT_ONCE).map(async ({ option, poolIndex }) => {
        const { error: updateError } = await supabase
          .from('meal_plan_slots')
          .update({
            ingredients: option.ingredients,
            macros: { kcal: option.macros.calories, protein: option.macros.protein, carbs: option.macros.carbs, fat: option.macros.fat },
          })
          .eq('profile_id', profileId)
          .eq('slot', slot)
          .eq('pool_index', poolIndex)
        if (updateError) console.error(`Couldn't resize ${option.name} in slot ${slot}:`, updateError)
        return !updateError
      }))
      for (const ok of results) { if (ok) updated += 1; else failed += 1 }
    }
  }
  return { updated, failed }
}

// ---------------------------------------------------------------------------
// DAY ASSEMBLY (M1 Part 4) — pick one option per slot that hits the day's
// totals, not just each slot's own budget in isolation. Slot budgets are
// derived from a fixed ratio split, so a pool option that's individually
// within its slot's ±7% tolerance can still combine with others into a day
// that's off — this is the actual daily-total gate, at the tighter per-macro
// bands below the day as a whole must meet.
//
// Macro-accuracy round: assembleDay used to be calorie-aware with protein as
// a one-sided FLOOR (never penalised for overshooting) — the QA sweep found
// this let assembled days land up to ~1.7x over target protein while
// calories still looked fine, because nothing in the selection score or the
// repair-scale gate ever pushed back on going too high, only too low. It's
// now macro-aware across all four numbers: calories keep the tightest band
// (the headline number), protein gets a real two-sided band, carbs/fat get
// looser bands (they're the numbers meant to flex first — see the generation
// prompt's own "hit all three macros" framing). If no combination reaches
// every band, the closest combination ships as an honest miss
// (withinTolerance: false) rather than silently accepting a wild overshoot.
// ---------------------------------------------------------------------------
// TIGHTENED 18 Oct 2026 (runs 7-10, M59), her ruling "Tighter meals too", from three options (over a tighter label
// only, and over keeping them): days reading "on target" at 22% under on fat and 15% over on protein were inside the
// old ±25% / 1.15x bands. Protein, carbs and fat are now within 10%; protein's floor stays at 0.95 (widening it to
// 0.90 would loosen the one number a deficit must protect). Calories unchanged at ±5%. The day search, the label and
// every reader of these bands move together. Shown the measured cost (days on target 89% -> 52.5%, different days a
// week 4.45 -> 3.34), she confirmed it: "Tighter meals, 10%", over 15% and over going back.
//
// SPLIT IN TWO, 11 Dec 2026 (Ashley, "yes, go ahead with all six changes", the coaching rulebook's Decision 4; it
// REPLACES the 18 Oct ruling above; docs/plans/meal-bands-rulebook.md). These are now the PLANNER'S AIM only: which
// days and dishes the engine serves. What is SAID to him about a day (its line, a warning, an offer, the week) is the
// rulebook's grade in meal-day-grade.ts: calories in bands, protein a floor, carbs and fat never graded. The planner
// still aims close on calories (5%) and keeps protein's 0.95 floor (a margin over the grade's 0.90); carbs and fat are
// a flexible split of what is left (rulebook N6), so a day is no longer refused for a split within 25% of his chosen
// one (the band before 18 Oct), and protein above target is fine to 1.20x (no upper penalty in the grade to 1.4x; kept
// lower here so a plan never leans on protein for its calories). The fit score still pulls toward all four numbers.
// ON-TARGET COUNTS BEFORE 11 DEC 2026 ARE NOT COMPARABLE with counts after.
export const DAY_CALORIE_TOLERANCE = 0.05
export const DAY_PROTEIN_LOWER_RATIO = 0.95
export const DAY_PROTEIN_UPPER_RATIO = 1.20
export const DAY_CARB_TOLERANCE = 0.25
export const DAY_FAT_TOLERANCE = 0.25
/** @deprecated kept as an alias so any external reader of the old name still resolves — use DAY_PROTEIN_LOWER_RATIO. */
export const DAY_PROTEIN_FLOOR_RATIO = DAY_PROTEIN_LOWER_RATIO

export interface AssembledDay {
  /** One chosen option per active slot. */
  chosen: Partial<Record<MealSlotName, PoolOption>>
  totals: MacroTargets
  withinTolerance: boolean
  /** The full pools passed in, so the UI can offer swaps against every alternative, not just the chosen option. */
  alternatives: Partial<Record<MealSlotName, PoolOption[]>>
  /** Requested slots (a key in `pools`) whose pool came back empty — generation
   * produced zero valid options. These are NEVER silently folded into another
   * slot's portions; the UI must render an honest "couldn't generate this
   * meal" state with a retry, not a plausible-looking day quietly missing a
   * meal's worth of food. */
  missingSlots: MealSlotName[]
  /**
   * Set only on a day where a swap to one of the plan's own dishes held the
   * day's other dishes (runs 3-4, M34; see hold-around-pins.ts). Absent when
   * no such swap was made, or the day re-planned around a meal of her own.
   */
  heldAround?: HeldAround
}

/** What a swap did to the day's other meals (Ashley, 10 Oct 2026: "Resize, else leave"). */
export type HeldAround =
  /** Held as planned and already on target: nothing to say. */
  | { kind: 'none'; slots: MealSlotName[] }
  /**
   * Held and re-sized together by `factor`; `deltaKcal` is how far the day was before. `sizes` is what each meal
   * REALLY came to: every ingredient rounds to a kitchen step, so one factor lands each meal differently (live test,
   * 19 Oct 2026: "25% smaller" printed over a breakfast 24% and a snack 35% smaller).
   */
  | { kind: 'resized'; factor: number; slots: MealSlotName[]; deltaKcal: number; sizes?: { slot: MealSlotName; fromKcal: number; toKcal: number }[] }
  /** Re-sizing would need more than about 25%: held as planned, the day is `deltaKcal` off. */
  | { kind: 'too_far'; slots: MealSlotName[]; deltaKcal: number; miss?: { macro: DayMacro; delta: number } | null }
  /** Undo was tapped for this date: held as planned, the day is `deltaKcal` off. */
  | { kind: 'kept'; slots: MealSlotName[]; deltaKcal: number; miss?: { macro: DayMacro; delta: number } | null }

function sumOptionMacros(options: PoolOption[]): MacroTargets {
  return options.reduce(
    (acc, o) => ({
      calories: acc.calories + o.macros.calories,
      protein: acc.protein + o.macros.protein,
      carbs: acc.carbs + o.macros.carbs,
      fat: acc.fat + o.macros.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  )
}

function relDiff(actual: number, target: number): number {
  return target > 0 ? Math.abs(actual - target) / target : 0
}

/** The four numbers a day is judged on. */
export type DayMacro = 'calories' | 'protein' | 'carbs' | 'fat'
const DAY_MACROS: readonly DayMacro[] = ['calories', 'protein', 'carbs', 'fat']

/**
 * IS ONE MACRO INSIDE THE BAND A CORRECT DAY KEEPS IT IN? The single
 * definition of the PLANNER's band — the day search below is built from it.
 * Since 11 Dec 2026 the Nutrition header is not: it reads the grade
 * (meal-day-grade.ts), and nothing said to him reads this.
 *
 * It used to be written inline in dayWithinTolerance, and the header had a
 * different rule of its own (calories within 30 kcal, protein and carbs within
 * 10%, fat not looked at). So the screen read "ON THE NUMBER" at 179 g of
 * protein against 164 g and "MACROS OFF" at 181 g, on days the engine had
 * chosen as on target (test log L20, 9 Oct 2026) — and could say "on the
 * number" with fat 40% out. The arithmetic here is the search's own, moved,
 * not rewritten: a float that fell just inside a band still does.
 */
export function macroOnTarget(macro: DayMacro, actual: number, target: number): boolean {
  switch (macro) {
    case 'calories': return relDiff(actual, target) <= DAY_CALORIE_TOLERANCE
    case 'protein': return target <= 0 || (actual >= target * DAY_PROTEIN_LOWER_RATIO && actual <= target * DAY_PROTEIN_UPPER_RATIO)
    case 'carbs': return relDiff(actual, target) <= DAY_CARB_TOLERANCE
    case 'fat': return relDiff(actual, target) <= DAY_FAT_TOLERANCE
  }
}

function dayWithinTolerance(totals: MacroTargets, targets: MacroTargets): boolean {
  if (targets.calories <= 0) return true
  return macroOnTarget('calories', totals.calories, targets.calories)
    && macroOnTarget('protein', totals.protein, targets.protein)
    && macroOnTarget('carbs', totals.carbs, targets.carbs)
    && macroOnTarget('fat', totals.fat, targets.fat)
}

/** How far outside its own band a macro sits, as a share of its target: 0 inside it. Protein's band is lopsided, so 20% over protein (5 points past) is a smaller miss than 20% under (15 points past). */
function distancePastBand(macro: DayMacro, actual: number, target: number): number {
  if (target <= 0) return 0
  const ratio = actual / target
  const [low, high] = macro === 'calories' ? [1 - DAY_CALORIE_TOLERANCE, 1 + DAY_CALORIE_TOLERANCE]
    : macro === 'protein' ? [DAY_PROTEIN_LOWER_RATIO, DAY_PROTEIN_UPPER_RATIO]
    : macro === 'carbs' ? [1 - DAY_CARB_TOLERANCE, 1 + DAY_CARB_TOLERANCE]
    : [1 - DAY_FAT_TOLERANCE, 1 + DAY_FAT_TOLERANCE]
  return ratio < low ? low - ratio : ratio > high ? ratio - high : 0
}

/**
 * THE PLANNER'S VERDICT: whether a day sits inside the meal engine's own search bands (calories 5%, protein
 * 0.95-1.20x, carbs and fat 25%). It decides which days and dishes the engine SERVES, never what is SAID to him: since
 * 11 Dec 2026 every word, mark, warning and offer about a day reads the grade (meal-day-grade.ts, gradeDay).
 */
export interface DayVerdict {
  /** Every macro inside its band — exactly what the day search means by a correct day. */
  onTarget: boolean
  /** The macros outside their band, the worst miss first; `delta` is actual minus target, to the whole unit (kcal or grams). Empty when on target. */
  off: { macro: DayMacro; delta: number }[]
}

/** The planner's answer about one day's totals, macro by macro: the search band, never for what is said (see DayVerdict). */
export function dayVerdict(totals: MacroTargets, targets: MacroTargets): DayVerdict {
  if (dayWithinTolerance(totals, targets)) return { onTarget: true, off: [] }
  const off = DAY_MACROS
    .filter(macro => !macroOnTarget(macro, totals[macro], targets[macro]))
    .map(macro => ({ macro, delta: Math.round(totals[macro] - targets[macro]), past: distancePastBand(macro, totals[macro], targets[macro]) }))
    .sort((a, b) => b.past - a.past)
    .map(({ macro, delta }) => ({ macro, delta }))
  return { onTarget: false, off }
}

/**
 * The one miss a sentence names; null when nothing is. The Nutrition label and the day swap's warning both read it, so
 * the two can never name different misses. SINCE 11 DEC 2026 IT IS THE GRADE'S (meal-day-grade.ts, the rulebook's
 * Decision 4): calories past 10%, else protein under its 90% floor; never carbs or fat, which are a free split.
 */
export function namedMiss(totals: MacroTargets, targets: MacroTargets): { macro: DayMacro; delta: number } | null {
  return gradeMiss(totals, targets)
}

/**
 * The few words beside the day's calorie target on Nutrition: "on target", or
 * WHAT is off and by how much — "120 over", "protein 26 g over". Never "macros
 * off", which told nobody what to change.
 *
 * Calories are named whenever they are off: this sits on the line that reads
 * "target 1697 · …", so a bare "120 over" is about that number, as it always
 * was. Otherwise the macro furthest outside its own band is named.
 */
export function dayVerdictLabel(totals: MacroTargets, targets: MacroTargets): string {
  // THE GRADE'S WORDS since 11 Dec 2026 (meal-day-grade.ts): "on target" means calories within 10% and protein at its
  // floor, whatever the carb/fat split; protein over about 1.4x is a note ("on target · protein high"), never a miss.
  // WITH ITS UNIT (QA walk, 10 Nov 2026) and thousands as the rings card writes them (18 Nov 2026, N6).
  return dayGradeLabel(totals, targets)
}

/**
 * Weighted relative distance across all four macros — lower is better fit.
 * Calories dominate (the headline number, tightest band), protein is
 * weighted second (the macro users actually track), carbs/fat matter least
 * (loosest bands, meant to flex). Symmetric in both directions: overshooting
 * protein costs the same as undershooting it by the same ratio — the old
 * scoring only penalised a shortfall (`Math.max(0, target - actual)`), which
 * is exactly why nothing ever pushed back on the QA sweep's ~1.7x overshoot.
 */
export function macroDistanceScore(totals: MacroTargets, targets: MacroTargets): number {
  return relDiff(totals.calories, targets.calories) * 1.0
    + relDiff(totals.protein, targets.protein) * 0.6
    + relDiff(totals.carbs, targets.carbs) * 0.25
    + relDiff(totals.fat, targets.fat) * 0.25
}

/**
 * A LIKE IS A SORT KEY NOW, NOT A PENALTY — Ashley, 27 Sep 2026, from three
 * options: "New meals are made with your likes in mind and FAVOURED when
 * picking each day."
 *
 * Until then a day with nothing she liked cost SOFT_FOOD_MISS_PENALTY, 0.01 —
 * the cost of a 1% calorie miss — against a macro-distance score whose gaps
 * run several times that, so it could only win an almost exact tie: the
 * shape CLAUDE.md says can never decide anything. "Favoured" is a decision,
 * so it is a key: among correct days that repeat equally, one with something
 * she likes wins (see rankCombo for the order).
 *
 * CORRECTED, not quietly reversed. rankCombo's note said lifting it to a key
 * "makes a stated like ABSOLUTE within tolerance", and backed it out. Two
 * things changed that: her ruling asks for exactly that preference, and it is
 * not absolute — variety ranks AHEAD of it, so the dish she loves is served,
 * eaten, and then rests for a few days like any other.
 */

/**
 * Does this dish involve something they said they liked?
 *
 * THE SAME MATCHER THE DISLIKE FILTER USES (containsPhrase), over the dish
 * name and its ingredients. Until 27 Sep 2026 this was a raw substring, so
 * "eggs" never found an egg, "curries" never found a chicken curry and "fish"
 * never found salmon: each like was accepted, listed, and did nothing. Two
 * rules for "does this dish involve X" is the drift verifyProposal's own
 * comment already names as a defect.
 *
 * An option that breaks a current restriction never counts as liked — a like
 * must not be the reason a meal she now avoids gets served (breaksRestriction).
 */
export function optionMatchesLikedFood(option: PoolOption, liked: string[]): boolean {
  if (liked.length === 0 || option.breaksRestriction) return false
  const ingredientNames = option.ingredients.map(i => i.name)
  return liked.some(food => {
    if (containsPhrase(option.name, ingredientNames, food)) return true
    // A LIKE THAT NAMES SEVERAL FOODS IS A MEAL (11 Nov 2026): "chicken and rice", "porridge with banana". As one
    // phrase it matched almost nothing, so the like was listed and did nothing. A dish holding EVERY part matches.
    const parts = likedParts(food)
    return parts.length > 1 && parts.every(part => containsPhrase(option.name, ingredientNames, part))
  })
}

/** The foods a like names: split on "and", "with", "&", "+" and commas. One part means it is one food or one dish name. */
export function likedParts(like: string): string[] {
  return like.toLowerCase().split(/\s*(?:,|&|\+|\band\b|\bwith\b)\s*/).map(p => p.trim()).filter(p => p.length > 1)
}

/**
 * A FAMILIAR DISH: one he added himself (MY_MEAL_TAG) or hearted. His ruling, 11 Nov 2026, "My usual meals first":
 * familiar dishes come first on a week's menu and the day's pick works towards about half its meals being familiar
 * (familiarShortfall). A dish that breaks a current restriction is never familiar, for the reason it is never liked.
 */
const mealWords = (t: string) => t.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z\s]/g, ' ').split(/\s+/)
  .filter(w => w && !['and', 'with', 'a', 'the', 'of', 'on', 'in'].includes(w)).map(w => w.replace(/(es|s)$/, ''))
/**
 * Is this dish one of the meals he said he usually eats? Only a like that names a whole MEAL counts (two or more foods,
 * "chicken and rice"), never one food ("salmon"): every food in it must be in the dish's name.
 */
export function isHisUsualMeal(dishName: string, likes: readonly string[]): boolean {
  const dish = new Set(mealWords(dishName))
  return likes.some(like => {
    const words = mealWords(like)
    return words.length >= 2 && words.every(w => dish.has(w))
  })
}

export function isFamiliarOption(option: PoolOption): boolean {
  if (option.breaksRestriction) return false
  const tags = option.tags ?? []
  return tags.includes(MY_MEAL_TAG) || tags.includes(FAVOURITE_TAG)
}

/** How many of a day's meals are short of HALF being familiar. Zero when he has no familiar dish at all. */
export function familiarShortfall(mealsInDay: number, familiarInDay: number, hasAnyFamiliar: boolean): number {
  return hasAnyFamiliar ? Math.max(0, Math.ceil(mealsInDay / 2) - familiarInDay) : 0
}

/**
 * WHEN NO DAY CAN BE ON TARGET, HOW MUCH CLOSER THE REPEAT MUST FIT TO BE
 * SERVED AGAIN — in macroDistanceScore's units, where a 1% calorie miss is
 * 0.01. 27 Sep 2026 (CSCS delegation, basis in BACKLOG).
 *
 * This used to be REPEAT_TIEBREAK, a 0.01 penalty on a repeat that could only
 * win an almost exact tie, so a pool with no correct day served the identical
 * day all week: measured with dishes built from real foods, 35 of the 59
 * identical weeks in 200 profiles were days no combination could get on
 * target, most often because every dish overshoots protein. Such a day misses
 * either way; the only question is by how much. Three points — about 3% of
 * the day's calories, or 5% of its protein — is inside the day-to-day spread
 * of anybody's real intake, and the same three meals seven days running is
 * not a plan a coach would write. So among off-target days, any within this
 * margin of the closest counts as close enough, and variety chooses between
 * them; beyond it, fit decides exactly as it always did.
 *
 * IT NEVER REACHES AN ON-TARGET DAY. A correct day always outranks an
 * off-target one (rankCombo's tier), so this cannot trade a day inside the
 * bands for a novel one outside them — test:meal-variety §3b.
 */
export const OFF_TARGET_VARIETY_MARGIN = 0.03

/**
 * A combination's place in the order, compared field by field in the order
 * declared. Lower is better throughout.
 */
interface ComboRank {
  /**
   * 0 = the day SERVED is inside the tolerance bands, 1 = it is not. Never
   * traded away. "Served" includes a quiet resize (see QUIET_RESIZE_MIN).
   */
  tier: 0 | 1
  /**
   * How many slots hold YESTERDAY's meal in that slot. Ahead of every other
   * variety key (28 Sep 2026): a day that has to repeat something repeats the
   * oldest thing it can, never last night's plate.
   */
  backToBack: number
  /** How many slots hold a meal seen in the last VARIETY_REST_DAYS days. */
  repeats: number
  /**
   * 1 when she has said she likes something and the day holds none of it.
   * Behind variety, ahead of the resize: a liked dish is favoured among
   * correct days that repeat equally, and a small resize may be spent on it.
   *
   * AND, AHEAD OF THAT WITHIN THIS ONE KEY (11 Nov 2026, his "My usual meals first"): two for every meal the day is
   * short of half being FAMILIAR (isFamiliarOption). So a day with more of his own meals beats one with fewer, and
   * between equals the like decides as it always did. With no familiar dish this is 0 or 1 exactly as before.
   */
  likeMiss: number
  /**
   * How RECENTLY this day's meals were last served, summed across slots: a
   * meal from yesterday weighs VARIETY_MEMORY_DAYS, one from a week ago 1,
   * one not served in that time 0. Behind the like, so a like keeps the place
   * she ruled on, and ahead of the resize: among correct days that repeat
   * equally, the one whose meals have rested longest wins, so a week uses the
   * whole pool rather than cycling the same four.
   */
  recency: number
  /**
   * 1 when the day only reaches tolerance through a quiet resize, 0 when it
   * is served exactly as stored. Behind variety and ahead of fit, so a resize
   * is spent only where it buys a different day — never for a closer number.
   */
  resized: 0 | 1
  /** Weighted relative macro distance, plus the multi-exotic penalty. */
  fit: number
}

interface BestCombo {
  combo: Partial<Record<MealSlotName, PoolOption>>
  totals: MacroTargets
  rank: ComboRank
}

/**
 * WHY VARIETY IS A SORT KEY HERE AND NOT A PENALTY, which is the whole point
 * of this function.
 *
 * Until 19 Sep 2026 every preference — day-to-day variety, cuisine coherence,
 * stated likes — was a small constant added to the macro-distance score, and
 * variety's constant was 0.01, the cost of a 1% calorie miss. Measured over
 * 500 profiles walking a seven-day horizon with the history threaded exactly
 * as grocery-store does: **1.11 distinct days out of 7, and 89.4% of profiles
 * ate the identical day all week**. The gap between the best combination and
 * the best one sharing no meal with it is a median 0.033 — three times the
 * penalty — so the tiebreak could only ever win an almost exact tie. It was
 * not switched off; it could not work. (`measure:meal-variety` re-runs this.)
 *
 * A bigger constant is the wrong fix: any number large enough to buy variety
 * is by definition large enough to buy a day that misses its targets. The
 * right frame is that the app ALREADY has a definition of a correct day — the
 * tolerance bands — and every combination inside them is correct. Among
 * correct days, variety costs nothing real, so it should not be haggling with
 * macro fit in the same units at all.
 *
 * Hence the order below: tolerance, then variety, then fit. Since 27 Sep 2026
 * a stated like and a quiet resize sit between variety and fit — see
 * ComboRank.
 *
 * ONLY VARIETY WAS PROMOTED ON 19 SEP, AND THAT WAS DELIBERATE: a decision
 * about somebody's food preferences was not to be redefined in passing while
 * fixing variety. It was redefined on 27 Sep, on Ashley's own ruling, and
 * below variety rather than beside it — see the like key's note above
 * rankCombo's ComboRank.
 *
 * OUTSIDE TOLERANCE, VARIETY STAYS INSIDE A MARGIN. A day the app cannot
 * get right spends almost everything on getting it close: tier 1 ranks on fit
 * alone, and assembleDay then lets variety choose only among off-target days
 * within OFF_TARGET_VARIETY_MARGIN of the closest. CORRECTED 27 Sep 2026: this
 * said "outside tolerance nothing changes", with a 0.01 tiebreak, and that is
 * what served one off-target day seven days running — see the margin's note.
 * What still holds is the point of the old line: a day that misses its targets
 * by more than the margin is never chosen for its novelty.
 */
interface VarietyCost { backToBack: number; repeats: number; recency: number }
const NO_VARIETY_COST: VarietyCost = { backToBack: 0, repeats: 0, recency: 0 }

function rankCombo(inTolerance: boolean, variety: VarietyCost, fit: number, resized: 0 | 1 = 0, likeMiss = 0): ComboRank {
  if (inTolerance) return { tier: 0, ...variety, likeMiss, resized, fit }
  return { tier: 1, ...NO_VARIETY_COST, likeMiss: 0, resized: 0, fit }
}

/**
 * VARIETY, IN THREE STEPS — Ashley, 28 Sep 2026, on the live day strip: "a
 * lot of the days just repeat meals in a slightly different order."
 * measure:meal-repeats found why: with one count for "seen in the last three
 * days", a day that had to repeat something treated last night's dinner the
 * same as one from three days ago, so 7.8 of 28 servings a week came straight
 * back the next day (leftovers off; the leftovers she chose add their own on
 * top). Now: never yesterday's if avoidable, then nothing from the last
 * VARIETY_REST_DAYS, then her likes, then the meals that have rested longest
 * across VARIETY_MEMORY_DAYS.
 */
const VARIETY_REST_DAYS = 3
export const VARIETY_MEMORY_DAYS = 6

/**
 * Days since each slot's meal was last served there (1 = yesterday, 0 = not in
 * the history). Compared by DISH, not by name (29 Sep 2026): `history` holds
 * dish identities (see meal-dish-identity.ts) and `dishOf` gives each option's,
 * so "the bowl" and "the bowl + honey" are one dish that was served yesterday.
 */
function varietyCost(
  slots: MealSlotName[],
  combo: Partial<Record<MealSlotName, PoolOption>>,
  recentDishes: Partial<Record<MealSlotName, string[]>>,
  dishOf: Map<PoolOption, string>,
): VarietyCost {
  let backToBack = 0, repeats = 0, recency = 0
  for (const s of slots) {
    const history = recentDishes[s] ?? []
    const i = history.lastIndexOf(dishOf.get(combo[s]!) ?? combo[s]!.name)
    if (i < 0) continue
    const age = history.length - i
    if (age === 1) backToBack++
    if (age <= VARIETY_REST_DAYS) repeats++
    recency += Math.max(0, VARIETY_MEMORY_DAYS + 1 - age)
  }
  return { backToBack, repeats, recency }
}

/**
 * HOW FAR ONE DISH MAY BE RESIZED FOR ITS DAY TO COUNT AS A CORRECT DAY IN
 * THE SEARCH — 27 Sep 2026, after Ashley reported the same meals every day.
 *
 * Tier 0 above used to be judged on each combination's STORED macros, and the
 * repair-scale below ran only afterwards, on the winner. Every option is sized
 * to the targets of the day its pool was generated, so once the targets move
 * (weigh-ins, a macro split, a goal) few or no stored combinations land inside
 * the bands any more. Variety then fell back to the 0.01 tiebreak, the same
 * day won every day, and the repair quietly pulled that one day on target —
 * so `withinTolerance` read true, no resize offer appeared, and nothing on
 * screen said anything was wrong. Measured with dishes built from real foods
 * and sized the way verifyProposal accepts them (200 profiles, 7 days):
 * 2.85 distinct days a week with NO drift and 30% of weeks identical; a 10%
 * drift, 1.11 and 89.5%, with 73% of those days still reading on target.
 *
 * So a combination the app can bring on target by resizing its largest free
 * dish now counts as the correct day it will be SERVED as — the same resize
 * the app already applies, judged before the choice instead of after it.
 *
 * WHY A NARROWER RANGE THAN THE REPAIR'S OWN 0.4-2.5x (CSCS delegation, basis
 * in BACKLOG). The repair's range is a sanity bound for a day with no better
 * option; here a resize is being CHOSEN to buy a different day, and doubling a
 * dinner so that it can be served on a Tuesday is not the same meal any more.
 * Within about a quarter either way a dish is the same dish at a different
 * portion — ordinary serving variation — so that is the whole of what variety
 * may spend. Beyond it, the day is judged exactly as before.
 */
export const QUIET_RESIZE_MIN = 0.75
export const QUIET_RESIZE_MAX = 1.35

/**
 * How far outside a band the ESTIMATED resized day may sit and still be worth
 * resizing exactly. Rounding a counted ingredient (2 eggs scaled to 2.6 is 3)
 * moves the real day away from the estimate, so the slack is generous; it only
 * decides what gets looked at, never what gets served.
 */
const RESIZE_ESTIMATE_SLACK = 0.05

/** dayWithinTolerance with every band widened by `slack` (a fraction of the target). */
function dayNearTolerance(totals: MacroTargets, targets: MacroTargets, slack: number): boolean {
  if (targets.calories <= 0) return true
  const calOk = relDiff(totals.calories, targets.calories) <= DAY_CALORIE_TOLERANCE + slack
  const proteinOk = targets.protein <= 0 || (totals.protein >= targets.protein * (DAY_PROTEIN_LOWER_RATIO - slack) && totals.protein <= targets.protein * (DAY_PROTEIN_UPPER_RATIO + slack))
  const carbOk = relDiff(totals.carbs, targets.carbs) <= DAY_CARB_TOLERANCE + slack
  const fatOk = relDiff(totals.fat, targets.fat) <= DAY_FAT_TOLERANCE + slack
  return calOk && proteinOk && carbOk && fatOk
}

/**
 * Resizes the largest unpinned dish in `chosen` so the day's calories close
 * on the target, exactly as the post-search repair does. Null when there is
 * no free dish or the resize is outside [minFactor, maxFactor] or absurd.
 * Does not judge the result — callers decide what an acceptable day is.
 */
/**
 * NO MEAL SERVED FAR FROM ITS SHARE OF THE DAY (runs 7-10, M60, 20 Oct 2026). Sam's day showed an 818 kcal lunch
 * beside a 222 kcal dinner: the lunch was pinned (a leftover, oversized by the H36 costing bug), and the day's repair
 * shrank the largest FREE dish, the dinner, to 0.48x of its share to land the calories. On a day with a pinned
 * meal, a resize may now leave a meal only inside this band of its slot budget; one that would fall outside it is not
 * made, and the day is served as the closest honest miss, its miss named. The basis (CSCS delegation, general performance nutrition): a main meal under
 * about 60% of an even share is a snack-sized meal and its protein falls below a useful per-meal dose; over 150% is
 * the same problem in another meal. Measured on modelled weeks before the change: 0 of 5,600 servings outside it, so
 * it binds only where a meal is pinned far from its share (her own, a leftover, a moved copy). Pinned meals are
 * never resized and never judged: their sizes are hers.
 */
export const MEAL_SHARE_BAND: Readonly<Record<'main' | 'snack', readonly [number, number]>> = { main: [0.6, 1.5], snack: [0.5, 2.0] }

/** The day's slot budgets, from the slots it holds: no lunch is a two-meal day, a snack slot means snacks. */
function shareBudgets(chosen: Partial<Record<MealSlotName, PoolOption>>, targets: MacroTargets): Partial<Record<MealSlotName, MacroTargets>> {
  // A day with lunch and no breakfast is a two-meal day with breakfast skipped (lunch 45%, dinner 55%), never a
  // three-meal day missing its breakfast.
  return computeSlotBudgets(targets, chosen.lunch && chosen.breakfast ? 3 : 2, chosen.snack != null, !!chosen.lunch && !chosen.breakfast)
}

/** Is `kcal` inside the share band for `slot` on a day with these budgets? A slot with no budget is not judged. */
export function withinMealShare(slot: MealSlotName, kcal: number, budgets: Partial<Record<MealSlotName, MacroTargets>>): boolean {
  const budget = budgets[slot]?.calories
  if (!budget || budget <= 0) return true
  const [lo, hi] = MEAL_SHARE_BAND[slot === 'snack' ? 'snack' : 'main']
  const share = kcal / budget
  return share >= lo && share <= hi
}

function resizeLargestFreeSlot(
  chosen: Partial<Record<MealSlotName, PoolOption>>,
  pinned: Partial<Record<MealSlotName, PoolOption>>,
  targets: MacroTargets,
  minFactor: number,
  maxFactor: number,
  /** True in the search: skip the food lookups for a day whose estimate is plainly off target. */
  judgeFirst = false,
): { chosen: Partial<Record<MealSlotName, PoolOption>>; totals: MacroTargets } | null {
  const entries = Object.entries(chosen) as [MealSlotName, PoolOption][]
  const repairable = entries.filter(([s]) => pinned[s] == null)
  if (repairable.length === 0) return null
  const [largestSlot, largestOption] = repairable.reduce((a, b) => (b[1].macros.calories > a[1].macros.calories ? b : a))
  const othersTotal = sumOptionMacros(entries.filter(([s]) => s !== largestSlot).map(([, o]) => o))
  const neededKcal = Math.max(0, targets.calories - othersTotal.calories)
  // Cheap first: the factor is known before a single ingredient is touched,
  // and most combinations in a real search fall outside the quiet range.
  const factor = largestOption.macros.calories > 0 ? neededKcal / largestOption.macros.calories : 1
  // A resize that would take the largest free dish outside its share of the day spreads over the free dishes instead.
  // ONLY ON A DAY WITH A PINNED MEAL (a pin is what pushes the rest of the day around, Sam's leftover lunch), and the
  // answer is NO RESIZE: the day is served as it is and its miss is named (her 18 Oct "name the miss"), rather than
  // one meal paying for the pin. Not spread over the other meals, and not applied on an unpinned day, because both
  // move her 17 Sep refit ruling (what is absorbed quietly and what is offered): measured, a spread made a 60% drift
  // fit silently and a band on unpinned days refused 15% drifts the ruling absorbs (test:meal-refit).
  const anyPinned = Object.values(pinned).some(p => p != null)
  if (anyPinned && !withinMealShare(largestSlot, largestOption.macros.calories * factor, shareBudgets(chosen, targets))) return null
  if (!(factor >= minFactor && factor <= maxFactor)) return null
  if (judgeFirst) {
    // Still cheap: a resize multiplies every ingredient by one factor, so the
    // day it would make is known to within rounding before a food is looked
    // up. Skip the lookup when that estimate is plainly off target anyway —
    // the exact day is judged again below by the caller, so the estimate can
    // only ever turn a day away, never let one in.
    const estimate: MacroTargets = {
      calories: othersTotal.calories + largestOption.macros.calories * factor,
      protein: othersTotal.protein + largestOption.macros.protein * factor,
      carbs: othersTotal.carbs + largestOption.macros.carbs * factor,
      fat: othersTotal.fat + largestOption.macros.fat * factor,
    }
    if (!dayNearTolerance(estimate, targets, RESIZE_ESTIMATE_SLACK)) return null
  }
  const scaleResult = scaleToTarget(
    largestOption.ingredients,
    { kcal: largestOption.macros.calories, protein: largestOption.macros.protein, carbs: largestOption.macros.carbs, fat: largestOption.macros.fat },
    {
      kcal: neededKcal,
      protein: Math.max(0, targets.protein - othersTotal.protein),
      carbs: Math.max(0, targets.carbs - othersTotal.carbs),
      fat: Math.max(0, targets.fat - othersTotal.fat),
    },
  )
  if (scaleResult.rejectedReason) return null
  const recomputed = computeMealMacros(scaleResult.ingredients)
  const adjustedOption: PoolOption = { ...largestOption, ingredients: scaleResult.ingredients, macros: macrosToTargets(recomputed) }
  const resized = { ...chosen, [largestSlot]: adjustedOption }
  return { chosen: resized, totals: sumOptionMacros(Object.values(resized) as PoolOption[]) }
}

/**
 * Keeps whichever of the two ranks higher, and the FIRST on an exact tie, so
 * the result is stable for a given pool order the way the old strict `<` was.
 * The candidate's combo is copied here because the search mutates one object
 * as it walks.
 */
function betterOf(current: BestCombo | null, candidate: BestCombo): BestCombo {
  if (!current) return { ...candidate, combo: { ...candidate.combo } }
  const a = candidate.rank
  const b = current.rank
  if (a.tier !== b.tier) return a.tier < b.tier ? { ...candidate, combo: { ...candidate.combo } } : current
  if (a.backToBack !== b.backToBack) return a.backToBack < b.backToBack ? { ...candidate, combo: { ...candidate.combo } } : current
  if (a.repeats !== b.repeats) return a.repeats < b.repeats ? { ...candidate, combo: { ...candidate.combo } } : current
  if (a.likeMiss !== b.likeMiss) return a.likeMiss < b.likeMiss ? { ...candidate, combo: { ...candidate.combo } } : current
  if (a.recency !== b.recency) return a.recency < b.recency ? { ...candidate, combo: { ...candidate.combo } } : current
  if (a.resized !== b.resized) return a.resized < b.resized ? { ...candidate, combo: { ...candidate.combo } } : current
  return a.fit < b.fit ? { ...candidate, combo: { ...candidate.combo } } : current
}

/**
 * Picks one option per active slot from `pools` to best match the day's
 * targets across all four macros: calories within ±5%, protein within
 * −5%/+15% (a real two-sided band, not a one-sided floor), carbs and fat
 * within a looser ±25% each (see dayWithinTolerance/macroDistanceScore).
 * Pools are small (a few options per slot), so this is a full cartesian
 * search over every combination rather than a heuristic — cheap and exact.
 * Among combinations that hit every band, prefers the one repeating the
 * fewest names in `recentNames`, and the closest macro fit among those. See
 * `rankCombo` for why variety is a sort key rather than a penalty, and for
 * what happens when no combination hits every band. A slot whose entire pool
 * was used recently can still repeat: this is a preference, not a constraint
 * the pool must satisfy.
 *
 * If NO combination reaches tolerance, applies one bounded proportional
 * scale to the day's single largest-calorie slot (closing exactly the gap
 * the OTHER chosen slots leave) rather than shipping an out-of-tolerance day
 * or perturbing every slot's choice. If even that scale would be absurd
 * (>2.5x/<0.4x), the closest combination ships as-is with withinTolerance:false
 * — an honest miss, not a forced number.
 */
export function assembleDay(
  pools: Partial<Record<MealSlotName, PoolOption[]>>,
  targets: MacroTargets,
  recentNames: Partial<Record<MealSlotName, string[]>> = {},
  /**
   * Food LIKES (typed likes plus hearted meal names) — a sort key among
   * correct days, ranked after variety (rankCombo). An option marked
   * breaksRestriction never counts as liked. Hard dislikes are a different
   * channel entirely (verifyProposal's dislikedFoods filter) and are
   * unaffected by this.
   */
  softLikedFoods: string[] = [],
  /**
   * PINNED SLOTS — the "plan the rest of my meals" half (Ashley, 1 Sep
   * 2026). A pinned slot's option is the only candidate for that slot, so
   * the cartesian search below optimises the FREE slots to land the whole
   * day inside the same tolerance bands — the pin's macros count toward the
   * day like any other meal, they just aren't negotiable.
   *
   * Until this existed, a manual pick was overlaid AFTER assembly
   * (App.tsx), so the other slots were chosen as if the swap had never
   * happened and the day's totals quietly drifted. That applied to every
   * manual swap, not just custom meals — one model now, not two.
   *
   * The repair-scale below must never touch a pinned slot: a custom meal's
   * quantities are the user's own stated facts, and "we adjusted your
   * breakfast" is exactly what this feature promises not to do.
   *
   * ONE EXCEPTION: a pinned meal marked breaksRestriction is set aside and
   * the slot is chosen as if unpinned (see the top of the body).
   */
  pinned: Partial<Record<MealSlotName, PoolOption>> = {},
): AssembledDay {
  // NEVER SERVED WHILE IT BREAKS A RESTRICTION — Ashley's ruling, 27 Sep 2026,
  // from three options: "stop serving it". A kept meal (hearted, or asked for
  // by name) survives a regenerate unchecked, so a pool can hold one that
  // breaks a restriction added since; the caller marks it (breaksRestriction).
  // It is left out of the search, and a pick for this date that names it is
  // SET ASIDE for this slot rather than deleted, so lifting the restriction
  // brings both back. `alternatives` still returns the whole pool: the swap
  // list shows a clashing meal greyed, with the reason, as it always did.
  const servable: Partial<Record<MealSlotName, PoolOption[]>> = {}
  for (const [s, opts] of Object.entries(pools) as [MealSlotName, PoolOption[] | undefined][]) {
    servable[s] = (opts ?? []).filter(o => !o.breaksRestriction)
  }
  pinned = Object.fromEntries(
    (Object.entries(pinned) as [MealSlotName, PoolOption | undefined][]).filter(([, o]) => o != null && !o.breaksRestriction),
  ) as Partial<Record<MealSlotName, PoolOption>>
  const requestedSlots = Object.keys(pools) as MealSlotName[]
  const slots = requestedSlots.filter(s => (servable[s]?.length ?? 0) > 0 || pinned[s] != null)
  const missingSlots = requestedSlots.filter(s => (servable[s]?.length ?? 0) === 0 && pinned[s] == null)

  if (slots.length === 0) {
    return { chosen: {}, totals: { calories: 0, protein: 0, carbs: 0, fat: 0 }, withinTolerance: false, alternatives: pools, missingSlots }
  }

  // Held in a wrapper object (not a bare `let`) so TS's control-flow narrowing
  // doesn't get confused by the closure below mutating it across calls.
  const state: { best: BestCombo | null } = { best: null }
  // Every off-target day the search sees, for the margin choice after it —
  // only read when no day at all reaches tolerance.
  const offTarget: { combo: Partial<Record<MealSlotName, PoolOption>>; totals: MacroTargets; variety: VarietyCost; likeMiss: number; fit: number }[] = []

  // WORKED OUT ONCE PER OPTION, not once per combination: whether a dish holds
  // something she likes, and whether it is exotic, depend on the dish alone,
  // and the search visits each dish in every combination it is part of
  // (28 Sep 2026: the like check alone was 0.6 of 2.8 seconds of a week).
  const likedOption = new Map<PoolOption, boolean>()
  const familiarOption = new Map<PoolOption, boolean>()
  let hasAnyFamiliar = false
  const exoticOption = new Map<PoolOption, boolean>()
  // WHICH DISH each option is, and which dishes were served lately (29 Sep
  // 2026): an option she edited is a copy of its base and counts as it.
  const dishOf = new Map<PoolOption, string>()
  const recentDishes: Partial<Record<MealSlotName, string[]>> = {}
  for (const s of slots) {
    const keys = dishKeysFor(pools[s])
    recentDishes[s] = (recentNames[s] ?? []).map(n => dishKeyOf(keys, n))
    for (const o of pinned[s] != null ? [pinned[s]!] : servable[s] ?? []) {
      likedOption.set(o, softLikedFoods.length > 0 && optionMatchesLikedFood(o, softLikedFoods))
      const familiar = isFamiliarOption(o)
      familiarOption.set(o, familiar)
      if (familiar) hasAnyFamiliar = true
      exoticOption.set(o, isExoticOption(o))
      dishOf.set(o, dishKeyOf(keys, o.name))
    }
  }

  /** Whether this meal's dish was served there within the rest window the variety keys count (varietyCost's `repeats`). */
  const servedLately = (s: MealSlotName, o: PoolOption): boolean => {
    const history = recentDishes[s] ?? []
    const i = history.lastIndexOf(dishOf.get(o) ?? o.name)
    return i >= 0 && history.length - i <= VARIETY_REST_DAYS
  }

  function search(index: number, combo: Partial<Record<MealSlotName, PoolOption>>): void {
    if (index === slots.length) {
      const chosenOptions = slots.map(s => combo[s]!)
      const totals = sumOptionMacros(chosenOptions)
      const variety = varietyCost(slots, combo, recentDishes, dishOf)
      // Cuisine coherence (meal-realism round): each slot's pool already
      // caps at one exotic option, but nothing previously stopped a day from
      // picking THAT exotic option in every slot at once. Soft tiebreak only
      // — a day with 2+ exotic picks is a mild penalty, not excluded, since
      // calorie/protein fit always wins first.
      const exoticSlots = slots.filter(s => exoticOption.get(combo[s]!)).length
      const exoticPenalty = exoticSlots > 1 ? (exoticSlots - 1) * 0.005 : 0
      // At least ONE liked thing in the day, not as many as possible: someone
      // who says they love salmon wants salmon once, not at every meal.
      const noLike = softLikedFoods.length > 0
        && !slots.some(s => likedOption.get(combo[s]!)) ? 1 : 0
      // ABOUT HALF THE DAY HIS OWN MEALS, counted ahead of the like inside the one key (see ComboRank.likeMiss).
      // A meal of his counts only when it has RESTED (not served in that meal within VARIETY_REST_DAYS). Without this
      // the key tilts which meal repeats: where some meal has to come back, the day with his dinner again outranked
      // the day repeating a plan dish, and measured, a usual dinner was served two nights running.
      const likeMiss = familiarShortfall(slots.length, slots.filter(s => familiarOption.get(combo[s]!) && !servedLately(s, combo[s]!)).length, hasAnyFamiliar) * 2 + noLike
      // The multi-exotic nudge lives INSIDE fit, at the magnitude it has
      // always had. A like is a key of its own — see rankCombo.
      const nudges = exoticPenalty
      if (dayWithinTolerance(totals, targets)) {
        state.best = betterOf(state.best, { combo, totals, rank: rankCombo(true, variety, macroDistanceScore(totals, targets) + nudges, 0, likeMiss) })
        return
      }
      // Off target as stored: judge the day it would be SERVED as, if a quiet
      // resize gets it there. See QUIET_RESIZE_MIN. Never with a slot missing,
      // for the same reason the post-search repair refuses one.
      const quiet = missingSlots.length === 0
        ? resizeLargestFreeSlot(combo, pinned, targets, QUIET_RESIZE_MIN, QUIET_RESIZE_MAX, true)
        : null
      if (quiet && dayWithinTolerance(quiet.totals, targets)) {
        state.best = betterOf(state.best, { combo: quiet.chosen, totals: quiet.totals, rank: rankCombo(true, variety, macroDistanceScore(quiet.totals, targets) + nudges, 1, likeMiss) })
        return
      }
      const fit = macroDistanceScore(totals, targets) + nudges
      offTarget.push({ combo: { ...combo }, totals, variety, likeMiss, fit })
      state.best = betterOf(state.best, { combo, totals, rank: rankCombo(false, variety, fit) })
      return
    }
    const slot = slots[index]
    const candidates = pinned[slot] != null ? [pinned[slot]!] : servable[slot]!
    for (const option of candidates) {
      combo[slot] = option
      search(index + 1, combo)
    }
  }
  search(0, {})

  if (!state.best) {
    return { chosen: {}, totals: { calories: 0, protein: 0, carbs: 0, fat: 0 }, withinTolerance: false, alternatives: pools, missingSlots }
  }

  // NO DAY REACHES TOLERANCE: among the off-target days within the margin of
  // the closest, the one repeating least recent food, then one holding
  // something she likes, then the closest. See
  // OFF_TARGET_VARIETY_MARGIN. The closest itself is always within the
  // margin, so with no history this is exactly the old choice.
  if (state.best.rank.tier === 1) {
    const closest = state.best.rank.fit
    let pick: (typeof offTarget)[number] | null = null
    for (const c of offTarget) {
      if (c.fit > closest + OFF_TARGET_VARIETY_MARGIN) continue
      // The same order as a correct day's, fit last.
      const key = (x: typeof c) => [x.variety.backToBack, x.variety.repeats, x.likeMiss, x.variety.recency, x.fit]
      const better = (x: typeof c, y: typeof c) => {
        const [kx, ky] = [key(x), key(y)]
        for (let k = 0; k < kx.length; k++) if (kx[k] !== ky[k]) return kx[k] < ky[k]
        return false
      }
      if (!pick || better(c, pick)) pick = c
    }
    if (pick) state.best = { combo: pick.combo, totals: pick.totals, rank: rankCombo(false, pick.variety, pick.fit) }
  }

  let chosen = state.best.combo
  let totals = state.best.totals
  let withinTolerance = dayWithinTolerance(totals, targets)

  // The repair scale below only ever redistributes calories AMONG slots that
  // actually have real options — it must never run when a slot is missing
  // entirely, or it silently folds that slot's whole calorie (and implicitly
  // protein) budget into whatever dish happens to be largest, which is
  // exactly the "day quietly short a meal but reads as fine" bug this
  // function must not produce. A missing slot always ships as an honest
  // out-of-tolerance day instead.
  if (!withinTolerance && missingSlots.length === 0) {
    // Only unpinned slots are candidates for repair — see pinned's doc
    // comment. A day that misses tolerance with every free slot already
    // optimal ships as the honest miss rather than editing the user's meal.
    // The SAME resize the search's quiet resize uses, over the scaler's own
    // sane-portion range rather than the quiet one: this is the last resort
    // for a day with no better option, not a choice made to buy variety.
    const candidate = resizeLargestFreeSlot(chosen, pinned, targets, MIN_SCALE_FACTOR, MAX_SCALE_FACTOR)
    if (candidate) {
      const candidateTotals = candidate.totals
      // scaleToTarget is calorie-only — it has no way to bound protein, carbs
      // or fat individually, so scaling one dish up to also cover a shortfall
      // elsewhere can land well past target on any of them. Accept the
      // repair only if it lands the day fully within every band, OR — when it
      // doesn't quite clear every band — if it's a strictly closer fit than
      // the unrepaired combo AND still respects the protein upper rail (never
      // trade a calorie fix for a protein blowout, the QA sweep's original
      // ~1.7x-overshoot failure mode). Otherwise the unrepaired combo ships
      // as the honest miss.
      const candidateWithinTolerance = dayWithinTolerance(candidateTotals, targets)
      const proteinRatio = targets.protein > 0 ? candidateTotals.protein / targets.protein : 1
      const isCloser = macroDistanceScore(candidateTotals, targets) < macroDistanceScore(totals, targets)
      if (candidateWithinTolerance || (isCloser && proteinRatio <= DAY_PROTEIN_UPPER_RATIO)) {
        chosen = candidate.chosen
        totals = candidateTotals
        withinTolerance = candidateWithinTolerance
      }
    }
  }

  return { chosen, totals, withinTolerance, alternatives: pools, missingSlots }
}

/**
 * Adapts today's assembled picks into the legacy MealPlanDay[] shape the
 * chat context and its offline canned-response fallback (chat-assistant.ts)
 * already consume — keeps those two modules untouched by the M1 pool-model
 * rewrite rather than rippling the shape change through them too.
 */
export function chosenToMealPlanDays(chosen: Partial<Record<MealSlotName, PoolOption>>): import('./types').MealPlanDay[] {
  const SLOT_ORDER: MealSlotName[] = ['breakfast', 'lunch', 'dinner', 'snack']
  return SLOT_ORDER.filter(s => chosen[s]).map(slot => {
    const option = chosen[slot]!
    return {
      meal: slot.charAt(0).toUpperCase() + slot.slice(1),
      items: [{
        name: option.name,
        calories: Math.round(option.macros.calories),
        protein: Math.round(option.macros.protein),
        carbs: Math.round(option.macros.carbs),
        fat: Math.round(option.macros.fat),
        portion_size: option.ingredients.map(i => `${i.quantity}${i.unit} ${i.name}`).join(', '),
        prep: option.prep ?? '',
        substitution: '',
        ingredients: option.ingredients.map(i => `${i.quantity}${i.unit} ${i.name}`),
        // Unlike M0's ban on this field (the old Edamam-verification claim
        // was fictional), true here is honest: this macro figure passed the
        // real food-db + diet-rules + portion-scaler pipeline. This adapter
        // output is chat-context-only, never persisted or shown as a badge.
        // ...and so it is NOT claimed for a meal cooked for him elsewhere: an assumed size has been through nothing.
        is_verified: !option.elsewhere && !option.tags?.includes('cooked-elsewhere'),
        ...(option.elsewhere || option.tags?.includes('cooked-elsewhere') ? { cooked_elsewhere: true } : {}),
      }],
    }
  })
}
