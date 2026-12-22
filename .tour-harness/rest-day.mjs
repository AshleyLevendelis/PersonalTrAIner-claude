// ---------------------------------------------------------------------------
// THE REST DAY CARD, ON THE SCREEN SOMEBODY ACTUALLY READS IT ON (design 4a).
//
// The defect this rebuild exists for is a LAYOUT fact, and no source check can
// see it: the card ended in three dotted-underline links of identical weight,
// two of which rendered on ONE LINE and ran together as
// "Make Sunday a cardio day →Train anyway →". A gate reading the file finds
// three <button>s and cannot tell you they collided.
//
// So the two checks that matter here measure geometry off a real 390x844
// screen: no dotted underline survives on the card, and no two plan-change
// controls share a horizontal band. Everything else — the chips, the scope
// subtitles, the one-tap write — is checked beside them because this is the
// only place the whole card is assembled.
//
// WHICH CARD. `isRestDay` in TodayPanel is literally `!workout`, so the rest
// day is a weekday the plan has NO ROW for. The harness's older
// `__restDayTarget` finds a day with an EMPTY row, which renders
// ActiveRecoveryCard instead — a different component with different rules.
// Driving this against that one measured the wrong card for an hour on
// 20 Sep 2026, so the page now exposes `__noRowDay` and this asserts it found
// one rather than quietly testing the sibling.
//
// PORT 9451. Everything up to 9443 is taken across the three harnesses.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'
import { OPEN_REST_FOLD_SCRIPT } from './driver-kit.mjs'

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
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', '--remote-debugging-port=9451', '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms))
let t
for (let i = 0; i < 80; i++) {
  try { const l = await fetch('http://127.0.0.1:9451/json/list').then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {}
  await wait(250)
}
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value

let failures = 0
let ran = 0
const check = (name, ok, detail) => {
  ran += 1
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const shoot = async name => {
  const d = (await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })).result.data
  writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(d, 'base64'))
}
const tap = async sel => ev(`(() => {
  const n = document.querySelector(${JSON.stringify(sel)})
  if (!n) return false
  n.scrollIntoView({ block: 'center' })
  const r = n.getBoundingClientRect()
  for (const type of ['mousedown', 'mouseup', 'click']) {
    n.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }))
  }
  return true
})()`)
const text = async sel => ev(`(document.querySelector(${JSON.stringify(sel)})?.innerText ?? '').replace(/\\s+/g, ' ').trim()`)

await send('Page.enable'); await send('Runtime.enable')
await send('Page.addScriptToEvaluateOnNewDocument', { source: OPEN_REST_FOLD_SCRIPT })
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })

const BASE = `http://127.0.0.1:${port}/?tour=off`
await send('Page.navigate', { url: `${BASE}#/tab/exercise` })
await wait(4000)

const restDay = await ev('window.__noRowDay ?? null')
check('0a. the fixture has a weekday the plan omits — the only thing that renders RestDayCard',
  !!restDay && !!restDay.date, restDay)
await send('Page.navigate', { url: `${BASE}&today=${restDay?.date ?? ''}#/tab/exercise` })
await wait(4000)

const cardText = await text('[data-testid="change-the-plan"]') // null-safe: '' when absent
const headline = await ev(`(() => {
  const h = [...document.querySelectorAll('p')].find(p => /^Rest day · /.test((p.textContent || '').trim()))
  return h ? h.textContent.trim() : null
})()`)
check('0b. ...and it is the rest-day card, not a sibling', !!headline && headline.startsWith('Rest day · '), headline)

console.log('\n1. The week tally is a track, not a sentence\n')
const track = await ev(`(() => {
  const box = document.querySelector('[data-testid="week-track"]')
  if (!box) return { found: false, done: 0, todo: 0, text: '' }
  return {
    found: true,
    done: box.querySelectorAll('[data-testid="week-seg-done"]').length,
    todo: box.querySelectorAll('[data-testid="week-seg-todo"]').length,
    text: box.innerText.replace(/\\s+/g, ' ').trim(),
  }
})()`)
check('1a. the track is on the card', track.found === true, track)
check('1b. ...with one segment per planned session, not one bar', track.done + track.todo >= 2, track)
// WHICH HALF THIS PROVES. The segment COUNT and the words beside it are read
// off the real screen; the mint-when-done colouring is a ternary this fixture
// cannot reach, because nothing is logged in it. `test:rest-day-card` holds
// that branch by source, and this says so rather than letting the green here
// read as proof of it.
check('1b2. ...and the number of segments matches the number the card states',
  track.done + track.todo === Number((track.text.match(/of (\d+) done/i) || [])[1] ?? -1),
  track)
