// ---------------------------------------------------------------------------
// MEAL STORE (M0 skeleton) — the ONE meal-mutation layer
// ---------------------------------------------------------------------------
// Modeled on set-log-store.ts, for the same reason that module exists: the
// discovery round found meal edits split across two disjoint dead paths (a
// UI swap writing a broken table via a never-deployed API, and a chat swap
// mutating an in-memory array nothing rendered). From M0 onward, BOTH the UI
// and the chat action handler route every meal mutation through here.
//
// Live in M0:  recordMealEvent / getTodayLedger against the meal_events
//              append-only ledger — local-first with a persisted pending
//              queue, client_id idempotent retries, and a dead-letter store
//              for permanently-rejected rows (poison-pill safe: one bad
//              event never blocks the queue).
// Stubs in M0: getPools / swapPoolMeal — the pool model's read/swap surface.
//              M1 fills them from meal_plan_slots; until then swapPoolMeal
//              resolves null, which callers surface honestly as "swap not
//              applied" (the chat appends its standard action-failed note).
// ---------------------------------------------------------------------------

import { supabase } from './supabase'
import { getAppNow, getLocalDateString } from './dev-clock'
import type { MacroTargets } from './types'
import { costStoredMeal } from './meal-costing'
import { asWeighedLines } from './as-weighed'
import type { MealIngredientLine } from './food-db'
// Type-only import — meal-generation.ts only imports MealSlotName (a type)
// from this module, so this doesn't create a real circular dependency.
import type { PoolOption } from './meal-generation'

export interface MealMacros {
  kcal: number
  protein: number
  carbs: number
  fat: number
}

export type MealEventType = 'confirmed' | 'swapped_in' | 'extra' | 'skipped'
export type MealEventSource = 'plan' | 'chat' | 'manual'
export type MealSlotName = 'breakfast' | 'lunch' | 'dinner' | 'snack'

export interface RecordMealEventInput {
  profileId: string
  /** YYYY-MM-DD */
  date: string
  slot: MealSlotName | null
  eventType: MealEventType
  mealName: string
  /** Zeros for 'skipped'. */
  macros: MealMacros
  source: MealEventSource
  /** A put-back's ORIGINAL time (the lead's re-review: an Undo re-logs at the time it was first logged); else now. */
  createdAt?: string
}

export interface MealEventRecord extends RecordMealEventInput {
  clientId: string
  createdAt: string
}

export interface TodayLedger {
  targets: MacroTargets
  /** Sum of confirmed + swapped_in + extra event macros (skipped adds zero). */
  eaten: MealMacros
  /** targets − eaten, floored at… nothing: negatives are honest overshoot. */
  remaining: MealMacros
  events: MealEventRecord[]
}

interface PendingEvent extends MealEventRecord {
  attempts: number
  /** Set (and kept on the phone) the moment its insert is first sent. A log that has left the phone may be on the
   *  server even when no reply came back, so its removal is always sent (the lead's re-review, 1A). */
  sent?: boolean
}

const PENDING_KEY = 'fitplan_mealevent_pending_v1'
/**
 * QUEUED VOIDS (batch 1 review, 4 Dec 2026): a removal is local-first like a log. The event leaves every reader at
 * once, the void is kept on the phone until the server takes it, and it is sent only after the event's own insert has
 * landed, so a removal tapped while the log is still sending can never be overtaken by it (the in-flight race), and a
 * removal offline is not refused. Used by the extras' remove, edit and Undo.
 */
const VOID_KEY = 'fitplan_mealevent_voids_v1'
const DEAD_LETTER_KEY = 'fitplan_mealevent_deadletter_v1'
const MAX_ATTEMPTS = 8

