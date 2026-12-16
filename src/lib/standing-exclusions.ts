// ---------------------------------------------------------------------------
// HIS NEVER-AGAIN BANS, ONE SOURCE EVERY EDIT ROAD READS (P3d, the lead's re-review item B). The settle pass that keeps
// his formats and jump blocks inside his hard stops runs at the end of about twenty edit roads (settle-week.ts), most of
// which never had the bans in hand, so a station banned for good could come back on a swap, an ease-off or a session
// edit. The app records the list here whenever it reads it (App.tsx, from the same memory rows every other ban reader
// compiles), and the pool the formats draw from always includes it. A road that has its own list still passes it; the
// two are joined, never one in place of the other. Nothing here is a profile column: a fresh app open starts it empty
// until the list is read, which is the same moment every other ban reader starts to know it.
// ---------------------------------------------------------------------------
let standing: readonly string[] = []

/** Record the bans as the app now reads them (App.tsx, every render that compiles them). */
export function setStandingExclusions(list: readonly string[]): void {
  standing = [...list]
}

/** The bans as last read. */
export function standingExclusions(): readonly string[] {
  return standing
}

/** A road's own list joined with the standing one. */
export function withStandingExclusions(own: readonly string[] = []): string[] {
  return [...new Set([...own, ...standing])]
}
