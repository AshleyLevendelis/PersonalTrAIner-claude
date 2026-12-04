// ---------------------------------------------------------------------------
// "START A 40S TIMER" IS THE APP'S (his live report, 4 Dec 2026, 07:27, mid-session). He typed "Start a 40s timer" and
// the coach replied "Starting a 40-second timer for you now. The stopwatch will run for 40 seconds ..." with a button
// "Start the stopwatch": it started nothing, claimed it had, and offered a stopwatch for a 40-second countdown.
//
// Three readers, zero imports (the coach's server reads replies with the same words):
//   1. parseTimerRequest: a plain ask to start a timer ("start a 40s timer", "set a 2 minute timer", "countdown 90
//      seconds", "rest timer 60s", "start the stopwatch") is answered by the APP before the coach, like "open the plate
//      calculator" (open-request.ts): the countdown starts at that length on Tools, and the chat keeps a line with a
//      button to open it again. A bare "start a timer" opens the timers.
//   2. secondsNamed: the length a sentence names ("40s", "40-second", "2 minutes", "1:30", "a minute").
//   3. timerLineInReply: the app's own line read back after a reload, so its button comes back.
// ---------------------------------------------------------------------------

export type TimerRequest =
  | { kind: 'countdown'; seconds: number }
  | { kind: 'stopwatch' }
  | { kind: 'lap' }
  | { kind: 'open' }

const MIN_S = 5
const MAX_S = 3600

/** The length a piece of text names, in seconds, or null: "40s", "40-second", "90 secs", "2 minutes", "1:30", "a minute and a half". */
export function secondsNamed(text: string | null | undefined): number | null {
  const t = (text ?? '').toLowerCase().replace(/[’]/g, "'")
  let s: number | null = null
  const clock = /\b(\d{1,2}):([0-5]\d)\b/.exec(t)
  const min = /\b(\d{1,2}(?:\.5)?)\s*-?\s*(?:m|mins?|minutes?)\b/.exec(t)
  const sec = /\b(\d{1,4})\s*-?\s*(?:s|secs?|seconds?)\b/.exec(t)
  if (clock) s = Number(clock[1]) * 60 + Number(clock[2])
  else if (min) s = Math.round(Number(min[1]) * 60) + (sec && sec.index > min.index ? Number(sec[1]) : 0)
  else if (sec) s = Number(sec[1])
  else if (/\b(?:a|one) minute and a half\b|\bminute and a half\b/.test(t)) s = 90
  else if (/\bhalf a minute\b/.test(t)) s = 30
  else if (/\b(?:a|one) minute\b/.test(t)) s = 60
  return s != null && s >= MIN_S && s <= MAX_S ? s : null
}

// The ask, at the start (after a "can you" or "please"), or the timer named first ("countdown 90 seconds", "rest timer 60s").
const ASK = /^(?:(?:hey|ok|okay)[,!]?\s+)?(?:(?:can|could|would|will) you\s+|please\s+|can i\s+|let me\s+|i want to\s+|i'd like to\s+)?(?:start|set|run|begin|kick off|put on|give me|get me|time me|do)\b/
const TIMER_FIRST = /^(?:a\s+)?(?:[\d:.]+\s*-?\s*(?:s|secs?|seconds?|m|mins?|minutes?)?\s+)?(?:rest\s+)?(?:timer|countdown|count down|stopwatch|stop watch|lap timer)\b/

/** A plain ask to start a timer, or null. Only a short ask: "how long should my rest be?" is the coach's. */
export function parseTimerRequest(text: string): TimerRequest | null {
  // "Can you start a 40s timer?" is an ask; a question ABOUT timers ("how long should my rest timer be?") never starts with
  // the ask's verb, so it is the coach's.
  const t = (text ?? '').trim().toLowerCase().replace(/[’]/g, "'").replace(/[.!?]+$/, '')
  if (!t || t.length > 60) return null
  if (!ASK.test(t) && !TIMER_FIRST.test(t)) return null
  if (/\blap[- ]?timer\b/.test(t)) return { kind: 'lap' }
  if (/\bstop ?watch\b/.test(t)) return { kind: 'stopwatch' }
  if (!/\b(?:timer|countdown|count down)\b/.test(t) && !/^time me\b/.test(t)) return null
  const seconds = secondsNamed(t)
  if (seconds != null) return { kind: 'countdown', seconds }
  return /^time me\b/.test(t) ? { kind: 'stopwatch' } : { kind: 'open' }
}

/** "40s", "1 min 30s", "2 min": how a length is said on the line and the buttons. */
export function lengthLabel(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  if (m === 0) return `${s}s`
  return s === 0 ? `${m} min` : `${m} min ${s}s`
}

/** The app's own line when it starts a timer from the chat. */
export function timerStartedLine(req: TimerRequest): string {
  if (req.kind === 'countdown') return `Started a ${lengthLabel(req.seconds)} countdown.`
  if (req.kind === 'stopwatch') return 'Started the stopwatch.'
  if (req.kind === 'lap') return 'Started the lap timer.'
  return 'Opened the timers.'
}

/** A round is running: a countdown would wipe it, so the line says so and its button opens the round. */
export const ROUND_RUNNING_LINE = 'A round is already running, so I left it going. Opened the timers.'

/** The line read back (after a reload), so its "Open the timer" button comes back with it. */
export function timerLineInReply(content: string): boolean {
  return /^(?:Started a (?:\d+ min(?: \d+s)?|\d+s) countdown|Started the stopwatch|Started the lap timer|Opened the timers|A round is already running, so I left it going\. Opened the timers)\.$/.test((content ?? '').trim())
}
