// ---------------------------------------------------------------------------
// verify:round-end-early — END AND LOG A ROUND BEFORE ITS LAST ROUND (his report 11 Dec 2026).
//
// "There's no way to end and log a workout on a round timer if all rounds haven't been completed." Drives the real
// Exercise, Tools and Home tabs at 390x844 on the harness plan's planned interval session (?rounds=1), changed for
// today to 5 rounds (the card's own steppers): Start, round 1 with nothing done (no End and log), then the rest after
// round 4 of 5 (time moved on in the timer's own record, which is all a round's progress is), Pause, End and log, the
// one effort tap, the log line, and the day read back as "4 of 5 rounds" on the hero, the strip, the week view and
// Home. Then the full-screen field offers it too, and Reset still throws a round away.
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
const PORT = 9671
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
let kind = '1'
const load = async (extra, tab) => {
  loads++
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&rounds=${kind}&n=${loads}${extra}#/tab/${tab}` })
  await wait(4000)
}
// TIME PASSES, in the one place the round reads it: the anchor in the timer's own record moves back.
const ageRound = minutes => ev(`(() => {
  const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_timers_v1:'))
  if (!k) return null
  const r = JSON.parse(localStorage.getItem(k))
  if (!r.startedAtIso) return null
  r.startedAtIso = new Date(new Date(r.startedAtIso).getTime() - ${minutes} * 60000).toISOString()
  localStorage.setItem(k, JSON.stringify(r))
  return r.roundConfig ?? r.countdownMs ?? null
})()`)
const timerRecord = () => ev(`(() => { const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_timers_v1:')); return k ? JSON.parse(localStorage.getItem(k)) : null })()`)
const clearTimer = () => ev(`Object.keys(localStorage).filter(k => k.startsWith('fitplan_timers_v1:')).forEach(k => localStorage.removeItem(k))`)
const logs = () => ev(`(window.__fakeDb?.cardio_logs ?? []).map(r => ({ a: r.activity_name, m: r.duration_minutes, rpe: r.intensity_rpe, notes: r.notes, date: r.date }))`)


const roundBtns = () => ev(`[...document.querySelectorAll('[data-round-card] button, [data-round-end-early]')].map(b => ({ t: (b.getAttribute('aria-label') || b.textContent || '').trim(), h: Math.round(b.getBoundingClientRect().height), w: Math.round(b.getBoundingClientRect().width), end: b.hasAttribute('data-round-end-early') })).filter(b => b.h > 0)`)
const endBtn = () => ev(`(() => { const b = [...document.querySelectorAll('[data-round-end-early]')].find(x => x.getBoundingClientRect().height > 0); if (!b) return null; const r = b.getBoundingClientRect(); return { t: b.textContent.trim(), h: Math.round(r.height), w: Math.round(r.width), right: Math.round(r.right) } })()`)

console.log('\nEND AND LOG A ROUND BEFORE ITS LAST ROUND\n')
await load('', 'exercise')
const target = await ev('window.__roundsTarget ?? null')
check('0. the fixture has a day carrying a planned interval session', !!target?.date, target)
await clearTimer()

console.log('\n  A. Five rounds today, started from the day\'s card')
await load(`&today=${target?.date}`, 'exercise')
await until(q('[data-testid="planned-adjust-open"]'))
await tap('[data-testid="planned-adjust-open"]')
await until(q('[data-testid="planned-adjust-rounds-plus"]'), 3000)
await tap('[data-testid="planned-adjust-rounds-plus"]')
await wait(400)
check('A1. the card is changed for today to 5 rounds', (await textOf('[data-testid="planned-adjust-rounds-value"]')) === '5', await textOf('[data-testid="planned-adjust-rounds-value"]'))
await tapText('[data-testid="planned-adjust"] button', '/^Done$/')
await wait(300)
check('A2. Start is tapped', await tap('[data-testid="planned-rounds-start"]'))
await wait(1200)
const rec = await timerRecord()
check('A3. the round runs 5 × 180s, 60s rest, as this session', rec?.roundConfig?.rounds === 5 && rec?.roundConfig?.workSeconds === 180 && rec?.roundConfig?.planned?.activity === 'Assault Bike Rounds', rec?.roundConfig)

console.log('\n  B. Nothing done yet: no End and log')
await ageRound(1)
await load(`&today=${target?.date}`, 'tools')
await until(q('[data-round-card]'))
const pauseB = await tapText('[data-round-card] button', '/^Pause$/')
await wait(500)
check('B1. paused 50 s into round 1 (under half of it): Resume and Reset only', pauseB && (await endBtn()) === null && /Resume/.test((await textOf('[data-round-card]')) ?? ''), await roundBtns())
await shoot('round-end-early-none')
await tapText('[data-round-card] button', '/^Resume$/')
await wait(500)

