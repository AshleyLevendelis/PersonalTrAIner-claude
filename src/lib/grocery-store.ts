// ---------------------------------------------------------------------------
// VISION-ARCHITECTURE.md §5.3/§5.4 — the one writer for grocery_items.
//
// Local-first, modeled directly on set-log-store.ts's proven pending-queue/
// dead-letter shape (not memory-store's plain-async cut): a shopping
// session checks off and adds items in quick bursts, often standing in a
// shop with patchy signal — exactly the "survive a mid-write connectivity
// drop" problem set-log-store's queue exists to solve, unlike memory's
// "a few writes per chat session" pattern.
//
// One structural difference from set-log-store: there the natural key
// (user, date, exercise, set, warmup) already identifies a row, so the
// server mints the id and reads never need it back. Grocery rows have no
// such compound natural key — a specific row must be addressable for
// edit/check/delete — so the client mints `id` itself (crypto.randomUUID)
// at write time and upserts on that id (`onConflict: 'id'`), giving the
// optimistic local row and the eventual server row the same identity from
// the start. `client_id` is set equal to `id` purely to satisfy the same
// partial-unique-client_id convention every other table uses.
// ---------------------------------------------------------------------------

import { shoppingLinesOf } from './cook-once'
import { readKeptHeldSizes } from './held-sizes-kept'
import { supabase } from './supabase'
import { lookupIngredient, unitToGrams, type FoodCategory } from './food-db'
import type { PoolOption } from './meal-generation'
import { isCookedElsewhere } from './meals-elsewhere'
import { isFreestyle } from './freestyle'
import { serveDates, datesFrom, epochDay, addDays, type MealShape } from './meal-rotation'
import type { MealSlotName } from './meal-store'
import type { MacroTargets } from './types'

export type GroceryCategory = 'produce' | 'meat_fish' | 'dairy' | 'dry_goods' | 'frozen' | 'other'
export type GrocerySource = 'generated' | 'manual' | 'chat'

export interface MealRef {
  /** Days after the date the list was built. Kept for lists built before `date` existed. */
  day: number
  slot: string
  mealName: string
  /**
   * The calendar date the meal is planned for (`YYYY-MM-DD`). Since 27 Sep
   * 2026, when a single upcoming day can be added to the list: an offset needs
   * a build date the store never recorded, and a list covering Saturday and
   * next Wednesday has no single one. Readers prefer this; absent on rows
   * written before it existed.
   */
  date?: string
}

export interface GroceryItemRow {
  id: string
  profile_id: string
  canonical_key: string
  display_name: string
  quantity: number
  unit: string
  category: GroceryCategory
  source: GrocerySource
  meal_refs: MealRef[]
  checked: boolean
  needs_review: boolean
  client_id: string | null
  created_at: string
  /** Soft-delete for a 'generated' row: set by deleteItemLocal instead of removing the row, so a later regenerate doesn't resurrect an ingredient the user deliberately removed. Always hidden from getAllItems. */
  dismissed: boolean
  /** Set by editItemLocal when the user hand-corrects a 'generated' row's name/quantity/unit — a later regenerate refreshes meal_refs only and leaves the user's values alone. */
  user_edited: boolean
}

const PENDING_KEY = 'fitplan_grocery_pending_v1'
const DEAD_LETTER_KEY = 'fitplan_grocery_deadletter_v1'
const MAX_SYNC_ATTEMPTS = 5

interface PendingItem {
  id: string
  profileId: string
  canonicalKey: string
  displayName: string
  quantity: number
  unit: string
  category: GroceryCategory
  source: GrocerySource
  mealRefs: MealRef[]
  checked: boolean
  needsReview: boolean
  createdAt: string
  attempts: number
  dismissed: boolean
  userEdited: boolean
}

interface PendingDelete {
  id: string
  profileId: string
  attempts: number
}

type PendingOp =
  | { kind: 'upsert'; item: PendingItem }
  | { kind: 'delete'; del: PendingDelete }

interface DeadLetterItem {
  op: PendingOp
  reason: 'permanent' | 'max-attempts'
  errorMessage: string
  failedAt: string
}

