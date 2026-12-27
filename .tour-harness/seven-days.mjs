// ---------------------------------------------------------------------------
// SEVEN CHOSEN DAYS ARE SIX AND A REST DAY (25 Dec 2026, docs/plans/plans-to-nine.md wave 1; exercise-plan.ts
// restDayForSeven). The harness profile chooses all seven (?seven=1) and the GENERATOR builds the week; this drives the
// real Exercise tab at 390x844: the line that says so is on screen, names the day that rests, and that day rests.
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
const PORT = 9741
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

await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
let loads = 0
const load = async extra => {
  loads++
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&n=${loads}${extra}#/tab/exercise` })
  await until(q('[data-strip-day]'))
  await wait(2500)
}
const LINE = '[data-testid="seventh-day-rests"]'

console.log('\nSEVEN CHOSEN DAYS: SIX SESSIONS AND A REST DAY\n')
await load('&seven=1')
const said = await textOf(LINE)
check('1. the line says six and names Sunday, with the reason', /trains six and rests Sunday/.test(said ?? '') && /other six do their work/.test(said ?? ''), said)
check('2. it carries no dash of the long kind and no figure of the app\'s insides', !!said && !/[\u2014\u2013]/.test(said), said)
const where = await ev(`(() => { const e = ${q(LINE)}; if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: innerWidth, h: innerHeight } })()`)
check('3. all of it fits on the phone', !!where && where.l >= 0 && where.r <= where.w && where.t >= 0 && where.b <= where.h, where)
await shoot('seven-days')
const week = await ev('window.__planWeek ?? null')
check('4. the generated week trains six days and leaves Sunday', Array.isArray(week) && week.length === 6 && !week.includes('Sunday'), week)
// What the strip DRAWS for a day: its mark, and whether the page put a strip up at all (an absent strip proves nothing).
const cell = day => ev(`(() => { const all = document.querySelectorAll('[data-strip-day]'); const e = document.querySelector('[data-strip-day="${day}"]'); return { days: all.length, dot: e?.getAttribute('data-dot') ?? null, says: e?.getAttribute('aria-label') ?? null } })()`)
const sunday = await cell('Sunday')
check('5. the strip draws Sunday as a rest day', sunday?.days === 7 && sunday.dot === 'none' && /rest/i.test(sunday.says ?? ''), sunday)
const saturday = await cell('Saturday')
check('6. and Saturday as a session, so the mark is not on every day', !!saturday?.dot && saturday.dot !== 'none', saturday)
// A plan built BEFORE the rule still trains the Sunday until it is rebuilt: the line would be untrue there.
await load('&seven=1&sunday=1')
const oldSunday = await cell('Sunday')
check('7. a plan that still trains Sunday draws it as a session', oldSunday?.days === 7 && !!oldSunday.dot && oldSunday.dot !== 'none', oldSunday)
check('8. and says nothing about resting it', oldSunday?.days === 7 && (await textOf(LINE)) === null, await textOf(LINE))
// Monday to Saturday chosen: the same six sessions and the same resting Sunday, so a line said to everyone would show.
await load('&seven=six')
const six = await cell('Sunday')
const sixWeek = await ev('window.__planWeek ?? null')
check('9. someone who chose six days, Sunday off, is told nothing', six?.days === 7 && six.dot === 'none' && sixWeek?.length === 6 && (await textOf(LINE)) === null, { six, sixWeek, line: await textOf(LINE) })

// He chose seven and said no to the rebuild: the plan still trains four, so "trains six and rests Sunday" would be untrue.
await load('&seven=1&kept=4')
const kept = await cell('Sunday')
const keptWeek = await ev('window.__planWeek ?? null')
check('10. a four-day plan he kept is told nothing about six', kept?.days === 7 && keptWeek?.length === 4 && (await textOf(LINE)) === null, { kept, keptWeek, line: await textOf(LINE) })

console.log(`\n${ran} checks ran, ${failures} failed`)
chrome.kill(); server.close()
process.exit(failures > 0 ? 1 : 0)
