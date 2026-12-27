import { supabase } from './supabase'
import type { UserProfile } from './types'
import { answeredAtMs, gpFieldsFromRow, gpHoldState, withHealthAnswers, waitsForGp, GP_WORDS_AWAITING_SIGN_OFF, SYMPTOMS_NOT_READ, type GpFields, type HealthScreenRow } from './gp-hold'
import { isMissingColumnError } from './missing-column'
import { isNetworkFailure } from './mesocycle-persistence'

// ---------------------------------------------------------------------------
// SAVING THE HEALTH SCREEN'S ANSWERS (gp-hold.ts). A symptom he ticked is never lost quietly, and never written over by an
// older answer. Where the database has no column yet (the migration is run by hand) or there is no signal, the answer is kept
// on this phone WITH THE MOMENT IT WAS MADE, laid over a read of his profile and sent only while it is the newer one:
//   - the server's answer is newer: the kept one is dropped;
//   - the same moment, or one that cannot be read: whichever of the two holds the plan stands;
//   - an answer given over the very one the server holds stands, whatever the two phones' clocks say;
//   - a clearance names the tick it answers (its day, its moment, its signs) and clears no other.
// ---------------------------------------------------------------------------

export const HEALTH_SCREEN_COLUMNS = ['health_symptoms', 'health_symptoms_on', 'health_symptoms_at', 'gp_cleared_on', 'gp_walks_since', 'current_training', 'current_training_at'] as const
export type HealthScreenPatch = HealthScreenRow
/** Sign-up before the migration: the columns that go with the one the database has just refused (all of this screen's, or itself). */
export const goneWith = (refused: string, row: Record<string, unknown>): string[] =>
  (HEALTH_SCREEN_COLUMNS as readonly string[]).includes(refused) ? HEALTH_SCREEN_COLUMNS.filter(c => c in row) : [refused]
const HEALTH_SCREEN_NOT_SAVED = GP_WORDS_AWAITING_SIGN_OFF.notSaved

type Tick = Pick<GpFields, 'health_symptoms' | 'health_symptoms_on' | 'health_symptoms_at'>
interface Kept {
  /** `over`: the answer that was on screen when he gave this one (null: it could not be read). */
  symptoms?: Tick & { gp_walks_since?: string | null; over?: Tick | null }
  clearance?: { on: string; tick: Tick }
  /** His yes to the training plan, and the answers it was said over: it ends no later tick's walks. */
  taken?: { tick: Tick }
  training?: Pick<HealthScreenRow, 'current_training' | 'current_training_at'>
}

const key = (profileId: string) => `fitplan_health_screen_pending_${profileId}`
/** What this phone could not write down (storage full or blocked), for as long as the app is open. */
const inMemory = new Map<string, Kept>()

function keptFor(profileId: string | null | undefined): Kept | null {
  if (!profileId) return null
  const m = inMemory.get(profileId)
  if (m) return m
  try {
    const raw = localStorage.getItem(key(profileId))
    const v = raw ? JSON.parse(raw) : null
    return v && typeof v === 'object' ? v as Kept : null
  } catch { return null }
}
/** What was sent has landed: it goes, but never an answer given while it was on its way (that one is still to send). */
const forgetSent = (profileId: string, sent: Kept) => { if (JSON.stringify(keptFor(profileId)) === JSON.stringify(sent)) forget(profileId) }
const forget = (profileId: string) => { inMemory.delete(profileId); try { localStorage.removeItem(key(profileId)) } catch { /* nothing kept */ } }

const tickOf = (p: GpFields): Tick => ({ health_symptoms: p.health_symptoms ?? null, health_symptoms_on: p.health_symptoms_on ?? null, health_symptoms_at: p.health_symptoms_at ?? null })
const codes = (p: Tick) => [...(p.health_symptoms ?? [])].sort().join()
/** The same tick: its signs, its day and its moment. */
const sameTick = (a: Tick, b: Tick): boolean => codes(a) === codes(b) && (a.health_symptoms_on ?? '').slice(0, 10) === (b.health_symptoms_on ?? '').slice(0, 10)
  && answeredAtMs(a.health_symptoms_at) === answeredAtMs(b.health_symptoms_at)

