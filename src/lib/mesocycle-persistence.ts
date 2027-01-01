import { supabase } from './supabase'
import type { MesocycleWeek } from './types'
import { toRow, fromRow, type MesocycleWeekRow } from './mesocycle-shape'
import { snapPlanStart } from './plan-week'
import { getAppNow, getLocalDateString } from './dev-clock'
import { getLocalSetsForDate } from './set-log-store'
import { dayMarkStamp } from './daily-tracking'
import { readBorrowedDay } from './borrowed-day'
import { getActiveSessionRecord } from './active-session-store'
import { readRedFlag } from './red-flag'
import { SAVE_WAIT_MS, connectPlanStore, planInHand, replacePlan, savePlan, sendWeeks, withNewer, type SaveOptions } from './plan-live'

// ---------------------------------------------------------------------------
// Full-fidelity mesocycle round-trip (see the mesocycle_weeks migration for
// the schema rationale). `exercise_plans` deliberately stays untouched here —
// it still backs the chat assistant's schedule-patch feature and remains the
// legacy restore path for profiles created before this table existed.
//
// THE ONLY FILE THAT WRITES THE PLAN TO THE DATABASE, and only from the queue (plan-live.ts): one save at a time, one request a save.
// ---------------------------------------------------------------------------

export type { MesocycleWeekRow }
export { toRow, fromRow }

/**
 * These weeks, in ONE request, so they land whole or not at all. An UPSERT, never a delete and an insert: between those two calls he had no plan in
 * the database, and a dropped connection there lost it (audit, five call sites). `created_at` is written only when it is given: it anchors
 * live-week detection (C0 Part 6), so an edit must carry the plan's own and a new plan its own birth date.
 */
async function sendToStore(profileId: string, weeks: MesocycleWeek[], o: { createdAt?: string; dropAfter?: number; waitMs: number }): Promise<void> {
  if (weeks.length > 0) {
    const rows = weeks.map(week => ({ ...toRow(profileId, week), ...(o.createdAt ? { created_at: o.createdAt } : {}) }))
    const { error } = await inTime(supabase.from('mesocycle_weeks').upsert(rows.length === 1 ? rows[0] : rows, { onConflict: 'profile_id,week_number' }), o.waitMs + sendingMs(rows))
    if (error) throw error
  }
  if (o.dropAfter == null) return
  // Only now, with the plan safely stored, the weeks an older one had past its end. A failure here leaves a few stale trailing weeks: visible,
  // harmless and fixed by the next save, a far better worst case than no plan at all.
  // (One that never answers is given up too, or nothing after it is ever saved.)
  const { error: trimError } = await inTime(supabase.from('mesocycle_weeks').delete().eq('profile_id', profileId).gt('week_number', o.dropAfter), SAVE_WAIT_MS).catch(error => ({ error }))
  if (trimError) console.error('Trimming stale mesocycle weeks failed (plan itself saved):', trimError)
}
/**
 * A REQUEST THAT HANGS IS GIVEN UP (his report 27 Nov 2026: a swap sat on "Applying…" on a gym's signal, where the request neither lands nor fails),
 * and called off, so it cannot land late over what is saved after it.
 */
async function inTime<R>(ask: PromiseLike<R>, waitMs: number): Promise<R> {
  const stop = new AbortController(), able = ask as PromiseLike<R> & { abortSignal?: (s: AbortSignal) => PromiseLike<R> }
  let timer: ReturnType<typeof setTimeout> | undefined
  const slow = new Promise<never>((_, reject) => { timer = setTimeout(() => { reject(new Error('fetch failed: no answer in time')); stop.abort() }, waitMs) })
  try { return await Promise.race([typeof able.abortSignal === 'function' ? able.abortSignal(stop.signal) : ask, slow]) } finally { clearTimeout(timer) }
}
/** More to send is given longer: a whole plan is 400 to 500 kB and a week about 30, and a gym's signal may carry 20 kB a second. */
const FREE_BYTES = 60_000, BYTES_A_MS = 20
export const sendingMs = (rows: unknown): number => Math.round(Math.max(0, JSON.stringify(rows).length - FREE_BYTES) / BYTES_A_MS)
connectPlanStore({
  weeks: sendToStore,
  keep: (id, weeks) => keepWeeks(id, weeks, true),
  kept: (id, weeks) => keepWeeks(id, weeks),
  drop: (id, numbers) => { for (const n of numbers) dropKeptWeeks(id, n) },
  waiting: id => Object.values(loadKept()).filter(k => k.profileId === id && k.sending !== KEEPER).map(k => k.week.week_number),
  onPhone: id => [...keptPlanWeeks(id).values()],
  unsure: isNetworkFailure,
  // (Which lifts and how many sets, whether the session is running, a session borrowed for today, and any day moved, swapped, rested or marked.)
  today: id => { try { const d = getLocalDateString(getAppNow(id)); const logged = getLocalSetsForDate(id, d).rows; return [logged.length, [...new Set(logged.map(r => r.exercise_name))].sort(), getActiveSessionRecord(id, d)?.status === 'running', readBorrowedDay(id, d), dayMarkStamp(id)].join('|') } catch { return '' } },
  redFlag: id => String(readRedFlag(id)?.at ?? ''),
})

