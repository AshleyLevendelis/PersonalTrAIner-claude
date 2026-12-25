// ---------------------------------------------------------------------------
// INVENTED PEOPLE, WEEKS AT A TIME, THROUGH THE SHIPPED CODE (23 Dec 2026). The independent review of his coach messages
// found what 41 checks and three written months had not, by making up 29 people and running every one of them for weeks.
// This is that world, kept: the plan from generateMesocycle (seeded), each card from the card's own readers, the sets from
// a lifter with a strength of his own (sim-users/truth.ts), the app's side from coachTurn, the server's from runReachOut
// at every whole hour, over a database that refuses a column no migration made. WHAT IS CHOSEN HERE is only what a person
// does: when he trains, misses, moves, deletes, pauses, taps or says nothing. The words are the app's own (no writer).
// ---------------------------------------------------------------------------
import { generateMesocycle, setRandomSource, resetRandomSource } from '../../src/lib/exercise-plan'
import { seededRngFromKey } from '../../src/lib/seeded-random'
import { setSupabaseClient } from '../../src/lib/supabase'
import { FakeDb, installMemoryStorage, type FakeRow } from '../sim-users/fake-db'
import { realColumns } from '../schema-columns'
import { savePlanPause } from '../../src/lib/profile-store'
import { forgetVisit } from '../../src/lib/coach-app'
import { fakeRest } from '../coach-month/fake-rest'
import { ALL_DAYS } from '../sim-users/people'
import { Lifter } from '../sim-users/truth'
import { quiet, liftKind, secondsRange } from '../sim-users/sim'
import { setDevClockOverride } from '../../src/lib/dev-clock'
import { getExerciseEntry, getExerciseId } from '../../src/lib/exercise-db'
import { todaysCardWeights, liveRowExercise } from '../../src/lib/todays-card-weights'
import { layoffStatus } from '../../src/lib/layoff'
import { getLastWorkingSessionDate } from '../../src/lib/set-log-store'
import { repRange } from '../../src/lib/set-nudge'
import { EFFORT_RPE, PROBE_RPE } from '../../src/lib/lift-effort'
import { planCalibrationAnchors } from '../../src/lib/calibration-anchor'
import { forecastFrom } from '../../src/lib/reforecast'
import { getExerciseHistory } from '../../src/lib/exercise-history'
import { getReplacementCandidates, swapExerciseInMesocycle } from '../../src/lib/mesocycle-edit'
import { sessionForDate, dayNameOf, addDays, type SessionMove } from '../../src/lib/session-move'
import { dayHasSession } from '../../src/lib/day-verbs'
import { getRecordsBeaten, refreshPRCacheFromDB } from '../../src/lib/pr-engine'
import { pickRecentPRs } from '../../src/lib/dashboard-data'
import { sleepPicture } from '../../src/lib/sleep-nights'
import { mondayOfDate } from '../../src/lib/days-ahead'
import { coachTurn, type CoachTurnInput } from '../../src/lib/coach-app'
import { localParts, withSessionDeleted, type Message } from '../../src/lib/coach-decide'
import { runReachOut, type ReachOutDeps } from '../../supabase/functions/_shared/reach-out'
import { reachOutReads } from '../../supabase/functions/_shared/reach-out-reads'
import type { ExerciseSetLog, MesocycleWeek, UserProfile, WorkoutDay } from '../../src/lib/types'

