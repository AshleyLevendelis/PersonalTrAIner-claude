// ---------------------------------------------------------------------------
// SMARTER BLOCKS: EVERY HARD STOP HOLDS ON EVERY DAY AN OFFER WRITES (the lead's review of 15 Dec 2026, HIGH 1).
//
// A repeated block or week is a COPY of weeks the plan held for him when they were built. A ban, a lasting injury, a kit
// change, an ease-off still running or a lower stated ceiling added since is not in them, so a copy would bring back
// what he has since ruled out. Every day an offer writes goes through the rebuild road's own functions, in the rebuild
// road's own order, before anything is saved or shown:
//   1. stopsOnKeptDays (keep-his-lifts.ts): his never-again list, a joint on his injuries list or a running ease-off (the
//      profile each week is built against, profileForWeeks), kit he does not have, and her pregnancy rules, each move
//      ruled out replaced by one of the same movement or taken off; it settles each day it changes;
//   2. the settle tail (settle-week.ts) on every other written day: one weight per prescription, set order, an orphaned
//      superset half repaired, and the warm-up rebuilt from what the day now holds. NOT the week-balance pass: it moves
//      other days, and a day trained or gone by is never moved;
//   3. the stated ceilings (ceiling-reconcile.ts repriceOverCeiling): a copied weight over what he said he can load is
//      re-priced through prescribeLoad, where every clamp lives;
//   and the health tick's own dose (mesocycle-edit.ts healthDoseOnWeek): no set under its rep floor or over its effort;
//   4. the late-pregnancy hold (late-pregnancy-hold.ts) over the finished plan, only on the days written.
// Pregnancy also keeps every offer quiet (smart-blocks.ts quietReason): steps 1 and 4 are the second lock, not the first.
// ---------------------------------------------------------------------------

import type { MesocycleWeek, UserProfile } from './types'
import type { PlanEditContext } from './plan-adaptations'
import type { DayGuard } from './smart-blocks-apply'
import { withTrainingBase } from './training-base'

export interface StopsInput {
  profile: UserProfile
  /** His never-again list (the compiled exercise exclusions App holds). */
  exclusions: string[]
  context: PlanEditContext
  planCreatedAt: string | undefined
  today: string
  /** The plan week he is in: nothing before it is rewritten. */
  liveWeek: number
}

export async function holdHardStops(weeks: MesocycleWeek[], written: DayGuard, o: StopsInput): Promise<MesocycleWeek[]> {
  const [{ stopsOnKeptDays, profileForWeeks }, { calibrates, healthDoseOnWeek }, { settleWeek }, { repriceOverCeiling }, { latePregnancyHold, holdLatePregnancyWeeks }] = await Promise.all([
    import('./keep-his-lifts'), import('./mesocycle-edit'), import('./settle-week'), import('./ceiling-reconcile'), import('./late-pregnancy-hold'),
  ])
  const profileFor = profileForWeeks(withTrainingBase(o.profile, o.context.trainingBaseWeeks), o.context, weeks, o.planCreatedAt, o.today)
  const planCalibrates = calibrates(weeks)
  const out: MesocycleWeek[] = []
  for (const week of weeks) {
    const open = (dayName: string) => week.week_number >= o.liveWeek && written(week.week_number, dayName)
    if (!week.days.some(d => open(d.day) && d.exercises.length > 0)) { out.push(week); continue }
    const weekProfile = profileFor(week.week_number)
    const before = JSON.stringify(week.days)
    let w = await stopsOnKeptDays(week, open, weekProfile, weeks, { exclusions: o.exclusions, planCreatedAt: o.planCreatedAt }, planCalibrates)
    // The days stopsOnKeptDays did not touch still get the tail (it settles only the days it changes).
    for (const d of week.days) {
      if (!open(d.day) || d.exercises.length === 0) continue
      const now = w.days.find(x => x.day === d.day)
      if (now && JSON.stringify(now) !== JSON.stringify(d)) continue
      w = settleWeek(w, d.day, weekProfile, { weekBalance: false }).week
    }
    w = await healthDoseOnWeek(w, open, weekProfile, planCalibrates, latePregnancyHold(o.profile, weeks, o.planCreatedAt), weeks)
    out.push(JSON.stringify(w.days) === before ? week : w)
  }
  const isWritten = (weekNumber: number, dayName: string) => weekNumber >= o.liveWeek && written(weekNumber, dayName)
  const priced = await repriceOverCeiling(out, o.profile, o.liveWeek, isWritten, o.planCreatedAt)
  return holdLatePregnancyWeeks(priced, o.profile, latePregnancyHold(o.profile, priced, o.planCreatedAt), (wn, dn) => !isWritten(wn, dn))
}
