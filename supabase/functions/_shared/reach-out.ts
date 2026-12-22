// ---------------------------------------------------------------------------
// THE COACH REACHING SOMEONE WHOSE APP IS SHUT — the run, with every edge of
// the world handed in.
//
// Slice 3 of docs/plans/the-coach-can-reach-you.md. Ashley's ruling, 17 Sep
// 2026: all seven proactive moments, each switchable, all on to begin with.
// Built 24 Sep 2026 on her "implement all the chat fixes".
//
// WHY EVERYTHING IS INJECTED. This runs hourly on a server, against a database
// and a push service, and its first real run is on her phone. CLAUDE.md: "a
// script whose first real run costs something gets a mocked end-to-end gate
// BEFORE it runs, not after". So the loop here takes its clock, its reads, its
// writes and its sender as arguments; the edge function wires the real ones,
// and test:reach-out drives this exact code with fakes.
//
// WHERE THE FACTS COME FROM — the design decision that kept this small. Which
// days are training days is the whole plan engine, which lives only in src/.
// So the APP, whenever it is open, sends ahead the few plan-shaped facts: the
// weekday pattern it trains on, when the plan and the current block end, and
// this week's sessions Home just counted (13 Nov 2026: the streak is retired). Everything
// else is read live from the database: what was logged, her own marks and
// moves, a finished session nobody has rated, and an unanswered offer.
// ---------------------------------------------------------------------------

import {
  momentsToRaise, dailyCap, aheadFacts, MIN_HOURS_BETWEEN,
  type MomentFacts, type MomentKey, type NotificationSettings,
} from './coach-moments.ts'
import { writeReminder, writtenDetail, type WriterReply } from './reminder-writer.ts'

export interface PushSubscriptionRow {
  id: string
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
  /** The person's IANA timezone, recorded by the phone when it subscribed. */
  timezone: string
}

/** The row the app sends ahead. Every field optional: a stale or partial row must not crash a run. */
export interface MomentFactsRow {
  /** Weekday names the plan trains on — "Monday", … — the pattern the week itself counts by. */
  training_weekdays?: string[] | null
  /** The day after the plan's last week. Nothing is "planned" from here on. */
  plan_ends_on?: string | null
  /** The day after the current block's last week, as the app last saw it. */
  block_ends_on?: string | null
  /**
   * THIS WEEK'S SESSIONS, Monday to Sunday as Home's strip counts them, and the local date they were counted on (his
   * strategy, 13 Nov 2026: the Saturday review's one number). Trusted only when counted today or yesterday, in the
   * same Monday-to-Sunday week.
   */
  week_sessions_done?: number | null
  week_sessions_planned?: number | null
  week_as_of?: string | null
  /** Today's protein target in grams, as Home last showed it. Absent or 0 means unknown: no protein nudge. */
  protein_target_g?: number | null
  /** What is coming up, as Home worked it out (src/lib/days-ahead.ts), keyed by date. Read only through aheadFacts. */
  days_ahead?: unknown
  updated_at?: string | null
}

/** What a day's session row says happened, when she said anything. */
export interface DayMarks {
  rest?: boolean
  movedAway?: boolean
  swapped?: boolean
  missed?: boolean
}

export interface LiveFacts {
  /** Local dates, most recent first, on which anything at all was logged — sets or cardio. */
  activityDates: string[]
  /** Her own marks on recent days' sessions, by date. */
  marks: Record<string, DayMarks>
  /** Dates a session was moved ONTO — a training day the weekday pattern does not show. */
  movedInto: string[]
  /** A session finished in the last 36 hours that nobody has said how it felt. */
  unratedRecentSession: boolean
  /** An open "you're beating the weights" offer, not yet answered or expired. */
  beatTargetOffered: boolean
  /**
   * FOOD, read live (4 Nov 2026). Meals accounted for today (eaten or said
   * skipped), protein logged as eaten today, and whether anything was logged
   * in the fortnight before today. Optional: a run that could not read meals
   * raises nothing about food rather than guessing.
   */
  mealsAccountedToday?: number
  proteinEatenToday?: number
  mealLoggedRecently?: boolean
  /** When the most recent unrated session finished (an ISO instant), for "how was the workout this morning?". */
  lastFinishedAt?: string | null
}

export interface SentRecord {
  moment: MomentKey
  sent_on: string
  /** When it went out. The three-hour spacing reads it; a record without one counts as just now. */
  sent_at?: string | null
}

