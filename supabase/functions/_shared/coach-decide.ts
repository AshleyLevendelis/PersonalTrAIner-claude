// ===========================================================================
// GENERATED FILE — DO NOT EDIT.
//
// This is src/lib/coach-decide.ts, copied here by scripts/sync-shared-code.mjs so the edge
// functions (Deno, which cannot import from src/) run the SAME code the app
// does. Change the source, then run:
//
//     npm run sync:shared
//
// A hand edit here is overwritten by the next sync, and test:food-db-parity
// fails for as long as this file differs from what the script would write.
// ===========================================================================

// ---------------------------------------------------------------------------
// THE ONE DECISION: may the coach speak now, and about what?
//
// His brief of 22 Dec 2026, "Coach messages that actually coach" (docs/plans/coach-messages-that-coach.md): a real fact
// behind every message, at the right time, at most one waiting, or silence. This module is the whole of that decision
// for BOTH surfaces: the app calls it, and its copy in _shared/ is what the server calls. Never a second hand-kept copy.
//
// PURE. No imports and no clock: the time, the person's local date and minute, what was sent and every fact arrive as
// arguments, and the words arrive as a function (`say`). A finding whose sentence is null is not a candidate, so a
// message with no fact behind it cannot exist.
//
// ITS BASIS (CSCS): the order is safety, recovery, misses or a stall, progress, and it is the order below. A goal is
// most useful just before the session; one odd session is stated, never turned into an offer (the finding's own rule).
// ---------------------------------------------------------------------------

// ---- the limits --------------------------------------------------------------

/** "Everything else: about two or three a week". Three is the ceiling; silence is the normal result. */
export const OTHERS_PER_WEEK = 3
/** An `other` waits this long after any message, and for another day once two have gone today. */
export const OTHER_GAP_HOURS = 3
export const OTHER_MAX_IN_DAY = 2
/** The phone never outside 8am to 9pm on their clock. The open app may speak at any hour. */
export const PHONE_FROM_MINUTE = 8 * 60
export const PHONE_UNTIL_MINUTE = 21 * 60
/** A late trainer's heads-up goes from 8pm: the last hourly run before the phone falls silent. */
export const BEFORE_LATEST_START_MINUTE = 20 * 60
/** A usual time before 9am gets its heads-up the evening before. */
export const EARLY_TRAINER_BEFORE_MINUTE = 9 * 60
export const EVENING_BEFORE_FROM_MINUTE = 19 * 60
export const BEFORE_LEAD_MINUTES = 120
export const BEFORE_LATEST_MINUTES = 30
/** After a session: within three hours, else dropped and never sent next morning. */
export const AFTER_WITHIN_MS = 3 * 3_600_000
/** "Not logged yet": this long after a LEARNT usual time. */
export const NOT_LOGGED_AFTER_MINUTES = 240
export const COMEBACK_DAY = 3
/** Nine days hold a rest day for anybody who trains six days a week: it waits for one (sessionAhead). */
export const COMEBACK_LAST_DAY = 9
export const DOOR_OPEN_DAY = 14
export const DOOR_OPEN_LAST_DAY = 20
export const WELCOME_BACK_DAYS = 10
/** The same point about the same lift is not made twice inside this many days unless it changed. */
export const POINT_DAYS = 14
/** A personal best is news, not a template: one in any this many days, whichever message names it. */
export const BEST_EVERY_DAYS = 7
/** So is an accessory lift reaching the top of its range (a main lift's is said whenever it is new). */
export const SMALL_WIN_EVERY_DAYS = 7
/** One message about a session that is not logged in any this many days: asking after each one is nagging. */
export const NOT_LOGGED_EVERY_DAYS = 7
/** An `other` never this close before today's session: the note after it would be the second message in the hour. */
export const SESSION_CLOSE_MINUTES = 240
/** A set logged this recently means they are training now, or have only just stopped. */
export const TRAINING_NOW_MS = 60 * 60_000
/** A heads-up waits this long after any other message. */
export const BEFORE_GAP_MS = 60 * 60_000
/** The shapes a sentence may come in (coach-says.ts): the one used longest ago is taken, so never the last one's. */
export const SHAPES = 7
/** Usual times are learnt from this far back, from the newest this many sessions, and need this many. */
export const USUAL_LOOKBACK_DAYS = 56
export const USUAL_NEWEST = 8
export const USUAL_MIN_SAMPLES = 3
/**
 * A HABIT IS TIGHT: four sessions in five within an hour of the middle one. Three in three, four in four, seven in eight.
 * Chosen on 4,000 made-up people of each kind: somebody training at any hour of the day passes 0 to 2 times in 100 (it
 * was 17 to 55 with "half of them within 90 minutes", which called four scattered sessions a habit), and somebody within
 * 25 minutes or so of their hour passes 94 to 100 times.
 */
export const USUAL_SPREAD_MINUTES = 60
export const USUAL_SHARE = 0.8

// ---- dates -------------------------------------------------------------------
// Calendar arithmetic on YYYY-MM-DD in UTC, so no clock change can lose or repeat a day.

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
export type Weekday = typeof WEEKDAYS[number]

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  // Written from the parts: a date in, a date out, and no instant is ever read as anybody's day.
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

/** Whole days from `a` to `b`. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
}

export function weekdayOf(date: string): Weekday {
  return WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]
}

/** An instant on somebody's own clock. An unknown zone reads as UTC. */
export function localParts(ms: number, zone: string): { date: string; minute: number; second: number } {
  const format = (timeZone: string) => new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(ms))
  let parts: Intl.DateTimeFormatPart[]
  try { parts = format(zone) } catch { parts = format('UTC') }
  const get = (t: string) => parts.find(p => p.type === t)?.value ?? '00'
  return { date: `${get('year')}-${get('month')}-${get('day')}`, minute: (Number(get('hour')) % 24) * 60 + Number(get('minute')), second: Number(get('second')) }
}

// ---- the usual training time -------------------------------------------------

