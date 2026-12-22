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
import { CIRCUIT_SCORES_KEY as KEY, CIRCUIT_SET_FROM, isCircuitNumber } from './circuit-sets'
import { DESIGNER_WORDS } from './designer-words'
import type { EffortKey } from './cardio-effort'
import { readCircuitNote } from './circuit-note'

export type CircuitFormat = 'rounds' | 'amrap' | 'emom' | 'fortime'

export type CircuitScore =
  | { kind: 'amrap'; rounds: number; reps: number }
  | { kind: 'fortime'; seconds: number; capped?: false }
  | { kind: 'fortime'; capped: true; capSeconds: number; rounds: number }
  /** `moves`: ended inside a round, the moves done of that round's, or, for a class (its first moves over before the next),
   *  of all of them. `minutes`: an EMOM, whose rounds are its minutes. */
  | { kind: 'rounds'; rounds: number; of: number | null; moves?: { done: number; of: number }; minutes?: true }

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
  /** What was run: the length and rounds (so last time compares like with like), the effort he gave and the minutes. In
   *  the table it rides inside `score` (no column for it); absent on a score saved before 22 Dec 2026. */
  run?: CircuitRun
  updatedAt: string
  deleted?: boolean
}

/** The round a score came from, enough to open it again and to say how long it was. */
export interface CircuitRun {
  names: string[]
  intervals: number
  workSeconds: number
  restSeconds: number
  roundsTarget?: number
  targets?: string[]
  stationKg?: (number | null)[]
  stationOrder?: number[]
  effort: EffortKey | null
  minutes: number
  /** The minutes are the timer's own, so a changed score keeps them. */
  timed?: boolean
  /** The plan's own effort for it, when it was the plan's finisher (RPE 7 otherwise). */
  prescribedRpe?: number
}

/** THE SAME WORKOUT: its format and its stations in order. A weekly one and the same design asked again match. */
export function sameWorkoutKey(format: CircuitFormat, stations: readonly string[]): string {
  return `${format}|${stations.map(s => s.trim().toLowerCase()).join('|')}`
}

const mmss = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** The score as he reads it: "6 + 3", "6 rounds", "14:32", "capped at 20:00, 4 rounds", "8 of 10 rounds", "3 of 5 moves",
 *  "1 of 3 rounds + 2 moves", "9 of 14 minutes". */
export function scoreLine(score: CircuitScore): string {
  if (score.kind === 'amrap') return score.reps > 0 ? `${score.rounds} + ${score.reps}` : `${score.rounds} ${score.rounds === 1 ? 'round' : 'rounds'}`
  if (score.kind === 'fortime') return score.capped ? `capped at ${mmss(score.capSeconds)}, ${score.rounds} ${score.rounds === 1 ? 'round' : 'rounds'}` : mmss(score.seconds)
  const moves = score.moves && score.moves.done > 0 ? score.moves : null
  if (moves && score.rounds === 0) return `${moves.done} of ${moves.of} moves`
  const noun = score.minutes ? 'minute' : 'round'
  const line = score.of != null ? `${score.rounds} of ${score.of} ${noun}s` : `${score.rounds} ${score.rounds === 1 ? noun : `${noun}s`}`
  return moves ? `${line} + ${moves.done} ${moves.done === 1 ? 'move' : 'moves'}` : line
}

type Config = import('./timer-engine').RoundConfig

/** What a score keeps of the round it came from. */
export function runOf(config: Config, effort: EffortKey | null, minutes: number): CircuitRun {
  return {
    names: [...(config.stations ?? [])], intervals: config.rounds, workSeconds: config.workSeconds, restSeconds: config.restSeconds,
    ...(config.roundsTarget ? { roundsTarget: config.roundsTarget } : {}), ...(config.targets ? { targets: [...config.targets] } : {}),
    ...(config.stationKg ? { stationKg: [...config.stationKg] } : {}), ...(config.stationOrder ? { stationOrder: [...config.stationOrder] } : {}),
    effort, minutes,
  }
}

