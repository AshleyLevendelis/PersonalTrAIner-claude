// ---------------------------------------------------------------------------
// THE FEW PLAN-SHAPED FACTS THE SERVER CANNOT WORK OUT, from what Home already
// holds. docs/plans/the-coach-can-reach-you.md, slice 3.
//
// The server reads logs, marks, moves and open offers live. What it cannot do
// is run the plan engine, so these are sent ahead while the app is open:
//   - the weekday pattern — the SAME one the streak counts by (dashboard-data
//     reads week-1 of the flat plan as the schedule, and so does this);
//   - the day after the plan's last week, so a finished plan is never nagged;
//   - the day after the current block's last week, for the block review;
//   - the streak Home just counted, with the date it counted it on.
//
// momentFactsFrom is pure, so test:reach-out calls it. Dates are the person's
// LOCAL calendar dates, because the server compares them against their local
// today. sendFactsAhead writes them, deduped. Both live here rather than with
// the switches because Home runs them on every open — and that keeps the
// Reminders screen's code out of the first download (test:bundle).
// ---------------------------------------------------------------------------
import type { WorkoutDay, MesocycleWeek } from './types'
import { isScheduledDay } from './activity-day'
import { getActiveMesocycleWeek } from './calculations'
import { addDays } from './session-move'
import { getLocalDateString } from './dev-clock'
import { supabase } from './supabase'
import { isMissingColumnError } from './missing-column'
import type { DaysAhead } from './days-ahead'

export interface FactsAhead {
  trainingWeekdays?: string[]
  planEndsOn?: string | null
  blockEndsOn?: string | null
  /**
   * THIS WEEK'S SESSIONS, Monday to Sunday as the strip counts them, and the day they were counted (his strategy, 13 Nov
   * 2026, slice 2): the Saturday review's one number. Replaces the streak, which his ruling of that day retired.
   */
  weekSessionsDone?: number
  weekSessionsPlanned?: number
  weekAsOf?: string
  /**
   * Today's protein target, as Home shows it (4 Nov 2026: the evening protein
   * nudge). Null when Home has no targets to show — the server then never says
   * she is behind on a number the app itself would not print.
   */
  proteinTargetG?: number | null
  /**
   * WHAT IS COMING UP (25 Nov 2026, his "not proactive enough"): yesterday's, today's and tomorrow's session briefs and
   * one pattern, keyed by date (days-ahead.ts), so a reminder can name the session, the lift and a clash.
   */
  daysAhead?: DaysAhead | null
}

const SENT_KEY = 'fitplan_moment_facts_sent_v1'

// `days_ahead` IS WRITTEN BY TWO SCREENS (22 Dec 2026): Home sends the days ahead, the coach screen sends its facts
// under `coach` (coach-packet.ts). Each keeps the other's half, and they take turns, so neither write lands on a read
// taken before the other's.
let turn: Promise<unknown> = Promise.resolve()
export function takeTurn<T>(write: () => Promise<T>): Promise<T> {
  const next = turn.then(write, write)
  turn = next.catch(() => {})
  return next
}

/** What the column holds now, or null when it could not be read: then nothing is written over it. */
export async function readDaysAhead(profileId: string): Promise<Record<string, unknown> | null> {
  const { data, error } = await supabase.from('coach_moment_facts').select('*').eq('user_id', profileId).maybeSingle()
  if (error) return null
  const held = (data as { days_ahead?: unknown } | null)?.days_ahead
  return held && typeof held === 'object' ? held as Record<string, unknown> : {}
}
/** Columns added after the table, each dropped from a write the database does not know yet. */
const LATER_COLUMNS = ['protein_target_g', 'week_sessions_done', 'week_sessions_planned', 'week_as_of', 'days_ahead'] as const

/**
 * ONLY WHEN SOMETHING CHANGED. This runs from App and from Home as their data
 * settles, so an unguarded write would fire on every render. The last payload
 * per person is remembered locally; a repeat is not sent.
 *
 * A missing table (the migration not pushed yet) is not an error anyone can
 * act on — the facts are simply not sent until it is. Everything else is
 * logged: a failed write here costs a notification, never a screen.
 */
export async function sendFactsAhead(profileId: string, facts: FactsAhead): Promise<'sent' | 'unchanged' | 'not_live_yet' | 'failed'> {
  return takeTurn(() => writeFacts(profileId, facts))
}

