import type { BestReading } from './coach-voice'
// ---------------------------------------------------------------------------
// Part 3: exercise history — every session an exercise appears in, a
// strength trend, and a real persisted PR list, all DERIVED from
// exercise_set_logs (the one durable, already-synced table) rather than a
// new table. This is a distinct domain from session-derive.ts, whose scope
// is documented as "today's live session only" — historical/analytical
// reads across many past sessions belong here instead.
//
// The PR list is genuinely persisted (survives, is real) because it's
// sourced from exercise_set_logs, not the fragile localStorage cache
// pr-engine.ts uses for the live in-session "PR!" badge — that cache stays
// untouched; this is additive, not a replacement.
// ---------------------------------------------------------------------------

import { supabase } from './supabase'
import { getAppNow, getLocalDateString } from './dev-clock'
import { isMalformedZeroWeight, getSetsForSession } from './set-log-store'
import { readCardioLogs, type CardioLogView } from './cardio-log-store'
import { cardioLine } from './cardio-lines'
import { activityFiguresLine } from './activity-figures'
import { heartLine } from './cardio-effort'
import { dayNameOf } from './session-move'
import { setVolumeKg, honestSessionMinutes } from './session-derive'
import { prMetricFor, calculateE1RM, type PRMetric } from './pr-engine'
import { workingSetCount } from './session-delete-words'
import { isCircuitSet } from './circuit-sets'
import { ownWorkoutsOn } from './own-workout'
import { withOwnMarks } from './own-day'

export interface ExerciseHistorySetRow {
  setNumber: number
  weightKg: number
  repsCompleted: number
  rpe: number | null
  isBodyweight: boolean
  /** Belt or vest weight on a bodyweight lift, kg. Its own field since
   * migration 20260825120000 — writing it into weightKg produced a row
   * saying "this pull-up weighed 15kg", indistinguishable from a 15kg lift. */
  addedLoadKg?: number | null
}

export interface ExerciseHistorySession {
  sessionId: string
  date: string // YYYY-MM-DD
  sets: ExerciseHistorySetRow[]
  /** EXTERNAL LOAD ONLY, and deliberately still so. block-review.ts reads
   * this and its own comment depends on the meaning ("groupSetsBySession
   * skips bodyweight sets when computing topSetWeightKg"), so bodyweight
   * work arrives in its own fields BESIDE these rather than by widening
   * what these two mean underneath a reader that is right today. */
  topSetWeightKg: number
  topSetE1RM: number
  /** Most reps in one UNWEIGHTED bodyweight set this session. */
  topSetReps: number
  /** Most weight hung from a belt this session, in kg. */
  topSetAddedLoadKg: number
}

interface RawHistoryRow {
  session_id: string
  date: string
  set_number: number
  weight_kg: number
  reps_completed: number
  rpe: number | null
  is_bodyweight: boolean
  added_load_kg?: number | null
}

/**
 * Pure — groups already-fetched rows into per-session entries, newest date
 * first. Split out from getExerciseHistory so the grouping/top-set logic is
 * unit-testable without a network call.
 */
