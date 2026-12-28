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
// WHAT THE APP MAY CHANGE: the hard work it ADDED (its cardio days and its goal conditioning), and WHICH of his lifting
// days carries the heavy leg session (placeLegDaysForHardSport below, his 20 Dec 2026 ruling). His days themselves and his
// sport days are his and never move. An added session ON a heavy leg day adds no hard day and is kept (hard work
// together); one on a hard sport day never is (the class is that day's conditioning). An added hard session that would make a fourth hard day, or sit next to another hard
// day, is eased to an easy aerobic session of the same length, said in its own line. A run is running.ts's (a running
// goal's quality session is counted, never eased here).
// ---------------------------------------------------------------------------
import type { ConcurrentActivity, PlannedActivity, RecommendedCardio, WorkoutDay } from './types'
import { activityCountsAsLoad, activityDays } from './concurrent-activity'
import { getExerciseEntry } from './exercise-db'
import { easyCardioOnly, effortWordsOnly, healthCautionApplies, HEALTH_CONDITIONING_RPE_CEILING } from './health-conditions'
import { estimateRequiredDaySeconds, yieldFillerTo } from './session-duration'
import { easedFormat, formatActivity, formatHow, formatRounds, formatStations } from './training-format'
import { CLASS_DAY_LIFT_WORDS } from './coach-voice'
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
/** In a lighter week (25 Dec 2026): the week is for recovering, so nothing hard the app added stays in it. */
const EASED_LIGHTER_LINE = 'Kept easy this week: a lighter week is for recovering, so the hard rounds are left out.'
/** Before a base, with a health tick (health-conditions.ts easyCardioOnly): no word about the condition. */
const EASED_BASE_LINE = 'Easy to start with: a few steady weeks come first, then the harder rounds.'
export type EasedWhy = 'week' | 'lighter' | 'base'
const easedLine = (why: EasedWhy) => (why === 'lighter' ? EASED_LIGHTER_LINE : why === 'base' ? EASED_BASE_LINE : EASED_LINE)
const EASY_RPE = 4

// HIS FORMAT IS KEPT WHEN IT IS EASED (phase 3, workout-types.ts; CSCS, mine): a circuit, HIIT or class he picked becomes
// the same stations at an easy, conversational pace (RPE 5), never "Steady cardio": the week stays inside its hard days
// and the training he enjoys is still the training he gets.
const FORMAT_EASY_RPE = 5
export function easedPlanned(p: PlannedActivity, why: EasedWhy = 'week'): PlannedActivity {
  if (p.format) {
    const f = easedFormat(p.format)
    return { ...p, duration: f.minutes, targetRpe: FORMAT_EASY_RPE, rounds: formatRounds(f), format: f, reason: `${formatStations(f)} ${formatHow(f)} ${easedLine(why)}` }
  }
  return { activity: 'Steady cardio', duration: p.duration, targetRpe: EASY_RPE, reason: `${p.duration} minutes at a pace you could hold a conversation at. ${easedLine(why)}` }
}
export function easedConditioning(c: RecommendedCardio, why: EasedWhy = 'week'): RecommendedCardio {
  if (c.format) {
    const f = easedFormat(c.format)
    return { ...c, activity: formatActivity(f), duration: f.minutes, targetRpe: FORMAT_EASY_RPE, format: f, reason: `${formatHow(f)} ${easedLine(why)}` }
  }
  return { ...c, activity: 'Easy Cycling or Incline Walk — conversational pace: you can talk in full sentences', targetRpe: EASY_RPE, reason: easedLine(why) }
}

/** The day with this conditioning, its note saying the same session (a note left behind had an eased day reading "max effort"). */
const withConditioning = (d: WorkoutDay, c: RecommendedCardio): WorkoutDay => ({ ...d, recommendedCardio: c, ...(d.conditioning_note ? { conditioning_note: `${c.activity} (${c.duration} min)` } : {}) })

/**
 * A DAY'S CARDIO INSIDE THE HEALTH TICK (25 Dec 2026, plans-to-nine wave 1): the rule generation builds by, for a day a road
 * copied, kept or moved. Before a base every session above an easy effort becomes easy and steady for the same minutes (his own
 * format at an easy pace), a run and one he placed included; with one, nothing passes effort 7, in effort words. The same
 * day object where nothing changed.
 */