function generateClientId(): string {
  return `me_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

function loadPending(): PendingEvent[] {
  try {
    const raw = localStorage.getItem(PENDING_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

/**
 * `strict` for a write he made (a log, a removal): a phone that cannot store it THROWS, so the screen says it did not
 * save (the lead's re-review, 1D: this used to claim an in-memory copy that never existed). The flush's own
 * bookkeeping is not strict: losing it means a retry, never a lost entry.
 */
function savePending(items: PendingEvent[], strict = false): void {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(items))
  } catch (err) {
    if (strict) throw err
  }
}

interface PendingVoid { clientId: string; attempts: number; profileId?: string; label?: string }
const VOID_DEAD_KEY = 'fitplan_mealevent_voids_dead_v1'
function loadVoidDead(): PendingVoid[] {
  try { return JSON.parse(localStorage.getItem(VOID_DEAD_KEY) ?? '[]') } catch { return [] }
}
function saveVoidDead(items: PendingVoid[]): void {
  try { localStorage.setItem(VOID_DEAD_KEY, JSON.stringify(items)) } catch { /* shown again on the next failure */ }
}
/** Removals that have landed this session: a day read that left before one landed must not bring it back (1F). */
const landedVoids = new Set<string>()
function loadVoids(): PendingVoid[] {
  try {
    const raw = localStorage.getItem(VOID_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}
function saveVoids(items: PendingVoid[], strict = false): void {
  try {
    localStorage.setItem(VOID_KEY, JSON.stringify(items))
  } catch (err) {
    if (strict) throw err
  }
}
/** Hidden from every reader: removals waiting to be sent, and those that have landed this session. */
function queuedVoidIds(): Set<string> {
  return new Set([...loadVoids().map(v => v.clientId), ...landedVoids])
}

function loadDeadLetter(): PendingEvent[] {
  try {
    const raw = localStorage.getItem(DEAD_LETTER_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveDeadLetter(items: PendingEvent[]): void {
  try {
    localStorage.setItem(DEAD_LETTER_KEY, JSON.stringify(items))
  } catch {
    // ignore
  }
}

/**
 * Postgres constraint/validation failures (23xxx integrity, 22xxx data) and
 * PostgREST schema errors are PERMANENT — retrying cannot fix the row.
 * Everything else (network, 5xx) is transient. Same classification the
 * set-log store uses; a permanent failure dead-letters the one row instead
 * of blocking the queue behind it.
 */
function isPermanentError(err: { code?: string } | null): boolean {
  const code = err?.code ?? ''
  return code.startsWith('23') || code.startsWith('22') || code.startsWith('PGRST')
}

// ---------------------------------------------------------------------------
// THE FIFTH QUEUE FINALLY PUBLISHES. Audit §3.5, closed 5 Sep 2026.
//
// Every other local-first store — sets, water, grocery, cardio — has had this
// trio for a while. meal-store was the one that never got it, and three
// separate symptoms all traced back here:
//
//   1. Log a meal on the Nutrition tab and the rings ABOVE it did not move,
//      because the ledger they read is only re-fetched on mount.
//   2. The coach's "calories remaining" stayed on whatever it was when the
//      chat tab last read the day — and chat is the one tab that never
//      unmounts, so "whatever it was" could be hours old.
//   3. A meal event that exhausted its retries dead-lettered in silence:
//      subscribeAllQueues had no meal subscription to repaint the badge with.
//
// One notification, three fixes. Every write path below calls it, including
// the ones inside doFlush — a row leaving the queue is a change to what the
// offline indicator should be showing, exactly as much as a row entering it.
// ---------------------------------------------------------------------------

let listeners: Array<() => void> = []
function notifyListeners(): void { listeners.forEach(fn => fn()) }

/** Subscribe to meal-event queue and ledger changes. Returns its own unsubscribe. */
export function subscribeMealStore(fn: () => void): () => void {
  listeners.push(fn)
  return () => { listeners = listeners.filter(l => l !== fn) }
}

let flushPromise: Promise<void> | null = null
let retryTimer: ReturnType<typeof setTimeout> | null = null
let consecutiveFailures = 0

/**
 * Backoff retry — added 5 Sep 2026 alongside cardio-log-store's, and found
 * the same way: by a gate that asked every queue the same question rather
 * than by anyone noticing this one.
 *
 * doFlush skips a transiently-failed event for the rest of its pass and then
 * returns. Nothing brought it back. The `online` event never fires for a
 * connection that never dropped, so a single 5xx left a meal pending until
 * the user happened to log another one — and it could not even reach
 * MAX_ATTEMPTS, so it never surfaced in the offline indicator either.
 */
function scheduleRetry(): void {
  if (typeof window === 'undefined' || retryTimer) return
  const delayMs = Math.min(60_000, 2_000 * 2 ** Math.min(consecutiveFailures, 5))
  retryTimer = setTimeout(() => { retryTimer = null; void flushPending() }, delayMs)
}

/** Local-first write: persisted to the pending queue synchronously, synced in the background. Returns the record (with its idempotency clientId) immediately. */
export function recordMealEvent(input: RecordMealEventInput): MealEventRecord {
  const record: MealEventRecord = {
    ...input,
    clientId: generateClientId(),
    createdAt: input.createdAt ?? new Date().toISOString(),
  }
  savePending([...loadPending(), { ...record, attempts: 0 }], true)
  // BEFORE the flush, not after: the flush is async and may not even start
  // (offline, or one already in flight), and the thing the screen needs to
  // know — this meal counts now — is already true.
  notifyListeners()
  flushPending()
  return record
}

export function flushPending(): Promise<void> {
  if (flushPromise) return flushPromise
  if (typeof navigator !== 'undefined' && !navigator.onLine) return Promise.resolve()
  if (loadPending().length === 0 && loadVoids().length === 0) return Promise.resolve()
  flushPromise = doFlush().finally(() => { flushPromise = null })
  return flushPromise
}

async function doFlush(): Promise<void> {
  try {
    await syncPass()
  } finally {
    if (loadPending().length > 0 || loadVoids().length > 0) scheduleRetry()
  }
}

/** The insert being sent right now, so a void of it waits for it to land (voidMealEvent). */
let inFlightId: string | null = null

async function syncPass(): Promise<void> {
  await syncInserts()
  await syncVoids()
}

/** A void the server refused for good. A sign-in error (PGRST3xx) is not: it is retried after the session refreshes. */
function voidIsPermanent(err: { code?: string } | null): boolean {
  const code = err?.code ?? ''
  if (code.startsWith('PGRST3')) return false
  return isPermanentError(err)
}

/** Queued voids, each only once its event's own insert has left the queue (landed, dead-lettered, or never sent). */
async function syncVoids(): Promise<void> {
  for (const v of loadVoids()) {
    if (loadPending().some(e => e.clientId === v.clientId)) continue
    const { error } = await supabase.from('meal_events').update({ voided_at: new Date().toISOString() }).eq('client_id', v.clientId)
    if (!error) {
      // The remembered server half still holds the event as it was read; once the void has landed it would come back
      // the moment it left the queue (found by verify:self-logging). Take it out of every remembered day.
      for (const [k, evs] of serverEventCache) if (evs.some(e => e.clientId === v.clientId)) serverEventCache.set(k, evs.filter(e => e.clientId !== v.clientId))
      landedVoids.add(v.clientId)
      saveVoids(loadVoids().filter(x => x.clientId !== v.clientId))
      consecutiveFailures = 0
      notifyListeners()
      continue
    }
    const bumped = { ...v, attempts: v.attempts + 1 }
    if (voidIsPermanent(error) || bumped.attempts >= MAX_ATTEMPTS) {
      // ON THE BADGE, never thrown away (1C): the food comes back on screen, because the server still has it.
      console.error(`meal_events void not taken (${error.code ?? 'network'})`, error.message)
      saveVoidDead([...loadVoidDead().filter(x => x.clientId !== v.clientId), bumped])
      saveVoids(loadVoids().filter(x => x.clientId !== v.clientId))
      notifyListeners()
    } else {
      saveVoids(loadVoids().map(x => (x.clientId === v.clientId ? bumped : x)))
      consecutiveFailures += 1
    }
  }
}

/**
 * Takes a logged event off, local-first (batch 1 review). It leaves the ledger, the snapshot and the eaten-by-day
 * reads at once and the void is sent when it can be: never refused offline, never before its own insert lands. Only a
 * log that has NEVER left the phone is dropped with its insert; one that has been sent even once may be on the server
 * whatever reply came back (a lost reply, a reload mid-send), so its removal is always sent (the lead's re-review, 1A).
 * Throws when the phone cannot store it, so the screen can say so (1D).
 */
export function queueVoidMealEvent(clientId: string): void {
  const pending = loadPending()
  const own = pending.find(e => e.clientId === clientId)
  if (own && !own.sent && inFlightId !== clientId) {
    savePending(pending.filter(e => e.clientId !== clientId), true)
  } else if (!loadVoids().some(v => v.clientId === clientId)) {
    const known = own ?? [...serverEventCache.values()].flat().find(e => e.clientId === clientId)
    saveVoids([...loadVoids(), { clientId, attempts: 0, profileId: known?.profileId, label: known?.mealName }], true)
  }
  notifyListeners()
  void flushPending()
}

async function syncInserts(): Promise<void> {
  // Reload fresh each iteration so events queued mid-flush still drain, and
  // skip transient failures for the rest of the pass — no op ever blocks
  // the ones behind it (the set-log store's poison-pill lesson).
  const skipThisPass = new Set<string>()
  for (;;) {
    const queue = loadPending().filter(e => !skipThisPass.has(e.clientId))
    const next = queue[0]
    if (!next) return

    inFlightId = next.clientId
    if (!next.sent) savePending(loadPending().map(e => (e.clientId === next.clientId ? { ...e, sent: true } : e)))
    const { error } = await supabase.from('meal_events').insert({
      profile_id: next.profileId,
      date: next.date,
      slot: next.slot,
      event_type: next.eventType,
      meal_name: next.mealName,
      macros: next.macros,
      source: next.source,
      client_id: next.clientId,
      created_at: next.createdAt,
    })
    inFlightId = null

    if (!error || error.code === '23505') {
      // Synced — or already synced by an earlier retry (unique client_id
      // rejected the duplicate), which is the idempotency working.
      // AND STILL COUNTED (9 Nov 2026, QA round 3): leaving the queue took the event out of the instant snapshot
      // until the next server read, because the snapshot is the last server answer plus the queue. A screen reading
      // the snapshot on this very notification dropped the meal it had just logged ("Next" under a meal eaten).
      const cached = serverEventCache.get(cacheKey(next.profileId, next.date))
      if (cached && !cached.some(e => e.clientId === next.clientId)) {
        const { attempts: _attempts, sent: _sent, ...synced } = next
        serverEventCache.set(cacheKey(next.profileId, next.date), [...cached, synced])
      }
      savePending(loadPending().filter(e => e.clientId !== next.clientId))
      consecutiveFailures = 0
      notifyListeners()
      continue
    }

    // A LOG HE HAS ALREADY REMOVED is never dead-lettered (the lead's re-review, 1B): a Retry on the badge would bring
    // back food he took off. It leaves the queue, and its void (now free to go) is sent whatever happened to it.
    if ((isPermanentError(error) || next.attempts + 1 >= MAX_ATTEMPTS) && loadVoids().some(v => v.clientId === next.clientId)) {
      savePending(loadPending().filter(e => e.clientId !== next.clientId))
      notifyListeners()
      continue
    }

    if (isPermanentError(error)) {
      console.error(`meal_events row permanently rejected (${error.code}) — dead-lettering`, error.message)
      saveDeadLetter([...loadDeadLetter(), next])
      savePending(loadPending().filter(e => e.clientId !== next.clientId))
      notifyListeners()
      continue
    }

    // Transient: bump attempts (dead-letter past the cap) and move on.
    // `sent` kept: `next` was read before it was marked, and a lost reply is exactly the case it exists for (1A).
    const bumped = { ...next, sent: true, attempts: next.attempts + 1 }
    if (bumped.attempts >= MAX_ATTEMPTS) {
      saveDeadLetter([...loadDeadLetter(), bumped])
      savePending(loadPending().filter(e => e.clientId !== next.clientId))
      notifyListeners()
    } else {
      savePending(loadPending().map(e => (e.clientId === next.clientId ? bumped : e)))
      consecutiveFailures += 1
      skipThisPass.add(next.clientId)
    }
  }
}

export function getDeadLetterCount(): number {
  return loadDeadLetter().length + loadVoidDead().length
}

// ---------------------------------------------------------------------------
// Dead-letter surface (audit §3.5) — a count alone was not enough to build a
// screen on, and nothing read even that. Same trio as set-log-store,
// water-store and grocery-store.
// ---------------------------------------------------------------------------

/** Display-friendly summary of a meal event that permanently failed to sync. */
export interface MealDeadLetterSummary {
  clientId: string
  label: string
  date: string
  errorMessage: string
  failedAt: string
}

export function getDeadLetterItems(): MealDeadLetterSummary[] {
  // A removal the server would not take is on the badge too (1C), its id marked so Retry and Discard know it.
  const voids = loadVoidDead().map(v => ({
    clientId: `void:${v.clientId}`,
    label: `Taking off ${v.label ?? 'a logged food'}`,
    date: '',
    errorMessage: "Wouldn't sync",
    failedAt: new Date(0).toISOString(),
  }))
  return [...voids, ...loadDeadLetter().map(e => ({
    clientId: e.clientId,
    label: e.mealName || e.slot || 'Meal',
    date: e.date,
    // This queue stores the failed event itself rather than a wrapper with a
    // reason, so there is no error string to show. Saying "wouldn't sync" is
    // honest; inventing a cause would not be.
    errorMessage: "Wouldn't sync",
    failedAt: e.createdAt,
  }))]
}

export function retryDeadLetterItem(clientId: string): void {
  if (clientId.startsWith('void:')) {
    const id = clientId.slice(5)
    const v = loadVoidDead().find(x => x.clientId === id)
    if (!v) return
    saveVoidDead(loadVoidDead().filter(x => x.clientId !== id))
    saveVoids([...loadVoids().filter(x => x.clientId !== id), { ...v, attempts: 0 }])
    notifyListeners()
    void flushPending()
    return
  }
  const items = loadDeadLetter()
  const item = items.find(e => e.clientId === clientId)
  if (!item) return
  saveDeadLetter(items.filter(e => e !== item))
  savePending([...loadPending().filter(e => e.clientId !== clientId), { ...item, attempts: 0 }])
  notifyListeners()
  void flushPending()
}

export function discardDeadLetterItem(clientId: string): void {
  if (clientId.startsWith('void:')) saveVoidDead(loadVoidDead().filter(x => x.clientId !== clientId.slice(5)))
  saveDeadLetter(loadDeadLetter().filter(e => e.clientId !== clientId))
  notifyListeners()
}

function sumMacros(events: MealEventRecord[]): MealMacros {
  return events.reduce(
    (acc, e) => ({
      kcal: acc.kcal + (e.macros?.kcal ?? 0),
      protein: acc.protein + (e.macros?.protein ?? 0),
      carbs: acc.carbs + (e.macros?.carbs ?? 0),
      fat: acc.fat + (e.macros?.fat ?? 0),
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  )
}

// ---------------------------------------------------------------------------
// THE SERVER HALF, REMEMBERED — so a number that is already known does not
// wait on a round trip to be shown.
//
// Ashley, 8 Sep 2026: "tapping Log this meal doesn't update the daily calorie
// counter without an app reload." The WRITE was already local-first and
// instant. The READ was not: getTodayLedger begins with an await on a
// meal_events select and only merges the pending queue after it resolves, so
// every screen showing today's calories sat on its old figure until the
// network answered. Measured in the harness at ?slow=5000: the tap logged the
// meal locally in the same tick and the counter stayed on 0 for five full
// seconds. On a phone whose request hangs rather than fails — a wifi-to-cell
// handover — that wait has no end, which is the "requires an app reload" she
// saw.
//
// So the server's rows for a day are kept here after each successful read,
// and getLedgerSnapshot recomputes the totals from them plus the pending
// queue with NO network at all. Every write notifies, every listener can then
// have the new number synchronously, and the authoritative re-read still runs
// behind it and corrects anything it needs to.
//
// NULL UNTIL THE SERVER HAS ACTUALLY ANSWERED ONCE, and that is the whole
// honesty of it: a cache that answered "you have eaten nothing" before it had
// ever heard from the server would be inventing a fact about someone's day.
// A failed read leaves the cache untouched rather than writing an empty one.
// ---------------------------------------------------------------------------

/** Server rows per `profileId|date`, from the last successful getTodayLedger. */
const serverEventCache = new Map<string, MealEventRecord[]>()
/** Bounded so a long-lived session that walks the history does not grow forever. */
const MAX_CACHED_DAYS = 14
/**
 * Events voided since the last server read.
 *
 * An undo of an ALREADY-SYNCED event does not touch the pending queue, so
 * without this the snapshot would go on counting a meal the user has just
 * removed. Cleared wholesale by the next successful server read, deliberately:
 * that read filters `voided_at IS NULL`, so its answer is the truth about
 * every id at once — including a void that failed, which must put the meal
 * back on screen (see voidMealEvent).
 */
const locallyVoided = new Set<string>()

function cacheKey(profileId: string, date: string): string {
  return `${profileId}|${date}`
}

/** The one merge. Both the async read and the synchronous snapshot go through it so they cannot drift apart. */
function mergeEvents(serverEvents: MealEventRecord[], profileId: string, date: string): MealEventRecord[] {
  const seen = new Set(serverEvents.map(e => e.clientId))
  const localOnly = loadPending().filter(e => e.profileId === profileId && e.date === date && !seen.has(e.clientId))
  const voids = queuedVoidIds()
  return [...serverEvents, ...localOnly]
    .filter(e => !locallyVoided.has(e.clientId) && !voids.has(e.clientId))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

/** Which meal events count as EATEN, the one rule for the screens' day total and the coach's past days (stage 3,
 *  17 Nov 2026: getEatenByDate had its own copy of this list, held equal by nothing). */
export function isEatenEvent(e: { eventType: string }): boolean {
  return e.eventType === 'confirmed' || e.eventType === 'swapped_in' || e.eventType === 'extra'
}

function eatenFrom(events: MealEventRecord[]): MealMacros {
  return sumMacros(events.filter(isEatenEvent))
}

/** What a screen can know about today without asking the network. */
export interface LedgerSnapshot {
  eaten: MealMacros
  events: MealEventRecord[]
}

/**
 * Today's eaten totals, computed with no network, or null when the server's
 * half of the day has never been read in this session.
 *
 * No `targets` and so no `remaining`: a caller that needs the remaining
 * arithmetic has a target to hand and can use getTodayLedger. Asking this
 * function for one would mean inventing a target shape for callers that only
 * want the eaten figure — which is how a zeroed placeholder ends up rendered
 * as somebody's calorie goal.
 */
export function getLedgerSnapshot(profileId: string, date: string): LedgerSnapshot | null {
  const serverEvents = serverEventCache.get(cacheKey(profileId, date))
  if (!serverEvents) return null
  const events = mergeEvents(serverEvents, profileId, date)
  return { eaten: eatenFrom(events), events }
}

/**
 * The "remaining today" arithmetic: targets − Σ(eaten events). Local-first
 * read — merges the server's rows for the day with anything still in the
 * pending queue (deduped by client_id), so an event shows in the ledger the
 * instant it's recorded, airplane mode included. Negative remaining is
 * honest overshoot, never clamped.
 *
 * Also fills the snapshot cache above, which is what lets the next write move
 * the number on screen without coming back here.
 */
export async function getTodayLedger(
  profileId: string,
  date: string,
  targets: MacroTargets,
): Promise<TodayLedger> {
  return (await readTodayLedger(profileId, date, targets)).ledger
}

/**
 * The same read, saying whether the SERVER answered (the lead's re-review, 5 Dec 2026). getTodayLedger falls back to
 * the cache and the queue, which is right for a screen and wrong for the chat deciding what to take off or put back:
 * a cold cache offline reads as "nothing logged", and an Undo off it would log a second copy.
 */
export async function readTodayLedger(
  profileId: string,
  date: string,
  targets: MacroTargets,
): Promise<{ ledger: TodayLedger; fromServer: boolean }> {
  let fromServer = false
  let serverEvents: MealEventRecord[] = []
  try {
    const { data, error } = await supabase
      .from('meal_events')
      .select('client_id, date, slot, event_type, meal_name, macros, source, created_at')
      .eq('profile_id', profileId)
      .eq('date', date)
      .is('voided_at', null) // append-only ledger's undo primitive (§2.5) — a voided event never counts
      .order('created_at', { ascending: true })
    // A FAILED READ IS NOT "NOTHING EATEN" (8 Nov 2026, QA round 3): the error came back as data null, was read as no
    // events and CACHED, so offline a logged breakfast dropped out of the day ("1 of 4 meals") and showed as Next.
    if (error) throw error
    serverEvents = (data ?? []).filter(row => !landedVoids.has(row.client_id)).map(row => ({
      profileId,
      date: row.date,
      slot: row.slot,
      eventType: row.event_type,
      mealName: row.meal_name,
      macros: row.macros ?? { kcal: 0, protein: 0, carbs: 0, fat: 0 },
      source: row.source,
      clientId: row.client_id ?? `server_${row.created_at}`,
      createdAt: row.created_at,
    }))
    // The server has spoken, so remember what it said — and drop every local
    // void, since this answer already reflects the ones that landed and
    // correctly still carries the ones that did not.
    serverEventCache.set(cacheKey(profileId, date), serverEvents)
    fromServer = true
    locallyVoided.clear()
    if (serverEventCache.size > MAX_CACHED_DAYS) {
      const oldest = serverEventCache.keys().next().value
      if (oldest !== undefined) serverEventCache.delete(oldest)
    }
  } catch {
    // Offline — the pending queue below is still the truth for today, and the
    // cache is LEFT ALONE. Writing an empty server half here would let
    // getLedgerSnapshot start answering "nothing eaten" off a read that never
    // happened. What the server last said for this day still counts.
    serverEvents = serverEventCache.get(cacheKey(profileId, date)) ?? []
  }

  const events = mergeEvents(serverEvents, profileId, date)
  const eaten = eatenFrom(events)
  const remaining: MealMacros = {
    kcal: targets.calories - eaten.kcal,
    protein: targets.protein - eaten.protein,
    carbs: targets.carbs - eaten.carbs,
    fat: targets.fat - eaten.fat,
  }

  return { ledger: { targets, eaten, remaining, events }, fromServer }
}

/**
 * Protein eaten on each of several past days, in ONE query.
 *
 * Exists because the dashboard used to ask getTodayLedger fourteen times in a
 * row, awaiting each — fourteen sequential round trips, on every single switch
 * to the Home tab, for a number that ends up as one streak count. That loop
 * was most of the two-to-four seconds Ashley watched a blank card for on
 * 7 Sep 2026. The comment beside it had said "a single ranged query would be
 * cheaper" since it was written; this is that query.
 *
 * Deliberately the same arithmetic as getTodayLedger and not a second
 * opinion: the same voided-row exclusion, the same three eaten event types,
 * the same merge of the pending queue deduped by client_id. Two ways of
 * counting the same protein is exactly the drift this repo keeps finding.
 *
 * NULL, NOT AN EMPTY MAP, when the read fails. A failed query is not evidence
 * that fourteen days of protein were missed — and the old per-day version's
 * `.catch(() => null)` recorded exactly that, quietly turning a network blip
 * into a broken streak and a dented consistency score. The caller treats null
 * as "unknown" and leaves the number out rather than guessing at zero.
 */
export async function getEatenProteinByDate(
  profileId: string,
  dates: string[],
): Promise<Record<string, number> | null> {
  const byDay = await getEatenByDate(profileId, dates)
  if (!byDay) return null
  return Object.fromEntries(Object.entries(byDay).map(([d, v]) => [d, v.protein]))
}

/** What was logged as eaten on one day: the four numbers, and how many MEALS (an extra counts in the numbers, never as a meal). */
export interface EatenDay { kcal: number; protein: number; carbs: number; fat: number; meals: number }

/**
 * WHAT WAS LOGGED AS EATEN, PER DAY, in one ranged read (runs 3-4, H26,
 * 10 Oct 2026: the coach could not say what was eaten yesterday). The SAME
 * arithmetic getEatenProteinByDate always used, now for all four numbers, so
 * the streak and the coach count one way: no voided rows, the three eaten
 * event types, the pending queue merged and deduped by client_id. Null when
 * the read fails, never a day of zeros.
 */
export async function getEatenByDate(
  profileId: string,
  dates: string[],
): Promise<Record<string, EatenDay> | null> {
  if (dates.length === 0) return {}

  type Row = { date: string; clientId: string; eventType: string; macros: MealMacros | null }
  let serverEvents: Row[] = []
  try {
    const { data, error } = await supabase
      .from('meal_events')
      .select('client_id, date, event_type, macros, created_at')
      .eq('profile_id', profileId)
      .in('date', dates)
      .is('voided_at', null)
    if (error) return null
    serverEvents = (data ?? []).map(row => ({
      date: row.date,
      clientId: row.client_id ?? `server_${row.created_at}`,
      eventType: row.event_type,
      macros: row.macros ?? null,
    }))
  } catch {
    return null
  }

  const wanted = new Set(dates)
  const seen = new Set(serverEvents.map(e => e.clientId))
  const localOnly: Row[] = loadPending()
    .filter(e => e.profileId === profileId && wanted.has(e.date) && !seen.has(e.clientId))
    .map(e => ({ date: e.date, clientId: e.clientId, eventType: e.eventType, macros: e.macros ?? null }))

  const byDate: Record<string, EatenDay> = {}
  for (const date of dates) byDate[date] = { kcal: 0, protein: 0, carbs: 0, fat: 0, meals: 0 }
  const voids = queuedVoidIds()
  for (const e of [...serverEvents, ...localOnly]) {
    if (!isEatenEvent(e) || voids.has(e.clientId)) continue
    const d = byDate[e.date] ?? (byDate[e.date] = { kcal: 0, protein: 0, carbs: 0, fat: 0, meals: 0 })
    d.kcal += e.macros?.kcal ?? 0
    d.protein += e.macros?.protein ?? 0
    d.carbs += e.macros?.carbs ?? 0
    d.fat += e.macros?.fat ?? 0
    // AN EXTRA IS NEVER A MEAL EATEN (batch 1 review): it counts in the day's numbers, not in its meals.
    if (e.eventType !== 'extra') d.meals += 1
  }
  return byDate
}

// ---------------------------------------------------------------------------
// Pool surface (M1) — real reads/writes against meal_plan_slots
// ---------------------------------------------------------------------------

/** Reads a profile's full stored pool, grouped by slot and ordered by pool_index. Empty object (not an error) when nothing has been generated yet. */
/**
 * Marks a pool option the USER explicitly asked for, rather than one the app
 * suggested. Written by executeMealAddition; read by persistPools, which
 * carries such options through a regeneration instead of deleting them.
 *
 * Ashley's ruling, 3 Sep 2026, after asking the coach for steak and then
 * losing it to "Regenerate all": regeneration replaces the app's OWN
 * suggestions; a meal she asked for by name survives. Her words for the
 * alternative: a button called "regenerate" silently undoing a request she
 * made two minutes earlier.
 */
export const USER_REQUESTED_TAG = 'user-requested'

/**
 * A meal the user hearted. Kept across a regenerate for the same reason
 * USER_REQUESTED_TAG is, and kept SEPARATE from it on purpose: "I asked for
 * this by name" and "I like this" are different facts, and one tag meaning
 * both would make either impossible to count later.
 */
export const FAVOURITE_TAG = 'favourite'

/**
 * A MEAL HE ALREADY EATS, added by him: typed on Nutrition, asked of the coach by name, or built from his own foods
 * (his ruling, 11 Nov 2026, "My usual meals first"). Separate from USER_REQUESTED_TAG on purpose: that mark is also
 * on every edited, moved and resized COPY the app makes, and a copy made for one day is not a meal of his. Read by
 * `isFamiliarOption`; never shown as a label.
 */
export const MY_MEAL_TAG = 'my-meal'

/** A dish's tags with the "my meal" mark on. Written where a meal is ADDED by him, never where the app copies one. */
export function tagsMyMeal(tags: string[] | undefined): string[] {
  const list = tags ?? []
  return list.includes(MY_MEAL_TAG) ? list : [...list, MY_MEAL_TAG]
}

/**
 * The pools, AND whether the read actually worked.
 *
 * getPools below returns only the pools and answers a failed read with `{}` —
 * which the Nutrition tab renders as "No meal plan generated yet", i.e. it
 * blames the absence on generation never having run. That is a lie in the one
 * direction that matters: it tells someone whose meals exist to go and make
 * them again, and hands them a button that will delete and rewrite a plan they
 * already had. Callers that put an empty state in front of a person should use
 * this and say something different when `failed` is true.
 */
export async function readPools(profileId: string): Promise<{ pools: Partial<Record<MealSlotName, PoolOption[]>>; failed: boolean }> {
  const { data, error } = await supabase
    .from('meal_plan_slots')
    // `*`, NOT A COLUMN LIST, AND THIS IS LOAD-BEARING. PostgREST resolves
    // column names at parse time, so naming `prep` here fails outright on a
    // database that has not run 20260919120000 — and this read feeds the
    // whole Nutrition tab, so the failure would not be "no cooking method",
    // it would be "no meals, for everybody, until db:push-both runs".
    // `*` needs no column to exist; `row.prep ?? ''` reads both sides.
    .select('*')
    .eq('profile_id', profileId)
    .order('pool_index', { ascending: true })

  if (error || !data) {
    // Logged as well as reported: this used to be a bare `return {}` with no
    // trace anywhere, so a read that failed every time was indistinguishable
    // from a profile that had never generated.
    console.error('Reading meal pools failed — the Nutrition tab will say so rather than claiming none were generated:', error)
    return { pools: {}, failed: true }
  }

  const grouped: Partial<Record<MealSlotName, PoolOption[]>> = {}
  const keptAsStored: string[] = []
  for (const row of data) {
    const slot = row.slot as MealSlotName
    const macros = row.macros ?? { kcal: 0, protein: 0, carbs: 0, fat: 0 }
    // COSTED AS IT IS WEIGHED (15 Oct 2026, H32): the stored numbers are what
    // the food table said when the meal was made. A meal made before it read
    // "raw" and "dry" kept costing raw chicken as cooked and dry couscous as
    // cooked, on the card, in the day's totals and in what the day search
    // served. This is the one read of stored meals, so every reader gets the
    // meal's own lines costed today, or, when today's table cannot cost them
    // as well as it would a new meal, the stored numbers whole.
    const stored = { calories: macros.kcal ?? 0, protein: macros.protein ?? 0, carbs: macros.carbs ?? 0, fat: macros.fat ?? 0 }
    // ONE STATE (18 Oct 2026, runs 7-10, H36/M64): the lines as they are weighed, raw or dry, worked out again on every
    // read (never written back). Energy is carried over line by line, so the costing below sees the same meal.
    const lines = Array.isArray(row.ingredients) ? asWeighedLines(row.ingredients as MealIngredientLine[]) : row.ingredients
    const costing = costStoredMeal(lines, stored)
    if (!costing.recosted) keptAsStored.push(`${slot}: ${row.name}`)
    const option: PoolOption = {
      slot,
      name: row.name,
      ingredients: lines ?? [],
      macros: costing.macros,
      tags: row.tags ?? [],
      // Empty for every pool stored before the column existed, which renders
      // as no method rather than as a wrong one.
      prep: row.prep ?? '',
    }
    if (!grouped[slot]) grouped[slot] = []
    grouped[slot]!.push(option)
  }
  if (keptAsStored.length > 0) console.warn(`Kept the stored numbers for ${keptAsStored.length} meal(s) whose lines today's food table cannot fully cost:`, keptAsStored)
  return { pools: grouped, failed: false }
}

