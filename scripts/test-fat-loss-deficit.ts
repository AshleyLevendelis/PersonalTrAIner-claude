/**
 * Gate: the fat-loss target (rank 18 of the coaching rulebook, 11 Dec 2026; N1, N3).
 *
 * The deficit aims at about 0.5% of body weight a week, held to a quarter of maintenance and never past 1% a week
 * (trims included); then the floors: never below estimated resting needs (BMR), never below 1,400 kcal (women) or
 * 1,800 (men), and never ABOVE maintenance on a fat-loss goal (where upkeep is under the floor, the target is upkeep).
 * No deficit under 18, or below a BMI of 18.5. A stall trim or maintenance break he said yes to rides through the same
 * function (calorie-adjustment.ts).
 *
 * REPLACES the 20%-capped-at-500 gate. Its "nobody's target moves down" section was the safety property for live users
 * of that change; there are none (his 10 Sep 2026 ruling), and the rulebook's rate gives heavier people a larger cut
 * than 500 (a 150 kg man 825 kcal, 0.5% a week), so that property is deliberately not kept. MEASURED before and after
 * on 1,080 bodies: npm run measure:fat-loss-targets.
 *
 * Every number a check compares with is a literal or the rulebook's figure, never the constant it is guarding.
 * One exit, at the bottom.
 */
import {
  computeBMR, computeStaticTDEE, getStaticDailyMacros, getMacroDerivation, applyGoalAdjustment, fatLossTarget,
  type BodyMetrics,
} from '../src/lib/macro-calculator'
import type { UserProfile, ActivityLevel } from '../src/lib/types'
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

let failures = 0
let ran = 0
const check = (l: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${l}`)
  else { failures++; console.error(`  FAIL: ${l}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}
const MIN = { female: 1400, male: 1800 } as const

const base = (o: Partial<UserProfile>): UserProfile => ({
  age: 34, gender: 'female', height_cm: 165, weight_kg: 62, activity_level: 'moderate',
  fitness_goal: 'fat_loss', preferred_time: 'morning', bmr: 0, tdee: 0,
  equipment_access: 'full_gym', injuries: [], training_style: 'hybrid',
  training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'upper_lower', training_days: [], weekly_schedule: {},
  dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [],
  macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive',
  recovery_capacity: 'moderate', conditioning_preference: 'tolerate', ...o,
} as UserProfile)

const BODIES: { w: number; g: 'male' | 'female' }[] = [
  { w: 45, g: 'female' }, { w: 52, g: 'female' }, { w: 62, g: 'female' }, { w: 75, g: 'female' }, { w: 95, g: 'female' }, { w: 130, g: 'female' },
  { w: 58, g: 'male' }, { w: 70, g: 'male' }, { w: 85, g: 'male' }, { w: 100, g: 'male' }, { w: 120, g: 'male' }, { w: 150, g: 'male' },
]
const ACT: ActivityLevel[] = ['sedentary', 'light', 'moderate', 'active']

type Row = { m: BodyMetrics; bmr: number; tdee: number; target: number; floor: string | null; label: string }
const rows: Row[] = []
for (const { w, g } of BODIES) for (const a of ACT) for (const age of [16, 18, 30, 50, 70])
  for (const h of (g === 'male' ? [165, 178, 192] : [152, 165, 178])) {
    const m: BodyMetrics = { weightKg: w, heightCm: h, age, gender: g }
    const bmr = computeBMR(m)
    const tdee = computeStaticTDEE(bmr, a)
    const r = fatLossTarget(tdee, m)
    // The real function the app calls, and its answer through applyGoalAdjustment must be the same number.
    if (applyGoalAdjustment(tdee, 'fat_loss', m) !== r.target) rows.push({ m, bmr, tdee, target: NaN, floor: 'MISMATCH', label: `${w}kg ${g} ${a} ${age}y ${h}cm` })
    rows.push({ m, bmr, tdee, target: r.target, floor: r.floor, label: `${w}kg ${g} ${a} ${age}y ${h}cm` })
  }
const adults = rows.filter(r => r.m.age >= 18 && r.m.weightKg / (r.m.heightCm / 100) ** 2 >= 18.5)

console.log(`\nSwept ${rows.length} bodies.`)
console.log('\n1. The sweep has teeth')
check('it covers a real range of bodies, both sexes', rows.length > 600 && rows.some(r => r.m.gender === 'male') && rows.some(r => r.m.gender === 'female'), rows.length)
check('applyGoalAdjustment gives the same number as fatLossTarget for every body', !rows.some(r => r.floor === 'MISMATCH'), rows.filter(r => r.floor === 'MISMATCH').slice(0, 3).map(r => r.label))

