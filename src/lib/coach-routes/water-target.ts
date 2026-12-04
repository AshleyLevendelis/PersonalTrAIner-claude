// ---------------------------------------------------------------------------
// THE WATER TARGET, FROM THE CHAT (Batch 2 item 2, 4 Dec 2026; the app inventory GAP-PRO-01 / GAP-CHT-04: the screen's
// "Water target ... Edit" on Nutrition had no coach path, and "set my water to 3 litres" got advice and no change).
//
//   - THE AMOUNT IS HIS: read from his own words ("3 litres", "2.5l", "3000 ml"), never from the model's number, the way
//     a set's weight is. No amount in his words: he is asked, nothing is offered.
//   - THE SCREEN'S OWN SAVE: Apply writes through water-store's setWaterTargetMl, the one Nutrition's Edit calls.
//   - A SANE RANGE ONLY (half a litre to 8 litres): outside it is almost always a slip ("30 litres"), so he is asked
//     again rather than offered it. The screen's own box is left as it is.
// ---------------------------------------------------------------------------

export const WATER_TARGET_MIN_ML = 500
export const WATER_TARGET_MAX_ML = 8000

export const WATER_TARGET_WORDS = {
  ask: 'How much water a day? Say it in litres or ml, like 2.5 litres.',
  range: 'Water targets are set between 0.5 and 8 litres a day here. Tell me an amount in that range.',
  same: (amount: string) => `Your water target is already ${amount}.`,
  lead: (after: string, before: string) => `Set your water target to ${after} a day? It's ${before} now.`,
  done: (after: string) => `Your water target is ${after} a day.`,
  failed: "That didn't save, so your water target is as it was.",
  undoStale: 'Your water target has changed since, so I left it as it is.',
}

/** "3 litres", "2.5 l", "3L", "3000ml", "3,000 ml", "3 litres of water": the amount in ml, or null. */
export function readWaterAmountMl(said: string | null | undefined): number | null {
  const t = String(said ?? '').toLowerCase().replace(/,(?=\d{3}\b)/g, '')
  const ml = /(\d+(?:\.\d+)?)\s*(?:ml|millilit(?:re|er)s?)\b/.exec(t)
  if (ml) return Math.round(Number(ml[1]))
  const l = /(\d+(?:\.\d+)?)\s*(?:l|lit(?:re|er)s?|ltrs?)\b/.exec(t)
  if (l) return Math.round(Number(l[1]) * 1000)
  return null
}

/** "2 litres", "2.5 litres", "1 litre", "750 ml". */
export function waterAmountWords(ml: number): string {
  if (ml < 1000) return `${ml} ml`
  const litres = parseFloat((ml / 1000).toFixed(2))
  return `${litres} ${litres === 1 ? 'litre' : 'litres'}`
}

export type WaterTargetPlan =
  | { ok: true; ml: number; before: number; lead: string; rows: { field: string; before: string; after: string }[] }
  | { ok: false; reason: string }

/** The card the chat offers, from his words and the target as it is now (the screen's default is 2000 ml). */
export function planWaterTarget(currentMl: number | null | undefined, said: string | null | undefined): WaterTargetPlan {
  const before = currentMl && currentMl > 0 ? currentMl : 2000
  const ml = readWaterAmountMl(said)
  if (ml == null) return { ok: false, reason: WATER_TARGET_WORDS.ask }
  if (ml < WATER_TARGET_MIN_ML || ml > WATER_TARGET_MAX_ML) return { ok: false, reason: WATER_TARGET_WORDS.range }
  if (ml === before) return { ok: false, reason: WATER_TARGET_WORDS.same(waterAmountWords(ml)) }
  return {
    ok: true, ml, before,
    lead: WATER_TARGET_WORDS.lead(waterAmountWords(ml), waterAmountWords(before)),
    rows: [{ field: 'Water target', before: `${waterAmountWords(before)} a day`, after: `${waterAmountWords(ml)} a day` }],
  }
}
