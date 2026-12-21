// ---------------------------------------------------------------------------
// "UPDATE MY PLAN TO THE LATEST VERSION" ON THE REAL APP (his "yes add the update my plan button", 11 Dec 2026).
//
// Boots the whole app (app-boot.html) with ?plan-older: his plan saved by an older version of the app's programming
// (a longer session's shape, no version stamp). On Exercise, at 390x844:
//   A. the quiet line shows, and its card is read off the trial: what changes day by day, his place, what stays
//   B. Apply: the saved plan is the latest version (stamped), his week and start date kept, the days behind him as
//      they were; one line says so with an Undo; the offer line is gone
//   C. Undo: the saved plan is exactly the one before; the line says so; the offer comes back
//   D. a plan saved by today's version is offered nothing
//
// PORT 9983, its own.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'
const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => { const p = q.url.split('?')[0]; const f = join(DIST, p); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, r)); const port = server.address().port
const PORT = 9983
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
// He has answered the "add an email" prompt already (an INPUT: what the phone remembers), so it does not cover the screen.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('fitplan_email_prompt_dismissed_until', '9000000000000000') } catch {}` })
// THE OFFER SECTIONS (A-D, F) need an older plan whose missing versions are not safety fixes; today every older plan is
// missing 6, a safety fix (his ruling 21 Dec 2026), so they run with no safety versions. Section G opens with &safety=1.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `if (!/[?&]safety=1/.test(location.search)) window.__safetyFixVersionsForTest = []` })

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
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)})?.innerText ?? '').replace(/\\s+/g, ' ').trim()`)
const until = async (fn, ms = 15000) => { for (let i = 0; i < ms / 200; i++) { if (await fn()) return true; await wait(200) } return false }
// What the fake database holds: the plan as saved.
const saved = () => ev(`(() => { const rows = (window.__fakeDb?.mesocycle_weeks ?? []).slice().sort((a, b) => a.week_number - b.week_number); return rows.map(r => ({ w: r.week_number, b: r.block_number, p: r.phase_label, at: r.created_at, days: (r.days ?? []).map(d => ({ day: d.day, v: d.engine_version ?? null, n: (d.exercises ?? []).length, j: JSON.stringify(d) })) })) })()`)

let loads = 0
const open = async q => {
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/.tour-harness/app-boot.html?slow=0${q}&n=${++loads}#/tab/exercise` })
  await until(() => has('[data-testid="active-adaptations"], [data-testid="plan-update-line"], nav'), 15000)
  await wait(3500)
}

console.log('\nA. His plan was saved by an older version: the line, and its card')
await ev(`(() => { try { localStorage.clear() } catch {} })()`)
await open('&plan-older')
const lineUp = await until(() => has('[data-testid="plan-update-line"] [data-testid="plan-update-open"]'), 20000)
check('A1. Exercise shows the quiet line', lineUp)
check('A2. ...in plain words', /Your plan can be updated to the latest version\./.test(await text('[data-testid="plan-update-line"]')), await text('[data-testid="plan-update-line"]'))
await shoot('plan-update-line')
const before = await saved()
check('A3. the fixture: a saved plan, with no version stamp on any day', before.length > 0 && before.every(w => w.days.every(d => d.v === null)), before.length)
await tap('[data-testid="plan-update-line"] [data-testid="plan-update-open"]')
await until(() => has('[data-testid="plan-update-apply"]'), 15000)
const card = await text('[data-testid="plan-update-card"]')
check('A4. the card opens with Apply and Not now', (await has('[data-testid="plan-update-apply"]')) && (await has('[data-testid="plan-update-not-now"]')))
check('A5. it says he keeps his place (week N of M, no restart, no new testing week)', /You stay in week \d+ of \d+, on the same start date: no restart and no new testing week\./.test(card), card)
// SHORT ON A PHONE (his live report, 20 Dec 2026: "See what changes" opened a wall of text, week 6 day by day). His 17 Nov
// "One line, numbers on tap": the summary and the counts on the card, the day-by-day list behind Details.
check('A5b. the card says what changes overall in one line', /^Your sessions ahead (go from .* on average|get the latest session shape)\.$/.test(await text('[data-testid="plan-update-summary"]')), await text('[data-testid="plan-update-summary"]'))
check('A5c. ...and counts what changes, stays and is new', /^\d+ sessions? changes? · \d+ stays? the same( · \d+ new exercises?)?$/.test(await text('[data-testid="plan-update-counts"]')), await text('[data-testid="plan-update-counts"]'))
check('A5d. the day-by-day list is folded until he asks', !(await has('[data-testid="plan-update-changes"]')) && !/day by day/.test(card), card)
const cardH = await ev(`Math.round(document.querySelector('[data-testid="plan-update-card"]').getBoundingClientRect().height)`)
check('A5e. folded, the card fits in half the screen', cardH > 0 && cardH <= 422, cardH)
await shoot('plan-update-card')
await tap('[data-testid="plan-update-details"]')
await until(() => has('[data-testid="plan-update-changes"]'), 3000)
const detail = await text('[data-testid="plan-update-card"]')
check('A6. Details lists the change day by day, from the trial ("N exercises to M, K sets each")', /day by day: .*\d+ exercises to \d+, \d+(-\d+)? sets each/.test(detail), detail.slice(detail.indexOf('day by day')))
check('A6b. ...and no cardio is named by a heart rate or a zone', !/max HR|\bzone\s*\d|BPM/i.test(detail), detail)
check('A7. it says what stays', /Your logged sets, weights and swaps stay\. Days you've trained aren't touched\./.test(card), card)
check('A8. nothing is saved by opening the card', JSON.stringify(await saved()) === JSON.stringify(before))
await shoot('plan-update-card-details')

