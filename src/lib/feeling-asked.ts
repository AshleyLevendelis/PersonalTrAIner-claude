// ---------------------------------------------------------------------------
// ALREADY ASKED TODAY (his live report, 4 Dec 2026). At 5:49 the app's hello asked "Feeling good for it?"; at 6:34 he
// asked "What should I focus on today to get the most out of my workout?" and the reply ended "How's your energy
// feeling heading into this session?" with Feeling good / A bit tired / Short on time under it. The same question
// twice in an hour reads as a form, not a coach.
//
// THE RULE: once the coach or the app's hello has asked how he feels today, it is not asked again that day unless HE
// raises it (tired, sore, energy, sleep...). The client works out whether it was asked (feelingAskedToday) and tells
// the coach; the reply's one exit door takes a repeat out (withoutRepeatFeelingQuestion).
//
// ZERO IMPORTS: src/lib/feeling-asked.ts is a byte-identical copy (test:feeling-asked holds them equal), so the
// screen and the coach's server read one rule.
// ---------------------------------------------------------------------------

/** A sentence asking how he feels about today, or whether he is up for it. Read on a sentence that ends in "?". */
const FEELING_ASKS: readonly RegExp[] = [
  /\bfeeling good for it\b/i,
  /\bready for (?:it|today|this|the session|today's session)\b/i,
  /\bup for (?:it|today|the session|this)\b/i,
  /\bhow(?:'s| is| are|'re)? (?:you )?feeling\b/i,
  /\bhow do you feel\b/i,
  /\bhow(?:'s| is| are)? (?:your |the )?energy\b/i,
  /\benergy (?:feeling|levels?|like)\b/i,
  /\bhow(?:'s| is) the body\b/i,
  /\bfeeling (?:today|this morning|fresh|ready|up for)\b/i,
  // "How are the rest of your pulling sets feeling this morning?" (his live report, 07:27, mid-session): the session, not a body part.
  /\bhow (?:are|is|'s|do|did) (?:the |your |those |these )?(?:rest of (?:the |your )?)?(?:[\w-]+ ){0,2}(?:sets?|session|workout|lifts?|training|reps|pulls?|pulling|pushing|legs|body)\b[^?]*\bfeel(?:s|ing)?\b/i,
]

/** True when this one sentence is a question about how he feels today. */
export function isFeelingQuestion(sentence: string): boolean {
  const s = sentence.trim()
  if (!/\?\s*$/.test(s)) return false
  return FEELING_ASKS.some(p => p.test(s))
}

/** Every question about how he feels in a message, in its own words. */
export function feelingQuestionsIn(text: string): string[] {
  return splitSentences(text.replace(QUICK_TAG, ' ')).filter(isFeelingQuestion)
}

/** HE raised how he feels: then the coach may ask about it (tired, sore, energy, sleep, ill...). */
const RAISES_FEELING = /\b(?:tired|exhausted|knackered|shattered|drained|fatigued|wiped|wrecked|energy|energised|sleep|slept|sleepy|sore|aching|achy|stiff|ill|sick|unwell|poorly|stressed|run down|rough|feel|feeling|felt|motivation|motivated|hungover|hurt|hurts|hurting|pain|painful|injured|injury|niggle)\b/i
export function raisesFeeling(text: string | null | undefined): boolean {
  return !!text && RAISES_FEELING.test(text)
}

/** The answers the hello offers (his ruling 4 Dec 2026, "Four, balanced"). Its "Feeling good" is a yes, not a question. */
export const READY_ANSWERS: readonly string[] = ['Feeling good', 'A bit tired', 'Something hurts', "Can't today"]

export interface FeelingAsked {
  /** When it was asked (an ISO instant). */
  at: string
  /** The question, in the words he saw. */
  question: string
  /** What he said back that day, if anything (his next message after it). */
  answer: string | null
}

/**
 * WAS HE ASKED HOW HE FEELS TODAY? The first coach message of `today` (by `localDateOf`) that asked, from the coach or
 * the app's hello; a hello carrying the ready answers counts even when its words were rewritten. Null when not.
 */
export function feelingAskedToday(
  messages: readonly { role: string; content: string; created_at?: string; quickReplies?: string[] }[],
  today: string,
  localDateOf: (iso: string) => string,
): FeelingAsked | null {
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i]
    if (m.role !== 'assistant' || !m.created_at || localDateOf(m.created_at) !== today) continue
    const asked = feelingQuestionsIn(m.content || '')
    const offersReady = (m.quickReplies ?? []).includes(READY_ANSWERS[0])
    if (asked.length === 0 && !offersReady) continue
    const next = messages.slice(i + 1).find(x => x.role === 'user' && (!x.created_at || localDateOf(x.created_at) === today))
    return { at: m.created_at, question: asked[0] ?? 'Feeling good for it?', answer: next ? next.content.slice(0, 120) : null }
  }
  return null
}

const QUICK_TAG = /\[QUICK_REPLIES:\s*[^\]]*\]/gi
/** A quick-reply option that answers a feeling question ("Feeling good", "A bit tired", "Short on time"...). */
const FEELING_ANSWER = /\b(?:feeling|feel|tired|energy|short on time|something hurts|can't today|ready|good to go|sore|fresh|knackered)\b/i

function splitSentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean)
}

/**
 * THE CODE HALF: a reply that asks how he feels again, on a day it was already asked and in a turn where he did not
 * raise it, loses that question, and the buttons that answer it with it. Nothing else is touched; a reply that is
 * nothing but the question is returned as written (an empty reply is worse than a repeat).
 */
export function withoutRepeatFeelingQuestion(reply: string, alreadyAsked: boolean, userMessage: string | null | undefined): string {
  if (!reply || !alreadyAsked || raisesFeeling(userMessage)) return reply
  const lines = reply.split('\n')
  let removed = 0
  const kept = lines.map(line => {
    if (/^\s*\[QUICK_REPLIES:/i.test(line)) return line
    const parts = line.split(/(?<=[.!?])[ \t]+/)
    return parts.map(p => {
      const bare = p.replace(QUICK_TAG, '').trim()
      if (!bare || !isFeelingQuestion(bare)) return p
      removed++
      // A tag written on the same line as the question stays here for the button check below.
      return (p.match(QUICK_TAG) ?? []).join(' ')
    }).filter(Boolean).join(' ')
  })
  if (removed === 0) return reply
  let out = kept.join('\n')
  // The buttons that answered the question go with it; any other buttons stay.
  out = out.replace(QUICK_TAG, tag => FEELING_ANSWER.test(tag) ? '' : tag)
  out = out.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim()
  const body = out.replace(QUICK_TAG, '').trim()
  return body.length === 0 ? reply : out
}
