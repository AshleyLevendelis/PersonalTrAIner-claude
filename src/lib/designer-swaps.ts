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
  /** The name written on the day's swap when it was applied (a later rename does not change what the day holds). */
  activity: string
  /** The plan session it stood in for. */
  focus: string
  /**
   * The workout's own id (H6, the lead's third review 3a/3d): a renamed workout still releases its days, and two workouts
   * with one name never clear each other's. Absent on a mark kept before 19 Dec 2026.
   */
  workoutId?: string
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

/**
 * Dropped once its swap is CLEARED (Undo, Take off, Delete, or the recheck below), never on 'not-ours' (H6, 3a): with a
 * workout id, only that workout's marks on those dates.
 */
export function forgetDesignerSwaps(profileId: string, dates: readonly string[], workoutId?: string): void {
  const gone = new Set(dates)
  write(profileId, readDesignerSwaps(profileId).filter(m => !(gone.has(m.date) && (workoutId == null || m.workoutId == null || m.workoutId === workoutId))))
}

/**
 * WHAT TO CLEAR WHEN A WORKOUT LEAVES ITS DAYS (pure; H6, the lead's third review 3a/3d): for each date, the name its
 * mark wrote on the day (so a renamed workout still finds its swap), or its current name where this phone kept no mark.
 * A date whose mark belongs to ANOTHER workout (same name or not) is left alone.
 */
export function swapsToRelease(marks: readonly DesignerSwapMark[], workoutId: string, name: string, dates: readonly string[]): { date: string; activity: string }[] {
  const out: { date: string; activity: string }[] = []
  for (const date of dates) {
    const m = marks.find(x => x.date === date)
    if (!m) out.push({ date, activity: name })
    else if (m.workoutId === workoutId) out.push({ date, activity: m.activity })
    else if (m.workoutId == null && m.activity === name) out.push({ date, activity: name })
  }
  return out
}

/**
 * THE LAST CLEARS, FOR EXERCISE TO SAY (H6, 3b): a recheck that gives a day its plan session back says so on Exercise,
 * once. Kept on this phone with when it happened; Exercise drops it when he dismisses it or after a day.
 */
export interface DesignerSwapNotice {
  /** The first workout cleared (kept for a notice written before 19 Dec 2026). */
  activity: string
  /** EVERY workout cleared, each named once (H7, 19 Dec 2026): two workouts released at once are both said. */
  activities?: string[]
  dates: string[]
  at: string
}
import { designerSwapNoticeKey as NOTICE_KEY, DESIGNER_SWAP_NOTICE_EVENT } from './designer-swap-notice-key'
export { DESIGNER_SWAP_NOTICE_EVENT }
export function readDesignerSwapNotice(profileId: string): DesignerSwapNotice | null {
  try {
    const n = JSON.parse(localStorage.getItem(NOTICE_KEY(profileId)) ?? 'null')
    return n && typeof n.activity === 'string' && Array.isArray(n.dates) && typeof n.at === 'string' ? n as DesignerSwapNotice : null
  } catch { return null }
}
export function dismissDesignerSwapNotice(profileId: string): void {
  try { localStorage.removeItem(NOTICE_KEY(profileId)) } catch { /* nothing kept */ }
}
function noteCleared(profileId: string, cleared: readonly DesignerSwapMark[], now: Date): void {
  if (cleared.length === 0) return
  const activities = [...new Set(cleared.map(m => m.activity))]
  const notice: DesignerSwapNotice = { activity: activities[0], activities, dates: cleared.map(m => m.date).sort(), at: now.toISOString() }
  try { localStorage.setItem(NOTICE_KEY(profileId), JSON.stringify(notice)) } catch { /* this phone keeps nothing */ }
  try { globalThis.dispatchEvent?.(new Event(DESIGNER_SWAP_NOTICE_EVENT)) } catch { /* no window */ }
}
/** The sentence Exercise shows (the app's words, his to change). */
export function designerSwapNoticeText(n: DesignerSwapNotice, dayName: (date: string) => string): string {
  const and = (xs: readonly string[]) => xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`
  const days = n.dates.map(dayName)
  const names = n.activities && n.activities.length > 0 ? n.activities : [n.activity]
  return `Your plan changed, so ${and(days)} ${days.length === 1 ? 'has its' : 'have their'} plan session back. ${and(names)} ${names.length === 1 ? 'is' : 'are'} still on ${days.length === 1 ? 'that day' : 'those days'} as ${names.length === 1 ? 'a workout' : 'workouts'} of your own.`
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
 * cleared (no signal, or not ours) is kept, to be tried again the next time the plan is read. Returns the dates cleared,
 * and leaves Exercise a notice saying so (3b).
 */
export async function recheckDesignerSwaps(
  profileId: string, today: string, focusOn: (date: string) => string | null,
  clear: (date: string, activity: string, workoutId?: string) => Promise<'cleared' | 'not-ours' | 'failed'>,
  /** The app's clock (dev-clock getAppNow), so the notice's day runs on the clock the app shows. */
  now: Date = new Date(),
): Promise<string[]> {
  const stale = staleDesignerSwaps(readDesignerSwaps(profileId), today, focusOn)
  if (stale.length === 0) return []
  const done: DesignerSwapMark[] = []
  for (const m of stale) {
    // Only a CLEARED mark is forgotten (H6, 3a): 'not-ours' may be a rename or a read of the wrong day, so it is kept.
    if ((await clear(m.date, m.activity, m.workoutId)) === 'cleared') done.push(m)
  }
  for (const m of done) forgetDesignerSwaps(profileId, [m.date], m.workoutId)
  noteCleared(profileId, done, now)
  return done.map(m => m.date)
}
