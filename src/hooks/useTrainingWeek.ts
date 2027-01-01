// ---------------------------------------------------------------------------
// The week strip's data source (LAYOUT-DESIGN.md §1.3/§5.2). A sibling to
// useActiveSession, not a member of it — this is READ-ONLY orientation data
// for the whole Mon-Sun window, not live session identity. Deliberately NOT
// bound to subscribeSyncState (see useActiveSession's doc comment on the
// same hazard): a save shouldn't refetch a whole week just to redraw one
// glyph — the caller overlays today's cell from its own setsFor result
// instead (see WeekStrip).
// ---------------------------------------------------------------------------

import { countsAsSessionLog } from '@/lib/rounds-of'
import { isPausedOn, planPausedSince, restsForDueDate } from '@/lib/plan-pause'
import { isMovementPrepRow } from '@/lib/session-duration'
import { useCallback, useEffect, useRef, useState } from 'react'
import { getWeeklyDashboard, getSessionMovesInRangeChecked, type WeeklyDashboardDay } from '@/lib/daily-tracking'
import { subscribeSetLogView } from '@/lib/set-log-store'
import { subscribeCardioLogStore } from '@/lib/cardio-log-store'
import { weekWithLocalWork } from '@/lib/week-local-work'
import { readKeptWeek, keepWeek } from '@/lib/week-read-cache'
import { sessionForDate, type SessionMove } from '@/lib/session-move'
import { getAppNow, getLocalDateString } from '@/lib/dev-clock'
import { planDaysForDate } from '@/lib/plan-week'
import { swappedActivityLine } from '@/lib/cardio-lines'
import { swapStanding } from '@/lib/own-day'
import { isWalkName } from '@/lib/gp-hold'
import { notedAsHeld } from '@/lib/gp-hold-now'
import { subscribeOwnWorkouts } from '@/lib/own-workout'
import type { CardioLog, ExerciseSetLog, MesocycleWeek, WorkoutDay } from '@/lib/types'

export type DayGlyphState = 'done' | 'partial' | 'due' | 'missed' | 'rest' | 'recovery' | 'before_plan' | 'swapped' | 'rest_chosen' | 'moved' | 'paused'

export interface TrainingWeekDay {
  date: string
  dayName: string
  state: DayGlyphState
  /**
   * What they did INSTEAD, when `state` is 'swapped' — the activity name as
   * they gave it ("Muay Thai"), straight off workout_sessions.
   *
   * Carried here rather than re-read by each surface, because on 8 Sep 2026
   * exactly that split showed: the strip drew its swap glyph correctly while
   * TodayPanel, which read nothing, went on offering "Start workout" for a
   * session Ashley had already replaced. Two readers of one fact is how they
   * come to disagree; the state and the name now travel together.
   */
  swappedForActivity?: string | null
  /**
   * The same activity WITH what was logged for it — "Football · 60 min ·
   * Hard" — or just its name when no minutes were given. Null on a day that
   * was not swapped. Built here, from the week's own cardio rows, for the
   * reason `swappedForActivity` is carried here: the day card, the programme
   * view and both strips all say it, and four readers of one fact is how they
   * come to disagree (M14 — the strip drew ⇄ and nothing else said what for).
   */
  swappedLine?: string | null
  /**
   * A day swapped for an activity that was LOGGED that day (his ruling, 8 Nov 2026, "Count it as a session"): it
   * counts as a session done in the week's tally and the streak. A swap with nothing logged stays out of both.
   */
  swapLogged?: boolean
  /** Swapped for a workout of his own that he has begun and not finished: neither "nothing logged yet" nor done. */
  swapStarted?: boolean
  /** Set on the ORIGIN of a move — where this day's session went. */
  movedTo?: { date: string; dayName: string } | null
  /** Set on the TARGET of a move — where this day's session came from. */
  movedFrom?: { date: string; dayName: string } | null
  /** The person SAID this day's session did not happen — as opposed to the strip inferring it from an empty past day. */
  markedMissed?: boolean
  /** On or after her due date and not trained: rest, with nothing to edit (session-ref.ts editTarget). */
  dueDateRest?: boolean
  /** The person said they rested this day on purpose. Surfaced so a control can offer to unsay it. */
  deliberateRest?: boolean
  /**
   * The plan week this date falls in (1-based), when the caller gave the mesocycle to ask. A plan
   * begun on a Thursday changes week on a Thursday, so a Monday-to-Sunday strip holds two plan
   * weeks, and this is what lets a screen mark where the new one starts. Absent for a legacy
   * profile with no mesocycle, where there is only one week to speak of.
   */
  planWeek?: number
  /**
   * The session actually run on this date, moves taken into account. The one
   * answer every screen used to derive for itself with
   * `plan.find(d => d.day === dayName)` — right only for a day nothing has
   * happened to, and there are now four ways that can be false.
   */
  session?: WorkoutDay | null
  /** The working sets logged on this date (warm-ups out). The coach reads them to say "closed at 9 of 24" (runs 3-4, M36). */
  workingLogs?: ExerciseSetLog[]
  /** The cardio logged on this date: a planned round session ended early reads "4 of 5 rounds" from its note (dayShortOfPlan). */
  cardioLogs?: CardioLog[]
}

