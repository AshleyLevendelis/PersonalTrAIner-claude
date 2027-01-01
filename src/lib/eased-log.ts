// ---------------------------------------------------------------------------
// THE FIRST SESSION BACK, READ AS THE ONE THE PLAN HELD (28 Dec 2026, the review of come-back.ts). That day's low reps are swapped for 8-10 at a
// lighter weight, so his log holds 50 kg for 10 where the block asks 4-6. Read like any other session, it became the lift's weight: 52.5 kg the
// week after for a man who had come back from 57.5, and 95 where the plan and the ordinary return both said 105, for the rest of the block.
//
// THE RULE (the lead's, CSCS): another rep range is carried by its estimated max. The weight he did at that day's reps and effort is said at the
// reps and effort of the set it stood for: the weight the same card would have asked for the planned set, back from the same break (kept on the row
// when the day is written, `back_from`), or, without it, the sum that made it lighter, run backwards. So it counts as an ordinary session at an
// ordinary returning weight: the top of the range earns one step, short of the top holds, and no more than that weight is ever read into it. SHORT OF THE BOTTOM on any set,
// or cut short (fewer sets than asked), is read at the weight he lifted, as it stands. "Too easy" that day earns no search
// (it was easy on purpose), and it is never one of "two sessions running", up or down.
//
// ONE PLACE. Whoever reads his log for a weight (today's card, the summary's next session, the weeks-ahead forecast, the questions the card asks,
// the coach's findings) is handed the plan and the reads through here. What he lifted, his history and his bests are never touched. FROM 28 WEEKS
// PREGNANT nothing is converted: her weights hold at what she LIFTED.
// ---------------------------------------------------------------------------
import type { Exercise, ExerciseSetLog, MesocycleWeek, UserProfile, WorkoutDay } from './types'
import { impliedMaxKg, weightForMaxKg, loadingMode, roundToPlate } from './load-prescription'
import { getExerciseEntry, getExerciseId } from './exercise-db'
import { planDayDate } from './plan-guard'
import { dayNameOf } from './session-move'
import type { TrainedBack } from './back-sessions'
import { effortFromRpe } from './lift-effort'
import { planWeekIsLate } from './late-pregnancy-hold'

interface Stood { asked: Exercise; stoodFor: Exercise }
/** By date: the rows of that day's session whose reps were moved, beside the planned rows they stood for. */
type EasedDays = ReadonlyMap<string, ReadonlyMap<string, Stood>>

const range = (label: string | undefined): [number, number] | null => { const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(label ?? ''); return m ? [Number(m[1]), Number(m[2] ?? m[1])] : null }
/** The first session back, by its mark: rows decided `true`, with the planned day kept behind it. */
export const isFirstSessionBack = (d: WorkoutDay): boolean => !!d.lightened_from && d.exercises.some(e => e.eased_back === true)

/** That day's row as the plan held it, with the sets it asked for: what a session there is judged against. */
function asPlanned(d: WorkoutDay): WorkoutDay {
  const { lightened_from, ...day } = d
  return { ...day, exercises: d.exercises.map(e => {
    const was = e.eased_back === true ? lightened_from!.planned.exercises.find(x => x.name === e.name) : undefined
    return was ? { ...was, sets: e.sets, per_set_load: undefined, eased_back: true } : e
  }) }
}

/** That day's weight, said for the planned set. Lighter than his card asked, it is lighter by the same share; heavier, it is still that weight. */
function saidWeight(kg: number, asked: Exercise, stoodFor: Exercise): { weight_kg?: number } {
  const entry = getExerciseEntry(asked.name), at = asked.back_from
  if (!(kg > 0) || !entry) return {}
  if (at?.kg && at.as_kg) return { weight_kg: Math.max(kg, kg >= at.kg - 1e-9 ? at.as_kg : roundToPlate(at.as_kg * kg / at.kg, loadingMode(entry))) }
  const max = impliedMaxKg(kg, asked.reps, asked.intensity), said = max == null ? null : weightForMaxKg(max, stoodFor.reps, stoodFor.intensity)
  return said == null ? {} : { weight_kg: Math.max(kg, Math.min(roundToPlate(said, loadingMode(entry)), stoodFor.suggested_load_kg ?? Infinity)) }
}

/** Did he fall short of what was asked that day, on any set of it, or stop before the last one? */
function fellShort(rows: readonly ExerciseSetLog[], asked: Exercise): boolean {
  const now = range(asked.reps), done = rows.filter(s => !s.is_warmup && !((s.drop_index ?? 0) > 0))
  return done.length < asked.sets || (!!now && done.some(s => s.reps_completed < now[0]))
}

/** `short`: he missed that day's reps or its last sets (28 Dec 2026, the third review). Then the weight is what he lifted and no more: 62.5 for 5 of the 8 asked had been read as 67.5. */
function setAsPlanned(s: ExerciseSetLog, { asked, stoodFor }: Stood, short: boolean): ExerciseSetLog {
  const now = range(asked.reps), was = range(stoodFor.reps), kg = Number(s.weight_kg)
  // (Easy was the point of the day: it is no answer about the weight.)
  const rpe = effortFromRpe(s.rpe) === 'easy' ? null : s.rpe
  // (The same reps, asked easier: a plate lighter than the ordinary return where the effort made it so, and read as that.)
  if (!now || !was || asked.reps === stoodFor.reps) return { ...s, rpe, ...(asked.back_from && !short ? saidWeight(kg, asked, stoodFor) : {}) }
  // The top is the top and the bottom the bottom; under it he is as far short; over it no further than the top.
  const n = s.reps_completed, reps = n >= now[1] ? was[1] : n < now[0] ? Math.max(1, was[0] - (now[0] - n)) : Math.min(was[1], was[0] + (n - now[0]))
  return { ...s, rpe, reps_completed: reps, ...(short ? {} : saidWeight(kg, asked, stoodFor)), ...(short || kg > 0 || asked.back_from?.as_added_kg == null || s.added_load_kg != null ? {} : { added_load_kg: asked.back_from.as_added_kg }) }
}

