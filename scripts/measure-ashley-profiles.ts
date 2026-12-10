// ---------------------------------------------------------------------------
// APPROXIMATIONS OF ASHLEY for measurement scripts (Auditor A1, 10 Dec 2026). INPUTS ONLY: what he would answer in setup.
// Base taken from the AI-tester persona on origin/claude/builder-t1-testers (scripts/ai-testers/personas/ashley.json):
// 36, male, 180 cm, 84 kg, advanced, full gym, hybrid, upper/lower, 4 days, Muay Thai. The lead's brief says Muay Thai
// Tue/Thu, 60-minute sessions, fat loss or recomposition; the persona says Tue/Sat, 45-60, hypertrophy. Both are read.
// ---------------------------------------------------------------------------
import type { UserProfile } from '../src/lib/types'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export function ashleyBase(over: Partial<UserProfile> = {}, sportDays: string[] = ['Tuesday', 'Thursday'], lift: string[] = ['Monday', 'Wednesday', 'Friday', 'Saturday']): UserProfile {
  return {
    id: 'ashley-approx', age: 36, gender: 'male', height_cm: 180, weight_kg: 84, activity_level: 'moderate',
    fitness_goal: 'fat_loss', preferred_time: 'morning', bmr: 1850, tdee: 2860,
    equipment_access: 'full_gym', injuries: [], health_conditions: [], training_style: 'hybrid', training_experience: 'advanced',
    session_duration_preference: '45-60', workout_split_preference: 'upper_lower',
    training_days: DAYS.map(d => ({ day: d, available: lift.includes(d) })), weekly_schedule: {},
    dietary_preferences: [], exercise_exclusions: [],
    concurrent_activities: [{ name: 'Muay Thai', intensity: 0.8, days: sportDays, movement_demands: [] }],
    macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
    start_preference: 'train',
    ...over,
  } as unknown as UserProfile
}

export function ashleyProfiles(): { label: string; key: string; profile: UserProfile }[] {
  const v = (label: string, over: Partial<UserProfile>, sport?: string[], lift?: string[]) => ({ label, key: `ashley|${label}`, profile: ashleyBase(over, sport, lift) })
  return [
    v('base', {}),                                                                     // advanced, fat loss, hybrid, 45-60, MT Tue/Thu
    v('60-90', { session_duration_preference: '60-90' }),
    v('hypertrophy', { fitness_goal: 'hypertrophy' }),
    v('intermediate', { training_experience: 'intermediate' }),
    v('bodybuilding', { training_style: 'bodybuilding' }),
    v('persona-tue-sat', { fitness_goal: 'hypertrophy' }, ['Tuesday', 'Saturday'], ['Monday', 'Wednesday', 'Thursday', 'Friday']),
  ]
}
