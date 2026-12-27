import { supabase } from './supabase'
import type { UserProfile } from './types'
import { answeredAtMs, gpFieldsFromRow, gpHoldState, waitsForGp, GP_WORDS_AWAITING_SIGN_OFF, SYMPTOMS_NOT_READ, type GpFields, type HealthScreenRow } from './gp-hold'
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

export const HEALTH_SCREEN_COLUMNS = ['health_symptoms', 'health_symptoms_on', 'health_symptoms_at', 'gp_cleared_on', 'current_training', 'current_training_at'] as const
export type HealthScreenPatch = HealthScreenRow
export const HEALTH_SCREEN_NOT_SAVED = GP_WORDS_AWAITING_SIGN_OFF.notSaved

type Tick = Pick<GpFields, 'health_symptoms' | 'health_symptoms_on' | 'health_symptoms_at'>
interface Kept {
  /** `over`: the answer that was on screen when he gave this one (null: it could not be read). */
  symptoms?: Tick & { over?: Tick | null }
  clearance?: { on: string; tick: Tick }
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
    next.symptoms = { ...tickOf(patch), ...(mine != null && last != null && mine <= last ? { health_symptoms_at: new Date(last + 1).toISOString() } : {}),
      over: gpHoldState(before) === 'not_known' ? null : tickOf(before) }
    delete next.clearance
  } else if (patch.gp_cleared_on) next.clearance = { on: patch.gp_cleared_on, tick: tickOf(before) }
  if (patch.current_training !== undefined) next.training = { current_training: patch.current_training, current_training_at: patch.current_training_at ?? null }
  return next
}

/** The server's answers with what this phone kept laid over them, and what of it is still worth keeping. Pure. */
export function mergeHealthScreen(row: Record<string, unknown>, kept: Kept | null): { now: HealthScreenRow; kept: Kept | null; changed: boolean } {
  const read = gpFieldsFromRow(row)
  if (!kept) return { now: read, kept: null, changed: false }
  const now: HealthScreenRow & { [SYMPTOMS_NOT_READ]?: boolean } = { ...read }
  const left: Kept = {}
  if (kept.symptoms) {
    const { over, ...tick } = kept.symptoms
    const mine = answeredAtMs(tick.health_symptoms_at), theirs = answeredAtMs(read.health_symptoms_at), state = gpHoldState(read)
    const given = state === 'not_asked' || (state === 'not_known' ? over === null : !!over && sameTick(over, read))
    const newer = given ? true : mine != null && theirs != null && mine !== theirs ? mine > theirs : null
    // The same moment, or one that cannot be read: the answer that holds the plan stands, his over theirs only when it holds.
    if (newer === true || (newer === null && waitsForGp(tick) && !waitsForGp(read))) {
      Object.assign(now, tick, { gp_cleared_on: null })
      delete now[SYMPTOMS_NOT_READ]
      left.symptoms = kept.symptoms
    }
  }
  if (kept.clearance && gpHoldState(now) === 'held' && sameTick(kept.clearance.tick, now)) {
    now.gp_cleared_on = kept.clearance.on
    left.clearance = kept.clearance
  }
  if (kept.training) {
    const mine = answeredAtMs(kept.training.current_training_at), theirs = answeredAtMs(read.current_training_at)
    if (read.current_training == null || (mine != null && theirs != null && mine > theirs)) {
      Object.assign(now, kept.training)
      left.training = kept.training
    }
  }
  const changed = !!(left.symptoms || left.clearance || left.training)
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

/** `how`: saved; kept on this phone (no column yet, or no signal); or neither (open_only). `now`: the answers that stand. */
export interface HealthSave { how: 'saved' | 'kept' | 'open_only'; now: HealthScreenRow | null }
/** What to tell him, or null when it is saved. */
export const healthSaveSay = (how: HealthSave['how']): string | null =>
  how === 'saved' ? null : how === 'kept' ? HEALTH_SCREEN_NOT_SAVED : GP_WORDS_AWAITING_SIGN_OFF.notKept

/** Read, merged, sent only over the answer that was read, then read again: another phone's newer answer is never written over. */
async function send(profileId: string, kept: Kept): Promise<HealthScreenRow> {
  for (let tries = 0; ; tries++) {
    const { data: row, error } = await supabase.from('fitness_profiles').select('*').eq('id', profileId).maybeSingle()
    if (error) throw error
    if (!row) throw new Error('no profile to save the health answers to')
    const m = mergeHealthScreen(row as Record<string, unknown>, kept)
    if (!m.kept) return m.now
    if (tries >= 3) throw new Error('the health answers would not settle')
    const out: HealthScreenPatch = {
      ...(m.kept.symptoms || m.kept.clearance ? { ...tickOf(m.now), gp_cleared_on: m.now.gp_cleared_on ?? null } : {}),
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
  const kept = withAnswer(keptFor(profileId), patch, before)
  try {
    const now = await send(profileId, kept)
    forget(profileId)
    return { how: 'saved', now }
  } catch (error) {
    if (!HEALTH_SCREEN_COLUMNS.some(c => isMissingColumnError(error as { code?: string; message?: string }, c)) && !isNetworkFailure(error)) throw error
    return { how: writeKept(profileId, kept) ? 'kept' : 'open_only', now: null }
  }
}

/** Sends what this phone kept, quietly, at start. The answers that stand now, or null when nothing was sent. */
export async function sendPendingHealthScreen(profileId: string): Promise<HealthScreenRow | null> {
  const kept = keptFor(profileId)
  if (!kept) return null
  try {
    const now = await send(profileId, kept)
    forget(profileId)
    return now
  } catch (err) { console.error('Health answers kept on this phone still could not be saved:', err); return null }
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
