/**
 * WHICH PROFILE A WATCH MESSAGE BELONGS TO (the lead's review 29 Nov 2026; his report 21 Dec 2026, W9).
 *
 * A short, stable tag for a profile (FNV-1a, 64 bits, in hex), never the id itself. The phone tells the watch the tag
 * of the profile open now, stamps today's session with the tag of the profile it was drawn for, and the watch stamps
 * every set with the tag of the session it was logged against. The phone saves a set only into the profile its tag
 * names. Kept apart from watch-bridge.ts so the Exercise screen can stamp today's session without loading the bridge.
 */
export function watchAccountTag(profileId: string): string {
  let h = 0xcbf29ce484222325n
  for (const ch of new TextEncoder().encode(profileId)) { h ^= BigInt(ch); h = (h * 0x100000001b3n) & 0xffffffffffffffffn }
  return h.toString(16).padStart(16, '0')
}
