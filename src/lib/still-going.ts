// ---------------------------------------------------------------------------
// "STILL GOING?" ON A RECORDING THAT HAS STOPPED MOVING (his ruling 29 Nov 2026, "Ask after 2 hours", from his device
// test W8: a walk had been recording for 10.5 hours, since about 23:30 the night before, with no prompt). Once a
// recording has run 2 hours with no movement, the recording card asks "Still going?" with End and Keep going. NOTHING
// ENDS ON ITS OWN.
//
// Movement (mine): for work on foot, the step count going up (the watch's or the phone's, whichever the card shows);
// for anything else (a bike, a rower) the phone has no movement signal, so the 2 hours run from the start. Keep going
// counts as movement, so the question comes back only after another 2 hours still. Heart rate is NOT movement: a watch
// or strap sends it all night.
//
// End stops the recording at the last movement the phone saw (mine, CSCS: two idle hours are not cardio and would be
// logged as training load), and the card says which time. With no step ever counted it ends at the last Keep going, or
// now when there was none, so a bike ride is never cut short.
//
// Kept on the phone (localStorage) with the recording's start, so closing the app or a night asleep does not reset it.
// ---------------------------------------------------------------------------

export const STILL_GOING_AFTER_MS = 2 * 60 * 60 * 1000

export interface Movement {
  /** The recording this is about (its startedAt). */
  startedAt: string
  /** The step count last seen, or null before any. */
  steps: number | null
  /** When the steps last went up, ms; null when they never have. */
  movedAt: number | null
  /** When he last tapped Keep going, ms; null when never. */
  keptGoingAt: number | null
}

const KEY = 'fitplan_recording_movement'

export function freshMovement(startedAt: string): Movement {
  return { startedAt, steps: null, movedAt: null, keptGoingAt: null }
}

/** A new step count. A count seen for the first time (the card drawn again) is not movement; a rise is. */
export function takeSteps(m: Movement, steps: number | null, now: number): Movement {
  if (steps == null || !Number.isFinite(steps)) return m
  if (m.steps == null) return { ...m, steps }
  if (steps > m.steps) return { ...m, steps, movedAt: now }
  return steps === m.steps ? m : { ...m, steps }
}

/** The last time he was known to be going: a step rise, Keep going, or the start. */
export function lastGoingAt(m: Movement): number {
  return Math.max(Date.parse(m.startedAt) || 0, m.movedAt ?? 0, m.keptGoingAt ?? 0)
}

/** True when the recording should ask "Still going?". */
export function asksStillGoing(m: Movement, now: number): boolean {
  return now - lastGoingAt(m) >= STILL_GOING_AFTER_MS
}

/** Where End stops the recording: the last movement seen, else the last Keep going, else now. */
export function stillGoingEndsAt(m: Movement, now: number): number {
  if (m.movedAt != null) return Math.max(m.movedAt, m.keptGoingAt ?? 0)
  return m.keptGoingAt ?? now
}

export function readMovement(startedAt: string): Movement {
  try {
    const raw = localStorage.getItem(KEY)
    const m = raw ? JSON.parse(raw) as Partial<Movement> : null
    if (m && m.startedAt === startedAt) {
      const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
      return { startedAt, steps: num(m.steps), movedAt: num(m.movedAt), keptGoingAt: num(m.keptGoingAt) }
    }
  } catch { /* a fresh one */ }
  return freshMovement(startedAt)
}

export function writeMovement(m: Movement | null): void {
  try { if (m) localStorage.setItem(KEY, JSON.stringify(m)); else localStorage.removeItem(KEY) } catch { /* the card still asks this time */ }
}
