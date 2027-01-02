// ---------------------------------------------------------------------------
// THE KIT SOMEBODY ACTUALLY HAS. docs/plans/kit-list.md; test log H1-H3.
//
// Ashley, 9 Oct 2026, from three options ("How should someone tell the app
// what kit they have?"): "Remember what they say" — keep the four choices;
// also remember specifics people say in setup or to the coach ("I've got
// dumbbells and a bench", "I don't own bands"), and show them as ticks in
// Profile. No new setup question. Nobody's plan changes unless they say
// something. It revisits her 9 Sep "fix the words" choice; her reason then
// (narrowing the tier sets would change everyone's plans) does not arise,
// because the tier sets are not touched.
//
// WHAT THIS FILE IS: the closed list of ten things a person can say they
// have, the three kinds of statement, and how statements resolve on top of the
// tier the person picked. PURE: no I/O, no catalogue, no engine import — so
// the load prescription, the warm-up and the engine can all read it without a
// cycle. The catalogue strings each tier allows stay in exercise-plan.ts
// (`EQUIPMENT_SETS`); `allowedEquipmentFor` there is the one place the two
// meet.
//
// WITH NO STATEMENTS NOTHING HERE DOES ANYTHING. Every function returns the
// tier's own answer (or null, "no list"), and `profileWithKit` hands back the
// very object it was given. `test:kit-list` holds that a profile with no kit
// rows generates byte-identical plans.
// ---------------------------------------------------------------------------

import type { EquipmentAccess, UserProfile } from './types'

export const KIT_ITEMS = [
  'dumbbells', 'bench', 'incline_bench', 'barbell', 'squat_rack', 'kettlebell', 'bands', 'pull_up_bar', 'weighted_bag',
  // (2 Jan 2027, docs/plans/exercises-850.md: his 3 Nov 2026 "Known kit + a few".) No tier at home assumes them: they are ticked or said.
  'suspension_straps',
] as const
export type KitItem = typeof KIT_ITEMS[number]

/** The catalogue's equipment strings each item unlocks. `bodyweight` needs nothing and is always allowed. */
export const KIT_ITEM_EQUIPMENT: Record<KitItem, readonly string[]> = {
  // Two strings on purpose: 'dumbbells' is a pair, 'dumbbell' one held
  // centrally (load-prescription's loadingMode reads the difference).
  dumbbells: ['dumbbells', 'dumbbell'],
  bench: ['bench'],
  incline_bench: ['incline bench'],
  barbell: ['barbell', 'EZ bar', 'trap bar', 't-bar'],
  squat_rack: ['squat rack'],
  kettlebell: ['kettlebell'],
  bands: ['resistance band'],
  pull_up_bar: ['pull-up bar'],
  weighted_bag: ['weighted backpack'],
  suspension_straps: ['suspension straps'],
}

/** What the person sees, in the middle of a sentence (read through `kitInWords` and `describeKitStatement`). */
const KIT_ITEM_WORDS: Record<KitItem, string> = {
  dumbbells: 'dumbbells',
  bench: 'a flat bench',
  incline_bench: 'an adjustable bench',
  barbell: 'a barbell and plates',
  squat_rack: 'a squat rack',
  kettlebell: 'a kettlebell',
  bands: 'resistance bands',
  pull_up_bar: 'a pull-up bar',
  weighted_bag: 'a weighted bag',
  suspension_straps: 'suspension straps',
}

/** The same ten as a tick-list reads them (Profile). */
export const KIT_ITEM_LABELS: Record<KitItem, string> = {
  dumbbells: 'Dumbbells',
  bench: 'Flat bench',
  incline_bench: 'Adjustable / incline bench',
  barbell: 'Barbell and plates',
  squat_rack: 'Squat rack',
  kettlebell: 'Kettlebell',
  bands: 'Resistance bands',
  pull_up_bar: 'Pull-up bar',
  weighted_bag: 'Weighted bag',
  suspension_straps: 'Suspension straps or rings',
}

const EQUIPMENT_TO_ITEM = new Map<string, KitItem>(
  KIT_ITEMS.flatMap(item => KIT_ITEM_EQUIPMENT[item].map(eq => [eq, item] as [string, KitItem])),
)

/** The item a catalogue equipment string belongs to, or null for anything not on the list (a cable stack, a box). */
export function kitItemForEquipment(equipment: string): KitItem | null {
  return EQUIPMENT_TO_ITEM.get(equipment) ?? null
}

export function isKitItem(value: unknown): value is KitItem {
  return typeof value === 'string' && (KIT_ITEMS as readonly string[]).includes(value)
}

