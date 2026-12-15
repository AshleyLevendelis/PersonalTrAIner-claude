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
import { hasHealthCondition } from './health-conditions'
import { injuriesKnown } from './injuries-known'
import { partitionInjuries } from './onboarding-slots'
import { knownTrainingLevel } from './training-level'
import { getExerciseEntry, INJURED_JOINTS } from './exercise-db'
import { estimateDaySeconds, getSessionMaximumSeconds } from './session-duration'
import { isHeavyLegDay, withinHardDayBudget, dayIndex } from './hard-days'
import { formatHow, formatActivity, formatRounds } from './training-format'

export { WORKOUT_TYPES, enjoyedTrainingOf, isWorkoutType, classDayFrom, CLASS_DAY_LIFT_FLOOR, type WorkoutType } from './enjoyed-training'
import { enjoyedTrainingOf } from './enjoyed-training'

// ---------------------------------------------------------------------------
// Who is cautious, and the jump gates
// ---------------------------------------------------------------------------

type Prof = Pick<UserProfile, 'training_experience' | 'injuries' | 'health_conditions' | 'age' | 'session_duration_preference' | 'recovery_capacity'>
  & Partial<Pick<UserProfile, 'height_cm' | 'weight_kg' | 'enjoyed_training'>>

const level = (p: Prof) => knownTrainingLevel(p.training_experience)

/** A beginner, an unknown level, or a health condition (pregnancy is one): EMOM and circuits only, RPE 7. */
export function cautiousFormats(p: Prof): boolean {
  const l = level(p)
  return !l || l === 'beginner' || hasHealthCondition(p)
}

const JUMP_JOINTS = new Set(['knee', 'ankle', 'hip', 'lower_back', 'lower_back_axial'])

function bmiOf(p: Prof): number | null {
  const h = Number(p.height_cm), w = Number(p.weight_kg)
  return h > 0 && w > 0 ? w / Math.pow(h / 100, 2) : null
}

export type JumpHeld = 'first_block' | 'testing_week' | 'age' | 'pregnant' | 'joint' | 'health' | 'not_known' | 'body_mass' | 'short_session'

/**
 * WHY JUMP TRAINING IS HELD BACK, or null when it may go in (CSCS, mine; the hard list in the plan). Every gate fails
 * safe: a level, an age or an injuries list the app could not read holds it back.
 */
export function jumpsHeldBack(p: Prof, ctx: { blockIndex: number; isCalibrationWeek?: boolean }): JumpHeld | null {
  if (!injuriesKnown(p) || !level(p)) return 'not_known'
  if (hasHealthCondition(p)) return (p.health_conditions ?? []).includes('pregnancy') ? 'pregnant' : 'health'
  const age = typeof p.age === 'number' && Number.isFinite(p.age) && p.age > 0 ? p.age : null
  if (age == null) return 'not_known'
  if (age >= 65 || (age >= 60 && level(p) === 'beginner')) return 'age'
  const { codes, unrecognised } = partitionInjuries([...(p.injuries ?? [])])
  if (unrecognised.length > 0) return 'joint'
  if (codes.some(c => (INJURED_JOINTS[c] ?? []).some(j => JUMP_JOINTS.has(j)))) return 'joint'
  const bmi = bmiOf(p)
  if (bmi != null && bmi >= 35) return 'body_mass'
  if (p.session_duration_preference === '20-30') return 'short_session'
  if (ctx.isCalibrationWeek) return 'testing_week'
  if (level(p) === 'beginner' && ctx.blockIndex === 0) return 'first_block'
  return null
}

// ---------------------------------------------------------------------------
// The stations: ladders, easiest first, read against his own pool
// ---------------------------------------------------------------------------

