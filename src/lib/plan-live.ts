// ---------------------------------------------------------------------------
// THE PLAN AS IT IS AT THIS MOMENT, AND A START-UP WRITE THAT NEVER GOES OVER HIS EDIT (28 Dec 2026, the second review). Opening the app runs half a
// dozen checks that write to the plan, each worked out from the plan as it was READ. On a slow connection he takes an exercise out, swaps or adds
// one in the first seconds; his save lands, the check's whole week lands after it, and his change is gone from storage while the screen shows it.
//
// So two things are known here, on this phone, and nowhere else: the weeks the screen holds, and every week handed to a save since. Whichever is
// newer is the plan. A start-up write is what it CHANGED, laid over that: a row, a day or a note he has touched meanwhile stays as he left it.
// ---------------------------------------------------------------------------
import { canonical } from './canonical'
import type { Exercise, MesocycleWeek, WorkoutDay } from './types'

/** How long a week that has been saved still speaks for the plan while the screen has not drawn it yet. */
const DRAWN_WITHIN_MS = 15_000
interface Sent { week: MesocycleWeek; order: number; settledAt: number | null }
let order = 0
const sent = new Map<string, Sent>(), seen = new WeakMap<MesocycleWeek, number>(), shown = new Map<string, readonly MesocycleWeek[]>()
const key = (profileId: string, week: number) => `${profileId}|${week}`

/** The weeks the screen holds now. App says so on every draw. */
export function notePlanShown(profileId: string | null | undefined, weeks: readonly MesocycleWeek[]): void {
  if (!profileId || shown.get(profileId) === weeks) return
  for (const w of weeks) if (!seen.has(w)) seen.set(w, ++order)
  shown.set(profileId, weeks)
}
/** A week on its way to storage. The answer says how it ended; one that failed never happened. */
export function noteSending(profileId: string, week: MesocycleWeek): (ok: boolean) => void {
  const mine: Sent = { week, order: ++order, settledAt: null }
  sent.set(key(profileId, week.week_number), mine)
  return ok => { if (ok) mine.settledAt = Date.now(); else if (sent.get(key(profileId, week.week_number)) === mine) sent.delete(key(profileId, week.week_number)) }
}
/** The newer of the week given (the screen's, or a read's) and one sent since. `readFrom`: a read that began then holds nothing sent after it. */
function newest(profileId: string, w: MesocycleWeek, readFrom?: number): MesocycleWeek {
  const s = sent.get(key(profileId, w.week_number))
  if (!s || (s.settledAt != null && Date.now() - s.settledAt > DRAWN_WITHIN_MS)) return w
  return readFrom != null ? (s.settledAt == null || s.settledAt >= readFrom ? s.week : w) : (seen.get(w) ?? 0) < s.order ? s.week : w
}
/** These weeks with anything newer on its way to storage laid over them; the same array when there is nothing. */
export function latestPlan(profileId: string | null | undefined, weeks: MesocycleWeek[], readFrom?: number): MesocycleWeek[] {
  if (!profileId) return weeks
  const out = weeks.map(w => newest(profileId, w, readFrom))
  return out.some((w, i) => w !== weeks[i]) ? out : weeks
}
/** One week as it is now, or `otherwise` where this phone holds none. */
export function latestWeek(profileId: string, otherwise: MesocycleWeek): MesocycleWeek {
  const drawn = shown.get(profileId)?.find(w => w.week_number === otherwise.week_number)
  return newest(profileId, drawn ?? otherwise)
}

const same = (a: unknown, b: unknown) => a === b || canonical(a) === canonical(b)
/** The fields of `result` that differ from `basis`, over `now`, where `now` still holds the basis's own. */
function fields<T extends object>(basis: T, result: T, now: T, but: keyof T): T {
  const out = { ...now }
  for (const k of new Set([...Object.keys(basis), ...Object.keys(result)]) as Set<keyof T>) if (k !== but && !same(basis[k], result[k]) && same(basis[k], now[k])) out[k] = result[k]
  return out
}
function mergeDay(basis: WorkoutDay | undefined, result: WorkoutDay | undefined, now: WorkoutDay): WorkoutDay {
  if (!basis || !result || same(basis, result)) return now
  if (same(basis, now)) return result
  const named = (d: WorkoutDay, e: Exercise) => d.exercises.find(x => x.name === e.name)
  const exercises = now.exercises.map(e => { const was = named(basis, e), to = named(result, e); return was && to && same(was, e) ? to : e })
  return { ...fields(basis, result, now, 'exercises'), exercises }
}
/** What `result` changed about `basis`, over the week as it is `now`. His own changes since stay his. */
export function mergeWeek(basis: MesocycleWeek, result: MesocycleWeek, now: MesocycleWeek): MesocycleWeek {
  if (now === basis || same(basis, now)) return result
  if (same(basis, result)) return now
  return { ...fields(basis, result, now, 'days'), days: now.days.map(d => mergeDay(basis.days.find(x => x.day === d.day), result.days.find(x => x.day === d.day), d)) }
}
/** The same for a plan: only the weeks `result` holds a changed copy of. */
export function mergeWeeks(basis: readonly MesocycleWeek[], result: readonly MesocycleWeek[], now: MesocycleWeek[]): MesocycleWeek[] {
  let any = false
  const out = now.map(w => {
    const was = basis.find(x => x.week_number === w.week_number), to = result.find(x => x.week_number === w.week_number)
    const next = was && to && was !== to ? mergeWeek(was, to, w) : w
    if (next !== w) any = true
    return next
  })
  return any ? out : now
}
