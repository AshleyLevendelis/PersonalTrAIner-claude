// ---------------------------------------------------------------------------
// COACH MESSAGES THAT COACH, on a real screen (his brief of 22 Dec 2026; docs/plans/coach-messages-that-coach.md step 7).
//
// The real ChatAssistant over the real plan and a fake database: the driver chooses only what is in the database, the
// time of day and whether the coach's writer answers. What is said, and whether anything is, is the app's
// (coach-app.ts). His acceptance checks on the app's side, then the ways two places, a dead line or a cleared chat
// could go wrong.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'
import { iso as isoOf, anchorNowMs, anchorDate } from './anchor.mjs'

const DIST = new URL('./dist/', import.meta.url).pathname
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((req, res) => {
  const p = req.url.split('?')[0]
  const f = join(DIST, p === '/' ? '/.tour-harness/chat.html' : p)
  if (!existsSync(f)) { res.writeHead(404); res.end('nf'); return }
  res.writeHead(200, { 'Content-Type': TYPES[extname(f)] ?? 'application/octet-stream' })
  res.end(readFileSync(f))
})
await new Promise(r => server.listen(0, r))
const port = server.address().port
const DEBUG = 9777
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', `--remote-debugging-port=${DEBUG}`, '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore', env: { ...process.env, TZ: 'UTC' } })
const wait = ms => new Promise(r => setTimeout(r, ms))
let target
for (let i = 0; i < 80; i++) {
  try {
    const l = await fetch(`http://127.0.0.1:${DEBUG}/json/list`).then(r => r.json())
    const g = l.find(x => x.type === 'page')
    if (g) { target = g.webSocketDebuggerUrl; break }
  } catch {}
  await wait(250)
}
const ws = new WebSocket(target); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pending = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => {
  const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600))
  return r.result?.result?.value
}
const shoot = async name => {
  const s = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64'))
}

let failures = 0, ran = 0
const check = (name, ok, detail) => {
  ran++
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 700)}` : ''}`) }
}

await send('Page.enable'); await send('Runtime.enable')
const size = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true })
await size(390, 844)

