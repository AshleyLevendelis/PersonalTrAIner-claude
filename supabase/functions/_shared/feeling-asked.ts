// ---------------------------------------------------------------------------
// ALREADY ASKED TODAY (his live report, 4 Dec 2026). At 5:49 the app's hello asked "Feeling good for it?"; at 6:34 he
// asked "What should I focus on today to get the most out of my workout?" and the reply ended "How's your energy
// feeling heading into this session?" with Feeling good / A bit tired / Short on time under it. The same question
// twice in an hour reads as a form, not a coach.
//
// THE RULE: once the coach or the app's hello has asked how he is for TODAY'S SESSION, that generic readiness check-in
// is not asked again that day unless he raises how he feels. The client works out whether it was asked
// (feelingAskedToday) and tells the coach; the reply's one exit door takes a repeat out (withoutRepeatFeelingQuestion),
// and only ever a generic readiness check-in: never a question about a body part, never one carrying buttons of its
// own, and (gated in text-like-a-coach.ts) never in a conversation about pain, an injury or a symptom.
//
// ZERO IMPORTS: src/lib/feeling-asked.ts is a byte-identical copy (test:coach-hello-dec4 §4 holds them equal), so the
// screen and the coach's server read one rule.
// ---------------------------------------------------------------------------

/**
 * A GENERIC READINESS CHECK-IN: how he is for today or the session, his energy, whether he is up for it. Never a
 * question about a body part ("how's the shoulder feeling?", "how's your back?"): that is a follow-up, not a check-in.
 */
const READINESS_ASKS: readonly RegExp[] = [
  /\bfeeling good for it\b/i,
  /\bready for (?:it|today|this|the session|today's session)\b/i,
  /\bup for (?:it|today|the session|this)\b/i,
  /\bhow(?:'s| is| are|'re)? you feeling\b/i,
  /\bhow do you feel (?:today|this morning|about (?:today|the session|it))\b/i,
  /\bhow(?:'s| is| are)? (?:your )?energy\b/i,
  /\benergy (?:feeling|levels?|like)\b/i,
  // "How are the rest of your pulling sets feeling this morning?" (his live report, 07:27, mid-session): the session.
  /\bhow (?:are|is|'s) (?:the |your |those |these )?(?:rest of (?:the |your )?)?(?:[\w-]+ ){0,2}(?:sets|session|workout|training)\b[^?]*\bfeeling\b/i,
]

/** True when this one sentence is a generic readiness check-in (a question, nothing else). */
export function isFeelingQuestion(sentence: string): boolean {
  const s = sentence.trim()
  if (!/\?\s*$/.test(s)) return false
  return READINESS_ASKS.some(p => p.test(s))
}

/** Every readiness check-in in a message, in its own words. */
export function feelingQuestionsIn(text: string): string[] {
  return splitSentences(text.replace(QUICK_TAG, ' ')).filter(isFeelingQuestion)
}

/** HE raised how he feels: then the coach may ask about it. */
const RAISES_FEELING = /\b(?:tired|exhausted|knackered|shattered|drained|fatigued|wiped|wrecked|energy|energised|sleep|slept|sleepy|sore|aching|achy|stiff|ill|sick|unwell|poorly|stressed|run down|rough|feel|feeling|felt|motivation|motivated|hungover)\b/i
export function raisesFeeling(text: string | null | undefined): boolean {
  return !!text && RAISES_FEELING.test(text)
}

/** The answers the hello offers (his ruling 4 Dec 2026, "Four, balanced"). Its "Feeling good" is a yes, not a question. */
export const READY_ANSWERS: readonly string[] = ['Feeling good', 'A bit tired', 'Something hurts', "Can't today"]

/** An answer to a readiness check-in: one of the four, or a few words of how he feels ("good", "bit tired", "knackered"). */
const SHORT_FEELING = /^(?:feeling\s+)?(?:(?:pretty|really|very|quite|a bit|a little|bit|not|not too|super)\s+)?(?:good|great|fine|ok|okay|alright|strong|fresh|ready|tired|knackered|shattered|rough|meh|sore|average|bad|awful)\b[\s\w,!.]{0,20}$/i
function answersCheckIn(text: string): boolean {
  const t = text.trim()
  return READY_ANSWERS.includes(t) || SHORT_FEELING.test(t)
}

export interface FeelingAsked {
  /** When it was asked (an ISO instant). */
  at: string
  /** The question, in the words he saw. */
  question: string
  /** His answer, only when his next message answers it (one of the four, or a few words of how he feels). */
  answer: string | null
}

/** A red-flag check-in ("how are you feeling today? Did you manage to get it looked at?") is not a readiness check. */
const RED_FLAG_CHECKIN = 'red_flag_checkin'

/**
 * WAS HE ASKED, TODAY, HOW HE IS FOR THE SESSION? The first coach message of `today` (by `localDateOf`) that asked, from
 * the coach or the app's hello; a hello carrying the ready answers counts even when its words were rewritten. Never the
 * red-flag check-in. Null when not asked.
 */
export function feelingAskedToday(
  messages: readonly { role: string; content: string; created_at?: string; quickReplies?: string[]; reminder?: { moment?: string } | null }[],
  today: string,
  localDateOf: (iso: string) => string,
): FeelingAsked | null {
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i]
    if (m.role !== 'assistant' || !m.created_at || localDateOf(m.created_at) !== today) continue
    if (m.reminder?.moment === RED_FLAG_CHECKIN) continue
    const asked = feelingQuestionsIn(m.content || '')
    const offersReady = (m.quickReplies ?? []).includes(READY_ANSWERS[0])
    if (asked.length === 0 && !offersReady) continue
    const next = messages[i + 1]
    const answered = next && next.role === 'user' && (!next.created_at || localDateOf(next.created_at) === today) && answersCheckIn(next.content)
    return { at: m.created_at, question: asked[0] ?? 'Feeling good for it?', answer: answered ? next.content.slice(0, 120) : null }
  }
  return null
}

const QUICK_TAG = /\[QUICK_REPLIES:\s*[^\]]*\]/gi
/** An option that answers a readiness check-in. A button that does anything else means the question is not generic. */
const READY_OPTION = /^(?:feeling\s+\w+(?: today)?|(?:a bit |bit |pretty |really )?(?:tired|good|great|fresh|ready|knackered)(?: today)?|short on time(?: today)?|something hurts(?: today)?|can't (?:today|train today)|good to go|not great|all good)$/i
const optionsOf = (tag: string) => tag.replace(/^\[QUICK_REPLIES:\s*/i, '').replace(/\]$/, '').split('|').map(o => o.trim().replace(/^"|"$/g, '')).filter(Boolean)
const onlyReadyOptions = (tag: string) => optionsOf(tag).every(o => READY_OPTION.test(o))

function splitSentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean)
}

