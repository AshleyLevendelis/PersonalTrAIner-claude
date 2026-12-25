// ---------------------------------------------------------------------------
// WORKOUT TYPES (phase 3 of smarter coaching; his ruling 15 Dec 2026, "One optional setup question (Recommended)").
// Setup asks "Any training you enjoy?" (circuits, HIIT, classes, jump training, Skip); the plan includes what he picks,
// inside his goal and his safety rules. docs/plans/workout-types.md has the tables; BACKLOG has the CSCS basis.
//
// ONE POST-PASS on each generated week, after the cardio days and before the hard-day budget (exercise-plan.ts):
//   - HIIT and circuits: the week's goal conditioning blocks take his format IN PLACE, at their own minutes (the sizing
//     passes already paid for them). A week with none gets one short session of its own (never added to the lifting
//     time). Stations come only from his own allowed pool.
//   - Classes: a class-style session on a day of its own where lifting keeps three days (running.ts liftingDaysFor takes
//     the day out, as it does cardio days); else his conditioning as a class-style circuit.
//   - Jump training: a contact-counted block in the movement-prep slot of a heavy-leg day (so it adds no hard day), at
//     most two a week, never two days running, behind the hard list in jumpsHeldBack.
// Progression is density and variation, never only more: minutes or work:rest inside a block, the format and a harder
// station variation across blocks; the deload week keeps the format, shorter, at RPE 6.
// ---------------------------------------------------------------------------
import type { PlannedActivity, RecommendedCardio, SessionDuration, TrainingFormat, UserProfile, WorkoutDay } from './types'
import { WORKOUT_TYPE_WORDS as W } from './coach-voice'
import { easyCardioOnly, healthCautionApplies, isPregnant } from './health-conditions'
import { healthLeavesOut } from './health-training'
import { knownLevelOf } from './training-level'
import { PUSH_LADDER, pushRung, tooHardYet } from './first-block'
import { getExerciseEntry, isBallisticMovement, isContraindicatedFor, INJURED_JOINTS, movementFamilyOverrides, type ExerciseEntry } from './exercise-db'
import { estimateDaySeconds, getSessionMaximumSeconds } from './session-duration'
import { isHeavyLegDay, withinHardDayBudget, dayIndex, hardSportDays, easedConditioning, easedPlanned } from './hard-days'
import { formatHow, formatActivity, formatRounds } from './training-format'
import { PREGNANCY_LATE_EXCLUDED, PREGNANCY_IMPACT, pregnancyExclusion } from './pregnancy-rules'
import { olderAdultExclusion, needsBeginnerSafeguards, beginnerSafeguardExclusion } from './older-beginner'
import { injuriesKnown } from './injuries-known'
import { partitionInjuries } from './onboarding-slots'
import { effectiveRecoveryCapacity } from './concurrent-activity'
import { withStandingExclusions } from './standing-exclusions'

export { WORKOUT_TYPES, enjoyedTrainingOf, isWorkoutType, classDayFrom, CLASS_DAY_LIFT_FLOOR, type WorkoutType } from './enjoyed-training'
import { enjoyedTrainingOf } from './enjoyed-training'

// ---------------------------------------------------------------------------
// Who is cautious, and the jump gates
// ---------------------------------------------------------------------------

type Prof = Pick<UserProfile, 'training_experience' | 'injuries' | 'health_conditions' | 'age' | 'session_duration_preference' | 'recovery_capacity'>
  & Partial<Pick<UserProfile, 'height_cm' | 'weight_kg' | 'enjoyed_training' | 'concurrent_activities' | 'training_base_weeks'>>

const level = (p: Prof) => knownLevelOf(p)

/** A beginner, an unknown level, or a health condition (pregnancy is one) or a health list not read: EMOM and circuits only, RPE 7. */
function cautiousFormats(p: Prof): boolean {
  const l = level(p)
  return !l || l === 'beginner' || healthCautionApplies(p)
}

export { jumpsHeldBack, personJumpsHeldLine, enjoyedTrainingContextLine, type JumpHeld } from './jump-gates'
import { jumpsHeldBack, bmiOf } from './jump-gates'

// ---------------------------------------------------------------------------
// The stations: ladders, easiest first, read against his own pool
// ---------------------------------------------------------------------------

const LADDERS = {
  lower: ['Air Squat', 'Reverse Lunge (Bodyweight)', 'Goblet Squats', 'Step-Ups (Bodyweight)', 'Dumbbell Reverse Lunge', 'Walking Lunges'],
  push: ['Wall Push-Ups', 'Incline Push-Ups', 'Knee Push-Ups', 'Push-Ups', 'Decline Push-Ups'],
  pull: ['Seated Cable Row', 'Dumbbell Rows', 'Single-Arm Kettlebell Row', 'Inverted Row', 'Towel Row', 'Band Lat Pulldown'],
  hinge: ['Kettlebell Swings', 'Kettlebell Swing (Heavy)'],
  trunk: ['Dead Bug', 'Plank', 'Bird Dog', 'Side Plank', 'Plank Shoulder Taps'],
  engine: ['Rowing Machine', 'Cycling Intervals', 'Elliptical', 'Battle Ropes', 'Mountain Climbers', 'Jump Rope', 'Jumping Jacks',
    // The ones with no jump and no weight on the hands, for a pool that leaves out the rest (a health tick, a heavy starter).
    'Shadow Boxing', 'Lateral Step Touches'],
} as const
type Slot = keyof typeof LADDERS

