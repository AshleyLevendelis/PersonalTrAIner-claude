// ---------------------------------------------------------------------------
// TODAY'S CARD WEIGHTS — the number each lift's row SHOWS today, and why (Builder E's ask, 28 Nov 2026: the coach's
// sets/reps/weight card must measure from the card's number, and copying TodayPanel's effect would be a second rule).
// Moved here verbatim from TodayPanel: the double-progression answer read against the plan's own week (cardLoadFor),
// the break easing (liftLayoff / layoffWeightFrom), the from-28-weeks hold, a weight he set himself left alone; and
// liveRowExercise, which puts those numbers on the row (and eases a printed weight after a break).
// ---------------------------------------------------------------------------

import { pickedEasyStep, easyAskAsShown, easyAskClampedNote } from './easy-ask'
import { getDoubleProgressionRecommendation, heldBefore, sessionEffort, planSessionSets, withWorkingLoadKg, cardLoadFor, resumeAfterDeloadFor, perSessionCap, catchUpBarred, progressionShape, isSmallLoad, repShapeFor, achievedKg, saidForRange, type DoubleProgressionRecommendation, type WorkingSetContext, type PlanSlotOn, type PlanWeekContext, type EasyAsk } from './progression-engine'
import { lifterContextOf, knownTrainingLevel } from './lifter-context'
import { addedLoadSourceFor, hangPhrase, BODYWEIGHT_REP_CEILING, type BodyweightStep, type BodyweightStepKind, type AddedLoadSource, type BodyweightAllowance, type BodyweightSession } from './bodyweight-progression'
import { kitItemsFor } from './kit-list'
import { testingWeekFactor, SMALLEST_TESTING_WEEK_FACTOR, LARGEST_TESTING_WEEK_FACTOR, isExternallyLoaded, addedLoadAllowance, statedImplementKg, prescribeLoad, loadingMode, roundToPlate, roundDownToPlate, smallestStepKg, categorize, effectiveLoadingCeilingKg, getEquipmentFloorKg, DELOAD_LOAD_FRACTION } from './load-prescription'
import { getFlaggedJoints } from './exercise-plan'
import { phaseOfLabel } from './periodization'
import { repRange } from './set-nudge'
import { easesWeights, easeWeightKg, easeAddedKg, layoffWeightFrom, layoffStatus, liftLayoff, slotLastDate, NO_LAYOFF as NO_LAYOFF_STATUS, type LayoffStatus } from './layoff'
import { comeBackRow } from './come-back'
import { readAsOrdinary, readsAsOrdinary } from './eased-log'
import type { TrainedBack } from './back-sessions'
import { layoffLiftNote, staleLiftNote } from './coach-voice'
import { planDaysForDate } from './plan-week'
import { addDays as addDaysIso, daysBetween } from './session-move'
import { lateInPregnancy, isPregnant, healthConditionsKnown, PREGNANCY_HOLD_NOTE, pregnancyHoldAfterDeloadNote } from './health-conditions'
import { helpHolds, planWeekIsLate } from './late-pregnancy-hold'
import { prescribedRepsHigh } from './set-plausibility'
import { getExerciseEntry, getExerciseId, isIndicatedFor, type ExerciseEntry } from './exercise-db'
import { getLastSessionSets, getTrainingRows, lastSessionReader } from './set-log-store'
import { rampHoldsToday, rampTodayOf, type RampToday } from './ramp-today'
import { setDumbbellRack } from './dumbbell-rack'
import { rampSchemeFor } from './warmup'
import { assistanceToday, type AssistedSession } from './assistance-hold'
import type { TrainingExperience } from './types'
import type { Exercise, ExerciseSetLog, MesocycleWeek, UserProfile, WorkoutDay } from './types'
import type { RelatedCardArgs, RelatedCardWeight } from './related-lift-price'
import { MAIN_LIFT_VARIATIONS, VARIATION_SHARE } from './main-lift-variation'
import { kitCeilingRow, repsFirstRow, lowerOf } from './reps-first'

/** The last date the lift's SLOT was trained: the lift or one of its close variations (layoff.ts slotLastDate, F1). A
 *  failed read of a variation counts as nothing logged there (the lift's own date stands, so the easing can only be the
 *  one it was before this rule). */
export async function mainSlotLastDate(
  lastSessionSets: (exerciseId: string, before: string) => Promise<ExerciseSetLog[]>, name: string, own: string | null | undefined, today: string,
  /** checked: a failed variation read REJECTS instead of counting as nothing logged (a ramp's gap, item 1). */
  opts: { checked?: boolean } = {},
): Promise<string | null> {
  const variations = MAIN_LIFT_VARIATIONS[name] ?? []
  if (variations.length === 0) return own ?? null
  const dates = await Promise.all(variations.map(v => {
    const date = lastSessionSets(getExerciseId(v), today).then(r => r[0]?.date ?? null)
    return opts.checked ? date : date.catch(() => null)
  }))
  return slotLastDate(own, dates)
}

/** `related`: the lift the number came from, when today's weight is a related lift's (related-lift-price.ts). */
export interface CardNote {
  note: string; didProgress: boolean; findWeight?: boolean; staleEased?: boolean; related?: string
  /** Never logged, and no sister lift to price it from: the number is a start, not his history (22 Dec 2026: it read "from
   *  your last session" over "First time on this lift"). */
  firstTime?: boolean
  /** Nothing ticked since a week that already asked for the lift: the weight holds (card-hold.ts), and its reason is this line. */
  held?: boolean
  /** A bodyweight lift's "one more rep": today's target past the plan's top, shown on the row. */
  repsTarget?: number
  /** The row's range today where the card, not the plan, sets it: reps first on a small load, or his kit's heaviest. */
  repsRow?: [number, number]
  /** Reps first: the reps on every set that move the weight (reps-first.ts), as the line names them. */
  promise?: number
  /** Any loaded lift: the reps on every set that move its weight, small load or not. The coach is given this number. */
  goalReps?: number
  /** Too hard, short or cut short last time: the weight holds, the row asks for what he got, and the set nudge never moves
   *  it up today. */
  holding?: boolean
  /** A bodyweight lift's next step from his log (bodyweight-progression.ts): its kind, and an added load OFFERED (the
   *  total for today, and what the row carries before he taps). */
  bodyweight?: { kind: BodyweightStepKind; offerKg?: number; fromKg?: number }
  /** An assisted lift's help today, where his last session keeps it above the plan's (assistance-hold.ts). */
  assistKg?: number
  /** The lift looked clearly too easy (his playbook, 19 Dec 2026): the card asks which step to take today. */
  easyAsk?: EasyAsk
}
export interface CardWeights {
  /** The working weight the row shows, by exercise name, where the log decides it. */
  loads: Record<string, number>
  /** The added weight (a belt), likewise. */
  added: Record<string, number>
  /** The line under the row: why that number. */
  notes: Record<string, CardNote>
  /**
   * PER CALIBRATION-RAMP SLOT, WHETHER THE CARD EASES THIS LIFT TODAY (the lead's re-review of f88f3f0, item 1): the
   * whole break, or the lift's own gap (liftLayoff, the same `lay` the row's weight is eased by), factor < 1. A ramp the
   * card eases is not a test: it stands down on the card, at Finish, in the preview and the offer (ramp-today.ts). The
   * 10-20 day hold band (factor 1) does not. A slot missing here is NOT KNOWN (rampEasedOf): the ramp stands down.
   */
  rampEased: Record<string, boolean>
}

/** A never-logged lift's opening weight: `from` names the close variation it was priced from. */
interface FirstPrice { kg: number; note: string; from?: string; held?: boolean }
/** A sister lift's log older than this says nothing about today (related-lift-price.ts keeps the same eight weeks). */
const SISTER_LOG_MAX_AGE_DAYS = 56
/** A missed week: a lift trained once a week, one session missed. An earned step is still given (reps-first.ts). */
const MISSED_WEEK_DAYS = 14

export interface CardWeightsInput {
  profileId: string | null | undefined
  today: string
  liveWeek: number
  workout: WorkoutDay | null | undefined
  liveWeekPlan: WorkoutDay[]
  mesocycle: MesocycleWeek[] | null | undefined
  planCreatedAt: string | null | undefined
  currentWeek: MesocycleWeek | undefined
  profile: UserProfile | null | undefined
  layoff: LayoffStatus
}

const NONE: CardWeights = { loads: {}, added: {}, notes: {}, rampEased: {} }

function parseRepsLow(reps: string): number {
  const rangeMatch = reps.match(/^(\d+)\s*-\s*(\d+)$/)
  if (rangeMatch) return parseInt(rangeMatch[1])
  const single = parseInt(reps)
  return isNaN(single) ? 8 : single
}

export function parseRepsHigh(reps: string): number {
  const rangeMatch = reps.match(/^(\d+)\s*-\s*(\d+)$/)
  if (rangeMatch) return parseInt(rangeMatch[2])
  const single = parseInt(reps)
  return isNaN(single) ? 12 : single
}

/** What the engine needs to tell a build-up from a working set, read off this exercise's own prescription. */
export function workingCtx(ex: Exercise): WorkingSetContext {
  return { repRangeLow: parseRepsLow(ex.reps), perSetLoadKg: ex.per_set_load?.map(s => s.load_kg), prescribedSets: ex.sets }
}

/** Today's card weights for every lift on today's session. Empty in plan week 1 and with nothing to read. */
/** The reads the card makes, injectable so a gate can drive the real function (test:related-lift-price). */
export interface CardWeightsReads {
  lastSessionSets: typeof getLastSessionSets
  recommendation: typeof getDoubleProgressionRecommendation
  /** Session after session off one read, where a rule walks the whole plan (set-log-store.ts). Absent: one read each. */
  sessionReader?: typeof lastSessionReader
  /** Every working set of the last months (getTrainingRows): which session was the first after weeks away. Null: not read. */
  trainingRows?: (userId: string) => Promise<ExerciseSetLog[] | null>
  /** The first sessions back already worked out, for the card of a day gone by (backsInLog): never worked out again from here. */
  backs?: readonly TrainedBack[]
}
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const REAL_READS: CardWeightsReads = { lastSessionSets: getLastSessionSets, recommendation: getDoubleProgressionRecommendation, sessionReader: lastSessionReader, trainingRows: getTrainingRows }

/** Reads that answer one lift at a time: the same rows, walked back over the plan's lifts. */
async function rowsLiftByLift(given: CardWeightsReads, userId: string, mesocycle: readonly MesocycleWeek[]): Promise<ExerciseSetLog[]> {
  const names = [...new Set(mesocycle.flatMap(w => w.days.flatMap(d => d.exercises.map(e => e.name))))]
  const out = await Promise.all(names.map(async name => {
    const id = getExerciseId(name), read = given.sessionReader?.(userId, id) ?? ((b: string) => given.lastSessionSets(userId, id, b)), rows: ExerciseSetLog[] = []
    for (let before = '9999-12-31', n = 0; n < 60; n++) {
      const sets = await read(before), date = sets?.[0]?.date
      if (!date || date >= before) break
      rows.push(...sets)
      before = date
    }
    return rows
  }))
  return out.flat()
}
/** The card's reads off rows already in hand: a day gone by is asked about without another request. */
function readsOffRows(rows: readonly ExerciseSetLog[], backs: readonly TrainedBack[]): CardWeightsReads {
  const byLift = new Map<string, ExerciseSetLog[]>()
  for (const r of rows) if (!r.circuit && r.exercise_id) byLift.set(r.exercise_id, [...(byLift.get(r.exercise_id) ?? []), r])
  const reader = (id: string) => async (before: string) => {
    const mine = (byLift.get(id) ?? []).filter(r => r.date < before), date = mine.reduce((d, r) => (r.date > d ? r.date : d), '')
    return mine.filter(r => r.date === date)
  }
  return {
    lastSessionSets: (_u, id, before) => reader(id)(before), sessionReader: (_u, id) => reader(id), backs,
    recommendation: (u, name, date, high, ctx = {}) => getDoubleProgressionRecommendation(u, name, date, high, { ...ctx, readSets: ctx.readSets ?? reader(getExerciseId(name)) }),
  }
}
const backsHeld = new WeakMap<MesocycleWeek[], { rows: readonly ExerciseSetLog[]; profile: unknown; backs: Promise<TrainedBack[]> }>()
/**
 * THE FIRST SESSIONS BACK THE LOG SHOWS (back-sessions.ts), for whoever reads it for a weight. Nothing, with no work done, for everyone who
 * has not been away three weeks since the plan began (nearly everyone). Not read: the marks in the plan are all there is. ONE READ whatever his
 * history: the rows are read once, and each return is worked out from them, oldest first, on the answers of the ones before it (28 Dec 2026, the
 * third review: every return had asked the log again for each one before it, 988 requests after three).
 */
export async function backsInLog(mesocycle: MesocycleWeek[] | null | undefined, planCreatedAt: string | null | undefined, profile: UserProfile | null | undefined, profileId: string | null | undefined, given: CardWeightsReads): Promise<TrainedBack[]> {
  if (given.backs) return [...given.backs]
  if (!mesocycle || mesocycle.length === 0 || !planCreatedAt || !profileId) return []
  const rows = await (given.trainingRows ? given.trainingRows(profileId) : rowsLiftByLift(given, profileId, mesocycle)).catch(() => null)
  if (!rows) return []
  const dates = [...new Set(rows.map(r => r.date))].sort()
  if (!dates.some((d, i) => i > 0 && d >= planCreatedAt.slice(0, 10) && easesWeights(layoffStatus(dates[i - 1], d)))) return []
  const held = backsHeld.get(mesocycle)
  if (held && held.rows === rows && held.profile === profile) return held.backs
  const backs = import('./back-sessions').then(m => m.trainedBacks(mesocycle, planCreatedAt, profile, rows, (date, week, workout, status, weeks, earlier) => todaysCardRows(
    { profileId, today: date, liveWeek: week.week_number, workout, liveWeekPlan: week.days, mesocycle: weeks, planCreatedAt, currentWeek: week, profile, layoff: status },
    { reads: readsOffRows(rows, earlier), known: { layoff: true, adaptations: true }, budgetMs: 15_000 }))).catch(() => [] as TrainedBack[])
  backsHeld.set(mesocycle, { rows, profile, backs })
  return backs
}

