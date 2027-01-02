// ---------------------------------------------------------------------------
// THE WEEKS AHEAD FOLLOW HIS LOG, ON THEIR OWN (his ruling 17 Dec 2026, "Update automatically", over "Offer it first";
// docs/plans/weekly-progression.md step 2). It REPLACES his 10 Oct "Offer it" for the block-start carry: the offer
// (beat-target-offer.ts checkForBeatTargetOffer) is retired; its writer, patchBlockFromLiftedKg, is the one place a
// logged weight is written into the printed plan, and this calls it.
//
// After a logged session, each lift's weeks AHEAD are re-forecast from what he lifted, through the same step and cap
// functions generation prints with (CSCS, the builder's, the basis in BACKLOG):
//   - the source is his most recent loading session of the lift in this block (testing and deload weeks read past);
//     in a block's first week with nothing logged on it yet, the last block's (the old block-start carry);
//   - that session's best set, as a max, is said in each week's own reps (carriedForRepRange: down to the TOP of the
//     range, so the bottom still leaves a rep or two): the first week ahead stands there, each later loading week one
//     printed weekly step more (printedWeeklyStepKg), never past printedClimbCapKg over the log's own figure for that week
//     (the backstop share for a lifter who may climb freely; the log itself for one who may not: printedCeilingHolds);
//   - a deload keeps its fraction of the block's last loading week, the kit ceilings and every clamp apply
//     (patchBlockFromLiftedKg, through prescribeLoad);
//   - THE NEXT BLOCK THAT HOLDS THE LIFT FOLLOWS TOO (22 Dec 2026), by generation's own rule (carriedBlockMaxKg) and caps.
// IT RAISES A WEEK, AND BRINGS ONE DOWN IN THREE CASES ONLY (22 Dec 2026). Every row it writes keeps the plan's own number
// (types.ts forecast_base), so nothing is lost either way:
//   - the log it was worked out from was edited or deleted: the row goes back to the plan's own number and is worked out
//     again, never under it;
//   - the card is HOLDING the lift (its own reading, below): the weeks ahead stand where the card stands, and climb back as soon
//     as a session earns it;
//   - HE IS STILL FINDING THE WEIGHT (1 Jan 2027, the lead's ruling): one or two loading sessions of the lift in this plan, and weeks far
//     above what either showed. 47.5 kg on a first pulldown, and the week view went on saying 72.5: a guess nobody has met. Every week ahead
//     then stands where his sets put it. From the third session on, a log that is merely lighter than the plan, done in full, lowers nothing.
// NEVER TOUCHES A TRAINED OR RUNNING DAY: only weeks AFTER the current plan week are re-priced. Never: from 28 weeks
// pregnant or pregnant with no due date (the weights hold), a week he set himself, a bodyweight lift; a lift block-review
// held (block_hold_note) only once a session of this block has moved it.
// Pure (history handed in): the app's sweep reads the log, saves and says one line with an Undo (App, ReforecastLine).
// ---------------------------------------------------------------------------

import { BLUEPRINTS_IN_BUILD } from './plan-source'
import { rebuildLoadForExercise } from './late-pregnancy-hold'
import type { MesocycleWeek, UserProfile, ExerciseSetLog, Exercise } from './types'
import type { ExerciseHistorySession } from './exercise-history'
import { getExerciseEntry, getExerciseId } from './exercise-db'
import { isExternallyLoaded, categorize, capToPlateKg, loadingMode, statedClimbKg, getLoadIncrementKg, loadUnitWords, impliedMaxKg, weightForMaxKg, printedClimbCapKg, printedWeeklyStepKg, smallLoadStepShare, DELOAD_LOAD_FRACTION } from './load-prescription'
import { carriedForRepRange, patchBlockFromLiftedKg, writeForecastKg, type ForecastSource } from './beat-target-offer'
import { carriedBlockMaxKg, loadSetByAnotherRoad } from './exercise-plan'
import { MAIN_LIFT_VARIATIONS } from './main-lift-variation'
import { getWeekDateRange, onLoadingWeeks } from './block-review'
import { printedCeilingHolds, lifterContextOf } from './lifter-context'
import { isPregnant, lateInPregnancy, hasHealthCondition, healthConditionsKnown } from './health-conditions'
import { readTestedSets, type TestedSets } from './calibration-ramp'
import { sessionRaiseCeilingKg } from './outgrown'
import { getDoubleProgressionRecommendation, isSmallLoad, progressionShape, readSessionOn, resumeAfterDeloadFor } from './progression-engine'
import { backsInLog, beforeDeloadOf, cardCtxReader, type CardWeightsReads } from './todays-card-weights'
import { readAsOrdinary } from './eased-log'
import { addDays } from './session-move'
import { setDumbbellRack } from './dumbbell-rack'
import { layoffStatus } from './layoff'
import { dayAlreadyLightened, weekAlreadyEased } from './smart-blocks-apply'
import { holdLatePregnancyWeeks } from './late-pregnancy-hold'

/** One lift's weeks ahead that moved: its next week's number before and after (the line names these). */
export interface ReforecastMove { name: string; weekNumber: number; fromKg: number; toKg: number }

export interface ReforecastPlan {
  next: MesocycleWeek[]
  moves: ReforecastMove[]
  /** Every week the forecast wrote (to save, and to put back on Undo). */
  changedWeeks: number[]
  /** The logged session each moved lift was read from ("name|sessionId"): an Undo is remembered against these (item 6). */
  sources: string[]
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** The plan week a date falls in, or null. */
function weekOfDate(mesocycle: readonly MesocycleWeek[], planCreatedAt: string, date: string): MesocycleWeek | null {
  for (const w of mesocycle) { const r = getWeekDateRange(planCreatedAt, w.week_number); if (date >= r.start && date < r.end) return w }
  return null
}

/** The loading sessions of a lift, by date (testing and deload weeks read past). */
function loadingSessions(sessions: readonly ExerciseHistorySession[], mesocycle: readonly MesocycleWeek[], planCreatedAt: string, throughDate: string): ExerciseHistorySession[] {
  const blocks = [...new Set(mesocycle.map(w => w.block_number).filter((b): b is number => b != null))]
  return blocks.flatMap(b => onLoadingWeeks(sessions, mesocycle, planCreatedAt, b)).filter(s => s.date <= throughDate && s.sets.length > 0)
}

/** A session's logged sets in the one reader's shape (readTestedSets). Warm-ups and drops never reach the history read. */
function setsOfSession(s: ExerciseHistorySession): ExerciseSetLog[] {
  return s.sets.map(r => ({
    user_id: '', date: s.date, exercise_name: '', set_number: r.setNumber, weight_kg: r.weightKg, reps_completed: r.repsCompleted,
    is_bodyweight: r.isBodyweight, rpe: r.rpe, is_warmup: false, drop_index: 0,
  } as ExerciseSetLog))
}

/**
 * HIS SESSIONS IN THE STORE'S SHAPE, newest first, for the card's own function (WorkingSetContext.readSets): the last
 * session before a date, a day's sets together, as set-log-store.ts hands them to the card.
 */
function readerOf(sessions: readonly ExerciseHistorySession[], read: (sets: ExerciseSetLog[]) => ExerciseSetLog[]): (before: string) => Promise<ExerciseSetLog[]> {
  const byDate = new Map<string, ExerciseSetLog[]>()
  for (const s of sessions) byDate.set(s.date, [...(byDate.get(s.date) ?? []), ...read(setsOfSession(s))])
  const dates = [...byDate.keys()].sort().reverse()
  return async before => { const d = dates.find(x => x < before); return d ? [...byDate.get(d)!].sort((a, b) => a.set_number - b.set_number) : [] }
}

/** The histories in hand as the card's reads, so a first session back is worked out here as the card worked it out (back-sessions.ts). */
function readsOf(mesocycle: readonly MesocycleWeek[], historyFor: (name: string) => readonly ExerciseHistorySession[], rows?: readonly ExerciseSetLog[] | null): CardWeightsReads {
  const names = new Map(mesocycle.flatMap(w => w.days.flatMap(d => d.exercises.map(e => [getExerciseId(e.name), e.name] as const))))
  const named = (id: string) => (sets: ExerciseSetLog[]) => sets.map(s => ({ ...s, exercise_id: id, exercise_name: names.get(id)! }))
  const reader = (id: string) => (names.has(id) ? readerOf(historyFor(names.get(id)!), named(id)) : async () => [])
  const every = rows ? [...rows] : [...names].flatMap(([id, name]) => historyFor(name).flatMap(s => named(id)(setsOfSession(s))))
  return {
    lastSessionSets: async (_u, id, before) => reader(id)(before), sessionReader: (_u, id) => reader(id), trainingRows: async () => every,
    recommendation: (u, name, date, high, ctx = {}) => getDoubleProgressionRecommendation(u, name, date, high, { ...ctx, readSets: ctx.readSets ?? reader(getExerciseId(name)) }),
  }
}

/** Is he back from a break: his last session of the lift of ANY kind before today (a deload week's included: training
 *  through a deload is no break) a layoff band away. Then the log raises and holds nothing; the card eases him in. */
function awayFromIt(sessions: readonly ExerciseHistorySession[], today: string): boolean {
  const last = sessions.filter(s => s.date < today).reduce<string | null>((m, s) => (m == null || s.date > m ? s.date : m), null)
  return last != null && layoffStatus(last, today).band !== 'none'
}

/** Loading sessions of a lift in this plan that make it a known one: its two-for-two (the rule a rise is earned by) has been read, and once more. */
const ESTABLISHED_SESSIONS = 3
/** A week is far above his sets past this share of what they support: more than one session's move may ever bring (perSessionCap's most). */
const FAR_ABOVE = 1.1

/** The lift's row on a date's own plan day, else null (his own workout). */
function rowOnDay(mesocycle: readonly MesocycleWeek[], planCreatedAt: string, date: string, name: string): Exercise | null {
  return weekOfDate(mesocycle, planCreatedAt, date)?.days.find(d => d.day === weekdayOf(date))?.exercises.find(e => e.name === name && e.reps) ?? null
}
const weekdayOf = (date: string) => WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]

