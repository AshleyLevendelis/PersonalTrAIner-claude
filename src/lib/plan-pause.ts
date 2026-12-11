// ---------------------------------------------------------------------------
// A PLAN PAUSE (his ruling 14 Nov 2026, "Add a pause"; docs/plans/plan-pause.md). From the day it starts until he
// resumes: no session is due and none is missed, no workout reminder or cheerful nudge is sent, meals carry on. The
// plan's rows are not touched, so the plan waits; on resume the "coming back after a break" easing applies by itself
// (it reads only the last logged session).
//
// ONE PLACE TO ASK. The profile's `plan_paused_since` (a local date, null when not paused) is mirrored here by App, so
// the week strip, today's card, the tallies, the coach's missed-yesterday and the chat's unprompted messages all read
// the same answer without each being handed the profile.
// ---------------------------------------------------------------------------

import { shortDate } from './day-labels'
import { daysBetween } from './session-move'

/** A pause that has ended: `from` its first day, `to` the day he resumed (the first day the plan ran again). */
export interface PauseWindow { from: string; to: string }

const pausedSince = new Map<string, string | null>()
const pausedForDueDate = new Map<string, boolean>()
const pastPauses = new Map<string, PauseWindow[]>()

/** App mirrors the profile's past pauses here, so a day inside one still reads paused after he resumes. */
export function setPlanPauseWindows(profileId: string, windows: unknown): void {
  pastPauses.set(profileId, readPauseWindows(windows))
}
/** The past pauses App mirrored for this profile. */
export function planPauseWindows(profileId: string | null | undefined): PauseWindow[] {
  return profileId ? pastPauses.get(profileId) ?? [] : []
}
/** Whatever the column holds, as windows: anything not a pair of dates is dropped, never trusted. */
export function readPauseWindows(raw: unknown): PauseWindow[] {
  if (!Array.isArray(raw)) return []
  const date = /^\d{4}-\d{2}-\d{2}$/
  return raw.filter((w): w is PauseWindow => !!w && typeof w === 'object' && date.test(String((w as PauseWindow).from)) && date.test(String((w as PauseWindow).to)) && (w as PauseWindow).from < (w as PauseWindow).to)
}

/**
 * App mirrors the profile's answer here on load and on every change. `forDueDate` when the pause is her due date
 * arriving (health-conditions.ts dueDatePauseSince): the cards then say so, and resuming ends the pregnancy settings.
 */
export function setPlanPausedSince(profileId: string, since: string | null | undefined, forDueDate = false): void {
  pausedSince.set(profileId, since ?? null)
  pausedForDueDate.set(profileId, !!since && forDueDate)
}

/** Is the plan paused because her due date has arrived? */
export function pausedForDueDateOf(profileId: string | null | undefined): boolean {
  return profileId ? pausedForDueDate.get(profileId) ?? false : false
}

/** The local date the pause began, or null when the plan is running. */
export function planPausedSince(profileId: string | null | undefined): string | null {
  return profileId ? pausedSince.get(profileId) ?? null : null
}

/**
 * THE ONE PAUSE FUNCTION, reachable from any screen (15 Nov 2026: the sharp-pain step offers "Pause my plan", his
 * ruling "Add Pause"). App registers its handlePlanPause here, the same function Profile and the coach confirm through.
 */
let pauseHandler: { profileId: string; run: (pause: boolean) => Promise<string | null> } | null = null
export function setPlanPauseHandler(profileId: string, run: (pause: boolean) => Promise<string | null>): void {
  pauseHandler = { profileId, run }
}
/** A pause can be offered: the handler is there and the plan is running. */
export function canOfferPause(): boolean {
  return !!pauseHandler && !planPausedSince(pauseHandler.profileId)
}
/** Pause through App's handler. Null when done, else the sentence to show. */
export async function requestPlanPause(): Promise<string | null> {
  return pauseHandler ? pauseHandler.run(true) : PAUSE_WORDS.notLive
}

