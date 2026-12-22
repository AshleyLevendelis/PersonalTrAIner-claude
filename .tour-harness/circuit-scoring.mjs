// ---------------------------------------------------------------------------
// verify:circuit-scoring — THE SCORE AT THE END OF A DESIGNED CIRCUIT (his request 19 Dec 2026; Builder C1;
// docs/plans/circuit-scoring.md). Drives the real Tools tab at 390x844 with the round a designed circuit's Start writes
// (circuitRoundConfig: tagged with the workout's name and today, its stations named): A. an AMRAP counts down with a
// +1 round tally; B. at time up, Log session opens the score pre-filled from the tally, beside last time's for the same
// workout and never another's, no judgement word, the stations folded away and pre-filled in their units, one tap saves
// the score, the workout's own log and the kg x reps stations as marked circuit sets; C. a For Time counts up, Done
// stops it, and a first time says nothing of last time; D. an EMOM names each minute's station; E. an untagged round
// still asks what the block was.
// NOT PROVEN HERE: the chat receipt's Start writing that round (test:circuit-scoring §4, test:workout-designer §9); the
// coach's score card (test:circuit-scoring §9); progression skipping a circuit set (test:circuit-scoring §7).
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'

const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => {
  const p = q.url.split('?')[0]
  const f = join(DIST, p === '/' ? '/.tour-harness/real.html' : p)
  if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return }
  r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' })
  r.end(readFileSync(f))
})
await new Promise(r => server.listen(0, r))
const port = server.address().port
const PORT = 9787
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms))
let t
for (let i = 0; i < 80; i++) {
  try { const l = await fetch(`http://127.0.0.1:${PORT}/json/list`).then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {}
  await wait(250)
}
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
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
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 360)}` : ''}`) }
}
const until = async (expr, ms = 8000) => { for (let i = 0; i < ms / 250; i++) { const v = await ev(expr); if (v) return v; await wait(250) } return ev(expr) }
const q = s => `document.querySelector(${JSON.stringify(s)})`
const textOf = s => ev(`${q(s)}?.innerText?.replace(/\\s+/g, ' ').trim() ?? null`)
// A dispatched click at the element's centre (a bare .click() can open and shut a row in one tick).
const tap = async sel => {
  const at = await ev(`(() => { const e = ${q(sel)}; if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
  if (!at) return false
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at.x, y: at.y, button: 'left', clickCount: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: at.x, y: at.y, button: 'left', clickCount: 1 })
  return true
}
const tapText = async (scope, re) => ev(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(scope)})].find(x => ${re}.test((x.textContent || '').trim())); if (!b) return false; b.click(); return true })()`)

await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })

