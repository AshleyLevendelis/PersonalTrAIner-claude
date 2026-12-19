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
  /** The name written on the day's swap when it was put on (a rename later never changes what the day says). */
  activity: string
  /** The plan session it stood in for. */
  focus: string
  /**
   * THE SAVED WORKOUT'S OWN ID (3a / 3d, the lead's third review): the mark belongs to it, not to its name, so a renamed
   * workout still releases its days and two workouts of one name never release each other's. Missing on a mark kept
   * before 19 Dec 2026.
   */
  workoutId?: string
}

const KEY = (profileId: string) => `fitplan_designer_swaps_v1:${profileId}`

export function readDesignerSwaps(profileId: string): DesignerSwapMark[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY(profileId)) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((m): m is DesignerSwapMark => !!m && typeof m.date === 'string' && typeof m.activity === 'string' && typeof m.focus === 'string' && (m.workoutId === undefined || typeof m.workoutId === 'string')) : []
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

/**
 * Dropped when its mark is cleared (Undo, Take off, Delete, or the recheck below). With a workout id, only that workout's
 * marks go (3d): a date another workout holds is left alone.
 */
export function forgetDesignerSwaps(profileId: string, dates: readonly string[], workoutId?: string): void {
  const gone = new Set(dates)
  write(profileId, readDesignerSwaps(profileId).filter(m => !(gone.has(m.date) && (workoutId === undefined || m.workoutId === undefined || m.workoutId === workoutId))))
}

/** The mark on a date, if any (one owner per date). */
export function designerSwapOn(profileId: string, date: string): DesignerSwapMark | null {
  return readDesignerSwaps(profileId).find(m => m.date === date) ?? null
}

/**
 * WHAT TAKING A SAVED WORKOUT OFF ITS DAYS CLEARS (3a, pure): for each date, the name its OWN mark wrote on the day (a
 * rename never strands it), nothing where another workout holds the mark (3d), and its current name where no mark was
 * kept (another phone, or a mark from before ids).
 */
export function releasePlanFor(marks: readonly DesignerSwapMark[], workoutId: string, currentName: string, dates: readonly string[]): { date: string; activity: string }[] {
  return dates.flatMap(date => {
    const m = marks.find(x => x.date === date)
    if (!m) return [{ date, activity: currentName }]
    if (m.workoutId !== undefined && m.workoutId !== workoutId) return []
    return [{ date, activity: m.activity }]
  })
}

/**
 * THE MARKS THE PLAN HAS MOVED UNDER (pure): from today on, a mark whose day no longer holds the session it stood in for
 * (a different session, or none). A past mark is history and stays.
 */
export function staleDesignerSwaps(marks: readonly DesignerSwapMark[], today: string, focusOn: (date: string) => string | null): DesignerSwapMark[] {
  return marks.filter(m => m.date >= today && focusOn(m.date) !== m.focus)
}

/**
 * Clears the stale marks (only where the day's swap still names this workout) and forgets the cleared ones. A mark that
 * could not be cleared (no signal) is kept, to be tried again the next time the plan is read; a mark whose day now names
 * something else ('not-ours') is kept too, never forgotten (the lead's third review): it is not this phone's to drop.
 * Returns the marks cleared, so the screen can say which days got their plan session back (3b).
 */
export async function recheckDesignerSwaps(
  profileId: string, today: string, focusOn: (date: string) => string | null,
  clear: (date: string, activity: string) => Promise<'cleared' | 'not-ours' | 'failed'>,
): Promise<DesignerSwapMark[]> {
  const stale = staleDesignerSwaps(readDesignerSwaps(profileId), today, focusOn)
  if (stale.length === 0) return []
  const done: DesignerSwapMark[] = []
  for (const m of stale) {
    if ((await clear(m.date, m.activity)) === 'cleared') done.push(m)
  }
  const gone = new Set(done.map(m => m.date))
  write(profileId, readDesignerSwaps(profileId).filter(m => !gone.has(m.date)))
  if (done.length > 0) noteReleased(profileId, done)
  return done
}

// ---------------------------------------------------------------------------
// THE PLAN CHANGED UNDER A WEEKLY WORKOUT, SAID ON EXERCISE (3b, the lead's third review): "Your plan changed: Thursday's
// session is back alongside your Hotel workout." Kept on this phone until he dismisses it; a window event tells an open
// Exercise tab. His sign-off: the words below.
// ---------------------------------------------------------------------------
const NOTICE_KEY = (profileId: string) => `fitplan_designer_swap_notice_v1:${profileId}`
export const SWAP_NOTICE_EVENT = 'fitplan:designer-swap-notice'
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const dayNameOf = (date: string) => WEEKDAYS[new Date(`${date}T12:00:00`).getDay()]

/** The words (his sign-off): one line, naming each day and the workout that stays on it. */
export function swapReleasedLine(marks: readonly Pick<DesignerSwapMark, 'date' | 'activity'>[]): string {
  const sorted = [...marks].sort((a, b) => a.date.localeCompare(b.date))
  const names = [...new Set(sorted.map(m => m.activity))]
  const days = sorted.map(m => dayNameOf(m.date))
  const dayList = days.length <= 1 ? `${days[0]}'s session is` : `${days.slice(0, -1).join(', ')} and ${days[days.length - 1]}'s sessions are`
  const what = names.length === 1 ? `your ${names[0]}` : 'your own workouts'
  return `Your plan changed: ${dayList} back alongside ${what}.`
}

function noteReleased(profileId: string, marks: readonly DesignerSwapMark[]): void {
  const line = swapReleasedLine(marks)
  try { localStorage.setItem(NOTICE_KEY(profileId), line) } catch { /* no storage: the event below still tells an open tab */ }
  try { window.dispatchEvent(new CustomEvent(SWAP_NOTICE_EVENT, { detail: line })) } catch { /* not in a browser */ }
}

export function readSwapNotice(profileId: string): string | null {
  try { return localStorage.getItem(NOTICE_KEY(profileId)) } catch { return null }
}

export function dismissSwapNotice(profileId: string): void {
  try { localStorage.removeItem(NOTICE_KEY(profileId)) } catch { /* nothing kept */ }
}
