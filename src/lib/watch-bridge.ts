// ---------------------------------------------------------------------------
// THE PHONE APP'S LINK TO THE WATCH APP (27 Nov 2026; docs/plans/watch-app.md, his "Go in the watch with your
// recommendations" and his vision: "Track workouts steps and heart rate. On a weight workout see 'next exercise 3x10
// bench press @100kg' then start rest from watch, start next set").
//
// The watch sends events over its own Bluetooth link; they wait on the phone (android WatchInbox) until the app takes
// them, here: on open, whenever the phone says something arrived, and whenever the app comes back to the front.
//
//  hr            heart rate readings, into the strap's store (strap-live.ts onWatchReadings): every screen that shows
//                the strap's live number shows the watch's, and a session's figure, graph and zones read them.
//  cardio-start  a walk, run, ride or other started on the watch: the phone's open workout shows it running.
//  route         a walk, jog or run's GPS points, every half minute on foot: kept as the workout's route (workout-routes.ts).
//  cardio-end    ended on the watch with his zone or effort tap: logged as the phone logs a recorded workout, with the
//                watch's steps, distance and calories (on the wrist the whole time), never twice.
//  set           a set ticked on the watch: queued for the Exercise tab, which saves it with its own tick.
//
// The phone sends the watch today's session (publishToday, from the Exercise tab). The plugin exists only in the
// Android phone app; anywhere else every call is a quiet no-op.
// ---------------------------------------------------------------------------
import { watchPlannedLog } from './rounds-of'
import { noteWatchSeen } from '@/lib/watch-seen'
import type { BodyForEstimate } from './activity-figures'
import type { EffortKey } from './cardio-effort'
import { isPhoneApp } from './steps-store'
import { queueWatchSet, noteWatchFinish, pendingWatchFinish, watchFinishSuperseded } from './watch-session'
import { tracksSteps } from './cardio-kinds'
import { sameWorkout, watchKcal, watchMetres, watchSteps } from './watch-cardio-live'
import { getTimerPrefs, getTimerRecord, TIMER_CHANGED, WATCH_TIMER_COMMAND, WATCH_TIMER_SAID } from './timer-store'
import { watchTimerFrom } from './watch-timer'
import { watchTimerPresets, watchTimerCommand } from './watch-timer-control'
import { watchAccountTag } from './watch-account'
import { noteWatchInboxRead } from './watch-caught-up'
import { alreadyApplied, noteApplied, noteWatchRest, noteWatchStart, phoneTimeOf, WATCH_REST } from './watch-sync'

export interface WatchBridgeAdapter {
  publishToday(json: string): Promise<void>
  /** Who is signed in, on its own road (/pt/account), so it never takes the place of today's session. */
  publishAccount(json: string): Promise<void>
  /** The phone's running timer (/pt/timer, watch-timer.ts), so the watch shows it; optional on an older fake. */
  publishTimer?(json: string): Promise<void>
  drain(): Promise<unknown[]>
  /**
   * Everything waiting, LEFT in the phone's inbox until ack (10 Dec 2026, his sync report: an app closed between taking
   * and applying lost what it took). Optional: an older phone build has only drain.
   */
  peek?(): Promise<unknown[]>
  ack?(ids: string[]): Promise<void>
  onWaiting(cb: () => void): Promise<() => void>
  status(): Promise<{ connected: boolean; name?: string | null }>
}

let real: Promise<WatchBridgeAdapter | null> | null = null

function watchBridgeAdapter(): Promise<WatchBridgeAdapter | null> {
  const fake = (globalThis as { __watchBridgeForTest?: WatchBridgeAdapter | null }).__watchBridgeForTest
  if (fake !== undefined) return Promise.resolve(fake)
  if (!isPhoneApp()) return Promise.resolve(null)
  if (!real) {
    real = (async (): Promise<WatchBridgeAdapter | null> => {
      try {
        const { Capacitor, registerPlugin } = await import('@capacitor/core')
        if (Capacitor.getPlatform() !== 'android') return null
        type Plugin = {
          publishToday(o: { json: string }): Promise<void>
          publishAccount(o: { json: string }): Promise<void>
          publishTimer(o: { json: string }): Promise<void>
          drain(): Promise<{ events: unknown[] }>
          peek(): Promise<{ events: unknown[] }>
          ack(o: { ids: string[] }): Promise<{ removed: number }>
          status(): Promise<{ connected: boolean; name?: string | null }>
          addListener(e: 'waiting', cb: () => void): Promise<{ remove: () => Promise<void> }>
        }
        const p = registerPlugin<Plugin>('WatchBridge')
        return {
          publishToday: json => p.publishToday({ json }),
          publishAccount: json => p.publishAccount({ json }),
          publishTimer: json => p.publishTimer({ json }),
          drain: async () => (await p.drain()).events ?? [],
          peek: async () => (await p.peek()).events ?? [],
          ack: async ids => { await p.ack({ ids }) },
          onWaiting: async cb => { const h = await p.addListener('waiting', cb); return () => { void h.remove() } },
          status: () => p.status(),
        }
      } catch { return null }
    })()
  }
  return real
}

