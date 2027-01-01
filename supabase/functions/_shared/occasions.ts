// ===========================================================================
// GENERATED FILE — DO NOT EDIT.
//
// This is src/lib/occasions.ts, copied here by scripts/sync-shared-code.mjs so the edge
// functions (Deno, which cannot import from src/) run the SAME code the app
// does. Change the source, then run:
//
//     npm run sync:shared
//
// A hand edit here is overwritten by the next sync, and test:food-db-parity
// fails for as long as this file differs from what the script would write.
// ===========================================================================

// ---------------------------------------------------------------------------
// THE DAY ITSELF (Ashley, 1 Jan 2027: "the chat missed an opportunity to wish me a happy new year today ... I want the chat
// to feel like a real person ... it should speak like a person but steer the conversation to training").
//
// The days a friend in the UK would mention, from the date alone. A FACT for the coach to answer with in its own words, never
// a sentence to recite; said once. Zero imports: the coach's server runs this same file (synced to supabase/functions/_shared).
// ---------------------------------------------------------------------------

export interface Occasion {
  id: 'new_year' | 'christmas_eve' | 'christmas' | 'boxing_day' | 'new_years_eve' | 'easter' | 'bank_holiday'
  /** What today is, in words. */
  day: string
  /** How a reply already holding the wish is known. */
  said: RegExp
  /** What a person would bear in mind. */
  note: string
}

const pad = (n: number): string => String(n).padStart(2, '0')
/** A calendar date moved by whole days: a date in, a date out, never a clock time. */
const plus = (d: string, n: number): string => {
  const [y, m, day] = d.split('-').map(Number), x = new Date(Date.UTC(y, m - 1, day + n))
  return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`
}
const weekday = (d: string): number => new Date(`${d}T12:00:00Z`).getUTCDay()

/** Easter Sunday (the Gregorian rule, Meeus/Jones/Butcher). */
export function easterSunday(y: number): string {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), x = h + l - 7 * m + 114
  return `${y}-${pad(Math.floor(x / 31))}-${pad((x % 31) + 1)}`
}

/** What today is, or null on an ordinary day. New year is still worth saying for two days after. */
export function occasionOn(date: string | null | undefined): Occasion | null {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const y = Number(date.slice(0, 4)), md = date.slice(5)
  const light = 'not everybody keeps it, so a light touch, and follow their lead'
  if (md === '01-01') return { id: 'new_year', day: "New Year's Day", said: /\bnew year/i, note: 'they may have had a late night' }
  if (md === '01-02' || md === '01-03') return { id: 'new_year', day: 'the first days of the new year', said: /\bnew year/i, note: 'only if nobody has said it yet' }
  if (md === '12-24') return { id: 'christmas_eve', day: 'Christmas Eve', said: /\b(?:christmas|xmas)\b/i, note: light }
  if (md === '12-25') return { id: 'christmas', day: 'Christmas Day', said: /\b(?:christmas|xmas)\b/i, note: `${light}; nobody owes a session today` }
  if (md === '12-26') return { id: 'boxing_day', day: 'Boxing Day', said: /\b(?:christmas|xmas|boxing day)\b/i, note: light }
  if (md === '12-31') return { id: 'new_years_eve', day: "New Year's Eve", said: /\bnew year/i, note: 'they may have plans tonight' }
  const easter = easterSunday(y)
  if (date === easter) return { id: 'easter', day: 'Easter Sunday', said: /\beaster\b/i, note: light }
  const firstMonday = (m: string): string => { const d = `${y}-${m}-01`; return plus(d, (8 - weekday(d)) % 7) }
  const lastMonday = (m: string): string => { const d = `${y}-${m}-31`; return plus(d, -((weekday(d) + 6) % 7)) }
  if ([plus(easter, -2), plus(easter, 1), firstMonday('05'), lastMonday('05'), lastMonday('08')].includes(date)) return { id: 'bank_holiday', day: 'a bank holiday in the UK', said: /\bbank holiday\b/i, note: 'worth a passing word at most, and only if it fits' }
  return null
}

/** The coach's line about today, or '' on an ordinary day. `before` is what the coach has already said lately. */
export function occasionFact(date: string | null | undefined, before: readonly string[]): string {
  const o = occasionOn(date)
  if (!o) return ''
  return before.some(t => o.said.test(t))
    ? `TODAY IS ${o.day}. You have already mentioned it, so do not wish it again.`
    : `TODAY IS ${o.day}, and you have not mentioned it yet: say so in this reply the way a friend would, in your own words, before anything else, unless they are hurt, unwell or upset (${o.note}).`
}
