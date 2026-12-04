import { isExoticOption, isFamiliarOption, optionMatchesLikedFood, type PoolOption } from './meal-generation'
import { dishKeysFor, dishKeyOf } from './meal-dish-identity'
import { sinksAsStandIn } from './meal-library'
import { lookupIngredient } from './food-db'
import type { MealSlotName } from './meal-store'

// ---------------------------------------------------------------------------
// THE WEEK'S MENU — what the app serves from, out of everything you have (9 Nov 2026)
// ---------------------------------------------------------------------------
// Ashley, 9 Nov 2026: "We need a much deeper pool of meals to choose from not only 14". So a plan holds every dish
// of our library that suits the person, which is far more than the day picker can search: it tries every combination
// of one dish a meal (N^4 days at four meals), which is 2,401 at seven a meal and 10^8 at a hundred.
//
// THE POOL IS WHAT YOU HAVE; THE MENU IS WHAT THE APP SERVES FROM. For each week of the rotation (the seven days
// rotationIndexFor numbers 0-6, so a menu never changes in the middle of a rotation week) up to MENU_SIZE dishes a
// meal are drawn from the pool, and every day of that week is searched over the menu alone. Successive weeks take
// successive dishes in a fixed shuffled order, so the whole pool comes round in turn and no two weeks in a row share
// a dish unless the pool is too small to avoid it. The rotation itself never knew the date: without this, a deep pool
// would serve the same seven days every week and most of it never at all.
//
// What stays the same: a pool no deeper than MENU_SIZE IS its menu (the same object, so every identity shortcut the
// rotation relies on still holds, and today's plans are served exactly as before); a liked dish is on every menu
// (likes come first, his 27 Sep ruling) up to half of it; a dish that breaks a current restriction is never on a
// menu (it would never be served anyway); an edited copy and its base are one dish, so a menu never holds both.
// At most one adventurous cuisine a meal per menu: the cap that kept a pool reading as one way of eating, moved from
// what is stored to what is served together. See docs/plans/deep-meal-pool.md.
// ---------------------------------------------------------------------------

/**
 * Dishes a meal on one week's menu. MEASURED, not chosen (measure:deep-pool): the size whose week costs about what a
 * seven-dish pool cost before, against days on target and different dishes a month.
 */
export const MENU_SIZE = menuSizeOverride() ?? 8

/** measure:deep-pool sizes the menu by environment variable; the app never sets it (no `process` in a browser). */
function menuSizeOverride(): number | null {
  const raw = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.MEAL_MENU_SIZE
  const n = raw ? Number(raw) : NaN
  return Number.isInteger(n) && n >= 3 ? n : null
}

/** Days since the epoch, UTC by construction: the same count meal-rotation's epochDay uses (gate holds them equal). */
function dayNumber(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) return 0
  return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000)
}

/** Which rotation week a date is in: the run of seven days whose rotation index goes 0..6. */
export function menuWeekOf(date: string): number {
  return Math.floor(dayNumber(date) / 7)
}