console.log('\n2. THE FLOORS (N1): never below resting needs, never below 1,400 / 1,800, never above upkeep')
{
  const belowBmr = rows.filter(r => r.target < r.bmr && r.target < r.tdee)
  check('no fat-loss target is below estimated BMR (unless that is above upkeep)', belowBmr.length === 0, belowBmr.slice(0, 4).map(r => `${r.label}: ${r.target} < ${r.bmr}`))
  const belowMin = rows.filter(r => r.target < MIN[r.m.gender] && r.target < r.tdee)
  check('no fat-loss target is below 1,400 kcal (women) or 1,800 (men) while it is still a deficit', belowMin.length === 0, belowMin.slice(0, 4).map(r => `${r.label}: ${r.target}`))
  const above = rows.filter(r => r.target > r.tdee)
  check('no fat-loss target is ever above maintenance', above.length === 0, above.slice(0, 4).map(r => `${r.label}: ${r.target} > ${r.tdee}`))
  for (const kind of ['bmr', 'minimum', 'upkeep', 'bmi', 'age']) check(`the "${kind}" floor binds somewhere in the sweep`, rows.some(r => r.floor === kind))
  check('...and most adults are set by the rate alone, not a floor', adults.filter(r => r.floor === null).length > adults.length / 3, { byRate: adults.filter(r => r.floor === null).length, of: adults.length })
  // The case that binds, as literals (a check on a constant uses a case where it binds): a sedentary 35-year-old man of
  // 65 kg at 178 cm has an upkeep of 1,912 and a BMR of 1,593: 0.5% a week would be 358 kcal, to 1,554; he is held at 1,800.
  const man: BodyMetrics = { weightKg: 65, heightCm: 178, age: 35, gender: 'male' }
  const manR = fatLossTarget(1912, man)
  check('a sedentary 65 kg man is held at 1,800, the minimum, not 1,554', manR.target === 1800 && manR.floor === 'minimum', manR)
  // A sedentary 35-year-old woman of 95 kg at 163 cm: BMR 1,633 is above 1,400, upkeep 1,960: 0.5% is 523 -> 1,437; held at 1,633.
  const her: BodyMetrics = { weightKg: 95, heightCm: 163, age: 35, gender: 'female' }
  const herR = fatLossTarget(1960, her)
  check('a sedentary 95 kg woman is held at her BMR of 1,633, not 1,437', herR.target === 1633 && herR.floor === 'bmr', herR)
  // A sedentary 75-year-old woman of 45 kg at 152 cm... BMI 19.5; BMR 878, upkeep 1,054 is under 1,400: the target is
  // upkeep, never above it (the old rule set 1,201, a surplus on a fat-loss goal).
  const old: BodyMetrics = { weightKg: 45, heightCm: 152, age: 75, gender: 'female' }
  const oldR = fatLossTarget(1054, old)
  check('where upkeep is under 1,400 the target is upkeep with no deficit, never above it', oldR.target === 1054 && oldR.deficit === 0 && oldR.floor === 'upkeep', oldR)
}

console.log('\n3. THE RATE (N3): about 0.5% of body weight a week, at most a quarter of upkeep, never past 1% a week')
{
  // 0.5% of body weight a week at 7,700 kcal a kilo is 5.5 kcal a kilo a day.
  const off = adults.filter(r => r.floor === null).filter(r => {
    const deficit = r.tdee - r.target
    const want = Math.min(Math.round(r.m.weightKg * 5.5), Math.round(r.tdee * 0.25))
    return deficit !== want
  })
  check('where no floor binds, the deficit is 5.5 kcal a kilo a day (0.5% a week) or a quarter of upkeep, the smaller', off.length === 0, off.slice(0, 4).map(r => `${r.label}: ${r.tdee - r.target}`))
  const overQuarter = rows.filter(r => (r.tdee - r.target) > Math.round(r.tdee * 0.25) + 1)
  check('no deficit exceeds a quarter of maintenance', overQuarter.length === 0, overQuarter.slice(0, 3).map(r => r.label))
  const overRate = rows.filter(r => (r.tdee - r.target) * 7 / 7700 / r.m.weightKg > 0.0051)
  check('no starting deficit aims past 0.5% of body weight a week', overRate.length === 0, overRate.slice(0, 3).map(r => r.label))
  // Literal: a moderately active 35-year-old woman of 60 kg at 163 cm, upkeep 1,989: 60 x 5.5 = 330.
  const r60 = fatLossTarget(1989, { weightKg: 60, heightCm: 163, age: 35, gender: 'female' })
  check('a 60 kg woman on 1,989 upkeep is set 1,659 (a 330 kcal deficit)', r60.target === 1659 && r60.deficit === 330 && r60.floor === null, r60)
  // A heavy man: 150 kg at 178, 35y, moderate, upkeep 3,787: 825 kcal (0.5%), not the old 500 cap.
  const r150 = fatLossTarget(3787, { weightKg: 150, heightCm: 178, age: 35, gender: 'male' })
  check('a 150 kg man on 3,787 upkeep is set 2,962 (825 kcal, 0.5% a week)', r150.target === 2962 && r150.deficit === 825, r150)
  // The quarter cap where it binds: a lightly active 70-year-old woman of 150 kg at 152 cm, BMR 1,939, upkeep 2,666:
  // 0.5% a week would be 825 kcal, a quarter of upkeep is 667, and 1,999 is still above her BMR.
  const rQ = fatLossTarget(2666, { weightKg: 150, heightCm: 152, age: 70, gender: 'female' })
  check('the quarter-of-upkeep cap binds where 0.5% would cut deeper (667, not 825)', rQ.deficit === 667 && rQ.floor === null, rQ)
}

