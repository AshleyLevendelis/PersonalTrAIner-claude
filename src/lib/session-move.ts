// ---------------------------------------------------------------------------
// "I'LL DO IT TOMORROW."
//
// The one answer the app had no way to hear. Saying it recorded nothing, so
// the day showed as MISSED the next morning and counted against the week
// (measured 8 Sep 2026 — see docs/plans/ill-do-it-tomorrow.md), while the two
// tools that WOULD have cleared the mark, propose_rest_day and
// swap_session_for_activity, both record that the session is not happening.
//
// ASHLEY'S RULING, 8 Sep 2026. Offered three shapes — land it on the next
// free day; put it on tomorrow regardless and let that day hold two sessions;
// or don't move it and merely stop the black mark — she chose the first:
// "put it on the next free day, and say so". So a day never ends up holding
// two sessions, and when the day she names is busy the coach names the one
// that is free instead of guessing.
//
// PURE. No dates read here, no I/O, no plan fetched: every "which week is
// that" answer comes in from the caller, so the rules are the same ones a
// gate can run and no surface can quietly grow its own version.
// ---------------------------------------------------------------------------
import type { WorkoutDay } from './types'
import { dayHasSession } from './day-verbs'
import { isHeldRecord, shownOnDate } from './gp-held-day'
import { GP_FIRST_MESSAGE } from './gp-hold'

const DAY_MS = 86_400_000
export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** YYYY-MM-DD → its weekday name, read at midday so no timezone can shift it. */
export function dayNameOf(date: string): string {
  return WEEKDAY_NAMES[new Date(`${date}T12:00:00`).getDay()]
}

