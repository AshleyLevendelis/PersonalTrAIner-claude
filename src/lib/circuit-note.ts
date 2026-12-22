// ---------------------------------------------------------------------------
// A CIRCUIT'S LOG SAYS ITS SCORE (the audit of 22 Dec 2026). A scored circuit is kept as a cardio log under its own name;
// the score rode in the log's note and no screen read it, so "4 rounds" was gone the moment it was saved. One writer and
// one reader of that note, zero imports, because Home, Exercise, Session history and the coach all read a cardio log.
//
// AND WHETHER HE SAID HOW HARD IT WAS. Left blank, the log keeps the prescribed effort (RPE 7) for the sums, and no
// screen may say "Hard" as if he had said it: the note carries that he did not.
// ---------------------------------------------------------------------------
const TAIL = 'circuit'
const NOT_SAID = 'effort not given'

export interface CircuitNote { score: string; shape: string; effortSaid: boolean }

/** "4 rounds · AMRAP 20 min · circuit" / "... · circuit, effort not given". */
export function circuitNote(n: CircuitNote): string {
  return `${n.score} · ${n.shape} · ${TAIL}${n.effortSaid ? '' : `, ${NOT_SAID}`}`
}

const SCORE = String.raw`(?:\d+ \+ \d+|\d+ (?:of \d+ )?(?:rounds?|minutes?)(?: \+ \d+ moves?)?|\d+ of \d+ moves|\d+:\d\d|capped at \d+:\d\d, \d+ rounds?)`
const MARKED = new RegExp(`^(${SCORE}) · (.+) · ${TAIL}(, ${NOT_SAID})?$`)
/** A score saved before the mark (19 to 22 Dec 2026): only the shapes nothing but a circuit writes. */
const EARLIER = new RegExp(`^(${SCORE}) · (AMRAP .+|For time, .+|\\d+ × every .+)$`)

/** The score, shape and whether he gave an effort, or null when the note is not a scored circuit's. */
export function readCircuitNote(notes: string | null | undefined): CircuitNote | null {
  const t = (notes ?? '').trim()
  const m = MARKED.exec(t)
  if (m) return { score: m[1], shape: m[2], effortSaid: !m[3] }
  const old = EARLIER.exec(t)
  return old ? { score: old[1], shape: old[2], effortSaid: true } : null
}

/** The effort a screen may SAY for a log: what he gave, or null when a circuit was saved with the question left blank. */
export function rpeSaid(log: { intensity_rpe?: number | null; notes?: string | null }): number | null {
  return readCircuitNote(log.notes)?.effortSaid === false ? null : log.intensity_rpe ?? null
}
