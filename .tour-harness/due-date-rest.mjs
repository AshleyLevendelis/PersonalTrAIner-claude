// ---------------------------------------------------------------------------
// HER DUE DATE ON THE WHOLE APP, AND THE END OF THE START-UP CHAIN (28 Dec 2026, the review of the paired fixes). App.tsx itself, from cold:
//   A. from the due date (today, and two days on), on a session day and on a rest day, Exercise and Home say her due date is here and
//      Exercise offers the way back; no session, no week note about training, nothing printed in the program from that date, and the days since
//      are not sessions she missed. The day before it, the session is there;
//   B. the rest is only drawn: a "never again" ban made while she rests reaches every stored week, the sessions past the date are still
//      stored, and "I've had my check" brings them back with no banned move in them;
//   C. the first session back after a month away, written on opening, keeps the notes the start-up checks write to the same weeks, and is
//      kept itself, whatever the connection (0, 100 and 300 ms an answer).
// What it cannot see: a real phone, and what the coach's model says.
// ---------------------------------------------------------------------------
import { createServer } from 'http'; import { readFileSync, existsSync, writeFileSync } from 'fs'; import { join, extname } from 'path'; import { spawn } from 'child_process'
const PORT = 9883
const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => { const f = join(DIST, q.url.split('?')[0]); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, r)); const port = server.address().port
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms)); let t
for (let i = 0; i < 80; i++) { try { const l = await fetch(`http://127.0.0.1:${PORT}/json/list`).then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {} await wait(250) }
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map(), pageErrors = []
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params?.exceptionDetails?.exception?.description) })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
const shoot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64')) }
await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.clear(); localStorage.setItem('fitplan_email_prompt_dismissed_until', '9000000000000000') } catch {}` })
let failures = 0, ran = 0
const check = (name, ok, detail) => { ran += 1; if (ok) console.log(`    ✓ ${name}`); else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 500)}` : ''}`) } }
const until = async (x, ms = 15000) => { for (let i = 0; i < ms / 200; i++) { if (await ev(x)) return true; await wait(200) } return false }
const text = async () => ((await ev(`document.body.innerText`)) ?? '').replace(/\s+/g, ' ')
let n = 0
const open = async (q, hash = '#/tab/exercise', settle = 3500) => { await send('Page.navigate', { url: `http://127.0.0.1:${port}/.tour-harness/app-boot.html?n=${++n}${q}${hash}` }); await until(`!!document.querySelector('nav') && (window.__fakeDb?.mesocycle_weeks ?? []).length > 0`); await wait(settle) }
const tap = async sel => { const at = () => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n) return null; n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`); let r = null; for (let i = 0; i < 40; i++) { const was = r; r = await at(); if (r && was && Math.abs(r.x - was.x) + Math.abs(r.y - was.y) < 1) break; await wait(200) } if (!r) return false; for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); return true }
const DUE_CARD = 'Your due date is here', BACK = "I've had my check, start again"
const TRAINING_NOTE = /more weight|add (?:a little )?weight|heavier than last week|than last week/i

console.log('\nA. From her due date, on a session day and a rest day')
for (const [day, q] of [['session day', '&session-day'], ['rest day', '&no-cardio'], ['cardio rest day', '']]) {
  for (const [when, due] of [['today', '2026-09-16'], ['two days ago', '2026-09-14']]) {
    await open(`&slow=0&persona=pregnant${q}&due=${due}`)
    const card = await ev(`(() => { const c = document.querySelector('[data-testid="plan-paused-card"]'); if (!c) return null; const r = c.getBoundingClientRect(); return { text: c.innerText.replace(/\\s+/g, ' '), button: !!c.querySelector('[data-testid="plan-resume"]'), y: r.top } })()`)
    const ex = await text()
    if (day === 'session day') await shoot(`due-date-rest-exercise-${due}`)
    check(`A. Exercise, ${day}, due ${when}: her due date is here, with the way back on screen`, !!card && card.text.includes(DUE_CARD) && card.text.includes(BACK) && card.button && card.y < 844, card ?? ex.slice(0, 300))
    check(`A. ...no session to start, no recovery card, and nothing said about this week's weights`, !/Start (?:session|workout)|Recovery day|Train anyway/i.test(ex) && !TRAINING_NOTE.test(ex), ex.match(/Start (?:session|workout)|Recovery day|Train anyway/i)?.[0] ?? ex.match(TRAINING_NOTE)?.[0])
    await ev(`location.hash = '#/tab/dashboard'`); await wait(1200)
    const home = await ev(`document.querySelector('[data-home-title]')?.innerText ?? ''`)
    if (day === 'session day') await shoot(`due-date-rest-home-${due}`)
    check(`A. ...Home says it too`, home.replace(/\s+/g, ' ').trim() === DUE_CARD && !(await ev(`!!document.querySelector('[data-home-cta]')`)), home)
  }
}
const program = async week => { await ev(`location.hash = '#/tab/exercise'`); await wait(500); await ev(`location.hash = '#/exercise/program/${week}'`); await until(`!!document.querySelector('[data-program-day]')`); await wait(900); return ev(`[...document.querySelectorAll('[data-program-day]')].map(r => r.getAttribute('data-program-day').slice(0, 3) + ': ' + r.innerText.replace(/\\s+/g, ' '))`) }
await open('&slow=0&persona=pregnant&session-day&due=2026-09-14')
const w2 = await program(2), w1 = await program(1), TRAINS = /Main lift|sets ·|exercises|cardio|\bmin\b/i
await program(2); await shoot('due-date-rest-program')
check('A. the program, two days on: nothing is printed from the date, the week before it stands, and no day since reads as missed', w2.length >= 1 && !w2.some(r => TRAINS.test(r)) && w1.filter(r => TRAINS.test(r)).length >= 3 && !/missed/i.test(w2.join(' ')), { w2, w1 })
check('A. ...and the weeks after it neither', !(await program(9)).some(r => TRAINS.test(r)) && !TRAINING_NOTE.test(await text()), await program(9))
await open('&slow=0&persona=pregnant&session-day&due=2026-09-17')
check('A. the day before it, today still has its session', /Start/i.test(await text()) && !(await text()).includes(DUE_CARD))

