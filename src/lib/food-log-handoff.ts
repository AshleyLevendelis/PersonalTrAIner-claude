// ---------------------------------------------------------------------------
// "ASK THE COACH TO ESTIMATE IT", CARRIED THROUGH (batch 1 review, 4 Dec 2026). The + sheet hands an unlisted food to
// the chat; the coach's estimate then has to land the way the screen's own log does: as an EXTRA under the meal he
// picked, never as that meal eaten. The sheet records the hand-off here (this phone, this tab, one hour); the chat's
// meal-log card reads it, files the log under that meal as an extra, and clears it once applied.
// ---------------------------------------------------------------------------
import type { MealSlotName } from './meal-store'

const KEY = 'fitplan_food_log_handoff_v1'
const WINDOW_MS = 60 * 60 * 1000

export interface FoodLogHandoff { profileId: string; date: string; slot: MealSlotName; at: number }

export function setFoodLogHandoff(h: Omit<FoodLogHandoff, 'at'>, nowMs: number = Date.now()): void {
  try { sessionStorage.setItem(KEY, JSON.stringify({ ...h, at: nowMs })) } catch { /* private mode: the coach logs as before */ }
}

/** The hand-off for this person and day, within the hour; null otherwise. */
export function readFoodLogHandoff(profileId: string, date: string, nowMs: number = Date.now()): FoodLogHandoff | null {
  try {
    const h = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as FoodLogHandoff | null
    if (!h || h.profileId !== profileId || h.date !== date || !(nowMs - h.at >= 0 && nowMs - h.at <= WINDOW_MS)) return null
    return h
  } catch {
    return null
  }
}

export function clearFoodLogHandoff(): void {
  try { sessionStorage.removeItem(KEY) } catch { /* nothing to clear */ }
}
