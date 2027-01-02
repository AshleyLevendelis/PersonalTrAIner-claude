// A CHANGE TO A DAY THAT CAME FROM THE SESSION BLUEPRINTS (docs/plans/session-blueprints/build-plan.md, step 4). Every edit road asks one
// question, onSheet(day), and where the answer is yes it stays on the sheet: the place's next name, the place's dose, the sheet's price.
// Nothing here fills, trims, balances or reorders a day. A day from the old generator never reaches this file.
import type { Exercise, MesocycleWeek, UserProfile, WorkoutDay } from './types'
import { BLUEPRINTS_IN_BUILD } from './plan-source'
import { getExerciseEntry, isContraindicatedFor, type ExerciseEntry } from './exercise-db'
import { estimateHolds, getFlaggedJoints, knownWorkingWeightsFor } from './exercise-plan'
import { namesForPlace, RAMP_SET_SECONDS, rowForPlace, unitsOf, unloadedWords, type SavedPlace } from './blueprint-week'
import { effortLabel, raiseReps, withLeadIns } from './blueprint-plan'
import { sheetLoads } from './blueprint-load'
import { DAY_TYPES, SLOTS, type DayTypeId, type SlotId } from './session-blueprints'
import { categorize, DELOAD_LOAD_FRACTION, isExternallyLoaded, prescribeLoad, type LoadPrescription } from './load-prescription'
import { healthSetCeiling, LATE_PREGNANCY_SET_RPE_CEILING } from './health-conditions'
import { isLoadedCompoundEntry } from './load-prescription'
import { rebuildWarmup } from './warmup'
import { phaseOfLabel } from './periodization'
import { hasLogged } from './training-base'

/** A day the sheet wrote, that still holds one of its places. */
export const onSheet = (d: Pick<WorkoutDay, 'day_type' | 'exercises'> | null | undefined): boolean => BLUEPRINTS_IN_BUILD && !!d?.day_type && d.exercises.some(e => e.slot)
/** The day's first lift: the place the rest of the day is built round, whatever its own tier. */
export const sheetLead = (d: Pick<WorkoutDay, 'exercises'>): Exercise | undefined => d.exercises.find(e => e.in_main_place || e.tier === 'tier_1_primary') ?? d.exercises.find(e => e.slot !== 'BALANCE') ?? d.exercises[0]
/** A plan the sheet wrote. */
export const sheetPlan = (weeks: readonly Pick<MesocycleWeek, 'days'>[]): boolean => BLUEPRINTS_IN_BUILD && weeks.some(w => w.days.some(onSheet))
/** The person as a road prices them: on a plan from the sheet, by the sheet's prices. Never saved. */
export const pricedFor = (profile: UserProfile, weeks: readonly Pick<MesocycleWeek, 'days'>[]): UserProfile => (sheetPlan(weeks.slice(-1)) && !profile.sheet_prices ? { ...profile, sheet_prices: true } : profile)

/** Which of the sheet's four blocks a week is: what its days say, and where none does, its number, the last block once the plan is longer than the sheet. */
export const sheetBlockOf = (w: { block_number?: number; days?: readonly Pick<WorkoutDay, 'sheet_block'>[] }): number => w.days?.find(d => d.sheet_block)?.sheet_block ?? Math.min(4, Math.max(1, w.block_number ?? 1))

function placeOf(e: Exercise, type?: string): SavedPlace | null {
  if (!e.slot || !(e.slot in SLOTS)) return null
  const tier = e.in_main_place || e.tier === 'tier_1_primary' ? 1 : e.tier === 'tier_3_isolation' ? 3 : 2
  return { slot: e.slot as SlotId, tier, sets: e.sets, ...(e.superset_label ? { pair: e.superset_label } : {}), ...(type ? { type } : {}) }
}

/** What may stand in this row, best first, for a day from the sheet; null for any other row. `profile` is the week's own (edit-week.ts). */
export function sheetChoices(e: Exercise, day: Pick<WorkoutDay, 'day_type' | 'sheet_block' | 'exercises'>, profile: UserProfile, exclusions: readonly string[]): ExerciseEntry[] | null {
  if (!BLUEPRINTS_IN_BUILD) return null
  const place = onSheet(day) ? placeOf(e, day.day_type) : null
  if (!place) return null
  return namesForPlace({ ...profile, sheet_prices: true }, { ...place, ...(day.sheet_block ? { block: day.sheet_block } : {}) }, exclusions).filter(n => n !== e.name).flatMap(n => getExerciseEntry(n) ?? [])
}
/** The one an automatic road takes: not on the day, and not in the week where there is a choice. `undefined`: not a sheet row, ask the old road. `null`: nothing for the place, leave it out. */
export function sheetPick(e: Exercise, day: Pick<WorkoutDay, 'day_type' | 'sheet_block' | 'exercises'>, profile: UserProfile, exclusions: readonly string[], inWeek: ReadonlySet<string>, onDay: ReadonlySet<string> = new Set(day.exercises.map(x => x.name))): ExerciseEntry | null | undefined {
  if (!BLUEPRINTS_IN_BUILD) return undefined
  const all = sheetChoices(e, day, profile, exclusions)?.filter(x => !onDay.has(x.name))
  return all ? all.find(x => !inWeek.has(x.name)) ?? all[0] ?? null : undefined
}

