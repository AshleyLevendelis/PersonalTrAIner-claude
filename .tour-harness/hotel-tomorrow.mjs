// ---------------------------------------------------------------------------
// HIS HOTEL REPORT (Builder E15, 10 Dec 2026): "I don't have time to go to the gym tomorrow morning. Can you give me a
// workout that I can do at home or in the hotel room?" got "start ... now", ten minutes of burpees first, a line about
// the boxes, and a card that timed out.
//
// chat.tsx, the model's turn stubbed at the fetch boundary with the coach's MISTAKES (mode 'start', its own list with
// conditioning first) and design 'no_kit':
//   A. the card is for tomorrow morning, the app's design (warm-up, strength, conditioning last as intervals), no screen
//      narration, and two choices: instead of tomorrow's session, or as well.
//   B. Instead: saved for tomorrow AND tomorrow's session swapped for it; Undo puts both back.
//   C. As well: saved for tomorrow, tomorrow's session left alone.
//   D. the card timed out (the real clock moved on): "Offer it again" sends his request again and a live offer comes back.
// NOT PROVEN HERE: what the real model calls (the exam's hotel cases), the Exercise tab drawing the swapped day.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'
import { OPEN_OFFER_DETAILS_SCRIPT } from './driver-kit.mjs'

const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => {
  const p = q.url.split('?')[0]
  const page = new URL(q.url, 'http://x').searchParams.get('page') === 'chat' ? '/.tour-harness/chat.html' : '/.tour-harness/real.html'
  const f = join(DIST, p === '/' ? page : p)
  if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return }
  r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f))
})
await new Promise(r => server.listen(0, r)); const port = server.address().port
const PORT = 9761
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms)); let t
for (let i = 0; i < 80; i++) { try { const l = await fetch(`http://127.0.0.1:${PORT}/json/list`).then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {} await wait(250) }
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map(); const pageErrors = []
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data)
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) }
  if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params?.exceptionDetails?.exception?.description ?? m.params?.exceptionDetails?.text)
})
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
const shoot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64')) }
await send('Page.enable'); await send('Runtime.enable')
// His "One line, numbers on tap" (17 Nov 2026): this driver reads what an offer SAYS, so it opens Details as he would.
// The folded default itself is held by verify:offer-text (1e-1f).
await send('Page.addScriptToEvaluateOnNewDocument', { source: OPEN_OFFER_DETAILS_SCRIPT })
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await send('Emulation.setFocusEmulationEnabled', { enabled: true })

let failures = 0
let ran = 0
const check = (name, ok, detail) => {
  ran++
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 460)}` : ''}`) }
}

const J = JSON.stringify
const pointAt = async at => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }) }
const centreOf = expr => ev(`(() => { const n = ${expr}; if (!n) return null; n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null })()`)
const tapExpr = async expr => { const at = await centreOf(expr); if (!at) return false; await wait(150); const again = await centreOf(expr); await pointAt(again ?? at); await wait(500); return true }
const q = sel => `document.querySelector(${J(sel)})`
const byText = (text, tag = 'button') => `[...document.querySelectorAll(${J(tag)})].reverse().find(b => (b.textContent || '').replace(/\\s+/g, ' ').trim() === ${J(text)})`
/** (kept from the template) RE-ANCHORED 31 Oct 2026 (Exercise 2a): the two ways to add are at the foot, each one tap — "Add exercise", and
 *  "I also did…" for work off the plan. Asked for by what they do, never by their words. */
const openAddChoice = async label => tapExpr(q(/unplanned/i.test(label) ? '[data-testid="add-unplanned"]' : '[data-testid="add-exercise"]'))
const until = async (expr, ms = 8000) => { const t0 = Date.now(); let v = await ev(expr); while (!v && Date.now() - t0 < ms) { await wait(200); v = await ev(expr) } return v }
const typeText = async text => { for (const ch of String(text)) { await send('Input.dispatchKeyEvent', { type: 'keyDown', text: ch, key: ch }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch }) } await wait(250) }
const texts = sel => ev(`[...document.querySelectorAll(${J(sel)})].map(n => n.innerText.replace(/\\s+/g, ' ').trim())`)

let loads = 0
const TODAY = '2026-09-16'
const own = () => ev(`(() => { const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_own_workouts_v1:')); return k ? JSON.parse(localStorage.getItem(k)) : [] })()`)
const plans = () => ev(`(() => { const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_own_plans_v1:')); return k ? JSON.parse(localStorage.getItem(k)).filter(p => !p.deleted) : [] })()`)


