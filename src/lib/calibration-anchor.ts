// ---------------------------------------------------------------------------
// CALIBRATION WEEK'S ANSWER, WRITTEN INTO THE PLAN.
//
// Ashley, 10 Sep 2026, after training on a calibration week that was too
// light: "if the prescribed weights are too light this week, next week it may
// ramp up a bit but it still won't be enough, and will take a long time to
// get to my actual working weights."
//
// Next week's SESSION was already right — TodayPanel re-anchors to the
// heaviest logged set (test:logged-reanchor). What was wrong was the printed
// program: "See the whole program" kept the formula's numbers until the
// accelerator had three sessions to judge and then OFFERED a re-anchor. So a
// person who did everything right saw next week at ~75kg on one screen and
// 100kg on another, and drew the conclusion above.
//
// HER RULING, 10 Sep 2026: from a calibration week, apply the anchor
// AUTOMATICALLY, once. Every week after keeps the 1 Sep rule — the
// accelerator offers, never applies — because there the worry is rewarding
// chased reps. Calibration week is different in kind: the printed number was
// an admitted guess (the cue says "your heaviest set becomes next week's
// weight"), and the heavier number came from her own fingers answering
// exactly the question the app asked.
//
// Pure core + thin shell. `calibrationAnchorsFor` decides WHAT to re-anchor
// from a week, a day and the day's logged sets, with no I/O, so a gate can
// run it. `applyCalibrationAnchors` is the shell that reads the logs, calls
// the shared patch helper, and saves.
// ---------------------------------------------------------------------------
import { onSheet } from './blueprint-edit'
import type { MesocycleWeek, UserProfile, WorkoutDay, ExerciseSetLog, Exercise } from './types'
import { getActiveMesocycleWeek } from './calculations'
import { getExerciseEntry, getExerciseId } from './exercise-db'
import { isExternallyLoaded, statedCeilingKg, getLoadIncrementKg, categorize, prescribeLoad, DELOAD_LOAD_FRACTION, roundToPlate, loadingMode } from './load-prescription'
import { outgrownWeightKg, sessionRaiseCeilingKg } from './outgrown'
import { setDumbbellRack } from './dumbbell-rack'
import { repsAfterStep } from './reps-first'
import { progressionShape, findWeightStartKg, isSmallLoad } from './progression-engine'
import { lifterContextOf, type LifterContext } from './lifter-context'
import { getSetsForDate, getSetsForDates } from './set-log-store'
import { progressionSets, progressionSetsByDate } from './circuit-sets'
import { writeForApp, type Asked, type Person } from './plan-live'
import './mesocycle-persistence' // (what a plan write is sent through)
import { patchBlockFromLiftedKg, lowerBlockFromKg, type LiftedAnchor } from './beat-target-offer'
import { effortFromRpe } from './lift-effort'
import { sessionForDate, addDays, type SessionMove } from './session-move'
import { getSessionMovesInRange } from './daily-tracking'
import { getLocalDateString } from './dev-clock'
import { readTestedSets, calibratedMaxKg, type RampEvidence, priceFromMaxKg, reserveFromIntensity } from './calibration-ramp'
import { rampHoldsToday, type RampToday } from './ramp-today'
import { rampFactsOn, realRampDayReads, readBlockRampDays, type RampDayReads } from './ramp-done'
import { settleWeekLoads, loadSetByAnotherRoad } from './exercise-plan'

export interface CalibrationAnchor {
  exIndex: number
  exerciseName: string
  plannedKg: number
  liftedKg: number
  /** Set when the weight was worked out from far more reps than asked (outgrown.ts): the heaviest set actually lifted. */
  fromRepsAtKg?: number
  /** Every set at `fromRepsAtKg` was answered Easy: only then does the sentence call them easy (the QA walker, 11 Dec). */
  fromEasySets?: boolean
  /** Set when the testing week said the printed guess was too heavy: next week was LOWERED to `liftedKg`. */
  lowered?: boolean
  /**
   * A set of this lift was called Hard (or fell short of the range): when the implement's step puts next week's row ABOVE
   * `liftedKg`, next week keeps the testing week's rep range rather than the advanced one (the QA walker, 11 Dec 2026).
   */
  hardEvidence?: boolean
  /**
   * What next week's row for this lift reads AFTER the re-anchor, taken from
   * the patched plan itself — the number and the printed string ("~24kg per
   * hand"). Set by planCalibrationAnchors; absent on an anchor that has only
   * been detected, not yet applied.
   *
   * It exists because the sentence used to be built from `liftedKg`, and the
   * plan from a clamped copy of it (test log H18, 9 Oct 2026: "Week 2 now
   * starts Romanian Deadlifts from your 30kg set" over a week 2 that read
   * 24kg per hand, the heaviest dumbbells he had said he owns). A receipt is
   * read off what was written, or it is a second opinion.
   */
  nextWeek?: {
    kg: number
    label: string
    /** True when next week's own number changed — the only thing the sentence may claim. */
    moved: boolean
    /** True when it stopped short of the lifted weight because of a limit the person told us. */
    atStatedLimit: boolean
    /** The testing week's rep range, kept on next week's row because Hard sets were stepped up by the implement. */
    repsHeld?: string
  }
}

/** Reps a loading week leaves in the tank (RPE 8): week 2 is priced at it. */
const TESTING_TARGET_RIR = 2

const repRange = (label: string | undefined | null): [number, number] | null => {
  const n = (label ?? '').match(/\d+/g)?.map(Number).filter(x => x > 0) ?? []
  return n.length === 0 ? null : [Math.min(...n), Math.max(...n)]
}

/**
 * What the testing week's sets say a lift's working weight is, for the week after it. One estimate from every set:
 * the best estimated one-rep max (Epley, the formula every record here uses) with the reps he had left, carried to the
 * top of NEXT week's range with 2 in reserve (the loading weeks' target, 11 Dec 2026). Capped at 10% (20% answered) over the heaviest weight he
 * lifted, the find-your-weight search's own one-session ceiling.
 */