/** This answer added to what is kept. `before` is what was on screen when he gave it: the tick a clearance answers. */
function withAnswer(kept: Kept | null, patch: HealthScreenPatch, before: GpFields): Kept {
  const next: Kept = { ...kept }
  if (Array.isArray(patch.health_symptoms)) {
    // Never dated at or before the answer it replaces, whatever this phone's clock says.
    const mine = answeredAtMs(patch.health_symptoms_at), last = answeredAtMs(before.health_symptoms_at)
    next.symptoms = { ...tickOf(patch), gp_walks_since: patch.gp_walks_since ?? null, ...(mine != null && last != null && mine <= last ? { health_symptoms_at: new Date(last + 1).toISOString() } : {}),
      over: gpHoldState(before) === 'not_known' ? null : tickOf(before) }
  } else if (patch.gp_cleared_on) next.clearance = { on: patch.gp_cleared_on, tick: tickOf(before) }
  else if (patch.gp_walks_since === null) next.taken = { tick: tickOf(before) }
  if (patch.current_training !== undefined) next.training = { current_training: patch.current_training, current_training_at: patch.current_training_at ?? null }
  return next
}

/**
 * The server's answers with what this phone kept laid over them, and what of it is still worth keeping. Pure.
 * `live`: he is giving the answer NOW. Then no clock is asked. A tick wins over whatever is there (and is dated after it); "None"
 * wins too, except over a tick this phone had not read, which stands and is shown. Times decide only between answers kept and
 * sent late: a phone whose clock ran ten minutes fast had made a tick being made now lose to an older "None".
 */
function mergeHealthScreen(row: Record<string, unknown>, kept: Kept | null, live = false): { now: HealthScreenRow; kept: Kept | null; changed: boolean } {
  const read = gpFieldsFromRow(row)
  if (!kept) return { now: read, kept: null, changed: false }
  const now: HealthScreenRow & { [SYMPTOMS_NOT_READ]?: boolean } = { ...read }
  const left: Kept = {}
  if (kept.symptoms) {
    const { over, ...tick } = kept.symptoms
    const wins = live && !sameTick(tick, read) && (waitsForGp(tick) || !waitsForGp(read))
    const mine = answeredAtMs(tick.health_symptoms_at), theirs = answeredAtMs(read.health_symptoms_at), state = gpHoldState(read)
    const given = state === 'not_asked' || (state === 'not_known' ? over === null : !!over && sameTick(over, read))
    const newer = given || wins ? true : live && waitsForGp(read) ? false : mine != null && theirs != null && mine !== theirs ? mine > theirs : null
    // The same moment, or one that cannot be read: the answer that holds the plan stands, his over theirs only when it holds.
    if (newer === true || (newer === null && waitsForGp(tick) && !waitsForGp(read))) {
      const at = wins && mine != null && theirs != null && mine <= theirs ? new Date(theirs + 1).toISOString() : tick.health_symptoms_at
      Object.assign(now, tick, { health_symptoms_at: at, gp_cleared_on: null,
        // "None" given over walks another phone has ended does not begin them again.
        gp_walks_since: waitsForGp(tick) || state === 'not_asked' || state === 'not_known' ? tick.gp_walks_since ?? null : read.gp_walks_since ?? null })
      delete now[SYMPTOMS_NOT_READ]
      left.symptoms = { ...kept.symptoms, health_symptoms_at: at }
    }
  }
  if (kept.clearance && gpHoldState(now) === 'held' && sameTick(kept.clearance.tick, now)) {
    now.gp_cleared_on = kept.clearance.on
    now.gp_walks_since = now.gp_walks_since ?? now.health_symptoms_on ?? kept.clearance.on
    left.clearance = kept.clearance
  }
  if (kept.taken && !waitsForGp(now) && now.gp_walks_since && sameTick(kept.taken.tick, now)) {
    now.gp_walks_since = null
    left.taken = kept.taken
  }
  if (kept.training) {
    const mine = answeredAtMs(kept.training.current_training_at), theirs = answeredAtMs(read.current_training_at)
    if (read.current_training == null || (mine != null && theirs != null && mine > theirs)) {
      Object.assign(now, kept.training)
      left.training = kept.training
    }
  }
  const changed = !!(left.symptoms || left.clearance || left.taken || left.training)
  return { now, kept: changed ? left : null, changed }
}

