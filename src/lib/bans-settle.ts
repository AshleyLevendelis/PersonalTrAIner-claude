// ---------------------------------------------------------------------------
// HIS NEVER-AGAIN BANS REACH WHAT WAS SAVED WITHOUT THEM (P3f). Two roads save a plan while his list is not read: the
// screen's offline-first edits (kept on the phone, his 10 Nov ruling) and the roads that ADD a hard stop (an injury, a due
// date, a red flag), which must never wait on a read. Both are settled here once the list is known: the kept week just
// before it is sent, and the whole plan from this week on at the open-time settle (App.tsx). The settle is the one every
// edit road ends in (settle-week.ts settleWeekTypes), so a station his bans rule out is replaced from its own ladder.
// ---------------------------------------------------------------------------
import type { MesocycleWeek, UserProfile } from './types'
import { settleWeekTypes, settlePlanTypes } from './settle-week'
import { planDayDate } from './plan-guard'
import { banExerciseFromMesocycle } from './mesocycle-edit'
import { withStandingExclusions } from './standing-exclusions'
import { canonical } from './canonical'

/**
 * A WEEK KEPT ON THE PHONE, SETTLED AGAINST HIS BANS AS NOW READ before it is sent. Only days AFTER today change: a day
 * gone by is history, and today may be in progress (today's card stands a barred station down whatever is stored). A
 * day whose date cannot be read is left alone. The same week object when nothing changed.
 */
export function settleKeptWeek(week: MesocycleWeek, profile: UserProfile, planCreatedAt: string | null | undefined, today: string): MesocycleWeek {
  return settleWeekTypes(week, profile, [], dayName => {
    const date = planDayDate(planCreatedAt ?? undefined, week.week_number, dayName)
    return !!date && date > today
  })
}

/**
 * THE OPEN-TIME SETTLE: every week from the live one on, against his bans as now read, a day the road's own guard
 * protects (trained, in progress) left as it is. A banned LIFT goes by the ban road itself (each occurrence replaced from
 * the pool, never kept), then his formats and jump blocks by the settle every road ends in. Returns the plan and the week
 * numbers that changed (only those are saved).
 */
export async function settlePlanForBans(
  weeks: MesocycleWeek[], profile: UserProfile, liveWeek: number,
  isProtected: (weekNumber: number, dayName: string) => boolean, planCreatedAt: string | null | undefined,
): Promise<{ weeks: MesocycleWeek[]; changed: number[] }> {
  const bans = withStandingExclusions([])
  const guard = (weekNumber: number, dayName: string) => weekNumber < liveWeek || isProtected(weekNumber, dayName)
  let out = weeks
  for (const name of bans) {
    const lower = name.toLowerCase()
    const present = out.some(w => w.days.some(d => !guard(w.week_number, d.day) && d.exercises.some(e => e.name.toLowerCase() === lower)))
    if (present) out = await banExerciseFromMesocycle({ mesocycle: out, profile, bannedName: name, exclusions: bans, isProtected: guard, planCreatedAt })
  }
  out = settlePlanTypes(out, profile, bans, guard, n => n >= liveWeek)
  const changed = out.filter(w => { const was = weeks.find(x => x.week_number === w.week_number); return !was || canonical(was) !== canonical(w) }).map(w => w.week_number)
  return { weeks: out, changed }
}

/**
 * WHETHER A REBUILD'S CAUSE ADDS A HARD STOP (P3f): a due date (her weeks), an injury added, a health condition or
 * pregnancy on. Such a rebuild never waits on his unread never-again list; it saves with the stops it has and the
 * open-time settle brings his bans in once read. Anything else (a goal, days, style) is refused while they are unread.
 */
export function causeAddsHardStop(
  cause: { field?: string; automatic?: unknown; previousInjuries?: readonly string[] } | null | undefined,
  profile: Pick<UserProfile, 'injuries' | 'health_conditions'>,
): boolean {
  if (!cause) return false
  if (cause.automatic || cause.field === 'due_date') return true
  if (cause.field === 'injuries') {
    const before = new Set(cause.previousInjuries ?? [])
    return (profile.injuries ?? []).some(i => !before.has(i))
  }
  if (cause.field === 'health_conditions') return (profile.health_conditions ?? []).length > 0
  return false
}
