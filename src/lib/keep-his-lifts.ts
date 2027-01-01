// ---------------------------------------------------------------------------
// A REBUILD KEEPS HIS EXERCISES (the lead's CSCS ruling, 11 Dec 2026). A rebuild regenerates from the profile, and the
// fresh draw re-picked the whole plan: moving Friday to Saturday, or ticking Shoulders on the injuries list, swapped
// 22-31 exercises, including leg-day lunges and the Wednesday and Friday main lifts. A coach changes what the change
// is about and nothing else:
//   - a change of DAYS moves sessions; their exercises and earned weights go with them;
//   - an INJURY replaces only the lifts that load that joint (they leave his pool), and its rehab drill comes in;
//   - EQUIPMENT and kit replace only what is no longer possible;
//   - SESSION LENGTH keeps his lifts and changes the shape (the plan update's own pass);
//   - goal, style, experience and the starting point may re-pick (the caller passes keep: false, and the card says so).
// The fresh plan decides the SHAPE (which sessions, how many slots, sets, reps, rest). This puts his lifts back into it:
// his main lift into the main slot, then for each other slot his exercise with the same movement, then the same tier;
// a new one only where none of his fits or his is no longer right for him, and those are named on the card.
//
// Moved here from plan-update.ts (11 Dec 2026), which was its first user, so every rebuild shares one pass.
// ---------------------------------------------------------------------------
import { BLUEPRINTS_IN_BUILD } from './plan-source'
import { sheetPlan } from './blueprint-edit'
import { fromHim, noRiseOnRebuild } from './no-rise-on-rebuild'
import { hasLogged } from './training-base'
import { blockTakesLateSwaps, capWeekSets, latePregnancyHold, holdLatePregnancyWeeks, weekSets } from './late-pregnancy-hold'
import type { Exercise, MesocycleWeek, StandInReason, UserProfile, WorkoutDay } from './types'
import { dayLengthParts, isMovementPrepRow } from './session-duration'
import { buildReplacementSlot, isMainLiftSlot, calibrates, getReplacementCandidates, sameMovementFirst } from './mesocycle-edit'
import { forWeek } from './edit-week'
import { allowedEquipmentFor, fillShortDays, getFlaggedJoints, givesWayOnRebuild, heldBackNow, isEquipmentAllowed, isPlacedWithCompounds, withCompoundPlaced, withLaterCompoundsPlaced } from './exercise-plan'
import { MAIN_LIFT_VARIATIONS, scheduledBaseOf, variationNote } from './main-lift-variation'
import { getExerciseEntry, isIndicatedFor, isRehabOnly, dayLiftPatterns, isContraindicatedFor, type ExerciseEntry } from './exercise-db'
import { muscleShare } from './weekly-volume'
import { settleWeek, settlePlanTypes } from './settle-week'
import { oldBelt, oldGuess } from './repriced-lifts'
import { openingRuledOut } from './warmup'
import { ensureNearCopies } from './near-copies-loader'
import { patchBlockFromLiftedKg, type LiftedAnchor } from './beat-target-offer'
import { priceLaterBlocksFromMax } from './calibration-anchor'
import { lifterContextOf } from './lifter-context'
import { constraintProfile } from './effective-constraints'
import { planDayDate } from './plan-guard'
import { PREGNANCY_LATE_EXCLUDED, pregnancyExclusion } from './pregnancy-rules'
import { healthLeavesOut } from './health-training'
import { easyCardioOnly, hasHealthCondition, healthCautionApplies, isPregnant, healthConditionsKnown } from './health-conditions'
import { easedForInjury, isExternallyLoaded, prescribeLoad, roundToPlate, loadingMode, plateStepKg } from './load-prescription'
import type { PlanEditContext } from './plan-adaptations'

const lower = (s: string) => s.toLowerCase()

export interface DayShape { exercises: number; sets: number[]; warmupMin: number; minutes: number }

export function shapeOf(day: WorkoutDay | undefined): DayShape | null {
  if (!day || day.exercises.length === 0) return null
  const working = day.exercises.filter(e => !isMovementPrepRow(e))
  return {
    exercises: working.length,
    sets: working.map(e => e.sets),
    warmupMin: Math.round((day.warmup?.total_seconds ?? 0) / 60),
    minutes: dayLengthParts(day).workMinutes,
  }
}

/** The top of a rep range ("6-8" -> 8, "10" -> 10), or null for a hold or anything not a count. */
const repsTop = (reps: string | undefined): number | null => {
  const nums = (reps ?? '').match(/\d+/g)
  return nums && !/s\b|sec|min/i.test(reps ?? '') ? Number(nums[nums.length - 1]) : null
}

/**
 * HIS MAIN LIFT'S WEIGHT, AT THE NEW REPS (the lead's ruling, 11 Dec 2026: the main lift's weights continue from his log
 * and earned plan weights; the new shape never lowers them). The same reps: his weight. Other reps: the same effort,
 * converted through an estimated max (Epley), so 100 kg x 5 does not become 100 kg x 8. Null when it cannot be said.
 */
export function earnedMainKg(his: { suggested_load_kg?: number | null; reps?: string }, newReps: string | undefined): number | null {
  if (his.suggested_load_kg == null || his.suggested_load_kg <= 0) return null
  if ((his.reps ?? '') === (newReps ?? '')) return his.suggested_load_kg
  const from = repsTop(his.reps)
  const to = repsTop(newReps)
  if (from == null || to == null) return null
  return (his.suggested_load_kg * (1 + from / 30)) / (1 + to / 30)
}

/**
 * The day of his plan this fresh day stands for: the same focus in the same week (a session may move), else the same weekday.
 * EACH OF HIS DAYS STANDS FOR ONE NEW DAY (28 Dec 2026): Monday, Wednesday and Friday full body moved to Tuesday and Saturday read
 * Monday twice, so both days were the same deadlift session and nobody squatted. The next one of its kind comes next; a day is read twice only when none is left.
 */
function hisDay(original: MesocycleWeek, fresh: WorkoutDay, week: MesocycleWeek): WorkoutDay | undefined {
  const same = (d: WorkoutDay | undefined, f: WorkoutDay) => !!d && lower(d.focus) === lower(f.focus)
  const named = (f: WorkoutDay) => original.days.find(d => d.day === f.day), sameName = named(fresh)
  if (same(sameName, fresh)) return sameName
  const kind = original.days.filter(d => d.exercises.length > 0 && same(d, fresh))
  const asked = week.days.filter(f => f.exercises.length > 0 && same(f, fresh)), stays = new Set(asked.map(named).filter(d => kind.includes(d!) ))
  const free = kind.filter(d => !stays.has(d))
  return free[asked.filter(f => !same(named(f), f)).findIndex(f => f.day === fresh.day)] ?? kind[0] ?? sameName
}

/**
 * ANOTHER KIND OF SESSION (28 Dec 2026, the paired mark): his day by that weekday was a back day and the new one is full body. Matched
 * slot by slot on tier, his rows and pulldowns took the squat's, the press's and the lunge's places: a two-day week held 16 to 22
 * back sets against four of chest, and one day no leg work of its own. The same where the number of days changed: two of three days might both hinge. A full-body day takes his lifts from the whole week, movement for movement.
 */
const fullBody = (focus: string) => /^full body/i.test(focus)
const anotherKind = (his: WorkoutDay, fresh: WorkoutDay, original: MesocycleWeek, week: MesocycleWeek): boolean => {
  const lifting = (w: MesocycleWeek) => w.days.filter(d => d.exercises.length > 0).length
  return fullBody(fresh.focus) && (!fullBody(his.focus) || lifting(original) !== lifting(week))
}
/** A deadlift's place is not a hip thrust's: it is the week's hamstring work. */
const hams = (name: string): number => { const x = getExerciseEntry(name); return (x && muscleShare(x).hamstrings) ?? 0 }
/** The movement a lift may stand for on such a day: a lunge for a squat, never a row for a press. */
const movementOf = (pattern: string | undefined) => (pattern === 'single_leg' ? 'knee_dominant' : pattern)

/**
 * The same session: the same exercises, total working sets within one, the warm-up within a minute and the length within
 * three. A rebuild draws its warm-up drill and its set split again from a fresh seed; neither is a new version of the
 * session, and a change that is only that must not reshuffle his day (the lead's "no card that does nothing").
 */
