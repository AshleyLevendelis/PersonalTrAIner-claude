// ---------------------------------------------------------------------------
// THE LOG, READ ONCE (23 Dec 2026, the review of his coach messages). A turn asked the database about one lift at a time:
// 68 reads on an ordinary one, 251 at the worst, and the same again every ten minutes the app sat open. Now the last eight
// weeks of sets are read once; the card's own readers (set-log-store.ts heldSetReads, progression-engine.ts, exercise-
// history.ts) are asked over those rows, so every number is still the card's. Older sets are one more read, made only
// when a lift is not in the eight weeks, and a lift past even that is asked for by itself.
//
// A SET HAS NO DATE COLUMN: only `completed_at` and its session. Asking `exercise_set_logs` for `date` is refused by the
// database, and a refused read is silence, so the coach would never have spoken in the app at all. A set's day is its
// session's (workout_sessions.date); `completed_at` on their own clock stands in where the session was not read.
//
// EVERY READ HERE THROWS WHEN IT FAILS: an empty log and an unread one must never look the same.
// ---------------------------------------------------------------------------
import { supabase } from './supabase'
import { getTrainingRows, heldSetReads } from './set-log-store'
import { getDoubleProgressionRecommendation } from './progression-engine'
import { groupSetsBySession, historyRows, type ExerciseHistorySession } from './exercise-history'
import { getExerciseId } from './exercise-db'
import type { CardWeightsReads } from './todays-card-weights'

type Row = Record<string, unknown> & { completed_at: string; exercise_id: string }

/** The most rows one request answers with (PostgREST's own limit). */
const PAGE = 1000

const page = async (profileId: string, o: { since?: string; before?: string; exerciseId?: string }): Promise<Row[]> => {
  let q = supabase.from('exercise_set_logs').select('*').eq('user_id', profileId).eq('is_warmup', false)
  if (o.exerciseId) q = q.eq('exercise_id', o.exerciseId)
  if (o.since) q = q.gte('completed_at', o.since)
  if (o.before) q = q.lt('completed_at', o.before)
  const { data, error } = await q.order('completed_at', { ascending: false }).limit(PAGE)
  if (error) throw error
  return (data ?? []) as Row[]
}

export interface HeldLog {
  /** The working sets since `since`, newest first, as the database holds them. */
  recent: Row[]
  /** The card's own reads, over the rows held. */
  reads: CardWeightsReads
  /** A lift's sessions, newest first, on their own dates and with circuit sets out. */
  history: (name: string) => Promise<ExerciseHistorySession[]>
}

/** The log since an instant, and everything older on demand; a history is whole from `historyFrom` (the plan's start) on. Rows whose day a full page may have cut are never read as whole. */
export async function readHeldLog(profileId: string, since: string, historyFrom: string): Promise<HeldLog> {
  const recent = await page(profileId, { since })
  // The oldest instant everything at or after which is held. A full page may end part way through a session: the day
  // after its last row is left to the older read.
  const edgeOf = (rows: Row[], from: string): string => (rows.length < PAGE ? from : new Date(Date.parse(rows[rows.length - 1].completed_at) + 24 * 3_600_000).toISOString())
  const recentFrom = edgeOf(recent, since)
  let older: Promise<{ rows: Row[]; whole: boolean; from: string }> | null = null
  const readOlder = () => (older ??= page(profileId, { before: recentFrom }).then(rows => ({ rows, whole: rows.length < PAGE, from: edgeOf(rows, '') })).catch(e => { older = null; throw e }))
  const oldest = new Map<string, Promise<Row[]>>()
  const readOldest = (id: string, before: string) => {
    const had = oldest.get(id) ?? page(profileId, { before, exerciseId: id })
    had.catch(() => oldest.delete(id))
    oldest.set(id, had)
    return had
  }

  const inRecent = (id: string, before: string) => recent.filter(r => r.exercise_id === id && r.completed_at >= recentFrom && r.completed_at < before)
  /** A lift's rows before a date with its newest session whole among them, from the nearest place that has any. */
  const rowsBefore = async (id: string, before: string): Promise<Row[]> => {
    const near = inRecent(id, before)
    if (near.length > 0) return near
    const old = await readOlder()
    const found = old.rows.filter(r => r.exercise_id === id && r.completed_at >= old.from && r.completed_at < before)
    return found.length > 0 || old.whole ? found : (await readOldest(id, old.from)).filter(r => r.completed_at < before)
  }

  const held = heldSetReads(rowsBefore)
  return {
    recent,
    reads: {
      ...held, trainingRows: getTrainingRows,
      recommendation: (uid, name, date, high, ctx = {}) => getDoubleProgressionRecommendation(uid, name, date, high,
        { ...ctx, readSets: ctx.readSets ?? held.sessionReader(uid, getExerciseId(name), { onFail: ctx.onReadFail }) }),
    },
    history: async name => {
      const id = getExerciseId(name)
      const near = recent.filter(r => r.exercise_id === id && r.completed_at >= recentFrom)
      const old = recentFrom <= historyFrom ? { rows: [], whole: true, from: '' } : await readOlder()
      const far = old.rows.filter(r => r.exercise_id === id && r.completed_at >= old.from)
      const rest = old.whole || old.from <= historyFrom ? [] : await readOldest(id, old.from)
      return groupSetsBySession(historyRows([...near, ...far, ...rest], profileId, { localDates: true, progression: true }))
    },
  }
}