export function groupSetsBySession(rows: RawHistoryRow[]): ExerciseHistorySession[] {
  const bySession = new Map<string, RawHistoryRow[]>()
  for (const row of rows) {
    const list = bySession.get(row.session_id) ?? []
    list.push(row)
    bySession.set(row.session_id, list)
  }

  const sessions: ExerciseHistorySession[] = []
  for (const [sessionId, sessionRows] of bySession) {
    const sets: ExerciseHistorySetRow[] = sessionRows
      .map(r => ({
        setNumber: r.set_number,
        weightKg: Number(r.weight_kg),
        repsCompleted: r.reps_completed,
        rpe: r.rpe,
        isBodyweight: r.is_bodyweight,
        addedLoadKg: r.added_load_kg ?? null,
      }))
      .sort((a, b) => a.setNumber - b.setNumber)
    let topSetWeightKg = 0
    let topSetE1RM = 0
    let topSetReps = 0
    let topSetAddedLoadKg = 0
    for (const s of sets) {
      // `if (s.isBodyweight) continue` stood here and was the reason the
      // strength graph was permanently empty for anyone training without
      // kit — the session's tops both stayed 0, and derivePRHistory below
      // then skipped the whole session on `<= 0 && <= 0`. The continue is
      // gone; what replaces it is a BRANCH, because the three kinds of set
      // hold three different records and always did.
      const metric = prMetricFor({
        weightKg: s.weightKg,
        reps: s.repsCompleted,
        isBodyweight: s.isBodyweight,
        addedLoadKg: s.addedLoadKg,
      })
      if (!metric) continue
      if (metric === 'load') {
        const e1rm = calculateE1RM(s.weightKg, s.repsCompleted)
        if (s.weightKg > topSetWeightKg) topSetWeightKg = s.weightKg
        if (e1rm > topSetE1RM) topSetE1RM = e1rm
      } else if (metric === 'added_load') {
        const added = Number(s.addedLoadKg ?? 0)
        if (added > topSetAddedLoadKg) topSetAddedLoadKg = added
      } else if (s.repsCompleted > topSetReps) {
        topSetReps = s.repsCompleted
      }
    }
    sessions.push({ sessionId, date: sessionRows[0].date, sets, topSetWeightKg, topSetE1RM, topSetReps, topSetAddedLoadKg })
  }

  return sessions.sort((a, b) => b.date.localeCompare(a.date))
}

/**
 * All non-warmup, non-malformed sets ever logged for one exercise, newest
 * session first — the purpose-built idx_exercise_set_logs_user_exercise_completed
 * index makes this a single indexed query.
 */
export async function getExerciseHistory(
  userId: string, exerciseId: string, limit = 300,
  /**
   * STRICT: a failed read THROWS instead of reading as no history (the smarter-blocks review, 15 Dec 2026, LOW 9: "his
   * lifts went down" must never be judged off an empty answer). LOCAL DATES: each session dated on HIS calendar, not the
   * UTC slice (LOW 8: a 23:30 set in Sydney is the day he trained). Both off by default: every other caller unchanged.
   */
  opts: { strict?: boolean; localDates?: boolean; progression?: boolean } = {},
): Promise<ExerciseHistorySession[]> {
  const { data, error } = await supabase
    .from('exercise_set_logs')
    .select('*')
    .eq('user_id', userId)
    .eq('exercise_id', exerciseId)
    .eq('is_warmup', false)
    .order('completed_at', { ascending: false })
    .limit(limit)
  if (error || !data) {
    if (opts.strict) throw error ?? new Error('Lift history read returned nothing')
    return []
  }

  return groupSetsBySession(historyRows(data, userId, opts))
}

/**
 * The rows a lift's history is grouped from, pure (exported for its gate): drops and malformed rows out; with
 * `progression`, circuit sets out too (isCircuitSet, the one reader).
 */
export function historyRows(data: readonly Record<string, unknown>[], userId: string, opts: { localDates?: boolean; progression?: boolean } = {}): RawHistoryRow[] {
  return (data as never[])
    // THE EIGHTH PLACE A DROP HAD TO BE EXCLUDED, and the one with teeth.
    // Ashley's 19 Sep ruling keeps drops out of personal bests and
    // progression, and this function feeds both: groupSetsBySession derives
    // topSetE1RM from every set it is handed. A drop is lighter AND higher
    // rep, and the Epley estimate rewards reps — 80kg x 12 estimates a
    // HIGHER one-rep max than 100kg x 5 — so a drop the app itself suggested
    // would beat its own parent and fire a personal best on the easier half
    // of one effort. That is the exact wording of the 17 Sep fix, arriving
    // by a new route.
    // Filtered here rather than in the query, and `select('*')` above rather
    // than a column list, for the reason missing-column.ts sets out: naming
    // `drop_index` (or `added_load_kg`) is rejected outright by a database
    // that has not run the migration, and this read fails to an empty
    // history with no error shown.
    .filter((r: { drop_index?: number | null }) => (r.drop_index ?? 0) === 0)
    .filter((r: { weight_kg: number; is_bodyweight: boolean }) => !isMalformedZeroWeight(r))
    // PROGRESSION: A CIRCUIT SET NEVER DRIVES IT (circuit scoring, 19 Dec 2026; isCircuitSet, the one reader). The
    // forecast of the weeks ahead read this history with circuit stations in it (his live report, 20 Dec 2026, traced):
    // a station under fatigue is not a strength test. History and bests still show them (progression off by default).
    .filter((r: { circuit?: boolean | null; completed_at: string; exercise_id?: string | null; set_number?: number | null }) =>
      !opts.progression || !isCircuitSet({ circuit: r.circuit, date: r.completed_at.slice(0, 10), exercise_id: r.exercise_id, set_number: r.set_number }, userId))
    .map((r: { session_id: string; completed_at: string; set_number: number; weight_kg: number; reps_completed: number; rpe: number | null; is_bodyweight: boolean; added_load_kg?: number | null }) => ({
      session_id: r.session_id,
      date: opts.localDates ? getLocalDateString(new Date(r.completed_at)) : r.completed_at.slice(0, 10),
      set_number: r.set_number,
      weight_kg: Number(r.weight_kg),
      reps_completed: r.reps_completed,
      rpe: r.rpe,
      is_bodyweight: r.is_bodyweight,
      // THE BELT (22 Dec 2026): dropped here, so his added weight never reached the graph, the records or the list,
      // against his 16 Sep ruling that added weight is the record once a belt goes on.
      added_load_kg: r.added_load_kg == null ? null : Number(r.added_load_kg),
    }))
}