/** YYYY-MM-DD plus n days, as YYYY-MM-DD. */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00`)
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Whole days from `a` to `b`, positive when b is later. */
export function daysBetween(a: string, b: string): number {
  return Math.round((new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / DAY_MS)
}

/**
 * A move, as the database holds it: one column on the ORIGIN row. The target
 * end is derived everywhere rather than stored, so the two ends cannot drift.
 */
export interface SessionMove {
  /** The date the session was prescribed for. */
  fromDate: string
  /** The date it is being run instead. */
  toDate: string
}

export type MoveTarget =
  | {
      ok: true
      date: string
      dayName: string
      /** True when this is the day they actually named; false when their day was busy and this is the next free one. */
      asWanted: boolean
      /** Set when asWanted is false — the day they asked for, so the coach can say why it moved on. */
      requestedDayName?: string
      /**
       * WHY the day they named was not used (his live test, 14 Nov 2026: "Sunday already has a session" was said of an
       * empty Sunday that lay before the session's own day). 'busy': it holds a session. 'gone': it has already passed.
       * 'other_week': it is in a different training week.
       */
      requestedWhyNot?: 'busy' | 'gone' | 'other_week' | 'moved_in'
      /**
       * Set only when the session being moved ARRIVED here by an earlier move.
       * The write must update THAT record — origin → the new day — rather than
       * chain a second move off the day it happens to be sitting on, or the
       * app can no longer say which day the session belongs to.
       */
      remapFrom?: string
    }
  | {
      ok: false
      /**
       * The day already holds a session that was MOVED here. Not a refusal —
       * a question. Ashley's ruling, 9 Sep 2026: offer both moving it on and
       * dropping it, and let her pick.
       */
      reason: 'moved_in'
      message: string
      /** The move that put the session here, so moving it on UPDATES this rather than stacking a second one. */
      arrivedBy: SessionMove
      /** The day it came from — what the session is actually called. */
      originDayName: string
      /** Where it would go if she moves it on, or null when the week has no free day left. */
      nextFree: { date: string; dayName: string } | null
    }
  | {
      ok: false
      /**
       * THE DAY NAMED IS THE ORIGIN of a move — its session lives elsewhere
       * now. Not a refusal since 11 Sep 2026: a question, like 'moved_in'.
       *
       * Ashley, from the live app: she moved Tuesday's Push & Press to
       * Wednesday, then on Friday asked to do it today and to move it to
       * Friday, and got "Tuesday's session is already moved to Wednesday."
       * twice, with nothing to tap. The only wording that worked was naming
       * WEDNESDAY — the day it had travelled to — which she had no way to
       * know. Asked with three options (move it straight away / say where it
       * is and then offer / keep refusing), she chose the middle: *"you
       * always know where the session actually is before deciding."*
       *
       * So this outcome names the session's current home and offers a day,
       * and the chips the client builds from it name that CURRENT home — a
       * chip that named the origin again would come straight back here, which
       * is the loop the 9 Sep ruling exists to prevent.
       */
      reason: 'already_moved'
      message: string
      /** Where the session actually lives now. */
      movedTo: { date: string; dayName: string }
      /** The day being offered — the one they named when it is free, else the next free one. Null when the week has none left. */
      nextFree: { date: string; dayName: string } | null
      /** Set only when they named a day that was NOT free, so the offer can say why it names another. */
      requestedDayName?: string
    }
  | { ok: false; reason: 'no_session' | 'no_free_day' | 'waiting_for_gp'; message: string }

export interface MoveTargetInput {
  /** The day whose session is moving. */
  fromDate: string
  /** The day they named, already resolved to a date by the caller. Null means "as soon as possible". */
  requestedDate?: string | null
  /** Today, from the app clock — a session cannot be moved into the past. */
  todayDate: string
  /** The LIVE week's plan, as the weekday pattern it is. */
  plan: WorkoutDay[]
  /**
   * Which mesocycle week a date belongs to. Injected rather than computed:
   * the plan repeats weekly, so a move into next week would put the same
   * session on the calendar twice at two different prescribed loads — and
   * only the caller knows where the plan's own week boundaries fall.
   */
  weekOf: (date: string) => number
  /** Moves already recorded, so two sessions cannot land on one day. */
  existing?: SessionMove[]
}

// hasSessionOn USED TO LIVE HERE and is deliberately gone. It answered "does
// the plan prescribe lifting on this weekday" — true only for a day nothing has
// happened to — and resolveMoveTarget asking it is the whole of the 9 Sep 2026
// stuck-session bug. Everything now asks sessionForDate. Nothing exported from
// this file should tempt a caller back into the plan's raw row.

/**
 * Where this session may go.
 *
 * Scans forward from the day they named (or from tomorrow) to the end of the
 * origin's own mesocycle week, and returns the first date that is free — no
 * session of its own, and nothing already moved onto it. Never returns a date
 * in the past, and never the origin itself.
 */
export function resolveMoveTarget(input: MoveTargetInput, depth = 0): MoveTarget {
  const { fromDate, requestedDate, todayDate, plan, weekOf, existing = [] } = input

  const fromDayName = dayNameOf(fromDate)

  // ASK WHAT ACTUALLY RUNS HERE, not what the plan prescribes for this
  // weekday. This function used to call hasSessionOn(plan, fromDayName) — the
  // exact naive lookup sessionForDate (below) was written to replace, and the
  // one place that never adopted it.
  //
  // Ashley, 9 Sep 2026, from the live app: she moved Tuesday's Push & Press to
  // Wednesday, then on Wednesday said "I missed todays session" and got "There's
  // no session on Wednesday to move — that day is already clear." Three times.
  // The plan does say Wednesday is clear; the session that travelled there is
  // invisible to the plan's own row. So a moved session could never be moved
  // again, and she could not say she had missed it.
  const resolved = sessionForDate({ date: fromDate, plan, moves: existing })

  // WAITING FOR A GP: a training session gone by moves nowhere. One place, so "Do it today", the day menu, the coach's card and an
  // old offer applied late all refuse it.
  if (isHeldRecord(resolved.day)) return { ok: false, reason: 'waiting_for_gp', message: GP_FIRST_MESSAGE[1] }

  if (resolved.movedTo) {
    const home = resolved.movedTo
    // WHERE IT WOULD GO, asked of the day it actually sits on. That day is a
    // move's TARGET and never its origin, so this recurses exactly once; the
    // depth guard is for a corrupt pair (A->B and B->C) that should not exist
    // but must not spin if it ever does.
    const onward: MoveTarget = depth > 0
      ? { ok: false, reason: 'no_free_day', message: '' }
      : resolveMoveTarget({ ...input, fromDate: home.date }, depth + 1)
    const offered = onward.ok
      ? { date: onward.date, dayName: onward.dayName }
      : onward.reason === 'moved_in' ? onward.nextFree : null
    const wanted = requestedDate ? dayNameOf(requestedDate) : undefined
    // Named only when they asked for a day they cannot have — saying "Friday
    // already has a session" when they never mentioned Friday is noise.
    const blocked = wanted && offered && wanted !== offered.dayName ? wanted : undefined
    const where = `${fromDayName}'s session is on ${home.dayName} now.`
    return {
      ok: false,
      reason: 'already_moved',
      movedTo: home,
      nextFree: offered,
      ...(blocked ? { requestedDayName: blocked } : {}),
      message: offered
        ? blocked
          ? `${where} ${blocked} already has a session on it — want it on ${offered.dayName} instead, or shall we take ${home.dayName} off?`
          : `${where} Want it on ${offered.dayName} instead, or shall we take ${home.dayName} off?`
        : `${where} There's no free day left in this training week — shall we take ${home.dayName} off?`,
    }
  }

  if (!dayHasSession(resolved.day)) {
    return {
      ok: false,
      reason: 'no_session',
      message: `There's no session on ${fromDayName} to move — that day is already clear.`,
    }
  }

  const originWeek = weekOf(fromDate)
  // A day is free when nothing runs on it once moves are counted, and nothing
  // has been moved onto it already. The first half asks sessionForDate rather
  // than the plan for the same reason the origin check above does; the second
  // is what stops two moved sessions stacking on the one genuinely empty day.
  const isFree = (date: string) => {
    const r = sessionForDate({ date, plan, moves: existing })
    // `day` is the plan's ROW, which exists for a rest day too and carries no
    // exercises — the same distinction hasSessionOn made and the first version
    // of this rewrite dropped, which made every rest day look occupied and
    // refused an ordinary move outright. Caught by the probe, not by reading.
    return !dayHasSession(r.day)
      && !existing.some(m => m.toDate === date)
      && date !== fromDate
  }

  // THE EARLIEST DAY IT COULD RUN: the day after the session was prescribed,
  // or today if that day has already gone. Yesterday's session CAN be run
  // today — that is the opener's own "I'll do it today" chip — but only under
  // the same rule as any other day: today must be free.
  const dayAfterOrigin = addDays(fromDate, 1)
  const earliest = daysBetween(todayDate, dayAfterOrigin) >= 0 ? dayAfterOrigin : todayDate
  // A day they named that has already gone is not worth refusing over — scan
  // from the earliest legal day and let the caller say which day it landed on.
  const start = requestedDate && daysBetween(earliest, requestedDate) >= 0 ? requestedDate : earliest

  /** First free day from `from`, staying inside the origin's own week. */
  const firstFreeFrom = (from: string): string | null => {
    for (let d = from; daysBetween(from, d) <= 7; d = addDays(d, 1)) {
      if (weekOf(d) !== originWeek) break
      if (isFree(d)) return d
    }
    return null
  }

  // ALREADY MOVED ONCE, AND MISSED AGAIN — a question, not a refusal.
  // Ashley's ruling, 9 Sep 2026, asked as "should a twice-missed session move
  // again, or should the app offer to drop it": ask, and let her choose. The
  // move that brought it here rides along so moving it on can UPDATE that
  // record rather than stack a second one — two moves would leave the app
  // unable to say which day the session actually belongs to.
  //
  // NAMING A DAY IS THE ANSWER. The question below is only asked when she has
  // not said where it should go ("I missed today's session"). Once she says
  // "Friday" — by tapping the offer or typing it — that IS her choice, and
  // asking again would be the loop this whole fix exists to remove.
  if (resolved.movedFrom && !requestedDate) {
    const nextFreeDate = firstFreeFrom(daysBetween(todayDate, addDays(fromDate, 1)) >= 0 ? addDays(fromDate, 1) : todayDate)
    // "today" when it is today, which it usually is — she is standing in the
    // day. Naming the weekday to someone looking at that weekday reads like
    // the app talking about someone else's week.
    const sittingOn = fromDate === todayDate ? 'today' : fromDayName
    return {
      ok: false,
      reason: 'moved_in',
      originDayName: resolved.movedFrom.dayName,
      arrivedBy: { fromDate: resolved.movedFrom.date, toDate: fromDate },
      nextFree: nextFreeDate ? { date: nextFreeDate, dayName: dayNameOf(nextFreeDate) } : null,
      // DROPPING IS TAKING THE DAY OFF, and the sentence says so rather than
      // leaving "drop it" to mean whatever she reads into it. It is also what
      // the chips beside it do — ChatAssistant builds them from this outcome —
      // so the question and the two answers describe the same two things.
      message: nextFreeDate
        ? `That's ${resolved.movedFrom.dayName}'s ${resolved.day.focus} — you already moved it once. Want it on ${dayNameOf(nextFreeDate)} instead, or shall we drop it and take ${sittingOn} off?`
        : `That's ${resolved.movedFrom.dayName}'s ${resolved.day.focus} — you already moved it once, and there's no free day left in this training week. Shall we drop it and take ${sittingOn} off?`,
    }
  }

  const requestedDayName = requestedDate ? dayNameOf(requestedDate) : undefined
  // EARLIER, WHEN ASKED (his live test, 14 Nov 2026): "move it to tomorrow" on the day before a plan's first session
  // was refused as "Sunday already has a session" because a move only ever looked LATER than the session's own day.
  // A free day from today on, inside the same training week, is as good a day to bring a session forward to as to
  // push it back to (the same rule as a later move; mine, CSCS: a session pulled one or two days forward still has
  // its own recovery either side, and nothing about the week's count changes).
  if (requestedDate && daysBetween(requestedDate, fromDate) > 0 && daysBetween(todayDate, requestedDate) >= 0
    && weekOf(requestedDate) === originWeek && isFree(requestedDate)) {
    return { ok: true, date: requestedDate, dayName: dayNameOf(requestedDate), asWanted: true }
  }
  const requestedWhyNot: 'busy' | 'gone' | 'other_week' | 'moved_in' | undefined = !requestedDate ? undefined
    : daysBetween(todayDate, requestedDate) < 0 ? 'gone'
    : weekOf(requestedDate) !== originWeek ? 'other_week'
    // A DAY THAT ONLY HOLDS ANOTHER DAY'S MOVED SESSION is said so, never "already has a session" (QA, 14 Nov 2026:
    // Sunday read rest everywhere else).
    : existing.some(m => m.toDate === requestedDate) ? 'moved_in'
    : 'busy'
  // WHERE THE TRAINING WEEK ENDS, so a refusal can say so. The loop stops at the edge of the session's own
  // plan week (the plan repeats weekly, so a day past it already holds its own copy of every session); when
  // that edge is what stopped it, "every day left already has a session" is not the reason.
  let consideredAny = false
  let nextWeekStarts: string | null = null
  // FROM THE DAY THEY NAMED, THEN FROM THE EARLIEST LEGAL DAY (QA, 14 Nov 2026): "move Thursday to Monday" refused with
  // "no free day left" while Saturday and Sunday sat free, because the scan began at Monday, already past the week's
  // end. A day before the one they named is as good a next-free day as one after it.
  const scanStarts = start === earliest ? [start] : [start, earliest]
  for (const from of scanStarts) for (let d = from; daysBetween(from, d) <= 7; d = addDays(d, 1)) {
    if (weekOf(d) !== originWeek) { nextWeekStarts = nextWeekStarts ?? d; break }
    consideredAny = true
    if (!isFree(d)) continue
    const asWanted = !!requestedDate && d === requestedDate
    return {
      ok: true,
      date: d,
      dayName: dayNameOf(d),
      asWanted,
      ...(asWanted ? {} : { requestedDayName, ...(requestedWhyNot ? { requestedWhyNot } : {}) }),
      ...(resolved.movedFrom ? { remapFrom: resolved.movedFrom.date } : {}),
    }
  }

  // Three honest reasons, said differently: that training week is already over, today is its last day, or
  // the days that are left all have sessions. They used to share one sentence, which was false for the first two.
  const nextStartName = nextWeekStarts ? dayNameOf(nextWeekStarts) : null
  const weekEnded = weekOf(todayDate) !== originWeek
  return {
    ok: false,
    reason: 'no_free_day',
    message: weekEnded
      ? `${fromDayName}'s session belongs to a training week that has already ended, so there's no free day left to move it to.`
      : !consideredAny && nextStartName
        ? `There's no free day left in this training week to move ${fromDayName}'s session to — it ends on ${dayNameOf(addDays(nextWeekStarts as string, -1))} and your next week starts ${nextStartName}.`
        : `There's no free day left in this training week to move ${fromDayName}'s session to — every day left already has a session on it${nextStartName ? `, and your next week starts ${nextStartName}` : ''}.`,
  }
}

