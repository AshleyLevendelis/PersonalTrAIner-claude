// ---------------------------------------------------------------------------
// THE ASKS THE APP ANSWERS ITSELF, BEFORE THE COACH IS ASKED: ONE LIST (the lead, 5 Dec 2026). The chat answered three
// kinds of plain ask on its own ("start a 40s timer", "start my workout" / "finish my session", "open the plate
// calculator"), each read by its own parser in its own branch, and the coach exam knew only two of them: an exam case
// saying "start my workout" tested a coach reply he never sees. Both now ask this one function, in the chat's order.
//
// Not here, by design: "Just remember it" (MEAL_LIKE_OFFER.justRemember), which answers the app's own offer and is never
// a thing he types unprompted, and a yes or no to an open offer (classifyConfirmationReply), which taps that card.
// ---------------------------------------------------------------------------
import { parseTimerRequest, type TimerRequest } from './timer-request'
import { parseSessionRequest, type SessionAsk } from './session-request'
import { parseOpenRequest, type OpenTarget } from './open-request'

export type AppAnsweredAsk =
  | { kind: 'timer'; timer: TimerRequest }
  | { kind: 'session'; session: SessionAsk }
  | { kind: 'open'; open: { target: OpenTarget; kg: number | null } }

/** The kinds, in the order the chat tries them. */
export const APP_ANSWERED_KINDS = ['timer', 'session', 'open'] as const

/**
 * The ask this message is, when the app answers it itself; null when it is the coach's. `isReply`: the message quotes
 * one of the chat's messages, so "finish my session" is about that message and the coach's (the lead's review, nit 14).
 */
export function appAnsweredAsk(text: string, opts: { isReply?: boolean } = {}): AppAnsweredAsk | null {
  const timer = parseTimerRequest(text)
  if (timer) return { kind: 'timer', timer }
  const session = opts.isReply ? null : parseSessionRequest(text)
  if (session) return { kind: 'session', session }
  const open = parseOpenRequest(text)
  if (open) return { kind: 'open', open }
  return null
}