check('1c. ...and the old sentence is gone', !/sessions done\\./i.test(await ev('document.body.innerText')))
check('1d. ...while the two numbers are still readable in words',
  /this week · \d+ of \d+ done/i.test(track.text), track.text)

// 1e. "TO GO" COUNTS WHAT IS STILL AHEAD (user test 8 Oct 2026, finding 18): it read "4 to go" on
// a Thursday with Monday and Wednesday already missed. Read against the strip's own cells, so the
// number and the days cannot disagree; this fixture has missed days behind it, so it binds.
// RE-ANCHORED 15 Nov 2026 (his ruling: the strip starts today and pages; the count stays Monday to Sunday): the days
// still ahead are the strip's days up to this Sunday, and the missed ones are behind the back arrow, from Monday.
const stripCells = () => ev(`[...document.querySelectorAll('[data-exercise-strip] [data-strip-date]')].map(n => ({ date: n.getAttribute('data-strip-date'), label: n.getAttribute('aria-label') }))`)
const nowCells = await stripCells()
const t0 = new Date(`${nowCells[0]?.date}T12:00:00`)
const iso = d => d.toLocaleDateString('en-CA')
const sunday = new Date(t0); sunday.setDate(t0.getDate() + (7 - t0.getDay()) % 7)
const monday = new Date(t0); monday.setDate(t0.getDate() - (t0.getDay() + 6) % 7)
await ev(`document.querySelector('[data-testid="strip-prev"]')?.click()`); await wait(900)
const pastCells = await stripCells()
await ev(`document.querySelector('[data-testid="strip-today"]')?.click()`); await wait(900)
const ahead = {
  week: [...pastCells.filter(c => c.date >= iso(monday)), ...nowCells.filter(c => c.date <= iso(sunday))].map(c => c.label),
  missedBehind: pastCells.filter(c => c.date >= iso(monday) && /: missed$/.test(c.label)).length,
  due: nowCells.filter(c => c.date <= iso(sunday) && /: due$/.test(c.label)).length,
}
const toGo = Number((track.text.match(/(\d+) to go/i) || [])[1] ?? (/none left/i.test(track.text) ? 0 : -1))
check('1e. "to go" is the sessions still ahead, not planned minus done (missed days are gone, not to go)',
  ahead.missedBehind > 0 && toGo === ahead.due, { toGo, ahead, text: track.text })

console.log('\n2. THE DEFECT: no dotted underlines, and no two plan actions on one line\n')
// The card as a whole — a dotted underline anywhere on it is the old grammar
// coming back. Scoped to the card so the chrome above it is not this gate's
// business (WeekContextRow is explicitly out of scope in the handoff).
const dotted = await ev(`(() => {
  const card = document.querySelector('[data-testid="change-the-plan"]')?.closest('[data-slot="card"]')
  if (!card) return { scoped: false, offenders: [] }
  const offenders = [...card.querySelectorAll('*')]
    .filter(n => getComputedStyle(n).textDecorationStyle === 'dotted')
    .map(n => (n.textContent || '').trim().slice(0, 40))
  return { scoped: true, offenders }
})()`)
check('2a. the card was located, so this check has a subject', dotted.scoped === true, dotted)
check('2b. ...and not one control on it is a dotted-underline link',
  (dotted.offenders || []).length === 0, dotted.offenders)

// THE COLLISION. Two controls "on one line" means their vertical bands
// overlap — which is exactly what the screenshot showed and what a full-width
// row makes impossible. Measured, not assumed.
const rows = await ev(`(() => {
  const ids = ['train-anyway', 'make-cardio-day']
  const found = ids
    .map(i => document.querySelector('[data-testid="' + i + '"]'))
    .filter(Boolean)
    .map(n => { const r = n.getBoundingClientRect(); return { id: n.dataset.testid, top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width) } })
  let overlapping = 0
  for (let i = 0; i < found.length; i++) for (let j = i + 1; j < found.length; j++) {
    if (found[i].top < found[j].bottom && found[j].top < found[i].bottom) overlapping++
  }
  return { found, overlapping }
})()`)
check('2c. both plan actions are on the card (sanity check on the check below)',
  (rows.found || []).length === 2, rows.found)
check('2d. ...and no two of them share a line — the collision this rebuild is for',
  rows.overlapping === 0, rows)
check('2e. ...each one a full-width row, which is what makes that structural',
  (rows.found || []).every(r => r.w > 250), rows.found)
check('2f. ...at a 44px touch height or more',
  (rows.found || []).every(r => r.h >= 44), rows.found)

console.log('\n3. Each plan action states its own scope\n')
check('3a. the group announces itself', /change the plan/i.test(cardText), cardText)
const trainRow = await text('[data-testid="train-anyway"]')
const cardioRow = await text('[data-testid="make-cardio-day"]')
check('3b. "Train anyway" says it reaches today only', /today only/i.test(trainRow), trainRow)
check('3c. the cardio row says it reaches the rest of the block',
  /rest of this block/i.test(cardioRow), cardioRow)
