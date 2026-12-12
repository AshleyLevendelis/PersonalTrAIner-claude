// ---------------------------------------------------------------------------
// THE FIRST-SESSION CALIBRATION RAMP ON THE SCREEN (Builder B5g, 12 Dec 2026; calibration-ramp.ts, docs/plans/b5-batch2.md
// D). The half no source check can hold: on a real mount at phone width, in the plan's testing week, a main lift's card
// says the ramp's words ("Build up to about X for N reps, 2 or 3 left in the tank"), the X it names is the number on the
// row, its build-up is the ramp's three rows under that number and climbing, and the same weekday in week 2 says none of
// it. Today is pinned to the testing week's occurrence of a day the page publishes (window.__rampTarget); nothing here
// names a weekday or an exercise.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'
const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => { const p = q.url.split('?')[0]; const f = join(DIST, p === '/' ? '/.tour-harness/real.html' : p); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, r)); const port = server.address().port
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', '--remote-debugging-port=9473', '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms)); let t
for (let i = 0; i < 80; i++) { try { const l = await fetch('http://127.0.0.1:9473/json/list').then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {} await wait(250) }
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
const shoot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64')) }
await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
// ASK THE PAGE WHICH DAY (real.tsx publishes a day whose session holds a ramped, loaded lift, by the screen's own
// predicate), never a weekday or a lift named here.
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off#/tab/exercise` })
await wait(3000)
const target = await ev(`window.__rampTarget`)

let failures = 0
const check = (name, ok, detail) => {
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const finish = () => { ws.close(); chrome.kill(); server.close(); console.log(failures ? `\n${failures} failed` : '\nall passed'); process.exit(failures ? 1 : 0) }
check('0. the fixture publishes a day with a ramped, loaded lift', !!target && !!target.calibrationDate, target)
if (!target) finish()

// THE ROW CARRYING THE RAMP'S CUE, found by its words (the cue is the ramp's own; calibration-ramp.ts rampCueFor).
const RAMP_ROW = `(() => {
  const cue = [...document.querySelectorAll('[data-testid="calibration-cue"]')].find(c => /^Build up to about /.test(c.textContent.trim()))
  if (!cue) return null; let p = cue
  // The whole row: its grid AND its header (the "Main lift" label and the printed weight).
  for (let i = 0; i < 20 && p.parentElement; i++) { p = p.parentElement; if (p.querySelector('input[id^="setgrid-weight-"]') && /main lift/i.test(p.innerText)) return p }
  return null })()`
// Open the MAIN LIFT's row: the leaf after its "MAIN LIFT" label is its name, and the row opens from the nearest button.
const expandMain = `(() => {
  const label = [...document.querySelectorAll('*')].find(x => x.children.length === 0 && /^main lift$/i.test(x.textContent.trim()))
  if (!label) return null
  let p = label
  for (let i = 0; i < 8 && p.parentElement; i++) { p = p.parentElement; if (p.tagName === 'BUTTON' || p.getAttribute('role') === 'button') { p.click(); return true } }
  const b = label.parentElement && label.parentElement.querySelector('button'); if (b) { b.click(); return true }
  return false })()`

console.log(`\nWEEK 1 (the testing week): ${target.day} ${target.calibrationDate}\n`)
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&today=${target.calibrationDate}#/tab/exercise` })
await wait(4500)
const cueBefore = await ev(`[...document.querySelectorAll('[data-testid="calibration-cue"]')].map(c => c.textContent.trim())`)
const opened = (await ev(`!!${RAMP_ROW}`)) || (await ev(expandMain))
await wait(1500)
const row = await ev(`(() => { const sec = ${RAMP_ROW}; if (!sec) return null
  const cue = [...sec.querySelectorAll('[data-testid="calibration-cue"]')].map(c => c.textContent.trim()).find(t => /^Build up/.test(t))
  // The row's printed weight: its header, above the "START HERE" line (where the cue and the start chip sit).
  const head = sec.innerText.split(/START HERE/i)[0].split(/main lift/i).pop()
  const num = { textContent: (head.match(/~?\\s*[\\d.]+\\s*kg/) || [''])[0] }
  const warm = [...sec.querySelectorAll('[data-testid="warmup-row"]')].map(r => { const i = r.querySelector('input[id^="setgrid-weight-"]'); return i ? Number(i.value || i.placeholder) : null })
  sec.scrollIntoView({ block: 'start' })
  return { cue, number: num ? num.textContent.trim() : null, warm, text: sec.innerText.slice(0, 300) } })()`)
check('1. a main lift in the testing week carries the ramp\'s words', !!row?.cue, { opened, row, cueBefore })
const aim = Number((row?.cue ?? '').match(/about ~?([\d.]+)/)?.[1])
const shown = Number((row?.number ?? '').match(/[\d.]+/)?.[0])
check('2. the weight the words aim at is the number on the row (one number, not two)', aim > 0 && aim === shown, { aim, shown, number: row?.number })
const weekNote = await ev(`document.body.innerText`)
check('2b. the week\'s note no longer calls every load light; it says the main lift builds up', !/Loads start deliberately light/.test(weekNote) && /Main lifts build up in the session/.test(weekNote))
check('3. the words keep his band: reps left in the tank, never "max" or "failure"', /2 or 3 left in the tank/.test(row?.cue ?? '') && !/\bmax|failure/i.test(row?.cue ?? ''), row?.cue)
const warm = (row?.warm ?? []).filter(x => x != null)
check('4. its build-up is the ramp: three sets, climbing, every one under the aim', warm.length === 3 && warm.every((k, i) => i === 0 || k > warm[i - 1]) && warm.every(k => k < aim), warm)
check('5. the first rung is light (no more than half the aim) and the last within a step of 80%', warm.length === 3 && warm[0] <= aim * 0.5 && Math.abs(warm[2] - aim * 0.8) <= Math.max(2.5, aim * 0.06), { warm, aim })
const nudge = await ev(`(() => { const all = [...document.querySelectorAll('*')].filter(x => x.children.length === 0 && /^Build up to about /.test(x.textContent.trim())); return all.length })()`)
check('6. the session\'s nudge above the list says the same words (one string, two places)', nudge >= 2, nudge)
await shoot('calibration-ramp-week1')

console.log(`\nWEEK 2, the same weekday: ${target.date}\n`)
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&today=${target.date}#/tab/exercise` })
await wait(4500)
await ev(expandMain); await wait(1500)
const week2 = await ev(`[...document.querySelectorAll('*')].filter(x => x.children.length === 0 && /Build up to about |New block: build up/.test(x.textContent.trim())).length`)
check('7. a week-2 session (no test, mid-block) says none of the ramp\'s words', week2 === 0, week2)

// THE LIGHT RAMP (the lead's ruling, 12 Dec 2026): the same seeded plan at beginner level (&exp=beginner). Its main lift
// builds up from the empty bar in two rungs to the testing week's own, lighter weight, with the "stop early" line.
console.log('\nWEEK 1 AT BEGINNER LEVEL\n')
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&exp=beginner#/tab/exercise` })
await wait(3000)
const bt = await ev(`window.__rampTarget`)
check('8. the beginner fixture publishes a day with a ramped, loaded lift', !!bt && !!bt.calibrationDate, bt)
if (bt) {
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&exp=beginner&today=${bt.calibrationDate}#/tab/exercise` })
  await wait(4500)
  await ev(expandMain); await wait(1500)
  const light = await ev(`(() => {
    const cue = [...document.querySelectorAll('[data-testid="calibration-cue"]')].find(c => /^Build up to set 1 at about /.test(c.textContent.trim()))
    if (!cue) return null; let sec = cue
    for (let i = 0; i < 20 && sec.parentElement; i++) { sec = sec.parentElement; if (sec.querySelector('input[id^="setgrid-weight-"]') && /main lift/i.test(sec.innerText)) break }
    const head = sec.innerText.split(/START HERE/i)[0].split(/main lift/i).pop()
    const warm = [...sec.querySelectorAll('[data-testid="warmup-row"]')].map(r => { const i = r.querySelector('input[id^="setgrid-weight-"]'); return i ? Number(i.value || i.placeholder) : null })
    sec.scrollIntoView({ block: 'start' })
    return { cue: cue.textContent.trim(), number: (head.match(/~?\\s*[\\d.]+\\s*kg/) || [''])[0], warm } })()`)
  check('9. a beginner\'s main lift carries the light ramp\'s words: "stop the build-up early", no reps-left claim',
    !!light && /Stop the build-up early if it feels heavy/.test(light.cue) && !/left in the tank|\bmax|failure/i.test(light.cue), light)
  const laim = Number((light?.cue ?? '').match(/about ~?([\d.]+)/)?.[1]), lshown = Number((light?.number ?? '').match(/[\d.]+/)?.[0])
  check('10. its aim is the number on the row', laim > 0 && laim === lshown, { laim, lshown })
  const lw = (light?.warm ?? []).filter(x => x != null)
  check('11. two light rungs under it, climbing (the first the empty bar where it says so)', lw.length >= 1 && lw.length <= 2 && lw.every((k, i) => i === 0 || k > lw[i - 1]) && lw.every(k => k < laim)
    && (!/the empty bar/.test(light?.cue ?? '') || lw[0] <= 20), { lw, laim, cue: light?.cue })
  check('12. the words name only the rows on screen ("one step between" only over two rows)', /one step between/.test(light?.cue ?? '') === (lw.length === 2), { lw, cue: light?.cue })
  await shoot('calibration-ramp-beginner')
}
finish()
