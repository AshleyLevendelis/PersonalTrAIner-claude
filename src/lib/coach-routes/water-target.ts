// ---------------------------------------------------------------------------
// THE WATER TARGET, FROM THE CHAT (Batch 2 item 2, 4 Dec 2026; the app inventory GAP-PRO-01 / GAP-CHT-04: the screen's
// "Water target ... Edit" on Nutrition had no coach path, and "set my water to 3 litres" got advice and no change).
//
//   - THE AMOUNT IS HIS: read from his own words ("3 litres", "2.5l", "3000 ml"), never from the model's number, the way
//     a set's weight is. No amount in his words: he is asked, nothing is offered.
//   - THE SCREEN'S OWN SAVE: Apply writes through water-store's setWaterTargetMl, the one Nutrition's Edit calls.
//   - A SANE RANGE ONLY (the app's 1 to 6 litres): outside it is almost always a slip ("30 litres"), so he is asked
//     again rather than offered it. ONE RANGE (water-store's): Nutrition's own box refuses the same amounts in the same words.
// ---------------------------------------------------------------------------

import { waterTargetInRange, WATER_TARGET_RANGE_LINE } from '@/lib/water-store'

export const WATER_TARGET_WORDS = {
  ask: 'How much water a day? Say it in litres or ml, like 2.5 litres.',
  which: (amounts: string[]) => `Which should your daily water target be: ${amounts.slice(0, -1).join(', ')} or ${amounts[amounts.length - 1]}?`,
  range: WATER_TARGET_RANGE_LINE,
  same: (amount: string) => `Your water target is already ${amount}.`,
  lead: (after: string, before: string) => `Set your water target to ${after} a day? It's ${before} now.`,
  done: (after: string) => `Your water target is ${after} a day.`,
  failed: "That didn't save, so your water target is as it was.",
  undoStale: 'Your water target has changed since, so I left it as it is.',
}

/** "3 litres", "2.5 l", "3L", "3000ml", "3,000 ml", "3 litres of water": the amount in ml, or null. */
function readWaterAmounts(said: string | null | undefined): { picked: number | null; all: number[] } {
  const t = String(said ?? '').toLowerCase().replace(/,(?=\d{3}\b)/g, '')
  const found: { at: number; ml: number }[] = []
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*(ml|millilit(?:re|er)s?|l|lit(?:re|er)s?|ltrs?)\b/g)) found.push({ at: m.index!, ml: Math.round(Number(m[1]) * (/^m/.test(m[2]) ? 1 : 1000)) })
  return { picked: pickTheTarget(t, found)?.ml ?? null, all: found.map(f => f.ml) }
}

/**
 * THE NUMBER HE MEANT AS THE TARGET (the lead's reviews, 5 Dec 2026): the first number had won, so "I drank 500 ml, set
 * my target to 3 litres" read 500. The one number he said; else the ONE right after "to", "target", "make it", "goal",
 * "want" or "aim for" ("set it to 8000, I'm at 6000 now" is 8000; "at" is never a lead: "I'm at 6000" is where he is).
 * Two led numbers, or several with none led: null, and the caller ASKS, never guesses.
 */
export function pickTheTarget<T extends { at: number }>(t: string, found: T[]): T | null {
  if (found.length <= 1) return found[0] ?? null
  const lead = found.filter(f => /(?:\bto|\btarget(?:\s+(?:of|is))?|\bmake it|\bgoal(?:\s+(?:of|is))?|\bwant(?:\s+to\s+(?:do|hit|get|drink|walk))?|\baim(?:\s+for)?)\s*$/.test(t.slice(Math.max(0, f.at - 22), f.at)))
  return lead.length === 1 ? lead[0] : null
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
  const read = readWaterAmounts(said)
  const ml = read.picked
  // SEVERAL AMOUNTS, NONE CLEARLY THE TARGET: asked which, by name (the lead's follow-up), never "how much?" as if none.
  if (ml == null && read.all.length > 1) return { ok: false, reason: WATER_TARGET_WORDS.which(read.all.map(waterAmountWords)) }
  if (ml == null) return { ok: false, reason: WATER_TARGET_WORDS.ask }
  if (!waterTargetInRange(ml)) return { ok: false, reason: WATER_TARGET_WORDS.range }
  if (ml === before) return { ok: false, reason: WATER_TARGET_WORDS.same(waterAmountWords(ml)) }
  return {
    ok: true, ml, before,
    lead: WATER_TARGET_WORDS.lead(waterAmountWords(ml), waterAmountWords(before)),
    rows: [{ field: 'Water target', before: `${waterAmountWords(before)} a day`, after: `${waterAmountWords(ml)} a day` }],
  }
}