function sameSession(a: WorkoutDay, b: WorkoutDay): boolean {
  const working = (d: WorkoutDay) => d.exercises.filter(e => !isMovementPrepRow(e))
  const key = (d: WorkoutDay) => working(d).map(e => lower(e.name)).sort().join('|')
  const sets = (d: WorkoutDay) => working(d).reduce((n, e) => n + e.sets, 0)
  const sa = shapeOf(a)
  const sb = shapeOf(b)
  return key(a) === key(b) && Math.abs(sets(a) - sets(b)) <= 1 && !!sa && !!sb
    && Math.abs(sa.warmupMin - sb.warmupMin) <= 1 && Math.abs(sa.minutes - sb.minutes) <= 3
    && JSON.stringify(a.plannedActivity ?? null) === JSON.stringify(b.plannedActivity ?? null)
    && JSON.stringify(a.recommendedCardio ?? null) === JSON.stringify(b.recommendedCardio ?? null)
}

/**
 * HIS EARNED WEIGHT MAY COME WITH HIS LIFT ONLY WHEN NOTHING ABOUT LOAD IS IN PLAY (the lead's ruling K1, 11 Dec 2026).
 * The keep pass carries IDENTITY (which exercise); the fresh rebuild owns every prescription. His earned weight is
 * written back only when the rebuild's cause is not about load (opts.loadCarries: days, session length, the plan update)
 * AND none of the rules that set a weight on purpose reaches this lift this week:
 *   - a deload or a testing week (the week's own weights are the point);
 *   - any health condition, pregnancy included (the effort cap, and from 28 weeks the weights hold);
 *   - a lift that loads a joint on his injuries list or a running ease-off (the week's profile carries it);
 *   - a price since corrected that he never lifted (repriced-lifts.ts);
 *   - a stated or table ceiling that would clamp it (asked of prescribeLoad itself, where every clamp lives).
 * Otherwise the fresh weight stands. Exported for the gate.
 */
export function loadRuleApplies(w: MesocycleWeek, profile: UserProfile, name: string, kg: number | null | undefined): boolean {
  if (w.is_deload || w.isCalibrationWeek) return true
  // A list not read is not known: no earned weight is carried (fails safe; the lead's review, 18 Dec 2026).
  if (hasHealthCondition(profile) || isPregnant(profile) || !healthConditionsKnown(profile)) return true
  const entry = getExerciseEntry(name)
  if (!entry) return true
  const flagged = getFlaggedJoints(profile.injuries ?? [])
  if ((entry.loads_joints ?? []).some(j => flagged.has(j)) || easedForInjury(entry, profile)) return true
  if (kg == null || kg <= 0) return false
  // A PRICE THE APP HAS SINCE CORRECTED, with no set of his behind it, is not a weight he earned (repriced-lifts.ts).
  if (oldGuess(entry, profile, kg, w.days.flatMap(d => d.exercises).find(e => lower(e.name) === lower(name)))) return true
  // A CEILING, NEVER THE PLATES (the lead's #9, 12 Dec 2026): prescribeLoad rounds a forced weight to something loadable
  // and then clamps it; only the clamp is a load rule. So the answer is compared with the same weight rounded, never
  // with the raw figure (81 kg rounds to 80 and had read as a ceiling).
  const reachable = prescribeLoad(entry, profile, { forceStartingWeightKg: kg }).starting_weight_kg
  return reachable == null || reachable < roundToPlate(kg, loadingMode(entry)) - 0.01
}

/**
 * HIS EARNED WEIGHT, LOADABLE AND NEVER LIGHTER (#9): the plate step at or above it, so rounding can never bring his main
 * lift back under what he earned.
 */
export function loadableAtLeast(name: string, kg: number): number {
  const entry = getExerciseEntry(name)
  if (!entry) return kg
  const mode = loadingMode(entry)
  const rounded = roundToPlate(kg, mode)
  return rounded >= kg - 0.01 ? rounded : roundToPlate(rounded + plateStepKg(mode), mode)
}

/** His main lift in this week never comes back lighter than he had earned, when his weight may carry at all. */
function floorMainLift(w: MesocycleWeek, dayName: string, i: number, his: Exercise, profile: UserProfile, loadCarries: boolean): MesocycleWeek {
  if (!loadCarries) return w
  const slot = w.days.find(d => d.day === dayName)?.exercises[i]
  if (!slot) return w
  const earned = earnedMainKg(his, slot.reps)
  const floor = earned == null ? null : loadableAtLeast(slot.name, earned)
  if (floor == null || (slot.suggested_load_kg != null && slot.suggested_load_kg >= floor)) return w
  if (loadRuleApplies(w, profile, slot.name, floor)) return w
  const r = patchBlockFromLiftedKg([w], profile, { blockNumber: w.block_number ?? 1, dayName, exIndex: i, exerciseName: slot.name, liftedKg: floor, fromWeekInBlock: w.week_in_block ?? 1, ...carriedMark(his) })
  return r.patched || r.unmarked ? r.next[0] : w
}

/**
 * WHAT THE CARRIED WEIGHT WAS (the lead's re-review of W6, item 5): a rebuild carries his earned number, and a number the
 * plan FORECAST from his log is carried as a forecast, never stamped as one he lifted (the coach would call a forecast
 * "your own logged sets"). A row that held both marks keeps both. Anything else is carried as before.
 * ...AND THE SESSION IT CAME FROM COMES WITH IT (22 Dec 2026), so the fresh plan's own number is kept under it
 * (forecast_base): without it a typed 82.5 carried over a rebuild stood for good after the set was put right.
 */
export function carriedMark(his: Pick<Exercise, 'load_source' | 'load_from_log' | 'forecast_base'>): Pick<LiftedAnchor, 'as' | 'liftedToo' | 'from'> {
  if (his.load_source !== 'log_forecast') return {}
  const b = his.forecast_base
  return { as: 'forecast', liftedToo: !!his.load_from_log, ...(b ? { from: { session: b.session, date: b.date, read: b.read } } : {}) }
}

/** A lift the card names: new to this day, and what of his it stands in for when one of his could not stay. */
export interface LiftNote { week: number; day: string; name: string; replaces?: string; /** His lift, back now its reason has ended (K3). */ back?: boolean }

export interface KeepOptions {
  /** The plan week he is in: weeks before it are never touched. */
  liveWeek: number
  exclusions: string[]
  /** The profile a week was built against (the cautious one in the weeks a running ease-off reaches). */
  profileFor: (weekNumber: number) => UserProfile
  /**
   * THE PROFILE BEFORE THE CHANGE, when the change can give work BACK (an injury cleared). A fresh lift that was not his
   * to do before and is now (it loads the joint that has healed) stays: that is the work the rebuild promised to bring
   * back. Omitted for every change that only takes away or moves.
   */
  before?: UserProfile
  /**
   * The plan's start, so a week's dates are known: from 28 weeks pregnant (or with no due date, the safe side) a block
   * swaps split-stance, single-leg and face-down work out (pregnancy-rules.ts), and his old lift of that kind never comes
   * back into such a block. Without it a pregnant plan is treated as late throughout.
   */
  planCreatedAt?: string
  /**
   * WHETHER HIS EARNED WEIGHTS MAY COME WITH HIS LIFTS (K1). True only for a cause that is not about load: a change of
   * days, of session length, or the plan update. Every other road (injury, kit, ceiling, due date, health, a corrected
   * known lift) takes the fresh rebuild's weights. Required, so a new road has to choose.
   */
  loadCarries: boolean
  /** The change says how strong he is (plan-invalidation.ts rebuildMayRaise): the same lift may come back heavier. */
  mayRaise?: boolean
}

/**
 * The profile each week ahead was built against, as the rebuild road builds it: in the weeks a running ease-off still
 * reaches, the profile with that area flagged; otherwise the profile itself.
 */
export function profileForWeeks(profile: UserProfile, context: PlanEditContext, next: MesocycleWeek[], planCreatedAt: string | undefined, today: string): (weekNumber: number) => UserProfile {
  const cautious = constraintProfile(profile, context.constraints)
  return weekNumber => {
    if (cautious === profile || !context.constrainedUntil) return profile
    // NO PLAN START, NO DATES (B6 third review, F): a week that cannot be dated is read as eased, never as free.
    if (!planCreatedAt) return cautious
    const days = next.find(w => w.week_number === weekNumber)?.days ?? []
    return days.some(d => { const dt = planDayDate(planCreatedAt, weekNumber, d.day); return !!dt && dt >= today && dt <= context.constrainedUntil! }) ? cautious : profile
  }
}

/**
 * PUT HIS LIFTS BACK INTO THE FRESH SHAPE, on the days the rebuild regenerated. Every week keeps his plan's own rotation:
 * his saved plan already holds each block's accessories (they change at a new block, his 16 Nov ruling), so each week
 * takes his lifts for THAT week.
 */
