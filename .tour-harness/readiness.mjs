// ---------------------------------------------------------------------------
// THE READINESS CHECK-IN ON THE REAL APP (his 15 Dec 2026 "When signs look off"; docs/plans/readiness-checkin.md).
//
// Boots the whole app (app-boot.html) with ?session-day (today, the anchor's Wednesday, is a training day, week 2) and
// ?run-down (four sessions in the last seven days, the last two rated 9 and 10). At 390x844 unless said:
//   A. one line and three buttons under Start session (his 24 Dec 2026 "I dont like this big wall of questioning"), also at
//      360 px and with 20 px text;  B. "A bit flat": the offer in its place, the list behind Details, Apply saves today
//      lighter (main lift kept, RPE 7), Undo puts it back
//   C. answered today: not asked again;  D. "Good", "Keep it as planned" and starting without answering
//   E. "Something hurts" opens the app's one pain triage; sharp names a professional and changes nothing
//   F. no signs: never asked;  G. paused: never asked
//   H. the coach's propose_readiness_lighter (the model's turn stubbed at the fetch boundary): the same words, Apply
//      saves through the same controller;  I. what the coach is told (the check-in line and the next days)
// WHAT THIS DOES NOT PROVE: what the real model calls, or a phone's sleep and heart rate. PORT 9951, its own.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'
const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => { const p = q.url.split('?')[0]; const f = join(DIST, p); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, r)); const port = server.address().port
const PORT = 9951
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



