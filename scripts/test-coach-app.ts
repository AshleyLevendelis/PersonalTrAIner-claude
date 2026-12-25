// ---------------------------------------------------------------------------
// THE APP'S SIDE OF A COACH TURN (src/lib/coach-app.ts, the plan's step 7): what it does when something goes wrong or
// two places speak at once, and what counts as today's session done. The sentences and the rules are test:coach-decide's
// and test:coach-says's; the month is test:coach-month's. The fake database filters as it is asked.
// ---------------------------------------------------------------------------
process.env.TZ = 'Europe/London'
import { readFileSync } from 'node:fs'
import { setSupabaseClient } from '../src/lib/supabase'
import { FakeDb, installMemoryStorage, type FakeRow } from './sim-users/fake-db'
import { setDevClockOverride } from '../src/lib/dev-clock'
import { coachTurn, forgetVisit, noteGymTime, undoGymTime, type CoachTurnInput, type SpeakInput } from '../src/lib/coach-app'
import { realColumns } from './schema-columns'
import { readHeldLog } from '../src/lib/coach-log'
import { getLastSessionSets } from '../src/lib/set-log-store'
import { savePlanPause } from '../src/lib/profile-store'
import { inPause, pausedSpans } from '../src/lib/coach-decide'
import { sendPacket } from '../src/lib/coach-packet'
import { sendFactsAhead } from '../src/lib/moment-facts'
import { deleteLoggedSession, restoreLoggedSession } from '../src/lib/session-delete'
import type { MesocycleWeek, UserProfile } from '../src/lib/types'

let ran = 0
let failed = 0
const check = (name: string, ok: boolean, saw?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failed++; console.log(`  FAIL: ${name}${saw === undefined ? '' : ` — ${JSON.stringify(saw)?.slice(0, 500)}`}`) }
}

const PID = 'app-turn'
const TODAY = '2027-03-10' // a Wednesday
const NOW = new Date(`${TODAY}T12:00:00`)
const at = (hm: string) => new Date(`${TODAY}T${hm}:00`).toISOString()
const squat = { id: 'barbell-back-squat', name: 'Barbell Back Squat', sets: 2, reps: '8', rest_seconds: 120 }
const day = { day: 'Wednesday', focus: 'Legs', exercises: [squat], plannedActivity: { activity: 'Walk-run', duration: 30, targetRpe: 4 } }
const mesocycle = [1, 2, 3, 4, 5, 6, 7, 8].map(n => ({ week_number: n, block_number: n > 4 ? 2 : 1, days: [day] })) as unknown as MesocycleWeek[]
const gap = { key: `effort-gap:${TODAY}:walk-run`, line: "Today's Walk-run was planned easy, and your heart rate averaged 162, which is zone 4 for you." }

type Broken = { read?: string; chatInsert?: boolean; afterReserve?: () => void }

/** The fake database, with one thing made to go wrong. */
function world(broken: Broken = {}, seed: Record<string, FakeRow[]> = {}): FakeDb {
  const db = new FakeDb()
  db.applyWrites = true
  db.columnsOf = realColumns
  forgetVisit()
  const client = db.client() as { from(name: string): Record<string, (...a: unknown[]) => unknown> }
  setSupabaseClient({
    ...client,
    from(name: string) {
      const q = client.from(name)
      const fail = () => { const bad: Record<string, unknown> = {}; const p = Promise.resolve({ data: null, error: { code: '500', message: 'the network' } }); for (const k of ['select', 'eq', 'neq', 'gte', 'lte', 'gt', 'lt', 'in', 'is', 'order', 'limit', 'maybeSingle', 'single', 'match']) bad[k] = () => bad; bad.then = p.then.bind(p); return bad }
      return {
        ...Object.fromEntries(['update', 'delete', 'upsert'].map(k => [k, (...a: unknown[]) => q[k](...a)])),
        select: (...a: unknown[]) => (broken.read === name ? fail() : q.select(...a)),
        insert: (...a: unknown[]) => {
          if (broken.chatInsert && name === 'chat_messages') return fail()
          const out = q.insert(...a)
          if (name === 'coach_notifications_sent') broken.afterReserve?.()
          return out
        },
      }
    },
  } as never)
  localStorage.clear()
  setDevClockOverride(PID, TODAY)
  db.table('fitness_profiles').push({ id: PID, notification_switches: {} })
  for (const [t, rows] of Object.entries(seed)) db.table(t).push(...rows)
  return db
}

