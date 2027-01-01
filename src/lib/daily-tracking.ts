import { supabase } from './supabase'
import { readRoundsOf, roundsOfLine } from './rounds-of'
import { readCircuitNote, rpeSaid } from './circuit-note'
import { getAppNow } from './dev-clock'
import { type DayMark, type MoveWrite, addDays, type SessionMove } from './session-move'
import { readCardioLogs } from './cardio-log-store'
import type { DailyMetric, DailyNutritionTarget, WorkoutSession, WorkoutExerciseRow, ExerciseSetLog, CardioLog } from './types'
import { setLabelLong, honestSessionMinutes, type SetRef } from './session-derive'
import { isMalformedZeroWeight } from './set-log-store'
import type { Within } from './time-limit'

// A DAY MOVED, RESTED, MISSED OR SWAPPED FROM THIS PHONE: counted, so a write of the app's being worked out for the day as it was is worked out
// again (plan-live.ts standing, through mesocycle-persistence.ts).
const dayMarks = new Map<string, number>()
export const dayMarkStamp = (profileId: string): number => dayMarks.get(profileId) ?? 0
function marked(profileId: string, landed: boolean): boolean {
  if (landed) dayMarks.set(profileId, dayMarkStamp(profileId) + 1)
  return landed
}

export async function upsertDailyMetric(metric: Omit<DailyMetric, 'id' | 'created_at' | 'updated_at'>) {
  const { data, error } = await supabase
    .from('daily_metrics')
    .upsert(
      // On the APP's clock: the stamp says which day the figure was TYPED, which tells a weigh-in typed for an earlier
      // day from that day's own (weigh-in-check.ts, `backfilled`).
      { ...metric, updated_at: getAppNow(metric.profile_id).toISOString() },
      { onConflict: 'profile_id,date' }
    )
    .select()
    .maybeSingle()

  if (error) throw error
  return data
}

/**
 * PUT A DAY'S WEIGH-IN BACK (the testers' report, 4 Dec 2026: no Undo for a weigh-in on Home). The write above REPLACES
 * the day's row, so the undo writes the earlier weight back, or, when there was none, removes the row: a weight of 0
 * would be a reading, and "nothing weighed today" is a different fact.
 */
export async function restoreWeighIn(profileId: string, date: string, previousKg: number | null, previousUpdatedAt?: string | null): Promise<void> {
  if (previousKg == null) {
    const { error } = await supabase.from('daily_metrics').delete().eq('profile_id', profileId).eq('date', date)
    if (error) throw error
    return
  }
  // EXACTLY THE ROW THAT WAS THERE (the lead's second review, 5 Dec 2026): its own write stamp goes back with it, so
  // putting back a reading never makes it look typed later (weigh-in-check.ts, isBackfilled). With no stamp known, noon
  // on its own day: never later than the day it is for.
  const { error } = await supabase.from('daily_metrics').upsert(
    { profile_id: profileId, date, weight_kg: previousKg, updated_at: previousUpdatedAt ?? new Date(`${date}T12:00:00`).toISOString() },
    { onConflict: 'profile_id,date' },
  )
  if (error) throw error
}

export async function getDailyMetrics(profileId: string, startDate: string, endDate: string) {
  const { data, error } = await supabase
    .from('daily_metrics')
    .select('*')
    .eq('profile_id', profileId)
    .gte('date', startDate)
    .lte('date', endDate)
    .order('date', { ascending: true })

  if (error) throw error
  return data as DailyMetric[]
}

export async function upsertNutritionTarget(target: Omit<DailyNutritionTarget, 'id' | 'created_at' | 'updated_at'>) {
  const { data, error } = await supabase
    .from('daily_nutrition_targets')
    .upsert(
      { ...target, updated_at: new Date().toISOString() },
      { onConflict: 'profile_id,date' }
    )
    .select()
    .maybeSingle()

  if (error) throw error
  return data
}

export async function getNutritionTargets(profileId: string, startDate: string, endDate: string) {
  const { data, error } = await supabase
    .from('daily_nutrition_targets')
    .select('*')
    .eq('profile_id', profileId)
    .gte('date', startDate)
    .lte('date', endDate)
    .order('date', { ascending: true })

  if (error) throw error
  return data as DailyNutritionTarget[]
}




/**
 * Marks a session finished. Stamps finished_at, and — when the session knows
 * when it started (set-log-store stamps started_at on the first set of the
 * day) — records the real elapsed duration instead of the default estimate.
 */
