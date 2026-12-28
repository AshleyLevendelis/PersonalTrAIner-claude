// ---------------------------------------------------------------------------
// THE APP'S SIDE OF THE COACH'S MESSAGES (his brief of 22 Dec 2026, "Coach messages that actually coach";
// docs/plans/coach-messages-that-coach.md step 7). One turn, run whenever the app is open and something changed:
//
//   read the log, the plan and what was already said -> work out the facts (coach-findings.ts) -> send them ahead for
//   the server (coach-packet.ts) -> ask the one decision (coach-decide.ts) -> reserve, write, keep.
//
// It is the same code the simulation runs (scripts/coach-month), so the months read are the shipped app's. It is loaded
// only after the chat is on screen: opening the app never waits on it.
//
// A FAILED READ IS SILENCE, never "they did not train": every read here throws, and the turn says nothing and sends
// nothing. A write that fails takes its reservation back and is tried again at the next turn.
//
// WHAT WAS READ IS KEPT FOR THE VISIT (23 Dec 2026): the log is read once (coach-log.ts), again only when `readKey` says
// something may have changed, and the facts are worked out again only when what they are made of did. A turn that finds
// nothing new, every ten minutes, asks only what was said and whether they wrote.
// ---------------------------------------------------------------------------
import { onEasyWalks } from './gp-hold'
import { isOwnNumber } from './circuit-sets'
import { supabase } from './supabase'
import {
  decide, detailOf, sentMessages, usualTimes, localParts, addDays, weekdayOf, daysBetween, isAnswered, OTHERS_PER_WEEK,
  type DecideState, type Finding, type Sent, type Silent, type UsualResult, type TrainingAnswer, type ChatLike, type LedgerLike, type MomentDetail, type Message, withSessionDeleted, pausedSpans, inPause,
  mayGoWhileHeld,
} from './coach-decide'
import { coachButtons, coachSays, coachParts } from './coach-says'
import { afterFindings, beforeFindings, otherFindings, type PlanFacts, type DaysHeld } from './coach-findings'
import { buildPacket, packetKey, sendPacket, type CoachPacket } from './coach-packet'
import { planDaysForDate } from './plan-week'
import { sessionForDate, type SessionMove } from './session-move'
import { dayHasSession } from './day-verbs'
import { getActiveMesocycleWeek } from './calculations'
import { getExerciseId } from './exercise-db'
import { readHeldLog, type HeldLog } from './coach-log'
import { isMovementPrepRow } from './session-duration'
import { workIsDone } from './session-next'
import { todaysCardWeights, liveRowExercise, withEasySteps, readEasySteps, readTakenOffers, type CardWeightsReads } from './todays-card-weights'
import { layoffStatus } from './layoff'
import { planCalibrationAnchors } from './calibration-anchor'
import { getPRBaseline, refreshPRCacheFromDB, type PRRecord } from './pr-engine'
import { groupSetsBySession, historyRows } from './exercise-history'
import { getEatenByDate } from './meal-store'
import { recordMomentSent } from './moment-log'
import { isMissingColumnError } from './missing-column'
import type { RecentPR } from './dashboard-data'
import type { SleepFlag } from './sleep-nights'
import type { RecoveryFlag, EffortGap } from './heart-trends'
import type { AnsweredSession } from './session-feel'
import type { ExerciseSetLog, MesocycleWeek, UserProfile, WorkoutDay, Exercise } from './types'
import type { WrittenReminder } from '../../supabase/functions/_shared/reminder-writer'

/** Sets and sessions read back this far: the usual time's own window (coach-decide.ts USUAL_LOOKBACK_DAYS). */
const BACK_DAYS = 56
/** The days of past sessions a lapse is counted over, as the server counts them. */
const PLANNED_BACK_DAYS = 42
/** Longer than any rule looks back at what was said (as the server reads it). */
const LEDGER_BACK_DAYS = 35

export interface CoachTurnInput {
  profileId: string
  /** The profile Exercise builds its card from. */
  profile: UserProfile
  mesocycle: MesocycleWeek[]
  exercisePlan: WorkoutDay[]
  planCreatedAt: string
  /** The app's clock. */
  now: Date
  zone: string
  /** Today's session as this phone holds it. */
  today: { finished: boolean; finishedAtIso?: string | null; logs: readonly ExerciseSetLog[]; prBaseline?: Record<string, PRRecord> | null }
  /** Whether this week's card was eased (the testing week's anchor reads it, as Exercise's Finish does). */
  liftEased?: (name: string) => boolean
  adaptationsKnown: boolean
  /** Home's own week tally and records; null and empty where not read. */
  week: { done: number; planned: number } | null
  recentBests: readonly RecentPR[]
  proteinTargetG: number | null
  /** Read on the phone, in the open app only, never stored and never sent. */
  sleep: SleepFlag | null
  resting: RecoveryFlag | null
  effortGap: EffortGap | null
  foodQuiet: boolean
  /** A red flag's quiet on this phone, or the plan paused: nothing is worked out. */
  quiet: boolean
  /** Until when, for a red flag: the phone's server reads it off the profile, so it is put there if it is not yet. */
  quietUntil?: string | null
  /** Null: work the facts out and send them ahead, but say nothing now. */
  speak: SpeakInput | null
  /** Changes when anything may have been written, here or by them on another screen, or the app came back to the front. The same key
   *  reads nothing again but what was said. Absent: everything is read. */
  readKey?: string
}