/** A rep range ("6-8", "10") as [low, high], or null. */
const rangeOf = (label: string | undefined | null): [number, number] | null => {
  const n = (label ?? '').match(/\d+/g)?.map(Number).filter(x => x > 0) ?? []
  return n.length ? [Math.min(...n), Math.max(...n)] : null
}

/**
 * WHAT THE LOG SUPPORTS AT A WEEK'S REPS (item 1; the testing week's reader, readTestedSets, so one log never gives two
 * answers): impossible and confirmed-outlier reps are out; typed sets are said in the week's reps through Epley (with the
 * reserve his answer gave); an UNTYPED TICK supports its own weight and is never extrapolated (said in more reps it comes
 * down, in fewer it never goes past the tick). The reader's cap (1.1x the heaviest lifted, 1.2x answered with nothing
 * Hard) is the planner's, applied once beside one session's move.
 */
function logSupportsKg(t: TestedSets, sessionTop: number | null, weekReps: string | undefined): number | null {
  let best: number | null = null
  if (t.e1rmKg != null) best = carriedForRepRange(t.e1rmKg, weekReps)
  if (t.tickKg > 0 && sessionTop != null) {
    const viaTick = carriedForRepRange(t.tickKg * (1 + sessionTop / 30), weekReps)
    if (viaTick != null) best = Math.max(best ?? 0, Math.min(t.tickKg, viaTick))
  }
  // (The reader's cap, 1.1x / 1.2x the heaviest, is applied ONCE, by the planner beside one session's move: measured
  // 19 Dec 2026, a second copy here changed no week.)
  return best
}

/** A session's sets as one string, so a set edited, added or taken off since is seen (types.ts forecast_base.read). */
const readOf = (s: ExerciseHistorySession): string => s.sets.map(r => `${r.setNumber}:${r.weightKg}x${r.repsCompleted}${r.rpe != null ? `@${r.rpe}` : ''}`).join(',')

/** Fewer sets than this in hand is his whole history of the lift (the sweep asks for 60). */
const WHOLE_HISTORY_SETS = 40
/** IS THE SESSION A FORECAST CAME FROM NO LONGER WHAT IT WAS: its sets edited, or the session deleted. A session the read
 *  does not reach back to is not known to be gone. */
function logChangedSince(base: ForecastSource, all: readonly ExerciseHistorySession[]): boolean {
  const now = all.find(s => s.sessionId === base.session)
  if (now) return readOf(now) !== base.read
  return all.some(s => s.date <= base.date) || all.reduce((n, s) => n + s.sets.length, 0) < WHOLE_HISTORY_SETS
}

/**
 * The re-forecast for every loaded lift the plan holds in the weeks after `liveWeek`. `historyFor` returns a lift's
 * logged sessions (any order), WITH THEIR SETS (the reader reads sets, never a stored max). Pure: nothing is saved here.
 */
