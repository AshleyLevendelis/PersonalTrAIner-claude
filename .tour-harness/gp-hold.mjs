// ---------------------------------------------------------------------------
// WAITING FOR A GP, IN THE WHOLE APP (docs/plans/setup-health-and-training-screen.md; App.tsx, gp-hold.ts), on app-boot:
//   1. an existing user, never asked: nothing changes, Profile says "Not answered";
//   2. a symptom ticked on Profile: easy walks on every screen and in the database, trained days kept, no Undo;
//   3. "My GP says I'm fine to train" on Exercise: offered, and only a yes builds the plan;
//   4. the columns not there yet: the hold stands, he is told it did not save, and it still stands after a reload;
//   3b. "Leave it as it is" goes on offering; the clearance shows its day and an Undo that puts the hold back;
//   7. the other roads: his own saved workout, Home, the day menu, and a session already running when he ticks;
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

const PID = '00000000-0000-4000-8000-00000000b007', DAY = '2026-09-16'
const dialogText = () => ev(`(([...document.querySelectorAll('[role="dialog"], [role="alertdialog"], [role="menu"]')].pop()?.innerText) ?? '').replace(/\\s+/g, ' ')`)
const dialogTap = async re => { const ok = await ev(`(() => { document.querySelectorAll('[data-dt]').forEach(n => n.removeAttribute('data-dt')); const d = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], [role="menu"]')].pop(); const b = [...(d?.querySelectorAll('button, [role="menuitem"]') ?? [])].find(b => ${re}.test((b.textContent || '').trim())); if (b) b.setAttribute('data-dt', '1'); return !!b })()`); if (ok) await tap('[data-dt]'); return ok }
const hold = () => ev(`(() => { Object.assign(window.__fakeDb.fitness_profiles[0], { health_symptoms: ['chest_pain'], health_symptoms_on: '2026-09-15', health_symptoms_at: '2026-09-15T08:00:00.000Z', gp_cleared_on: null }); localStorage.removeItem('fitplan_boot_v1') })()`)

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
check('2g2. the signs he ticked are named above it, in the chip\'s own words', (await ev(`document.querySelector('[data-testid="gp-signs"]')?.textContent`)) === 'Chest pain or tightness')
await keep('exercise-held')
// His lifting plan put straight back in the database, as a failed rebuild or an old Undo would leave it.
await lifting()
await wait(600); await open()
check('2h. lifting put back in the database still shows as walks', !/Barbell Bench Press/.test(await text()) && (await setOf()) === 0)

