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
//     (patchBlockFromLiftedKg, through prescribeLoad), and it only ever RAISES a week (holding a lift back is the card's
//     "Too hard" and block-review's job, with their own evidence bar: one bad day never drags the forecast down).
// NEVER TOUCHES A TRAINED OR RUNNING DAY: only weeks AFTER the current plan week are re-priced. Never: from 28 weeks
// pregnant or pregnant with no due date (the weights hold), a lift block-review held (block_hold_note), a bodyweight lift.
// Pure (history handed in): the app's sweep reads the log, saves and says one line with an Undo (App, ReforecastLine).
// ---------------------------------------------------------------------------

import type { MesocycleWeek, UserProfile } from './types'
import type { ExerciseHistorySession } from './exercise-history'
import { getExerciseEntry } from './exercise-db'
import { isExternallyLoaded, printedWeeklyStepKg, printedClimbCapKg, categorize, capToPlateKg, loadingMode } from './load-prescription'
import { carriedForRepRange, patchBlockFromLiftedKg } from './beat-target-offer'
import { getWeekDateRange } from './block-review'
import { printedCeilingHolds, lifterContextOf } from './lifter-context'
import { isPregnant, lateInPregnancy, hasHealthCondition } from './health-conditions'

/** One lift's weeks ahead that moved: its next week's number before and after (the line names these). */
export interface ReforecastMove { name: string; weekNumber: number; fromKg: number; toKg: number }

export interface ReforecastPlan {
  next: MesocycleWeek[]
  moves: ReforecastMove[]
  /** Every week the forecast wrote (to save, and to put back on Undo). */
  changedWeeks: number[]
  /** The logged sessions it read, one per lift that moved ("name:date:max"): an Undo is remembered against these. */
  sources: string[]
}

/** The loading sessions of a lift in one block, by date (testing and deload weeks read past). */
function loadingSessionsInBlock(sessions: readonly ExerciseHistorySession[], mesocycle: readonly MesocycleWeek[], planCreatedAt: string, blockNumber: number, throughDate: string): ExerciseHistorySession[] {
  const ranges = mesocycle
    .filter(w => w.block_number === blockNumber && !w.is_deload && !w.isCalibrationWeek)
    .map(w => getWeekDateRange(planCreatedAt, w.week_number))
  return sessions.filter(s => s.date <= throughDate && s.topSetE1RM > 0 && ranges.some(r => s.date >= r.start && s.date < r.end))
}

/**
 * The re-forecast for every loaded lift the plan holds in the weeks after `liveWeek`. `historyFor` returns a lift's
 * logged sessions (any order). Pure: nothing is saved here.
 */