export async function todaysCardWeights({ profileId, today, liveWeek, workout, liveWeekPlan, mesocycle, planCreatedAt, currentWeek, profile, layoff }: CardWeightsInput, given: CardWeightsReads = REAL_READS): Promise<CardWeights> {
  setDumbbellRack(profile)
  // The first session back after weeks away is read as the session it stood for (eased-log.ts).
  const plain = readAsOrdinary(mesocycle, planCreatedAt, today, profile, workout && workout.exercises.length > 0 ? await backsInLog(mesocycle, planCreatedAt, profile, profileId, given) : [])
  if (plain.any) { mesocycle = plain.mesocycle; liveWeekPlan = plain.days(liveWeekPlan); given = readsAsOrdinary(given, plain.log) }
  // EVERY HISTORY READ REPORTS A FAILURE (the lead's review of 158d55b, item 1): the reads below answer from the offline
  // queue alone when the server read fails, which looks exactly like "nothing logged since". A lift any of whose reads
  // failed (its own id, by name or by row) is noted here, and a ramp slot so noted is not known (stands down).
  const failedIds = new Set<string>()
  const reads: CardWeightsReads = {
    lastSessionSets: (uid, id, before, o = {}) =>
      given.lastSessionSets(uid, id, before, { ...o, onFail: () => { failedIds.add(id); o.onFail?.() } })
        .catch(e => { failedIds.add(id); throw e }),
    recommendation: (uid, name, date, high, ctx = {}) =>
      given.recommendation(uid, name, date, high, { ...ctx, onReadFail: () => { failedIds.add(getExerciseId(name)); ctx.onReadFail?.() } }),
  }
  // HOLD UNTIL IT HAS BEEN TICKED OFF (the owner, 1 Jan 2027; card-hold.ts). A part that cannot load leaves the printed number.
  const holdPart = () => import('./card-hold').catch(() => null)
  // WEEK 1 IS READ ONLY WHEN IT IS NOT A TESTING WEEK (4 Dec 2026, F8): a plan that skipped the testing week (he gave
  // his lifts) prices week 1's other lifts from the table, and their first session must open as a search too.
  if (!profileId || !workout || workout.exercises.length === 0) return NONE
  // The first session back after weeks away is priced for the reps it shows (come-back.ts), never a strength block's.
  workout = { ...workout, exercises: workout.exercises.map(ex => comeBackRow(ex, layoff, profile?.age)) }
  // THE WHOLE BREAK, for every ramp slot (item 1): a lift's own gap below can only add to it.
  const rampEased: Record<string, boolean> = {}
  for (const ex of workout.exercises) if (ex.calibration_ramp) rampEased[ex.name] = easesWeights(layoff)
  // A ramp slot whose gap the card's own weight road read (a recommendation, or a related price eased for time away).
  const gapFromCard = new Set<string>()
  if (liveWeek <= 1 && (!currentWeek || currentWeek.isCalibrationWeek)) return { ...NONE, rampEased }
  // THE FIRST SESSION AFTER A DELOAD STARTS FROM WHAT HE LIFTED (the lead, 4 Dec 2026, the simulator's F2: 1,086 of
  // 3,000). A deload logs its own (fewer) sets, today's block prescribes more, so the "a whole session" rule found no
  // complete session and returned nothing: the card fell to the plan's untested estimate, +30-50% with no word (a
  // kettlebell deadlift 12 -> 20 kg). The deload session is complete against the DELOAD's own sets, and cardLoadFor's
  // back-from-a-deload rule (the block's: about where he was before it, never above the plan) takes it from there.
  // THE PLAN'S OWN SESSIONS ARE ITS EVIDENCE (planSessionSets, the simulator's F6): a date whose plan day does not hold
  // the lift (his own workout on a free day) is read past unless it was heavier at the plan's reps.
  const offPlanFor = offPlanReader({ today, liveWeekPlan, mesocycle, planCreatedAt })
  const slotOn = (name: string, date: string) => planDaysForDate(date, today, liveWeekPlan, mesocycle ?? undefined, planCreatedAt ?? undefined)
  const lifter = lifterContextOf(profile)
  const ctxFor = cardCtxReader({ today, liveWeekPlan, mesocycle, planCreatedAt, profile })
  const lastLoadingBefore = lastLoadingBeforeReader({ profileId, today, liveWeekPlan, mesocycle, planCreatedAt, profile }, reads)
  /** The same, asked once a lift however many new lifts are priced from it today. */
  const loadingRead = new Map<string, ReturnType<typeof lastLoadingBefore>>()
  const lastLoadingOnce = (ex: Exercise, before: string) => loadingRead.get(ex.name) ?? loadingRead.set(ex.name, lastLoadingBefore(ex, before)).get(ex.name)!
  const planLast = (ex: Exercise, id: string, before: string) => {
    const twin = PULL_TWIN[ex.name], name = twin && id === getExerciseId(twin) ? twin : ex.name
    return planSessionSets(b => reads.lastSessionSets(profileId, id, b).catch(() => []), before, offPlanFor(name), parseRepsLow(ex.reps), { prescribedSets: ex.sets, name })
  }
  // A LIFT'S FIRST SESSION IS A FIND-YOUR-WEIGHT SESSION (the lead, 4 Dec 2026, the simulator's F8: "says advanced, is
  // really novice" started at a median 1.37 x his true 10-rep weight). CSCS (the lead's): a first exposure to a loaded lift
  // with no log and no testing week must not exceed what a mis-rated lifter can do safely, so it opens at no more than
  // the testing week's price for his level at today's reps and effort (the plan's own testing-week pricing), and the
  // card says to find the weight: the build-up and "How was set 1?" catch an overclaimed level, and later weeks climb
  // from his log. Never a weight he told the app, never in the testing week (it is already that price) or a deload.
  // A NEVER-LOGGED LIFT IN A DELOAD WEEK (the lead's sim:users P4, 11 Dec 2026): its loading weeks showed the first-session
  // price (14 kg a hand), and the deload skipped this rule and showed the plan's printed deload (16 kg), heavier than the
  // card before it. CSCS (mine): a deload is a share of what the card asked the week before, so it is that week's
  // first-session price times the deload fraction, never above the printed deload.
  const firstExposure = async (ex: Exercise): Promise<FirstPrice | null> => {
    if (!currentWeek?.is_deload) return firstExposureLoading(ex)
    const entry = getExerciseEntry(ex.name)
    const printed = ex.suggested_load_kg
    if (!entry || printed == null || !isExternallyLoaded(entry)) return null
    const before = (mesocycle ?? []).filter(w => w.week_number < currentWeek.week_number && !w.is_deload && !w.isCalibrationWeek)
      .sort((a, b) => b.week_number - a.week_number)[0]
    const prevSlot = before?.days.flatMap(d => d.exercises).find(e => e.name === ex.name)
    if (!before || !prevSlot) return null
    const base = await firstExposureLoading(prevSlot, before)
    if (!base) return null
    const kg = Math.min(printed, roundToPlate(base.kg * DELOAD_LOAD_FRACTION, loadingMode(entry)))
    const shown = loadingMode(entry) === 'dumbbell' ? `${kg} kg a hand` : `${kg}kg`
    return { kg, note: `Deload week: lighter on purpose. First time on this lift: start at ${shown} and find your weight.` }
  }
  const firstExposureLoading = async (ex: Exercise, week: MesocycleWeek | undefined = currentWeek): Promise<FirstPrice | null> => {
    const entry = getExerciseEntry(ex.name)
    const forecast = ex.suggested_load_kg
    if (!entry || !profile || forecast == null || !isExternallyLoaded(entry) || ex.load_source === 'known_weight') return null
    if (week?.isCalibrationWeek || week?.is_deload) return null
    const id = ex.id ?? getExerciseId(ex.name)
    // A FAILED READ IS NOT "NEVER LOGGED": the store answers a failure from the phone's queue alone unless asked to throw.
    const ever = await reads.lastSessionSets(profileId, id, today, { throwOnFail: true }).catch(() => null)
    if (ever == null || ever.length > 0) return null
    // WHAT ITS FIRST WEEK ASKED, NOT WHAT THE DATE HAS MADE OF IT: the forecast climbs a step a week with nothing ticked.
    const part = await holdPart(), hold = part?.heldUntilDone(ex, mesocycle, week), printed = hold?.kg ?? forecast
    const sister = await fromCloseVariation({ ...ex, suggested_load_kg: printed })
    if (sister) return sister
    const priceAt = (reps: string, intensity: string) => prescribeLoad(entry, profile, { targetRpeLabel: intensity, isFirstBlock: true, isCalibrationWeek: true, sets: ex.sets, repRangeLabel: reps }).starting_weight_kg ?? null
    const now = part && hold && layoff.band === 'none' ? null : priceAt(ex.reps, ex.intensity || ''), then = part && hold ? part.heldUntilDone(ex, mesocycle, week, 0, priceAt)?.kg ?? null : null
    const price = now != null && then != null ? Math.min(now, then) : now ?? then
    // NEVER LOGGED DECIDES, NOT THE PRICE (the lead's review of e6b989f, S2): every route to a lift he has never done
    // (a swap priced at the testing week's number included) gets the same find-your-weight card. CSCS (mine): with no
    // log there is no evidence, so set 1 is the probe whatever the number; the number is no higher than it was.
    // AND A BREAK ONLY EVER LOWERS IT (MUST 1): the lower of the first-session price and the break's eased number, so a
    // break can never open a never-logged lift heavier than no break would.
    const ceiling = easeWeightKg(printed, layoff, entry)
    // PRICED FROM HOW HIS OWN LIFTS COMPARE WITH THE PLAN (Builder B4, 11 Dec 2026, the audit's L2; what they are compared against: peer-price.ts,
    // 1 Jan 2027). Still a find-your-weight session. With no evidence, as before.
    // ABOVE THE PRINTED NUMBER ONLY FOR SOMEONE WHO MAY CATCH UP (the lead's review H2, CSCS): never a beginner, a
    // flagged joint (lasting, a temporary ease-off, or "Other"), pregnancy, or a lifter not known (catchUpBarred). For
    // them his peers can only lower it, and F8 holds: no more than the testing week's price.
    const barred = catchUpBarred(ex.name, lifter ?? {})
    const fromPeers = layoff.band !== 'none' ? null : await import('./peer-price').then(m => m.peerPriceKg({ ex, printedKg: printed, today, liveWeek, profile, workout: workout.exercises, mesocycle, lastLoadingBefore: lastLoadingOnce })).catch(() => null)
    const safe = price == null ? ceiling : Math.min(price, ceiling), shared = fromPeers && (fromPeers.sameKind ? fromPeers.kg : Math.max(fromPeers.kg, safe))
    const peerKg = shared != null && barred ? Math.min(shared, safe) : shared
    const kg = peerKg ?? safe
    const shown = loadingMode(entry) === 'dumbbell' ? `${kg} kg a hand` : `${kg}kg`
    const back = layoff.band !== 'none' ? ', and back from your break' : ''
    // Said only when the number IS his peers' (a barred lifter held at the testing week's price is not).
    const from = peerKg != null && peerKg === fromPeers?.kg ? ' (from how your other lifts compare with the plan)' : ''
    if (part && hold?.earlier && layoff.band === 'none') return { kg, held: true, note: `${part.NO_SETS_LINE} Start at ${shown}${from} and find your weight: go up if set 1 is easy.` }
    return { kg, note: `First time on this lift${back}: start at ${shown}${from} and find your weight. Go up if set 1 is easy; your best good set becomes your weight.` }
  }
  // A CLOSE VARIATION HE HAS NEVER LOGGED STARTS FROM THE LIFT IT STANDS IN FOR (22 Dec 2026, docs/plans/weights-that-
  // rise.md): the plan hands a main lift to its variation for a block, and weeks of his own sets on the sister lift are the
  // best evidence there is. His last loading session there, its estimated max times a cautious share
  // (VARIATION_SHARE), said in today's reps with 2 in reserve, rounded DOWN to the plate, and still a find-your-weight
  // session. A lifter barred from catching up never opens above the printed number; a break only lowers it.
  const fromCloseVariation = async (ex: Exercise): Promise<FirstPrice | null> => {
    const entry = getExerciseEntry(ex.name)
    const range = repRange(ex.reps)
    if (!entry || !range || ex.suggested_load_kg == null) return null
    const found = (await Promise.all((MAIN_LIFT_VARIATIONS[ex.name] ?? []).map(async name => {
      const b = await lastLoadingBefore({ ...ex, id: undefined, name }, today).catch(() => undefined)
      return b?.date && daysBetween(b.date, today) <= SISTER_LOG_MAX_AGE_DAYS ? { name, b } : null
    }))).filter(x => x != null).sort((a, b) => b.b.date!.localeCompare(a.b.date!))[0]
    const share = found ? VARIATION_SHARE[ex.name]?.[found.name] : undefined
    if (!found || share == null) return null
    const lifted = achievedKg(found.b)
    const best = Math.max(...found.b.sets.filter(x => x.kg === lifted).map(x => x.reps))
    // The most cautious reading of the effort: "Too easy" adds nothing here, because the new lift finds its own weight.
    const e1 = lifted * (1 + (best + (found.b.effort === 'hard' ? 0 : 2)) / 30)
    const priced = roundDownToPlate((e1 * share) / (1 + (range[1] + 2) / 30), loadingMode(entry))
    const held = catchUpBarred(ex.name, lifter ?? {}) ? Math.min(priced, ex.suggested_load_kg) : priced
    const kg = Math.max(getEquipmentFloorKg(entry), easeWeightKg(held, layoff, entry))
    return { kg, from: found.name, note: `First time on this lift: start at ${kg}kg, from your ${lifted}kg × ${best} ${found.name.toLowerCase()}, and find your weight. Go up if set 1 is easy; your best good set becomes your weight.` }
  }
  const afterDeloadRecommendation = async (ex: Exercise): Promise<DoubleProgressionRecommendation | null> => {
    if (ex.suggested_load_kg == null) return null
    const id = ex.id ?? getExerciseId(ex.name)
    const last = await planLast(ex, id, today)
    const lastDate = last[0]?.date
    if (!lastDate) return null
    const then = planDaysForDate(lastDate, today, liveWeekPlan, mesocycle ?? undefined, planCreatedAt ?? undefined)
    const thenWeek = then?.week != null ? mesocycle?.find(w => w.week_number === then.week) : undefined
    const thenSlot = slotOnDate(then?.days, lastDate, ex.name)
    if (!thenWeek?.is_deload || !thenSlot) return null
    return reads.recommendation(profileId, ex.name, today, parseRepsHigh(ex.reps), { ...ctxFor(ex), prescribedSets: Math.min(ex.sets, thenSlot.sets) })
  }
  const slow = new Set<string>()
  const results = await Promise.all(
    // A pull-up's suggested_load_kg is null, so this filter meant the
    // progression engine was NEVER asked about the four lifts that take
    // added weight — the read-back half of that loop was not merely
    // unwired, it was unreachable.
    workout.exercises
      // ONLY A REP PRESCRIPTION (19 Nov 2026, his summary: "Suitcase Carry — Hit 40 reps on every set"): a carry's
      // "40m" and a hold's "30-45s" were read as rep counts. They follow the plan's own distance and load ramp.
      // A WEIGHT HE SET HIMSELF this week (item 12) is the card's, not the log's.
      .filter(ex => !ex.weight_set_by_user && (ex.suggested_load_kg != null || ex.suggested_added_load_kg != null || isBodyweightRepLift(ex)) && prescribedRepsHigh(ex.reps) != null
        // A WARM-UP MOVE IS NOT PROGRESSED FROM ITS LOG (24 Nov 2026, warmup.ts primerPrescription): a dose for the
        // person, priced the same on every route (checkDoubleProgression already leaves primers out).
        && getExerciseEntry(ex.name)?.mechanics_tier !== 'primer')
      .map(async ex => {
        if (isBodyweightRepLift(ex)) return bodyweightCard((id, before) => planLast(ex, id, before), { profileId, ex, today, profile, mesocycle, currentWeek, layoff, liveWeekPlan, planCreatedAt })
        // ONE RULE FOR A BELT (the lead's review, MUST 1): the plan-printed belt is read by the same card rule as one
        // he built himself (offers never applied, "Too hard" holds and twice comes down, the caps, every prescribed set).
        if (ex.suggested_added_load_kg != null) return bodyweightCard((id, before) => planLast(ex, id, before), { profileId, ex, today, profile, mesocycle, currentWeek, layoff, liveWeekPlan, planCreatedAt })
        // A WEIGHT HE GAVE AT SETUP STANDS OVER AN EARLIER PLAN'S LOG (the lead's review of e6b989f, S3): in week 1 of a
        // plan with no testing week, a last session from before this plan began does not override his known weight.
        if (ex.load_source === 'known_weight' && liveWeek <= 1 && planCreatedAt) {
          const last = await planLast(ex, ex.id ?? getExerciseId(ex.name), today)
          if (!last[0]?.date || last[0].date < planCreatedAt.slice(0, 10)) return [ex.name, null, 'load'] as const
        }
        // THE DAY IT WAS LOGGED ON SETS ITS OWN BAR (the simulator's F11, 5 Dec 2026; CSCS the lead's): a lift on a 2-set
        // Monday and a 3-set Thursday was judged against today's 3, so a complete Monday read as unfinished and the card
        // fell back to the plan's printed number. A session is complete against the sets ITS day prescribed (as F9's S4).
        const lastOn = (await planLast(ex, ex.id ?? getExerciseId(ex.name), today))[0]?.date ?? null
        const thenSets = lastOn ? slotOnDate(planDaysForDate(lastOn, today, liveWeekPlan, mesocycle ?? undefined, planCreatedAt ?? undefined)?.days, lastOn, ex.name)?.sets ?? null : null
        const rec = await reads.recommendation(profileId, ex.name, today, parseRepsHigh(ex.reps), { ...ctxFor(ex), prescribedSets: Math.min(ex.sets, thenSets ?? ex.sets) })
          ?? await afterDeloadRecommendation(ex)
        if (rec || ex.suggested_load_kg == null) return [ex.name, rec, 'load'] as const
        // NEVER LOGGED: priced from the same lift on the other free-weight implement, if he has logged that
        // (related-lift-price.ts, 30 Nov 2026). Only an estimate is raised: a number he told us at setup stands.
        // ...and with no related lift, a first exposure (F8). Both under the one budget: a price that never comes opens light (SLOW, below).
        // WHAT THE RELATED LIFT'S DAY PRESCRIBED (the lead's review of 8893e70, item 1): its ticks are read as done as prescribed.
        const prescribedRepsOn = (name: string, date: string) => planDaysForDate(date, today, liveWeekPlan, mesocycle ?? undefined, planCreatedAt ?? undefined)?.days.flatMap(d => d.exercises).find(e => e.name === name)?.reps ?? null
        const deloadOn = (date: string) => { const w = planDaysForDate(date, today, liveWeekPlan, mesocycle ?? undefined, planCreatedAt ?? undefined)?.week; return !!mesocycle?.find(x => x.week_number === w)?.is_deload }
        const priced = await relatedCardWeight(reads, { profileId, ex, today, profile, layoff, currentWeek, prescribedRepsOn, deloadOn }, () => firstExposure(ex))
        if (priced === SLOW) { slow.add(ex.name); return [ex.name, null, 'first'] as const }
        if (priced && 'fromName' in priced) return [ex.name, priced, 'related'] as const
        return [ex.name, priced, 'first'] as const
      })
)
    // THE ASSISTED LIFTS, on their own road: their number is help, so it is held UP (assistance-hold.ts).
    const helped = await Promise.all(workout.exercises.filter(ex => (ex.suggested_assistance_kg ?? 0) > 0 || ex.assistance_ready_to_graduate).map(async ex => {
      const sessions: AssistedSession[] = []
      const id = ex.id ?? getExerciseId(ex.name)
      const read = given.sessionReader?.(profileId, id, { onFail: () => failedIds.add(id) }) ?? ((b: string) => reads.lastSessionSets(profileId, id, b))
      const held = ctxFor(ex)
      let before = today
      // EVERY SESSION OF THE PLAN (22 Dec 2026): read five back, help held for six weeks came off under a line saying it had not.
      for (let i = 0; i < 120; i++) {
        const rows = (await planSessionSets(b => read(b).catch(() => []), before, offPlanFor(ex.name), parseRepsLow(ex.reps), { prescribedSets: ex.sets, name: ex.name })).filter(r => !r.is_warmup && (r.drop_index ?? 0) === 0)
        const date = rows[0]?.date
        if (!date) break
        const slot = slotOnDate(slotOn(ex.name, date)?.days, date, ex.name)
        // Before this plan held the lift there is no number to start from.
        if (slot?.suggested_assistance_kg == null) break
        const at = held.planOn?.(date)
        sessions.unshift({ date, sets: rows, printedKg: slot.suggested_assistance_kg, range: at?.range && at.opening ? lowerOf(at.range, at.opening) : at?.range ?? repRange(slot.reps), prescribedSets: slot.sets, deload: at?.kind === 'deload' })
        before = date
      }
      const own = repRange(ex.reps), opening = held.planToday?.opening
      const row = own && opening && !currentWeek?.is_deload ? lowerOf(own, opening) : own
      const help = assistanceToday(ex.suggested_assistance_kg ?? 0, { date: today, low: row?.[0] ?? null, sinceUnknown: isPregnant(profile) && !profile?.due_date }, sessions, d => helpHolds(profile, d))
      const first = help == null && sessions.length === 0 && !failedIds.has(id) ? { part: await holdPart(), h: null as number | null } : null
      if (first?.part) first.h = first.part.heldUntilDone(ex, mesocycle, currentWeek)?.assistKg ?? null
      if (first?.part && first.h != null && first.h > (ex.suggested_assistance_kg ?? 0)) return [ex.name, { kg: first.h, note: first.part.NO_SETS_LINE, got: undefined }, null] as const
      return [ex.name, help, help && !currentWeek?.is_deload ? row : null] as const
    }))
    const nextLoads: Record<string, number> = {}
    const nextAdded: Record<string, number> = {}
    const nextNotes: Record<string, CardNote> = {}
    for (const [name, help, row] of helped) if (help) nextNotes[name] = { note: help.note, didProgress: false, assistKg: help.kg, ...(row ? { repsRow: row } : {}), ...(help.got != null ? { holding: true } : {}) }
    /** From 28 weeks her weights hold: no line promises the next one, and the row stays the range she did last time. */
    const late = lateInPregnancy(profile, today)
    // THE 28-WEEK HOLD'S "LAST TIME" AFTER A DELOAD (B5, item 6): the last LOADING session's weight, never the deload's.
    const holdAnchors: Record<string, number> = {}
    for (const [name, rec, kind] of results) {
      if (!rec) continue
      if (kind === 'bodyweight') {
        const { row, holding, ...step } = rec as BodyweightStep & { row?: [number, number]; holding?: boolean }
        nextNotes[name] = { ...(row ? { repsRow: row } : {}), ...(holding ? { holding } : {}), note: step.note, didProgress: step.kind === 'add_load' || step.kind === 'add_rep', bodyweight: { kind: step.kind, ...(step.offerKg != null ? { offerKg: step.offerKg, fromKg: step.fromKg ?? 0 } : {}) },
          // MORE REPS ON THE ROW TOO (11 Dec 2026): "11 on every set today" widens the row's range to it, so the box's cap
          // (set-row.ts cappedAtPrescribedTop) never holds him under the target the line names.
          ...(step.kind === 'add_rep' && step.targetReps != null ? { repsTarget: step.targetReps } : {}) }
        // The belt the row carries today (last time's, capped, or brought down a step): the row, the box and the
        // coach read it from here. A raise is never put here: it is offered.
        if (step.rowAddedKg != null) nextAdded[name] = step.rowAddedKg
        continue
      }
      if (kind === 'first') {
        const f = rec as FirstPrice
        nextLoads[name] = f.kg
        nextNotes[name] = { note: f.note, didProgress: false, findWeight: true, ...(f.from ? { related: f.from } : { firstTime: true }), ...(f.held ? { held: true } : {}) }
        continue
      }
      if (kind === 'related') {
        const r = rec as RelatedCardWeight
        nextLoads[name] = r.kg
        // A stale-eased related price is a lift coming back: it carries the flag that holds today's nudge (S4).
        nextNotes[name] = { note: r.note, didProgress: false, related: r.fromName, staleEased: r.staleEased }
        if (name in rampEased && r.staleEased) { rampEased[name] = true; gapFromCard.add(name) }
        continue
      }
      // Kept in separate maps on purpose: one is the weight of the bar,
      // the other is what you hang off yourself, and a consumer that
      // confused them would render "+15kg" as a 15kg lift.
      // THE FIRST SESSION BACK AFTER A BREAK: no increment in any band (a session
      // that earned one before the break is not evidence about today), and in the
      // easing bands the weight comes down from LAST time's weight.
      // ...AND THE SAME FOR ONE LIFT THAT HAS BEEN AWAY WHILE TRAINING WENT ON (18 Nov 2026, liftLayoff): the
      // stronger of the whole-training break and this lift's own gap. Its note says how long, never "your break".
      // THE DELOAD ALWAYS WINS (the lead, 4 Dec 2026, the simulator's F3: 639 of 3,000): a lift last done two weeks
      // ago took this lift's own "Held at X" BEFORE the deload's rule, so a deload week showed the full weight or more.
      // THE LOG'S ANSWER, READ AGAINST THE PLAN'S OWN WEEK (11 Nov 2026): a deload stays a deload, the session
      // after one does not start from the deload's weight, and a session done as written follows the plan.
      const log = rec as DoubleProgressionRecommendation
      const printed = workout.exercises.find(e => e.name === name)?.suggested_load_kg
      const then = log.lastDate ? planDaysForDate(log.lastDate, today, liveWeekPlan, mesocycle ?? undefined, planCreatedAt ?? undefined) : null
      const thenWeek = then?.week != null ? mesocycle?.find(w => w.week_number === then.week) : undefined
      const thenSlot = slotOnDate(then?.days, log.lastDate, name)
      const todayEx = workout.exercises.find(e => e.name === name)!
      const todayRange = repRange(todayEx.reps) ?? undefined
      const afterDeload = !!thenWeek?.is_deload && !currentWeek?.is_deload
      const beforeDeload = afterDeload && log.lastDate ? await lastLoadingBefore(todayEx, log.lastDate) : undefined
      // A SMALL LOAD'S PROMISE SURVIVES THE DELOAD (22 Dec 2026): the number, the step it earned and the row are read from the
      // sessions before it, exactly as if the deload had not come between.
      const onReps = beforeDeload?.date && (isSmallLoad(achievedKg(beforeDeload), name) || atKitCeiling(name, achievedKg(beforeDeload), profile))
        ? await reads.recommendation(profileId, name, addDaysIso(beforeDeload.date, 1), parseRepsHigh(todayEx.reps), ctxFor(todayEx)) : null
      const kept = onReps != null && (onReps.repsTarget != null || !!onReps.earned)
      const load = kept ? { ...onReps!, note: `Back from your deload. ${onReps!.note}` } : log
      // THE ANCHOR IS SET BEFORE ANY ROAD LEAVES (the lead's review of batch 1, 1a): the break's road below used to
      // `continue` before it, so a 28-week lifter who deloaded at 65 and then missed ten days was eased from 65 and held
      // at 65 for the rest of the pregnancy. With no printed number the deload's own weight is the safe side.
      if (afterDeload) holdAnchors[name] = deloadHoldAnchorKg(log.lastWeightKg, beforeDeload, printed ?? log.lastWeightKg, getExerciseEntry(name))
      // HER ROW FROM 28 WEEKS: the range she did last time (before a deload, not the deload's), what she got where it was hard.
      const heldThen = afterDeload && beforeDeload ? heldBefore(beforeDeload) : !!log.holding
      const reachedThen = afterDeload && beforeDeload ? lowestAt(beforeDeload.sets, achievedKg(beforeDeload)) : log.reached
      const lateRow = (own: [number, number]): [number, number] => {
        const did = afterDeload && beforeDeload ? beforeDeload.held ?? [beforeDeload.low, beforeDeload.high] as [number, number] : log.lastRange
        return did && did[0] >= PREGNANT_REPS_FROM ? lowerOf(own, did) : own
      }
      // (liftedHoldAnchorKg below is this same reading for a lift priced OFF the card: a swap, ban, rebuild or addition.)
      // A PLANNED ROTATION TO ITS CLOSE VARIATION IS NOT A BREAK (F1): the gap is the main slot's, not the lift's own.
      const lay = liftLayoff(layoff, await mainSlotLastDate((id, before) => reads.lastSessionSets(profileId, id, before), name, log.lastTrainedDate ?? log.lastDate, today), today)
      if (name in rampEased) { rampEased[name] = easesWeights(lay); gapFromCard.add(name) }
      // AN EARNED STEP SURVIVES A MISSED WEEK (22 Dec 2026, the lead's decision): strength holds for two to three weeks, so a
      // number reached on every set two weeks ago still stands. Longer away, the first session back repeats the weight, and
      // the step it earned comes after it (progression-engine.ts readRepsFirst keeps it).
      const stepStands = lay.band === 'hold' && !!load.earned && lay.daysAway <= MISSED_WEEK_DAYS
      if (lay.band !== 'none' && !stepStands && !currentWeek?.is_deload) {
        const say = (from: number, to: number) => lay.perLift ? staleLiftNote(lay.daysAway, from, to, false) : layoffLiftNote(lay, from, to, false)
        // A BREAK STRAIGHT AFTER A DELOAD EASES FROM WHAT WAS LIFTED BEFORE IT (CSCS, the same review): the deload's
        // weight is light on purpose, so easing from it eased twice. Everyone, not only the 28-week hold.
        // ...and from the weight that session PROVED: 60 x 8 three times and a 70 he could do twice is 60 (achievedKg).
        const last = afterDeload && beforeDeload && beforeDeload.sets.length > 0 ? achievedKg(beforeDeload) : holdAnchors[name] ?? load.lastWeightKg
        // ...SAID IN TODAY'S REPS (22 Dec 2026): a row done at 25 kg x 15 comes back for 8-10, and 80% of 25 was less weight
        // AND fewer reps than before. The easing is of the weight that set makes for today's reps, never above what he lifted.
        const inToday = kept && lay.factor === 1 ? undefined : beforeDeload && todayRange && !(beforeDeload.low === todayRange[0] && beforeDeload.high === todayRange[1])
          ? saidForRange(name, beforeDeload.sets.filter(x => x.kg <= last), beforeDeload.effort, todayRange) ?? undefined : load.saidTodayKg
        const eased = Math.min(last, layoffWeightFrom(inToday ?? last, lay, getExerciseEntry(name)))
        nextLoads[name] = eased
        nextNotes[name] = { note: `${say(last, eased)}${load.earned && eased === last && !late && !atKitCeiling(name, eased, profile) ? ' Get your reps and the step you earned comes next session.' : ''}`, didProgress: false, ...(load.holding ? { holding: true } : {}), staleEased: !!lay.perLift && eased < last,
          // At his kit's heaviest the reps he got to stand (kitCeilingRow, below); else reps first keeps its row.
          ...(late && todayRange ? { repsRow: lateRow(load.opening ?? todayRange) } : eased === last && todayRange && reachedThen != null && atKitCeiling(name, eased, profile) ? { repsRow: kitCeilingRow(load.opening ?? todayRange, reachedThen, repShapeFor(name, lifter ?? {})) }
            : load.repsRow && !load.earned && eased === last ? { repsRow: load.repsRow } : {}) }
        continue
      }
      if (printed == null) { nextLoads[name] = load.weightKg; nextNotes[name] = { note: load.note, didProgress: load.didProgress, ...(load.easyAsk ? { easyAsk: load.easyAsk } : {}) }; continue }
      // THE TESTING WEEK, OR THIS BLOCK'S BUILD-UP, ALREADY WROTE ITS ANSWER INTO THE PLAN (calibration-anchor.ts): the plan's number is it.
      // (A week missed after it is ten days or more without the lift, which repeats the weight: liftLayoff, above.)
      const decided = thenSlot?.calibration_anchored_kg == null ? null : thenWeek?.isCalibrationWeek ? 'testing' as const
        : thenSlot.calibration_ramp === 'block' && thenWeek?.block_number === currentWeek?.block_number ? 'build-up' as const : null
      const card = cardLoadFor(load, {
        printedKg: printed,
        printedThenKg: thenSlot?.suggested_load_kg ?? undefined,
        todayIsDeload: !!currentWeek?.is_deload,
        lastWasDeload: !!thenWeek?.is_deload && !kept,
        testingWeekDecided: decided === 'testing', buildUpDecided: decided === 'build-up',
        beforeDeload,
        todayRange,
        move: progressionShape(name, ctxFor(todayEx)),
      }, name)
      nextLoads[name] = card.weightKg
      nextNotes[name] = { note: card.note, didProgress: card.didProgress, findWeight: card.findWeight, ...(card.repsRow ? { repsRow: card.repsRow } : {}), ...(card.repsTarget != null && !card.didProgress ? { promise: card.repsTarget } : {}), ...(!card.didProgress && !late && load.opening ? { goalReps: card.repsTarget ?? load.opening[1] } : {}), ...(card.holding ? { holding: true } : {}), ...(card.easyAsk ? { easyAsk: card.easyAsk } : {}) }
      // AT HIS KIT'S HEAVIEST THE REPS CARRY ON (22 Dec 2026): a new block's lower range on a weight that cannot rise is less
      // work than two months ago. From where he got to, up to 20 (reps-first.ts kitCeilingRow).
      const reached = reachedThen
      const shownKg = withWorkingLoadKg(todayEx, card.weightKg, profile ?? undefined).suggested_load_kg ?? card.weightKg
      if (!currentWeek?.is_deload && todayRange && reached != null && shownKg <= (holdAnchors[name] ?? log.lastWeightKg) && atKitCeiling(name, shownKg, profile) && !load.paused) {
        // Hard, or short of his range or his sets: the reps he got, held (her weeks from 28 the same). Otherwise one more.
        // Read off the session before a deload, not the deload's own.
        const hold = heldThen || late
        const row = kitCeilingRow(load.opening ?? todayRange, reached, repShapeFor(name, lifter ?? {}))
        nextLoads[name] = shownKg
        nextNotes[name] = { note: hold ? card.note : row[0] === row[1] ? `${shownKg}kg is as heavy as this goes for you. Same again, and make it fast.` : `${shownKg}kg is as heavy as this goes for you, so the reps climb: up to ${row[1]} on every set.`, didProgress: false, repsRow: row, ...(heldThen ? { holding: true } : {}) }
      } else if (late && !currentWeek?.is_deload && todayRange) {
        nextNotes[name] = { ...nextNotes[name], repsRow: lateRow(load.opening ?? todayRange) }
      }
    }
    // FROM 28 WEEKS PREGNANT, NO NEW HEAVIER WEIGHTS (his ruling 15 Nov 2026, "Ask due date"): a weight that would
    // go up stays at last time's, and the note says why. Lower or the same is untouched.
    // A FIRST EXPOSURE OR A RELATED LIFT'S PRICE HAS NO "LAST TIME" (the lead's review H2): it is held at the plan's own
    // printed number, which from 28 weeks never rises either.
    // THE QUESTION'S TWO ANSWERS AS THE ROW WILL SHOW THEM (the lead's re-review of W6, item 2): through the row's own
    // weight function (withWorkingLoadKg: his kit, a stated heaviest, the table), so a button never names a weight the row
    // then clamps; both landing on one weight is no choice, so no question, and the line says the weight it is.
    for (const [name, n] of Object.entries(nextNotes)) {
      const ask = n.easyAsk
      const ex = workout.exercises.find(e => e.name === name)
      if (!ask || !ex) continue
      const entry = getExerciseEntry(name)
      const perHand = !!entry && loadingMode(entry) === 'dumbbell'
      const lastKg = Math.round((ask.smallKg - ask.smallStepKg) * 100) / 100
      const shown = easyAskAsShown(ask, lastKg, kg => withWorkingLoadKg(ex, kg, profile ?? undefined).suggested_load_kg, perHand)
      if (shown) { nextNotes[name] = { ...n, easyAsk: shown }; continue }
      const only = withWorkingLoadKg(ex, ask.smallKg, profile ?? undefined).suggested_load_kg ?? ask.smallKg
      const { easyAsk: _dropped, ...rest } = n
      void _dropped
      nextLoads[name] = only
      nextNotes[name] = { ...rest, note: easyAskClampedNote(n.note, only, lastKg, perHand) }
    }
    // EVERY LOADED ROW THE LOG DID NOT PRICE (a carry, a timed hold, a belt, a weight he gave at setup): no higher than the first week that asked for it
    // since it was last done. Not read is not "never done": that row keeps the printed number.
    await Promise.all(workout.exercises.map(async ex => {
      const name = ex.name, belt = ex.suggested_added_load_kg != null, priced = results.some(([n, rec]) => n === name && rec != null)
      if (ex.weight_set_by_user || priced || (!belt && ex.suggested_load_kg == null) || getExerciseEntry(name)?.mechanics_tier === 'primer') return
      const last = await given.lastSessionSets(profileId, ex.id ?? getExerciseId(name), today, { throwOnFail: true }).catch(() => null)
      // A first price that did not come in time, or a log not read, opens on the light side (card-hold.ts opensLight).
      const loaded = await holdPart(), light = !belt && (!last || (slow.has(name) && !last.length)) && loaded?.opensLight(ex, { profile, mesocycle, currentWeek, liveWeek, layoff, read: !!last })
      if (light) { nextLoads[name] = light.kg; nextNotes[name] = light.note; return }
      const part = last && loaded
      if (!part) return
      const date = last[0]?.date, done = date ? planDaysForDate(date, today, liveWeekPlan, mesocycle ?? undefined, planCreatedAt ?? undefined).week : undefined
      const hold = part.heldUntilDone(ex, mesocycle, currentWeek, done ?? 0), kg = belt ? hold?.addedKg : hold?.kg
      if (kg == null || kg >= (belt ? ex.suggested_added_load_kg! : ex.suggested_load_kg!)) return
      if (belt) nextAdded[name] = kg > 0 && easesWeights(layoff) ? easeAddedKg(kg, layoff) : kg
      else nextLoads[name] = easesWeights(layoff) ? easeWeightKg(kg, layoff, getExerciseEntry(name)) : kg
      nextNotes[name] = { note: date ? part.NOT_SINCE_LINE : part.NO_SETS_LINE, didProgress: false, held: true, ...(date || belt ? {} : { firstTime: true }) }
    }))
    if (late) holdForLatePregnancy(results, workout.exercises, nextLoads, nextNotes, holdAnchors)
  // A PER-LIFT READ THAT FAILED OR TIMED OUT IS NOT KNOWN (the lead's third review of bc08e61, B; his review of 158d55b,
  // item 1): every read above reports a failure (failedIds), and a ramp slot any of whose reads failed stands down, even
  // when the read below answers. A slot the card's weight road did not read (logged, but no recommendation: a session
  // short of its sets, only warmed up) has its gap read from history as the offer reads it, with reads that throw.
  await Promise.all(Object.keys(rampEased).map(async name => {
    const ex = workout.exercises.find(e => e.name === name)
    const ids = [...new Set([ex?.id ?? getExerciseId(name), getExerciseId(name)])]
    const ownId = ids[0]
    const checked = (id: string, before: string) => given.lastSessionSets(profileId, id, before, { throwOnFail: true })
    const gap = await checked(ownId, today)
      .then(r => mainSlotLastDate(checked, name, r[0]?.date ?? null, today, { checked: true }))
      .then(slot => ({ slot }), () => null)
    const variationIds = (MAIN_LIFT_VARIATIONS[name] ?? []).map(v => getExerciseId(v))
    if (gap == null || [...ids, ...variationIds].some(id => failedIds.has(id))) { delete rampEased[name]; return }
    if (!gapFromCard.has(name)) rampEased[name] = rampEased[name] || easesWeights(liftLayoff(layoff, gap.slot, today))
  }))
  const shown = { loads: nextLoads, notes: nextNotes }
  return { ...((await holdPart())?.notUnderHisFinger(profileId, today, shown) ?? shown), added: nextAdded, rampEased }
}

