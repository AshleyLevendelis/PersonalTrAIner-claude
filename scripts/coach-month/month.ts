// ---------------------------------------------------------------------------
// FOUR WEEKS OF COACH MESSAGES FOR THREE INVENTED PEOPLE (docs/plans/coach-messages-that-coach.md section 7, step 6).
//
// WHAT IS REAL. The plan comes from generateMesocycle (seeded), every weight from the card's own readers, every fact
// from coach-findings, the packet from buildPacket, the usual time from usualTimes, the server from runReachOut with
// its own queries (reach-out-reads.ts) at every whole hour for 28 days, and the decision from coach-decide on both
// sides. WHAT IS CHOSEN HERE is only what a person does: when they train, how many reps they get, whether they read,
// tap, answer or ignore, and the model that writes the words (none: it times out, or once writes a line the app
// refuses), so every line in a transcript is the app's own fallback sentence.
//
// THE APP'S SIDE IS THE SHIPPED ONE (step 7): every open and finish runs coach-app.ts coachTurn, which reads the fake
// database, sends the packet, decides, reserves and writes exactly as the chat does.
// ---------------------------------------------------------------------------
process.env.TZ = 'Europe/London'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../../src/lib/exercise-plan'
import { seededRngFromKey } from '../../src/lib/seeded-random'
import { setSupabaseClient } from '../../src/lib/supabase'
import { FakeDb, installMemoryStorage, type FakeRow } from '../sim-users/fake-db'
import { realColumns } from '../schema-columns'
import { fakeRest } from './fake-rest'
import { ALL_DAYS } from '../sim-users/people'
import { quiet, liftKind } from '../sim-users/sim'
import { setDevClockOverride } from '../../src/lib/dev-clock'
import { getExerciseEntry, getExerciseId } from '../../src/lib/exercise-db'
import { todaysCardWeights, liveRowExercise } from '../../src/lib/todays-card-weights'
import { layoffStatus } from '../../src/lib/layoff'
import { getLastWorkingSessionDate } from '../../src/lib/set-log-store'
import { repRange } from '../../src/lib/set-nudge'
import { EFFORT_RPE, PROBE_RPE, type LiftEffort } from '../../src/lib/lift-effort'
import { planCalibrationAnchors } from '../../src/lib/calibration-anchor'
import { forecastFrom } from '../../src/lib/reforecast'
import { getExerciseHistory } from '../../src/lib/exercise-history'
import { getReplacementCandidates, swapExerciseInMesocycle, isMainLiftSlot } from '../../src/lib/mesocycle-edit'
import { sessionForDate, dayNameOf, addDays, type SessionMove } from '../../src/lib/session-move'
import { getRecordsBeaten, refreshPRCacheFromDB } from '../../src/lib/pr-engine'
import { pickRecentPRs } from '../../src/lib/dashboard-data'
import { sleepPicture } from '../../src/lib/sleep-nights'
import { mondayOfDate } from '../../src/lib/days-ahead'
import { coachTurn, forgetVisit } from '../../src/lib/coach-app'
import { coachParts } from '../../src/lib/coach-says'
import {
  localParts, withSessionDeleted,
  type Finding, type Message, type Silent, type TrainingAnswer,
} from '../../src/lib/coach-decide'
import { answerTarget } from '../../src/lib/moment-log'
import { runReachOut, type ReachOutDeps } from '../../supabase/functions/_shared/reach-out'
import { reachOutReads } from '../../supabase/functions/_shared/reach-out-reads'
import { writeMoment, type WriterReply } from '../../supabase/functions/_shared/reminder-writer'
import type { Exercise, ExerciseSetLog, MesocycleWeek, UserProfile, WorkoutDay } from '../../src/lib/types'

export const ZONE = 'Europe/London'
/** Plan week 1 (testing). Weeks 1-4 are the history in front; weeks 5-8 are the month read (the clocks change in it). */
export const PLAN_START = '2027-02-08'
export const SIM_FROM = '2027-03-08'
export const SIM_DAYS = 28
export const SIM_TO = addDays(SIM_FROM, SIM_DAYS - 1)