export interface ResolvedDay {
  /** The session to run on this date, or null when there is none. */
  day: WorkoutDay | null
  /** Set on the TARGET of a move — where this session came from. */
  movedFrom: { date: string; dayName: string } | null
  /** Set on the ORIGIN of a move — where this day's session went. */
  movedTo: { date: string; dayName: string } | null
}

/**
 * What runs on a date, once moves are taken into account.
 *
 * The one answer every surface asks for. Before this existed each of them ran
 * `plan.find(d => d.day === dayName)` itself — which is the right answer only
 * for a day nothing has happened to, and there are now four ways that can be
 * false.
 */
// ---------------------------------------------------------------------------
// THE PASSENGER. "I didn't train this morning but I'm going to Muay Thai
// tonight and will do this morning's session tomorrow" — Ashley, 8 Sep 2026 —
// is ONE move with an activity riding along. The server forwards the
// activity, a duration only when her message stated one, and the timing read
// from her words; these turn that into the card's row, its implication and
// the clause in the coach's sentence. Pure, so the gate can run them.
// ---------------------------------------------------------------------------
export type AlsoDoingTiming = 'past' | 'future' | 'unclear'

export interface AlsoDoing {
  activity: string
  /** Only when the message stated one; never the model's guess. */
  durationMinutes: number | null
  timing: AlsoDoingTiming
}

