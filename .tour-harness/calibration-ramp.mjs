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
  // L3: a typed set 1 re-works the build-up (liveRamp), and the cue names the rows then on screen. Set 1 typed at one
  // plate step over the empty bar leaves one row (the bar) under it, so the words become "the empty bar first".
  // From two rows, set 1 just over the bar leaves one; from one row (the bar), set 1 AT the bar leaves none (a row is kept
  // only under the working weight), and the cue becomes the plain set-1 line.
  const fromTwo = /the empty bar, then one step between/.test(light?.cue ?? ''), fromOne = /the empty bar first\./.test(light?.cue ?? '')
  if (fromTwo || fromOne) {
    const typed = await ev(`(() => {
      const cue = [...document.querySelectorAll('[data-testid="calibration-cue"]')].find(c => /^Build up to set 1 at about /.test(c.textContent.trim()))
      let sec = cue; for (let i = 0; i < 20 && sec && sec.parentElement; i++) { sec = sec.parentElement; if (sec.querySelector('input[id^="setgrid-weight-"]') && /main lift/i.test(sec.innerText)) break }
      const box = sec && sec.querySelector('input[id^="setgrid-weight-"][id$="-s1"]')
      if (!box) return null
      const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      box.focus(); set.call(box, ${JSON.stringify(fromTwo ? '22.5' : '20')}); box.dispatchEvent(new Event('input', { bubbles: true }))
      return true })()`)
    await wait(1200)
    const after = await ev(`(() => {
      const cue = [...document.querySelectorAll('[data-testid="calibration-cue"]')].find(c => /^Build up to set 1 at about |^Set 1 finds your weight/.test(c.textContent.trim()))
      if (!cue) return null; let sec = cue
      for (let i = 0; i < 20 && sec.parentElement; i++) { sec = sec.parentElement; if (sec.querySelector('input[id^="setgrid-weight-"]') && /main lift/i.test(sec.innerText)) break }
      return { cue: cue.textContent.trim(), rows: sec.querySelectorAll('[data-testid="warmup-row"]').length } })()`)
    check('19. a typed set 1 re-works the build-up and the cue names the rows then on screen (L3): one row "the empty bar first", none the plain set-1 line',
      !!typed && (fromTwo ? after?.rows === 1 && /the empty bar first\./.test(after?.cue ?? '') : after?.rows === 0 && /^Set 1 finds your weight/.test(after?.cue ?? '')), { fromTwo, typed, after })
    // Leave nothing behind: the typed set 1 is kept as a draft, and the next section stands on the same lift.
    await ev(`(() => { const box = document.querySelector('input[id^="setgrid-weight-"][id$="-s1"]:focus') || document.activeElement
      if (!box || box.tagName !== 'INPUT') return false
      const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      set.call(box, ''); box.dispatchEvent(new Event('input', { bubbles: true })); box.blur(); return true })()`)
    await wait(800)
  } else check('19. fixture: the beginner\'s light lift builds up from the empty bar', false, light?.cue)
}