export const local = (date: string, hm: string): number => new Date(`${date}T${hm}:00`).getTime()
const iso = (ms: number) => new Date(ms).toISOString()
const hmOf = (ms: number) => { const m = localParts(ms, ZONE).minute; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }

/** "6:52am", "7pm". */
export const clockOf = (ms: number): string => { const m = localParts(ms, ZONE).minute, h = Math.floor(m / 60), r = m % 60; return `${h % 12 || 12}${r ? `:${String(r).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}` }

export type Key = 'early' | 'evening' | 'irregular'

interface Person {
  key: Key
  name: string
  title: string
  days: string[]
  style: string
  goal: string
  seed: string
  /** When they train on a date in the month, or null when they do not. */
  trains(date: string, planned: boolean): string | null
  /** They leave this message unread: no tap, no reply. */
  ignores(date: string, m: Message): boolean
  /** The app is opened at these times of a date, besides when training and tapping a notification. */
  opens(date: string): string[]
  /** Under a stuck lift they say it is too heavy, and then log it as hard. */
  tooHeavy?: boolean
  /** What they answer to "when do you usually train?". */
  timeAnswer: TrainingAnswer
}

const within = (d: string, a: string, b: string) => d >= a && d <= b

export const PEOPLE: Person[] = [
  {
    key: 'early', name: 'Sam', title: 'Sam trains at 6am on Monday, Wednesday and Friday', days: ['Monday', 'Wednesday', 'Friday'], style: 'bodybuilding', goal: 'hypertrophy', seed: 'month|early',
    // Misses Friday 26 March without saying so.
    trains: (d, planned) => (planned && d !== '2027-03-26' ? '06:00' : null),
    ignores: d => within(d, '2027-03-19', '2027-03-21'),
    opens: d => (dayNameOf(d) === 'Tuesday' ? ['12:30'] : []),
    timeAnswer: 'morning',
  },
  {
    key: 'evening', name: 'Priya', title: 'Priya trains at 6:30pm on Tuesday, Thursday and Saturday', days: ['Tuesday', 'Thursday', 'Saturday'], style: 'functional', goal: 'functional', seed: 'month|evening',
    trains: (_d, planned) => (planned ? '18:30' : null),
    // The first time question goes unanswered for a day; then one stretch of ignoring everything, from a note after a session.
    ignores: (d, m) => m.kind === 'ask_time' || (d === '2027-03-11' && m.kind === 'after') || within(d, '2027-03-12', '2027-03-15'),
    opens: d => (['Tuesday', 'Wednesday', 'Thursday'].includes(dayNameOf(d)) ? ['09:00'] : []),
    timeAnswer: 'evening',
  },
  {
    key: 'irregular', name: 'Jo', title: 'Jo trains at any time of day, then stops for three weeks', days: ['Monday', 'Tuesday', 'Thursday', 'Friday'], style: 'hybrid', goal: 'hypertrophy', seed: 'month|irregular',
    trains: d => ({ '2027-03-08': '07:15', '2027-03-09': '20:40', '2027-03-11': '13:05', '2027-04-01': '10:20', '2027-04-02': '19:00' } as Record<string, string>)[d] ?? null,
    ignores: d => within(d, '2027-03-09', '2027-03-31'),
    opens: d => (d === '2027-03-09' ? ['12:00'] : d === '2027-04-01' ? ['10:00'] : []),
    timeAnswer: 'varies',
  },
]

export interface Msg {
  at: number; date: string; time: string; surface: 'chat' | 'phone'; message: Message; by: string; why: string | null
  /** The finding's facts, where the app worked them out. */
  data: Record<string, unknown> | null
  /** What they did, and when (ms); null: nothing. */
  did: string | null; didAt: number | null
}
export interface Finish { date: string; finishedAt: number; appShut: boolean; after: Finding[]; day: WorkoutDay }
export interface Run {
  person: Person; messages: Msg[]; finishes: Finish[]; events: { date: string; /** When, epoch ms, to stand in its place among the messages. */ at: number; text: string }[]
  silent: Map<string, Set<Silent>>; userActs: number[]; trainedAt: number[]; asked: string[]
  mainLifts: Map<string, string>
  usualAtOpen: { at: number; known: boolean }[]
}

export async function simulateMonth(person: Person): Promise<Run> {
  const db = new FakeDb()
  db.columnsOf = realColumns // a read the live database would refuse is refused here
  forgetVisit()
  setSupabaseClient(db.client() as never)
  installMemoryStorage()
  localStorage.clear()
  const pid = `month-${person.key}`
  const profile = {
    id: pid, age: 33, gender: person.key === 'evening' ? 'female' : 'male', height_cm: 175, weight_kg: 80, activity_level: 'moderate',
    fitness_goal: person.goal, equipment_access: 'full_gym', training_style: person.style, training_experience: 'intermediate',
    session_duration_preference: '45-60', recovery_capacity: 'moderate', conditioning_preference: 'tolerate', injuries: [], health_conditions: [],
    dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [], workout_split_preference: 'ai_recommendation', preferred_time: 'morning',
    start_preference: 'train', training_days: ALL_DAYS.map(d => ({ day: d, available: person.days.includes(d) })),
  } as unknown as UserProfile
  setDevClockOverride(pid, PLAN_START)
  let plan: MesocycleWeek[] = await quiet(() => { setRandomSource(seededRngFromKey(person.seed)); try { return generateMesocycle(profile) } finally { resetRandomSource() } })
  const planCreatedAt = `${PLAN_START}T12:00:00`
  const moves: SessionMove[] = []
  const out: Run = { person, messages: [], finishes: [], events: [], silent: new Map(), userActs: [], trainedAt: [], asked: [], mainLifts: new Map(), usualAtOpen: [] }
  const weekNo = (date: string) => Math.floor((Date.parse(date) - Date.parse(PLAN_START)) / (7 * 86_400_000)) + 1
  const weekOf = (date: string) => plan.find(w => w.week_number === weekNo(date))
  const sleep = new Map<string, number>()
  for (let i = -30; i <= SIM_DAYS; i++) sleep.set(addDays(SIM_FROM, i), 450)
  // One bad night each; a run for Priya (read at 9am) and one for Sam, read at 6am after the evening's heads-up had gone.
  if (person.key === 'early') { sleep.set('2027-03-10', 320); sleep.set('2027-03-24', 310); sleep.set('2027-03-25', 330) }
  if (person.key === 'evening') { sleep.set('2027-03-09', 320); sleep.set('2027-03-30', 300); sleep.set('2027-03-31', 320); sleep.set('2027-04-01', 330) }

  db.table('fitness_profiles').push({ id: pid, display_name: person.name, notification_switches: {}, created_at: iso(local(PLAN_START, '09:00')), plan_paused_since: null })
  db.table('push_subscriptions').push({ id: `${pid}-phone`, user_id: pid, endpoint: 'https://push.example/1' })
  const switches = () => db.table('fitness_profiles')[0].notification_switches as Record<string, unknown>
  const sets = () => db.table('exercise_set_logs') as unknown as ExerciseSetLog[]
  const sessions = () => db.table('workout_sessions')
  const sessionRow = (date: string) => {
    let r = sessions().find(x => x.date === date)
    if (!r) { r = { id: `${pid}|${date}`, profile_id: pid, date }; sessions().push(r) }
    return r
  }
  const trainedDates = (until: string) => [...new Set(sets().filter(s => !s.is_warmup && s.date <= until).map(s => s.date))].sort()
  const dayOn = (date: string): WorkoutDay | null => {
    const row = sessions().find(x => x.date === date)
    if (row?.swapped_for_activity || row?.marked_missed || row?.deliberate_rest) return null
    const d = sessionForDate({ date, plan: weekOf(date)?.days ?? [], moves }).day
    return d && d.exercises.length ? d : null
  }
  // ---- logging a session, set by set ------------------------------------------
  const tries = new Map<string, number>()
  const stuckName = () => out.mainLifts.get('stuck')
  const shortOn: Record<string, { gap: number }> = person.key === 'early' ? { '2027-03-17': { gap: 60 } } : person.key === 'evening' ? { '2027-03-16': { gap: 200 } } : {}
  const allTopOn = { early: ['2027-03-12'], evening: ['2027-03-20'], irregular: ['2027-03-08'] }[person.key]
  const bestOn = person.key === 'early' ? '2027-03-15' : person.key === 'evening' ? '2027-03-23' : ''
  let stuckEffort: LiftEffort = 'right'

  async function buildSession(date: string, start: string, history: boolean): Promise<{ day: WorkoutDay; rows: { at: number; row: ExerciseSetLog }[]; shown: Exercise[] } | null> {
    const w = weekNo(date)
    const d = dayOn(date)
    if (!d) return null
    setDevClockOverride(pid, date)
    // The weeks ahead follow the log, as the app's sweep does on open.
    const rf = await quiet(() => forecastFrom({ profileId: pid, mesocycle: plan, profile, planCreatedAt, today: date, throughDate: addDays(date, -1), now: new Date(local(date, start)),
      historyOf: n => getExerciseHistory(pid, getExerciseId(n), 60, { strict: true, localDates: true, progression: true }) }))
    if (rf.changedWeeks.length) plan = rf.next
    const week = weekOf(date)!
    const day = dayOn(date)!
    const layoff = layoffStatus(await getLastWorkingSessionDate(pid, date), date)
    const card = await quiet(() => todaysCardWeights({ profileId: pid, today: date, liveWeek: w, workout: day, liveWeekPlan: week.days, mesocycle: plan, planCreatedAt, currentWeek: week, profile, layoff }))
    const rows: { at: number; row: ExerciseSetLog }[] = []
    const shown: Exercise[] = []
    let t = local(date, start)
    let lifts = 0
    for (const ex of day.exercises) {
      const entry = getExerciseEntry(ex.name)
      const kind = liftKind(ex, entry)
      const { rowEx } = liveRowExercise(ex, { progressedLoads: card.loads, progressedAddedLoads: card.added, layoff, profile, notes: card.notes })
      shown.push(rowEx)
      const r = repRange(rowEx.reps)
      if (!entry || !r || !['loaded', 'bodyweight', 'added', 'assisted'].includes(kind)) continue
      lifts++
      const [low, high] = r
      const n = rowEx.sets ?? 3
      const main = isMainLiftSlot(ex)
      if (main && !out.mainLifts.has('first')) out.mainLifts.set('first', ex.name)
      const key = `${ex.name}|${rowEx.suggested_load_kg}|${low}`
      const k = (tries.get(key) ?? 0) + 1
      tries.set(key, k)
      // What they get: a rep or two into the range, more each time at a weight, sets fading as they go; now and then a rep short.
      const luck = seededRngFromKey(`${person.seed}|${date}|${ex.name}`)
      let at = Math.min(high, low + k + (luck() < 0.4 ? 1 : 0))
      let reps = Array.from({ length: n }, (_, i) => { if (i > 0 && luck() < 0.35) at--; return Math.max(low - (i === n - 1 && luck() < 0.15 ? 1 : 0), at) })
      if (person.key === 'evening' && ex.name === stuckName()) reps = Array.from({ length: n }, () => low)
      if (main && allTopOn.includes(date)) reps = Array.from({ length: n }, () => high)
      const short = main && shortOn[date] ? shortOn[date] : null
      if (short) reps = Array.from({ length: n }, (_, i) => (i === n - 1 ? Math.max(1, low - 3) : Math.min(high, low + 1)))
      const best = main && date === bestOn
      const stuck = person.key === 'evening' && ex.name === stuckName()
      const effort: LiftEffort = stuck ? stuckEffort : 'right'
      reps.forEach((rep, i) => {
        const perSet = rowEx.per_set_load?.[i]?.load_kg ?? rowEx.suggested_load_kg
        const kg = perSet == null ? null : best && i === 0 ? perSet + 2.5 : perSet
        if (i > 0) t += 1000 * (short && i === n - 1 ? short.gap : 180)
        const last = i === n - 1
        const row = {
          id: `s${db.table('exercise_set_logs').length}-${rows.length}`, session_id: `${pid}|${date}`, user_id: pid, date,
          exercise_id: ex.id ?? getExerciseId(ex.name), exercise_name: ex.name, set_number: i + 1, weight_kg: kg ?? 0, reps_completed: rep,
          rpe: week.isCalibrationWeek && i === 0 ? PROBE_RPE.right : last && (main || stuck) && !week.is_deload ? EFFORT_RPE[effort] : null,
          is_bodyweight: kg == null, is_warmup: false, drop_index: 0, unit: 'reps', added_load_kg: rowEx.suggested_added_load_kg ?? null,
          completed_at: iso(t),
        } as unknown as ExerciseSetLog
        rows.push({ at: t, row })
      })
      t += 150_000
    }
    if (lifts === 0) return null
    // A session typed in afterwards: every set carries noon.
    if (history && person.key !== 'irregular' && !(weekNo(date) === 4 && ['Monday', 'Tuesday', 'Wednesday', 'Thursday'].includes(dayNameOf(date)))) for (const r of rows) (r.row as { completed_at?: string }).completed_at = iso(local(date, '12:00'))
    return { day, rows, shown }
  }

  // ---- history in front: weeks 1 to 4 ------------------------------------------
  const hours = seededRngFromKey(`${person.seed}|hours`)
  const anyHour = () => `${String(6 + Math.floor(hours() * 16)).padStart(2, '0')}:${String(5 + Math.floor(hours() * 50)).padStart(2, '0')}`
  for (let date = PLAN_START; date < SIM_FROM; date = addDays(date, 1)) {
    const d = dayOn(date)
    if (!d) continue
    // Weeks 1-4 at their usual hour (Jo at all hours), so the month starts with a log behind it.
    const start = person.key === 'early' ? '06:00' : person.key === 'evening' ? '18:30' : anyHour()
    const s = await buildSession(date, start, true)
    if (!s) continue
    for (const r of s.rows) db.table('exercise_set_logs').push(r.row as unknown as FakeRow)
    Object.assign(sessionRow(date), { finished_at: iso(s.rows[s.rows.length - 1].at + 60_000), is_completed: true })
    if (weekOf(date)!.isCalibrationWeek) {
      const res = await quiet(() => planCalibrationAnchors(plan, profile, weekNo(date), s.day.day, s.rows.map(r => r.row), { liftEased: () => false, adaptationsKnown: true }))
      plan = res.next
    }
  }
  // The lift that will stick (evening): a lift on two of their days.
  if (person.key === 'evening') {
    const wk = weekOf(SIM_FROM)!
    const names = wk.days.flatMap(d => d.exercises.filter(e => e.suggested_load_kg != null && !isMainLiftSlot(e)).map(e => e.name))
    out.mainLifts.set('stuck', names.find((n, i) => names.indexOf(n) !== i) ?? names[0])
  }

  // ---- the app: its own turn (src/lib/coach-app.ts), run as the chat runs it -------
  let current = 0
  db.applyWrites = true
  async function factsRow(): Promise<void> {
    // What Home sends beside it (moment-facts.ts): the weekday pattern and when the plan ends.
    let row = db.table('coach_moment_facts')[0]
    if (!row) { row = { user_id: pid }; db.table('coach_moment_facts').push(row) }
    Object.assign(row, { training_weekdays: person.days, plan_ends_on: addDays(PLAN_START, 16 * 7) })
  }
  const note = (date: string, d: { silent: Silent } | Message | { held: string }) => {
    if ('silent' in d) (out.silent.get(date) ?? out.silent.set(date, new Set()).get(date)!).add(d.silent)
  }

  let chatSeq = 0
  async function openApp(now: number, done?: { day: WorkoutDay; finishedAt: number }, opts: { silentSend?: boolean } = {}): Promise<void> {
    current = now
    const today = localParts(now, ZONE).date
    setDevClockOverride(pid, today)
    await factsRow()
    const monday = mondayOfDate(today)
    const weekDates = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
    const trained = trainedDates(today)
    await quiet(() => refreshPRCacheFromDB(pid))
    forgetVisit() // each open is a visit of its own
    const result = await quiet(() => coachTurn({
      profileId: pid, profile, mesocycle: plan, exercisePlan: plan[0].days, planCreatedAt, now: new Date(now), zone: ZONE,
      today: { finished: false, logs: [] }, adaptationsKnown: true,
      week: { done: weekDates.filter(d => trained.includes(d)).length, planned: weekDates.filter(d => dayOn(d)).length },
      recentBests: pickRecentPRs(getRecordsBeaten(pid), today), proteinTargetG: null,
      sleep: sleepPicture(sleep, today).flag, resting: null, effortGap: null, foodQuiet: false, quiet: false,
      speak: opts.silentSend ? null : {
        openOffer: false, introDone: true, birthdayToday: false, redFlagCheckIn: null,
        write: async (finding, on) => {
          const m = { finding: finding.id } as Message
          return await writeMoment({ finding, ...on, name: person.name }, writer(m))
        },
      },
    }))
    if (result.silent === 'failed_read') throw new Error(`the app could not read at ${iso(now)}`)
    out.usualAtOpen.push({ at: now, known: Object.values(result.usual ?? {}).some(u => !!u) })
    if (done) out.finishes.push({ date: today, finishedAt: done.finishedAt, appShut: !!opts.silentSend, after: result.after, day: done.day })
    if (result.silent && result.silent !== 'not_asked') note(today, { silent: result.silent as Silent })
    const sent = result.sent
    if (!sent) return
    const row = db.table('chat_messages').find(r => r.id === sent.id)!
    const detail = (row.action_data as { detail: { by: string; why?: string } }).detail
    delivered(now, 'chat', sent.message, detail.by, detail.why ?? null, factOf(sent.message, today), sent.id)
  }

  /** The facts a message was made from; null for the app's own few, which have none. */
  const factOf = (m: Message, today: string) => (coachParts(m.fact, { today }) ? m.fact.data ?? null : null)

  function reserve(date: string, moment: string): boolean {
    const t = db.table('coach_notifications_sent')
    if (t.some(r => r.user_id === pid && r.sent_on === date && r.moment === moment)) return false
    t.push({ user_id: pid, sent_on: date, moment, sent_at: iso(current) })
    return true
  }

  // A writer that is not there: it times out, and once writes a line the app must refuse.
  let refused = false
  const writer = (m: Message | null) => async (): Promise<WriterReply> => {
    if (!refused && m?.finding === 'short_set') { refused = true; return 'Your last set fell to 3. Keep your elbows tucked and take 2 minutes.' }
    return { text: null, why: 'timeout' }
  }

  // ---- what they do with a message --------------------------------------------
  interface Ev { at: number; order: number; run: () => Promise<void> }
  const queue: Ev[] = []
  let order = 0
  const push = (at: number, run: () => Promise<void>) => { queue.push({ at, order: order++, run }); queue.sort((a, b) => a.at - b.at || a.order - b.order) }

  function delivered(now: number, surface: 'chat' | 'phone', m: Message, by: string, why: string | null, data: Record<string, unknown> | null, id: string) {
    const date = localParts(now, ZONE).date
    const msg: Msg = { at: now, date, time: hmOf(now), surface, message: m, by, why, data, did: null, didAt: null }
    out.messages.push(msg)
    if (person.ignores(date, m)) return
    // A notification is read when they next look; a chat message is read in front of them.
    const at = now + (surface === 'phone' ? 25 : 2) * 60_000
    push(at, async () => {
      current = at
      const row = db.table('coach_moment_log').find(r => r.chat_message_id === id)
      let did: string | null
      if (m.kind === 'ask_time') {
        did = person.timeAnswer === 'varies' ? 'tapped "It varies"' : `tapped "${person.timeAnswer[0].toUpperCase()}${person.timeAnswer.slice(1)}"`
        switches().training_time = { answer: person.timeAnswer, at: iso(at) }
      } else if (m.chips.includes('Got it')) did = 'tapped "Got it"'
      else if (!m.asks) did = surface === 'phone' ? 'opened the app from it' : null
      else {
        const stuckTap = person.tooHeavy ? (m.chips.find(c => c === "It's been hard" || c === 'It feels too heavy') ?? m.chips[0]) : (m.chips.find(c => c === 'About right') ?? m.chips[0])
        const chip = m.finding === 'stuck_lift' ? stuckTap
          : m.finding === 'week' && m.chips.includes('About right') ? 'About right'
            : m.finding === 'all_top' ? 'It felt easy'
              : m.finding === 'not_logged' ? 'Let it go'
                : m.finding === 'class_clash' ? m.chips[0]
                  : m.chips[1] ?? m.chips[0]
        did = `tapped "${chip}"`
        if (m.finding === 'stuck_lift' && person.tooHeavy) stuckEffort = 'hard'
        db.table('chat_messages').push({ id: `user-${++chatSeq}`, profile_id: pid, role: 'user', content: chip, created_at: iso(at) })
        out.userActs.push(at)
        // Any message they send answers the newest moment of the last 12 hours, as the app marks it.
        const target = answerTarget(db.table('coach_moment_log') as never, at)
        const hit = db.table('coach_moment_log').find(r => r.id === target)
        if (hit) hit.answered_at = iso(at)
      }
      if (did) {
        msg.did = did; msg.didAt = at
        if (row && !row.answered_at) row.answered_at = iso(at)
        if (did) out.userActs.push(at)
      }
      // Tapping a notification opens the app.
      if (surface === 'phone' && did) await openApp(at + 60_000)
    })
  }

  // ---- the server ---------------------------------------------------------------
  const rest = fakeRest(db, out.asked)
  const deps = (now: number): ReachOutDeps => ({
    now: new Date(now),
    listSubscriptions: async () => [{ id: 'sub', user_id: pid, endpoint: 'e', p256dh: 'p', auth: 'a', timezone: ZONE }],
    ...reachOutReads(rest, new Date(now)),
    send: async () => 'ok',
    insertChatMessage: async (_u, msg) => {
      const id = `chat-${++chatSeq}`
      db.table('chat_messages').push({ id, profile_id: pid, role: 'assistant', content: msg.content, created_at: iso(now), action_data: { source: 'reminder', moment: msg.moment, shortcut: msg.shortcut, chips: msg.chips, detail: msg.detail } })
      return id
    },
    deleteChatMessage: async () => {},
    recordMoment: async (_u, moment, chatMessageId, detail) => { db.table('coach_moment_log').push({ id: `log-${++chatSeq}`, user_id: pid, moment, surface: 'phone', chat_message_id: chatMessageId, sent_at: iso(now), answered_at: null, detail }) },
    recordSent: async (_u, date, moment) => { current = now; return reserve(date, moment) },
    unrecordSent: async () => {},
    dropSubscription: async () => {},
    writeWithCoach: undefined,
    onDecision: (_u, date, _hour, d) => {
      note(date, d as never)
      if ('text' in d) {
        const row = db.table('chat_messages').filter(r => r.role === 'assistant').pop()!
        const detail = (row.action_data as { detail: { by: string; why?: string } }).detail
        delivered(now, 'phone', { ...d, text: row.content as string }, detail.by, detail.why ?? null, factOf(d, date), row.id as string)
      }
    },
  })
  async function tick(now: number): Promise<void> {
    current = now
    const d = deps(now)
    // The writer is stubbed per message: it cannot know which one until decide has picked, so it is told here.
    let picked: Message | null = null
    const onDecision = d.onDecision!
    d.writeWithCoach = async () => writer(picked)()
    d.onDecision = (u, date, hour, o) => onDecision(u, date, hour, o)
    d.recordSent = async (u, date, moment) => { current = now; picked = { finding: moment.startsWith('after:') ? 'short_set' : null } as never; return reserve(date, moment) }
    const report = await runReachOut(d)
    if (report.failed) throw new Error(`server run failed at ${iso(now)}`)
  }

  // ---- the month ------------------------------------------------------------------
  for (let i = 0; i < SIM_DAYS; i++) {
    const date = addDays(SIM_FROM, i)
    for (let h = 0; h < 24; h++) push(local(date, `${String(h).padStart(2, '0')}:00`), () => tick(local(date, `${String(h).padStart(2, '0')}:00`)))
    for (const hm of person.opens(date)) push(local(date, hm), () => openApp(local(date, hm)))
    // The session of the day, as the plan stands when the day starts (moves are made the evening before).
    push(local(date, '00:30'), async () => {
      const start = person.trains(date, !!dayOn(date))
      if ((sleep.get(date) ?? 450) < 420) out.events.push({ date, at: local(date, '00:00'), text: `slept ${(sleep.get(date)! / 60).toFixed(1)} hours, a short night` })
      if (!start || !dayOn(date)) {
        if (dayOn(date)) out.events.push({ date, at: local(date, '00:01'), text: `did not train (${dayOn(date)!.focus} was planned)` })
        return
      }
      const beginAt = local(date, start) - 5 * 60_000
      push(beginAt, async () => {
        current = beginAt
        if (!dayOn(date)) return
        await openApp(beginAt)
        await quiet(() => refreshPRCacheFromDB(pid))
        const s = await buildSession(date, start, false)
        if (!s) return
        const finishAt = s.rows[s.rows.length - 1].at + 60_000
        for (const r of s.rows) push(r.at, async () => { db.table('exercise_set_logs').push(r.row as unknown as FakeRow); sessionRow(date); out.trainedAt.push(r.at) })
        push(finishAt, async () => {
          current = finishAt
          Object.assign(sessionRow(date), { finished_at: iso(finishAt), is_completed: true })
          out.trainedAt.push(finishAt)
          // Priya shuts it on the Saturday; Jo after a late one, so nothing may follow by night.
          const appShut = (person.key === 'evening' && date === '2027-03-20') || (person.key === 'irregular' && date === '2027-03-09')
          out.events.push({ date, at: local(date, start), text: `trained ${s.day.focus}, ${clockOf(local(date, start))} to ${clockOf(finishAt)}${appShut ? ', then shut the app straight away' : ''}` })
          await openApp(finishAt, { day: s.day, finishedAt: finishAt }, { silentSend: appShut })
        })
      })
    })
  }

  // ---- what else happens ----------------------------------------------------------
  const event = (date: string, hm: string, text: string, run: () => Promise<void> | void) =>
    push(local(date, hm), async () => { current = local(date, hm); out.events.push({ date, at: current, text }); await run(); await openApp(local(date, hm) + 60_000) })
  if (person.key === 'early') {
    event('2027-03-19', '07:30', 'swapped the bench press for another press', async () => {
      const wk = weekOf('2027-03-19')!
      const d = wk.days.find(x => x.day === 'Monday')!
      const i = d.exercises.findIndex(isMainLiftSlot)
      const cands = await quiet(() => getReplacementCandidates(d.exercises[i].name, profile, []))
      const to = cands.find(c => c.exercise.mechanics_tier === 'tier1_compound') ?? cands[0]
      plan = await quiet(() => swapExerciseInMesocycle({ mesocycle: plan, profile, currentWeekNumber: weekNo('2027-03-19'), dayName: 'Monday', exIndex: i, newExercise: to.exercise, scope: 'permanent' }))
      out.mainLifts.set('swapped_from', d.exercises[i].name)
      out.mainLifts.set('swapped_to', to.exercise.name)
    })
    event('2027-03-23', '12:30', "moved Wednesday's session to Thursday", () => {
      moves.push({ fromDate: '2027-03-24', toDate: '2027-03-25' })
      Object.assign(sessionRow('2027-03-24'), { moved_to_date: '2027-03-25' })
    })
  }
  if (person.key === 'evening') {
    event('2027-03-18', '12:00', "swapped today's session for five-a-side", () => { Object.assign(sessionRow('2027-03-18'), { swapped_for_activity: 'Five-a-side' }) })
    event('2027-03-24', '08:00', "deleted Tuesday's session, logged by mistake", () => {
      db.tables.set('exercise_set_logs', db.table('exercise_set_logs').filter(r => r.date !== '2027-03-23'))
      db.tables.set('workout_sessions', sessions().filter(r => r.date !== '2027-03-23'))
      // What the app will keep about it at step 7: the date, so nobody asks where it went.
      Object.assign(switches(), withSessionDeleted(switches(), '2027-03-23', '2027-03-24'))
    })
    event('2027-03-25', '20:00', 'told the coach about a sharp pain', () => { switches().quiet_until = iso(local('2027-03-27', '20:00')) })
  }

  while (queue.length) {
    const e = queue.shift()!
    if (e.at > local(SIM_TO, '23:59')) break
    await e.run()
  }
  return out
}
