// ---------------------------------------------------------------------------
// THE PLAN'S VERSION, AND THE CONTROLLER'S LIGHT HALF (plan-update.ts holds the rest; his "yes add the update my plan
// button", 11 Dec 2026). Split so opening the app costs nothing: App reads whether the plan is older and stamps new
// plans from here, and the trial, the card's words and the rebuild load only when they are asked for.
//
// THE VERSION RIDES ON EACH DAY (WorkoutDay.engine_version, in the days jsonb, no migration), and a day WITHOUT one
// takes the plan's own: the highest stamp anywhere in the plan, else 1 (the lead's review, 11 Dec 2026, R1). That one
// read rule is what keeps a current plan current through every other road that writes the plan: a Profile or coach
// rebuild, an injury or kit change, a ceiling re-price, a swap, an added exercise on a rest row, a cardio session put on
// a day. Each of them splices days built by TODAY's generator, or copies days, into a plan, and none of them has to know
// about versions: an unstamped day in a stamped plan reads as the plan does. A plan saved before versions existed has
// no stamp anywhere and reads 1. Bump PLAN_ENGINE_VERSION and every stamp in every plan is below it, so all are offered.
// ---------------------------------------------------------------------------

import type { MesocycleWeek, UserProfile, WorkoutDay } from './types'
import type { PlanEditContext } from './plan-adaptations'
import type { PlanUpdateTrial, PlanUpdateOutcome } from './plan-update'
import { planDayDate } from './plan-guard'
import { planSource } from './plan-source'
import { enjoyedTrainingOf } from './enjoyed-training'

/**
 * The version of the app's programming. 2 (11 Dec 2026): fewer exercises at three sets, a warm-up sized to the session,
 * shorter low-recovery weeks. 3 (12 Dec 2026, the lead): Builder B4's shape as merged to main (341e9b3: the progression
 * rules, the build-up by pattern and intensity, the cool-down, the capped reps); a plan stamped 2 was built before it and
 * is offered the update. 4 (12 Dec 2026, Builder B5g): the first-session calibration ramp (a testing-week main lift built
 * up to in the session, priced at the estimate; a short ramp at each later block start). Every plan saved before
 * versions existed reads as 1. 5 (15 Dec 2026, phase 3): the training he enjoys (workout-types.ts): his circuit, HIIT and
 * class formats, a class-style day and jump blocks; a format eased by the hard-day budget keeps its stations. 6 (21 Dec
 * 2026, Builder D1): the testing week reads a self-reported Advanced as Intermediate, and the ramp's target is the
 * testing week's price, never the bare estimate. 7 (22 Dec 2026): an assisted lift's help carries on from block to block
 * instead of starting again, and holds from 28 weeks pregnant or with no due date; a week's note asks for no harder an
 * effort than its sets. 8 (25 Dec 2026, plans-to-nine wave 1): a health tick changes the kind of training (no jumps, no set
 * under six reps, no heavy blocks, easy cardio until weeks are logged), bodyweight moves start where the person is, a push
 * in every week, hard cardio in loading weeks only, seven chosen days as six. Not a SAFETY_FIX_VERSIONS version: those carry
 * a weight on the same exercise, and this one changes which exercises. 9 (26 Dec 2026, the coaches' re-mark): first weights for hack
 * and belt squats and good mornings, a sore back's trunk work, dips, belts, the overhead press for someone under the bar, and
 * the pregnancy holds. An offer too, but for the first weights that were too heavy, which reach him on their own (SAFETY_FIX_VERSIONS).
 * 10 (27 Dec 2026, wave 2): every big muscle's week inside its band of sets, two full-body days for a two-day week, exercises at
 * three sets, and reps that stay inside the estimate for someone held at it. An ordinary offer, never a safety fix: it changes
 * which exercises and how many sets. A plan at 8 gets 9's weights on its own first and then this offer; one at 9, the offer alone.
 * 11 (28 Dec 2026, the paired mark): a loaded compound leaves three to four reps with high blood pressure, a heart condition or
 * diabetes, a lift he gave a weight for stays inside it, and a sore back lands on nothing. An offer for now.
 * 12 (2 Jan 2027): the session blueprints (plan-source.ts). Each session is written as a whole, the way a coach writes one, and most exercises
 * are new; every saved plan is older and is offered it. Never a safety fix: it changes which exercises.
 */
