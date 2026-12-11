// ---------------------------------------------------------------------------
// A CARRIED LIFT PASSES EVERY HARD STOP GENERATION APPLIES (the lead's ruling, 11 Dec 2026; keep-his-lifts.ts
// `hardStops`). A rebuild that keeps his lifts tries to carry one into each kind of hard stop, on a day built for it
// (deterministic): his day holds lift X in a slot, the fresh day holds Y of the same movement there. Each stop must keep
// X out, and each has a control where X goes back in (so the check binds):
//   1. his never-again list      2. kit he no longer has      3. the injuries list
//   4. a running ease-off        5. pregnancy, lying flat     6. pregnancy, a late block (per block, by date)
//   7. a load ceiling: the carried weight comes in clamped, never over it
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { keepHisLifts, profileForWeeks, hardStops } from '../src/lib/keep-his-lifts'
import { isMainLiftSlot } from '../src/lib/mesocycle-edit'
import { isMovementPrepRow } from '../src/lib/session-duration'
import { getExerciseEntry } from '../src/lib/exercise-db'
import type { PlanEditContext } from '../src/lib/plan-adaptations'
import type { Exercise, MesocycleWeek, UserProfile } from '../src/lib/types'

let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}
const quiet = console.log, loud = console.warn, err = console.error
async function silently<T>(fn: () => T | Promise<T>): Promise<T> { console.log = () => {}; console.warn = () => {}; console.error = () => {}; try { return await fn() } finally { console.log = quiet; console.warn = loud; console.error = err } }

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const sam = {
  id: 'p-stops', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy',
  preferred_time: 'evening', bmr: 1800, tdee: 2600, equipment_access: 'full_gym', injuries: [],
  training_style: 'bodybuilding', training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'ai_recommendation', skip_calibration_week: true,
  training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Thursday', 'Friday'].includes(d) })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC',
  coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile
const CREATED = new Date(2026, 10, 16, 0, 0, 0).toISOString()
const TODAY = '2026-11-23'
const LIVE = 2

async function main() {
  setRandomSource(seededRngFromKey('carry-hard-stops'))
  const plan: MesocycleWeek[] = await silently(() => generateMesocycle(sam))
  resetRandomSource()
  const base = plan.find(w => w.week_number === LIVE)!
  const day = base.days.find(d => d.exercises.some(e => !isMovementPrepRow(e) && !isMainLiftSlot(e)))!
  const at = day.exercises.findIndex(e => !isMovementPrepRow(e) && !isMainLiftSlot(e))
  const template = day.exercises[at]
  const slotOf = (name: string, kg: number | null = null): Exercise => ({ ...template, name, ...(kg != null ? { suggested_load_kg: kg } : {}), equipment: getExerciseEntry(name)?.equipment ?? template.equipment } as Exercise)
  // A DAY OF ONE EXERCISE, so nothing else on it can stand in or clash: the slot is X on his day and Y on the fresh one.
  const weekWith = (e: Exercise): MesocycleWeek => ({ ...base, days: base.days.map(d => (d.day === day.day ? { ...d, exercises: [e] } : d)) })

  /** X is his; Y is what the fresh plan put in the slot. What lands there, carried against `who` (and its options). */
  const carry = async (x: Exercise, y: Exercise, who: UserProfile, extra: { exclusions?: string[]; profileFor?: (n: number) => UserProfile } = {}) => {
    const out = await silently(() => keepHisLifts([weekWith(x)], [weekWith(y)], (_w, n) => n === day.day, {
      liveWeek: LIVE, exclusions: extra.exclusions ?? [], profileFor: extra.profileFor ?? (() => who), planCreatedAt: CREATED,
    }))
    return out.weeks[0].days.find(d => d.day === day.day)!.exercises[0]
  }
  const lands = async (x: string, y: string, who: UserProfile, extra: Parameters<typeof carry>[3] = {}) => (await carry(slotOf(x), slotOf(y), who, extra)).name

  console.log('\n1. His never-again list')
  check('control: with no ban his Leg Press goes back in', await lands('Leg Press', 'Goblet Squats', sam) === 'Leg Press')
  check('banned: it stays out', await lands('Leg Press', 'Goblet Squats', sam, { exclusions: ['Leg Press'] }) === 'Goblet Squats')

  console.log('\n2. Kit he no longer has')
  const home = { ...sam, equipment_access: 'minimalist' } as UserProfile
  check('control: at the gym his Barbell Bench Press goes back in', await lands('Barbell Bench Press', 'Dumbbell Bench Press', sam) === 'Barbell Bench Press')
  check('a minimal kit (no bar): it stays out', await lands('Barbell Bench Press', 'Dumbbell Bench Press', home) === 'Dumbbell Bench Press')

  console.log('\n3. The injuries list')
  const knees = { ...sam, injuries: ['knees'] } as UserProfile
  check('control: healthy, his Walking Lunges go back in', await lands('Walking Lunges', 'Leg Press', sam) === 'Walking Lunges')
  check('knees on the list: they stay out', await lands('Walking Lunges', 'Leg Press', knees) === 'Leg Press')

  console.log('\n4. A running ease-off (not on the list, eased off for a few days)')
  const ctx = (until: string | null): PlanEditContext => ({
    isProtected: () => false, calendar: { planCreatedAt: CREATED, today: TODAY, moves: [] },
    constraints: until ? { temporaryInjuries: ['knees'], temporaryEquipment: null } : { temporaryInjuries: [], temporaryEquipment: null }, constrainedUntil: until,
  })
  const easing = profileForWeeks(sam, ctx('2026-11-29'), [base], CREATED, TODAY)
  const over = profileForWeeks(sam, ctx(null), [base], CREATED, TODAY)
  check('control: no ease-off, his Walking Lunges go back in', await lands('Walking Lunges', 'Leg Press', sam, { profileFor: over }) === 'Walking Lunges')
  check('a knee ease-off running this week: they stay out', await lands('Walking Lunges', 'Leg Press', sam, { profileFor: easing }) === 'Leg Press')

  console.log('\n5. Pregnant, lying flat (every stage)')
  const early = { ...sam, gender: 'female', health_conditions: ['pregnancy'], due_date: '2027-09-30' } as UserProfile
  check('control: not pregnant, his Barbell Bench Press goes back in', await lands('Barbell Bench Press', 'Incline Dumbbell Press', sam) === 'Barbell Bench Press')
  check('pregnant: it stays out', await lands('Barbell Bench Press', 'Incline Dumbbell Press', early) === 'Incline Dumbbell Press')

  console.log('\n6. Pregnant, a late block (per block, by date)')
  const late = { ...early, due_date: '2027-02-01' } as UserProfile
  check('control: early in pregnancy his Walking Lunges go back in', await lands('Walking Lunges', 'Leg Press', early) === 'Walking Lunges')
  check('30 weeks: they stay out', await lands('Walking Lunges', 'Leg Press', late) === 'Leg Press')

  console.log('\n7. A load ceiling: the weight he earned comes in clamped')
  const capped = { ...sam, equipment_access: 'home_gym', max_dumbbell_kg: 12 } as UserProfile
  const free = await carry(slotOf('Incline Dumbbell Press', 18), slotOf('Dumbbell Bench Press', 8), sam)
  const clamped = await carry(slotOf('Incline Dumbbell Press', 18), slotOf('Dumbbell Bench Press', 8), capped)
  check('control: no ceiling, his 18 kg comes with the lift', free.name === 'Incline Dumbbell Press' && (free.suggested_load_kg ?? 0) >= 18, free.suggested_load_kg)
  check('dumbbells to 12 kg: the lift comes in at 12 kg or less', clamped.name === 'Incline Dumbbell Press' && (clamped.suggested_load_kg ?? 99) <= 12, { name: clamped.name, kg: clamped.suggested_load_kg })

  console.log('\n8. One function')
  const stops = hardStops([base], { exclusions: ['Leg Press'], planCreatedAt: CREATED })
  check('hardStops answers each kind the same as the carry did', !stops(sam, LIVE, 'Leg Press') && !stops(home, LIVE, 'Barbell Bench Press') && !stops(knees, LIVE, 'Walking Lunges') && !stops(early, LIVE, 'Barbell Bench Press') && !stops(late, LIVE, 'Walking Lunges') && stops(sam, LIVE, 'Walking Lunges'))
}

main().then(() => {
  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.error(`${failures} check(s) failed.`); process.exit(1) }
  console.log('A carried lift passes every hard stop generation applies.\n')
}, e => { console.error(e); console.log(`\n${ran} checks ran.`); process.exit(1) })
