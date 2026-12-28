// ---------------------------------------------------------------------------
// AN EDIT MADE IN THE FIRST SECONDS AFTER OPENING STAYS MADE (28 Dec 2026, the second review of the paired fixes). App.tsx itself, from cold, on a slow
// connection, on a day the start-up checks have something to write (the block before was half done: every week ahead gets a note, and fewer sets).
// He takes an exercise out, swaps one or adds one while they run. Asked of STORAGE after everything has landed, not of the screen alone: his
// change is in it, and so is what the checks wrote. What it cannot see: a real network, where answers do not keep their order.
// ---------------------------------------------------------------------------
import { createServer } from 'http'; import { readFileSync, existsSync, writeFileSync } from 'fs'; import { join, extname } from 'path'; import { spawn } from 'child_process'
const PORT = 9884
const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => { const f = join(DIST, q.url.split('?')[0]); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, r)); const port = server.address().port
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms)); let t
for (let i = 0; i < 80; i++) { try { const l = await fetch(`http://127.0.0.1:${PORT}/json/list`).then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {} await wait(250) }
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map(), pageErrors = []
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params?.exceptionDetails?.exception?.description) })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
const shoot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64')) }
await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.clear(); localStorage.setItem('fitplan_email_prompt_dismissed_until', '9000000000000000') } catch {}` })
let failures = 0, ran = 0
const check = (name, ok, detail) => { ran += 1; if (ok) console.log(`    ✓ ${name}`); else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 500)}` : ''}`) } }
const until = async (x, ms = 15000) => { for (let i = 0; i < ms / 200; i++) { if (await ev(x)) return true; await wait(200) } return false }
const text = async () => ((await ev(`document.body.innerText`)) ?? '').replace(/\s+/g, ' ')
let n = 0
const open = async (q, hash = '#/tab/exercise', settle = 3500) => { await send('Page.navigate', { url: `http://127.0.0.1:${port}/.tour-harness/app-boot.html?n=${++n}${q}${hash}` }); await until(`!!document.querySelector('nav') && (window.__fakeDb?.mesocycle_weeks ?? []).length > 0`); await wait(settle) }
const tap = async sel => { const at = () => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n) return null; n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`); let r = null; for (let i = 0; i < 40; i++) { const was = r; r = await at(); if (r && was && Math.abs(r.x - was.x) + Math.abs(r.y - was.y) < 1) break; await wait(200) } if (!r) return false; for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); return true }

const menu = async verb => { await ev(`(()=>{const n=[...document.querySelectorAll('[aria-label="Exercise options"]')].at(-1);n.scrollIntoView({block:'center'});for(const t of ['pointerdown','mousedown','pointerup','mouseup','click'])n.dispatchEvent(new (t.startsWith('p')?PointerEvent:MouseEvent)(t,{bubbles:true,button:0}))})()`); await wait(200); const ok = await ev(`(()=>{const i=[...document.querySelectorAll('[role=menuitem]')].find(x=>/${verb}/i.test(x.innerText));i?.click();return !!i})()`); await wait(350); return ok }
const press = async re => { const ok = await ev(`(()=>{const b=[...document.querySelectorAll('[role=dialog] button')].find(x=>/${re}/i.test(x.innerText)&&!x.disabled);b?.click();return !!b})()`); await wait(350); return ok }
const day = () => ev(`(() => { const all = window.__fakeDb.mesocycle_weeks.slice().sort((a, b) => a.week_number - b.week_number), w = all.find(r => r.week_number === 5); const d = w.days.find(x => x.day === 'Wednesday'); return { names: d.exercises.map(e => e.name), notes: all.filter(r => r.week_number >= 5 && r.week_number <= 8).every(r => /missed|consisten|held/i.test(r.coach_note || '')) } })()`)
const options = () => ev(`document.querySelectorAll('[aria-label="Exercise options"]').length`)
const remove = async () => { await menu('Take out'); for (const re of ['just get on', 'drop it', '^just today']) await press(re) }
console.log('\nAn exercise taken out while the start-up checks run')
const ONE = process.env.ONE?.split(',').map(Number)
for (const slow of [300, 1000]) for (const after of [500, 2000, 4000]) {
  if (ONE && (ONE[0] !== slow || ONE[1] !== after)) continue
  await open(`&slow=${slow}&block-half&session-day&plan-days-ago=30`, '#/tab/exercise', 0)
  await until(`document.querySelectorAll('[aria-label="Exercise options"]').length > 5`, 40000); await wait(after)
  const before = await options(), gone = (await day()).names.at(-1)
  await remove()
  await until(`/Took|Removed|Taken|out of today/i.test(document.body.innerText)`, 20000)
  await wait(slow === 1000 ? 22000 : 12000)
  const kept = await day(), drawn = await options()
  if (slow === 1000 && after === 500) await shoot('edit-at-startup')
  check(`${slow} ms an answer, ${after / 1000} s in: ${gone} is out of the stored day and off the screen`, !!gone && !kept.names.includes(gone) && drawn === before - 1 && kept.names.length >= 4, { gone, kept: kept.names, drawn, before, said: await ev(`(document.body.innerText.match(/.*(?:Took|Taken|didn.t save).*/) ?? [''])[0]`) })
  check(`...and what the checks wrote is there too`, kept.notes, kept)
}
check('no page errors', pageErrors.length === 0, pageErrors.slice(0, 3))
console.log(`\n${ran} checks ran.`)
ws.close(); chrome.kill(); server.close()
if (failures > 0) { console.error(`${failures} check(s) failed.`); process.exit(1) }
console.log('An edit made in the first seconds stays made.\n')
