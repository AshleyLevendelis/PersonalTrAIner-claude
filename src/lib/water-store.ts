// ---------------------------------------------------------------------------
// VISION-ARCHITECTURE.md §5.3 — the one writer for water_logs. Local-first,
// modeled directly on grocery-store.ts's pending-queue/dead-letter shape:
// tap-to-log happens in bursts (several taps across a day, often away from
// good signal), the same "survive a mid-write connectivity drop" problem
// set-log-store/grocery-store's queue already solves.
//
// One row per LOG (not one row per day with a running total) — mirrors
// meal_events' append-only ledger shape. Today's total is a sum over rows;
// undo removes exactly the row a receipt named, never decrements a shared
// counter.
// ---------------------------------------------------------------------------

import { supabase } from './supabase'
import { WATER_TARGET_MIN_ML, WATER_TARGET_MAX_ML } from './water-units'

export interface WaterLogRow {
  id: string
  profile_id: string
  date: string
  amount_ml: number
  source: 'manual' | 'chat'
  client_id: string | null
  created_at: string
}

const PENDING_KEY = 'fitplan_water_pending_v1'
const DEAD_LETTER_KEY = 'fitplan_water_deadletter_v1'
const MAX_SYNC_ATTEMPTS = 5

interface PendingLog {
  id: string
  profileId: string
  date: string
  amountMl: number
  source: 'manual' | 'chat'
  createdAt: string
  attempts: number
}
interface PendingDelete {
  id: string
  profileId: string
  attempts: number
}
/**
 * `seq` names ONE queued op (batch 1 review, 4 Dec 2026). A delete or put-back queued for an entry whose write is being
 * sent right now used to be dropped when that write landed, because the flush cleared every op for the id. Now only
 * the op that was sent comes off, and the newer one runs after it. Ops stored before this have no seq.
 */
type PendingOp = ({ kind: 'upsert'; log: PendingLog } | { kind: 'delete'; del: PendingDelete }) & { seq?: string }

function hasStorage(): boolean {
  return typeof localStorage !== 'undefined'
}
function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}
function opId(op: PendingOp): string {
  return op.kind === 'upsert' ? op.log.id : op.del.id
}
/** The one op, not its entry: its seq, or the entry id for an op stored before seqs. */
function sameOp(a: PendingOp, b: PendingOp): boolean {
  return a.seq !== undefined || b.seq !== undefined ? a.seq === b.seq : opId(a) === opId(b)
}
/** The entry whose op is being sent right now. Its op is never replaced while in flight. */
let inFlight: PendingOp | null = null
function loadPending(): PendingOp[] {
  if (!hasStorage()) return []
  try { return JSON.parse(localStorage.getItem(PENDING_KEY) || '[]') } catch { return [] }
}
function savePending(ops: PendingOp[]): void {
  if (!hasStorage()) return
  localStorage.setItem(PENDING_KEY, JSON.stringify(ops))
}
interface DeadLetterItem { op: PendingOp; reason: 'permanent' | 'max-attempts'; errorMessage: string; failedAt: string }
function loadDeadLetter(): DeadLetterItem[] {
  if (!hasStorage()) return []
  try { return JSON.parse(localStorage.getItem(DEAD_LETTER_KEY) || '[]') } catch { return [] }
}
function saveDeadLetter(items: DeadLetterItem[]): void {
  if (!hasStorage()) return
  localStorage.setItem(DEAD_LETTER_KEY, JSON.stringify(items))
}
function moveToDeadLetter(op: PendingOp, error: unknown, reason: DeadLetterItem['reason']): void {
  // AN ENTRY HE HAS SINCE REMOVED is never put on the badge (the lead's re-review, 1B): a Retry would bring it back. Its
  // removal, queued after it, still runs (a delete matching nothing is fine), so whatever the server holds goes.
  if (op.kind === 'upsert') {
    const ops = loadPending()
    const at = ops.findIndex(o => sameOp(o, op))
    if (ops.some((o, i) => i > at && o.kind === 'delete' && opId(o) === opId(op))) {
      savePending(ops.filter(o => !sameOp(o, op)))
      return
    }
  }
  const errorMessage = (error as { message?: string } | null)?.message ?? String(error)
  saveDeadLetter([...loadDeadLetter(), { op, reason, errorMessage, failedAt: new Date().toISOString() }])
  savePending(loadPending().filter(o => !sameOp(o, op)))
}
function classifyError(error: unknown): 'network' | 'permanent' {
  return (error as { code?: string } | null)?.code ? 'permanent' : 'network'
}

