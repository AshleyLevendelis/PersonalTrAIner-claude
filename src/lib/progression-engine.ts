import { repsLookImpossible } from './set-plausibility'
import { supabase } from './supabase'
import { isCircuitSet } from './circuit-sets'
import { sessionDeclaresWarmups } from './session-derive'
import { getExerciseEntry, getExerciseId } from './exercise-db'
import type { BodyweightAllowance } from './bodyweight-progression'
import { categorize, getLoadIncrementKg, isExternallyLoaded, getLoadingCeilingKg, loadingMode, roundToPlate, labelModeForEntry, formatLoad, effectiveLoadingCeilingKg, lightestStepDownKg, DELOAD_LOAD_FRACTION, SMALL_LOAD_STEP_SHARE, smallLoadStepShare, smallestStepKg } from './load-prescription'
import { getLastSessionSets, lastSessionReader, getSetsForDate, isMalformedZeroWeight } from './set-log-store'
import { daysBetween } from './session-move'
import { onRackOf } from './dumbbell-rack'
import type { ExerciseTier, ExerciseSetLog, Exercise, UserProfile } from './types'
import { effortFromRpe, type LiftEffort } from './lift-effort'
import { outgrownWeightKg, sessionRaiseCeilingKg, PER_SESSION_CAP_LOWER_COMPOUND, PER_SESSION_CAP_OTHER, type MoveShape } from './outgrown'
import { repsFirstTarget, repsFirstRow, afterStepRow, stepDownFits, outOfReach, heldRow, lowerOf, openAt, repsAfterStep, fewestReps, type Climb } from './reps-first'

// ---------------------------------------------------------------------------
// All progression reads run against the unified store (exercise_set_logs via
// set-log-store's merged reads — C0 Part 4), keyed by exercise_id, working
// sets only. The documented §3 contract is preserved exactly: recency by
// completed_at, strictly-before-sessionDate scoping, the every-set-hit-top-
// reps gate, equipment-aware increments. What changed vs the legacy set_logs
// reads: duplicates can no longer exist (unique key upstream), sets arrive
// ordered by set_number, and the progression base weight is the MAX working-
// set weight — not whichever row the database happened to return first
// (landmine L3: with ramped loading, "first row" could be a light early set).
// ---------------------------------------------------------------------------

export interface ProgressionResult {
  exerciseName: string
  currentWeight: number
  newWeight: number
  reason: string
  type: 'overload' | 'primer_complete'
}

const NON_PROGRESSABLE_TIERS: Set<string> = new Set([
  'tier_0_primer',
  'tier_4_finisher',
])

const NON_PROGRESSABLE_DB_TIERS: Set<string> = new Set([
  'primer',
  'cardio',
])

function isProgressable(exerciseName: string, tier?: ExerciseTier): boolean {
  if (tier && NON_PROGRESSABLE_TIERS.has(tier)) return false
  const entry = getExerciseEntry(exerciseName)
  if (entry && NON_PROGRESSABLE_DB_TIERS.has(entry.mechanics_tier)) return false
  if (entry && entry.equipment.length === 0) return false
  return true
}

function parseRepRange(reps: string): { low: number; high: number } {
  const rangeMatch = reps.match(/^(\d+)\s*-\s*(\d+)$/)
  if (rangeMatch) {
    return { low: parseInt(rangeMatch[1]), high: parseInt(rangeMatch[2]) }
  }
  const single = parseInt(reps)
  if (!isNaN(single)) return { low: single, high: single }
  return { low: 8, high: 12 }
}

function calculateIncrement(currentWeight: number): number {
  if (currentWeight <= 0) return 2.5
  const increment = currentWeight * 0.025
  return Math.max(1, Math.round(increment * 2) / 2)
}

/** The progression base: the heaviest working set of the session (kills L3 — never "whichever row came back first"). */
function maxWorkingWeight(sets: ExerciseSetLog[]): number {
  return sets.reduce((max, s) => Math.max(max, s.weight_kg), 0)
}

/**
 * THE WEIGHT A SESSION PROVED (22 Dec 2026, docs/plans/weights-that-rise.md; the lead's decision): the heaviest he did for at
 * least the bottom of the range. A heavy single added at the end, or a last set he took up and fell short on, is history
 * and a record, never next week's weight (60 x 7 four times and one single at 80 had printed 80 for every set). With no
 * set at the bottom of the range it is the weight that came nearest: the one he fell short with, or the lighter one he took
 * after it.
 *
 * ...AND NEVER ONE HE CALLED TOO HARD AND CAME DOWN FROM (1 Jan 2027, docs/plans/sim-lived.md fault 1): 137.5 x 7 "Hard", then 130 and
 * 122.5 for the rest, gave him 137.5 again the next week. Where the lighter sets after it reached the range, they are what he can do;
 * with none that did, the old reading stands. `sets` in the order they were done.
 */
function provedWeightKg(sets: readonly { weight_kg: number; reps_completed: number; rpe?: number | null }[], low: number | null | undefined): number {
  const best = low == null ? -Infinity : Math.max(...sets.map(s => s.reps_completed))
  const reached = sets.filter(s => s.reps_completed >= Math.min(low ?? -Infinity, best)), kept = reached.filter(s => !cameDownFrom(sets, s))
  const good = kept.length > 0 ? kept : reached
  return good.reduce((max, s) => Math.max(max, Number(s.weight_kg)), 0)
}

/**
 * A set answered Hard, with a lighter one after it. Not where that was a big drop (a small load: 10 kg a hand to 8 is a fifth): there the
 * reps carry the progress and a Hard set that reached the range keeps its weight, as a Hard session on a small load does.
 */
function cameDownFrom(sets: readonly { weight_kg: number; rpe?: number | null }[], s: { weight_kg: number; rpe?: number | null }): boolean {
  const kg = Number(s.weight_kg), next = effortFromRpe(s.rpe) === 'hard' ? sets.slice(sets.indexOf(s) + 1).map(x => Number(x.weight_kg)).find(x => x < kg) : undefined
  return next != null && kg - next <= kg * SMALL_LOAD_STEP_SHARE + 1e-9
}

// ---------------------------------------------------------------------------
// WHICH OF THESE ROWS WERE WORKING SETS
//
// Ashley, 17 Sep 2026: her deadlift card said "Held at 95kg — didn't hit 8
// reps on every set last time" and would have said it every week for ever.
// She logged 20x10, 50x5, 70x3, then three clean 95x8. The build-up rows are
// stored as working sets, because `is_warmup` exists, is filtered by twelve
// readers, and NOTHING IN THE APP HAS EVER BEEN ABLE TO SET IT. So
// `every(reps >= 8)` fails on a 5-rep warm-up, and three perfect top sets can
// never clear it. Her dumbbell rows were frozen at 20kg the same way.
//
// THE HARM IS WORSE THAN THE FREEZE, and that is why this is read-time rather
// than waiting on the labelled rows she ruled for. Had she NOT pressed "Add
// Set" four times, `maxWorkingWeight` would be 70, TodayPanel stores the
// recommendation whether or not it progressed, and the card would print 70kg
// as the working weight. The ramp steps scale FROM that number, so the next
// session's build-up is computed off 70, logged, and becomes the next anchor.
// Left alone, contamination walks the prescription DOWN.
//
// SO THIS REPAIRS THE PAST WITHOUT WRITING TO IT. Every already-logged session
// is reinterpreted on read: no migration, no rewrite of her diary, nothing
// that could lose a row. It is also independent of how the rows are drawn, so
// it holds whatever the grid ends up looking like.
//
// THE RULE IS A CONJUNCTION, AND IT HAS TO BE. A weight threshold alone cannot
// work: `RAMP_SCHEMES.intermediate` prescribes a build-up step at 85% of the
// top set, and `RAMP_PERCENT_TABLE` prescribes a ramped WORKING set at 85% of
// the top set. Same number, opposite meaning. What separates them is REPS —
// the build-up step is prescribed for 2, the working set for the bottom of the
// rep range. So a row is a build-up when EITHER
//   (a) it is below the floor of what this session's own prescription ramps
//       through, or
//   (b) it is lighter than the session's top set AND lighter in reps than the
//       bottom of the prescribed range.
//
// THE FLOOR IS DERIVED, NEVER CHOSEN. Where the prescription carries its own
// per-set weights, the floor is the lowest share it asks for — so a session
// prescribed [75, 85, 92, 96, 100] can never have its 75% set thrown away by a
// number somebody typed here. The tolerance below it absorbs plate rounding:
// `buildPerSetLoads` rounds every step to the plates available, so a set
// prescribed at exactly the floor can land a kilo under it.
//
// BODYWEIGHT IS UNTOUCHED BY CONSTRUCTION, not by a guard: with a top set of
// 0 every comparison against a lighter weight is false, so nothing is dropped.
// ---------------------------------------------------------------------------

/** The share of the top set below which a row cannot be working, when the prescription says nothing more specific. */
const DEFAULT_WORKING_FLOOR = 0.85
/** Plate rounding can put a set prescribed AT the floor a little under it. */
const FLOOR_ROUNDING_TOLERANCE = 0.03

export interface WorkingSetContext {
  /** Bottom of the prescribed rep range. Without it, clause (b) cannot fire and only the weight floor applies. */
  repRangeLow?: number
  /** The prescription's own per-set weights, when it ramps — the floor is read off these rather than assumed. */
  perSetLoadKg?: number[]
  /** How many working sets the session asked for. Fewer than this and there is nothing complete to judge. */
  prescribedSets?: number
  /**
   * True when the session carries at least one row explicitly marked as a
   * build-up. THE INFERENCE BELOW THEN RETIRES ITSELF: it exists only because
   * nothing in the app could ever mark a warm-up, so every row logged before
   * 17 Sep 2026 looks like a working set. Once the app KNOWS, guessing is
   * strictly worse than reading — a genuine light back-off set would be
   * thrown away by a heuristic that is no longer needed.
   */
  sessionDeclaresWarmups?: boolean
  /**
   * True for a date whose PLAN day does not hold this lift (his own workout on a free day). planSessionSets reads past
   * such a session only when it is lighter. Absent: every session is the plan's (the old reading).
   */
  offPlan?: (date: string) => boolean
  /** The lift's sessions, handed in: the weeks-ahead forecast reads its own history through this very function
   *  (reforecast.ts), so the page and the card cannot read one session two ways. Absent: the store. */
  readSets?: (before: string) => Promise<ExerciseSetLog[]>
  /** Told when the history read failed and answered from the offline queue alone (getLastSessionSets onFail). */
  onReadFail?: () => void
  /**
   * THE RANGE A SESSION WAS PRESCRIBED ON ITS OWN DATE (Builder B4, 11 Dec 2026, the audit's L5). The plan buys progress
   * with reps when it holds a weight (7-9 after 6-8), so last week's 6 on a 6-8 is a set done, not a set short of today's
   * 7. Each session is judged against its own date's range; absent, today's range (the old reading).
   */
  rangeOn?: (date: string) => [number, number] | null
  /**
   * Who is lifting, for how far one session may move the weight (L3; lifter-context.ts): the level, the joints on the
   * injuries list, an injury the app cannot place, pregnancy. A missing level or injuries list is NOT KNOWN and allows
   * no catch-up (the lead's review, S1: it had read as "allowed").
   */
  experience?: string | null
  flaggedJoints?: readonly string[] | null
  otherInjury?: boolean
  pregnant?: boolean
  /** False when the health-conditions list was not read (lifter-context.ts): no catch-up, fails safe. */
  healthKnown?: boolean
  /** A condition under "What a doctor has said to watch" (the lead's review of W4+W5, item 11): its sets stop at RPE 8,
   *  so the card's fast moves (two steps, 10%) off evidence of more are barred; one step at a time. */
  healthCondition?: boolean
  /** From 28 weeks pregnant (lifterContextOf): the weights hold, and "Too easy" holds with them ('hold'). */
  latePregnant?: boolean
  /** What the plan held for this lift on a date (todays-card-weights.ts cardCtxReader). Absent, or null for a date the
   *  plan does not hold it on: every session is read as a loading session on today's own slot. */
  planOn?: (date: string) => PlanSlotOn | null
  /** Today's own slot, the same way. */
  planToday?: PlanSlotOn | null
}

/** The plan's slot for a lift on one date. */
export interface PlanSlotOn {
  kind: 'loading' | 'deload' | 'testing'
  block: number | null
  range: [number, number] | null
  /** The range the lift opened that block at: its first loading week, before the plan's weekly rep climb. */
  opening: [number, number] | null
  sets: number
  /** The weights that slot asked for, set by set, where it ramps. */
  perSetKg?: number[]
  /** The lift is on another weekday than today's, at a different rep range (the same lift twice a week). */
  otherDay: boolean
  /** The first session back after weeks away, read as the one it stood for (eased-log.ts): one step at most, and never one of two running. */
  eased?: boolean
}

/**
 * THE PLAN'S EVIDENCE FOR A LIFT (the lead, 4 Dec 2026, the simulator's F6: 375 of 458 people with the habit). A
 * lighter workout of his own on a rest day became the lift's "last session" and the plan's next card followed it down
 * (an RDL 6 -> 5 kg a hand, "Same 5kg next time"). CSCS (the lead's): a deliberately lighter day of his own says nothing
 * about what the plan's sets can carry. So a session on a date whose plan day does not hold the lift is read past, back
 * to the plan's own, when it was LIGHTER than the session before it. At least as heavy, it is evidence and counts, short
 * of the plan's reps or not (the lead's review of e6b989f, MUST 2: a failed session is never read past); narrowed on
 * 22 Dec 2026, ownSessionCounts below. One rule, for
 * every reader of "last time" on the plan's card: the loaded lift, the belt and the bodyweight lift. NAMED LIMIT: the
 * plan day is the date's weekday, so a plan session he MOVED to another weekday reads as off the plan.
 */
