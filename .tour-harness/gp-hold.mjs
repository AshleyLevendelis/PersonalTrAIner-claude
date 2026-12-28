// ---------------------------------------------------------------------------
// WAITING FOR A GP, IN THE WHOLE APP (docs/plans/setup-health-and-training-screen.md; App.tsx, gp-hold.ts), on app-boot:
//   1. an existing user, never asked: nothing changes, Profile says "Not answered";
//   2. a symptom ticked on Profile: easy walks on every screen and in the database, trained days kept, no Undo;
//   3. "My GP says I'm fine to train" on Exercise: offered, and only a yes builds the plan;
//   4. the columns not there yet: the hold stands, he is told it did not save, and it still stands after a reload;
//   3b. "Leave it as it is" goes on offering; the clearance shows its day and an Undo that puts the hold back;
//   7. the other roads: his own saved workout, Home, the day menu, and a session already running when he ticks;
//   8. a missed session moved onto today; 9. another phone ticks while a session runs here; 10. the walking plan's save fails,
//      and walks last until his yes whatever is stored; 11. the tour; 12. a round the coach gave him, stopped;
//   13. ticked and closed with no signal; 14. a card and a shortcut from before the tick, and a pause resumed;
//   15. another phone's answer, read as the app opens from the copy kept here; 16. a sign that comes back; 17. freed on another
//      phone; 18. his yes refused; 19. a failed read asked again by itself; 20. somebody never asked;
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
check('2g1. the GP message comes before the week\'s own note', await ev(`(() => { const m = document.querySelector('[data-testid="gp-hold"]'), n = document.querySelector('[data-testid="week-note-line"], [data-testid="week-notes"]'); return !!m && !!n && !!(m.compareDocumentPosition(n) & 4) })()`))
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
await fresh(); await open('#/tab/exercise', `window.__missingColumns = ['health_symptoms', 'health_symptoms_on', 'health_symptoms_at', 'gp_cleared_on', 'gp_walks_since', 'current_training', 'current_training_at']`)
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
await ev(`(() => { const p = window.__fakeDb.fitness_profiles[0]; p.training_days = p.training_days.map(d => ({ ...d, available: d.available || d.day === 'Wednesday' })); localStorage.removeItem('fitplan_boot_v1') })()`); await wait(300); await open()
const free = await dayMenu()
check('7e0. the detector: unheld, the day menu offers a different kind of session', free?.includes('kind'), free)
await hold(); await wait(300); await open(); const verbs = await dayMenu()
const menuSays = await dialogText()
check('7e. held, it opens on the walk and offers nothing to shorten, ease, rebuild or change', Array.isArray(verbs) && verbs.length > 0 && !verbs.some(v => ['kind', 'shorten', 'lighter', 'rebuild'].includes(v)) && !/Tick the sets/.test(menuSays), [verbs, menuSays])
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
check('7j. ...greyed, with the reason once in the chooser', (await ev(`document.querySelectorAll('[data-testid="own-gp-hold"]').length`)) === 1 && (await ev(`document.querySelector('[data-testid="own-choose-plan-go"]')?.disabled && document.querySelector('[data-testid="own-choose-empty"]')?.disabled`)) === true && !(await has('[data-testid="own-plan-stop"]')), (await text()).slice(-400))
await keep('own-workout-held')