export async function planReforecast(params: {
  mesocycle: MesocycleWeek[]
  profile: UserProfile
  planCreatedAt: string
  liveWeek: number
  today: string
  /** The last date whose sessions are read (today once today's session is finished; else the day before). */
  throughDate?: string
  historyFor: (name: string) => readonly ExerciseHistorySession[]
  /** A lift another road owns this block (the block's build-up re-anchors it from its session): left alone. */
  skip?: (name: string) => boolean
  /** Local dates a red flag was raised on: a session on one of them was ended by it and changes nothing in the plan. */
  redFlagDates?: readonly string[]
  /** Every working set of the last months (set-log-store.ts getTrainingRows). Absent or not read: the histories' own dates. */
  trainingRows?: readonly ExerciseSetLog[] | null
}): Promise<ReforecastPlan> {
  const { profile, planCreatedAt, liveWeek, today, historyFor } = params
  setDumbbellRack(profile)
  // READ with the first session back after weeks away as the one it stood for (eased-log.ts); WRITTEN on the plan as it is (`next`).
  const found = await backsInLog(params.mesocycle, planCreatedAt, profile, profile.id ?? 'p', readsOf(params.mesocycle, historyFor, params.trainingRows))
  const plain = readAsOrdinary(params.mesocycle, planCreatedAt, addDays(params.throughDate ?? today, 1), profile, found), mesocycle = plain.mesocycle
  const none: ReforecastPlan = { next: params.mesocycle, moves: [], changedWeeks: [], sources: [] }
  // The weights hold from 28 weeks pregnant, and pregnant with the date not known is read as that (fails safe). A HEALTH
  // LIST NOT READ is not known (pregnancy lives there): nothing moves until it is (item 4).
  if (!healthConditionsKnown(profile) || lateInPregnancy(profile, today) || (isPregnant(profile) && !profile.due_date)) return none
  const live = mesocycle.find(w => w.week_number === liveWeek)
  if (!live || live.block_number == null) return none
  const block = live.block_number

  const ordered = [...mesocycle].sort((a, b) => a.week_number - b.week_number)
  const ahead = ordered.filter(w => w.week_number > liveWeek)
  const isLoading = (w: MesocycleWeek) => !w.is_deload && !w.isCalibrationWeek
  const names = new Set(liftsAhead(mesocycle, liveWeek))
  if (names.size === 0) return none

  const lifter = lifterContextOf(profile)
  /** Was this date his first training day after ten days or more away (layoff.ts). */
  const trained = [...new Set((params.trainingRows ?? [...names].flatMap(n => historyFor(n).map(s => ({ date: s.date })))).map(r => r.date))].sort()
  const firstBackOn = (date: string) => { const last = [...trained].reverse().find(d => d < date); return last != null && layoffStatus(last, date).band !== 'none' }
  let next = params.mesocycle
  /** The sessions each lift's weeks were worked out from this time: an Undo is remembered against every one of them. */
  const sourceOf = new Map<string, Set<string>>()
  const from_ = (name: string, session: string) => sourceOf.set(name, (sourceOf.get(name) ?? new Set()).add(session))
  const written = new Set<number>()
  /** The lift's rows in one week on the days `on` speaks for; the forecast speaks through the heaviest, as the plan now stands. */
  const slotOf = (weekNumber: number, name: string, on: DayTest) => {
    const at = (next.find(x => x.week_number === weekNumber)?.days ?? []).flatMap(d => d.exercises.map((e, i) => ({ day: d.day, i, e }))).filter(x => x.e.name === name && x.e.suggested_load_kg != null && on(weekNumber, x.day))
    return at.length === 0 ? null : at.reduce((a, b) => ((b.e.suggested_load_kg ?? 0) > (a.e.suggested_load_kg ?? 0) ? b : a))
  }
  /** Every row of the lift in one week, on the days `on` speaks for, rewritten by `f` (null: left as it is). */
  const rewriteOn = (weekNumber: number, name: string, on: DayTest, f: (e: Exercise) => Exercise | null): boolean => {
    let any = false
    next = next.map(w => {
      if (w.week_number !== weekNumber) return w
      let weekMoved = false
      const days = w.days.map(d => {
        let moved = false
        const exercises = d.exercises.map(e => { const r = e.name === name && on(weekNumber, d.day) ? f(e) : null; if (r) moved = true; return r ?? e })
        if (moved) weekMoved = true
        return moved ? { ...d, exercises } : d
      })
      if (!weekMoved) return w
      any = true
      return { ...w, days }
    })
    if (any) written.add(weekNumber)
    return any
  }

  for (const name of names) {
    const entry = getExerciseEntry(name)
    if (!entry || !isExternallyLoaded(entry) || entry.prescription_type === 'distance_load') continue
    const all = historyFor(name)

    // A LOG CORRECTED SINCE TAKES ITS FORECAST BACK (22 Dec 2026): 82.5 typed for 62.5 put 82.5 in next week, and putting
    // the set right left it there. Every row ahead that was worked out from a session whose sets have changed, or which is
    // gone, goes back to the plan's own number, and the forecast below is worked out again from the log as it now stands.
    let through = params.throughDate ?? today
    for (const w of ahead) {
      rewriteOn(w.week_number, name, everyDay, e => {
        const base = e.load_source === 'log_forecast' ? e.forecast_base : undefined
        if (!base) return null
        // A WEEK AHEAD ALREADY READ TODAY'S SESSION, so today's is the one to read, whatever this phone remembers: opened
        // again the same evening, the app had read "through yesterday" and put back up what tonight's session brought down.
        if (base.date > through && base.date <= today) through = base.date
        // (He undid this very change once: it stays as he left it.)
        if (undoneFor(e, base.session) || !logChangedSince(base, all)) return null
        const back = writeForecastKg(e, profile, base.kg, null)
        if (back) from_(name, base.session)
        return back
      })
    }
    // HIS LOG WINS (the owner's climb to an advanced lifter's own price is only for a lift with nothing logged): the day he logs it, the weeks ahead go back to
    // the ordinary forecast, and everything below then raises or holds them from what he lifted.
    if (BLUEPRINTS_IN_BUILD && all.some(s => s.sets.length > 0)) {
      const base = new Map<string, number>()
      for (const w of ahead) for (const d of w.days) for (const was of d.exercises) {
        if (was.name !== name || was.weight_set_by_user || was.suggested_load_kg == null) continue
        const opened = mesocycle.find(x => x.block_number === w.block_number && x.week_in_block === 1)?.days.flatMap(x => x.exercises).find(x => x.name === name && x.calibration_ramp === 'block')?.calibration_anchored_kg ?? 0
        const last = base.get(d.day), kg = was.climb_from?.kg ?? (w.is_deload && last ? last * DELOAD_LOAD_FRACTION : null)
        if (was.climb_from) base.set(d.day, Math.max(was.climb_from.kg, Math.min(opened, was.suggested_load_kg)))
        if (kg == null) { base.delete(d.day); continue }
        const moved = rewriteOn(w.week_number, name, (_n, day) => day === d.day, e => {
          const { climb_from: from, ...row } = e
          // ...UNLESS THE WEEK ALREADY STANDS WHERE HIS SETS PUT IT (1 Jan 2027, docs/plans/sim-lived.md fault 2): the block's build-up
          // had just written 157.5 kg from his 157.5 x 8, and this took it back to the 135 the plan would have asked of a stranger.
          // (A week the build-up found already at his number carries only the stamp on the build-up's own row: `opened`.)
          const to = w.is_deload ? kg : Math.max(kg, Math.min(opened, e.suggested_load_kg!))
          const his = !!e.load_from_log || e.load_source === 'ramp_estimate' || to >= e.suggested_load_kg!
          const back: Exercise = { ...row, ...(from ? { ...(his ? {} : { reps: from.reps }), climb_stopped: true as const } : {}) }
          if (kg < e.suggested_load_kg! && e.load_source !== 'log_forecast' && !his) rebuildLoadForExercise(back, entry, to)
          return back
        })
        if (moved) from_(name, all[0].sessionId)
      }
    }
    const read = loadingSessions(all, mesocycle, planCreatedAt, through)
    if (read.length === 0 || awayFromIt(all.filter(x => x.date <= through), today)) continue
    // The session read is a loading one; the ones before it are all there, deloads too, as the card reads back over them.
    const newest = read.reduce((m, s) => (s.date > m ? s.date : m), '')
    const before = all.filter(s => s.date <= newest && s.sets.length > 0)

    for (const on of tracksOf(ordered.filter(w => w.block_number === block && isLoading(w)), name)) {
    const slotIn = (weekNumber: number, lift: string) => slotOf(weekNumber, lift, on)
    const rewrite = (weekNumber: number, lift: string, f: (e: Exercise) => Exercise | null) => rewriteOn(weekNumber, lift, on, f)
    // THE CARD'S OWN READING OF HIS LOG (22 Dec 2026, one reader): the function today's card asks
    // (getDoubleProgressionRecommendation), on the row the plan holds next in this block (this session's own row once the
    // block's loading is done). Which session speaks (his own workout or the plan's, this day of the lift or the other), the
    // weight it proved (a single added at the end is a record, not a weight), the range the card held him to, and whether it
    // held him, are all its answers. The page had its own, and told a man who had done what his card asked that his weeks
    // came down.
    const inBlock = ahead.filter(w => w.block_number === block)
    const loadingAhead = inBlock.filter(isLoading)
    const nextWeek = loadingAhead.find(w => slotIn(w.week_number, name) != null) ?? [...ordered].reverse().find(w => w.block_number === block && w.week_number <= liveWeek && isLoading(w) && slotIn(w.week_number, name) != null)
    const nextRow = nextWeek && slotIn(nextWeek.week_number, name)
    if (!nextWeek || !nextRow) continue
    const cardCtx = cardCtxReader({ today: dateOfDay(planCreatedAt, nextWeek.week_number, nextRow.day), liveWeekPlan: nextWeek.days, mesocycle, planCreatedAt, profile })(nextRow.e)
    const asRead = (sets: ExerciseSetLog[]) => plain.log(getExerciseId(name), sets)
    const readSets = readerOf(before, asRead)
    const said = await getDoubleProgressionRecommendation('', name, addDays(through, 1), rangeOf(nextRow.e.reps)?.[1] ?? 0, { ...cardCtx, readSets })
    if (!said?.lastDate) continue
    const latest = [...all].filter(s => s.date === said.lastDate).sort((a, b) => b.sets.length - a.sets.length)[0]
    if (!latest) continue
    // This block's session, or, in a block's first week with nothing yet logged on it, the last block's (the block-start carry).
    const ofBlock = weekOfDate(mesocycle, planCreatedAt, latest.date)?.block_number
    const fromThisBlock = ofBlock === block
    if (!fromThisBlock && !(ofBlock === block - 1 && (live.week_in_block ?? 1) === 1)) continue
    // AN UNDO IS REMEMBERED AGAINST THE SESSION (item 6): the log he undid never re-forecasts this lift again.
    const rowsAhead = ahead.flatMap(w => w.days.flatMap(d => (on(w.week_number, d.day) ? d.exercises : []))).filter(e => e.name === name)
    if (rowsAhead.some(e => undoneFor(e, latest.sessionId))) continue
    const ownRow = rowOnDay(mesocycle, planCreatedAt, latest.date, name)
    // The range the card held that session to; its sets at the weight they proved.
    const heldTo = said.lastRange ?? rangeOf(ownRow?.reps ?? nextRow.e.reps)
    const sessionReps = heldTo ? `${heldTo[0]}-${heldTo[1]}` : ownRow?.reps ?? nextRow.e.reps
    const loggedSets = await readSets(addDays(latest.date, 1))
    const from: ForecastSource = { session: latest.sessionId, date: latest.date, read: readOf(latest) }
    // ANOTHER ROAD OWNS THIS BLOCK'S OPENING (the block's build-up re-anchored it): its own session is never read here. Every session
    // after it is read like any lift's (1 Jan 2027, sim-lived.md fault 2: the card said 167.5 and no week ahead ever followed it).
    if (params.skip?.(name) && weekOfDate(mesocycle, planCreatedAt, latest.date)?.week_in_block === 1) continue

    // A red flag's session changes nothing in the plan, either way.
    if (params.redFlagDates?.includes(latest.date)) continue
    // A SESSION THE CARD HOLDS RAISES NOTHING (the lead's re-review N1): Too hard, a prescribed set short of its range, cut
    // short of its sets; or a weight above that he could not do, when what he could do is under the plan's number, or the plan's next number is
    // the weight he failed.
    const couldNot = said.failedKg != null && ownRow?.suggested_load_kg != null && (said.lastWeightKg < ownRow.suggested_load_kg || said.failedKg <= (nextRow.e.suggested_load_kg ?? 0))
    const held = !!said.holding || said.effort === 'hard' || !!said.fellShort || couldNot
    const tested = readTestedSets(said.judged ?? loggedSets, sessionReps)
    if (!tested) continue
    const mode = loadingMode(entry)

    const category = categorize(entry)
    const shape = progressionShape(name, lifter ?? {})
    /** The next block that holds the lift, and its weeks. */
    const later = !fromThisBlock ? undefined : ahead.find(w => (w.block_number ?? 0) > block && isLoading(w) && slotIn(w.week_number, name) != null)?.block_number
    const laterWeeks = later == null ? [] : ordered.filter(w => w.block_number === later)
    /** WHAT THE CARD WOULD RESUME FROM after the deload, off this session, at another block's reps (the card's own function). */
    const opening = cardCtx.planOn?.(latest.date)?.opening
    const resumesAt = (reps: string | undefined): number | null => {
      // Reps first on a small load: the weight, and the step it earned, are read over the deload as if it had not come between.
      if (said.repsTarget != null || said.earned) return said.weightKg
      const was = rangeOf(ownRow?.reps ?? sessionReps)
      return was == null ? null : resumeAfterDeloadFor(name, beforeDeloadOf(loggedSets, ownRow ?? undefined, was, opening), rangeOf(reps) ?? undefined, shape)
    }

    const holds = printedCeilingHolds(lifter, entry, hasHealthCondition(profile))
    // STILL FINDING ITS WEIGHT (1 Jan 2027, the lead's ruling, CSCS): two sessions of a lift are a search, three are a record. A guess made before he
    // had touched it is the weaker evidence, so weeks far above what his sets show come down to them, by this same road, line and Undo. Not read
    // off a session that was light for a reason the app knows: his first back after ten days or more, a day made lighter, shorter or another
    // kind, an easier week, his own weight for the week, his own workout. Nor off the last block's session: these weeks were set from it then. (Deload and testing weeks, circuits and impossible sets never get this
    // far; a lift he gave us a number for at setup is not being found.)
    const sessionsIn = [...new Set(read.map(s => s.date))].sort(), itsWeek = weekOfDate(mesocycle, planCreatedAt, latest.date), itsDay = itsWeek?.days.find(d => d.day === weekdayOf(latest.date))
    const finding = fromThisBlock && sessionsIn.length < ESTABLISHED_SESSIONS && !!ownRow && !ownRow.weight_set_by_user && ownRow.load_source !== 'known_weight'
      && !(itsDay!.shortened_to_minutes != null || itsDay!.kind_today || itsDay!.easing_back_until || dayAlreadyLightened(itsDay)) && !weekAlreadyEased(itsWeek) && !firstBackOn(latest.date)
      && on(itsWeek!.week_number, itsDay!.day)
    /** A week on in a block he has not reached: one printed step, where that is a step and not a leap (a small load waits for its reps). */
    const climbed = (kg: number) => { const step = printedWeeklyStepKg(entry, category, kg); return holds || step > kg * smallLoadStepShare(entry) ? kg : kg + step }
    /** What his other session of it showed, over this one: a light second day does not undo a better first. */
    const better = (reps: string, kg: number) => Math.max(kg, ...read.filter(s => s.date !== latest.date).map(s => { const top = rangeOf(rowOnDay(mesocycle, planCreatedAt, s.date, name)?.reps ?? sessionReps), t = readTestedSets(asRead(setsOfSession(s)), top ? `${top[0]}-${top[1]}` : sessionReps); return t ? logSupportsKg(t, top?.[1] ?? null, reps) ?? 0 : 0 }))
    /** Far above: more than a tenth, and more than the one step a good session earns. */
    const farAbove = (e: Exercise, kg: number) => { const his = better(e.reps, kg); return e.suggested_load_kg! > his * FAR_ABOVE && e.suggested_load_kg! > his + getLoadIncrementKg(entry, category, his) + 1e-9 }
    const lowerRow = (w: MesocycleWeek, row: Exercise, kg: number): boolean => rewrite(w.week_number, name, e => {
      const r = e === row && e.load_source !== 'ramp_estimate' && kg < e.suggested_load_kg! - 1e-9 ? writeForecastKg(e, profile, kg, from) : null
      return r && r.suggested_load_kg! < e.suggested_load_kg! ? r : null
    })
    /** The blocks after the next one that holds it, each from the one before as it now stands: only ever down. */
    const blocksBeyond = (after: number) => {
      let last = ordered.filter(w => w.block_number === after && isLoading(w)).flatMap(w => slotIn(w.week_number, name)?.e ?? []), lastBlock = after
      for (const b of [...new Set(ahead.map(w => w.block_number ?? 0))].filter(x => x > after)) {
        const weeks = ordered.filter(w => w.block_number === b), maxes = last.flatMap(e => impliedMaxKg(e.suggested_load_kg!, e.reps, e.intensity) ?? [])
        const rows = weeks.filter(isLoading).flatMap(w => { const at = slotIn(w.week_number, name); return at ? [{ w, e: at.e }] : [] })
        if (rows.length === 0 || maxes.length === 0) continue
        const maxKg = carriedBlockMaxKg({ basisKg: maxes.reduce((x, y) => x + y, 0) / maxes.length, lastBlock, block: b, partnerTrained: false, level: lifter?.experience ?? null, ceilingHolds: holds })
        let kg = weightForMaxKg(maxKg, rows[0].e.reps, rows[0].e.intensity)
        const at = rows.map((x, i) => (kg = kg == null ? null : i === 0 ? capToPlateKg(kg, kg, mode).kg : climbed(kg)))
        if (rows.some((x, i) => at[i] != null && !loadSetByAnotherRoad(x.e) && farAbove(x.e, at[i]!))) {
          const end = at[at.length - 1]!
          for (const w of weeks) for (const d of w.days) for (const e of d.exercises) {
            const i = rows.findIndex(x => x.w === w), to = w.is_deload ? end * DELOAD_LOAD_FRACTION : at[i]
            if (e.name === name && e.suggested_load_kg != null && to != null && on(w.week_number, d.day) && !loadSetByAnotherRoad(e) && lowerRow(w, e, to)) from_(name, latest.sessionId)
          }
        }
        last = weeks.filter(isLoading).flatMap(w => slotIn(w.week_number, name)?.e ?? []); lastBlock = b
      }
    }

    if (held) {
      // ...AND A LIFT THE CARD IS HOLDING DOES NOT KEEP CLIMBING IN THE WEEKS AHEAD (22 Dec 2026): the card said 80 again
      // while the week view read 90, 92.5, 95. The rest of the block stands at the weight the card holds (a step down, where
      // it steps him down), the deload at its fraction; the next block opens where the card would resume, a step a week from
      // there. Never up; and the plan's own numbers are kept on the rows (forecast_base), so the weeks climb back as soon
      // as a session earns it. CSCS: hold until the reps are there. Only off a session of this block: at a block's start
      // the card carries the last block's work, not a hold.
      if (!fromThisBlock) continue
      // ONLY THE ROWS OF THE DAY IT CAME FROM (22 Dec 2026): Friday's 47.5 for 10-12 had cut Monday's 62.5 for 6-8.
      if (ownRow != null && !on(weekOfDate(mesocycle, planCreatedAt, latest.date)!.week_number, weekdayOf(latest.date))) continue
      const heldKg = Math.min(said.weightKg, said.lastWeightKg)
      const holdAt = (w: MesocycleWeek, kg: number) => {
        const lowered = rewrite(w.week_number, name, e => {
          const row = (e.suggested_load_kg ?? 0) > kg ? writeForecastKg(e, profile, kg, from) : null
          return row && row.suggested_load_kg! < e.suggested_load_kg! ? row : null
        })
        if (lowered) from_(name, latest.sessionId)
      }
      for (const w of inBlock) holdAt(w, w.is_deload ? heldKg * DELOAD_LOAD_FRACTION : heldKg)
      let kg: number | null = null
      for (const w of laterWeeks) {
        const slot = slotIn(w.week_number, name)
        if (!slot) continue
        if (w.is_deload) { if (kg != null) holdAt(w, kg * DELOAD_LOAD_FRACTION); continue }
        kg = kg == null ? resumesAt(slot.e.reps) : kg + printedWeeklyStepKg(entry, category, kg)
        if (kg == null) break
        holdAt(w, kg)
      }
      if (finding) blocksBeyond(later ?? block)
      continue
    }

    const sessionTop = heldTo?.[1] ?? null
    // ONE SESSION'S MOVE A WEEK (item 2; the ramp's later-block pricer): the first week ahead from what he LIFTED, each week
    // after from the week before, one step for a lifter barred from catching up (sessionRaiseCeilingKg).
    const oneSession = (fromKg: number) => sessionRaiseCeilingKg(fromKg, getLoadIncrementKg(entry, category, fromKg), shape)

    /** The loading weeks of one block, each raised to its forecast: `first` is the first week's number, each later week the
     *  SHARED climb from the one before (statedClimbKg), under one session's move from it. `way` 'ask' writes nothing and answers
     *  whether a week stands far above its forecast; 'set' puts every week at it, up or down. */
    const raiseWeeks = (weeks: readonly MesocycleWeek[], blockNumber: number, moveFrom: number, first: (slot: Exercise, fromLog: number) => number | null, capKg: number, way: 'raise' | 'ask' | 'set' = 'raise'): boolean => {
      let far = false
      let previousTarget: number | null = null
      let lastLoadingWeek: number | null = null
      for (const w of weeks.filter(isLoading)) {
        const slot = slotIn(w.week_number, name)
        if (!slot) continue
        const fromLog = logSupportsKg(tested, sessionTop, slot.e.reps)
        if (fromLog == null) continue
        // The first week stands where `first` says; each later loading week climbs the SHARED way (statedClimbKg: a printed
        // step, under this week's own cap over the log, a week the cap binds held at the week before exactly).
        // (Brought down, a block weeks away still climbs as a block does: one session's log is no limit on a month's training.)
        const asked: number | null = previousTarget == null ? first(slot.e, fromLog) : way !== 'raise' && blockNumber !== block && !holds ? climbed(previousTarget) : statedClimbKg(entry, category, previousTarget, 1, fromLog, holds, profile, previousTarget).kg
        if (asked == null) continue
        // Never past the reader's cap over the heaviest lifted, nor one session's move; both round DOWN to the plate.
        const target: number = capToPlateKg(asked, Math.max(Math.min(capKg, oneSession(previousTarget ?? moveFrom)), previousTarget ?? 0), mode).kg
        lastLoadingWeek = w.week_number
        // (A week a hold brought down climbs back by the same number: what the log supports, inside one session's move. It had
        // stopped at the plan's own number and gone past it on the next open, with a second line for one session.)
        // A week he set himself is his (weight_set_by_user); ONLY EVER RAISES here (a hold is above).
        // A block-review hold stands until a session of this block moves it; a later block's row another road set is its own.
        const theirs = (e: Exercise) => !!e.weight_set_by_user || (blockNumber === block ? !fromThisBlock && !!e.block_hold_note : loadSetByAnotherRoad(e))
        // HIS OTHER DAY OF THE SAME REPS GOES WITH IT (1 Jan 2027, sim-lived.md fault 2): only the heaviest row had moved, so a squat done twice
        // a week at 42.5 kg was printed 42.5 on Tuesday and 30 on Saturday. Never past a heaviest row that is his own or another road's.
        const to = theirs(slot.e) ? Math.min(target, slot.e.suggested_load_kg!) : target
        for (const d of next.find(x => x.week_number === w.week_number)!.days) d.exercises.forEach((e, i) => {
          if (e.name !== name || e.reps !== slot.e.reps || e.suggested_load_kg == null || theirs(e) || !on(w.week_number, d.day)) return
          if (way === 'ask') far ||= farAbove(e, to)
          else if (to > e.suggested_load_kg + 1e-9 ? rewrite(w.week_number, name, x => (x === e ? forecastRow(w, { day: d.day, i }, to) : null)) : way === 'set' && lowerRow(w, e, to)) from_(name, latest.sessionId)
        })
        // The next week climbs from THIS week as printed (a real plate; never under a week left higher than the forecast).
        // (Coming down, past a week that is his own or his build-up's: that one stands, and the climb does not start from it.)
        previousTarget = way === 'ask' ? target : Math.min(slotIn(w.week_number, name)?.e.suggested_load_kg ?? target, way === 'set' ? target : Infinity)
      }
      if (way === 'ask') return far
      // THE DELOAD KEEPS ITS FRACTION of the block's last loading week as now printed (the writer applies the fraction), and
      // only when that raises it (item 8: the deload follows the last week, never an earlier week's spread figure).
      const lastKg = lastLoadingWeek != null && weeks.some(w => written.has(w.week_number)) ? slotIn(lastLoadingWeek, name)?.e.suggested_load_kg ?? 0 : 0
      if (lastKg > 0 && sourceOf.has(name)) for (const d of weeks.filter(w => w.is_deload)) {
        const at = slotIn(d.week_number, name)
        if (!at || at.e.weight_set_by_user) continue
        const row = forecastRow(d, at, lastKg)
        if (row && (way === 'set' || (row.suggested_load_kg ?? 0) > at.e.suggested_load_kg!)) rewrite(d.week_number, name, e => (e === at.e ? row : null))
      }
      return far
    }
    /** One row as the one writer of a logged weight prints it (patchBlockFromLiftedKg), or null when it moves nothing. */
    const forecastRow = (w: MesocycleWeek, slot: { day: string; i: number }, liftedKg: number): Exercise | null => {
      const wib = w.week_in_block ?? 1
      const r = patchBlockFromLiftedKg(next, profile, { blockNumber: w.block_number!, dayName: slot.day, exIndex: slot.i, exerciseName: name, liftedKg, fromWeekInBlock: wib, throughWeekInBlock: wib, as: 'forecast', from })
      return r.patched ? r.next.find(x => x.week_number === w.week_number)?.days.find(d => d.day === slot.day)?.exercises[slot.i] ?? null : null
    }

    // The weeks a hold brought down take the step the card gives, so the week view and that day's card agree. And on a small load still short of its number the weight waits here too.
    // AND NO WEEK BEHIND WHAT HE JUST DID (1 Jan 2027, sim-lived.md fault 2): said in the next week's longer range, 16 kg x 12 came out at 14 while
    // the card said "Same 16kg". (Not past it on a tick: the card gives that step when the day comes, the tick still supports its own weight.)
    const heldDown = (e: Exercise) => e.load_source === 'log_forecast' && e.forecast_base != null && e.suggested_load_kg! < e.forecast_base.kg - 1e-9
    const waits = said.repsTarget != null && !said.earned && !said.didProgress, stands = Math.min(said.weightKg, said.lastWeightKg)
    /** One block's weeks at their forecast: raised, and for a lift still finding its weight brought down where one stands far above it. */
    const follow = (weeks: readonly MesocycleWeek[], blockNumber: number, moveFrom: number, first: (down: boolean) => (slot: Exercise, fromLog: number) => number | null, capKg: number) => {
      const down = finding && raiseWeeks(weeks, blockNumber, moveFrom, first(true), capKg, 'ask')
      raiseWeeks(weeks, blockNumber, moveFrom, first(down), capKg, down ? 'set' : 'raise')
    }
    follow(inBlock, block, said.lastWeightKg, down => (slot, fromLog) => (waits ? said.weightKg : Math.max(fromLog, said.didProgress && (down || heldDown(slot)) ? said.weightKg : stands)), tested.capKg)
    // (Only the lighter week left in this block: it is a share of what he lifted, not of a number he has never met.)
    if (finding && itsWeek!.week_number === liveWeek && loadingAhead.every(w => !slotIn(w.week_number, name))) for (const w of inBlock) {
      const at = slotIn(w.week_number, name), kg = said.lastWeightKg * DELOAD_LOAD_FRACTION
      if (at && !at.e.weight_set_by_user && farAbove(at.e, kg) && lowerRow(w, at.e, kg)) from_(name, latest.sessionId)
    }

    // THE NEXT BLOCK THAT HOLDS THE LIFT, BY GENERATION'S OWN RULE (22 Dec 2026): it ignored everything he lifted until its
    // first week was trained, so week 9 read 62.5 kg for 4-6 after 67.5 kg for 8. The block's AVERAGE loading week as a max
    // (what he lifted where he has trained, the plan where he has not), plus a block's gain at his level
    // (carriedBlockMaxKg), said in the new reps, under generation's cap over what the log supports (printedClimbCapKg) and
    // one session's move from this block's last loading week. With the block's loading done it is the card's own answer: what
    // it resumes from after the deload, or the plan's number where he kept up with the plan. Only from a session of this block.
    if (later == null) continue
    /** What he proved in one loading week, by the card's reading of each session (a single at the end, and his own workout
     *  the card reads past, are not it). */
    const liftedIn = (w: MesocycleWeek) => {
      const r = getWeekDateRange(planCreatedAt, w.week_number)
      const mine = read.filter(s => s.date >= r.start && s.date < r.end && (s.date === latest.date || on(w.week_number, weekdayOf(s.date)) && rowOnDay(mesocycle, planCreatedAt, s.date, name) != null))
      return mine.reduce((m, s) => Math.max(m, readSessionOn(asRead(setsOfSession(s)).filter(x => !x.is_bodyweight && Number(x.weight_kg) > 0), cardCtx).kg), 0)
    }
    const weeksNow = ordered.filter(w => w.block_number === block && isLoading(w)).flatMap(w => {
      const at = slotIn(w.week_number, name)
      const e = at && plain.any ? mesocycle.find(x => x.week_number === w.week_number)?.days.find(d => d.day === at.day)?.exercises.find(x => x.name === name) ?? at.e : at?.e
      const lifted = w.week_number <= liveWeek ? liftedIn(w) : 0
      // A loading week gone by with nothing logged on the lift is not evidence, printed or not.
      const kg = lifted > 0 ? lifted : w.week_number < liveWeek ? 0 : e?.suggested_load_kg ?? 0
      return e && kg > 0 ? [{ kg, max: impliedMaxKg(kg, e.reps, e.intensity) }] : []
    })
    const maxes = weeksNow.map(x => x.max).filter((m): m is number => m != null)
    if (maxes.length === 0) continue
    const between = ordered.filter(w => (w.block_number ?? 0) > block && (w.block_number ?? 0) < later)
    const partnerTrained = (MAIN_LIFT_VARIATIONS[name] ?? []).some(v => between.some(w => w.days.some(d => d.exercises.some(e => e.name === v))))
    const maxKg = carriedBlockMaxKg({ basisKg: maxes.reduce((a, b) => a + b, 0) / maxes.length, lastBlock: block, block: later, partnerTrained, level: lifter?.experience ?? null, ceilingHolds: holds })
    const loadingDone = !loadingAhead.some(w => slotIn(w.week_number, name))
    // Kept up with the plan (cardLoadFor's own test; this session is already not held): the plan's number may stand over it.
    const keptUp = ownRow?.suggested_load_kg != null && said.lastWeightKg >= ownRow.suggested_load_kg
    follow(laterWeeks, later, weeksNow[weeksNow.length - 1].kg, () => (slot, fromLog) => {
      const ruleKg = weightForMaxKg(maxKg, slot.reps, slot.intensity)
      const capped = ruleKg == null ? null : capToPlateKg(ruleKg, printedClimbCapKg(fromLog, holds, profile), mode).kg
      const resumes = loadingDone ? resumesAt(slot.reps) : null
      const kg = resumes == null ? capped : keptUp ? Math.max(capped ?? 0, resumes) : resumes
      // (A light weight does not go back a whole dumbbell for two more reps: the card keeps it and the reps climb, so the page does.)
      return kg == null || !isSmallLoad(said.lastWeightKg, name) ? kg : Math.max(kg, said.lastWeightKg)
    }, Infinity)
    if (finding) blocksBeyond(later)
    }
  }

  // THE 28-WEEK HOLD ENDS THE ROAD, as every other road ends (item 3): a week dated from 28 weeks pregnant never rises above
  // the loading week before it, whatever the forecast wrote; only the weeks this forecast wrote are touched.
  if (isPregnant(profile) && written.size > 0) {
    next = holdLatePregnancyWeeks(next, profile, { planCreatedAt, today, liveWeek, mesocycle: next, liveWeekPlan: live.days }, wn => !written.has(wn))
  }

  // WHAT MOVED, read off the finished weeks (after the hold), never off what was asked for.
  const moves: ReforecastMove[] = []
  const changed = new Set<number>()
  for (const w of next) {
    const was = params.mesocycle.find(o => o.week_number === w.week_number)
    if (was && was !== w && JSON.stringify(was) !== JSON.stringify(w)) changed.add(w.week_number)
  }
  const movedSomewhere = new Set<string>()
  // The first LOADING week a lift moved in; a lift whose deload alone moved is said by its deload.
  const say = (deloads: boolean) => {
  for (const w of [...next].filter(x => changed.has(x.week_number)).sort((a, b) => a.week_number - b.week_number)) {
    const was = params.mesocycle.find(o => o.week_number === w.week_number)!
    w.days.forEach(d => d.exercises.forEach((e, i) => {
      const before = was.days.find(x => x.day === d.day)?.exercises[i]
      if (!before || before.name !== e.name || e.suggested_load_kg == null || before.suggested_load_kg == null || e.suggested_load_kg === before.suggested_load_kg) return
      movedSomewhere.add(e.name)
      if (!!w.is_deload === deloads && !moves.some(m => m.name === e.name)) moves.push({ name: e.name, weekNumber: w.week_number, fromKg: before.suggested_load_kg, toKg: e.suggested_load_kg })
    }))
  }
  }
  say(false); say(true)
  if (changed.size === 0) return none
  const sources = [...sourceOf.entries()].filter(([n]) => movedSomewhere.has(n)).flatMap(([n, ids]) => [...ids].map(id => `${n}|${id}`)).sort()
  return { next, moves, changedWeeks: [...changed].sort((a, b) => a - b), sources }
}