export interface TrainingWeekResult {
  days: TrainingWeekDay[]
  /** Every move touching this window, both ends — the raw fact behind the two fields on each day. */
  moves: SessionMove[]
  sessionsDone: number
  sessionsPlanned: number
  /** Training days still ahead this week: today's unfinished session and the ones after it. Missed days are not counted. */
  sessionsLeft: number
  loading: boolean
  /** Read from the server this time, nothing in flight: safe to act on (the chat's Start). Absent on a built week. */
  readOk?: boolean
  refresh: () => void
}

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function mondayOf(date: Date): Date {
  const d = new Date(date)
  const day = d.getDay()
  const diff = d.getDate() - day + (day === 0 ? -6 : 1)
  d.setDate(diff)
  return d
}

/**
 * Does this day count in "N of M sessions done"?
 *
 * 'before_plan' is excluded alongside rest/recovery: a day the plan never
 * covered is not a session you owe, so it must not inflate M. Exported and
 * named rather than inlined so the tally and its test can't drift.
 *
 * 'swapped' joins them, and the reasoning is worth stating because it changes
 * what this number measures. The tally counts sessions OF THE LIFTING PLAN. A
 * swapped day is one the trainee deliberately did not do, so counting it as
 * done would inflate lifting adherence, and counting it as missed is the
 * exact bug the state exists to fix. Dropping it mirrors 'before_plan'.
 *
 * The alternative — counting it as done, on the grounds that Muay Thai is
 * real training — is defensible, and it is one entry in this predicate if
 * Ashley prefers it. What the trainee actually did is not lost either way:
 * it goes to cardio_logs and the streak already reads that table.
 *
 * 'moved' joins them for a different reason, and the arithmetic is the point:
 * the session is still owed, so it must be counted exactly ONCE. It is
 * counted on the day it landed on — which classifyDay now treats as an
 * ordinary training day — so counting the origin as well would tell her she
 * owes two sessions where the plan asked for one.
 */
export function countsTowardWeekTally(state: DayGlyphState): boolean {
  return state !== 'rest' && state !== 'recovery' && state !== 'before_plan' && state !== 'swapped' && state !== 'rest_chosen' && state !== 'moved' && state !== 'paused'
}

/**
 * HIS RULING, 8 NOV 2026, "Count it as a session" (asked after QA round 2 found "Count it as today's workout" took the
 * streak from 2 to 1 and the week from "Session 2 of 4" to "0 of 3"): a day swapped for an activity that was LOGGED
 * counts in the week and counts as done. The day stays 'swapped' everywhere it is drawn (it was not the lifting
 * session); only the counts change. A swap with nothing logged is still left out, as the paragraph above says.
 */
export function dayCountsTowardWeek(d: Pick<TrainingWeekDay, 'state' | 'swapLogged'> & { movedTo?: TrainingWeekDay['movedTo'] }): boolean {
  // A MISSED DAY WHOSE SESSION WAS MOVED is one session, counted where it now runs (QA walk, 10 Nov 2026: "I missed
  // it" then "Move it to Thursday" read 0 of 5 on a 4-session week). The day still SAYS missed (his 10 Sep ruling:
  // a missed day stays missed); it is just not a second session in the count.
  if (d.state === 'missed' && d.movedTo) return false
  return countsTowardWeekTally(d.state) || (d.state === 'swapped' && !!d.swapLogged)
}
export function dayCountsAsDone(d: Pick<TrainingWeekDay, 'state' | 'swapLogged'>): boolean {
  return d.state === 'done' || (d.state === 'swapped' && !!d.swapLogged)
}

