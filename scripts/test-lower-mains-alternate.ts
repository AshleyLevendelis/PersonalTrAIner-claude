// ---------------------------------------------------------------------------
// test:lower-mains-alternate — A WEEK'S LOWER-BODY MAIN LIFTS ALTERNATE SQUAT AND HINGE, ON EVERY SPLIT (the lead's 18 Nov
// rule; the QA walker, 11 Dec 2026: his upper/lower week led Wednesday with a back squat and Friday with a front squat,
// both "Squat & Carry", and hinged only with an RDL accessory). The 9,216-plan grid asks only for the app's own split,
// so an explicit split was never scored: this walks every split he can pick, at every day count, at full gym. Also asks
// the scorer's new rule (lower_mains_not_alternated) on a constructed week, both ways. One exit, at the bottom.
// ---------------------------------------------------------------------------
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { scorePlan } from '../src/lib/quality-score'
import type { UserProfile, MesocycleWeek } from '../src/lib/types'

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${detail === '' ? '' : ` — ${JSON.stringify(detail)}`}`) } }
const quiet = <T>(f: () => T): T => { const l = console.log, w = console.warn; console.log = () => {}; console.warn = () => {}; try { return f() } finally { console.log = l; console.warn = w } }
const ALL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const PICK: Record<number, string[]> = { 2: ['Monday', 'Thursday'], 3: ['Monday', 'Wednesday', 'Friday'], 4: ['Monday', 'Tuesday', 'Thursday', 'Friday'], 5: ['Monday', 'Tuesday', 'Wednesday', 'Friday', 'Saturday'], 6: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] }
const profile = (split: string, n: number, style: string) => ({
  id: 'p1', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy',
  equipment_access: 'full_gym', injuries: [], training_style: style, training_experience: 'intermediate', session_duration_preference: '60-90',
  recovery_capacity: 'moderate', workout_split_preference: split, training_days: ALL.map(day => ({ day, available: PICK[n].includes(day) })),
  dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [], conditioning_preference: 'tolerate',
}) as unknown as UserProfile
const lowerMains = (days: { exercises: { name: string; tier?: string }[] }[]) => days.map(d => d.exercises.find(e => e.tier === 'tier_1_primary'))
  .map(e => (e ? getExerciseEntry(e.name)?.movement_pattern : undefined)).filter(p => p === 'knee_dominant' || p === 'hip_hinge')

console.log('\n1. Every split and day count: two or more lower main lifts are never all one pattern')
const bad: string[] = []
let weeksWithTwo = 0
for (const split of ['ppl', 'upper_lower', 'full_body', 'bro_split', 'ai_recommendation']) for (const n of [2, 3, 4, 5, 6]) for (const style of ['hybrid', 'bodybuilding', 'functional']) {
  const plan = quiet(() => { setRandomSource(seededRngFromKey(`alt|${split}|${n}|${style}`)); try { return generateMesocycle(profile(split, n, style)).find(w => !w.isCalibrationWeek && !w.is_deload)!.days } finally { resetRandomSource() } })
  const mains = lowerMains(plan)
  if (mains.length >= 2) weeksWithTwo++
  if (mains.length >= 2 && new Set(mains).size === 1) bad.push(`${split} ${n}d ${style}: ${plan.map(d => d.focus).join(' / ')}`)
}
check('1a. no week leads every lower day with the same pattern', bad.length === 0, bad)
check('1b. ...and the walk reached weeks with two or more lower main lifts (not vacuous)', weeksWithTwo >= 20, weeksWithTwo)

console.log('\n2. The scorer sees it now (lower_mains_not_alternated)')
const day = (d: string, focus: string, main: string) => ({ day: d, focus, exercises: [{ name: main, sets: 4, reps: '5-8', rest: '180s', tier: 'tier_1_primary', movement_pattern: 'squat' }] })
const week = (mains: [string, string, string][]) => [{ week_number: 1, block_number: 1, week_in_block: 1, is_deload: false, phase_label: 'Hypertrophy', days: mains.map(([d, f, m]) => day(d, f, m)) }] as unknown as MesocycleWeek[]
const rulesOf = (m: MesocycleWeek[]) => Object.values(quiet(() => scorePlan(profile('upper_lower', 4, 'hybrid'), m, 'alt|score', { skipComparisons: true } as never)).dimensions).flatMap(d => d.deductions.map(x => x.rule))
const twoSquats = rulesOf(week([['Monday', 'Push & Press', 'Barbell Bench Press'], ['Tuesday', 'Squat & Carry', 'Barbell Squats'], ['Friday', 'Squat & Carry', 'Front Squat']]))
const alternated = rulesOf(week([['Monday', 'Push & Press', 'Barbell Bench Press'], ['Tuesday', 'Squat & Carry', 'Barbell Squats'], ['Friday', 'Hinge & Legs', 'Deadlifts']]))
check('2a. two squat main lifts and no hinge main lift is flagged; a squat and a deadlift is not', twoSquats.includes('lower_mains_not_alternated') && !alternated.includes('lower_mains_not_alternated'), { twoSquats, alternated })

console.log('\n3. A swap keeps the same movement before the same tier, and the hip machines are not hinges (the QA walker, 11 Dec 2026)')
{
  const { getReplacementCandidates } = await import('../src/lib/mesocycle-edit')
  const { getExerciseEntry: entryOf } = await import('../src/lib/exercise-db')
  const { categorize } = await import('../src/lib/load-prescription')
  const him = { id: 'p1', age: 34, gender: 'male', weight_kg: 82, height_cm: 180, training_experience: 'intermediate', equipment_access: 'full_gym', injuries: [], training_style: 'hybrid', fitness_goal: 'hypertrophy' } as unknown as UserProfile
  const list = getReplacementCandidates('Cable Pull-Through', him, []).map(c => c.exercise.name)
  const at = (n: string) => { const i = list.indexOf(n); return i < 0 ? Infinity : i }
  const hinges = ['Romanian Deadlifts', 'Good Mornings', 'Back Extension Machine', 'Kettlebell Swing (Heavy)']
  const isolations = ['Glute Kickback Machine', 'Multi-Hip Machine', 'Cable Glute Kickback', 'Hip Abduction Machine', 'Hip Adduction Machine']
  check('3a. for a Cable Pull-Through, the RDL, good morning, back extension and swing all rank above every glute kickback, multi-hip or hip machine',
    hinges.every(h => at(h) < Infinity) && hinges.every(h => isolations.every(i => at(h) < at(i))), list.slice(0, 12))
  const add = entryOf('Hip Adduction Machine')!, abd = entryOf('Hip Abduction Machine')!
  check('3b. the hip adduction and abduction machines are tagged isolation_hip, never hip_hinge, and still priced off the same anchor',
    add.movement_pattern === 'isolation_hip' && abd.movement_pattern === 'isolation_hip' && categorize(add) === 'isolation_hamstring' && categorize(abd) === 'isolation_hamstring')
}

console.log('\n4. "Hinge & Legs" is only ever the second lower day, never a stand-in for a day that cannot be built')
{
  // MEASURED 11 Dec 2026: as a fallback it is the richest leg track, so a bodyweight, shoulder-flagged combat week whose
  // planned day could not be built took it beside its Pull & Hinge day: two hinge days, no squat day.
  const { generateAllCombinations, buildProfile, comboKey } = await import('./quality-grid')
  const sample = generateAllCombinations().filter((_, i) => i % 97 === 0)
  const stand: string[] = []
  for (const c of sample) {
    const p = buildProfile(c) as UserProfile
    const meso = quiet(() => { setRandomSource(seededRngFromKey(comboKey(c))); try { return generateMesocycle(p) } finally { resetRandomSource() } })
    const foci = new Set(meso.flatMap(w => w.days.map(d => d.focus)))
    if (foci.has('Hinge & Legs')) stand.push(comboKey(c))
  }
  check(`4a. no plan on the app's own split holds a "Hinge & Legs" day (${sample.length} plans)`, stand.length === 0, stand.slice(0, 4))
  const fixed = buildProfile(generateAllCombinations().find(c => comboKey(c) === 'bodyweight|shoulders|45-60|combat|novice|hypertrophy|moderate|tolerate')!) as UserProfile
  const w2 = quiet(() => { setRandomSource(seededRngFromKey('bodyweight|shoulders|45-60|combat|novice|hypertrophy|moderate|tolerate')); try { return generateMesocycle(fixed) } finally { resetRandomSource() } }).find(w => w.week_number === 2)!
  // (A hypertrophy week's squat day is "Squat & Legs" since the same day: its carry place goes to a press or row.)
  // (Since wave 1 he can press, so the day is a full-body one led by its squat: the property is the squat, not the name.)
  const ledBySquat = (d: { exercises: { name: string }[] }) => {
    const main = d.exercises.map(e => getExerciseEntry(e.name)).find(e => e && ['knee_dominant', 'hip_hinge', 'horizontal_push', 'horizontal_pull', 'vertical_push', 'vertical_pull'].includes(e.movement_pattern))
    return main?.movement_pattern === 'knee_dominant'
  }
  check('4b. the measured combat week keeps a day led by a squat', w2.days.some(ledBySquat) && !w2.days.some(d => d.focus === 'Hinge & Legs'), w2.days.map(d => d.focus))
}

