// ---------------------------------------------------------------------------
// WAITING FOR A GP, IN THE WHOLE APP (docs/plans/setup-health-and-training-screen.md; App.tsx, gp-hold.ts), on app-boot:
//   1. an existing user, never asked: nothing changes, Profile says "Not answered";
//   2. a symptom ticked on Profile: easy walks on every screen and in the database, trained days kept, no Undo;
//   3. "My GP says I'm fine to train" on Exercise: offered, and only a yes builds the plan;
//   4. the columns not there yet: the hold stands, he is told it did not save, and it still stands after a reload;
//   5. an answer that cannot be read: walks, said so, and the stored plan is not written over.
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'
const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => { const p = q.url.split('?')[0]; const f = join(DIST, p); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, r)); const port = server.address().port
const PORT = 9871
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


const FROM_WEEK = 2  // the harness plan began nine days ago; its today is a Wednesday
const plan = () => ev(`(() => (window.__fakeDb?.mesocycle_weeks ?? []).slice().sort((a, b) => a.week_number - b.week_number).map(r => ({ w: r.week_number, days: (r.days ?? []).map(d => ({ day: d.day, n: (d.exercises ?? []).length, act: d.plannedActivity?.activity ?? null, cardio: !!d.recommendedCardio })) })))()`)
const BEHIND = ['Monday', 'Tuesday']
const ahead = weeks => (weeks ?? []).flatMap(w => w.days.filter(d => w.w > FROM_WEEK || (w.w === FROM_WEEK && !BEHIND.includes(d.day))))
const work = weeks => ahead(weeks).filter(d => d.n > 0 || d.cardio || (d.act && d.act !== 'Walk')).length
const row = () => ev(`(window.__fakeDb?.fitness_profiles ?? [])[0]`)
const text = () => ev(`document.body.innerText.replace(/\\s+/g, ' ')`)
const setOf = () => ev(`[...document.querySelectorAll('[role="tabpanel"][data-state="active"] [aria-label^="Save set"], [role="tabpanel"][data-state="active"] [data-testid="set-row"]')].length`)
let loads = 0
// A lifting session put straight into the database on every day of this week, today with it.
const lifting = () => ev(`(() => { const w = window.__fakeDb.mesocycle_weeks.find(w => w.week_number === 2); w.days = ['Monday','Tuesday','Wednesday','Thursday','Friday'].map(day => ({ day, focus: 'Push', is_scheduled: true, exercises: [{ id: 'x', name: 'Barbell Bench Press', sets: 4, reps: '5', rest: '120s', substitution: '' }] })) })()`)
const open = async (hash = '#/tab/exercise', before = '', q = '&persist') => {
  const s = before ? await send('Page.addScriptToEvaluateOnNewDocument', { source: before }) : null
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/.tour-harness/app-boot.html?slow=0${q}&n=${++loads}${hash}` })
  await until(() => has('nav'), 15000); await until(async () => ((await plan()) ?? []).length > 0, 15000); await wait(2500)
  if (s) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: s.result.identifier })
}
const fresh = async () => { await send('Page.navigate', { url: `http://127.0.0.1:${port}/.tour-harness/app-boot.html?clear=${++loads}` }); await wait(600); await ev(`localStorage.clear()`); await ev(`localStorage.setItem('fitplan_email_prompt_dismissed_until', '9000000000000000')`) }
const profile = async () => {
  await tap('[aria-label="Profile and settings"]'); await wait(1200)
  await ev(`[...document.querySelectorAll('[role="menuitem"], button')].find(b => /^\\s*Profile\\b/.test(b.textContent || ''))?.click()`); await wait(1200)
}
const rowSays = label => ev(`([...document.querySelectorAll('button')].find(b => (b.textContent || '').trim().startsWith(${JSON.stringify(label)}))?.textContent ?? '').trim()`)
const healthSheet = async () => { await ev(`(() => { const b = [...document.querySelectorAll('button')].find(b => /^\\s*Health check/.test(b.textContent || '')); if (b) b.setAttribute('data-hc', '1') })()`); await tap('[data-hc]'); await until(() => has('[data-testid="profile-health-screen"]'), 6000); await wait(500) }
const OUT = new URL('../docs/design/setup-health-2026-12-25/built/', import.meta.url).pathname
const keep = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${OUT}${name}.png`, Buffer.from(s.result.data, 'base64')) }

console.log('1. Never asked')
await fresh(); await open()
const start = await plan()
check('1a. his plan is his plan: work ahead, no message', work(start) > 10 && !(await has('[data-testid="gp-hold"]')), work(start))
await profile()
check('1b. Profile says it was not answered', /Not answered/.test(await rowSays('Health check')) && /Not answered/.test(await rowSays('Training now')), [await rowSays('Health check'), await rowSays('Training now')])
await healthSheet(); await keep('profile-not-answered')
check('1c. nothing is ticked for him', (await ev(`document.querySelectorAll('[data-testid="profile-health-screen"] [aria-pressed="true"], [data-testid="profile-health-screen"] [aria-checked="true"]').length`)) === 0)

// THE DETECTOR FIRST: the harness's today is a rest day, so today is given lifting, and unheld it shows with sets to tick.
await lifting(); await wait(600); await open()
check('1d. lifting put on today shows, with sets to tick, for somebody not waiting', /Barbell Bench Press/.test(await text()) && (await setOf()) > 0, await setOf())
await fresh(); await open(); await profile(); await healthSheet()

console.log('2. Ticked on Profile')
await tap('[data-symptom="chest_pain"]'); await wait(300)
check('2a. the message is there before he saves', await has('[data-testid="gp-first-message"]'))
await tap('[data-testid="hs-save"]')
const became = await until(async () => work(await plan()) === 0, 20000)
const after = await plan()
check('2b. the saved plan is easy walks from today', became && ahead(after).some(d => d.act === 'Walk'), work(after))
check('2c. the days behind him are as they were', JSON.stringify(after?.find(w => w.w === 1)) === JSON.stringify(start?.find(w => w.w === 1)))
const saved = await row()
check('2d. saved with its day, and no clearance', JSON.stringify(saved?.health_symptoms) === '["chest_pain"]' && !!saved?.health_symptoms_on && saved?.gp_cleared_on == null, [saved?.health_symptoms, saved?.health_symptoms_on])
check('2e. no Undo is offered for it', !/\bUndo\b/.test(await text()))
await keep('profile-held')
await open()
check('2f. Exercise shows the message and the tap', await has('[data-testid="gp-hold"]') && await has('[data-testid="gp-clear"]'))
check('2g. ...and a walk, with no set to tick', /Walk/.test(await text()) && (await setOf()) === 0, await setOf())
await keep('exercise-held')
// His lifting plan put straight back in the database, as a failed rebuild or an old Undo would leave it.
await lifting()
await wait(600); await open()
check('2h. lifting put back in the database still shows as walks', !/Barbell Bench Press/.test(await text()) && (await setOf()) === 0)

console.log('3. "My GP says I\'m fine to train"')
await tap('[data-testid="gp-clear"]'); await wait(2500)
const offered = await text()
check('3a. it OFFERS the plan', /Build you a training plan\?/.test(offered))
check('3b. the clearance is saved with its day', !!(await row())?.gp_cleared_on)
check('3c. nothing is rebuilt before he says yes', work((await plan())?.filter(w => w.w > 2)) === 0)
await keep('cleared-offer')
await ev(`(() => { const d = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].pop(); const b = [...(d?.querySelectorAll('button') ?? [])].find(b => /rebuild|build|yes/i.test(b.textContent || '')); if (b) b.setAttribute('data-yes', '1') })()`)
await tap('[data-yes]'); const back = await until(async () => work((await plan())?.filter(w => w.w > 2)) > 10, 25000)
check('3d. his yes builds the training plan', back)
check('3e. the message has gone', !(await has('[data-testid="gp-hold"]')))

console.log('4. The columns not there yet')
await fresh(); await open('#/tab/exercise', `window.__missingColumns = ['health_symptoms', 'health_symptoms_on', 'gp_cleared_on', 'current_training']`)
await profile(); await healthSheet(); await tap('[data-symptom="dizzy"]'); await wait(300); await tap('[data-testid="hs-save"]')
await until(async () => work(await plan()) === 0, 20000)
check('4a. the plan is held all the same', work(await plan()) === 0, work(await plan()))
check('4b. he is told it was not saved', /couldn't be saved to your account yet/.test(await text()))
check('4c. nothing pretends to be stored', (await row())?.health_symptoms == null)
await wait(500); await open()
check('4d. it still holds after the app is opened again', await has('[data-testid="gp-hold"]') && (await setOf()) === 0)
await wait(1500)
check('4e. and once the columns are there it is saved', JSON.stringify((await row())?.health_symptoms) === '["dizzy"]', (await row())?.health_symptoms)

console.log('5. An answer that cannot be read')
await fresh(); await open()
await lifting(); const kept5 = JSON.stringify(await plan())
await ev(`window.__fakeDb.fitness_profiles[0].health_symptoms = 'chest pain'`); await wait(600); await ev(`localStorage.removeItem('fitplan_boot_v1')`); await open()
check('5a. it says so', await has('[data-testid="gp-not-known"]'))
check('5b. no hard work is shown', (await setOf()) === 0 && !(await has('[data-testid="gp-clear"]')))
check('5c. the stored plan is not written over', JSON.stringify(await plan()) === kept5)
check('6. no page errors on the way', pageErrors.length === 0, pageErrors.slice(0, 2))
console.log(`\n${ran} checks ran, ${failures} failed`)
chrome.kill(); server.close(); process.exit(failures ? 1 : 0)