export function testingWeekEvidence(
  mine: ExerciseSetLog[],
  thisRepsLabel: string | undefined | null,
  nextRepsLabel: string | undefined | null,
): { heaviestKg: number; provenKg: number; supportedKg: number | null; tooHeavy: boolean } | null {
  // ONE READER (the lead's review of 3d32785, H1): warm-ups, drops, bodyweight and impossible reps out; ticks "done as
  // prescribed"; the cap over the heaviest lifted. The ramp's later-block max reads the same (calibratedMaxKg).
  const t = readTestedSets(mine, thisRepsLabel)
  if (!t) return null
  const sets = t.sets
  const range1 = repRange(thisRepsLabel)
  const range2 = repRange(nextRepsLabel) ?? range1
  const low1 = range1?.[0] ?? 1
  const low2 = range2?.[0] ?? low1
  const heaviestKg = t.heaviestKg
  const hard = (s: ExerciseSetLog) => effortFromRpe(s.rpe) === 'hard'
  // PROVEN: the heaviest weight lifted for next week's reps. Next week can start there. A Hard set proves two reps fewer than it did (the reps a loading week leaves): 12 at
  // the top of 8-12 and Hard is a good ten, not a weight to come down from (2 Jan 2027: every block's build-up had taken back the step the block before earned).
  // (So does one nobody rated that stopped under the top of its range: the last set of a search is done to where he stopped.)
  const spent = (s: ExerciseSetLog) => hard(s) || (s.rpe == null && range1 != null && s.reps_completed < range1[1])
  const provenKg = sets.filter(s => s.reps_completed - (spent(s) ? TESTING_TARGET_RIR : 0) >= low2).reduce((m, s) => Math.max(m, Number(s.weight_kg)), 0)
  // AN UNTYPED TICK IS "DONE AS PRESCRIBED", NEVER 0-IN-RESERVE EVIDENCE (the lead's review S5, 11 Dec 2026): a tick logs
  // the top of the range (L4), so its reps are the APP'S number, not a count he made. Read as taken to the limit, it
  // priced week 2 off the top of the range (a 40 x 12 tick before a 6-8 week supported about 42). A set at exactly this
  // week's top with no answer is read as a tick (a typed set that happens to match only loses the extrapolation, the safe
  // side): it supports its own weight for next week only when next week asks no more reps, and no more than that.
  const top1 = range1?.[1] ?? null
  const tickSupport = t.tickKg
  const top = range2?.[1] ?? range1?.[1] ?? null
  const ticksCarry = tickSupport > 0 && top != null && top1 != null && top <= top1 ? tickSupport : null
  const e1rm = t.e1rmKg
  // PRICED AT THE LOADING WEEKS' TARGET, 2 IN RESERVE (Builder B4, 11 Dec 2026, the audit's L7): the estimate is taken to
  // the top of next week's range PLUS the 2 reps a loading week leaves, the effort the plan's own numbers aim at. The
  // cap over the heaviest set (readTestedSets) is 1.1 when no set carries his answer and 1.2 where he answered "How was
  // set 1?" with nothing Hard (S5). One session's ceiling (sessionRaiseCeilingKg) is applied by the caller.
  const fromSets = top == null || e1rm == null ? null : Math.floor((top === 1 ? e1rm : e1rm / (1 + (top + TESTING_TARGET_RIR) / 30)) * 2) / 2
  const carried = fromSets == null && ticksCarry == null ? null : Math.max(fromSets ?? 0, ticksCarry ?? 0)
  const supportedKg = carried == null ? null : Math.min(carried, t.capKg)
  // TOO HEAVY: a set he called Hard, a set short of the range, or a session he chose to lift lighter than printed is
  // the caller's to compare (it knows the printed number).
  const tooHeavy = sets.some(s => hard(s) || s.reps_completed < low1)
  return { heaviestKg, provenKg, supportedKg, tooHeavy }
}

/**
 * WHERE A SESSION'S SETS ARE A TEST (calibration-ramp.ts, Builder B5g, 12 Dec 2026): every slot of the testing week, and
 * at a later block start the main lift carrying the block's calibration ramp (his 12 Dec "Go with the build-up in the
 * session": its answer re-anchors the block in place of the block-start offer) WHEN THE RAMP HELD THAT DAY (the lead's
 * review of 3d32785, H2: ramp-today.ts, the card's own question; a layoff-eased session, a joint flagged since, pregnancy,
 * a profile not read never re-anchor, and never lower, a block). Nothing else.
 */
export type RampHolds = (ex: Exercise) => boolean
/** Not known: a block ramp is not a test (fails safe). Callers that know the day pass rampHoldsToday. */
const RAMP_NOT_KNOWN: RampHolds = () => false

/** What Finish (and the summary's preview) knew of the day, from the card (ramp-today.ts RampToday, items 1-2). */
export interface RampFinishFacts {
  liftEased: (name: string) => boolean | null
  /** The ease-off read behind the profile landed. False: not known, no ramp holds. */
  adaptationsKnown: boolean
}
const RAMP_FACTS_NOT_KNOWN: RampFinishFacts = { liftEased: () => null, adaptationsKnown: false }
function slotTests(week: MesocycleWeek, ex: Exercise, holds: RampHolds): boolean {
  return !!week.isCalibrationWeek || (ex.calibration_ramp === 'block' && holds(ex))
}
function testsOn(week: MesocycleWeek, day: WorkoutDay, holds: RampHolds): boolean {
  return day.exercises.some(ex => slotTests(week, ex, holds))
}

/**
 * Which lifts on this day earned a re-anchor UP: externally loaded, prescribed a number, and the sets say more than
 * that number. Read from what the sets PROVE for next week's reps (a heavy triple is not a weight for ten, and a set
 * he called Hard is not a working weight), or what they support worked through the reps he had left. Warm-ups and
 * bodyweight rows never count. A lift its sets say is too heavy is `calibrationLowersFor`'s.
 */