export function parseAlsoDoing(rawArgs: Record<string, unknown>): AlsoDoing | null {
  const activity = typeof rawArgs.also_doing_activity === 'string' ? rawArgs.also_doing_activity.trim() : ''
  if (!activity) return null
  const n = Number(rawArgs.also_doing_duration_minutes)
  const timing = rawArgs.also_doing_timing
  return {
    activity,
    durationMinutes: Number.isFinite(n) && n > 0 && n <= 600 ? Math.round(n) : null,
    timing: timing === 'past' || timing === 'future' ? timing : 'unclear',
  }
}

/** True when confirming the move should also write the activity: it has happened, and she said how long. */
export function alsoDoingIsLoggable(a: AlsoDoing): boolean {
  return a.timing !== 'future' && a.durationMinutes != null
}

export function alsoDoingRow(a: AlsoDoing): { field: string; before: string; after: string } {
  return {
    field: 'Also today',
    before: 'Nothing recorded',
    after: `${a.activity}${a.durationMinutes != null ? ` · ${a.durationMinutes} min` : ''}${a.timing === 'future' ? ' · later today' : ''}`,
  }
}

/** One implication per timing — what confirming will and will not record. */
export function alsoDoingImplication(a: AlsoDoing): string {
  if (a.timing === 'future') return `I'll count the ${a.activity} once you tell me how long it went — nothing is logged for it yet.`
  if (a.durationMinutes != null) return `${a.activity} goes in your log at ${a.durationMinutes} min when you confirm.`
  return `Tell me how long the ${a.activity} was and I'll log it — nothing is logged for it yet.`
}