export type TrainingAnswer = 'morning' | 'lunchtime' | 'evening' | 'varies'
/** What an answer reads as, in local minutes; "it varies" is unknown. */
export const ANSWER_MINUTES: Record<TrainingAnswer, number | null> = { morning: 420, lunchtime: 750, evening: 1080, varies: null }
/** The one question's four answers, in the order shown. */
export const TRAINING_TIME_CHIPS: ReadonlyArray<{ chip: string; answer: TrainingAnswer }> = [
  { chip: 'Morning', answer: 'morning' }, { chip: 'Lunchtime', answer: 'lunchtime' },
  { chip: 'Evening', answer: 'evening' }, { chip: 'It varies', answer: 'varies' },
]

export interface UsualTime {
  min: number
  basis: 'learnt' | 'answer'
  /** Their newest sessions and their older ones disagree: good enough to time a heads-up by, never to say one is missing. */
  unsettled?: boolean
}
export type UsualByDay = Partial<Record<Weekday, UsualTime | null>>

export interface UsualResult {
  zone: string
  /** The date the time zone last changed, while older times are still standing in. */
  zoneSince: string | null
  usual: UsualByDay
}

export interface UsualInput {
  today: string
  zone: string
  /** One entry per logged session (plan or own workout): its date and when each WORKING set was ticked. */
  sessions: { date: string; setStamps: string[] }[]
  /** Cardio logs; only the day's planned session counts, so a walk to work never moves a gym time. */
  cardio?: { date: string; planned: boolean; startedAt?: string | null; completedAt?: string | null; minutes?: number | null }[]
  answer?: TrainingAnswer | null
  /** When they gave it (ISO). Only sessions after it can say otherwise: what they told the app last is what is true now. */
  answerAt?: string | null
  previous?: UsualResult | null
}

/** A stamp of exactly noon (UTC or local) is a past day typed in, never a time somebody trained. */
function isNoonStamp(ms: number, zone: string): boolean {
  const utc = localParts(ms, 'UTC')
  const local = localParts(ms, zone)
  return (utc.minute === 720 && utc.second === 0) || (local.minute === 720 && local.second === 0)
}

function sessionSample(date: string, setStamps: string[], zone: string): number | null {
  const times = setStamps.map(s => Date.parse(s)).filter(n => Number.isFinite(n)).sort((a, b) => a - b)
  // Three sets over ten minutes or more: a session told to the chat afterwards has one stamp for all of them, and one
  // logged in a go at bedtime has them seconds apart.
  if (times.length < 3 || times[times.length - 1] - times[0] < 10 * 60_000) return null
  if (times.some(t => isNoonStamp(t, zone))) return null
  if (times.some(t => localParts(t, zone).date !== date)) return null
  return localParts(times[0], zone).minute
}

function cardioSample(c: NonNullable<UsualInput['cardio']>[number], zone: string): number | null {
  if (!c.planned) return null
  const started = c.startedAt ? Date.parse(c.startedAt) : NaN
  const completed = c.completedAt ? Date.parse(c.completedAt) : NaN
  const raw = Number.isFinite(started) ? started : completed
  if (!Number.isFinite(raw) || isNoonStamp(raw, zone)) return null
  const at = Number.isFinite(started) ? started : completed - Math.max(0, Number(c.minutes) || 0) * 60_000
  const local = localParts(at, zone)
  return local.date === c.date ? local.minute : null
}

/** The middle of sessions that agree on a time, or null when they do not. */
function habitOf(minutes: number[]): number | null {
  const mid = median(minutes)
  return minutes.filter(m => Math.abs(m - mid) <= USUAL_SPREAD_MINUTES).length >= USUAL_SHARE * minutes.length ? mid : null
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2)
}

/** The part of the day each answer covers, in local minutes: a habit inside it is the same answer, said more exactly. */
const ANSWER_SPAN: Record<TrainingAnswer, readonly [number, number] | null> = { morning: [0, 720], lunchtime: [660, 900], evening: [960, 1440], varies: null }

interface Sample { date: string; min: number }
const isWeekend = (d: Weekday) => d === 'Saturday' || d === 'Sunday'
const sameGroup = (a: Weekday, b: Weekday) => isWeekend(a) === isWeekend(b)

/** The habit for a weekday in some sessions (newest first): that weekday's own, else its group's; null when too few or they do not agree. */
function habitFor(day: Weekday, samples: readonly Sample[]): { enough: boolean; min: number | null } {
  const sets = [samples.filter(s => weekdayOf(s.date) === day), samples.filter(s => sameGroup(weekdayOf(s.date), day))]
    .map(set => set.slice(0, USUAL_NEWEST).map(s => s.min)).filter(set => set.length >= USUAL_MIN_SAMPLES)
  return { enough: sets.length > 0, min: sets.map(habitOf).find(m => m !== null) ?? null }
}

/**
 * A NEW HOUR SHOWS WITHIN TWO OR THREE SESSIONS. The newest sessions of a group (Monday to Friday, or the weekend) that
 * agree with one another and are each more than an hour from what the older ones made usual for their own weekday are the
 * new hour, however many old sessions still outnumber them. Somebody who trains at six on Mondays and at noon on Tuesdays
 * has not changed: each is asked against its own weekday.
 */
function newHour(samples: readonly Sample[]): Sample[] {
  for (let k = samples.length - USUAL_MIN_SAMPLES; k >= 2; k--) {
    const run = samples.slice(0, k), older = samples.slice(k)
    if (habitOf(run.map(s => s.min)) === null) continue
    if (run.every(s => { const was = habitFor(weekdayOf(s.date), older).min; return was !== null && Math.abs(s.min - was) > USUAL_SPREAD_MINUTES })) return run
  }
  return []
}

