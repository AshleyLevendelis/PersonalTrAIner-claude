// ---------------------------------------------------------------------------
// SMARTER BLOCKS: WHAT EACH OFFER DOES TO THE PLAN (docs/plans/smart-blocks.md). Pure: the controller saves.
//
// Every function returns new weeks and never touches a day the caller's `changeable` guard refuses (a trained day, a
// day before today, a session moved and still owed). None of them prices a lift: today's card prices every lift off his
// LOG (progression-engine.ts, layoff.ts), so a copied week's printed weight is a starting point, as everywhere.
//
// WHAT THIS FILE DOES NOT DO, AND WHO DOES (the lead's review of 15 Dec 2026, HIGH 1): a copy is of weeks the plan held
// for him WHEN THEY WERE BUILT, and a ban, a lasting injury, a kit change, an ease-off or a lower ceiling added since is
// not in them. These functions are pure and copy only; the controller runs every written day through
// smart-blocks-stops.ts (the rebuild road's own hard stops, stopsOnKeptDays, the settle tail, the ceiling re-price and
// the late-pregnancy hold) before anything is saved or shown. Never save what these return without it.
// ---------------------------------------------------------------------------

import { lighterTypesDay } from './training-format'
import type { Exercise, MesocycleWeek, WorkoutDay } from './types'
import { getExerciseEntry } from './exercise-db'
import { isLastCarrierOfPattern } from './exercise-plan'

export type DayGuard = (weekNumber: number, dayName: string) => boolean

const placedByHim = (d: WorkoutDay): boolean => !!d.added_session || !!d.plannedActivity?.placed_by_person

/** A day as the PLAN had it: a session he added gives back what it replaced; a cardio session he placed is not copied. */
function planOwnDay(d: WorkoutDay): WorkoutDay | null {
  if (d.added_session) return d.added_session.prior ? { ...d.added_session.prior } : null
  if (d.plannedActivity?.placed_by_person) return null
  return d
}

/**
 * A COPIED EXERCISE IS A NORMAL BLOCK'S, NEVER A TESTING WEEK'S (the lead's review, MEDIUM 7). A full testing-week ramp
 * ('first') becomes a block start's ('block': still builds up to set 1); a LIGHT one (a beginner, a novice's spinal lift,
 * from 60) becomes no ramp at all, as a normal block start gives such a lifter (exercise-plan.ts withCalibrationRamp:
 * 'light' only on the testing week). The testing week's price markers go (find-your-weight, evidence already used), and
 * `priceFrom` (the same lift in the block's first ordinary week) replaces a testing-week price and its words.
 */
function copiedExercise(ex: Exercise, priceFrom?: Exercise): Exercise {
  const { block_hold_note: _hold, find_weight_price: _find, calibration_anchored_kg: _anchored, ramp_priced_max_kg: _priced, forecast_base: _base, ...rest } = ex
  const out: Exercise = { ...rest }
  if (rest.calibration_ramp === 'first') out.calibration_ramp = 'block'
  else if (rest.calibration_ramp === 'light') delete out.calibration_ramp
  if (!priceFrom) return out
  return {
    ...out,
    suggested_load_kg: priceFrom.suggested_load_kg,
    suggested_load: priceFrom.suggested_load,
    per_set_load: priceFrom.per_set_load,
    load_guidance: priceFrom.load_guidance,
    load_source: priceFrom.load_source,
    intensity: priceFrom.intensity,
  }
}

/** A day "make it easier" or the readiness check-in lightened, as the PLAN had it: each exercise the plan held takes its
 *  planned sets and effort again and both marks go (the lead's re-review, 15 Dec 2026), so a repeated week or block
 *  never copies one day's cut forward, nor a mark that would keep either phase from ever offering on the copy. */
