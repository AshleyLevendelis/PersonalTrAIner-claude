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

const pausedSince = new Map<string, string | null>()
const pausedForDueDate = new Map<string, boolean>()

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

const dueDateRest = new Map<string, string | null>()
/** App mirrors the date her plan is drawn as rest from (due-date-rest.ts restsFrom), arrived or still ahead. */
export function setDueDateRest(profileId: string, from: string | null): void { dueDateRest.set(profileId, from) }
/** Is this date on or after her due date, whether or not it has come? Nothing is planned on it, so nothing can be put on it. */
export function restsForDueDate(profileId: string | null | undefined, date: string): boolean {
  const from = profileId ? dueDateRest.get(profileId) : null
  return !!from && date >= from
}

/**
 * IS TODAY'S CARD THE PAUSE (28 Dec 2026)? Asked BEFORE rest, recovery or "moved": from her due date the day itself is drawn as rest, and
 * asked after them the card said "Recovery day" and her due date's words and its way back were gone. A day trained stays done.
 */
export function pausedCardOn(cell: { state?: string } | null | undefined, profileId: string | null | undefined, date: string): boolean {
  return cell?.state === 'paused' || (cell?.state === 'moved' && isPausedOn(date, planPausedSince(profileId)))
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
export function isPausedOn(date: string, since: string | null | undefined): boolean {
  return !!since && date >= since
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
  notLoaded: "Your plan hasn't loaded yet, so it can't resume just now. Try again in a moment.",
  // AFTER HER DUE DATE (the lead's ruling P, 11 Dec 2026): the postnatal restart, never the pregnancy-era plan back.
  restartTitle: 'Start your plan again from week 1?',
  restartDetail: 'A fresh plan with a testing week to find your weights again, built without the pregnancy settings. Everything you have already logged stays exactly as it is.',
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
  // A change asked for on a day past her due date, today or still ahead.
  dueDateRestDay: 'That day is on or after your due date, so it stays a rest day.',
  dueDateResumed: 'Welcome back. Your pregnancy settings are off now, and your first sessions back are eased in.',
}

/**
 * PAUSE OR RESUME, IN ORDER (App's handlePlanPause; the lead's #14, 12 Dec 2026). The pause is written first, then, on a
 * resume after her due date, the pregnancy settings come off; if they cannot, the pause is put back, so both stay as they
 * were and she is told it did not resume. Before the pause's migration nothing is written and nothing changes here
 * (`notLive`), except her due-date pause, which is read off the due date and so ends when the settings come off. A resume
 * waits for the plan to load (`notLoaded`). After her due date the postnatal restart is offered (the lead's ruling P),
 * never the pregnancy-era plan back.
 *
 * Returns what App does next: `said` to show (null when done), the profile patch to mirror, and whether to offer the
 * restart. Nothing is mirrored when `said` is set.
 */
export async function runPlanPause(opts: {
  pause: boolean
  /** Resuming after her due date: the pregnancy settings come off and the restart is offered. */
  endsPregnancy: boolean
  /** The plan is loaded (a resume refuses without it). */
  planLoaded: boolean
  /** The saved pause before this change, put back if the second write fails. */
  previousSince: string | null
  /** The date a pause begins (today). */
  today: string
  savePause: (since: string | null) => Promise<'saved' | 'not-yet'>
  takePregnancyOff: () => Promise<void>
}): Promise<{ said: string | null; patch?: { plan_paused_since?: string | null; pregnancyOff?: true }; restart?: true }> {
  const since = opts.pause ? opts.today : null
  if (!opts.pause && !opts.planLoaded) return { said: PAUSE_WORDS.notLoaded }
  const failed = opts.pause ? "Your plan didn't pause just now. Try again in a moment." : "Your plan didn't resume just now. Try again in a moment."
  let outcome: 'saved' | 'not-yet'
  try {
    outcome = await opts.savePause(since)
  } catch (err) {
    console.error('Saving the plan pause failed:', err)
    return { said: failed }
  }
  if (outcome === 'not-yet' && !opts.endsPregnancy) return { said: PAUSE_WORDS.notLive }
  if (!opts.endsPregnancy) return { said: null, patch: { plan_paused_since: since } }
  try {
    await opts.takePregnancyOff()
  } catch (err) {
    console.error('Taking the pregnancy settings off on resume failed:', err)
    if (outcome === 'saved') {
      try {
        const back = await opts.savePause(opts.previousSince)
        if (back !== 'saved') console.error('Putting the plan pause back after a failed resume did not save:', back)
      } catch (putBackErr) {
        // Her due date still pauses the plan (it is read off the profile), so what she sees stays paused either way.
        console.error('Putting the plan pause back after a failed resume failed:', putBackErr)
      }
    }
    return { said: failed }
  }
  return { said: null, patch: { pregnancyOff: true, ...(outcome === 'saved' ? { plan_paused_since: since } : {}) }, restart: true }
}