const EASY_TOP_RPE = 5
export function cardioInsideHealth(d: WorkoutDay, profile: Parameters<typeof easyCardioOnly>[0]): WorkoutDay {
  if (!healthCautionApplies(profile)) return d
  const easy = easyCardioOnly(profile), top = HEALTH_CONDITIONING_RPE_CEILING
  const rpe = (x: { targetRpe?: number } | null | undefined) => x?.targetRpe ?? 0
  let out = d
  const c = d.recommendedCardio
  if (c && easy && rpe(c) > EASY_TOP_RPE) out = withConditioning(out, easedConditioning(c, 'base'))
  else if (c && rpe(c) > top) out = withConditioning(out, { ...c, activity: effortWordsOnly(c.activity), targetRpe: top })
  const p = d.plannedActivity
  if (p && easy && rpe(p) > EASY_TOP_RPE) out = { ...out, plannedActivity: easedPlanned(p, 'base') }
  else if (p && rpe(p) > top) out = { ...out, plannedActivity: { ...p, targetRpe: top } }
  return out
}

/**
 * A DAY WHOSE HARD CARDIO WAITS (27 Dec 2026, CSCS; gp-hold.ts startsLower): the first block of someone not training at the
 * moment. Every session above an easy effort becomes easy and steady for the same minutes, a run included, and interval
 * moves on the day make way for one steady session. The same day object where nothing changed.
 */
export function easyFirstBlockDay(d: WorkoutDay): WorkoutDay {
  const rpe = (x: { targetRpe?: number } | null | undefined) => x?.targetRpe ?? 0
  let out = d
  if (d.plannedActivity && rpe(d.plannedActivity) > EASY_TOP_RPE) out = { ...out, plannedActivity: easedPlanned(d.plannedActivity, 'base') }
  const rounds = d.exercises.filter(e => e.prescription_type === 'intervals')
  if (rounds.length > 0) {
    out = { ...out, exercises: d.exercises.filter(e => e.prescription_type !== 'intervals') }
    if (!d.recommendedCardio) out = { ...out, recommendedCardio: easedConditioning({ activity: 'Intervals', duration: 15, targetRpe: 8, timing: 'post_session', reason: '' }, 'base') }
  }
  const c = d.recommendedCardio
  if (c && rpe(c) > EASY_TOP_RPE) out = withConditioning(out, easedConditioning(c, 'base'))
  return out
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
    // A LIGHTER WEEK HOLDS NO HARD CARDIO (25 Dec 2026, plans-to-nine wave 1, CSCS). Heavy legs do not count in a deload, so
    // the budget had room there and nowhere else: the intervals eased out of three loading weeks came back in the one
    // week meant for recovery, and only there.
    const fits = !isDeload && !sport.has(i) && (kept.has(i) || (!kept.has(prev(i)) && !kept.has(next(i)) && kept.size < HARD_DAYS_A_WEEK))
    if (fits) { kept.add(i); continue }
    const kind = addedHard(d)
    const eased = kind === 'planned' ? easedPlanned(d.plannedActivity!, isDeload ? 'lighter' : 'week') : null
    // (A day named after its session keeps its name true: an eased "Cardio intervals" day is Steady cardio.)
    out[k] = eased ? { ...d, plannedActivity: eased, focus: d.focus === d.plannedActivity!.activity ? eased.activity : d.focus }
      : withConditioning(d, easedConditioning(d.recommendedCardio!, isDeload ? 'lighter' : 'week'))
  }
  return out
}

/** Fewer rounds than this, or minutes, is not an interval session. */
const MIN_FINISHER_ROUNDS = 4
const MIN_FINISHER_MINUTES = 6
const FINISHER_LINE = 'A short hard finisher on your leg day: keeping the hard work together leaves the days between easy.'
const OPTIONAL_LINE = 'Optional, on your leg day: extra if you have the time and the legs for it. The week is complete without it.'

/**
 * THE WEEK'S HARD INTERVALS ARE KEPT IN A LOADING WEEK (25 Dec 2026, plans-to-nine wave 1; CSCS, the lead's). Where the
 * budget eased his interval day (or the goal's hard circuit) and left the week no hard cardio at all (heavy legs on the days
 * either side), the rounds go on a heavy-leg day, and the cardio day stays easy: hard work kept together adds no hard day
 * (the high-low model, and what his HIIT picks already do, workout-types.ts). Never on a hard sport day, never with two or
 * more hard sport days (the sport is the hard conditioning), never in a lighter week.
 *
 * INSIDE THE TIME HE ASKED FOR (`capSeconds`, the most his session may last; the review of wave 1, 25 Dec 2026): they came as
 * a required session of their own, so a 20-30 minute person was given 51 to 55 minutes on one day. Now as many rounds as
 * fit after the lifting, as the session's finisher, the optional mobility giving way first; where not even four do, the whole session stays
 * on that day as an OPTIONAL one, labelled so and never owed.
 */
