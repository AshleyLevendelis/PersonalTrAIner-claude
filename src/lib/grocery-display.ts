// ---------------------------------------------------------------------------
// HOW A SHOPPING LINE IS SHOWN — design 3a/3b, 27 Sep 2026.
//
// Read-only over the store: nothing here writes, and nothing here changes a
// stored quantity, unit or meal reference. It decides what a row SAYS (the
// amount you would pick up, what it is for, which meals it came from) and
// what the stepper's next value would be, so the screen and test:grocery-
// display read the same rules.
// ---------------------------------------------------------------------------

import { lookupIngredient } from '@/lib/food-db'
import type { GroceryItemRow, GroceryCategory, MealRef } from '@/lib/grocery-store'
import { weekdayShort, weekdayLong, dayOfMonth } from '@/lib/day-labels'

/**
 * What each aisle is called — one table, read by the list and by the coach's
 * receipt (they each had their own copy). "Dairy & eggs" since 9 Oct 2026:
 * eggs moved there from the meat aisle (L26), so the label says they are
 * there. The other two-word aisles went to sentence case with it ("Meat &
 * fish", "Dry goods"): three chips in a row in two different cases read as a
 * slip. Wording, so Ashley's to change back.
 */
export const GROCERY_AISLE_LABEL: Record<GroceryCategory, string> = {
  produce: 'Produce',
  meat_fish: 'Meat & fish',
  // "Dairy, eggs & alternatives" since 15 Nov 2026 (his ruling, the coeliac nurse: soy milk under "Dairy & eggs" read
  // as if it held dairy). Plant milks and yoghurts sit beside dairy in the shop and stay in this aisle.
  dairy: 'Dairy, eggs & alternatives',
  dry_goods: 'Dry goods',
  frozen: 'Frozen',
  other: 'Other',
}

/**
 * The line shown when a row is ticked: "Blueberries — in the trolley".
 * It was "{name} is in the trolley", which is wrong for every plural on the
 * list ("blueberries is"). No verb, so it is right for one egg and for eggs.
 */
/** The Undo toast after "Clear" (her ruling 8 Nov 2026, "Undo line"): how many ticked items left the list. */
export function clearedToast(n: number): string {
  return `${n} ticked item${n === 1 ? '' : 's'} cleared`
}

/** The Undo toast after one item is removed: it says which, in the shape of the tick's own line. */
export function removedToast(name: string): string {
  const n = name.trim()
  return `${n.charAt(0).toUpperCase()}${n.slice(1)} — taken off the list`
}

/** The Undo toast after a rebuild: the list was worked out again from the meals. */
export const REBUILT_TOAST = 'List rebuilt from your meals'
/** A rebuild that could not read the list did nothing (8 Nov 2026): said so, with no Undo, because nothing changed. */
export const REBUILD_OFFLINE_TOAST = "No connection, so nothing was rebuilt"

export function trolleyToast(name: string): string {
  const n = name.trim()
  return `${n.charAt(0).toUpperCase()}${n.slice(1)} — in the trolley`
}

/**
 * What the button that builds the list from the meal plan is called.
 *
 * "Build my list" until the plan has put something on it, "Rebuild" after.
 * A brand-new list said "tap Rebuild above" about a list that had never been
 * built (L26). The tap itself stays: the list is never built behind her back
 * (Ashley's standing ruling), so the first build is hers too.
 */
export function buildListLabel(items: Pick<GroceryItemRow, 'source'>[]): 'Build my list' | 'Rebuild' {
  return items.some(i => i.source === 'generated') ? 'Rebuild' : 'Build my list'
}

/**
 * The largest quantity one shopping line will hold. Line items are stored in
 * grams, so this is 100kg of a single ingredient — comfortably past any real
 * shop, and squarely into slipped-decimal-point territory.
 */
export const MAX_GROCERY_QUANTITY = 100_000

/**
 * A COUNTED THING WITH NO UNIT OF ITS OWN — "toilet roll", "bin bags" — typed
 * on the list with no amount. Run 5 of the live test (11 Oct 2026): an
 * unreadable typed line was stored as ONE GRAM and shown "~0g". It is a count
 * now, and a count of one reads "1".
 */
const COUNT_UNIT = 'item'
/**
 * A COUNT IS A COUNT, WHOEVER WROTE IT (QA walk Q2, 11 Dec 2026): the ingredient reader stores "2 lemons" as 2 of
 * unit 'whole', and the list printed "lemon · 2 whole". Either spelling of a count reads as the number alone.
 */
const isCount = (unit: string) => unit === COUNT_UNIT || unit === 'whole'

