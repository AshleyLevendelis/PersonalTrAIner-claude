import { readFileSync } from 'node:fs'
// ---------------------------------------------------------------------------
// HIS ANSWERS TO THE COACH'S OWN MESSAGES, the parts that are pure (step 9 of docs/plans/coach-messages-that-coach.md):
// the lift a message names is found again in his log, a tap is read as the answer it is, "I did 8 not 5" changes one set,
// and what the coach is told about its messages. On the screen: verify:coach-answers. Through the server:
// verify:chat-own-messages.
// ---------------------------------------------------------------------------
process.env.TZ = 'Europe/London'
import { EXERCISE_DATABASE } from '../src/lib/exercise-db'
import { liftSaid } from '../src/lib/coach-findings'
import { planLiftEffort, readLiftEffort, lastDayWithLift, liftsSpokenOf } from '../src/lib/coach-routes/lift-effort'
import { oneSetCorrection, repsSaidNot } from '../src/lib/one-set-correction'
import { coachButtons, coachSays } from '../src/lib/coach-says'
import { ownMessagesSaid } from '../src/lib/coach-app'
import { limitsSaid } from '../src/lib/coach-reach-out'
import { KINDS, OTHERS_PER_WEEK, COMEBACK_DAY, DOOR_OPEN_DAY, FACT_ORDER, decide, type DecideState, type Finding, type Sent, type Silent } from '../src/lib/coach-decide'
import { SAMPLES } from './coach-says-samples'
import type { ExerciseSetLog } from '../src/lib/types'

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (!ok) failures++; console.log(`  ${ok ? 'ok' : 'FAIL'}: ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail)?.slice(0, 600)}`}`) }
const set = (exercise_name: string, set_number: number, reps_completed: number, more: Partial<ExerciseSetLog> = {}) =>
  ({ exercise_name, exercise_id: exercise_name.toLowerCase(), set_number, reps_completed, weight_kg: 80, unit: 'reps', date: '2026-11-09', is_warmup: false, drop_index: 0, ...more }) as unknown as ExerciseSetLog

console.log('\n[1] The lift a message names is the lift in the log')
{
  const names = EXERCISE_DATABASE.map(e => e.name)
  const effort = (logged: string[], lift: string) => { const p = planLiftEffort({ logs: logged.map(n => set(n, 1, 8)), lift, said: 'easy', dayWords: 'today' }); return p.ok ? p.lift : null }
  const ways = (n: string) => { const l = liftSaid(n); return [l.on, l.set, l.name, `the ${l.on}`, `${l.set} set`] }
  const lost = names.flatMap(n => ways(n).filter(w => effort([n, 'Zottman Something'], w) !== n).map(w => `${n}: "${w}"`))
  check(`every lift in the catalogue is found by the words the messages use for it (${names.length})`, names.length > 200 && lost.length === 0, lost.slice(0, 12))
  check('"the squats" is Barbell Squats, beside a front squat done the same day', effort(['Front Squat', 'Barbell Squats'], 'the squats') === 'Barbell Squats' && effort(['Front Squat', 'Leg Press'], 'the front squats') === 'Front Squat' && effort(['Front Squat', 'Barbell Squats'], 'front squat') === 'Front Squat')
  check('two that both fit are asked about, never guessed', effort(['Seated Leg Curl', 'Lying Leg Curl'], 'leg curls') === null)
  const logs = [set('Barbell Squats', 1, 5, { date: '2026-11-02' }), set('Barbell Squats', 1, 5, { date: '2026-11-06' }), set('Deadlifts', 1, 5, { date: '2026-11-08' }), set('Barbell Squats', 1, 5, { date: '2026-11-09', is_warmup: true })]
  check('a lift not done today is found on its newest day, and a warm-up is no day', lastDayWithLift(logs, 'squats') === '2026-11-06' && lastDayWithLift(logs, 'squats', '2026-11-06') === '2026-11-02' && lastDayWithLift(logs, 'curls') === null)
}

console.log('\n[2] A tap is read as the answer it is')
{
  const EFFORT: Record<string, string> = { 'It felt easy': 'easy', "It's felt easy": 'easy', 'About right': 'right', 'It was too hard': 'hard', "It's been hard": 'hard', 'It feels too heavy': 'hard' }
  const chips = new Set(SAMPLES.flatMap(s => coachButtons(s.f, { today: s.today }).chips))
  check('each of the effort buttons is on a message, and is that answer', Object.entries(EFFORT).every(([c, e]) => chips.has(c) && readLiftEffort(c) === e), Object.keys(EFFORT).map(c => [c, chips.has(c), readLiftEffort(c)]))
  check('a no, a maybe or something else is not an answer', ["it wasn't easy", 'not hard', 'a bit hard maybe', 'I can', 'it felt'].every(s => readLiftEffort(s) === null), ["it wasn't easy", 'not hard', 'a bit hard maybe', 'I can', 'it felt'].map(readLiftEffort))
}

console.log('\n[3] "That\'s wrong, I did 8 not 5" changes one set')
{
  const logs = [set('Barbell Bench Press', 1, 8), set('Barbell Bench Press', 2, 7), set('Barbell Bench Press', 3, 5), set('Lat Pulldown', 1, 10), set('Lat Pulldown', 2, 5), set('Barbell Squats', 1, 5), set('Barbell Squats', 2, 5), set('Barbell Squats', 3, 5, { is_warmup: true }), set('Dead Hang', 1, 5, { unit: 'seconds' as never })]
  const msg = coachSays(SAMPLES.find(s => s.name === 'short set, full rest')!.f, { today: '2026-11-09' })!
  const got = (said: string, answering = msg) => { const r = oneSetCorrection(said, logs, answering); return r === null ? 'null' : r.ok ? `${r.set.exercise_name} ${r.set.set_number} = ${r.reps}` : 'asked' }
  const CORPUS: [string, string][] = [
    ["that's wrong, I did 8 not 5", 'Barbell Bench Press 3 = 8'], ['it was 8, not 5', 'Barbell Bench Press 3 = 8'], ['nope, 8 reps instead of 5', 'Barbell Bench Press 3 = 8'], ['not 5, 8', 'Barbell Bench Press 3 = 8'],
    ['8 not 5 on the pulldown', 'Lat Pulldown 2 = 8'], ['my last squat set was 6 not 5', 'Barbell Squats 2 = 6'], ['squat set 1 was 6, not 5', 'Barbell Squats 1 = 6'], ['squat set 2 was 6, not 5', 'Barbell Squats 2 = 6'],
    ['squats were 6 not 5', 'asked'],
    // Not this kind of correction, or a lift nobody logged: the ordinary road reads it.
    ['it was 85kg not 80kg', 'null'], ['8kg not 5kg', 'null'], ['8 not 5kg on the bench', 'null'], ['3 sets not 4', 'null'], ['I did 8', 'null'], ['8 not 5 on the curls', 'null'], ['8 not 4', 'null'], ['the hang was 8 not 5', 'null'],
  ]
  const off = CORPUS.filter(([s, want]) => got(s) !== want).map(([s, want]) => `${s}: ${got(s)}, not ${want}`)
  check(`the set with the number he says is wrong, on the lift he names or the message named (${CORPUS.length} ways)`, off.length === 0, off)
  // HIS OWN WORKOUT'S SETS (25 Dec 2026), numbered from 51 on the log and from 1 to him.
  const at = (h: number) => ({ completed_at: new Date(`2026-11-09T${String(h).padStart(2, '0')}:00:00Z`).toISOString() })
  const ownLogs = [set('Deadlifts', 51, 5, { own: true, ...at(18) }), set('Deadlifts', 52, 5, { own: true, ...at(19) })]
  const both = [set('Deadlifts', 1, 5, at(8)), set('Deadlifts', 2, 5, at(9)), ...ownLogs]
  const from = (said: string, l: typeof ownLogs) => { const r = oneSetCorrection(said, l, ''); return r === null ? 'null' : r.ok ? r.set.set_number : r.ask }
  check('"set 2" of a workout of his own is its second', from('deadlift set 2 was 8, not 5', ownLogs) === 52 && from('set 2 of my own workout was 8, not 5', ownLogs) === 52, from('set 2 of my own workout was 8, not 5', ownLogs))
  check('...asked which, never as "set 51"', /"Deadlifts set 1 of your own workout was 8, not 5" \| "Deadlifts set 2 of your own workout was 8, not 5"/.test(String(from('deadlifts were 8 not 5', ownLogs))), from('deadlifts were 8 not 5', ownLogs))
  check('...the plan\'s and his own on one day: every answer lands on the set it names', [...String(from('deadlifts were 8 not 5', both)).matchAll(/"([^"]+)"/g)].map(m => from(m[1], both)).join() === '1,2,51,52', from('deadlifts were 8 not 5', both))
  check('..."the last" is the last of whichever he did later', from('last deadlift set was 8 not 5', both) === 52 && from('last deadlift set was 8 not 5', [...ownLogs, set('Deadlifts', 1, 5, at(20)), set('Deadlifts', 2, 5, at(21))]) === 2)
  const chat = readFileSync('src/components/ChatAssistant.tsx', 'utf8')
  check('...its receipt counts it the same way, and his workout\'s record follows', /detail: `\$\{saidSet\(set\.set_number\)\}: /.test(chat) && /was: \[set\.set_number\], now: \[\{ setNumber: set\.set_number/.test(chat))
  const many = oneSetCorrection('8 not 5', logs, 'Morning!')
  check('no lift named anywhere and several fit: asked, with answers that each name one set and work by themselves',
    !!many && !many.ok && (() => { const chips = [...many.ask.matchAll(/"([^"]+)"/g)].map(m => m[1]); return chips.length === 4 && chips.every(c => { const r = oneSetCorrection(c, logs, many.ask); return !!r?.ok }) })(), many)
  check('both numbers are his: neither is read from anywhere else', repsSaidNot('that is wrong') === null && JSON.stringify(repsSaidNot('8 not 5')) === '{"now":8,"was":5}')
}

console.log('\n[4] What the coach is told about its own messages')
{
  const at = Date.parse('2026-11-10T19:11:00Z')
  const last: Sent = { kind: 'after', point: 'barbell-bench-press/short_set', state: '80', at, date: '2026-11-10', answeredAt: null }
  const none = { lastUserMessageAt: null, lastTrainedAt: null }
  const said = (sent: Sent[], why: Silent, today = '2026-11-11', activity = none) => ownMessagesSaid(sent, { activity, today }, why, 'Europe/London')
  const one = said([last], 'unanswered')
  check('the last one: when, what about, by its lift, and that it waits', one === 'last one Tuesday 7:11pm, about a last set that fell short (barbell bench press), not answered. Now: one waits at a time, so nothing more goes until they tap it, write or train.', one)
  check('...answered once they train, and dated once it is a week old', /, answered\./.test(said([last], 'nothing', '2026-11-11', { lastUserMessageAt: null, lastTrainedAt: at + 1 })) && /Tuesday 2026-11-10 7:11pm/.test(said([last], 'nothing', '2026-11-20')))
  check('a message from before this decision is not one it can speak for', /^none sent/.test(said([{ ...last, kind: null }], 'nothing')))
  const REASONS: Silent[] = ['unanswered', 'red_flag', 'paused', 'plan_ended', 'gone_quiet', 'frequency', 'switched_off', 'week_full', 'open_offer']
  check('each real reason for quiet is said, no two alike, and the rest is that there is nothing worth it', new Set(REASONS.map(w => said([last], w))).size === REASONS.length && REASONS.every(w => !/nothing in their log/.test(said([last], w))) && /nothing in their log worth a message/.test(said([last], 'not_time')))
  check('every fact and every other kind has words of its own', [...FACT_ORDER, ...KINDS.filter(k => !['before', 'after', 'other'].includes(k))].every(id => !/something in their log/.test(said([{ ...last, point: `x/${id}` }], 'nothing'))), [...FACT_ORDER, ...KINDS].filter(id => /something in their log/.test(said([{ ...last, point: `x/${id}` }], 'nothing'))))
  check('it fits what the server keeps', REASONS.every(w => said([{ ...last, point: 'single-leg-dumbbell-romanian-deadlift-to-row/before_session' }], w, '2026-11-20').length <= 400))
}

console.log('\n[5] Profile\'s sentence is what each level sends')
{
  const NOON = Date.parse('2026-11-11T13:00:00Z')
  const base: DecideState = { surface: 'phone', now: NOON, today: '2026-11-11', minute: 13 * 60, usual: {}, days: {}, findings: [], sent: [], activity: { lastUserMessageAt: null, lastTrainedAt: null }, lastActivityDate: '2026-11-10', plannedPast: [], switches: {} }
  const other: Finding = { id: 'stuck_lift', kind: 'other', subject: 'bench', state: '80', data: {} }
  const goes = (frequency: string, s: Partial<DecideState>) => { const d = decide({ ...base, switches: { frequency }, ...s }, () => 'x'); return 'silent' in d ? null : d.kind }
  const quiet = (days: number): Partial<DecideState> => ({ lastActivityDate: '2026-10-20', plannedPast: [new Date(Date.parse('2026-11-11T12:00:00Z') - days * 86_400_000).toISOString().slice(0, 10)] })
  const [light, normal] = [limitsSaid('light'), limitsSaid('normal')]
  check('"others a week" is said on Normal, which sends them, and not on Around my sessions, which does not', goes('normal', { findings: [other] }) === 'other' && goes('light', { findings: [other] }) === null
    && normal.includes(`up to ${OTHERS_PER_WEEK} others a week`) && !/others/.test(light), [light, normal])
  check('both send the two quiet-days messages, and both say so, with their days', ['light', 'normal'].every(f => goes(f, quiet(COMEBACK_DAY)) === 'comeback' && goes(f, quiet(DOOR_OPEN_DAY)) === 'door_open')
    && [light, normal].every(t => t.includes(`quiet for ${COMEBACK_DAY} days and for ${DOOR_OPEN_DAY}.`)), [light, normal])
  check('both say one before and one after', [light, normal].every(t => /at most one before and one after a session/.test(t)))
}

console.log(`\n${ran} checks ran, ${failures} failed.`)
process.exit(failures === 0 ? 0 : 1)
