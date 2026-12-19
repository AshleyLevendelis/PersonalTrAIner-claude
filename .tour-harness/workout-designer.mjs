// ---------------------------------------------------------------------------
// ANY WORKOUT FROM THE CHAT (his request 18 Dec 2026; docs/plans/workout-designer.md): his six examples typed into the
// real chat (chat.tsx), the model's turn stubbed at the fetch boundary with a coach that reaches for a gym tool on kit
// words or writes its own exercise list for a design. The app's half: the route, the design and the card.
//   A. "short on time, a short session" stays the plan's own session, trimmed;
//   B. a hotel and a skipping rope; C. a 30-minute circuit with 5 stations, Applied, and its Start on the round timer;
//   D. 10 kg dumbbells and bands; E. elliptical, assault bike, treadmill and kettlebells; F. home, no weights;
//   R. every Monday and Thursday, asked instead-or-as-well once, saved with every date;
//   G. "40 seconds each, for Friday" is one Friday; H. a busy rack keeps the shorten; I. a tabata keeps his 20 / 10;
//   the lead's second review's corpus (19 Dec 2026, test:designer-routing), on screen: J. "can't stay at the gym long"
//   keeps the shorten; K. Muay Thai on Tuesdays and Thursdays, a home workout TODAY, is today only; L. "I did circuit
//   training yesterday, rebuild today" keeps the rebuild.
// H5 (the lead's decision, 19 Dec 2026): NO SILENT REROUTE of shorten, rebuild or train-today. D and I: the coach's
//   shorten card stays and carries "Not at the gym? Get a workout for where you are"; tapping it builds the designed card
//   from HIS words. N: "I'm at home now, heading to the gym in 20, shorten it to 45" keeps the shorten, with the button.
//   E is now an explicit ask ("build me a circuit ..."), the one road the different-session card takes to the designer.
// NOT PROVEN HERE: what the real model calls (the exam's workout-designer cases); the round timer's end and its one-tap log
// (planned rounds, verify:planned-rounds); the coach's server route (test:workout-designer).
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
const PORT = 9771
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