/** The station for a slot: the rung for this block among the rungs his pool holds (a harder one each block, capped). */
export function stationFor(slot: Slot, pool: ReadonlySet<string>, rung: number): string | null {
  // No ladder holds a jump with a real landing (box, broad, bounds): those are the jump block's alone, behind its gates.
  const held = LADDERS[slot].filter(n => pool.has(n))
  if (held.length === 0) return null
  return held[Math.max(0, Math.min(rung, held.length - 1))]
}

function stationsFor(slots: readonly Slot[], pool: ReadonlySet<string>, rung: number): string[] {
  const out: string[] = []
  for (const s of slots) {
    const n = stationFor(s, pool, s === 'lower' || s === 'push' ? rung : 0)
    if (n && !out.includes(n)) out.push(n)
  }
  return out
}

// ---------------------------------------------------------------------------
// THE STATION GATE (P3b, the lead's review item 1; CSCS, mine). Every station passes every hard stop a lift passes, on
// generation AND every edit road. The pool (getConstrainedPool, style skipped) already holds the kit, the never-again bans,
// the injuries list, early pregnancy, skill and age; this adds what the lifting road applies on top of the pool:
//   - PREGNANT, AT ANY STAGE (a due date or not): the late-pregnancy list too (split stance, single leg, face-down
//     planks and push-ups, mountain climbers) and anything ballistic (kettlebell swings). Timed conditioning is done fast
//     and tired, which is exactly when balance and a face-down hold go first; the lifting road dates its weeks, a
//     station is held to the late list from the start (the no-due-date "assume later stage" ruling, everywhere).
//   - From 65 at any level, a beginner from 60: the impact rules (olderAdultExclusion, beginnerSafeguardExclusion).
//   - An injury the app cannot place ("Other"), or an injuries list not read: nothing ballistic and no impact.
//   - A joint flagged on the list (or laid over it by an ease-off): the catalogue's own contraindications.
// ---------------------------------------------------------------------------
export type StationBarred = 'unknown' | 'pregnant' | 'health' | 'age' | 'joint' | 'not_known'

const impact = (e: ExerciseEntry) => isBallisticMovement(e) || PREGNANCY_IMPACT.has(e.name) || (!!e.parent && PREGNANCY_IMPACT.has(e.parent))

/** Why this move may not be a station (or a jump) for this person, or null. */
export function stationBarred(name: string, p: Prof): StationBarred | null {
  const e = getExerciseEntry(name)
  if (!e) return 'unknown'
  if (isPregnant(p) && (pregnancyExclusion(e) || PREGNANCY_LATE_EXCLUDED.has(e.name) || (!!e.parent && PREGNANCY_LATE_EXCLUDED.has(e.parent)) || impact(e))) return 'pregnant'
  if (healthLeavesOut(p, e)) return 'health'
  // From 65 at any level and a beginner from 60 (the jump gate's own ages): the impact list too, not only the big jumps.
  // Timed conditioning repeats a landing for 30-40 seconds, fast and tired (skipping, jumping jacks, high knees): a coach
  // keeps an older adult's conditioning on the rower, the bike or the ropes (CSCS, P3c). Swings stay, as on the lifts.
  const age = typeof p.age === 'number' && Number.isFinite(p.age) ? p.age : null
  // A level NOT READ at 60-64 is barred too (fails safe, as the jump gates read it: not known is not "past beginner").
  const lvl = knownLevelOf(p)
  const olderForImpact = age != null && (age >= 65 || (age >= 60 && (lvl == null || lvl === 'beginner')))
  if (olderAdultExclusion(p, e) || (needsBeginnerSafeguards(p) && beginnerSafeguardExclusion(p, e)) || (olderForImpact && (PREGNANCY_IMPACT.has(e.name) || (!!e.parent && PREGNANCY_IMPACT.has(e.parent))))) return 'age'
  if (!injuriesKnown(p)) return impact(e) ? 'not_known' : null
  const { codes, unrecognised } = partitionInjuries([...(p.injuries ?? [])])
  if (unrecognised.length > 0 && impact(e)) return 'joint'
  const joints = new Set(codes.flatMap(c => INJURED_JOINTS[c] ?? []))
  if (joints.size > 0 && isContraindicatedFor(e, joints)) return 'joint'
  return null
}

