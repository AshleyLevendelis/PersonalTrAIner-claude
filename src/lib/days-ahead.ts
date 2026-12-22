// ---------------------------------------------------------------------------
// WHAT IS COMING UP, SAID AHEAD (Ashley's brief, 25 Nov 2026: "still not proactive enough ... a great personal trainer
// feels like someone who has been watching your week, knows what you're doing next").
//
// The coach's reminders were written from almost nothing: "Today is a training day and nothing is logged yet." So the
// best a reminder could say was "are you ready for your session today?", the same words every training morning. The
// server cannot run the plan engine, so Home works these out from the plan it already holds and sends them ahead with
// the other facts (moment-facts.ts), keyed by DATE, so a server reading them tomorrow still knows which day is which:
//   - each of yesterday, today and tomorrow: the session's name, its main lift and that lift's weight, whether the
//     session is built around heavy leg work, and any hard leg-taxing class or sport on that weekday (the profile's
//     "other training");
//   - one pattern worth raising, from the same finders the chat reads (coach-patterns.ts): a stuck lift, "Too hard"
//     piling up, protein short three logged days running.
//
// WHAT COUNTS AS A CLASH is mine (CSCS), basis in BACKLOG: hard leg-dominant conditioning, running or combat sport on
// the same day as, or the day before, a session built around a heavy lower-body lift. That is where the interference
// effect and plain fatigue cost the most quality on the lift; the standard answer is strength first on the day and a
// trimmed accessory block, never a dropped main lift (his 13 Sep "protect the main lift" ruling for shortening).
// ---------------------------------------------------------------------------
import type { ConcurrentActivity, WorkoutDay } from './types'
import { getExerciseEntry } from './exercise-db'
import { formatLoad, isLowerBodyMovement, labelModeForEntry } from './load-prescription'
import { activityDays, activityCountsAsLoad } from './concurrent-activity'
import type { stuckLifts, lowProtein } from './coach-patterns'
import { bestOption, type OptionKey, type ProgressionRead } from './progression-options'
import type { BestReading } from './coach-voice'
import { bestFor } from './hold-best'
import type { PRMetric } from './pr-engine'

export interface DayBrief {
  /** The session's name ("Lower Body Strength"); null on a rest day. */
  session: string | null
  /** Its main lift, by name, when it carries a weight. */
  lift: string | null
  /** That lift's planned weight as every screen prints it ("85kg", "24kg per hand"). */
  weight: string | null
  /** The session is built around a heavy lower-body lift. */
  heavyLegs: boolean
  /** Hard, leg-taxing classes or sport on this day, in the person's own words ("Muay Thai"). */
  hardActivities: string[]
  /**
   * Those of them the plan put this day's heavy leg session WITH on purpose (his ruling 20 Dec 2026, "Heavy on class
   * days": a class that counts as training load, hard-days.ts). The same day is the plan, not a clash, so the morning's
   * clash message is never sent for it; the day AFTER such a class still is one. Absent on a day without heavy legs.
   */
  withHeavyLegsByDesign?: string[]
  /**
   * EVERY EXERCISE ON THE CARD (3 Dec 2026, "heavy squats" on a pull day): its name, movement pattern, primary muscles
   * and kit, so a reminder naming an exercise, a body part or a session type is checked against the whole card.
   */
  exercises?: CardExercise[]
}

export interface CardExercise { name: string; pattern: string | null; muscles: string[]; kit: string[] }

/** A day's exercises as the coach's check reads them (training-facts in reminder-writer.ts). */
export function cardExercisesOf(day: WorkoutDay | null | undefined): CardExercise[] {
  // A WARM-UP OR PREP DRILL licenses nothing (the lead's re-review, 3 Dec 2026): "glute bridge" in the warm-up is not a glute day.
  return (day?.exercises ?? []).filter(e => e.tier !== 'tier_0_primer').map(e => {
    const entry = getExerciseEntry(e.name)
    return { name: e.name, pattern: entry?.movement_pattern ?? null, muscles: entry?.primary_muscles ?? [], kit: entry?.equipment ?? [] }
  })
}

export type PatternAhead =
  // THE ONE BEST OPTION TRAVELS WITH THE FINDING (Builder E15, progression-options.ts): the reach-out says both, never
  // "there's a fix, want it?". `repsTop` and `lighter` are the numbers its sentence names.
  | { kind: 'stuck_lift'; lift: string; weight: string; sessions: number; option?: OptionKey; repsTop?: number; lighter?: string; easy?: 'step' | 'reps_first' | 'hold' }
  | { kind: 'too_hard'; times: number }
  | { kind: 'low_protein'; days: number }

export interface DaysAhead {
  /** The local date these were worked out on. */
  asOf: string
  /** Keyed by local date (YYYY-MM-DD). */
  days: Record<string, DayBrief>
  pattern: PatternAhead | null
  /**
   * THIS WEEK'S BESTS (25 Nov 2026, his "build the weekly review that says what moved"): up to two records beaten this
   * Monday-to-Sunday week, each named with its number the way every screen says a best (personalBest).
   */
  week?: { monday: string; bests: { lift: string; best: string }[] }
}

