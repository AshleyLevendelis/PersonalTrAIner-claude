// ---------------------------------------------------------------------------
// A LIFT HE HAS NEVER LOGGED, PRICED FROM HOW HE STANDS ON THE ONES HE HAS (todays-card-weights.ts firstExposure; 1 Jan 2027, docs/plans/
// sim-lived.md fault 3). It used to multiply the number the plan printed by "what he lifted over what was printed for him then". Both halves
// were wrong by a later block: the plan's number for a lift first met in week 9 has climbed for eight weeks with nobody lifting it (a close-grip
// pulldown at 72.5 kg for a man who pulls 47.5), and the number printed beside a logged lift already follows his log, so the ratio was always
// about 1. Now both are read against one fixed thing, the standards estimate for a person with his answers (prescribeLoad, no log in it):
//   - the lifts of the same kind he has logged in the last eight weeks (a pulldown for a pulldown), one is enough; else the same movement
//     (one is enough to say he is weaker than the guess; two to say he is stronger), else today's other lifts, two at least; the middle one, the lower of two;
//   - each read at its last loading session: the weight it proved and his best reps there, two in reserve ("Too easy" adds nothing);
//   - over that lift's own estimate at the same reps.
// The new lift is that share of its own estimate, rounded down; off anything but a lift of the same kind, never under the testing week's price,
// which is what a stranger starts at. NEVER over its own estimate or the printed
// number; where two lifts or more say so, by one session's move, and two of the same kind speak over the printed number too. Still a find-your-weight session. Null: nothing to compare with.
// ---------------------------------------------------------------------------
import { getExerciseEntry, type ExerciseEntry } from './exercise-db'
import { categorize, getLoadIncrementKg, isExternallyLoaded, lightestPinKg, loadingMode, plateStepKg, prescribeLoad, roundDownToPlate, roundToPlate, SMALL_LOAD_STEP_SHARE } from './load-prescription'
import { sessionRaiseCeilingKg } from './outgrown'
import { achievedKg, progressionShape, type PlanWeekContext } from './progression-engine'
import { daysBetween } from './session-move'
import { BLUEPRINTS_IN_BUILD } from './plan-source'
import { repRange } from './set-nudge'
import type { Exercise, MesocycleWeek, UserProfile } from './types'

const MAX_AGE_DAYS = 56, RESERVE = 2
const LOADING_RPE = 'RPE 8'
/** From this age, or with the age not known, nothing takes a first session over the printed number (the build-up's own line, calibration-ramp.ts). */
const SLOWER_FROM_AGE = 60

export async function peerPriceKg(a: {
  ex: Exercise; printedKg: number; today: string; liveWeek: number; profile: UserProfile
  workout: readonly Exercise[]; mesocycle: readonly MesocycleWeek[] | null | undefined
  lastLoadingBefore: (ex: Exercise, before: string) => Promise<PlanWeekContext['beforeDeload'] | undefined>
}): Promise<{ kg: number; sameKind: boolean } | null> {
  const entry = getExerciseEntry(a.ex.name), range = repRange(a.ex.reps)
  if (!entry || !range) return null
  // (A blueprint plan prices its lifts off its own sheet: the same guess on both sides, whichever plan he is on.)
  const profile = BLUEPRINTS_IN_BUILD && a.mesocycle?.some(w => w.days.some(d => d.day_type)) ? { ...a.profile, sheet_prices: true as const } : a.profile
  /** The weight the plan would guess for somebody with his answers. */
  const guess = (e: ExerciseEntry, [low, high]: readonly [number, number]) => prescribeLoad(e, profile, { targetRpeLabel: LOADING_RPE, isFirstBlock: false, repRangeLabel: `${low}-${high}` }).starting_weight_kg
  const ownKg = guess(entry, range)
  if (!ownKg) return null
  const rows = new Map<string, Exercise>()
  for (const e of [...(a.mesocycle ?? []).filter(w => w.week_number <= a.liveWeek).flatMap(w => w.days.flatMap(d => d.exercises)), ...a.workout]) rows.set(e.name, e)
  const others = [...rows.values()].flatMap(e => {
    const o = getExerciseEntry(e.name)
    return o && o.id !== entry.id && o.mechanics_tier !== 'primer' && e.suggested_load_kg != null && isExternallyLoaded(o) ? [{ e, o }] : []
  })
  const standing = async (of: typeof others, least: number): Promise<{ share: number; lifts: number } | null> => {
    const shares = (await Promise.all(of.map(async ({ e, o }) => {
      const b = await a.lastLoadingBefore(e, a.today).catch(() => undefined)
      const kg = b && b.sets.length > 0 && b.date && daysBetween(b.date, a.today) <= MAX_AGE_DAYS ? achievedKg(b) : 0
      const theirs = kg > 0 ? guess(o, [b!.low, b!.high]) : null
      return theirs ? kg * (30 + Math.max(...b!.sets.filter(x => x.kg === kg).map(x => x.reps)) + (b!.effort === 'hard' ? 0 : RESERVE)) / (theirs * (30 + b!.high + RESERVE)) : null
    }))).filter((x): x is number => x != null).sort((x, y) => x - y)
    return shares.length < least ? null : { share: shares[Math.floor((shares.length - 1) / 2)], lifts: shares.length }
  }
  const kind = categorize(entry), today = new Set(a.workout.map(e => e.name))
  const same = kind ? await standing(others.filter(x => categorize(x.o) === kind), 1) : null
  const found = same ?? await standing(others.filter(x => x.o.movement_pattern === entry.movement_pattern), 1) ?? await standing(others.filter(x => today.has(x.e.name)), 2)
  if (!found) return null
  const two = found.lifts > 1 && Number(a.profile.age) > 0 && Number(a.profile.age) < SLOWER_FROM_AGE, from = same && two ? ownKg : Math.min(ownKg, a.printedKg)
  const most = two ? sessionRaiseCeilingKg(from, getLoadIncrementKg(entry, kind, from), { ...progressionShape(a.ex.name, {}), noCatchUp: false }) : from
  // Rounded DOWN, except where a step is a big share of the weight: down from 3.6 kg a hand is 2, half of what was meant.
  const kg = Math.min(ownKg * found.share, most), mode = loadingMode(entry), down = roundDownToPlate(kg, mode)
  const pin = lightestPinKg(entry)
  if (pin != null && kg < 2 * pin) return { kg: pin, sameKind: !!same }
  return { kg: plateStepKg(mode, kg) > kg * SMALL_LOAD_STEP_SHARE ? Math.min(roundToPlate(kg, mode), Math.max(down, a.printedKg)) : down, sameKind: !!same }
}
