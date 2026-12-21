// ===========================================================================
// GENERATED FILE — DO NOT EDIT.
//
// This is src/lib/setup-reply-clean.ts, copied here by scripts/sync-shared-code.mjs so the edge
// functions (Deno, which cannot import from src/) run the SAME code the app
// does. Change the source, then run:
//
//     npm run sync:shared
//
// A hand edit here is overwritten by the next sync, and test:food-db-parity
// fails for as long as this file differs from what the script would write.
// ===========================================================================

// ---------------------------------------------------------------------------
// WHAT THE SETUP COACH SAYS IS CLEANED BEFORE HE SEES IT (his fresh setup, 21 Dec 2026).
//
// At "Body · 10 of 15" the big question read: "Glad to hear your sleep and stress are in decent shape — that'll help
// recovery a lot. For your calorie targets, should I use the male or female formula? STILL UNKNOWN: mealsPerDay,
// dietaryPreferences, dislikedFoods, usualFoods. (Wait, let me present gender)." The model had echoed a section of its
// own instructions ("STILL UNKNOWN — ...") and a note to itself. Other turns asked two questions at once ("...male or
// female formula? And to help shape recovery, how are your sleep and stress holding up?"), against his 13 Nov ruling
// "ONE question a turn", and one question arrived with a "• " in front of it.
//
// This file takes out, in this order:
//   1. a line or sentence led by an ALL-CAPS label and a colon or dash ("STILL UNKNOWN: ...", "SLOT CATALOG — ...");
//   2. a parenthetical the model wrote to itself ("(Wait, let me present gender)", "(Note: ...)", or any bracket
//      naming one of the app's internal question names);
//   3. any internal question name left loose in the text (camelCase, e.g. "mealsPerDay");
//   4. a bullet or dash in front of a line;
//   5. every question after the first: the reply keeps what it said up to the end of its first question, and stops.
//
// FAIL SAFE: when what was taken out is most of the reply, or nothing readable is left, `mostlyDebris` is set and the
// caller uses the app's own question for the slot instead of what is left (the server's deterministic floor, or the
// screen's canonical question). A reply with nothing wrong with it comes back exactly as it went in.
//
// One file for the server (onboarding-chat, via scripts/sync-shared-code.mjs) and the screen, so the screen is clean
// even before the function is deployed. It must have no imports (the sync script's rule).
// ---------------------------------------------------------------------------

export interface CleanedSetupReply {
  /** The reply to show. Unchanged when nothing needed taking out. */
  text: string
  /** True when anything was taken out (debris, a bullet, or a second question). */
  changed: boolean
  /** True when debris (not a second question) was most of the reply, or nothing readable is left. */
  mostlyDebris: boolean
  /** How many questions after the first were taken out. */
  questionsDropped: number
}

/** A camelCase internal name: a lower-case start and at least one capital inside ("mealsPerDay", "kitList"). */
const CAMEL = /\b[a-z]+(?:[A-Z][a-z0-9]*)+\b/g

/** "STILL UNKNOWN: ...", "SLOT CATALOG — ...": two or more capital letters (words allowed) then a colon or dash. */
const CAPS_LABEL = /\b(?:[A-Z]{4,}|[A-Z]{2,}(?:[ _][A-Z]{2,})+)\s*(?::|—|–)[^\n]*?(?:[.!?](?=\s|$)|(?=\n)|$)/g

/** Words a note to itself starts with, inside a bracket. */
const STAGE_WORDS = /^\s*(?:wait|note|internal|system|thinking|thought|actually|hmm|todo|let me|i (?:need|should|will|'ll)|now (?:i|let)|calling|call|present|presenting|set_slot|present_slot|record)/i

/** The sentences of a text, each with the spaces after it, so they join back exactly. */
function sentencesOf(text: string): string[] {
  return text.match(/[^.!?\n]+(?:[.!?]+|$)["')\]]*\s*|\n+/g) ?? [text]
}

/**
 * Clean one setup reply. `slotKeys` are the app's internal question names (the slot catalogue's keys); a bracket or
 * a word naming one is debris whatever it looks like.
 */
export function cleanSetupReply(raw: string, slotKeys: readonly string[] = []): CleanedSetupReply {
  const original = raw ?? ''
  let text = original
  const keySet = new Set(slotKeys)
  const isInternalName = (w: string) => keySet.has(w) || /^[a-z]+(?:[A-Z][a-z0-9]*)+$/.test(w)

  // 1. An ALL-CAPS label and what follows it, to the end of its sentence or line.
  text = text.replace(CAPS_LABEL, ' ')
  // 2. A bracket the model wrote to itself, or one naming an internal question.
  text = text.replace(/\s*\(([^()]*)\)\.?/g, (whole, inner: string) => {
    const names = inner.match(CAMEL) ?? []
    if (STAGE_WORDS.test(inner) || names.some(isInternalName) || /\b(?:set_slot|present_slot|decline_slot|slot_key)\b/.test(inner)) return ' '
    return whole
  })
  // 3. An internal name left loose ("ask about mealsPerDay next"), and a list of them with its commas.
  text = text.replace(/(?:\b[a-z]+(?:[A-Z][a-z0-9]*)+\b\s*,?\s*(?:and\s+)?)+/g, (whole) => {
    const words = whole.match(CAMEL) ?? []
    return words.length > 0 && words.every(isInternalName) ? ' ' : whole
  })
  // 4. A bullet or dash in front of a line.
  text = text.replace(/(^|\n)\s*(?:[•·▪◦‣*]|-(?=\s)|–(?=\s))\s*/g, '$1')
  // Tidy what the removals left: doubled spaces, a space before punctuation, a stray full stop.
  text = text.replace(/[ \t]{2,}/g, ' ').replace(/\s+([.,!?])/g, '$1').replace(/([.!?])[.]+/g, '$1').replace(/\n{3,}/g, '\n\n').trim()

  const debrisRemoved = original.replace(/\s+/g, '').length - text.replace(/\s+/g, '').length
  const readable = text.replace(/[^A-Za-z]/g, '').length

  // 5. One question: everything up to the end of the first question, then stop.
  let questionsDropped = 0
  const parts = sentencesOf(text)
  const firstQ = parts.findIndex(s => s.includes('?'))
  if (firstQ >= 0) {
    const after = parts.slice(firstQ + 1)
    questionsDropped = after.filter(s => s.includes('?')).length
    if (questionsDropped > 0) text = parts.slice(0, firstQ + 1).join('').trim()
  }

  const originalLetters = original.replace(/[^A-Za-z]/g, '').length
  const mostlyDebris = readable < 8 || (originalLetters > 0 && debrisRemoved / Math.max(1, original.replace(/\s+/g, '').length) > 0.5)
  return { text, changed: text !== original.trim(), mostlyDebris, questionsDropped }
}
