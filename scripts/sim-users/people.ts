// ---------------------------------------------------------------------------
// THE SIMULATED PEOPLE (sim:users). A seeded population: person i is the same person on every run, on every machine,
// so a finding is reproduced by its seed and id alone (`npm run sim:users -- --only 1234`).
//
// It chooses INPUTS only (CLAUDE.md, "a fixture may choose the INPUT but must never assemble the OUTPUT"): what a person
// would answer in setup, how strong they truly are, and how they behave in the gym. Every number the app shows them is
// the app's own.
// ---------------------------------------------------------------------------
import { seededRngFromKey } from '../../src/lib/seeded-random'
import type { UserProfile } from '../../src/lib/types'

export const SIM_START = '2027-01-04' // a Monday: week 1 is a whole Monday-to-Sunday week, no snapping to reason about
export const ALL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
const DAY_SETS: Record<number, string[]> = {
  2: ['Monday', 'Thursday'], 3: ['Monday', 'Wednesday', 'Friday'], 4: ['Monday', 'Tuesday', 'Thursday', 'Friday'],
  5: ['Monday', 'Tuesday', 'Wednesday', 'Friday', 'Saturday'], 6: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
}
const INJURIES = ['lower_back', 'knees', 'shoulders', 'neck', 'wrists', 'hips', 'elbows', 'ankles']

/** How the simulated lifter behaves. Each is one habit a real person has, and a way the app's logic can be pushed. */
export type Persona =
  | 'follows'            // does what the card says, reps to about two in reserve, answers honestly
  | 'adds_set'           // always one set more than asked
  | 'skips_accessories'  // does the first two lifts of a day and leaves
  | 'always_easy'        // taps "Too easy" on every lift, whatever happened
  | 'misses_week'        // trains, then nothing for a whole week (week 6), then back
  | 'misses_days'        // misses about one session in four
  | 'swaps_machine'      // in week 2 swaps a machine or cable lift for the block, through the app's swap
  | 'bodyweight_no_belt' // logs bodyweight lifts at bodyweight only, never takes an added-weight offer
  | 'overshoots'         // goes well past the top of the range when he can (a strong lifter on a cautious card)

/**
 * Extra habits, independent of the persona (added 4 Dec 2026, the lead's second round). Drawn from their own seed so
 * adding them left every person's answers and persona as they were; a person can have none or several.
 */
export type Habit =
  | 'drop_sets'          // a drop set after the last working set of a loaded lift
  | 'logs_after_finish'  // adds one more set to the first lift, hours after the session (his 8 Nov "Add to it")
  | 'moves_sessions'     // moves a session a day later most weeks (the day menu's Move)
  | 'own_workouts'       // trains a workout of his own on a rest day, lighter, with lifts from his plan
  | 'takes_offers'       // says yes to the new block's "start from what you lifted" offer
export const HABITS: Habit[] = ['drop_sets', 'logs_after_finish', 'moves_sessions', 'own_workouts', 'takes_offers']

const PERSONAS: Persona[] = ['follows', 'follows', 'follows', 'adds_set', 'skips_accessories', 'always_easy', 'misses_week', 'misses_days', 'swaps_machine', 'bodyweight_no_belt', 'overshoots', 'overshoots']

export interface SimPerson {
  i: number
  key: string
  profile: UserProfile
  persona: Persona
  /** The experience he really has. Equals the profile's except for "says advanced". */
  trueExperience: 'beginner' | 'novice' | 'intermediate' | 'advanced'
  habits: Habit[]
  /** A per-person strength multiplier on top of the population model (some people are simply stronger). */
  strengthScale: number
  group: string
  weeks: number
}

const pick = <T,>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]
const between = (r: () => number, lo: number, hi: number) => Math.round(lo + r() * (hi - lo))

