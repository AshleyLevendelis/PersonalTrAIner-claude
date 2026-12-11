// ---------------------------------------------------------------------------
// LOGGING FOOD OR A DRINK YOURSELF, from Nutrition (batch 1, 4 Dec 2026).
//
// Ashley: "The user is not always going to go to the chat to say, hey, I log an apple, or log a banana, or log a cup
// of coffee. It may just want to go into the app and add it itself." His approval of the design the same day,
// "Build as shown": a food goes under the meal he picks; an unlisted food may be logged with numbers he types
// (calories required, the rest optional). Design: docs/design/logging/.
//
// Pure: what can be searched, the amounts each food is said in, what an amount costs, how an extra is named in the
// ledger and read back. The write is meal-store's logExtraFood, the same ledger and queue the chat's log_meal uses,
// so the coach's totals see it. Only foods the app can COST are searched (the MealFoodAddSheet rule): a free-text box
// would let him type something nothing can count.
// ---------------------------------------------------------------------------

import { FOOD_DB } from './food-db'
import type { MealMacros, MealSlotName } from './meal-store'

/** One amount a food is said in: grams, or one of the food's own pieces ("medium" banana = 118 g, a cup of coffee). */
export interface AmountUnit {
  key: string
  /** How a row says one of it: "banana (118 g)", "cup (237 g)", "grams". */
  label: string
  /** Grams in one of it; 1 for grams. */
  grams: number
}

/** The quick chips: everyday things people log without searching. Each names a food in the table and its usual unit. */
export const QUICK_FOODS: readonly { label: string; food: string; unit: string }[] = [
  { label: 'Coffee', food: 'black coffee', unit: 'cup' },
  { label: 'Tea', food: 'tea', unit: 'mug' },
  { label: 'Apple', food: 'apple', unit: 'medium' },
  { label: 'Banana', food: 'banana', unit: 'medium' },
  { label: 'Glass of milk', food: 'milk semi skimmed', unit: 'glass' },
  { label: 'Protein bar', food: 'protein bar generic', unit: 'whole' },
]

const SIZE_WORDS = new Set(['small', 'medium', 'large', 'whole', 'mini'])

/** The piece a bare food name means ("1 banana", "1 sausage roll"): medium, else whole, else its first size. */
function defaultPiece(foodName: string): string | null {
  const keys = Object.keys(findFood(foodName)?.units ?? {})
  return keys.includes('medium') ? 'medium' : keys.includes('whole') ? 'whole' : keys.find(k => SIZE_WORDS.has(k)) ?? null
}

export function findFood(name: string) {
  const n = name.trim().toLowerCase()
  return FOOD_DB.find(f => f.name === n)
}

/** Foods the app can count whose name or alias holds what he typed; nothing under two letters. */
export function searchFoods(query: string, limit = 8): string[] {
  const q = query.trim().toLowerCase()
  if (q.length < 2) return []
  const starts: string[] = []
  const holds: string[] = []
  for (const f of FOOD_DB) {
    if (f.name.startsWith(q) || f.aliases.some(a => a.toLowerCase().startsWith(q))) starts.push(f.name)
    else if (f.name.includes(q) || f.aliases.some(a => a.toLowerCase().includes(q))) holds.push(f.name)
  }
  return [...starts, ...holds].slice(0, limit)
}

/** The food's own pieces first (how a person says it), then grams. */
export function amountUnits(foodName: string): AmountUnit[] {
  const f = findFood(foodName)
  if (!f) return []
  const pieces = Object.entries(f.units ?? {}).map(([key, grams]) => ({
    key,
    label: `${SIZE_WORDS.has(key) ? `${key === 'whole' ? '' : `${key} `}${f.name}`.trim() : key} (${Math.round(grams)} g)`,
    grams,
  }))
  return [...pieces, { key: 'g', label: 'grams', grams: 1 }]
}

/**
 * THE PICKER'S CHIPS: one chip per weight (QA walk Q2, 11 Dec 2026). Chicken breast offered "chicken breast (120 g)",
 * "breast (120 g)" and "fillet (120 g)", three names for one piece (38 foods do this). Names of the same weight are one
 * chip, the selected one kept. Costing still reads every name (`amountUnits`), so a saved "fillet" still costs.
 */
export function pickerUnits(foodName: string, selected?: string): AmountUnit[] {
  const units = amountUnits(foodName)
  const byWeight = new Map<number, AmountUnit>()
  for (const u of units) {
    const w = u.key === 'g' ? -1 : Math.round(u.grams)
    const held = byWeight.get(w)
    if (!held || (u.key === selected && held.key !== selected)) byWeight.set(w, u)
  }
  const kept = new Set([...byWeight.values()].map(u => u.key))
  return units.filter(u => kept.has(u.key))
}

