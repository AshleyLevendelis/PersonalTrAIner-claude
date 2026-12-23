// ---------------------------------------------------------------------------
// A DESIGNED CIRCUIT IS ONE CIRCUIT ON EXERCISE (his live report, 21 Dec 2026, 06:21): he asked the coach for a hotel
// circuit; it started "a 37-minute circuit", and the workout screen drew five exercise cards of six "[ kg ] × 40" rows
// each (thirty ticks, a kg box on push-ups, 40 seconds reading as 40 reps), under gym cardio pills (Incline walk, Heavy
// bag, HIIT bike). Now it is one block: the shape in one line, the warm-up first, the stations in order with their time,
// one Start that runs the round timer at the design's numbers, the round counter, the score, and a way to log it without
// the timer. Drives the real chat (a fake coach) and the real Exercise tab at 390x844.
//   A. The chat: a hotel circuit, named by its real time, quiet cardio (no High Knees), put on today.
//   B. Exercise: opened, it is ONE block. No set rows, no kg box, no gym pills.
//   C. Logged without the timer: the score sheet; saving it finishes the workout, and Exercise says done with the score.
//   D. Start: the round timer at the design's numbers, tagged with its name; back on Exercise, the round counter.
//   E. A no-kit hotel workout that is not a circuit: its cardio picks are the no-kit ones.
// NOT PROVEN HERE: the round timer's own end and its score sheet on Tools (verify:circuit-scoring).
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
const PORT = 9851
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
const until = async (expr, ms = 8000) => { const t0 = Date.now(); let v = await ev(expr); while (!v && Date.now() - t0 < ms) { await wait(200); v = await ev(expr) } return v }
const texts = sel => ev(`[...document.querySelectorAll(${J(sel)})].map(n => n.innerText.replace(/\\s+/g, ' ').trim())`)
const TODAY = '2026-09-16'
let loads = 0
const plans = () => ev(`(() => { const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_own_plans_v1:')); return k ? JSON.parse(localStorage.getItem(k)).filter(p => !p.deleted) : [] })()`)
const own = () => ev(`(() => { const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_own_workouts_v1:')); return k ? JSON.parse(localStorage.getItem(k)) : [] })()`)

const EX = {
  circuit: "I'm in a hotel room, give me a circuit",
  hotel: "I'm in a hotel today, give me a workout",
}
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.fetch = (realFetch => async (url, init) => {
    const u = String(url)
    if (u.includes('chat-gemini')) {
      const said = String(JSON.parse((init && init.body) || '{}').message || '')
      const out = p => new Response(JSON.stringify({ reply: '', proposal: p }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      // HIS REPORT'S COACH: a circuit, his usual length as the minutes, and a name that is that raw number.
      if (/give me a circuit/i.test(said)) return out({ kind: 'propose_own_workout', rawArgs: { mode: 'start', design: 'no_kit', format: 'circuit', items: [], minutes: 37, name: '37-minute circuit' } })
      if (/give me a workout/i.test(said)) return out({ kind: 'propose_own_workout', rawArgs: { mode: 'start', design: 'no_kit', items: [], minutes: 30 } })
      return new Response(JSON.stringify({ reply: '' }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return realFetch(url, init)
  })(window.fetch)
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
  await ev(`Object.keys(localStorage).filter(k => k.startsWith('fitplan_own_') || k.startsWith('fitplan_circuit_scores')).forEach(k => localStorage.removeItem(k))`)
  return up
}
const offer = () => ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); if (!c) return null;
  return { text: c.innerText.replace(/\\s+/g, ' '), btns: [...c.querySelectorAll('[data-testid="offer-buttons"] button')].map(b => (b.textContent || '').trim()) } })()`)
const ask = async (key, label) => {
  check(`${label}0. a fresh chat`, !!(await loadChat()))
  check(`${label}1. he types it`, await say(EX[key]))
  check(`${label}2. an offer comes`, !!(await until(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); return !!c && c.getAttribute('data-card-status') === 'pending' })()`, 15000)))
  return offer()
}
const loadExercise = async () => {
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&today=${TODAY}&n=${++loads}#/tab/exercise` })
  return until(`!!${q('[data-testid="own-day-planned-start"], [data-testid="own-now"]')}`, 15000)
}
// A circuit put on today: Exercise's "Start" for it opens the workout screen.
const openOnExercise = async () => {
  const ready = await loadExercise()
  const tapped = ready && await tapExpr(q('[data-testid="own-day-planned-start"]'))
  return tapped && !!(await until(`!!${q('[data-testid="own-workout"]')}`, 8000))
}