console.log('\n4. TRIMS (the stall tree) ride through the same rate ceiling and floors')
{
  const m: BodyMetrics = { weightKg: 80, heightCm: 178, age: 35, gender: 'male' }
  const upkeep = 2900
  const plain = fatLossTarget(upkeep, m)
  const trimmed = fatLossTarget(upkeep, m, { trimKcal: 150 })
  check('a 150 kcal trim lowers the target by 150', plain.target - trimmed.target === 150, { plain, trimmed })
  const huge = fatLossTarget(upkeep, m, { trimKcal: 2000 })
  // 1% of 80 kg a week = 880 kcal a day; the BMR (1,798) and 1,800 sit lower than 2,900 - 880 = 2,020.
  check('no trim takes the deficit past 1% of body weight a week (80 kg: 880 kcal)', huge.deficit === 880, huge)
  const small: BodyMetrics = { weightKg: 58, heightCm: 165, age: 50, gender: 'male' }
  const smallUpkeep = computeStaticTDEE(computeBMR(small), 'light')
  const smallTrim = fatLossTarget(smallUpkeep, small, { trimKcal: 600 })
  check('no trim takes the target under 1,800 for a man', smallTrim.target >= 1800, smallTrim)
  const back = fatLossTarget(upkeep, m, { trimKcal: -150 })
  check('a negative trim (adding back after loss ran fast) raises the target by 150', back.target - plain.target === 150, { plain, back })
  const allBack = fatLossTarget(upkeep, m, { trimKcal: -5000 })
  check('adding back never goes above maintenance', allBack.target === upkeep && allBack.deficit === 0, allBack)
}

console.log('\n5. Under 18 and below a healthy BMI: no deficit at all')
{
  const teen = rows.filter(r => r.m.age < 18)
  check('every 16-year-old on fat loss is set their upkeep', teen.length > 20 && teen.every(r => r.target === r.tdee && r.floor === 'age'), teen.filter(r => r.target !== r.tdee).slice(0, 3).map(r => r.label))
  const lean = rows.filter(r => r.m.age >= 18 && r.m.weightKg / (r.m.heightCm / 100) ** 2 < 18.5)
  check('every adult under a BMI of 18.5 is set their upkeep', lean.length > 5 && lean.every(r => r.target === r.tdee && r.floor === 'bmi'), lean.filter(r => r.target !== r.tdee).slice(0, 3).map(r => r.label))
  // Literal at the line: 53.6 kg at 170 cm is BMI 18.55 (a deficit), 53.4 kg is 18.48 (none).
  const at = fatLossTarget(2000, { weightKg: 53.6, heightCm: 170, age: 30, gender: 'female' })
  const under = fatLossTarget(2000, { weightKg: 53.4, heightCm: 170, age: 30, gender: 'female' })
  check('BMI 18.55 gets a deficit, 18.48 does not', at.deficit > 0 && under.deficit === 0, { at, under })
  const eighteen = fatLossTarget(2200, { weightKg: 70, heightCm: 170, age: 18, gender: 'female' })
  check('an 18-year-old gets a deficit (the rule is under 18)', eighteen.deficit > 0, eighteen)
}