const PID = '00000000-0000-4000-8000-000000000001'
const day = n => isoOf(new Date(anchorNowMs() + n * 86400000))
const weekday = n => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(`${day(n)}T12:00:00`).getDay()]
const stamp = (n, hm) => `${day(n)}T${hm}:00.000Z`
let script = null
let load = 0
/** A fresh app: `seed` is what the database holds, `clock` the time of day, `writer` what the coach's server answers. */
async function open(seed = {}, { clock = '12:00', query = '', writer = null, size: sz } = {}) {
  load++
  if (script) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script })
  const src = `
    localStorage.clear()
    window.__coachSeed = ${JSON.stringify({ ...seed, rows: { push_subscriptions: [{ id: 'sub', user_id: PID, endpoint: 'https://push.example/1' }], ...(seed.rows ?? {}) } })}
    window.__writerCalls = []
    const real = window.fetch.bind(window)
    window.fetch = async (url, init) => {
      if (String(url).includes('chat-gemini') && init?.body && JSON.parse(init.body).mode === 'moment') {
        const sent = JSON.parse(init.body).moment
        window.__writerCalls.push(sent)
        const reply = ${JSON.stringify(writer)}
        if (!reply) return new Response(JSON.stringify({ error: 'down' }), { status: 500 })
        return new Response(JSON.stringify(reply), { status: 200 })
      }
      return real(url, init)
    }
  `
  script = (await send('Page.addScriptToEvaluateOnNewDocument', { source: src })).result.identifier
  await size(sz?.[0] ?? 390, sz?.[1] ?? 844)
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?clock=${clock}&${query}&load=${load}` })
  for (let i = 0; i < 40; i++) { await wait(250); if (await ev('!!window.__fakeDb').catch(() => false)) break }
  await wait(1500)
}

/** Every unprompted message the app wrote (a row with the reminder marker that was not seeded). */
const written = () => ev(`(window.__fakeDb?.chat_messages ?? []).filter(r => r.role === 'assistant' && r.action_data?.source === 'reminder' && !String(r.id).startsWith('seed'))
  .map(r => ({ id: r.id, text: r.content, marker: r.action_data }))`)
/** Waits for a message, or gives the turn long enough to have said one. */
const settle = async (want = 1, ms = 7000) => {
  let s = await written()
  for (let i = 0; i < ms / 250 && s.length < want; i++) { await wait(250); s = await written() }
  return s
}
const quiet = () => settle(1, 4500)
const table = name => ev(`window.__fakeDb?.${name} ?? []`)
const rerun = async () => { await ev(`window.dispatchEvent(new Event('fitness-coach-settings'))`); await wait(2500) }
const bubbles = () => ev(`[...document.querySelectorAll('[data-testid="chat-group"][data-role="assistant"]')].map(g => g.innerText)`)
const chips = () => ev(`[...document.querySelectorAll('[data-testid="chat-quick-replies"] button')].map(b => b.innerText.trim())`)
const tapChip = label => ev(`(() => { const b = [...document.querySelectorAll('[data-testid="chat-quick-replies"] button')].find(x => x.innerText.trim() === ${JSON.stringify(label)}); if (!b) return false; b.click(); return true })()`)

// A conversation already had, so nobody here is a brand-new account.
const talked = [{ id: 'seed-u', profile_id: PID, role: 'user', content: 'Thanks', status: 'complete', created_at: stamp(-9, '10:00') }]

// ---- the plan the app is running, to log its own lifts ----
await open({ plan: true })
const plan = await ev('window.__coachPlan')
const today = plan.find(d => d.day === weekday(0))
const tomorrow = plan.find(d => d.day === weekday(1))
const lifts = d => (d?.exercises ?? []).filter(e => e.tier !== 'tier_0_primer')
const top = e => Number(String(e.reps).split(/[-–]/).pop())
const low = e => Number(String(e.reps).split(/[-–]/)[0])
const main = lifts(today).find(e => e.kg != null)

/** The sets of a session on day `n` at `hm`, three minutes apart; `repsFor(exercise, set)` chooses what was got. */
function session(d, n, hm, repsFor = e => low(e), sid = `s${n}`) {
  const [h, m] = hm.split(':').map(Number)
  let minute = h * 60 + m
  const sets = []
  for (const e of lifts(d)) for (let i = 1; i <= e.sets; i++) {
    const at = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
    sets.push({ id: `${sid}-${e.id}-${i}`, user_id: PID, session_id: sid, date: day(n), exercise_id: e.id, exercise_name: e.name, set_number: i, weight_kg: e.kg ?? 0, reps_completed: repsFor(e, i), is_bodyweight: e.kg == null, is_warmup: false, drop_index: 0, rpe: null, completed_at: stamp(n, at) })
    minute += 3
  }
  return { sets, row: { id: sid, profile_id: PID, date: day(n), day: d.focus, is_completed: true, started_at: stamp(n, hm), finished_at: stamp(n, `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`) } }
}
/** History that teaches the app when they train: last week's sessions of this plan, at `hm`. */
function history(hm, repsFor) {
  const rows = { exercise_set_logs: [], workout_sessions: [] }
  for (let n = -9; n < 0; n++) {
    const d = plan.find(x => x.day === weekday(n))
    if (!d || !lifts(d).length) continue
    const s = session(d, n, hm, repsFor)
    rows.exercise_set_logs.push(...s.sets); rows.workout_sessions.push(s.row)
  }
  return rows
}
const merge = (...parts) => {
  const out = {}
  for (const p of parts) for (const [k, v] of Object.entries(p)) out[k] = [...(out[k] ?? []), ...v]
  return out
}
/** Today's session, its main lift's last set three reps short. */
const shortToday = hm => { const s = session(today, 0, hm, (e, i) => (e.name === main.name && i === e.sets ? low(e) - 3 : low(e) + 1), 'today'); return { exercise_set_logs: s.sets, workout_sessions: [s.row] } }
const asked = { training_time_asked_at: stamp(-9, '10:00') }

console.log(`\n0. The page under test: ${weekday(0)} is ${today?.focus ?? 'a rest day'}, main lift ${main?.name}, tomorrow ${tomorrow?.focus ?? 'rest'}\n`)
check('there is a session today with a weighted main lift to log', !!today && !!main && low(main) > 3, { today, main })

console.log('\n1. An evening trainer at 9am\n')
await open({ rows: merge({ chat_messages: talked }, history('18:30')), switches: asked }, { clock: '09:00' })
let got = await quiet()
const sayingToday = got.filter(m => /how (?:was|did)|did you|you missed|isn't logged|you skipped|ready for it|feeling good/i.test(m.text))
check('nothing about a session that has not happened: no "how was it", no "you missed it", no "ready for it?"', sayingToday.length === 0, got.map(m => m.text))
await shoot('coach-messages-1-9am')

console.log('\n2 and 6. Finished at 7:30pm, the last bench set three short\n')
await open({ rows: merge({ chat_messages: talked }, history('18:30'), shortToday('18:30')), switches: asked }, { clock: '19:40' })
got = await settle()
check('one message, soon after, about that session', got.length === 1 && got[0].marker.moment === 'after', got)
const after = got[0]
check('it names the lift and the reps the set fell to, with one thing to do', !!after && new RegExp(main.name.split(' ').pop().slice(0, 4), 'i').test(after.text) && after.text.includes(String(low(main) - 3)), after?.text)
check('9. the writer failed, so the fact\'s own sentence went, and why is kept', after?.marker.detail?.by === 'fixed' && /http_500/.test(after.marker.detail.why ?? ''), after?.marker.detail)
const writerAsked = await ev('window.__writerCalls')
check('the coach\'s server was asked to write it, with the fact', writerAsked.length === 1 && writerAsked[0].finding.id === 'short_set' && writerAsked[0].today === day(0), writerAsked)
const logRows = await table('coach_moment_log')
check('it is kept in the moment log with its point, and reserved for the phone', logRows.length === 1 && logRows[0].moment === 'after' && /short_set$/.test(logRows[0].detail?.point ?? '') && (await table('coach_notifications_sent')).some(r => r.moment === `after:${day(0)}`), logRows)
const sentAhead = (await table('coach_moment_facts'))[0]?.days_ahead?.coach
check('the facts went ahead for the phone, with no sleep and no heart rate', sentAhead?.v === 2 && !JSON.stringify(sentAhead).match(/sleep|resting|nights/i), sentAhead && Object.keys(sentAhead))
check('its button is "Got it"', JSON.stringify(await chips()) === JSON.stringify(['Got it']), await chips())
await shoot('coach-messages-2-after-390')
await size(360, 740); await wait(600); await shoot('coach-messages-2-after-360'); await size(390, 844)

console.log('\n5. Ignored, then answered\n')
await rerun(); await rerun()
check('left alone, nothing else is said', (await written()).length === 1, (await written()).map(m => m.text))
const before = await ev('window.__fakeDb.chat_messages.length')
check('tapping "Got it" is taken by the app', await tapChip('Got it'))
await wait(2500)
const rows2 = await table('chat_messages')
check('no coach turn and no message of theirs: one tap clears it', rows2.length === before, rows2.slice(before))
const log2 = await table('coach_moment_log')
check('...it is marked answered', !!log2[0]?.answered_at, log2)
check('...and the button does not come back', (await chips()).every(c => c !== 'Got it') && (rows2.find(r => r.id === after.id)?.action_data?.chips ?? []).length === 0, await chips())
await rerun()
check('...and the answer releases nothing at once', (await written()).length === 1, (await written()).map(m => m.text))

console.log('\n7. Nothing notable\n')
const plain = session(today, 0, '18:30', e => low(e) + 1, 'today')
await open({ rows: merge({ chat_messages: talked }, history('18:30'), { exercise_set_logs: plain.sets, workout_sessions: [plain.row] }), switches: asked }, { clock: '19:40' })
got = await quiet()
check('a plain session in its range is met with nothing about it', got.filter(m => m.marker.moment === 'after').length === 0, got.map(m => m.text))

console.log('\n3 and 11. A 6am trainer, the evening before a session moved onto tomorrow\n')
const morning = history('06:00')
const todayDone = session(today, 0, '06:00', e => low(e) + 1, 'today')
// The next day of the week that trains, moved onto tomorrow (or tomorrow's own).
const later = [1, 2, 3, 4, 5, 6].find(n => lifts(plan.find(d => d.day === weekday(n))).length)
const moveRow = later === 1 ? [] : [{ id: 'mv', profile_id: PID, date: day(later), moved_to_date: day(1), is_completed: false }]
await open({ rows: merge({ chat_messages: talked }, morning, { exercise_set_logs: todayDone.sets, workout_sessions: [todayDone.row, ...moveRow] }), switches: asked }, { clock: '19:30' })
got = await settle(2)
const head = got.find(m => m.marker.moment === 'before')
const movedDay = plan.find(d => d.day === weekday(later))
check('the heads-up comes this evening for tomorrow\'s session and says "tomorrow"', !!head && head.marker.detail.for_date === day(1) && /tomorrow/i.test(head.text) && !/\btoday\b/i.test(head.text), got.map(m => m.text))
check('...about the session that is there now', !!head && head.text.includes(movedDay.focus), [movedDay.focus, head?.text])
check('...and none for the day it left', got.every(m => m.marker.detail?.for_date !== day(later) || later === 1), got.map(m => m.marker.detail?.for_date))
await shoot('coach-messages-3-evening-before')

console.log('\n4. Time unknown: asked once, nothing assumed\n')
await open({ rows: { chat_messages: talked } }, { clock: '11:00' })
got = await settle()
check('the one question, with its four answers', got.length === 1 && got[0].marker.moment === 'ask_time' && JSON.stringify(await chips()) === JSON.stringify(['Morning', 'Lunchtime', 'Evening', 'It varies']), [got.map(m => m.text), await chips()])
await shoot('coach-messages-4-asked-390')
await size(360, 740); await wait(600); await shoot('coach-messages-4-asked-360'); await size(390, 844)
await rerun(); await rerun()
check('not asked again while it waits', (await written()).length === 1)
const n4 = await ev('window.__fakeDb.chat_messages.length')
await tapChip('Evening'); await wait(3000)
const profileRow = (await table('fitness_profiles'))[0]
check('the answer is saved, by the app, with no coach turn', profileRow.notification_switches.training_time?.answer === 'evening' && (await ev('window.__fakeDb.chat_messages.length')) === n4, profileRow.notification_switches)
check('...the buttons go', (await chips()).every(c => c !== 'Morning'), await chips())
await rerun()
check('...and it is never asked again', (await written()).length === 1, (await written()).map(m => m.text))

console.log('\n11. A session swapped away says nothing\n')
await open({ rows: merge({ chat_messages: talked }, history('18:30'), { workout_sessions: [{ id: 'swapped', profile_id: PID, date: day(0), swapped_for_activity: 'Five-a-side', is_completed: false }] }), switches: asked }, { clock: '22:30' })
got = await quiet()
check('no heads-up and no "not logged" for a day swapped for something else', got.every(m => m.marker.detail?.for_date !== day(0)), got.map(m => m.text))

console.log('\nThe app shut at the last set, opened later\n')
await open({ rows: merge({ chat_messages: talked }, history('18:30'), { exercise_set_logs: shortToday('18:30').exercise_set_logs, workout_sessions: [{ ...shortToday('18:30').workout_sessions[0], finished_at: null, is_completed: false }] }), switches: asked }, { clock: '20:00' })
got = await settle()
check('every planned set in and never Finished: the note after still comes on the next open', got.some(m => m.marker.moment === 'after'), got.map(m => m.text))
await open({ rows: merge({ chat_messages: talked }, history('18:30'), shortToday('18:30')), switches: asked }, { clock: '23:50' })
got = await quiet()
check('...and more than three hours on it is dropped, never sent late', got.every(m => m.marker.moment !== 'after'), got.map(m => m.text))

console.log('\nTwo places at once, and a second phone\n')
const fromPhone = { coach_moment_log: [{ id: 'log-p', user_id: PID, moment: 'other', surface: 'phone', chat_message_id: null, sent_at: stamp(0, '18:00'), answered_at: null, detail: { point: 'x/y', state: '1' } }] }
await open({ rows: merge({ chat_messages: talked }, history('18:30'), shortToday('18:30'), fromPhone), switches: asked }, { clock: '19:40' })
got = await quiet()
// The session was trained after the phone's message, which answers it; so make the phone's one the newer.
await open({ rows: merge({ chat_messages: talked }, history('18:30'), shortToday('18:30'), { coach_moment_log: [{ ...fromPhone.coach_moment_log[0], sent_at: stamp(0, '19:38') }] }), switches: asked }, { clock: '19:40' })
got = await quiet()
check('what another phone or the server already sent, unanswered, holds this one back', got.length === 0, got.map(m => m.text))
await open({ rows: merge({ chat_messages: talked }, history('18:30'), shortToday('18:30'), { coach_notifications_sent: [{ id: 'r1', user_id: PID, sent_on: day(0), moment: `after:${day(0)}` }] }), switches: asked }, { clock: '19:40' })
got = await quiet()
check('a message the server has reserved is not sent a second time', got.length === 0, got.map(m => m.text))
await open({ rows: merge({ chat_messages: talked }, history('18:30')), switches: asked }, { clock: '19:40' })
await ev(`window.__failWrite = (t, op) => { if (t === 'coach_notifications_sent' && op === 'insert') window.__fakeDb.chat_messages.push({ id: 'seed-race', profile_id: '${PID}', role: 'assistant', content: 'from the phone', status: 'complete', action_data: { source: 'reminder', moment: 'other' }, created_at: '${stamp(0, '19:39')}' }); return false }`)
await ev(`(() => { const s = ${JSON.stringify(shortToday('18:30'))}; window.__fakeDb.exercise_set_logs.push(...s.exercise_set_logs); window.__fakeDb.workout_sessions.push(...s.workout_sessions) })()`)
await rerun()
check('one lands between the decision and the send: this one gives way', (await written()).length === 0, (await written()).map(m => m.text))
check('...and gives its reservation back', !(await table('coach_notifications_sent')).some(r => r.moment === `after:${day(0)}`), await table('coach_notifications_sent'))

console.log('\nNo signal, and a failed read\n')
await open({ rows: merge({ chat_messages: talked }, history('18:30'), shortToday('18:30')), switches: asked }, { clock: '19:40', query: 'fail-read=exercise_set_logs' })
got = await quiet()
check('the log cannot be read: silence, and nothing sent ahead', got.length === 0 && (await table('coach_moment_facts')).length === 0, got.map(m => m.text))
await open({ rows: merge({ chat_messages: talked }, history('18:30'), shortToday('18:30')), switches: asked }, { clock: '19:40', query: 'netdown=1' })
got = await quiet()
check('no signal at all: silence, and the chat still opens', got.length === 0 && (await ev(`!!document.querySelector('textarea')`)), got)
await shoot('coach-messages-9-offline')

console.log('\n8. Already said; Clear chat\n')
const said = after ? { coach_moment_log: [{ id: 'log-old', user_id: PID, moment: 'after', surface: 'chat', chat_message_id: 'gone', sent_at: stamp(-6, '19:40'), answered_at: stamp(-6, '19:41'), detail: after.marker.detail }] } : {}
await open({ rows: merge({ chat_messages: talked }, history('18:30'), shortToday('18:30'), said), switches: asked }, { clock: '19:40' })
got = await quiet()
check('the same point about the same lift, cleared from the chat, is still not made again inside a fortnight', got.every(m => !/short_set$/.test(m.marker.detail?.point ?? '')), got.map(m => m.text))

console.log('\nThe first day of somebody new, and the writer working\n')
await open({ rows: {} }, { clock: '10:00', query: 'seed=opener' })
got = await quiet()
const intro = await bubbles()
check('the first-run introduction and nothing on top of it', got.length === 0 && intro.length >= 1 && !intro.join(' ').includes('Coach line') && !/when do you usually train/i.test(intro.join(' ')), [intro, got.map(m => m.text)])
await shoot('coach-messages-new-person')
const words = `Your last ${main.name.toLowerCase()} set fell to ${low(main) - 3}. Take the full rest before it next time.`
await open({ rows: merge({ chat_messages: talked }, history('18:30'), shortToday('18:30')), switches: asked }, { clock: '19:40', writer: { text: words, by: 'coach' } })
got = await settle()
check('the coach\'s own words go when its server passes them', got[0]?.text === words && got[0].marker.detail.by === 'coach', got)

console.log('\nNo notifications: the app is the only place it can be said\n')
// Half six on a day whose session starts at half six: with a phone the heads-up went at half four, and the app says nothing.
await open({ rows: merge({ chat_messages: talked }, history('18:30')), switches: asked }, { clock: '18:20' })
got = await quiet()
check('somebody the phone reaches is not told again as they walk in', got.length === 0, got.map(m => m.text))
await open({ rows: merge({ chat_messages: talked }, history('18:30'), { push_subscriptions: [] }), switches: asked }, { clock: '18:20' })
got = await settle()
check('somebody it cannot reach gets the heads-up when they open the app to train', got.length === 1 && got[0].marker.moment === 'before' && got[0].text.length > 20, got.map(m => m.text))
await shoot('coach-messages-no-phone')

console.log('\nThe button lights with the chat shut; a birthday\n')
await open({ rows: merge(history('18:30'), shortToday('18:30')), switches: asked }, { clock: '19:40', query: 'seed=nudge' })
got = await settle()
await wait(800)
check('a message written while they are on another tab lights the chat button', got.length === 1 && (await ev(`!!document.querySelector('[data-testid="chat-attention-dot"], [data-testid="chat-unread-ring"]')`)), got.map(m => m.text))
await open({ rows: merge({ chat_messages: talked }, history('18:30')), switches: asked }, { clock: '12:00', query: 'bday=today' })
got = await settle()
check('on their birthday the first message wishes them well', got.length === 1 && got[0].marker.moment === 'birthday' && /happy birthday/i.test(got[0].text), got.map(m => m.text))

console.log(`\n${ran} checks ran, ${failures} failed.`)
ws.close(); chrome.kill(); server.close()
process.exit(failures > 0 ? 1 : 0)