/**
 * A whole plan. With `from` (the plan it was worked out from) it is an EDIT: only the weeks it changes are sent, and it is refused when one of those
 * days has changed since (PlanMoved; run it through onLatestPlan). Without, it takes the place of whatever was there: a new plan, or one started
 * again. `preserveCreatedAt`: an edited plan carries its original creation time forward, or live-week detection rewinds to week 1.
 */
export async function saveMesocycle(profileId: string, weeks: MesocycleWeek[], preserveCreatedAt?: string, from?: MesocycleWeek[], who: SaveOptions['who'] = 'his'): Promise<void> {
  if (weeks.length === 0) return
  if (from) { await savePlan(profileId, from, weeks, { createdAt: preserveCreatedAt, who }); return }
  await replacePlan(profileId, weeks, preserveCreatedAt ?? new Date().toISOString())
}

export interface RestoredMesocycle {
  weeks: MesocycleWeek[]
  /**
   * When THIS mesocycle was generated — the anchor for live-week detection
   * (C0 Part 6). The earliest row's created_at: saveMesocycle delete+inserts
   * on regeneration, so this is genuinely the current plan's birth date, and
   * a regenerated plan restarts at week 1 automatically. Null only if the
   * rows predate the created_at column.
   */
  createdAt: string | null
}

/** Returns the full, exact mesocycle for a profile, or null if none is stored (pre-migration profile — caller should fall back to the legacy exercise_plans reconstruction). */
/** `asStored`: without this phone's unsent changes, which are then dropped (they were to a plan another phone has replaced). */
export async function restoreMesocycle(profileId: string, asStored = false): Promise<RestoredMesocycle | null> {
  const readFrom = Date.now()
  const { data, error } = await supabase
    .from('mesocycle_weeks')
    .select('*')
    .eq('profile_id', profileId)
    .order('week_number', { ascending: true })

  if (error || !data || data.length === 0) return null
  const rows = data as (MesocycleWeekRow & { created_at?: string })[]
  const createdAt = rows
    .map(r => r.created_at)
    .filter((c): c is string => !!c)
    .sort()[0] ?? null
  // WITH THE PHONE'S OWN UNSENT CHANGES ON TOP (keptPlanWeeks, below): a swap made with no signal is part of the plan
  // the moment it is made, and a read that lands before it has been sent must not draw the plan without it.
  if (asStored) dropKeptWeeks(profileId)
  const kept = keptPlanWeeks(profileId)
  // (And a change sent while this read was on its way: it is not in the answer.)
  const read = rows.map(fromRow).map(w => kept.get(w.week_number) ?? w), weeks = asStored ? read : withNewer(profileId, read, readFrom)
  // WHERE WEEK 1 BEGINS (snapPlanStart): the stored stamp stays as written; every reader of the plan's start gets the
  // snapped one, so a plan made on a rest-day Sunday begins on Monday everywhere at once.
  return { weeks, createdAt: createdAt ? snapPlanStart(createdAt, weeks[0]?.days) : createdAt }
}

/** Upserts a single week — used by targeted mesocycle edits (swap/ban) so a full resave isn't needed for a one-week patch. */
/**
 * Save exactly the weeks a scoped plan edit touched — 'today' is one week,
 * 'permanent' is the rest of that week's block.
 *
 * ONE SAVER, TWO SURFACES. The swap path grew two copies of this branch, one
 * in App.tsx's handleSwapExercise and one in executeExerciseSwap, and the
 * executor's comment says it "mirrors handleSwapExercise exactly" — which is
 * a promise nothing checks. session-edit's remove and reorder call this
 * instead, so the screen and the coach cannot drift apart about which weeks
 * reached the database.
 */
