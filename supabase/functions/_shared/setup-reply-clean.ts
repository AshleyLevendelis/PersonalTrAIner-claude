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
//   1. a line or sentence led by one of the prompt's own section labels ("STILL UNKNOWN: ...", "SLOT CATALOG — ..."),
//      or by any ALL-CAPS label when what follows names an internal question or tool;
//   2. a parenthetical the model wrote to itself ("(Wait, let me present gender)", "(Note: ...)", or any bracket
//      naming one of the app's internal question names);
//   3. any internal question name left loose in the text (from the slot list, e.g. "mealsPerDay");
//   4. a bullet or dash in front of a line;
//   5. every question after the first: the reply keeps what it said up to the end of its first question, and stops.
//
// A SAFETY SENTENCE IS NEVER TAKEN OUT (22 Dec 2026). The first version read ANY all-caps label, any bracket starting
// "call" or "note", and everything after the first question as fair game, so "IMPORTANT: if you get chest pain, stop
// and call 999", "(call your midwife before you train)" and "If it is sharp, see your GP first" were deleted; "250 mL"
// and "iPhone" read as internal names. Now what may be removed is a CLOSED list, and no rule touches a sentence with
// safety wording in it (SAFETY below), the one-question cut included. In doubt a stray odd line stays: that costs a
// strange sentence, and the other way costs a warning. A reply still holding one is never swapped for the app's
// question, and nor is a short one with nothing wrong with it ("Got it." had been read as debris, so the question just
// answered was asked again).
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

/** Wording a warning, a referral or a symptom is said in. A sentence with any of it is never removed. */
const SAFETY = new RegExp([
  String.raw`\b(?:999|911|112|111|ambulance|emergency|urgent(?:ly)?|hospital|a\s?&\s?e)\b`,
  String.raw`\b(?:gp|doctors?|midwife|midwives|maternity|nurse|physio\w*|pharmacist|dietitian|medical\w*|professional)\b`,
  String.raw`\b(?:pain\w*|hurts?|hurting|chest (?:tight\w*|pressure)|breath\w*|dizz\w*|faint\w*|light-?headed\w*|palpitations?|bleed\w*|spotting|numb\w*|tingling|swollen|swelling|unwell|black(?:ed|ing)? out|pass(?:ed|ing)? out|blurr\w* vision)\b`,
  String.raw`\b(?:stop|rest) (?:if|when|and|straight|right|exercising|training|immediately|at once)\b`,
  String.raw`\b(?:do not|don'?t|never|avoid) (?:train|exercis|lift|eat|push|run|jump)\w*`,
  String.raw`\b(?:adrenaline|epi-?pen|anaphyla\w*|allergic|may contain|traces of|(?:check|read) (?:the|every|each) (?:label|pack)\w*)`,
  String.raw`\b(?:unsafe|danger\w*|safety|not safe)\b`,
].join('|'), 'i')

/** Is this text one the cleaner must leave alone? (The gate and the screen's one-question rule ask the same thing.) */
export function hasSafetyWording(text: string): boolean {
  return SAFETY.test(text)
}

/** Someone to call or see: a QUESTION saying this ("could you see your GP before we start?") is kept as well. */
const REFERRAL = /\b(?:999|111|(?:see|call|ring|speak to|talk to|check with|ask) (?:your|a|the) (?:gp|doctor|midwife|physio\w*|nurse))\b/i

/** A camelCase word. It is internal only when it is one of the slot keys handed in ("mealsPerDay", never "iPhone"). */
const CAMEL = /\b[a-z]+(?:[A-Z][a-z0-9]*)+\b/g

/** An ALL-CAPS label ("STILL UNKNOWN: ...", "SLOT CATALOG — ...") and what follows it, to the end of its sentence. */
const CAPS_LABEL = /\b(?:[A-Z]{4,}|[A-Z]{2,}(?:[ _][A-Z]{2,})+)\s*(?::|—|–)[^\n]*?(?:[.!?](?=\s|$)|(?=\n)|$)/g

