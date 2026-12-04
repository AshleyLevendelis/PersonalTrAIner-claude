// A BARE HELLO PICKS UP THE THREAD, NAMED FOR THIS TURN (exam run of 3 Dec 2026, talk-picks-up-the-thread: told on
// Sunday about Monday's physio for his shoulder, a bare "hey" got today's session recited, while two standing rules in
// the prompt said to ask about the shoulder). A general rule was not followed; one line naming THE thing, on the turn it
// applies, is. Zero imports: a test runs it directly.

const GREETING = /^\s*(?:hey+|hi+|hiya|hello|yo|morning|good\s+(?:morning|afternoon|evening)|evening|afternoon|you\s+there|sup|what'?s\s+up|alright|all\s+right|howdy)(?:\s+(?:coach|mate|there|again|trainer))?\s*[!.?]*\s*$/i

/** Something he told you that is still waiting on an answer: an appointment, a niggle, a date, something to try. */
const LIVE = /\b(?:appointment|physio|physiotherapist|doctor|gp|consultant|scan|x-?ray|mri|check-?up|sore|niggle|hurt|hurts|pain|painful|injur\w*|tweak\w*|strain\w*|race|event|competition|match|wedding|holiday|trip|try|trying|going to|will|tomorrow|next\s+week|on\s+(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i

/** True when his whole message is a greeting and nothing else. */
export function isBareGreeting(message: string | null | undefined): boolean {
  return GREETING.test(message ?? '')
}

/** The live thing to ask about on a bare greeting, or null. The last live fact in the list the app sends. */
export function greetingThread(message: string | null | undefined, facts: readonly unknown[] | null | undefined): string | null {
  if (!isBareGreeting(message) || !Array.isArray(facts)) return null
  const live = facts.filter((f): f is string => typeof f === 'string' && LIVE.test(f))
  return live.length > 0 ? live[live.length - 1] : null
}

/** The prompt line for this turn, or '' when it does not apply. */
export function greetingThreadLine(message: string | null | undefined, facts: readonly unknown[] | null | undefined): string {
  const t = greetingThread(message, facts)
  if (!t) return ''
  return `\nTHIS TURN: their message is only a greeting, and this is still live: "${t}". Greet them in a few words, then make your one question about THAT, naming it (for example how it went, or what they were told). Do not recite today's session and do not ask how they are in general.`
}
