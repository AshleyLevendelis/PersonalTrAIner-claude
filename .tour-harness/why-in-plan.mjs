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
await new Promise(r => server.listen(0, r)); const port = server.address().port
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', '--remote-debugging-port=9597', '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms)); let t
for (let i = 0; i < 80; i++) { try { const l = await fetch('http://127.0.0.1:9597/json/list').then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {} await wait(250) }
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

// Radix opens menus on pointerdown, so real pointer events, not .click().
const rectOf = sel => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n) return null; n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
const tap = async sel => { const r = await rectOf(sel); if (!r) return false; await wait(120); const r2 = await rectOf(sel); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r2.x, y: r2.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); return true }
const clickSel = sel => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n) return false; n.click(); return true })()`)
const has = sel => ev(`!!document.querySelector(${JSON.stringify(sel)})`)
const order = () => ev(`[...document.querySelectorAll('[data-exercise-name]')].map(n => n.getAttribute('data-exercise-name'))`)
const escape = async () => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await wait(450) }

const openRowMenu = async name => {
  if (await has('[role="menu"]')) await escape()
  const line = `[data-exercise-name=${JSON.stringify(name)}] [role="button"], [data-exercise-name=${JSON.stringify(name)}] .cursor-pointer`
  if (!(await has(`[data-exercise-name=${JSON.stringify(name)}] button[aria-label="Exercise options"]`))) {
    await tap(line); await wait(700)
  }
  if (!(await tap(`[data-exercise-name=${JSON.stringify(name)}] button[aria-label="Exercise options"]`))) return 'no-trigger'
  await wait(500)
  return (await has('[data-testid="remove-exercise"]')) ? 'open' : 'no-menu'
}

// ---------------------------------------------------------------------------
// verify:why-in-plan — "WHY IT'S IN YOUR PLAN" SAYS WHY IT IS IN HIS PLAN (beta prep batch 3, 3 Dec 2026).
// About this exercise > How to printed the catalogue's note under that heading: "an ankle loses after a sprain" to a
// man with no ankle injury. Driven on the harness's full-gym trainee with NO injuries, then on Sam (shoulders):
//   1. every row of today opens About, and the main lift's box says it is the main lift of the day;
//   2. with no injuries, no box speaks of an injury, rehab, pain or a sprain;
//   3. a warm-up drill's box says it is part of the warm-up.
// ---------------------------------------------------------------------------
let ran = 0
const checkCounted = (name, ok, detail) => { ran++; check(name, ok, detail) }
const INJURY = /sprain|injur(?!y risk)|rehab|after (?:a|an|your) |surgery|\bpain\b|\bsore\b|physio/i
const readAll = async () => {
  const rows = (await order()) ?? []
  const out = []
  for (const name of rows) {
    if ((await openRowMenu(name)) !== 'open') { out.push({ name, opened: false }); continue }
    const ok = await ev(`(() => { const i = [...document.querySelectorAll('[role="menuitem"]')].find(n => /About this exercise/.test(n.textContent)); if (!i) return false; i.click(); return true })()`)
    await wait(800)
    const why = await ev(`document.querySelector('[data-testid="why-in-plan"] p + p')?.textContent?.trim() ?? null`)
    const heading = await ev(`[...document.querySelectorAll('.ds-label')].some(n => /Why it.s in your plan/.test(n.textContent))`)
    out.push({ name, opened: !!ok, why, heading })
    await escape()
  }
  return out
}
console.log('\nWHY IT\'S IN YOUR PLAN\n')
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off#/tab/exercise` })
await wait(4500)
const plain = await readAll()
console.log(plain.map(r => `      ${r.name}: ${r.why}`).join('\n'))
checkCounted('0. today has rows, and About opened on each', plain.length >= 3 && plain.every(r => r.opened), plain.map(r => [r.name, r.opened]))
checkCounted('1. a box says which lift is the main lift of the day', plain.some(r => /main lift of the day/.test(r.why ?? '')), plain)
checkCounted('2. with no injuries, no box speaks of an injury, rehab, pain or a sprain', plain.every(r => !INJURY.test(r.why ?? '')), plain.filter(r => INJURY.test(r.why ?? '')))
checkCounted('3. a heading is never drawn without its reason under it', plain.every(r => !r.heading || !!r.why), plain.filter(r => r.heading && !r.why))
checkCounted('4. a warm-up drill says it is part of the warm-up', plain.some(r => /part of the warm-up/i.test(r.why ?? '')), plain)
await shoot('why-in-plan')

console.log(`\n${ran} checks ran.`)
server.close(); chrome.kill()
if (failures > 0) { console.error(`${failures} check(s) FAILED.`); process.exit(1) }
console.log('The box says why the exercise is in his plan.\n')