export function calibrationAnchorsFor(
  week: MesocycleWeek | undefined,
  day: WorkoutDay | undefined,
  sets: ExerciseSetLog[],
  nextSlot: (exIndex: number) => Exercise | undefined = () => undefined,
  /** Who is lifting (lifter-context.ts): absent is not known, and one step is the most week 2 moves (S1, S6). */
  lifter: LifterContext | null = null,
  /** Whether a block ramp held that day (H2). Absent: not known, so a block ramp is no test. */
  holds: RampHolds = RAMP_NOT_KNOWN,
): CalibrationAnchor[] {
  if (!week || !day || !testsOn(week, day, holds)) return []
  const working = sets.filter(s => !s.is_warmup && !s.is_bodyweight && Number(s.weight_kg) > 0)
  const out: CalibrationAnchor[] = []
  day.exercises.forEach((ex, exIndex) => {
    if (ex.suggested_load_kg == null || !slotTests(week, ex, holds)) return
    const entry = getExerciseEntry(ex.name)
    // A WARM-UP MOVE IS NOT A TEST (24 Nov 2026): its weight is a dose priced from the person (warmup.ts).
    if (!entry || !isExternallyLoaded(entry) || entry.mechanics_tier === 'primer') return
    const id = getExerciseId(ex.name)
    const mine = working.filter(s => (s.exercise_id ?? getExerciseId(s.exercise_name)) === id)
    const ev = testingWeekEvidence(mine, ex.reps, nextSlot(exIndex)?.reps ?? ex.reps)
    if (!ev) return
    // THE SAME WEIGHT FOR FAR MORE REPS THAN ASKED IS A HEAVIER WEIGHT (18 Nov 2026, outgrown.ts): 40 kg x 20 against
    // 8-12 used to anchor nothing, because only a heavier number counted. Read from the sets at the heaviest weight.
    const range = repRange(ex.reps)
    const lifted = ev.heaviestKg
    const atLifted = mine.filter(s => Number(s.weight_kg) === lifted)
    const atTop = atLifted.map(s => s.reps_completed)
    // ONE SESSION'S CEILING (the lead's review S6): the week after the testing week moves no further from the heaviest
    // tested weight than one session moves a lift on the card, and one step for a lifter barred from catching up.
    const step = getLoadIncrementKg(entry, categorize(entry), lifted)
    const shape = progressionShape(ex.name, lifter ?? {})
    const outgrown = range && range[1] > range[0] && !mine.some(s => Number(s.weight_kg) === lifted && effortFromRpe(s.rpe) === 'hard')
      ? outgrownWeightKg(lifted, atTop, range[0], range[1], step, shape)
      : null
    // EVERY SET AT THE HEAVIEST WEIGHT CALLED EASY MOVES WEEK 2 UP A STEP (the lead's QA walker, 11 Dec 2026; CSCS, the
    // lead's): 10 kg x 15 three times, each "Easy", carried to week 2's 14-17 at 2 in reserve, worked out at 10 kg again,
    // while the card's find-your-weight session started at 12. "Easy" is four or more reps left, a lower bound on what he
    // has, so the read off it is the low side; a testing week is a search, and the next session's first set re-tests it.
    // ONE READER: the card's own find-your-weight start (findWeightStartKg: 10%, never less than one step), inside the same
    // one-session ceiling the card applies, and only from sets that reached the range's bottom.
    const allEasy = atLifted.length > 0 && atLifted.every(x => effortFromRpe(x.rpe) === 'easy' && (range == null || x.reps_completed >= range[0]))
    // ...AND SO DOES A SEARCH THAT RAN OUT OF SETS (1 Jan 2027, docs/plans/sim-lived.md fault 5): "How was set N?" is asked above the next set, so
    // the last one is never rated. Easy at 8 kg, Easy at 10, then every rep of the range at 12 is no weight found: with every answer he gave an
    // Easy, and the last set done to the top of the range (or past it), week 2 opens where the next set would have gone. Nothing new is asked.
    // Only where week 2 asks no more reps than that set did: more weight and more reps at once is two rises on one guess.
    const inOrder = [...mine].sort((x, y) => x.set_number - y.set_number), rated = inOrder.slice(0, -1), lastSet = inOrder[inOrder.length - 1]
    const nextTop = repRange(nextSlot(exIndex)?.reps ?? ex.reps)?.[1] ?? Infinity
    const ranOut = range != null && lastSet.reps_completed >= nextTop && rated.length >= 2 && rated.every(x => effortFromRpe(x.rpe) === 'easy' && x.reps_completed >= range[1]) && lastSet.rpe == null && Number(lastSet.weight_kg) === lifted && lastSet.reps_completed >= range[1]
    // (A light weight whose next step is half as much again: only where the reps he showed, with the five left that Easy means here, still make the bottom of next week's range there, or two under it.)
    const start = findWeightStartKg(lifted, ex.name), asked = repRange(nextSlot(exIndex)?.reps ?? ex.reps)?.[0] ?? 0
    const easyFloor = (allEasy || ranOut) && (!isSmallLoad(lifted, ex.name) || repsAfterStep(lifted, Math.min(...atTop), 5, start) >= asked - 2) ? start : 0
    // ALL EASY: NO SEPARATE "FULL ESTIMATE" ROUTE (17 Dec 2026 step 4, REMOVED 18 Dec 2026 on the lead's review; CSCS, the
    // lead's). Job 1 set week 2 at the testing discount taken off the PRINTED weight, outside the one-session ceiling.
    // The review held it to what he LIFTED and never past one session's move (sessionRaiseCeilingKg). Built that way and
    // mutation-tested, the route was inert: easyFloor above already lifts an all-Easy lift to min(+10% or a step, one
    // session's move), which is never below a discount-off figure capped at the same move. Measured by mutation: taking
    // its "lifted" read, its estimate cap or its floor guard out changed nothing; only removing the session cap did. One
    // mechanism, not two: week 2 after an all-Easy testing week is one session's move up (bench 70 -> 72.5, squat
    // 100 -> 110), from what he lifted, never the discount taken off the printed number.
    const worth = Math.min(Math.max(ev.provenKg, outgrown ?? 0, ev.supportedKg ?? 0, easyFloor), Math.max(ev.provenKg, sessionRaiseCeilingKg(lifted, step, shape)))
    // (Worked out to within a plate of what he lifted, it is what he lifted.)
    const up = !ev.tooHeavy && roundToPlate(worth, loadingMode(entry)) === lifted ? lifted : worth
    // EVIDENCE IS USED ONCE (18 Nov 2026): a weight this slot was already anchored from does not anchor again.
    if (up > Math.max(ex.suggested_load_kg, ex.calibration_anchored_kg ?? 0)) {
      out.push({ exIndex, exerciseName: ex.name, plannedKg: ex.suggested_load_kg, liftedKg: up, ...(ev.tooHeavy ? { hardEvidence: true } : {}), ...(up > ev.provenKg && up !== lifted ? { fromRepsAtKg: lifted, fromEasySets: atLifted.length > 0 && atLifted.every(x => effortFromRpe(x.rpe) === 'easy') } : {}) })
    }
  })
  return out
}

/**
 * Which lifts the testing week says were printed TOO HEAVY for the week after it (24 Nov 2026): a set he called
 * Hard, a set short of the range, or the heaviest set lighter than printed, AND what the sets support for next week's
 * reps is under next week's printed number. The anchor's `liftedKg` is what next week becomes. A lift that earned an
 * anchor up is never also lowered.
 */
