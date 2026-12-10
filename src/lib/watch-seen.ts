// ---------------------------------------------------------------------------
// WHEN THIS PHONE LAST HEARD FROM THE WATCH APP (4 Dec 2026, the tidy-up, his "Build as recommended"): the Watch app
// sheet on Profile says it, so somebody who installed it can see the two are talking. Written by the watch bridge
// whenever the watch sends anything; on this phone only, never sent anywhere.
// ---------------------------------------------------------------------------

const KEY = 'watch_last_seen_v1'

/** Fired on the window each time the watch is heard from (the app keeps today's list live while it is in use). */
export const WATCH_SEEN = 'fitplan-watch-seen'

export function noteWatchSeen(now: number = Date.now()): void {
  try { localStorage.setItem(KEY, String(now)) } catch { /* a phone with no storage simply never says it */ }
  try { globalThis.dispatchEvent?.(new Event(WATCH_SEEN)) } catch { /* read on the next check */ }
}

export function watchLastSeen(): number | null {
  try {
    const n = Number(localStorage.getItem(KEY))
    return Number.isFinite(n) && n > 0 ? n : null
  } catch { return null }
}

/** "Last heard from your watch today at 07:42" / "... on Tue 2 Dec", or the not-yet line. */
export function watchSeenLine(seen: number | null, now: number = Date.now()): string {
  if (seen == null) return 'Not heard from a watch on this phone yet.'
  const d = new Date(seen)
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  const sameDay = new Date(now).toDateString() === d.toDateString()
  const day = sameDay ? 'today' : `on ${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`
  return `Last heard from your watch ${day} at ${time}.`
}