const speak: SpeakInput = { openOffer: false, introDone: true, birthdayToday: false, redFlagCheckIn: null, write: async () => null }
const profile = { id: PID, training_days: [{ day: 'Wednesday', available: true }], created_at: '2027-02-10T09:00:00Z' } as unknown as UserProfile
const turn = (over: Partial<CoachTurnInput> = {}) => coachTurn({
  profileId: PID, profile, mesocycle, exercisePlan: [day] as never, planCreatedAt: '2027-02-10T09:00:00Z', now: NOW, zone: 'Europe/London',
  today: { finished: false, logs: [] }, adaptationsKnown: true, week: null, recentBests: [], proteinTargetG: null,
  sleep: null, resting: null, effortGap: null, foodQuiet: false, quiet: false, speak, ...over,
})
const held = (db: FakeDb) => db.table('coach_notifications_sent').length
const said = (db: FakeDb) => db.table('chat_messages').filter(r => r.role === 'assistant').length
const switches = (db: FakeDb) => db.table('fitness_profiles')[0].notification_switches as Record<string, unknown>

async function main() {
  installMemoryStorage()

  console.log('\n1. A turn says one thing, and holds its place')
  let db = world()
  let r = await turn()
  check('1a. with no usual time known it asks for it', r.sent?.moment === 'ask_time', r.silent)
  check('1b. ...one chat row, one reservation, one log row', said(db) === 1 && held(db) === 1 && db.table('coach_moment_log').length === 1, [said(db), held(db)])
  check('1c. ...and it is remembered as asked', typeof switches(db).training_time_asked_at === 'string', switches(db))

  console.log('\n2. A read that fails is silence, never "they did not train"')
  for (const table of ['exercise_set_logs', 'coach_moment_log', 'chat_messages']) {
    db = world({ read: table })
    r = await turn()
    check(`2. ${table} cannot be read: nothing said, nothing reserved`, r.silent === 'failed_read' && said(db) === 0 && held(db) === 0, [r.silent, said(db), held(db)])
  }

  console.log('\n3. Two places at once')
  db = world({}, { coach_notifications_sent: [{ user_id: PID, sent_on: TODAY, moment: 'ask_time' }] })
  r = await turn()
  check('3a. the phone holds the place: the chat says nothing', r.silent === 'reserved' && said(db) === 0, r.silent)
  let mine: FakeDb
  db = mine = world({ afterReserve: () => { mine.table('coach_moment_log').push({ user_id: PID, moment: 'other', surface: 'phone', chat_message_id: null, sent_at: at('11:59'), answered_at: null, detail: {} }) } })
  r = await turn()
  check('3b. something newer lands between the reserving and the writing: the place is given back', r.silent === 'another_surface' && said(db) === 0 && held(db) === 0, [r.silent, said(db), held(db)])
  db = world({ chatInsert: true })
  r = await turn()
  check('3c. the message cannot be saved: the place is given back and nothing is logged', r.silent === 'not_saved' && held(db) === 0 && db.table('coach_moment_log').length === 0, [r.silent, held(db)])

  console.log('\n4. What makes today done')
  const set = (n: number): FakeRow => ({ id: `s${n}`, user_id: PID, date: TODAY, exercise_id: squat.id, exercise_name: squat.name, set_number: n, weight_kg: 60, reps: 8, is_warmup: false, completed_at: at(`10:${10 + n * 5}`), session_id: 'w1' })
  const cardio = (name: string): FakeRow => ({ id: 'c', user_id: PID, date: TODAY, activity_name: name, duration_minutes: 30, completed_at: at('11:00') })
  const gapSaid = async (seed: Record<string, FakeRow[]>, over: Partial<CoachTurnInput> = {}) => { world({}, seed); return (await turn({ effortGap: gap, ...over })).after.some(f => f.id === 'easy_ran_hard') }
  check('4a. a set still to do: not done', !(await gapSaid({ exercise_set_logs: [set(1)] })))
  check('4b. the last planned set logged: done, without Finish', await gapSaid({ exercise_set_logs: [set(1), set(2)] }))
  // As well as the plan's session, his own workout held the same lift (its sets are numbered from 51).
  const own = (n: number): FakeRow => ({ ...set(n), set_number: 50 + n, id: `o${n}` })
  check('4b2. one planned set and two of his own workout\'s of that lift: the plan\'s session is not done', !(await gapSaid({ exercise_set_logs: [set(1), own(1), own(2)] })))
  check('4b3. ...and none planned: not done either', !(await gapSaid({ exercise_set_logs: [own(1), own(2)] })))
  // YESTERDAY'S SESSION, AND A WORKOUT OF HIS OWN DONE THAT DAY AS WELL AS IT (25 Dec 2026): the session is still not logged.
  const daily = Array.from({ length: 8 }, (_, i) => ({ week_number: i + 1, block_number: i > 3 ? 2 : 1, days: [{ ...day, day: 'Tuesday' }] })) as unknown as MesocycleWeek[]
  const yesterday = async (sets: FakeRow[]) => {
    world({}, { exercise_set_logs: sets.map(x => ({ ...x, session_id: 'y1', completed_at: '2027-03-09T18:00:00Z' })), workout_sessions: [{ id: 'y1', profile_id: PID, date: '2027-03-09' }] }).table('fitness_profiles')[0].notification_switches = { training_time: { answer: 'evening' } }
    const got = await turn({ mesocycle: daily, exercisePlan: daily[0].days as never })
    return JSON.stringify(got.sent ?? '').includes('not_logged')
  }
  check('4b4. his own workout\'s sets alone: yesterday\'s session is still asked about', await yesterday([own(1), own(2)]))
  check('4b5. ...one of the plan\'s, and it is not', !(await yesterday([set(1), own(1)])))
  check('4c. the planned cardio logged: done', await gapSaid({ cardio_logs: [cardio('Walk-run')] }))
  check('4d. a walk that was not the plan: not done', !(await gapSaid({ cardio_logs: [cardio('Dog walk')] })))
  check('4e. finished with sets left: done', await gapSaid({ exercise_set_logs: [set(1)], workout_sessions: [{ id: 'w1', profile_id: PID, date: TODAY, finished_at: at('11:00') }] }))
  check('4f. after a red flag nothing about the session is worked out', !(await gapSaid({ exercise_set_logs: [set(1), set(2)] }, { quiet: true })))

  console.log('\n5. A deleted session is not asked after')
  db = world({}, { exercise_set_logs: [set(1)], workout_sessions: [{ id: 'w1', profile_id: PID, date: TODAY }] })
  const gone = await deleteLoggedSession(PID, 'w1')
  check('5a. deleting marks its date', gone.ok && JSON.stringify(switches(db).deleted_sessions) === JSON.stringify([TODAY]), [gone.ok, switches(db)])
  if (gone.ok) await restoreLoggedSession(gone.deleted)
  check('5b. ...and Undo takes the mark back', JSON.stringify(switches(db).deleted_sessions) === '[]', switches(db))

  console.log('\n6. A gym time said with their sport')
  db = world()
  await noteGymTime(PID, 'evening', at('12:00'))
  check('6a. it is kept as the answer to when they train', (switches(db).training_time as { answer?: string })?.answer === 'evening', switches(db))
  await undoGymTime(PID, 'evening')
  check('6b. Undo with no earlier answer leaves none', !switches(db).training_time, switches(db))
  await noteGymTime(PID, 'morning', at('12:00')); await noteGymTime(PID, 'evening', at('12:01')); await undoGymTime(PID, 'evening')
  check('6c. Undo puts the earlier answer back', (switches(db).training_time as { answer?: string })?.answer === 'morning', switches(db))
  await noteGymTime(PID, 'evening', at('12:02'))
  db.table('fitness_profiles')[0].notification_switches = { training_time: { answer: 'lunchtime' } }
  await undoGymTime(PID, 'evening')
  check('6d. an answer they changed since is left alone', (switches(db).training_time as { answer?: string })?.answer === 'lunchtime', switches(db))

  console.log('\n7. The two writers of what goes ahead take turns')
  db = world()
  await Promise.all([
    sendPacket(PID, { v: 1 } as never),
    sendFactsAhead(PID, { daysAhead: { older: 'key' } } as never),
  ])
  const ahead = db.table('coach_moment_facts')[0]?.days_ahead as Record<string, unknown> | undefined
  check('7. written at once, both halves stand', !!ahead?.coach && ahead?.older === 'key', ahead)

  console.log('\n8. What the chat may not do (ChatAssistant)')
  const chat = readFileSync('src/components/ChatAssistant.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/[^\n]*/g, '$1')
  const speakIs = /const speak: SpeakInput \| null = ([^?]+)\?\s*null/.exec(chat)?.[1] ?? ''
  check('8a. nothing is said on a brand-new account, while a reply is coming, or while the chat is being re-read',
    /isFirstEverChat !== false/.test(speakIs) && /isLoading/.test(speakIs) && /refreshingRef\.current > 0/.test(speakIs), speakIs)
  check('8b. an offer still waiting on them is passed to the decision', /openOffer: waitingOnAnswer\(messages,/.test(chat))
  check('8c. coach-app is fetched only when a turn runs, never with the chat', /await import\('@\/lib\/coach-app'\)/.test(chat) && !/^import (?!type)[^\n]*from '@\/lib\/coach-app'/m.test(chat))

  console.log('\n9. A red flag\'s quiet reaches the phone\'s server')
  const until = new Date(NOW.getTime() + 36 * 3600_000).toISOString()
  db = world()
  r = await turn({ quiet: true, quietUntil: until })
  check('9a. the first write was lost (no signal): the next turn puts it on the profile, where the server reads it', switches(db).quiet_until === until, switches(db))
  check('9b. ...and nothing is said while it runs', said(db) === 0, r.silent)
  const later = new Date(NOW.getTime() + 40 * 3600_000).toISOString()
  db.table('fitness_profiles')[0].notification_switches = { quiet_until: later, frequency: 'light' }
  await turn({ quiet: true, quietUntil: until })
  check('9c. a later one already there stands, and so does every other setting', switches(db).quiet_until === later && switches(db).frequency === 'light', switches(db))

  console.log('\n10. What the coach is told')
  db = world()
  r = await turn()
  check('10a. what it has just sent is its last message, unanswered', /^last one Wednesday 12pm, about when they train, not answered\. Now: one waits/.test(r.ownMessages ?? ''), r.ownMessages)
  check('10b. no time learnt and none answered: "not known", never setup\'s morning', r.usualSaid === 'not known', r.usualSaid)
  world(); r = await turn({ profile: { ...profile, preferred_time: 'morning' } as never })
  check('10c. ...whatever the profile\'s old column says', r.usualSaid === 'not known', r.usualSaid)
  db = world(); db.table('fitness_profiles')[0].notification_switches = { training_time: { answer: 'evening' } }
  r = await turn()
  check('10d. their own answer is said as theirs', r.usualSaid === 'evening, as they told the app', r.usualSaid)
  const stamp = (d: string, hm: string) => new Date(`${d}T${hm}:00`).toISOString()
  const session = (d: string, h: number): FakeRow[] => [0, 6, 12].map((m, i) => ({ id: `${d}-${i}`, user_id: PID, date: d, exercise_id: squat.id, exercise_name: squat.name, set_number: i + 1, weight_kg: 60, reps_completed: 8, is_warmup: false, completed_at: stamp(d, `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`) }))
  const DAYS = ['2027-02-17', '2027-02-24', '2027-03-03']
  db = world({}, { exercise_set_logs: DAYS.flatMap(d => session(d, 18)) }); r = await turn()
  check('10e. learnt from three sessions: the hour, and that it came from their logs', r.usualSaid === 'about 6pm on a Wednesday, from their logs', r.usualSaid)
  db = world({}, { exercise_set_logs: DAYS.flatMap((d, i) => session(d, [7, 13, 20][i])) }); db.table('fitness_profiles')[0].notification_switches = { training_time: { answer: 'morning' } }
  r = await turn()
  check('10f. an old answer their logs no longer bear out is not repeated as if it were so', r.usualSaid === 'it varies, by their logs', r.usualSaid)
  db = world({ read: 'exercise_set_logs' }); r = await turn()
  check('10g. a failed read tells the coach nothing, rather than "none sent"', r.usualSaid === null && r.ownMessages === null, [r.usualSaid, r.ownMessages])

  world(); await turn(); r = await turn()
  check('10h. a quiet turn still says what the last one was and why nothing has gone since', r.sent === null && /^last one Wednesday 12pm, about when they train, not answered\. Now: .*nothing more goes until/.test(r.ownMessages ?? ''), [r.silent, r.ownMessages])

  console.log('\n11. The chat\'s wiring')
  const ready = /const coachReady = ([^\n]+\n[^\n]+)/.exec(chat)?.[1] ?? ''
  check('11a. Home\'s numbers are waited for, never required: no targets, or a failed read, cannot silence the coach for good', /homeSettled \|\| !macros/.test(ready) && !/proactiveData|feelContext/.test(ready) && /\.finally\(\(\) => \{ if \(!cancelled\) setHomeSettled\(true\)/.test(chat), ready)
  check('11b. a turn that comes back after the person has changed says nothing and tells the coach nothing', /const result = await coachTurn\([\s\S]*?if \(recentLogsProfileRef\.current !== profileId\) return\s*if \(result\.usualSaid\)/.test(chat))
  check('11c. ...and what was known about the last person is dropped', /useEffect\(\(\) => \{ usualSaidRef\.current = null; ownMessagesRef\.current = null;[^\n]*\}, \[profile\.id\]\)/.test(chat))
  check('11d. the coach is sent the learnt time under its own name, and setup\'s column never', /usual_training_time: usualSaidRef\.current/.test(chat) && !/preferred_time: (?:usual|profile)/.test(chat.slice(chat.indexOf('const buildContext'), chat.indexOf('const callGemini'))))
  check('11e. a turn that hangs holds the rest back for a minute, not for good', /Date\.now\(\) - coachRunningRef\.current\.since < COACH_TURN_LIMIT_MS/.test(chat) && /if \(coachRunningRef\.current === run\) coachRunningRef\.current = null/.test(chat))

  console.log('\n12. The log, read once a visit')
  {
    const SEED = { exercise_set_logs: DAYS.flatMap(d => session(d, 18)), workout_sessions: DAYS.map(d => ({ id: `s-${d}`, profile_id: PID, date: d })) }
    const refused = await (world({}, SEED).client() as any).from('exercise_set_logs').select('*').gte('date', '2027-01-01') // eslint-disable-line @typescript-eslint/no-explicit-any
    check('12a. the fake refuses a column no migration gives the table, as the live database does', /date/.test(String(refused.error?.message)) && refused.data === null, refused.error)
    const { NOT_A_COLUMN } = await import('../.tour-harness/fake-supabase')
    check('12a2. ...and so does the browser harness\'s: what it refuses really is in no migration', NOT_A_COLUMN.exercise_set_logs.includes('date') && Object.entries(NOT_A_COLUMN).every(([t, cs]) => realColumns(t).size > 5 && cs.every(c => !realColumns(t).has(c))), NOT_A_COLUMN)
    db = world({}, SEED); db.reads = 0
    const first = await turn({ readKey: 'visit-1', speak: null }), cold = db.reads
    db.reads = 0
    const second = await turn({ readKey: 'visit-1', speak: null, now: new Date(NOW.getTime() + 600_000) }), warm = db.reads
    check('12b. an ordinary turn reads the database a dozen times or so, not once a lift', cold > 5 && cold <= 16, cold)
    check('12c. the same visit ten minutes on reads only what may have been said since', warm <= 4 && second.usualSaid === first.usualSaid, [warm, first.usualSaid, second.usualSaid])
    db.table('exercise_set_logs').push(...session('2027-03-09', 7)); db.reads = 0
    await turn({ readKey: 'visit-2', speak: null })
    check('12d. a new visit (the app reopened, a set logged) reads the log again', db.reads > warm + 3, db.reads)
    db = world({}, SEED); db.reads = 0
    await turn({ readKey: 'visit-1', speak: null, profileId: PID }); const other = db.reads
    check('12e. a cold start holds nothing from the last person', other === cold, [other, cold])
    for (const table of ['cardio_logs', 'workout_sessions', 'fitness_profiles']) {
      db = world({ read: table }, SEED); r = await turn()
      check(`12f. ${table} cannot be read: nothing said`, r.silent === 'failed_read' && said(db) === 0, r.silent)
    }
    db = world({ read: 'push_subscriptions' }); r = await turn()
    check('12g. whether they have a phone could not be read: the turn still speaks', r.sent?.moment === 'ask_time', r.silent)

    // THE HELD ROWS ANSWER AS THE APP'S OWN READ DOES, whatever is in them.
    const row = (o: Partial<FakeRow>): FakeRow => ({ user_id: PID, exercise_id: squat.id, exercise_name: squat.name, weight_kg: 60, reps_completed: 8, is_warmup: false, set_number: 1, ...o })
    const LONG_AGO = Array.from({ length: 1100 }, (_, i) => row({ id: `f${i}`, exercise_id: 'filler', exercise_name: 'Filler', session_id: `f-${i % 40}`, completed_at: new Date(Date.parse('2026-12-20T10:00:00Z') - i * 3_600_000).toISOString() }))
    db = world({}, { exercise_set_logs: [
      ...DAYS.flatMap(d => session(d, 18)),
      row({ id: 'drop', session_id: `s-${DAYS[2]}`, set_number: 3, drop_index: 1, weight_kg: 40, reps_completed: 15, completed_at: stamp(DAYS[2], '18:14') }),
      row({ id: 'circuit', session_id: `s-${DAYS[2]}`, set_number: 4, circuit: true, weight_kg: 20, reps_completed: 30, completed_at: stamp(DAYS[2], '18:20') }),
      row({ id: 'warm', session_id: `s-${DAYS[2]}`, set_number: 5, is_warmup: true, weight_kg: 20, completed_at: stamp(DAYS[2], '17:50') }),
      row({ id: 'old', exercise_id: 'old-lift', exercise_name: 'Old Lift', session_id: 'o', weight_kg: 33, completed_at: '2026-12-25T10:00:00Z' }),
      ...LONG_AGO,
      row({ id: 'older', exercise_id: 'older-lift', exercise_name: 'Older Lift', session_id: 'oo', weight_kg: 44, completed_at: '2026-08-01T10:00:00Z' }),
    ] as FakeRow[] })
    const log = await readHeldLog(PID, '2027-01-14T00:00:00.000Z', '2027-02-09T00:00:00.000Z')
    const asked = [squat.id, 'old-lift', 'older-lift', 'never-done'], dates = [TODAY, DAYS[2], DAYS[1], DAYS[0]]
    const differ: unknown[] = []
    for (const id of asked) for (const d of dates) {
      const mine = await log.reads.lastSessionSets(PID, id, d), own = await getLastSessionSets(PID, id, d)
      const key = (xs: typeof own) => JSON.stringify(xs.map(x => [x.set_number, x.weight_kg, x.reps_completed, x.drop_index ?? 0]))
      if (key(mine) !== key(own)) differ.push([id, d, key(mine), key(own)])
    }
    const newest = await log.reads.lastSessionSets(PID, squat.id, TODAY), olderLift = await log.reads.lastSessionSets(PID, 'older-lift', TODAY)
    check('12h. a lift\'s last session is the one the card\'s own read gives: no drop, no circuit, no warm-up, and the date it was asked for', differ.length === 0 && newest.length === 3 && newest.every(s => s.weight_kg === 60), differ)
    check('12i. a lift last done before the held weeks, and before a full page of older sets, is still found', olderLift[0]?.weight_kg === 44, olderLift)
    const broken: Broken = {}
    db = world(broken, SEED)
    const cut = await readHeldLog(PID, '2027-01-14T00:00:00.000Z', '2027-02-09T00:00:00.000Z')
    broken.read = 'exercise_set_logs'
    const threw = await cut.reads.lastSessionSets(PID, 'old-lift', TODAY, { throwOnFail: true }).then(() => false, () => true)
    let told = false
    const quietly = await cut.reads.lastSessionSets(PID, 'old-lift', TODAY, { onFail: () => { told = true } })
    const hist = await cut.history('Old Lift').then(() => 'answered', () => 'threw')
    check('12j. the older read failing is a failure, never "not trained": thrown, or said to whoever asked', threw && told && quietly.length === 0 && (await readHeldLog(PID, '2027-01-14T00:00:00.000Z', '2027-02-09T00:00:00.000Z').then(() => 'answered', () => 'threw')) === 'threw', [threw, told, hist])
  }

  console.log('\n13. Somebody else speaks while the words are being written')
  {
    // The writer takes seconds. A message landing in them (the phone's run, or this app's own after a Finish) wins.
    const facts = { exercise_set_logs: [set(1), set(2)] }
    const wrote = async (during: (d: FakeDb) => void) => {
      const d: FakeDb = world({}, facts); d.table('fitness_profiles')[0].notification_switches = { training_time_asked_at: at('08:00') }
      let asked = 0
      const res = await turn({ effortGap: gap, speak: { ...speak, write: async () => { asked++; during(d); return { text: null, by: 'fixed', why: 'timeout' } as never } } })
      return { res, d, asked }
    }
    const alone = await wrote(() => {})
    const raced = await wrote(d => { d.table('coach_moment_log').push({ user_id: PID, moment: 'after', surface: 'phone', chat_message_id: null, sent_at: at('12:00'), answered_at: null, detail: {} }) })
    check('13a. nobody else spoke: it is said', alone.asked === 1 && alone.res.sent !== null && said(alone.d) === 1, [alone.asked, alone.res.silent])
    check('13b. somebody did: nothing is said, and the place is given back', raced.asked === 1 && raced.res.silent === 'another_surface' && said(raced.d) === 0 && held(raced.d) === 0, [raced.asked, raced.res.silent, said(raced.d), held(raced.d)])
  }

  console.log('\n14. A pause keeps its dates')
  {
    const broken: Broken = {}
    db = world(broken)
    db.table('fitness_profiles')[0].notification_switches = { frequency: 'light' }
    await savePlanPause(PID, '2027-03-01'); await savePlanPause(PID, null, '2027-03-08')
    const spans = pausedSpans(switches(db))
    check('14a. resumed on the 8th: every day from the 1st to the 7th is known as paused, the 8th is not, and no setting is lost', inPause('2027-03-01', spans) && inPause('2027-03-07', spans) && !inPause('2027-03-08', spans) && switches(db).frequency === 'light', switches(db))
    await savePlanPause(PID, '2027-03-09'); broken.read = 'fitness_profiles'
    const kept = await savePlanPause(PID, null, '2027-03-10').then(() => 'saved', () => 'threw')
    check('14b. the dates could not be read: the resume says it failed, never drops them', kept === 'threw' && db.table('fitness_profiles')[0].plan_paused_since === '2027-03-09', [kept, db.table('fitness_profiles')[0].plan_paused_since])
  }

  console.log(`\n${ran} checks ran, ${failed} failed.`)
  process.exit(failed === 0 ? 0 : 1)
}
void main()
