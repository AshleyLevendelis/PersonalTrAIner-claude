// ---------------------------------------------------------------------------
// "ASK THE COACH TO ESTIMATE IT", CARRIED THROUGH (batch 1 review, 4 Dec 2026). The + sheet hands an unlisted food to
// the chat; the coach's estimate then has to land the way the screen's own log does: as an EXTRA under the meal he
// picked, never as that meal eaten.
//
// NARROWED in the lead's re-review (3B): it applies to ONE card only. The sheet records the hand-off with the exact ask
// it put in the box; it is ARMED only when he sends that ask as it stands (anything else he sends clears it), and the
// first meal-log card after it TAKES it, whether that card is then applied, declined or refused. It carries its own
// day and meal. This tab, one hour.
// ---------------------------------------------------------------------------
import type { MealSlotName } from './meal-store'

const KEY = 'fitplan_food_log_handoff_v1'
const WINDOW_MS = 60 * 60 * 1000

export interface FoodLogHandoff { profileId: string; date: string; slot: MealSlotName; ask: string; at: number; armed?: boolean }

function read(): FoodLogHandoff | null {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as FoodLogHandoff | null } catch { return null }
}
function write(h: FoodLogHandoff): void {
  try { sessionStorage.setItem(KEY, JSON.stringify(h)) } catch { /* private mode: the coach logs as before */ }
}

export function setFoodLogHandoff(h: Omit<FoodLogHandoff, 'at' | 'armed'>, nowMs: number = Date.now()): void {
  write({ ...h, at: nowMs })
}

/** Called with every message he sends: the pre-filled ask, as it stands, arms the hand-off; anything else clears it. */
export function armFoodLogHandoff(sentText: string): void {
  const h = read()
  if (!h) return
  if (sentText.trim() === h.ask.trim()) write({ ...h, armed: true })
  else clearFoodLogHandoff()
}

/** The armed hand-off for this person within the hour, TAKEN (cleared) by the first meal-log card that asks. */
export function takeFoodLogHandoff(profileId: string, nowMs: number = Date.now()): FoodLogHandoff | null {
  const h = read()
  if (!h) return null
  if (!h.armed || h.profileId !== profileId) return null
  clearFoodLogHandoff()
  return nowMs - h.at >= 0 && nowMs - h.at <= WINDOW_MS ? h : null
}

export function clearFoodLogHandoff(): void {
  try { sessionStorage.removeItem(KEY) } catch { /* nothing to clear */ }
}

/** The card's line, so he sees before Apply where it will go. */
export function handoffCardLine(slotLabel: string): string {
  return `As an extra with your ${slotLabel.toLowerCase()}. Your planned ${slotLabel.toLowerCase()} stays as it is.`
}