export async function saveScopedEdit(
  profileId: string,
  mesocycle: MesocycleWeek[],
  weekNumber: number,
  scope: 'today' | 'permanent',
  /**
   * THE SCREEN'S OWN EDITS pass `keepOffline` (10 Nov 2026): with no signal the touched weeks are kept on the phone
   * and sent later, and the answer is 'kept'. Without it a failed save throws, as it always has (the coach's cards).
   */
  options: { keepOffline?: boolean; from?: MesocycleWeek[] } = {},
): Promise<'saved' | 'kept'> {
  return saveWeeks(profileId, weeksTouchedByScope(mesocycle, weekNumber, scope), options.from, { keepOffline: options.keepOffline })
}

/** Exactly these weeks of a plan, in one save. `from`: the plan they were worked out from (absent: the one they replace is whatever is there). */
export async function saveWeeks(profileId: string, weeks: MesocycleWeek[], from?: MesocycleWeek[], options: SaveOptions = {}): Promise<'saved' | 'kept'> {
  if (weeks.length === 0) return 'saved'
  const basis = from ?? planInHand(profileId, [])
  return savePlan(profileId, basis, [...basis.filter(w => !weeks.some(x => x.week_number === w.week_number)), ...weeks].sort((a, b) => a.week_number - b.week_number), options)
}

/**
 * WHICH WEEKS A SCOPED EDIT REACHES — 'today' is one week, 'permanent' is the
 * rest of that week's block.
 *
 * SPLIT OUT OF saveScopedEdit ON 15 Sep 2026, and the reason is that the gate
 * caught it: a caller that CHANGES a run of weeks has to know the same answer
 * the saver uses, and executeCardioSession worked it out for itself. Two
 * computations of one question is how the swap path ended up with three copies
 * of this branch (test:silent-writes §6, the same day).
 *
 * So a caller that needs the weeks asks for them, rather than re-deriving them
 * and hoping the saver agrees.
 */
export function weeksTouchedByScope(
  mesocycle: MesocycleWeek[],
  weekNumber: number,
  scope: 'today' | 'permanent',
): MesocycleWeek[] {
  if (scope === 'today') {
    const week = mesocycle.find(w => w.week_number === weekNumber)
    return week ? [week] : []
  }
  const block = mesocycle.find(w => w.week_number === weekNumber)?.block_number
  return mesocycle.filter(w => w.block_number === block && w.week_number >= weekNumber)
}

export async function saveMesocycleWeek(profileId: string, week: MesocycleWeek, from?: MesocycleWeek[]): Promise<void> {
  await saveWeeks(profileId, [week], from)
}

// ---------------------------------------------------------------------------
// A PLAN CHANGE MADE WITH NO SIGNAL IS KEPT ON THE PHONE AND SENT LATER.
//
// Ashley, 10 Nov 2026: "gyms often don't have WiFi ... We should be able to do as much as possible in the app without
// network." Sets, water, meals, cardio and the shopping list were local-first already. A change to the PLAN was not:
// with no signal, "the machine is taken, swap it" drew the swap, failed to save, put the old exercise back and said
// to check the connection. The one edit a gym floor asks for most was the one a gym with no signal refused.
//
// The weeks an edit touched are whole rows, so keeping them is keeping the edit. For the screen's own edits only
// (swap, remove, move, add, and their Undo): the coach cannot be reached offline at all, and the app's automatic
// re-pricing has no business queuing behind a connection it cannot see.
//
//   - Kept ONLY when the failure is the network's. A refusal from the database is a real error and still throws.
//   - A read of the plan lays kept weeks over what the server holds (restoreMesocycle).
//   - Any later save of the same week that SUCCEEDS drops the kept copy (saveMesocycleWeek), so an older edit is
//     never sent over a newer one. A whole new plan drops them all (saveMesocycle).
//   - Keyed by person and week; a New Plan makes a new person, so an old plan's weeks can never reach a new one.
// ---------------------------------------------------------------------------
const KEPT_PLAN_KEY = 'fitplan_plan_pending_v1'
/** `sending`: written before its first try, by the page that is trying (KEEPER). Closed before the answer came, it is waiting like any other. */
interface KeptWeek { profileId: string; week: MesocycleWeek; keptAt: string; sending?: string }
const KEEPER = `${Date.now()}-${Math.random()}`
const keptKey = (profileId: string, weekNumber: number) => `${profileId}|${weekNumber}`

