// ---------------------------------------------------------------------------
// test:first-session-estimate (Builder D1, 21 Dec 2026). His live report: a fresh plan for an 86 kg man who ticked
// Advanced printed Deadlifts "~152.5 kg, 3 x 8-10" with "build up to about 152.5kg ... 2 or 3 left in the tank" as an
// UNVERIFIED first-session target (an implied max of 2.5x body weight). Two rules hold it (CSCS, the builder's):
//   1. the TESTING WEEK's estimate reads a self-reported Advanced as Intermediate (load-prescription.ts pricedLevel);
//      outside it the advanced row stands, and a stated or logged number is never capped;
//   2. the full calibration ramp's target is the testing week's own price (its discount), never the bare estimate; the
//      card's stand-down no longer discounts a second time.
// Every check runs every time; one exit.
// ---------------------------------------------------------------------------
import { generateExercisePlan, generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { prescribeLoad, categorize, impliedMaxKg, pricedLevel, STRENGTH_STANDARDS_1RM_PER_BW, testingWeekFactor } from '../src/lib/load-prescription'
import { withRampStoodDown } from '../src/lib/todays-card-weights'
import { RAMP_NOT_KNOWN_TODAY } from '../src/lib/ramp-today'
import { isImplausible } from '../src/lib/lift-plausibility'
import type { Exercise, UserProfile } from '../src/lib/types'

let ran = 0, failures = 0
function check(label: string, ok: boolean, extra?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — got ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}
const days = (names: string[]) => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => ({ day, available: names.includes(day) }))
// His setup answers, 21 Dec 2026.
const ashley = { id: undefined, age: 37, gender: 'male', height_cm: 178, weight_kg: 86, activity_level: 'lightly_active', preferred_time: 'evening', bmr: 1850, tdee: 2500, workout_split_preference: 'ai_recommendation', weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'love', created_at: '2026-12-21T08:00:00.000Z', equipment_access: 'full_gym', injuries: [], session_duration_preference: '30-45', fitness_goal: 'fat_loss', training_experience: 'advanced', training_style: 'functional', training_days: days(['Monday', 'Tuesday', 'Thursday', 'Friday']) } as unknown as UserProfile
const FAMS = ['deadlift', 'squat', 'bench'] as const
const build = (p: UserProfile, seed: string) => {
  setRandomSource(seededRngFromKey(seed))
  try { return generateMesocycle(p, generateExercisePlan(p, []).plan) } finally { resetRandomSource() }
}
const week1Mains = (p: UserProfile, seed: string) => {
  const m = build(p, seed)
  return m[0].days.flatMap(d => d.exercises).filter(e => {
    const en = getExerciseEntry(e.name)
    return en && e.suggested_load_kg != null && (FAMS as readonly string[]).includes(categorize(en) as string)
  }).map(e => ({ e, fam: categorize(getExerciseEntry(e.name)!) as (typeof FAMS)[number], max: impliedMaxKg(e.suggested_load_kg!, e.reps, e.intensity) ?? Infinity }))
}

console.log('\n1. The level a strength table is read at')
check('Advanced reads as Intermediate; every other level as itself; absent as novice (the tables\' old default)',
  pricedLevel('advanced') === 'intermediate' && pricedLevel('intermediate') === 'intermediate' && pricedLevel('novice') === 'novice'
  && pricedLevel('beginner') === 'beginner' && pricedLevel(undefined) === 'novice' && pricedLevel('') === 'novice')
const dl = getExerciseEntry('Deadlifts')!
const priceAt = (level: string, opts: Record<string, unknown> = {}) => prescribeLoad(dl, { ...ashley, training_experience: level } as UserProfile, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '8-10', sets: 3, ...opts }).starting_weight_kg
const T = { isCalibrationWeek: true }
check('the TESTING WEEK prices Advanced as Intermediate, kg for kg (the deadlift at 8-10), still above a novice',
  priceAt('advanced', T) === priceAt('intermediate', T) && (priceAt('advanced', T) ?? 0) > (priceAt('novice', T) ?? 0), [priceAt('advanced', T), priceAt('intermediate', T), priceAt('novice', T)])
check('outside the testing week the Advanced row stands (the deadlift; his 32 kg swing for an advanced 85 kg man)',
  (priceAt('advanced') ?? 0) > (priceAt('intermediate') ?? Infinity)
  && prescribeLoad(getExerciseEntry('Kettlebell Swing (Heavy)')!, { ...ashley, weight_kg: 85 } as UserProfile, { sets: 3, repRangeLabel: '12-15', targetRpeLabel: 'RPE 7-8' }).starting_weight_kg === 32,
  [priceAt('advanced'), priceAt('intermediate')])