export function calibrationLowersFor(
  week: MesocycleWeek | undefined,
  day: WorkoutDay | undefined,
  sets: ExerciseSetLog[],
  nextSlot: (exIndex: number) => Exercise | undefined,
  lifter: LifterContext | null = null,
  holds: RampHolds = RAMP_NOT_KNOWN,
): (CalibrationAnchor & { fromKg: number })[] {
  if (!week || !day || !testsOn(week, day, holds)) return []
  const working = sets.filter(s => !s.is_warmup && !s.is_bodyweight && Number(s.weight_kg) > 0)
  // AN ANCHOR "UP" THAT DOES NOT REACH NEXT WEEK'S NUMBER IS NOT ONE (3 Dec 2026): since the testing week starts at
  // 0.85 of the estimate, a set he called Hard at the guess can support a little over the guess and still well under
  // next week's step (his bench: 47.5 Hard x 13 supports 48, week 2 printed 52.5). That must lower week 2, not leave it.
  const ups = new Set(calibrationAnchorsFor(week, day, sets, nextSlot, lifter, holds)
    .filter(a => a.liftedKg >= (nextSlot(a.exIndex)?.suggested_load_kg ?? 0)).map(a => a.exIndex))
  const out: (CalibrationAnchor & { fromKg: number })[] = []
  day.exercises.forEach((ex, exIndex) => {
    if (ex.suggested_load_kg == null || ups.has(exIndex) || !slotTests(week, ex, holds)) return
    const next = nextSlot(exIndex)
    if (next?.suggested_load_kg == null || next.name !== ex.name) return
    const entry = getExerciseEntry(ex.name)
    // A WARM-UP MOVE IS NOT A TEST (24 Nov 2026): its weight is a dose priced from the person (warmup.ts).
    if (!entry || !isExternallyLoaded(entry) || entry.mechanics_tier === 'primer') return
    const id = getExerciseId(ex.name)
    const ev = testingWeekEvidence(working.filter(s => (s.exercise_id ?? getExerciseId(s.exercise_name)) === id), ex.reps, next.reps)
    // A LIGHTER CHOICE LOWERS THE BLOCK WITH NO TYPED REPS TOO (the lead's review of 8893e70, item 2; the 24 Nov rule): a
    // tick-only session has no supported figure on a rising range (S5 reads a tick as done as prescribed, never past it),
    // and that switched the rule off. The weight he CHOSE and finished (provenKg) still says where week 2 starts.
    if (!ev || (ev.supportedKg == null && !(ev.provenKg > 0))) return
    if (!ev.tooHeavy && !(ev.heaviestKg < ex.suggested_load_kg)) return
    const to = Math.max(ev.provenKg, ev.supportedKg ?? 0)
    // EVIDENCE IS USED ONCE: the same sets lower the block once, however often the plan is read (a ratio applied on
    // every read would shrink it each time rounding left it above `to`).
    if (!(to > 0) || to >= next.suggested_load_kg || ex.calibration_anchored_kg === to) return
    out.push({ exIndex, exerciseName: ex.name, plannedKg: next.suggested_load_kg, liftedKg: to, fromKg: next.suggested_load_kg, lowered: true, ...(ev.tooHeavy ? { hardEvidence: true } : {}) })
  })
  return out
}

/**
 * The sentence the app says about it, in the coach's voice rather than a
 * receipt — or null when there is nothing true to say.
 *
 * IT SAYS WHAT NEXT WEEK NOW READS. For a lift written at the weight that was
 * lifted that is the old sentence unchanged ("from your 30kg set"). Where the
 * plan stopped short of it, the number quoted is the one on the plan, and when
 * the reason is a limit the person gave us, it says so. A lift whose next week
 * did not move is not mentioned at all, and if none moved there is no
 * sentence: "now starts" over an unchanged number is a claim, not a receipt.
 */
export function calibrationAnchorMessage(nextWeekNumber: number, applied: CalibrationAnchor[]): string | null {
  // An anchor with no `nextWeek` was applied by an older caller that did not
  // read the plan back; it keeps the original wording rather than vanishing.
  const told = applied.filter(a => a.nextWeek == null || a.nextWeek.moved)
  if (told.length === 0) return null
  const parts = told.map(a => {
    const n = a.nextWeek
    // Hard sets held at their weight: the sentence says the weight and that the reps stay (never "from your 5kg set").
    if (n?.repsHeld) return `${a.exerciseName} at ${n.label.replace(/^~/, '')} for ${n.repsHeld} again, from how your sets went`
    // Lowered: the guess was too heavy, and the sentence says next week's number and where it came from.
    if (a.lowered) return `${a.exerciseName} at ${(n?.label ?? `${a.liftedKg}kg`).replace(/^~/, '')}, from how your sets went`
    // Worked out from reps: the sentence names what he lifted, never a set he did not do.
    if (a.fromRepsAtKg != null && (!n || n.kg >= a.liftedKg)) return `${a.exerciseName} at ${a.liftedKg}kg, from your ${a.fromEasySets ? 'easy ' : ''}sets at ${a.fromRepsAtKg}kg`
    if (!n || n.kg >= a.liftedKg) return `${a.exerciseName} from your ${a.liftedKg}kg set`
    const label = n.label.replace(/^~/, '')
    return n.atStatedLimit
      ? `${a.exerciseName} at ${label}, the heaviest you've told me you have`
      : `${a.exerciseName} at ${label}`
  })
  const list = parts.length <= 2
    ? parts.join(' and ')
    : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
  return `Week ${nextWeekNumber} now starts ${list} — not the ${told.length === 1 ? 'guess' : 'guesses'} it was printed with.`
}

export interface CalibrationAnchorPlan {
  next: MesocycleWeek[]
  applied: CalibrationAnchor[]
  /** The weeks whose stored rows changed — the shell saves exactly these and nothing else. */
  changedWeeks: MesocycleWeek[]
  nextWeekNumber: number | null
}

const NOTHING = (mesocycle: MesocycleWeek[]): CalibrationAnchorPlan =>
  ({ next: mesocycle, applied: [], changedWeeks: [], nextWeekNumber: null })

/**
 * The whole decision, with no I/O: given the plan, the week the session fell
 * in, the day and its logged sets, which weeks change and to what. Only weeks
 * AFTER the calibration week in the same block are rewritten — the week she
 * just trained stays as the record of what was printed. Never downward: the
 * shared patch helper leaves any week already at or above the lifted number
 * alone.
 */
