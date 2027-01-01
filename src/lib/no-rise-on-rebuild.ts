// ---------------------------------------------------------------------------
// A REBUILD NEVER MAKES THE SAME LIFT HEAVIER (26 Dec 2026, the coaches' re-mark; CSCS). Moving a session or ticking a sore
// back is not evidence that he got stronger, but a fresh week prices a lift beside whatever else is on its day: a one-leg
// press held at 50 kg beside his squat came back at 95 once the squat had gone, and a one-arm pulldown went from 30 to 42.5
// when its row moved to another day. So on every road that rebuilds, a lift he already had prints no more than it did that
// week. Only ever LOWERS. What still raises a weight: his log (a row carrying one is left alone), a correction of what he told
// us (`mayRaise`). AN INJURY CLEARED IS NOT ONE OF THEM (26 Dec 2026, the review): it had put 115 kg on the leg press to 175 the day a
// back came off the list. The work comes back at once, the weight as his sets earn it: a graded return.
// ---------------------------------------------------------------------------
import { sheetPlan } from './blueprint-edit'
import { BLUEPRINTS_IN_BUILD } from './plan-source'
import { hasLogged } from './training-base'
import type { Exercise, MesocycleWeek, UserProfile } from './types'
import { getExerciseEntry } from './exercise-db'
import { formatLoad, labelModeForEntry, loadingMode, plateStepKg, roundToPlate } from './load-prescription'

export interface NoRiseOptions {
  /** The first week the road may write. */
  liveWeek: number
  /** The days the road wrote (a kept day is never touched). Absent: every day whose object changed. */
  regenerated?: (weekNumber: number, dayName: string) => boolean
  /** The rebuild re-picks the week for a new goal or style: his weight is read across to the new reps instead of capped as it stands. */
  acrossReps?: boolean
  /** Only these lifts are held (an old plan made again from the sheet: its other weights were another generator's guesses). Absent: every lift. */
  only?: (his: Exercise) => boolean
}

const key = (s: string) => s.toLowerCase()
const midReps = (r: string | undefined): number | null => { const m = /^(\d+)(?:-(\d+))?$/.exec(r ?? ''); return m ? (Number(m[1]) + Number(m[2] ?? m[1])) / 2 : null }
/** A weight that came from him, not from the table: his sets, his own figure, or what his build-up proved. */
export const fromHim = (e: Exercise) => !!e.load_from_log || !!e.weight_set_by_user || !!e.block_hold_note || e.load_source === 'log_forecast' || e.load_source === 'ramp_estimate'
/** An old plan made again from the session sheet: only what his sets or his word stand behind is held. */
export const heldOnNewMake = (saved: readonly MesocycleWeek[], rebuilt: readonly MesocycleWeek[], profile: UserProfile): Pick<NoRiseOptions, 'only'> =>
  (BLUEPRINTS_IN_BUILD && sheetPlan(rebuilt.slice(-1)) && !sheetPlan(saved.slice(-1)) ? { only: e => fromHim(e) || hasLogged(profile, e.name) } : {})

/** The heaviest each lift stood at in one week. */
function heaviest(week: MesocycleWeek | undefined): Map<string, Exercise> {
  const out = new Map<string, Exercise>()
  for (const d of week?.days ?? []) for (const e of d.exercises) {
    const was = out.get(key(e.name))
    if (e.suggested_load_kg != null && e.suggested_load_kg > 0 && !(was && was.suggested_load_kg! >= e.suggested_load_kg)) out.set(key(e.name), e)
  }
  return out
}

/** The row at `kg` or the plate under it, its per-set weights by the same share; null where that is no lighter. */
export function lowerTo(e: Exercise, kg: number): Exercise | null {
  const entry = getExerciseEntry(e.name)
  if (!entry || e.suggested_load_kg == null) return null
  const mode = loadingMode(entry), step = plateStepKg(mode)
  let to = roundToPlate(kg, mode)
  if (to > kg + 0.01) to = roundToPlate(to - step, mode)
  if (!(to < e.suggested_load_kg)) return null
  const label = labelModeForEntry(entry), share = to / e.suggested_load_kg
  return {
    ...e, suggested_load_kg: to, suggested_load: formatLoad(to, label),
    ...(e.per_set_load?.length ? { per_set_load: e.per_set_load.map(s => { const at = Math.min(to, roundToPlate(s.load_kg * share, mode)); return { ...s, load_kg: at, display: formatLoad(at, label) } }) } : {}),
    ...(!e.load_hold || e.load_hold === 'unaffordable_step' ? { load_hold: 'coherence' as const } : {}),
  }
}

export function noRiseOnRebuild(saved: readonly MesocycleWeek[], rebuilt: MesocycleWeek[], opts: NoRiseOptions): MesocycleWeek[] {
  const old = new Map(saved.map(w => [w.week_number, { week: w, lifts: heaviest(w) }]))
  /** A lift he had, but not in this week (his blocks change accessories): the last week before it that held it, else the first after. */
  const nearest = (name: string, week: MesocycleWeek): Exercise | undefined => {
    const held = [...old.values()].filter(o => !!o.week.is_deload === !!week.is_deload && o.lifts.has(name)).map(o => ({ n: o.week.week_number, e: o.lifts.get(name)! })).sort((a, b) => a.n - b.n)
    return (held.filter(h => h.n <= week.week_number).pop() ?? held[0])?.e
  }
  /** The fresh plan's own first price for a lift standing where his plan had none, so its climb from there is kept. */
  const firstFresh = new Map<string, number>()
  return [...rebuilt].map(week => {
    if (week.week_number < opts.liveWeek) return week
    const here = old.get(week.week_number)
    let changed = false
    const days = week.days.map(d => {
      const was = here?.week.days.find(x => x.day === d.day)
      if (opts.regenerated ? !opts.regenerated(week.week_number, d.day) : d === was) return d
      const exercises = d.exercises.map(e => {
        if (e.suggested_load_kg == null || e.weight_set_by_user) return e
        const name = key(e.name), same = here && !!here.week.is_deload === !!week.is_deload ? here.lifts.get(name) : undefined
        const his = same ?? nearest(name, week)
        // (His own evidence travels at his own reps' worth: keep-his-lifts.ts earnedMainKg. A plan's number that no set has met does not.)
        if (!his || (opts.only && !opts.only(his)) || (fromHim(e) && fromHim(his)) || his.load_hold === 'stated_limit' || his.load_hold === 'implement') return e
        let cap = his.suggested_load_kg!
        const from = midReps(his.reps), to = midReps(e.reps)
        if (opts.acrossReps && from != null && to != null && to < from) cap *= (1 + from / 30) / (1 + to / 30)
        if (!same && !week.is_deload) {
          const first = firstFresh.get(name) ?? e.suggested_load_kg
          firstFresh.set(name, first)
          cap += Math.max(0, e.suggested_load_kg - first)
        }
        const lower = e.suggested_load_kg > cap + 0.01 ? lowerTo(e, cap) : null
        // (A number no set of his stands behind never says it came from his log, lowered or carried as it was.)
        if (!lower && !(e.load_from_log && !fromHim(his))) return e
        changed = true
        if (!lower) return { ...e, load_from_log: his.load_from_log, load_source: his.load_source }
        return fromHim(e) && !fromHim(his) ? { ...lower, load_from_log: his.load_from_log, load_source: his.load_source } : lower
      })
      return exercises.some((e, i) => e !== d.exercises[i]) ? { ...d, exercises } : d
    })
    return changed ? { ...week, days } : week
  })
}