export async function markSessionCompleted(
  sessionId: string,
  finishedAt: Date = new Date(),
  /**
   * The session's TRAINING TIME (session-derive's trainingMinutes), when the
   * caller has the sets to work it out from. The finish card shows that
   * figure, and history reads this column — without it the two disagreed, and
   * this one was the wall clock from the first set to the Finish tap.
   */
  durationMinutes?: number,
  /** A time limit on each request: past it nothing more is asked, or written, for this close. */
  within: Within = p => Promise.resolve(p),
) {
  const update: Record<string, unknown> = {
    is_completed: true,
    finished_at: finishedAt.toISOString(),
    updated_at: finishedAt.toISOString(),
  }
  if (durationMinutes != null && durationMinutes > 0 && durationMinutes < 24 * 60) {
    update.duration_minutes = durationMinutes
  } else {
    // NO MINUTES GIVEN (the "I did it" sheet, a retried close): the training
    // time from this session's own sets, by the rule the finish card uses —
    // or nothing, when the sets carry no span to measure (a past day typed in
    // afterwards). It used to be the wall clock from the row's start, which
    // for a past day logged today was negative and left the 45 placeholder
    // standing as if measured (run 5, M46). select('*'): a named column is a
    // parse-time dependency.
    const { data: session } = await within(supabase.from('workout_sessions').select('*').eq('id', sessionId).maybeSingle())
    const { data: sets } = await within(supabase.from('exercise_set_logs').select('*').eq('session_id', sessionId))
    const working = ((sets ?? []) as { is_warmup?: boolean; completed_at?: string | null }[]).filter(s => !s.is_warmup)
    const minutes = honestSessionMinutes(null, (session as { started_at?: string | null } | null)?.started_at ?? null, finishedAt.toISOString(), working.map(s => s.completed_at))
    if (minutes != null && minutes > 0 && minutes < 24 * 60) update.duration_minutes = minutes
  }

  const { error } = await within(supabase
    .from('workout_sessions')
    .update(update)
    .eq('id', sessionId))

  if (error) throw error
}

/**
 * IS THE DAY'S SESSION ALREADY CLOSED ON THE SERVER? (whole-app QA walk, 7 Nov 2026). The Exercise screen took
 * "finished" only from this phone's own record, so on a second phone, after cleared storage, or with the sets logged
 * from elsewhere, a day Home called "Done ✓ · 46 min" offered "Start session", and Start then Finish wrote 1 minute
 * over the 46. Null when the read fails: unknown is not "not done". select('*'): a named column is a parse-time
 * dependency.
 */
export async function isSessionClosedOn(profileId: string, date: string): Promise<boolean | null> {
  const { data, error } = await supabase.from('workout_sessions').select('*').eq('profile_id', profileId).eq('date', date)
  if (error) return null
  return ((data ?? []) as { is_completed?: boolean | null }[]).some(r => r.is_completed === true)
}

/**
 * Records — or clears — "I'm resting this prescribed training day".
 *
 * READ BEFORE WRITE rather than an upsert, for the reason
 * swap_session_for_activity's handler states in the edge function:
 * workout_sessions.split_type is NOT NULL with no default, so an upsert
 * payload has to carry it, and would then overwrite a real session's split
 * with a placeholder whenever the row already existed.
 *
 * Returns whether the write landed. A caller that says "marked as a rest
 * day" on a false here would be repeating the exact lie this whole path
 * exists to stop.
 */
export async function setDeliberateRest(
  profileId: string,
  date: string,
  resting: boolean,
): Promise<boolean> {
  const { data: existing, error: readErr } = await supabase
    .from('workout_sessions')
    .select('id')
    .eq('profile_id', profileId)
    .eq('date', date)
    .maybeSingle()
  if (readErr) {
    console.error('setDeliberateRest: reading the day failed', readErr)
    return false
  }

  if (existing?.id) {
    const { error } = await supabase
      .from('workout_sessions')
      .update({ deliberate_rest: resting, updated_at: new Date().toISOString() })
      .eq('id', existing.id)
    if (error) console.error('setDeliberateRest: update failed', error)
    return marked(profileId, !error)
  }

  // Nothing to clear if there is no row — and creating one to say "not
  // resting" would write a session that never existed.
  if (!resting) return true

  const { error } = await supabase.from('workout_sessions').insert({
    profile_id: profileId,
    date,
    // Names what this row is rather than borrowing a training split it never
    // had, exactly as the swap path does. 0 is the honest lifting duration.
    split_type: 'rest',
    duration_minutes: 0,
    is_completed: false,
    deliberate_rest: true,
  })
  if (error) console.error('setDeliberateRest: insert failed', error)
  return marked(profileId, !error)
}

/**
 * Records — or clears — "I'll do this day's session on that day instead".
 *
 * ONE COLUMN, ON THE ORIGIN ROW. `toDate` null clears the move and the day
 * goes back to being an ordinary prescribed session.
 *
 * READ BEFORE WRITE for the same reason setDeliberateRest is: split_type is
 * NOT NULL with no default, so an upsert payload has to carry it and would
 * overwrite a real session's split with a placeholder whenever the row
 * already existed.
 *
 * Returns whether the write landed. A caller that says "moved to Thursday" on
 * a false here would be repeating the exact lie this whole path exists to
 * stop — the coach's own rule 6 ("INTENTIONS ARE NOT APPOINTMENTS") was
 * written after "Got tomorrow morning locked in" was recorded in no place at
 * all.
 */