/**
 * The pools alone, empty on failure. Correct for the callers that only want to
 * know what is currently in the pool — a generator asking what to avoid
 * repeating, a swap looking for alternatives — where "couldn't read" and
 * "nothing there" genuinely lead to the same next step.
 */
export async function getPools(profileId: string): Promise<Partial<Record<MealSlotName, PoolOption[]>>> {
  return (await readPools(profileId)).pools
}

/**
 * The one rule for "give me a different one": step forward from where you are,
 * in pool order.
 *
 * THIS IS THE ONLY CHOOSER. It used to exist twice and neither copy worked.
 * swapPoolMeal drew at random, and chat-gemini — which had to pick a target
 * server-side to build the confirm card's before/after macros — took
 * `alternatives[0]`, the first option that isn't the current one. With a pool
 * of five, that made chat swaps ping-pong: A -> B -> A -> B forever, leaving
 * three of the five generated meals unreachable from the chat entirely. The
 * random draw was never the live path at all, because chat-gemini always
 * filled in chooseName.
 *
 * Rotation is deterministic, so N-1 swaps show N-1 different meals and the
 * order is stable across calls and reloads. `options` arrives ordered by
 * pool_index (see getPools), which is what makes "forward" mean something.
 *
 * currentIndex === -1 is the real case where the current meal isn't in the
 * pool — an assembleDay choice, or one added from chat before the pool
 * reloads — and the first option in pool order is the right answer for it.
 */