console.log('3. "My GP says I\'m fine to train"')
await tap('[data-testid="gp-clear"]'); await wait(500)
check('3. the tap asks once, and nothing is noted yet', await has('[data-testid="gp-clear-ask"]') && (await row())?.gp_cleared_on == null)
await keep('clear-asks')
await tap('[data-testid="gp-clear-no"]'); await wait(400)
check('3-. "Not yet" leaves the hold as it was', await has('[data-testid="gp-clear"]') && (await row())?.gp_cleared_on == null)
await tap('[data-testid="gp-clear"]'); await wait(400); await tap('[data-testid="gp-clear-yes"]'); await wait(2500)
const offered = await dialogText()
check('3a. it OFFERS the plan', /Build you a training plan\?/.test(offered))
check('3b. the clearance is saved with its day', !!(await row())?.gp_cleared_on)
check('3c. nothing is rebuilt before he says yes', work((await plan())?.filter(w => w.w > 2)) === 0)
check('3c2. the offer names days, never a list of exercises', /Training comes back on/.test(offered) && !/Press|Squat|Row|Curl|Deadlift/i.test(offered), offered.slice(0, 400))
await keep('cleared-offer')
// LEAVE, THEN REOPEN: he is never stranded on walks.
check('3f. there is a "Leave it as it is"', await dialogTap('/^leave/i')); await wait(800); await open()
check('3g. opened again, Exercise goes on offering it', await has('[data-testid="gp-build-line"]') && !(await has('[data-testid="gp-hold"]')))
await keep('exercise-build-line')
await profile(); await healthSheet()
check('3h. Health check shows the clearance and its day', /16 Sep/.test(await ev(`document.querySelector('[data-testid="gp-cleared-on"]')?.textContent ?? ''`)), await ev(`document.querySelector('[data-testid="gp-cleared-on"]')?.textContent ?? null`))
await ev(`document.querySelector('[data-testid="gp-cleared"]')?.scrollIntoView({ block: 'center' })`); await wait(300); await keep('health-check-cleared')
await tap('[data-testid="gp-clear-undo"]'); await until(async () => (await row())?.gp_cleared_on == null, 8000); await wait(800)
check('3i. Undo puts the hold back', (await row())?.gp_cleared_on == null && JSON.stringify((await row())?.health_symptoms) === '["chest_pain"]')
await open()
check('3j. ...on Exercise too', await has('[data-testid="gp-clear"]') && !(await has('[data-testid="gp-build-line"]')))
await tap('[data-testid="gp-clear"]'); await wait(400); await tap('[data-testid="gp-clear-yes"]'); await wait(2500); await dialogTap('/^leave/i'); await wait(800)
await tap('[data-testid="gp-build"]'); await wait(1500)
check('3k. "Build me a training plan" brings the offer back', /Build you a training plan\?/.test(await dialogText()))
await ev(`(() => { const d = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].pop(); const b = [...(d?.querySelectorAll('button') ?? [])].find(b => /rebuild|build|yes/i.test(b.textContent || '')); if (b) b.setAttribute('data-yes', '1') })()`)
await tap('[data-yes]'); const back = await until(async () => work((await plan())?.filter(w => w.w > 2)) > 10, 25000)
check('3d. his yes builds the training plan', back)
check('3e. the message has gone', !(await has('[data-testid="gp-hold"]')))