function loadKept(): Record<string, KeptWeek> {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEPT_PLAN_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed as Record<string, KeptWeek> : {}
  } catch { return {} }
}
const keptListeners = new Set<() => void>()
function storeKept(map: Record<string, KeptWeek>): void {
  try {
    if (Object.keys(map).length === 0) localStorage.removeItem(KEPT_PLAN_KEY)
    else localStorage.setItem(KEPT_PLAN_KEY, JSON.stringify(map))
  } catch { /* storage full or blocked: the caller's save has already thrown or succeeded on its own terms */ }
  for (const l of keptListeners) l()
}
/** Told when the kept weeks change (one kept, one sent), for the line that says something is waiting. */
export function subscribeKeptPlanWeeks(listener: () => void): () => void {
  keptListeners.add(listener)
  return () => { keptListeners.delete(listener) }
}
function dropKeptWeeks(profileId: string, weekNumber?: number): void {
  const map = loadKept()
  let changed = false
  for (const key of Object.keys(map)) {
    if (map[key].profileId !== profileId) continue
    if (weekNumber != null && map[key].week.week_number !== weekNumber) continue
    delete map[key]; changed = true
  }
  if (changed) storeKept(map)
}
/** Whether anything at all is waiting (the "waiting to send" pill, which knows no person). */
export function hasKeptPlanWeeks(): boolean {
  return Object.values(loadKept()).some(k => k.sending !== KEEPER)
}
/** This person's plan weeks changed on the phone and not yet sent, by week number. */
export function keptPlanWeeks(profileId: string): Map<number, MesocycleWeek> {
  const out = new Map<number, MesocycleWeek>()
  for (const kept of Object.values(loadKept())) if (kept.profileId === profileId) out.set(kept.week.week_number, kept.week)
  return out
}

/**
 * The network's own failure, as the Supabase client reports it (a resolved `{ error }` whose message is the
 * browser's fetch error and whose code is empty) or as a thrown fetch error; or anything at all while the phone says
 * it is offline. A Postgres or API refusal carries a code and is NOT one.
 */
export function isNetworkFailure(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  if (!error || typeof error !== 'object') return false
  const e = error as { message?: unknown; code?: unknown; name?: unknown }
  if (typeof e.code === 'string' && e.code.length > 0) return false
  const text = `${typeof e.name === 'string' ? e.name : ''} ${typeof e.message === 'string' ? e.message : ''}`
  return /Failed to fetch|NetworkError|Load failed|network request failed|fetch failed|ERR_INTERNET_DISCONNECTED/i.test(text)
}

function keepWeeks(profileId: string, weeks: readonly MesocycleWeek[], sending = false): void {
  if (weeks.length === 0) return
  const map = loadKept()
  for (const week of weeks) map[keptKey(profileId, week.week_number)] = { profileId, week, keptAt: new Date().toISOString(), ...(sending ? { sending: KEEPER } : {}) }
  storeKept(map)
}

/**
 * Send what is waiting, in one request: it drops its own kept copies when it lands; when it does not, they stay for the next knock. Never throws.
 * Returns how many are still waiting.
 */
let flushing: Promise<number> | null = null
export function sendKeptPlanWeeks(profileId: string): Promise<number> {
  if (flushing) return flushing
  const waiting = () => Object.values(loadKept()).filter(k => k.profileId === profileId && k.sending !== KEEPER).map(k => k.week)
  flushing = (async () => {
    const weeks = waiting()
    if (weeks.length > 0) try { await sendWeeks(profileId, weeks) } catch (error) {
      // A refusal will be refused again: drop it rather than knock for ever. The screen already shows the edit, and
      // the next read brings back what the server holds.
      if (!isNetworkFailure(error)) { console.error('A plan change kept offline was refused and is dropped:', error); for (const w of weeks) dropKeptWeeks(profileId, w.week_number) }
    }
    return waiting().length
  })().finally(() => { flushing = null })
  return flushing
}