export interface TrendPoint {
  date: string
  topSetWeightKg: number
  topSetE1RM: number
  /** The number the chart actually plots, in the series' own metric. */
  value: number
}

export interface TrendSeries {
  /** What the points ARE. A chart that does not know this can only guess,
   * and guessing wrong renders reps as kilograms — a number in the wrong
   * unit is worse than no number, because it looks right. Null when there
   * is nothing plottable at all. */
  metric: PRMetric | null
  points: TrendPoint[]
}

/**
 * Oldest-first, for charting. Pure.
 *
 * ONE SERIES, ONE UNIT. An exercise can change metric over a lifetime —
 * unweighted chin-ups for months, then a belt — and those are not the same
 * line: 12 and 12 mean different things. So the metric is taken from the
 * MOST RECENT session that has one (what you are doing now is what the
 * graph is about), and only the sessions sharing it are plotted. The others
 * are not lost; they are in the history list and in their own record, which
 * is what Ashley's ruling means by the reps best "staying as the
 * best-without-weight".
 */
export function deriveStrengthTrend(sessions: ExerciseHistorySession[]): TrendSeries {
  const oldestFirst = [...sessions].sort((a, b) => a.date.localeCompare(b.date))
  const metricOf = (s: ExerciseHistorySession): PRMetric | null =>
    s.topSetAddedLoadKg > 0 ? 'added_load'
      : s.topSetWeightKg > 0 ? 'load'
      : s.topSetReps > 0 ? 'reps'
      : null

  let metric: PRMetric | null = null
  for (let i = oldestFirst.length - 1; i >= 0; i--) {
    const m = metricOf(oldestFirst[i])
    if (m) { metric = m; break }
  }
  if (!metric) return { metric: null, points: [] }

  const valueOf = (s: ExerciseHistorySession): number =>
    metric === 'added_load' ? s.topSetAddedLoadKg : metric === 'reps' ? s.topSetReps : s.topSetE1RM

  const points = oldestFirst
    .filter(s => metricOf(s) === metric)
    .map(s => ({ date: s.date, topSetWeightKg: s.topSetWeightKg, topSetE1RM: s.topSetE1RM, value: valueOf(s) }))
  return { metric, points }
}

/** The chart's own empty-state gate — honest until there are 2+ points. */
export function hasEnoughTrendData(series: TrendSeries): boolean {
  return series.points.length >= 2
}

/** What the trend is a trend OF, in Ashley's words rather than the code's.
 * One place, so the chart's caption and any future reader agree. */
/**
 * The same decision as pr-engine's readingFor, for the history list's own
 * PRMoment shape. Two shapes, one rule — a moment whose `kind` is 'e1rm' is
 * a best the ESTIMATE found, so it shows the whole set rather than a weight
 * that is lower than the standing weight record. Ashley's ruling, 17 Sep 2026.
 */