/** Which weekdays of a week a reading speaks for. */
type DayTest = (weekNumber: number, day: string) => boolean
const everyDay: DayTest = () => true

/**
 * THE LIFT'S DAYS THAT ARE READ APART: one, unless this block holds it on two days at different reps or weights (6-8 on
 * Monday, 10-12 on Friday). Then each day has its own weight on the card, and so here. A week that holds it on one of
 * neither's days (a new block that moved it) goes with the heavier.
 */
function tracksOf(weeks: readonly MesocycleWeek[], name: string): DayTest[] {
  const rowsIn = (w: MesocycleWeek) => w.days.flatMap(d => d.exercises.filter(e => e.name === name && e.suggested_load_kg != null).map(e => ({ day: d.day, reps: e.reps, kg: (e.load_source === 'log_forecast' ? e.forecast_base?.kg : null) ?? e.suggested_load_kg! })))
  // Told apart by the reps each day opened at, or by the plan's own weight: a forecast over one day does not make it two lifts.
  const opens = weeks.map(rowsIn).find(r => new Set(r.map(x => x.day)).size > 1)
  if (!opens) return [everyDay]
  const groups = new Map<string, { days: Set<string>; kg: number }>()
  for (const r of opens) { const k = `${r.reps}|${r.kg}`, g = groups.get(k) ?? { days: new Set<string>(), kg: r.kg }; g.days.add(r.day); groups.set(k, g) }
  if (groups.size < 2) return [everyDay]
  const all = [...groups.values()].sort((a, b) => b.kg - a.kg), known = new Set(all.flatMap(g => [...g.days]))
  return all.map((g, i) => (_w, day) => g.days.has(day) || (i === 0 && !known.has(day)))
}