export function classifyDay(
  weekdayName: string,
  dateStr: string,
  todayStr: string,
  plan: WorkoutDay[],
  dashboardDay: WeeklyDashboardDay | undefined,
  planStartStr: string | undefined,
  /**
   * Moves touching this week — "I'll do Tuesday's session on Wednesday".
   * Defaulted to none so every existing caller and every existing week
   * classifies exactly as it did before.
   */
  moves: SessionMove[] = [],
  /** The day a plan pause began (his "Add a pause"), or null: from then on a planned day is 'paused', never due or missed. */
  pausedSince: string | null = null,
): DayGlyphState {
  // WHAT IS ACTUALLY RUN HERE, which is the plan's own row only for a day
  // nothing has happened to. On the RECEIVING end of a move this is the
  // session that travelled in, so a free Wednesday classifies as the training
  // day it has become; on the ORIGIN we keep the plan's own row, because the
  // day still HAS a session — it is just being run elsewhere, and the branch
  // below is what says so.
  const resolved = sessionForDate({ date: dateStr, plan, moves })
  const workout = resolved.movedTo ? plan.find(d => d.day === weekdayName) : resolved.day ?? undefined
  // A REST DAY THEY TRAINED ON COUNTS (user test 8 Oct 2026, finding 17): borrowing another day's
  // session onto a rest day and lifting stayed "rest day" on the strip and "0 of 4 done" on Home.
  // The rule below already says logged work outranks every date judgement; it now holds on a rest
  // day too. LIFTING only: an activity logged on a rest day is the rest-day card doing its job.
  // BEFORE THE PLAN BEGAN, a rest or recovery day is not one (QA, 14 Nov 2026: Tuesday read "active recovery" between
  // two days that read "before your plan started"). Logged work still outranks it, as it does below.
  const beforePlan = !!planStartStr && dateStr < planStartStr
  if (!workout) {
    if (dashboardDay && dashboardDay.workingLogs.length > 0) return dashboardDay.session?.is_completed ? 'done' : 'partial'
    // A PAUSED PLAN IS PAUSED ON ITS REST DAYS TOO (15 Nov 2026, browser test: paused on a Sunday rest day, Home and
    // Exercise never said so). Logged work above still wins.
    if (!beforePlan && isPausedOn(dateStr, pausedSince)) return 'paused'
    return beforePlan ? 'before_plan' : 'rest'
  }
  // A PRESCRIBED ACTIVITY IS A SESSION, not recovery (user test 8 Oct 2026, finding 19): the
  // starting-out plan's walk read "~" on the strip, done or not, so a skipped walk never showed as
  // missed and a logged one never showed as done. It is done once an activity is logged that day,
  // and otherwise falls through to the same date judgement a lifting day gets.
  if (workout.exercises.length === 0) {
    // AN EMPTY RECOVERY ROW SHE TRAINED ON IS A SESSION TOO (run 5, M46) — the
    // same rule as a day with no row at all, two lines up. It returned
    // 'recovery' before the logged work below was ever asked.
    if (!workout.plannedActivity && dashboardDay && dashboardDay.workingLogs.length > 0) return dashboardDay.session?.is_completed ? 'done' : 'partial'
    if (!workout.plannedActivity) return beforePlan ? 'before_plan' : isPausedOn(dateStr, pausedSince) ? 'paused' : 'recovery'
    // NOT a planned session ended with no round done (11 Dec 2026): that is extra cardio, and the session stays due.
    if ((dashboardDay?.cardioLogs ?? []).some(countsAsSessionLog)) return 'done'
  }

  // THE DAY IS HIS OWN WORKOUT'S FROM ITS FIRST SET (23 Dec 2026; own-day.ts says whose each set is). A hotel workout done
  // instead of the plan's session was forgotten the moment a set of it was ticked, and read "not finished" for good. The
  // plan's session still wins once HE FINISHED IT, and sets of it logged before he swapped stay counted as its own.

  // Logged work outranks every date judgement below. If they trained that
  // day it counts, even if it predates the plan — anything else would erase
  // real work to make a tidier calendar.
  //
  // WORK, not a flag. A session row can carry is_completed with nothing in
  // it — Start and Finish four seconds apart, a look at the screen (Ashley's
  // Thursday, 3 Sep 2026) — and until this check asked for the sets, that
  // read as a tick the trainee could not remove: a chosen rest day ranked
  // below it. Finish no longer completes an empty session, and the rows that
  // already exist stop counting here.
  // WORKING sets, not any row. This is the guard written FOR Ashley's Thursday
  // — a session marked complete with nothing in it — and a build-up row would
  // have satisfied it just as an empty completed session used to.
  // AND NOT THE MOVEMENT PREP (QA, 14 Nov 2026): two Clamshell sets and Finish read "Done ✓ · 0/17 sets" and counted
  // in the week. The prep row is a warm-up, as the set count already says (sessionSetCount); it is not the session.
  const prep = new Set(workout.exercises.filter(isMovementPrepRow).flatMap(e => [e.name, e.id].filter((x): x is string => !!x)))
  // NOR HIS OWN WORKOUT'S SETS: done as well as the plan's session, they neither start it nor finish it.
  const sessionLogs = (dashboardDay?.workingLogs ?? []).filter(l => !l.own && !prep.has(l.exercise_name) && !(l.exercise_id && prep.has(l.exercise_id)))
  const loggedWork = sessionLogs.length > 0 || (dashboardDay?.cardioLogs ?? []).some(countsAsSessionLog)
  if (dashboardDay?.session?.is_completed && loggedWork) return 'done'
  if (dashboardDay?.session?.swapped_for_activity && dashboardDay.workingLogs.some(l => l.own)) return 'swapped'
  if (sessionLogs.length > 0) return 'partial'

  // SAID missed, not merely looking missed. Ranked directly under logged work
  // — someone who marked Tuesday missed and then trained has earned the done
  // — and above every declared state below it, because a person who says "I
  // missed it" and then moves the work still missed the day (Ashley's ruling,
  // 10 Sep 2026: a missed day stays missed). Above the date judgement too, so
  // a day marked missed this evening reads missed tonight, not tomorrow.
  if (dashboardDay?.session?.marked_missed) return 'missed'

  // Deliberately swapped for something else, and said so at the time. Ranked
  // BELOW the logged-work checks above on purpose: someone who announced a
  // swap and then lifted anyway has earned the 'done', and the rule this file
  // already states — logged work outranks every date judgement — must keep
  // holding. Ranked above the date judgement because a swap is exactly the
  // thing that stops a day being 'missed'.
  // Moved to another day, and said so. Ranked with the swap and the chosen
  // rest below for the same two reasons: logged work still outranks it
  // (someone who said they would move it and then trained anyway has earned
  // the 'done'), and it must sit above the date judgement, because not being
  // called 'missed' is the entire point.
  //
  // A SEPARATE STATE from both. 'swapped' says work happened elsewhere and
  // 'rest_chosen' says none happened and that was the plan; this one says the
  // work is still owed, on a named day. Collapsing any two of them would lose
  // the only fact the trainee actually gave us.
  if (resolved.movedTo) return 'moved'

  if (dashboardDay?.session?.swapped_for_activity) return 'swapped'

  // Rested on purpose, and said so. Ranked here for the same two reasons the
  // swap above is: logged work still outranks it (someone who declared a rest
  // and then trained anyway has earned the 'done'), and it has to sit above
  // the date judgement, because not being called 'missed' is the entire point.
  //
  // A SEPARATE STATE from 'rest', not the same one. 'rest' means the plan
  // never asked for anything that day; this means it did and they chose not
  // to. Collapsing them would quietly rewrite the plan's history into one
  // where Monday was never a training day — which is the tidier calendar this
  // file already refuses to draw two checks above.
  if (dashboardDay?.session?.deliberate_rest) return 'rest_chosen'

  // Nothing was prescribed before the plan existed, so nothing was missed.
  // Without this, someone who finished onboarding on a Thursday opened the
  // app to Monday and Wednesday already marked missed — the reward for
  // signing up was being told they had failed twice. Ashley's call: those
  // days are not part of the plan and are not counted (see the tally above).
  if (planStartStr && dateStr < planStartStr) return 'before_plan'

  // PAUSED (his ruling 14 Nov 2026, "Add a pause"): nothing is due and nothing is missed. Logged work above still wins.
  if (isPausedOn(dateStr, pausedSince)) return 'paused'

  return dateStr < todayStr ? 'missed' : 'due'
}