let listeners: Array<() => void> = []
function notifyListeners(): void { listeners.forEach(fn => fn()) }
export function subscribeWaterStore(fn: () => void): () => void {
  listeners.push(fn)
  return () => { listeners = listeners.filter(l => l !== fn) }
}

// ---------------------------------------------------------------------------
// Dead-letter surface (audit §3.5)
//
// This queue could exhaust its five attempts and drop a log permanently with
// NOTHING shown anywhere in the app. Four of the five local-first queues were
// in that state; only logged sets had a screen. The trio below mirrors
// set-log-store's exactly so one indicator can read every queue through the
// same shape, while each store still owns its own key and its own op format —
// the alternative, an indicator that reached into five different localStorage
// layouts itself, is five copies of a rule waiting to drift.
// ---------------------------------------------------------------------------

/** Display-friendly summary of a permanently-failed water op. */
export interface WaterDeadLetterSummary {
  clientId: string
  label: string
  date: string
  reason: DeadLetterItem['reason']
  errorMessage: string
  failedAt: string
}

export function getDeadLetterItems(): WaterDeadLetterSummary[] {
  return loadDeadLetter().map(i => ({
    clientId: opId(i.op),
    label: i.op.kind === 'upsert' ? `${i.op.log.amountMl} ml` : 'Removed log',
    date: i.op.kind === 'upsert' ? i.op.log.date : '',
    reason: i.reason,
    errorMessage: i.errorMessage,
    failedAt: i.failedAt,
  }))
}

/** Re-queues a failed op with its attempt count zeroed, then kicks a flush. */
export function retryDeadLetterItem(clientId: string): void {
  const items = loadDeadLetter()
  const item = items.find(i => opId(i.op) === clientId)
  if (!item) return
  saveDeadLetter(items.filter(i => i !== item))
  const fresh: PendingOp = item.op.kind === 'upsert'
    ? { kind: 'upsert', log: { ...item.op.log, attempts: 0 } }
    : { kind: 'delete', del: { ...item.op.del, attempts: 0 } }
  savePending([...loadPending().filter(o => opId(o) !== clientId), fresh])
  notifyListeners()
  void flushPending()
}

/** Permanently discards a failed op — the user chose not to retry it. */
export function discardDeadLetterItem(clientId: string): void {
  saveDeadLetter(loadDeadLetter().filter(i => opId(i.op) !== clientId))
  notifyListeners()
}

function pendingLogToRow(log: PendingLog): WaterLogRow {
  return { id: log.id, profile_id: log.profileId, date: log.date, amount_ml: log.amountMl, source: log.source, client_id: log.id, created_at: log.createdAt }
}

function mergePendingForProfile(profileId: string, serverRows: WaterLogRow[], date?: string): WaterLogRow[] {
  const byId = new Map(serverRows.map(r => [r.id, r]))
  for (const op of loadPending()) {
    if (op.kind === 'upsert') {
      if (op.log.profileId !== profileId) continue
      // The pending queue is bounded the same way the query is. Merging every
      // pending op into a single day's rows would hand a caller entries it did
      // not ask for — harmless while both callers filter again afterwards, and
      // a trap for the first one that does not.
      if (date !== undefined && op.log.date !== date) continue
      byId.set(op.log.id, pendingLogToRow(op.log))
    } else {
      if (op.del.profileId !== profileId) continue
      byId.delete(op.del.id)
    }
  }
  return [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at))
}

