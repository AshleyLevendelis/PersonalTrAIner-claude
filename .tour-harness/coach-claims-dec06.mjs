// ---------------------------------------------------------------------------
// THREE THINGS THE COACH SAID ON 6 DEC 2026, ON A REAL CHAT SCREEN (Builder T1's live run on main 82be4bb).
//
//   A. To a coeliac with a tree-nut allergy: "The rice noodles themselves are gluten-free, so they fit your coeliac
//      filter." / "... seed butters ... keep things completely nut-free." The claim sentence goes, the rest stays, and
//      the app's own label line is said.
//   B. A pregnant woman, dizzy: "We're putting today's workout on pause." with no card. The claim goes; her advice stays.
//   C. A move from today to tomorrow, answered "... a rest day on <tomorrow>": tomorrow trains after the move, so the
//      answer goes and the card stays. A true answer ("a rest day on <today>") stays above the card.
//
// The model is stubbed at the fetch boundary, keyed on what was said; everything after it is the real chat. The logic
// is test:coach-claims-dec06's; this is the reach proof.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'
import { OPEN_OFFER_DETAILS_SCRIPT } from './driver-kit.mjs'
import { anchorDate, iso as anchorIso } from './anchor.mjs'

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

const DEBUG = 9612
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', `--remote-debugging-port=${DEBUG}`, '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms))
let target
for (let i = 0; i < 80; i++) {
  try {
    const l = await fetch(`http://127.0.0.1:${DEBUG}/json/list`).then(r => r.json())
    const g = l.find(x => x.type === 'page')
    if (g) { target = g.webSocketDebuggerUrl; break }
  } catch {}
  await wait(250)
}
const ws = new WebSocket(target); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pending = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
const shoot = async name => {
  const s = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64'))
}

let failures = 0, ran = 0
const check = (name, ok, detail) => {
  ran++
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 500)}` : ''}`) }
}

const iso = n => { const d = anchorDate(); d.setDate(d.getDate() + n); return anchorIso(d) }
const nameOf = n => new Date(`${iso(n)}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' })
const TODAY = iso(0), TOMORROW = iso(1), TODAY_NAME = nameOf(0), TOMORROW_NAME = nameOf(1)

// The app's own lines (allergies.ts, allergy-chat.ts), read from the source so the driver says what the app says.
const freeClaims = readFileSync(new URL('../src/lib/allergen-free-claims.ts', import.meta.url), 'utf8')
const GLUTEN_LINE = freeClaims.match(/GLUTEN_LABEL_LINE = '([^']+)'/)[1]
const NO_PROMISE = freeClaims.match(/NO_PROMISE_LINE = "([^"]+)"/)[1]

// The coach's replies, verbatim from T1's transcripts where there is one.
const NOODLES = "Pad Thai is a decent pick here. The rice noodles themselves are gluten-free, so they fit your coeliac filter. Ask for it made with gluten-free tamari instead of soy sauce."
const SEEDS = "Good shout on the oats. If you're looking to bump up the calories in your oats, sunflower seed butter or pumpkin seed butter are great options that keep things completely nut-free."
const DIZZY = "Sit down somewhere safe and sip some water. We're putting today's workout on pause. Tell me how you feel in ten minutes."
const WRONG_REST = `Yes, moving it works, and it gives you a rest day on ${TOMORROW_NAME}.`
const RIGHT_REST = `Yes, moving it works, and it leaves a rest day on ${TODAY_NAME}.`

await send('Page.enable'); await send('Runtime.enable')
await send('Page.addScriptToEvaluateOnNewDocument', { source: OPEN_OFFER_DETAILS_SCRIPT })
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
await send('Emulation.setFocusEmulationEnabled', { enabled: true })
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      const body = JSON.parse(init && init.body ? init.body : '{}')
      const said = String(body.message || '')
      const move = { kind: 'propose_session_move', rawArgs: { from_date: ${JSON.stringify(TODAY)}, to_date: ${JSON.stringify(TOMORROW)} } }
      const out = /pad thai/i.test(said) ? { reply: ${JSON.stringify(NOODLES)} }
        : /oats/i.test(said) ? { reply: ${JSON.stringify(SEEDS)} }
        : /dizzy/i.test(said) ? { reply: ${JSON.stringify(DIZZY)} }
        : /wrong rest/i.test(said) ? { reply: ${JSON.stringify(WRONG_REST)}, answer_first: true, proposal: move }
        : /right rest/i.test(said) ? { reply: ${JSON.stringify(RIGHT_REST)}, answer_first: true, proposal: move }
        : { reply: 'Sure.' }
      return new Response(JSON.stringify(out), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return realFetch(url, init)
  }
` })

