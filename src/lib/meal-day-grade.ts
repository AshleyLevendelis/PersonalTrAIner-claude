import type { MacroTargets } from './types'

// ---------------------------------------------------------------------------
// HOW A DAY AND A WEEK OF FOOD ARE JUDGED FOR HIM (Ashley, 11 Dec 2026, "yes, go ahead with all six changes",
// approving the coaching rulebook's Decision 4; docs/plans/meal-bands-rulebook.md). It REPLACES his 18 Oct 2026
// "Tighter meals, 10%" as the grade: that rule asked a day to land calories within 5% and carbs and fat within 10%,
// which is tighter than the error in logging itself (10-20%), punished an honest pub meal, and graded protein OVER
// target as a miss.
//
// THE GRADE, NOT THE PLANNER. The meal engine keeps its own, tighter aim for which days it serves
// (meal-generation.ts, macroOnTarget): a planner should aim close. Everything SAID to him (a day's line, a warning, an
// offer, the week's line, the coach's facts) reads this file, so the screens and the coach can never grade one day two
// ways.
//
//   - Calories, one day: green within 10%, amber 10-20%, red beyond 20%.
//   - Protein is a FLOOR: met at 90% of target or more. Under it, the day is at least amber and says so. Above about
//     1.4x a neutral note, never a miss.
//   - Carbs and fat are a flexible split of what is left (rulebook N6): shown, never graded, never named as a miss.
//   - The week: the mean calories of the days logged, on track within 10% (rulebook N9: "about 7 to 10%"; 10 here so
//     a week of green days can never read as off). Spoken from 3 logged days: a mean of one or two is a day.
//
// The weight trend, not any one day, decides whether the plan is working (the coach is told so).
// ---------------------------------------------------------------------------

/** A day's calories within this share of target are green. */
export const DAY_GREEN_CALORIES = 0.10
/** Past green and within this share, amber; beyond it, red. */
const DAY_AMBER_CALORIES = 0.20
/** Protein at or above this share of its target is met: the floor. */
export const PROTEIN_FLOOR_SHARE = 0.90
/** Protein above this share of its target earns a neutral note, never a miss. */
const PROTEIN_HIGH_SHARE = 1.40
/** The week's mean calories within this share of target are on track. */
export const WEEK_CALORIE_BAND = 0.10
/** The week's verdict is spoken only from this many logged days. */
const WEEK_MIN_DAYS = 3

export type DayBand = 'green' | 'amber' | 'red'
export type ProteinStatus = 'met' | 'under' | 'high'

export interface DayGrade {
  /** The day's band: the calorie band, raised to amber when protein is under its floor. */
  band: DayBand
  /** Calories' own band. */
  calories: DayBand
  protein: ProteinStatus
  /** Actual minus target, whole kcal. */
  kcalDelta: number
  /**
   * Grams short of the protein TARGET when under its floor, else 0. The target, not the floor: the screen shows protein
   * as "128 / 160", so "32 g under" is the number he can see; the floor only decides WHEN it is said.
   */
  proteinShortG: number
  /** True when nothing is named: calories green and protein at its floor. */
  ok: boolean
}

function relDiff(actual: number, target: number): number {
  return target > 0 ? Math.abs(actual - target) / target : 0
}

/** One day's calories, by band. */
export function calorieBand(actual: number, target: number): DayBand {
  const d = relDiff(actual, target)
  return d <= DAY_GREEN_CALORIES ? 'green' : d <= DAY_AMBER_CALORIES ? 'amber' : 'red'
}

/** Protein against its floor: met, under, or high (a note). No target is met. */
export function proteinStatus(actual: number, target: number): ProteinStatus {
  if (!(target > 0)) return 'met'
  if (actual < target * PROTEIN_FLOOR_SHARE) return 'under'
  return actual > target * PROTEIN_HIGH_SHARE ? 'high' : 'met'
}

/** Is protein at or above its floor? The one answer for anything that lights protein as hit. */
export function proteinMet(actual: number, target: number): boolean {
  return proteinStatus(actual, target) !== 'under'
}

