// ---------------------------------------------------------------------------
// THE LAST WEEK READ, KEPT ON THE PHONE (device test, 29 Nov 2026, B8).
//
// Offline, Home said "0 of 5 sessions done" with every day dot grey and the
// day's walk gone, where it had read 3 of 5 a minute earlier; online the same
// 0 flashed for about a second on every cold start. The week strip starts
// empty and is filled by one server read, so no signal (or a read still in
// flight) was a week with nothing in it, and "nothing in it" reads as nothing
// done. The answer is the boot cache's rule for one more read: what the server
// last said for this window is kept, drawn at once, and replaced when the
// server answers. A read that fails keeps it. The phone's own unsent work is
// laid over it by the caller, as before.
//
// Per person and window; the last few windows only (Home's week, the strip's,
// the paged ones), so the store cannot grow without end.
// ---------------------------------------------------------------------------
import type { WeeklyDashboardDay } from './daily-tracking'

const KEY = 'week-read-cache:v1'
const KEEP = 4

interface Entry { profileId: string; from: string; to: string; savedAt: number; days: WeeklyDashboardDay[] }

function load(): Entry[] {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

/** What the server last said for this person's window, or null when nothing was kept. */
export function readKeptWeek(profileId: string, from: string, to: string): WeeklyDashboardDay[] | null {
  return load().find(e => e.profileId === profileId && e.from === from && e.to === to)?.days ?? null
}

/** Keep what the server just said for this window (the newest few windows only). */
export function keepWeek(profileId: string, from: string, to: string, days: WeeklyDashboardDay[]): void {
  try {
    const rest = load().filter(e => !(e.profileId === profileId && e.from === from && e.to === to))
    const next = [{ profileId, from, to, savedAt: Date.now(), days }, ...rest].slice(0, KEEP)
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // A full or blocked store keeps nothing; the screen still draws the server's answer.
  }
}

/** Start a new plan: the last person's weeks leave with them (test:reset-clears-draft). */
export function clearKeptWeeks(): void {
  try { localStorage.removeItem(KEY) } catch { /* nothing kept is fine */ }
}
