// ---------------------------------------------------------------------------
// A DAY IN THE LAST WEEK, FOR LOGGING (tidy-up item 11, his ruling 4 Dec 2026, "Build as recommended"): a weigh-in or
// a step count could only be logged for today, so a forgotten yesterday stayed empty. The weigh-in and the steps box
// offer these days as chips. Seven: a week back is what the targets' weigh-in window reads, and further is history.
// ---------------------------------------------------------------------------
import { addDays } from '@/lib/meal-rotation'

const PAST_DAYS_OFFERED = 7

export interface PastDayChip { date: string; label: string }

/** Today first, then each day back: "Today", "Yesterday", "Tue", "Mon", ... */
export function lastSevenDays(today: string): PastDayChip[] {
  return Array.from({ length: PAST_DAYS_OFFERED }, (_, i) => {
    const date = addDays(today, -i)
    return { date, label: dayWord(date, today) }
  })
}

/** "Today" / "Yesterday" / "Tue": the word a chip and its Save button use. */
export function dayWord(date: string, today: string): string {
  if (date === today) return 'Today'
  if (date === addDays(today, -1)) return 'Yesterday'
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })
}

/** True when a date is one the chips offer (today or up to six days back). */
export function isOfferedDay(date: string, today: string): boolean {
  return lastSevenDays(today).some(d => d.date === date)
}

/** What a save says when its day is further back than the chips offer (the lead's review, 5 Dec 2026). */
export const PAST_DAY_TOO_FAR = "That day is more than a week back, so it can't be changed here."

/**
 * THE SAME BOUND FOR THE COACH'S CARDS (the lead's second review, 5 Dec 2026): a weigh-in or steps card confirmed days
 * later, or naming a day ahead, is refused at the confirm in plain words. Null when the day is one the chips offer.
 */
export function pastDayRefusal(date: string, today: string): string | null {
  if (isOfferedDay(date, today)) return null
  return date > today ? "That day hasn't happened yet, so there's nothing to log for it." : PAST_DAY_TOO_FAR
}
