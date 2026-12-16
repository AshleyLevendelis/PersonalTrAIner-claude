// ---------------------------------------------------------------------------
// THE TRAINING HE ENJOYS (his ruling 15 Dec 2026, "One optional setup question"; src/lib/workout-types.ts). The harness
// profile picks all four (?enjoy=...) and the GENERATOR builds the week; this drives the real Exercise tab at 390x844 on
// the days it chose (a format, the class-style day, a jump block) and Profile's row (the taps, the held-back line, the offer).
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'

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
const PORT = 9783
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms))
let t
for (let i = 0; i < 80; i++) {
  try { const l = await fetch(`http://127.0.0.1:${PORT}/json/list`).then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {}
  await wait(250)
}
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
const shoot = async name => {
  const s = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64'))
}
let failures = 0
let ran = 0
const check = (name, ok, detail) => {
  ran++
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 360)}` : ''}`) }
}
const until = async (expr, ms = 8000) => { for (let i = 0; i < ms / 250; i++) { const v = await ev(expr); if (v) return v; await wait(250) } return ev(expr) }
const q = s => `document.querySelector(${JSON.stringify(s)})`
const textOf = s => ev(`${q(s)}?.innerText?.replace(/\\s+/g, ' ').trim() ?? null`)
// A dispatched click at the element's centre (a bare .click() can open and shut a row in one tick).
const tap = async sel => {
  const at = await ev(`(() => { const e = ${q(sel)}; if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
  if (!at) return false
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at.x, y: at.y, button: 'left', clickCount: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: at.x, y: at.y, button: 'left', clickCount: 1 })
  return true
}

await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })

await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
let loads = 0
const ENJOY = 'circuits,hiit,classes,jumps'
const load = async (extra, tab) => {
  loads++
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&enjoy=${ENJOY}&n=${loads}${extra}#/tab/${tab}` })
  await wait(4000)
}
const NAMES = { emom: 'EMOM', amrap: 'AMRAP', tabata: 'Tabata', circuit: 'Circuit', class: 'Class-style circuit' }

console.log('\nTHE TRAINING HE ENJOYS, BUILT INTO THE PLAN\n')
await load('', 'exercise')
const days = (await ev('window.__typeDays ?? null')) ?? []
const fmtDay = days.find(d => d.format && !d.cls && !d.eased) ?? days.find(d => d.format && !d.cls)
const classDay = days.find(d => d.cls)
const jumpDay = days.find(d => d.jump)
check('0. the generated week holds a format, a class-style day and a jump block', !!fmtDay && !!classDay && !!jumpDay, days)

console.log('\n  A. A conditioning format on a lifting day')
await load(`&today=${fmtDay?.date}`, 'exercise')
const rowSel = fmtDay?.timing === 'independent_session' ? '[data-testid="separate-session-row"]' : '[data-testid="finisher-row"]'
await until(q(rowSel))
const rowText = await textOf(rowSel)
check('A1. the row names his format and its first station', !!rowText && rowText.includes(fmtDay?.eased ? 'Circuit' : NAMES[fmtDay?.format]) && rowText.includes(fmtDay?.stations?.[0] ?? '§'), { rowText, fmtDay })
check('A2. ...and it starts on a timer from the row', await ev(`!!document.querySelector(${JSON.stringify(rowSel)})?.querySelector('[data-testid="planned-rounds-start"], [data-testid="planned-timed-start"]')`), rowText)
await shoot('workout-types-format')

console.log('\n  B. The class-style day')
await load(`&today=${classDay?.date}`, 'exercise')
await until(q('[data-testid="planned-activity"]'))
const title = await textOf('[data-testid="activity-day-title"]')
const card = await textOf('[data-testid="planned-activity"]')
check('B1. the day is the class-style session, by name', title === 'Class-style session', title)
check('B2. ...with its stations and a Start for its rounds', (classDay?.stations ?? []).slice(0, 2).every(s => (card ?? '').includes(s)) && await ev(`!!${q('[data-testid="planned-rounds-start"]')}`), { card, st: classDay?.stations })
await shoot('workout-types-class')