/** What a class or sport asks of the legs, read off the demands the coach mapped it onto. */
const LEG_TAXING = new Set(['knee_dominant', 'running', 'conditioning', 'striking', 'grappling'])
const COMBAT = new Set(['striking', 'grappling'])

/** A class or sport hard enough on the legs to cost a heavy lower-body session its quality. */
export function isLegTaxing(a: ConcurrentActivity): boolean {
  const demands = (a.movement_demands ?? []).filter(d => LEG_TAXING.has(d))
  if (demands.length === 0) return false
  // ONE RULE FOR HARD (the lead's review of 8893e70, item 3): the plan's own (activityCountsAsLoad), so an unstated effort
  // is read the same way here as in the plan.
  return demands.some(d => COMBAT.has(d)) || activityCountsAsLoad(a)
}

/** The day's brief. `weekday` is the full name ("Tuesday"), the spelling the profile's other training uses. */
export function dayBriefOf(day: WorkoutDay | null | undefined, weekday: string, activities: ConcurrentActivity[] | undefined): DayBrief {
  const hardActivities = (activities ?? [])
    .filter(a => activityDays([a]).has(weekday) && isLegTaxing(a))
    .map(a => a.name.trim())
    .filter(Boolean)
  const exercises = day?.exercises ?? []
  if (!day || exercises.length === 0) return { session: null, lift: null, weight: null, heavyLegs: false, hardActivities }
  const main = exercises.find(e => e.tier === 'tier_1_primary' && Number(e.suggested_load_kg) > 0)
  const entry = main ? getExerciseEntry(main.name) : undefined
  const heavyLegs = main
    ? !!entry && isLowerBodyMovement(entry)
    : /\b(?:leg|legs|lower)\b/i.test(day.focus ?? '')
  const byDesign = heavyLegs ? (activities ?? []).filter(a => activityDays([a]).has(weekday) && isLegTaxing(a) && activityCountsAsLoad(a)).map(a => a.name.trim()).filter(Boolean) : []
  return {
    session: day.focus || null,
    lift: main?.name ?? null,
    weight: main && entry ? formatLoad(Number(main.suggested_load_kg), labelModeForEntry(entry)).replace(/^~/, '') : null,
    heavyLegs,
    hardActivities,
    ...(byDesign.length > 0 ? { withHeavyLegsByDesign: byDesign } : {}),
    exercises: cardExercisesOf(day),
  }
}

/** The one pattern worth a message, the most actionable first: a stuck lift, then "Too hard" piling up, then protein. */
export function patternAheadOf(input: {
  stuck: ReturnType<typeof stuckLifts>
  /** The stuck lifts read against the plan (progression-reads.ts stuckLiftReads); absent, the bare stall rule stands. */
  reads?: ProgressionRead[]
  tooHard: number | null
  protein: ReturnType<typeof lowProtein>
}): PatternAhead | null {
  // READ AGAINST THE PLAN WHEN THE CALLER COULD (progression-reads.ts): a deload or testing week, a lift whose next session
  // already moves, or the plan holding it, is no message at all (his deload-week noon message, December 2026).
  if (input.reads) {
    const r = input.reads.find(x => x.stalled)
    const option = r ? bestOption(r) : null
    if (r && option) {
      return { kind: 'stuck_lift', lift: r.lift, weight: `${r.weightKg}kg`, sessions: r.sessions, option,
        ...(r.repsTop != null ? { repsTop: r.repsTop } : {}), ...(r.lighterKg != null ? { lighter: `${r.lighterKg}kg` } : {}),
        ...(r.easyMove === 'step' || r.easyMove === 'reps_first' || r.easyMove === 'hold' ? { easy: r.easyMove } : {}) }
    }
  } else {
    const s = input.stuck[0]
    if (s) return { kind: 'stuck_lift', lift: s.name, weight: `${s.weightKg}kg`, sessions: s.sessions }
  }
  if (input.tooHard != null) return { kind: 'too_hard', times: input.tooHard }
  if (input.protein) return { kind: 'low_protein', days: input.protein.days }
  return null
}

/** The Monday of a date's Monday-to-Sunday week, by the calendar. */
export function mondayOfDate(date: string): string {
  const d = new Date(`${date}T12:00:00`)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** A record as every screen says it: the kind travels with the number (his "a number never reaches a screen without its unit"). */
function readingOf(r: { metric: PRMetric; value: number; setReps?: number; hold?: boolean }): BestReading {
  if (r.metric === 'reps') return r.hold ? { kind: 'hold', seconds: r.value } : { kind: 'reps', reps: r.value }
  if (r.metric === 'added_load') return { kind: 'added_load', addedKg: r.value }
  return r.setReps ? { kind: 'best_set', weightKg: r.value, reps: r.setReps } : { kind: 'load', weightKg: r.value }
}

/** This week's bests, Monday to today, in Home's own order (loaded records first), at most two. */
export function weekBestsOf(prs: readonly { exerciseName: string; metric: PRMetric; value: number; setReps?: number; hold?: boolean; date: string }[], today: string): DaysAhead['week'] {
  const monday = mondayOfDate(today)
  const bests = prs
    .filter(r => r.date >= monday && r.date <= today && r.value > 0)
    .slice(0, 2)
    .map(r => ({ lift: r.exerciseName, best: bestFor(r.exerciseName, readingOf(r)) }))
  return { monday, bests }
}
