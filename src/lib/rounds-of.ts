// ---------------------------------------------------------------------------
// "4 OF 5 ROUNDS": a planned round session ended early (his report 11 Dec 2026) is logged with these words at the
// head of its note, and every screen that says the day is done reads them back from there. One place for the words
// and their reader, zero imports, so the round timer (writer) and the day's count (reader) cannot drift apart.
// ---------------------------------------------------------------------------

/** "4 of 5 rounds". */
export function roundsOfLine(done: number, of: number): string {
  return `${done} of ${of} rounds`
}

/** The rounds a log's note says were done, of how many; null when the note does not open with the words. */
export function readRoundsOf(note: string | null | undefined): { logged: number; planned: number } | null {
  const m = /^(\d+) of (\d+) rounds\b/.exec(note ?? '')
  if (!m) return null
  const logged = Number(m[1]), planned = Number(m[2])
  return planned > 0 && logged >= 0 && logged <= planned ? { logged, planned } : null
}
