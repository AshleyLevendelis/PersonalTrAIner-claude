// THE COACH'S TARGETS, AS THE APP HOLDS THEM (Builder E8, 4 Dec 2026, from the AI testers' report).
//
// Two defects lived in one stretch of the prompt:
//   1. `context.macros` is null for anyone who skipped the body card in setup (no weight, height or sex: the app cannot
//      work out a calorie target). The prompt read `context.macros.calories` unguarded, so the whole request threw and the
//      coach returned 500 on EVERY message for that person.
//   2. The per-meal budgets were a hard-coded 25/35/30/10 copy. His ruling of 24 Nov 2026 is lunch = dinner
//      (0.30/0.35/0.35 on three meals), and the app's own split also depends on meals a day, snacks and a skipped
//      breakfast. The client now sends the app's own budgets (`computeSlotBudgets`, the function every meal surface
//      sizes with) as `slot_budgets`, and this file only RENDERS them: no share is written here.
//
// Pure and zero-import so a tsx gate can call it as well as the real handler.

export interface MacroLike { calories: number; protein: number; carbs: number; fat: number }

const SLOT_ORDER = ['breakfast', 'lunch', 'dinner', 'snack'] as const
const SLOT_WORD: Record<string, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' }

function isMacros(m: unknown): m is MacroLike {
  if (!m || typeof m !== 'object') return false
  const o = m as Record<string, unknown>
  return ['calories', 'protein', 'carbs', 'fat'].every(k => typeof o[k] === 'number' && Number.isFinite(o[k] as number))
}

/** The daily targets, or null when the app has none (no body details, or a half-filled object). */
export function dailyTargetsOf(macros: unknown): MacroLike | null {
  return isMacros(macros) ? macros : null
}

/** One sentence the coach is given when there are no targets, so it neither invents numbers nor stops coaching. */
export const NO_TARGETS_LINE =
  "THEY HAVE NO CALORIE OR MACRO TARGETS YET: the app works them out from weight, height and sex, and those were not given in setup. Never state, estimate or imply a calorie, protein, carb or fat target for them, and never size a meal to one. Coach their training as normal. If food comes up, say plainly that their targets aren't set because the app doesn't have their body details yet, and that adding weight, height and sex on Profile, under Body & goals, Height & weight sets them. Food advice without numbers (protein at each meal, plants, regular meals) is fine."

/** The daily targets line of MEAL SLOT BUDGETS, or the no-targets line. */
export function dailyTargetsLine(macros: unknown): string {
  const daily = dailyTargetsOf(macros)
  if (!daily) return NO_TARGETS_LINE
  return `The user's daily targets are ${daily.calories} kcal, ${daily.protein}g protein, ${daily.carbs}g carbs, ${daily.fat}g fat.`
}

/** One line per meal the app sizes, from the app's own budgets (`slot_budgets`); nothing when there are no targets. */
export function mealSlotLines(macros: unknown, slotBudgets: unknown): string {
  const daily = dailyTargetsOf(macros)
  if (!daily) return ''
  const budgets = (slotBudgets ?? null) as Record<string, unknown> | null
  const lines: string[] = []
  if (budgets && typeof budgets === 'object') {
    for (const slot of SLOT_ORDER) {
      const b = budgets[slot]
      if (!isMacros(b)) continue
      const pct = daily.calories > 0 ? Math.round((b.calories / daily.calories) * 100) : 0
      lines.push(`- ${SLOT_WORD[slot]}: ~${pct}% of daily (${b.calories} kcal, ${b.protein}g P, ${b.carbs}g C, ${b.fat}g F)`)
    }
  }
  if (lines.length === 0) {
    return 'The app did not send its per-meal budgets this turn: size a dish to a sensible share of the day and leave the exact portion to the app, which re-portions every dish to its meal.'
  }
  return `The app's own per-meal budgets (the same numbers its meal screens use):\n${lines.join('\n')}`
}

/** The NUTRITION TARGETS block's daily lines. */
export function nutritionTargetsLines(macros: unknown, profile: unknown): string {
  const daily = dailyTargetsOf(macros)
  const p = (profile ?? {}) as Record<string, unknown>
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? `${v} kcal/day` : 'not known (no body details)')
  const energy = `- BMR: ${num(p.bmr)} | TDEE: ${num(p.tdee)}`
  if (!daily) return `${energy}\n- Daily targets: NOT SET (no weight, height or sex given). See the line above about having no targets.`
  return `${energy}\n- Daily Calories: ${daily.calories} kcal\n- Protein: ${daily.protein}g | Carbs: ${daily.carbs}g | Fat: ${daily.fat}g`
}

/**
 * A FACT THE APP SENT, or not (the lead's review, 5 Dec 2026): an empty context printed "Age: undefined years",
 * "Originally undefined days/week" and "chose \"undefined\" split", and a missing session length became an invented
 * 45-60. A fact that is missing is left out of the prompt, never printed as a word.
 */
export function knownFact(v: unknown): boolean {
  if (v === null || v === undefined) return false
  if (typeof v === 'number') return Number.isFinite(v)
  if (typeof v === 'string') return v.trim() !== '' && !/^(?:undefined|null|nan)$/i.test(v.trim())
  return true
}

/** One "- Label: value" line per fact the app sent; nothing for one it did not. */
export function knownFactLines(facts: [string, unknown, string?][]): string {
  return facts.filter(([, v]) => knownFact(v)).map(([label, v, suffix]) => `- ${label}: ${v}${suffix ?? ''}\n`).join('')
}