/**
 * THE USUAL TRAINING TIME BY WEEKDAY: the median of the newest eight sessions on that weekday when there are three or
 * more and they agree, else of its group (Monday to Friday, or the weekend: one never answers for the other) when those
 * agree, else unknown: it varies. With fewer than three in both, their own answer, else unknown.
 *
 * THEIR LAST WORD WINS (23 Dec 2026: told "evenings", the app went on by six weeks of 6am and asked after a session that
 * was not due for eight hours, six times running): an answer is overruled only by sessions after it. And with no answer the
 * newest sessions win (newHour). While new and old disagree the time is `unsettled`: never used to say a session is missing.
 */
export function usualTimes(input: UsualInput): UsualResult {
  const { today, zone, previous } = input
  let zoneSince = previous ? (previous.zone !== zone ? today : previous.zoneSince) : null
  if (zoneSince && daysBetween(zoneSince, today) > USUAL_LOOKBACK_DAYS) zoneSince = null

  const byDate = new Map<string, number>()
  const add = (date: string, minute: number | null) => {
    if (minute === null) return
    const age = daysBetween(date, today)
    if (age < 0 || age > USUAL_LOOKBACK_DAYS) return
    // After a zone change only the sessions since it are learnt from: 7am at home is 7am abroad, not 2am.
    if (zoneSince && date <= zoneSince) return
    const had = byDate.get(date)
    if (had === undefined || minute < had) byDate.set(date, minute)
  }
  for (const s of input.sessions) add(s.date, sessionSample(s.date, s.setStamps, zone))
  for (const c of input.cardio ?? []) add(c.date, cardioSample(c, zone))

  const all = [...byDate].map(([date, min]) => ({ date, min })).sort((a, b) => b.date.localeCompare(a.date))
  const answered = input.answer ? ANSWER_MINUTES[input.answer] : null
  const span = input.answer ? ANSWER_SPAN[input.answer] : null
  const told = input.answer && input.answerAt ? localParts(Date.parse(input.answerAt), zone) : null
  const sinceTold = told ? all.filter(s => s.date > told.date || (s.date === told.date && s.min > told.minute)) : all
  const usual: UsualByDay = {}
  const groups = (['Monday', 'Saturday'] as const).map(g => { const mine = sinceTold.filter(s => sameGroup(weekdayOf(s.date), g)); return { mine, run: newHour(mine) } })
  for (const day of WEEKDAYS) {
    const { mine, run } = groups[isWeekend(day) ? 1 : 0]
    const learnt = habitFor(day, run.length >= USUAL_MIN_SAMPLES ? run : mine)
    if (run.length === 2) {
      usual[day] = { min: median(run.map(s => s.min)), basis: 'learnt', unsettled: true }
    } else if (learnt.enough) {
      // Either of the last two sessions away from its own weekday's hour: it is not settled.
      const odd = learnt.min !== null && mine.slice(0, 2).some(s => { const own = habitFor(weekdayOf(s.date), run.length ? run : mine).min; return own !== null && Math.abs(s.min - own) > USUAL_SPREAD_MINUTES })
      usual[day] = learnt.min === null ? null : { min: learnt.min, basis: 'learnt', ...(odd ? { unsettled: true } : {}) }
    } else {
      // "Morning", said by somebody whose logs already say ten past six, is ten past six.
      const before = told && span ? habitFor(day, all).min : null
      const stood = zoneSince ? previous?.usual[day] ?? null : null
      usual[day] = before !== null && before >= span![0] && before < span![1] ? { min: before, basis: 'learnt' }
        : stood?.basis === 'learnt' && !told ? stood : answered === null ? null : { min: answered, basis: 'answer' }
    }
  }
  return { zone, zoneSince, usual }
}

// ---- messages ----------------------------------------------------------------

export const KINDS = ['before', 'after', 'other', 'comeback', 'door_open', 'ask_time', 'birthday', 'red_flag_checkin', 'welcome_back', 'plan_done'] as const
export type Kind = typeof KINDS[number]

/** The facts, in the order one outranks another. */
export const FACT_ORDER = [
  'short_nights', 'raised_rhr', 'class_clash', 'too_hard', 'short_set', 'easy_ran_hard', 'stuck_lift', 'not_logged',
  'all_top', 'new_best', 'run_done', 'before_session', 'run_ahead', 'week', 'block_done', 'protein_low', 'plan_done',
] as const
export type FactId = typeof FACT_ORDER[number]
export type FindingId = FactId | 'welcome_back' | 'birthday' | 'comeback' | 'door_open' | 'ask_time' | 'red_flag_checkin'

export interface Finding {
  id: FindingId
  kind: Kind
  /** What it is about ('bench-press', 'lapse'): with `id` it is the point. */
  subject: string
  /** What would make the same point news again (the weight, the record, the week). */
  state: string
  /** The session date it is about. A `before` and an `after` cannot go without it. */
  forDate?: string
  /** For an `after`: when the session finished, epoch ms. */
  at?: number
  data?: Record<string, unknown>
  chips?: string[]
  shortcut?: 'exercise' | 'nutrition' | null
  /** False for a note that asks nothing. Absent reads as asking, which holds more back. */
  asks?: boolean
  /** Other points its words make (the Saturday week names a best and one lift): said with it, and none may be said already. */
  also?: PointMade[]
  /** A small win (an accessory at the top of its range): one a week at most. */
  small?: boolean
  /** Which of its sentence's shapes to say it in; `decide` sets it. */
  shape?: number
}

/** One point and what would make it news again. */
export interface PointMade { point: string; state: string }

/** The sentence for a finding in its `shape`, or null when its facts do not make one (with none in any shape it is not a candidate). */
export type Say = (finding: Finding) => string | null

/** What is kept about one unprompted message, on the chat row and in the moment log. */
export interface MomentDetail {
  by?: 'coach' | 'fixed'
  why?: string
  finding?: string
  point?: string
  state?: string
  for_date?: string
  asks?: boolean
  also?: PointMade[]
  shape?: number
}

/** One message already sent, on either surface. */
export interface Sent {
  /** Null for a message from before this decision: it counts for the gap and nothing else. */
  kind: Kind | null
  point?: string
  state?: string
  forDate?: string
  asks?: boolean
  also?: PointMade[]
  shape?: number
  at: number
  /** The local date it was sent. */
  date: string
  answeredAt: number | null
}