export function readingForMoment(moment: PRMoment): BestReading {
  if (moment.metric === 'reps') return { kind: 'reps', reps: moment.reps }
  if (moment.metric === 'added_load') return { kind: 'added_load', addedKg: moment.addedLoadKg }
  if (moment.kind === 'e1rm') return { kind: 'best_set', weightKg: moment.weightKg, reps: moment.reps }
  return { kind: 'load', weightKg: moment.weightKg }
}

export function trendLabel(metric: PRMetric | null): string {
  if (metric === 'reps') return 'Best set, in reps'
  if (metric === 'added_load') return 'Added weight'
  return 'Strength trend'
}

export interface PRMoment {
  date: string
  sessionId: string
  weightKg: number
  e1rm: number
  /** Reps in the best set, when the record is a reps record. */
  reps: number
  /** Belt weight, when the record is an added-load record. */
  addedLoadKg: number
  kind: 'weight' | 'e1rm' | 'both' | 'reps' | 'added_load'
  /** Which record moved — readers branch on this, never on the kg fields
   * being nonzero, because a reps PR legitimately has 0 in both. */
  metric: PRMetric
}

/**
 * DERIVED PR list — not a new table. Walks sessions oldest-first, tracks a
 * running max weight/e1rm, and records a PRMoment each time a session's top
 * set beats the running max on weight, e1rm, or both. Sourced from
 * exercise_set_logs (durable, already-synced) rather than the localStorage
 * cache pr-engine.ts uses for live in-session badges. Returns newest-first
 * for display.
 */
export function derivePRHistory(sessions: ExerciseHistorySession[]): PRMoment[] {
  const oldestFirst = [...sessions].sort((a, b) => a.date.localeCompare(b.date))
  const moments: PRMoment[] = []
  let runningMaxWeight = 0
  let runningMaxE1RM = 0
  let runningMaxReps = 0
  let runningMaxAdded = 0
  const blank = { weightKg: 0, e1rm: 0, reps: 0, addedLoadKg: 0 }
  for (const session of oldestFirst) {
    // THE GUARD THAT STOOD HERE — `topSetWeightKg <= 0 && topSetE1RM <= 0`
    // — skipped every bodyweight session outright, because both of those
    // are legitimately 0 when nothing external was lifted. Three running
    // maxima now, and a session can push any of them.
    const where = { date: session.date, sessionId: session.sessionId }

    // A FIRST LOG IS A BASELINE (pr-engine's comparePR, 9 Oct 2026): each
    // running best has to exist before a session can beat it, so the first
    // session of a lift opens its record and is not listed as one.
    if (runningMaxAdded > 0 && session.topSetAddedLoadKg > runningMaxAdded) {
      moments.push({ ...blank, ...where, addedLoadKg: session.topSetAddedLoadKg, kind: 'added_load', metric: 'added_load' })
    }
    if (runningMaxReps > 0 && session.topSetReps > runningMaxReps) {
      moments.push({ ...blank, ...where, reps: session.topSetReps, kind: 'reps', metric: 'reps' })
    }
    const isWeightPR = session.topSetWeightKg > runningMaxWeight
    const isE1RMPR = session.topSetE1RM > runningMaxE1RM
    if ((runningMaxWeight > 0 || runningMaxE1RM > 0) && (isWeightPR || isE1RMPR)) {
      moments.push({
        ...blank,
        ...where,
        weightKg: session.topSetWeightKg,
        e1rm: session.topSetE1RM,
        kind: isWeightPR && isE1RMPR ? 'both' : isWeightPR ? 'weight' : 'e1rm',
        metric: 'load',
      })
    }
    runningMaxWeight = Math.max(runningMaxWeight, session.topSetWeightKg)
    runningMaxE1RM = Math.max(runningMaxE1RM, session.topSetE1RM)
    runningMaxReps = Math.max(runningMaxReps, session.topSetReps)
    runningMaxAdded = Math.max(runningMaxAdded, session.topSetAddedLoadKg)
  }
  return moments.reverse()
}

