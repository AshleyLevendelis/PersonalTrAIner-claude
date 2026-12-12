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

/**
 * THE LATEST REQUEST WINS IN THE DATABASE TOO (the lead's #15, 12 Dec 2026). U1 discarded an earlier rebuild's result
 * before it wrote, but two writes could still interleave: one checked "still current", began its save, and a later one
 * then saved alongside it. Now the writes go one after another, and each asks "still current?" immediately before its
 * own write begins, so a write that starts is the latest, and the last write to land is the latest request's. No
 * migration: the order is kept on this phone, where both requests start.
 */
export function makeLatestWins() {
  let seq = 0
  let chain: Promise<unknown> = Promise.resolve()
  return {
    /** A new request: every earlier one stops being current. */
    begin(): () => boolean {
      const token = ++seq
      return () => token === seq
    },
    /** Runs `write` after every write before it, only if `isCurrent()` still holds when its turn comes. */
    write<T>(isCurrent: () => boolean, write: () => Promise<T>): Promise<T | typeof REBUILD_SUPERSEDED> {
      const run = chain.then((): Promise<T | typeof REBUILD_SUPERSEDED> => (isCurrent() ? write() : Promise.resolve(REBUILD_SUPERSEDED)))
      chain = run.catch(() => undefined)
      return run
    },
  }
}