console.log('8. A missed session moved onto today')
const press = async (re, scope = 'document') => { const ok = await ev(`(() => { document.querySelectorAll('[data-pr]').forEach(n => n.removeAttribute('data-pr')); const b = [...${scope}.querySelectorAll('button')].filter(b => b.offsetParent).find(b => ${re}.test((b.getAttribute('aria-label') || b.innerText || '').trim())); if (b) b.setAttribute('data-pr', '1'); return !!b })()`); if (ok) await tap('[data-pr]'); await wait(900); return ok }
const active = async () => (await ev(`(document.querySelector('[role="tabpanel"][data-state="active"]')?.innerText ?? '').replace(/\\s+/g, ' ')`)) ?? ''
const freeDay = () => ev(`(() => { const w = window.__fakeDb.mesocycle_weeks.find(w => w.week_number === 2); w.days = w.days.filter(d => d.day !== 'Wednesday'); w.days.find(d => d.day === 'Monday').focus = 'MonPush' })()`)
const moved = () => ev(`(() => { const s = window.__fakeDb.workout_sessions; let r = s.find(x => x.date === '2026-09-14'); if (!r) { r = { id: 'mv', profile_id: '${PID}', user_id: s[0]?.user_id ?? window.__fakeDb.fitness_profiles[0].user_id, date: '2026-09-14' }; s.push(r) } r.moved_to_date = '${DAY}' })()`)
await fresh(); await open(); await lifting(); await freeDay(); await moved(); await wait(400); await open()
check('8a. the detector: unheld, Monday\'s session is today\'s, with sets', /MonPush/.test(await active()) && (await setOf()) > 0, (await active()).slice(0, 300))
await hold(); await wait(300); await open()
check('8b. held, today is a walk: no lift, no set, no Start', !/MonPush|Barbell Bench Press|Start session/.test(await active()) && (await setOf()) === 0 && /Walk/.test(await active()), (await active()).slice(0, 400))
await keep('moved-session-held')
await open('#/tab/dashboard'); check('8c. nor on Home', !/MonPush|Start session/.test(await active()), (await active()).slice(0, 300))
await fresh(); await open(); await lifting(); await freeDay(); await wait(300); await open(); await press('/^Show the 7 days before/'); await press('/^Monday: missed/')
check('8d. the detector: unheld, a missed Monday can be done today', /Do it today/.test(await active()), (await active()).slice(0, 500))
await hold(); await wait(300); await open(); await press('/^Show the 7 days before/'); await press('/^Monday: missed/')
check('8e. held, the card says only that it was missed; the message above it says why', /MonPush didn't happen/.test(await active()) && !/Do it today/.test(await active()) && !(await has('[data-testid="peek-missed-no-day"]')) && await has('[data-testid="gp-hold"]'), (await active()).slice(0, 600))
await keep('missed-day-held')

console.log('9. Another phone ticks while a session is running here')
const minuteOn = () => ev(`(() => { const n = Date.now.bind(Date); Date.now = () => n() + 61000 })()`), front = async () => { await minuteOn(); await ev(`window.dispatchEvent(new Event('focus'))`); await wait(4500) }
await fresh(); await open(); await lifting(); await wait(400); await open(); await press('/^Start session$/'); await wait(600)
await ev(`(() => { const i = [...document.querySelectorAll('[role="tabpanel"][data-state="active"] input')].find(i => /weight/i.test(i.getAttribute('aria-label') || '')); i?.scrollIntoView({ block: 'center' }); i?.focus() })()`)
await send('Input.insertText', { text: '60' }); await wait(200); await press('/^Save set 1/'); await wait(1200)
const kept9 = () => ev(`(window.__fakeDb.exercise_set_logs ?? []).filter(l => l.exercise_name === 'Barbell Bench Press' && l.weight_kg === 60).length`)
check('9a. the detector: a set in, and the session running', (await kept9()) === 1 && /Finish/.test(await text()), await kept9())
const tickThere = () => ev(`Object.assign(window.__fakeDb.fitness_profiles[0], { health_symptoms: ['dizzy'], health_symptoms_on: '${DAY}', health_symptoms_at: '2026-12-27T10:00:00.000Z', gp_cleared_on: null, gp_walks_since: '${DAY}' })`)
await tickThere(); await ev(`window.__failRead = t => t === 'fitness_profiles'`); await front()
check('9b. a read that fails changes nothing', !(await has('[data-testid="gp-hold"]')) && (await setOf()) > 0)
await ev(`window.__failRead = undefined; (() => { const n = Date.now.bind(Date); Date.now = () => n() + 6000 })()`); await ev(`window.dispatchEvent(new Event('online'))`); await wait(4500); await until(() => has('[data-testid="gp-hold"]'), 8000); await wait(1500)
check('9c. the signal back seconds later, the hold is on', await has('[data-testid="gp-hold"]') && /Dizzy spells/.test(await text()))
check('9d. ...the session is closed with the set he did, and no row to tick', (await kept9()) === 1 && (await setOf()) === 0 && await has('[data-testid="held-done"]') && await has('[data-testid="held-why"]') && !/Cool-down|Start a separate workout/.test(await active()) && !/Continue session|Finish session|Start session|Log set/.test(await active()), (await active()).slice(0, 500))
await ev(`document.querySelector('[data-testid="held-done"]')?.scrollIntoView({ block: 'center' })`); await wait(300); await keep('closed-by-another-phone')

console.log('10. The save that makes the plan walks fails; walks last until his yes')
await fresh(); await open(); await ev(`window.__failWrite = t => t === 'mesocycle_weeks'`)
await profile(); await healthSheet(); await tap('[data-symptom="chest_pain"]'); await wait(300); await tap('[data-testid="hs-save"]'); await wait(6000)
check('10a. the detector: the stored plan still holds training', work(await plan()) > 10, work(await plan()))
await ev(`window.__failWrite = undefined`); await open(); await until(async () => work(await plan()) === 0, 15000)
check('10b. opened again, it is saved as walks', work(await plan()) === 0, work(await plan()))
await lifting(); await wait(400); await open(); await tap('[data-testid="gp-clear"]'); await wait(400); await tap('[data-testid="gp-clear-yes"]'); await wait(2500); await dialogTap('/^leave/i'); await wait(600)
await lifting(); await wait(400); await open()
check('10c. cleared and left, with lifting in the stored weeks, he is still shown walks', !/Barbell Bench Press|Start session/.test(await active()) && await has('[data-testid="gp-build-line"]') && !!(await row())?.gp_walks_since, (await active()).slice(0, 400))
await tap('[data-testid="gp-build"]'); await wait(1500); await dialogTap('/rebuild|build|start/i'); await until(async () => (await row())?.gp_walks_since == null, 25000); await wait(1500); await open()
check('10d. his yes is kept, and the training is back', (await row())?.gp_walks_since == null && !(await has('[data-testid="gp-build-line"]')) && work((await plan())?.filter(w => w.w > 2)) > 10, (await row())?.gp_walks_since)

console.log('11. The tour, held')
await fresh(); await open(); await lifting(); await hold(); await wait(300); await open(); await profile(); await press('/^Replay the tour/'); await wait(1500)
const stops = []; let rows11 = 0
for (let i = 0; i < 30; i++) { const k = await ev(`document.querySelector('[data-tour-step]')?.getAttribute('data-tour-step') ?? null`); if (!k) break; stops.push(k); rows11 += await setOf(); if (!(await tap('[data-tour-next]'))) { await ev(`document.querySelector('[data-tour-nav], [data-tour="navNutrition"]')?.click()`) } await wait(650); if ((await ev(`document.querySelector('[data-tour-step]')?.getAttribute('data-tour-step') ?? null`)) === k) { const tab = { meals: 'nutrition', nutrition: 'nutrition', exercise: 'exercise', tools: 'tools', coach: 'chat', chat: 'chat' }[k]; if (tab) { await ev(`window.location.hash = '#/tab/${tab}'`); await wait(900) } else break } }
check('11a. it walks past Exercise, and no stop about a lift is on it', stops.includes('exercise') && stops.includes('tools') && !stops.some(k => ['set', 'effort', 'exmenu', 'about-howto', 'about-muscles', 'about-history'].includes(k)), stops)
check('11b. no set row is ever put up', rows11 === 0, rows11)

console.log('12. A round the coach gave him, stopped when he ticked')
await fresh(); await open(); await hold(); await wait(200)
await ev(`localStorage.setItem('fitplan_timers_v1:${PID}', JSON.stringify({ mode: 'round', accumulatedMs: 30000, startedAtIso: null, running: false, laps: [], currentRound: 1, currentPhase: 'work', selectedRoundConfig: null, roundConfig: { rounds: 4, workSeconds: 180, restSeconds: 60, leadInSeconds: 10, prescribed: true } }))`)
await open('#/tab/tools'); await wait(600)
check('12a. no Resume, and it says why', await has('[data-testid="round-held"]') && !/\bResume\b/.test(await active()), (await active()).slice(0, 300))
check('12b. the program\'s row says walks', /Easy walks/.test(await active()) && !/Hypertrophy|Strength|Adaptation/.test(await active()))
await open(); check('12c. a rest day suggests a walk, not a ride or a swim', !/Cycle 30|Swim 30/.test(await active()))

// Running when he ticks: the round stops where it is, and so does a jog's countdown; a walk's countdown goes on.
const running12 = async rec => { await fresh(); await open(); await ev(`localStorage.setItem('fitplan_timers_v1:${PID}', JSON.stringify(Object.assign({ accumulatedMs: 0, startedAtIso: new Date(Date.now() - 1).toISOString(), running: true, laps: [], currentRound: 1, currentPhase: 'work', selectedRoundConfig: null }, ${JSON.stringify(rec)})))`); await open('#/tab/tools'); const before = await ev(`JSON.parse(localStorage.getItem('fitplan_timers_v1:${PID}')).running`); await tickThere(); await front(); return [before, await ev(`JSON.parse(localStorage.getItem('fitplan_timers_v1:${PID}')).running`)] }
const ran12 = [await running12({ mode: 'round', roundConfig: { rounds: 40, workSeconds: 180, restSeconds: 60, leadInSeconds: 10, prescribed: true } }), await running12({ mode: 'countdown', countdownMs: 3600000, countdownPlanned: { activity: 'Easy jog', date: DAY } }), await running12({ mode: 'countdown', countdownMs: 3600000, countdownPlanned: { activity: 'Walk', date: DAY } })]
check('12d. a round and a jog\'s countdown running when he ticks are stopped; a walk\'s goes on', JSON.stringify(ran12) === '[[true,false],[true,false],[true,true]]', ran12)

console.log('13. Ticked with no signal, closed at once, opened with no signal')
await fresh(); await open(); await lifting(); await wait(400); await open(); await wait(1200)
await profile(); await healthSheet(); await ev(`window.__failWrite = () => true; window.__failRead = () => true`); await tap('[data-symptom="chest_pain"]'); await wait(200)
await ev(`document.querySelector('[data-testid="hs-save"]').click()`)
await open('#/tab/exercise', 'window.__failRead = () => true; window.__failWrite = () => true')
check('13a. the hold is on, and nothing to lift', await has('[data-testid="gp-hold"]') && (await setOf()) === 0 && !/Start session/.test(await active()), (await active()).slice(0, 400))
// And from a copy written before the tick (full storage, or closed too soon for a new one): the answer kept beside it still holds.
await ev(`(() => { const k = 'fitplan_boot_v1', b = JSON.parse(localStorage.getItem(k)); const strip = o => { if (o && typeof o === 'object') { if ('health_symptoms' in o) for (const c of ['health_symptoms', 'health_symptoms_on', 'health_symptoms_at', 'gp_walks_since']) o[c] = null; Object.values(o).forEach(strip) } }; strip(b); window.__bootOld = JSON.stringify(b) })()`)
const oldCopy = await ev('window.__bootOld')
await open('#/tab/exercise', `window.__failRead = () => true; window.__failWrite = () => true; localStorage.setItem('fitplan_boot_v1', ${JSON.stringify(oldCopy)})`)
check('13b. ...and from an older copy, by the answer kept on this phone', !!oldCopy && await has('[data-testid="gp-hold"]') && (await setOf()) === 0, (await active()).slice(0, 300))

console.log('14. An offer made before the tick, tapped after it; a reminder\'s shortcut; a pause resumed')
// The coach's "train today" card, open in the chat, with Friday's session in it. Inputs only: the row and the phone's own copy.
const cardOpen = () => ev(`(() => { const at = new Date(Date.now() - 60000).toISOString(), until = new Date(Date.now() + 8 * 60000).toISOString(), diff = { rows: [], lead: "Put Friday's session on today?" }
  window.__fakeDb.pending_actions = [{ id: 'pa1', profile_id: '${PID}', action_class: 'plan_mutation', kind: 'propose_train_today', scope_key: 'x', status: 'pending', preconditions: {}, payload: { date: '${DAY}', day: 'Friday', focus: 'Pull', previous: null }, diff, created_at: at, expires_at: until }]
  // A longer chat than its first page, so what shows is the phone's own copy, with the card as it last drew it.
  const rows = Array.from({ length: 24 }, (_, i) => ({ id: 'pm' + i, role: i % 2 ? 'assistant' : 'user', content: i === 3 ? "Put Friday's session on today?" : (i % 2 ? 'Coach reply ' : 'Question ') + i, status: 'complete', created_at: new Date(Date.now() - (60 - i) * 60000).toISOString() }))
  rows.push({ id: 'pm24', role: 'assistant', content: 'Push is on today. Ready?', status: 'complete', created_at: at, action_data: { source: 'reminder', moment: 'before_session', shortcut: 'exercise', chips: ["Can't today"] } })
  window.__fakeDb.chat_messages = rows.map(r => ({ action_data: null, ...r, profile_id: '${PID}' }))
  localStorage.setItem('chat_history_cache_${PID}', JSON.stringify(rows.map(({ action_data, ...r }) => ({ ...r, ...(action_data ? { reminder: { moment: 'before_session', shortcut: 'exercise' }, quickReplies: action_data.chips } : {}), ...(r.id === 'pm3' ? { pendingAction: { id: 'pa1', kind: 'propose_train_today', status: 'pending', diff, expiresAt: until } } : {}) })))) })()`)
const borrowed = () => ev(`Object.entries(localStorage).filter(([k]) => k.startsWith('fitplan_borrowed_day')).map(([, v]) => v)`)
const applyCard = async () => { await until(() => has('[data-testid="proposal-card"]'), 8000); const ok = await press('/^(Apply|Yes)/', '(document.querySelector(\'[data-testid="proposal-card"]\') ?? document)'); await wait(1500); return ok }
await fresh(); await open(); await cardOpen(); await wait(400); await open('#/tab/chat')
check('14a. the detector: not waiting, Apply puts the session on today', await applyCard() && (await borrowed()).length === 1, [await borrowed(), (await active()).slice(-300)])
await fresh(); await open(); await cardOpen(); await wait(400); await open('#/tab/chat'); await until(() => has('[data-testid="proposal-card"]'), 8000)
await tickThere(); await front()
const tried14 = await applyCard()
check('14b. ticked on another phone since: the same tap applies nothing', tried14 && (await borrowed()).length === 0 && (await ev(`window.__fakeDb.pending_actions[0].status`)) !== 'executed', [tried14, await borrowed(), await ev(`window.__fakeDb.pending_actions[0].status`)])
const hadShortcut = await tap('[data-testid="chat-reminder-shortcut"]'); await wait(1500)
check('14c. a reminder\'s shortcut from before opens on the walk, and starts nothing', hadShortcut && /#\/tab\/exercise/.test(await ev('location.hash')) && await has('[data-testid="gp-hold"]') && (await setOf()) === 0 && !/Finish session|Continue session/.test(await active()), [hadShortcut, (await active()).slice(0, 300)])
await fresh(); await open(); await lifting(); await ev(`window.__fakeDb.fitness_profiles[0].plan_paused_since = '2026-09-14'`); await hold(); await wait(300); await open()
await profile(); await press('/^Pause my plan/'); await until(() => has('[data-testid="plan-resume-profile"]'), 5000); const resumed = await tap('[data-testid="plan-resume-profile"]'); await wait(1500); await open()
check('14d. a pause resumed while he waits is walks, not the session it paused', resumed && (await row())?.plan_paused_since == null && (await setOf()) === 0 && await has('[data-testid="gp-hold"]') && !/Barbell Bench Press|Start session/.test(await active()), [resumed, (await row())?.plan_paused_since, (await active()).slice(0, 400)])
await fresh(); await open(); await lifting(); await ev(`Object.assign(window.__fakeDb.fitness_profiles[0], { gender: 'female', health_conditions: ['pregnancy'], due_date: '2026-08-01' })`); await hold(); await wait(300); await open()
await profile(); await press('/^Pause my plan/'); await until(() => has('[data-testid="plan-resume-profile"]'), 5000); const postnatal = await tap('[data-testid="plan-resume-profile"]'); await wait(2500)
const offered14 = await dialogText(); await dialogTap('/rebuild|build|start|restart/i'); await wait(4000); await open()
check('14e. her postnatal restart, while she waits for her GP about a sign, is walks', postnatal && (await row())?.due_date == null && work(await plan()) === 0 && (await setOf()) === 0 && await has('[data-testid="gp-hold"]'), [postnatal, offered14.slice(0, 200), (await row())?.due_date, work(await plan())])

console.log('15. Closed here, ticked or cleared on another phone, opened again from the copy kept here')
await fresh(); await open(); await lifting(); await wait(400); await open(); await wait(1500)
const copyThere = () => ev(`!!localStorage.getItem('fitplan_boot_v1')`)
const had15 = await copyThere() && (await setOf()) > 0
await tickThere(); await wait(400); await open(); await until(() => has('[data-testid="gp-hold"]'), 6000); await wait(800)
check('15a. ticked there: held as it opens, with the old copy still on this phone', had15 && await has('[data-testid="gp-hold"]') && (await setOf()) === 0, [had15, (await active()).slice(0, 300)])
await wait(1500); await ev(`Object.assign(window.__fakeDb.fitness_profiles[0], { gp_cleared_on: '${DAY}' })`); await wait(400); await open(); await wait(1500)
check('15b. cleared there: the training plan is offered here', !(await has('[data-testid="gp-hold"]')) && await has('[data-testid="gp-build-line"]'), (await active()).slice(0, 300))
await profile(); await healthSheet(); await ev(`window.__failWrite = t => t === 'fitness_profiles'`); await tap('[data-testid="gp-clear-undo"]'); await wait(2500)
const kept15 = await ev(`!!localStorage.getItem('fitplan_health_screen_pending_${PID}')`)
await open('#/tab/exercise', `window.__failWrite = t => t === 'fitness_profiles'`)
check('15c. "keep me on easy walks" refused by the database is kept here, and holds after reopening', kept15 && !!(await row())?.gp_cleared_on && await has('[data-testid="gp-hold"]'), [kept15, (await row())?.gp_cleared_on, (await active()).slice(0, 300)])
await ev(`window.__failWrite = undefined`); await open(); await wait(1500)
check('15d. ...and is sent once it can be', (await row())?.gp_cleared_on == null && await has('[data-testid="gp-hold"]'), (await row())?.gp_cleared_on)

console.log('16. A sign that comes back is ticked again')
const lit = () => ev(`[...document.querySelectorAll('[data-testid="profile-health-screen"] [data-symptom][aria-pressed="true"]')].map(b => b.dataset.symptom).join()`)
await fresh(); await open('#/tab/exercise', '', '&persist&session-day')
await ev(`Object.assign(window.__fakeDb.fitness_profiles[0], { health_symptoms: ['chest_pain'], health_symptoms_on: '2026-08-01', health_symptoms_at: '2026-08-01T08:00:00.000Z', gp_cleared_on: '2026-08-20', gp_walks_since: null })`); await wait(400); await open('#/tab/exercise', '', '&persist&session-day')
await profile(); await healthSheet(); const lit16 = await lit(); await keep('health-check-after-clearing')
await tap('[data-symptom="chest_pain"]'); await wait(300); const said16 = await has('[data-testid="gp-first-message"]'); await tap('[data-testid="hs-save"]'); await until(async () => work(await plan()) === 0, 20000)
check('16a. cleared, nothing is lit; the same sign tapped shows the message', lit16 === '' && said16, [lit16, said16])
check('16b. ...and saves as a new tick: held from today, walks', (await row())?.health_symptoms_on === DAY && (await row())?.gp_cleared_on == null && work(await plan()) === 0, await row())

console.log('17. Freed on phone B, with phone A still open on walks')
const SD = '&persist&session-day'
const heldHere = async () => { await fresh(); await open('#/tab/exercise', '', SD); await ev(`localStorage.setItem('harness_orig', JSON.stringify(window.__fakeDb.mesocycle_weeks.map(w => ({ ...w, days: w.days.map(d => ({ ...d, focus: d.focus + ' B' })) }))))`); await profile(); await healthSheet(); await tap('[data-symptom="chest_pain"]'); await wait(300); await tap('[data-testid="hs-save"]'); await until(async () => work(await plan()) === 0, 20000); await wait(800); await open('#/tab/exercise', '', SD) }
const freedThere = () => ev(`(() => { Object.assign(window.__fakeDb.fitness_profiles[0], { gp_cleared_on: '${DAY}', gp_walks_since: null }); window.__fakeDb.mesocycle_weeks = JSON.parse(localStorage.getItem('harness_orig')) })()`)
const madeByB = () => ev(`window.__fakeDb.mesocycle_weeks.every(w => w.days.every(d => / B$/.test(d.focus)))`)
await heldHere(); check('17-. the detector: held here, walks stored', await has('[data-testid="gp-hold"]') && (await setOf()) === 0 && !(await madeByB()))
await freedThere(); await wait(300); await front(); await until(async () => (await setOf()) > 0, 10000)
check('17a. back at the front, B\'s plan is on screen, with its sets, and no walks line', (await setOf()) > 0 && / B\b/.test(await active()) && !(await has('[data-testid="gp-hold"]')) && !(await has('[data-testid="gp-build-line"]')) && await madeByB(), (await active()).slice(0, 300))
await heldHere(); await freedThere(); await wait(300); await tap('[data-testid="gp-clear"]'); await wait(400); await tap('[data-testid="gp-clear-yes"]'); await until(async () => (await setOf()) > 0, 10000)
check('17b. his GP\'s yes tapped here too: nothing is offered, and B\'s plan is shown', !/Build you|Build my plan/.test(await dialogText()) && (await setOf()) > 0 && await madeByB(), [await dialogText(), (await active()).slice(0, 200)])
await heldHere(); await tap('[data-testid="gp-clear"]'); await wait(400); await tap('[data-testid="gp-clear-yes"]'); await until(async () => /Build you/.test(await dialogText()), 10000)
const offer17 = await dialogText(); await keep('cleared-offer'); await freedThere(); await wait(300); await dialogTap('/^build my plan/i'); await until(async () => (await setOf()) > 0, 15000); await wait(1000)
check('17c. an offer already open, said yes to after B built: B\'s plan stands', /Build my plan/.test(offer17) && !/Rebuild/.test(offer17) && await madeByB() && (await setOf()) > 0, [offer17, await madeByB()])

console.log('18. His yes, refused by the database')
await heldHere(); await tap('[data-testid="gp-clear"]'); await wait(400); await tap('[data-testid="gp-clear-yes"]'); await until(async () => /Build you/.test(await dialogText()), 10000)
await ev(`window.__failWrite = t => t === 'fitness_profiles'`); await dialogTap('/^build my plan/i'); await until(async () => /is built/.test(await dialogText()), 45000); const done18 = await dialogText(); await dialogTap('/^close/i'); await wait(800)
check('18a. "Your plan is built", and it is on screen', /Your plan is built/.test(done18) && (await setOf()) > 0 && !(await has('[data-testid="gp-build-line"]')) && (await row())?.gp_walks_since != null, [done18, (await active()).slice(0, 200)])
await open('#/tab/exercise', `window.__failWrite = t => t === 'fitness_profiles'`, SD); check('18b. opened again, still refused, it still is', (await setOf()) > 0 && !(await has('[data-testid="gp-build-line"]')), (await active()).slice(0, 200))
await open('#/tab/exercise', '', SD); await until(async () => (await row())?.gp_walks_since == null, 8000); check('18c. ...and his yes is sent once it can be', (await row())?.gp_walks_since == null && (await setOf()) > 0, (await row())?.gp_walks_since)
await heldHere(); await tap('[data-testid="gp-clear"]'); await wait(400); await tap('[data-testid="gp-clear-yes"]'); await until(async () => /Build you/.test(await dialogText()), 10000)
await ev(`window.__failWrite = t => t === 'mesocycle_weeks'`); await dialogTap('/^build my plan/i'); await until(() => has('[data-testid="write-error"]'), 20000); const failed18 = await has('[data-testid="write-error"]'); await ev(`window.__failWrite = undefined`)
await dialogTap('/^leave/i'); await wait(500); await tap('[data-testid="gp-build"]'); await wait(1200); await dialogTap('/^build my plan/i'); await until(async () => /is built/.test(await dialogText()), 20000); await dialogTap('/^close/i'); await wait(600)
check('18d. "couldn\'t be rebuilt" goes once the next try works', failed18 && !(await has('[data-testid="write-error"]')) && (await setOf()) > 0, [failed18, await has('[data-testid="write-error"]')])

console.log('19. A read that failed is asked again by itself')
await fresh(); await open('#/tab/exercise', '', SD); await tickThere(); await ev(`window.__failRead = t => t === 'fitness_profiles'`); await front(); await ev(`window.__failRead = undefined`)
await until(() => has('[data-testid="gp-hold"]'), 15000)
check('19a. no tap, no return to the app: the hold comes on within seconds', await has('[data-testid="gp-hold"]') && (await setOf()) === 0)
await fresh(); await open('#/tab/exercise', '', SD); await ev(`(() => { window.__reads = 0; window.__failRead = t => { if (t === 'fitness_profiles') window.__reads++; return t === 'fitness_profiles' } })()`); await front(); const reads1 = await ev('window.__reads'); await wait(17000); const reads2 = await ev('window.__reads')
await ev(`Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })`); await wait(1000); const reads3 = await ev('window.__reads'); await wait(24000)
check('19b. it backs off (after 5 s, then 10), and stops once the app is not in front', reads2 - reads1 >= 1 && reads2 - reads1 <= 3 && (await ev('window.__reads')) - reads3 === 0, [reads1, reads2, reads3, await ev('window.__reads')])

console.log('20. Somebody never asked: a weigh-in and a Profile save change nothing of this')
await fresh(); await open('#/tab/dashboard', '', SD); const before20 = JSON.stringify(await plan())
await ev(`(() => { const p = document.querySelector('[data-home-progress] button, [data-testid="home-progress"] button'); p?.click() })()`); await wait(500)
await ev(`(() => { const b = document.querySelector('[data-home-weight] > button[aria-expanded]'); if (b && b.getAttribute('aria-expanded') !== 'true') b.click() })()`); await wait(700)
await ev(`(() => { const i = document.querySelector('[data-testid="weigh-in-card"] input'); i?.scrollIntoView({ block: 'center' }); i?.focus(); i?.select() })()`); await send('Input.insertText', { text: '80.4' }); await wait(200)
await ev(`[...document.querySelectorAll('[data-testid="weigh-in-card"] button')].find(b => /^Save$/.test(b.textContent.trim()))?.click()`); await wait(1500)
await profile(); await ev(`[...document.querySelectorAll('[data-profile-row]')].find(b => b.dataset.profileRow === 'Training now')?.click()`); await until(() => has('[data-testid="profile-training-now"]'), 5000); await tap('[data-training="three_plus"]'); await wait(1500)
const r20 = await row(); await open('#/tab/exercise', '', SD)
check('20a. both are saved', (await ev(`(window.__fakeDb.daily_metrics ?? []).some(m => Number(m.weight_kg) === 80.4)`)) === true && r20?.current_training === 'three_plus', [await ev(`JSON.stringify((window.__fakeDb.daily_metrics ?? []).slice(-2))`), r20?.current_training])
check('20b. no answer is written for him, nothing holds, and his plan is his plan', r20?.health_symptoms == null && r20?.gp_walks_since == null && !(await has('[data-testid="gp-hold"]')) && !(await has('[data-testid="gp-not-known"]')) && (await setOf()) > 0 && JSON.stringify(await plan()) === before20)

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