function planBlockAnchors(
  mesocycle: MesocycleWeek[],
  profile: UserProfile,
  weekNumber: number,
  dayName: string,
  sets: ExerciseSetLog[],
  holds: RampHolds,
): CalibrationAnchorPlan {
  const week = mesocycle.find(w => w.week_number === weekNumber)
  const day = week?.days.find(d => d.day === dayName)
  // Next week's row for the same lift: its reps say what the testing week's sets are read against, and its number is
  // what a too-heavy guess is lowered from.
  const nextDay = mesocycle.find(w => w.week_number === weekNumber + 1 && w.block_number === week?.block_number)?.days.find(d => d.day === dayName)
  const nextSlot = (i: number) => (nextDay?.exercises[i]?.name === day?.exercises[i]?.name ? nextDay?.exercises[i] : undefined)
  const lifter = lifterContextOf(profile)
  const lowers = calibrationLowersFor(week, day, sets, nextSlot, lifter, holds)
  const anchors: CalibrationAnchor[] = [...calibrationAnchorsFor(week, day, sets, nextSlot, lifter, holds).filter(a => !lowers.some(l => l.exIndex === a.exIndex)), ...lowers]
  if (!week || anchors.length === 0) return NOTHING(mesocycle)

  const blockNumber = week.block_number ?? 1
  const fromWeekInBlock = (week.week_in_block ?? 1) + 1
  // STAMP THE EVIDENCE on the testing week's own slots, whether or not a later week then moves: the same sets must
  // not write the plan again on a later read (see `calibration_anchored_kg`). The slot's printed number is untouched.
  let next = mesocycle.map(w => w.week_number !== weekNumber ? w : {
    ...w,
    days: w.days.map(d => d.day !== dayName ? d : {
      ...d,
      exercises: d.exercises.map((e, i) => {
        const a = anchors.find(x => x.exIndex === i)
        return a ? { ...e, calibration_anchored_kg: a.liftedKg } : e
      }),
    }),
  })
  const stamped = next
  const applied: CalibrationAnchor[] = []
  for (const a of anchors) {
    const anchor: LiftedAnchor = { blockNumber, dayName, exIndex: a.exIndex, exerciseName: a.exerciseName, liftedKg: a.liftedKg, fromWeekInBlock }
    const r = a.lowered
      ? lowerBlockFromKg(next, profile, { ...anchor, fromKg: (a as CalibrationAnchor & { fromKg: number }).fromKg })
      : patchBlockFromLiftedKg(next, profile, anchor)
    // A find-your-weight mark cleared with no number moved is kept, and says nothing (B5f).
    if (!r.patched) { if ('unmarked' in r && r.unmarked) next = r.next; continue }
    // READ THE RECEIPT OFF THE PLAN. Next week's row, before and after.
    const slotIn = (plan: MesocycleWeek[]) => plan
      .find(w => w.week_number === weekNumber + 1)?.days.find(d => d.day === dayName)?.exercises[a.exIndex]
    const before = slotIn(next)
    let after = slotIn(r.next)
    next = r.next
    // HARD SETS AND A STEP THAT LANDS ABOVE THEM KEEP THE TESTED REPS (the lead's QA walker, 11 Dec 2026; CSCS, mine): 6 kg
    // curls x 12 three times, each Hard on a 12-15 range, support about 5 kg for week 2's 14-17, and the dumbbell rack's
    // step put week 2 back at 6 kg for MORE reps than were Hard. Where the implement cannot go lower than what the sets
    // support without a big jump, the coach's answer is the same weight for the same reps again: week 2's row keeps the
    // testing week's range (more reps at a weight just called Hard is the one move that is wrong). Week 2 only.
    const tested = day?.exercises[a.exIndex]?.reps
    if (a.hardEvidence && after?.suggested_load_kg != null && after.suggested_load_kg > a.liftedKg && tested && after.reps !== tested) {
      const held = { ...after, reps: tested }
      next = next.map(w => w.week_number !== weekNumber + 1 ? w : {
        ...w, days: w.days.map(d => d.day !== dayName ? d : { ...d, exercises: d.exercises.map((e, i) => (i === a.exIndex ? held : e)) }),
      })
      after = held
    }
    const entry = getExerciseEntry(a.exerciseName)
    const stated = entry ? statedCeilingKg(entry, profile) : null
    applied.push(after?.suggested_load_kg == null ? a : {
      ...a,
      nextWeek: {
        kg: after.suggested_load_kg,
        label: after.suggested_load ?? `${after.suggested_load_kg}kg`,
        moved: after.suggested_load_kg !== before?.suggested_load_kg || after.reps !== before?.reps,
        ...(after.reps !== before?.reps ? { repsHeld: after.reps } : {}),
        atStatedLimit: !a.lowered && stated != null && after.suggested_load_kg < a.liftedKg && after.suggested_load_kg >= stated,
      },
    })
  }
  // Untouched weeks keep their identity through the patch helper's map, so
  // "what changed" is exactly the weeks that are no longer the same object.
  // With nothing applied that is the testing week alone, carrying its stamp.
  const changedWeeks = next.filter((w, i) => w !== mesocycle[i])
  if (applied.length === 0) return { next: stamped, applied: [], changedWeeks, nextWeekNumber: null }
  return { next, applied, changedWeeks, nextWeekNumber: weekNumber + 1 }
}

/**
 * The whole decision, with no I/O: the block's anchors (planBlockAnchors) and then, for a lift that carried the calibration
 * ramp, every later block priced from what its sets proved (laterBlocksFollowTheRamp).
 */
export function planCalibrationAnchors(
  mesocycle: MesocycleWeek[],
  profile: UserProfile,
  weekNumber: number,
  dayName: string,
  sets: ExerciseSetLog[],
  /**
   * What the card knew about the day (M1, and the lead's re-review of f88f3f0, items 1-2): per lift, whether the card
   * eased it (the whole break or its own gap; null: not known), and whether the ease-off read behind `profile` landed.
   * `profile` must be the profile the card used (poolProfile, ease-offs laid over). Absent: not known, so no ramp counts
   * as having held: no block re-anchor, no later block priced.
   */
  day: RampFinishFacts = RAMP_FACTS_NOT_KNOWN,
): CalibrationAnchorPlan {
  setDumbbellRack(profile)
  const week = mesocycle.find(w => w.week_number === weekNumber)
  const holds: RampHolds = ex => rampHoldsToday(ex, { isDeload: !!week?.is_deload, liftEased: day.liftEased, profile: day.adaptationsKnown ? profile : null })
  const r = planBlockAnchors(mesocycle, profile, weekNumber, dayName, sets, holds)
  const later = laterBlocksFollowTheRamp(r.next, profile, weekNumber, dayName, sets, holds)
  if (later === r.next) return r
  return { ...r, next: later, changedWeeks: later.filter((w, i) => w !== mesocycle[i]) }
}