export function planReforecast(params: {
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
}): ReforecastPlan {
  const { mesocycle, profile, planCreatedAt, liveWeek, today, historyFor } = params
  const through = params.throughDate ?? today
  const none: ReforecastPlan = { next: mesocycle, moves: [], changedWeeks: [], sources: [] }
  // The weights hold from 28 weeks pregnant, and pregnant with the date not known is read as that (fails safe).
  if (lateInPregnancy(profile, today) || (isPregnant(profile) && !profile.due_date)) return none
  const live = mesocycle.find(w => w.week_number === liveWeek)
  if (!live || live.block_number == null) return none
  const block = live.block_number

  // The lifts the weeks ahead in this block hold, each once.
  const ahead = mesocycle.filter(w => w.block_number === block && w.week_number > liveWeek).sort((a, b) => a.week_number - b.week_number)
  const loadingAhead = ahead.filter(w => !w.is_deload && !w.isCalibrationWeek)
  if (loadingAhead.length === 0) return none
  const names = new Set<string>()
  for (const w of loadingAhead) for (const d of w.days) for (const e of d.exercises) {
    if (e.suggested_load_kg == null || e.suggested_load_kg <= 0 || e.tier === 'tier_0_primer' || e.block_hold_note) continue
    names.add(e.name)
  }

  let next = mesocycle
  const moves: ReforecastMove[] = []
  const sources: string[] = []
  const changed = new Set<number>()
  for (const name of names) {
    const entry = getExerciseEntry(name)
    if (!entry || !isExternallyLoaded(entry) || entry.prescription_type === 'distance_load' || params.skip?.(name)) continue
    const all = historyFor(name)
    // This block's loading sessions; with none yet, the last block's (the block-start carry, once offered).
    let sessions = loadingSessionsInBlock(all, mesocycle, planCreatedAt, block, through)
    if (sessions.length === 0 && block > 1 && (live.week_in_block ?? 1) === 1) sessions = loadingSessionsInBlock(all, mesocycle, planCreatedAt, block - 1, through)
    if (sessions.length === 0) continue
    const latest = [...sessions].sort((a, b) => b.date.localeCompare(a.date))[0]
    const holds = printedCeilingHolds(lifterContextOf(profile), entry, hasHealthCondition(profile))
    const category = categorize(entry)

    let previousTarget: number | null = null
    for (const w of loadingAhead) {
      // The lift's slot in this week (its heaviest row, wherever the week put it).
      const at = w.days.flatMap(d => d.exercises.map((e, i) => ({ day: d.day, i, e }))).filter(x => x.e.name === name && x.e.suggested_load_kg != null)
      if (at.length === 0) continue
      const slot = at.reduce((a, b) => ((b.e.suggested_load_kg ?? 0) > (a.e.suggested_load_kg ?? 0) ? b : a))
      const fromLog = carriedForRepRange(latest.topSetE1RM, slot.e.reps)
      if (fromLog == null) continue
      const stepped: number = previousTarget == null ? fromLog : previousTarget + printedWeeklyStepKg(entry, category, previousTarget)
      // Where the cap binds the weight rounds DOWN to the plate (capToPlateKg, the one place that rounds a cap).
      const target: number = capToPlateKg(stepped, printedClimbCapKg(fromLog, holds, profile), loadingMode(entry)).kg
      previousTarget = target
      const before = slot.e.suggested_load_kg!
      // ONLY EVER RAISES: a week the log does not lift is left as printed, its deload too (the writer would otherwise bring
      // a deload down to its share of a LOWER target, and a forecast never drags the plan down).
      if (target <= before + 1e-9) continue
      const r = patchBlockFromLiftedKg(next, profile, { blockNumber: block, dayName: slot.day, exIndex: slot.i, exerciseName: name, liftedKg: target, fromWeekInBlock: w.week_in_block ?? 1 })
      if (!r.patched) continue
      next = r.next
      for (const wk of next) {
        const was = mesocycle.find(o => o.week_number === wk.week_number)
        if (wk.block_number === block && wk.week_number > liveWeek && was && was !== wk && JSON.stringify(was) !== JSON.stringify(wk)) changed.add(wk.week_number)
      }
      const after = next.find(x => x.week_number === w.week_number)?.days.find(d => d.day === slot.day)?.exercises[slot.i]?.suggested_load_kg
      if (after != null && after > before && !moves.some(m => m.name === name)) {
        moves.push({ name, weekNumber: w.week_number, fromKg: before, toKg: after })
        sources.push(`${name}:${latest.date}:${latest.topSetE1RM.toFixed(1)}`)
      }
    }
  }
  return { next, moves, changedWeeks: [...changed].sort((a, b) => a - b), sources: sources.sort() }
}

/** The loaded lifts the weeks after `liveWeek` (this block) hold: the ones whose log is read. */
export function liftsAhead(mesocycle: readonly MesocycleWeek[], liveWeek: number): string[] {
  const live = mesocycle.find(w => w.week_number === liveWeek)
  if (!live) return []
  const names = new Set<string>()
  for (const w of mesocycle) {
    if (w.block_number !== live.block_number || w.week_number <= liveWeek || w.is_deload || w.isCalibrationWeek) continue
    for (const d of w.days) for (const e of d.exercises) if (e.suggested_load_kg != null && e.suggested_load_kg > 0 && e.tier !== 'tier_0_primer') names.add(e.name)
  }
  return [...names]
}

const undoneKey = (profileId: string) => `fitplan_reforecast_undone:${profileId}`
/** An Undo is remembered against the sessions it read: the same log is not re-forecast again; a new session is. */
function undoneFor(profileId: string): string | null { try { return localStorage.getItem(undoneKey(profileId)) } catch { return null } }
function rememberUndone(profileId: string, signature: string): void { try { localStorage.setItem(undoneKey(profileId), signature) } catch { /* this phone keeps nothing */ } }

/** What the sweep did, for the line: the words, and how to put it back. */
export interface AppliedReforecast {
  line: string
  next: MesocycleWeek[]
  /** The weeks as they were before (only the ones it wrote) and as it left them: Undo puts them back while unchanged. */
  before: MesocycleWeek[]
  after: MesocycleWeek[]
  signature: string
}

