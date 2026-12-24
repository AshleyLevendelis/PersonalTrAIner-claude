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
async function open(rows, reply, clock, query = '') {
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
  await go(`&seed=opener&clock=${clock}${query}`)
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
  return { content, chips: b.chips, row: { id: 'seed-coach', profile_id: PID, role: 'assistant', content, status: 'complete', created_at: at, action_data: { source: 'reminder', moment: f.kind ?? 'other', shortcut: b.shortcut, chips: b.chips, detail: { finding: f.id, point: `x/${f.id}`, state: '1', asks: b.asks, for_date: f.forDate ?? today } } } }
}
const said = name => { const on = name.replace(/\s*\([^)]*\)/g, '').replace(/^Barbell (?=(?:Bench Press|Squats?)$)/, '').replace(/Bench Press$/, 'Bench').trim().toLowerCase(); return { name, on, set: on.replace(/s$/, '') } }

await open({ chat_messages: [talked] }, { reply: '' }, '12:00')
const plan = await ev('window.__coachPlan')
const lifts = d0 => (d0?.exercises ?? []).filter(e => e.tier !== 'tier_0_primer')

const setsOf = (dayPlan, n, hm) => lifts(dayPlan).flatMap(e => Array.from({ length: e.sets }, (_, i) => ({ id: `s${n}-${e.id}-${i}`, user_id: PID, session_id: `s${n}`, date: day(n), exercise_id: e.id, exercise_name: e.name, set_number: i + 1, weight_kg: e.kg ?? 0, reps_completed: Number(String(e.reps).split(/[-–]/).pop()), is_bodyweight: e.kg == null, is_warmup: false, drop_index: 0, completed_at: stamp(n, hm), unit: 'reps', rpe: null })))
const row = (n, hm, d0) => ({ id: `s${n}`, profile_id: PID, date: day(n), day: d0.focus, is_completed: true, started_at: stamp(n, hm), finished_at: stamp(n, hm) })

