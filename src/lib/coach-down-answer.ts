// ---------------------------------------------------------------------------
// WHEN THE COACH CANNOT BE REACHED, THE APP ANSWERS "WHAT SHOULD I DO TODAY?" ITSELF (his ruling 1 Dec 2026, "App
// answers it", beta prep #7).
//
// A new person's first question was answered "Something went wrong on my side." when the coach was down, though the
// app knows exactly what today holds. Now the question (and close variants) gets the app's own reply: today's session
// from the plan, its name and exercises, and one line that the coach is briefly unavailable and the plan still works.
// No advice: nothing here is the coach's to say. Every other failure gets the plainer error wording below.
// ---------------------------------------------------------------------------
import { isMovementPrepRow } from './session-duration'

/** True for "what should I do today?" and close variants: what is today's session, workout or plan. */
export function asksWhatToday(text: string): boolean {
  const t = text.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim()
  if (!/\btoday\b|\btonight\b/.test(t)) return /^what'?s (my |the )?(workout|session|plan)\??$/.test(t)
  return /\bwhat (should|do|shall|can|am) i\b.*\b(do|doing|train|training)\b/.test(t)
    || /\bwhat'?s? (is )?(on|my|the)\b.*\b(workout|session|training|plan|on)\b/.test(t)
    || /\bwhat (workout|session|training)\b/.test(t)
    || /\btoday'?s (workout|session|training|plan)\b/.test(t)
    || /\bwhat'?s on (for )?(today|tonight)\b/.test(t)
}

/** The one line beside the app's answer. */
export const COACH_DOWN_LINE = "Your coach can't be reached for a moment, but your plan and logging work as normal."

/** The general error, when the coach could not answer and the app has nothing of its own to say. */
export const COACH_ERROR_LINE = "Your coach can't answer right now. Your plan, logging and meals all still work."
/** The same, when the phone itself could not reach the coach. */
export const COACH_OFFLINE_LINE = "Couldn't reach your coach: check your connection. Your plan and logging still work on this phone."

export interface TodayForAnswer {
  focus: string
  exercises: { name: string; tier?: string | null }[]
  plannedActivity?: { activity?: string; duration?: number } | null
}

/** Today's session in the plan's own words: its name and its exercises, warm-up moves left out. */
export function todayAnswer(day: TodayForAnswer | null | undefined, movedToDay: string | null = null): string {
  if (movedToDay) return `Today's session is moved to ${movedToDay}, so today is free on your plan.`
  const work = (day?.exercises ?? []).filter(e => !isMovementPrepRow(e)).map(e => e.name)
  if (day && work.length > 0) {
    const shown = work.slice(0, 4)
    const more = work.length - shown.length
    const list = shown.length === 1 ? shown[0] : `${shown.slice(0, -1).join(', ')}${more > 0 ? ', ' : ' and '}${shown[shown.length - 1]}`
    return `Today is ${day.focus}: ${list}${more > 0 ? ` and ${more} more` : ''}. It's all on the Exercise tab.`
  }
  const act = day?.plannedActivity
  if (act?.activity) return `Today is ${act.activity}${act.duration ? `, ${act.duration} min` : ''}. It's on the Exercise tab.`
  return 'Today is a rest day on your plan.'
}
