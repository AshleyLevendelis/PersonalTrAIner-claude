// ---------------------------------------------------------------------------
// RESUMING CONTINUES FROM WHERE HE STOPPED (the lead's CSCS ruling, 11 Dec 2026), on the WHOLE app (app-boot.html), at
// 390x844. The plan began nine days ago; ?paused-days-ago= is the INPUT (when he paused). It proves, off the fake
// database the app saves to and the screens it draws:
//   A. paused five days ago, Resume on today's card: the saved plan's start moves on one whole week (same weekday,
//      same time), the pause is kept as { from, to }, the plan is running, and this week's days inside the pause still
//      read "plan paused" on Home, never "missed"
//   B. paused two days ago: Resume moves nothing (under three days), and the pause is still kept
// What it cannot see: the database step (the plan_pauses column) on a real database.
// PORT 9995, its own.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'
const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => { const p = q.url.split('?')[0]; const f = join(DIST, p); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, r)); const port = server.address().port
const PORT = 9995
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms)); let t
for (let i = 0; i < 80; i++) { try { const l = await fetch(`http://127.0.0.1:${PORT}/json/list`).then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {} await wait(250) }
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map(); const pageErrors = []
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params?.exceptionDetails?.exception?.description ?? m.params?.exceptionDetails?.text) })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
const shoot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64')) }
await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('fitplan_email_prompt_dismissed_until', '9000000000000000') } catch {}` })

let failures = 0
let ran = 0
const check = (name, ok, detail) => {
  ran += 1
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const rectOf = sel => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n) return null; n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
const tap = async sel => { const r = await rectOf(sel); if (!r) return false; await wait(150); const r2 = await rectOf(sel); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r2.x, y: r2.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); return true }
const has = sel => ev(`!!document.querySelector(${JSON.stringify(sel)})`)
const until = async (fn, ms = 15000) => { for (let i = 0; i < ms / 200; i++) { if (await fn()) return true; await wait(200) } return false }
const startOf = () => ev(`(() => { const rows = window.__fakeDb?.mesocycle_weeks ?? []; const at = rows.map(r => r.created_at).filter(Boolean).sort(); return { at: at[0] ?? null, same: new Set(at).size === 1, n: rows.length } })()`)
const profileRow = () => ev(`(() => { const p = (window.__fakeDb?.fitness_profiles ?? [])[0]; return p ? { since: p.plan_paused_since ?? null, pauses: p.plan_pauses ?? null } : null })()`)
const homeCells = () => ev(`[...document.querySelectorAll('[data-home-week] button')].map(c => ({ label: c.getAttribute('aria-label') ?? '', today: c.hasAttribute('data-today') }))`)
const dayOf = iso => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const daysApart = (a, b) => Math.round((new Date(`${dayOf(b)}T12:00:00`) - new Date(`${dayOf(a)}T12:00:00`)) / 86400000)

let loads = 0
const open = async (q, tab = 'exercise') => {
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/.tour-harness/app-boot.html?slow=0${q}&n=${++loads}#/tab/${tab}` })
  await until(() => has('nav'), 15000)
  await wait(4000)
}
// RESUME FROM PROFILE (Training, "Pause my plan"): the one function every route resumes through (App's handlePlanPause).
const resume = async () => {
  await tap('[aria-label="Profile and settings"]'); await wait(1500)
  // The menu may open on a list first: whichever item opens Profile, then the "Pause my plan" row.
  await ev(`[...document.querySelectorAll('[role="menuitem"], button')].find(b => /^\\s*Profile\\b/.test(b.textContent || ''))?.click()`); await wait(1200)
  await ev(`(() => { const b = [...document.querySelectorAll('button')].find(b => /^\\s*Pause my plan/.test(b.textContent || '')); if (b) { b.setAttribute('data-pause-row', '1'); return true } return false })()`)
  await tap('[data-pause-row]'); await wait(1200)
  await until(() => has('[data-testid="plan-resume-profile"]'), 8000)
  const tapped = await tap('[data-testid="plan-resume-profile"]')
  await until(() => has('[data-testid="plan-pause-profile"]'), 8000)
  await wait(1500)
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' }); await wait(400)
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' }); await wait(400)
  return tapped
}
const today = await (async () => { await open('&paused-days-ago=5'); return ev(`window.__harnessToday`) })()