/**
 * A NEVER-AGAIN BAN REACHES THE MOVE'S NEAR-COPIES AND ITS OWN MOVEMENT FAMILY (P3d, item C): banning Kettlebell Swings
 * never brings back Kettlebell Swing (Heavy) as a station. The key is the catalogue's named family (exercise-db
 * MOVEMENT_FAMILIES, "the same movement wearing different hats"), else the parent a version belongs to, else the name;
 * never the broad substitution group, so banning Push-Ups does not take every press out of a circuit.
 */
function banKey(name: string): string {
  const e = getExerciseEntry(name)
  const base = e?.parent ?? name
  return movementFamilyOverrides()[base] ?? movementFamilyOverrides()[name] ?? base
}

/** Is this move one of his never-again bans, a near-copy of one, or the same movement under another name? */
export function barredByBan(name: string, exclusions: readonly string[]): boolean {
  if (exclusions.length === 0) return false
  const key = banKey(name)
  return exclusions.some(x => x === name || banKey(x) === key)
}

/**
 * A STATION STARTS WHERE HIS LIFTS START (first-block.ts; the review of wave 1, 25 Dec 2026): a 130 kg beginner pressed off
 * the wall in his session and did incline push-ups for timed rounds in the circuit after it. Timed work is done fast and
 * tired, so a station is never a version his lifting has not reached: his push-up rung for the block, and no more.
 */
export function stationBeyondHim(name: string, p: Prof, blockIndex: number): boolean {
  const who = p as Parameters<typeof tooHardYet>[0]
  const rung = pushRung(who, blockIndex), at = (PUSH_LADDER as readonly string[]).indexOf(name)
  return tooHardYet(who, { name, parent: getExerciseEntry(name)?.parent ?? null }, blockIndex) || (rung != null && at > rung)
}

/** The pool the formats and jumps may draw from: his pool, every station gate applied. */
export function gatedPool(pool: ReadonlySet<string>, p: Prof): Set<string> {
  return new Set([...pool].filter(n => !stationBarred(n, p)))
}

// ---------------------------------------------------------------------------
// The formats
// ---------------------------------------------------------------------------

export interface FormatCtx {
  weekInBlock: number
  blockIndex: number
  isDeload: boolean
  isCalibrationWeek?: boolean
}

const wk = (c: FormatCtx) => Math.max(1, Math.min(3, c.weekInBlock))

/** Which HIIT format this block: EMOM for the cautious; novice EMOM and AMRAP; intermediate and up EMOM, AMRAP, Tabata. */
export function hiitKindFor(p: Prof, blockIndex: number): 'emom' | 'amrap' | 'tabata' {
  if (cautiousFormats(p)) return 'emom'
  const l = level(p)
  const turn = l === 'novice' ? (['emom', 'amrap'] as const) : (['emom', 'amrap', 'tabata'] as const)
  return turn[Math.max(0, blockIndex) % turn.length]
}

export function rpeFor(type: 'hiit' | 'circuits' | 'classes', p: Prof, c: FormatCtx): number {
  if (c.isDeload) return 6
  if (cautiousFormats(p) || c.isCalibrationWeek) return 7
  return type === 'hiit' ? 8 : 7
}

/** Circuit density by week of the block (and the deload). */
function circuitDensity(c: FormatCtx): { rounds: number; work: number; rest: number } {
  if (c.isDeload) return { rounds: 2, work: 30, rest: 30 }
  return [{ rounds: 2, work: 30, rest: 30 }, { rounds: 3, work: 35, rest: 25 }, { rounds: 3, work: 40, rest: 20 }][wk(c) - 1]
}

/**
 * ONE FORMAT, fitted to the minutes it has (`minutes`; null for a session of its own, which takes its natural length).
 * A circuit sheds a station (to three), then a round, to fit; EMOM, AMRAP and Tabata take fewer minutes or blocks. Null when his
 * pool holds too few stations to make one (fewer than two).
 */
/** The station rung: where his level starts on the ladder, one rung harder each block after the first (a beginner's first
 *  two blocks stay on the first rung). The variation is the progression across blocks. */
export function rungFor(p: Prof, blockIndex: number): number {
  const start = { beginner: 0, novice: 1, intermediate: 2, advanced: 3 }[level(p) ?? 'beginner']
  return start + Math.max(0, blockIndex - (level(p) === 'beginner' || !level(p) ? 1 : 0))
}

