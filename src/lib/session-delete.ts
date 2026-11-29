import { supabase } from './supabase'
import { sessionRowsChanged } from './set-log-store'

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
// Needs a signal: deleting is refused plainly offline, and while that day still has sets waiting to send (they would
// bring the session straight back).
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
}

export type SessionDeleteResult =
  | { ok: true; deleted: DeletedSession }
  | { ok: false; reason: string }

import { workingSetCount } from './session-delete-words'

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false

/**
 * Delete one logged session. Reads the session row, its sets and its exercise rows whole, refuses while that day
 * still has sets waiting to send, then deletes the sets, the exercise rows and the row (the sets first, so a failure
 * part-way leaves a session row with fewer sets, never sets with no session). A failure part-way writes back what it
 * had already taken.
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
  if (!sessionRowsChanged(userId, date, 'forget')) return { ok: false, reason: 'Some of those sets are still sending. Try again in a moment.' }
  const { error: d1 } = await supabase.from('exercise_set_logs').delete().eq('session_id', sessionId)
  if (d1) { sessionRowsChanged(userId, date, 'restore', deleted.sets); return { ok: false, reason: "Couldn't reach the server. Nothing was deleted." } }
  const { error: d2 } = await supabase.from('workout_exercises').delete().eq('workout_session_id', sessionId)
  const { error: d3 } = d2 ? { error: d2 } : await supabase.from('workout_sessions').delete().eq('id', sessionId)
  if (d2 || d3) {
    await putBack(deleted, { sessionToo: false })
    sessionRowsChanged(userId, date, 'restore', deleted.sets)
    return { ok: false, reason: "Couldn't finish deleting it, so nothing was deleted." }
  }
  sessionRowsChanged(userId, date, 'forget')
  return { ok: true, deleted }
}

async function putBack(d: DeletedSession, opts: { sessionToo: boolean }): Promise<boolean> {
  if (opts.sessionToo) {
    const { error } = await supabase.from('workout_sessions').insert(d.session)
    if (error) return false
  }
  if (d.exercises.length) {
    const { error } = await supabase.from('workout_exercises').insert(d.exercises)
    if (error) return false
  }
  if (d.sets.length) {
    const { error } = await supabase.from('exercise_set_logs').insert(d.sets)
    if (error) return false
  }
  return true
}

/**
 * Undo: the session row, its exercise rows and its sets written back exactly as they were. Refused (false) when that
 * day has a session again (one session a day: a new one was started since), so nothing is written over it.
 */
export async function restoreLoggedSession(d: DeletedSession): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (offline()) return { ok: false, reason: "Putting it back needs a signal." }
  const { data: now, error } = await supabase.from('workout_sessions').select('id').eq('profile_id', d.userId).eq('date', d.date)
  if (error) return { ok: false, reason: "Couldn't reach the server. It's still deleted." }
  if ((now ?? []).length > 0) return { ok: false, reason: "That day has a session again, so it can't be put back." }
  const ok = await putBack(d, { sessionToo: true })
  if (ok) sessionRowsChanged(d.userId, d.date, 'restore', d.sets)
  return ok ? { ok: true } : { ok: false, reason: "Couldn't put it all back. Try again in a moment." }
}
