// ---------------------------------------------------------------------------
// WHERE EACH OF THE WATCH'S SETS WAS SAVED, BY ITS OWN ID (23 Dec 2026). The watch numbers a set by its count; the phone's
// rows can have a gap (a set deleted from the middle), so the two can differ, and a set went missing as "already saved" when
// it was another one that was. Written down just before a set is saved, so an app closed half-way saves it once, on the same
// row; read for an Undo, which names its set, and for what the phone tells the watch it holds.
//
// ONE RULE FOR WHERE A SET GOES (the third round, the same day): the plan's list, a workout of his own and an earlier day's
// each decided it for themselves, and his own workout still went by the set's number, so a set of it was thrown away as
// "already saved". All three ask the functions below: is this very set saved (heldAlready), did he take it back
// (takenBack), and which row is its own (rowForWatchSet).
// ---------------------------------------------------------------------------
import type { ExerciseSetLog } from './types'
import { dropWatchSets, waitingWatchSets, type WatchSet } from './watch-session'
import { noteWatchSaved } from './watch-saved'
import { isOwnNumber } from './circuit-sets'

export interface Placed { id: string; date: string; exerciseId: string; name: string; setNumber: number; warmup?: boolean; undo?: boolean }

const KEY = 'fitplan_watch_placed'

function all(): Placed[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}

export const placedWatchSet = (id: string | undefined): Placed | null => (id && all().find(p => p.id === id)) || null

/** Whether a set of the watch's was put on that row of that day. */
export const placedRowOf = (date: string, r: Pick<ExerciseSetLog, 'exercise_id' | 'set_number'>): boolean =>
  all().some(p => !p.undo && p.date === date && p.exerciseId === r.exercise_id && p.setNumber === r.set_number)

/** The list with no set on that row. */
const without = (list: Placed[], r: Pick<Placed, 'date' | 'exerciseId' | 'setNumber' | 'warmup'> | null): Placed[] =>
  list.map(x => (r && !x.undo && x.setNumber === r.setNumber && x.date === r.date && x.exerciseId === r.exerciseId && !x.warmup === !r.warmup ? { ...x, setNumber: 0 } : x))

export function placeWatchSet(s: Pick<WatchSet, 'id' | 'date' | 'exerciseId' | 'name' | 'warmup' | 'undo'>, setNumber: number): void {
  const p: Placed = { id: s.id, date: s.date, exerciseId: s.exerciseId, name: s.name, setNumber, ...(s.warmup ? { warmup: true } : {}), ...(s.undo ? { undo: true } : {}) }
  // A ROW HOLDS ONE SET: a set put here takes the row from any that named it before (one whose tick asked "are you sure?" and
  // was never answered, one since deleted), or that one would read as saved by this one's row. 0 is no row at all.
  const others = without(all().filter(x => x.id !== s.id), s.undo ? null : { ...s, setNumber })
  try { localStorage.setItem(KEY, JSON.stringify([...others, p].slice(-600))) } catch { /* the rows themselves still say */ }
}

/**
 * A ROW HE TOOK OFF ON THE PHONE holds the watch's set no longer. Said as he deletes it: his next tick there fills the same
 * row, and an Undo on the watch of the set that was in it took that one off (the random session, 24 Dec 2026).
 */
export function letGoOfRow(date: string, exerciseId: string, setNumber: number, warmup = false): void {
  try { localStorage.setItem(KEY, JSON.stringify(without(all(), { date, exerciseId, setNumber, warmup }))) } catch { /* as it was */ }
}

/** The rows of a day under new names, a row with none on no row (an exercise taken out of his own workout: watch-own.ts). */
export function renameRows(date: string, to: (exerciseId: string) => string | null): void {
  const next = all().map(p => { const id = p.date === date ? to(p.exerciseId) : p.exerciseId; return id == null ? { ...p, setNumber: 0 } : id === p.exerciseId ? p : { ...p, exerciseId: id } })
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* as it was */ }
}

/**
 * HE DISMISSED THESE ("every set was already logged"): the watch stops waiting on them, and each is written down as on no row.
 * Without that, its Undo on the watch went by the number and took off one of the phone's own (25 Dec 2026).
 */
export function dismissWatchSets(date: string, ids: readonly string[]): void {
  for (const s of waitingWatchSets()) if (ids.includes(s.id) && !s.undo && !s.effort) placeWatchSet(s, 0)
  noteWatchSaved(date, ids)
  dropWatchSets(ids)
}

/** A row of a workout of his own (watch-own.ts ownRowId): known by its id alone, never by the lift's name, which the plan may share. */
const isOwnRow = (exerciseId: string) => exerciseId.startsWith('own:')