check('3d. ...and is PLURAL, because it writes a standing session rather than one day',
  /make \w+s a cardio day/i.test(cardioRow), cardioRow)
// THE TWO SUBTITLES MUST DIFFER. Identical scope lines would be the original
// defect with more words — the point is that these two actions are not the
// same kind of thing.
check('3e. ...and the two scopes are different sentences',
  trainRow !== cardioRow && !/today only/i.test(cardioRow), { trainRow, cardioRow })

console.log('\n4. Logging is one tap, like a set, and reads back what it did\n')
// LIKE A LIFTING SET since 24 Sep 2026 — Ashley's ruling. The chips no longer
// write on the tap: they fill the row under them, and the mint ✓ writes. Walk
// starts chosen, so the commonest answer is still ONE tap — on the ✓.
const chips = await ev(`(() => {
  const ids = ['quick-log-walk', 'quick-log-cycle', 'quick-log-swim', 'quick-log-other']
  return ids.map(i => {
    const n = document.querySelector('[data-testid="' + i + '"]')
    return { id: i, text: n ? n.innerText.replace(/\\s+/g, ' ').trim() : null, on: n ? n.getAttribute('aria-checked') : null }
  })
})()`)
check('4a. all four chips are there', chips.every(c => c.text !== null), chips)
check('4b. ...the three activity chips carry a duration on their face, before the tap',
  chips.slice(0, 3).every(c => /\d+ min/.test(c.text || '')), chips)
check('4c. ...and the blank "what did you do" form is not the default path',
  !/log a walk or other activity/i.test(await ev('document.body.innerText')))