export const PLAN_ENGINE_VERSION = 12
/**
 * 12 IS THE SESSION SHEET, AND THE SHEET DOES NOT WRITE EVERYBODY'S WEEK (circuits, classes and jump training, the walking pathway, one day or
 * seven). Those plans come from the old generator, which 12 did not change: 11 is the latest for them, so nobody is offered an update that
 * would only draw the same plan again. Their plan is stamped 11, so the day the sheet does write their week they are offered it.
 */
export const OLD_GENERATOR_VERSION = 11
export function latestVersionFor(profile: Pick<UserProfile, 'training_days'> & { enjoyed_training?: readonly string[] | null } | null | undefined): number {
  const days = profile?.training_days?.filter(d => d.available).length
  return planSource() === 'scored' || enjoyedTrainingOf(profile).length > 0 || (days != null && (days < 2 || days > 6)) ? OLD_GENERATOR_VERSION : PLAN_ENGINE_VERSION
}
/** What a plan made now is stamped: by who made it. */
const versionMade = (weeks: readonly MesocycleWeek[]): number =>
  weeks[weeks.length - 1]?.days.some(d => d.day_type && d.exercises.length > 0) ? PLAN_ENGINE_VERSION : OLD_GENERATOR_VERSION

/**
 * SAFETY FIXES (his ruling 21 Dec 2026, "Apply safety fixes silently", over offer-only and over always-apply). A version
 * listed here fixed something that could hurt him (a weight too heavy to start at). A plan ahead built before it is
 * worked out again ON ITS OWN, on a trial of the one update road (plan-update.ts: the same rebuild, the same guards), and
 * ONLY THE PRESCRIPTION of a slot whose exercise is the same in both is carried onto his plan (the lead's decision, 21 Dec
 * 2026: never an exercise, a slot, the order or a warm-up drill; never a weight he set or lifted); he is told after, with
 * Undo. The rest of the new version stays the "Update my plan" offer. Every other version stays an offer.
 * Applied in the testing week too (the offer waits for it to end), because 6's fix lives in the testing week.
 * MARK A VERSION HERE IN THE SAME CHANGE THAT BUMPS PLAN_ENGINE_VERSION FOR A SAFETY FIX.
 *   6 (21 Dec 2026, Builder D1): the testing week's first-session weights (a self-reported Advanced priced as
 *     Intermediate; the ramp's target the testing week's price), after his live report of an implied max of 2.5x body weight.
 *   9 (26 Dec 2026, the coaches' re-mark): the hack squat, belt squat, good morning and weight belt nobody had lifted, printed at
 *     up to three times the squat. Those four alone; everything else 9 changed stays the offer.
 */
export const SAFETY_FIX_VERSIONS: readonly number[] = [6, 9]

/**
 * WHAT A SILENT SAFETY FIX MAY CARRY (the lead's decision, 21 Dec 2026, CSCS and his "nothing changes silently"): only the
 * PRESCRIPTION of a slot whose exercise is the same in his plan and in the rebuild, and only where the fix lives:
 *   weeks: 'testing_week' carries into the testing week alone; 'all' into every week ahead.
 *   setsAndReps: true carries sets and reps too, for a fix that needs them; otherwise the weight alone.
 * Never a different exercise, an added or removed slot, a new order or a changed warm-up drill, never a heavier weight:
 * those stay the "Update my plan" offer's. EVERY SAFETY VERSION NEEDS A LINE HERE.
 *   line: what he is told after, NAMING THE FIX (his ruling 21 Dec 2026, "Name the fix"; his first pick, a generic line,
 *     was a mis-tap he withdrew). A new version's sentence is his to approve.
 *   6: the testing week alone, weight alone. Measured on his kind of plan (scripts/fixtures/safety-fix-pre-d1-plan.json,
 *     built by the engine before D1): the rebuild keeps the later loading weeks at the old prices (weights the plan had
 *     moved up to carry on a rebuild) and re-prices the deloads, so carrying every week put a deload at 44% of the week
 *     before it. The later weeks are provisional until the testing week is logged, which re-prices them from what he
 *     lifted; the unverified first-session weight is the part that could hurt him.
 *   9: every week ahead, but `only` those lifts and only where the figure is the old guess (repriced-lifts.ts): the same trap is met
 *     block by block, a deload coming down by the share its loading weeks did (plan-update.ts carryRepriced). THE SENTENCE IS
 *     HIS: approved 27 Dec 2026.
 */
