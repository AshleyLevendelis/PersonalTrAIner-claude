// ---------------------------------------------------------------------------
// FROM HER DUE DATE NO SCREEN PRINTS TRAINING (28 Dec 2026, the paired mark: weeks 13 to 15 of a plan whose baby was due on the first day
// of 13 held deadlifts and squats). His ruling of 22 Nov 2026 pauses the plan ON the day; until then the program, the calendar, the
// week ahead, the watch and the coach went on showing the sessions after it as if they would happen.
//
// A WAY OF DRAWING THE PLAN, NEVER THE PLAN. App keeps two things apart: `mesocycle`, the plan as stored, which every edit, save, comparison,
// rebuild and Undo is given; and `shownPlan`, this function's copy of it, which is only ever looked at. So a "never again" ban made while
// she rests is in every stored week, and a date moved later or cleared shows the sessions again as they now stand. A drawn day
// carries `drawn_rest`, and no save takes one (mesocycle-shape.ts toRow).
//
// FROM THE DUE DATE, not from today: the days between the two never happened as sessions, so they do not come back as ones she missed. A day
// she logged training on is a record and keeps its session.
// ---------------------------------------------------------------------------
import type { MesocycleWeek, UserProfile, WorkoutDay } from './types'
import { isPregnant } from './health-conditions'
import { planDayDate } from './plan-guard'

/** What she logged on one date: working sets by exercise name, and whether an activity that counts as a session was. */
export interface LoggedOnDate { sets: ReadonlyMap<string, number>; activity: boolean }
export type LoggedSince = ReadonlyMap<string, LoggedOnDate>
const NOTHING: LoggedSince = new Map()

/** The date everything rests from, or null when nothing does. */
export const restsFrom = (profile: Pick<UserProfile, 'health_conditions' | 'due_date'> | null | undefined): string | null =>
  (isPregnant(profile) ? profile?.due_date?.slice(0, 10) : null) || null

const trains = (d: WorkoutDay) => d.exercises.length > 0 || !!d.plannedActivity || !!d.recommendedCardio || !!d.mobilityFiller

/** These weeks with nothing to train from her due date. The same object for everyone else, and never one to save. */
export function restFromDueDate(
  weeks: MesocycleWeek[], profile: Pick<UserProfile, 'health_conditions' | 'due_date'> | null | undefined,
  planCreatedAt: string | null | undefined, logged: LoggedSince = NOTHING,
): MesocycleWeek[] {
  const due = restsFrom(profile)
  if (!due || !planCreatedAt) return weeks
  const rested = (d: WorkoutDay, date: string): WorkoutDay => {
    const did = logged.get(date)
    if (d.exercises.some(e => (did?.sets.get(e.name) ?? 0) > 0) || (did?.activity && d.plannedActivity)) return d
    return { day: d.day, focus: 'Rest day', exercises: [], drawn_rest: true, ...(d.engine_version != null ? { engine_version: d.engine_version } : {}) }
  }
  let any = false
  const out = weeks.map(w => {
    const days = w.days.map(d => { const date = planDayDate(planCreatedAt, w.week_number, d.day); return date != null && date >= due && trains(d) ? rested(d, date) : d })
    if (days.every((d, i) => d === w.days[i])) return w
    any = true
    // THE WEEK'S WORDS ABOUT ITS TRAINING GO WITH IT ("more weight than last week"), as soon as one session of it rests; its phase, testing and
    // lighter-week words once none is left.
    const none = !days.some(d => d.exercises.length > 0)
    return { ...w, days, coach_note: undefined, ...(none ? { is_deload: false, isCalibrationWeek: false, phase_label: 'Rest day', phase_focus: '' } : {}) }
  })
  return any ? out : weeks
}
