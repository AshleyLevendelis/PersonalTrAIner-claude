// test:pregnancy-oily-cap — A PREGNANT PERSON'S WEEK HOLDS AT MOST TWO PORTIONS OF OILY FISH (his ruling 1 Dec 2026,
// "Build new plans under it"). Library pools in the order a new plan's seed takes them (the walk's pregnant persona
// was served about 4-5 portions; measure:pregnancy-oily-fish found 90 of 110 rolling weeks over before this), served
// through the app's own serveDates. Her own pick is never removed, and is still counted.
import { MEAL_LIBRARY } from '../src/lib/meal-library-data'
import { fitDishToBudget, chooseFromLibrary } from '../src/lib/meal-library'
import { computeSlotBudgets, verifyProposal, type PoolOption } from '../src/lib/meal-generation'
import { serveDates, addDays, type MealShape } from '../src/lib/meal-rotation'
import { USER_REQUESTED_TAG } from '../src/lib/meal-store'
import { pregnancyFishCount, oilyFishGrams } from '../src/lib/pregnancy-food'
import type { MealSlotName } from '../src/lib/meal-store'
import type { MacroTargets } from '../src/lib/types'

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) } }
const SLOTS: MealSlotName[] = ['breakfast', 'lunch', 'dinner', 'snack']
const DATES = Array.from({ length: 28 }, (_, i) => addDays('2026-11-09', i))
const targets: MacroTargets = { calories: 2200, protein: 140, fat: 68, carbs: 240 }
const budgets = computeSlotBudgets(targets, 3, true)
const pools: Partial<Record<MealSlotName, PoolOption[]>> = {}
for (const slot of SLOTS) {
  const out: PoolOption[] = []
  for (const dish of chooseFromLibrary(MEAL_LIBRARY, { slot, haveNames: [], haveCuisines: [], budget: budgets[slot], eatsMeat: true, eatsDairy: true, rotation: 0 } as never)) {
    if (out.length >= 100) break
    const opt = verifyProposal(fitDishToBudget(dish, budgets[slot]!).dish, slot, budgets[slot]!, ['pregnancy'], [])
    if (opt) out.push(opt)
  }
  pools[slot] = out
}
const base = { mealsPerDay: 3, includeSnacks: true, skipBreakfast: undefined } as MealShape
const worstWeek = (shape: MealShape, pins = {}) => {
  const served = serveDates({ dates: DATES, pools, targets, shape, pinsByDate: pins })
  let worst = 0
  for (let i = 0; i + 7 <= served.length; i++) worst = Math.max(worst, pregnancyFishCount(served.slice(i, i + 7).map(d => d.day)).oilyPortions)
  return { worst, served }
}

console.log('\n1. Without the pregnancy switch the same pools serve far more (the case binds)')
const before = worstWeek(base)
check('harness: the pools hold oily-fish dishes in more than one meal', SLOTS.filter(s => (pools[s] ?? []).some(o => oilyFishGrams(o) > 0)).length >= 2)
check('harness: not pregnant, some week holds more than two portions', before.worst > 2, before.worst)

console.log('\n2. Pregnant: every seven days in a row hold at most two portions')
const after = worstWeek({ ...base, pregnant: true })
check(`the worst week of 22 holds ${after.worst} portions`, after.worst <= 2, after.worst)
check('...and the days are still served in full (no meal left empty)', after.served.every(d => SLOTS.filter(s => s !== 'snack').every(s => !!d.day.chosen[s])), after.served.filter(d => !d.day.chosen.dinner).length)

// THE LEAD'S REVIEW (3 Dec 2026): one portion a week still fits for a batch cook (a dinner counted once, its leftover
// yielding when the week cannot take it); two fish meals in one day are checked whole; and the pools a served day
// hands to the refit trial are the capped ones.
const batch = worstWeek({ ...base, pregnant: true, batchCooking: true } as MealShape)
check(`a batch cook is still served oily fish (worst week ${batch.worst}; the NHS asks for one portion a week)`, batch.worst >= 0.9 && batch.worst <= 2, batch.worst)
const overDays = after.served.filter(d => Object.values(d.day.chosen).filter(m => m && oilyFishGrams(m) > 0).length >= 2 && Object.values(d.day.chosen).reduce((n, m) => n + (m ? oilyFishGrams(m) : 0), 0) > 145)
check('no day serves two oily-fish meals past one portion', overDays.length === 0, overDays.map(d => d.date))
check('a served day hands the refit trial the capped pools (fewer fish dinners than the pool holds, somewhere in the weeks)', after.served.some(d => (d.pools.dinner ?? []).filter(o => oilyFishGrams(o) > 0).length < (pools.dinner ?? []).filter(o => oilyFishGrams(o) > 0).length))

console.log('\n2b. A day re-planned around a meal she picked still keeps the cap (the day chooses from what the week chose)')
const plainBreakfast = (pools.breakfast ?? []).find(o => oilyFishGrams(o) === 0)
// HER OWN breakfast (a meal she added, not one of the plan's), so the rest of each day is planned afresh around it.
const herOwn = { ...plainBreakfast!, name: 'My usual porridge', tags: [...(plainBreakfast?.tags ?? []), USER_REQUESTED_TAG] }
const aroundPick = worstWeek({ ...base, pregnant: true }, Object.fromEntries(DATES.map(d => [d, { breakfast: herOwn }])))
check('harness: a breakfast with no fish to pick', !!plainBreakfast)
check(`with her breakfast picked every day, the worst week holds ${aroundPick.worst} portions`, aroundPick.worst <= 2, aroundPick.worst)

console.log('\n3. A salmon dinner she picked herself is served, and counted')
const salmon = (pools.dinner ?? []).find(o => oilyFishGrams(o) > 100)
const pinDates = DATES.slice(0, 3)
const pinned = worstWeek({ ...base, pregnant: true }, Object.fromEntries(pinDates.map(d => [d, { dinner: salmon! }])))
check('harness: the pool holds a salmon (or other oily fish) dinner', !!salmon, salmon?.name)
check('her pick is served on every day she picked it', pinDates.every(d => pinned.served.find(x => x.date === d)?.day.chosen.dinner?.name === salmon?.name))
check('...and counted, so Nutrition can still say the week went over', pregnancyFishCount(pinned.served.slice(0, 7).map(d => d.day)).oilyPortions > 2, pregnancyFishCount(pinned.served.slice(0, 7).map(d => d.day)))

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} FAILED`); process.exit(1) }
console.log('A pregnant person\'s week holds at most two portions of oily fish; her own picks stand and are counted.')
