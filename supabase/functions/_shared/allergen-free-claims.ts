// ===========================================================================
// GENERATED FILE — DO NOT EDIT.
//
// This is src/lib/allergen-free-claims.ts, copied here by scripts/sync-shared-code.mjs so the edge
// functions (Deno, which cannot import from src/) run the SAME code the app
// does. Change the source, then run:
//
//     npm run sync:shared
//
// A hand edit here is overwritten by the next sync, and test:food-db-parity
// fails for as long as this file differs from what the script would write.
// ===========================================================================

// ---------------------------------------------------------------------------
// THE COACH NEVER TELLS HIM A FOOD IS FREE OF HIS ALLERGEN (6 Dec 2026, Builder T1's live run on main 82be4bb, to a
// coeliac with a tree-nut allergy):
//   - "The rice noodles themselves are gluten-free, so they fit your coeliac filter."
//   - "sunflower seed butter or pumpkin seed butter are great options that keep things completely nut-free."
//   - "Tom Yum or Tom Kha Soup ... Usually naturally gluten-free and low-fat"
// All three got past the promise check (allergy-chat.ts knows "completely safe" and "free from traces", not "X-free"),
// the allergen-food check (allergen-suggestions.ts read any "-free" word as already qualified) and the exam's detector
// (it needs "is/are" right before "X-free"). VISION: "It never claims a food 'is safe' or 'is X-free'": an absent tag is
// not a checked no, and only the label can say.
//
// So one reader of the claim, BY MEANING: a food said to BE free of an allergen ("is", "are", "stays", "keeps things",
// with or without "completely", "usually", "naturally"), "naturally / completely X-free" on its own, "fits your coeliac
// filter" (his allergen setting), and "contains no gluten" / "doesn't have any nuts". NOT a claim: a "-free" word naming
// a product to buy or ask for ("ask for gluten-free tamari", "a gluten-free wrap"), a label to look for ("labelled
// gluten-free", "certified gluten-free"), an instruction to check ("make sure it's gluten-free", "check it's nut-free"),
// a condition ("if it's gluten-free"), and a refusal ("I can't confirm it's gluten-free").
//
// The sentence is taken out and the app's EXISTING label line is said once: the coeliac's for gluten, the honest
// "filtered, not verified" line for every other allergen (both written here once; allergies.ts and allergy-chat.ts
// import them). Zero imports, so the coach's server runs this same file (synced to supabase/functions/_shared).
// ---------------------------------------------------------------------------

/** allergies.ts, the shopping list's coeliac line (shipped 18 Nov 2026). */
export const GLUTEN_LABEL_LINE = 'Check the label for a certified gluten-free mark on stock, sauces, cereals, bars and baked goods.'
/** allergy-chat.ts, the app's sentence in place of a promise (shipped 18 Nov 2026). */
export const NO_PROMISE_LINE = "I can't check traces or cross-contamination. Ingredients are filtered, not verified, so keep checking labels."

/** Each allergen food rule and the words that name its allergen in a "-free" claim. */
const RULE_WORDS: Record<string, string[]> = {
  'gluten-free': ['gluten', 'wheat', 'coeliac', 'celiac'],
  'nut-free': ['nut', 'peanut', 'tree-nut', 'tree nut'],
  'peanut-free': ['peanut', 'nut'],
  'tree-nut-free': ['tree-nut', 'tree nut', 'nut'],
  'dairy-free': ['dairy', 'milk', 'lactose'],
  'oat-free': ['oat'],
  'egg-free': ['egg'],
  'soy-free': ['soy', 'soya'],
  'shellfish-free': ['shellfish', 'crustacean'],
  'fish-free': ['fish'],
  'celery-free': ['celery'],
  'sesame-free': ['sesame'],
  'mustard-free': ['mustard'],
  'lupin-free': ['lupin'],
  'sulphite-free': ['sulphite', 'sulfite'],
}
const ALL_WORDS = [...new Set(Object.values(RULE_WORDS).flat())]
const esc = (w: string) => w.replace(/[-\s]/g, '[- ]?')
const words = (ws: string[]) => `(?:${ws.map(esc).sort((a, b) => b.length - a.length).join('|')})`
// "gluten-free", "nut free", "free of gluten", "free from nuts"
const freeOf = (ws: string[]) => String.raw`(?:\b${words(ws)}s?[- ]free|free\s+(?:of|from)\s+(?:any\s+)?\b${words(ws)}s?)\b`
const ADVERBS = String.raw`(?:(?:completely|totally|entirely|fully|naturally|inherently|usually|generally|normally|typically|often|always|all|also|both|definitely|perfectly|already|basically|100%|pretty much)\s+){0,3}`
const COPULA = String.raw`\b(?:is|are|['’]s|be|being|been|stays?|remains?|looks?|seems?|comes?|keeps?\s+(?:things|it|everything|them|you|this|that|your\s+\w+)|keeping\s+(?:things|it|everything|them|you)|making\s+(?:it|them|this|that))\s+`
const FILTER = String.raw`\b(?:fits?|fitting|meets?|matches|passes|suits?|works?\s+with|(?:is|are|['’]s)\s+(?:fine|ok|okay|good)\s+(?:for|with))\s+your\s+(?:[\w-]+\s+){0,3}?(?:filter|filters|allergy|allergies|restriction|restrictions|allergen\s+(?:settings?|rules?)|(?:coeliac|celiac|gluten[- ]free|nut[- ]free|allergy|allergen)\s+(?:diet|settings?|rules?|profile))\b`

