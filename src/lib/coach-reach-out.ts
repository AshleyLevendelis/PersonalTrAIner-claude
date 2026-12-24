// ---------------------------------------------------------------------------
// THE APP'S HALF OF "THE COACH CAN REACH YOU WHEN THE APP IS SHUT".
//
// docs/plans/the-coach-can-reach-you.md, slices 2 and 3. Ashley, 17 Sep 2026:
// "Everything but the user should be able to toggle notifications on or off to
// reduce noise." All seven moments, each switchable, all on to begin with.
// Built 24 Sep 2026 on her "implement all the chat fixes".
//
// Two jobs, each safe on both sides of a migration that may not be pushed:
//   1. the switches — which moments may buzz the phone;
//   2. this phone saying yes or no to notifications at all.
// The third — sending ahead the few plan-shaped facts the server cannot work
// out — lives in moment-facts.ts, because Home runs it and Home is in the
// first download; this file loads only when Profile's Reminders section does.
// See supabase/functions/_shared/reach-out.ts for the server's half.
// ---------------------------------------------------------------------------

import { supabase } from './supabase'
import { isMissingColumnError } from './missing-column'
import { OTHERS_PER_WEEK, COMEBACK_DAY, DOOR_OPEN_DAY, PHONE_FROM_MINUTE, PHONE_UNTIL_MINUTE, WEEKDAYS, ANSWER_MINUTES, type TrainingAnswer, type UsualByDay } from './coach-decide'
import { WEB_LINK_KEY } from './push-keys'

/** The phone app (23 Nov 2026). Read off Capacitor's global here so native-push.ts loads only inside the app. */
function inPhoneApp(): boolean {
  const g = globalThis as { Capacitor?: { isNativePlatform?: () => boolean }; __nativePushForTest?: unknown }
  if (g.__nativePushForTest !== undefined) return g.__nativePushForTest !== null
  return !!g.Capacitor?.isNativePlatform?.()
}

/**
 * EVERYTHING ON THE REMINDERS SCREEN, as one stored object (the profile's `notification_switches`): the per-message
 * switches, how often, and whether a coach REPLY pings. Absent keys mean on. The stored names are the ones people have
 * had since September, so every "off" they chose stays off (his 22 Dec 2026 brief).
 */
export type NotificationSettings = Partial<Record<string, unknown>> & {
  frequency?: ReminderFrequency | 'lots'
  /** A reply to a message they sent. Never held back by how often: they asked, the coach answers. */
  coach_reply?: boolean
  /** Set where the app once turned itself down: that "light" was never their choice. */
  frequency_dropped_at?: string | null
  training_time?: { answer: TrainingAnswer; at?: string } | null
  quiet_until?: string
}

/** One row on the screen: what arrives, and the stored switches it answers to (off if any is off). */
export const SWITCH_ROWS: ReadonlyArray<{ id: string; keys: readonly string[]; label: string }> = [
  { id: 'workout_today', keys: ['workout_today'], label: 'Before a session: what to aim for' },
  { id: 'load_clash', keys: ['load_clash'], label: 'A hard class next to leg day' },
  { id: 'session_feel', keys: ['session_feel'], label: 'After a session: the one thing worth knowing' },
  { id: 'session_not_logged', keys: ['session_not_logged', 'missed_yesterday'], label: "A session that isn't logged" },
  { id: 'pattern_spotted', keys: ['pattern_spotted'], label: 'Something worth changing' },
  { id: 'week_review', keys: ['week_review'], label: 'My week on Saturday, when something moved' },
  { id: 'block_review', keys: ['block_review'], label: 'What a block did' },
  { id: 'protein_short', keys: ['protein_short'], label: 'Protein low three days running' },
  { id: 'comeback', keys: ['comeback'], label: 'A small step back after a few quiet days' },
  { id: 'door_open', keys: ['door_open'], label: 'One gentle message after two quiet weeks' },
]

export const rowOn = (switches: NotificationSettings, row: { keys: readonly string[] }) => row.keys.every(k => switches[k] !== false)

/**
 * A REPLY FROM THE COACH, when they have left the app before it arrived (6 Nov 2026, "like a normal text or WhatsApp
 * conversation notification"). Its own switch, on by default, and never held back by how often.
 */
export const COACH_REPLY_LABEL = 'Message me when the coach replies'

/**
 * HOW OFTEN: two levels (his 22 Dec 2026 brief; five a day contradicted it). Stored as before, so `light` is "Around my
 * sessions"; a stored `lots`, and a `light` the app set itself, read as Normal.
 */
export const REMINDER_FREQUENCIES = ['light', 'normal'] as const
export type ReminderFrequency = typeof REMINDER_FREQUENCIES[number]

