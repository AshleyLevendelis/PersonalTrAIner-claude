// ---------------------------------------------------------------------------
// THE WORLD test:coach-findings (and the gates beside it) read their findings from: a made-up person, a plan of sixteen
// weeks and a fake database holding what they logged. A fixture chooses the plan's weeks and the sets, never what the card
// or a finding should make of them: every finding comes out of the app's own readers.
// ---------------------------------------------------------------------------
process.env.TZ = 'UTC'
import { setSupabaseClient } from '../src/lib/supabase'
import { FakeDb, installMemoryStorage } from './sim-users/fake-db'
import { realColumns } from './schema-columns'
import { getExerciseEntry, getExerciseId } from '../src/lib/exercise-db'
import { EFFORT_RPE, type LiftEffort } from '../src/lib/lift-effort'
import { setDevClockOverride } from '../src/lib/dev-clock'
import { getExerciseHistory } from '../src/lib/exercise-history'
import { addDays, dayNameOf } from '../src/lib/session-move'
import type { FinishedSession, PlanFacts, DaysHeld } from '../src/lib/coach-findings'
import type { Exercise, ExerciseSetLog, MesocycleWeek, UserProfile, WorkoutDay } from '../src/lib/types'
import type { PRRecord } from '../src/lib/pr-engine'

installMemoryStorage()
export const db = new FakeDb()
db.columnsOf = realColumns // the live database's own columns: a read of any other is refused
export const goodClient = db.client()
setSupabaseClient(goodClient as never)

export const START = '2026-10-05' // a Monday
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const dateOf = (week: number, day: string) => addDays(START, (week - 1) * 7 + DAYS.indexOf(day))
export const person = (o: Partial<UserProfile> = {}): UserProfile => ({ id: 'p', age: 32, gender: 'male', height_cm: 178, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy', equipment_access: 'full_gym',
  injuries: [], health_conditions: [], training_style: 'hybrid', training_experience: 'intermediate', session_duration_preference: '45-60', recovery_capacity: 'moderate', ...o } as unknown as UserProfile)

export interface Lift { day: string; name: string; main?: boolean; sets?: number; rest?: string; pair?: string
  /** What each week prints: a weight, a belt, a machine's help, or nothing on it; null leaves it off that week. */
  slot: (week: number) => { kg?: number; belt?: number; help?: number; reps: string; perSet?: number[]; ramp?: 'block' } | null }
const FOCUS: Record<string, string> = { Monday: 'Push', Tuesday: 'Lower Body Strength', Wednesday: 'Pull', Thursday: 'Upper Body', Friday: 'Squat & Legs', Saturday: 'Full Body' }

/** Sixteen weeks: week 1 tests, every fourth is a deload. */
export const plan = (lifts: Lift[]): MesocycleWeek[] => Array.from({ length: 16 }, (_, i) => {
  const w = i + 1
  return { week_number: w, block_number: Math.ceil(w / 4), week_in_block: ((w - 1) % 4) + 1, is_deload: w % 4 === 0, isCalibrationWeek: w === 1, phase_label: 'Hypertrophy',
    days: DAYS.map(day => ({ day, focus: lifts.some(l => l.day === day) ? FOCUS[day] : '', exercises: lifts.filter(l => l.day === day).flatMap(l => {
      const s = l.slot(w)
      if (!s) return []
      const n = l.sets ?? 3
      return [{ id: getExerciseId(l.name), name: l.name, sets: n, reps: s.reps, rest: l.rest ?? '120s', substitution: '', tier: l.main ? 'tier_1_primary' : 'tier_2_secondary', intensity: 'RPE 8',
        ...(l.pair ? { superset_label: l.pair } : {}), ...(s.ramp ? { calibration_ramp: s.ramp } : {}),
        ...(s.kg != null ? { suggested_load_kg: s.kg, suggested_load: `${s.kg}kg`, per_set_load: Array.from({ length: n }, (_, k) => ({ set_number: k + 1, load_kg: s.perSet?.[k] ?? s.kg, display: `${s.perSet?.[k] ?? s.kg}kg` })) } : { suggested_load_kg: null }),
        ...(s.belt != null ? { suggested_added_load_kg: s.belt } : {}), ...(s.help != null ? { suggested_assistance_kg: s.help } : {}) } as unknown as Exercise]
    }) })) } as unknown as MesocycleWeek
})

