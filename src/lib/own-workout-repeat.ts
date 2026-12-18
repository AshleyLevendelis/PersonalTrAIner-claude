// ---------------------------------------------------------------------------
// A WORKOUT OF HIS, EVERY WEEK (his request 18 Dec 2026: "for just an individual day, or reoccurring";
// docs/plans/workout-designer.md item 4). A saved workout already holds an explicit list of days (own-workout-plans.ts,
// `onDates`), so a weekly one is written out as those days: each can then be moved or taken off on its own with the
// screen's own controls, nothing new is stored, and no table changes (no migration).
//
// CSCS (the lead's): eight weeks, about two blocks, so it is there long enough to be a habit and comes up for a look
// before it runs on unexamined; a day he has already trained is never given one (the work there is done).
// Pure: dates as YYYY-MM-DD strings, walked as dates, never as instants (clock-change proof).
// ---------------------------------------------------------------------------
import { addDays } from './session-move'

const REPEAT_WEEKS = 8

export function repeatDates(input: { weekdays: readonly number[]; from: string; trained: (date: string) => boolean; weeks?: number }): { dates: string[]; weeks: number; skipped: number } {
  const weeks = input.weeks ?? REPEAT_WEEKS
  const want = new Set(input.weekdays.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))
  const dates: string[] = []
  let skipped = 0
  for (let k = 0; k < weeks * 7; k++) {
    const d = addDays(input.from, k)
    if (!want.has(new Date(`${d}T12:00:00`).getDay())) continue
    if (input.trained(d)) { skipped++; continue }
    dates.push(d)
  }
  return { dates, weeks, skipped }
}

const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** "Monday and Thursday", "Monday, Wednesday and Friday", in week order from Monday. */
export function weekdayList(weekdays: readonly number[]): string {
  const days = [...new Set(weekdays)].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(d => NAMES[d])
  return days.length <= 1 ? (days[0] ?? '') : `${days.slice(0, -1).join(', ')} and ${days[days.length - 1]}`
}
