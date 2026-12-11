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

// ---------------------------------------------------------------------------
// A DUE DATE REBUILDS THE PLAN AT ONCE (his ruling 11 Dec 2026, "Rebuild automatically"). Adding or changing it, on
// Profile or through the chat, rebuilds the plan from today with no question: her weeks decide which moves she gets
// (from 28 weeks lying-flat, face-down and single-leg work is swapped for supported versions, and her weights hold).
// ---------------------------------------------------------------------------

/** The app's words for it (his ruling's own sentences). */
export const DUE_DATE_REBUILD_WORDS = {
  done: 'Your due date changed, so your plan now follows your weeks: from 28 weeks lying-flat and face-down moves are swapped for supported ones and your weights hold.',
  undone: 'Undone, except the moves your pregnancy weeks rule out.',
  undoLate: "That can't be undone now: your plan has changed since.",
  failed: "Your due date is saved, but your plan couldn't be updated just now.",
  retry: 'Try again',
  undo: 'Undo',
  offer: (date: string) => `Save your due date as ${date}? Your plan then follows your weeks, from today.`,
  saved: 'Due date saved',
  saveFailed: "I couldn't save your due date just now. Nothing has changed.",
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const iso = (y: number, m: number, d: number): string | null => {
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
    ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null
}

/**
 * A DUE DATE SHE STATED in a chat message ("I'm due on 3 March", "my due date is 03/03/2027", "due 2027-03-03"), as a
 * date, or null. Only with the word "due" in the message, and only a date after today and within 42 weeks (a due date,
 * not something else she mentioned). A date with no year is the next one after today. Day before month (UK).
 */
export function dueDateSaid(text: string, today: string): string | null {
  if (!/\bdue\b/i.test(text)) return null
  const t = text.toLowerCase()
  const [ty, tm, td] = today.split('-').map(Number)
  const candidates: string[] = []
  for (const m of t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) { const d = iso(+m[1], +m[2], +m[3]); if (d) candidates.push(d) }
  for (const m of t.matchAll(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})\b/g)) { const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; const d = iso(y, +m[2], +m[1]); if (d) candidates.push(d) }
  const month = MONTHS.map(n => n.slice(0, 3)).join('|')
  const withYear = (day: number, mon: number, year?: string) => {
    if (year) return iso(+year, mon, day)
    const thisYear = iso(ty, mon, day)
    return thisYear && thisYear > today ? thisYear : iso(ty + 1, mon, day)
  }
  for (const m of t.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${month})[a-z]*\\.?(?:,? (\\d{4}))?\\b`, 'g'))) { const d = withYear(+m[1], MONTHS.findIndex(n => n.startsWith(m[2])) + 1, m[3]); if (d) candidates.push(d) }
  for (const m of t.matchAll(new RegExp(`\\b(${month})[a-z]*\\.? (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?\\b`, 'g'))) { const d = withYear(+m[2], MONTHS.findIndex(n => n.startsWith(m[1])) + 1, m[3]); if (d) candidates.push(d) }
  const latest = iso(ty, tm, td)
  if (!latest) return null
  const limit = new Date(Date.UTC(ty, tm - 1, td + 42 * 7)).toISOString().slice(0, 10)
  const fit = [...new Set(candidates)].filter(d => d > today && d <= limit)
  return fit.length === 1 ? fit[0] : null
}