export function nextPoolOption<T extends { name: string }>(options: T[], currentName?: string): T | null {
  if (options.length === 0) return null
  const currentIndex = currentName ? options.findIndex(o => o.name === currentName) : -1
  const next = options[(currentIndex + 1) % options.length]
  if (next && next.name !== currentName) return next
  // Only reachable when the pool holds nothing but the current meal.
  const other = options.find(o => o.name !== currentName)
  return other ?? null
}

/**
 * Swaps which option from the same slot's stored pool is the current pick.
 * `chooseName` picks that specific pool option (the UI's per-alternative
 * "swap to this" buttons); omitted, picks a random option excluding
 * `currentName` (the chat's simpler "swap this for something else" case).
 * Returns null when there's no other option in the pool to switch to —
 * every caller must surface that as "swap not applied," never invent one.
 *
 * Vision-architecture patch round, fix 5: this used to also call
 * recordMealEvent (eventType 'swapped_in'), which getTodayLedger counts
 * toward `eaten` — so browsing/picking a pool alternative inflated
 * calories-in before anything was actually eaten. Swapping which option is
 * assigned to a slot is a plan-state change, not a consumption event; it no
 * longer touches the ledger. Ledger events come only from explicit
 * eaten/confirm actions.
 */
export async function swapPoolMeal(
  profileId: string,
  slot: MealSlotName,
  currentName?: string,
  chooseName?: string,
): Promise<PoolOption | null> {
  const pools = await getPools(profileId)
  const options = pools[slot] ?? []
  if (options.length === 0) return null

  let chosen: PoolOption | null | undefined
  if (chooseName) {
    chosen = options.find(o => o.name === chooseName)
  } else {
    chosen = nextPoolOption(options, currentName)
  }
  if (!chosen) return null

  return chosen
}

