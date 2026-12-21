// ===========================================================================
// GENERATED FILE — DO NOT EDIT.
//
// This is src/lib/round-reader.ts, copied here by scripts/sync-shared-code.mjs so the edge
// functions (Deno, which cannot import from src/) run the SAME code the app
// does. Change the source, then run:
//
//     npm run sync:shared
//
// A hand edit here is overwritten by the next sync, and test:food-db-parity
// fails for as long as this file differs from what the script would write.
// ===========================================================================

// ---------------------------------------------------------------------------
// THE COACH SUGGESTED INTERVALS: ONE TAP STARTS THEM (his request, 16 Nov 2026, after "Skipping rope is a great pick
// for 10 minutes! Try 30 seconds of jumping followed by 30 seconds of rest for 10 rounds" left him to set the same
// numbers in Tools by hand). The APP reads the reply and draws the button, the way the video button is the app's: the
// coach never writes a control. Read only when all three numbers are there, work, rest and rounds, never guessed.
//
// ZERO IMPORTS (3 Dec 2026): the coach's server reads its own edited reply with this same code, so an edit that
// loses the Start button is refused (voice-pass). Synced to supabase/functions/_shared by `npm run sync:shared`.
// ---------------------------------------------------------------------------

export interface RoundSuggestion {
  rounds: number
  workSeconds: number
  restSeconds: number
}

// "3-min" and "60-second" are written with a hyphen as often as a space (his Wednesday session, 24 Nov 2026: "4 rounds
// of 3-min hard effort with 60s rest" read as nothing).
const DURATION = String.raw`(\d+(?:\.\d+)?)(?:\s*|\s*-\s*)(s|secs?|seconds?|mins?|minutes?)\b`
const toSeconds = (n: string, unit: string) => Math.round(parseFloat(n) * (/^m/i.test(unit) ? 60 : 1))
const COUNT_WORD = String.raw`(?:rounds?|sets?|times|intervals|reps of)\b`
// "2 times a week" is how often, not how many rounds (3 Dec 2026, the lead's review).
const NOT_ROUNDS_AFTER = /^\s*(?:a|per|each|every)\s+(?:week|day|month|session)\b/i

/**
 * A RANGE OF ROUNDS IS NOT A ROUND COUNT (3 Dec 2026, his Muay Thai question): "3 to 5 rounds" was read as 5, the app
 * choosing a dose the coach never chose. Any written range of the count gets no button: "3 to 5 rounds", "3-5 rounds",
 * "between 4 and 6 rounds", "x 4-5", "4-5 x 3 min". A score before a dash ("8/10 – 4 rounds") is not one.
 */
export function namesARangeOfRounds(text: string): boolean {
  const t = text.replace(/[×]/g, 'x')
  const N = String.raw`(?<![\d/.])\d+`
  return new RegExp(String.raw`${N}\s*(?:to|-|–|—|or)\s*\d+\s*${COUNT_WORD}`, 'i').test(t)
    || new RegExp(String.raw`\bbetween\s+\d+\s+and\s+\d+\s*${COUNT_WORD}`, 'i').test(t)
    || /\bx\s*\d+\s*(?:-|–|—|to|or)\s*\d+\b(?!\s*(?:s|secs?|seconds?|mins?|minutes?)\b)/i.test(t)
    || new RegExp(String.raw`${N}\s*(?:-|–|—|to|or)\s*\d+\s*x\s*\d`, 'i').test(t)
}

/**
 * SEVERAL MOVES SHARING ONE WORK TIME ARE A CIRCUIT, NOT ONE INTERVAL (his live report, 20 Dec 2026: "Squats, Push-ups,
 * Reverse Lunges, and Planks for 45 seconds each. 3 rounds total with 60 seconds rest between them" drew "3 × 45s, 1
 * min rest", three intervals for twelve). The round timer has ONE rest for every interval (its stations are words), so it
 * cannot run moves back to back with a longer rest between rounds; any button would start a timer the reply did not
 * describe, and a circuit the APP designs has its own Start. So no button (CSCS, Builder C2's, 20 Dec 2026: the work
 * and rest the coach prescribed are the session; a quarter of the work, or the round rest gone, is a different one).
 * Read: "45 seconds each" (never "each side", "each leg"), "each move/exercise for 45s", "45s per move", "rest between
 * moves/exercises/stations" or "between each", "4 moves/exercises/stations".
 */