/** Kept on this phone. False when the phone would not write it down: it then lasts only while the app is open. */
export function keepHealthScreen(profileId: string, patch: HealthScreenPatch, before: GpFields = {}): boolean {
  return writeKept(profileId, withAnswer(keptFor(profileId), patch, before))
}
function writeKept(profileId: string, kept: Kept): boolean {
  try {
    localStorage.setItem(key(profileId), JSON.stringify(kept))
    inMemory.delete(profileId)
    return true
  } catch { inMemory.set(profileId, kept); return false }
}

/** The answers off a profile row, with a newer one this phone still has to send laid over them. */
export function healthScreenFrom(row: Record<string, unknown>, profileId: string | null | undefined): HealthScreenRow {
  return mergeHealthScreen(row, keptFor(profileId)).now
}

/**
 * THE APP'S OWN COPY FOR THE NEXT OPEN (boot-cache.ts). It is drawn before the server answers, and with no signal it is all there
 * is: an answer kept on this phone is laid over it, and one that could not be read is written so that it is still not known
 * when it comes back (the mark is a symbol, and JSON drops it: it had come back as "never asked", with his lifting under it).
 */
export function healthOnOpening<T extends GpFields & { id?: string }>(kept: T): T {
  return withHealthAnswers(kept, healthScreenFrom(kept as Record<string, unknown>, kept.id))
}
/** Are these the same health answers? (The database writes a moment differently from the app.) */
export const sameHealthAnswers = (a: HealthScreenRow | null | undefined, b: HealthScreenRow | null | undefined): boolean => {
  const said = (p: HealthScreenRow | null | undefined, c: string) => String((p as Record<string, unknown> | null | undefined)?.[c] ?? '').slice(0, 19)
  return gpHoldState(a) === gpHoldState(b) && HEALTH_SCREEN_COLUMNS.every(c => said(a, c) === said(b, c))
}
export const healthForCopy = <T extends GpFields>(p: T): T => (gpHoldState(p) === 'not_known' ? { ...p, health_symptoms: 'not read' as unknown as string[] } : p)

/** `how`: saved; kept on this phone (no column yet, or no signal); or neither (open_only). `now`: the answers that stand. */
export interface HealthSave { how: 'saved' | 'kept' | 'open_only'; now: HealthScreenRow | null }
/** What to tell him, or null when it is saved. */
export const healthSaveSay = (how: HealthSave['how']): string | null =>
  how === 'saved' ? null : how === 'kept' ? HEALTH_SCREEN_NOT_SAVED : GP_WORDS_AWAITING_SIGN_OFF.notKept

/** Read, merged, sent only over the answer that was read, then read again: another phone's newer answer is never written over. */
async function send(profileId: string, given: Kept, live = false): Promise<HealthScreenRow> {
  let kept = given
  for (let tries = 0; ; tries++) {
    const { data: row, error } = await supabase.from('fitness_profiles').select('*').eq('id', profileId).maybeSingle()
    if (error) throw error
    if (!row) throw new Error('no profile to save the health answers to')
    const m = mergeHealthScreen(row as Record<string, unknown>, kept, live)
    if (!m.kept) return m.now
    kept = m.kept
    if (tries >= 3) throw new Error('the health answers would not settle')
    const out: HealthScreenPatch = {
      ...(m.kept.symptoms || m.kept.clearance || m.kept.taken ? { ...tickOf(m.now), gp_cleared_on: m.now.gp_cleared_on ?? null, gp_walks_since: m.now.gp_walks_since ?? null } : {}),
      ...(m.kept.training ?? {}),
    }
    const was = (row as Record<string, unknown>).health_symptoms_at
    const q = supabase.from('fitness_profiles').update(out as Partial<UserProfile>).eq('id', profileId)
    const { error: refused } = await (typeof was === 'string' ? q.eq('health_symptoms_at', was) : q.is('health_symptoms_at', null))
    if (refused) throw refused
  }
}