/**
 * THE SWEEP (App, after a log lands, the day turns or the plan is read): reads each lift's log (strictly: a failed read
 * writes nothing), plans the re-forecast, saves the weeks it wrote, and hands back the line. Nothing when nothing moved,
 * when the plan moved under it while reading, or when he undid this same log's re-forecast.
 */
export async function applyReforecast(params: {
  profileId: string
  profile: UserProfile
  current: () => MesocycleWeek[]
  planCreatedAt: string
  today: string
  /** Today's session counts once it is finished (Finish tapped); before that, the sweep reads up to yesterday, so a
   *  half-done session never moves the plan mid-workout. */
  todayFinished: boolean
  now: Date
}): Promise<AppliedReforecast | null> {
  const { profileId, profile, current, planCreatedAt, today, now } = params
  const mesocycle = current()
  if (mesocycle.length === 0 || !planCreatedAt) return null
  const { addDays } = await import('./session-move')
  // The day before, as a LOCAL calendar date (test:local-dates): today is the app's local date.
  const throughDate = params.todayFinished ? today : addDays(today, -1)
  const { getActiveMesocycleWeek } = await import('./calculations')
  const { getExerciseHistory } = await import('./exercise-history')
  const { getExerciseId } = await import('./exercise-db')
  const { saveMesocycleWeek } = await import('./mesocycle-persistence')
  const liveWeek = getActiveMesocycleWeek(planCreatedAt, now, mesocycle.length)
  const histories = new Map<string, ExerciseHistorySession[]>()
  for (const name of liftsAhead(mesocycle, liveWeek)) {
    histories.set(name, await getExerciseHistory(profileId, getExerciseId(name), 60, { strict: true, localDates: true }))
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
  const plan = planReforecast({ mesocycle, profile, planCreatedAt, liveWeek, today, throughDate, historyFor: n => histories.get(n) ?? [], skip: n => owned.has(n) })
  const line = reforecastLine(plan.moves)
  if (!line || plan.changedWeeks.length === 0) return null
  const signature = plan.sources.join('|')
  if (undoneFor(profileId) === signature) return null
  // The plan as read is the plan written over: an edit landed while the log was read is never overwritten.
  if (current() !== mesocycle) return null
  const after = plan.next.filter(w => plan.changedWeeks.includes(w.week_number))
  await Promise.all(after.map(w => saveMesocycleWeek(profileId, w)))
  return { line, next: plan.next, before: mesocycle.filter(w => plan.changedWeeks.includes(w.week_number)), after, signature }
}

/**
 * UNDO, while the weeks are as the re-forecast left them (his 30 Sep put-back rule): the weeks go back, and this log is
 * not re-forecast again until a new session lands. Returns the plan to adopt, or a sentence when it could not.
 */
export async function undoReforecast(profileId: string, applied: AppliedReforecast, current: MesocycleWeek[]): Promise<{ ok: true; next: MesocycleWeek[]; text: string } | { ok: false; text: string }> {
  const asLeft = applied.after.every(a => JSON.stringify(current.find(w => w.week_number === a.week_number)) === JSON.stringify(a))
  if (!asLeft) return { ok: false, text: 'Your plan has changed since, so there is nothing to put back.' }
  const { saveMesocycleWeek } = await import('./mesocycle-persistence')
  try {
    await Promise.all(applied.before.map(w => saveMesocycleWeek(profileId, w)))
  } catch {
    return { ok: false, text: "That didn't save. Try Undo again." }
  }
  rememberUndone(profileId, applied.signature)
  const back = new Map(applied.before.map(w => [w.week_number, w]))
  return { ok: true, next: current.map(w => back.get(w.week_number) ?? w), text: REFORECAST_UNDONE_LINE }
}

/** THE LINE, in the app's words (new wording, for his sign-off): what moved, from and to, for the first week it moved. */
export function reforecastLine(moves: readonly ReforecastMove[]): string | null {
  if (moves.length === 0) return null
  const say = (m: ReforecastMove) => `${m.name} ${m.fromKg} → ${m.toKg} kg`
  if (moves.length === 1) return `Your next weeks now follow what you lifted: ${say(moves[0])}.`
  const shown = moves.slice(0, 2).map(say).join(', ')
  return `Your next weeks now follow what you lifted: ${moves.length} lifts go up (${shown}${moves.length > 2 ? ', …' : ''}).`
}

const REFORECAST_UNDONE_LINE = 'Put back as it was. It moves again after your next logged session.'