export function withIntervalsKept(planned: readonly WorkoutDay[], budgeted: WorkoutDay[], activities: readonly ConcurrentActivity[] | null | undefined, isDeload: boolean, capSeconds: number): WorkoutDay[] {
  const sport = hardSportDays(activities)
  if (isDeload || sport.size >= 2 || budgeted.some(d => addedHard(d))) return budgeted
  const from = planned.find(d => addedHard(d) !== null && !d.plannedActivity?.format && !d.recommendedCardio?.format)
  if (!from) return budgeted
  const hosts = budgeted.filter(d => isHeavyLegDay(d) && !sport.has(dayIndex(d.day)))
  const p = addedHard(from) === 'planned' ? from.plannedActivity! : null
  if (p && !p.rounds) return budgeted
  /** The day's required work without any conditioning of its own, and the minutes left after it. */
  const room = (d: WorkoutDay) => Math.floor((capSeconds - estimateRequiredDaySeconds({ ...d, recommendedCardio: undefined })) / 60)
  const finisher = (d: WorkoutDay): RecommendedCardio | null => {
    if (!p) return from.recommendedCardio!.duration <= room(d) ? { ...from.recommendedCardio!, timing: 'post_session', reason: FINISHER_LINE } : null
    const each = p.rounds!.workSeconds + p.rounds!.restSeconds
    const n = Math.min(p.rounds!.rounds, Math.floor(room(d) * 60 / each)), minutes = Math.ceil(n * each / 60)
    return n >= MIN_FINISHER_ROUNDS && minutes >= MIN_FINISHER_MINUTES ? { activity: intervalsName(n, p.rounds!), duration: minutes, targetRpe: p.targetRpe ?? HARD_SESSION_RPE, timing: 'post_session', reason: FINISHER_LINE } : null
  }
  // A leg day with no conditioning of its own first (a block after the lifting, or a cardio machine in it), then one the
  // rounds fit on, then the one with the least lifting.
  const sets = (d: WorkoutDay) => d.exercises.reduce((n, e) => n + (e.sets ?? 0), 0)
  const has = (d: WorkoutDay) => Number((!!d.recommendedCardio && !d.recommendedCardio.is_filler) || d.exercises.some(e => getExerciseEntry(e.name)?.movement_pattern === 'cardio'))
  const host = [...hosts].sort((a, b) => has(a) - has(b) || Number(!finisher(a)) - Number(!finisher(b)) || sets(a) - sets(b) || dayIndex(a.day) - dayIndex(b.day))[0]
  if (!host) return budgeted
  const fits = finisher(host)
  // An optional extra never takes the place of conditioning the day already asks for.
  if (!fits && has(host) === 1) return budgeted
  const rounds: RecommendedCardio = fits ?? { ...(p
    ? { activity: intervalsName(p.rounds!.rounds, p.rounds!), duration: p.duration, targetRpe: p.targetRpe ?? HARD_SESSION_RPE }
    : { ...from.recommendedCardio! }), timing: 'independent_session', is_filler: true, reason: OPTIONAL_LINE }
  // Nothing the week held is lost, and no session is added to it: the leg day's optional close-out moves to its own field
  // (as every short day with cardio has it), and the goal's own block, moved here, leaves an OPTIONAL easy one behind.
  const closeOut = host.recommendedCardio?.is_filler && !host.mobilityFiller
    ? { ...host.recommendedCardio, activity: 'Mobility & Movement Prep Flow', targetRpe: 2 } : host.mobilityFiller
  const moved = !p && !!fits && has(host) === 0
  return budgeted.map(d => (d === host ? yieldFillerTo({ ...withConditioning(d, rounds), ...(closeOut ? { mobilityFiller: closeOut } : {}) }, capSeconds)
    : moved && d.day === from.day && d.recommendedCardio ? { ...d, recommendedCardio: { ...d.recommendedCardio, is_filler: true } } : d))
}
const intervalsName = (n: number, r: { workSeconds: number; restSeconds: number }) => `Cardio intervals — ${n} rounds of ${r.workSeconds}s hard / ${r.restSeconds}s easy`