/**
 * The plan and the log with that session read as an ordinary one. The very same plan, and `log` the identity, where there is no such day
 * behind `today` (nearly always). `today`'s own session is never touched: it is still being done. `found`: the sessions the log itself says were
 * (back-sessions.ts), on the dates he did them; the marks in the plan answer for the rest.
 */
export function readAsOrdinary<W extends MesocycleWeek[] | null | undefined>(mesocycle: W, planCreatedAt: string | null | undefined, today: string, profile: UserProfile | null | undefined, found: readonly TrainedBack[] = []): {
  mesocycle: W; days: (days: WorkoutDay[]) => WorkoutDay[]; log: (exerciseId: string, rows: ExerciseSetLog[]) => ExerciseSetLog[]; any: boolean
} {
  const eased = new Map<string, Map<string, Stood>>(), swapped = new Map<WorkoutDay, WorkoutDay>(), added = new Map<WorkoutDay[], WorkoutDay[]>()
  const backs: TrainedBack[] = found.filter(b => b.date < today)
  if (planCreatedAt) for (const w of mesocycle ?? []) for (const d of w.days) {
    if (!isFirstSessionBack(d)) continue
    const date = d.lightened_from!.on ?? planDayDate(planCreatedAt, w.week_number, d.day)
    if (date != null && date < today && !backs.some(b => b.date === date || b.day === d)) backs.push({ date, week: w.week_number, day: d })
  }
  if (planCreatedAt) for (const { date, week, day: d } of backs) {
    const w = mesocycle?.find(x => x.week_number === week)
    // (A testing week is a test: what he lifted in it is the answer, also on his first day back.)
    if (!w || w.isCalibrationWeek || (profile && planWeekIsLate(profile, planCreatedAt, week))) continue
    let here = w.days.find(x => x.day === dayNameOf(date))
    if (!here) { here = { day: dayNameOf(date), focus: '', exercises: [] }; added.set(w.days, [...(added.get(w.days) ?? []), here]) }
    const planned = isFirstSessionBack(d) ? asPlanned(d) : d, was = swapped.get(here) ?? here
    // On the plan's own day it is that day. Trained on another one (moved, borrowed), its rows are read on the date he did them.
    swapped.set(here, here.day === d.day ? planned : { ...was, exercises: [...was.exercises.filter(e => !planned.exercises.some(x => x.name === e.name)), ...planned.exercises] })
    if (isFirstSessionBack(d)) eased.set(date, new Map(d.exercises.flatMap(asked => { const stoodFor = asked.eased_back === true ? planned.exercises.find(e => e.name === asked.name) : undefined; return stoodFor ? [[getExerciseId(asked.name), { asked, stoodFor }] as const] : [] })))
  }
  if (swapped.size === 0) return { mesocycle, days: d => d, log: (_id, rows) => rows, any: false }
  const days = (list: WorkoutDay[]) => {
    const extra = added.get(list) ?? []
    return extra.length > 0 || list.some(d => swapped.has(d)) ? [...list, ...extra].map(d => swapped.get(d) ?? d) : list
  }
  return {
    any: true, days,
    mesocycle: mesocycle!.map(w => { const next = days(w.days); return next === w.days ? w : { ...w, days: next } }) as W,
    log: (id, rows) => rows.map(s => { const at = s.date ? (eased as EasedDays).get(s.date)?.get(id) : undefined; return at ? setAsPlanned(s, at, fellShort(rows.filter(x => x.date === s.date), at.asked)) : s }),
  }
}

type SetReads = {
  lastSessionSets: (uid: string, id: string, before: string, o?: { throwOnFail?: boolean; onFail?: () => void }) => Promise<ExerciseSetLog[]>
  sessionReader?: (uid: string, id: string, o?: { onFail?: () => void }) => (before: string) => Promise<ExerciseSetLog[]>
}
/** The card's own reads (todays-card-weights.ts CardWeightsReads), answering with that session as an ordinary one. */
export function readsAsOrdinary<R extends SetReads & { recommendation: (uid: string, name: string, date: string, high: number, ctx?: { readSets?: (before: string) => Promise<ExerciseSetLog[]>; onReadFail?: () => void }) => Promise<unknown> }>(given: R, log: (id: string, rows: ExerciseSetLog[]) => ExerciseSetLog[]): R {
  const reader = (uid: string, id: string, o?: { onFail?: () => void }) => {
    const read = given.sessionReader ? given.sessionReader(uid, id, o) : (b: string) => given.lastSessionSets(uid, id, b, o)
    return (b: string) => read(b).then(rows => log(id, rows))
  }
  return {
    ...given,
    lastSessionSets: ((uid, id, before, o) => given.lastSessionSets(uid, id, before, o).then(rows => log(id, rows))) as R['lastSessionSets'],
    ...(given.sessionReader ? { sessionReader: reader } : {}),
    recommendation: ((uid, name, date, high, ctx = {}) => {
      const id = getExerciseId(name), own = ctx.readSets
      return given.recommendation(uid, name, date, high, { ...ctx, readSets: own ? (b: string) => own(b).then(rows => log(id, rows)) : reader(uid, id, { onFail: ctx.onReadFail }) })
    }) as R['recommendation'],
  }
}
