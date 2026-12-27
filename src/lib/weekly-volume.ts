import { getExerciseEntry, muscleGroupsOf, type ExerciseEntry, type MuscleGroup } from './exercise-db'
import { effectiveRecoveryCapacity } from './concurrent-activity'
import type { MesocycleWeek, UserProfile, WorkoutDay } from './types'

// ---------------------------------------------------------------------------
// HOW MANY HARD SETS EACH MUSCLE GETS IN A WEEK, COUNTED ONE WAY (wave 2, 26 Dec 2026; docs/plans/weekly-volume-owner.md).
//
// The lead's CSCS rulings, from the coaching rulebook's T2: the first muscle an exercise trains counts a set, every other
// one half a set; warm-up drills, cardio and conditioning rounds count nothing. The generator's owner of the week
// (block-volume.ts), the scorer, the gates and the remove card all read this one ledger and this one band.
// ---------------------------------------------------------------------------

/** The muscles the week is held to. Arms, calves and trunk are measured, never enforced: arms are fed at half by every press and pull. */
export const BIG_MUSCLES = ['chest', 'back', 'quads', 'hamstrings', 'glutes', 'shoulders'] as const
export type BigMuscle = (typeof BIG_MUSCLES)[number]
export type MuscleShare = Readonly<Partial<Record<MuscleGroup, number>>>

/**
 * WHERE THE CATALOGUE'S OWN MUSCLE LIST WOULD MISCOUNT (every leg, hinge, shoulder, carry and trunk entry read, 26 Dec 2026).
 * An explicit map, never a reordered catalogue: the order is read by swaps, the add list and the balance line too.
 */
const HINGE: MuscleShare = { hamstrings: 1, glutes: 0.5 }
const SHARE_BY_NAME: Readonly<Record<string, MuscleShare>> = {
  // A pull from the floor and a swing are hamstring work first, whatever bar is in the hands: listed glutes-first, a new
  // block's kettlebell or sumo deadlift halved the hamstring count of the deadlift it stood in for.
  'Kettlebell Deadlift': HINGE, 'Suitcase Deadlift': HINGE, 'Kettlebell Swing (Heavy)': HINGE,
  'Sumo Deadlift': { hamstrings: 1, glutes: 0.5, quads: 0.5 },
  // The inner thigh, listed as glutes: it is no glute, quad or hamstring work.
  'Hip Adduction Machine': {}, 'Copenhagen Plank': { core: 1 },
}
/** A pattern whose first-named muscle is not what the set trains. */
function shareByPattern(entry: ExerciseEntry): MuscleShare | null {
  switch (entry.movement_pattern) {
    // A carry is grip and trunk; the upper back holds. It is never a full set of back, let alone of legs.
    case 'carry': return { core: 1, ...(/Overhead/.test(entry.name) ? { shoulders: 0.5 } : /Squat Hold/.test(entry.name) ? { quads: 0.5 } : { back: 0.5 }) }
    // Trunk work trains the trunk: a woodchop is no shoulder set and a side plank no glute set.
    case 'core': return { core: 1 }
    // A shrug is the upper traps, half of what a row does for the back.
    case 'isolation_trap': return { back: 0.5 }
    default: return null
  }
}

const shares = new Map<string, MuscleShare>()
/** What one set of this exercise counts for each muscle. Empty for warm-ups, cardio and conditioning rounds. */
export function muscleShare(entry: ExerciseEntry): MuscleShare {
  const known = shares.get(entry.name)
  if (known) return known
  let share: MuscleShare
  if (entry.mechanics_tier === 'primer' || entry.mechanics_tier === 'cardio' || (entry.movement_pattern as string) === 'cardio') share = {}
  else share = SHARE_BY_NAME[entry.name] ?? (entry.parent ? SHARE_BY_NAME[entry.parent] : undefined) ?? shareByPattern(entry) ?? (() => {
    const out: Partial<Record<MuscleGroup, number>> = {}
    muscleGroupsOf(entry).forEach((m, i) => { out[m] = i === 0 ? 1 : 0.5 })
    // A squat or a press on a leg machine shortens the hamstring at the knee as it lengthens it at the hip: it is not
    // hamstring work, though the catalogue lists it on some squats and not on others.
    if (entry.movement_pattern === 'knee_dominant') delete out.hamstrings
    // A row or a pulldown is no shoulder set: it brushes the rear deltoid, and at half a set each ten sets of rowing filled a
    // beginner's shoulder ceiling and held her overhead press and her bench to two sets.
    // (So a rear-delt fly counts towards no big muscle, like an arm set: at half a shoulder or half a back set it held presses and
    // rows down for people who had neither to spare: 20 people of 229 lower than before for 18.)
    if (entry.movement_pattern === 'horizontal_pull' || entry.movement_pattern === 'vertical_pull') delete out.shoulders
    return out
  })()
  shares.set(entry.name, share)
  return share
}

export type Ledger = Record<MuscleGroup, number>
/** A week's sets per muscle. His own workouts are not in a plan's days, so they are never counted. */
export function weekLedger(days: readonly Pick<WorkoutDay, 'exercises'>[]): Ledger {
  const out = { chest: 0, back: 0, erectors: 0, shoulders: 0, biceps: 0, triceps: 0, quads: 0, hamstrings: 0, glutes: 0, calves: 0, core: 0 } as Ledger
  for (const d of days) for (const ex of d.exercises) {
    // (A jump block is power practice in a warm-up's place, not a hard set.)
    if (ex.tier === 'tier_0_primer' || ex.jump_block) continue
    const entry = getExerciseEntry(ex.name)
    if (!entry) continue
    const share = muscleShare(entry)
    for (const m in share) out[m as MuscleGroup] += share[m as MuscleGroup]! * (ex.sets ?? 0)
  }
  return out
}