export async function keepHisLifts(
  saved: MesocycleWeek[],
  next: MesocycleWeek[],
  regenerated: (weekNumber: number, dayName: string) => boolean,
  opts: KeepOptions,
): Promise<{ weeks: MesocycleWeek[]; arrived: LiftNote[] }> {
  // A near-copy or machine version he chose is judged as itself (hardStopFor), so the table is loaded first.
  await ensureNearCopies()
  const planCalibrates = calibrates(saved)
  // HIS LIFTS ARE READ WITH EVERY STAND-IN WHOSE REASON HAS ENDED ALREADY BACK (B6 second review, 2; K3): a stand-in
  // read as his own was matched to a fresh slot of its movement, his real lift then counted as "already on the day", and
  // the stand-in stayed for good (an ease-off that ended without its put-back kept a step-up for his lunge through
  // Update my plan). Same days, same per-week profile (a running ease-off still rules its lifts out), same function.
  // His lift comes back in the role HIS slot had (stands_in_for.slot, B6 third review A), so it is matched to the fresh
  // slot of that movement and tier: a main lift to the main slot, once; never the stand-in's own catalogue role.
  const plan: MesocycleWeek[] = []
  for (const w of saved) {
    plan.push(w.week_number < opts.liveWeek ? w
      : (await bringBackStandIns(w, dayName => regenerated(w.week_number, dayName), opts.profileFor(w.week_number), saved, opts, planCalibrates)).week)
  }
  // FROM 28 WEEKS PREGNANT THE WEIGHTS HOLD (late-pregnancy-hold.ts): weeks dated from the plan start, and the pass over
  // the finished weeks at the end, as every road that writes a replacement does.
  const baseProfile = opts.profileFor(opts.liveWeek)
  const hold = latePregnancyHold(baseProfile, next, opts.planCreatedAt)
  const arrived: LiftNote[] = []
  const out: MesocycleWeek[] = []
  // EVERY HARD STOP, ONE CHECK (the lead's ruling, 11 Dec 2026): a lift carried into a week passes what generation
  // applies to that week, or it does not go in.
  const stillHis = hardStops(next, opts)
  const stopReason = standInReason(next, opts)
  // WORK COMING BACK: a fresh lift that was not his to do before the change and is now.
  // ...AND THE HARDER CARDIO HE HAS EARNED (25 Dec 2026): with a health tick and four logged weeks the fresh plan holds timed
  // intervals, and a plan made before them holds none of his to match, so his other moves went back over every one.
  const heldIntervals = plan.some(w => w.days.some(d => d.exercises.some(e => getExerciseEntry(e.name)?.prescription_type === 'intervals')))
  const earned = (profile: UserProfile, name: string) => !heldIntervals && getExerciseEntry(name)?.prescription_type === 'intervals' && healthCautionApplies(profile) && !easyCardioOnly(profile)
  const comesBack = (profile: UserProfile, weekNumber: number, name: string) => stillHis(profile, weekNumber, name) && ((!!opts.before && !stillHis(opts.before, weekNumber, name)) || earned(profile, name))
  const rehab = (name: string) => { const e = getExerciseEntry(name); return !!e && isRehabOnly(e) }
  /**
   * THE DRILL THE INJURY PUT AT THE FRONT OF THE DAY (26 Dec 2026, the coaches' re-mark): a Dead Bug or Side Plank for a new back is
   * ordinary trunk work by name, so its place ahead of the bench was offered to his lifts and a curl or fly took it: 5 of 5
   * plans opened on arm work and lost the drill. Read by its place: before the day's first compound, for a joint he flagged.
   */
  const frontDrill = (day: WorkoutDay, i: number, profile: UserProfile) => {
    const entry = (e: Exercise) => getExerciseEntry(e.name)
    const e = entry(day.exercises[i])
    const lead = day.exercises.findIndex(x => { const y = entry(x); return !!y && isPlacedWithCompounds(y) })
    return !!e && !isPlacedWithCompounds(e) && lead > i && isIndicatedFor(e, getFlaggedJoints(profile.injuries ?? []))
  }
  // Trunk work is filed with the arm and shoulder moves (mapMovementPattern), so a curl could take a plank's place, and the reverse.
  const trunk = (name: string) => getExerciseEntry(name)?.movement_pattern === 'core'
  /**
   * NO MOVEMENT HIS WEEK HELD IS LOST (26 Dec 2026, the last review; CSCS: squat, hinge, push and pull are the week, small work is what
   * bends). A good morning that gave way left a bar-only woman with no hinge, and a heavy novice's only pulldown had no
   * slot of its tier left. So the last of a movement comes back: his own lift, or where that gave way the nearest one of the same
   * movement he can do. It takes the place of a move new to him this week, else of small or repeated work, never of the last of another.
   */
  const keepEveryPattern = async (his: MesocycleWeek, now: MesocycleWeek, fresh: MesocycleWeek): Promise<MesocycleWeek> => {
    const n = now.week_number, profile = opts.profileFor(n), inWeek = forWeek(profile, now, opts.planCreatedAt)
    // (The shortest sessions cover a push and a pull, not both planes of each: his 15 Nov and 22 Nov shape.)
    const short = profile.session_duration_preference === '20-30'
    const kindOf = (e: Exercise): string | null => {
      const x = getExerciseEntry(e.name)
      if (!x || x.mechanics_tier === 'primer' || x.mechanics_tier === 'cardio' || isRehabOnly(x)) return null
      const p = x.movement_pattern
      return p === 'knee_dominant' || p === 'single_leg' ? 'squat' : p === 'hip_hinge' ? 'hinge' : /^(horizontal|vertical)_(push|pull)$/.test(p) ? (short ? p.split('_')[1] : p) : null
    }
    const count = (w: MesocycleWeek) => { const c = new Map<string, number>(); for (const e of w.days.flatMap(d => d.exercises)) { const k = kindOf(e); if (k) c.set(k, (c.get(k) ?? 0) + 1) } return c }
    let w = now
    for (const kind of count(his).keys()) {
      const held = count(w)
      if (held.has(kind)) continue
      const from = his.days.flatMap(d => d.exercises.map(e => ({ day: d.day, e }))).find(r => kindOf(r.e) === kind)!
      const known = new Set(his.days.flatMap(d => d.exercises.map(e => lower(e.name))))
      // (A squat or a hinge goes on a day that already works the legs before it goes on a pressing day.)
      const legs = kind === 'squat' || kind === 'hinge', suits = (d: WorkoutDay) => !legs || d.exercises.some(e => ['squat', 'hinge'].includes(kindOf(e) ?? ''))
      const give = w.days.flatMap(d => (regenerated(n, d.day) ? d.exercises.map((e, i) => ({ d, e, i })) : [])).filter(({ d, e, i }) => {
        const x = getExerciseEntry(e.name), k = kindOf(e)
        if (!x || isMovementPrepRow(e) || x.mechanics_tier === 'cardio' || isMainLiftSlot(roleOf(e)) || e.added_by_person || e.swapped_for || rehab(e.name) || frontDrill(d, i, profile) || e.calibration_ramp) return false
        return k == null || held.get(k)! > 1
      }).map(r => ({ ...r, cost: (known.has(lower(r.e.name)) ? 4 : 0) + (suits(r.d) ? 0 : 5) + (kindOf(r.e) == null ? 0 : 2) + (r.d.day === from.day ? 0 : 1) })).sort((a, b) => a.cost - b.cost || b.i - a.i)[0]
      if (!give) continue
      const onDay = (name: string) => give.d.exercises.some(e => lower(e.name) === lower(name))
      const fits = (name: string) => stillHis(profile, n, name) && !onDay(name)
      const own = getExerciseEntry(from.e.name)!
      // (One given last week is given again: the same exercise all block.)
      const before = out[out.length - 1], last = before?.block_number === now.block_number ? before.days.flatMap(d => d.exercises).find(e => { const x = getExerciseEntry(e.name); return kindOf(e) === kind && !!x && fits(e.name) && !givesWayOnRebuild(x, inWeek) }) : undefined
      const entry = fits(own.name) && !givesWayOnRebuild(own, inWeek) ? own : last ? getExerciseEntry(last.name)!
        : sameMovementFirst(own.name, getReplacementCandidates(own.name, inWeek, opts.exclusions, undefined, dayLiftPatterns(give.d.exercises.map(e => e.name))), inWeek)
          .map(c => c.exercise).filter(c => kindOf({ name: c.name } as Exercise) === kind && fits(c.name) && !givesWayOnRebuild(c, inWeek))
          .map((c, i) => ({ c, i, v: standInRank(own, c, inWeek) })).sort((x, y) => x.v - y.v || x.i - y.i)[0]?.c
      if (!entry) continue
      const built = await buildReplacementSlot({ ...give.e, sets: Math.max(give.e.sets, Math.min(from.e.sets, 3)) }, entry, profile, w, false, planCalibrates, undefined, hold)
      w = { ...w, days: w.days.map(d => (d.day !== give.d.day ? d : { ...d, exercises: withCompoundPlaced(d.exercises.map((e, j) => (j === give.i ? built : e)), give.i) })) }
      w = settleWeek(w, give.d.day, profile, { warmupFitAgainst: fresh, weekBalance: false }).week
      const gone = arrived.findIndex(a => a.week === n && a.day === give.d.day && lower(a.name) === lower(give.e.name))
      if (gone >= 0) arrived.splice(gone, 1)
      if (entry !== own) arrived.push({ week: n, day: give.d.day, name: entry.name, replaces: own.name })
    }
    return w
  }
  for (const week of next) {
    const original = plan.find(w => w.week_number === week.week_number)
    if (!original || week.week_number < opts.liveWeek) { out.push(week); continue }
    const profile = opts.profileFor(week.week_number)
    let w = week
    const touched = new Set<string>()
    // (Two or three full-body days: the fresh week's hamstring work is six sets a week, and of his leg work only a hamstring lift takes its place.)
    const lifts = week.days.filter(d => d.exercises.length > 0), fewFullBody = lifts.length <= 3 && lifts.every(d => fullBody(d.focus))
    const moved: { day: string; name: string; from: string }[] = []
    for (const day of week.days) {
      if (!regenerated(week.week_number, day.day) || day.exercises.length === 0) continue
      const his = hisDay(original, day, week)
      if (!his || his.exercises.length === 0) continue
      const used = new Set<string>(), other = anotherKind(his, day, original, week)
      const hisLifts = other ? [his, ...original.days.filter(d => d !== his)].flatMap(d => d.exercises) : his.exercises
      for (let i = 0; i < day.exercises.length; i++) {
        const current = w.days.find(d => d.day === day.day)!
        const slot = current.exercises[i]
        // (One he added is back already, from the road itself: carryHerChoices. It takes no slot of the plan's.)
        if (isMovementPrepRow(slot) || slot.added_by_person) continue
        // An INJURY'S REHAB DRILL is the fresh plan's, never one of his ordinary lifts (and his old drill does not
        // stand in for an ordinary slot).
        if (rehab(slot.name) || frontDrill(current, i, profile)) continue
        const main = isMainLiftSlot(roleOf(slot))
        // His lift for this slot: his main lift for the main slot; otherwise the first of his not yet placed with the
        // same movement, then the same tier. A slot already holding one of his keeps it.
        // HIS SLOT'S ROLE, never a stand-in's own (B6 fourth review, 4): a stand-in still running matches by the slot it holds.
        const mine = hisLifts.filter(e => !isMovementPrepRow(e) && !e.added_by_person && !rehab(e.name) && !used.has(lower(e.name)) && isMainLiftSlot(roleOf(e)) === main
          && !((other || fewFullBody) && hams(slot.name) === 1 && hams(e.name) < 1 && ['knee_dominant', 'hip_hinge'].includes(movementOf(roleOf(e).movement_pattern) ?? ''))
          && (!other || (movementOf(roleOf(e).movement_pattern) === movementOf(roleOf(slot).movement_pattern) && roleOf(e).tier === roleOf(slot).tier
            && !w.days.some(d => d.exercises.some(x => x !== slot && lower(x.name) === lower(e.name))))))
        const already = mine.find(e => lower(e.name) === lower(slot.name))
        // A MOVE OF HIS HE HAS NEVER DONE AND IS NOT READY FOR gives way to the version the fresh plan chose (givesWayOnRebuild), where
        // that version is one he can do. One he swapped in or added himself is his choice and stays.
        const inWeek = forWeek(profile, week, opts.planCreatedAt)
        const ready = (() => { const f = getExerciseEntry(slot.name); return !!f && !heldBackNow(f, inWeek) })()
        // (A press gives way only to another press with a weight: with a bar and nothing else hers had become a third row.)
        const press = (n: string) => { const x = getExerciseEntry(n); return !!x && x.movement_pattern === 'vertical_push' && x.mechanics_tier !== 'primer' }
        const pressHere = current.exercises.some(e => press(e.name) && e.suggested_load_kg != null && !heldBackNow(getExerciseEntry(e.name)!, inWeek))
        const givesWay = (e: Exercise) => { const x = getExerciseEntry(e.name); return ready && (!press(e.name) || pressHere) && !!x && !e.swapped_for && lower(e.name) !== lower(slot.name) && givesWayOnRebuild(x, inWeek) }
        if (!already && comesBack(profile, week.week_number, slot.name)) {
          // The healed joint's work, back as the rebuild said it would be; it stands in for one of his, which is used.
          const stands = main ? mine[0] : mine.find(e => roleOf(e).movement_pattern && roleOf(e).movement_pattern === slot.movement_pattern) ?? mine.find(e => roleOf(e).tier && roleOf(e).tier === slot.tier)
          if (stands) used.add(lower(stands.name))
          arrived.push({ week: week.week_number, day: day.day, name: slot.name, ...(stands ? { replaces: stands.name } : {}) })
          continue
        }
        // THE MAIN SLOT FOLLOWS THE FRESH PLAN'S SCHEDULE (B5e, the lead's review F7), ON HIS OWN BASE LIFT: where the
        // fresh plan puts a close variation in this block (main-lift-variation.ts), his slot takes the variation of HIS
        // base lift; where it puts the base, his base lift. His base is his kept main lift, read back through a variation
        // his old plan had scheduled (that was the old plan's choice, not his). A variation his hard stops rule out falls
        // back to his base. Its price, when it is not his old lift, is the fresh plan's (no weight carries across lifts).
        let want: Exercise | undefined
        if (main && mine[0] && givesWay(mine[0])) { used.add(lower(mine[0].name)); arrived.push({ week: week.week_number, day: day.day, name: slot.name, replaces: mine[0].name }); continue }
        if (main && mine[0]) {
          const hisBase = scheduledBaseOf(mine[0]) ?? mine[0].name
          const freshVaries = !!scheduledBaseOf(slot)
          const wantName = freshVaries
            ? ((MAIN_LIFT_VARIATIONS[hisBase] ?? []).find(v => v.toLowerCase() === lower(slot.name) || stillHis(profile, week.week_number, v)) ?? hisBase)
            : hisBase
          want = lower(mine[0].name) === lower(wantName) ? mine[0]
            : (lower(wantName) === lower(slot.name) ? slot
              : ({ name: wantName, sets: slot.sets, reps: slot.reps, rest: slot.rest, ...(freshVaries ? { selection_note: variationNote(wantName, hisBase) } : {}) } as Exercise))
          if (lower(want.name) === lower(slot.name) && want !== mine[0]) { used.add(lower(mine[0].name)); continue }
          if (want !== mine[0]) used.add(lower(mine[0].name))
        }
        // ONE OF HIS THE FRESH DAY ALREADY HOLDS IN ANOTHER SLOT is left for that slot, never put in this one as well
        // (21 Dec 2026: his kickback went into the fresh day's other triceps slot while the fresh day's own kickback
        // stayed, so a Tuesday ahead held two Dumbbell Tricep Kickbacks).
        const elsewhere = (e: Exercise) => current.exercises.some((x, j) => j !== i && lower(x.name) === lower(e.name))
        const open = mine.filter(e => !elsewhere(e) && !givesWay(e)), alike = open.filter(e => trunk(e.name) === trunk(slot.name))
        // (Trunk for trunk where he has one; and where his was a twist on a sore back, the brace that replaced it keeps its place.)
        const twist = trunk(slot.name) ? mine.find(e => trunk(e.name) && givesWay(e)) : undefined
        const spare = alike.length > 0 || twist ? alike : open
        if (!main && twist && alike.length === 0 && !already) { used.add(lower(twist.name)); arrived.push({ week: week.week_number, day: day.day, name: slot.name, replaces: twist.name }); continue }
        const pick = (main ? want : undefined) ?? already
          ?? (main ? mine[0] : spare.find(e => roleOf(e).movement_pattern && roleOf(e).movement_pattern === slot.movement_pattern) ?? spare.find(e => roleOf(e).tier && roleOf(e).tier === slot.tier))
        if (!pick) { if ((!main || other) && !hisLifts.some(e => lower(e.name) === lower(slot.name))) arrived.push({ week: week.week_number, day: day.day, name: slot.name }); continue }
        used.add(lower(pick.name))
        if (lower(pick.name) === lower(slot.name)) {
          // A stand-in stays one (K3): its provenance comes with it, so his lift returns when the reason ends.
          if (pick.stands_in_for && !slot.stands_in_for) {
            const stamped: Exercise = { ...slot, stands_in_for: pick.stands_in_for }
            w = { ...w, days: w.days.map(d => (d.day === day.day ? { ...d, exercises: d.exercises.map((e, j) => (j === i ? stamped : e)) } : d)) }
          }
          if (main) w = floorMainLift(w, day.day, i, pick, profile, opts.loadCarries)
          continue
        }
        const entry = getExerciseEntry(pick.name)
        const allowed = entry && (stillHis(profile, week.week_number, pick.name) || hisOwnPick(pick, stopReason(profile, week.week_number, pick.name)))
        if (!allowed || !entry) {
          // Banned, or no longer right for him (an injury, his kit): the new one stays, and the card says it is new. IT
          // REMEMBERS WHOSE PLACE IT TOOK (K3), so his lift comes back on any road once that reason ends.
          arrived.push({ week: week.week_number, day: day.day, name: slot.name, replaces: pick.name })
          if (entry) {
            const standIn: Exercise = { ...slot, stands_in_for: { name: pick.stands_in_for?.name ?? pick.name, reason: stopReason(profile, week.week_number, pick.name), slot: roleOf(pick) } }
            w = { ...w, days: w.days.map(d => (d.day === day.day ? { ...d, exercises: d.exercises.map((e, j) => (j === i ? standIn : e)) } : d)) }
          }
          continue
        }
        const built = await buildReplacementSlot(slot, entry, profile, w, main, planCalibrates, undefined, hold)
        // (In the main slot, an easier version is marked as the main lift's stand-in: exercise-plan.ts slotRole. applyReplacement drops the mark.)
        const replaced: Exercise = { ...built, ...(main && !isMainLiftSlot(built) ? { in_main_place: true as const } : {}), ...(scheduledBaseOf(pick) ? { selection_note: pick.selection_note } : {}), ...(pick.swapped_for ? { swapped_for: pick.swapped_for } : {}), ...(pick.stands_in_for ? { stands_in_for: pick.stands_in_for } : {}) }
        w = { ...w, days: w.days.map(d => (d.day === day.day ? { ...d, exercises: d.exercises.map((e, j) => (j === i ? replaced : e)) } : d)) }
        if (!isMovementPrepRow(replaced)) moved.push({ day: day.day, name: replaced.name, from: slot.name })
        // A WEIGHT THE PLAN HAD MOVED UP TO comes with the lift, converted to the new reps, never into a deload or past a
        // load rule (as the road carries one for a lift it kept by name).
        const carried = earnedMainKg(pick, replaced.reps)
        if (opts.loadCarries && carried != null && replaced.suggested_load_kg != null && carried > replaced.suggested_load_kg && !loadRuleApplies(w, profile, replaced.name, carried)) {
          const r = patchBlockFromLiftedKg([w], profile, { blockNumber: w.block_number ?? 1, dayName: day.day, exIndex: i, exerciseName: replaced.name, liftedKg: carried, fromWeekInBlock: w.week_in_block ?? 1, ...carriedMark(pick) })
          if (r.patched || r.unmarked) w = r.next[0]
        }
        if (main) w = floorMainLift(w, day.day, i, pick, profile, opts.loadCarries)
        touched.add(day.day)
      }
    }
    // COMPOUNDS FIRST, by the one rule every edit uses (withCompoundPlaced): a lift of his that took a later slot goes in with them.
    for (const m of moved) w = { ...w, days: w.days.map(d => (d.day === m.day ? { ...d, exercises: withLaterCompoundsPlaced(d.exercises, m.name, m.from) } : d)) }
    for (const m of moved) w = { ...w, days: w.days.map(d => (d.day === m.day ? { ...d, exercises: withCompoundPlaced(d.exercises, d.exercises.findIndex(e => lower(e.name) === lower(m.name)), m.from) } : d)) }
    // The day as generated fitted the session's time; the rebuilt warm-up is kept within it (g2: filler, then warm-up).
    for (const dayName of touched) w = settleWeek(w, dayName, profile, { warmupFitAgainst: week }).week
    // The tail works on the whole week: a day the road kept is put back exactly as it was. A DAY WHOSE SHAPE DID NOT
    // CHANGE keeps HIS ORDER and his swaps (identity), never his old rows: the reps, rest, effort and weights are the
    // fresh rebuild's (K1: a restored row undid the ceiling re-price, the pregnancy hold, the health cap and a knee's
    // lighter start). Only while every exercise of his day is still his to do.
    w = { ...w, days: w.days.map(d => {
      if (!regenerated(week.week_number, d.day)) return week.days.find(x => x.day === d.day) ?? d
      const his = hisDay(original, d, week)
      if (!(his && his.day === d.day && sameSession(his, d) && his.exercises.every(e => stillHis(profile, week.week_number, e.name)))) return d
      // ON A ROAD WHOSE CAUSE IS NOT ABOUT LOAD, with no load rule reaching any lift of the day, the same session is HIS
      // DAY as it was (another draw of the set split or the warm-up is not a new version of it: no card that does nothing).
      // (...unless it holds something the plan built today would not give him: an old belt, or a move that gives way, its warm-up too.)
      const inWeek = forWeek(profile, week, opts.planCreatedAt), twin = (e: Exercise) => d.exercises.find(x => lower(x.name) === lower(e.name))
      const outdated = (e: Exercise) => { const x = getExerciseEntry(e.name); return oldBelt(e, twin(e), profile) || (!!x && !twin(e) && !e.swapped_for && !e.added_by_person && givesWayOnRebuild(x, inWeek)) }
      if (opts.loadCarries && !his.exercises.some(outdated) && !openingRuledOut(his, inWeek) && his.exercises.every(e => !loadRuleApplies(w, profile, e.name, e.suggested_load_kg))) return { ...his, ...(d.engine_version != null ? { engine_version: d.engine_version } : {}) }
      // His order for the working rows, at the places the fresh day has working rows (its warm-up drill stays first).
      const queue = his.exercises.filter(e => !isMovementPrepRow(e))
      const fresh = d.exercises.filter(e => !isMovementPrepRow(e))
      let k = 0
      const exercises = d.exercises.map(f => {
        if (isMovementPrepRow(f)) return f
        const e = queue[k++]
        const g = e && fresh.find(x => lower(x.name) === lower(e.name))
        if (!e || !g) return f
        return { ...g, ...(e.swapped_for && !g.swapped_for ? { swapped_for: e.swapped_for } : {}), ...(e.stands_in_for && !g.stands_in_for ? { stands_in_for: e.stands_in_for } : {}), ...(e.added_by_person ? { added_by_person: true } : {}) }
      })
      return { ...d, exercises }
    }) }
    w = await keepEveryPattern(original, w, week)
    out.push(w)
  }
  // HIS LIFTS WHOSE REASON HAS ENDED COME BACK (K3), on the days this road regenerated.
  const back: LiftNote[] = []
  const settledOut: MesocycleWeek[] = []
  for (const w of out) {
    if (w.week_number < opts.liveWeek) { settledOut.push(w); continue }
    const r = await bringBackStandIns(w, dayName => regenerated(w.week_number, dayName), opts.profileFor(w.week_number), next, opts, planCalibrates)
    back.push(...r.back)
    settledOut.push(r.week)
  }
  // WHAT THE RAMP PROVED COMES WITH HIS LIFT (item 9): a later block priced from his testing week's build-up never goes
  // back to the table's guess on a rebuild, and never above what the ramp proved.
  const carried = carryRampPrices(plan, settledOut, { liveWeek: opts.liveWeek, regenerated, profileFor: opts.profileFor, loadCarries: opts.loadCarries })
  // THE SAME LIFT NEVER COMES BACK HEAVIER because the week around it moved (no-rise-on-rebuild.ts), last, over every price above.
  const capped = opts.mayRaise ? [...carried] : noRiseOnRebuild(saved, carried, { liveWeek: opts.liveWeek, regenerated })
  // TICKING PREGNANT NEVER ADDS WORK (26 Dec 2026, the coaches' re-mark; CSCS): the blocks that replace her heavy ones rest less and
  // hold more sets, so the tick took her from 66 sets a week to 82. No week holds more than it held before the tick.
  if (isPregnant(baseProfile) && opts.before && !isPregnant(opts.before)) {
    for (const [i, w] of capped.entries()) {
      const was = w.week_number >= opts.liveWeek ? saved.find(x => x.week_number === w.week_number) : undefined
      if (!was || !!was.is_deload !== !!w.is_deload || weekSets(w.days) <= weekSets(was.days)) continue
      const days = w.days.map(d => ({ ...d, exercises: d.exercises.map(e => ({ ...e })) }))
      capWeekSets(days, weekSets(was.days), d => regenerated(w.week_number, d.day), undefined, !!w.is_deload)
      if (!w.is_deload) fillShortDays(days.filter(d => regenerated(w.week_number, d.day)), baseProfile)
      capped[i] = { ...w, days }
    }
  }
  return { weeks: holdLatePregnancyWeeks(capped, baseProfile, hold, (weekNumber, day) => !regenerated(weekNumber, day), true), arrived: [...arrived, ...back] }
}

