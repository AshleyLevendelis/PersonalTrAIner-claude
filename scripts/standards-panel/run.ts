// One run of the panel: every person's plan (seeded) and week of meals, every rule asked of every person.
// Shared by `measure:standards-panel` (writes the report) and `test:standards-panel` (the gate).
import { generateMesocycle, setRandomSource } from '../../src/lib/exercise-plan'
import { seededRngFromKey } from '../../src/lib/seeded-random'
import { computeTargets } from '../../src/lib/nutrition-targets'
import { computeBMR, staticTDEEFor, resolveBodyMetrics } from '../../src/lib/macro-calculator'
import { PERSONAS, buildProfile, type Persona } from './personas'
import { buildMealWeek } from './meals'
import { RULES, type Ctx, type Rule } from './rules'

/** `ok` is the check's own verdict; `reportOnly` says the figure is shown but never counts (see Rule.reportOnly and Result.reportOnly). A breach is `breached(o)`. */
export interface Outcome { rule: Rule; applies: boolean; ok: boolean; numbers: string; reportOnly: boolean }
export const breached = (o: Outcome) => o.applies && !o.ok && !o.reportOnly
export interface PersonRun { persona: Persona; crash?: string; outcomes: Outcome[]; weeks: number; mealsBuilt: boolean }

/** How much a top coach or nutritionist would care when a rule breaks (5 = would not sign the plan). Used to rank the report. */
export const COACH_WEIGHT: Record<string, number> = {
  A1: 5, A2: 5, A3: 5, A4: 4, A5: 5, A6: 5, A7: 5, A8: 5, A9: 5, A10: 5,
  B1: 4, B2: 3, B3: 3, B4: 4, B5: 3, B6: 3, B7: 3, B8: 2, B9: 3, B10: 4, B11: 2, B12: 3, B13: 4, B14: 3,
  C1: 4, C2: 2, C3: 2, C4: 4, C5: 3, C6: 2, C7: 1, C8: 3, C9: 2,
}

/** One person's whole context: their profile through the app's assembly, the seeded plan, the targets and the week of meals. */
export function buildCtx(persona: Persona): Ctx {
  const log = console.log, warn = console.warn
  const profile = buildProfile(persona)
  try {
    console.log = () => {}; console.warn = () => {}
    setRandomSource(seededRngFromKey(`panel|${persona.id}`))
    const weeks = generateMesocycle(profile)
    const targets = computeTargets(profile)
    const m = resolveBodyMetrics(profile)
    const tdee = m ? staticTDEEFor(profile, m) : null
    const bmr = m ? computeBMR(m) : null
    let meals = null as Ctx['meals']
    try { meals = targets ? buildMealWeek(profile, targets) : null } catch { meals = null }
    return { persona, profile, weeks, targets, tdee, bmr, meals }
  } finally { console.log = log; console.warn = warn }
}

export function runCtx(ctx: Ctx, rules: readonly Rule[]): Outcome[] {
  return rules.map(rule => {
    let applies = false
    try { applies = rule.applies(ctx) } catch { applies = false }
    if (!applies) return { rule, applies: false, ok: true, numbers: '', reportOnly: false }
    try { const r = rule.check(ctx); return { rule, applies: true, ok: r.ok, numbers: r.numbers, reportOnly: !!rule.reportOnly || !!r.reportOnly } }
    catch (e) { return { rule, applies: true, ok: false, reportOnly: false, numbers: `the check itself crashed: ${String((e as Error)?.message ?? e).slice(0, 80)}` } }
  })
}

export function runPanel(rules: readonly Rule[] = RULES, personas: readonly Persona[] = PERSONAS): PersonRun[] {
  return personas.map(persona => {
    const row: PersonRun = { persona, outcomes: [], weeks: 0, mealsBuilt: false }
    try {
      const ctx = buildCtx(persona)
      row.weeks = ctx.weeks.length; row.mealsBuilt = !!ctx.meals
      row.outcomes = runCtx(ctx, rules)
    } catch (e) {
      row.crash = String((e as Error)?.stack ?? e).split('\n').slice(0, 3).join(' | ')
    }
    return row
  })
}

/** Counts that must be the same on every run (the harness's "how many ran" habit). */
export function tally(runs: PersonRun[]) {
  const applied = runs.flatMap(r => r.outcomes.filter(o => o.applies))
  return { people: runs.length, crashed: runs.filter(r => r.crash).length, checksRan: applied.length, failed: applied.filter(breached).length, hardFailed: applied.filter(o => breached(o) && o.rule.level === 'HARD').length, reportOnly: applied.filter(o => !o.ok && o.reportOnly).length }
}