export async function planSessionSets(
  read: (before: string) => Promise<ExerciseSetLog[]>,
  before: string,
  offPlan?: (date: string) => boolean,
  repRangeLow?: number,
  /** The sets the plan asks of this lift, and which lift (for the size of its step). */
  lift: { prescribedSets?: number; name?: string } = {},
): Promise<ExerciseSetLog[]> {
  let sets = await read(before)
  for (let i = 0; i < 8 && offPlan && sets.length > 0 && sets[0].date && offPlan(sets[0].date); i++) {
    const earlier = await read(sets[0].date)
    if (earlier.length === 0) break
    if (ownSessionCounts(sets, earlier, repRangeLow ?? 1, lift)) break
    sets = earlier
  }
  return sets
}

/**
 * DOES A SESSION OFF THE PLAN'S DAY SPEAK FOR THE LIFT (22 Dec 2026, the lead's decision; it narrows the 4 Dec "at the
 * plan's weight or heavier it counts"). Two easy sets of 10 at 60 in his own Saturday workout had read as Tuesday's
 * session "stopped after 2 of 3 sets" and took back the step he had earned. It counts when it is:
 *   - heavier, for reps in the range;
 *   - a failure at the plan's weight, or at the step above it that his card asked for on a moved day (a failed session is
 *     never read past; three heavy reps far over the plan is a try, not a failure);
 *   - a whole session at the plan's weight, at least as good as the one before (a plan session he moved).
 * ...AND ONLY A WHOLE SESSION SPEAKS AT ALL: as many sets as the plan asks. One set of 65 on a Saturday had read as
 * Monday's four sets "stopped after 1 of 4" and brought the weeks ahead down; one or two sets of his own were never a plan
 * session, so they neither hold, cut nor raise. Anything else is read past too. A belt counts as weight here.
 */
function ownSessionCounts(own: readonly ExerciseSetLog[], plan: readonly ExerciseSetLog[], low: number, lift: { prescribedSets?: number; name?: string }): boolean {
  if (own.length < (lift.prescribedSets ?? plan.length)) return false
  const kg = (s: ExerciseSetLog) => Number(s.weight_kg) + Number(s.added_load_kg ?? 0)
  const proved = (sets: readonly ExerciseSetLog[]) => provedWeightKg(sets.map(s => ({ weight_kg: kg(s), reps_completed: s.reps_completed, rpe: s.rpe })), low)
  const lowest = (sets: readonly ExerciseSetLog[]) => Math.min(...sets.map(s => s.reps_completed))
  const ownKg = proved(own), planKg = proved(plan)
  const inRange = own.some(s => s.reps_completed >= low)
  if (inRange && ownKg > planKg) return true
  const entry = lift.name ? getExerciseEntry(lift.name) : undefined
  const step = entry && isExternallyLoaded(entry) ? getLoadIncrementKg(entry, categorize(entry), planKg) : ADDED_LOAD_PROGRESSION_STEP_KG
  if (own.some(s => s.reps_completed < low && kg(s) >= planKg && kg(s) <= planKg + 2 * step)) return true
  return ownKg === planKg && lowest(own) >= lowest(plan)
}

/**
 * THE DAY THE APP STARTED MARKING WARM-UP ROWS (his ruling 17 Sep 2026). Every row logged since says what it is: a
 * build-up is marked and the last-session read drops it, so a row left is a working set.
 */
const WARMUP_ROWS_MARKED_FROM = '2026-09-17'

export function workingSetsOf(sets: ExerciseSetLog[], ctx: WorkingSetContext = {}): ExerciseSetLog[] {
  // THE SESSION ALREADY SAID. Nothing below is an improvement on being told.
  if (ctx.sessionDeclaresWarmups) return sets
  // A LOGGED WORKING SET IS NEVER RECLASSIFIED BY WEIGHT (the lead, 4 Dec 2026, the user simulator's F1: 306 of 3,000
  // people). A session the set nudge raised (22.5, 25, 27.5 kg) read set 1 as build-up under the top's floor, counted
  // 2 of 3 working sets, and the card fell back to the printed number for good: the lift stopped progressing. Since
  // warm-up rows exist, the log says which rows are working; the inference below is for sessions from before them.
  if (sets.length > 0 && sets.every(s => (s.date ?? '') >= WARMUP_ROWS_MARKED_FROM)) return sets
  const top = maxWorkingWeight(sets)
  if (top <= 0) return sets

  const prescribed = (ctx.perSetLoadKg ?? []).filter(kg => kg > 0)
  const share = prescribed.length > 1 ? Math.min(...prescribed) / Math.max(...prescribed) : DEFAULT_WORKING_FLOOR
  const floorKg = top * Math.max(0, Math.min(DEFAULT_WORKING_FLOOR, share) - FLOOR_ROUNDING_TOLERANCE)

  // A BUILD-UP COMES BEFORE THE TOP SET, NEVER AFTER IT (gym dry run, 28 Nov 2026). The last-session read drops the
  // marked warm-up rows, so this inference ran even on sessions that had marked theirs, and a back-off set (47.5 x 9,
  // then 40 x 7 and 37.5 x 9 as the app itself lowered it) was thrown away as build-up: the squat then counted one
  // working set of three and "Next session" said nothing about the main lift. A set logged after the first set at the
  // top weight is work done at a lower weight, so it is working whatever it weighs (CSCS: a back-off set is a working
  // set). Order is the set number, the order the rows were laid out and logged.
  const ordered = [...sets].sort((a, b) => (a.set_number ?? 0) - (b.set_number ?? 0))
  const firstTop = ordered.find(s => s.weight_kg >= top)
  const afterTop = (s: ExerciseSetLog) => !!firstTop && (s.set_number ?? 0) > (firstTop.set_number ?? 0)
  const working = sets.filter(s => {
    if (afterTop(s)) return true
    if (s.weight_kg < floorKg) return false
    if (ctx.repRangeLow != null && s.weight_kg < top && s.reps_completed < ctx.repRangeLow) return false
    return true
  })
  // NEVER JUDGE HER ON NOTHING. If a prescription this function does not
  // understand would empty the session, the old behaviour is strictly safer
  // than a confident answer drawn from no rows at all.
  return working.length > 0 ? working : sets
}

/**
 * Same-session progressive-overload check (the toast after a completed set).
 * Reads today's merged sets — including ones still pending sync — so it works
 * mid-session even if the network is behind.
 */
export async function checkDoubleProgression(
  userId: string,
  exerciseName: string,
  sessionDate: string,
  prescribedSets: number,
  prescribedReps: string,
  tier?: ExerciseTier,
  ctx: WorkingSetContext = {},
): Promise<ProgressionResult | null> {
  const exerciseId = getExerciseId(exerciseName)
  const allTodayRows = (await getSetsForDate(userId, sessionDate))
    .filter(s => (s.exercise_id ?? getExerciseId(s.exercise_name)) === exerciseId)
  // ASKED BEFORE THE FILTER REMOVES THE EVIDENCE. Once she has ticked a real
  // build-up row, the inference below has nothing left to add.
  const declaresWarmups = sessionDeclaresWarmups(allTodayRows)
  const todaySets = allTodayRows
    .filter(s => !s.is_warmup)
    // A malformed 0kg/non-bodyweight row (chat-logged with no weight stated,
    // pre C0 fix #2) carries no real signal — must not count toward "did
    // every prescribed set land", nor toward the weight this progresses from.
    .filter(s => !isMalformedZeroWeight(s))
    .sort((a, b) => a.set_number - b.set_number)

  if (!isProgressable(exerciseName, tier)) {
    if (todaySets.length >= prescribedSets) {
      return {
        exerciseName,
        currentWeight: 0,
        newWeight: 0,
        reason: 'Primer / finisher completed — no load progression applicable.',
        type: 'primer_complete',
      }
    }
    return null
  }

  // BEFORE THE SLICE, and that ordering is the whole point. This takes the
  // first `prescribedSets` rows BY ORDER; Ashley's first three rows were her
  // build-up, so her three real 95kg sets at positions 4-6 were never looked
  // at and the same-session bump could not fire for her at all. A second,
  // independent freeze from the same cause, which nobody had reported.
  const { high: topReps, low: bottomReps } = parseRepRange(prescribedReps)
  const workingToday = workingSetsOf(todaySets, { repRangeLow: ctx.repRangeLow ?? bottomReps, perSetLoadKg: ctx.perSetLoadKg, sessionDeclaresWarmups: declaresWarmups })

  if (workingToday.length < prescribedSets) return null

  const relevantSets = workingToday.slice(0, prescribedSets)

  const allAtTop = relevantSets.every(s => s.reps_completed >= topReps && !repsLookImpossible(s.reps_completed, topReps))
  const avgRpe = relevantSets.reduce((sum, s) => sum + (s.rpe ?? 7), 0) / relevantSets.length
  const rpeQualifies = avgRpe <= 8

  if (!allAtTop || !rpeQualifies) return null

  const currentWeight = maxWorkingWeight(relevantSets)
  const increment = calculateIncrement(currentWeight)
  const newWeight = currentWeight + increment

  return {
    exerciseName,
    currentWeight,
    newWeight,
    reason: `All ${prescribedSets} sets completed at ${topReps} reps with RPE ${avgRpe.toFixed(1)} — progressive overload triggered.`,
    type: 'overload',
  }
}

export interface DoubleProgressionRecommendation {
  weightKg: number
  /** The heaviest working weight of the last session, before any increment — what a layoff eases from. */
  lastWeightKg: number
  /** True when every logged set from the last session hit the top of the rep range and the weight bumped up. */
  didProgress: boolean
  note: string
  /** How the lift felt last time, when that was said (the one tap, or an effort the coach logged). */
  effort?: LiftEffort | null
  /** Last time fell short: a working set under the bottom of the rep range. */
  fellShort?: boolean
  /** Last time was too easy, so today FINDS the weight: the calibration week's own search, on this one lift. */
  findWeight?: boolean
  /** The date of the session this was worked out from. */
  lastDate?: string
  /** The last session stopped short of its prescribed sets (L8): a hold, never a step. */
  incomplete?: boolean
  /** Reps first on a small load (reps-first.ts): the reps on every set that earn the step. The card's promise. */
  repsTarget?: number
  /** Reps first: the row's range today (the opening bottom up to today's aim, or the bottom again after the step). */
  repsRow?: [number, number]
  /** Reps first: the step is earned (this session or an earlier one at this weight that has not been answered yet). */
  earned?: boolean
  /** The lowest set he got at that weight, of the prescribed ones. */
  reached?: number
  /** The sets that weight was read from (readSession): prescribed ones, at it or lighter. A heavier try is not among them. */
  judged?: ExerciseSetLog[]
  /** The range this lift is held to today: the one its block (or, on a small load, this weight) opened at. */
  opening?: [number, number]
  /** The range the last session was held to. */
  lastRange?: [number, number]
  /** Too hard, short of its range or cut short: the weight holds and the row asks for what he got. */
  holding?: boolean
  /** He tried a heavier weight that session and fell short of the range with it; `lastWeightKg` is the one he could do. */
  triedKg?: number
  /** The lightest weight he fell short with above `lastWeightKg`: no road gives it back, or more, until it is earned again. */
  failedKg?: number
  /** Last time was at another rep range (another block's, another day's): that weight said in today's reps, 2 in reserve. */
  saidTodayKg?: number
  /** The last date he did this lift at all, his own sessions included: what a gap is measured from. */
  lastTrainedDate?: string
  /** THE LIFT LOOKED CLEARLY TOO EASY (his playbook of 19 Dec 2026): the card ASKS which of two steps to take today.
   *  `weightKg` is the one shown until he answers. Absent for a lifter barred from catching up (one step, no question). */
  easyAsk?: EasyAsk
}

import type { EasyAsk } from './easy-ask'
export { easyAskQuestion, type EasyAsk } from './easy-ask'

// ---------------------------------------------------------------------------
// HOW A LIFT FELT, AND WHAT THAT DOES TO THE NEXT WEIGHT
//
// Ashley, 11 Nov 2026: "If it prescribed a weight and I complete it and find it
// too easy and have lots left on reserve, will it ramp up accordingly or will
// it take many weeks". Measured: one small step a session, and only when every
// set was TYPED at the top of the range, so 40 kg to a true 70 kg took twelve
// sessions and a session ticked through never rose at all. Nothing asked how
// it felt. His ruling, from three options: "One tap per lift" (Too easy, About
// right, Too hard), after the lift's last set.
//
// The answer is kept as an effort on that lift's last working set, the same
// 1-10 scale a set the coach logs already carries, so an effort said to the
// coach and one tapped on the screen are read by one rule.
//
// WHAT EACH ANSWER DOES is a coaching decision (CSCS delegation; basis in
// BACKLOG and docs/plans/too-easy-weights.md):
//   easy  - four or more reps were left. By the app's own rep-to-load curve
//           that is about 13% of load, so the next session STARTS 10% up (at
//           least one step) and is a find-your-weight session: go up again
//           while it is easy, and the heaviest good set becomes the weight.
//           A load that far out is re-tested, not crept towards.
//   right - the existing rule (the top of the range on every set earns a
//           step); and two sessions running at one weight, every set done,
//           both about right, earn a step too. A tick records the bottom of
//           the range, so without this somebody who never types reps never
//           progresses however well it is going.
//   hard  - or any working set under the bottom of the range: hold. Two such
//           sessions running: down one step, to get the reps back.
// ---------------------------------------------------------------------------

