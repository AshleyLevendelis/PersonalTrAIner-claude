/**
 * measure:meal-bands — DAYS ON TARGET, OLD AND NEW DEFINITIONS SIDE BY SIDE (11 Dec 2026, the coaching rulebook's
 * Decision 4; docs/plans/meal-bands-rulebook.md).
 *
 * The same served weeks as measure:meal-variety (its fixture: real foods, pools sized for targets some percent away,
 * seven days through the app's own assembleDay), each served day judged four ways:
 *   - OLD: the 18 Oct bands (calories 5%, protein 0.95-1.10, carbs and fat 10%), written out here as literals because
 *     the engine no longer holds them;
 *   - PLANNER: the engine's own `withinTolerance` now (calories 5%, protein 0.95-1.20, carbs and fat 25%);
 *   - GRADE: what he is told (meal-day-grade.ts: calories within 10%, protein at its 90% floor), and its bands;
 *   - WEEK: the week's mean on track (10%).
 * The served days themselves come from TODAY's engine, so OLD here is "today's days, judged the old way". The days
 * the old engine served are measure:meal-variety's "days on target" from before the change; both are reported.
 */
import { assembleDay, computeSlotBudgets, DEFAULT_POOL_SIZE, type PoolOption } from '../src/lib/meal-generation'
import { gradeDay, gradeWeek } from '../src/lib/meal-day-grade'
import type { MacroTargets } from '../src/lib/types'
import type { MealSlotName } from '../src/lib/meal-store'
import { mulberry32, makeDish, DRIFTS, missingFixtureFoods } from './meal-fixture'

const HORIZON = 7
const PROFILES = 200

const rel = (a: number, t: number) => (t > 0 ? Math.abs(a - t) / t : 0)
/** The 18 Oct 2026 bands, as literals: the definition this change replaced. */
function oldOnTarget(d: MacroTargets, t: MacroTargets): boolean {
  return rel(d.calories, t.calories) <= 0.05 && d.protein >= t.protein * 0.95 && d.protein <= t.protein * 1.10
    && rel(d.carbs, t.carbs) <= 0.10 && rel(d.fat, t.fat) <= 0.10
}

interface Row { drift: number; days: number; old: number; planner: number; grade: number; green: number; amber: number; red: number; weeks: number; weeksOnTrack: number; carbOff: number; fatOff: number; splitPast20: number }

function run(drift: number): Row {
  const row: Row = { drift, days: 0, old: 0, planner: 0, grade: 0, green: 0, amber: 0, red: 0, weeks: 0, weeksOnTrack: 0, carbOff: 0, fatOff: 0, splitPast20: 0 }
  for (let p = 0; p < PROFILES; p++) {
    const rnd = mulberry32(5000 + p)
    const calories = 1600 + Math.round(rnd() * 1600)
    const protein = Math.round((calories * (0.25 + rnd() * 0.1)) / 4)
    const fat = Math.round((calories * (0.25 + rnd() * 0.1)) / 9)
    const carbs = Math.round((calories - protein * 4 - fat * 9) / 4)
    const today: MacroTargets = { calories, protein, carbs, fat }
    const whenMade: MacroTargets = { calories: Math.round(calories * drift), protein: Math.round(protein * drift), carbs: Math.round(carbs * drift), fat: Math.round(fat * drift) }
    const mealsPerDay = [2, 3, 4][Math.floor(rnd() * 3)]
    const pools: Partial<Record<MealSlotName, PoolOption[]>> = {}
    for (const [slot, b] of Object.entries(computeSlotBudgets(whenMade, mealsPerDay, false)) as [MealSlotName, MacroTargets][]) {
      pools[slot] = Array.from({ length: DEFAULT_POOL_SIZE }, (_, i) => makeDish(rnd, slot, i, b)).filter((o): o is PoolOption => o !== null)
    }
    if (Object.values(pools).some(v => !v || v.length < 3)) continue
    const recentNames: Partial<Record<MealSlotName, string[]>> = {}
    const week: MacroTargets[] = []
    for (let d = 0; d < HORIZON; d++) {
      const day = assembleDay(pools, today, recentNames, [])
      row.days++
      if (oldOnTarget(day.totals, today)) row.old++
      if (day.withinTolerance) row.planner++
      const g = gradeDay(day.totals, today)
      if (g.ok) row.grade++
      row[g.band]++
      // How far the served day sits from his chosen split: the cost of the wider planner, measured.
      row.carbOff += rel(day.totals.carbs, today.carbs)
      row.fatOff += rel(day.totals.fat, today.fat)
      if (rel(day.totals.carbs, today.carbs) > 0.2 || rel(day.totals.fat, today.fat) > 0.2) row.splitPast20++
      week.push(day.totals)
      for (const [slot, o] of Object.entries(day.chosen) as [MealSlotName, PoolOption][]) recentNames[slot] = [...(recentNames[slot] ?? []), o.name].slice(-3)
    }
    row.weeks++
    if (gradeWeek(week, today)?.onTrack) row.weeksOnTrack++
  }
  return row
}

function main(): void {
  const missing = missingFixtureFoods()
  if (missing.length > 0) { console.error(`Fixture foods missing from the food database: ${missing.join(', ')}`); process.exit(1) }
  const pct = (n: number, d: number) => `${n}/${d} (${((100 * n) / d).toFixed(1)}%)`
  console.log('MEAL BANDS — the served days of measure:meal-variety, judged the old way and the new ways')
  console.log(`${PROFILES} profiles per row, ${HORIZON} days, up to ${DEFAULT_POOL_SIZE} dishes a slot.\n`)
  const pad = (s: string, n: number) => s.padEnd(n)
  console.log(pad('pool made at', 14) + pad('old 18 Oct', 20) + pad('planner now', 20) + pad('grade: on target', 20) + pad('green/amber/red', 20) + pad('weeks on track', 22) + 'carbs/fat off (mean), past 20%')
  for (const r of DRIFTS.map(run)) {
    console.log(pad(`${(r.drift * 100).toFixed(0)}%`, 14) + pad(pct(r.old, r.days), 20) + pad(pct(r.planner, r.days), 20) + pad(pct(r.grade, r.days), 20)
      + pad(`${r.green}/${r.amber}/${r.red}`, 20) + pad(pct(r.weeksOnTrack, r.weeks), 22) + `${(100 * r.carbOff / r.days).toFixed(1)}% / ${(100 * r.fatOff / r.days).toFixed(1)}%, ${pct(r.splitPast20, r.days)}`)
  }
  console.log('\n"old 18 Oct" judges TODAY\'s served days by the replaced bands; the old engine\'s own served days are')
  console.log('measure:meal-variety\'s "days on target" before the change. ON-TARGET COUNTS BEFORE 11 DEC 2026 ARE NOT COMPARABLE.')
}

main()
