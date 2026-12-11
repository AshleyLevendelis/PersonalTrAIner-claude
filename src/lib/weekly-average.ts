import type { MacroTargets } from '@/lib/types'
import type { EatenDay } from '@/lib/meal-store'
import { addDays } from '@/lib/session-move'
import { gradeWeek, weekVerdictWords, weekProteinWords, type WeekGrade } from '@/lib/meal-day-grade'

// ---------------------------------------------------------------------------
// THE WEEK'S AVERAGE (his 13 Nov 2026 strategy, slice 4d; docs/plans/flexible-nutrition.md). Monday to Sunday, the
// FINISHED days he logged something on, averaged. A day over is not a failure if the week lands: body composition
// follows the week's energy balance (CSCS, population-level nutrition). Display only: nothing here cuts a later day,
// which is also slice 5's "no compensation" rule.
//
// Finished days only: today is still being eaten, and averaging a half-logged day in would read every week as under.
// A day with nothing logged is left out and COUNTED, so "3 days logged" never passes itself off as the week.
//
// JUDGED ON THE MEAN SINCE 11 DEC 2026 (Ashley, the coaching rulebook's Decision 4 and N9; meal-day-grade.ts): from 3
// logged days the line says "on track" (the mean within 10% of target) or how far off a day on average, and protein
// against its 90% floor. Never "off target": a week off its mean is said as a number.
//
// A DAY COUNTS ONCE IT IS LOGGED ENOUGH TO SAY SOMETHING (the lead's review, 11 Dec 2026; the threshold mine, as a
// nutritionist): logged calories at half the day's target or more. A planned deficit sits 15-25% under target, so a
// day logged at under half is nearly always a day not finished logging (one meal in), and averaging it in would read
// every such week as "under" and steer him to eat more. Those days are left out of the mean and counted, and the line
// says so. A genuinely very low day is the coach's to raise, not a number to average.
// ---------------------------------------------------------------------------

/** A day's logged calories must reach this share of the target to count in the week's average. */
const COUNTED_DAY_SHARE = 0.5

export interface WeeklyAverage {
  /** Finished days this week logged enough to count (calories at COUNTED_DAY_SHARE of target or more). */
  daysLogged: number
  /** Finished days with something logged, but too little to count. */
  daysPartial: number
  /** Finished days this week (Monday up to yesterday). */
  daysSoFar: number
  kcal: number
  protein: number
  targetKcal: number
  targetProtein: number
  /** The grade of the days logged (meal-day-grade.ts). */
  grade: WeekGrade
}

/** "2026-11-09" for any date in that Monday-to-Sunday week. Walked as a calendar date (session-move's addDays), never a timestamp. */
export function mondayOfDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const back = (new Date(y, m - 1, d).getDay() + 6) % 7
  return addDays(date, -back)
}

/** The finished days of this week before today, Monday first. Empty on a Monday. */
export function finishedDaysThisWeek(today: string): string[] {
  const out: string[] = []
  for (let i = 0, day = mondayOfDate(today); i < 7 && day < today; i++, day = addDays(day, 1)) out.push(day)
  return out
}

/** The average over the days he logged, or null when no finished day this week has anything logged. */
export function weeklyAverage(eaten: Record<string, EatenDay>, today: string, targets: MacroTargets): WeeklyAverage | null {
  const days = finishedDaysThisWeek(today)
  const any = days.map(d => eaten[d]).filter((e): e is EatenDay => !!e && e.meals > 0)
  const logged = any.filter(e => !(targets.calories > 0) || e.kcal >= targets.calories * COUNTED_DAY_SHARE)
  if (logged.length === 0) return null
  const sum = logged.reduce((a, e) => ({ kcal: a.kcal + e.kcal, protein: a.protein + e.protein }), { kcal: 0, protein: 0 })
  const grade = gradeWeek(logged.map(e => ({ calories: e.kcal, protein: e.protein })), targets)!
  return {
    grade,
    daysLogged: logged.length,
    daysPartial: any.length - logged.length,
    daysSoFar: days.length,
    kcal: Math.round(sum.kcal / logged.length),
    protein: Math.round(sum.protein / logged.length),
    targetKcal: Math.round(targets.calories),
    targetProtein: Math.round(targets.protein),
  }
}

const n = (v: number) => Math.round(v).toLocaleString('en-GB')
const days = (k: number) => `${k} day${k === 1 ? '' : 's'}`

/**
 * "This week so far: 2,140 kcal a day against 2,200, on track; protein 150 g a day, above the 144 g floor (3 days
 * logged)." Under 3 logged days the numbers only: "…against 2,200, protein 150 g against 160 (2 days logged)".
 */
export function weeklyAverageLine(a: WeeklyAverage): string {
  const verdict = weekVerdictWords(a.grade)
  const partial = a.daysPartial > 0 ? `; ${a.daysPartial} only partly logged, left out` : ''
  const logged = ` (${days(a.daysLogged)} logged${a.daysLogged < a.daysSoFar ? ` of ${a.daysSoFar}` : ''}${partial}).`
  if (!verdict) return `This week so far: ${n(a.kcal)} kcal a day against ${n(a.targetKcal)}, protein ${a.protein} g against ${a.targetProtein}${logged}`
  const protein = weekProteinWords(a.grade)
  return `This week so far: ${n(a.kcal)} kcal a day against ${n(a.targetKcal)}, ${verdict}; protein ${a.protein} g a day${protein ? `, ${protein}` : ''}${logged}`
}

/** The starter tier's line (show numbers off): the count only, never a number of calories or grams. */
export function weeklyLoggedLine(a: WeeklyAverage): string {
  return `This week so far: food logged on ${days(a.daysLogged)}${a.daysLogged < a.daysSoFar ? ` of ${a.daysSoFar}` : ''}.`
}