console.log('\nB. Apply')
await tap('[data-testid="plan-update-apply"]')
await until(() => has('[data-testid="plan-update-result"]'), 20000)
const res = await text('[data-testid="plan-update-result"]')
check('B1. one line says it is done, with an Undo', /Your plan is updated to the latest version\./.test(res) && (await has('[data-testid="plan-update-undo"]')), res)
check('B2. the offer line is gone', !(await has('[data-testid="plan-update-line"] [data-testid="plan-update-open"]')))
const after = await saved()
const live = await ev(`(() => { const m = /Week (\\d+)/.exec(document.body.innerText); return m ? Number(m[1]) : null })()`)
check('B3. the same weeks, numbers, blocks, phases and start date', after.length === before.length && after.every((w, i) => w.w === before[i].w && w.b === before[i].b && w.p === before[i].p && w.at === before[i].at))
const firstStamped = after.find(w => w.days.some(d => d.v !== null))?.w
check('B4. the plan ahead is stamped with the latest version, from the live week on, weeks behind untouched', firstStamped != null && after.filter(w => w.w < firstStamped).every((w, i) => JSON.stringify(w) === JSON.stringify(before[i])) && after.filter(w => w.w > firstStamped).every(w => w.days.every(d => d.v !== null)), { firstStamped, live })
const shapeOf = ws => ws.filter(w => w.w > (firstStamped ?? 99)).map(w => w.days.map(d => d.n).join(',')).join('|')
check('B5. the weeks ahead are rebuilt to the shorter shape', shapeOf(after) !== shapeOf(before) && after.filter(w => w.w > firstStamped).reduce((n, w) => n + w.days.reduce((m, d) => m + d.n, 0), 0) < before.filter(w => w.w > firstStamped).reduce((n, w) => n + w.days.reduce((m, d) => m + d.n, 0), 0))
await rectOf('[data-testid="plan-update-result"]'); await ev('window.scrollTo(0, 0)'); await wait(300)
await shoot('plan-update-applied')

// THE UNDO LIVES IN THE CONTROLLER (the lead's review R6): away to Home and back, it is still there.
await ev(`location.hash = '#/tab/home'`); await wait(1200); await ev(`location.hash = '#/tab/exercise'`); await wait(2000)
check('B6. after a trip to Home and back, the line and its Undo are still there', /Your plan is updated to the latest version\./.test(await text('[data-testid="plan-update-result"]')) && (await has('[data-testid="plan-update-undo"]')))

console.log('\nC. Undo')
await tap('[data-testid="plan-update-undo"]')
await until(async () => /back as it was/.test(await text('[data-testid="plan-update-result"]')), 15000)
check('C1. the line says it is back as it was', /Your plan is back as it was before the update\./.test(await text('[data-testid="plan-update-result"]')), await text('[data-testid="plan-update-result"]'))
const undone = await saved()
check('C2. the saved plan is exactly the plan before the update', JSON.stringify(undone) === JSON.stringify(before))
check('C3. the offer comes back', await until(() => has('[data-testid="plan-update-line"] [data-testid="plan-update-open"]'), 15000))
check('C4. the Undo button is gone', !(await has('[data-testid="plan-update-undo"]')))
await shoot('plan-update-undone')