/**
 * A REBUILD CARRIES THE RAMP-PROVEN PRICE, NEVER ABOVE IT (Builder B7, 14 Dec 2026; the lead's item 9; CSCS, mine).
 *
 * A later block priced from a calibration ramp (load_source 'ramp_estimate', calibration-anchor.ts priceLaterBlocksFromMax)
 * is the plan's own estimate from what he lifted. Every rebuild regenerated those weeks from the standards table, which
 * can sit ABOVE what the ramp proved (measured: 36 of 144 rows on 12 plans whose ramp came in light). So the regenerated
 * days are priced again from the ramp's max (the slot's own stamp, ramp_priced_max_kg) through the same function, under a
 * ceiling of the heaviest number the ramp had printed for him (the evidence's cap is not stored, so the conservative one):
 *   - a price LOWER than the rebuild's is always taken (never above what the ramp proved; the clamps' lowerings of the
 *     accessories held against it come with it, as priceLaterBlocksFromMax settles them);
 *   - a price HIGHER is taken only as his earned weight is (K1): on a road not about load, with no load rule reaching the
 *     lift that week (loadRuleApplies); else the rebuild's own, lower, price stands.
 * Weeks before the live week and days the rebuild left as they were are never touched; a row another road set (his
 * weight, a weight from what he lifted, a block-review hold) is priceLaterBlocksFromMax's to leave. Exported for the gate.
 */
