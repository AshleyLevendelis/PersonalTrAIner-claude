// ---------------------------------------------------------------------------
// MAKE WEDNESDAY A CARDIO DAY, FROM THE SCREEN.
//
// Ashley, 15 Sep 2026: *"I want the app chat to be smart... know when to
// suggest adding a session and when something is mentioned in passing"* — and
// her ruling that the coach offers only when she sounds definite.
//
// The COACH half of that is the model's judgement and cannot be driven from
// here: every turn posts to the deployed chat-gemini and needs credentials a
// cloud session does not have. test:cardio-session holds the parts that are
// code — the hedge refusal, the build-time validation, the prompt rule, what
// gets written — and the coach exam grades the judgement.
//
// THIS DRIVES THE SCREEN HALF, which is a real control a person taps and
// which writes through the SAME executor the coach's Confirm calls. So what
// this proves about the written session is true of both surfaces: the card it
// produces is a real one, on the day, in the week list — the thing Ashley
// said was "empty" before.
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
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', '--remote-debugging-port=9431', '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms))
let t
for (let i = 0; i < 80; i++) {
  try { const l = await fetch('http://127.0.0.1:9431/json/list').then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {}
  await wait(250)
}
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value

let failures = 0
const check = (name, ok, detail) => {
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 320)}` : ''}`) }
}

await send('Page.enable'); await send('Runtime.enable')
await send('Page.addScriptToEvaluateOnNewDocument', { source: OPEN_REST_FOLD_SCRIPT })
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })


// A REST DAY, which is where the control lives. Not today's training day: the
// rest-day card is the screen that has an empty day to fill, and asking the
// page which day is a rest day beats naming a weekday that moves.
const URL_BASE = `http://127.0.0.1:${port}/?tour=off`
await send('Page.navigate', { url: `${URL_BASE}#/tab/exercise` })
await wait(4000)

console.log('\nMAKE A DAY A CARDIO DAY, FROM THE SCREEN\n')