const PID = '00000000-0000-4000-8000-000000000001'
const TODAY = '2026-09-16'
let loads = 0
const load = async tab => { loads++; await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&n=${loads}#/tab/${tab}` }); await wait(3500) }
// A DESIGNED CIRCUIT'S ROUND, as the chat receipt's Start writes it (circuitRoundConfig): tagged with the workout's name
// and today, its stations named. Time already run is the anchor moved back, which is all a round's progress is.
const seedRound = (config, ranSeconds, running = true) => ev(`(() => {
  const now = Date.now()
  const rec = { mode: 'round', accumulatedMs: ${running} ? 0 : ${ranSeconds} * 1000, startedAtIso: ${running} ? new Date(now - ${ranSeconds} * 1000).toISOString() : null, running: ${running}, laps: [],
    roundConfig: ${JSON.stringify(config)}, selectedRoundConfig: null, queuedRoundConfig: null, customRoundConfig: null, phaseEndsAtIso: null, currentRound: 1, currentPhase: 'work' }
  localStorage.setItem('fitplan_timers_v1:${PID}', JSON.stringify(rec))
  return true
})()`)
const ageRound = seconds => ev(`(() => { const k = 'fitplan_timers_v1:${PID}'; const r = JSON.parse(localStorage.getItem(k)); r.startedAtIso = new Date(new Date(r.startedAtIso).getTime() - ${seconds} * 1000).toISOString(); localStorage.setItem(k, JSON.stringify(r)); return true })()`)
const timerRecord = () => ev(`JSON.parse(localStorage.getItem('fitplan_timers_v1:${PID}') || 'null')`)
const scores = () => ev(`JSON.parse(localStorage.getItem('fitplan_circuit_scores_v1:${PID}') || '[]')`)
const cardio = () => ev(`(window.__fakeDb?.cardio_logs ?? []).filter(r => r.date === '${TODAY}').map(r => ({ a: r.activity_name, m: r.duration_minutes, rpe: r.intensity_rpe, notes: r.notes }))`)
const circuitSets = () => ev(`(() => { const out = []; for (const k of Object.keys(localStorage)) { const v = localStorage.getItem(k) || ''; if (/Goblet Squats/.test(v) && /circuit/.test(v)) out.push(k) } const db = (window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.circuit === true).map(r => ({ n: r.exercise_name, kg: Number(r.weight_kg), reps: r.reps_completed, set: r.set_number })); return { db, local: out } })()`)
const JUDGE = /better|worse|best|\bPB\b|well done|great|improv|beat|slower|faster/i

const AMRAP = { rounds: 1, workSeconds: 1200, restSeconds: 0, style: 'amrap', leadInSeconds: 10, planned: { activity: '20-minute AMRAP', date: TODAY },
  stations: ['Goblet Squats', 'Push-Ups', 'Plank', 'Single-Arm Kettlebell Row'], targets: ['10 reps', '12 reps', '30 s', '5 each side'], stationKg: [16, null, null, 16] }
const KEY = 'amrap|goblet squats|push-ups|plank|single-arm kettlebell row'

console.log('\nCIRCUIT SCORING: the score at the end of a designed circuit\n')
await load('tools')
await ev(`localStorage.removeItem('fitplan_circuit_scores_v1:${PID}')`)
// LAST TIME, written as the app writes a score: a week ago, the same workout and length, 2 + 5.
await ev(`localStorage.setItem('fitplan_circuit_scores_v1:${PID}', JSON.stringify([{ id: 'old-1', key: '${KEY}', name: '20-minute AMRAP', date: '2026-09-09', format: 'amrap', score: { kind: 'amrap', rounds: 2, reps: 5 }, run: { names: ['Goblet Squats', 'Push-Ups', 'Plank', 'Single-Arm Kettlebell Row'], intervals: 1, workSeconds: 1200, restSeconds: 0, effort: null, minutes: 20 }, stations: [], circuitSets: [], updatedAt: '2026-09-09T10:00:00Z' },
  { id: 'other-1', key: 'amrap|burpees', name: 'Another AMRAP', date: '2026-09-12', format: 'amrap', score: { kind: 'amrap', rounds: 9, reps: 0 }, stations: [], circuitSets: [], updatedAt: '2026-09-12T10:00:00Z' }]))`)

console.log('  A. An AMRAP counts down with a +1 round tally')
await seedRound(AMRAP, 70)
await load('tools')
await until('!!' + q('[data-round-card]'))
const eyebrowA = await textOf('[data-round-card]')
check('A1. the card says AMRAP, 0 rounds, and counts down (about 19 minutes left)', /AMRAP · 0 rounds/i.test(eyebrowA ?? '') && /\b1[89]:\d\d\b/.test(eyebrowA ?? ''), eyebrowA)
check('A2. it says to tap +1 round as each round is finished', /Tap \+1 round as you finish each/.test(eyebrowA ?? ''), eyebrowA)
const tallyBtn = await ev(`(() => { const b = document.querySelector('[data-round-tally]'); if (!b) return null; const r = b.getBoundingClientRect(); return { h: Math.round(r.height), w: Math.round(r.width) } })()`)
check('A3. +1 round is a big target (at least 44px tall)', (tallyBtn?.h ?? 0) >= 44, tallyBtn)
for (let i = 0; i < 4; i++) { await tap('[data-round-tally]'); await wait(250) }
await tap('[data-round-tally-undo]'); await wait(300)
check('A4. four taps and one −1 make 3 rounds, kept in the timer\'s own record', /AMRAP · 3 rounds/i.test((await textOf('[data-round-card]')) ?? '') && (await timerRecord())?.roundTally === 3, (await timerRecord())?.roundTally)
await shoot('circuit-scoring-amrap-running')

console.log('\n  B. Time up: the score, pre-filled, beside last time')
await ageRound(20 * 60)
await load('tools')
await until('!!' + q('[data-round-card]'))
check('B1. time up: the card says so', /Time's up/i.test((await textOf('[data-round-card]')) ?? ''), await textOf('[data-round-card]'))
await tapText('[data-round-card] button', '/^Log session$/')
await until('!!' + q('[data-testid="circuit-score-sheet"]'), 6000)
const sheetA = await textOf('[data-testid="circuit-score-sheet"]')
check('B2. the score opens (never "What was this block?"), named for the workout', /20-minute AMRAP · your score/.test(sheetA ?? '') && !/What was this block/.test(sheetA ?? ''), sheetA)
check('B3. rounds pre-filled from the tally: 3', (await textOf('[data-testid="score-rounds-value"]')) === '3', await textOf('[data-testid="score-rounds-value"]'))
check('B4. last time beside it, for the SAME workout only: "Last time 2 + 5 · today 3 rounds"', (await textOf('[data-testid="score-compare"]')) === 'Last time 2 + 5 · today 3 rounds', await textOf('[data-testid="score-compare"]'))
check('B5. no judgement word anywhere on the sheet', !JUDGE.test(sheetA ?? ''), sheetA)
await shoot('circuit-scoring-sheet')
await tap('[data-testid="score-reps"] button[aria-label$="one more"]'); await wait(150)
await tap('[data-testid="score-reps"] button[aria-label$="one more"]'); await wait(250)
check('B6. two reps into the next round: "Last time 2 + 5 · today 3 + 2"', (await textOf('[data-testid="score-compare"]')) === 'Last time 2 + 5 · today 3 + 2', await textOf('[data-testid="score-compare"]'))
check('B7. the stations are folded away until asked for (never required)', (await ev(`!document.querySelector('[data-testid="score-stations"]') && !!document.querySelector('[data-testid="score-stations-toggle"]')`)) === true)
await tap('[data-testid="score-stations-toggle"]'); await wait(300)
const stationRows = await ev(`[...document.querySelectorAll('[data-testid="score-station"]')].map(r => ({ t: r.innerText.replace(/\\s+/g, ' ').trim(), kg: r.querySelector('[data-testid="score-station-kg"]')?.value ?? null, v: r.querySelector('[data-testid="score-station-value"]')?.value ?? null }))`)
check('B8. each station in its own unit, pre-filled from the design: kg × reps, reps, seconds', stationRows?.length === 4 && stationRows[0].kg === '16' && stationRows[0].v === '10' && /reps/.test(stationRows[1].t) && stationRows[1].v === '12' && /sec/.test(stationRows[2].t) && stationRows[2].v === '30', stationRows)
const wide = await ev(`(() => { const d = document.querySelector('[data-testid="circuit-score-sheet"]'); const box = d.getBoundingClientRect(); const out = [...d.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > box.right + 1 }).slice(0, 6).map(e => ({ tag: e.tagName, cls: String(e.className).slice(0, 60), w: Math.round(e.getBoundingClientRect().width), right: Math.round(e.getBoundingClientRect().right) })); return { box: Math.round(box.right), scroll: d.scrollWidth > d.clientWidth + 1, out } })()`)
check('B8b. everything on the sheet sits inside it at phone width, no sideways scroll', !wide?.scroll && (wide?.out ?? []).length === 0, wide)
await shoot('circuit-scoring-stations')
check('B9. nothing saved before the tap', (await scores()).length === 2 && (await cardio()).filter(c => c.a === '20-minute AMRAP').length === 0)
await tap('[data-testid="score-save"]')
await wait(1500)
const savedA = (await scores()).filter(r => r.id !== 'old-1' && r.id !== 'other-1')
check('B10. one tap saves the score, with the workout\'s key and today', savedA.length === 1 && savedA[0].key === KEY && savedA[0].date === TODAY && savedA[0].score.rounds === 3 && savedA[0].score.reps === 2, savedA)
const logA = (await cardio()).find(c => c.a === '20-minute AMRAP')
check('B11. the workout is logged under its own name, the score and shape as the note, at the effort prescribed (RPE 7), marked as not his answer', !!logA && logA.notes === '3 + 2 · AMRAP 20 min · circuit, effort not given' && logA.rpe === 7 && logA.m === 20, logA)
const sets = await circuitSets()
check('B12. the kg × reps stations go to history as circuit sets: 3 rounds of Goblet Squats and of the row, at 16 kg, each marked', savedA[0]?.circuitSets?.length === 6 && savedA[0].circuitSets.filter(m => m.exerciseId === savedA[0].circuitSets[0].exerciseId).length === 3, { marks: savedA[0]?.circuitSets, sets })
const line = await ev(`document.body.innerText.match(/Saved · 20-minute AMRAP · [^\\n]*/)?.[0] ?? null`)
check('B13. the line under the timer reads today beside last time', (line ?? '').startsWith('Saved · 20-minute AMRAP · Last time 2 + 5 · today 3 + 2'), line)
check('B14. the round is released only now', (await timerRecord())?.roundConfig == null, (await timerRecord())?.roundConfig)
await shoot('circuit-scoring-saved')

console.log('\n  C. For Time counts up to its cap; Done stops it and the time is the score')
const FT = { rounds: 1, workSeconds: 900, restSeconds: 0, style: 'fortime', leadInSeconds: 10, roundsTarget: 5, planned: { activity: '5 rounds for time', date: TODAY }, stations: ['Air Squat', 'Push-Ups'], targets: ['12 reps', '12 reps'] }
await seedRound(FT, 10 + 372)
await load('tools')
await until('!!' + q('[data-round-card]'))
const cardC = await textOf('[data-round-card]')
check('C1. the clock counts UP (about 6 minutes run of a 15:00 cap), the cap named', /\b6:[1-5]\d\b/.test(cardC ?? '') && /Cap 15:00/.test(cardC ?? '') && /For time/i.test(cardC ?? ''), cardC)
check('C2. its button is Done, not Pause', /\bDone\b/.test(cardC ?? '') && !/\bPause\b/.test(cardC ?? ''), cardC)
await shoot('circuit-scoring-fortime')
await tapText('[data-round-card] button', '/^Done$/')
await until('!!' + q('[data-testid="circuit-score-sheet"]'), 6000)
const ftTime = await ev(`(() => { const i = [...document.querySelectorAll('[data-testid="score-time"] input')]; return i.length === 2 ? \`\${i[0].value}:\${i[1].value}\` : null })()`)
check('C3. the time pre-filled from the clock (about 6 minutes)', /^6:[1-5]\d$/.test(ftTime ?? ''), ftTime)
const cmpC = await textOf('[data-testid="score-compare"]')
check('C4. a first time says nothing about last time', /^Today 6:[1-5]\d$/.test(cmpC ?? '') && !/Last time/.test(cmpC ?? ''), cmpC)
check('C5. the timer stopped when Done was tapped (paused, the time kept)', (await timerRecord())?.running === false)
await tap('[data-testid="score-save"]'); await wait(1200)
check('C6. saved, and the workout logged with its time', (await scores()).some(r => r.format === 'fortime' && r.score.seconds >= 370 && r.score.seconds < 400) && (await cardio()).some(c => c.a === '5 rounds for time' && /^6:\d\d · For time, 15 min cap · circuit, effort not given$/.test(c.notes ?? '')), await cardio())

console.log('\n  D. An EMOM names each minute\'s station')
const EM = { rounds: 12, workSeconds: 60, restSeconds: 0, style: 'emom', leadInSeconds: 10, planned: { activity: '12-minute EMOM', date: TODAY }, stations: ['Goblet Squats', 'Push-Ups', 'Plank'], targets: ['13 reps', '16 reps', '40 s'] }
await seedRound(EM, 10 + 60 * 4 + 5)
await load('tools')
await until('!!' + q('[data-round-card]'))
const cardD = await textOf('[data-round-card]')
check('D1. minute 5 of 12 names its station in turn: Push-Ups, 16 reps', /Minute 5 of 12/i.test(cardD ?? '') && /Push-Ups · 16 reps/.test(cardD ?? '') && /Next: Plank/.test(cardD ?? ''), cardD)
await shoot('circuit-scoring-emom')
await ev(`localStorage.removeItem('fitplan_timers_v1:${PID}')`)

console.log('\n  E. A round that is not a designed circuit still asks what the block was')
await seedRound({ rounds: 2, workSeconds: 20, restSeconds: 10, leadInSeconds: 10 }, 10 + 60)
await load('tools')
await until('!!' + q('[data-round-card]'))
await tapText('[data-round-card] button', '/^Log session$/')
await wait(1500)
check('E1. an untagged round opens the ordinary log, never the score', (await ev(`!document.querySelector('[data-testid="circuit-score-sheet"]')`)) === true, await ev('document.body.innerText.slice(0, 300)'))
await ev(`localStorage.removeItem('fitplan_timers_v1:${PID}')`)

console.log(`\n${ran} checks ran, ${failures} failed.`)
ws.close(); chrome.kill(); server.close()
process.exit(failures > 0 ? 1 : 0)
