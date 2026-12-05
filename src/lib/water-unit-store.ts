// ---------------------------------------------------------------------------
// THE WATER UNIT HE CHOSE (his live report, 5 Dec 2026: "choose your units of measurement but then it be a one-tap
// add"). A setting of this phone, chosen once on Profile or in the water sheet, read by Nutrition's one-tap chips, the
// sheet and the chat's water receipt. Local, not a column, as borrowed-day.ts reasons: a device preference of this size
// does not earn a migration. Every read and write is guarded: blocked storage means ml, never a broken screen.
// ---------------------------------------------------------------------------
import { useEffect, useState } from 'react'
import { WATER_UNITS, type WaterUnit } from './water-units'

const KEY = 'fitplan_water_unit_v1'
const listeners = new Set<() => void>()

export function readWaterUnit(): WaterUnit {
  try {
    const v = localStorage.getItem(KEY)
    return v && (WATER_UNITS as readonly string[]).includes(v) ? (v as WaterUnit) : 'ml'
  } catch { return 'ml' }
}

export function writeWaterUnit(unit: WaterUnit): void {
  try { localStorage.setItem(KEY, unit) } catch { /* storage blocked: the choice lasts as long as the screen does */ }
  listeners.forEach(l => l())
}

/** The unit, following a change made anywhere on this phone. */
export function useWaterUnit(): [WaterUnit, (u: WaterUnit) => void] {
  const [unit, setUnit] = useState<WaterUnit>(readWaterUnit)
  useEffect(() => {
    const l = () => setUnit(readWaterUnit())
    listeners.add(l)
    return () => { listeners.delete(l) }
  }, [])
  return [unit, writeWaterUnit]
}