/** What a food opens on: its usual piece, else 100 g. */
export function defaultAmount(foodName: string, preferredUnit?: string): { amount: number; unit: string } {
  const units = amountUnits(foodName)
  if (preferredUnit && units.some(u => u.key === preferredUnit)) return { amount: 1, unit: preferredUnit }
  const f = findFood(foodName)
  const pack = f?.purchaseUnit?.label
  const byPack = pack ? units.find(u => u.key !== 'g' && Math.abs(u.grams - (f?.purchaseUnit?.avgGrams ?? -1)) < 1) : undefined
  const piece = byPack ?? units.find(u => u.key !== 'g')
  return piece ? { amount: 1, unit: piece.key } : { amount: 100, unit: 'g' }
}

/** The step a −/+ moves by: half a piece, or 10 grams. */
export function amountStep(unit: string): number {
  return unit === 'g' ? 10 : 0.5
}

const round1 = (n: number) => Math.round(n * 10) / 10

/** What an amount of a food costs, from the food table; null for a food or unit it does not know, or no amount. */
export function costFood(foodName: string, amount: number, unit: string): { grams: number; macros: MealMacros } | null {
  const f = findFood(foodName)
  const u = amountUnits(foodName).find(x => x.key === unit)
  if (!f || !u || !Number.isFinite(amount) || amount <= 0) return null
  const grams = Math.round(amount * u.grams)
  const k = grams / 100
  return {
    grams,
    macros: { kcal: Math.round(f.per100g.kcal * k), protein: round1(f.per100g.protein * k), carbs: round1(f.per100g.carbs * k), fat: round1(f.per100g.fat * k) },
  }
}

const cap = (s: string) => s.replace(/^./, c => c.toUpperCase())
const amountWord = (n: number) => (Number.isInteger(n) ? String(n) : n === 0.5 ? '½' : String(round1(n)))

/** How the amount reads: "1 banana", "½ cup", "150 g". */
export function amountLabel(foodName: string, amount: number, unit: string): string {
  if (unit === 'g') return `${Math.round(amount)} g`
  const f = findFood(foodName)
  // THE SIZE IS SAID unless it is the one a bare name means (batch 1 review: "2 large eggs" came back from an edit as
  // medium): "1 banana", "2 large eggs", "1 small cappuccino", "1 mini sausage roll", "2 cups".
  const piece = SIZE_WORDS.has(unit) && f ? (unit === defaultPiece(f.name) ? f.name : `${unit} ${f.name}`) : unit
  return `${amountWord(amount)} ${amount > 1 ? plural(piece) : piece}`
}

/**
 * MORE THAN ONE IS PLURAL (QA walk Q3, 11 Dec 2026): three slices of pizza read "Log 3 slice · 825 kcal", "Pizza · 3
 * slice" on the meal and in the read-back line. The last word takes the plural; a word already ending in s is left
 * as it is (it may be a food's own name, "hummus"), and readExtraName reads either back.
 */
// Words that stay as they are: fish and mass nouns ("2 salmon", "2 bacon"), a food name ending in how it is cooked
// ("2 sweet potato baked"), and the kitchen's own short forms ("2 tbsp").
const NO_PLURAL = new Set(['bacon', 'fish', 'cod', 'salmon', 'haddock', 'mackerel', 'trout', 'tilapia', 'bass', 'lemongrass',
  'generic', 'baked', 'boiled', 'raw', 'weetabix', 'okra', 'fennel', 'anise', 'sirloin', 'tbsp', 'tsp'])
const IRREGULAR: Record<string, string> = { half: 'halves', chilli: 'chillies', glass: 'glasses' }
function plural(piece: string): string {
  return piece.replace(/(\w+)$/, w => {
    const k = w.toLowerCase()
    if (IRREGULAR[k]) return IRREGULAR[k]
    if (/s$/.test(k) || NO_PLURAL.has(k)) return w
    return /(x|ch|sh|tomato|potato)$/.test(k) ? `${w}es` : /[^aeiou]y$/.test(k) ? `${w.slice(0, -1)}ies` : `${w}s`
  })
}
function singular(piece: string): string[] {
  const m = piece.match(/(\w+)$/)
  if (!m) return [piece]
  const w = m[1], head = piece.slice(0, piece.length - w.length)
  const irregular = Object.entries(IRREGULAR).find(([, pl]) => pl === w.toLowerCase())?.[0]
  const forms = [...(irregular ? [irregular] : []), w.replace(/ies$/i, 'y'), w.replace(/es$/i, ''), w.replace(/s$/i, '')]
  return [piece, ...forms.filter(x => x !== w).map(x => head + x)]
}

/**
 * THE LEDGER NAME OF AN EXTRA: "Banana · 1 banana". The meal_events row has a name and macros and nothing else, so
 * the amount travels in the name, in a shape readExtraName reads back for the edit sheet. A typed food is named
 * "<name> · your numbers", which reads back as not a table food (its numbers cannot be re-costed).
 */