export function carryRampPrices(
  saved: readonly MesocycleWeek[],
  rebuilt: MesocycleWeek[],
  opts: { liveWeek: number; regenerated: (weekNumber: number, dayName: string) => boolean; profileFor: (weekNumber: number) => UserProfile; loadCarries: boolean },
): MesocycleWeek[] {
  const names = new Set(saved.flatMap(w => w.days.flatMap(d => d.exercises.filter(e => e.load_source === 'ramp_estimate').map(e => e.name))))
  let out = rebuilt
  for (const name of names) {
    // The ramp that priced it: its stamped max and its block (the latest, if more than one ramp priced it).
    let stamp: { maxKg: number; block: number } | null = null
    for (const w of saved) for (const d of w.days) for (const e of d.exercises) {
      if (e.name === name && (e.calibration_ramp === 'first' || e.calibration_ramp === 'block') && e.ramp_priced_max_kg != null && (!stamp || (w.block_number ?? 1) >= stamp.block)) stamp = { maxKg: e.ramp_priced_max_kg, block: w.block_number ?? 1 }
    }
    const printed = saved.flatMap(w => (w.is_deload ? [] : w.days.flatMap(d => d.exercises.filter(e => e.name === name && e.load_source === 'ramp_estimate' && e.suggested_load_kg != null).map(e => e.suggested_load_kg!))))
    if (!stamp || printed.length === 0) continue
    const profile = opts.profileFor(opts.liveWeek)
    const priced = priceLaterBlocksFromMax(out, profile, name, { maxKg: stamp.maxKg, ceilingKg: Math.max(...printed) }, stamp.block, lifterContextOf(profile))
    if (priced === out) continue
    out = out.map((w, wi) => {
      const p = priced[wi]
      if (p === w || w.week_number < opts.liveWeek) return w
      let moved = false
      const days = w.days.map((d, di) => {
        const pd = p.days[di]
        if (pd === d || !opts.regenerated(w.week_number, d.day)) return d
        const kgIn = (day: WorkoutDay) => day.exercises.filter(e => e.name === name && e.suggested_load_kg != null).map(e => e.suggested_load_kg!)
        const before = kgIn(d)
        const after = kgIn(pd)
        const raises = after.some((kg, i) => before[i] != null && kg > before[i] + 0.01)
        if (raises && (!opts.loadCarries || after.some(kg => loadRuleApplies(w, opts.profileFor(w.week_number), name, kg)))) return d
        moved = true
        return pd
      })
      return moved ? { ...w, days } : w
    })
  }
  return out
}

