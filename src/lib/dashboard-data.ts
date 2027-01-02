// ---------------------------------------------------------------------------
// VISION-ARCHITECTURE.md §5 — the dashboard's one aggregator. "The Dashboard
// owns no number" — every field here is read (or computed by a pure helper)
// from a source that already exists elsewhere: exercise_set_logs (via
// useActiveSession's already-fetched today-logs + getRecentLogs/
// getRecentCardioLogs for the streak window), meal_events (via
// getTodayLedger), daily_metrics (via getWeighInPicture), the mesocycle
// (phase/today's/tomorrow's WorkoutDay), the memory store (goals), and the
// PR cache (getPRCache). Nothing here writes; this module is read-only by
// construction, matching §5.1's rule.
// ---------------------------------------------------------------------------

import { lifterContextOf } from './lifter-context'
import { getTodayLedger, getEatenProteinByDate, type MealMacros } from './meal-store'
import { getRecentLogs, getRecentCardioLogs } from './daily-tracking'
import { effortForRpe, effortLabel } from './cardio-effort'
import { getCardioLogsForDateMerged } from './cardio-log-store'
import { sessionSetCount } from './session-count'
import { isPlanSet, withOwnMarks } from './own-day'
import { getWeighInPicture, getEarliestWeightKg } from './nutrition-targets'
import { getTotalForDate as getWaterTotalForDate } from './water-store'
import { getPRCache, getRecordsBeaten, refreshPRCacheFromDB, type PRMetric, type RecordBeaten } from './pr-engine'
import { formatLoad, labelModeForEntry, loadUnitWords, isPerSideLoad, type LoadLabelMode } from './load-prescription'
import { getExerciseEntry } from './exercise-db'
import { isTimedHold } from './hold-best'
import { isMainLiftSlot } from './mesocycle-edit'
import { todaysCardRows, cardGoalReps } from './todays-card-weights'
import { breakDayKg, layoffStatus, NO_LAYOFF, type LayoffStatus } from './layoff'
import { getLastWorkingSessionDate } from './set-log-store'
import { getDoubleProgressionRecommendation } from './progression-engine'
import { getActiveGoals } from './memory-store'
import { weeksOnPlan, WEEKS_LOOKED_BACK, type WeeksOnPlan } from './consistency'
import { computeWeightTrend, type WeightTrendResult } from './weight-trend'
import { selectCoachTipWithKey, eligibleCoachTips, type CoachTipContext, type SelectedCoachTip } from './coach-tips'
import { weekVolume } from './week-volume'
import { expectedByNow, paceClock } from './pace'
import { computeConsistency, type ConsistencyScore } from './consistency-score'
import { getActiveMesocycleWeek } from './calculations'
import { planDaysForDate } from './plan-week'
import { getLocalDateString } from './dev-clock'
import { prescriptionLine } from './activity-day'
import { supabase } from './supabase'
import type { UserProfile, MacroTargets, WorkoutDay, MesocycleWeek, ExerciseSetLog } from './types'
import { dayLengthParts, formatDayLength } from './session-duration'
import { readBorrowedDay } from './borrowed-day'
import { honestSessionMinutes } from './session-derive'
import type { DaysAhead } from './days-ahead'
import { dayHasSession } from './day-verbs'
import { sessionForDate, addDays, dayNameOf, daysBetween, type SessionMove } from './session-move'
import { readTrainingWeeksBack, tallyWeek, dayCountsTowardWeek, dayCountsAsDone, type TrainingWeekDay } from '@/hooks/useTrainingWeek'

/**
 * 'unknown' IS NOT 'rest', and conflating them is the defect this value
 * exists to stop. Home's aggregate runs as soon as the active session is
 * ready, which on a cold load is BEFORE App.tsx's plan read resolves
 * (App.tsx:111,138 hold [] until then) — so `todayWorkoutDay` was undefined,
 * `isRestDay` was true, and Home announced a rest day, with no Start button,
 * on a day she was due to train. Measured 8 Sep 2026: with the plan landing
 * at 1.2s, Home still read "Rest day" at 6.8s while its own week strip beside
 * it had corrected to four sessions.
 *
 * A trainee without a plan cannot reach this screen (App keeps them in
 * onboarding), so an absent plan here always means "not yet", never "none".
 */
export type SessionStatus = 'rest' | 'not_started' | 'in_progress' | 'done' | 'unknown' | 'moved'

export interface TodaySession {
  status: SessionStatus
  focus: string | null
  exerciseNames: string[]
  setsLogged: number
  setsPlanned: number
  /**
   * The session at a glance, replacing three truncated names of six.
   *
   * "Prone Y-T Raises · Trap Bar Deadlift · Chest Dips · +3 more" told you
   * almost nothing you could act on: the names were clipped, the count was
   * buried in "+3 more", and the two facts that decide whether you can train
   * right now — how long it takes and what the top set is — were absent.
   * Every value here was already in the plan; none of it was surfaced.
   */
  exerciseCount: number
  /**
   * Whole minutes of the session's WORK, from the same estimator the time cap
   * and the audit use. The optional stretch on the end is not in this number
   * since 9 Oct 2026 — it is in `sessionLength`, said as optional.
   */
  estimatedMinutes: number | null
  /**
   * The day's length as every screen prints it — "~22 min · + 15 optional" —
   * from dayLengthParts/formatDayLength, the one helper the programme list
   * and the Exercise tab's header also read. Null where there is no session.
   */
  sessionLength: string | null
  /** Minutes still to go, once sets have been logged. Null before that. */
  minutesLeft: number | null
  /** The session's main lift where it carries a weight, else its heaviest external load (byLead) — see leadLiftPhrase for how it is said. */
  leadLift: LeadLift | null
  /**
   * A day the plan schedules with no lifting (active recovery): its cardio in the plan's words, so Home names the day
   * as the plan does instead of calling it a rest day (2 Nov 2026; whole-app test §4). Rest status only.
   */
  recoveryLine?: string | null
  /**
   * Set when today's session has been MOVED to another day ("I'll do it
   * tomorrow") — status is 'moved', focus names what left, and nothing else is
   * on offer. The first version kept the session on screen under this line,
   * copying the swapped day; Ashley, 8 Sep 2026: "it didnt move my workout."
   * A moved session leaves today. The Exercise tab draws the same rule.
   */
  movedTo?: { date: string; dayName: string } | null
  /** Set when today IS the day another session was moved onto — where it came from. */
  movedFrom?: { date: string; dayName: string } | null
  /**
   * Today's session is an ACTIVITY the plan prescribes — the starting-out plan's walk — rather
   * than exercises. It is a session, not a rest day (user test 8 Oct 2026, finding 19: Home said
   * "Rest day · 0 of 0 sessions done" while the Exercise tab said the walk was today's session).
   */
  activity?: { minutes: number; effort: string | null; /** The plan's own effort number, for a log that counts as this session. */ rpe?: number | null } | null
}

export interface LeadLift {
  name: string
  /** What the plan prescribes, in the implement's own terms (one dumbbell of a pair, or the bar). */
  kg: number
  /** How that number is counted — per hand, per leg, or the whole load. Never printed as a bare "kg". */
  labelMode: LoadLabelMode
  /** The heaviest working set actually logged on it today, or null when it has not been lifted yet. */
  loggedKg: number | null
}