/** Who wrote a message and, when the fixed sentence went, why (kept on the chat row and in the moment log). */
export type MessageDetail = ReturnType<typeof writtenDetail>

/** What a notification carries to the phone. The service worker reads all of it (public/sw.js). */
export interface PushPayload {
  title: string
  body: string
  /** A moment key, 'coach_reply', or 'test'. */
  moment: string
  url: string
  /** The chat row holding the same words, so a tap lands on the message. */
  messageId?: string | null
}

/**
 * WHO THE MESSAGES COME FROM: the name the chat uses for the coach (her ruling
 * 1 Nov 2026, "Both say Trainer"), so a notification reads like a text from
 * the same person whose messages are in the chat.
 */
export const COACH_SENDER = 'Trainer'

export interface ReachOutDeps {
  now: Date
  listSubscriptions(): Promise<PushSubscriptionRow[]>
  loadFactsRow(userId: string): Promise<MomentFactsRow | null>
  /** Her Reminders settings (switches, frequency) and the name the coach uses for her. */
  loadSettings(userId: string): Promise<{ settings: NotificationSettings; name: string | null }>
  loadLive(userId: string, localToday: string, timezone: string): Promise<LiveFacts>
  /** The last few notifications this person was sent, newest first. */
  loadRecentSends(userId: string): Promise<SentRecord[]>
  /** 'gone' means the phone unsubscribed; the row should be dropped. */
  send(sub: PushSubscriptionRow, payload: PushPayload): Promise<'ok' | 'gone' | 'failed'>
  /**
   * THE SAME WORDS AS A MESSAGE IN THE CHAT (her ruling 6 Nov 2026, "Chat,
   * with a shortcut"): an assistant row, written BEFORE the push so a tap
   * always finds it. Returns its id.
   */
  insertChatMessage(userId: string, message: { content: string; moment: MomentKey; shortcut: 'exercise' | 'nutrition' | null; chips?: string[]; detail?: MessageDetail }): Promise<string>
  /** Takes the message back when no phone took the push: the chat never holds a message nobody was sent. */
  deleteChatMessage(userId: string, id: string): Promise<void>
  /**
   * MEASUREMENT (his strategy, 13 Nov 2026, slice 1): one row per reminder a phone took, kept apart from the chat
   * so Clear chat cannot take it; the app marks it answered. Optional and best-effort: a failure never stops a send.
   */
  recordMoment?(userId: string, moment: MomentKey, chatMessageId: string, detail?: MessageDetail): Promise<void>
  /**
   * RESERVES the notification BEFORE it is sent, and says whether the
   * reservation landed. False means the database refused it (two runs racing,
   * or the one-a-day rule still in place before its migration): send nothing.
   */
  recordSent(userId: string, localDate: string, moment: MomentKey): Promise<boolean>
  /** Takes a reservation back when the send reached no phone, so the next hour tries again. */
  unrecordSent(userId: string, localDate: string, moment: MomentKey): Promise<void>
  dropSubscription(id: string): Promise<void>
  /**
   * THE COACH WRITES IT (her ruling 6 Nov 2026, "Coach writes, app checks"):
   * the model's text for a brief, or null on any failure. Absent, or failing a
   * check in reminder-writer.ts, the fixed sentence goes.
   */
  writeWithCoach?: (prompt: string) => Promise<WriterReply>
  /**
   * THE COACH'S UNPROMPTED MESSAGES ALREADY IN HER CHAT TODAY (her ruling 7 Nov 2026, "Hello + more moments"): the
   * app says hello and the same moments while she is in it, each a chat row with the reminder marker. They count
   * toward her daily limit and spacing, and a moment already said there is not sent again. Optional: without it the
   * phone counts only its own sends, as before.
   */
  loadChatToday?: (userId: string, localToday: string, timezone: string) => Promise<{ moment: string; sent_at: string }[]>
}

export interface ReachOutReport {
  people: number
  sent: number
  quiet: number
  /** Held back by the day's limits: three already, one too recently, or a reservation refused. */
  alreadyToday: number
  failed: number
  dropped: number
}

/** A local calendar date and hour in a timezone — never the server's. Falls back to UTC on an unknown zone. */
export function localParts(now: Date, timezone: string): { date: string; hour: number } {
  const fmt = (tz: string) => new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(now)
  let parts: Intl.DateTimeFormatPart[]
  try { parts = fmt(timezone) } catch { parts = fmt('UTC') }
  const get = (t: string) => parts.find(p => p.type === t)?.value ?? '00'
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) % 24 }
}

