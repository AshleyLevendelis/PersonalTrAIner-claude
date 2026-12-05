// ---------------------------------------------------------------------------
// A FOOD THE COACH SUGGESTS IS CHECKED AGAINST HIS ALLERGEN RULES (5 Dec 2026, Builder T1's AI testers: the coeliac
// with a tree-nut allergy was told "Have the pizza and enjoy your night!", offered "a slice of toast" before training,
// and a pre-workout supplement with no word about its label). The prompt has said since 4 Dec "with gluten on the list,
// never suggest bread, toast, wraps, pasta ... unless you say 'labelled gluten-free'"; the deployed coach still did.
//
// So the part a rule can see is held in code, beside withoutSafetyPromises (allergy-chat.ts), with the SAME matcher the
// refusal of his own words uses (namedFoodClash: the food list's tags, then the allergen word list):
//   - a sentence telling him to have a food his rules keep out ("Have the pizza") is taken out, and HER SENTENCE of
//     18 Oct 2026 is said instead ("Pizza has gluten in it, and your profile says gluten-free, so I won't suggest it
//     or add it to your meals.");
//   - any other sentence naming such a food with no "gluten-free", "labelled" or "check" beside it keeps its place,
//     and the app's existing label line is added once (the coeliac's for gluten, the honest "filtered, not verified"
//     line for the rest);
//   - a supplement named for someone with an allergen rule gets the traces line ("protein powder" is on it).
// A sentence that already warns ("skip the bread", "has gluten in it", "instead of a wrap") is left alone. Words only:
// no food card is touched here (the card's own refusal is namedFoodClash's).
// ---------------------------------------------------------------------------

import { namedFoodClash, clashSentence } from './named-food-clash'
import { NO_PROMISE_LINE, ALLERGEN_RULES } from './allergy-chat'
import { GLUTEN_LABEL_LINE, TRACES_LABEL_LINE, type AllergyRecord } from './allergies'

/** The sentence already makes it safe to read: a "-free" version, a label, a check of the pack. */
const QUALIFIED = /\b(?:gluten|wheat|nut|peanut|tree[- ]nut|dairy|milk|lactose|egg|soy|soya|sesame|fish|shellfish|celery|mustard|lupin|sulphite|oat|allergen)[- ]free\b|\blabell?ed\b|\blabels?\b|\bcertified\b|\bGF\b|\bmay contain\b|\bcheck\s+(?:the\s+|its\s+|each\s+)?(?:ingredients|pack|packaging|tub|tin|box)\b/i
/** Words that are not a food suggested: his condition or allergy named, gluten itself, "wrap up" the verb. */
const NOT_A_FOOD = /\b(?:coeliac|celiac)(?:\s+disease)?\b|\bgluten\b|\b(?:tree[- ]?|pea)?nuts?\s+allerg\w*|\ballerg\w*\s+to\s+\w+(?:\s+nuts?)?|\bwrap(?:s|ped|ping)?\s+(?:up|it|things|this|that|everything)\b/gi
/** The sentence warns rather than suggests ("skip the toast", "instead of a wrap", "pizza has gluten in it"). */
const WARNS = /n't\b|\b(?:not|never|avoid|skip|steer\s+clear|swap|instead|rather\s+than|without|no|won't|contains?|in\s+it)\b/i
/** An outright "have it": the sentence starts by telling him to eat or order it. */
const OUTRIGHT = /^\s*(?:just\s+|so\s+|go\s+on,?\s+)?(?:have|go\s+for|order|grab|get|enjoy|eat|tuck\s+into|treat\s+yourself\s+to)\b/i
/** A supplement, whose allergens only its label can say. */
const SUPPLEMENT = /\b(?:protein\s+powder|whey|pre-?workouts?|beta-?alanine|creatine|bcaas?|mass\s+gainer|protein\s+shakes?|supplements?|electrolyte\s+(?:tabs|tablets|powder)|energy\s+gels?)\b/i
/** "Toast" in a coach's food suggestion is bread; the food list's prose reader skips it as the verb ("toast the seeds"). */
const TOAST = /\b(?<!white |wholemeal |brown |french |granary |rye )toast\b(?!\s+(?:the|your|some|it|them|lightly|until)\b)/gi

const MARKER = /\[[A-Z_]+[:\]]/
/** The app's own allergen sentences (named-food-clash.ts): a refusal, or the question about which kind a food is. */
const APP_SPOKE = /\bso I (?:won't suggest|need to know before I suggest)\b/

function unitsOf(reply: string): string[] {
  const out: string[] = []
  for (const part of reply.split(/(\n+)/)) {
    if (!part) continue
    if (/^\n+$/.test(part) || /^\s*(?:\d+[.)]|[-•*])\s+/.test(part)) { out.push(part); continue }
    out.push(...(part.match(/[^.!?]+[.!?]*\s*/g) ?? [part]))
  }
  return out
}

export interface AllergenSuggestionResult { reply: string; removed: string[]; added: string[] }

/**
 * The coach's reply with an outright "have the pizza" replaced by her sentence and the label line added where it names
 * a food or supplement his allergen rules care about; unchanged when no allergen rule is on or nothing applies.
 */
export function withAllergenFoodsChecked(reply: string, restrictions: readonly string[], allergies: readonly AllergyRecord[] = []): AllergenSuggestionResult {
  const none = { reply, removed: [], added: [] }
  const rules = restrictions.filter(r => ALLERGEN_RULES.includes(r))
  if (!reply || rules.length === 0) return none
  // The app has already spoken about his allergens this turn (her refusal, or the "which kind?" question): its words stand.
  if (APP_SPOKE.test(reply)) return none
  const tail = reply.match(/(?:\s*\[[A-Z_]+(?::[^\]]*)?\])+\s*$/)?.[0] ?? ''
  const body = tail ? reply.slice(0, reply.length - tail.length) : reply
  const removed: string[] = []
  // Her sentence goes first, where the "have it" was; label lines go at the end.
  const first: string[] = []
  const lines: string[] = []
  const add = (to: string[], line: string) => { if (!first.includes(line) && !lines.includes(line) && !reply.includes(line)) to.push(line) }
  const kept = unitsOf(body).filter(u => {
    if (!u.trim() || MARKER.test(u) || QUALIFIED.test(u)) return true
    // A supplement's allergens are on its label whatever else the sentence says ("look for stim-free ones").
    if (SUPPLEMENT.test(u)) add(lines, TRACES_LABEL_LINE)
    if (WARNS.test(u)) return true
    const clash = namedFoodClash(u.replace(NOT_A_FOOD, ' ').replace(TOAST, 'white toast'), [...rules])
    if (clash?.allergen && clash.restriction) {
      const food = clash.food === 'white toast' && !/white toast/i.test(u) ? 'toast' : clash.food
      if (OUTRIGHT.test(u)) {
        removed.push(u.trim())
        add(first, clashSentence({ ...clash, food }, allergies))
        return false
      }
      add(lines, clash.restriction === 'gluten-free' ? GLUTEN_LABEL_LINE : NO_PROMISE_LINE)
    }
    return true
  })
  if (removed.length === 0 && first.length === 0 && lines.length === 0) return none
  const text = [...first, kept.join('').replace(/\n{3,}/g, '\n\n').trim(), ...lines].filter(Boolean).join('\n\n')
  return { reply: text + (tail ? `\n\n${tail.trim()}` : ''), removed, added: [...first, ...lines] }
}