console.log('\nB. Drawn, never stored: a ban while she rests is in every week, and the sessions come back without it')
await open('&slow=0&persona=pregnant&session-day&due=2026-09-16')
const stored = () => ev(`(window.__fakeDb.mesocycle_weeks ?? []).slice().sort((a, b) => a.week_number - b.week_number).map(r => ({ w: r.week_number, days: (r.days ?? []).map(d => ({ day: d.day, names: (d.exercises ?? []).map(e => e.name) })), drawn: JSON.stringify(r.days ?? []).includes('drawn_rest') }))`)
const holding = (weeks, name) => weeks.filter(w => w.days.some(d => d.names.includes(name))).map(w => w.w), sessions = weeks => weeks.map(w => w.days.filter(d => d.names.length > 0).length).join()
const before = await stored()
// Week 1 is behind her and still printed: a lift of its Monday that weeks past the date hold too.
const lift = before[0].days.find(d => d.day === 'Monday').names.slice(1).find(x => holding(before, x).filter(w => w > 2).length >= 6)
await program(1)
await ev(`(() => { const r = document.querySelector('[data-program-day="Monday"]'); if (r?.getAttribute('aria-expanded') !== 'true') r?.click() })()`); await wait(900)
await shoot('due-date-rest-week1')
const menu = await tap(`[data-day-ex="${lift}"] [aria-label="Exercise options"]`); await wait(700)
await ev(`[...document.querySelectorAll('[role="menuitem"]')].find(x => /never/i.test(x.innerText))?.setAttribute('data-ban-this', '1')`); await tap('[data-ban-this]')
const asked = await until(`!!document.querySelector('[data-testid="ban-confirm-yes"]') && !/Working out/.test(document.querySelector('[data-testid="ban-exercise-sheet"]')?.innerText || '')`, 8000)
const says = await ev(`document.querySelector('[data-testid="ban-exercise-sheet"]')?.innerText.replace(/\\s+/g, ' ') ?? ''`); await shoot('due-date-rest-ban')
await tap('[data-testid="ban-confirm-yes"]'); await until(`!!document.querySelector('[data-testid="ban-receipt"]')`, 8000); await wait(1200)
const after = await stored()
check('B1. the ban is offered on a week she can still see, and counts the stored weeks', !!lift && menu && asked && /\d+/.test(says), { lift, menu, asked, says })
check('B2. it is out of every stored week from today, the ones drawn as rest too', holding(before, lift).some(w => w > 2) && holding(after, lift).every(w => w <= 2 && w === 1 || (w === 2 && after[1].days.some(d => ['Monday', 'Tuesday'].includes(d.day) && d.names.includes(lift)))), { before: holding(before, lift), after: holding(after, lift) })
check('B3. and every session past the date is still stored: nothing drawn was saved', sessions(after) === sessions(before) && !after.some(w => w.drawn), { before: sessions(before), after: sessions(after) })
await tap('[data-testid="ban-done"]'); await wait(500)
check('B4. ...while the program still prints nothing from the date', !(await program(5)).some(r => TRAINS.test(r)), await program(5))
// She moves the date a long way on (it was wrong): the same weeks, as they now stand.
await ev(`location.hash = '#/tab/exercise'`); await wait(800)
await tap('[aria-label="Profile and settings"]'); await wait(1200)
await ev(`[...document.querySelectorAll('[role="menuitem"], button')].find(b => /^\\s*Profile\\b/.test(b.textContent || ''))?.click()`); await wait(1000)
await ev(`[...document.querySelectorAll('button')].find(b => /^\\s*Injuries & health/.test(b.textContent || ''))?.click()`); await until(`!!document.querySelector('[data-testid="profile-due-date"] input')`, 6000)
await ev(`(() => { const i = document.querySelector('[data-testid="profile-due-date"] input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '2027-02-20'); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })) })()`)
await until(`['done','failed'].includes(document.querySelector('[data-testid="due-date-rebuild"]')?.getAttribute('data-state'))`, 25000); await wait(800)
const moved = await stored(), back = await program(9)
check('B5. the date moved on: the sessions are back on screen and in the plan, and the banned lift is in none of them', back.filter(r => TRAINS.test(r)).length >= 3 && holding(moved, lift).every(w => w <= 2) && !back.join(' ').includes(lift) && !moved.some(w => w.drawn), { back, holding: holding(moved, lift) })