/** A set of his own workout asked for in the day's LOG rather than on its list (watch-own-sets.ts), by this in front of its id. */
export const IN_LOG = 'log:'
/**
 * The working (or warm-up) sets of a lift among a day's, never a circuit's or a drop's, in order. HIS OWN WORKOUT'S SETS OF THE
 * SAME LIFT ARE NOT THE PLAN'S (their numbers start at 51, circuit-sets.ts): counted here, a late plan set went on a "set 4"
 * the card never had, and "too hard" on the plan's squats was written on his own.
 */
export const liftRows = (logs: readonly ExerciseSetLog[], s: Pick<WatchSet, 'exerciseId' | 'name' | 'warmup'> & { id?: string }): ExerciseSetLog[] =>
  logs.filter(l => (s.id?.startsWith(IN_LOG) || l.is_warmup || !isOwnNumber(l.set_number)) && (l.exercise_id === s.exerciseId || (!isOwnRow(s.exerciseId) && l.exercise_name === s.name)) && !!l.is_warmup === !!s.warmup && !l.circuit && !(l.drop_index ?? 0))
    .sort((a, b) => a.set_number - b.set_number)

/** Whether the row a set was put on is among a day's sets. */
export const onItsRow = (p: Placed, logs: readonly ExerciseSetLog[]): boolean =>
  liftRows(logs, p).some(l => l.set_number === p.setNumber)

/** The row a set from the watch goes on, of a lift's open ones: the one of its number, else the first. Null: none is open. A build-up row is itself. */
export const rowForWatchSet = (s: { setNumber: number; warmup?: boolean }, open: readonly number[]): number | null =>
  open.includes(s.setNumber) ? s.setNumber : s.warmup || open.length === 0 ? null : Math.min(...open)

/**
 * When a set of the watch's was done, as its row keeps it: within its own day, however far past midnight he went on ("last
 * time" is read by the moment). The hours after it are drawn into the day's last ten seconds, so two sets then still have a
 * moment each, in order: both at 23:59:59, the second read as the first saved again, and was lost.
 */
export function watchSetTime(s: Pick<WatchSet, 'at' | 'date'>): string {
  const last = new Date(`${s.date}T23:59:50`).getTime()
  return new Date(s.at <= last ? s.at : Math.min(last + Math.round((s.at - last) / 8640), last + 9999)).toISOString()
}

/**
 * THIS VERY SET, SAVED ALREADY: the row it was put on holds it; or, with this phone's own record gone (its storage cleared,
 * the app installed again), a row done at the same moment, of the same lift, at the same numbers. That one is written down
 * as its row again. `reps` and `kg` are what it would be saved at.
 */
export function heldAlready(s: WatchSet, logs: readonly ExerciseSetLog[], reps: number | null | undefined, kg: number | null | undefined): boolean {
  const at = placedWatchSet(s.id)
  if (at && !at.undo && onItsRow(at, logs)) return true
  if (at) return false
  const when = Date.parse(watchSetTime(s))
  // ...and no other set of the watch's is on that row: two alike within a few seconds after midnight share a moment.
  const twin = liftRows(logs, s).find(l => !placedRowOf(s.date, l) && Date.parse(l.completed_at ?? '') === when && l.reps_completed === reps && Number(l.added_load_kg || l.weight_kg || 0) === Number(kg || 0))
  if (twin) placeWatchSet(s, twin.set_number)
  return !!twin
}

/** The Undo, among those waiting, that takes this set back: the two go together when the set was never saved. */
export const takenBack = <T extends WatchSet>(s: WatchSet, all: readonly T[]): T | undefined =>
  s.undo ? undefined : all.find(u => u.undo && (u.undoes ? u.undoes === s.id : !!u.warmup === !!s.warmup && u.exerciseId === s.exerciseId && u.at >= s.at && u.setNumber === s.setNumber))

/**
 * WHAT THE PHONE HOLDS OF THE WATCH'S SETS, read off the same sets its counts are: said together, or the watch would count a
 * set twice for the moment between them. A set is held once its row is there; an Undo once its row has gone.
 */
export const heldWatchIds = (date: string, logs: readonly ExerciseSetLog[]): string[] =>
  all().filter(p => p.date === date && onItsRow(p, logs) !== !!p.undo).map(p => p.id)

/** The row an Undo takes off: the one its set was put on, else (a set saved before this, an older watch) the Nth there is. */
export function rowToUndo(u: WatchSet, logs: readonly ExerciseSetLog[]): number | null {
  const at = placedWatchSet(u.undoes)
  if (at) return onItsRow(at, logs) ? at.setNumber : null
  return liftRows(logs, u)[u.setNumber - 1]?.set_number ?? null
}
