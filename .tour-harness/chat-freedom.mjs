// ---------------------------------------------------------------------------
// HIS CONVERSATION OF 31 DEC 2026, IN THE REAL CHAT (docs/plans/chat-freedom.md): "Move Monday's push session to today"
// was refused, sent to the meal tool and answered with a paragraph about weights. It ends here with Push & Press on today
// and Squat & Carry on Saturday, read off the rows the app wrote, and Undo putting both back.
// The model is stubbed at the fetch boundary with the calls the live model made for these words (31 Dec 2026).
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'
import { OPEN_OFFER_DETAILS_SCRIPT } from './driver-kit.mjs'
import { anchorDate, iso as anchorIso, DAY_NAMES } from './anchor.mjs'

const DIST = new URL('./dist/', import.meta.url).pathname
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((req, res) => {
  const p = req.url.split('?')[0]
  const f = join(DIST, p === '/' ? '/.tour-harness/chat.html' : p)
  if (!existsSync(f)) { res.writeHead(404); res.end('nf'); return }
  res.writeHead(200, { 'Content-Type': TYPES[extname(f)] ?? 'application/octet-stream' })
  res.end(readFileSync(f))
})
await new Promise(r => server.listen(0, r))
const port = server.address().port
const PORT = 9763
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms))
let target
for (let i = 0; i < 80; i++) {
  try { const l = await fetch(`http://127.0.0.1:${PORT}/json/list`).then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { target = g.webSocketDebuggerUrl; break } } catch {}
  await wait(250)
}
const ws = new WebSocket(target); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pending = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
const shoot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64')) }

let failures = 0
let ran = 0
const check = (name, ok, detail) => {
  ran++
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 500)}` : ''}`) }
}
const J = JSON.stringify
const iso = n => { const d = anchorDate(); d.setDate(d.getDate() + n); return anchorIso(d) }
const nameOf = n => DAY_NAMES[new Date(`${iso(n)}T12:00:00`).getDay()]
const TODAY = iso(0)

await send('Page.enable'); await send('Runtime.enable')
// His "One line, numbers on tap" (17 Nov 2026): this driver reads what an offer SAYS, so it opens Details as he would.
// The folded default itself is held by verify:offer-text (1e-1f).
await send('Page.addScriptToEvaluateOnNewDocument', { source: OPEN_OFFER_DETAILS_SCRIPT })
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await send('Emulation.setFocusEmulationEnabled', { enabled: true })


await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.__asked = []
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      const b = JSON.parse(init && init.body ? init.body : '{}'), said = String(b.message || '')
      window.__asked.push({ said, refused: b.tool_refused ?? null })
      const offer = (kind, rawArgs) => ({ reply: '', proposal: { kind, rawArgs } })
      const move = (from_date, to_date, how) => offer('propose_session_move', { from_date, to_date, how })
      const out = b.tool_refused ? { reply: 'COACH: Saturday has nothing on it to bring forward. I can put Monday\\'s Push & Press on today instead.' }
        : /upper body/i.test(said) ? offer('propose_session_kind_today', { kind: 'bodybuilding' })
        : /do both/i.test(said) ? move(${J(iso(-2))}, ${J(iso(0))}, 'both')
        : /last week/i.test(said) ? move(${J(iso(-9))}, ${J(iso(0))})
        : /push|swap them/i.test(said) ? move(${J(iso(-2))}, /tofay/i.test(said) ? undefined : ${J(iso(0))})
        : /saturday/i.test(said) ? move(${J(iso(3))}, ${J(iso(0))})
        : /take today off/i.test(said) ? offer('propose_rest_day', { date: ${J(iso(0))} })
        : /friday/i.test(said) ? move(${J(iso(2))}, ${J(iso(0))})
        : { reply: 'Okay.' }
      return new Response(JSON.stringify(out), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return realFetch(url, init)
  }
` })

const setValue = `(el, v) => { Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }`
const say = async text => {
  await ev(`(() => { const t = document.querySelector('textarea'); if (t) (${setValue})(t, ${J(text)}) })()`)
  await wait(400)
  return ev(`(() => { const b = [...document.querySelectorAll('button')].find(b => /send/i.test(b.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })()`)
}
const offers = () => ev(`document.querySelectorAll('[data-testid="proposal-card"][data-offer="text"]').length`)
const lastText = () => ev(`document.body.innerText.replace(/\\s+/g, ' ').slice(-400)`)
const clickLast = label => ev(`(() => { const b = [...document.querySelectorAll('button')].filter(b => b.textContent.trim() === ${J(label)}).pop(); if (!b || b.disabled) return false; b.click(); return true })()`)
const until = async (expr, ms = 10000) => { const t0 = Date.now(); let v = await ev(expr); while (!v && Date.now() - t0 < ms) { await wait(250); v = await ev(expr) } return v }
const boot = async flags => {
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?${flags}` })
  await wait(3000)
  return until(`!!document.querySelector('textarea') && window.__planArrived === true`, 12000)
}

