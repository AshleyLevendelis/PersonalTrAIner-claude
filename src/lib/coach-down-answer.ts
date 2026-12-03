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
import { mentionsSymptom } from './red-flag'

/** True for "what should I do today?" and close variants: what is today's session, workout or plan. */
export function asksWhatToday(text: string): boolean {
  const t = text.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim()
  // NEVER FROM THE PLAN WHEN HE MENTIONS PAIN OR A SYMPTOM (the lead's review of b1575ff, MUST 6): that message keeps its
  // retry so it reaches the coach and its triage. And a question about food gets no training answer.
  if (MENTIONS_BODY.test(t) || mentionsSymptom(t) || MENTIONS_FOOD.test(t)) return false
  if (!/\btoday\b|\btonight\b/.test(t)) return /^what'?s (my |the )?(workout|session|plan)\??$/.test(t)
  return /\bwhat (should|do|shall|can|am) i\b.*\b(do|doing|train|training)\b/.test(t)
    || /\bwhat'?s? (is )?(on|my|the)\b.*\b(workout|session|training|plan|on)\b/.test(t)
    || /\bwhat (workout|session|training)\b/.test(t)
    || /\btoday'?s (workout|session|training|plan)\b/.test(t)
    || /\bwhat'?s on (for )?(today|tonight)\b/.test(t)
}

// FAIL SAFE (the lead's re-review, 3 Dec 2026): "my back is killing me" and "my shoulder's playing up" were answered from
// the plan. ANY body part or discomfort word keeps the message for the coach, with the red-flag reader's own symptom list
// on top (red-flag.ts mentionsSymptom). Plain "what should I do today?" names neither.
const MENTIONS_BODY = /\b(pain\w*|hurt\w*|sore\w*|ache\w*|aching|achy|injur\w*|tweak\w*|pulled|strain\w*|sprain\w*|twinge\w*|niggl\w*|swollen|swelling|stiff\w*|tight\w*|killing me|playing up|acting up|not right|feels? (?:off|weird|wrong)|flar\w*|cramp\w*|spasm\w*|bruis\w*|click\w*|popp\w*|dizzy|faint\w*|breath\w*|bleed\w*|sick|nause\w*|ill|unwell|fever|pregnan\w*|contraction\w*|numb\w*|tingl\w*|headache|migraine|back|lower back|neck|shoulders?|elbows?|wrists?|hands?|fingers?|thumbs?|hips?|groin|knees?|ankles?|feet|foot|heels?|toes?|achilles|shins?|calf|calves|hamstrings?|quads?|glutes?|chest|ribs?|abs|stomach|spine|joints?|tendons?|muscles?|arms?|legs?|head)\b/
const MENTIONS_FOOD = /\b(eat|eating|ate|meal|meals|food|breakfast|lunch|dinner|snack\w*|calorie\w*|protein|carbs?|macros?|diet|recipe\w*|shopping|grocer\w*)\b/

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
export function todayAnswer(
  day: TodayForAnswer | null | undefined,
  movedToDay: string | null = null,
  /** What Home's today says happened to the day (useTrainingWeek's cell): read before the plan's own row. */
  state?: { state?: string | null; swappedFor?: string | null; pausedForDueDate?: boolean } | null,
): string {
  if (state?.state === 'paused') return state.pausedForDueDate
    ? 'Your plan is paused from your due date, so nothing is due today. Start again after your postnatal check with your GP.'
    : 'Your plan is paused, so nothing is due today.'
  if (state?.state === 'rest_chosen') return 'You made today a rest day.'
  if (state?.state === 'swapped') return `Today's session is swapped for ${state.swappedFor || 'another activity'}.`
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