/** The date a plan week's day falls on. */
function dateOfDay(planCreatedAt: string, weekNumber: number, day: string): string {
  const start = getWeekDateRange(planCreatedAt, weekNumber).start
  for (let i = 0; i < 7; i++) if (weekdayOf(addDays(start, i)) === day) return addDays(start, i)
  return start
}

/** Did he undo a re-forecast worked out from this session (forecast_undone holds every session that one was read from). */
const undoneFor = (e: Exercise, sessionId: string): boolean => (e.forecast_undone ?? '').split(' ').includes(sessionId)

/** The loaded lifts whose log is read: the ones THIS block trains that a week after `liveWeek` still holds, in this block or
 *  a later one (the next block's weights follow his log too, 22 Dec 2026). */
export function liftsAhead(mesocycle: readonly MesocycleWeek[], liveWeek: number): string[] {
  const live = mesocycle.find(w => w.week_number === liveWeek)
  if (!live) return []
  const loadedIn = (w: MesocycleWeek) => w.days.flatMap(d => d.exercises).filter(e => e.suggested_load_kg != null && e.suggested_load_kg > 0 && e.tier !== 'tier_0_primer').map(e => e.name)
  const thisBlock = new Set(mesocycle.filter(w => w.block_number === live.block_number).flatMap(loadedIn))
  return [...new Set(mesocycle.filter(w => w.week_number > liveWeek && !w.isCalibrationWeek).flatMap(loadedIn))].filter(n => thisBlock.has(n))
}