export function buildFormat(type: 'hiit' | 'circuits' | 'classes', p: Prof, pool: ReadonlySet<string>, c: FormatCtx, minutes: number | null): TrainingFormat | null {
  const rung = rungFor(p, c.blockIndex)
  if (type === 'hiit') {
    const kind = hiitKindFor(p, c.blockIndex)
    if (kind === 'emom') {
      const natural = c.isDeload ? 8 : [10, 12, 14][wk(c) - 1]
      const m = Math.max(6, Math.min(natural, minutes ?? natural))
      const stations = stationsFor(['hinge', 'lower', 'push', 'engine'], pool, rung).slice(0, 3)
      if (stations.length < 2) return null
      return { type, kind, stations, minutes: m, rounds: m, workSeconds: 60, restSeconds: 0, reps: level(p) === 'beginner' || !level(p) ? 8 : 10 }
    }
    if (kind === 'amrap') {
      const natural = c.isDeload ? 6 : [8, 10, 12][wk(c) - 1]
      const m = Math.max(6, Math.min(natural, minutes ?? natural))
      const stations = stationsFor(['lower', 'push', 'pull', 'trunk'], pool, rung)
      if (stations.length < 2) return null
      return { type, kind, stations, minutes: m, rounds: 1, workSeconds: m * 60, restSeconds: 0, reps: 10 }
    }
    const natural = c.isDeload ? 1 : [2, 3, 3][wk(c) - 1]
    const fit = minutes == null ? natural : Math.max(1, Math.min(natural, Math.floor((minutes + 1) / 5)))
    const stations = stationsFor(['engine', 'lower', 'push'], pool, rung).slice(0, !c.isDeload && wk(c) === 3 ? 3 : 2)
    if (stations.length < 2) return null
    return { type, kind, stations, minutes: fit * 4 + (fit - 1), rounds: fit * 8, workSeconds: 20, restSeconds: 10, blocks: fit }
  }
  // circuits, and classes as a class-style circuit (no day of its own)
  const d = circuitDensity(c)
  let count = level(p) === 'beginner' || !level(p) ? 4 : level(p) === 'advanced' ? 6 : 5
  let stations = stationsFor(['lower', 'push', 'pull', 'trunk', 'engine', 'hinge'], pool, rung)
  let rounds = d.rounds
  const mins = () => rounds * Math.min(count, stations.length) + (rounds - 1)
  if (minutes != null) {
    // Two rounds of fewer stations before one round of many: a circuit is a circuit because it comes round again.
    while (mins() > minutes && count > 3) count--
    while (mins() > minutes && rounds > 1) rounds--
  }
  stations = stations.slice(0, count)
  if (stations.length < 2) return null
  return { type, kind: 'circuit', stations, minutes: mins(), rounds: rounds * stations.length, workSeconds: d.work, restSeconds: d.rest }
}

/** The class-style session's own day (a planned session of its own minutes). */
export function classFormat(p: Prof, pool: ReadonlySet<string>, c: FormatCtx): TrainingFormat | null {
  const total = p.session_duration_preference === '20-30' ? 20 : p.session_duration_preference === '30-45' ? 30 : 40
  const warm = total <= 20 ? 4 : 6, cool = total <= 20 ? 2 : 4
  const d = circuitDensity(c)
  const rounds = c.isDeload ? 2 : 3
  const blocks = Math.max(1, Math.floor((total - warm - cool + 1) / (4 * rounds + 1)))
  const rung = rungFor(p, c.blockIndex)
  const first = stationsFor(['lower', 'push', 'pull', 'trunk'], pool, rung)
  const second = stationsFor(['hinge', 'push', 'pull', 'engine'], pool, rung + 1)
  const stations = [...first, ...second.filter(s => !first.includes(s))].slice(0, blocks >= 2 ? 8 : 4)
  if (first.length < 3) return null
  return { type: 'classes', kind: 'class', stations, minutes: total, rounds: blocks * 4 * rounds, workSeconds: d.work, restSeconds: d.rest, blocks }
}

function reasonFor(type: 'hiit' | 'circuits' | 'classes', asCircuit: boolean): string {
  return type === 'classes' ? (asCircuit ? W.reason.classStyleCircuit : W.reason.classes) : W.reason[type]
}

function asConditioning(base: RecommendedCardio | null, f: TrainingFormat, rpe: number): RecommendedCardio {
  // What it took the place of rides with it, so an edit that rules its stations out can put it back.
  const was = base ? { activity: base.activity, duration: base.duration, targetRpe: base.targetRpe, reason: base.reason } : null
  const shell: RecommendedCardio = base ?? { activity: '', duration: f.minutes, targetRpe: 0, timing: 'independent_session', reason: '' }
  return { ...shell, activity: formatActivity(f), duration: f.minutes, targetRpe: rpe, reason: `${reasonFor(f.type, true)} ${formatHow(f)}`, format: { ...f, was } }
}

// ---------------------------------------------------------------------------
// The pass
// ---------------------------------------------------------------------------

export interface WorkoutTypesCtx extends FormatCtx {
  /** Every exercise name his plan may hold (the constrained pool, style stage skipped). */
  pool: ReadonlySet<string>
  /** The day a class-style session takes this plan (classDayFrom over the lifting days), or null. */
  classDay?: string | null
  activities?: UserProfile['concurrent_activities']
}

/** A conditioning block shorter than this keeps its own prescription: a format needs room for two rounds of stations. */
const MIN_FORMAT_MINUTES = 6
const isLiftDay = (d: WorkoutDay) => d.exercises.length > 0
const realConditioning = (d: WorkoutDay) => !!d.recommendedCardio && !d.recommendedCardio.is_filler
  && (d.recommendedCardio.timing === 'post_session' || d.recommendedCardio.timing === 'independent_session')
