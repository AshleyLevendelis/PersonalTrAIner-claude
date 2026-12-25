// ---------------------------------------------------------------------------
// THE CIRCUIT-SET READER (circuit scoring, 19 Dec 2026; circuit-score.ts holds the rest). Its own small file because the
// set log and every progression reader load it on first paint, and the score's sheet, parser and store do not need to.
//
// One mark, two sources: the set row's own `circuit` column (after migration 20261219120000), or the phone's record of
// the circuit sets its scores logged (before it, and on the phone that saved them). Personal bests and history never ask:
// a circuit set counts there. Every progression reader asks and skips what it marks.
// ---------------------------------------------------------------------------
/** The phone's circuit scores (circuit-score.ts writes them; only their circuit-set marks are read here). */
export const CIRCUIT_SCORES_KEY = (userId: string) => `fitplan_circuit_scores_v1:${userId}`

/**
 * CIRCUIT SETS ARE NUMBERED FROM HERE (22 Dec 2026): a station of a lift that is ALSO on the plan took that lift's own set
 * numbers, so a light circuit ticked the plan's rows and a score could delete a real set. Clear of any number a card gives.
 */
export const CIRCUIT_SET_FROM = 101
/** Is this one of the circuit band's own numbers (never a plan's, an added set's or his own workout's). */
export const isCircuitNumber = (setNumber: number): boolean => setNumber >= CIRCUIT_SET_FROM


/**
 * HIS OWN WORKOUT'S SETS ARE NUMBERED FROM HERE (23 Dec 2026), for the circuit band's reason. They ran on after the day's
 * logged sets, so on a plan day a hotel workout's three squats were sets 1 to 3 of that lift: the plan's own rows read
 * ticked, its session read started and "not finished", and ticking the plan's set 1 would have written over his. The
 * number travels with the set, so another phone, and next month, still knows whose it was (own-day.ts asks).
 */
export const OWN_SET_FROM = 51
/** Is this one of his own workouts' numbers: clear of the plan's and the sets added to it, below the circuits'. */
export const isOwnNumber = (setNumber: number): boolean => setNumber >= OWN_SET_FROM && setNumber < CIRCUIT_SET_FROM

/** A set's number as he counts it: his own workout's sets and a circuit's from 1, never "set 51" (25 Dec 2026). */
export const saidSetNumber = (n: number): number => (isCircuitNumber(n) ? n - CIRCUIT_SET_FROM + 1 : isOwnNumber(n) ? n - OWN_SET_FROM + 1 : n)
/** ...in words, for him and for the coach: "Set 2", "Set 1 of your own workout", "Circuit set 3". */
export const saidSet = (n: number): string => (isCircuitNumber(n) ? `Circuit set ${saidSetNumber(n)}` : isOwnNumber(n) ? `Set ${saidSetNumber(n)} of your own workout` : `Set ${n}`)

const markKey = (date: string, exerciseId: string, setNumber: number) => `${date}|${exerciseId}|${setNumber}`

interface MarksOnly { deleted?: boolean; circuitSets?: { date: string; exerciseId: string; setNumber: number }[] }

/** The marks every score holds, as a set to ask. */
function circuitMarksOf(records: readonly MarksOnly[]): Set<string> {
  const out = new Set<string>()
  for (const r of records) if (!r.deleted) for (const m of r.circuitSets ?? []) out.add(markKey(m.date, m.exerciseId, m.setNumber))
  return out
}

/** The marks as this phone holds them now, parsed once until they change (every set row read asks). */
let kept: { raw: string; marks: Set<string> } = { raw: '[]', marks: new Set() }
function marksNow(userId: string): Set<string> {
  try {
    const raw = globalThis.localStorage?.getItem(CIRCUIT_SCORES_KEY(userId)) ?? '[]'
    if (raw !== kept.raw) {
      const parsed = JSON.parse(raw)
      kept = { raw, marks: circuitMarksOf(Array.isArray(parsed) ? parsed as MarksOnly[] : []) }
    }
    return kept.marks
  } catch {
    return new Set()
  }
}

/** A set row as the readers see it (server row or phone view). */
export interface SetRowLike { circuit?: boolean | null; date?: string | null; completed_at?: string | null; exercise_id?: string | null; set_number?: number | null }

/** IS THIS A CIRCUIT SET (pure): its own mark, else the scores' record of it. */
function isCircuitSetIn(row: SetRowLike, marks: ReadonlySet<string>): boolean {
  if (row.circuit === true) return true
  const date = row.date ?? row.completed_at?.slice(0, 10) ?? null
  if (!date || !row.exercise_id || row.set_number == null) return false
  return marks.has(markKey(date, row.exercise_id, row.set_number))
}

/**
 * IS THIS A CIRCUIT SET: the one reader every progression reader asks (the card's next weight, last time's numbers, the
 * testing week's and the block build-up's sweeps). A timed station under fatigue is not a strength test.
 */
export function isCircuitSet(row: SetRowLike, userId: string | null | undefined): boolean {
  if (row.circuit === true) return true
  if (!userId) return false
  return isCircuitSetIn(row, marksNow(userId))
}

/** The sets a progression reader may use: every row that is not a circuit set (one rule, isCircuitSet). */
export function progressionSets<R extends SetRowLike>(rows: readonly R[], userId: string | null | undefined): R[] {
  const marks = userId ? marksNow(userId) : new Set<string>()
  return rows.filter(r => !isCircuitSetIn(r, marks))
}

/** A day's sets by date, circuit sets taken out (the testing week's and the block build-up's sweeps). */
export function progressionSetsByDate<R extends SetRowLike>(byDate: ReadonlyMap<string, readonly R[]>, userId: string | null | undefined): Map<string, R[]> {
  return new Map([...byDate].map(([d, rows]) => [d, progressionSets(rows, userId)]))
}

/**
 * THE MARK FOLLOWS THE ROW (22 Dec 2026): a set saved that is not a circuit's, or a set deleted, under a marked number
 * takes that number off its score (one taken off too, whose Undo writes its sets back), so a score can never delete,
 * replace or hide a real set. True when a mark was let go.
 */
export function letGoOfMark(userId: string, date: string, exerciseId: string, setNumber: number): boolean {
  const isIt = (m: { date: string; exerciseId: string; setNumber: number }) => m.date === date && m.exerciseId === exerciseId && m.setNumber === setNumber
  try {
    const all = JSON.parse(globalThis.localStorage?.getItem(CIRCUIT_SCORES_KEY(userId)) ?? '[]') as (MarksOnly & { updatedAt?: string })[]
    if (!Array.isArray(all) || !all.some(r => r.circuitSets?.some(isIt))) return false
    const updatedAt = new Date().toISOString()
    globalThis.localStorage?.setItem(CIRCUIT_SCORES_KEY(userId), JSON.stringify(
      all.map(r => (r.circuitSets?.some(isIt) ? { ...r, circuitSets: r.circuitSets.filter(m => !isIt(m)), updatedAt } : r))))
    return true
  } catch {
    return false
  }
}