check('4d. ...the caption says a log is not a plan change',
  /logs it for today\. your plan doesn't change\./i.test(await ev('document.body.innerText')))
// ONE CANDIDATE CANNOT TEST A CHOICE: all four chips are read, so "Walk is the
// one chosen" is distinguishable from "every chip is lit".
check('4e. Walk is chosen before any tap, and only Walk',
  chips.map(c => c.on).join(',') === 'true,false,false,false', chips.map(c => c.on))
const row = async () => ev(`(() => {
  const box = document.querySelector('[data-testid="cardio-unplanned"]')
  if (!box) return { found: false, minutes: null, effort: [], lit: false }
  const save = box.querySelector('[data-testid="cardio-save"]')
  return {
    found: true,
    minutes: box.querySelector('input[data-field="minutes"]')?.placeholder ?? null,
    effort: [...box.querySelectorAll('[data-effort]')].map(b => b.dataset.effort + ':' + b.getAttribute('aria-checked')),
    lit: !!save && save.className.includes('glow-pulse'),
  }
})()`)
const before = await row()
check('4f. the row under it holds the walk\'s own minutes, faint, as a set holds its reps',
  before.found && before.minutes === (chips[0].text.match(/(\d+) min/) || [])[1], { before, walk: chips[0].text })
check('4g. ...its effort already chosen, in words — Easy, not a number', before.effort.join(',') === 'easy:true,steady:false,hard:false', before.effort)
check('4h. ...and the mint ✓ is lit, the one thing asking to be tapped', before.lit === true, before)

await shoot('rest-day-4a')

check('4i. the ✓ is tappable', await tap('[data-testid="cardio-unplanned"] [data-testid="cardio-save"]'))
await wait(900)
const logged = await text('[data-testid="activity-logged"]')
check('4j. ...one tap logs it and reads back what it did', /^Walk · \d+ min · Easy/.test(logged), logged)
check('4k. ...with Undo beside it', /undo/i.test(logged), logged)
// THE FIGURE, NOT THE WORDS: what the tap stored. An untouched chip keeps the
// RPE the chips always wrote (4), so the new look changed nothing in the record.
const stored = await ev(`(window.__fakeDb?.cardio_logs ?? []).map(r => r.activity_name + ':' + r.duration_minutes + ':' + r.intensity_rpe)`)
check('4l. ...and the store holds exactly one walk at the chip\'s minutes and RPE 4', stored.length === 1 && new RegExp('^Walk:' + before.minutes + ':4$').test(stored[0]), stored)
const after = await row()
check('4m. after a save NOTHING is chosen, so a second tap cannot log the same walk twice',
  (await ev(`[...document.querySelectorAll('[data-testid^="quick-log-"]')].every(n => n.getAttribute('aria-checked') === 'false')`)) === true && after.lit === false,
  after)
check('4n. ...and the question moves on, because something is logged now', /did anything else\?/i.test(await ev('document.body.innerText')))
await shoot('rest-day-4a-logged')

// IT IS STILL SAVED WHEN YOU COME BACK. The old "logged" was component state
// and a tab change forgot it; a set reads back from its logs and so does this.
await send('Page.navigate', { url: `${BASE}&today=${restDay?.date ?? ''}#/tab/home` })
await wait(2500)
await send('Page.navigate', { url: `${BASE}&today=${restDay?.date ?? ''}#/tab/exercise` })
await wait(3500)
const back = await text('[data-testid="activity-logged"]')
check('4o. leaving and coming back, the walk still reads back', /^Walk · \d+ min · Easy/.test(back), back)

const undone = await tap('[data-testid="activity-logged"] button')
check('4p. Undo is reachable', undone === true)
await wait(1200)
const afterUndo = await ev(`(window.__fakeDb?.cardio_logs ?? []).length`)
check('4q. ...it really deletes the log', afterUndo === 0, afterUndo)
check('4r. ...and puts the row back with Walk chosen again', (await ev(`document.querySelector('[data-testid="quick-log-walk"]')?.getAttribute('aria-checked')`)) === 'true')

console.log('\n5. "Other" names it, in the same row\n')
await tap('[data-testid="quick-log-other"]')
await wait(500)
const form = await ev(`(() => {
  const box = document.querySelector('[data-testid="activity-quick-log"]')
  if (!box) return { inputs: [], lit: false }
  const save = box.querySelector('[data-testid="cardio-save"]')
  return {
    inputs: [...box.querySelectorAll('input')].map(i => i.dataset.field),
    labels: [...box.querySelectorAll('input')].map(i => i.getAttribute('aria-label')),
    effort: [...box.querySelectorAll('[data-effort]')].map(b => b.getAttribute('aria-checked')),
    lit: !!save && save.className.includes('glow-pulse'),
  }
})()`)
// The optional distance box joined the same row on 22 Oct 2026 (Sam's run: "a proper field").
check('5a. it opens a name box above the same row', (form.inputs || []).join(',') === 'activity,minutes,distance', form)
// TWO ROWS MUST NOT SHARE ONE SPOKEN NAME: the What-happened sheet has its own
// "Activity" and "Minutes" fields, so these say whose they are.
check('5a2. ...each named for what it is, not a bare "Minutes"', !(form.labels || []).includes('Minutes') && !(form.labels || []).includes('Activity') && !(form.labels || []).includes('Distance') && (form.labels || []).length === 3, form.labels)
check('5b. ...with no effort chosen — the app cannot know how a class felt', (form.effort || []).every(v => v === 'false') && form.lit === false, form)
const type = async (sel, value) => ev(`(() => {
  const n = document.querySelector(${JSON.stringify(sel)})
  if (!n) return false
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  set.call(n, ${JSON.stringify(value)})
  n.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
await tap('[data-testid="activity-quick-log"] [data-testid="cardio-save"]')
await wait(300)
check('5c. a ✓ with nothing filled in says what is missing, like a set row', /name what you did/i.test(await text('[data-testid="activity-quick-log"]')))
await type('[data-testid="activity-quick-log"] input[data-field="activity"]', 'Rowing')
await type('[data-testid="activity-quick-log"] input[data-field="minutes"]', '20')
await tap('[data-testid="activity-quick-log"] [data-effort="hard"]')
await wait(300)
await tap('[data-testid="activity-quick-log"] [data-testid="cardio-save"]')
await wait(900)
check('5d. ...and logs what was typed, at the effort chosen', /Rowing · 20 min · Hard/.test(await text('[data-testid="activity-logged"]')), await text('[data-testid="activity-logged"]'))
const storedOther = await ev(`(window.__fakeDb?.cardio_logs ?? []).map(r => r.activity_name + ':' + r.duration_minutes + ':' + r.intensity_rpe)`)
check('5e. ...stored as Hard\'s RPE, 7', storedOther.join(',') === 'Rowing:20:7', storedOther)
await shoot('rest-day-4a-other')

// A SECOND LOG IN A ROW. The first save changes the card's question and so
// rebuilds the row, which resets it for free; a save when something is ALREADY
// logged does not, and the reset has to be the row's own. Found by mutation:
// removing it passed every check above.
await tap('[data-testid="quick-log-cycle"]')
await wait(300)
await tap('[data-testid="activity-quick-log"] [data-testid="cardio-save"]')
await wait(900)
const third = await ev(`(() => {
  const box = document.querySelector('[data-testid="cardio-unplanned"]')
  const save = box?.querySelector('[data-testid="cardio-save"]')
  return {
    receipts: [...document.querySelectorAll('[data-testid="activity-logged"] [data-testid="cardio-readback"]')].length,
    chosen: [...document.querySelectorAll('[data-testid^="quick-log-"]')].filter(n => n.getAttribute('aria-checked') === 'true').length,
    lit: !!save && save.className.includes('glow-pulse'),
  }
})()`)
check('5f. a second log in a row reads back too', third.receipts === 2, third)
check('5g. ...and leaves nothing chosen and the ✓ dark, so a double tap cannot log it twice', third.chosen === 0 && third.lit === false, third)

console.log('\n6. The plan actions still do what they did\n')
await send('Page.navigate', { url: `${BASE}&today=${restDay?.date ?? ''}#/tab/exercise` })
await wait(3500)
await tap('[data-testid="train-anyway"]')
await wait(600)
const picker = await ev(`(() => {
  const box = document.querySelector('[data-testid="change-the-plan"]')
  if (!box) return { buttons: [] }
  return { buttons: [...box.querySelectorAll('button')].map(b => (b.textContent || '').trim()).filter(Boolean) }
})()`)
// Each chip names the day AND its session since run 5 (11 Oct 2026, M45):
// "Wednesday · Upper Pull & Core", not a bare "Wednesday".
check('6a. "Train anyway" opens the day picker in place, each chip naming its session',
  (picker.buttons || []).some(b => /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) · \S/.test(b)), picker.buttons)

await send('Page.navigate', { url: `${BASE}&today=${restDay?.date ?? ''}#/tab/exercise` })
await wait(3500)
await tap('[data-testid="make-cardio-day"]')
await wait(900)
const sheet = await text('[data-testid="add-cardio"]')
check('6b. the cardio row opens the standing-session form', sheet.length > 0, sheet.slice(0, 120))
check('6c. ...which still states the scope inside itself too', /rest of this block/i.test(sheet), sheet.slice(0, 200))
await shoot('rest-day-4a-cardio')

// ---------------------------------------------------------------------------
// 8. THE ACTIVE RECOVERY CARD WITH A SUGGESTION: ONE ROW AT REST.
// Ashley, 27 Sep 2026, from her phone: "minutes and how hard are duplicated".
// The Suggested cardio row sat above "Did you move today?", whose entry drew
// a second Minutes / How hard row with nothing chosen: a row that could log
// nothing. A different card from the one above (an EMPTY row, not a missing
// one), so it gets its own day from the page and asserts it found one.
// Every check runs every time, on a null-safe subject.
// ---------------------------------------------------------------------------
console.log('\n8. A suggested session and "did you move today?" do not both draw a row\n')
await send('Page.navigate', { url: `${BASE}#/tab/exercise` })
await wait(3500)
const suggested = await ev('window.__suggestedCardioDay ?? null')
check('8a. the fixture has an empty day carrying a suggestion — the card in the report', !!suggested && !!suggested.date, suggested)
await send('Page.navigate', { url: `${BASE}&today=${suggested?.date ?? ''}#/tab/exercise` })
await wait(4000)
const rowsOnCard = () => ev(`(() => {
  // The card is the nearest box holding BOTH the suggestion and the chips.
  let card = document.querySelector('[data-testid="activity-quick-log"]')
  while (card && !card.querySelector('[data-testid="cardio-planned"]')) card = card.parentElement
  if (!card) return { found: false, minutes: -1, saves: -1, headers: -1, label: '', chips: [], lit: 0, receipts: 0 }
  const planned = card.querySelector('[data-testid="cardio-planned"]')
  const unplanned = card.querySelector('[data-testid="cardio-unplanned"]')
  return {
    found: true,
    label: (planned?.innerText || '').split('\\n')[0].trim(),
    banner: (card.querySelector('[data-testid="optional-banner"]')?.innerText || '').replace(/\\s+/g, ' ').trim(),
    minutes: card.querySelectorAll('input[data-field="minutes"]').length,
    saves: card.querySelectorAll('[data-testid="cardio-save"]').length,
    headers: [...card.querySelectorAll('span')].filter(s => s.textContent.trim() === 'How hard').length,
    unplannedRows: unplanned ? unplanned.querySelectorAll('input[data-field="minutes"]').length : -1,
    chips: [...card.querySelectorAll('[data-testid^="quick-log-"]')].map(n => n.textContent.trim().split(/\\d/)[0]),
    lit: [...card.querySelectorAll('[data-testid="cardio-save"]')].filter(b => b.className.includes('glow-pulse')).length,
    receipts: card.querySelectorAll('[data-testid="activity-logged"] [data-testid="cardio-readback"]').length,
  }
})()`)
const atRest = await rowsOnCard()
check('8b. the card holds the optional cardio, under its "Optional · rest day" banner, and the chips', atRest.found && /^Optional · rest day/.test(atRest.banner ?? ''), atRest)
check('8c. THE DEFECT: one Minutes box, one "How hard" and one ✓ on the card, not two',
  atRest.minutes === 1 && atRest.headers === 1 && atRest.saves === 1, atRest)
check('8d. ...the one being the suggestion\'s: "did you move today?" draws no row until something is chosen', atRest.unplannedRows === 0, atRest)
check('8e. ...while every chip is still offered', ['Walk', 'Cycle', 'Swim', 'Other'].every(c => atRest.chips.includes(c)), atRest.chips)
await shoot('rest-day-8-suggested-at-rest')
await tap('[data-testid="quick-log-walk"]')
await wait(400)
const picked = await rowsOnCard()
check('8f. choosing Walk brings its row, lit, under the chips', picked.unplannedRows === 1 && picked.minutes === 2 && picked.lit === 2, picked)
await shoot('rest-day-8-suggested-walk')
await tap('[data-testid="cardio-unplanned"] [data-testid="cardio-save"]')
await wait(900)
const afterLog = await rowsOnCard()
check('8g. the ✓ logs the walk and it reads back', afterLog.receipts === 1, afterLog)
check('8h. ...and the second row goes away again, back to the suggestion\'s alone', afterLog.unplannedRows === 0 && afterLog.minutes === 1, afterLog)

// 10. BORROWING A SESSION KEEPS TODAY'S NAME (user test 8 Oct 2026, finding 16: it read "TODAY ·
// WEDNESDAY — borrowed from Thursday" on a Thursday). The picker's chips name the day borrowed FROM.
console.log('\n10. Train anyway: today stays today, the session says whose it is\n')
await send('Page.navigate', { url: `${BASE}&today=${restDay?.date ?? ''}&n=borrow#/tab/exercise` })
await wait(4000)
await tap('[data-testid="train-anyway"]')
await wait(500)
const borrowedFrom = await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) · /.test((x.textContent || '').trim())); if (!b) return null; const d = b.textContent.trim().split(' · ')[0]; b.click(); return d })()`)
await wait(1500)
const todayName = new Date(`${restDay?.date ?? '2026-09-17'}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' })
const heading = await ev(`(() => { const s = [...document.querySelectorAll('span')].find(x => /^Today · /.test((x.textContent || '').trim())); return s ? s.textContent.trim() : null })()`)
const whose = await text('[data-testid="borrowed-from"]')
check('10a. a day was borrowed from the picker', !!borrowedFrom, borrowedFrom)
check('10b. the heading still names TODAY', heading === `Today · ${todayName}`, { heading, todayName })
check('10c. ...and the session is named as the borrowed day\'s', whose === `${borrowedFrom}'s session`, { whose, borrowedFrom })
await shoot('rest-day-borrowed')