/** The clause the coach's sentence gains, before its "Shall I?". */
export function alsoDoingLeadClause(a: AlsoDoing): string {
  if (a.timing === 'future') return ` ${a.activity} goes down for today too — tell me how long it went afterwards.`
  if (a.durationMinutes != null) return ` ${a.activity} goes in your log at ${a.durationMinutes} min.`
  return ` ${a.activity} goes down for today too.`
}

export function sessionForDate(input: {
  date: string
  plan: WorkoutDay[]
  moves: SessionMove[]
}): ResolvedDay {
  const { date, plan, moves } = input
  const own = plan.find(d => d.day === dayNameOf(date)) ?? null

  // WHAT LANDED HERE IS READ FIRST (31 Dec 2026, two days swapped): a day whose own session left AND which was given
  // another day's holds that session, so it is never read as empty. Read the other way round, a swapped day drew nothing.
  const onto = moves.find(m => m.toDate === date)
  if (onto) {
    const source = plan.find(d => d.day === dayNameOf(onto.fromDate)) ?? null
    // WAITING FOR A GP (gp-held-day.ts): a missed session brought forward is not that session, it is an easy walk, and says so.
    const shown = shownOnDate(source, date)
    // (Named for the day it is on: "Today · Monday" stood over it on a Wednesday.)
    if (shown !== source) return { day: shown?.waiting_for_gp ? (own?.waiting_for_gp ? own : { ...shown, day: dayNameOf(date) }) : shown, movedFrom: null, movedTo: null }
    // The day it came from, not the day it landed on: this IS that session,
    // and calling it by the new weekday would quietly rename the work.
    return { day: source, movedFrom: { date: onto.fromDate, dayName: dayNameOf(onto.fromDate) }, movedTo: null }
  }

  const away = moves.find(m => m.fromDate === date)
  if (away) {
    return { day: null, movedFrom: null, movedTo: { date: away.toDate, dayName: dayNameOf(away.toDate) } }
  }

  return { day: shownOnDate(own, date), movedFrom: null, movedTo: null }
}

