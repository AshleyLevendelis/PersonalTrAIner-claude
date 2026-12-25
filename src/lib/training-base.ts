// ---------------------------------------------------------------------------
// HAS HE A TRAINING BASE YET (docs/plans/plans-to-nine.md wave 1, 25 Dec 2026; CSCS): how many of the last six weeks hold
// at least two days of training or cardio he logged. Read by one rule, easyCardioOnly (health-conditions.ts): with a
// health tick, hard cardio waits for four. Two days, because one walk a week is not a base. Pure; the logs are read
// where every rebuild's facts are (plan-edit-context.ts), and a read that failed counts nothing.
// ---------------------------------------------------------------------------
export const BASE_LOOKBACK_WEEKS = 6
const BASE_DAYS_A_WEEK = 2

export function baseWeeksFrom(loggedDates: Iterable<string>, today: string): number {
  const perWeek = new Map<number, Set<string>>()
  const now = Date.parse(`${today}T12:00:00Z`)
  for (const d of loggedDates) {
    const ago = Math.round((now - Date.parse(`${d}T12:00:00Z`)) / 86_400_000)
    if (!(ago >= 0) || ago >= BASE_LOOKBACK_WEEKS * 7) continue
    const w = Math.floor(ago / 7)
    perWeek.set(w, (perWeek.get(w) ?? new Set()).add(d))
  }
  return [...perWeek.values()].filter(days => days.size >= BASE_DAYS_A_WEEK).length
}