const restDate = await ev(`(() => {
  const t = window.__restDayTarget ?? null
  return t
})()`)
check('0. the fixture has a rest day to fill', !!restDate && !!restDate.date, restDate)
if (!restDate) {
  writeFileSync(new URL('./cardio-session.png', import.meta.url).pathname,
    Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'))
  console.error('\nNo rest day in the fixture — nothing to add to.\n')
  ws.close(); chrome.kill(); server.close(); process.exit(1)
}
console.log(`  rest day: ${restDate.day} (${restDate.date})`)

await send('Page.navigate', { url: `${URL_BASE}&today=${restDate.date}#/tab/exercise` })
await wait(4000)

const clickText = async (re) => ev(`(() => {
  const el = [...document.querySelectorAll('button, [role="button"]')]
    .find(b => ${re}.test((b.textContent || '').trim()))
  if (!el) return false
  el.scrollIntoView({ block: 'center' }); el.click(); return true
})()`)

// 1. THE CONTROL IS THERE AND SAYS WHAT IT DOES.
const opened = await clickText('/^Make .* a cardio day/i')
check('1. the rest day offers to become a cardio day', opened === true)
await wait(600)

const form = await ev(`(() => {
  const box = document.querySelector('[data-testid="add-cardio"]')
  if (!box) return { found: false, body: document.body.innerText.replace(/\\s+/g, ' ').slice(0, 300) }
  return {
    found: true,
    text: box.innerText.replace(/\\s+/g, ' ').trim(),
    inputs: [...box.querySelectorAll('input')].map(i => i.placeholder),
    buttons: [...box.querySelectorAll('button')].map(b => (b.textContent || '').trim()),
  }
})()`)
check('2. it opens a form rather than writing immediately', form.found === true, form)
check('3. ...which says the change reaches the rest of the block, before the tap',
  /rest of this block/i.test(form.text || ''), form.text)
check('4. ...and offers effort in words, not a number between 1 and 10',
  ['Easy', 'Steady', 'Hard'].every(l => (form.buttons || []).includes(l)), form.buttons)

// 2. FILL IT IN AND TAP. React inputs need the native setter or the value is
// set on the DOM node and the component never hears about it.
await ev(`(() => {
  const box = document.querySelector('[data-testid="add-cardio"]')
  const set = (el, v) => {
    const d = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')
    d.set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true }))
  }
  const [activity, mins] = box.querySelectorAll('input')
  set(activity, 'Cycle'); set(mins, '35')
  return true
})()`)
await wait(300)
// SCOPED TO THE FORM. Since 24 Sep 2026 the rest day's own log row carries an
// Easy / Steady / Hard box too, above this one, and a page-wide "first button
// reading Easy" chose that — leaving this form on its default and the day
// planned at Steady. Found by check 7, not by reading.
await ev(`(() => {
  const b = [...document.querySelectorAll('[data-testid="add-cardio"] button')].find(x => (x.textContent || '').trim() === 'Easy')
  if (!b) return false
  b.click(); return true
})()`)
await wait(200)
const tapped = await clickText('/^Add it$/')
check('5. the Add button is reachable and enabled once it is filled in', tapped === true)
await wait(2500)

const after = await ev(`(() => {
  const title = document.querySelector('[data-testid="activity-day-title"]')
  const block = document.querySelector('[data-testid="planned-activity"]')
  let card = block
  for (let i = 0; i < 8 && card && card.parentElement; i++) { card = card.parentElement; if (/rounded/.test(String(card.className))) break }
  card?.scrollIntoView({ block: 'center' })
  return {
    rendered: !!block,
    title: (title?.textContent || '').trim(),
    prescription: block ? block.innerText.replace(/\\s+/g, ' ').trim() : null,
    // THE CARD, not the page. "active recovery" can legitimately appear
    // elsewhere on screen — another day in the week strip, the phase note —
    // and the claim here is about THIS day's own card.
    card: card ? card.innerText.replace(/\\s+/g, ' ').trim() : null,
    body: document.body.innerText.replace(/\\s+/g, ' ').trim(),
  }
})()`)

writeFileSync(new URL('./cardio-session.png', import.meta.url).pathname,
  Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'))

// THE WHOLE COMPLAINT, IN ONE CHECK. Before today this produced a day with
// nothing on it; the card has to be a real one.
check('6. the day is now a session, not an empty card', after.rendered === true, after.body?.slice(0, 260))
check('7. ...naming the activity, the minutes and the effort',
  // Effort in words since 24 Sep 2026: planned at RPE 3 is "Easy". The session card since 25 Nov 2026 says it as
  // the title and two figures: "35 min TIME", "Easy EFFORT".
  /Cycle/.test(after.title || '') && /35 min TIME/.test(after.prescription || '') && /Easy EFFORT/.test(after.prescription || ''),
  after.prescription)
check('8. ...and it introduces itself as the session, not as recovery',
  /Cycle/.test(after.title || '') && !/active recovery/i.test(after.card || ''), { title: after.title, card: after.card?.slice(0, 160) })

// 3. IT REACHED THE WEEK, not just this card.
const week = await ev(`(() => {
  const btn = [...document.querySelectorAll('button, [role="button"]')].find(b => /full program|see the whole program|browse/i.test((b.textContent || '').trim()))
  if (btn) btn.click()
  return new Promise(res => setTimeout(() => res(document.body.innerText.replace(/\\s+/g, ' ').trim()), 1400))
})()`)
check('9. the week list shows it too, in the same words',
  /Cycle[^]{0,20}35 min/i.test(week || ''), (week || '').slice(0, 400))

// 4. A REST DAY THE PLAN KEEPS NO ROW FOR (the chat walk of 18 Nov 2026). The day above has an empty ROW; most rest
// days have none, and the write used to answer "I couldn't find Saturday on your plan" for those. Same steps, on the
// weekday the plan omits. A fresh load, so nothing from the first pass is on screen. A SWIM, not a run: a run on the
// plan is held to 10% over his longest logged run (the running rule), which is right and is not what this checks.
const noRow = await ev('window.__noRowDay ?? null')
check('11. the fixture has a rest day with no plan row', !!noRow && !!noRow.date, noRow)
await send('Page.navigate', { url: `${URL_BASE}&pass=2&today=${noRow?.date ?? ''}#/tab/exercise` })
await wait(4000)
const opened2 = await clickText('/^Make .* a cardio day/i')
check('12. that day offers to become a cardio day too', opened2 === true)
await wait(600)
await ev(`(() => {
  const box = document.querySelector('[data-testid="add-cardio"]')
  if (!box) return false
  const set = (el, v) => {
    const d = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')
    d.set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true }))
  }
  const [activity, mins] = box.querySelectorAll('input')
  set(activity, 'Swim'); set(mins, '30')
  const b = [...box.querySelectorAll('button')].find(x => (x.textContent || '').trim() === 'Steady')
  if (b) b.click()
  return true
})()`)
await wait(300)
const tapped2 = await clickText('/^Add it$/')
await wait(2500)
const after2 = await ev(`(() => {
  const block = document.querySelector('[data-testid="planned-activity"]')
  const title = document.querySelector('[data-testid="activity-day-title"]')
  block?.scrollIntoView({ block: 'center' })
  return {
    rendered: !!block,
    title: (title?.textContent || '').trim(),
    prescription: block ? block.innerText.replace(/\\s+/g, ' ').trim() : null,
    body: document.body.innerText.replace(/\\s+/g, ' ').trim(),
  }
})()`)
writeFileSync(new URL('./cardio-session-norow.png', import.meta.url).pathname,
  Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'))
check('13. the Add button was there to tap', tapped2 === true)
check('14. the day with no row is now a session', after2.rendered === true && /Swim/.test(after2.title || '') && /30 min TIME/.test(after2.prescription || '') && /Steady EFFORT/.test(after2.prescription || ''), { p: after2.prescription, body: after2.body?.slice(0, 260) })
check('15. ...and nothing on the page says the day could not be found', !/couldn.t find/i.test(after2.body || ''), (after2.body || '').match(/[^.]*couldn.t find[^.]*/i)?.[0])

const err = await ev('window.__err ?? null')
check('10. no uncaught error on the page', err === null, err)

console.log(failures === 0
  ? '\nA day you make a cardio day is a real session, on the card and in the week.\n'
  : `\n${failures} check(s) FAILED.\n`)
ws.close(); chrome.kill(); server.close()
process.exit(failures === 0 ? 0 : 1)