/**
 * What a line typed into the list's add bar is stored as. A line the reader
 * understood keeps its amount ("200g chicken", "3 bananas"); a line whose
 * amount could not be read ("toilet roll", "milk") is ONE of the thing, never
 * a gram — the reader's own fallback for an unread line is 1 g, which is right
 * for costing a recipe and wrong for a shopping list.
 */
export function typedGroceryAmount(parsed: { name: string; quantity: number; unit: string; unread?: string }): { name: string; quantity: number; unit: string } {
  if (parsed.unread || !(parsed.quantity > 0)) return { name: parsed.name, quantity: 1, unit: COUNT_UNIT }
  return { name: parsed.name, quantity: parsed.quantity, unit: isCount(parsed.unit) ? COUNT_UNIT : parsed.unit }
}

/**
 * WHAT THE COACH ADDS, said as the add bar says it (run 7, L58, 20 Oct 2026): "kitchen roll · 1g". The coach's
 * amount is the model's, and a weight on something that is not a food, or under a gram's worth anybody shops, is
 * not an amount: it is one of them. No amount at all is one of them too (was "1 whole").
 */
export function chatGroceryAmount(item: { name: string; quantity?: number; unit?: string }): { name: string; quantity: number; unit: string } {
  const unit = item.unit?.trim().toLowerCase() ?? ''
  const quantity = typeof item.quantity === 'number' && item.quantity > 0 ? item.quantity : 0
  const weighed = unit === 'g' || unit === 'ml' || unit === 'kg' || unit === 'l'
  if (!unit || !(quantity > 0) || isCount(unit)) return { name: item.name, quantity: quantity > 0 ? quantity : 1, unit: COUNT_UNIT }
  if (weighed && (!lookupIngredient(item.name) || (unit === 'g' || unit === 'ml') && quantity < 5)) return { name: item.name, quantity: 1, unit: COUNT_UNIT }
  return { name: item.name, quantity, unit: item.unit!.trim() }
}

export function formatQuantity(item: Pick<GroceryItemRow, 'quantity' | 'unit'>): string {
  const qty = Number.isInteger(item.quantity) ? item.quantity : Math.round(item.quantity * 10) / 10
  if (isCount(item.unit)) return `${qty}`
  return item.unit === 'g' || item.unit === 'ml' ? `${qty}${item.unit}` : `${qty} ${item.unit}`
}

/** The rounding step a shopper reads a weight in: 5g, 10g, 50g or 100g. */
export function gramStep(grams: number): number {
  return grams >= 1000 ? 100 : grams >= 200 ? 50 : grams >= 20 ? 10 : 5
}

/**
 * A SHOPPING LIST NEVER SHOWS LESS THAN THE MEALS NEED (the Nutrition walk, 18 Nov 2026, finding N5). The row rounded
 * to the NEAREST step, so 270 g read "~250g" and 615 g "~600g": follow the list and the week comes up short. An amount
 * to buy is rounded UP to the step it is bought in. A counted item (2.4 chicken breasts) is rounded up as well, with
 * a quarter of one let go, because pieces vary in size by about that much: 2.2 breasts is two, 2.3 is three. (It was
 * half of one: 1.49 breasts read "1 breast", a third short.)
 */
const PIECE_LEEWAY = 0.25
function upToStep(amount: number, step: number): number {
  return Math.ceil(amount / step - 1e-9) * step
}
function piecesToBuy(grams: number, avgGrams: number): number {
  return Math.max(1, Math.ceil(grams / avgGrams - PIECE_LEEWAY))
}

function purchaseUnitFor(item: Pick<GroceryItemRow, 'display_name' | 'unit'>) {
  if (item.unit !== 'g') return null
  return lookupIngredient(item.display_name)?.purchaseUnit ?? null
}

/**
 * Shopping-friendly display over the stored gram figure — "378g broccoli"
 * isn't how anyone shops. `exact` is the unrounded figure, kept so it is never
 * lost.
 */
export function formatShoppingQuantity(item: Pick<GroceryItemRow, 'display_name' | 'quantity' | 'unit'>): { primary: string; exact: string } {
  const amount = formatAmount(item)
  // A PANTRY ITEM IS BOUGHT AS A BOTTLE OR A JAR (15 Nov 2026, the coeliac nurse: "Olive oil 10 ml" is not something a
  // shop sells). A small amount of an oil, sauce, spice or stock reads as the container, with what the meals use.
  const container = pantryContainer(item)
  if (container) return { primary: `1 ${container} (uses ${amount.primary})`, exact: amount.exact }
  return amount
}

