// ---------------------------------------------------------------------------
// A TIMER THE COACH SAYS IT STARTED, WHEN NOTHING STARTED (AI testers, 5 Dec 2026, Builder E13). The app starts timers,
// never the coach (his live report, 4 Dec 2026); plan-claim.ts already refuses "starting that now". These slipped past:
//   "Starting a 90-second rest timer for you now."  "Rest timer set for 90 seconds."  "90 seconds on the clock."
//   "Starting a 90-second countdown for your rest."  "Got it — 40 seconds on the clock for your side plank."
// THE BUTTON IS THE APP'S, from the coach's own words (his 16 Nov 2026 rule): a sentence naming "a 90-second countdown"
// gets the app's Start button under it (timer-engine.ts parseTimerSuggestion). So the claim is sent back once to be said
// as what to time; the last resort REPLACES the claim with "A 90-second countdown." when it carries a length (so the
// button is drawn), and drops it when it does not. Zero imports.
// ---------------------------------------------------------------------------

const CLAIM = new RegExp(
  [
    // "Starting a 90-second rest timer for you now", "I've set a countdown": the coach as the one who started it. A bare
    // "Set a 60-second timer between sets" is advice to HIM and is left alone.
    String.raw`^\s*(?:(?:ok(?:ay)?|got it|sure|done|right)[,!.:\s—–-]*)?(?:(?:i'?m|i am)\s+(?:starting|setting|running|kicking off)|(?:i'?ve|i have)\s+(?:started|set)|starting|started|kicking off)\s+(?:a|an|the|your|you a|you an)\s+(?:[\w-]+\s+){0,3}?(?:timer|countdown|clock|stopwatch|lap timer|round timer)\b`,
    // "Rest timer set for 90 seconds", "your countdown's running".
    String.raw`\b(?:timer|countdown|stopwatch|clock)\s+(?:(?:is|'s)\s+(?:now\s+)?(?:set|started|running|going|ticking|on)|set for|started)\b`,
    // "90 seconds on the clock".
    String.raw`\b(?:seconds?|secs?|minutes?|mins?)\s+(?:is\s+|are\s+)?(?:now\s+)?on the clock\b`,
    String.raw`\b(?:the\s+)?(?:timer|countdown|clock)\s+starts\s+now\b`,
  ].join('|'),
  'i',
)

function sentences(text: string): string[] {
  return (text ?? '').split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean)
}

/** The first sentence saying a timer was started or set, or null. A question is never a claim. */
export function timerClaim(reply: string): string | null {
  for (const s of sentences(reply.replace(/[’]/g, "'"))) {
    if (s.endsWith('?')) continue
    if (CLAIM.test(s)) return s
  }
  return null
}

/** The length the claim carries, as the words the app's button reads ("a 90-second countdown"), or null. */
export function countdownWords(sentence: string): string | null {
  const m = /\b(\d{1,4})\s*-?\s*(seconds?|secs?|s|minutes?|mins?)\b/i.exec(sentence)
  if (!m) return null
  const n = Number(m[1])
  const unit = /^m/i.test(m[2]) ? 'minute' : 'second'
  if (!(n > 0)) return null
  return `a ${n}-${unit} countdown`
}

export const TIMER_CLAIM_NUDGE = (sentence: string) =>
  `(System: your reply said "${sentence.slice(0, 200)}", but you cannot start a timer and nothing was started. Reply again: say exactly what to time in plain words ("a 90-second countdown", or "3 rounds, 2 minutes on, 1 minute off"), and the app puts its Start button under your reply. Never say you are starting, have started or have set a timer, that it is on the clock or running, and never promise a button.)`

/** The last resort: each claim becomes the words the app's button reads, or goes. */
export function timerClaimFloor(reply: string): string {
  const out: string[] = []
  for (const s of sentences(reply.replace(/[’]/g, "'"))) {
    if (s.endsWith('?') || !CLAIM.test(s)) { out.push(s); continue }
    const words = countdownWords(s)
    if (words) out.push(`${words[0].toUpperCase()}${words.slice(1)}.`)
  }
  const kept = out.join(' ').trim()
  return kept || 'How long do you want to time?'
}
