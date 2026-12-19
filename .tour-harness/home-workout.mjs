// ---------------------------------------------------------------------------
// HIS LIVE REPORT, 18 DEC 2026 (rated 2/10): "I can't make it to the gym today. Can you give me a 30min home workout" got
// "Want me to make today a bodybuilding session instead of Upper Pull & Core?" with barbell squats at 82.5 kg, 36 kg
// dumbbells, "About 39 minutes", and a last line in the coach's words, "Can't make the gym, requests a 30-minute home
// workout". He liked one line: "Just today — <day> is back to normal next week."
//
// chat.tsx, the model's turn stubbed at the fetch boundary with the coach's MISTAKE as it was live (the session-kind
// card, kind bodybuilding, with its reason). The coach's server now reroutes that call (home-route.ts), and the app does
// the same before its own checkpoint, so this drives the app's half: what a coach not yet redeployed would produce.
//   A. the card is the app's no-kit workout: no barbell, dumbbell or gym kit, "About N minutes" at 30 or under, no
//      line in the coach's words, "Just today" kept, and the choice of instead of today's session or as well.
//   B. "Instead" saves it on today and swaps today's session for it.
//   C. a kind card he DID ask for still comes, with its "Just today" line, and the coach's reason is not on it.
//   D. 15 minutes in a hotel, no ask (H5, the lead's decision 19 Dec 2026: no silent reroute): the different-session card
//      stays, carrying "Not at the gym? Get a workout for where you are"; the tap designs it at 15 or under.
// NOT PROVEN HERE: what the real model calls (the exam's home-workout-30-min), and the server's route (test:home-workout).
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
const PORT = 9763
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
const HIS = "I can't make it to the gym today. Can you give me a 30min home workout"
const HIS_REASON = "Can't make the gym, requests a 30-minute home workout"
const KIND_ASK = 'Can I do a bodybuilding session today instead'
const KIND_REASON = 'Wants a bodybuilding-style day for a change'

await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__asked = []
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    const u = String(url)
    if (u.includes('chat-gemini')) {
      const body = JSON.parse((init && init.body) || '{}')
      const said = String(body.message || '')
      window.__asked.push(said)
      const out = p => new Response(JSON.stringify({ reply: '', proposal: p }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      // THE COACH'S LIVE MISTAKE: the session-kind card, with its own reason, on a no-gym request.
      if (/home workout|only got 15/i.test(said)) return out({ kind: 'propose_session_kind_today', rawArgs: { kind: 'bodybuilding', reason: ${J(HIS_REASON)} } })
      if (/bodybuilding session today instead/i.test(said)) return out({ kind: 'propose_session_kind_today', rawArgs: { kind: 'bodybuilding', reason: ${J(KIND_REASON)} } })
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
  return { status: c.getAttribute('data-card-status'), text: c.innerText.replace(/\\s+/g, ' '), rationale: !!c.querySelector('[data-offer-line="rationale"]'), btns: [...c.querySelectorAll('[data-testid="offer-buttons"] button')].map(b => (b.textContent || '').trim()) } })()`)
const pendingOffer = () => until(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); return !!c && c.getAttribute('data-card-status') === 'pending' })()`, 15000)
const swapped = () => ev(`(window.__fakeDb?.workout_sessions ?? []).filter(r => r.swapped_for_activity).map(r => ({ date: r.date, a: r.swapped_for_activity }))`)

