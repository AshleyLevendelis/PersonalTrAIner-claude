// ---------------------------------------------------------------------------
// LOADS WHAT A PLAN-CHANGING PATH MUST KNOW BEFORE IT RUNS — the one I/O half
// of plan-guard.ts and effective-constraints.ts, which are both pure.
//
// Every path that replaces days of a live plan (an adaptation, a kit change,
// each rebuild offer, ending an adaptation) asks this for its context and is
// not able to run without one: the functions it calls take a required
// `PlanEditContext`. See plan-adaptations.ts.
//
// WHEN A READ FAILS, IT PROTECTS MORE, NOT LESS. If the app cannot find out
// what has been logged today it treats today as trained and says so in the
// console. Nothing is ever changed on the strength of "could not check".
// ---------------------------------------------------------------------------

import { supabase } from './supabase'
import { getSessionMovesInRangeChecked } from './daily-tracking'
import { getAppNow, getLocalDateString } from './dev-clock'
import { getLocalSetsForDate } from './set-log-store'
import { getActiveSessionRecord } from './active-session-store'
import { getActiveAdaptationsChecked, type PlanAdaptationRow } from './plan-adaptations-store'
import { buildDayGuard, buildBanGuard, type DayGuard } from './plan-guard'
import { addDays, type SessionMove } from './session-move'
import { isCircuitSet, type SetRowLike } from './circuit-sets'
import { baseWeeksFrom, provenFrom, provenKgFrom, loggedMaxFrom, loggedLiftsFrom, knownTrainingHistory, noteTrainingHistory, BASE_LOOKBACK_WEEKS, PROVEN_REPS, type TrainingHistory } from './training-base'
import { GIVES_WAY_MOVES, HELD_BACK_MOVES } from './first-block'
import { weightReadLifts, withVersions } from './repriced-lifts'
import { ensureNearCopies } from './near-copies-loader'
import { effectiveConstraints, isAdaptationActive } from './effective-constraints'
import type { PlanEditContext } from './plan-adaptations'
import type { MesocycleWeek, UserProfile } from './types'

interface SessionFlags {
  id: string
  date: string
  marked_missed?: boolean | null
  deliberate_rest?: boolean | null
  swapped_for_activity?: string | null
}

export interface LoadedPlanEditContext extends PlanEditContext {
  /** The adaptations running now, as loaded — for the caller that also shows them. */
  adaptations: PlanAdaptationRow[]
  /**
   * THE GUARD A BAN WRITES THROUGH (24 Nov 2026, Ashley mid-session: "it told me that it was out for good but it
   * stayed on my day"). `isProtected` treats a session that is RUNNING as trained, which is right for a rebuild (it
   * would redraw the whole session under him) and wrong for a ban: he is looking at the exercise in that session and
   * asking for it gone, the same edit a mid-session swap already makes. So today's running session is open to a ban
   * of an exercise he has logged NOTHING of today; a finished, missed, rested or swapped day, a past day, and an
   * exercise with even one logged set stay as they are, the record (plan-guard rule 1).
   */
  banGuard: (exerciseName: string) => DayGuard
  /**
   * A read this context rests on FAILED (sessions, logged sets, moves or running changes). Every existing caller acts
   * as before (the guard already protects more on a failed read); the plan update refuses to plan or write on it.
   */
  readFailed: boolean
  /** The running ease-offs were READ (the lead's re-review of f88f3f0, item 2): false when that read failed or never ran,
   *  so `adaptations` being empty is not known to mean "none". */
  adaptationsRead: boolean
  /** Dates he marked missed, rested or swapped for an activity (from today on): a day with no session to change. */
  closedDates: ReadonlySet<string>
}

