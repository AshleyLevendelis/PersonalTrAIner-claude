// ---------------------------------------------------------------------------
// TAKING BACK SOMETHING HE LOGGED REACHES THE TOOL THAT TAKES IT BACK (AI testers, 5 Dec 2026, Builder E13). The three
// tools exist (propose_set_delete, propose_log_remove for a meal or water) and the model still missed them:
//   - "I logged an extra set of shrugs by accident, delete it" got propose_exercise_dose cutting the PLAN's shrugs to 2;
//     the logged set stayed.
//   - "I logged my lunch twice by accident, take one off" got "I can't edit your log from here ... hit Log again": a
//     refusal that sends him to a control, though the card exists.
//   - "undo the last 3 waters" got a -750 ml water log, an amount the coach assumed.
// So the ROUTE is read from HIS words, here, and the app's own readers decide WHAT comes off from today's own log (which
// set, which copy, which water entries, and how many really are there), as they already do for the right tool.
//
// Read narrowly: a take-back verb AND a word saying it was logged (logged, by accident, twice, extra, a duplicate). A
// question about how to do it ("how do I delete a set?") is the coach's to answer. A whole session, a cardio log, or a
// set moved to the wrong exercise has its own tool and is never routed here.
//
// Zero imports: read by test:undo-route.
// ---------------------------------------------------------------------------

export type UndoRoute =
  | { tool: 'propose_set_delete'; args: { exercise?: string; origin_verbatim_quote: string } }
  | { tool: 'propose_log_remove'; args: { what: 'meal' | 'water'; item?: string; origin_verbatim_quote: string } }

const TAKE_BACK = /\b(?:delete|remove|undo|unlog|scrap|get rid of|take (?:it|one|that|them|those|this|the \w+|\w+)? ?off|take (?:one|it|that) away|knock (?:it|one|that)? ?off)\b/
const WAS_LOGGED = /\b(?:logged|log(?:ged)? it|by accident|accidentally|by mistake|twice|double|duplicate[ds]?|extra|too many|undo)\b/
const ASKS_HOW = /^\s*(?:how (?:do|can|would) i|can i|is (?:it|there)|where (?:do|can) i|what if)\b/
// Each of these has its own tool: never routed from here.
const OTHER_TOOL = /\b(?:session|workout|walk|run|jog|ride|swim|cardio|class|steps|weigh[- ]?in|weight entry|wrong exercise|under the wrong|instead of)\b/

const WATER = /\b(?:waters?|water entr(?:y|ies)|glass(?:es)? of water|ml of water)\b/
const SET = /\b(?:sets?|reps?)\b/
const MEAL = /\b(?:breakfast|lunch|dinner|snacks?|meals?|shake|food|ate|eaten|drink)\b/

function quoteOf(message: string): string {
  return message.trim().slice(0, 300)
}

/** The exercise in his words: "an extra set of shrugs" -> "shrugs", "my third bench set" -> "bench". Never invented. */
function exerciseIn(t: string): string | undefined {
  const of = /\bsets?\s+of\s+(?:the\s+|my\s+)?([a-z][a-z' -]{1,40}?)(?=\s+(?:by|i|that|today|this|from|please|delete|remove|off)\b|[,.!?]|$)/.exec(t)
  if (of) return of[1].trim()
  const before = /\b(?:my|the|a|an|extra|last|\d+(?:st|nd|rd|th)?|first|second|third|fourth|fifth)\s+([a-z][a-z' -]{1,30}?)\s+sets?\b/.exec(t)
  if (before && !/^(?:extra|last|first|second|third|fourth|fifth|working|warm[- ]?up|duplicate)$/.test(before[1].trim())) return before[1].trim()
  return undefined
}

/** Which log his words ask to take back, or null when this is not a take-back of a log (or another tool's). */
export function undoRoute(message: string | null | undefined): UndoRoute | null {
  const raw = (message ?? '').trim()
  if (!raw) return null
  const t = raw.toLowerCase().replace(/[’]/g, "'")
  if (ASKS_HOW.test(t)) return null
  if (!TAKE_BACK.test(t) || !WAS_LOGGED.test(t)) return null
  if (OTHER_TOOL.test(t)) return null
  const quote = quoteOf(raw)
  if (WATER.test(t)) return { tool: 'propose_log_remove', args: { what: 'water', item: raw, origin_verbatim_quote: quote } }
  if (SET.test(t) && !MEAL.test(t)) {
    const exercise = exerciseIn(t)
    return { tool: 'propose_set_delete', args: { ...(exercise ? { exercise } : {}), origin_verbatim_quote: quote } }
  }
  if (MEAL.test(t)) {
    const slot = /\b(breakfast|lunch|dinner|snack)\b/.exec(t)?.[1]
    return { tool: 'propose_log_remove', args: { what: 'meal', ...(slot ? { item: slot } : {}), origin_verbatim_quote: quote } }
  }
  return null
}

/** Tools the model reached for INSTEAD of the take-back (a plan change, a fresh log): rerouted when his words take back a log. */
const WRONG_FOR_A_TAKE_BACK = new Set([
  'propose_exercise_dose', 'propose_exercise_remove', 'propose_volume_change', 'log_water', 'log_meal', 'log_workout',
  'propose_meal_food_remove', 'propose_meal_swap',
])

type Part = { text?: string; functionCall?: { name: string; args?: Record<string, unknown> } } & Record<string, unknown>

/**
 * The model's parts, with a take-back routed to its tool: a call to the wrong tool is replaced, and a turn that called
 * no tool (a refusal, "hit Log again") gets the call. A call to the RIGHT tool, or to any other tool, is left alone;
 * so is a turn whose words take nothing back. `rerouted` names what changed, for the function log.
 */
export function routeTakeBack(parts: readonly Part[], message: string | null | undefined): { parts: Part[]; rerouted: string | null } {
  const route = undoRoute(message)
  const out = parts.map(p => ({ ...p }))
  if (!route) return { parts: out, rerouted: null }
  const at = out.findIndex(p => p.functionCall)
  if (at >= 0) {
    const name = out[at].functionCall!.name
    if (name === route.tool || !WRONG_FOR_A_TAKE_BACK.has(name)) return { parts: out, rerouted: null }
    out[at] = { functionCall: { name: route.tool, args: { ...route.args } } }
    return { parts: out, rerouted: `${name}->${route.tool}` }
  }
  // No tool: the card replaces the text (the refusal or the "tap it yourself" was the defect).
  return { parts: [{ functionCall: { name: route.tool, args: { ...route.args } } }], rerouted: `text->${route.tool}` }
}