/** Most of a pantry item a week can use and still be "one bottle": above this the amount is shown as an amount. */
const PANTRY_SMALL = 250

/**
 * The container a pantry item is bought in, when the list holds a small amount of it, else null. By the food table's
 * own category (condiments and oils) and the name for the container word. Butter, nut butters and
 * yoghurt are not pantry items here: they are bought by weight.
 */
function pantryContainer(item: Pick<GroceryItemRow, 'display_name' | 'quantity' | 'unit'>): 'bottle' | 'jar' | 'pack' | null {
  if ((item.unit !== 'g' && item.unit !== 'ml') || !(item.quantity > 0) || item.quantity > PANTRY_SMALL) return null
  const entry = lookupIngredient(item.display_name)
  if (!entry) return null
  const isOil = entry.category === 'fat' && /\boil\b/.test(entry.name)
  if (entry.category !== 'condiment' && !isOil) return null
  const name = entry.name
  if (/\b(honey|mustard|paste|pesto|jam|marmalade|mayonnaise|chutney|tahini|miso|coconut oil)\b/.test(name)) return 'jar'
  if (isOil || /\b(vinegar|sauce|tamari|aminos|syrup|ketchup|dressing|extract)\b/.test(name)) return 'bottle'
  return 'pack'
}

/** The amount itself, rounded to how it is bought: the row's figure before any container word. */
function formatAmount(item: Pick<GroceryItemRow, 'display_name' | 'quantity' | 'unit'>): { primary: string; exact: string } {
  const exact = formatQuantity(item)
  // MILLILITRES READ LIKE GRAMS (whole-app QA walk, 7 Nov 2026): "1000ml" sat beside "1kg", the same rounding and the
  // same step the stepper already moves in, with litres from 1,000 ("~1.2L").
  if (item.unit === 'ml') {
    const ml = item.quantity
    const step = gramStep(ml)
    if (ml > 0 && Math.round(ml / step) * step <= 0) return { primary: exact, exact }
    const rounded = upToStep(ml, step)
    const approx = rounded !== ml ? '~' : ''
    const primary = rounded >= 1000 ? `${approx}${(rounded / 1000).toFixed(rounded % 1000 === 0 ? 0 : 1)}L` : `${approx}${rounded}ml`
    return { primary, exact }
  }
  if (item.unit !== 'g') return { primary: exact, exact } // non-gram manual units (e.g. 'rolls') pass through unchanged

  const unit = purchaseUnitFor(item)
  if (unit) {
    const count = piecesToBuy(item.quantity, unit.avgGrams)
    return { primary: `${count} ${unit.label}${count === 1 ? '' : 's'}`, exact }
  }

  const grams = item.quantity
  const step = gramStep(grams)
  // NEVER "~0g" FOR SOMETHING ON THE LIST (run 5, 11 Oct 2026): a few grams
  // round to nothing at a 5 g step, and a line saying to buy none of a thing
  // is not a line. Under one step, the exact figure is the honest one.
  if (grams > 0 && Math.round(grams / step) * step <= 0) return { primary: exact, exact }
  const rounded = upToStep(grams, step)
  const approx = rounded !== grams ? '~' : ''
  const primary = rounded >= 1000
    ? `${approx}${(rounded / 1000).toFixed(rounded % 1000 === 0 ? 0 : 1)}kg`
    : `${approx}${rounded}g`
  return { primary, exact }
}

/**
 * The stepper's readout: the same rounded amount as the row, without the "~"
 * (the exact figure sits beside it) and with a space before the unit.
 */
export function stepperReadout(item: Pick<GroceryItemRow, 'display_name' | 'quantity' | 'unit'>): string {
  // The amount, never the container: a stepper reading "1 bottle" while the grams change would look stuck.
  const { primary } = formatAmount(item)
  return primary.replace(/^~/, '').replace(/^([\d.]+)(kg|g|ml|L)$/, '$1 $2')
}

/** "exact 1,180g" — the stored figure, with thousands separated. */
export function exactLabel(item: Pick<GroceryItemRow, 'quantity' | 'unit'>): string {
  const qty = Number.isInteger(item.quantity) ? item.quantity : Math.round(item.quantity * 10) / 10
  const n = qty.toLocaleString('en-GB')
  if (isCount(item.unit)) return `exact ${n}`
  return item.unit === 'g' || item.unit === 'ml' ? `exact ${n}${item.unit}` : `exact ${n} ${item.unit}`
}