/** Whole days from `a` to `b`, both YYYY-MM-DD. Calendar arithmetic in UTC, so no DST step can shave a day. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** The weekday of a local YYYY-MM-DD, read at noon UTC so no timezone can move it. */
export function weekdayOf(date: string): string {
  return WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]
}

/**
 * IS THIS A TRAINING DAY, AS SHE LEFT IT? The plan's weekday pattern — the one
 * the streak counts by — then her own changes on top, read live: a day made a
 * rest day, moved away or swapped for something else is not owed; a day a
 * session was moved ONTO is. Without the second half a moved session would be
 * nagged about on the day it left, which is the worst notification there is:
 * one about something she already dealt with.
 */
export function isPlanned(date: string, row: MomentFactsRow | null, live: LiveFacts): boolean {
  if (live.movedInto.includes(date)) return true
  if (row?.plan_ends_on && date >= row.plan_ends_on) return false
  const pattern = new Set(row?.training_weekdays ?? [])
  if (!pattern.has(weekdayOf(date))) return false
  const m = live.marks[date]
  return !(m?.rest || m?.movedAway || m?.swapped)
}

/**
 * THE FACTS FOR ONE PERSON, TODAY, ON THEIR CLOCK. Pure — the gate calls it
 * directly as well as through the run.
 *
 * Each fact that could otherwise repeat for ever is bounded, because a
 * notification about a stale fact is a nag about nothing: an unrated session
 * counts for 36 hours (bounded by the read), a block's end for three days, and
 * a week's sessions only if Home counted them yesterday or today, that week.
 */
/**
 * WHEN THE SESSION BEING ASKED ABOUT FINISHED, in her words and on her clock:
 * "this morning", "this afternoon", "this evening" or "yesterday". Null when
 * there is no time to read, and the message then says "earlier".
 */
export function finishedWhen(finishedAt: string | null | undefined, localToday: string, timezone: string): MomentFacts['finishedWhen'] {
  if (!finishedAt || Number.isNaN(Date.parse(finishedAt))) return null
  const { date, hour } = localParts(new Date(finishedAt), timezone)
  if (date === localToday) return hour < 12 ? 'this morning' : hour < 17 ? 'this afternoon' : 'this evening'
  if (date === addDays(localToday, -1)) return 'yesterday'
  return null
}

/** The weekday of a local date as a number, 0 Sunday to 6 Saturday, read at noon so no clock change can move it. */
function weekdayNumberOf(localDate: string): number {
  return WEEKDAYS.indexOf(weekdayOf(localDate))
}

/** The Monday of a local date's Monday-to-Sunday week. */
function mondayOfLocal(localDate: string): string {
  return addDays(localDate, -((weekdayNumberOf(localDate) + 6) % 7))
}

export function factsFor(row: MomentFactsRow | null, live: LiveFacts, localToday: string, localHour: number, words: { name?: string | null; timezone?: string } = {}): MomentFacts {
  const yesterday = addDays(localToday, -1)
  const logged = new Set(live.activityDates)
  const lastLog = live.activityDates[0] ?? null
  // The week's count is trusted only within its own Monday-to-Sunday week, counted today or yesterday.
  const weekFresh = !!row?.week_as_of && daysBetween(row.week_as_of, localToday) <= 1 && daysBetween(row.week_as_of, localToday) >= 0
    && mondayOfLocal(row.week_as_of) === mondayOfLocal(localToday)
  const blockEnd = row?.block_ends_on ?? null
  return {
    localHour,
    awaitingFeel: live.unratedRecentSession,
    plannedToday: isPlanned(localToday, row, live),
    loggedToday: logged.has(localToday),
    // SHE ALREADY SAID SO counts as accounted for: the in-app coach stops
    // asking about a miss once it is declared, and the phone does the same.
    missedYesterday: isPlanned(yesterday, row, live) && !logged.has(yesterday) && !live.marks[yesterday]?.missed,
    daysSinceAnyLog: lastLog ? daysBetween(lastLog, localToday) : null,
    weekday: weekdayNumberOf(localToday),
    weekSessionsDone: weekFresh ? Math.max(0, Number(row?.week_sessions_done ?? 0) || 0) : 0,
    weekSessionsPlanned: weekFresh ? Math.max(0, Number(row?.week_sessions_planned ?? 0) || 0) : 0,
    blockJustEnded: !!blockEnd && daysBetween(blockEnd, localToday) >= 0 && daysBetween(blockEnd, localToday) <= 3,
    beatTargetPending: live.beatTargetOffered,
    mealsAccountedToday: live.mealsAccountedToday ?? 0,
    logsMeals: !!live.mealLoggedRecently,
    proteinEatenToday: live.proteinEatenToday ?? 0,
    proteinTargetG: Math.max(0, Number(row?.protein_target_g ?? 0) || 0),
    name: words.name ?? null,
    finishedWhen: finishedWhen(live.lastFinishedAt, localToday, words.timezone ?? 'UTC'),
    // WHAT IS COMING UP (25 Nov 2026): today's session, a clash, a pattern, read off the days Home sent ahead.
    ...aheadFacts(row?.days_ahead ?? null, localToday),
  }
}

