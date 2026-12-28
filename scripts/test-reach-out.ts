/**
 * THE COACH REACHING SOMEONE WHOSE APP IS SHUT — driven end to end, with fakes,
 * before its first real run.
 *
 * Step 5 of docs/plans/coach-messages-that-coach.md (his brief of 22 Dec 2026).
 * The run (reach-out.ts), its own queries (reach-out-reads.ts, answered from a
 * fake that filters as it is asked) and the app's own decision (coach-decide.ts).
 * A read that failed is silence; every read names the person.
 */
import { readFileSync } from 'node:fs'
import { runReachOut, sessionOn, stateFor, type ReachOutDeps, type PushPayload, type PushSubscriptionRow } from '../supabase/functions/_shared/reach-out'
import { reachOutReads } from '../supabase/functions/_shared/reach-out-reads'
import { localParts } from '../src/lib/coach-decide'
import { FakeDb, type FakeRow } from './sim-users/fake-db'
import { fakeRest } from './coach-month/fake-rest'

// Any words a push carries: the service worker shows what it is given.
const appNotification = (k: string) => `The coach's words about ${k}.`

let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`    ✓ ${label}`)
  else { failures++; console.error(`    ✗ ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 500)}` : ''}`) }
}

const ME = 'me-1', OTHER = 'you-2'
const ZONE = 'Europe/London'
const MON = '2026-12-21', TUE = '2026-12-22' // GMT, so local time is the instant's own
const at = (date: string, hm: string) => Date.parse(`${date}T${hm}:00Z`)

/** A packet the app sent on Monday at noon: a heads-up for Tuesday, a usual time learnt at 7am. */
const usual = Object.fromEntries(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(d => [d, { min: 420, basis: 'learnt' }]))
const aim = (forDate: string) => ({
  id: 'before_session', kind: 'before', forDate, subject: 'bench-press', state: '80|8/8/7|8',
  data: { session: 'Push', lift: { name: 'Bench Press', set: 'bench', on: 'bench' }, sets: 3, last: { when: 'last', w: { k: 'load', words: '80kg' }, reps: [8, 8, 7] }, next: { w: { k: 'load', words: '80kg' }, way: 'same', low: 6, high: 8 } },
})
const packet = (o: Record<string, unknown> = {}) => ({
  coach: { v: 2, at: new Date(at(MON, '12:00')).toISOString(), zone: ZONE, zoneSince: null, usual, days: { [MON]: { session: null }, [TUE]: { session: 'Push' } }, findings: [aim(TUE)], foodQuiet: false, ...o },
})

interface World {
  db: FakeDb; asked: string[]; pushes: { sub: string; payload: PushPayload }[]; deleted: string[]; unreserved: string[]; dropped: string[]; moments: Record<string, unknown>[]; inserted: number
}
function world(over: { facts?: unknown; marks?: FakeRow[]; sets?: FakeRow[]; chat?: FakeRow[]; log?: FakeRow[]; switches?: Record<string, unknown>; profile?: FakeRow } = {}): World {
  const db = new FakeDb()
  db.table('fitness_profiles').push({ id: ME, display_name: 'Sam', notification_switches: over.switches ?? {}, created_at: '2026-11-01T09:00:00Z', plan_paused_since: null, ...over.profile })
  if (over.facts !== null) db.table('coach_moment_facts').push({ user_id: ME, training_weekdays: ['Tuesday', 'Friday'], plan_ends_on: '2027-03-01', days_ahead: over.facts ?? packet() })
  db.table('exercise_set_logs').push(...(over.sets ?? [{ user_id: ME, completed_at: '2026-12-18T07:30:00Z' }]))
  db.table('workout_sessions').push(...(over.marks ?? []))
  db.table('chat_messages').push(...(over.chat ?? []))
  db.table('coach_moment_log').push(...(over.log ?? []))
  return { db, asked: [], pushes: [], deleted: [], unreserved: [], dropped: [], moments: [], inserted: 0 }
}

function depsFor(w: World, now: number, over: Partial<ReachOutDeps> = {}, devices: PushSubscriptionRow[] = [{ id: 'd1', user_id: ME, endpoint: 'e', p256dh: 'p', auth: 'a', timezone: ZONE }]): ReachOutDeps {
  return {
    now: new Date(now),
    listSubscriptions: async () => devices,
    ...reachOutReads(fakeRest(w.db, w.asked), new Date(now)),
    send: async (sub, payload) => { w.pushes.push({ sub: sub.id, payload }); return 'ok' },
    insertChatMessage: async (_u, m) => {
      const id = `chat-${++w.inserted}`
      w.db.table('chat_messages').push({ id, profile_id: ME, role: 'assistant', content: m.content, created_at: new Date(now).toISOString(), action_data: { source: 'reminder', moment: m.moment, shortcut: m.shortcut, chips: m.chips, detail: m.detail } })
      return id
    },
    deleteChatMessage: async (_u, id) => { w.deleted.push(id) },
    recordMoment: async (user, moment, chat_message_id, detail) => { w.moments.push({ user, moment, chat_message_id, detail }) },
    recordSent: async (_u, date, moment) => {
      const t = w.db.table('coach_notifications_sent')
      if (t.some(r => r.sent_on === date && r.moment === moment)) return false
      t.push({ user_id: ME, sent_on: date, moment }); return true
    },
    unrecordSent: async (_u, date, moment) => { w.unreserved.push(`${date} ${moment}`) },
    dropSubscription: async id => { w.dropped.push(id) },
    ...over,
  }
}

/** Monday 19:05: the evening before an early session. */
const EVE = at(MON, '19:05')
const go = async (w: World, now = EVE, over: Partial<ReachOutDeps> = {}, devices?: PushSubscriptionRow[]) => {
  const d = depsFor(w, now, over, devices)
  const said: unknown[] = []
  const errors = console.error, warns = console.warn
  console.error = () => {}; console.warn = () => {}
  try { return { report: await runReachOut({ ...d, onDecision: (_u, _d, _h, o) => said.push(o) }), said: said[said.length - 1] as { silent?: string; finding?: string; forDate?: string; held?: string } | undefined } } finally { console.error = errors; console.warn = warns }
}
const bubble = (w: World) => w.db.table('chat_messages').filter(r => r.role === 'assistant').pop() as { content: string; action_data: Record<string, any> } | undefined // eslint-disable-line @typescript-eslint/no-explicit-any
const logRow = (moment: string, date: string, hm: string, o: FakeRow = {}): FakeRow => ({ id: `l-${moment}-${date}`, user_id: ME, moment, surface: 'phone', chat_message_id: `old-${moment}-${date}`, sent_at: new Date(at(date, hm)).toISOString(), answered_at: null, ...o })

async function main() {
  console.log('\n1. One message, the whole road')
  {
    const w = world()
    const { report } = await go(w)
    const m = bubble(w)
    check('the evening before an early session, one message goes: in the chat and on the phone, the same words',
      report.sent === 1 && w.pushes.length === 1 && m?.content === w.pushes[0].payload.body && w.pushes[0].payload.messageId === 'chat-1' && w.pushes[0].payload.title === 'Trainer' && w.pushes[0].payload.url === '/#/tab/chat', { report, m, p: w.pushes })
    check('...built from the fact in the packet', /^Push tomorrow\. Last time you got 8, 8 and 7 at 80kg on bench\./.test(m?.content ?? ''), m?.content)
    check('...its buttons and shortcut ride on the chat row', JSON.stringify(m?.action_data.chips) === '["Got it","Can\'t tomorrow"]' && m?.action_data.source === 'reminder' && m?.action_data.moment === 'before', m?.action_data)
    check('the moment log gets the message\'s KIND, which the limits are read back from', w.moments.length === 1 && w.moments[0].moment === 'before' && w.moments[0].user === ME && w.moments[0].chat_message_id === 'chat-1', w.moments)
    const d = (w.moments[0]?.detail ?? {}) as Record<string, unknown>
    check('...with what it was about and who wrote it, the same on the chat row', d.point === 'bench-press/before_session' && d.state === '80|8/8/7|8' && d.for_date === TUE && d.by === 'fixed' && d.why === 'no writer' && JSON.stringify(m?.action_data.detail) === JSON.stringify(d), d)
    check('...reserved under the session\'s own date', w.db.table('coach_notifications_sent').map(r => r.moment).join() === `before:${TUE}`, w.db.table('coach_notifications_sent'))
    check('EVERY read the run made names this person', w.asked.length >= 9 && w.asked.every(q => q.includes(`eq.${ME}`) && !q.includes(OTHER)), w.asked.filter(q => !q.includes(`eq.${ME}`)))
    const again = await go(w, at(MON, '20:05'))
    check('an hour later: nothing more', again.report.sent === 0 && w.pushes.length === 1, again)
  }

  console.log('\n2. What the ledger and the chat say about what was already sent')
  {
    const unanswered = [logRow('other', MON, '09:00', { detail: { point: 'x/y', state: '1' } })]
    let r = await go(world({ log: unanswered }))
    check('an unanswered message holds everything back', r.said?.silent === 'unanswered' && r.report.sent === 0, r)
    r = await go(world({ log: unanswered, chat: [{ id: 'u', profile_id: ME, role: 'user', content: 'ok', created_at: new Date(at(MON, '10:00')).toISOString() }] }))
    check('...a message of theirs answers it', r.report.sent === 1, r)
    r = await go(world({ log: unanswered, sets: [{ user_id: ME, completed_at: '2026-12-21T10:00:00Z' }] }))
    check('...so does training', r.report.sent === 1, r)
    r = await go(world({ log: [logRow('other', MON, '09:00', { answered_at: new Date(at(MON, '10:00')).toISOString() })] }))
    check('...and a tap', r.report.sent === 1, r)
    r = await go(world({ log: [logRow('other', MON, '09:00')], chat: [{ id: 'u', profile_id: OTHER, role: 'user', content: 'ok', created_at: new Date(at(MON, '10:00')).toISOString() }] }))
    check('...but not somebody else\'s message', r.said?.silent === 'unanswered', r)
    // Before the migration the log row has no detail: the chat row carries it.
    const bare = logRow('before', MON, '08:00', { answered_at: new Date(at(MON, '09:00')).toISOString(), chat_message_id: 'c-9' })
    r = await go(world({ log: [bare], chat: [{ id: 'c-9', profile_id: ME, role: 'assistant', content: 'x', created_at: new Date(at(MON, '08:00')).toISOString(), action_data: { source: 'reminder', moment: 'before', detail: { for_date: TUE, point: 'bench-press/before_session', state: '80|8/8/7|8' } } }] }))
    check('before the migration the chat row\'s detail stands: that session has had its message', r.said?.silent === 'had_one' && r.report.sent === 0, r)
    r = await go(world({ log: unanswered, chat: [{ id: 'a', profile_id: ME, role: 'assistant', content: 'A reply', created_at: new Date(at(MON, '10:00')).toISOString() }] }))
    check('...and the coach\'s own later words never answer for them', r.said?.silent === 'unanswered', r)
    r = await go(world({ sets: [{ user_id: ME, completed_at: '2026-11-05T07:30:00Z' }] }), at(MON, '12:00'))
    check('weeks past a lapse\'s two messages, an old log means silence', r.said?.silent === 'gone_quiet' && r.report.sent === 0, r)
  }

  console.log('\n3. The days as they left them, read live over the packet')
  {
    const live = (o: { marks?: Record<string, { rest?: boolean; swapped?: boolean; missed?: boolean }>; movedTo?: Record<string, string> } = {}) => ({ marks: {}, movedTo: {}, ...o })
    const row = { training_weekdays: ['Tuesday', 'Friday'], plan_ends_on: '2027-03-01' }
    const p = { days: { [TUE]: { session: 'Push' } } } as never
    check('the packet\'s session, else the weekday pattern, and nothing after the plan', sessionOn(TUE, row, p, live(), null) === 'Push' && sessionOn('2026-12-25', row, p, live(), null) === '' && sessionOn('2026-12-24', row, p, live(), null) === null && sessionOn('2027-03-02', row, p, live(), null) === null)
    check('nothing before the profile existed', sessionOn('2026-12-18', row, null, live(), '2026-12-19') === null && sessionOn('2026-12-25', row, null, live(), '2026-12-19') === '')
    check('a rest or swapped day has none', sessionOn(TUE, row, p, live({ marks: { [TUE]: { rest: true } } }), null) === null && sessionOn(TUE, row, p, live({ marks: { [TUE]: { swapped: true } } }), null) === null)
    check('a moved session is on the new day and not the old', sessionOn(TUE, row, p, live({ movedTo: { [TUE]: '2026-12-23' } }), null) === null && sessionOn('2026-12-23', row, p, live({ movedTo: { [TUE]: '2026-12-23' } }), null) === 'Push')
    let w = world({ marks: [{ profile_id: ME, date: TUE, moved_to_date: '2026-12-23' }] })
    let r = await go(w)
    check('a session moved after the packet: no heads-up the night before the old day', r.report.sent === 0, r)
    r = await go(w, at(TUE, '19:05'))
    check('...it goes the night before the new one, with the same fact', r.report.sent === 1 && /^Push tomorrow/.test(bubble(w)?.content ?? '') && (w.moments[0]?.detail as { for_date?: string }).for_date === '2026-12-23', { r, b: bubble(w)?.content })
    r = await go(world({ marks: [{ profile_id: ME, date: TUE, swapped_for_activity: 'Swim' }] }))
    check('a swapped day: nothing', r.report.sent === 0, r)
    r = await go(world({ marks: [{ profile_id: OTHER, date: TUE, swapped_for_activity: 'Swim' }] }))
    check('...someone else\'s swap changes nothing here', r.report.sent === 1, r)
    r = await go(world({ marks: [{ profile_id: ME, date: MON, marked_missed: true }], facts: packet({ days: { [MON]: { session: 'Push' }, [TUE]: { session: null } }, findings: [] }) }), at(TUE, '12:00'))
    check('a session they declared missed is never called "not logged"', r.report.sent === 0, r)
    r = await go(world({ log: [logRow('other', MON, '09:00')], marks: [{ profile_id: ME, date: MON, finished_at: '2026-12-21T10:00:00Z' }] }))
    check('a session finished since counts as training: it answers', r.report.sent === 1 || r.said?.silent === 'stale', r)
  }

  console.log('\n4. What goes stale, and what an app that has not updated gets')
  {
    let r = await go(world({ sets: [{ user_id: ME, completed_at: '2026-12-21T16:00:00Z' }] }))
    check('something logged since the packet: nothing about a lift from it', r.said?.silent === 'stale' && r.report.sent === 0, r)
    const old = { training_weekdays: ['Monday', 'Tuesday'] }
    let w = world({ facts: undefined })
    w.db.tables.set('coach_moment_facts', [{ user_id: ME, ...old, days_ahead: { asOf: MON, days: {} } }])
    r = await go(w, at(TUE, '12:00'))
    check('no packet: "isn\'t logged yesterday" is said, from the pattern and the live log', r.report.sent === 1 && bubble(w)?.content.startsWith("Monday's session isn't logged.") === true, { r, b: bubble(w)?.content })
    w = world({ facts: undefined })
    w.db.tables.set('coach_moment_facts', [{ user_id: ME, ...old }])
    r = await go(w)
    check('...and never a heads-up or today\'s (no usual time)', r.report.sent === 0, r)
    w = world({ facts: undefined, sets: [{ user_id: ME, completed_at: '2026-12-11T07:30:00Z' }] })
    w.db.tables.set('coach_moment_facts', [{ user_id: ME, training_weekdays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] }])
    r = await go(w, at('2026-12-17', '08:00'))
    check('...no comeback on a training day whose time is not known: the session may still be coming', r.said?.silent === 'session_ahead' && r.report.sent === 0, r)
    r = await go(w, at('2026-12-19', '08:00'))
    check('...the comeback still goes, on the rest day after it', r.said?.finding === 'comeback' && bubble(w)?.action_data.moment === 'comeback', r)
    const sw = { training_time: { answer: 'evening', at: new Date(at(MON, '13:00')).toISOString() } }
    const usualOf = (facts: unknown, switches: Record<string, unknown>, now = EVE) => stateFor({ now: new Date(now), timezone: ZONE, row: facts as never, settings: { switches, name: null, pausedSince: null, createdOn: null }, live: { activityDates: [], lastTrainedAt: null, lastUserMessageAt: null, marks: {}, movedTo: {} }, ledger: { log: [], chat: [] } }).state.usual.Tuesday
    const older = { training_time: { answer: 'evening', at: new Date(at(MON, '09:00')).toISOString() } }
    check('the usual time is the packet\'s; an answer given since it was made is what they said last, so it wins, and it stands in where there is none', usualOf({ days_ahead: packet() }, older)?.min === 420 && usualOf({ days_ahead: packet() }, sw)?.min === 1080 && usualOf({}, sw)?.min === 1080 && usualOf({ days_ahead: packet({ usual: {} }) }, sw)?.min === 1080 && usualOf({ days_ahead: packet({ usual: {} }) }, { training_time: { answer: 'evening', at: new Date(at(MON, '09:00')).toISOString() } }) === null)
    check('...a packet\'s usual times stand for 56 days', usualOf({ days_ahead: packet() }, {}, at('2027-02-14', '12:00'))?.min === 420 && usualOf({ days_ahead: packet() }, {}, at('2027-02-16', '12:00')) === null)
  }

  console.log('\n5. Quiet, and failures')
  {
    let w = world()
    let r = await go(w, at(MON, '07:00'))
    check('at night nothing is even read', r.said?.silent === 'quiet_hours' && w.asked.length === 0, { r, asked: w.asked.length })
    r = await go(world(), at(MON, '21:00'))
    check('...from 9pm on', r.said?.silent === 'quiet_hours', r)
    r = await go(world({ switches: { quiet_until: new Date(at(TUE, '09:00')).toISOString() } }))
    check('a red flag keeps it quiet', r.said?.silent === 'red_flag', r)
    r = await go(world({ profile: { plan_paused_since: '2026-12-20' } }))
    check('so does a paused plan', r.said?.silent === 'paused', r)
    for (const table of ['coach_moment_facts', 'fitness_profiles', 'exercise_set_logs', 'workout_sessions', 'chat_messages', 'coach_moment_log']) {
      const world1 = world()
      const real = world1.db.table.bind(world1.db)
      world1.db.table = (name: string) => { if (name === table) throw new Error('read failed'); return real(name) }
      const out = await go(world1)
      check(`a failed read of ${table} is silence, never a guess`, out.report.failed === 1 && out.report.sent === 0 && world1.pushes.length === 0 && world1.inserted === 0, out.report)
    }
    w = world()
    w.db.table('coach_notifications_sent').push({ user_id: ME, sent_on: MON, moment: `before:${TUE}` })
    r = await go(w)
    check('a reservation the database refuses sends nothing', r.report.alreadySent === 1 && w.pushes.length === 0 && w.inserted === 0, r)
    w = world()
    const reserve = depsFor(w, EVE).recordSent
    r = await go(w, EVE, { recordSent: async (u, d, m) => { w.db.table('coach_moment_log').push(logRow('other', MON, '19:05')); return reserve(u, d, m) } })
    check('the app said something between the read and the reservation: given back, nothing sent', r.said?.held === 'another_surface' && w.pushes.length === 0 && w.inserted === 0 && w.unreserved.join() === `${MON} before:${TUE}`, { r, u: w.unreserved })
    // THE WRITER TAKES UP TO EIGHT SECONDS. A Finish in them has the app say its own message: this one gives way.
    let wrote = 0
    const during = world()
    r = await go(during, EVE, { writeWithCoach: async () => { wrote++; during.db.table('chat_messages').push({ id: 'app-1', profile_id: ME, role: 'assistant', content: 'Every bench set hit 8.', created_at: new Date(EVE).toISOString(), action_data: { source: 'reminder', moment: 'after' } }); return { text: null, why: 'timeout' } } })
    check('...or while the words were being written: the same', wrote === 1 && r.said?.held === 'another_surface' && during.pushes.length === 0 && during.inserted === 0 && during.unreserved.join() === `${MON} before:${TUE}`, { r, u: during.unreserved })
    w = world()
    r = await go(w, EVE, { insertChatMessage: async () => { throw new Error('no chat') } })
    check('a chat that cannot be written to: no push, and the reservation back', w.pushes.length === 0 && w.unreserved.length === 1 && r.report.failed === 1, r)
    w = world()
    r = await go(w, EVE, { send: async () => 'failed' })
    check('a push that reached no phone: the message is taken back and may be tried again', r.report.sent === 0 && w.deleted.join() === 'chat-1' && w.unreserved.length === 1 && w.moments.length === 0, { r, d: w.deleted })
    w = world()
    const two: PushSubscriptionRow[] = [{ id: 'd1', user_id: ME, endpoint: 'e', p256dh: 'p', auth: 'a', timezone: ZONE }, { id: 'd2', user_id: ME, endpoint: 'f', p256dh: 'p', auth: 'a', timezone: ZONE }]
    r = await go(w, EVE, { send: async sub => (sub.id === 'd1' ? 'gone' : 'ok') }, two)
    check('a phone that unsubscribed is dropped, the other still gets it', r.report.sent === 1 && r.report.dropped === 1 && w.dropped.join() === 'd1', r)
    w = world()
    r = await go(w, EVE, { recordMoment: async () => { throw new Error('no table') } })
    check('a moment log that cannot be written never stops the message', r.report.sent === 1 && w.deleted.length === 0, r)
  }

  console.log('\n6. The words')
  {
    let w = world()
    let r = await go(w, EVE, { writeWithCoach: async () => 'Push tomorrow, Sam. 8, 8 and 7 at 80kg on bench last time, so aim for 8 on all three.' })
    check('the coach\'s words go when they pass the checks', bubble(w)?.content.startsWith('Push tomorrow, Sam.') === true && r.report.written.coach === 1 && (w.moments[0].detail as { by?: string }).by === 'coach', { b: bubble(w)?.content, r })
    w = world()
    r = await go(w, EVE, { writeWithCoach: async () => ({ text: null, why: 'timeout' }) })
    check('no words from the coach: the app\'s sentence about the same fact, and why is counted', /80kg/.test(bubble(w)?.content ?? '') && r.report.written['fixed:timeout'] === 1, r)
    w = world()
    r = await go(w, EVE, { writeWithCoach: async () => 'Push tomorrow. Keep your elbows tucked on bench at 80kg and get 8.' })
    check('...a line about form is refused', !/elbows/.test(bubble(w)?.content ?? '') && Object.keys(r.report.written).join() === 'fixed:comments on form', r.report.written)
    const low = { id: 'protein_low', kind: 'other', subject: 'protein', state: '2026-12-21', data: {} }
    r = await go(world({ facts: packet({ days: {}, findings: [low] }) }), at(MON, '17:30'))
    check('low protein is said at teatime', r.said?.finding === 'protein_low', r)
    r = await go(world({ facts: packet({ days: {}, findings: [low], foodQuiet: true }) }), at(MON, '17:30'))
    check('...and never after a health turn (the packet says so)', r.said?.silent === 'food_quiet', r)
    w = world()
    w.db.table('coach_moment_facts')[0].plan_ends_on = MON
    r = await go(w)
    check('a plan that has ended says nothing', r.said?.silent === 'plan_ended', r)
    r = await go(world({ switches: { workout_today: false } }))
    check('a switch turned off silences its message', r.said?.silent === 'switched_off', r)
    check('their clock, not the server\'s', localParts(at(MON, '23:30'), 'Australia/Sydney').date === TUE && localParts(at(MON, '23:30'), 'nowhere/zone').date === MON)
  }

  console.log('\n7. The phone\'s half: what the service worker does with a push')
  {
    // public/sw.js is plain JS run by the browser. It is run HERE with a fake
    // `self`, so the push and tap handlers are exercised, not read.
    const { readFileSync } = await import('fs')
    const src = readFileSync('public/sw.js', 'utf8')
    const handlers: Record<string, (e: unknown) => void> = {}
    const shown: { title: string; opts: Record<string, unknown> }[] = []
    const opened: string[] = []
    const focused: string[] = []
    type FakeWindow = { url: string; visibilityState?: string; focused?: boolean; focus: () => Promise<void>; navigate: (u: string) => Promise<void>; postMessage?: (m: unknown) => void }
    let windows: FakeWindow[] = []
    const posted: unknown[] = []
    const fakeSelf = {
      addEventListener: (type: string, fn: (e: unknown) => void) => { handlers[type] = fn },
      registration: { showNotification: async (title: string, opts: Record<string, unknown>) => { shown.push({ title, opts }) } },
      clients: {
        matchAll: async () => windows,
        openWindow: async (u: string) => { opened.push(u) },
        claim: async () => {},
      },
      location: { origin: 'https://app.example' },
      skipWaiting: () => {},
    }
    new Function('self', 'caches', src)(fakeSelf, {})
    const fire = async (type: string, event: Record<string, unknown>) => {
      const waits: Promise<unknown>[] = []
      handlers[type]?.({ ...event, waitUntil: (p: Promise<unknown>) => waits.push(p) })
      await Promise.all(waits)
    }
    check('the worker listens for pushes and taps', typeof handlers.push === 'function' && typeof handlers.notificationclick === 'function', Object.keys(handlers))
    await fire('push', { data: { json: () => ({ title: 'Your coach', body: appNotification('missed_yesterday'), moment: 'missed_yesterday' }) } })
    check('a push shows the coach\'s words, under one shared tag so a new one replaces an unread one',
      shown.length === 1 && shown[0].opts.body === appNotification('missed_yesterday') && shown[0].opts.tag === 'coach', shown)
    check('...and carries where a tap should go: the chat', (shown[0]?.opts.data as { url?: string })?.url === '/#/tab/chat', shown[0]?.opts.data)
    check('...titled with the sender the server names ("Trainer" when it names none)', shown[0]?.title === 'Your coach', shown[0]?.title)
    await fire('push', { data: { json: () => ({ title: 'Trainer', body: 'x', moment: 'meal_not_logged', url: '/#/tab/nutrition' }) } })
    check('...or the tab the server names', (shown[1]?.opts.data as { url?: string })?.url === '/#/tab/nutrition', shown[1]?.opts.data)
    await fire('push', { data: { json: () => ({ title: 'Your coach', body: 'x', moment: 'x', url: 'https://elsewhere.example/#/tab/chat' }) } })
    check('...but never anywhere outside the app: a link out falls back to the chat', (shown[2]?.opts.data as { url?: string })?.url === '/#/tab/chat', shown[2]?.opts.data)
    shown.splice(1)
    await fire('push', { data: { json: () => ({ title: 'x', body: '' }) } })
    await fire('push', { data: null })
    check('a push with no words shows nothing', shown.length === 1, shown.length)
    const note = { close: () => {}, data: { url: '/#/tab/chat' } }
    await fire('notificationclick', { notification: note })
    check('a tap with the app shut opens it at the chat', opened.length === 1 && opened[0] === '/#/tab/chat', opened)
    await fire('notificationclick', { notification: { close: () => {}, data: { url: '/#/tab/chat', messageId: 'm9' } } })
    check('...carrying which message was tapped, on the address the app reads', opened[1] === '/?coach_tap=m9#/tab/chat', opened)
    opened.pop()
    windows = [{ url: 'https://app.example/#/tab/dashboard', focus: async () => { focused.push('w') }, navigate: async (u: string) => { focused.push(u) } }]
    await fire('notificationclick', { notification: note })
    check('...and with it open, brings that window forward and takes it to the chat rather than opening a second',
      opened.length === 1 && focused.join(',') === 'w,/#/tab/chat', { opened, focused })

    // ALREADY LOOKING (6 Nov 2026): a coach message never pops up over the app she is in. The window is told instead.
    const n0 = shown.length
    windows = [{ url: 'https://app.example/#/tab/chat', visibilityState: 'visible', focused: true, focus: async () => {}, navigate: async () => {}, postMessage: m => { posted.push(m) } }]
    await fire('push', { data: { json: () => ({ title: 'Trainer', body: 'Hey Ashley, how was the workout?', moment: 'coach_reply', url: '/#/tab/chat', messageId: 'm1' }) } })
    check('in the app and looking at it: no notification, and the window is told a message came', shown.length === n0
      && posted.some(m => (m as { type?: string; messageId?: string }).type === 'coach-message' && (m as { messageId?: string }).messageId === 'm1'), { shown: shown.length - n0, posted })
    windows = [{ url: 'https://app.example/#/tab/chat', visibilityState: 'hidden', focused: false, focus: async () => {}, navigate: async () => {}, postMessage: m => { posted.push(m) } }]
    await fire('push', { data: { json: () => ({ title: 'Trainer', body: 'Hey Ashley, how was the workout?', moment: 'coach_reply', url: '/#/tab/chat', messageId: 'm2' }) } })
    const replyShown = shown[shown.length - 1]
    check('the app open but in the background: the notification shows, from "Trainer"', shown.length === n0 + 1 && replyShown?.title === 'Trainer', replyShown)
    check('...a reply buzzes again under its own conversation tag, and carries its message', replyShown?.opts.tag === 'coach-chat' && replyShown?.opts.renotify === true
      && (replyShown?.opts.data as { messageId?: string })?.messageId === 'm2', replyShown?.opts)
    const reminderBefore = shown.length
    await fire('push', { data: { json: () => ({ title: 'Trainer', body: 'Hey Ashley, are you ready?', moment: 'workout_today', url: '/#/tab/chat', messageId: 'm3' }) } })
    check('...a reminder keeps the reminder tag, replacing an unread reminder quietly', shown.length === reminderBefore + 1 && shown[shown.length - 1].opts.tag === 'coach' && shown[shown.length - 1].opts.renotify === false)
    posted.length = 0
    await fire('notificationclick', { notification: { close: () => {}, data: { url: '/#/tab/chat', messageId: 'm2' } } })
    check('a tap on it brings the app forward AND tells it to read the chat again', posted.some(m => (m as { messageId?: string }).messageId === 'm2'), posted)
    check('...and that it was TAPPED, which the app marks as an answer', posted.some(m => (m as { tapped?: boolean }).tapped === true), posted)
    posted.length = 0
    await fire('push', { data: { json: () => ({ title: 'Trainer', body: 'x', moment: 'workout_today', url: '/#/tab/chat', messageId: 'm4' }) } })
    check('...which a message merely arriving never says', posted.length === 1 && (posted[0] as { tapped?: boolean }).tapped === undefined, posted)
  }

  console.log('\n8. The app\'s half: the facts it sends ahead, and when')
  {
    const { momentFactsFrom, sendFactsAhead } = await import('../src/lib/moment-facts')
    const { loadSwitches } = await import('../src/lib/coach-reach-out')
    const { setSupabaseClient } = await import('../src/lib/supabase')
    type W = import('../src/lib/types').WorkoutDay
    type M = import('../src/lib/types').MesocycleWeek
    const day = (name: string, n: number): W => ({ day: name, focus: 'x', exercises: Array.from({ length: n }, () => ({ name: 'e' })) } as unknown as W)
    const plan = [day('Monday', 4), day('Tuesday', 0), day('Wednesday', 4), day('Friday', 3)]
    // Blocks of UNEQUAL length on purpose: a hard-coded four-week block would
    // put the end in the wrong week on this plan, and that is the mistake the
    // derivation exists to avoid.
    const meso = [1, 1, 1, 2, 2, 2, 2, 2].map((b, i) => ({ week_number: i + 1, block_number: b, days: [] }) as unknown as M)
    const created = '2026-09-02T09:00:00'
    const f = momentFactsFrom({ exercisePlan: plan, mesocycle: meso, planCreatedAt: created, now: new Date('2026-09-10T12:00:00'), weekSessions: { done: 2, planned: 3 }, today: '2026-09-10' })
    check('the weekday pattern holds only days that train', JSON.stringify(f.trainingWeekdays) === '["Monday","Wednesday","Friday"]', f.trainingWeekdays)
    check('the plan ends the day after its last week', f.planEndsOn === '2026-10-28', f.planEndsOn)
    check('block 1 (three weeks) ends the day after ITS last week, not after a four-week guess', f.blockEndsOn === '2026-09-23', f.blockEndsOn)
    const f2 = momentFactsFrom({ exercisePlan: plan, mesocycle: meso, planCreatedAt: created, now: new Date('2026-09-25T12:00:00'), weekSessions: null, today: '2026-09-25' })
    check('...and once block 2 has started, its end is block 2\'s', f2.blockEndsOn === '2026-10-28', f2.blockEndsOn)
    check('this week\'s sessions are sent as counted, with the day they were counted on; an unread week sends none',
      f.weekSessionsDone === 2 && f.weekSessionsPlanned === 3 && f.weekAsOf === '2026-09-10' && f2.weekSessionsPlanned === undefined, { f, f2 })
    const noBlocks = momentFactsFrom({ exercisePlan: plan, mesocycle: meso.map(w => ({ ...w, block_number: undefined })), planCreatedAt: created, now: new Date('2026-09-10T12:00:00'), weekSessions: null, today: '2026-09-10' })
    check('a plan with no blocks sends no block end, rather than inventing one', noBlocks.blockEndsOn === null && noBlocks.planEndsOn === '2026-10-28', noBlocks)
    const withTarget = momentFactsFrom({ exercisePlan: plan, mesocycle: meso, planCreatedAt: created, now: new Date('2026-09-10T12:00:00'), weekSessions: null, today: '2026-09-10', proteinTarget: 159.6 })
    check('the protein target goes ahead, in whole grams; none known sends none (never a 0 that reads as a target)',
      withTarget.proteinTargetG === 160 && f.proteinTargetG === null
      && momentFactsFrom({ exercisePlan: plan, mesocycle: meso, planCreatedAt: created, now: new Date('2026-09-10T12:00:00'), weekSessions: null, today: '2026-09-10', proteinTarget: 0 }).proteinTargetG === null,
      { withTarget: withTarget.proteinTargetG, none: f.proteinTargetG })

    // A fake client that records upserts and can be told to fail.
    const store = new Map<string, string>()
    ;(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) } }
    const upserts: unknown[] = []
    let nextError: { code?: string; message: string } | null = null
    let profileRow: Record<string, unknown> | null = { id: 'p1' }
    const fake = {
      from: (table: string) => ({
        upsert: async (row: unknown, opts: unknown) => {
          if (nextError) { const e = nextError; nextError = null; return { error: e } }
          upserts.push({ table, row, opts }); return { error: null }
        },
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: profileRow, error: null }) }) }),
      }),
    }
    setSupabaseClient(fake as never)
    const r1 = await sendFactsAhead('p1', f)
    const r2 = await sendFactsAhead('p1', f)
    check('facts are sent once, and an identical repeat is not sent again', r1 === 'sent' && r2 === 'unchanged' && upserts.length === 1, { r1, r2, n: upserts.length })
    check('...as one row per person, keyed on the person', (upserts[0] as { opts?: { onConflict?: string } })?.opts?.onConflict === 'user_id', upserts[0])
    const r3 = await sendFactsAhead('p1', { ...f, weekSessionsDone: 5 })
    check('...and a changed fact IS sent', r3 === 'sent' && upserts.length === 2, { r3, n: upserts.length })
    nextError = { code: 'PGRST205', message: "Could not find the table 'public.coach_moment_facts' in the schema cache" }
    const r4 = await sendFactsAhead('p1', { ...f, weekSessionsDone: 6 })
    check('a missing table (migration not pushed) is "not live yet", not an error', r4 === 'not_live_yet', r4)
    nextError = { code: '42501', message: 'new row violates row-level security policy for table "coach_moment_facts"' }
    const r5 = await sendFactsAhead('p1', { ...f, weekSessionsDone: 7 })
    check('...but a refusal that merely NAMES the table is a real failure', r5 === 'failed', r5)
    const r6 = await sendFactsAhead('p1', { ...f, weekSessionsDone: 7 })
    check('...and a failed send is retried next time, not remembered as sent', r6 === 'sent', r6)
    // BEFORE THE 4 NOV MIGRATION: the protein column is missing. The rest of
    // the facts must still go, without it — a missing column costs the
    // protein nudge, never the week's count.
    nextError = { code: 'PGRST204', message: "Could not find the 'protein_target_g' column of 'coach_moment_facts' in the schema cache" }
    const n = upserts.length
    const r7 = await sendFactsAhead('p1', { ...f, weekSessionsDone: 8, proteinTargetG: 150 })
    const retried = upserts[n] as { row?: Record<string, unknown> } | undefined
    check('a missing protein column: the facts still go, once, without it',
      r7 === 'sent' && upserts.length === n + 1 && retried?.row?.week_sessions_done === 8 && !('protein_target_g' in (retried?.row ?? {})), { r7, retried })
    const r8 = await sendFactsAhead('p1', { ...f, weekSessionsDone: 9, proteinTargetG: 150 })
    check('...and once it lands, the target is sent', r8 === 'sent' && (upserts[upserts.length - 1] as { row?: Record<string, unknown> }).row?.protein_target_g === 150, upserts[upserts.length - 1])

    profileRow = { id: 'p1' }
    const before = await loadSwitches('p1')
    profileRow = { id: 'p1', notification_switches: { missed_yesterday: false } }
    const after = await loadSwitches('p1')
    check('the screen knows the switches are live only when the column exists on the row', before.live === false && after.live === true && after.switches.missed_yesterday === false, { before, after })
  }

  console.log('\nWaiting for a GP (gp-hold.ts): read off the profile row, whatever facts the phone sent before the tick')
  {
    const tick = { health_symptoms: ['chest_pain'], health_symptoms_on: '2026-12-21', gp_cleared_on: null }
    let w = world({ profile: tick }), r = await go(w)
    check('a session, its lift and its weight are not pushed', r.report.sent === 0 && w.pushes.length === 0 && !bubble(w), [r.said, w.pushes])
    w = world({ profile: { health_symptoms: 'chest pain' } }); r = await go(w)
    check('an answer that cannot be read holds it too', r.report.sent === 0 && w.pushes.length === 0, r.said)
    for (const [who, profile] of [['the columns are not there yet', {}], ['none of these', { health_symptoms: [] }], ['cleared since', { ...tick, gp_cleared_on: '2026-12-21' }]] as [string, FakeRow][]) {
      r = await go(world({ profile })); check(`...and it still goes where ${who}`, r.report.sent === 1, r.said)
    }
    r = await go(world({ profile: tick, facts: null }), at(TUE, '19:00'))
    check('...nor is he asked about a session from the older facts, nor told he has gone quiet', r.report.sent === 0, r.said)
    const low = { id: 'protein_low', kind: 'other', subject: 'protein', state: '2026-12-21', data: {} }
    r = await go(world({ profile: tick, facts: packet({ findings: [low], days: {} }) }), at(MON, '18:00'))
    check('food is still said', r.said?.finding === 'protein_low', r.said)
    w = world(); w.db.table('fitness_profiles').length = 0; r = await go(w)
    check('a profile row that is not there is not known: no session is pushed', r.report.sent === 0 && w.pushes.length === 0, r.said)
    const phone = readFileSync('src/lib/coach-app.ts', 'utf8').replace(/\/\/.*$/gm, '')
    check('the facts the phone sends ahead, and its own decision, are held too', /\.filter\(f => !gpHeld \|\| mayGoWhileHeld\(f\)\)/.test(phone) && /planEnded: [^\n]*, gpHeld,/.test(phone))
  }

  console.log(`\nreach-out: ${ran} checks ran`)
  if (failures > 0) { console.error(`reach-out: ${failures} check(s) FAILED`); process.exit(1) }
  console.log('The coach reaches the right person, at their hour, with a fact, and only one waiting.')
}

main().catch(err => { console.error('Test crashed:', err); process.exit(1) })