/** A stable shuffle key, so dishes written in groups (five omelettes together) are spread through the order. */
function shuffleKey(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

type Pools = Partial<Record<MealSlotName, PoolOption[]>>

/** One meal's menu for one week. */
export function menuForSlot(options: readonly PoolOption[], week: number, softLikedFoods: readonly string[] = []): PoolOption[] {
  // One entry per dish: an edited copy shares its base's identity, and the copy (written later, what he asked for)
  // stands for both.
  const keys = dishKeysFor(options as PoolOption[])
  const byDish = new Map<string, PoolOption>()
  for (const o of options) if (!o.breaksRestriction) byDish.set(dishKeyOf(keys, o.name), o)
  const dishes = [...byDish.entries()].sort((a, b) => shuffleKey(a[0]) - shuffleKey(b[0]) || (a[0] < b[0] ? -1 : 1))
  if (dishes.length <= MENU_SIZE) return dishes.map(([, o]) => o)

  // HIS OWN MEALS FIRST (11 Nov 2026, "My usual meals first"): dishes he added or hearted take the first call on the
  // liked half, ahead of dishes that merely contain a liked food. Each group keeps the shuffled order within itself.
  const familiar = dishes.filter(([, o]) => isFamiliarOption(o))
  const likedOnly = softLikedFoods.length > 0 ? dishes.filter(([, o]) => !isFamiliarOption(o) && optionMatchesLikedFood(o, softLikedFoods as string[])) : []
  const likedRoom = Math.floor(MENU_SIZE / 2)
  const chosen: PoolOption[] = []
  let exotic = false
  const take = (o: PoolOption): boolean => {
    if (chosen.includes(o)) return false
    if (isExoticOption(o)) { if (exotic) return false; exotic = true }
    chosen.push(o)
    return true
  }
  // Familiar dishes, then liked ones, each rotating among themselves when there are more than there is room for.
  for (const group of [familiar, likedOnly]) {
    const room = likedRoom - chosen.length
    if (group.length === 0 || room <= 0) continue
    const start = (week * likedRoom) % group.length
    const want = chosen.length + Math.min(room, group.length)
    for (let i = 0; i < group.length && chosen.length < want; i++) take(group[(start + i) % group.length][1])
  }
  // Then the week's window of the shuffled order. Each week starts where a full menu's worth on from the last one,
  // so consecutive weeks do not overlap until the pool is smaller than two menus.
  // SOMEONE WHO EATS MEAT IS FED MEAT, ON THE MENU TOO (the testers' report, 4 Dec 2026, S2 #18): a gluten-free,
  // nut-free meat-eater's pool holds a stand-in dish in four (the pool takes them while a meal is under 30), and the
  // menu drew them like any other: 3 of her 4 meals one day were Quorn, tempeh and vegan mince. The pool says who eats
  // meat or dairy (a vegetarian's never holds meat), so the window takes every real dish before any stand-in (the
  // library's own rule, meal-library.ts sinksAsStandIn). A stand-in dish he likes is already on the menu: the liked half
  // above takes it first.
  const eatsMeat = dishes.some(([, o]) => o.ingredients.some(i => lookupIngredient(i.name)?.tags.contains_meat))
  const eatsDairy = dishes.some(([, o]) => o.ingredients.some(i => lookupIngredient(i.name)?.tags.contains_dairy))
  const sinks = (o: PoolOption) => sinksAsStandIn({ slot: o.slot, name: o.name, ingredients: o.ingredients.map(i => i.name), prep: '', cuisine: '' }, { eatsMeat, eatsDairy })
  const start = ((week * MENU_SIZE) % dishes.length + dishes.length) % dishes.length
  const windowed = dishes.map((_, i) => dishes[(start + i) % dishes.length][1])
  for (const o of [...windowed.filter(o => !sinks(o)), ...windowed.filter(sinks)]) { if (chosen.length >= MENU_SIZE) break; take(o) }
  return chosen
}

const cache = new WeakMap<Pools, Map<string, Pools>>()

/**
 * The menu for the week holding `date`: every meal's menu, or `pools` ITSELF when no meal is deeper than MENU_SIZE.
 * The same inputs return the same object, so a rotation built from a menu is found again by identity.
 */
export function menuFor(pools: Pools, date: string, softLikedFoods: readonly string[] = []): Pools {
  const deep = Object.values(pools).some(opts => (opts?.length ?? 0) > MENU_SIZE)
  if (!deep) return pools
  const week = menuWeekOf(date)
  const key = `${week}\u0000${softLikedFoods.join('\u0001')}`
  let byWeek = cache.get(pools)
  if (!byWeek) { byWeek = new Map(); cache.set(pools, byWeek) }
  const known = byWeek.get(key)
  if (known) return known
  const out: Pools = {}
  for (const [slot, opts] of Object.entries(pools) as [MealSlotName, PoolOption[] | undefined][]) {
    if (!opts) continue
    out[slot] = opts.length > MENU_SIZE ? menuForSlot(opts, week, softLikedFoods) : opts
  }
  byWeek.set(key, out)
  return out
}