const savedToday = () => ev(`(() => { const w = (window.__fakeDb?.mesocycle_weeks ?? []).find(r => r.week_number === 2); const d = w && (w.days ?? []).find(x => x.day === 'Wednesday'); return d ? { lightened: !!d.lightened_today, sets: (d.exercises ?? []).map(e => [e.tier, e.sets, e.intensity ?? null]) } : null })()`)
let loads = 0
const open = async (q, tab = 'exercise') => {
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/.tour-harness/app-boot.html?slow=0&session-day&tour=off${q}&n=${++loads}#/tab/${tab}` })
  await until(() => has('nav'), 15000)
  await wait(3500)
}
const clearPhone = async () => { await ev(`(() => { try { localStorage.clear(); localStorage.setItem('fitplan_email_prompt_dismissed_until', '9000000000000000') } catch {} })()`) }
// THE COACH'S TURN, stubbed at the fetch boundary (no model is called): "slept terribly" reaches the new tool. The body
// the app sent is kept, so the driver can read what the coach was told.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    const u = String(url)
    if (u.includes('chat-gemini')) {
      let body = {}
      try { body = JSON.parse((init && init.body) || '{}') } catch {}
      window.__chatBodies = [...(window.__chatBodies || []), body]
      const said = String(body.message || '')
      if (/slept terribly/i.test(said)) return new Response(JSON.stringify({ reply: '', proposal: { kind: 'propose_readiness_lighter', rawArgs: { origin_verbatim_quote: said } } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      return new Response(JSON.stringify({ reply: 'Got it.' }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return realFetch(url, init)
  }
` })
const STRIP = '[data-testid="readiness-strip"]', OFFER = '[data-testid="readiness-offer"]'
const record = () => ev(`(() => { const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_readiness_today')); return k ? JSON.parse(localStorage.getItem(k)) : null })()`)
let font = 0
const size = async (w, h, f) => {
  font = f
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true })
  await ev(`document.documentElement.style.fontSize = '${f ? `${f}px` : ''}'`); await wait(400)
}
/** Every button of a row: its words, whether they are whole, its box. */
const buttonsIn = sel => ev(`(() => { const start = document.querySelector('[data-testid="hero-start"]')?.getBoundingClientRect() ?? { left: 0, right: 0 }; return [...document.querySelectorAll(${JSON.stringify(sel)} + ' button')].filter(b => b.getClientRects().length).map(b => { const r = b.getBoundingClientRect(); const s = document.createRange(); s.selectNodeContents(b); const t = s.getBoundingClientRect(); return { words: b.innerText.trim(), top: Math.round(r.top), h: Math.round(r.height), whole: t.left >= r.left && t.right <= r.right && t.bottom <= r.bottom + 1, inside: r.left >= start.left - 1 && r.right <= start.right + 1, lines: s.getClientRects().length } }) })()`)
const place = () => ev(`(() => { const s = document.querySelector('${STRIP}, ${OFFER}'), b = document.querySelector('[data-testid="hero-start"]'); if (!s || !b) return null; const r = s.getBoundingClientRect(), t = b.getBoundingClientRect(); let boxed = 0; for (let e = s; e && !e.contains(b); e = e.parentElement) { const c = getComputedStyle(e); if (parseFloat(c.borderTopWidth) > 0 || (c.backgroundColor !== 'rgba(0, 0, 0, 0)' && c.backgroundColor !== 'transparent')) boxed++ } return { gap: Math.round(r.top - t.bottom), h: Math.round(r.height), left: Math.round(r.left - t.left), boxed } })()`)

console.log('\nA. Signs look off (two recent sessions rated 9 and 10): one line and three buttons under Start session')
await send('Page.navigate', { url: `http://127.0.0.1:${port}/.tour-harness/app-boot.html` }); await wait(500)
await clearPhone()
await open('&run-down')
check('A1. the strip is drawn', await until(() => has(STRIP), 20000))
const line = await text('[data-testid="readiness-line"]')
check('A2. a few kind words true to the sign, then the one question', line === 'Tough few sessions. How are you feeling today?', line)
check('A3. nothing on Exercise asks about sleep, energy, soreness and stress in rows any more', !(await ev(`/soreness|very sore/i.test(document.body.innerText)`)))
const asked = await place()
check('A4. right under Start session, inside the session\'s card, in no box of its own', !!asked && asked.gap >= 4 && asked.gap <= 24 && asked.left === 0 && asked.boxed === 0, asked)
for (const [w, h, f] of [[390, 844, 0], [360, 740, 0], [360, 740, 20]]) {
  await size(w, h, f)
  const row = await buttonsIn(STRIP), at = `${w} px${f ? `, ${f} px text` : ''}`
  check(`A5. ${at}: Good, A bit flat, Something hurts, whole and on ONE row, each 44 px tall, and no Skip`, row.map(b => b.words).join() === 'Good,A bit flat,Something hurts' && row.every(b => b.whole && b.inside && b.h >= 44 && b.lines === 1 && b.top === row[0].top), row)
  const p = await place()
  check(`A6. ...and slim: under ${f ? 150 : 110} px`, !!p && p.h > 0 && p.h < (f ? 150 : 110), p)
  await rectOf('[data-testid="hero-start"]'); await wait(200)
  await shoot(`readiness-strip-${w}${f ? `-f${f}` : ''}`)
}
check('A7. nothing is saved by asking', (await savedToday())?.lightened !== true)

console.log('\nB. "A bit flat": the offer in the same place, Apply, Undo')
await tap('[data-testid="readiness-flat"]')
check('B1. the offer is drawn, where the question was', await until(() => has(OFFER), 15000) && !(await has(STRIP)) && (await place())?.boxed === 0, await place())
const offer = await text(OFFER)
check('B2. what changes, in one plain line: same weights, fewer sets, 3 in the tank, today only', /Same weights, fewer sets, and stop with 3 reps in the tank\. Just today\./.test(offer), offer)
check('B3. the list is behind Details', !(await has('[data-testid="readiness-lines"]')) && !/→/.test(offer), offer)
for (const [w, h, f] of [[390, 844, 0], [360, 740, 0], [360, 740, 20]]) {
  await size(w, h, f)
  const row = (await buttonsIn(OFFER)).filter(b => b.words !== 'Details')
  check(`B4. ${w} px${f ? `, ${f} px text` : ''}: Make it lighter and Keep it as planned, whole, 44 px tall`, row.map(b => b.words).join() === 'Make it lighter,Keep it as planned' && row.every(b => b.whole && b.inside && b.h >= 44), row)
  await rectOf('[data-testid="hero-start"]'); await wait(200)
  await shoot(`readiness-offer-${w}${f ? `-f${f}` : ''}`)
}
await tap('[data-testid="readiness-details"]')
const list = await until(() => has('[data-testid="readiness-lines"]'), 5000) ? await text('[data-testid="readiness-lines"]') : ''
check('B5. Details lists each lift\'s sets and the effort', /→/.test(list) && /RPE 7/.test(list), list)
await shoot('readiness-offer-details')
await size(390, 844, 0)
check('B6. still nothing saved before the tap', (await savedToday())?.lightened !== true)
const beforeApply = await savedToday()
await tap('[data-testid="readiness-apply"]')
check('B7. one line says so, with Undo', await until(async () => /lighter/i.test(await text('[data-testid="readiness-landed"]')) && has('[data-testid="readiness-undo"]'), 15000), await text('[data-testid="readiness-landed"]'))
const after = await savedToday()
check("B8. today's saved session is lighter", after?.lightened === true, after)
const main = after?.sets.find(s => s[0] === 'tier_1_primary')
const before = beforeApply?.sets.find(s => s[0] === 'tier_1_primary')
const rpeTop = x => Math.max(...[...String(x ?? '').matchAll(/\d+/g)].map(m => Number(m[0])), 0)
check('B9. the main lift loses at most one set (never under 2), effort at RPE 7 or under', !!main && !!before && main[1] >= Math.min(2, before[1]) && main[1] >= before[1] - 1 && rpeTop(main[2]) <= 7, { before: beforeApply, after })
check('B9b. every working exercise is at RPE 7 or under', (after?.sets ?? []).filter(s => s[0] !== 'tier_0_primer').every(s => rpeTop(s[2]) <= 7), after)
check('B10. the session card says it was made lighter (its own Put the full session back)', await until(() => has('[data-testid="lighter-today-undo"]'), 8000))
await rectOf('[data-testid="hero-start"]'); await wait(200)
await shoot('readiness-applied')
await tap('[data-testid="readiness-undo"]')
check('B11. Undo puts the full session back', await until(async () => (await savedToday())?.lightened === false, 15000), await savedToday())

console.log('\nC. Answered today: not asked again')
await open('&run-down')
const kept = await record()
check('C1. the strip is not drawn again today, and the one answer is kept', !(await has(STRIP)) && kept?.feeling === 'flat' && kept?.outcome === 'undone', kept)

console.log('\nD. "Good", "Keep it as planned", and starting without answering')
await clearPhone()
await open('&run-down')
await until(() => has(STRIP), 20000)
await tap('[data-testid="readiness-good"]')
check('D1. Good: the strip goes, with nothing left to read or dismiss', await until(async () => (await record())?.feeling === 'good', 8000) && !(await ev(`!!document.querySelector('[data-testid^="readiness-"]')`)), await record())
check('D2. nothing is saved to the plan', (await savedToday())?.lightened !== true)
await clearPhone()
await open('&run-down')
await until(() => has(STRIP), 20000)
await tap('[data-testid="readiness-flat"]'); await until(() => has(OFFER), 15000); await tap('[data-testid="readiness-decline"]')
check('D3. Keep it as planned: the offer goes, the plan is untouched, and that is his answer', await until(async () => (await record())?.outcome === 'declined', 8000) && !(await has(OFFER)) && (await savedToday())?.lightened !== true, await record())
await clearPhone()
await open('&run-down')
await until(() => has(STRIP), 20000)
await tap('[data-testid="hero-start"]')
check('D4. Start session without answering: the strip goes, and he is not asked again today', await until(async () => (await record())?.outcome === 'skipped', 10000) && !(await has(STRIP)), await record())

console.log('\nE. "Something hurts" goes to the one pain triage')
await clearPhone()
await open('&run-down')
await until(() => has(STRIP), 20000)
await tap('[data-testid="readiness-hurts"]')
check('E1. the pain questions open (niggle / a while / sharp)', await until(() => has('[data-testid="tight-hurt-kind"]'), 10000))
await tap('[data-hurt="red_flag"]')
check('E2. sharp, one-sided or worse names a professional', await until(async () => /physio/.test(await text('[data-testid="tight-red-flag"]')), 8000))
await tap('[data-testid="tight-red-flag-ack"]')
await wait(500)
check('E3. ...and changes nothing', (await savedToday())?.lightened !== true && !(await has(STRIP)))

console.log('\nF. No signs: never asked (not a daily question)')
await clearPhone()
await open('&all-trained')
await wait(2000)
check('F1. no check-in without a sign', !(await has(STRIP)))

console.log('\nG. A paused plan is asked nothing')
await clearPhone()
await open('&run-down&paused-days-ago=1')
await wait(2000)
check('G1. no check-in while paused', !(await has(STRIP)))

console.log('\nH. The coach: his words, the same offer, the same controller')
await clearPhone()
await open('&run-down', 'chat')
const setValue = `(el, v) => { const proto = window.HTMLTextAreaElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }`
await until(() => has('textarea'), 15000)
await ev(`(() => { const t = document.querySelector('textarea'); (${setValue})(t, "Slept terribly and I'm knackered") })()`)
await wait(300)
await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); b && b.click() })()`)
check('H1. a card comes back', await until(() => has('[data-testid="proposal-card"]'), 20000))
const card = await ev(`([...document.querySelectorAll('[data-testid="proposal-card"]')].pop()?.innerText ?? '').replace(/\\s+/g, ' ')`)
check("H2. it leads with the app's own words for what he said", /From what you've said, today is a lower day\./.test(card), card)
await shoot('readiness-chat')
const applied = await ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); const b = c && [...c.querySelectorAll('button')].find(x => /^(Apply|Yes|Lighter)/i.test((x.textContent || '').trim())); if (!b) return false; b.click(); return true })()`)
check('H3. Apply taps', applied)
check("H4. today's session is saved lighter, through the same controller", await until(async () => (await savedToday())?.lightened === true, 15000), await savedToday())

console.log('\nI. The coach is told')
const bodiesBefore = await ev(`(window.__chatBodies || []).length`)
await ev(`(() => { const t = document.querySelector('textarea'); (${setValue})(t, 'thanks') })()`)
await wait(300)
await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); b && b.click() })()`)
check('I0. the turn reached the coach', await until(async () => (await ev(`(window.__chatBodies || []).length`)) > bodiesBefore, 15000))
const told = await ev(`(() => { const b = (window.__chatBodies || []).find(x => /^thanks$/i.test(String(x.message || '').trim())) || {}; const c = b.context || {}; return { r: c.readiness_today || null, d: c.days_around || null } })()`)
check('I1. the check-in line names his answers and that he took it', /TODAY'S CHECK-IN/.test(told?.r ?? '') && /sleep poor/.test(told?.r ?? '') && /took the lighter session/.test(told?.r ?? ''), told)
check("I2. the next days are sent, with today's session and a CLASHES line", /THE APP'S NEXT DAYS/.test(told?.d ?? '') && /Today \(Wednesday\)/.test(told?.d ?? '') && /CLASHES:/.test(told?.d ?? ''), told)

check('Z. no page errors', pageErrors.length === 0, pageErrors)
console.log(`\n${ran} checks ran, ${failures} failed`)
ws.close(); chrome.kill(); server.close()
process.exit(failures > 0 ? 1 : 0)
