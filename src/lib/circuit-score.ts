// ---------------------------------------------------------------------------
// A CIRCUIT'S SCORE (his request 19 Dec 2026, "build the circuit scoring after the current work"; Builder C1;
// docs/plans/circuit-scoring.md).
//
// At the end of a designed circuit he saves ONE score in one tap, pre-filled from the timer: rounds + reps for an AMRAP,
// the time for a For Time (or capped, with the rounds done), the rounds completed for an EMOM or a rounds circuit. It is
// kept with the workout and read back beside last time's score for the same workout ("Last time 5 + 12 · today 6 + 3"),
// never with a judgement word, and a first time says nothing about last time. After the score, each station may be
// written down in its own unit (reps, kg × reps, seconds, kcal, metres), pre-filled from the design, never required.
//
// A WEIGHTED STATION IS A CIRCUIT SET (the lead's CSCS call, 19 Dec 2026, the same rule as his own workouts, W6 item 9):
// it goes to the lift's history and counts for personal bests (a reps best at that weight, or a heavier weight), but a
// timed station under fatigue is not a strength test, so it never drives the card's next weight or the forecast.
// isCircuitSet is the ONE reader; every progression reader asks it and skips what it marks.
//
// THE PHONE FIRST, THE TABLE WHERE PHONES MEET (own-workout-plans.ts's pattern): a score lands on the phone at once and
// is sent to `circuit_scores` when it can. Before the migration the table is missing and everything still works on the
// phone that saved it; the score's own record of its circuit sets is then what marks them.
// ---------------------------------------------------------------------------
import { supabase } from './supabase'

export type CircuitFormat = 'rounds' | 'amrap' | 'emom' | 'fortime'

export type CircuitScore =
  | { kind: 'amrap'; rounds: number; reps: number }
  | { kind: 'fortime'; seconds: number; capped?: false }
  | { kind: 'fortime'; capped: true; capSeconds: number; rounds: number }
  | { kind: 'rounds'; rounds: number; of: number | null }

export type StationUnit = 'reps' | 'kg_reps' | 'seconds' | 'kcal' | 'metres'

/** One station as he wrote it down (all optional): its unit, its number, and a weight for kg × reps. */
export interface StationEntry {
  name: string
  unit: StationUnit
  value: number | null
  kg?: number | null
}

/** A logged circuit set: the date, the lift and the set number it was saved under. */
export interface CircuitSetMark { date: string; exerciseId: string; setNumber: number }

export interface CircuitScoreRecord {
  id: string
  /** The same workout, whenever it is done: its format and its stations in order (sameWorkoutKey). */
  key: string
  name: string
  date: string
  format: CircuitFormat
  score: CircuitScore
  stations: StationEntry[]
  circuitSets: CircuitSetMark[]
  updatedAt: string
  deleted?: boolean
}

/** THE SAME WORKOUT: its format and its stations in order. A weekly one and the same design asked again match. */
export function sameWorkoutKey(format: CircuitFormat, stations: readonly string[]): string {
  return `${format}|${stations.map(s => s.trim().toLowerCase()).join('|')}`
}

const mmss = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** The score as he reads it: "6 + 3", "6 rounds", "14:32", "capped at 20:00, 4 rounds", "8 of 10 rounds". */
export function scoreLine(score: CircuitScore): string {
  if (score.kind === 'amrap') return score.reps > 0 ? `${score.rounds} + ${score.reps}` : `${score.rounds} ${score.rounds === 1 ? 'round' : 'rounds'}`
  if (score.kind === 'fortime') return score.capped ? `capped at ${mmss(score.capSeconds)}, ${score.rounds} ${score.rounds === 1 ? 'round' : 'rounds'}` : mmss(score.seconds)
  return score.of != null ? `${score.rounds} of ${score.of} rounds` : `${score.rounds} ${score.rounds === 1 ? 'round' : 'rounds'}`
}

/**
 * TODAY BESIDE LAST TIME, never a judgement (no "better", "worse", "PB", "well done"): "Last time 5 + 12 · today 6 + 3".
 * A first time says nothing about last time: "Today 6 + 3".
 */
export function compareLine(last: CircuitScore | null, today: CircuitScore): string {
  return last ? `Last time ${scoreLine(last)} · today ${scoreLine(today)}` : `Today ${scoreLine(today)}`
}

/** Last time's score for the same workout: the newest other record with its key, on or before the date. */
export function lastScoreFor(records: readonly CircuitScoreRecord[], key: string, date: string, excludeId?: string): CircuitScoreRecord | null {
  const same = records.filter(r => !r.deleted && r.key === key && r.id !== excludeId && r.date <= date)
  same.sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt))
  return same[0] ?? null
}