// "NOT NOW" IS REMEMBERED ON THIS PHONE (R6): tapped, then the app opened again, the line stays away.
await tap('[data-testid="plan-update-line"] [data-testid="plan-update-open"]')
await until(() => has('[data-testid="plan-update-not-now"]'), 15000)
await tap('[data-testid="plan-update-not-now"]')
await wait(500)
check('C5. "Not now" closes the offer', !(await has('[data-testid="plan-update-line"] [data-testid="plan-update-open"]')))
await open('&plan-older')
await wait(2500)
check('C6. ...and opening the app again does not offer it (remembered for this version)', !(await has('[data-testid="plan-update-line"] [data-testid="plan-update-open"]')) && (await ev(`Object.keys(localStorage).some(k => k.startsWith('fitplan_plan_update_not_now'))`)))

console.log('\nD. A plan saved by today\'s version')
await ev(`(() => { try { localStorage.clear() } catch {} })()`)
await open('')
const anyPlan = (await saved()).length > 0
await wait(3000)

check('D1. a saved plan stamped with the latest version is offered nothing', anyPlan && !(await has('[data-testid="plan-update-line"]')), anyPlan)

console.log('\nF. Profile, Training: "Update my plan" (the lead, 12 Dec 2026, ProfileScreen.tsx now U6\'s)')
const openProfile = async () => {
  await tap('[aria-label="Profile and settings"]'); await wait(1500)
  await ev(`[...document.querySelectorAll('[role="menuitem"], button')].find(b => /^\\s*Profile\\b/.test(b.textContent || ''))?.click()`); await wait(1500)
}
await openProfile()
const rowUp = await until(() => has('[data-testid="plan-update-row"] [data-testid="plan-update-open"]'), 8000)
const inTraining = await ev(`(() => { const r = document.querySelector('[data-testid="plan-update-row"]'); const pause = document.querySelector('[data-profile-row="Pause my plan"]'); const zones = document.querySelector('[data-profile-row="Heart-rate zones"]'); return !!r && !!pause && !!zones && pause.parentElement.contains(r) && !!(pause.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING) && !!(r.compareDocumentPosition(zones) & Node.DOCUMENT_POSITION_FOLLOWING) })()`)
check('F1. the row is on Profile, in Training, after "Pause my plan", even with the plan up to date', rowUp && inTraining, { rowUp, inTraining })
check('F2. ...named in plain words', /Update my plan/.test(await text('[data-testid="plan-update-row"]')) && /You keep your place, your logs and your weights/.test(await text('[data-testid="plan-update-row"]')), await text('[data-testid="plan-update-row"]'))
await rectOf('[data-testid="plan-update-row"]'); await wait(400)
await shoot('plan-update-profile-row')
const beforeF = await saved()
await tap('[data-testid="plan-update-row"] [data-testid="plan-update-open"]')
await until(async () => /already up to date/.test(await text('[data-testid="plan-update-row"]')), 15000)
check('F3. a tap on an up-to-date plan says so, and changes nothing', /Your plan is already up to date\./.test(await text('[data-testid="plan-update-row"]')) && !(await has('[data-testid="plan-update-apply"]')) && JSON.stringify(await saved()) === JSON.stringify(beforeF), await text('[data-testid="plan-update-row"]'))
await ev(`(() => { try { localStorage.clear() } catch {} })()`)
await open('&plan-older')
await openProfile()
await until(() => has('[data-testid="plan-update-row"] [data-testid="plan-update-open"]'), 8000)
await tap('[data-testid="plan-update-row"] [data-testid="plan-update-open"]')
await until(() => has('[data-testid="plan-update-row"] [data-testid="plan-update-apply"]'), 15000)
check('F4. on an older plan the row opens the same card, with Apply', await has('[data-testid="plan-update-row"] [data-testid="plan-update-apply"]') && /You stay in week \d+ of \d+/.test(await text('[data-testid="plan-update-row"] [data-testid="plan-update-card"]')))
await shoot('plan-update-profile-card')