/** One tap on one of the coach's own messages: what came back, as he reads it. The label over his bubbles is left out. */
async function walk(name, { f, at = stamp(0, '11:00'), clock = '12:00', rows = {}, chip, proposal, reply = '', query = '' }) {
  const m = message(f, at)
  await open({ ...rows, chat_messages: [talked, m.row] }, proposal ? { reply, proposal: { kind: proposal.kind, rawArgs: { ...proposal.args, origin_verbatim_quote: chip } } } : { reply: reply || 'Sure.' }, clock, query)
  const n = (await cards()).length
  const ok = await tapChip(chip)
  const asked = await until(() => ev('window.__asked[0] ?? null'), v => v !== null, 24)
  await until(async () => proposal ? (await cards()).length > n : /./.test((await last()) ?? ''), v => v === true, 20)
  await wait(700)
  const c = await cards()
  const card = c.length > n ? c[c.length - 1] : ''
  if (process.env.SHOW) console.log(`\n== ${name}\n   ${m.content}\n   [${chip}] tapped=${ok}\n   card: ${card || '-'}\n   last: ${await last()}`)
  // The tap goes to the coach as his words, with the message it answers in front of it.
  check(`${name}: "${chip}" is on the message and reaches the coach as an answer to it`, ok === true && asked?.message === chip && String(asked?.last?.content ?? '').startsWith(m.content.slice(0, 40)), asked)
  return { card, said: (await last()) ?? '', asked, content: m.content }
}
const press = async label => { await ev(`(() => { const b = [...document.querySelectorAll('button')].filter(b => (b.textContent || '').trim() === ${JSON.stringify(label)}).pop(); if (!b) return false; b.scrollIntoView({ block: 'center' }); b.click(); return true })()`); await wait(1500) }
const say = async text => {
  await ev(`(() => { const t = document.querySelector('textarea'); (${setValue})(t, ${JSON.stringify(text)}) })()`)
  await wait(250)
  await ev(`(() => { const b = [...document.querySelectorAll('button')].find(b => /^send/i.test(b.getAttribute('aria-label') || '')); if (b) b.click() })()`)
  await until(() => ev('window.__asked.length'), v => v > 0, 24)
  await wait(2500)
}
const setValue = `(el, v) => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }`
/** The log for one lift on one day, as the database holds it: the day is the session's. */
const setsIn = (n, name) => ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(l => l.session_id === ${JSON.stringify(`s${n}`)} && l.exercise_name === ${JSON.stringify(name)}).sort((a, b) => a.set_number - b.set_number).map(l => l.reps_completed)`)

const today = plan.find(x => x.day === weekday(0)), fri = plan.find(x => x.day === weekday(2)), mon = plan.find(x => x.day === weekday(-2))
const load = (words, way = 'up') => ({ w: { k: 'load', words }, way, low: 8, high: 10 })
const row1 = lifts(today).find(e => e.kg != null), squat = lifts(mon)[0], dead = lifts(fri)[0]
const doneToday = { exercise_set_logs: setsOf(today, 0, '10:30'), workout_sessions: [row(0, '11:00', today)] }
const doneMon = { exercise_set_logs: setsOf(mon, -2, '10:30'), workout_sessions: [row(-2, '11:00', mon)] }
const allTop = l => ({ id: 'all_top', kind: 'after', data: { lift: said(l.name), sets: 3, top: 13, next: load('50kg'), effortKnown: false } })
const stuck = (l, more) => ({ id: 'stuck_lift', kind: 'other', data: { lift: said(l.name), weight: `${l.kg}kg`, sessions: 3, repsTop: 11, ...more } })
const before = (l, d0, forDate) => ({ id: 'before_session', kind: 'before', forDate, data: { session: d0.focus, lift: said(l.name), sets: 3, last: { when: 'last', w: { k: 'load', words: `${l.kg}kg` }, reps: [9, 9, 8] }, next: load(`${l.kg}kg`, 'same') } })
const L = l => l.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const lower = kg => Math.round((kg - 2.5) * 10) / 10

console.log('\n1. How a lift felt')
{
  const a = await walk('1a. every set at the top, done today', { f: allTop(row1), rows: doneToday, chip: 'It felt easy', proposal: { kind: 'propose_lift_effort', args: { lift: `the ${said(row1.name).on}s`, felt: 'It felt easy' } } })
  check('1b. the offer is for the lift the message named, on today, as too easy', new RegExp(`put ${L(row1)} down as too easy`).test(a.card), a.card)
  const b = await walk('1c. a stuck lift last done on Monday, no day said', { f: stuck(squat, { option: 'add_a_rep' }), rows: doneMon, chip: 'It feels too heavy', proposal: { kind: 'propose_lift_effort', args: { lift: said(squat.name).on + 's', felt: 'It feels too heavy' } } })
  check('1d. the offer is for the day he last did it, said by its date', new RegExp(`put ${L(squat)} on ${weekday(-2)} \\d+ \\w+ down as too hard`).test(b.card), b.card)
}

console.log('\n2. "Drop it to ..."')
{
  const kg = lower(squat.kg)
  const c = await walk('2a. on a day without the lift', { f: stuck(squat, { option: 'step_down', lighter: `${kg}kg` }), rows: doneMon, chip: `Drop it to ${kg}kg`, proposal: { kind: 'propose_exercise_dose', args: { exercise: said(squat.name).on, weight_kg: kg } } })
  check('2b. the next session that holds it, by its date, at the weight in the message', new RegExp(`change ${L(squat)} on ${weekday(5)} \\d+ \\w+\\?`).test(c.card) && c.card.includes(`→ ~${kg}kg`) && new RegExp(`Just ${weekday(5)} \\d+ \\w+`).test(c.card), c.card)
  const kg1 = lower(row1.kg)
  const e = await walk("2c. today's lift, its sets just done, trained once a week", { f: stuck(row1, { option: 'step_down', lighter: `${kg1}kg` }), rows: doneToday, chip: `Drop it to ${kg1}kg`, proposal: { kind: 'propose_exercise_dose', args: { exercise: said(row1.name).on, weight_kg: kg1 } } })
  check('2d. next week\'s, never the session just done', new RegExp(`Just ${weekday(0)} \\d+ \\w+`).test(e.card) && !/Just today Whole/.test(e.card) && e.card.includes(`→ ~${kg1}kg`), e.card)
  await press(`Just ${weekday(0)} ${Number(day(7).slice(8))} ${new Date(`${day(7)}T12:00:00`).toLocaleDateString('en-GB', { month: 'short' }).slice(0, 3)}`)
  check('2e. ...and the tap makes the change', /changed|updated|done/i.test(await last()) && !/couldn.t|nothing has changed/i.test(await last()), await last())
  if (process.env.SHOW) console.log(await last())
}

console.log('\n2b. An easier version, and the next plan')
{
  const nothing = { ...said(row1.name) }
  // A lift the harness's kit allows in its place, and why, as the tool asks the coach to send them.
  const EASIER = row1.name === 'Seated Cable Row' ? 'T-Bar Row Machine' : 'Seated Cable Row'
  const fell = { id: 'short_set', kind: 'after', data: { lift: nothing, last: 1, short: 7, low: 8, reps: [2, 1, 1], fell: false, swap: true, rest: null, next: { w: { k: 'load', words: `${row1.kg}kg` }, way: 'same', low: 8, high: 10 } } }
  const swap = (name, rows, reason = 'The reps are out of reach for now.') => walk(name, { f: fell, rows, chip: `Swap ${nothing.on} for something easier`, proposal: { kind: 'propose_exercise_swap', args: { day: weekday(0), old_item: nothing.on, new_item: EASIER, scope: 'today', ...(reason ? { reason } : {}) } } })
  const nextOne = `${weekday(0)} ${Number(day(7).slice(8))} ${new Date(`${day(7)}T12:00:00`).toLocaleDateString('en-GB', { month: 'short' }).slice(0, 3)}`
  const onNext = card => new RegExp(`${L(row1)} is next on ${nextOne}\\w*\\. Want me to swap it for \\W*${EASIER}`).test(card) && card.includes(`Just ${nextOne}`) && !/Just today/.test(card)
  const s = await swap('2f. a lift he gets once, its sets just done, trained once a week', doneToday)
  check('2g. the card is for its NEXT session, by its date, never the one just finished', onNext(s.card), [s.card, s.said])
  await shoot('coach-answers-swap-next')
  await press(`Just ${nextOne}`)
  // The plan as the tap saved it: which weeks hold the new lift on that weekday.
  const inWeeks = await until(() => ev(`(window.__savedPlan ?? []).filter(w => w.days.find(d => d.day === ${JSON.stringify(weekday(0))})?.exercises.some(e => e.swapped_for === ${JSON.stringify(row1.name)})).map(w => w.week_number)`), v => Array.isArray(v) && v.length > 0, 24)
  const nowWeek = await ev('window.__coachWeek')
  check('2g2. ...and the tap changes next week\'s session only: today\'s, done, stays as it was', JSON.stringify(inWeeks) === JSON.stringify([nowWeek + 1]), [inWeeks, nowWeek, await last()])
  const cut = { ...doneToday, exercise_set_logs: doneToday.exercise_set_logs.filter(x => !(x.exercise_name === row1.name && x.set_number > 1)) }
  const f = await swap('2g3. the session finished with sets of it left out', cut)
  check('2g4. next week\'s again: a finished session is behind him', onNext(f.card), [f.card, f.said])
  const t = await swap('2g5. before the session', {})
  check('2g6. today\'s, while it is still to do', /Just today/.test(t.card) && !/is next on/.test(t.card), [t.card, t.said])
  // No reason sent with it: the app asks first (his 15 Sep ruling), and the answer lands on the same day.
  const q = await swap('2g7. the coach sends no reason', doneToday, null)
  const n1 = (await cards()).length
  const any = await tapChip('Do it anyway')
  await until(async () => (await cards()).length > n1, v => v === true, 20)
  await wait(700)
  const c1 = await cards()
  check('2g8. the app asks what is going on with it, and the yes after it is for next week\'s session too', /What's going on with it\?/.test(q.said) && q.card === '' && any === true && c1.length > n1 && onNext(c1[c1.length - 1]), [q.said, c1.slice(n1)])
  // The plan's last week: done today, and on no day ahead. A swap and a new weight say so, and neither touches today's.
  const LAST = '&started=107'
  await open({ chat_messages: [talked] }, { reply: '' }, '12:00', LAST)
  const endWeek = await ev('window.__coachPlan'), endDay = endWeek.find(x => x.day === weekday(0)), end1 = lifts(endDay).find(e => e.kg != null), endName = said(end1.name)
  const endDone = { exercise_set_logs: setsOf(endDay, 0, '10:30'), workout_sessions: [row(0, '11:00', endDay)] }
  const none = r => r.card === '' && r.said.includes(`Today's ${end1.name} is already done, and it isn't on the next week of your plan.`)
  const z = await walk('2j. the plan\'s last week, done today', { f: { ...fell, data: { ...fell.data, lift: endName } }, rows: endDone, query: LAST, chip: `Swap ${endName.on} for something easier`, proposal: { kind: 'propose_exercise_swap', args: { day: weekday(0), old_item: end1.name, new_item: end1.name === EASIER ? 'T-Bar Row Machine' : EASIER, scope: 'today', reason: 'The reps are out of reach for now.' } } })
  check('2k. it says the lift is not ahead, and offers nothing for the session just done', none(z), [z.card, z.said])
  const endKg = lower(end1.kg)
  const y = await walk('2l. the same for a new weight', { f: stuck(end1, { option: 'step_down', lighter: `${endKg}kg` }), rows: endDone, query: LAST, chip: `Drop it to ${endKg}kg`, proposal: { kind: 'propose_exercise_dose', args: { exercise: endName.on, weight_kg: endKg } } })
  check('2m. the same answer', none(y), [y.card, y.said])
  // A lift of Monday's, asked about on Wednesday of that last week: next Monday is past the plan's end, and its row is the Monday gone by.
  const onlyMon = lifts(endWeek.find(x => x.day === weekday(5))).find(e => e.kg != null && !endWeek.some(x => x.day !== weekday(5) && lifts(x).some(t => t.name === e.name))), monKg = lower(onlyMon.kg)
  const m = await walk('2n. the plan\'s last week, a lift whose day has gone', { f: stuck(onlyMon, { option: 'step_down', lighter: `${monKg}kg` }), query: LAST, chip: `Drop it to ${monKg}kg`, proposal: { kind: 'propose_exercise_dose', args: { exercise: onlyMon.name, weight_kg: monKg } } })
  check('2o. nothing is offered for a day past the plan\'s end', m.card === '', [m.card, m.said])
  // Training on after the plan's end, on its last week again: today's row is still today's.
  const o = await walk('2p. after the plan\'s end, done today', { f: stuck(end1, { option: 'step_down', lighter: `${endKg}kg` }), rows: endDone, query: '&started=121', chip: `Drop it to ${endKg}kg`, proposal: { kind: 'propose_exercise_dose', args: { exercise: endName.on, weight_kg: endKg } } })
  check('2q. never the session just done', none(o), [o.card, o.said])
  // A finished plan's one message: the app takes the tap, so nothing goes to the coach.
  const over = message({ id: 'plan_done', kind: 'plan_done', forDate: day(0), data: { weeks: 16, lift: said(row1.name), was: '40kg', now: '50kg' } }, stamp(0, '11:00'))
  await open({ chat_messages: [talked, over.row] }, { reply: 'Sure.' }, '12:00', '&started=120')
  const n = (await cards()).length
  const tapped = await tapChip('Set up my next plan')
  await until(async () => (await cards()).length > n || /plan/i.test((await last()) ?? ''), v => v === true, 20)
  await wait(700)
  const now = await cards(), asked = await ev('window.__asked.length')
  const card = now.slice(n).join(' ')
  check('2h. "Set up my next plan" is answered by the app, with an offer to start it, and nothing goes to the coach', tapped === true && asked === 0 && /next plan/i.test(card) && /At the end of its 16 weeks/.test(card), [asked, card, await last()])
  check('2i. ...and nothing is started before the tap on that offer', (await ev('window.__restarted ?? 0')) === 0)
  await shoot('coach-answers-next-plan')
}

console.log('\n3. Moving, missing, trimming, lightening')
{
  const t = await walk('3a. today is out', { f: before(row1, today, day(0)), chip: "Can't today", proposal: { kind: 'propose_session_move', args: { from_date: day(0) } } })
  check('3b. today\'s session is offered a free day ahead', new RegExp(`put ${weekday(0)}'s ${today.focus.replace(/[&]/g, '\\&')} on \\w+day`).test(t.card), t.card)
  const y = await walk('3c. a session not logged: move it', { f: { id: 'not_logged', kind: 'other', forDate: day(-1), data: { session: mon.focus } }, chip: 'Move it', proposal: { kind: 'propose_session_move', args: { from_date: day(-2) } } })
  check('3d. that session, not today\'s', y.card.includes(`${weekday(-2)}'s ${mon.focus}`), y.card)
  const g = await walk('3e. let it go', { f: { id: 'not_logged', kind: 'other', forDate: day(0), data: { session: today.focus } }, clock: '16:00', at: stamp(0, '15:00'), chip: 'Let it go', proposal: { kind: 'propose_missed_session', args: { date: day(0) } } })
  check('3f. marked missed for that day, with the move beside it', new RegExp(`mark ${weekday(0)}'s .* as missed`).test(g.card), g.card)
  const h = await walk('3g. trim today', { f: { id: 'class_clash', kind: 'before', forDate: day(0), data: { activity: 'Muay Thai', when: 'day_before', lift: said(row1.name) } }, chip: "Trim today's session", proposal: { kind: 'propose_session_shorten', args: { minutes: 0 } } })
  check('3h. the short version, main lift whole', /Your main lift — every set of it/.test(h.card) && /Exercises: \d+ → \d+/.test(h.card), h.card)
  const l = await walk('3i. the next session lighter', { f: { id: 'too_hard', kind: 'other', data: { from: 'lifts', times: 3, sessions: 2, lifts: [said(row1.name).on, said(squat.name).on] } }, chip: 'Lighten my next session', proposal: { kind: 'propose_volume_change', args: { day: weekday(2), direction: 'lighter', scope: 'today' } } })
  check('3j. that one session, once, and it is not called today', new RegExp(`make ${weekday(2)} lighter, just this once`).test(l.card) && !/today/i.test(l.card), l.card)
  const p = await walk('3k. a protein snack, on a plan with no snack in it any more', { f: { id: 'protein_low', kind: 'other', data: {} }, clock: '18:00', at: stamp(0, '17:30'), chip: 'Add a protein snack', proposal: { kind: 'propose_meal_addition', args: { meal_slot: 'snack', meal_name: 'Greek yoghurt and berries', ingredients: ['200g fat-free Greek yoghurt', '80g blueberries'] } } })
  check('3l. the app says why it cannot, and what would let it; never silence', p.card === '' && /snack/.test(p.said) && /Profile/.test(p.said), [p.card, p.said])
}