export interface SessionHistoryEntry {
  sessionId: string
  date: string
  splitType: string
  day: string | null
  durationMinutes: number | null
  isCompleted: boolean
  /** The workout's average and highest heart rate, read from the phone (health-heart.ts), else absent. */
  heart?: string | null
  totalVolumeKg: number
  totalSets: number
  /** Every working set done at bodyweight , and the most he hung from a belt: such a session is not "0kg". */
  bodyweightOnly?: boolean
  topAddedKg?: number
  /** Nothing in it but a workout of his own, done in place of the plan's session: that workout's name, off the day itself. */
  insteadOf?: string
  /** The lifts logged in it, in the order they were done (session-name.ts names the session by them). */
  lifts?: string[]
  /** True when the sets query for this session failed — totalVolumeKg/totalSets are 0 as a placeholder, NOT a real "nothing logged" result. Callers must render this distinctly (e.g. "Couldn't load"), never as a genuine zero. */
  loadError?: boolean
  /**
   * The cardio logged on this date, one line each — "Brisk walk · 30 min ·
   * Easy". ITS OWN LINES, NEVER FOLDED INTO THE FIGURES ABOVE: duration,
   * volume and sets are the lifting's, and a walk added to them would make
   * every earlier session incomparable. (Decided unprompted, reversible —
   * BACKLOG, 9 Oct 2026.) Joined on the date: `cardio_logs` has no session id,
   * and "one fact, one home" (types.ts) says it should not grow one.
   */
  cardio: string[]
  /** The same lines' logs, in step with them, for a scored circuit's line to open (22 Dec 2026). */
  cardioLogs?: CardioLogView[]
  /** A date with cardio and no session row at all. Listed so the work is not lost; flagged so a count of LIFTING sessions can leave it out. */
  cardioOnly?: boolean
}

/**
 * Pure — volume summed, and a raw count. Bodyweight sets (weight 0) contribute
 * 0. A set that says which exercise it was is counted through setVolumeKg, so
 * a pair of dumbbells counts both hands here exactly as on the finish card; a
 * bare weight and reps is counted as given.
 */
export function sumVolumeAndSets(sets: { weightKg: number; repsCompleted: number; exerciseName?: string }[]): { totalVolumeKg: number; totalSets: number } {
  return {
    totalVolumeKg: sets.reduce((sum, s) => sum + (s.exerciseName
      ? setVolumeKg({ exercise_name: s.exerciseName, weight_kg: s.weightKg, reps_completed: s.repsCompleted })
      : s.weightKg * s.repsCompleted), 0),
    totalSets: sets.length,
  }
}

function liftsInOrder(sets: { exercise_name: string; is_warmup?: boolean | null; completed_at?: string }[]): string[] {
  return [...new Set(sets.filter(s => !s.is_warmup).sort((a, b) => (a.completed_at ?? '').localeCompare(b.completed_at ?? '')).map(s => s.exercise_name))]
}

/** A session's load on its line in the list: its volume, or, with no weight moved, how it was done. "0kg" stood over three
 *  sets of pull-ups at +20 kg. */
export function sessionLoadWords(entry: Pick<SessionHistoryEntry, 'totalVolumeKg' | 'bodyweightOnly' | 'topAddedKg'>): string {
  if (entry.totalVolumeKg > 0 || !entry.bodyweightOnly) return `${Math.round(entry.totalVolumeKg).toLocaleString()}kg`
  return entry.topAddedKg ? `bodyweight +${entry.topAddedKg}kg` : 'bodyweight'
}

