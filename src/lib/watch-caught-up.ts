// ---------------------------------------------------------------------------
// HAS THE WATCH BEEN HEARD OUT? (23 Dec 2026, the third round). The coach said yesterday's session did not happen right under
// the line saying it had just been saved: he opened the app, the coach read the day, and the watch's sets were still on
// their way in. Anything that speaks about an earlier day asks this first.
//
//   if (!(await watchCaughtUp(profileId))) ...say nothing about what was or wasn't trained...
//
// True once the phone's inbox has been read for this profile and every late set in it is saved, or has been looked at and
// said to him (watch-late.ts). At once on the website, or with nothing waiting. FALSE only when it could not know in time
// (no signal, a day it could not read): never waits longer than `withinMs`. Tiny on purpose: it loads nothing of the watch's.
// ---------------------------------------------------------------------------
import { isPhoneApp } from './steps-store'
import { waitingWatchSets } from './watch-session'
import { getSessionDateContext } from './dev-clock'

let inboxReadFor: string | null = null
let saving = false
const looked = new Set<string>()
let runs = 0

/** The bridge: everything the watch had sent is taken and applied for this profile (or this phone has no link to a watch). */
export function noteWatchInboxRead(profileId: string): void { inboxReadFor = profileId }

/** The late saver: null as it begins; the sets it looked at once it is done (what it kept, it has said). */
export function noteLateRun(ids: readonly string[] | null): void {
  saving = ids == null
  if (ids?.length) runs++
  for (const id of ids ?? []) looked.add(id)
}

/** Changes whenever late sets have been looked at: what was read of those days before is out of date. */
export const watchHeardRevision = (): number => runs

const heardOut = (profileId: string): boolean => {
  if (inboxReadFor !== profileId || saving) return false
  const today = getSessionDateContext(profileId).date
  return !waitingWatchSets().some(s => s.date < today && !looked.has(s.id))
}

export async function watchCaughtUp(profileId: string, withinMs = 4000): Promise<boolean> {
  if (!isPhoneApp()) return true
  for (let waited = 0; ; waited += 100) {
    if (heardOut(profileId)) return true
    if (waited >= withinMs) return false
    await new Promise(r => setTimeout(r, 100))
  }
}
