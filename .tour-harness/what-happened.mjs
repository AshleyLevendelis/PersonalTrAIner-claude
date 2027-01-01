// ---------------------------------------------------------------------------
// WHAT HAPPENED TO TODAY'S SESSION — the five verbs, on the real screen.
//
// scripts/test-what-happened.ts holds the rules: the ranking of a declared
// miss, one writer per column, which verbs apply to which day. This holds the
// half no source check can: that on a real mount at phone width the menu
// item opens the sheet, each verb changes the week strip's cell (and Home's),
// each can be unsaid, and "I did it, not in the app" on a past day logs real
// sets and reads done.
//
// WHICH DAY IS "TODAY" IS CHOSEN, NOT ASSUMED. The fixture's training days
// are relative to the REAL weekday (today, +2, +4, +5) and its plan was
// created nine real days ago, so programme weeks roll over on a fixed
// weekday. A first version pinned Monday and found "no free day left this
// week" — true: every later day was already next programme week, and the
// coach's own move would have refused the same way. So the driver pins the
// real today, or two days on when the real today is a Monday or Tuesday,
// which gives a due training day with a free day after it in the same
// programme week AND a real past training day behind it in the same strip.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'
import { ANCHOR_ISO, anchorDate, DAY_NAMES, iso as anchorIso } from './anchor.mjs'
const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => { const p = q.url.split('?')[0]; const f = join(DIST, p === '/' ? '/.tour-harness/real.html' : p); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, r)); const port = server.address().port
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', '--remote-debugging-port=9409', '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms)); let t
for (let i = 0; i < 80; i++) { try { const l = await fetch('http://127.0.0.1:9409/json/list').then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {} await wait(250) }
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
const shoot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64')) }
await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })

let failures = 0
const check = (name, ok, detail) => {
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
// THE ANCHOR, not a nudged version of the real clock. This file already pinned
// a date — it was the only driver that did — but it derived the pin from
// `new Date()` and only stepped forward off a Monday or Tuesday, so "today"
// still moved with the calendar and so did every TODAY_NAME assertion below.
// One anchor for the pages and the drivers alike: .tour-harness/anchor.mjs.
const iso = anchorIso
const NAMES = DAY_NAMES
const pinned = anchorDate()
const TODAY = ANCHOR_ISO; const TODAY_NAME = NAMES[pinned.getDay()]
console.log('pinning today to', TODAY, `(${TODAY_NAME})`)
// NO PIN HERE ANY MORE, 14 Sep 2026. This wrote the dev-clock key itself before
// navigation — and real.tsx writes the same key at module scope, so the page's
// value always won. It happened to be the SAME value (the anchor), so nothing
// broke; three other drivers pinned a DIFFERENT day and lost silently. One
// owner for the clock now: the page. A driver that needs a different day passes
// `?today=`, from a date the page published. test:harness-clock §5 pins that.

// Real pointer events at the element's centre — Radix menus open on pointerdown, not on .click().
const rectOf = sel => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n) return null; n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
const tap = async sel => { const r = await rectOf(sel); if (!r) return false; await wait(120); const r2 = await rectOf(sel); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r2.x, y: r2.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); return true }
const clickSel = sel => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n) return false; n.click(); return true })()`)
const clickText = re => ev(`(() => { const n = [...document.querySelectorAll('button')].find(b => ${re}.test(b.textContent.trim())); if (!n) return false; n.click(); return true })()`)
const has = sel => ev(`!!document.querySelector(${JSON.stringify(sel)})`)
const cell = day => ev(`(() => { const n = document.querySelector('[aria-label^="${day}:"]'); return n ? n.getAttribute('aria-label') : null })()`)
const verbs = () => ev(`[...document.querySelectorAll('[data-testid="what-happened-verbs"] [data-verb]')].map(b => b.getAttribute('data-verb'))`)
const setValue = (sel, v) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; s.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input', { bubbles: true })); return true })()`)
const openSheet = async () => {
  if (await has('[data-testid="what-happened-sheet"]')) { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await wait(400) }
  await tap('button[aria-label="More options"]'); await wait(500)
  if (!(await has('[data-testid="what-happened-item"]'))) return 'no-menu-item'
  await tap('[data-testid="what-happened-item"]'); await wait(600)
  return (await has('[data-testid="what-happened-sheet"]')) ? 'open' : 'no-sheet'
}
const untilClosed = async () => { for (let i = 0; i < 16 && await has('[data-testid="what-happened-sheet"]'); i++) await wait(250); return !(await has('[data-testid="what-happened-sheet"]')) }
// THE CARD UNDER THE STRIP (1 Nov 2026, whole-app test #3): a rest she chose or a session she said she missed
// drew the dash on the strip while this card still said "Start session" over the full workout.
const card = () => ev(`({ line: document.querySelector('[data-testid="set-aside-today"]')?.innerText ?? null, start: document.querySelector('[data-testid="hero-start"]')?.textContent.trim() ?? null })`)
const untilCard = async pred => { let c = await card(); for (let i = 0; i < 16 && !pred(c); i++) { await wait(300); c = await card() } return c }
const untilCell = async (day, re) => { let c = await cell(day); for (let i = 0; i < 16 && !re.test(c || ''); i++) { await wait(300); c = await cell(day) } return c }

