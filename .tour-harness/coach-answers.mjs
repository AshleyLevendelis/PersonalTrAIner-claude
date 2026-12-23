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
  await go(`&clock=${clock}`)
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
for (let n = -2; n < 8; n++) { const p = plan.find(x => x.day === weekday(n)); console.log(n, weekday(n), day(n), p?.focus, lifts(p).map(e => `${e.name} ${e.sets}x${e.reps} @${e.kg}`).join(' | ')) }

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
await finish('done')