/**
 * THE 28-WEEK HOLD, on its own so it can be asked directly (the lead's review of 8893e70, F2): through the card a pregnant
 * lifter is already barred from catching up, so the hold never sees a raised number there, and a check through the card
 * alone could not tell a working hold from a missing one. A weight above last time's (a first exposure's or a related
 * lift's: above the printed number) comes back to it, with the hold's note. Mutates the two maps it is handed.
 */
export function holdForLatePregnancy(
  results: readonly (readonly [string, unknown, string])[],
  exercises: readonly { name: string; suggested_load_kg?: number | null }[],
  loads: Record<string, number>,
  notes: Record<string, CardNote>,
  /** Per lift, the weight to hold at when it is not the log's last one: after a deload, the last LOADING weight (item 6). */
  anchors: Record<string, number> = {},
): void {
  for (const [name, rec, kind] of results) {
    if (!rec) continue
    const printedNow = exercises.find(e => e.name === name)?.suggested_load_kg ?? undefined
    const last = anchors[name] ?? (rec as { lastWeightKg?: number }).lastWeightKg ?? (kind === 'first' || kind === 'related' ? printedNow : undefined)
    if (last != null && loads[name] != null && loads[name] > last) {
      loads[name] = last
      notes[name] = { note: anchors[name] != null ? pregnancyHoldAfterDeloadNote(last) : PREGNANCY_HOLD_NOTE, didProgress: false, ...(notes[name]?.repsRow ? { repsRow: notes[name].repsRow } : {}) }
    }
    // ...AND NO LINE PROMISES A WEIGHT THAT WILL NOT MOVE (22 Dec 2026): "20 on every set, then up".
    if (notes[name] && kind === 'load' && PROMISES_WEIGHT.test(notes[name].note)) {
      const { promise: _promise, goalReps: _goal, ...rest } = notes[name]
      void _promise; void _goal
      notes[name] = { ...rest, note: PREGNANCY_HOLD_NOTE }
    }
  }
}