function asPlannedDay(d: WorkoutDay): WorkoutDay {
  const from = d.lightened_from
  const out: WorkoutDay = from
    ? { ...d, exercises: d.exercises.map(ex => { const was = from.planned.exercises.find(e => e.name === ex.name); return was ? { ...ex, sets: was.sets, intensity: was.intensity } : ex }) }
    : { ...d }
  delete out.lightened_from
  delete out.lightened_today
  return out
}

function copiedDay(d: WorkoutDay, priceWeek?: MesocycleWeek): WorkoutDay | null {
  const own = planOwnDay(asPlannedDay(d))
  if (!own) return null
  const sameDay = priceWeek?.days.find(x => x.day === own.day)
  const priceOf = (name: string) => sameDay?.exercises.find(e => e.name === name) ?? priceWeek?.days.flatMap(x => x.exercises).find(e => e.name === name)
  return { ...own, exercises: own.exercises.map(e => copiedExercise(e, priceWeek ? priceOf(e.name) : undefined)) }
}

/** "Week 5 — Base (wk 1 of block 1)" -> "Week 9 — Base (wk 1 of block 2)": the week's number and its block's. */
function relabel(label: string, weekNumber: number, blockNumber?: number): string {
  const numbered = /^Week \d+/.test(label) ? label.replace(/^Week \d+/, `Week ${weekNumber}`) : label
  return blockNumber != null ? numbered.replace(/\bof block \d+/, `of block ${blockNumber}`) : numbered
}

export const SMART_NOTES = {
  repeatBlock: (block: number) => `This block repeats block ${block}: the same sessions, so the work you missed gets done before the plan steps up.`,
  repeatWeek: (week: number) => `This week repeats week ${week}'s sessions, which you missed, so nothing is skipped and nothing is doubled up.`,
  easierWeek: 'A lighter week: fewer sets at the same weights, stopping with 3 reps in the tank. Nothing to prove.',
  dropExtras: 'This week keeps your main lifts and drops the extras, so the sessions left are shorter.',
} as const

/**
 * ALREADY LIGHTER, READ ONE WAY BY BOTH PHASES (the lead's review of phase 2, item 3): a day carrying the "make it
 * easier" / readiness mark (lightened_today, lightened_from), or a week phase 1 eased or stripped of its extras, takes no
 * further cut from either side. Phase 1's easier week and drop-the-extras skip such a day; the readiness check-in offers
 * nothing on it. Two cuts stacked would take a tired day far below what either rule meant (CSCS: one dip, not two).
 */
export function dayAlreadyLightened(day: Pick<WorkoutDay, 'lightened_today' | 'lightened_from'> | null | undefined): boolean {
  return !!day && (!!day.lightened_today || !!day.lightened_from)
}
export function weekAlreadyEased(week: Pick<MesocycleWeek, 'coach_note'> | null | undefined): boolean {
  const note = week?.coach_note ?? ''
  return note.includes(SMART_NOTES.easierWeek) || note.includes(SMART_NOTES.dropExtras)
}