/**
 * Undo for a meal event (VISION-ARCHITECTURE.md §2.5) — meal_events is
 * genuinely append-only with no hard-delete path (it would destroy the
 * audit trail the ledger exists for, and a deleted row can't be replayed
 * idempotently by client_id). A void is a compensating flag, not a
 * deletion: getTodayLedger's `.is('voided_at', null)` filter excludes it
 * from the sum. Keyed on clientId (known immediately at record time), not
 * a server-assigned id, so it also works the instant an undo is tapped —
 * before the local-first write has even synced: if the event is still in
 * the pending queue it's simply dropped there so it never syncs at all;
 * the server-side UPDATE below then matches zero rows in that case, which
 * is correct (nothing to void because nothing was ever written).
 */
export async function voidMealEvent(clientId: string): Promise<boolean> {
  // Captured BEFORE the removal, because it is the discriminator. An event
  // still sitting in the pending queue has never reached the server, so
  // dropping it here IS the whole undo and the UPDATE below matching nothing
  // (or failing outright, offline) changes nothing. An event that is not in
  // the queue has synced, and then the server's answer is the only thing that
  // decides whether the meal is really unlogged.
  // A VOID OF AN INSERT BEING SENT RIGHT NOW waits for it to land (batch 1 review): otherwise the UPDATE could reach the
  // server first, match nothing, and the insert land afterwards still counting.
  if (inFlightId === clientId && flushPromise) await flushPromise.catch(() => undefined)
  const pending = loadPending()
  const wasPendingOnly = pending.some(e => e.clientId === clientId)
  savePending(pending.filter(e => e.clientId !== clientId))
  // A synced event is not in the queue, so dropping it there removes nothing
  // and the snapshot would go on counting it for as long as the UPDATE below
  // takes. Marked here instead, and cleared by the next successful server
  // read — which is also what puts the meal BACK if the void did not land.
  locallyVoided.add(clientId)
  notifyListeners()
  const { error } = await supabase.from('meal_events').update({ voided_at: new Date().toISOString() }).eq('client_id', clientId)
  notifyListeners()
  // RETURNED, NOT SWALLOWED. Until 5 Sep 2026 this error went nowhere: the
  // caller re-read the ledger, the still-un-voided row came straight back,
  // and the meal reappeared on screen a moment after the user tapped Undo
  // with nothing anywhere saying why.
  if (error && !wasPendingOnly) {
    console.error('Voiding a meal event failed:', error)
    return false
  }
  return true
}

