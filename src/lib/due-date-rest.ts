// ---------------------------------------------------------------------------
// FROM HER DUE DATE NO SCREEN PRINTS TRAINING (28 Dec 2026, the paired mark: weeks 13 to 15 of a plan whose baby was due on the first day
// of 13 held deadlifts and squats). His ruling of 22 Nov 2026 pauses the plan ON the day; until then the program, the calendar, the
// week ahead, the watch and the coach went on showing the sessions after it as if they would happen. One function, at the one place App
// hands the plan to every reader (beside gp-walks.ts planUnderGpHold): a day from the due date on is a rest day with nothing on it.
//
// READ, NEVER STORED: each rested day carries the session it stands for, and every save puts it back (mesocycle-shape.ts unrestedWeek), so
// an edit made meanwhile loses nothing. A date moved later, or the tick taken off, gives the sessions back. A day gone by stays as it was.
// ---------------------------------------------------------------------------
import type { MesocycleWeek, UserProfile, WorkoutDay } from './types'
import { isPregnant } from './health-conditions'
import { planDayDate } from './plan-guard'
import { unrestedWeek } from './mesocycle-shape'

const REST: Pick<WorkoutDay, 'focus' | 'exercises'> = { focus: 'Rest day', exercises: [] }

/** The plan as it is stored, whatever is drawn over it. The same array where nothing rests. */
export function unrested(weeks: MesocycleWeek[]): MesocycleWeek[] {
  const out = weeks.map(unrestedWeek)
  return out.every((w, i) => w === weeks[i]) ? weeks : out
}

/** These weeks with nothing to train from her due date (or from today, once it has passed). The same object for everyone else. */
export function restFromDueDate(drawn: MesocycleWeek[], profile: Pick<UserProfile, 'health_conditions' | 'due_date'> | null | undefined, planCreatedAt: string | null | undefined, today: string): MesocycleWeek[] {
  const weeks = unrested(drawn), due = isPregnant(profile) ? profile?.due_date?.slice(0, 10) : null
  if (!due || !planCreatedAt) return weeks
  const from = due > today ? due : today
  let any = false
  const out = weeks.map(w => {
    const rests = (d: WorkoutDay) => { const date = planDayDate(planCreatedAt, w.week_number, d.day); return date != null && date >= from }
    if (!w.days.some(d => rests(d) && (d.exercises.length > 0 || d.plannedActivity || d.recommendedCardio || d.mobilityFiller))) return w
    any = true
    const days = w.days.map(d => (rests(d) ? { day: d.day, ...REST, ...(d.engine_version != null ? { engine_version: d.engine_version } : {}), due_rest: d } : d))
    // A week with nothing left to train says nothing about training either (its note, its phase, testing, lighter).
    return days.some(d => d.exercises.length > 0) ? { ...w, days } : { ...w, days, due_rest: { coach_note: w.coach_note, is_deload: w.is_deload, isCalibrationWeek: w.isCalibrationWeek, phase_label: w.phase_label, phase_focus: w.phase_focus }, coach_note: undefined, is_deload: false, isCalibrationWeek: false, phase_label: REST.focus, phase_focus: '' }
  })
  return any ? out : weeks
}