const PROMISES_WEIGHT = /then up\b|moves the weight up|before adding load/
/** The fewest reps a pregnant row starts at (the floor generation prints at): a range from before the tick never undercuts it. */
const PREGNANT_REPS_FROM = 8

/** Can this weight not rise: the next real step is past his kit's limit, or past the most this lift is loaded with. */
function atKitCeiling(name: string, kg: number, profile: UserProfile | null | undefined): boolean {
  const entry = getExerciseEntry(name)
  if (!entry || !profile || !isExternallyLoaded(entry)) return false
  return kg + smallestStepKg(entry, kg) > effectiveLoadingCeilingKg(entry, categorize(entry), profile) + 1e-9
}
const lowestAt = (sets: readonly { kg: number; reps: number }[], kg: number) => Math.min(...sets.filter(x => x.kg === kg).map(x => x.reps))

/** The plan's slot for a lift on a date: that weekday's own, else (a session he moved) the first day of the week holding it. */
function slotOnDate(days: readonly WorkoutDay[] | undefined, date: string | null | undefined, name: string): Exercise | undefined {
  const own = date ? days?.find(d => d.day === WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()])?.exercises.find(e => e.name === name) : undefined
  return own ?? days?.flatMap(d => d.exercises).find(e => e.name === name)
}