console.log('4. The columns not there yet')
await fresh(); await open('#/tab/exercise', `window.__missingColumns = ['health_symptoms', 'health_symptoms_on', 'health_symptoms_at', 'gp_cleared_on', 'current_training', 'current_training_at']`)
await profile(); await healthSheet(); await tap('[data-symptom="dizzy"]'); await wait(300); await tap('[data-testid="hs-save"]')
await until(async () => work(await plan()) === 0, 20000)
check('4a. the plan is held all the same', work(await plan()) === 0, work(await plan()))
check('4b. he is told it was not saved', /couldn't be saved to your account yet/.test(await text()))
check('4c. nothing pretends to be stored', (await row())?.health_symptoms == null)
await ev(`(() => { const b = [...document.querySelectorAll('[role="dialog"] button')].find(b => /^\\s*‹?\\s*Profile\\s*$/.test(b.textContent || '')); if (b) b.setAttribute('data-pb', '1') })()`); await tap('[data-pb]'); await wait(900); await ev(`(() => { const b = [...document.querySelectorAll('button')].find(b => /^\\s*Training now/.test(b.textContent || '')); if (b) b.setAttribute('data-tn', '1') })()`); await tap('[data-tn]'); await wait(900)
await dialogTap('/^Not at the moment$/'); await wait(300); await dialogTap('/^Save/'); await wait(1500)
await wait(500); await open()
check('4d. it still holds after the app is opened again', await has('[data-testid="gp-hold"]') && (await setOf()) === 0)
await wait(1500)
check('4e. and once the columns are there it is saved', JSON.stringify((await row())?.health_symptoms) === '["dizzy"]', (await row())?.health_symptoms)

check('4f. ...with the second answer he gave while the first was only on the phone', (await row())?.current_training === 'none', (await row())?.current_training)

console.log('7. The other roads')
await fresh(); await open(); await lifting(); await wait(600); await open()
check('7a. the detector: unheld, today can be started', /Start session/.test(await text()))
await ev(`[...document.querySelectorAll('button')].find(b => /^Start session$/.test((b.textContent || '').trim()))?.click()`); await wait(1200)
const running = () => ev(`Object.entries(localStorage).filter(([k]) => /active_session/.test(k)).map(([, v]) => v).join('')`)
check('7b. ...and is running', /"(status|state)":"(active|in_progress)"|startedAt/.test(await running()), (await running()).slice(0, 200))
await profile(); await healthSheet(); await tap('[data-symptom="chest_pain"]'); await wait(300); await tap('[data-testid="hs-save"]')
await until(async () => work(await plan()) === 0, 20000); await wait(1500); await open('#/tab/dashboard')
check('7c. ticked mid-workout: no Continue on Home', !/Continue session|Finish session|Start session/.test(await text()), (await text()).slice(0, 300))
await open(); check('7d. ...and none on Exercise', !/Continue session|Finish session|Start session|Finish workout/.test(await text()))
const dayMenu = async () => { await tap('[aria-label="More options"]'); await wait(600); await tap('[data-testid="what-happened-item"]'); await wait(1000); return ev(`[...document.querySelectorAll('[data-verb]')].map(b => b.getAttribute('data-verb'))`) }
await fresh(); await open(); await lifting(); await wait(400); await open()
const free = await dayMenu()
check('7e0. the detector: unheld, the day menu offers a different kind of session', free?.includes('kind'), free)
await hold(); await wait(300); await open(); const verbs = await dayMenu()
check('7e. held, it opens on the walk and offers none', verbs?.length > 0 && !verbs.includes('kind'), verbs)
await keep('day-menu-held')

const saved7 = JSON.stringify([{ id: 'op1', name: 'Heavy legs', items: [{ kind: 'lift', key: 'a', name: 'Barbell Squats', exerciseId: 'barbell-squats', sets: 5, reps: '5', weight: '100', restSeconds: 120 }, { kind: 'cardio', key: 'b', activity: 'Hill sprints', minutes: '15' }], onDates: [DAY], updatedAt: DAY + 'T06:00:00.000Z' }])
const ownInstead = async () => { await fresh(); await open(); await lifting(); await ev(`(() => { const s = window.__fakeDb.workout_sessions; let r = s.find(x => x.date === '${DAY}'); if (!r) { r = { id: 'zz', profile_id: '${PID}', user_id: s[0]?.user_id, date: '${DAY}' }; s.push(r) } r.swapped_for_activity = 'Heavy legs' })()`); await ev(`localStorage.setItem('fitplan_own_plans_v1:${PID}', ${JSON.stringify(saved7)})`); await wait(400) }
await ownInstead(); await open('#/tab/dashboard'); await wait(800)
check('7f. the detector: unheld, Home starts his own workout', await has('[data-testid="home-start-own"]'))
await ownInstead(); await hold(); await wait(300); await open('#/tab/dashboard'); await wait(800)
check('7g. held, Home has no Start and shows the walk', !(await has('[data-testid="home-start-own"]')) && !/Start Heavy legs/.test(await text()) && /[Ww]alk/.test(await text()), (await text()).slice(0, 400))
await keep('home-held')
await open(); check('7h. nor has the day', !(await ev(`[...document.querySelectorAll('[data-testid^="own-"]')].some(n => n.tagName === 'BUTTON' && /^(Start|Continue|Log it)$/.test((n.textContent || '').trim()))`)))
await tap('[data-testid="own-start"]'); await wait(700)
if (await has('[data-testid="own-choose-plan-go"]')) await tap('[data-testid="own-choose-plan-go"]')
await wait(900)
check('7i. "Start a workout" does not open his saved lifting', (await setOf()) === 0 && !/Barbell Squats/.test(await dialogText()) && !(await ev(`Object.entries(localStorage).some(([k, v]) => /own_workouts/.test(k) && /Barbell Squats/.test(v))`)))
check('7j. ...and says why', await has('[data-testid="own-gp-hold"]') || await has('[data-testid="own-plan-stop"]'), (await text()).slice(-400))
await keep('own-workout-held')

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