export const SAFETY_FIX_REACH: Readonly<Record<number, { weeks: 'testing_week' | 'all'; setsAndReps: boolean; only?: 'repriced'; line: string }>> = {
  6: { weeks: 'testing_week', setsAndReps: false, line: 'Your first-session weights were made lighter to keep you safe.' },
  9: { weeks: 'all', setsAndReps: false, only: 'repriced', line: 'Your hack squat, belt squat, good morning and weight-belt weights were made lighter to keep you safe.' },
}
/** The versions treated as safety fixes: SAFETY_FIX_VERSIONS, or a browser driver's own list (its offer section needs none). */
function safetyFixVersions(): readonly number[] {
  const t = (globalThis as { __safetyFixVersionsForTest?: unknown }).__safetyFixVersionsForTest
  return Array.isArray(t) ? t.filter((v): v is number => typeof v === 'number') : SAFETY_FIX_VERSIONS
}

const stampOf = (day: Pick<WorkoutDay, 'engine_version'>): number | null =>
  typeof day.engine_version === 'number' && Number.isFinite(day.engine_version) ? day.engine_version : null

/** The highest stamp anywhere in the plan, or null for a plan saved before versions existed. */
export function planStamp(weeks: readonly MesocycleWeek[]): number | null {
  let best: number | null = null
  for (const w of weeks) for (const d of w.days) { const s = stampOf(d); if (s != null && (best == null || s > best)) best = s }
  return best
}

/** A day's version: its own stamp, else the plan's (an inserted or copied row reads as the plan does), else 1. */
export function dayEngineVersion(day: Pick<WorkoutDay, 'engine_version'>, planMax: number | null = null): number {
  return stampOf(day) ?? planMax ?? 1
}

/** Where "ahead" starts: the live week, and within it today. Without a start date, the whole live week counts. */
export interface PlanAhead { liveWeek: number; planCreatedAt?: string; today?: string }

function isAhead(at: PlanAhead, weekNumber: number, dayName: string): boolean {
  if (weekNumber < at.liveWeek) return false
  if (!at.today) return true
  const date = planDayDate(at.planCreatedAt, weekNumber, dayName)
  return date == null || date >= at.today
}

/**
 * Days stamped with today's version: every day ahead (a new plan: `{ liveWeek: 1 }` stamps them all), or only those
 * `only` names (the update stamps the days it regenerated, never a kept or protected one). A day before today is
 * history and is left exactly as it was. A new array; the input is never touched.
 */
export function stampEngineVersion(
  weeks: MesocycleWeek[],
  at: PlanAhead,
  only?: (weekNumber: number, dayName: string) => boolean,
  version = versionMade(weeks),
): MesocycleWeek[] {
  return weeks.map(w => {
    if (w.week_number < at.liveWeek) return w
    let touched = false
    const days = w.days.map(d => {
      if (!isAhead(at, w.week_number, d.day) || (only && !only(w.week_number, d.day))) return d
      touched = true
      return { ...d, engine_version: version }
    })
    return touched ? { ...w, days } : w
  })
}

const isSessionDay = (d: WorkoutDay): boolean => d.exercises.length > 0 || !!d.plannedActivity

/**
 * Whether the plan AHEAD was built by an older engine: any session from today on whose version is lower. Days already
 * behind him are history and never make a plan "older". `mayChange` narrows it to days the update could change (not
 * trained, not owed): the trial passes it, so a plan whose only older day is one nothing may touch is up to date.
 */
export function planIsOlder(weeks: readonly MesocycleWeek[], at: PlanAhead, mayChange?: (weekNumber: number, dayName: string) => boolean, latest = PLAN_ENGINE_VERSION): boolean {
  const max = planStamp(weeks)
  return weeks.some(w => w.days.some(d => isSessionDay(d) && isAhead(at, w.week_number, d.day)
    && (!mayChange || mayChange(w.week_number, d.day)) && dayEngineVersion(d, max) < latest))
}

/**
 * THE NEWEST SAFETY FIX THE PLAN AHEAD IS MISSING, or null: a session from today on (and one the update may change,
 * when `mayChange` is given) whose version is below a safety version. Days behind him are history and never count.
 */
