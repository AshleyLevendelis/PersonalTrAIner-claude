// ---------------------------------------------------------------------------
// SMARTER BLOCKS: WHAT EACH OFFER DOES TO THE PLAN (docs/plans/smart-blocks.md). Pure: the controller saves.
//
// Every function returns new weeks and never touches a day the caller's `changeable` guard refuses (a trained day, a
// day before today, a session moved and still owed). None of them prices a lift: today's card prices every lift off his
// LOG (progression-engine.ts, layoff.ts), so a copied week's printed weight is a starting point, as everywhere.
// HARD STOPS ARE NEVER REOPENED: a copy is of weeks the plan already held for him, built under the same injuries, bans,
// ceilings and kit; nothing is generated. Pregnancy is refused before any of this runs (smart-blocks.ts quiet).
// ---------------------------------------------------------------------------

import type { Exercise, MesocycleWeek, WorkoutDay } from './types'

export type DayGuard = (weekNumber: number, dayName: string) => boolean

const placedByHim = (d: WorkoutDay): boolean => !!d.added_session || !!d.plannedActivity?.placed_by_person

/** A day as the PLAN had it: a session he added gives back what it replaced; a cardio session he placed is not copied. */
function planOwnDay(d: WorkoutDay): WorkoutDay | null {
  if (d.added_session) return d.added_session.prior ? { ...d.added_session.prior } : null
  if (d.plannedActivity?.placed_by_person) return null
  return d
}

/** A copied exercise is never a testing-week lift: its build-up becomes a block start's (still builds up to set 1). */
function copiedExercise(ex: Exercise): Exercise {
  const { block_hold_note: _hold, ...rest } = ex
  return rest.calibration_ramp === 'first' ? { ...rest, calibration_ramp: 'block' } : { ...rest }
}

function copiedDay(d: WorkoutDay): WorkoutDay | null {
  const own = planOwnDay(d)
  if (!own) return null
  return { ...own, exercises: own.exercises.map(copiedExercise) }
}

function relabel(label: string, weekNumber: number): string {
  return /^Week \d+/.test(label) ? label.replace(/^Week \d+/, `Week ${weekNumber}`) : label
}

export const SMART_NOTES = {
  repeatBlock: (block: number) => `This block repeats block ${block}: the same sessions, so the work you missed gets done before the plan steps up.`,
  repeatWeek: (week: number) => `This week repeats week ${week}'s sessions, which you missed, so nothing is skipped and nothing is doubled up.`,
  easierWeek: 'A lighter week: fewer sets at the same weights, stopping with 3 reps in the tank. Nothing to prove.',
  dropExtras: 'This week keeps your main lifts and drops the extras, so the sessions left are shorter.',
} as const

const withNote = (w: MesocycleWeek, note: string): string => (w.coach_note?.includes(note) ? w.coach_note : w.coach_note ? `${note} ${w.coach_note}` : note)

/**
 * The first copied week over the week it replaces: a day that may be written takes the copy, a day that may not (a day
 * already gone by, untrained) keeps what the plan had there, so nothing behind him changes.
 */
function overDaysBehind(copy: WorkoutDay[], original: MesocycleWeek, writable: DayGuard): WorkoutDay[] {
  const names = new Set([...copy.map(d => d.day), ...original.days.map(d => d.day)])
  const out: WorkoutDay[] = []
  for (const name of names) {
    if (writable(original.week_number, name)) { const c = copy.find(d => d.day === name); if (c) out.push(c) } else {
      const o = original.days.find(d => d.day === name)
      if (o) out.push(o)
    }
  }
  return out
}

/**
 * REPEAT THE ENDED BLOCK. Its four weeks are copied in front of the block that was about to start, which moves back four
 * weeks with every week after it, content unchanged: the plan is four weeks longer and every block stays four weeks long
 * (block-review.ts and block-consistency.ts work out a block's dates as weeks 4n-3 to 4n). Refused (null) once any day
 * of the block that was about to start has been TRAINED: once it has started, it is not repeated over. Days of its first
 * week already gone by (untrained) keep what they showed; the repeat starts from today.
 */
export function repeatBlock(mesocycle: readonly MesocycleWeek[], endedBlock: number, writable: DayGuard, trained: DayGuard): MesocycleWeek[] | null {
  const source = mesocycle.filter(w => w.block_number === endedBlock).sort((a, b) => a.week_number - b.week_number)
  if (source.length === 0) return null
  const firstNew = source[source.length - 1].week_number + 1
  const starting = mesocycle.find(w => w.week_number === firstNew)
  if (!starting || starting.block_number !== endedBlock + 1) return null
  if (starting.days.some(d => trained(starting.week_number, d.day))) return null
  const shift = source.length
  const copies: MesocycleWeek[] = source.map((w, i) => {
    const weekNumber = firstNew + i
    const days = w.days.map(copiedDay).filter((d): d is WorkoutDay => !!d)
    return {
      ...w,
      week_number: weekNumber,
      block_number: endedBlock + 1,
      label: relabel(w.label, weekNumber),
      isCalibrationWeek: false,
      coach_note: withNote(w, SMART_NOTES.repeatBlock(endedBlock)),
      days: i === 0 ? overDaysBehind(days, starting, writable) : days,
    }
  })
  const before = mesocycle.filter(w => w.week_number < firstNew)
  const after = mesocycle.filter(w => w.week_number >= firstNew).map(w => ({
    ...w,
    week_number: w.week_number + shift,
    block_number: (w.block_number ?? 1) + 1,
    label: relabel(w.label, w.week_number + shift),
  }))
  return [...before, ...copies, ...after]
}