export interface LedgerLike { moment: string; chat_message_id?: string | null; sent_at: string; answered_at?: string | null; detail?: MomentDetail | null }
export interface ChatLike { id: string; created_at: string; action_data?: { source?: string; moment?: string; detail?: MomentDetail | null; chips?: unknown } | null }

const kindOf = (moment: string): Kind | null => ((KINDS as readonly string[]).includes(moment) ? moment as Kind : null)

/**
 * EVERY MESSAGE SENT, the moment log and the chat's own rows together, one per message. The log survives "Clear chat";
 * the chat row carries the detail on a database without the column, and stands for a log row that was never written.
 */
export function sentMessages(log: LedgerLike[], chat: ChatLike[], zone: string): Sent[] {
  const rows = new Map(chat.filter(c => c.action_data?.source === 'reminder').map(c => [c.id, c]))
  // ITS BUTTONS ARE GONE FROM THE CHAT ROW: they tapped one. That is an answer even where the log's row was never written.
  const tapped = (c: ChatLike | undefined) => (c?.action_data?.detail && Array.isArray(c.action_data.chips) && c.action_data.chips.length === 0 ? c.created_at : null)
  const one = (moment: string, at: string, answered: string | null | undefined, detail: MomentDetail | null | undefined): Sent => {
    const ms = Date.parse(at)
    const answeredAt = answered ? Date.parse(answered) : NaN
    return {
      kind: kindOf(moment), point: detail?.point, state: detail?.state, forDate: detail?.for_date, asks: detail?.asks, also: detail?.also, shape: detail?.shape,
      at: ms, date: localParts(ms, zone).date, answeredAt: Number.isFinite(answeredAt) ? answeredAt : null,
    }
  }
  const out: Sent[] = []
  for (const r of log) {
    if (!Number.isFinite(Date.parse(r.sent_at))) continue
    const row = r.chat_message_id ? rows.get(r.chat_message_id) : undefined
    if (row) rows.delete(row.id)
    out.push(one(r.moment, r.sent_at, r.answered_at ?? tapped(row), r.detail ?? row?.action_data?.detail))
  }
  for (const c of rows.values()) {
    if (!Number.isFinite(Date.parse(c.created_at))) continue
    out.push(one(c.action_data?.moment ?? '', c.created_at, tapped(c), c.action_data?.detail))
  }
  return out.sort((a, b) => a.at - b.at)
}

export const pointOf = (f: Pick<Finding, 'id' | 'subject'>): string => `${f.subject}/${f.id}`

/** Made in the last fortnight, and nothing about it has changed. */
export function pointSaid(sent: Sent[], point: string, state: string, today: string): boolean {
  return sent.some(s => daysBetween(s.date, today) < POINT_DAYS
    && [{ point: s.point, state: s.state }, ...(Array.isArray(s.also) ? s.also : [])].some(p => p?.point === point && p.state === state))
}

const pointsOf = (s: { point?: string; also?: PointMade[] }) => [s.point, ...(Array.isArray(s.also) ? s.also : []).map(p => p?.point)]
/** Does a message, or a finding, name a personal best? */
const namesABest = (s: { point?: string; also?: PointMade[] }) => pointsOf(s).some(p => p?.endsWith('/new_best'))

/**
 * THE ORDER TO TRY A SENTENCE'S SHAPES IN: the one never used, else used longest ago, about this kind of finding. So the
 * same shape never comes twice running, with no chance in it: the same history gives the same words on both surfaces.
 */
export function shapeOrder(sent: Sent[], id: FindingId): number[] {
  const lastUsed = (k: number) => sent.reduce((at, s, i) => (s.point?.endsWith(`/${id}`) && (s.shape ?? 0) === k ? i : at), -1)
  return Array.from({ length: SHAPES }, (_, k) => k).sort((a, b) => lastUsed(a) - lastUsed(b) || a - b)
}

// ---- a session they deleted ----------------------------------------------------

/**
 * A SESSION THEY DELETED IS NOT ASKED ABOUT THE NEXT MORNING. Deleting one takes its row (his 29 Nov ruling), so nothing
 * else says it was on purpose: the date is kept in the profile's live settings, `deleted_sessions`, which both surfaces
 * already read. No column, nothing about what was in it, and gone after a week.
 */
export function withSessionDeleted(switches: Record<string, unknown>, date: string, today: string, undone = false): Record<string, unknown> {
  const kept = deletedDates(switches).filter(d => d !== date && daysBetween(d, today) < 7)
  return { ...switches, deleted_sessions: undone ? kept : [...kept, date] }
}
const deletedDates = (switches: Record<string, unknown>): string[] =>
  (Array.isArray(switches.deleted_sessions) ? switches.deleted_sessions : []).filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))

// ---- the days a plan was paused --------------------------------------------------

/**
 * A PAUSE THEY CHOSE IS NOT A LAPSE. The profile holds only the pause that is running, so resuming one used to turn its
 * days into missed sessions and quiet weeks: "the door is open" and "it's been two weeks", twenty-six minutes apart, for
 * somebody who had said they would be away. Each finished pause is kept in the profile's live settings
 * (`paused_spans`, no column), from its first day up to the day they resumed, which counts as an ordinary day again.
 */
export interface PausedSpan { from: string; to: string }
/** Longer than anything here looks back. */
const PAUSES_KEPT_DAYS = 120
export function pausedSpans(switches: Record<string, unknown>): PausedSpan[] {
  const ok = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
  return (Array.isArray(switches.paused_spans) ? switches.paused_spans : [])
    .filter((p): p is PausedSpan => ok((p as PausedSpan | null)?.from) && ok((p as PausedSpan).to) && (p as PausedSpan).from < (p as PausedSpan).to)
}
export function withPauseEnded(switches: Record<string, unknown>, from: string, today: string): Record<string, unknown> {
  const kept = pausedSpans(switches).filter(p => p.from !== from && daysBetween(p.to, today) <= PAUSES_KEPT_DAYS)
  return { ...switches, paused_spans: from < today ? [...kept, { from, to: today }] : kept }
}
/** The pause is running again (a resume that could not finish): its days are the running pause's, not a finished one's. */
export const withPauseRunning = (switches: Record<string, unknown>, from: string): Record<string, unknown> =>
  (pausedSpans(switches).some(p => p.from === from) ? { ...switches, paused_spans: pausedSpans(switches).filter(p => p.from !== from) } : switches)