console.log('\nWHAT HAPPENED TO TODAY’S SESSION — on the screen\n')
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off#/tab/exercise` })
await wait(4000)
check(`0. today (${TODAY_NAME}) is a due training day`, new RegExp(`^${TODAY_NAME}: due$`).test(await cell(TODAY_NAME) || ''), await cell(TODAY_NAME))

// --- open ---------------------------------------------------------------
check('1. the day menu opens the sheet', (await openSheet()) === 'open')
const v0 = await verbs()
// THE PROPERTY, NOT THE EXACT LIST. This asserted set equality against four
// verbs and went red on 13 Sep 2026 the moment "shorten" and "lighter" were
// added to the day menu — a deliberate feature built on Ashley's ruling that
// day, not a regression. A check that forbids ever adding an option is
// pinned to the mechanism; what it actually exists to protect is at both ends
// of its own sentence: the four ways out of today are all offered, and "I did
// it elsewhere" is NOT, because for TODAY the logging grid is the path and
// offering both would be two doors to one thing.
const REQUIRED_TODAY_VERBS = ['missed', 'move', 'rest', 'something_else']
check('2. today offers missed, move, rest and something else — and NOT "did it elsewhere"',
  REQUIRED_TODAY_VERBS.every(verb => (v0 ?? []).includes(verb)) && !(v0 ?? []).includes('did_elsewhere'), v0)
check('3. ...and points at the grid for a session done today', (await ev(`document.querySelector('[data-testid="what-happened-sheet"]').innerText`)).includes('Tick the sets below'))
await shoot('what-happened-menu')

// --- I missed it ----------------------------------------------------------
check('4a. tapping "I missed it"', await clickSel('[data-verb="missed"]'))
await wait(700)
check('4b. ...records it and offers what comes next', await has('[data-testid="what-happened-missed-recorded"]'))
check('4c. ...and the Exercise strip reads missed, today, not tomorrow', new RegExp(`^${TODAY_NAME}: missed$`).test(await untilCell(TODAY_NAME, /missed/) || ''), await cell(TODAY_NAME))
const offer = await ev(`(() => { const b = [...document.querySelectorAll('[data-testid="what-happened-missed-recorded"] button')].map(x => x.textContent.trim()); return b })()`)
check('4d. ...the offer to move it is there or honestly absent', Array.isArray(offer) && (offer.some(x => /^Move it to /.test(x)) || offer.includes('Done')), offer)
await shoot('what-happened-missed')
await clickText('/^(Leave it|Done)$/'); check('4e. leaving it closes the sheet', await untilClosed())
const cMissed = await untilCard(c => !!c.line)
check('4f. ...and the card says so, under the strip', /missed today/.test(cMissed?.line || ''), cMissed)
check('4g. ...with "Train it anyway", never "Start session"', cMissed?.start === 'Train it anyway', cMissed)

