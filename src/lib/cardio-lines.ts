// ---------------------------------------------------------------------------
// A CARDIO LOG, AS THE LINE EVERY SCREEN SHOWS FOR IT — H7 / H21 / M14,
// 9 Oct 2026.
//
// The READER is cardio-log-store's `readCardioLogs`: one function for every
// surface that shows cardio. This is what those surfaces do with a row once
// they have it — the same three small decisions, made once:
//
//   - what a log reads as            "Brisk walk · 30 min · Easy"
//   - which logs a planned row keeps, and which are "something else I did"
//   - what a day replaced by another activity says it was replaced by
//
// Each was already written once, inside the rest-day card and the planned
// cardio row. The training day, the finish card, session history, Home and the
// programme view had none of them, which is how a saved log came to appear
// nowhere. They are lifted here rather than re-derived so that the six
// surfaces cannot give six answers.
//
// A LEAF: types and the effort phrasebook only, so Home can import it without
// pulling the exercise screens into first paint.
// ---------------------------------------------------------------------------
import { cardioReadback, roundShapeOf } from './cardio-effort'
import { readCircuitNote, rpeSaid } from './circuit-note'
import type { CardioLog } from './types'

/** The plan's own formats as they are written (training-format.ts formatActivity): "EMOM · 14 min: Kettlebell Swings, ...". */
const FORMAT_LINE = /^(EMOM|AMRAP|Tabata|Circuit|Class-style circuit) · \d+ min: (.+)$/

/**
 * "Rowing Intervals — 6 rounds of 20s hard / 40s easy" → the name and the
 * protocol. An en/em dash or a spaced hyphen, because the catalogue uses more
 * than one. (Moved here from CardioSetRow, which re-exports it.)
 */
export function splitActivity(activity: string): { name: string; protocol: string | null } {
  // A FORMAT IS ITS NAME, its stations the protocol (22 Dec 2026): the whole station list was read back as the name.
  const f = FORMAT_LINE.exec(activity.trim())
  if (f) return { name: f[1], protocol: f[2] }
  const m = /^(.*?)\s+[—–-]\s+(.+)$/.exec(activity.trim())
  return m ? { name: m[1], protocol: m[2] } : { name: activity.trim(), protocol: null }
}

type Loggish = Pick<CardioLog, 'activity_name' | 'duration_minutes' | 'intensity_rpe'> & Partial<Pick<CardioLog, 'distance_km' | 'notes'>>

/**
 * One log as its line. The short name: a protocol is an instruction for doing it, not a record of having done it. A
 * scored circuit says its score ("20-minute AMRAP · 4 rounds · 20 min"), and an effort he never gave is not said.
 */
export function cardioLine(log: Loggish): string {
  return cardioLineAs(log, splitActivity(log.activity_name).name)
}
/** The same line under a name the caller has (a planned row's own short name, the chat's full one). */
export function cardioLineAs(log: Loggish, name: string): string {
  const circuit = readCircuitNote(log.notes)
  return cardioReadback({
    activity: circuit ? `${name} · ${circuit.score}` : name, minutes: log.duration_minutes, rpe: rpeSaid(log),
    distanceKm: log.distance_km == null ? null : Number(log.distance_km), shape: circuit ? null : roundShapeOf(log.notes),
  })
}

/**
 * THE LOGS NO PLANNED ROW HAS CLAIMED — what a day lists as "something else I
 * did".
 *
 * A planned row (the finisher, the optional close-out, the walk that IS the
 * day) reads itself back by its plan's own activity string, and takes the
 * FIRST log with that name. So each planned name claims exactly one log here
 * too: a second walk on a walking day is still shown, and a finisher is never
 * drawn twice — once in its own row and once as a receipt under it.
 */
export function unclaimedCardio<T extends { activity_name: string }>(logs: readonly T[], claimed: readonly (string | null | undefined)[]): T[] {
  // The first match per name, exactly as PlannedCardioRow takes it — two rows
  // that prescribe the same activity both read back the same log, so they
  // claim the same one here and a second log is still shown.
  const taken = new Set(claimed.map(name => (name ? logs.find(l => l.activity_name === name) : undefined)))
  return logs.filter(l => !taken.has(l))
}

/**
 * WHAT A SWAPPED DAY WAS SWAPPED FOR, with its minutes and effort when the
 * person gave them: "Football · 60 min · Hard". Just the name when they did
 * not — the app never invents a duration — and null on a day that was not
 * swapped at all.
 */
export function swappedActivityLine(activity: string | null | undefined, dayLogs: readonly Loggish[]): string | null {
  const name = activity?.trim()
  if (!name) return null
  // THE FIRST LOG OF THAT NAME, the one that was counted (27 Nov 2026: with two walks, the newer one took the line).
  const same = dayLogs.filter(l => l.activity_name.trim().toLowerCase() === name.toLowerCase())
  const at = (l: Loggish) => { const t = Date.parse((l as { started_at?: string | null; completed_at?: string | null }).started_at ?? (l as { completed_at?: string | null }).completed_at ?? ''); return Number.isFinite(t) ? t : Infinity }
  const log = [...same].sort((a, b) => at(a) - at(b))[0]
  return log ? cardioLine(log) : name
}
