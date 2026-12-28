// ---------------------------------------------------------------------------
// WHICH SESSION WAS THE FIRST ONE BACK, READ OFF THE LOG ITSELF (28 Dec 2026, the second review of the paired fixes). The light first session
// was known only by the mark App writes into the plan when it opens. Opened with no signal, on a day whose session was moved or borrowed, with a
// save that failed or a set ticked before the write, there was no mark, and eased-log.ts read that session as his new strength: 50 kg where the
// ordinary return says 57.5, for the rest of the block.
//
// So the mark is a convenience. THE LOG SAYS IT: a session of the plan's with 21 days or more since anything was lifted before it. What the plan
// asked that day is worked out again exactly as the card did (come-back.ts, and the card's own reader for the two weights), and the days of the
// two weeks after it that he did in the smaller number of sets count as whole. Kept off the plan: nothing here is saved.
//
// NEVER a workout of his own or a circuit; never a deload or a testing week he trained through (light is not back: only the gap says back); never a
// day he asked back in full or did as the plan printed it; and nothing where the log could not be read (the marks alone answer then).
// ---------------------------------------------------------------------------
import type { Exercise, ExerciseSetLog, MesocycleWeek, UserProfile, WorkoutDay } from './types'
import { layoffStatus, easesWeights } from './layoff'
import { getExerciseId } from './exercise-db'
import { addDays, dayNameOf, daysBetween } from './session-move'
import { planWeekForDate } from './plan-week'
import { planComeBack, planEasingBack, datesOf, backFrom } from './come-back-plan'
import { isFirstSessionBack } from './eased-log'

/** Today's card, for the rows of a day gone by: what it asked on that date, in the week it falls in (todays-card-weights.ts todaysCardRows). */
export type RowsOn = (date: string, week: MesocycleWeek, workout: WorkoutDay, status: ReturnType<typeof layoffStatus>, mesocycle: MesocycleWeek[], earlier: readonly TrainedBack[]) => Promise<Exercise[] | null>
/** The plan's day he trained on a date, as the plan would hold it with its marks: `week` is where the date falls. */
export interface TrainedBack { date: string; week: number; day: WorkoutDay }

const plans = (s: ExerciseSetLog) => !s.is_warmup && !s.circuit && !s.own && (s.drop_index ?? 0) === 0
const range = (r: string | undefined): [number, number] | null => { const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(r ?? ''); return m ? [Number(m[1]), Number(m[2] ?? m[1])] : null }

/** The plan's session these sets are: the day of that week, or of the weeks beside it, holding most of its lifts. That date's own weekday wins a tie. */
function dayTrained(mesocycle: readonly MesocycleWeek[], week: number, date: string, rows: readonly ExerciseSetLog[]): { week: MesocycleWeek; day: WorkoutDay } | null {
  const ids = new Set(rows.map(r => r.exercise_id)), names = new Set(rows.map(r => r.exercise_name))
  let best: { week: MesocycleWeek; day: WorkoutDay; n: number } | null = null
  for (const w of [week, week - 1, week + 1].map(n => mesocycle.find(x => x.week_number === n))) for (const day of w ? [...w.days].sort((a, b) => Number(b.day === dayNameOf(date)) - Number(a.day === dayNameOf(date))) : []) {
    const n = day.exercises.filter(e => ids.has(getExerciseId(e.name)) || names.has(e.name)).length
    if (n > (best?.n ?? 0)) best = { week: w!, day, n }
  }
  const lifts = new Set(rows.map(r => r.exercise_id ?? r.exercise_name)).size
  return best && best.n * 2 >= lifts ? best : null
}