/**
 * "Barbell Bench Press" -> "Bench". The glance line has one line of a phone's
 * width to carry three facts. Every key is a name the catalogue really has
 * (test:what-a-pr-is checks each one): three of the eight that stood in
 * Dashboard.tsx matched nothing — "Romanian Deadlift" for the catalogue's
 * "Romanian Deadlifts", and two lifts the catalogue does not hold — so they
 * fell to the full name, lower-cased ("romanian deadlifts from 16 kg").
 */
export const LIFT_SHORT_NAME: Record<string, string> = {
  'Barbell Bench Press': 'Bench',
  'Barbell Squats': 'Squat',
  'Deadlifts': 'Deadlift',
  'Trap Bar Deadlift': 'Trap bar',
  'Overhead Press': 'Overhead press',
  'Romanian Deadlifts': 'RDL',
}

/**
 * Home's lift line (L9, 9 Oct 2026). It read "romanian deadlifts from 16 kg"
 * after 30 per hand had been logged: the name lower-cased, a per-hand figure
 * under a bare "kg", and the PLAN's number quoted over a session that had
 * already happened.
 *
 * - The name as the catalogue writes it, or a short form of it.
 * - The unit from the one formatter ("16kg per hand"), never hand-rolled.
 * - What was LIFTED once it has been ("… 30kg per hand today"); the plan's
 *   figure before that. A finished session whose lead lift was never logged
 *   says nothing about it — the plan's number there would describe work that
 *   did not happen.
 * - No "next": the app knows the heaviest lift, not the running order.
 */
/**
 * WHAT TO CALL A SESSION THE PLAN DID NOT HAVE — work logged on a rest day
 * with no borrowed session behind it: its first lift, and how many more.
 */
function loggedSessionFocus(exerciseNames: string[]): string {
  if (exerciseNames.length === 0) return 'Extra session'
  return exerciseNames.length === 1 ? exerciseNames[0] : `${exerciseNames[0]} + ${exerciseNames.length - 1} more`
}

/**
 * HOME'S GREETING, by the app's own clock. Run 5 of the live test (11 Oct
 * 2026): at 00:13 Home said "Morning, Sam". Midnight to five is nobody's
 * morning, so those hours get a neutral "Hi". The words are Ashley's to
 * change (recorded in BACKLOG); the hour bands are what this pins.
 */
export function homeGreeting(hour: number, firstName: string): string {
  const period = hour < 5 ? 'Hi' : hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening'
  return firstName ? `${period}, ${firstName}` : period
}

/**
 * WHICH LIFT HOME NAMES (18 Nov 2026, phone walk): the day's MAIN lift where it carries a weight, else the heaviest
 * thing moved. A Squat & Carry day read "7 exercises · Calf Raises from ~40kg" because the calf raise was the biggest
 * number on the card; the session is built around the Front Squat. A sort order, so it is one line to ask about.
 */
export function byLead(a: { main: boolean; moved: number }, b: { main: boolean; moved: number }): number {
  return (Number(b.main) - Number(a.main)) || (b.moved - a.moved)
}

export function leadLiftPhrase(lead: LeadLift, status: TodaySession['status']): string | null {
  const name = LIFT_SHORT_NAME[lead.name] ?? lead.name
  if (lead.loggedKg != null) return `${name} ${formatLoad(lead.loggedKg, lead.labelMode).replace(/^~/, '')} today`
  if (status === 'done') return null
  const planned = formatLoad(lead.kg, lead.labelMode)
  return status === 'in_progress' ? `${name} ${planned}` : `${name} from ${planned}`
}

export interface PhaseContext {
  weekNumber: number
  totalWeeks: number
  phaseLabel: string | null
  phaseFocus: string | null
  isDeload: boolean
  isCalibrationWeek: boolean
}

export interface RecentPR {
  exerciseName: string
  // NO `weightKg`. It was "kept for callers that only ever meant external
  // load" and four sentence builders reached for it, printing "at 0kg" for a
  // reps record. Removing the field is what makes that unwritable.
  /** What this record IS. Home must branch on it: a reps figure rendered
   * into a kilogram slot reads as a weight, and looks correct. */
  metric: PRMetric
  /** The number to show, in the metric's own units. */
  value: number
  /** A best the estimate found: the reps of that set, shown with `value` as the whole set. */
  setReps?: number
  /** A timed hold (the catalogue prescribes it by time): `value` is seconds (device test, 29 Nov 2026, B10). */
  hold?: true
  /** How its kilos are counted (" per hand"), when not a whole load: the unit travels with the number (22 Dec 2026). */
  unit?: string
  /** The record it beat, in the same units (for `setReps`, the heaviest weight before it). */
  previous?: number
  date: string
}

/**
 * Home's "Recent PRs", from the records that were actually BEATEN (9 Oct 2026).
 *
 * This took every PR-cache entry dated in the last week — and on somebody's
 * first week that is every exercise they logged, in database order, so the
 * list led with the session's warm-up moves and held no loaded lift at all.
 * A first log is a baseline and movement prep holds no record (pr-engine).
 * What is left is ordered as a coach would read it out: weight on the bar or
 * the belt before bodyweight reps, the bigger improvement first, then the
 * newer. One line per lift.
 */
export function pickRecentPRs(beaten: RecordBeaten[], todayStr: string): RecentPR[] {
  const perLift = new Map<string, RecordBeaten>()
  for (const r of beaten) {
    const age = daysAgo(r.date, todayStr)
    if (age < 0 || age > 7) continue
    const held = perLift.get(r.exerciseName)
    // A loaded record over a reps one, else the newer.
    const loadedFirst = held ? Number(r.metric !== 'reps') - Number(held.metric !== 'reps') : 1
    if (!held || loadedFirst > 0 || (loadedFirst === 0 && r.date >= held.date)) perLift.set(r.exerciseName, r)
  }
  const gain = (r: RecordBeaten) => (r.value - r.previous) / r.previous
  return [...perLift.values()]
    .sort((a, b) =>
      Number(b.metric !== 'reps') - Number(a.metric !== 'reps')
      || gain(b) - gain(a)
      || b.date.localeCompare(a.date))
    .map(r => ({ exerciseName: r.exerciseName, metric: r.metric, value: r.value, previous: r.previous, ...(r.setReps ? { setReps: r.setReps } : {}), ...(r.metric === 'reps' && isTimedHold(r.exerciseName) ? { hold: true as const } : {}), ...(r.metric === 'load' && loadUnitWords(r.exerciseName) ? { unit: loadUnitWords(r.exerciseName) } : {}), date: r.date }))
}

export interface WeightSeriesPoint {
  date: string
  kg: number
}