console.log('\n5. A short hypertrophy week feeds chest and back, and a week carries at most once unless the goal wants more (the QA walker, 11 Dec 2026)')
{
  const goalProfile = (split: string, n: number, goal: string, len: string) => ({ ...profile(split, n, 'hybrid'), fitness_goal: goal, session_duration_preference: len }) as unknown as UserProfile
  const firstLoading = (p: UserProfile, key: string) => quiet(() => { setRandomSource(seededRngFromKey(key)); try { return generateMesocycle(p) } finally { resetRandomSource() } })
  const starved: string[] = [], extraCarries: string[] = [], carryDayOnHypertrophy: string[] = [], fatLossTwo: string[] = []
  let functionalKeeps = 0, weeksWalked = 0
  for (const split of ['ppl', 'upper_lower', 'full_body', 'bro_split', 'ai_recommendation']) for (const n of [3, 4, 5, 6]) {
    for (const [goal, len] of [['hypertrophy', '20-30'], ['hypertrophy', '45-60'], ['fat_loss', '30-45'], ['functional', '30-45']] as const) {
      const p = goalProfile(split, n, goal, len)
      const meso = firstLoading(p, `goal|${split}|${n}|${goal}|${len}`)
      weeksWalked++
      const rules = Object.values(quiet(() => scorePlan(p, meso, `goal|${split}|${n}`, { skipComparisons: true } as never)).dimensions).flatMap(d => d.deductions.map(x => x.rule))
      const tag = `${split} ${n}d ${goal} ${len}`
      if (rules.includes('short_hypertrophy_upper_starved')) starved.push(tag)
      if (rules.includes('carries_more_than_goal_needs')) extraCarries.push(tag)
      const foci = meso[0].days.map(d => d.focus)
      if (goal === 'hypertrophy' && foci.includes('Squat & Carry')) carryDayOnHypertrophy.push(tag)
      if (goal === 'fat_loss' && foci.filter(f => f === 'Squat & Carry').length > 1) fatLossTwo.push(tag)
      if (goal === 'functional' && foci.filter(f => f === 'Squat & Carry').length >= 1 && !foci.includes('Squat & Legs')) functionalKeeps++
    }
  }
  check('5a. no short hypertrophy week on any split starves chest or back against legs', starved.length === 0, starved)
  check('5b. no hypertrophy or fat-loss week carries on more than one day', extraCarries.length === 0, extraCarries)
  check('5c. a hypertrophy week holds no "Squat & Carry" day; a fat-loss week holds at most one', carryDayOnHypertrophy.length === 0 && fatLossTwo.length === 0, { carryDayOnHypertrophy, fatLossTwo })
  check('5d. ...while a functional week keeps its carry day (the goal that wants it; not vacuous)', functionalKeeps >= 5 && weeksWalked === 80, { functionalKeeps, weeksWalked })
  // The scorer, on constructed weeks: the QA walker's own (4 chest, 6 back, 15 legs; carries on two days), and its fix.
  const ex = (name: string, sets: number) => ({ name, sets, reps: '8-12', rest: '90s', tier: 'tier_2_secondary' })
  const qaWeek = [{ week_number: 1, block_number: 1, week_in_block: 1, is_deload: false, phase_label: 'Hypertrophy', days: [
    { day: 'Monday', focus: 'Push & Press', exercises: [ex('Barbell Bench Press', 4), ex('Overhead Press', 3)] },
    { day: 'Tuesday', focus: 'Squat & Carry', exercises: [ex('Barbell Squats', 4), ex("Farmer's Walk", 3), ex('Step-Ups', 3)] },
    { day: 'Thursday', focus: 'Upper Pull & Core', exercises: [ex('Pull-Ups', 3), ex('Dumbbell Rows', 3)] },
    { day: 'Friday', focus: 'Squat & Carry', exercises: [ex('Deadlifts', 4), ex('Trap Bar Carry', 3), ex('Leg Extensions', 4)] },
  ] }] as unknown as MesocycleWeek[]
  const fixedWeek = JSON.parse(JSON.stringify(qaWeek)) as MesocycleWeek[]
  fixedWeek[0].days[1].exercises[1] = ex('Incline Dumbbell Press', 3) as never
  fixedWeek[0].days[3].exercises[1] = ex('Chest-Supported Row', 3) as never
  const short = (goal: string) => ({ ...profile('upper_lower', 4, 'hybrid'), fitness_goal: goal, session_duration_preference: '20-30' }) as unknown as UserProfile
  const rulesFor = (p: UserProfile, m: MesocycleWeek[]) => Object.values(quiet(() => scorePlan(p, m, 'goal|score', { skipComparisons: true } as never)).dimensions).flatMap(d => d.deductions.map(x => x.rule))
  const qa = rulesFor(short('hypertrophy'), qaWeek), fixed = rulesFor(short('hypertrophy'), fixedWeek), fn = rulesFor(short('functional'), qaWeek)
  check('5e. the QA walker\'s week is flagged for both (chest and back starved, carries on two days); the fixed week for neither',
    qa.includes('short_hypertrophy_upper_starved') && qa.includes('carries_more_than_goal_needs') &&
    !fixed.includes('short_hypertrophy_upper_starved') && !fixed.includes('carries_more_than_goal_needs'), { qa, fixed })
  check('5f. ...and the same two carry days on a functional week are not a fault', !fn.includes('carries_more_than_goal_needs'), fn)
  // Combat style asks for carries itself (the grid's first run: all 789 flags were combat); the style's choice, not a fault.
  const combat = rulesFor({ ...short('hypertrophy'), training_style: 'combat' } as UserProfile, qaWeek)
  check('5g. ...nor on a combat-style week of two carry days, whose style asks for them (while 5e still flags the same week for a hybrid one)', !combat.includes('carries_more_than_goal_needs') && qa.includes('carries_more_than_goal_needs'), combat)
  // B5 (12 Dec 2026, CSCS): a fighter on a muscle or fat-loss goal carries on two days at most. A third carry day is flagged
  // for combat too. P1 (20 Dec 2026, CSCS): on EVERY goal, conditioning and functional included; a non-combat conditioning
  // week stays exempt (its carries are the goal's, not a style's).
  const threeCarry = JSON.parse(JSON.stringify(qaWeek)) as MesocycleWeek[]
  threeCarry[0].days[0].exercises.push(ex("Farmer's Walk", 3) as never)
  const combat3 = rulesFor({ ...short('hypertrophy'), training_style: 'combat' } as UserProfile, threeCarry)
  const combat3c = rulesFor({ ...short('conditioning'), training_style: 'combat' } as UserProfile, threeCarry)
  const hybrid3c = rulesFor({ ...short('conditioning'), training_style: 'hybrid' } as UserProfile, threeCarry)
  check('5h. a combat week carrying on three days is flagged on hypertrophy AND conditioning; a hybrid conditioning week is not', combat3.includes('carries_more_than_goal_needs') && combat3c.includes('carries_more_than_goal_needs') && !hybrid3c.includes('carries_more_than_goal_needs'), { combat3, combat3c, hybrid3c })
  // GENERATION: every combat week carries on two days at most, whatever the goal (P1); and still carries (the cap is not 0).
  const carryDays = (days: { exercises: { name: string }[] }[]) => days.filter(d => d.exercises.some(e => getExerciseEntry(e.name)?.movement_pattern === 'carry')).length
  const over: string[] = []
  let condMax = 0, walked = 0
  for (const goal of ['hypertrophy', 'fat_loss', 'conditioning']) for (const n of [3, 4, 5, 6]) for (const len of ['30-45', '45-60', '60-90']) for (const split of ['ai_recommendation', 'full_body', 'upper_lower']) {
    const p = { ...profile(split, n, 'combat'), fitness_goal: goal, session_duration_preference: len } as unknown as UserProfile
    const week = quiet(() => { setRandomSource(seededRngFromKey(`carry|${goal}|${n}|${len}|${split}`)); try { return generateMesocycle(p).find(w => !w.isCalibrationWeek && !w.is_deload)! } finally { resetRandomSource() } })
    walked++
    const c = carryDays(week.days)
    if (goal === 'conditioning') condMax = Math.max(condMax, c)
    if (c > 2) over.push(`${goal} ${n}d ${len} ${split}: ${c}`)
  }
  check('5i. a generated combat week carries on two days at most, conditioning included', over.length === 0 && walked === 108, over)
  check('5j. ...and a combat conditioning week still carries (two days, the cap, not none)', condMax === 2, condMax)
  // 3d (the lead's review of batch 1): no goal set reads as the policy reads it (hypertrophy), so the cap still holds.
  let noGoalMax = 0
  for (const n of [4, 5, 6]) {
    const p = { ...profile('ai_recommendation', n, 'combat'), fitness_goal: undefined, session_duration_preference: '60-90' } as unknown as UserProfile
    const week = quiet(() => { setRandomSource(seededRngFromKey(`carry|nogoal|${n}`)); try { return generateMesocycle(p).find(w => !w.isCalibrationWeek && !w.is_deload)! } finally { resetRandomSource() } })
    noGoalMax = Math.max(noGoalMax, carryDays(week.days))
  }
  check('5k. a combat week with no goal set is capped as the policy reads it (hypertrophy): two carry days at most', noGoalMax > 0 && noGoalMax <= 2, noGoalMax)
}

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