/** Is this date inside a pause that began on `since`? Every day from the start on, until he resumes. */
export function isPausedOn(date: string, since: string | null | undefined, past: readonly PauseWindow[] = []): boolean {
  return (!!since && date >= since) || past.some(w => date >= w.from && date < w.to)
}

/**
 * RESUMING CONTINUES FROM WHERE HE STOPPED (the lead's CSCS ruling, 11 Dec 2026). The plan's clock ran on while it was
 * paused: paused on day 1 and resumed on day 12, he landed in week 2 with the testing week never done. On resume the
 * plan's start moves on by the paused days, so the week he was in comes next.
 *
 * IN WHOLE WEEKS, ROUNDED UP. The plan's days are named by weekday, so a move that is not a whole number of weeks
 * would put two of one weekday into a plan week (the same Monday session twice) and none of another. Rounded up, no
 * session of the week he was in is lost; up to six days of it come round again, which after a break of three days or
 * more is the right way back (the first session back is still eased by the return-after-a-break rules, which read
 * his last logged session). A pause under three days moves nothing: the plan simply carries on.
 */
export const PAUSE_SHIFT_MIN_DAYS = 3
export function resumeShiftDays(since: string | null | undefined, resumeDate: string): number {
  if (!since) return 0
  const paused = daysBetween(since, resumeDate)
  if (!(paused >= PAUSE_SHIFT_MIN_DAYS)) return 0
  return Math.ceil(paused / 7) * 7
}
/** The plan's start moved on by `days`, at the same local time of day (so its weekday never changes). */
export function shiftPlanStart(createdAt: string, days: number): string {
  const d = new Date(createdAt)
  if (Number.isNaN(d.getTime()) || days === 0) return createdAt
  d.setDate(d.getDate() + days)
  return d.toISOString()
}

/** The app's words about a pause. */
export const PAUSE_WORDS = {
  pause: 'Pause my plan',
  resume: 'Resume my plan',
  // A day he would say ("Sun 15 Nov"), never the stored "2026-11-15" (15 Nov 2026, browser test).
  paused: (since: string) => `Plan paused since ${shortDate(since)}. Nothing is due and nothing counts as missed. Meals carry on.`,
  card: 'Plan paused',
  // "Eased in" only after a real break: the easing starts at 10 days away (15 Nov 2026, browser test: a few-minute
  // pause, no easing, while these words promised it).
  cardLine: 'Nothing is due while your plan is paused. If you\'re away 10 days or more, your first session back is eased in.',
  notLive: "Pausing isn't switched on yet.",
  done: 'Your plan is paused. Nothing is due and I won\'t send workout reminders until you resume. Meals carry on.',
  resumed: 'Welcome back. Your plan is running again. If you\'ve been away 10 days or more, your first session back is eased in.',
  shiftFailed: "Your plan didn't resume just now: its dates couldn't be moved on. Try again in a moment.",
  offerPause: 'Pause your plan from today? Nothing will be due or count as missed, and no workout reminders until you resume.',
  offerResume: 'Start your plan again from today? If you\'ve been away 10 days or more, your first session back is eased in.',
  unchanged: 'Your meals, history and settings stay as they are.',
  alreadyPaused: (since: string) => `Your plan is already paused, since ${shortDate(since)}.`,
  notPaused: "Your plan isn't paused, so there's nothing to resume.",
  // HER DUE DATE (his ruling 22 Nov 2026, "A"): congratulate, pause, restart after the 6-8 week postnatal check. The
  // due date is not the birth, so the words hold either way.
  dueDateCard: 'Your due date is here',
  dueDateLine: "Congratulations, or good luck if your baby's still on the way. Your training is paused. Start again once you've had your 6-8 week postnatal check with your GP.",
  dueDateResume: "I've had my check, start again",
  dueDateResumed: 'Welcome back. Your pregnancy settings are off now, and your first sessions back are eased in.',
}