console.log('\n4. Answers with no card')
{
  const q = 'How long have you got?\n[QUICK_REPLIES: "20 minutes" | "30 minutes" | "Just the main lift"]'
  const a = await walk('4a. short on time', { f: before(row1, today, day(0)), chip: 'Short on time', reply: q })
  const offered = await ev(`[...document.querySelectorAll('[data-testid="chat-quick-replies"] button')].map(b => b.innerText.trim())`)
  check('4b. the question and its answers, one tap each', /How long have you got\?/.test(a.said) && ['20 minutes', '30 minutes', 'Just the main lift'].every(x => offered.includes(x)), [a.said, offered])
  const b = await walk('4c. a session he did and never logged', { f: { id: 'not_logged', kind: 'other', forDate: day(-1), data: { session: mon.focus } }, chip: 'I did it', reply: 'Nice one. What did you get on the squats: sets, reps and weight?' })
  check('4d. it is asked about, and nothing is written off the plan', /sets, reps and weight/.test(b.said) && b.card === '' && (await ev('(window.__fakeDb.exercise_set_logs ?? []).length')) === 0, b.said)
  check('4e. the coach is told its own last message, and no time of day nobody gave it', /^last one /.test(b.asked?.own ?? '') && b.asked?.usual !== 'morning' && !('preferred_time' in (b.asked?.profile ?? {})), [b.asked?.own, b.asked?.usual])
}

