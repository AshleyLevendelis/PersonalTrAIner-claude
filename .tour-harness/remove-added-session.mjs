// ---------------------------------------------------------------------------
// verify:remove-added-session — HIS LIVE REPORT OF 5 DEC 2026, on the real screens at 390x844.
//
// A. A session he ADDED to a plan rest day comes off whole from the exercise ⋮ ("Delete this session"), with the Undo
//    line, and the day is a plain plan rest day again (the rest day card, nothing saved for the day).
// B. His own state: the added session AND a rest he declared over it. The day menu's "Delete this session" takes it
//    off and clears the declared rest, so the day reads as the plan's rest day, not "a rest day you chose".
// C. "What happened?" on such a day does not offer "Make it a rest day": it says the plan already rests and offers to
//    take his session off.
// D. Water, one tap in his unit: "+ Water" opens chips (ml +250 / +500), one tap logs with Undo and no sheet; cups give
//    "+1 cup"; the sheet is behind "More" and a unit picked there is the setting.
//
// PORT 9971, its own.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'
import { OPEN_REST_FOLD_SCRIPT } from './driver-kit.mjs'
const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => { const p = q.url.split('?')[0]; const f = join(DIST, p === '/' ? '/.tour-harness/real.html' : p); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, r)); const port = server.address().port
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', '--remote-debugging-port=9971', '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms)); let t
for (let i = 0; i < 80; i++) { try { const l = await fetch('http://127.0.0.1:9971/json/list').then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {} await wait(250) }
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
const shoot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64')) }
await send('Page.enable'); await send('Runtime.enable')
await send('Page.addScriptToEvaluateOnNewDocument', { source: OPEN_REST_FOLD_SCRIPT })
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })

let failures = 0
let ran = 0
const check = (name, ok, detail) => {
  ran += 1
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const rectOf = sel => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n) return null; n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
const tap = async sel => { const r = await rectOf(sel); if (!r) return false; await wait(120); const r2 = await rectOf(sel); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r2.x, y: r2.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); return true }
const tapFixed = async sel => { const r = await ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n) return null; const b = n.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 } })()`); if (!r) return false; for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); return true }
const clickSel = sel => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n) return false; n.click(); return true })()`)
const has = sel => ev(`!!document.querySelector(${JSON.stringify(sel)})`)
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)})?.innerText ?? '').replace(/\\s+/g, ' ').trim()`)
const order = () => ev(`[...document.querySelectorAll('[data-exercise-name]')].map(n => n.getAttribute('data-exercise-name'))`)
const escape = async () => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await wait(450) }
const until = async (fn, tries = 24) => { let v = await fn(); for (let i = 0; i < tries && !v; i++) { await wait(300); v = await fn() } return v }
const tripTab = async () => { await ev(`location.hash = '#/tab/home'`); await wait(1500); await ev(`location.hash = '#/tab/exercise'`); await wait(2500) }
const PROFILE_ID = '00000000-0000-4000-8000-000000000001'
// Working sets saved for a date: a set row names its session, and the session row holds the date.
const setsOn = date => ev(`(() => { const db = window.__fakeDb; const ids = new Set((db.workout_sessions ?? []).filter(r => r.date === ${JSON.stringify(date)}).map(r => r.id)); return (db.exercise_set_logs ?? []).filter(r => ids.has(r.session_id) && !r.is_warmup).length })()`)

const BASE = `http://127.0.0.1:${port}/?tour=off`
let loads = 0
const open = async (q, tab) => { loads++; await send('Page.navigate', { url: `${BASE}${q}&load=${loads}#/tab/${tab}` }); await wait(4000) }

// The saved plan row for a weekday in the plan week of `date` (null: no row), read from the database the app wrote to.
const savedRow = (dayName) => ev(`(() => { const rows = (window.__fakeDb?.mesocycle_weeks ?? []).flatMap(r => (r.days ?? []).filter(d => d.day === ${JSON.stringify(dayName)})); return rows.map(d => ({ focus: d.focus, n: (d.exercises ?? []).length, added: !!d.added_session })) })()`)