/**
 * Every move that touches a date range — BOTH ends.
 *
 * A separate read rather than a field on getWeeklyDashboard's rows, because
 * the two ends of a move need not sit in the same window. The strip's window
 * is Monday-to-Sunday; the rule that keeps a move inside its own MESOCYCLE
 * week (session-move.ts) is anchored to when the plan was created, and those
 * two boundaries do not have to line up. Reading only the in-window origin
 * rows would therefore drop a session that landed here from just outside —
 * and the day would show its own empty self, which is the failure this whole
 * feature exists to stop, one week over.
 *
 * Indexed by (profile_id, moved_to_date) — see the migration.
 */
export async function getSessionMovesInRange(
  profileId: string,
  startDate: string,
  endDate: string,
): Promise<SessionMove[]> {
  return (await getSessionMovesInRangeChecked(profileId, startDate, endDate)).moves
}

/**
 * The same read, saying whether it failed (plan-update.ts, the lead's review of 11 Dec 2026): a caller that must not
 * act on "could not check" asks this one. Every other caller keeps the answer above, unchanged.
 */
export async function getSessionMovesInRangeChecked(
  profileId: string,
  startDate: string,
  endDate: string,
): Promise<{ moves: SessionMove[]; failed: boolean }> {
  const [origins, arrivals] = await Promise.all([
    supabase
      .from('workout_sessions')
      .select('date, moved_to_date')
      .eq('profile_id', profileId)
      .not('moved_to_date', 'is', null)
      .gte('date', startDate)
      .lte('date', endDate),
    supabase
      .from('workout_sessions')
      .select('date, moved_to_date')
      .eq('profile_id', profileId)
      .not('moved_to_date', 'is', null)
      .gte('moved_to_date', startDate)
      .lte('moved_to_date', endDate),
  ])
  if (origins.error) console.error('getSessionMovesInRange: origins read failed', origins.error)
  if (arrivals.error) console.error('getSessionMovesInRange: arrivals read failed', arrivals.error)

  const rows = [...(origins.data ?? []), ...(arrivals.data ?? [])] as { date: string; moved_to_date: string }[]
  const seen = new Set<string>()
  const moves: SessionMove[] = []
  for (const r of rows) {
    if (!r?.date || !r?.moved_to_date || seen.has(r.date)) continue
    seen.add(r.date)
    moves.push({ fromDate: r.date, toDate: r.moved_to_date })
  }
  return { moves, failed: !!origins.error || !!arrivals.error }
}

export async function setSessionMove(
  profileId: string,
  date: string,
  toDate: string | null,
): Promise<boolean> {
  const { data: existing, error: readErr } = await supabase
    .from('workout_sessions')
    .select('id')
    .eq('profile_id', profileId)
    .eq('date', date)
    .maybeSingle()
  if (readErr) {
    console.error('setSessionMove: reading the day failed', readErr)
    return false
  }

  if (existing?.id) {
    const { error } = await supabase
      .from('workout_sessions')
      .update({ moved_to_date: toDate, updated_at: new Date().toISOString() })
      .eq('id', existing.id)
    if (error) console.error('setSessionMove: update failed', error)
    return marked(profileId, !error)
  }

  // Nothing to clear if there is no row, and creating one to say "not moved"
  // would write a session that never existed.
  if (!toDate) return true

  const { error } = await supabase.from('workout_sessions').insert({
    profile_id: profileId,
    date,
    // Names what this row is rather than borrowing a split it never had, the
    // same choice the rest and swap paths make. The lifting happens on the
    // other day, so 0 is the honest duration for THIS one.
    split_type: 'moved',
    duration_minutes: 0,
    is_completed: false,
    moved_to_date: toDate,
  })
  if (error) console.error('setSessionMove: insert failed', error)
  return marked(profileId, !error)
}

/** Puts a day's mark back, or takes it off (the session moved onto it is due there). */
async function setDayMark(profileId: string, m: DayMark, on: boolean): Promise<boolean> {
  const { error } = await supabase.from('workout_sessions')
    .update({ ...(m.swappedFor ? { swapped_for_activity: on ? m.swappedFor : null } : {}), ...(m.rest ? { deliberate_rest: on } : {}), ...(m.missed ? { marked_missed: on } : {}), updated_at: new Date().toISOString() })
    .eq('profile_id', profileId).eq('date', m.date)
  if (error) console.error('setDayMark failed', error)
  return marked(profileId, !error)
}

export interface DayChangeRows { writes: MoveWrite[]; clears?: DayMark | null }

/** Writes the rows in order; one that fails puts the earlier ones back, so half a swap is never left standing. */
export async function writeDayChange(profileId: string, c: DayChangeRows, undo = false): Promise<boolean> {
  const steps: { go: () => Promise<boolean>; back: () => Promise<boolean> }[] = c.writes.map(w => {
    const to = () => setSessionMove(profileId, w.fromDate, w.toDate), was = () => setSessionMove(profileId, w.fromDate, w.was)
    return undo ? { go: was, back: to } : { go: to, back: was }
  })
  const m = c.clears
  if (m) steps.push({ go: () => setDayMark(profileId, m, undo), back: () => setDayMark(profileId, m, !undo) })
  for (let i = 0; i < steps.length; i++) {
    if (await steps[i].go()) continue
    for (const s of steps.slice(0, i).reverse()) await s.back()
    return false
  }
  return true
}

