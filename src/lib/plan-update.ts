// ---------------------------------------------------------------------------
// "UPDATE MY PLAN TO THE LATEST VERSION" (his words, 11 Dec 2026: "yes add the update my plan button").
//
// The plan engine keeps improving (fewer exercises at three sets, a warm-up sized to the session, shorter weeks on low
// recovery). A saved plan keeps the shape it was BUILT with, so somebody mid-plan never got any of it without starting
// again, and starting again cost him his place. This rebuilds the REST of his plan with today's engine and keeps:
//   - his place: the same week number, block, phase and start date (no week 1, no new testing week). The one rebuild
//     road does this already (rebuildAgainstProfile keeps week identity and the plan's created_at is preserved);
//   - every day before today and every day he has trained (the same road's guards; fromDate is today);
//   - his bans, the swaps that still fit, any temporary injury or kit change, and the weights the plan had already
//     moved up to (carryHerChoices). Today's card reads its weight off his LOG, so a lift he keeps continues from what
//     he lifted; a lift the update brings in starts from its estimate and the card says so.
//
// NO SECOND REBUILD. Everything goes through rebuildFromCurrentWeek, seeded, so the card is read off a TRIAL of the very
// rebuild Apply runs (run 5, H28). ONE CONTROLLER for both surfaces (the meal-refit pattern): App builds it, the
// Exercise line, Profile's row and the coach's card all plan, confirm and undo through it.
//
// THE VERSION rides on each day of the stored plan (WorkoutDay.engine_version, in the days jsonb, no migration). A day
// with none is version 1. Bump PLAN_ENGINE_VERSION whenever the session SHAPE generation produces changes; every plan
// stamped below it then reads "older" and is offered the update, never applied unasked.
// ---------------------------------------------------------------------------

import type { MesocycleWeek, UserProfile, WorkoutDay } from './types'
import type { PlanEditContext } from './plan-adaptations'
import { rebuildFromCurrentWeek } from './plan-invalidation'
import { describeRebuild } from './rebuild-card'
import { dayLengthParts, isMovementPrepRow } from './session-duration'
import { planDayDate, shortDate, weekdayIndex } from './plan-guard'
import { fingerprintWeeks, undoStillFits } from './offer-still-holds'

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

// ---------------------------------------------------------------------------
// THE WORDS. His brief: plain words, what changes ("Mondays: 6 exercises to 5, 3 sets each; warm-up 12 to 6 min"),
// what stays, Apply / Not now. Every number below is read off the trial, never written from what an update usually does.
// ---------------------------------------------------------------------------

export const PLAN_UPDATE_WORDS = {
  rowLabel: 'Update my plan',
  rowDetail: 'Rebuild the rest of your plan with the latest version. You keep your place, your logs and your weights.',
  line: 'Your plan can be updated to the latest version.',
  lineButton: 'See what changes',
  lead: 'Update your plan to the latest version?',
  why: "Your plan was built with an older version of the app's programming. This rebuilds the rest of it with the latest version.",
  position: (week: number, total: number) => `You stay in week ${week} of ${total}, on the same start date: no restart and no new testing week.`,
  stays: "Your logged sets, weights and swaps stay. Days you've trained aren't touched.",
  upToDate: 'Your plan is already up to date.',
  apply: 'Apply',
  notNow: 'Not now',
  applied: 'Your plan is updated to the latest version.',
  undone: 'Your plan is back as it was before the update.',
  failed: "Your plan couldn't be updated just now, so nothing has changed. Try again in a moment.",
  trainedSince: "You've trained on the updated plan since, so it stays as it is.",
  noPlan: "There's no plan to update yet.",
  noWeeksLeft: 'There are no weeks left in this plan to update.',
} as const

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

interface DayShape { exercises: number; sets: number[]; warmupMin: number; minutes: number }

function shapeOf(day: WorkoutDay | undefined): DayShape | null {
  if (!day || day.exercises.length === 0) return null
  const working = day.exercises.filter(e => !isMovementPrepRow(e))
  return {
    exercises: working.length,
    sets: working.map(e => e.sets),
    warmupMin: Math.round((day.warmup?.total_seconds ?? 0) / 60),
    minutes: dayLengthParts(day).workMinutes,
  }
}

function setsPhrase(sets: number[]): string {
  if (sets.length === 0) return ''
  const lo = Math.min(...sets)
  const hi = Math.max(...sets)
  return lo === hi ? `${plural(lo, 'set')} each` : `${lo}-${hi} sets each`
}

/**
 * One line per session day of the first week the update changes, in date order: "Mon 14 Dec: 6 exercises to 5, 3 sets
 * each; warm-up 12 to 6 min; about 58 to 47 min". A day whose shape did not move says what did ("new exercises").
 */