// A STOOD-DOWN CASE ON SCREEN (the lead's review of 3d32785, H2/H3/L3): the same seeded plan, with a running knee ease-off
// laid over the profile (?kneeease=1). On the testing-week day whose ramp lift loads the knee, the ramp stands down: no
// ramp words on that lift, the testing week's discounted weight (under the printed estimate), the usual build-up, and the
// warm-up chip counting the rows drawn.
console.log('\nWEEK 1 WITH A KNEE EASE-OFF RUNNING (stood down)\n')
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off#/tab/exercise` })
await wait(3000)
const kt = await ev(`window.__kneeRampTarget`)
check('13. the fixture publishes a testing-week day whose ramp lift loads the knee', !!kt && !!kt.calibrationDate && kt.printedKg > 0, kt)
if (kt) {
  const readLift = `(() => {
    const name = ${JSON.stringify(kt?.exercise ?? '')}
    const leaf = [...document.querySelectorAll('*')].find(x => x.children.length === 0 && x.textContent.trim() === name)
    if (!leaf) return null
    let sec = leaf
    for (let i = 0; i < 20 && sec.parentElement; i++) { sec = sec.parentElement; if (sec.querySelector('input[id^="setgrid-weight-"]')) break }
    const head = sec.innerText.split(/START HERE/i)[0]
    const cues = [...sec.querySelectorAll('[data-testid="calibration-cue"]')].map(c => c.textContent.trim())
    const warm = [...sec.querySelectorAll('[data-testid="warmup-row"]')].map(r => { const i = r.querySelector('input[id^="setgrid-weight-"]'); return i ? Number(i.value || i.placeholder) : null })
    sec.scrollIntoView({ block: 'start' })
    return { cues, number: (head.match(/~?\\s*[\\d.]+\\s*kg/) || [''])[0], warm, badge: document.querySelector('[data-testid="warmup-badge"]')?.textContent ?? null } })()`
  const openLift = `(() => { const name = ${JSON.stringify(kt?.exercise ?? '')}
    const leaf = [...document.querySelectorAll('*')].find(x => x.children.length === 0 && x.textContent.trim() === name)
    if (!leaf) return false; let p = leaf
    for (let i = 0; i < 8 && p.parentElement; i++) { p = p.parentElement; if (p.tagName === 'BUTTON' || p.getAttribute('role') === 'button') { p.click(); return true } }
    return false })()`
  // The same day without the ease-off: the ramp, for the comparison.
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&today=${kt.calibrationDate}#/tab/exercise` })
  await wait(4500)
  let plain = await ev(readLift)
  if (!plain || plain.warm.length === 0) { await ev(openLift); await wait(1500); plain = await ev(readLift) }
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&kneeease=1&today=${kt.calibrationDate}#/tab/exercise` })
  await wait(4500)
  let eased = await ev(readLift)
  if (!eased || eased.warm.length === 0) { await ev(openLift); await wait(1500); eased = await ev(readLift) }
  check('14. fixture: without the ease-off that lift carries the ramp\'s words and three rungs', !!plain && plain.cues.some(c => /^Build up to about /.test(c)) && plain.warm.filter(x => x != null).length === 3, plain)
  check('15. with the knee eased, no ramp words on it (stood down, H2: the card\'s own question)', !!eased && !eased.cues.some(c => /Build up to|New block: build up/.test(c)), eased)
  const pk = Number((plain?.number ?? '').match(/[\d.]+/)?.[0]), ek = Number((eased?.number ?? '').match(/[\d.]+/)?.[0])
  // D1 (21 Dec 2026): the ramp is PRINTED at the testing week's price now, so standing down keeps it (it never goes above).
  check('16. its weight is the testing week\'s price the ramp was printed at, never above it (D1: no second discount)', pk > 0 && ek > 0 && ek <= pk, { pk, ek })
  const ew = (eased?.warm ?? []).filter(x => x != null)
  check('17. its build-up is the usual one, every row under the weight it now shows', ew.every(k => k < ek) && ew.join() !== (plain?.warm ?? []).join(), { ew, ek })
  const mins = b => Number((b ?? '').match(/~(\d+) min/)?.[1])
  console.log('      badges', plain?.badge, '|', eased?.badge, '| rows', plain?.warm, eased?.warm)
  check('18. the warm-up chip counts the rows drawn: one row fewer drawn, fewer minutes on the chip (measured: 9 to 8 on this fixture; L3)', mins(eased?.badge) > 0 && ew.length < (plain?.warm ?? []).length && mins(eased?.badge) < mins(plain?.badge), { plain: plain?.badge, eased: eased?.badge })
  await shoot('calibration-ramp-stood-down')
}

// THE LEAD'S RE-REVIEW OF f88f3f0 (B5i). Item 2: a read that has not landed or failed is NOT KNOWN, never "none". The
// running ease-off read fails (?adaptread=fail): the testing-week ramp stands down on screen, at the testing week's discount.
const liftRow = name => `(() => {
  const name = ${JSON.stringify(name)}
  const leaf = [...document.querySelectorAll('*')].find(x => x.children.length === 0 && x.textContent.trim() === name)
  if (!leaf) return null
  let sec = leaf
  for (let i = 0; i < 20 && sec.parentElement; i++) { sec = sec.parentElement; if (sec.querySelector('input[id^="setgrid-weight-"]')) break }
  const head = sec.innerText.split(/START HERE/i)[0]
  const cues = [...sec.querySelectorAll('[data-testid="calibration-cue"]')].map(c => c.textContent.trim())
  sec.scrollIntoView({ block: 'start' })
  return { cues, number: (head.match(/~?\\s*[\\d.]+\\s*kg/) || [''])[0], words: [...document.querySelectorAll('*')].filter(x => x.children.length === 0 && /^(Build up to about |New block: build up)/.test(x.textContent.trim())).length } })()`