/**
 * The items each of the four choices assumes — what a tick-list shows before
 * the person has said anything. Derived by hand from `EQUIPMENT_SETS`
 * (exercise-plan.ts) and held to it by `test:kit-list`: an item is listed here
 * exactly when every string it unlocks is in that tier's set.
 */
export const TIER_KIT_ITEMS: Record<EquipmentAccess, readonly KitItem[]> = {
  full_gym: KIT_ITEMS,
  home_gym: KIT_ITEMS.filter(i => i !== 'suspension_straps'),
  minimalist: ['dumbbells', 'kettlebell', 'bands', 'pull_up_bar', 'weighted_bag'],
  bodyweight: [],
}

/**
 * One thing somebody said about their kit.
 *   has    "I've got a bench too"                — adds the items
 *   hasnt  "I don't own bands"                   — removes them
 *   only   "I only have dumbbells and a bench"   — the kit is exactly these
 * Which sentences are a list (`only`) and which are a remark is the door's
 * call; the difference here is this one field.
 */
export type KitMode = 'has' | 'hasnt' | 'only'
export interface KitStatement {
  mode: KitMode
  items: KitItem[]
}

export interface ResolvedKit {
  /** Which of the ten the person has. */
  items: ReadonlySet<KitItem>
  /**
   * True once a list was given as the WHOLE kit. Then nothing off the list is
   * owned: not the small extras (box, dip bars, ab wheel, medicine ball,
   * skipping rope), not a gym's machines and cables. False after remarks
   * only, where everything they did not mention stays as their tier has it.
   */
  exhaustive: boolean
  /** The tier the person picked — the base the statements were applied to. */
  baseTier: EquipmentAccess
  /**
   * The tier this kit amounts to, for everything in the engine that is about
   * the KIND of trainee (bodyweight phase rules, the implement preference,
   * whether a ceiling is asked). Never written back to the profile.
   */
  tier: EquipmentAccess
  /**
   * The owned items the person has SAID they have (a `has` or an `only`
   * naming them), as against ones their tier merely assumes. The warm-up's
   * own map is narrower than the tier sets (a Minimalist is not assumed to
   * have a bar to hang from), and only a positive statement widens it.
   */
  affirmed: ReadonlySet<KitItem>
}

/** A profile as the engine may be handed it: the stored one, plus what the person has said. */
type KitReader = Pick<UserProfile, 'equipment_access' | 'kit_statements'>

function cleanStatements(statements: readonly KitStatement[] | undefined | null): KitStatement[] {
  if (!statements) return []
  return statements
    .map(s => ({ mode: s.mode, items: (s.items ?? []).filter(isKitItem) }))
    .filter(s => (s.mode === 'has' || s.mode === 'hasnt' || s.mode === 'only') && s.items.length > 0)
}

function deriveTier(baseTier: EquipmentAccess, items: ReadonlySet<KitItem>, exhaustive: boolean): EquipmentAccess {
  // A gym with one thing missing is still a gym.
  if (baseTier === 'full_gym' && !exhaustive) return 'full_gym'
  if (items.has('barbell')) return 'home_gym'
  if (items.has('dumbbells') || items.has('kettlebell') || items.has('bands')) return 'minimalist'
  return 'bodyweight'
}

/**
 * Statements applied IN THE ORDER THEY WERE SAID, on top of the items the
 * person's tier assumes. Null when there is nothing to apply: the tier decides,
 * exactly as it always has.
 */
export function resolveKit(baseTier: EquipmentAccess, statements: readonly KitStatement[] | undefined | null): ResolvedKit | null {
  const said = cleanStatements(statements)
  if (said.length === 0) return null
  const items = new Set<KitItem>(TIER_KIT_ITEMS[baseTier])
  const affirmed = new Set<KitItem>()
  let exhaustive = false
  for (const s of said) {
    if (s.mode === 'only') {
      items.clear()
      affirmed.clear()
      for (const i of s.items) { items.add(i); affirmed.add(i) }
      exhaustive = true
    } else if (s.mode === 'has') {
      for (const i of s.items) { items.add(i); affirmed.add(i) }
    } else {
      for (const i of s.items) { items.delete(i); affirmed.delete(i) }
    }
  }
  return { items, exhaustive, baseTier, tier: deriveTier(baseTier, items, exhaustive), affirmed }
}

// Resolution is asked once per exercise per filter. Keyed on the statements
// array itself (hydration builds it once per change), then on the tier.
const resolved = new WeakMap<object, Map<string, ResolvedKit | null>>()

