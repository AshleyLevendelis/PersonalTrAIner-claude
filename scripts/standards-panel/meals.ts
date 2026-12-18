// The panel's week of meals, built OFFLINE from the app's own library and its own verification and serving functions.
// Nothing here is a model call: the dishes are the library's (original, written by hand), re-portioned to the person's
// meal by the app's fit, accepted only by the app's `verifyProposal` (which carries the diet and the allergy rules),
// then served over seven dates by `serveDates`, the function the Nutrition tab runs. What the panel then asks of the
// week (an allergen, a pregnancy food, the energy) it asks with its OWN lists, never the app's, so a fault in the
// app's filter cannot hide itself.
import { MEAL_LIBRARY } from '../../src/lib/meal-library-data'
import { chooseFromLibrary } from '../../src/lib/meal-library'
import { computeSlotBudgets, verifyProposal, skipsBreakfast, type PoolOption } from '../../src/lib/meal-generation'
import { buildRotation, serveDates, type MealShape } from '../../src/lib/meal-rotation'
import { isPregnant } from '../../src/lib/health-conditions'
import { mealRestrictionsOf } from '../../src/lib/health-conditions'
import type { MealSlotName } from '../../src/lib/meal-store'
import type { MacroTargets, UserProfile } from '../../src/lib/types'

export interface PanelMeal { slot: string; name: string; lines: string[]; macros: MacroTargets }
export interface PanelDay { date: string; meals: PanelMeal[]; totals: MacroTargets }
export interface PanelMealWeek { days: PanelDay[]; poolSizes: Record<string, number>; missing: string[] }

export const WEEK_DATES = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2026, 11, 21 + i)).toISOString().slice(0, 10))

export function buildMealWeek(profile: UserProfile, targets: MacroTargets): PanelMealWeek | null {
  const prefs = mealRestrictionsOf(profile)
  const shape = { mealsPerDay: profile.meals_per_day ?? 3, includeSnacks: profile.include_snacks ?? true }
  const mealShape: MealShape = { mealsPerDay: profile.meals_per_day, skipBreakfast: skipsBreakfast(profile), includeSnacks: profile.include_snacks, batchCooking: profile.batch_cooking, variety: profile.meal_variety ?? undefined, elsewhere: profile.meals_elsewhere, pregnant: isPregnant(profile) }
  const budgets = computeSlotBudgets(targets, shape.mealsPerDay, shape.includeSnacks, mealShape.skipBreakfast)
  const pools: Partial<Record<MealSlotName, PoolOption[]>> = {}
  const poolSizes: Record<string, number> = {}
  const missing: string[] = []
  for (const [slot, budget] of Object.entries(budgets) as [MealSlotName, MacroTargets][]) {
    const have: string[] = []
    const out: PoolOption[] = []
    const ranked = chooseFromLibrary(MEAL_LIBRARY, { slot, haveNames: have, haveCuisines: [], budget, cookingTime: profile.cooking_time_preference, eatsMeat: !prefs.includes('vegan') && !prefs.includes('vegetarian'), eatsDairy: !prefs.includes('vegan') && !prefs.includes('dairy-free') })
    for (const dish of ranked) {
      if (out.length >= 7) break
      const opt = verifyProposal(dish, slot, budget, prefs, [], profile.disliked_foods ?? [])
      if (opt) out.push(opt)
    }
    pools[slot] = out
    poolSizes[slot] = out.length
    if (out.length === 0) missing.push(slot)
  }
  if (Object.values(pools).every(p => !p || p.length === 0)) return null
  const rotation = buildRotation(pools, targets, [], mealShape)
  const served = serveDates({ dates: WEEK_DATES, pools, targets, shape: mealShape, rotation })
  return {
    days: served.map(s => ({
      date: s.date,
      meals: (Object.entries(s.day.chosen) as [string, PoolOption][]).map(([slot, o]) => ({ slot, name: o.name, lines: o.ingredients.map(i => `${i.quantity}${i.unit} ${i.name}`), macros: o.macros })),
      totals: s.day.totals,
    })),
    poolSizes, missing,
  }
}