/** Overall (not per-exercise) session list — date/name/duration/volume, newest first. */
export async function getSessionHistory(userId: string, limit = 30): Promise<SessionHistoryEntry[]> {
  const { data, error } = await supabase
    .from('workout_sessions')
    .select('*')
    .eq('profile_id', userId)
    .order('date', { ascending: false })
    .limit(limit)
  if (error) {
    console.error(`getSessionHistory(${userId}) failed to load workout_sessions:`, error)
    throw error
  }
  const rows = data ?? []

  // ONE RANGED READ of cardio through the one reader, joined on date below.
  // From the oldest session listed when the list was cut at `limit` (cardio
  // older than that belongs to a page nobody is looking at); from the
  // beginning otherwise. It carries what is still waiting on this phone, so a
  // finisher logged a moment ago is in the history it is opened from.
  const oldest = rows.length >= limit ? rows[rows.length - 1].date : undefined
  const cardioByDate = new Map<string, string[]>()
  const logsByDate = new Map<string, CardioLogView[]>()
  for (const log of (await readCardioLogs(userId, oldest ? { from: oldest } : {})).rows) {
    // Its heart rate beside it when the phone found one (health-heart.ts, 24 Nov 2026), and its steps and calories, as on
    // the day's own row (1 Jan 2027).
    const heart = heartLine(log.avg_heart_rate, log.max_heart_rate)
    logsByDate.set(log.date, [...(logsByDate.get(log.date) ?? []), log])
    cardioByDate.set(log.date, [...(cardioByDate.get(log.date) ?? []), [cardioLine(log), activityFiguresLine(log), heart].filter(Boolean).join(' · ')])
  }

  const allRows: SessionHistoryEntry[] = await Promise.all(
    rows.map(async (row: { id: string; date: string; split_type: string; day: string | null; duration_minutes: number | null; is_completed: boolean; started_at?: string | null; finished_at?: string | null; avg_heart_rate?: number | null; max_heart_rate?: number | null; swapped_for_activity?: string | null }) => {
      const base = {
        sessionId: row.id,
        date: row.date,
        splitType: row.split_type,
        day: row.day,
        durationMinutes: honestSessionMinutes(row.duration_minutes, row.started_at, row.finished_at, []),
        isCompleted: row.is_completed,
        heart: heartLine(row.avg_heart_rate, row.max_heart_rate),
        cardio: cardioByDate.get(row.date) ?? [],
        cardioLogs: logsByDate.get(row.date) ?? [],
      }
      // A failed sets query must render as "couldn't load", never as a
      // silent 0kg/0sets indistinguishable from a genuinely empty session —
      // that ambiguity was itself the bug (see set-log-store.ts's
      // getSetsForSession, which now throws instead of swallowing the error).
      try {
        const sets = await getSetsForSession(row.id)
        // THE TIME AS FAR AS ANYONE KNOWS (run 5, M46): the column's 45 is a
        // placeholder until a finish measures it; the sets say otherwise, or
        // nobody knows and the row says so.
        base.durationMinutes = honestSessionMinutes(row.duration_minutes, row.started_at, row.finished_at, sets.filter(x => !x.is_warmup).map(x => x.completed_at))
        // Volume as the finish card counts it (session-derive's setVolumeKg:
        // a pair of dumbbells counts both hands), so one session does not
        // show two different totals on two screens.
        const { totalVolumeKg } = sumVolumeAndSets(
          sets.filter(s => !s.is_warmup).map(s => ({ weightKg: s.weight_kg, repsCompleted: s.reps_completed, exerciseName: s.exercise_name }))
        )
        // SETS AS ONE COUNT (the lead's review, 29 Nov 2026): a drop is part of the set it follows, so "N sets" here is
        // the delete question's and the coach's number (workingSetCount). Volume still counts the drops' work.
        // A CIRCUIT'S WEIGHTED STATIONS ALONE ARE NOT A SESSION LEFT OPEN (22 Dec 2026): the circuit is finished, its
        // score says so, and there is no gym session to finish.
        const circuitOnly = sets.length > 0 && sets.every(s => s.circuit === true)
        // NOR IS A WORKOUT OF HIS OWN (23 Dec 2026): done instead of the plan's session, or beside one he never started, it
        // is finished when he finished IT. Its sets say whose they are; only the workout's own record can say it is open.
        const marked = withOwnMarks(userId, sets.filter(s => !s.is_warmup && !s.circuit).map(s => ({ ...s, date: row.date })))
        const ownOnly = marked.length > 0 && marked.every(s => s.own)
        const ownOpen = ownOnly && row.date === getLocalDateString(getAppNow(userId)) && ownWorkoutsOn(userId, row.date).some(w => !w.finishedAtIso && w.items.some(i => i.kind === 'lift' && i.sets.some(s => s.done)))
        const worked = sets.filter(s => !s.is_warmup)
        return { ...base, isCompleted: base.isCompleted || circuitOnly || (ownOnly && !ownOpen), ...(ownOnly && row.swapped_for_activity ? { insteadOf: row.swapped_for_activity } : {}), totalVolumeKg, totalSets: workingSetCount(sets), bodyweightOnly: worked.length > 0 && worked.every(s => !(Number(s.weight_kg) > 0)), topAddedKg: Math.max(0, ...worked.map(s => Number(s.added_load_kg ?? 0))), lifts: liftsInOrder(sets) }
      } catch (setsError) {
        console.error(`getSessionHistory: sets query failed for session ${row.id}:`, setsError)
        return { ...base, totalVolumeKg: 0, totalSets: 0, loadError: true }
      }
    })
  )

  // A ROW IS NOT A SESSION (M15/M30, 9 Oct 2026). Marking a day as rest,
  // moved, missed or swapped stores that note as a row in this same table
  // (daily-tracking.ts) — so history listed "swapped · 0m · 0kg · 0 sets" as a
  // session, and "moved · 2026-10-10" for a move away from a day that had not
  // happened yet; two workouts read as five. And Start workout creates a row
  // before any set exists. A session is the working sets in it: a row with
  // none is a note about a day, and is not listed. A row whose sets could not
  // be READ stays, saying so — unknown is not zero.
  const sessionEntries = allRows.filter(e => e.loadError || e.totalSets > 0)

  // A DATE WITH CARDIO AND NO SESSION ON IT — a walk on a rest day, a class on
  // a day off, football on a day swapped for it. It was done, so it is in the
  // record, as the activity it was.
  const listed = new Set(sessionEntries.map(e => e.date))
  const cardioEntries: SessionHistoryEntry[] = [...cardioByDate.entries()]
    .filter(([date]) => !listed.has(date))
    .map(([date, cardio]) => ({
      sessionId: `cardio:${date}`, date, splitType: 'cardio', day: dayNameOf(date), durationMinutes: null,
      isCompleted: true, totalVolumeKg: 0, totalSets: 0, cardio, cardioLogs: logsByDate.get(date) ?? [], cardioOnly: true,
    }))
  return [...sessionEntries, ...cardioEntries].sort((a, b) => b.date.localeCompare(a.date))
}

