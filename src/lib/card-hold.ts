// ---------------------------------------------------------------------------
// THE CARD'S WEIGHT HOLDS UNTIL THE LIFT HAS BEEN DONE (the owner, 1 Jan 2027: "Hold until the exercise has been ticked off", over climbing by
// date). The plan's weeks ahead are a forecast and keep climbing; what he is asked to lift TODAY does not go up because a week went by. A lift with
// no set ticked stays at the weight its first loading week asked, said in a later block's own reps and effort. Read by todays-card-weights.ts only,
// so the card, its build-up, the coach, the watch and the program's today row all show the one number. Pure; loaded on demand.
// ---------------------------------------------------------------------------
import type { CardWeights } from './todays-card-weights'
import type { Exercise, MesocycleWeek, UserProfile } from './types'
import { getExerciseEntry } from './exercise-db'
import { easeWeightKg, type LayoffStatus } from './layoff'
import { DELOAD_LOAD_FRACTION, impliedMaxKg, loadingMode, prescribeLoad, roundDownToPlate, roundToPlate, weightForMaxKg } from './load-prescription'

const HOLDS = ', so the weight holds. Tick a set and it starts to move.'
export const NO_SETS_LINE = `No sets logged for this exercise yet${HOLDS}`
export const NOT_SINCE_LINE = `Not ticked since last time${HOLDS}`

export interface Held {
  kg?: number
  /** A belt: 0 where the first week asked for none. */
  addedKg?: number
  /** Help on an assisted lift, which holds UP. */
  assistKg?: number
  /** A loading week before this one already asked for the lift. */
  earlier: boolean
}

/** What the lift's first loading week after `after` (0: the whole plan) asked, as today's week would say it. Never over today's printed number. `price`: what
 *  a first session of it is priced at for those reps and effort, where that is lower. Said at the reps its block opened at, so it stays put as they climb. */
export function heldUntilDone(ex: Exercise, mesocycle: readonly MesocycleWeek[] | null | undefined, week: MesocycleWeek | undefined, after = 0, price?: (reps: string, intensity: string) => number | null): Held | null {
  if (!week || week.isCalibrationWeek) return null
  const day = (week.days ?? []).find(d => d.exercises.includes(ex) || d.exercises.some(e => e.name === ex.name && e.reps === ex.reps))?.day
  const weeks = (mesocycle ?? []).filter(w => w.week_number > after && w.week_number <= week.week_number && !w.is_deload && !w.isCalibrationWeek).sort((a, b) => a.week_number - b.week_number)
  const firstOf = (of: readonly MesocycleWeek[]) => {
    for (const own of [true, false]) for (const w of of) for (const d of w.days ?? []) {
      const row = !own || d.day === day ? d.exercises.find(e => e.name === ex.name) : undefined
      if (row) return { w, row }
    }
    return null
  }
  const first = firstOf(weeks), entry = getExerciseEntry(ex.name)
  if (!first || !entry) return null
  const open = firstOf(weeks.filter(w => w.block_number === week.block_number))?.row ?? ex
  const out: Held = { earlier: first.w.week_number < week.week_number }
  if (ex.suggested_added_load_kg != null) out.addedKg = Math.min(ex.suggested_added_load_kg, first.row.suggested_added_load_kg ?? 0)
  if (ex.suggested_assistance_kg != null || ex.assistance_ready_to_graduate) out.assistKg = Math.max(ex.suggested_assistance_kg ?? 0, first.row.suggested_assistance_kg ?? 0)
  const from = first.row.climb_from ?? { kg: first.row.suggested_load_kg, reps: first.row.reps }
  if (ex.suggested_load_kg != null && from.kg != null) {
    let kg = Math.min(from.kg, price?.(from.reps, first.row.intensity ?? '') ?? Infinity)
    if (first.w.block_number !== week.block_number && (ex.prescription_type ?? 'reps') === 'reps') {
      const max = impliedMaxKg(kg, from.reps, first.row.intensity), now = max == null ? null : weightForMaxKg(max, open.climb_from?.reps ?? open.reps, open.intensity)
      if (now != null) kg = roundDownToPlate(now, loadingMode(entry))
    }
    if (week.is_deload) kg = roundDownToPlate(kg * DELOAD_LOAD_FRACTION, loadingMode(entry))
    out.kg = Math.min(ex.suggested_load_kg, kg)
  }
  return out
}