const openNamed = name => `(() => { const name = ${JSON.stringify(name)}
  const leaf = [...document.querySelectorAll('*')].find(x => x.children.length === 0 && x.textContent.trim() === name)
  if (!leaf) return false; let p = leaf
  for (let i = 0; i < 8 && p.parentElement; i++) { p = p.parentElement; if (p.tagName === 'BUTTON' || p.getAttribute('role') === 'button') { p.click(); return true } }
  return false })()`
const readOpen = async name => { let r = await ev(liftRow(name)); if (!r || r.cues.length === 0) { await ev(openNamed(name)); await wait(1500); r = await ev(liftRow(name)) } return r }
console.log('\nWEEK 1 WITH THE EASE-OFF READ FAILED (not known: stood down)\n')
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&today=${target.calibrationDate}#/tab/exercise` })
await wait(4500)
const knownRow = await readOpen(target.exercise)
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&adaptread=fail&today=${target.calibrationDate}#/tab/exercise` })
await wait(4500)
const unknownRow = await readOpen(target.exercise)
check('20. fixture: with the read landed the ramp lift carries the ramp\'s words', !!knownRow && knownRow.cues.some(c => /^Build up to about /.test(c)), knownRow)
check('21. the ease-off read FAILED: not known, so no ramp words anywhere on the day (item 2)', !!unknownRow && unknownRow.words === 0 && !unknownRow.cues.some(c => /Build up to about |New block: build up/.test(c)), unknownRow)
const kn = Number((knownRow?.number ?? '').match(/[\d.]+/)?.[0]), un = Number((unknownRow?.number ?? '').match(/[\d.]+/)?.[0])
check('22. ...and its weight is the testing week\'s price, never above the ramp\'s printed weight (D1)', kn > 0 && un > 0 && un <= kn, { kn, un })
await shoot('calibration-ramp-read-failed')

// Item 1: A LIFT AWAY ON ITS OWN. The block-2 ramp lift last trained in week 1 (four weeks), while another lift was trained
// two days before (the whole training never broke): the card eases this one lift, so its ramp stands down. The same lift
// last trained in week 3 (two weeks: the hold band) keeps the ramp: the fact is this lift's own gap.
const bt2 = await (async () => { await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off#/tab/exercise` }); await wait(3000); return ev(`window.__blockRampTarget`) })()
check('23. the fixture publishes a block-2 ramp lift trained in block 1 on the same day', !!bt2 && !!bt2.date && !!bt2.week1 && !!bt2.week3, bt2)
if (bt2) {
  const seed = which => `window.__seedDb = (db, ctx) => {
    const t = ${JSON.stringify(bt2)}
    const add = (name, id, date, sets, kg, reps, tag) => { for (let s = 1; s <= sets; s++) {
      const at = date + 'T10:0' + s + ':00.000Z'
      db.exercise_set_logs.push({ id: 'b5i-' + tag + '-' + s, user_id: ctx.profileId, session_id: 'b5i-' + tag, date, exercise_name: name, exercise_id: id, set_number: s, weight_kg: kg, reps_completed: reps, rpe: 7, is_bodyweight: false, is_warmup: false, drop_index: 0, completed_at: at, created_at: at })
    } }
    const last = t[${JSON.stringify(which)}]
    add(t.exercise, t.exerciseId, last.date, last.sets, last.kg, last.reps, 'ramp')
    add(t.other.name, t.other.id, t.other.date, 3, t.other.kg, t.other.reps, 'other')
  }`
  const withSeed = async (which, flags) => {
    const { result } = await send('Page.addScriptToEvaluateOnNewDocument', { source: seed(which) })
    await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off${flags}&today=${bt2.date}#/tab/exercise` })
    await wait(5000)
    const r = await readOpen(bt2.exercise)
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: result.identifier })
    return r
  }
  const held = await withSeed('week3', '&lb=3')
  check('24. last trained two weeks ago (the hold band): the block ramp HOLDS, "New block: build up" on the lift', !!held && held.cues.some(c => /^New block: build up/.test(c)), held)
  const away = await withSeed('week1', '&lb=1')
  check('25. last trained four weeks ago while other training went on: the card eases THIS lift, so its ramp stands down (item 1)', !!away && !away.cues.some(c => /New block: build up/.test(c)), away)
  await shoot('calibration-ramp-lift-away')
}
finish()