const EX = {
  a: 'short on time today, give me a short session',
  b: "I'm in a hotel with just a skipping rope, give me 30 minutes",
  c: 'give me a 30 minute circuit with 5 stations',
  d: 'I only have 10kg dumbbells and bands today, 40 minutes',
  e: 'build me a circuit with the elliptical, assault bike, treadmill and kettlebells, 35 mins',
  f: 'home workout today, no weights',
  r: 'every Monday and Thursday give me a 20 minute circuit at home',
  // The lead's review, 18 Dec 2026: words that are not a weekly ask, a busy rack at the gym, a tabata's own seconds.
  g: 'a 5-station circuit, 40 seconds each, for Friday',
  h: "Only 30 mins today, shorten it, the squat rack's busy",
  i: '10-minute tabata at home, 20 on 10 off',
  // The lead's second review, 19 Dec 2026: when in doubt, the gym tool stays.
  j: "I can't stay at the gym long today, shorten it to 30",
  k: "I've got Muay Thai on Tuesdays and Thursdays, can I have a 20-min home workout today?",
  l: 'I did circuit training yesterday, rebuild today',
  // H5: the lead's third review's own example.
  n: "I'm at home now, heading to the gym in 20, shorten it to 45",
  o: "give me a HIIT workout, I've only got 20 minutes",
}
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
      // A FAKE COACH, wrong in the ways a model can be: a gym tool for kit words, its own exercise list for a design.
      if (/stay at the gym long/i.test(said)) return out({ kind: 'propose_session_shorten', rawArgs: { minutes: 30 } })
      if (/HIIT workout, I've only got 20/i.test(said)) return out({ kind: 'propose_session_shorten', rawArgs: { minutes: 20 } })
      if (/heading to the gym in 20/i.test(said)) return out({ kind: 'propose_session_shorten', rawArgs: { minutes: 45 } })
      if (/muay thai/i.test(said)) return out({ kind: 'propose_own_workout', rawArgs: { mode: 'plan', design: 'no_kit', items: [], weekdays: [2, 4], minutes: 20 } })
      if (/circuit training yesterday/i.test(said)) return out({ kind: 'propose_session_rebuild', rawArgs: { reason: 'tired' } })
      if (/short on time/i.test(said)) return out({ kind: 'propose_session_shorten', rawArgs: { minutes: 30 } })
      if (/skipping rope/i.test(said)) return out({ kind: 'propose_own_workout', rawArgs: { mode: 'start', items: [{ exercise: 'Burpees' }, { exercise: 'Box Jumps' }] } })
      if (/5 stations/i.test(said)) return out({ kind: 'propose_own_workout', rawArgs: { mode: 'plan', design: 'designed', items: [], minutes: 30 } })
      if (/10kg dumbbells/i.test(said)) return out({ kind: 'propose_session_shorten', rawArgs: { minutes: 40 } })
      if (/assault bike/i.test(said)) return out({ kind: 'propose_session_kind_today', rawArgs: { kind: 'functional' } })
      if (/no weights/i.test(said)) return out({ kind: 'propose_own_workout', rawArgs: { mode: 'plan', design: 'no_kit', items: [] } })
      if (/40 seconds each, for friday/i.test(said)) return out({ kind: 'propose_own_workout', rawArgs: { mode: 'plan', design: 'designed', format: 'circuit', items: [], weekdays: [5] } })
      if (/rack's busy/i.test(said)) return out({ kind: 'propose_session_shorten', rawArgs: { minutes: 30 } })
      if (/tabata/i.test(said)) return out({ kind: 'propose_session_shorten', rawArgs: { minutes: 10 } })
      if (/every monday/i.test(said)) return out({ kind: 'propose_own_workout', rawArgs: { mode: 'plan', design: 'designed', format: 'circuit', items: [], weekdays: [1, 4] } })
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
const loadChat = async () => {
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?page=chat&n=${++loads}` })
  const up = await until(`!!document.querySelector('textarea')`, 15000)
  await ev(`Object.keys(localStorage).filter(k => k.startsWith('fitplan_own_')).forEach(k => localStorage.removeItem(k))`)
  return up
}
const offer = () => ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); if (!c) return null;
  return { status: c.getAttribute('data-card-status'), text: c.innerText.replace(/\\s+/g, ' '), btns: [...c.querySelectorAll('[data-testid="offer-buttons"] button')].map(b => (b.textContent || '').trim()) } })()`)
const pendingOffer = () => until(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); return !!c && c.getAttribute('data-card-status') === 'pending' })()`, 15000)
const HINT = 'Not at the gym? Get a workout for where you are'
const hintOn = () => ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); if (!c) return null; const b = [...c.querySelectorAll('[data-testid="offer-alternatives"] button')].find(x => (x.textContent || '').replace(/\\s+/g, ' ').trim() === ${JSON.stringify(HINT)}); if (!b) return null; const r = b.getBoundingClientRect(), v = c.getBoundingClientRect(); return { inCard: r.left >= v.left - 1 && r.right <= v.right + 1, h: Math.round(r.height), lead: (c.querySelector('[data-testid="offer-alternatives"]')?.innerText || '').split('\\n')[0] } })()`)
const cards = () => ev(`document.querySelectorAll('[data-testid="proposal-card"]').length`)
/** Taps the card's designer button and waits for the designed card the app builds from his words. */
const tapHint = async () => {
  const before = await cards()
  const asked = await ev('window.__asked.length')
  const ok = await tapExpr(`[...[...document.querySelectorAll('[data-testid="proposal-card"]')].pop()?.querySelectorAll('[data-testid="offer-alternatives"] button') ?? []].find(x => (x.textContent || '').replace(/\\s+/g, ' ').trim() === ${JSON.stringify(HINT)})`)
  const came = ok && await until(`document.querySelectorAll('[data-testid="proposal-card"]').length > ${before} && [...document.querySelectorAll('[data-testid="proposal-card"]')].pop().getAttribute('data-card-status') === 'pending'`, 15000)
  return { ok, came: !!came, coachAsked: (await ev('window.__asked.length')) - asked, card: came ? await offer() : null }
}
const minutesOn = t => Number((/About (\d+) minutes\./.exec(t ?? '') ?? [])[1])
const ask = async (key, label) => {
  check(`${label}0. a fresh chat`, !!(await loadChat()))
  check(`${label}1. he types it`, await say(EX[key]))
  check(`${label}2. an offer comes`, !!(await pendingOffer()))
  return offer()
}

