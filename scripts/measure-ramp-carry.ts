// Builder B7, item 9: after a rebuild from week 5, how many later-block rows of a ramp-priced lift sit above what the ramp
// printed (the ramp proved light) and how many lost a higher ramp price (the ramp proved heavy) on a road not about load.
import { generateExercisePlan, generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { planCalibrationAnchors } from '../src/lib/calibration-anchor'
import { keepAfterRebuild } from '../src/lib/keep-his-lifts'
import { getExerciseId } from '../src/lib/exercise-db'
import type { ExerciseSetLog, MesocycleWeek, UserProfile } from '../src/lib/types'
const days = (names: string[]) => ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map(day => ({ day, available: names.includes(day) }))
const base = { id: undefined, age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', preferred_time: 'evening', bmr: 1800, tdee: 2600, workout_split_preference: 'ai_recommendation', weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate', created_at: '2026-09-07T08:00:00.000Z', equipment_access: 'full_gym', injuries: [], session_duration_preference: '45-60', fitness_goal: 'hypertrophy', training_experience: 'intermediate', training_style: 'bodybuilding', training_days: days(['Monday','Wednesday','Friday']) }
let worse = 0, rows = 0, plans = 0
let lost = 0, heavyRows = 0
for (const seed of ['a','b','c','d','e','f','g','h']) for (const factor of [0.75, 0.9, 1.2, 1.3]) {
  const p = base as unknown as UserProfile
  setRandomSource(seededRngFromKey(seed))
  let m: MesocycleWeek[]; let fresh: MesocycleWeek[]
  try { m = generateMesocycle(p, generateExercisePlan(p, []).plan) } finally { resetRandomSource() }
  setRandomSource(seededRngFromKey(seed + 'x'))
  try { fresh = generateMesocycle(p, generateExercisePlan(p, []).plan) } finally { resetRandomSource() }
  const w1 = m.find(w => w.isCalibrationWeek) ?? m[0]
  const day = w1.days.find(d => d.exercises.some(e => e.calibration_ramp === 'first'))
  if (!day) continue
  const lift = day.exercises.find(e => e.calibration_ramp === 'first')!
  const kg = (lift.suggested_load_kg ?? 40) * factor
  const s = (n: number) => ({ exercise_name: lift.name, exercise_id: getExerciseId(lift.name), weight_kg: kg, reps_completed: 8, rpe: 8, set_number: n, is_warmup: false, date: '2026-09-07' }) as unknown as ExerciseSetLog
  const saved = planCalibrationAnchors(m, p, w1.week_number, day.day, [s(1), s(2), s(3)], { liftEased: () => false, adaptationsKnown: true }).next
  fresh = fresh.map(w => (w.week_number < 5 ? saved.find(x => x.week_number === w.week_number)! : w))
  const ramped = saved.flatMap(w => w.days.flatMap(d => d.exercises.filter(e => e.name === lift.name && e.load_source === 'ramp_estimate').map(e => ({ w: w.week_number, kg: e.suggested_load_kg! }))))
  if (ramped.length === 0) continue
  plans++
  const rebuilt = await keepAfterRebuild(saved, fresh, { liveWeek: 5, exclusions: [], profileFor: () => p, planCreatedAt: p.created_at, loadCarries: true })
  for (const r of ramped) {
    if (r.w < 5) continue
    const now = rebuilt.find(w => w.week_number === r.w)!.days.flatMap(d => d.exercises).filter(e => e.name === lift.name && e.suggested_load_kg != null)
    for (const e of now) {
      if (factor < 1) { rows++; if (e.suggested_load_kg! > r.kg + 0.01) worse++ }
      else if (!saved.find(w => w.week_number === r.w)!.is_deload) { heavyRows++; if (e.suggested_load_kg! < r.kg - 0.01) lost++ }
    }
  }
}
console.log(`plans ${plans}; ramp proved light: ${worse} of ${rows} rows priced ABOVE it; ramp proved heavy: ${lost} of ${heavyRows} loading rows back under it`)
