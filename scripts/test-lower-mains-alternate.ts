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
  check('4b. the measured combat week keeps its squat day', w2.days.some(d => d.focus === 'Squat & Carry') && !w2.days.some(d => d.focus === 'Hinge & Legs'), w2.days.map(d => d.focus))
}

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
