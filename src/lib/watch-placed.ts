// ---------------------------------------------------------------------------
// WHERE EACH OF THE WATCH'S SETS WAS SAVED, BY ITS OWN ID (23 Dec 2026). The watch numbers a set by its count; the phone's
// rows can have a gap (a set deleted from the middle), so the two can differ, and a set went missing as "already saved" when
// it was another one that was. Written down just before a set is saved, so an app closed half-way saves it once, on the same
// row; read for an Undo, which names its set, and for what the phone tells the watch it holds.
// ---------------------------------------------------------------------------
import type { ExerciseSetLog } from './types'
import type { WatchSet } from './watch-session'

export interface Placed { id: string; date: string; exerciseId: string; name: string; setNumber: number; warmup?: boolean; undo?: boolean }

const KEY = 'fitplan_watch_placed'

function all(): Placed[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}

export const placedWatchSet = (id: string | undefined): Placed | null => (id && all().find(p => p.id === id)) || null

export function placeWatchSet(s: Pick<WatchSet, 'id' | 'date' | 'exerciseId' | 'name' | 'warmup' | 'undo'>, setNumber: number): void {
  const p: Placed = { id: s.id, date: s.date, exerciseId: s.exerciseId, name: s.name, setNumber, ...(s.warmup ? { warmup: true } : {}), ...(s.undo ? { undo: true } : {}) }
  // A ROW HOLDS ONE SET: a set put here takes the row from any that named it before (one whose tick asked "are you sure?" and
  // was never answered, one since deleted), or that one would read as saved by this one's row. 0 is no row at all.
  const others = all().filter(x => x.id !== s.id).map(x => (!s.undo && x.setNumber === setNumber && x.date === s.date && x.exerciseId === s.exerciseId && !x.warmup === !s.warmup ? { ...x, setNumber: 0 } : x))
  try { localStorage.setItem(KEY, JSON.stringify([...others, p].slice(-300))) } catch { /* the rows themselves still say */ }
}

/** The working (or warm-up) sets of a lift among a day's, never a circuit's or a drop's, in order. */
export const liftRows = (logs: readonly ExerciseSetLog[], s: Pick<WatchSet, 'exerciseId' | 'name' | 'warmup'>): ExerciseSetLog[] =>
  logs.filter(l => (l.exercise_id === s.exerciseId || l.exercise_name === s.name) && !!l.is_warmup === !!s.warmup && !l.circuit && !(l.drop_index ?? 0))
    .sort((a, b) => a.set_number - b.set_number)

/** Whether the row a set was put on is among a day's sets. */
export const onItsRow = (p: Placed, logs: readonly ExerciseSetLog[]): boolean =>
  liftRows(logs, p).some(l => l.set_number === p.setNumber)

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