/**
 * A history row's title, from the one thing every row has: its date.
 *
 * It read the session row's own `day`, which a session started with the
 * button did not have — so Friday's was titled by its fallback, "training",
 * beside "Thursday" (M30). The weekday is a fact about the date.
 */
/** Fixed, not the phone's locale: a browser's own short month is "Sept" in one place and "Sep" in another. */
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function sessionTitle(entry: Pick<SessionHistoryEntry, 'date'>): string {
  // IN WORDS (device test, 29 Nov 2026, W15): "Sunday · 2026-11-29" read as a database row. "Sunday 29 Nov".
  const [, m, d] = entry.date.split('-').map(Number)
  return `${dayNameOf(entry.date)} ${d} ${SHORT_MONTHS[m - 1]}`
}

/** "N sessions" — workouts. A day of cardio with no lifting is listed in history but is not one (decided 9 Oct 2026, unprompted: the number keeps the meaning it has always had). */
export function countSessions(entries: SessionHistoryEntry[]): number {
  return entries.filter(e => !e.cardioOnly).length
}

/**
 * Which plan days have at least one logged working set, keyed
 * `${week_number}|${day}` — the browse view's completion marks (design 5a).
 * Read-only by construction: this is the "per-day boolean from the log
 * store" §7.3 allows a browse surface, and the only completion signal it
 * gets — never SetGrid, never the write facade. Legacy rows written before
 * week_number/day landed on the table simply don't mark a day, which
 * degrades to the pre-5a behaviour (no tick) rather than a wrong one.
 */
export async function getLoggedPlanDays(userId: string): Promise<Set<string>> {
  const { data, error } = await supabase
    .from('exercise_set_logs')
    .select('week_number, day')
    .eq('user_id', userId)
    .eq('is_warmup', false)
    .not('week_number', 'is', null)
    .limit(5000)
  if (error || !data) return new Set()
  const keys = new Set<string>()
  for (const r of data as { week_number: number | null; day: string | null }[]) {
    if (r.week_number != null && r.day) keys.add(`${r.week_number}|${r.day}`)
  }
  return keys
}