const moves = () => ev(`JSON.stringify((window.__fakeDb?.workout_sessions ?? []).filter(s => s.moved_to_date).map(s => [s.date, s.moved_to_date]).sort())`)
const lastCard = () => ev(`[...document.querySelectorAll('[data-testid="proposal-card"]')].pop()?.innerText.replace(/\\s+/g, ' ') ?? ''`)
const HIS = J([[iso(-2), iso(0)], [iso(0), iso(3)]])
const asks = async text => { const n = await ev('window.__asked.length'); await say(text); await until(`window.__asked.length > ${n}`, 8000); await wait(1500) }

console.log('\nTHE CHAT DOES WHAT HE ASKS\n')
check('0. the chat is up', await boot('freedom=1&n=1') === true)
await asks('Could I have a upper body worjout for today instead?')
check("1. upper body today is his own missed Push & Press, never squats", /do Monday's Push & Press today, and move Squat & Carry to Saturday/.test(await lastText()) || /do Monday's Push & Press today/.test(await ev('document.body.innerText')), await lastText())
await asks("Move Monday's push session to tofay")
const body = await ev(`document.body.innerText.replace(/\\s+/g, ' ')`)
check('2a. the same day offered again names both sessions and where each goes', /do Monday's Push & Press today, and move Squat & Carry to Saturday\?/.test(body), body.slice(-500))
check('2b. ...with the recovery cost as one line, and both today as the other choice', /next to Hinge & Legs \(Friday\)/.test(body) && /Do both today/.test(body))
check('2c. ...and no "This offer has closed" left behind', !/This offer has closed|Offer it again/.test(body))
check('2d. nothing is written before his yes', await moves() === '[]', await moves())
await shoot('chat-freedom-offer')
const askedBefore = await ev('window.__asked.length')
await say('Yes, swap them')
await until(`(window.__fakeDb?.workout_sessions ?? []).filter(s => s.moved_to_date).length === 2`, 8000)
check('3a. his yes does it: Push & Press on today, Squat & Carry on Saturday', await moves() === HIS, await moves())
check('3b. ...without asking the coach, or him, again', await ev('window.__asked.length') === askedBefore)
await shoot('chat-freedom-done')
check('4a. Undo is there', await until(`[...document.querySelectorAll('button')].some(b => /^Undo$/.test(b.textContent.trim()))`, 4000) === true)
await clickLast('Undo'); await wait(1500)
check('4b. ...and puts both days back', await moves() === '[]', await moves())

check('5. fresh page', await boot('freedom=1&n=2') === true)
await asks('Move the session from last week to today')
const said = await ev(`document.body.innerText`)
check('5a. a tool that could not run goes back to the coach with the reason', await ev(`window.__asked.some(a => a.refused && a.refused.tool === 'propose_session_move' && a.refused.why.length > 10)`) === true, await ev('JSON.stringify(window.__asked)'))
check("5b. ...and he reads the coach's words, not the app's", /COACH: Saturday has nothing/.test(said) && !/stays inside its own week/.test(said), said.slice(-300))

await asks('Move Saturdays workout to today')
check("5c. a day with nothing on it is said so, never turned round into moving today's away", !/put today's Squat & Carry on Saturday/.test(await ev(`document.body.innerText`)) && await ev(`window.__asked.at(-1).refused?.why?.includes("There's no session on Saturday")`) === true, await ev('JSON.stringify(window.__asked.at(-1))'))
await asks('swap Saturday with today')
check('5d. ...a swap with a rest day moves the one session there is', /put today's Squat & Carry on Saturday/.test(await ev(`document.body.innerText`)))

check('5e. fresh page', await boot('freedom=1&n=4') === true)
await asks('take today off')
await asks("Move Monday's push session to today")
check('5f. a newer offer for the day, of another kind, is the only one left open', await ev(`(window.__fakeDb?.pending_actions ?? []).filter(p => p.status === 'pending').map(p => p.kind).join()`) === 'propose_session_move', await ev(`JSON.stringify((window.__fakeDb?.pending_actions ?? []).map(p => [p.kind, p.status]))`))

check('6. fresh page', await boot('freedom=1&n=3') === true)
await asks("Do both today, Monday's push and the squats")
const both = await ev(`document.body.innerText.replace(/\\s+/g, ' ')`)
check('6a. both on one day is offered, with the cost said', /add Push & Press to today, as well as what's already there/.test(both) && /Two sessions in one day/.test(both) && !/Instead of today/.test(both), both.slice(-400))
await clickLast('Apply'); await until(`(window.__fakeDb?.own_workouts ?? []).length > 0 || Object.keys(localStorage).some(k => /own/i.test(k) && /Push & Press/.test(localStorage.getItem(k)))`, 6000)
check('6b. ...and it goes on beside the plan, which stays', await moves() === '[]' && await ev(`Object.keys(localStorage).some(k => /own/i.test(k) && /Push & Press/.test(localStorage.getItem(k))) || (window.__fakeDb?.own_workouts ?? []).length > 0`) === true)
await shoot('chat-freedom-both')

console.log(`\n${ran} checks ran.`)
ws.close(); chrome.kill(); server.close()
if (failures > 0) { console.error(`${failures} check(s) failed.`); process.exit(1) }