/** Whole days since this moment was last sent, or null when it never was (the pattern message waits a week). */
export function daysSinceSent(recent: SentRecord[], moment: MomentKey, localToday: string): number | null {
  const last = recent.filter(r => r.moment === moment).map(r => r.sent_on).sort().pop()
  return last ? daysBetween(last, localToday) : null
}

/**
 * MAY THE PERSON HEAR ANYTHING AT ALL RIGHT NOW? Her own frequency (her
 * ruling 6 Nov 2026, "Three levels": Light 1, Normal 3, Lots 5 a day), and at
 * least three hours apart at every level (her 4 Nov "Up to 3, spaced").
 */
/**
 * Her own sends plus what the chat already holds today, each message counted once: a send the phone made is also a
 * chat row (same moment, same day), so a row matching a send is the send.
 */
export function withChatToday(recent: SentRecord[], inChat: { moment: string; sent_at: string }[], localToday: string): SentRecord[] {
  const own = new Set(recent.filter(r => r.sent_on === localToday).map(r => r.moment as string))
  const extra = inChat
    .filter(c => !own.has(c.moment))
    .map(c => ({ moment: c.moment as MomentKey, sent_on: localToday, sent_at: c.sent_at }))
  return [...recent, ...extra]
}

export function dayAllows(recent: SentRecord[], localToday: string, now: Date, cap: number): 'ok' | 'day_full' | 'too_soon' {
  const today = recent.filter(r => r.sent_on === localToday)
  if (today.length >= cap) return 'day_full'
  const gapMs = MIN_HOURS_BETWEEN * 3_600_000
  // ACROSS MIDNIGHT TOO: a 9pm nudge and an 8am one are eleven hours apart,
  // but 11pm (another zone's clock) and 1am would not be, so the gap is read
  // off every recent send, not only today's. A record with no time counts as
  // just now: holding back is the safe reading of a gap nobody can measure.
  const tooSoon = recent.some(r => {
    const at = r.sent_at ? Date.parse(r.sent_at) : NaN
    if (Number.isNaN(at)) return r.sent_on === localToday
    return now.getTime() - at < gapMs
  })
  return tooSoon ? 'too_soon' : 'ok'
}

/**
 * MAY THIS MOMENT BE THE ONE? Never the same moment twice in a day — the
 * evening nudge sent at 6pm is still "live" at 7pm and must not go again. And
 * never the same moment two days running, so an unanswered "you missed
 * yesterday" does not become a daily chant (my default of 24 Sep, kept).
 * EXCEPT the training-day reminder: it is a reminder of the day's schedule,
 * and Monday's and Tuesday's are two different sessions.
 */
export function mayNotify(recent: SentRecord[], localToday: string, moment: MomentKey): 'ok' | 'said_today' | 'same_as_yesterday' {
  if (recent.some(r => r.sent_on === localToday && r.moment === moment)) return 'said_today'
  // A reminder of THE DAY: Monday's session and Tuesday's are two different things, and so are two days' clashes.
  if (moment === 'workout_today' || moment === 'load_clash') return 'ok'
  const yesterday = addDays(localToday, -1)
  if (recent.some(r => r.sent_on === yesterday && r.moment === moment)) return 'same_as_yesterday'
  return 'ok'
}

