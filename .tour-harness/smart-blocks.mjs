// ---------------------------------------------------------------------------
// SMARTER BLOCKS ON THE REAL APP (his 15 Dec 2026 "Offer, one tap"; docs/plans/smart-blocks.md).
//
// Boots the whole app (app-boot.html), the plan begun 30 days ago so today is week 5, the first week of block 2, with
// ?block-half: five of block 1's sessions trained. At 390x844:
//   A. Exercise draws the card: what the app saw, the repeat and the longer plan, Repeat / Move on; nothing saved
//   B. Repeat: the saved plan is four weeks longer, one line with Undo; Undo puts the 16 weeks back
//   C. Move on: closed, nothing saved, not offered again on this phone
//   D. a paused plan draws no card
//   E. the coach's propose_block_decision (the model's turn stubbed at the fetch boundary) shows the same words and
//      Apply saves through the same controller
//   F. "Not now" on the coach's card is remembered for Exercise (22 Dec 2026); G. "Move on" on Exercise is remembered for
//      the coach, and a card already in the chat then applies nothing; both also after the app is opened again
//   H. the last block's sessions could not be READ: no "holding steady" line, no held sets, no offer, no day called
//      missed; the same person read normally gets the line (the case binds), and so does the open after the failed one
// WHAT THIS DOES NOT PROVE: what the real model calls, or anything on a phone app (heart rate, sleep).
// PORT 9947, its own.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'
const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => { const p = q.url.split('?')[0]; const f = join(DIST, p); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, r)); const port = server.address().port
const PORT = 9947
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms)); let t
for (let i = 0; i < 80; i++) { try { const l = await fetch(`http://127.0.0.1:${PORT}/json/list`).then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {} await wait(250) }
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map(); const pageErrors = []
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params?.exceptionDetails?.exception?.description ?? m.params?.exceptionDetails?.text) })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
const shoot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64')) }
await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
// He has answered the "add an email" prompt already (an INPUT: what the phone remembers), so it does not cover the screen.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('fitplan_email_prompt_dismissed_until', '9000000000000000') } catch {}` })

