// ---------------------------------------------------------------------------
// SMARTER BLOCKS: THE FACTS, READ FROM THE STORE (smart-blocks-controller.ts asks; docs/plans/smart-blocks.md).
//
// A day counts as trained when it holds a working set, a finished session or a logged cardio session (a day swapped for
// an activity and logged is a session done: his 8 Nov "Count it as a session"). ANY read that fails makes the whole
// answer `readFailed`, and the controller offers nothing: a failed read is never "he trained nothing".
// Reads use select('*') (CLAUDE.md: a named column is a migration dependency).
// ---------------------------------------------------------------------------

import { supabase } from './supabase'
import { getExerciseHistory, type ExerciseHistorySession } from './exercise-history'
import { getExerciseId } from './exercise-db'
import { getLastWorkingSessionDate } from './set-log-store'
import { getLocalDateString } from './dev-clock'
import type { LiftSessionPoint } from './smart-blocks'
import type { SmartBlockFacts } from './smart-blocks-controller'

/** A session's top set: the heaviest weight, and the most reps done at it. */
export function liftPoint(s: ExerciseHistorySession): LiftSessionPoint {
  const atTop = s.sets.filter(x => !x.isBodyweight && x.weightKg === s.topSetWeightKg)
  const topReps = atTop.length > 0 ? Math.max(...atTop.map(x => x.repsCompleted)) : s.topSetReps
  return { date: s.date, topKg: s.topSetWeightKg, topReps, e1rm: s.topSetE1RM }
}

export async function loadSmartBlockFacts(profileId: string, req: { from: string; to: string; mainLifts: string[] }): Promise<SmartBlockFacts & { lastSessionBefore?: string | null }> {
  try {
    const [sessions, sets, cardio] = await Promise.all([
      supabase.from('workout_sessions').select('*').eq('profile_id', profileId).gte('date', req.from).lte('date', req.to),
      supabase.from('exercise_set_logs').select('*').eq('user_id', profileId).eq('is_warmup', false)
        .gte('completed_at', new Date(`${req.from}T00:00:00`).toISOString()).lt('completed_at', new Date(`${req.to}T23:59:59`).toISOString()),
      supabase.from('cardio_logs').select('*').eq('user_id', profileId).gte('date', req.from).lte('date', req.to),
    ])
    if (sessions.error || sets.error || cardio.error) return { sessions: [], lifts: {}, readFailed: true }
    const byDate = new Map<string, number | null>()
    for (const r of (sessions.data ?? []) as { date: string; effort?: number | null }[]) byDate.set(r.date, r.effort ?? byDate.get(r.date) ?? null)
    for (const r of (sets.data ?? []) as { completed_at: string; drop_index?: number | null }[]) {
      if ((r.drop_index ?? 0) !== 0) continue
      const d = getLocalDateString(new Date(r.completed_at))
      if (!byDate.has(d)) byDate.set(d, null)
    }
    for (const r of (cardio.data ?? []) as { date: string }[]) if (!byDate.has(r.date)) byDate.set(r.date, null)
    const lifts: Record<string, LiftSessionPoint[]> = {}
    await Promise.all(req.mainLifts.map(async name => {
      const history = await getExerciseHistory(profileId, getExerciseId(name))
      lifts[name] = history.filter(s => s.date >= req.from && s.date <= req.to).map(liftPoint).sort((a, b) => a.date.localeCompare(b.date))
    }))
    const lastSessionBefore = await getLastWorkingSessionDate(profileId, req.to, undefined, { strict: true })
    return { sessions: [...byDate].map(([date, effort]) => ({ date, effort })), lifts, lastSessionBefore }
  } catch (err) {
    console.error('Reading the facts for the block review failed:', err)
    return { sessions: [], lifts: {}, readFailed: true }
  }
}
