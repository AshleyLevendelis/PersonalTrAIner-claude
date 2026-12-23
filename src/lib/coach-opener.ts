// ---------------------------------------------------------------------------
// THE GREETING OF AN EMPTY CHAT, and two facts the chat reads about days.
//
// Until 22 Dec 2026 this file chose what the coach opened every conversation with. His brief of that day ("Coach
// messages that actually coach") put every unprompted message in one place with a real fact behind each
// (coach-decide.ts), so what is left here says hello to an empty chat and nothing about today.
// ---------------------------------------------------------------------------

/** Unsaved, and it claims nothing: no session, no rest day, no question about one. */
export function emptyChatGreeting(hour: number): string {
  if (hour < 12) return `how's the morning going?`
  if (hour < 18) return `how's the day been so far?`
  return `how are you doing this evening?`
}

/**
 * The first three of a session's exercises as a phrase: "Squat, Lunge, Plank", and "Squat, Lunge, Plank and more" when
 * there are others. A trailing "..." met the sentence's own full stop and printed four dots (whole-app QA walk,
 * 7 Nov 2026: "Pull-Ups, Rows, Shrugs.... Feeling good for it?").
 */
export function movementList(names: string[]): string {
  return names.slice(0, 3).join(', ') + (names.length > 3 ? ' and more' : '')
}

/**
 * A SESSION'S EXERCISES AS THAT PHRASE, LEAD WITH THE WORK (18 Nov 2026, phone walk): the welcome said "Today is Squat &
 * Carry — Clamshell, Front Squat, Overhead Carry and more", naming the warm-up drill first because it is first on the
 * card. A coach names the lifts. Warm-up drills are left out, unless they are all the session holds.
 */
export function sessionMovements(exercises: { name: string; tier?: string | null }[]): string {
  const work = exercises.filter(e => e.tier !== 'tier_0_primer')
  return movementList((work.length > 0 ? work : exercises).map(e => e.name))
}

/**
 * Yesterday's missed session, derived from the week strip's own day states so
 * the chat can never disagree with the strip about whether a day was missed.
 * Reads 'missed' only — a swap, a chosen rest, a partial or a done day all
 * come back null, and so does a yesterday that predates the plan.
 *
 * Returns null when yesterday is not in `days` at all. The week hook returns
 * Monday-to-Sunday, so on a Monday yesterday is last week and is not judged
 * here; that is accepted rather than fetched around — a Sunday session is
 * rare, and the alternative is a second range read for one edge case.
 */
export function missedYesterdayFrom(
  days: { date: string; dayName: string; state: string; markedMissed?: boolean; session?: { focus?: string } | null }[],
  yesterdayDate: string,
  livePlan: { day: string; focus: string }[],
): { dayName: string; focus: string } | null {
  const y = days.find(d => d.date === yesterdayDate)
  if (!y || y.state !== 'missed') return null
  // A miss the person already DECLARED is a fact on the record, not a
  // question to reopen every morning. The strip still draws it missed; the
  // coach just does not ask about something it has been told.
  if (y.markedMissed) return null
  // YESTERDAY'S OWN SESSION (1 Nov 2026), off the strip's cell (moves taken into account, its own plan
  // week), before the weekday row of TODAY's plan week: on the first day of a new plan week the two weeks
  // differ, and the row named a session yesterday never held.
  const focus = y.session?.focus || livePlan.find(d => d.day === y.dayName)?.focus || 'session'
  return { dayName: y.dayName, focus }
}