/**
 * THE PRINTED PLAN FOLLOWS THE RAMP (calibration-ramp.ts item 4, Builder B5g, 12 Dec 2026; Decision 1's printed-plan half,
 * his 11 Dec approval). Once a ramp lift has an estimated max from its logged sets (calibratedMaxKg, read from the log,
 * never stored), every week of every LATER block prices that lift from it at the week's own reps and effort, not from
 * the standards table, so his 3 Dec "never past the estimate" no longer holds it. Still at most one session's move a week
 * (sessionRaiseCeilingKg, from the week before, the lifter's own shape), and every kit ceiling (prescribeLoad's forced
 * door, the same one the block patch uses); a deload is the deload fraction of the loading week before it. The ramp's
 * own block is the anchors' (planBlockAnchors). Not for a lift an exclusion now covers (a joint flagged since, a lifter
 * barred from catch-up, late pregnancy on today's profile). Returns the same array when nothing moved.
 */
function laterBlocksFollowTheRamp(
  mesocycle: MesocycleWeek[],
  profile: UserProfile,
  weekNumber: number,
  dayName: string,
  sets: ExerciseSetLog[],
  holds: RampHolds,
): MesocycleWeek[] {
  const week = mesocycle.find(w => w.week_number === weekNumber)
  const day = week?.days.find(d => d.day === dayName)
  if (!week || !day) return mesocycle
  const lifter = lifterContextOf(profile)
  const working = sets.filter(s => !s.is_warmup && !s.is_bodyweight && Number(s.weight_kg) > 0)
  let next = mesocycle
  for (const ex of day.exercises) {
    // The light ramp's later blocks are never priced from it (the lead's ruling: item 4 does not apply; his 3 Dec clamp).
    if (ex.calibration_ramp !== 'first' && ex.calibration_ramp !== 'block') continue
    // THE SAME QUESTION THE CARD ASKED (H2/M1): a ramp that did not hold that day prices nothing.
    if (!holds(ex)) continue
    const id = getExerciseId(ex.name)
    // THE SAME READER AS THE TESTING WEEK'S (H1): drops, impossible reps and untyped ticks read as block 1 reads them.
    const evidence = calibratedMaxKg(working.filter(s => (s.exercise_id ?? getExerciseId(s.exercise_name)) === id), ex.reps)
    if (evidence == null) continue
    // EVIDENCE IS USED ONCE (the lead's review of 3d32785, M5; the calibration_anchored_kg pattern): the same max never
    // prices the later blocks a second time, so a week changed since (by him or another road) is left standing.
    const stamp = Math.round(evidence.maxKg * 100) / 100
    if (ex.ramp_priced_max_kg === stamp) continue
    next = priceLaterBlocksFromMax(next, profile, ex.name, evidence, week.block_number ?? 1, lifter)
    next = next.map(w => w.week_number !== weekNumber ? w : {
      ...w,
      days: w.days.map(d => d.day !== dayName ? d : { ...d, exercises: d.exercises.map(e => (e.name === ex.name && e.calibration_ramp === ex.calibration_ramp ? { ...e, ramp_priced_max_kg: stamp } : e)) }),
    })
  }
  return next
}

/** Every week after `afterBlock`, the lift priced from `maxKg` (laterBlocksFollowTheRamp). Pure; same array when nothing moved. */
export function priceLaterBlocksFromMax(
  mesocycle: MesocycleWeek[],
  profile: UserProfile,
  exerciseName: string,
  evidence: RampEvidence,
  afterBlock: number,
  lifter: LifterContext | null,
): MesocycleWeek[] {
  const { maxKg, ceilingKg } = evidence
  const entry = getExerciseEntry(exerciseName)
  if (!entry || !(maxKg > 0)) return mesocycle
  const shape = progressionShape(exerciseName, lifter ?? {})
  const ordered = [...mesocycle].sort((a, b) => a.week_number - b.week_number)
  // The week before the first later block: the lift's last LOADING number in the ramp's own block or before it.
  let prevKg: number | null = null
  for (const w of ordered) {
    if ((w.block_number ?? 1) > afterBlock || w.is_deload) continue
    for (const d of w.days) for (const e of d.exercises) if (e.name === exerciseName && e.suggested_load_kg != null) prevKg = e.suggested_load_kg
  }
  const byNumber = new Map<number, MesocycleWeek>()
  let moved = false
  for (const w of ordered) {
    if ((w.block_number ?? 1) <= afterBlock) continue
    let weekKg: number | null = null
    // A row another road decided is left as it is (M5): his own weight for the week, a weight written from what he
    // LIFTED (an anchor, the block offer, a lowering: load_from_log), a block-review hold.
    const otherRoad = loadSetByAnotherRoad
    const days = w.days.map(d => {
      let dayMoved = false
      const exercises = d.exercises.map(e => {
        if (e.name !== exerciseName || e.suggested_load_kg == null) return e
        if (otherRoad(e)) { if (!w.is_deload) weekKg = weekKg == null ? e.suggested_load_kg : Math.min(weekKg, e.suggested_load_kg); return e }
        let targetKg: number | null
        if (w.is_deload) {
          targetKg = prevKg != null ? prevKg * DELOAD_LOAD_FRACTION : null
        } else {
          targetKg = priceFromMaxKg(maxKg, e.reps, reserveFromIntensity(e.intensity))
          // Never past the cap over what he lifted (readTestedSets: 1.1x, 1.2x answered), at any week's reps (H1).
          if (targetKg != null) targetKg = Math.min(targetKg, ceilingKg)
          if (targetKg != null && prevKg != null) {
            targetKg = Math.min(targetKg, sessionRaiseCeilingKg(prevKg, getLoadIncrementKg(entry, categorize(entry), prevKg), shape))
          }
        }
        if (targetKg == null) return e
        const load = prescribeLoad(entry, profile, {
          targetRpeLabel: e.intensity || '', isFirstBlock: false, sets: e.sets, repRangeLabel: e.reps, forceStartingWeightKg: targetKg,
        })
        if (load.starting_weight_kg == null) return e
        // AN ESTIMATE, NEVER HISTORY (the lead's review of 3d32785, M2): its own source, so the coach calls it an estimate
        // and the coherence clamps (below) still keep it in proportion; a kit ceiling records its hold (load.hold).
        const priced: Exercise = {
          ...e,
          suggested_load: load.display,
          suggested_load_kg: load.starting_weight_kg,
          per_set_load: load.per_set,
          load_guidance: load.basis,
          load_hold: load.hold ?? undefined,
          load_source: 'ramp_estimate',
          load_from_log: undefined,
        }
        if (priced.suggested_load_kg === e.suggested_load_kg && e.load_source === 'ramp_estimate') return e
        dayMoved = true
        return priced
      })
      return dayMoved ? { ...d, exercises } : d
    })
    // INSIDE THE CLAMPS (M2), THE SAME SETTLE AS GENERATION (the lead's re-review of f88f3f0, item 3; his third review, C):
    // settleWeekLoads (one weight per prescription, then the coherence clamps, until nothing moves) over a copy of the
    // WHOLE repriced week, so a lowering that crosses days is kept too. The repriced lift takes the settle's answer; ANY
    // OTHER LIFT it LOWERS takes the lowering (CSCS: when the ramp proved the main lift lighter, the accessories held
    // against it come down with it). ONLY EVER LOWERING: raised answers are ignored, and a weight he set or lifted is the
    // passes' own to leave. A lowering's hold is the one the settle wrote for it ('matched', 'coherence'); a hold the lift
    // already carried ('ceiling', 'stated_limit') no longer explains the number, so it becomes 'coherence'.
    const touched = days.some((d, di) => d !== w.days[di])
    const clamped: WorkoutDay[] = JSON.parse(JSON.stringify(days))
    // (A week from the session sheet is priced from one table and holds its lifts in step by itself: settle-week.ts leaves it alone too.)
    if (touched && !days.some(onSheet)) settleWeekLoads(clamped)
    // A 'matched' row the settle lowers again is still matched (the lead's review of 158d55b, item 5): its number still
    // comes from the one-weight rule, so it keeps that word; only a hold the settle did not write becomes 'coherence'.
    const loweredHold = (e: Exercise, c: Exercise): Exercise['load_hold'] =>
      (c.load_hold && (c.load_hold !== e.load_hold || c.load_hold === 'matched') ? c.load_hold : 'coherence')
    const settled = !touched ? days : days.map((d, di) => {
      let dayMoved = d !== w.days[di]
      const exercises = d.exercises.map((e, ei) => {
        const c = clamped[di].exercises[ei]
        if (e.name === exerciseName) {
          if (e.load_source !== 'ramp_estimate' || e === w.days[di].exercises[ei]) return e
          if (c.suggested_load_kg === e.suggested_load_kg) return e
          return { ...e, suggested_load: c.suggested_load, suggested_load_kg: c.suggested_load_kg, per_set_load: c.per_set_load,
            load_hold: c.suggested_load_kg != null && e.suggested_load_kg != null && c.suggested_load_kg < e.suggested_load_kg ? loweredHold(e, c) : c.load_hold }
        }
        if (e.suggested_load_kg == null || c.suggested_load_kg == null || !(c.suggested_load_kg < e.suggested_load_kg)) return e
        // A ROW ANOTHER ROAD SET IS LEFT AS IT IS (the lead's review of 158d55b, item 2), as the coherence clamp leaves his
        // own weight: what he lifted (load_from_log: an anchor, the block offer, lowerBlockFromKg), a block-review hold
        // (writeBlockWeight's note). The one-weight pass would otherwise lower it to match, and relabel its hold.
        if (otherRoad(e)) return e
        dayMoved = true
        return { ...e, suggested_load: c.suggested_load, suggested_load_kg: c.suggested_load_kg, per_set_load: c.per_set_load, load_hold: loweredHold(e, c) }
      })
      return dayMoved ? { ...d, exercises } : d
    })
    for (const d of settled) for (const e of d.exercises) {
      if (e.name === exerciseName && e.suggested_load_kg != null && !w.is_deload && !otherRoad(e)) weekKg = weekKg == null ? e.suggested_load_kg : Math.min(weekKg, e.suggested_load_kg)
    }
    if (weekKg != null) prevKg = weekKg
    if (settled.some((d, i) => d !== w.days[i])) { moved = true; byNumber.set(w.week_number, { ...w, days: settled }) }
  }
  return moved ? mesocycle.map(w => byNumber.get(w.week_number) ?? w) : mesocycle
}