// 11. ANOTHER DAY'S OPTIONAL CARDIO IS THE DAY'S OWN CARD (his report 25 Nov 2026, a future Saturday: "Why do rest
// days look like this. The optional rest day exercises should be loggable like other exercises"). It was one grey
// sentence. Opened from the day before, the row shows what to do and when it can be logged (a training day's
// exercises are read-only before their day too); opened from the day after, the same row logs to THAT day.
console.log('\n11. A recovery day opened from another day shows its cardio as a row, and logs it on a past day\n')
const shiftDay = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const recDate = suggested?.date ?? '2000-01-01'
const recName = new Date(`${recDate}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' })
const peekCard = () => ev(`(() => {
  const card = document.querySelector('[data-testid="peek-recovery-day"]')
  const back = card ? card.querySelector('[data-testid="peek-back-today"]') : null
  const r = back ? back.getBoundingClientRect() : null
  return {
    card: !!card,
    oldSentence: !!document.querySelector('[data-testid="peek-rest-day"]'),
    banner: (card?.querySelector('[data-testid="optional-banner"]')?.innerText ?? '').replace(/\\s+/g, ' ').trim(),
    bannerFirst: !!card && !!card.querySelector('[data-testid="optional-banner"]') && !!card.querySelector('[data-testid="activity-day-title"]') && !!(card.querySelector('[data-testid="optional-banner"]').compareDocumentPosition(card.querySelector('[data-testid="activity-day-title"]')) & Node.DOCUMENT_POSITION_FOLLOWING),
    kicker: (card?.querySelector('[data-testid="planned-hero-kicker"]')?.textContent ?? '').trim(),
    title: (card?.querySelector('[data-testid="activity-day-title"]')?.textContent ?? '').trim(),
    time: (card?.querySelector('[data-testid="planned-stat-time"]')?.innerText ?? '').replace(/\\s+/g, ' ').trim(),
    effort: (card?.querySelector('[data-testid="planned-stat-effort"]')?.innerText ?? '').replace(/\\s+/g, ' ').trim(),
    start: card ? [...card.querySelectorAll('button')].filter(b => /^Start/.test((b.textContent || '').trim())).length : -1,
    note: (card?.querySelector('[data-testid="cardio-preview-note"]')?.textContent ?? '').trim(),
    minutes: card ? card.querySelectorAll('input[data-field="minutes"]').length : -1,
    saves: card ? card.querySelectorAll('[data-testid="cardio-save"]').length : -1,
    lit: card ? [...card.querySelectorAll('[data-testid="cardio-save"]')].filter(b => b.className.includes('glow-pulse')).length : -1,
    readback: (card?.querySelector('[data-testid="cardio-readback"]')?.innerText ?? '').replace(/\\s+/g, ' ').trim(),
    backH: r ? Math.round(r.height) : 0,
    inView: r ? r.top >= 0 && r.bottom <= innerHeight + 400 : false,
  }
})()`)
const head = (suggested?.activity ?? '###').split(' — ')[0]
await send('Page.navigate', { url: `${BASE}&today=${shiftDay(recDate, -1)}&n=peek-ahead#/tab/exercise` })
await wait(4000)
await tap(`[data-strip-date="${recDate}"]`)
await wait(900)
const peekAhead = await peekCard()
check('11a. the day before: tapping the recovery day opens its card, not the old sentence', peekAhead.card && !peekAhead.oldSentence, peekAhead)
check('11b. ...drawn as a session: the "Optional · rest day" banner FIRST, the day, the name, its minutes and effort as figures', /^Optional · rest day/.test(peekAhead.banner) && peekAhead.bannerFirst && peekAhead.kicker === recName && peekAhead.title === head.split(' (')[0] && /^\d+ min Time$/i.test(peekAhead.time) && /^(Easy|Steady|Hard) Effort$/i.test(peekAhead.effort), { peekAhead, head })
check(`11c. ...and a day to come is not logged ahead: no Start, no boxes, and it says "You can log it on ${recName}."`, peekAhead.start === 0 && peekAhead.minutes === 0 && peekAhead.saves === 0 && peekAhead.note === `You can log it on ${recName}.`, peekAhead)
check('11d. ...with a 44px way back to today', peekAhead.backH >= 44, peekAhead)
await ev('window.scrollTo(0, 0)')
await shoot('rest-day-11-peek-ahead')

const logsBefore = await ev(`(window.__fakeDb?.cardio_logs ?? []).length`)
await send('Page.navigate', { url: `${BASE}&today=${shiftDay(recDate, 1)}&n=peek-past#/tab/exercise` })
await wait(4000)
// The strip starts at today (his 15 Nov ruling); yesterday is one page back.
await tap('[data-testid="strip-prev"]')
await wait(700)
await tap(`[data-strip-date="${recDate}"]`)
await wait(900)
const past = await peekCard()
check('11e. the day after: the same card, with one Minutes box and one ✓ (its effort already the plan\'s) and no Start (it is over)', past.card && /^Optional · rest day/.test(past.banner) && past.minutes === 1 && past.saves === 1 && past.lit === 1 && past.start === 0 && !past.note, past)
await ev('window.scrollTo(0, 0)')
await shoot('rest-day-11-peek-past')
await tap('[data-testid="peek-recovery-day"] [data-testid="cardio-save"]')
await wait(1200)
const pastAfter = await peekCard()
const written = await ev(`(window.__fakeDb?.cardio_logs ?? []).map(r => ({ date: r.date, activity: r.activity_name, minutes: r.duration_minutes }))`)
const mine = (written ?? []).filter(r => r.activity === suggested?.activity)
check('11f. the ✓ logs it and the row reads it back, boxes gone', / · \d+ min · (Easy|Steady|Hard)/.test(pastAfter.readback) && pastAfter.minutes === 0, pastAfter)
check(`11g. ...written to ${recDate}, the day it belongs to, not to today`, mine.length === 1 && mine[0].date === recDate, { written, logsBefore, recDate })
await shoot('rest-day-11-peek-past-logged')

const errs = await ev(`(window.__errors ?? []).length`)
// 12. "TRAIN ANYWAY" ON A RECOVERY DAY TOO, WITH THE REASON FIRST (his ruling 28 Nov 2026, "advise, then allow"). It
// lived on the plain rest day's card alone; a scheduled recovery or cardio day had no way to lift.
console.log('\n12. Train anyway on a recovery day, the reason above the choices\n')
await send('Page.navigate', { url: `${BASE}&today=${suggested?.date ?? ''}&n=recovery-train#/tab/exercise` })
await wait(4000)
check('12a. the recovery day\'s card offers "Train anyway"', !!(await ev(`!!document.querySelector('[data-testid="train-anyway"]')`)))
await tap('[data-testid="train-anyway"]')
await wait(600)
const pick12 = await ev(`(() => { const p = document.querySelector('[data-testid="train-anyway-picker"]'); if (!p) return null;
  const a = p.querySelector('[data-testid="train-anyway-advice"]'); const o = [...p.querySelectorAll('[data-testid="train-anyway-option"]')];
  return { advice: a ? a.innerText.trim() : '', options: o.map(b => b.textContent.trim()), adviceFirst: !!a && !!o[0] && !!(a.compareDocumentPosition(o[0]) & Node.DOCUMENT_POSITION_FOLLOWING), h: o.map(b => Math.round(b.getBoundingClientRect().height)) } })()`)
check('12b. opened, it says what training today costs, ABOVE the choices', !!pick12 && /^Today is a planned rest day\. Training is fine if you feel fresh; the cost is less recovery before .+\.$/.test(pick12.advice) && pick12.adviceFirst, pick12)
check('12c. ...and lists the week\'s sessions, each naming its session', (pick12?.options ?? []).length > 0 && pick12.options.every(t => /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) · \S/.test(t)), pick12?.options)
check('12d. ...each a full-size tap', (pick12?.h ?? []).length > 0 && pick12.h.every(h => h >= 44), pick12?.h)
await shoot('rest-day-recovery-train-anyway')
const first12 = (pick12?.options ?? [])[0]?.split(' · ')[0]
await tap('[data-testid="train-anyway-option"]')
await wait(1200)
const whose12 = await text('[data-testid="borrowed-from"]')
check('12e. a tap borrows that session onto the recovery day', !!first12 && whose12 === `${first12}'s session`, { first12, whose12 })