export function describeShapeChanges(before: MesocycleWeek[], after: MesocycleWeek[], planCreatedAt: string | undefined): string[] {
  const first = after.find((w, i) => JSON.stringify(w.days) !== JSON.stringify(before[i]?.days))
  if (!first) return []
  const was = before.find(w => w.week_number === first.week_number)
  const dateOf = (day: string) => planDayDate(planCreatedAt, first.week_number, day) ?? ''
  const names = [...new Set([...(was?.days ?? []).map(d => d.day), ...first.days.map(d => d.day)])]
    .sort((a, b) => (dateOf(a) && dateOf(b) ? dateOf(a).localeCompare(dateOf(b)) : weekdayIndex(a) - weekdayIndex(b)))
  const lines: string[] = []
  for (const day of names) {
    const bDay = was?.days.find(d => d.day === day)
    const aDay = first.days.find(d => d.day === day)
    if (JSON.stringify(bDay?.exercises ?? []) === JSON.stringify(aDay?.exercises ?? []) && JSON.stringify(bDay?.warmup ?? null) === JSON.stringify(aDay?.warmup ?? null)) continue
    const b = shapeOf(bDay)
    const a = shapeOf(aDay)
    const date = dateOf(day)
    const when = date ? shortDate(date) : day.slice(0, 3)
    if (!a && !b) continue
    if (!a) { lines.push(`${when}: becomes a rest day`); continue }
    if (!b) { lines.push(`${when}: a new session, ${plural(a.exercises, 'exercise')}, ${setsPhrase(a.sets)}`); continue }
    const parts: string[] = []
    parts.push(a.exercises === b.exercises ? `${plural(a.exercises, 'exercise')}, ${setsPhrase(a.sets)}` : `${plural(b.exercises, 'exercise')} to ${a.exercises}, ${setsPhrase(a.sets)}`)
    if (a.warmupMin !== b.warmupMin && (a.warmupMin > 0 || b.warmupMin > 0)) parts.push(`warm-up ${b.warmupMin} to ${a.warmupMin} min`)
    if (a.minutes !== b.minutes) parts.push(`about ${b.minutes} to ${a.minutes} min`)
    if (a.exercises === b.exercises && a.warmupMin === b.warmupMin && a.minutes === b.minutes && JSON.stringify(a.sets) === JSON.stringify(b.sets)) parts.push('new exercises')
    lines.push(`${when}: ${parts.join('; ')}`)
  }
  return lines.length > 0 ? [`Week ${first.week_number}, day by day: ${lines.join('. ')}.`] : []
}

// ---------------------------------------------------------------------------
// THE CONTROLLER: one trial, one confirm, one undo, for every surface.
// ---------------------------------------------------------------------------

export type PlanUpdateTrial =
  | { kind: 'up_to_date'; text: string }
  | { kind: 'error'; text: string }
  | {
      kind: 'offer'
      seedKey: string
      fromWeek: number
      fromDate: string
      lead: string
      why: string
      position: string
      /** What changes, read off the trial. */
      lines: string[]
      stays: string
    }

export type PlanUpdateOutcome = { ok: true; text: string } | { ok: false; text: string }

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

const planDaysChanged = (before: MesocycleWeek[], after: MesocycleWeek[]) => {
  const out: { weekNumber: number; dayName: string }[] = []
  for (const w of after) {
    const b = before.find(x => x.week_number === w.week_number)
    for (const name of new Set([...(b?.days ?? []).map(d => d.day), ...w.days.map(d => d.day)])) {
      if (JSON.stringify(b?.days.find(d => d.day === name) ?? null) !== JSON.stringify(w.days.find(d => d.day === name) ?? null)) out.push({ weekNumber: w.week_number, dayName: name })
    }
  }
  return out
}

/** The seed of the trial and the Apply: the same plan on the card and in the plan, for this person, version and day. */
function planUpdateSeedKey(profileId: string | undefined, today: string): string {
  return `plan-update:${profileId ?? 'anon'}:v${PLAN_ENGINE_VERSION}:${today}`
}