console.log('\n6. Only fat loss changed')
{
  const m: BodyMetrics = { weightKg: 62, heightCm: 165, age: 34, gender: 'female' }
  const tdee = computeStaticTDEE(computeBMR(m), 'moderate')
  check('hypertrophy still adds a flat 300', applyGoalAdjustment(tdee, 'hypertrophy', m) === tdee + 300)
  check('functional and conditioning are still maintenance', applyGoalAdjustment(tdee, 'functional', m) === tdee && applyGoalAdjustment(tdee, 'conditioning', m) === tdee)
  const gain = getMacroDerivation(base({ fitness_goal: 'hypertrophy', calorie_adjustment: { trimKcal: 150 } }))!
  check('a stored trim is never read on a muscle-gain goal', gain.goalTargetKcal === gain.tdee + 300 && gain.trimKcal === 0, gain)
}

console.log('\n7. The shipped path: what Nutrition shows is this function, and an adjustment he said yes to is read')
{
  const mismatches: string[] = []
  for (const { w, g } of BODIES) for (const a of ACT) {
    const p = base({ weight_kg: w, gender: g, activity_level: a })
    const d = getMacroDerivation(p)!
    const m: BodyMetrics = { weightKg: w, heightCm: 165, age: 34, gender: g }
    const f = fatLossTarget(d.tdee, m)
    if (d.goalTargetKcal !== f.target) mismatches.push(`${w}kg ${g} ${a}: shown ${d.goalTargetKcal} vs ${f.target}`)
    if ((d.floor?.kind ?? null) !== f.floor) mismatches.push(`${w}kg ${g} ${a}: floor ${d.floor?.kind} vs ${f.floor}`)
    if (d.surplusLabel !== 'Fat-loss deficit') mismatches.push(`${w}kg ${g} ${a}: ${d.surplusLabel}`)
    const drift = d.target.calories - f.target
    if (drift < -3 || drift > 150) mismatches.push(`${w}kg ${g} ${a}: macros ${d.target.calories} vs ${f.target}`)
  }
  check('every derivation shows the function\'s target, floor and label, and the macros add up to it', mismatches.length === 0, mismatches.slice(0, 4))

  const p = base({ weight_kg: 80, gender: 'male', height_cm: 178, age: 35, activity_level: 'moderate' })
  const plain = getStaticDailyMacros(p)!
  const trimmed = getStaticDailyMacros({ ...p, calorie_adjustment: { trimKcal: 150 } })!
  check('a stored 150 kcal trim lowers the day\'s calories by about 150', Math.abs((plain.calories - trimmed.calories) - 150) <= 6, { plain: plain.calories, trimmed: trimmed.calories })
  const onBreak = { ...p, calorie_adjustment: { trimKcal: 150, breakFrom: '2026-12-01', breakUntil: '2026-12-14' } }
  const dBreak = getMacroDerivation(onBreak, { today: '2026-12-07' })!
  check('inside a maintenance break the target is upkeep, labelled "Maintenance break"', dBreak.goalTargetKcal === dBreak.tdee && dBreak.surplusLabel === 'Maintenance break' && dBreak.onBreak, dBreak)
  const dLast = getMacroDerivation(onBreak, { today: '2026-12-14' })!
  check('the break\'s last day (14 Dec) is still a break day (both dates inclusive)', dLast.onBreak && dLast.goalTargetKcal === dLast.tdee, dLast.onBreak)
  const dFirst = getMacroDerivation(onBreak, { today: '2026-12-01' })!
  check('...and so is its first (1 Dec)', dFirst.onBreak, dFirst.onBreak)
  const dAfter = getMacroDerivation(onBreak, { today: '2026-12-15' })!
  check('the day after the break the trim is back', dAfter.goalTargetKcal === dAfter.tdee - fatLossTarget(dAfter.tdee, { weightKg: 80, heightCm: 178, age: 35, gender: 'male' }).deficit - 150 && !dAfter.onBreak, dAfter)
  const dBefore = getMacroDerivation(onBreak, { today: '2026-11-30' })!
  check('the day before it starts nothing is on break', !dBefore.onBreak, dBefore.onBreak)
  const pregnant = getMacroDerivation({ ...onBreak, health_conditions: ['pregnancy'] }, { today: '2026-12-15' })!
  check('pregnancy ignores a stored trim: maintenance, no deficit', pregnant.goalTargetKcal === pregnant.tdee && pregnant.trimKcal === 0, pregnant)
  const junk = getStaticDailyMacros({ ...p, calorie_adjustment: { trimKcal: 'lots' } as never })!
  check('a stored value of the wrong shape changes nothing', junk.calories === plain.calories, junk.calories)

  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src/lib/macro-calculator.ts'), 'utf8')
  check('no leftover 20%-capped-at-500 rule in the calculator', !/FAT_LOSS_DEFICIT_CAP_KCAL|tdee\s*-\s*500/.test(src))
}

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.error(`\n${failures} check(s) failed`); process.exit(1) }
console.log('\nAll fat-loss target checks passed.\n')