async function writeFacts(profileId: string, facts: FactsAhead): Promise<'sent' | 'unchanged' | 'not_live_yet' | 'failed'> {
  const row: Record<string, unknown> = { user_id: profileId }
  if (facts.trainingWeekdays) row.training_weekdays = facts.trainingWeekdays
  if (facts.planEndsOn !== undefined) row.plan_ends_on = facts.planEndsOn
  if (facts.blockEndsOn !== undefined) row.block_ends_on = facts.blockEndsOn
  if (facts.weekSessionsDone !== undefined) row.week_sessions_done = facts.weekSessionsDone
  if (facts.weekSessionsPlanned !== undefined) row.week_sessions_planned = facts.weekSessionsPlanned
  if (facts.weekAsOf !== undefined) row.week_as_of = facts.weekAsOf
  if (facts.proteinTargetG !== undefined) row.protein_target_g = facts.proteinTargetG
  if (facts.daysAhead !== undefined) row.days_ahead = facts.daysAhead

  let remembered: Record<string, string> = {}
  try { remembered = JSON.parse(localStorage.getItem(SENT_KEY) ?? '{}') } catch { /* private window: send anyway */ }
  const memoKey = `${profileId}:${Object.keys(row).sort().join(',')}`
  const fingerprint = JSON.stringify(row)
  if (remembered[memoKey] === fingerprint) return 'unchanged'

  if (facts.daysAhead) {
    const held = await readDaysAhead(profileId).catch(() => null)
    if (held) row.days_ahead = { ...held, ...facts.daysAhead }
    else delete row.days_ahead
  }

  let { error } = await supabase.from('coach_moment_facts').upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
  // COLUMNS THAT CAME IN LATER MIGRATIONS than the table (protein, 4 Nov; the week's sessions, 13 Nov). Before one
  // lands, the rest of the facts must still go: a missing column costs its own nudge, never the training days.
  let sending = row
  for (const late of LATER_COLUMNS) {
    if (!error || !(late in sending) || !isMissingColumnError(error, late)) continue
    const { [late]: _dropped, ...rest } = sending
    sending = rest
    ;({ error } = await supabase.from('coach_moment_facts').upsert({ ...sending, updated_at: new Date().toISOString() }, { onConflict: 'user_id' }))
  }
  if (error) {
    const code = String((error as { code?: string }).code ?? '')
    // THE TABLE ITSELF MISSING, and nothing broader: a row-level-security
    // refusal also names the table, and reading that as "not live yet" would
    // hide a real fault behind a harmless-sounding one.
    if (code === '42P01' || code === 'PGRST205' || /could not find the table|does not exist/i.test(String(error.message ?? ''))) return 'not_live_yet'
    console.error('[reach-out] sending the facts ahead failed:', error)
    return 'failed'
  }
  // Left out because the column could not be read: not remembered, so the next change sends it.
  if (facts.daysAhead && !('days_ahead' in row)) return 'failed'
  try { localStorage.setItem(SENT_KEY, JSON.stringify({ ...remembered, [memoKey]: fingerprint })) } catch { /* fine */ }
  return 'sent'
}

export function momentFactsFrom(input: {
  exercisePlan: WorkoutDay[]
  mesocycle: MesocycleWeek[]
  planCreatedAt: string | undefined
  now: Date
  /** This week's sessions so far; null when Home could not read the week. */
  weekSessions: { done: number; planned: number } | null
  today: string
  /** Today's protein target; null or absent when Home has none to show. */
  proteinTarget?: number | null
  /** What is coming up (days-ahead.ts), as Home worked it out; absent sends nothing. */
  daysAhead?: DaysAhead | null
}): FactsAhead {
  // The LIVE week's pattern, not the week-1 snapshot: after a schedule change from a later week the
  // snapshot still holds the old weekdays, and the phone would be reminding her on days she no longer trains.
  const liveWeekDays = input.planCreatedAt && input.mesocycle.length > 0
    ? input.mesocycle.find(w => w.week_number === getActiveMesocycleWeek(input.planCreatedAt, input.now, input.mesocycle.length))?.days
    : undefined
  // A live week that holds no days (an older plan row, or one still loading) says nothing about the
  // pattern, so the plan's own week answers instead of an empty list.
  const trainingWeekdays = [...new Set((liveWeekDays && liveWeekDays.length > 0 ? liveWeekDays : input.exercisePlan).filter(isScheduledDay).map(d => d.day))]
  let planEndsOn: string | null = null
  let blockEndsOn: string | null = null
  if (input.planCreatedAt && input.mesocycle.length > 0) {
    const start = getLocalDateString(new Date(input.planCreatedAt))
    planEndsOn = addDays(start, input.mesocycle.length * 7)
    const liveIdx = getActiveMesocycleWeek(input.planCreatedAt, input.now, input.mesocycle.length) - 1
    const block = input.mesocycle[liveIdx]?.block_number
    if (block != null) {
      // The LAST week carrying this block's number, not block x 4: a block's
      // length is the plan's business, and assuming it here is how the review
      // would come a week early or late on any plan that is not four-weekly.
      let last = liveIdx
      input.mesocycle.forEach((w, i) => { if (w.block_number === block && i > last) last = i })
      blockEndsOn = addDays(start, (last + 1) * 7)
    }
  }
  const proteinTargetG = input.proteinTarget && input.proteinTarget > 0 ? Math.round(input.proteinTarget) : null
  return {
    trainingWeekdays, planEndsOn, blockEndsOn, proteinTargetG,
    ...(input.weekSessions ? { weekSessionsDone: input.weekSessions.done, weekSessionsPlanned: input.weekSessions.planned, weekAsOf: input.today } : {}),
    ...(input.daysAhead ? { daysAhead: input.daysAhead } : {}),
  }
}