/** The kit list on this profile, resolved; null when the person has said nothing. */
export function kitOf(profile: KitReader | null | undefined): ResolvedKit | null {
  const statements = profile?.kit_statements
  if (!statements || statements.length === 0) return null
  const baseTier = profile.equipment_access || 'full_gym'
  let byTier = resolved.get(statements)
  if (!byTier) { byTier = new Map(); resolved.set(statements, byTier) }
  if (!byTier.has(baseTier)) byTier.set(baseTier, resolveKit(baseTier, statements))
  return byTier.get(baseTier) ?? null
}

/**
 * THE TIER THE ENGINE SHOULD TREAT THIS PERSON AS. The stored one when they
 * have said nothing (undefined stays undefined: callers keep their own
 * fallback, and an omitted tier still means "this factor is off").
 *
 * Every engine read of the tier goes through here. Reading
 * `profile.equipment_access` directly is how a path ignores the list;
 * `test:kit-list` fails on one.
 */
export function equipmentTierFor(profile: KitReader | null | undefined): EquipmentAccess | undefined {
  return kitOf(profile)?.tier ?? profile?.equipment_access
}

/**
 * WHAT THE TICKS SHOW: the ten as this person has them, in list order. With
 * nothing said, the items their equipment choice assumes — the app's own
 * assumption, shown so it can be corrected, not a claim they made.
 */
export function kitItemsFor(profile: KitReader | null | undefined): KitItem[] {
  const kit = kitOf(profile)
  const have = kit ? kit.items : new Set<KitItem>(TIER_KIT_ITEMS[profile?.equipment_access || 'full_gym'])
  return KIT_ITEMS.filter(i => have.has(i))
}

/**
 * A CHANGED TICK-LIST AS STATEMENTS: what was ticked becomes one `has`, what
 * was unticked one `hasnt`. Never an `only` — a tick says something about one
 * item, not that the list is the whole kit. Empty when nothing changed.
 */
export function statementsForTicks(before: readonly KitItem[], after: readonly KitItem[]): KitStatement[] {
  const was = new Set(before), now = new Set(after)
  const added = KIT_ITEMS.filter(i => now.has(i) && !was.has(i))
  const removed = KIT_ITEMS.filter(i => was.has(i) && !now.has(i))
  return [
    ...(added.length > 0 ? [{ mode: 'has' as const, items: added }] : []),
    ...(removed.length > 0 ? [{ mode: 'hasnt' as const, items: removed }] : []),
  ]
}

/**
 * WHICH EARLIER STATEMENTS A NEW ONE MAKES REDUNDANT, so "Things it remembers"
 * does not fill with "Kit: no bands", "Kit: has bands", "Kit: no bands". An
 * earlier `has`/`hasnt` only ever affects its own items, and statements apply
 * in order, so one whose items are ALL named again later can be retired
 * without changing what the list resolves to. An `only` is never retired
 * this way: it also says nothing ELSE is owned. `test:kit-list` holds that
 * retiring what this returns leaves the resolved kit identical.
 */
export function supersededStatementIndexes(earlier: readonly KitStatement[], later: readonly KitStatement[]): number[] {
  const named = new Set(later.flatMap(s => s.items))
  return earlier.flatMap((s, i) => (s.mode !== 'only' && s.items.length > 0 && s.items.every(item => named.has(item)) ? [i] : []))
}

/**
 * Does this person have that item? `null` when they have no kit list — the
 * caller's own tier logic answers, as it did before any of this existed.
 */
export function ownsKitItem(profile: KitReader | null | undefined, item: KitItem): boolean | null {
  const kit = kitOf(profile)
  return kit ? kit.items.has(item) : null
}

/**
 * THE ONE RULE for "may this person be given something that needs `equipment`",
 * once they have a kit list. `tierAllows` is the answer their BASE tier gives
 * for the same string (exercise-plan's EQUIPMENT_SETS).
 *   - one of the ten: they have it or they do not.
 *   - `bodyweight`: always.
 *   - anything else (a cable stack, a box, dip bars): not owned after a list
 *     given as the whole kit; otherwise as the tier has it — they said nothing
 *     about it, and nobody's plan changes unless they say something.
 */
export function kitAllowsEquipment(kit: ResolvedKit, equipment: string, tierAllows: boolean): boolean {
  if (equipment === 'bodyweight') return true
  const item = kitItemForEquipment(equipment)
  if (item) return kit.items.has(item)
  return kit.exhaustive ? false : tierAllows
}

/**
 * The profile with what the person has said attached — the ONE way a kit list
 * gets onto a profile. Never stored: `kit_statements` is not a column, every
 * profile write is a named patch, and this is recomputed from the facts.
 *
 * Returns the SAME object when there is nothing to attach and nothing to
 * clear, so a person who has said nothing gets byte-identical behaviour.
 */
