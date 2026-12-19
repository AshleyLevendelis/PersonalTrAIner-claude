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
import type { Exercise, ExerciseSetLog, MesocycleWeek, UserProfile } from './types'
import { getAllAdaptationsChecked, type PlanAdaptationRow } from './plan-adaptations-store'
import { constraintProfile, effectiveConstraints, type ActiveAdaptationLike } from './effective-constraints'
import { getLastWorkingSessionDate, getSetsForDates } from './set-log-store'
import { progressionSetsByDate } from './circuit-score'
import { layoffStatus, easesWeights, liftLayoff, slotLastDate } from './layoff'
import { MAIN_LIFT_VARIATIONS } from './main-lift-variation'
import { getExerciseId } from './exercise-db'
import { addDays, sessionForDate, type SessionMove } from './session-move'
import { getSessionMovesInRangeChecked } from './daily-tracking'
import { getActiveMesocycleWeek } from './calculations'
import { getLocalDateString } from './dev-clock'
import { rampHoldsToday, type RampToday } from './ramp-today'

const NOT_KNOWN: RampToday = { liftEased: () => null, profile: null }

/** A stored instant as his local calendar date (WALK DATES AS DATES: never the first ten characters of a UTC instant). */
const localDateOf = (iso: string): string => getLocalDateString(new Date(iso))


/**
 * The ease-offs that covered `date` (a whole local day), running or ended: started on or before it and not ended or
 * expired before it began. Each instant is read as HIS LOCAL DATE (B7 review, item 3: a UTC cut put a morning ease-off
 * east of UTC on the day before). Returned as running ones, so effectiveConstraints lays every one of them over the profile.
 */
export function adaptationsCovering(rows: readonly Pick<PlanAdaptationRow, 'kind' | 'status' | 'injury_code' | 'equipment_override' | 'starts_at' | 'expires_at' | 'ended_at'>[], date: string): ActiveAdaptationLike[] {
  return rows
    .filter(a => localDateOf(a.starts_at) <= date && localDateOf(a.ended_at ?? a.expires_at) >= date)
    .map(a => ({ kind: a.kind, status: 'active', injury_code: a.injury_code, equipment_override: a.equipment_override, starts_at: a.starts_at, expires_at: '9999-12-31T00:00:00.000Z' }))
}

/** The reads rampFactsOn makes, injectable for the gate. */
export interface RampDayReads {
  adaptations: () => Promise<{ rows: PlanAdaptationRow[]; failed: boolean }>
  lastWorkingDate: (before: string) => Promise<string | null>
  /** The last LOCAL date this lift (by id) was logged before a local date; rejects on ANY failed read, offline included. */
  liftLastDate: (exerciseId: string, before: string) => Promise<string | null>
}

export function realRampDayReads(profileId: string): RampDayReads {
  return {
    adaptations: () => getAllAdaptationsChecked(profileId),
    lastWorkingDate: before => getLastWorkingSessionDate(profileId, before, undefined, { strict: true }),
    // Local dates on both sides, never getLastSessionSets' UTC instant against a local date. STRICT (B7 review M1): with a
    // lift named the read otherwise answers from the offline queue alone, and "none queued" is "never trained", which
    // eases nothing, so a ramp that stood down on a 5-week-old lift would count as held. Not known must stay not known.
    liftLastDate: (id, before) => getLastWorkingSessionDate(profileId, before, id, { strict: true }),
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
    // The lift's own gap and its main-lift variations' (mainSlotLastDate's rule, slotLastDate), all on local dates.
    const ids = [ex.id ?? getExerciseId(ex.name), ...(MAIN_LIFT_VARIATIONS[ex.name] ?? []).map(v => getExerciseId(v))]
    const lasts = await Promise.all(ids.map(id => reads.liftLastDate(id, date))).then(r => r, () => null)
    if (lasts == null) { eased.set(ex.name, null); return }
    const [own, ...variations] = lasts
    eased.set(ex.name, easesWeights(liftLayoff(whole, slotLastDate(own, variations), date)))
  }))
  return { liftEased: name => eased.get(name) ?? null, profile: pool }
}

/**
 * WHICH DATES A BLOCK RAMP'S SWEEP READS (Builder B7, item 8): the first week of the block he is in now (after the first
 * block), when it carries a block ramp, its dates before today (today is Finish's; the offer asks `throughToday`, since a
 * ramp logged today is done). Null otherwise: a block ramp only
 * re-anchors its own block, and a block behind him is never rewritten.
 */
export function blockRampSweepDates(
  mesocycle: MesocycleWeek[],
  planCreatedAt: string | undefined,
  today: string,
  opts: { throughToday?: boolean } = {},
): { weekNumber: number; dates: string[] } | null {
  if (!planCreatedAt) return null
  const total = mesocycle.length || 4
  const weekOf = (date: string) => getActiveMesocycleWeek(planCreatedAt, new Date(`${date}T12:00:00`), total)
  const nowWeek = mesocycle.find(w => w.week_number === weekOf(today))
  if (!nowWeek) return null
  const block = nowWeek.block_number ?? 1
  // Block 1's first week carries the FIRST ramp (the testing week's own sweep), never a block ramp, so it returns below.
  const rampWeek = mesocycle.filter(w => (w.block_number ?? 1) === block).sort((a, b) => a.week_number - b.week_number)[0]
  if (!rampWeek || !rampWeek.days.some(d => d.exercises.some(e => e.calibration_ramp === 'block'))) return null
  const start = getLocalDateString(new Date(planCreatedAt))
  const dates: string[] = []
  for (let i = (rampWeek.week_number - 2) * 7; i < (rampWeek.week_number + 1) * 7; i++) {
    if (i < 0) continue
    const date = addDays(start, i)
    if (opts.throughToday ? date > today : date >= today) break
    if (weekOf(date) === rampWeek.week_number) dates.push(date)
  }
  return dates.length > 0 ? { weekNumber: rampWeek.week_number, dates } : null
}