/**
 * Void EVERY event in a set — the undo for a slot, not for a row.
 *
 * A slot can hold more than one 'confirmed' event (see loggedEventsBySlot),
 * and the ledger counts every one of them. Undo that voided a single
 * client_id therefore left the remaining copies still counting, so a meal
 * logged twice went to "not logged" on screen while its calories stayed on
 * the day.
 *
 * Sequential for ordering and readability, NOT for isolation — awaiting in a
 * loop propagates a throw exactly as Promise.all would, and claiming
 * otherwise would be a comment asserting a property the code does not have.
 * In practice neither half throws: voidMealEvent's supabase call RETURNS its
 * error rather than raising, and the pending-queue write is synchronous. A
 * partial failure would therefore show up as a copy still counting after an
 * undo, which is what the ledger re-read in the caller would reveal.
 */
export async function voidMealEvents(clientIds: string[]): Promise<boolean> {
  let allVoided = true
  // Every id is attempted even after one fails — a slot's copies are
  // independent rows, and stopping early would leave more of them counting
  // than necessary.
  for (const id of clientIds) {
    if (!(await voidMealEvent(id))) allVoided = false
  }
  return allVoided
}

/**
 * Group logged events by slot, KEEPING EVERY ONE.
 *
 * WHY THIS IS A FUNCTION AND NOT A LOOP IN THE COMPONENT. MealPlan built this
 * map inline as `next[e.slot] = e`, so a slot with two events showed the
 * LAST one and the other became invisible — while getTodayLedger's `eaten`
 * summed both. The screen said "Logged · 320 kcal" and the day's total
 * carried 640, with nothing anywhere to explain the difference, and the
 * per-row undo could only reach the copy it could see.
 *
 * The events kept are the ones the ledger counts as eaten, minus
 * 'swapped_in' — a swap is a plan-state change, not a second helping (see
 * swapPoolMeal's own note), and it is not something a slot's Log button
 * recorded, so it must not turn that button into "Logged". Only 'confirmed'
 * is ever written today (logMealEaten is the single writer), so in practice a
 * slot with two entries is always a genuine double-log.
 *
 * Order is preserved from the ledger, which sorts by createdAt — so [0] is
 * the first log of that slot and the array reads oldest-first.
 */
