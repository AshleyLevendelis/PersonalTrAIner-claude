// THE DAY'S MEALS, in the order every screen lists them and by the names it gives them. Apart from MealPlan, so a screen that only names a
// meal does not bring the whole Nutrition tab with it.
import type { MealSlotName } from './meal-store'

export const SLOT_ORDER: MealSlotName[] = ['breakfast', 'lunch', 'dinner', 'snack']
export const SLOT_LABEL: Record<MealSlotName, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
}