export const inPause = (date: string, spans: readonly PausedSpan[]): boolean => spans.some(p => date >= p.from && date < p.to)
/** Whole days from `a` to `b`, the paused ones left out. */
export function daysCounted(a: string, b: string, spans: readonly PausedSpan[]): number {
  let n = 0
  for (let d = addDays(a, 1); d <= b; d = addDays(d, 1)) if (!inPause(d, spans)) n++
  return n
}

// ---- one unanswered stops everything -----------------------------------------

const HOLDS_BACK: ReadonlyArray<Kind> = ['before', 'after', 'other', 'comeback', 'door_open', 'ask_time', 'birthday', 'plan_done']
/** These go even over an unanswered message: the two lapse messages, the welcome when they come back, a red flag's check-in. */
const GOES_ANYWAY: ReadonlyArray<Kind> = ['comeback', 'door_open', 'welcome_back', 'red_flag_checkin']

export interface Activity { lastUserMessageAt: number | null; lastTrainedAt: number | null }

/** Answered: they tapped it, wrote anything, or trained, at any time after it was sent. Seeing it is not answering. */
export function isAnswered(s: Sent, a: Activity): boolean {
  return s.answeredAt !== null || (a.lastUserMessageAt !== null && a.lastUserMessageAt > s.at) || (a.lastTrainedAt !== null && a.lastTrainedAt > s.at)
}

export function isBlocked(sent: Sent[], activity: Activity, next: Kind): boolean {
  if (GOES_ANYWAY.includes(next)) return false
  // ONE UNANSWERED STOPS EVERYTHING, a note that asked nothing included (his rule as written).
  const newest = sent.filter(s => s.kind !== null && HOLDS_BACK.includes(s.kind))
    .reduce<Sent | null>((best, s) => (!best || s.at > best.at ? s : best), null)
  return !!newest && !isAnswered(newest, activity)
}

// ---- the lapse ---------------------------------------------------------------

/**
 * THE FIRST PLANNED SESSION THAT WENT BY WITH NOTHING LOGGED since they last logged anything; quiet days are counted
 * from it, that day included. Trained Friday, nothing on Monday: the comeback is Thursday. `planned` is their past
 * session dates as they left them (no rest, moved-away or swapped days; none while paused or after the plan).
 */
export function lapseStart(planned: string[], lastActivityDate: string | null, today: string): string | null {
  return planned.filter(d => d < today && (lastActivityDate === null || d > lastActivityDate)).sort()[0] ?? null
}

// ---- the decision ------------------------------------------------------------

export interface DaySlot {
  /** A session is planned that day, as they left it. */
  session: boolean
  /** Something is logged for it: a set, the planned cardio, a finish. */
  logged: boolean
}

export interface DecideState {
  /** 'chat' is the app, open now; 'phone' is the server reaching a shut one. */
  surface: 'chat' | 'phone'
  now: number
  /** Their local date and minutes since midnight. */
  today: string
  minute: number
  usual: UsualByDay
  /** Yesterday to tomorrow at least. */
  days: Record<string, DaySlot | undefined>
  findings: Finding[]
  /** When the findings were worked out (the packet's `at`); null or absent when they are read now. */
  factsAt?: number | null
  sent: Sent[]
  activity: Activity
  lastActivityDate: string | null
  /** Past planned session dates, at least three weeks back. */
  plannedPast: string[]
  /** The profile's `notification_switches` as stored. */
  switches: Record<string, unknown>
  paused?: boolean
  /** He is waiting for a GP (gp-hold.ts): nothing about a session, a lift or the plan goes, whatever facts were sent ahead. */
  gpHeld?: boolean
  planEnded?: boolean
  /** An offer in the chat is still waiting for its tap. */
  openOffer?: boolean
  /** The first-run introduction is behind them. */
  introDone?: boolean
  /** The training-time question has been asked or answered. */
  trainingTimeAsked?: boolean
  birthdayToday?: boolean
  /** The red flag's one "how are you?", when the app says it is due. */
  redFlagCheckIn?: Finding | null
  /** Eating very little, or a health turn in the chat: no food message. */
  foodQuiet?: boolean
  /** No phone or browser of theirs takes notifications: the open app is the only place a heads-up can reach them. */
  noPhone?: boolean
  /** Today's session is over: finished, or its last planned set logged. */
  sessionDone?: boolean
}

export interface Message {
  kind: Kind
  finding: FindingId
  point: string
  state: string
  forDate: string | null
  text: string
  chips: string[]
  shortcut: 'exercise' | 'nutrition' | null
  asks: boolean
  also?: PointMade[]
  shape: number
  /** The finding it says, in that shape: what the coach's own version is written from. */
  fact: Finding
  /** The `moment` to reserve in coach_notifications_sent, so two surfaces cannot both send it. */
  reserveAs: string
}

export type Silent =
  | 'quiet_hours' | 'red_flag' | 'paused' | 'plan_ended' | 'open_offer' | 'gone_quiet' | 'nothing'
  | 'switched_off' | 'frequency' | 'app_only' | 'food_quiet' | 'stale' | 'not_time' | 'had_one' | 'week_full'
  | 'too_soon' | 'before_due' | 'said' | 'no_sentence' | 'unanswered' | 'had_a_best' | 'deleted' | 'session_ahead' | 'session_close'

export type Decision = Message | { silent: Silent }

