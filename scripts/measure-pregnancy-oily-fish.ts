// measure:pregnancy-oily-fish — oily fish in a pregnant person's served weeks (his ruling 1 Dec 2026, "Build new plans
// under it": at most 2 portions a week). Library pools for five calorie targets, served for 28 days through the app's
// own serveDates with the pregnancy shape; every rolling 7-day window counted with Nutrition's own counter.
import { MEAL_LIBRARY } from '../src/lib/meal-library-data'
import { fitDishToBudget, chooseFromLibrary } from '../src/lib/meal-library'
import { computeSlotBudgets, verifyProposal, type PoolOption } from '../src/lib/meal-generation'
import { serveDates, addDays, type MealShape } from '../src/lib/meal-rotation'
import { pregnancyFishCount } from '../src/lib/pregnancy-food'
import type { MealSlotName } from '../src/lib/meal-store'
import type { MacroTargets } from '../src/lib/types'

const SLOTS: MealSlotName[] = ['breakfast', 'lunch', 'dinner', 'snack']
const START = '2026-11-09'
const DATES = Array.from({ length: 28 }, (_, i) => addDays(START, i))
const GRID: MacroTargets[] = [[1800, 120], [2000, 130], [2200, 140], [2400, 150], [2700, 160]].map(([kcal, protein]) => {
  const fat = Math.round((kcal * 0.28) / 9)
  return { calories: kcal, protein, fat, carbs: Math.round((kcal - protein * 4 - fat * 9) / 4) }
})
let windows = 0, over = 0, max = 0
const perTarget: string[] = []
for (const targets of GRID) {
  const budgets = computeSlotBudgets(targets, 3, true)
  const pools: Partial<Record<MealSlotName, PoolOption[]>> = {}
  for (const slot of SLOTS) {
    const out: PoolOption[] = []
    // In the order a new plan's seed takes them (chooseFromLibrary), up to a deep pool, as generateMealPools does.
    for (const dish of chooseFromLibrary(MEAL_LIBRARY, { slot, haveNames: [], haveCuisines: [], budget: budgets[slot], eatsMeat: true, eatsDairy: true, rotation: 0 } as never)) {
      if (out.length >= 100) continue
      const opt = verifyProposal(fitDishToBudget(dish, budgets[slot]!).dish, slot, budgets[slot]!, ['pregnancy'], [])
      if (opt) out.push(opt)
    }
    pools[slot] = out
  }
  const shape: MealShape = { mealsPerDay: 3, includeSnacks: true, skipBreakfast: undefined, pregnant: true } as MealShape
  const served = serveDates({ dates: DATES, pools, targets, shape })
  let tMax = 0, tOver = 0
  for (let i = 0; i + 7 <= served.length; i++) {
    const n = pregnancyFishCount(served.slice(i, i + 7).map(d => d.day)).oilyPortions
    windows++; if (n > 2.05) { over++; tOver++ } ; max = Math.max(max, n); tMax = Math.max(tMax, n)
  }
  perTarget.push(`${targets.calories} kcal: worst week ${tMax} portions, ${tOver} of 22 weeks over 2`)
}
console.log(perTarget.join('\n'))
console.log(`\nALL: ${windows} rolling weeks, ${over} over 2 portions (${(100 * over / windows).toFixed(1)}%), worst ${max}`)
// AS A GATE (test:pregnancy-oily-library, 3 Dec 2026, the lead's review): the library weeks are the ones that caught a
// salmon lunch and a salmon dinner on one day (3 of 110 weeks over), which the hand-built pools of
// test:pregnancy-oily-cap never put side by side. Every rolling week at two or under, and some week serving one.
if (process.argv.includes('--gate')) {
  console.log(`${windows} rolling weeks read`)
  if (over > 0 || max < 0.9 || windows < 100) { console.log(`FAILED: ${over} over two portions, worst ${max}`); process.exit(1) }
  console.log('Every library week holds at most two portions of oily fish, and one fits.')
}
