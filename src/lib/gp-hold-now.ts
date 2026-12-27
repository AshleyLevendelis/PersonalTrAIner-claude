import { gpHoldSay, type GpFields } from './gp-hold'

// ---------------------------------------------------------------------------
// IS THE PERSON ON THIS PHONE WAITING FOR A GP (gp-hold.ts), for a function that holds only his id: the ones that start a
// workout, open one live or start a round (gp-hold-roads.ts lists them; test:gp-hold fails on a new one that does not ask).
// App and every screen handed his profile note it as they draw. NOTHING NOTED YET IS NOT KNOWN, and not known is held.
// ---------------------------------------------------------------------------
const said = new Map<string, string | null>()
export function noteGpHold(profile: (GpFields & { id?: string }) | null | undefined): void {
  if (profile?.id) said.set(profile.id, gpHoldSay(profile))
}
/** Why nothing hard may start for him, or null when nothing holds. */
export const gpHoldSayById = (profileId: string | null | undefined): string | null => {
  const s = profileId ? said.get(profileId) : undefined
  return s === undefined ? gpHoldSay(null) : s
}
export const waitsForGpById = (profileId: string | null | undefined): boolean => gpHoldSayById(profileId) !== null
/** Noted, and held: for a line of display that must not change merely because nothing has been noted yet. */
export const notedAsHeld = (profileId: string | null | undefined): boolean => !!profileId && !!said.get(profileId)