export interface DashboardData {
  today: string
  dayName: string
  session: TodaySession
  /** Null while the plan has not arrived — the row is dropped rather than guessed at. */
  tomorrowLabel: string | null
  /**
   * Tomorrow, structured, for the session hero's glance line (design handoff
   * 2a moved "Tomorrow" from its own row into that line). Null while the plan
   * is unknown, for the same reason tomorrowLabel is.
   */
  /**
   * WHAT IS COMING UP (25 Nov 2026, his "not proactive enough"): yesterday's, today's and tomorrow's briefs and one
   * pattern, sent ahead so the coach's reminders can say something specific (days-ahead.ts). Null when the plan is unknown.
   */
  ahead?: DaysAhead | null
  tomorrow: { rest: true } | { rest: false; focus: string; /** Work minutes, the estimator today's length uses. Absent on a cached day from before 31 Oct. */ minutes?: number | null } | null
  /** Every coach tip true today, the day's pick first — the Home note rotates through them (2a). */
  coachTips: SelectedCoachTip[]
  /** Records beaten TODAY, ranked like recentPRs — the "Done" panel's PR row and count (2a). */
  prsToday: RecentPR[]
  /** Training minutes of today's session, only once it was finished (the column defaults to 45 before that). */
  sessionMinutes: number | null
  /**
   * Working sets logged this calendar week so far, and last week over the SAME
   * days (Mon..same weekday) — never a part week against a whole one (2a's
   * "Volume this week"). Warm-ups and drops are not volume (getRecentLogs).
   */
  volume: { thisWeek: number; lastWeekSoFar: number }
  coachTip: string | null
  /** Which rule produced coachTip — drives the bubble's reply chips. */
  coachTipKey: string | null
  /** Null when nothing measurable has happened yet this plan week — a 0% would read as a verdict rather than an absence. */
  consistency: ConsistencyScore | null
  caloriesEaten: number
  caloriesTarget: number
  proteinEaten: number
  proteinTarget: number
  /** Meals accounted for today (eaten, or said skipped): the phone's evening food test, read by the chat's moments. */
  mealsAccountedToday: number
  carbsEaten: number
  carbsTarget: number
  fatEaten: number
  fatTarget: number
  /**
   * False when the trainee has no body metrics on record, so the four
   * *Target numbers above are placeholders and MUST NOT be rendered.
   *
   * The absence doctrine (MissingBodyMetricsNotice): "Deliberately NOT here:
   * a placeholder figure, a dash standing in for a real number, a population
   * average... The rule is an absence, stated plainly." The zeroes are only
   * here because getTodayLedger needs a target shape to compute what was
   * EATEN, which is a real number either way; this flag is what stops "of 0
   * kcal" reaching a screen.
   */
  hasNutritionTargets: boolean
  weightTrend: WeightTrendResult | null
  /** Oldest-first — for the Home trend chart (tab-restructure). Same source as weightTrend (getWeighInPicture), just re-mapped/re-ordered for charting rather than averaging. */
  weightSeries: WeightSeriesPoint[]
  /** The active body_weight_kg goal's target, if one exists — drawn as a reference line on the Home trend chart. Null when no goal has been set (no UI existed to set one before this; chat's record_goal was the only path). */
  weightGoalKg: number | null
  /** Where she started: the weight given at sign-up, or the first weigh-in ever when none was given. What "since you started" is measured from — never the first row of the 14 the chart happens to hold. */
  startingWeightKg: number | null
  recentPRs: RecentPR[]
  /** His 13 Nov 2026 ruling: weekly consistency in place of the streak. Null when the weeks could not be read. */
  weeksOnPlan: WeeksOnPlan | null
  /** This week's sessions, Monday to Sunday, as the strip counts them: the weekly review's one number. */
  weekSessions: { done: number; planned: number } | null
  whatsLeftLine: string | null
  phase: PhaseContext | null
  /** Tab restructure — Home's calorie/water tiles are read-only nav tiles into Nutrition; the read itself still belongs here (the one aggregator), not in Dashboard.tsx, which no longer imports water-store at all. */
  waterMl: number
  waterTargetMl: number
}

const KNOWN_LIFT_FIELD: Record<string, keyof Pick<UserProfile, 'known_squat_kg' | 'known_bench_kg' | 'known_deadlift_kg'>> = {
  'Barbell Squats': 'known_squat_kg',
  'Barbell Bench Press': 'known_bench_kg',
  'Deadlifts': 'known_deadlift_kg',
}

function findWorkoutDay(days: WorkoutDay[], dayName: string): WorkoutDay | undefined {
  return days.find(d => d.day === dayName)
}

function daysAgo(dateStr: string, todayStr: string): number {
  return daysBetween(dateStr, todayStr)
}

export interface LoadDashboardDataInput {
  profile: UserProfile
  /** The profile the exercise card is given (running ease-offs laid over it), and whether that read landed: Home's lift
   *  line reads today's weight as the card does (22 Dec 2026). Absent: `profile`, and a calibration ramp stands down. */
  cardProfile?: UserProfile
  adaptationsKnown?: boolean
  /**
   * Null when the trainee declined a body metric, so no calorie/protein
   * target can be computed. NOT a reason to withhold the whole dashboard —
   * the training half of this payload doesn't depend on it at all. See
   * hasNutritionTargets below.
   */
  macros: MacroTargets | null
  /** Flat week-1 plan — used as the day-of-week SCHEDULE pattern (which weekdays are training days) for both the streak and rest-day detection. */
  exercisePlan: WorkoutDay[]
  mesocycle: MesocycleWeek[]
  /**
   * One-off session moves touching this week, from useTrainingWeek — the same
   * fact the week strip draws its arrow from, so Home and the strip cannot
   * disagree about which day holds today's session.
   */
  moves?: SessionMove[]
  planCreatedAt?: string
  /** Today's already-fetched logs from useActiveSession — avoids a second independent fetch/race with the Exercise tab. */
  todayLogs: ExerciseSetLog[]
  liveWeek: number
  dayName: string
  todayStr: string
  /** Real Date for "tomorrow" resolution — respects the dev clock via the caller (getAppNow). */
  now: Date
}

/** How long Home waits for the card's number on a stuck lift. */
const CARD_GOAL_BUDGET_MS = 1500

