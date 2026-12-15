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

/**
 * THE EASE-OFF LIST'S READ ORDER (13 Dec 2026, the review of 5036896..198158a, item 1). The latest-wins order above,
 * plus ONE rule: only a COMPLETE answer may make a read in flight stale. A full read starting (`begin`) or a whole known
 * list written locally (a brand-new profile's empty list, a reset: `reset`) is complete. Ending ONE ease-off early is
 * PARTIAL (it knows one row is gone, not what else is running), so `ended` never makes a read stale: the read still
 * lands, and every answer that lands leaves out what was ended here (`landed`). Before: the end called `begin`, so a
 * boot restore or a new ease-off's refresh still in flight was dropped and nothing read again; the list stayed empty or
 * short for the visit (a running knee ease-off missing from the swap, add and rebuild lists) and was still marked read.
 */
export function makeEaseOffReads(shownProfileId?: () => string | null | undefined) {
  const order = makeLatestWins()
  const endedHere = new Set<string>()
  // A NEW EASE-OFF IS ON THE LIST THE MOMENT IT IS SAVED (B6, 13 Dec 2026). Its refresh used to be the only way in, so
  // between the save and that read landing the list was one short while it read as known (a just-saved knee ease-off
  // missing from the swap, add and rebuild lists), and a read already in flight that began before the save landed short
  // too. Each row saved here is kept with the number of reads begun before it; a read begun AFTER it is the database's
  // whole answer and settles it (kept if there, gone if ended elsewhere); a read begun before it never drops it.
  let begun = 0
  const tokenOf = new WeakMap<() => boolean, number>()
  let addedHere: { row: { id?: string | null }; after: number }[] = []
  const start = (): (() => boolean) => { const isCurrent = order.begin(); tokenOf.set(isCurrent, ++begun); return isCurrent }
  return {
    /** A full read starts: every earlier read is stale when it lands. */
    begin: start,
    /** A whole list written locally (a new person, a reset): earlier reads are stale, and nothing ended or added carries over. */
    reset: (): (() => boolean) => { endedHere.clear(); addedHere = []; return start() },
    /** One ease-off ended on this phone: a partial write, so no read is made stale; answers that land leave it out. */
    ended(id: string): void { endedHere.add(id); addedHere = addedHere.filter(a => a.row.id !== id) },
    /**
     * One ease-off saved on this phone: partial too; every answer carries it until a read begun after it settles it.
     * ONLY FOR THE PERSON ON SCREEN (B6 review, 3a): a save that finishes after a new plan or another sign-in is the
     * last person's, so it never joins this list. Answers whether it was taken.
     */
    added(row: { id?: string | null; profile_id?: string | null }): boolean {
      if (!row.id) return false
      if (shownProfileId && row.profile_id !== shownProfileId()) return false
      addedHere = [...addedHere.filter(a => a.row.id !== row.id), { row, after: begun }]
      return true
    },
    /**
     * What a landing read applies: its rows, plus any saved here that a read begun after the save has not settled, less
     * any ended here. `read` is the landing read's own `begin`; without it (a local redraw) nothing is settled.
     */
    landed<T extends { id?: string | null }>(rows: readonly T[], read?: () => boolean): T[] {
      const token = read ? tokenOf.get(read) : undefined
      if (token !== undefined) addedHere = addedHere.filter(a => a.after >= token)
      const ids = new Set(rows.map(r => r.id).filter(Boolean))
      const carried = addedHere.filter(a => !ids.has(a.row.id)).map(a => a.row as T)
      return [...rows, ...carried].filter(r => !r.id || !endedHere.has(r.id))
    },
  }
}

/**
 * WHETHER THE BOOT RESTORE PUTS ITS PROFILE ON SCREEN NOW (B6 sweep, 13 Dec 2026), the same decision as its profile
 * setter, made synchronously so the restore's own late answers (the "targets moved" line, the sweep and the chain's
 * messages) are kept for the person it restores. With no kept copy the restore always puts its profile on screen; with
 * one, only while the kept person is still the one shown (a reset says nobody, another person says themselves).
 */
export function restoreClaimsScreen(hasKeptCopy: boolean, shownId: string | null, keptId: string | null): boolean {
  if (!hasKeptCopy) return true
  return keptId != null && shownId === keptId
}

/**
 * A SCREEN'S HANDLER IS FOR THE PERSON IT WAS HANDED TO (B8, 14 Dec 2026; B6's item 5). App hands each tab and the coach
 * an `onMesocycleUpdated` / `onProfileChanged` bound to the profile on screen at that render. A caller that awaits a save
 * calls the handler its own render held, so after a sign-in switch the late call carries the old person's id and is
 * refused here: A's plan is never drawn as B's (where the next edit would save A's weeks under B's id), and A's injuries
 * never replace B's in memory. One guard for every async caller, none of which need to know about it.
 */
/**
 * IS THE PERSON AN ACTION STARTED FOR STILL THE ONE ON SCREEN (B8b, 15 Dec 2026)? The one definition every late write in
 * App asks after an await: nobody bound, or somebody else (a sign-in switch, a reset) shown now, and the write is refused.
 */
export function isShown(boundId: string | null | undefined, shownNow: string | null | undefined): boolean {
  return boundId != null && shownNow === boundId
}

export function forShownProfile<A extends unknown[]>(
  boundId: string | null | undefined,
  shownId: () => string | null | undefined,
  apply: (...args: A) => void,
): (...args: A) => void {
  return (...args: A) => {
    if (!isShown(boundId, shownId())) return
    apply(...args)
  }
}