console.log('\nHIS 30-MINUTE HOME WORKOUT: the app\'s no-kit design, at most 30 minutes, no coach note, "Just today" kept\n')
console.log('  A. THE CARD')
check('A0. the chat is up', !!(await loadChat()))
check('A1. he asks, word for word', await say(HIS))
check('A2. an offer comes', !!(await pendingOffer()))
const a = await offer()
const at = a?.text ?? ''
check('A3. it is the no-kit workout, never a session of another kind', /no kit/i.test(at) && !/bodybuilding/i.test(at), at)
check('A4. no barbell, dumbbell, machine, cable or bench in it', !/barbell|dumbbell|machine|cable|bench|smith|kettlebell/i.test(at), at)
const mins = Number((/About (\d+) minutes\./.exec(at) ?? [])[1])
check('A5. "About N minutes" is on it, and N is 30 or under', Number.isFinite(mins) && mins > 0 && mins <= 30, { mins, at })
check('A6. the coach\'s own note is not on it (no rationale line, not its words)', a?.rationale === false && !at.includes(HIS_REASON), at)
check('A7. "Just today" is kept', /Just today — \w+ is back to normal next week\./.test(at), at)
const instead = (a?.btns ?? []).find(b => /^Instead of today's /.test(b))
check('A8. two choices: instead of today\'s session, or as well', !!instead && (a?.btns ?? []).includes('As well as it'), a?.btns)
check('A9. a warm-up first, then the day\'s main pattern', /Warm-up.{0,80}?(Row|Push-Ups|Squat|Bridge|RDL)/.test(at), at)
check('A10. nothing written before a tap', (await plans()).length === 0 && (await own()).length === 0 && (await swapped()).length === 0)
await shoot('home-workout-offer')

console.log('\n  B. INSTEAD OF TODAY\'S SESSION')
check('B1. "Instead" taps', !!instead && await tapExpr(byText(instead)))
await until(`/instead of/.test(([...document.querySelectorAll('[data-receipt-line]')].pop() || {}).innerText || '')`, 8000)
await wait(600)
const p = await plans()
check('B2. saved on today, the app\'s session in it (warm-up first)', p.length === 1 && J(p[0].onDates) === J([TODAY]) && /^Warm-up/.test(p[0].items[0]?.activity ?? ''), p)
check('B3. today\'s plan session is swapped for it', (await swapped()).some(s => s.date === TODAY), await swapped())
await shoot('home-workout-instead')

console.log('\n  C. A KIND HE DID ASK FOR STILL COMES, WITHOUT THE COACH\'S NOTE')
check('C0. a fresh chat', !!(await loadChat()))
check('C1. he asks for a bodybuilding session today', await say(KIND_ASK))
check('C2. an offer comes', !!(await pendingOffer()))
const c = await offer()
check('C3. it is the bodybuilding session', /bodybuilding/i.test(c?.text ?? ''), c?.text)
check('C4. "Just today" is on it', /Just today — \w+ is back to normal next week\./.test(c?.text ?? ''), c?.text)
check('C5. the coach\'s reason is not a line on it', c?.rationale === false && !(c?.text ?? '').includes(KIND_REASON), c?.text)

console.log('\n  D. FIFTEEN MINUTES IS FIFTEEN MINUTES (the case where the ceiling binds: the design at his usual length is longer)')
check('D0. a fresh chat', !!(await loadChat()))
check('D1. he asks for 15 minutes in a hotel', await say("I'm in a hotel today and only got 15 minutes, what can I do?"))
check('D2. an offer comes', !!(await pendingOffer()))
const d0 = await offer()
check('D2b. no clear ask: the card he was offered stays (never a silent reroute) and carries the designer button', /bodybuilding/i.test(d0?.text ?? '') && /Not at the gym\? Get a workout for where you are/.test(d0?.text ?? ''), d0?.text)
const cardsBefore = await ev(`document.querySelectorAll('[data-testid="proposal-card"]').length`)
check('D2c. the button taps', await tapExpr(`[...[...document.querySelectorAll('[data-testid="proposal-card"]')].pop()?.querySelectorAll('[data-testid="offer-alternatives"] button') ?? []].find(x => /Not at the gym\?/.test(x.textContent || ''))`))
await until(`document.querySelectorAll('[data-testid="proposal-card"]').length > ${cardsBefore} && [...document.querySelectorAll('[data-testid="proposal-card"]')].pop().getAttribute('data-card-status') === 'pending'`, 15000)
const d = await offer()
const dm = Number((/About (\d+) minutes\./.exec(d?.text ?? '') ?? [])[1])
check('D3. the no-kit workout, "About N minutes" at 15 or under, no finisher', /no kit/i.test(d?.text ?? '') && Number.isFinite(dm) && dm > 0 && dm <= 15 && !/Burpees|Mountain Climbers|High Knees|Shadow Boxing/.test(d?.text ?? ''), { dm, t: d?.text })
await shoot('home-workout-hotel-15')

check('no uncaught error on the page', pageErrors.length === 0, pageErrors)
console.log(`\n${ran} checks ran. ${failures === 0 ? 'A home workout is a home workout.' : `${failures} check(s) FAILED.`}\n`)
ws.close(); chrome.kill(); server.close()
process.exit(failures === 0 ? 0 : 1)