// ---------------------------------------------------------------------------
// Today's session, to the watch. The same text is not sent twice.
// ---------------------------------------------------------------------------
let lastPublished: string | null = null
export async function publishToday(json: string | null): Promise<boolean> {
  if (!json || json === lastPublished) return false
  const a = await watchBridgeAdapter()
  if (!a) return false
  try { await a.publishToday(json); lastPublished = json; return true } catch { return false }
}

/**
 * THE PHONE'S TIMER, to the watch (his report 1 Dec 2026: "you can't see that timer on the watch"). Sent on every
 * change to the timer's record, and the same state is not sent twice (the moment it was written aside).
 */
let lastTimer: string | null = null
/** Sends the timer note now, held back by nothing (set by the subscription below): the watch asked, or must be told. */
let resendTimer: ((said?: string) => void) | null = null
export async function publishTimer(json: string): Promise<boolean> {
  const same = json.replace(/"at":\d+/, '')
  if (same === lastTimer) return false
  const a = await watchBridgeAdapter()
  if (!a?.publishTimer) return false
  try { await a.publishTimer(json); lastTimer = same; return true } catch { return false }
}

/** SIGNED OUT on this phone: the note the watch reads (android/wear Protocol.signedOut). */
export function signedOutJson(now = Date.now()): string {
  return JSON.stringify({ signedOut: true, at: now })
}

// ---------------------------------------------------------------------------
// WHO IS SIGNED IN, for the watch (the lead's review, 29 Nov 2026). The watch stamps every event with the account it
// was told, and the phone takes only events stamped with the account signed in now, so a walk recorded for one person
// never lands on whoever signs in next. The tag is a hash of the account id, never the id itself.
// ---------------------------------------------------------------------------
/** A short, stable tag for an account (FNV-1a, 64 bits, in hex): watch-account.ts, shared with the Exercise screen. */
export { watchAccountTag }

/** SIGNED IN on this phone: the note the watch reads (android/wear Protocol.account). `owner`: the login's tag (ownerTag). */
export function signedInJson(tag: string, now = Date.now(), owner: string | null = null): string {
  return JSON.stringify({ signedIn: true, account: tag, ...(owner ? { owner } : {}), acks: 1, logged: loggedCardio(), at: now })
}