/** What the sweep did, for the line: the words, and how to put it back. */
export interface AppliedReforecast {
  line: string
  next: MesocycleWeek[]
  /** The weeks as they were before (only the ones it wrote) and as it left them: Undo puts them back while unchanged. */
  before: MesocycleWeek[]
  after: MesocycleWeek[]
  /** The plan week it was worked out in: Undo marks every row of each lift AFTER it (item 6). */
  liveWeek: number
  /** The logged session each moved lift was read from ("name|sessionId"). */
  sources: string[]
  signature: string
}

/** A sweep whose save failed, said on the line with no Undo (item 7: every write succeeds or says it did not). */
export interface FailedReforecast { failed: true; text: string }
export const isFailedReforecast = (r: AppliedReforecast | FailedReforecast | null): r is FailedReforecast => !!r && 'failed' in r

/**
 * THE WEEKS AHEAD AS THE SWEEP BELOW WILL WRITE THEM, nothing saved. One reader for the sweep and for the coach's note after
 * a session (coach-app.ts): "87.5kg next time" was said a moment before the sweep made the next card 90.
 */
export async function forecastFrom(params: {
  profileId: string; profile: UserProfile; mesocycle: MesocycleWeek[]; planCreatedAt: string; today: string; throughDate: string; now: Date
  redFlagDates?: readonly string[]
  /** A lift's sessions, on his own dates, circuits out: it must THROW on a failed read. */
  historyOf: (name: string) => Promise<ExerciseHistorySession[]>
}): Promise<ReforecastPlan> {
  const { profileId, profile, mesocycle, planCreatedAt, today, throughDate, now, redFlagDates } = params
  const { getActiveMesocycleWeek } = await import('./calculations')
  const liveWeek = getActiveMesocycleWeek(planCreatedAt, now, mesocycle.length)
  const histories = new Map<string, ExerciseHistorySession[]>()
  for (const name of liftsAhead(mesocycle, liveWeek)) {
    histories.set(name, await params.historyOf(name))
  }
  // A MAIN LIFT WITH THE BLOCK'S BUILD-UP IS RE-ANCHORED BY ITS OWN SESSION (his 12 Dec "Go with the build-up in the
  // session"; calibration-ramp.ts), so it is left to that road, read as the block-start offer read it (ramp-done.ts): a
  // lift the build-up stands down for (a break, a joint flagged since, pregnancy, a profile not read) follows the log here.
  const owned = new Set<string>()
  const live = mesocycle.find(w => w.week_number === liveWeek)
  const blockStart = live ? mesocycle.find(w => w.block_number === live.block_number && w.week_in_block === 1) : undefined
  if (blockStart && blockStart.days.some(d => d.exercises.some(e => e.calibration_ramp === 'block'))) {
    const { realRampDayReads, readBlockRampDays, blockRampTakesOffersPlace } = await import('./ramp-done')
    const reads = realRampDayReads(profileId)
    const rampDays = await readBlockRampDays(profileId, mesocycle, planCreatedAt, today, { throughToday: true })
    for (const day of blockStart.days) for (const ex of day.exercises) {
      if (ex.calibration_ramp === 'block' && await blockRampTakesOffersPlace(reads, profile, ex, day.day, rampDays, today)) owned.add(ex.name)
    }
  }
  return planReforecast({ mesocycle, profile, planCreatedAt, liveWeek, today, throughDate, historyFor: n => histories.get(n) ?? [], skip: n => owned.has(n), redFlagDates, trainingRows: await (await import('./set-log-store')).getTrainingRows(profileId) })
}