/** What is kept about a message that goes, beside who wrote it. */
export function detailOf(m: Message): MomentDetail {
  return { finding: m.finding, point: m.point, state: m.state, ...(m.forDate ? { for_date: m.forDate } : {}), asks: m.asks, ...(m.also?.length ? { also: m.also } : {}), ...(m.shape ? { shape: m.shape } : {}) }
}

/** The stored switches each message answers to: off if any is off. */
const SWITCHES: Partial<Record<FindingId, string[]>> = {
  short_nights: ['workout_today'], raised_rhr: ['workout_today'], before_session: ['workout_today'], class_clash: ['load_clash'],
  short_set: ['session_feel'], easy_ran_hard: ['session_feel'], new_best: ['session_feel'], all_top: ['session_feel'],
  too_hard: ['pattern_spotted'], stuck_lift: ['pattern_spotted'], not_logged: ['session_not_logged', 'missed_yesterday'],
  run_ahead: ['workout_today'], run_done: ['session_feel'],
  week: ['week_review'], block_done: ['block_review'], plan_done: ['block_review'], protein_low: ['protein_short'],
  comeback: ['comeback'], door_open: ['door_open'],
}

/** Read on the phone while the app is open, never stored, never the server's (his 26 Nov ruling). */
const APP_ONLY: ReadonlyArray<FindingId> = ['short_nights', 'raised_rhr']
/** Findings about a lift: dropped when something was logged after they were worked out (another phone knows more). */
const ABOUT_A_LIFT: ReadonlyArray<FindingId> = ['short_set', 'stuck_lift', 'new_best', 'all_top', 'before_session', 'block_done', 'week']
const SHORT_LIVED: ReadonlyArray<FindingId> = ['too_hard', 'protein_low']

function isStale(f: Finding, s: DecideState): boolean {
  if (s.factsAt === undefined || s.factsAt === null) return false
  // ONLY WHAT THE PHONE SENT AHEAD GOES STALE. The lapse messages and "not logged" are read now, by the run itself: without
  // this, "the door is open" (day 14) was dropped as older than the fortnight-old packet, so it never reached a shut app.
  if (f.id === 'not_logged' || !(FACT_ORDER as readonly string[]).includes(f.id)) return false
  const age = s.now - s.factsAt
  if (age > 14 * 86_400_000 || (SHORT_LIVED.includes(f.id) && age > 3 * 86_400_000)) return true
  return ABOUT_A_LIFT.includes(f.id) && s.activity.lastTrainedAt !== null && s.activity.lastTrainedAt > s.factsAt
}

/** The minutes of TODAY in which a heads-up for that date may go, or null when today is not its day. */
function beforeWindow(forDate: string, s: DecideState): [number, number] | null {
  const usual = s.usual[weekdayOf(forDate)] ?? null
  // NOTHING ELSE CAN REACH THEM: whenever the app is open that day, up to the first set (unlogged(), asked by the caller).
  if (forDate === s.today && s.surface === 'chat' && s.noPhone) return [0, 24 * 60]
  if (forDate === s.today && usual && usual.min >= EARLY_TRAINER_BEFORE_MINUTE) {
    // Never later than the last hour the phone may speak: somebody who trains at a quarter to eleven at night heard nothing.
    return [Math.max(Math.min(usual.min - BEFORE_LEAD_MINUTES, BEFORE_LATEST_START_MINUTE), PHONE_FROM_MINUTE), usual.min - BEFORE_LATEST_MINUTES]
  }
  // An early trainer, or a time not known: the evening before, which assumes nothing about what has happened.
  if (forDate === addDays(s.today, 1) && (!usual || usual.min < EARLY_TRAINER_BEFORE_MINUTE)) {
    return [EVENING_BEFORE_FROM_MINUTE, PHONE_UNTIL_MINUTE - 1]
  }
  return null
}

function unlogged(date: string | undefined, s: DecideState): boolean {
  const day = date ? s.days[date] : undefined
  return !!day && day.session && !day.logged && !inPause(date!, pausedSpans(s.switches))
}

/**
 * TODAY'S SESSION IS CLOSE, OR UNDER WAY: from four hours before the usual time until it is logged, or somebody whose hour
 * is not known has just opened the app. An `other` now would be the first of two messages in the hour.
 */
function sessionClose(s: DecideState): boolean {
  if (!s.sessionDone && s.activity.lastTrainedAt !== null && s.now - s.activity.lastTrainedAt < TRAINING_NOW_MS) return true
  if (!unlogged(s.today, s)) return false
  const usual = s.usual[weekdayOf(s.today)]
  if (!usual || usual.unsettled) return s.surface === 'chat'
  return s.minute >= usual.min - SESSION_CLOSE_MINUTES && s.minute < usual.min + NOT_LOGGED_AFTER_MINUTES
}

/** Today's session may still be coming: its usual time is not past, or not known and the day is not over. */
function sessionAhead(s: DecideState): boolean {
  const usual = s.usual[weekdayOf(s.today)]
  return unlogged(s.today, s) && (!usual || s.minute <= usual.min)
}

const within = (m: number, from: number, until: number) => m >= from && m < until

