// ---------------------------------------------------------------------------
// THE COACH REACHING SOMEONE WHOSE APP IS SHUT: the run, with every edge of
// the world handed in.
//
// His brief of 22 Dec 2026, "Coach messages that actually coach"
// (docs/plans/coach-messages-that-coach.md step 5). THE DECISION is not here:
// it is coach-decide.ts, the same file the app runs (copied by sync:shared),
// and the words are coach-says.ts. This file only gathers what the server
// knows, hands it over, and sends what comes back.
//
// WHAT THE SERVER KNOWS. The app sends ahead a packet of facts it worked out
// (coach-packet.ts, in coach_moment_facts.days_ahead.coach). Everything else
// is read live: what was logged, her marks and moves, her answers, what was
// already sent. With no packet (an app not yet updated) it can say only the
// comeback, "the door is open" and that yesterday's session is not logged.
//
// A READ THAT FAILED IS SILENCE, never "she did not train": any throw skips the
// person for the hour. The loop takes its clock, reads, writes and sender as
// arguments so test:reach-out drives this exact code with fakes, and
// test:coach-month runs it every hour of four weeks.
// ---------------------------------------------------------------------------

import {
  addDays, daysBetween, decide, detailOf, localParts, sentMessages, weekdayOf,
  PHONE_FROM_MINUTE, PHONE_UNTIL_MINUTE,
  type ChatLike, type DaySlot, type DecideState, type Finding, type LedgerLike, type Message, type MomentDetail, type Sent, type Silent, type TrainingAnswer, type UsualByDay,
  ANSWER_MINUTES, WEEKDAYS,
} from './coach-decide.ts'
import { coachButtons, coachSays, notLoggedFinding, readPacket, type PacketRead } from './coach-says.ts'
import { writeMoment, writtenDetail, type WriterReply } from './reminder-writer.ts'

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
  /** Weekday names the plan trains on, "Monday", …: used for dates the packet does not cover. */
  training_weekdays?: string[] | null
  /** The day after the plan's last week. Nothing is "planned" from here on. */
  plan_ends_on?: string | null
  /** The packet travels under `coach` (coach-packet.ts). Read only through readPacket. */
  days_ahead?: unknown
}

/** What a day's session row says happened, when she said anything. */
export interface DayMarks {
  rest?: boolean
  swapped?: boolean
  missed?: boolean
}

export interface LiveFacts {
  /** Local dates on which anything at all was logged: sets, cardio or a finished session. */
  activityDates: string[]
  /** The newest instant anything was logged (epoch ms), or null. */
  lastTrainedAt: number | null
  /** Her newest chat message (epoch ms), or null. */
  lastUserMessageAt: number | null
  marks: Record<string, DayMarks>
  /** Sessions moved, origin date to the date they were moved to. */
  movedTo: Record<string, string>
}

export interface Ledger {
  log: LedgerLike[]
  chat: ChatLike[]
}

export interface Settings {
  /** fitness_profiles.notification_switches as stored. */
  switches: Record<string, unknown>
  name: string | null
  /** A plan pause's first day, or null. */
  pausedSince: string | null
  /** When the profile was made (their local date): nothing before it was ever planned. */
  createdOn: string | null
  /** Waiting for a GP, read off the profile row itself (gp-hold.ts): the phone's own facts may be from before the tick. */
  gpHeld?: boolean
}

/** Who wrote a message and, when the fixed sentence went, why, with what it was about. */
export type MessageDetail = MomentDetail

/** The person's notification settings (the reply push reads one of them). */
export type NotificationSettings = Record<string, unknown> & { coach_reply?: boolean }

/** What the phone says for a reply whose words the app writes itself. */
export const REPLY_WAITING = "I've replied. Tap to see it."