/**
 * WHETHER A DAY CHANGE CAN STILL BE PUT BACK, for the chat's Undo and the screen's: every row as it was written, and no
 * sets logged since on a day it touched. Null when the rows could not be read.
 */
export async function dayChangeStands(profileId: string, c: DayChangeRows): Promise<boolean | null> {
  const dates = [...new Set([...c.writes.flatMap(w => [w.fromDate, w.toDate, w.was]), c.clears?.date].filter((d): d is string => !!d))]
  try {
    for (const w of c.writes) {
      const { data, error } = await supabase.from('workout_sessions').select('*').eq('profile_id', profileId).eq('date', w.fromDate).maybeSingle()
      if (error) return null
      if (((data as { moved_to_date?: string | null } | null)?.moved_to_date ?? null) !== w.toDate) return false
    }
    for (const d of dates) if (((await getWeeklyDashboard(profileId, d, d)).find(r => r.date === d)?.workingLogs.length ?? 0) > 0) return false
    return true
  } catch { return null }
}

/** The same rows, as they were; refused when a day has moved on since. */
export async function undoDayChange(profileId: string, c: DayChangeRows): Promise<'done' | 'changed' | 'failed'> {
  const stands = await dayChangeStands(profileId, c)
  return stands === null ? 'failed' : !stands ? 'changed' : await writeDayChange(profileId, c, true) ? 'done' : 'failed'
}

/**
 * Records — or clears — "I missed this day's session".
 *
 * The fourth day-flag column (see the migration), written the same way the
 * other three are: read before write, because split_type is NOT NULL with no
 * default and an upsert would overwrite a real session's split. Distinct from
 * setDeliberateRest by Ashley's ruling of 10 Sep 2026 — a missed day stays
 * missed on the record; it is never folded into a rest she chose.
 *
 * Returns whether the write landed, for the same reason its siblings do: a
 * caller that says "marked as missed" on a false here is lying.
 */
export async function setMarkedMissed(
  profileId: string,
  date: string,
  missed: boolean,
): Promise<boolean> {
  const { data: existing, error: readErr } = await supabase
    .from('workout_sessions')
    .select('id')
    .eq('profile_id', profileId)
    .eq('date', date)
    .maybeSingle()
  if (readErr) {
    console.error('setMarkedMissed: reading the day failed', readErr)
    return false
  }

  if (existing?.id) {
    const { error } = await supabase
      .from('workout_sessions')
      .update({ marked_missed: missed, updated_at: new Date().toISOString() })
      .eq('id', existing.id)
    if (error) console.error('setMarkedMissed: update failed', error)
    return marked(profileId, !error)
  }

  // Nothing to clear if there is no row — and creating one to say "not
  // missed" would write a session that never existed.
  if (!missed) return true

  const { error } = await supabase.from('workout_sessions').insert({
    profile_id: profileId,
    date,
    // Names what this row is, as the rest, swap and move paths do.
    split_type: 'missed',
    duration_minutes: 0,
    is_completed: false,
    marked_missed: true,
  })
  if (error) console.error('setMarkedMissed: insert failed', error)
  return marked(profileId, !error)
}

/**
 * Records — or clears — "I did <activity> instead of this day's session".
 *
 * Until 10 Sep 2026 only the edge function wrote this column, so the screen
 * could SHOW a swap ("You swapped today for Muay Thai") but never make one.
 * This is the client half, in the same shape as the server's write (split
 * 'swapped', duration 0, not completed) so the two writers leave the same
 * row. The activity's cardio log is the caller's job, as it is the server's.
 */
export async function setSwappedForActivity(
  profileId: string,
  date: string,
  activity: string | null,
): Promise<boolean> {
  const { data: existing, error: readErr } = await supabase
    .from('workout_sessions')
    .select('id')
    .eq('profile_id', profileId)
    .eq('date', date)
    .maybeSingle()
  if (readErr) {
    console.error('setSwappedForActivity: reading the day failed', readErr)
    return false
  }

  if (existing?.id) {
    const { error } = await supabase
      .from('workout_sessions')
      .update({ swapped_for_activity: activity, updated_at: new Date().toISOString() })
      .eq('id', existing.id)
    if (error) console.error('setSwappedForActivity: update failed', error)
    return marked(profileId, !error)
  }

  if (!activity) return true

  const { error } = await supabase.from('workout_sessions').insert({
    profile_id: profileId,
    date,
    split_type: 'swapped',
    duration_minutes: 0,
    is_completed: false,
    swapped_for_activity: activity,
  })
  if (error) console.error('setSwappedForActivity: insert failed', error)
  return marked(profileId, !error)
}

