// ---------------------------------------------------------------------------
// WHICH THING A "REMOVE IT" IN THE CHAT IS ABOUT — his live report, 5 Dec 2026. He added Face Pulls to a rest Saturday
// and asked the chat to "remove the face pull session I just added". The coach reached for the cardio-log tool and the
// card offered to take his logged WALK off, which he had not named; the next turn answered "I couldn't find 'Face
// Pulls' logged today. It has: Walk…".
//
// The rule (the lead's ruling, the same day): a request naming an exercise on the day's session, or the session he
// added, goes to the SESSION. The log tool is only for something logged, and only when HIS words name it. Anything
// else is asked about, never guessed. Read off his own message, never the model's argument alone: the model's
// argument is the claim being checked.
// ---------------------------------------------------------------------------

export type RemoveRoute = 'session' | 'log' | 'ask'

const STOP = new Set(['the', 'a', 'an', 'my', 'of', 'to', 'for', 'and', 'with', 'on', 'in', 'that', 'this', 'it', 'i', 'me'])
/** Lower-case words, each with a trailing plural "s" dropped ("face pulls" finds "Face Pull"). */
function words(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean).map(w => (w.length > 3 ? w.replace(/s$/, '') : w))
}
function significant(name: string): string[] {
  return words(name).filter(w => !STOP.has(w))
}
/** Every significant word of `name` is in `have`. */
function named(name: string, have: Set<string>): boolean {
  const want = significant(name)
  return want.length > 0 && want.every(w => have.has(w))
}

const SESSION_WORD = /\b(session|workout|training)\b/i
const ADDED_WORD = /\b(add|added|adding|accident|accidentally|by mistake|mistakenly|extra|put on|i put)\b/i

/**
 * Where a removal request goes.
 * - 'session' when his words (or the model's item, checked against the session) name an exercise on the day's session,
 *   or speak of a session he ADDED while the day holds one.
 * - 'log' when his own words name something logged that day.
 * - 'ask' otherwise: the app does not pick something he did not name.
 */
export function removeRoute(input: {
  /** His message, as he typed it. */
  said: string
  /** The model's argument (an exercise or activity name). Trusted only where it matches the session. */
  item?: string
  /** The day's session: its exercises, and whether he added it to a day the plan rests. Null with none. */
  session: { names: readonly string[]; added: boolean } | null
  /** What is logged that day (activity names). */
  logged: readonly string[]
}): RemoveRoute {
  const have = new Set(words(input.said))
  const itemWords = new Set(words(input.item ?? ''))
  const s = input.session
  if (s && s.names.some(n => named(n, have) || named(n, itemWords))) return 'session'
  if (s?.added && SESSION_WORD.test(input.said) && ADDED_WORD.test(input.said)) return 'session'
  if (input.logged.some(n => named(n, have))) return 'log'
  return 'ask'
}
