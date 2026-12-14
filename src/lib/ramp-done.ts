// ---------------------------------------------------------------------------
// WAS THIS BLOCK RAMP DONE, AND DID IT COUNT? ONE READER FOR EVERY ROAD THAT LOGS IT (Builder B7, 14 Dec 2026; the lead's
// item 8 of the B5i review). CSCS, mine; everything fails safe.
//
// A new block's main lift is built up to in its first session and that answer re-anchors the block, in place of the
// block-start offer (his 12 Dec ruling, "Go with the build-up in the session"). Only Finish knew the day's facts, so a
// ramp logged any other way (the sweep's six-hour close, "I did it, not in the app", the coach's log tools) re-anchored
// nothing, and the offer, which skips a lift whose ramp holds TODAY, skipped it too: the block lost both.
//
// The question is the card's own (ramp-today.ts rampHoldsToday), asked of the facts OF THE DAY THE SETS WERE LOGGED:
//   - the break as of that day (the last working session before it) and the lift's own gap before it (variations counted);
//   - every ease-off that covered that day, running or ended since (an ended one still covered it);
//   - today's profile otherwise (pregnancy, injuries, level and age ticked since count: the conservative side).
// Any read failing is NOT KNOWN: the ramp does not count, so nothing re-anchors and the offer keeps the lift (it only asks).
// ---------------------------------------------------------------------------
import type { Exercise, ExerciseSetLog, UserProfile } from './types'
import { getAllAdaptationsChecked, type PlanAdaptationRow } from './plan-adaptations-store'
import { constraintProfile, effectiveConstraints, type ActiveAdaptationLike } from './effective-constraints'
import { getLastWorkingSessionDate, getLastSessionSets } from './set-log-store'
import { layoffStatus, easesWeights, liftLayoff } from './layoff'
import { mainSlotLastDate } from './todays-card-weights'
import { getExerciseId } from './exercise-db'
import { addDays } from './session-move'
import { rampHoldsToday, type RampToday } from './ramp-today'

const NOT_KNOWN: RampToday = { liftEased: () => null, profile: null }

/**
 * The ease-offs that covered `date` (a whole local day), running or ended: started on or before it and not ended or
 * expired before it began. Returned as running ones, so effectiveConstraints lays every one of them over the profile.
 */
export function adaptationsCovering(rows: readonly Pick<PlanAdaptationRow, 'kind' | 'status' | 'injury_code' | 'equipment_override' | 'starts_at' | 'expires_at' | 'ended_at'>[], date: string): ActiveAdaptationLike[] {
  return rows
    .filter(a => a.starts_at.slice(0, 10) <= date && (a.ended_at ?? a.expires_at).slice(0, 10) >= date)
    .map(a => ({ kind: a.kind, status: 'active', injury_code: a.injury_code, equipment_override: a.equipment_override, starts_at: a.starts_at, expires_at: '9999-12-31T00:00:00.000Z' }))
}

/** The reads rampFactsOn makes, injectable for the gate. */
export interface RampDayReads {
  adaptations: () => Promise<{ rows: PlanAdaptationRow[]; failed: boolean }>
  lastWorkingDate: (before: string) => Promise<string | null>
  lastSessionSets: (exerciseId: string, before: string) => Promise<ExerciseSetLog[]>
}

export function realRampDayReads(profileId: string): RampDayReads {
  return {
    adaptations: () => getAllAdaptationsChecked(profileId),
    lastWorkingDate: before => getLastWorkingSessionDate(profileId, before),
    lastSessionSets: (id, before) => getLastSessionSets(profileId, id, before, { throwOnFail: true }),
  }
}

/**
 * WHAT THE CARD WOULD HAVE KNOWN ON `date`, for these ramp lifts: per lift whether the break or its own gap eased it,
 * and the profile with every ease-off that covered the day laid over. Any read failing: that part is not known (null).
 */
export async function rampFactsOn(reads: RampDayReads, profile: UserProfile, date: string, ramps: readonly Exercise[]): Promise<RampToday> {
  if (ramps.length === 0) return NOT_KNOWN
  const [adaptations, last] = await Promise.all([
    reads.adaptations().then(r => (r.failed ? null : r.rows), () => null),
    reads.lastWorkingDate(date).then(d => ({ d }), () => null),
  ])
  if (adaptations == null || last == null) return NOT_KNOWN
  const pool = constraintProfile(profile, effectiveConstraints(profile, adaptationsCovering(adaptations, date), new Date(`${date}T12:00:00`)))
  const whole = layoffStatus(last.d, date)
  const eased = new Map<string, boolean | null>()
  await Promise.all(ramps.map(async ex => {
    const own = await reads.lastSessionSets(ex.id ?? getExerciseId(ex.name), date).then(r => ({ d: r[0]?.date ?? null }), () => null)
    if (own == null) { eased.set(ex.name, null); return }
    const slot = await mainSlotLastDate(reads.lastSessionSets, ex.name, own.d, date, { checked: true })
      .then(d => ({ d }), () => null)
    eased.set(ex.name, slot == null ? null : easesWeights(liftLayoff(whole, slot.d, date)))
  }))
  return { liftEased: name => eased.get(name) ?? null, profile: pool }
}

/** The day a block ramp lift was last logged inside its ramp week, up to today; null when it was not; undefined: not known. */
export async function rampLoggedOn(reads: RampDayReads, ex: Exercise, rampWeek: { start: string; end: string }, today: string): Promise<string | null | undefined> {
  const before = [rampWeek.end, addDays(today, 1)].sort()[0]
  const rows = await reads.lastSessionSets(ex.id ?? getExerciseId(ex.name), before).then(r => r, () => undefined)
  if (rows === undefined) return undefined
  const d = rows[0]?.date ?? null
  return d != null && d >= rampWeek.start ? d : null
}

/**
 * THE ONE READER FOR THE OFFER (item 8): true when a block ramp takes the block-start offer's place. Done (logged inside
 * its week, by ANY road): it counts only if it held on THAT day, so a ramp done while it did not hold, or with its day not
 * known, keeps the offer. Not yet done: it will test the lift if it holds today. Not known whether it was done: the offer
 * stays (the safe side: the offer only asks).
 */
export async function blockRampTakesOffersPlace(
  reads: RampDayReads, profile: UserProfile, ex: Exercise, rampWeek: { start: string; end: string }, today: string,
): Promise<boolean> {
  if (ex.calibration_ramp !== 'block') return false
  const on = await rampLoggedOn(reads, ex, rampWeek, today)
  if (on === undefined) return false
  const facts = await rampFactsOn(reads, profile, on ?? today, [ex])
  return rampHoldsToday(ex, { isDeload: false, ...facts })
}
