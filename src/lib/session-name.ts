import { getActiveMesocycleWeek } from './calculations'
import { dayNameOf, daysBetween, addDays } from './session-move'
import { planStartDate } from './program-calendar'
import { getExerciseEntry } from './exercise-db'
import type { OwnWorkout } from './own-workout'
import type { SessionHistoryEntry } from './exercise-history'
import type { MesocycleWeek } from './types'

// ---------------------------------------------------------------------------
// WHICH WORKOUT IT WAS (22 Dec 2026). Session history listed "Monday 14 Sep · 40m · 320kg", so finding the last leg day
// meant opening them one by one. The name is worked out, never stored: the plan's own name for the day whose lifts were
// logged, his own workout's name (a saved circuit is one), or, for a day neither can say (an older plan), its main lift.
// The plan is matched on the LIFTS, not the weekday, so a session done on another day keeps its own name.
// ---------------------------------------------------------------------------

export interface SessionNameSources {
  mesocycle?: MesocycleWeek[]
  planCreatedAt?: string
  own?: readonly OwnWorkout[]
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** The days of the plan week a date is in, or none: a date outside the plan is another plan's. */
function planDaysOn(date: string, { mesocycle, planCreatedAt }: SessionNameSources) {
  const start = planStartDate(planCreatedAt)
  if (!start || !mesocycle?.length) return []
  if (daysBetween(start, date) < 0 || daysBetween(date, addDays(start, mesocycle.length * 7 - 1)) < 0) return []
  const week = getActiveMesocycleWeek(planCreatedAt, new Date(`${date}T12:00:00`), mesocycle.length)
  return mesocycle.find(w => w.week_number === week)?.days ?? []
}

export function sessionName(entry: Pick<SessionHistoryEntry, 'date' | 'lifts' | 'cardio' | 'cardioOnly' | 'insteadOf'>, sources: SessionNameSources): string | null {
  if (entry.cardioOnly) return [...new Set(entry.cardio.map(l => l.split(' · ')[0]))].join(' + ') || null
  const lifts = entry.lifts ?? []
  if (lifts.length === 0) return null
  const own = (sources.own ?? []).filter(w => w.date === entry.date && w.items.some(i => i.kind === 'lift' && lifts.some(l => same(l, i.name))))
  const isOwn = (l: string) => own.some(w => w.items.some(i => i.kind === 'lift' && same(i.name, l)))
  const today = dayNameOf(entry.date)
  const days = planDaysOn(entry.date, sources)
    .map(d => ({ d, shared: lifts.filter(l => d.exercises.some(e => same(e.name, l))) }))
    .sort((a, b) => b.shared.length - a.shared.length || Number(b.d.day === today) - Number(a.d.day === today))
  const best = days[0]
  // Half of what was logged, leaving out what his own workout accounts for: one shared lift is not the plan's session.
  const owed = best ? lifts.filter(l => best.shared.includes(l) || !isOwn(l)) : []
  const plan = best && best.shared.some(l => !isOwn(l)) && best.shared.length * 2 >= owed.length ? best.d.focus : null
  // THE DAY SAYS IT WAS HIS OWN WORKOUT, on a phone that never held it too: a shared lift is not the plan's session.
  if (entry.insteadOf) return own.length > 0 ? [...new Set(own.map(w => w.name || entry.insteadOf!))].join(' + ') : entry.insteadOf
  const names = [plan, ...own.map(w => w.name)].filter((n): n is string => !!n?.trim())
  if (names.length > 0) return [...new Set(names)].join(' + ')
  const main = lifts.find(l => getExerciseEntry(l)?.mechanics_tier === 'tier1_compound') ?? lifts[0]
  return lifts.length > 1 ? `${main} + ${lifts.length - 1} more` : main
}

/** The minutes his own workout's clock ran, for a session that was only that and has no other time. */
export function ownSessionMinutes(entry: Pick<SessionHistoryEntry, 'date' | 'lifts'>, own: readonly OwnWorkout[]): number | null {
  const lifts = entry.lifts ?? []
  const mine = own.filter(w => w.date === entry.date && w.mode === 'live' && w.finishedAtIso && w.items.some(i => i.kind === 'lift' && lifts.some(l => same(l, i.name))))
  if (mine.length !== 1 || !lifts.every(l => mine[0].items.some(i => i.kind === 'lift' && same(i.name, l)))) return null
  const min = Math.round((Date.parse(mine[0].finishedAtIso!) - Date.parse(mine[0].startedAtIso)) / 60000)
  return min >= 1 && min <= 240 ? min : null
}
