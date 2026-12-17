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
//   - not known: no read of them has ever succeeded (not yet, or every read failed). A failed RE-read never downgrades
//     a list already known (P3f). Nothing new is barred (there is nothing to bar it with). A road that would SAVE a
//     plan is refused at the save (mesocycle-persistence.ts, refuseWhileBansUnread), EXCEPT: the screen's offline-first
//     edits are KEPT on the phone and settled against the list once it is read (his 10 Nov ruling: offline comes
//     first), and a road that ADDS a hard stop (an injury, pregnancy, a red flag) saves with the stops it has, the
//     open-time settle bringing his bans in once known. A refusal also asks the app to read them again.
//   - undeclared: no app is reading them at all (a gate, a harness page). Treated as known and empty, the old behaviour;
//     the app declares on its very first render, before any road can run.
// A road that writes a ban and saves in the same handler adds it here (addStandingExclusions), and every re-read of his
// memory replaces the list at once (App.tsx reloadMemory), so a road after a ban or an unban never reads the old list.
// ---------------------------------------------------------------------------
import { couldNot } from './coach-voice'

type State = { kind: 'undeclared' } | { kind: 'unknown' } | { kind: 'known'; list: string[] }
let state: State = { kind: 'undeclared' }
let reread: (() => void) | null = null
/** Bumped by every declaration that is not a read landing (a ban added, setup's list, New Plan's forget): a read that
 *  BEGAN before it cannot put back what it said. */
let generation = 0
/** The newest read begun; only it may land (P3f: an older read can't put back a list missing a ban just added). */
let newestRead = 0
const listeners = new Set<() => void>()
const tell = () => { for (const l of listeners) l() }

/** Record the bans as the app has just read them; null when they are not read (not yet, or the read failed). Every
 *  read in flight is stale from here. */
export function setStandingExclusions(list: readonly string[] | null): void {
  generation++
  state = list ? { kind: 'known', list: [...list] } : { kind: 'unknown' }
  tell()
}

/** NEW PLAN (P3f): the last person's list goes and is not known until the next person's is read. A read begun for the
 *  last person can never land onto the next one. */
export function forgetStandingExclusions(): void {
  setStandingExclusions(null)
}

/** A read of his memory is starting: its token, for landBansRead. */
export function beginBansRead(): { read: number; generation: number } {
  return { read: ++newestRead, generation }
}

/**
 * A READ HAS LANDED (P3f). Only the newest read begun lands, and only when nothing was declared since it began (a ban
 * added mid-read, New Plan, setup). A FAILED read (`list` null) never downgrades a list already known: it leaves
 * "not known" only where no read has ever succeeded. Returns whether it landed.
 */
export function landBansRead(token: { read: number; generation: number }, list: readonly string[] | null): boolean {
  if (token.read !== newestRead || token.generation !== generation) return false
  if (list) state = { kind: 'known', list: [...list] }
  else if (state.kind === 'known') return false
  else state = { kind: 'unknown' }
  tell()
  return true
}

/** A ban a road has just written and holds in its own hand, before the app re-reads its memory. Only onto a known list:
 *  one name never makes an unread list known. A read begun before it can no longer land over it. */
export function addStandingExclusions(names: readonly string[]): void {
  if (state.kind !== 'known') return
  generation++
  state = { kind: 'known', list: [...new Set([...state.list, ...names])] }
  tell()
}

/** Whether a road may store a settled plan: the bans are read (or no app is reading them). */
export function standingExclusionsKnown(): boolean {
  return state.kind !== 'unknown'
}

/** Told whenever the list or its known state changes (App re-runs its open-time roads when it becomes known). */
export function subscribeStandingExclusions(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** A number that changes whenever the list or its known state does, for a React dependency. */
export function standingExclusionsVersion(): string {
  return state.kind === 'known' ? `k:${state.list.join('\n')}` : state.kind
}

/** A road's own list joined with the standing one (nothing joined while it is not known: nothing new is barred). */
export function withStandingExclusions(own: readonly string[] = []): string[] {
  return [...new Set([...own, ...(state.kind === 'known' ? state.list : [])])]
}

/** What a refused save says (the app's ordinary "couldn't read, try again"). */
const BANS_UNREAD_TEXT = `${couldNot('read your settings just now, so nothing was changed')} Try again in a moment.`

export class BansUnreadError extends Error {
  constructor() { super(BANS_UNREAD_TEXT); this.name = 'BansUnreadError' }
}

/** THE SCREEN'S WORDS FOR A FAILED PLAN SAVE (P3f): a refusal because his settings are unread says so in the app's own
 *  sentence; anything else keeps the caller's ("check your connection"). */
export function planSaveFailureText(err: unknown, otherwise: string): string {
  return err instanceof BansUnreadError || (err as { name?: unknown } | null)?.name === 'BansUnreadError' ? BANS_UNREAD_TEXT : otherwise
}

/** Who to ask for a fresh read when a save is refused (App.tsx). */
export function onBansUnread(fn: (() => void) | null): void {
  reread = fn
}

/** Ask the app for a fresh read (a kept week that could not be sent, a refused save). */
export function askForBansRead(): void {
  try { reread?.() } catch (err) { console.error('Re-reading the never-again list failed:', err) }
}

/** THE SAVE'S GUARD: throws while the bans are not known, and asks the app to read them again. */
export function refuseWhileBansUnread(): void {
  if (state.kind !== 'unknown') return
  askForBansRead()
  throw new BansUnreadError()
}

/** Back to undeclared (gates share this module between cases). */
export function resetStandingExclusions(): void {
  state = { kind: 'undeclared' }
  reread = null
  generation++
  newestRead = 0
  listeners.clear()
}