// --- Home agrees -----------------------------------------------------------
await ev(`location.hash = '#/tab/home'`); await wait(1800)
check(`5. Home’s week strip agrees: ${TODAY_NAME} missed`, new RegExp(`^${TODAY_NAME}: missed$`).test(await untilCell(TODAY_NAME, /missed/) || ''), await cell(TODAY_NAME))
await ev(`location.hash = '#/tab/exercise'`); await wait(1500)

// --- undo ------------------------------------------------------------------
check('6a. reopening shows what was declared', (await openSheet()) === 'open' && (await ev(`document.querySelector('[data-testid="what-happened-declared"]')?.innerText || ''`)).includes('missed'))
check('6b. ...and "I missed it" is no longer offered', !(await verbs()).includes('missed'), await verbs())
check('6c. Undo', await clickSel('button[aria-label="Undo marking this day missed"]') && await untilClosed())
check('6d. ...brings the day back to due', new RegExp(`^${TODAY_NAME}: due$`).test(await untilCell(TODAY_NAME, /due/) || ''), await cell(TODAY_NAME))

// --- rest day --------------------------------------------------------------
check('7a. "Make it a rest day"', (await openSheet()) === 'open' && await clickSel('[data-verb="rest"]') && await untilClosed())
check('7b. ...reads as a rest day you chose', /rest day you chose/.test(await untilCell(TODAY_NAME, /rest day/) || ''), await cell(TODAY_NAME))
const cRest = await untilCard(c => !!c.line)
check('7b2. ...and the card says today is a rest day', /made today a rest day/.test(cRest?.line || ''), cRest)
check('7b3. ...with "Train it anyway", never "Start session"', cRest?.start === 'Train it anyway', cRest)
await shoot('what-happened-rest-card')
check('7c. ...and can be unsaid', (await openSheet()) === 'open' && await clickSel('button[aria-label="Undo the rest day"]') && await untilClosed() && new RegExp(`^${TODAY_NAME}: due$`).test(await untilCell(TODAY_NAME, /due/) || ''), await cell(TODAY_NAME))
const cBack = await untilCard(c => !c.line)
check('7d. ...after which the card is a session again: no line, "Start session"', !!cBack && cBack.line === null && cBack.start === 'Start session', cBack)

// --- move ------------------------------------------------------------------
check('8a. "Move it to another day" lists real destinations', (await openSheet()) === 'open' && await clickSel('[data-verb="move"]') && (await wait(400), (await ev(`document.querySelectorAll('[data-move-to]').length`)) >= 1))
check('8a2. ...and the days that have a session, as a swap that says where it goes (31 Dec 2026)', /: swap with .+ moves to /.test((await ev(`[...document.querySelectorAll('[data-swap-with]')].map(b => b.innerText.replace(/\\s+/g, ' ')).join(' | ')`)) || ''), await ev(`[...document.querySelectorAll('[data-swap-with]')].map(b => b.innerText).join(' | ')`))
const dest = await ev(`document.querySelector('[data-move-to]')?.getAttribute('data-move-to')`)
check('8b. ...tapping one moves it', await clickSel('[data-move-to]') && await untilClosed() && /moved to another day/.test(await untilCell(TODAY_NAME, /moved/) || ''), { dest, cell: await cell(TODAY_NAME) })
check('8c. ...and the moved-day card offers to do it today instead', await ev(`[...document.querySelectorAll('button')].some(b => /Do it today instead/.test(b.textContent))`))

// THE DAY THAT RECEIVED IT, on the strip. Ashley, 11 Sep 2026: after moving a
// session she tapped days on the strip and the screens disagreed with the
// glyphs — the peek read the plan's raw weekday row, so the day the session
// LEFT still listed the whole session and the day it ARRIVED on called itself
// a rest day. Both halves are the same defect; this drives the arrival half.
await tap(`[aria-label^="${dest}:"]`); await wait(900)
const peekText = await ev(`document.body.innerText`)
check('8c2. peeking the day it moved TO shows the session, not "a rest day"',
  !new RegExp(`${dest} is a rest or recovery day`).test(peekText), peekText.slice(0, 200))