/**
 * ONE DAY'S WATER LOGS — server + pending merged. Never throws offline.
 *
 * BOUNDED TO THE DATE, and that is the whole point. This was `getAllLogs`:
 * `select('*').eq('profile_id', …)` with no date bound, downloading every row
 * a person had ever logged so that both of its callers could immediately
 * filter down to one day and throw the rest away. Someone logging four glasses
 * a day for a year would re-download 1,400 rows to draw one ring.
 */
export async function getLogsForDate(profileId: string, date: string): Promise<WaterLogRow[]> {
  return (await readLogsForDate(profileId, date)).rows
}

/**
 * The same read, saying whether the database answered (the lead's review, 5 Dec 2026): a failed read reads as "no
 * water logged" through getLogsForDate, which is right for a ring and wrong for the chat deciding what to take off.
 */
export async function readLogsForDate(profileId: string, date: string): Promise<{ rows: WaterLogRow[]; readFailed: boolean }> {
  try {
    const { data, error } = await supabase.from('water_logs').select('*').eq('profile_id', profileId).eq('date', date)
    if (error) throw error
    return { rows: mergePendingForProfile(profileId, (data ?? []) as WaterLogRow[], date), readFailed: false }
  } catch {
    return { rows: mergePendingForProfile(profileId, [], date), readFailed: true }
  }
}

/** Today's logged total in ml — a plain sum over today's rows, never a separately-tracked counter. */
export async function getTotalForDate(profileId: string, date: string): Promise<number> {
  const logs = await getLogsForDate(profileId, date)
  return logs.reduce((sum, l) => sum + l.amount_ml, 0)
}

function enqueueUpsert(log: PendingLog): void {
  const ops = loadPending().filter(op => opId(op) !== log.id || (inFlight !== null && sameOp(op, inFlight)))
  ops.push({ kind: 'upsert', log, seq: generateId() })
  savePending(ops)
  notifyListeners()
  void flushPending()
}
function enqueueDelete(id: string, profileId: string): void {
  const ops = loadPending().filter(op => opId(op) !== id || (inFlight !== null && sameOp(op, inFlight)))
  ops.push({ kind: 'delete', del: { id, profileId, attempts: 0 }, seq: generateId() })
  savePending(ops)
  notifyListeners()
  void flushPending()
}

/** Logs one entry, local-first — returns immediately, no network wait. */
export function logWater(input: { profileId: string; date: string; amountMl: number; source: 'manual' | 'chat' }): WaterLogRow {
  const log: PendingLog = { id: generateId(), profileId: input.profileId, date: input.date, amountMl: input.amountMl, source: input.source, createdAt: new Date().toISOString(), attempts: 0 }
  enqueueUpsert(log)
  return pendingLogToRow(log)
}

/** Undo for a just-logged entry — removes exactly the row logWater created. */
export function undoLog(row: WaterLogRow): void {
  enqueueDelete(row.id, row.profile_id)
}

export function deleteLog(row: WaterLogRow): void {
  enqueueDelete(row.id, row.profile_id)
}

/**
 * PUTS A REMOVED LOG BACK, exactly: the same id, amount, day and time (batch 1, 4 Dec 2026: "if they accidentally log
 * 3 500 ml cups ... can they undo all 3?"). An upsert on its own id, so a delete that already synced is undone and
 * one still queued is simply replaced.
 */
export function restoreLog(row: WaterLogRow): void {
  enqueueUpsert({ id: row.id, profileId: row.profile_id, date: row.date, amountMl: row.amount_ml, source: row.source, createdAt: row.created_at, attempts: 0 })
}

// ---------------------------------------------------------------------------
// Background flush — identical shape to grocery-store.ts's doFlush.
// ---------------------------------------------------------------------------

let flushPromise: Promise<void> | null = null
let retryTimer: ReturnType<typeof setTimeout> | null = null
let consecutiveFailures = 0