/**
 * A CONDITIONING GOAL KEEPS ONE INTERVAL DAY (28 Dec 2026, the lead's CSCS rule, from the paired mark: an advanced woman training for fitness, three
 * cardio days a week, was left with three steady ones and a circuit). Heavy legs on Monday and Friday put every cardio day beside a hard one, so
 * the budget eased them all. For this goal the intervals are the work itself: where none is left, the cardio day with the fewest hard
 * days beside it takes its rounds back. Never in a lighter week, never beside a hard sport day or with two of them (the sport is the
 * hard work), and never a fourth hard day.
 */
export function withOneIntervalDay(planned: readonly WorkoutDay[], days: WorkoutDay[], activities: readonly ConcurrentActivity[] | null | undefined, isDeload: boolean): WorkoutDay[] {
  const sport = hardSportDays(activities)
  if (isDeload || sport.size >= 2 || days.some(d => hardSession(d.plannedActivity))) return days
  const hard = new Set([...sport, ...days.filter(d => isHeavyLegDay(d) || addedHard(d)).map(d => dayIndex(d.day))])
  if (hard.size >= HARD_DAYS_A_WEEK) return days
  const beside = (i: number) => Number(hard.has(prev(i))) + Number(hard.has(next(i)))
  const back = planned.filter(d => { const i = dayIndex(d.day); return addedHard(d) === 'planned' && i >= 0 && !hard.has(i) && !sport.has(prev(i)) && !sport.has(next(i)) })
    .sort((a, b) => beside(dayIndex(a.day)) - beside(dayIndex(b.day)) || dayIndex(a.day) - dayIndex(b.day))[0]
  return back ? days.map(d => (d.day === back.day ? { ...d, focus: back.focus, plannedActivity: back.plannedActivity } : d)) : days
}

/**
 * TWENTY TO THIRTY MINUTES IS THE WHOLE DAY (25 Dec 2026, the lead's CSCS decision). A cardio session set apart from the lifting on
 * the same day, where the two together pass the time asked for, stays whole as an OPTIONAL extra that says so. The minutes
 * that do fit are named on it, never put in its place: cut to them, a woman losing fat was given 7 minutes of walking in
 * the weeks with a little room and 35 in the weeks with none. Longer sessions keep theirs as they were.
 */
