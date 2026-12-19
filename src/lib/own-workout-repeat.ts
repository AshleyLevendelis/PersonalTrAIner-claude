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

/**
 * The dates a weekly one goes on. Never a day he has trained, and (the lead's review, 18 Dec 2026, H3) never a day the
 * plan's own rules have no session for: on or after her due date (the plan pauses there for her postnatal check), after
 * the plan ends, or inside a pause that is running. Each left-off date is counted by its reason, so the card can say.
 */
export function repeatDates(input: {
  weekdays: readonly number[]
  from: string
  trained: (date: string) => boolean
  weeks?: number
  /** Her due date (pregnant), or null. */
  dueDate?: string | null
  /** The first day after the plan's last week, or null when it cannot be read. */
  planEndsBefore?: string | null
  /** The day a running pause began, or null. */
  pausedSince?: string | null
}): { dates: string[]; weeks: number; skipped: number; leftOff: { due: number; end: number; pause: number } } {
  const weeks = input.weeks ?? REPEAT_WEEKS
  const want = new Set(input.weekdays.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))
  const dates: string[] = []
  let skipped = 0
  const leftOff = { due: 0, end: 0, pause: 0 }
  for (let k = 0; k < weeks * 7; k++) {
    const d = addDays(input.from, k)
    if (!want.has(new Date(`${d}T12:00:00`).getDay())) continue
    if (input.trained(d)) { skipped++; continue }
    if (input.pausedSince && d >= input.pausedSince) { leftOff.pause++; continue }
    if (input.dueDate && d >= input.dueDate) { leftOff.due++; continue }
    if (input.planEndsBefore && d >= input.planEndsBefore) { leftOff.end++; continue }
    dates.push(d)
  }
  return { dates, weeks, skipped, leftOff }
}

const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** "Monday and Thursday", "Monday, Wednesday and Friday", in week order from Monday. */
export function weekdayList(weekdays: readonly number[]): string {
  const days = [...new Set(weekdays)].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(d => NAMES[d])
  return days.length <= 1 ? (days[0] ?? '') : `${days.slice(0, -1).join(', ')} and ${days[days.length - 1]}`
}

/**
 * THE DATES STILL ALLOWED AT APPLY (the lead's second review, 19 Dec 2026, L3): a card can sit while her due date is set,
 * the plan is rebuilt shorter or a pause starts, so Apply asks the same three limits again and leaves off what they now
 * rule out, counted by reason (the card's own words then say so).
 */
export function repeatStillAllowed(dates: readonly string[], limits: { dueDate?: string | null; planEndsBefore?: string | null; pausedSince?: string | null }): { dates: string[]; leftOff: { due: number; end: number; pause: number } } {
  const leftOff = { due: 0, end: 0, pause: 0 }
  const kept: string[] = []
  for (const d of dates) {
    if (limits.pausedSince && d >= limits.pausedSince) { leftOff.pause++; continue }
    if (limits.dueDate && d >= limits.dueDate) { leftOff.due++; continue }
    if (limits.planEndsBefore && d >= limits.planEndsBefore) { leftOff.end++; continue }
    kept.push(d)
  }
  return { dates: kept, leftOff }
}
