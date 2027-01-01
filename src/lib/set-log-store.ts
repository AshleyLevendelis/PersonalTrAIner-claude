import { supabase } from './supabase'
import { addDays } from './session-move'
import { getAppNow, getLocalDateString } from './dev-clock'
import type { ExerciseSetLog } from './types'
import { isLoggableSetWeight, MAX_LOGGABLE_SET_KG } from './set-plausibility'
import { isMissingColumnError } from './missing-column'
import { isCircuitSet, letGoOfMark } from './circuit-sets'
import { isConnectionFailure } from './connection-error'
import { endBudget, END_PATH_LIMIT_MS, type Within } from './time-limit'
import { BARE_NAME_ID } from './training-base'

/**
 * THE COLUMN'S PLACEHOLDER, not a measurement: a session row is created with
 * this before anything is known about how long it ran, and it stays unless a
 * finish writes a real figure. Readers treat it as unknown until the sets say
 * otherwise (session-derive's honestSessionMinutes; run 5, 11 Oct 2026, where
 * history showed "45m" for a session nobody had timed).
 */
export const SESSION_ROW_DEFAULT_MINUTES = 45

// ---------------------------------------------------------------------------
// set-log-store — THE single write path for logged sets (C0 Part 3).
//
// Local-first: every write lands in a localStorage-backed pending store
// synchronously (the UI's green check reflects LOCAL persistence, never a
// network round-trip), then background-syncs to `exercise_set_logs` as an
// upsert on the natural key (user, session, exercise, set_number, is_warmup).
// The `client_id` idempotency key plus that unique constraint make duplicate
// rows structurally impossible no matter how many times a sync retries
// (discovery landmines L1/L2/L4).
//
// Sessions (C0 Part 5): the first set saved for a (user, date) auto-creates
// that day's `workout_sessions` row — started_at stamped, week/day context
// attached — and every set links to it. No dedicated UI this round; the
// existing "Complete Session" button stamps finished_at (daily-tracking.ts).
// ---------------------------------------------------------------------------

const PENDING_KEY = 'fitplan_setlog_pending_v1'
const SESSION_REGISTRY_KEY = 'fitplan_setlog_sessions_v1'
const DEAD_LETTER_KEY = 'fitplan_setlog_deadletter_v1'
/** The last answer the server gave for a day, plus every set that has synced since — see "THE PHONE'S OWN COPY" below. */
const LAST_KNOWN_KEY = 'fitplan_setlog_lastknown_v1'
/** How many days of that copy are kept. A day is a few kilobytes; the cap is so the key cannot grow for ever. */
const LAST_KNOWN_MAX_DAYS = 10
/** The pre-C0 offline queue (offline-sync.ts). Drained into the pending store on init so nothing a user queued before updating the app is lost. */
const LEGACY_QUEUE_KEY = 'offline_log_queue'

/**
 * Per-item ceiling on retries before giving up and dead-lettering — for a
 * failure that is neither a rejection (permanent, immediate) nor a dead
 * connection (never gives up; see classifyError). It bounds what is left: a
 * request that reached something and came back wrong in a way nobody named.
 */
const MAX_SYNC_ATTEMPTS = 5

export type SetUnit = 'reps' | 'seconds' | 'meters'

export interface SaveSetInput {
  userId: string
  /** Session date, YYYY-MM-DD (the caller's "today" — respects the dev clock). */
  date: string
  weekNumber: number | null
  /** Weekday name, e.g. 'Monday'. */
  day: string
  exerciseId: string
  exerciseName: string
  setNumber: number
  weightKg: number
  repsCompleted: number
  rpe?: number | null
  unit?: SetUnit
  isBodyweight?: boolean
  isWarmup?: boolean
  /**
   * 0 (or absent) = a set in its own right; 1, 2, ... = a drop hanging off the
   * set with the same `setNumber`. See ExerciseSetLog.drop_index.
   */
  dropIndex?: number
  /** Weight added to bodyweight (dip belt, backpack) — see ExerciseSetLog.added_load_kg. Absent on every ordinary set. */
  addedLoadKg?: number | null
  /** A weighted station of a designed circuit (ExerciseSetLog.circuit). Absent on every other set. */
  circuit?: boolean
  /** Told as a bare "push ups" (set-parse.ts): marked in the row's own client id, so it never proves the floor push-up. */
  bareName?: boolean
  /** When it was done, for a set told about a PAST day (noon of that day): stamped now, it read as today's. */
  completedAtIso?: string
}

interface PendingSet {
  clientId: string
  userId: string
  date: string
  weekNumber: number | null
  day: string
  exerciseId: string
  exerciseName: string
  setNumber: number
  weightKg: number
  repsCompleted: number
  rpe: number | null
  unit: SetUnit
  isBodyweight: boolean
  isWarmup: boolean
  dropIndex: number
  addedLoadKg: number | null
  /** Optional: true on a circuit set; false on a real set saved where one was, so the row stops saying it is; else absent. */
  circuit?: boolean
  completedAt: string
  attempts: number
  /**
   * Sync attempts that failed because there was no connection. Counted apart
   * from `attempts` so that twenty of them followed by one odd failure does
   * not read as six odd failures and give up on the set. Absent on entries
   * queued before 9 Oct 2026.
   */
  waits?: number
}

interface PendingDelete {
  clientId: string
  userId: string
  date: string
  exerciseId: string
  setNumber: number
  isWarmup: boolean
  dropIndex: number
  attempts: number
  /** As PendingSet.waits. */
  waits?: number
}

type PendingOp =
  | { kind: 'upsert'; set: PendingSet }
  | { kind: 'delete'; del: PendingDelete }

interface SessionRegistryEntry {
  serverId?: string
  startedAt: string
  weekNumber: number | null
  day: string
}

export interface SyncState {
  isOnline: boolean
  isSyncing: boolean
  queuedCount: number
  /** Items that permanently failed to sync (or exhausted retries) and need manual attention — see DeadLetterItem. */
  deadLetterCount: number
}

/** A pending op that will never succeed as-is (a rejected constraint, e.g. a typo'd weight) or that exhausted its retry budget — moved out of the sync queue so it can no longer block later, healthy ops (kills the poison-pill head-of-line block). */
export interface DeadLetterItem {
  op: PendingOp
  reason: 'permanent' | 'max-attempts'
  errorMessage: string
  failedAt: string
}

/** Display-friendly summary of a dead-lettered item for the UI. */
export interface DeadLetterSummary {
  clientId: string
  kind: 'upsert' | 'delete'
  exerciseName: string
  setNumber: number
  date: string
  weightKg?: number
  repsCompleted?: number
  reason: DeadLetterItem['reason']
  errorMessage: string
  failedAt: string
}

/** Maps a prescription_type to the unit a logged value is recorded in. */
export function prescriptionUnit(prescriptionType?: string): SetUnit {
  switch (prescriptionType) {
    case 'time': return 'seconds'
    case 'intervals': return 'seconds'
    case 'steady_state': return 'seconds'
    case 'distance_load': return 'meters'
    default: return 'reps'
  }
}

function hasStorage(): boolean {
  return typeof localStorage !== 'undefined'
}

function generateClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function loadPending(): PendingOp[] {
  if (!hasStorage()) return []
  try {
    const raw = localStorage.getItem(PENDING_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function savePending(ops: PendingOp[]): void {
  if (!hasStorage()) return
  localStorage.setItem(PENDING_KEY, JSON.stringify(ops))
}

function loadRegistry(): Record<string, SessionRegistryEntry> {
  if (!hasStorage()) return {}
  try {
    const raw = localStorage.getItem(SESSION_REGISTRY_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function saveRegistry(reg: Record<string, SessionRegistryEntry>): void {
  if (!hasStorage()) return
  localStorage.setItem(SESSION_REGISTRY_KEY, JSON.stringify(reg))
}

// THE DROP INDEX IS PART OF THE KEY, exactly as it is part of the database's
// own unique constraint. A drop shares its parent's set number by design, so
// without it here the second drop on set 3 would coalesce over the first in
// the pending queue and the lifter would watch a row they just saved vanish —
// the client-side twin of the collision the migration's comment describes.
function naturalKey(userId: string, date: string, exerciseId: string, setNumber: number, isWarmup: boolean, dropIndex = 0): string {
  return [userId, date, exerciseId, setNumber, isWarmup ? 'w' : 's', dropIndex].join('|')
}

function opNaturalKey(op: PendingOp): string {
  return op.kind === 'upsert'
    ? naturalKey(op.set.userId, op.set.date, op.set.exerciseId, op.set.setNumber, op.set.isWarmup, op.set.dropIndex)
    : naturalKey(op.del.userId, op.del.date, op.del.exerciseId, op.del.setNumber, op.del.isWarmup, op.del.dropIndex)
}

function clientIdOf(op: PendingOp): string {
  return op.kind === 'upsert' ? op.set.clientId : op.del.clientId
}

// ---------------------------------------------------------------------------
// Dead-letter store — items that will never sync as-is (rejected by a
// constraint) or that exhausted their retry budget. Kept separate from the
// pending queue so one bad item can never block the rest (the poison-pill
// fix) and so the UI has something concrete to show the user.
// ---------------------------------------------------------------------------

function loadDeadLetter(): DeadLetterItem[] {
  if (!hasStorage()) return []
  try {
    const raw = localStorage.getItem(DEAD_LETTER_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveDeadLetter(items: DeadLetterItem[]): void {
  if (!hasStorage()) return
  localStorage.setItem(DEAD_LETTER_KEY, JSON.stringify(items))
}

/** Removes an op from the pending queue and files it in the dead-letter store. */
function moveToDeadLetter(op: PendingOp, error: unknown, reason: DeadLetterItem['reason']): void {
  const errorMessage = (error as { message?: string } | null)?.message ?? String(error)
  const item: DeadLetterItem = { op, reason, errorMessage, failedAt: new Date().toISOString() }
  saveDeadLetter([...loadDeadLetter(), item])
  const clientId = clientIdOf(op)
  savePending(loadPending().filter(o => clientIdOf(o) !== clientId))
}

function summarize(item: DeadLetterItem): DeadLetterSummary {
  const base = { reason: item.reason, errorMessage: item.errorMessage, failedAt: item.failedAt }
  if (item.op.kind === 'upsert') {
    const s = item.op.set
    return { ...base, clientId: s.clientId, kind: 'upsert', exerciseName: s.exerciseName, setNumber: s.setNumber, date: s.date, weightKg: s.weightKg, repsCompleted: s.repsCompleted }
  }
  const d = item.op.del
  return { ...base, clientId: d.clientId, kind: 'delete', exerciseName: d.exerciseId, setNumber: d.setNumber, date: d.date }
}

/** Everything currently stuck in the dead-letter store, for the "N sets failed to sync" UI. */
export function getDeadLetterItems(): DeadLetterSummary[] {
  return loadDeadLetter().map(summarize)
}

/** Re-queues a dead-lettered item with a fresh clientId and zeroed attempts, then kicks off a flush. Use after the user has fixed whatever made it permanently fail (or just wants to try again). */
export function retryDeadLetterItem(clientId: string): void {
  const items = loadDeadLetter()
  const item = items.find(i => clientIdOf(i.op) === clientId)
  if (!item) return
  saveDeadLetter(items.filter(i => i !== item))

  const freshOp: PendingOp = item.op.kind === 'upsert'
    ? { kind: 'upsert', set: { ...item.op.set, clientId: (item.op.set.clientId.startsWith(BARE_NAME_ID) ? BARE_NAME_ID : '') + generateClientId(), attempts: 0, waits: 0 } }
    : { kind: 'delete', del: { ...item.op.del, clientId: generateClientId(), attempts: 0, waits: 0 } }
  const ops = loadPending().filter(op => opNaturalKey(op) !== opNaturalKey(freshOp))
  ops.push(freshOp)
  savePending(ops)
  notifyListeners()
  void flushPending()
}

/** Permanently discards a dead-lettered item — the user chose not to retry it. */
export function discardDeadLetterItem(clientId: string): void {
  saveDeadLetter(loadDeadLetter().filter(i => clientIdOf(i.op) !== clientId))
  notifyListeners()
}

/**
 * Classifies a sync failure so doFlush knows whether retrying the identical
 * payload could ever succeed. A Postgrest/Postgres error carries a `.code`
 * (constraint violation, numeric overflow, FK violation, ...) — the server
 * received and rejected the request, so retrying verbatim can never help.
 * No `.code` at all (a thrown TypeError from a failed fetch, a timeout, a
 * DNS failure) means the request never reached the server — worth retrying.
 */
/**
 * THREE ANSWERS SINCE 9 Oct 2026 (H20), where there were two.
 *
 * "No code" used to mean "network", and a network failure counted toward
 * MAX_SYNC_ATTEMPTS — so on a connection that was up but dead (the browser
 * still says online, which is the only case the `navigator.onLine` guard in
 * flushPending cannot see) a perfectly good set was filed under "didn't save"
 * after about a minute of backoff, and then WAITED FOR A PERSON TO TAP RETRY.
 * The tester's "Dumbbell Floor Press · set 4 · TypeError: Failed to fetch" was
 * exactly that: nothing was wrong with the set, and a lifter who never opened
 * the pill would have kept it off the server for good.
 *
 * So a dead connection is its own class and never gives up: the set stays
 * queued, visible, and goes the moment a request gets through. What is left —
 * a failure with no code that is not a connection failure either — keeps the
 * old bounded retry.
 */
function classifyError(error: unknown): 'connection' | 'transient' | 'permanent' {
  const code = (error as { code?: string } | null)?.code
  if (code) return 'permanent'
  return isConnectionFailure(error) ? 'connection' : 'transient'
}

// ---------------------------------------------------------------------------
// Sync state pub/sub (consumed by OfflineStatusIndicator)
// ---------------------------------------------------------------------------

type SyncListener = (state: SyncState) => void
let listeners: SyncListener[] = []
let isSyncing = false

function currentState(): SyncState {
  return {
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    isSyncing,
    queuedCount: loadPending().length,
    deadLetterCount: loadDeadLetter().length,
  }
}

function notifyListeners(): void {
  const state = currentState()
  listeners.forEach(fn => fn(state))
  viewListeners.forEach(fn => fn())
}

// ---------------------------------------------------------------------------
// "THE DAY'S SETS MAY HAVE CHANGED" — a different question from sync state,
// with a different asker.
//
// subscribeSyncState above answers "how is the queue doing" for the one
// indicator that draws it (test:no-forked-state §4 keeps that to one consumer,
// and this does not change it). This answers "re-read your rows": a set that
// was waiting has saved, a set has been refused, a refused set was retried or
// thrown away, the phone came back online. Without it the session screen only
// re-read after its OWN writes, so a row marked "waiting to send" could never
// learn it had been sent.
//
// No payload on purpose. The listener calls getLocalSetsForDate for the day it
// is showing; handing it rows would be a second copy of the read model.
// ---------------------------------------------------------------------------
type ViewListener = () => void
let viewListeners: ViewListener[] = []

export function subscribeSetLogView(listener: ViewListener): () => void {
  viewListeners.push(listener)
  return () => {
    viewListeners = viewListeners.filter(l => l !== listener)
  }
}

export function subscribeSyncState(listener: SyncListener): () => void {
  listeners.push(listener)
  listener(currentState())
  return () => {
    listeners = listeners.filter(l => l !== listener)
  }
}

export function getSyncState(): SyncState {
  return currentState()
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

function toView(set: PendingSet): ExerciseSetLog {
  return {
    user_id: set.userId,
    date: set.date,
    exercise_name: set.exerciseName,
    exercise_id: set.exerciseId,
    set_number: set.setNumber,
    weight_kg: set.weightKg,
    reps_completed: set.repsCompleted,
    is_bodyweight: set.isBodyweight,
    is_warmup: set.isWarmup,
    drop_index: set.dropIndex,
    unit: set.unit,
    rpe: set.rpe,
    added_load_kg: set.addedLoadKg,
    ...(set.circuit ? { circuit: true } : {}),
    completed_at: set.completedAt,
  }
}

// ---------------------------------------------------------------------------
// THE PHONE'S OWN COPY OF A DAY — H20, 9 Oct 2026.
//
// A set used to live in exactly one place at a time: the pending queue until it
// synced, the server afterwards. The moment it synced it was deleted from the
// phone. So when a read failed there was nothing to fall back on, the read
// answered "nothing logged", and the screen wiped six real sets — on reload,
// and again after every tap of the tick, because each tap re-read.
//
// This keeps the last thing the phone was TOLD about each day: the rows of the
// last server read that landed, plus every set that has synced since (a set is
// copied here BEFORE it leaves the queue, so there is no instant at which it
// is in neither place). A read that fails answers from this instead of from
// nothing.
//
// IT IS A COPY, NOT A SOURCE. Every successful server read replaces it, which
// is what bounds the one risk it carries: a set deleted on another device
// showing here until the next read lands.
//
// `complete` records whether a server read has ever filled the day. A day
// built only from sets that synced one at a time is real but partial — enough
// to keep those sets on screen, not enough to say "that is everything".
// ---------------------------------------------------------------------------

interface LastKnownDay {
  rows: ExerciseSetLog[]
  complete: boolean
  savedAt: number
}

function loadLastKnown(): Record<string, LastKnownDay> {
  if (!hasStorage()) return {}
  try {
    const raw = localStorage.getItem(LAST_KNOWN_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function saveLastKnown(days: Record<string, LastKnownDay>): void {
  if (!hasStorage()) return
  const keep = Object.entries(days)
    .sort((a, b) => b[1].savedAt - a[1].savedAt)
    .slice(0, LAST_KNOWN_MAX_DAYS)
  try {
    localStorage.setItem(LAST_KNOWN_KEY, JSON.stringify(Object.fromEntries(keep)))
  } catch {
    // A FULL DISK MUST NOT COST A SET. This copy is a convenience for a bad
    // connection; the queue and the server are the record. Keep today's only
    // and carry on — and if even that will not fit, carry on without it.
    try {
      localStorage.setItem(LAST_KNOWN_KEY, JSON.stringify(Object.fromEntries(keep.slice(0, 1))))
    } catch { /* nothing to keep it in */ }
  }
}

function dayKey(userId: string, date: string): string {
  return `${userId}|${date}`
}

function viewKey(userId: string, date: string, log: ExerciseSetLog): string {
  return naturalKey(userId, date, log.exercise_id ?? log.exercise_name, log.set_number, log.is_warmup ?? false, log.drop_index ?? 0)
}

/** A copy never carries a sync mark: a row is in here BECAUSE the server has it. */
function unmarked(log: ExerciseSetLog): ExerciseSetLog {
  if (log.syncStatus === undefined) return log
  const { syncStatus: _drop, ...rest } = log
  return rest
}

function writeLastKnownDay(userId: string, date: string, rows: ExerciseSetLog[]): void {
  const days = loadLastKnown()
  days[dayKey(userId, date)] = { rows: rows.map(unmarked), complete: true, savedAt: Date.now() }
  saveLastKnown(days)
}

/** One op that has just reached the server, applied to a day's rows. */
function applySyncedOp(rows: ExerciseSetLog[], op: PendingOp): ExerciseSetLog[] {
  const key = opNaturalKey(op)
  const userId = op.kind === 'upsert' ? op.set.userId : op.del.userId
  const date = op.kind === 'upsert' ? op.set.date : op.del.date
  const rest = rows.filter(r => viewKey(userId, date, r) !== key)
  return op.kind === 'upsert' ? [...rest, toView(op.set)] : rest
}

// ---------------------------------------------------------------------------
// A READ CAN BE ANSWERED BEFORE A SET SAVES AND ARRIVE AFTER IT.
//
// The server reads its rows, the set then saves and leaves the queue, and only
// then does the read's answer reach the phone — a set short. Rare on a good
// connection and exactly what a bad one produces. Merged naively, that answer
// would show the set as un-logged AND overwrite the copy that had it.
//
// So every op that syncs is numbered, and a read replays the ones that synced
// while it was in flight onto its own answer before anything trusts it. In
// memory only: a read in flight does not survive a reload, so neither does the
// thing that protects it.
// ---------------------------------------------------------------------------
let syncSeq = 0
let recentlySynced: { seq: number; op: PendingOp }[] = []

/** Called the moment an op has reached the server, BEFORE it is removed from the queue. */
function recordSynced(op: PendingOp): void {
  syncSeq += 1
  recentlySynced = [...recentlySynced, { seq: syncSeq, op }].slice(-60)
  const userId = op.kind === 'upsert' ? op.set.userId : op.del.userId
  const date = op.kind === 'upsert' ? op.set.date : op.del.date
  const days = loadLastKnown()
  const key = dayKey(userId, date)
  const day = days[key] ?? { rows: [], complete: false, savedAt: 0 }
  days[key] = { ...day, rows: applySyncedOp(day.rows, op), savedAt: Date.now() }
  saveLastKnown(days)
}

function replaySyncedSince(sinceSeq: number, userId: string, date: string, rows: ExerciseSetLog[]): ExerciseSetLog[] {
  let out = rows
  for (const { seq, op } of recentlySynced) {
    if (seq <= sinceSeq) continue
    const opUser = op.kind === 'upsert' ? op.set.userId : op.del.userId
    const opDate = op.kind === 'upsert' ? op.set.date : op.del.date
    if (opUser !== userId || opDate !== date) continue
    out = applySyncedOp(out, op)
  }
  return out
}

/**
 * Saves (or overwrites — upsert semantics on the natural key) one set.
 * Synchronous success: the returned view is already persisted locally when
 * this returns; network sync happens in the background.
 *
 * Returns null when the weight is one nobody lifts — see set-plausibility.ts.
 * THE ABSOLUTE BOUND LIVES HERE rather than only in SetGrid, for the reason
 * saveCardioLog's does: four writers reach this function (the set grid, the
 * chat's log executor, the chat's undo restore, the legacy-queue migration)
 * and a rule that matters at all of them belongs at the one thing they share.
 * A typo that gets in does not just sit in a row — it moves every future
 * prescription for that lift through the progression engine and reappears as
 * a personal record.
 *
 * Null rather than a throw, again matching cardio: a save is a tap, and a tap
 * must never take the screen down. The narrower "more than you told us you
 * own" judgement is NOT made here — it needs the catalogue entry and the
 * profile, which this input does not carry, and Ashley's ruling is that it
 * warns rather than refuses. SetGrid holds that half.
 */
export function saveSet(input: SaveSetInput): ExerciseSetLog | null {
  if (!isLoggableSetWeight(input.weightKg) || !isLoggableSetWeight(input.addedLoadKg ?? 0)) {
    console.error(
      `Refusing to log an implausible set weight: ${input.weightKg}kg` +
      `${input.addedLoadKg != null ? ` (+${input.addedLoadKg}kg added)` : ''} ` +
      `for "${input.exerciseName}" — the ceiling is ${MAX_LOGGABLE_SET_KG}kg.`
    )
    return null
  }
  // A REAL SET UNDER A CIRCUIT'S NUMBER IS A REAL SET (22 Dec 2026): the score lets go of it (letGoOfMark).
  const wasCircuits = !input.circuit && !input.isWarmup && !input.dropIndex && letGoOfMark(input.userId, input.date, input.exerciseId, input.setNumber)
  const set: PendingSet = {
    clientId: (input.bareName ? BARE_NAME_ID : '') + generateClientId(),
    userId: input.userId,
    date: input.date,
    weekNumber: input.weekNumber,
    day: input.day,
    exerciseId: input.exerciseId,
    exerciseName: input.exerciseName,
    setNumber: input.setNumber,
    weightKg: input.weightKg,
    repsCompleted: input.repsCompleted,
    rpe: input.rpe ?? null,
    unit: input.unit ?? 'reps',
    isBodyweight: input.isBodyweight ?? false,
    isWarmup: input.isWarmup ?? false,
    dropIndex: input.dropIndex ?? 0,
    addedLoadKg: input.addedLoadKg ?? null,
    ...(input.circuit ? { circuit: true } : wasCircuits ? { circuit: false } : {}),
    // Dev-clock aware (C0 fix #8) — a real wall-clock timestamp under a
    // simulated date would satisfy getLastSessionSets's strictly-before-
    // sessionDate filter for the CURRENT simulated session (its real
    // completedAt always sorts "before" a later simulated date), making the
    // module read its own in-progress session as "the last one". Real users
    // are unaffected: getAppNow with no override is exactly `new Date()`.
    completedAt: input.completedAtIso ?? getAppNow(input.userId).toISOString(),
    attempts: 0,
  }

  // Session registry: first set of the day stamps started_at (Part 5).
  const regKey = `${input.userId}|${input.date}`
  const registry = loadRegistry()
  if (!registry[regKey]) {
    registry[regKey] = {
      startedAt: set.completedAt,
      weekNumber: input.weekNumber,
      day: input.day,
    }
    saveRegistry(registry)
  }

  // Coalesce: a re-save of the same logical set replaces its pending
  // predecessor (and cancels any pending delete for the key).
  const key = naturalKey(set.userId, set.date, set.exerciseId, set.setNumber, set.isWarmup, set.dropIndex)
  const ops = loadPending().filter(op => opNaturalKey(op) !== key)
  ops.push({ kind: 'upsert', set })
  savePending(ops)
  supersedeRefused(key)
  notifyListeners()
  void flushPending()
  return toView(set)
}

/**
 * A NEW WRITE FOR A SET REPLACES A REFUSED ONE FOR THE SAME SET.
 *
 * A refused set now stays on the grid (marked, with Retry) instead of
 * vanishing. That makes this necessary: re-entering the set, or deleting it
 * from the row, has to take the refused copy with it — otherwise the moment
 * the replacement saved, the old refusal would paint "didn't save" back over a
 * set that had.
 */
function supersedeRefused(key: string): void {
  const dead = loadDeadLetter()
  const kept = dead.filter(i => opNaturalKey(i.op) !== key)
  if (kept.length !== dead.length) saveDeadLetter(kept)
}

/** A circuit's set put back with its log (circuit-day.ts, an Undo): a record only, so it never opens a gym session the way a
 *  set logged by hand does (useActiveSession.logSet, the one path that may). */
export function putBackCircuitSet(input: Omit<SaveSetInput, 'circuit'>): void { saveSet({ ...input, circuit: true }) }

/** Alias for saveSet — the natural-key upsert makes update and save the same operation. */
export function updateSet(input: SaveSetInput): ExerciseSetLog | null {
  return saveSet(input)
}

/**
 * Tombstones a set locally (hidden from reads immediately), then deletes
 * server-side in the background.
 *
 * `isWarmup` IS REQUIRED, and that is the fix rather than a tidy-up. It was
 * optional, defaulting to false, and all four callers omitted it — harmless
 * while no warm-up row could exist, and a data-loss bug the moment one could:
 * the natural key includes the kind, so deleting warm-up 2 would tombstone
 * WORKING set 2 instead. Requiring it turns four silent wrong answers into
 * four compile errors, which is the only version of this that stays fixed.
 *
 * `dropIndex` IS REQUIRED FOR THE SAME REASON, 19 Sep 2026. It is also in the
 * natural key, so a default of 0 would mean deleting the first drop of set 3
 * tombstones SET 3 — the identical failure, one column along. The argument
 * above is the whole argument; leaving this one optional because "the drop UI
 * will always pass it" is exactly what was true of isWarmup's four callers.
 */
export function deleteSet(params: {
  userId: string
  date: string
  exerciseId: string
  setNumber: number
  isWarmup: boolean
  dropIndex: number
  /** Only a score taking its own sets off (circuit-day.ts): it keeps its marks for its Undo. */
  byItsScore?: boolean
}): void {
  if (!params.byItsScore && !params.isWarmup && params.dropIndex === 0) letGoOfMark(params.userId, params.date, params.exerciseId, params.setNumber)
  const del: PendingDelete = {
    clientId: generateClientId(),
    userId: params.userId,
    date: params.date,
    exerciseId: params.exerciseId,
    setNumber: params.setNumber,
    isWarmup: params.isWarmup ?? false,
    dropIndex: params.dropIndex,
    attempts: 0,
  }
  const key = naturalKey(del.userId, del.date, del.exerciseId, del.setNumber, del.isWarmup, del.dropIndex)
  const ops = loadPending().filter(op => opNaturalKey(op) !== key)
  ops.push({ kind: 'delete', del })
  savePending(ops)
  supersedeRefused(key)
  notifyListeners()
  void flushPending()
}

// ---------------------------------------------------------------------------
// Session resolution (Part 5 — auto-create today's workout_sessions row)
// ---------------------------------------------------------------------------

/** One resolve per (person, date) at a time: see ensureSessionSynced. */
const sessionResolves = new Map<string, Promise<string>>()

/**
 * ONE ASK AT A TIME FOR A DAY'S SESSION ROW (10 Nov 2026). The moment a phone gets its signal back, the set queue and
 * a finish that could not be saved both come here for the same date. Each read "no row yet" and each inserted one;
 * the database's one-session-a-day rule refuses the second and the loser re-reads, which is correct and costs two
 * wasted requests on the weakest connection of the day. Callers for the same day now share the first one's answer.
 */
export function ensureSessionSynced(
  userId: string,
  date: string,
  splitType: string = 'training',
  known?: { startedAt: string; weekNumber: number; day: string },
): Promise<string> {
  const key = `${userId}|${date}`
  const running = sessionResolves.get(key)
  if (running) return running
  const mine = resolveSessionRow(userId, date, splitType, known).finally(() => { sessionResolves.delete(key) })
  sessionResolves.set(key, mine)
  return mine
}

async function resolveSessionRow(
  userId: string,
  date: string,
  splitType: string = 'training',
  /**
   * What the caller knows about this session, for a row created before any
   * set exists. The first SET of a day has always recorded these (saveSet,
   * above); Start workout creates the row with no set, so without them it was
   * inserted with no day and no week and never corrected (M30: "training ·
   * 2026-10-09" beside "Thursday · 2026-10-08"). Never overwrites what a set
   * already recorded.
   */
  known?: { startedAt: string; weekNumber: number; day: string },
): Promise<string> {
  const regKey = `${userId}|${date}`
  const registry = loadRegistry()
  if (known && !registry[regKey]) {
    registry[regKey] = { startedAt: known.startedAt, weekNumber: known.weekNumber, day: known.day }
    saveRegistry(registry)
  }
  const entry = registry[regKey]
  if (entry?.serverId) return entry.serverId

  const { data: existing, error: selectError } = await supabase
    .from('workout_sessions')
    // `*`: a column list is rejected outright on a database that lacks one of
    // them, and this read is on the path of every set that syncs.
    .select('*')
    .eq('profile_id', userId)
    .eq('date', date)
    .maybeSingle()
  if (selectError) throw selectError

  let serverId: string
  if (existing) {
    serverId = existing.id
    if (!existing.started_at && entry?.startedAt) {
      // Fill blanks only — never clobber an existing session's data.
      await supabase
        .from('workout_sessions')
        .update({ started_at: entry.startedAt, week_number: entry.weekNumber, day: entry.day })
        .eq('id', serverId)
        .is('started_at', null)
    } else if (!existing.day && entry?.day) {
      // A row that has its start but not its day: one created by Start
      // workout before this fix, or by a day note (rest, moved, missed) on a
      // day that was then trained after all.
      await supabase
        .from('workout_sessions')
        .update({ week_number: entry.weekNumber, day: entry.day })
        .eq('id', serverId)
        .is('day', null)
    }
  } else {
    const { data: inserted, error: insertError } = await supabase
      .from('workout_sessions')
      .insert({
        profile_id: userId,
        date,
        split_type: splitType,
        duration_minutes: SESSION_ROW_DEFAULT_MINUTES,
        is_completed: false,
        started_at: entry?.startedAt ?? new Date().toISOString(),
        week_number: entry?.weekNumber ?? null,
        day: entry?.day ?? null,
      })
      .select('id')
      .maybeSingle()
    if (insertError || !inserted) {
      // Unique-violation race (another tab/device created it) — re-select.
      const { data: raced, error: racedError } = await supabase
        .from('workout_sessions')
        .select('id')
        .eq('profile_id', userId)
        .eq('date', date)
        .maybeSingle()
      if (racedError || !raced) throw insertError ?? racedError ?? new Error('Failed to resolve workout session')
      serverId = raced.id
    } else {
      serverId = inserted.id
    }
  }

  const freshRegistry = loadRegistry()
  freshRegistry[regKey] = { ...(freshRegistry[regKey] ?? { startedAt: new Date().toISOString(), weekNumber: null, day: '' }), serverId }
  saveRegistry(freshRegistry)
  return serverId
}

// ---------------------------------------------------------------------------
// Background flush
// ---------------------------------------------------------------------------

let flushPromise: Promise<void> | null = null
let retryTimer: ReturnType<typeof setTimeout> | null = null
let consecutiveFailures = 0

function scheduleRetry(): void {
  if (typeof window === 'undefined' || retryTimer) return
  const delayMs = Math.min(60_000, 2_000 * 2 ** Math.min(consecutiveFailures, 5))
  retryTimer = setTimeout(() => {
    retryTimer = null
    void flushPending()
  }, delayMs)
}

/**
 * Drains the pending store to the server. Concurrent calls share the
 * in-flight flush's promise — so `await flushPending()` always means "the
 * flush that covers my write has finished", never a silent no-op because a
 * background flush happened to be mid-air.
 */
export function flushPending(): Promise<void> {
  if (flushPromise) return flushPromise
  if (typeof navigator !== 'undefined' && !navigator.onLine) return Promise.resolve()
  if (loadPending().length === 0) return Promise.resolve()
  flushPromise = doFlush().finally(() => { flushPromise = null })
  return flushPromise
}

/**
 * True when a write failed because the database has not run a migration this
 * payload depends on. PostgREST reports an unknown column as PGRST204 with
 * the column named in the message; the string check is a belt-and-braces
 * second reading of the same fact, since the code has moved between
 * PostgREST versions before.
 */
// isMissingColumnError moved to ./missing-column — meal persistence needs the
// same predicate for the `prep` column, and two copies of an error-shape test
// is exactly how one of them goes stale against a new PostgREST message.

/**
 * The added-load key is included ONLY when it has a value, and that is a
 * safety property rather than tidiness.
 *
 * Both write paths spread a fixed object, so adding the key unconditionally
 * would make EVERY set write fail with "column does not exist" until
 * db:push-both runs — on live users, on the one path where losing data is
 * unforgivable, for a feature almost nobody is using yet. Omitting it when
 * null keeps an ordinary set's payload byte-identical to what shipped
 * before, so 99.9% of logging cannot be affected by this migration being
 * pending.
 */
function addedLoadPayload(addedLoadKg: number | null): { added_load_kg?: number } {
  return addedLoadKg == null ? {} : { added_load_kg: addedLoadKg }
}

/**
 * The drop marker, on exactly the same terms as the added-load key above and
 * for the same reason: an ordinary set's payload stays byte-identical to what
 * shipped before the migration, so nothing about drops can break the 99.9% of
 * logging that has nothing to do with them.
 */
function dropIndexPayload(dropIndex: number): { drop_index?: number } {
  return dropIndex > 0 ? { drop_index: dropIndex } : {}
}

// ---------------------------------------------------------------------------
// THE CONFLICT TARGET HAS TO MOVE WITH THE MIGRATION, AND THE APP CANNOT KNOW
// WHEN THAT IS.
//
// `20260919160000_add_drop_index_to_set_logs` replaces unique_set_per_session
// with one that includes drop_index. The moment it lands, an upsert naming the
// OLD five columns matches no unique index and Postgres rejects it (42P10) —
// so every set save would fail. Before it lands, an upsert naming the new six
// fails the same way. There is no single target that is correct on both sides
// and no deploy order that avoids the gap, because the migration is run by
// hand on another machine.
//
// So: try the new target, fall back to the old one on 42P10 alone. One extra
// round trip on a pre-migration database, none after, and correct throughout.
// FOUND BY A BROWSER DRIVER, 19 Sep 2026 — the fake Supabase honours
// onConflict, so tapping the drop's tick wrote the drop's numbers over the
// PARENT SET's row on screen. Thirty-five source checks and a clean typecheck
// saw nothing: every one of them stops at the local store.
// ---------------------------------------------------------------------------
const CONFLICT_WITH_DROP = 'user_id,session_id,exercise_id,set_number,is_warmup,drop_index'
const CONFLICT_BEFORE_DROP = 'user_id,session_id,exercise_id,set_number,is_warmup'

/** 42P10 — "there is no unique or exclusion constraint matching the ON CONFLICT specification". */
function isUnmatchedConflictTargetError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  return error.code === '42P10' || /no unique or exclusion constraint/i.test(String(error.message ?? ''))
}

async function upsertSetRow(sessionId: string, set: PendingSet): Promise<void> {
  const base = {
    session_id: sessionId,
    user_id: set.userId,
    exercise_id: set.exerciseId,
    exercise_name: set.exerciseName,
    week_number: set.weekNumber,
    day: set.day,
    set_number: set.setNumber,
    weight_kg: set.weightKg,
    reps_completed: set.repsCompleted,
    rpe: set.rpe,
    unit: set.unit,
    is_bodyweight: set.isBodyweight,
    is_warmup: set.isWarmup,
    ...dropIndexPayload(set.dropIndex),
    completed_at: set.completedAt,
    client_id: set.clientId,
  }
  /**
   * One attempt, returning the error rather than throwing, so the ladder
   * below reads as the three distinct situations it is: a database that has
   * not run the drop migration, one that has not run the added-load
   * migration, and a real failure.
   */
  const attempt = async (row: Record<string, unknown>, onConflict: string) =>
    (await supabase.from('exercise_set_logs').upsert(row, { onConflict })).error

  const full = { ...base, ...addedLoadPayload(set.addedLoadKg), ...(set.circuit != null ? { circuit: set.circuit } : {}) }
  let error = await attempt(full, CONFLICT_WITH_DROP)
  if (!error) return

  // A DATABASE WITHOUT THE CIRCUIT MIGRATION (20261219120000): the set lands without its mark, never lost; the score's own
  // record of its circuit sets marks it on this phone (isCircuitSet), until db:push-both runs.
  if (set.circuit != null && isMissingColumnError(error, 'circuit')) {
    const { circuit: _c, ...without } = full
    void _c
    error = await attempt(without, CONFLICT_WITH_DROP)
    if (!error) return
  }

  // A DATABASE WITHOUT THE DROP MIGRATION. An ordinary set falls back to the
  // old target and is written exactly as it always was. A DROP DOES NOT: the
  // old target would make it collide with its parent and overwrite a set the
  // lifter actually did. It stays in the pending queue instead, visible on
  // screen, and syncs itself the moment db:push-both runs.
  if (isUnmatchedConflictTargetError(error) || isMissingColumnError(error, 'drop_index')) {
    if (set.dropIndex > 0) {
      console.warn(
        '[Set Log] the drop set is saved on this device but cannot sync yet — the database has not run ' +
        'migration 20260919160000_add_drop_index_to_set_logs. It will sync itself once that migration is applied.'
      )
      throw error
    }
    error = await attempt(full, CONFLICT_BEFORE_DROP)
    if (!error) return
  }
  const conflict = { onConflict: CONFLICT_BEFORE_DROP }

  // DEGRADE, NEVER LOSE THE SET. The trainee did the work; a pending
  // migration must not cost them the record of it. Retry once without the
  // added weight — their reps and RPE still land, and only the belt figure
  // is dropped, only until db:push-both runs.
  if (set.addedLoadKg != null && isMissingColumnError(error, 'added_load_kg')) {
    console.warn(
      '[Set Log] added_load_kg column not present — the set was saved WITHOUT its added weight. ' +
      'Run `npm run db:push-both` to apply migration 20260825120000.'
    )
    const { error: retryError } = await supabase.from('exercise_set_logs').upsert(base, conflict)
    if (retryError) throw retryError
    return
  }
  throw error
}

/** Drops a cached serverId so the next ensureSessionSynced call re-resolves (or recreates) the session from scratch. */
function invalidateSessionRegistry(userId: string, date: string): void {
  const registry = loadRegistry()
  const key = `${userId}|${date}`
  if (registry[key]?.serverId) {
    delete registry[key].serverId
    saveRegistry(registry)
  }
}

async function syncUpsert(set: PendingSet): Promise<void> {
  const sessionId = await ensureSessionSynced(set.userId, set.date)
  try {
    await upsertSetRow(sessionId, set)
  } catch (err) {
    // 23503 = foreign_key_violation. The cached session_id is stale — most
    // likely a dev-tool wipe (clearAllSetLogs) deleted the workout_sessions
    // row on another device/tab, leaving this device's registry pointing at
    // nothing. Drop the cache and retry ONCE with a freshly resolved (or
    // recreated) session before giving up; a second failure still falls
    // through to the normal permanent-error dead-letter path.
    if ((err as { code?: string } | null)?.code === '23503') {
      invalidateSessionRegistry(set.userId, set.date)
      const freshSessionId = await ensureSessionSynced(set.userId, set.date)
      await upsertSetRow(freshSessionId, set)
      return
    }
    throw err
  }
}

async function syncDelete(del: PendingDelete): Promise<void> {
  const registry = loadRegistry()
  const cachedServerId = registry[`${del.userId}|${del.date}`]?.serverId
  let sessionId = cachedServerId
  if (!sessionId) {
    const { data } = await supabase
      .from('workout_sessions')
      .select('id')
      .eq('profile_id', del.userId)
      .eq('date', del.date)
      .maybeSingle()
    sessionId = data?.id
  }
  if (!sessionId) return // Never synced server-side — nothing to delete.
  const { error } = await supabase
    .from('exercise_set_logs')
    .delete()
    .match({
      user_id: del.userId,
      session_id: sessionId,
      exercise_id: del.exerciseId,
      set_number: del.setNumber,
      is_warmup: del.isWarmup,
      // THE SAME COORDINATE THE WRITE USES. Without it, deleting a drop
      // matches its parent too and takes a real set with it — the delete
      // twin of the upsert bug above, and the reason `deleteSet` was made to
      // REQUIRE dropIndex rather than default it.
      ...dropIndexPayload(del.dropIndex),
    })
  // A database without the migration has no column to match on, so a DROP's
  // delete cannot be expressed there. It has nothing to delete either — the
  // drop never synced (see upsertSetRow) — so the local tombstone is the
  // whole truth and the op is complete.
  if (error && del.dropIndex > 0 && isMissingColumnError(error, 'drop_index')) return
  if (error) throw error
}

/**
 * Drains the pending queue. Reloads pending fresh on every iteration (rather
 * than a fixed snapshot) so ops queued WHILE this flush is already running —
 * the common case: several saveSet calls in one synchronous burst all share
 * the same in-flight flush promise — still get drained by it, not stranded
 * until some later flush. `skipThisPass` is what keeps that safe: an item
 * that fails transiently is set aside for the REST of this pass (so the loop
 * always makes forward progress toward newer/other items) without being
 * retried in a tight loop; it's picked up again on the next flush.
 *
 * Critically, no single op's failure — permanent (a rejected constraint) or
 * transient (a network hiccup) — ever stops the pass. This is what kills the
 * poison-pill bug (a bad set used to sit at the head of a strict FIFO and
 * block every later set, on any date, forever).
 */
async function doFlush(): Promise<void> {
  isSyncing = true
  notifyListeners()
  const skipThisPass = new Set<string>()

  try {
    while (true) {
      const op = loadPending().find(o => !skipThisPass.has(clientIdOf(o)))
      if (!op) break
      const clientId = clientIdOf(op)

      try {
        if (op.kind === 'upsert') await syncUpsert(op.set)
        else await syncDelete(op.del)

        // INTO THE PHONE'S COPY FIRST, OUT OF THE QUEUE SECOND. In the other
        // order there is an instant where a saved set is in neither, and a
        // read that fails in that instant shows it un-logged.
        recordSynced(op)
        savePending(loadPending().filter(o => clientIdOf(o) !== clientId))
        consecutiveFailures = 0
        notifyListeners()
      } catch (err) {
        const kind = classifyError(err)
        if (kind === 'permanent') {
          moveToDeadLetter(op, err, 'permanent')
          notifyListeners()
          continue
        }

        const persisted = loadPending()
        const target = persisted.find(o => clientIdOf(o) === clientId)
        if (target) {
          // A DEAD CONNECTION IS COUNTED, BUT NOT TOWARD GIVING UP. `waits` is
          // what lets the row say "waiting to send"; only a failure that is
          // not a dead connection spends one of the bounded `attempts`.
          const item = target.kind === 'upsert' ? target.set : target.del
          if (kind === 'connection') item.waits = (item.waits ?? 0) + 1
          else item.attempts += 1
          savePending(persisted)
          if (kind === 'transient' && item.attempts >= MAX_SYNC_ATTEMPTS) {
            moveToDeadLetter(target, err, 'max-attempts')
            notifyListeners()
            continue
          }
        }
        skipThisPass.add(clientId)
        consecutiveFailures += 1
        notifyListeners()
      }
    }
  } finally {
    isSyncing = false
    notifyListeners()
    if (loadPending().length > 0) scheduleRetry()
  }
}

// ---------------------------------------------------------------------------
// Reads (read-through: synced + pending merged, so the UI always sees its own writes)
// ---------------------------------------------------------------------------

interface ServerSetRow {
  session_id: string
  user_id: string
  exercise_id: string
  exercise_name: string
  week_number: number | null
  day: string | null
  set_number: number
  weight_kg: number
  reps_completed: number
  rpe: number | null
  unit: SetUnit
  is_bodyweight: boolean
  is_warmup: boolean
  /** Optional: absent from a database that has not run the drop_index migration yet, where every row is a set. */
  drop_index?: number | null
  /** Optional: absent from a database that has not run the added_load_kg migration yet. */
  added_load_kg?: number | string | null
  /** Optional: absent from a database that has not run the circuit migration yet. */
  circuit?: boolean | null
  completed_at: string
}

/**
 * A row that carries no real signal: 0kg logged for a movement not marked
 * bodyweight. Before C0 fix #2, chat's tool schema defaulted an unstated
 * weight to 0 and wrote it as if it were the real working weight; historical
 * rows shaped like that (or anything else that slips one through in the
 * future) must never be read as "the last working weight was 0" by ghosts or
 * progression — treat them as if they don't exist rather than let them poison
 * a recommendation or bury a real prior session.
 */
export function isMalformedZeroWeight(row: { weight_kg: number; is_bodyweight: boolean }): boolean {
  return row.weight_kg === 0 && !row.is_bodyweight
}

function serverRowToView(row: ServerSetRow, date: string): ExerciseSetLog {
  return {
    user_id: row.user_id,
    date,
    exercise_name: row.exercise_name,
    exercise_id: row.exercise_id,
    set_number: row.set_number,
    weight_kg: Number(row.weight_kg),
    reps_completed: row.reps_completed,
    is_bodyweight: row.is_bodyweight,
    is_warmup: row.is_warmup,
    // WITHOUT THIS A SYNCED DROP READS BACK AS A SET. Every reader downstream
    // asks isDropRow, which asks this field — so a drop that round-tripped
    // through the database would rejoin the working sets, be counted in
    // "3 working sets", and become a candidate personal best.
    drop_index: row.drop_index ?? 0,
    unit: row.unit,
    rpe: row.rpe,
    added_load_kg: row.added_load_kg == null ? null : Number(row.added_load_kg),
    // Marked on the row, or by the phone's own record of what its scores logged (a database without the column yet).
    ...(isCircuitSet({ ...row, date }, row.user_id) ? { circuit: true } : {}),
    completed_at: row.completed_at,
  }
}

/**
 * THE DAY AS THE PHONE KNOWS IT: what the server has (or last had), then every
 * set this phone is still holding, each saying where it stands.
 *
 *   base rows      — confirmed by the server. No mark.
 *   refused        — the server said no, or the app gave up. `failed`. STAYS ON
 *                    THE GRID: before 9 Oct 2026 only the queue was merged, so
 *                    a set that gave up retrying left the screen while sitting
 *                    safely in the dead-letter store (the tester's "Floor
 *                    Press set 4").
 *   queued         — `saving` while its first attempt is under way, `waiting`
 *                    once an attempt has failed or the phone is offline.
 *   queued delete  — hides the row, as it always has.
 *
 * The queue is applied last, so a set re-entered after a refusal shows the
 * re-entry.
 */
function localViewForDate(userId: string, date: string, base: ExerciseSetLog[], includeRefused = true): ExerciseSetLog[] {
  const byKey = new Map<string, ExerciseSetLog>()
  for (const log of base) {
    // THE DROP INDEX BELONGS HERE TOO. Without it a server-side drop row and
    // its parent share a key and the merge keeps only one of them — a set the
    // lifter logged, present in the database, missing from the screen. Caught
    // by test:drop-sets §9, which exists because the same omission in
    // naturalKey itself was a MISSED mutation.
    byKey.set(viewKey(userId, date, log), unmarked(log))
  }
  for (const item of includeRefused ? loadDeadLetter() : []) {
    if (item.op.kind !== 'upsert') continue
    if (item.op.set.userId !== userId || item.op.set.date !== date) continue
    byKey.set(opNaturalKey(item.op), { ...toView(item.op.set), syncStatus: 'failed' })
  }
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false
  for (const op of loadPending()) {
    if (op.kind === 'upsert') {
      if (op.set.userId !== userId || op.set.date !== date) continue
      const held = offline || op.set.attempts > 0 || (op.set.waits ?? 0) > 0
      byKey.set(opNaturalKey(op), { ...toView(op.set), syncStatus: held ? 'waiting' : 'saving' })
    } else {
      if (op.del.userId !== userId || op.del.date !== date) continue
      byKey.delete(opNaturalKey(op))
    }
  }
  return [...byKey.values()].sort((a, b) =>
    a.exercise_name.localeCompare(b.exercise_name) || a.set_number - b.set_number
  )
}

/** What a read of one day came back with — see readSetsForDate. */
export interface SetsForDateRead {
  rows: ExerciseSetLog[]
  /**
   * `server`: the server answered, and `rows` is that answer with this phone's
   * own unsent work on top. `cache`: THE READ FAILED, and `rows` is the phone's
   * own copy. The two used to be the same return value.
   */
  source: 'server' | 'cache'
  /**
   * False only when the read failed AND this phone has never had a full answer
   * for the day. An empty `rows` then means "could not check", never "nothing
   * logged" — the difference the "0 logged" bug came from.
   */
  lastKnown: boolean
}

/**
 * The day as this phone knows it, with NO request — what the session screen
 * draws while a read is in flight, and after one has failed. A dead connection
 * takes several seconds to report itself (the client retries a read three
 * times first), and those seconds are when the tester saw "0 logged".
 */
export function getLocalSetsForDate(userId: string, date: string): { rows: ExerciseSetLog[]; lastKnown: boolean } {
  const day = loadLastKnown()[dayKey(userId, date)]
  return { rows: localViewForDate(userId, date, day?.rows ?? []), lastKnown: !!day?.complete }
}

/**
 * A day's sets for a reader that holds its own server rows (the WEEK read), with this phone's unsent work on top:
 * the view the session screen draws, so the week's count and the card's cannot disagree (Ashley, 10 Nov 2026, a gym
 * with no signal: the card said 18 of 18 while the week said 0/68 and "Done · 0 of 18 sets"). `serverRows` null means
 * the read failed: the phone's last full answer for the day stands in, or `fallbackRows` when it never had one.
 * Refused sets are left out, as getSetsForDate leaves them out: a count is of what was saved.
 */
export function weekViewForDate(userId: string, date: string, serverRows: ExerciseSetLog[] | null, fallbackRows: ExerciseSetLog[] = []): ExerciseSetLog[] {
  if (serverRows) return localViewForDate(userId, date, serverRows, false)
  const day = loadLastKnown()[dayKey(userId, date)]
  return localViewForDate(userId, date, day?.complete ? day.rows : fallbackRows, false)
}

/**
 * All sets for a (user, date), AND WHETHER THE SERVER ANSWERED.
 *
 * The Supabase client does not throw on a dead network — it resolves with
 * `{ data: null, error }`. The read this replaces destructured `data` alone
 * inside a try/catch that therefore never fired, so a failed read and an empty
 * day were the same value: `[]`. Both queries check `error` now, and a client
 * that DOES throw is treated as the same failure.
 *
 * Never rejects. A failed read is an answer ("ask the phone"), not an
 * exception.
 */
export async function readSetsForDate(userId: string, date: string, opts: { includeRefused?: boolean } = {}): Promise<SetsForDateRead> {
  const startedAtSeq = syncSeq
  // includeRefused (default true, the screen's own read, which shows a refused set with its retry): a reader that
  // writes from the rows (the coach's earlier-day effort) passes false, so a set the server refused is never the
  // "last working set" it saves onto again (the lead's review, 29 Nov 2026).
  return settleRead(userId, date, await fetchServerSets(userId, date), startedAtSeq, opts.includeRefused ?? true)
}

/** The server's rows for a day, or null when it could not be asked. Never throws. */
async function fetchServerSets(userId: string, date: string, within: Within = endBudget()): Promise<ExerciseSetLog[] | null> {
  let server: ExerciseSetLog[] | null = null
  try {
    // A SERVER THAT NEVER ANSWERS IS ONE THAT COULD NOT BE ASKED (his report 13 Dec 2026): Finish reads through here,
    // so past the limit the phone's own copy is the answer (time-limit.ts). Both reads share ONE budget (W8 review item 6),
    // a Finish's own when it passes one.
    const { data: session, error: sessionError } = await within(supabase
      .from('workout_sessions')
      .select('id')
      .eq('profile_id', userId)
      .eq('date', date)
      .maybeSingle())
    if (!sessionError) {
      if (!session) {
        server = []
      } else {
        const { data, error } = await within(supabase
          .from('exercise_set_logs')
          .select('*')
          .eq('session_id', session.id)
          .order('exercise_name')
          .order('set_number'))
        if (!error) server = ((data || []) as ServerSetRow[]).map(r => serverRowToView(r, date))
      }
    }
  } catch {
    // Thrown rather than returned — the same failure, the same answer.
  }
  return server
}

function settleRead(userId: string, date: string, server: ExerciseSetLog[] | null, startedAtSeq: number, includeRefused: boolean): SetsForDateRead {
  if (server) {
    const settled = replaySyncedSince(startedAtSeq, userId, date, server)
    writeLastKnownDay(userId, date, settled)
    return { rows: localViewForDate(userId, date, settled, includeRefused), source: 'server', lastKnown: true }
  }
  const day = loadLastKnown()[dayKey(userId, date)]
  return { rows: localViewForDate(userId, date, day?.rows ?? [], includeRefused), source: 'cache', lastKnown: !!day?.complete }
}

/**
 * The plain-array read every other caller already takes (progression,
 * calibration, finishing a session).
 *
 * Two things about it, both deliberate:
 *  - It falls back to the phone's own copy when the read fails, like the
 *    screen does. Those callers used to get the queue alone on a bad
 *    connection, so Finish could find "no sets" under a screen full of them.
 *  - It still LEAVES OUT a set the server refused. That is what it always
 *    returned (a refused set was in no read at all), and the readers here
 *    decide what is prescribed next: showing a refused set on the grid is a
 *    display fix, and letting one move next week's weight would be a coaching
 *    change nobody asked for.
 *
 * Never throws.
 */
export async function getSetsForDate(userId: string, date: string, opts: { within?: Within } = {}): Promise<ExerciseSetLog[]> {
  const startedAtSeq = syncSeq
  return settleRead(userId, date, await fetchServerSets(userId, date, opts.within), startedAtSeq, false).rows
}

/**
 * SEVERAL DAYS IN ONE READ (18 Nov 2026, the testing-week sweep): the same answer `getSetsForDate` gives for each date,
 * from two queries instead of two per date. Each date is settled exactly as a single read settles it (the phone's own
 * unsent sets laid over the server's, a refused set left out), and a read that could not be made falls back to the
 * phone's copy for every date. Never throws.
 */
export async function getSetsForDates(
  userId: string, dates: string[],
  /** throwOnFail: a failed read THROWS instead of answering from the offline queue alone (the block ramp's offer, B7
   *  review: "not read" must not look like "not done"). */
  opts: { throwOnFail?: boolean } = {},
): Promise<Map<string, ExerciseSetLog[]>> {
  const startedAtSeq = syncSeq
  const out = new Map<string, ExerciseSetLog[]>()
  if (dates.length === 0) return out
  let byDate: Map<string, ExerciseSetLog[]> | null = null
  try {
    const { data: sessions, error: sessionError } = await supabase
      .from('workout_sessions')
      .select('id, date')
      .eq('profile_id', userId)
      .in('date', dates)
    if (!sessionError) {
      const dateOf = new Map(((sessions ?? []) as { id: string; date: string }[]).map(r => [r.id, r.date]))
      byDate = new Map(dates.map(d => [d, [] as ExerciseSetLog[]]))
      if (dateOf.size > 0) {
        const { data, error } = await supabase
          .from('exercise_set_logs')
          .select('*')
          .in('session_id', [...dateOf.keys()])
          .order('exercise_name')
          .order('set_number')
        if (error) byDate = null
        else for (const r of (data || []) as ServerSetRow[]) {
          const date = dateOf.get(r.session_id)
          if (date) byDate.get(date)?.push(serverRowToView(r, date))
        }
      }
    }
  } catch {
    byDate = null
  }
  if (byDate == null && opts.throwOnFail) throw new Error('sets for dates: read failed')
  for (const date of dates) out.set(date, settleRead(userId, date, byDate ? byDate.get(date) ?? [] : null, startedAtSeq, false).rows)
  return out
}

/**
 * Retry the refused set on one row — named by the set, not by a queue id,
 * because the row knows which set it is and has no business knowing how the
 * queue labels things.
 */
export function retryFailedSet(params: {
  userId: string
  date: string
  exerciseId: string
  setNumber: number
  isWarmup: boolean
  dropIndex: number
}): void {
  const key = naturalKey(params.userId, params.date, params.exerciseId, params.setNumber, params.isWarmup, params.dropIndex)
  const item = loadDeadLetter().find(i => i.op.kind === 'upsert' && opNaturalKey(i.op) === key)
  if (item) retryDeadLetterItem(clientIdOf(item.op))
}

/** How long the last-session read may take before the phone answers from what it holds. */
const LAST_SESSION_READ_MS = END_PATH_LIMIT_MS / 2 // one source for every limit (W8 review item 6)
const LIFT_ROWS_PAGE = 60

/**
 * The trainee's most recent session for an exercise strictly before
 * `beforeDate` — ghost values and progression both hang off this. Working
 * sets only.
 *
 * A session that's mid-sync (some sets already landed server-side, others
 * still in the pending store — the normal outcome of a FIFO flush that's
 * still running, or one that stalled offline) is genuinely split across both
 * sources. Earlier versions of this function picked ONE source wholesale
 * (whichever looked "more recent") and silently dropped the other half of
 * that same session. This merges them instead: same-session identity is
 * (user, local date, exercise_id); within that session, sets are deduped on
 * (set_number, is_warmup) with the pending copy winning — it's either a
 * same-session edit made after the last successful sync, or the not-yet-
 * synced half of a session that hasn't fully landed either way.
 */
/**
 * A READ THAT ANSWERED WITH AN ERROR (the lead's review of 41853ba, 30 Nov 2026): the client RESOLVES a refused read
 * (a permission rule, a 500, a paused project) as `{ data: null, error }` rather than throwing, so with throwOnFail it
 * must be thrown here or it reads as "nothing logged". Without throwOnFail it answers as before (rows, else none).
 */
export function lastSessionRowsOrThrow<R>(answered: { data: R[] | null; error?: unknown }, throwOnFail = false): R[] | null {
  if (throwOnFail && answered.error) throw answered.error
  return answered.data
}

export async function getLastSessionSets(
  userId: string,
  exerciseId: string,
  beforeDate: string,
  /** throwOnFail: a failed or timed-out read THROWS instead of answering from the offline queue alone (a caller for
   * whom "nothing read" and "nothing logged" must not look the same: related-lift-price, 30 Nov 2026).
   * onFail: told when the read failed or timed out and the answer below is the offline queue alone (the lead's review of
   * 158d55b, item 1: a ramp slot whose gap came from such an answer is not known). */
  opts: { throwOnFail?: boolean; onFail?: () => void } = {},
): Promise<ExerciseSetLog[]> {
  return latestSessionOf((await readLiftRows(userId, exerciseId, beforeDate, opts)).rows, userId, exerciseId, beforeDate)
}

/**
 * THE SAME ANSWER, SESSION AFTER SESSION, OFF ONE READ (22 Dec 2026): the next weight looks back over several sessions of
 * a lift, and a server read for each would keep a phone in a gym waiting. The rows of the first read answer the later
 * dates; it reads again only past the end of a full page (its oldest session may be cut in half).
 */
export function lastSessionReader(userId: string, exerciseId: string, opts: { onFail?: () => void } = {}): (beforeDate: string) => Promise<ExerciseSetLog[]> {
  let held: { rows: ServerSetRow[]; before: string; more: boolean } | null = null
  return async beforeDate => {
    if (held && beforeDate <= held.before) {
      const sets = latestSessionOf(held.rows.filter(r => r.completed_at < beforeDate), userId, exerciseId, beforeDate)
      const oldest = held.rows.reduce((m, r) => (r.completed_at < m ? r.completed_at : m), '9').slice(0, 10)
      if (!held.more || (sets.length > 0 && sets[0].date > oldest)) return sets
    }
    const got = await readLiftRows(userId, exerciseId, beforeDate, opts)
    held = { ...got, before: beforeDate }
    return latestSessionOf(got.rows, userId, exerciseId, beforeDate)
  }
}

/** Rows a lift's "last time" may be read from: never a warm-up, a malformed row, a drop or a circuit set (readLiftRows says why). */
const speaksForTheLift = (userId: string) => (r: ServerSetRow): boolean =>
  !r.is_warmup && !isMalformedZeroWeight(r) && (r.drop_index ?? 0) === 0 && !isCircuitSet({ ...r, date: r.completed_at.slice(0, 10) }, userId)

/**
 * THE SAME ANSWERS AS THE TWO READERS ABOVE, OFF ROWS SOMEBODY HAS ALREADY READ (23 Dec 2026, coach-log.ts): the coach asked
 * the database for one lift at a time, 68 reads a turn and up to 251, run again every ten minutes. `rowsBefore` hands over a
 * lift's rows before a date, its newest session whole among them; it throws when it could not read them.
 */
export function heldSetReads(rowsBefore: (exerciseId: string, beforeDate: string) => Promise<readonly Record<string, unknown>[]>): { lastSessionSets: typeof getLastSessionSets; sessionReader: typeof lastSessionReader } {
  const lastSessionSets: typeof getLastSessionSets = async (userId, exerciseId, beforeDate, opts = {}) => {
    let rows: ServerSetRow[] = []
    try { rows = ((await rowsBefore(exerciseId, beforeDate)) as unknown as ServerSetRow[]).filter(speaksForTheLift(userId)) } catch (e) {
      if (opts.throwOnFail) throw e
      opts.onFail?.()
    }
    return latestSessionOf(rows, userId, exerciseId, beforeDate)
  }
  return { lastSessionSets, sessionReader: (userId, exerciseId, opts = {}) => before => lastSessionSets(userId, exerciseId, before, opts) }
}

/** One page of a lift's working sets before a date (malformed rows, drops and circuit sets out); `more`: the page was full. */
async function readLiftRows(userId: string, exerciseId: string, beforeDate: string, opts: { throwOnFail?: boolean; onFail?: () => void }): Promise<{ rows: ServerSetRow[]; more: boolean }> {
  let serverRows: ServerSetRow[] = []
  let more = false
  try {
    const read = supabase
      .from('exercise_set_logs')
      .select('*')
      .eq('user_id', userId)
      .eq('exercise_id', exerciseId)
      .eq('is_warmup', false)
      .lt('completed_at', beforeDate)
      .order('completed_at', { ascending: false })
      .limit(LIFT_ROWS_PAGE)
    // NEVER WAIT ON A GYM'S SIGNAL (his report 27 Nov 2026: a swap sat on "Applying…" with no signal). The client
    // retries a read three times with no limit on each; past this the pending-only view below answers.
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('no answer in time')), LAST_SESSION_READ_MS) })
    const answered = await Promise.race([read, late]).finally(() => clearTimeout(timer))
    const data = lastSessionRowsOrThrow(answered, opts.throwOnFail)
    if (answered.error) opts.onFail?.()
    more = (data?.length ?? 0) >= LIFT_ROWS_PAGE
    // Malformed rows are filtered out BEFORE picking "the latest session" —
    // a session that's entirely malformed (e.g. an old chat-logged 0kg entry)
    // must be skipped in favor of the last session with real data, not
    // returned as an empty/wrong "most recent" result.
    // AND NEVER A DROP. A ghost is "what you did on this set last week", and
    // the dedupe below keys on set number alone — so last week's 3·1 would
    // win the key from last week's 3 and offer the DROP's weight as this
    // week's suggestion, ratcheting the lift down every session it is used.
    // AND NEVER A CIRCUIT SET (circuit scoring, 19 Dec 2026): a timed station under fatigue is not a strength test, so it
    // is never "last time" for the card's next weight (isCircuitSet, the one reader).
    serverRows = ((data || []) as ServerSetRow[])
      .filter(speaksForTheLift(userId))
  } catch (e) {
    if (opts.throwOnFail) throw e
    opts.onFail?.()
    // Offline — pending-only view below.
  }
  return { rows: serverRows, more }
}

/** The latest session strictly before `beforeDate` in those rows and the phone's own unsent sets, merged. */
function latestSessionOf(serverRows: readonly ServerSetRow[], userId: string, exerciseId: string, beforeDate: string): ExerciseSetLog[] {
  const pendingSets = loadPending()
    .filter((op): op is { kind: 'upsert'; set: PendingSet } => op.kind === 'upsert')
    .map(op => op.set)
    .filter(s => s.userId === userId && s.exerciseId === exerciseId && !s.isWarmup && s.dropIndex === 0)
    .filter(s => !isCircuitSet({ circuit: s.circuit, date: s.date, exercise_id: s.exerciseId, set_number: s.setNumber }, userId))
    .filter(s => s.completedAt < beforeDate)
    .filter(s => !isMalformedZeroWeight({ weight_kg: s.weightKg, is_bodyweight: s.isBodyweight }))

  // Server rows carry an authoritative session_id but not a date column
  // directly — completed_at's date portion is the established proxy (see
  // getSetsForSession). Pending sets carry their local session date directly
  // (the same `date` field saveSet stamps every set of a session with).
  const dateBySessionId = new Map<string, string>()
  for (const r of serverRows) {
    if (!dateBySessionId.has(r.session_id)) dateBySessionId.set(r.session_id, r.completed_at.slice(0, 10))
  }

  const candidateDates = [...new Set([...dateBySessionId.values(), ...pendingSets.map(s => s.date)])].sort()
  if (candidateDates.length === 0) return []
  const latestDate = candidateDates[candidateDates.length - 1]

  const bySetKey = new Map<string, ExerciseSetLog>()
  for (const r of serverRows) {
    if (dateBySessionId.get(r.session_id) !== latestDate) continue
    bySetKey.set(`${r.set_number}|${r.is_warmup}`, serverRowToView(r, latestDate))
  }
  for (const s of pendingSets) {
    if (s.date !== latestDate) continue
    bySetKey.set(`${s.setNumber}|${s.isWarmup}`, toView(s)) // pending wins on a shared key
  }

  return [...bySetKey.values()].sort((a, b) => a.set_number - b.set_number)
}

/**
 * The local date of the person's last WORKING session strictly before `beforeDate`
 * (any lift), or null when there is none — what a break is measured from
 * (layoff.ts, 8 Oct 2026). Same rules as getLastSessionSets: working sets only,
 * never a drop or a malformed row, and the pending (offline) queue counts, so a
 * session logged yesterday on the train that has not synced yet is not read as a
 * break. A server row's day is its completion instant read on THIS device's
 * calendar; a pending row carries the session date it was stamped with.
 *
 * Throws on a failed read rather than answering null: "no sessions" would read as
 * "never trained", and an unreadable history must not be treated as either. With
 * `exerciseId` (one lift) and NO SIGNAL, it answers from the offline queue instead;
 * any other failure still throws.
 */
/** No signal: the phone says so, or the request never reached a server (no database error code came back). */
function looksOffline(e: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  const err = e as { code?: string; message?: string } | null
  return !err?.code && /fetch|network|timed? ?out|no answer|offline/i.test(String(err?.message ?? e))
}

export async function getLastWorkingSessionDate(
  userId: string, beforeDate: string, exerciseId?: string,
  // STRICT (B7 review M1, 14 Dec 2026): ANY failure throws, the offline queue never answers alone. A question about a PAST
  // day (did the ramp hold then?) cannot be answered from sets waiting to send: "none in the queue" reads as "never trained".
  opts: { strict?: boolean } = {},
): Promise<string | null> {
  // ONE LIFT, when named (28 Nov 2026, the coach's "how did X feel" on an earlier day: is that day the lift's latest
  // session?). Same rules, filtered to the lift, so no second fetcher of last session's sets is needed for a date.
  let read = supabase
    .from('exercise_set_logs')
    .select('*')
    .eq('user_id', userId)
    .eq('is_warmup', false)
  if (exerciseId) read = read.eq('exercise_id', exerciseId)
  // OFFLINE, ONE LIFT ANSWERS FROM THE PHONE'S OWN QUEUE (the lead's review SHOULD 10): the lift's question is "has it been
  // done since?", and a set waiting to send is a yes. ONLY OFFLINE (the re-review): a server that answered with an error
  // still throws, as does the whole-history read (an unreadable history must not read as a break or as "none since").
  let rows: ServerSetRow[] = []
  try {
    const { data, error } = await read
      // BOUNDED IN THE READ (B7 review note, 14 Dec 2026): before HIS LOCAL midnight of the date, so the 40 newest rows
      // are all before it. A day past the date in UTC let a busy session on the date itself (or later ones, for a past
      // date) fill the window and read as "no session before it".
      .lt('completed_at', new Date(`${beforeDate}T00:00:00`).toISOString())
      .order('completed_at', { ascending: false })
      .limit(40)
    if (error) throw error
    rows = (data || []) as ServerSetRow[]
  } catch (e) {
    if (opts.strict || !exerciseId || !looksOffline(e)) throw e
  }
  const server = rows
    .filter(r => !isMalformedZeroWeight(r) && (r.drop_index ?? 0) === 0)
    .map(r => getLocalDateString(new Date(r.completed_at)))
    .filter(d => d < beforeDate)
  const pending = loadPending()
    .filter((op): op is { kind: 'upsert'; set: PendingSet } => op.kind === 'upsert')
    .map(op => op.set)
    .filter(s => s.userId === userId && !s.isWarmup && s.dropIndex === 0 && s.date < beforeDate && (!exerciseId || s.exerciseId === exerciseId))
    .filter(s => !isMalformedZeroWeight({ weight_kg: s.weightKg, is_bodyweight: s.isBodyweight }))
    .map(s => s.date)
  const all = [...server, ...pending].sort()
  return all.length > 0 ? all[all.length - 1] : null
}

/** Rows one read of the training log takes: about three months of a person training four days a week. */
const TRAINING_ROWS = 1000
const TRAINING_READ_MS = 5000
const trainingHeld = new Map<string, { at: number; rows: Promise<ExerciseSetLog[] | null> }>()
let trainingWatched = false
/**
 * EVERY WORKING SET OF THE LAST MONTHS, newest first, on his own dates, the phone's unsent ones included and his own workouts' marked
 * (28 Dec 2026, eased-log.ts: which session was the first after weeks away is read off the log itself). Null when it could not be read:
 * never an empty log. Held until a set changes, so a screen asking for ten cards reads it once.
 */
export function getTrainingRows(userId: string): Promise<ExerciseSetLog[] | null> {
  if (!trainingWatched) { trainingWatched = true; subscribeSetLogView(() => trainingHeld.clear()) }
  const held = trainingHeld.get(userId)
  if (held && Date.now() - held.at < 5 * 60_000) return held.rows
  const rows = readTrainingRows(userId).catch(() => null)
  trainingHeld.set(userId, { at: Date.now(), rows })
  void rows.then(r => { if (r == null && trainingHeld.get(userId)?.rows === rows) trainingHeld.delete(userId) })
  return rows
}
async function readTrainingRows(userId: string): Promise<ExerciseSetLog[]> {
  const read = supabase.from('exercise_set_logs').select('*').eq('user_id', userId).eq('is_warmup', false).order('completed_at', { ascending: false }).limit(TRAINING_ROWS)
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('no answer in time')), TRAINING_READ_MS) })
  const { data, error } = await Promise.race([read, late]).finally(() => clearTimeout(timer))
  if (error) throw error
  let read1 = (data ?? []) as ServerSetRow[]
  // A FULL PAGE THAT SHOWS A BREAK is read one page further back: what he lifted before that break prices the session after it.
  if (read1.length === TRAINING_ROWS && read1.some((r, i) => i > 0 && Date.parse(read1[i - 1].completed_at) - Date.parse(r.completed_at) >= 20 * 864e5)) {
    const more = await supabase.from('exercise_set_logs').select('*').eq('user_id', userId).eq('is_warmup', false).lt('completed_at', read1[read1.length - 1].completed_at).order('completed_at', { ascending: false }).limit(TRAINING_ROWS)
    if (more.error) throw more.error
    read1 = [...read1, ...((more.data ?? []) as ServerSetRow[])]
  }
  const server = read1.filter(r => !r.is_warmup && !isMalformedZeroWeight(r) && (r.drop_index ?? 0) === 0)
    .map(r => serverRowToView(r, getLocalDateString(new Date(r.completed_at))))
  const waiting = loadPending().filter((op): op is { kind: 'upsert'; set: PendingSet } => op.kind === 'upsert').map(op => op.set)
    .filter(s => s.userId === userId && !s.isWarmup && s.dropIndex === 0 && !isMalformedZeroWeight({ weight_kg: s.weightKg, is_bodyweight: s.isBodyweight })).map(toView)
  const key = (s: ExerciseSetLog) => `${s.date}|${s.exercise_id}|${s.set_number}`
  const byKey = new Map(server.map(s => [key(s), s]))
  for (const s of waiting) byKey.set(key(s), s)
  const { withOwnMarks } = await import('./own-day')
  return withOwnMarks(userId, [...byKey.values()]).sort((a, b) => b.date.localeCompare(a.date) || a.set_number - b.set_number)
}

/**
 * A batch containing two sets that resolve to the same (exerciseId,
 * setNumber, isWarmup) — e.g. a seeded day listing "Push Ups" and "Push-Ups"
 * as separate exercises, both slugging to the same id — makes the upsert
 * reject the WHOLE batch with Postgres 21000 ("ON CONFLICT DO UPDATE cannot
 * affect row a second time"), dropping every set in it, not just the
 * colliding one (C0 fix #7/#16). Renumbers any collision to continue after
 * the highest set number already used for that exercise in this batch.
 */
function dedupeAndRenumberSets<T extends { exerciseId: string; setNumber: number; isWarmup?: boolean }>(sets: T[]): T[] {
  const maxSetByExercise = new Map<string, number>()
  const seenKeys = new Set<string>()
  return sets.map(s => {
    const groupKey = `${s.exerciseId}|${s.isWarmup ?? false}`
    let setNumber = s.setNumber
    let key = `${groupKey}|${setNumber}`
    while (seenKeys.has(key)) {
      setNumber = (maxSetByExercise.get(groupKey) ?? setNumber) + 1
      key = `${groupKey}|${setNumber}`
    }
    seenKeys.add(key)
    maxSetByExercise.set(groupKey, Math.max(maxSetByExercise.get(groupKey) ?? 0, setNumber))
    return setNumber === s.setNumber ? s : { ...s, setNumber }
  })
}

/**
 * Direct synced write for HISTORICAL data (dev seeding, backfill tooling) —
 * bypasses the pending store because these rows need explicit completed_at
 * timestamps in the past, which saveSet (deliberately) doesn't accept.
 * Same session-ensure + natural-key upsert semantics as the flush path.
 *
 * Hard-refuses to write to today (or later) — the ONLY callers of this
 * function are dev/seed tooling, which must never be able to overwrite a
 * real logged set in today's live session (that natural-key upsert would
 * silently clobber it). "Today" here follows getAppNow for whichever
 * profile is being seeded, so it respects an active dev-clock override too.
 * Seeded sessions are tagged split_type='seeded' so they're distinguishable
 * from genuinely logged training.
 */
export async function writeHistoricalSession(params: {
  userId: string
  date: string
  weekNumber: number | null
  day: string
  sets: Array<{
    exerciseId: string
    exerciseName: string
    setNumber: number
    weightKg: number
    repsCompleted: number
    rpe?: number | null
    unit?: SetUnit
    isBodyweight?: boolean
    isWarmup?: boolean
    bareName?: boolean
    /** Historical seeding may carry an added-load figure; omitted from the payload when absent, see addedLoadPayload. */
    addedLoadKg?: number | null
    completedAt: string
  }>
}): Promise<void> {
  if (params.sets.length === 0) return
  const todayLocal = getLocalDateString(getAppNow(params.userId))
  if (params.date >= todayLocal) {
    throw new Error(
      `writeHistoricalSession refuses to write to ${params.date} — must be strictly before today (${todayLocal}) so seed/historical data can never touch a live session.`
    )
  }
  const sessionId = await ensureSessionSynced(params.userId, params.date, 'seeded')
  const rows = dedupeAndRenumberSets(params.sets).map(s => ({
    session_id: sessionId,
    user_id: params.userId,
    exercise_id: s.exerciseId,
    exercise_name: s.exerciseName,
    week_number: params.weekNumber,
    day: params.day,
    set_number: s.setNumber,
    weight_kg: s.weightKg,
    reps_completed: s.repsCompleted,
    rpe: s.rpe ?? null,
    unit: s.unit ?? 'reps',
    is_bodyweight: s.isBodyweight ?? false,
    is_warmup: s.isWarmup ?? false,
    completed_at: s.completedAt,
    ...addedLoadPayload(s.addedLoadKg ?? null),
    ...(params.sets.some(x => x.bareName) ? { client_id: s.bareName ? BARE_NAME_ID + generateClientId() : null } : {}),
  }))
  // Same two-target ladder as the live path — seeding must keep working on a
  // database that has not run the drop migration. Seeded rows are never drops,
  // so the old target is exactly right there.
  const { error } = await supabase
    .from('exercise_set_logs')
    .upsert(rows, { onConflict: CONFLICT_WITH_DROP })
  if (error && isUnmatchedConflictTargetError(error)) {
    const { error: legacyError } = await supabase
      .from('exercise_set_logs')
      .upsert(rows, { onConflict: CONFLICT_BEFORE_DROP })
    if (legacyError) throw legacyError
    return
  }
  if (error) throw error
}

/**
 * A WHOLE SESSION DELETED OR PUT BACK (his ruling 29 Nov 2026, "Delete, with Undo"; session-delete.ts). The rows are
 * removed or written on the server by the caller; this is the phone's half. `forget` drops the day's kept copy and its
 * registry entry, so no screen draws the deleted sets from the phone, and refuses (false) while that day still has sets
 * waiting to send: they would re-create the session the moment the signal came back. `restore` drops the kept copy too,
 * so the put-back rows are read fresh. Either way every screen reading sets is told to re-read.
 */
export function sessionRowsChanged(userId: string, date: string, how: 'forget' | 'restore', restoredRows: Record<string, unknown>[] = []): boolean {
  if (how === 'forget') {
    const waiting = loadPending().some(op => (op.kind === 'upsert' ? op.set : op.del).userId === userId && (op.kind === 'upsert' ? op.set : op.del).date === date)
    if (waiting) return false
    const reg = loadRegistry()
    if (reg[dayKey(userId, date)]) { delete reg[dayKey(userId, date)]; saveRegistry(reg) }
    const kept = loadLastKnown()
    if (kept[dayKey(userId, date)]) { delete kept[dayKey(userId, date)]; saveLastKnown(kept) }
  } else {
    // The put-back rows ARE the day as the server now holds it: an open card draws them at once, as it drew the
    // deletion, without waiting for a read nothing would start.
    writeLastKnownDay(userId, date, (restoredRows as unknown as ServerSetRow[]).map(r => serverRowToView(r, date)))
  }
  notifyListeners()
  return true
}

/** Dev tool: wipe a profile's unified logging data (sets + their session rows + local caches). */
export async function clearAllSetLogs(userId: string): Promise<void> {
  const { error: setsError } = await supabase.from('exercise_set_logs').delete().eq('user_id', userId)
  if (setsError) throw setsError
  const { error: sessionsError } = await supabase.from('workout_sessions').delete().eq('profile_id', userId)
  if (sessionsError) throw sessionsError
  if (hasStorage()) {
    localStorage.removeItem(PENDING_KEY)
    localStorage.removeItem(SESSION_REGISTRY_KEY)
    // The phone's own copy goes with them — otherwise the next failed read
    // would draw the sets this wipe has just deleted.
    localStorage.removeItem(LAST_KNOWN_KEY)
  }
  notifyListeners()
}

/** All working+warmup sets attached to a synced session id (Part 4 dashboard read). */
export async function getSetsForSession(sessionId: string): Promise<ExerciseSetLog[]> {
  const { data, error } = await supabase
    .from('exercise_set_logs')
    .select('*')
    .eq('session_id', sessionId)
    .order('exercise_name')
    .order('set_number')
  // A query error must never look like "genuinely zero sets" — that
  // ambiguity is exactly what made an earlier Session History bug
  // undiagnosable (see exercise-history.ts's getSessionHistory, which
  // surfaces this same distinction to its callers).
  if (error) {
    console.error(`getSetsForSession(${sessionId}) failed:`, error)
    throw error
  }
  return ((data || []) as ServerSetRow[]).map(r => serverRowToView(r, r.completed_at.slice(0, 10)))
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

interface LegacyQueueItem {
  user_id: string
  exercise_name: string
  week_number: number
  day: string
  set_number: number
  weight_kg: number
  reps_completed: number
  rpe?: number | null
  queued_at: string
}

/** Drain the pre-C0 offline queue (set_logs-shaped) into the pending store so nothing queued before the update is lost. */
function migrateLegacyQueue(): void {
  if (!hasStorage()) return
  try {
    const raw = localStorage.getItem(LEGACY_QUEUE_KEY)
    if (!raw) return
    const items: LegacyQueueItem[] = JSON.parse(raw)
    for (const item of items) {
      if (!item?.user_id || !item?.exercise_name) continue
      // Weight-0 legacy queue rows are the bulk-button fabrications (L6) — drop them.
      if (!item.weight_kg || item.weight_kg <= 0) continue
      saveSet({
        userId: item.user_id,
        date: (item.queued_at || new Date().toISOString()).slice(0, 10),
        weekNumber: item.week_number ?? null,
        day: item.day,
        // Local import — avoid a static cycle with exercise-db's heavyweight module graph.
        exerciseId: item.exercise_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
        exerciseName: item.exercise_name,
        setNumber: item.set_number,
        weightKg: item.weight_kg,
        repsCompleted: item.reps_completed,
        rpe: item.rpe ?? null,
        unit: 'reps',
      })
    }
    localStorage.removeItem(LEGACY_QUEUE_KEY)
  } catch {
    // Malformed legacy queue — leave it; nothing new depends on it.
  }
}

let initialized = false

export function initSetLogStore(): void {
  if (initialized || typeof window === 'undefined') return
  initialized = true
  migrateLegacyQueue()
  window.addEventListener('online', () => {
    consecutiveFailures = 0
    notifyListeners()
    void flushPending()
  })
  window.addEventListener('offline', notifyListeners)
  if (loadPending().length > 0) void flushPending()
}

/** Test seam — resets module state between test scenarios. */
export function __resetForTests(): void {
  listeners = []
  viewListeners = []
  syncSeq = 0
  recentlySynced = []
  flushPromise = null
  isSyncing = false
  consecutiveFailures = 0
  initialized = false
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null }
}