check('8c3. ...headed by the day being looked at, and saying where it came from',
  new RegExp(`${dest}[\\s\\S]{0,60}moved from ${TODAY_NAME}`, 'i').test(peekText),
  (peekText.match(/moved from [A-Za-z]+/) || ['no "moved from" anywhere'])[0])
await tap('button[aria-label="Close"]'); await wait(700)
check('8c4. ...and closing the peek returns to the moved-day card',
  await ev(`[...document.querySelectorAll('button')].some(b => /Do it today instead/.test(b.textContent))`))

await clickText('/Do it today instead/'); check('8d. ...which brings it back', new RegExp(`^${TODAY_NAME}: due$`).test(await untilCell(TODAY_NAME, /due/) || ''), await cell(TODAY_NAME))

// --- something else --------------------------------------------------------
check('9a. "I did something else instead"', (await openSheet()) === 'open' && await clickSel('[data-verb="something_else"]'))
await wait(300)
check('9b. ...takes an activity and minutes', await setValue('input[aria-label="Activity"]', 'Swim') && await setValue('input[aria-label="Minutes"]', '30'))
// EFFORT IS ASKED, NOT ASSUMED, since 24 Sep 2026: this wrote an RPE of 6 no
// screen ever showed. With minutes given, saving without an effort refuses and
// says why; the same Easy / Steady / Hard box as every other cardio log.
await clickSel('[data-verb="save-something-else"]')
await wait(300)
check('9b2. ...and with minutes given, asks how hard before it saves',
  /pick how hard it felt/i.test(await ev(`document.querySelector('[data-testid="what-happened-error"]')?.innerText || ''`)))
check('9b3. ...in words, from the same effort box', await clickSel('[data-testid="what-happened-something-else"] [data-effort="steady"]'))
await wait(200)
// RE-ANCHORED 9 Oct 2026 (M14). This matched "swapped for another activity",
// which was all the strip could say about a day the app knew the whole story
// of. The cell now names what the day was swapped FOR, with what was logged —
// so this asserts that, which is the stronger claim: the activity, the minutes
// and the effort typed two lines up are the ones on the strip.
check('9c. ...and saving swaps the day, and the strip says what for', await clickSel('[data-verb="save-something-else"]') && await untilClosed() && new RegExp(`^${TODAY_NAME}: swapped for Swim · 30 min · Steady$`).test(await untilCell(TODAY_NAME, /swapped for Swim/) || ''), await cell(TODAY_NAME))
let swapped = await ev(`document.querySelector('[data-testid="swapped-today"]')?.innerText || ''`)
for (let i = 0; i < 10 && !/Swim/.test(swapped); i++) { await wait(300); swapped = await ev(`document.querySelector('[data-testid="swapped-today"]')?.innerText || ''`) }
check('9d. ...and today’s panel says so, by name', /Swim/.test(swapped), swapped)
const swimRows = await ev(`(window.__fakeDb?.cardio_logs ?? []).filter(r => r.activity_name === 'Swim').map(r => r.duration_minutes + ':' + r.intensity_rpe)`)
check('9d2. ...and the swim is logged at the effort chosen — Steady, RPE 5 — not an invented 6', swimRows.join(',') === '30:5', swimRows)
await shoot('what-happened-swapped')
check('9e. ...and can be unsaid', (await openSheet()) === 'open' && await clickSel('button[aria-label="Undo the swap"]') && await untilClosed() && new RegExp(`^${TODAY_NAME}: due$`).test(await untilCell(TODAY_NAME, /due/) || ''), await cell(TODAY_NAME))

// --- a PAST day: "I did it, not in the app" ---------------------------------
// The first strip cell BEFORE today that reads missed — a real past training
// day the strip has already given up on. In this fixture there is always one
// (today-2 or today-3 is a training day, and both sit inside the strip for the
// day chosen above).
// RE-ANCHORED 15 Nov 2026 (his ruling: the strip starts today): earlier days are behind the back arrow.
await tap('[data-testid="strip-prev"]'); await wait(900)
const pastDay = await ev(`(() => { const days = ${JSON.stringify(NAMES.slice(1).concat(NAMES[0]))}; const todayIdx = days.indexOf(${JSON.stringify(TODAY_NAME)});
  for (let i = todayIdx - 1; i >= 0; i--) { const n = document.querySelector('[aria-label^="' + days[i] + ':"]'); if (n && /: missed$/.test(n.getAttribute('aria-label'))) return days[i] } return null })()`)