export function profileWithKit<P extends KitReader>(profile: P, statements: readonly KitStatement[] | undefined | null): P {
  const said = cleanStatements(statements)
  if (said.length === 0) {
    if (profile.kit_statements === undefined) return profile
    const { kit_statements: _dropped, ...rest } = profile
    return rest as P
  }
  const current = profile.kit_statements
  if (current && JSON.stringify(current) === JSON.stringify(said)) return profile
  return { ...profile, kit_statements: said }
}

/** Things you bring with you rather than things a place has. */
const PERSONAL_ITEMS: readonly KitItem[] = ['bands', 'weighted_bag']

/**
 * A TRAVEL TIER DESCRIBES SOMEWHERE ELSE, so it uses that tier's plain set and
 * the person's own list is dropped: a hotel gym has a barbell they do not own,
 * and their dumbbells are at home.
 *
 * One thing follows them: bands and a weighted bag are things a person brings,
 * not things a place has. If they have said they do not have them, a week away
 * does not conjure them (the tester's travel card put a Backpack Row on a man
 * with no backpack). With no kit list this is exactly the tier, as before.
 * Nor does a trip ADD one: "bodyweight only while I'm away" is no kit at all (his 14 Nov 2026 ruling), so a bag
 * owned at home is not assumed in the hotel room.
 */
export function travelProfile<P extends KitReader>(profile: P, tier: EquipmentAccess): P {
  const kit = kitOf(profile)
  const missing = kit ? PERSONAL_ITEMS.filter(i => !kit.items.has(i)) : []
  const { kit_statements: _own, ...rest } = profile
  return (missing.length > 0
    ? { ...rest, equipment_access: tier, kit_statements: [{ mode: 'hasnt', items: [...missing] }] }
    : { ...rest, equipment_access: tier }) as P
}

