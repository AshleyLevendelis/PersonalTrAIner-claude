// ---------------------------------------------------------------------------
// HIS LIVE REPORT, 20 DEC 2026 (a Sunday rest day): "I asked for a hotel workout but it wasn't added to my exercises."
// The chat said "started, on Exercise", and the workout was there, under the whole rest-day card, ~1,350 px down an
// 844 px screen. A workout of his going on now is at the TOP of Exercise, above the day's card, once.
// Drives the real Exercise tab at 390x844: a rest day, a workout started and left open, the screen opened again.
// (The rest of this header is the template's, verify:own-workout.)
// ---------------------------------------------------------------------------
// YOUR OWN WORKOUT (his request 25 Nov 2026): "on a blank day ... you should just be able to start exercising ... add
// it ... put in the reps, put in the time ... start your own rest timer ... finish the rest time ... Likewise, you can
// log it after you've done it ... on a blank day, or even on a day that you've trained once." A SEPARATE workout, not
// sets added to the plan's ("The I also did button just adds sets to the existing workout").
//
// Drives the real Exercise tab at 390x844: a rest day today (start, search, a set, your own rest, another set, an
// Undo, cardio, a name, Finish, the day's card, the day marked trained), a second workout on the same day that never
// writes over the first's sets, the training day's "separate" wording that leaves the plan's day alone, a past day
// logged after the fact, and a workout opened and closed with nothing in it leaving no card.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'

const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => {
  const p = q.url.split('?')[0]
  const f = join(DIST, p === '/' ? '/.tour-harness/real.html' : p)
  if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return }
  r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' })
  r.end(readFileSync(f))
})
await new Promise(r => server.listen(0, r))
const port = server.address().port
const PORT = 9689
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms))
let t
for (let i = 0; i < 80; i++) {
  try { const l = await fetch(`http://127.0.0.1:${PORT}/json/list`).then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {}
  await wait(250)
}
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
const shoot = async name => {
  const s = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64'))
}
let failures = 0
let ran = 0
const check = (name, ok, detail) => {
  ran++
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 360)}` : ''}`) }
}
const until = async (expr, ms = 8000) => { for (let i = 0; i < ms / 250; i++) { const v = await ev(expr); if (v) return v; await wait(250) } return ev(expr) }
const q = s => `document.querySelector(${JSON.stringify(s)})`
const textOf = s => ev(`${q(s)}?.innerText?.replace(/\\s+/g, ' ').trim() ?? null`)
// A dispatched click at the element's centre (a bare .click() can open and shut a row in one tick).
const tap = async sel => {
  const at = await ev(`(() => { const e = ${q(sel)}; if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
  if (!at) return false
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at.x, y: at.y, button: 'left', clickCount: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: at.x, y: at.y, button: 'left', clickCount: 1 })
  return true
}
const tapText = async (scope, re) => ev(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(scope)})].find(x => ${re}.test((x.textContent || '').trim())); if (!b) return false; b.click(); return true })()`)

await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })

let loads = 0
const load = async (extra, tab = 'exercise') => {
  loads++
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&n=${loads}${extra}#/tab/${tab}` })
  await wait(4000)
}
const type = async (sel, value, nth = 0) => {
  await ev(`(() => { const e = document.querySelectorAll(${JSON.stringify(sel)})[${nth}]; if (!e) return false; e.focus(); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(e, ${JSON.stringify(value)}); e.dispatchEvent(new Event('input', { bubbles: true })); return true })()`)
  await wait(150)
}
const tapNth = async (sel, nth) => ev(`(() => { const e = document.querySelectorAll(${JSON.stringify(sel)})[${nth}]; if (!e) return false; e.click(); return true })()`)
const sets = date => ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.date === ${JSON.stringify(date)} || (r.completed_at ?? '').startsWith(${JSON.stringify(date)})).map(r => ({ n: r.exercise_name, s: r.set_number, kg: Number(r.weight_kg), r: r.reps_completed, at: r.completed_at }))`)
const cardio = date => ev(`(window.__fakeDb?.cardio_logs ?? []).filter(r => r.date === ${JSON.stringify(date)}).map(r => ({ a: r.activity_name, m: r.duration_minutes, rpe: r.intensity_rpe, km: r.distance_km }))`)
const sessionDone = date => ev(`(window.__fakeDb?.workout_sessions ?? []).some(r => r.date === ${JSON.stringify(date)} && r.is_completed)`)

console.log('\nHIS OWN WORKOUT, GOING ON NOW, ON A REST DAY\n')
await load('')
const rest = await ev('window.__restDayTarget ?? null')
check('0. the fixture has a rest day', !!rest?.date, rest)
await load(`&today=${rest?.date}`)
await until(q('[data-testid="own-start"]'))
check('1. nothing is at the top before he starts one', !(await ev(`!!document.querySelector('[data-testid="own-now"]')`)))
await tap('[data-testid="own-start"]'); await until(`!!document.querySelector('[data-testid="own-choose-empty"]')`, 3000); await tap('[data-testid="own-choose-empty"]')
await until(q('[data-testid="own-workout"]'))
const saved = await ev(`(() => { const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_own_workouts_v1:')); return k ? JSON.parse(localStorage.getItem(k)).length : 0 })()`)
check('2. a workout is started and kept on this phone', saved === 1, saved)
// He leaves it open and comes back to Exercise (the chat's "started, on Exercise" lands him here the same way).
await load(`&today=${rest?.date}`)
await until(q('[data-testid="own-now"]'))
const at = await ev(`(() => { const n = document.querySelector('[data-testid="own-now"] [data-testid="own-day-workout"]'); if (!n) return null; const r = n.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, text: n.innerText.replace(/\\s+/g, ' ').trim() } })()`)
check('3. it is on screen without scrolling, above the fold', !!at && at.top >= 0 && at.bottom <= at.vh, at)
check('4. ...says it is in progress, with Continue', /in progress/i.test(at?.text ?? '') && /Continue/.test(at?.text ?? ''), at?.text)
const order = await ev(`(() => { const now = document.querySelector('[data-testid="own-now"]'); const day = document.querySelector('[data-testid="activity-day-title"], [data-testid="week-track"]'); if (!now) return null; return { dayFound: !!day, above: !!day && !!(now.compareDocumentPosition(day) & Node.DOCUMENT_POSITION_FOLLOWING) } })()`)
check('5. ...above the rest day\'s own card', !!order?.above, order)
const listed = await ev(`document.querySelectorAll('[data-testid="own-day-workout"]').length`)
check('6. ...and listed once, not again under the day', listed === 1, listed)
await shoot('live-report-dec20-rest-top')
await tap('[data-testid="own-now"] [data-testid="own-day-workout"]')
check('7. Continue opens the workout', !!(await until(`!!document.querySelector('[data-testid="own-workout"]')`, 6000)))
await shoot('live-report-dec20-continue')
const pageErrors = await ev('window.__pageErrors?.length ?? 0')
check('8. no page errors', !pageErrors, pageErrors)
console.log(`\n${ran} checks ran, ${failures} failed`)
chrome.kill(); server.close()
process.exit(failures > 0 ? 1 : 0)