/**
 * CLEARS A DAY'S SWAP ONLY WHEN IT NAMES THIS ACTIVITY (the lead's review, 18 Dec 2026, M9): a weekly workout of his,
 * put on "instead of" the plan's session, swapped each of its days under its own name; taking one of its days off, or
 * deleting it, puts that day's plan session back. A swap made some other way names something else and is left alone.
 * 'cleared', 'not-ours' (nothing of this workout's there) or 'failed' (the read or the write did not go through).
 */
export async function clearSwapIfNamed(profileId: string, date: string, activity: string, workoutId?: string): Promise<'cleared' | 'not-ours' | 'failed'> {
  // BY ITS ID (H7, 19 Dec 2026): with a workout id, a day this phone marked for ANOTHER workout is not ours, whatever
  // name it carries (two workouts of one name never clear each other's day).
  if (workoutId != null && markedForAnother(profileId, date, workoutId)) return 'not-ours'
  const { data, error } = await supabase.from('workout_sessions').select('*').eq('profile_id', profileId).eq('date', date).maybeSingle()
  if (error) return 'failed'
  if ((data as { swapped_for_activity?: string | null } | null)?.swapped_for_activity !== activity) return 'not-ours'
  return (await setSwappedForActivity(profileId, date, null)) ? 'cleared' : 'failed'
}

/**
 * This phone kept a mark on the date for a DIFFERENT workout (designer-swaps.ts's store, read here directly so the day
 * tracker, on first paint, does not pull the coach's modules in with it).
 */
function markedForAnother(profileId: string, date: string, workoutId: string): boolean {
  try {
    const marks = JSON.parse(localStorage.getItem(`fitplan_designer_swaps_v1:${profileId}`) ?? '[]') as { date?: unknown; workoutId?: unknown }[]
    const m = Array.isArray(marks) ? marks.find(x => !!x && x.date === date) : undefined
    return !!m && typeof m.workoutId === 'string' && m.workoutId !== workoutId
  } catch {
    return false
  }
}

/**
 * WHAT A DAY IS SWAPPED FOR, if anything (the lead's second review, 19 Dec 2026, N9): a weekly workout put on "instead"
 * skips a date already holding a swap of his, never writing over it. The activity's name, null when the day holds no
 * swap, or 'failed' when it could not be read (then nothing is written: Apply is all or none).
 */
export async function readSwappedFor(profileId: string, date: string): Promise<string | null | 'failed'> {
  const { data, error } = await supabase.from('workout_sessions').select('*').eq('profile_id', profileId).eq('date', date).maybeSingle()
  if (error) return 'failed'
  return (data as { swapped_for_activity?: string | null } | null)?.swapped_for_activity ?? null
}

export interface WeeklyDashboardDay {
  date: string
  metric: DailyMetric | null
  nutrition: DailyNutritionTarget | null
  session: WorkoutSession | null
  exercises: WorkoutExerciseRow[]
  /**
   * WORKING sets only. RENAMED FROM `workoutLogs`, 17 Sep 2026, and the rename
   * IS the fix: once a build-up can be a real row, "the workout logs for this
   * day" is a question with two answers, and the week strip was reading the
   * ambiguous one. Tick three warm-up boxes on a deadlift and walk out and the
   * week said you part-trained. A rename forces every reader to say which it
   * meant instead of inheriting the old answer.
   */
  workingLogs: ExerciseSetLog[]
  /** The build-up rows, kept rather than dropped — they are real history and the diary shows them. They just do not count as having trained. */
  warmupLogs: ExerciseSetLog[]
  cardioLogs: CardioLog[]
}

/**
 * ONE DAY'S ROWS, SPLIT BY WHAT THEY ARE. Exported and pure so a gate can
 * reach it: the split used to be an inline filter pair, and a mutation that
 * collapsed it — putting every row back into `workingLogs` — passed every
 * check, because the week-strip gate builds its own fixtures and never
 * exercised the partition itself. The behaviour was guarded and the thing
 * PRODUCING it was not.
 */
/**
 * MEASURED 19 Sep 2026 AND DELIBERATELY LEFT ALONE, so the next reader does
 * not "fix" it: a drop lands in `workingLogs` here, and that is harmless.
 * Every consumer of this bucket asks whether ANYTHING was logged that day —
 * `length > 0`, or the dates mapped into a Set (useTrainingWeek:137,139;
 * dashboard-data:348,409,413) — and none counts sets or sums volume. A day
 * with a drop always has that drop's parent set too, so the answer is
 * identical either way. Adding a third bucket would be churn, and would risk
 * the opposite defect: a consumer that wanted VOLUME losing the drops, which
 * the ruling says do count toward it.
 */
export function partitionLogsByKind(
  logs: (ExerciseSetLog & { date?: string })[],
  dateStr: string,
): { workingLogs: ExerciseSetLog[]; warmupLogs: ExerciseSetLog[] } {
  const onDay = logs.filter(l => l.date === dateStr)
  return {
    // A CIRCUIT'S SETS ARE ITS SCORE'S, never the plan's session (22 Dec 2026): a plan day he had not started read "in
    // progress" off a circuit's weighted stations. The circuit counts through its own log.
    workingLogs: onDay.filter(l => !l.is_warmup && !l.circuit),
    warmupLogs: onDay.filter(l => !!l.is_warmup),
  }
}