// THE WATCH'S CARDIO THIS PHONE HAS LOGGED, by id (23 Dec 2026): it rides with who is signed in, so the watch says "on your
// phone" once it is. The last few are enough: the watch asks about the one it has just saved.
const LOGGED_KEY = 'fitplan_watch_logged'
function loggedCardio(): string[] {
  try { const v = JSON.parse(localStorage.getItem(LOGGED_KEY) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}

// ---------------------------------------------------------------------------
// ONE PERSON PER PHONE (his ruling 21 Dec 2026, over switchable profiles). A PROFILE is one plan; an ACCOUNT (the
// login) can hold several ("Start a new plan" keeps the old one under the same login). W9 kept another PROFILE's
// watch sets for three days; that is now read as the SAME LOGIN only. Every event the watch sends carries the login it
// was logged under ("owner", a tag of the login, never the login itself) beside the profile ("account"); a set from
// ANOTHER login is thrown away here and on the watch, never saved anywhere. A set from before this build names no login,
// so nobody can say whose it is: it keeps W9's rule (its own profile only, three days at most).
// ---------------------------------------------------------------------------
/** The tag of a login (its auth user id), in its own namespace so it can never equal a profile's tag. */
export function ownerTag(userId: string): string {
  return watchAccountTag(`owner:${userId}`)
}

/** The tag of the login signed in on this phone now, read from the phone's own sign-in (no network); null if none. */
async function ownerTagNow(ctx: WatchContext): Promise<string | null> {
  if (ctx.ownerId !== undefined) return ctx.ownerId ? ownerTag(ctx.ownerId) : null
  try {
    const { supabase } = await import('./supabase')
    const { data } = await supabase.auth.getSession()
    const id = data?.session?.user?.id
    return id ? ownerTag(id) : null
  } catch { return null }
}

/** True when an event names a login and it is not `owner` (the login signed in now): another person's, never kept. */
function fromAnotherLogin(e: unknown, owner: string | null): boolean {
  if (!owner || !e || typeof e !== 'object') return false
  const o = (e as { owner?: unknown }).owner
  return typeof o === 'string' && o !== '' && o !== owner
}

let toldAccount: string | null = null
/**
 * Tells the watch who is signed in, once per account a launch (on every sign-in: the app starts afresh after one).
 * A watch told no account keeps nothing and says "Not saved: sign in on your phone". Phone app only; never throws.
 * The note names the login too, so the watch throws away what another login left waiting (one person per phone).
 */
export async function tellWatchSignedIn(profileId: string, now = Date.now(), owner: string | null = null): Promise<boolean> {
  const tag = watchAccountTag(profileId)
  const key = `${tag}:${owner ?? ''}`
  if (key === toldAccount) return false
  const a = await watchBridgeAdapter()
  if (!a) return false
  try { await a.publishAccount(signedInJson(tag, now, owner)); toldAccount = key; return true } catch { return false }
}

/**
 * A WATCH IN REACH NOW (his report 13 Dec 2026): the phone's link names a connected watch. False on the website, with
 * no watch, or when the link cannot say; never throws. Read by App to keep today's list live (watch-sync.ts).
 */
export async function watchConnected(): Promise<boolean> {
  const a = await watchBridgeAdapter()
  if (!a) return false
  try { return (await a.status()).connected === true } catch { return false }
}

/** Only the events stamped with this account: anything else was recorded for someone else, and is never applied here.
 *  `owner` (the login signed in now): an event naming another login is never applied, whatever profile it names. */
export function forThisAccount(events: readonly unknown[], profileId: string, owner: string | null = null): unknown[] {
  const tag = watchAccountTag(profileId)
  return events.filter(e => !!e && typeof e === 'object' && (e as { account?: unknown }).account === tag && !fromAnotherLogin(e, owner))
}

// ---------------------------------------------------------------------------
// ANOTHER PROFILE'S SETS ARE KEPT, NEVER THROWN AWAY (his report 21 Dec 2026, W9: sets logged on the watch for one
// profile's session were not on the phone, which was open on another). They were acknowledged with everything else and
// deleted, and the phone's inbox then ignored every resend under the same id, so they could never come through. Now a
// set, an undo or a lift's effort stamped with ANOTHER profile stays waiting on this phone, is never applied here, and is
// taken when that profile is open on this phone (forThisAccount). Kept three days at most: a set is pressed only onto its
// own day's list, so an older one could never save.
// ---------------------------------------------------------------------------
export const HELD_FOR_MS = 3 * 24 * 3600_000
const HELD_TYPES = new Set(['set', 'set-undo', 'lift-effort'])

/** True for an event kept for the profile it was logged for: one of his sets (or its undo or effort), stamped with
 *  a profile other than `tag`, under three days old by its own time. `tag` null: any stamped profile (signed out).
 *  `owner` (the login signed in now, ONE PERSON PER PHONE): never one that names another login. */
export function heldForAnotherProfile(e: unknown, tag: string | null, now: number, owner: string | null = null): boolean {
  if (!e || typeof e !== 'object') return false
  if (fromAnotherLogin(e, owner)) return false
  const ev = e as { type?: unknown; account?: unknown; id?: unknown; at?: unknown }
  if (typeof ev.type !== 'string' || !HELD_TYPES.has(ev.type)) return false
  if (typeof ev.account !== 'string' || !ev.account || ev.account === tag) return false
  if (typeof ev.id !== 'string' || !ev.id) return false
  const at = typeof ev.at === 'number' && Number.isFinite(ev.at) ? ev.at : null
  return at == null || now - at < HELD_FOR_MS
}

/** The ids to take off the phone's inbox after a pass: everything read, except what is kept for another profile. */
export function idsToConfirm(raw: readonly unknown[], tag: string | null, now: number, owner: string | null = null): string[] {
  const out: string[] = []
  for (const e of raw) {
    const id = e && typeof e === 'object' && typeof (e as { id?: unknown }).id === 'string' ? (e as { id: string }).id : ''
    if (id && !heldForAnotherProfile(e, tag, now, owner)) out.push(id)
  }
  return out
}

/** How many of the watch's SETS wait on this phone for another profile (what the Exercise screen says). */
function setsHeldForAnotherProfile(raw: readonly unknown[], tag: string | null, now: number, owner: string | null): number {
  return raw.filter(e => heldForAnotherProfile(e, tag, now, owner) && (e as { type: string }).type === 'set').length
}

const WATCH_HELD_CHANGED = 'fitplan-watch-held'
let heldCount = 0
/** The count the last pass of the bridge found (0 before any pass, and on the website). */
export function watchSetsHeldElsewhere(): number { return heldCount }
function noteHeld(n: number): void {
  if (n === heldCount) return
  heldCount = n
  globalThis.dispatchEvent?.(new CustomEvent(WATCH_HELD_CHANGED, { detail: n }))
}

/**
 * SIGNED OUT ON THIS PHONE, OR SWITCHED TO ANOTHER ACCOUNT (his device check, 29 Nov 2026: the watch still held his
 * whole week ahead). The watch is told to wipe what it keeps of him, on both roads (today's session and the account),
 * so it hears it whenever it next connects. Anything the watch had sent that the app has not taken yet is thrown away,
 * never applied to whoever signs in next. Phone app only; never throws.
 */
export async function clearWatchOnSignOut(now = Date.now()): Promise<boolean> {
  const a = await watchBridgeAdapter()
  if (!a) return false
  // THROWN AWAY, EXCEPT HIS SETS (W9): a set stamped with a profile is kept for that profile alone (heldForAnotherProfile,
  // tag null: whoever signs in next, it is not theirs), so a sign-out, a switch or a new plan never loses sets the watch
  // logged. Everything else waiting (heart rate, a walk) is thrown away as before. ONE PERSON PER PHONE: on a switch the
  // new login is already signed in here, so another login's sets go now; after a sign-out nobody is, and they go at the
  // next sign-in's first pass if it is another login (startWatchBridge).
  try {
    const owner = await ownerTagNow({ profileId: '', body: { weightKg: null, age: null, gender: null } })
    if (a.peek && a.ack) { const raw = await a.peek(); await a.ack(idsToConfirm(raw, null, now, owner)) }
    else await a.drain()
  } catch { /* nothing waiting */ }
  noteHeld(0)
  toldAccount = null
  // The next account's timer is sent afresh, never held back as "the same as last time" (the lead's review N5).
  lastTimer = null
  let ok = true
  try { await a.publishToday(signedOutJson(now)); lastPublished = null } catch { ok = false }
  try { await a.publishAccount(signedOutJson(now)) } catch { ok = false }
  return ok
}

// ---------------------------------------------------------------------------
// The watch's events.
// ---------------------------------------------------------------------------
export interface WatchContext {
  profileId: string
  body: BodyForEstimate
  /** The login signed in (auth user id). Left out, the bridge reads the phone's own sign-in; null: none known. */
  ownerId?: string | null
}

type Ev = Record<string, unknown> & { type?: string; id?: string }
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const localDate = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
/** Reps and weight nobody would question; anything else is left out. */
function believable(e: Ev): { reps?: number; kg?: number; added?: number } {
  const reps = num(e.reps), kg = num(e.kg), added = num(e.added)
  return { ...(added != null && added >= 0 && added <= 300 ? { added } : {}), ...(reps != null && reps >= 1 && reps <= 600 ? { reps: Math.round(reps) } : {}), ...(kg != null && kg >= 0 && kg <= 500 ? { kg } : {}) }
}
const EFFORTS: readonly EffortKey[] = ['easy', 'steady', 'hard']

/** Applies the watch's events in the order sent. Returns what it did, for the gate and the report. */
export async function applyWatchEvents(events: readonly unknown[], ctx: WatchContext): Promise<{ readings: number; started: number; logged: number; sets: number }> {
  const cardioDone: string[] = []
  const out = { readings: 0, started: 0, logged: 0, sets: 0 }
  for (const raw of events) {
    const e = (raw && typeof raw === 'object' ? raw : {}) as Ev
    try {
      if (e.type === 'hr' && Array.isArray(e.samples)) {
        const samples = (e.samples as unknown[]).filter((s): s is [number, number] => Array.isArray(s) && s.length === 2 && num(s[0]) != null && num(s[1]) != null)
        if (samples.length) out.readings += (await import('./strap-live')).onWatchReadings(samples)
        await (await import('./session-calories')).noteWatchRunningKcal(ctx.profileId, e)
        // Its running steps and distance (28 Nov 2026): the walk's figures, live on the phone's card and at End.
        ;(await import('./watch-cardio-live')).noteWatchCardioLive(e)
      } else if (e.type === 'cardio-start' && typeof e.activity === 'string' && num(e.startedAt) != null) {
        const rec = await import('./recording-store')
        // Shown running on the phone; never over a workout already open there, and never one already logged (a late
        // start event re-opened a finished walk and blocked the next, 27 Nov 2026).
        // ON THE PHONE'S CLOCK (10 Dec 2026, his sync report): the watch's start read across with the measured difference,
        // so the phone's running clock reads what the watch's does.
        const startMs = phoneTimeOf(e, num(e.startedAt)!)
        const { getCardioLogsForDateMerged } = await import('./cardio-log-store')
        const logged = (await getCardioLogsForDateMerged(ctx.profileId, localDate(startMs))).some(l =>
          l.started_at != null && sameWorkout(l.activity_name, Date.parse(l.started_at), e.activity as string, startMs))
        if (!logged && !rec.readRecording()) { rec.writeRecording({ activity: e.activity, startedAt: new Date(startMs).toISOString() }); out.started++ }
      } else if (e.type === 'lift-start' && typeof e.date === 'string' && num(e.startedAt) != null) {
        // A WEIGHTS WORKOUT STARTED ON THE WATCH (his report 10 Dec 2026: "starting a workout on the watch doesn't start
        // it on the phone"): kept until the Exercise list can start today's session, as of the watch's moment.
        const start = { date: e.date, startedAt: phoneTimeOf(e, num(e.startedAt)!) }
        noteWatchStart(start)
        // ...AND A START AFTER THE WATCH'S OWN END IS A RESUME (the lead's re-review of W8, item 2): that End no longer
        // stands, so the phone stops telling the watch "finished" and never ends the resumed workout.
        // Taken up again after it had ended by itself (23 Dec 2026): the same start, and `resumedAt` says when.
        if (watchFinishSuperseded(pendingWatchFinish(), { ...start, startedAt: num(e.resumedAt) != null ? phoneTimeOf(e, num(e.resumedAt)!) : start.startedAt })) noteWatchFinish(null)
        out.started++
      } else if (e.type === 'rest' && typeof e.name === 'string' && num(e.endsAt) != null) {
        // THE WATCH MOVED ITS REST (a nudge or a skip): where it now ends, on this phone's clock. Kept for the set that
        // starts it here, and handed to a rest already running for that lift.
        const r = { name: e.name, endsAt: num(e.endsAt)!, totalMs: num(e.totalMs) ?? 0, at: phoneTimeOf(e, num(e.at) ?? Date.now()) }
        noteWatchRest(r)
        globalThis.dispatchEvent?.(new CustomEvent(WATCH_REST, { detail: r }))
      } else if (e.type === 'lift-end' && typeof e.date === 'string') {
        // A WEIGHTS SESSION ENDED ON THE WATCH (his request 27 Nov 2026): its calories, kept with the day's session.
        if (num(e.kcal) != null && num(e.kcal)! > 0) await (await import('./session-calories')).saveSessionCalories(ctx.profileId, e.date, e.kcal)
        // ...AND THE END ITSELF (his live session 4 Dec 2026): the phone's session for that day is finished by its own
        // Finish once the watch's sets are saved (ActiveSessionProvider), never left open while the watch reads done.
        noteWatchFinish({ date: e.date, endedAt: num(e.endedAt) != null ? phoneTimeOf(e, num(e.endedAt)!) : Date.now(), ...(num(e.startedAt) != null ? { startedAt: phoneTimeOf(e, num(e.startedAt)!) } : {}) })
        out.logged++
      } else if (e.type === 'route') {
        // THE ROUTE OF A WALK, JOG OR RUN (his ruling 28 Nov 2026, "Save the route"): kept with the workout, his alone.
        await (await import('./workout-routes')).noteWatchRoute(ctx.profileId, e)
      } else if (e.type === 'cardio-end') {
        const how = await logWatchCardio(e, ctx)
        if (how === 'logged') out.logged++
        if (how && typeof e.id === 'string') cardioDone.push(e.id)
      } else if (e.type === 'timer-cmd') {
        // A TIMER STARTED, PAUSED OR RESET ON THE WATCH (his words 3 Dec 2026): handed to the phone's own timer store
        // (TimersProvider listens), so there is one clock; the mirror below sends the result back to the watch.
        const cmd = watchTimerCommand(e, Date.now())
        if (cmd) globalThis.dispatchEvent?.(new CustomEvent(WATCH_TIMER_COMMAND, { detail: cmd }))
      } else if (e.type === 'timer-ask') {
        // THE WATCH HAS NO TIMER NOTE (wiped, reinstalled, re-paired: the lead's review N5): always answered, never held
        // back as "the same as last time".
        resendTimer?.()
      } else if (e.type === 'lift-effort' && typeof e.name === 'string' && typeof e.date === 'string' && (e.effort === 'easy' || e.effort === 'right' || e.effort === 'hard')) {
        // "HOW DID THAT FEEL?" ANSWERED ON THE WATCH (W-C 6): queued like a set, and pressed on that lift's own answer.
        queueWatchSet({ id: String(e.id ?? `${e.date}:${e.exerciseId}:effort:${e.at}`), date: e.date, exerciseId: String(e.exerciseId ?? ''), name: e.name, setNumber: 0, at: num(e.at) ?? Date.now(), effort: e.effort })
      } else if ((e.type === 'set' || e.type === 'set-undo') && typeof e.name === 'string' && num(e.setNumber) != null && typeof e.date === 'string') {
        const undo = e.type === 'set-undo'
        // THE REST THIS SET STARTED ON THE WATCH, on the phone's clock: the phone's rest for it ends there too.
        if (!undo && num(e.restEndsAt) != null) noteWatchRest({ name: e.name, endsAt: num(e.restEndsAt)!, totalMs: num(e.restMs) ?? 0, at: phoneTimeOf(e, num(e.at) ?? Date.now()) })
        queueWatchSet({
          id: String(e.id ?? `${e.date}:${e.exerciseId}:${e.warmup === true ? 'w' : ''}${e.setNumber}${undo ? ':undo' : ''}`), date: e.date, exerciseId: String(e.exerciseId ?? ''),
          name: e.name, setNumber: num(e.setNumber)!, at: num(e.at) ?? Date.now(),
          // What he did on the watch (his "Adjust reps and weight"): a believable count and weight, else the plan's.
          ...(!undo ? believable(e) : {}),
          ...(!undo && e.saw && typeof e.saw === 'object' ? { saw: believable(e.saw as Ev) } : {}),
          ...(undo ? { undo: true, ...(typeof e.undoes === 'string' ? { undoes: e.undoes } : {}) } : {}),
          // A build-up row (1 Dec 2026): saved by its "Warm-up N" tick, stored as a warm-up.
          ...(e.warmup === true ? { warmup: true } : {}),
        })
        out.sets++
      }
    } catch { /* one bad event never stops the rest */ }
  }
  if (cardioDone.length) {
    try { localStorage.setItem(LOGGED_KEY, JSON.stringify([...loggedCardio(), ...cardioDone].slice(-10))) } catch { /* the watch says to open the app */ }
    toldAccount = null // told again, with these
  }
  return out
}

/** How far apart the phone's End and the watch's End may be for the watch's figures to describe the phone's log. */
const SAME_END_MS = 120_000

/**
 * A FILL THAT COULD NOT BE WRITTEN IS KEPT AND TRIED AGAIN (the lead's second review, 28 Nov 2026): the event has left
 * the watch's queue, and the phone's own late fill only fills empty fields, so a dropped correction would be lost for
 * good. Kept on the phone by event id, tried on every pass of the bridge, given up after a week.
 */
const FILL_RETRY_KEY = 'fitplan_watch_fill_retry'
const FILL_RETRY_FOR_MS = 7 * 24 * 3600_000
type WaitingFill = { e: Ev; firstAt: number }
function readWaitingFills(): WaitingFill[] {
  try { const v = JSON.parse(localStorage.getItem(FILL_RETRY_KEY) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}
function writeWaitingFills(list: WaitingFill[]): void {
  try { if (list.length) localStorage.setItem(FILL_RETRY_KEY, JSON.stringify(list.slice(-20))); else localStorage.removeItem(FILL_RETRY_KEY) } catch { /* tried again next time it is sent */ }
}
function keepFillForRetry(e: Ev, now = Date.now()): void {
  const list = readWaitingFills().filter(w => w.e.id !== e.id)
  const first = readWaitingFills().find(w => w.e.id === e.id)?.firstAt ?? now
  writeWaitingFills([...list, { e, firstAt: first }])
}
/** Tries every waiting fill again; those that land (or have waited a week) are forgotten. */
export async function retryWaitingFills(ctx: WatchContext, now = Date.now()): Promise<number> {
  const waiting = readWaitingFills()
  if (!waiting.length) return 0
  writeWaitingFills([])
  let landed = 0
  for (const w of waiting) {
    if (now - w.firstAt > FILL_RETRY_FOR_MS) continue
    const startMs = num(w.e.startedAt), endMs = num(w.e.endedAt)
    if (startMs == null || endMs == null) continue
    if (await fillFromWatch(ctx.profileId, localDate(startMs), w.e, startMs, endMs)) landed++
    else keepFillForRetry(w.e, w.firstAt)
  }
  return landed
}

/**
 * The watch's figures into a log of the same workout the phone already made (ended on the phone first).
 *
 * THE WATCH'S STEPS ARE THE WALK'S, WHICHEVER END WAS TAPPED FIRST (his report 28 Nov 2026, "The watch and phone steps
 * disagree"), but only when the two Ends are within two minutes (the lead's review): ending on the phone does not end
 * the watch, and a watch ended half an hour later counted half an hour the log does not cover. Outside that window the
 * watch's figures describe a different stretch of time and nothing is taken from them. Distance replaces the phone's
 * only with the watch's own GPS route; otherwise it, the calories and heart rate fill only what the log lacks. A log
 * still queued on the phone (no signal) is filled in the queue, so the watch's figures are not lost.
 */
async function fillFromWatch(profileId: string, date: string, e: Ev, startMs: number, endMs: number): Promise<boolean> {
  try {
    const store = await import('./cardio-log-store')
    const { lateFill } = await import('./activity-recording')
    const { splitActivity } = await import('./cardio-lines')
    const loggedAs = watchPlannedLog(e.activity as string, splitActivity(e.activity as string).name, num(e.rounds), num(e.roundsOf)).activity
    const row = (await store.getCardioLogsForDateMerged(profileId, date)).find(r =>
      r.started_at != null && (sameWorkout(r.activity_name, Date.parse(r.started_at), e.activity as string, startMs)
        || sameWorkout(r.activity_name, Date.parse(r.started_at), loggedAs, startMs)))
    if (!row) return false // the phone's log is not readable yet: tried again
    // Up to two minutes after the phone's End is accepted here, while the phone's own summary cuts at End: the watch's
    // End event carries only its final count, so a watch ended a little later is the same walk give or take its last
    // two minutes (the lead's note, 28 Nov 2026). Further apart, it describes other time and nothing is taken.
    const rowEnd = row.completed_at ? Date.parse(row.completed_at) : NaN
    if (!Number.isFinite(rowEnd) || Math.abs(rowEnd - endMs) > SAME_END_MS) return true
    const steps = watchSteps(e.steps), metres = watchMetres(e.distanceM), routeM = watchMetres(e.routeM)
    const km = (m: number | null) => (m != null ? Math.round(m / 10) / 100 : null)
    const update: Record<string, unknown> = lateFill(row, {
      minutes: 0, steps, distanceKm: km(metres),
      kcal: watchKcal(e.kcal), kcalEstimated: false,
      avgHeartRate: num(e.avgBpm), maxHeartRate: num(e.maxBpm),
    }) ?? {}
    if (tracksSteps(row.activity_name)) {
      if (steps != null && steps !== row.steps) update.steps = steps
      // Distance replaces the phone's only as the length of the watch's own real GPS route.
      if (routeM != null && km(routeM) !== row.distance_km) update.distance_km = km(routeM)
    }
    if (!Object.keys(update).length) return true
    if (row.syncStatus === 'pending' || row.syncStatus === 'failed') return store.patchQueuedCardioLog(row.clientId!, update)
    if (!row.id) return false
    const { supabase } = await import('./supabase')
    const { error } = await supabase.from('cardio_logs').update(update).eq('id', row.id).eq('user_id', profileId)
    return !error
  } catch { return false }
}

/**
 * THE WATCH'S PAUSES (B11, the lead's review S4, 29 Nov 2026). A watch app from 29 Nov sends its real End with the time
 * moving (`movingMs`) and the pauses ([start, end] pairs): the log's minutes are the time moving, the phone's figures are
 * read over the real window, and the heart rate is the watch's own (which leaves the pauses out). An older watch sends
 * an End already shortened by its pauses and neither field, and is read exactly as before.
 */
export function watchPauses(e: Ev, startMs: number, endMs: number): { movingMs: number | null; pauses: { start: number; end: number }[] } {
  const moving = num(e.movingMs)
  const movingMs = moving != null && moving > 0 && moving <= endMs - startMs ? moving : null
  const pauses = Array.isArray(e.pauses)
    ? (e.pauses as unknown[]).flatMap(p => {
      const a = Array.isArray(p) ? num(p[0]) : null, b = Array.isArray(p) ? num(p[1]) : null
      return a != null && b != null && b > a && a >= startMs && b <= endMs ? [{ start: a, end: b }] : []
    })
    : []
  return { movingMs, pauses }
}

/** A cardio workout ended on the watch, logged once: 'logged' now, 'already' there, or null when it could not be. */
async function logWatchCardio(e: Ev, ctx: WatchContext): Promise<'logged' | 'already' | null> {
  const startMs = num(e.startedAt), endMs = num(e.endedAt)
  const effort = EFFORTS.find(k => k === e.effort)
  if (startMs == null || endMs == null || endMs <= startMs || !effort || typeof e.activity !== 'string') return null
  const date = localDate(startMs)
  const { getCardioLogsForDateMerged } = await import('./cardio-log-store')
  // A planned interval session ended on the watch: its rounds done in the note, or, with none done, extra cardio under
  // its own name and the planned session still due (the lead's ruling, 11 Dec 2026).
  const { splitActivity } = await import('./cardio-lines')
  const asLogged = watchPlannedLog(e.activity, splitActivity(e.activity).name, num(e.rounds), num(e.roundsOf))
  // ENDED ON THE PHONE TOO: a log of this workout (the same name, or the name it was logged under, started within two
  // minutes) is not made again.
  const already = (await getCardioLogsForDateMerged(ctx.profileId, date)).some(l =>
    l.started_at != null && (sameWorkout(l.activity_name, Date.parse(l.started_at), e.activity as string, startMs)
      || sameWorkout(l.activity_name, Date.parse(l.started_at), asLogged.activity, startMs)))
  const store = await import('./recording-store')
  const open = store.readRecording()
  const ours = !!open && sameWorkout(open.activity, Date.parse(open.startedAt), e.activity, startMs)
  if (already) {
    if (ours) store.writeRecording(null)
    // ENDED ON THE PHONE FIRST (27 Nov 2026): the log is there, so the watch's own figures go into it (fillFromWatch),
    // and one that cannot be written now is kept and tried again, never dropped.
    if (!(await fillFromWatch(ctx.profileId, date, e, startMs, endMs))) keepFillForRetry(e)
    return 'already'
  }
  const recording = { activity: e.activity, startedAt: new Date(startMs).toISOString(), endedAt: new Date(endMs).toISOString() }
  const { gatherFigures, logRecording } = await import('./activity-recording')
  const { recordingFigures } = await import('./activity-figures')
  const phone = await gatherFigures(recording, ctx.body, new Date(endMs))
  // On the wrist the whole time, the watch's own steps and calories win, and its distance when it is the length of a
  // real GPS route of its own (else the phone's, else the watch's other distance); a zero from the watch is "nothing
  // counted", never over a real figure.
  // Heart rate is the readings it sent (gathered above), else its own average and highest.
  const watchHeart = num(e.avgBpm) != null && num(e.maxBpm) != null ? { avg: num(e.avgBpm)!, max: num(e.maxBpm)! } : null
  const { movingMs, pauses } = watchPauses(e, startMs, endMs)
  // Paused: the phone's readings over the window include the pause, the watch's own leave it out.
  const phoneHeart = phone.avgHeartRate != null && phone.maxHeartRate != null ? { avg: phone.avgHeartRate, max: phone.maxHeartRate } : null
  const figures = recordingFigures({
    start: new Date(startMs),
    // The minutes are the time moving (a new watch says it; an older one sent an End already shortened).
    end: new Date(movingMs != null ? startMs + movingMs : endMs),
    steps: watchSteps(e.steps) ?? phone.steps,
    distanceM: watchMetres(e.routeM) ?? (phone.distanceKm != null ? phone.distanceKm * 1000 : watchMetres(e.distanceM)),
    deviceKcal: watchKcal(e.kcal) ?? (phone.kcalEstimated ? null : phone.kcal),
    heart: pauses.length > 0 && watchHeart ? watchHeart : phoneHeart ?? watchHeart,
  }, ctx.body)
  // ENDED BEFORE ITS LAST ROUND ON THE WATCH (11 Dec 2026): its rounds done, of the plan's, head the note as the phone's
  // own End and log writes them, so the day reads "Done · 4 of 5 rounds".
  const view = logRecording({ profileId: ctx.profileId, date, recording: { ...recording, activity: asLogged.activity }, figures, effort, notes: asLogged.notes })
  // logRecording closes the open workout; one that was not this one is put back.
  if (open && !ours) store.writeRecording(open)
  return view ? 'logged' : null
}

/** Takes everything waiting and applies it; again when the watch sends more, or the app comes back to the front. */
export function startWatchBridge(context: () => WatchContext | null): () => void {
  let stopped = false
  let running = false
  let again = false
  const take = async () => {
    if (stopped) return
    if (running) { again = true; return }
    running = true
    try {
      do {
        again = false
        const ctx = context()
        const a = await watchBridgeAdapter()
        if (ctx && !a) noteWatchInboxRead(ctx.profileId) // no link to a watch on this phone: nothing to hear
        if (!a || !ctx) return
        const owner = await ownerTagNow(ctx)
        await tellWatchSignedIn(ctx.profileId, Date.now(), owner)
        // READ, APPLIED ONCE, THEN CONFIRMED (10 Dec 2026, his sync report): the inbox keeps each event until the app says
        // it applied it, and an id applied before is never applied again (a re-read after the app closed half-way).
        let raw: unknown[]
        let confirm = false
        if (a.peek && a.ack) { try { raw = await a.peek(); confirm = true } catch { raw = await a.drain() } }
        else raw = await a.drain()
        const idOf = (e: unknown) => (e && typeof e === 'object' && typeof (e as { id?: unknown }).id === 'string' ? (e as { id: string }).id : '')
        const events = forThisAccount(raw, ctx.profileId, owner).filter(e => !alreadyApplied(idOf(e)))
        if (events.length) { noteWatchSeen(); await applyWatchEvents(events, ctx) }
        noteApplied(events.map(idOf).filter(Boolean))
        if (toldAccount == null) await tellWatchSignedIn(ctx.profileId, Date.now(), owner)
        // ANOTHER PROFILE'S SETS STAY WAITING (W9), never confirmed away: they save when that profile is open here.
        // ANOTHER LOGIN'S are confirmed away, so thrown away: one person per phone (his ruling 21 Dec 2026).
        const tag = watchAccountTag(ctx.profileId), at = Date.now()
        if (confirm) { await a.ack!(idsToConfirm(raw, tag, at, owner)); noteHeld(setsHeldForAnotherProfile(raw, tag, at, owner)) }
        if (!again) noteWatchInboxRead(ctx.profileId)
        await retryWaitingFills(ctx)
      } while (again && !stopped)
    } catch { /* tried again on the next signal */ } finally { running = false }
  }
  let unlisten: (() => void) | null = null
  void watchBridgeAdapter().then(a => a?.onWaiting(() => void take())).then(u => { if (stopped) u?.(); else unlisten = u ?? null })
  const onVisible = () => { if (document.visibilityState === 'visible') void take() }
  document.addEventListener('visibilitychange', onVisible)
  void take()
  // THE PHONE'S TIMER, TO THE WATCH (his report 1 Dec 2026): sent as it stands now, and again on every change the
  // timer store announces (a start, pause, resume, skip, the end, a reset). Never a tick: the watch works it out.
  const sendTimer = (said?: string) => {
    const ctx = context()
    if (!ctx || stopped) return
    const rec = getTimerRecord(ctx.profileId)
    const now = Date.now()
    // The phone's own presets ride along, so the watch can start one (his words 3 Dec 2026).
    // Stamped with the account (the lead's review N5): the watch shows a timer only for the account it holds.
    void publishTimer(JSON.stringify({ ...watchTimerFrom(rec, now), presets: watchTimerPresets(rec?.customRoundConfig, rec?.selectedRoundConfig, getTimerPrefs(ctx.profileId)), account: watchAccountTag(ctx.profileId), ...(said ? { said: { text: said, at: now } } : {}) }))
  }
  const onChanged = () => sendTimer()
  resendTimer = (said?: string) => { lastTimer = null; sendTimer(said) }
  // What the phone's timer store says back about a watch command (too late, a changed timer, already running).
  const onSaid = (ev: Event) => { const t = (ev as CustomEvent).detail; if (typeof t === 'string' && t) resendTimer?.(t) }
  globalThis.addEventListener?.(TIMER_CHANGED, onChanged)
  globalThis.addEventListener?.(WATCH_TIMER_SAID, onSaid)
  sendTimer()
  return () => {
    stopped = true; unlisten?.(); resendTimer = null; document.removeEventListener('visibilitychange', onVisible)
    globalThis.removeEventListener?.(TIMER_CHANGED, onChanged); globalThis.removeEventListener?.(WATCH_TIMER_SAID, onSaid)
  }
}

