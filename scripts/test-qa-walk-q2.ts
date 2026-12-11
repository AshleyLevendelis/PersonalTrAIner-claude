// ---------------------------------------------------------------------------
// test:qa-walk-q2 — WHAT QA WALKER Q2 FOUND BY LIVING THROUGH WEEKS OF THE REAL APP (11 Dec 2026, Ashley: "find the
// issues and fix them ... keep iterating to make it better and better").
//
// Each section is one defect seen on the whole-app harness page at 390x844, held on a fixture where it BINDS:
//   [1] "2 lemons" typed into the shopping list read "lemon · 2 whole".
//   [3] on the sign-up day, with nothing changed, Nutrition said the meals were "fitted around your change".
//   [2] the list named foods as the food table files them: "milk whole", "lentils red", "chickpeas canned".
//
// A gate has exactly one exit, at the bottom.
// ---------------------------------------------------------------------------
import { typedGroceryAmount, chatGroceryAmount, formatShoppingQuantity, exactLabel } from '../src/lib/grocery-display'
import { resolveGroceryTarget } from '../src/lib/grocery-store'
import { parseIngredientLine } from '../src/lib/portion-scaler'
import { FOOD_DB, computeMealMacros } from '../src/lib/food-db'
import { serveDates } from '../src/lib/meal-rotation'
import { heldAroundLine, aroundEatenLine, swapKnockOnLine } from '../src/lib/coach-voice'
import type { PoolOption } from '../src/lib/meal-generation'
import type { MealSlotName } from '../src/lib/meal-store'
import { readFileSync, readdirSync, statSync } from 'fs'
import { healthConditionLine, HEALTH_CONDITION_OPTIONS } from '../src/lib/health-conditions'
import { pickerUnits, amountUnits, costFood, defaultAmount } from '../src/lib/food-quick-log'
import { eligibleCoachTips } from '../src/lib/coach-tips'
import { computeWeightTrend } from '../src/lib/weight-trend'
import { shortDate, dayAndMonth as dayMonthLabel, datedWithYear, shortDateOf } from '../src/lib/day-labels'
import { join } from 'path'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name} — ${JSON.stringify(detail)?.slice(0, 500)}`) }
}

// ---------------------------------------------------------------------------
console.log('\n[1] A COUNT TYPED INTO THE LIST READS AS A NUMBER, NEVER "2 whole"')
const lemons = typedGroceryAmount(parseIngredientLine('2 lemons'))
const lemonRow = { display_name: lemons.name, quantity: lemons.quantity, unit: lemons.unit }
check('the reader counts "2 lemons" as 2 (the case binds: no gram weight for a lemon)', lemons.quantity === 2, lemons)
check('"2 lemons" shows "2", never "2 whole"', formatShoppingQuantity(lemonRow).primary === '2', formatShoppingQuantity(lemonRow))
check('...and its exact line is "exact 2"', exactLabel(lemonRow) === 'exact 2', exactLabel(lemonRow))
// A row already stored with the reader's own unit (before this fix) reads the same.
const stored = { display_name: 'lemon', quantity: 3, unit: 'whole' }
check('a row stored as 3 "whole" reads "3"', formatShoppingQuantity(stored).primary === '3' && exactLabel(stored) === 'exact 3', [formatShoppingQuantity(stored), exactLabel(stored)])
const coach = chatGroceryAmount({ name: 'limes', quantity: 4, unit: 'whole' })
check('the coach adding 4 "whole" limes reads "4"', formatShoppingQuantity({ display_name: coach.name, ...coach }).primary === '4', coach)
// ONE UNIT FOR A COUNT IN THE STORE, so "lemon" and "2 lemons" typed on two days are the same kind of row.
check('a typed count and a bare typed item are stored in one unit', lemons.unit === typedGroceryAmount(parseIngredientLine('lemon')).unit, [lemons.unit, typedGroceryAmount(parseIngredientLine('lemon')).unit])
check('...and so is a count the coach adds', coach.unit === chatGroceryAmount({ name: 'limes' }).unit, [coach.unit, chatGroceryAmount({ name: 'limes' }).unit])
check('a weight still reads as a weight: "500g chicken breast"', formatShoppingQuantity({ display_name: 'chicken breast', quantity: 500, unit: 'g' }).primary === '500g')
check('a manual unit still passes through: "2 rolls"', formatShoppingQuantity({ display_name: 'kitchen roll', quantity: 2, unit: 'rolls' }).primary === '2 rolls')

// ---------------------------------------------------------------------------
console.log('\n[2] THE LIST NAMES A FOOD AS A SHOPPER SAYS IT')
const named = (n: string) => resolveGroceryTarget(n).displayName
check('"whole milk", never "milk whole"', named('whole milk') === 'whole milk' && named('milk whole') === 'whole milk', [named('whole milk'), named('milk whole')])
check('"semi skimmed milk"', named('milk semi skimmed') === 'semi skimmed milk', named('milk semi skimmed'))
check('"red lentils", cooked or dry', named('lentils red') === 'red lentils' && named('red lentils dry') === 'red lentils', [named('lentils red'), named('red lentils dry')])
check('"canned chickpeas"', named('chickpeas canned') === 'canned chickpeas', named('chickpeas canned'))
check('"0% greek yoghurt"', named('greek yoghurt 0%') === '0% greek yoghurt', named('greek yoghurt 0%'))
check('a name already in a shopper\'s order is left alone: "smoked tofu", "vegan kimchi"', named('smoked tofu') === 'smoked tofu' && named('vegan kimchi') === 'vegan kimchi', [named('smoked tofu'), named('vegan kimchi')])
check('the row\'s key does not move: "whole milk" is still the milk row', resolveGroceryTarget('whole milk').canonicalKey === 'milk whole', resolveGroceryTarget('whole milk').canonicalKey)
// Every renamed food still resolves to ITSELF by its new name (a lookup by name, e.g. a purchase unit, finds it).
const broken = FOOD_DB.filter(e => { const t = resolveGroceryTarget(e.name); return t.displayName !== e.name && resolveGroceryTarget(t.displayName).canonicalKey !== t.canonicalKey }).map(e => e.name)
check('every list name finds its own row again', broken.length === 0, broken)
const backwards = ['milk whole', 'milk skimmed', 'sardines canned', 'kidney beans canned', 'tofu firm', 'sugar white'].map(named).filter(n => /\b(whole|skimmed|canned|firm|white)$/.test(n))
check('none of milk, sardines, kidney beans, tofu or sugar reads qualifier last', backwards.length === 0, backwards)

// ---------------------------------------------------------------------------
console.log('\n[3] NO "AROUND YOUR CHANGE" WHEN HE CHANGED NOTHING')
// The whole-app page's deep pool (three dishes a meal), his targets, cook-once on, the plan beginning today.
const dish = (slot: MealSlotName, name: string, ing: [string, number, string][]): PoolOption => {
  const lines = ing.map(([name, quantity, unit]) => ({ name, quantity, unit }))
  const c = computeMealMacros(lines)
  return { slot, name, ingredients: lines, tags: [], macros: { calories: Math.round(c.kcal), protein: Math.round(c.protein), carbs: Math.round(c.carbs), fat: Math.round(c.fat) } }
}
const pools: Partial<Record<MealSlotName, PoolOption[]>> = {
  breakfast: [dish('breakfast', 'Porridge with berries', [['dry oats', 90, 'g'], ['whole milk', 300, 'ml'], ['blueberries', 100, 'g']]), dish('breakfast', 'Eggs on toast', [['egg', 150, 'g'], ['wholemeal bread', 100, 'g'], ['butter', 10, 'g']]), dish('breakfast', 'Yoghurt granola bowl', [['greek yoghurt 0%', 250, 'g'], ['granola', 70, 'g'], ['raspberries', 100, 'g']])],
  lunch: [dish('lunch', 'Chicken and rice', [['raw chicken breast', 205, 'g'], ['dry white rice', 90, 'g']]), dish('lunch', 'Tuna pasta', [['tuna canned in water', 140, 'g'], ['pasta dry', 100, 'g'], ['sweetcorn', 80, 'g']]), dish('lunch', 'Turkey wrap', [['turkey breast raw', 180, 'g'], ['tortilla wrap', 120, 'g'], ['spinach', 40, 'g']])],
  dinner: [dish('dinner', 'Salmon and potatoes', [['salmon', 170, 'g'], ['raw potato', 350, 'g']]), dish('dinner', 'Beef chilli and rice', [['beef mince 5% fat', 180, 'g'], ['kidney beans canned', 100, 'g'], ['white rice dry', 80, 'g']]), dish('dinner', 'Cod with sweet potato', [['cod raw', 220, 'g'], ['sweet potato raw', 350, 'g'], ['olive oil', 10, 'g']])],
  snack: [dish('snack', 'Yoghurt and banana', [['greek yoghurt 0%', 170, 'g'], ['banana', 120, 'g']]), dish('snack', 'Apple and peanut butter', [['apple', 180, 'g'], ['peanut butter', 25, 'g']]), dish('snack', 'Protein shake', [['whey protein powder', 30, 'g'], ['milk semi skimmed', 300, 'ml']])],
}
const targets = { calories: 3045, protein: 160, carbs: 410, fat: 85 }
const start = '2026-09-16'
const dates = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(`${start}T12:00:00Z`) + i * 86400000).toISOString().slice(0, 10))
const shape = { mealsPerDay: 3, includeSnacks: true, skipBreakfast: undefined, firstDay: start }
const week = serveDates({ dates, pools, targets, shape })
const lines = week.map(d => [d.date, d.day.heldAround ? heldAroundLine(d.day.heldAround as never) : null])
// THE CASE BINDS: the sign-up day's lunch is re-made (no dinner the night before), the state that printed the line.
check('the sign-up day\'s lunch is cooked fresh (no dinner the night before)', week[0].day.chosen.lunch?.leftoverFrom !== 'dinner', week[0].day.chosen.lunch?.name)
check('no day of a week he has not touched says it was fitted around his change', lines.every(([, l]) => !l), lines.filter(([, l]) => l))
// A change of his still gets its line: tomorrow's dinner swapped re-makes the day after's lunch, which holds (his
// 14 Nov "Ask, and hold Tuesday"); the line, when there is one, is the hold's own.
const swapTo = pools.dinner!.find(o => o.name !== week[1].day.chosen.dinner?.name)!
const swapped = serveDates({ dates, pools, targets, shape, pinsByDate: { [dates[1]]: { dinner: swapTo } } })
check('...while a dinner he swapped still holds the next day (the hold is reached)', swapped[2].day.heldAround != null || swapped[2].day.chosen.lunch?.leftoverFrom === 'dinner', { held: swapped[2].day.heldAround, lunch: swapped[2].day.chosen.lunch?.name })

// ---------------------------------------------------------------------------
console.log('\n[4] A DINNER SWAPPED WITH ANOTHER DAY KEEPS BOTH DAYS\' OTHER MEALS')
// Today's dinner swapped with Friday's (two picks, as the Move sheet writes them). His 10 Oct "Resize, else leave":
// every other meal of both days stays on the dish it showed. Found on the whole-app page: today's snack and Friday's
// breakfast, lunch and snack all changed.
const fri = dates[2]
const todayDinner = week[0].day.chosen.dinner!
const friDinner = week[2].day.chosen.dinner!
check('the case binds: the two dinners differ, and Friday\'s lunch is the leftovers of the dinner moving onto Friday', todayDinner.name !== friDinner.name && week[2].day.chosen.lunch?.leftoverFrom === 'dinner' && week[2].day.chosen.lunch?.name === todayDinner.name,
  { today: todayDinner.name, fri: friDinner.name, friLunch: week[2].day.chosen.lunch?.name })
const both = serveDates({ dates, pools, targets, shape, pinsByDate: { [start]: { dinner: friDinner }, [fri]: { dinner: todayDinner } } })
const names = (d: (typeof week)[number], ss: MealSlotName[]) => ss.map(sl => d.day.chosen[sl]?.name ?? '-')
check('today (the sign-up day): breakfast, lunch and snack are the ones he saw', JSON.stringify(names(both[0], ['breakfast', 'lunch', 'snack'])) === JSON.stringify(names(week[0], ['breakfast', 'lunch', 'snack'])),
  { before: names(week[0], ['breakfast', 'lunch', 'snack']), after: names(both[0], ['breakfast', 'lunch', 'snack']) })
check('Friday: breakfast and snack are the ones he saw', JSON.stringify(names(both[2], ['breakfast', 'snack'])) === JSON.stringify(names(week[2], ['breakfast', 'snack'])),
  { before: names(week[2], ['breakfast', 'snack']), after: names(both[2], ['breakfast', 'snack']) })
check('...and Friday\'s lunch is not the swapped-in dinner a second time', both[2].day.chosen.lunch?.name !== both[2].day.chosen.dinner?.name, names(both[2], ['lunch', 'dinner']))

// ---------------------------------------------------------------------------
console.log('\n[5] "THIS WEEK" OF THE PLAN IS READ ON THE APP\'S CLOCK, EVERYWHERE')
// On the whole-app page (the app's clock on 16 Sep, week 1) Profile's change of days offered to rebuild "weeks 13 to
// 16" from "Wed 9 Dec": the rebuild read the phone's own clock. A call that names no date reads the machine's clock.
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const files: string[] = []
const walk = (dir: string) => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f)) files.push(p) } }
walk(join(process.cwd(), 'src'))
const undated: string[] = []
let calls = 0
for (const f of files) {
  if (f.endsWith('calculations.ts')) continue
  const t = strip(readFileSync(f, 'utf8'))
  const re = /getActiveMesocycleWeek\(/g
  let m: RegExpExecArray | null
  while ((m = re.exec(t))) {
    // The call's arguments, to its matching parenthesis.
    let depth = 1, i = m.index + m[0].length
    for (; i < t.length && depth > 0; i++) { if (t[i] === '(') depth++; else if (t[i] === ')') depth--; }
    const args = t.slice(m.index + m[0].length, i - 1)
    // Top-level commas only.
    const parts: string[] = []; let d2 = 0, cur = ''
    for (const ch of args) { if ('([{'.includes(ch)) d2++; if (')]}'.includes(ch)) d2--; if (ch === ',' && d2 === 0) { parts.push(cur); cur = '' } else cur += ch }
    parts.push(cur)
    calls++
    if (parts.length < 2 || /^\s*(undefined)?\s*$/.test(parts[1])) undated.push(`${f.replace(process.cwd() + '/', '')}: ${args.replace(/\s+/g, ' ').trim().slice(0, 80)}`)
  }
}
check('the detector finds the calls (more than 20 in src)', calls > 20, calls)
check('every call names the date it is asked about (none falls back to the phone\'s raw clock)', undated.length === 0, undated)
// THE DETECTOR FIRES on the shape that shipped.
const shipped = "getActiveMesocycleWeek(createdAt, undefined, mesocycle.length || 4)"
check('...and it fires on the call that shipped', /getActiveMesocycleWeek\([^,]+,\s*undefined\s*,/.test(shipped))

// ---------------------------------------------------------------------------
console.log('\n[6] THE GP LINE READS AS A SENTENCE FOR EVERY CONDITION')
// Profile's Injuries & health with Pregnant ticked said "With pregnant, check with your midwife or GP".
const gp = (c: string[]) => healthConditionLine(c)
check('pregnant: "With a pregnancy, check with your midwife or GP"', gp(['pregnancy']).startsWith('With a pregnancy, check with your midwife or GP'), gp(['pregnancy']))
check('blood thinners: "With blood thinners, check with your GP"', gp(['blood_thinners']).startsWith('With blood thinners, check with your GP'), gp(['blood_thinners']))
check('two: "With high blood pressure and a pregnancy, ..."', gp(['high_blood_pressure', 'pregnancy']).startsWith('With high blood pressure and a pregnancy, check with your midwife or GP'), gp(['high_blood_pressure', 'pregnancy']))
const bad = HEALTH_CONDITION_OPTIONS.map(o => gp([o.value])).filter(l => /^With (pregnant|on |an? \w+ an?)\b/i.test(l))
check('no condition reads "With pregnant" or "With on ..."', bad.length === 0, bad)

// ---------------------------------------------------------------------------
console.log('\n[7] LOG FOOD: ONE CHIP PER WEIGHT')
// "Log food or a drink" on a freestyle day, chicken breast: "chicken breast (120 g)", "breast (120 g)", "fillet (120 g)".
const chips = (f: string, sel?: string) => pickerUnits(f, sel).map(u => u.label)
check('the case binds: chicken breast has three names for one 120 g piece', amountUnits('chicken breast').filter(u => Math.round(u.grams) === 120).length === 3)
check('chicken breast offers one 120 g chip, and grams', JSON.stringify(chips('chicken breast')) === JSON.stringify(['chicken breast (120 g)', 'grams']), chips('chicken breast'))
// A Recent entry reopens on the unit it was saved in ("1 fillet" of salmon): that chip is the one kept, and selected.
const recent = defaultAmount('salmon', 'fillet').unit
check('the chip the sheet opens on is the one kept (a Recent "fillet" of salmon)', recent === 'fillet' && pickerUnits('salmon', recent).some(u => u.key === 'fillet') && pickerUnits('salmon', recent).filter(u => Math.round(u.grams) === 125).length === 1, { recent, chips: chips('salmon', recent) })
check('sizes of different weights all stay (onion small, large, cup)', ['small', 'large', 'cup'].every(k => pickerUnits('onion').some(u => u.key === k)), chips('onion'))
// The sheet draws these chips (a source check: the branch exists; the screen is the walker's driver's).
const sheet = strip(readFileSync(join(process.cwd(), 'src/components/nutrition/FoodLogSheet.tsx'), 'utf8'))
check('the log-food sheet draws pickerUnits, never the full name list', /const units = pickerUnits\(food, unit\)/.test(sheet) && !/amountUnits\(/.test(sheet))
check('a name dropped from the chips still costs (a saved "1 fillet" of salmon)', costFood('salmon', 1, 'fillet')?.grams === 125, costFood('salmon', 1, 'fillet'))

// ---------------------------------------------------------------------------
console.log('\n[8] AN EASE-OFF STARTS AND ENDS ON THE APP\'S CLOCK')
// Exercise ⋮ > Swap > It hurts > Just a niggle > Knees, on 16 Sep (the app's clock): "Easing off your knees until
// 18 Dec". The end was written on the phone's raw clock; every reader asks isAdaptationActive at getAppNow.
const store = strip(readFileSync(join(process.cwd(), 'src/lib/plan-adaptations-store.ts'), 'utf8'))
const body = (name: string) => { const i = store.indexOf(`function ${name}(`); return i < 0 ? '' : store.slice(i, store.indexOf('\n}\n', i)) }
const create = body('createPlanAdaptation')
const expire = body('checkAndRevertExpiredAdaptations')
check('the detector finds both functions', create.length > 100 && expire.length > 100, [create.length, expire.length])
check('a new ease-off starts at getAppNow, never new Date()', /getAppNow\(input\.profileId\)/.test(create) && !/new Date\(\)/.test(create), create.slice(0, 200))
check('the expiry sweep compares against getAppNow, never new Date()', /getAppNow\(profileId\)/.test(expire) && !/new Date\(\)/.test(expire), expire.slice(0, 300))

// ---------------------------------------------------------------------------
console.log('\n[9] NO WEIGHT "TREND" FROM ONE WEIGH-IN AGAINST ANOTHER')
// Home on Saturday 19 Sep: "Weight trending down 0.4kg/week" off 80.4 kg on the 11th and 80 kg on the 15th.
const ctxWith = (trend: ReturnType<typeof computeWeightTrend>) => ({
  today: '2026-09-19', proteinAdherenceStreakDays: 0, knownLiftProgress: [], sessionsThisWeekSoFar: 0, sessionsLastWeekSameSpan: null,
  scheduledSoFarThisWeek: 0, loggedOfScheduledSoFarThisWeek: 0,
  weightTrend: trend ? { ratePerWeekKg: trend.ratePerWeekKg ?? 0, towardGoal: trend.onTrackForGoal, sampleCount: trend.sampleCount } : null,
  recentPRs: [], waterMl: 0, waterTargetMl: 2500, hourOfDay: 10, firstDay: false,
})
const trendTip = (t: ReturnType<typeof computeWeightTrend>) => eligibleCoachTips(ctxWith(t) as never).find(x => /Weight trending/.test(x.text))
const two = computeWeightTrend([{ date: '2026-09-11', weightKg: 80.4 }, { date: '2026-09-15', weightKg: 80 }], '2026-09-19', null)
check('the case binds: the two readings make a rate of -0.4 kg a week', Math.abs((two?.ratePerWeekKg ?? 0) + 0.4) < 0.01, two)
check('...and Home does not call it a trend', !trendTip(two), trendTip(two))
const steady = computeWeightTrend([{ date: '2026-09-08', weightKg: 80.6 }, { date: '2026-09-10', weightKg: 80.4 }, { date: '2026-09-14', weightKg: 80.1 }, { date: '2026-09-16', weightKg: 80 }, { date: '2026-09-18', weightKg: 79.9 }], '2026-09-19', null)
check('with three weigh-ins in the last week it does', !!trendTip(steady), { steady, tips: eligibleCoachTips(ctxWith(steady) as never) })

// ---------------------------------------------------------------------------
console.log('\n[10] THE DAY\'S GAP GROUPS ITS THOUSANDS')
// Today's lunch swapped on the whole-app page: "The day is 1009 kcal under your target."
const held = heldAroundLine({ kind: 'too_far', slots: ['breakfast', 'dinner', 'snack'], deltaKcal: -1009, miss: null })
check('the hold line says "1,009 kcal under"', /1,009 kcal under your target/.test(held ?? ''), held)
const kept = aroundEatenLine({ kind: 'kept', deltaKcal: 1250, miss: null } as never)
check('...and so does the eaten-around line ("1,250 kcal over")', /1,250 kcal over/.test(kept ?? ''), kept)
check('a resized meal\'s sizes group too ("1,020 → 1,105 kcal")', /1,020 → 1,105 kcal/.test(swapKnockOnLine({ slot: 'dinner', kind: 'size', from: null, to: 'Chilli', fromKcal: 1020, toKcal: 1105 })))

// ---------------------------------------------------------------------------
console.log('\n[11] TWO MEALS A DAY: A DINNER SWAPPED WITH ANOTHER DAY KEEPS THE LUNCH')
// Lunch and dinner only (breakfast skipped, no snacks), the plan beginning today. Today's dinner swapped with
// Friday's: both meals were fixed, the hold had nothing to do, and the fallback re-searched today's lunch.
const two2 = { lunch: pools.lunch!, dinner: pools.dinner! }
const twoTargets = { calories: 1300, protein: 100, carbs: 140, fat: 30 }
const twoShape = { mealsPerDay: 2, includeSnacks: false, skipBreakfast: true, firstDay: start }
const twoWeek = serveDates({ dates, pools: two2, targets: twoTargets, shape: twoShape })
const tDin = twoWeek[0].day.chosen.dinner!, fDin = twoWeek[2].day.chosen.dinner!
check('the case binds: the two dinners differ', tDin.name !== fDin.name, [tDin.name, fDin.name])
const twoSwapped = serveDates({ dates, pools: two2, targets: twoTargets, shape: twoShape, pinsByDate: { [start]: { dinner: fDin }, [fri]: { dinner: tDin } } })
check('today\'s lunch is the one he saw', twoSwapped[0].day.chosen.lunch?.name === twoWeek[0].day.chosen.lunch?.name, [twoWeek[0].day.chosen.lunch?.name, twoSwapped[0].day.chosen.lunch?.name])
check('...and today\'s dinner is Friday\'s', twoSwapped[0].day.chosen.dinner?.name === fDin.name, twoSwapped[0].day.chosen.dinner?.name)

// ---------------------------------------------------------------------------
console.log('\n[12] ONE SHORT MONTH EVERYWHERE: "Wed 16 Sep", never "Sept"')
// Profile's pause line and the Exercise week read "Wed 16 Sept" (the browser's en-GB), the rebuild card "Wed 16 Sep".
check('a stored date reads "Wed 16 Sep"', shortDate('2026-09-16') === 'Wed 16 Sep', shortDate('2026-09-16'))
check('..."16 Sep" and "16 Sep 2026" too', dayMonthLabel('2026-09-16') === '16 Sep' && datedWithYear('2026-09-16') === '16 Sep 2026', [dayMonthLabel('2026-09-16'), datedWithYear('2026-09-16')])
check('a moment reads the same ("Wed 16 Sep", "16 Sep")', shortDateOf(new Date(2026, 8, 16, 18, 30)) === 'Wed 16 Sep' && shortDateOf(new Date(2026, 8, 16), { weekday: false }) === '16 Sep')
const localeMonths: string[] = []
const wrongLists: string[] = []
for (const f of files) {
  const t = strip(readFileSync(f, 'utf8'))
  if (/toLocale(Date)?String\([^)]*month:\s*['"]short['"]/.test(t)) localeMonths.push(f.replace(process.cwd() + '/', ''))
  for (const m of t.matchAll(/\[\s*'Jan',\s*'Feb'[^\]]*\]/g)) if (!/'Sep'/.test(m[0])) wrongLists.push(f.replace(process.cwd() + '/', ''))
}
check('no screen asks the browser for a short month ("Sept" in newer browsers)', localeMonths.length === 0, localeMonths)
check('every month list written in the app says "Sep"', wrongLists.length === 0, wrongLists)
check('...and the detector fires on the shape that shipped', /toLocale(Date)?String\([^)]*month:\s*['"]short['"]/.test("d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })"))

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.log(`qa-walk-q2: ${failures} FAILED`); process.exit(1) }
console.log('qa-walk-q2: all checks passed')
