// ---------------------------------------------------------------------------
// test:warmup-swap-balance — A WARM-UP DRILL SWAP MOVES NO WORKING SET (the AI testers' report, 4 Dec 2026, S2 #5).
// Swapping Scapular Push-Ups for Band Dislocates offered "I'll also add a set of neutral-grip dumbbell press on Monday to
// keep your week balanced", and Arm Circles for Wall Slides warned "12 chest sets to 19 back". A warm-up drill is not a
// chest, back, push or pull set (every volume figure leaves it out), so:
//   1. the edit's balance sentences count working sets only;
//   2. a drill swapped for a drill, for the whole block, does not run the week-balance pass (as a just-today swap does
//      not): no other day changes.
// Every check runs every time.
// ---------------------------------------------------------------------------
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { swapExerciseInMesocycle } from '../src/lib/mesocycle-edit'
import { describeEditImpact, weekBalance, weekMuscleBalance } from '../src/lib/session-balance-cost'
import { isMovementPrepRow } from '../src/lib/session-duration'
import { getExerciseEntry, EXERCISE_DATABASE } from '../src/lib/exercise-db'
import type { MesocycleWeek, UserProfile, Exercise } from '../src/lib/types'
import { readFileSync } from 'fs'

let failures = 0, ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => { ran++; if (ok) console.log(`  ok: ${label}`); else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra)}` : ''}`) } }

const PROFILE = {
  age: 30, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'moderate', fitness_goal: 'hypertrophy', bmr: 1800, tdee: 2500,
  equipment_access: 'full_gym', injuries: [], training_style: 'hybrid', training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'ai_recommendation',
  training_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => ({ day, available: ['Monday', 'Tuesday', 'Thursday', 'Friday'].includes(day) })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [], macro_calculation_mode: 'STANDARD_STATIC',
  coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile
setRandomSource(seededRngFromKey('warmup-swap-balance')); const MESO = generateMesocycle(PROFILE); resetRandomSource()
const WEEK = 1
const week = (m: MesocycleWeek[]) => m.find(w => w.week_number === WEEK)!

async function main() {
  console.log('\n1. The balance sentences count working sets, never a warm-up drill')
  const w = week(MESO)
  const day = w.days.find(d => d.exercises.some(isMovementPrepRow))
  const at = day ? day.exercises.findIndex(isMovementPrepRow) : -1
  check('fixture: a training day opens with a warm-up drill', !!day && at >= 0, day?.exercises.map(e => e.name))
  // The drill as a huge push-patterned, chest row: counted, it would tip both balances.
  const forge = (ex: Exercise, pattern: string, name: string): Exercise => ({ ...ex, name, sets: 30, movement_pattern: pattern as Exercise['movement_pattern'] })
  const withDrill = (pattern: string, name: string): MesocycleWeek => ({ ...w, days: w.days.map(d => d !== day ? d : { ...d, exercises: d.exercises.map((e, i) => i === at ? forge(e, pattern, name) : e) }) })
  const pushDrill = withDrill('push', 'Band Dislocates'), pullDrill = withDrill('pull', 'Wall Slides')
  check('harness: both are warm-up drills in the catalogue, one counted to chest and one to back', getExerciseEntry('Band Dislocates')?.mechanics_tier === 'primer' && getExerciseEntry('Wall Slides')?.mechanics_tier === 'primer')
  check('push:pull leaves the drill out', weekBalance(pushDrill).pushSets === weekBalance(pullDrill).pushSets && weekBalance(pushDrill).pullSets === weekBalance(pullDrill).pullSets, [weekBalance(pushDrill), weekBalance(pullDrill)])
  check('chest:back leaves it out', JSON.stringify(weekMuscleBalance(pushDrill)) === JSON.stringify(weekMuscleBalance(pullDrill)), [weekMuscleBalance(pushDrill), weekMuscleBalance(pullDrill)])
  const impact = describeEditImpact(pushDrill, pullDrill, day?.day ?? '')
  check('a drill-for-drill change says nothing about the week\'s balance', impact.cost === null && impact.balancing === null, impact)

  console.log('\n2. A drill swapped for a drill, for the whole block, changes no other day')
  // A real plan where it bit (found by putting every drill swap of 108 plans through the shared tail): a home-gym
  // bodybuilding intermediate's Tuesday drill swapped for Wall Slides, at its own 2 sets, nothing forged.
  const P2 = { ...PROFILE, fitness_goal: 'hypertrophy', training_style: 'bodybuilding', training_experience: 'intermediate', equipment_access: 'home_gym' } as UserProfile
  setRandomSource(seededRngFromKey('hypertrophy-bodybuilding-intermediate-home_gym')); const M2 = generateMesocycle(P2); resetRandomSource()
  const tue = week(M2).days.find(d => d.day === 'Tuesday')
  const at2 = tue ? tue.exercises.findIndex(isMovementPrepRow) : -1
  check('fixture: Tuesday opens with a warm-up drill that is not Wall Slides', at2 >= 0 && tue!.exercises[at2].name !== 'Wall Slides', tue?.exercises.map(e => e.name))
  const incoming = EXERCISE_DATABASE.find(e => e.name === 'Wall Slides')!
  const after = await swapExerciseInMesocycle({ mesocycle: M2, profile: P2, currentWeekNumber: WEEK, dayName: 'Tuesday', exIndex: at2, newExercise: incoming, scope: 'permanent' })
  const otherSets = (w0: MesocycleWeek) => w0.days.filter(d => d.day !== 'Tuesday').map(d => d.exercises.map(e => `${e.name}:${e.sets}`).join(','))
  check('the drill was swapped', week(after).days.find(d => d.day === 'Tuesday')?.exercises[at2]?.name === 'Wall Slides', week(after).days.find(d => d.day === 'Tuesday')?.exercises.map(e => e.name))
  check('no other day gained or lost a set, in any week the swap reached', after.every(w0 => JSON.stringify(otherSets(w0)) === JSON.stringify(otherSets(M2.find(x => x.week_number === w0.week_number)!))))
  // The swap runs the week-balance pass (a whole-block swap always does); what keeps the other days is that the pass, like
  // the sentence, counts no drill (exercise-plan.ts enforceWeeklyPatternBalance). On this plan, before 4 Dec 2026, the
  // pass counted Wall Slides as back sets and moved other days.
  const src = readFileSync('src/lib/mesocycle-edit.ts', 'utf8')
  check('the swap does not skip the pass for drills (the pass itself leaves them out)', !/prepForPrep/.test(src) && /weekBalance: scope !== 'today' \}/.test(src))
  const plan = readFileSync('src/lib/exercise-plan.ts', 'utf8')
  check('both of the pass\'s counts leave the drills out', /function patternSetTotal[\s\S]{0,260}if \(isDrill\(ex\)\) continue/.test(plan) && /function muscleSetTotal\(group: MuscleGroup\)[\s\S]{0,200}if \(isDrill\(ex\)\) continue/.test(plan))

  console.log(`\n${ran} checks ran`)
  if (failures > 0) { console.error(`${failures} check(s) FAILED`); process.exit(1) }
  console.log('A warm-up drill swap moves no working set and says nothing about the week\'s balance.')
}
main()
