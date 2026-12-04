// ---------------------------------------------------------------------------
// "STARTING A 40-SECOND TIMER FOR YOU NOW" WITH NOTHING BEHIND IT (his live report, 4 Dec 2026, 07:27). The coach has
// no timer tool: the APP starts timers, from a plain ask before the coach sees it (src/lib/timer-request.ts) or from
// the button it draws under a reply that names one. So a sentence in which the coach says it is starting, has started
// or will run a timer is untrue on its face, the future-tense twin of plan-promise.ts for a thing no tool does.
//
// At the reply's exit door, deterministically (no second model call): the first such sentence that names a length
// becomes "A 40s countdown is one tap below." (which the chat's reader turns into "Start a 40s countdown"); any other
// such sentence goes. Nothing else in the reply is touched. An instruction to HIM ("start a 40s timer between sets")
// is not a claim and stays.
// ---------------------------------------------------------------------------

const TIMER = String.raw`(?:timer|stop ?watch|countdown|count-down|clock)`
const CLAIMS: RegExp[] = [
  // "I'm starting a timer", "I'll set the countdown", "I've started your stopwatch", "let me start a timer".
  new RegExp(String.raw`\b(?:i'?m|i am|i'?ll|i will|i'?ve|i have|let me|we'?re|we'?ll)\s+(?:just\s+|now\s+|going to\s+|go ahead and\s+)*(?:start|starting|started|set|setting|kick(?:ing|ed)? off|run|running|turn(?:ing|ed)? on|fire up|firing up)\b[^.!?\n]*\b${TIMER}\b`, 'i'),
  // "Starting a 40-second timer for you now." (the participle opening the sentence: a report of what it is doing).
  new RegExp(String.raw`^(?:ok(?:ay)?[,!]?\s+|sure[,!]?\s+|done[,!]?\s+)?(?:starting|setting|kicking off|running|firing up)\s+(?:a|an|the|your|that)\b[^.!?\n]*\b${TIMER}\b`, 'i'),
  // "Your timer is running", "the countdown has started", "timer's set".
  new RegExp(String.raw`\b${TIMER}(?:'s|\s+is|\s+has(?:\s+been)?)\s+(?:now\s+)?(?:started|running|set|going|on)\b`, 'i'),
  // "The stopwatch will run for 40 seconds", "your timer will beep".
  new RegExp(String.raw`\b(?:the|your|this|that)\s+${TIMER}\s+will\s+(?:run|start|go|count|beep|buzz|ring|stop)\b`, 'i'),
]

/** The sentence claiming the coach started a timer, or null. A question is never a claim. */
export function timerClaimIn(sentence: string): boolean {
  const s = sentence.trim()
  if (!s || /\?$/.test(s)) return false
  return CLAIMS.some(re => re.test(s))
}

/** A length a sentence names ("40-second", "40s", "2 minutes", "1:30"), as the chat's line says it, or null. */
function lengthIn(sentence: string): string | null {
  const t = sentence.toLowerCase()
  const clock = /\b(\d{1,2}):([0-5]\d)\b/.exec(t)
  const min = /\b(\d{1,2})\s*-?\s*(?:m|mins?|minutes?)\b/.exec(t)
  const sec = /\b(\d{1,4})\s*-?\s*(?:s|secs?|seconds?)\b/.exec(t)
  let s: number | null = null
  if (clock) s = Number(clock[1]) * 60 + Number(clock[2])
  else if (min) s = Number(min[1]) * 60 + (sec && sec.index > min.index ? Number(sec[1]) : 0)
  else if (sec) s = Number(sec[1])
  if (s == null || s < 5 || s > 3600) return null
  const m = Math.floor(s / 60)
  const r = s % 60
  return m === 0 ? `${r}s` : r === 0 ? `${m} min` : `${m} min ${r}s`
}

const TAG = /\[(?:QUICK_REPLIES|ACTION|LESSON|BREAK):?[^\]]*\]/gi
export const TIMER_CLAIM_FLOOR = 'The app starts timers itself: say "start a 40s timer" (any length) and it will.'

/** The reply with every timer claim taken out, the first one with a length kept as the app's one-tap line. */
export function withoutTimerClaims(reply: string): string {
  if (!reply) return reply
  let replaced = false
  let changed = false
  const lines = reply.split('\n').map(line => {
    if (/^\s*\[(?:QUICK_REPLIES|ACTION|LESSON)/i.test(line)) return line
    const parts = line.split(/(?<=[.!?])\s+/)
    return parts.map(p => {
      if (!timerClaimIn(p.replace(TAG, ''))) return p
      changed = true
      const len = replaced ? null : lengthIn(p)
      if (len) { replaced = true; return `A ${len} countdown is one tap below.` }
      return ''
    }).filter(Boolean).join(' ')
  })
  if (!changed) return reply
  const out = lines.join('\n').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim()
  return out.replace(TAG, '').trim().length === 0 ? TIMER_CLAIM_FLOOR : out
}