/**
 * The stepper's next stored quantity, or null when that step would reach zero
 * (the minus is then disabled rather than offering an amount nobody can buy).
 *
 * A counted item (broccoli by the head, bananas, eggs) steps one whole unit,
 * converted back to grams through the unit's own average weight — so "2
 * heads" becomes "3 heads", never "2 heads" and a few grams. A weight steps
 * the same amount the row rounds to, from the rounded value, so 1,180g reads
 * 1.2 kg and steps to 1.3 kg. A manual unit ("2 rolls") steps by one.
 */
export function stepQuantity(item: Pick<GroceryItemRow, 'display_name' | 'quantity' | 'unit'>, direction: 1 | -1): number | null {
  const unit = purchaseUnitFor(item)
  let next: number
  if (unit) {
    const count = piecesToBuy(item.quantity, unit.avgGrams)
    next = (count + direction) * unit.avgGrams
  } else if (item.unit === 'g' || item.unit === 'ml') {
    const step = gramStep(item.quantity)
    // From the amount the row shows (rounded up), so one tap moves the number he is looking at by one step.
    next = (upToStep(item.quantity, step) / step + direction) * step
  } else {
    next = Math.round(item.quantity) + direction
  }
  if (!(next > 0) || next > MAX_GROCERY_QUANTITY) return null
  return next
}

const SLOT_LABEL: Record<string, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' }
export function slotLabel(slot: string): string {
  const base = slot.replace(/[_-]?\d+$/, '').toLowerCase()
  return SLOT_LABEL[base] ?? (base.charAt(0).toUpperCase() + base.slice(1))
}

/**
 * What a line is FOR, replacing "from N meals": the meal slots it feeds,
 * most frequent first, up to two — "Lunch ×5", "Lunch ×3 · Dinner ×2".
 * Empty for a line with no meals behind it (added by hand or by the coach).
 */
export function purposeLine(refs: readonly MealRef[]): string {
  const counts = new Map<string, number>()
  for (const r of refs) {
    const label = slotLabel(r.slot)
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([label, n]) => `${label} ×${n}`)
    .join(' · ')
}

/**
 * The meals a line came from, one per line: "Mon · Lunch · Chicken rice bowl".
 *
 * A reference written since 27 Sep 2026 carries its own date, and the weekday
 * is read off that. An older one stores only a DAY OFFSET from the date the
 * list was built, so its weekday is only named when that build date is known;
 * otherwise the line says "Day 1", "Day 2", which is what the offset actually
 * is. Naming weekdays from TODAY would print the wrong day for any list built
 * earlier in the week, and nothing rebuilds the list on its own.
 */
export function mealRefLines(refs: readonly MealRef[], builtOn: string | null): string[] {
  const order = ['breakfast', 'lunch', 'dinner', 'snack']
  const m = builtOn ? DATE.exec(builtOn) : null
  const dateOf = (r: MealRef): string | null => r.date ?? (m ? isoPlus(m, r.day) : null)
  const sorted = [...refs].sort((a, b) => {
    const da = dateOf(a), db = dateOf(b)
    const byDay = da && db ? da.localeCompare(db) : a.day - b.day
    return byDay || order.indexOf(a.slot.replace(/[_-]?\d+$/, '')) - order.indexOf(b.slot.replace(/[_-]?\d+$/, ''))
  })
  return sorted.map(r => {
    const d = dateOf(r)
    const when = d ? weekdayOf(d) : `Day ${r.day + 1}`
    return `${when} · ${slotLabel(r.slot)} · ${r.mealName}`
  })
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/

function isoPlus(m: RegExpExecArray, days: number): string {
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

/** "Mon", from a `YYYY-MM-DD` date — the one formatter the strip and its headings use too. */
export const weekdayOf = weekdayShort

/**
 * The list's own account of which days it covers, for the note under it, read
 * off the rows' dates — so a list that had one day added reads true where
 * "your next 7 days" would not. Null when no row carries a date (a list built
 * before dates were kept), and the screen falls back to its rebuild memo.
 *   a Rebuild from today      "Built from your next 7 days of meals."
 *   one added day             "Built from Friday's meals."
 *   one run, not from today   "Built from 3 days of meals, Fri 18 to Sun 20 Sep."
 *   anything else             "Built from the meals for Fri 18 Sep and Mon 21 to Tue 22 Sep."
 */
export function coverageSentence(dates: readonly string[], today: string): string | null {
  const sorted = [...new Set(dates)].sort()
  if (sorted.length === 0) return null
  const runs: [string, string, number][] = []
  for (const d of sorted) {
    const last = runs[runs.length - 1]
    if (last && isoPlusDays(last[1], 1) === d) { last[1] = d; last[2]++ }
    else runs.push([d, d, 1])
  }
  if (runs.length === 1) {
    const [from, to, n] = runs[0]
    if (from === today) return n === 1 ? "Built from today's meals." : `Built from your next ${n} days of meals.`
    if (n === 1) return `Built from ${weekdayLong(from)}'s meals.`
    return `Built from ${n} days of meals, ${runLabel(from, to)}.`
  }
  const labels = runs.map(([from, to]) => runLabel(from, to))
  return `Built from the meals for ${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}.`
}

/**
 * THE LIST COVERS FEWER DAYS THAN THE PILL SAYS (the testers' report, 4 Dec 2026, S2 #8): "Update list" on Thursday
 * rebuilt from Thursday alone under a "7 days" pill, which reads as a week's shop. True when the list's own dated meal
 * lines cover fewer days than the pill: the hero then says which days, beside the pill. A list with no dated lines says
 * nothing here (the note under the list speaks for it).
 */
export function coverageShortOfHorizon(dates: readonly string[], horizonDays: number, nothingToShop: readonly string[] = []): boolean {
  if (new Set(dates).size === 0) return false
  // A day the build found nothing to shop for (freestyle, eating out, cooked elsewhere) is covered, not missing.
  return new Set([...dates, ...nothingToShop]).size < horizonDays
}

/** "Fri 18 Sep", or a run: "Fri 18 to Sun 20 Sep", "Mon 28 Sep to Sun 4 Oct". */
function runLabel(from: string, to: string): string {
  const month = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })
  const head = (d: string) => `${weekdayShort(d)} ${dayOfMonth(d)}`
  if (from === to) return `${head(from)} ${month(from)}`
  return month(from) === month(to) ? `${head(from)} to ${head(to)} ${month(to)}` : `${head(from)} ${month(from)} to ${head(to)} ${month(to)}`
}

