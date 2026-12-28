import { getActiveMesocycleWeek } from './calculations'
import { dayHasSession } from './day-verbs'
import type { MesocycleWeek, WorkoutDay } from './types'

// ---------------------------------------------------------------------------
// WHICH PLAN WEEK A DATE IS IN, AND THAT WEEK'S DAYS (6 Oct 2026; Ashley's ruling:
// a training week runs from the day the plan started). docs/plans/week-boundaries.md.
//
// The Home and Exercise strips show a Monday-to-Sunday window, but a plan begun on a
// Thursday changes week on a Thursday, so unless the plan began on a Monday every strip
// holds two plan weeks. Resolving all seven days against ONE week's days gave the days
// of the other week that week's sessions. The answer is per DATE, and getActiveMesocycleWeek
// already gives exactly one week for a date, so this is the one place that turns a date into
// the days to look in.
// ---------------------------------------------------------------------------

interface PlanWeekOfDate {
  /** 1-based plan week this date falls in (clamped to the plan's length; dates before the plan are week 1). */
  week: number
  /** That week's days, or `fallbackDays` when the mesocycle has no such week. */
  days: WorkoutDay[]
}

/**
 * The plan week `date` (YYYY-MM-DD, a local calendar date) falls in, with its days. Null when
 * a per-date answer is impossible (no mesocycle yet, or no plan start), and the caller keeps
 * using the single week it was handed — the behaviour every legacy profile had.
 */
export function planWeekForDate(
  date: string,
  mesocycle: MesocycleWeek[] | undefined,
  planCreatedAt: string | undefined,
  fallbackDays: WorkoutDay[],
): PlanWeekOfDate | null {
  if (!mesocycle || mesocycle.length === 0 || !planCreatedAt) return null
  const week = getActiveMesocycleWeek(planCreatedAt, new Date(`${date}T12:00:00`), mesocycle.length)
  const found = mesocycle.find(w => w.week_number === week)
  return { week, days: found ? found.days : fallbackDays }
}

/**
 * The days to look a DATE up in. For any date in TODAY's plan week that is `liveDays`, exactly as
 * the caller derived them (it is what the rest of the screen shows, and what a dev week-override
 * forces, so nothing can disagree with the card beside it); for a date in any other plan week it
 * is that week's own days. `week` is that date's plan week, absent when no per-date answer exists.
 */
export function planDaysForDate(
  date: string,
  today: string,
  liveDays: WorkoutDay[],
  mesocycle: MesocycleWeek[] | undefined,
  planCreatedAt: string | undefined,
): { week: number | undefined; days: WorkoutDay[] } {
  const own = planWeekForDate(date, mesocycle, planCreatedAt, liveDays)
  if (!own) return { week: undefined, days: liveDays }
  const todays = planWeekForDate(today, mesocycle, planCreatedAt, liveDays)
  return { week: own.week, days: own.week === todays?.week ? liveDays : own.days }
}

const WEEKDAY_BY_INDEX = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/**
 * WHERE WEEK 1 BEGINS (his ruling 16 Nov 2026, "yes" to Sunday-snap plus date labels). A plan made on a day whose
 * remaining days up to Monday hold NO session in week 1 begins on that Monday: week 1 is then a whole Monday-to-Sunday
 * week and the calendar reads W1, W2, W3. Made on his Sunday 15th (a rest day) it begins Monday the 16th, so the row of
 * the 9th to the 15th, holding one rest tile, is gone.
 *
 * ONLY WHEN NOTHING IS LOST. Someone who trains on Sundays keeps the Sunday: snapping would have skipped a session, and
 * the plan stays as he ruled on 6 Oct ("the day you started"); their rows are labelled by dates instead. A plan made on
 * a Monday, or with no week 1 to read, is returned as it was.
 *
 * Reads the stamp and returns a stamp, so every reader of the plan's start sees the one answer. Applied where the plan
 * is loaded or made (App), never in the week arithmetic, which stays a function of a date and a start alone.
 */
export function snapPlanStart(createdAt: string, week1Days: readonly WorkoutDay[] | undefined): string {
  if (!week1Days || week1Days.length === 0) return createdAt
  const start = new Date(createdAt)
  if (Number.isNaN(start.getTime())) return createdAt
  const weekday = start.getDay()
  if (weekday === 1) return createdAt
  const untilMonday = (8 - weekday) % 7 || 7
  for (let i = 0; i < untilMonday; i++) {
    const name = WEEKDAY_BY_INDEX[(weekday + i) % 7]
    if (dayHasSession(week1Days.find(d => d.day === name))) return createdAt
  }
  return new Date(start.getFullYear(), start.getMonth(), start.getDate() + untilMonday, 12, 0, 0).toISOString()
}

/**
 * TODAY'S WEEK OF THE PLAN, AND WHETHER IT IS REALLY THERE (4 Dec 2026, his "week 3 and pull ups haven't gone up").
 * Today's card used to take `mesocycle.find(week)?.days || plan` with no word: a week the saved plan does not hold
 * showed the base plan, whose reps never climb, and nothing said so. It still falls back (a card is better than none),
 * and `missing` says it did, so the card can say so and the console can name the week.
 */
const warnedWeeks = new Set<string>()
export function liveWeekPlanOf(mesocycle: MesocycleWeek[] | null | undefined, liveWeek: number, plan: WorkoutDay[]): { days: WorkoutDay[]; missing: boolean } {
  if (!mesocycle || mesocycle.length === 0) return { days: plan, missing: false }
  const days = mesocycle.find(w => w.week_number === liveWeek)?.days
  if (days && days.length > 0) return { days, missing: false }
  // ONCE PER WEEK, not on every render (two readers call this each render: the card and the chat).
  const key = `${liveWeek}/${mesocycle.length}`
  if (!warnedWeeks.has(key)) {
    warnedWeeks.add(key)
    if (typeof console !== 'undefined') console.warn(`[plan-week] week ${liveWeek} is not in the saved plan (${mesocycle.length} weeks): today shows the base week`)
  }
  return { days: plan, missing: true }
}

/** The card's line when it did. */
export function baseWeekLine(liveWeek: number): string {
  return `Week ${liveWeek} isn't in your saved plan, so today shows your starting week. Its reps don't step up week to week; starting a new plan fixes it.`
}

/**
 * THE DATE A PLAN WEEK BEGINS (the lead's second review, R1, 12 Dec 2026): the plan's start plus whole weeks, as a local
 * calendar date, the inverse of getActiveMesocycleWeek. Generation dates its weeks this way from the day it builds them;
 * an edit made mid-plan must read the same dates, never "today plus the week's number" (at plan week 10 that read week 10
 * as nine weeks from TODAY, so a woman 20 weeks pregnant was held as if 29). Null with no start to read.
 */
export function planWeekStartDate(planCreatedAt: string | null | undefined, weekNumber: number): string | null {
  if (!planCreatedAt) return null
  const start = new Date(planCreatedAt)
  if (Number.isNaN(start.getTime())) return null
  const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + Math.max(0, weekNumber - 1) * 7, 12, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
