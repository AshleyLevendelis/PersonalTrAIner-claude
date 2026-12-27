import type { MesocycleWeek, WorkoutDay } from './types'
import { startingOutActivity, toStartingOutDay } from './starting-out'
import { waitsForGp, type GpFields } from './gp-hold'
import { planDayDate } from './plan-guard'

// ---------------------------------------------------------------------------
// THE PLAN WHILE HE WAITS FOR A GP (gp-hold.ts): easy walks, and nothing else. One function turns weeks into that, used in
// three places so that no road has to remember it: the end of generation, the end of every rebuild, and the plan App hands
// to every screen, the watch and the coach (so a rebuild that failed to save, or an old week put back, is still walks).
// ---------------------------------------------------------------------------

/** An easy walk and nothing beside it, already marked as one he is on while he waits. */
const isHeldWalk = (d: WorkoutDay): boolean => !!d.waiting_for_gp && isWalkOnly(d)
const isWalkOnly = (d: WorkoutDay): boolean =>
  d.exercises.length === 0 && !d.recommendedCardio && !d.conditioning_note && !d.warmup && !d.mobilityFiller
  && (!d.plannedActivity || (d.plannedActivity.activity === 'Walk' && (d.plannedActivity.targetRpe ?? 3) <= 3 && !d.plannedActivity.rounds))
const EASY_WALKS = 'Easy walks'

/**
 * These weeks as walks. A day that trained becomes the walk of its block; a rest day's optional cardio goes (the walk is
 * his cardio). `keep` names the days that are a record, not a plan: before today, or already trained. The same week object
 * where nothing changed.
 */
export function walksOnly(weeks: MesocycleWeek[], keep: (weekNumber: number, day: string) => boolean = () => false): MesocycleWeek[] {
  let any = false
  const out = weeks.map(w => {
    let changed = false
    const days = w.days.flatMap(d => {
      if (keep(w.week_number, d.day) || isHeldWalk(d) || (isWalkOnly(d) && !d.plannedActivity)) return [d]
      changed = true
      return d.exercises.length > 0 || d.plannedActivity ? [{ ...toStartingOutDay(d, w.block_number ?? 1), waiting_for_gp: true as const }] : []
    })
    if (!changed) return w
    any = true
    // THE WEEK'S LIFTING WORDS GO WITH ITS LIFTING, as soon as one day ahead became a walk (27 Dec 2026: the live week kept
    // "more weight than last week" and "Hypertrophy" above the GP message, because Monday had been lifted). The walk's own
    // reason is the week's note; its phase, testing and lighter-week words are gone. A rebuild gives them back.
    return {
      ...w, days, coach_note: startingOutActivity(w.block_number ?? 1).reason, isCalibrationWeek: false, is_deload: false,
      label: `Week ${w.week_number} — ${EASY_WALKS}`, phase_label: EASY_WALKS, phase_focus: '',
    }
  })
  return any ? out : weeks
}

/** Is this week one the wait turned into walks? Its phase words are then not its own (a rebuild takes the fresh week's). */
export const isHeldWeek = (w: { days: readonly WorkoutDay[]; phase_label?: string }): boolean => w.phase_label === EASY_WALKS || w.days.some(d => d.waiting_for_gp)

/** Walks he was given while waiting that are still ahead of him, from today: what the "build my training back" line reads. */
export function heldWalksAhead(weeks: readonly MesocycleWeek[], planCreatedAt: string | null | undefined, today: string): boolean {
  return !!planCreatedAt && weeks.some(w => w.days.some(d => d.waiting_for_gp && (planDayDate(planCreatedAt, w.week_number, d.day) ?? '') >= today))
}
/** The first day of the plan that was a walk while he waited, or null. */
export function heldWalksSince(weeks: readonly MesocycleWeek[], planCreatedAt: string | null | undefined): string | null {
  if (!planCreatedAt) return null
  const dates = weeks.flatMap(w => w.days.filter(d => d.waiting_for_gp).map(d => planDayDate(planCreatedAt, w.week_number, d.day))).filter((d): d is string => !!d)
  return dates.sort()[0] ?? null
}

/** The working sets already saved today, by exercise name: what of today is a record. */
export function setsLoggedToday(rows: readonly { exercise_name?: string | null; is_warmup?: boolean | null }[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const r of rows) if (r.exercise_name && !r.is_warmup) out.set(r.exercise_name, (out.get(r.exercise_name) ?? 0) + 1)
  return out
}

/**
 * The plan every reader is given. Untouched (the same object) for anyone not waiting. Days before today stay as they were;
 * a session he was in the middle of when he ticked keeps the sets he did and asks for none of the rest.
 */
export function planUnderGpHold(
  weeks: MesocycleWeek[], profile: GpFields | null | undefined,
  now: { planCreatedAt: string | null | undefined; today: string; loggedToday?: ReadonlyMap<string, number> },
): MesocycleWeek[] {
  if (!profile || !waitsForGp(profile)) return weeks
  const dated = (n: number, day: string) => (now.planCreatedAt ? planDayDate(now.planCreatedAt, n, day) : null)
  const done = (d: WorkoutDay): WorkoutDay | null => {
    const exercises = d.exercises.flatMap(e => { const n = now.loggedToday?.get(e.name) ?? 0; return n > 0 ? [{ ...e, sets: Math.min(e.sets, n) }] : [] })
    return exercises.length > 0 ? { day: d.day, focus: d.focus, exercises, is_scheduled: d.is_scheduled } : null
  }
  const today = weeks.map(w => ({ ...w, days: w.days.map(d => (dated(w.week_number, d.day) === now.today ? done(d) ?? d : d)) }))
  const out = walksOnly(today, (n, day) => {
    const date = dated(n, day)
    if (date == null || date > now.today) return false
    return date < now.today || !!weeks.find(w => w.week_number === n)?.days.some(d => d.day === day && done(d))
  })
  // The same objects where nothing is different, so a screen that compares weeks sees no change.
  const same = out.length === weeks.length && out.every((w, i) => w === weeks[i] || JSON.stringify(w) === JSON.stringify(weeks[i]))
  return same ? weeks : out
}