const withNote = (w: MesocycleWeek, note: string): string => (w.coach_note?.includes(note) ? w.coach_note : w.coach_note ? `${note} ${w.coach_note}` : note)
/** A copied testing week's own note ("find your weights") is not true of a normal week: the block's first ordinary week's note is. */
const copyNote = (w: MesocycleWeek, priceWeek: MesocycleWeek | undefined, note: string): string => (priceWeek ? withNote(priceWeek, note) : withNote(w, note))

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
  // A TESTING WEEK COPIED is priced and worded as the block's first ordinary week (MEDIUM 7).
  const ordinary = source.find(w => !w.isCalibrationWeek && !w.is_deload)
  const copies: MesocycleWeek[] = source.map((w, i) => {
    const weekNumber = firstNew + i
    const priceWeek = w.isCalibrationWeek ? ordinary : undefined
    const days = w.days.map(d => copiedDay(d, priceWeek)).filter((d): d is WorkoutDay => !!d)
    return {
      ...w,
      week_number: weekNumber,
      block_number: endedBlock + 1,
      label: relabel(priceWeek?.label ?? w.label, weekNumber, endedBlock + 1),
      isCalibrationWeek: false,
      coach_note: copyNote(w, priceWeek, SMART_NOTES.repeatBlock(endedBlock)),
      days: i === 0 ? overDaysBehind(days, starting, writable) : days,
    }
  })
  const before = mesocycle.filter(w => w.week_number < firstNew)
  const after = mesocycle.filter(w => w.week_number >= firstNew).map(w => ({
    ...w,
    week_number: w.week_number + shift,
    block_number: (w.block_number ?? 1) + 1,
    label: relabel(w.label, w.week_number + shift, (w.block_number ?? 1) + 1),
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
  const copies = missed.days.map(d => copiedDay(d)).filter((d): d is WorkoutDay => !!d && !kept.some(k => k.day === d.day))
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
  return intensity.replace(/RPE\s*(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?(?:, last set \d+)?/i, (all, a: string, b?: string) => {
    const lo = Number(a)
    const hi = b != null ? Number(b) : lo
    if (hi <= EASIER_RPE_CAP) return all.replace(/, last set.*/, '')
    const newHi = EASIER_RPE_CAP
    const newLo = Math.min(lo, newHi - 1)
    return newLo === newHi ? `RPE ${newHi}` : `RPE ${newLo}-${newHi}`
  })
}

/** The day's first lift on a session from the sheet is its main lift, whatever its own tier (a leg press, a hip thrust). */
export const leadsSession = (ex: { tier?: string; slot?: string; in_main_place?: boolean }): boolean => ex.tier === 'tier_1_primary' || (!!ex.slot && !!ex.in_main_place)

export function easedSets(ex: Pick<Exercise, 'sets' | 'tier' | 'slot' | 'in_main_place'>): number {
  if (ex.tier === 'tier_0_primer') return ex.sets
  const floor = leadsSession(ex) ? 2 : 1
  return Math.max(Math.min(floor, ex.sets), Math.round(ex.sets * EASIER_SET_SHARE))
}

/** AN EASIER WEEK, from today: the rest of this week's sessions at fewer sets, the same weights, further from failure. */
export function easierWeek(mesocycle: readonly MesocycleWeek[], liveWeek: number, changeable: DayGuard): { weeks: MesocycleWeek[]; days: string[] } | null {
  const live = mesocycle.find(w => w.week_number === liveWeek)
  if (!live || live.is_deload || live.isCalibrationWeek) return null
  const days: string[] = []
  const nextDays = live.days.map(d => {
    // A CLASS DAY (a format and no exercises) is a session too, and eases with the rest (P3d item F).
    const typed = lighterTypesDay(d)
    if (!changeable(liveWeek, d.day) || (d.exercises.length === 0 && typed === d)) return d
    days.push(d.day)
    // His jump block goes and his format comes shorter and easier (P3b, the lead's review item 4).
    return { ...typed, exercises: typed.exercises.map(ex => ({ ...ex, sets: easedSets(ex), intensity: ex.tier === 'tier_0_primer' ? ex.intensity : easedIntensity(ex.intensity) })) }
  })
  if (days.length === 0) return null
  const next: MesocycleWeek = { ...live, days: nextDays, coach_note: withNote(live, SMART_NOTES.easierWeek) }
  return { weeks: mesocycle.map(w => (w.week_number === liveWeek ? next : w)), days }
}

/**
 * KEEP THE MAIN LIFTS, DROP THE EXTRAS, from today to the end of this week: warm-up, main lift, the second-tier
 * compounds and any rehab drill (`keep`) stay; isolation and finisher work goes. A day that would keep no lifting work
 * is left as it is.
 *
 * NEVER (the lead's review, MEDIUM 4; CSCS: fewer sets, never a missing pattern, the pattern-floor ruling of 18 Sep 2026):
 *   - the week's LAST exercise covering a fundamental movement pattern (push, pull, hinge, squat, carry, rotation:
 *     isLastCarrierOfPattern, read over every exercise the week keeps: a day not changed counts only when `carries` says
 *     it does (trained, or still ahead), so a missed day gone by never covers a pattern for the week);
 *   - the goal's conditioning (an intervals prescription or a cardio move; a day's own cardio is kept with the day).
 * A superset half that loses its partner is repaired (label and its "alternate" rest) by the settle pass the controller
 * runs on every changed day (settle-week.ts clearOrphanedSupersetLabels), which also rebuilds the warm-up.
 */
const isConditioning = (ex: Exercise): boolean => ex.prescription_type === 'intervals' || getExerciseEntry(ex.name)?.mechanics_tier === 'cardio'

export function dropExtras(mesocycle: readonly MesocycleWeek[], liveWeek: number, changeable: DayGuard, keep: (ex: Exercise) => boolean, carries: DayGuard): { weeks: MesocycleWeek[]; dropped: number; days: string[] } | null {
  const live = mesocycle.find(w => w.week_number === liveWeek)
  if (!live) return null
  const byTier = (ex: Exercise) => ex.tier === 'tier_0_primer' || ex.tier === 'tier_1_primary' || ex.tier === 'tier_2_secondary' || keep(ex) || isConditioning(ex)
  // What each day would keep by tier alone; the days not changed keep everything, and cover a pattern only when trained
  // or still ahead (`carries`): a missed day gone by carries nothing.
  const kept = new Map<string, Exercise[]>()
  for (const d of live.days) {
    const open = changeable(liveWeek, d.day) && d.exercises.length > 0
    kept.set(d.day, open ? d.exercises.filter(byTier) : [...d.exercises])
  }
  const carrier = (day: WorkoutDay): Exercise[] => (changeable(liveWeek, day.day) && day.exercises.length > 0) || carries(liveWeek, day.day) ? (kept.get(day.day) ?? []) : []
  // THE PATTERN FLOOR, over the whole week: an extra whose pattern nothing kept carries stays.
  for (const d of live.days) {
    if (!changeable(liveWeek, d.day) || d.exercises.length === 0) continue
    for (const ex of d.exercises) {
      const k = kept.get(d.day)!
      if (k.includes(ex)) continue
      const week = [...live.days.flatMap(carrier), ex].map(e => getExerciseEntry(e.name))
      if (isLastCarrierOfPattern(week, week.length - 1)) kept.set(d.day, d.exercises.filter(e => k.includes(e) || e === ex))
    }
  }
  let dropped = 0
  const days: string[] = []
  const nextDays = live.days.map(d => {
    if (!changeable(liveWeek, d.day)) return d
    // A CLASS DAY (a format and no exercises) keeps its session, shorter and easier (P3d item F); and a day with no extra
    // to drop still eases the format it holds.
    const typed = lighterTypesDay(d)
    if (d.exercises.length === 0) { if (typed === d) return d; days.push(d.day); return typed }
    // A jump block is an extra too (P3b, the lead's review item 4): kept only while the day keeps nothing else.
    const k = kept.get(d.day)!.filter(ex => !ex.jump_block)
    const lifting = k.filter(ex => ex.tier !== 'tier_0_primer')
    if (lifting.length === 0) return d
    if (k.length === d.exercises.length) { if (typed === d) return d; days.push(d.day); return typed }
    dropped += d.exercises.length - k.length
    days.push(d.day)
    return { ...lighterTypesDay(d), exercises: k }
  })
  if (dropped === 0 && days.length === 0) return null
  const next: MesocycleWeek = { ...live, days: nextDays, coach_note: withNote(live, SMART_NOTES.dropExtras) }
  return { weeks: mesocycle.map(w => (w.week_number === liveWeek ? next : w)), dropped, days }
}