/** The round a saved score came from, so it can be opened and changed on any screen; null when it kept none. */
export function configOfRecord(r: CircuitScoreRecord): Config | null {
  const run = r.run
  if (!run) return null
  return {
    rounds: run.intervals, workSeconds: run.workSeconds, restSeconds: run.restSeconds, ...(r.format === 'rounds' ? {} : { style: r.format }),
    stations: run.names, ...(run.targets ? { targets: run.targets } : {}), ...(run.stationKg ? { stationKg: run.stationKg } : {}),
    ...(run.stationOrder ? { stationOrder: run.stationOrder } : {}), ...(run.roundsTarget ? { roundsTarget: run.roundsTarget } : {}),
    planned: { activity: r.name, date: r.date },
  }
}

const lengthWords = (seconds: number) => (seconds >= 60 && seconds % 60 === 0 ? `${seconds / 60} ${seconds === 60 ? 'minute' : 'minutes'}` : `${seconds}s`)

/**
 * HOW LONG IT WAS (the audit of 22 Dec 2026): two scores compare only at the same length and rounds. An AMRAP's and an
 * EMOM's minutes, a For Time's rounds (its cap only decides where it stops), a circuit's rounds and its on and off
 * seconds. Null when nothing was kept.
 */
export function circuitLength(format: CircuitFormat, run: Pick<CircuitRun, 'names' | 'intervals' | 'workSeconds' | 'restSeconds' | 'roundsTarget'> | null | undefined): string | null {
  if (!run) return null
  if (format === 'amrap') return lengthWords(run.workSeconds)
  if (format === 'emom') return lengthWords(run.intervals * run.workSeconds)
  const rounds = format === 'fortime' ? run.roundsTarget ?? null : Math.round(run.intervals / Math.max(1, run.names.length))
  if (!rounds) return null
  const word = `${rounds} ${rounds === 1 ? 'round' : 'rounds'}`
  return format === 'fortime' ? word : `${word} of ${run.workSeconds}s on${run.restSeconds > 0 ? `, ${run.restSeconds}s off` : ''}`
}

/** Last time's score beside today's: comparable when both lengths are known and the same. */
export interface LastScore { score: CircuitScore; length: string | null; same: boolean }

/**
 * TODAY BESIDE LAST TIME, never a judgement (no "better", "worse", "PB", "well done"): "Last time 5 + 12 · today 6 + 3".
 * A first time says nothing about last time: "Today 6 + 3". A DIFFERENT LENGTH IS SAID PLAINLY, both ends: "Last time, 10
 * minutes: 5 rounds · today, 18 minutes: 8 rounds"; one whose length was never kept says that.
 */
export function compareLine(last: LastScore | null, today: CircuitScore, todayLength: string | null = null): string {
  if (!last) return `Today ${scoreLine(today)}`
  if (last.same) return `Last time ${scoreLine(last.score)} · today ${scoreLine(today)}`
  return `Last time${last.length ? `, ${last.length}` : ' (its length was not kept)'}: ${scoreLine(last.score)} · today${todayLength ? `, ${todayLength}` : ''}: ${scoreLine(today)}`
}

/**
 * Last time's score for the same workout: the newest other record with its key, on or before the date. One of the SAME
 * LENGTH wins over a newer one of another length, because only that one compares.
 */
export function lastScoreFor(records: readonly CircuitScoreRecord[], key: string, date: string, length: string | null, excludeId?: string): LastScore | null {
  const same = records.filter(r => !r.deleted && r.key === key && r.id !== excludeId && r.date <= date)
  same.sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt))
  const of = (r: CircuitScoreRecord) => circuitLength(r.format, r.run)
  const best = same.find(r => length != null && of(r) === length) ?? same[0]
  return best ? { score: best.score, length: of(best), same: length != null && of(best) === length } : null
}

/** The score already saved for this workout on this day: it has one, so saving again changes it. */
export function scoreOnDay(records: readonly CircuitScoreRecord[], name: string, date: string, key: string): CircuitScoreRecord | null {
  return records.find(r => !r.deleted && r.date === date && r.name === name && r.key === key) ?? null
}

/** The score a day's log belongs to: its name and day, and its own score where two workouts that day share a name. */
export function scoreForLog(records: readonly CircuitScoreRecord[], log: { date: string; activity_name: string; notes?: string | null }): CircuitScoreRecord | null {
  const of = records.filter(r => r.date === log.date && r.name === log.activity_name)
  const said = readCircuitNote(log.notes)?.score
  return of.find(r => scoreLine(r.score) === said) ?? of[0] ?? null
}