/** Puts Face Pulls on today (a plan rest day) through the rest day card's "Add an exercise", Just today. */
const addFacePulls = async () => {
  if (!(await tap('[data-testid="rest-add-exercise"]'))) return false
  await wait(900)
  await ev(`(() => { const t = document.querySelector('[data-testid="add-exercise-search"]'); if (!t) return; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(t, 'face pull'); t.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await wait(900)
  if (!(await tap('[data-add-candidate="Face Pulls"]'))) return false
  await wait(900)
  await tap('[data-scope="today"]')
  return !!(await until(async () => ((await order()) ?? []).includes('Face Pulls')))
}
const openRowMenu = async name => {
  if (await has('[role="menu"]')) await escape()
  if (!(await has(`[data-exercise-name=${JSON.stringify(name)}] button[aria-label="Exercise options"]`))) { await tap(`[data-exercise-name=${JSON.stringify(name)}] [role="button"], [data-exercise-name=${JSON.stringify(name)}] .cursor-pointer`); await wait(700) }
  if (!(await tap(`[data-exercise-name=${JSON.stringify(name)}] button[aria-label="Exercise options"]`))) return false
  await wait(500)
  return has('[data-testid="remove-exercise"]')
}
const openDayMenu = async () => { if (await has('[role="menu"]')) await escape(); await tap('button[aria-label="More options"][data-tour="daymenu"]'); await wait(500); return has('[role="menu"]') }

console.log('\nA SESSION HE ADDED COMES OFF WHOLE\n')
await open('', 'exercise')
const restDay = await ev('window.__noRowDay ?? null')
check('0. the fixture has a plan rest day with no row (his Saturday)', !!restDay?.date && !!restDay?.day, restDay)
await ev(`(() => { try { for (const k of Object.keys(localStorage)) if (k.startsWith('fitplan_borrowed_day_v1:')) localStorage.removeItem(k) } catch {} })()`)
await open(`&today=${restDay?.date}`, 'exercise')
check('0b. today is a plain plan rest day (the rest day card)', await has('[data-testid="rest-add-exercise"]'))

// --- A. the exercise ⋮ -----------------------------------------------------------------------------------------------
console.log('\nA. The ⋮ on its only exercise\n')
check('A1. Face Pulls goes on the rest day (the case binds)', await addFacePulls(), await order())
const savedA = await savedRow(restDay?.day)
check('A1b. ...saved as a session he added', savedA.some(r => r.added && /^Extra session: Face Pulls$/.test(r.focus)), savedA)
const menuA = await openRowMenu('Face Pulls')
const labelA = await text('[data-testid="remove-exercise"]')
check('A2. the ⋮ says "Delete this session", not the refusal\'s "Take out of this session"', menuA && labelA === 'Delete this session', labelA)
await shoot('remove-added-session-A-menu')
await tap('[data-testid="remove-exercise"]'); await wait(700)
check('A3. nothing logged: it goes at once, with no sheet of reasons in front of it', !(await has('[role="dialog"]')))
const goneA = await until(async () => (await has('[data-testid="rest-add-exercise"]')) && !((await order()) ?? []).includes('Face Pulls'))
const errA = await ev('document.body.innerText')
check('A4. it is not refused: the session is gone and the rest day card is back', !!goneA && !/last exercise/.test(errA), { order: await order() })
const savedA2 = await savedRow(restDay?.day)
check('A5. ...and SAVED as the plan had it: no row for the day (or a plain rest row), nothing he added', savedA2.every(r => !r.added && r.n === 0), savedA2)
const lineA = await until(() => ev(`document.querySelector('[data-testid="screen-edit-undo-text"]')?.textContent?.trim() ?? null`), 10)
check('A6. one line says what happened, with an Undo', /Face Pulls session you added/.test(lineA ?? '') && await has('[data-testid="screen-edit-undo"]'), lineA)
await shoot('remove-added-session-A-removed')
await tapFixed('[data-testid="screen-edit-undo"]')
const backA = await until(async () => ((await order()) ?? []).includes('Face Pulls'))
check('A7. Undo puts the session back', !!backA, await order())

// --- B. his state: the session he added AND a rest he declared ----------------------------------------------------------
console.log('\nB. His state: a declared rest over the session he added\n')
await ev(`(() => { const db = window.__fakeDb; db.workout_sessions = db.workout_sessions ?? []; db.workout_sessions.push({ id: 'his-rest', profile_id: ${JSON.stringify(PROFILE_ID)}, date: ${JSON.stringify(restDay?.date)}, split_type: 'rest', duration_minutes: 0, is_completed: false, deliberate_rest: true }) })()`)
await tripTab()
const chosen = await until(async () => /You made today a rest day/.test(await ev('document.body.innerText')))
check('B1. the screen shows his state: "You made today a rest day", the session still there', !!chosen)
await shoot('remove-added-session-B-his-state')
const dayMenuB = await openDayMenu()
check('B2. the day menu offers "Delete this session"', dayMenuB && (await text('[data-testid="remove-added-session"]')) === 'Delete this session')
await tap('[data-testid="remove-added-session"]')
const goneB = await until(async () => (await has('[data-testid="rest-add-exercise"]')) && !((await order()) ?? []).includes('Face Pulls'))
check('B3. the session is gone and the plain rest day card is back', !!goneB, await order())
const restRow = await ev(`(window.__fakeDb?.workout_sessions ?? []).find(r => r.date === ${JSON.stringify(restDay?.date)})?.deliberate_rest ?? null`)
check('B4. the declared rest is cleared (a PLAN rest day, not "a rest day you chose")', restRow === false, restRow)
const bodyB = await ev('document.body.innerText')
check('B5. ...nothing on screen says he chose to rest', !/You made today a rest day|rest day you chose/i.test(bodyB))
const stripB = await ev(`document.querySelector('[data-strip-date=${JSON.stringify(restDay?.date)}]')?.getAttribute('aria-label') ?? document.querySelector('[data-strip-date=${JSON.stringify(restDay?.date)}]')?.getAttribute('data-dot') ?? null`)
check('B6. the strip draws the day as a rest day', stripB === 'none' || /rest/i.test(stripB ?? ''), stripB)
await shoot('remove-added-session-B-plain-rest')

// --- C. "What happened?" on a day holding his session --------------------------------------------------------------------
console.log('\nC. "What happened?" on a plan rest day holding his session\n')
check('C0. Face Pulls goes back on (the case binds)', await addFacePulls(), await order())
await openDayMenu(); await tap('[data-testid="what-happened-item"]'); await wait(900)
check('C1. the sheet says it is already a rest day on the plan', /already a rest day on your plan/.test(await text('[data-testid="already-rest-day"]')))
check('C2. ...and offers no "Make it a rest day"', !(await has('[data-verb="rest"]')) && await has('[data-verb="remove-added"]'))
await shoot('remove-added-session-C-what-happened')
await clickSel('[data-verb="remove-added"]')
const goneC = await until(async () => (await has('[data-testid="rest-add-exercise"]')) && !((await order()) ?? []).includes('Face Pulls'))
check('C3. its button takes the session off, back to the plan rest day', !!goneC)
const restRowC = await ev(`(window.__fakeDb?.workout_sessions ?? []).find(r => r.date === ${JSON.stringify(restDay?.date)})?.deliberate_rest ?? null`)
check('C4. ...and records no chosen rest', restRowC !== true, restRowC)

// --- E. logged: delete anyway, asked once ---------------------------------------------------------------------------------
console.log('\nE. With a set logged: asked once, naming the count, then deleted (his ruling 5 Dec 2026)\n')
check('E0. Face Pulls goes back on (the case binds)', await addFacePulls(), await order())
await tap('[data-exercise-name="Face Pulls"] button[aria-label="Save set 1"]')
const loggedE = await until(async () => ((await setsOn(restDay?.date)) ?? 0) > 0 ? true : null)
check('E1. a set is logged on it, and saved', !!loggedE)
await wait(1500)
await openDayMenu()
check('E2. the day menu still offers "Delete this session"', (await text('[data-testid="remove-added-session"]')) === 'Delete this session')
await tap('[data-testid="remove-added-session"]'); await wait(600)
const askE = await text('[data-testid="day-delete-ask"]')
check('E3. it asks once, naming the session and the count', new RegExp(`^Delete ${restDay?.day}'s Face Pulls session, 1 set logged\\?`).test(askE), askE)
check('E3b. ...its Delete button is on screen and nothing covers it', await ev(`(() => { const b = document.querySelector('[data-testid="day-delete-confirm"]'); if (!b) return false; const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.bottom <= innerHeight && r.top >= 0 && (top === b || b.contains(top)) })()`))
check('E4. ...and points at no Undo or rest day to get rid of it', !/rest day|undo|session history/i.test(askE))
await shoot('remove-added-session-E-ask')
await tap('[data-testid="day-delete-confirm"]')
const goneE = await until(async () => (await has('[data-testid="rest-add-exercise"]')) && !((await order()) ?? []).includes('Face Pulls'))
const setsLeft = await setsOn(restDay?.date)
check('E5. Delete: the session is off the day and its set is deleted', !!goneE && setsLeft === 0, { order: await order(), setsLeft, line: await text('[data-testid="added-session-line"]') })
const lineE = await text('[data-testid="added-session-line"]')
check('E6. one line says so, with an Undo as the safety net, and the stale "Added Face Pulls" line is gone', !(await has('[data-testid="screen-edit-undo-line"]')) && /^Deleted \w+'s Face Pulls session, 1 set\./.test(lineE) && await has('[data-testid="added-session-undo"]'), lineE)
await shoot('remove-added-session-E-deleted')
await tap('[data-testid="added-session-undo"]')
const backE = await until(async () => ((await order()) ?? []).includes('Face Pulls') && ((await setsOn(restDay?.date)) ?? 0) === 1)
check('E7. Undo puts back the session and its set', !!backE, { order: await order() })

// --- F. Home's card: the same delete, the same dialog --------------------------------------------------------------------
console.log("\nF. Home's card: its ⋮ deletes the session, through the same dialog\n")
await ev(`location.hash = '#/tab/home'`); await wait(2500)
const homeMenu = await until(() => has('[data-testid="home-session-menu"]'))
check("F1. Home's session card has a ⋮ (today holds his session, a set logged)", !!homeMenu)
await tap('[data-testid="home-session-menu"]'); await wait(500)
check('F2. ...offering "Delete this session"', (await text('[data-testid="home-delete-session"]')) === 'Delete this session')
await tap('[data-testid="home-delete-session"]')
const askF = await until(async () => { const t = await text('[data-testid="day-delete-ask"]'); return t ? t : null })
check('F3. it opens Exercise and asks the same question, naming the count', /#\/tab\/exercise/.test(await ev('location.hash')) && new RegExp(`^Delete ${restDay?.day}'s Face Pulls session, 1 set logged\\?`).test(askF ?? ''), { hash: await ev('location.hash'), askF })
await shoot('remove-added-session-F-home-ask')
await tap('[data-testid="day-delete-cancel"]'); await wait(800)
check('F4. "Keep it" keeps the session and its set', ((await order()) ?? []).includes('Face Pulls') && (await setsOn(restDay?.date)) === 1)
await ev(`location.hash = '#/tab/home'`); await wait(2500)
await tap('[data-testid="home-session-menu"]'); await wait(500)
await tap('[data-testid="home-delete-session"]')
await until(() => has('[data-testid="day-delete-confirm"]'))
await tap('[data-testid="day-delete-confirm"]')
const goneF = await until(async () => (await has('[data-testid="rest-add-exercise"]')) && (await setsOn(restDay?.date)) === 0)
check('F5. Delete from Home: the session is off the day and its set is gone', !!goneF, { order: await order(), sets: await setsOn(restDay?.date) })
await ev(`location.hash = '#/tab/home'`); await wait(2500)
check("F6. ...and Home's card is a plain rest day, with no ⋮ left", /Rest day/.test(await ev(`document.querySelector('[data-home-title]')?.textContent ?? ''`)) && !(await has('[data-testid="home-session-menu"]')), await ev(`document.querySelector('[data-home-title]')?.textContent ?? ''`))

// --- D. water ----------------------------------------------------------------------------------------------------------------
console.log('\nD. Water: one tap, in his unit\n')
await ev(`(() => { try { localStorage.removeItem('fitplan_water_unit_v1') } catch {} })()`)
await open('', 'nutrition')
const litresNow = async () => { const a = await ev(`document.querySelector('[data-water-add]')?.getAttribute('aria-label') ?? ''`); const m = /Log water\. ([\d.]+) of/.exec(a); return m ? Number(m[1]) : NaN }
const before = await litresNow()
check('D0. Nutrition shows "+ Water" and today\'s water', Number.isFinite(before), before)
await tap('[data-water-add]'); await wait(500)
const chipsMl = await ev(`[...document.querySelectorAll('[data-water-quick-add] [data-water-chip]')].map(b => b.textContent.trim())`)
check('D1. "+ Water" shows one-tap chips in ml: +250 ml and +500 ml', JSON.stringify(chipsMl) === JSON.stringify(['+250 ml', '+500 ml']), chipsMl)
check('D2. ...and opens no sheet', !(await has('[data-testid="water-sheet"]')))
await tap('[data-water-chip="500"]')
const after500 = await until(async () => { const v = await litresNow(); return Math.abs(v - before - 0.5) < 0.01 ? v : null })
check('D3. one tap logs 500 ml, with no sheet', after500 != null && !(await has('[data-testid="water-sheet"]')), { before, now: await litresNow() })
check('D4. ...and the line says it, with Undo', /^500 ml added/.test(await text('[data-water-undo-line]')) && await has('[data-water-undo]'), await text('[data-water-undo-line]'))
await shoot('remove-added-session-D-water-ml')
await tap('[data-water-undo]')
const undone = await until(async () => Math.abs((await litresNow()) - before) < 0.01)
check('D5. Undo takes it back', !!undone, await litresNow())

// Cups, chosen once (the setting), then one tap.
await ev(`localStorage.setItem('fitplan_water_unit_v1', 'cups')`)
await open('', 'nutrition')
await tap('[data-water-add]'); await wait(500)
const chipsCups = await ev(`[...document.querySelectorAll('[data-water-quick-add] [data-water-chip]')].map(b => b.textContent.trim())`)
check('D6. in cups, one chip: +1 cup', JSON.stringify(chipsCups) === JSON.stringify(['+1 cup']), chipsCups)
const b2 = await litresNow()
await tap('[data-water-chip="250"]')
const afterCup = await until(async () => Math.abs((await litresNow()) - b2 - 0.25) < 0.01)
check('D7. one tap logs a cup (250 ml), said in cups', !!afterCup && /^1 cup \(250 ml\) added/.test(await text('[data-water-undo-line]')), await text('[data-water-undo-line]'))
await shoot('remove-added-session-D-water-cups')

// The sheet is behind "More", opens on his unit, and a unit picked there is the setting.
await tap('[data-water-more]'); await wait(900)
check('D8. "More" opens the full sheet', await has('[data-testid="water-sheet"]'))
check('D9. ...on his unit (cups)', (await ev(`document.querySelector('[data-water-unit="cups"]')?.getAttribute('aria-checked')`)) === 'true')
await tap('[data-water-unit="floz"]'); await wait(300)
await escape(); await wait(500)
check('D10. the unit picked in the sheet is remembered', (await ev(`localStorage.getItem('fitplan_water_unit_v1')`)) === 'floz')
await tap('[data-water-add]'); await wait(500)
const chipsOz = await ev(`[...document.querySelectorAll('[data-water-quick-add] [data-water-chip]')].map(b => b.textContent.trim())`)
check('D11. ...and the chips follow: +8 fl oz, +16 fl oz', JSON.stringify(chipsOz) === JSON.stringify(['+8 fl oz', '+16 fl oz']), chipsOz)

console.log(`\n${ran} checks ran.`)
console.log(failures === 0 ? '\nAn added session comes off whole, and water is one tap in his unit.\n' : `\n${failures} check(s) failed.\n`)
ws.close(); chrome.kill(); server.close()
process.exit(failures === 0 ? 0 : 1)
