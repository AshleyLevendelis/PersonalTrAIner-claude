// ===========================================================================
// GENERATED FILE — DO NOT EDIT.
//
// This is src/lib/confirmation-reply.ts, copied here by scripts/sync-shared-code.mjs so the edge
// functions (Deno, which cannot import from src/) run the SAME code the app
// does. Change the source, then run:
//
//     npm run sync:shared
//
// A hand edit here is overwritten by the next sync, and test:food-db-parity
// fails for as long as this file differs from what the script would write.
// ===========================================================================

// ---------------------------------------------------------------------------
// Fix — confirmation-card stuck loop. Root cause (traced live): a free-text
// "Yes" reply to an open ProposalCard went back through the SAME
// imperative-classification/tool-calling pipeline as any other message. The
// model has no tool that means "the user just confirmed the pending
// proposal," so it re-called propose_exercise_swap; classifyImperative
// rejects "yes" (it can never contain an IMPERATIVE_VERBS match), which
// downgrades the call to a plain-text offer repeating the identical
// question — looping every time, since only "No" (which needs no tool call
// at all) could escape by accident.
//
// This module lets ChatAssistant.tsx intercept a CLEAR free-text yes/no
// BEFORE it ever reaches the model, resolving the open pending action
// directly — the exact same deterministic path tapping Confirm/Not now
// already uses. Deliberately conservative: whole-message match only,
// against closed word lists, so a longer or genuinely ambiguous reply
// ("actually can we do the whole block instead") falls through to the
// model rather than being silently misclassified.
// ---------------------------------------------------------------------------

export type ConfirmationVerdict = 'confirm' | 'decline' | 'ambiguous'

const AFFIRMATIVE_RE = /^(yes|yeah|yea|yep|yup|sure|confirm(?:ed)?|do it|go ahead|go for it|sounds good|okay|ok|k|correct|affirmative|please do|please|that works|works for me)[.!]?$/i
// "Ok not now", "yeah no", "ok leave it as it is": a no behind a courtesy is still a no.
const NEGATIVE_RE = /^(?:(?:ok(?:ay)?|yeah|no|nah)[,.\s]+)?(?:no|nah|nope|no thanks|no thank you|not now|cancel|skip|never ?mind|stop|don'?t|leave it(?: as it is)?)[.!]?$/i

// A YES THAT RESTATES THE OFFER IS A YES (6 Dec 2026, his live chat: "Yes, add it to Wednesday" to a card for
// Wednesday went to the model, which offered the session again beside its receipt). It confirms only when every word
// after the yes restates the offer: "add it", "put it in", "please", "thanks", and the day or days the card itself
// names. Any other word ("but make it 20 minutes", "on Friday instead") leaves the reply to the coach.
const YES_START = /^(yes|yeah|yea|yep|yup|sure|ok|okay|go on|go ahead|please do|do it)\b[\s,.!-]*/i
const RESTATES = new Set(['swap', 'move', 'change', 'switch', 'round', 'around', 'over', 'add', 'it', 'that', 'this', 'them', 'these', 'those', 'put', 'pop', 'stick', 'schedule', 'book', 'in', 'on', 'to', 'into', 'for', 'my', 'the', 'plan', 'please', 'thanks', 'thank', 'you', 'cheers', 'mate', 'go', 'ahead', 'do', 'sounds', 'feeling', 'good', 'great', 'perfect', 'yes', 'yeah', 'sure', 'ok', 'okay', 'one', 'session', 'sessions', 'day', 'apply', 'and', 'lets', "let's", 'just', 'there', 'then'])
const WEEKDAY = /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?$/

export function classifyConfirmationReply(text: string, offerText = ''): ConfirmationVerdict {
  const trimmed = text.trim()
  if (!trimmed) return 'ambiguous'
  if (AFFIRMATIVE_RE.test(trimmed)) return 'confirm'
  if (NEGATIVE_RE.test(trimmed)) return 'decline'
  const yes = trimmed.match(YES_START)
  if (yes) {
    const offer = offerText.toLowerCase()
    const rest = trimmed.slice(yes[0].length).toLowerCase().replace(/[.!,]+/g, ' ').split(/\s+/).filter(Boolean)
    // A day is a restatement only when the card names it.
    // "Ok thanks" ends the conversation as often as it accepts: thanks alone after an ok is not a yes.
    if (/^ok/i.test(yes[0]) && rest.length > 0 && rest.every(w => ['thanks', 'thank', 'you', 'cheers', 'mate'].includes(w))) return 'ambiguous'
    // "Yes change it", "ok move on": the verb needs the offer's own object, and "change" asks for something else.
    if (/^(?:change|switch) (?:it|that)$|^move on$/.test(rest.join(' '))) return 'ambiguous'
    if (rest.length > 0 && rest.length <= 8 && rest.every(w => RESTATES.has(w) || (WEEKDAY.test(w) && offer.includes(w.replace(/s$/, ''))))) return 'confirm'
  }
  return 'ambiguous'
}
