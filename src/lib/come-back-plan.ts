// The first session back written into the plan, and the lighter days after it (come-back.ts says what they are and why). Its own file so the card
// does not load it.
import { leadsSession } from './smart-blocks-apply'
import type { Exercise, MesocycleWeek, UserProfile, WorkoutDay } from './types'
import type { LayoffStatus } from './layoff'
import { RETURN_WEEK2_SETS } from './layoff'
import { comeBackRow } from './come-back'
import { dayFingerprint } from './lighter-today'
import { getExerciseEntry } from './exercise-db'
import { addDays, dayNameOf } from './session-move'
import { isFirstSessionBack } from './eased-log'

/**
 * THE SAME DAY, WRITTEN INTO THE PLAN: the week with today's session made smaller, or null when there is nothing to write (no break, no
 * lifting today, decided already, or a session he or the app has made lighter). The planned day is kept, its rows marked as decided, so
 * the full session he asks back stays full.
 */
export function planComeBack(week: MesocycleWeek | undefined, dayName: string, status: LayoffStatus, profile: Pick<UserProfile, 'age'>): MesocycleWeek | null {
  const day = openDay(week, dayName)
  if (!week || !day) return null
  const exercises = day.exercises.map(e => comeBackRow(e, status, profile.age))
  if (exercises.every((e, i) => e === day.exercises[i])) return null
  return written(week, day, { ...day, exercises, lightened_today: true })
}
/** Today's session where nothing about it has been decided yet. */
function openDay(week: MesocycleWeek | undefined, dayName: string): WorkoutDay | undefined {
  const day = week?.days.find(d => d.day === dayName)
  return !day || day.lightened_from || day.lightened_today || day.exercises.some(e => e.eased_back != null) ? undefined : day
}
/** The week with the smaller day in it, the planned one kept behind it for "Put the full session back". */
function written(week: MesocycleWeek, day: WorkoutDay, smaller: WorkoutDay): MesocycleWeek {
  const planned: WorkoutDay = { ...day, exercises: day.exercises.map(e => ({ ...e, eased_back: false })) }
  return { ...week, days: week.days.map(d => (d === day ? { ...smaller, lightened_from: { planned, left: dayFingerprint(smaller) } } : d)) }
}

/** The dates something was lifted on, oldest first. */
export const datesOf = (rows: readonly { date: string }[]): string[] => [...new Set(rows.map(r => r.date))].filter(Boolean).sort()

/** The day of that session back, if one was done in the thirteen days before today: its mark in the plan, and a session logged on it or since. */
export function backSince(mesocycle: readonly MesocycleWeek[], today: string, lastSessionDate: string | null, dateOf: (week: number, day: string) => string | null): string | null {
  const dates = mesocycle.flatMap(w => w.days.filter(isFirstSessionBack).map(d => d.lightened_from!.on ?? dateOf(w.week_number, d.day))).filter((d): d is string => d != null && d < today && d >= addDays(today, -13))
  const last = dates.sort().pop() ?? null
  return last != null && lastSessionDate != null && lastSessionDate >= last ? last : null
}

/**
 * THE TWO WEEKS AFTER IT (28 Dec 2026, the lead's rule: the second week back holds about 85% of the sets). BASIS: the coaching rulebook's T13,
 * "back to plan over two weeks": the muscles and joints that were not in that first session meet their work again for the first time in weeks.
 * It holds from the session after the first one, not from the eighth day: a full session on the Tuesday and a smaller one the Monday after would run
 * backwards. The sets come off the small work from the end of the session, one each and never under two; the main lift gives last. Weights,
 * reps and effort are the plan's, eased by nothing. A lighter week, or a testing one, is left as it is.
 */