type LoadingReaderCtx = Pick<CardWeightsInput, 'profileId' | 'today' | 'liveWeekPlan' | 'mesocycle' | 'planCreatedAt'> & { profile?: UserProfile | null }

/** THE LAST LOADING SESSION BEFORE A DELOAD (L1), reading past deload and testing weeks. One reader for the card and
 * for a lift priced off the card (liftedHoldAnchorKg). */
function lastLoadingBeforeReader(ctx: LoadingReaderCtx, reads: CardWeightsReads) {
  const { profileId, today, liveWeekPlan, mesocycle, planCreatedAt } = ctx
  const offPlanFor = offPlanReader({ today, liveWeekPlan, mesocycle, planCreatedAt })
  const slotOn = (_name: string, date: string) => planDaysForDate(date, today, liveWeekPlan, mesocycle ?? undefined, planCreatedAt ?? undefined)
  const planSlot = planSlotReader(ctx)
  const planLast = (ex: Exercise, id: string, before: string) =>
    planSessionSets(b => reads.lastSessionSets(profileId as string, id, b).catch(() => []), before, offPlanFor(ex.name), parseRepsLow(ex.reps), { prescribedSets: ex.sets, name: ex.name })
  return async (ex: Exercise, beforeDate: string): Promise<PlanWeekContext['beforeDeload'] | undefined> => {
    const id = ex.id ?? getExerciseId(ex.name)
    let date = beforeDate
    for (let i = 0; i < 6; i++) {
      const rows = (await planLast(ex, id, date)).filter(r => !r.is_warmup && (r.drop_index ?? 0) === 0 && Number(r.weight_kg) > 0)
      const d = rows[0]?.date
      if (!d) return undefined
      const then = slotOn(ex.name, d)
      const week = then?.week != null ? mesocycle?.find(w => w.week_number === then.week) : undefined
      if (week?.is_deload || week?.isCalibrationWeek) { date = d; continue }
      const slot = slotOnDate(then?.days, d, ex.name)
      // THE SAME LIFT ON ANOTHER DAY AT OTHER REPS is not this slot's evidence while this slot has its own that week.
      const mine = then?.days.find(x => x.day === WEEKDAYS[new Date(`${today}T12:00:00Z`).getUTCDay()])?.exercises.find(e => e.name === ex.name)
      if (slot && mine && mine.reps !== slot.reps && i < 5 && (await planLast(ex, id, d)).length > 0) { date = d; continue }
      const range = (slot ? repRange(slot.reps) : null) ?? repRange(ex.reps)
      if (!range) return undefined
      return { ...beforeDeloadOf(rows, slot, range, planSlot(ex.name, d)?.opening), date: d }
    }
    return undefined
  }
}

/** A loading session as the next block resumes from it (cardLoadFor's beforeDeload), one shape for the card and for the
 *  weeks-ahead forecast (reforecast.ts): the plan's sets, its range that day, and the range the card held it to. */
export function beforeDeloadOf(rows: readonly ExerciseSetLog[], slot: Pick<Exercise, 'sets' | 'suggested_load_kg' | 'per_set_load'> | undefined, range: [number, number], opening: [number, number] | null | undefined): NonNullable<PlanWeekContext['beforeDeload']> {
  const sets = [...rows].sort((a, b) => a.set_number - b.set_number).slice(0, slot?.sets ?? rows.length)
  return { sets: sets.map(r => ({ kg: Number(r.weight_kg), reps: Number(r.reps_completed), rpe: r.rpe })), low: range[0], high: range[1], effort: sessionEffort([...rows]), printedThenKg: slot?.suggested_load_kg ?? undefined,
    ...(slot?.sets != null ? { prescribedSets: slot.sets } : {}), ramped: new Set(slot?.per_set_load?.map(s => s.load_kg)).size > 1, ...(slot ? { held: lowerOf(range, opening ?? range) } : {}) }
}

/**
 * WHAT SHE HAS LIFTED, FOR A LIFT PRICED OFF THE CARD (the lead's second review, R2, 12 Dec 2026). From 28 weeks a swap,
 * ban, rebuild or addition holds a logged lift at what she LIFTED, the card's hold: her last session's weight, unless
 * that session was in a deload week, when it is the card's own deload anchor (deloadHoldAnchorKg off the last loading
 * session before it), never the deload's lighter weight. `afterDeload` says which: a progression read off a deload
 * session is itself a deload number, so the anchor then IS the price (the card resumes from the block, held). The same two readers the card uses, so the two cannot differ.
 */
export async function liftedHoldAnchorKg(
  ctx: LoadingReaderCtx,
  ex: Exercise,
  last: { kg: number; date: string | null | undefined },
  printedNowKg: number | undefined,
  reads: CardWeightsReads = REAL_READS,
): Promise<{ kg: number; afterDeload: boolean; resumeKg?: number }> {
  if (!last.date || !ctx.profileId) return { kg: last.kg, afterDeload: false }
  const then = planDaysForDate(last.date, ctx.today, ctx.liveWeekPlan, ctx.mesocycle ?? undefined, ctx.planCreatedAt ?? undefined)
  const thenWeek = then?.week != null ? ctx.mesocycle?.find(w => w.week_number === then.week) : undefined
  if (!thenWeek?.is_deload) return { kg: last.kg, afterDeload: false }
  const before = await lastLoadingBeforeReader(ctx, reads)(ex, last.date).catch(() => undefined)
  // THE CARD'S RESUME FOR THIS SLOT'S RANGE (F4): a 5-rep weight is never printed in a 10-12 slot; the anchor caps it.
  const resumeKg = resumeAfterDeloadFor(ex.name, before, repRange(ex.reps) ?? undefined) ?? undefined
  return { kg: deloadHoldAnchorKg(last.kg, before, printedNowKg ?? last.kg, getExerciseEntry(ex.name)), afterDeload: true, ...(resumeKg != null ? { resumeKg } : {}) }
}

/**
 * WHERE THE 28-WEEK HOLD STANDS AFTER A DELOAD (B5, the lead's item 6; CSCS, mine): "no new heavier weight" means none
 * heavier than she has LIFTED, and the deload's weight is a lighter one on purpose, not her capacity. Holding at it froze
 * every lift at about 70% for the rest of the pregnancy. So: the heaviest working set of the last loading session before
 * the deload; with none readable, the lower of the plan's own number (held from 28 weeks) and the deload's weight read back
 * up (never above either, the safe side).
 */
export function deloadHoldAnchorKg(
  deloadKg: number,
  beforeDeload: { sets: { kg: number }[] } | undefined,
  printedNowKg: number,
  entry: ExerciseEntry | undefined,
): number {
  const lifted = beforeDeload?.sets.map(x => x.kg).filter(kg => kg > 0) ?? []
  if (lifted.length > 0) return Math.max(...lifted)
  const back = entry && isExternallyLoaded(entry) ? roundToPlate(deloadKg / DELOAD_LOAD_FRACTION, loadingMode(entry)) : deloadKg / DELOAD_LOAD_FRACTION
  return Math.max(deloadKg, Math.min(printedNowKg, back))
}

/**
 * "NEXT SESSION" ON THE FINISH CARD SAYS WHAT THE NEXT SESSION'S CARD WILL SAY (the lead's QA walker, 11 Dec 2026: after a
 * testing week the card said "holding at 47.5" while week 2 said 45, "today starts at 77.5" while week 2 said 70, and it
 * spoke for a lift not done that session). ONE READER: for each lift with a working set logged today, the date it next
 * comes up and that day's card, asked of todaysCardWeights itself, against the plan as it now stands (`mesocycle`: the
 * caller passes the plan the testing week has just rewritten). Worded from the finish card's point of view: today is the
 * session just done, the number is the next session's, and "today" is never said of it.
 */
export async function nextSessionLines(
  input: CardWeightsInput & { doneToday: ReadonlySet<string> },
  reads: CardWeightsReads = REAL_READS,
): Promise<(readonly [string, { note: string; didProgress: boolean }])[]> {
  const { workout, doneToday } = input
  if (!workout) return []
  const names = workout.exercises.map(e => e.name).filter(n => doneToday.has(n) && getExerciseEntry(n)?.mechanics_tier !== 'primer')
  const cards = await nextCards(input, names, reads)
  const out = [...cards].flatMap(([n, c]) => {
    const kg = c.kg ?? c.slot.suggested_load_kg ?? null
    const note = c.note ? fromFinishCard(c.note.note) : kg != null ? `The plan's ${kg}kg.` : null
    return note ? [[n, { note, didProgress: c.note?.didProgress ?? false }] as const] : []
  })
  // The finish card's order is the session's.
  return names.flatMap(n => out.filter(([m]) => m === n))
}

/** A lift's next card: the day it comes up, the plan's slot, and the row that day's card will show. */
export interface NextCard {
  date: string
  week: MesocycleWeek | undefined
  slot: Exercise
  row: Exercise
  /** The working weight the log gives that card, where it gives one. */
  kg: number | null
  note: CardNote | undefined
}

/** EACH LIFT'S NEXT CARD, asked of todaysCardWeights itself: one reader for the finish card and for the coach's message about
 *  the same session (coach-findings.ts), so the two cannot name different numbers. A lift whose card fails is left out. */
export async function nextCards(input: CardWeightsInput, names: readonly string[], reads: CardWeightsReads = REAL_READS): Promise<Map<string, NextCard>> {
  const { today, liveWeekPlan, mesocycle, planCreatedAt } = input
  // The date each lift next comes up, and that date's day as the plan holds it.
  const nextOf = new Map<string, { date: string; week: number | undefined; day: WorkoutDay; days: WorkoutDay[] }>()
  for (let i = 1; i <= 28 && nextOf.size < names.length; i++) {
    const date = addDaysIso(today, i)
    const at = planDaysForDate(date, today, liveWeekPlan, mesocycle ?? undefined, planCreatedAt ?? undefined)
    const day = at.days.find(d => d.day === WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()])
    if (!day) continue
    for (const n of names) if (!nextOf.has(n) && day.exercises.some(e => e.name === n)) nextOf.set(n, { date, week: at.week, day, days: at.days })
  }
  const out = new Map<string, NextCard>()
  const byDate = new Map<string, string[]>()
  for (const [n, v] of nextOf) byDate.set(v.date, [...(byDate.get(v.date) ?? []), n])
  for (const [date, group] of byDate) {
    const v = nextOf.get(group[0])!
    const week = v.week != null ? mesocycle?.find(w => w.week_number === v.week) : undefined
    // A READ THAT FAILS LEAVES THESE LINES OUT, NEVER THE CARD (verify:gym-offline, 11 Dec 2026): a finish with no
    // signal could not load a lazily fetched rule, the throw reached the Finish, and no summary was drawn at all.
    // No line is better than a guessed one, so the plan's figure is not put in its place.
    const card = await todaysCardWeights({ ...input, today: date, liveWeek: v.week ?? input.liveWeek, workout: v.day, liveWeekPlan: v.days, currentWeek: week, layoff: NO_LAYOFF_STATUS }, reads).catch(() => null)
    if (!card) continue
    for (const n of group) {
      const slot = v.day.exercises.find(e => e.name === n)!
      const { rowEx } = liveRowExercise(slot, { progressedLoads: card.loads, progressedAddedLoads: card.added, layoff: NO_LAYOFF_STATUS, profile: input.profile ?? undefined, notes: card.notes })
      out.set(n, { date, week, slot, row: rowEx, kg: card.loads[n] ?? null, note: card.notes[n] })
    }
  }
  return out
}