/** The grade of one day's totals. A day with no calorie target is green: there is nothing to judge it by. */
export function gradeDay(totals: MacroTargets, targets: MacroTargets): DayGrade {
  if (!(targets.calories > 0)) return { band: 'green', calories: 'green', protein: 'met', kcalDelta: 0, proteinShortG: 0, ok: true }
  const calories = calorieBand(totals.calories, targets.calories)
  const protein = proteinStatus(totals.protein, targets.protein)
  const band: DayBand = protein === 'under' && calories === 'green' ? 'amber' : calories
  return {
    band,
    calories,
    protein,
    kcalDelta: Math.round(totals.calories - targets.calories),
    proteinShortG: protein === 'under' ? Math.round(targets.protein - totals.protein) : 0,
    ok: calories === 'green' && protein !== 'under',
  }
}

/** The one miss a sentence names: calories when past green, else protein under its floor; null when nothing is. Never carbs or fat. */
export function gradeMiss(totals: MacroTargets, targets: MacroTargets): { macro: 'calories' | 'protein'; delta: number } | null {
  const g = gradeDay(totals, targets)
  if (g.calories !== 'green') return { macro: 'calories', delta: g.kcalDelta }
  if (g.protein === 'under') return { macro: 'protein', delta: -g.proteinShortG }
  return null
}

const kcal = (v: number) => Math.abs(Math.round(v)).toLocaleString('en-GB')

/**
 * THE DAY'S WORDS: "on target", "on target · protein high", "320 kcal over", "protein 32 g under" (grams under the
 * target, said only once protein is under its 90% floor).
 */
export function dayGradeLabel(totals: MacroTargets, targets: MacroTargets): string {
  const g = gradeDay(totals, targets)
  if (g.calories !== 'green') return `${kcal(g.kcalDelta)} kcal ${g.kcalDelta > 0 ? 'over' : 'under'}`
  if (g.protein === 'under') return `protein ${g.proteinShortG} g under`
  return g.protein === 'high' ? 'on target · protein high' : 'on target'
}

export interface WeekGrade {
  /** Days averaged. */
  days: number
  /** Mean calories a day, whole kcal. */
  kcal: number
  /** Mean protein a day, whole grams. */
  protein: number
  targetKcal: number
  /** The protein floor in grams (90% of target). */
  proteinFloorG: number
  /** Mean calories within WEEK_CALORIE_BAND of target. Null below WEEK_MIN_DAYS: too few days to call a week. */
  onTrack: boolean | null
  /** Mean protein at or above its floor. Null below WEEK_MIN_DAYS. */
  proteinMet: boolean | null
  /** Days past amber (more than 20% off calories). */
  redDays: number
}

/** The week's grade from its days' totals (logged days, or planned days). Null with no days. */
export function gradeWeek(days: readonly Pick<MacroTargets, 'calories' | 'protein'>[], targets: Pick<MacroTargets, 'calories' | 'protein'>): WeekGrade | null {
  if (days.length === 0) return null
  const kcalMean = days.reduce((a, d) => a + d.calories, 0) / days.length
  const proteinMean = days.reduce((a, d) => a + d.protein, 0) / days.length
  const enough = days.length >= WEEK_MIN_DAYS
  return {
    days: days.length,
    kcal: Math.round(kcalMean),
    protein: Math.round(proteinMean),
    targetKcal: Math.round(targets.calories),
    proteinFloorG: Math.round(targets.protein * PROTEIN_FLOOR_SHARE),
    onTrack: enough && targets.calories > 0 ? relDiff(kcalMean, targets.calories) <= WEEK_CALORIE_BAND : null,
    proteinMet: enough && targets.protein > 0 ? proteinMean >= targets.protein * PROTEIN_FLOOR_SHARE : null,
    redDays: targets.calories > 0 ? days.filter(d => calorieBand(d.calories, targets.calories) === 'red').length : 0,
  }
}

/**
 * The week's verdict in a few words, after its numbers: "on track", "about 260 kcal a day over". Empty below
 * WEEK_MIN_DAYS. Never "off target": a week off its mean is said as a number, neutrally (rulebook N9).
 */
export function weekVerdictWords(w: WeekGrade): string {
  if (w.onTrack === null) return ''
  if (w.onTrack) return 'on track'
  const d = w.kcal - w.targetKcal
  return `about ${kcal(d)} kcal a day ${d > 0 ? 'over' : 'under'}`
}

/** Protein's half: "above the 144 g floor" / "under the 144 g floor". Empty below WEEK_MIN_DAYS. */
export function weekProteinWords(w: WeekGrade): string {
  if (w.proteinMet === null) return ''
  return `${w.proteinMet ? 'above' : 'under'} the ${w.proteinFloorG} g floor`
}