const MOVE_NOUN = String.raw`(?:moves?|movements?|exercises?|stations?)`
export function namesSeveralMoves(text: string): boolean {
  const t = text.toLowerCase()
  return new RegExp(String.raw`${DURATION}\s+(?:of\s+(?:work|effort)\s+)?(?:on\s+)?each\b(?!\s+(?:side|leg|arm|hand|way|direction|round|set|interval))`, 'i').test(t)
    || new RegExp(String.raw`\beach\s+(?:one|${MOVE_NOUN})\s+(?:for\s+)?\d`, 'i').test(t)
    || new RegExp(String.raw`${DURATION}\s+(?:per|a|for\s+each)\s+${MOVE_NOUN}`, 'i').test(t)
    || new RegExp(String.raw`\bbetween\s+(?:each\b|${MOVE_NOUN}|(?:the\s+)?(?:\w+\s+)?${MOVE_NOUN})`, 'i').test(t)
    || new RegExp(String.raw`\b(?:[2-9]|two|three|four|five|six|seven|eight|nine)\s+(?:different\s+)?${MOVE_NOUN}\b`, 'i').test(t)
}

/** First of the three round-count shapes whose number is not "how often" ("2 times a week"). */
function roundsIn(t: string): string | undefined {
  for (const m of t.matchAll(new RegExp(String.raw`(\d+)\s*${COUNT_WORD}`, 'gi'))) {
    if (!NOT_ROUNDS_AFTER.test(t.slice((m.index ?? 0) + m[0].length))) return m[1]
  }
  return /\b(\d+)\s*x\s*\d/i.exec(t)?.[1] ?? /\bx\s*(\d+)\b/i.exec(t)?.[1]
}

function readRounds(text: string): RoundSuggestion | null {
  if (namesARangeOfRounds(text)) return null
  const t = text.replace(/[×x](?=\s*\d)/g, ' x ')
  const durations = [...t.matchAll(new RegExp(DURATION, 'gi'))].map(m => {
    const at = m.index ?? 0
    const end = at + m[0].length
    // What follows, up to the next duration or the end of the clause; and the few words before it.
    const after = t.slice(end, end + 24).split(/\d/)[0].split(/[.;!?\n]/)[0].toLowerCase()
    return { at, seconds: toSeconds(m[1], m[2]), after, before: t.slice(Math.max(0, at - 16), at).toLowerCase() }
  })
  const isRest = (d: { after: string; before: string }) => /\b(rest|off|recover|recovery|easy|break)\b/.test(d.after) || /\b(rest|off|recover)\b\s*(of|for)?\s*$/.test(d.before)
  // A TOTAL is not the work ("a great pick for 10 minutes! Try 30 seconds of jumping..."): the work is the duration
  // nearest BEFORE the rest, else the first one after it.
  const rest = durations.find(isRest)
  const work = rest ? ([...durations.filter(d => d.at < rest.at && !isRest(d))].pop() ?? durations.find(d => d.at > rest.at && !isRest(d))) : undefined
  const rounds = roundsIn(t)
  if (!work || !rest || !rounds) return null
  const config = { rounds: parseInt(rounds, 10), workSeconds: work.seconds, restSeconds: rest.seconds }
  return isSensibleRoundConfig(config) ? config : null
}

/**
 * The round a coach message names, or null. ONE LINE AT A TIME FIRST (3 Dec 2026): a sport-conditioning answer carries
 * an easy-base line ("30-45 minutes easy") above its rounds, and read whole, that line's minutes became the rest and
 * the button vanished. The first line that names a whole round wins; the whole text is read only when no line does,
 * and never when it names a range of rounds anywhere.
 */
export function readRoundSuggestion(text: string | null | undefined): RoundSuggestion | null {
  if (!text) return null
  if (namesSeveralMoves(text)) return null
  const lines = text.split(/\n+/)
  if (lines.length > 1) for (const line of lines) { const c = readRounds(line); if (c) return c }
  return readRounds(text)
}

/** A round timer the app would start from words it read: 2-50 rounds, work and rest each 5 seconds to 15 minutes. */
export function isSensibleRoundConfig(c: { rounds: number; workSeconds: number; restSeconds: number }): boolean {
  return [c.rounds, c.workSeconds, c.restSeconds].every(Number.isFinite)
    && Number.isInteger(c.rounds) && c.rounds >= 2 && c.rounds <= 50
    && c.workSeconds >= 5 && c.workSeconds <= 900 && c.restSeconds >= 5 && c.restSeconds <= 900
}
