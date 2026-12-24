import { supabase } from './supabase'
import { sessionRowsChanged } from './set-log-store'
import { workingSetCount } from './session-delete-words'
import { waitingWatchSets } from './watch-session'
import type { CircuitSetMark } from './circuit-score'
import { getAppNow, getLocalDateString } from './dev-clock'
import { type OwnWorkout, releaseOwnSets, saveOwnWorkout } from './own-workout'

// ---------------------------------------------------------------------------
// A WHOLE LOGGED SESSION CAN BE DELETED, WITH UNDO — his ruling 29 Nov 2026, "Delete, with Undo".
//
// It NARROWS "History is permanent" for one deliberate act: he chooses a session in Session history (or asks the coach)
// and confirms. ONE place does it, so the screen's ⋮ and the coach's card delete and put back the same way, as
// move_logged_sets does for sets under the wrong name.
//
// What goes: the day's session row and everything hanging off it (its working sets, build-up sets, drops and the
// efforts on them, its done/finished state and any per-exercise rows). What stays: that day's cardio, which is its own
// log and is taken off on its own (the lead's call, 29 Nov 2026, and mine as a coach: a walk the same day is not part
// of a lifting session someone wants gone). Nothing is guessed: every row is read whole before anything is deleted,
// and Undo writes those very rows back, ids and all, so records, the week, progress and next weights recompute to
// exactly what they were.
//
// Needs a signal: deleting is refused plainly offline, and while that day still has sets waiting to send from the phone
// or the watch (they would bring the session straight back). A day note (no working sets) is never deleted here.
// ---------------------------------------------------------------------------

type Row = Record<string, unknown>

/** Everything a delete took, so Undo can put back exactly that. */
export interface DeletedSession {
  userId: string
  date: string
  session: Row
  sets: Row[]
  exercises: Row[]
  /** Working sets (no build-ups, no drops): the number the confirm and the line say. */
  working: number
  /** Which of them a circuit's score had logged (circuit-day.ts): handed back with them. */
  circuitMarks?: { id: string; marks: CircuitSetMark[] }[]
  /** His own workouts whose sets went with it, as they stood (own-workout.ts releaseOwnSets). */
  own?: OwnWorkout[]
}

export type SessionDeleteResult =
  | { ok: true; deleted: DeletedSession }
  /** `partial`: part of it went and could not be put back; Undo with it finishes the job. */
  | { ok: false; reason: string; partial?: DeletedSession }

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false

const HALF_DONE = "Only part of it was deleted, and it couldn't all be put back. Tap Undo to put the rest back."

/**
 * Delete one logged session. Reads the session row, its sets and its exercise rows whole (the snapshot Undo writes
 * back), refuses a day note (no working sets: a missed, rest, moved or swapped mark is not a session) and a day whose
 * sets are still sending from the phone or the watch, then deletes the sets, the exercise rows and the row, in that
 * order. A failure part-way puts back exactly what had gone, checks it did, and says plainly when it could not.
 */
export async function deleteLoggedSession(userId: string, sessionId: string): Promise<SessionDeleteResult> {
  if (offline()) return { ok: false, reason: "Deleting a session needs a signal. Nothing was deleted." }
  const { data: session, error: e1 } = await supabase.from('workout_sessions').select('*').eq('id', sessionId).eq('profile_id', userId).maybeSingle()
  if (e1) return { ok: false, reason: "Couldn't reach the server. Nothing was deleted." }
  if (!session) return { ok: false, reason: 'That session is already gone.' }
  const date = String((session as Row).date)
  const { data: sets, error: e2 } = await supabase.from('exercise_set_logs').select('*').eq('session_id', sessionId)
  const { data: exercises, error: e3 } = await supabase.from('workout_exercises').select('*').eq('workout_session_id', sessionId)
  if (e2 || e3) return { ok: false, reason: "Couldn't reach the server. Nothing was deleted." }
  const deleted: DeletedSession = { userId, date, session: session as Row, sets: (sets ?? []) as Row[], exercises: (exercises ?? []) as Row[], working: workingSetCount((sets ?? []) as Row[]) }
  // A DAY NOTE IS NOT A SESSION (the lead's review, 29 Nov 2026): missed, rest, moved and swapped are rows in this same
  // table with no working sets, and deleting one would wipe a missed mark or a move. Refused here, for every caller.
  if (deleted.working === 0) return { ok: false, reason: 'That day has no logged sets, so there is no session to delete.' }
  // Sets from the watch still waiting for the Exercise tab would be saved after the delete and bring the session back.
  if (waitingWatchSets().some(w => w.date === date && !w.undo && !w.effort)) return { ok: false, reason: 'Some sets from your watch are still being saved. Try again in a moment.' }
  if (!sessionRowsChanged(userId, date, 'forget')) return { ok: false, reason: 'Some of those sets are still sending. Try again in a moment.' }
  const { error: d1 } = await supabase.from('exercise_set_logs').delete().eq('session_id', sessionId)
  // One DELETE is all or nothing, so a refused one took nothing.
  if (d1) { sessionRowsChanged(userId, date, 'restore', deleted.sets); return { ok: false, reason: "Couldn't reach the server. Nothing was deleted." } }
  const { error: d2 } = await supabase.from('workout_exercises').delete().eq('workout_session_id', sessionId)
  const { error: d3 } = d2 ? { error: d2 } : await supabase.from('workout_sessions').delete().eq('id', sessionId)
  if (d2 || d3) {
    // Only what actually went goes back: the sets, and the exercise rows only when their delete succeeded.
    const gone: DeletedSession = { ...deleted, exercises: d2 ? [] : deleted.exercises }
    if (await putBackMissing(gone, { sessionToo: false })) {
      sessionRowsChanged(userId, date, 'restore', deleted.sets)
      return { ok: false, reason: "Couldn't finish deleting it, so nothing was deleted." }
    }
    return { ok: false, reason: HALF_DONE, partial: deleted }
  }
  sessionRowsChanged(userId, date, 'forget')
  const own = releaseOwnSets(userId, date)
  const m = await circuitDay()
  await noteForCoach(userId, date, false)
  return { ok: true, deleted: { ...deleted, ...(own.length > 0 ? { own } : {}), ...(m ? { circuitMarks: m.releaseMarksOn(userId, date) } : {}) } }
}

