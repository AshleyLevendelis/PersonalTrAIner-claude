/**
 * Gate: changing one exercise's sets or reps (advise, then allow, item 12, 28 Nov 2026).
 *
 * 1. Today changes this week's slot to exactly the numbers asked, and no other week, day or exercise.
 * 2. The block moves every later week of the block by the same STEP, so the block keeps its shape (a lighter week stays
 *    lighter), never below one; the next block is untouched; a later week holding a different movement is left alone.
 * 3. Advice, never a refusal: over the role's ceiling, under its floor, past 20 reps on a lift that can be made heavier,
 *    under 6 reps off the main lift, and the weight's direction when the range moves.
 * 4. Refusals: the pregnancy rep floor (his hard stop), a timed or distance dose asked for reps, out-of-range numbers,
 *    nothing changed.
 * 5. No settle pass: an accessory given more sets than the main lift keeps them.
 */
import { generateMesocycle } from '../src/lib/exercise-plan'
import { changeExerciseDose, changeExerciseWeight, doseAdvice, readRepRange, writeRepRange, weightAdvice } from '../src/lib/exercise-dose'
import { plannedWeightCeiling } from '../src/lib/weight-ceiling'
import { repriceForCorrectedProfile } from '../src/lib/reprice-plan'
import { settleWeekLoads } from '../src/lib/exercise-plan'
import { getExerciseEntry, EXERCISE_DATABASE } from '../src/lib/exercise-db'
import { formatLoad, labelModeForEntry } from '../src/lib/load-prescription'
import { isMovementPrepRow } from '../src/lib/session-duration'
import type { UserProfile, MesocycleWeek } from '../src/lib/types'

let failures = 0
let ran = 0
function check(label: string, ok: boolean, extra?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra)}` : ''}`) }
}