/** Saves an answer. A real refusal throws, with nothing kept. `before`: the answers as they were on screen. */
export async function saveHealthScreen(profileId: string, patch: HealthScreenPatch, before: GpFields = {}): Promise<HealthSave> {
  const earlier = keptFor(profileId), kept = withAnswer(earlier, patch, before)
  // WRITTEN DOWN FIRST, then sent: closed while a slow save was on its way, the tick was on no phone and on no server.
  const wrote = writeKept(profileId, kept)
  try {
    const now = await send(profileId, kept, true)
    forgetSent(profileId, kept)
    return { how: 'saved', now: healthScreenFrom(now as Record<string, unknown>, profileId) }
  } catch (error) {
    if (!HEALTH_SCREEN_COLUMNS.some(c => isMissingColumnError(error as { code?: string; message?: string }, c)) && !isNetworkFailure(error)) {
      // (Only while it is still the newest answer here: one given since is that answer's own save to settle.)
      if (JSON.stringify(keptFor(profileId)) === JSON.stringify(kept)) { if (earlier) writeKept(profileId, earlier); else forget(profileId) }
      throw error
    }
    return { how: wrote ? 'kept' : 'open_only', now: null }
  }
}

/** Sends what this phone kept, quietly, at start. The answers that stand now, or null when nothing was sent. */
export async function sendPendingHealthScreen(profileId: string): Promise<HealthScreenRow | null> {
  const kept = keptFor(profileId)
  if (!kept) return null
  try {
    const now = await send(profileId, kept)
    forgetSent(profileId, kept)
    return healthScreenFrom(now as Record<string, unknown>, profileId)
  } catch (err) { console.error('Health answers kept on this phone still could not be saved:', err); return null }
}

/** His health answers as the server has them now, with this phone's own kept ones over them; null when they could not be read. */
export async function readHealthScreen(profileId: string): Promise<HealthScreenRow | null> {
  try {
    const { data, error } = await supabase.from('fitness_profiles').select('*').eq('id', profileId).maybeSingle()
    return error || !data ? null : healthScreenFrom(data as Record<string, unknown>, profileId)
  } catch { return null }
}

/** ONE FUNCTION FOR EVERY "My GP says I'm fine to train" (Exercise, Profile, the coach's card): App's, set per person. */
interface Handler { profileId: string; clear: () => Promise<string | null>; undo: () => Promise<string | null>; offer: () => void }
let handler: Handler | null = null
export function setGpClearHandler(h: Handler): void { handler = h }
const NOT_LOADED = "That can't be changed until your profile has loaded."
const mine = (profileId?: string) => (handler && (!profileId || handler.profileId === profileId) ? handler : null)
/** Null when done, else the sentence to show. */
export const requestGpClear = async (profileId?: string): Promise<string | null> => mine(profileId)?.clear() ?? NOT_LOADED
export const requestGpUndo = async (profileId?: string): Promise<string | null> => mine(profileId)?.undo() ?? NOT_LOADED
/** "Build me a training plan", from the line that stays while walks are still ahead of somebody cleared. */
export const requestGpPlan = (profileId?: string): void => mine(profileId)?.offer()

/** He says his GP is happy, in the chat. Only then does the app OFFER the tap; the words themselves clear nothing. */
export function saysGpCleared(text: string): boolean {
  const t = text.toLowerCase().replace(/[\u2018\u2019]/g, "'")
  if (/\b(?:not|hasn'?t|haven'?t|didn'?t|won'?t|until|if|when|before|unless|waiting)\b/.test(t) || t.includes('?')) return false
  return /\b(?:gp|doctor|dr|doc|cardiologist|consultant|surgery|hospital)\b/.test(t)
    && /\b(?:fine|ok|okay|good|safe|cleared|clear|all[- ]clear|go[- ]ahead|happy|signed me off)\b/.test(t)
}
