// ---------------------------------------------------------------------------
// A REST DAY THE COACH NAMES IS ONE ON HIS WEEK (6 Dec 2026, Builder T1's live run, pregnant-intermediate move-session).
// Asked "can I move saturday's session to sunday this week?", the coach answered over the move card: "it sets you up
// nicely with a rest day before Monday's deadlifts". After the move Sunday trains and Monday trains: there is no rest
// day between them. His "Answer, then offer" (16 Nov 2026) lets one or two lines of answer sit above an offer only when
// they pass the app's checks, and an answer that fails is dropped, never the offer. This is one more check, for the
// facts a coach can get wrong about days:
//   - "a rest day on Friday", "Friday is a rest day", "Friday's a rest day off"  -> Friday holds no session;
//   - "a rest day before Monday('s ...)"                                       -> the day before Monday holds none;
//   - "a rest day after Sunday('s ...)"                                        -> the day after Sunday holds none;
//   - "a rest day between Friday and Sunday"                                   -> a day between them holds none.
// Read against the week as it WILL BE (the move's two days already swapped), by weekday name, the week wrapping.
// Pure; the chat runs it on the answer above a session-move card.
// ---------------------------------------------------------------------------

const WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const
const DAY = String.raw`(monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?:['’]s)?`
const at = (i: number) => WEEK[((i % 7) + 7) % 7]
const idx = (d: string) => WEEK.indexOf(d.toLowerCase().replace(/['’]s$/, '') as typeof WEEK[number])

/** The week after a move: the days that hold a session, by name. */
export function trainingDaysAfterMove(trainingDays: readonly string[], fromDay: string, toDay: string): Set<string> {
  const out = new Set(trainingDays.map(d => d.toLowerCase()))
  out.delete(fromDay.toLowerCase())
  out.add(toDay.toLowerCase())
  return out
}

/** The first sentence that names a rest day his week does not have, or null. `training` = days holding a session. */
export function wrongRestDayClaim(text: string, training: ReadonlySet<string>): string | null {
  const trains = (d: string) => training.has(d)
  for (const sentence of (text ?? '').match(/[^.!?\n]+[.!?]*/g) ?? []) {
    const s = sentence.toLowerCase().replace(/’/g, "'")
    const checks: string[] = []
    for (const m of s.matchAll(new RegExp(String.raw`\brest day\s+(on|before|after)\s+${DAY}`, 'g'))) {
      const i = idx(m[2])
      checks.push(m[1] === 'on' ? at(i) : m[1] === 'before' ? at(i - 1) : at(i + 1))
    }
    for (const m of s.matchAll(new RegExp(String.raw`\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?:'s|\s+(?:is|will be|becomes))\s+(?:a|your|still a|now a)\s+(?:full\s+)?rest day`, 'g'))) checks.push(at(idx(m[1])))
    for (const m of s.matchAll(new RegExp(String.raw`\b(?:a|your)\s+rest day\s+(?:in between|between)\s+${DAY}\s+and\s+${DAY}`, 'g'))) {
      const a = idx(m[1]), b = idx(m[2])
      // Some day strictly between the two must be free.
      const between: string[] = []
      for (let k = 1; k < ((b - a + 7) % 7); k++) between.push(at(a + k))
      if (between.length === 0 || between.every(trains)) return sentence.trim()
    }
    if (checks.some(trains)) return sentence.trim()
  }
  return null
}