export function loggedEventsBySlot(events: MealEventRecord[]): Partial<Record<MealSlotName, MealEventRecord[]>> {
  const bySlot: Partial<Record<MealSlotName, MealEventRecord[]>> = {}
  for (const e of events) {
    if (!e.slot) continue
    // AN EXTRA IS NOT THE MEAL (batch 1, 4 Dec 2026): a banana logged under Snack from Nutrition's + counts in the
    // day's totals (isEatenEvent) and never marks the planned snack eaten. extrasBySlot below draws it.
    if (e.eventType !== 'confirmed') continue
    const bucket = bySlot[e.slot]
    if (bucket) bucket.push(e)
    else bySlot[e.slot] = [e]
  }
  return bySlot
}

/** The extras logged under each meal (Nutrition's "Log food or a drink"), oldest first. */
export function extrasBySlot(events: MealEventRecord[]): Partial<Record<MealSlotName, MealEventRecord[]>> {
  const bySlot: Partial<Record<MealSlotName, MealEventRecord[]>> = {}
  for (const e of events) {
    if (!e.slot || e.eventType !== 'extra') continue
    ;(bySlot[e.slot] ??= []).push(e)
  }
  return bySlot
}

/**
 * A FOOD OR DRINK HE LOGS HIMSELF (batch 1, 4 Dec 2026, his "Build as shown"): an 'extra' event under the meal he
 * picked, on the same local-first queue the chat's log_meal writes through, so the rings, Home and the coach's day
 * totals move at once, offline included. voidMealEvent is its remove and its Undo.
 */
