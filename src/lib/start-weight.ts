// ---------------------------------------------------------------------------
// "START AT 47.5 KG PER LEG" (22 Dec 2026): the weight a swap or an addition puts on the row, said on each option before the
// tap. It is THE NUMBER THE ROW THEN SHOWS, so it is asked of whatever draws that row: today's card works its weight out
// from his log (todays-card-weights.ts), and an option said 47.5 while the card then said 75, because he had done 75 last
// week and the option had read the plan. Another day's row shows the plan's own number, so there the plan is the answer.
// Null when the card's reads do not land in time: a weight not said, never a wrong one.
// ---------------------------------------------------------------------------
import { exerciseLoadBadge, loadPhrase } from './exercise-week'
import { layoffStatus, NO_LAYOFF, type LayoffStatus } from './layoff'
import { dayNameOf } from './session-move'
import { getLastSessionSets, getLastWorkingSessionDate } from './set-log-store'
import { getDoubleProgressionRecommendation } from './progression-engine'
import { todaysCardRows, type CardWeightsReads } from './todays-card-weights'
import type { MesocycleWeek, UserProfile } from './types'

const START_WEIGHT_BUDGET_MS = 8000

/**
 * THE CARD'S READS, EACH MADE ONCE while a list is open: nine options price against the same other lifts of the day. Keyed
 * by the lift, the date and the reps asked; a failed read is passed on as one to every asker.
 */
export function readsOnce(base: CardWeightsReads = { lastSessionSets: getLastSessionSets, recommendation: getDoubleProgressionRecommendation }): CardWeightsReads {
  const sets = new Map<string, Promise<{ rows: Awaited<ReturnType<CardWeightsReads['lastSessionSets']>>; failed: boolean }>>()
  const recs = new Map<string, Promise<{ rec: Awaited<ReturnType<CardWeightsReads['recommendation']>>; failed: boolean }>>()
  return {
    lastSessionSets: async (uid, id, before, o = {}) => {
      const key = `${uid}|${id}|${before}|${o.throwOnFail ? 't' : ''}`
      let p = sets.get(key)
      if (!p) { let failed = false; p = base.lastSessionSets(uid, id, before, { ...o, onFail: () => { failed = true } }).then(rows => ({ rows, failed })); sets.set(key, p) }
      const r = await p
      if (r.failed) o.onFail?.()
      return r.rows
    },
    recommendation: async (uid, name, date, high, ctx = {}) => {
      const key = `${uid}|${name}|${date}|${high}`
      let p = recs.get(key)
      if (!p) { let failed = false; p = base.recommendation(uid, name, date, high, { ...ctx, onReadFail: () => { failed = true } }).then(rec => ({ rec, failed })); recs.set(key, p) }
      const r = await p
      if (r.failed) ctx.onReadFail?.()
      return r.rec
    },
  }
}

export async function startsAtAfter(i: {
  /** The plan with the change in it, by the change's own function. */
  after: MesocycleWeek[]
  weekNumber: number
  /** The plan row's day, and the weekday it is shown on when that is another (a moved session). */
  dayName: string
  sayDay?: string
  exerciseName: string
  profileId: string | undefined
  profile: UserProfile
  today: string
  liveWeek: number
  planCreatedAt: string | undefined
  adaptationsKnown?: boolean
  reads?: CardWeightsReads
  /** The break he is coming back from; read here when not given. */
  layoff?: () => Promise<string | null>
}): Promise<string | null> {
  const week = i.after.find(w => w.week_number === i.weekNumber)
  const day = week?.days.find(d => d.day === i.dayName)
  let row = day?.exercises.find(e => e.name === i.exerciseName)
  if (!week || !day || !row) return null
  if (i.weekNumber === i.liveWeek && (i.sayDay ?? i.dayName) === dayNameOf(i.today) && i.profileId) {
    let status: LayoffStatus | null = null
    try { status = layoffStatus(await (i.layoff ?? (() => getLastWorkingSessionDate(i.profileId!, i.today)))(), i.today) } catch { /* not known: the card shows no easing either */ }
    const rows = await todaysCardRows({
      profileId: i.profileId, today: i.today, liveWeek: i.liveWeek, workout: day, liveWeekPlan: week.days, mesocycle: i.after,
      planCreatedAt: i.planCreatedAt, currentWeek: week, profile: i.profile, layoff: status ?? NO_LAYOFF,
    }, { budgetMs: START_WEIGHT_BUDGET_MS, reads: i.reads, known: { layoff: status != null, adaptations: i.adaptationsKnown ?? false } })
    row = rows?.find(e => e.name === i.exerciseName)
    if (!row) return null
  }
  return row.suggested_load_kg == null ? null : loadPhrase(exerciseLoadBadge(row, null))?.replace(/^~/, '') ?? null
}