/** One ramp-week date and the session that falls on it (moves applied), logged or not. */
export interface RampWeekSession { date: string; dayName: string }

/** One ramp-week date whose session carries block ramps and holds sets: the sweep's unit, and the offer's. */
export interface BlockRampDay { date: string; dayName: string; sets: ExerciseSetLog[]; ramps: Exercise[] }

/**
 * THE RAMP SESSIONS, pure (one definition for the sweep and the offer, B7 review item 2): each date whose session (moves
 * applied, sessionForDate) carries a block ramp and has sets logged on it.
 */
export function blockRampDays(week: MesocycleWeek, dates: readonly string[], moves: SessionMove[], setsByDate: Map<string, ExerciseSetLog[]>): BlockRampDay[] {
  const out: BlockRampDay[] = []
  for (const date of dates) {
    const session = sessionForDate({ date, plan: week.days, moves }).day
    const sets = setsByDate.get(date) ?? []
    const ramps = session?.exercises.filter(e => e.calibration_ramp === 'block') ?? []
    if (!session || ramps.length === 0 || sets.length === 0) continue
    out.push({ date, dayName: session.day, sets, ramps })
  }
  return out
}

/**
 * The ramp week's sessions as logged, read: moves and sets for its dates before today (through today with
 * `throughToday`, for the offer). Null: no block ramp in scope, or a read failed (not known: the sweep anchors nothing,
 * the offer keeps the lift).
 */
export async function readBlockRampDays(
  profileId: string, mesocycle: MesocycleWeek[], planCreatedAt: string | undefined, today: string, opts: { throughToday?: boolean } = {},
): Promise<{ weekNumber: number; days: BlockRampDay[]; sessions: RampWeekSession[] } | null> {
  const scope = blockRampSweepDates(mesocycle, planCreatedAt, today, opts)
  if (!scope) return { weekNumber: 0, days: [], sessions: [] }
  const week = mesocycle.find(w => w.week_number === scope.weekNumber)
  if (!week) return { weekNumber: scope.weekNumber, days: [], sessions: [] }
  const { dates } = scope
  try {
    const [moves, setsByDate] = await Promise.all([
      getSessionMovesInRangeChecked(profileId, dates[0], dates[dates.length - 1]),
      // A CIRCUIT SET IS NO BUILD-UP TO A WEIGHT (circuit scoring; isCircuitSet).
      getSetsForDates(profileId, dates, { throwOnFail: true }).then(m => progressionSetsByDate(m, profileId)),
    ])
    if (moves.failed) return null
    const sessions = dates.flatMap(date => {
      const day = sessionForDate({ date, plan: week.days, moves: moves.moves }).day
      return day ? [{ date, dayName: day.day }] : []
    })
    return { weekNumber: scope.weekNumber, days: blockRampDays(week, dates, moves.moves, setsByDate), sessions }
  } catch {
    return null
  }
}

/**
 * The date of THIS slot's ramp session: the first ramp day whose session is the slot's own day (`dayName`, moves
 * applied) and holds this lift's working sets. Null: not done yet. A later log of the lift that week (a second day, his
 * own workout, the coach, "I did it") is never its ramp session.
 */
export function rampSessionDate(days: readonly BlockRampDay[], dayName: string, ex: Exercise): string | null {
  const id = ex.id ?? getExerciseId(ex.name)
  const hit = days.find(d => d.dayName === dayName && d.ramps.some(r => r.name === ex.name)
    && d.sets.some(s => !s.is_warmup && (s.exercise_id ?? getExerciseId(s.exercise_name)) === id))
  return hit?.date ?? null
}

/**
 * THE ONE READER FOR THE OFFER (item 8): true when a block ramp takes the block-start offer's place. Done (its ramp
 * session logged, by ANY road): it counts only if it held on THAT day, so a ramp done while it did not hold, or with its
 * day not known, keeps the offer. Not yet done: it will test the lift if it holds today, but ONLY while its day is today
 * or still ahead (B7 review M2): a ramp day already behind him with no ramp session did not happen (not trained, or the
 * lift logged on another day), the sweep anchors nothing, so the offer keeps the lift. Not known whether it was done
 * (`read` null: a read failed): the offer stays (the safe side: the offer only asks).
 * `profile` is the profile AS STORED: rampFactsOn lays that day's own ease-offs over it (M3).
 */
export async function blockRampTakesOffersPlace(
  reads: RampDayReads, profile: UserProfile, ex: Exercise, dayName: string,
  read: { days: readonly BlockRampDay[]; sessions: readonly RampWeekSession[] } | null, today: string,
): Promise<boolean> {
  if (ex.calibration_ramp !== 'block') return false
  if (read == null) return false
  const on = rampSessionDate(read.days, dayName, ex)
  if (on == null && read.sessions.some(s => s.dayName === dayName && s.date < today)) return false
  const facts = await rampFactsOn(reads, profile, on ?? today, [ex])
  return rampHoldsToday(ex, { isDeload: false, ...facts })
}