/**
 * WAITING FOR A GP (gp-hold.ts): today, and any day ahead, he had swapped for a workout of his own shows the walk instead. That
 * workout cannot start, and Home led with its Start. Done already, it stays what he did. The row itself is not touched.
 */
function planSwapWhileHeld(day: WeeklyDashboardDay | undefined, profileId: string | undefined, today: string): WeeklyDashboardDay | undefined {
  const swappedFor = day?.session?.swapped_for_activity
  if (!day?.session || !swappedFor || day.date < today || isWalkName(swappedFor) || !notedAsHeld(profileId)) return day
  const standing = swapStanding({ profileId, date: day.date, today, swappedFor, workingLogs: day.workingLogs, cardioLogs: day.cardioLogs })
  return standing === 'done' ? day : { ...day, session: { ...day.session, swapped_for_activity: null } }
}

export interface BuildTrainingWeekInput {
  /** The Monday the window starts on. */
  monday: Date
  /** The session date: today, as the app counts it. */
  today: string
  /** The LIVE week's days, exactly as the caller derived them. */
  plan: WorkoutDay[]
  mesocycle?: MesocycleWeek[]
  planCreatedAt?: string
  dashboard: WeeklyDashboardDay[]
  moves: SessionMove[]
  loading: boolean
  /** The day a plan pause began, or null (planPausedSince). */
  pausedSince?: string | null
  /** Whose week it is: a day swapped for a workout of his own is done when that workout is (own-day.ts). */
  profileId?: string
}