export interface SpeakInput {
  openOffer: boolean
  /** The first-run introduction is behind them. */
  introDone: boolean
  birthdayToday: boolean
  redFlagCheckIn: Finding | null
  /** The coach's own words for a finding, or null to use the fact's plain sentence. */
  write: (finding: Finding, on: { today: string; partOfDay: 'morning' | 'afternoon' | 'evening'; trainedToday: boolean }) => Promise<WrittenReminder | null>
  /** Something said along with the day's message (a watch workout); `commit` once it is saved. */
  decorate?: (text: string) => { text: string; commit: () => void }
}

export interface SentMessage {
  id: string
  content: string
  moment: string
  shortcut: 'exercise' | 'nutrition' | null
  chips: string[]
  createdAt: string
  /** What the decision sent, with the fact it was made from. */
  message: Message
}

export interface CoachTurnResult {
  sent: SentMessage | null
  /** Why nothing was said. */
  silent: Silent | 'failed_read' | 'reserved' | 'another_surface' | 'not_saved' | 'not_asked' | null
  /** For the coach's own context, in words: the usual time, and its last message with why nothing has gone since. Null: not worked out. */
  usualSaid: string | null
  ownMessages: string | null
  usual: UsualResult['usual'] | null
  packet: CoachPacket | null
  after: Finding[]
}

const throwOn = <T,>({ data, error }: { data: T; error: unknown }): T => { if (error) throw error; return data }
/** A table that is not there yet reads as empty; any other failure is not known. */
const missingTable = (error: unknown) => {
  const e = error as { code?: string; message?: string } | null
  return !!e && (e.code === '42P01' || e.code === 'PGRST205' || /could not find the table/i.test(e.message ?? ''))
}
const orEmpty = <T,>({ data, error }: { data: T[] | null; error: unknown }): T[] => { if (error && !missingTable(error)) throw error; return data ?? [] }

type SessionRow = { id?: string; date: string; deliberate_rest?: boolean | null; swapped_for_activity?: string | null; marked_missed?: boolean | null; moved_to_date?: string | null; finished_at?: string | null; felt?: string | null; felt_note?: string | null; effort?: number | null }
type CardioRow = { date: string; activity_name: string; completed_at?: string | null; started_at?: string | null; duration_minutes?: number | null }

const USUAL_KEY = (id: string) => `coach_usual_v1:${id}`
const PACKET_KEY = (id: string) => `coach_packet_v1:${id}`
const readJson = <T,>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null } catch { return null } }
const writeJson = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* private window */ } }