console.log('\nG. A safety fix is applied on its own, weights only, and said, with Undo (his ruling and the lead\'s, 21 Dec 2026)')
// The plan began yesterday, so today is in its testing week, and the older engine priced that week heavier (INPUTS).
const G = '&plan-older&testing-heavy&plan-days-ago=1'
await ev(`(() => { try { localStorage.clear() } catch {} })()`)
await open(G)
const beforeG = await saved()
await ev(`(() => { try { localStorage.clear() } catch {} })()`)
await open(`${G}&safety=1`)
const saidG = await until(async () => /made lighter to keep you safe/.test(await text('[data-testid="plan-update-result"]')), 20000)
const lineG = await text('[data-testid="plan-update-result"]')
check('G1. with no tap, one line says, in his words, "Your first-session weights were made lighter to keep you safe." with an Undo', saidG && /^Your first-session weights were made lighter to keep you safe\./.test(lineG) && (await has('[data-testid="plan-update-undo"]')), lineG)
check('G2. ...and nothing is offered beside it', !(await has('[data-testid="plan-update-line"] [data-testid="plan-update-open"]')))
const afterG = await saved()
const parse = j => JSON.parse(j)
const loadsOf = d => parse(d.j).exercises.map(e => e.suggested_load_kg ?? 0)
const restOf = d => { const x = parse(d.j); return JSON.stringify({ ...x, exercises: x.exercises.map(e => { const { suggested_load_kg, suggested_load, per_set_load, ...rest } = e; return rest }) }) }
const changedG = afterG.flatMap((w, i) => w.days.filter((d, k) => d.j !== beforeG[i]?.days[k]?.j).map(d => ({ w: w.w, day: d.day })))
check('G3. ONLY WEIGHTS MOVED: the same weeks and start date; on every day the same exercises, order, warm-up and stamps',
  beforeG.length > 0 && afterG.length === beforeG.length && afterG.every((w, i) => w.w === beforeG[i].w && w.at === beforeG[i].at && w.days.length === beforeG[i].days.length
    && w.days.every((d, k) => d.v === beforeG[i].days[k].v && restOf(d) === restOf(beforeG[i].days[k]))), changedG)
check('G3b. ...in the testing week only, days ahead of today only, each lighter, none heavier',
  changedG.length > 0 && changedG.every(c => c.w === 1) && afterG.every((w, i) => w.days.every((d, k) => loadsOf(d).every((kg, n) => kg <= loadsOf(beforeG[i].days[k])[n])))
  && changedG.every(c => { const i = afterG.findIndex(w => w.w === c.w); const k = afterG[i].days.findIndex(d => d.day === c.day); return loadsOf(afterG[i].days[k]).some((kg, n) => kg < loadsOf(beforeG[i].days[k])[n]) }), changedG)
await rectOf('[data-testid="plan-update-result"]'); await wait(300)
await shoot('plan-update-safety-applied')
await tap('[data-testid="plan-update-undo"]')
await until(async () => /back as it was/.test(await text('[data-testid="plan-update-result"]')), 15000)
check('G4. Undo puts back exactly the plan before', JSON.stringify(await saved()) === JSON.stringify(beforeG))
// Opened again: the fix he undid is not applied again on its own (this load's fixture is the older plan afresh).
await open(`${G}&safety=1`)
await wait(2500)
check('G5. opened again, a fix he undid is never applied on its own', !/safety fix/.test(await text('[data-testid="plan-update-result"]')) && JSON.stringify(await saved()) === JSON.stringify(beforeG))
// Past the testing week the fix has nothing to carry: nothing written, nothing said, and the ordinary offer is drawn.
await ev(`(() => { try { localStorage.clear() } catch {} })()`)
await open('&plan-older&testing-heavy')
const beforeH = await saved()
await ev(`(() => { try { localStorage.clear() } catch {} })()`)
await open('&plan-older&testing-heavy&safety=1')
check('G6. past the testing week: nothing applied on its own or said, and the ordinary offer is drawn',
  !/safety fix/.test(await text('[data-testid="plan-update-result"]')) && (await until(() => has('[data-testid="plan-update-line"] [data-testid="plan-update-open"]'), 15000)) && JSON.stringify(await saved()) === JSON.stringify(beforeH))

check('E. no page errors', pageErrors.length === 0, pageErrors.slice(0, 3))
console.log(`\n${ran} checks ran.`)
console.log(failures === 0 ? '\nHis plan updates to the latest version in his place, and Undo puts it back.\n' : `\n${failures} check(s) failed.\n`)
ws.close(); chrome.kill(); server.close()
process.exit(failures === 0 ? 0 : 1)