/** The first sessions back in the log, and the smaller sessions of the two weeks after each. */
export async function trainedBacks(mesocycle: MesocycleWeek[], planCreatedAt: string, profile: UserProfile | null | undefined, rows: readonly ExerciseSetLog[], rowsOn: RowsOn): Promise<TrainedBack[]> {
  const byDate = new Map<string, ExerciseSetLog[]>()
  for (const r of rows) if (!r.is_warmup && r.date) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r])
  const dates = [...byDate.keys()].sort(), out: TrainedBack[] = []
  const from = planCreatedAt.slice(0, 10)
  let since: string | null = null
  for (const [i, date] of dates.entries()) {
    if (date < from || i === 0) continue
    const sets = byDate.get(date)!.filter(plans), status = layoffStatus(dates[i - 1], date), back = easesWeights(status)
    if (sets.length === 0) { if (back) since = null; continue }
    const inWindow = !back && since != null && daysBetween(since, date) <= 13
    if (back) since = null
    if (!back && !inWindow) continue
    const at = planWeekForDate(date, mesocycle, planCreatedAt, [])
    const did = at && dayTrained(mesocycle, at.week, date, sets)
    if (!at || !did) continue
    const { week, day } = did, on = date, live = mesocycle.find(w => w.week_number === at.week) ?? week
    if (back) {
      since = date
      if (isFirstSessionBack(day)) { out.push({ date: on, week: at.week, day }); continue }
      // (Asked back in full, made easier by him, or no change to make: his sets are what they look like.)
      const small = planComeBack(week, day.day, status, { age: profile?.age as number })?.days.find(d => d.day === day.day)
      if (!small?.lightened_from) continue
      const planned = small.lightened_from.planned
      const [asked, whole] = await Promise.all([rowsOn(on, live, { ...small, lightened_from: undefined }, status, mesocycle, [...out]), rowsOn(on, live, planned, status, mesocycle, [...out])]).catch(() => [null, null])
      const exercises = small.exercises.map(e => {
        if (e.eased_back !== true) return e
        const a = asked?.find(x => x.name === e.name), p = whole?.find(x => x.name === e.name), was = planned.exercises.find(x => x.name === e.name)!
        const mine = sets.filter(s => s.exercise_name === e.name || s.exercise_id === getExerciseId(e.name)), as = range(was.reps)
        const kg = Math.max(0, ...mine.map(s => Number(s.weight_kg)))
        // HE DID WHAT THE PLAN PRINTED: its reps, at a weight nearer its own than the lighter one's. Read as it stands.
        const full = mine.length > 0 && was.reps !== e.reps && as != null && mine.every(s => s.reps_completed <= as[1]) && kg > 0 && a?.suggested_load_kg != null && p?.suggested_load_kg != null
          && kg > (a.suggested_load_kg + p.suggested_load_kg) / 2
        if (full) return { ...was, eased_back: false }
        return a && p ? { ...e, back_from: backFrom(a, p) } : e
      })
      out.push({ date: on, week: at.week, day: { ...small, exercises } })
    } else if (!day.lightened_from && !day.lightened_today) {
      // THE SMALLER SESSIONS AFTER IT: fewer sets than printed, and no fewer than that session asks, is the whole of it.
      const eased = planEasingBack(week, day.day, since!)?.days.find(d => d.day === day.day)
      if (!eased) continue
      const exercises = day.exercises.map((e, k) => {
        const n = sets.filter(s => s.exercise_name === e.name || s.exercise_id === getExerciseId(e.name)).length, asks = eased.exercises[k].sets
        return n >= asks && n < e.sets ? { ...eased.exercises[k], sets: n } : e
      })
      if (exercises.some((e, k) => e !== day.exercises[k])) out.push({ date: on, week: at.week, day: { ...day, exercises } })
    }
  }
  return out
}

/** The date of a first session back in the thirteen days before `today`, off the log: null when there is none, undefined when it was not read. */
export function backBefore(rows: readonly ExerciseSetLog[] | null, today: string): string | null | undefined {
  if (!rows) return undefined
  const dates = datesOf(rows).filter(d => d < today)
  for (let i = dates.length - 1; i >= 1 && dates[i] >= addDays(today, -13); i--) {
    if (easesWeights(layoffStatus(dates[i - 1], dates[i]))) return rows.some(r => r.date === dates[i] && plans(r)) ? dates[i] : null
  }
  return null
}
