import type { MealEventRecord, MealSlotName } from './meal-store'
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
  | { kind: 'water'; row: WaterLogRow; line: string }
  | { kind: 'ask'; say: string }

const SLOTS: MealSlotName[] = ['breakfast', 'lunch', 'dinner', 'snack']
const SLOT_WORD: Record<MealSlotName, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' }
const STOP = new Set(['the', 'a', 'an', 'my', 'of', 'that', 'this', 'i', 'it', 'off', 'take', 'remove', 'delete', 'log', 'logged', 'unlog', 'had', 'ate', 'eaten', 'meal', 'food', 'entry', 'today', 'please', 'by', 'mistake', 'accidentally', 'didn', 't', 'did', 'not', 'from', 'out', 'undo', 'and', 'for', 'to', 'was', 'wrong', 'one'])

const eatenOnly = (e: MealEventRecord) => e.eventType === 'confirmed' || e.eventType === 'extra'

function mealLine(e: MealEventRecord): string {
  return `${e.slot ? `${SLOT_WORD[e.slot]}: ` : ''}${e.mealName} · ${Math.round(e.macros?.kcal ?? 0)} kcal`
}
function waterLine(r: WaterLogRow): string {
  const t = new Date(r.created_at)
  const at = Number.isNaN(t.getTime()) ? '' : ` at ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`
  return `${r.amount_ml} ml of water${at}`
}

function wordsOf(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w))
}

function listOf(xs: string[]): string {
  return xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`
}

export function decideLogRemove(input: { what: 'meal' | 'water'; item: string; userSaid: string; events: readonly MealEventRecord[]; water: readonly WaterLogRow[] }): LogRemoveDecision {
  const said = `${input.item} ${input.userSaid}`.toLowerCase()
  if (input.what === 'water') {
    const rows = [...input.water].sort((a, b) => a.created_at.localeCompare(b.created_at))
    if (rows.length === 0) return { kind: 'ask', say: "I can't see any water logged today." }
    const ml = /(\d+(?:\.\d+)?)\s*(ml|l|litres?|liters?)\b/.exec(said)
    if (ml) {
      const amount = Math.round(Number(ml[1]) * (ml[2] === 'ml' ? 1 : 1000))
      const at = rows.filter(r => r.amount_ml === amount)
      if (at.length >= 1) return { kind: 'water', row: at[at.length - 1], line: waterLine(at[at.length - 1]) }
      return { kind: 'ask', say: `I can't see ${amount} ml logged today. Which one: ${listOf(rows.map(waterLine))}?` }
    }
    if (/\b(?:last|latest|most recent|just)\b/.test(said) || rows.length === 1) return { kind: 'water', row: rows[rows.length - 1], line: waterLine(rows[rows.length - 1]) }
    return { kind: 'ask', say: `Which water entry: ${listOf(rows.map(waterLine))}?` }
  }
  const eaten = input.events.filter(eatenOnly)
  if (eaten.length === 0) return { kind: 'ask', say: "I can't see any meals logged today." }
  const slot = SLOTS.find(s => new RegExp(`\\b${s}\\b`).test(said))
  const named = wordsOf(input.item || input.userSaid).filter(w => !SLOTS.includes(w as MealSlotName))
  let cands = slot ? eaten.filter(e => e.slot === slot) : eaten
  if (named.length > 0) {
    const byName = cands.filter(e => named.some(w => e.mealName.toLowerCase().includes(w)))
    if (byName.length > 0) cands = byName
    else if (!slot) return { kind: 'ask', say: `I can't see that on today's log. Which one: ${listOf(eaten.map(mealLine))}?` }
  }
  if (cands.length === 0) return { kind: 'ask', say: `I can't see ${slot ?? 'that'} logged today. Which one: ${listOf(eaten.map(mealLine))}?` }
  // A slot logged twice (a double tap) is one meal to him: both copies go, as the row's circle takes off every copy.
  const sameMeal = cands.every(e => e.slot === cands[0].slot && e.mealName === cands[0].mealName)
  if (cands.length > 1 && !sameMeal) return { kind: 'ask', say: `Which one: ${listOf(cands.map(mealLine))}?` }
  return { kind: 'meal', events: cands, line: mealLine(cands[0]) + (cands.length > 1 ? ` (logged ${cands.length} times)` : '') }
}

export const LOG_REMOVE_WORDS = {
  lead: (line: string) => `Take ${line} off today's log?`,
  done: (line: string) => `Taken off: ${line}.`,
  failed: "I couldn't take that off. It's still logged.",
  undoFailed: "I couldn't put that back.",
}