// ---------------------------------------------------------------------------
// ANY SESSION ON ANY DAY (his report, 31 Dec 2026; his 28 Nov ruling lets a busy day be trained). Moving a session onto
// a day that has one SWAPS them: the session that was there goes to the day the other came from, or, when that day has
// passed, to the next free day. One planner for the coach's card, the missed-session card and the day menu, so all
// three name the same days. Written with the move records that already exist: one row per session, on its own day.
// ---------------------------------------------------------------------------

export interface MoveWrite { fromDate: string; toDate: string | null; was: string | null }

/** What a day's row says instead of its session: an activity in its place, a chosen rest, a miss. */
export interface DayMark { date: string; swappedFor: string | null; rest: boolean; missed: boolean }
export const markedDay = (c: { date: string; swappedForActivity?: string | null; markedMissed?: boolean; state?: string } | undefined | null): DayMark | null =>
  c && (c.swappedForActivity || c.markedMissed || c.state === 'rest_chosen') ? { date: c.date, swappedFor: c.swappedForActivity ?? null, rest: c.state === 'rest_chosen', missed: !!c.markedMissed } : null

export interface DisplacedSession { focus: string; homeDate: string; homeDayName: string; date: string | null; dayName: string | null; changedPlaces: boolean }

export type DayChange =
  | { ok: true; writes: MoveWrite[]; /** The mark that comes off the day it lands on, so it is due there; Undo puts it back. */ clears: DayMark | null; focus: string; homeDate: string; homeDayName: string; sitsOn: string; toDate: string; toDayName: string; displaced: DisplacedSession | null }
  | { ok: false; reason: 'waiting_for_gp' | 'no_session' | 'same_day' | 'gone' | 'other_week' | 'already_trained' | 'started'; message: string }

