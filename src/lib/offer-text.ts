// ---------------------------------------------------------------------------
// AN OFFER IS A TEXT, NOT A CARD — the facts of a coach's offer as lines of
// the coach's own message.
//
// Ashley's ruling, 20 Oct 2026, from three options: **"Text + small buttons
// always."** In her words: "I told it i dont have bands and it offered to swap
// but the cards dont feel like a real trainer offering a swap. A real trainer
// wouldn't immediately send a card. It should be just a text question and then
// a smaller button to approve the swap." It covers EVERY offer, a rebuild
// included, whose list of changes goes into the message. It reverses her
// 24 Sep line that kept the Apply cards for changes she asks for.
//
// WHAT DID NOT CHANGE: every fact the card showed is still shown before the
// tap (nothing changes silently; a cost is stated before the tap). The rows a
// builder writes are the same rows; this only says them as lines.
//
// ONE CHANGE, ONE LINE. A plan-wide change (kit, injury) repeats the same swap
// on day after day, which the card drew as a stack of struck-through rows. A
// text says it once and names the days: "Fri 18 Sep, Mon 21 Sep: Barbell
// Squats → Smith Machine Squat". Rows are grouped only when the change AND its
// note are identical, so nothing a row said is lost; past four days the line
// names the first three and counts the rest, the way the kit offer already
// counts days past its sixth ("…and 44 more days").
//
// Pure and import-light: the chat client reads it, and a gate calls it.
// ---------------------------------------------------------------------------

import type { DiffRow } from './pending-actions-store'

export interface OfferChange {
  /** Who or when: a day, "Your kit", "Calories". Several, joined, for a grouped change. */
  label: string
  /** What it was, or null when the row names no "before" worth saying. */
  from: string | null
  /** What it becomes, or null when the label already says it goes ("Taking out"). */
  to: string | null
  /** The row's "before" was a dash: nothing goes, this only comes in. */
  added?: boolean
  note?: string
}

/** How many labels one grouped line names before it counts the rest. */
export const OFFER_LABELS_NAMED = 3

const blank = (s: string | undefined | null) => s == null || s.trim() === '' || s.trim() === '—'

