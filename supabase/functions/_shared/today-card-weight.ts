// ---------------------------------------------------------------------------
// THE WEIGHT TODAY'S CARD SHOWS FOR A LIFT, for a set he logs by chat without one (22 Dec 2026). "Did my bench, 4 sets of
// 8" was saved at last week's 60 kg under a card that said 62.5, so the step he had just done was lost. The client sends
// today's rows as its card draws them (src/lib/todays-card-weights.ts todaysCardRows, then what the next box holds); this
// reads them. Zero imports: the chat function (Deno) and the gates (Node) read the same file.
// ---------------------------------------------------------------------------

export interface CardWeight {
  name: string
  /** The weight on the bar, the stack or one dumbbell; null for a bodyweight lift. */
  kg: number | null
  /** What hangs from the belt today, when the card has one on. */
  added_kg?: number | null
  /** Set by set, where the row builds up (squats 50 / 55 / 60): "3 sets of 9" was saved at 50 three times. Absent where every
   *  set is the same. The belt's kilos on a belted lift. */
  per_set?: (number | null)[]
  /** The lift takes a belt: a weight he states for it is what he hung, never the weight of the lift. */
  belt?: boolean
}

/** Only well-formed rows: an older client sends none, and none changes nothing. */
export function readCardWeights(raw: unknown): CardWeight[] {
  if (!Array.isArray(raw)) return []
  const num = (v: unknown) => v == null || (typeof v === 'number' && Number.isFinite(v) && v >= 0)
  return raw.filter((r): r is CardWeight => !!r && typeof r === 'object' && typeof (r as CardWeight).name === 'string'
    && num((r as CardWeight).kg) && num((r as CardWeight).added_kg)
    && ((r as CardWeight).per_set == null || (Array.isArray((r as CardWeight).per_set) && (r as CardWeight).per_set!.every(num)))).slice(0, 40)
}

/** The row's weight for one set number: its own where the row builds up (past the last, the last), else the row's. */
export function cardKgForSet(row: CardWeight, setNumber: number): number | null {
  const at = row.per_set?.length ? row.per_set[Math.min(Math.max(1, setNumber), row.per_set.length) - 1] : null
  return at ?? (row.belt ? row.added_kg ?? null : row.kg)
}

/** Names compared by their letters alone: "Pull-Ups", "pull ups" and "pullups" are one lift. */
const letters = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '')
/** Does this lift take a belt: by the catalogue's names, sent every turn, so a rest day or a card not read in time cannot turn
 *  "pull-ups with 10 kg on the belt" into a 10 kg pull-up. */
export function takesBelt(names: unknown, exerciseName: string): boolean {
  return Array.isArray(names) && names.some(n => typeof n === 'string' && letters(n) === letters(exerciseName))
}

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

/** Today's row for a lift he named, or null. */
export function cardWeightFor(rows: readonly CardWeight[], exerciseName: string): CardWeight | null {
  return rows.find(r => slug(r.name) === slug(exerciseName)) ?? null
}

/** Several sets' weights in words, once each in order: "50, 55, 60kg"; one weight is said as weightSaid says it. */
export function weightsSaid(all: readonly { weightKg: number; isBodyweight: boolean; addedLoadKg?: number | null }[]): string {
  const said = [...new Set(all.map(weightSaid))]
  return said.length > 1 && all.every(w => !w.isBodyweight) ? `${[...new Set(all.map(w => w.weightKg))].join(', ')}kg` : said.join(', ')
}

/** A set's weight in words: "62.5kg", "bodyweight +5kg", "bodyweight". */
export function weightSaid(w: { weightKg: number; isBodyweight: boolean; addedLoadKg?: number | null }): string {
  return w.addedLoadKg ? `bodyweight +${w.addedLoadKg}kg` : w.isBodyweight ? 'bodyweight' : `${w.weightKg}kg`
}