const PROFILE = {
  age: 30, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'moderate',
  fitness_goal: 'hypertrophy', preferred_time: 'morning', bmr: 1800, tdee: 2500,
  equipment_access: 'full_gym', injuries: [], training_style: 'bodybuilding',
  training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'ai_recommendation',
  training_days: [
    { day: 'Monday', available: true }, { day: 'Tuesday', available: true },
    { day: 'Wednesday', available: false }, { day: 'Thursday', available: true },
    { day: 'Friday', available: true }, { day: 'Saturday', available: false }, { day: 'Sunday', available: false },
  ],
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [],
  macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive',
  recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile
const PREGNANT = { ...PROFILE, health_conditions: ['pregnancy'] } as unknown as UserProfile

const silence = <T>(fn: () => T): T => { const l = console.log, d = console.debug; console.log = () => {}; console.debug = () => {}; try { return fn() } finally { console.log = l; console.debug = d } }
const MESO = silence(() => generateMesocycle(PROFILE))
const W1 = MESO[0].week_number
const BLOCK = MESO[0].block_number
const blockWeeks = MESO.filter(w => w.block_number === BLOCK).map(w => w.week_number)
const DAY = MESO[0].days.find(d => d.exercises.filter(e => !isMovementPrepRow(e)).length >= 4)!.day
const dayOf = (m: MesocycleWeek[], w: number) => m.find(x => x.week_number === w)!.days.find(d => d.day === DAY)!
// A working accessory with a rep range, in the same slot in every week of the block (so the block step can be read).
const IDX = dayOf(MESO, W1).exercises.findIndex((e, i) => !isMovementPrepRow(e) && e.tier !== 'tier_1_primary' && !!readRepRange(e.reps)
  && blockWeeks.every(w => dayOf(MESO, w).exercises[i]?.name === e.name))
const EX = dayOf(MESO, W1).exercises[IDX]
const MAIN_IDX = dayOf(MESO, W1).exercises.findIndex(e => e.tier === 'tier_1_primary')
const others = (m: MesocycleWeek[], keepWeeks: number[]) => JSON.stringify(m.map(w => ({ n: w.week_number, d: w.days.map(d => ({ day: d.day, e: d.exercises.filter((_, i) => !(keepWeeks.includes(w.week_number) && d.day === DAY && i === IDX)).map(e => [e.name, e.sets, e.reps]) })) })))

console.log('\n0. The subject')
check('a working accessory with a rep range, the same in every week of the block, is found', IDX >= 0 && !!EX, { IDX })
check('...in a block of more than one week (so the block step can be read)', blockWeeks.length >= 2, blockWeeks)
const r0 = readRepRange(EX?.reps)!

console.log('\n1. Today: exactly his numbers, this week only')
const t = changeExerciseDose({ mesocycle: MESO, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: EX.sets + 1, reps: { low: r0.low + 2, high: r0.high + 2 }, scope: 'today' })
check('it changes', t.changed, t.refusal)
check('...this week\'s slot holds exactly the sets asked', dayOf(t.mesocycle, W1).exercises[IDX].sets === EX.sets + 1)
check('...and exactly the reps asked', dayOf(t.mesocycle, W1).exercises[IDX].reps === writeRepRange({ low: r0.low + 2, high: r0.high + 2 }), dayOf(t.mesocycle, W1).exercises[IDX].reps)
check('...nothing else in the plan moves, in any week', others(t.mesocycle, [W1]) === others(MESO, [W1]))
check('...and no later week of that slot changes', blockWeeks.slice(1).every(w => JSON.stringify(dayOf(t.mesocycle, w).exercises[IDX]) === JSON.stringify(dayOf(MESO, w).exercises[IDX])))
check('...the input is not mutated', dayOf(MESO, W1).exercises[IDX].sets === EX.sets)

console.log('\n2. The block: the same step from each week\'s own numbers')
const b = changeExerciseDose({ mesocycle: MESO, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: EX.sets + 2, reps: { low: r0.low - 1, high: r0.high + 1 }, scope: 'permanent' })
check('it changes', b.changed, b.refusal)
const steps = blockWeeks.map(w => {
  const was = dayOf(MESO, w).exercises[IDX], now = dayOf(b.mesocycle, w).exercises[IDX]
  const rw = readRepRange(was.reps)!, rn = readRepRange(now.reps)!
  return { w, sets: now.sets - was.sets, low: rn.low - rw.low, high: rn.high - rw.high }
})
check('every week of the block moves by +2 sets, -1 low rep, +1 high rep', steps.every(s => s.sets === 2 && s.low === -1 && s.high === 1), steps)
const shape = (m: MesocycleWeek[]) => blockWeeks.map(w => dayOf(m, w).exercises[IDX].sets)
check('...so the block\'s shape across weeks is kept (each week\'s difference from the first is unchanged)', JSON.stringify(shape(b.mesocycle).map(s => s - shape(b.mesocycle)[0])) === JSON.stringify(shape(MESO).map(s => s - shape(MESO)[0])))
const nextBlock = MESO.filter(w => w.block_number !== BLOCK).map(w => w.week_number)
check('...and no week of another block changes', nextBlock.every(w => JSON.stringify(b.mesocycle.find(x => x.week_number === w)) === JSON.stringify(MESO.find(x => x.week_number === w))))
// A later week whose slot holds a different movement keeps its own.
const swappedLater = MESO.map(w => (w.week_number === blockWeeks[1] ? { ...w, days: w.days.map(d => (d.day === DAY ? { ...d, exercises: d.exercises.map((e, i) => (i === IDX ? { ...e, name: 'Plank' } : e)) } : d)) } : w))
const b2 = changeExerciseDose({ mesocycle: swappedLater, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: EX.sets + 2, reps: null, scope: 'permanent' })
check('a later week holding a different movement in that slot is left alone', dayOf(b2.mesocycle, blockWeeks[1]).exercises[IDX].sets === dayOf(swappedLater, blockWeeks[1]).exercises[IDX].sets && dayOf(b2.mesocycle, W1).exercises[IDX].sets === EX.sets + 2)
const down = changeExerciseDose({ mesocycle: MESO, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: 1, reps: { low: 1, high: 1 }, scope: 'permanent' })
check('a step down never takes a later week below one set or one rep', blockWeeks.every(w => dayOf(down.mesocycle, w).exercises[IDX].sets >= 1 && readRepRange(dayOf(down.mesocycle, w).exercises[IDX].reps)!.low >= 1), blockWeeks.map(w => dayOf(down.mesocycle, w).exercises[IDX]).map(e => [e.sets, e.reps]))

// A BLOCK WHOSE LATER WEEK SITS LOWER (the floor only binds there): week 1 at 12-14, the next at 6-8.
const lower = MESO.map(w => (w.week_number === W1 || w.week_number === blockWeeks[1] ? { ...w, days: w.days.map(d => (d.day === DAY ? { ...d, exercises: d.exercises.map((e, i) => (i === IDX ? { ...e, reps: w.week_number === W1 ? '12-14' : '6-8' } : e)) } : d)) } : w))
const deep = changeExerciseDose({ mesocycle: lower, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: EX.sets, reps: { low: 2, high: 4 }, scope: 'permanent' })
check('a step of -10 from a later week at 6-8 stops at one rep, never zero or less', readRepRange(dayOf(deep.mesocycle, blockWeeks[1]).exercises[IDX].reps)?.low === 1, dayOf(deep.mesocycle, blockWeeks[1]).exercises[IDX].reps)
const pregLower = MESO.map(w => (w.week_number === W1 || w.week_number === blockWeeks[1] ? { ...w, days: w.days.map(d => (d.day === DAY ? { ...d, exercises: d.exercises.map((e, i) => (i === IDX ? { ...e, reps: w.week_number === W1 ? '12-14' : '8-10' } : e)) } : d)) } : w))
const pl = changeExerciseDose({ mesocycle: pregLower, profile: PREGNANT, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: EX.sets, reps: { low: 9, high: 11 }, scope: 'permanent' })
check('pregnant: a step of -3 from a later week at 8-10 stops at 8, never 5', readRepRange(dayOf(pl.mesocycle, blockWeeks[1]).exercises[IDX].reps)?.low === 8, dayOf(pl.mesocycle, blockWeeks[1]).exercises[IDX].reps)

console.log('\n3. Advice, never a refusal')
const big = changeExerciseDose({ mesocycle: MESO, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: 9, reps: null, scope: 'today' })
check('9 sets on an accessory is allowed', big.changed)
check('...with the ceiling said, in his plan\'s number', big.advice.some(a => /^9 sets is more than the \d+ your plan gives/.test(a)), big.advice)
const ceil = Number(big.advice.find(a => /more than the/.test(a))?.match(/more than the (\d+)/)?.[1])
check('...and exactly the ceiling says nothing about it', ceil > 1 && !changeExerciseDose({ mesocycle: MESO, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: ceil, reps: null, scope: 'today' }).advice.some(a => /more than the/.test(a)), ceil)
const one = changeExerciseDose({ mesocycle: MESO, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: 1, reps: null, scope: 'today' })
check('1 set is allowed, with the floor said', one.changed && one.advice.some(a => /^1 set is under the \d+ your plan keeps/.test(a)), one.advice)
// THE FLOOR GENERATION GAVE IT (the lead's review, 11 Dec 2026): in a loading week an accessory past beginner starts at 3
// sets (exercise-plan.ts loadingSetFloor), so 2 is said to be under it; a deload or testing week, or a beginner, keep 2.
{
  const acc = { name: 'Lateral Raises', sets: 3, reps: '12-15', rest: '60s', tier: 'tier_3_accessory', suggested_load_kg: 8 } as never
  const loadingTwo = doseAdvice(acc, 2, null, PROFILE, null, true)
  const deloadTwo = doseAdvice(acc, 2, null, PROFILE, null, false)
  const beginnerTwo = doseAdvice(acc, 2, null, { ...PROFILE, training_experience: 'beginner' } as UserProfile, null, true)
  check('2 sets on an accessory in a loading week is under the 3 the plan gives it; not in a deload, nor for a beginner',
    loadingTwo.some(a => /^2 sets is under the 3 your plan keeps/.test(a)) && !deloadTwo.some(a => /is under the/.test(a)) && !beginnerTwo.some(a => /is under the/.test(a)), { loadingTwo, deloadTwo, beginnerTwo })
}
const loaded = { ...EX, suggested_load_kg: 20 }
check('25 reps on a lift with a weight: stamina, and the better option', doseAdvice(loaded, EX.sets, { low: 22, high: 25 }, PROFILE).some(a => /^Past 20 reps/.test(a)))
check('...20 reps is not past it', !doseAdvice(loaded, EX.sets, { low: 18, high: 20 }, PROFILE).some(a => /^Past 20 reps/.test(a)))
check('...and bodyweight alone is never told it', !doseAdvice({ ...EX, name: 'Push-Ups', suggested_load_kg: null }, EX.sets, { low: 22, high: 25 }, PROFILE).some(a => /^Past 20 reps/.test(a)))
check('4 reps on an accessory: heavy work kept for the main lift', doseAdvice(loaded, EX.sets, { low: 4, high: 5 }, PROFILE).some(a => /^Under 6 reps/.test(a)))
const mainEx = dayOf(MESO, W1).exercises[MAIN_IDX]
check('...never said of the main lift', MAIN_IDX >= 0 && !doseAdvice(mainEx, mainEx.sets, { low: 3, high: 5 }, PROFILE).some(a => /^Under 6 reps/.test(a)))
check('more reps than the weight was set for: go lighter', doseAdvice({ ...loaded, reps: '8-10' }, EX.sets, { low: 12, high: 15 }, PROFILE).some(a => /go a little lighter\.$/.test(a)))
check('fewer: it can take more', doseAdvice({ ...loaded, reps: '8-10' }, EX.sets, { low: 5, high: 6 }, PROFILE).some(a => /can take a little more\.$/.test(a)))
check('a change inside the plan\'s numbers says nothing', doseAdvice(loaded, EX.sets, readRepRange(loaded.reps), PROFILE).length === 0, doseAdvice(loaded, EX.sets, readRepRange(loaded.reps), PROFILE))

console.log('\n4. Refusals, each saying why, each leaving the plan as it was')
const preg = changeExerciseDose({ mesocycle: MESO, profile: PREGNANT, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: EX.sets, reps: { low: 5, high: 6 }, scope: 'today' })
check('pregnant, 5-6 reps: refused (his hard stop)', !preg.changed && /While you're pregnant your plan keeps every set at 8 reps or more/.test(preg.refusal ?? ''), preg.refusal)
const pregOk = changeExerciseDose({ mesocycle: MESO, profile: PREGNANT, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: EX.sets, reps: { low: 8, high: 10 }, scope: 'permanent' })
check('...8-10 is allowed', pregOk.changed || r0.low === 8 && r0.high === 10, pregOk.refusal)
check('...and no later week is stepped under 8', blockWeeks.every(w => readRepRange(dayOf(pregOk.mesocycle, w).exercises[IDX].reps)!.low >= 8 || readRepRange(dayOf(MESO, w).exercises[IDX].reps)!.low < 8))
const timed = MESO.map(w => (w.week_number === W1 ? { ...w, days: w.days.map(d => (d.day === DAY ? { ...d, exercises: d.exercises.map((e, i) => (i === IDX ? { ...e, reps: '30s' } : e)) } : d)) } : w))
const tr = changeExerciseDose({ mesocycle: timed, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: EX.sets, reps: { low: 10, high: 12 }, scope: 'today' })
check('a timed dose asked for reps: refused, saying only its sets can change', !tr.changed && /done for 30s, not a number of reps, so only its sets can change/.test(tr.refusal ?? ''), tr.refusal)
check('...and its sets still can', changeExerciseDose({ mesocycle: timed, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: EX.sets + 1, reps: null, scope: 'today' }).changed)
check('0 sets: refused, pointing at taking it out', /^Sets go from 1 to 10\. To skip it today, take it out/.test(changeExerciseDose({ mesocycle: MESO, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: 0, reps: null, scope: 'today' }).refusal ?? ''))
check('11 sets: refused', !changeExerciseDose({ mesocycle: MESO, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: 11, reps: null, scope: 'today' }).changed)
check('reps 12-8 (backwards): refused', !changeExerciseDose({ mesocycle: MESO, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: EX.sets, reps: { low: 12, high: 8 }, scope: 'today' }).changed)
const same = changeExerciseDose({ mesocycle: MESO, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: EX.sets, reps: r0, scope: 'today' })
check('the same numbers: nothing changes, and it says so', !same.changed && /already has/.test(same.refusal ?? ''))
check('every refusal hands the plan back untouched', preg.mesocycle === MESO && same.mesocycle === MESO && tr.mesocycle === timed)

console.log('\n5. No settle pass undoes what he asked')
const over = Math.min(10, (dayOf(MESO, W1).exercises[MAIN_IDX]?.sets ?? 3) + 2)
const o = changeExerciseDose({ mesocycle: MESO, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: over, reps: null, scope: 'today' })
check('an accessory given more sets than the day\'s main lift keeps them', dayOf(o.mesocycle, W1).exercises[IDX].sets === over, { over, got: dayOf(o.mesocycle, W1).exercises[IDX].sets })

console.log('\n6. The weight: his number, today or for the block, under the plan\'s own ceiling')
const TODAY = '2026-11-28'
const LIDX = dayOf(MESO, W1).exercises.findIndex((e, i) => !isMovementPrepRow(e) && (e.suggested_load_kg ?? 0) > 0
  && blockWeeks.every(w => dayOf(MESO, w).exercises[i]?.name === e.name && (dayOf(MESO, w).exercises[i]?.suggested_load_kg ?? 0) > 0))
const LEX = dayOf(MESO, W1).exercises[LIDX]
check('a loaded lift, the same in every week of the block, is found', LIDX >= 0 && !!LEX)
const was = LEX.suggested_load_kg!
// What the card shows: here the plan's own number (no log). Section 9 measures from a different one.
const FROMKG = was
const up = changeExerciseWeight({ mesocycle: MESO, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: LIDX, kg: was + 5, scope: 'today', fromKg: FROMKG, latestDate: TODAY })
const upSlot = dayOf(up.mesocycle, W1).exercises[LIDX]
check('today: this week\'s slot takes the weight (rounded to the kit)', up.changed && Math.abs(upSlot.suggested_load_kg! - (was + 5)) <= 2.5, { was, now: upSlot.suggested_load_kg, r: up.refusal })
check('...its display string says the same number, in its own unit', upSlot.suggested_load === formatLoad(upSlot.suggested_load_kg!, labelModeForEntry(getExerciseEntry(LEX.name)!)), upSlot.suggested_load)
check('...it is marked his, so today\'s card shows it over the log', upSlot.weight_set_by_user === true)
check('...no later week changes', blockWeeks.slice(1).every(w => JSON.stringify(dayOf(up.mesocycle, w).exercises[LIDX]) === JSON.stringify(dayOf(MESO, w).exercises[LIDX])))
check('...and its per-set weights follow (none left at the old top)', !upSlot.per_set_load || upSlot.per_set_load.every((s, i) => s.load_kg >= (LEX.per_set_load?.[i]?.load_kg ?? 0)), upSlot.per_set_load)
// The block's own weeks (a testing week only moves itself, checked below).
const MESO_NC = MESO.map(w => ({ ...w, isCalibrationWeek: false }))
const blk = changeExerciseWeight({ mesocycle: MESO_NC, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: LIDX, kg: was * 1.2, scope: 'permanent', fromKg: FROMKG, latestDate: TODAY })
const ratios = blockWeeks.map(w => dayOf(blk.mesocycle, w).exercises[LIDX].suggested_load_kg! / dayOf(MESO, w).exercises[LIDX].suggested_load_kg!)
check('the block: every week moves by about the same ratio, so a lighter week stays lighter', blk.changed && ratios.every(r => r > 1.05 && r < 1.4), ratios)
check('...only this week is marked his', blockWeeks.every(w => !!dayOf(blk.mesocycle, w).exercises[LIDX].weight_set_by_user === (w === W1)))
const kgCeil = plannedWeightCeiling(LEX.name, PROFILE).kg
const overW = changeExerciseWeight({ mesocycle: MESO, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: LIDX, kg: kgCeil + 10, scope: 'today', fromKg: FROMKG, latestDate: TODAY })
check('over the plan\'s ceiling for this lift with his kit: refused, naming the ceiling (his hard stop)', !overW.changed && overW.refusal?.includes(`is over ${kgCeil} kg, the most your plan would ever give it`) === true, overW.refusal)
check('...the ceiling itself is allowed', changeExerciseWeight({ mesocycle: MESO, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: LIDX, kg: kgCeil, scope: 'today', fromKg: FROMKG, latestDate: TODAY }).changed)
const BW = dayOf(MESO, W1).exercises.findIndex(e => e.suggested_load_kg == null)
const bwr = BW >= 0 ? changeExerciseWeight({ mesocycle: MESO, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: BW, kg: 10, scope: 'today', fromKg: FROMKG, latestDate: TODAY }) : null
check('a body-weight exercise has no weight to set: refused, pointing at sets and reps', BW < 0 || (!!bwr && !bwr.changed && /has no weight to set/.test(bwr.refusal ?? '')), bwr?.refusal)
const LATE = { ...PROFILE, health_conditions: ['pregnancy'], due_date: '2027-01-10' } as unknown as UserProfile
const lateUp = changeExerciseWeight({ mesocycle: MESO, profile: LATE, weekNumber: W1, dayName: DAY, exIndex: LIDX, kg: was + 5, scope: 'today', fromKg: FROMKG, latestDate: TODAY })
check('from 28 weeks pregnant, a heavier weight: refused (his hard stop)', !lateUp.changed && /From 28 weeks pregnant/.test(lateUp.refusal ?? ''), lateUp.refusal)
check('...a lighter one is allowed', changeExerciseWeight({ mesocycle: MESO, profile: LATE, weekNumber: W1, dayName: DAY, exIndex: LIDX, kg: Math.max(2.5, was - 5), scope: 'today', fromKg: FROMKG, latestDate: TODAY }).changed)
check('...and early in pregnancy, heavier is allowed', changeExerciseWeight({ mesocycle: MESO, profile: { ...LATE, due_date: '2027-06-01' } as unknown as UserProfile, weekNumber: W1, dayName: DAY, exIndex: LIDX, kg: was + 5, scope: 'today', fromKg: FROMKG, latestDate: TODAY }).changed)
check('a jump over 20% is advised, with the better option', weightAdvice('Barbell Squats', 50, 62.5).some(a => /^That's 25% more than the 50 kg on your card/.test(a)))
check('...20% is not', weightAdvice('Barbell Squats', 50, 60).length === 0)
check('a drop over 30% is advised; it still counts', weightAdvice('Barbell Squats', 50, 30).some(a => /well under the 50 kg on your card/.test(a)))
check('...30% is not', weightAdvice('Barbell Squats', 50, 35).length === 0)

console.log('\n7. The week\'s settle passes leave a weight he set alone')
const twin = (kg: number, mine: boolean) => ({ ...LEX, suggested_load_kg: kg, suggested_load: formatLoad(kg, labelModeForEntry(getExerciseEntry(LEX.name)!)), per_set_load: null, ...(mine ? { weight_set_by_user: true } : {}) })
const days = [{ day: 'Monday', focus: 'A', exercises: [twin(was + 10, true)] }, { day: 'Thursday', focus: 'B', exercises: [twin(was, false)] }] as any
settleWeekLoads(days)
check('one weight per prescription does not pull his higher number down to the other day\'s', days[0].exercises[0].suggested_load_kg === was + 10, days[0].exercises[0].suggested_load_kg)
const days2 = [{ day: 'Monday', focus: 'A', exercises: [twin(was + 10, false)] }, { day: 'Thursday', focus: 'B', exercises: [twin(was, false)] }] as any
settleWeekLoads(days2)
check('...while an unmarked one still is (the pass still runs)', days2[0].exercises[0].suggested_load_kg === was, days2[0].exercises[0].suggested_load_kg)

console.log('\n8. The review\'s fixes (28 Nov 2026)')
// Per-set weights follow the set count.
const ramped = MESO.map(w => (w.week_number === W1 ? { ...w, days: w.days.map(d => (d.day === DAY ? { ...d, exercises: d.exercises.map((e, i) => (i === IDX ? { ...e, sets: 3, suggested_load_kg: 20, per_set_load: [1, 2, 3].map(n => ({ set_number: n, load_kg: 20, display: '~20kg' })) } : e)) } : d)) } : w))
const five = changeExerciseDose({ mesocycle: ramped, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: 5, reps: null, scope: 'today' })
check('3 sets with 3 per-set weights, made 5: five weights, never three chips over five boxes', dayOf(five.mesocycle, W1).exercises[IDX].per_set_load?.length === 5, dayOf(five.mesocycle, W1).exercises[IDX].per_set_load?.length)
const two = changeExerciseDose({ mesocycle: ramped, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: 2, reps: null, scope: 'today' })
check('...made 2: two', dayOf(two.mesocycle, W1).exercises[IDX].per_set_load?.length === 2)
// More sets than the day's main lift is said.
const MAIN = dayOf(MESO, W1).exercises[MAIN_IDX]
const mainSays = (n: number) => doseAdvice(EX, n, null, PROFILE, MAIN).some(a => a.startsWith(`That's more sets than ${MAIN.name} gets (${MAIN.sets})`))
check('an accessory given more sets than the day\'s main lift: said, naming it', MAIN_IDX >= 0 && mainSays(MAIN.sets + 1))
check('...as many as it: not said', !mainSays(MAIN.sets))
check('...and changeExerciseDose passes the main lift', changeExerciseDose({ mesocycle: MESO, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: Math.min(10, MAIN.sets + 1), reps: null, scope: 'today' }).advice.some(a => a.startsWith(`That's more sets than ${MAIN.name}`)))
// Pregnant: a sets-only change on a row whose reps sit under 8 (a warm-up drill's 5) is not refused over reps he did not touch.
const prep = MESO.map(w => (w.week_number === W1 ? { ...w, days: w.days.map(d => (d.day === DAY ? { ...d, exercises: d.exercises.map((e, i) => (i === IDX ? { ...e, reps: '5' } : e)) } : d)) } : w))
const pp = changeExerciseDose({ mesocycle: prep, profile: PREGNANT, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: EX.sets + 1, reps: { low: 5, high: 5 }, scope: 'today' })
check('pregnant, sets changed and reps left at the plan\'s 5: allowed', pp.changed, pp.refusal)
check('...the same reps MOVED to 6: refused', !changeExerciseDose({ mesocycle: prep, profile: PREGNANT, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: EX.sets, reps: { low: 6, high: 6 }, scope: 'today' }).changed)
// A later week reordered: the block still reaches the lift where it now sits.
const reordered = MESO.map(w => (w.week_number === blockWeeks[1] ? { ...w, days: w.days.map(d => (d.day === DAY ? { ...d, exercises: [d.exercises[IDX], ...d.exercises.filter((_, i) => i !== IDX)] } : d)) } : w))
const ro = changeExerciseDose({ mesocycle: reordered, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: EX.sets + 1, reps: null, scope: 'permanent' })
const moved = dayOf(ro.mesocycle, blockWeeks[1]).exercises.find(e => e.name === EX.name)!
check('a later week where the lift moved place still takes the block step', moved.sets === dayOf(reordered, blockWeeks[1]).exercises[0].sets + 1, { was: dayOf(reordered, blockWeeks[1]).exercises[0].sets, now: moved.sets })
check('...and the exercise now at its old place is untouched', JSON.stringify(dayOf(ro.mesocycle, blockWeeks[1]).exercises[IDX]) === JSON.stringify(dayOf(reordered, blockWeeks[1]).exercises[IDX]))
// ...and a NEIGHBOUR of the same movement group sitting at its old place is never taken for it.
const group = getExerciseEntry(EX.name)?.substitution_group
const sibling = EXERCISE_DATABASE.find(e => e.substitution_group === group && e.name !== EX.name)
const decoy = MESO.map(w => (w.week_number === blockWeeks[1] ? { ...w, days: w.days.map(d => (d.day === DAY ? { ...d, exercises: [d.exercises[IDX], ...d.exercises.filter((_, i) => i !== IDX)].map((e, i) => (i === IDX ? { ...e, name: sibling?.name ?? e.name } : e)) } : d)) } : w))
const dc = changeExerciseDose({ mesocycle: decoy, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: IDX, sets: EX.sets + 1, reps: null, scope: 'permanent' })
check('a variant of the lift at its old place, the lift itself moved: the LIFT takes the step, not the variant', !!sibling && dayOf(dc.mesocycle, blockWeeks[1]).exercises[0].sets === dayOf(decoy, blockWeeks[1]).exercises[0].sets + 1 && dayOf(dc.mesocycle, blockWeeks[1]).exercises[IDX].sets === dayOf(decoy, blockWeeks[1]).exercises[IDX].sets, { sibling: sibling?.name })
const rw = changeExerciseWeight({ mesocycle: reordered.map(w => ({ ...w, isCalibrationWeek: false })).map(w => (w.week_number === blockWeeks[1] ? { ...w, days: w.days.map(d => (d.day === DAY ? { ...d, exercises: [d.exercises.find(e => e.name === LEX.name)!, ...d.exercises.filter(e => e.name !== LEX.name)] } : d)) } : w)), profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: LIDX, kg: was * 1.2, scope: 'permanent', fromKg: FROMKG, latestDate: TODAY })
check('...and the weight too', rw.changed && (dayOf(rw.mesocycle, blockWeeks[1]).exercises.find(e => e.name === LEX.name)!.suggested_load_kg ?? 0) > (dayOf(MESO, blockWeeks[1]).exercises[LIDX].suggested_load_kg ?? 0))

console.log('\n9. The lead\'s review (28 Nov 2026): dates, ceilings, the number on the card')
const W = (over: Partial<Parameters<typeof changeExerciseWeight>[0]>) => changeExerciseWeight({ mesocycle: MESO_NC, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: LIDX, kg: was + 5, scope: 'today', fromKg: FROMKG, latestDate: TODAY, ...over })
// MUST 1: the from-28-weeks hold is read on the LAST day the change reaches. Due date: 28 weeks on 2027-01-15.
const DUE = { ...PROFILE, health_conditions: ['pregnancy'], due_date: '2027-04-02' } as unknown as UserProfile
check('27 weeks today, "Just today": heavier is allowed', W({ profile: DUE, latestDate: '2027-01-07' }).changed)
const crosses = W({ profile: DUE, scope: 'permanent', latestDate: '2027-01-20' })
check('..."Whole block" reaching past 28 weeks: refused, saying it is for the weeks it reaches', !crosses.changed && /in any week this reaches/.test(crosses.refusal ?? ''), crosses.refusal)
check('...a peeked day past 28 weeks, "Just today": refused', !W({ profile: DUE, latestDate: '2027-01-20' }).changed)
// MUST 2: an exercise the app cannot find is refused, never written unrounded.
const ghost = MESO_NC.map(w => (w.week_number === W1 ? { ...w, days: w.days.map(d => (d.day === DAY ? { ...d, exercises: d.exercises.map((e, i) => (i === LIDX ? { ...e, name: 'Mystery Press 9000' } : e)) } : d)) } : w))
const gr = W({ mesocycle: ghost, kg: 123.4 })
check('an exercise the app cannot find: refused, saying why (fails closed)', !gr.changed && /can't find Mystery Press 9000/.test(gr.refusal ?? ''), gr.refusal)
check('...and the plan is handed back untouched', gr.mesocycle === ghost)
const typed = plannedWeightCeiling('my weird press', PROFILE)
check('a name the app does not know has NO weight that can be planned (the re-review, SHOULD C: no guessed maximum)', !typed.known, typed)
// MUST B: a KNOWN body-weight move that takes added weight (a belt) keeps its own ceiling, never the unknown answer.
const belt = ['Weighted Pull-Ups', 'Weighted Dips', 'Pull-Ups', 'Dips'].find(n => !!getExerciseEntry(n)) ?? ''
const beltC = plannedWeightCeiling(belt, { ...PROFILE, equipment_access: 'bodyweight' } as unknown as UserProfile)
check('a known body-weight move (pull-ups, dips) has its own ceiling, above 10 kg, on a body-weight kit too', !!belt && beltC.known && beltC.kg >= 10, { belt, beltC })
const beltGym = plannedWeightCeiling(belt, PROFILE)
check('...and on a full gym it is that move\'s own, not a leg press\'s', beltGym.known && beltGym.kg < 200, beltGym)
// A STATED LIMIT BINDS: dumbbells up to 20 kg.
const DB = dayOf(MESO_NC, W1).exercises.findIndex(e => /dumbbell/i.test(e.name) && (e.suggested_load_kg ?? 0) > 0)
const LIMITED = { ...PROFILE, max_dumbbell_kg: 20 } as unknown as UserProfile
const dbName = DB >= 0 ? dayOf(MESO_NC, W1).exercises[DB].name : ''
check('a stated dumbbell limit is the ceiling for a dumbbell lift', DB < 0 || plannedWeightCeiling(dbName, LIMITED).kg <= 20, { dbName, c: DB >= 0 ? plannedWeightCeiling(dbName, LIMITED) : null })
check('...a weight over it is refused', DB < 0 || !changeExerciseWeight({ mesocycle: MESO_NC, profile: LIMITED, weekNumber: W1, dayName: DAY, exIndex: DB, kg: 24, scope: 'today', fromKg: 10, latestDate: TODAY }).changed)
check('(the subject: a dumbbell lift is on the day)', DB >= 0)
// SHOULD 4: a corrected (lowered) kit limit brings his own weight down to it, and says so; under it, his stays.
if (DB >= 0) {
  const mine = changeExerciseWeight({ mesocycle: MESO_NC, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: DB, kg: 30, scope: 'today', fromKg: 20, latestDate: TODAY })
  const rp = repriceForCorrectedProfile(mine.mesocycle, PROFILE, { ...PROFILE, max_dumbbell_kg: 20 } as unknown as UserProfile, [W1])
  const after = dayOf(rp.mesocycle, W1).exercises[DB]
  check('a lowered dumbbell limit brings his 30 kg down to it, with the reason', mine.changed && (after.suggested_load_kg ?? 99) <= 20 && /lowered to .* the most your kit now allows/.test(after.load_guidance ?? ''), [after.suggested_load_kg, after.load_guidance])
  const rp2 = repriceForCorrectedProfile(mine.mesocycle, PROFILE, { ...PROFILE, max_dumbbell_kg: 40 } as unknown as UserProfile, [W1])
  check('...a limit above it leaves his number as he set it', dayOf(rp2.mesocycle, W1).exercises[DB].suggested_load_kg === dayOf(mine.mesocycle, W1).exercises[DB].suggested_load_kg)
}
// MUST 3: measured from the number on the card, not the plan's.
const shown = was + 10
const fromShown = W({ kg: shown + 2.5, fromKg: shown })
check('advice measures from the card\'s number (+2.5 on the card\'s number is no jump)', fromShown.changed && !fromShown.advice.some(a => /% more than/.test(a)), fromShown.advice)
// MUST A: later weeks move from the PLAN's number, never the card's. After a break the card shows less than the plan;
// with progression it shows more. Either way the later weeks keep the plan's numbers, and that is said.
for (const [label, card] of [['a break-eased card (shows 10 under the plan)', was - 10], ['a progressed card (shows 10 over the plan)', was + 10]] as const) {
  const b = W({ kg: was, fromKg: card, scope: 'permanent', easedNote: card < was ? 'EASED' : null })
  const later = blockWeeks.slice(1).map(w => dayOf(b.mesocycle, w).exercises[LIDX].suggested_load_kg === dayOf(MESO_NC, w).exercises[LIDX].suggested_load_kg)
  check(`${label}, Whole block: today takes his number, every later week keeps the plan's`, b.changed && dayOf(b.mesocycle, W1).exercises[LIDX].suggested_load_kg === was && later.every(Boolean), { later, today: dayOf(b.mesocycle, W1).exercises[LIDX].suggested_load_kg })
  check('...and that is said', b.advice.some(a => /The weeks after this one stay as your plan has them/.test(a)), b.advice)
}
// A card showing the plan's own number: the block moves by his ratio.
const planCard = W({ kg: was * 1.1, fromKg: was, scope: 'permanent' })
const r2 = blockWeeks.slice(1).map(w => dayOf(planCard.mesocycle, w).exercises[LIDX].suggested_load_kg! / dayOf(MESO_NC, w).exercises[LIDX].suggested_load_kg!)
check('a card showing the plan\'s own number, Whole block: every later week moves by about his ratio (1.1)', r2.every(r => r > 1.02 && r < 1.2), r2)
const eased = W({ kg: was, fromKg: was - 5, easedNote: 'EASED-LINE' })
check('going above a break-eased number keeps the easing sentence', eased.advice.includes('EASED-LINE'))
check('...going lower does not', !W({ kg: was - 7.5, fromKg: was - 5, easedNote: 'EASED-LINE' }).advice.includes('EASED-LINE'))
const CAL = MESO_NC.map(w => (w.week_number === W1 ? { ...w, isCalibrationWeek: true } : w))
const cal = changeExerciseWeight({ mesocycle: CAL, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: LIDX, kg: was + 5, scope: 'permanent', fromKg: FROMKG, latestDate: TODAY })
check('a testing week\'s "Whole block" moves only that week, and says why', cal.changed && blockWeeks.slice(1).every(w => dayOf(cal.mesocycle, w).exercises[LIDX].suggested_load_kg === dayOf(CAL, w).exercises[LIDX].suggested_load_kg) && cal.advice.some(a => /testing week/.test(a)), cal.advice)
// SHOULD 6: a later week keeps the plan's own hold and words; per-set weights are the implement's.
const held = MESO_NC.map(w => (w.week_number === blockWeeks[1] ? { ...w, days: w.days.map(d => (d.day === DAY ? { ...d, exercises: d.exercises.map((e, i) => (i === LIDX ? { ...e, load_hold: 'ceiling' as const, load_guidance: 'PLAN-WORDS' } : e)) } : d)) } : w))
const hb = changeExerciseWeight({ mesocycle: held, profile: PROFILE, weekNumber: W1, dayName: DAY, exIndex: LIDX, kg: was * 1.1, scope: 'permanent', fromKg: FROMKG, latestDate: TODAY })
const later = dayOf(hb.mesocycle, blockWeeks[1]).exercises[LIDX]
check('a later week keeps the plan\'s hold and its words', later.load_hold === 'ceiling' && later.load_guidance === 'PLAN-WORDS', [later.load_hold, later.load_guidance])
// SHOULD 5: his weight is never an anchor for the coherence clamps.
const pressDay = { day: 'Monday', focus: 'Push', exercises: [
  { name: 'Barbell Bench Press', sets: 3, reps: '6-8', rest: '120s', substitution: '', suggested_load_kg: 30, suggested_load: '~30kg', weight_set_by_user: true },
  { name: 'Incline Barbell Bench Press', sets: 3, reps: '8-10', rest: '90s', substitution: '', suggested_load_kg: 40, suggested_load: '~40kg' },
] } as any
const pressDay2 = JSON.parse(JSON.stringify(pressDay)); delete pressDay2.exercises[0].weight_set_by_user
settleWeekLoads([pressDay]); settleWeekLoads([pressDay2])
check('a 30 kg bench he set does not drag the incline down (an unmarked one would, the pass still runs)', pressDay.exercises[1].suggested_load_kg === 40 && pressDay2.exercises[1].suggested_load_kg < 40, [pressDay.exercises[1].suggested_load_kg, pressDay2.exercises[1].suggested_load_kg])

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.error(`${failures} check(s) FAILED.`); process.exit(1) }
console.log('All checks passed.')