let failures = 0
let ran = 0
const check = (name, ok, detail) => {
  ran += 1
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const rectOf = sel => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n) return null; n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
const tap = async sel => { const r = await rectOf(sel); if (!r) return false; await wait(150); const r2 = await rectOf(sel); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r2.x, y: r2.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); return true }
const has = sel => ev(`!!document.querySelector(${JSON.stringify(sel)})`)
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)})?.innerText ?? '').replace(/\\s+/g, ' ').trim()`)
const until = async (fn, ms = 15000) => { for (let i = 0; i < ms / 200; i++) { if (await fn()) return true; await wait(200) } return false }
// What the fake database holds: the plan as saved.
const saved = () => ev(`(() => { const rows = (window.__fakeDb?.mesocycle_weeks ?? []).slice().sort((a, b) => a.week_number - b.week_number); return rows.map(r => ({ w: r.week_number, b: r.block_number, p: r.phase_label, at: r.created_at, days: (r.days ?? []).map(d => ({ day: d.day, v: d.engine_version ?? null, n: (d.exercises ?? []).length, j: JSON.stringify(d) })) })) })()`)


const J = JSON.stringify
const savedWeeks = () => ev(`(window.__fakeDb?.mesocycle_weeks ?? []).length`)
let loads = 0
const open = async (q, tab = 'exercise') => {
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/.tour-harness/app-boot.html?slow=0&plan-days-ago=30&tour=off${q}&n=${++loads}#/tab/${tab}` })
  await until(() => has('nav'), 15000)
  await wait(3500)
}
// THE COACH'S TURN, stubbed at the fetch boundary (no model is called): "how did my block go" reaches the new tool.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    const u = String(url)
    if (u.includes('chat-gemini')) {
      const said = String(JSON.parse((init && init.body) || '{}').message || '')
      if (/how did my block go/i.test(said)) return new Response(JSON.stringify({ reply: '', proposal: { kind: 'propose_block_decision', rawArgs: { origin_verbatim_quote: said } } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      return new Response(JSON.stringify({ reply: 'Got it.' }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return realFetch(url, init)
  }
` })

console.log('\nA. A block about a third done: the card on Exercise')
await send('Page.navigate', { url: `http://127.0.0.1:${port}/.tour-harness/app-boot.html` }); await wait(500)
await ev(`(() => { try { localStorage.clear() } catch {} })()`)
await open('&block-half')
check('A1. the card is drawn', await until(() => has('[data-testid="smart-block-offer"]'), 20000))
const kind = await ev(`document.querySelector('[data-testid="smart-block-offer"]')?.getAttribute('data-offer')`)
check('A2. it offers to repeat the block', kind === 'repeat_block', kind)
const saw = await text('[data-testid="smart-block-saw"]')
check('A3. it says what it saw, in his numbers', /^Last block you trained 5 of \d+ planned sessions\.$/.test(saw), saw)
const change = await text('[data-testid="smart-block-change"]')
check('A4. it says the one change and the longer plan', /^I'd repeat block 1 before stepping up: .*Your plan becomes \d+ weeks\.$/.test(change), change)
check('A5. two buttons: Repeat and Move on', (await text('[data-testid="smart-block-yes"]')) === 'Repeat' && (await text('[data-testid="smart-block-no"]')) === 'Move on')
check('A6. the card is in sight at the top of Exercise', await ev(`(() => { window.scrollTo(0, 0); const r = document.querySelector('[data-testid="smart-block-offer"]').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight })()`))
const before = await savedWeeks()
check('A7. nothing is saved by the offer', before === 0 || before === 16, before)
await shoot('smart-blocks-offer')

console.log('\nB. Repeat, then Undo')
await tap('[data-testid="smart-block-yes"]')
check('B1. one line says so, with an Undo', await until(async () => /Block 1 repeats from this week\./.test(await text('[data-testid="smart-block-result"]')) && has('[data-testid="smart-block-undo"]'), 15000), await text('[data-testid="smart-block-result"]'))
const after = await savedWeeks()
check('B2. the saved plan is four weeks longer', after === 20, after)
check('B3. the card is gone', !(await has('[data-testid="smart-block-offer"]')))
await shoot('smart-blocks-applied')
await tap('[data-testid="smart-block-undo"]')
check('B4. Undo says the plan is back', await until(async () => /Your plan is back as it was\./.test(await text('[data-testid="smart-block-result"]')), 15000))
check('B5. the saved plan is 16 weeks again', (await savedWeeks()) === 16, await savedWeeks())

console.log('\nC. Move on')
await open('&block-half')
check('C1. the offer is back after the Undo', await until(() => has('[data-testid="smart-block-offer"]'), 20000))
await tap('[data-testid="smart-block-no"]')
await wait(500)
check('C2. "Move on" closes it and saves nothing', !(await has('[data-testid="smart-block-offer"]')) && ((await savedWeeks()) === 0 || (await savedWeeks()) === 16))
await open('&block-half')
check('C3. opening the app again does not offer it (remembered for that block)', !(await has('[data-testid="smart-block-offer"]')) && (await ev(`Object.keys(localStorage).some(k => k.startsWith('fitplan_smart_blocks_dismissed'))`)))

console.log('\nD. A paused plan is offered nothing')
await ev(`(() => { try { localStorage.clear() } catch {} })()`)
await open('&block-half&paused-days-ago=1')
check('D1. no card while the plan is paused', !(await has('[data-testid="smart-block-offer"]')))

console.log('\nE. The coach: the same offer, the same controller')
await ev(`(() => { try { localStorage.clear() } catch {} })()`)
await open('&block-half', 'chat')
const setValue = `(el, v) => { const proto = window.HTMLTextAreaElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }`
await until(() => has('textarea'), 15000)
await ev(`(() => { const t = document.querySelector('textarea'); (${setValue})(t, 'How did my block go?') })()`)
await wait(300)
await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); b && b.click() })()`)
check('E1. a card comes back', await until(() => has('[data-testid="proposal-card"]'), 20000))
const card = await ev(`([...document.querySelectorAll('[data-testid="proposal-card"]')].pop()?.innerText ?? '').replace(/\\s+/g, ' ')`)
check('E2. it leads with what the app saw, the Exercise card\'s words', /Last block you trained 5 of \d+ planned sessions\./.test(card), card)
await shoot('smart-blocks-chat')
const applied = await ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); const b = c && [...c.querySelectorAll('button')].find(x => /^(Apply|Yes|Repeat)/i.test((x.textContent || '').trim())); if (!b) return false; b.click(); return true })()`)
check('E3. Apply taps', applied)
check('E4. the plan is saved four weeks longer, through the same controller', await until(async () => (await savedWeeks()) === 20, 15000), await savedWeeks())

const ask = async () => {
  await until(() => has('textarea'), 15000)
  await ev(`(() => { const t = document.querySelector('textarea'); (${setValue})(t, 'How did my block go?') })()`)
  await wait(300)
  await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); b && b.click() })()`)
}
const goTab = name => ev(`(() => { const b = [...document.querySelectorAll('nav button, nav a')].find(x => new RegExp(${J(name)}, 'i').test((x.getAttribute('aria-label') || '') + ' ' + (x.textContent || ''))); if (!b) return false; b.click(); return true })()`)
const cardButton = re => ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); const b = c && [...c.querySelectorAll('button')].find(x => ${re}.test((x.textContent || '').trim())); if (!b) return false; b.click(); return true })()`)
const keptNo = () => ev(`(Object.entries(localStorage).find(([k]) => k.startsWith('fitplan_smart_blocks_dismissed'))?.[1]) ?? ''`)