console.log('\n  C. The jump block on a leg day')
await load(`&today=${jumpDay?.date}`, 'exercise')
await until(q(`[data-exercise-name="${jumpDay?.jump}"]`))
const order = await ev(`(() => { const all = [...document.querySelectorAll('[data-exercise-name]')].map(e => e.getAttribute('data-exercise-name')); return { jump: all.indexOf(${JSON.stringify(jumpDay?.jump)}), lift: all.indexOf(${JSON.stringify(jumpDay?.firstLift)}) } })()`)
check('C1. the jumps come before the day\'s first lift', order && order.jump >= 0 && order.lift > order.jump, { order, jumpDay })
const jumpRow = await textOf(`[data-exercise-name="${jumpDay?.jump}"]`)
check('C2. ...as sets of 5, never a weight', /\b5\b/.test(jumpRow ?? '') && !/\bkg\b/.test(jumpRow ?? ''), jumpRow)
await shoot('workout-types-jumps')

console.log("\n  C2. Today's card stands a stored jump block down when his rules now hold it back")
await load(`&today=${jumpDay?.date}&liveAge=66`, 'exercise')
await until(q(`[data-exercise-name="${jumpDay?.firstLift}"]`))
const after = await ev(`[...document.querySelectorAll('[data-exercise-name]')].map(e => e.getAttribute('data-exercise-name'))`)
check('C3. at 66 (the plan made at 30) the same day draws no jump block, and keeps its first lift', Array.isArray(after) && after.includes(jumpDay?.firstLift) && !after.includes(jumpDay?.jump), { after, jumpDay })
await shoot('workout-types-jumps-stood-down')

console.log('\n  C4. Every screen that draws the day stands the jump block down too (P3d, the re-review item D)')
// The day before the jump day, so the jump day is a peek in the strip; then the jump day itself in the week view and Program.
const dayBefore = (iso => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10) })(jumpDay?.date ?? '2026-01-02')
await load(`&today=${dayBefore}&liveAge=66`, 'exercise')
await until(q(`[data-strip-date="${jumpDay?.date}"]`))
await tap(`[data-strip-date="${jumpDay?.date}"]`); await wait(1200)
const peekText = await textOf('[data-testid="peek-plan"]')
check('C4. the peek of the jump day at 66 draws its first lift and no jump block', (peekText ?? '').includes(jumpDay?.firstLift ?? '§') && !(peekText ?? '').includes(jumpDay?.jump ?? '§'), { peekText: peekText?.slice(0, 200), jumpDay })
await shoot('workout-types-peek-stood-down')
await load(`&today=${jumpDay?.date}&liveAge=66`, 'exercise')
await until(q('[data-testid="week-pill"]'))
await tap('[data-testid="week-pill"]'); await wait(900)
if ((await ev(`${q(`[data-week-day="${jumpDay?.date}"]`)}?.getAttribute('data-week-day-open')`)) !== 'yes') { await tap(`[data-week-day="${jumpDay?.date}"]`); await wait(900) }
const weekText = await ev(`${q(`[data-week-day="${jumpDay?.date}"]`)}?.parentElement?.innerText ?? null`)
check('C5. ...the week view\'s day the same', (weekText ?? '').includes(jumpDay?.firstLift ?? '§') && !(weekText ?? '').includes(jumpDay?.jump ?? '§'), { weekText: weekText?.slice(0, 200) })
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&enjoy=${ENJOY}&n=${++loads}&today=${jumpDay?.date}&liveAge=66#/exercise/program` }); await wait(4000)
await until(q(`[data-program-day="${jumpDay?.day}"]`))
if ((await ev(`${q(`[data-program-day="${jumpDay?.day}"]`)}?.getAttribute('aria-expanded')`)) !== 'true') { await tap(`[data-program-day="${jumpDay?.day}"]`); await wait(900) }
const progText = await textOf('[data-program-day-body]')
check('C6. ...and Program\'s', (progText ?? '').includes(jumpDay?.firstLift ?? '§') && !(progText ?? '').includes(jumpDay?.jump ?? '§'), { progText: progText?.slice(0, 200) })
await shoot('workout-types-program-stood-down')