/** One testing-week date: the session run on it (moves taken into account) and the sets logged on it. */
export interface CalibrationDay { date: string; dayName: string; sets: ExerciseSetLog[] }

/**
 * EVERY WAY A TESTING-WEEK SESSION CAN BE LOGGED REACHES THE PLAN (18 Nov 2026, docs/plans/weights-leftovers-2026-11-18.md §4).
 *
 * Until now only the Finish button anchored. A session closed by the six-hour window, logged through "I did it, not
 * in the app", logged by the coach, or added to after Finish left the printed plan on the estimate while today's card
 * read the logs: the two screens his 10 Sep ruling exists to keep agreeing. This folds the SAME decision over each
 * testing-week date that has passed, so there is still one rule. Pure: the shell below reads the dates and the sets.
 */
export function planCalibrationSweep(
  mesocycle: MesocycleWeek[],
  profile: UserProfile,
  weekNumber: number,
  days: CalibrationDay[],
): CalibrationAnchorPlan {
  let next = mesocycle
  const applied: CalibrationAnchor[] = []
  for (const d of days) {
    const r = planCalibrationAnchors(next, profile, weekNumber, d.dayName, d.sets)
    next = r.next
    applied.push(...r.applied)
  }
  const changedWeeks = next.filter((w, i) => w !== mesocycle[i])
  return { next, applied, changedWeeks, nextWeekNumber: applied.length > 0 ? weekNumber + 1 : null }
}

/**
 * Which dates the sweep reads: the testing week's own dates that are BEFORE today. Today is the Finish button's (a
 * testing session works up to its heaviest set, and anchoring from a set half-way up would announce the wrong
 * number twice). Empty once the plan has left the testing week's block: every week it could write is behind him.
 */
export function calibrationSweepDates(
  mesocycle: MesocycleWeek[],
  planCreatedAt: string | undefined,
  today: string,
): { weekNumber: number; dates: string[] } | null {
  const week = mesocycle.find(w => w.isCalibrationWeek)
  if (!week || !planCreatedAt) return null
  const total = mesocycle.length || 4
  const weekOf = (date: string) => getActiveMesocycleWeek(planCreatedAt, new Date(`${date}T12:00:00`), total)
  const nowWeek = mesocycle.find(w => w.week_number === weekOf(today))
  if (!nowWeek || (nowWeek.block_number ?? 1) !== (week.block_number ?? 1)) return null
  const start = getLocalDateString(new Date(planCreatedAt))
  const dates: string[] = []
  // Two weeks from the plan's first day covers the testing week wherever the week boundary falls.
  for (let i = 0; i < 14; i++) {
    const date = addDays(start, i)
    if (date >= today) break
    if (weekOf(date) === week.week_number) dates.push(date)
  }
  return dates.length > 0 ? { weekNumber: week.week_number, dates } : null
}

/**
 * Whether a date falls in the plan's testing week. A session logged then wrote its weights into the weeks after it
 * (the Finish and the sweep above), and deleting the session does not take them back out: the delete confirm says so.
 */