const workSets = (d: WorkoutDay) => d.exercises.reduce((n, e) => n + (e.tier === 'tier_0_primer' ? 0 : e.sets ?? 0), 0)

/** The week with his picked training in it. Pure: new day objects where it changed one. */
export function withWorkoutTypes(days: WorkoutDay[], profile: Prof & Pick<UserProfile, 'concurrent_activities'>, rawCtx: WorkoutTypesCtx): WorkoutDay[] {
  const picks = enjoyedTrainingOf(profile)
  if (picks.length === 0) return days
  // Every station and jump from the GATED pool (the hard stops above), never the raw one.
  const ctx: WorkoutTypesCtx = { ...rawCtx, pool: new Set([...gatedPool(rawCtx.pool, profile)].filter(n => !stationBeyondHim(n, profile, rawCtx.blockIndex))) }
  let out = days.map(d => d)

  // 1. CLASSES: a class-style session on its own day (the day liftingDaysFor took out of lifting).
  const classDay = picks.includes('classes') ? ctx.classDay ?? null : null
  if (classDay) {
    const f = classFormat(profile, ctx.pool, ctx)
    if (f) {
      const planned: PlannedActivity = { activity: W.classDayFocus, duration: f.minutes, targetRpe: rpeFor('classes', profile, ctx), rounds: formatRounds(f), reason: `${W.reason.classes} ${W.stations(f.stations)} ${formatHow(f)}`, format: { ...f, was: null } }
      out = out.filter(d => isLiftDay(d) || dayIndex(d.day) !== dayIndex(classDay))
      out.push({ day: classDay, focus: W.classDayFocus, exercises: [], is_scheduled: true, plannedActivity: planned } as WorkoutDay)
      out.sort((a, b) => dayIndex(a.day) - dayIndex(b.day))
    }
  }

  // 2. JUMP TRAINING on heavy-leg days, before the formats, so the day's optional filler can still pay for it.
  if (picks.includes('jumps') && !jumpsHeldBack(profile, ctx)) out = withJumpBlocks(out, profile, ctx)

  // 3. HIIT AND CIRCUITS (and classes as a class-style circuit when no day was taken): the week's conditioning.
  const sportHeavy = hardSportDays(ctx.activities ?? profile.concurrent_activities).size >= 2
  const formatTypes = (['hiit', 'circuits', 'classes'] as const).filter(t => picks.includes(t) && (t !== 'classes' || !classDay))
  if (formatTypes.length > 0) {
    // ROTATED BY THE WEEK OF THE BLOCK: with fewer conditioning blocks than formats picked, each pick still comes round in
    // every block (each appearance priced at its week of the block, so its own progression holds).
    let k = Math.max(0, ctx.weekInBlock - 1)
    const placed = new Set<string>()
    out = out.map(d => {
      if (!isLiftDay(d) || !realConditioning(d) || d.recommendedCardio!.duration < MIN_FORMAT_MINUTES) return d
      const type = formatTypes[k % formatTypes.length]
      const f = buildFormat(type, profile, ctx.pool, ctx, d.recommendedCardio!.duration)
      if (!f) return d
      k++
      placed.add(type)
      return { ...d, recommendedCardio: asConditioning(d.recommendedCardio!, f, rpeFor(type, profile, ctx)) }
    })
    // A week with no conditioning to shape: one session of its own (never added to the lifting time), ON A HEAVY-LEG DAY
    // where the week has one (CSCS, mine: hard work kept together, so it adds no hard day and the easy days stay easy;
    // the hard-day budget would ease it anywhere else), else the lifting day with the least lifting.
    const lifts = out.filter(isLiftDay)
    if (placed.size === 0 && lifts.length > 0) {
      const own = (preferHeavy: boolean) => {
        const pool = lifts.filter(d => !realConditioning(d) && (!preferHeavy || isHeavyLegDay(d, ctx.isDeload)))
        return [...pool].sort((a, b) => workSets(a) - workSets(b))[0]
      }
      const host = own(true) ?? own(false)
      const type = formatTypes[k % formatTypes.length]
      const f = host ? buildFormat(type, profile, ctx.pool, ctx, null) : null
      if (host && f) {
        const minutes = profile.session_duration_preference === '20-30' ? Math.min(f.minutes, 10) : f.minutes
        const fitted = buildFormat(type, profile, ctx.pool, ctx, minutes) ?? f
        out = out.map(d => d === host ? { ...d, recommendedCardio: asConditioning(null, fitted, rpeFor(type, profile, ctx)) } : d)
      }
    }
    // Hard HIIT he picked survives the week's budget at least once where the week allows: if every HIIT block would be
    // eased, one more goes on a heavy-leg day (hard work together: it adds no hard day), as a session of its own.
    // NOT WITH TWO OR MORE HARD SPORT DAYS (the lead's review item 5; the rulebook's Decision 8, hard-days.ts): his sport is
    // the week's hard conditioning, so every format he enjoys comes at an easy pace, never a hard HIIT on top.
    if (formatTypes.includes('hiit') && !ctx.isDeload && !sportHeavy && !easyCardioOnly(profile)) {
      const trial = withinHardDayBudget(out, ctx.activities ?? profile.concurrent_activities, ctx.isDeload)
      const hardHiit = trial.some(d => d.recommendedCardio?.format?.type === 'hiit' && !d.recommendedCardio.format.eased)
      const host = out.find(d => isLiftDay(d) && isHeavyLegDay(d, false) && !realConditioning(d))
      const f = buildFormat('hiit', profile, ctx.pool, ctx, profile.session_duration_preference === '20-30' ? 10 : null)
      if (!hardHiit && host && f) {
        out = out.map(d => d === host ? { ...d, recommendedCardio: asConditioning(null, f, rpeFor('hiit', profile, ctx)) } : d)
      }
    }
  }

  // TWO OR MORE HARD SPORT DAYS (the lead's review item 5; the rulebook's Decision 8, hard-days.ts): his sport is the week's
  // hard conditioning, so every format he enjoys comes at an easy pace, the class day included (P3d: a class day alone,
  // in a deload, had escaped this when it sat inside the HIIT-and-circuits step).
  // ...AND WITH A HEALTH TICK BEFORE A BASE (easyCardioOnly, 25 Dec 2026): the same stations, easy, until weeks are logged.
  if (sportHeavy || easyCardioOnly(profile)) {
    out = out.map(d => {
      if (d.recommendedCardio?.format && !d.recommendedCardio.format.eased) return { ...d, recommendedCardio: easedConditioning(d.recommendedCardio, sportHeavy ? 'week' : 'base') }
      if (d.plannedActivity?.format && !d.plannedActivity.format.eased) return { ...d, plannedActivity: easedPlanned(d.plannedActivity, sportHeavy ? 'week' : 'base') }
      return d
    })
  }
  return out
}

