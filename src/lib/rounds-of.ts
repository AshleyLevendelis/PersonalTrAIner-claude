// ---------------------------------------------------------------------------
// "4 OF 5 ROUNDS": a planned round session ended early (his report 11 Dec 2026) is logged with these words at the
// head of its note, and every screen that says the day is done reads them back from there. One place for the words
// and their reader, zero imports, so the round timer (writer) and the day's count (reader) cannot drift apart.
// ---------------------------------------------------------------------------

/** What was counted: whole rounds, the moves of a circuit ended inside one, or an EMOM's minutes. */
export type RoundsNoun = 'rounds' | 'moves' | 'minutes'

/** "4 of 5 rounds", "3 of 5 moves", "2 of 14 minutes". */
export function roundsOfLine(done: number, of: number, noun: RoundsNoun = 'rounds'): string {
  return `${done} of ${of} ${noun}`
}

/** The rounds (or moves, or minutes) a log's note says were done, of how many; null when it does not open with the words. */
export function readRoundsOf(note: string | null | undefined): { logged: number; planned: number; noun: RoundsNoun } | null {
  const m = /^(\d+) of (\d+) (rounds|moves|minutes)\b/.exec(note ?? '')
  if (!m) return null
  const logged = Number(m[1]), planned = Number(m[2])
  return planned > 0 && logged >= 0 && logged <= planned ? { logged, planned, noun: m[3] as RoundsNoun } : null
}

/**
 * A PLANNED INTERVAL SESSION ENDED ON THE WATCH, as the phone logs it (the lead's ruling, 11 Dec 2026). Some rounds done:
 * the session itself, its note opening "4 of 5 rounds". None done: kept as EXTRA cardio under its own name ("Assault
 * Bike Rounds (extra)", the note "0 of 5 rounds"), so its time and heart rate are saved and the planned session stays
 * due: "0 of 5" is not a session. All done or not a rounds session: logged as before.
 */
export function watchPlannedLog(activity: string, name: string, done: number | null, of: number | null): { activity: string; notes: string | null } {
  if (done == null || of == null || !(of > 0) || !(done >= 0) || done >= of) return { activity, notes: null }
  const line = roundsOfLine(Math.round(done), Math.round(of))
  return Math.round(done) === 0 ? { activity: `${name} (extra)`, notes: line } : { activity, notes: line }
}

/** A cardio log that is a planned session's: never one ended with no round done ("0 of N rounds"). */
export function countsAsSessionLog(log: { notes?: string | null }): boolean {
  return readRoundsOf(log.notes)?.logged !== 0
}