/**
 * THE SWEEP (App, after a log lands, the day turns or the plan is read): reads each lift's log (strictly: a failed read
 * writes nothing), plans the re-forecast, saves the weeks it wrote in one request, and hands back the line. Nothing when
 * nothing moved; worked out again when he changed the plan while it was reading (plan-live.ts). A save that fails is said.
 */
export async function applyReforecast(params: {
  profileId: string
  profile: UserProfile
  current: () => MesocycleWeek[]
  planCreatedAt: string
  today: string
  /** Today's session counts once it is finished (Finish tapped); before that, the sweep reads up to yesterday, so a
   *  half-done session never moves the plan mid-workout. False only means this phone has not seen the Finish since it was
   *  opened: the saved session is asked too (finishedToday). */
  todayFinished: boolean
  now: Date
}): Promise<AppliedReforecast | FailedReforecast | null> {
  const { profileId, profile, current, planCreatedAt, today, now } = params
  const mesocycle = current()
  if (mesocycle.length === 0 || !planCreatedAt) return null
  // AFTER A RED FLAG THE PLAN STAYS AS IT IS (the standing rule: sharp, one-sided or worsening names a professional and
  // changes nothing): no forecast while its quiet holds, and the session it ended never raises a week afterwards.
  const { readRedFlag } = await import('./red-flag')
  const { getLocalDateString } = await import('./dev-clock')
  const flag = readRedFlag(profileId)
  if (flag && Date.now() < flag.until) return null
  const redFlagDates = flag ? [getLocalDateString(new Date(flag.at))] : []
  // The day before, as a LOCAL calendar date (test:local-dates): today is the app's local date.
  const throughDate = params.todayFinished || await finishedToday(profileId, today) ? today : addDays(today, -1)
  const { getActiveMesocycleWeek } = await import('./calculations')
  const liveWeek = getActiveMesocycleWeek(planCreatedAt, now, mesocycle.length)
  const { getExerciseHistory } = await import('./exercise-history')
  const { getExerciseId } = await import('./exercise-db')
  const { writeForApp } = await import('./plan-live')
  await import('./mesocycle-persistence')
  const r = await writeForApp(profileId, mesocycle, { profile }, async (from, who) => {
  const plan = await forecastFrom({ profileId, profile: who.pool, mesocycle: from, planCreatedAt, today, throughDate, now, redFlagDates,
    historyOf: name => getExerciseHistory(profileId, getExerciseId(name), 60, { strict: true, localDates: true, progression: true }) })
  const line = reforecastLine(plan.moves)
  if (!line || plan.changedWeeks.length === 0) return null
  return { next: plan.next, value: { line, before: from.filter(w => plan.changedWeeks.includes(w.week_number)), changed: plan.changedWeeks, sources: plan.sources } }
  })
  if (!r.landed) return r.error ? { failed: true, text: REFORECAST_NOT_SAVED_LINE } : null
  const { line, before, changed, sources } = r.value
  return { line, next: r.plan, before, after: r.plan.filter(w => changed.includes(w.week_number)), liveWeek, sources, signature: sources.join('|') }
}