// ---------------------------------------------------------------------------
// Jump training
// ---------------------------------------------------------------------------

const JUMP_SET_REPS = 5
const JUMP_REST = '45s'

/** Contacts a session by level and week (NSCA's counts, scaled down for a block that precedes heavy lifting). */
export function jumpContacts(p: Prof, c: FormatCtx): number {
  const l = level(p)
  const row = l === 'advanced' ? [24, 30, 36, 15] : [20, 25, 30, 12]
  return c.isDeload ? row[3] : row[wk(c) - 1]
}

/** The only moves a jump block may hold (box jumps land on the box; broad jumps on the floor). Skater Bounds is NOT one
 *  (P3b): the catalogue has it as timed conditioning, so a 5-rep set of it drew as an interval row. */
export const JUMP_MOVES: readonly string[] = ['Box Jumps', 'Broad Jumps']

/** The jump for this block: box jumps first, then broad jumps. A body-mass index of 30 or more stays on the box. Only
 *  moves his GATED pool holds (his own pool: a novice's never holds them; jumpsHeldBack says so first). */
export function jumpMoveFor(p: Prof, pool: ReadonlySet<string>, blockIndex: number): string | null {
  const bmi = bmiOf(p)
  const ladder = bmi != null && bmi >= 30 ? ['Box Jumps'] : JUMP_MOVES
  // Box jumps need a box; broad jumps need only floor. Fall back to whatever rung his pool holds.
  const held = ladder.filter(n => pool.has(n) && !stationBarred(n, p))
  if (held.length === 0) return null
  return held[Math.min(Math.max(0, blockIndex), held.length - 1)]
}

/** At most two jump days a week (one on low recovery, a hard sport counted in). */
const JUMP_DAYS_A_WEEK = 2

/** Heavy-leg days in calendar order: the candidates for a jump block (never two days running; see withJumpBlocks). */
function jumpCandidates(days: WorkoutDay[]): WorkoutDay[] {
  return [...days].filter(d => isLiftDay(d) && isHeavyLegDay(d, false)).sort((a, b) => dayIndex(a.day) - dayIndex(b.day))
}

function shrinkFiller(day: WorkoutDay, seconds: number): WorkoutDay {
  let left = seconds
  let d = day
  for (const key of ['mobilityFiller', 'recommendedCardio'] as const) {
    const f = d[key]
    if (left <= 0 || !f || f.timing !== 'post_session' || (key === 'recommendedCardio' && !f.is_filler)) continue
    const take = Math.min(f.duration, Math.ceil(left / 60))
    left -= take * 60
    const minutes = f.duration - take
    d = { ...d, [key]: minutes >= 5 ? { ...f, duration: minutes } : undefined }
  }
  return d
}

/** One day with its jump block, inside the day's own time: the optional filler pays first, then the block shrinks to two
 *  sets; a day it still does not fit is left as it was. It replaces nothing. */