const LADDERS = {
  lower: ['Air Squat', 'Reverse Lunge (Bodyweight)', 'Goblet Squats', 'Step-Ups (Bodyweight)', 'Dumbbell Reverse Lunge', 'Walking Lunges'],
  push: ['Knee Push-Ups', 'Incline Push-Ups', 'Push-Ups', 'Decline Push-Ups'],
  pull: ['Seated Cable Row', 'Dumbbell Rows', 'Single-Arm Kettlebell Row', 'Inverted Row', 'Towel Row', 'Band Lat Pulldown'],
  hinge: ['Kettlebell Swings', 'Kettlebell Swing (Heavy)'],
  trunk: ['Dead Bug', 'Plank', 'Bird Dog', 'Side Plank', 'Plank Shoulder Taps'],
  engine: ['Rowing Machine', 'Cycling Intervals', 'Elliptical', 'Battle Ropes', 'Mountain Climbers', 'Jump Rope', 'Jumping Jacks'],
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

function asConditioning(base: RecommendedCardio, f: TrainingFormat, rpe: number): RecommendedCardio {
  return { ...base, activity: formatActivity(f), duration: f.minutes, targetRpe: rpe, reason: `${reasonFor(f.type, true)} ${formatHow(f)}`, format: f }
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
export function withWorkoutTypes(days: WorkoutDay[], profile: Prof & Pick<UserProfile, 'concurrent_activities'>, ctx: WorkoutTypesCtx): WorkoutDay[] {
  const picks = enjoyedTrainingOf(profile)
  if (picks.length === 0) return days
  let out = days.map(d => d)

  // 1. CLASSES: a class-style session on its own day (the day liftingDaysFor took out of lifting).
  const classDay = picks.includes('classes') ? ctx.classDay ?? null : null
  if (classDay) {
    const f = classFormat(profile, ctx.pool, ctx)
    if (f) {
      const planned: PlannedActivity = { activity: W.classDayFocus, duration: f.minutes, targetRpe: rpeFor('classes', profile, ctx), rounds: formatRounds(f), reason: `${W.reason.classes} ${W.stations(f.stations)} ${formatHow(f)}`, format: f }
      out = out.filter(d => isLiftDay(d) || dayIndex(d.day) !== dayIndex(classDay))
      out.push({ day: classDay, focus: W.classDayFocus, exercises: [], is_scheduled: true, plannedActivity: planned } as WorkoutDay)
      out.sort((a, b) => dayIndex(a.day) - dayIndex(b.day))
    }
  }

  // 2. JUMP TRAINING on heavy-leg days, before the formats, so the day's optional filler can still pay for it.
  if (picks.includes('jumps') && !jumpsHeldBack(profile, ctx)) out = withJumpBlocks(out, profile, ctx)

  // 3. HIIT AND CIRCUITS (and classes as a class-style circuit when no day was taken): the week's conditioning.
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
    // A week with no conditioning to shape: one session of its own (never added to the lifting time).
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
        const base: RecommendedCardio = { activity: '', duration: fitted.minutes, targetRpe: 0, timing: 'independent_session', reason: '' }
        out = out.map(d => d === host ? { ...d, recommendedCardio: asConditioning(base, fitted, rpeFor(type, profile, ctx)) } : d)
      }
    }
    // Hard HIIT he picked survives the week's budget at least once where the week allows: if every HIIT block would be
    // eased, one more goes on a heavy-leg day (hard work together: it adds no hard day), as a session of its own.
    if (formatTypes.includes('hiit') && !ctx.isDeload) {
      const trial = withinHardDayBudget(out, ctx.activities ?? profile.concurrent_activities, ctx.isDeload)
      const hardHiit = trial.some(d => d.recommendedCardio?.format?.type === 'hiit' && !d.recommendedCardio.format.eased)
      const host = out.find(d => isLiftDay(d) && isHeavyLegDay(d, false) && !realConditioning(d))
      const f = buildFormat('hiit', profile, ctx.pool, ctx, profile.session_duration_preference === '20-30' ? 10 : null)
      if (!hardHiit && host && f) {
        const base: RecommendedCardio = { activity: '', duration: f.minutes, targetRpe: 0, timing: 'independent_session', reason: '' }
        out = out.map(d => d === host ? { ...d, recommendedCardio: asConditioning(base, f, rpeFor('hiit', profile, ctx)) } : d)
      }
    }
  }

  return out
}

// ---------------------------------------------------------------------------
// Jump training
// ---------------------------------------------------------------------------

export const JUMP_SET_REPS = 5
const JUMP_REST = '45s'

/** Contacts a session by level and week (NSCA's counts, scaled down for a block that precedes heavy lifting). */
export function jumpContacts(p: Prof, c: FormatCtx): number {
  const l = level(p)
  const row = l === 'beginner' ? [15, 18, 20, 8] : l === 'advanced' ? [24, 30, 36, 15] : [20, 25, 30, 12]
  return c.isDeload ? row[3] : row[wk(c) - 1]
}

/** The jump for this block: box jumps first (the landing is on the box), then broad jumps, then (advanced) bounds. A
 *  body-mass index of 30 or more stays on the box. Only moves his pool holds. */
export function jumpMoveFor(p: Prof, pool: ReadonlySet<string>, blockIndex: number): string | null {
  const l = level(p)
  const bmi = bmiOf(p)
  const ladder = bmi != null && bmi >= 30 ? ['Box Jumps'] : l === 'beginner' ? ['Box Jumps'] : l === 'advanced' ? ['Box Jumps', 'Broad Jumps', 'Skater Bounds'] : ['Box Jumps', 'Broad Jumps']
  const held = ladder.filter(n => pool.has(n))
  // Box jumps need a box; broad jumps need only floor. Fall back to whatever rung his pool holds.
  if (held.length === 0) return null
  const turn = Math.max(0, blockIndex - (l === 'beginner' ? 1 : 0))
  return held[Math.min(turn, held.length - 1)]
}

/** At most two jump days a week (one on low recovery). */
export const JUMP_DAYS_A_WEEK = 2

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
  const max = p.recovery_capacity === 'low' ? 1 : JUMP_DAYS_A_WEEK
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

/** Why jump training is held back for this PERSON, whatever the week (Profile's line): not the first block or the
 *  testing week, which pass on their own. */
export function personJumpsHeldLine(p: Prof): string | null {
  if (!enjoyedTrainingOf(p).includes('jumps')) return null
  const held = jumpsHeldBack(p, { blockIndex: 99 })
  return held ? W.jumpsHeld[held] : null
}

/** The coach's line for the turn: his picks and, where it applies, why jump training is held back. Empty when none. */
export function enjoyedTrainingContextLine(p: Prof): string {
  const picks = enjoyedTrainingOf(p)
  if (picks.length === 0) return ''
  const held = personJumpsHeldLine(p)
  return `Training they enjoy (built into their plan; change with propose_enjoyed_training): ${picks.join(', ')}.${held ? ` Jump training is held back: ${held}` : ''}`
}

/** Why the plan holds no jump block for a person who picked jumps (the coach's facts), or null. */
export function jumpsHeldLine(p: Prof, ctx: { blockIndex: number; isCalibrationWeek?: boolean }): string | null {
  if (!enjoyedTrainingOf(p).includes('jumps')) return null
  const held = jumpsHeldBack(p, ctx)
  return held ? W.jumpsHeld[held] : null
}
