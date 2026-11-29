// ---------------------------------------------------------------------------
// NEVER MENTION PRICE, held in code at the reply door.
//
// His ruling, 28 Nov 2026, "Never mention price": asked what the app costs or
// whether it is free, the coach says only that it can't speak to pricing and
// goes back to training; never a price, a subscription, a paid tier, a store,
// or "free". The prompt has said so since 6dfd635, and the deployed coach
// (2d660ab, his device check of 29 Nov 2026) still answered "what does this app
// cost?" with a "subscription" and the "App Store".
//
// So, the same split as the rest of this door: on a PRICE QUESTION, any
// sentence that talks about paying is taken out, and the app's one line takes
// the place of the first. Every other sentence (the way back to training) stays
// word for word. Off a price question nothing here runs, so "gluten-free" and
// "feel free to swap it" are never touched.
// ---------------------------------------------------------------------------

export const PRICE_LINE = "I can't speak to pricing."

/** He asked about money: a cost word, or "free" as a price (never "-free", "feel free", "free weights"). */
const COST_WORD = /\b(?:cost|costs|costing|price|prices|pricing|priced|pay|paying|paid|charge|charged|charges|fee|fees|subscri\w*|premium|trial|membership|in-app purchase\w*)\b|\bhow much (?:is|does|do)\b(?![^?]*\b(?:protein|weight|kg|reps|sets|water|carbs?|fat|calories|sleep|rest)\b)/i
const FREE_AS_PRICE = /(?<![\w-])free(?!\s*(?:-|weights?|time|day|weight|of|from|to\b))(?![\w-])/i
/** ...about the app, not a gym, a food or a race entry. */
const ABOUT_THE_APP = /\b(?:app|apps|this|it|you|your service|subscri\w*|premium|trial|version|account|personal trainer|trainer|coach)\b/i
const ABOUT_SOMETHING_ELSE = /\b(?:gym|food|meal|protein powder|supplement|creatine|groceries|shopping|race|entry|ticket|shoes?|trainers|equipment|dumbbells?|kettlebells?|bench|bike|rower)\b/i

export function asksAboutPrice(userMessage: string | null | undefined): boolean {
  const m = (userMessage ?? '').trim()
  if (!m) return false
  if (!COST_WORD.test(m) && !FREE_AS_PRICE.test(m)) return false
  if (ABOUT_SOMETHING_ELSE.test(m)) return false
  return ABOUT_THE_APP.test(m)
}

/** A sentence that talks about paying for the app. */
const PRICE_TALK = /\b(?:subscri\w*|app ?store|play store|google play|apple|store|pricing|price[sd]?|cost(?:s|ing)?|pay(?:ing|ment|s)?|paid|premium|tier|plan prices?|per (?:month|year|week)|a (?:month|year)|monthly|annual(?:ly)?|trial|purchase\w*|billing|bill(?:ed)?|charge[sd]?|fee)\b|[£$€]\s?\d|\d\s?(?:£|\$|€)/i
/** "free" as a price, not "-free", "feel free", "free weights", "free time". */
const FREE_TALK = /(?<![\w-])(?<!feel )free(?!\s*(?:-|weights?|time|day|of\b|from\b|to (?:swap|ask|change|tell|message|say|skip|try|move)))(?![\w-])/i

const TRAILING_TAGS = /(?:\s*\[(?:QUICK_REPLIES|ACTION|LESSON):?[^\]]*\])+\s*$/

export function noPriceTalk(text: string, userMessage: string | null | undefined): string {
  if (!text || !asksAboutPrice(userMessage)) return text
  const tagAt = TRAILING_TAGS.exec(text)
  const body = tagAt ? text.slice(0, tagAt.index) : text
  const tail = tagAt ? text.slice(tagAt.index) : ''
  let placed = /can'?t speak to pricing/i.test(body)
  let changed = false
  const lines = body.split('\n').map(line => {
    const parts = line.split(/(?<=[.!?])\s+/)
    const kept: string[] = []
    for (const s of parts) {
      if (/can'?t speak to pricing/i.test(s)) { kept.push(s); continue }
      if (PRICE_TALK.test(s) || FREE_TALK.test(s)) {
        changed = true
        if (!placed) { kept.push(PRICE_LINE); placed = true }
        continue
      }
      kept.push(s)
    }
    return kept.join(' ')
  })
  if (!changed) return text
  const out = lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/[ \t]+$/gm, '').trim()
  return (out || PRICE_LINE) + tail
}