console.log('\nA. THE CHAT: a hotel circuit\n')
const a = await ask('circuit', 'A')
const at = a?.text ?? ''
check('A3. named by the time it really takes, never the raw 37', /\b(\d+)-minute circuit\b/.test(at) && !/37-minute/.test(at), at)
const realMins = Number((/About (\d+) minutes\./.exec(at) ?? [])[1])
const titled = Number((/\b(\d+)-minute circuit\b/.exec(at) ?? [])[1])
check('A4. the title is the real time, inside his 37', realMins > 0 && realMins <= 37 && titled === Math.floor(realMins / 5) * 5, { realMins, titled })
check('A5. a hotel room: no High Knees; the cardio station is a quiet one', !/High Knees/.test(at) && /Shadow Boxing|Mountain Climbers|Lateral Step Touches|Bodyweight Squat Marches/.test(at), at)
check('A6. "As well as it" taps', await tapExpr(byText('As well as it')))
await until(`(() => { const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_own_plans_v1:')); return !!k && JSON.parse(localStorage.getItem(k)).length > 0 })()`, 8000)
const plan = (await plans())[0]
check('A7. the saved workout keeps the circuit\'s shape and its station names, and that it is away from a gym', !!plan?.circuit && Array.isArray(plan.circuit.names) && plan.circuit.names.length === plan.circuit.stations && plan.noGym === true, plan && { circuit: plan.circuit, noGym: plan.noGym })
await shoot('circuit-a-chat')

console.log('\nB. EXERCISE: one circuit, never thirty set rows\n')
check('B0. it opens from Exercise', await openOnExercise())
const shape = await until(`${q('[data-testid="own-circuit-shape"]')}?.innerText?.trim() ?? null`, 6000)
const c = plan?.circuit ?? {}
check('B1. one circuit block, its shape in one line', shape === `${c.rounds} ${c.rounds === 1 ? 'round' : 'rounds'} · ${c.stations} moves · ${c.workSeconds}s on, ${c.restSeconds}s off`, { shape, c })
const stations = await texts('[data-testid="own-circuit-station"]')
const names = await ev(`[...document.querySelectorAll('[data-testid="own-circuit-station"]')].map(n => n.getAttribute('data-name'))`)
check('B2. the stations in the design\'s order', JSON.stringify(names) === JSON.stringify(c.names ?? []), { names, want: c.names })
check('B3. each station shows its time, never reps or kg', stations.length > 0 && stations.every(s => new RegExp(`${c.workSeconds}s$`).test(s) && !/kg|×/.test(s)), stations)
const rows = await ev(`({ sets: document.querySelectorAll('[data-testid="own-set"]').length, weights: document.querySelectorAll('[data-testid="own-weight"]').length, lifts: document.querySelectorAll('[data-testid="own-lift"]').length, ticks: document.querySelectorAll('[data-testid="own-tick"]').length })`)
check('B4. no set rows, no kg box, no ticks, no exercise cards', rows.sets === 0 && rows.weights === 0 && rows.lifts === 0 && rows.ticks === 0, rows)
const page = await ev(`${q('[data-testid="own-workout"]')}.innerText`)
check('B5. no gym cardio pills', !/Incline walk|Heavy bag|HIIT bike/.test(page ?? ''), page?.slice(0, 300))
check('B6. the warm-up comes first, with its minutes and moves', /^Warm up first · \d+ min: march, arm circles, leg swings$/.test((await ev(`${q('[data-testid="own-circuit-warmup"]')}?.innerText?.replace(/\\s+/g, ' ').trim() ?? ''`)) ?? ''))
check('B7. one Start, with his get-ready countdown', /^Start circuit · \d+s countdown$|^Start circuit now$/.test((await ev(`${q('[data-testid="own-circuit-start"]')}?.innerText?.trim() ?? ''`)) ?? ''))
check('B8. and a way to log it without the timer', (await ev(`${q('[data-testid="own-circuit-log"]')}?.innerText?.trim() ?? ''`)) === 'Log it without the timer')
const fold = await ev(`(() => { const s = ${q('[data-testid="own-circuit-start"]')}; if (!s) return null; s.scrollIntoView({ block: 'nearest' }); window.scrollTo(0, 0); document.querySelector('[data-testid="own-workout"]').scrollTop = 0; const r = s.getBoundingClientRect(); return { bottom: Math.round(r.bottom), vh: innerHeight } })()`)
check('B9. Start is on the first screen, no scrolling', !!fold && fold.bottom <= fold.vh, fold)
await shoot('circuit-b-exercise')

