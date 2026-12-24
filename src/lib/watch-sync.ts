// ---------------------------------------------------------------------------
// THE PHONE IS THE SESSION; THE WATCH IS ITS REMOTE (his report of 10 Dec 2026, six ways phone and watch disagreed:
// a watch start the phone never saw, timers seconds apart, a timer started on one and not the other, sets logged on
// one and not the other, a swap or an added exercise the watch did not get). The lead's ruling: every change is one
// message, acknowledged and never applied twice; both sides read time from one shared start plus an offset, never
// from counting ticks; the clocks' difference measured, not assumed.
//
// The watch's half is android/wear WatchSync.java (the clock measured by a round trip, sets pending until saved). This
// is the phone's half, pure, so scripts/test-watch-sync runs it:
//
//  1. WATCH TIMES ONTO THE PHONE'S CLOCK. Every watch event carries the watch's measured difference ("skew", phone
//     minus watch). A watch time plus it is the phone's time. With none (an older watch, never measured), the time
//     the event reached this phone stands in for a command's moment, as before.
//  2. APPLIED ONCE. The phone's inbox keeps an event until the app says it applied it (WatchInbox.peek / ack), so an
//     app closed half-way loses nothing; the ids already applied are kept here, so a re-read applies nothing twice.
//  3. WHAT THE PHONE SAVED, FOR THE WATCH. The ids of the watch's sets the Exercise list has saved ride with today's
//     session ("acked"); the watch stops saying they are waiting, and stops sending them again.
//  4. A WEIGHTS START FROM THE WATCH starts today's session here, at the watch's moment, never over one running.
//  5. ONE REST. The watch's set says where its rest ends on the phone's clock; the phone's rest for that set ends
//     there, however late the phone saves it. A nudge or a skip on the watch moves it. The phone's own running rest
//     goes back to the watch with today's session.
//  6. A COUNT REDRAWS ON ITS OWN SECOND (nextAlignedDelay), so the phone and the watch change second together.
// ---------------------------------------------------------------------------

/** A difference larger than this is not between a paired phone and watch, and is never applied (WatchSync). */
const MAX_SKEW_MS = 10 * 60_000

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** The watch's measured difference (phone minus watch), or null when it sent none or an impossible one. */
function watchSkew(e: Record<string, unknown>): number | null {
  const s = num(e.skew)
  return s != null && Math.abs(s) <= MAX_SKEW_MS ? s : null
}

/** A watch time on this phone's clock: plus the measured difference, else as sent. */
export function phoneTimeOf(e: Record<string, unknown>, watchMs: number): number {
  return watchMs + (watchSkew(e) ?? 0)
}

/**
 * THE MOMENT A WATCH COMMAND WAS TAPPED, ON THIS PHONE'S CLOCK: its tap time read across with the measured difference,
 * kept only between a little before it reached the phone and now (a tap cannot be later than its arrival, and a
 * measurement is right to within half a round trip); else the moment it reached the phone. Null when neither is known.
 */
export function watchCommandAnchor(e: Record<string, unknown>, now: number): number | null {
  const arrived = num(e.arrivedAt)
  const at = num(e.at)
  const skew = watchSkew(e)
  if (at != null && skew != null) {
    const t = at + skew
    if (arrived == null || (t >= arrived - 15_000 && t <= arrived + 2_000)) return Math.min(t, now)
  }
  return arrived
}

// ------------------------------------------------------------------------------------------- 2. applied once
const APPLIED_KEY = 'fitplan_watch_applied'
const APPLIED_KEPT = 1000

function readList(key: string): string[] {
  try { const v = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [] } catch { return [] }
}

/** Whether this event id has been applied on this phone already. */
export function alreadyApplied(id: unknown): boolean {
  return typeof id === 'string' && id.length > 0 && readList(APPLIED_KEY).includes(id)
}

/** These ids are applied: never again, whatever the inbox hands back. */
export function noteApplied(ids: readonly string[]): void {
  if (!ids.length) return
  const all = [...readList(APPLIED_KEY).filter(x => !ids.includes(x)), ...ids]
  try { localStorage.setItem(APPLIED_KEY, JSON.stringify(all.slice(-APPLIED_KEPT))) } catch { /* the inbox's own ids still hold */ }
}

