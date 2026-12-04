// ---------------------------------------------------------------------------
// THE COACH TEXTS; IT DOES NOT FORMAT. The last step every reply takes before
// it leaves this function.
//
// Ashley, 24 Sep 2026: "I want it to feel like a text conversation with a
// coach", and from three options, "short steps" — up to three numbered lines
// for a how-to, one line per thing when several were asked, no headers, no
// bold. The prompt says so (§1 VOICE). The first exam run after it said so
// (25 Sep 2026) shows the model ignoring the formatting half anyway: "###
// Setup & Stance" headers and "**Set your stance**:" bold on a three-step
// answer, and a bold dish name over a bulleted ingredient list.
//
// So the part that CAN be enforced in code is enforced here, and only that
// part — the same split as her cardio ruling: code holds what a rule can see
// (a header, a bold marker), the exam grades what only judgement can (whether
// a question matters, whether an answer is one line per thing).
//
// DELIBERATELY NARROW. It removes markup: a header becomes its own plain line,
// **bold** becomes the words inside it. Numbered and dash lines stay — both
// are allowed shapes. Links, and the app's own tags ([QUICK_REPLIES: …],
// [BREAK], [ACTION: …]), are untouched: the client reads those, and a
// formatter that ate one would break a button.
//
// SINCE 19 NOV 2026 IT ALSO TAKES OUT THE TICS (stock-phrases.ts, on his "improve
// the chat ... the tone it uses, the questions it asks"): an internal name said
// to him, a tag the app does not read, an emoji on advice, a closed list of
// stock openers and closers, and his name said again and again. Still only
// what a rule can see; whether a specific question earns its place stays the
// exam's to judge.
// ---------------------------------------------------------------------------
import { readLiftDoses } from '../_shared/dose-claim.ts'
import { withoutTics, type TicContext } from './stock-phrases.ts'
import { withoutRepeatFeelingQuestion } from '../_shared/feeling-asked.ts'
import { readFeelingAsked } from './feeling-asked-line.ts'
import { withoutTimerClaims } from './timer-claims.ts'
import { mustNotRewrite } from './voice-pass.ts'

/** A markdown header line — "# X" to "###### X" — becomes "X". */
const HEADER = /^[ \t]{0,3}#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/gm
/** Paired bold markers on one line: **x** and __x__. Single * is left alone. */
const BOLD_STARS = /\*\*(?=\S)([^*\n]+?)(?<=\S)\*\*/g
const BOLD_UNDERSCORES = /(^|[^\w])__(?=\S)([^_\n]+?)(?<=\S)__(?=[^\w]|$)/g

/**
 * THE APP'S OWN NOTES ON A TURN, NEVER SAID TO HIM (his device test, 29 Nov 2026, B3: a reply to a quoted message began
 * "[↩ their new message replies to this one]"). The history the coach reads carries three kinds, written by the app:
 * the reply marker (chat-reply.ts), when a turn was said ("[said on Saturday evening, 6:10 PM]", stampTurnTime) and how
 * an offer ended ("[OPEN: …]" / "[CLOSED: …]", stampTurnOutcome). The prompt asks the model not to repeat them; this
 * makes sure, wherever one lands in the reply. Only these shapes: a bracket the app's buttons read ([QUICK_REPLIES: …])
 * is a different word and is left alone.
 */
const APP_NOTES = /[ \t]*\[(?:↩[^\]\n]*|said (?:on|earlier)[^\]\n]*|(?:OPEN|CLOSED): [^\]\n]*)\][ \t]*/g

export function withoutAppNotes(text: string): string {
  // A reply with no note is returned exactly as written (the lead's review, NICE): the tidying is only for the gap a
  // note leaves, never a rewrite of every reply's spacing.
  APP_NOTES.lastIndex = 0
  if (!APP_NOTES.test(text)) return text
  APP_NOTES.lastIndex = 0
  return text.replace(APP_NOTES, ' ').replace(/^ +/gm, '').replace(/ {2,}/g, ' ').replace(/ +$/gm, '')
}