/** A score that can be saved: whole, non-negative numbers, and something done. */
export function scoreIsValid(score: CircuitScore): boolean {
  const whole = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n <= max
  if (score.kind === 'amrap') return whole(score.rounds, 200) && whole(score.reps, 500) && score.rounds + score.reps > 0
  if (score.kind === 'fortime') return score.capped ? whole(score.rounds, 50) && score.capSeconds > 0 : score.seconds > 0 && score.seconds <= 4 * 3600
  return whole(score.rounds, 200) && score.rounds > 0 && (score.of == null || score.rounds <= score.of)
}

// ---------------------------------------------------------------------------
// THE CIRCUIT-SET READER. One mark, two sources: the set row's own `circuit` column (after the migration), or the
// phone's record of the circuit sets its scores logged (before it, and on the phone that saved them).
// ---------------------------------------------------------------------------
const markKey = (date: string, exerciseId: string, setNumber: number) => `${date}|${exerciseId}|${setNumber}`

/** The marks every score holds, as a set to ask. */
function circuitMarksOf(records: readonly CircuitScoreRecord[]): Set<string> {
  const out = new Set<string>()
  for (const r of records) if (!r.deleted) for (const m of r.circuitSets) out.add(markKey(m.date, m.exerciseId, m.setNumber))
  return out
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
 * forecast's anchor). Personal bests and history never ask it: a circuit set counts there.
 */
export function isCircuitSet(row: SetRowLike, userId: string | null | undefined): boolean {
  if (row.circuit === true) return true
  if (!userId) return false
  return isCircuitSetIn(row, circuitMarksOf(readLocal(userId)))
}

/** The sets a progression reader may use: every row that is not a circuit set (one rule, isCircuitSet). */
export function progressionSets<R extends SetRowLike>(rows: readonly R[], userId: string | null | undefined): R[] {
  return rows.filter(r => !isCircuitSet(r, userId))
}

/** A day's sets by date, circuit sets taken out (the testing week's and the block build-up's sweeps). */
export function progressionSetsByDate<R extends SetRowLike>(byDate: ReadonlyMap<string, readonly R[]>, userId: string | null | undefined): Map<string, R[]> {
  return new Map([...byDate].map(([d, rows]) => [d, progressionSets(rows, userId)]))
}

// ---------------------------------------------------------------------------
// THE STORE: phone first, the table where phones meet.
// ---------------------------------------------------------------------------
const KEY = (userId: string) => `fitplan_circuit_scores_v1:${userId}`
const listeners = new Set<() => void>()

function isRecord(x: unknown): x is CircuitScoreRecord {
  const r = x as CircuitScoreRecord
  return !!r && typeof r.id === 'string' && typeof r.key === 'string' && typeof r.date === 'string' && !!r.score && Array.isArray(r.circuitSets)
}

function readLocal(userId: string): CircuitScoreRecord[] {
  try {
    const parsed = JSON.parse(globalThis.localStorage?.getItem(KEY(userId)) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isRecord) : []
  } catch {
    return []
  }
}

function writeLocal(userId: string, records: CircuitScoreRecord[]): boolean {
  try {
    globalThis.localStorage?.setItem(KEY(userId), JSON.stringify(records))
  } catch {
    return false
  }
  listeners.forEach(fn => fn())
  return true
}

/** His circuit scores, newest first, removed ones left out. */
export function circuitScores(userId: string): CircuitScoreRecord[] {
  return readLocal(userId).filter(r => !r.deleted).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt))
}

let seq = 0
export function newScoreId(): string { seq += 1; return `score-${Date.now().toString(36)}-${seq}-${Math.random().toString(36).slice(2, 6)}` }

/** Saves a score on the phone (false when the phone would not take it) and sends it to the table when it can. */
export function putCircuitScore(userId: string, record: CircuitScoreRecord): boolean {
  const all = readLocal(userId).filter(r => r.id !== record.id)
  if (!writeLocal(userId, [...all, record])) return false
  void pushScore(userId, record)
  return true
}

/** Takes a score off (a tombstone, so another phone does not copy it back). */
export function removeCircuitScore(userId: string, id: string, nowIso: string): boolean {
  const all = readLocal(userId)
  const at = all.find(r => r.id === id)
  if (!at) return false
  const gone = { ...at, deleted: true, updatedAt: nowIso }
  if (!writeLocal(userId, [...all.filter(r => r.id !== id), gone])) return false
  void pushScore(userId, gone)
  return true
}