export function frequencyOf(switches: NotificationSettings): ReminderFrequency {
  return switches.frequency === 'light' && !switches.frequency_dropped_at ? 'light' : 'normal'
}

export function frequencyLabel(f: ReminderFrequency): { name: string; detail: string } {
  return f === 'light' ? { name: 'Around my sessions', detail: 'before and after them' } : { name: 'Normal', detail: `plus up to ${OTHERS_PER_WEEK} a week` }
}

const clock = (min: number) => { const h = Math.floor(min / 60), m = min % 60; return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h === 12 && !m ? '' : h < 12 ? 'am' : 'pm'}`.replace(/^12$/, 'noon') }

/** The line under "Coach reminders", every kind that level can send, from the decision's own limits (coach-decide.ts). */
export function limitsSaid(f: ReminderFrequency): string {
  const others = f === 'normal' ? `, up to ${OTHERS_PER_WEEK} others a week,` : ','
  return `The coach can message your phone when the app is shut: at most one before and one after a session${others} and one when you've been quiet for ${COMEBACK_DAY} days and for ${DOOR_OPEN_DAY}. Never before ${clock(PHONE_FROM_MINUTE)} or after ${clock(PHONE_UNTIL_MINUTE)}.`
}

const TIME_WORDS: Record<TrainingAnswer, string> = { morning: 'mornings', lunchtime: 'lunchtimes', evening: 'evenings', varies: 'it varies' }

/**
 * WHEN THE COACH THINKS THEY TRAIN, said on the screen so they can put it right: the time learnt from the log (the
 * middle of the days that have one), else their own answer, else not known.
 */
export function usualLine(usual: UsualByDay | null | undefined, answer: TrainingAnswer | null | undefined): string {
  const learnt = WEEKDAYS.map(d => usual?.[d]).filter(u => u?.basis === 'learnt').map(u => u!.min).sort((a, b) => a - b)
  if (learnt.length) return `You usually train around ${clock(learnt[Math.floor((learnt.length - 1) / 2)])}, from your logs.`
  return answer && answer in ANSWER_MINUTES ? `You told me ${TIME_WORDS[answer]}.` : 'No usual training time yet.'
}

/** The times this phone last learnt (coach-app.ts keeps them). */
export function usualKept(profileId: string): UsualByDay | null {
  try { return (JSON.parse(localStorage.getItem(`coach_usual_v1:${profileId}`) ?? 'null') as { usual?: UsualByDay } | null)?.usual ?? null } catch { return null }
}

/** Said when a setting changes on this screen, so the chat asks what may be said again. */
export const COACH_SETTINGS_EVENT = 'fitness-coach-settings'

/**
 * WHAT THE PROFILE ROW SAYS (QA round 2, A10, 8 Nov 2026): it said nothing, so how often the coach may message him was
 * one tap away on a row that read blank. The same words the sheet's chosen chip says, and "Not live yet" until the
 * column exists, never a level that cannot be saved. `row` is the profile as read with select('*').
 */
export function remindersSummary(row: Record<string, unknown> | null | undefined): string {
  if (!row || !('notification_switches' in row)) return 'Not live yet'
  const sw = row.notification_switches
  const { name, detail } = frequencyLabel(frequencyOf(sw && typeof sw === 'object' ? sw as NotificationSettings : {}))
  return `${name}, ${detail}`
}

// --- 1. The switches ----------------------------------------------------------------

/**
 * select('*'), never the column by name: a column named in a select is a
 * migration dependency, and before the migration lands this must read "all
 * on" rather than fail. Absent key means ON — a person never asked has not
 * said no.
 *
 * `live` is whether the column EXISTS on the row that came back — the one
 * honest way for the screen to know the migration has landed before it offers
 * a switch that could not save.
 */
export async function loadSwitches(profileId: string): Promise<{ switches: NotificationSettings; live: boolean }> {
  const { data, error } = await supabase.from('fitness_profiles').select('*').eq('id', profileId).maybeSingle()
  // A FAILED READ IS NOT "NOT LIVE YET" (8 Nov 2026): offline, the sheet and the Profile row both said reminders
  // did not exist yet. It throws, and each caller says what it could not read or keeps what it had.
  if (error) throw error
  const row = data as Record<string, unknown> | null
  const sw = row?.notification_switches
  return {
    switches: sw && typeof sw === 'object' ? sw as NotificationSettings : {},
    live: !!row && 'notification_switches' in row,
  }
}

export type SaveOutcome = 'saved' | 'not_live_yet' | 'failed'