export function withJumpBlock(day: WorkoutDay, move: string, contacts: number, capSeconds = 0): WorkoutDay {
  const before = estimateDaySeconds(day)
  // Inside the session he asked for: no longer than the day was, or (a day with room) no longer than his session cap.
  const limit = Math.max(before + 60, capSeconds)
  // After the day's warm-up drills (activation, then jumps, then strength: the NSCA order), before its first lift.
  const at = day.exercises.findIndex(e => e.tier !== 'tier_0_primer' && getExerciseEntry(e.name)?.mechanics_tier !== 'primer')
  for (let sets = Math.ceil(contacts / JUMP_SET_REPS); sets >= 2; sets--) {
    const block = { name: move, sets, reps: String(JUMP_SET_REPS), rest: JUMP_REST, substitution: '', tier: 'tier_0_primer' as const, selection_note: W.jumpNote(sets * JUMP_SET_REPS), jump_block: true }
    const exercises = [...day.exercises]
    exercises.splice(at < 0 ? exercises.length : at, 0, block)
    let next: WorkoutDay = { ...day, exercises }
    const over = estimateDaySeconds(next) - before
    if (over > 0) next = shrinkFiller(next, over)
    if (estimateDaySeconds(next) <= limit) return next
  }
  return day
}

function withJumpBlocks(days: WorkoutDay[], p: Prof, ctx: WorkoutTypesCtx): WorkoutDay[] {
  const move = jumpMoveFor(p, ctx.pool, ctx.blockIndex)
  if (!move) return days
  const contacts = jumpContacts(p, ctx)
  // Recovery as the plan reads it (a sport counted in: the lead's review item 6), never the raw answer.
  const max = effectiveRecoveryCapacity({ recovery_capacity: p.recovery_capacity, concurrent_activities: p.concurrent_activities ?? [] }) === 'low' ? 1 : JUMP_DAYS_A_WEEK
  const done = new Map<WorkoutDay, WorkoutDay>()
  for (const d of jumpCandidates(days)) {
    if (done.size >= max) break
    const i = dayIndex(d.day)
    // Never two jump days running (48 hours between plyometric sessions; the week read round).
    if ([...done.keys()].some(o => { const gap = Math.abs(dayIndex(o.day) - i); return gap === 1 || gap === 6 })) continue
    const withBlock = withJumpBlock(d, move, contacts, getSessionMaximumSeconds(p.session_duration_preference as SessionDuration))
    if (withBlock !== d) done.set(d, withBlock)
  }
  return days.map(d => done.get(d) ?? d)
}

// ---------------------------------------------------------------------------
// EVERY EDIT ROAD (P3b, the lead's review items 2 and 3). Generation gates the stations and the jumps; an edit made
// afterwards (an injury added or eased off, pregnancy ticked, a never-again ban, a kit change, a rebuild that keeps his
// lifts) could leave a barred station or jump block in the stored plan, and today's card drew whatever was stored. One
// settle, run at the end of every road, and the same settle without a pool on today's card.
// ---------------------------------------------------------------------------
export interface SettleTypesCtx {
  blockIndex: number
  isCalibrationWeek?: boolean
  isDeload?: boolean
  /** His pool as the road reads it (kit, bans, injuries); absent on today's card, where only the person's own gates run. */
  pool?: ReadonlySet<string> | null
  /** A road's own never-again list; the standing one (standing-exclusions.ts) is always joined in, pool or not (P3d B). */
  exclusions?: readonly string[]
}

/** The ladder a station came from, if any. */
function ladderOf(name: string): readonly string[] | null {
  for (const l of Object.values(LADDERS)) if ((l as readonly string[]).includes(name)) return l
  return null
}

/** A format with every station that now fails a gate replaced from its own ladder (the easier rung first), else dropped;
 *  null when fewer than two stations are left. The same object when every station passes. */
function settledFormat(f: TrainingFormat, ok: (name: string) => boolean): TrainingFormat | null {
  if (f.stations.every(ok)) return f
  const out: string[] = []
  for (const st of f.stations) {
    if (ok(st)) { if (!out.includes(st)) out.push(st); continue }
    const ladder = ladderOf(st)
    if (!ladder) continue
    const at = ladder.indexOf(st)
    // Nearest rung, easier first: a station ruled out is never swapped for a harder one when an easier one fits.
    const order = [...ladder.slice(0, at).reverse(), ...ladder.slice(at + 1)]
    const next = order.find(n => ok(n) && !f.stations.includes(n) && !out.includes(n))
    if (next) out.push(next)
  }
  if (out.length < 2) return null
  if (f.kind === 'circuit' || f.kind === 'class') {
    const per = Math.max(1, Math.round(f.rounds / Math.max(1, f.kind === 'class' ? (f.blocks ?? 1) * 4 : f.stations.length)))
    if (f.kind === 'class') return { ...f, stations: out }
    return { ...f, stations: out, rounds: per * out.length, minutes: f.eased ? f.minutes : per * out.length + (per - 1) }
  }
  return { ...f, stations: out }
}