export function isTestingWeekDate(mesocycle: MesocycleWeek[] | undefined, planCreatedAt: string | undefined, date: string): boolean {
  const week = mesocycle?.find(w => w.isCalibrationWeek)
  if (!week || !planCreatedAt || !mesocycle) return false
  return getActiveMesocycleWeek(planCreatedAt, new Date(`${date}T12:00:00`), mesocycle.length || 4) === week.week_number
}

// WHICH DATES A BLOCK RAMP'S SWEEP READS, and which date is a lift's ramp session: ramp-done.ts (one definition for the
// sweep and the block-start offer, Builder B7's review).
export { blockRampSweepDates } from './ramp-done'

/**
 * THE BLOCK RAMP COUNTS HOWEVER IT WAS LOGGED (item 8), pure: each ramp-week date whose session carries a block ramp and
 * has sets is decided as Finish decides it, on THAT day's facts (ramp-done.ts rampFactsOn, handed in per date). A date
 * whose facts are not known re-anchors nothing (planCalibrationAnchors' own not-known rule).
 */
export function planBlockRampSweep(
  mesocycle: MesocycleWeek[],
  profile: UserProfile,
  weekNumber: number,
  days: (CalibrationDay & { facts: RampToday })[],
): CalibrationAnchorPlan {
  let next = mesocycle
  const applied: CalibrationAnchor[] = []
  for (const d of days) {
    const r = planCalibrationAnchors(next, d.facts.profile ?? profile, weekNumber, d.dayName, d.sets, { liftEased: d.facts.liftEased, adaptationsKnown: d.facts.profile != null })
    next = r.next
    applied.push(...r.applied)
  }
  const changedWeeks = next.filter((w, i) => w !== mesocycle[i])
  return { next, applied, changedWeeks, nextWeekNumber: applied.length > 0 ? weekNumber + 1 : null }
}

/**
 * The shell: reads moves and sets for the dates above, then decides against the plan AS IT IS NOW (`current()`, asked
 * after the reads, so an edit made while they were in flight is not written over). Saves exactly the changed weeks.
 */
export async function sweepCalibrationWeek(params: {
  profileId: string
  profile: UserProfile
  current: () => MesocycleWeek[]
  planCreatedAt: string | undefined
  today: string
  /**
   * The profile AS STORED, no ease-off laid over (B7 review M3): the block ramp's facts lay the RAMP DAY's own ease-offs
   * over it (rampFactsOn), as the offer's do, so today's running ones never count on a day they did not cover.
   */
  rampBaseProfile: UserProfile
}): Promise<CalibrationAnchorPlan> {
  const { profileId, profile, current, planCreatedAt, today } = params
  const scope = calibrationSweepDates(current(), planCreatedAt, today)
  if (!scope) return sweepBlockRamp(params)
  const { weekNumber, dates } = scope
  const [moves, setsByDate] = await Promise.all([
    getSessionMovesInRange(profileId, dates[0], dates[dates.length - 1]).catch(() => [] as SessionMove[]),
    // A CIRCUIT SET NEVER ANCHORS THE PRINTED PLAN (circuit scoring, 19 Dec 2026; isCircuitSet).
    getSetsForDates(profileId, dates).then(m => progressionSetsByDate(m, profileId)),
  ])
  return landAnchors(profileId, current(), { profile: params.rampBaseProfile, pool: profile }, (mesocycle, { pool }) => {
  const week = mesocycle.find(w => w.week_number === weekNumber)
  if (!week?.isCalibrationWeek) return NOTHING(mesocycle)
  const days: CalibrationDay[] = []
  dates.forEach(date => {
    const session = sessionForDate({ date, plan: week.days, moves }).day
    const sets = setsByDate.get(date) ?? []
    if (session && sets.length > 0) days.push({ date, dayName: session.day, sets })
  })
  return planCalibrationSweep(mesocycle, pool, weekNumber, days)
  })
}

/** Saved on the plan as it is, worked out again if he changed it meanwhile; an anchor that did not land is not one (nothing is said of it). */
async function landAnchors(profileId: string, given: MesocycleWeek[], asked: Asked, work: (plan: MesocycleWeek[], who: Person) => CalibrationAnchorPlan | Promise<CalibrationAnchorPlan>): Promise<CalibrationAnchorPlan> {
  const r = await writeForApp(profileId, given, asked, async (plan, who) => { const p = await work(plan, who); return p.changedWeeks.length > 0 ? { next: p.next, value: p } : null })
  return r.landed ? { ...r.value, next: r.plan } : NOTHING(given)
}

/** The block ramp's sweep (item 8): the shell of planBlockRampSweep, the same shape as the testing week's. */
async function sweepBlockRamp(params: {
  profileId: string
  profile: UserProfile
  rampBaseProfile: UserProfile
  current: () => MesocycleWeek[]
  planCreatedAt: string | undefined
  today: string
  reads?: RampDayReads
}): Promise<CalibrationAnchorPlan> {
  const { profileId, profile, current, planCreatedAt, today } = params
  const read = await readBlockRampDays(profileId, current(), planCreatedAt, today)
  if (read == null || read.days.length === 0) return NOTHING(current())
  const { weekNumber } = read
  const reads = params.reads ?? realRampDayReads(profileId)
  // Decided against the plan AS IT IS NOW (asked after the reads), as the testing week's sweep is.
  return landAnchors(profileId, current(), { profile: params.rampBaseProfile, pool: profile }, async (plan, who) => {
    const days: (CalibrationDay & { facts: RampToday })[] = []
    for (const d of read.days) days.push({ date: d.date, dayName: d.dayName, sets: d.sets, facts: await rampFactsOn(reads, who.profile, d.date, d.ramps) })
    return planBlockRampSweep(plan, who.pool, weekNumber, days)
  })
}

export async function applyCalibrationAnchors(params: {
  profileId: string
  /** The profile the card used (poolProfile: temporary ease-offs laid over), M1. */
  profile: UserProfile
  mesocycle: MesocycleWeek[]
  planCreatedAt: string | undefined
  sessionDate: string
  dayName: string
  /** What the card knew (M1, items 1-2): per lift whether it eased it, and whether the ease-off read landed. Finish
   *  passes the card's own reading, never a guess. */
  day: RampFinishFacts
}): Promise<CalibrationAnchorPlan> {
  const { profileId, profile, mesocycle, planCreatedAt, sessionDate, dayName, day } = params
  const weekNumber = getActiveMesocycleWeek(planCreatedAt, new Date(`${sessionDate}T12:00:00`), mesocycle.length || 4)
  const sets = progressionSets(await getSetsForDate(profileId, sessionDate), profileId)
  return landAnchors(profileId, mesocycle, { profile }, (plan, { pool }) => planCalibrationAnchors(plan, pool, weekNumber, dayName, sets, day))
}
