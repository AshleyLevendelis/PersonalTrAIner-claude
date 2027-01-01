// ---------------------------------------------------------------------------
// WHAT THE REACH-OUT RUN READS FROM THE DATABASE, one query string each. Its own file so test:coach-month runs these
// exact queries against a fake that filters as it is asked. The server reads with a key that bypasses row-level
// security, so EVERY READ NAMES THE PERSON: that filter is the only thing keeping one person's logs out of another's
// message. A read that fails throws, and the run stays silent for that person.
// ---------------------------------------------------------------------------
import { addDays, localParts } from './coach-decide.ts'
import { PLANNED_BACK_DAYS, type DayMarks, type Ledger, type LiveFacts, type MomentFactsRow, type Settings } from './reach-out.ts'
import { gpFieldsFromRow, onEasyWalks } from './gp-hold.ts'
import type { ChatLike, LedgerLike } from './coach-decide.ts'

/** A PostgREST GET by path and query, with the service key. Throws on a non-2xx. */
export type Rest = <T>(path: string) => Promise<T>

/** Longer than any rule here looks back: 14 days for a point, and a lapse's two messages go within three weeks of it. */
const LEDGER_BACK_MS = 35 * 86_400_000

const localDate = (iso: string, timezone: string) => localParts(Date.parse(iso), timezone).date

/** The due date, once it has come, while Pregnant is ticked; else null. */
const dueDatePause = (row: Record<string, unknown> | undefined, today: string): string | null => {
  const due = typeof row?.due_date === 'string' ? row.due_date.slice(0, 10) : null
  return due && today >= due && Array.isArray(row?.health_conditions) && row.health_conditions.includes('pregnancy') ? due : null
}

export function reachOutReads(rest: Rest, now: Date) {
  return {
    loadFactsRow: async (userId: string): Promise<MomentFactsRow | null> =>
      (await rest<MomentFactsRow[]>(`coach_moment_facts?user_id=eq.${userId}&select=*`))[0] ?? null,

    // select=* rather than columns by name: a pending migration must cost a setting, never the whole run.
    loadSettings: async (userId: string, timezone: string): Promise<Settings> => {
      const row = (await rest<Record<string, unknown>[]>(`fitness_profiles?id=eq.${userId}&select=*`))[0]
      const sw = row?.notification_switches
      const name = row?.display_name
      return {
        switches: sw && typeof sw === 'object' ? sw as Record<string, unknown> : {},
        name: typeof name === 'string' && name.trim() ? name.trim() : null,
        // HER DUE DATE PAUSES THE PLAN TOO (his 22 Nov 2026 ruling; the app's dueDatePauseSince): the app went quiet on the day and this
        // did not, so "are you ready for your session today?" could still reach her phone.
        pausedSince: typeof row?.plan_paused_since === 'string' ? row.plan_paused_since : dueDatePause(row, localParts(now.getTime(), timezone).date),
        // Columns not there yet read as never asked, which is not held; a row that is not there is not known, which is.
        gpHeld: row ? onEasyWalks(gpFieldsFromRow(row)) : true,
        createdOn: typeof row?.created_at === 'string' ? localDate(row.created_at, timezone) : null,
      }
    },

    loadLive: async (userId: string, today: string, timezone: string): Promise<LiveFacts> => {
      const [sets, cardio, sessions, told] = await Promise.all([
        // The newest by count, not by date: the last log may be weeks old, and the lapse is counted from it.
        rest<{ completed_at: string | null }[]>(`exercise_set_logs?user_id=eq.${userId}&select=completed_at&order=completed_at.desc&limit=600`),
        rest<{ date: string; completed_at?: string | null }[]>(`cardio_logs?user_id=eq.${userId}&select=date,completed_at&order=date.desc&limit=200`),
        rest<Record<string, unknown>[]>(`workout_sessions?profile_id=eq.${userId}&date=gte.${addDays(today, -PLANNED_BACK_DAYS)}&select=*`),
        rest<{ created_at: string }[]>(`chat_messages?profile_id=eq.${userId}&role=eq.user&select=created_at&order=created_at.desc&limit=1`),
      ])
      const dates = new Set<string>()
      let lastTrainedAt: number | null = null
      const trained = (iso: string | null | undefined) => {
        const at = iso ? Date.parse(iso) : NaN
        if (Number.isFinite(at) && (lastTrainedAt === null || at > lastTrainedAt)) lastTrainedAt = at
      }
      for (const s of sets) if (s.completed_at) { dates.add(localDate(s.completed_at, timezone)); trained(s.completed_at) }
      for (const c of cardio) { dates.add(c.date); trained(c.completed_at) }
      const marks: Record<string, DayMarks> = {}
      const movedTo: Record<string, string> = {}
      for (const row of sessions) {
        const date = String(row.date)
        marks[date] = { rest: row.deliberate_rest === true, swapped: !!row.swapped_for_activity, missed: row.marked_missed === true }
        if (typeof row.moved_to_date === 'string' && row.moved_to_date) movedTo[date] = row.moved_to_date
        if (typeof row.finished_at === 'string') { dates.add(date); trained(row.finished_at) }
      }
      const wrote = told[0]?.created_at ? Date.parse(told[0].created_at) : NaN
      return { activityDates: [...dates].sort().reverse(), lastTrainedAt, lastUserMessageAt: Number.isFinite(wrote) ? wrote : null, marks, movedTo }
    },

    loadLedger: async (userId: string): Promise<Ledger> => {
      const since = new Date(now.getTime() - LEDGER_BACK_MS).toISOString()
      const [log, chat] = await Promise.all([
        rest<LedgerLike[]>(`coach_moment_log?user_id=eq.${userId}&sent_at=gte.${since}&select=*&order=sent_at.desc&limit=200`),
        rest<ChatLike[]>(`chat_messages?profile_id=eq.${userId}&role=eq.assistant&action_data->>source=eq.reminder&created_at=gte.${since}&select=id,created_at,action_data&order=created_at.desc&limit=200`),
      ])
      return { log, chat }
    },
  }
}