const known = { deadlift: 180 }
check('a number he STATED is never capped: Advanced with a stated deadlift prices above the capped testing-week estimate',
  (priceAt('advanced', { ...T, knownWorkingWeights: known }) ?? 0) > (priceAt('advanced', T) ?? Infinity), [priceAt('advanced', { ...T, knownWorkingWeights: known }), priceAt('advanced', T)])
check('the plausibility check still reads the Advanced row: a stated 200 kg deadlift from an 86 kg man is plausible, 400 kg is not',
  !isImplausible({ ...ashley, known_deadlift_kg: 200 }, 'deadlift') && isImplausible({ ...ashley, known_deadlift_kg: 400 }, 'deadlift') && STRENGTH_STANDARDS_1RM_PER_BW.deadlift.male.advanced === 2.5)

console.log('\n2. His plan: week 1\'s targets, as multiples of his body weight')
const mains = week1Mains(ashley, 'd1|ashley')
check('fixture: week 1 holds a deadlift, a squat and a bench lift, each a full ramp', FAMS.every(f => mains.some(x => x.fam === f && x.e.calibration_ramp === 'first')), mains.map(x => [x.e.name, x.fam, x.e.calibration_ramp]))
const bw = 86
const INTERMEDIATE = { deadlift: 2.0, squat: 1.5, bench: 1.0 }
const atTesting = mains.map(x => ({ n: x.e.name, xbw: +(x.max / bw).toFixed(2), cap: +(INTERMEDIATE[x.fam] * testingWeekFactor(ashley)).toFixed(2) }))
check('no week-1 target implies more than the INTERMEDIATE standard x the testing week\'s 0.85 (literal table: 2.0 / 1.5 / 1.0)',
  atTesting.every(r => r.xbw <= r.cap + 0.03), atTesting)
const dead = mains.find(x => x.fam === 'deadlift')!
check('his deadlift target is about 100 kg (was 152.5 kg), under 1.25x body weight for 8-10', dead.e.suggested_load_kg! <= 105 && dead.e.suggested_load_kg! >= 90 && dead.e.suggested_load_kg! / bw < 1.25, [dead.e.name, dead.e.suggested_load_kg, dead.e.reps])

console.log('\n3. The full ramp is priced at the testing week, at every level that gets one')
for (const level of ['novice', 'intermediate', 'advanced']) {
  const p = { ...ashley, training_experience: level } as UserProfile
  const rows = week1Mains(p, `d1|${level}`).filter(x => x.e.calibration_ramp === 'first')
  const priced = rows.map(x => {
    const en = getExerciseEntry(x.e.name)!
    const disc = prescribeLoad(en, p, { targetRpeLabel: x.e.intensity, repRangeLabel: x.e.reps, sets: x.e.sets, isFirstBlock: true, isCalibrationWeek: true }).starting_weight_kg
    const est = prescribeLoad(en, p, { targetRpeLabel: x.e.intensity, repRangeLabel: x.e.reps, sets: x.e.sets, isFirstBlock: true }).starting_weight_kg
    return { n: x.e.name, kg: x.e.suggested_load_kg, disc, est }
  })
  check(`${level}: every full-ramp target is the testing week's price and under the bare estimate`, priced.length > 0 && priced.every(r => r.kg === r.disc && (r.kg ?? 0) < (r.est ?? 0)), priced)
}

console.log('\n4. The card\'s stand-down does not discount twice')
const first = mains.find(x => x.e.calibration_ramp === 'first')!.e as Exercise
const kept = withRampStoodDown(first, RAMP_NOT_KNOWN_TODAY, ashley)
check('profile read, level known: stood down at the printed (already discounted) weight', kept.calibration_ramp == null && kept.suggested_load_kg === first.suggested_load_kg, [kept.suggested_load_kg, first.suggested_load_kg])
const unread = withRampStoodDown(first, RAMP_NOT_KNOWN_TODAY, undefined)
check('profile not read: comes down to the smallest factor\'s share (0.55 / 0.85), never above the printed weight',
  unread.suggested_load_kg != null && unread.suggested_load_kg < first.suggested_load_kg! && unread.suggested_load_kg <= first.suggested_load_kg! * 0.55 / 0.85 + 2.5, [unread.suggested_load_kg, first.suggested_load_kg])

console.log(`\n${ran - failures}/${ran} checks passed`)
if (failures > 0) process.exit(1)