const OWN_NUMBERS = 'your numbers'
export function extraName(foodName: string, amount: number, unit: string): string {
  return `${cap(foodName)} · ${amountLabel(foodName, amount, unit)}`
}
export function ownExtraName(name: string): string {
  return `${name.trim()} · ${OWN_NUMBERS}`
}

/** An extra's name read back: the table food and its amount, or null for a typed food (or a name it cannot read). */
export function readExtraName(mealName: string): { food: string; amount: number; unit: string } | null {
  const at = mealName.lastIndexOf(' · ')
  if (at < 0) return null
  const food = findFood(mealName.slice(0, at))
  const said = mealName.slice(at + 3).trim()
  if (!food) return null // "your numbers" never reads as an amount below, so his own food always comes back null
  const grams = said.match(/^(\d+(?:\.\d+)?) g$/)
  if (grams) return { food: food.name, amount: Number(grams[1]), unit: 'g' }
  const m = said.match(/^(½|\d+(?:\.\d+)?) (.+)$/)
  if (!m) return null
  const amount = m[1] === '½' ? 0.5 : Number(m[1])
  const units = amountUnits(food.name).filter(u => u.key !== 'g')
  const bare = defaultPiece(food.name)
  for (const word of singular(m[2])) {
    const unit = units.find(u => u.key === word)
      ?? units.find(u => SIZE_WORDS.has(u.key) && word === `${u.key} ${food.name}`)
      ?? (word === food.name && bare ? units.find(u => u.key === bare) : undefined)
    if (unit) return { food: food.name, amount, unit: unit.key }
  }
  return null
}

/** Which meal a log opens on, by the clock: breakfast to 10:30, lunch to 14:30, a snack to 17:00, dinner to 21:00. */
export function defaultSlotFor(minutesIntoDay: number): MealSlotName {
  if (minutesIntoDay < 10 * 60 + 30) return 'breakfast'
  if (minutesIntoDay < 14 * 60 + 30) return 'lunch'
  if (minutesIntoDay < 17 * 60) return 'snack'
  if (minutesIntoDay < 21 * 60) return 'dinner'
  return 'snack'
}

/**
 * A FOOD HE TYPES THE NUMBERS FOR (his ruling 4 Dec 2026: calories required, the rest optional). A blank macro is
 * 0; anything else must be a number in a range a single item can hold, so a slip ("1100" for "110") is asked about
 * in words rather than saved.
 */
export function readOwnNumbers(input: { name: string; kcal: string; protein: string; carbs: string; fat: string }):
  { ok: true; name: string; macros: MealMacros } | { ok: false; reason: string } {
  const name = input.name.trim()
  if (!name) return { ok: false, reason: 'Give it a name first.' }
  const num = (s: string) => (s.trim() === '' ? 0 : Number(s.replace(',', '.')))
  const kcal = Number(input.kcal.replace(',', '.'))
  if (input.kcal.trim() === '' || !Number.isFinite(kcal) || kcal <= 0) return { ok: false, reason: 'Calories are needed. The rest can stay blank.' }
  if (kcal > 3000) return { ok: false, reason: `${Math.round(kcal)} kcal is more than a whole day for most people. Check the number.` }
  const [protein, carbs, fat] = [num(input.protein), num(input.carbs), num(input.fat)]
  if (![protein, carbs, fat].every(n => Number.isFinite(n) && n >= 0 && n <= 300)) return { ok: false, reason: 'Protein, carbs and fat are grams, from 0 to 300. Leave any you don\'t know blank.' }
  return { ok: true, name, macros: { kcal: Math.round(kcal), protein: round1(protein), carbs: round1(carbs), fat: round1(fat) } }
}

// ---------------------------------------------------------------------------
// RECENT, on this phone: the last things logged here, newest first. A convenience, so localStorage is right for it
// (losing it costs a search, never a number).
// ---------------------------------------------------------------------------
export type RecentItem =
  | { kind: 'food'; food: string; amount: number; unit: string }
  | { kind: 'own'; name: string; macros: MealMacros }

const RECENT_KEY = 'fitplan_recent_foods_v1'
const RECENT_MAX = 6

function recentKey(r: RecentItem): string {
  return r.kind === 'food' ? `food:${r.food}` : `own:${r.name.toLowerCase()}`
}
export function readRecent(): RecentItem[] {
  try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}
export function rememberRecent(item: RecentItem): void {
  try {
    const next = [item, ...readRecent().filter(r => recentKey(r) !== recentKey(item))].slice(0, RECENT_MAX)
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch { /* a recent list is a convenience */ }
}

/** The line the chat opens with for "Ask the coach to estimate it" (his 15 Nov 2026 "estimate when asked"), naming the
 *  meal he picked so the coach's card files it there (food-log-handoff.ts makes it an extra). */
export function estimateAsk(what: string, mealLabel?: string): string {
  return `Can you estimate ${what.trim() || 'what I ate'} and log it${mealLabel ? ` as an extra with my ${mealLabel.toLowerCase()}` : ''}?`
}
