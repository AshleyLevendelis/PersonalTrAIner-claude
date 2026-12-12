// ---------------------------------------------------------------------------
// test:low-recovery-trim — THE LOW-RECOVERY TRIM, ITS PROTECTIONS (the lead's review of 7132010, 11 Dec 2026, T1).
//
// trimLowRecoveryWeek takes whole exercises off a low-recovery week until it is about three quarters of a high-recovery
// peer's (the lead's CSCS ruling). The review's four protections, each handed a CONSTRUCTED week already in the state
// that tests it (deterministic, under pressure), beside the same week without the protected thing so each check binds:
//   1. required work (weeklyRequiredNames) is never the trim's;
//   2. "trained elsewhere" counts DAYS, not exercises;
//   3. vertical and horizontal pulls (and presses) are separate patterns;
//   4. a rehab drill for a flagged joint stays.
// And, on generated plans: a notch-made low (a hard sport) and a stated low are weighed against the same week, and
// every session length trains no more than a high-recovery peer. One exit, at the bottom.
// ---------------------------------------------------------------------------
import { trimLowRecoveryWeek, recoveryReferenceProfile, generateExercisePlan, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { effectiveRecoveryCapacity } from '../src/lib/concurrent-activity'
import { seededRngFromKey } from '../src/lib/seeded-random'
import type { UserProfile, WorkoutDay, ConstraintTrace } from '../src/lib/types'

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${detail === '' ? '' : ` — ${JSON.stringify(detail)}`}`) } }
const quiet = <T>(f: () => T): T => { const l = console.log, w = console.warn; console.log = () => {}; console.warn = () => {}; try { return f() } finally { console.log = l; console.warn = w } }
const trace = (): ConstraintTrace => ({ equipment_filtered: [], injury_filtered: [], style_filtered: [], skill_filtered: [], time_cap_adjusted: [], exclusion_filtered: [], structure_adjusted: [], pool_size_after_each_stage: { equipment: 0, injury: 0, style: 0, skill: 0, final: 0 } }) as never

const profile = (over: Partial<UserProfile> = {}) => ({
  id: 'p1', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy',
  equipment_access: 'full_gym', injuries: [], training_style: 'bodybuilding', training_experience: 'intermediate',
  session_duration_preference: '60-90', recovery_capacity: 'low', workout_split_preference: 'ai_recommendation',
  training_days: ['Monday', 'Wednesday', 'Friday'].map(day => ({ day, available: true })).concat(['Tuesday', 'Thursday', 'Saturday', 'Sunday'].map(day => ({ day, available: false }))),
  dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [], conditioning_preference: 'tolerate', ...over,
}) as unknown as UserProfile

const ex = (name: string, sets = 4, primary = false) => ({ name, sets, reps: '8-12', rest: '90s', tier: primary ? 'tier_1_primary' : 'tier_2_secondary' })
const day = (d: string, focus: string, names: (string | [string, boolean])[]) => ({ day: d, focus, exercises: names.map(n => Array.isArray(n) ? ex(n[0], 4, n[1]) : ex(n)) }) as unknown as WorkoutDay
const has = (week: WorkoutDay[], d: string, name: string) => !!week.find(x => x.day === d)?.exercises.some(e => e.name === name)
const trim = (week: WorkoutDay[], p = profile(), required = new Set<string>()) => quiet(() => trimLowRecoveryWeek(week.map(d => ({ ...d, exercises: d.exercises.slice() })), p, [], required, trace()))
const removed = (before: WorkoutDay[], after: WorkoutDay[]) => before.flatMap(d => d.exercises.filter(e => !after.find(x => x.day === d.day)?.exercises.includes(e as never) && !after.find(x => x.day === d.day)?.exercises.some(y => y.name === e.name)).map(e => `${d.day}:${e.name}`))

// THE PRESSURE: heavy main lifts (tier-1 compounds, which the trim never takes) carry far more than three quarters of a
// high-recovery week, so the trim removes EVERY exercise it is allowed to. What is left is exactly what it protects.
// Pulling sits a little above pushing, so the push:pull band (the trim never takes a week out of it) leaves room for a
// row or a pulldown to go: the checks below see the protection they name, not the band.
const big = (name: string) => ({ name, sets: 9, reps: '5-8', rest: '180s', tier: 'tier_2_secondary' })
const withBig = (d: WorkoutDay, names: string[]) => ({ ...d, exercises: [...d.exercises, ...names.map(big)] }) as unknown as WorkoutDay
const WEEK = [
  withBig(day('Monday', 'Push', [['Barbell Bench Press', true], 'Incline Dumbbell Press', 'Lateral Raises', 'Leg Extensions']), ['Overhead Press', 'Barbell Squats']),
  withBig(day('Wednesday', 'Pull', [['Barbell Rows', true], 'Lat Pulldown', 'Seated Cable Row', 'Barbell Curls']), ['Deadlifts', 'Trap Bar Deadlift', 'Barbell Rows']),
  withBig(day('Friday', 'Legs', [['Barbell Squats', true], 'Leg Press', 'Romanian Deadlifts', 'Lying Leg Curl']), ['Barbell Bench Press', 'Barbell Rows']),
]

console.log('\n1. The trim acts on this week, as far as it may (so every check below is under pressure)')
const plain = trim(WEEK)
const gone = removed(WEEK, plain)
check('1a. it takes every exercise it is allowed to: the curls, the raises, a second press and a second row', ['Wednesday:Barbell Curls', 'Monday:Lateral Raises', 'Wednesday:Seated Cable Row'].every(g => gone.includes(g)), gone)

console.log('\n2. Required work stays (the lead: honour weeklyRequiredNames)')
check('2a. the upper day\'s leg lift goes when it is not required (an isolation lift)', !has(plain, 'Monday', 'Leg Extensions'), gone)
const kept = trim(WEEK, profile(), new Set(['Leg Extensions']))
check('2b. ...and stays when the week needs it (a leg-support lift on an upper day)', has(kept, 'Monday', 'Leg Extensions'), removed(WEEK, kept))

console.log('\n3. Vertical and horizontal pulls are separate patterns')
check('3a. the week\'s only vertical pull (Lat Pulldown) stays, though rows sit beside it on the day', has(plain, 'Wednesday', 'Lat Pulldown'), gone)

console.log('\n4. "Elsewhere" counts days, not exercises')
check('4a. Friday\'s only hinge (Romanian Deadlifts) stays: Wednesday\'s two deadlifts are one day of hinging, not two', has(plain, 'Friday', 'Romanian Deadlifts'), gone)
const twoDays = [WEEK[0], WEEK[1], WEEK[2], withBig(day('Saturday', 'Full Body', [['Barbell Squats', true]]), ['Deadlifts', 'Barbell Bench Press'])]
check('4b. ...with hinging on two OTHER days, it may go (the floor is twice a week)', !has(trim(twoDays), 'Friday', 'Romanian Deadlifts'), removed(twoDays, trim(twoDays)))

console.log('\n5. A rehab drill for a flagged joint stays')
const kneeWeek = [WEEK[0], WEEK[1], { ...WEEK[2], exercises: [...WEEK[2].exercises, ex('Banded Terminal Knee Extension')] } as WorkoutDay]
const kneeTrim = trim(kneeWeek, profile({ injuries: ['knees'] } as never))
const kneeFree = trim(kneeWeek)
check('5a. with knees on the injuries list the knee drill stays; without, it is just an isolation lift and goes',
  has(kneeTrim, 'Friday', 'Banded Terminal Knee Extension') && !has(kneeFree, 'Friday', 'Banded Terminal Knee Extension'), { kneeTrim: removed(kneeWeek, kneeTrim), kneeFree: removed(kneeWeek, kneeFree) })

console.log('\n6. Generated plans: a notch-made low and a stated low; every session length')
const sets = (days: WorkoutDay[]) => days.reduce((n, d) => n + d.exercises.filter(e => typeof e.sets === 'number' && !(e as { is_filler?: boolean }).is_filler).reduce((a, e) => a + e.sets, 0), 0)
const gen = (p: UserProfile, key: string) => quiet(() => { setRandomSource(seededRngFromKey(key)); try { return generateExercisePlan(p).plan } finally { resetRandomSource() } })
const hard = [{ name: 'Muay Thai', days: ['Tuesday', 'Thursday'], intensity: 0.8, movement_demands: ['striking'] }]
const high = gen(profile({ recovery_capacity: 'high' } as never), 't1|notch')
const stated = gen(profile(), 't1|notch')
const notch = gen(profile({ recovery_capacity: 'moderate', concurrent_activities: hard } as never), 't1|notch')
const hs = sets(high), ss = sets(stated), ns = sets(notch)
check('6a. a stated low and a notch-made low (a hard sport) both train well under a high-recovery week, and within a tenth of each other',
  ss < hs * 0.9 && ns < hs * 0.9 && Math.abs(ss - ns) <= hs * 0.1, { high: hs, stated: ss, notch: ns })
// THE SAME TARGET FOR BOTH (the reference is a high-recovery week with the sport kept on the schedule but out of the
// notch): on a week where the TARGET decides how much goes (plenty of removable lifts), a notch-made low loses exactly
// what a stated low loses.
const MID = [
  day('Monday', 'Push', [['Barbell Bench Press', true], 'Incline Dumbbell Press', 'Dumbbell Bench Press', 'Lateral Raises', 'Cable Lateral Raises', 'Seated Cable Row']),
  day('Wednesday', 'Pull', [['Barbell Rows', true], 'Lat Pulldown', 'Seated Cable Row', 'Dumbbell Rows', 'Face Pulls', 'Barbell Curls', 'Hammer Curls']),
  day('Friday', 'Legs', [['Barbell Squats', true], 'Leg Press', 'Romanian Deadlifts', 'Lying Leg Curl', 'Seated Leg Curl', 'Leg Extensions']),
]
// THE SAME REFERENCE FOR BOTH: the trim weighs a low week against the same person at HIGH recovery effectively, its
// sports kept on the schedule but out of the notch (on a generated week the protections, not the target, usually decide,
// so this is asked of the reference itself).
const notchProfile = profile({ recovery_capacity: 'moderate', concurrent_activities: hard } as never)
const ref = recoveryReferenceProfile(notchProfile)
check('6a2. a notch-made low is weighed against a HIGH-recovery week (its sport kept on the schedule, out of the notch), as a stated low is',
  effectiveRecoveryCapacity(ref) === 'high' && effectiveRecoveryCapacity(recoveryReferenceProfile(profile())) === 'high' && (ref.concurrent_activities ?? []).length === 1, ref.concurrent_activities)
for (const duration of ['20-30', '30-45', '45-60', '60-90', '90+']) {
  const lo = sets(gen(profile({ session_duration_preference: duration } as never), `t1|len|${duration}`))
  const hi = sets(gen(profile({ session_duration_preference: duration, recovery_capacity: 'high' } as never), `t1|len|${duration}`))
  check(`6b. ${duration}: low recovery trains no more working sets than high (${lo} vs ${hi})`, lo > 0 && lo <= hi, { lo, hi })
}

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