/**
 * The seven days of the window, each classified against the plan week ITS OWN DATE falls in.
 *
 * `plan` stays the answer for every date in TODAY's plan week: it is what the rest of the screen
 * already shows, and what a dev week-override forces, so the strip can never disagree with the
 * card beside it. A date in another plan week uses that week's own days, which is the whole
 * point: a Monday-to-Sunday window of a plan begun on a Thursday holds two plan weeks, and the
 * days of the other one used to be shown with this week's sessions.
 *
 * Pure. Since run 7 (15 Oct 2026) Home's trainer note and the coach's week review read the SAME days the
 * strip draws, through readTrainingWeeks below, so "0 of 4 done" and "7th session this week" can no
 * longer come from two counts.
 */
export function buildTrainingWeekDays(input: BuildTrainingWeekInput): TrainingWeekDay[] {
  const { monday, today, plan, mesocycle, planCreatedAt, dashboard, moves, loading, pausedSince = null, profileId } = input
  const planStartStr = planCreatedAt ? getLocalDateString(new Date(planCreatedAt)) : undefined
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday)
    d.setDate(d.getDate() + i)
    const dateStr = getLocalDateString(d)
    const dayName = WEEKDAY_NAMES[d.getDay()]
    const { week: planWeek, days: dayPlan } = planDaysForDate(dateStr, today, plan, mesocycle, planCreatedAt)
    const dashboardDay = planSwapWhileHeld(dashboard.find(dd => dd.date === dateStr), profileId, today)
    // Loading rule (§1.3): an un-logged training day must render 'due', never
    // 'missed', until the range read resolves — loading must not read as
    // failure. classifyDay already defaults an unmatched date to due/missed
    // by the real-vs-today comparison; while loading, dashboard is simply
    // empty, so every training day naturally falls through to its
    // date-based branch — for a PAST date that would wrongly say 'missed'
    // before data arrives, so gate explicitly on `loading`.
    const state = loading
      ? classifyLoadingSafe(dayName, dayPlan, dateStr, planStartStr)
      : classifyDay(dayName, dateStr, today, dayPlan, dashboardDay, planStartStr, moves, pausedSince)
    // Both ends of a move, resolved ONCE here rather than by each of the three
    // screens that need them. TodayPanel already reads the swap fact from this
    // hook rather than re-reading the row, with a comment recording why; this
    // follows the same path for the same reason.
    const found = sessionForDate({ date: dateStr, plan: dayPlan, moves })
    // ONE MOVED ONTO A DAY PAST HER DUE DATE rests with the day (due-date-rest.ts draws the plan's own rows; a move is a fact about a date).
    const dueDateRest = restsForDueDate(profileId, dateStr) && (dashboardDay?.workingLogs ?? []).length === 0 && !(dashboardDay?.cardioLogs ?? []).some(countsAsSessionLog)
    const resolved = dueDateRest && found.movedFrom && found.day ? { ...found, day: { day: found.day.day, focus: 'Rest day', exercises: [], drawn_rest: true as const } } : found
    const swap = state === 'swapped' ? swapStanding({
      profileId, date: dateStr, today, swappedFor: dashboardDay?.session?.swapped_for_activity,
      workingLogs: dashboardDay?.workingLogs ?? [], cardioLogs: dashboardDay?.cardioLogs ?? [],
    }) : null
    return {
      date: dateStr,
      dayName,
      state,
      swappedForActivity: dashboardDay?.session?.swapped_for_activity ?? null,
      swappedLine: swappedActivityLine(dashboardDay?.session?.swapped_for_activity, dashboardDay?.cardioLogs ?? []),
      swapLogged: swap === 'done',
      ...(swap === 'started' ? { swapStarted: true } : {}),
      markedMissed: !!dashboardDay?.session?.marked_missed,
      deliberateRest: !!dashboardDay?.session?.deliberate_rest,
      ...(dueDateRest ? { dueDateRest: true } : {}),
      movedTo: resolved.movedTo,
      movedFrom: resolved.movedFrom,
      // NOTHING WAS PRESCRIBED BEFORE THE PLAN BEGAN (his live test, 14 Nov 2026: set up on a Saturday, the week
      // view drew Mon 9, Wed 11 and Fri 13 as sessions, borrowed from week 1 by the date lookup's clamp). The tally
      // already left them out; now no screen is handed a session to draw for them.
      session: state === 'before_plan' ? undefined : resolved.day,
      workingLogs: dashboardDay?.workingLogs ?? [],
      cardioLogs: dashboardDay?.cardioLogs ?? [],
      ...(planWeek !== undefined ? { planWeek } : {}),
    }
  })
}

/**
 * `plan` should be the LIVE week's WorkoutDay[] (mesocycle week matching
 * liveWeek, or the flat base plan for a legacy/no-mesocycle profile) — this
 * hook only fetches log/session data, never plan data, matching the
 * ownership split in LAYOUT-DESIGN.md §5.5 (plan stays App-owned).
 */