export function makePlanUpdateController(live: PlanUpdateLive): PlanUpdateController {
  const now = live.now ?? (() => Date.now())
  const ahead: PlanAhead = { liveWeek: live.liveWeek, planCreatedAt: live.planCreatedAt, today: live.today }
  const outdated = live.mesocycle.length > 0 && planIsOlder(live.mesocycle, ahead)

  const run = async (seedKey?: string) => {
    const context = await live.loadContext()
    const today = context.calendar.today
    const key = seedKey ?? planUpdateSeedKey(live.profile.id, today)
    const result = await rebuildFromCurrentWeek(live.profile, live.exclusions, live.mesocycle, live.liveWeek, context, { fromDate: today, seedKey: key })
    return { context, today, key, result }
  }

  return {
    outdated,
    async plan() {
      if (live.mesocycle.length === 0) return { kind: 'error', text: PLAN_UPDATE_WORDS.noPlan }
      if (!outdated) return { kind: 'up_to_date', text: PLAN_UPDATE_WORDS.upToDate }
      try {
        const { context, today, key, result } = await run()
        if (!result.ok || !result.mesocycle) {
          return result.error === 'There are no weeks left in this plan to rebuild.'
            ? { kind: 'error', text: PLAN_UPDATE_WORDS.noWeeksLeft }
            : { kind: 'error', text: PLAN_UPDATE_WORDS.failed }
        }
        if ((result.weeksChanged ?? []).length === 0) return { kind: 'up_to_date', text: PLAN_UPDATE_WORDS.upToDate }
        const start = { fromWeek: live.liveWeek, fromDate: today, said: 'from today' }
        const general = describeRebuild(live.mesocycle, result.mesocycle, { start, planCreatedAt: live.planCreatedAt, moves: context.calendar.moves, today })
        const shape = describeShapeChanges(live.mesocycle, result.mesocycle, live.planCreatedAt)
        // describeRebuild's own "Week N: Mon: focus" line says less than the shape line, so the shape line takes its place.
        const lines = [general[0], ...shape, ...general.slice(1).filter(l => !/^Week \d+: /.test(l))].filter(Boolean) as string[]
        return {
          kind: 'offer', seedKey: key, fromWeek: live.liveWeek, fromDate: today,
          lead: PLAN_UPDATE_WORDS.lead, why: PLAN_UPDATE_WORDS.why,
          position: PLAN_UPDATE_WORDS.position(live.liveWeek, live.mesocycle.length),
          lines, stays: PLAN_UPDATE_WORDS.stays,
        }
      } catch (err) {
        console.error('Plan update trial failed:', err)
        return { kind: 'error', text: PLAN_UPDATE_WORDS.failed }
      }
    },
    async confirm(seedKey) {
      if (live.mesocycle.length === 0) return { ok: false, text: PLAN_UPDATE_WORDS.noPlan }
      try {
        const { result } = await run(seedKey)
        if (!result.ok || !result.mesocycle) return { ok: false, text: PLAN_UPDATE_WORDS.failed }
        if ((result.weeksChanged ?? []).length === 0) return { ok: false, text: PLAN_UPDATE_WORDS.upToDate }
        const updated = stampEngineVersion(result.mesocycle, ahead)
        try {
          await live.save(updated)
        } catch (err) {
          console.error('Saving the updated plan failed:', err)
          return { ok: false, text: PLAN_UPDATE_WORDS.failed }
        }
        const weeks = updated.filter(w => w.week_number >= live.liveWeek).map(w => w.week_number)
        live.memory.landing = {
          previous: live.mesocycle,
          after: fingerprintWeeks(updated),
          weeks,
          changedDays: planDaysChanged(live.mesocycle, result.mesocycle),
          at: now(),
        }
        live.show(updated)
        return { ok: true, text: PLAN_UPDATE_WORDS.applied }
      } catch (err) {
        console.error('Plan update failed:', err)
        return { ok: false, text: PLAN_UPDATE_WORDS.failed }
      }
    },
    canUndo() {
      const l = live.memory.landing
      return !!l && now() - l.at <= PLAN_UPDATE_UNDO_MS
    },
    async undo() {
      const l = live.memory.landing
      if (!l) return { ok: false, text: "There's no update to undo." }
      if (now() - l.at > PLAN_UPDATE_UNDO_MS) return { ok: false, text: 'Undo only lasts 10 minutes, so nothing was changed.' }
      if (!undoStillFits(l.after, live.mesocycle, l.weeks)) return { ok: false, text: "It's been changed again since, so nothing was changed. Undo the newer change first." }
      const context = await live.loadContext()
      if (l.changedDays.some(d => context.isProtected(d.weekNumber, d.dayName))) return { ok: false, text: PLAN_UPDATE_WORDS.trainedSince }
      try {
        await live.save(l.previous)
      } catch (err) {
        console.error('Putting the plan back failed:', err)
        return { ok: false, text: "That didn't undo, so nothing was changed. Try again in a moment." }
      }
      live.memory.landing = null
      live.show(l.previous)
      return { ok: true, text: PLAN_UPDATE_WORDS.undone }
    },
  }
}
