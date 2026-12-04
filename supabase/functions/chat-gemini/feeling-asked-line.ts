// ALREADY ASKED TODAY, as the coach is told it (his live report, 4 Dec 2026; _shared/feeling-asked.ts has the rule).
// The client sends `feeling_asked_today` when the coach or the app's hello has asked how he feels today; this is the
// one line the prompt carries for it. Untrusted input: every field is checked, trimmed and capped.

const clean = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.trim() ? v.replace(/[\r\n"]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : null

/** Read the client's field; null when absent or malformed. */
export function readFeelingAsked(v: unknown): { clock: string | null; question: string; answer: string | null } | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const question = clean(o.question, 160)
  if (!question) return null
  return { clock: clean(o.clock, 20), question, answer: clean(o.answer, 120) }
}

/** The CONTEXT line, starting with a newline, or '' when he has not been asked today. */
export function feelingAskedLine(v: unknown): string {
  const f = readFeelingAsked(v)
  if (!f) return ''
  const when = f.clock ? `at ${f.clock} ` : 'earlier '
  const answered = f.answer ? ` He answered: "${f.answer}".` : ' He has not answered it.'
  return `\nALREADY ASKED TODAY: ${when}today he was asked "${f.question}".${answered} Do not ask how he feels, his energy, or whether he is ready again today, and put no check-in buttons under a reply, unless his own message raises it.`
}
