// Which of the plan's sessions he trains on a date: one borrowed for the day ("Train anyway"), one moved onto it, or the weekday's own. Null when
// that day's session was moved away, or when the moves could not be read: a caller that writes then writes nothing.
import { readBorrowedDay } from './borrowed-day'
import { getSessionMovesInRangeChecked } from './daily-tracking'
import { getActiveMesocycleWeek } from './calculations'
import { dayNameOf } from './session-move'

export async function sessionTrainedOn(profileId: string, date: string, planCreatedAt: string, weeks: number): Promise<{ week: number; day: string } | null> {
  const weekOf = (d: string) => getActiveMesocycleWeek(planCreatedAt, new Date(`${d}T12:00:00`), weeks)
  const borrowed = readBorrowedDay(profileId, date)
  if (borrowed) return { week: weekOf(date), day: borrowed }
  const { moves, failed } = await getSessionMovesInRangeChecked(profileId, date, date)
  if (failed || moves.some(m => m.fromDate === date)) return null
  const from = moves.find(m => m.toDate === date)?.fromDate ?? date
  return { week: weekOf(from), day: dayNameOf(from) }
}
