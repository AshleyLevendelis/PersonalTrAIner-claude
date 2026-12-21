/**
 * measure:first-session-targets (Builder D1, 21 Dec 2026): the testing week's printed targets for the squat, bench and
 * deadlift families, as a multiple of body weight, by level, sex and body weight, through generateMesocycle. Seeded.
 * It MEASURES; it changes nothing. Prints the weight, the implied max (Epley at the range's top with the reserve), and x BW.
 */
import { generateExercisePlan, generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { categorize, impliedMaxKg } from '../src/lib/load-prescription'
import type { UserProfile } from '../src/lib/types'

const days = (names: string[]) => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => ({ day, available: names.includes(day) }))
// Ashley's live profile, 21 Dec 2026.
const base = { id: undefined, age: 37, gender: 'male', height_cm: 178, weight_kg: 86, activity_level: 'lightly_active', preferred_time: 'evening', bmr: 1850, tdee: 2500, workout_split_preference: 'ai_recommendation', weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'love', created_at: '2026-12-21T08:00:00.000Z', equipment_access: 'full_gym', injuries: [], session_duration_preference: '30-45', fitness_goal: 'fat_loss', training_experience: 'advanced', training_style: 'functional', training_days: days(['Monday', 'Tuesday', 'Thursday', 'Friday']) }
const FAMILIES = ['deadlift', 'squat', 'bench'] as const

export function week1Targets(over: Record<string, unknown>) {
  const p = { ...base, ...over } as unknown as UserProfile
  setRandomSource(seededRngFromKey(`d1|${JSON.stringify(over)}`))
  let m
  try { m = generateMesocycle(p, generateExercisePlan(p, []).plan) } finally { resetRandomSource() }
  const out: Record<string, { name: string; kg: number; reps: string; ramp?: string; xbw: number; e1xbw: number }> = {}
  for (const d of m[0].days) for (const ex of d.exercises) {
    const entry = getExerciseEntry(ex.name); if (!entry || ex.suggested_load_kg == null) continue
    const fam = categorize(entry) as string
    if (!(FAMILIES as readonly string[]).includes(fam)) continue
    const kg = ex.suggested_load_kg
    const e1 = impliedMaxKg(kg, ex.reps, ex.intensity) ?? 0
    const bw = Number(p.weight_kg)
    if (!out[fam] || kg > out[fam].kg) out[fam] = { name: ex.name, kg, reps: ex.reps, ramp: ex.calibration_ramp, xbw: kg / bw, e1xbw: e1 / bw }
  }
  return out
}

const quiet = console.warn; void quiet
const isMain = process.argv[1]?.includes('measure-first-session-targets')
if (isMain) {
  console.log('| sex | kg | level | lift | exercise | ramp | target | x BW | implied max x BW |')
  console.log('|---|---|---|---|---|---|---|---|---|')
  for (const gender of ['male', 'female']) for (const weight_kg of gender === 'male' ? [70, 86, 110, 130] : [55, 68, 90]) for (const training_experience of ['beginner', 'novice', 'intermediate', 'advanced']) {
    const t = week1Targets({ gender, weight_kg, training_experience })
    for (const f of FAMILIES) {
      const r = t[f]
      console.log(r ? `| ${gender} | ${weight_kg} | ${training_experience} | ${f} | ${r.name} | ${r.ramp ?? '-'} | ${r.kg} x ${r.reps} | ${r.xbw.toFixed(2)} | ${r.e1xbw.toFixed(2)} |` : `| ${gender} | ${weight_kg} | ${training_experience} | ${f} | (none in week 1) | | | | |`)
    }
  }
}
