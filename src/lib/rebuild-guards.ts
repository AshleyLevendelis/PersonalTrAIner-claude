// ---------------------------------------------------------------------------
// WHAT EVERY REBUILD ROAD REFUSES ON, AND HOW A LATER REQUEST WINS (the lead's rulings R3 and U1, 11 Dec 2026).
//   - R3: a read the rebuild rests on (what he has trained, his moves, a running change) that FAILED is never planned
//     on. The road refuses, writes nothing, and says so with Try again.
//   - U1: two automatic rebuilds in flight (a due date typed twice): the latest wins, an earlier result is discarded
//     unwritten. And the days a rebuild changed are what an Undo checks for a set logged since.
// ---------------------------------------------------------------------------
import type { MesocycleWeek } from './types'

/** The app's words when a rebuild cannot read what it rests on. */
export const REBUILD_READ_FAILED = "Couldn't update your plan right now, because what you've trained couldn't be checked. Nothing has changed. Try again in a moment."

/** Returned (never shown) by a rebuild a later request replaced: nothing was written. */
export const REBUILD_SUPERSEDED = '\u0000superseded'

/** The days, from `fromWeek` on, whose content differs between two versions of the plan. */
export function changedPlanDays(previous: readonly MesocycleWeek[], next: readonly MesocycleWeek[], fromWeek: number): { weekNumber: number; dayName: string }[] {
  const out: { weekNumber: number; dayName: string }[] = []
  for (const w of next) {
    if (w.week_number < fromWeek) continue
    const b = previous.find(x => x.week_number === w.week_number)
    for (const name of new Set([...(b?.days ?? []).map(d => d.day), ...w.days.map(d => d.day)])) {
      const was = b?.days.find(d => d.day === name)
      const now = w.days.find(d => d.day === name)
      if (JSON.stringify(was ?? null) !== JSON.stringify(now ?? null)) out.push({ weekNumber: w.week_number, dayName: name })
    }
  }
  return out
}