/**
 * WHICH OF THE SAME MOVEMENT STANDS IN, lowest first: one he can do, with a weight his kit can make (a Romanian deadlift is priced in
 * dumbbells, no use to someone with a bar and nothing else), never a heavier class of lift than the one that left (a deadlift
 * behind her front squat), then the same kind of it for the same first muscle: for a good morning, the Romanian deadlift.
 */
export function standInRank(from: ExerciseEntry, to: ExerciseEntry, profile: UserProfile): number {
  const kit = allowedEquipmentFor(profile), inKit = loadingMode(to) !== 'dumbbell' || !kit || kit.has('dumbbells')
  return (heldBackNow(to, profile) ? 32 : 0) + (isExternallyLoaded(to) && inKit ? 0 : 16) + (to.mechanics_tier === from.mechanics_tier ? 0 : 8)
    + (to.substitution_group === from.substitution_group ? 0 : 4) + (to.primary_muscles[0] === from.primary_muscles[0] ? 0 : 2)
}

/** THE ROLE HIS ROW HAD (stands_in_for.slot): its own, or, when it was itself standing in, the role it inherited. */
function roleOf(e: Exercise): NonNullable<NonNullable<Exercise['stands_in_for']>['slot']> {
  // AN EASIER VERSION IN THE MAIN LIFT'S PLACE IS THE MAIN SLOT (in_main_place, 25 Dec 2026): read by its own lower tier, a 45 kg
  // beginner's stored Barbell Squats matched nothing, and "Update my plan" gave their place to one of her lunges.
  return e.stands_in_for?.slot ?? { movement_pattern: e.movement_pattern, tier: e.in_main_place ? 'tier_1_primary' : e.tier }
}

/** WHY A HARD STOP RULES A LIFT OUT FOR HIM, for a stand-in's provenance (K3): the same check hardStops makes. */
function standInReason(weeks: readonly MesocycleWeek[], opts: Pick<KeepOptions, 'exclusions' | 'planCreatedAt'>): (profile: UserProfile, weekNumber: number, name: string) => StandInReason {
  const stop = hardStopFor(weeks, opts)
  // Only ever asked of a lift that failed a stop; 'kit' is never reached for one that passed.
  return (profile, weekNumber, name) => stop(profile, weekNumber, name) ?? 'kit'
}

/**
 * A MOVE HE SWAPPED IN OR ADDED HIMSELF STAYS WITH A HEALTH TICK (his 28 Nov 2026 hard stops: a tick advises, it does not
 * refuse; the lead's CSCS decision, 25 Dec 2026), whichever came first, the move or the tick. An injury, a pregnancy, his
 * kit and his never-again list still take it off.
 */
export function hisOwnPick(e: Pick<Exercise, 'swapped_for' | 'added_by_person'>, reason: StandInReason): boolean {
  return reason === 'health' && (!!e.swapped_for || !!e.added_by_person)
}

/**
 * A STAND-IN GOES WHEN ITS REASON ENDS (the lead's ruling K3, 11 Dec 2026). On the days a road may change, every lift that
 * stood in for one of his (Exercise.stands_in_for) is replaced by his lift again once his lift passes every hard stop for
 * that week (pregnancy off, her check done, a later due date, an injury cleared, an ease-off over, kit bought, a lift off
 * his never-again list), unless the day already holds it. One function, called by every road, so the rule cannot differ.
 */