export function pendingSafetyFix(
  weeks: readonly MesocycleWeek[], at: PlanAhead, mayChange?: (weekNumber: number, dayName: string) => boolean,
  fixes: readonly number[] = safetyFixVersions(),
): number | null {
  const max = planStamp(weeks)
  let lowest = Infinity
  for (const w of weeks) for (const d of w.days) {
    if (isSessionDay(d) && isAhead(at, w.week_number, d.day) && (!mayChange || mayChange(w.week_number, d.day))) lowest = Math.min(lowest, dayEngineVersion(d, max))
  }
  const missing = fixes.filter(v => v <= PLAN_ENGINE_VERSION && v > lowest)
  return missing.length > 0 ? Math.max(...missing) : null
}

/** A safety fix he undid is never applied again on its own on this phone (it stays an update he can ask for); one Undo of two is both, so an older one counts too. */
const safetyUndoneKey = (profileId: string | undefined) => `fitplan_safety_fix_undone:${profileId ?? 'anon'}`
function safetyFixUndone(profileId: string | undefined, version: number): boolean {
  try { return Number(localStorage.getItem(safetyUndoneKey(profileId)) ?? 0) >= version } catch { return false }
}
export function rememberSafetyUndone(profileId: string | undefined, version: number): void {
  try { localStorage.setItem(safetyUndoneKey(profileId), String(version)) } catch { /* this phone keeps nothing: asked again next open */ }
}

/**
 * A SAFETY FIX ALREADY CARRIED (or found with nothing to carry) for this plan, on this phone: not tried again on every
 * open. The plan is named by its start; a new plan is built at today's version and never misses a fix. Bookkeeping on
 * the phone, never a write to his plan (the lead: if nothing changes, nothing is written). Another phone tries once and
 * finds the same answer, because a silent fix carries only what the rebuild would price differently.
 */
const safetyCheckedKey = (profileId: string | undefined) => `fitplan_safety_fix_checked:${profileId ?? 'anon'}`
function safetyFixChecked(profileId: string | undefined, version: number, planCreatedAt: string | undefined): boolean {
  try { return localStorage.getItem(safetyCheckedKey(profileId)) === `${version}|${planCreatedAt ?? ''}` } catch { return false }
}
export function rememberSafetyChecked(profileId: string | undefined, version: number, planCreatedAt: string | undefined): void {
  try { localStorage.setItem(safetyCheckedKey(profileId), `${version}|${planCreatedAt ?? ''}`) } catch { /* tried again next open */ }
}

/** Was this one version undone, or already dealt with for this plan, on this phone? A plan missing two takes only the one it has not had. */
export const safetyFixSettled = (profileId: string | undefined, version: number, planCreatedAt: string | undefined): boolean =>
  safetyFixUndone(profileId, version) || safetyFixChecked(profileId, version, planCreatedAt)

/** What an Apply left, so its Undo can put back exactly the plan before it, and only while the plan is as it left it. */
export interface PlanUpdateLanding {
  previous: MesocycleWeek[]
  after: Record<string, string>
  weeks: number[]
  /** The (week, day) rows the update changed: a set logged on one since makes the update stay. */
  changedDays: { weekNumber: number; dayName: string }[]
  /** The line said after Apply, shown again wherever the update is drawn while its Undo lasts. */
  text: string
  at: number
  /** Set when it was a safety fix applied on its own: its Undo is remembered, so it is not applied again. */
  safety?: number
}

export const PLAN_UPDATE_UNDO_MS = 10 * 60 * 1000

/** Where App keeps what outlives one render: the last Apply (one slot), and the day's trial for this plan. */
export interface PlanUpdateMemory {
  landing: PlanUpdateLanding | null
  trial?: { key: string; result: PlanUpdateTrial }
}

export interface PlanUpdateController {
  /** The plan ahead may be older: no pause, no testing week, a session ahead below today's version. The trial decides. */
  outdated: boolean
  /** A safety fix the plan ahead is missing (not paused, not undone here): App applies it on its own. Null: none. */
  safetyFix: number | null
  /** Applies the pending safety fix down the update's road; its line and Undo are lastApplied's. Null: nothing said. */
  applySafetyFix(): Promise<PlanUpdateOutcome | null>
  plan(): Promise<PlanUpdateTrial>
  confirm(seedKey: string): Promise<PlanUpdateOutcome>
  /** True while an Apply from the last ten minutes could still be put back. */
  canUndo(): boolean
  /** The last Apply's line, while its Undo lasts (the screen's line and the coach's card read the same slot). */
  lastApplied(): string | null
  undo(): Promise<PlanUpdateOutcome>
}

