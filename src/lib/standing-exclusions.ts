// ---------------------------------------------------------------------------
// HIS NEVER-AGAIN BANS, ONE SOURCE EVERY EDIT ROAD READS (P3d, the lead's re-review item B). The settle pass that keeps
// his formats and jump blocks inside his hard stops runs at the end of about twenty edit roads (settle-week.ts), most of
// which never had the bans in hand, so a station banned for good could come back on a swap, an ease-off or a session
// edit. The app records the list here whenever it READS it (App.tsx), and the pool the formats draw from always includes
// it. A road that has its own list still passes it; the two are joined, never one in place of the other.
//
// KNOWN OR NOT KNOWN (P3e, the final review's item 1). A ban is a hard stop, and "not read yet" is not "no bans": the
// list is read asynchronously after the app opens, and a failed read left it empty. So the app DECLARES which it is:
//   - known: read from his memory rows (or the copy kept from the last open), the list below;
//   - not known: not read yet, or the read failed. Nothing new is barred (there is nothing to bar it with), and every
//     road that would SAVE a plan is refused at the save itself (mesocycle-persistence.ts, refuseWhileBansUnread), so a
//     plan settled without his bans is never stored. A refusal also asks the app to read them again.
//   - undeclared: no app is reading them at all (a gate, a harness page). Treated as known and empty, the old behaviour;
//     the app declares on its very first render, before any road can run.
// A road that writes a ban and saves in the same handler adds it here (addStandingExclusions), and every re-read of his
// memory replaces the list at once (App.tsx reloadMemory), so a road after a ban or an unban never reads the old list.
// ---------------------------------------------------------------------------
import { couldNot } from './coach-voice'

type State = { kind: 'undeclared' } | { kind: 'unknown' } | { kind: 'known'; list: string[] }
let state: State = { kind: 'undeclared' }
let reread: (() => void) | null = null

/** Record the bans as the app has just read them; null when they are not read (not yet, or the read failed). */
export function setStandingExclusions(list: readonly string[] | null): void {
  state = list ? { kind: 'known', list: [...list] } : { kind: 'unknown' }
}

/** A ban a road has just written and holds in its own hand, before the app re-reads its memory. Only onto a known list:
 *  one name never makes an unread list known. */
export function addStandingExclusions(names: readonly string[]): void {
  if (state.kind === 'known') state = { kind: 'known', list: [...new Set([...state.list, ...names])] }
}

/** Whether a road may store a settled plan: the bans are read (or no app is reading them). */
export function standingExclusionsKnown(): boolean {
  return state.kind !== 'unknown'
}

/** A road's own list joined with the standing one (nothing joined while it is not known: nothing new is barred). */
export function withStandingExclusions(own: readonly string[] = []): string[] {
  return [...new Set([...own, ...(state.kind === 'known' ? state.list : [])])]
}

/** What a refused save says (the app's ordinary "couldn't read, try again"). */
export const BANS_UNREAD_TEXT = `${couldNot('read your settings just now, so nothing was changed')} Try again in a moment.`

export class BansUnreadError extends Error {
  constructor() { super(BANS_UNREAD_TEXT); this.name = 'BansUnreadError' }
}

/** Who to ask for a fresh read when a save is refused (App.tsx). */
export function onBansUnread(fn: (() => void) | null): void {
  reread = fn
}

/** THE SAVE'S GUARD: throws while the bans are not known, and asks the app to read them again. */
export function refuseWhileBansUnread(): void {
  if (state.kind !== 'unknown') return
  try { reread?.() } catch (err) { console.error('Re-reading the never-again list failed:', err) }
  throw new BansUnreadError()
}

/** Back to undeclared (gates share this module between cases). */
export function resetStandingExclusions(): void {
  state = { kind: 'undeclared' }
  reread = null
}