function scheduleRetry(): void {
  if (typeof window === 'undefined' || retryTimer) return
  const delayMs = Math.min(60_000, 2_000 * 2 ** Math.min(consecutiveFailures, 5))
  retryTimer = setTimeout(() => { retryTimer = null; void flushPending() }, delayMs)
}

export function flushPending(): Promise<void> {
  if (flushPromise) return flushPromise
  if (typeof navigator !== 'undefined' && !navigator.onLine) return Promise.resolve()
  if (loadPending().length === 0) return Promise.resolve()
  flushPromise = doFlush().finally(() => { flushPromise = null })
  return flushPromise
}

async function syncUpsert(log: PendingLog): Promise<void> {
  const { error } = await supabase.from('water_logs').upsert({
    id: log.id, profile_id: log.profileId, date: log.date, amount_ml: log.amountMl, source: log.source, client_id: log.id,
    // ITS OWN TIME, sent (batch 1, 4 Dec 2026): the column defaults to the moment the row lands, so an entry put back
    // by Undo (restoreLog) came back stamped with the Undo's time, out of order in today's list.
    created_at: log.createdAt,
  }, { onConflict: 'id' })
  if (error) throw error
}
async function syncDelete(del: PendingDelete): Promise<void> {
  const { error } = await supabase.from('water_logs').delete().eq('id', del.id)
  if (error) throw error
}

async function doFlush(): Promise<void> {
  const skipThisPass = new Set<string>()
  try {
    while (true) {
      const op = loadPending().find(o => !skipThisPass.has(opId(o)))
      if (!op) break
      const id = opId(op)
      try {
        inFlight = op
        try {
          if (op.kind === 'upsert') await syncUpsert(op.log)
          else await syncDelete(op.del)
        } finally {
          inFlight = null
        }
        savePending(loadPending().filter(o => !sameOp(o, op)))
        consecutiveFailures = 0
        notifyListeners()
      } catch (err) {
        if (classifyError(err) === 'permanent') {
          moveToDeadLetter(op, err, 'permanent')
          notifyListeners()
          continue
        }
        const persisted = loadPending()
        const target = persisted.find(o => sameOp(o, op))
        if (target) {
          const attempts = (target.kind === 'upsert' ? target.log.attempts : target.del.attempts) + 1
          if (target.kind === 'upsert') target.log.attempts = attempts
          else target.del.attempts = attempts
          savePending(persisted)
          if (attempts >= MAX_SYNC_ATTEMPTS) {
            moveToDeadLetter(target, err, 'max-attempts')
            notifyListeners()
            continue
          }
        }
        skipThisPass.add(id)
        consecutiveFailures += 1
        notifyListeners()
      }
    }
  } finally {
    if (loadPending().length > 0) scheduleRetry()
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { consecutiveFailures = 0; void flushPending() })
  window.addEventListener('offline', () => notifyListeners())
}

// ---------------------------------------------------------------------------
// Water target — a plain profile column, read/written directly (not
// queued: it's an occasional settings edit, not a logging burst — same
// "plain async, not local-first" call memory-store.ts makes for facts).
// ---------------------------------------------------------------------------

// ONE RANGE for the water target: the water sheet's steps, Nutrition's box and the coach's card alike (the lead's
// review, 5 Dec 2026: the box took anything over 0, the coach half a litre to 8, the sheet 1 to 6). The sheet's 1-6
// litres is the app's, held in water-units. Outside it is almost always a slip ("30 litres").
export function waterTargetInRange(ml: number): boolean {
  return Number.isFinite(ml) && ml >= WATER_TARGET_MIN_ML && ml <= WATER_TARGET_MAX_ML
}
export const WATER_TARGET_TYPE_LINE = 'Type the target in ml, like 2500.'
export const WATER_TARGET_RANGE_LINE = 'The app sets water targets between 1 and 6 litres a day (1000 to 6000 ml).'

export async function setWaterTargetMl(profileId: string, targetMl: number): Promise<void> {
  const { error } = await supabase.from('fitness_profiles').update({ water_target_ml: targetMl }).eq('id', profileId)
  if (error) throw error
}