check('10a. a past training day the strip already calls missed exists in this week', typeof pastDay === 'string', pastDay)
check('10b. peeking it', await tap(`[aria-label^="${pastDay}:"]`) && (await wait(800), true))
check('10c. ...and asking what happened opens the sheet for THAT day', (await openSheet()) === 'open' && new RegExp(pastDay).test(await ev(`document.querySelector('[data-testid="what-happened-sheet"] h2')?.innerText || ''`)), await ev(`document.querySelector('[data-testid="what-happened-sheet"]')?.innerText?.slice(0, 120)`))
const vPast = await verbs()
check('10d. a past day offers "I did it, not in the app" as well as missed', vPast.includes('did_elsewhere') && vPast.includes('missed'), vPast)
check('10e. ...with one row per exercise, pre-filled from the plan', await clickSel('[data-verb="did_elsewhere"]') && (await wait(300), (await ev(`document.querySelectorAll('input[aria-label$=" sets"]').length`)) >= 1))
await shoot('what-happened-did-elsewhere')
// A LOADED LIFT LEFT WITHOUT A WEIGHT IS ASKED FOR, never saved at 0 kg: a
// 0 kg loaded set is a row no count in the app reads, so a full session
// logged here used to read "16 of 19" (runs 3-4, found behind M39).
// The blank is an INPUT she makes: she clears the squat's pre-filled weight (until 3 Nov 2026 the plan left a
// Russian twist unweighted on this day; a re-roll replaced it, and a fixture should not depend on that).
await ev(`(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; const i = document.querySelector('[data-testid="what-happened-did-elsewhere"] input[aria-label="Barbell Squats weight kg"]'); if (i) { set.call(i, ''); i.dispatchEvent(new Event('input', { bubbles: true })) } })()`)
await wait(300)
const emptyKg = await ev(`[...document.querySelectorAll('[data-testid="what-happened-did-elsewhere"] input[aria-label$=" weight kg"]')].filter(i => i.value.trim() === '').map(i => i.getAttribute('aria-label').replace(/ weight kg$/, ''))`)
const rowsBefore = await ev(`(window.__fakeDb?.exercise_set_logs ?? []).length`)
await clickSel('[data-verb="save-did-elsewhere"]'); await wait(500)
const askErr = await ev(`document.querySelector('[data-testid="what-happened-error"]')?.textContent ?? null`)
check('10e2. a loaded lift is left with no weight (she cleared the squat\'s; sanity check on the next one)', (emptyKg ?? []).includes('Barbell Squats'), emptyKg)
check('10e3. ...Log it asks for that weight by name, and writes nothing', !!askErr && (emptyKg ?? []).every(n => askErr.includes(n)) && /^Add the weight for .+, or put its sets to 0\.$/.test(askErr) && (await ev(`(window.__fakeDb?.exercise_set_logs ?? []).length`)) === rowsBefore && (await ev(`!!document.querySelector('[data-testid="what-happened-did-elsewhere"]')`)) === true, { askErr, emptyKg })
await ev(`(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; for (const i of document.querySelectorAll('[data-testid="what-happened-did-elsewhere"] input[aria-label$=" weight kg"]')) { if (i.value.trim() === '') { set.call(i, '10'); i.dispatchEvent(new Event('input', { bubbles: true })) } } })()`)
await wait(300)
check('10f. logging it, the weight now given', await clickSel('[data-verb="save-did-elsewhere"]') && await untilClosed())
// Every planned set was logged, so the day is plain "done", not "done, N of M".
check('10g. ...makes that day done — every set counted, a completed session', new RegExp(`^${pastDay}: done$`).test(await untilCell(pastDay, /done/) || ''), await cell(pastDay))

