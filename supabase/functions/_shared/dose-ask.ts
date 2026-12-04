// ===========================================================================
// GENERATED FILE — DO NOT EDIT.
//
// This is src/lib/dose-ask.ts, copied here by scripts/sync-shared-code.mjs so the edge
// functions (Deno, which cannot import from src/) run the SAME code the app
// does. Change the source, then run:
//
//     npm run sync:shared
//
// A hand edit here is overwritten by the next sync, and test:food-db-parity
// fails for as long as this file differs from what the script would write.
// ===========================================================================

// A WEIGHT CHANGE WITH NO NUMBER IN IT (exam run of 3 Dec 2026: "The bench press weights seem too light for me"
// reached the dose card with nothing to set). There is nothing to tap yet, so it is not offered: the lift's source is
// said and he is asked what he lifted, and the card comes on his number. Read from the tool's fields AND his own words
// (the lead's review: "put my deadlift at 120" holds a number whatever the coach sent). A message about pain or
// discomfort never gets that ask: it goes to the pain triage first (his 15 Sep 2026 ruling), never a weight change.
// Zero imports: the coach's server reads a synced copy (scripts/sync-shared-code.mjs).

// A NUMBER IS A FIGURE, OR A NUMBER WORD NEXT TO REPS, SETS OR KG (the lead's re-check: "this one feels light" is not).
const NUMBER_WORDS = /\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|a\s+dozen|an?|another|one\s+more|an\s+extra)\s+(?:more\s+|extra\s+)?(?:reps?|sets?|kg|kilos?|kilograms?)\b/i
const PAIN = /\b(?:pain\w*|hurt\w*|sore\w*|ache[sd]?|aching|achy|niggle\w*|tweak\w*|twinge\w*|discomfort|uncomfortable|sharp|injur\w*|strain\w*|pull(?:ed)?\s+(?:a|my)\s+\w+|twing\w*)\b/i

/** Does his message hold a number (a figure, a number word, "add a set")? */
export function hisWordsHoldNumber(message: string | null | undefined): boolean {
  return NUMBER_WORDS.test(message ?? '')
}

/** Does his message mention pain or discomfort? */
export function mentionsPain(message: string | null | undefined): boolean {
  return PAIN.test(message ?? '')
}

const given = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0) || (typeof v === 'string' && /\d/.test(v))

/** What a dose change gets: 'triage' whenever he mentions pain (which kind first, nothing changed); else 'card' (a
 *  number is there, in the call or his words) or 'ask' (the source, then what he lifted). */
export function doseNoNumberRoute(args: Record<string, unknown> | null | undefined, message: string | null | undefined): 'card' | 'ask' | 'triage' {
  // PAIN ALWAYS WINS (the lead's re-check): "squats at 100 give me knee pain" is triaged, whatever numbers it holds.
  if (mentionsPain(message)) return 'triage'
  const a = args ?? {}
  if (given(a.sets) || given(a.reps) || given(a.weight_kg) || hisWordsHoldNumber(message)) return 'card'
  return 'ask'
}

/** The three pain answers, as edit-reason.ts's HURT_KINDS labels them (held equal by test:dose-claim). */
export const PAIN_TRIAGE_QUESTION = "Before I touch the weight: is it just a niggle today, has it been there a while, or is it sharp, one-sided or getting worse?"