/**
 * THE NUMBER THE CARD NAMES FOR A LIFT ("17 on every set, then up", "10 on every set moves the weight up"), for the coach
 * (22 Dec 2026): he was told 17 in the chat under a card that said 20, because the chat worked its own out. The card itself
 * is asked, for the day each lift next comes up, today first. A lift with no such line, or a read that fails, has none.
 */
export async function cardGoalReps(input: CardWeightsInput, names: readonly string[], reads: CardWeightsReads = REAL_READS): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  const left = new Set(names)
  for (let i = 0; i <= 13 && left.size > 0; i++) {
    const date = addDaysIso(input.today, i)
    const at = i === 0 ? { week: input.liveWeek, days: input.liveWeekPlan } : planDaysForDate(date, input.today, input.liveWeekPlan, input.mesocycle ?? undefined, input.planCreatedAt ?? undefined)
    const day = i === 0 && input.workout ? input.workout : at.days.find(d => d.day === WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()])
    const here = day?.exercises.filter(e => left.has(e.name)) ?? []
    if (!day || here.length === 0) continue
    for (const e of here) left.delete(e.name)
    const week = at.week != null ? input.mesocycle?.find(w => w.week_number === at.week) : undefined
    const card = await todaysCardWeights({ ...input, today: date, liveWeek: at.week ?? input.liveWeek, workout: { ...day, exercises: here }, liveWeekPlan: at.days, currentWeek: week ?? input.currentWeek, layoff: i === 0 ? input.layoff : NO_LAYOFF_STATUS }, reads).catch(() => null)
    for (const e of here) { const n = card?.notes[e.name]?.goalReps; if (n != null) out.set(e.name, n) }
  }
  return out
}

/**
 * THE LAST BLOCK'S HOLD, SAID ONLY WHILE IT IS TODAY'S WEIGHT (22 Dec 2026): "Held steady at 40kg" stood over a card that
 * had moved on to 42.5 from his log. The printed number is the held one, so a card weight that differs has its own line.
 */
export function blockHoldNoteToday(ex: Pick<Exercise, 'block_hold_note' | 'suggested_load_kg'>, shownKg: number | null | undefined): string | null {
  return ex.block_hold_note && (shownKg == null || shownKg === ex.suggested_load_kg) ? ex.block_hold_note : null
}

/** A card line read the day after: the card's "last time" is the session just finished, and its "today" is next time. */
export function fromFinishCard(note: string): string {
  return note
    .replace(/\btoday\b/g, '\u0000')
    .replace(/\bLast time\b/g, 'Today').replace(/\blast time\b/g, 'today')
    .replace(/\u0000/g, 'next session')
}

/**
 * THE CONTEXT THE CARD READS A LIFT'S LOG WITH, one builder for the card and the session summary (the lead's review S1:
 * the summary must say what the card will do): the row's own prescription, the off-plan reading, each session against
 * the range ITS date prescribed (L5), and who is lifting (lifter-context.ts: not known is no catch-up).
 */
export function cardCtxReader({ today, liveWeekPlan, mesocycle, planCreatedAt, profile }: Pick<CardWeightsInput, 'today' | 'liveWeekPlan' | 'mesocycle' | 'planCreatedAt' | 'profile'>) {
  const offPlanFor = offPlanReader({ today, liveWeekPlan, mesocycle, planCreatedAt })
  const slotOn = planSlotReader({ today, liveWeekPlan, mesocycle, planCreatedAt, profile })
  const rangeOnFor = (name: string) => (date: string): [number, number] | null => slotOn(name, date)?.range ?? null
  const lifter = lifterContextOf(profile)
  return (ex: Exercise): WorkingSetContext => ({ ...workingCtx(ex), offPlan: offPlanFor(ex.name), rangeOn: rangeOnFor(ex.name),
    planOn: date => slotOn(ex.name, date), planToday: slotOn(ex.name, today, ex), atCeiling: kg => atKitCeiling(ex.name, kg, profile), ...(lifter ?? {}) })
}

function planSlotReader({ today, liveWeekPlan, mesocycle, planCreatedAt, profile }: Pick<CardWeightsInput, 'today' | 'liveWeekPlan' | 'mesocycle' | 'planCreatedAt'> & { profile?: UserProfile | null }) {
  const on = (date: string) => planDaysForDate(date, today, liveWeekPlan, mesocycle ?? undefined, planCreatedAt ?? undefined)
  const todayName = WEEKDAYS[new Date(`${today}T12:00:00Z`).getUTCDay()]
  // THE PLAN'S SLOT ON A DATE, for the rules that read across weeks (PlanSlotOn): its range, the range its block opened at
  // (the first loading week, before the weekly rep climb), and whether it is another day's slot at other reps.
  const weekOn = (week: number | undefined) => (week != null ? mesocycle?.find(w => w.week_number === week) : undefined)
  // The block's first loading week that holds the lift on this weekday (one he added on Friday opened when he added it), else
  // on any day of it.
  const opensAt = (week: MesocycleWeek | undefined, day: string, name: string): Exercise | undefined => {
    const loading = week ? (mesocycle ?? []).filter(w => w.block_number === week.block_number && !w.is_deload && !w.isCalibrationWeek).sort((a, b) => a.week_number - b.week_number) : []
    // (A plan made again from the session sheet part-way through a block opens there: the old plan's weeks behind it asked for other reps.)
    const sheet = !!week?.days.some(d => d.exercises.some(e => e.name === name && e.slot))
    const held = (d: WorkoutDay) => d.exercises.find(e => e.name === name && (!sheet || !!e.slot || !!e.added_by_person))
    return loading.flatMap(w => w.days.filter(d => d.day === day).map(held)).find(e => e != null) ?? loading.flatMap(w => w.days.map(held)).find(e => e != null)
  }
  // FROM 28 WEEKS HER ROW ONLY EVER COMES DOWN, like her weights: a new block that opens higher (or the weeks after the testing
  // week) does not take it up, so the range is the lowest one since the last block before that which held the lift. Read here,
  // so the row she sees and the row her session is judged on are one.
  const herOpening = (opening: [number, number] | null, week: MesocycleWeek | undefined, day: string, name: string): [number, number] | null => {
    if (opening == null || !week || !profile || !planWeekIsLate(profile, planCreatedAt, week.week_number)) return opening
    for (const w of [...(mesocycle ?? [])].filter(x => x.week_number < week.week_number && !x.is_deload).sort((a, b) => b.week_number - a.week_number)) {
      const row = w.isCalibrationWeek ? w.days.find(d => d.day === day)?.exercises.find(e => e.name === name) ?? w.days.flatMap(d => d.exercises).find(e => e.name === name) : opensAt(w, day, name)
      const was = row ? repRange(row.reps) : null
      if (was && was[0] >= PREGNANT_REPS_FROM) opening = lowerOf(opening, was)
      if (was && !planWeekIsLate(profile, planCreatedAt, w.week_number)) break
    }
    return opening
  }
  const todayWeek = weekOn(on(today).week)
  return (name: string, date: string, own?: Exercise): PlanSlotOn | null => {
    const then = on(date), week = weekOn(then.week)
    const slot = own ?? slotOnDate(then.days, date, name)
    if (!slot) return null
    const day = own ? todayName : WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]
    const opens = opensAt(week, day, name), todayOpens = own ? undefined : opensAt(todayWeek, todayName, name)
    const todayRow = todayWeek?.days.find(d => d.day === todayName)?.exercises.find(e => e.name === name)
    const mine = own ? undefined : then.days.find(d => d.day === todayName)?.exercises.find(e => e.name === name)
    return {
      ...(slot.eased_back === true && !own ? { eased: true } : {}), kind: week?.is_deload ? 'deload' : week?.isCalibrationWeek ? 'testing' : 'loading', block: week?.block_number ?? null,
      range: repRange(slot.reps), opening: herOpening(opens ? repRange(opens.reps) : null, week, day, name), sets: slot.sets, perSetKg: slot.per_set_load?.map(x => x.load_kg),
      // Another weekday's slot at other reps: that week's own slot for today's weekday says so, or, where today's was added
      // since, the reps this block opened each at.
      ...(!own && !slot.slot && !!todayRow?.slot ? { oldPlan: true } : {}),
      otherDay: mine ? mine.reps !== slot.reps : !own && !!opens && !!todayOpens && week?.block_number === todayWeek?.block_number && opens.reps !== todayOpens.reps,
    }
  }
}

/**
 * IS THIS DATE OFF THE PLAN FOR THIS LIFT (the simulator's F6, planSessionSets): its plan day does not hold the lift.
 * One reader, for the card and the summary alike (the lead's review of e6b989f, S8: one rule, one input).
 */
function offPlanReader({ today, liveWeekPlan, mesocycle, planCreatedAt }: Pick<CardWeightsInput, 'today' | 'liveWeekPlan' | 'mesocycle' | 'planCreatedAt'>) {
  return (name: string) => (date: string): boolean => {
    const then = planDaysForDate(date, today, liveWeekPlan, mesocycle ?? undefined, planCreatedAt ?? undefined)
    // No plan to read is not evidence that a session was off it: unknown reads as the plan's (the old reading).
    if (!then || then.days.length === 0) return false
    const weekday = WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]
    const day = then.days.find(d => d.day === weekday)
    return !day?.exercises.some(e => e.name === name)
  }
}

/**
 * A BODYWEIGHT LIFT COUNTED IN REPS (4 Dec 2026, bodyweight-progression.ts): no weight on the row, no assistance, no
 * implement that carries load (a band is resistance that can be raised: not this), a rep prescription, not a warm-up
 * move. The card reads his log for these too: before this nothing did, so a chin-up never moved on.
 */
export function isBodyweightRepLift(ex: Exercise): boolean {
  if (ex.suggested_load_kg != null || ex.suggested_added_load_kg != null || ex.suggested_assistance_kg != null) return false
  if (ex.weight_set_by_user || prescribedRepsHigh(ex.reps) == null) return false
  const entry = getExerciseEntry(ex.name)
  if (!entry || entry.mechanics_tier === 'primer' || entry.prescription_type === 'time') return false
  if (isExternallyLoaded(entry) || entry.equipment.some(e => /band/i.test(e))) return false
  return true
}

/** Added load open to him for this lift: the plan's own, or a thing in his kit. Never assumed. */
function addedLoadSourceOf(ex: Exercise, profile: UserProfile | null | undefined, mesocycle: MesocycleWeek[] | null | undefined): AddedLoadSource | null {
  const entry = getExerciseEntry(ex.name)
  const planLoadsIt = !!mesocycle?.some(w => w.days.some(d => d.exercises.some(e => e.name === ex.name && e.suggested_added_load_kg != null)))
  return addedLoadSourceFor({
    acceptsAddedLoad: entry?.accepts_added_load === true,
    beginner: !profile?.training_experience || profile.training_experience === 'beginner',
    pregnant: false,
    planLoadsIt,
    kit: profile ? kitItemsFor(profile) : [],
  })
}

/** The phase a stored week is in, read back from its label (the week stores the label, not the phase). */
function phaseOfWeek(week: MesocycleWeek | undefined): string | null {
  return phaseOfLabel(week?.phase_label)
}

/**
 * ADDED WEIGHT OPEN ON THIS LIFT TODAY (the lead's review, 4 Dec 2026): the gates the plan prices a belt through
 * (addedLoadAllowance: no deload, no testing week, a loading phase, past novice, a belt-sized rep target, 0.35 of body
 * weight), and on top of them: not the first session back, not pregnant, not a rehab drill for a joint he has flagged
 * (a step-up for a knee), no heavier than the implement he says he owns, and a way to hang it that fits the movement.
 * Null when any says no. One function for the card, the set nudge and the effort line, so they cannot disagree.
 */
export function bodyweightAllowanceOf(ex: Exercise, ctx: { profile: UserProfile | null | undefined; mesocycle: MesocycleWeek[] | null | undefined; currentWeek: MesocycleWeek | undefined; layoff: LayoffStatus }): BodyweightAllowance | null {
  const { profile, currentWeek } = ctx
  const entry = getExerciseEntry(ex.name)
  if (!entry || !profile || ctx.layoff.band !== 'none') return null
  // A REHAB MOVE FOR A FLAGGED JOINT carries weight only once the joint has had a block (the 22 Nov step-up ruling;
  // the lead's review, SHOULD 1): never in the first block.
  if (isIndicatedFor(entry, getFlaggedJoints(profile.injuries ?? [])) && (currentWeek?.block_number ?? 1) <= 1) return null
  const phase = phaseOfWeek(currentWeek)
  if (!phase) return null
  const gate = addedLoadAllowance(entry, profile, { repRangeLabel: openingRepsOf(ex, ctx.mesocycle, currentWeek), phase, isDeload: !!currentWeek?.is_deload, isCalibrationWeek: !!currentWeek?.isCalibrationWeek })
  if (!gate) return null
  const source = addedLoadSourceOf(ex, profile, ctx.mesocycle)
  if (!source) return null
  const phrase = hangPhrase(entry, source)
  if (!phrase) return null
  const kit = source === 'dumbbells' ? statedImplementKg(profile, 'dumbbell')
    : source === 'kettlebell' ? statedImplementKg(profile, 'single_implement')
      : source === 'weighted_bag' ? statedImplementKg(profile, 'improvised') : null
  const maxKg = Math.floor(Math.min(gate.maxKg, kit ?? Infinity) / 2.5) * 2.5
  return maxKg >= 2.5 ? { maxKg, phrase } : null
}

