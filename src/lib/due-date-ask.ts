// ---------------------------------------------------------------------------
// HAS THE COACH ASKED FOR HER DUE DATE? (his ruling 4 Dec 2026, "Assume later stage": with Pregnant ticked and no due
// date the plan assumes she is past 28 weeks; the coach may ask for the date ONCE.) The model cannot be trusted to
// remember it asked, so the app reads the conversation: any coach message that asks about her due date counts.
// A cleared chat forgets it (one more ask at most).
// ---------------------------------------------------------------------------

// The ASK itself, in one sentence (the lead's re-review): "Your due date isn't on Profile. How are you feeling?" is a
// statement and another question, never the ask.
const ASKED = /\b(?:when(?:'s| is) (?:your|the baby'?s?) due|(?:your|a) due date|when are you due)\b[^?.!\n]*\?/i

export function dueDateAsked(messages: readonly { role: string; content?: string | null }[]): boolean {
  return messages.some(m => m.role === 'assistant' && ASKED.test(String(m.content ?? '')))
}