export function useTrainingWeek(
  profileId: string | undefined,
  sessionDate: string,
  plan: WorkoutDay[],
  /**
   * When this plan came into existence (ISO instant — App.tsx's
   * `mesocycleCreatedAt ?? profile.created_at`). Converted to a LOCAL date
   * below: every other date in this hook is a getLocalDateString value, and
   * comparing those against a UTC instant would misjudge the plan's own
   * first day either side of midnight.
   */
  planCreatedAt?: string,
  /**
   * Bumped by the caller when something OUTSIDE this hook has changed a day
   * — today: App's logsVersion, which the chat's rest-day/session writes
   * increment through onLogsUpdated.
   *
   * Without it the strip was write-blind. `refresh` keys on profile and date
   * only, so a rest day marked from the chat landed in workout_sessions and
   * the strip kept its stale glyph until a remount. Ashley reported exactly
   * that on 3 Sep 2026: "I marked a day as rest but nothing was changed."
   * The write HAD happened; the strip simply never re-read it. Same idiom
   * ActiveSessionProvider already uses for the same reason.
   */
  refreshToken?: number,
  /**
   * The whole mesocycle, so each day of the window is looked up in the plan week ITS DATE falls
   * in rather than in the one week `plan` holds. Optional: without it (or without a plan start)
   * every day uses `plan`, which is what every caller did before 6 Oct 2026.
   */
  mesocycle?: MesocycleWeek[],
  /**
   * THE FIRST DAY OF THE WINDOW, when it is not the Monday (his ruling 15 Nov 2026, "Next 7 days from today but arrow
   * and swipe to see previous and next days"): the Exercise strip runs from today, or from wherever he has paged to.
   * Its tally then counts THAT window, so a screen showing a "this week" count reads it from a Monday call, never
   * from this one (his 15 Oct ruling, every "this week" count is Monday to Sunday).
   */
  windowStart?: string,
): TrainingWeekResult {
  const [dashboard, setDashboard] = useState<WeeklyDashboardDay[]>([])
  // THE WINDOW THE DASHBOARD ABOVE IS FOR, once something is known about it: the server's answer, or the copy kept
  // on the phone from the last one (week-read-cache.ts, device test 29 Nov 2026, B8). Days are classified from it
  // even while a read is in flight, so a cold start or no signal is never "0 of 5 done".
  const [knownFor, setKnownFor] = useState<string | null>(null)
  // The same, readable inside refresh without re-making it: the kept copy is drawn on a COLD start only, never over a
  // window the screen already holds (the lead's review: it stepped the week back after his own write). Keyed by the
  // person too, so another profile's week is never classified as known.
  const knownRef = useRef<string | null>(null)
  // A SECOND READ, deliberately: a move's two ends need not sit in the same
  // Monday-to-Sunday window (see getSessionMovesInRange). Held separately so
  // the day loop below can ask one resolver about both ends at once.
  const [moves, setMoves] = useState<SessionMove[]>([])
  const [loading, setLoading] = useState(false)
  // THE WINDOW THE SERVER LAST ANSWERED FOR (the lead's second review, 5 Dec 2026): a kept copy or an older answer is
  // fine to draw a strip from, not to act on. The chat's Start acts only on a week read this time.
  const [readFor, setReadFor] = useState<string | null>(null)

  // FINISHED OR STARTED IS A FACT ABOUT THE WORKOUT, not a new set: the days are read again off the rows in hand.
  const [, setOwnAt] = useState(0)
  useEffect(() => subscribeOwnWorkouts(() => setOwnAt(n => n + 1)), [])

  const refresh = useCallback(() => {
    if (!profileId || !sessionDate) return
    const monday = windowStart ? new Date(windowStart + 'T12:00:00') : mondayOf(new Date(sessionDate + 'T12:00:00'))
    const sunday = new Date(monday)
    sunday.setDate(sunday.getDate() + 6)
    setLoading(true)
    const from = getLocalDateString(monday)
    const to = getLocalDateString(sunday)
    const kept = readKeptWeek(profileId, from, to)
    const key = `${profileId}|${from}|${to}`
    if (kept && knownRef.current !== key) { setDashboard(weekWithLocalWork(profileId, kept, from, to, false)); knownRef.current = key; setKnownFor(key) }
    Promise.all([
      getWeeklyDashboard(profileId, from, to),
      // Never rejects, so one failing read cannot blank the whole strip; it SAYS whether it failed (below).
      getSessionMovesInRangeChecked(profileId, from, to).catch(err => {
        console.error('useTrainingWeek: reading session moves failed', err)
        return { moves: [] as SessionMove[], failed: true }
      }),
    ])
      // WITH THIS PHONE'S OWN WORK ON TOP (week-local-work.ts): sets still waiting to send and a session finished
      // offline are part of the week the moment they are logged. A read that FAILS no longer leaves the week as it
      // was before the workout: the phone's own copy is laid over what the screen held.
      // MOVES THAT COULD NOT BE READ ARE NOT "NO MOVES" (22 Dec 2026): the moves in hand stand and the week does not count
      // as read, or a session moved and trained reads as missed on the day it left.
      .then(([week, wk]) => {
        setDashboard(weekWithLocalWork(profileId, week, from, to, true))
        if (!wk.failed) { keepWeek(profileId, from, to, week); setMoves(wk.moves); knownRef.current = key; setKnownFor(key); setReadFor(key) }
        else setReadFor(null)
      })
      // A failed read keeps what the screen holds: the kept copy drawn above, else the last answer.
      .catch(err => { console.error(err); setReadFor(null); setDashboard(prev => weekWithLocalWork(profileId, prev, from, to, false)) })
      .finally(() => setLoading(false))
    // refreshToken is intentionally a dependency and intentionally unused
    // in the body — it exists to force this callback (and the effect below
    // that runs it) to re-fire when a day changed underneath us.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, sessionDate, refreshToken, windowStart])

  useEffect(() => {
    refresh()
  }, [refresh])

  // A SAVED SET RE-READS THE WEEK (1 Nov 2026, whole-app test #7). The week was read on open and on a finish, so a
  // screen that stays mounted while she trains (the chat, Exercise's own "This week") said "0 of 20 sets" while the
  // grid said 3. The set store says when the day's sets may have changed: once when a set is saved on the phone, and
  // again when it reaches the server, which is the read that sees it. Debounced, so a burst of ticks is one read.
  useEffect(() => {
    if (!profileId) return
    let timer: ReturnType<typeof setTimeout> | null = null
    const again = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => { timer = null; refresh() }, 400)
    }
    const off = subscribeSetLogView(again)
    // AND A SAVED CARDIO LOG (23 Nov 2026): a walk or a planned interval session logged from its card left the strip
    // saying "due" until he left the tab and came back. A day whose session is an activity is done by its cardio log.
    const offCardio = subscribeCardioLogStore(again)
    return () => { off(); offCardio(); if (timer) clearTimeout(timer) }
  }, [profileId, refresh])

  const monday = windowStart ? new Date(windowStart + 'T12:00:00')
    : sessionDate ? mondayOf(new Date(sessionDate + 'T12:00:00')) : new Date(getAppNow(profileId))
  const windowKey = `${profileId}|${getLocalDateString(monday)}|${getLocalDateString(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6, 12))}`
  const built = buildTrainingWeekDays({ monday, today: sessionDate, plan, mesocycle, planCreatedAt, dashboard, moves, loading: loading && knownFor !== windowKey, pausedSince: planPausedSince(profileId), profileId })

  // The read failed and nothing is known about this week yet: no day of it is called missed.
  const days = !loading && knownFor !== windowKey ? unreadWeek(built) : built

  const { sessionsDone, sessionsPlanned, sessionsLeft } = tallyWeek(days, sessionDate)
  /** True when this week was read from the server this time and nothing is in flight: safe to act on. */
  const readOk = !loading && readFor === windowKey
  return { days, sessionsDone, sessionsPlanned, sessionsLeft, loading, refresh, moves, readOk }
}