console.log('\nA. Paused five days ago, then Resume')
const weekLabel = () => ev(`(() => { const m = [...document.querySelectorAll('button')].map(b => (b.textContent || '').match(/Week\\s+(\\d+)\\s+of\\s+\\d+/)).find(Boolean); return m ? m[1] : null })()`)
const before = await startOf()
const weekBefore = await weekLabel()
const profBefore = await profileRow()
check('A0. the fixture binds: a saved plan, paused since five days ago', !!before.at && before.n > 0 && profBefore?.since && daysApart(profBefore.since, today) === 5, { before, profBefore, today })
await ev(`location.hash = '#/tab/home'`); await wait(1500)
const pausedCells = await homeCells()
check('A0b. this week holds days before today inside the pause, and they read paused while it runs', pausedCells.filter(c => !c.today).slice(0, 2).every(c => /paused/i.test(c.label)) && pausedCells.length === 7, pausedCells)
check('A1. Resume is on Profile\'s pause sheet and tapped', await resume())
const after = await startOf()
const profAfter = await profileRow()
check('A2. the saved plan\'s start moved on one whole week, every row alike', !!after.at && after.same && daysApart(before.at, after.at) === 7, { before, after })
const b = new Date(before.at), a = new Date(after.at)
check('A3. ...on the same weekday at the same time of day', b.getDay() === a.getDay() && b.getHours() === a.getHours() && b.getMinutes() === a.getMinutes())
check('A4. the plan is running again, and the pause is kept from its first day to today', profAfter?.since === null && Array.isArray(profAfter?.pauses) && profAfter.pauses.length === 1 && profAfter.pauses[0].from === profBefore.since && profAfter.pauses[0].to === today, profAfter)
await ev(`location.hash = '#/tab/exercise'`); await wait(1500)
check('A5b. Exercise puts him back in the week he paused in: week 1, where unmoved it read week 2', weekBefore === '2' && (await weekLabel()) === '1', { weekBefore, after: await weekLabel() })
check('A5. Exercise no longer says the plan is paused', !(await has('[data-testid="plan-paused-card"]')))
await ev(`location.hash = '#/tab/home'`); await wait(2000)
const cells = await homeCells()
const pastInPause = cells.filter(c => !c.today).slice(0, 2)
check('A6. on Home, this week\'s days inside the pause still read paused, never missed', pastInPause.length === 2 && pastInPause.every(c => /paused/i.test(c.label) && !/missed/i.test(c.label)), cells)
const homeWeek = await ev(`(document.body.innerText.match(/WEEK\\s+(\\d+)\\s+OF\\s+\\d+/i) ?? [])[1] ?? null`)
check('A6b. Home\'s header says week 1 too, the same week as Exercise', homeWeek === '1', homeWeek)
await shoot('pause-resume-home')
await open('&paused-days-ago=5', 'home')
// A reload reads the saved rows afresh: the same answer (the fake database lives in the page, so this is a fresh
// fixture; the check is that a FRESH fixture still starts paused, i.e. the fixture did not leak).
check('A7. a fresh load starts paused again (the fixture is fresh each load)', (await profileRow())?.since != null)

console.log('\nB. Paused two days ago, then Resume: nothing moves')
await open('&paused-days-ago=2')
const b0 = await startOf()
const p0 = await profileRow()
check('B0. the fixture binds: paused since two days ago', p0?.since && daysApart(p0.since, today) === 2, p0)
await resume()
const b1 = await startOf()
const p1 = await profileRow()
check('B1. the saved plan\'s start is where it was', b0.at === b1.at, { b0, b1 })
check('B2. the plan is running, and the two-day pause is kept', p1?.since === null && p1?.pauses?.length === 1 && p1.pauses[0].from === p0.since, p1)

check('Z. no page errors', pageErrors.length === 0, pageErrors)
console.log(`\n${ran} checks ran.`)
ws.close(); chrome.kill(); server.close()
if (failures > 0) { console.error(`${failures} check(s) failed.`); process.exit(1) }
console.log('Resuming picks up the week he was in, and the paused days read paused.\n')