/** What a notification carries to the phone. The service worker reads all of it (public/sw.js). */
export interface PushPayload {
  title: string
  body: string
  /** A message's kind, 'coach_reply', or 'test'. */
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

/** How far back the run looks at planned days and marks: longer than a lapse can still matter. */
export const PLANNED_BACK_DAYS = 42
/** How long a packet's usual times stand. */
const USUAL_STANDS_MS = 56 * 86_400_000

export interface ReachOutDeps {
  now: Date
  listSubscriptions(): Promise<PushSubscriptionRow[]>
  loadFactsRow(userId: string): Promise<MomentFactsRow | null>
  loadSettings(userId: string, timezone: string): Promise<Settings>
  loadLive(userId: string, localToday: string, timezone: string): Promise<LiveFacts>
  /** Every message sent: the moment log and the chat's own coach rows. */
  loadLedger(userId: string): Promise<Ledger>
  /** 'gone' means the phone unsubscribed; the row should be dropped. */
  send(sub: PushSubscriptionRow, payload: PushPayload): Promise<'ok' | 'gone' | 'failed'>
  /**
   * THE SAME WORDS AS A MESSAGE IN THE CHAT (her ruling 6 Nov 2026, "Chat,
   * with a shortcut"): an assistant row, written BEFORE the push so a tap
   * always finds it. Returns its id.
   */
  insertChatMessage(userId: string, message: { content: string; moment: string; shortcut: 'exercise' | 'nutrition' | null; chips: string[]; detail: MessageDetail }): Promise<string>
  /** Takes the message back when no phone took the push: the chat never holds a message nobody was sent. */
  deleteChatMessage(userId: string, id: string): Promise<void>
  /**
   * MEASUREMENT AND THE LEDGER: one row per message a phone took, kept apart
   * from the chat so Clear chat cannot take it. Its `moment` is the message's
   * kind, which is what the limits are read back from. Best-effort.
   */
  recordMoment?(userId: string, moment: string, chatMessageId: string, detail: MessageDetail): Promise<void>
  /**
   * RESERVES the message BEFORE it is sent, so the app and this run cannot both
   * send it. False means the database refused it (already reserved).
   */
  recordSent(userId: string, localDate: string, moment: string): Promise<boolean>
  /** Takes a reservation back when nothing was sent, so the next hour may try again. */
  unrecordSent(userId: string, localDate: string, moment: string): Promise<void>
  dropSubscription(id: string): Promise<void>
  /** THE COACH WRITES IT; reminder-writer.ts checks every word. Absent or failing, the app's sentence goes. */
  writeWithCoach?: (prompt: string) => Promise<WriterReply>
  /** What each person was told or why not, for the simulation. */
  onDecision?(userId: string, localDate: string, hour: number, outcome: Message | { silent: Silent } | { held: 'reserved' | 'another_surface' }): void
}

export interface ReachOutReport {
  people: number
  sent: number
  /** Why people were left alone, by reason. */
  silent: Partial<Record<Silent, number>>
  /** A reservation refused, or another surface got there first. */
  alreadySent: number
  failed: number
  dropped: number
  /** Who wrote what was sent: "coach", or "fixed:<why>". */
  written: Record<string, number>
}

// ---- the days, as they left them ---------------------------------------------

/**
 * THE SESSION PLANNED ON A DATE: the packet's answer where it has one, else the
 * weekday pattern; then their own changes on top, read live. '' is a session
 * whose name is not known; null is no session.
 */
function sessionPlanned(date: string, row: MomentFactsRow | null, packet: PacketRead | null, createdOn: string | null): string | null {
  if (createdOn && date < createdOn) return null
  const sent = packet?.days[date]
  if (sent) return sent.session
  if (row?.plan_ends_on && date >= row.plan_ends_on) return null
  return (row?.training_weekdays ?? []).includes(weekdayOf(date)) ? '' : null
}

export function sessionOn(date: string, row: MomentFactsRow | null, packet: PacketRead | null, live: Pick<LiveFacts, 'marks' | 'movedTo'>, createdOn: string | null): string | null {
  const origin = Object.entries(live.movedTo).find(([, to]) => to === date)?.[0]
  const movedHere = origin ? sessionPlanned(origin, row, packet, createdOn) : null
  if (movedHere !== null) return movedHere
  // Moved away: nothing here (a packet sent after the move already says so).
  if (live.movedTo[date]) return null
  const mark = live.marks[date]
  if (mark?.rest || mark?.swapped) return null
  return sessionPlanned(date, row, packet, createdOn)
}

function usualFor(packet: PacketRead | null, switches: Record<string, unknown>, nowMs: number): UsualByDay {
  const told = switches.training_time as { answer?: TrainingAnswer; at?: string } | undefined
  const min = told?.answer ? ANSWER_MINUTES[told.answer] : null
  const answeredAt = told?.at ? Date.parse(told.at) : NaN
  const stands = !!packet && nowMs - packet.at <= USUAL_STANDS_MS
  const out: UsualByDay = {}
  // AN ANSWER THE PHONE HAS NOT FOLDED IN YET is what they said last, so it wins over what it had learnt ("it varies" too).
  const newer = !!told?.answer && (!stands || (Number.isFinite(answeredAt) && answeredAt > packet!.at))
  for (const day of WEEKDAYS) {
    const sent = stands ? packet!.usual[day] ?? null : null
    out[day] = newer ? (min !== null ? { min, basis: 'answer' as const } : null) : sent
  }
  return out
}

/** Everything the server knows about one person at this hour, as coach-decide.ts reads it. */
export function stateFor(input: {
  now: Date; timezone: string; row: MomentFactsRow | null; settings: Settings; live: LiveFacts; ledger: Ledger
}): { state: DecideState; sent: Sent[] } {
  const { now, timezone, row, settings, live, ledger } = input
  const { date: today, minute } = localParts(now.getTime(), timezone)
  const packet = readPacket(row?.days_ahead ?? null)
  const logged = new Set(live.activityDates)

  const days: Record<string, DaySlot> = {}
  const names: Record<string, string | null> = {}
  for (const date of [addDays(today, -1), ...Array.from({ length: 8 }, (_, i) => addDays(today, i))]) {
    const s = sessionOn(date, row, packet, live, settings.createdOn)
    names[date] = s
    // Declared missed: planned, but they have already said, so nothing more is asked.
    days[date] = { session: s !== null && !live.marks[date]?.missed, logged: logged.has(date) }
  }
  const plannedPast = Array.from({ length: PLANNED_BACK_DAYS }, (_, i) => addDays(today, -(i + 1)))
    .filter(d => sessionOn(d, row, packet, live, settings.createdOn) !== null)

  // THE PHONE'S OWN FACTS, moved with their session: a heads-up or a tiredness offer for a moved day goes to the new one.
  const findings: Finding[] = (packet?.findings ?? []).map(f => {
    const to = f.forDate && (f.id === 'before_session' || f.id === 'too_hard' || f.id === 'run_ahead') && f.kind === 'before' && packet!.days[f.forDate]?.session ? live.movedTo[f.forDate] : undefined
    return { ...f, forDate: to ?? f.forDate }
  })
  // AND WHAT THE SERVER CAN SEE FOR ITSELF: a session that is not logged, yesterday's first.
  for (const date of [addDays(today, -1), today]) {
    if (days[date]?.session && !days[date].logged && daysBetween(date, today) >= 0) {
      // Its weights are the day's own, or the day it was moved from: not known is not claimed.
      const origin = Object.entries(live.movedTo).find(([, to]) => to === date)?.[0] ?? date
      findings.push(notLoggedFinding(date, names[date] || null, !!packet?.days[origin]?.weights) as unknown as Finding)
    }
  }
  const dressed = findings.map(f => ({ ...f, ...coachButtons(f, { today }) }))

  const sent = sentMessages(ledger.log, ledger.chat, timezone)
  const state: DecideState = {
    surface: 'phone', now: now.getTime(), today, minute,
    usual: usualFor(packet, settings.switches, now.getTime()),
    days, findings: dressed, factsAt: packet?.at ?? null, sent,
    activity: { lastUserMessageAt: live.lastUserMessageAt, lastTrainedAt: live.lastTrainedAt },
    lastActivityDate: [...live.activityDates].sort().pop() ?? null,
    plannedPast,
    switches: settings.switches,
    paused: !!settings.pausedSince,
    gpHeld: !!settings.gpHeld,
    planEnded: !!row?.plan_ends_on && today >= row.plan_ends_on,
    foodQuiet: !!packet?.foodQuiet,
  }
  return { state, sent }
}

const partOfDay = (minute: number): 'morning' | 'afternoon' | 'evening' => (minute < 720 ? 'morning' : minute < 1020 ? 'afternoon' : 'evening')

export async function runReachOut(deps: ReachOutDeps): Promise<ReachOutReport> {
  const report: ReachOutReport = { people: 0, sent: 0, silent: {}, alreadySent: 0, failed: 0, dropped: 0, written: {} }
  const subs = await deps.listSubscriptions()
  const byUser = new Map<string, PushSubscriptionRow[]>()
  for (const s of subs) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s])

  for (const [userId, devices] of byUser) {
    report.people++
    // ONE PERSON'S FAILURE IS NOT EVERYONE'S: a read that throws skips this person for this hour, silently for them.
    try {
      // The first device's timezone speaks for the person.
      const timezone = devices[0].timezone
      const { date: today, minute } = localParts(deps.now.getTime(), timezone)
      const hour = Math.floor(minute / 60)
      const tell = (o: Parameters<NonNullable<ReachOutDeps['onDecision']>>[3]) => deps.onDecision?.(userId, today, hour, o)
      // Nothing is read at night: nothing could be sent.
      if (minute < PHONE_FROM_MINUTE || minute >= PHONE_UNTIL_MINUTE) {
        report.silent.quiet_hours = (report.silent.quiet_hours ?? 0) + 1
        tell({ silent: 'quiet_hours' })
        continue
      }
      const [row, settings, live, ledger] = await Promise.all([
        deps.loadFactsRow(userId), deps.loadSettings(userId, timezone), deps.loadLive(userId, today, timezone), deps.loadLedger(userId),
      ])
      const { state, sent } = stateFor({ now: deps.now, timezone, row, settings, live, ledger })
      const decision = decide(state, f => coachSays(f, { today }))
      if ('silent' in decision) {
        report.silent[decision.silent] = (report.silent[decision.silent] ?? 0) + 1
        tell(decision)
        continue
      }

      // RESERVED BEFORE IT IS SENT, then the ledger read once more: if the app said something meanwhile, give it back.
      if (!(await deps.recordSent(userId, today, decision.reserveAs))) { report.alreadySent++; tell({ held: 'reserved' }); continue }
      let messageId: string
      let detail: MessageDetail
      let text: string
      try {
        const newest = Math.max(-Infinity, ...sent.map(s => s.at))
        const again = await deps.loadLedger(userId)
        if (sentMessages(again.log, again.chat, timezone).some(s => s.at > newest)) {
          await deps.unrecordSent(userId, today, decision.reserveAs)
          report.alreadySent++
          tell({ held: 'another_surface' })
          continue
        }
        // The very finding decided on, in its shape: two may share a point (the week with its best, and without).
        const written = await writeMoment({
          finding: decision.fact, today, partOfDay: partOfDay(minute),
          trainedToday: live.activityDates.includes(today), name: settings.name,
        }, deps.writeWithCoach ?? null)
        // Only a finding with no sentence has no words, and decide never picks one.
        if (!written) throw new Error(`no words for ${decision.finding}`)
        // READ ONCE MORE NOW THE WORDS ARE IN: the writer may take eight seconds, and a Finish in them has the app speaking.
        const late = await deps.loadLedger(userId)
        if (sentMessages(late.log, late.chat, timezone).some(s => s.at > newest)) {
          await deps.unrecordSent(userId, today, decision.reserveAs)
          report.alreadySent++
          tell({ held: 'another_surface' })
          continue
        }
        text = written.text
        detail = { ...detailOf(decision), ...writtenDetail(written) }
        // THE MESSAGE GOES IN THE CHAT FIRST, so a tap always finds it there.
        messageId = await deps.insertChatMessage(userId, { content: text, moment: decision.kind, shortcut: decision.shortcut, chips: decision.chips, detail })
      } catch (err) {
        await deps.unrecordSent(userId, today, decision.reserveAs)
        throw err
      }

      let delivered = false
      for (const device of devices) {
        const outcome = await deps.send(device, { title: COACH_SENDER, body: text, moment: decision.kind, url: '/#/tab/chat', messageId })
        if (outcome === 'ok') delivered = true
        else if (outcome === 'gone') { await deps.dropSubscription(device.id); report.dropped++ }
        else report.failed++
      }
      // COUNTED ONLY WHEN SOMETHING ARRIVED. A send that failed everywhere gives its reservation back.
      if (delivered) {
        report.sent++
        const key = detail.by === 'coach' ? 'coach' : `fixed:${detail.why ?? 'unknown'}`
        report.written[key] = (report.written[key] ?? 0) + 1
        tell(decision)
        if (deps.recordMoment) {
          try { await deps.recordMoment(userId, decision.kind, messageId, detail) } catch (err) { console.warn('[reach-out] moment log not written (the table may not exist yet):', err) }
        }
      } else {
        await deps.deleteChatMessage(userId, messageId)
        await deps.unrecordSent(userId, today, decision.reserveAs)
      }
    } catch (err) {
      console.error('[reach-out] skipped one person this hour:', err)
      report.failed++
    }
  }
  return report
}