export async function bringBackStandIns(
  week: MesocycleWeek,
  mayTouch: (dayName: string) => boolean,
  profile: UserProfile,
  weeks: readonly MesocycleWeek[],
  opts: Pick<KeepOptions, 'exclusions' | 'planCreatedAt'>,
  planCalibrates: boolean,
): Promise<{ week: MesocycleWeek; back: LiftNote[] }> {
  // A near-copy or machine version he chose is judged as itself (hardStopFor), so the table is loaded first.
  await ensureNearCopies()
  const allowed = hardStops(weeks, opts)
  const hold = latePregnancyHold(profile, [...weeks], opts.planCreatedAt)
  const back: LiftNote[] = []
  let w = week
  for (const day of week.days) {
    if (!mayTouch(day.day) || !day.exercises.some(e => e.stands_in_for)) continue
    let exercises = [...day.exercises]
    for (let i = 0; i < exercises.length; i++) {
      const slot = exercises[i]
      const his = slot.stands_in_for?.name
      if (!his) continue
      const entry = getExerciseEntry(his)
      if (!entry || !allowed(profile, week.week_number, his)) continue
      const { stands_in_for: _gone, ...rest } = slot
      // His lift is already on the day (another slot brought it back): this one stands in for nothing now.
      if (exercises.some(e => lower(e.name) === lower(his))) { exercises = exercises.map((e, j) => (j === i ? rest as Exercise : e)); continue }
      // HIS LIFT COMES BACK IN HIS SLOT'S ROLE (B6 third review, A): its movement and tier are the slot he held, read off
      // this row's own record (never paired by position), so a main lift that a tier-2 lift stood in for is the main lift
      // again. A stand-in written before the role was recorded keeps the old behaviour (his lift's own catalogue role).
      const role = slot.stands_in_for?.slot
      // Priced as the role he held (B6 fourth review, low): a main slot is priced as a main lift whatever stood in for it.
      const built = await buildReplacementSlot(rest as Exercise, entry, profile, w, isMainLiftSlot(roleOf(slot)), planCalibrates, undefined, hold)
      exercises = exercises.map((e, j) => (j === i ? { ...built, ...(role ?? {}) } : e))
      back.push({ week: week.week_number, day: day.day, name: his, replaces: slot.name, back: true })
    }
    if (exercises.every((e, j) => e === day.exercises[j])) continue
    w = { ...w, days: w.days.map(d => (d.day === day.day ? { ...d, exercises } : d)) }
    w = settleWeek(w, day.day, profile, { weekBalance: false }).week
  }
  return { week: w, back }
}

/**
 * AFTER A REBUILD ROAD: his lifts back into every day the road regenerated (a day it kept is the very object it was
 * handed). One call for every road, so the rule cannot differ between them.
 */
export async function keepAfterRebuild(plan: MesocycleWeek[], fresh: MesocycleWeek[], opts: KeepOptions): Promise<MesocycleWeek[]> {
  const onTheSheet = BLUEPRINTS_IN_BUILD && sheetPlan(fresh.slice(-1))
  const regenerated = (weekNumber: number, dayName: string) => {
    const was = plan.find(w => w.week_number === weekNumber)?.days.find(d => d.day === dayName)
    const now = fresh.find(w => w.week_number === weekNumber)?.days.find(d => d.day === dayName)
    return !!now && now !== was
  }
  // A PLAN FROM THE SESSION SHEET, MADE AGAIN FROM IT (blueprint-edit.ts): the same person gets the same names, so his lifts are still there; his swaps, his
  // additions and his earned weights were put back day by day by the rebuild itself. Nothing else is moved, filled or balanced: the day is the sheet's.
  if (BLUEPRINTS_IN_BUILD && onTheSheet) {
    const priced = carryRampPrices(plan, fresh, { liveWeek: opts.liveWeek, regenerated, profileFor: opts.profileFor, loadCarries: opts.loadCarries })
    const newMake = !sheetPlan(plan.slice(-1)), profile = opts.profileFor(opts.liveWeek)
    return opts.mayRaise ? [...priced] : noRiseOnRebuild(plan, priced, { liveWeek: opts.liveWeek, acrossReps: true, ...(newMake ? { only: (e: Exercise) => fromHim(e) || hasLogged(profile, e.name) } : {}) })
  }
  return (await keepHisLifts(plan, fresh, regenerated, opts)).weeks
}

/**
 * A SESSION THE REBUILD LEAVES IN PLACE STILL PASSES EVERY HARD STOP (the lead's ruling K2, 11 Dec 2026). A session he
 * moved (still owed on its new day) and one he placed himself are kept by every rebuild, never redrawn; that is right
 * for his choice and wrong for a move his new weeks, injuries, kit or bans now rule out. Each such move is replaced by
 * the swap list's first candidate that passes the same check (hardStops), or taken off when none does; the rest of the
 * day is his. The card reads the difference, so the replacement is named there. A day already trained is never here.
 */
export async function stopsOnKeptDays(
  week: MesocycleWeek,
  keptDay: (dayName: string) => boolean,
  profile: UserProfile,
  weeks: readonly MesocycleWeek[],
  opts: Pick<KeepOptions, 'exclusions' | 'planCreatedAt'>,
  planCalibrates: boolean,
): Promise<MesocycleWeek> {
  // A near-copy or machine version he chose is judged as itself (hardStopFor), so the table is loaded first.
  await ensureNearCopies()
  const allowed = hardStops(weeks, opts)
  const reason = standInReason(weeks, opts)
  // His lifts whose reason has ended come back first (K3), then what is now ruled out is replaced.
  let w = (await bringBackStandIns(week, keptDay, profile, weeks, opts, planCalibrates)).week
  for (const day of w.days) {
    if (!keptDay(day.day) || day.exercises.length === 0) continue
    const stays = (e: Exercise) => allowed(profile, week.week_number, e.name) || hisOwnPick(e, reason(profile, week.week_number, e.name))
    // (A session he moved keeps its lifts, never a price the app has since corrected and he never lifted: repriced-lifts.ts.)
    const guess = (e: Exercise) => { const x = getExerciseEntry(e.name); return !!x && !week.is_deload && oldGuess(x, profile, e.suggested_load_kg, e) }
    if (day.exercises.every(e => stays(e) && !guess(e))) continue
    let exercises = [...day.exercises]
    for (let i = 0; i < exercises.length; i++) {
      const slot = exercises[i]
      if (stays(slot)) {
        if (guess(slot)) { const b = await buildReplacementSlot(slot, getExerciseEntry(slot.name)!, profile, w, isMainLiftSlot(roleOf(slot)), planCalibrates, undefined, latePregnancyHold(profile, [...weeks], opts.planCreatedAt)); exercises = exercises.map((e, j) => (j === i ? { ...slot, suggested_load_kg: b.suggested_load_kg, suggested_load: b.suggested_load, per_set_load: b.per_set_load, load_guidance: b.load_guidance, load_hold: b.load_hold, load_from_log: undefined, load_source: b.load_source } : e)) }
        continue
      }
      const patterns = dayLiftPatterns(exercises.map(e => e.name))
      const inWeek = forWeek(profile, week, opts.planCreatedAt)
      const pick = sameMovementFirst(slot.name, getReplacementCandidates(slot.name, inWeek, opts.exclusions, undefined, patterns), inWeek)
        .find(c => allowed(profile, week.week_number, c.exercise.name) && !exercises.some(e => lower(e.name) === lower(c.exercise.name)))
      if (!pick) { exercises = exercises.filter((_, j) => j !== i); i--; continue }
      const built = await buildReplacementSlot(slot, pick.exercise, profile, w, isMainLiftSlot(roleOf(slot)), planCalibrates, undefined, latePregnancyHold(profile, [...weeks], opts.planCreatedAt))
      const standIn: Exercise = { ...built, stands_in_for: { name: slot.stands_in_for?.name ?? slot.name, reason: reason(profile, week.week_number, slot.name), slot: roleOf(slot) } }
      exercises = exercises.map((e, j) => (j === i ? standIn : e))
    }
    w = { ...w, days: w.days.map(d => (d.day === day.day ? { ...d, exercises } : d)) }
    // The day's own tail (order, one weight, its warm-up), WITHOUT the week-balance pass: a swap for one of the same
    // movement does not unbalance the week, and that pass would change other lifts of HIS session, unsaid (as a reorder).
    w = settleWeek(w, day.day, profile, { weekBalance: false }).week
  }
  return w
}