const clock = (min: number) => { const h = Math.floor(min / 60), m = min % 60; return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}` }

/** "about 6pm on a Tuesday, from their logs", "evening, as they told the app", or "not known". */
function usualTimeSaid(usual: UsualResult['usual'], today: string, answer: TrainingAnswer | null): string {
  const day = weekdayOf(today)
  const u = usual[day]
  if (u?.basis === 'learnt') return u.unsettled ? `about ${clock(u.min)} on a ${day}, but their last sessions and the ones before disagree, so it may have changed` : `about ${clock(u.min)} on a ${day}, from their logs`
  if (u && answer) return `${answer}, as they told the app`
  // Their logs outrank an old answer they no longer keep to: with sessions in and no habit in them, it varies.
  return answer === 'varies' ? 'it varies, as they told the app' : answer ? 'it varies, by their logs' : 'not known'
}

/** What each message was about, for the coach. A lift's own name goes with the first seven. */
const ABOUT_A_LIFT: Partial<Record<string, string>> = {
  short_set: 'a last set that fell short', all_top: 'every set at the top of its range', new_best: 'a best', stuck_lift: 'a lift that has stopped moving',
  before_session: 'the session ahead, by one of its lifts', block_done: 'what the block did', class_clash: 'a hard class next to leg day',
}
const ABOUT: Partial<Record<string, string>> = {
  ...ABOUT_A_LIFT, too_hard: 'sessions feeling too hard', easy_ran_hard: 'an easy session that ran hard', short_nights: 'short nights', raised_rhr: 'a raised resting heart rate',
  run_ahead: 'their next run', run_done: 'their longest run in a month', plan_done: 'the end of their plan and what comes next',
  not_logged: 'a session not logged', week: 'their week', protein_low: 'protein under target', comeback: 'a few quiet days', door_open: 'two quiet weeks', ask_time: 'when they train',
  birthday: 'their birthday', red_flag_checkin: 'the pain they had reported', welcome_back: 'being back after a break',
}
/** Why nothing is being sent, as a person would say it. Anything not here is that there is nothing worth saying. */
const WHY_QUIET: Partial<Record<Silent, string>> = {
  unanswered: 'one waits at a time, so nothing more goes until they tap it, write or train',
  red_flag: 'quiet for two days after the pain they reported', paused: 'their plan is paused', plan_ended: 'their plan has finished',
  gone_quiet: 'after two quiet weeks nothing more goes until they train or write',
  frequency: 'they chose "Around my sessions" on Profile, Reminders', switched_off: 'they switched that kind off on Profile, Reminders',
  week_full: `${OTHERS_PER_WEEK} besides the ones around sessions have gone in the last seven days, the most there is`, open_offer: 'an offer in the chat is waiting for its tap',
}

/** The last message sent first and why nothing has gone since, for "why did you message me?" and "why have you gone quiet?". */
export function ownMessagesSaid(sent: readonly Sent[], s: Pick<DecideState, 'activity' | 'today'>, why: Silent, zone: string): string {
  const last = sent.filter(m => m.kind !== null).pop()
  if (!last) return `none sent in the last ${LEDGER_BACK_DAYS / 7} weeks. Now: ${WHY_QUIET[why] ?? 'nothing in their log worth a message'}.`
  const [subject, id] = (last.point ?? '').split('/')
  const when = `${weekdayOf(last.date)}${daysBetween(last.date, s.today) >= 7 ? ` ${last.date}` : ''} ${clock(localParts(last.at, zone).minute)}`
  const about = ABOUT[id] ?? 'something in their log'
  return `last one ${when}, about ${about}${ABOUT_A_LIFT[id] ? ` (${subject.replace(/-/g, ' ')})` : ''}, ${isAnswered(last, s.activity) ? 'answered' : 'not answered'}. Now: ${WHY_QUIET[why] ?? 'nothing in their log worth a message'}.`
}

const sameActivity = (a: string, b: string) => {
  const key = (s: string) => s.split(/\s+[—–]\s+/)[0].trim().toLowerCase()
  return key(a) === key(b)
}

/** One turn. It never throws: anything it could not read or write is a quiet one. */
export async function coachTurn(input: CoachTurnInput): Promise<CoachTurnResult> {
  const quietResult = (silent: CoachTurnResult['silent'], more: Partial<CoachTurnResult> = {}): CoachTurnResult =>
    ({ sent: null, silent, usualSaid: null, ownMessages: null, usual: null, packet: null, after: [], ...more })
  try {
    return await turn(input, quietResult)
  } catch (err) {
    console.warn('[coach] nothing said: something could not be read', err)
    return quietResult('failed_read')
  }
}

/** What one visit has read, and what was worked out from it. One person's never answers for another. */
interface Base { log: HeldLog; cardio: CardioRow[]; sessions: SessionRow[]; row: Record<string, unknown> | null; phones: boolean; newestSet: string | null }
let visit: { profileId: string; key: string; base: Base } | null = null
let worked: { profileId: string; key: string; refs: readonly unknown[]; before: Finding[]; after: Finding[]; other: Finding[] } | null = null
/** Forgets what was read (another account; a check that wants a cold start). */
export function forgetVisit(): void { visit = null; worked = null }

async function readBase(profileId: string, since: string, planStart: string): Promise<Base> {
  const [log, cardio, sessions, row, phones] = await Promise.all([
    // A day before the window, so no clock's midnight can cut its first session.
    readHeldLog(profileId, `${addDays(since, -1)}T00:00:00.000Z`, `${addDays(planStart, -1)}T00:00:00.000Z`),
    supabase.from('cardio_logs').select('*').eq('user_id', profileId).gte('date', since),
    supabase.from('workout_sessions').select('*').eq('profile_id', profileId).gte('date', since),
    supabase.from('fitness_profiles').select('*').eq('id', profileId).maybeSingle(),
    // Whether anything of theirs takes a notification. Not known is read as yes: the phone's own hours are the narrower ones.
    supabase.from('push_subscriptions').select('id').eq('user_id', profileId).limit(1),
  ])
  let newestSet: string | null = null
  if (log.recent.length === 0) {
    // Longer away than the window: the newest set ever, so the welcome back can still be said.
    const older = throwOn(await supabase.from('exercise_set_logs').select('completed_at').eq('user_id', profileId).order('completed_at', { ascending: false }).limit(1)) as { completed_at: string }[] | null
    newestSet = older?.[0]?.completed_at ?? null
  }
  return { log, cardio: (throwOn(cardio) ?? []) as CardioRow[], sessions: (throwOn(sessions) ?? []) as SessionRow[], row: (throwOn(row) ?? null) as Record<string, unknown> | null,
    phones: phones.error ? true : (phones.data ?? []).length > 0, newestSet }
}

async function turn(input: CoachTurnInput, quietResult: (s: CoachTurnResult['silent'], more?: Partial<CoachTurnResult>) => CoachTurnResult): Promise<CoachTurnResult> {
  const { profileId, profile, mesocycle, exercisePlan, planCreatedAt, now, zone } = input
  if (!profileId || !planCreatedAt || mesocycle.length === 0) return quietResult('nothing')
  const nowMs = now.getTime()
  const { date: today, minute } = localParts(nowMs, zone)
  const since = addDays(today, -BACK_DAYS)
  const startDate = localParts(Date.parse(planCreatedAt), zone).date
  const ledgerSince = new Date(nowMs - LEDGER_BACK_DAYS * 86_400_000).toISOString()

  const readLedger = async (): Promise<{ log: LedgerLike[]; chat: ChatLike[] }> => {
    const [log, chat] = await Promise.all([
      supabase.from('coach_moment_log').select('*').eq('user_id', profileId).gte('sent_at', ledgerSince).order('sent_at', { ascending: false }).limit(200),
      supabase.from('chat_messages').select('id, created_at, action_data').eq('profile_id', profileId).eq('role', 'assistant').gte('created_at', ledgerSince).order('created_at', { ascending: false }).limit(400),
    ])
    return { log: orEmpty<LedgerLike>(log as never), chat: throwOn(chat) as ChatLike[] ?? [] }
  }

  const baseKey = `${today}|${planCreatedAt}|${input.readKey ?? ''}`
  const kept = input.readKey !== undefined && visit?.profileId === profileId && visit.key === baseKey ? visit.base : null
  const [base, told, ledger] = await Promise.all([
    kept ?? readBase(profileId, since, startDate),
    supabase.from('chat_messages').select('created_at').eq('profile_id', profileId).eq('role', 'user').order('created_at', { ascending: false }).limit(1),
    readLedger(),
  ])
  visit = { profileId, key: baseKey, base }
  const cardio = base.cardio.filter(c => c.date <= today)
  const sessionRows = base.sessions
  // A SET'S DAY IS ITS SESSION'S: the table holds no date of its own.
  const dateOfSession = new Map(sessionRows.map(r => [r.id, r.date]))
  const stored = base.log.recent.map(r => ({ ...r, date: dateOfSession.get(String(r.session_id)) ?? localParts(Date.parse(r.completed_at), zone).date }) as unknown as ExerciseSetLog)
    .filter(l => l.date >= since && l.date <= today)
  const dayOfSet = new Map(stored.map(l => [l.completed_at, l.date]))
  const row = base.row
  const lastUser = ((throwOn(told) ?? []) as { created_at: string }[])[0]?.created_at
  const switches = { ...(row?.notification_switches && typeof row.notification_switches === 'object' ? row.notification_switches : {}) } as Record<string, unknown>

  // A RED FLAG'S QUIET REACHES THE SERVER, or a cheerful message goes to his phone the day after a chest pain. It is written
  // when the pain is told, and that write can fail (no signal, a new build's files not there yet): so every turn asks again,
  // and this turn keeps to it whether or not it was saved.
  if (input.quietUntil && !(Date.parse(String(switches.quiet_until)) >= Date.parse(input.quietUntil))) {
    switches.quiet_until = input.quietUntil
    if (row) row.notification_switches = switches
    await mergeSwitches(profileId, { quiet_until: input.quietUntil })
  }

  // THIS PHONE'S OWN SETS OF TODAY STAND IN FOR THE SERVER'S (one may still be waiting to send).
  const todays = input.today.logs.filter(l => l.date === today)
  const key = (l: ExerciseSetLog) => `${l.exercise_id}|${l.set_number}|${l.is_warmup ? 1 : 0}|${l.drop_index ?? 0}`
  const held = new Set(todays.map(key))
  const sets = [...stored.filter(l => !(l.date === today && held.has(key(l)))), ...todays]
  const working = sets.filter(l => !l.is_warmup)

  // ---- the days, as they left them -------------------------------------------
  const planEndsOn = addDays(startDate, mesocycle.length * 7)
  const liveWeek = getActiveMesocycleWeek(planCreatedAt, now, mesocycle.length)
  const currentWeek = mesocycle.find(w => w.week_number === liveWeek)
  const liveWeekPlan = currentWeek?.days?.length ? currentWeek.days : exercisePlan
  const moves: SessionMove[] = sessionRows.filter(r => r.moved_to_date).map(r => ({ fromDate: r.date, toDate: r.moved_to_date! }))
  const marks = new Map(sessionRows.map(r => [r.date, r]))
  const paused = pausedSpans(switches)
  const dayOn = (date: string): WorkoutDay | null => {
    // A day inside a pause they chose held no session.
    if (date < startDate || date >= planEndsOn || inPause(date, paused)) return null
    const mark = marks.get(date)
    if (mark?.swapped_for_activity || mark?.deliberate_rest) return null
    const day = sessionForDate({ date, plan: planDaysForDate(date, today, liveWeekPlan, mesocycle, planCreatedAt).days, moves }).day
    return day && dayHasSession(day) ? day : null
  }
  /** A day they said they missed was planned, and nothing more is asked about it. */
  const missed = (date: string) => !!marks.get(date)?.marked_missed
  const held9: Record<string, WorkoutDay | null> = {}
  for (let i = -1; i <= 7; i++) { const d = addDays(today, i); held9[d] = dayOn(d) }
  const days: DaysHeld = Object.fromEntries(Object.entries(held9).map(([d, day]) => [d, missed(d) ? null : day]))

  const plannedCardio = (c: CardioRow) => { const a = dayOn(c.date)?.plannedActivity; return !!a && sameActivity(a.activity, c.activity_name) }
  const workingDates = new Set(working.map(l => l.date))
  const logged = new Set<string>([...workingDates, ...cardio.map(c => c.date), ...sessionRows.filter(r => r.finished_at).map(r => r.date)])
  // What trains a day is its sets, its planned cardio or a finish: a walk to work does not.
  const trained = new Set<string>([...workingDates, ...cardio.filter(plannedCardio).map(c => c.date), ...sessionRows.filter(r => r.finished_at).map(r => r.date)])
  // ...AND WHAT TRAINS A DAY WITH A SESSION ON IT IS THE SESSION'S OWN: his hotel workout done as well as it left yesterday's
  // legs "done" (25 Dec 2026). One done in its place is a swap, and that day holds no session here.
  const ofPlan = (l: ExerciseSetLog) => !l.own && !isOwnNumber(l.set_number)
  const planDates = new Set([...trained].filter(d => !workingDates.has(d) || !dayOn(d) || working.some(l => l.date === d && ofPlan(l)) || cardio.some(c => c.date === d && plannedCardio(c)) || !!marks.get(d)?.finished_at))
  let lastActivityDate = [...logged].filter(d => d <= today).sort().pop() ?? null
  if (!lastActivityDate && base.newestSet) lastActivityDate = localParts(Date.parse(base.newestSet), zone).date
  const stamps = [...working.map(l => l.completed_at), ...cardio.map(c => c.completed_at), ...sessionRows.map(r => r.finished_at)]
    .map(s => (s ? Date.parse(s) : NaN)).filter(t => Number.isFinite(t) && t <= nowMs)
  const lastTrainedAt = stamps.length ? Math.max(...stamps) : null

  // ---- the usual time -----------------------------------------------------------
  const toldTime = switches.training_time as { answer?: TrainingAnswer; at?: string } | null | undefined
  const answer = toldTime?.answer ?? null
  const bySession = new Map<string, string[]>()
  for (const l of working) if (l.completed_at) bySession.set(l.date, [...(bySession.get(l.date) ?? []), l.completed_at])
  const usual = usualTimes({
    today, zone,
    sessions: [...bySession].map(([date, setStamps]) => ({ date, setStamps })),
    cardio: cardio.map(c => ({ date: c.date, planned: plannedCardio(c), startedAt: c.started_at, completedAt: c.completed_at, minutes: c.duration_minutes })),
    answer, answerAt: toldTime?.at ?? null, previous: readJson<UsualResult>(USUAL_KEY(profileId)),
  })
  writeJson(USUAL_KEY(profileId), usual)
  const usualSaid = usualTimeSaid(usual.usual, today, answer)

  // ---- the facts -----------------------------------------------------------------
  const trainedDates = [...workingDates].sort()
  const plan: PlanFacts = {
    profileId, today, liveWeek, liveWeekPlan, mesocycle, planCreatedAt, currentWeek, profile, trainedDates, sessionDates: [...planDates],
    history: base.log.history, cardio: cardio.map(c => ({ date: c.date, activity: c.activity_name, minutes: Number(c.duration_minutes) || 0 })),
    dayOfSet: at => dayOfSet.get(at) ?? localParts(Date.parse(at), zone).date,
    quiet: input.quiet || (typeof switches.quiet_until === 'string' && nowMs < Date.parse(switches.quiet_until)),
  }
  const recentSets = sets
  // How sessions have felt, newest first: the other half of "too hard".
  const felt = sessionRows.filter(r => r.felt != null).sort((a, b) => b.date.localeCompare(a.date))
    .map(r => ({ date: r.date, felt: r.felt!, note: r.felt_note ?? null, effort: r.effort ?? null })) as AnsweredSession[]

  // TODAY'S SESSION IS DONE: finished, its last planned set logged, or its planned cardio logged.
  const day = dayOn(today)
  const todayRow = marks.get(today)
  const todayCardio = cardio.filter(c => c.date === today && plannedCardio(c))
  const todaysSets = sets.filter(l => l.date === today)
  // THE PLAN'S SESSION IS JUDGED ON ITS OWN SETS: a workout of his own as well as it may hold the same lift (own-day.ts).
  const planSets = todaysSets.filter(ofPlan)
  /** A lift's sessions with this phone's own sets of today in them: one may still be on its way to the database. */
  const historyWithToday = async (name: string) => {
    const rows = await base.log.history(name), id = getExerciseId(name)
    const mine = todaysSets.filter(l => l.exercise_id === id && !l.is_warmup) as unknown as Record<string, unknown>[]
    const now = groupSetsBySession(historyRows(mine, profileId, { localDates: true, progression: true }))
    return now.length > 0 ? [...now, ...rows.filter(r => r.date !== today)] : rows
  }
  const done = input.today.finished || !!todayRow?.finished_at || todayCardio.length > 0 || (!!day && allSetsIn(day, planSets))
  const reads = base.log.reads

  async function afterToday(): Promise<Finding[]> {
    const finishedAt = Date.parse(input.today.finishedAtIso ?? todayRow?.finished_at ?? '')
      || Math.max(0, ...[...todaysSets.map(l => l.completed_at), ...todayCardio.map(c => c.completed_at)].map(s => Date.parse(s ?? '') || 0))
    if (!(finishedAt > 0)) return []
    await refreshPRCacheFromDB(profileId)
    const planned = !!day && day.exercises.some(e => planSets.some(l => !l.is_warmup && sameLift(l, e)))
    const workout = planned ? day : null
    // THE PLAN AS IT WILL STAND BY THE NEXT SESSION. After a testing week or a block's build-up those sets rewrite the weeks
    // ahead, and after any session the re-forecast does; the note goes in the same moment, so it asks the card of the plan
    // both will have written, or it names a number the next card does not.
    let planNow = workout && (currentWeek?.isCalibrationWeek || workout.exercises.some(e => e.calibration_ramp === 'block'))
      ? planCalibrationAnchors(mesocycle, profile, liveWeek, workout.day, planSets.filter(l => !l.circuit), { liftEased: input.liftEased ?? (() => false), adaptationsKnown: input.adaptationsKnown }).next
      : mesocycle
    if (input.adaptationsKnown) {
      const { forecastFrom } = await import('./reforecast')
      planNow = (await forecastFrom({ profileId, profile, mesocycle: planNow, planCreatedAt, today, throughDate: today, now, historyOf: historyWithToday })).next
    }
    return afterFindings({ ...plan, mesocycle: planNow }, {
      workout, logs: todaysSets, finishedAt,
      prBaseline: input.today.prBaseline ?? getPRBaseline(profileId, today),
      rowsShown: workout ? await rowsShown(plan, workout, reads) : null,
    }, { recentSets, effortGap: input.effortGap }, reads)
  }

  // ---- worked out only when what they are made of has changed ---------------------------
  const madeOf = JSON.stringify([today, done, input.today.finishedAtIso, todayRow?.finished_at, held9, profile, input.week, input.recentBests, input.proteinTargetG, input.sleep, input.resting, input.effortGap,
    input.foodQuiet, plan.quiet, input.adaptationsKnown, readEasySteps(profileId, today), readTakenOffers(profileId, today), felt, plan.cardio,
    sets.map(l => [l.date, l.exercise_id, l.set_number, l.drop_index, l.weight_kg, l.added_load_kg, l.reps_completed, l.rpe, l.is_warmup, l.circuit])])
  const refs = [mesocycle, exercisePlan]
  const same = worked && worked.profileId === profileId && worked.key === madeOf && worked.refs.every((r, i) => r === refs[i]) ? worked : null
  let facts3 = same
  if (!facts3) {
    const before = await beforeFindings(plan, { days, recentSets, felt, sleep: input.sleep, resting: input.resting }, reads)
    const after = done && !plan.quiet ? await afterToday() : []
    const eatenFrom = Array.from({ length: 14 }, (_, i) => addDays(today, -(i + 1)))
    const eaten = input.proteinTargetG ? await getEatenByDate(profileId, eatenFrom) : null
    // A WEEK WITH A PAUSE IN IT IS NOT COUNTED: Home's tally still holds the paused days as sessions planned.
    const monday = addDays(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7))
    const pausedWeek = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).some(d => inPause(d, paused))
    const other = await otherFindings(plan, {
      days, recentSets, week: pausedWeek ? null : input.week, recentBests: input.recentBests,
      eaten: eaten as never, proteinTargetG: input.proteinTargetG, foodQuiet: input.foodQuiet,
    }, reads)
    facts3 = worked = { profileId, key: madeOf, refs, before, after, other }
  }
  const { after } = facts3
  // Waiting for a GP (gp-hold.ts): the facts sent ahead for the server hold nothing about a session, a lift or the plan either.
  const gpHeld = onEasyWalks(input.profile)
  const findings = [...facts3.before, ...after, ...facts3.other].filter(f => !gpHeld || mayGoWhileHeld(f))

  // ---- sent ahead, so the server can speak when the app is shut ----------------------
  const packet = buildPacket({ now: nowMs, today, usual, days: held9, findings, foodQuiet: input.foodQuiet })
  const sig = packetKey(packet, lastTrainedAt)
  if (readJson<string>(PACKET_KEY(profileId)) !== sig && await sendPacket(profileId, packet) === 'sent') writeJson(PACKET_KEY(profileId), sig)

  const facts = { usualSaid, usual: usual.usual, packet, after }
  const speak = input.speak
  if (!speak) return quietResult('not_asked', facts)

  // ---- the decision ------------------------------------------------------------------
  const sent = sentMessages(ledger.log, ledger.chat, zone)
  const slots: DecideState['days'] = Object.fromEntries(Object.entries(held9).map(([d, s]) => [d, { session: !!s && !missed(d), logged: planDates.has(d) }]))
  const plannedPast = Array.from({ length: PLANNED_BACK_DAYS }, (_, i) => addDays(today, -(i + 1))).filter(d => dayOn(d))
  const state: DecideState = {
    surface: 'chat', now: nowMs, today, minute, usual: usual.usual, days: slots,
    findings: findings.map(f => ({ ...f, ...coachButtons(f, { today }) })), sent,
    activity: { lastUserMessageAt: lastUser ? Date.parse(lastUser) : null, lastTrainedAt },
    lastActivityDate, plannedPast, switches,
    paused: !!(profile.plan_paused_since ?? row?.plan_paused_since),
    planEnded: today >= planEndsOn, gpHeld,
    openOffer: speak.openOffer, introDone: speak.introDone, noPhone: !base.phones, sessionDone: done,
    trainingTimeAsked: !!(switches.training_time || switches.training_time_asked_at),
    birthdayToday: speak.birthdayToday, redFlagCheckIn: speak.redFlagCheckIn, foodQuiet: input.foodQuiet,
  }
  const decision = decide(state, f => coachSays(f, { today }))
  if ('silent' in decision) return quietResult(decision.silent, { ...facts, ownMessages: ownMessagesSaid(sent, state, decision.silent, zone) })

  // RESERVED, THEN THE LEDGER READ ONCE MORE: the phone and the server cannot both say it, or say two things at once.
  const reservation = { user_id: profileId, sent_on: today, moment: decision.reserveAs }
  const { error: held1 } = await supabase.from('coach_notifications_sent').insert(reservation)
  if (held1 && !missingTable(held1)) return quietResult('reserved', facts)
  const giveBack = async () => { await supabase.from('coach_notifications_sent').delete().eq('user_id', profileId).eq('sent_on', today).eq('moment', decision.reserveAs) }
  try {
    const newest = Math.max(-Infinity, ...sent.map(s => s.at))
    const again = await readLedger()
    if (sentMessages(again.log, again.chat, zone).some(s => s.at > newest)) { await giveBack(); return quietResult('another_surface', facts) }

    const partOfDay = minute < 720 ? 'morning' : minute < 1020 ? 'afternoon' : 'evening'
    // The messages decide() makes itself (a welcome back among them) carry their words: there is no fact to write about.
    const written = (coachParts(decision.fact, { today }) ? await speak.write(decision.fact, { today, partOfDay, trainedToday: trained.has(today) }).catch(() => null) : null)
    // READ ONCE MORE NOW THE WORDS ARE IN: the writer may have taken seconds, and the phone's run could have spoken in them.
    if (written) {
      const late = await readLedger()
      if (sentMessages(late.log, late.chat, zone).some(s => s.at > newest)) { await giveBack(); return quietResult('another_surface', facts) }
    }
    let text = written?.text || decision.text
    const detail: MomentDetail = { ...detailOf(decision), by: written?.by ?? 'fixed', ...(written?.why ? { why: written.why } : written ? {} : { why: 'by_design' }) }
    const extra = speak.decorate?.(text)
    if (extra) text = extra.text
    const marker = { source: 'reminder', moment: decision.kind, shortcut: decision.shortcut, chips: decision.chips, detail }
    const { data, error } = await supabase.from('chat_messages')
      .insert({ profile_id: profileId, role: 'assistant', content: text, status: 'complete', action_data: marker }).select('id').maybeSingle()
    const id = (data as { id?: string } | null)?.id
    if (error || !id) { await giveBack(); return quietResult('not_saved', facts) }
    extra?.commit()
    await recordMomentSent(profileId, { moment: decision.kind, surface: 'chat', chatMessageId: id, sentAt: new Date(nowMs).toISOString(), detail })
    if (decision.kind === 'ask_time') await mergeSwitches(profileId, { training_time_asked_at: new Date(nowMs).toISOString() })
    const now1: Sent = { kind: decision.kind, point: decision.point, at: nowMs, date: today, answeredAt: null }
    return { ...facts, ownMessages: ownMessagesSaid([...sent, now1], state, 'unanswered', zone), silent: null, sent: { id, content: text, moment: decision.kind, shortcut: decision.shortcut, chips: decision.chips, createdAt: new Date(nowMs).toISOString(), message: { ...decision, text } } }
  } catch (err) {
    await giveBack()
    throw err
  }
}

const sameLift = (l: ExerciseSetLog, e: Exercise) => l.exercise_id === (e.id ?? getExerciseId(e.name)) || l.exercise_name === e.name

/** Every planned working set is in (session-next.ts workIsDone, the Finish bar's own test). */
function allSetsIn(day: WorkoutDay, logs: readonly ExerciseSetLog[]): boolean {
  if (day.exercises.length === 0) return false
  return workIsDone(day.exercises.map(e => ({
    name: e.name, sets: e.sets, logged: logs.filter(l => !l.is_warmup && (l.drop_index ?? 0) === 0 && sameLift(l, e)).map(l => l.set_number),
    extra: [], prep: isMovementPrepRow(e), pair: null,
  })))
}

/** The rows today's card showed, from the card's own reader: what a best went past, and the help an assisted lift had. */
async function rowsShown(p: PlanFacts, workout: WorkoutDay, reads: CardWeightsReads): Promise<Exercise[]> {
  const profileId = p.profileId!
  const last = [...p.trainedDates].filter(d => d < p.today).sort().pop() ?? null
  const layoff = layoffStatus(last, p.today)
  const card = await todaysCardWeights({ ...p, workout, layoff }, reads)
  const loads = withEasySteps(card.loads, card.notes, readEasySteps(profileId, p.today))
  const added = { ...card.added, ...readTakenOffers(profileId, p.today) }
  return workout.exercises.map(ex => liveRowExercise(ex, { progressedLoads: loads, progressedAddedLoads: added, layoff, profile: p.profile ?? undefined, notes: card.notes }).rowEx)
}

/** A session they deleted is not "not logged" (his "Delete, with Undo"); its Undo takes the mark back. */
export async function noteSessionDeleted(profileId: string, date: string, today: string, undone = false): Promise<void> {
  await mergeSwitches(profileId, held => ({ deleted_sessions: withSessionDeleted(held, date, today, undone).deleted_sessions }))
}

/** A gym time said with their sport answers "when do you usually train"; the answer it replaces is kept for Undo. */
export async function noteGymTime(profileId: string, answer: TrainingAnswer, at: string): Promise<void> {
  await mergeSwitches(profileId, held => ({ training_time: { answer, at, before: held.training_time ?? null } }))
}
export async function undoGymTime(profileId: string, answer: TrainingAnswer): Promise<void> {
  await mergeSwitches(profileId, held => {
    const now = held.training_time as { answer?: string; before?: unknown } | null | undefined
    return now?.answer === answer ? { training_time: now.before ?? undefined } : {}
  })
}

/** Keys of the profile's live settings, read fresh and merged: another screen's switches are never written over. */
export async function mergeSwitches(profileId: string, patch: Record<string, unknown> | ((held: Record<string, unknown>) => Record<string, unknown>)): Promise<boolean> {
  try {
    const { data, error } = await supabase.from('fitness_profiles').select('*').eq('id', profileId).maybeSingle()
    const row = data as Record<string, unknown> | null
    // Before its column the write is refused below; a row read without it (none saved yet) is still written.
    if (error || !row) return false
    const held = row.notification_switches && typeof row.notification_switches === 'object' ? row.notification_switches as Record<string, unknown> : {}
    const { error: wrote } = await supabase.from('fitness_profiles').update({ notification_switches: { ...held, ...(typeof patch === 'function' ? patch(held) : patch) } }).eq('id', profileId)
    if (wrote && !isMissingColumnError(wrote, 'notification_switches')) console.warn('[coach] the setting did not save', wrote)
    return !wrote
  } catch { return false }
}