// A REAL-CLOCK SHIFT, for the expired card: the card's window is measured on the real clock (ProposalCard).
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  // THE CARD'S TEN-MINUTE WINDOW, RUN FAST (D only): a timer of over a minute fires in 300 ms. Harness only.
  if (sessionStorage.getItem('__fastTimers')) { const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms > 60000 ? 300 : ms, ...a) }
  window.__asked = []
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    const u = String(url)
    if (u.includes('chat-gemini')) {
      const body = JSON.parse((init && init.body) || '{}')
      const said = String(body.message || '')
      window.__asked.push(said)
      const out = p => new Response(JSON.stringify({ reply: '', proposal: p }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      // THE COACH GETS IT WRONG ON PURPOSE, as it did live: "start" now, and its own list with conditioning first.
      if (/hotel room/i.test(said)) return out({ kind: 'propose_own_workout', rawArgs: { mode: 'start', name: 'Hotel Room Workout', design: 'no_kit', items: [{ cardio: 'Burpees', minutes: 10 }, { exercise: 'Push-Ups' }] } })
      return new Response(JSON.stringify({ reply: '' }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return realFetch(url, init)
  }
` })
const setValue = `(el, v) => { const proto = window.HTMLTextAreaElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }`
const say = async text => {
  await ev(`(() => { const t = document.querySelector('textarea'); if (t) (${setValue})(t, ${J(text)}) })()`)
  await wait(300)
  return ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })()`)
}
const loadChat = async (extra = '') => {
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?page=chat${extra}&n=${++loads}` })
  const up = await until(`!!document.querySelector('textarea')`, 15000)
  await ev(`Object.keys(localStorage).filter(k => k.startsWith('fitplan_own_')).forEach(k => localStorage.removeItem(k))`)
  return up
}
const offer = () => ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); if (!c) return null;
  return { status: c.getAttribute('data-card-status'), text: c.innerText.replace(/\\s+/g, ' '), btns: [...c.querySelectorAll('[data-testid="offer-buttons"] button')].map(b => (b.textContent || '').trim()) } })()`)
const pendingOffer = () => until(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); return !!c && c.getAttribute('data-card-status') === 'pending' })()`, 15000)
const swapped = () => ev(`(window.__fakeDb?.workout_sessions ?? []).filter(r => r.swapped_for_activity).map(r => ({ date: r.date, a: r.swapped_for_activity }))`)
const TOMORROW = '2026-09-17'
const ASK = "Hey coach, I don't have time to go to the gym tomorrow morning. Can you give me a workout that I can do at home or in the hotel room?"

console.log('\nHIS HOTEL REPORT: "tomorrow morning" is tomorrow, the app designs the session, Instead / As well as\n')
console.log('  A. THE CARD')
// ?day=rest: today is a rest day and TOMORROW trains (the fixture's own days), so tomorrow holds a plan session.
check('A0. the chat is up', !!(await loadChat('&day=rest')))
check('A1. he asks, word for word', await say(ASK))
check('A2. an offer comes', !!(await pendingOffer()))
const a = await offer()
const at = a?.text ?? ''
check('A3. it is for TOMORROW MORNING, never "start ... now"', /set up \*?\*?Hotel Room Workout\*?\*? for tomorrow morning/i.test(at) && !/start[^.?]*\bnow\b/i.test(at), at)
// The fixture's tomorrow is "Upper Pull & Core": the design keeps its pattern (a row first), whatever the day is called.
check('A4. the app\'s design, not the coach\'s list: a warm-up, then the day\'s main pattern (a pull day opens with a row), no 10 minutes of burpees',
  /^Want me to set up[^?]*\? (?:Hide details )?Warm-up.{0,60}?: 4 min (?:Towel|Table) Row/.test(at) && !/Burpees: 10 min|Burpees · 10 min/.test(at) && !/Push-Ups/.test(at), at)
check('A5. any conditioning is last, as intervals ("30 seconds on")', !/Burpees/.test(at) || (at.lastIndexOf('Burpees') > at.indexOf('Plank') && /seconds on/.test(at)), at)
check('A6. it never describes the screen', !/in the boxes|tick a set|nothing is logged until/i.test(at), at)
const instead = (a?.btns ?? []).find(b => /^Instead of tomorrow's /.test(b))
check('A7. two choices: instead of tomorrow\'s session, or as well', !!instead && (a?.btns ?? []).includes('As well as it'), a?.btns)
check('A8. nothing written before a tap', (await plans()).length === 0 && (await own()).length === 0 && (await swapped()).length === 0)
await shoot('hotel-tomorrow-offer')

console.log('\n  B. INSTEAD OF TOMORROW\'S SESSION')
check('B1. "Instead" taps', !!instead && await tapExpr(byText(instead)))
await until(`/instead of/.test(([...document.querySelectorAll('[data-receipt-line]')].pop() || {}).innerText || '')`, 8000)
await wait(600)
const p = await plans()
check('B2. saved for tomorrow, the app\'s session in it (warm-up first, a row next)', p.length === 1 && J(p[0].onDates) === J([TOMORROW]) && /^Warm-up/.test(p[0].items[0]?.activity ?? '') && /Row$/.test(p[0].items[1]?.name ?? ''), p)
check('B3. ...nothing started today', (await own()).length === 0)
check('B4. tomorrow\'s plan session is swapped for it (the day-swap road)', J(await swapped()) === J([{ date: TOMORROW, a: 'Hotel Room Workout' }]), await swapped())
const rc = await ev(`(() => { const n = [...document.querySelectorAll('[data-receipt-line]')].pop(); return n ? n.innerText.replace(/\\s+/g, ' ').trim() : null })()`)
check('B5. the receipt says what it replaced, with an Undo', /Hotel Room Workout instead of/.test(rc ?? '') && /Undo/.test(rc ?? ''), rc)
await shoot('hotel-tomorrow-instead')
check('B6. Undo taps', await tapExpr(byText('Undo')))
await wait(1500)
check('B7. ...the workout is gone and tomorrow\'s session is back', (await plans()).length === 0 && (await swapped()).length === 0, { p: await plans(), s: await swapped() })

console.log('\n  C. AS WELL AS IT')
check('C0. a fresh chat', !!(await loadChat('&day=rest')))
check('C1. he asks', await say(ASK))
check('C2. an offer comes', !!(await pendingOffer()))
check('C3. "As well as it" taps', await tapExpr(byText('As well as it')))
await until(`/Workout set up/.test(document.body.innerText)`, 8000)
await wait(600)
check('C4. saved for tomorrow, and tomorrow\'s session left as it is', (await plans()).length === 1 && (await plans())[0].onDates[0] === TOMORROW && (await swapped()).length === 0, { p: await plans(), s: await swapped() })

console.log('\n  D. AN OFFER THAT TIMED OUT IS ONE TAP FROM COMING BACK')
await ev(`sessionStorage.setItem('__fastTimers', '1')`)
check('D0. a fresh chat', !!(await loadChat('&day=rest')))
check('D1. he asks', await say(ASK))
await until(`!!document.querySelector('[data-testid="proposal-offer-again"]')`, 15000)
const d = await offer()
check('D3. the card says it has closed, and offers it again', d?.status === 'expired' && /This offer has closed\./.test(d?.text ?? '') && !!(await ev(`!!document.querySelector('[data-testid="proposal-offer-again"]')`)), d)
await shoot('hotel-offer-again')
await ev('window.__asked = []')
check('D4. "Offer it again" taps', await tapExpr(`document.querySelector('[data-testid="proposal-offer-again"]')`))
await until(`window.__asked.length > 0`, 8000)
check('D5. ...his own request goes again, so the offer is rebuilt against today', J(await ev('window.__asked')) === J([ASK]), await ev('window.__asked'))
check('D6. ...and a new offer is back', (await ev(`document.querySelectorAll('[data-testid="proposal-card"]').length`)) >= 2)
await ev(`sessionStorage.removeItem('__fastTimers')`)

console.log('\n  E. TONIGHT IS LATER TODAY, NEVER "START NOW" (the case where only the time rule, not the date, decides)')
check('E0. a fresh chat', !!(await loadChat()))
check('E1. he asks for tonight', await say("I'm in a hotel room tonight with no gym, can you give me something for this evening?"))
check('E2. an offer comes', !!(await pendingOffer()))
const e = await offer()
check('E3. it is set up for tonight, on today, never started now', /set up \*?\*?Hotel Room Workout\*?\*? for tonight/i.test(e?.text ?? '') && !/start[^.?]*\bnow\b/i.test(e?.text ?? ''), e?.text)
check('E4. today holds a session, so it asks: instead of today\'s, or as well', (e?.btns ?? []).some(b => /^Instead of today's /.test(b)) && (e?.btns ?? []).includes('As well as it'), e?.btns)

check('no uncaught error on the page', pageErrors.length === 0, pageErrors)
console.log(`\n${ran} checks ran. ${failures === 0 ? 'Tomorrow is tomorrow.' : `${failures} check(s) FAILED.`}\n`)
ws.close(); chrome.kill(); server.close()
process.exit(failures === 0 ? 0 : 1)