console.log('\nC. LOGGED WITHOUT THE TIMER\n')
check('C1. "Log it without the timer" opens the score sheet', await tapExpr(q('[data-testid="own-circuit-log"]')) && !!(await until(`!!${q('[data-testid="circuit-score-sheet"]')}`, 6000)))
const rv = await ev(`${q('[data-testid="score-rounds-value"]')}?.innerText?.trim() ?? null`)
check('C2. pre-filled with every round done', Number(rv) === c.rounds, rv)
await shoot('circuit-c-score')
check('C3. Save', await tapExpr(q('[data-testid="score-save"]')))
// THE SCORE CLOSES THE WORKOUT (22 Dec 2026): it used to wait for a Finish he could leave without tapping, and Exercise
// went on offering Start.
const doneLine = await until(`${q('[data-testid="own-done-line"]')}?.innerText?.trim() ?? null`, 6000)
check('C4. the workout is finished by its score, the line naming both', !!doneLine && doneLine.includes(plan?.name ?? '?') && doneLine.includes(`${c.rounds} of ${c.rounds} rounds`), doneLine)
const cardio = await ev(`(window.__fakeDb?.cardio_logs ?? []).filter(r => r.date === ${J(TODAY)}).map(r => r.activity_name)`)
check('C5. the day has the circuit under its own name, once', (cardio ?? []).filter(n => n === plan?.name).length === 1, { cardio, name: plan?.name })
await tapExpr(q('[data-testid="own-done-close"]'))
const row = await until(`(() => { const r = [...document.querySelectorAll('[data-testid="own-day-workout"], [data-testid="own-today-done"]')].find(x => x.innerText.includes(${J(plan?.name ?? '?')})); return r ? r.innerText.replace(/\\s+/g, ' ') : null })()`, 6000)
check('C6. Exercise says it is done, with the score, and offers no Start for it', /done/i.test(row ?? '') && (row ?? '').includes(`${c.rounds} of ${c.rounds} rounds`) && !(await ev(`!!${q('[data-testid="own-day-planned-start"]')}`)), row)
check('C7. opened again it says Logged with the score, and has no Start and no Finish', await tapExpr(`[...document.querySelectorAll('[data-testid="own-day-workout"], [data-testid="own-today-done"]')].find(x => x.innerText.includes(${J(plan?.name ?? '?')}))`)
  && /^Logged · /.test((await until(`${q('[data-testid="own-circuit-logged"]')}?.innerText?.replace(/\s+/g, ' ').trim() ?? null`, 6000)) ?? '') && !(await ev(`!!${q('[data-testid="own-circuit-start"]')} || !!${q('[data-testid="own-finish"]')}`)))
check('C8. and the score can be changed from there', await ev(`!!${q('[data-testid="own-circuit-change"]')}`))
await shoot('circuit-c-logged')