export interface PlanUpdateLive {
  profile: UserProfile
  mesocycle: MesocycleWeek[]
  planCreatedAt: string | undefined
  exclusions: string[]
  liveWeek: number
  /** Today on the app's clock (YYYY-MM-DD): days before it are history and never make the plan "older". */
  today: string
  /** The plan is paused (his "Add a pause", or her due date): nothing is offered until it runs again. */
  paused: boolean
  /** Which days are trained, and what is temporarily eased off, read at the moment of the tap. */
  loadContext: () => Promise<PlanEditContext & { readFailed?: boolean }>
  /** Saves the whole plan, keeping its start date. Throws when it did not save. `forApp`: nobody tapped for it, so it waits behind what he does. */
  save: (weeks: MesocycleWeek[], forApp?: boolean) => Promise<void>
  /** Makes the plan the one every screen shows. */
  show: (weeks: MesocycleWeek[]) => void
  /** Where the last Apply and the day's trial are remembered (App holds it; a new controller each render still knows). */
  memory: PlanUpdateMemory
  /** Elapsed time, for the Undo window: the real clock, never the app's (a dev "today" must not move it). */
  now?: () => number
}

/** The live week is the testing week: it is finding his weights, so the update waits until it is done. */
export function inTestingWeek(weeks: readonly MesocycleWeek[], liveWeek: number): boolean {
  return !!weeks.find(w => w.week_number === liveWeek)?.isCalibrationWeek
}

/** Offered at all: a plan, running, past its testing week, with a session ahead below today's version. */
function mayOfferUpdate(live: Pick<PlanUpdateLive, 'profile' | 'mesocycle' | 'liveWeek' | 'planCreatedAt' | 'today' | 'paused'>): boolean {
  return live.mesocycle.length > 0 && !live.paused && !inTestingWeek(live.mesocycle, live.liveWeek)
    && planIsOlder(live.mesocycle, { liveWeek: live.liveWeek, planCreatedAt: live.planCreatedAt, today: live.today }, undefined, latestVersionFor(live.profile))
}

/** A safety fix to apply on its own: running, not undone on this phone, missing from the plan ahead (testing week or not). */
export function safetyFixToApply(live: Pick<PlanUpdateLive, 'mesocycle' | 'liveWeek' | 'planCreatedAt' | 'today' | 'paused' | 'profile'>): number | null {
  if (live.mesocycle.length === 0 || live.paused) return null
  const v = pendingSafetyFix(live.mesocycle, { liveWeek: live.liveWeek, planCreatedAt: live.planCreatedAt, today: live.today })
  return v != null && !safetyFixUndone(live.profile.id, v) && !safetyFixChecked(live.profile.id, v, live.planCreatedAt) ? v : null
}

export function landingStillUndoable(memory: PlanUpdateMemory, now: number): boolean {
  return !!memory.landing && now - memory.landing.at <= PLAN_UPDATE_UNDO_MS
}

/**
 * The controller App builds on every render: `outdated`, `canUndo` and `lastApplied` are answered here, and the trial,
 * Apply and Undo load plan-update.ts the first time one is asked for. The same object goes to every surface.
 */
export function makeLazyPlanUpdateController(live: PlanUpdateLive): PlanUpdateController {
  const now = live.now ?? (() => Date.now())
  const real = () => import('./plan-update').then(m => m.makePlanUpdateController(live))
  return {
    // A SAFETY FIX ABOUT TO BE APPLIED ON ITS OWN is not offered as well (App applies it once the server's plan is in).
    outdated: safetyFixToApply(live) == null && mayOfferUpdate(live),
    safetyFix: safetyFixToApply(live),
    applySafetyFix: async () => (await real()).applySafetyFix(),
    plan: async () => (await real()).plan(),
    confirm: async seedKey => (await real()).confirm(seedKey),
    canUndo: () => landingStillUndoable(live.memory, now()),
    lastApplied: () => (landingStillUndoable(live.memory, now()) ? live.memory.landing!.text : null),
    undo: async () => (await real()).undo(),
  }
}
