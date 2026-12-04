// ---------------------------------------------------------------------------
// START OR FINISH TODAY'S SESSION FROM THE CHAT, THE SCREEN HALF (tidy-up item 13, his ruling 4 Dec 2026, "Build as
// recommended"). A plain "start my workout" or "finish my session" is answered by the APP before the coach, the way
// "open my program" is (open-request.ts): one line in the app's words and a button.
//   - Start it: starts the session and opens Exercise, exactly as Home's Start does.
//   - Finish session: opens Exercise and asks its OWN Finish (the "sets left?" question when some remain, then the
//     summary and its 1-10). The chat never finishes a session silently.
// The coach's half (understanding a looser ask, its own words) is Builder E8's, in chat-gemini; these sentences are
// the app's and are read back from a saved line, so the button survives a reload with nothing new stored.
// ---------------------------------------------------------------------------

export type SessionAsk = 'start' | 'finish'

const LEAD = /^(?:(?:hey|ok|okay)[,!]?\s+)?(?:(?:can|could|would|will) you\s+|please\s+|let'?s\s+|i want to\s+|i'd like to\s+|i'm ready to\s+|time to\s+)?/
const WHAT = /\s+(?:my|the|today'?s|this)?\s*(?:workout|session|training(?:\s+session)?)\b/
const START = new RegExp(LEAD.source + /(?:start|begin|kick off)/.source + WHAT.source)
const FINISH = new RegExp(LEAD.source + /(?:finish|end|complete|wrap up|close)/.source + WHAT.source)

/** Which of the two this message asks, or null. A short, plain ask only: anything else is the coach's. */
export function parseSessionRequest(text: string): SessionAsk | null {
  const t = (text ?? '').trim().toLowerCase().replace(/[’]/g, "'").replace(/[.!?]+$/, '')
  if (!t || t.length > 60) return null
  // "how do I finish my session strong?", "should I start my workout with cardio?": questions are the coach's.
  if (/\b(how|why|what|when|should|which)\b/.test(t)) return null
  if (START.test(t)) return 'start'
  if (FINISH.test(t)) return 'finish'
  return null
}

/** The app's sentences, by what today holds. Exported so the chat reads them back and the gate holds them. */
export const SESSION_LINE = {
  start: (focus: string) => `Today's session: ${focus}.`,
  running: (focus: string) => `${focus} is already running.`,
  done: "Today's session is already done.",
  none: "There's no session on your plan today. You can start a workout of your own on Exercise.",
  finish: (done: number, planned: number) => `Finish today's session? ${done} of ${planned} sets logged.`,
  notRunning: "There's no session running to finish.",
} as const

/** Which button a saved line carries, read off its own words: null for a line with none. */
export function sessionButtonFor(content: string): 'start' | 'open' | 'finish' | null {
  if (/^Today's session: .+\.$/.test(content)) return 'start'
  if (/ is already running\.$/.test(content)) return 'open'
  if (/^Finish today's session\? \d+ of \d+ sets logged\.$/.test(content)) return 'finish'
  return null
}

/** The line for an ask, from what the session is doing now. */
export function sessionLineFor(ask: SessionAsk, now: { status: 'idle' | 'running' | 'finished'; focus: string | null; done: number; planned: number }): string {
  if (ask === 'start') {
    if (now.status === 'finished') return SESSION_LINE.done
    if (!now.focus) return SESSION_LINE.none
    return now.status === 'running' ? SESSION_LINE.running(now.focus) : SESSION_LINE.start(now.focus)
  }
  return now.status === 'running' ? SESSION_LINE.finish(now.done, now.planned) : SESSION_LINE.notRunning
}

// --- The finish channel: kept until Exercise takes it (the tab may not be mounted yet), read once.
let finishAsked = false
const listeners = new Set<() => void>()
export function requestSessionFinish(): void { finishAsked = true; for (const l of listeners) l() }
export function takeSessionFinishRequest(): boolean { const v = finishAsked; finishAsked = false; return v }
export function onSessionFinishRequest(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn) } }