/**
 * The row an exercise makes in a place of the sheet, in one week: the place keeps its slot, its pair, its sets and the week's effort; the reps and the
 * weight are the sheet's for the new lift. A weight he has logged, a testing week, and a lift he gave us a number for are priced by `price`, the road's own.
 */
export async function sheetRow(
  slot: Exercise, entry: ExerciseEntry, profile: UserProfile, week: Pick<MesocycleWeek, 'phase_label' | 'week_in_block' | 'is_deload' | 'isCalibrationWeek'> & { block_number?: number; days?: WorkoutDay[] }, late: boolean,
  price: (reps: string) => Promise<LoadPrescription & { fromLog?: true }>,
): Promise<{ reps: string; rest: string; load: LoadPrescription; climb_from?: Exercise['climb_from'] } | null> {
  if (!BLUEPRINTS_IN_BUILD) return null
  const place = placeOf(slot)
  if (!place || entry.mechanics_tier === 'primer' || entry.prescription_type === 'intervals' || entry.prescription_type === 'steady_state') return null
  const block = sheetBlockOf(week), w = Math.min(3, week.week_in_block ?? 1), p = { ...profile, sheet_prices: true as const, plan_week: { block: block - 1, late } }
  const row = rowForPlace(p, block, place, entry.name), written = unitsOf(row), counted = (entry.prescription_type ?? 'reps') === 'reps'
  const rest = slot.superset_label ? slot.rest : `${row.rest}s`
  const basis = { sets: slot.sets, targetRpeLabel: slot.intensity ?? '', phase: phaseOfLabel(week.phase_label) ?? undefined, knownWorkingWeights: knownWorkingWeightsFor(p) }
  if (!isExternallyLoaded(entry)) return { reps: counted ? raiseReps(written, week.is_deload ? 0 : w - 1) : written, rest, load: { ...prescribeLoad(entry, p, basis), display: unloadedWords(entry, row.cue) } }
  const his = await price(written)
  const known = basis.knownWorkingWeights && Object.keys(basis.knownWorkingWeights).length > 0
  if (his.fromLog || week.isCalibrationWeek || known) return { reps: written, rest, load: week.is_deload && his.starting_weight_kg != null ? prescribeLoad(entry, p, { ...basis, repRangeLabel: written, forceStartingWeightKg: his.starting_weight_kg * DELOAD_LOAD_FRACTION }) : his }
  const ceiling = Math.min(late ? LATE_PREGNANCY_SET_RPE_CEILING : 10, healthSetCeiling(profile, isLoadedCompoundEntry(entry)) ?? 10)
  // THE WEIGHT THE PLAN WOULD HAVE REACHED HAD THE LIFT BEEN IN IT FROM THE START, walked from the testing week by the plan's own steps, so it agrees with
  // the same lift on another day and never jumps to its price.
  const loads = sheetLoads(p, e => estimateHolds(p, e), name => hasLogged(p, name) || !!slot.climb_stopped), last = week.is_deload ? 3 : w
  let at: ReturnType<typeof loads.at> = null
  for (let n = 1; n <= block; n++) {
    const r = n === block ? row : rowForPlace(p, n, place, entry.name), range = unitsOf(r)
    if (n === 1) loads.note(entry, r, prescribeLoad(entry, p, { targetRpeLabel: effortLabel(r, 1, ceiling), isFirstBlock: true, isCalibrationWeek: true, sets: r.sets, repRangeLabel: range }).starting_weight_kg, range)
    for (let k = n === 1 ? 2 : 1; k <= (n === block ? last : 3); k++) at = loads.at(entry, r, n - 1, k, range, ceiling)
  }
  if (!at) return { reps: written, rest, load: his }
  const reps = week.is_deload ? written : at.reps
  return { ...(at.from && !week.is_deload ? { climb_from: at.from } : {}), reps, rest, load: prescribeLoad(entry, p, { ...basis, repRangeLabel: reps, forceStartingWeightKg: week.is_deload ? at.kg * DELOAD_LOAD_FRACTION : at.kg, loadIsProgressing: !at.small }) }
}