export function shortDaysInsideTime(days: WorkoutDay[], capSeconds: number,
  /** Losing fat on little everyday movement (28 Dec 2026, the lead's CSCS rule): the week's easy walk is the plan's, a session of its own, never an extra. */
  walkIsDue = false): WorkoutDay[] {
  return days.map(d => {
    const c = d.recommendedCardio
    if (walkIsDue && c && !hardSession(c) && !c.format) return d
    if (!c || c.is_filler || c.timing !== 'independent_session' || d.exercises.length === 0) return d
    const room = Math.floor((capSeconds - estimateRequiredDaySeconds(d)) / 60)
    if (c.duration <= room) return d
    const some = !hardSession(c) && !c.format && room >= MIN_FINISHER_MINUTES
    return { ...d, recommendedCardio: { ...c, is_filler: true, reason: `${c.reason} ${some ? `Optional: it takes you past the time you asked for. ${room} minutes of it fits today.` : 'Optional: your session already fills the time you asked for.'}`.trim() } }
  })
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

// ---------------------------------------------------------------------------
// HEAVY ON CLASS DAYS (his ruling 20 Dec 2026, "Heavy on class days", chosen over keeping his 6 Sep "lighter sessions on
// class days" and over asking each user; Builder S1). It REVERSES the 6 Sep rule for a HARD sport (activityCountsAsLoad:
// stated hard, or combat more than twice a week); an easy class keeps the lighter session (concurrent-activity.ts
// reorderTracksForClassDays, which now sees only the easy classes).
//
// THE BASIS (CSCS; the high-low model, "hard days hard, easy days easy"): the hard work of a week is stacked on as few
// days as possible so the days between are truly easy. A hard class is hard whatever the plan does, so the heavy lower-
// body lift goes ON the class day (lift earlier, class later) and the days either side carry upper body, accessories,
// conditioning or rest. Measured on the panel's Muay Thai persona (P22, classes Tue/Thu, lifting Mon/Tue/Thu/Fri): squats
// Monday then class Tuesday, class Thursday then deadlifts Friday, four hard days in two back-to-back pairs; placed here,
// two hard days, none in a row.
//
// HOW (a permutation of the week's tracks before any day is filled, like the 6 Sep reorder, so the week's work is the same
// multiset): every way of putting the leg tracks on his training days is scored, the leg tracks keeping their own order
// (squat before hinge as the split wrote them) and every other track keeping its order in the days left. Lowest first:
// hard days over three, back-to-back hard pairs (the week read round), leg days NOT on a class day, then how far the leg
// tracks moved (so a week already right is left exactly as it was). His chosen days are never moved or added; where they
// make it impossible (he lifts only between his classes) the best spread wins and nothing new is said.
// ---------------------------------------------------------------------------

/** Every k-subset of 0..n-1, in lexicographic order. */
function subsets(n: number, k: number): number[][] {
  const out: number[][] = []
  const rec = (start: number, acc: number[]) => {
    if (acc.length === k) { out.push([...acc]); return }
    for (let i = start; i < n; i++) { acc.push(i); rec(i + 1, acc); acc.pop() }
  }
  rec(0, [])
  return out
}

/** a < b, compared element by element. */
const lexLess = (a: readonly number[], b: readonly number[]) => { for (let j = 0; j < a.length; j++) if (a[j] !== b[j]) return a[j] < b[j]; return false }

/** The score of a week's hard days, lowest best: [days over three, back-to-back pairs]. */
function hardWeekCost(hard: ReadonlySet<number>): [number, number] {
  const f = hardDayFaults(hard)
  return [Math.max(0, hard.size - HARD_DAYS_A_WEEK), f.backToBack.length]
}

/**
 * The week's tracks with the leg sessions placed for his hard sport. `dayNames[i]` carries `tracks[i]`; returns a
 * permutation of `tracks` (the same tracks, other days' order kept). With no hard sport, or no leg track, or nothing
 * better available, the tracks come back exactly as given.
 */
export function placeLegDaysForHardSport<T extends string>(
  dayNames: readonly string[],
  tracks: readonly T[],
  activities: readonly ConcurrentActivity[] | null | undefined,
  isLegTrack: (track: T) => boolean,
): T[] {
  const sport = hardSportDays(activities)
  const legAt = tracks.map((t, i) => (isLegTrack(t) ? i : -1)).filter(i => i >= 0)
  const weekday = dayNames.map(dayIndex)
  if (sport.size === 0 || legAt.length === 0 || legAt.length === tracks.length || weekday.some(w => w < 0)) return [...tracks]
  const legs = legAt.map(i => tracks[i])
  const others = tracks.filter((_, i) => !legAt.includes(i))
  let best: { at: number[]; key: number[] } | null = null
  for (const at of subsets(tracks.length, legAt.length)) {
    const hard = new Set(sport)
    for (const p of at) hard.add(weekday[p])
    const [over, b2b] = hardWeekCost(hard)
    const offClass = at.filter(p => !sport.has(weekday[p])).length
    const moved = at.reduce((s, p, j) => s + Math.abs(p - legAt[j]), 0)
    const key = [over, b2b, offClass, moved]
    if (!best || lexLess(key, best.key)) best = { at, key }
  }
  const out: T[] = []
  let l = 0, o = 0
  for (let i = 0; i < tracks.length; i++) out.push(best!.at.includes(i) ? legs[l++] : others[o++])
  return out
}

/**
 * The session note's line for a heavy leg day that shares its day with a hard class (his ruling's how-to): lift earlier,
 * class later; a morning class asks for a gap. Read from the day as drawn, never stored, so a session moved off the class
 * day stops saying it. Null on any other day, and in a deload (no heavy legs).
 */
export function classDayLiftLine(day: Pick<WorkoutDay, 'day' | 'exercises'> | null | undefined, activities: readonly ConcurrentActivity[] | null | undefined, isDeload = false): string | null {
  if (!day || !isHeavyLegDay(day, isDeload)) return null
  const i = dayIndex(day.day)
  if (i < 0) return null
  const sport = (activities ?? []).find(a => activityCountsAsLoad(a) && [...activityDays([a])].some(d => dayIndex(d) === i))
  if (!sport) return null
  const name = sport.name.trim() || 'Class'
  return sport.timeOfDay === 'morning' ? CLASS_DAY_LIFT_WORDS.morningClass(name) : CLASS_DAY_LIFT_WORDS.later(name)
}