console.log('\n  C. In the rest after round 4 of 5')
// 1 minute already run; 14 more, plus the seconds the driver itself takes, the countdown taken off: about 15:15, the rest
// after round 4 (15:00 to 16:00).
check('C0. fourteen minutes pass', !!(await ageRound(14)))
await load(`&today=${target?.date}`, 'tools')
await until(q('[data-round-card]'))
const eyebrow = await textOf('[data-round-card]')
check('C1. the card is in the rest after round 4 of 5', /Round 4 of 5/i.test(eyebrow ?? '') && /rest/i.test(eyebrow ?? ''), eyebrow)
const runningEnd = await endBtn()
check('C2. End and log is offered while it runs too', runningEnd?.t === 'End and log', runningEnd)
await tapText('[data-round-card] button', '/^Pause$/')
await wait(600)
const pausedEnd = await endBtn()
check('C3. paused: End and log beside Resume and Reset', pausedEnd?.t === 'End and log' && /Resume/.test((await textOf('[data-round-card]')) ?? '') && /Reset/.test((await textOf('[data-round-card]')) ?? ''), await roundBtns())
check('C4. ...a 44px target', (pausedEnd?.h ?? 0) >= 44 && (pausedEnd?.w ?? 0) >= 44, pausedEnd)
const fits = await ev(`(() => { const c = document.querySelector('[data-round-card]').getBoundingClientRect(); return [...document.querySelectorAll('[data-round-card] button')].every(b => { const r = b.getBoundingClientRect(); return r.height === 0 || (r.left >= c.left - 1 && r.right <= c.right + 1) }) && document.documentElement.scrollWidth <= 390 })()`)
check('C5. ...every button inside the card, no sideways scroll', fits === true, await roundBtns())
const banked = (await timerRecord())?.accumulatedMs
await shoot('round-end-early-paused')

console.log('\n  D. End and log: one effort tap logs what was done')
check('D1. End and log is tapped', await tap('[data-round-end-early]'))
await wait(800)
const sheet = await textOf('[data-testid="planned-round-log"]')
check('D2. the sheet names the session and what was done, and asks how hard', /Assault Bike Rounds · 4 of 5 rounds/.test(sheet ?? '') && /How hard was it\?/.test(sheet ?? ''), sheet)
check('D3. nothing logged before the tap', (await logs()).length === 0, await logs())
check('D4. the round stays paused, the time it ran unchanged', (await timerRecord())?.running === false && (await timerRecord())?.accumulatedMs === banked, await timerRecord())
const titleClear = await ev(`(() => { const d = document.querySelector('[data-testid="planned-round-log"]'); const h = d?.querySelector('h2'); const rg = document.createRange(); if (h) rg.selectNodeContents(h); const t = h ? rg.getBoundingClientRect() : null; const x = [...(d?.querySelectorAll('button') ?? [])].find(b => /close/i.test(b.textContent + (b.getAttribute('aria-label') ?? '')))?.getBoundingClientRect(); return t && x ? (t.right <= x.left || t.top >= x.bottom || t.bottom <= x.top) : null })()`)
check('D2b. ...its title clear of the close button', titleClear === true, titleClear)
await shoot('round-end-early-sheet')
await tap('[data-testid="planned-round-log"] [data-effort="hard"]')
await wait(1500)
const after = await logs()
check('D5. logged as the session: 4 of 5 rounds in the note, the 15 minutes actually run, Hard, on its date',
  after.length === 1 && after[0].a === 'Assault Bike Rounds' && after[0].notes === '4 of 5 rounds · 5 × 3 min, 1 min rest' && after[0].m === 15 && after[0].rpe >= 7 && after[0].date === target?.date, after)
check('D6. Tools says so', /Logged · Assault Bike Rounds · 4 of 5 rounds/.test(await ev('document.body.innerText')))
check('D7. the round is released once it is written', (await timerRecord())?.roundConfig == null, (await timerRecord())?.roundConfig)
await shoot('round-end-early-logged-tools')