/** The table's row for a record. */
function scoreRow(userId: string, r: CircuitScoreRecord): Record<string, unknown> {
  return {
    id: r.id, user_id: userId, workout_key: r.key, workout_name: r.name, date: r.date, format: r.format,
    score: r.score, stations: r.stations, circuit_sets: r.circuitSets, deleted: !!r.deleted, updated_at: r.updatedAt,
  }
}

/** A table row back to a record (any shape the table may hold: read with select('*')). */
function recordFromRow(row: Record<string, unknown>): CircuitScoreRecord | null {
  const r = {
    id: String(row.id ?? ''), key: String(row.workout_key ?? ''), name: String(row.workout_name ?? ''), date: String(row.date ?? '').slice(0, 10),
    format: (row.format as CircuitFormat) ?? 'rounds', score: row.score as CircuitScore, stations: Array.isArray(row.stations) ? row.stations as StationEntry[] : [],
    circuitSets: Array.isArray(row.circuit_sets) ? row.circuit_sets as CircuitSetMark[] : [], updatedAt: String(row.updated_at ?? ''), deleted: row.deleted === true,
  }
  return r.id && r.key && r.date && r.score ? r : null
}

async function pushScore(userId: string, r: CircuitScoreRecord): Promise<void> {
  try {
    await supabase.from('circuit_scores').upsert(scoreRow(userId, r), { onConflict: 'id' })
  } catch { /* no signal, or the table is not there yet: the phone holds it */ }
}

/** Merges the table into the phone by id, the newer edit winning; a missing table or no signal leaves the phone's copy. */
export async function syncCircuitScores(userId: string): Promise<void> {
  try {
    const { data, error } = await supabase.from('circuit_scores').select('*').eq('user_id', userId)
    if (error || !Array.isArray(data)) return
    const mine = new Map(readLocal(userId).map(r => [r.id, r]))
    let changed = false
    for (const row of data as Record<string, unknown>[]) {
      const r = recordFromRow(row)
      if (!r) continue
      const have = mine.get(r.id)
      if (!have || r.updatedAt > have.updatedAt) { mine.set(r.id, r); changed = true }
    }
    if (changed) writeLocal(userId, [...mine.values()])
  } catch { /* the phone's copy stands */ }
}

// ---------------------------------------------------------------------------
// A SCORE HE SAYS (the coach's half, item 6): read from HIS words by the app, never the model's numbers.
// ---------------------------------------------------------------------------
const WORD_NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 }
const N = String.raw`(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)`
const num = (s: string) => WORD_NUM[s] ?? Number(s)

/**
 * THE SCORE IN HIS WORDS for a workout of this format, or null when his words hold none (or two different ones):
 *   - AMRAP: "6 rounds plus 3", "6 rounds and 3 reps", "6 + 3", "6 rounds" (reps 0);
 *   - For Time: "in 14:32", "14 minutes 32", "took 14 min 32 s", "capped at 4 rounds" / "hit the cap ... 4 rounds";
 *   - EMOM and rounds: "8 rounds", "all 10 rounds", "8 of 10".
 */
