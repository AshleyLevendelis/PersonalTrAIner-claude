import { isEatenEvent, type MealEventRecord, type MealSlotName } from './meal-store'
import type { WaterLogRow } from './water-store'

// ---------------------------------------------------------------------------
// TAKE A LOGGED MEAL, FOOD OR WATER BACK OFF, FROM THE CHAT (Batch 2 item 1, 4 Dec 2026; the app inventory GAP-CHT-09 /
// GAP-CHT-03). The screen takes a meal off with its row's circle and water with the last log's Undo; the coach could do
// neither ("coach cannot unlog a meal or water entry once the 10-minute receipt Undo has passed").
//   - WHAT, FROM TODAY'S OWN LOG: the meal ledger's eaten events and today's water entries, never a name the model
//     offers (the 15 Sep rule).
//   - WHICH, FROM HIS WORDS: a meal by its slot ("lunch") or words of its name ("the protein shake"); water by its
//     amount ("the 500 ml") or "the last". One candidate is that one; several are asked about by name (his "Undo line"
//     pattern: two candidates ask which).
//   - TODAY ONLY, like both screens.
// ---------------------------------------------------------------------------

export type LogRemoveDecision =
  | { kind: 'meal'; events: MealEventRecord[]; line: string }
  | { kind: 'water'; row: WaterLogRow; rows: WaterLogRow[]; line: string }
  | { kind: 'ask'; say: string }

const SLOTS: MealSlotName[] = ['breakfast', 'lunch', 'dinner', 'snack']
const SLOT_WORD: Record<MealSlotName, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' }
const STOP = new Set(['the', 'a', 'an', 'my', 'of', 'that', 'this', 'i', 'it', 'off', 'take', 'remove', 'delete', 'log', 'logged', 'unlog', 'had', 'ate', 'eaten', 'meal', 'food', 'entry', 'today', 'please', 'by', 'mistake', 'accidentally', 'didn', 't', 'did', 'not', 'from', 'out', 'undo', 'and', 'for', 'to', 'was', 'wrong', 'one', 'last', 'just', 'eat', 'thing', 'thanks', 'can', 'you', 'could', 'meals', 'snacks', 'leftovers'])

// The meal store's own reading of "eaten" (a swapped-in meal counts too, the lead's fourth review).
const eatenOnly = (e: MealEventRecord) => isEatenEvent(e)

function mealLine(e: MealEventRecord): string {
  return `${e.slot ? `${SLOT_WORD[e.slot]}: ` : ''}${e.mealName} · ${Math.round(e.macros?.kcal ?? 0)} kcal`
}
function waterLine(r: WaterLogRow): string {
  const t = new Date(r.created_at)
  const at = Number.isNaN(t.getTime()) ? '' : ` at ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`
  return `${r.amount_ml} ml of water${at}`
}

const COUNT_WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, both: 2 }
/**
 * HOW MANY WATER ENTRIES HE NAMED (AI testers, 5 Dec 2026: "undo the last 3 waters" became a -750 ml log, the coach's
 * guess at 250 a tap): "the last 3 waters", "my last two", "both waters". Null when he named no count. An amount in ml is
 * never a count.
 */
export function waterCountHeNamed(said: string): number | null {
  const t = said.toLowerCase()
  const num = /\b(?:last|latest|those|these|the|my)\s+(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)\b(?!\s*(?:ml|l|litres?|liters?)\b)/.exec(t)
    ?? /\b(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|both)\s+(?:waters|water entries|glasses|cups)\b/.exec(t)
  if (!num) return null
  const n = /^\d+$/.test(num[1]) ? Number(num[1]) : COUNT_WORDS[num[1]]
  return n >= 2 ? n : null
}

/** "logged it twice, take one off": he wants ONE copy off, the other kept. */
const ONE_COPY = /\b(?:twice|two times|double(?:d)?|duplicate[ds]?|again)\b[\s\S]*\b(?:one|the extra|the duplicate|the second|a copy)\b|\b(?:one of (?:them|the two)|the extra one|the duplicate|one copy)\b/

function wordsOf(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w))
}

