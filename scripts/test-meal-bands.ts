// ---------------------------------------------------------------------------
// test:meal-bands — A DAY AND A WEEK OF FOOD, JUDGED THE RULEBOOK'S WAY (Ashley, 11 Dec 2026, "yes, go ahead with
// all six changes", the coaching rulebook's Decision 4; docs/plans/meal-bands-rulebook.md).
//
// Holds: the grade's bands at their edges (calories green 10%, amber 20%; protein a 90% floor, a note past 1.4x);
// carbs and fat never graded or named; the week on its mean from three days; the planner's own aim (5%, protein
// 0.95-1.20, carbs and fat 25%); and that every place that SPEAKS about a day reads the grade (the day line, the named
// miss, the refit offer, the eaten-around resize, the swap warnings, freestyle, the lit protein, the week line).
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { join } from 'path'
import {
  calorieBand, proteinStatus, gradeDay, gradeMiss, dayGradeLabel, gradeWeek, weekVerdictWords, weekProteinWords,
  proteinMet,
} from '../src/lib/meal-day-grade'
import { dayVerdictLabel, namedMiss, macroOnTarget, dayVerdict, assembleDay, type PoolOption } from '../src/lib/meal-generation'
import { freestyleDayLabel } from '../src/lib/freestyle'
import { weeklyAverage, weeklyAverageLine } from '../src/lib/weekly-average'
import { checkMealRefit } from '../src/lib/meal-refit'
import { dayAsShown } from '../src/lib/day-as-shown'
import { computeMealMacros } from '../src/lib/food-db'
import type { MealSlotName, EatenDay } from '../src/lib/meal-store'
import type { MacroTargets } from '../src/lib/types'