/**
 * A FIRST PRICE THAT DID NOT COME OPENS ON THE LIGHT SIDE (1 Jan 2027, the lead's ruling): not worked out in time, or the log not read for a lift no earlier
 * week of the plan asked for, the printed number stood, and it is the heavier of the two. What a stranger starts at is the number: the testing week's
 * price, a deload's share of it in a deload. Set 1 finds the rest. Null: not such a lift.
 */
export function opensLight(ex: Exercise, at: { profile: UserProfile | null | undefined; mesocycle: readonly MesocycleWeek[] | null | undefined; currentWeek: MesocycleWeek | undefined; liveWeek: number; layoff: LayoffStatus; read: boolean }): { kg: number; note: { note: string; didProgress: false; findWeight: true; firstTime?: true } } | null {
  const { profile, mesocycle, currentWeek: week, liveWeek, layoff, read } = at, entry = getExerciseEntry(ex.name)
  if (!profile || !entry || ex.suggested_load_kg == null || ex.load_source === 'known_weight' || week?.isCalibrationWeek) return null
  if (!read && mesocycle?.some(w => w.week_number < liveWeek && !w.isCalibrationWeek && w.days.some(d => d.exercises.some(e => e.name === ex.name)))) return null
  const price = prescribeLoad(entry, profile, { targetRpeLabel: ex.intensity || '', isFirstBlock: true, isCalibrationWeek: true, sets: ex.sets, repRangeLabel: ex.reps }).starting_weight_kg
  if (!price) return null
  const mode = loadingMode(entry), kg = Math.min(easeWeightKg(ex.suggested_load_kg, layoff, entry), roundToPlate(week?.is_deload ? price * DELOAD_LOAD_FRACTION : price, mode), heldUntilDone(ex, mesocycle, week)?.kg ?? Infinity)
  const shown = `${kg}${mode === 'dumbbell' ? ' kg a hand' : 'kg'}`
  return { kg, note: { didProgress: false, findWeight: true, ...(read ? { firstTime: true } : {}),
    note: read ? `First time on this lift: start at ${shown} and find your weight. Go up if set 1 is easy; your best good set becomes your weight.` : `Your log couldn't be read just now, so this starts light: ${shown}. Go up if set 1 is easy.` } }
}

/** The number each lift stood at when he began it today, kept on this phone for this date (TodayPanel writes it at the lift's first tick). */
const begunKey = (profileId: string, date: string) => `fitplan_begun_${profileId}_${date}`
const readBegun = (profileId: string, date: string): Record<string, number> => { try { return JSON.parse(localStorage.getItem(begunKey(profileId, date)) ?? '{}') ?? {} } catch { return {} } }
/** Keep them: `shown` is every begun lift's number now; one already kept stays, one with no set left today is let go. */
export function keepBegun(profileId: string, date: string, shown: Record<string, number>): void {
  const was = readBegun(profileId, date), now = Object.fromEntries(Object.entries(shown).map(([n, kg]) => [n, was[n] ?? kg]))
  try { if (JSON.stringify(was) !== JSON.stringify(now)) localStorage.setItem(begunKey(profileId, date), JSON.stringify(now)) } catch { /* storage blocked: this visit only */ }
}
/** NEVER UP UNDER HIS FINGER (1 Jan 2027): a better price that lands once he has begun a lift waits for next time, for every reader of today's card. */
export function notUnderHisFinger(profileId: string, date: string, c: Pick<CardWeights, 'loads' | 'notes'>): Pick<CardWeights, 'loads' | 'notes'> {
  const over = Object.entries(readBegun(profileId, date)).filter(([n, kg]) => c.loads[n] > kg)
  return over.length === 0 ? c : { loads: { ...c.loads, ...Object.fromEntries(over) }, notes: { ...c.notes, ...Object.fromEntries(over.map(([n, kg]) => [n, { note: `You started this at ${kg}kg today, so it stays there.`, didProgress: false, findWeight: c.notes[n]?.findWeight }])) } }
}