function listInWords(items: readonly KitItem[]): string {
  const words = items.map(i => KIT_ITEM_WORDS[i])
  if (words.length <= 1) return words[0] ?? ''
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

/** "dumbbells and a flat bench" — a kit, in a sentence. */
export function kitInWords(items: Iterable<KitItem>): string {
  const have = new Set(items)
  return listInWords(KIT_ITEMS.filter(i => have.has(i)))
}

/** "Your kit: dumbbells and a flat bench." — the first line every door prints, and what the coach is told. */
export function kitLine(items: readonly KitItem[]): string {
  return items.length > 0 ? `Your kit: ${kitInWords(items)}.` : 'Your kit: nothing but your own bodyweight.'
}

/**
 * How a person names each of the ten. Read only by `kitStatementInUserWords`;
 * a word that is not here cannot be recorded from their words, which errs on
 * the side of recording nothing (the tier then decides, as before).
 */
const KIT_ITEM_MENTIONS: Record<KitItem, RegExp> = {
  dumbbells: /\bdumb[- ]?bells?\b|\bdbs\b/gi,
  bench: /\bbench(?:es)?\b(?![- ]?press)/gi,
  incline_bench: /\b(?:incline|adjustable)(?: weight| workout| training)? bench\b/gi,
  barbell: /\bbar[- ]?bells?\b|\bolympic bar\b|\bez[- ]?bar\b|\btrap[- ]?bar\b/gi,
  squat_rack: /\b(?:squat|power) (?:rack|cage)\b|\bsquat stands?\b|\brack\b/gi,
  kettlebell: /\bkettle[- ]?bells?\b|\bkbs?\b/gi,
  bands: /\bbands?\b/gi,
  pull_up_bar: /\b(?:pull|chin)[- ]?up bar\b|\bdoor(?:way|frame)? bar\b/gi,
  weighted_bag: /\b(?:weighted |sand ?)?(?:bag|back ?pack|rucksack|ruck)\b/gi,
  // ("Lifting straps" and "wrist straps" are not these.)
  suspension_straps: /\bsuspension (?:straps?|trainers?)\b|\bgym(?:nastic)? rings\b|\btrx\b/gi,
}
const NEGATION = /\b(?:no|not|never|none|nor|without|lack(?:ing)?|don'?t|do not|haven'?t|have not|hasn'?t|has not|doesn'?t|does not|didn'?t|can'?t|cannot)\b|n't\b/i
// A clause ends at punctuation or at a word that turns the sentence round:
// "I don't have a barbell, just dumbbells" is two clauses, and the dumbbells
// are not negated.
const CLAUSE_BREAK = /[.,;:!?\n]|\b(?:but|just|only|except|apart from|though|although|however|whereas)\b/gi

/**
 * THE GUARD EVERY DOOR THAT HEARS WORDS USES (setup and the coach): a
 * statement is only recorded when the person's own text names every item in
 * it, the right way round — owned for `has`/`only`, negated for `hasnt`. The
 * twin of `ceilingIsInUserWords` for the weight limits. A model that adds an
 * item nobody named ("dumbbells at home" → a kettlebell and bands too), or
 * turns "no bench" into a bench, is refused, and refusing costs nothing: the
 * tier decides, exactly as before.
 */
export function kitStatementInUserWords(statement: KitStatement, text: string): boolean {
  const items = (statement.items ?? []).filter(isKitItem)
  if (!text || items.length === 0) return false
  const breaks = [0, ...[...text.matchAll(CLAUSE_BREAK)].map(m => (m.index ?? 0) + m[0].length)]
  const clauseStart = (at: number) => Math.max(...breaks.filter(b => b <= at))
  const negated = (at: number) => NEGATION.test(text.slice(clauseStart(at), at))
  return items.every(item => {
    const mentions = [...text.matchAll(KIT_ITEM_MENTIONS[item])].map(m => m.index ?? 0)
    return statement.mode === 'hasnt' ? mentions.some(negated) : mentions.some(at => !negated(at))
  })
}

/**
 * The kit items she says she does NOT have, in her own words ("I don't have bands", "no pull-up bar"): each item read
 * by the same negation test the kit card itself demands, so a message this names is one the card will accept.
 * Live test, 19 Oct 2026: "I don't have bands" got a one-exercise swap for today, and every other band exercise stayed.
 */
export function kitItemsSaidNotOwned(text: string): KitItem[] {
  return KIT_ITEMS.filter(item => kitStatementInUserWords({ mode: 'hasnt', items: [item] }, text))
}

/**
 * SETUP'S `kitList` SLOT holds one statement as text, "only: dumbbells, bench"
 * — the shape the slot catalogue tells the model to write, and the shape this
 * reads back. Null for anything else, which the slot's validator refuses.
 */
export function parseKitSlot(value: unknown): KitStatement | null {
  if (typeof value !== 'string') return null
  const m = value.trim().match(/^(has|hasnt|only)\s*:\s*(.+)$/i)
  if (!m) return null
  const raw = m[2].split(',').map(s => s.trim().toLowerCase().replace(/[\s-]+/g, '_')).filter(Boolean)
  if (raw.length === 0 || !raw.every(isKitItem)) return null
  return { mode: m[1].toLowerCase() as KitMode, items: [...new Set(raw as KitItem[])] }
}

/** The line a remembered statement shows as. "Kit: no resistance bands". */
export function describeKitStatement(statement: KitStatement): string {
  const items = statement.items.filter(isKitItem)
  if (statement.mode === 'hasnt') {
    // "no a flat bench" is not a sentence: drop the article after "no".
    const bare = items.map(i => KIT_ITEM_WORDS[i].replace(/^an? /, ''))
    const joined = bare.length <= 1 ? (bare[0] ?? '') : `${bare.slice(0, -1).join(', ')} or ${bare[bare.length - 1]}`
    return `Kit: no ${joined}`
  }
  return statement.mode === 'only' ? `Kit: only ${listInWords(items)}` : `Kit: has ${listInWords(items)}`
}

/**
 * THE ONE FACT SHAPE EVERY DOOR WRITES (memory-store's `createFact` input,
 * less the profile id). Existing `user_facts` columns, no migration:
 * `hard_constraint` / `equipment`, the item keys in `resolved_refs`,
 * `polarity` like = has, dislike = hasn't, and like + `hardness: 'hard'` = the
 * list is the whole kit. `compileKitStatements` (fact-compiler.ts) is its
 * reader; `test:kit-list` holds the round trip.
 */
export function kitStatementFact(
  statement: KitStatement,
  from: { source: 'chat' | 'manual' | 'onboarding'; rawPhrase: string },
): {
  kind: 'hard_constraint'
  constraintKind: 'equipment'
  source: 'chat' | 'manual' | 'onboarding'
  rawPhrase: string
  displayText: string
  polarity: 'like' | 'dislike'
  hardness?: 'hard'
  resolvedRefs: string[]
} {
  const items = statement.items.filter(isKitItem)
  return {
    kind: 'hard_constraint',
    constraintKind: 'equipment',
    source: from.source,
    rawPhrase: from.rawPhrase,
    displayText: describeKitStatement({ mode: statement.mode, items }),
    polarity: statement.mode === 'hasnt' ? 'dislike' : 'like',
    ...(statement.mode === 'only' ? { hardness: 'hard' as const } : {}),
    resolvedRefs: [...items],
  }
}
