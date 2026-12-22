// ---------------------------------------------------------------------------
// THE HELP ON AN ASSISTED LIFT FOLLOWS HOW IT WENT (22 Dec 2026, CSCS). The plan takes 5 kg of help off a week whatever
// happened: 3, 2 and 1 reps of a 12-14 with 15 kg of help was followed by 10 kg of help and 13-15 reps, with no word. Less
// help is more weight, so the rule is the loaded lifts' own: a session that was Too hard, short of its range or cut short
// (sessionHoldReason, one definition) keeps the help it had, and help never comes off faster than one step a session.
//
// THE HELP HE USED IS NOT ON THE LOG (there is no column for it), so it is worked out: the plan's number on the day of the
// oldest session read, then this same rule session by session up to the last one. Pure.
// ---------------------------------------------------------------------------
import type { ExerciseSetLog } from './types'
import { sessionHoldReason } from './progression-engine'
import { ASSISTANCE_STEP_KG } from './load-prescription'

export interface AssistedSession {
  sets: readonly ExerciseSetLog[]
  /** The help, range and sets the plan gave that day. */
  printedKg: number
  range: [number, number] | null
  prescribedSets: number | null
}

export interface AssistanceToday { kg: number; note: string }

/** `sessions` oldest first; `todayLow` the bottom of today's range. Null when the plan's own number stands (nothing logged, or it already is that number). */
export function assistanceToday(printedKg: number, todayLow: number | null, sessions: readonly AssistedSession[]): AssistanceToday | null {
  let used: number | null = null
  let held = false
  const next = (planKg: number): number => (used == null ? planKg : Math.max(planKg, held ? used : used - ASSISTANCE_STEP_KG))
  for (const s of sessions) {
    used = next(s.printedKg)
    held = sessionHoldReason(s.sets, { range: s.range, prescribedSets: s.prescribedSets }) != null
  }
  const kg = next(printedKg)
  if (used == null || kg <= printedKg) return null
  return { kg, note: held
    ? `Same ${kg} kg of help as last time.${todayLow ? ` ${todayLow} or more on every set takes some off.` : ''}`
    : `${kg} kg of help today: it comes off ${ASSISTANCE_STEP_KG} kg at a time.` }
}