const ROOT = join(import.meta.dirname, '..')
let failures = 0
let ran = 0
function check(name: string, ok: boolean, detail?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`) }
}
const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const read = (rel: string) => stripComments(readFileSync(join(ROOT, rel), 'utf8'))

const T: MacroTargets = { calories: 2000, protein: 160, carbs: 220, fat: 60 }
const day = (calories: number, protein: number, carbs = T.carbs, fat = T.fat): MacroTargets => ({ calories, protein, carbs, fat })

console.log('\n1. The calorie bands, at their edges')
check('10% over is green', calorieBand(2200, 2000) === 'green')
check('just past 10% over is amber', calorieBand(2201, 2000) === 'amber')
check('10% under is green, just past it amber', calorieBand(1800, 2000) === 'green' && calorieBand(1799, 2000) === 'amber')
check('20% over is amber, just past it red', calorieBand(2400, 2000) === 'amber' && calorieBand(2401, 2000) === 'red')
check('20% under is amber, just past it red', calorieBand(1600, 2000) === 'amber' && calorieBand(1599, 2000) === 'red')

console.log('\n2. Protein is a floor, with a note above 1.4x and no penalty between')
check('90% of target is met', proteinStatus(144, 160) === 'met')
check('just under 90% is under', proteinStatus(143.9, 160) === 'under')
check('1.4x is met, just past it is a note', proteinStatus(224, 160) === 'met' && proteinStatus(224.1, 160) === 'high')
check('1.3x is met (no upper penalty)', proteinMet(208, 160) && gradeDay(day(2000, 208), T).ok)
check('protein under its floor on a green-calorie day makes the day amber, not ok', gradeDay(day(2000, 130), T).band === 'amber' && !gradeDay(day(2000, 130), T).ok)
check('protein under on a red-calorie day stays red', gradeDay(day(2500, 130), T).band === 'red')

console.log('\n3. Carbs and fat are a free split: never graded, never named')
check('carbs 50% over and fat 45% under, calories and protein fine: on target', dayGradeLabel(day(2000, 160, 330, 33), T) === 'on target' && gradeDay(day(2000, 160, 330, 33), T).ok)
let named: string[] = []
for (let c = 1500; c <= 2600; c += 50) for (let p = 100; p <= 260; p += 10) for (const k of [0.4, 1, 1.8]) for (const f of [0.4, 1, 1.8]) {
  const totals = day(c, p, T.carbs * k, T.fat * f)
  const label = dayGradeLabel(totals, T)
  if (/carb|fat/i.test(label)) named.push(label)
}
check('no label over a 3,000-day grid names carbs or fat', named.length === 0, named.slice(0, 3))
check('gradeMiss never names carbs or fat', gradeMiss(day(2000, 160, 40, 150), T) === null)

console.log('\n4. The words')
check('on target', dayGradeLabel(day(2050, 160), T) === 'on target')
check('protein high is a note on an on-target day', dayGradeLabel(day(2000, 240), T) === 'on target · protein high')
check('calories named past green, with thousands and the unit', dayGradeLabel(day(3100, 160), T) === '1,100 kcal over' && dayGradeLabel(day(1700, 160), T) === '300 kcal under')
check('protein under its floor is said as grams under the TARGET (the figure on screen)', dayGradeLabel(day(2000, 120), T) === 'protein 40 g under', dayGradeLabel(day(2000, 120), T))
check('...and 141 of 160 (88%) is said, 145 of 160 (91%) is not', dayGradeLabel(day(2000, 141), T) === 'protein 19 g under' && dayGradeLabel(day(2000, 145), T) === 'on target')
check('calories outrank protein in the line', dayGradeLabel(day(2500, 100), T) === '500 kcal over')

console.log('\n5. Every reader of the day speaks the grade (one answer, the engine\'s names delegate)')
let disagree = 0
for (let c = 1500; c <= 2600; c += 37) for (let p = 100; p <= 260; p += 7) {
  const totals = day(c, p, T.carbs * (0.5 + (c % 3) * 0.4), T.fat * (0.5 + (p % 3) * 0.4))
  if (dayVerdictLabel(totals, T) !== dayGradeLabel(totals, T)) disagree++
  if (JSON.stringify(namedMiss(totals, T)) !== JSON.stringify(gradeMiss(totals, T))) disagree++
}
check('dayVerdictLabel and namedMiss give the grade\'s answer on every day of a grid', disagree === 0, disagree)
check('a freestyle day hits protein at the grade\'s floor (90%), not the planner\'s 95%', freestyleDayLabel(day(2000, 146), T) === 'Freestyle · protein hit · calories within range', freestyleDayLabel(day(2000, 146), T))
check('...and its calorie band is the green band (10%)', /within range/.test(freestyleDayLabel(day(2190, 160), T)) && /over/.test(freestyleDayLabel(day(2210, 160), T)))

console.log('\n6. The planner\'s own aim, tighter than the grade')
check('calories: 5% in, 6% out', macroOnTarget('calories', 2100, 2000) && !macroOnTarget('calories', 2120, 2000))
check('protein: 0.95 to 1.20', macroOnTarget('protein', 152, 160) && !macroOnTarget('protein', 151, 160) && macroOnTarget('protein', 192, 160) && !macroOnTarget('protein', 193, 160))
check('carbs within 25% accepted, past it refused', macroOnTarget('carbs', 270, 220) && !macroOnTarget('carbs', 280, 220) && macroOnTarget('carbs', 170, 220) && !macroOnTarget('carbs', 160, 220))
check('fat within 25% accepted, past it refused', macroOnTarget('fat', 74, 60) && !macroOnTarget('fat', 76, 60) && macroOnTarget('fat', 46, 60) && !macroOnTarget('fat', 44, 60))
check('a planner day 20% off carbs is a planner day (was refused at 10%)', dayVerdict(day(2000, 160, 264, 60), T).onTarget)

console.log('\n7. The week, on its mean')
const w3 = gradeWeek([day(2600, 160), day(1900, 150), day(1850, 170)], T)!
check('one red day in three, mean within 10%: on track (one big day does not matter if the week lands)', w3.onTrack === true && w3.redDays === 1, w3)
check('its words', weekVerdictWords(w3) === 'on track' && weekProteinWords(w3) === 'above the 144 g floor')
const w2 = gradeWeek([day(2600, 160), day(1900, 150)], T)!
check('two days are not a week: no verdict', w2.onTrack === null && weekVerdictWords(w2) === '' && weekProteinWords(w2) === '')
const wOver = gradeWeek([day(2300, 160), day(2250, 150), day(2260, 170)], T)!
check('a mean 13% over is said as a number, never "off target"', wOver.onTrack === false && weekVerdictWords(wOver) === 'about 270 kcal a day over', weekVerdictWords(wOver))
const wLowP = gradeWeek([day(2000, 120), day(2000, 130), day(2000, 135)], T)!
check('protein mean under its floor is said', wLowP.proteinMet === false && weekProteinWords(wLowP) === 'under the 144 g floor')
check('10% over on the mean is on track, just past it is not', gradeWeek([day(2200, 160), day(2200, 160), day(2200, 160)], T)!.onTrack === true && gradeWeek([day(2202, 160), day(2202, 160), day(2202, 160)], T)!.onTrack === false)

// The week line Nutrition and the coach read, from a real eaten record (Mon-Wed logged, today Thursday).
const eaten = (kcal: number, protein: number): EatenDay => ({ kcal, protein, carbs: 200, fat: 60, meals: 3 } as EatenDay)
const today = '2026-12-10' // a Thursday
const week3 = weeklyAverage({ '2026-12-07': eaten(2600, 160), '2026-12-08': eaten(1900, 150), '2026-12-09': eaten(1850, 170) }, today, T)!
const line3 = weeklyAverageLine(week3)
check('three logged days: the line says on track and protein against its floor', /2,117 kcal a day against 2,000, on track; protein 160 g a day, above the 144 g floor \(3 days logged\)\./.test(line3), line3)
const week2 = weeklyAverage({ '2026-12-07': eaten(2600, 160), '2026-12-08': eaten(1900, 150) }, today, T)!
const line2 = weeklyAverageLine(week2)
check('two logged days: numbers only, no verdict', !/on track|over|under/.test(line2) && /protein 155 g against 160/.test(line2), line2)
// A DAY BARELY LOGGED IS LEFT OUT (the lead's review, 11 Dec 2026): under half the calorie target is a day not
// finished logging. Three full days and one with a single 450 kcal meal: the mean is the three, and the line says so.
const withPartial = weeklyAverage({ '2026-12-07': eaten(2100, 160), '2026-12-08': eaten(1950, 150), '2026-12-09': eaten(2000, 170), '2026-12-06': eaten(0, 0) }, today, T)!
const partWeek = weeklyAverage({ '2026-12-07': eaten(2100, 160), '2026-12-08': eaten(1950, 150), '2026-12-09': { kcal: 450, protein: 30, carbs: 50, fat: 15, meals: 1 } as EatenDay }, today, T)!
check('a day logged at under half the target is left out of the mean', partWeek.daysLogged === 2 && partWeek.daysPartial === 1 && partWeek.kcal === 2025, partWeek)
check('...and with it out, two full days are numbers only, never "about 600 kcal a day under"', !/under|on track/.test(weeklyAverageLine(partWeek).replace(/partly logged/, '')) && /1 only partly logged, left out/.test(weeklyAverageLine(partWeek)), weeklyAverageLine(partWeek))
check('a day at exactly half the target counts', weeklyAverage({ '2026-12-07': { kcal: 1000, protein: 80, carbs: 100, fat: 30, meals: 1 } as EatenDay }, today, T)?.daysLogged === 1)
check('three full days are unaffected by the rule', withPartial.daysLogged === 3 && withPartial.daysPartial === 0 && /on track/.test(weeklyAverageLine(withPartial)), weeklyAverageLine(withPartial))

console.log('\n8. The refit offer and the eaten-around resize wait for the GRADE, not the planner')
const opt = (slot: MealSlotName, name: string, ing: { name: string; quantity: number; unit: string }[]): PoolOption => {
  const c = computeMealMacros(ing)
  return { slot, name, ingredients: ing, tags: [], macros: { calories: Math.round(c.kcal), protein: Math.round(c.protein), carbs: Math.round(c.carbs), fat: Math.round(c.fat) } }
}
const chosen: Partial<Record<MealSlotName, PoolOption>> = {
  breakfast: opt('breakfast', 'Porridge', [{ name: 'oats', quantity: 80, unit: 'g' }, { name: 'milk', quantity: 200, unit: 'ml' }]),
  lunch: opt('lunch', 'Chicken and rice', [{ name: 'chicken breast', quantity: 150, unit: 'g' }, { name: 'white rice', quantity: 120, unit: 'g' }]),
  dinner: opt('dinner', 'Salmon and potatoes', [{ name: 'salmon', quantity: 150, unit: 'g' }, { name: 'potato', quantity: 200, unit: 'g' }]),
}
const SLOTS: MealSlotName[] = ['breakfast', 'lunch', 'dinner']
const plan = SLOTS.reduce((a, s) => ({ calories: a.calories + chosen[s]!.macros.calories, protein: a.protein + chosen[s]!.macros.protein, carbs: a.carbs + chosen[s]!.macros.carbs, fat: a.fat + chosen[s]!.macros.fat }), { calories: 0, protein: 0, carbs: 0, fat: 0 } as MacroTargets)
const pools = Object.fromEntries(SLOTS.map(s => [s, [chosen[s]!]])) as Partial<Record<MealSlotName, PoolOption[]>>
// THE ASSEMBLER REPAIRS CALORIES ITSELF (it resizes the largest free dish), so a calorie gap never reaches the refit;
// what reaches it is a day the wrong SHAPE. Protein 1.3x target with calories on: outside the planner's 1.20 aim, green
// by the grade (no penalty to 1.4x). The trial running at all is read off `pools`: the early return hands back the
// very object it was given.
const tHighP: MacroTargets = { calories: plan.calories, protein: Math.round(plan.protein / 1.3), carbs: plan.carbs, fat: plan.fat }
check('fixture: the assembled day misses the planner\'s aim and is green by the grade', !assembleDay(pools, tHighP, {}, [], {}).withinTolerance && gradeDay(assembleDay(pools, tHighP, {}, [], {}).totals, tHighP).ok)
const refitHighP = checkMealRefit(pools, tHighP, { mealsPerDay: 3, includeSnacks: false, skipBreakfast: false })
check('no refit trial or offer for a green day', refitHighP.needed === false && refitHighP.pools === pools, refitHighP.needed)
// Protein at 0.6 of target: under the floor, so the trial runs (whether it can fix it is the refit's own business).
const tLowP: MacroTargets = { calories: plan.calories, protein: Math.round(plan.protein / 0.6), carbs: plan.carbs, fat: plan.fat }
check('fixture: that day is under the protein floor', !gradeDay(assembleDay(pools, tLowP, {}, [], {}).totals, tLowP).ok)
const refitLowP = checkMealRefit(pools, tLowP, { mealsPerDay: 3, includeSnacks: false, skipBreakfast: false })
check('a day under the protein floor does get the trial', refitLowP.pools !== pools)
// A logged breakfast puts the day 7% over: green, so nothing is resized around it.
const eatenOver = (pct: number) => ({ breakfast: { kcal: chosen.breakfast!.macros.calories + plan.calories * pct, protein: chosen.breakfast!.macros.protein, carbs: chosen.breakfast!.macros.carbs, fat: chosen.breakfast!.macros.fat } })
const tPlan: MacroTargets = { ...plan }
check('a logged meal taking the day 7% over leaves the rest as planned', dayAsShown({ slots: SLOTS, chosen, eatenBySlot: eatenOver(0.07), targets: tPlan }).aroundEaten.kind === 'none')
check('...and 15% over fits the rest around it', dayAsShown({ slots: SLOTS, chosen, eatenBySlot: eatenOver(0.15), targets: tPlan }).aroundEaten.kind === 'resized', dayAsShown({ slots: SLOTS, chosen, eatenBySlot: eatenOver(0.15), targets: tPlan }).aroundEaten.kind)

console.log('\n9. The screens and the warnings read the grade (source; the browser driver proves the pixels)')
for (const [file, label] of [['src/lib/meal-day-move.ts', 'the day swap'], ['src/lib/meal-knock-on.ts', 'a meal edit'], ['src/lib/meal-rebalance.ts', 'moving calories between meals']] as const) {
  const src = read(file)
  const at = src.indexOf('DAY_MOVE.offTarget(')
  const before = src.slice(Math.max(0, at - 700), at)
  check(`${label}: the "off target" warning is decided by gradeDay, never the planner's withinTolerance`, at > 0 && /gradeDay\(/.test(before) && !/withinTolerance\s*&&\s*!/.test(before))
}
const app = read('src/App.tsx')
const refitAt = app.indexOf('checkMealRefit(')
check('App offers the refit only when today is not green by the grade', refitAt > 0 && /!gradeDay\(assembledMeals\.totals, macros\)\.ok/.test(app.slice(Math.max(0, refitAt - 400), refitAt)))
const rings = read('src/components/nutrition/NutritionRings.tsx')
const markAt = rings.indexOf('export function BandMark')
const mark = rings.slice(markAt, rings.indexOf('\n}\n', markAt))
check('the band mark is a shape, never the amber or warning colour (his 12 Nov ruling)', markAt > 0 && !/warn|chart-4|amber|orange|red\b(?!['"])/i.test(mark.replace(/'red'|"red"|band === 'red'|BAND_WORD\.red|data-band-mark="red"/g, '')), mark.slice(0, 200))
const mealPlan = read('src/components/MealPlan.tsx')
check('MealPlan lights protein at the grade\'s floor, and carries the band on the day line', /proteinMet\(totals\.protein, targets\.protein\)/.test(mealPlan) && /data-band=\{band/.test(mealPlan) && !/macroOnTarget\(/.test(mealPlan))
const week = read('src/components/nutrition/NutritionWeek.tsx')
check('the Week view grades the planned week on its mean, freestyle and empty days left out, and each day by its band',
  /const plannedDays = days\.filter\(d => !isFreestyleDay\(d\.chosen\) && d\.totals\.calories > 0\)/.test(week) && /gradeWeek\(plannedDays\.map\(d => d\.totals\), targets\)/.test(week) && /\{planned\.days\} \{planned\.days === 1 \? 'day' : 'days'\} planned/.test(week) && (week.match(/dayBandFor\(/g) ?? []).length >= 2)
const hold = read('src/lib/hold-around-pins.ts')
check('the swap hold decides whether to re-size by the grade, the eaten-around resize\'s own test', /if \(gradeDay\(asPlanned, targets\)\.ok\) return \{ \.\.\.base, heldAround: \{ kind: 'none'/.test(hold) && !/if \(base\.withinTolerance\)/.test(hold))
const refit = read('src/lib/meal-refit.ts')
check('the refit counts a resize as fixed by the grade (calories green, protein met), never the planner', /needed: lands && resized\.length > 0/.test(refit) && /g\.calories === 'green' && g\.protein === 'met'/.test(refit))
const coach = readFileSync(join(ROOT, 'supabase/functions/chat-gemini/index.ts'), 'utf8')
check('the coach is told the week decides and carbs and fat are never off target on their own', /THE WEEK'S AVERAGE DECIDES/.test(coach) && /never call them off target or over on their own/.test(coach))

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} FAILED`); process.exit(1) }
console.log('All passed.')