/** "a, b and c" — the shape the rest of the app's sentences use. */
function joinLabels(labels: string[]): string {
  if (labels.length <= OFFER_LABELS_NAMED + 1) {
    return labels.length <= 1 ? (labels[0] ?? '') : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`
  }
  const shown = labels.slice(0, OFFER_LABELS_NAMED)
  return `${shown.join(', ')} and ${labels.length - shown.length} more`
}

/**
 * The rows of an offer as changes to say, in the order they first appear, with identical changes said once.
 */
export function offerChanges(rows: DiffRow[]): OfferChange[] {
  const groups: { rows: DiffRow[]; key: string }[] = []
  for (const row of rows) {
    // Only a CHANGE is said once for several labels: with nothing before it, a row is an item of a list (today's
    // session, block by block), and two items with the same dose are still two things, in their own order.
    const key = blank(row.before)
      ? JSON.stringify(['item', groups.length])
      : JSON.stringify([row.before ?? '', row.after ?? '', row.note ?? ''])
    const g = groups.find(x => x.key === key)
    if (g) g.rows.push(row)
    else groups.push({ key, rows: [row] })
  }
  return groups.map(({ rows: rs }) => {
    const r = rs[0]
    const labels = [...new Set(rs.map(x => x.field).filter(f => !blank(f)))]
    const before = blank(r.before) ? null : r.before
    // "— left out", "— removed (no safe alternative)": the dash is the card's strike-through, said in words already.
    const after = blank(r.after) ? null : r.after.replace(/^—\s+/, '')
    return {
      label: joinLabels(labels),
      // A row that names the same thing either side ("not scheduled" → "not scheduled") has only one thing to say.
      from: before != null && before !== after ? before : null,
      to: after,
      ...(r.before?.trim() === '—' && after != null ? { added: true } : {}),
      ...(r.note ? { note: r.note } : {}),
    }
  })
}

/**
 * One change as the plain sentence the bubble reads: "Mon: Band Pull-Aparts → Face Pulls (+1 set)".
 * A row whose "before" is a dash ADDS its "after"; one whose "after" is a dash leaves its label to say what goes.
 */
export function offerChangeText(c: OfferChange): string {
  const what = c.from && c.to ? `${c.from} → ${c.to}` : c.added && c.to ? `adds ${c.to}` : c.to ?? c.from ?? ''
  const head = c.label ? `${c.label}: ${what}` : what
  return c.note ? `${head} (${c.note})` : head
}

/**
 * A scope's button label: the builder's own word for it, else the card's known ones.
 * HER RULING, 31 Oct 2026, from three options ("Apply today / Rest of block / Not now", the design's "Yeah, do it /
 * Whole block / Keep RDLs", or a mix): **"Mix"** — "Just today" / "Whole block" / "Keep <the exercise>". Friendly, and
 * still says how long. "Whole block" is the scope that runs to the end of this block (her 10 Oct ruling: the swap
 * says the day the next block starts, in the bubble), the same scope "Rest of block" named.
 */
export function scopeLabel(opt: string, labels?: Record<string, string>): string {
  return labels?.[opt] ?? (opt === 'today' ? 'Just today' : opt === 'block' || opt === 'permanent' ? 'Whole block' : opt)
}

/**
 * "Just today" FOR A DAY THAT IS NOT TODAY NAMES THE DAY (device test 29 Nov 2026, B1): a swap for Thursday asked on a
 * Sunday offered "Just today", the very wording that hid which Thursday it would change. "Just Thursday 3 Dec". Null on
 * today itself, so the ordinary label stands.
 */
export function justDayLabel(date: string | null | undefined, today: string): string | null {
  if (!date || date === today) return null
  const said = dayAndDate(date)
  return said ? `Just ${said}` : null
}

/** "Thursday 3 Dec": a date said the way the chat says one. */
export function dayAndDate(date: string): string | null {
  const d = new Date(`${date}T12:00:00Z`)
  if (Number.isNaN(d.getTime())) return null
  const weekday = d.toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' })
  // A fixed list: en-GB writes September as "Sept", the only month with four letters.
  const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]
  return `${weekday} ${d.getUTCDate()} ${month}`
}

/**
 * The decline button (her 31 Oct "Mix"): on an exercise offer that would take ONE thing away (a swap or a removal,
 * the offers that ask "today or the whole block"), it names what she keeps: "Keep Romanian Deadlifts". Anything
 * else, where nothing she has goes, still says "Not now".
 */
export function rejectLabel(changes: OfferChange[], scoped: boolean): string {
  if (!scoped || changes.length !== 1) return 'Not now'
  const c = changes[0]
  // An addition has no "from" (its before is a dash), so it says "Not now" by this test alone; a separate `added`
  // test said the same thing and a mutation showed it could never decide anything.
  return c.from ? `Keep ${c.from}` : 'Not now'
}

/**
 * The one change an offer previews on its own line (design 2b), or null: only
 * an offer that is exactly ONE replacement — something goes and something
 * comes in. A list, an addition or a removal with nothing named after it is
 * said in the text, as before.
 */
export function previewChange(changes: OfferChange[]): OfferChange | null {
  if (changes.length !== 1) return null
  const c = changes[0]
  return c.from && c.to && !c.added ? c : null
}

/**
 * An applied card's bubble without its question (6 Dec 2026, his live chat: "Want me to put...?" still asking above its
 * own "Scheduled" receipt). The offer's words come off the end (an answer written above them stays); a bubble that was
 * only the question is empty, and the receipt says what happened. Words that do not end with the offer are left whole.
 */
export function withoutOfferWords(content: string, offerWords: string): string {
  const text = (content ?? '').trimEnd()
  const offer = (offerWords ?? '').trim()
  if (!offer || !text.endsWith(offer)) return content
  return text.slice(0, text.length - offer.length).trimEnd()
}