/**
 * EVERY HARD STOP A CARRIED LIFT MUST PASS, ONE FUNCTION (the lead's rulings, 11-12 Dec 2026; HIS hard stops of 28 Nov
 * 2026 and nothing else): the profile is the one that week is built against (profileForWeeks: a running ease-off flags
 * its joint), and
 *   - his never-again list (the plan's exclusions), the lift or the lift it is a version of;
 *   - a joint on his injuries list or a running ease-off that the lift loads (the swap list's own test,
 *     isContraindicatedFor, which lets a lift indicated for that joint through);
 *   - kit he does not have (isEquipmentAllowed, his kit list included);
 *   - her pregnancy, at every stage, dated per block (pregnancyBans);
 *   - a jumping or landing move with a health condition ticked (healthLeavesOut, 25 Dec 2026).
 * NOT his level, the style or the generator's skill gates: those choose what the plan PICKS, never what he may keep (the
 * lead's #4, 12 Dec 2026). A machine version or a near-copy he chose is looked up through getExerciseEntry, which knows
 * them (the callers load the near-copy table first); a name the app cannot find at all is left as it is, since nothing
 * known rules it out and nothing could be built in its place. The load ceilings are not a yes/no: a carried weight is
 * written through prescribeLoad (patchBlockFromLiftedKg, buildReplacementSlot), the one place every clamp lives.
 * Returns the reason a lift is stopped, or null when it may stay.
 */
export function hardStopFor(weeks: readonly MesocycleWeek[], opts: Pick<KeepOptions, 'exclusions' | 'planCreatedAt'>): (profile: UserProfile, weekNumber: number, name: string) => StandInReason | null {
  const pregnancy = new Map<UserProfile, (weekNumber: number, name: string) => boolean>()
  const banned = new Set(opts.exclusions.map(x => lower(x.trim())))
  return (profile, weekNumber, name) => {
    const entry = getExerciseEntry(name)
    if ([name, entry?.parent ?? ''].some(n => n && banned.has(lower(n)))) return 'ban'
    if (!entry) return null
    let bans = pregnancy.get(profile)
    if (!bans) { bans = pregnancyBans(profile, weeks, opts.planCreatedAt); pregnancy.set(profile, bans) }
    if (bans(weekNumber, name)) return 'pregnancy'
    // A jumping or landing move with a health tick, and timed intervals before a base (health-training.ts): the rebuild
    // took it out, so it is not put back.
    if (healthLeavesOut(profile, entry) || (entry.prescription_type === 'intervals' && easyCardioOnly(profile))) return 'health'
    if (isContraindicatedFor(entry, getFlaggedJoints(profile.injuries ?? []))) return 'injury'
    if (!isEquipmentAllowed(entry, profile)) return 'kit'
    return null
  }
}

/** hardStopFor as a yes/no: may this lift stay in this week, for the profile that week is built against? */
export function hardStops(weeks: readonly MesocycleWeek[], opts: Pick<KeepOptions, 'exclusions' | 'planCreatedAt'>): (profile: UserProfile, weekNumber: number, name: string) => boolean {
  const stop = hardStopFor(weeks, opts)
  return (profile, weekNumber, name) => stop(profile, weekNumber, name) === null
}

/**
 * WHAT HER PREGNANCY RULES OUT, week by week (hard stops, his rulings): while Pregnant is ticked, every jumping, lying-
 * flat and hard-ab move (pregnancy-rules.ts pregnancyExclusion); and in a block whose last day reaches 28 weeks (or with
 * no due date, the safe side) the split-stance, single-leg and face-down work too, the test generation applies to the
 * whole block. Without the plan's start a pregnant plan is treated as late throughout.
 */
export function pregnancyBans(profile: UserProfile, weeks: readonly MesocycleWeek[], planCreatedAt: string | undefined): (weekNumber: number, name: string) => boolean {
  if (!isPregnant(profile)) return () => false
  const lateBlock = new Map<number, boolean>()
  const lateIn = (weekNumber: number): boolean => {
    const block = weeks.find(w => w.week_number === weekNumber)?.block_number ?? weekNumber
    if (!lateBlock.has(block)) {
      lateBlock.set(block, blockTakesLateSwaps(profile, planCreatedAt, weeks.filter(w => (w.block_number ?? w.week_number) === block)
        .flatMap(w => w.days.map(d => ({ weekNumber: w.week_number, dayName: d.day })))))
    }
    return lateBlock.get(block)!
  }
  return (weekNumber, name) => {
    const e = getExerciseEntry(name)
    if (pregnancyExclusion({ name, parent: e?.parent ?? null })) return true
    const late = PREGNANCY_LATE_EXCLUDED.has(name) || (!!e?.parent && PREGNANCY_LATE_EXCLUDED.has(e.parent))
    return late && lateIn(weekNumber)
  }
}

/**
 * AN UNDO THAT NEVER RESTORES A MOVE HER WEEKS RULE OUT (his ruling 11 Dec 2026: the pregnancy rules are a hard stop).
 * The plan as it was before the rebuild, except where a session ahead holds a move her current weeks ban: that move
 * stays as the rebuild made it (the slot at the same place, when the day has the same exercises count and that slot is
 * allowed; else the rebuilt day). Days before `fromWeek` are the plan as it was.
 */
export function undoKeepingPregnancyRules(previous: MesocycleWeek[], rebuilt: MesocycleWeek[], profile: UserProfile, planCreatedAt: string | undefined, fromWeek: number, isProtected: (weekNumber: number, dayName: string) => boolean = () => false): { weeks: MesocycleWeek[]; kept: number } {
  const banned = pregnancyBans(profile, previous, planCreatedAt)
  let kept = 0
  const weeks = previous.map(w => {
    if (w.week_number < fromWeek) return w
    const r = rebuilt.find(x => x.week_number === w.week_number)
    let changed = false
    const days = w.days.map(d => {
      const bad = d.exercises.map((e, i) => (banned(w.week_number, e.name) ? i : -1)).filter(i => i >= 0)
      if (bad.length === 0) return d
      const rd = r?.days.find(x => x.day === d.day)
      changed = true
      kept += bad.length
      if (rd && rd.exercises.length === d.exercises.length && bad.every(i => !banned(w.week_number, rd.exercises[i].name))) {
        // The kept slot stands in for his move (K3): it goes back to his once her weeks allow it.
        return { ...d, exercises: d.exercises.map((e, i) => (bad.includes(i) ? { ...rd.exercises[i], stands_in_for: rd.exercises[i].stands_in_for ?? { name: e.stands_in_for?.name ?? e.name, reason: 'pregnancy' as const, slot: roleOf(e) } } : e)) }
      }
      return rd ?? { ...d, exercises: d.exercises.filter((_, i) => !bad.includes(i)) }
    })
    return changed ? { ...w, days } : w
  })
  // EVERY RESTORED WEEK'S FORMATS AND JUMP BLOCKS INSIDE HER HARD STOPS (P3d, the lead's re-review item A): a day put back
  // whole can hold a circuit or EMOM station, or a jump block, her pregnancy bars, and the caller settles only the days
  // whose exercises differ. The one settle every road ends in, over every week from `fromWeek`, a protected day untouched.
  return { weeks: settlePlanTypes(weeks, profile, [], isProtected, n => n >= fromWeek), kept }
}

/**
 * STAND-INS COME BACK WHEN THE PROFILE STOPS RULING HIS LIFT OUT, REBUILD OR NOT (the lead's #12, 12 Dec 2026): kit
 * ticked back on, or an injury the coach heard has cleared. Over every day from today the day guard does not protect,
 * against the profile each week is built against (the running ease-offs still apply), with the one function every road
 * uses (bringBackStandIns). A failed read refuses (nothing comes back). The caller saves the weeks that changed.
 */
export async function bringBackOnPlan(
  mesocycle: MesocycleWeek[],
  profileAfter: UserProfile,
  context: PlanEditContext,
  exclusions: string[],
): Promise<{ mesocycle: MesocycleWeek[]; back: LiftNote[] }> {
  if (context.readFailed || mesocycle.length === 0) return { mesocycle, back: [] }
  const weekProfile = profileForWeeks(profileAfter, context, mesocycle, context.calendar.planCreatedAt, context.calendar.today)
  const planCalibrates = calibrates(mesocycle)
  const back: LiftNote[] = []
  const out: MesocycleWeek[] = []
  for (const week of mesocycle) {
    const r = await bringBackStandIns(week, dayName => !context.isProtected(week.week_number, dayName), weekProfile(week.week_number), mesocycle, { exclusions, planCreatedAt: context.calendar.planCreatedAt }, planCalibrates)
    back.push(...r.back)
    out.push(r.back.length > 0 ? r.week : week)
  }
  return { mesocycle: back.length > 0 ? holdLatePregnancyWeeks(out, profileAfter, latePregnancyHold(profileAfter, out, context.calendar.planCreatedAt), context.isProtected) : out, back }
}
