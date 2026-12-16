// ---------------------------------------------------------------------------
// HARD DAYS, ONE READER (Builder B5, 12 Dec 2026; the coaching rulebook's C6, his 11 Dec approval of Decision 8; CSCS,
// mine: docs/plans/b5-batch2.md A and B).
//
// THE RULE: no more than three hard days a week, counting hard sport, hard intervals and heavy leg strength, and never two
// hard days in a row (the week read round, Sunday to Monday). With two or more hard sport days a week the app adds no hard
// cardio at all; with none or one, one quality session, a full day clear of the hard sport.
//
// WHAT COUNTS AS HARD, read once here for the plan, the coach's conditioning week and the scorer:
//   - a HARD SPORT DAY: a day of an activity the app already counts as training load (concurrent-activity.ts
//     activityCountsAsLoad: stated hard, or combat more than twice a week, or an unrated row by the old rule). One
//     definition, his 11 Dec "a sport costs a notch only when HARD"; the app cannot read a session's own RPE;
//   - an APP-PRESCRIBED HARD SESSION: a planned cardio or conditioning entry at RPE 7 or more (intervals, a HIIT circuit,
//     rowing intervals, a run's quality session);
//   - a HEAVY LEG DAY: the day's main lift is a lower-body compound (squat, hinge or single-leg pattern), outside a deload.
//
// WHAT THE APP MAY CHANGE: only the hard work it ADDED (its cardio days and its goal conditioning). Lifting days and sport
// days are his; a heavy leg day next to a hard class is left as he chose. An added session ON a heavy leg day adds no
// hard day and is kept (hard work together); one on a hard sport day never is (the class-day reorder already moves heavy days
// off class days where it can). An added hard session that would make a fourth hard day, or sit next to another hard
// day, is eased to an easy aerobic session of the same length, said in its own line. A run is running.ts's (a running
// goal's quality session is counted, never eased here).
// ---------------------------------------------------------------------------
import type { ConcurrentActivity, PlannedActivity, RecommendedCardio, WorkoutDay } from './types'
import { activityCountsAsLoad, activityDays } from './concurrent-activity'
import { getExerciseEntry } from './exercise-db'
import { easedFormat, formatActivity, formatHow, formatRounds, formatStations } from './training-format'
// A run's activity names (running.ts RUN_ACTIVITY and its walk-run), read here by name because running.ts imports
// cardio-days.ts, which imports this file (test:hard-days holds the two equal).
export const RUN_NAMES: readonly string[] = ['Run', 'Walk-run']
const isRunDay = (d: Pick<WorkoutDay, 'plannedActivity'>) => RUN_NAMES.includes(d.plannedActivity?.activity ?? '')

export const HARD_DAYS_A_WEEK = 3
/** An app-prescribed session at or above this effort is hard work. */
export const HARD_SESSION_RPE = 7

const WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
export const dayIndex = (day: string) => WEEK.findIndex(d => d.slice(0, 3) === String(day).trim().toLowerCase().slice(0, 3))
const next = (i: number) => (i + 1) % 7
const prev = (i: number) => (i + 6) % 7

/** The weekdays (0 Monday .. 6 Sunday) of his hard sport. */
export function hardSportDays(activities: readonly ConcurrentActivity[] | null | undefined): Set<number> {
  const out = new Set<number>()
  for (const a of activities ?? []) {
    if (!activityCountsAsLoad(a)) continue
    for (const d of activityDays([a])) { const i = dayIndex(d); if (i >= 0) out.add(i) }
  }
  return out
}

const LOWER_MAIN = new Set(['knee_dominant', 'hip_hinge', 'single_leg'])

/** A heavy leg day: its main lift (the tier-1 slot, else the first compound) is a lower-body compound, outside a deload. */
export function isHeavyLegDay(day: Pick<WorkoutDay, 'exercises'>, isDeload = false): boolean {
  if (isDeload) return false
  const main = day.exercises.find(e => e.tier === 'tier_1_primary')
    ?? day.exercises.find(e => { const t = getExerciseEntry(e.name)?.mechanics_tier; return t === 'tier1_compound' || t === 'tier2_compound' })
  const entry = main ? getExerciseEntry(main.name) : undefined
  return !!entry && (entry.mechanics_tier === 'tier1_compound' || entry.mechanics_tier === 'tier2_compound') && LOWER_MAIN.has(entry.movement_pattern)
}

const hardSession = (s: { targetRpe?: number | null } | null | undefined) => (s?.targetRpe ?? 0) >= HARD_SESSION_RPE

/** A session HE placed on the day himself (not the app's suggestion he accepted): his, counted, never eased. */
const hisPlaced = (day: Pick<WorkoutDay, 'plannedActivity'>) => !!day.plannedActivity?.placed_by_person && !day.plannedActivity.app_suggested

/** The hard work the APP added to a day, if any (a run is counted but is never the app's to ease; nor is a session he
 *  placed himself). */
function addedHard(day: WorkoutDay): 'planned' | 'conditioning' | null {
  if (hardSession(day.plannedActivity) && !isRunDay(day) && !hisPlaced(day)) return 'planned'
  if (day.recommendedCardio && !day.recommendedCardio.is_filler && hardSession(day.recommendedCardio)) return 'conditioning'
  return null
}

/**
 * IS THIS PLAN DAY HARD (B5e, the lead's review F6: ONE definition for the plan, the coach's conditioning week and every
 * road that places hard work after generation): heavy legs outside a deload, or a planned session (cardio, a run, an
 * interval day, his own or the app's) at RPE 7+, or post-lift conditioning at RPE 7+ (never the optional filler).
 */