console.log('\nD. START: the round timer at the design\'s numbers, then the round counter\n')
const d = await ask('circuit', 'D')
check('D3. "As well as it" taps', !!d && await tapExpr(byText('As well as it')))
await until(`(() => { const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_own_plans_v1:')); return !!k && JSON.parse(localStorage.getItem(k)).length > 0 })()`, 8000)
const dp = (await plans())[0]
check('D4. it opens from Exercise', await openOnExercise())
check('D5. Start opens the round timer on Tools', await tapExpr(q('[data-testid="own-circuit-start"]')) && !!(await until(`/tools/.test(location.hash)`, 6000)), await ev('location.hash'))
const round = await ev(`(() => { for (const k of Object.keys(localStorage)) { const v = localStorage.getItem(k) || ''; if (/roundConfig/.test(v) && /planned/.test(v)) return JSON.parse(v) } return null })()`)
const rc = round?.roundConfig
check('D6. the round runs every station of every round at the design\'s seconds, tagged with its name and today',
  !!rc && rc.rounds === dp.circuit.stations * dp.circuit.rounds && rc.workSeconds === dp.circuit.workSeconds && rc.restSeconds === dp.circuit.restSeconds && rc.planned?.activity === dp.name && rc.planned?.date === TODAY && JSON.stringify(rc.stations) === JSON.stringify(dp.circuit.names), rc)
await wait(1500)
await shoot('circuit-d-timer')
check('D7. back on Exercise, the running circuit is at the top, by its shape', !!(await loadExercise()) && /\d+ rounds · \d+ moves · \d+s on/.test((await ev(`${q('[data-testid="own-now"]')}?.innerText ?? ''`)) ?? ''), await ev(`${q('[data-testid="own-now"]')}?.innerText ?? null`))
check('D8. Continue opens it', await tapExpr(q('[data-testid="own-now"] [data-testid="own-day-workout"]')) && !!(await until(`!!${q('[data-testid="own-circuit"]')}`, 6000)))
const counter = await until(`${q('[data-testid="own-circuit-counter"]')}?.innerText?.trim() ?? null`, 6000)
check('D9. the round counter, counting whole rounds', counter === `Round 1 of ${dp.circuit.rounds}`, counter)
check('D10. Start now opens the running timer, and no second log road while it runs', (await ev(`${q('[data-testid="own-circuit-start"]')}?.innerText?.trim() ?? ''`)) === 'Open the timer' && !(await ev(`!!${q('[data-testid="own-circuit-log"]')}`)))
await shoot('circuit-d-counter')

console.log('\nE. A NO-KIT HOTEL WORKOUT THAT IS NOT A CIRCUIT: its cardio picks are the no-kit ones\n')
const e = await ask('hotel', 'E')
check('E3. "As well as it" taps', !!e && await tapExpr(byText('As well as it')))
await until(`(() => { const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_own_plans_v1:')); return !!k && JSON.parse(localStorage.getItem(k)).length > 0 })()`, 8000)
check('E4. it opens from Exercise, as exercises (not a circuit)', await openOnExercise() && !(await ev(`!!${q('[data-testid="own-circuit"]')}`)) && (await ev(`document.querySelectorAll('[data-testid="own-lift"]').length`)) > 0)
const cardioText = await ev(`[...document.querySelectorAll('[data-testid="own-cardio"]')].map(n => n.innerText).join(' | ')`)
check('E5. the warm-up\'s cardio picks are the no-kit ones (his profile is a full gym)', /Brisk walk/.test(cardioText ?? '') && !/Incline walk|Heavy bag|HIIT bike/.test(cardioText ?? ''), cardioText)
await shoot('circuit-e-hotel-strength')

check('no uncaught error on the page', pageErrors.length === 0, pageErrors)
console.log(`\n${ran} checks ran. ${failures === 0 ? 'A circuit is a circuit.' : `${failures} check(s) FAILED.`}\n`)
ws.close(); chrome.kill(); server.close()
process.exit(failures === 0 ? 0 : 1)