/**
 * THE MINUTES A SCORE LOGS: the timer's own when it ran; a For Time's are its time (or its cap); by hand, the timer's own
 * rule, work and the rests between (15 on the timer was 10 by hand, the rests left out).
 */
export function circuitMinutes(config: Config, score: CircuitScore, timerMinutes: number | null): number {
  if (score.kind === 'fortime') return Math.max(1, Math.round((score.capped ? score.capSeconds : score.seconds) / 60))
  if (timerMinutes != null) return Math.max(1, timerMinutes)
  const intervals = score.kind === 'rounds' ? intervalsDone(config, score) : config.rounds
  return Math.max(1, Math.round((intervals * config.workSeconds + Math.max(0, intervals - 1) * config.restSeconds) / 60))
}

/** How many of the timer's intervals a rounds score covers: whole rounds of every move, and the moves past them. */
function intervalsDone(config: Config, score: Extract<CircuitScore, { kind: 'rounds' }>): number {
  const perRound = config.style === 'emom' ? 1 : Math.max(1, config.stations?.length ?? 1)
  return Math.min(config.rounds, score.rounds * perRound + (score.moves?.done ?? 0))
}

/** Runs its first moves over before the next ones (a class), so a part-done one is counted in moves, never in rounds. */
export const countsInMoves = (config: Pick<Config, 'stationOrder'>): boolean => !!config.stationOrder

/** A score that can be saved: whole, non-negative numbers, and something done. */
export function scoreIsValid(score: CircuitScore): boolean {
  const whole = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n <= max
  if (score.kind === 'amrap') return whole(score.rounds, 200) && whole(score.reps, 500) && score.rounds + score.reps > 0
  if (score.kind === 'fortime') return score.capped ? whole(score.rounds, 50) && score.rounds > 0 && score.capSeconds > 0 : score.seconds > 0 && score.seconds <= 4 * 3600
  const moves = score.moves?.done ?? 0
  return whole(score.rounds, 200) && whole(moves, score.moves?.of ?? 0) && score.rounds + moves > 0 && (score.of == null || score.rounds + (moves > 0 ? 1 : 0) <= score.of)
}

// ---------------------------------------------------------------------------
// THE STORE: phone first, the table where phones meet.
// ---------------------------------------------------------------------------
const listeners = new Set<() => void>()
/** Told whenever a score is saved, changed or taken off on this phone. */
export function subscribeCircuitScores(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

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
  const at = readLocal(userId).find(r => r.id === id)
  return !!at && putCircuitScore(userId, { ...at, deleted: true, updatedAt: nowIso })
}