/** A person: what he does, never what the app should make of it. Chances are from 0 to 1. */
export interface P {
  key: string; title: string; profile: Partial<UserProfile>; days: string[]; weeks: number
  /** When he trains, give or take `jitter` minutes. */
  hour: string; jitter?: number; anyHour?: boolean
  /** From a date, another hour; `answer` where he told Profile so. */
  change?: { from: string; hour: string; answer?: string }
  timeAnswer?: 'morning' | 'lunchtime' | 'evening' | 'varies'
  miss?: number; answer?: number; moveP?: number; own?: number; delP?: number
  /** His last set of the main lift falls three short, some of them on a short rest. */
  shortP?: number
  /** His strength against what the app would guess; reps he will go past the card by; how often he says how hard it was. */
  strong?: number; over?: number; effortP?: number
  /** From this date he does not train again. */
  stop?: string
  swapWeek?: number; pause?: [string, string]; opens?: string[]; zone?: string; sleepBad?: number
  /** No notifications on. */
  phone?: false
}
export const START = '2027-01-04'
type Row = { kg: number | null; added: number | null; assist: number | null; reps: string; sets: number; perSet: (number | null)[]; note: string | null; rest: string }
/** The card as it was drawn on the day he trained. */
export interface Card { date: string; week: number; focus: string; deload: boolean; calib: boolean; rows: Record<string, Row> }
export interface M { at: number; date: string; time: string; surface: 'chat' | 'phone'; m: Message; did: string | null; text: string }
export interface R {
  p: P; msgs: M[]; cards: Card[]; events: { date: string; at: number; text: string }[]; silent: Record<string, number>
  planned: string[]; trained: string[]; deleted: string[]; failedReads: number; finishes: { date: string; at: number; n: number }[]
  /** Every set as it was logged, and the sessions deleted since. */
  log: { at: number; row: ExerciseSetLog }[]; removed: { at: number; date: string }[]
  /** Database reads for each open of the app, and for the same visit ten minutes on. */
  reads: [number, number][]
}

