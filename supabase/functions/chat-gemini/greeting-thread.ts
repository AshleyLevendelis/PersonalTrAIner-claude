// A BARE HELLO PICKS UP THE THREAD, NAMED FOR THIS TURN (exam run of 3 Dec 2026, talk-picks-up-the-thread: told on
// Sunday about Monday's physio for his shoulder, a bare "hey" got today's session recited, while two standing rules in
// the prompt said to ask about it). One line naming THE thing, on the turn it applies. Narrowed on the lead's review:
//   - a greeting only when it is not an answer: the coach's last message did not end in a question ("morning" to "how
//     did you sleep?" is a reply);
//   - only a TIME-BOUND fact: an appointment, a match, a race or event, or something he said he would try, whose day is
//     in the last 7 days and already past, so "how did it go?" makes sense;
//   - never a lasting pain, injury or medical fact, never one older than 7 days, and once per fact (not when an earlier
//     coach turn already asked about it).
// Zero imports: a test runs it directly.

const GREETING = /^\s*(?:hey+|hi+|hiya|hello|yo|morning|good\s+(?:morning|afternoon|evening)|evening|afternoon|you\s+there|sup|what'?s\s+up|alright|all\s+right|howdy)(?:\s+(?:coach|mate|there|again|trainer))?\s*[!.?]*\s*$/i

/** The event that makes a fact time-bound, and the word an earlier coach turn would have used for it. */
const EVENT = /\b(appointment|physio|match|game|fixture|race|10k|5k|half[- ]marathon|marathon|parkrun|event|competition|fight|grading|wedding|will\s+try|going\s+to\s+try|try(?:ing)?\s+(?:out\s+)?(?:a|the|my)\b)/i
/** A lasting state with no event in it: never raised on a hello. */
const LASTING_HEALTH = /\b(?:pain\w*|hurt\w*|sore\w*|ache\w*|aching|niggle\w*|injur\w*|strain\w*|diabet\w*|asthma\w*|blood\s+pressure|condition|medication|pregnan\w*|disorder)\b/i

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

/** True when his whole message is a greeting and the coach's last message asked him nothing. */
export function isBareGreeting(message: string | null | undefined, priorCoach?: string | null): boolean {
  if (!GREETING.test(message ?? '')) return false
  return !/\?\s*(?:\[[^\]]*\]\s*)*$/.test((priorCoach ?? '').trim())
}

const DAY_MS = 86_400_000
const dayOnly = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())

/** How many days ago the fact's event was (1-7), or null when it has no day we can read, is today or ahead, or older. */
export function daysSinceEvent(fact: string, today: Date): number | null {
  const t = fact.toLowerCase()
  // A date: "on 3 October", "3rd October", "October 3".
  const dm = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(january|february|march|april|may|june|july|august|september|october|november|december)\b/)
    ?? (() => { const m = t.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:st|nd|rd|th)?\b/); return m ? [m[0], m[2], m[1]] as RegExpMatchArray : null })()
  if (dm) {
    const month = MONTHS.indexOf(dm[2]); const day = Number(dm[1])
    let when = Date.UTC(today.getUTCFullYear(), month, day)
    if (when - dayOnly(today) > 180 * DAY_MS) when = Date.UTC(today.getUTCFullYear() - 1, month, day)
    const ago = Math.round((dayOnly(today) - when) / DAY_MS)
    return ago >= 1 && ago <= 7 ? ago : null
  }
  // A weekday after "on" ("an appointment on Monday"): its most recent occurrence before today.
  // The LAST one: "Said on Sunday: ... an appointment on Monday" is about Monday.
  const wd = [...t.matchAll(/\bon\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/g)].pop()
  if (wd) {
    const ago = (today.getUTCDay() - WEEKDAYS.indexOf(wd[1]) + 7) % 7
    return ago >= 1 ? ago : null
  }
  if (/\byesterday\b/.test(t)) return 1
  return null
}

/** The live thing to ask about on a bare greeting, or null. The last one in the list the app sends. */
export function greetingThread(message: string | null | undefined, facts: readonly unknown[] | null | undefined, opts: { today: Date; priorCoach?: string | null; earlierCoach?: readonly string[] }): string | null {
  if (!isBareGreeting(message, opts.priorCoach) || !Array.isArray(facts)) return null
  const asked = (opts.earlierCoach ?? []).join('\n').toLowerCase()
  const live = facts.filter((f): f is string => {
    if (typeof f !== 'string') return false
    const ev = f.match(EVENT)
    if (!ev) return false
    if (LASTING_HEALTH.test(f) && !/\b(?:appointment|physio)\b/i.test(f)) return false
    if (daysSinceEvent(f, opts.today) == null) return false
    return !asked.includes(ev[1].toLowerCase())
  })
  return live.length > 0 ? live[live.length - 1] : null
}

/** The prompt line for this turn, or '' when it does not apply. */
export function greetingThreadLine(message: string | null | undefined, facts: readonly unknown[] | null | undefined, opts: { today: Date; priorCoach?: string | null; earlierCoach?: readonly string[] }): string {
  const t = greetingThread(message, facts, opts)
  if (!t) return ''
  return `\nTHIS TURN: their message is only a greeting, and this has just happened: "${t}". Greet them in a few words, then make your one question how it went, naming it. Do not recite today's session and do not ask how they are in general.`
}