console.log('\nF. "Not now" on the coach\'s card, then Exercise')
await ev(`(() => { try { localStorage.clear() } catch {} })()`)
await open('&block-half', 'chat')
await ask()
check('F1. the coach draws the card', await until(() => has('[data-testid="proposal-card"]'), 20000))
check('F2. "Not now" taps', await cardButton('/^(Not now|Move on)/i'))
check('F3. it is remembered on this phone, for that block', await until(async () => /repeat_block:block1/.test(await keptNo()), 8000), await keptNo())
await goTab('Exercise')
await wait(4000)
check('F4. Exercise is open and does not make the same offer', /exercise/.test(await ev('location.hash')) && !(await has('[data-testid="smart-block-offer"]')))
await shoot('smart-blocks-chat-declined')
await open('&block-half')
check('F5. nor after the app is opened again', !(await has('[data-testid="smart-block-offer"]')))

console.log('\nG. "Move on" on Exercise, then the coach')
await ev(`(() => { try { localStorage.clear() } catch {} })()`)
await open('&block-half', 'chat')
await ask()
check('G1. a card is up in the chat', await until(() => has('[data-testid="proposal-card"]'), 20000))
await goTab('Exercise')
check('G2. Exercise makes the same offer (nobody has answered yet)', await until(() => has('[data-testid="smart-block-offer"]'), 20000))
await tap('[data-testid="smart-block-no"]')
await wait(500)
const weeksBefore = await savedWeeks()
await goTab('Chat|Coach')
await wait(800)
check('G3. the older chat card, tapped, applies nothing', (await cardButton('/^(Apply|Yes|Repeat)/i')) && (await wait(2500), (await savedWeeks()) === weeksBefore), await savedWeeks())
const cards = await ev(`document.querySelectorAll('[data-testid="proposal-card"]').length`)
await ask()
await wait(4000)
check('G4. asked again, the coach does not make the offer again', (await ev(`document.querySelectorAll('[data-testid="proposal-card"]').length`)) === cards && /nothing to change/i.test(await text('body')))
await shoot('smart-blocks-screen-declined')

console.log('\nH. The last block\'s sessions could not be read')
const HOLD = /volume's holding steady/
// Days the strip calls missed, by its own spoken labels.
const missedDays = () => ev(`[...document.querySelectorAll('[aria-label]')].filter(n => /\\bmissed\\b/i.test(n.getAttribute('aria-label'))).length`)
const heldWeeks = () => ev(`(window.__fakeDb?.mesocycle_weeks ?? []).filter(w => /Keeping your volume steady/.test(w.coach_note || '')).length`)
await ev(`(() => { try { localStorage.clear() } catch {} })()`)
await open('&block-half', 'dashboard')
check('H1. (binds) read normally, about a third done: Home says the volume is holding, and it is saved', await until(async () => HOLD.test(await text('body')), 8000) && (await heldWeeks()) === 4, await heldWeeks())
await ev(`(() => { try { localStorage.clear() } catch {} })()`)
await open('&block-half&fail-read=workout_sessions', 'dashboard')
await wait(2500)
check('H2. NOT READ: Home says nothing about holding his volume', !HOLD.test(await text('body')))
check('H3. ...and no week is saved with held sets', (await heldWeeks()) === 0, await heldWeeks())
check('H5. Home\'s week strip calls no day missed', (await missedDays()) === 0, await missedDays())
await shoot('smart-blocks-unread-home')
await goTab('Exercise')
await wait(3500)
check('H4. Exercise is open, with no offer built on it', /exercise/.test(await ev('location.hash')) && !(await has('[data-testid="smart-block-offer"]')))
await shoot('smart-blocks-unread-exercise')
await open('&block-half', 'dashboard')
check('H6. the next open, read: it is decided then', await until(async () => HOLD.test(await text('body')), 8000) && (await heldWeeks()) === 4, await heldWeeks())
check('H7. (binds) and read, the same strip does call the two untrained days missed', await until(async () => (await missedDays()) > 0, 10000), await missedDays())

check('Z. no page errors', pageErrors.length === 0, pageErrors)
console.log(`\n${ran} checks ran, ${failures} failed`)
ws.close(); chrome.kill(); server.close()
process.exit(failures > 0 ? 1 : 0)