/**
 * One bodyweight lift's card answer (bodyweight-progression.ts), from his last COMPARABLE session: a deload, testing
 * week or first session back reads nothing (the plan's own week stands, bodyweight, its own sets), and a last session
 * from a deload, a testing week or a different rep range is no history (the loaded path's lastWasDeload rule).
 */
const PULL_TWIN: Readonly<Record<string, string>> = { 'Pull-Ups': 'Chin-Ups', 'Chin-Ups': 'Pull-Ups' }
async function bodyweightCard(
  lastSessionSets: (exerciseId: string, before: string) => Promise<ExerciseSetLog[]>,
  { profileId, ex, today, profile, mesocycle, currentWeek, layoff, liveWeekPlan, planCreatedAt }: { profileId: string; ex: Exercise; today: string; profile: UserProfile | null | undefined; mesocycle: MesocycleWeek[] | null | undefined; currentWeek: MesocycleWeek | undefined; layoff: LayoffStatus; liveWeekPlan: CardWeightsInput['liveWeekPlan']; planCreatedAt: CardWeightsInput['planCreatedAt'] },
) {
  const printed = repRange(ex.reps)
  if (!printed || currentWeek?.is_deload || currentWeek?.isCalibrationWeek) return [ex.name, null, 'bodyweight'] as const
  // HELD TO THE RANGE ITS BLOCK OPENED AT, as a loaded lift is (22 Dec 2026): "every set at 9 moves you on" was followed, on
  // nines, by "every set at 10", because the plan's week had climbed. The row, the reading and the promise use one range.
  const written = repRange(openingRepsOf(ex, mesocycle, currentWeek)) ?? printed
  const id = ex.id ?? getExerciseId(ex.name)
  // (A PULL-UP AND A CHIN-UP ARE ONE STRENGTH: where the plan prints added weight, whichever he did last speaks. A block of chin-ups, and his pull-ups had opened at the plan's +10 kg.)
  const own = await lastSessionSets(id, today), twin = ex.suggested_added_load_kg != null ? PULL_TWIN[ex.name] : undefined
  const other = twin ? await lastSessionSets(getExerciseId(twin), today) : []
  const byTwin = other.length > 0 && (own[0]?.date ?? '') < (other[0].date ?? ''), last = byTwin ? other : own, readId = byTwin ? getExerciseId(twin!) : id, readName = byTwin ? twin! : ex.name
  if (last.length === 0) return [ex.name, null, 'bodyweight'] as const
  const lastDate = last[0]?.date ?? null
  if (liftLayoff(layoff, await mainSlotLastDate(lastSessionSets, readName, lastDate, today), today).band !== 'none') return [ex.name, null, 'bodyweight'] as const
  // WHICH SESSIONS SPEAK FOR TODAY: one in this block is read against today's range ('same'; inside a block the plan
  // moves the range up a rep a week, 13-15, 14-16, 15-17, so the ramp is never counted twice); a deload or testing
  // week is read past ('paused'); a previous block is no history for the reps ('older': its range was reset on
  // purpose), but a belt he built there is carried (the lead's review, SHOULD 3).
  const kindOf = (date: string | null): 'same' | 'paused' | 'older' => {
    if (!date) return 'older'
    const then = planDaysForDate(date, today, liveWeekPlan, mesocycle ?? undefined, planCreatedAt ?? undefined)
    const thenWeek = then?.week != null ? mesocycle?.find(w => w.week_number === then.week) : undefined
    // (Where the plan prints added weight, his testing week and the block before are what earn it: only a deload is read past.)
    if (ex.suggested_added_load_kg != null) return thenWeek?.is_deload ? 'paused' : 'same'
    if (thenWeek?.is_deload || thenWeek?.isCalibrationWeek) return 'paused'
    return thenWeek?.block_number == null || currentWeek?.block_number == null || thenWeek.block_number === currentWeek.block_number ? 'same' : 'older'
  }
  const setsPrescribedOn = (date: string | null): number | null => {
    if (!date) return null
    const then = planDaysForDate(date, today, liveWeekPlan, mesocycle ?? undefined, planCreatedAt ?? undefined)
    return then?.days.flatMap(d => d.exercises).find(e => e.name === readName)?.sets ?? null
  }
  // A RANGE STARTS WHERE HE IS (2 Jan 2027, the coach's page): 5, 4, 4 on a 9 is 4 to 8 until every set is back in the written one. The app has no strength for a body-weight move until
  // he has done it, and its guess stood for the whole plan. (Read off his last ordinary session or the testing week, never a deload.)
  let fit = last
  for (let i = 0; i < 3 && fit.length > 0 && mesocycle?.find(w => w.week_number === planDaysForDate(fit[0].date, today, liveWeekPlan, mesocycle ?? undefined, planCreatedAt ?? undefined)?.week)?.is_deload; i++) fit = await lastSessionSets(readId, fit[0].date).catch(() => [])
  const least = fit.some(r => (r.added_load_kg ?? 0) > 0) ? Infinity : Math.min(...fit.slice(0, ex.sets).map(r => Number(r.reps_completed)))
  const range: [number, number] = least < written[0] ? FITS.find(r => r[0] <= least && r[0] < written[0]) ?? FITS[FITS.length - 1] : written
  const session = (rows: typeof last): BodyweightSession | null => rows.length === 0 ? null : {
    sets: [...rows].sort((a, b) => a.set_number - b.set_number)
      .map(r => ({ reps: Number(r.reps_completed), addedKg: r.added_load_kg ?? null }))
      // A set logged at 0 is a set he could not do (F9): kept, and read as under the range. Only an impossible count goes.
      .filter(r => r.reps >= 0 && r.reps <= 3 * range[1]),
    effort: sessionEffort(rows),
  }
  let rows = last
  let kind = kindOf(lastDate)
  for (let i = 0; i < 6 && kind === 'paused' && rows.length > 0; i++) {
    rows = await lastSessionSets(readId, rows[0].date).catch(() => [])
    kind = rows.length > 0 ? kindOf(rows[0].date) : 'older'
  }
  const beltIn = (r: typeof last) => { const kg = r.map(x => x.added_load_kg ?? 0).filter(v => v > 0); return kg.length ? Math.max(...kg) : null }
  // OUTGROWN BEFORE THE BLOCK CHANGED (his Chin-Ups report, 11 Dec 2026, via the lead): 10 reps on every set of a 6-8 is
  // evidence whatever block it was in. A previous block's session speaks for today when every set reached TODAY's top,
  // so the next step is a belt or more reps, never the same range at bodyweight again. Anything less from an older
  // block still reads as no history (its range was reset on purpose).
  const older = kind === 'older' && rows.length > 0 ? session(rows) : null
  const outgrew = !!older && older.sets.length > 0 && older.sets.every(x => x.reps >= range[1])
  const lastSession = kind === 'same' ? session(rows) : outgrew ? older : null
  const beforeRows = kind === 'same' && rows[0]?.date ? await lastSessionSets(readId, rows[0].date).catch(() => []) : []
  const entry = getExerciseEntry(ex.name)
  // The rule itself loads on demand, off the first paint (the lead's re-review).
  const { bodyweightNextStep } = await import('./bodyweight-next-step')
  const step = bodyweightNextStep({
    last: lastSession,
    before: beforeRows.length > 0 && kindOf(beforeRows[0].date) === 'same' ? session(beforeRows) : null,
    // THAT SESSION'S OWN PRESCRIPTION (the lead's review of e6b989f, S4): a shortened or "Shortest version" day of 2 of 2
    // is not "2 of 4 came in under". The smaller of today's sets and the plan's sets that day, as F2 reads a deload.
    prescribedSets: Math.min(ex.sets, setsPrescribedOn(rows[0]?.date ?? null) ?? ex.sets),
    repLow: range[0],
    repHigh: range[1],
    allowance: range === written ? bodyweightAllowanceOf(ex, { profile, mesocycle, currentWeek, layoff }) : null,
    // A health list not read is not known (pregnancy lives there): no added weight offered (fails safe, 18 Dec 2026).
    pregnant: isPregnant(profile) || !healthConditionsKnown(profile),
    holdForPregnancy: lateInPregnancy(profile, today), strict: catchUpBarred(ex.name, lifterContextOf(profile) ?? {}),
    // 20 only where the lift's resistance can be raised (his 18 Nov ruling); bodyweight alone is not capped BELOW the
    // plan's own top. ...BUT THE CHASE PAST THE TOP STOPS AT 20 (11 Dec 2026, Builder B4, CSCS): once a ticked set logs
    // the top of the range and "one more rep" widens the row to its target, a lifter who only ticks climbed a rep a
    // session for ever (sim:users B2: a reverse crunch chased to 27, 1,568 of 2,932 people). Past 20 reps more reps is
    // endurance, not the strength or size the plan is for: hold at 20 (or the plan's own top where it prints more).
    repCeiling: entry?.accepts_added_load ? BODYWEIGHT_REP_CEILING : Math.max(BODYWEIGHT_REP_CEILING, range[1]),
    planAddedKg: ex.suggested_added_load_kg ?? null,
    carriedBeltKg: kind === 'older' && rows.length > 0 ? beltIn(rows) : null,
  })
  if (!step) return [ex.name, range === written ? null : { kind: 'hold' as const, note: `${least} was your lowest set last time, so ${range[0]}-${range[1]} today. ${written[0]} on every set and it is ${written[0]}-${written[1]} again.`, row: range }, 'bodyweight'] as const
  const done = lastSession?.sets.slice(0, Math.max(1, Math.min(ex.sets, setsPrescribedOn(rows[0]?.date ?? null) ?? ex.sets))) ?? []
  const holding = step.kind === 'hold' && done.length > 0 && (lastSession!.effort === 'hard' || done.some(x => x.reps < range[0])) && (step.rowAddedKg ?? 0) >= Math.max(0, ...done.map(x => x.addedKg ?? 0))
  const row = step.kind === 'add_rep' && (step.targetReps ?? 0) > range[1] ? repsFirstRow(range, Math.max(step.targetReps!, range[1] + 2), range[1]) : range
  return [ex.name, { ...step, holding, ...(row[0] !== printed[0] || row[1] !== printed[1] ? { row } : {}) }, 'bodyweight'] as const
}

/** The ranges a body-weight move comes down to, by the lowest set he got. */
const FITS: readonly [number, number][] = [[6, 10], [4, 8], [3, 6]]

/** The reps label a lift's block opened at, on today's day of it: its first loading week that holds the lift. The lower of
 *  that and today's own. One reader for the bodyweight card and the belt's gate, so a belt open at 8-10 stays open. */
function openingRepsOf(ex: Exercise, mesocycle: MesocycleWeek[] | null | undefined, currentWeek: MesocycleWeek | undefined): string {
  if (!currentWeek || currentWeek.is_deload || currentWeek.isCalibrationWeek) return ex.reps
  const day = (currentWeek.days ?? []).find(d => d.exercises.some(e => e.name === ex.name && e.reps === ex.reps))?.day
  const loading = (mesocycle ?? []).filter(w => w.block_number === currentWeek.block_number && !w.is_deload && !w.isCalibrationWeek).sort((a, b) => a.week_number - b.week_number)
  const held = (d: WorkoutDay) => d.exercises.find(e => e.name === ex.name)
  const opens = loading.flatMap(w => w.days.filter(d => d.day === day).map(held)).find(e => e != null) ?? loading.flatMap(w => w.days.map(held)).find(e => e != null)
  const own = repRange(ex.reps), at = opens ? repRange(opens.reps) : null
  return own && at && at[0] < own[0] ? opens!.reps : ex.reps
}

/**
 * A NEVER-LOGGED LIFT'S CARD WEIGHT FROM A RELATED LIFT: the rules live with the pricing (related-lift-price.ts
 * relatedCardWeight), loaded on demand so they stay off the first paint. A chunk that cannot load (no signal) is SLOW too: no
 * price came. Nothing else is caught.
 */
const SLOW = 'slow'
async function relatedCardWeight<F>(reads: CardWeightsReads, args: RelatedCardArgs, orElse?: () => Promise<F | null>): Promise<RelatedCardWeight | F | typeof SLOW | null> {
  // A BUDGET, NOT A WAIT (30 Nov 2026, found by verify:moved-edit): every coach offer and today's card wait on this
  // function, and a slow read here held a coach offer back by seconds. Past the budget the lift opens light (the caller),
  // and nothing else on the card waits longer than it did before.
  let timer: ReturnType<typeof setTimeout> | undefined
  const budget = new Promise<typeof SLOW>(resolve => { timer = setTimeout(() => resolve(SLOW), RELATED_PRICE_BUDGET_MS) })
  const work = (async () => {
    let mod: typeof import('./related-lift-price')
    try { mod = await import('./related-lift-price') } catch { return SLOW }
    const r = await mod.relatedCardWeight(reads, args)
    // His related log is held back today (a deload, a break): the printed number stands, never a first-session card.
    if (r && 'held' in r) return null
    return r ?? (orElse ? await orElse() : null)
  })()
  try { return await Promise.race([work, budget]) } finally { clearTimeout(timer) }
}
/** How long today's card waits for a related or a first price before it opens the lift light. */
export const RELATED_PRICE_BUDGET_MS = 1500

