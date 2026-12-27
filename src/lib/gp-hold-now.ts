import { gpHoldSay, isWalkName, onEasyWalks, type GpFields } from './gp-hold'

// ---------------------------------------------------------------------------
// IS THE PERSON ON THIS PHONE WAITING FOR A GP (gp-hold.ts), for a function that holds only his id: the ones that start a
// workout, open one live or start a round (gp-hold-roads.ts lists them; test:gp-hold fails on a new one that does not ask).
// App and every screen handed his profile note it as they draw. NOTHING NOTED YET IS NOT KNOWN, and not known is held.
// ---------------------------------------------------------------------------
const said = new Map<string, string | null>()
const walking = new Set<string>()
export function noteGpHold(profile: (GpFields & { id?: string }) | null | undefined): void {
  if (!profile?.id) return
  said.set(profile.id, gpHoldSay(profile))
  if (onEasyWalks(profile)) walking.add(profile.id); else walking.delete(profile.id)
}
/** Why nothing hard may start for him, or null when nothing holds. */
export const gpHoldSayById = (profileId: string | null | undefined): string | null => {
  const s = profileId ? said.get(profileId) : undefined
  return s === undefined ? gpHoldSay(null) : s
}
export const waitsForGpById = (profileId: string | null | undefined): boolean => gpHoldSayById(profileId) !== null
/** Noted, and held: for a line of display that must not change merely because nothing has been noted yet. */
export const notedAsHeld = (profileId: string | null | undefined): boolean => !!profileId && !!said.get(profileId)
/** A round or countdown given to him (never one he set up himself), while he waits for a GP. A planned walk is allowed. */
export function prescribedStop(profileId: string, round: { prescribed?: unknown; planned?: unknown } | null, countdownFor: { activity: string } | null | undefined): boolean {
  if (!(round?.prescribed || round?.planned) && !(countdownFor && !isWalkName(countdownFor.activity))) return false
  return waitsForGpById(profileId)
}
/** Noted, and on easy walks: waiting, or cleared with the training plan not said yes to yet. */
export const notedOnWalks = (profileId: string | null | undefined): boolean => !!profileId && walking.has(profileId)