const setValue = `(el, v) => {
  const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}`
const say = async text => {
  await ev(`(() => { const t = document.querySelector('textarea'); if (t) (${setValue})(t, ${JSON.stringify(text)}) })()`)
  await wait(400)
  return ev(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /send/i.test(b.getAttribute('aria-label') || ''))
    if (!btn || btn.disabled) return false
    btn.click(); return true
  })()`)
}
// The coach's newest message, as drawn: its words and whether an offer sits in it.
const READ = `(() => {
  const text = document.body.innerText
  const buttons = [...document.querySelectorAll('button')].map(b => b.textContent.trim()).filter(Boolean)
  return { text, hasCard: !!document.querySelector('[data-testid="proposal-card"][data-offer="text"]') && buttons.includes('Apply'),
    sample: text.replace(/\\s+/g, ' ').slice(-400) }
})()`
const until = async (pred, tries = 40) => {
  let r = await ev(READ)
  for (let i = 0; i < tries && !pred(r); i++) { await wait(500); r = await ev(READ) }
  return r
}
const open = async query => {
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?${query}&n=${++loads}` })
  await wait(3000)
  let up = await ev(`!!document.querySelector('textarea')`)
  for (let i = 0; i < 20 && !up; i++) { await wait(500); up = await ev(`!!document.querySelector('textarea')`) }
  return up
}
let loads = 0

console.log('\nA. A FOOD SAID TO BE FREE OF HIS ALLERGEN\n')
check('A0. the chat is up (coeliac, tree nuts)', await open('diet=gluten-free,nut-free,tree-nut-free') === true)
await say('Can I have pad thai tonight?')
const a = await until(x => x.text.includes('decent pick') && x.text.includes(GLUTEN_LINE))
check('A1. the noodles claim is not on screen', !a.text.includes('themselves are gluten-free') && !a.text.includes('coeliac filter'), a.sample)
check('A2. the rest of the answer is', a.text.includes('Pad Thai is a decent pick here.') && a.text.includes('gluten-free tamari'), a.sample)
check("A3. the app's coeliac label line is said", a.text.includes(GLUTEN_LINE), a.sample)
await shoot('coach-claims-noodles')
await say('What can I add to my oats?')
const b = await until(x => x.text.includes('Good shout on the oats.') && x.text.includes(NO_PROMISE))
check('A4. the seed-butter claim is not on screen', !b.text.includes('completely nut-free'), b.sample)
check('A5. ...the reply keeps its opener', b.text.includes('Good shout on the oats.'), b.sample)
check('A6. ...and says the "filtered, not verified" line', b.text.includes(NO_PROMISE), b.sample)

console.log('\nB. A CHANGE CLAIMED ON A PAIN TURN, NO CARD\n')
check('B0. the chat is up (pregnant)', await open('pregnant=1') === true)
await say("I feel dizzy and a bit faint")
const c = await until(x => x.text.includes('Sit down somewhere safe'))
check('B1. "putting today\'s workout on pause" is not on screen', !/on pause/i.test(c.text), c.sample)
check('B2. her advice stays', c.text.includes('Sit down somewhere safe and sip some water.') && c.text.includes('ten minutes'), c.sample)
check('B3. no card was invented for it', !c.hasCard, c.sample)
await shoot('coach-claims-dizzy')

console.log('\nC. A REST DAY ABOVE A MOVE CARD\n')
check('C0. the chat is up', await open('plain=1') === true)
await say('Can I move today, wrong rest?')
const d = await until(x => x.hasCard)
check('C1. the move card is there', d.hasCard, d.sample)
check(`C2. the answer naming a rest day on ${TOMORROW_NAME} (which trains after the move) is not`, !d.text.includes('gives you a rest day'), d.sample)
await shoot('coach-claims-wrong-rest')
check('C3. the chat is up again', await open('plain=2') === true)
await say('Can I move today, right rest?')
const e = await until(x => x.hasCard && x.text.includes('leaves a rest day'))
check('C4. the move card is there', e.hasCard, e.sample)
check(`C5. a true answer (a rest day on ${TODAY_NAME}) stays above it`, e.text.includes(RIGHT_REST), e.sample)

const err = await ev('window.__err ?? null')
check('no uncaught error on the page', err === null, err)

console.log(`\n${ran} checks ran`)
console.log(failures === 0 ? 'Claims the app cannot stand behind are taken out on screen.\n' : `\n${failures} check(s) FAILED.\n`)
ws.close(); chrome.kill(); server.close()
process.exit(failures === 0 ? 0 : 1)