/**
 * A WEEK NOTHING IS KNOWN ABOUT (its read failed, and this phone keeps no copy): a day with nothing on it is 'due', as
 * it is while loading, never 'missed' (22 Dec 2026). A failed read had drawn every past day missed, and the coach said
 * "yesterday's session didn't happen" off it. What the phone itself holds (its own unsent sets) stands.
 */
export function unreadWeek(days: TrainingWeekDay[]): TrainingWeekDay[] {
  return days.map(d => (d.state === 'missed' && !d.markedMissed ? { ...d, state: 'due' as const } : d))
}

/** The week's "N of M done · K to go", from its days. One function, so no screen counts a second way. */
export function tallyWeek(days: TrainingWeekDay[], today: string): { sessionsDone: number; sessionsPlanned: number; sessionsLeft: number } {
  const trainingDays = days.filter(dayCountsTowardWeek)
  return {
    sessionsPlanned: trainingDays.length,
    sessionsDone: trainingDays.filter(dayCountsAsDone).length,
    // STILL AHEAD, not "planned minus done" (user test 8 Oct 2026, finding 18: "0 of 4 done · 4 to
    // go" on a Thursday with Monday and Wednesday already missed). A missed day is not to go; it is
    // gone. What is left is today's unfinished session and the days after it.
    sessionsLeft: trainingDays.filter(d => d.state === 'due' || (d.state === 'partial' && d.date === today)).length,
  }
}

