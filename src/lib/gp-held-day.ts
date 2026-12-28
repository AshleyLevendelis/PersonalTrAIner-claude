import type { MesocycleWeek, WorkoutDay } from './types'
import { toStartingOutDay } from './starting-out'

// ---------------------------------------------------------------------------
// A DAY GONE BY IS A RECORD WHERE IT IS, AND A WALK ANYWHERE LATER (the second review, 27 Dec 2026). While he waits for a GP the
// days before today keep the lifting they held, so his history reads right; a missed one moved, borrowed or put on today brought
// that lifting with it. planUnderGpHold (gp-walks.ts) marks each such day with today's date, and THE ONE RESOLVER of "what is on
// this date" (session-move.ts sessionForDate), with every "borrow another day", turns a marked day into the walk from then on.
// The mark is a symbol: copies of the day keep it, and it is never saved.
// ---------------------------------------------------------------------------
const RECORD_BEFORE: unique symbol = Symbol('record-before')
type Marked = WorkoutDay & { [RECORD_BEFORE]?: { today: string; block: number; doneToday: WorkoutDay | null } }

/** `doneToday`: what of it he had already logged today when he ticked (moved here before the tick), which stays a record. */
export const markRecord = (d: WorkoutDay, today: string, block: number, doneToday: WorkoutDay | null): WorkoutDay =>
  ({ ...d, [RECORD_BEFORE]: { today, block, doneToday } }) as Marked
/** The wait is over: the marks go, so a day gone by is a session like any other again. The same objects where there are none. */
export function withoutRecordMarks(weeks: MesocycleWeek[]): MesocycleWeek[] {
  if (!weeks.some(w => w.days.some(d => RECORD_BEFORE in d))) return weeks
  return weeks.map(w => (w.days.some(d => RECORD_BEFORE in d) ? { ...w, days: w.days.map(d => { const free: Marked = { ...d }; delete free[RECORD_BEFORE]; return free }) } : w))
}
/** Is this day's lifting only a record, while he waits? Nothing may move it, borrow it or do it later. */
export const isHeldRecord = (d: WorkoutDay | null | undefined): boolean => !!(d as Marked | null | undefined)?.[RECORD_BEFORE] && (d!.exercises.length > 0 || !!d!.plannedActivity)
/** This day as it may be shown on `date` (undefined: today, or later): itself, or the easy walk. */
export function shownOnDate<T extends WorkoutDay | null | undefined>(day: T, date?: string): T {
  const mark = (day as Marked | null | undefined)?.[RECORD_BEFORE]
  if (!day || !mark || (date !== undefined && date < mark.today)) return day
  if (mark.doneToday && (date === undefined || date === mark.today)) return mark.doneToday as T
  return (day.exercises.length > 0 || day.plannedActivity ? { ...toStartingOutDay(day, mark.block), waiting_for_gp: true } : day) as T
}
