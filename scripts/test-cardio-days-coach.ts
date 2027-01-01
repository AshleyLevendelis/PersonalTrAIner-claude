/**
 * CARDIO DAYS BY CHAT, APPLIED (the lead's re-review of item 1, MUST 4, 29 Nov 2026). executeCardioDays runs the
 * rebuild first and writes second; once the count is saved, a week that fails to save leaves a half-saved plan, and the
 * receipt must say exactly that: the count LANDED (so the app's profile follows it and Undo stays offered), the weeks
 * that failed are FAILED, and one line says what that means. A rebuild that fails, or a count that fails to save,
 * writes nothing and lands nothing. Run against a fake store that records what it was asked.
 */
import { setSupabaseClient } from '../src/lib/supabase'
import { executeCardioDays } from '../src/lib/pending-action-executor'
import { generateExercisePlan, generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { untrainedPlanContext } from '../src/lib/plan-adaptations'
import type { UserProfile } from '../src/lib/types'

let failures = 0
let ran = 0
const check = (label: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}

const store = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, String(v)) }, removeItem: (k: string) => { store.delete(k) }, clear: () => store.clear() }, configurable: true })

let profileFails = false
let weekFails: (week: number) => boolean = () => false
let profileWrites: Record<string, unknown>[] = []
let weekWrites: number[] = []
/** Saves of the plan asked for: one request for the whole of it since 28 Dec 2026, so no week can land without the rest. */
let requests = 0
const fake = {
  from: (table: string) => {
    if (table === 'fitness_profiles') {
      return { update: (patch: Record<string, unknown>) => ({ eq: async () => { if (profileFails) return { error: { message: 'down', code: 'XX000' } }; profileWrites.push(patch); return { error: null } } }) }
    }
    if (table === 'mesocycle_weeks') {
      return { upsert: async (rows: { week_number: number } | { week_number: number }[]) => { const all = [rows].flat(); requests++; if (all.some(r => weekFails(r.week_number))) return { error: { message: 'down', code: 'XX000' } }; weekWrites.push(...all.map(r => r.week_number)); return { error: null } } }
    }
    throw new Error(`unexpected table ${table}`)
  },
}
setSupabaseClient(fake as never)

const profile = {
  id: 'p1', age: 30, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'moderate',
  fitness_goal: 'hypertrophy', preferred_time: 'morning', bmr: 1800, tdee: 2500,
  equipment_access: 'full_gym', injuries: [], training_style: 'hybrid', training_experience: 'intermediate',
  session_duration_preference: '60-90', workout_split_preference: 'upper_lower',
  training_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day, i) => ({ day, available: i < 5 })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [],
  coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'love', cardio_days_per_week: 0,
} as unknown as UserProfile
setRandomSource(seededRngFromKey('cardio-days-coach'))
const meso = generateMesocycle(profile, generateExercisePlan(profile).plan)
resetRandomSource()
const CONTEXT = untrainedPlanContext({ planCreatedAt: new Date(2026, 0, 5).toISOString(), today: '2026-01-05', moves: [] })
const FROM = 2
const payload = { cardioDays: 2 as const, fromWeek: FROM, seedKey: 'cardio-days-coach-seed' }
const reset = () => { profileFails = false; weekFails = () => false; profileWrites = []; weekWrites = []; requests = 0 }

async function main() {
  check('there is a plan to rebuild', meso.length >= 4, meso.length)

  console.log('\n1. Everything saves: landed, nothing failed')
  reset()
  const ok = await executeCardioDays(profile, meso, [], payload, CONTEXT)
  check('the count and every week from the start were written', profileWrites.some(p => p.cardio_days_per_week === 2) && weekWrites.length === meso.filter(w => w.week_number >= FROM).length, { profileWrites, weekWrites })
  check('the receipt lands the count and the rebuild, nothing failed', ok.receipt.failed.length === 0 && ok.receipt.landed[0] === 'Cardio days a week: 2' && ok.receipt.landed.length === 2, ok.receipt)

  console.log('\n2. The count fails to save: nothing written, nothing landed')
  reset(); profileFails = true
  const noCount = await executeCardioDays(profile, meso, [], payload, CONTEXT)
  check('no week is written after the count failed', weekWrites.length === 0, weekWrites)
  check('nothing landed, and it says the count did not save', noCount.receipt.landed.length === 0 && noCount.receipt.failed.some(f => /didn't save|aren't switched on/.test(f.error)), noCount.receipt)

  console.log('\n3. The count saves and EVERY week fails: half saved, said as half saved')
  reset(); weekFails = () => true
  const allWeeks = await executeCardioDays(profile, meso, [], payload, CONTEXT)
  check('the count LANDED (so the app shows 2, the count the database holds)', allWeeks.receipt.landed.includes('Cardio days a week: 2'), allWeeks.receipt)
  check('...the rebuilt plan is failed, once', requests === 1 && allWeeks.receipt.failed.filter(f => /^Your rebuilt plan didn't save/.test(f.error)).length === 1, allWeeks.receipt.failed)
  check('...and one line says it is saved but the plan was not rebuilt, and how to get out', allWeeks.receipt.failed.some(f => /saved as 2, but your plan wasn't rebuilt around it/.test(f.error) && /Undo/.test(f.error)), allWeeks.receipt.failed)
  check('...and the plan handed back is the plan before (the screen reads what saved)', allWeeks.mesocycle === meso)

  console.log('\n4. The count saves and ONE week is refused: none of them is written, and it says the same')
  reset(); weekFails = w => w === FROM + 2
  const some = await executeCardioDays(profile, meso, [], payload, CONTEXT)
  check('the count landed and the half-saved line is there', some.receipt.landed.includes('Cardio days a week: 2') && some.receipt.failed.some(f => /your plan wasn't rebuilt around it/.test(f.error)), some.receipt)
  check('...no week was written without the others', requests === 1 && weekWrites.length === 0 && some.mesocycle === meso, weekWrites)

  console.log(`\n${ran} checks ran`)
  if (failures > 0) { console.error(`${failures} FAILED`); process.exit(1) }
  console.log('All cardio-days-coach checks passed.')
}
main().catch(e => { console.error(e); process.exit(1) })
