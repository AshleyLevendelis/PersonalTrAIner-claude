// ---------------------------------------------------------------------------
// THE HELP ON AN ASSISTED LIFT FOLLOWS HOW IT WENT (22 Dec 2026, CSCS). The plan takes 5 kg of help off a week whatever
// happened: 3, 2 and 1 reps of a 12-14 with 15 kg of help was followed by 10 kg of help and 13-15 reps, with no word. Less
// help is more weight, so the rule is the loaded lifts' own: a session that was Too hard, short of its range or cut short
// (sessionHoldReason, one definition) keeps the help it had, and help never comes off faster than one step a session.
//
// THE HELP HE USED IS NOT ON THE LOG (there is no column the app writes it to), so it is worked out: the plan's number on
// the day of the oldest session read, then this same rule session by session up to the last one. EVERY session of the plan
// is read (todays-card-weights.ts): five of them had let help held for six weeks come quietly off. Pure.
// ---------------------------------------------------------------------------
import type { ExerciseSetLog } from './types'
import { sessionHoldReason } from './progression-engine'
import { ASSISTANCE_STEP_KG } from './load-prescription'
import { daysBetween } from './session-move'

/** Days without the lift that take the first session back to last time's help (the loaded lifts' own line, layoff.ts). */
const BREAK_DAYS = 10

export interface AssistedSession {
  date: string
  sets: readonly ExerciseSetLog[]
  /** The help, range and sets the plan gave that day. */
  printedKg: number
  range: [number, number] | null
  prescribedSets: number | null
  /** A deload: light on purpose, so it says nothing about whether his help should hold. */
  deload?: boolean
}

export interface AssistanceToday {
  kg: number
  note: string
  /** His last session held it (Too hard, short, cut short): the lowest set he got, which the row asks for. */
  got?: number
}

/**
 * `sessions` oldest first; `today` the range on today's row; `holds` whether her help holds on a date (from 28 weeks
 * pregnant, or pregnant with no due date: never less than last time's). `today.sinceUnknown`: pregnant with no due date, so
 * the hold is read over sessions from before it was ticked too and the figure is not known to be last time's: the line then
 * gives the figure alone. Null when the plan's own row stands.
 */
export function assistanceToday(printedKg: number, today: { date: string; low: number | null; sinceUnknown?: boolean }, sessions: readonly AssistedSession[], holds: (date: string) => boolean = () => false): AssistanceToday | null {
  let used: number | null = null, lastDate: string | null = null
  let held = false, got: number | undefined
  const next = (planKg: number, date: string): number => {
    if (used == null) return planKg
    const back = lastDate != null && daysBetween(lastDate, date) >= BREAK_DAYS
    return Math.max(planKg, held || back || holds(date) ? used : used - ASSISTANCE_STEP_KG)
  }
  for (const s of sessions) {
    used = next(s.printedKg, s.date)
    lastDate = s.date
    if (s.deload) continue
    held = sessionHoldReason(s.sets, { range: s.range, prescribedSets: s.prescribedSets }) != null
    got = held && s.sets.length > 0 ? Math.min(...s.sets.map(x => x.reps_completed)) : undefined
  }
  if (used == null) return null
  const kg = next(printedKg, today.date)
  const asks = held && got != null ? { got } : {}
  if (kg <= printedKg && !held) return null
  const same = today.sinceUnknown ? `${kg} kg of help today.` : `Same ${kg} kg of help as last time.`
  if (held && kg === used) return { kg, ...asks, note: `${same}${today.low && !holds(today.date) ? ` ${today.low} or more on every set takes some off.` : ''}` }
  return { kg, ...asks, note: kg === used ? same : kg < used ? `${kg} kg of help today: it comes off ${ASSISTANCE_STEP_KG} kg at a time.` : `${kg} kg of help today.` }
}