type Group = { name: string; weight: number; make: (r: () => number) => Partial<UserProfile> & { pregWeeks?: number; saysAdvanced?: boolean; persona?: Persona } }
const GROUPS: Group[] = [
  { name: 'anyone', weight: 10, make: () => ({}) },
  { name: 'says advanced (is novice)', weight: 2, make: () => ({ training_experience: 'advanced', saysAdvanced: true }) },
  { name: 'beginner', weight: 3, make: () => ({ training_experience: 'beginner' }) },
  { name: 'teen 16-18', weight: 1, make: r => ({ age: pick(r, [16, 17, 18]) }) },
  { name: 'older 60-75', weight: 2, make: r => ({ age: between(r, 60, 75) }) },
  { name: 'home dumbbells', weight: 3, make: r => ({ equipment_access: 'home_gym', max_dumbbell_kg: pick(r, [null, 20, 24, 32, 40]) } as Partial<UserProfile>) },
  { name: 'bodyweight only', weight: 3, make: () => ({ equipment_access: 'bodyweight' }) },
  { name: 'kit list: dumbbells + bench', weight: 2, make: r => ({ equipment_access: 'home_gym', kit_statements: [{ mode: 'only', items: ['dumbbells', 'bench'] }], max_dumbbell_kg: pick(r, [null, 24, 32]) } as Partial<UserProfile>) },
  { name: 'kit list: bar + rack', weight: 1, make: () => ({ equipment_access: 'home_gym', kit_statements: [{ mode: 'only', items: ['barbell', 'squat_rack', 'bench', 'pull_up_bar'] }] } as Partial<UserProfile>) },
  { name: 'kit list: kettlebell + bar', weight: 1, make: () => ({ equipment_access: 'minimalist', kit_statements: [{ mode: 'only', items: ['kettlebell', 'pull_up_bar', 'bands'] }] } as Partial<UserProfile>) },
  { name: 'one injury', weight: 4, make: r => ({ injuries: [pick(r, INJURIES)] }) },
  { name: 'two injuries', weight: 2, make: r => { const a = pick(r, INJURIES); let b = pick(r, INJURIES); while (b === a) b = pick(r, INJURIES); return { injuries: [a, b] } } },
  { name: 'health condition', weight: 2, make: r => ({ health_conditions: [pick(r, ['high_blood_pressure', 'heart_condition', 'diabetes'])], age: between(r, 40, 70) }) },
  { name: 'pregnant, no due date', weight: 1, make: r => ({ gender: 'female', age: between(r, 22, 42), health_conditions: ['pregnancy'] }) },
  { name: 'pregnant, by weeks', weight: 2, make: r => ({ gender: 'female', age: between(r, 22, 42), health_conditions: ['pregnancy'], pregWeeks: pick(r, [12, 18, 24, 27, 30, 34]) }) },
  { name: 'plays a sport', weight: 2, make: r => ({ concurrent_activities: [{ name: pick(r, ['Muay Thai', 'five-a-side', 'parkrun', 'BJJ', 'tennis']), intensity: pick(r, [0.5, 0.7, 0.9]), days: [pick(r, ['Tuesday', 'Saturday', 'Wednesday'])], movement_demands: [] }] } as Partial<UserProfile>) },
  { name: 'cardio days', weight: 2, make: r => ({ conditioning_preference: 'love', cardio_days_per_week: pick(r, [1, 2, 3]) } as Partial<UserProfile>) },
  { name: 'short sessions', weight: 2, make: () => ({ session_duration_preference: '20-30' }) },
  { name: 'heavy body 110-140', weight: 1, make: r => ({ weight_kg: between(r, 110, 140) }) },
  { name: 'light body 50-58', weight: 1, make: r => ({ weight_kg: between(r, 50, 58) }) },
]
const GROUP_WHEEL = GROUPS.flatMap(g => Array(g.weight).fill(g) as Group[])

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10)
}

export function personFor(i: number, opts: { weeks?: number } = {}): SimPerson {
  const key = `sim-user|${i}`
  const r = seededRngFromKey(key)
  const g = GROUP_WHEEL[i % GROUP_WHEEL.length]
  const gender = pick(r, ['male', 'female'] as const)
  const base: UserProfile = {
    id: `sim-${i}`,
    age: between(r, 19, 58), gender,
    height_cm: gender === 'male' ? between(r, 165, 195) : between(r, 152, 180),
    weight_kg: gender === 'male' ? between(r, 62, 110) : between(r, 50, 95),
    activity_level: pick(r, ['sedentary', 'light', 'moderate', 'active', 'very_active'] as const),
    start_preference: 'train',
    fitness_goal: pick(r, ['fat_loss', 'hypertrophy', 'functional', 'conditioning'] as const),
    equipment_access: pick(r, ['full_gym', 'full_gym', 'full_gym', 'home_gym', 'minimalist', 'bodyweight'] as const),
    training_style: pick(r, ['functional', 'bodybuilding', 'combat', 'hybrid'] as const),
    training_experience: pick(r, ['beginner', 'novice', 'intermediate', 'intermediate', 'advanced'] as const),
    session_duration_preference: pick(r, ['20-30', '30-45', '45-60', '45-60', '60-90', '90+'] as const),
    recovery_capacity: pick(r, ['low', 'moderate', 'moderate', 'high'] as const),
    conditioning_preference: pick(r, ['avoid', 'tolerate', 'tolerate', 'love'] as const),
    workout_split_preference: 'ai_recommendation', injuries: [], health_conditions: [], dietary_preferences: [],
    concurrent_activities: [], exercise_exclusions: [], training_days: [],
    preferred_time: 'morning', macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive',
  } as unknown as UserProfile
  const over = g.make(r)
  const nd = pick(r, [2, 3, 3, 4, 4, 5, 6])
  const p = { ...base, ...over, training_days: ALL_DAYS.map(d => ({ day: d, available: DAY_SETS[nd].includes(d) })) } as UserProfile & { pregWeeks?: number; saysAdvanced?: boolean; persona?: Persona; due_date?: string }
  if (over.pregWeeks != null) p.due_date = addDays(SIM_START, (40 - over.pregWeeks) * 7)
  const saysAdvanced = !!over.saysAdvanced
  delete p.pregWeeks; delete p.saysAdvanced; delete p.persona
  const persona = pick(r, PERSONAS)
  const trueExperience = saysAdvanced ? 'novice' : (p.training_experience as SimPerson['trueExperience'])
  // log-normal-ish: most people within ±20% of the model
  const strengthScale = Math.exp((r() + r() + r() - 1.5) * 0.25)
  const h = seededRngFromKey(`${key}|habits`)
  const habits = HABITS.filter(() => h() < 0.18)
  return { i, key, profile: p, persona, habits, trueExperience, strengthScale, group: g.name, weeks: opts.weeks ?? 12 }
}

export { addDays }