/**
 * WHY A SESSION EARNED NO RAISE, or null when it did (the lead's re-review N1, 19 Dec 2026): ONE definition, read by the
 * card (recommendNextLoad's hold) and by the weeks-ahead forecast (reforecast.ts), so the plan never climbs after a session
 * the card holds. In order:
 *   - 'red_flag': the session was ended by a red flag (a symptom referred to a professional): it changes nothing in the plan;
 *   - 'cut_short': fewer working sets than prescribed (L8: the sets not done are not evidence of more);
 *   - 'hard': his answer was Too hard (or an effort of 9+ on the lift's answering set);
 *   - 'short': a PRESCRIBED set under the bottom of the range that session prescribed (a set added after Finish is volume,
 *     never the evidence: 4 Dec 2026, P9).
 * `working` is the session's working sets (no warm-ups, no drops). `range` is the range ITS OWN date prescribed.
 */
export type SessionHoldReason = 'red_flag' | 'cut_short' | 'hard' | 'short'
export function sessionHoldReason(working: readonly ExerciseSetLog[], opts: { range: readonly [number, number] | null; prescribedSets?: number | null; redFlagEnded?: boolean }): SessionHoldReason | null {
  if (opts.redFlagEnded) return 'red_flag'
  if (opts.prescribedSets != null && working.length < opts.prescribedSets) return 'cut_short'
  if (sessionEffort([...working]) === 'hard') return 'hard'
  if (fellShortOfRange(working, opts.range, opts.prescribedSets)) return 'short'
  return null
}
/** A prescribed set under the bottom of `range` (sets past the prescribed count are read past). The card's "short of the range". */
function fellShortOfRange(working: readonly ExerciseSetLog[], range: readonly [number, number] | null, prescribedSets?: number | null): boolean {
  if (range == null) return false
  const counted = prescribedSets != null && working.length > prescribedSets ? [...working].sort((a, b) => a.set_number - b.set_number).slice(0, prescribedSets) : working
  return counted.some(s => s.reps_completed < range[0])
}

/** How the lift felt: the effort on its LAST working set, where the question is asked and where fatigue shows. */
export function sessionEffort(working: ExerciseSetLog[]): LiftEffort | null {
  // THE LIFT'S ANSWER, WHEREVER IT SITS (the lead, 4 Dec 2026, the simulator's F7: 326 of 449 people with the habit):
  // a set added after Finish carries no answer and is the LAST set, so "Too easy" was read off the new set as nothing
  // and no find-your-weight day followed. The answer is the last working set that CARRIES one, except the testing
  // week's "How was set 1?" (stored on set 1 with later sets after it): that is a probe of one set, not the lift's answer.
  const ordered = [...working].sort((a, b) => b.set_number - a.set_number)
  const carrying = ordered.find(s => s.rpe != null)
  if (!carrying) return null
  const firstSet = Math.min(...working.map(s => s.set_number))
  if (carrying.set_number === firstSet && ordered.length > 1) return null
  return effortFromRpe(carrying.rpe)
}

/**
 * "TOO EASY" FOR A LIFTER WHO MAY NOT CATCH UP (B5, the lead's item 8; CSCS, mine): a beginner, a flagged joint, "Other",
 * pregnancy, or a level or injuries list not known (catchUpBarred). Everywhere else that lifter moves one step a session
 * at most (sessionRaiseCeilingKg), and the +10% find-your-weight session ("go up again while it's easy") was the one road
 * that broke it: two or three steps in a session on a joint we were told to be careful with. A coach's answer to "too easy"
 * from such a lifter is still "more", but a measured more: one step, a normal session, and "Too easy" again next time is
 * another step. The answer is honoured (it always moves the weight up); only its size follows who is lifting.
 * Null for a lifter who may catch up (the 10% search stands).
 */
/**
 * WHAT "TOO EASY" DOES FOR THIS LIFT AND THIS LIFTER (the lead's review of batch 1, 2c/3a): a find-your-weight session
 * about 10% up ('search') for someone who may catch up; one step ('step') for someone barred (catchUpBarred); and, barred,
 * where one step is more than 8% of the weight (6 kg -> 8 kg is +33%), the small-load rule: the same weight, reps first
 * ('reps_first'). And from 28 weeks pregnant ('hold'; the lead's second review, R5): the weights hold, so Too easy keeps
 * the weight; the card's hold returns it there anyway, and no sentence may promise a step it will not take.
 * One answer for the card and for every sentence that tells him what Too easy will do.
 */
/** Reps he can do one step up, off `reps` he called easy (four or more left). */
const easyStepReps = (kg: number, exerciseName: string, reps: number): number => { const e = getExerciseEntry(exerciseName); return repsAfterStep(kg, reps, 4, kg + (e && isExternallyLoaded(e) ? getLoadIncrementKg(e, categorize(e), kg) : calculateIncrement(kg))) }
export const fewestFor = (exerciseName: string, ctx: Pick<WorkingSetContext, 'pregnant'>): number => fewestReps(/_compound$/.test(getExerciseEntry(exerciseName)?.mechanics_tier ?? ''), !!ctx.pregnant)
export type TooEasyMove = 'search' | 'step' | 'reps_first' | 'hold'
export function tooEasyMove(lastWeightKg: number, exerciseName: string, ctx: Pick<WorkingSetContext, 'experience' | 'flaggedJoints' | 'otherInjury' | 'pregnant' | 'latePregnant'>,
  /** The sets just done and the number that earns the step, where known: reached, the step is his ("Too easy" never gives
   *  less than any other answer, 22 Dec 2026). */
  done?: { reps: readonly number[]; target: number | null | undefined; /** The bottom of the range he is held to. */ low?: number | null },
): TooEasyMove {
  if (ctx.latePregnant) return 'hold'
  // ON A SMALL LOAD THE SEARCH IS ONE STEP, TAKEN ONLY WHERE HE CAN USE IT (2 Jan 2027): "Too easy" at 4 kg had opened the next session at 6, three reps and back down.
  if (!catchUpBarred(exerciseName, ctx)) return done?.reps.length && isSmallLoad(lastWeightKg, exerciseName) && easyStepReps(lastWeightKg, exerciseName, Math.min(...done.reps)) < fewestFor(exerciseName, ctx) ? 'reps_first' : 'search'
  if (!isSmallLoad(lastWeightKg, exerciseName)) return 'step'
  // (Or the one step leaves him inside his range: that is a step and not a leap, and one is all he is ever given. 2 Jan 2027.)
  if (done?.low != null && done.reps.length > 0 && easyStepReps(lastWeightKg, exerciseName, Math.min(...done.reps)) >= Math.max(done.low, fewestFor(exerciseName, ctx))) return 'step'
  return done?.target != null && done.reps.length > 0 && done.reps.every(r => r >= done.target!) ? 'step' : 'reps_first'
}

/**
 * A SMALL LOAD: one real step of the implement is over 8% of the weight, 12% for a main lift (smallLoadStepShare, the one
 * line the printed plan reads too; the card had used 8% for a main lift, so a beginner's 27.5 kg deadlift was printed up
 * and held on the card). THE IMPLEMENT'S SMALLEST REAL STEP decides (step 6, defect 1, W5): the percentage step snapped up
 * put a 50-62 kg stack (7.5% rounds to 5 kg) on reps first while 45 kg stepped.
 */
export function isSmallLoad(kg: number, exerciseName: string): boolean {
  const entry = getExerciseEntry(exerciseName)
  const loaded = !!entry && isExternallyLoaded(entry)
  return kg > 0 && (loaded ? smallestStepKg(entry!, kg) : calculateIncrement(kg)) / kg > (loaded ? smallLoadStepShare(entry!) : SMALL_LOAD_STEP_SHARE)
}

const tooEasyRepsFirstNote = (kg: number, stepKg: number, target?: number | null) =>
  `Too easy last time, but one step (${stepKg}kg) is a big jump at ${kg}kg, so reps first: ${target != null && target > 0 ? `${target} on every set` : 'add reps on every set'}, then up.`
export function tooEasyBarredStep(lastWeightKg: number, exerciseName: string, ctx: WorkingSetContext,
  /** The number that earns the step on a small load (reps-first.ts repsFirstTarget). */
  target?: number | null,
  /** What tooEasyMove answered for the sets he did, where the caller has asked. */
  asked?: TooEasyMove,
): { weightKg: number; didProgress: boolean; findWeight: false; note: string; repsTarget?: number } | null {
  const move = asked ?? tooEasyMove(lastWeightKg, exerciseName, ctx)
  if (move === 'search') return null
  if (move === 'hold') return { weightKg: lastWeightKg, didProgress: false, findWeight: false, note: `Too easy last time, but from 28 weeks your weights hold, so it stays at ${lastWeightKg}kg.` }
  const entry = getExerciseEntry(exerciseName)
  const stepKg = entry && isExternallyLoaded(entry) ? getLoadIncrementKg(entry, categorize(entry), lastWeightKg) : calculateIncrement(lastWeightKg)
  if (move === 'reps_first') {
    return { weightKg: lastWeightKg, didProgress: false, findWeight: false, ...(target != null && target > 0 ? { repsTarget: target } : {}),
      note: tooEasyRepsFirstNote(lastWeightKg, stepKg, target) }
  }
  const weightKg = lastWeightKg + stepKg
  return { weightKg, didProgress: true, findWeight: false,
    note: `Too easy last time, so up a step to ${weightKg}kg today. Still easy next time and it goes up another.` }
}

/** One search step up from a weight that was too easy: 10%, and never less than one real step. */
export function findWeightStartKg(lastWeightKg: number, exerciseName: string): number {
  const entry = getExerciseEntry(exerciseName)
  if (!entry || !isExternallyLoaded(entry)) return lastWeightKg + calculateIncrement(lastWeightKg)
  const oneStep = lastWeightKg + getLoadIncrementKg(entry, categorize(entry), lastWeightKg)
  return Math.max(oneStep, roundToPlate(lastWeightKg * 1.1, loadingMode(entry)))
}

// ---------------------------------------------------------------------------
// HOW FAR ONE SESSION AT THE TOP MOVES THE WEIGHT (Builder B4, 11 Dec 2026; the coaching rulebook's T7, the audit's L3;
// docs/plans/load-session-fixes.md). Double progression as a coach runs it:
//   - every prescribed set at the top of its range, not Hard: one step, reps back to the bottom;
//   - any set two or more past the top: two steps;
//   - CATCH-UP: two steps for a lift's first three logged sessions (the plan's number is a guess about a stranger), or
//     when the sets say the weight is more than 15% under what he can do for today's top with 2 in reserve;
//   - the PER-SESSION CAP: no more than 10% for a lower-body compound and 5% for anything else, never below one step;
//   - the SMALL-LOAD RULE: where the implement's smallest real step is a big share of the weight (isSmallLoad), reps first,
//     to one number that stays put, then the step (reps-first.ts, 22 Dec 2026);
//   - TWO SILENT SESSIONS AT THE TOP (weekly progression step 3, W5), and 3+ over the top on the last set: CLEARLY TOO
//     EASY, which ASKS on the card (his playbook of 19 Dec 2026, easy-ask.ts) rather than jumping two steps unasked;
//   - NO CATCH-UP for a beginner, a beginner's or novice's lift that loads the spine, or a lift on a joint on his
//     injuries list: one step at a time. (A first session back after a break never reaches here: the layoff rule holds.)
// Pure, so the gates ask it rather than read it.
// ---------------------------------------------------------------------------
const CATCH_UP_EXPOSURES = 3
const UNDERLOADED_SHARE = 0.15
/** Reps left in the tank a loading week aims at (RPE 8). */
const TARGET_RIR = 2

export interface StepContext {
  lastWeightKg: number
  stepKg: number
  /** The prescribed working sets' reps, last session. */
  reps: readonly number[]
  /** The range that session was prescribed. */
  low: number
  high: number
  /** Today's top, for the under-loading reading. */
  todayHigh: number
  effort: LiftEffort | null
  /** Logged sessions of this lift up to and including the last one. */
  exposures: number
  lowerBodyCompound: boolean
  noCatchUp: boolean
}
// ('top_twice', W5's silent two steps, is gone: two silent sessions at the top now ASK, his playbook of 19 Dec 2026.)
export type StepWhy = 'top' | 'past_top' | 'catch_up' | 'under'
export interface StepAnswer { steps: number; why: StepWhy }

export function stepsEarned(c: StepContext): StepAnswer {
  if (!(c.lastWeightKg > 0) || !(c.stepKg > 0) || c.reps.length === 0) return { steps: 1, why: 'top' }
  // (A SMALL LOAD never reaches here: reps first, its own number and its own step, readClimb below.)
  let steps = 1
  let why: StepWhy = 'top'
  if (c.reps.some(r => r >= c.high + 2)) { steps = 2; why = 'past_top' }
  if (c.noCatchUp) return { steps: 1, why: 'top' }
  if (c.exposures <= CATCH_UP_EXPOSURES && steps < 2) { steps = 2; why = 'catch_up' }
  // NO ANSWER IS DONE AS PRESCRIBED (step 6, defect 4, W5; the lead's review: "an untyped tick is done as prescribed,
  // never 0 in reserve"): the plan's loading weeks aim at 2 in reserve, so silence reads as that, like "About right".
  const rir = c.effort == null || c.effort === 'right' ? TARGET_RIR : 0
  const e1 = Math.max(...c.reps.map(r => c.lastWeightKg * (1 + (r + rir) / 30)))
  const fits = e1 / (1 + (c.todayHigh + TARGET_RIR) / 30)
  if (fits > c.lastWeightKg * (1 + UNDERLOADED_SHARE) && steps < 2) { steps = 2; why = 'under' }
  const maxSteps = Math.max(1, Math.round((sessionRaiseCeilingKg(c.lastWeightKg, c.stepKg, c) - c.lastWeightKg) / c.stepKg))
  if (steps > maxSteps) { steps = maxSteps; if (steps === 1) why = 'top' }
  return { steps, why }
}

