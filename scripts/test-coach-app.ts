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
import { coachTurn, noteGymTime, undoGymTime, type CoachTurnInput, type SpeakInput } from '../src/lib/coach-app'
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

  console.log(`\n${ran} checks ran, ${failed} failed.`)
  process.exit(failed === 0 ? 0 : 1)
}
void main()