export function textLikeACoach(text: string, ctx: TicContext = {}): string {
  if (!text) return text
  const plain = withoutAppNotes(text)
    .replace(HEADER, '$1')
    .replace(BOLD_STARS, '$1')
    .replace(BOLD_UNDERSCORES, '$1$2')
    .replace(/\n{3,}/g, '\n\n')
  // ONE CHECK-IN A DAY (his live report, 4 Dec 2026): a second "how are you feeling?" today, when he did not raise it,
  // goes, and its buttons with it.
  // NO TIMER STARTED BY THE COACH (his live report, 4 Dec 2026): it has no timer tool; the app starts timers.
  const out = withoutTimerClaims(withoutTics(plain, ctx))
  // ONE READINESS CHECK-IN A DAY (his live report, 4 Dec 2026), NEVER IN A CONVERSATION ABOUT PAIN OR A SYMPTOM (the
  // lead's review): not when this reply, his message or his last two, or the coach's last few turns are safety wording
  // (voice-pass's own reading), so a triage question or a check-in after a referral is never touched.
  if (!ctx.feelingAskedToday) return out
  const safety = mustNotRewrite(out, ctx.userMessage ?? '')
    || (ctx.recentUser ?? []).some(u => mustNotRewrite('', u))
    || (ctx.recentCoach ?? []).some(c => mustNotRewrite(c, ''))
  if (safety) return out
  const fixed = withoutRepeatFeelingQuestion(out, true, ctx.userMessage)
  if (fixed !== out) console.log('feeling-repeat removed=1')
  return fixed
}

/** What the door needs to know about the conversation, read off the request the client sent. */
export function ticContextOf(request: unknown): TicContext {
  const r = (request && typeof request === 'object' ? request : {}) as { context?: { display_name?: unknown; lift_doses?: unknown; held_lifts?: unknown; feeling_asked_today?: unknown }; history?: unknown; message?: unknown }
  const name = typeof r.context?.display_name === 'string' ? r.context.display_name : null
  const recentCoach = Array.isArray(r.history)
    ? r.history
        .filter((t: { role?: unknown; content?: unknown }) => t && t.role === 'assistant' && typeof t.content === 'string')
        .slice(-3)
        .map((t: { content: string }) => t.content)
    : []
  const recentUser = Array.isArray(r.history)
    ? r.history
        .filter((t: { role?: unknown; content?: unknown }) => t && t.role === 'user' && typeof t.content === 'string')
        .slice(-2)
        .map((t: { content: string }) => t.content)
    : []
  const held = r.context && r.context.held_lifts
  const heldLifts = Array.isArray(held) ? held.filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, 10) : []
  return { name, recentCoach, userMessage: typeof r.message === 'string' ? r.message : null, liftDoses: readLiftDoses(r.context?.lift_doses), recentUser, heldLifts, feelingAskedToday: !!readFeelingAsked(r.context?.feeling_asked_today) }
}

/**
 * The response the handler built, with its `reply` passed through
 * textLikeACoach. Anything that is not a JSON body with a string reply goes
 * back exactly as it came — an error, a card with no words, a preflight.
 */
export async function cleanCoachResponse(res: Response, ctx: TicContext = {}): Promise<Response> {
  const type = res.headers.get('Content-Type') ?? ''
  if (!type.includes('application/json')) return res
  const raw = await res.clone().text()
  let body: unknown
  try { body = JSON.parse(raw) } catch { return res }
  if (!body || typeof body !== 'object' || typeof (body as { reply?: unknown }).reply !== 'string') return res
  const reply = (body as { reply: string }).reply
  const cleaned = textLikeACoach(reply, ctx)
  if (cleaned === reply) return res
  return new Response(JSON.stringify({ ...(body as Record<string, unknown>), reply: cleaned }), {
    status: res.status,
    headers: res.headers,
  })
}