export function planEasingBack(week: MesocycleWeek | undefined, dayName: string, since: string): MesocycleWeek | null {
  const day = openDay(week, dayName)
  if (!week || !day || week.is_deload || week.isCalibrationWeek) return null
  const counts = (e: Exercise) => { const t = getExerciseEntry(e.name)?.mechanics_tier; return e.tier !== 'tier_0_primer' && !e.jump_block && t !== 'primer' && t !== 'cardio' }
  const had = day.exercises.filter(counts).reduce((n, e) => n + e.sets, 0)
  let off = had - Math.round(had * RETURN_WEEK2_SETS)
  if (off <= 0) return null
  const sets = new Map(day.exercises.map(e => [e, e.sets]))
  const main = day.exercises.find(e => counts(e) && leadsSession(e)) ?? day.exercises.find(counts)
  const order = [...day.exercises].reverse().filter(e => counts(e) && e !== main)
  for (const from of [order, main ? [main] : []]) for (const e of from) {
    // (A pair done back to back keeps the same sets on both.)
    const pair = e.superset_label ? from.filter(x => x.superset_label?.[0] === e.superset_label![0]) : [e]
    if (off < 1 || pair.some(x => sets.get(x)! <= 2 || sets.get(x) !== x.sets)) continue
    for (const x of pair) { sets.set(x, sets.get(x)! - 1); off -= 1 }
  }
  const exercises = day.exercises.map(e => (sets.get(e) === e.sets ? e : { ...e, sets: sets.get(e)!, ...(e.per_set_load ? { per_set_load: e.per_set_load.slice(-sets.get(e)!).map((s, i) => ({ ...s, set_number: i + 1 })) } : {}) }))
  if (exercises.every((e, i) => e === day.exercises[i])) return null
  return written(week, day, { ...day, exercises, lightened_today: true, easing_back_until: addDays(since, 14) })
}

/** What the card asked for that day's set, beside what it would have asked for the planned one. */
export const backFrom = (asked: Exercise, planned: Exercise): NonNullable<Exercise['back_from']> => ({ kg: asked.suggested_load_kg ?? null, as_kg: planned.suggested_load_kg ?? null, ...(planned.suggested_added_load_kg != null ? { as_added_kg: planned.suggested_added_load_kg } : {}) })

export interface ComeBackInput {
  profileId: string
  /** The profile the card is drawn with (temporary ease-offs laid over). */
  profile: UserProfile
  mesocycle: MesocycleWeek[]
  planCreatedAt: string
  liveWeek: number
  today: string
  status: LayoffStatus
  lastSessionDate: string | null
  /** The plan's session he trains today, when it is not the one printed on this weekday (moved or borrowed). */
  trains?: { week: number; day: string }
  /** The date of the first session back, read off the log (back-sessions.ts backBefore); null for none. Absent: the plan's marks say. */
  since?: string | null
}
/** What an open writes about a return today: the first session back, or one of the two weeks after it. Null: nothing. */
export async function comeBackToday(i: ComeBackInput, rowsOf?: (workout: WorkoutDay) => Promise<Exercise[] | null>): Promise<MesocycleWeek | null> {
  const live = i.mesocycle.find(w => w.week_number === i.liveWeek), at = i.trains ?? { week: i.liveWeek, day: dayNameOf(i.today) }
  const dayName = at.day, holds = i.mesocycle.find(w => w.week_number === at.week)
  const week = planComeBack(holds, dayName, i.status, i.profile)
  const { planDayDate } = await import('./plan-guard')
  if (!week) {
    const since = i.since !== undefined ? i.since : backSince(i.mesocycle, i.today, i.lastSessionDate, (w, d) => planDayDate(i.planCreatedAt, w, d))
    return since ? planEasingBack(holds, dayName, since) : null
  }
  const day = week.days.find(d => d.day === dayName)!
  if (planDayDate(i.planCreatedAt, at.week, dayName) !== i.today) day.lightened_from!.on = i.today
  if (day.exercises.every(e => e.eased_back !== true)) return week
  // WHAT TODAY'S CARD ASKS, AND WHAT IT WOULD HAVE ASKED FOR THE PLANNED SETS: the card's own reader, twice. Not read in time, the day is
  // written without it and the sum is run backwards instead (eased-log.ts).
  const read = rowsOf ?? (async (workout: WorkoutDay) => (await import('./todays-card-weights')).todaysCardRows({ profileId: i.profileId, today: i.today, liveWeek: i.liveWeek, workout, liveWeekPlan: live!.days, mesocycle: i.mesocycle, planCreatedAt: i.planCreatedAt, currentWeek: live, profile: i.profile, layoff: i.status }, { known: { layoff: true, adaptations: true } }))
  const [asked, planned] = await Promise.all([read({ ...day, lightened_from: undefined }), read(day.lightened_from!.planned)]).catch(() => [null, null])
  if (!asked || !planned) return week
  const exercises = day.exercises.map(e => {
    if (e.eased_back !== true) return e
    const a = asked.find(x => x.name === e.name), p = planned.find(x => x.name === e.name)
    return a && p ? { ...e, back_from: backFrom(a, p) } : e
  })
  return { ...week, days: week.days.map(d => (d === day ? { ...day, exercises } : d)) }
}