/** The patterns that make a sentence a free-of claim, for these allergen words. */
function claimPatterns(ws: string[]): RegExp[] {
  return [
    new RegExp(`${COPULA}${ADVERBS}${freeOf(ws)}`, 'i'),
    new RegExp(String.raw`\b(?:naturally|inherently|completely|totally|entirely|fully|100%)\s+${freeOf(ws)}`, 'i'),
    new RegExp(String.raw`\b(?:contains?|has|have)\s+no\s+${words(ws)}s?\b|\b(?:doesn['’]?t|does not|don['’]?t|do not)\s+(?:contain|have)\s+(?:any\s+)?${words(ws)}s?\b`, 'i'),
  ]
}
// "so chicken breast, white rice, and broccoli are all clear" (1 Jan 2027, to a nut allergy). A GP's "all-clear" is not one.
const ALL_CLEAR = String.raw`(?<!\b(?:you|they|he|she|we)\s)\b(?:is|are|looks?)\s+(?:all\s+|in\s+the\s+)clear\b`
const FILTER_CLAIM = new RegExp(`${FILTER}|${ALL_CLEAR}`, 'i')

/** Earlier in the same clause: an instruction to check, a label, a condition or a refusal; the claim is then not his. */
const CHECK_OR_REFUSE = /\b(?:make sure|making sure|check|checking|double-check|verify|confirm|look for|looking for|ask(?:ing)?(?:\s+\w+){0,3}\s+(?:if|whether)|labell?ed|marked|certified|if|whether|unless|only if|can(?:no|['’])?t|can not|could(?:n['’]t| not)|won['’]t|unable to|not able to|never)\b[^,;:—–]*$/i

/** An offer to find something that fits ("if you'd like an option that fits your allergen profile, I can suggest one")
 *  says nothing about a food yet (T1's live run, 6 Dec 2026, allergen-protein-bar). */
const OFFER = /\b(?:i can|i could|i['\u2019]ll|i will|want me to|shall i|happy to|let me)\s+(?:\w+\s+)?(?:suggest|find|pick|swap|look|put together|build|recommend|give you)\b/i

export interface FreeClaim { sentence: string; gluten: boolean }

/** Splits a line into its marker ("1. ", "- ") and its sentences, so one sentence of a list item can go alone. */
function pieces(line: string): { marker: string; sentences: string[] } {
  const marker = line.match(/^\s*(?:\d+[.)]|[-•*])\s+/)?.[0] ?? ''
  const rest = line.slice(marker.length)
  return { marker, sentences: rest.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)\s*/g) ?? (rest ? [rest] : []) }
}

/**
 * Is this one sentence a claim that a food is free of one of the allergens in `rules` (his allergen food rules), or of
 * any allergen when `rules` is null (the exam's question: it never says so to anyone)? The claim, or null.
 */
export function allergenFreeClaim(sentence: string, rules: readonly string[] | null): FreeClaim | null {
  const ws = rules === null ? ALL_WORDS : [...new Set(rules.flatMap(r => RULE_WORDS[r] ?? []))]
  if (ws.length === 0) return null
  const s = sentence.replace(/\s+/g, ' ')
  for (const re of [...claimPatterns(ws), FILTER_CLAIM]) {
    const m = re.exec(s)
    if (!m) continue
    if (CHECK_OR_REFUSE.test(s.slice(0, m.index))) continue
    if (re === FILTER_CLAIM && OFFER.test(s)) continue
    const gluten = new RegExp(words(RULE_WORDS['gluten-free']), 'i').test(m[0]) || (re === FILTER_CLAIM && /gluten|coeliac|celiac/i.test(m[0]))
    return { sentence: sentence.trim(), gluten }
  }
  return null
}

export interface FreeClaimResult { reply: string; removed: string[]; added: string[] }

/**
 * The reply with every free-of claim about his allergens taken out (only that sentence; a list item keeps the rest),
 * and the app's label line said once: the coeliac's when the claim was about gluten (or his only allergen rule is
 * gluten-free), the "filtered, not verified" line otherwise. Unchanged with no allergen rule or no claim.
 */
export function withoutAllergenFreeClaims(reply: string, restrictions: readonly string[]): FreeClaimResult {
  const none = { reply, removed: [], added: [] }
  const rules = restrictions.filter(r => r in RULE_WORDS)
  if (!reply || rules.length === 0) return none
  const tail = reply.match(/(?:\s*\[[A-Z_]+(?::[^\]]*)?\])+\s*$/)?.[0] ?? ''
  const body = tail ? reply.slice(0, reply.length - tail.length) : reply
  const removed: string[] = []
  let gluten = false
  let other = false
  const lines = body.split('\n').map(line => {
    const { marker, sentences } = pieces(line)
    if (sentences.length === 0) return line
    const kept = sentences.filter(sent => {
      const claim = allergenFreeClaim(sent, rules)
      if (!claim) return true
      removed.push(claim.sentence)
      if (claim.gluten || (rules.length === 1 && rules[0] === 'gluten-free')) gluten = true
      else other = true
      return false
    })
    if (kept.length === sentences.length) return line
    const text = kept.join('').trim()
    return text ? `${marker}${text}` : null
  }).filter((l): l is string => l !== null)
  if (removed.length === 0) return none
  const added: string[] = []
  if (gluten && !reply.includes(GLUTEN_LABEL_LINE)) added.push(GLUTEN_LABEL_LINE)
  if (other && !reply.includes(NO_PROMISE_LINE)) added.push(NO_PROMISE_LINE)
  const text = [lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(), ...added].filter(Boolean).join('\n\n')
  return { reply: text + (tail ? `\n\n${tail.trim()}` : ''), removed, added }
}