/** The most one session may move a lift (L3, and the new-accessory price, L2): 10% a lower-body compound, else 5%. */
export function perSessionCap(exerciseName: string): number {
  return progressionShape(exerciseName, {}).lowerBodyCompound ? PER_SESSION_CAP_LOWER_COMPOUND : PER_SESSION_CAP_OTHER
}

/** The line under a lift the card is asking about (new wording, for his sign-off). */
function easyAskNote(why: EasyAsk['why'], high: number): string {
  // Never names a weight: his tap changes the weight, and a line saying the old one would then be wrong (verify:easy-ask).
  return why === 'past_top'
    ? `Well past ${high} reps on your last set last time: pick your step below.`
    : `Every set at ${high} reps two sessions running: pick your step below.`
}

/** The one-line reason a step was taken, for the card. */
function stepNote(a: StepAnswer, high: number, weightKg: number): string {
  switch (a.why) {
    case 'past_top': return `Past ${high} reps last time, so two steps: up to ${weightKg}kg. Reps reset toward the bottom of the range.`
    case 'catch_up': return `Hit ${high} reps on every set in one of your first sessions on this lift, so two steps: up to ${weightKg}kg while it finds your level.`
    case 'under': return `Your sets say this weight is well under what you can do, so two steps: up to ${weightKg}kg.`
    default: return `Hit ${high} reps on every set last time — up to ${weightKg}kg. Reps reset toward the bottom of the range.`
  }
}

/**
 * NO CATCH-UP FOR THIS LIFT AND THIS LIFTER (lifter-context.ts; the lead's review, S1 and H2): a beginner, a novice's
 * spinal lift, a joint on his injuries list, an injury he described that the app cannot place, pregnancy, and ANYTHING
 * NOT KNOWN (no level, no injuries list, no catalogue entry). One answer for the card, the swap and the summary.
 */
export function catchUpBarred(exerciseName: string, ctx: Pick<WorkingSetContext, 'experience' | 'flaggedJoints' | 'otherInjury' | 'pregnant' | 'healthKnown' | 'healthCondition'>): boolean {
  const entry = getExerciseEntry(exerciseName)
  if (!entry) return true
  const exp = ctx.experience
  if (exp == null || exp === '' || ctx.flaggedJoints == null) return true
  // A health-conditions list not read is not known (pregnancy lives there): no catch-up (the lead's review, 18 Dec 2026).
  if (ctx.otherInjury || ctx.pregnant || ctx.healthKnown === false || ctx.healthCondition === true) return true
  const spine = (entry.loads_joints ?? []).includes('lower_back_axial')
  const flagged = (entry.loads_joints ?? []).some(j => (ctx.flaggedJoints ?? []).includes(j))
  return exp === 'beginner' || (exp === 'novice' && spine) || flagged
}

/** Lower-body compound (10% a session) and the no-catch-up cases, read off the catalogue and who is lifting. */
export function progressionShape(exerciseName: string, ctx: WorkingSetContext): MoveShape {
  const entry = getExerciseEntry(exerciseName)
  if (!entry) return { lowerBodyCompound: false, noCatchUp: true }
  const compound = entry.mechanics_tier === 'tier1_compound' || entry.mechanics_tier === 'tier2_compound'
  const lowerBodyCompound = compound && ['hip_hinge', 'knee_dominant', 'single_leg'].includes(entry.movement_pattern)
  return { lowerBodyCompound, noCatchUp: catchUpBarred(exerciseName, ctx) }
}

/**
 * TODAY'S CARD SHOWS THE NUMBER THE LOG EARNED — in all three places it is
 * written, not just in the label above it.
 *
 * Ashley, 14 Sep 2026, from a real session: "the main header prominently
 * displays 40kg, but the pre-filled numbers in the set input rows show 35kg,
 * making it confusing to know which weight to hit." Both numbers were the
 * app's: 40 was what generation printed weeks ago, 35 was her last session.
 * The card labelled the 40 "from your last session" and printed "Held at
 * 35kg" underneath it.
 *
 * The cause was narrow. getDoubleProgressionRecommendation's answer reached
 * the chip's SOURCE (so the label changed) and the note (so the sentence
 * changed) and never reached the figure. The added-load path five lines away
 * in TodayPanel already substituted, with a comment saying exactly why; the
 * ordinary-weight case was left out. See docs/plans/one-lift-one-number-today.md.
 *
 * WHY A COPY. The stored plan is not touched. Re-anchoring the printed FUTURE
 * weeks to logged numbers is deliberately an offer (beat-target-offer.ts).
 * This is today's card only, which is why the browse and peek surfaces — which
 * never receive a recommendation — keep showing plan figures and are right to.
 *
 * WHY ALL THREE FIELDS. rebuildLoadForExercise in exercise-plan.ts states the
 * rule this function exists to keep: `suggested_load_kg`, `suggested_load` and
 * `per_set_load` are three views of one number, every screen reads a different
 * one, so they move together or they contradict each other. The header reads
 * the first, the S-chips read the third, and the set-grid default reads the
 * third then the first.
 *
 * WHY THE RAMP IS SCALED, NOT FLATTENED. per_set_load is built from
 * getSetPercents, so a strength-phase main lift climbs to its top set.
 * rebuildLoadForExercise flattens — safely, because neither of its callers
 * ever meets a ramp — but flattening here would turn a ramped session into
 * five top sets, which is materially harder work than the plan prescribed.
 * Each set keeps its own share of the top and is re-rounded to something
 * loadable.
 *
 * WHY THE CEILING IS APPLIED HERE. getDoubleProgressionRecommendation returns
 * `lastWeight + increment` with no ceiling of its own, which was harmless
 * while the number only chose a label. The moment it is displayed, somebody
 * who hit their reps on the heaviest dumbbell they own would be shown a
 * weight they cannot load.
 */
export function withWorkingLoadKg<T extends Exercise>(ex: T, targetKg: number, profile?: UserProfile): T { return onRackOf(profile, () => workingLoadOnTheRack(ex, targetKg, profile)) }
function workingLoadOnTheRack<T extends Exercise>(ex: T, targetKg: number, profile?: UserProfile): T {
  const entry = getExerciseEntry(ex.name)
  // No catalogue entry means no loading mode, no plate step and no ceiling —
  // nothing to round or clamp against. Returning the exercise untouched keeps
  // the plan's own (self-consistent) figures rather than inventing rounding.
  if (!entry || ex.suggested_load_kg == null) return ex

  const mode = loadingMode(entry)
  const labelMode = labelModeForEntry(entry)
  // PROFILE OPTIONAL, AND THE FALLBACK IS THE POINT. TodayPanel's row props
  // declare it optional, so gating the whole substitution on it would have
  // reintroduced the two-number screen on exactly the path where nobody was
  // looking. Without a profile the app's own table still clamps; what is lost
  // is only the downward correction from a stated kit ceiling.
  const category = categorize(entry)
  const ceiling = profile
    ? effectiveLoadingCeilingKg(entry, category, profile)
    : getLoadingCeilingKg(entry, category)
  // NOT PLATE-ROUNDED, and this was measured rather than reasoned. Rounding a
  // logged 9kg dumbbell to the app's 2kg rack step printed 10kg in the header
  // above a note reading "Held at 9kg" and set rows prefilled at 9 — Ashley's
  // own bug again, one kilo apart, reproduced by verify:one-number on its
  // first run. roundToPlate exists to make a number the APP INVENTED
  // loadable; a weight that came off the bar is loadable by proof, and a
  // progressed one is that weight plus an implement-sized increment. The only
  // invented number here is the ceiling, so that is the only one rounded — and
  // downward, so a clamp can never raise what it was clamping.
  const clamped = Math.min(targetKg, ceiling)
  const top = clamped < targetKg ? Math.min(roundToPlate(clamped, mode), ceiling) : clamped

  const planTop = ex.suggested_load_kg
  const perSet = ex.per_set_load && ex.per_set_load.length > 0 && planTop > 0
    ? ex.per_set_load.map(s => {
        // The set's OWN share of the plan's top set, carried onto the new one.
        // A set at 100% stays at the top exactly, so the heaviest chip and the
        // header can never round apart.
        const kg = s.load_kg >= planTop ? top : roundToPlate((top * s.load_kg) / planTop, mode)
        return { ...s, load_kg: kg, display: formatLoad(kg, labelMode) }
      })
    : ex.per_set_load

  return { ...ex, suggested_load_kg: top, suggested_load: formatLoad(top, labelMode), per_set_load: perSet }
}

/**
 * True double progression from the trainee's actual last session, per the
 * rule this app shows next to every loaded exercise: hit the top of the rep
 * range on every set → the weight goes up by one loading-mode-sized
 * increment; anything short of that → hold the weight and chase reps first.
 * `sessionDate` scopes the lookup to sessions strictly before it, so
 * re-running this mid-session doesn't pick up sets just logged today.
 */
export async function getDoubleProgressionRecommendation(
  profileId: string,
  exerciseName: string,
  sessionDate: string,
  prescribedRepRangeHigh: number,
  ctx: WorkingSetContext = {},
): Promise<DoubleProgressionRecommendation | null> {
  const said = await recommendFromLog(profileId, exerciseName, sessionDate, prescribedRepRangeHigh, ctx)
  // Off the first session back, the weight he did there was another rep range's: the line names today's, never a "last time" he did not do.
  if (!said || !ctx.planOn?.(said.lastDate ?? '')?.eased) return said
  return { ...said, note: `Your first session back was eased on purpose. Back to ${said.weightKg}kg for ${ctx.repRangeLow != null && ctx.repRangeLow !== prescribedRepRangeHigh ? `${ctx.repRangeLow}-` : ''}${prescribedRepRangeHigh} today.` }
}

