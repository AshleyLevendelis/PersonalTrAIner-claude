// ---------------------------------------------------------------------------
// WATER IN ANY AMOUNT AND UNIT (batch 1, 4 Dec 2026). Ashley: "Can they log water that isn't 250 ml? Maybe it's a
// cup, or a different unit, or less than 250 ml." His rulings the same day ("Build as shown"): a cup and a glass are
// both 250 ml; fl oz is the UK size (28 ml), said on screen. Pure; the write stays water-store's logWater.
// ---------------------------------------------------------------------------

export type WaterUnit = 'ml' | 'cups' | 'glasses' | 'floz'

/** Millilitres in one of each. A UK fluid ounce is 28.4131 ml. */
const WATER_UNIT_ML: Record<WaterUnit, number> = { ml: 1, cups: 250, glasses: 250, floz: 28.4131 }
export const WATER_UNIT_LABEL: Record<WaterUnit, string> = { ml: 'ml', cups: 'cups', glasses: 'glasses', floz: 'fl oz' }

/** The chips: a small glass, a cup, a can, a bottle. */
export const WATER_CHIPS_ML: readonly number[] = [150, 250, 330, 500]

/** One entry is between 10 ml and 3 litres: a larger number is a typo for a day's worth, and is asked about in words. */
const WATER_ENTRY_MIN_ML = 10
const WATER_ENTRY_MAX_ML = 3000

export function toMl(amount: number, unit: WaterUnit): number {
  return Math.round(amount * WATER_UNIT_ML[unit])
}

/** "2 cups = 500 ml", "16 fl oz (UK) = 455 ml", or a reason it can't be logged. */
export function readWaterAmount(raw: string, unit: WaterUnit): { ok: true; ml: number; line: string } | { ok: false; reason: string } {
  const amount = Number(raw.replace(',', '.'))
  if (raw.trim() === '' || !Number.isFinite(amount) || amount <= 0) return { ok: false, reason: 'Type an amount.' }
  const ml = toMl(amount, unit)
  if (ml < WATER_ENTRY_MIN_ML) return { ok: false, reason: `That's under ${WATER_ENTRY_MIN_ML} ml.` }
  if (ml > WATER_ENTRY_MAX_ML) return { ok: false, reason: `${ml.toLocaleString('en-GB')} ml is a lot for one drink. Log it in parts, or check the number.` }
  const singular: Record<WaterUnit, string> = { ml: 'ml', cups: 'cup', glasses: 'glass', floz: 'fl oz (UK)' }
  const said = `${amount} ${amount === 1 || unit === 'floz' ? singular[unit] : WATER_UNIT_LABEL[unit]}`
  return { ok: true, ml, line: unit === 'ml' ? `${ml} ml` : `${said} = ${ml} ml` }
}

/** The daily target moves in cups (250 ml), from 1 litre to 6. */
const WATER_TARGET_STEP_ML = 250
// THE APP'S ONE WATER-TARGET RANGE (the lead's review, 5 Dec 2026): the sheet's steps, Nutrition's box and the coach's
// card all read these (water-store's waterTargetInRange). Here because this file is pure and loads nowhere it should not.
export const WATER_TARGET_MIN_ML = 1000
export const WATER_TARGET_MAX_ML = 6000

export function stepTarget(currentMl: number, dir: 1 | -1): number {
  // An off-step target (2,100 ml typed before this) moves to the next whole cup in that direction.
  const onStep = currentMl % WATER_TARGET_STEP_ML === 0
  const next = onStep ? currentMl + dir * WATER_TARGET_STEP_ML : (dir > 0 ? Math.ceil : Math.floor)(currentMl / WATER_TARGET_STEP_ML) * WATER_TARGET_STEP_ML
  return Math.min(WATER_TARGET_MAX_ML, Math.max(WATER_TARGET_MIN_ML, next))
}

/** "2.5 L · 10 cups". Cups are whole when the litres are; otherwise "about". */
export function targetLabel(ml: number): string {
  const cups = ml / 250
  const l = (ml / 1000).toLocaleString('en-GB', { maximumFractionDigits: 2 })
  return `${l} L · ${Number.isInteger(cups) ? cups : `about ${Math.round(cups)}`} cups`
}

/** "about 5 of 10 cups" for the sheet's header. */
export function cupsLine(ml: number, targetMl: number): string {
  return `about ${Math.round(ml / 250)} of ${Math.round(targetMl / 250)} cups`
}
