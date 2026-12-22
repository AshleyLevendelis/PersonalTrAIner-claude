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
  /** The lift takes a belt: a weight he states for it is what he hung, never the weight of the lift. */
  belt?: boolean
}

/** Only well-formed rows: an older client sends none, and none changes nothing. */
export function readCardWeights(raw: unknown): CardWeight[] {
  if (!Array.isArray(raw)) return []
  const num = (v: unknown) => v == null || (typeof v === 'number' && Number.isFinite(v) && v >= 0)
  return raw.filter((r): r is CardWeight => !!r && typeof r === 'object' && typeof (r as CardWeight).name === 'string'
    && num((r as CardWeight).kg) && num((r as CardWeight).added_kg)).slice(0, 40)
}

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

/** Today's row for a lift he named, or null. */
export function cardWeightFor(rows: readonly CardWeight[], exerciseName: string): CardWeight | null {
  return rows.find(r => slug(r.name) === slug(exerciseName)) ?? null
}

/** A set's weight in words: "62.5kg", "bodyweight +5kg", "bodyweight". */
export function weightSaid(w: { weightKg: number; isBodyweight: boolean; addedLoadKg?: number | null }): string {
  return w.addedLoadKg ? `bodyweight +${w.addedLoadKg}kg` : w.isBodyweight ? 'bodyweight' : `${w.weightKg}kg`
}
