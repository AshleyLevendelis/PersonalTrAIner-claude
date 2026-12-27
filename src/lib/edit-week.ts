// ---------------------------------------------------------------------------
// THE PERSON AS THEY ARE IN THE WEEK BEING EDITED (25 Dec 2026, plans-to-nine wave 1, the second fix round).
//
// Two of the plan's rules depend on WHEN: which version of a move he does by now (first-block.ts opens the harder ones block
// by block), and what pregnancy rules out from 28 weeks. Generation asks both of the block it is writing. Every edit road
// (the swap and add lists, a ban, "give me a different session", an ease-off, a travel week, a kept day) asked neither, so
// in week 10 a man doing knee push-ups was offered the wall, and past 28 weeks the app itself put step-ups and planks back.
//
// One answer, carried on the profile the road already passes, so no road can leave it out by forgetting an argument:
// `forWeek(profile, week, planCreatedAt)`. exercise-plan.ts getConstrainedPool reads it. Never a column, never stored.
// ---------------------------------------------------------------------------
import type { MesocycleWeek, UserProfile } from './types'
import { isPregnant, lateExerciseSwapsApply } from './health-conditions'
import { planWeekStartDate } from './plan-week'
import { getAppNow, getLocalDateString } from './dev-clock'

export function forWeek<P extends UserProfile>(
  profile: P,
  week: Pick<MesocycleWeek, 'week_number' | 'week_in_block' | 'block_number'> | null | undefined,
  planCreatedAt: string | null | undefined,
): P {
  if (!week) return profile
  const block = Math.max(0, (week.block_number ?? 1) - 1)
  // The block's LAST week decides, as generation's does: a little early rather than a little late. No date to count from is late.
  const lastWeek = week.week_number + 4 - Math.min(4, Math.max(1, week.week_in_block ?? 1))
  const late = isPregnant(profile)
    && lateExerciseSwapsApply(profile, planWeekStartDate(planCreatedAt, lastWeek) ?? getLocalDateString(getAppNow(profile.id)))
  return { ...profile, plan_week: { block, late } }
}
