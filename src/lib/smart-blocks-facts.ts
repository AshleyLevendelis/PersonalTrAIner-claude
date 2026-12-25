// ---------------------------------------------------------------------------
// SMARTER BLOCKS: THE FACTS, READ FROM THE STORE (smart-blocks-controller.ts asks; docs/plans/smart-blocks.md).
//
// EVERY DAY IS CLASSIFIED BY THE WEEK STRIP'S OWN BUILDER (useTrainingWeek.ts buildTrainingWeekDays, the reader behind
// Home's "N of M", the coach's week review and the strip): the lead's review of 15 Dec 2026, HIGH 2-3. So a day marked
// missed, a rest he chose and a swap with nothing logged are never "trained"; a moved session counts where it ran; a
// swap with its activity logged counts as done (his 8 Nov "Count it as a session"); and a session trained on another
// day is work done (tallySessions, smart-blocks.ts). No second definition of a session done lives here.
//
// ANY read that fails makes the whole answer `readFailed`, and the controller offers nothing: a failed read is never "he
// trained nothing" (the week read throws on a failed set read; moves use the checked read; each lift's history and the
// last session are read STRICT). Lift dates are his LOCAL dates, as every other date here is (LOW 8).
// ---------------------------------------------------------------------------

import { buildTrainingWeekDays, dayCountsAsDone, dayCountsTowardWeek } from '../hooks/useTrainingWeek'
import { getWeeklyDashboard, getSessionMovesInRangeChecked, type WeeklyDashboardDay } from './daily-tracking'
import { weekWithLocalWork } from './week-local-work'
import { getExerciseHistory, type ExerciseHistorySession } from './exercise-history'
import { getExerciseId } from './exercise-db'
import { getLastWorkingSessionDate } from './set-log-store'
import { planPausedSince } from './plan-pause'
import { dayHasSession } from './day-verbs'
import { addDays, type SessionMove } from './session-move'
import { mondayOfDate, type LiftSessionPoint, type SmartBlockDay } from './smart-blocks'
import type { SmartBlockFacts } from './smart-blocks-controller'
import type { MesocycleWeek, WorkoutDay } from './types'

/** A session's top set: the heaviest weight, and the most reps done at it. */
function liftPoint(s: ExerciseHistorySession): LiftSessionPoint {
  const atTop = s.sets.filter(x => !x.isBodyweight && x.weightKg === s.topSetWeightKg)
  const topReps = atTop.length > 0 ? Math.max(...atTop.map(x => x.repsCompleted)) : s.topSetReps
  return { date: s.date, topKg: s.topSetWeightKg, topReps, e1rm: s.topSetE1RM }
}

export interface SmartBlockFactsRequest {
  from: string
  /** Today (local YYYY-MM-DD). */
  to: string
  mainLifts: string[]
  mesocycle: MesocycleWeek[]
  planCreatedAt: string | undefined
  /** Today's plan week's days (what the strip is handed for today's week). */
  livePlan: WorkoutDay[]
}

/** The store reads, injectable so the gate drives this very reader on fake rows (test:smart-blocks §8). */
export interface SmartBlockFactsDeps {
  /** The week strip's read: throws on any failed read. */
  readDays: (from: string, to: string) => Promise<WeeklyDashboardDay[]>
  readMoves: (from: string, to: string) => Promise<{ moves: SessionMove[]; failed: boolean }>
  /** One lift's history, STRICT (throws on a failed read) and on local dates. */
  readLift: (name: string) => Promise<ExerciseHistorySession[]>
  /** The last working session before a date, STRICT. */
  readLastSession: (before: string) => Promise<string | null>
  pausedSince: () => string | null
}

function storeDeps(profileId: string): SmartBlockFactsDeps {
  return {
    readDays: (from, to) => getWeeklyDashboard(profileId, from, to).then(week => weekWithLocalWork(profileId, week, from, to, true)),
    readMoves: (from, to) => getSessionMovesInRangeChecked(profileId, from, to),
    readLift: name => getExerciseHistory(profileId, getExerciseId(name), 300, { strict: true, localDates: true, progression: true }),
    readLastSession: before => getLastWorkingSessionDate(profileId, before, undefined, { strict: true }),
    pausedSince: () => planPausedSince(profileId),
  }
}

export async function loadSmartBlockFacts(profileId: string, req: SmartBlockFactsRequest, deps: SmartBlockFactsDeps = storeDeps(profileId)): Promise<SmartBlockFacts> {
  try {
    // WHOLE MONDAY-TO-SUNDAY WEEKS, from the Monday of the first date to the Sunday of today's week.
    const firstMonday = mondayOfDate(req.from)
    const lastMonday = mondayOfDate(req.to)
    const [dashboard, moves] = await Promise.all([deps.readDays(firstMonday, addDays(lastMonday, 6)), deps.readMoves(firstMonday, addDays(lastMonday, 6))])
    if (moves.failed) return { days: [], lifts: {}, readFailed: true }
    const pausedSince = deps.pausedSince()
    const days: SmartBlockDay[] = []
    for (let m = firstMonday; m <= lastMonday; m = addDays(m, 7)) {
      const week = buildTrainingWeekDays({
        monday: new Date(`${m}T12:00:00`), today: req.to, plan: req.livePlan, mesocycle: req.mesocycle,
        planCreatedAt: req.planCreatedAt, dashboard, moves: moves.moves, loading: false, pausedSince, profileId,
      })
      for (const d of week) {
        const done = dayCountsAsDone(d)
        // A workout of his own beside a session he left is still a day trained (own-day.ts); the session stays not done.
        const worked = done || d.state === 'done' || d.state === 'partial' || !!d.workingLogs?.some(l => l.own)
        const effort = (dashboard.find(x => x.date === d.date)?.session as { effort?: number | null } | null | undefined)?.effort ?? null
        days.push({ date: d.date, counts: dayCountsTowardWeek(d), done, worked, extra: worked && !dayHasSession(d.session), effort })
      }
    }
    const lifts: Record<string, LiftSessionPoint[]> = {}
    await Promise.all(req.mainLifts.map(async name => {
      const history = await deps.readLift(name)
      lifts[name] = history.filter(s => s.date >= req.from && s.date <= req.to).map(liftPoint).sort((a, b) => a.date.localeCompare(b.date))
    }))
    const lastSessionBefore = await deps.readLastSession(req.to)
    return { days, lifts, lastSessionBefore }
  } catch (err) {
    console.error('Reading the facts for the block review failed:', err)
    return { days: [], lifts: {}, readFailed: true }
  }
}
