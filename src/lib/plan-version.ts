// ---------------------------------------------------------------------------
// THE PLAN'S VERSION, AND THE CONTROLLER'S LIGHT HALF (plan-update.ts holds the rest; his "yes add the update my plan
// button", 11 Dec 2026). Split so opening the app costs nothing: App reads whether the plan is older and stamps new
// plans from here, and the trial, the card's words and the rebuild load only when they are asked for.
// ---------------------------------------------------------------------------

import type { MesocycleWeek, UserProfile, WorkoutDay } from './types'
import type { PlanEditContext } from './plan-adaptations'
import type { PlanUpdateTrial, PlanUpdateOutcome } from './plan-update'
import { planDayDate } from './plan-guard'

/**
 * The version of the app's programming. 2 (11 Dec 2026): fewer exercises at three sets, a warm-up sized to the session,
 * shorter low-recovery weeks. Every plan saved before this reads as 1.
 */
export const PLAN_ENGINE_VERSION = 2

/** A day stamped before versions existed is version 1. */
export function dayEngineVersion(day: Pick<WorkoutDay, 'engine_version'>): number {
  return typeof day.engine_version === 'number' && Number.isFinite(day.engine_version) ? day.engine_version : 1
}

/** Where "ahead" starts: the live week, and within it today. Without a start date, the whole live week counts. */
export interface PlanAhead { liveWeek: number; planCreatedAt?: string; today?: string }

const isAhead = (at: PlanAhead, weekNumber: number, dayName: string): boolean => {
  if (weekNumber < at.liveWeek) return false
  if (!at.today) return true
  const date = planDayDate(at.planCreatedAt, weekNumber, dayName)
  return date == null || date >= at.today
}

/**
 * Every day from today on, stamped with today's version. A day before today is history and is left exactly as it was,
 * marker and all. A new array; the input is never touched.
 */
export function stampEngineVersion(weeks: MesocycleWeek[], at: PlanAhead, version = PLAN_ENGINE_VERSION): MesocycleWeek[] {
  return weeks.map(w => {
    if (w.week_number < at.liveWeek) return w
    let touched = false
    const days = w.days.map(d => {
      if (!isAhead(at, w.week_number, d.day)) return d
      touched = true
      return { ...d, engine_version: version }
    })
    return touched ? { ...w, days } : w
  })
}

const isSession = (d: WorkoutDay): boolean => d.exercises.length > 0 || !!d.plannedActivity

/**
 * Whether the plan AHEAD was built by an older engine: any session from today on carrying a lower version. Days already
 * behind him are history and never make a plan "older".
 */
export function planIsOlder(weeks: readonly MesocycleWeek[], at: PlanAhead): boolean {
  return weeks.some(w => w.days.some(d => isSession(d) && isAhead(at, w.week_number, d.day) && dayEngineVersion(d) < PLAN_ENGINE_VERSION))
}

/** What an Apply left, so its Undo can put back exactly the plan before it, and only while the plan is as it left it. */
export interface PlanUpdateLanding {
  previous: MesocycleWeek[]
  after: Record<string, string>
  weeks: number[]
  /** The (week, day) rows the update changed: a set logged on one since makes the update stay. */
  changedDays: { weekNumber: number; dayName: string }[]
  at: number
}

export const PLAN_UPDATE_UNDO_MS = 10 * 60 * 1000

export interface PlanUpdateController {
  /** The plan ahead was built by an older engine. Cheap; the trial decides whether anything would change. */
  outdated: boolean
  plan(): Promise<PlanUpdateTrial>
  confirm(seedKey: string): Promise<PlanUpdateOutcome>
  /** True while an Apply from the last ten minutes could still be put back. */
  canUndo(): boolean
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
  /** Which days are trained, and what is temporarily eased off, read at the moment of the tap. */
  loadContext: () => Promise<PlanEditContext>
  /** Saves the whole plan, keeping its start date. Throws when it did not save. */
  save: (weeks: MesocycleWeek[]) => Promise<void>
  /** Makes the plan the one every screen shows. */
  show: (weeks: MesocycleWeek[]) => void
  /** Where the last Apply is remembered (App holds it, so a new controller each render still knows it). */
  memory: { landing: PlanUpdateLanding | null }
  /** Elapsed time, for the Undo window: the real clock, never the app's (a dev "today" must not move it). */
  now?: () => number
}

/**
 * The controller App builds on every render: `outdated` and `canUndo` are answered here, and the trial, Apply and Undo
 * load plan-update.ts the first time one is asked for. The same object goes to every surface.
 */
export function makeLazyPlanUpdateController(live: PlanUpdateLive): PlanUpdateController {
  const now = live.now ?? (() => Date.now())
  const real = () => import('./plan-update').then(m => m.makePlanUpdateController(live))
  return {
    outdated: live.mesocycle.length > 0 && planIsOlder(live.mesocycle, { liveWeek: live.liveWeek, planCreatedAt: live.planCreatedAt, today: live.today }),
    plan: async () => (await real()).plan(),
    confirm: async seedKey => (await real()).confirm(seedKey),
    canUndo: () => !!live.memory.landing && now() - live.memory.landing.at <= PLAN_UPDATE_UNDO_MS,
    undo: async () => (await real()).undo(),
  }
}
