// ---------------------------------------------------------------------------
// WHAT HAPPENS WHEN HE ANSWERS ONE OF THE COACH'S OWN MESSAGES (step 9 of docs/plans/coach-messages-that-coach.md).
//
// Every button under a message (coach-says.ts coachButtons) that asks for a change is tapped on the real chat screen,
// over the real plan and a fake database. The coach's server is stood in for at the fetch, and answers as the
// instructions tell it to: with the tool, and with the lift in the MESSAGE's own word ("squats"), since that is the only
// name on the screen. What is held is the app's half: the offer that comes is for the right lift, day and number.
// Whether the model picks the tool is the exam's.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'
import { iso as isoOf, anchorNowMs } from './anchor.mjs'
import { coachSays, coachButtons } from '../src/lib/coach-says.ts'

const d = await startDriver({ port: 9779, page: 'chat.html', name: 'coach-answers', openOfferDetails: true, timeoutMs: 420_000 })
const { send, ev, check, until, wait, go, shoot, finish } = d

const PID = '00000000-0000-4000-8000-000000000001'
const day = n => isoOf(new Date(anchorNowMs() + n * 86400000))
const weekday = n => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(`${day(n)}T12:00:00`).getDay()]
const stamp = (n, hm) => `${day(n)}T${hm}:00.000Z`
let script = null
/** The chat with these rows in the database; `reply` is what the coach's server answers with, `said` what it was sent. */
async function open(rows, reply, clock) {
  if (script) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script })
  script = (await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    localStorage.clear()
    window.__coachSeed = ${JSON.stringify({ plan: true, rows, switches: { training_time_asked_at: stamp(-9, '10:00') } })}
    window.__asked = []
    const real = window.fetch.bind(window)
    window.fetch = async (url, init) => {
      if (!String(url).includes('chat-gemini')) return real(url, init)
      const body = JSON.parse(init.body)
      if (body.mode) return new Response('{}', { status: 500 })
      window.__asked.push({ message: body.message, last: (body.history || []).slice(-1)[0], usual: body.context?.usual_training_time, own: body.context?.own_messages, profile: body.context?.profile })
      return new Response(JSON.stringify(${JSON.stringify(reply)}), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
  ` })).result.identifier
  await go(`&seed=opener&clock=${clock}`)
  await until(() => ev(`!!window.__fakeDb && !!document.querySelector('textarea')`), v => v === true, 60)
  await wait(1200)
}
const cards = () => ev(`[...document.querySelectorAll('[data-testid="proposal-card"]')].map(c => c.innerText.replace(/\\s+/g, ' '))`)
const last = () => ev(`(() => { const g = [...document.querySelectorAll('[data-testid="chat-group"][data-role="assistant"]')].pop(); return g ? g.innerText.replace(/\\s+/g, ' ') : null })()`)
const tapChip = label => ev(`(() => { const b = [...document.querySelectorAll('[data-testid="chat-quick-replies"] button')].find(x => x.innerText.trim() === ${JSON.stringify(label)}); if (!b) return false; b.click(); return true })()`)

const talked = { id: 'seed-u', profile_id: PID, role: 'user', content: 'Thanks', status: 'complete', created_at: stamp(-9, '10:00') }
/** The coach's message as either side writes it: the words, the buttons and the fact they came from. */
const message = (f, at, today = day(0)) => {
  const content = coachSays(f, { today }), b = coachButtons(f, { today })
  if (!content) throw new Error(`no words for ${f.id}`)
  return { content, chips: b.chips, row: { id: 'seed-coach', profile_id: PID, role: 'assistant', content, status: 'complete', created_at: at, action_data: { source: 'reminder', moment: f.kind ?? 'other', shortcut: b.shortcut, chips: b.chips, detail: { finding: f.id, point: `x/${f.id}`, state: '1', asks: b.asks } } } }
}
const said = name => { const on = name.replace(/\s*\([^)]*\)/g, '').replace(/^Barbell (?=(?:Bench Press|Squats?)$)/, '').replace(/Bench Press$/, 'Bench').trim().toLowerCase(); return { name, on, set: on.replace(/s$/, '') } }

await open({ chat_messages: [talked] }, { reply: '' }, '12:00')
const plan = await ev('window.__coachPlan')
const lifts = d0 => (d0?.exercises ?? []).filter(e => e.tier !== 'tier_0_primer')

const setsOf = (dayPlan, n, hm) => lifts(dayPlan).flatMap(e => Array.from({ length: e.sets }, (_, i) => ({ id: `s${n}-${e.id}-${i}`, user_id: PID, session_id: `s${n}`, date: day(n), exercise_id: e.id, exercise_name: e.name, set_number: i + 1, weight_kg: e.kg ?? 0, reps_completed: Number(String(e.reps).split(/[-–]/).pop()), is_bodyweight: e.kg == null, is_warmup: false, drop_index: 0, completed_at: stamp(n, hm), unit: 'kg', rpe: null })))
const row = (n, hm, d0) => ({ id: `s${n}`, profile_id: PID, date: day(n), day: d0.focus, is_completed: true, started_at: stamp(n, hm), finished_at: stamp(n, hm) })

async function walk(name, { f, at = stamp(0, '11:00'), clock = '12:00', rows = {}, chip, proposal, reply = '' }) {
  const m = message(f, at)
  await open({ ...rows, chat_messages: [talked, m.row] }, proposal ? { reply, proposal: { kind: proposal.kind, rawArgs: { ...proposal.args, origin_verbatim_quote: chip } } } : { reply: reply || 'Sure.' }, clock)
  const n = (await cards()).length
  const ok = await tapChip(chip)
  await until(async () => (await ev('window.__asked.length')) > 0, v => v === true, 24)
  await wait(3500)
  const c = await cards()
  console.log(`\n== ${name}\n   ${m.content}\n   [${chip}] tapped=${ok}\n   card: ${c.length > n ? c[c.length - 1].slice(0, 420) : '-'}\n   last: ${(await last())?.slice(-420)}`)
  return { card: c.length > n ? c[c.length - 1] : null, said: await last(), asked: await ev('window.__asked') }
}

const today = plan.find(x => x.day === weekday(0)), fri = plan.find(x => x.day === weekday(2)), mon = plan.find(x => x.day === weekday(-2))
const load = (words, way = 'up') => ({ w: { k: 'load', words }, way, low: 8, high: 10 })
const row1 = lifts(today).find(e => e.kg != null), squat = lifts(mon)[0], dead = lifts(fri)[0]
const doneToday = { exercise_set_logs: setsOf(today, 0, '10:30'), workout_sessions: [row(0, '11:00', today)] }
const doneMon = { exercise_set_logs: setsOf(mon, -2, '10:30'), workout_sessions: [row(-2, '11:00', mon)] }
const allTop = l => ({ id: 'all_top', kind: 'after', data: { lift: said(l.name), sets: 3, top: 13, next: load('50kg'), effortKnown: false } })
const stuck = (l, more) => ({ id: 'stuck_lift', kind: 'other', data: { lift: said(l.name), weight: `${l.kg}kg`, sessions: 3, repsTop: 11, ...more } })
await walk('A all top, today, plural lift', { f: allTop(row1), rows: doneToday, chip: 'It felt easy', proposal: { kind: 'propose_lift_effort', args: { lift: `the ${said(row1.name).on}s`, felt: 'It felt easy' } } })
await walk('B stuck, last done Monday, no date', { f: stuck(squat, { option: 'add_a_rep' }), rows: doneMon, chip: 'It feels too heavy', proposal: { kind: 'propose_lift_effort', args: { lift: said(squat.name).on + 's', felt: 'It feels too heavy' } } })
await walk('C stuck, drop it, not today', { f: stuck(squat, { option: 'step_down', lighter: '57.5kg' }), rows: doneMon, chip: 'Drop it to 57.5kg', proposal: { kind: 'propose_exercise_dose', args: { exercise: said(squat.name).on, weight_kg: 57.5 } } })
await walk('C2 drop it, today and already done', { f: stuck(row1, { option: 'step_down', lighter: '45kg' }), rows: doneToday, chip: 'Drop it to 45kg', proposal: { kind: 'propose_exercise_dose', args: { exercise: said(row1.name).on, weight_kg: 45 } } })
const before = (l, d0, forDate) => ({ id: 'before_session', kind: 'before', forDate, data: { session: d0.focus, lift: said(l.name), sets: 3, last: { when: 'last', w: { k: 'load', words: `${l.kg}kg` }, reps: [9, 9, 8] }, next: load(`${l.kg}kg`, 'same') } })
await walk('E cant today', { f: before(row1, today, day(0)), chip: "Can't today", proposal: { kind: 'propose_session_move', args: { from_date: day(0) } } })
await walk('F not logged Monday: move', { f: { id: 'not_logged', kind: 'other', forDate: day(-1), data: { session: mon.focus } }, chip: 'Move it', proposal: { kind: 'propose_session_move', args: { from_date: day(-2) } } })
await walk('G not logged today: let it go', { f: { id: 'not_logged', kind: 'other', forDate: day(0), data: { session: today.focus } }, clock: '16:00', at: stamp(0, '15:00'), chip: 'Let it go', proposal: { kind: 'propose_missed_session', args: { date: day(0) } } })
await walk('H trim', { f: { id: 'class_clash', kind: 'before', forDate: day(0), data: { activity: 'Muay Thai', when: 'day_before', lift: said(row1.name) } }, chip: "Trim today's session", proposal: { kind: 'propose_session_shorten', args: { minutes: 0 } } })
await walk('I lighten next', { f: { id: 'too_hard', kind: 'other', data: { from: 'lifts', times: 3 } }, chip: 'Lighten my next session', proposal: { kind: 'propose_volume_change', args: { day: 'Friday', direction: 'lighter', scope: 'today' } } })
await walk('J snack', { f: { id: 'protein_low', kind: 'other', data: {} }, clock: '18:00', at: stamp(0, '17:30'), chip: 'Add a protein snack', proposal: { kind: 'propose_meal_addition', args: { meal_slot: 'snack', name: 'Greek yoghurt and berries', ingredients: ['200g fat-free Greek yoghurt', '80g blueberries'] } } })
await shoot('coach-answers-snack')
await finish('done')