console.log('\n  D. Profile: the row, the held-back line, and a change offers the rebuild')
await send('Page.navigate', { url: `http://127.0.0.1:${port}/.tour-harness/profile.html?enjoy=jumps&age=70&n=${++loads}` })
await wait(3500)
await ev(`document.querySelector('[data-profile-row="Goal"]')?.click()`); await wait(900)
const taps = await ev(`[...document.querySelectorAll('[data-enjoyed-training]')].map(b => b.textContent.trim() + ':' + b.getAttribute('aria-pressed'))`)
check('D1. four taps, his pick pressed', (taps ?? []).join() === 'Circuits:false,HIIT:false,Classes:false,Jump training:true', taps)
const heldLine = await textOf('[data-testid="profile-jumps-held"]')
check('D2. at 70 the row says why jump training is left out', /from 65/.test(heldLine ?? ''), heldLine)
await tap('[data-enjoyed-training="hiit"]'); await wait(1200)
const offerAfterTap = await textOf('[data-testid="plan-invalidation-title"]')
const pressed = await ev(`document.querySelector('[data-enjoyed-training="hiit"]')?.getAttribute('aria-pressed')`)
check('D3. a tap changes the picks on screen and offers nothing yet (one offer for the taps together)', offerAfterTap === null && pressed === 'true' && await ev(`!!${q('[data-testid="enjoyed-training-save"]')}`), { offerAfterTap, pressed })
await tap('[data-enjoyed-training="circuits"]'); await wait(600)
await tap('[data-testid="enjoyed-training-save"]'); await wait(1500)
const offer = await textOf('[data-testid="plan-invalidation-title"]')
const offers = await ev(`document.querySelectorAll('[data-testid="plan-invalidation-title"]').length`)
check('D4. Save offers the rebuild once, naming every pick in its own words', offers === 1 && offer === 'Build circuits, HIIT and jump training into your plan?', { offer, offers })
await shoot('workout-types-profile')

console.log('\n  E. The held-back line reads the taps on screen; closing Profile keeps the taps (P3d)')
await send('Page.navigate', { url: `http://127.0.0.1:${port}/.tour-harness/profile.html?enjoy=hiit&age=70&n=${++loads}` })
await wait(3500)
await ev(`document.querySelector('[data-profile-row="Goal"]')?.click()`); await wait(900)
const heldBefore = await textOf('[data-testid="profile-jumps-held"]')
await tap('[data-enjoyed-training="jumps"]'); await wait(800)
const heldAfter = await textOf('[data-testid="profile-jumps-held"]')
check('E1. no jumps picked: no held-back line; tap Jump training (not saved yet) and the line says why it is left out', heldBefore === null && /from 65/.test(heldAfter ?? ''), { heldBefore, heldAfter })
// Close the whole Profile dialog with the tap unsaved (Escape), as he would by swiping it away.
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await wait(400)
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await wait(1500)
const closedOffer = await textOf('[data-testid="plan-invalidation-title"]')
await tap('[data-testid="open-profile"]'); await wait(1200)
await ev(`document.querySelector('[data-profile-row="Goal"]')?.click()`); await wait(900)
const jumpsPressed = await ev(`document.querySelector('[data-enjoyed-training="jumps"]')?.getAttribute('aria-pressed')`)
check('E2. closing Profile with a tap unsaved saves it: the rebuild is offered and the tap is still pressed on reopening', /jump training/i.test(closedOffer ?? '') && jumpsPressed === 'true', { closedOffer, jumpsPressed })

const txt = await ev('document.body.innerText')
check('Z. nothing leaked onto the page', !/undefined|NaN|\[object Object\]/.test(txt ?? ''))

console.log(`\n${ran} checks ran.`)
ws.close(); chrome.kill(); server.close()
if (failures > 0) { console.error(`${failures} check(s) failed.`); process.exit(1) }
console.log('The training he enjoys is in his plan, on its timers, and on Profile.\n')
