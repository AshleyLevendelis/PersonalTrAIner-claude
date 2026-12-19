// ---------------------------------------------------------------------------
// A WEEKLY WORKOUT'S "INSTEAD" DAYS, KEPT HONEST WHEN THE PLAN MOVES (the lead's second review, 19 Dec 2026, N9).
//
// A weekly workout of his put on "instead of" the plan's sessions marks each of its days as swapped for it, eight weeks
// ahead. A plan rebuild or a change of training days can then leave a mark on a day whose session has changed (it hid
// Push, the day is now Legs) or gone. So each mark is kept here with the session it stood in for, on this phone, and
// whenever the plan changes, a future mark whose day no longer holds that session is cleared: the day shows what the plan
// now has, and his workout stays on it as well, as a workout of his own. A mark that names something else (a swap he made
// another way) is never touched (daily-tracking.ts clearSwapIfNamed). Nothing new is stored on the server: no migration.
// ---------------------------------------------------------------------------

export interface DesignerSwapMark {
  date: string
  /** The workout's name, which the day's swap carries. */
  activity: string
  /** The plan session it stood in for. */
  focus: string
}

const KEY = (profileId: string) => `fitplan_designer_swaps_v1:${profileId}`

export function readDesignerSwaps(profileId: string): DesignerSwapMark[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY(profileId)) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((m): m is DesignerSwapMark => !!m && typeof m.date === 'string' && typeof m.activity === 'string' && typeof m.focus === 'string') : []
  } catch {
    return []
  }
}

function write(profileId: string, marks: readonly DesignerSwapMark[]): void {
  try { localStorage.setItem(KEY(profileId), JSON.stringify(marks)) } catch { /* a phone with no storage keeps no record; the marks still stand */ }
}

/** Kept on Apply, one per date it swapped. */
export function recordDesignerSwaps(profileId: string, marks: readonly DesignerSwapMark[]): void {
  const byDate = new Map(readDesignerSwaps(profileId).map(m => [m.date, m]))
  for (const m of marks) byDate.set(m.date, m)
  write(profileId, [...byDate.values()])
}

/** Dropped when its mark is cleared (Undo, Take off, Delete, or the recheck below). */
export function forgetDesignerSwaps(profileId: string, dates: readonly string[]): void {
  const gone = new Set(dates)
  write(profileId, readDesignerSwaps(profileId).filter(m => !gone.has(m.date)))
}

/**
 * THE MARKS THE PLAN HAS MOVED UNDER (pure): from today on, a mark whose day no longer holds the session it stood in for
 * (a different session, or none). A past mark is history and stays.
 */
export function staleDesignerSwaps(marks: readonly DesignerSwapMark[], today: string, focusOn: (date: string) => string | null): DesignerSwapMark[] {
  return marks.filter(m => m.date >= today && focusOn(m.date) !== m.focus)
}

/**
 * Clears the stale marks (only where the day's swap still names this workout) and forgets them; a mark that could not be
 * cleared (no signal) is kept, to be tried again the next time the plan is read. Returns the dates cleared.
 */
export async function recheckDesignerSwaps(
  profileId: string, today: string, focusOn: (date: string) => string | null,
  clear: (date: string, activity: string) => Promise<'cleared' | 'not-ours' | 'failed'>,
): Promise<string[]> {
  const stale = staleDesignerSwaps(readDesignerSwaps(profileId), today, focusOn)
  if (stale.length === 0) return []
  const done: string[] = []
  const settled: string[] = []
  for (const m of stale) {
    const r = await clear(m.date, m.activity)
    if (r === 'cleared') done.push(m.date)
    if (r !== 'failed') settled.push(m.date)
  }
  forgetDesignerSwaps(profileId, settled)
  return done
}
