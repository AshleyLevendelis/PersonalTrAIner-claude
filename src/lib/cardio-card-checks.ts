// ---------------------------------------------------------------------------
// TWO CHECKS ON A CARDIO SESSION CARD BEFORE IT IS DRAWN (6 Dec 2026, his live chat).
//
// Asked to "fit some cardio in to improve my mauy thai cardio", the coach carded "Assault Bike Rounds · 16 min · Hard
// on Wednesday" with the line "This replaces the assault bike rounds that was on Wednesday": the session already on
// Wednesday, replacing itself. And its reason, "between your Tuesday and Thursday lifts", left out the Muay Thai classes
// that sit beside it.
//
//   1. THE SAME SESSION ON THE SAME DAY is never offered. Same means the same activity (its name, read without
//      "rounds", "session", "intervals"...) on a day that already holds it. It is a change only when his own words ask
//      for one (a number of minutes, longer, shorter, harder, easier, change, make it): then the card says it CHANGES
//      the session already there, never that it replaces it.
//   2. A HARD SESSION NEXT TO A CLASS SAYS SO (CSCS, mine; the conditioning week's own rule, conditioning-week.ts: never
//      the day before a class, never a third hard day in a row). Advise, then allow (his 28 Nov ruling): the card says
//      which class sits next to it and what that costs, and Apply still works.
// Pure; the chat's card builder (ChatAssistant.tsx, buildCardioSessionProposal) calls both.
// ---------------------------------------------------------------------------
import type { ConcurrentActivity, PlannedActivity } from './types'
import { activityCountsAsLoad, activityDays } from './concurrent-activity'

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
const FILLER = /\b(rounds?|sessions?|intervals?|workout|conditioning|easy|steady|hard|cardio|block|base|aerobic)\b/g

/** An activity's name as the thing it is: "Assault Bike Rounds" and "assault bike" are one. */
export function activityKey(name: string): string {
  return (name ?? '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(FILLER, ' ').replace(/\s+/g, ' ').trim()
}

/** His words ask to change the session on the day, not to add it: a number of minutes, or a change word. */
const CHANGE_WORDS = /\b(\d+\s*(?:min|mins|minutes)|longer|shorter|harder|easier|lighter|heavier|change|make it|make (?:wednesday|monday|tuesday|thursday|friday|saturday|sunday)|instead|swap|up it|bump|extend|cut it)\b/i

export type SameSessionVerdict = { same: false } | { same: true; change: boolean }

/** Is this card the session already planned on that day? `change` when his words ask for a different dose of it. */
export function sameSessionOnDay(planned: Pick<PlannedActivity, 'activity'> | null | undefined, activity: string, said: string): SameSessionVerdict {
  if (!planned?.activity) return { same: false }
  const a = activityKey(activity), b = activityKey(planned.activity)
  if (!a || !b || a !== b) return { same: false }
  return { same: true, change: CHANGE_WORDS.test(said ?? '') }
}

/** The words for a card that would replace a session with itself: it is already there. */
export function alreadyPlannedLine(sayDay: string, plannedLine: string): string {
  return `${sayDay} already has ${plannedLine} on your plan, so there's nothing to add.`
}

const indexOf = (d: string) => WEEK.findIndex(w => w.toLowerCase() === d.toLowerCase())

/**
 * A hard session (effort 7 or more) the day before or after one of his classes: the sentence the card carries, or
 * null. Only sports the plan counts as training load, and only with their days known.
 */
export function hardNextToClass(dayName: string, targetRpe: number, sports: readonly ConcurrentActivity[] | null | undefined): string | null {
  if (!(targetRpe >= 7)) return null
  const i = indexOf(dayName)
  if (i < 0) return null
  const load = (sports ?? []).filter(activityCountsAsLoad)
  const on = (d: string) => load.find(a => activityDays([a]).has(d))
  const after = on(WEEK[(i + 1) % 7])
  const before = on(WEEK[(i + 6) % 7])
  const same = on(WEEK[i])
  if (same) return `${same.name} is on ${WEEK[i]} too, so this is a second hard session that day; your class will feel it.`
  if (after) return `${after.name} is the next day (${WEEK[(i + 1) % 7]}), so you'd go into that class tired. Keep this one easier, or put it on a day away from your classes.`
  if (before) return `${before.name} is the day before (${WEEK[(i + 6) % 7]}), so this comes straight after a hard class. Keep this one easier, or put it on a day away from your classes.`
  return null
}