export async function loadDashboardData(input: LoadDashboardDataInput): Promise<DashboardData> {
  const { profile, macros, exercisePlan, mesocycle, moves = [], planCreatedAt, todayLogs, liveWeek, dayName, todayStr, now } = input
  const profileId = profile.id
  if (!profileId) throw new Error('loadDashboardData requires a saved profile')

  const totalWeeks = mesocycle.length || 4
  const liveWeekData = mesocycle.find(w => w.week_number === liveWeek)
  const activeWeekDays = liveWeekData ? liveWeekData.days : exercisePlan
  // MOVES FIRST. On the receiving end of a move this is the session that
  // travelled in; on the origin it is NOTHING — the session has left for the
  // named day (see TodaySession.movedTo). The plan's own row is read only to
  // say what left, by name.
  const todayResolved = sessionForDate({ date: todayStr, plan: activeWeekDays, moves })
  const todayWorkoutDay = todayResolved.movedTo ? undefined : todayResolved.day ?? undefined
  const movedAwayFocus = todayResolved.movedTo ? findWorkoutDay(activeWeekDays, dayName)?.focus ?? null : null
  // HAS THE PLAN ARRIVED AT ALL — see SessionStatus. Both sources empty is the
  // cold-load window, not a trainee without a plan.
  const planKnown = mesocycle.length > 0 || exercisePlan.length > 0

  // EVERY READ THAT DEPENDS ON NOTHING ELSE STARTS NOW, TOGETHER (31 Oct 2026, Ashley: "When I first open the app,
  // it takes a few seconds to load"). They were awaited one after another, ten answers in a row, about 3.3 s on a
  // phone where each answer takes 300 ms (measured, verify:app-boot). Each is still awaited exactly where it was
  // used, so what the screen gets is unchanged; only the waiting overlaps. `.catch(() => {})` on the side marks a
  // failure as handled while it waits: awaiting the promise itself below still throws, as before.
  const early = <T,>(p: Promise<T>): Promise<T> => { p.catch(() => {}); return p }
  const NO_TARGETS_EARLY: MacroTargets = { calories: 0, protein: 0, carbs: 0, fat: 0 }
  const ledgerP = early(getTodayLedger(profileId, todayStr, macros ?? NO_TARGETS_EARLY))
  const waterP = early(getWaterTotalForDate(profileId, todayStr))
  const weighInP = early(getWeighInPicture(profileId))
  const goalsP = early(getActiveGoals(profileId))
  const prRefreshP = refreshPRCacheFromDB(profileId).catch(() => {})
  const recentP = early(Promise.all([getRecentLogs(profileId, 35, todayStr), getRecentCardioLogs(profileId, 35, todayStr)]))
  const loadedToday = (todayWorkoutDay?.exercises ?? []).filter(e => typeof e.suggested_load_kg === 'number' && (e.suggested_load_kg ?? 0) > 0)
  // TODAY'S ROWS AS TODAY'S CARD SHOWS THEM (22 Dec 2026; todays-card-weights.ts, the card's own reader): Home said "Squat
  // from ~72.5kg" over a card that said 70, because the line read the printed plan. Null when not read in time.
  const breakP: Promise<LayoffStatus | null> = loadedToday.length === 0 ? Promise.resolve(null)
    : getLastWorkingSessionDate(profileId, todayStr).then(last => layoffStatus(last, todayStr)).catch(() => null)
  const cardRowsP = breakP.then(status => loadedToday.length === 0 ? null : todaysCardRows({
    profileId, today: todayStr, liveWeek, workout: todayWorkoutDay, liveWeekPlan: activeWeekDays, mesocycle, planCreatedAt,
    currentWeek: liveWeekData, profile: input.cardProfile ?? profile, layoff: status ?? NO_LAYOFF,
  }, { known: { layoff: status != null, adaptations: input.adaptationsKnown ?? false } })).catch(() => null)
  const notesP = early(Promise.resolve(supabase
    .from('workout_sessions')
    .select('*')
    .eq('profile_id', profileId)
    // An arrival inside the window can come from an origin before it.
    .gte('date', addDays(addDays(todayStr, -34), -35))
    .lte('date', addDays(todayStr, 35))))
  const proteinDates: string[] = []
  for (let i = 1; i <= 14; i++) proteinDates.push(addDays(todayStr, -i))
  const proteinP = (macros?.protein ?? 0) > 0 ? getEatenProteinByDate(profileId, proteinDates).catch(() => null) : Promise.resolve(null)

  // STEPPED BY THE CALENDAR, NOT BY 86,400,000 MILLISECONDS. A day is 23 or
  // 25 hours long when the clocks move, so adding a fixed day to a time near
  // midnight lands back on the same date, or skips one. addDays reads at
  // midday and steps the date field — the stepper session-move already uses
  // everywhere, so "tomorrow" means one thing across the app.
  const tomorrowStr = addDays(todayStr, 1)
  const tomorrowName = dayNameOf(tomorrowStr)
  // Tomorrow is looked up in the plan week TOMORROW falls in: the live week's days when it is
  // still this plan week, the next week's own days when tomorrow is the day a new one starts
  // (a plan begun on a Thursday changes week on a Thursday). It used to read the week-1 snapshot,
  // which nothing refreshes after a rebuild from a later week.
  const tomorrowResolved = sessionForDate({ date: tomorrowStr, plan: planDaysForDate(tomorrowStr, todayStr, activeWeekDays, mesocycle, planCreatedAt).days, moves })
  const tomorrowWorkoutDay = tomorrowResolved.movedTo ? undefined : tomorrowResolved.day ?? undefined
  // The count rides along because Home's Tomorrow row shows it
  // ("Pull & Hinge · 5 exercises") and the day is already in hand here.
  // Counted exactly as today's own glance counts (session.exerciseCount):
  // every exercise on the day.
  const tomorrowCount = tomorrowWorkoutDay?.exercises.length ?? 0
  // Null, not "Rest", while the plan is unknown: this row reads off the same
  // empty array today's did, so it told her tomorrow was a rest day for the
  // same reason and with the same confidence.
  const tomorrowLabel = !planKnown
    ? null
    : tomorrowWorkoutDay && tomorrowWorkoutDay.exercises.length > 0
      ? `Tomorrow: ${tomorrowWorkoutDay.focus}${tomorrowCount > 0 ? ` · ${tomorrowCount} exercise${tomorrowCount === 1 ? '' : 's'}` : ''}`
      : 'Tomorrow: Rest'

  // ---- Today's session status --------------------------------------------
  // A circuit's weighted stations are its score's, never the plan's session (daily-tracking.ts workingLogs, the same rule).
  const nonWarmupToday = withOwnMarks(profileId, todayLogs).filter(l => !l.is_warmup && !l.circuit)
  // HIS OWN WORKOUT IS NOT THE PLAN'S SESSION (22 Dec 2026): one set of it turned Home's "Start" into "Continue session ·
  // 0 of 20 sets" while Exercise still said Start. On a rest day it stays a session trained (nonWarmupToday, below).
  const planToday = nonWarmupToday.filter(isPlanSet)
  // ONE COUNT, movement prep out (sessionSetCount): with it in, 20 of 20 sets never read as every set done.
  const planCount = sessionSetCount(todayWorkoutDay, planToday)
  // A day with no exercises but a PRESCRIBED ACTIVITY (the starting-out walk) is a session.
  const activityToday = planKnown && todayWorkoutDay && todayWorkoutDay.exercises.length === 0
    ? todayWorkoutDay.plannedActivity ?? null
    : null
  const isRestDay = planKnown && !activityToday && (!todayWorkoutDay || todayWorkoutDay.exercises.length === 0)
  const activityDoneToday = activityToday
    // By the day's own date, offline queue included (the merged read the card itself uses).
    ? (await getCardioLogsForDateMerged(profileId, todayStr).catch(() => [])).length > 0
    : false

  // A REST DAY SHE TRAINED ON IS A SESSION (run 5, M46): "Rest day · 0 of 4
  // done" under a session she had just finished. Working sets logged on a day
  // the plan left empty — a borrowed session, or work of her own — make it one.
  const trainedOnRestDay = isRestDay && !todayResolved.movedTo && nonWarmupToday.length > 0
  const borrowedName = trainedOnRestDay ? readBorrowedDay(profileId, todayStr) : null
  const borrowedDay = borrowedName ? activeWeekDays.find(d => d.day === borrowedName && d.exercises.length > 0) ?? null : null

  let explicitlyCompleted = false
  let sessionMinutes: number | null = null
  if (!isRestDay || trainedOnRestDay) {
    // select('*') and read defensively: a named column is a parse-time
    // dependency (CLAUDE.md), and this row now also gives the Done panel its time.
    const { data } = await supabase.from('workout_sessions').select('*').eq('profile_id', profileId).eq('date', todayStr).maybeSingle()
    const row = data as { is_completed?: boolean; started_at?: string | null; finished_at?: string | null; duration_minutes?: number | null } | null
    explicitlyCompleted = !!row?.is_completed
    // ONLY A FINISHED SESSION HAS A DURATION, and the column's 45 is a
    // placeholder until a finish measures it: the sets decide, or nobody knows.
    if (row?.is_completed && row.finished_at) {
      sessionMinutes = honestSessionMinutes(row.duration_minutes, row.started_at, row.finished_at, nonWarmupToday.map(l => l.completed_at))
    }
  }

  // The glance line's three facts, derived here rather than in the component:
  // Dashboard.tsx renders, this file is the one aggregator. dayLengthParts
  // is built on the SAME estimator the plan's time cap and test:audit use, so
  // the number on Home cannot disagree with the number the plan was built to
  // — and it is the same helper the programme list and the Exercise tab's
  // header read, so the three cannot disagree with each other.
  const lengthParts = todayWorkoutDay && todayWorkoutDay.exercises.length > 0 ? dayLengthParts(todayWorkoutDay) : null
  const estimatedMinutes = lengthParts ? lengthParts.workMinutes : null
  const sessionLength = lengthParts ? formatDayLength(lengthParts) : null
  // The heaviest externally-loaded lift, which is what people actually want to
  // know before deciding to go. Bodyweight and band work carry no kg and are
  // skipped rather than reported as 0.
  //
  // RANKED BY WHAT IS ACTUALLY MOVED: a pair of 16kg dumbbells is 32, and
  // sorting the per-hand 16 against a bar's total put it below lifts it
  // outweighs.
  //
  // AFTER A BREAK, THE CARD'S WEIGHT (QA walk, 10 Nov 2026): Home said "Bench from 30 kg" while the card eased it to
  // 27.5. The same break status the card reads (the last working session before today), and the same easing
  // (breakDayKg): from last time's weight where the lift has one (week 2 on, as the card asks), else from the printed
  // figure. A failed read eases nothing, as on the card.
  // ...AND EVERY OTHER DAY THE CARD'S WEIGHT TOO (22 Dec 2026): the rows are the card's own (cardRowsP above). The easing
  // below is only for a day whose card could not be read in time.
  const cardRows = await cardRowsP
  const breakStatus: LayoffStatus = cardRows ? NO_LAYOFF : await breakP ?? NO_LAYOFF
  const lastLogged = new Map<string, number>()
  if (breakStatus.band !== 'none' && liveWeek > 1) {
    await Promise.all(loadedToday.map(async e => {
      const rec = await getDoubleProgressionRecommendation(profileId, e.name, todayStr, repsHighOf(e.reps)).catch(() => null)
      if (rec && rec.lastWeightKg > 0) lastLogged.set(e.name, rec.lastWeightKg)
    }))
  }
  const leadLift: LeadLift | null = loadedToday
    .map(e => {
      const entry = getExerciseEntry(e.name)
      // A WEIGHT HE SET HIMSELF (item 12) is the card's as he set it, never eased (the review, 28 Nov 2026).
      const shown = cardRows?.find(r => r.name === e.name)?.suggested_load_kg
      const kg = shown != null ? shown : e.weight_set_by_user ? e.suggested_load_kg as number : breakDayKg(e.suggested_load_kg as number, lastLogged.get(e.name) ?? null, breakStatus, entry)
      const logged = nonWarmupToday
        .filter(l => l.exercise_name === e.name && !l.is_bodyweight && (l.drop_index ?? 0) === 0 && Number(l.weight_kg) > 0)
        .map(l => Number(l.weight_kg))
      return {
        name: e.name,
        kg,
        labelMode: entry ? labelModeForEntry(entry) : 'total' as LoadLabelMode,
        loggedKg: logged.length > 0 ? Math.max(...logged) : null,
        moved: entry && isPerSideLoad(entry) ? kg * 2 : kg,
        main: isMainLiftSlot(e),
      }
    })
    .sort(byLead)
    .map(({ moved: _moved, main: _main, ...lead }) => lead)[0] ?? null

  const session: TodaySession = !planKnown
    ? { status: 'unknown', focus: null, exerciseNames: [], setsLogged: 0, setsPlanned: 0,
        exerciseCount: 0, estimatedMinutes: null, sessionLength: null, minutesLeft: null, leadLift: null }
    // AHEAD OF REST: a moved day has no session on it either, and the whole
    // point is that it is not called a rest day.
    : todayResolved.movedTo
    ? { status: 'moved', focus: movedAwayFocus, exerciseNames: [], setsLogged: 0, setsPlanned: 0,
        exerciseCount: 0, estimatedMinutes: null, sessionLength: null, minutesLeft: null, leadLift: null,
        movedTo: todayResolved.movedTo }
    : trainedOnRestDay
    ? (() => {
        const names = [...new Set(nonWarmupToday.map(l => l.exercise_name))]
        const planned = borrowedDay ? borrowedDay.exercises.reduce((n, ex) => n + ex.sets, 0) : nonWarmupToday.length
        // Every planned set, counted per exercise (sessionSetCount, the strip's and the coach's count): nine sets of
        // one exercise is not a finished three-exercise session (27 Oct 2026).
        const counted = borrowedDay ? sessionSetCount(borrowedDay, nonWarmupToday) : null
        const done = (explicitlyCompleted) || (!!counted && counted.logged >= counted.planned)
        return {
          status: done ? 'done' as const : 'in_progress' as const,
          focus: borrowedDay?.focus ?? loggedSessionFocus(names),
          exerciseNames: borrowedDay ? borrowedDay.exercises.map(e => e.name) : names,
          // ONE COUNT (QA, 14 Nov 2026: Home "1 of 22 sets" while Exercise said "0 of 20"): the borrowed day is counted as
          // every other day is, movement prep out and each lift capped (sessionSetCount).
          setsLogged: counted?.logged ?? nonWarmupToday.length,
          setsPlanned: counted?.planned ?? planned,
          exerciseCount: borrowedDay ? borrowedDay.exercises.length : names.length,
          estimatedMinutes: null, sessionLength: null, minutesLeft: null, leadLift: null,
        }
      })()
    : isRestDay
    ? { status: 'rest', focus: todayWorkoutDay?.focus ?? null, exerciseNames: [], setsLogged: 0, setsPlanned: 0,
        exerciseCount: 0, estimatedMinutes: null, sessionLength: null, minutesLeft: null, leadLift: null,
        // A PLANNED DAY WITHOUT LIFTS IS ACTIVE RECOVERY, the program page's own reading (ProgramBrowse): named as the
        // plan names it, with its cardio. No day in the plan at all is the plain rest day (focus stays null).
        recoveryLine: todayWorkoutDay ? (todayWorkoutDay.recommendedCardio ? prescriptionLine(todayWorkoutDay.recommendedCardio) : 'Light movement and mobility.') : null }
    : activityToday
    ? { status: activityDoneToday ? 'done' : 'not_started', focus: activityToday.activity, exerciseNames: [],
        setsLogged: 0, setsPlanned: 0, exerciseCount: 0, estimatedMinutes: activityToday.duration, sessionLength: null,
        minutesLeft: null, leadLift: null, movedFrom: todayResolved.movedFrom,
        activity: { minutes: activityToday.duration, rpe: activityToday.targetRpe ?? null, effort: (() => { const k = effortForRpe(activityToday.targetRpe); return k ? effortLabel(k) : null })() } }
    : {
        movedTo: todayResolved.movedTo,
        movedFrom: todayResolved.movedFrom,
        // A completed flag only counts with a set behind it — the same rule
        // useTrainingWeek's classifyDay applies, for the same Thursday.
        status: (explicitlyCompleted && planToday.length > 0) || (planCount != null && planCount.logged >= planCount.planned)
          ? 'done'
          : planToday.length > 0 ? 'in_progress' : 'not_started',
        focus: todayWorkoutDay!.focus,
        exerciseNames: todayWorkoutDay!.exercises.map(e => e.name),
        setsLogged: planCount?.logged ?? planToday.length,
        setsPlanned: planCount?.planned ?? 0,
        exerciseCount: todayWorkoutDay!.exercises.length,
        estimatedMinutes,
        sessionLength,
        // Pro-rated by sets remaining rather than re-estimated: the estimator
        // works on a whole day, and a part-finished day is not a smaller day.
        minutesLeft: estimatedMinutes != null && planCount && planToday.length > 0
          ? Math.max(0, Math.round(estimatedMinutes * (1 - planCount.logged / planCount.planned)))
          : null,
        leadLift,
      }

  // ---- Nutrition ----------------------------------------------------------
  // A zeroed target shape when we have no body metrics (NO_TARGETS_EARLY, at the top): getTodayLedger needs
  // one to compute what was EATEN, which is real either way. The targets it
  // returns in that case are not, which is what hasNutritionTargets marks.
  const hasNutritionTargets = macros != null
  const ledger = await ledgerP
  const waterMl = await waterP
  const waterTargetMl = profile.water_target_ml ?? 2000

  // ---- Weight trend ---------------------------------------------------------
  // A TREND IS A CLAIM, SO IT IS MADE FROM THE WEIGH-INS THE TARGET TRUSTS (Sam, 20 Oct 2026). One surprising
  // weigh-in, held until a second day agrees, turned Home and the coach to "trending up 1.3kg/week" on its own. The
  // latest weigh-in and the change since she started are still shown as weighed: they are facts, not a trend.
  const weighInPicture = await weighInP
  const weighIns = weighInPicture.recent
  const goals = await goalsP
  const weightGoal = goals.find(g => g.metric === 'body_weight_kg' && g.baseline_value != null && g.target_value != null)
  const weightTrend = computeWeightTrend(
    weighInPicture.standing.trusted.map(w => ({ date: w.date, weightKg: w.kg })),
    todayStr,
    weightGoal ? { targetKg: weightGoal.target_value!, baselineKg: weightGoal.baseline_value! } : null,
  )
  // getWeighInPicture returns newest-first; the Home trend chart plots
  // left-to-right chronologically, so this is the one place that reverses it.
  const weightSeries: WeightSeriesPoint[] = [...weighIns].reverse().map(w => ({ date: w.date, kg: w.weight_kg }))
  const startingWeightKg = profile.weight_kg != null && profile.weight_kg > 0
    ? profile.weight_kg
    : await getEarliestWeightKg(profileId).catch(() => null)

  // ---- Recent PRs -----------------------------------------------------------
  // WHICH of an exercise's records to show. A belt outranks bodyweight for
  // the same reason prMetricFor puts it first — a weighted chin-up is its
  // own lift — and external load outranks both because an exercise that has
  // any is not a bodyweight movement. Ashley's ruling, 16 Sep 2026.
  //
  // The KIND travels with the number. It used to be `weightKg: pr.maxWeight`
  // and Home printed it beside a "kg", so a reps record would have rendered
  // "12 kg" — a number in the wrong unit, which reads as true.
  // READ AGAIN FIRST. The records are held in memory and re-read by the
  // Exercise tab as each set is ticked — which is BEFORE that set has reached
  // the server, so they run one set behind, and the set left out is the last
  // one of the session: the likeliest to be the best. Found by a driver that
  // beat a record on its final set and saw no "Recent PRs" on Home.
  await prRefreshP
  const beatenAll = getRecordsBeaten(profileId)
  const recentPRs = pickRecentPRs(beatenAll, todayStr)
  const prsToday = pickRecentPRs(beatenAll.filter(r => r.date === todayStr), todayStr)
  const prCache = getPRCache(profileId)

  // ---- Streak + session-pace + protein-adherence window (shared reads) ---
  const [workingLogs, cardioLogs] = await recentP
  const loggedDates = new Set<string>([...workingLogs.map(l => l.date), ...cardioLogs.map(c => c.date)])

  // THE STREAK COUNTS PLANNED SESSIONS ON THE DATE THEY RAN (streak.ts's
  // buildStreakDays, 9 Oct 2026). It asked only "is this weekday a training
  // day?", so a moved session scored nothing where it was done and a miss
  // where it was not; see that function for the rule and why.
  //
  // It needs every day note in the window, not just this week's moves: one
  // read of the rows that carry them. `*`, so a database without one of the
  // note columns still answers. A FAILED READ IS NOT "NO NOTES" — it falls
  // back to the moves this screen was handed and says so, rather than
  // silently scoring every moved session as a miss.
  // (Read with the others at the top: the window starts 35 days before windowStart, and ends 35 days after today.)
  const { data: noteRows, error: noteError } = await notesP
  if (noteError) console.error('The streak could not read moved and swapped days; counting from this week\'s moves only:', noteError)
  const notes = (noteRows ?? []) as { date: string; moved_to_date?: string | null; swapped_for_activity?: string | null; deliberate_rest?: boolean | null }[]
  // The window's moves read here, plus the ones this screen was handed (the same rows, read for this week by the
  // week hook): a move the hook already knows is never lost to a read that has not caught up.
  const readMoves: SessionMove[] = noteError
    ? []
    : notes.filter(r => !!r.moved_to_date).map(r => ({ fromDate: r.date, toDate: r.moved_to_date as string }))
  const windowMoves: SessionMove[] = [...readMoves, ...moves.filter(m => !readMoves.some(r => r.fromDate === m.fromDate))]

  // The plan's first day, as a LOCAL date (planCreatedAt is a UTC timestamp; reading the UTC date off it made
  // the plan a day older or younger near midnight). Days before it are never part of a week's "usual".
  const planStartStr = planCreatedAt ? getLocalDateString(new Date(planCreatedAt)) : null

  // SESSION PACE AND THE WEEK'S COUNTS, MONDAY TO SUNDAY, FROM THE STRIP'S OWN DAYS (run 7, 15 Oct 2026).
  // Her ruling (M54), from three options: every "this week" count runs Monday to Sunday. And H31: the trainer
  // note said "7th session this week" while the strip said 0 of 4 done, because it counted distinct DATES with
  // any set or cardio log in the PLAN week (a session last Thursday counted "this week" on Wednesday) while
  // the strip counts finished sessions Monday to Sunday. Both now read the days the strip draws
  // (readTrainingWeeks): a session counts once it is 'done' there, and nothing else is a session. There is no
  // "usual" without a whole previous week inside the plan, and a failed read says nothing at all.
  // ONE READ, THIRTEEN WEEKS (his 13 Nov 2026 ruling, weekly consistency in place of the streak): this week, last week,
  // and the eleven before it, each drawn as the strip draws it. The finished ones give "N of the last M weeks on plan".
  const weeksBack = await readTrainingWeeksBack(profileId, todayStr, activeWeekDays, mesocycle, planCreatedAt ?? undefined, WEEKS_LOOKED_BACK + 1, windowMoves)
    .catch(err => { console.error('Home could not read the training weeks:', err); return null })
  const weeks = weeksBack ? { thisWeek: weeksBack[0], lastWeek: weeksBack[1] } : null
  const onPlanWeeks: WeeksOnPlan | null = weeksBack ? weeksOnPlan(weeksBack.slice(1).map(w => tallyWeek(w, todayStr))) : null
  const thisWeekTally = weeksBack ? tallyWeek(weeksBack[0], todayStr) : null
  // So far: the days before today, and today once its session is done (today is not missed yet).
  const thisWeekSoFar = weeks ? weeks.thisWeek.filter(d => d.date < todayStr || (d.date === todayStr && d.state === 'done')) : []
  // The same span of last week: Monday up to the same weekday as today, today included.
  const span = weeks ? weeks.thisWeek.filter(d => d.date <= todayStr).length : 0
  const lastWeekSameSpan = weeks ? weeks.lastWeek.slice(0, span) : []
  const isDone = (d: { state: TrainingWeekDay['state']; swapLogged?: boolean }) => dayCountsAsDone(d)
  const sessionsThisWeekSoFar = thisWeekSoFar.filter(isDone).length
  const sessionsLastWeekSameSpan = weeks && lastWeekSameSpan.length > 0 && (planStartStr == null || lastWeekSameSpan[0].date >= planStartStr)
    ? lastWeekSameSpan.filter(isDone).length
    : null

  const scheduledSoFarThisWeek = thisWeekSoFar.filter(dayCountsTowardWeek).length
  const loggedOfScheduledSoFarThisWeek = thisWeekSoFar.filter(d => dayCountsTowardWeek(d) && isDone(d)).length

  // Protein adherence: consecutive PRIOR days (not including in-progress
  // today) hitting >=95% of target, over a 14-day window.
  //
  // ONE QUERY, not fourteen. This used to await getTodayLedger once per day
  // in a `for` loop — fourteen sequential round trips, re-run on every switch
  // to the Home tab, and most of the two-to-four seconds Ashley spent looking
  // at a blank card on 7 Sep 2026. The comment that stood here said a single
  // ranged query would be cheaper; getEatenProteinByDate is that query, and
  // it counts protein the same way the ledger does rather than a second way.
  //
  // A FAILED READ IS NOT FOURTEEN MISSED DAYS. The per-day version caught
  // each failure to `null` and recorded the day as not hit, so one bad
  // network moment broke a real streak and pulled down the consistency score.
  // Unknown now stays unknown: no days, no streak claim, and the protein
  // component drops out of consistency rather than scoring zero (see
  // consistency-score.ts, which counts only components with outOf > 0).
  const proteinTarget = macros?.protein ?? 0
  // Collect the days FIRST, then derive from them, rather than stopping at
  // the first miss. The streak still stops there (it is a streak) — but the
  // consistency score needs to know how many days in the current plan week
  // were hit, which an early exit cannot say.
  const proteinDays: { date: string; hit: boolean }[] = []
  if (proteinTarget > 0) {
    // The fourteen days before today, stepped by date (addDays), read with the others at the top.
    const dates = proteinDates
    const eatenByDate = await proteinP
    if (eatenByDate) {
      for (const dateStr of dates) {
        proteinDays.push({ date: dateStr, hit: (eatenByDate[dateStr] ?? 0) >= proteinTarget * 0.95 })
      }
    }
  }
  let proteinStreak = 0
  for (const day of proteinDays) { if (!day.hit) break; proteinStreak++ }

  // Consistency — sessions and protein over THIS WEEK, Monday to Sunday (her 15 Oct ruling), the week the
  // strip shows. Water is left out on purpose; see consistency-score.ts for why.
  const weekDates = new Set(thisWeekSoFar.map(d => d.date))
  const proteinDaysThisWeek = proteinDays.filter(d => weekDates.has(d.date))
  const consistency = computeConsistency([
    { label: 'planned sessions', done: loggedOfScheduledSoFarThisWeek, outOf: scheduledSoFarThisWeek },
    { label: 'protein days', done: proteinDaysThisWeek.filter(d => d.hit).length, outOf: proteinDaysThisWeek.length },
  ])

  // Known-lift progress since onboarding baseline.
  const knownLiftProgress = Object.entries(KNOWN_LIFT_FIELD)
    .map(([exerciseName, field]) => {
      const baseline = profile[field]
      const current = prCache[exerciseName]?.maxWeight
      if (baseline == null || current == null) return null
      return { name: exerciseName, deltaKg: Math.round((current - baseline) * 10) / 10 }
    })
    .filter((x): x is { name: string; deltaKg: number } => x !== null)

  // ONE CLOCK FOR EVERY PACE LINE ON HOME, and it is the app's (`now` comes
  // from getAppNow), not the machine's: the hour used to be `new Date()` read
  // right here, so under the harness's fixed today the water tip still moved
  // with the wall clock. "First day" is the account's or the plan's.
  const clock = paceClock(now, [profile.created_at, planCreatedAt])
  const coachTipCtx: CoachTipContext = {
    today: todayStr,
    proteinAdherenceStreakDays: proteinStreak,
    knownLiftProgress,
    sessionsThisWeekSoFar,
    sessionsLastWeekSameSpan,
    scheduledSoFarThisWeek,
    loggedOfScheduledSoFarThisWeek,
    weightTrend: weightTrend ? { ratePerWeekKg: weightTrend.ratePerWeekKg ?? 0, towardGoal: weightTrend.onTrackForGoal, sampleCount: weightTrend.sampleCount } : null,
    recentPRs,
    // Both already read above for the water tile — passed through rather than
    // re-fetched. The hour is read HERE, not inside coach-tips, which is a
    // pure function by design.
    waterMl,
    waterTargetMl,
    hourOfDay: now.getHours(),
    firstDay: clock.firstDay,
  }
  const selectedTip = selectCoachTipWithKey(coachTipCtx)
  const coachTips = eligibleCoachTips(coachTipCtx)
  const coachTip = selectedTip?.text ?? null
  const coachTipKey = selectedTip?.key ?? null

  // ---- What's left today (one line, omitted when nothing's outstanding) ---
  const gaps: string[] = []
  if (session.status === 'in_progress') {
    const remaining = session.setsPlanned - session.setsLogged
    if (remaining > 0) gaps.push(`${remaining} set${remaining === 1 ? '' : 's'} left in today's session`)
  }
  // "No meals logged yet" is only worth an amber line once a meal was DUE —
  // it used to show at 07:01, before anybody has had breakfast, and on the
  // evening somebody signed up. Every meals-per-day shape starts with
  // breakfast, so that one slot is the whole question; pace.ts holds when.
  const aMealWasDue = expectedByNow(1, clock, { kind: 'meals', meals: [{ slot: 'breakfast', amount: 1 }] }) > 0
  if (ledger.eaten.kcal === 0 && aMealWasDue) gaps.push('no meals logged yet')
  const weighedInRecently = weighIns.filter(w => daysAgo(w.date, todayStr) <= 13).length >= 3
  const weighedInToday = weighIns.some(w => w.date === todayStr)
  if (weighedInRecently && !weighedInToday) gaps.push('no weigh-in yet today')
  const whatsLeftLine = gaps.length > 0 ? gaps.join(' · ') : null

  // ---- Phase context --------------------------------------------------------
  // THIS WEEK'S VOLUME against last week's SAME days. Calendar weeks, Monday
  // first, the same week the Home strip draws.
  const volume = weekVolume(workingLogs, todayStr)

  const phase: PhaseContext | null = liveWeekData
    ? {
        weekNumber: liveWeekData.week_number,
        totalWeeks,
        phaseLabel: liveWeekData.phase_label ?? null,
        phaseFocus: liveWeekData.phase_focus ?? null,
        isDeload: !!liveWeekData.is_deload,
        isCalibrationWeek: !!liveWeekData.isCalibrationWeek,
      }
    : null

  // ---- What is coming up, for the coach's reminders (days-ahead.ts) ------
  let ahead: DaysAhead | null = null
  if (planKnown) {
    try {
      // Loaded here, not at the top: none of it is needed to draw Home, and it keeps the first download its size.
      const [{ dayBriefOf, patternAheadOf, weekBestsOf }, { stuckLifts, lowProtein, tirednessBuilding, prescriptionLookup }, { stuckLiftReads, weekKindOf }] = await Promise.all([import('./days-ahead'), import('./coach-patterns'), import('./progression-reads')])
      const yesterdayStr = addDays(todayStr, -1)
      const activities = profile.concurrent_activities
      const eaten = await proteinP
      const byDate = eaten ? Object.fromEntries(Object.entries(eaten).map(([d, g]) => [d, { protein: Number(g) || 0, meals: Number(g) > 0 ? 1 : 0 }])) : null
      const stuck = stuckLifts(workingLogs, 3, prescriptionLookup(date => planDaysForDate(date, todayStr, activeWeekDays, mesocycle, planCreatedAt).days))
      // The number each stuck lift's own card names, so a reminder never says another. A slow read keeps Home from waiting.
      const goals = stuck.length === 0 ? undefined : await Promise.race([
        cardGoalReps({ profileId, today: todayStr, liveWeek, workout: todayWorkoutDay, liveWeekPlan: activeWeekDays, mesocycle, planCreatedAt, currentWeek: liveWeekData, profile: input.cardProfile ?? profile, layoff: breakStatus }, stuck.map(s => s.name)).catch(() => undefined),
        new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), CARD_GOAL_BUDGET_MS)),
      ])
      ahead = {
        asOf: todayStr,
        days: {
          [yesterdayStr]: dayBriefOf(null, dayNameOf(yesterdayStr), activities),
          // Today's lift at the weight his card shows, as Home's own line (cardRowsP).
          [todayStr]: dayBriefOf(todayWorkoutDay && cardRows ? { ...todayWorkoutDay, exercises: cardRows } : todayWorkoutDay, dayNameOf(todayStr), activities),
          [tomorrowStr]: dayBriefOf(tomorrowWorkoutDay, tomorrowName, activities),
        },
        pattern: patternAheadOf({
          stuck,
          reads: stuckLiftReads({
            sets: workingLogs, today: todayStr, weekKind: weekKindOf(liveWeekData),
            prescribed: prescriptionLookup(date => planDaysForDate(date, todayStr, activeWeekDays, mesocycle, planCreatedAt).days),
            mainLift: name => activeWeekDays.some(d => d.exercises.some(e => e.name === name && e.tier === 'tier_1_primary')),
            lifter: lifterContextOf(profile),
            cardGoal: name => goals?.get(name),
          }),
          tooHard: tirednessBuilding(workingLogs, todayStr),
          protein: proteinTarget > 0 ? lowProtein(byDate, todayStr, proteinTarget) : null,
        }),
        // The review's "what moved": the records Home itself lists, this week only.
        week: weekBestsOf(recentPRs, todayStr),
      }
    } catch (err) {
      console.warn('[dashboard] working out the days ahead failed:', err)
    }
  }

  return {
    today: todayStr,
    dayName,
    session,
    ahead,
    tomorrowLabel,
    tomorrow: !planKnown ? null
      // A WALK IS A SESSION (day-verbs.ts dayHasSession; 27 Dec 2026): the walking plan's tomorrow read "Rest day".
      : tomorrowWorkoutDay && dayHasSession(tomorrowWorkoutDay) && tomorrowWorkoutDay.exercises.length === 0
        ? { rest: false, focus: tomorrowWorkoutDay.plannedActivity!.activity, minutes: tomorrowWorkoutDay.plannedActivity!.duration ?? null }
      : tomorrowWorkoutDay?.recommendedCardio?.in_plan && tomorrowWorkoutDay.exercises.length === 0 ? { rest: false, focus: tomorrowWorkoutDay.focus, minutes: tomorrowWorkoutDay.recommendedCardio.duration }
      : tomorrowWorkoutDay && tomorrowWorkoutDay.exercises.length > 0
        // Its length off the same estimator as today's (dayLengthParts), for Home's Tomorrow half (tab polish 2c).
        // A day the estimator cannot read gives no minutes, never a Home that fails to load.
        ? { rest: false, focus: tomorrowWorkoutDay.focus, minutes: (() => { try { return dayLengthParts(tomorrowWorkoutDay).workMinutes } catch { return null } })() } : { rest: true },
    coachTips,
    prsToday,
    sessionMinutes,
    volume,
    coachTip,
    coachTipKey,
    consistency,
    caloriesEaten: ledger.eaten.kcal,
    caloriesTarget: ledger.targets.calories,
    proteinEaten: ledger.eaten.protein,
    // The server's own count (coach-reach-out foodFacts): confirmed, swapped in, or skipped. An extra logged from
    // Nutrition's + is never a meal accounted for (batch 1 review, 4 Dec 2026): a coffee is not breakfast.
    mealsAccountedToday: ledger.events.filter(e => ['confirmed', 'swapped_in', 'skipped'].includes(e.eventType)).length,
    proteinTarget: ledger.targets.protein,
    carbsEaten: ledger.eaten.carbs,
    carbsTarget: ledger.targets.carbs,
    fatEaten: ledger.eaten.fat,
    fatTarget: ledger.targets.fat,
    hasNutritionTargets,
    weightTrend,
    weightSeries,
    weightGoalKg: weightGoal?.target_value ?? null,
    startingWeightKg,
    recentPRs,
    weeksOnPlan: onPlanWeeks,
    weekSessions: thisWeekTally ? { done: thisWeekTally.sessionsDone, planned: thisWeekTally.sessionsPlanned } : null,
    whatsLeftLine,
    phase,
    waterMl,
    waterTargetMl,
  }
}

export type { MealMacros }

/** The top of a rep range ("8-12" -> 12, "10" -> 10), as the card asks the progression engine with it. */
function repsHighOf(reps: string): number {
  const range = /^(\d+)\s*-\s*(\d+)$/.exec(reps)
  if (range) return parseInt(range[2])
  const single = parseInt(reps)
  return isNaN(single) ? 12 : single
}
