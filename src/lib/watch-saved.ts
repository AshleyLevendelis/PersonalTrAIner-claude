// ---------------------------------------------------------------------------
// WHAT THE PHONE SAVED, FOR THE WATCH (rule 3 of watch-sync.ts, moved out of it on 23 Dec 2026: only the watch's own
// downloads read it). The ids of the watch's sets this phone is done with ride with today's session; the watch stops waiting.
// ---------------------------------------------------------------------------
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