function isoPlusDays(date: string, n: number): string {
  const m = DATE.exec(date)
  return m ? isoPlus(m, n) : date
}

/**
 * WHEN AND OVER HOW MANY DAYS THE LIST WAS LAST REBUILT, on this phone.
 *
 * A meal reference written before 27 Sep 2026 stores only a day OFFSET from
 * the build date, and the list is only ever rebuilt by hand, so the weekday
 * such a meal falls on — and the "next N days" in the note — are only true if
 * the build date is known. This is a note ABOUT the list, kept beside it. The
 * Nutrition tab reads it too, when it adds a day, to date an older list's rows.
 */
export interface GroceryBuildMemo { startDate: string; days: number; /** Days of that build with nothing to shop (grocery-store.ts). */ nothingToShop?: string[] }
const buildMemoKey = (profileId: string) => `fitplan_grocery_built_v1:${profileId}`
export function readGroceryBuildMemo(profileId?: string): GroceryBuildMemo | null {
  if (!profileId) return null
  try {
    const v = JSON.parse(localStorage.getItem(buildMemoKey(profileId)) ?? 'null')
    return v && typeof v.startDate === 'string' && typeof v.days === 'number' ? v : null
  } catch { return null }
}
export function writeGroceryBuildMemo(profileId: string, memo: GroceryBuildMemo): void {
  try { localStorage.setItem(buildMemoKey(profileId), JSON.stringify(memo)) } catch { /* private window — the screen falls back to "Day 1" */ }
}

/**
 * WHAT "SHARE THE LIST" SENDS (his ruling 4 Dec 2026, "Build as recommended", item 6): the items still to buy, as text
 * grouped by aisle in the list's own aisle order, each with the amount the row shows. It sent "My shopping list" and
 * nothing else (app map, GAP-NUT-11). Ticked items are left out: they are in the trolley. Null when nothing is left,
 * so the button is never a way to send an empty message.
 */
export function shareListText(items: readonly Pick<GroceryItemRow, 'display_name' | 'quantity' | 'unit' | 'category' | 'checked'>[]): string | null {
  const left = items.filter(i => !i.checked)
  if (left.length === 0) return null
  const lines = [`Shopping list · ${left.length} item${left.length === 1 ? '' : 's'}`]
  for (const aisle of Object.keys(GROCERY_AISLE_LABEL) as GroceryCategory[]) {
    const inAisle = left.filter(i => (GROCERY_AISLE_LABEL[i.category] ? i.category : 'other') === aisle)
    if (inAisle.length === 0) continue
    lines.push('', GROCERY_AISLE_LABEL[aisle], ...inAisle.map(i => `• ${i.display_name} · ${formatShoppingQuantity(i).primary}`))
  }
  return lines.join('\n')
}