export function scoreSaid(message: string | null | undefined, format: CircuitFormat, roundsOf: number | null = null, capSeconds: number | null = null): CircuitScore | null {
  const t = String(message ?? '').toLowerCase().replace(/[’']/g, "'")
  if (format === 'fortime') {
    const capped = /\b(?:capped|hit\s+the\s+(?:time\s+)?cap|ran\s+out\s+of\s+time|didn'?t\s+finish|time\s+cap)\b/.test(t)
    if (capped) {
      const r = new RegExp(String.raw`\b${N}\s+rounds?\b`).exec(t)
      return r && capSeconds ? { kind: 'fortime', capped: true, capSeconds, rounds: num(r[1]) } : null
    }
    const clock = /\b(\d{1,2}):([0-5]\d)\b/.exec(t)
    if (clock) return { kind: 'fortime', seconds: Number(clock[1]) * 60 + Number(clock[2]) }
    const words = /\b(\d{1,2})\s*(?:m|mins?|minutes?)\s*(?:and\s+)?(\d{1,2})?\s*(?:s|secs?|seconds?)?\b/.exec(t)
    if (words && /\b(?:in|took|done|finished|time|clocked|did\s+it)\b/.test(t)) return { kind: 'fortime', seconds: Number(words[1]) * 60 + Number(words[2] ?? 0) }
    return null
  }
  if (format === 'amrap') {
    const plus = new RegExp(String.raw`\b${N}\s*(?:rounds?)?\s*(?:\+|plus|and)\s*${N}(?:\s*(?:reps?|extra))?\b`).exec(t)
    if (plus && (/\+|plus/.test(plus[0]) || /reps?|extra/.test(plus[0]) || /rounds?/.test(plus[0]))) return { kind: 'amrap', rounds: num(plus[1]), reps: num(plus[2]) }
    const r = new RegExp(String.raw`\b${N}\s+(?:full\s+)?rounds?\b`).exec(t)
    return r ? { kind: 'amrap', rounds: num(r[1]), reps: 0 } : null
  }
  const of = new RegExp(String.raw`\b${N}\s+(?:out\s+)?of\s+(?:the\s+)?${N}\b`).exec(t)
  if (of) return { kind: 'rounds', rounds: num(of[1]), of: num(of[2]) }
  if (/\b(?:all|every)\s+(?:of\s+)?(?:the\s+)?(?:\d{1,2}\s+)?(?:rounds?|minutes?)\b|\bfinished\s+(?:it|the\s+(?:circuit|emom|workout))\b/.test(t) && roundsOf) return { kind: 'rounds', rounds: roundsOf, of: roundsOf }
  const r = new RegExp(String.raw`\b${N}\s+(?:rounds?|minutes?)\b`).exec(t)
  return r ? { kind: 'rounds', rounds: num(r[1]), of: roundsOf } : null
}

// ---------------------------------------------------------------------------
// THE ROUND TIMER FOR A DESIGNED CIRCUIT (item 1): each format run honestly, tagged with the workout's name and day so
// its end opens the score (the planned tag, planned-rounds.ts's rule).
// ---------------------------------------------------------------------------
export interface CircuitOnDay {
  name: string
  date: string
  stations: number
  rounds: number
  workSeconds: number
  restSeconds: number
  names?: string[]
  kg?: (number | null)[]
  scored?: { format: 'amrap' | 'emom' | 'fortime'; names: string[]; targets: string[]; blockMinutes: number }
}

/**
 * THE ROUND CONFIG FOR IT: an AMRAP counts down its minutes with a tally; an EMOM is a minute a station in turn; a For
 * Time counts up to its cap; a rounds circuit runs every station as work and rest. Every one names its stations.
 */
export function circuitRoundConfig(c: CircuitOnDay, leadInSeconds: number): import('./timer-engine').RoundConfig {
  const planned = { activity: c.name, date: c.date }
  const stationKg = c.kg && c.kg.some(k => k != null) ? { stationKg: c.kg } : {}
  const s = c.scored
  if (s?.format === 'amrap') return { rounds: 1, workSeconds: s.blockMinutes * 60, restSeconds: 0, style: 'amrap', stations: s.names, targets: s.targets, leadInSeconds, planned, ...stationKg }
  if (s?.format === 'fortime') return { rounds: 1, workSeconds: s.blockMinutes * 60, restSeconds: 0, style: 'fortime', stations: s.names, targets: s.targets, leadInSeconds, planned, roundsTarget: c.rounds, ...stationKg }
  if (s?.format === 'emom') return { rounds: s.blockMinutes, workSeconds: 60, restSeconds: 0, style: 'emom', stations: s.names, targets: s.targets, leadInSeconds, planned, ...stationKg }
  return { rounds: c.stations * c.rounds, workSeconds: c.workSeconds, restSeconds: c.restSeconds, leadInSeconds, planned, ...(c.names ? { stations: c.names } : {}), ...stationKg }
}

/** The format a round config is, for its score. */
export function circuitFormatOf(config: { style?: string } | null | undefined): CircuitFormat {
  return config?.style === 'amrap' || config?.style === 'emom' || config?.style === 'fortime' ? config.style : 'rounds'
}

/**
 * THE SCORE THE TIMER HANDS OVER, so one tap saves it (item 2): the AMRAP's tally (reps 0, his to add), the For Time's
 * time (or capped at its cap, rounds his to add), the EMOM's or circuit's rounds done. EMOM rounds are its minutes.
 */
export function scoreFromTimer(config: import('./timer-engine').RoundConfig, summary: { scored?: { elapsedSeconds: number; tally: number }; endedEarly?: { done: number; of: number } } | null): CircuitScore {
  const format = circuitFormatOf(config)
  if (format === 'amrap') return { kind: 'amrap', rounds: summary?.scored?.tally ?? 0, reps: 0 }
  if (format === 'fortime') {
    const secs = summary?.scored?.elapsedSeconds ?? config.workSeconds
    return secs >= config.workSeconds ? { kind: 'fortime', capped: true, capSeconds: config.workSeconds, rounds: 0 } : { kind: 'fortime', seconds: secs }
  }
  const stationsPer = format === 'rounds' ? Math.max(1, config.stations?.length ?? 1) : 1
  const of = Math.round(config.rounds / stationsPer)
  const done = summary?.endedEarly ? Math.floor(summary.endedEarly.done / stationsPer) : of
  return { kind: 'rounds', rounds: done, of }
}

// ---------------------------------------------------------------------------
// EACH STATION, OPTIONAL (item 3), AND THE CIRCUIT SETS IT LOGS (item 4).
// ---------------------------------------------------------------------------
/** A station's unit and pre-fill from the design's target ("12 reps", "10 kcal", "250 m", "30 s", "50 skips") and weight. */
function stationEntryFor(name: string, target: string | undefined, kg: number | null | undefined, timedSeconds: number | null): StationEntry {
  const n = target ? Number((/(\d+)/.exec(target) ?? [])[1] ?? NaN) : NaN
  const v = Number.isFinite(n) ? n : null
  if (target && /\bkcal\b/.test(target)) return { name, unit: 'kcal', value: v }
  if (target && /\d\s*m$/.test(target)) return { name, unit: 'metres', value: v }
  if (target && /\d\s*s$/.test(target)) return { name, unit: 'seconds', value: v }
  if (kg != null) return { name, unit: 'kg_reps', value: target ? v : null, kg }
  if (target) return { name, unit: 'reps', value: v }
  // A rounds circuit names no target: a timed station is its seconds; reps are his to count.
  return timedSeconds != null && /plank|hold|hang/i.test(name) ? { name, unit: 'seconds', value: timedSeconds } : { name, unit: 'reps', value: null }
}

/** Every station's entry for the round that ran. */
export function stationEntriesFor(config: import('./timer-engine').RoundConfig): StationEntry[] {
  const names = config.stations ?? []
  const timed = circuitFormatOf(config) === 'rounds' ? config.workSeconds : null
  return names.map((n, k) => stationEntryFor(n, config.targets?.[k], config.stationKg?.[k] ?? null, timed))
}

/** The unit's words beside its box. */
export const STATION_UNIT_WORD: Record<StationUnit, string> = { reps: 'reps', kg_reps: 'kg ×', seconds: 'sec', kcal: 'kcal', metres: 'm' }

/**
 * WHOLE ROUNDS OF STATION k DONE, for its sets in history: an AMRAP's rounds, a For Time's rounds (its target, or the
 * rounds at the cap), an EMOM's minutes on that station, a rounds circuit's rounds. At most 10.
 */
function roundsOfStation(config: import('./timer-engine').RoundConfig, score: CircuitScore, k: number): number {
  const stations = Math.max(1, config.stations?.length ?? 1)
  let n = 0
  if (score.kind === 'amrap') n = score.rounds
  else if (score.kind === 'fortime') n = score.capped ? score.rounds : config.roundsTarget ?? 1
  else if (circuitFormatOf(config) === 'emom') n = Math.floor(score.rounds / stations) + (k < score.rounds % stations ? 1 : 0)
  else n = score.rounds
  return Math.max(0, Math.min(10, n))
}

export interface PlannedCircuitSet { exerciseId: string; exerciseName: string; setNumber: number; weightKg: number; reps: number }

/**
 * THE CIRCUIT SETS A SCORE LOGS (item 4): one set a whole round for every station written down as kg × reps (both
 * numbers there), numbered after the sets that lift already has that day (never over the plan's), each marked circuit.
 * "Each side" counts the reps of one side. A station the catalogue does not know logs nothing.
 */
export function planCircuitSets(args: {
  config: import('./timer-engine').RoundConfig
  score: CircuitScore
  entries: readonly StationEntry[]
  idOf: (name: string) => string | null
  takenOn: (exerciseId: string) => readonly number[]
}): PlannedCircuitSet[] {
  const out: PlannedCircuitSet[] = []
  args.entries.forEach((e, k) => {
    if (e.unit !== 'kg_reps' || e.kg == null || !(e.kg > 0) || e.value == null || !(e.value > 0)) return
    const id = args.idOf(e.name)
    if (!id) return
    const rounds = roundsOfStation(args.config, args.score, k)
    const taken = [...args.takenOn(id), ...out.filter(o => o.exerciseId === id).map(o => o.setNumber)]
    let next = (taken.length > 0 ? Math.max(...taken) : 0) + 1
    for (let r = 0; r < rounds; r++) out.push({ exerciseId: id, exerciseName: e.name, setNumber: next++, weightKg: e.kg, reps: Math.round(e.value) })
  })
  return out
}
