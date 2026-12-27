import { supabase } from './supabase'
import type { UserProfile } from './types'
import { gpFieldsFromRow, SYMPTOMS_NOT_READ, type CurrentTraining, type GpFields } from './gp-hold'
import { isMissingColumnError } from './missing-column'
import { isNetworkFailure } from './mesocycle-persistence'

// ---------------------------------------------------------------------------
// SAVING THE HEALTH SCREEN'S ANSWERS (gp-hold.ts). A symptom he ticked is never lost quietly: where the database has no
// column for it yet (the migration is run by hand) or there is no signal, the answer is kept on this phone, laid over
// every read of his profile so the plan stays held, and sent when it can be. He is told it has not been saved.
// ---------------------------------------------------------------------------

export const HEALTH_SCREEN_COLUMNS = ['health_symptoms', 'health_symptoms_on', 'gp_cleared_on', 'current_training'] as const
export type HealthScreenPatch = GpFields & { current_training?: CurrentTraining | null }

export const HEALTH_SCREEN_NOT_SAVED = "Your health answers couldn't be saved to your account yet. I've kept them on this phone, your plan follows them, and I'll save them when I can."

const key = (profileId: string) => `fitplan_health_screen_pending_${profileId}`

export function pendingHealthScreen(profileId: string | null | undefined): HealthScreenPatch | null {
  if (!profileId) return null
  try {
    const raw = localStorage.getItem(key(profileId))
    const v = raw ? JSON.parse(raw) : null
    return v && typeof v === 'object' ? v as HealthScreenPatch : null
  } catch { return null }
}
export function keepHealthScreen(profileId: string, patch: HealthScreenPatch): void {
  try { localStorage.setItem(key(profileId), JSON.stringify({ ...pendingHealthScreen(profileId), ...patch })) } catch { /* storage blocked: the plan was still built held, and he is told it did not save */ }
}
const forget = (profileId: string) => { try { localStorage.removeItem(key(profileId)) } catch { /* nothing kept */ } }

/** The answers off a profile row, with anything this phone still has to send laid over them. */
export function healthScreenFrom(row: Record<string, unknown>, profileId: string | null | undefined): HealthScreenPatch {
  const read = gpFieldsFromRow(row), kept = pendingHealthScreen(profileId)
  if (!kept) return read
  const over = { ...read, ...kept }
  if (Array.isArray(kept.health_symptoms)) delete (over as { [SYMPTOMS_NOT_READ]?: boolean })[SYMPTOMS_NOT_READ]
  return over
}

/** 'saved', or 'kept' on this phone (no column yet, or no signal). A real refusal throws, with nothing kept. */
export async function saveHealthScreen(profileId: string, patch: HealthScreenPatch): Promise<'saved' | 'kept'> {
  const all = { ...pendingHealthScreen(profileId), ...patch }
  const { error } = await supabase.from('fitness_profiles').update(all as Partial<UserProfile>).eq('id', profileId)
  if (!error) { forget(profileId); return 'saved' }
  if (!HEALTH_SCREEN_COLUMNS.some(c => isMissingColumnError(error, c)) && !isNetworkFailure(error)) throw error
  keepHealthScreen(profileId, patch)
  return 'kept'
}

/** Sends what this phone kept, quietly, at start. */
export async function sendPendingHealthScreen(profileId: string): Promise<void> {
  const kept = pendingHealthScreen(profileId)
  if (kept) await saveHealthScreen(profileId, kept).catch(err => console.error('Health answers kept on this phone still could not be saved:', err))
}

/** ONE FUNCTION FOR EVERY "My GP says I'm fine to train" (Exercise, Profile, the coach's card): App's, set per person. */
let handler: { profileId: string; clear: () => Promise<string | null> } | null = null
export function setGpClearHandler(profileId: string, clear: () => Promise<string | null>): void { handler = { profileId, clear } }
/** Whether the person on this phone is waiting, for a road that holds only his id (a timer started from the watch). */
const waiting = new Map<string, boolean>()
export function noteGpHold(profileId: string, waits: boolean): void { waiting.set(profileId, waits) }
export const waitsForGpById = (profileId: string): boolean => waiting.get(profileId) === true
/** Null when done, else the sentence to show. */
export async function requestGpClear(profileId?: string): Promise<string | null> {
  if (!handler || (profileId && handler.profileId !== profileId)) return "That can't be changed until your profile has loaded."
  return handler.clear()
}

/** He says his GP is happy, in the chat. Only then does the app OFFER the tap; the words themselves clear nothing. */
export function saysGpCleared(text: string): boolean {
  const t = text.toLowerCase().replace(/[\u2018\u2019]/g, "'")
  if (/\b(?:not|hasn'?t|haven'?t|didn'?t|won'?t|until|if|when|before|unless|waiting)\b/.test(t) || t.includes('?')) return false
  return /\b(?:gp|doctor|dr|doc|cardiologist|consultant|surgery|hospital)\b/.test(t)
    && /\b(?:fine|ok|okay|good|safe|cleared|clear|all[- ]clear|go[- ]ahead|happy|signed me off)\b/.test(t)
}