/**
 * THE CODE HALF: a reply that repeats the readiness check-in, on a day it was already asked and in a turn where he did
 * not raise how he feels, loses that question and its own ready-answer buttons. Never when the reply carries a button
 * that is not a ready answer (the question then belongs to something else). Nothing else is touched; a reply that is
 * nothing but the question is returned as written. The caller gates it off any conversation about pain or a symptom.
 */
export function withoutRepeatFeelingQuestion(reply: string, alreadyAsked: boolean, userMessage: string | null | undefined): string {
  if (!reply || !alreadyAsked || raisesFeeling(userMessage)) return reply
  const tags = reply.match(QUICK_TAG) ?? []
  if (tags.some(t => !onlyReadyOptions(t))) return reply
  const lines = reply.split('\n')
  let removed = 0
  const kept = lines.map(line => {
    if (/^\s*\[QUICK_REPLIES:/i.test(line)) return line
    const parts = line.split(/(?<=[.!?])[ \t]+/)
    return parts.map(p => {
      const bare = p.replace(QUICK_TAG, '').trim()
      if (!bare || !isFeelingQuestion(bare)) return p
      removed++
      // A tag written on the same line as the question stays here for the button step below.
      return (p.match(QUICK_TAG) ?? []).join(' ')
    }).filter(Boolean).join(' ')
  })
  if (removed === 0) return reply
  // Its own buttons go with it (every tag here is ready answers only, checked above).
  const out = kept.join('\n').replace(QUICK_TAG, '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim()
  return out.length === 0 ? reply : out
}
