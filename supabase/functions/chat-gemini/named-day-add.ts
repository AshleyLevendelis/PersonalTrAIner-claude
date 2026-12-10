// ---------------------------------------------------------------------------
// "ADD IT ON THE DAY I SAID" (T1's live run, 6 Dec 2026): "I'm going swimming on tuesday, add it to my plan" got
// "Wednesday's your cardio day for swimming — want me to put that in your plan?" The rulebook's own example sentence
// named Wednesday and the model copied it, and an outright instruction was answered with a question. An instruction to
// add something on ONE day he names is the yes: the card, on HIS day.
//
// So when the coach's first reply to such a message calls no tool, it is asked ONCE more with the tools on, told the day
// he named; a tool call then goes through the offer checkpoint like any other. A reply that still calls none stands
// (the day check in the rulebook is the coach's to follow). Never on a maybe: a hedged message is §3g2's, which offers
// nothing. Zero imports.
// ---------------------------------------------------------------------------

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'tomorrow'] as const
const DAY = /\b(mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs|rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|tomorrow)\b/gi
/** An instruction to put it in the plan: "add it to my plan", "put a swim on Tuesday", "schedule it". */
const ADD = /\b(?:add|put|pop|stick (?:it|that|this)|schedule|book|slot|pencil)\b(?:[^.?!]{0,40}\b(?:to|in|into|on)\b[^.?!]{0,12}\b(?:my|the)\s+(?:plan|schedule|week|calendar|diary)\b|[^.?!]{0,40}\b(?:on\s+)?(?:mon|tue|wed|thu|fri|sat|sun|tomorrow)\w*\b)/i
/** Words that make it a maybe, never an instruction (the cardio ruling's hedge words, the definite-mention reader's). */
const HEDGE = /\b(?:might|maybe|perhaps|possibly|probably|thinking (?:about|of)|considering|i could|i may|hoping to|hope to|not sure|if i|depends|we(?:'ll| will) see|at some point|should i|can i|could i)\b/i

function dayOf(token: string): string {
  const t = token.toLowerCase()
  return DAYS.find(d => d.startsWith(t.slice(0, 3))) ?? t
}

/** The one day an outright "add it" message names, capitalised ("Tuesday", "Tomorrow"), or null. */
export function namedDayToAdd(message: string | null | undefined): string | null {
  const m = String(message ?? '')
  if (!ADD.test(m) || HEDGE.test(m)) return null
  const days = [...new Set([...m.matchAll(DAY)].map(x => dayOf(x[1])))]
  if (days.length !== 1) return null
  return days[0].charAt(0).toUpperCase() + days[0].slice(1)
}

/** The retry's words: his ask is the yes, on his day. */
export function namedDayNudge(day: string): string {
  return `(System: they asked outright to add it on ${day}: that is the yes, so do not ask again. Call the tool now, for ${day}, the day THEY named and never another (not the plan's cardio day): propose_cardio_session for a cardio or sport session, with the activity they named. Answer in words only if no tool fits.)`
}