/**
 * IS TODAY'S SESSION FINISHED, off the record and not off what this phone remembers (22 Dec 2026): opened again the same
 * evening, the app read through yesterday and undid what tonight's Finish had decided, and did it again the other way
 * next morning. The phone's own Finish first (no signal), then the saved session. A read that fails THROWS: nothing is
 * written on a guess, and the next open asks again.
 */
async function finishedToday(profileId: string, today: string): Promise<boolean> {
  const { getActiveSessionRecord } = await import('./active-session-store')
  const here = getActiveSessionRecord(profileId, today)?.status
  if (here === 'finished' || here === 'running') return here === 'finished'
  const { supabase } = await import('./supabase')
  const { data, error } = await supabase.from('workout_sessions').select('*').eq('profile_id', profileId).eq('date', today)
  if (error) throw error
  return ((data ?? []) as { is_completed?: boolean | null }[]).some(s => s.is_completed === true)
}

/** Every row of each undone lift after `liveWeek` marked with the session it was read from (item 6). */
function markUndone(weeks: readonly MesocycleWeek[], sources: readonly string[], liveWeek: number): MesocycleWeek[] {
  // Every session of a lift's change, so an Undo stands when the next open reads the other one (a deleted session took the
  // week back, and the session before it priced it again, in one line he undid once).
  const bySession = new Map<string, string>()
  for (const s of sources) { const i = s.indexOf('|'), n = s.slice(0, i); bySession.set(n, [...(bySession.get(n)?.split(' ') ?? []), s.slice(i + 1)].join(' ')) }
  return weeks.map(w => {
    if (w.week_number <= liveWeek || !w.days.some(d => d.exercises.some(e => bySession.has(e.name) && e.forecast_undone !== bySession.get(e.name)))) return w
    return { ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => (bySession.has(e.name) ? { ...e, forecast_undone: bySession.get(e.name) } : e)) })) }
  })
}

/**
 * UNDO, while the weeks are as the re-forecast left them (his 30 Sep put-back rule): the weeks go back, and THIS LOG is not
 * re-forecast again (item 6): every row of each lift ahead, in every block, carries the session he undid, in the plan
 * itself, so no week boundary, new block or other phone brings it back; a newer session does. All or nothing (item 7).
 */
export async function undoReforecast(profileId: string, applied: AppliedReforecast, current: MesocycleWeek[]): Promise<{ ok: true; next: MesocycleWeek[]; text: string } | { ok: false; text: string }> {
  const asLeft = applied.after.every(a => JSON.stringify(current.find(w => w.week_number === a.week_number)) === JSON.stringify(a))
  if (!asLeft) return { ok: false, text: 'Your plan has changed since, so there is nothing to put back.' }
  const back = new Map(applied.before.map(w => [w.week_number, w]))
  const restored = current.map(w => back.get(w.week_number) ?? w)
  const next = markUndone(restored, applied.sources, applied.liveWeek)
  const { savePlan } = await import('./plan-live')
  await import('./mesocycle-persistence')
  try { await savePlan(profileId, current, next) } catch { return { ok: false, text: "That didn't save. Try Undo again." } }
  return { ok: true, next, text: REFORECAST_UNDONE_LINE }
}

/** THE LINE, in the app's words (new wording, for his sign-off): what moved, from and to, for the first week it moved. */
export function reforecastLine(moves: readonly ReforecastMove[]): string | null {
  if (moves.length === 0) return null
  const said = (m: ReforecastMove) => `${m.name} ${m.fromKg} → ${m.toKg} kg${loadUnitWords(m.name)}`
  if (moves.length === 1) return `Your next weeks now follow what you lifted: ${said(moves[0])}.`
  const shown = moves.slice(0, 2).map(said).join(', ')
  return `Your next weeks now follow what you lifted: ${moves.length} lifts ${moves.every(m => m.toKg > m.fromKg) ? 'go up' : 'change'} (${shown}${moves.length > 2 ? ', …' : ''}).`
}

const REFORECAST_UNDONE_LINE = 'Put back as it was. It moves again after your next logged session.'
/** (Item 7, new wording for his sign-off) The forecast could not be saved, and nothing changed. */
const REFORECAST_NOT_SAVED_LINE = "Your next weeks couldn't be updated from your log just now, so they're as they were. It tries again after your next session."