export function planDayChange(input: {
  /** The day the session sits on now. */
  fromDate: string
  toDate: string
  todayDate: string
  planFor: (date: string) => WorkoutDay[]
  weekOf: (date: string) => number
  existing?: SessionMove[]
  /** Working sets, or a finished session, already on that date. */
  trainedOn?: (date: string) => boolean
  /** What each date's row says in place of its session (markedDay). */
  markOn?: (date: string) => DayMark | null
}): DayChange {
  const { fromDate, toDate, todayDate, planFor, weekOf, existing = [], trainedOn = () => false, markOn = () => null } = input
  const at = (date: string) => sessionForDate({ date, plan: planFor(date), moves: existing })
  const homeOf = (date: string) => existing.find(m => m.toDate === date)?.fromDate ?? date
  const no = (reason: Extract<DayChange, { ok: false }>['reason'], message: string): DayChange => ({ ok: false, reason, message })
  const x = at(fromDate)
  const fromName = dayNameOf(fromDate), toName = dayNameOf(toDate)
  if (isHeldRecord(x.day)) return no('waiting_for_gp', GP_FIRST_MESSAGE[1])
  if (x.movedTo) return planDayChange({ ...input, fromDate: x.movedTo.date })
  if (!dayHasSession(x.day)) return no('no_session', `There's no session on ${fromName} to move.`)
  if (fromDate === toDate) return no('same_day', `${x.day.focus} is already on ${toName}.`)
  if (toDate < todayDate) return no('gone', `${toName} has already gone.`)
  if (trainedOn(fromDate)) return no('already_trained', `${x.day.focus} on ${fromName} is already trained.`)
  const home = homeOf(fromDate)
  if (weekOf(toDate) !== weekOf(home)) return no('other_week', `${toName} is in a different week of the plan from ${dayNameOf(home)}'s ${x.day.focus}, and a session stays inside its own week.`)
  const there = at(toDate)
  if (isHeldRecord(there.day)) return no('waiting_for_gp', GP_FIRST_MESSAGE[1])
  if (trainedOn(toDate)) return no('started', `Sets are already logged on ${toName}, so what was trained there stays there.`)
  const was = (h: string) => existing.find(m => m.fromDate === h)?.toDate ?? null
  const writes: MoveWrite[] = [{ fromDate: home, toDate: toDate === home ? null : toDate, was: was(home) }]
  let displaced: DisplacedSession | null = null
  // A day already given to something else owes no session: what stood there stays replaced, never sent to another day.
  const clears = markOn(toDate)
  if (clears && there.movedFrom) return no('started', `${toName} already had another session moved onto it that was then replaced, so it can't take this one.`)
  if (dayHasSession(there.day) && !clears) {
    const yHome = homeOf(toDate)
    const sameWeek = (d: string) => weekOf(d) === weekOf(yHome)
    const free = (d: string) => d !== toDate && d !== fromDate && sameWeek(d) && !trainedOn(d) && !markOn(d) && !dayHasSession(at(d).day)
    let dest: string | null = fromDate >= todayDate && sameWeek(fromDate) && !markOn(fromDate) ? fromDate : null
    if (!dest) {
      const span = Array.from({ length: 14 }, (_, i) => addDays(todayDate, i))
      dest = span.find(d => d > toDate && free(d)) ?? span.find(free) ?? null
    }
    displaced = { focus: there.day.focus, homeDate: yHome, homeDayName: dayNameOf(yHome), date: dest, dayName: dest ? dayNameOf(dest) : null, changedPlaces: dest === fromDate }
    // No free day left: what was there simply sits out (the day now shows the session that landed), and the card says so.
    writes.push({ fromDate: yHome, toDate: dest === yHome ? null : dest, was: was(yHome) })
  }
  return { ok: true, writes, clears, focus: x.day.focus, homeDate: home, homeDayName: dayNameOf(home), sitsOn: fromDate, toDate, toDayName: toName, displaced }
}

/** What the day it lands on held instead, said before the tap. */
export const clearedMarkLine = (m: DayMark | null, dayName: string): string | null => !m ? null
  : m.swappedFor ? `${dayName} was down as ${m.swappedFor}: anything you logged stays, and this session is due there too.`
  : m.rest ? `${dayName} was down as a rest day, and won't be any more.` : `${dayName} was marked missed, and won't be any more.`

/** What the change does, in one plain ask: "put Monday's Push & Press on today and Squat & Carry on Saturday". THE SESSION IS
 *  NAMED BY THE DAY IT IS ON NOW (1 Jan 2027, his "Move Sundays push session to today" answered with "Monday's Push &
 *  Press"): it had already been moved once, and another Push & Press sat on the Monday to come. */
export function dayChangeAsk(c: Extract<DayChange, { ok: true }>, todayDate: string): string {
  const on = (d: string) => d === todayDate ? 'today' : dayNameOf(d)
  const there = c.displaced ? c.displaced.date ? `, and move ${c.displaced.focus} to ${on(c.displaced.date)}` : ` in place of ${c.displaced.focus}` : ''
  return c.toDate === todayDate ? `do ${dayNameOf(c.sitsOn)}'s ${c.focus} today${there}` : `put ${c.sitsOn === todayDate ? "today's" : `${dayNameOf(c.sitsOn)}'s`} ${c.focus} on ${on(c.toDate)}${there}`
}

/** Heavy lower-body days sitting next to each other after the change, said as one line; a cost, never a block. */
export function dayChangeCost(change: Extract<DayChange, { ok: true }>, focusOn: (date: string) => string | null): string | null {
  const legs = (f: string | null) => !!f && /squat|hinge|leg|lower|full body/i.test(f)
  const after = (d: string) => d === change.toDate ? change.focus
    : change.displaced && d === change.displaced.date ? change.displaced.focus
      : d === change.sitsOn ? null : focusOn(d)
  for (const d of [change.toDate, change.displaced?.date].filter((v): v is string => !!v)) {
    const here = after(d)
    if (!legs(here)) continue
    for (const n of [addDays(d, -1), addDays(d, 1)]) {
      const next = after(n)
      if (legs(next)) return `That puts ${here} (${dayNameOf(d)}) next to ${next} (${dayNameOf(n)}), so your legs get less recovery between them.`
    }
  }
  return null
}