/** NOT READ IS NOT "NO MOVES" (22 Dec 2026): a moved session would count as missed. Both readers' callers catch and say nothing. */
async function movesOrThrow(profileId: string, from: string, to: string): Promise<SessionMove[]> {
  const read = await getSessionMovesInRangeChecked(profileId, from, to)
  if (read.failed) throw new Error('moves not read')
  return read.moves
}

/**
 * THIS WEEK AND LAST WEEK, MONDAY TO SUNDAY, AS THE STRIP DRAWS THEM — her ruling, 15 Oct 2026 (run 7,
 * M54), from three options: every count of "this week" runs Monday to Sunday, the strip's own week. The
 * plan's "Week N of M" header and its blocks still turn on the day she began: that is where she is in the
 * plan, not a count. Read for Home's trainer note (H31) and the coach's week review (M50) so neither can
 * call a week anything the strip does not. One read covers both weeks.
 */
export async function readTrainingWeeks(
  profileId: string,
  today: string,
  plan: WorkoutDay[],
  mesocycle: MesocycleWeek[] | undefined,
  planCreatedAt: string | undefined,
  /** Moves the caller already holds (the screen's own week hook read them): never lost to a read that lags. */
  knownMoves: SessionMove[] = [],
): Promise<{ thisWeek: TrainingWeekDay[]; lastWeek: TrainingWeekDay[] }> {
  const monday = mondayOf(new Date(today + 'T12:00:00'))
  const lastMonday = new Date(monday)
  lastMonday.setDate(lastMonday.getDate() - 7)
  const sunday = new Date(monday)
  sunday.setDate(sunday.getDate() + 6)
  const from = getLocalDateString(lastMonday)
  const to = getLocalDateString(sunday)
  const [dashboard, readMoves] = await Promise.all([
    getWeeklyDashboard(profileId, from, to).then(week => weekWithLocalWork(profileId, week, from, to, true)),
    movesOrThrow(profileId, from, to),
  ])
  const moves = [...readMoves, ...knownMoves.filter(m => !readMoves.some(r => r.fromDate === m.fromDate))]
  const build = (m: Date) => buildTrainingWeekDays({ monday: m, today, plan, mesocycle, planCreatedAt, dashboard, moves, loading: false, pausedSince: planPausedSince(profileId), profileId })
  return { thisWeek: build(monday), lastWeek: build(lastMonday) }
}

/**
 * THE LAST N WEEKS, MONDAY TO SUNDAY, AS THE STRIP DRAWS EACH ONE — his strategy of 13 Nov 2026 (slice 2, "weekly
 * consistency in place of the streak", docs/plans/coach-rhythm.md). The same builder as readTrainingWeeks, over a longer
 * window in ONE read, newest first: [this week, last week, ...]. Every week is classified against its own plan week.
 */
export async function readTrainingWeeksBack(
  profileId: string,
  today: string,
  plan: WorkoutDay[],
  mesocycle: MesocycleWeek[] | undefined,
  planCreatedAt: string | undefined,
  count: number,
  knownMoves: SessionMove[] = [],
): Promise<TrainingWeekDay[][]> {
  const monday = mondayOf(new Date(today + 'T12:00:00'))
  const mondays = Array.from({ length: Math.max(1, count) }, (_, i) => { const m = new Date(monday); m.setDate(m.getDate() - 7 * i); return m })
  const sunday = new Date(monday)
  sunday.setDate(sunday.getDate() + 6)
  const from = getLocalDateString(mondays[mondays.length - 1])
  const to = getLocalDateString(sunday)
  const [dashboard, readMoves] = await Promise.all([
    getWeeklyDashboard(profileId, from, to).then(week => weekWithLocalWork(profileId, week, from, to, true)),
    movesOrThrow(profileId, from, to),
  ])
  const moves = [...readMoves, ...knownMoves.filter(m => !readMoves.some(r => r.fromDate === m.fromDate))]
  return mondays.map(m => buildTrainingWeekDays({ monday: m, today, plan, mesocycle, planCreatedAt, dashboard, moves, loading: false, pausedSince: planPausedSince(profileId), profileId }))
}

function classifyLoadingSafe(
  weekdayName: string,
  plan: WorkoutDay[],
  dateStr: string,
  planStartStr: string | undefined,
): DayGlyphState {
  const workout = plan.find(d => d.day === weekdayName)
  if (!workout) return 'rest'
  if (workout.exercises.length === 0 && !workout.plannedActivity) return 'recovery'
  // Same guard as classifyDay: a pre-plan day must not flash as 'due'
  // (an outstanding session) while the range read resolves.
  if (planStartStr && dateStr < planStartStr) return 'before_plan'
  return 'due'
}