async function recommendFromLog(
  profileId: string,
  exerciseName: string,
  sessionDate: string,
  prescribedRepRangeHigh: number,
  ctx: WorkingSetContext,
): Promise<DoubleProgressionRecommendation | null> {
  const exerciseId = getExerciseId(exerciseName)
  const read = ctx.readSets ?? lastSessionReader(profileId, exerciseId, { onFail: ctx.onReadFail })
  const entry = getExerciseEntry(exerciseName)
  const loaded = !!entry && isExternallyLoaded(entry)
  const low = ctx.repRangeLow
  const todayRange: [number, number] = [low ?? prescribedRepRangeHigh, prescribedRepRangeHigh]
  const planOn = (date: string | null | undefined) => (date && ctx.planOn ? ctx.planOn(date) : null)
  const planRead = (before: string) => planSessionSets(read, before, ctx.offPlan, low, { prescribedSets: ctx.prescribedSets, name: exerciseName })
  let sessionSets = await planRead(sessionDate)
  if (sessionSets.length === 0) return null
  const lastTrainedDate = (await read(sessionDate))[0]?.date
  // THE SAME LIFT ON TWO DAYS AT TWO RANGES (22 Dec 2026): Friday's 50 kg for 11-13 is not Tuesday's weight for 8-10. The
  // last session at today's range speaks; with none in reach, the other day's is said in today's reps (saidToday below).
  for (let i = 0, back = sessionSets; i < 4 && back.length > 0 && back[0].date; i++) {
    const at = planOn(back[0].date)
    if (!at?.otherDay || at.kind !== 'loading') { if (daysBetween(back[0].date, sessionDate) <= 21) sessionSets = back; break }
    back = await planRead(back[0].date)
  }

  // Build-up rows out before either question is asked — they are what froze
  // her deadlift at 95kg and her rows at 20kg.
  const working = workingSetsOf(sessionSets, ctx)
  const lastDate = sessionSets[0]?.date
  /** The sets a session is complete against: today's, or its own day's where that day asked for fewer. */
  const setsAskedOn = (date: string | undefined) => (ctx.prescribedSets == null ? null : Math.min(ctx.prescribedSets, planOn(date)?.sets ?? ctx.prescribedSets))
  /** The sets its own day prescribed: the evidence. Today's fewer (a deload's two) never throw one of them away. */
  const prescribedOn = (date: string | undefined) => planOn(date)?.sets ?? ctx.prescribedSets ?? null
  const asked = setsAskedOn(lastDate)
  // THE RANGE A LIFT IS HELD TO IS THE ONE ITS BLOCK OPENED AT (22 Dec 2026). The printed plan climbs a rep or two a week
  // where it holds the weight, and the card read that climb as a new bar: "15 on every set moves the weight up" became 17,
  // then 19, and 54-73% of those sessions fell short of a range nobody gains in a week. Reps climb inside the range; when
  // its top is reached the weight goes up and they start again at its bottom.
  const opened = (own: [number, number] | null, at: [number, number] | null | undefined) => (own && at && at[0] < own[0] ? at : own)
  const aim = opened(todayRange, ctx.planToday?.opening)!
  // EACH SESSION AGAINST ITS OWN BLOCK (L5). On a small load today's bottom counts too, where a new block's is lower.
  const rangeFor = (sets: ExerciseSetLog[]): [number, number] | null => {
    const at = planOn(sets[0]?.date)
    const own = opened(at?.range ?? (sets[0]?.date && ctx.rangeOn ? ctx.rangeOn(sets[0].date) : null) ?? (low != null ? todayRange : null), at?.opening)
    return own && aim[0] < own[0] && isSmallLoad(maxWorkingWeight(sets), exerciseName) ? [aim[0], own[1]] : own
  }
  const stoppedNote = (kg: number) => `Held at ${kg}kg — last time stopped after ${working.length} of ${asked} sets.`
  // A SESSION THAT WAS ONLY WARMED UP IS NOT EVIDENCE OF ANYTHING, and saying
  // so out loud is the other half of the fix. Filtering alone is not enough:
  // a day logged as 20x10, 50x5, 70x3 and then abandoned collapses to its
  // heaviest BUILD-UP row, and the caller stores the recommendation whether or
  // not it progressed — so the card would print 70kg as the working weight and
  // the next session's ramp would be scaled from it. Returning null leaves the
  // plan's own prescription standing, which is the honest answer to "I have no
  // complete session to judge".
  // CUT SHORT AND OUT OF REACH (22 Dec 2026): one rep at 60 and he stopped read "held, stopped after 1 of 4 sets" at every
  // session. Where the sets he did were short of the range or Too hard, they are judged like any other session's (below):
  // stopping early never saves a weight he cannot lift. Never on rows that were guessed to be build-up.
  const stopped = asked != null && working.length < asked && working.length > 0 && working.length === sessionSets.length
  const stoppedOn = stopped ? readSession(working, rangeFor(working), prescribedOn(lastDate), planOn(lastDate)?.perSetKg ?? ctx.perSetLoadKg) : null
  if (asked != null && working.length < asked && !(stoppedOn && (stoppedOn.short || stoppedOn.effort === 'hard'))) {
    // A FIND-YOUR-WEIGHT SESSION CLIMBS ON PURPOSE, so its early sets look like build-up and the guard above would
    // throw the whole session away and hand back the plan's stale number. When every set was logged and the session
    // before it was the "too easy" one, the heaviest set IS the answer that session went looking for.
    const searchDate = sessionSets[0]?.date
    // AN UNFINISHED SESSION HOLDS (Builder B4, 11 Dec 2026, the audit's L8): it used to return nothing and the card fell
    // back to the printed number with no word, up or down. The sets he did are evidence of the weight; the sets he did
    // not are not evidence of more. So it holds at what he lifted (the card takes the lower of that and the plan) and
    // says so. A session that holds no working row at all is still nothing to judge.
    const incomplete = (): DoubleProgressionRecommendation | null => {
      // Never where rows were GUESSED to be build-up (a session from before warm-up rows were marked, 17 Sep 2026, whose
      // climb was read by weight): an abandoned climb would hold at a build-up row (the old guard above).
      if (working.length === 0 || !searchDate || working.length < sessionSets.length) return null
      const read = readSession(working, rangeFor(working), prescribedOn(searchDate), planOn(searchDate)?.perSetKg ?? ctx.perSetLoadKg)
      const kg = read.kg
      return { weightKg: kg, lastWeightKg: kg, didProgress: false, incomplete: true, effort: read.effort, fellShort: false, lastDate: searchDate, lastTrainedDate, judged: read.judged, reached: read.lowest, opening: aim, ...(read.range ? { lastRange: read.range } : {}), repsRow: heldRow(aim, read.lowest), holding: true,
        note: stoppedNote(kg) }
    }
    if (sessionSets.length < asked || !searchDate) return incomplete()
    const before = workingSetsOf(await planRead(searchDate), ctx)
    if (sessionEffort(before) !== 'easy') return incomplete()
    const found = provedWeightKg(sessionSets, rangeFor(sessionSets)?.[0])
    const feltAfter = sessionEffort(sessionSets)
    if (feltAfter === 'easy') {
      const barredStep = tooEasyBarredStep(found, exerciseName, ctx, openingTarget(found, exerciseName, aim))
      if (barredStep) return { ...barredStep, lastWeightKg: found, effort: feltAfter, fellShort: false, lastDate: searchDate, lastTrainedDate }
      const weightKg = findWeightStartKg(found, exerciseName)
      return { weightKg, lastWeightKg: found, didProgress: true, findWeight: true, effort: feltAfter, fellShort: false, lastDate: searchDate, lastTrainedDate,
        note: `Still too easy at ${found}kg, so today starts at ${weightKg}kg. Go up again if it's still easy: your heaviest good set becomes your weight.` }
    }
    return { weightKg: found, lastWeightKg: found, didProgress: found > provedWeightKg(before, rangeFor(before)?.[0]), effort: feltAfter, fellShort: false, lastDate: searchDate, lastTrainedDate,
      note: `You found ${found}kg last time: that's your weight today.` }
  }

  const readOf = (sets: ExerciseSetLog[], bottom?: number) => {
    const range = rangeFor(sets), at = planOn(sets[0]?.date)
    return readSession(sets, range && bottom != null && bottom < range[0] ? [bottom, range[1]] : range, prescribedOn(sets[0]?.date), at ? at.perSetKg : ctx.perSetLoadKg)
  }
  const lastPlan = planOn(lastDate), todayPlan = ctx.planToday ?? planOn(sessionDate)
  let last = readOf(working)
  const effort = last.effort
  const stepAt = (kg: number) => (loaded ? getLoadIncrementKg(entry!, categorize(entry!), kg) : calculateIncrement(kg))
  // REPS FIRST ON A SMALL LOAD: the number, the row and whether the step is earned, over every session at this weight. The
  // first weight past a small load is read the same way for its range: he may have come up to it from a lower one.
  const small = isSmallLoad(last.kg, exerciseName)
  const climb = small || isSmallLoad(last.kg - stepAt(last.kg), exerciseName) ? await readClimb() : null
  const first = small ? climb : null
  const held = climb?.opening ?? aim
  /** Short of the row that day's card showed, whatever lower range he came up to this weight from: it never earns a raise. */
  const shortOfCard = last.short
  if (climb && last.range && climb.opening[0] < last.range[0]) {
    // He came up to this weight from a block with lower reps, so that range is the one he is held to.
    last = { ...last, range: small ? [climb.opening[0], last.range[1]] : climb.opening, short: last.judged.some(s => s.reps_completed < climb.opening[0]) }
  }
  const lastWeight = last.kg
  const increment = stepAt(lastWeight)
  const [lastLow, lastHigh] = last.range ?? aim
  const reps = last.judged.map(s => s.reps_completed)
  // THAT WEIGHT IN TODAY'S REPS, where last time was another block's or another day's range: his best set there, with the
  // reps he had left, taken to today's top with 2 in reserve (the reading a deload resume uses).
  const otherRange = !!lastPlan?.range && lastPlan.kind === 'loading' && (lastPlan.otherDay || (todayPlan?.block != null && lastPlan.block !== todayPlan.block))
    && !(lastPlan.range[0] === todayRange[0] && lastPlan.range[1] === todayRange[1])
  const saidTodayKg = otherRange ? saidInReps(last.judged.map(s => ({ kg: Number(s.weight_kg), reps: s.reps_completed })), effort, todayRange[1], kg => (loaded ? roundToPlate(kg, loadingMode(entry!)) : kg)) : undefined
  const tried = last.sets.filter(s => Number(s.weight_kg) > lastWeight).sort((a, b) => Number(b.weight_kg) - Number(a.weight_kg))[0]
  const said = { effort, fellShort: last.short, ...(tried ? { triedKg: Number(tried.weight_kg), failedKg: failedAbove(last.sets.map(s => Number(s.weight_kg)), lastWeight)! } : {}), lastDate, lastTrainedDate, reached: last.lowest, lastWeightKg: lastWeight, judged: last.judged, opening: held, ...(last.range ? { lastRange: last.range } : {}),
    ...(saidTodayKg != null ? { saidTodayKg } : {}), ...(first ? { repsTarget: first.target, repsRow: first.row, earned: first.earned } : held[0] !== todayRange[0] || held[1] !== todayRange[1] ? { repsRow: held } : {}) }

  /** He tried a heavier weight and could not do it for the range: the weight today is the one he can. */
  const triedNote = (goal: number) => `${lastWeight}kg today: ${Number(tried.weight_kg)}kg stopped at ${tried.reps_completed} last time. ${goal} on every set at ${lastWeight}kg moves the weight up.`

  /** The session before the last one, read only where a rule needs two running. */
  const sessionBefore = async (evenCutShort = false): Promise<ExerciseSetLog[]> => {
    if (!lastDate) return []
    const before = workingSetsOf(await planRead(lastDate), ctx)
    // THE TESTING WEEK IS NO EVIDENCE OF TWO HARD SESSIONS RUNNING (22 Dec 2026): it asks for sets near the limit to find
    // the weight, so a Hard there and a Hard in week 2 is one hard session, not two. A deload is lighter on purpose.
    // (Nor is the first session back after weeks away, 28 Dec 2026: lighter and easier on purpose too.)
    const was = planOn(before[0]?.date)
    if (was?.kind === 'testing' || was?.kind === 'deload' || was?.eased) return []
    return !evenCutShort && before.length < (setsAskedOn(before[0]?.date) ?? 0) ? [] : before
  }

  // HARD, OR SHORT OF THE RANGE: hold, and never add. Two such sessions running come down one step. (sessionHoldReason, the
  // forecast's reading, is the same rule; here a try above the plan's weight does not make the plan's weight short.)
  if (effort === 'hard' || last.short) {
    // ...AND THE ROW ASKS FOR WHAT HE GOT (reps-first.ts heldRow), never more; the number that moves the weight stands.
    const asks = { repsRow: heldRow([held[0], first ? first.target : held[1]], last.lowest), holding: true }
    const before = lastPlan?.kind === 'testing' || lastPlan?.eased ? [] : await sessionBefore(true)
    const was = before.length > 0 ? readOf(before, held[0]) : null
    // ONE SESSION IS ENOUGH WHERE THE WEIGHT WAS OUT OF REACH (reps-first.ts outOfReach). Otherwise two Hard or short running.
    const tooHeavy = last.short && outOfReach(last.judged.filter(s => Number(s.weight_kg) === lastWeight).map(s => s.reps_completed), lastLow)
    if (tooHeavy || (was && was.kg >= lastWeight && (was.effort === 'hard' || was.short))) {
      const floor = loaded ? Math.min(lastWeight, lightestStepDownKg(entry!)) : 0
      const weightKg = Math.max(floor, lastWeight - increment)
      const lostReps = last.short || !!was?.short || stopped || before.length < (setsAskedOn(before[0]?.date) ?? 0)
      // CHECKED FOR SIZE, as a step up is: on a small load only when the reps he got fit the lighter weight better.
      if (weightKg < lastWeight && (!small || stepDownFits(lastWeight, increment, last.lowest, lastLow))) {
        return { ...said, repsRow: held, repsTarget: undefined, earned: undefined, weightKg, didProgress: false,
          note: tooHeavy ? `Well short of ${lastLow} reps last time, so down to ${weightKg}kg today to get the reps back.` : lostReps ? `Hard two sessions running, so down to ${weightKg}kg to get the reps back.` : `Too hard two sessions running, so down to ${weightKg}kg today.${ctx.latePregnant ? '' : ' Every rep was there: it climbs again from here.'}` }
      }
      if (weightKg < lastWeight) {
        return { ...said, ...asks, weightKg: lastWeight, didProgress: false,
          note: `Hard two sessions running, but a step down (${increment}kg) is a big drop at ${lastWeight}kg, so the same weight: stop each set with a rep or two left.` }
      }
    }
    if (stopped) return { ...said, ...asks, weightKg: lastWeight, didProgress: false, incomplete: true, note: stoppedNote(lastWeight) }
    return { ...said, ...asks, weightKg: lastWeight, didProgress: false,
      note: effort === 'hard'
        ? `Hard last time, so holding at ${lastWeight}kg.`
        : `Held at ${lastWeight}kg — short of ${lastLow} reps on a set last time. Get the reps before adding load.` }
  }

  // TOO EASY: today finds the weight, or, for a lifter held to one step, one step (or reps first, below). Said of a session
  // whose weight came down part way, it was said of the lighter sets, so it raises nothing by itself.
  const easySaid = effort === 'easy' && last.whole ? tooEasyMove(lastWeight, exerciseName, ctx, { reps, target: first?.earned ? 0 : null, low: held[0] }) : null
  // (Said twice running at one weight, it is one step, short of the number or not.)
  const easyMove = easySaid === 'reps_first' && first?.easyAgain ? 'step' : easySaid
  if (easyMove != null && easyMove !== 'reps_first' && !(shortOfCard && easyMove !== 'hold')) {
    const barredStep = tooEasyBarredStep(lastWeight, exerciseName, ctx, null, easyMove)
    if (barredStep) return { ...said, repsRow: first ? first.next : held, repsTarget: undefined, ...barredStep }
    const weightKg = first ? Math.round((lastWeight + increment) * 100) / 100 : findWeightStartKg(lastWeight, exerciseName)
    return { ...said, repsRow: first ? first.next : held, repsTarget: undefined, weightKg, didProgress: true, findWeight: true,
      note: `Too easy last time, so today starts at ${weightKg}kg. Go up again if it's still easy: your heaviest good set becomes your weight.` }
  }

  // REPS FIRST: the number reached on every set is one real step, whatever he answered; short of it, the weight waits.
  if (first) {
    if (first.earned) {
      const weightKg = Math.round((lastWeight + increment) * 100) / 100
      return { ...said, repsRow: first.next, weightKg, didProgress: true,
        note: `${first.target} on every set at ${lastWeight}kg, so up a step to ${weightKg}kg. ${first.next[0] < aim[0] ? `It's a big jump at this weight, so ${first.next[0]} reps is enough today.` : 'Reps start again at the bottom of the range.'}` }
    }
    if (first.waits) {
      return { ...said, weightKg: lastWeight, didProgress: false,
        note: `Same ${lastWeight}kg: you have ${first.target} on every set, but the next weight (${Math.round((lastWeight + increment) * 100) / 100}kg) is too big a jump just yet. Keep the ${first.target}s, and say when they feel too easy.` }
    }
    return { ...said, weightKg: lastWeight, didProgress: false,
      note: tried ? triedNote(first.target) : easyMove === 'reps_first' ? tooEasyRepsFirstNote(lastWeight, increment, first.target)
        : `Same ${lastWeight}kg: one step (${increment}kg) is a big jump at this weight, so reps first. ${first.target} on every set, then up.` }
  }

  // ANOTHER RANGE, AND NONE OF ITS OWN TO READ: that set in today's reps, never past one session's move.
  if (saidTodayKg != null && lastPlan!.otherDay) {
    const weightKg = Math.min(saidTodayKg, sessionRaiseCeilingKg(lastWeight, increment, progressionShape(exerciseName, ctx)))
    return { ...said, repsRow: aim !== todayRange ? aim : undefined, weightKg, didProgress: false,
      note: `From your ${lastWeight}kg × ${Math.max(...reps)} on your other day: ${weightKg}kg for ${todayRange[0]}-${todayRange[1]} reps.` }
  }

  // THE TOP OF THE RANGE THAT SESSION WAS PRESCRIBED (L5): 8 on a 6-8 is the top, even when today reads 7-9.
  if (last.whole && last.judged.every(s => s.reps_completed >= lastHigh && !repsLookImpossible(s.reps_completed, lastHigh))) {
    const shape = progressionShape(exerciseName, ctx)
    // A SESSION THAT CLIMBED TO THIS WEIGHT HAS HAD ITS RISE (1 Jan 2027, docs/plans/sim-lived.md fault 6): 117.5 up to 157.5 in one session
    // "hit the top on every set" and was given two steps more, on one set at 157.5. Only the sets AT the weight speak, and the catch-up waits.
    const climbed = !last.ramped && lastWeight > sessionRaiseCeilingKg(Number(last.sets[0].weight_kg), increment, shape)
    const reps = last.judged.filter(s => !climbed || Number(s.weight_kg) === lastWeight).map(s => s.reps_completed)
    // The lift's logged sessions up to the last one, counted only as far as the catch-up window needs (L3).
    let exposures = 1
    for (let date = lastDate; date && exposures <= CATCH_UP_EXPOSURES; exposures++) {
      const earlier = await read(date)
      if (earlier.length === 0) break
      date = earlier[0]?.date
    }
    // TWO SILENT SESSIONS AT THE TOP (step 3): the session before, read only when this one carried no answer.
    let toppedTwiceSilent = false
    if (effort == null && !shape.noCatchUp) {
      const before = await sessionBefore()
      const was = before.length > 0 ? readOf(before) : null
      toppedTwiceSilent = was != null && was.range != null && was.effort == null && was.kg <= lastWeight && was.whole
        && was.judged.every(s => s.reps_completed >= was.range![1] && !repsLookImpossible(s.reps_completed, was.range![1]))
    }
    // CLEARLY TOO EASY ASKS, IT IS NEVER A SILENT JUMP (his playbook of 19 Dec 2026: "automatic for normal steps; it ASKS
    // when a lift looks clearly too easy"; the lead's definition, CSCS): 3+ reps over the range's top on the last
    // prescribed set, or every set at the top two sessions running with no effort answer. It REPLACES W5's silent two
    // steps for the ticker: two silent sessions at the top now earn the question, one step until he answers.
    const lastSetReps = last.judged[last.judged.length - 1]?.reps_completed ?? 0
    const clearlyEasy: EasyAsk['why'] | null = lastSetReps >= lastHigh + 3 ? 'past_top' : toppedTwiceSilent ? 'top_twice' : null
    const answer = stepsEarned({ lastWeightKg: lastWeight, stepKg: increment, reps, low: lastLow, high: lastHigh, todayHigh: held[1], effort, exposures: climbed ? Infinity : exposures, ...shape })
    const byStep = Math.round((lastWeight + answer.steps * increment) * 100) / 100
    // THE QUESTION (playbook): one normal step or two, both inside one session's cap (sessionRaiseCeilingKg) and never for
    // a lifter barred from catching up (he gets one step, no question). Shown until answered: what the rules earn without
    // the question (two steps past the top by 2+, his 11 Dec ruling; one step for the ticker), never past the larger.
    if (clearlyEasy && !shape.noCatchUp) {
      const smallKg = Math.round((lastWeight + increment) * 100) / 100
      const large = Math.min(Math.round((lastWeight + 2 * increment) * 100) / 100, sessionRaiseCeilingKg(lastWeight, increment, shape))
      if (large > smallKg + 1e-9) {
        const shown = Math.min(Math.max(byStep, smallKg), large)
        return { ...said, weightKg: shown, didProgress: true,
          easyAsk: { smallKg, largeKg: large, smallStepKg: increment, largeStepKg: Math.round((large - lastWeight) * 100) / 100, why: clearlyEasy },
          note: easyAskNote(clearlyEasy, lastHigh) }
      }
    }
    // CLEARLY OUTGROWN (18 Nov 2026, outgrown.ts): far past the top on every set, worked from the weakest set, inside the
    // one per-session ceiling (sessionRaiseCeilingKg: one step when he may not catch up), never below the steps above.
    const big = outgrownWeightKg(lastWeight, reps, lastLow, lastHigh, increment, shape)
    const capped = big != null ? Math.max(byStep, big) : byStep
    if (capped > byStep) {
      return { ...said, weightKg: capped, didProgress: true,
        note: `Well past ${lastHigh} reps on every set last time, so up to ${capped}kg. Reps reset toward the bottom of the range.` }
    }
    return { ...said, weightKg: byStep, didProgress: true, note: stepNote(answer, lastHigh, byStep) }
  }

  // ABOUT RIGHT, TWICE RUNNING AT ONE WEIGHT, every set done both times (a session he came down in to reach it is not one): a step.
  if (effort === 'right' && last.whole) {
    const before = await sessionBefore()
    const was = before.length > 0 ? readOf(before) : null
    if (was && was.kg === lastWeight && was.effort === 'right' && !was.short && was.whole) {
      const weightKg = lastWeight + increment
      return { ...said, weightKg, didProgress: true,
        note: `About right two sessions running at ${lastWeight}kg — up to ${weightKg}kg.` }
    }
  }

  // WHAT HE DID, THEN THE NUMBER THAT MOVES IT (22 Dec 2026: "every set got its 13+ reps" had stood over rows reading "last
  // time x 11", because it named TODAY's bottom; and "next time" was said of today). A shortfall is never what this line
  // says: reaching it means no set at this weight fell under the range (his 20 Nov report).
  return { ...said, weightKg: lastWeight, didProgress: false,
    note: tried
      ? triedNote(held[1])
      : `Same ${lastWeight}kg today. Last time: ${reps.join(', ')} reps. ${held[1]} on every set moves the weight up.` }

  /**
   * The lift's sessions read in order (reps-first.ts Climb), so today's answer is the one last week's card gave: the range he
   * is held to at this weight, the number, and whether it was reached and not yet answered. Deloads, the testing week and the
   * lift's other day are read past; a month without the lift starts it again.
   */
  async function readClimb(): Promise<{ target: number; row: [number, number]; opening: [number, number]; next: [number, number]; earned: boolean; waits: boolean; easyAgain: boolean }> {
    const fewest = fewestFor(exerciseName, ctx)
    const stepFor = (kg: number) => (loaded ? smallestStepKg(entry!, kg) : calculateIncrement(kg))
    const past: { was: SessionRead; range: [number, number]; otherDay: boolean; cutShort: boolean }[] = []
    let sets = working
    for (let i = 0, after = sessionDate; i < 60 && sets.length > 0; i++) {
      const date = sets[0].date, at = planOn(date)
      if (i > 0 && daysBetween(date, after) > 28) break
      after = date
      const was = readOf(sets)
      if (i === 0 || !(at?.kind === 'deload' || at?.kind === 'testing')) past.unshift({ was, range: at?.opening ?? was.range ?? aim, otherDay: i > 0 && !!at?.otherDay, cutShort: sets.length < (setsAskedOn(date) ?? 0) })
      sets = workingSetsOf(await planRead(date), ctx)
    }
    let climb: Climb | null = null
    // (One set of 20 and he stopped is not 20 on every set.)
    // WHAT EACH WEIGHT WAS GIVEN, so it keeps it: over a try at the next weight, and over his other day of the lift (whose
    // sessions say nothing else here).
    const named = new Map<number, Climb>()
    for (const { was, range, otherDay, cutShort } of past) {
      const at: Climb = openAt(otherDay ? null : climb, was.kg, range, stepFor(was.kg), fewest, named.get(was.kg))
      named.set(was.kg, at)
      if (otherDay) continue
      climb = at
      // ...AND A TRY AT THE NEXT WEIGHT THAT FELL SHORT SPENDS THE STEP THIS ONE EARNED: 20s at 4 kg, then 1 rep at 6 and back
      // to 4, said "20 on every set at 4kg, so up a step to 6kg" again every session. It is earned again at 4.
      const next = was.kg + stepAt(was.kg), tooMuch = failedAbove(was.sets.map(s => Number(s.weight_kg)), was.kg)
      const failed = (tooMuch != null && tooMuch <= next + 1e-9) || was.effort === 'hard' || was.judged.some(s => s.reps_completed < climb!.opening[0]) || was.judged.some(s => repsLookImpossible(s.reps_completed, climb!.target))
      const good = !failed && was.whole && !cutShort
      climb = { ...climb, best: failed ? 0 : good ? Math.max(climb.best, was.lowest) : climb.best, topped: good && was.lowest >= climb.target ? (climb.topped ?? 0) + 1 : 0 }
      // What he showed here. The number done again with nothing called Hard is a rep more in hand each time, four at most; "Too easy" again at a weight is two more than
      // the four it said the first time ("four or more" is the least it can mean).
      climb.easies = good && was.effort === 'easy' ? (climb.easies ?? 0) + 1 : 0
      if (good) climb.showed = { reps: was.lowest, reserve: was.effort === 'easy' ? 4 + 2 * Math.min(4, Math.max(0, climb.easies - 1)) : TARGET_RIR + Math.min(4, Math.max(0, climb.topped! - 1)) }
    }
    const now = openAt(climb, last.kg, aim, stepFor(last.kg), fewest, named.get(last.kg))
    const upKg = Math.round((last.kg + stepAt(last.kg)) * 100) / 100, next = afterStepRow(openAt(now, upKg, aim, stepFor(upKg), fewest).opening)
    // A STEP HE COULD NOT USE WAITS (2 Jan 2027): 4 kg to 6 is half as much again, and nobody who does 4 for 15 does 6 for six.
    const fits = (reps: number, reserve: number) => repsAfterStep(last.kg, reps, reserve, upKg) >= Math.min(fewest, aim[0])
    const reached = now.best >= now.target, can = !now.showed || fits(Math.max(now.best, now.showed.reps), now.showed.reserve)
    return { target: now.target, opening: now.opening, earned: reached && can, waits: reached && !can, easyAgain: (now.easies ?? 0) > 1 && can, row: repsFirstRow(now.opening, now.target, last.lowest), next }
  }
}

/** The lightest of a session's weights above the one it proved: every set above that one fell short of the range. */
function failedAbove(kgs: readonly number[], provedKg: number): number | null {
  const over = kgs.filter(k => k > provedKg)
  return over.length ? Math.min(...over) : null
}

/** One logged session read for the next weight: the prescribed sets, the weight they proved, and how they went at it. */
interface SessionRead {
  /** The prescribed sets, in order (a set added after them is volume and history, never the evidence: 4 Dec 2026, P9). */
  sets: ExerciseSetLog[]
  range: [number, number] | null
  kg: number
  /** The prescribed sets at that weight or lighter: a try above it that fell short says nothing about this weight. */
  judged: ExerciseSetLog[]
  lowest: number
  /** A set at this weight (or lighter) fell under the bottom of its range. */
  short: boolean
  /** Every prescribed set was done at this weight: none tried heavier, none taken lighter after it. */
  whole: boolean
  /** The plan asked for different weights set by set. */
  ramped: boolean
  effort: LiftEffort | null
}
/** One session read as the card reads it on the date it was done: its own day's sets, and the range its block opened at. */
export function readSessionOn(sets: ExerciseSetLog[], ctx: WorkingSetContext): SessionRead {
  const at = ctx.planOn?.(sets[0]?.date)
  return readSession(sets, at?.range ? (at.opening ? lowerOf(at.range, at.opening) : at.range) : null, at?.sets ?? null, at?.perSetKg)
}
function readSession(working: ExerciseSetLog[], range: [number, number] | null, asked: number | null, perSetLoadKg?: readonly number[]): SessionRead {
  const ordered = [...working].sort((a, b) => a.set_number - b.set_number)
  const sets = asked != null && ordered.length > asked ? ordered.slice(0, asked) : ordered
  const ramped = (perSetLoadKg?.length ?? 0) > 1 && Math.min(...perSetLoadKg!) < Math.max(...perSetLoadKg!)
  // A RAMPED SESSION IS WORKED UP TO ITS TOP SET, so the lighter sets before it are not what he proved: the top set is the
  // weight unless it was a long way short of the range.
  const top = Math.max(...sets.map(s => Number(s.weight_kg)))
  const kg = ramped && range != null && sets.some(s => Number(s.weight_kg) === top && s.reps_completed >= range[0] - 2) ? top : provedWeightKg(sets, range?.[0])
  const judged = sets.filter(s => Number(s.weight_kg) <= kg)
  const short = range != null && judged.some(s => s.reps_completed < range[0])
  const from = sets.findIndex(s => Number(s.weight_kg) >= kg)
  const whole = judged.length === sets.length && (ramped || !sets.slice(from).some(s => Number(s.weight_kg) < kg))
  return { sets, range, kg, judged, lowest: Math.min(...judged.map(s => s.reps_completed)), short, whole, ramped, effort: sessionEffort(working) }
}

/** The number a small load opens at, from one range; null on an ordinary load. */
function openingTarget(kg: number, exerciseName: string, range: [number, number]): number | null {
  const entry = getExerciseEntry(exerciseName)
  return isSmallLoad(kg, exerciseName) ? repsFirstTarget(kg, entry && isExternallyLoaded(entry) ? smallestStepKg(entry, kg) : calculateIncrement(kg), range, fewestFor(exerciseName, {})) : null
}

/** A set of sessions' weight said in another range's reps (saidInReps), for one lift: its own plates. */
export function saidForRange(exerciseName: string, sets: readonly { kg: number; reps: number }[], effort: LiftEffort | null, range: readonly [number, number], share = 1): number | null {
  const entry = getExerciseEntry(exerciseName)
  const good = sets.filter(x => x.kg > 0 && x.reps > 0)
  if (good.length === 0) return null
  const loaded = !!entry && isExternallyLoaded(entry)
  return saidInReps(good.map(x => ({ ...x, kg: x.kg * share })), effort, range[1], kg => (loaded ? roundToPlate(kg, loadingMode(entry!)) : kg))
}

/** His sets' best estimated max (Epley, with the reps he had left) said at `high` reps with 2 in reserve, on the plate. */
function saidInReps(sets: readonly { kg: number; reps: number }[], effort: LiftEffort | null, high: number, plate: (kg: number) => number): number {
  // No answer is done as prescribed, 2 in reserve (W5, defect 4); only "Too hard" reads nothing left.
  const rir = effort === 'easy' ? 4 : effort === 'hard' ? 0 : TARGET_RIR
  return plate(Math.max(...sets.map(x => x.kg * (1 + (x.reps + rir) / 30))) / (1 + (high + TARGET_RIR) / 30))
}

// ---------------------------------------------------------------------------
// TODAY'S WEIGHT: WHAT THE LOG EARNED, READ AGAINST THE PLAN'S OWN WEEK
//
// The card took the log's answer whatever the plan week was (traced 11 Nov
// 2026 for his question above). Three things followed, none of them a rule
// anybody chose:
//   - a DELOAD week showed last week's full weight, because the log said so;
//   - the first session AFTER a deload was held at the deload weight;
//   - a session done exactly as written (ticks, no typing) records the bottom
//     of the range, never earns a step, and so sat UNDER the plan's own next
//     week for as long as it was done properly.
// This is the one place that reads the log's answer against the plan's week.
// It is a pure function so the checks can ask it rather than read a screen.
//
// CSCS basis (BACKLOG): a deload is a planned drop in load and the log of a
// loading week says nothing about it; a deload's own log says nothing about a
// working weight; and completing the prescribed work is the standard for
// taking the plan's next step, where falling short of it, or lifting less than
// was asked, is not.
// ---------------------------------------------------------------------------

export interface PlanWeekContext {
  /** The plan's number for this lift today. */
  printedKg: number
  /** The plan's number for this lift in the plan week of the last session. Absent when the lift was not in that week. */
  printedThenKg?: number
  todayIsDeload: boolean
  /** The last session fell in a deload week. */
  lastWasDeload: boolean
  /**
   * The last session was the testing week's, and the plan has already been set from it (the testing-week slot carries
   * `calibration_anchored_kg`). Then the plan's number IS the answer to those sets, read both ways, and wins.
   */
  testingWeekDecided?: boolean
  /** ...or the block's own build-up was, in this block: the same reading, in its own words. */
  buildUpDecided?: boolean
  /**
   * The last LOADING session before the deload (L1): its working sets, the range and number it was prescribed, and how
   * it felt. Absent when there is none to read (the old estimate from the deload's own weight is then used).
   */
  beforeDeload?: { sets: { kg: number; reps: number; rpe?: number | null }[]; low: number; high: number; effort: LiftEffort | null; printedThenKg?: number
    /** The range the card held it to (the one its block opened at): what "done" and "every set at the top" are read against. */
    held?: [number, number]
    /** The sets that session prescribed: fewer logged is a session cut short (L8), which holds. */
    prescribedSets?: number
    /** Its sets were asked for at different weights (a ramp). */
    ramped?: boolean
    /** The day it was. */
    date?: string }
  /** Today's prescribed range, for carrying a pre-deload set to a new block's reps. */
  todayRange?: [number, number]
  /**
   * How far one session may move this lift for this lifter (outgrown.ts sessionRaiseCeilingKg). Absent: one step at
   * most (the lead's review, S1: not known is no catch-up).
   */
  move?: MoveShape
}

/** The weight the sets before a deload proved (provedWeightKg's rule, on that reader's shape). */
export function achievedKg(b: NonNullable<PlanWeekContext['beforeDeload']>): number {
  return provedWeightKg(b.sets.map(x => ({ weight_kg: x.kg, reps_completed: x.reps, rpe: x.rpe })), heldLow(b))
}
const heldLow = (b: NonNullable<PlanWeekContext['beforeDeload']>): number => Math.min(b.low, b.held?.[0] ?? b.low)
/** The lightest weight above it that he could not do for the reps asked TODAY (55 x 9 fell short of 11-13 and is no failure of 8-10). */
const failedBefore = (b: NonNullable<PlanWeekContext['beforeDeload']>, achieved: number, todayRange: [number, number] | undefined): number | null =>
  failedAbove(b.sets.filter(x => x.reps > 0 && (x.reps < (todayRange?.[0] ?? heldLow(b)) || effortFromRpe(x.rpe) === 'hard' && x.reps <= (todayRange?.[1] ?? b.high))).map(x => x.kg), achieved)
/** Did that session hold the lift: Too hard, cut short, or a set at the weight it proved under the range. */
export function heldBefore(b: NonNullable<PlanWeekContext['beforeDeload']>): boolean {
  const sets = b.sets.filter(x => x.kg > 0 && x.reps > 0), kg = achievedKg(b)
  return b.effort === 'hard' || (b.prescribedSets != null && sets.length < b.prescribedSets) || sets.some(x => x.kg <= kg && x.reps < heldLow(b))
}

/**
 * WHERE A BLOCK RESUMES AFTER ITS DELOAD (Builder B4, 11 Dec 2026, the audit's L1; CSCS, the rulebook's T7): from what he
 * ACHIEVED in the last loading session before the deload. The same range: that weight plus one step when the session
 * was done (no set short, not Hard), else that weight. A new range (a new block's reps): the best set's estimated max
 * (Epley, with the reps he had left when he said so) taken to today's top with 2 in reserve, so a heavy triple is never
 * copied into a set of twelve and a set of twelve is not copied into a triple. Null with nothing to read.
 */
export function resumeAfterDeloadKg(b: NonNullable<PlanWeekContext['beforeDeload']>, todayRange: [number, number] | undefined, stepKg: number, plate: (kg: number) => number, move: MoveShape, lightestKg = 0): number | null {
  const sets = b.sets.filter(x => x.kg > 0 && x.reps > 0)
  if (sets.length === 0) return null
  // What he ACHIEVED is the weight those sets proved, not a heavy try he fell short on (provedWeightKg).
  const achieved = achievedKg(b)
  const good = sets.filter(x => x.kg <= achieved)
  const sameRange = !todayRange || (todayRange[0] === b.low && todayRange[1] === b.high)
  // A SESSION CUT SHORT HOLDS (L8, the lead's review S2): fewer sets than it prescribed is not a session done.
  const cutShort = b.prescribedSets != null && sets.length < b.prescribedSets
  // A SESSION THAT CLIMBED TO IT HAS HAD ITS RISE (fault 6, as in any other week): a step more only off the top of the range AT that weight.
  const climbed = !b.ramped && achieved > sessionRaiseCeilingKg(sets[0].kg, stepKg, move) && !sets.some(x => x.kg === achieved && x.reps >= b.high)
  const done = !cutShort && !climbed && b.effort !== 'hard' && good.every(x => x.reps >= heldLow(b))
  // ONE SESSION'S CEILING (S2, S6): never more than one session may move the lift, one step when he may not catch up. And
  // never back at a weight that session failed: 25 kg x 5 and 4, then 22.5 x 8, had come back from the deload at 25.
  const tooMuch = failedBefore(b, achieved, todayRange)
  const ceiling = tooMuch != null && tooMuch <= achieved + stepKg + 1e-9 ? achieved : sessionRaiseCeilingKg(achieved, stepKg, move)
  // A weight out of reach before the deload comes down after it too, as it does in any other week (outOfReach).
  const tooHeavy = !done && outOfReach(sets.filter(x => x.kg === achieved).map(x => x.reps), heldLow(b))
  const held = tooHeavy ? Math.max(Math.min(achieved, lightestKg), achieved - stepKg) : achieved
  if (sameRange) return done ? Math.min(achieved + stepKg, ceiling) : held
  // THE RANGE THE CARD HELD HIM TO, OPENING AGAIN: its line named the top ("10 on every set moves the weight up"), so every
  // set there earns the step over the deload too, and short of it the weight is the one he had.
  const heldHigh = b.held?.[1]
  if (heldHigh != null && todayRange![0] === b.held![0] && todayRange![1] === heldHigh) {
    return done && good.every(x => x.reps >= heldHigh) ? Math.min(achieved + stepKg, ceiling) : held
  }
  const carried = saidInReps(good, b.effort, todayRange![1], plate)
  // A new range never takes an unfinished session up, and never past the ceiling (a +22% jump for fewer reps was the
  // review's finding); a lighter number for more reps is untouched.
  return Math.min(carried, done ? ceiling : achieved)
}

/**
 * THE CARD'S RESUME AFTER A DELOAD FOR ONE LIFT (the lead's third review, F4): the step and plate of the lift, then
 * resumeAfterDeloadKg for the range it is prescribed at. The card and a lift priced off the card (a swap, ban or rebuild
 * from 28 weeks, liftedHoldAnchorKg) both call this, so they print one number. Null with nothing logged to read.
 */
export function resumeAfterDeloadFor(exerciseName: string, b: PlanWeekContext['beforeDeload'], todayRange: [number, number] | undefined, move?: MoveShape): number | null {
  if (!b || b.sets.length === 0) return null
  const entry = getExerciseEntry(exerciseName)
  const loaded = !!entry && isExternallyLoaded(entry)
  const plate = (kg: number) => (loaded ? roundToPlate(kg, loadingMode(entry!)) : kg)
  const achieved = achievedKg(b)
  const step = loaded ? getLoadIncrementKg(entry!, categorize(entry!), achieved) : calculateIncrement(achieved)
  return resumeAfterDeloadKg(b, todayRange, step, plate, move ?? { lowerBodyCompound: progressionShape(exerciseName, {}).lowerBodyCompound, noCatchUp: true }, loaded ? lightestStepDownKg(entry!) : 0)
}

export interface CardLoad {
  weightKg: number
  note: string
  didProgress: boolean
  /** The question the card asks (playbook): carried from the log's answer while its larger step is still above the card. */
  easyAsk?: EasyAsk
  /** Today this lift runs the find-your-weight search. */
  findWeight: boolean
  /** Reps first: the reps on every set that earn the step, and the row's range today (reps-first.ts). */
  repsTarget?: number
  repsRow?: [number, number]
  /** Too hard, short or cut short last time: the weight holds today (DoubleProgressionRecommendation.holding). */
  holding?: boolean
}

export function cardLoadFor(rec: DoubleProgressionRecommendation, plan: PlanWeekContext, exerciseName: string): CardLoad {
  const entry = getExerciseEntry(exerciseName)
  const loaded = !!entry && isExternallyLoaded(entry)
  const last = rec.lastWeightKg
  const plate = (kg: number) => (loaded ? roundToPlate(kg, loadingMode(entry!)) : kg)

  if (plan.todayIsDeload) {
    // A second deload session repeats the first; a plan followed to the kilo gets the plan's own deload number;
    // anybody else gets the same share of what they actually lifted.
    if (plan.lastWasDeload) return { weightKg: last, note: `Deload week: the same lighter weight as last time.`, didProgress: false, findWeight: false }
    if (plan.printedThenKg != null && last === plan.printedThenKg) {
      return { weightKg: plan.printedKg, note: `Deload week: lighter on purpose.`, didProgress: false, findWeight: false }
    }
    // Plate rounding already stops at the lightest thing that can be loaded (measured: a second floor here bound nothing).
    const weightKg = Math.min(last, plate(last * DELOAD_LOAD_FRACTION))
    return { weightKg, note: `Deload week: lighter on purpose, from the ${last}kg you lifted last time.`, didProgress: false, findWeight: false }
  }

  if (plan.lastWasDeload) {
    // BACK FROM A DELOAD (L1): from what he lifted before it, never reset to the printed number (which from block 2 is the
    // standards estimate, so every block began about 10% light for a main lift and 30% for an accessory). The printed
    // number wins only where it is higher and he kept up with the plan before the deload. Ceilings and his kit limit
    // still clamp on the row (withWorkingLoadKg).
    const b = plan.beforeDeload
    const achieved = b && b.sets.length > 0 ? achievedKg(b) : null
    const base = achieved ?? plate(last / DELOAD_LOAD_FRACTION)
    const step = loaded ? getLoadIncrementKg(entry!, categorize(entry!), base) : calculateIncrement(base)
    const move = plan.move ?? { lowerBodyCompound: progressionShape(exerciseName, {}).lowerBodyCompound, noCatchUp: true }
    const resumed = resumeAfterDeloadFor(exerciseName, b, plan.todayRange, move)
    if (resumed == null) {
      // Nothing logged before the deload to read: the old estimate from the deload's own weight.
      const weightKg = Math.min(plan.printedKg, base + step)
      return { weightKg, note: weightKg === plan.printedKg ? `Back from your deload: this block's weight.` : `Back from your deload: picking up from about where you were.`,
        didProgress: false, findWeight: false }
    }
    const keptUp = b!.printedThenKg != null && achieved! >= b!.printedThenKg && !heldBefore(b!)
    // The plan's own number, when he kept up with it, still inside one session's ceiling from what he lifted (S2).
    const failed = failedBefore(b!, achieved!, plan.todayRange)
    const printedHere = failed != null && failed <= plan.printedKg ? resumed : Math.min(plan.printedKg, sessionRaiseCeilingKg(achieved!, step, move))
    if (keptUp && printedHere > resumed) {
      return { weightKg: printedHere, note: printedHere === plan.printedKg ? `Back from your deload: this block's ${plan.printedKg}kg.` : `Back from your deload: ${achieved}kg before it, so ${printedHere}kg today.`, didProgress: printedHere > achieved!, findWeight: false }
    }
    // Hard or short before the deload, and the weight is no lighter: the row asks for what he got then (heldRow).
    const row = heldBefore(b!) && resumed >= achieved! && plan.todayRange
      ? { repsRow: heldRow(plan.todayRange, Math.min(...b!.sets.filter(x => x.kg <= achieved! && x.reps > 0).map(x => x.reps))), holding: true } : {}
    return { weightKg: resumed, didProgress: resumed > achieved!, findWeight: false, ...row,
      note: resumed > achieved! ? `Back from your deload: ${achieved}kg before it, so ${resumed}kg today.` : `Back from your deload: from the ${achieved}kg you lifted before it.` }
  }

  // AN UNFINISHED LAST SESSION (L8): the lower of what he lifted and the plan, with the engine's line saying why.
  if (rec.incomplete) {
    const weightKg = Math.min(rec.weightKg, plan.printedKg)
    return { weightKg, note: weightKg === rec.weightKg ? rec.note : `Last time stopped short of its sets, so this week's ${plan.printedKg}kg, no step.`, didProgress: false, findWeight: false, holding: true, ...(rec.repsRow ? { repsRow: rec.repsRow } : {}) }
  }

  // THE WEEK AFTER THE TESTING WEEK (24 Nov 2026, docs/plans/testing-week-both-ways.md): the plan was rewritten from
  // those very sets, up or down, with next week's reps and his answers in it. Reading them again here could only
  // disagree with it (it had held a weight he could not lift for the reps, and pushed a Hard one up a step).
  if (plan.testingWeekDecided || plan.buildUpDecided) {
    // Hard or short in it, and the weight is no lighter (already the lightest): the row asks for what he got (heldRow).
    const row = rec.holding && rec.reached != null && plan.printedKg >= last && plan.todayRange ? { repsRow: heldRow(plan.todayRange, rec.reached), holding: true } : {}
    return { weightKg: plan.printedKg, note: `Set from your ${plan.buildUpDecided ? 'build-up last time' : 'testing week'} — ${plan.printedKg}kg.`, didProgress: plan.printedKg > last, findWeight: false, ...row }
  }

  // Did the last session keep up with the plan? Only then may the plan's own next number raise today's.
  // (A weight he has just failed is not the plan's next number to give him: 62.5 x 2, then 60 x 8, and the card said 62.5.)
  const failedIt = rec.failedKg != null && rec.failedKg <= plan.printedKg
  const keptUp = plan.printedThenKg != null && last >= plan.printedThenKg && !rec.fellShort && rec.effort !== 'hard' && !failedIt
  // REPS FIRST IS THE WHOLE RULE ON A SMALL LOAD (22 Dec 2026; it settles R5b and W5's defect 2 in one place): the card
  // named a number, so the weight moves when it is reached and not because the plan printed the next one. Every answer
  // gets the same reading, so "Too easy" and a session at the top never get less than one rep short does.
  // NEVER PAST ONE SESSION'S MOVE (the lead's review of W4+W5, item 2): the plan's number is taken only up to what one
  // session may move the lift from what he lifted (sessionRaiseCeilingKg: one step for a lifter barred from catching up,
  // catchUpBarred), as the deload resume does. A re-forecast week that ran ahead of him is reached over sessions.
  const keptUpStep = loaded ? getLoadIncrementKg(entry!, categorize(entry!), last) : calculateIncrement(last)
  const keptUpMove = plan.move ?? { lowerBodyCompound: progressionShape(exerciseName, {}).lowerBodyCompound, noCatchUp: true }
  const printedReach = last > 0 ? Math.min(plan.printedKg, sessionRaiseCeilingKg(last, keptUpStep, keptUpMove)) : plan.printedKg
  const row = { ...(rec.repsRow ? { repsRow: rec.repsRow } : {}), ...(rec.holding ? { holding: true } : {}) }
  if (keptUp && printedReach > rec.weightKg && rec.repsTarget == null) {
    // A too-easy session is a find-your-weight day: it starts at the plan's number when that is already higher, and
    // still says why (it had read "done as planned" over a search the card was running).
    if (rec.findWeight) return { weightKg: printedReach, note: rec.note.replace(`starts at ${rec.weightKg}kg`, `starts at ${printedReach}kg`), didProgress: true, findWeight: true, ...row }
    // The question still stands while its larger step is above the plan's number (he may still take two steps).
    const ask = rec.easyAsk && rec.easyAsk.largeKg > printedReach + 1e-9 ? { easyAsk: rec.easyAsk } : {}
    return { weightKg: printedReach, note: printedReach === plan.printedKg ? `Last session done as planned — this week's ${plan.printedKg}kg.` : `Last session done as planned — ${printedReach}kg today, on the way to this week's ${plan.printedKg}kg.`, didProgress: printedReach > last, findWeight: false, ...ask, ...row }
  }
  return { weightKg: rec.weightKg, note: rec.note, didProgress: rec.didProgress, findWeight: !!rec.findWeight, ...(rec.repsTarget != null ? { repsTarget: rec.repsTarget } : {}), ...row, ...(rec.easyAsk ? { easyAsk: rec.easyAsk } : {}) }
}

/**
 * Double progression on ADDED weight — the same rule as
 * getDoubleProgressionRecommendation above, applied to the belt rather than
 * the bar: hit the top of the rep range on every set and the added weight
 * goes up one plate pair; anything short and it holds while reps catch up.
 *
 * Its own function rather than a flag on the one above, because the two
 * return different things and mean different things. That one answers "what
 * should the bar weigh"; this answers "what should you hang off yourself",
 * and a caller that confused them would render "+15kg" as a 15kg lift — the
 * exact untrue statement AddedLoadChip exists to prevent.
 *
 * 2.5kg is one plate pair, matching prescribeAddedLoad's own rounding, so a
 * progressed figure is always a number someone can actually load.
 */
export const ADDED_LOAD_PROGRESSION_STEP_KG = 2.5

export interface AddedLoadProgression {
  addedKg: number
  /** The added weight of the last session, before any increment — what a layoff eases from. */
  lastAddedKg: number
  didProgress: boolean
  note: string
}

/**
 * A BELT'S NEXT STEP, ONE RULE (the lead's review of 4a53d10, MUST 1): the summary's "next session" list asks the
 * same function today's card does (bodyweight-progression.ts bodyweightNextStep): every PRESCRIBED set at the top
 * earns an OFFER, never an applied step; "Too hard" holds and twice running comes down; capped at the allowance
 * (0.35 of body weight, his kit). Null when the session carried no belt or no belt is open (the allowance is the
 * caller's, todays-card-weights.ts bodyweightAllowanceOf). The added weight returned is the one the row carries.
 */
export async function getAddedLoadProgression(
  profileId: string,
  exerciseName: string,
  sessionDate: string,
  prescribedRepRangeHigh: number,
  opts: { allowance?: BodyweightAllowance | null; prescribedSets?: number; repRangeLow?: number; planAddedKg?: number | null; offPlan?: (date: string) => boolean; pregnant?: boolean } = {},
): Promise<AddedLoadProgression | null> {
  const exerciseId = getExerciseId(exerciseName)
  // His own workout is read past, as for a loaded lift and as the card does (planSessionSets, F1).
  const planRead = (d: string) => planSessionSets(b => getLastSessionSets(profileId, exerciseId, b), d, opts.offPlan, opts.repRangeLow, { prescribedSets: opts.prescribedSets, name: exerciseName })
  const rows = await planRead(sessionDate)
  const belted = rows.filter(r => (r.added_load_kg ?? 0) > 0)
  if (belted.length === 0) return null
  const lastAddedKg = Math.max(...belted.map(r => r.added_load_kg ?? 0))
  // Loaded on demand (the lead's re-review: the bodyweight rule stays off the first load).
  const [{ bodyweightNextStep }, { BODYWEIGHT_REP_CEILING }] = await Promise.all([import('./bodyweight-next-step'), import('./bodyweight-progression')])
  // A count nobody did (three times the top, set-plausibility's rule) never reaches the top: dropped, so it reads as a
  // prescribed set not done (under), the card's own reading.
  const session = (r: ExerciseSetLog[]) => ({ sets: [...r].sort((a, b) => a.set_number - b.set_number).filter(x => !repsLookImpossible(x.reps_completed, prescribedRepRangeHigh)).map(x => ({ reps: Number(x.reps_completed), addedKg: x.added_load_kg ?? null })), effort: sessionEffort(r) })
  // THE SAME INPUTS AS THE CARD (the lead's review of e6b989f, S8): the session before (a second "Too hard" brings the
  // belt down), the off-plan reading and pregnancy, so the summary never says "+X again" while the card comes down.
  const beforeRows = rows[0]?.date ? await planRead(rows[0].date) : []
  const step = bodyweightNextStep({
    last: session(rows),
    before: beforeRows.length > 0 ? session(beforeRows) : null,
    pregnant: opts.pregnant,
    prescribedSets: opts.prescribedSets ?? belted.length,
    repLow: opts.repRangeLow ?? prescribedRepRangeHigh,
    repHigh: prescribedRepRangeHigh,
    allowance: opts.allowance ?? null,
    planAddedKg: opts.planAddedKg ?? null,
    repCeiling: BODYWEIGHT_REP_CEILING,
  })
  if (!step || step.rowAddedKg == null) return null
  return { addedKg: step.rowAddedKg, lastAddedKg, didProgress: step.kind === 'add_load', note: step.note }
}

/** Most recent logged working set for an exercise (optionally scoped to a mesocycle week). */
export async function getLastLoggedWeight(
  userId: string,
  exerciseName: string,
  weekNumber?: number
): Promise<{ weight_kg: number; reps_completed: number } | null> {
  let query = supabase
    .from('exercise_set_logs')
    // `*` for the same reason the PR cache uses it: a column list naming
    // `drop_index` is rejected before the migration runs, and this function
    // discards the error, so progression would silently lose its anchor.
    .select('*')
    .eq('user_id', userId)
    .eq('exercise_id', getExerciseId(exerciseName))
    .eq('is_warmup', false)
    .order('completed_at', { ascending: false })
    .limit(10)

  if (weekNumber !== undefined) {
    query = query.eq('week_number', weekNumber)
  }

  const { data } = await query
  // A DROP NEVER RE-ANCHORS NEXT WEEK, and this is the sharpest case of the
  // three: a drop is logged immediately after the set it hangs off, so it is
  // the most recent row and would win this `order by completed_at desc` every
  // time. The prescription would fall to the drop's weight — the app lowering
  // next week's target every time somebody trained HARDER. Ashley's ruling,
  // 19 Sep 2026.
  const row = (data ?? [])
    .filter(r => (((r as unknown) as { drop_index?: number | null }).drop_index ?? 0) === 0)
    // A CIRCUIT SET NEVER RE-ANCHORS NEXT WEEK either (circuit scoring, 19 Dec 2026; isCircuitSet).
    .filter(r => !isCircuitSet({ ...(r as { circuit?: boolean | null; exercise_id?: string; set_number?: number }), completed_at: (r as { completed_at?: string }).completed_at }, userId))
    .find(r => !isMalformedZeroWeight({ weight_kg: Number(r.weight_kg), is_bodyweight: r.is_bodyweight }))
  if (!row) return null
  return { weight_kg: Number(row.weight_kg), reps_completed: row.reps_completed }
}
