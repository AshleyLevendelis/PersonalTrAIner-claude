// ---------------------------------------------------------------------------
// HER DUE DATE REBUILDS THE PLAN AT ONCE (his ruling 11 Dec 2026, "Rebuild automatically"), on the WHOLE app
// (app-boot.html), at 390x844. She is pregnant (?persona=pregnant) with a due date far off (?due=, an INPUT), so her
// plan holds split-stance and face-down work. On Profile she moves the due date to one that puts her past 28 weeks:
//   A. no question: the line says the plan follows her weeks, over Profile's sheet; the saved plan from this week holds
//      no move her weeks rule out
//   B. Undo: the line says "Undone, except the moves your pregnancy weeks rule out"; the saved plan still holds none of
//      those moves, and the days that held none are as they were before the change
//   C. a rebuild that cannot save: the line says so with Try again (never silent); Try again rebuilds
// What it cannot see: the chat's half (held by test:due-date-rebuild), a real database.
// PORT 9900, its own.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'
const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => { const p = q.url.split('?')[0]; const f = join(DIST, p); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, r)); const port = server.address().port
const PORT = 9900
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

// Moves her late weeks rule out (pregnancy-rules.ts PREGNANCY_LATE_EXCLUDED, the split-stance and face-down ones).
const LATE = ['Bulgarian Split Squats', 'Walking Lunges', 'Dumbbell Lateral Lunge', 'Lateral Lunge (Bodyweight)', 'Dumbbell Reverse Lunge', 'Barbell Reverse Lunge', 'Split Squat (Bodyweight)', 'Smith Machine Split Squat', 'Single-Leg Dumbbell RDL', 'Single-Leg RDL (Bodyweight)', 'Step-Down (Eccentric)', 'Step-Ups', 'Pistol Squat Progression', 'Plank', 'Plank Shoulder Taps', 'Copenhagen Plank', 'Mountain Climbers', 'Push-Ups', 'Decline Push-Ups', 'Archer Push-Ups', 'Deficit Push-Ups', 'Wide Push-Ups', 'Close-Grip Push-Ups', 'Knee Push-Ups', 'Renegade Row', 'Bear Crawl', 'Pike Push-Ups', 'Reverse Nordic Curl', 'Cossack Squat (Bodyweight)', 'Single-Leg Dumbbell Calf Raise', 'Single-Leg Calf Raise (Bodyweight)', 'Single-Leg Calf Raise Hold', 'Landmine Rotation', 'Rotary Torso Machine']
const FROM_WEEK = 2  // the harness plan began nine days ago
const plan = () => ev(`(() => (window.__fakeDb?.mesocycle_weeks ?? []).slice().sort((a, b) => a.week_number - b.week_number).map(r => ({ w: r.week_number, days: (r.days ?? []).map(d => ({ day: d.day, names: (d.exercises ?? []).map(e => e.name), j: JSON.stringify(d) })) })))()`)
// FROM TODAY: the harness's today is a Wednesday in week 2; Monday and Tuesday of week 2 are behind her, kept as they were.
const BEHIND = ['Monday', 'Tuesday']
const ahead = (w, day) => w.w > FROM_WEEK || (w.w === FROM_WEEK && !BEHIND.includes(day))
const lateAhead = weeks => (weeks ?? []).filter(w => w.w >= FROM_WEEK).flatMap(w => w.days.filter(d => ahead(w, d.day)).flatMap(d => d.names.filter(n => LATE.includes(n)).map(n => `${w.w} ${d.day} ${n}`)))
const notice = () => ev(`(() => { const n = document.querySelector('[data-testid="due-date-rebuild"]'); if (!n) return null; const r = n.getBoundingClientRect(); return { state: n.getAttribute('data-state'), text: n.innerText.replace(/\\s+/g, ' ').trim(), inView: r.top >= 0 && r.bottom <= 844 } })()`)
const savedDue = () => ev(`(window.__fakeDb?.fitness_profiles ?? [])[0]?.due_date ?? null`)

let loads = 0
const open = async q => {
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/.tour-harness/app-boot.html?slow=0${q}&n=${++loads}#/tab/exercise` })
  await until(() => has('nav'), 15000)
  await until(async () => ((await plan()) ?? []).length > 0, 15000)
  await wait(2500)
}
// Profile, Injuries & health, the due date: typed the way the date box takes it.
const setDueOnProfile = async date => {
  await tap('[aria-label="Profile and settings"]'); await wait(1500)
  await ev(`[...document.querySelectorAll('[role="menuitem"], button')].find(b => /^\\s*Profile\\b/.test(b.textContent || ''))?.click()`); await wait(1200)
  await ev(`(() => { const b = [...document.querySelectorAll('button')].find(b => /^\\s*Injuries & health/.test(b.textContent || '')); if (b) b.setAttribute('data-health-row', '1') })()`)
  await tap('[data-health-row]'); await wait(1200)
  const found = await until(() => has('[data-testid="profile-due-date"] input'), 6000)
  await ev(`(() => { const i = document.querySelector('[data-testid="profile-due-date"] input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, ${JSON.stringify(date)}); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })) })()`)
  return found
}

