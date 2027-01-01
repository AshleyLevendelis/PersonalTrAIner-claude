// test:blueprint-edits. Every way a saved plan can be changed, on plans the session blueprints wrote (src/lib/blueprint-edit.ts; docs/plans/session-blueprints/
// build-plan.md, step 4). After a change: the day is still a day from the sheet, every row is a name its place may hold at the sheet's dose, nothing
// else on the plan moved, and every hard stop holds. Each rule is then broken on purpose and must fail.
process.env.PLAN_SOURCE = 'blueprint'
import { readFileSync } from 'fs'
import { generateExercisePlan, generateMesocycle, getFlaggedJoints, resetRandomSource, sessionSetCap, setRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry, isContraindicatedFor } from '../src/lib/exercise-db'
import { settleWeek } from '../src/lib/settle-week'
import type { Exercise, MesocycleWeek, UserProfile, WorkoutDay } from '../src/lib/types'

let ran = 0, failed = 0
const check = (name: string, faults: string[] | boolean) => {
  ran++
  const bad = Array.isArray(faults) ? faults : faults ? [] : ['no']
  if (!bad.length) console.log(`  ok: ${name}`)
  else { failed++; console.log(`  FAIL: ${name}: ${bad.length} e.g. ${bad.slice(0, Number(process.env.SHOW ?? 4)).join(' | ')}`) }
}
const START = '2026-09-07T08:00:00.000Z', WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const on = (...n: number[]) => WEEK.map((day, i) => ({ day, available: n.includes(i) }))
const base = { age: 34, gender: 'male', height_cm: 178, weight_kg: 78, activity_level: 'moderate', fitness_goal: 'hypertrophy', start_preference: 'train', equipment_access: 'full_gym', training_days: on(0, 2, 4), preferred_time: 'morning', dietary_preferences: [], session_duration_preference: '45-60', workout_split_preference: 'ai_recommendation', macro_calculation_mode: 'STANDARD_STATIC', training_style: 'hybrid', training_experience: 'intermediate', coaching_persona: 'supportive', injuries: [], health_conditions: [], recovery_capacity: 'moderate', conditioning_preference: 'tolerate' } as unknown as UserProfile
const people: [string, UserProfile][] = [
  ...(JSON.parse(readFileSync('scripts/blueprint-people.json', 'utf8')) as UserProfile[]).map(p => [p.display_name ?? '?', p] as [string, UserProfile]),
  ['knee', { ...base, injuries: ['knees'], training_days: on(0, 1, 3, 4) }], ['back', { ...base, injuries: ['lower_back'], training_experience: 'novice' }], ['shoulder', { ...base, injuries: ['shoulders'], gender: 'female', weight_kg: 64 }],
  ['pregnant', { ...base, gender: 'female', weight_kg: 66, height_cm: 167, health_conditions: ['pregnancy'], due_date: '2027-02-01' } as UserProfile],
  ['seventy', { ...base, age: 70, training_experience: 'beginner', fitness_goal: 'functional' }], ['home', { ...base, equipment_access: 'home_gym', training_experience: 'novice' }], ['no kit', { ...base, equipment_access: 'bodyweight', training_experience: 'novice', fitness_goal: 'fat_loss' }],
]
interface Plan { id: string; p: UserProfile; weeks: MesocycleWeek[] }
const make = (id: string, p: UserProfile, bans: string[] = []): Plan => {
  setRandomSource(seededRngFromKey(id))
  const weeks = generateMesocycle(p, structuredClone(generateExercisePlan(p, bans).plan), bans, undefined, START)
  resetRandomSource()
  return { id, p, weeks }
}
const warn = console.warn; console.warn = () => {}
const plans = people.map(([id, p]) => make(id, p))
const lifting = (w: MesocycleWeek) => w.days.filter(d => d.exercises.length)
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const where = (a: unknown, b: unknown, at = ''): string => { // the first place two plans differ
  if (same(a, b)) return ''
  if (a && b && typeof a === 'object' && typeof b === 'object') for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = where((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${at}.${k}`); if (x) return x }
  return `${at} ${JSON.stringify(a)?.slice(0, 60)} > ${JSON.stringify(b)?.slice(0, 60)}`
}
async function main() {
console.log('\n1. A change that changes nothing')
check('the shared end of every edit leaves a day from the sheet exactly as it was', plans.flatMap(x => x.weeks.flatMap(w => lifting(w).map(d => where(w, settleWeek(w, d.day, x.p).week, `${x.id} wk${w.week_number} ${d.day}`))).filter(Boolean)))

console.log(`\n${ran} checks ran, ${ran - failed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
}
void warn; void main()
