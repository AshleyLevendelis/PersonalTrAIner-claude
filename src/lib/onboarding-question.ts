// ---------------------------------------------------------------------------
// ONE QUESTION PER SCREEN — design handoff 2e, 10 Oct 2026.
//
// A coach turn often opens with a sentence or two ("Nice — four days works.")
// before the question it asks. The setup screen sets the QUESTION large and
// the lead-in small above it, so this finds the question: the last sentence
// that ends in "?". With no question mark the whole line is the question, so
// nothing the coach said is ever dropped.
// ---------------------------------------------------------------------------

/**
 * [lead-in, question, what follows it]. The three always join back into the whole message.
 *
 * SPLIT AT THE LAST QUESTION MARK (22 Dec 2026): "Anything I should work around? Niggles, old injuries, or ..." does not
 * END in one, so all five lines of it were set as the headline. What follows the question reads as the small line.
 */
export function splitQuestion(text: string): [string, string, string] {
  // NO BULLET IN FRONT OF A QUESTION (his fresh setup, 21 Dec 2026: "• How are your sleep and stress at the moment?").
  const trimmed = text.trim().replace(/^(?:[•·▪◦‣*]|[-–](?=\s))\s*/, '')
  const m = /(?:^|[.!?\n])\s*([^.!?\n]*\?)([^?]*)$/.exec(trimmed)
  if (!m || !m[1].trim()) return ['', trimmed, '']
  return [trimmed.slice(0, trimmed.length - m[0].length + m[0].indexOf(m[1])).trim(), m[1].trim(), m[2].trim()]
}