console.log('\nA. She moves her due date so she is past 28 weeks: the plan follows at once')
await open('&persona=pregnant&due=2027-05-30')
const before = await plan()
check('A0. the fixture binds: her plan ahead (an early pregnancy) holds moves late weeks rule out', lateAhead(before).length > 0, lateAhead(before).length)
check('A1. Profile\'s due date box is there and takes the new date', await setDueOnProfile('2026-12-01'))
await until(async () => (await notice())?.state === 'done' || (await notice())?.state === 'failed', 20000)
const done = await notice()
check('A2. no question: the line says the plan now follows her weeks, on screen over Profile', done?.state === 'done' && /Your due date changed, so your plan now follows your weeks/.test(done.text) && done.inView, done)
check('A3. the date is saved', (await savedDue()) === '2026-12-01')
const after = await plan()
check('A4. the saved plan from this week holds no move her weeks rule out', lateAhead(after).length === 0, lateAhead(after).slice(0, 6))
check('A5. no "rebuild your plan?" dialog was raised (it is automatic)', !(await ev(`[...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].some(d => /Rebuild your plan/.test(d.innerText || ''))`)))
await shoot('due-date-rebuild-done')

console.log('\nB. Undo: everything back, except what her weeks rule out')
check('B0. Undo is on the line', await tap('[data-testid="due-date-undo"]'))
await until(async () => (await notice())?.state === 'undone' || (await notice())?.state === 'late', 10000)
const undone = await notice()
check('B1. the line says so, in his words', undone?.state === 'undone' && /Undone, except the moves your pregnancy weeks rule out/.test(undone.text), undone)
const back = await plan()
check('B2. still no move her weeks rule out', lateAhead(back).length === 0, lateAhead(back).slice(0, 6))
const sameAsBefore = back.filter(w => w.w >= FROM_WEEK).flatMap(w => w.days.filter(d => ahead(w, d.day)).filter(d => { const was = before.find(x => x.w === w.w)?.days.find(x => x.day === d.day); return was && !was.names.some(n => LATE.includes(n)) }).map(d => d.j === before.find(x => x.w === w.w).days.find(x => x.day === d.day).j))
check('B3. every day ahead that held no such move is exactly as before the change', sameAsBefore.length > 0 && sameAsBefore.every(Boolean), { days: sameAsBefore.length, differ: sameAsBefore.filter(x => !x).length })
await shoot('due-date-rebuild-undone')

console.log('\nC. A rebuild that cannot save says so, and Try again works')
await open('&persona=pregnant&due=2027-05-30')
await ev(`window.__failWrite = (t) => t === 'mesocycle_weeks'`)
await setDueOnProfile('2026-12-01')
await until(async () => ['failed', 'done'].includes((await notice())?.state), 20000)
const failed = await notice()
check('C1. the line says the plan could not be updated, with Try again', failed?.state === 'failed' && /couldn't be updated/.test(failed.text) && await has('[data-testid="due-date-retry"]'), failed)
check('C2. the date itself is saved', (await savedDue()) === '2026-12-01')
await ev(`window.__failWrite = undefined`)
await tap('[data-testid="due-date-retry"]')
await until(async () => (await notice())?.state === 'done', 20000)
check('C3. Try again rebuilds, and the plan holds no move her weeks rule out', (await notice())?.state === 'done' && lateAhead(await plan()).length === 0)

console.log('\nD. A due date out of the reader\'s range is refused, said, and never kept (the lead\'s #13)')
for (const [label, bad] of [['more than 42 weeks ahead', '2028-06-01'], ['in the past', '2026-01-05']]) {
  await open('&persona=pregnant&due=2027-05-30')
  const was = JSON.stringify(await plan())
  await setDueOnProfile(bad)
  await until(async () => /can't be used/.test((await ev(`document.querySelector('[data-testid="write-error"]')?.innerText ?? ''`)) ?? ''), 8000)
  await wait(2500)
  const err = await ev(`document.querySelector('[data-testid="write-error"]')?.innerText ?? ''`)
  check(`D1. ${label}: the app says it can't be used`, /That due date can't be used: it needs to be after today and within 42 weeks/.test(err ?? ''), err)
  check(`D2. ${label}: the saved due date is still the old one`, (await savedDue()) === '2027-05-30', await savedDue())
  check(`D3. ${label}: no rebuild ran, the plan is as it was`, !['done', 'working'].includes((await notice())?.state) && JSON.stringify(await plan()) === was, (await notice())?.state)
}

check('Z. no page errors', pageErrors.length === 0, pageErrors)
console.log(`\n${ran} checks ran.`)
ws.close(); chrome.kill(); server.close()
if (failures > 0) { console.error(`${failures} check(s) failed.`); process.exit(1) }
console.log('Her due date rebuilds the plan at once, Undo keeps her weeks\' rules, and a failure is said.\n')