export async function getWeeklyDashboard(
  profileId: string,
  startDate: string,
  endDate: string
): Promise<WeeklyDashboardDay[]> {
  const [metrics, nutrition, sessionsResult, cardioRead] = await Promise.all([
    getDailyMetrics(profileId, startDate, endDate),
    getNutritionTargets(profileId, startDate, endDate),
    supabase
      .from('workout_sessions')
      .select('*')
      .eq('profile_id', profileId)
      .gte('date', startDate)
      .lte('date', endDate)
      .order('date', { ascending: true }),
    // THROUGH THE ONE CARDIO READER (H7/H21, 9 Oct 2026), not a query of its
    // own: a log still waiting on this phone is part of the week, and a read
    // that cannot reach the server answers with what the phone already knew
    // instead of an empty week.
    readCardioLogs(profileId, { from: startDate, to: endDate }),
  ])

  if (sessionsResult.error) throw sessionsResult.error
  const sessions = sessionsResult.data as WorkoutSession[]
  const allCardio: CardioLog[] = cardioRead.rows

  // Set logs hang off sessions in the unified store (C0) — fetch by session id
  // and stamp each row with its session's date for the per-day view.
  const sessionIds = sessions.map(s => s.id).filter(Boolean) as string[]
  let allExercises: WorkoutExerciseRow[] = []
  let allLogs: ExerciseSetLog[] = []
  if (sessionIds.length > 0) {
    const [exercisesResult, logsResult] = await Promise.all([
      supabase
        .from('workout_exercises')
        .select('*')
        .in('workout_session_id', sessionIds)
        .order('execution_order', { ascending: true }),
      supabase
        .from('exercise_set_logs')
        .select('*')
        .in('session_id', sessionIds)
        .order('exercise_name')
        .order('set_number', { ascending: true }),
    ])
    if (exercisesResult.error) throw exercisesResult.error
    // A FAILED SET READ IS NEVER "NO SETS" (the lead's review of smarter blocks, 15 Dec 2026): every trained day of the
    // week would read missed. Every caller already catches (the strip keeps what it knew; the block review offers nothing).
    if (logsResult.error) throw logsResult.error
    allExercises = (exercisesResult.data || []) as WorkoutExerciseRow[]
    const dateBySession = new Map(sessions.map(s => [s.id, s.date]))
    allLogs = ((logsResult.data || []) as (ExerciseSetLog & { session_id: string })[]).map(row => ({
      ...row,
      weight_kg: Number(row.weight_kg),
      date: dateBySession.get(row.session_id) ?? '',
    }))
  }

  const days: WeeklyDashboardDay[] = []

  // Walked as DATES, not as instants. This used to parse the start as UTC midnight, step it by a
  // local day and print the UTC date, so the day the clocks changed was printed twice or skipped
  // (measured 6 Oct 2026: 4 of 105 Monday-to-Sunday strips in Sydney, Auckland and Cairo, none in
  // London or New York) and the strip showed a duplicated day beside a missing one.
  // docs/plans/week-boundaries.md S4.
  for (let dateStr = startDate; dateStr <= endDate; dateStr = addDays(dateStr, 1)) {
    const metric = metrics.find(m => m.date === dateStr) || null
    const nut = nutrition.find(n => n.date === dateStr) || null
    const sess = sessions.find(s => s.date === dateStr) || null
    const exs = sess?.id
      ? allExercises.filter(e => e.workout_session_id === sess.id)
      : []

    days.push({ date: dateStr, metric, nutrition: nut, session: sess, exercises: exs, ...partitionLogsByKind(allLogs, dateStr), cardioLogs: allCardio.filter(c => c.date === dateStr) })
  }

  return days
}


// Set WRITES live exclusively in set-log-store.ts (C0 Part 3) — the legacy
// upsertWorkoutLog/getLogsForDate pair is gone with the workout_logs table.

/** The first date of a look-back window, counted from the APP'S today (verify:history-streak, 20 Oct 2026). The window
 *  was counted from the device's calendar while the streak was counted from the app's, so on any day the two differed
 *  the streak read logs from the wrong fortnight. Pure, exported for the gate. */
export function sinceDate(days: number, today?: string): string {
  if (today) return addDays(today, -days)
  const since = new Date()
  since.setDate(since.getDate() - days)
  return since.toISOString().split('T')[0]
}

/**
 * Recent WORKING-set history — the streak/PR/progression view.
 *
 * DROPS AND WARM-UPS EXCLUDED, deliberately and permanently: this function's
 * result also feeds dashboard-data.ts's streak calculation, where a
 * warm-up-only day counting as "trained" would be a real, separate bug. Do
 * not widen this filter for the coach's sake — see getRecentLogsWithWarmups
 * below, a sibling fetch, for that.
 *
 * Filtered in JS rather than in the query, off the `select('*')` already
 * there, so it works on both sides of the migration — naming `drop_index` in
 * a PostgREST filter is rejected before the column exists, and this function
 * THROWS on a query error, which would take the coach's whole context down.
 */
