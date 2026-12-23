// ---------------------------------------------------------------------------
// THE TRAINING SCREENS, AS THE WHOLE-APP QA WALK FOUND THEM (7 Nov 2026, Ashley: "I want you to test and fix").
// Each section pins one defect the walk found and this build fixed, on the real screens at 390px.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'

const DIST = new URL('./dist/', import.meta.url).pathname
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((req, res) => {
  const p = req.url.split('?')[0]
  const f = join(DIST, p === '/' ? '/.tour-harness/real.html' : p)
  if (!existsSync(f)) { res.writeHead(404); res.end('nf'); return }
  res.writeHead(200, { 'Content-Type': TYPES[extname(f)] ?? 'application/octet-stream' })
  res.end(readFileSync(f))
})
await new Promise(r => server.listen(0, r))
const port = server.address().port

const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', '--remote-debugging-port=9533', '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms))
let target
for (let i = 0; i < 80; i++) {
  try {
    const l = await fetch('http://127.0.0.1:9533/json/list').then(r => r.json())
    const g = l.find(x => x.type === 'page')
    if (g) { target = g.webSocketDebuggerUrl; break }
  } catch {}
  await wait(250)
}
const ws = new WebSocket(target); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pending = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => {
  const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400))
  return r.result?.result?.value
}
const shoot = async name => {
  const s = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64'))
}

let failures = 0
let ran = 0
const check = (name, ok, detail) => {
  ran++
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 500)}` : ''}`) }
}

await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })


const pointAt = async at => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }) }
const tapTestId = async tid => {
  const at = await ev(`(() => { const n = document.querySelector('[data-testid="${tid}"]'); if (!n) return null; n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null })()`)
  if (at) { await pointAt(at); await wait(900) }
  return !!at
}
const tapSelector = async sel => {
  const at = await ev(`(() => { const n = document.querySelector('${sel}'); if (!n) return null; const r = n.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null })()`)
  if (at) { await pointAt(at); await wait(700) }
  return !!at
}
const tapSelectorExpr = async expr => {
  const at = await ev(`(() => { const n = ${expr}; if (!n) return null; n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null })()`)
  if (at) { await pointAt(at); await wait(700) }
  return !!at
}
let load = 0
const open = async (query, tab) => {
  load++
  await ev(`(() => { try { localStorage.clear() } catch {} })()`).catch(() => {})
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&load=${load}${query ? '&' + query : ''}${tab ? '#/tab/' + tab : ''}` })
  await wait(4500)
}

// ---------------------------------------------------------------------------
// QA REGRESSIONS FROM THE WHOLE-APP WALK (7 Nov 2026), one section per finding fixed. Every section runs every
// check every time (a constant count), so a mutation that breaks one cannot hide it by skipping the rest.
// ---------------------------------------------------------------------------

console.log('\nT1. A day already finished, with no record on this phone, is not offered "Start session"\n')
// seenloaded=1: the lifts were done before today, so the card is an ordinary one (F8, 4 Dec 2026: a never-logged lift's
// card is a find-your-weight session, where an added set's box is his to fill, so the tick saved nothing).
await open('done=1&seenloaded=1', 'exercise')
const t1 = await ev(`(() => ({
  start: !!document.querySelector('[data-testid="hero-start"]'),
  finished: !!document.querySelector('[data-testid="session-finished"]'),
  minutes: (window.__fakeDb?.workout_sessions || []).filter(r => r.is_completed).map(r => r.duration_minutes),
}))()`)
check('T1a. the Exercise hero offers no "Start session" on a day the server holds closed', t1.start === false, t1)
check('T1b. ...it shows the day as finished instead', t1.finished === true, t1)
check('T1c. ...and the saved session keeps its time', t1.minutes.length > 0 && t1.minutes.every(m => m > 1), t1.minutes)
await shoot('qa-t1-done-day')

console.log('\nT2. A set logged after Finish is added to the finished day, which stays Done (her ruling 8 Nov 2026, "Add to it")\n')
// The same finished day as T1. She forgot one set and ticks it now.
const workTick2 = `[...document.querySelectorAll('[data-exercise-name]:not([data-movement-prep]) button[aria-label^="Save set "]')][0]`
const setsBefore = await ev(`(window.__fakeDb?.exercise_set_logs || []).length`)
// The fixture's day was finished with every set saved, so she adds the one she forgot ("Add set") and ticks it.
await tapSelectorExpr(`[...document.querySelectorAll('[data-exercise-name]:not([data-movement-prep])')][1]?.querySelector('[role="button"]')`)
await wait(800)
await tapSelectorExpr(`[...(document.querySelector('[data-exercise-open]')?.querySelectorAll('button') ?? [])].find(b => b.textContent.trim() === 'Add set')`)
await wait(800)
const t2tapped = await tapSelectorExpr(workTick2)
await wait(1200)
const t2 = await ev(`(() => ({
  sets: (window.__fakeDb?.exercise_set_logs || []).length,
  finished: !!document.querySelector('[data-testid="session-finished"]'),
  finishBtn: [...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Finish session'),
  start: !!document.querySelector('[data-testid="hero-start"]'),
}))()`)
check('T2a. the set is saved', t2tapped && t2.sets === setsBefore + 1, { t2tapped, before: setsBefore, after: t2.sets })
check('T2b. ...and the day stays finished: no "Finish session" (it did not reopen), no "Start session"', t2.finished === true && t2.finishBtn === false && t2.start === false, t2)

console.log('\nT9. A day she swapped for something else: Home says so and offers no Start\n')
await open('swapped=1&oldwalk=1', 'dashboard')
const t9 = await ev(`(() => ({
  title: document.querySelector('[data-home-title]')?.textContent ?? null,
  start: !!document.querySelector('[data-home-cta]'),
  strip: [...document.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label')).find(t => /swapped for/.test(t || '')) ?? null,
}))()`)
check('T9a. Home names the swap, the same activity the strip names', !!t9.title && /^Swapped for /.test(t9.title) && !!t9.strip && t9.strip.includes(t9.title.replace(/^Swapped for /, '')), t9)
// His screenshot, 27 Nov 2026: the whole logged line ("Walk · 19 min · Easy · 1.69 km") was the card's title.
check('T9a2. ...by its name only: the minutes and effort are not in the big title (the strip has them)', t9.title === 'Swapped for Walk' && /Walk · 5 min/.test(t9.strip ?? ''), t9)
check('T9b. ...and does not invite her to start the session she replaced', t9.start === false, t9)
await shoot('qa-t9-swapped-home')
await open('', 'dashboard')
const t9b = await ev(`({ title: document.querySelector('[data-home-title]')?.textContent ?? null, start: !!document.querySelector('[data-home-cta]') })`)
check('T9c. an ordinary training day still offers Start (the fixture binds)', t9b.start === true && !/^Swapped/.test(t9b.title ?? ''), t9b)

console.log('\nT10. A day whose session moved away: the Exercise strip draws the dash, as Home does, not a session dot\n')
await open('moved=1', 'exercise')
const t10 = await ev(`(() => {
  const today = [...document.querySelectorAll('[data-exercise-strip] [aria-current="date"]')][0]
  const mark = today?.querySelector('[data-selected-dot]')
  return { label: today?.getAttribute('aria-label') ?? null, kind: mark?.getAttribute('data-selected-dot') ?? null, text: mark?.textContent?.trim() ?? null }
})()`)
check('T10a. today (moved away, on screen) carries the dash, never the session dot', t10.kind === 'away' && t10.text === '–', t10)
await open('', 'exercise')
const t10b = await ev(`(() => { const m = document.querySelector('[data-exercise-strip] [aria-current="date"] [data-selected-dot]'); return m?.getAttribute('data-selected-dot') ?? null })()`)
check('T10b. an ordinary training day on screen keeps its dot (the fixture binds)', t10b === 'plain', t10b)

console.log('\nT8. Home\'s "Start <session>" starts it, so Exercise does not ask again\n')
// offstyle=1: a day that opens on a band move the button logs as written (the default day, since 21 Nov 2026, opens on
// Medicine Ball Slams, whose button asks for a weight first), then a bodyweight lift, then a long loaded one for T12.
await open('offstyle=1', 'dashboard')
const t8tap = await ev(`(() => { const b = document.querySelector('[data-home-cta] button'); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim() } })()`)
if (t8tap) { await pointAt(t8tap); await wait(1500) }
const t8 = await ev(`(() => ({
  hash: location.hash,
  start: !!document.querySelector('[data-testid="hero-start"]'),
  finish: [...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Finish session'),
}))()`)
check('T8a. Home offers Start on a due day', !!t8tap && /^Start /.test(t8tap.text), t8tap)
check('T8b. one tap opens Exercise with the session already running: Finish is there, Start is not', /exercise/.test(t8.hash) && t8.finish === true && t8.start === false, t8)

console.log('\nT12. The running log button never cuts off the weight and reps, on the narrowest phone\n')
// 320px is the narrowest phone the app supports (an iPhone SE). The session T8 started is still running.
await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: true })
await wait(800)
const readT12 = () => ev(`(() => {
  const b = document.querySelector('[data-next-set-button]')
  if (!b) return null
  const head = b.querySelector('[data-next-set-head]'), tail = b.querySelector('[data-next-set-tail]')
  const br = b.getBoundingClientRect(), tr = tail ? tail.getBoundingClientRect() : null
  return {
    label: b.getAttribute('aria-label'), head: head?.textContent ?? null, tail: tail?.textContent ?? null,
    // More than one line of it: too long for this phone, and nothing on the button is cut (22 Dec 2026: the lift's name was).
    long: !!head && b.querySelector('span').getBoundingClientRect().height > 1.6 * parseFloat(getComputedStyle(b.querySelector('span')).lineHeight),
    headWhole: !!head && b.scrollWidth <= b.clientWidth + 1 && (r => r.right <= br.right + 0.5 && r.left >= br.left - 0.5 && r.top >= br.top - 0.5)(head.getBoundingClientRect()),
    tailWhole: !!tail && tr.bottom <= br.bottom + 0.5 && tr.right <= br.right + 0.5 && tr.left >= br.left - 0.5,
  }
})()`)
// Today opens with movement prep ("Band Pull-Aparts × 10", short enough to fit). Log sets with the button itself, as she
// would, until it reaches a loaded lift whose label is too long for this phone.
let t12 = await readT12()
let t12taps = 0
while (t12 && !(t12.long && /kg/.test(t12.tail ?? '')) && t12taps < 25) {
  await tapSelector('[data-next-set-button]')
  t12taps++
  t12 = await readT12()
}
check('T12a. the button is there, with the numbers in their own part', !!t12 && !!t12.tail && /\d/.test(t12.tail), t12)
check('T12b. the label is long enough on this phone that something must give (the fixture binds)', !!t12 && t12.long === true, t12)
check('T12c. ...and nothing does: the lift, the weight and the reps are all shown whole, inside the button', !!t12 && t12.tailWhole === true && t12.headWhole === true, t12)
check('T12d. a screen reader still hears the whole label', !!t12 && t12.label.replace(/\s+/g, ' ') === `${t12.head ?? ''}${/^:/.test(t12.tail ?? '') ? '' : ' '}${t12.tail ?? ''}`, t12)
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })

console.log('\nT11. A peeked rest day\'s way back is a real 44px button, and it goes back\n')
await open('', 'exercise')
const t11at = await ev(`(() => {
  const b = [...document.querySelectorAll('[data-exercise-strip] button[aria-label]')].find(x => /: rest day$/.test(x.getAttribute('aria-label')) && x.getAttribute('aria-current') !== 'date')
  if (!b) return null
  const r = b.getBoundingClientRect()
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, label: b.getAttribute('aria-label') }
})()`)
if (t11at) { await pointAt(t11at); await wait(900) }
const t11 = await ev(`(() => {
  const card = document.querySelector('[data-testid="peek-rest-day"], [data-testid="peek-recovery-day"]')
  const back = card ? [...card.querySelectorAll('button')].find(b => b.textContent.trim() === 'Back to today') : null
  const r = back?.getBoundingClientRect()
  return { card: !!card, back: !!back, h: r ? Math.round(r.height) : 0, w: r ? Math.round(r.width) : 0 }
})()`)
check('T11a. tapping a rest day on the strip shows its short card with a way back', !!t11at && t11.card && t11.back, { t11at, t11 })
check('T11b. ...and the way back is at least 44px tall and wide', t11.h >= 44 && t11.w >= 44, t11)
await tapSelector('[data-testid="peek-rest-day"] [data-testid="peek-back-today"], [data-testid="peek-recovery-day"] [data-testid="peek-back-today"]')
const t11back = await ev(`!document.querySelector('[data-testid="peek-rest-day"], [data-testid="peek-recovery-day"]')`)
check('T11c. ...and one tap on it returns to today', t11back === true, t11back)

const err = await ev('window.__err ?? null')
check('no uncaught error on the page', err === null, err)

console.log('\nT20. Once today is done, Home shows the next session (his report 16 Nov 2026)\n')
await open('done=1', 'dashboard')
const t20 = await ev(`(() => {
  const hero = document.querySelector('[data-home-hero]')
  const tile = document.querySelector('[data-home-tomorrow]')
  const doneRow = document.querySelector('[data-home-today-done]')
  return {
    state: hero?.getAttribute('data-home-hero') ?? null,
    eyebrow: hero?.querySelector('[data-home-eyebrow]')?.textContent?.trim() ?? null,
    title: hero?.querySelector('[data-home-title]')?.textContent?.trim() ?? null,
    doneRow: doneRow?.textContent?.replace(/\\s+/g, ' ').trim() ?? null,
    summary: !!hero?.querySelector('[data-home-summary]'),
    start: !!document.querySelector('[data-home-cta]'),
    tile: tile?.textContent?.replace(/\\s+/g, ' ').trim() ?? null,
    nextDue: [...document.querySelectorAll('[data-home-hero] [data-home-week] [aria-label]')].map(n => n.getAttribute('aria-label')),
  }
})()`)
check('T20a. the main card turns to the next session once today is done', t20.state === 'next', t20)
check('T20b. ...its eyebrow says when ("Tomorrow" or the weekday) and which session', /^(Tomorrow|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)( · Session \d+ of \d+)?$/.test(t20.eyebrow ?? ''), t20.eyebrow)
check('T20c. ...today stays as one line on it, done, with its time and sets', /^✓ Today · /.test(t20.doneRow ?? '') && /sets/.test(t20.doneRow ?? ''), t20.doneRow)
check('T20d. ...the next session is not today\'s, and nothing offers to start it', !!t20.title && !(t20.doneRow ?? '').includes(`· ${t20.title} ·`) && t20.start === false, t20)
check('T20e. ...and the small tile does not repeat it', !!t20.tile && !(/^Tomorrow/.test(t20.eyebrow ?? '') && t20.tile.startsWith(t20.title ?? '\u0000')), t20.tile)
await shoot('qa-t20-home-next')

console.log('\nT21. Tapping the next session on Home opens THAT day on Exercise, not today (his report 19 Nov 2026)\n')
await open('done=1', 'dashboard')
const t21before = await ev(`(() => { const h = document.querySelector('[data-home-hero]'); return { state: h?.getAttribute('data-home-hero') ?? null, title: h?.querySelector('[data-home-title]')?.textContent?.trim() ?? null, eyebrow: h?.querySelector('[data-home-eyebrow]')?.textContent?.trim() ?? null } })()`)
await tapSelector('[data-home-hero] [data-home-title]')
await wait(2500)
const t21 = await ev(`(() => ({
  hash: location.hash,
  head: document.querySelector('[data-tab-exercise], main')?.innerText?.slice(0, 900) ?? document.body.innerText.slice(0, 900),
  back: !![...document.querySelectorAll('button')].find(b => /^(close|back to today|today)$/i.test((b.getAttribute('aria-label') || b.textContent || '').trim())),
}))()`)
check('T21a. the fixture binds: Home shows the next session, a different day from today', t21before.state === 'next' && !!t21before.title, t21before)
check('T21b. the tap opens Exercise', /#\/tab\/exercise/.test(t21.hash), t21.hash)
check('T21c. ...on the next session itself, named as Home named it', !!t21before.title && t21.head.includes(t21before.title.replace(/\s+/g, ' ')), { want: t21before.title, head: t21.head.slice(0, 400) })
check('T21d. ...with the way back to today on screen', t21.back === true, t21.back)

console.log(`\n${ran} checks ran`)
console.log(failures === 0 ? 'All QA training checks passed.\n' : `${failures} check(s) FAILED.\n`)
ws.close(); chrome.kill(); server.close()
process.exit(failures === 0 ? 0 : 1)