function hasStorage(): boolean {
  return typeof localStorage !== 'undefined'
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function slugify(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

function opId(op: PendingOp): string {
  return op.kind === 'upsert' ? op.item.id : op.del.id
}

function loadPending(): PendingOp[] {
  if (!hasStorage()) return []
  try {
    const raw = localStorage.getItem(PENDING_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function savePending(ops: PendingOp[]): void {
  if (!hasStorage()) return
  localStorage.setItem(PENDING_KEY, JSON.stringify(ops))
}

function loadDeadLetter(): DeadLetterItem[] {
  if (!hasStorage()) return []
  try {
    const raw = localStorage.getItem(DEAD_LETTER_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveDeadLetter(items: DeadLetterItem[]): void {
  if (!hasStorage()) return
  localStorage.setItem(DEAD_LETTER_KEY, JSON.stringify(items))
}

function moveToDeadLetter(op: PendingOp, error: unknown, reason: DeadLetterItem['reason']): void {
  const errorMessage = (error as { message?: string } | null)?.message ?? String(error)
  saveDeadLetter([...loadDeadLetter(), { op, reason, errorMessage, failedAt: new Date().toISOString() }])
  const id = opId(op)
  savePending(loadPending().filter(o => opId(o) !== id))
}

function classifyError(error: unknown): 'network' | 'permanent' {
  const code = (error as { code?: string } | null)?.code
  return code ? 'permanent' : 'network'
}

let listeners: Array<() => void> = []
function notifyListeners(): void {
  listeners.forEach(fn => fn())
}
/** For UI components that want to re-render when the pending/dead-letter queue changes (e.g. a synced-status chip). Not required for correctness — reads always merge pending state directly. */
export function subscribeGroceryStore(fn: () => void): () => void {
  listeners.push(fn)
  return () => { listeners = listeners.filter(l => l !== fn) }
}

// ---------------------------------------------------------------------------
// Dead-letter surface (audit §3.5) — same trio as set-log-store and
// water-store, so one indicator can read every queue through one shape while
// each store keeps its own key and op format.
// ---------------------------------------------------------------------------

/** Display-friendly summary of a permanently-failed grocery op. */
export interface GroceryDeadLetterSummary {
  clientId: string
  label: string
  reason: DeadLetterItem['reason']
  errorMessage: string
  failedAt: string
}

export function getDeadLetterItems(): GroceryDeadLetterSummary[] {
  return loadDeadLetter().map(i => ({
    clientId: opId(i.op),
    label: i.op.kind === 'upsert'
      ? `${i.op.item.quantity}${i.op.item.unit} ${i.op.item.displayName}`.trim()
      : 'Removed item',
    reason: i.reason,
    errorMessage: i.errorMessage,
    failedAt: i.failedAt,
  }))
}

export function retryDeadLetterItem(clientId: string): void {
  const items = loadDeadLetter()
  const item = items.find(i => opId(i.op) === clientId)
  if (!item) return
  saveDeadLetter(items.filter(i => i !== item))
  const fresh: PendingOp = item.op.kind === 'upsert'
    ? { kind: 'upsert', item: { ...item.op.item, attempts: 0 } }
    : { kind: 'delete', del: { ...item.op.del, attempts: 0 } }
  savePending([...loadPending().filter(o => opId(o) !== clientId), fresh])
  notifyListeners()
  void flushPending()
}

export function discardDeadLetterItem(clientId: string): void {
  saveDeadLetter(loadDeadLetter().filter(i => opId(i.op) !== clientId))
  notifyListeners()
}

// ---------------------------------------------------------------------------
// food-db resolution + category mapping (shared by generation and by the
// chat/manual add paths, so both land on the same canonical_key and merge)
// ---------------------------------------------------------------------------

const CATEGORY_MAP: Record<FoodCategory, GroceryCategory> = {
  veg: 'produce',
  fruit: 'produce',
  protein: 'meat_fish',
  dairy: 'dairy',
  carb: 'dry_goods',
  fat: 'dry_goods',
  condiment: 'dry_goods',
  other: 'other',
}

/**
 * WHICH AISLE, WHEN THE DATABASE CATEGORY ALONE GETS IT WRONG.
 *
 * Fix 4.8 (ux-sweep) moved beans, lentils and protein powder out of the meat
 * aisle. 9 Oct 2026 (the test log's L26) found the rest of it: EGGS under
 * "Meat & Fish", BUTTER under "Dry Goods", and tofu beside the chicken. The
 * map sent every `protein` to the meat aisle and every `fat` to dry goods.
 *
 * The rule now reads the food's own tags, adding none:
 *   - a protein is in Meat & fish only if it IS meat or fish;
 *   - eggs go with dairy (the aisle is labelled "Dairy & eggs");
 *   - every other protein — tofu, tempeh, seitan, Quorn, meat-free mince and
 *     sausages, beans, lentils, protein powder — is dry goods. The table has
 *     six aisles and the database only allows those six (a CHECK constraint),
 *     so there is no "chilled" or "meat-free" aisle to send them to. Decided
 *     unprompted, reversible: dry goods is where the beans and the protein
 *     powder already were;
 *   - a fat made from milk (butter, ghee) is dairy.
 * An aisle only moves on the next rebuild; a row already on a list keeps the
 * aisle it was saved with.
 */
function categoryForEntry(entry: { name: string; category: FoodCategory; tags: { contains_meat?: boolean; contains_pork?: boolean; contains_fish?: boolean; contains_shellfish?: boolean; contains_dairy?: boolean } }): GroceryCategory {
  const t = entry.tags
  if (entry.category === 'protein') {
    if (t.contains_meat || t.contains_pork || t.contains_fish || t.contains_shellfish) return 'meat_fish'
    // Eggs by NAME, not by the egg tag: Quorn is bound with egg and carries
    // the tag, and Quorn is not what "Dairy & eggs" means.
    if (/^egg\b/.test(entry.name)) return 'dairy'
    return 'dry_goods'
  }
  if (entry.category === 'fat' && t.contains_dairy) return 'dairy'
  // FRESH STARCH IS PRODUCE (QA walk, 10 Nov 2026): potatoes, sweet potatoes, plantain and the like are `carb` in the
  // food table and were filed under Dry goods. By name: the table has no fresh/dry flag. Crisps and flakes stay dry.
  if (entry.category === 'carb' && FRESH_STARCH.test(entry.name) && !/\b(chips?|crisps?|flakes?|flour|instant|dried)\b/.test(entry.name)) return 'produce'
  return CATEGORY_MAP[entry.category]
}

/** Starchy foods bought fresh, from the vegetable aisle. */
const FRESH_STARCH = /\b(potato(es)?|sweet potato(es)?|plantains?|yams?|cassava|parsnips?|butternut squash|squash|corn on the cob|sweetcorn cob)\b/

/**
 * WHAT YOU BUY, NOT WHAT IS ON THE PLATE.
 *
 * The food database is cooked-basis for grains ("cooked weight for
 * grains/meat/rice"), which is right for costing a recipe and wrong for a
 * shopping list: a week of rice read "white rice cooked ~650g" (M23, 9 Oct
 * 2026). Nobody buys cooked rice, and 650 g of cooked rice is about 235 g
 * from the bag.
 *
 * For each of these the list shows `name` and multiplies the recipe's cooked
 * grams by `perCooked` — the dry weight that cooks up to one gram.
 *
 * THE FACTOR IS (this table's own kcal per 100 g cooked) / (kcal per 100 g
 * dry, USDA FoodData Central), so the bag weight carries exactly the energy
 * the recipe was costed at. It lands on the usual kitchen figures: rice
 * roughly triples, pasta a bit more than doubles. The dry figures used, per
 * 100 g, as recalled from the USDA tables (a wrong one is a one-line change):
 * white rice 365, brown rice 367, basmati 356, pasta 371, wholewheat pasta
 * 348, gluten-free pasta 357, couscous 376, quinoa 368, egg noodles 384, rice
 * noodles 364, bulgur 342, cornmeal for polenta 362, millet 378, buckwheat
 * 343, pearl barley 352.
 *
 * NOT here: beans and lentils (bought tinned as often as dry, and a tin's
 * drained weight is the cooked weight), meat and fish (raw-versus-cooked is a
 * resolver question with a plan of its own), and gnocchi (bought as it is).
 *
 * THE KEY IS NEVER TOUCHED. `canonical_key` is the database name and is unique
 * per profile; only what the row SAYS and how much it asks for change. The
 * name must still resolve to the same food, because the display layer looks a
 * row's purchase unit up by its name — test:grocery-shopping holds both.
 */
export const AS_BOUGHT: Record<string, { name: string; perCooked: number; key?: string }> = {
  'white rice cooked': { name: 'white rice', perCooked: 0.35 },
  'brown rice cooked': { name: 'brown rice', perCooked: 0.33 },
  // 10 Nov 2026: basmati and couscous follow the home cooking yields in food-db.ts (HOME_YIELD), as the card does.
  'basmati rice cooked': { name: 'basmati rice', perCooked: 0.37 },
  'pasta cooked': { name: 'pasta', perCooked: 0.42 },
  'wholewheat pasta cooked': { name: 'wholewheat pasta', perCooked: 0.4 },
  'gluten free pasta': { name: 'gluten free pasta', perCooked: 0.45 },
  'couscous cooked': { name: 'couscous', perCooked: 0.4 },
  'quinoa cooked': { name: 'quinoa', perCooked: 0.33 },
  'egg noodles cooked': { name: 'egg noodles', perCooked: 0.35 },
  'soba noodles cooked': { name: 'soba noodles', perCooked: 0.29 },
  'rice noodles cooked': { name: 'rice noodles', perCooked: 0.31 },
  'bulgur wheat cooked': { name: 'bulgur wheat', perCooked: 0.24 },
  'polenta cooked': { name: 'polenta', perCooked: 0.23 },
  'millet cooked': { name: 'millet', perCooked: 0.31 },
  'buckwheat cooked': { name: 'buckwheat', perCooked: 0.27 },
  'barley': { name: 'pearl barley', perCooked: 0.35 },
  // THE SAME FOOD WEIGHED ANOTHER WAY (11 Oct 2026). A recipe line that says
  // "75g dry pasta" or "150g raw chicken breast" now reaches its own entry
  // (food-db.ts STATE_TWINS). It is already the bag or pack weight, so it is
  // bought as written, ON THE SAME ROW as its cooked twin (`key`): one "pasta"
  // row, never two.
  'pasta dry': { name: 'pasta', perCooked: 1, key: 'pasta cooked' },
  'wholewheat pasta dry': { name: 'wholewheat pasta', perCooked: 1, key: 'wholewheat pasta cooked' },
  'white rice dry': { name: 'white rice', perCooked: 1, key: 'white rice cooked' },
  'brown rice dry': { name: 'brown rice', perCooked: 1, key: 'brown rice cooked' },
  'basmati rice dry': { name: 'basmati rice', perCooked: 1, key: 'basmati rice cooked' },
  'couscous dry': { name: 'couscous', perCooked: 1, key: 'couscous cooked' },
  'quinoa dry': { name: 'quinoa', perCooked: 1, key: 'quinoa cooked' },
  'egg noodles dry': { name: 'egg noodles', perCooked: 1, key: 'egg noodles cooked' },
  'soba noodles dry': { name: 'soba noodles', perCooked: 1, key: 'soba noodles cooked' },
  'rice noodles dry': { name: 'rice noodles', perCooked: 1, key: 'rice noodles cooked' },
  'red lentils dry': { name: 'red lentils', perCooked: 1, key: 'lentils red' },
  'green lentils dry': { name: 'green lentils', perCooked: 1, key: 'lentils green' },
  'chicken breast raw': { name: 'chicken breast', perCooked: 1, key: 'chicken breast' },
  'chicken thigh raw': { name: 'chicken thigh', perCooked: 1, key: 'chicken thigh' },
  'turkey breast raw': { name: 'turkey breast', perCooked: 1, key: 'turkey breast' },
  'pork loin raw': { name: 'pork loin', perCooked: 1, key: 'pork loin' },
  'cod raw': { name: 'cod', perCooked: 1, key: 'cod' },
  'haddock raw': { name: 'haddock', perCooked: 1, key: 'haddock' },
  'prawns raw': { name: 'prawns', perCooked: 1, key: 'prawns' },
  // BOUGHT RAW (18 Oct 2026, runs 7-10, M64): a cooked weight of a food with a raw or dry twin is bought at the
  // twin's weight by the card's own factor (weighedFactor: the nutrient it holds most of), so the list buys exactly
  // what the card says to weigh. The grain factors above were re-read from it the same day (rice 0.36 -> 0.35). The list was buying
  // "potato boiled" and "sweet potato baked 190g", and cooked meat and fish at their cooked weight. Every food with a
  // raw or dry twin has a row here, held by test:grocery-shopping.
  'potato boiled': { name: 'potatoes', perCooked: 1.14 },
  'potato baked': { name: 'potatoes', perCooked: 1.2, key: 'potato boiled' },
  'potato raw': { name: 'potatoes', perCooked: 1, key: 'potato boiled' },
  'sweet potato baked': { name: 'sweet potato', perCooked: 1.05 },
  'sweet potato raw': { name: 'sweet potato', perCooked: 1, key: 'sweet potato baked' },
  'chicken breast': { name: 'chicken breast', perCooked: 1.38 },
  'chicken thigh': { name: 'chicken thigh', perCooked: 1.32 },
  'turkey breast': { name: 'turkey breast', perCooked: 1.22 },
  'pork loin': { name: 'pork loin', perCooked: 1.24 },
  'cod': { name: 'cod', perCooked: 1.29 },
  'haddock': { name: 'haddock', perCooked: 1.4 },
  'prawns': { name: 'prawns', perCooked: 1.19 },
  'lentils red': { name: 'red lentils', perCooked: 0.32 },
  'lentils green': { name: 'green lentils', perCooked: 0.32 },
}

/**
 * A FOOD IS NAMED ON THE LIST AS A SHOPPER SAYS IT (QA walk Q2, 11 Dec 2026): the food table files foods qualifier last
 * ("milk whole", "lentils red", "chickpeas canned"), and the list printed that. When the name ends in a qualifier and
 * the food has an alias of the same words in the shopper's order ("whole milk"), the list uses the alias. Only the
 * words on screen change: the row's key, and every lookup by name, find the same food.
 */
const TRAILING_QUALIFIER = new Set(['whole', 'skimmed', 'canned', 'light', 'firm', 'silken', 'red', 'green', 'fried', 'fat', 'skim', 'white', '0%', '2%'])
function shopperName(entry: { name: string; aliases?: readonly string[] }): string {
  const words = entry.name.toLowerCase().split(/\s+/)
  if (!TRAILING_QUALIFIER.has(words[words.length - 1])) return entry.name
  const sorted = [...words].sort().join(' ')
  // Only an alias that finds this same food again, so a lookup by the row's name never lands on another food.
  return entry.aliases?.find(a => a.toLowerCase() !== entry.name.toLowerCase() && a.toLowerCase().split(/\s+/).sort().join(' ') === sorted
    && lookupIngredient(a)?.name === entry.name) ?? entry.name
}

export function resolveGroceryTarget(name: string): {
  canonicalKey: string
  displayName: string
  category: GroceryCategory
  needsReview: boolean
  /** Grams, or null when the amount cannot be read ("2 shallots" with no piece weight) — never the bare number. */
  toGrams: (quantity: number, unit: string) => number | null
  /**
   * Grams to BUY for each gram a recipe uses (AS_BOUGHT): 0.36 for rice, 1 for
   * almost everything. Applied ONLY where the grams came from a recipe (the
   * list built from the meal plan). An amount somebody typed or asked the
   * coach for — "500g rice" — is already what they mean to buy.
   */
  asBoughtPerRecipeGram: number
} {
  const trimmed = name.trim()
  const entry = lookupIngredient(trimmed)
  if (entry) {
    const shop = AS_BOUGHT[entry.name]
    return {
      canonicalKey: (shop?.key ?? entry.name).toLowerCase(),
      displayName: shop?.name ?? shopperName(entry),
      category: categoryForEntry(entry),
      needsReview: false,
      toGrams: (quantity, unit) => unitToGrams(entry, unit, quantity, trimmed),
      asBoughtPerRecipeGram: shop?.perCooked ?? 1,
    }
  }
  return {
    canonicalKey: `manual:${slugify(trimmed)}`,
    displayName: trimmed,
    category: 'other',
    needsReview: true,
    toGrams: (quantity, unit) => unitToGrams(null, unit, quantity, trimmed),
    asBoughtPerRecipeGram: 1,
  }
}

// ---------------------------------------------------------------------------
// Reads (read-through: server + pending merged, so the UI always sees its
// own writes even before they've synced)
// ---------------------------------------------------------------------------

function pendingItemToRow(item: PendingItem): GroceryItemRow {
  return {
    id: item.id,
    profile_id: item.profileId,
    canonical_key: item.canonicalKey,
    display_name: item.displayName,
    quantity: item.quantity,
    unit: item.unit,
    category: item.category,
    source: item.source,
    meal_refs: item.mealRefs,
    checked: item.checked,
    needs_review: item.needsReview,
    client_id: item.id,
    created_at: item.createdAt,
    dismissed: item.dismissed,
    user_edited: item.userEdited,
  }
}

function mergePendingForProfile(profileId: string, serverRows: GroceryItemRow[]): GroceryItemRow[] {
  const byId = new Map(serverRows.map(r => [r.id, r]))
  for (const op of loadPending()) {
    if (op.kind === 'upsert') {
      if (op.item.profileId !== profileId) continue
      byId.set(op.item.id, pendingItemToRow(op.item))
    } else {
      if (op.del.profileId !== profileId) continue
      byId.delete(op.del.id)
    }
  }
  return [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at))
}

/** Server + pending merged, including dismissed rows — only the regenerate reconciliation needs to see a dismissed row (to avoid resurrecting it), so this stays module-private rather than a second public read API. */
async function getAllItemsIncludingDismissed(profileId: string, opts: { strict?: boolean } = {}): Promise<GroceryItemRow[]> {
  try {
    const { data, error } = await supabase
      .from('grocery_items')
      .select('*')
      .eq('profile_id', profileId)
      .order('created_at', { ascending: true })
    if (error) throw error
    return mergePendingForProfile(profileId, (data ?? []) as GroceryItemRow[])
  } catch (err) {
    if (opts.strict) throw err
    return mergePendingForProfile(profileId, [])
  }
}

/**
 * All grocery items for a profile — server + pending merged, dismissed rows hidden. Never throws offline: falls back to
 * the pending-only view. `strict` throws instead (8 Nov 2026): the list screen keeps what it shows rather than drop
 * every row the server holds, which read as the list being emptied offline.
 */
export async function getAllItems(profileId: string, opts: { strict?: boolean } = {}): Promise<GroceryItemRow[]> {
  const items = await getAllItemsIncludingDismissed(profileId, opts)
  return items.filter(i => !i.dismissed)
}

// ---------------------------------------------------------------------------
// Writes — all local-first: enqueue, notify, fire-and-forget flush, return
// the resulting row synchronously (no network wait).
// ---------------------------------------------------------------------------

function enqueueUpsert(item: PendingItem): void {
  const ops = loadPending().filter(op => opId(op) !== item.id)
  ops.push({ kind: 'upsert', item })
  savePending(ops)
  notifyListeners()
  void flushPending()
}

function enqueueDelete(id: string, profileId: string): void {
  const ops = loadPending().filter(op => opId(op) !== id)
  ops.push({ kind: 'delete', del: { id, profileId, attempts: 0 } })
  savePending(ops)
  notifyListeners()
  void flushPending()
}

export interface AddItemResult {
  row: GroceryItemRow
  created: boolean
  addedQuantity: number
}

/**
 * Adds one item. `currentItems` is the caller's already-loaded merged view
 * (from getAllItems) — passed in rather than re-fetched so this stays a
 * synchronous, instant local write; the merge-by-canonical_key decision
 * (summing "200g chicken" onto an existing "150g chicken" line) is made
 * against that snapshot, matching saveSet's own natural-key coalesce.
 */
export function addItemLocal(input: {
  profileId: string
  name: string
  quantity: number
  unit: string
  source: GrocerySource
  currentItems: GroceryItemRow[]
}): AddItemResult {
  const target = resolveGroceryTarget(input.name)
  const existing = input.currentItems.find(i => i.profile_id === input.profileId && i.canonical_key === target.canonicalKey)

  // DB has a hard UNIQUE(profile_id, canonical_key) — a match on canonical_key
  // MUST merge into that row, never insert a second one (a same-canonical_key
  // insert would violate the constraint at sync time and silently
  // dead-letter). Same-unit merges sum directly (exact, no conversion loss —
  // the common case for a repeated manual/chat add). A unit mismatch (e.g. a
  // chat add with no stated unit landing on an existing gram-based generated
  // line) normalizes BOTH sides to grams via the shared toGrams conversion
  // and stores the merged row in grams, matching generation's own convention.
  if (existing) {
    const sameUnit = existing.unit === input.unit
    const existingGrams = sameUnit ? existing.quantity : target.toGrams(existing.quantity, existing.unit)
    const addGrams = sameUnit ? input.quantity : target.toGrams(input.quantity, input.unit)
    // AN AMOUNT THAT CANNOT BE READ IS NOT ADDED AS A NUMBER. "Add spinach"
    // (one, no unit) onto a 100 g row used to add ONE GRAM through the old
    // unknown-unit-means-grams default (9 Oct 2026). The row keeps the amount
    // it had and is marked as a rough estimate, which is the screen's own way
    // of saying "tap to set the amount".
    const unreadable = existingGrams == null || addGrams == null
    const existingQuantity = unreadable ? existing.quantity : existingGrams
    const addQuantity = unreadable ? 0 : addGrams
    const item: PendingItem = {
      id: existing.id,
      profileId: input.profileId,
      canonicalKey: existing.canonical_key,
      displayName: existing.display_name,
      quantity: existingQuantity + addQuantity,
      unit: sameUnit || unreadable ? existing.unit : 'g',
      category: existing.category,
      source: existing.source,
      mealRefs: existing.meal_refs,
      checked: existing.checked,
      needsReview: existing.needs_review || unreadable,
      createdAt: existing.created_at,
      attempts: 0,
      dismissed: existing.dismissed,
      userEdited: existing.user_edited,
    }
    enqueueUpsert(item)
    return { row: pendingItemToRow(item), created: false, addedQuantity: addQuantity }
  }

  const item: PendingItem = {
    id: generateId(),
    profileId: input.profileId,
    canonicalKey: target.canonicalKey,
    displayName: target.displayName,
    quantity: input.quantity,
    unit: input.unit,
    category: target.category,
    source: input.source,
    mealRefs: [],
    checked: false,
    needsReview: target.needsReview,
    createdAt: new Date().toISOString(),
    attempts: 0,
    dismissed: false,
    userEdited: false,
  }
  enqueueUpsert(item)
  return { row: pendingItemToRow(item), created: true, addedQuantity: input.quantity }
}

/** A direct hand-edit of name/quantity/unit/category. On a 'generated' row this marks user_edited so a later regenerate refreshes meal_refs only and leaves the user's own values in place, instead of overwriting them with the freshly-aggregated amount. */
export function editItemLocal(current: GroceryItemRow, patch: { displayName?: string; quantity?: number; unit?: string; category?: GroceryCategory }): GroceryItemRow {
  const item: PendingItem = {
    id: current.id,
    profileId: current.profile_id,
    canonicalKey: current.canonical_key,
    displayName: patch.displayName ?? current.display_name,
    quantity: patch.quantity ?? current.quantity,
    unit: patch.unit ?? current.unit,
    category: patch.category ?? current.category,
    source: current.source,
    mealRefs: current.meal_refs,
    checked: current.checked,
    needsReview: current.needs_review,
    createdAt: current.created_at,
    attempts: 0,
    dismissed: current.dismissed,
    userEdited: current.source === 'generated' ? true : current.user_edited,
  }
  enqueueUpsert(item)
  return pendingItemToRow(item)
}

export function setCheckedLocal(current: GroceryItemRow, checked: boolean): GroceryItemRow {
  const item: PendingItem = {
    id: current.id, profileId: current.profile_id, canonicalKey: current.canonical_key, displayName: current.display_name,
    quantity: current.quantity, unit: current.unit, category: current.category, source: current.source,
    mealRefs: current.meal_refs, checked, needsReview: current.needs_review, createdAt: current.created_at, attempts: 0,
    dismissed: current.dismissed, userEdited: current.user_edited,
  }
  enqueueUpsert(item)
  return pendingItemToRow(item)
}

/** 'generated' rows are soft-deleted (dismissed=true, row survives hidden) so a later regenerate doesn't re-aggregate the same ingredient from the meal plan and resurrect it. 'manual'/'chat' rows are hard-deleted as before — regeneration never reads those sources, so there is nothing to remember. */
export function deleteItemLocal(current: GroceryItemRow): void {
  if (current.source !== 'generated') {
    enqueueDelete(current.id, current.profile_id)
    return
  }
  const item: PendingItem = {
    id: current.id, profileId: current.profile_id, canonicalKey: current.canonical_key, displayName: current.display_name,
    quantity: current.quantity, unit: current.unit, category: current.category, source: current.source,
    mealRefs: current.meal_refs, checked: current.checked, needsReview: current.needs_review, createdAt: current.created_at,
    attempts: 0, dismissed: true, userEdited: current.user_edited,
  }
  enqueueUpsert(item)
}

function pendingFromRow(row: GroceryItemRow): PendingItem {
  return {
    id: row.id, profileId: row.profile_id, canonicalKey: row.canonical_key, displayName: row.display_name,
    quantity: row.quantity, unit: row.unit, category: row.category, source: row.source,
    mealRefs: row.meal_refs, checked: row.checked, needsReview: row.needs_review, createdAt: row.created_at,
    attempts: 0, dismissed: row.dismissed, userEdited: row.user_edited,
  }
}

/**
 * PUT ROWS BACK EXACTLY AS THEY WERE — the Undo after "Clear" and after "Rebuild" (her ruling 8 Nov 2026, "Undo line").
 * `before` are the rows as they stood; any row in `after` that `before` did not hold (a line the rebuild added) is
 * taken off again. Every row keeps its id, so a put-back is the same row, ticks and amounts included.
 */
export function restoreRowsLocal(before: GroceryItemRow[], after: GroceryItemRow[] = []): void {
  const had = new Set(before.map(r => r.id))
  for (const row of after) if (!had.has(row.id)) enqueueDelete(row.id, row.profile_id)
  for (const row of before) enqueueUpsert(pendingFromRow(row))
}

export function clearCheckedLocal(currentItems: GroceryItemRow[]): void {
  for (const item of currentItems) {
    if (item.checked) enqueueDelete(item.id, item.profile_id)
  }
}

/** Undo for a just-added item (chat or manual): removes exactly the row addItemLocal created, or subtracts back out a merge. */
export function undoAddLocal(row: GroceryItemRow, addedQuantity: number, wasCreated: boolean): void {
  if (wasCreated) {
    enqueueDelete(row.id, row.profile_id)
    return
  }
  const item: PendingItem = {
    id: row.id, profileId: row.profile_id, canonicalKey: row.canonical_key, displayName: row.display_name,
    quantity: Math.max(0, row.quantity - addedQuantity), unit: row.unit, category: row.category, source: row.source,
    mealRefs: row.meal_refs, checked: row.checked, needsReview: row.needs_review, createdAt: row.created_at, attempts: 0,
    dismissed: row.dismissed, userEdited: row.user_edited,
  }
  enqueueUpsert(item)
}

// ---------------------------------------------------------------------------
// Background flush — mirrors set-log-store's doFlush exactly: reloads the
// queue fresh each iteration, skips (never blocks on) a poison op for the
// rest of this pass, classifies permanent-vs-network failures, dead-letters
// past MAX_SYNC_ATTEMPTS, backs off and retries.
// ---------------------------------------------------------------------------

let flushPromise: Promise<void> | null = null
let retryTimer: ReturnType<typeof setTimeout> | null = null
let consecutiveFailures = 0

function scheduleRetry(): void {
  if (typeof window === 'undefined' || retryTimer) return
  const delayMs = Math.min(60_000, 2_000 * 2 ** Math.min(consecutiveFailures, 5))
  retryTimer = setTimeout(() => {
    retryTimer = null
    void flushPending()
  }, delayMs)
}

export function flushPending(): Promise<void> {
  if (flushPromise) return flushPromise
  if (typeof navigator !== 'undefined' && !navigator.onLine) return Promise.resolve()
  if (loadPending().length === 0) return Promise.resolve()
  flushPromise = doFlush().finally(() => { flushPromise = null })
  return flushPromise
}

async function syncUpsert(item: PendingItem): Promise<void> {
  const { error } = await supabase
    .from('grocery_items')
    .upsert({
      id: item.id,
      profile_id: item.profileId,
      canonical_key: item.canonicalKey,
      display_name: item.displayName,
      quantity: item.quantity,
      unit: item.unit,
      category: item.category,
      source: item.source,
      meal_refs: item.mealRefs,
      checked: item.checked,
      needs_review: item.needsReview,
      client_id: item.id,
      dismissed: item.dismissed,
      user_edited: item.userEdited,
    }, { onConflict: 'id' })
  if (error) throw error
}

async function syncDelete(del: PendingDelete): Promise<void> {
  const { error } = await supabase.from('grocery_items').delete().eq('id', del.id)
  if (error) throw error
}

async function doFlush(): Promise<void> {
  const skipThisPass = new Set<string>()
  try {
    while (true) {
      const op = loadPending().find(o => !skipThisPass.has(opId(o)))
      if (!op) break
      const id = opId(op)

      try {
        if (op.kind === 'upsert') await syncUpsert(op.item)
        else await syncDelete(op.del)

        savePending(loadPending().filter(o => opId(o) !== id))
        consecutiveFailures = 0
        notifyListeners()
      } catch (err) {
        if (classifyError(err) === 'permanent') {
          moveToDeadLetter(op, err, 'permanent')
          notifyListeners()
          continue
        }
        const persisted = loadPending()
        const target = persisted.find(o => opId(o) === id)
        if (target) {
          const attempts = (target.kind === 'upsert' ? target.item.attempts : target.del.attempts) + 1
          if (target.kind === 'upsert') target.item.attempts = attempts
          else target.del.attempts = attempts
          savePending(persisted)
          if (attempts >= MAX_SYNC_ATTEMPTS) {
            moveToDeadLetter(target, err, 'max-attempts')
            notifyListeners()
            continue
          }
        }
        skipThisPass.add(id)
        consecutiveFailures += 1
        notifyListeners()
      }
    }
  } finally {
    if (loadPending().length > 0) scheduleRetry()
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { consecutiveFailures = 0; void flushPending() })
  window.addEventListener('offline', () => notifyListeners())
}

// ---------------------------------------------------------------------------
// Generation from the meal plan
// ---------------------------------------------------------------------------

export const DEFAULT_HORIZON_DAYS = 7
export const MAX_HORIZON_DAYS = 14

/**
 * THE SAME DAYS THE NUTRITION TAB SHOWS, BY CONSTRUCTION — 27 Sep 2026.
 *
 * Each date's meals come from serveDates with that date's own picks pinned:
 * the one function the tab calls for today and for every day on its strip.
 * So the list cannot shop for a day the screen does not serve.
 *
 * This used to be a private walk (assembleHorizon) that honoured the user's
 * swaps on day 0 only and threaded history its own way past the rotation's
 * seam. Harmless while only today could be swapped; the moment the strip let
 * Monday be swapped, the list would have shopped for the meal Monday no
 * longer has — audit §5.1's defect, one day along.
 */
function assembleDates(
  pools: Partial<Record<MealSlotName, PoolOption[]>>,
  targets: MacroTargets,
  dates: string[],
  softLikedFoods: string[],
  pinsByDate: Record<string, Partial<Record<MealSlotName, PoolOption>>>,
  /** Must be the SAME shape the Nutrition tab uses, or the two build different weeks. */
  shape: MealShape,
  /**
   * The app's today. The days are served as ONE RUN from here, the way the
   * tab serves its week, because a lunch can be last night's dinner and only
   * a run knows what last night was (28 Sep 2026). Serving just the listed
   * dates would give Friday a different lunch whenever Thursday is not on
   * the list.
   */
  runFrom: string,
  /** Dates where Undo kept the planned sizes around a swap: the list shops what the screen shows. */
  keepHeldSizes: string[] = [],
  /** That date's own target where it differs (a maintenance break): the list shops the day the screen sizes. */
  targetsFor?: (date: string) => MacroTargets | null | undefined,
): { date: string; chosen: Partial<Record<MealSlotName, PoolOption>> }[] {
  if (dates.length === 0) return []
  const first = dates.reduce((a, b) => (b < a ? b : a), runFrom)
  const last = dates.reduce((a, b) => (b > a ? b : a))
  const run = datesFrom(first, epochDay(last) - epochDay(first) + 1)
  // The rotation's own leftovers count as shopping too, ON THE DINNER they are cooked from (reconcileGenerated): one
  // batch, bought once, in the list that cooks it.
  const wanted = new Set(dates)
  return serveDates({ dates: run, pools, targets, softLikedFoods, shape, pinsByDate, keepHeldSizes, targetsFor })
    .filter(s => wanted.has(s.date))
    .map(s => ({ date: s.date, chosen: s.day.chosen }))
}

/**
 * HOW MANY MEALS THE LIST LEFT OUT because they are cooked for him elsewhere (meals-elsewhere.ts), as of the last time
 * its lines were worked out. A note about the list, kept on the phone beside it like the build memo: the number is what
 * that build did, so it cannot claim meals are off a list that was built before the setting existed.
 */
const elsewhereNoteKey = (profileId: string) => `fitplan_grocery_elsewhere_v1:${profileId}`
export function readGroceryElsewhereCount(profileId?: string): number {
  if (!profileId) return 0
  try {
    const n = Number(localStorage.getItem(elsewhereNoteKey(profileId)))
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
  } catch { return 0 }
}
export function writeGroceryElsewhereCount(profileId: string, count: number): void {
  try { localStorage.setItem(elsewhereNoteKey(profileId), String(Math.max(0, Math.floor(count)))) } catch { /* private window: the line is simply not shown */ }
}

interface AggregatedIngredient {
  canonicalKey: string
  displayName: string
  category: GroceryCategory
  needsReview: boolean
  grams: number
  /** Counts whose weight could not be read ("2 shallots"): kept as a count and flagged, never added to `grams` as if they were grams. */
  uncounted?: { quantity: number; unit: string }
  mealRefs: MealRef[]
}

export interface GenerateGroceryListInput {
  profileId: string
  mealPools: Partial<Record<MealSlotName, PoolOption[]>>
  targets: MacroTargets
  /** That date's own target where it differs (a maintenance break covering some dates): sized per date. */
  targetsFor?: (date: string) => MacroTargets | null | undefined
  /** Horizon length in days, default the coming week. Clamped to [1, MAX_HORIZON_DAYS]. */
  days?: number
  /**
   * Soft food likes, passed straight to assembleDay. NOT optional garnish:
   * assembleDay is deterministic for fixed inputs, and the shopping list is
   * built by assembling the SAME days the Nutrition tab shows. Withhold the
   * preferences here and the two assemble different days — a list for meals
   * the app never serves.
   */
  softLikedFoods?: string[]
  /**
   * What the user has ACTUALLY chosen for today, including any manual swap
   * (audit §5.1). Without this the list re-derives today from the pools and
   * shops for the meal they replaced.
   */
  todaysPicks?: Partial<Record<MealSlotName, PoolOption>>
  /**
   * The meals the user pinned on OTHER dates — a swap made on the strip's
   * Monday. Keyed by `YYYY-MM-DD`; today's are `todaysPicks`, which win for
   * today if both are given.
   */
  pinsByDate?: Record<string, Partial<Record<MealSlotName, PoolOption>>>
  /**
   * The app's date for day 0 (`YYYY-MM-DD`, from dev-clock so the browser
   * harness can fix it). REQUIRED, not defaulted: a default would silently
   * shop for a different week than the tab shows, which is the exact defect
   * the rotation exists to close, and a missing value would fail silently.
   */
  startDate: string
  /** Meals per day, snacks and batch cooking — the same object App hands the rotation. */
  mealShape: MealShape
}

export interface GenerateGroceryListResult {
  added: number
  updated: number
  removed: number
  /** Meals on the listed days that are cooked for him elsewhere, and so were left off (meals-elsewhere.ts). */
  cookedElsewhere?: number
  /** Days of the build with nothing to shop for (freestyle, eating out, cooked elsewhere): covered, with no lines. */
  nothingToShop?: string[]
}

/**
 * Aggregates ingredients across `days` of assembled meals into grams per
 * canonical ingredient, then reconciles against existing 'generated' rows:
 * new keys enqueue an insert, changed quantities/meal_refs enqueue an
 * update in place (preserving id and checked state), and generated keys no
 * longer present enqueue a delete. 'manual'/'chat' rows are never read or
 * touched here — that is what keeps hand-added items and their checked
 * state alive across a regenerate. Reads the current merged view first
 * (server + pending) so this reconciles against what the user actually
 * sees, then writes go through the same local-first queue as every other
 * write here.
 */
export async function generateGroceryList(input: GenerateGroceryListInput): Promise<GenerateGroceryListResult> {
  const days = Math.max(1, Math.min(MAX_HORIZON_DAYS, input.days ?? DEFAULT_HORIZON_DAYS))
  const pinsByDate = { ...(input.pinsByDate ?? {}), [input.startDate]: { ...(input.pinsByDate?.[input.startDate] ?? {}), ...(input.todaysPicks ?? {}) } }
  const planned = assembleDates(input.mealPools, input.targets, datesFrom(input.startDate, days), input.softLikedFoods ?? [], pinsByDate, input.mealShape, input.startDate, readKeptHeldSizes(input.profileId), input.targetsFor)
  return reconcileGenerated(input.profileId, planned, input.startDate)
}

/**
 * Sums the planned days' ingredients into grams per canonical ingredient and
 * reconciles against existing 'generated' rows: new keys enqueue an insert,
 * changed quantities/meal_refs enqueue an update in place (preserving id and
 * checked state), and generated keys no longer present enqueue a delete.
 * 'manual'/'chat' rows are never read or touched here. Shared by Rebuild and
 * by adding one day, so both keep exactly the same protections.
 */
async function reconcileGenerated(
  profileId: string,
  planned: { date: string; chosen: Partial<Record<MealSlotName, PoolOption>> }[],
  /** The date `MealRef.day` counts from, for readers that predate `date`. */
  base: string,
): Promise<GenerateGroceryListResult> {
  const aggregate = new Map<string, AggregatedIngredient>()
  const listed = new Set(planned.map(p => p.date))
  let cookedElsewhere = 0
  for (const { date, chosen } of planned) {
    const day = epochDay(date) - epochDay(base)
    // Last night's dinner is shopped for when it is on the list, or was cooked before the list began.
    const dinnerShopped = listed.has(addDays(date, -1)) || addDays(date, -1) < base
    // Tomorrow's portion is said to be for tomorrow's lunch when that day is on the list; else it is the batch's,
    // dated tonight, so a portion bought for the batch never makes the list claim a day it does not cover.
    const tomorrowListed = listed.has(addDays(date, 1))
    for (const option of Object.values(chosen) as PoolOption[]) {
      // A MEAL COOKED FOR HIM ELSEWHERE IS NEVER SHOPPED FOR (Ashley, 11 Nov 2026), assumed or estimated: somebody
      // else buys it. Counted, so the list can say once why it is shorter than the week.
      if (isCookedElsewhere(option)) { cookedElsewhere++; continue }
      // A FREESTYLE MEAL (slice 4a) is never shopped for, even once foods are added to it: he eats what he likes.
      if (isFreestyle(option)) continue
      // A LEFTOVER IS BOUGHT WITH THE DINNER IT IS COOKED FROM (runs 7-10, H37, 20 Oct 2026): one batch, cooked once
      // (cook-once.ts). Counted on the lunch, the list bought today's lunch again (its dinner was cooked yesterday,
      // before the list began) and missed the last day's batch (its lunch falls after the list ends).
      for (const ing of shoppingLinesOf(option, dinnerShopped)) {
        // Fix 4.8 (ux-sweep): plain tap water used to cook/blend a meal
        // isn't something anyone shops for — it was aggregating into rows
        // like "~500g water". Nothing else in food-db is a zero-cost
        // kitchen-tap ingredient like this, so a name check is enough
        // without needing a broader "non-purchasable" flag on FoodEntry.
        if (ing.name.trim().toLowerCase() === 'water') continue
        const target = resolveGroceryTarget(ing.name)
        const grams = target.toGrams(ing.quantity, ing.unit)
        const ref: MealRef = ing.forTomorrow && tomorrowListed
          ? { day: day + 1, slot: 'lunch', mealName: option.name, date: addDays(date, 1) }
          : { day, slot: option.slot, mealName: option.name, date }
        const existing = aggregate.get(target.canonicalKey)
        const row: AggregatedIngredient = existing ?? {
          canonicalKey: target.canonicalKey, displayName: target.displayName, category: target.category,
          needsReview: target.needsReview, grams: 0, mealRefs: [],
        }
        if (!existing) aggregate.set(target.canonicalKey, row)
        if (grams != null) {
          // A recipe's cooked rice becomes the dry rice to buy (AS_BOUGHT).
          row.grams += grams * target.asBoughtPerRecipeGram
        } else {
          // "5 rye crispbreads" was FIVE GRAMS on the list until 9 Oct 2026
          // (M23). A count the food database cannot weigh stays a count and
          // the row says it is a rough estimate.
          row.needsReview = true
          row.uncounted = { quantity: (row.uncounted?.quantity ?? 0) + ing.quantity, unit: row.uncounted?.unit ?? ing.unit }
        }
        if (!row.mealRefs.some(r => r.date === ref.date && r.slot === ref.slot && r.mealName === ref.mealName)) {
          row.mealRefs.push(ref)
        }
      }
    }
  }

  // Must see dismissed rows too (getAllItems hides them) — a dismissed
  // canonical_key that's still in the aggregate is exactly the "user
  // deleted this, don't bring it back" case this reconciliation has to
  // respect rather than silently re-adding.
  //
  // STRICT (8 Nov 2026, QA round 3): read loosely, a failed read was the pending queue alone, every key looked new, and
  // a Rebuild offline gave every line a second copy once the connection came back (36 rows for 18). A rebuild that
  // cannot see the list does nothing and says so: the caller's error path.
  const currentItems = await getAllItemsIncludingDismissed(profileId, { strict: true })
  const existingGenerated = new Map(currentItems.filter(r => r.source === 'generated').map(r => [r.canonical_key, r]))

  let added = 0
  let updated = 0
  let removed = 0

  for (const agg of aggregate.values()) {
    const existing = existingGenerated.get(agg.canonicalKey)
    // Nothing weighable at all: show the count she would buy, not "0g".
    // A LIQUID IS BOUGHT BY VOLUME (QA, 14 Nov 2026: "milk 30g", "olive oil 40g"). Read at water density, as the food
    // table reads a ml (1 g = 1 ml; oil is about 0.92, close enough for a shopping line).
    const amount = agg.grams > 0 || !agg.uncounted
      ? { quantity: Math.round(agg.grams), unit: boughtByVolume(agg.canonicalKey) ? 'ml' : 'g' }
      : { quantity: agg.uncounted.quantity, unit: agg.uncounted.unit }
    if (existing?.dismissed) {
      // Deliberately removed by the user — leave it dismissed, don't resurrect it.
      existingGenerated.delete(agg.canonicalKey)
      continue
    }
    if (existing?.user_edited) {
      // Hand-corrected by the user — refresh only which meals reference it,
      // keep their name/quantity/unit exactly as they set them.
      existingGenerated.delete(agg.canonicalKey)
      enqueueUpsert({
        id: existing.id, profileId: profileId, canonicalKey: existing.canonical_key, displayName: existing.display_name,
        quantity: existing.quantity, unit: existing.unit, category: existing.category, source: 'generated', mealRefs: agg.mealRefs,
        checked: existing.checked, needsReview: existing.needs_review, createdAt: existing.created_at, attempts: 0,
        dismissed: false, userEdited: true,
      })
      updated++
      continue
    }
    if (existing) {
      existingGenerated.delete(agg.canonicalKey)
      enqueueUpsert({
        id: existing.id, profileId: profileId, canonicalKey: agg.canonicalKey, displayName: agg.displayName,
        quantity: amount.quantity, unit: amount.unit, category: agg.category, source: 'generated', mealRefs: agg.mealRefs,
        // A TICK MEANS "BOUGHT ENOUGH" ONLY FOR WHAT WAS ON THE LIST WHEN IT WAS TICKED (8 Nov 2026, QA round 3): a
        // ticked banana became 19 bananas still in the trolley. More of it, or a different unit, needs buying again.
        checked: existing.checked && existing.unit === amount.unit && amount.quantity <= Number(existing.quantity),
        needsReview: agg.needsReview, createdAt: existing.created_at, attempts: 0,
        dismissed: false, userEdited: false,
      })
      updated++
    } else {
      enqueueUpsert({
        id: generateId(), profileId: profileId, canonicalKey: agg.canonicalKey, displayName: agg.displayName,
        quantity: amount.quantity, unit: amount.unit, category: agg.category, source: 'generated', mealRefs: agg.mealRefs,
        checked: false, needsReview: agg.needsReview, createdAt: new Date().toISOString(), attempts: 0,
        dismissed: false, userEdited: false,
      })
      added++
    }
  }

  // Whatever's left in existingGenerated was a 'generated' row this
  // aggregation run didn't produce — the meal it came from is no longer in
  // the selected pools/horizon. A dismissed leftover here was already
  // unwanted, so this is just cleanup; a live (non-dismissed) leftover is
  // the same "no longer needed" case the original behavior handled.
  for (const stale of existingGenerated.values()) {
    enqueueDelete(stale.id, stale.profile_id)
    removed++
  }

  // What the list AS BUILT left out, kept beside it so the screen can say so (and so an Undo can put it back).
  writeGroceryElsewhereCount(profileId, cookedElsewhere)
  // DAYS WITH NOTHING TO SHOP ARE STILL COVERED (the lead's review, 4 Dec 2026): a freestyle, eating-out or cooked-for-
  // him day gives the list no line, so its dates alone would read as a list short of its days for ever.
  const shopped = new Set([...aggregate.values()].flatMap(r => r.mealRefs.map(m => m.date)))
  const nothingToShop = planned.map(p => p.date).filter(d => !shopped.has(d))
  return { added, updated, removed, cookedElsewhere, nothingToShop }
}

/**
 * The dates a list's generated rows were planned for. A row written since 27
 * Sep 2026 carries its dates; an older row carries only an offset from a build
 * date the store never kept, which `legacyStartDate` supplies (the screen's
 * own memo of when it last rebuilt) — falling back to `today`, which is what
 * the screen printed for those rows before the memo existed.
 */
export function coveredDates(items: GroceryItemRow[], today: string, legacyStartDate?: string): string[] {
  const dates = new Set<string>()
  for (const row of items) {
    if (row.source !== 'generated') continue
    for (const ref of row.meal_refs ?? []) {
      dates.add(ref.date ?? addDays(legacyStartDate ?? today, ref.day))
    }
  }
  return [...dates].sort()
}

/**
 * The dates from today on that the list covers — what "is Monday on the
 * list?" asks. Reads removed rows too: a day whose onions she deleted is
 * still a day the list was built for, and adding it again must not bring the
 * onions back.
 */
export async function readGroceryCoverage(
  profileId: string,
  today: string,
  legacyStartDate?: string,
  /**
   * Throw when the list cannot be read, instead of answering from what is
   * queued on this device. For a caller that must not mistake "could not
   * read" for "nothing is on the list" — the meal top-up would otherwise
   * change days she has already shopped for.
   */
  opts: { strict?: boolean } = {},
): Promise<string[]> {
  const current = await getAllItemsIncludingDismissed(profileId, opts)
  return coveredDates(current, today, legacyStartDate).filter(d => d >= today)
}

/**
 * IS THIS DAY ON THE LIST, AND DOES THE LIST STILL MATCH IT? (his live test, 14 Nov 2026: after Sunday's dinner was
 * marked as eating out, Nutrition went on saying "Sunday is already on your shopping list" while the list still held
 * the old dinner's food.) A day is 'stale' when a meal it serves now is not the dish its rows were built from, for a
 * meal the list was built for: the same test Home's shopping card makes (shop-card.ts).
 */
export function dayListState(items: GroceryItemRow[], date: string, served: Partial<Record<string, string>>, today: string, legacyStartDate?: string): 'off' | 'on' | 'stale' {
  if (!coveredDates(items, today, legacyStartDate).includes(date)) return 'off'
  const built = new Map<string, Set<string>>()
  for (const row of items) {
    if (row.source !== 'generated') continue
    for (const ref of row.meal_refs ?? []) {
      if ((ref.date ?? addDays(legacyStartDate ?? today, ref.day)) !== date) continue
      if (!built.has(ref.slot)) built.set(ref.slot, new Set())
      built.get(ref.slot)!.add(ref.mealName)
    }
  }
  for (const [slot, name] of Object.entries(served)) {
    const names = built.get(slot)
    if (name && names && !names.has(name)) return 'stale'
  }
  return 'on'
}

export async function readGroceryDayState(profileId: string, date: string, served: Partial<Record<string, string>>, today: string, legacyStartDate?: string): Promise<'off' | 'on' | 'stale'> {
  return dayListState(await getAllItemsIncludingDismissed(profileId), date, served, today, legacyStartDate)
}

export interface AddGroceryDaysInput extends Omit<GenerateGroceryListInput, 'days' | 'startDate'> {
  /** The dates to add, `YYYY-MM-DD`. */
  dates: string[]
  /** The app's today. Covered dates before it are dropped, exactly as Rebuild drops them. */
  today: string
  /** See coveredDates. */
  legacyStartDate?: string
}

/**
 * RE-WORK THE DAYS ALREADY ON THE LIST from the meals as they are now (runs 7-10, M62, 20 Oct 2026). For "start the
 * new meals tomorrow and update my shopping list": the covered days are planned again and reconciled exactly as Add
 * and Remove do, so ticked and hand-added rows hold. Nothing is added or taken off the list's DAYS. Reads strictly:
 * a list it cannot read is never rebuilt as if empty.
 */
export async function refreshGroceryDays(input: Omit<AddGroceryDaysInput, 'dates'>): Promise<AddGroceryDaysResult> {
  const covered = await readGroceryCoverage(input.profileId, input.today, input.legacyStartDate, { strict: true })
  if (covered.length === 0) return { added: 0, updated: 0, removed: 0, alreadyCovered: false, covered }
  const pinsByDate = { ...(input.pinsByDate ?? {}), [input.today]: { ...(input.pinsByDate?.[input.today] ?? {}), ...(input.todaysPicks ?? {}) } }
  const planned = assembleDates(input.mealPools, input.targets, covered, input.softLikedFoods ?? [], pinsByDate, input.mealShape, input.today, readKeptHeldSizes(input.profileId), input.targetsFor)
  const result = await reconcileGenerated(input.profileId, planned, input.today)
  return { ...result, alreadyCovered: false, covered }
}

export interface AddGroceryDaysResult extends GenerateGroceryListResult {
  /** Every requested date was already on the list: nothing was written. */
  alreadyCovered: boolean
  /** The dates the list covers now. */
  covered: string[]
}

/**
 * ADD ONE UPCOMING DAY TO THE LIST — Ashley, 27 Sep 2026: "I can't add things
 * to the grocery list for future meals so I can plan ahead."
 *
 * NOT an append. The list's generated rows are recomputed for the dates it
 * already covers (from today on) plus the new ones, through the same
 * reconciliation Rebuild uses — so an ingredient two days share is one line
 * with both days' amount, adding a day twice changes nothing, and every
 * protection a row has (ticked, hand-edited, removed, added by hand or by the
 * coach) holds exactly as it does on Rebuild. An append would have counted a
 * day twice the first time somebody tapped it twice.
 */
export async function addGroceryDays(input: AddGroceryDaysInput): Promise<AddGroceryDaysResult> {
  const before = await readGroceryCoverage(input.profileId, input.today, input.legacyStartDate)
  const wanted = input.dates.filter(d => d >= input.today)
  if (wanted.length === 0 || wanted.every(d => before.includes(d))) {
    return { added: 0, updated: 0, removed: 0, alreadyCovered: true, covered: before }
  }
  const covered = [...new Set([...before, ...wanted])].sort()
  const pinsByDate = { ...(input.pinsByDate ?? {}), [input.today]: { ...(input.pinsByDate?.[input.today] ?? {}), ...(input.todaysPicks ?? {}) } }
  const planned = assembleDates(input.mealPools, input.targets, covered, input.softLikedFoods ?? [], pinsByDate, input.mealShape, input.today, readKeptHeldSizes(input.profileId), input.targetsFor)
  const result = await reconcileGenerated(input.profileId, planned, input.today)
  return { ...result, alreadyCovered: false, covered }
}

/**
 * TAKE DAYS BACK OFF THE LIST — the undo for addGroceryDays. The same
 * recompute in the other direction: the generated rows are rebuilt for the
 * dates still covered, so an ingredient another day needs keeps that day's
 * amount, and every row protection holds. Nothing the user added by hand or
 * through the coach is read or touched.
 */
export async function removeGroceryDays(input: AddGroceryDaysInput): Promise<AddGroceryDaysResult> {
  const before = await readGroceryCoverage(input.profileId, input.today, input.legacyStartDate)
  if (!input.dates.some(d => before.includes(d))) {
    return { added: 0, updated: 0, removed: 0, alreadyCovered: false, covered: before }
  }
  const covered = before.filter(d => !input.dates.includes(d))
  const pinsByDate = { ...(input.pinsByDate ?? {}), [input.today]: { ...(input.pinsByDate?.[input.today] ?? {}), ...(input.todaysPicks ?? {}) } }
  const planned = assembleDates(input.mealPools, input.targets, covered, input.softLikedFoods ?? [], pinsByDate, input.mealShape, input.today, readKeptHeldSizes(input.profileId), input.targetsFor)
  const result = await reconcileGenerated(input.profileId, planned, input.today)
  return { ...result, alreadyCovered: false, covered }
}

/** A food bought by volume: milk (dairy or plant), oil, juice, stock, kefir, single or double cream. Never a cheese, a
 * spread, ice cream, a powder or chocolate. */
export function boughtByVolume(key: string): boolean {
  const k = key.toLowerCase()
  if (/\b(cheese|ice cream|powder|chocolate|spray|butter\b(?!milk)|yoghurt|yogurt|condensed)\b/.test(k)) return false
  return /\b(milk|buttermilk|oil|juice|stock|broth|kefir|single cream|double cream|cream\b$)/.test(k)
}