console.log('\n5. "That\'s wrong, I did 8 not 5"')
{
  const fell = l => ({ id: 'short_set', kind: 'after', data: { lift: said(l.name), last: 5, short: 3, low: 8, reps: [8, 8, 5], fell: true, rest: null, next: load(`${l.kg}kg`, 'same') } })
  const with5 = (rows, l) => ({ ...rows, exercise_set_logs: rows.exercise_set_logs.map(x => (x.exercise_name === l.name && x.set_number === l.sets ? { ...x, reps_completed: 5 } : x)) })
  const first = { today: row1, mon: lifts(mon).find(e => e.kg != null) }
  const words = "that's wrong, I did 8 not 5"
  const reply = (l, date) => ({ reply: '', logWorkout: { corrects_previous: true, ...(date ? { date } : {}), entries: [{ raw_text: words, exercise_phrase: said(l.name).on, sets_phrase: '8 reps' }] } })
  const go5 = async (l, rows, n, date) => {
    await open({ ...with5(rows, l), chat_messages: [talked, message(fell(l), stamp(0, '11:30')).row] }, reply(l, date), '12:00')
    const was = await setsIn(n, l.name)
    await say(words)
    return { was, now: await until(() => setsIn(n, l.name), v => v[v.length - 1] === 8, 40) }
  }
  const t = await go5(first.today, doneToday, 0)
  const only = (a, b) => a.length === b.length && a.length > 1 && a.filter((x, i) => x !== b[i]).length === 1 && a[a.length - 1] === 5 && b[b.length - 1] === 8
  check('5a. today: the one set changes, 5 to 8, and no other', only(t.was, t.now), t)
  check('5b. it says so, with the set', /Set \d+: 5 → 8 reps/.test(await ev('document.body.innerText')), await last())
  await shoot('coach-answers-correction')
  const extra = await ev(`(window.__fakeDb?.chat_messages ?? []).filter(m => m.role === 'assistant' && m.action_data?.source === 'reminder' && m.id !== 'seed-coach').length`)
  check('5b2. and his answer brings no second message about the same session', extra === 0, extra)
  await press('Undo')
  const back = await until(() => setsIn(0, first.today.name), v => JSON.stringify(v) === JSON.stringify(t.was), 40)
  check('5c. Undo puts it back', t.now.at(-1) === 8 && JSON.stringify(back) === JSON.stringify(t.was), back)
  const p = await go5(first.mon, doneMon, -2, day(-2))
  check('5d. an earlier day: the same one set on THAT day, none added', only(p.was, p.now) && (await setsIn(0, first.mon.name)).length === 0, p)
}

await finish('his answers to the coach\'s own messages each reach the right lift, day and number')