export async function runReachOut(deps: ReachOutDeps): Promise<ReachOutReport> {
  const report: ReachOutReport = { people: 0, sent: 0, quiet: 0, alreadyToday: 0, failed: 0, dropped: 0 }
  const subs = await deps.listSubscriptions()
  const byUser = new Map<string, PushSubscriptionRow[]>()
  for (const s of subs) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s])

  for (const [userId, devices] of byUser) {
    report.people++
    // ONE PERSON'S FAILURE IS NOT EVERYONE'S. A bad row or a read that throws
    // skips this person for this hour, and the next hour tries again.
    try {
      // The first device's timezone speaks for the person. Two phones in two
      // zones is rare enough that the gap is named rather than engineered.
      const { date: today, hour } = localParts(deps.now, devices[0].timezone)
      const [ownSends, profile, inChat] = await Promise.all([
        deps.loadRecentSends(userId), deps.loadSettings(userId),
        // A FAILED CHAT READ IS NOT A SILENT HOUR: the phone counts its own sends, as it did before the chat spoke.
        deps.loadChatToday
          ? deps.loadChatToday(userId, today, devices[0].timezone).catch(err => { console.error('[reach-out] reading today\'s chat failed:', err); return [] })
          : Promise.resolve([]),
      ])
      const recent = withChatToday(ownSends, inChat, today)
      // HELD BACK BY THE DAY'S LIMITS: her frequency reached, or one too recently.
      if (dayAllows(recent, today, deps.now, dailyCap(profile.settings.frequency)) !== 'ok') { report.alreadyToday++; continue }

      const [row, live] = await Promise.all([
        deps.loadFactsRow(userId), deps.loadLive(userId, today, devices[0].timezone),
      ])
      // THE FIRST LIVE MOMENT ITS OWN LIMITS ALLOW, not merely the first live
      // one: a nudge already said today must not stand in front of the next.
      const facts = { ...factsFor(row, live, today, hour, { name: profile.name, timezone: devices[0].timezone }), daysSincePatternSaid: daysSinceSent(recent, 'pattern_spotted', today) }
      const moment = momentsToRaise(facts, profile.settings, deps.now.getTime())
        .find(m => mayNotify(recent, today, m.key) === 'ok')
      if (!moment) { report.quiet++; continue }

      // RESERVED BEFORE IT IS SENT. Two overlapping runs cannot both send the
      // same thing, and before the three-a-day migration lands the database's
      // old one-a-day rule refuses the second reservation, so the phone hears
      // once a day rather than every hour.
      if (!(await deps.recordSent(userId, today, moment.key))) { report.alreadyToday++; continue }

      // THE MESSAGE GOES IN THE CHAT FIRST, so a tap always finds it there. A
      // chat that cannot be written to means no notification this hour: a buzz
      // whose message is missing from the chat is the thing she asked not to get.
      // THE WORDS: the coach's own when they pass the app's checks, else the
      // warm fixed sentence. One text for the chat AND the phone.
      const written = await writeReminder(moment, facts, deps.writeWithCoach ?? null)
      if (written.by === 'fixed' && written.why !== 'no writer') console.log(`[reach-out] fixed sentence used: ${written.why}`)
      const text = written.text
      const detail = writtenDetail(written)

      let messageId: string
      try {
        messageId = await deps.insertChatMessage(userId, { content: text, moment: moment.key, shortcut: moment.shortcut, chips: moment.chips, detail })
      } catch (err) {
        await deps.unrecordSent(userId, today, moment.key)
        throw err
      }

      let delivered = false
      for (const device of devices) {
        const outcome = await deps.send(device, { title: COACH_SENDER, body: text, moment: moment.key, url: '/#/tab/chat', messageId })
        if (outcome === 'ok') delivered = true
        else if (outcome === 'gone') { await deps.dropSubscription(device.id); report.dropped++ }
        else report.failed++
      }
      // COUNTED ONLY WHEN SOMETHING ARRIVED. A send that failed everywhere
      // gives its reservation back, and the next hour tries again.
      if (delivered) {
        report.sent++
        if (deps.recordMoment) {
          try { await deps.recordMoment(userId, moment.key, messageId, detail) } catch (err) { console.warn('[reach-out] moment log not written (the table may not exist yet):', err) }
        }
      }
      else {
        await deps.deleteChatMessage(userId, messageId)
        await deps.unrecordSent(userId, today, moment.key)
      }
    } catch (err) {
      console.error('[reach-out] skipped one person this hour:', err)
      report.failed++
    }
  }
  return report
}