export function logExtraFood(profileId: string, date: string, slot: MealSlotName, mealName: string, macros: MealMacros): MealEventRecord {
  return recordMealEvent({ profileId, date, slot, eventType: 'extra', mealName, macros, source: 'manual' })
}

/**
 * Turn 7 gap: nothing ever called recordMealEvent — meal_events had a full
 * local-first writer (above) and an undo primitive (voidMealEvent) but no
 * UI/chat call site, so "log this meal" had no effect anywhere in the app.
 * This is that call site's entry point: a plain "confirmed, logged from the
 * Meals tab" event. voidMealEvent (unchanged) is its undo.
 */
export function logMealEaten(profileId: string, date: string, slot: MealSlotName, mealName: string, macros: MealMacros): MealEventRecord {
  return recordMealEvent({ profileId, date, slot, eventType: 'confirmed', mealName, macros, source: 'manual' })
}

/** Flush when connectivity returns — mirrors set-log-store's listener. */
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { consecutiveFailures = 0; notifyListeners(); flushPending() })
  // Going offline changes nothing in the queue and everything about what the
  // indicator should say, so it is worth a notification of its own — the same
  // pairing water-store makes.
  window.addEventListener('offline', () => notifyListeners())
}

// ---------------------------------------------------------------------------
// Picks (UX-sweep fix) — the persisted per-date override on top of the
// dateless pool. `meal_plan_slots` has no date column by design (any pool
// option is valid for its slot on any day); a "swap to this" or a confirmed
// chat meal-swap is a per-DATE decision — "for today specifically, lunch is
// X" — layered on top. Without this, App.tsx's `manualMealPicks` React
// state was the ONLY record of a swap, and reloading silently reverted it
// while the chat/UI receipt kept claiming "Swapped".
// ---------------------------------------------------------------------------

export async function getMealPicksForDate(profileId: string, date: string): Promise<Partial<Record<MealSlotName, string>>> {
  const { data, error } = await supabase
    .from('meal_plan_picks')
    .select('slot, meal_name')
    .eq('profile_id', profileId)
    .eq('date', date)
  if (error || !data) return {}
  const picks: Partial<Record<MealSlotName, string>> = {}
  for (const row of data) picks[row.slot as MealSlotName] = row.meal_name
  return picks
}

/**
 * Picks for several dates in one read — the strip's upcoming days. Keyed by
 * date; a date with no picks is simply absent. An error reads as "no picks",
 * the rule getMealPicksForDate already applies: the day then shows what the
 * rotation serves, which is a correct plan, just not a customised one.
 */
export async function getMealPicksForDates(profileId: string, dates: string[]): Promise<Record<string, Partial<Record<MealSlotName, string>>>> {
  if (dates.length === 0) return {}
  const { data, error } = await supabase
    .from('meal_plan_picks')
    .select('date, slot, meal_name')
    .eq('profile_id', profileId)
    .in('date', dates)
  if (error || !data) return {}
  const out: Record<string, Partial<Record<MealSlotName, string>>> = {}
  for (const row of data) (out[row.date] ??= {})[row.slot as MealSlotName] = row.meal_name
  return out
}

/**
 * THE PAST IS NOT WRITEABLE — roadmap item 9.
 *
 * A pick says "this is the meal for this slot on this date". Writing one onto
 * a date that has already passed changes what the app would say you had, days
 * after the fact — the exact thing item 9 exists to prevent. Nothing renders
 * past picks today (the Nutrition tab only ever loads today's), so this has no
 * visible symptom right now; it is a loaded gun for the day a real day-by-day
 * diary is built, and the chat's meal-food-add path can already reach it with
 * an arbitrary `date` argument.
 *
 * THROWN, since 27 Sep 2026, along with a failed write. This said "refused
 * rather than thrown" because the callers were fire-and-forget; every caller
 * now awaits inside a try/catch whose catch reports the swap as not applied —
 * and a returned refusal or an ignored upsert error walked straight past all
 * of them, so a swap that never saved still showed on screen. The strip's
 * upcoming days made that worth fixing: a swap there is only ever seen again
 * after a reload, so a silent failure would read as the app forgetting.
 */
export function isPastDateForPicks(date: string, profileId: string | undefined): boolean {
  return date < getLocalDateString(getAppNow(profileId))
}

export async function setMealPick(profileId: string, date: string, slot: MealSlotName, mealName: string): Promise<void> {
  if (isPastDateForPicks(date, profileId)) {
    throw new Error(`Refused to set a meal pick on a past date (${date}) — history is not rewriteable.`)
  }
  const { error } = await supabase
    .from('meal_plan_picks')
    .upsert({ profile_id: profileId, date, slot, meal_name: mealName }, { onConflict: 'profile_id,date,slot' })
  if (error) throw error
}

/**
 * Removes a pick, and SAYS whether it did. Most callers are clearing a pick that
 * regeneration made meaningless and ignore the answer; a caller putting a
 * pick back after a failed write (a meal swapped with another day's) must not
 * report "nothing changed" over a delete that did not happen.
 */
export async function clearMealPick(profileId: string, date: string, slot: MealSlotName): Promise<boolean> {
  const { error } = await supabase.from('meal_plan_picks').delete().eq('profile_id', profileId).eq('date', date).eq('slot', slot)
  return !error
}

