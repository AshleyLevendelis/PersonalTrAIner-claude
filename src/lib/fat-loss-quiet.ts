// ---------------------------------------------------------------------------
// THE FAT-LOSS QUIET (the review of 11 Dec 2026, the lead's CSCS ruling). A coach turn in the health or eating-very-
// little band (chat-gemini/fat-loss-silence.ts) silences the fat-loss tree for 48 HOURS on both surfaces: no trend
// facts to the coach, no card, no offer on Nutrition. The server marks the turn; this phone keeps the 48 hours and sends
// `fat_loss_quiet` with each turn while it runs. KEPT ON THIS PHONE ONLY, like the red flag's quiet (red-flag.ts):
// another phone does not know until a turn there is silenced too. Named in BACKLOG, not built.
//
// Every change to either quiet is announced (QUIET_CHANGED), so App re-reads the trend at once rather than on the next
// unrelated render. Zero imports, so a gate can call it.
// ---------------------------------------------------------------------------

const QUIET_HOURS = 48

/** The event App listens for: a quiet started (red flag or fat loss). */
export const QUIET_CHANGED = 'fitness-quiet-changed'

const storeKey = (profileId: string) => `fat_loss_quiet_${profileId}`

/** When this phone's fat-loss quiet ends (epoch ms), or null. Never throws: storage can be blocked. */
export function readFatLossQuiet(profileId: string | undefined): number | null {
  if (!profileId) return null
  try {
    const v = Number(localStorage.getItem(storeKey(profileId)))
    return Number.isFinite(v) && v > 0 ? v : null
  } catch { return null }
}

/** Is the fat-loss quiet running at this moment? */
export function fatLossQuietNow(profileId: string | undefined, nowMs: number): boolean {
  const until = readFatLossQuiet(profileId)
  return until != null && nowMs < until
}

/** Start (or restart) the 48 hours from now, and say so. */
export function startFatLossQuiet(profileId: string, nowMs: number): number {
  const until = nowMs + QUIET_HOURS * 3600_000
  try { localStorage.setItem(storeKey(profileId), String(until)) } catch { /* the server still silences this turn */ }
  announceQuietChanged()
  return until
}

/** Tell App a quiet changed, so the trend is read again now. */
export function announceQuietChanged(): void {
  try { window.dispatchEvent(new Event(QUIET_CHANGED)) } catch { /* no window (a gate) */ }
}
