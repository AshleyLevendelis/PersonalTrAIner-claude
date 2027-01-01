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
  /** Moves first-block.ts holds back that he has shown he can do (provenFrom). */
  provenMoves: readonly string[]
  /** What his own sets stand behind on a lift whose price was corrected or that wears a belt (provenKgFrom). Absent is not read. */
  provenKg?: Readonly<Record<string, number>>
  /** His best estimated max on each lift from the same six weeks' sets (loggedMaxFrom). Read by a rebuild with a health tick only. */
  loggedMaxKg?: Readonly<Record<string, number>>
  /** Every lift in the log that was read, whatever the reps or the day (loggedLiftsFrom). */
  loggedLifts?: readonly string[]
  /** His log could not be read, and nothing had been read earlier in this visit: "nothing logged" is not known (26 Dec 2026). */
  unread?: true
}
const known = new Map<string, TrainingHistory>()
export function noteTrainingHistory(profileId: string, h: TrainingHistory): void { known.set(profileId, h) }
/** What was read for this person earlier in the visit, if anything was. */
export const knownTrainingHistory = (profileId: string): TrainingHistory | undefined => known.get(profileId)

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

/** The heaviest his own sets stand behind on this lift, or 0 with none on record. */
export function provenKgOf(p: Asked, name: string): number {
  return (p?.id ? known.get(p.id)?.provenKg?.[name] : undefined) ?? 0
}
/** What his logged sets say he could lift once, or 0 with none on record. */
export function loggedMaxOf(p: Asked, name: string): number {
  return (p?.id ? known.get(p.id)?.loggedMaxKg?.[name] : undefined) ?? 0
}
/** Has he logged this lift at all? Not what he can lift on it: one heavy double or a set of twenty says that much, and so does one from last spring. */
export const hasLogged = (p: Asked, name: string): boolean => !!p?.id && !!known.get(p.id)?.loggedLifts?.includes(name)
/** The lifts with a weight on a working set. Never a warm-up or a drop set. */
export const loggedLiftsFrom = (sets: Parameters<typeof loggedMaxFrom>[0]): string[] =>
  [...new Set(sets.filter(s => !s.is_warmup && !((s.drop_index ?? 0) > 0) && Number(s.weight_kg ?? 0) > 0 && Number(s.reps_completed) > 0).map(s => s.exercise_name))]
/** From working sets of three to twelve reps, read as taken to the limit (the low side). Never a warm-up, a drop set or a belt. */
export function loggedMaxFrom(sets: readonly { exercise_name: string; weight_kg?: number | null; reps_completed: number; is_warmup?: boolean | null; drop_index?: number | null }[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const s of sets) {
    const kg = Number(s.weight_kg ?? 0), reps = Number(s.reps_completed)
    if (s.is_warmup || (s.drop_index ?? 0) > 0 || !(kg > 0) || !(reps >= 3 && reps <= 15)) continue
    const max = kg * (1 + Math.min(12, reps) / 30)
    if (max > (out[s.exercise_name] ?? 0)) out[s.exercise_name] = max
  }
  return out
}
/** That figure from his sets of three or more: a weight at what it is worth for eight, a belt as he wore it. Never a warm-up. */
export function provenKgFrom(sets: readonly { exercise_name: string; weight_kg?: number | null; added_load_kg?: number | null; reps_completed: number; is_warmup?: boolean | null }[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const s of sets) {
    const belt = Number(s.added_load_kg ?? 0), reps = Math.min(12, Number(s.reps_completed))
    if (s.is_warmup || !(reps >= 3)) continue
    const kg = belt > 0 ? belt : Number(s.weight_kg ?? 0) * (1 + reps / 30) / (1 + 8 / 30)
    if (kg > (out[s.exercise_name] ?? 0)) out[s.exercise_name] = kg
  }
  return out
}

/**
 * WHAT A LOG PROVES (25 Dec 2026, the second review of wave 1; the lead's CSCS decision): two working sets of six reps or more
 * of that exact move in one session. One set of three, once, had put a 130 kg beginner on 4 sets of 10 to 12 floor push-ups
 * in week 1. Six is the bottom of the range the plan starts a new floor push-up at, so it is the work it will ask for. A
 * version proves only itself, never a harder one.
 */
export const PROVEN_REPS = 6
/** The start of a set's client id where he told the chat only "push ups": which one is not known, so it proves nothing. */
export const BARE_NAME_ID = 'bare-'
export function provenFrom(sets: readonly { name: string; day: string; clientId?: string | null }[]): string[] {
  const perDay = new Map<string, number>()
  for (const s of sets) if (!s.clientId?.startsWith(BARE_NAME_ID)) perDay.set(`${s.name}|${s.day}`, (perDay.get(`${s.name}|${s.day}`) ?? 0) + 1)
  return [...new Set([...perDay].filter(([, n]) => n >= 2).map(([k]) => k.slice(0, k.lastIndexOf('|'))))]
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