function listOf(xs: string[]): string {
  return xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`
}

/** Water amounts in his words, in ml ("500ml", "half a litre" is not read: an amount is a number). */
function amountsIn(text: string): number[] {
  const out: number[] = []
  for (const m of text.toLowerCase().matchAll(/(\d+(?:\.\d+)?)\s*(ml|l|litres?|liters?)\b/g)) out.push(Math.round(Number(m[1]) * (m[2] === 'ml' ? 1 : 1000)))
  return out
}

/**
 * THE SLOT HE NAMES AS THE THING TO TAKE OFF (the lead's review, 5 Dec 2026): "lunch leftovers for dinner, take dinner
 * off" means dinner, never the first slot word in the sentence. A slot right after a removal verb, or right before
 * "off", wins; else the one slot he names; two or more with neither is no slot (asked about).
 */
function slotHeNamed(said: string): MealSlotName | null {
  const t = said.toLowerCase()
  const s = '(breakfast|lunch|dinner|snack)'
  const verb = new RegExp(`\\b(?:take|remove|delete|unlog|undo|scrap|drop|clear)\\s+(?:off\\s+)?(?:my|the|that|this|today'?s)?\\s*${s}\\b`).exec(t)
  if (verb) return verb[1] as MealSlotName
  const off = new RegExp(`\\b${s}\\s+(?:off|out)\\b`).exec(t)
  if (off) return off[1] as MealSlotName
  const named = [...new Set(SLOTS.filter(x => new RegExp(`\\b${x}\\b`).test(t)))]
  return named.length === 1 ? named[0] : null
}

/**
 * Which log his words mean. HIS WORDS DECIDE (the 15 Sep rule): the slot, the dish's words and the water amount are
 * read from what he said; the model's `item` only breaks a tie between candidates his words leave, never overrides
 * them ("take my dinner off" with the model's "lunch" is dinner; "the 500" with the model's 250 is the 500).
 */
export function decideLogRemove(input: { what: 'meal' | 'water'; item: string; userSaid: string; events: readonly MealEventRecord[]; water: readonly WaterLogRow[] }): LogRemoveDecision {
  const said = (input.userSaid ?? '').toLowerCase()
  const item = (input.item ?? '').toLowerCase()
  if (input.what === 'water') {
    const rows = [...input.water].sort((a, b) => a.created_at.localeCompare(b.created_at))
    if (rows.length === 0) return { kind: 'ask', say: "I can't see any water logged today." }
    const pick = (r: WaterLogRow): LogRemoveDecision => ({ kind: 'water', row: r, rows: [r], line: waterLine(r) })
    // A COUNT IS CHECKED AGAINST WHAT IS REALLY LOGGED: the last N entries as they are, or asked when there are fewer.
    const count = waterCountHeNamed(said)
    if (count != null) {
      if (rows.length < count) return { kind: 'ask', say: `I can only see ${rows.length === 1 ? 'one water entry' : `${rows.length} water entries`} today: ${listOf(rows.map(waterLine))}. Which should come off?` }
      const last = rows.slice(-count)
      const total = last.reduce((a, r) => a + r.amount_ml, 0)
      return { kind: 'water', row: last[last.length - 1], rows: last, line: `the last ${count} water entries (${last.map(r => `${r.amount_ml} ml`).join(' + ')} = ${total} ml)` }
    }
    const his = amountsIn(said)
    if (his.length > 0) {
      const amount = his[his.length - 1]
      const at = rows.filter(r => r.amount_ml === amount)
      if (at.length >= 1) return pick(at[at.length - 1])
      return { kind: 'ask', say: `I can't see ${amount} ml logged today. Which one: ${listOf(rows.map(waterLine))}?` }
    }
    if (/\b(?:last|latest|most recent|just)\b/.test(said) || rows.length === 1) return pick(rows[rows.length - 1])
    // Only now does the model's amount count: one of several, never against his.
    const tie = amountsIn(item)
    if (tie.length > 0) { const at = rows.filter(r => r.amount_ml === tie[0]); if (at.length >= 1 && new Set(at.map(r => r.amount_ml)).size === 1 && at.length === 1) return pick(at[0]) }
    return { kind: 'ask', say: `Which water entry: ${listOf(rows.map(waterLine))}?` }
  }
  const eaten = input.events.filter(eatenOnly)
  if (eaten.length === 0) return { kind: 'ask', say: "I can't see any meals logged today." }
  const slot = slotHeNamed(said)
  let cands = slot ? eaten.filter(e => e.slot === slot) : eaten
  if (slot && cands.length === 0) return { kind: 'ask', say: `I can't see ${slot} logged today. Which one: ${listOf(eaten.map(mealLine))}?` }
  const hisWords = wordsOf(said).filter(w => !SLOTS.includes(w as MealSlotName))
  const byHisName = cands.filter(e => hisWords.some(w => e.mealName.toLowerCase().includes(w)))
  if (byHisName.length > 0) cands = byHisName
  // His words name something that is not on today's log: asked, never guessed from the model's item.
  else if (!slot && hisWords.length > 0) return { kind: 'ask', say: `I can't see that on today's log. Which one: ${listOf(eaten.map(mealLine))}?` }
  const same = (xs: MealEventRecord[]) => xs.every(e => e.slot === xs[0].slot && e.mealName === xs[0].mealName)
  if (cands.length > 1 && !same(cands)) {
    // A tie his words leave: the model's item may settle it (its slot, or words of a dish), never widen it.
    const itemSlot = SLOTS.find(x => new RegExp(`\\b${x}\\b`).test(item))
    const itemWords = wordsOf(item).filter(w => !SLOTS.includes(w as MealSlotName))
    const byItem = cands.filter(e => (itemSlot ? e.slot === itemSlot : true) && (itemWords.length === 0 || itemWords.some(w => e.mealName.toLowerCase().includes(w))))
    if ((itemSlot || itemWords.length > 0) && byItem.length > 0 && same(byItem)) cands = byItem
  }
  // A slot logged twice (a double tap) is one meal to him: both copies go, as the row's circle takes off every copy.
  if (cands.length > 1 && !same(cands)) return { kind: 'ask', say: `Which one: ${listOf(cands.map(mealLine))}?` }
  // ...UNLESS HE SAYS IT WENT ON TWICE AND ONE SHOULD COME OFF (AI testers, 5 Dec 2026: "I logged my lunch twice by
  // accident, take one off"): the latest copy comes off and the meal stays eaten once.
  if (cands.length > 1 && ONE_COPY.test(said)) {
    const latest = [...cands].sort((a, b) => String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')))[cands.length - 1]
    return { kind: 'meal', events: [latest], line: `${mealLine(latest)} (one of the ${cands.length} logged; the other stays)` }
  }
  return { kind: 'meal', events: cands, line: mealLine(cands[0]) + (cands.length > 1 ? ` (logged ${cands.length} times)` : '') }
}

export const LOG_REMOVE_WORDS = {
  lead: (line: string) => `Take ${line} off today's log?`,
  done: (line: string) => `Taken off: ${line}.`,
  failed: "I couldn't take that off. It's still logged.",
  undoFailed: "I couldn't put that back.",
  undoStale: "That's been logged again since, so I left it as it is.",
  undoCantRead: "I couldn't read today's log just now, so nothing was put back. Try Undo again in a moment.",
}