/**
 * REPEAT A MISSED WEEK, IN PLACE: this week's sessions from today become last week's (the ones he missed), so nothing is
 * skipped and nothing is doubled (T13: about a week away, repeat last loads, no penalty). The plan's length and every
 * block's dates stay. Refused (null) once a day of this week is trained, and never across a block start (the block-end
 * review owns that moment) or onto or from a deload or testing week. Days already gone by keep what they showed.
 */
export function repeatWeek(mesocycle: readonly MesocycleWeek[], liveWeek: number, writable: DayGuard, trained: DayGuard): MesocycleWeek[] | null {
  const live = mesocycle.find(w => w.week_number === liveWeek)
  const missed = mesocycle.find(w => w.week_number === liveWeek - 1)
  if (!live || !missed) return null
  if (live.block_number !== missed.block_number || live.is_deload || live.isCalibrationWeek || missed.is_deload || missed.isCalibrationWeek) return null
  if (live.days.some(d => trained(liveWeek, d.day))) return null
  const kept = live.days.filter(placedByHim)
  const copies = missed.days.map(copiedDay).filter((d): d is WorkoutDay => !!d && !kept.some(k => k.day === d.day))
  const days = [...overDaysBehind(copies, { ...live, days: live.days.filter(d => !placedByHim(d)) }, writable), ...kept]
  if (!days.some(d => writable(liveWeek, d.day) && copies.includes(d))) return null
  const next: MesocycleWeek = { ...live, days, coach_note: withNote(live, SMART_NOTES.repeatWeek(missed.week_number)) }
  return mesocycle.map(w => (w.week_number === liveWeek ? next : w))
}

/** About 40% fewer working sets (T11: 30-50%), never under 1, a main lift never under 2. */
export const EASIER_SET_SHARE = 0.6
const EASIER_RPE_CAP = 7

/** "RPE 7-8" -> "RPE 6-7": T11's deload stops 3 or more reps from failure (RPE 7 at most). */
export function easedIntensity(intensity: string | undefined): string | undefined {
  if (!intensity) return intensity
  return intensity.replace(/RPE\s*(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?/i, (all, a: string, b?: string) => {
    const lo = Number(a)
    const hi = b != null ? Number(b) : lo
    if (hi <= EASIER_RPE_CAP) return all
    const newHi = EASIER_RPE_CAP
    const newLo = Math.min(lo, newHi - 1)
    return newLo === newHi ? `RPE ${newHi}` : `RPE ${newLo}-${newHi}`
  })
}

export function easedSets(ex: Pick<Exercise, 'sets' | 'tier'>): number {
  if (ex.tier === 'tier_0_primer') return ex.sets
  const floor = ex.tier === 'tier_1_primary' ? 2 : 1
  return Math.max(Math.min(floor, ex.sets), Math.round(ex.sets * EASIER_SET_SHARE))
}

/** AN EASIER WEEK, from today: the rest of this week's sessions at fewer sets, the same weights, further from failure. */
export function easierWeek(mesocycle: readonly MesocycleWeek[], liveWeek: number, changeable: DayGuard): { weeks: MesocycleWeek[]; days: string[] } | null {
  const live = mesocycle.find(w => w.week_number === liveWeek)
  if (!live || live.is_deload || live.isCalibrationWeek) return null
  const days: string[] = []
  const nextDays = live.days.map(d => {
    if (!changeable(liveWeek, d.day) || d.exercises.length === 0) return d
    days.push(d.day)
    return { ...d, exercises: d.exercises.map(ex => ({ ...ex, sets: easedSets(ex), intensity: ex.tier === 'tier_0_primer' ? ex.intensity : easedIntensity(ex.intensity) })) }
  })
  if (days.length === 0) return null
  const next: MesocycleWeek = { ...live, days: nextDays, coach_note: withNote(live, SMART_NOTES.easierWeek) }
  return { weeks: mesocycle.map(w => (w.week_number === liveWeek ? next : w)), days }
}

/**
 * KEEP THE MAIN LIFTS, DROP THE EXTRAS, from today to the end of this week: warm-up, main lift, the second-tier
 * compounds and any rehab drill (`keep`) stay; isolation and finisher work goes. A day that would keep no lifting work
 * is left as it is.
 */
export function dropExtras(mesocycle: readonly MesocycleWeek[], liveWeek: number, changeable: DayGuard, keep: (ex: Exercise) => boolean): { weeks: MesocycleWeek[]; dropped: number; days: string[] } | null {
  const live = mesocycle.find(w => w.week_number === liveWeek)
  if (!live) return null
  let dropped = 0
  const days: string[] = []
  const nextDays = live.days.map(d => {
    if (!changeable(liveWeek, d.day) || d.exercises.length === 0) return d
    const kept = d.exercises.filter(ex => ex.tier === 'tier_0_primer' || ex.tier === 'tier_1_primary' || ex.tier === 'tier_2_secondary' || keep(ex))
    const lifting = kept.filter(ex => ex.tier !== 'tier_0_primer')
    if (lifting.length === 0 || kept.length === d.exercises.length) return d
    dropped += d.exercises.length - kept.length
    days.push(d.day)
    return { ...d, exercises: kept }
  })
  if (dropped === 0) return null
  const next: MesocycleWeek = { ...live, days: nextDays, coach_note: withNote(live, SMART_NOTES.dropExtras) }
  return { weeks: mesocycle.map(w => (w.week_number === liveWeek ? next : w)), dropped, days }
}