check('9. nothing on the page threw', !errs, errs)

// COUNTED, not written down: a hardcoded total goes stale the first time a
// ---------------------------------------------------------------------------
// 13. AN EXERCISE ADDED ON A REST DAY MAKES IT A TRAINING DAY (advise, then allow, fixes 9 and 11, 28 Nov 2026). It was
// refused ("Make it a training day first") and the card offered no way to add one. The rest day here has NO ROW in
// the plan, the harder case: the add makes one.
// ---------------------------------------------------------------------------
console.log('\n13. Add an exercise on a rest day\n')
// A clean rest day: section 12's "Train anyway" is kept on the phone for that date (borrowed-day.ts), so it is cleared.
await ev(`(() => { try { for (const k of Object.keys(localStorage)) if (k.startsWith('fitplan_borrowed_day_v1:')) localStorage.removeItem(k) } catch {} })()`)
await send('Page.navigate', { url: `${BASE}&today=${restDay?.date ?? ''}&load=13#/tab/exercise` })
await wait(3500)
check('13a. the rest day card offers "Add an exercise", saying it makes the day a training day', /Add an exercise\s*Makes \w+ a training day/.test(await text('[data-testid="rest-add-exercise"]')), await text('[data-testid="rest-add-exercise"]'))
await tap('[data-testid="rest-add-exercise"]'); await wait(900)
check('13b. ...it opens the add sheet', await ev(`!!document.querySelector('[data-testid="add-exercise-sheet"]')`))
await ev(`(() => { const t = document.querySelector('[data-testid="add-exercise-search"]'); if (!t) return; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(t, 'goblet'); t.dispatchEvent(new Event('input', { bubbles: true })) })()`)
await wait(900)
const pick13 = await ev(`[...document.querySelectorAll('[data-add-candidate]')].find(b => !b.disabled)?.getAttribute('data-add-candidate') ?? null`)
if (pick13) await tap(`[data-add-candidate=${JSON.stringify(pick13)}]`)
await wait(900)
const note13 = await text('[data-testid="add-day-note"]')
check('13c. the card says first that the rest day becomes a training day, and the cost', /^\w+ is a rest day, so this makes it a training day this week\. That's fine if you're recovering well/.test(note13), { pick13, note13 })
await shoot('rest-day-add-exercise')
await tap('[data-scope="today"]'); await wait(2000)
const rows13 = await ev(`[...document.querySelectorAll('[data-exercise-name]')].map(n => n.getAttribute('data-exercise-name'))`)
check('13d. ...and today is a training day holding it', Array.isArray(rows13) && rows13.includes(pick13), { pick13, rows13 })
check('13e. ...with no rest day card left', !(await ev(`!!document.querySelector('[data-testid="rest-add-exercise"]')`)))

// check is added, and the mutation harness relies on this number being real.
console.log(`\n${ran} checks ran.`)
console.log(failures === 0 ? '\nThe rest day has one job, and its plan actions say what they reach.\n' : `\n${failures} rest-day screen check(s) failed.\n`)
ws.close(); chrome.kill(); server.close()
process.exit(failures === 0 ? 0 : 1)