// ------------------------------------------------------------------------------------ 3. saved, for the watch
const SAVED_KEY = 'fitplan_watch_saved'
/** The watch's sets this phone is done with, by id: saved (that day's, or an earlier day's saved late), taken back, dismissed. */
export function noteWatchSaved(date: string, ids: readonly string[]): void {
  if (!ids.length) return
  const next = [...saved().filter(([, id]) => !ids.includes(id)), ...ids.map((id): [string, string] => [date, id])].slice(-600)
  try { localStorage.setItem(SAVED_KEY, JSON.stringify(next)) } catch { /* sent again, and found saved again */ }
}

function saved(): [string, string][] {
  try { const v = JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}

/** HOW LONG THE WATCH KEEPS A SET THE PHONE HAS NOT SPOKEN FOR (WatchSync.FORGET_AFTER_MS), so how long this phone goes on saying it has it. */
const WATCH_KEEPS_DAYS = 14
/** ...of the days the watch may still hold up to `today`: what it is told, so it stops waiting on them. */
export function watchSavedIds(today: string): string[] {
  const from = new Date(Date.parse(`${today}T12:00:00Z`) - WATCH_KEEPS_DAYS * 86_400_000).toISOString().slice(0, 10)
  return saved().filter(([d]) => d >= from && d <= today).map(([, id]) => id)
}

// -------------------------------------------------------------------------------- 4. a weights start
const START_KEY = 'fitplan_watch_start'
export interface WatchStart { date: string; startedAt: number }

/** Fired on the window when a start from the watch arrives, so the Exercise list acts on it at once. */
export const WATCH_START = 'fitplan-watch-start'

export function noteWatchStart(s: WatchStart | null): void {
  try { if (s) localStorage.setItem(START_KEY, JSON.stringify(s)); else localStorage.removeItem(START_KEY) } catch { /* kept for this open */ }
  if (s) { try { globalThis.dispatchEvent?.(new Event(WATCH_START)) } catch { /* read on the next draw */ } }
}

export function pendingWatchStart(): WatchStart | null {
  try {
    const s = JSON.parse(localStorage.getItem(START_KEY) ?? 'null') as WatchStart | null
    return s && typeof s.date === 'string' && typeof s.startedAt === 'number' ? s : null
  } catch { return null }
}

/**
 * What the phone does with a weights start from the watch: 'start' today's session (only today's, only with a session
 * to start, only while it is idle); 'drop' it when it is another day's or the session is running or finished already
 * (never a second start); 'wait' while today's session is not drawn yet.
 */
export function watchStartStep(s: WatchStart | null, today: string, status: 'idle' | 'running' | 'finished', hasSession: boolean): 'none' | 'start' | 'drop' | 'wait' {
  if (!s) return 'none'
  if (s.date !== today) return s.date < today ? 'drop' : 'wait'
  if (status !== 'idle') return 'drop'
  return hasSession ? 'start' : 'wait'
}

// ----------------------------------------------------------------------------------------- 5. one rest
/** Fired on the window when the watch moves the rest it is running (a nudge, a skip). */
export const WATCH_REST = 'fitplan-watch-rest'

export interface WatchRest { name: string; endsAt: number; totalMs: number; at: number }
const REST_KEY = 'fitplan_watch_rest'
/** How long a rest from the watch waits for the set that starts it here. */
const REST_KEPT_MS = 10 * 60_000
/** How soon after the Exercise list presses a watch set's tick its rest must start to be that set's. */
const PRESS_WINDOW_MS = 4_000

function readRests(): WatchRest[] {
  try { const v = JSON.parse(localStorage.getItem(REST_KEY) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}

/** Where the watch's rest after this lift ends, on the phone's clock; the newest (by the watch's tap) wins. */
export function noteWatchRest(r: WatchRest, now = Date.now()): void {
  const others = readRests().filter(x => x.name !== r.name && now - x.at < REST_KEPT_MS)
  const same = readRests().find(x => x.name === r.name)
  const keep = same && same.at > r.at ? same : r
  try { localStorage.setItem(REST_KEY, JSON.stringify([...others, keep])) } catch { /* the phone's own rest stands */ }
}

let armed: { name: string; at: number } | null = null
/** The Exercise list is about to press a watch set's tick: the rest that tick starts is the watch's. */
export function armWatchPress(name: string, now = Date.now()): void { armed = { name, at: now } }

let pressed: { name: string; at: number; iso: string } | null = null
/** ...and the set it saves was done when he tapped the watch, not when this phone got to it (23 Dec 2026). */
export function stampWatchPress(name: string, iso: string, now = Date.now()): void { pressed = { name, at: now, iso } }
/** That moment, for the set being saved now; undefined for one of the phone's own. Used once. */
export function watchPressTime(name: string, now = Date.now()): string | undefined {
  const p = pressed
  pressed = null
  return p && p.name === name && now - p.at <= PRESS_WINDOW_MS ? p.iso : undefined
}

/**
 * The rest a tick the list pressed for the watch should run: the watch's end and length, or null for the phone's own
 * (not a watch press, or no rest from the watch for that lift in the last ten minutes). Each is used once.
 */
export function restForStart(label: string, now = Date.now()): { endsAt: number; totalMs: number } | null {
  const a = armed
  if (!a || a.name !== label || now - a.at > PRESS_WINDOW_MS) return null
  armed = null
  const all = readRests()
  const r = all.find(x => x.name === label && now - x.at < REST_KEPT_MS)
  if (!r) return null
  try { localStorage.setItem(REST_KEY, JSON.stringify(all.filter(x => x !== r))) } catch { /* used once anyway */ }
  return { endsAt: r.endsAt, totalMs: Math.max(0, r.totalMs) }
}

/** The phone's running rest, for the watch (its end on the phone's clock); null when none is running. */
export function phoneRestForWatch(endsAtIso: string | null | undefined, totalMs: number | null | undefined, label: string | null | undefined, now = Date.now()): { endsAt: number; totalMs: number; name: string } | null {
  const end = endsAtIso ? Date.parse(endsAtIso) : NaN
  if (!Number.isFinite(end) || end <= now) return null
  return { endsAt: end, totalMs: Math.max(0, totalMs ?? 0), name: label ?? '' }
}

/**
 * TODAY'S SESSION, STARTED ON THE PHONE, for the watch (his report 13 Dec 2026: "If I start it ... on the phone, it should
 * immediately update on the watch"): its start on this phone's clock while it runs; null when idle or finished.
 */
export function phoneStartForWatch(status: string | null | undefined, startedAtIso: string | null | undefined, endedOnWatch = false): number | null {
  // ENDED ON THE WATCH, NOT YET FINISHED HERE (the lead's review of W8, item 2): the phone's Finish waits for Exercise to
  // be open, and meanwhile its running session must never read to the watch as a start to follow again.
  if (endedOnWatch) return null
  if (status !== 'running' || !startedAtIso) return null
  const t = Date.parse(startedAtIso)
  return Number.isFinite(t) && t > 0 ? t : null
}

// ------------------------------------------------------------------------------- 6. on its own second
/**
 * How long until a count anchored at `anchorMs` shows its next second, plus a few ms so the redraw lands just after.
 * The same rule as the watch's (WatchSync.nextRedrawMs), so both change on the same moment of the shared anchor.
 */
export function nextAlignedDelay(now: number, anchorMs: number, periodMs = 1000): number {
  const into = (((now - anchorMs) % periodMs) + periodMs) % periodMs
  return Math.max(20, Math.min(periodMs, periodMs - into + 15))
}

// ------------------------------------------------------------------- keeping the Exercise list on the phone
/** How long after the watch last spoke the phone app keeps today's list live on every tab. */
export const WATCH_LIVE_MS = 4 * 3600_000

/**
 * KEEP TODAY'S LIST LIVE WHILE A WATCH IS IN USE (his report 10 Dec 2026: a swap or an added exercise did not reach the
 * watch; a set from the watch did not log). Both are done by the Exercise list, which the app drew only while its tab
 * was open: a swap made in the chat, or a set ticked while the phone showed Home, waited for it. In the phone app,
 * from the watch's last word for four hours, the list stays drawn (hidden) on every tab. Never on the website.
 */
export function keepExerciseLive(phoneApp: boolean, lastSeen: number | null, now: number, watchConnected = false): boolean {
  if (!phoneApp || lastSeen == null) return false
  // A WATCH CONNECTED NOW (his report 13 Dec 2026: "If I swap, add or remove an exercise on the phone, it should
  // automatically immediately appear on the watch"): the watch app only speaks while it records something, so a watch
  // opened and idle on his wrist never reached the four hours, and a swap waited for Exercise to be opened. With a watch
  // in reach that has run our app on this phone before, the list stays live.
  if (watchConnected) return true
  return now - lastSeen >= 0 && now - lastSeen < WATCH_LIVE_MS
}