export async function getRecentLogs(
  userId: string,
  days: number = 14,
  /** The app's today (YYYY-MM-DD). Omitted, the device's calendar is used. */
  today?: string,
): Promise<ExerciseSetLog[]> {
  const sinceStr = sinceDate(days, today)

  const { data, error } = await supabase
    .from('exercise_set_logs')
    .select('*')
    .eq('user_id', userId)
    .eq('is_warmup', false)
    .gte('completed_at', sinceStr)
    .order('completed_at', { ascending: true })

  if (error) throw error
  const rows = ((data || []) as (ExerciseSetLog & { session_id?: string })[])
    .filter(row => (row.drop_index ?? 0) === 0)
    .map(row => ({
    ...row,
    weight_kg: Number(row.weight_kg),
    date: row.date || (row.completed_at ?? '').slice(0, 10),
  }))

  // Most-recent DAY first (so the chat context leads with what just
  // happened), but ASCENDING within a day — completed_at is a fine-grained,
  // effectively-unique timestamp now, so sorting purely by it (descending)
  // reversed every session's set order (a ramp read as 80kg, 70kg, 60kg
  // instead of the order it was actually performed in).
  return rows.sort((a, b) => {
    const dayCompare = b.date.localeCompare(a.date)
    if (dayCompare !== 0) return dayCompare
    return (a.completed_at ?? '').localeCompare(b.completed_at ?? '')
  })
}

/**
 * Recent history INCLUDING warm-ups and drops — the coach's own conversational
 * memory, and only that. 22 Sep 2026, Ashley's ruling on the profile-field
 * audit's screen-only list: the coach could not discuss a build-up or drop
 * set at all, because getRecentLogs (above) excludes both, and that exclusion
 * is load-bearing for streak calculation — widening it there would have been
 * a second, unrelated bug. This is a SEPARATE fetch for exactly that reason:
 * broadening the coach's memory must not broaden what counts as "trained".
 *
 * Every row this returns MUST be labelled by kind before it reaches a model —
 * see formatLogsForAI below. Returning it unlabelled would recreate the
 * house's own "a hint and a record must not look alike" bug: a warm-up's
 * light weight and a working set's real weight would print identically.
 */
export async function getRecentLogsWithWarmups(
  userId: string,
  days: number = 14,
  /** The app's today (YYYY-MM-DD). Omitted, the device's calendar is used. */
  today?: string,
): Promise<ExerciseSetLog[]> {
  const sinceStr = sinceDate(days, today)

  const { data, error } = await supabase
    .from('exercise_set_logs')
    .select('*')
    .eq('user_id', userId)
    .gte('completed_at', sinceStr)
    .order('completed_at', { ascending: true })

  if (error) throw error
  const rows = ((data || []) as (ExerciseSetLog & { session_id?: string })[])
    .filter(row => !isMalformedZeroWeight(row))
    .map(row => ({
    ...row,
    weight_kg: Number(row.weight_kg),
    date: row.date || (row.completed_at ?? '').slice(0, 10),
  }))

  return rows.sort((a, b) => {
    const dayCompare = b.date.localeCompare(a.date)
    if (dayCompare !== 0) return dayCompare
    return (a.completed_at ?? '').localeCompare(b.completed_at ?? '')
  })
}

/**
 * Local clock time for a set, or '' when the row has no timestamp.
 *
 * WHY THIS EXISTS. Ashley, 5 Sep 2026, at 17:41: the coach told her "you
 * logged one set of Clamshells (8 reps at bodyweight) AT 10:00 PM TODAY" — a
 * time that had not happened yet. Nothing in this function had ever sent a
 * time, so the model had no source for it and produced one that sounded
 * plausible. `completed_at` was sitting on every row, unused.
 *
 * Local, not UTC, and deliberately so: this repo has already shipped one
 * "coach insists you didn't train when you did" bug from a UTC/local mismatch
 * (see chat-plan-context's todayStr comment). A time is only useful if it is
 * the time on the trainee's own clock.
 */
function setTimeLabel(completedAt?: string): string {
  if (!completedAt) return ''
  const d = new Date(completedAt)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
}

/**
 * Every row's kind, in the app's own words — same function the screen uses
 * for "anything read aloud or read back" (see its own doc comment), so a
 * warm-up and a working set can never print identically here. Always
 * applied, even on a day with nothing but working sets: a formatter that
 * sometimes labels and sometimes doesn't is a formatter a model can't learn
 * to trust either way.
 */
function labelFor(log: ExerciseSetLog): string {
  const ref: SetRef = log.is_warmup
    ? { kind: 'warmup', setNumber: log.set_number }
    : { kind: 'working', setNumber: log.set_number, dropIndex: log.drop_index ?? 0 }
  return setLabelLong(ref)
}

