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

/**
 * The version of the app's programming. 2 (11 Dec 2026): fewer exercises at three sets, a warm-up sized to the session,
 * shorter low-recovery weeks. 3 (12 Dec 2026, the lead): Builder B4's shape as merged to main (341e9b3: the progression
 * rules, the build-up by pattern and intensity, the cool-down, the capped reps); a plan stamped 2 was built before it and
 * is offered the update. 4 (12 Dec 2026, Builder B5g): the first-session calibration ramp (a testing-week main lift built
 * up to in the session, priced at the estimate; a short ramp at each later block start). Every plan saved before
 * versions existed reads as 1. 5 (15 Dec 2026, phase 3): the training he enjoys (workout-types.ts): his circuit, HIIT and
 * class formats, a class-style day and jump blocks; a format eased by the hard-day budget keeps its stations. 6 (21 Dec
 * 2026, Builder D1): the testing week reads a self-reported Advanced as Intermediate, and the ramp's target is the
 * testing week's price, never the bare estimate.
 */
export const PLAN_ENGINE_VERSION = 6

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
  version = PLAN_ENGINE_VERSION,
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
export function planIsOlder(weeks: readonly MesocycleWeek[], at: PlanAhead, mayChange?: (weekNumber: number, dayName: string) => boolean): boolean {
  const max = planStamp(weeks)
  return weeks.some(w => w.days.some(d => isSessionDay(d) && isAhead(at, w.week_number, d.day)
    && (!mayChange || mayChange(w.week_number, d.day)) && dayEngineVersion(d, max) < PLAN_ENGINE_VERSION))
}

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
  /** Saves the whole plan, keeping its start date. Throws when it did not save. */
  save: (weeks: MesocycleWeek[]) => Promise<void>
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
function mayOfferUpdate(live: Pick<PlanUpdateLive, 'mesocycle' | 'liveWeek' | 'planCreatedAt' | 'today' | 'paused'>): boolean {
  return live.mesocycle.length > 0 && !live.paused && !inTestingWeek(live.mesocycle, live.liveWeek)
    && planIsOlder(live.mesocycle, { liveWeek: live.liveWeek, planCreatedAt: live.planCreatedAt, today: live.today })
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
    outdated: mayOfferUpdate(live),
    plan: async () => (await real()).plan(),
    confirm: async seedKey => (await real()).confirm(seedKey),
    canUndo: () => landingStillUndoable(live.memory, now()),
    lastApplied: () => (landingStillUndoable(live.memory, now()) ? live.memory.landing!.text : null),
    undo: async () => (await real()).undo(),
  }
}