export async function loadPlanEditContext(
  profile: Pick<UserProfile, 'id' | 'injuries'>,
  mesocycle: MesocycleWeek[],
  planCreatedAt: string | undefined,
): Promise<LoadedPlanEditContext> {
  const now = getAppNow(profile.id)
  const today = getLocalDateString(now)
  const logged = new Set<string>()
  const closed = new Set<string>()
  let moves: SessionMove[] = []
  let adaptations: PlanAdaptationRow[] = []
  /** Exercises with a set logged today, lower-cased. Null when it could not be read: then nothing is opened. */
  let loggedTodayNames: Set<string> | null = new Set<string>()
  let runningToday = false
  let readFailed = false
  let adaptationsRead = false

  if (profile.id) {
    // What this phone already knows about today counts before the server
    // answers: a set logged ten seconds ago is a set logged.
    try {
      const localRows = getLocalSetsForDate(profile.id, today).rows
      if (localRows.length > 0) logged.add(today)
      for (const r of localRows) loggedTodayNames?.add(r.exercise_name.toLowerCase())
      // A SESSION RUNNING TODAY IS TODAY BEING TRAINED, sets or not (run 5, H28, 11 Oct 2026): a rebuild applied
      // mid-session replaced the session on screen with a different one.
      if (getActiveSessionRecord(profile.id, today)?.status === 'running') { logged.add(today); runningToday = true }
    } catch { loggedTodayNames = null /* no local store outside the browser */ }

    try {
      const horizon = addDays(today, mesocycle.length * 7 + 8)
      const since = planCreatedAt ? getLocalDateString(new Date(planCreatedAt)) : addDays(today, -28)
      const [sessions, movesRead, active] = await Promise.all([
        supabase
          .from('workout_sessions')
          .select('id, date, marked_missed, deliberate_rest, swapped_for_activity')
          .eq('profile_id', profile.id)
          .gte('date', today),
        getSessionMovesInRangeChecked(profile.id, since < today ? since : today, horizon),
        getActiveAdaptationsChecked(profile.id),
      ])
      if (sessions.error) throw sessions.error
      moves = movesRead.moves
      adaptations = active.rows
      if (movesRead.failed || active.failed) readFailed = true
      adaptationsRead = !active.failed
      const rows = (sessions.data ?? []) as SessionFlags[]
      for (const s of rows) {
        if (s.marked_missed || s.deliberate_rest || s.swapped_for_activity) closed.add(s.date)
      }
      const ids = rows.map(s => s.id).filter(Boolean)
      if (ids.length > 0) {
        const logs = await supabase.from('exercise_set_logs').select('session_id, exercise_name').in('session_id', ids)
        if (logs.error) throw logs.error
        const dateOf = new Map(rows.map(s => [s.id, s.date]))
        for (const l of (logs.data ?? []) as { session_id: string; exercise_name?: string | null }[]) {
          const date = dateOf.get(l.session_id)
          if (date) logged.add(date)
          if (date === today && l.exercise_name) loggedTodayNames?.add(l.exercise_name.toLowerCase())
        }
      }
    } catch (err) {
      console.error('Could not check what has been trained today, so today is being treated as trained:', err)
      closed.add(today)
      loggedTodayNames = null
      readFailed = true
    }
  }

  const history = profile.id ? await readTrainingHistory(profile.id, today) : null
  // HIS LOG DECIDES WHICH WEIGHTS HE EARNED (26 Dec 2026): unread, a rebuild took "nothing logged" for the answer and printed a hack squat
  // he had done at 170 kg at 87.5. So it refuses, as on any other failed read.
  if (history?.unread) readFailed = true
  const trainingBaseWeeks = history?.baseWeeks ?? 0

  const calendar = { planCreatedAt, today, moves }
  const live = adaptations.filter(a => isAdaptationActive(a, now))
  // Every running temporary change, injury AND kit: a rebuild carries both through until they end (run 5, H28).
  const injuryEnds = live.map(a => getLocalDateString(new Date(a.expires_at))).sort()
  const guardInput = { ...calendar, loggedDates: logged, closedDates: closed }
  const isProtected = buildDayGuard(mesocycle, guardInput)
  const banGuard = (exerciseName: string): DayGuard =>
    buildBanGuard(mesocycle, { ...guardInput, runningToday, loggedTodayNames, exerciseName })
  return {
    isProtected,
    banGuard,
    constraints: effectiveConstraints(profile, live, now),
    calendar,
    constrainedUntil: injuryEnds.length > 0 ? injuryEnds[injuryEnds.length - 1] : null,
    adaptations: live,
    closedDates: closed,
    readFailed,
    adaptationsRead,
    trainingBaseWeeks,
    again: (p, plan) => loadPlanEditContext(p, plan, planCreatedAt),
  }
}