export function formatLogsForAI(logs: ExerciseSetLog[]): string {
  if (logs.length === 0) return ''

  const grouped: Record<string, Record<string, { label: string; weight: number; reps: number; bw: boolean; at: string }[]>> = {}
  for (const log of logs) {
    if (!grouped[log.date]) grouped[log.date] = {}
    if (!grouped[log.date][log.exercise_name]) grouped[log.date][log.exercise_name] = []
    grouped[log.date][log.exercise_name].push({
      label: labelFor(log),
      weight: log.weight_kg, reps: log.reps_completed, bw: log.is_bodyweight,
      at: setTimeLabel(log.completed_at),
    })
  }

  const lines: string[] = []
  for (const date of Object.keys(grouped).sort()) {
    const exercises = grouped[date]
    const parts: string[] = []
    for (const [name, sets] of Object.entries(exercises)) {
      const setsStr = sets.map(s => `${s.label} ${s.bw ? `BW x ${s.reps}` : `${s.weight}kg x ${s.reps}`}`).join(', ')
      // The times, once, after the sets — not repeated per set, which would
      // treble the line length for something read at a glance. Omitted
      // entirely when no row carries one, so an absent time reads as absent
      // rather than as a value the model may fill in.
      const times = [...new Set(sets.map(s => s.at).filter(Boolean))]
      parts.push(`${name}: ${setsStr}${times.length > 0 ? ` [logged at ${times.join(', ')}]` : ''}`)
    }
    lines.push(`${date}: ${parts.join(' | ')}`)
  }

  return lines.join('\n')
}



export async function getRecentCardioLogs(
  userId: string,
  days: number = 14,
  /** The app's today (YYYY-MM-DD). Omitted, the device's calendar is used. */
  today?: string,
): Promise<CardioLog[]> {
  const sinceStr = sinceDate(days, today)

  const { data, error } = await supabase
    .from('cardio_logs')
    .select('*')
    .eq('user_id', userId)
    .gte('date', sinceStr)
    .order('date', { ascending: false })
    .order('completed_at', { ascending: false })

  if (error) throw error
  return (data || []) as CardioLog[]
}

/**
 * THE COACH'S CARDIO HISTORY — what it is handed as context, through the one
 * reader.
 *
 * The tester logged "skipping rope, 12 min" on the Exercise tab and the coach
 * said it "hasn't been written down yet". Two reasons, both in the read this
 * replaces (getRecentCardioLogs): it asked the SERVER only, so a log that had
 * not synced did not exist; and it threw on a dead connection, so the coach
 * was told nothing at all. This takes the phone's view — server rows, plus
 * whatever is still waiting here — and never throws.
 *
 * `today` is the app's date, passed in: the coach's window is counted from the
 * day the person is living in, not from the machine's clock.
 */
export async function cardioHistoryForCoach(userId: string, today: string, days = 14): Promise<string> {
  return formatCardioLogsForAI((await readCardioLogs(userId, { from: addDays(today, -days) })).rows)
}

export function formatCardioLogsForAI(logs: CardioLog[]): string {
  if (logs.length === 0) return ''

  const grouped: Record<string, CardioLog[]> = {}
  for (const log of logs) {
    if (!grouped[log.date]) grouped[log.date] = []
    grouped[log.date].push(log)
  }

  const lines: string[] = []
  for (const date of Object.keys(grouped).sort()) {
    const entries = grouped[date]
    const parts = entries.map(e => {
      // A SCORED CIRCUIT (22 Dec 2026): its score, and an effort he never gave is not handed over as his.
      const circuit = readCircuitNote(e.notes)
      const rpe = rpeSaid(e)
      let s = `${e.activity_name}${circuit ? ` (scored ${circuit.score}, ${circuit.shape})` : ''} for ${e.duration_minutes}min${rpe != null ? ` at RPE ${rpe}` : ', effort not given'}`
      if (e.distance_km != null && Number(e.distance_km) > 0) s += `, ${Math.round(Number(e.distance_km) * 100) / 100} km`
      // A RECORDED WALK OR RUN'S STEPS AND CALORIES (Builder D's coach-awareness audit, 28 Nov 2026): on the log, and
      // now told to the coach in the session summary's own words; an estimate is said to be one.
      if (e.steps != null && Number(e.steps) > 0) s += `, ${Math.round(Number(e.steps)).toLocaleString('en-GB')} steps`
      if (e.active_kcal != null && Number(e.active_kcal) > 0) s += `, ${Math.round(Number(e.active_kcal))} kcal burned${e.kcal_estimated ? ' (an estimate)' : ''}`
      if (e.avg_heart_rate) s += ` (heart rate: average ${e.avg_heart_rate}${e.max_heart_rate ? `, highest ${e.max_heart_rate}` : ''})`
      // A ROUND SESSION ENDED EARLY (11 Dec 2026): the screens say "4 of 5 rounds", and so is the coach told.
      const r = readRoundsOf(e.notes)
      if (!circuit && r && r.logged < r.planned) s += `, ended early at ${roundsOfLine(r.logged, r.planned, r.noun)}`
      return s
    })
    lines.push(`${date}: ${parts.join(' | ')}`)
  }

  return lines.join('\n')
}