console.log('\nANY WORKOUT FROM THE CHAT: his six examples, with a fake coach that reaches for the wrong tool or writes its own list\n')

console.log('  A. "Short on time, a short session": the plan\'s own session, trimmed (the progression kept)')
const a = await ask('a', 'A')
check('A3. it is the shorten card, never a designed workout', !!a && !/Warm-up: march/.test(a.text) && !/no kit|circuit/i.test(a.text), a?.text)
check('A4. no designer button on plain time pressure', (await hintOn()) === null)
await shoot('designer-a-short')

console.log('\n  B. A hotel and a skipping rope')
const b = await ask('b', 'B')
check('B3. the app designed it: the rope is in, the coach\'s burpees and box jumps are not', /Jump Rope/.test(b?.text ?? '') && !/Burpees|Box Jumps/.test(b?.text ?? ''), b?.text)
check('B4. nothing that needs kit he did not name', !/barbell|dumbbell|kettlebell|machine|cable|bench/i.test(b?.text ?? ''), b?.text)
check('B5. "About N minutes", 30 or under', minutesOn(b?.text) > 0 && minutesOn(b?.text) <= 30, b?.text)
await shoot('designer-b-hotel-rope')

console.log('\n  C. A 30-minute circuit with 5 stations, run on the round timer')
const c = await ask('c', 'C')
const ct = c?.text ?? ''
check('C3. five stations, each at its seconds, and the shape said', (ct.match(/\b40 s\b/g) ?? []).length === 5 && /5 stations, \d rounds: 40 seconds on, 20 off/.test(ct), ct)
check('C4. "About N minutes", 30 or under', minutesOn(ct) > 0 && minutesOn(ct) <= 30, ct)
check('C5. no barbell or pull-up to the clock', !/Barbell|Pull-Ups/.test(ct), ct)
check('C6. today holds a plan session: instead of it, or as well', (c?.btns ?? []).some(x => /^Instead of today's /.test(x)) && (c?.btns ?? []).includes('As well as it'), c?.btns)
await shoot('designer-c-circuit')
check('C6b. "As well as it" says its recovery cost before the tap', /As well as it means two sessions that day: more to recover from before your next one\./.test(ct), ct)
check('C6c. the warm-up comes before Start', /Do the warm-up before you tap Start: the timer runs the stations\./.test(ct), ct)
check('C7. "As well as it" taps', await tapExpr(byText('As well as it')))
const start = await until(`(() => { const b = document.querySelector('[data-testid="start-circuit"]'); return b ? b.innerText.replace(/\\s+/g, ' ').trim() : null })()`, 8000)
check('C8. the receipt has a Start for the round timer: stations by rounds', /^Start · 5 × \d+/.test(start ?? ''), start)
check('C9. Start opens the round timer on Tools', await tapExpr(q('[data-testid="start-circuit"]')) && /tools/.test(await ev('location.hash')), await ev('location.hash'))
const round = await ev(`(() => { for (const k of Object.keys(localStorage)) { const v = localStorage.getItem(k) || ''; if (/roundConfig|"rounds"/.test(v) && /planned/.test(v)) return v } return null })()`)
check('C10. the round is tagged with the workout\'s name and today, so its end logs it in one tap', !!round && /minute circuit/.test(round) && round.includes('2026-09-16'), round?.slice(0, 300))
await shoot('designer-c-start')

console.log('\n  D. 10 kg dumbbells and bands (the coach reached for the shorten): the shorten stays, the button designs')
const d0 = await ask('d', 'D')
check('D3. the shorten card stays (H5: never a silent reroute)', !!d0 && !/Warm-up: march|stations|no kit|About \d+ minutes\./i.test(d0.text), d0?.text)
const dh = await hintOn()
check('D3b. kit-only words: the card carries "Not at the gym? Get a workout for where you are" under its answers, inside the card, tappable', !!dh && dh.inCard && dh.h >= 36 && /^Or instead/.test(dh.lead), dh)
await shoot('designer-d-shorten-with-button')
const dtap = await tapHint()
check('D3c. tapping it brings the designed card, built by the app (the coach was not asked again)', dtap.came && dtap.coachAsked === 0, dtap)
const dt = dtap.card?.text ?? ''
check('D3d. the app designed it from his kit: dumbbell and band moves, never one movement twice', /Dumbbell/.test(dt) && /Band/.test(dt) && !(/Band Lat Pulldown/.test(dt) && /Kneeling Band Lat Pulldown/.test(dt)), dt)
check('D4. every weight on it is 10 kg, never more', (dt.match(/(\d+(?:\.\d+)?) kg/g) ?? []).length >= 1 && (dt.match(/(\d+(?:\.\d+)?) kg/g) ?? []).every(x => parseFloat(x) === 10), dt)
check('D5. the fixed weight is said, plainly: add a rep or two (nothing slows a lift)', /Your weights are fixed, so add a rep or two when the sets feel easy\./.test(dt) && !/lowering|tempo/i.test(dt), dt)
check('D5b. the kit he named is read back, so a misread shows before Apply', /I've read your kit as 10 kg dumbbells\./.test(dt), dt)
check('D6. "About N minutes", 40 or under (his minutes, from the turn the card answered)', minutesOn(dt) > 0 && minutesOn(dt) <= 40, dt)
check('D6b. today holds a plan session: the designed card asks instead of it, or as well', (dtap.card?.btns ?? []).some(x => /^Instead of today's /.test(x)) && (dtap.card?.btns ?? []).includes('As well as it'), dtap.card?.btns)
await shoot('designer-d-dumbbells')

console.log('\n  E. Elliptical, assault bike, treadmill and kettlebells (the coach reached for a session kind)')
const e = await ask('e', 'E')
const et = e?.text ?? ''
check('E3. a circuit holding all three machines and kettlebell work', /Elliptical/.test(et) && /Assault Bike/.test(et) && /Treadmill/.test(et) && /Goblet|Kettlebell/.test(et) && /stations/.test(et), et)
check('E4. never the functional session kind', !/functional/i.test(et), et)
check('E5. "About N minutes", 35 or under', minutesOn(et) > 0 && minutesOn(et) <= 35, et)
await shoot('designer-e-machines')

console.log('\n  F. Home, no weights')
const f = await ask('f', 'F')
check('F3. the no-kit workout, nothing that needs kit', /no kit/i.test(f?.text ?? '') && !/barbell|dumbbell|kettlebell|machine|band|cable/i.test(f?.text ?? ''), f?.text)
await shoot('designer-f-no-weights')

console.log('\n  R. Every Monday and Thursday')
const r = await ask('r', 'R')
check('R3. the card says every Monday and Thursday for the next 8 weeks', /Every Monday and Thursday for the next 8 weeks\./.test(r?.text ?? ''), r?.text)
const asWell = (r?.btns ?? []).includes('As well as them')
check('R4. it asks once: instead of the plan\'s sessions on those days, or as well', asWell && (r?.btns ?? []).includes("Instead of the plan's session on those days"), r?.btns)
check('R5. "As well as them" taps', asWell && await tapExpr(byText('As well as them')))
await until(`(() => { const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_own_plans_v1:')); return !!k && JSON.parse(localStorage.getItem(k)).length > 0 })()`, 8000)
const saved = await plans()
const wd = ds => new Date(`${ds}T12:00:00`).getDay()
check('R6. saved with every date written out: Mondays and Thursdays only', saved.length === 1 && saved[0].onDates.length >= 14 && saved[0].onDates.every(x => [1, 4].includes(wd(x))), saved[0]?.onDates)
await shoot('designer-r-weekly')

console.log('\n  G. "40 seconds each, for Friday": one Friday, never every Friday (the coach sent a weekday)')
const g = await ask('g', 'G')
check('G3. no weekly line, and it is for one day', !!g && !/Every Friday|next 8 weeks/.test(g.text) && /circuit/i.test(g.text), g?.text)
await shoot('designer-g-one-friday')

console.log('\n  H. "the squat rack\'s busy": a man at the gym, so the shorten card stays')
const h = await ask('h', 'H')
check('H3. the shorten card, never a designed workout', !!h && !/Warm-up: march|stations|no kit/i.test(h.text), h?.text)
check('H4. a man at the gym: no designer button', (await hintOn()) === null)
await shoot('designer-h-rack-busy')

console.log('\n  I. A 10-minute tabata at home, 20 on, 10 off (the coach reached for the shorten): the button designs it')
const i0 = await ask('i', 'I')
check('I2b. the shorten card stays, carrying the button (home)', !!i0 && !/Warm-up: march/.test(i0.text) && !!(await hintOn()), i0?.text)
const itap = await tapHint()
const it = itap.card?.text ?? ''
check('I3. his seconds: 20 on, 10 off, never 30 / 30', /20 seconds each with 10 off/.test(it) && !/30 seconds each with 30 off/.test(it), it)
check('I4. "About N minutes", 10 or under', minutesOn(it) > 0 && minutesOn(it) <= 10, it)
await shoot('designer-i-tabata')

console.log('\n  J. "I can\'t stay at the gym long today, shorten it to 30": time at the gym, so the shorten card stays')
const jj = await ask('j', 'J')
check('J3. the shorten card, never a designed workout', !!jj && !/Warm-up: march|stations|no kit|About \d+ minutes\./i.test(jj.text) && /cut \w+ down to about \d+ minutes/.test(jj.text), jj?.text)
check('J4. no place words: no designer button', (await hintOn()) === null)
await shoot('designer-j-gym-long')

console.log('\n  K. Muay Thai on Tuesdays and Thursdays, a 20-minute home workout TODAY: today only (the coach sent weekdays)')
const kk = await ask('k', 'K')
const kt = kk?.text ?? ''
check('K3. a designed home workout, for today, never on a Tuesday or every Tuesday and Thursday', /Warm-up: march/.test(kt) && !/tuesday|thursday|next 8 weeks/i.test(kt), kt)
check('K4. "About N minutes", 20 or under', minutesOn(kt) > 0 && minutesOn(kt) <= 20, kt)
await shoot('designer-k-muay-thai-today')

console.log('\n  L. "I did circuit training yesterday, rebuild today": a past circuit, so the rebuild card stays')
// The rebuild's own card may refuse on this harness's plan; what matters is that the designer never answers it.
check('L0. a fresh chat', !!(await loadChat()))
check('L1. he types it', await say(EX.l))
await until(`window.__asked.length > 0`, 8000); await wait(3000)
const ll = await offer()
const pageText = await ev(`document.body.innerText.replace(/\\s+/g, ' ')`)
check('L3. never a designed workout: no designed card, and no home, no-kit or circuit workout on the page', !/Warm-up: march|stations|no kit|About \d+ minutes\./i.test(ll?.text ?? '') && !/no-kit workout|-minute circuit|Warm-up: march/i.test(pageText.split(EX.l).pop() ?? ''), { card: ll?.text, after: (pageText.split(EX.l).pop() ?? '').slice(0, 300) })
await shoot('designer-l-circuit-yesterday')

console.log('\n  N. "I\'m at home now, heading to the gym in 20, shorten it to 45": the shorten stays, the button is only offered')
const nn = await ask('n', 'N')
check('N3. the shorten card to about 45 minutes, never a designed workout', !!nn && /cut \w+ down to about 45 minutes/.test(nn.text) && !/Warm-up: march|stations|no kit|About \d+ minutes\./i.test(nn.text), nn?.text)
check('N4. "at home now": the button is offered, and nothing has changed until he taps', !!(await hintOn()) && (await cards()) === 1 && (await own()).length === 0 && (await plans()).length === 0)
await shoot('designer-n-heading-to-gym')

console.log('\n  O. A clear ask for a HIIT workout that the coach answered with the shorten: the app never reroutes the shorten')
const oo = await ask('o', 'O')
check('O3. the shorten card stays (it fits his 20 minutes) (the coach choosing the designer is the road, never the app on a shorten)', !!oo && /cut \w+ down to about \d+ minutes\? To fit 20 minutes/.test(oo.text) && !/Warm-up: march|stations|About \d+ minutes\./i.test(oo.text), oo?.text)

check('no uncaught error on the page', pageErrors.length === 0, pageErrors)
console.log(`\n${ran} checks ran. ${failures === 0 ? 'Any workout, designed by the app.' : `${failures} check(s) FAILED.`}\n`)
ws.close(); chrome.kill(); server.close()
process.exit(failures === 0 ? 0 : 1)