/** So the coach does not ask after a session they deleted on purpose; a failure here never fails the delete. */
async function noteForCoach(userId: string, date: string, undone: boolean): Promise<void> {
  try {
    const { noteSessionDeleted } = await import('./coach-app')
    await noteSessionDeleted(userId, date, getLocalDateString(getAppNow(userId)), undone)
  } catch { /* offline since the delete: the screen it came from has already said it went */ }
}

/** Fetched on the delete itself: null when it cannot be (the marks then stay, which only ever holds a lift back). */
const circuitDay = () => import('./circuit-day').catch(() => null)

/**
 * Write back whichever of these rows the server no longer holds, by id, and check each write. Rows still there are
 * left alone, so a put-back after a half-finished delete, or a second Undo after a half-finished one, never collides
 * with what is already back.
 */
async function putBackMissing(d: DeletedSession, opts: { sessionToo: boolean }): Promise<boolean> {
  const steps: [string, Row[]][] = [
    ...(opts.sessionToo ? [['workout_sessions', [d.session]] as [string, Row[]]] : []),
    ['workout_exercises', d.exercises],
    ['exercise_set_logs', d.sets],
  ]
  for (const [table, rows] of steps) {
    if (!rows.length) continue
    const ids = rows.map(r => r.id)
    const { data: there, error: readError } = await supabase.from(table).select('id').in('id', ids)
    if (readError) return false
    const have = new Set(((there ?? []) as Row[]).map(r => r.id))
    const missing = rows.filter(r => !have.has(r.id))
    if (!missing.length) continue
    const { error } = await supabase.from(table).insert(missing)
    if (error) return false
  }
  return true
}

/**
 * Undo: the session row, its exercise rows and its sets written back exactly as they were. A session row with the
 * deleted one's own id is ours (an Undo that got part-way), so a second tap finishes it. Refused only when that day
 * has a DIFFERENT session (one session a day: a new one was started since), so nothing is written over it.
 */
export async function restoreLoggedSession(d: DeletedSession): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (offline()) return { ok: false, reason: "Putting it back needs a signal." }
  const { data: now, error } = await supabase.from('workout_sessions').select('id').eq('profile_id', d.userId).eq('date', d.date)
  if (error) return { ok: false, reason: "Couldn't reach the server. It's still deleted." }
  if (((now ?? []) as Row[]).some(r => r.id !== d.session.id)) return { ok: false, reason: "That day has a session again, so it can't be put back." }
  const ok = await putBackMissing(d, { sessionToo: true })
  if (ok) {
    sessionRowsChanged(d.userId, d.date, 'restore', d.sets)
    for (const w of d.own ?? []) saveOwnWorkout(d.userId, w)
    if (d.circuitMarks?.length) (await circuitDay())?.restoreMarks(d.userId, d.circuitMarks)
    await noteForCoach(d.userId, d.date, true)
  }
  return ok ? { ok: true } : { ok: false, reason: "Only part of it went back. Tap Undo again to finish." }
}

/**
 * THE WEIGHTS SESSION LOGGED ON A DATE: the first session row with working sets in it (a row without is a day note:
 * missed, rested, moved, swapped, never a session). The one reader for the chat's delete card and the day's own
 * "Delete this session" (his ruling 5 Dec 2026, "You should be able to delete. Even if it has been logged"). Null when
 * nothing is logged; 'unreadable' when the server could not be asked, which is never read as "nothing".
 */
export async function findLoggedSessionOn(userId: string, date: string): Promise<{ id: string; working: number } | null | 'unreadable'> {
  const { data: sessions, error } = await supabase.from('workout_sessions').select('*').eq('profile_id', userId).eq('date', date)
  if (error) return 'unreadable'
  for (const row of (sessions ?? []) as { id?: string }[]) {
    if (!row.id) continue
    const { data: sets, error: setsError } = await supabase.from('exercise_set_logs').select('*').eq('session_id', row.id)
    if (setsError) return 'unreadable'
    const n = workingSetCount((sets ?? []) as Row[])
    if (n > 0) return { id: row.id, working: n }
  }
  return null
}