/** Scores taken off, newest first: putting a workout's log back brings its score back too. */
export function removedCircuitScores(userId: string): CircuitScoreRecord[] {
  return readLocal(userId).filter(r => r.deleted).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

/** The table's row for a record. */
function scoreRow(userId: string, r: CircuitScoreRecord): Record<string, unknown> {
  return {
    id: r.id, user_id: userId, workout_key: r.key, workout_name: r.name, date: r.date, format: r.format,
    score: r.run ? { ...r.score, run: r.run } : r.score, stations: r.stations, circuit_sets: r.circuitSets, deleted: !!r.deleted, updated_at: r.updatedAt,
  }
}

/** A table row back to a record (any shape the table may hold: read with select('*')). */
function recordFromRow(row: Record<string, unknown>): CircuitScoreRecord | null {
  const { run, ...score } = (row.score ?? {}) as CircuitScore & { run?: CircuitRun }
  const r: CircuitScoreRecord = {
    id: String(row.id ?? ''), key: String(row.workout_key ?? ''), name: String(row.workout_name ?? ''), date: String(row.date ?? '').slice(0, 10),
    format: (row.format as CircuitFormat) ?? 'rounds', score: score as CircuitScore, ...(run ? { run } : {}), stations: Array.isArray(row.stations) ? row.stations as StationEntry[] : [],
    circuitSets: Array.isArray(row.circuit_sets) ? row.circuit_sets as CircuitSetMark[] : [], updatedAt: String(row.updated_at ?? ''), deleted: row.deleted === true,
  }
  return r.id && r.key && r.date && r.score.kind ? r : null
}

async function pushScore(userId: string, r: CircuitScoreRecord): Promise<boolean> {
  try {
    const { error } = await supabase.from('circuit_scores').upsert(scoreRow(userId, r), { onConflict: 'id' })
    return !error
  } catch {
    return false // no signal, or the table is not there yet: the phone holds it, and syncCircuitScores sends it later
  }
}

/** Two stamps of one moment written differently ("...Z", "...+00:00") are the same moment. */
const stamp = (iso: string) => { const t = Date.parse(iso); return Number.isFinite(t) ? t : 0 }

/**
 * THE PHONE AND THE TABLE MET, BOTH WAYS, by id, the newer edit winning. A score saved with no signal is SENT here (the
 * audit of 22 Dec 2026: pushScore tried once and this only ever read, so it stayed on that phone for ever), whenever the
 * app opens or the signal returns (useCircuitScoreSync). A missing table or no signal leaves the phone's copy.
 */
export async function syncCircuitScores(userId: string): Promise<void> {
  try {
    const { data, error } = await supabase.from('circuit_scores').select('*').eq('user_id', userId)
    if (error || !Array.isArray(data)) return
    const there = new Map((data as Record<string, unknown>[]).flatMap(row => { const r = recordFromRow(row); return r ? [[r.id, r] as const] : [] }))
    // Read AFTER the wait: a score saved meanwhile is in it.
    const mine = readLocal(userId)
    const have = new Map(mine.map(r => [r.id, r]))
    const newer = [...there.values()].filter(r => { const h = have.get(r.id); return !h || stamp(r.updatedAt) > stamp(h.updatedAt) })
    if (newer.length > 0) writeLocal(userId, [...mine.filter(r => !newer.some(n => n.id === r.id)), ...newer])
    for (const r of mine) { const t = there.get(r.id); if (!t || stamp(r.updatedAt) > stamp(t.updatedAt)) await pushScore(userId, r) }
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
  const minutes = format === 'emom' ? { minutes: true as const } : {}
  const of = new RegExp(String.raw`\b${N}\s+(?:out\s+)?of\s+(?:the\s+)?${N}\b(\s+(?:moves|stations|exercises)\b)?`).exec(t)
  if (of?.[3]) return { kind: 'rounds', rounds: 0, of: roundsOf, moves: { done: num(of[1]), of: num(of[2]) } }
  if (of) return { kind: 'rounds', rounds: num(of[1]), of: num(of[2]), ...minutes }
  if (/\b(?:all|every)\s+(?:of\s+)?(?:the\s+)?(?:\d{1,2}\s+)?(?:rounds?|minutes?)\b|\bfinished\s+(?:it|the\s+(?:circuit|emom|workout))\b/.test(t) && roundsOf) return { kind: 'rounds', rounds: roundsOf, of: roundsOf, ...minutes }
  const r = new RegExp(String.raw`\b${N}\s+(?:rounds?|minutes?)\b`).exec(t)
  return r ? { kind: 'rounds', rounds: num(r[1]), of: roundsOf, ...minutes } : null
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

/**
 * WHAT THE CIRCUIT'S START PILL SAYS, read off the config the timer will run (his live report, 20 Dec 2026): a rounds
 * circuit as moves by rounds with its on and off seconds; an AMRAP, EMOM or For Time by its format and minutes. The
 * rounds are the timer's intervals divided by the moves, so the pill can never promise a shape the timer does not run.
 */
export function circuitPillShape(c: CircuitOnDay): string {
  const config = circuitRoundConfig(c, 0)
  const format = circuitFormatOf(config)
  if (format === 'emom') return DESIGNER_WORDS.pillScored('emom', config.rounds)
  if (format !== 'rounds') return DESIGNER_WORDS.pillScored(format, Math.round(config.workSeconds / 60))
  const moves = Math.max(1, config.stations?.length ?? c.stations)
  return DESIGNER_WORDS.pillRounds(moves, Math.max(1, Math.round(config.rounds / moves)), config.workSeconds, config.restSeconds)
}

/** The format a round config is, for its score. */
export function circuitFormatOf(config: { style?: string } | null | undefined): CircuitFormat {
  return config?.style === 'amrap' || config?.style === 'emom' || config?.style === 'fortime' ? config.style : 'rounds'
}

/**
 * THE SCORE THE TIMER HANDS OVER, so one tap saves it (item 2): the AMRAP's tally (reps 0, his to add), the For Time's
 * time (or capped at its cap, with the rounds he tapped), the EMOM's or circuit's rounds done. EMOM rounds are its minutes.
 * NO TIMER, NO GUESS (22 Dec 2026): a For Time logged by hand starts blank, 0:00, and the sheet asks "Finished in" or "Hit
 * the cap" (it had said he hit the cap with 0 rounds); an AMRAP by hand starts at 0 rounds, which cannot be saved.
 */
export function scoreFromTimer(config: import('./timer-engine').RoundConfig, summary: { scored?: { elapsedSeconds: number; tally: number }; endedEarly?: { done: number; of: number } } | null): CircuitScore {
  const format = circuitFormatOf(config)
  if (format === 'amrap') return { kind: 'amrap', rounds: summary?.scored?.tally ?? 0, reps: 0 }
  if (format === 'fortime') {
    if (!summary?.scored) return { kind: 'fortime', seconds: 0 }
    const secs = summary.scored.elapsedSeconds
    return secs >= config.workSeconds ? { kind: 'fortime', capped: true, capSeconds: config.workSeconds, rounds: summary.scored.tally } : { kind: 'fortime', seconds: secs }
  }
  if (format === 'emom') return { kind: 'rounds', rounds: summary?.endedEarly?.done ?? config.rounds, of: config.rounds, ...(config.workSeconds === 60 ? { minutes: true as const } : {}) }
  return roundsScoreAt(config, summary?.endedEarly?.done ?? config.rounds)
}

/**
 * WHAT `done` INTERVALS OF A CIRCUIT CAME TO (his 11 Dec 2026 ruling, a round ended early is logged as what was done): its
 * whole rounds and the moves past them, "3 of 5 moves" before one whole round. A class is counted in its own order.
 */
export function roundsScoreAt(config: Config, done: number): Extract<CircuitScore, { kind: 'rounds' }> {
  const per = Math.max(1, config.stations?.length ?? 1)
  const of = Math.round(config.rounds / per)
  if (done >= config.rounds) return { kind: 'rounds', rounds: of, of }
  if (countsInMoves(config)) return { kind: 'rounds', rounds: 0, of, moves: { done, of: config.rounds } }
  const left = done % per
  return { kind: 'rounds', rounds: Math.floor(done / per), of, ...(left > 0 ? { moves: { done: left, of: per } } : {}) }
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
 * rounds at the cap), else each time the timer came to it. At most 10.
 */
function roundsOfStation(config: import('./timer-engine').RoundConfig, score: CircuitScore, k: number): number {
  const stations = Math.max(1, config.stations?.length ?? 1)
  let n = 0
  if (score.kind === 'amrap') n = score.rounds
  else if (score.kind === 'fortime') n = score.capped ? score.rounds : config.roundsTarget ?? 1
  // Every time this move came round in what was done, in the order the timer ran them.
  else for (let i = 0; i < intervalsDone(config, score); i++) if ((config.stationOrder ? config.stationOrder[i] : i % stations) === k) n++
  return Math.max(0, Math.min(10, n))
}

export interface PlannedCircuitSet { exerciseId: string; exerciseName: string; setNumber: number; weightKg: number; reps: number }

/**
 * THE CIRCUIT SETS A SCORE LOGS (item 4): one set a whole round for every station written down as kg × reps (both
 * numbers there), numbered in the circuits' own band (CIRCUIT_SET_FROM: clear of the plan's sets of that lift, done or
 * still to do) after any circuit's sets already there, each marked circuit.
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
    const taken = [...args.takenOn(id).filter(isCircuitNumber), ...out.filter(o => o.exerciseId === id).map(o => o.setNumber)]
    let next = Math.max(CIRCUIT_SET_FROM - 1, ...taken) + 1
    for (let r = 0; r < rounds; r++) out.push({ exerciseId: id, exerciseName: e.name, setNumber: next++, weightKg: e.kg, reps: Math.round(e.value) })
  })
  return out
}
