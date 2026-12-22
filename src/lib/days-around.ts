// ---------------------------------------------------------------------------
// THE COACH LOOKS AHEAD: TODAY AND THE NEXT THREE DAYS, AS THE APP READS THEM (phase 2, docs/plans/readiness-checkin.md).
//
// The coach's §3b0 "Ahead and before" already tells it to read the next days before saying yes to more work or a
// change, but it had to infer heavy legs and class clashes from the plan text. This hands it the app's OWN reading, from
// the readers the plan and the reminders already use, so the coach and the plan cannot disagree about what is hard:
//   - heavy legs: hard-days.ts isHeavyLegDay (the plan's hard-day budget's own test, never in a deload);
//   - a hard day: hard-days.ts isHardPlanDay, or his hard sport that weekday (hardSportDays);
//   - a hard leg-taxing class: days-ahead.ts isLegTaxing (the reminders' own clash test).
// CLASHES (CSCS; the rules already recorded for days-ahead.ts and hard-days.ts, nothing new): a hard leg-taxing class
// the day before, or the day of, a heavy-leg session; and two hard days back to back.
// ---------------------------------------------------------------------------

import type { ConcurrentActivity, WorkoutDay } from './types'
import { activityDays, activityCountsAsLoad } from './concurrent-activity'
import { isLegTaxing } from './days-ahead'
import { isHardPlanDay, isHeavyLegDay } from './hard-days'

export interface DayAround {
  date: string
  /** The full weekday name ("Tuesday"), the spelling his other training uses. */
  weekday: string
  /** The session on that date as the screens resolve it (moves included), or null on a rest day. */
  day: WorkoutDay | null
  deload: boolean
  /** What the day holds in place of the plan's session, when it was swapped ("20-minute AMRAP, done"). */
  instead?: string
}

interface Read {
  label: string
  heavyLegs: boolean
  hard: boolean
  legClasses: string[]
  hardClasses: string[]
  classes: string[]
}

function readDay(d: DayAround, activities: readonly ConcurrentActivity[]): Read {
  const on = activities.filter(a => activityDays([a]).has(d.weekday) && a.name?.trim())
  const hardClasses = on.filter(a => activityCountsAsLoad(a)).map(a => a.name.trim())
  const legClasses = on.filter(a => isLegTaxing(a)).map(a => a.name.trim())
  const session = d.day && d.day.exercises.length > 0 ? d.day : null
  const heavyLegs = !!session && isHeavyLegDay(session, d.deload)
  const main = session?.exercises.find(e => e.tier === 'tier_1_primary')?.name
  const hard = (!!session && isHardPlanDay(session, d.deload)) || hardClasses.length > 0
  const parts: string[] = d.instead ? [d.instead] : []
  if (session) parts.push(`${session.focus || 'session'}${main ? ` (${main}${heavyLegs ? ', heavy legs' : ''})` : heavyLegs ? ' (heavy legs)' : ''}${d.deload ? ', a lighter week' : ''}`)
  for (const c of on) parts.push(`${c.name.trim()}${hardClasses.includes(c.name.trim()) ? ' (hard)' : ''}`)
  return { label: parts.length > 0 ? parts.join(' + ') : 'rest', heavyLegs, hard, legClasses, hardClasses, classes: on.map(a => a.name.trim()) }
}

/** The coach's line, or '' when the window holds no session and no class (nothing to look ahead at). */
export function buildDaysAround(days: readonly DayAround[], activities: readonly ConcurrentActivity[] | null | undefined): string {
  const acts = activities ?? []
  const reads = days.map(d => readDay(d, acts))
  if (reads.every(r => r.label === 'rest')) return ''
  const short = (i: number) => (i === 0 ? 'today' : days[i].weekday)
  const clashes: string[] = []
  for (let i = 0; i < reads.length; i++) {
    const r = reads[i]
    // A HARD class the same day is the plan (his ruling 20 Dec 2026, "Heavy on class days": lift earlier, class later), so
    // only a leg-taxing class that does not count as hard is still a same-day clash.
    const sameDay = r.legClasses.filter(c => !r.hardClasses.includes(c))
    if (r.heavyLegs && sameDay.length > 0) clashes.push(`${sameDay.join(' and ')} on the same day as heavy legs (${short(i)})`)
    if (i + 1 < reads.length && reads[i + 1].heavyLegs && r.legClasses.length > 0) clashes.push(`${r.legClasses.join(' and ')} ${short(i)} is the day before heavy legs (${short(i + 1)})`)
    if (i + 1 < reads.length && r.hard && reads[i + 1].hard) clashes.push(`two hard days back to back (${short(i)} and ${short(i + 1)})`)
  }
  const lines = reads.map((r, i) => `- ${i === 0 ? `Today (${days[i].weekday})` : days[i].weekday}: ${r.label}`)
  return `THE APP'S NEXT DAYS (the plan as it stands, today first):\n${lines.join('\n')}\nCLASHES: ${clashes.length > 0 ? clashes.join('; ') : 'none found'}.`
}