/**
 * THE WEEK'S DAYS WITH EVERY FORMAT AND JUMP BLOCK PUT INSIDE THE PERSON'S HARD STOPS AS THEY ARE NOW. A jump block goes
 * when jumps are held back for him (pregnancy, age, a flagged joint, level, a testing week...), when it holds a move that
 * is not a jump, or one his pool or the station gate rules out. A format's ruled-out station is replaced from its own
 * ladder, else dropped; a format left with fewer than two goes back to the conditioning it replaced (a session of its own
 * goes; a class day becomes easy cardio). `mayChange` leaves a day it refuses (trained, in progress) exactly as it is.
 * Pure; the same array when nothing changed.
 */
export function settleFormatsAndJumps(days: WorkoutDay[], profile: Prof, ctx: SettleTypesCtx, mayChange: (dayName: string) => boolean = () => true): WorkoutDay[] {
  const pool = ctx.pool ?? null
  // HIS NEVER-AGAIN BANS ON EVERY ROAD, pool or not (P3d items B and C): read here from the one source every road shares,
  // near-copies and the same movement included, so no replacement rung and no stored station can be a banned move.
  const bans = withStandingExclusions(ctx.exclusions ?? [])
  const ok = (n: string) => (!pool || pool.has(n)) && !stationBarred(n, profile) && !barredByBan(n, bans)
  const jumpsHeld = jumpsHeldBack(profile, { blockIndex: ctx.blockIndex, isCalibrationWeek: ctx.isCalibrationWeek }) != null
  let changed = false
  const out = days.map(d => {
    if (!mayChange(d.day)) return d
    let next = d
    if (d.exercises.some(e => e.jump_block && (jumpsHeld || !JUMP_MOVES.includes(e.name) || !ok(e.name)))) {
      next = { ...next, exercises: next.exercises.filter(e => !(e.jump_block && (jumpsHeld || !JUMP_MOVES.includes(e.name) || !ok(e.name)))) }
    }
    const rc = next.recommendedCardio
    if (rc?.format) {
      const f = settledFormat(rc.format, ok)
      if (f !== rc.format) {
        if (f) next = { ...next, recommendedCardio: { ...rc, activity: formatActivity(f), duration: f.minutes, format: f } }
        else if (rc.format.was) next = { ...next, recommendedCardio: { ...rc, ...rc.format.was, format: undefined } }
        // NO RECORD (a plan stored before `was` existed, P3d item I) is not "a session of its own": the block stays, as
        // easy cardio at its own minutes, never deleted. Only a recorded null (nothing before it) is taken away.
        else if (rc.format.was === undefined) next = { ...next, recommendedCardio: { ...rc, activity: 'Steady cardio', targetRpe: 4, reason: W.formatReverted(rc.duration), format: undefined } }
        else { next = { ...next }; delete next.recommendedCardio }
      }
    }
    const pa = next.plannedActivity
    if (pa?.format) {
      const f = settledFormat(pa.format, ok)
      if (f !== pa.format) {
        next = f
          ? { ...next, plannedActivity: { ...pa, rounds: formatRounds(f), reason: (pa.reason ?? '').replace(W.stations(pa.format.stations), W.stations(f.stations)), format: f } }
          : { ...next, plannedActivity: { activity: 'Steady cardio', duration: pa.duration, targetRpe: 4, reason: W.classReverted(pa.duration) } }
      }
    }
    if (next !== d) changed = true
    return next
  })
  return changed ? out : days
}

/** TODAY'S CARD (the lead's review item 3, mirroring the calibration ramp's stand-down): the day as it will be drawn, with
 *  whatever the person's hard stops now rule out stood down, whatever is stored. Only the person's own gates (no pool). */
export function withTypesStoodDown(day: WorkoutDay | undefined, profile: Prof | null | undefined, ctx: SettleTypesCtx): WorkoutDay | undefined {
  if (!day) return day
  const holdsTypes = day.exercises.some(e => e.jump_block) || !!day.recommendedCardio?.format || !!day.plannedActivity?.format
  if (!holdsTypes) return day
  // No profile in hand is NOT KNOWN: a jump block stands down (formats keep their stations; nothing to judge them by).
  if (!profile) return { ...day, exercises: day.exercises.filter(e => !e.jump_block) }
  return settleFormatsAndJumps([day], profile, { ...ctx, pool: null })[0]
}

/** The stand-down's facts for a day in this plan week (its block, testing week, deload). */
export function typesCtxOf(week: { block_number?: number | null; isCalibrationWeek?: boolean; is_deload?: boolean } | null | undefined): SettleTypesCtx {
  return { blockIndex: Math.max(0, (week?.block_number ?? 1) - 1), isCalibrationWeek: week?.isCalibrationWeek === true, isDeload: week?.is_deload === true }
}