export interface SetIn { kg?: number; belt?: number; reps: number }
/** Sets logged on a date, `gaps` seconds apart (one number for all), from six in the evening. */
export function log(date: string, name: string, sets: SetIn[], o: { effort?: LiftEffort; gaps?: number | number[]; at?: string; circuit?: boolean; warmup?: boolean; drop?: number } = {}): void {
  const sid = `s|${date}`
  if (!db.table('workout_sessions').some(r => r.id === sid)) db.table('workout_sessions').push({ id: sid, profile_id: 'p', date })
  let t = Date.parse(`${date}T${o.at ?? '18:00'}:00Z`)
  const timed = getExerciseEntry(name)?.prescription_type
  sets.forEach((s, i) => {
    if (i > 0) t += 1000 * (Array.isArray(o.gaps) ? o.gaps[i - 1] : o.gaps ?? 180)
    db.table('exercise_set_logs').push({ id: `l${db.table('exercise_set_logs').length}`, session_id: sid, user_id: 'p', date, exercise_id: getExerciseId(name), exercise_name: name, set_number: i + 1, weight_kg: s.kg ?? 0, reps_completed: s.reps,
      rpe: i === sets.length - 1 && o.effort ? EFFORT_RPE[o.effort] : null, is_bodyweight: s.kg == null, is_warmup: !!o.warmup, drop_index: o.drop ?? 0, unit: timed === 'time' ? 'seconds' : timed === 'distance_load' ? 'meters' : 'reps',
      added_load_kg: s.belt ?? null, circuit: o.circuit ?? null, completed_at: new Date(t).toISOString() })
  })
}
export const at = (kg: number, ...reps: number[]): SetIn[] => reps.map(r => ({ kg, reps: r }))
export const bw = (...reps: number[]): SetIn[] => reps.map(r => ({ reps: r }))
export const belt = (kg: number, ...reps: number[]): SetIn[] => reps.map(r => ({ belt: kg, reps: r }))

export const fresh = (): void => { db.reset(); localStorage.clear() }
export const allSets = (): ExerciseSetLog[] => db.table('exercise_set_logs') as unknown as ExerciseSetLog[]
export const trained = (until: string): string[] => [...new Set(allSets().filter(s => !s.is_warmup && s.date <= until).map(s => s.date))].sort()

/** The plan and the person on a date, as Exercise would hold them. */
export function facts(m: MesocycleWeek[], date: string, profile: UserProfile = person(), o: Partial<PlanFacts> = {}): PlanFacts {
  setDevClockOverride('p', date)
  const week = Math.min(16, Math.max(1, Math.floor((Date.parse(date) - Date.parse(START)) / (7 * 86_400_000)) + 1))
  const wk = m.find(w => w.week_number === week)!
  return { profileId: 'p', today: date, liveWeek: week, liveWeekPlan: wk.days, mesocycle: m, planCreatedAt: `${START}T08:00:00`, currentWeek: wk, profile, trainedDates: trained(date), history, ...o }
}
export const dayOn = (m: MesocycleWeek[], date: string): WorkoutDay | null => {
  const week = Math.floor((Date.parse(date) - Date.parse(START)) / (7 * 86_400_000)) + 1
  const d = m.find(w => w.week_number === week)?.days.find(x => x.day === dayNameOf(date))
  return d && d.exercises.length ? d : null
}
/** Yesterday to a week ahead, as the plan has them (nothing moved). */
export const daysHeld = (m: MesocycleWeek[], date: string, change: DaysHeld = {}): DaysHeld =>
  ({ ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => addDays(date, i - 1)).map(d => [d, dayOn(m, d)])), ...change })
export const finished = (m: MesocycleWeek[], date: string, o: Partial<FinishedSession> = {}): FinishedSession =>
  ({ workout: dayOn(m, date), logs: allSets().filter(s => s.date === date), finishedAt: Date.parse(`${date}T19:30:00Z`), prBaseline: {}, ...o })
export const record = (r: Partial<PRRecord>): PRRecord => ({ maxWeight: 0, maxE1RM: 0, maxAddedLoad: 0, maxReps: 0, date: START, ...r })
/** Strict, as the app would read it for a block. */
export const history = (name: string) => getExerciseHistory('p', getExerciseId(name), 300, { strict: true, progression: true })