/**
 * WHAT HE HAS TRAINED (training-base.ts): the weeks of the last six with training or cardio on two days or more, and the
 * moves first-block.ts holds back that he has shown he can do (provenFrom). Kept for the visit
 * (noteTrainingHistory), so every road and the coach read one answer; App asks once when a plan is open, and every rebuild
 * asks again. A read that fails answers with the visit's earlier one; with none it counts nothing and says so (`unread`),
 * and a rebuild is refused.
 */
export async function readTrainingHistory(profileId: string, today = getLocalDateString(getAppNow(profileId))): Promise<TrainingHistory> {
  try {
    const from = addDays(today, -BASE_LOOKBACK_WEEKS * 7)
    // (The near-copies' names come with their table, so it is loaded before they are asked for.)
    await ensureNearCopies()
    const [sets, cardio, done, heavy] = await Promise.all([
      // (His last thousand sets, however old: which lifts he has logged is asked of all of them, the rest of the last six weeks.)
      supabase.from('exercise_set_logs').select('*').eq('user_id', profileId).order('completed_at', { ascending: false }).limit(1000),
      supabase.from('cardio_logs').select('date').eq('user_id', profileId).gte('date', from),
      supabase.from('exercise_set_logs').select('exercise_name, completed_at, client_id').eq('user_id', profileId).in('exercise_name', [...new Set([...HELD_BACK_MOVES, ...withVersions(GIVES_WAY_MOVES)])]).gte('reps_completed', PROVEN_REPS).order('completed_at', { ascending: false }).limit(1000),
      // (select('*'): a column a database does not have yet, named, would refuse the whole read.)
      supabase.from('exercise_set_logs').select('*').eq('user_id', profileId).in('exercise_name', weightReadLifts()).order('completed_at', { ascending: false }).limit(1000),
    ])
    if (sets.error || cardio.error || done.error || heavy.error) throw sets.error ?? cardio.error ?? done.error ?? heavy.error
    const lifted = ((sets.data ?? []) as (Parameters<typeof loggedMaxFrom>[0][number] & SetRowLike & { completed_at: string })[]).filter(s => !isCircuitSet(s, profileId))
    const h: TrainingHistory = {
      baseWeeks: baseWeeksFrom([
        ...((sets.data ?? []) as { completed_at: string }[]).map(r => getLocalDateString(new Date(r.completed_at))),
        ...((cardio.data ?? []) as { date: string }[]).map(r => r.date),
      ], today),
      provenMoves: provenFrom(((done.data ?? []) as { exercise_name: string; completed_at: string; client_id?: string | null }[]).map(r => ({ name: r.exercise_name, clientId: r.client_id, day: getLocalDateString(new Date(r.completed_at)) }))),
      loggedMaxKg: loggedMaxFrom(lifted.filter(s => s.completed_at >= from)),
      loggedLifts: loggedLiftsFrom([...lifted, ...((heavy.data ?? []) as typeof lifted).filter(s => !isCircuitSet(s, profileId))]),
      provenKg: provenKgFrom((heavy.data ?? []) as Parameters<typeof provenKgFrom>[0]),
    }
    noteTrainingHistory(profileId, h)
    return h
  } catch { return knownTrainingHistory(profileId) ?? { baseWeeks: 0, provenMoves: [], unread: true } }
}