/** The section labels of the setup coach's own instructions (onboarding-chat/index.ts). */
const PROMPT_LABEL = /^(?:STILL UNKNOWN|SLOT CATALOG|ALREADY ANSWERED|BONUS SLOTS|PARKED SO FAR|SLOT MECHANICS|WORKED EXAMPLE)\b/

/** The setup coach's tools, by name. */
const TOOL_NAME = /\b(?:set_slot|present_slot|decline_slot|slot_key|record_context_fact|record_goal|complete_onboarding)\b/

/** Words a note to itself starts with, inside a bracket. */
const STAGE_WORDS = /^\s*(?:wait\b|note\s*[:\-–—]|internal\b|system\b|thinking\b|hmm\b|todo\b|let me (?:present|ask|record|set|call)\b|(?:now )?i (?:need to|should|will|'ll) (?:present|ask|record|set|call)\b|presenting\b)/i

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
  const namesInternal = (t: string) => TOOL_NAME.test(t) || (t.match(CAMEL) ?? []).some(w => keySet.has(w))

  // 1. The prompt's own label (or one over internal names) and what follows it, to the end of its sentence or line.
  text = text.replace(CAPS_LABEL, whole => !hasSafetyWording(whole) && (PROMPT_LABEL.test(whole) || namesInternal(whole)) ? ' ' : whole)
  // 2. A bracket the model wrote to itself, or one naming an internal question.
  text = text.replace(/\s*\(([^()]*)\)\.?/g, (whole, inner: string) =>
    !hasSafetyWording(inner) && (STAGE_WORDS.test(inner) || namesInternal(inner)) ? ' ' : whole)
  // 3. An internal name left loose ("ask about mealsPerDay next"), and a list of them with its commas.
  text = sentencesOf(text).map(sentence => hasSafetyWording(sentence) ? sentence
    : sentence.replace(/(?:\b[a-z]+(?:[A-Z][a-z0-9]*)+\b\s*,?\s*(?:and\s+)?)+/g, whole => {
      const words = whole.match(CAMEL) ?? []
      return words.length > 0 && words.every(w => keySet.has(w)) ? ' ' : whole
    })).join('')
  // 4. A bullet or dash in front of a line.
  text = text.replace(/(^|\n)\s*(?:[•·▪◦‣*]|-(?=\s)|–(?=\s))\s*/g, '$1')
  // Tidy what the removals left: doubled spaces, a space before punctuation, a stray full stop.
  text = text.replace(/[ \t]{2,}/g, ' ').replace(/\s+([.,!?])/g, '$1').replace(/([.!?])[.]+/g, '$1').replace(/\n{3,}/g, '\n\n').trim()

  const debrisRemoved = original.replace(/\s+/g, '').length - text.replace(/\s+/g, '').length
  const readable = text.replace(/[^A-Za-z]/g, '').length
  const lettersRemoved = original.replace(/[^A-Za-z]/g, '').length - readable

  // 5. One question: everything up to the end of the first question, then stop. A warning said after it stays.
  let questionsDropped = 0
  const parts = sentencesOf(text)
  const firstQ = parts.findIndex(s => s.includes('?'))
  if (firstQ >= 0) {
    const after = parts.slice(firstQ + 1)
    const dropped = after.filter(s => s.includes('?') && !REFERRAL.test(s))
    questionsDropped = dropped.length
    if (questionsDropped > 0) text = [...parts.slice(0, firstQ + 1), ...after.filter(s => !dropped.includes(s) && hasSafetyWording(s))].join('').trim()
  }

  // Debris only where something was taken out: a short clean reply ("Got it.") is the coach's own words.
  const mostlyDebris = !hasSafetyWording(text) && (readable === 0 || (lettersRemoved > 0 && readable < 8)
    || debrisRemoved / Math.max(1, original.replace(/\s+/g, '').length) > 0.5)
  return { text, changed: text !== original.trim(), mostlyDebris, questionsDropped }
}
