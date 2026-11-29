// ---------------------------------------------------------------------------
// COOK ONCE, KEEP SOME: the dinner's batch, line by line (runs 7-10, H37, 20 Oct 2026).
//
// Sam's Saturday Bolognese was 153 g mince and Sunday's "Last night's dinner" lunch 205 g: a lunch takes the
// lunch's share of the day, so it can be bigger than the dinner it came from, and the card said only "Cook both
// portions together". Her fix: "cook one batch and keep part; the method and shopping list should say cook X, keep Y".
// This pairs tonight's lines with tomorrow's leftover lines: cook the two together, keep the leftover's.
// ---------------------------------------------------------------------------

import { kitchenLine } from './portion-scaler'

export interface IngredientLine { name: string; quantity: number; unit: string }

export interface CookKeepLine {
  name: string
  unit: string
  /** The whole batch: tonight's portion and tomorrow's together. */
  cook: number
  /** Put aside for tomorrow's lunch. */
  keep: number
}

const key = (l: IngredientLine) => `${l.name.trim().toLowerCase()}|${l.unit.trim().toLowerCase()}`

/**
 * One row per ingredient of the batch, or null when the leftover holds a line tonight's dinner does not (then the
 * card cannot honestly say it is the same batch, and says only the one line it always said).
 */
export function cookAndKeep(dinner: readonly IngredientLine[], keep: readonly IngredientLine[]): CookKeepLine[] | null {
  const kept = new Map<string, number>()
  for (const k of keep) kept.set(key(k), (kept.get(key(k)) ?? 0) + k.quantity)
  const tonight = new Set(dinner.map(key))
  for (const k of kept.keys()) if (!tonight.has(k)) return null
  return dinner.map(d => {
    const k = kept.get(key(d)) ?? 0
    return { name: d.name, unit: d.unit, cook: Math.round((d.quantity + k) * 100) / 100, keep: Math.round(k * 100) / 100 }
  })
}

/** A shopping line, and whether it is the portion kept for tomorrow's lunch (bought tonight, with the dinner). */
export interface ShoppingLine extends IngredientLine { forTomorrow?: true }

/** The lines a meal puts on the shopping list (runs 7-10, H37): ONE BATCH, BOUGHT ONCE. A dinner that feeds tomorrow's
 *  lunch buys tomorrow's portion too, marked `forTomorrow`. A leftover lunch buys nothing when its dinner is shopped
 *  for (on the list, or cooked before the list began); when its dinner is a day NOT on the list, the lunch buys its
 *  own lines, or nothing on the list would. */
export function shoppingLinesOf(
  option: { leftoverFrom?: string; ingredients: readonly IngredientLine[]; keepForTomorrow?: readonly IngredientLine[] },
  dinnerShopped: boolean,
): ShoppingLine[] {
  if (option.leftoverFrom === 'dinner' && dinnerShopped) return []
  const own: ShoppingLine[] = option.ingredients.map(l => ({ ...l }))
  return option.keepForTomorrow ? [...own, ...option.keepForTomorrow.map(l => ({ ...l, forTomorrow: true as const }))] : own
}

/**
 * A BATCH ROW AS A COOK SAYS IT (device test, 29 Nov 2026, W10). The card read "Cook 2 whole egg, keep 1 whole",
 * "Cook 9g curry powder, keep 5g" and "Cook 380g chicken breast, keep 190g": the unit word as a noun, a spice as if it
 * were kept aside, and a RAW weight to keep of food that is kept COOKED (190 g raw is not 190 g on the plate).
 *   - a counted food is counted, both halves: "Cook 3 eggs, keep 1";
 *   - a weighed food (every gram line is weighed raw or dry, his 18 Oct ruling) is cooked by that weight and kept as a
 *     SHARE of the cooked batch: "Cook 380g chicken breast, keep half";
 *   - a seasoning or sauce is left to the method (`isSeasoning`): it goes in the pan, nobody keeps 5 g of curry powder.
 * Null for a row nothing is kept of and for a seasoning, so the card lists only what is put aside.
 */
export function cookKeepWords(row: CookKeepLine, isSeasoning: (name: string) => boolean): string | null {
  if (isSeasoning(row.name)) return null
  const u = row.unit.trim().toLowerCase()
  if (u === 'g' || u === 'ml') {
    const cook = kitchenLine(row.cook, row.unit, row.name)
    return row.keep > 0 ? `Cook ${cook}, keep ${shareWords(row.keep / row.cook)}` : `Cook ${cook}`
  }
  const keep = kitchenLine(row.keep, row.unit, row.name)
  return row.keep > 0 ? `Cook ${kitchenLine(row.cook, row.unit, row.name)}, keep ${keep.replace(/\s.*$/, '')}` : `Cook ${kitchenLine(row.cook, row.unit, row.name)}`
}

/** A share of the cooked batch in words: the nearest of a quarter, a third, half, two thirds, three quarters, else a percent. */
function shareWords(share: number): string {
  const words: [number, string][] = [[1 / 4, 'a quarter'], [1 / 3, 'a third'], [1 / 2, 'half'], [2 / 3, 'two thirds'], [3 / 4, 'three quarters']]
  const near = words.find(([f]) => Math.abs(share - f) <= 0.04)
  return near ? near[1] : `about ${Math.round(share * 100)}%`
}
