import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'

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

const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', '--remote-debugging-port=9623', '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms))
let target
for (let i = 0; i < 80; i++) {
  try {
    const l = await fetch('http://127.0.0.1:9623/json/list').then(r => r.json())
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
let failures = 0
let ran = 0
const check = (name, ok, detail) => {
  ran++
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}


// "JUST TODAY" NEVER REWRITES A DAY GONE BY (device test 29 Nov 2026, B1): on a Sunday, a coach swap for Thursday
// rewrote LAST Thursday. The harness's today is a Wednesday, so the Monday of its Monday-to-Sunday week is behind it:
// the same shape. The coach is stubbed to reach for a swap on "Monday" (what the deployed coach does); the app decides
// which Monday that is, and the card and the receipt say it.
await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await send('Emulation.setFocusEmulationEnabled', { enabled: true })
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    const u = String(url)
    if (u.includes('chat-gemini')) {
      const said = String(JSON.parse((init && init.body) || '{}').message || '')
      const offer = (kind, rawArgs) => new Response(JSON.stringify({ reply: '', proposal: { kind, rawArgs } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      if (/run yesterday/i.test(said)) return offer('propose_cardio_session', { day: 'Tuesday', activity: 'Run', minutes: 30, target_rpe: 5, origin_verbatim_quote: said })
      if (/lighter/i.test(said)) return offer('propose_volume_change', { day: 'Monday', direction: 'lighter', scope: 'today', reason: 'Tired.' })
      if (/swap my rest-ahead lift/i.test(said)) return offer('propose_exercise_swap', { day: '', old_item: window.__restAhead?.lift, new_item: 'leg press', scope: 'today', reason: 'Fancy a change.' })
      if (/swap my zercher/i.test(said)) return offer('propose_exercise_swap', { day: '', old_item: 'Zercher Good Morning', new_item: 'leg press', scope: 'today', reason: 'Fancy a change.' })
      if (/last monday/i.test(said)) return offer('propose_exercise_swap', { day: 'last Monday', old_item: window.__comingMondayLift, new_item: 'leg press', scope: 'today', reason: 'Rack.' })
      if (/monday/i.test(said)) return new Response(JSON.stringify({ reply: '', proposal: { kind: 'propose_exercise_swap', rawArgs: { day: 'Monday', old_item: window.__comingMondayLift, new_item: 'leg press', scope: 'today', reason: 'The rack is busy on Mondays.' } } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      return new Response(JSON.stringify({ reply: 'Sure.' }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return realFetch(url, init)
  }
` })
await send('Page.navigate', { url: `http://127.0.0.1:${port}/` })
await wait(4000)
let ready = await ev(`!!document.querySelector('textarea')`)
for (let i = 0; i < 20 && !ready; i++) { await wait(500); ready = await ev(`!!document.querySelector('textarea')`) }
check('0a. the chat is up', ready === true)
const lift = await ev('window.__comingMondayLift')
check('0b. the coming Monday has a main lift to swap', typeof lift === 'string' && lift.length > 0, lift)

const setValue = `(el, v) => { Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }`
await ev(`(() => { const t = document.querySelector('textarea'); if (t) (${setValue})(t, 'swap my main lift on Monday for leg press, the rack is busy') })()`)
await wait(400)
check('1a. his message goes', await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })()`))
let card = false
for (let i = 0; i < 24 && !card; i++) { await wait(500); card = await ev(`!!document.querySelector('[data-testid="proposal-card"]')`) }
const buttons = await ev(`[...document.querySelectorAll('[data-testid="proposal-card"] button, button')].map(b => (b.textContent || '').trim())`)
check('1b. the swap is offered', card === true, (await ev('document.body.innerText')).slice(-400))
// 21 Sep 2026 is the Monday after the harness's Wednesday 16 Sep; 14 Sep is the one gone by.
check('1c. its one-day button names the COMING Monday: "Just Monday 21 Sep"', buttons.includes('Just Monday 21 Sep'), buttons)
check('1d. ...never the Monday gone by, and never a bare "Just today"', !buttons.some(b => /14 Sep/.test(b)) && !buttons.includes('Just today'), buttons)
await shoot('chat-day-ahead-card')
check('2a. "Just Monday 21 Sep" is tapped', await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').trim() === 'Just Monday 21 Sep'); if (!b) return false; b.click(); return true })()`))
let receipt = ''
for (let i = 0; i < 24 && !/Monday 21 Sep only/.test(receipt); i++) { await wait(500); receipt = await ev('document.body.innerText') }
check('2b. the receipt says the swap is for Monday 21 Sep only', /→ Leg Press · Monday 21 Sep only/i.test(receipt), receipt.slice(-400))
const lastOffer = () => ev(`(() => { const r = (window.__fakeDb.pending_actions || []).slice(-1)[0]; return r ? { kind: r.kind, payload: r.payload } : null })()`)
const swapRow = await ev(`(window.__fakeDb.pending_actions || []).filter(r => r.kind === 'propose_exercise_swap').slice(-1)[0]?.payload ?? null`)
// The plan started 9 days before Wednesday 16 Sep (Monday 7 Sep): 14-20 Sep is week 2, so Monday 21 Sep is week 3.
check('2c. ...and its stored change is for plan week 3, the week Monday 21 Sep is in', swapRow?.weekNumber === 3 && swapRow?.date === '2026-09-21', swapRow)

// THE VOLUME CHANGE, THE SAME WAY (the lead's review M1): "make Monday lighter" said on the Wednesday is the coming one.
const say = async text => {
  await ev(`(() => { const t = document.querySelector('textarea'); if (t) (${setValue})(t, ${JSON.stringify(text)}) })()`)
  await wait(400)
  const sent = await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })()`)
  await wait(3500)
  return sent
}
check('3a. "make Monday lighter just this week" goes', await say('can you make Monday lighter just this week, I\'m wrecked'))
const vol = await lastOffer()
check('3b. the volume change is offered for plan week 3 only, never the Monday gone by', vol?.kind === 'propose_volume_change' && JSON.stringify(vol?.payload?.weekNumbers) === '[3]', vol)
await shoot('chat-day-ahead-volume')

// A DAY GONE BY IS NOT REPLANNED (the lead's review S2): "last Monday" is refused in words, and nothing is offered.
const before4 = await ev(`(window.__fakeDb.pending_actions || []).length`)
check('4a. "swap squats last Monday" goes', await say('swap my main lift last Monday for leg press'))
const text4 = await ev('document.body.innerText')
check('4b. it is refused plainly, with what does help', /Monday has been and gone, so its plan stays as it is\. If you trained that day, tell me what you did and I'll log it\./.test(text4), text4.slice(-300))
check('4c. ...and no offer is stored', (await ev(`(window.__fakeDb.pending_actions || []).length`)) === before4)

// "YESTERDAY" IN HIS WORDS, THE WEEKDAY FROM THE COACH (the lead's check of the merged round): the coach sends
// "Tuesday" for "put a run on yesterday"; his word makes it the Tuesday gone by, refused, never next Tuesday's card.
const before5 = await ev(`(window.__fakeDb.pending_actions || []).length`)
check('5a. "put a run yesterday on the plan" goes', await say('put a run yesterday on the plan, I forgot to'))
const text5 = await ev('document.body.innerText')
check('5b. it is refused as a day gone by, with the log-it offer', /Tuesday has been and gone, so its plan stays as it is/.test(text5.slice(-600)), text5.slice(-300))
check('5c. ...and no card is stored for next Tuesday', (await ev(`(window.__fakeDb.pending_actions || []).length`)) === before5)
await shoot('chat-day-ahead-receipt')

// "SWAP MY SQUATS" ON A REST DAY (device check, 29 Nov 2026): it answered "I couldn't find Sunday on your plan". Today
// is a rest day here (?day=rest); the lift is NOT on the first training day ahead, only on a later one, so the card has
// to find the NEXT day that holds it, not merely the next training day. It names that day and its date.
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?day=rest&n=2` })
await wait(4000)
let ready6 = await ev(`!!document.querySelector('textarea')`)
for (let i = 0; i < 20 && !ready6; i++) { await wait(500); ready6 = await ev(`!!document.querySelector('textarea')`) }
const ahead = await ev('window.__restAhead')
check('6a. the fixture has a lift that comes round after the first training day ahead', !!ahead?.lift && !!ahead?.date && ahead.date !== ahead.firstTrainingDate, ahead)
const sayDate = iso => { const d = new Date(`${iso}T12:00:00Z`); return `${d.toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' })} ${d.getUTCDate()} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getUTCMonth()]}` }
const nextOn = ahead?.date ? sayDate(ahead.date) : '?'
check('6b. "swap my <lift>" said on the rest day goes', await say('swap my rest-ahead lift please'))
let card6 = ''
for (let i = 0; i < 20 && !card6.includes('is next on'); i++) { await wait(500); card6 = await ev(`[...document.querySelectorAll('[data-testid="proposal-card"]')].slice(-1)[0]?.innerText ?? ''`) }
check(`6c. the card says the lift is next on ${nextOn}`, card6.includes(`${ahead?.lift} is next on ${nextOn}.`), card6)
const buttons6 = await ev(`[...document.querySelectorAll('[data-testid="proposal-card"]')].slice(-1)[0] ? [...[...document.querySelectorAll('[data-testid="proposal-card"]')].slice(-1)[0].querySelectorAll('button')].map(b => (b.textContent || '').trim()) : []`)
check(`6d. its one-day button is "Just ${nextOn}"`, buttons6.includes(`Just ${nextOn}`), buttons6)
const text6 = await ev('document.body.innerText')
check('6e. ...and never "I couldn\'t find" today', !/couldn't find \w+ on your plan/i.test(text6.slice(-800)), text6.slice(-300))
await shoot('chat-day-ahead-rest')
check(`6f. "Just ${nextOn}" is tapped`, await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').trim() === ${JSON.stringify(`Just ${nextOn}`)}); if (!b) return false; b.click(); return true })()`))
await wait(2500)
const swap6 = await ev(`(window.__fakeDb.pending_actions || []).filter(r => r.kind === 'propose_exercise_swap').slice(-1)[0]?.payload ?? null`)
check(`6g. the stored swap is for ${ahead?.date}, the day the lift is next on`, swap6?.date === ahead?.date, swap6)

// NOTHING AHEAD HOLDS IT: "which day?", and no card.
const before7 = await ev(`(window.__fakeDb.pending_actions || []).length`)
check('7a. "swap my zercher good mornings" goes', await say('swap my zercher good mornings'))
const text7 = await ev('document.body.innerText')
check('7b. it asks which day, naming the lift', /Zercher Good Morning isn't on today or the next week of your plan\. Which day did you mean\?/.test(text7.slice(-600)), text7.slice(-300))
check('7c. ...and no offer is stored', (await ev(`(window.__fakeDb.pending_actions || []).length`)) === before7)

console.log(`\n${ran} checks ran.`)
ws.close(); chrome.kill(); server.close()
if (failures > 0) { console.error(`${failures} check(s) failed.`); process.exit(1) }
console.log('A weekday named in the chat is the coming one, and the card and receipt say which.\n')