export function isHardPlanDay(d: Pick<WorkoutDay, 'exercises' | 'plannedActivity' | 'recommendedCardio'>, isDeload = false): boolean {
  return isHeavyLegDay(d, isDeload) || hardSession(d.plannedActivity) || (!!d.recommendedCardio && !d.recommendedCardio.is_filler && hardSession(d.recommendedCardio))
}

/** Every hard weekday of this week, his and the app's. */
export function hardDaysOf(days: readonly WorkoutDay[], activities: readonly ConcurrentActivity[] | null | undefined, isDeload = false): Set<number> {
  const out = hardSportDays(activities)
  for (const d of days) {
    const i = dayIndex(d.day)
    if (i < 0) continue
    if (isHardPlanDay(d, isDeload)) out.add(i)
  }
  return out
}

/** Where the week breaks the budget: more than three hard days, or two hard days in a row (named by the later day). */
export function hardDayFaults(hard: ReadonlySet<number>): { over: boolean; backToBack: number[] } {
  return { over: hard.size > HARD_DAYS_A_WEEK, backToBack: [...hard].filter(i => hard.has(prev(i))).sort((a, b) => a - b) }
}

const EASED_LINE = 'Kept easy this week: your week already has its hard days, and two hard days in a row cost more than they give.'
const EASY_RPE = 4

// HIS FORMAT IS KEPT WHEN IT IS EASED (phase 3, workout-types.ts; CSCS, mine): a circuit, HIIT or class he picked becomes
// the same stations at an easy, conversational pace (RPE 5), never "Steady cardio": the week stays inside its hard days
// and the training he enjoys is still the training he gets.
const FORMAT_EASY_RPE = 5
export function easedPlanned(p: PlannedActivity): PlannedActivity {
  if (p.format) {
    const f = easedFormat(p.format)
    return { ...p, duration: f.minutes, targetRpe: FORMAT_EASY_RPE, rounds: formatRounds(f), format: f, reason: `${formatStations(f)} ${formatHow(f)} ${EASED_LINE}` }
  }
  return { activity: 'Steady cardio', duration: p.duration, targetRpe: EASY_RPE, reason: `${p.duration} minutes at a pace you could hold a conversation at. ${EASED_LINE}` }
}
export function easedConditioning(c: RecommendedCardio): RecommendedCardio {
  if (c.format) {
    const f = easedFormat(c.format)
    return { ...c, activity: formatActivity(f), duration: f.minutes, targetRpe: FORMAT_EASY_RPE, format: f, reason: `${formatHow(f)} ${EASED_LINE}` }
  }
  return { ...c, activity: 'Easy Cycling or Incline Walk — conversational pace: you can talk in full sentences', targetRpe: EASY_RPE, reason: EASED_LINE }
}

/**
 * The week inside the budget: each hard session the app added is kept only where it leaves at most three hard days and
 * none next to another; else it is eased. His sport and lifting days are read first (they are his), then the app's
 * hard sessions in weekday order, earliest kept first. Pure: returns new day objects where it changed one.
 */
export function withinHardDayBudget(days: WorkoutDay[], activities: readonly ConcurrentActivity[] | null | undefined, isDeload = false,
  /** A road placing hard work after generation names the days it may change (B5e F6: a trained day, one he is in, one
   *  before the date asked for or one he placed is never rewritten): any other day's hard work counts as fixed. */
  mayChange: (dayName: string) => boolean = () => true): WorkoutDay[] {
  const sport = hardSportDays(activities)
  const fixed = new Set(sport)
  for (const d of days) {
    const i = dayIndex(d.day)
    if (i < 0) continue
    if (isHeavyLegDay(d, isDeload) || (hardSession(d.plannedActivity) && (isRunDay(d) || hisPlaced(d))) || (addedHard(d) && !mayChange(d.day))) fixed.add(i)
  }
  const kept = new Set(fixed)
  const order = days.map((d, k) => ({ d, k, i: dayIndex(d.day) })).filter(x => x.i >= 0 && addedHard(x.d)).sort((a, b) => a.i - b.i)
  const out = [...days]
  for (const { d, k, i } of order) {
    // ON A DAY ALREADY HARD (heavy legs) it adds no hard day: hard work kept together, the easy days kept easy (sound
    // practice). Never on a hard SPORT day (the rulebook's quality session is a full day clear of the sport). Else it
    // must be a fourth day at most and next to no other hard day.
    const fits = !sport.has(i) && (kept.has(i) || (!kept.has(prev(i)) && !kept.has(next(i)) && kept.size < HARD_DAYS_A_WEEK))
    if (fits) { kept.add(i); continue }
    const kind = addedHard(d)
    out[k] = kind === 'planned' ? { ...d, plannedActivity: easedPlanned(d.plannedActivity!) } : { ...d, recommendedCardio: easedConditioning(d.recommendedCardio!) }
  }
  return out
}

/**
 * THE BUDGET OVER A WHOLE PLAN, for a road that places or moves hard work AFTER generation (B5e F6: the coach's
 * "Add these to my plan", a session edit's settle, a rebuild's splice). Each listed week is put inside the budget with its
 * own deload flag; weeks not listed, and days `mayChange` refuses, are left exactly as they are. Returns the same week
 * object where nothing changed.
 */
export function plansWithinHardDayBudget<W extends { week_number: number; is_deload?: boolean; days: WorkoutDay[] }>(weeks: W[], activities: readonly ConcurrentActivity[] | null | undefined,
  weekNumbers: ReadonlySet<number> | null, mayChange: (weekNumber: number, dayName: string) => boolean = () => true): W[] {
  return weeks.map(w => {
    if (weekNumbers && !weekNumbers.has(w.week_number)) return w
    const days = withinHardDayBudget(w.days, activities, !!w.is_deload, d => mayChange(w.week_number, d))
    return days.every((d, i) => d === w.days[i]) ? w : { ...w, days }
  })
}