/** Days of a week that hold lifting, as the band counts them. */
export const liftingDayCount = (days: readonly Pick<WorkoutDay, 'exercises'>[]): number =>
  days.filter(d => d.exercises.some(e => { const x = getExerciseEntry(e.name); return !!x && Object.keys(muscleShare(x)).length > 0 })).length

export interface VolumeBand {
  /** The fewest sets a week, per muscle: 0 where nothing he may do trains it directly. */
  floor: Record<BigMuscle, number>
  /** Where a spare set goes first. Never a failure. */
  aim: number
  ceiling: number
  /** A muscle inside its band is never cut below this to pay for another one's cut. */
  keep: number
}

/**
 * THE WEEK'S BAND (the lead's CSCS rulings, 26 Dec 2026). Floor 4 sets, or 8 where muscle is the goal and the week has the
 * room (four or more lifting days of an hour or more, not on low recovery); aims 6 and 10. Ceiling 20 for intermediate and
 * advanced, 16 novice, 14 beginner, three quarters of it on low recovery; a level not known is read as novice.
 */
export function volumeBand(
  profile: Pick<UserProfile, 'fitness_goal' | 'session_duration_preference' | 'training_experience' | 'recovery_capacity' | 'concurrent_activities'>,
  liftingDays: number,
  /** The muscles something in his pool trains directly (directMuscles). */
  reachable: ReadonlySet<MuscleGroup>,
): VolumeBand {
  const low = effectiveRecoveryCapacity(profile) === 'low'
  const long = profile.session_duration_preference === '60-90' || profile.session_duration_preference === '90+'
  const growth = (profile.fitness_goal || 'hypertrophy') === 'hypertrophy' && long && liftingDays >= 4 && !low
  const level = profile.training_experience as string | undefined
  const top = level === 'beginner' ? 14 : level === 'intermediate' || level === 'advanced' ? 20 : 16
  const floor = growth ? 8 : 4
  return {
    floor: Object.fromEntries(BIG_MUSCLES.map(m => [m, reachable.has(m) ? floor : 0])) as Record<BigMuscle, number>,
    aim: growth ? 10 : 6, ceiling: low ? Math.floor(top * 0.75) : top, keep: growth ? 10 : 8,
  }
}

/** The muscles a pool can train directly: a full set each, not a helper's half. */
export function directMuscles(pool: readonly ExerciseEntry[]): Set<MuscleGroup> {
  const out = new Set<MuscleGroup>()
  for (const e of pool) { const s = muscleShare(e); for (const m in s) if (s[m as MuscleGroup] === 1) out.add(m as MuscleGroup) }
  return out
}

export interface VolumeGap { muscle: BigMuscle; sets: number; floor: number; week: number }
/** Muscles a loading week leaves under their floor: the fact the shortfall note and the scorer read. */
export function volumeGaps(weeks: readonly MesocycleWeek[], band: VolumeBand): VolumeGap[] {
  return weeks.filter(w => !w.is_deload).flatMap(w => { const l = weekLedger(w.days)
    return BIG_MUSCLES.filter(m => l[m] < band.floor[m]).map(muscle => ({ muscle, sets: l[muscle], floor: band.floor[muscle], week: w.week_number })) })
}
/** Muscles a loading week takes past their ceiling. */
export function volumeExcess(weeks: readonly MesocycleWeek[], band: VolumeBand): VolumeGap[] {
  return weeks.filter(w => !w.is_deload).flatMap(w => { const l = weekLedger(w.days)
    return BIG_MUSCLES.filter(m => l[m] > band.ceiling).map(muscle => ({ muscle, sets: l[muscle], floor: band.ceiling, week: w.week_number })) })
}

/**
 * SPARE TIME NEVER PILES ONTO ONE DAY (27 Dec 2026, the lead's CSCS ruling): a week of 12, 25, 34 and 10 sets had grown on one leg day,
 * nine of its ten exercises legs. Work that fills time may take a day to 1.4 times the week's middle lifting day and no
 * further, and to twenty sets for the legs and hips together; the time past that stays optional.
 */
export const SPARE_LEG_SETS = 20
const SPARE_DAY_SHARE = 1.4
export function spareWorkFits(day: { sets: number; legs: number }, week: readonly number[], isLeg: boolean): boolean {
  // (The middle one as the owner of the week's sets reads it, `uneven`: of four days the second smallest, so two big days never excuse each other.)
  const mid = [...week].sort((a, b) => a - b)[Math.floor((week.length - 1) / 2)] ?? 0
  return day.sets <= mid * SPARE_DAY_SHARE + 1e-9 && (!isLeg || day.legs <= SPARE_LEG_SETS)
}
const LEG_WORK = new Set(['hip_hinge', 'isolation_hamstring', 'isolation_hip', 'isolation_quad', 'knee_dominant', 'single_leg', 'isolation_calf'])
/** Work for the legs or hips, by its movement. */
export const isLegWork = (e: Pick<ExerciseEntry, 'movement_pattern'>): boolean => LEG_WORK.has(e.movement_pattern)
/** A day's sets for the legs and hips together. */
export const legSets = (day: Pick<WorkoutDay, 'exercises'>): number => day.exercises.reduce((n, ex) => { const e = getExerciseEntry(ex.name); return n + (e && e.mechanics_tier !== 'primer' && e.mechanics_tier !== 'cardio' && ex.tier !== 'tier_0_primer' && isLegWork(e) ? ex.sets : 0) }, 0)
