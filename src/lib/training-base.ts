// ---------------------------------------------------------------------------
// HAS HE A TRAINING BASE YET (docs/plans/plans-to-nine.md wave 1, 25 Dec 2026; CSCS): how many of the last six weeks hold
// at least two days of training or cardio he logged. Read by one rule, easyCardioOnly (health-conditions.ts): with a
// health tick, hard cardio waits for four. Two days, because one walk a week is not a base. Pure; the logs are read
// where every rebuild's facts are (plan-edit-context.ts), and a read that failed counts nothing.
//
// ONE PLACE EVERY ROAD READS IT FROM (the review of wave 1, 25 Dec 2026): only the copy of the profile handed to generation
// carried it, so a rebuild put the hard intervals in and its own keep step took them out again, and the coach said "all
// easy" for ever. What was read for a person is kept here for the visit, and `trainingBaseOf` / `provenMovesOf` answer from
// the profile's own figure where a road set one, else from it. Not read is 0 weeks and no moves, the careful side.
// ---------------------------------------------------------------------------
export interface TrainingHistory {
  baseWeeks: number
  /** Moves first-block.ts holds back that he has logged for three reps or more: he can do them. */
  provenMoves: readonly string[]
}
const known = new Map<string, TrainingHistory>()
export function noteTrainingHistory(profileId: string, h: TrainingHistory): void { known.set(profileId, h) }

type Asked = { id?: string; training_base_weeks?: number; proven_moves?: readonly string[] } | null | undefined
export function trainingBaseOf(p: Asked): number {
  return p?.training_base_weeks ?? (p?.id ? known.get(p.id)?.baseWeeks : undefined) ?? 0
}
/** The profile carrying a rebuild's own count of logged weeks; the same object where the road has none. */
export function withTrainingBase<P extends { training_base_weeks?: number }>(p: P, weeks: number | undefined): P {
  return weeks == null || p.training_base_weeks === weeks ? p : { ...p, training_base_weeks: weeks }
}
export function provenMovesOf(p: Asked): readonly string[] {
  return p?.proven_moves ?? (p?.id ? known.get(p.id)?.provenMoves : undefined) ?? []
}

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
