// ---------------------------------------------------------------------------
// A TIMER'S LENGTH, AND A COACH SENTENCE OFFERING ONE (split out of timer-request.ts, 4 Dec 2026, Builder E8): the timer
// engine is on the first load and needs only countdownOffered, so it no longer downloads the chat's whole timer-ask reader
// (test:bundle, first paint).
// ---------------------------------------------------------------------------

const MIN_S = 5
const MAX_S = 3600

/**
 * A LENGTH, in seconds: "40s", "40 sec", "40-second", "90 seconds", "2 min", "2 minutes", "1.5 minute" (90), "1 minute 30"
 * (90), "1:30" (90). "m" alone is never minutes (a metre, a mark); a clock time is not a length (the reply reader skips a
 * sentence with "at", am/pm or "tonight"). Null when none, or outside 5 seconds to an hour.
 */
export const LENGTH = String.raw`(?:(\d{1,2}):([0-5]\d)|(\d{1,2}(?:\.\d+)?)\s*-?\s*(?:minutes?|mins?)(?:\s+(?:and\s+)?(\d{1,2})(?:\s*-?\s*(?:seconds?|secs?|s))?)?|(\d{1,4})\s*-?\s*(?:seconds?|secs?|s))`
export function secondsOf(m: RegExpExecArray, at: number): number | null {
  let s: number | null = null
  if (m[at] != null) s = Number(m[at]) * 60 + Number(m[at + 1])
  else if (m[at + 2] != null) s = Math.round(Number(m[at + 2]) * 60) + (m[at + 3] != null ? Number(m[at + 3]) : 0)
  else if (m[at + 4] != null) s = Number(m[at + 4])
  return s != null && s >= MIN_S && s <= MAX_S ? s : null
}

/** A countdown a coach sentence offers: the length ATTACHED to the timer ("a 40-second timer", "a countdown of 90 seconds"). */
const ATTACHED = new RegExp(String.raw`\b${LENGTH}\s*-?\s*(?:rest\s+)?(?:timer|countdown)\b|\b(?:timer|countdown)\s+(?:of|for)\s+${LENGTH}`, 'i')
export function countdownOffered(sentence: string): number | null {
  const m = ATTACHED.exec(sentence)
  if (!m) return null
  return secondsOf(m, m[1] != null || m[3] != null || m[5] != null ? 1 : 6)
}