/** A pair whose other half an ease-off took off is a pair again once that half is back. */
export const withPairsBack = (now: Exercise[], was: WorkoutDay): Exercise[] => (!BLUEPRINTS_IN_BUILD || !onSheet(was) ? now : now.map(e => {
  const o = e.superset_label ? undefined : was.exercises.find(x => x.name === e.name), mate = o?.superset_label ? was.exercises.find(x => x !== o && x.superset_label?.[0] === o.superset_label![0]) : undefined
  return mate && now.some(x => x.name === mate.name) ? { ...e, superset_label: o!.superset_label, rest: o!.rest } : e
}))

/** The day's own drills, less any the person can no longer do, and the build-up sets its lifts need now. */
export function sheetWarmup(day: WorkoutDay, profile: UserProfile): WorkoutDay {
  if (!BLUEPRINTS_IN_BUILD || !day.warmup || !day.exercises.length) return day
  const flagged = getFlaggedJoints(profile.injuries ?? [])
  const can = (x: { name: string }) => { const e = getExerciseEntry(x.name); return !e || !isContraindicatedFor(e, flagged) }
  const lead = day.exercises.find(e => e.in_main_place || e.tier === 'tier_1_primary')?.name, had = day.warmup.ramp_ups, here = had.filter(r => day.exercises.some(e => e.name === r.exercise))
  const general = day.warmup.general.filter(can), mobility = day.warmup.mobility.filter(can)
  if (here.length === had.length && general.length === day.warmup.general.length && mobility.length === day.warmup.mobility.length) return day
  const built = rebuildWarmup(day, profile, { balance: false })
  const made = withLeadIns({ ...day, exercises: built.exercises, warmup: { ...(built.warmup ?? day.warmup), general, mobility } }, day.exercises.map(e => ({ name: e.name, tier: e.name === lead ? 1 : 2 })), profile)
  // (A lift that is still here keeps the build-up it had; a new one gets its own in place of the one that left.)
  const fresh = made.warmup!.ramp_ups.filter(r => !here.some(h => h.exercise === r.exercise)).slice(0, had.length - here.length), ramp_ups = [...here, ...fresh].sort((x, y) => day.exercises.findIndex(e => e.name === x.exercise) - day.exercises.findIndex(e => e.name === y.exercise))
  const of = new Map(ramp_ups.map(r => [r.exercise, r]))
  return { ...made, exercises: day.exercises.map(e => ({ ...e, ramp_up: of.get(e.name) })), warmup: { ...made.warmup!, ramp_ups, total_seconds: made.warmup!.total_seconds + (ramp_ups.reduce((n, r) => n + r.sets.length, 0) - made.warmup!.ramp_ups.reduce((n, r) => n + r.sets.length, 0)) * RAMP_SET_SECONDS } }
}

/** Fewer lifts than this is no session: after it the sets come down, and only then a lift the day cannot do without. */
const LEAST_LIFTS = 3
/**
 * A shorter day, today: the sheet's own order read from the bottom. First the places the day can do without (a pair goes together), then a set off each
 * lift under the first, down to two, then the day's other lifts while three are left. The first lift keeps every set, and no rest is cut.
 */
export function shorterOnSheet(day: WorkoutDay, fits: (d: WorkoutDay) => boolean): WorkoutDay {
  if (!BLUEPRINTS_IN_BUILD) return day
  const must = new Set(DAY_TYPES[day.day_type as DayTypeId]?.places.filter(x => x.must).map(x => x.slot))
  const lead = sheetLead(day)
  const stays = (e: Exercise) => e.name === lead?.name || !!e.added_by_person
  const mates = (list: readonly Exercise[], e: Exercise) => list.filter(o => o === e || (!!e.superset_label && o.superset_label?.[0] === e.superset_label[0]))
  let out = day
  const drop = (can: (e: Exercise) => boolean): boolean => {
    for (const e of [...out.exercises].reverse()) {
      if (stays(e) || !can(e)) continue
      const gone = mates(out.exercises, e).filter(o => !stays(o) && can(o)), left = out.exercises.filter(o => !gone.includes(o))
      if (left.length < LEAST_LIFTS) continue
      out = { ...out, exercises: left }
      return true
    }
    return false
  }
  while (!fits(out) && drop(e => !must.has(e.slot as SlotId)));
  for (const e of [...out.exercises].reverse()) {
    if (fits(out)) break
    const now = out.exercises.find(o => o.name === e.name)!
    if (stays(now) || now.sets <= 2 || now.sets < e.sets) continue
    const both = mates(out.exercises, now)
    out = { ...out, exercises: out.exercises.map(o => (both.includes(o) && o.sets === now.sets ? { ...o, sets: o.sets - 1 } : o)) }
  }
  while (!fits(out) && drop(() => true));
  return out
}
