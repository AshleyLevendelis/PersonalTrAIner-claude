// The first session back written into the plan (come-back.ts says what it is and why). Its own file so the card does not load it.
import type { MesocycleWeek, UserProfile, WorkoutDay } from './types'
import type { LayoffStatus } from './layoff'
import { comeBackRow } from './come-back'
import { dayFingerprint } from './lighter-today'

/**
 * THE SAME DAY, WRITTEN INTO THE PLAN: the week with today's session made smaller, or null when there is nothing to write (no break, no
 * lifting today, decided already, or a session he or the app has made lighter). The planned day is kept, its rows marked as decided, so
 * the full session he asks back stays full.
 */
export function planComeBack(week: MesocycleWeek | undefined, dayName: string, status: LayoffStatus, profile: Pick<UserProfile, 'age'>): MesocycleWeek | null {
  const day = week?.days.find(d => d.day === dayName)
  if (!week || !day || day.lightened_from || day.lightened_today || day.exercises.some(e => e.eased_back != null)) return null
  const exercises = day.exercises.map(e => comeBackRow(e, status, profile.age))
  if (exercises.every((e, i) => e === day.exercises[i])) return null
  const smaller: WorkoutDay = { ...day, exercises, lightened_today: true }
  const planned: WorkoutDay = { ...day, exercises: day.exercises.map(e => ({ ...e, eased_back: false })) }
  return { ...week, days: week.days.map(d => (d.day === dayName ? { ...smaller, lightened_from: { planned, left: dayFingerprint(smaller) } } : d)) }
}