/**
 * AN ADDED LOAD HE TOOK TODAY on a bodyweight lift: kept for that date on the phone (TodayPanel writes it on his tap).
 * Read here too so the coach's rows carry the same offers the card's rows do.
 */
export const addedOfferKey = (profileId: string, date: string) => `fitplan_added_offer_${profileId}_${date}`
/** The step he picked today for a lift the card asked about (easyAsk), kept on this phone for this date only. */
export const easyStepKey = (profileId: string, date: string) => `fitplan_easy_step_${profileId}_${date}`

/**
 * TODAY'S WEIGHTS WITH HIS ANSWERS IN (his playbook, 19 Dec 2026): a lift the card asked about takes the step he picked,
 * only while the card still asks and only one of its two answers (an answer from another day's question, or for a weight
 * the card no longer offers, is not his answer to today's).
 */
export function withEasySteps(loads: Record<string, number>, notes: Record<string, CardNote>, picked: Record<string, number>): Record<string, number> {
  let out = loads
  for (const [name, kg] of Object.entries(picked)) {
    if (pickedEasyStep(notes[name]?.easyAsk, kg) == null || loads[name] === kg) continue
    if (out === loads) out = { ...loads }
    out[name] = kg
  }
  return out
}
/** The steps he picked today on the card's "That looked easy" question, as kept on this phone (TodayPanel writes them). */
export function readEasySteps(profileId: string | null | undefined, date: string): Record<string, number> {
  if (!profileId) return {}
  try {
    const v = JSON.parse(localStorage.getItem(easyStepKey(profileId, date)) ?? '{}')
    return v && typeof v === 'object' ? v as Record<string, number> : {}
  } catch { return {} }
}
export function readTakenOffers(profileId: string | null | undefined, date: string): Record<string, number> {
  if (!profileId) return {}
  try {
    const v = JSON.parse(localStorage.getItem(addedOfferKey(profileId, date)) ?? '{}')
    return v && typeof v === 'object' ? v as Record<string, number> : {}
  } catch { return {} }
}

/** How long a coach turn waits for today's card weights before telling the coach they were not read: the card's own
 * related-price budget and a second for its reads. */
const CHAT_CARD_WEIGHTS_BUDGET_MS = RELATED_PRICE_BUDGET_MS + 1000

/**
 * TODAY'S ROWS, AS THE CARD SHOWS THEM, for the coach (the lead's review of a4c98a7, S1): the same two calls the card
 * makes (todaysCardWeights, then liveRowExercise with the offers he took), each turn. Null when they are not read within
 * the budget or the read fails: the coach is then given no planned weight at all.
 */
export async function todaysCardRows(
  input: CardWeightsInput,
  /** `known`: whether the break and ease-off reads behind `layoff` and `profile` landed (item 2); absent is not known. */
  opts: { budgetMs?: number; reads?: CardWeightsReads; known?: { layoff: boolean; adaptations: boolean } } = {},
): Promise<Exercise[] | null> {
  const workout = input.workout
  if (!workout || !input.profileId) return null
  const taken = readTakenOffers(input.profileId, input.today)
  // THE STEP HE PICKED on the card's question is today's weight for the coach too (the lead's re-review N2): the card's
  // own rule, withEasySteps, so the coach quotes the weight he chose, never the one shown before he answered.
  const easy = readEasySteps(input.profileId, input.today)
  const work = todaysCardWeights(input, opts.reads ?? REAL_READS)
    .then(w => workout.exercises.map(ex => liveRowExercise(ex, { progressedLoads: withEasySteps(w.loads, w.notes, easy), progressedAddedLoads: { ...w.added, ...taken }, layoff: input.layoff, profile: input.profile ?? undefined, notes: w.notes,
      ramp: rampTodayOf(w.rampEased, !!opts.known?.layoff, input.profile, !!opts.known?.adaptations) }).rowEx))
    .catch(() => null)
  let timer: ReturnType<typeof setTimeout> | undefined
  const budget = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), opts.budgetMs ?? CHAT_CARD_WEIGHTS_BUDGET_MS) })
  try { return await Promise.race([work, budget]) } finally { clearTimeout(timer) }
}

/**
 * TODAY'S ROW OF ONE EXERCISE — the plan's slot with today's progressed or
 * eased weight put in. One function, read by the list and by the coach line,
 * so the line can never name a weight the card does not show.
 */
export function liveRowExercise(
  ex: Exercise,
  { progressedLoads, progressedAddedLoads, layoff, profile, notes, ramp }: {
    progressedLoads: Record<string, number>; progressedAddedLoads: Record<string, number>; layoff: LayoffStatus; profile?: UserProfile; notes?: Record<string, CardNote>
    /** What is known of today's ramps (ramp-today.ts rampTodayOf, items 1-2). Absent: NOT KNOWN, a ramp stands down. */
    ramp?: RampToday
  },
): { rowEx: Exercise; printedEasedFrom: number | null; progressedLoad: number | undefined } {
  ex = comeBackRow(withRampStoodDown(ex, ramp, profile), layoff, profile?.age)
  // The progressed added weight REPLACES the plan's figure on the row, so a
  // trainee who hit their reps last week actually sees +17.5kg rather than
  // the plan's +15kg with a note about it. Substituted here, on a copy,
  // rather than mutating the plan — the peek and program-browse surfaces
  // deliberately show plan-derived numbers only (except the program's TODAY row, which reads this same function since
  // 3 Dec 2026, useTodaysCardRows, so the two cannot disagree).
  // AFTER A BREAK, A LIFT WITH NO HISTORY IS EASED TOO. Its number is the plan's
  // printed one, and the plan's weekly ramp kept climbing while the person did not.
  const easePrinted = easesWeights(layoff)
  const progressedAdded = progressedAddedLoads[ex.name]
    ?? (easePrinted && ex.suggested_added_load_kg != null ? easeAddedKg(ex.suggested_added_load_kg, layoff) : undefined)
  // ...AND ON A BODYWEIGHT LIFT THAT TAKES ONE (4 Dec 2026): the plan printed none, and either he took today's offer or
  // last session carried a belt (bodyweight-progression.ts). The row carries it, so the chip and the box agree.
  const takesAdded = ex.suggested_added_load_kg != null || getExerciseEntry(ex.name)?.accepts_added_load === true
  // 0 IS "NO BELT TODAY" (the lead's review of e6b989f, S7): a printed belt is taken off the row (pregnant, a shut week,
  // a failed session), never shown as "+0".
  const withAdded = progressedAdded != null && takesAdded
    ? (progressedAdded > 0 ? { ...ex, suggested_added_load_kg: progressedAdded } : { ...ex, suggested_added_load_kg: undefined })
    : ex
  // AND THE ORDINARY WEIGHT, for the same reason and on the same copy. The
  // chip above already said "from your last session" and the note below
  // already said "Held at 35kg" — the figure between them was still the
  // plan's. withWorkingLoadKg moves all three views of it together and
  // scales the ramp rather than flattening it; see its own note.
  const printedEasedFrom = progressedLoads[ex.name] == null && easePrinted && !ex.weight_set_by_user && ex.suggested_load_kg != null
    ? ex.suggested_load_kg : null
  const progressedLoad = progressedLoads[ex.name]
    ?? (printedEasedFrom != null ? easeWeightKg(printedEasedFrom, layoff, getExerciseEntry(ex.name)) : undefined)
  const priced = progressedLoad != null
    ? withWorkingLoadKg(withAdded, progressedLoad, profile)
    : withAdded
  // A FIND-YOUR-WEIGHT ROW DOES NOT CLIMB (22 Dec 2026): set 1 IS the weight the card names, and each later box waits for
  // how it felt. In a strength week the whole climbing set was scaled to it, so the card said "start at 85" and set 1's box
  // held 70, which the tick logged.
  const loaded = notes?.[ex.name]?.findWeight && priced.per_set_load && priced.suggested_load_kg != null && priced.suggested_load
    ? { ...priced, per_set_load: priced.per_set_load.map(s => ({ ...s, load_kg: priced.suggested_load_kg!, display: priced.suggested_load! })) }
    : priced
  // WHERE A RELATED LIFT PRICED IT (30 Nov 2026): said on the row itself, so every reader of today's row (the card,
  // the coach) can name the lift the number came from. Render-time only; never written to the plan.
  const relatedFrom = notes?.[ex.name]?.related
  const said = notes?.[ex.name]
  const rowEx = said?.held ? { ...loaded, load_guidance: said.note } : relatedFrom && progressedLoad != null && printedEasedFrom == null
    ? { ...loaded, load_source: 'related_lift' as const, load_source_from: relatedFrom }
    : loaded
  const assistKg = notes?.[ex.name]?.assistKg
  const row = notes?.[ex.name]?.repsRow
  if (assistKg != null) {
    const helped = { ...rowEx, suggested_assistance_kg: assistKg, assistance_ready_to_graduate: assistKg === 0 }
    return { rowEx: row ? withRepsRow(helped, row) : helped, printedEasedFrom, progressedLoad }
  }
  return { rowEx: row ? withRepsRow(rowEx, row) : withRepsTarget(rowEx, notes?.[ex.name]?.repsTarget), printedEasedFrom, progressedLoad }
}

/**
 * THE CALIBRATION RAMP STANDS DOWN ON THE DAY WHEN AN EXCLUSION HOLDS TODAY THAT GENERATION COULD NOT SEE (calibration-
 * ramp.ts, the lead's hard list): the first session back after a break or after THIS lift's own gap (item 1), a read
 * of either not landed (item 2), a joint flagged since (a temporary ease-off is
 * laid over the profile the card is given), pregnancy ticked since (any stage), a beginner or a level not known, or a profile not read.
 * The row goes back to the testing week as it was: the usual build-up, the find-your-weight cue, and on the plan's first
 * ramp the testing week's discount on the weight. A known lift is generation's (it skips the testing week).
 */
export function withRampStoodDown(ex: Exercise, ramp: RampToday | null | undefined, profile: UserProfile | undefined): Exercise {
  if (!ex.calibration_ramp) return ex
  const entry = getExerciseEntry(ex.name)
  // ONE ANSWER (ramp-today.ts, H2/M1): the Finish anchor and the block-start offer ask the same question of the same facts.
  // Not known (no facts, a read not landed, a slot the card did not answer for) stands down (items 1-2).
  if (ramp && rampHoldsToday(ex, { isDeload: false, ...ramp })) return ex
  // The level read safely (the lead's third review): a level not known builds up as a beginner, never an unknown key.
  const experience: TrainingExperience = knownTrainingLevel(profile?.training_experience) ?? 'beginner'
  const sets = rampSchemeFor(ex.reps, experience, false).map((r, k) => ({ set_number: k + 1, load_percent: r.load_percent, reps: r.reps, note: `${r.load_percent}% of today's working weight` }))
  const plain: Exercise = { ...ex, calibration_ramp: undefined, ramp_up: ex.ramp_up && sets.length ? { ...ex.ramp_up, sets } : undefined }
  if (ex.calibration_ramp !== 'first' || ex.suggested_load_kg == null || !entry) return plain
  // SINCE 21 DEC 2026 (Builder D1) THE FIRST RAMP IS PRINTED AT THE TESTING WEEK'S OWN DISCOUNT, so standing down keeps
  // the printed weight for a person whose level reads the same now. NOT KNOWN KEEPS NO ESTIMATE (the lead's review of
  // 3d32785, H3): a profile not read, or a level the app does not know, comes down from the most generous factor a full
  // ramp is ever printed at to the SMALLEST, never left at the printed number.
  const factor = standDownFactor(profile)
  return factor >= 1 ? plain : withWorkingLoadKg(plain, roundToPlate(ex.suggested_load_kg * factor, loadingMode(entry)), profile)
}

/** What a stood-down first ramp's printed weight is multiplied by: his testing-week factor today (testingWeekFactor, the
 *  one generation prices with) over the most generous factor a full ramp is ever printed at, never more than 1. So an
 *  intermediate or advanced lifter keeps the printed weight, and anything that reads lower today (a level not known, a
 *  profile not read, from 60, a novice) comes down to its own factor's share: the conservative side, never above what was
 *  printed (H3, M6). */
function standDownFactor(profile: UserProfile | undefined): number {
  // testingWeekFactor reads a level not known as the smallest factor itself (item 5): one rule, never a second copy.
  const now = profile ? testingWeekFactor(profile) : SMALLEST_TESTING_WEEK_FACTOR
  return Math.min(1, now / LARGEST_TESTING_WEEK_FACTOR)
}

/**
 * MORE REPS ON THE ROW (11 Dec 2026): a bodyweight lift's range reaches the target the card's line names ("8-12" where the
 * plan says 8-10), so the box, a tick and the coach read one number. The plan itself is not touched; a range already
 * reaching it, or no range, is left alone.
 */
export function withRepsTarget<T extends Exercise>(ex: T, repsTarget: number | undefined): T {
  if (repsTarget == null) return ex
  const range = /^(\d+)\s*-\s*(\d+)$/.exec(ex.reps ?? '')
  return range && repsTarget > Number(range[2]) ? { ...ex, reps: `${range[1]}-${repsTarget}` } : ex
}

/** THE CARD'S OWN RANGE ON THE ROW (reps-first.ts: a small load's climb to its number, or his kit's heaviest). */
function withRepsRow<T extends Exercise>(ex: T, [low, high]: [number, number]): T {
  return repRange(ex.reps) ? { ...ex, reps: low === high ? String(low) : `${low}-${high}` } : ex
}