console.log('\nC. The first session back after a month, at three connection speeds')
for (const slow of [0, 100, 300]) {
  await open(`&slow=${slow}&block-half&session-day&plan-days-ago=30`, '#/tab/exercise', 1500)
  const read = () => ev(`(() => { const w = window.__fakeDb.mesocycle_weeks.filter(r => r.week_number >= 5 && r.week_number <= 8).sort((a, b) => a.week_number - b.week_number); const d = w[0].days.find(d => d.lightened_from); return { notes: w.map(r => /consisten|held|missed/i.test(r.coach_note || '')), day: d ? d.exercises.map(e => [e.name, e.sets, e.eased_back === true]) : null, full: d ? d.lightened_from.planned.exercises.map(e => e.sets) : null, all: window.__fakeDb.mesocycle_weeks.length } })()`)
  let got = null; for (let i = 0; i < 60; i++) { got = await read(); if (got?.day) break; await wait(500) }
  await wait(3000); got = await read()
  check(`C. ${slow} ms: the smaller session is in the stored week, with the full one kept behind it`, !!got.day && got.day.some(e => e[2]) && got.day.reduce((s, e) => s + e[1], 0) < got.full.reduce((s, x) => s + x, 0), got)
  check(`C. ${slow} ms: and the start-up checks' notes are still on every week they wrote them to`, got.notes.every(Boolean) && got.all === 16, got.notes)
}
check('Z. no page errors', pageErrors.length === 0, pageErrors.slice(0, 3))
console.log(`\n${ran} checks ran.`)
ws.close(); chrome.kill(); server.close()
if (failures > 0) { console.error(`${failures} check(s) failed.`); process.exit(1) }
console.log('Her due date is said, drawn and never stored, and the first session back is the last thing an open writes.\n')
