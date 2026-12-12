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
 * WHICH SLOTS SHARE ONE HOLD (the lead's third review, 12 Dec 2026): the lift ON ITS TRAINING DAY. A light day of a lift
 * (Bench 12-15 on Thursday) is a different prescription from its heavy day (Bench 6-8 on Monday): keyed by name alone, the
 * light day's number became the heavy day's hold and pulled it down. NOT by the rep range, which the review asked for:
 * an accessory's range climbs week to week inside a block (a novice's 11-13, 13-15, 15-17, measured on
 * test:block-swap-reach's plan), so keyed by range every week was "first seen" and nothing was ever held. The day is the
 * prescription's identity across weeks; the range is not.
 */
const holdKey = (day: WorkoutDay, ex: Exercise) => `${day.day}|${ex.name}`

/**
 * ONE WEEK OF THE HOLD, in place: a lift is clamped to its held number (its last loading-week number, the reference
 * only ever coming DOWN from 28 weeks), one first seen after 28 weeks holds at its first, and a deload from 28 weeks is
 * at most the deload fraction of the held number (never recorded as the new hold). Weeks before 28 only record.
 *
 * NEVER AN ANCHOR, NEVER A TARGET (the lead's third review, F2/F3): a weight she set herself (`weight_set_by_user`) is
 * hers, as generation's coherence clamps treat it, so it neither sets the hold nor is clamped by it; and a calibration
 * (testing) week's find-your-weight price is a starting guess, not a loading number, so it records nothing (the testing
 * week's own rewrite of the block, calibration-anchor.ts, stays). `writable(day)` false: the day is read for the hold
 * but never changed (a day trained or in progress, a week before the live one: each road's own rules).
 */
export function holdLatePregnancyWeek(
  days: WorkoutDay[],
  isDeload: boolean,
  weekLate: boolean,
  heldByLift: Map<string, number>,
  findEntry: (name: string) => ExerciseEntry | undefined = getExerciseEntry,
  isCalibration = false,
  writable: (day: WorkoutDay) => boolean = () => true,
): void {
  for (const d of days) {
    const canWrite = writable(d)
    for (const ex of d.exercises) {
      const entry = findEntry(ex.name)
      if (!entry || ex.suggested_load_kg == null || entry.mechanics_tier === 'primer' || ex.weight_set_by_user) continue
      if (isCalibration) continue
      const key = holdKey(d, ex)
      const held = heldByLift.get(key)
      if (isDeload) {
        if (canWrite && weekLate && held != null && ex.suggested_load_kg > held * DELOAD_LOAD_FRACTION) {
          rebuildLoadForExercise(ex, entry, Math.max(getEquipmentFloorKg(entry), held * DELOAD_LOAD_FRACTION))
        }
        continue
      }
      if (canWrite && weekLate && held != null && ex.suggested_load_kg > held) rebuildLoadForExercise(ex, entry, held)
      heldByLift.set(key, weekLate && held != null ? Math.min(held, ex.suggested_load_kg) : ex.suggested_load_kg)
    }
  }
}

/**
 * IS PLAN WEEK `n` FROM 28 WEEKS PREGNANT, read on the date it begins (the plan's start plus whole weeks,
 * planWeekStartDate). The ONE question: generation asks it of the start it builds from (snapPlanStart), every edit of
 * the plan's own start. No start to read: false, never a guess.
 */
export function planWeekIsLate(profile: UserProfile, planStart: string | null | undefined, weekNumber: number): boolean {
  const date = planWeekStartDate(planStart, weekNumber)
  return date != null && lateInPregnancy(profile, date)
}

/** Where a road prices a week: the plan's start (its weeks' dates), today, and the plan around it (for the lifted anchor). */
export interface LatePregnancyHold {
  planCreatedAt: string
  today: string
  /** Today's plan week: a week before it is never rewritten by the pass. */
  liveWeek: number
  mesocycle: MesocycleWeek[]
  liveWeekPlan: WorkoutDay[]
}

/**
 * The hold's context for an edit of this plan, or null when she is not pregnant or the plan's start is not in hand.
 * `planCreatedAt` is the plan's start as every screen reads it (App: the mesocycle's own stamp, snapped, else the
 * profile's). REQUIRED on every road (the lead's third review, F1): without it every earlier week was dated as today, so
 * at 30 weeks and plan week 10 a "rebuild today" held the whole week at the testing week's prices. No start, no change.
 */
export function latePregnancyHold(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  planCreatedAt: string | null | undefined,
): LatePregnancyHold | null {
  if (!isPregnant(profile) || !planCreatedAt || planWeekStartDate(planCreatedAt, 1) == null) return null
  const now = getAppNow(profile.id)
  const today = getLocalDateString(now)
  const liveWeek = getActiveMesocycleWeek(planCreatedAt, now, mesocycle.length || 1)
  const liveWeekPlan = mesocycle.find(w => w.week_number === liveWeek)?.days ?? []
  return { planCreatedAt, today, liveWeek, mesocycle, liveWeekPlan }
}

/** Is plan week `n` from 28 weeks pregnant? The one question every road asks. */
export function weekIsLate(profile: UserProfile, hold: LatePregnancyHold | null, weekNumber: number): boolean {
  return hold != null && planWeekIsLate(profile, hold.planCreatedAt, weekNumber)
}

/**
 * THE PASS OVER THE FINISHED WEEKS (R3): every road that writes a replacement (swap, ban, ease-off, rebuild, ceiling
 * change, session rebuild, session kind) ends here, so no road can price a late week above the loading week before it,
 * whatever order it built its weeks in. Returns a copy; weeks it does not change keep their identity.
 *
 * IT CHANGES ONLY WHAT ITS ROAD MAY CHANGE (the lead's third review): a week before today's is read (its loading numbers
 * set the hold) and never rewritten, and `isProtected(week, day)` (the road's own rule: a day trained, a session in
 * progress, a date before the one asked for) leaves that day as it was.
 */
export function holdLatePregnancyWeeks(
  mesocycle: MesocycleWeek[],
  profile: UserProfile,
  hold: LatePregnancyHold | null,
  isProtected: (weekNumber: number, dayName: string) => boolean = () => false,
): MesocycleWeek[] {
  if (!hold) return mesocycle
  const heldByLift = new Map<string, number>()
  const byNumber = new Map<number, MesocycleWeek>()
  for (const week of [...mesocycle].sort((a, b) => a.week_number - b.week_number)) {
    const days = week.days.map(d => ({ ...d, exercises: d.exercises.map(e => ({ ...e })) }))
    const before = JSON.stringify(days)
    const pastWeek = week.week_number < hold.liveWeek
    holdLatePregnancyWeek(days, week.is_deload === true, weekIsLate(profile, hold, week.week_number), heldByLift, getExerciseEntry,
      week.isCalibrationWeek === true, d => !pastWeek && !isProtected(week.week_number, d.day))
    byNumber.set(week.week_number, JSON.stringify(days) === before ? week : { ...week, days })
  }
  return mesocycle.map(w => byNumber.get(w.week_number) ?? w)
}