console.log('\n  E. The day reads "4 of 5 rounds" on every screen that shows it')
// IN THE APP, NOT A RELOAD: the harness's database lives in the page, and a reload would forget the log.
await ev(`location.hash = '#/tab/exercise'`)
await until(`${q('[data-testid="planned-hero-status"]')}?.textContent?.startsWith('Done')`, 6000)
const status = await textOf('[data-testid="planned-hero-status"]')
check('E1. the day\'s card: "Done · 4 of 5 rounds"', status === 'Done · 4 of 5 rounds', status)
const segs = await ev(`[...document.querySelectorAll('[data-testid="planned-activity"] [data-set-bar] [data-seg]')].map(n => n.dataset.segDone)`)
check('E2. ...the round bar filled to 4 of 5', JSON.stringify(segs) === JSON.stringify(['yes', 'yes', 'yes', 'yes', 'no']), segs)
const strip = await ev(`${q(`[data-strip-date="${target?.date}"]`)}?.getAttribute('aria-label') ?? null`)
check('E3. the strip: "done, 4 of 5 rounds"', /done, 4 of 5 rounds/.test(strip ?? ''), strip)
await shoot('round-end-early-day')
await tap('[data-testid="week-pill"]')
await until(q('[data-testid="exercise-week"]'), 4000)
const weekLine = await ev(`${q(`[data-week-day="${target?.date}"] [data-week-day-line]`)}?.textContent?.trim() ?? null`)
check('E4. the week view: "Assault Bike Rounds · 4 of 5 rounds"', weekLine === 'Assault Bike Rounds · 4 of 5 rounds', weekLine)
await shoot('round-end-early-week')
await tap('[data-testid="week-pill"]')
await wait(500)
await ev(`location.hash = '#/tab/dashboard'`)
// Home says today is done in one of two places: the session card's own Done (no session after it this week), or the
// "✓ Today" line under tomorrow's session. Either carries the count.
const home = await until(`(${q('[data-testid="home-session-done"]')} ?? ${q('[data-home-done-stats]')})?.textContent?.replace(/\\s+/g, ' ').trim() ?? null`, 6000)
check('E5. Home says today is done with "4 of 5 rounds" (never "0/0 sets")', /4 of 5 rounds/.test(home ?? '') && !/0\/0 sets/.test(home ?? ''), home)
const homeStrip = await ev(`[...document.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label')).find(l => /done, 4 of 5 rounds/.test(l)) ?? null`)
check('E6. Home\'s strip says it too', !!homeStrip, homeStrip)
await shoot('round-end-early-home')

console.log('\n  F. Full screen offers it too; Reset still throws a round away')
await clearTimer()
await ev(`Object.keys(localStorage).filter(k => k.startsWith('planned-today-change:')).forEach(k => localStorage.removeItem(k))`)
await ev(`window.__fakeDb && (window.__fakeDb.cardio_logs = [])`)
await load(`&today=${target?.date}`, 'exercise')
await until(q('[data-testid="planned-rounds-start"]'))
await tap('[data-testid="planned-rounds-start"]')
await wait(1500)
await ageRound(7.6)
await load(`&today=${target?.date}`, 'tools')
await until(q('[data-round-card-fullscreen]'))
await tap('[data-round-card-fullscreen]')
await wait(800)
// TAPPED WHILE IT RUNS, never paused first: End and log stops the round itself.
const fieldEnd = await endBtn()
check('F1. the full-screen field, running with 2 of 4 rounds done: End and log, 56px tall', fieldEnd?.t === 'End and log' && fieldEnd.h >= 56, fieldEnd)
const fieldFits = await ev(`[...document.querySelectorAll('button')].filter(b => b.getBoundingClientRect().height >= 56).every(b => b.getBoundingClientRect().right <= 390 && b.getBoundingClientRect().left >= 0)`)
check('F2. ...its buttons all on the screen', fieldFits === true)
await shoot('round-end-early-field')
check('F2b. End and log tapped mid-round', await tap('[data-round-end-early]'))
await wait(800)
const stopped = await timerRecord()
check('F2c. ...the round stops where it was, and the log sheet opens', stopped?.running === false && (stopped?.accumulatedMs ?? 0) > 0 && !!(await ev(`!!${q('[data-testid="planned-round-log"]')}`)), { running: stopped?.running, sheet: await ev(`!!${q('[data-testid="planned-round-log"]')}`) })
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
await wait(600)
await ev(`document.querySelector('[data-round-field-reset]')?.click()`)
await wait(800)
check('F3. Reset throws it away: nothing logged, no round left', (await logs()).length === 0 && (await timerRecord())?.roundConfig == null, { logs: await logs(), rec: (await timerRecord())?.roundConfig })

console.log(`\n${ran} checks ran, ${failures} failed`)
ws.close(); chrome.kill(); server.close()
process.exit(failures > 0 ? 1 : 0)
