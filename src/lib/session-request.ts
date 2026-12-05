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

// THE WHOLE MESSAGE IS THE PLAIN ASK, OR IT IS THE COACH'S (the lead's review, 5 Dec 2026, as timer-request.ts does):
// "end my session, my chest hurts" must reach the coach's red-flag check, and "start my workout, I only have 20 min" its
// shorten offer. Trimmed, case-folded, polite words and emoji taken off the ends, the message must be exactly:
//   [hey|ok] [can you|could you|would you|will you|please|let's|i want to|i'd like to|i'm ready to|time to]
//   (start|begin|kick off | finish|end|complete|wrap up|close) [my|the|today's|this] (workout|session|training [session])
//   [now|today|for today|please|then]...
// Nothing else after it: a second clause, a reason or a number makes it the coach's.
const POLITE = /^(?:(?:please|pls|plz|thanks|thank you|cheers|ta|hey|ok|okay|right|so)[,!.\s]+)+|(?:[,!.\s]+(?:please|pls|plz|thanks|thank you|cheers|ta))+$/g
const LEAD = String.raw`(?:(?:can|could|would|will) you |please |let'?s |i want to |i'd like to |i'm ready to |time to )?`
const WHAT = String.raw` (?:(?:my|the|today'?s|this) )?(?:workout|session|training(?: session)?)`
const TAIL = String.raw`(?: (?:now|today|for today|please|then))*`
const START = new RegExp(String.raw`^${LEAD}(?:start|begin|kick off)${WHAT}${TAIL}$`)
const FINISH = new RegExp(String.raw`^${LEAD}(?:finish|end|complete|wrap up|close)${WHAT}${TAIL}$`)

/** Which of the two this message asks, or null. The whole message must be the ask: anything else is the coach's. */
export function parseSessionRequest(text: string): SessionAsk | null {
  const t = (text ?? '').trim().toLowerCase().replace(/[’]/g, "'").replace(/\p{Extended_Pictographic}|\u{FE0F}/gu, '').trim()
    .replace(POLITE, '').replace(/[.!?]+$/, '').replace(/\s+/g, ' ').trim()
  if (!t) return null
  if (START.test(t)) return 'start'
  if (FINISH.test(t)) return 'finish'
  return null
}

/** The app's sentences, by what today holds. Exported so the chat reads them back and the gate holds them. */
export const SESSION_LINE = {
  start: (focus: string) => `Today's session: ${focus}.`,
  // A PLANNED WALK OR CARDIO DAY IS A SESSION (the lead's review, 5 Dec 2026, dayHasSession): its own Start is on Exercise.
  activity: (focus: string) => `Today's session: ${focus}. Its Start is on Exercise.`,
  running: (focus: string) => `${focus} is already running.`,
  done: "Today's session is already done.",
  none: "There's no session on your plan today. You can start a workout of your own on Exercise.",
  // WHAT HOME SAYS ON A DAY HE HAS ALREADY DECIDED ABOUT (the lead's review: the chat started a session through all of
  // these). The words are Home's card's, and the button opens Exercise, where "Train it anyway" is: it starts nothing.
  paused: "Your plan is paused, so nothing is due today. Resume it from Profile, or ask me to resume it.",
  missed: (focus: string) => `Today is marked missed. ${focus} is still on Exercise if you want it.`,
  restChosen: (focus: string) => `Today is a rest day, your choice. ${focus} is still on Exercise if you want it.`,
  swapped: (activity: string, focus: string) => `Today is swapped for ${activity}. ${focus} stays on the plan if you still want it.`,
  moved: (dayName: string) => `Today's session is moved to ${dayName}.`,
  // THE WEEK IS NOT READ YET, OR ITS READ FAILED (the lead's second review): a missed or rest day would read as due, so
  // the app says it cannot tell and starts nothing. No button.
  unknown: "I can't check today's plan just now, so I haven't started anything. Open Exercise to see it.",
  finish: (done: number, planned: number) => `Finish today's session? ${done} of ${planned} sets logged.`,
  notRunning: "There's no session running to finish.",
} as const

/**
 * Which button a saved line carries, read off its own words: null for a line with none. Each pattern is the WHOLE
 * message, so a coach reply that merely contains one of these sentences carries no button (the lead's review).
 *   start: starts today's session (as Home's Start) and opens Exercise. Only on the day the line was said: the chat
 *          checks the line's date, so yesterday's "Today's session" never starts today's.
 *   open: opens Exercise on the session already running.
 *   exercise: opens Exercise and starts nothing (a decided day, or a session with its own Start there).
 *   finish: opens Exercise's own Finish.
 */
export function sessionButtonFor(content: string): 'start' | 'open' | 'exercise' | 'finish' | null {
  const c = (content ?? '').trim()
  if (/^Today's session: .{1,80}?\. Its Start is on Exercise\.$/.test(c)) return 'exercise'
  if (/^Today's session: .{1,80}\.$/.test(c)) return 'start'
  if (/^[^\n]{1,80} is already running\.$/.test(c) && !/[.!?] /.test(c)) return 'open'
  if (/^Finish today's session\? \d+ of \d+ sets logged\.$/.test(c)) return 'finish'
  if (/^Today is (?:marked missed|a rest day, your choice)\. .{1,80} is still on Exercise if you want it\.$/.test(c)) return 'exercise'
  if (/^Today is swapped for .{1,80}?\. .{1,80} stays on the plan if you still want it\.$/.test(c)) return 'exercise'
  return null
}

/** What today holds, as the chat reads it: the same cell and resolver Home and Exercise read. */
export interface SessionNow {
  status: 'idle' | 'running' | 'finished'
  /** Today's session (lifting or a planned activity), or null. */
  focus: string | null
  /** A planned walk or cardio with no lifts: its Start is Exercise's own. */
  activityOnly?: boolean
  done: number
  planned: number
  /** What he has said about today (one-page.ts, todayStartBlockedBy). */
  blockedBy?: 'swapped' | 'paused' | 'missed' | 'rest_chosen' | null
  swappedFor?: string | null
  /** The due-date pause: its own words (PAUSE_WORDS.dueDateLine), handed in by the caller. */
  dueDatePauseLine?: string | null
  /** Today's session was moved to another day. */
  movedTo?: string | null
  /** The week has not been read from the server this time (loading, or its read failed): nothing is started. */
  unknown?: boolean
}

/** The line for an ask, from what the session is doing now. */
export function sessionLineFor(ask: SessionAsk, now: SessionNow): string {
  if (ask === 'finish') return now.status === 'running' ? SESSION_LINE.finish(now.done, now.planned) : SESSION_LINE.notRunning
  if (now.status === 'finished') return SESSION_LINE.done
  if (now.status === 'running' && now.focus) return SESSION_LINE.running(now.focus)
  if (now.unknown) return SESSION_LINE.unknown
  const focus = now.focus ?? "Today's session"
  switch (now.blockedBy ?? null) {
    case 'paused': return now.dueDatePauseLine || SESSION_LINE.paused
    case 'missed': return SESSION_LINE.missed(focus)
    case 'rest_chosen': return SESSION_LINE.restChosen(focus)
    case 'swapped': return SESSION_LINE.swapped(now.swappedFor || 'something else', focus)
  }
  if (now.movedTo) return SESSION_LINE.moved(now.movedTo)
  if (!now.focus) return SESSION_LINE.none
  return now.activityOnly ? SESSION_LINE.activity(now.focus) : SESSION_LINE.start(now.focus)
}