/** Is this the finding's time? */
function inTime(f: Finding, s: DecideState): boolean {
  // Known only while the app is open, before the session. Where the evening's heads-up has already gone it is an `other`.
  if (APP_ONLY.includes(f.id)) return f.forDate === s.today && unlogged(f.forDate, s) && (f.kind === 'before' || s.sent.some(m => m.kind === 'before' && m.forDate === s.today))
  if (GOES_ANYWAY.includes(f.kind) || f.kind === 'birthday' || f.kind === 'ask_time') return true
  if (f.kind === 'after') return f.at !== undefined && s.now >= f.at && s.now - f.at <= AFTER_WITHIN_MS
  if (f.kind === 'before') {
    if (!unlogged(f.forDate, s) || s.sent.some(m => m.kind !== null && s.now - m.at < BEFORE_GAP_MS)) return false
    const w = beforeWindow(f.forDate!, s)
    return !!w && s.minute >= w[0] && s.minute <= w[1]
  }
  if (f.id === 'not_logged') {
    if (!unlogged(f.forDate, s)) return false
    if (f.forDate === addDays(s.today, -1)) return within(s.minute, 10 * 60, 20 * 60)
    // Today's only from a LEARNT time: an answer or a guess never assumes the session has been missed.
    const usual = s.usual[weekdayOf(s.today)]
    return f.forDate === s.today && !!usual && usual.basis === 'learnt' && !usual.unsettled
      && s.minute >= usual.min + NOT_LOGGED_AFTER_MINUTES && s.minute < PHONE_UNTIL_MINUTE
  }
  // THE WEEK IS SAID WHEN IT IS OVER: Saturday, or Sunday, and never with that day's session still to come.
  if (f.id === 'week') return isWeekend(weekdayOf(s.today)) && !unlogged(s.today, s) && within(s.minute, 12 * 60, 20 * 60)
  if (f.kind === 'plan_done') return !!f.forDate && s.today >= f.forDate && within(s.minute, 10 * 60, 20 * 60)
  if (f.id === 'protein_low') return within(s.minute, 17 * 60, 20 * 60)
  return within(s.minute, 12 * 60, 20 * 60)
}

type Run = DecideState & { say: Say }

/** A small win stands behind a best; everything else is the list's own order. */
const rank = (f: Finding) => FACT_ORDER.indexOf(f.id as FactId) + (f.small ? 1.5 : 0)

/** Everything about a finding but the hour, the week's room and the unanswered message. */
function eligible(f: Finding, s: Run): { text: string; shape: number } | { no: Silent } {
  if ((SWITCHES[f.id] ?? []).some(key => s.switches[key] === false)) return { no: 'switched_off' }
  // "Around my sessions" is the stored `light`; one the app turned down itself was never their choice.
  if (f.kind === 'other' && s.switches.frequency === 'light' && !s.switches.frequency_dropped_at) return { no: 'frequency' }
  if (APP_ONLY.includes(f.id) && s.surface !== 'chat') return { no: 'app_only' }
  if (f.id === 'protein_low' && s.foodQuiet) return { no: 'food_quiet' }
  if (isStale(f, s)) return { no: 'stale' }
  if (f.id === 'not_logged' && f.forDate && deletedDates(s.switches).includes(f.forDate)) return { no: 'deleted' }
  if (f.id === 'comeback' && sessionAhead(s)) return { no: 'session_ahead' }
  if (f.kind === 'before' || f.kind === 'after') {
    if (!f.forDate) return { no: 'not_time' }
    if (s.sent.some(m => m.kind === f.kind && m.forDate === f.forDate)) return { no: 'had_one' }
  }
  if ([{ point: pointOf(f), state: f.state }, ...(f.also ?? [])].some(p => pointSaid(s.sent, p.point, p.state, s.today))) return { no: 'said' }
  if (namesABest({ point: pointOf(f), also: f.also }) && s.sent.some(m => namesABest(m) && daysBetween(m.date, s.today) < BEST_EVERY_DAYS)) return { no: 'had_a_best' }
  if (f.id === 'not_logged' && s.sent.some(m => m.point?.endsWith('/not_logged') && daysBetween(m.date, s.today) < NOT_LOGGED_EVERY_DAYS)) return { no: 'said' }
  if (f.id === 'week' && s.sent.some(m => m.point?.endsWith('/week') && daysBetween(m.date, s.today) < 6)) return { no: 'had_one' }
  if (f.id === 'plan_done' && s.sent.some(m => m.kind === 'plan_done')) return { no: 'had_one' }
  if (f.small && s.sent.some(m => m.point?.endsWith(`/${f.id}`) && daysBetween(m.date, s.today) < SMALL_WIN_EVERY_DAYS)) return { no: 'said' }
  for (const shape of shapeOrder(s.sent, f.id)) {
    const text = s.say({ ...f, shape })
    if (text) return { text, shape }
  }
  return { no: 'no_sentence' }
}

/** A heads-up that can still go later today: an `other` now would leave it waiting behind an unanswered message. */
function beforeStillToCome(s: Run): boolean {
  return s.findings.some(f => {
    if (f.kind !== 'before' || !unlogged(f.forDate, s)) return false
    const w = APP_ONLY.includes(f.id) ? (f.forDate === s.today ? [0, 24 * 60] : null) : beforeWindow(f.forDate!, s)
    return !!w && s.minute <= w[1] && 'text' in eligible(f, s)
  })
}

function otherHasRoom(f: Finding, s: Run): Silent | null {
  const others = s.sent.filter(m => m.kind === 'other')
  if (others.some(m => m.date === s.today)) return 'had_one'
  if (others.filter(m => daysBetween(m.date, s.today) < 7).length >= OTHERS_PER_WEEK) return 'week_full'
  if (s.sent.some(m => s.now - m.at < OTHER_GAP_HOURS * 3_600_000) || s.sent.filter(m => m.date === s.today).length >= OTHER_MAX_IN_DAY) return 'too_soon'
  // How they slept can only be said now, before today's session; training then answers it, so this evening's may still go.
  if (APP_ONLY.includes(f.id)) return null
  return beforeStillToCome(s) ? 'before_due' : sessionClose(s) ? 'session_close' : null
}

const own = (id: Exclude<FindingId, FactId>, subject: string, state: string, more: Partial<Finding> = {}): Finding =>
  ({ id, kind: id as Kind, subject, state, asks: false, ...more })

function asMessage(f: Finding, text: string, shape = 0): Message {
  return {
    kind: f.kind, finding: f.id, point: pointOf(f), state: f.state, forDate: f.forDate ?? null, text,
    chips: f.chips ?? ['Got it'], shortcut: f.shortcut ?? null, asks: f.asks !== false, ...(f.also?.length ? { also: f.also } : {}), shape, fact: { ...f, shape },
    reserveAs: (f.kind === 'before' || f.kind === 'after') && f.forDate ? `${f.kind}:${f.forDate}` : f.kind,
  }
}