// --- 11. "TRAIN IT ANYWAY" ANSWERS THE OFFER (the Exercise walk, 18 Nov 2026, E7) ---------------------------------
// The card read "Today · in progress" over "This session is still here if you want it". While the session is open
// the line is gone; a session closed with nothing logged leaves the day the rest day he made it, and the line is
// back. On a fresh page and last, because a closed session changes what every check above reads.
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&load=11#/tab/exercise` })
await wait(4500)
check('11a. a fresh day is made a rest day', (await openSheet()) === 'open' && await clickSel('[data-verb="rest"]') && await untilClosed())
const cRest11 = await untilCard(c => !!c.line)
check('11b. ...the card says so and offers "Train it anyway"', /made today a rest day/.test(cRest11?.line || '') && cRest11?.start === 'Train it anyway', cRest11)
// ADVISE, THEN ALLOW (his ruling 28 Nov 2026): the session on a day he made a rest day is still his to change. It was
// refused ("Today is down as a rest day you chose, so there's no session on it to change").
const names11 = () => ev(`[...document.querySelectorAll('[data-exercise-name]')].map(n => n.getAttribute('data-exercise-name')).filter((v, i, a) => a.indexOf(v) === i)`)
const before11 = await names11()
const victim11 = before11[before11.length - 1]
const row11 = `[data-exercise-name=${JSON.stringify(victim11)}]`
if (!(await has(`${row11} button[aria-label="Exercise options"]`))) { await tap(`${row11} [role="button"], ${row11} .cursor-pointer`); await wait(700) }
check('11b2. on the rest day he made, an exercise\'s menu opens', await tap(`${row11} button[aria-label="Exercise options"]`) && (await wait(500), await has('[data-testid="remove-exercise"]')), victim11)
check('11b3. ...and "Take out" goes through: why, drop, just today', await tap('[data-testid="remove-exercise"]')
  && (await wait(700), await clickSel('[data-testid="reason-skip"]')) && (await wait(400), await clickSel('[data-verb="drop"]'))
  && (await wait(400), await clickSel('[data-scope="today"]')))
let after11 = await names11()
for (let i = 0; i < 20 && after11.includes(victim11); i++) { await wait(300); after11 = await names11() }
check('11b4. THE EXERCISE IS OUT of the rested day\'s session, never refused', !after11.includes(victim11) && after11.length === before11.length - 1, { victim11, before11, after11 })
check('11b5. ...no "nothing on it to change" anywhere', !/so there's no session on it to change|nothing on it to change/.test(await ev('document.body.innerText')))
const still11 = await card()
check('11b6. ...and the day is still the rest he made until he trains it', /made today a rest day/.test(still11?.line || ''), still11)
await shoot('what-happened-rest-edited')
check('11c. "Train it anyway" is tapped', await clickSel('[data-testid="hero-start"]'))
let running11 = null
for (let i = 0; i < 20; i++) { await wait(300); running11 = await ev(`/today · in progress/i.test(document.body.innerText)`); if (running11) break }
check('11d. ...the session is in progress', running11 === true)
const line11 = await ev(`document.querySelector('[data-testid="set-aside-today"]')?.innerText ?? null`)
check('11e. ...AND THE CARD NO LONGER SAYS "this session is still here if you want it"', line11 === null, line11)
await ev('window.scrollTo(0, 0)'); await wait(300)
await shoot('what-happened-rest-training')
const finished11 = await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /^Finish session$/.test((x.textContent || '').trim())); if (!b) return false; b.click(); return true })()`)
const cAgain11 = await untilCard(c => !!c.line)
check('11f. closed with nothing logged: today is still the rest day he made it, and the line is back', finished11 === true && /made today a rest day/.test(cAgain11?.line || ''), cAgain11)

console.log(failures === 0 ? '\nThe five verbs work on the screen, and can be unsaid.\n' : `\n${failures} check(s) FAILED.\n`)
ws.close(); chrome.kill(); server.close()
process.exit(failures === 0 ? 0 : 1)
