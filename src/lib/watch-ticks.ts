// ---------------------------------------------------------------------------
// THE EXERCISE TAB'S TICKS, FOUND FOR A SET FROM THE WATCH (moved out of watch-session.ts on 1 Dec 2026 so the first
// load does not carry them: only WatchLink, the watch's own download, presses a tick). What each does is unchanged; a
// build-up row from the watch finds its "Warm-up N" tick, never "Set N".
// ---------------------------------------------------------------------------
import type { WatchSet } from './watch-session'
import { rowForWatchSet } from './watch-placed'

/** The tick's spoken name for a watch set: "Warm-up 2" or "Set 2" (setLabelLong's words). */
export const watchSetLabel = (s: Pick<WatchSet, 'setNumber' | 'warmup'>) => `${s.warmup ? 'Warm-up' : 'Set'} ${s.setNumber}`

/** The number of an open "Set N" tick; null for a warm-up's or a drop's. */
export const tickNumber = (t: HTMLElement): number | null => { const n = /^Set (\d+)$/.exec(t.dataset.nextSet ?? ''); return n ? Number(n[1]) : null }

/**
 * The boxes a watch set must fill before its tick is pressed, so the phone saves what he did (his "Adjust reps and
 * weight"): null when the tick already holds his numbers. A bodyweight tick ("BW") takes no weight, but for a belt's he was
 * shown on the watch: its BW switch goes off first (`belt`).
 */
export function watchSetNeedsFill(tick: HTMLElement, s: Pick<WatchSet, 'reps' | 'kg'>): { reps?: string; kg?: string; belt?: true } | null {
  const want: { reps?: string; kg?: string; belt?: true } = {}
  if (s.kg && tick.dataset.nextWeight === 'BW' && tick.dataset.nextAdded === '1') return { belt: true }
  if (s.reps != null && Number(tick.dataset.nextReps) !== s.reps) want.reps = String(s.reps)
  if (s.kg != null && tick.dataset.nextWeight !== 'BW' && Number(tick.dataset.nextWeight) !== s.kg) want.kg = String(s.kg)
  // (A new weight in the box changes the reps the box suggests, so with a weight the reps he did are always typed too: 11 on a row that then said 10 was asked about for ever.)
  if (want.kg != null && s.reps != null) want.reps = String(s.reps)
  return want.reps != null || want.kg != null ? want : null
}

/**
 * The receipt's delete for an undone set: "Delete set N", then "Confirm delete set N" (the list asks twice), N being the row
 * it was put on. Null when the list draws none.
 */
export function deleteForWatchUndo(root: ParentNode, s: Pick<WatchSet, 'name' | 'setNumber' | 'warmup'>): HTMLElement | null {
  const rows = [...root.querySelectorAll<HTMLElement>('[data-exercise-name]')].filter(r => r.dataset.exerciseName === s.name)
  const label = watchSetLabel(s).toLowerCase()
  for (const row of rows) {
    const buttons = [...row.querySelectorAll<HTMLElement>('button[aria-label]')]
    const confirm = buttons.find(b => b.getAttribute('aria-label') === `Confirm delete ${label}`)
    if (confirm) return confirm
    const del = buttons.find(b => b.getAttribute('aria-label') === `Delete ${label}`)
    if (del) return del
  }
  return null
}

/**
 * The tick a watch set presses on today's list: that exercise's row, the open tick named "Set N", and with that row taken
 * THE FIRST OPEN ONE (23 Dec 2026): the watch counts sets, and a row can hold one it never logged. "full" when the lift has
 * no open row left, "typed" when its weight is still to be typed (the tick would refuse), "missing" when the lift is not on
 * the list, and the row's own header to open it when it is closed (a closed row draws no ticks). A build-up row is itself by
 * its number: "saved" when it is ticked already.
 */
export function tickForWatchSet(root: ParentNode, s: Pick<WatchSet, 'name' | 'setNumber' | 'kg' | 'warmup'>): { tick: HTMLElement } | { opener: HTMLElement; fold?: true } | { state: 'saved' | 'typed' | 'missing' | 'full' } {
  const rows = [...root.querySelectorAll<HTMLElement>('[data-exercise-name]')].filter(r => r.dataset.exerciseName === s.name)
  if (rows.length === 0) return { state: 'missing' }
  if (!rows.some(r => r.querySelector('[data-set-tick]'))) {
    const opener = rows[0].querySelector<HTMLElement>('[role="button"]')
    return opener ? { opener } : { state: 'missing' }
  }
  const label = watchSetLabel(s)
  for (const row of rows) {
    const ticks = [...row.querySelectorAll<HTMLElement>('[data-set-tick="open"]')]
    const n = s.warmup ? null : rowForWatchSet(s, ticks.map(tickNumber).filter(x => x != null))
    const open = ticks.find(t => (s.warmup ? t.dataset.nextSet === label : n != null && tickNumber(t) === n))
    // A weight still to be typed is typed from the watch's number when it sent one; with none, it waits for him.
    if (open) return open.dataset.nextWeight === '' && s.kg == null ? { state: 'typed' } : { tick: open }
  }
  if (!s.warmup) return { state: 'full' }
  // No open tick of that name: saved already when a saved tick says "Set N" (its spoken label: "Set 2 saved").
  const named = new RegExp(`^${label}(?![,\\d])`)
  const saved = rows.some(row => [...row.querySelectorAll<HTMLElement>('[data-set-tick="saved"]')].some(t => named.test(t.getAttribute('aria-label') ?? '')))
  if (saved) return { state: 'saved' }
  // A FOLDED BUILD-UP DRAWS NO WARM-UP TICKS (SetGrid folds it once every row is logged, or by his hand): its own
  // toggle opens it, as a closed row's header does, so the tick can be found or seen saved.
  const fold = s.warmup ? rows.map(r => r.querySelector<HTMLElement>('[data-ramp-toggle="closed"]')).find(Boolean) : null
  return fold ? { opener: fold, fold: true } : { state: 'missing' }
}