export async function run(p: P): Promise<R> {
  const ZONE = p.zone ?? 'Europe/London'
  process.env.TZ = ZONE
  const db = new FakeDb(); db.columnsOf = realColumns; forgetVisit(); setSupabaseClient(db.client() as never); installMemoryStorage(); localStorage.clear()
  const pid = `people-${p.key}`
  const local = (date: string, hm: string) => new Date(`${date}T${hm}:00`).getTime()
  const iso = (ms: number) => new Date(ms).toISOString()
  const profile = {
    id: pid, age: 33, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'moderate', fitness_goal: 'hypertrophy', equipment_access: 'full_gym', training_style: 'hybrid', training_experience: 'intermediate',
    session_duration_preference: '45-60', recovery_capacity: 'moderate', conditioning_preference: 'tolerate', injuries: [], health_conditions: [], dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [],
    workout_split_preference: 'ai_recommendation', preferred_time: 'morning', start_preference: 'train', training_days: ALL_DAYS.map(d => ({ day: d, available: p.days.includes(d) })), ...p.profile,
  } as unknown as UserProfile
  setDevClockOverride(pid, START)
  let plan: MesocycleWeek[] = await quiet(() => { setRandomSource(seededRngFromKey(`people|${p.key}`)); try { return generateMesocycle(profile) } finally { resetRandomSource() } })
  const planCreatedAt = `${START}T12:00:00`
  const lifter = new Lifter({ i: 0, key: `people|${p.key}`, profile, persona: 'follows', habits: [], trueExperience: profile.training_experience as never, strengthScale: p.strong ?? 1, group: '', weeks: p.weeks })
  const rng = seededRngFromKey(`people|${p.key}|b`)
  const moves: SessionMove[] = []
  const out: R = { p, msgs: [], cards: [], events: [], silent: {}, planned: [], trained: [], deleted: [], failedReads: 0, finishes: [], log: [], removed: [], reads: [] }
  const weekNo = (date: string) => Math.floor((Date.parse(date) - Date.parse(START)) / (7 * 86_400_000)) + 1
  const weekOf = (date: string) => plan.find(w => w.week_number === weekNo(date))
  const sleep = new Map<string, number>()
  for (let i = -30; i <= p.weeks * 7; i++) sleep.set(addDays(START, i), rng() < (p.sleepBad ?? 0) ? 310 : 450)
  db.table('fitness_profiles').push({ id: pid, display_name: 'Alex', notification_switches: {}, created_at: iso(local(START, '09:00')), plan_paused_since: null })
  if (p.phone !== false) db.table('push_subscriptions').push({ id: 'sub', user_id: pid, endpoint: 'e' })
  const prof = () => db.table('fitness_profiles')[0]
  const switches = () => prof().notification_switches as Record<string, unknown>
  const sets = () => db.table('exercise_set_logs') as unknown as ExerciseSetLog[]
  const sessions = () => db.table('workout_sessions')
  const sessionRow = (date: string) => { let r = sessions().find(x => x.date === date); if (!r) { r = { id: `${pid}|${date}`, profile_id: pid, date }; sessions().push(r) } return r }
  const trainedDates = (until: string) => [...new Set(sets().filter(s => !s.is_warmup && s.date <= until).map(s => s.date))].sort()
  const dayOn = (date: string): WorkoutDay | null => {
    const row = sessions().find(x => x.date === date)
    if (row?.swapped_for_activity || row?.marked_missed || row?.deliberate_rest) return null
    const d = sessionForDate({ date, plan: weekOf(date)?.days ?? [], moves }).day
    return d && dayHasSession(d) ? d : null
  }
  let shortNext = false
  async function build(date: string, start: string) {
    const w = weekNo(date); if (!dayOn(date)) return null
    setDevClockOverride(pid, date)
    const rf = await quiet(() => forecastFrom({ profileId: pid, mesocycle: plan, profile, planCreatedAt, today: date, throughDate: addDays(date, -1), now: new Date(local(date, start)), historyOf: n => getExerciseHistory(pid, getExerciseId(n), 60, { strict: true, localDates: true, progression: true }) }))
    if (rf.changedWeeks.length) plan = rf.next
    const week = weekOf(date)!, day = dayOn(date)!
    const layoff = layoffStatus(await getLastWorkingSessionDate(pid, date), date)
    const card = await quiet(() => todaysCardWeights({ profileId: pid, today: date, liveWeek: w, workout: day, liveWeekPlan: week.days, mesocycle: plan, planCreatedAt, currentWeek: week, profile, layoff }))
    const c: Card = { date, week: w, focus: day.focus ?? '', deload: !!week.is_deload, calib: !!week.isCalibrationWeek, rows: {} }
    const rows: { at: number; row: ExerciseSetLog }[] = []
    let t = local(date, start); let main = true
    for (const ex of day.exercises) {
      const entry = getExerciseEntry(ex.name); const kind = liftKind(ex, entry)
      const { rowEx } = liveRowExercise(ex, { progressedLoads: card.loads, progressedAddedLoads: card.added, layoff, profile, notes: card.notes })
      c.rows[ex.name] = { kg: rowEx.suggested_load_kg ?? null, added: rowEx.suggested_added_load_kg ?? null, assist: rowEx.suggested_assistance_kg ?? null, reps: String(rowEx.reps), sets: rowEx.sets ?? 0, perSet: (rowEx.per_set_load ?? []).map(s => s.load_kg ?? null), note: card.notes[ex.name]?.note ?? null, rest: String(rowEx.rest) }
      const secs = kind === 'timed' ? secondsRange(rowEx.reps) : null
      const r = secs ?? repRange(rowEx.reps)
      if (!entry || !r || kind === 'primer') continue
      const [lo, hi] = r; const n = rowEx.sets ?? 3
      const short = shortNext && main && !secs && n > 1; if (short) shortNext = false
      const logged: ExerciseSetLog[] = []
      for (let i = 0; i < n; i++) {
        const kg = rowEx.suggested_load_kg == null ? null : rowEx.per_set_load?.[i]?.load_kg ?? rowEx.suggested_load_kg
        const cap = kind === 'other' ? hi + 1 - i * 0.6 + rng() * 2 : lifter.capacity(entry, kg, rowEx.suggested_added_load_kg ?? null, i)
        let reps = secs ? Math.max(5, Math.min(hi, lo + Math.floor(rng() * (hi - lo + 1)))) : Math.max(0, Math.min(hi + (p.over ?? 0), Math.floor(cap - 1 + rng() - 0.5)))
        if (reps <= 0) reps = Math.max(1, Math.floor(cap))
        if (short && i === n - 1) reps = Math.max(1, lo - 3)
        const short2 = short && rng() < 0.5
        if (i > 0) t += 1000 * (short2 && i === n - 1 ? 60 : 150 + Math.floor(rng() * 40))
        const row = { id: `s${out.log.length}-${rows.length}`, session_id: `${pid}|${date}`, user_id: pid, date, exercise_id: ex.id ?? getExerciseId(ex.name), exercise_name: ex.name, set_number: i + 1, weight_kg: kg ?? 0, reps_completed: reps,
          rpe: null, is_bodyweight: kg == null, is_warmup: false, drop_index: 0, unit: secs ? 'seconds' : 'reps', added_load_kg: rowEx.suggested_added_load_kg ?? null, completed_at: iso(t) } as unknown as ExerciseSetLog
        rows.push({ at: t, row }); logged.push(row)
      }
      const last = logged[logged.length - 1]
      if (last && !secs) {
        const left = kind === 'other' ? 2 : lifter.capacity(entry, last.weight_kg || null, rowEx.suggested_added_load_kg ?? null, n - 1) - last.reps_completed
        const eff = last.reps_completed < lo || left <= 0.5 ? 'hard' : left >= 4 ? 'easy' : 'right'
        if (week.isCalibrationWeek) logged[0].rpe = PROBE_RPE[eff]
        else if (!week.is_deload && rng() < (p.effortP ?? 0.6)) last.rpe = EFFORT_RPE[eff]
      }
      main = false; t += 150_000
    }
    out.cards.push(c)
    return { day, rows, cardio: day.exercises.length === 0 ? day.plannedActivity : null }
  }
  let current = 0; db.applyWrites = true
  
  async function openApp(now: number, extra: Partial<CoachTurnInput> = {}) {
    current = now
    const today = localParts(now, ZONE).date
    setDevClockOverride(pid, today)
    let row = db.table('coach_moment_facts')[0]; if (!row) { row = { user_id: pid }; db.table('coach_moment_facts').push(row) }
    Object.assign(row, { training_weekdays: p.days, plan_ends_on: addDays(START, plan.length * 7) })
    const monday = mondayOfDate(today), weekDates = Array.from({ length: 7 }, (_, i) => addDays(monday, i)), trained = trainedDates(today)
    await quiet(() => refreshPRCacheFromDB(pid))
    const paused = !!prof().plan_paused_since
    const reads0 = db.reads
    forgetVisit() // each open is a visit of its own
    const input = {
      profileId: pid, profile: { ...profile, plan_paused_since: prof().plan_paused_since as never }, mesocycle: plan, exercisePlan: plan[0].days, planCreatedAt, now: new Date(now), zone: ZONE, today: { finished: false, logs: [] }, adaptationsKnown: true,
      week: { done: weekDates.filter(d => trained.includes(d)).length, planned: weekDates.filter(d => dayOn(d)).length }, recentBests: pickRecentPRs(getRecordsBeaten(pid), today), proteinTargetG: null,
      sleep: p.sleepBad ? sleepPicture(sleep, today).flag : null, resting: null, effortGap: null, foodQuiet: false, quiet: paused,
      speak: { openOffer: false, introDone: true, birthdayToday: false, redFlagCheckIn: null, write: async () => null }, readKey: 'k', ...extra,
    } as CoachTurnInput
    const res = await quiet(() => coachTurn(input))
    // What the same visit costs ten minutes later, nothing having changed.
    const cold = db.reads - reads0, before = db.reads
    await quiet(() => coachTurn({ ...input, now: new Date(now + 600_000), speak: null }))
    out.reads.push([cold, db.reads - before])
    if (res.silent === 'failed_read') { out.failedReads++ }
    if (res.silent) out.silent[res.silent] = (out.silent[res.silent] ?? 0) + 1
    if (!res.sent) return res
    delivered(now, 'chat', { ...res.sent.message, text: res.sent.content }, res.sent.id)
    return res
  }
  interface Ev { at: number; o: number; run: () => Promise<void> }
  const queue: Ev[] = []; let o = 0
  const push = (at: number, run: () => Promise<void>) => { queue.push({ at, o: o++, run }); queue.sort((a, b) => a.at - b.at || a.o - b.o) }
  let seq = 0
  function delivered(now: number, surface: 'chat'|'phone', m: Message, id: string) {
    const lp = localParts(now, ZONE)
    const msg: M = { at: now, date: lp.date, time: `${String(Math.floor(lp.minute / 60)).padStart(2, '0')}:${String(lp.minute % 60).padStart(2, '0')}`, surface, m, did: null, text: m.text }
    out.msgs.push(msg)
    const say = m.kind === 'ask_time' ? rng() < 0.8 : rng() < (p.answer ?? 0.6)
    if (!say) return
    const at = now + (surface === 'phone' ? 25 : 2) * 60_000
    push(at, async () => {
      const row = db.table('coach_moment_log').find(r => r.chat_message_id === id)
      if (m.kind === 'ask_time') switches().training_time = { answer: p.timeAnswer ?? 'evening', at: iso(at) }
      const chip = m.kind === 'ask_time' ? p.timeAnswer ?? 'evening' : m.chips.includes('Got it') ? 'Got it' : m.chips[Math.floor(rng() * m.chips.length)] ?? 'open'
      msg.did = chip
      if (chip !== 'Got it' && m.kind !== 'ask_time') db.table('chat_messages').push({ id: `u-${++seq}`, profile_id: pid, role: 'user', content: chip, created_at: iso(at) })
      if (row && !row.answered_at) row.answered_at = iso(at)
      if (surface === 'phone') await openApp(at + 60_000)
    })
  }
  const rest = fakeRest(db, [])
  const deps = (now: number): ReachOutDeps => ({
    now: new Date(now), listSubscriptions: async () => (p.phone === false ? [] : [{ id: 'sub', user_id: pid, endpoint: 'e', p256dh: 'p', auth: 'a', timezone: ZONE }]), ...reachOutReads(rest, new Date(now)), send: async () => 'ok',
    insertChatMessage: async (_u, msg) => { const id = `chat-${++seq}`; db.table('chat_messages').push({ id, profile_id: pid, role: 'assistant', content: msg.content, created_at: iso(now), action_data: { source: 'reminder', moment: msg.moment, shortcut: msg.shortcut, chips: msg.chips, detail: msg.detail } }); return id },
    deleteChatMessage: async () => {}, recordMoment: async (_u, moment, chatMessageId, detail) => { db.table('coach_moment_log').push({ id: `log-${++seq}`, user_id: pid, moment, surface: 'phone', chat_message_id: chatMessageId, sent_at: iso(now), answered_at: null, detail }) },
    recordSent: async (_u, date, moment) => { const t = db.table('coach_notifications_sent'); if (t.some(r => r.user_id === pid && r.sent_on === date && r.moment === moment)) return false; t.push({ user_id: pid, sent_on: date, moment }); return true },
    unrecordSent: async (_u, date, moment) => { db.tables.set('coach_notifications_sent', db.table('coach_notifications_sent').filter(r => !(r.sent_on === date && r.moment === moment))) }, dropSubscription: async () => {}, writeWithCoach: undefined,
    onDecision: (_u, _d, _h, d) => { if ('silent' in d) out.silent['p:' + d.silent] = (out.silent['p:' + d.silent] ?? 0) + 1; if ('text' in d) { const row = db.table('chat_messages').filter(r => r.role === 'assistant').pop()!; delivered(now, 'phone', { ...d, text: row.content as string }, row.id as string) } },
  })
  const hm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
  const TO = addDays(START, p.weeks * 7 - 1)
  for (let date = START; date <= TO; date = addDays(date, 1)) {
    const d0 = date
    for (let h = 7; h <= 21; h++) push(local(d0, hm(h * 60)), async () => { current = local(d0, hm(h * 60)); const r = await quiet(() => runReachOut(deps(local(d0, hm(h * 60))))); if (r.failed) throw new Error('server failed ' + d0) })
    for (const t of p.opens ?? []) push(local(d0, t), async () => { await openApp(local(d0, t)) })
    push(local(d0, '00:20'), async () => {
      if (p.change?.answer && d0 === p.change.from) { switches().training_time = { answer: p.change.answer, at: iso(local(d0, '00:20')) }; out.events.push({ date: d0, at: local(d0, '00:20'), text: `told Profile: ${p.change.answer}` }); await openApp(local(d0, '07:30')) }
      if (p.pause && d0 === p.pause[0]) { current = local(d0, '00:20'); await savePlanPause(pid, d0); out.events.push({ date: d0, at: local(d0, '00:20'), text: 'paused the plan' }) }
      if (p.pause && d0 === p.pause[1]) { await savePlanPause(pid, null, d0); out.events.push({ date: d0, at: local(d0, '00:20'), text: 'resumed the plan' }) }
      if (p.swapWeek && weekNo(d0) === p.swapWeek && dayNameOf(d0) === 'Monday') {
        const wk = weekOf(d0)!; const d = wk.days.find(x => x.exercises.length)!; const i = d.exercises.findIndex(e => e.suggested_load_kg != null)
        if (i >= 0) { const cands = await quiet(() => getReplacementCandidates(d.exercises[i].name, profile, [])); if (cands[0]) { const from = d.exercises[i].name; plan = await quiet(() => swapExerciseInMesocycle({ mesocycle: plan, profile, currentWeekNumber: weekNo(d0), dayName: d.day, exIndex: i, newExercise: cands[0].exercise, scope: 'permanent' })); out.events.push({ date: d0, at: local(d0, '00:20'), text: `swapped ${from} for ${cands[0].exercise.name}` }); } }
      }
      const paused = !!prof().plan_paused_since
      const d = dayOn(d0)
      if (d) out.planned.push(d0)
      if (paused) return
      if (d && (p.moveP ?? 0) > 0 && rng() < p.moveP! && !dayOn(addDays(d0, 1)) && dayNameOf(d0) !== 'Sunday') {
        moves.push({ fromDate: d0, toDate: addDays(d0, 1) }); Object.assign(sessionRow(d0), { moved_to_date: addDays(d0, 1) }); out.events.push({ date: d0, at: local(d0, '00:20'), text: `moved ${d.focus} to tomorrow` }); return
      }
      if (!d) {
        if ((p.own ?? 0) > 0 && rng() < p.own! && trainedDates(d0).length > 2) push(local(d0, '10:00'), async () => {
          const heavy = new Map<string, number>(); for (const s of sets()) if (Number(s.weight_kg) > 0) heavy.set(s.exercise_name, Math.max(heavy.get(s.exercise_name) ?? 0, Number(s.weight_kg)))
          let t = local(d0, '10:00')
          for (const [name, kg] of [...heavy].slice(0, 2)) for (let i = 0; i < 3; i++) { t += 180_000; const row = { id: `o${out.log.length}`, session_id: `${pid}|${d0}`, user_id: pid, date: d0, exercise_id: getExerciseId(name), exercise_name: name, set_number: i + 1, weight_kg: Math.max(2, Math.round(kg * 0.8 / 2.5) * 2.5), reps_completed: 10, rpe: null, is_bodyweight: false, is_warmup: false, drop_index: 0, unit: 'reps', added_load_kg: null, completed_at: iso(t) } as unknown as ExerciseSetLog; db.table('exercise_set_logs').push(row as unknown as FakeRow); out.log.push({ at: t, row }) }
          Object.assign(sessionRow(d0), { finished_at: iso(t + 60_000) }); out.events.push({ date: d0, at: t, text: 'did a workout of his own' })
          await openApp(t + 60_000)
        })
        return
      }
      if (rng() < (p.miss ?? 0) || (p.stop && d0 >= p.stop)) { out.events.push({ date: d0, at: local(d0, '00:21'), text: `did not train (${d.focus} was planned)` }); return }
      const [H, MM] = (p.anyHour ? hm(6 * 60 + Math.floor(rng() * 14 * 60)) : p.change && d0 >= p.change.from ? p.change.hour : p.hour).split(':').map(Number)
      const start = hm(Math.max(1, Math.min(1380, H * 60 + MM + Math.round((rng() - 0.5) * 2 * (p.jitter ?? 15)))))
      push(local(d0, start) - 300_000, async () => {
        current = local(d0, start) - 300_000
        await openApp(current)
        if (rng() < (p.shortP ?? 0)) shortNext = true
        const s = await build(d0, start); if (!s) return
        if (s.cardio) {
          const a = s.cardio as { activity: string; duration?: number; targetMinutes?: number; durationMinutes?: number; targetRpe?: number }
          const mins = a.duration ?? a.targetMinutes ?? a.durationMinutes ?? 30; const end = local(d0, start) + mins * 60_000
          push(end, async () => { db.table('cardio_logs').push({ id: `c${++seq}`, user_id: pid, date: d0, activity_name: a.activity, duration_minutes: mins, rpe: a.targetRpe ?? 4, completed_at: iso(end), started_at: iso(local(d0, start)) }); out.trained.push(d0); out.finishes.push({ date: d0, at: end, n: 0 }); out.events.push({ date: d0, at: end, text: `did ${a.activity}, ${mins} minutes` }); await openApp(end + 30_000) })
          return
        }
        if (!s.rows.length) return
        const fin = s.rows[s.rows.length - 1].at + 60_000
        for (const r of s.rows) push(r.at, async () => { db.table('exercise_set_logs').push(r.row as unknown as FakeRow); out.log.push(r); sessionRow(d0) })
        push(fin, async () => {
          Object.assign(sessionRow(d0), { finished_at: iso(fin), is_completed: true }); out.trained.push(d0); out.finishes.push({ date: d0, at: fin, n: s.rows.length })
          out.events.push({ date: d0, at: fin, text: `trained ${s.day.focus} (w${weekNo(d0)}${weekOf(d0)!.is_deload ? ' deload' : weekOf(d0)!.isCalibrationWeek ? ' testing' : ''})` })
          await openApp(fin)
          if (weekOf(d0)!.isCalibrationWeek || s.day.exercises.some(e => (e as { calibration_ramp?: string }).calibration_ramp === 'block')) { const r = await quiet(() => planCalibrationAnchors(plan, profile, weekNo(d0), s.day.day, s.rows.map(x => x.row), { liftEased: () => false, adaptationsKnown: true })); plan = r.next }
          if (rng() < (p.delP ?? 0)) push(fin + 3_600_000, async () => {
            db.tables.set('exercise_set_logs', db.table('exercise_set_logs').filter(r => r.date !== d0)); db.tables.set('workout_sessions', sessions().filter(r => r.date !== d0)); Object.assign(switches(), withSessionDeleted(switches(), d0, d0)); out.deleted.push(d0); out.removed.push({ at: fin + 3_600_000, date: d0 }); out.events.push({ date: d0, at: fin + 3_600_000, text: 'deleted the session' }); await openApp(fin + 3_660_000)
          })
        })
      })
      if (dayNameOf(d0) === 'Sunday') lifter.endWeek(true)
    })
    push(local(d0, '23:50'), async () => { if (dayNameOf(d0) === 'Sunday') lifter.endWeek(true) })
  }
  while (queue.length) { const e = queue.shift()!; if (e.at > local(TO, '23:59')) break; await e.run() }
  return out
}