export async function saveSwitches(profileId: string, switches: NotificationSettings): Promise<SaveOutcome> {
  const { error } = await supabase.from('fitness_profiles').update({ notification_switches: switches }).eq('id', profileId)
  if (!error) return 'saved'
  if (isMissingColumnError(error, 'notification_switches')) return 'not_live_yet'
  console.error('[reach-out] saving the switches failed:', error)
  return 'failed'
}

// --- 2. This phone ----------------------------------------------------------------------

export type PushSupport = 'ok' | 'needs_home_screen' | 'unsupported'

/**
 * CAN THIS PHONE BE REACHED AT ALL? On iPhone only once the app is on the
 * home screen (iOS 16.4+) — the plan's honest limit, said on screen rather
 * than discovered by a button that silently does nothing.
 */
export function pushSupport(): PushSupport {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'unsupported'
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true
  const apis = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (ios && !standalone) return 'needs_home_screen'
  return apis ? 'ok' : 'unsupported'
}

/**
 * The service worker this phone registered, or null. Registered in production
 * builds only (main.tsx), so on a dev server or a harness page there is none —
 * and waiting on `serviceWorker.ready` there would wait for ever.
 */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null
  return (await navigator.serviceWorker.getRegistration()) ?? null
}

export type PushState = 'on' | 'off' | 'blocked' | PushSupport
export async function currentPushState(): Promise<PushState> {
  // THE PHONE APP has no browser push; it uses the phone's own route (native-push.ts, 23 Nov 2026).
  if (inPhoneApp()) return await (await import('./native-push')).nativePushState()
  const support = pushSupport()
  if (support !== 'ok') return support
  if (Notification.permission === 'denied') return 'blocked'
  const reg = await registration()
  if (!reg) return 'unsupported'
  return (await reg.pushManager.getSubscription()) ? 'on' : 'off'
}

/** The public half of the push key, from the function that signs with the private half. */
export async function fetchPushKey(): Promise<string | null> {
  try {
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/coach-reach-out?vapid`, {
      headers: { Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}` },
    })
    if (!res.ok) return null
    const body = await res.json() as { publicKey?: string }
    return typeof body.publicKey === 'string' && body.publicKey ? body.publicKey : null
  } catch {
    return null
  }
}

function keyBytes(base64url: string): Uint8Array {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((base64url.length + 3) % 4)
  const raw = atob(b64)
  return Uint8Array.from(raw, c => c.charCodeAt(0))
}

export type TurnOnOutcome = 'on' | 'blocked' | 'not_live_yet' | 'unsupported' | 'failed'

/**
 * ASKED ONLY FROM A TAP. The browser's permission prompt is shown when she
 * turns this on herself, never on load — the plan's rule, because a prompt
 * nobody asked for is the one people reflexively decline, and a declined
 * prompt cannot be asked again.
 */
export async function turnOnPush(profileId: string): Promise<TurnOnOutcome> {
  if (inPhoneApp()) return await (await import('./native-push')).turnOnNativePush(profileId)
  if (pushSupport() !== 'ok') return 'unsupported'
  const reg = await registration()
  if (!reg) return 'unsupported'
  const key = await fetchPushKey()
  if (!key) return 'not_live_yet'
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return 'blocked'
  try {
    // The last person's address is given up first (push-release.ts): under it, this phone would still be theirs.
    await (await import('./push-release')).settleOwedPush()
    const sub = (await reg.pushManager.getSubscription())
      ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) })
    const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } }
    const { error } = await supabase.from('push_subscriptions').upsert({
      user_id: profileId,
      endpoint: json.endpoint,
      p256dh: json.keys?.p256dh,
      auth: json.keys?.auth,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    }, { onConflict: 'endpoint' })
    if (error) {
      // A subscription the server cannot see is a phone that will never
      // buzz; undo it so the screen does not say "on" over nothing.
      await sub.unsubscribe().catch(() => {})
      console.error('[reach-out] saving this phone failed:', error)
      return 'failed'
    }
    // Known by this address from now on, so a sign-out later today can take it off (push-keys.ts heldPushAddress).
    try { localStorage.setItem(WEB_LINK_KEY, `${profileId}|${json.endpoint}||`) } catch { /* linked again on the next open */ }
    return 'on'
  } catch (err) {
    console.error('[reach-out] subscribing failed:', err)
    return 'failed'
  }
}

export async function turnOffPush(): Promise<boolean> {
  if (inPhoneApp()) return await (await import('./native-push')).turnOffNativePush()
  const reg = await registration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return true
  const endpoint = sub.endpoint
  const ok = await sub.unsubscribe().catch(() => false)
  await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint)
  return ok !== false
}