/** What may still be said to him unasked while he waits for a GP: food, his birthday, and "how are you?" after a red flag. */
const WHILE_HELD: ReadonlyArray<FindingId> = ['protein_low', 'birthday', 'red_flag_checkin']
export const mayGoWhileHeld = (f: Pick<Finding, 'id'>): boolean => WHILE_HELD.includes(f.id)

/** The one message to send now, or why there is none. */
export function decide(given: DecideState, say: Say): Decision {
  const state: DecideState = given.gpHeld ? { ...given, findings: given.findings.filter(mayGoWhileHeld), plannedPast: [], planEnded: false } : given
  const s = { ...state, say }
  // A red flag's check-in is outside every rule here: it is not a cheerful message.
  if (s.redFlagCheckIn && s.surface === 'chat') {
    const text = say(s.redFlagCheckIn)
    if (text) return asMessage(s.redFlagCheckIn, text)
  }
  if (s.surface === 'phone' && !within(s.minute, PHONE_FROM_MINUTE, PHONE_UNTIL_MINUTE)) return { silent: 'quiet_hours' }
  const quietUntil = typeof s.switches.quiet_until === 'string' ? Date.parse(s.switches.quiet_until) : NaN
  if (Number.isFinite(quietUntil) && s.now < quietUntil) return { silent: 'red_flag' }
  if (s.paused) return { silent: 'paused' }
  if (s.openOffer && s.surface === 'chat') return { silent: 'open_offer' }
  const spans = pausedSpans(s.switches)
  const start = lapseStart(s.plannedPast.filter(d => !inPause(d, spans)), s.lastActivityDate, s.today)
  const lapseDay = start ? daysCounted(start, s.today, spans) : 0
  const sinceLog = (kind: Kind) => s.sent.filter(m => m.kind === kind && (s.lastActivityDate === null || m.date > s.lastActivityDate))
  const door = sinceLog('door_open').pop()
  const wrote = s.activity.lastUserMessageAt
  // THEN SILENCE: after "the door is open" until they train or write; and from day 14 of a lapse they have not written in.
  const goneQuiet = door ? !(wrote !== null && wrote > door.at)
    : lapseDay >= DOOR_OPEN_DAY && !(wrote !== null && wrote >= s.now - daysBetween(start!, s.today) * 86_400_000)

  // A FINISHED PLAN HAS ONE THING LEFT TO SAY, once: what it did and what comes next (kind `plan_done`). Never to somebody
  // who stopped weeks before its end: two quiet weeks, then silence, comes first.
  if (s.planEnded) {
    if (goneQuiet) return { silent: 'gone_quiet' }
    const f = s.findings.find(x => x.id === 'plan_done')
    const e = f ? eligible(f, s) : null
    if (!f || !e || !('text' in e) || !inTime(f, s) || isBlocked(s.sent, s.activity, f.kind)) return { silent: 'plan_ended' }
    return asMessage(f, e.text, e.shape)
  }

  let candidates: Finding[] = []
  if (s.surface === 'chat' && s.lastActivityDate && sinceLog('welcome_back').length === 0) {
    const days = daysBetween(s.lastActivityDate, s.today)
    if (daysCounted(s.lastActivityDate, s.today, spans) >= WELCOME_BACK_DAYS) candidates.push(own('welcome_back', 'lapse', s.lastActivityDate, { data: { days } }))
  }
  if (s.surface === 'chat' && s.birthdayToday && !s.sent.some(m => m.kind === 'birthday' && daysBetween(m.date, s.today) < 300)) {
    candidates.push(own('birthday', 'them', s.today.slice(0, 4)))
  }
  if (start && lapseDay >= COMEBACK_DAY && lapseDay <= COMEBACK_LAST_DAY && sinceLog('comeback').length === 0) {
    candidates.push(own('comeback', 'lapse', start, { shortcut: 'exercise' }))
  }
  if (start && lapseDay >= DOOR_OPEN_DAY && lapseDay <= DOOR_OPEN_LAST_DAY && !door) candidates.push(own('door_open', 'lapse', start))
  if (s.surface === 'chat' && s.introDone && !s.trainingTimeAsked && !Object.values(s.usual).some(u => !!u)
    && !s.sent.some(m => m.kind === 'ask_time')) {
    candidates.push(own('ask_time', 'coach', 'once', { asks: true, chips: TRAINING_TIME_CHIPS.map(c => c.chip) }))
  }
  if (!goneQuiet) {
    candidates.push(...s.findings.filter(f => (FACT_ORDER as readonly string[]).includes(f.id))
      .filter(f => f.id !== 'plan_done')
      // THE NOTE ABOUT THE SESSION JUST DONE ALWAYS WINS: anything else can be said another day.
      .sort((a, b) => Number(b.kind === 'after') - Number(a.kind === 'after') || rank(a) - rank(b)))
  }

  if (s.gpHeld) candidates = candidates.filter(mayGoWhileHeld)

  // THE WELCOME BACK IS NEVER FOLLOWED STRAIGHT AWAY: it is outside the block, but "never stack a second" holds.
  const justWelcomed = s.sent.some(m => m.kind === 'welcome_back' && s.now - m.at < OTHER_GAP_HOURS * 3_600_000 && !isAnswered(m, s.activity))

  let why: Silent | null = null
  for (const f of candidates) {
    const e = eligible(f, s)
    const no: Silent | null = 'no' in e ? e.no
      : !inTime(f, s) ? 'not_time'
        : justWelcomed ? 'too_soon'
          : (f.kind === 'other' ? otherHasRoom(f, s) : null)
          ?? (isBlocked(s.sent, s.activity, f.kind) ? 'unanswered' : null)
    if (!no && 'text' in e) return asMessage(f, e.text, e.shape)
    why ??= no
  }
  return { silent: why ?? (goneQuiet ? 'gone_quiet' : 'nothing') }
}
