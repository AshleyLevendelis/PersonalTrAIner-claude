import { DELOAD_LOAD_FRACTION, formatLoad, getEquipmentFloorKg, labelModeForEntry, loadingMode, roundToPlate } from './load-prescription'
import { isPregnant, lateInPregnancy } from './health-conditions'
import { getExerciseEntry, type ExerciseEntry } from './exercise-db'
import { getActiveMesocycleWeek } from './calculations'
import { planWeekStartDate } from './plan-week'
import { getAppNow, getLocalDateString } from './dev-clock'
import type { Exercise, MesocycleWeek, UserProfile, WorkoutDay } from './types'

// ---------------------------------------------------------------------------
// FROM 28 WEEKS PREGNANT THE WEIGHTS HOLD (his "yes fix all four", 21 Nov 2026), ON EVERY ROAD (the lead's second review
// of batch 1, R1-R4, 12 Dec 2026). ONE answer to "is this week late" (its date from the PLAN START), ONE pass over the
// finished weeks (generation runs its core week by week; every road that writes a replacement runs it over the whole
// plan), and the logged lift's anchor read through the card's own readers (todays-card-weights.ts liftedHoldAnchorKg).
// ---------------------------------------------------------------------------

/**
 * Sets a working load to `targetKg`, rounded to what the implement loads, every per-set row with it. Generation's
 * coherence clamp and rep-target floor use it too (it lived in exercise-plan.ts): it never invents a number, both
 * callers pass one already justified.
 */
export function rebuildLoadForExercise(ex: Exercise, entry: ExerciseEntry, targetKg: number): void {
  const mode = loadingMode(entry)
  const rounded = roundToPlate(targetKg, mode)
  // Shared with prescribeLoad's own label logic, so a clamped one-sided carry still reads "(single side)".
  const display = formatLoad(rounded, labelModeForEntry(entry))
  ex.suggested_load_kg = rounded
  ex.suggested_load = display
  if (ex.per_set_load && ex.per_set_load.length > 0) {
    ex.per_set_load = ex.per_set_load.map(s => ({ ...s, load_kg: rounded, display }))
  }
}

/**
 * ONE WEEK OF THE HOLD, in place: a lift is clamped to its held number (its last loading-week number, the reference
 * only ever coming DOWN from 28 weeks), one first seen after 28 weeks holds at its first, and a deload from 28 weeks is
 * at most the deload fraction of the held number (never recorded as the new hold). Weeks before 28 only record.
 */
export function holdLatePregnancyWeek(
  days: WorkoutDay[],
  isDeload: boolean,
  weekLate: boolean,
  heldByLift: Map<string, number>,
  findEntry: (name: string) => ExerciseEntry | undefined = getExerciseEntry,
): void {
  for (const d of days) for (const ex of d.exercises) {
    const entry = findEntry(ex.name)
    if (!entry || ex.suggested_load_kg == null || entry.mechanics_tier === 'primer') continue
    const held = heldByLift.get(ex.name)
    if (isDeload) {
      if (weekLate && held != null && ex.suggested_load_kg > held * DELOAD_LOAD_FRACTION) {
        rebuildLoadForExercise(ex, entry, Math.max(getEquipmentFloorKg(entry), held * DELOAD_LOAD_FRACTION))
      }
      continue
    }
    if (weekLate && held != null && ex.suggested_load_kg > held) rebuildLoadForExercise(ex, entry, held)
    heldByLift.set(ex.name, weekLate && held != null ? Math.min(held, ex.suggested_load_kg) : ex.suggested_load_kg)
  }
}

/** Where a road prices a week: the date that week is trained on, and the plan around it (for the lifted anchor). */
export interface LatePregnancyHold {
  /** The date plan week `n` begins: from the plan start, the way generation dates it. */
  weekDate: (weekNumber: number) => string
  today: string
  mesocycle: MesocycleWeek[]
  planCreatedAt: string | null | undefined
  liveWeekPlan: WorkoutDay[]
}

/**
 * The hold's context for an edit of this plan, or null when she is not pregnant (nothing to hold). `planCreatedAt` is
 * the plan's start as every screen reads it (App: the mesocycle's own stamp, else the profile's). Without one a week is
 * dated from today by its distance from today's week, never earlier than the real date (a hold that starts early is the
 * safe side).
 */
export function latePregnancyHold(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  planCreatedAt: string | null | undefined,
  /** For an edit of TODAY's session with no start in hand (a session rebuild or kind change): today's plan week. */
  todayWeek?: number,
): LatePregnancyHold | null {
  if (!isPregnant(profile)) return null
  const now = getAppNow(profile.id)
  const today = getLocalDateString(now)
  const liveWeek = planCreatedAt ? getActiveMesocycleWeek(planCreatedAt, now, mesocycle.length || 1) : (todayWeek ?? 1)
  const weekDate = (n: number) => planWeekStartDate(planCreatedAt, n)
    ?? getLocalDateString(new Date(now.getTime() + Math.max(0, n - liveWeek) * 7 * 86_400_000))
  const liveWeekPlan = mesocycle.find(w => w.week_number === liveWeek)?.days ?? []
  return { weekDate, today, mesocycle, planCreatedAt, liveWeekPlan }
}

/** Is plan week `n` from 28 weeks pregnant? The one question every road asks. */
export function weekIsLate(profile: UserProfile, hold: LatePregnancyHold | null, weekNumber: number): boolean {
  return hold != null && lateInPregnancy(profile, hold.weekDate(weekNumber))
}

/**
 * THE PASS OVER THE FINISHED WEEKS (R3): every road that writes a replacement (swap, ban, ease-off, rebuild, ceiling
 * change, session rebuild, session kind) ends here, so no road can price a late week above the loading week before it,
 * whatever order it built its weeks in. Returns a copy; weeks it does not change keep their identity.
 */
export function holdLatePregnancyWeeks(
  mesocycle: MesocycleWeek[],
  profile: UserProfile,
  hold: LatePregnancyHold | null,
): MesocycleWeek[] {
  if (!hold) return mesocycle
  const heldByLift = new Map<string, number>()
  const byNumber = new Map<number, MesocycleWeek>()
  for (const week of [...mesocycle].sort((a, b) => a.week_number - b.week_number)) {
    const days = week.days.map(d => ({ ...d, exercises: d.exercises.map(e => ({ ...e })) }))
    const before = JSON.stringify(days)
    holdLatePregnancyWeek(days, week.is_deload === true, weekIsLate(profile, hold, week.week_number), heldByLift)
    byNumber.set(week.week_number, JSON.stringify(days) === before ? week : { ...week, days })
  }
  return mesocycle.map(w => byNumber.get(w.week_number) ?? w)
}
