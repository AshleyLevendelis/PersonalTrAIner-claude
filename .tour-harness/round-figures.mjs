// verify:round-figures — A ROUND'S HEART RATE ZONES AND CALORIES (his words 1 Jan 2027: "When i start a round timer and then
// log it as an exercise we should also see the heart rate zones like we do when I log a cardio session like a walk. It
// would also be good to see calories burned"). src/lib/timed-run.ts, src/components/RunFigures.tsx, on the real Tools and
// Exercise tabs at 390x844.
//
// The phone's health store (fake-health.ts) and the strap's kept readings are pretended; the readers, the zones and the
// estimate are the walk's own. Proved: every road a round is logged by shows the walk's summary UNDER its question and saves
// its figures; a pause is in none of them; a slow phone never holds the log; nothing read draws no chart and no zero; a
// health condition has no zones; the website is as it was. It cannot prove a real watch or strap on a real phone.
//
// Every check runs every time with a null-safe subject. PORT 9887.
import { startDriver } from './driver-kit.mjs'

const A = await startDriver({ port: 9887, page: 'real.html', name: 'round-figures', timeoutMs: 420_000 })
const { ev, check, wait, go, until, shoot, clickAt, finish } = A
const PID = '00000000-0000-4000-8000-000000000001'
const TK = `fitplan_timers_v1:${PID}`
const q = s => `document.querySelector(${JSON.stringify(s)})`
const textOf = s => ev(`${q(s)}?.innerText?.replace(/\\s+/g, ' ').trim() ?? null`)
const btn = (scope, re) => `[...document.querySelectorAll(${JSON.stringify(scope)})].find(b => ${re}.test((b.textContent || '').trim()))`
const fig = (scope, k) => textOf(`${scope} [data-figure="${k}"]`)
const rows = () => ev(`JSON.stringify((window.__fakeDb?.cardio_logs ?? []).map(r => ({ name: r.activity_name, min: r.duration_minutes, rpe: r.intensity_rpe, avg: r.avg_heart_rate ?? null, max: r.max_heart_rate ?? null, kcal: r.active_kcal ?? null, est: r.kcal_estimated ?? null, steps: r.steps ?? null, start: r.started_at ?? null, end: r.completed_at ?? null, notes: r.notes })))`).then(x => JSON.parse(x ?? '[]'))
const named = async n => (await rows()).filter(r => r.name === n)
const SHEET = '[role="dialog"]'
const mins = r => (r?.start && r?.end ? (Date.parse(r.end) - Date.parse(r.start)) / 60000 : null)

let today = ''
const open = async (query, tab = 'tools') => { await go(`&tour=off${query}${today ? `&today=${today}` : ''}`, `#/tab/${tab}`); await wait(3500) }
// A round as its own Start leaves it, its time already run: the anchor moved back, which is all a round's progress is.
const round = (config, ranS, extra = {}) => ev(`(() => { const now = Date.now(); localStorage.setItem('${TK}', JSON.stringify(Object.assign({ mode: 'round', accumulatedMs: 0, startedAtIso: new Date(now - ${ranS} * 1000).toISOString(), running: true, laps: [], roundConfig: ${JSON.stringify(config)}, selectedRoundConfig: null, queuedRoundConfig: null, customRoundConfig: null, phaseEndsAtIso: null, currentRound: 1, currentPhase: 'work' }, ${JSON.stringify(extra)}))); return true })()`)
const asked = on => ev(on ? `localStorage.setItem('fitplan_activity_access_asked', '1')` : `localStorage.removeItem('fitplan_activity_access_asked')`)
const PLANNED = () => ({ rounds: 4, workSeconds: 180, restSeconds: 60, leadInSeconds: 10, planned: { activity: 'Assault Bike Rounds', date: today } })
const LEN = 4 * 180 + 3 * 60 // 15 minutes of work and rest
const logSession = async () => { await until(() => ev(`!!(${btn('[data-round-card] button', '/^Log session$/')})`), v => v === true, 40); await clickAt(btn('[data-round-card] button', '/^Log session$/')); await until(() => ev(`!!${q(SHEET)}`), v => v === true, 30) }
const ready = scope => until(() => ev(`!!${q(`${scope} [data-run-figures]`)}`), v => v === true, 40)

await open('&rounds=1')
today = (await ev('window.__roundsTarget?.date ?? null')) ?? ''
check('0. the fixture has a day with a planned interval session', !!today, today)

console.log('\n  A. A PLANNED ROUND, FINISHED, WITH A WATCH')
await asked(true)
await round(PLANNED(), LEN + 30)
await open('&rounds=1&health=android')
await logSession()
await ready(SHEET)
const a = await ev(`(() => { const s = ${q(SHEET)}, f = s?.querySelector('[data-run-figures]'), e = s?.querySelector('[role="radiogroup"]'); return f && e ? { under: !!(e.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING), zones: f.querySelectorAll('[data-zone]').length, chart: !!f.querySelector('[data-heart-chart-line]'), effortInView: e.getBoundingClientRect().bottom <= innerHeight } : null })()`)
check('A1. the sheet shows the walk\'s summary: the heart rate graph and five zones', a?.zones === 5 && a?.chart === true, a)
check('A2. ...UNDER "How hard was it?", which is in sight (the tap never moves)', a?.under === true && a?.effortInView === true, a)
check('A3. calories are the watch\'s own: 300 kcal, no estimate', /^300 kcal active$/i.test((await fig(SHEET, 'kcal')) ?? '') && !(await ev(`!!${q('[data-record-estimate]')}`)), await fig(SHEET, 'kcal'))
check('A4. average and highest heart rate', /^1\d\d bpm average$/i.test((await fig(SHEET, 'avg-heart')) ?? '') && /^17\d bpm highest$/i.test((await fig(SHEET, 'max-heart')) ?? ''), [await fig(SHEET, 'avg-heart'), await fig(SHEET, 'max-heart')])
const win = JSON.parse((await ev(`JSON.stringify((window.__healthCalls ?? []).filter(c => c && c.kcal).map(c => (Date.parse(c.kcal[1]) - Date.parse(c.kcal[0])) / 60000))`)) ?? '[]')
check('A5. the phone was asked for the 15 minutes of work and rest, the countdown left out', win.length === 1 && Math.abs(win[0] - 15) < 0.02, win)
check('A6. a wrist reading during rounds says it is indicative', /indicative on the wrist/.test((await textOf('[data-run-indicative]')) ?? ''))
check('A7. a bike: no steps and no distance, though the phone holds them', (await fig(SHEET, 'steps')) === null && (await fig(SHEET, 'distance')) === null)
check('A8. nothing logged yet', (await named('Assault Bike Rounds')).length === 0)
await shoot('round-figures-1-sheet')
await clickAt(q(`${SHEET} [data-effort="hard"]`))
await until(() => named('Assault Bike Rounds'), v => v.length > 0, 30)
const ra = await named('Assault Bike Rounds')
check('A9. one tap logs ONE row with its heart rate, calories and true 15-minute window, and the effort HE tapped', ra.length === 1 && ra[0].avg > 100 && ra[0].max >= 170 && ra[0].kcal === 300 && ra[0].est === false && Math.abs(mins(ra[0]) - 15) < 0.02 && ra[0].min === 15 && ra[0].rpe >= 7, ra)
await until(() => ev(`!!${q('[data-run-logged]')}`), v => v === true, 30)
check('A10. Tools keeps the summary under "Logged", with a Done', (await ev(`document.querySelectorAll('[data-run-logged] [data-zone]').length`)) === 5 && (await ev(`!!${q('[data-run-done]')}`)) === true)
await shoot('round-figures-2-logged-tools')
await ev(`location.hash = '#/tab/exercise'`)
await until(() => ev(`!!${q('[data-testid="cardio-readback"]')}`), v => v === true, 40)
await until(() => ev(`!!${q('[data-run-logged]')}`), v => v === true, 20)
check('A11. the day\'s own row reads its calories and heart rate back, the summary under it', (await textOf('[data-testid="cardio-figures"]')) === '300 kcal' && /^♥ 1\d\d avg · 17\d max$/.test((await textOf('[data-testid="cardio-heart"]')) ?? '') && (await ev(`!!${q('[data-run-logged]')}`)), [await textOf('[data-testid="cardio-figures"]'), await textOf('[data-testid="cardio-heart"]')])
await shoot('round-figures-3-day')
await clickAt(btn('button', '/^Undo$/'))
await until(() => named('Assault Bike Rounds'), v => v.length === 0, 30)
check('A12. Undo takes the log, and its figures and summary go with it', (await named('Assault Bike Rounds')).length === 0 && !(await ev(`!!${q('[data-testid="cardio-figures"]')}`)) && !(await ev(`!!${q('[data-run-logged]')}`)))

console.log('\n  B. A STRAP AND NO WATCH; PAUSED 20 MINUTES, THEN ENDED EARLY')
// 9 minutes run in two stretches with a 20 minute pause between; the strap kept 190 beats through the pause.
const strap = await ev(`(() => { const now = Date.now(), M = 60000, out = []; for (let t = now - 29 * M; t <= now; t += 5000) { const paused = t > now - 24 * M + 2000 && t < now - 4 * M - 2000; out.push([t, paused ? 190 : 140]) } localStorage.setItem('fitplan_heart_strap', JSON.stringify({ id: 'C0:FF:EE', name: 'Polar H10' })); localStorage.setItem('fitplan_heart_strap_readings', JSON.stringify(out)); localStorage.setItem('${TK}', JSON.stringify({ mode: 'round', accumulatedMs: 0, startedAtIso: new Date(now - 9 * M - 10000).toISOString(), running: true, laps: [], roundConfig: ${JSON.stringify(PLANNED())}, selectedRoundConfig: null, queuedRoundConfig: null, customRoundConfig: null, phaseEndsAtIso: null, currentRound: 1, currentPhase: 'work', pauses: [{ start: now - 24 * M, end: now - 4 * M }] })); return out.length })()`)
await open('&rounds=1&health=android&healthkcal=0&healthheart=none&strap=1&strappaired=1')
await until(() => ev(`!!${q('[data-round-end-early]')}`), v => v === true, 40)
await clickAt(q('[data-round-end-early]'))
await until(() => ev(`!!${q(SHEET)}`), v => v === true, 30)
await ready(SHEET)
check('B1. calories are the walk\'s estimate, printed "≈" and explained', /^≈\d+ kcal estimate$/i.test((await fig(SHEET, 'kcal')) ?? '') && (await ev(`!!${q('[data-record-estimate]')}`)), await fig(SHEET, 'kcal'))
check('B2. the pause is in no figure: average 140 and highest 140, never the 190 of the pause', /^140 bpm/.test((await fig(SHEET, 'avg-heart')) ?? '') && /^140 bpm/.test((await fig(SHEET, 'max-heart')) ?? ''), { strap, avg: await fig(SHEET, 'avg-heart'), max: await fig(SHEET, 'max-heart') })
const zb = await ev(`[...document.querySelectorAll('${SHEET} [data-zone]')].reduce((s, z) => s + Number(z.getAttribute('data-zone-minutes')), 0)`)
check('B3. the zones add up to the 9 minutes it ran, not the 29 on the clock', zb >= 8 && zb <= 10, zb)
check('B3b. ...and the graph leaves the pause out too', (await textOf(`${SHEET} [data-heart-chart-read]`)) === '140–140 bpm', await textOf(`${SHEET} [data-heart-chart-read]`))
check('B4. a strap is not called a wrist reading', !(await ev(`!!${q('[data-run-indicative]')}`)))
await shoot('round-figures-4-strap-early')
await clickAt(q(`${SHEET} [data-effort="steady"]`))
await until(() => named('Assault Bike Rounds'), v => v.length > 0, 30)
const rb = (await named('Assault Bike Rounds'))[0]
// Keytel at 140 beats, 80 kg, 30, male, less the resting share: about 11.7 kcal a minute.
check('B5. logged as what was done: 9 minutes, an estimate of about 105 kcal for those 9, Steady, "2 of 4 rounds"', rb?.min === 9 && rb?.est === true && rb?.kcal >= 90 && rb?.kcal <= 120 && rb?.avg === 140 && rb?.rpe <= 6 && /^2 of 4 rounds/.test(rb?.notes ?? ''), rb)
const kept = await until(() => ev(`localStorage.getItem('fitplan_run_pauses')`), v => !!v, 20)
check('B6. its pause is kept on the phone for a late sync', /"start":\d+,"end":\d+/.test(kept ?? ''), kept)
await ev(`['fitplan_heart_strap','fitplan_heart_strap_readings','fitplan_run_pauses'].forEach(k => localStorage.removeItem(k))`)

console.log('\n  C. NOTHING READ YET; THE WATCH SYNCS LATE')
await round(PLANNED(), LEN + 30)
await open('&rounds=1&health=android&healthkcal=0&healthheart=none')
await logSession()
await ready(SHEET)
check('C1. no chart, no zones, no tile and no zero', (await ev(`document.querySelectorAll('${SHEET} [data-figure], ${SHEET} [data-heart-chart], ${SHEET} [data-zone]').length`)) === 0 && (await ev(`${q('[data-run-figures]')}?.getAttribute('data-run-figures')`)) === 'none')
check('C2. ...only the walk\'s own line', (await textOf('[data-record-waiting]')) === 'No heart rate or calories on your phone for this yet. If your watch syncs later, they fill in on their own.', await textOf('[data-record-waiting]'))
await shoot('round-figures-5-none')
await clickAt(q(`${SHEET} [data-effort="hard"]`))
await until(() => named('Assault Bike Rounds'), v => v.length > 0, 30)
const rc = (await named('Assault Bike Rounds'))[0]
check('C3. logged in one tap, its window kept and no made-up figure', rc?.avg === null && rc?.kcal === null && Math.abs((mins(rc) ?? 0) - 15) < 0.02, rc)
await ev(`window.__healthSynced = true`)
await ev(`location.hash = '#/tab/dashboard'`)
await until(async () => (await named('Assault Bike Rounds'))[0], v => v?.kcal != null, 50)
const rc2 = (await named('Assault Bike Rounds'))[0]
check('C4. the watch syncs: Home fills the log\'s calories and heart rate, as a walk\'s', rc2?.kcal === 210 && rc2?.est === false && rc2?.avg > 100, rc2)

console.log('\n  D. A SLOW PHONE NEVER HOLDS THE LOG')
await round(PLANNED(), LEN + 30)
await open('&rounds=1&health=android&healthslow=4000')
await logSession()
check('D1. the question is there at once, the summary still being read', (await ev(`!!${q(`${SHEET} [data-effort="hard"]`)}`)) && !(await ev(`!!${q('[data-run-figures]')}`)))
await clickAt(q(`${SHEET} [data-effort="hard"]`))
await until(() => named('Assault Bike Rounds'), v => v.length > 0, 12)
const rd = (await named('Assault Bike Rounds'))[0]
check('D2. logged before the phone answered', !!rd && rd.kcal === null && rd.avg === null, rd)
await until(async () => (await named('Assault Bike Rounds'))[0], v => v?.kcal != null, 50)
const rd2 = await named('Assault Bike Rounds')
check('D3. ...and the figures go into that same log when they arrive', rd2.length === 1 && rd2[0].kcal === 300 && rd2[0].avg > 100 && rd2[0].max >= 170, rd2)
await until(() => ev(`!!${q('[data-run-logged] [data-zone]')}`), v => v === true, 20)
check('D4. ...and the summary appears on Tools', (await ev(`document.querySelectorAll('[data-run-logged] [data-zone]').length`)) === 5)

console.log('\n  E. PREGNANT (AS FOR ANY HEALTH CONDITION): HEART RATE AND CALORIES, NEVER A ZONE')
await round({ rounds: 8, workSeconds: 60, restSeconds: 30, leadInSeconds: 10 }, 8 * 60 + 7 * 30 + 30)
await open('&rounds=1&health=android&pregnant=1')
await logSession()
await ready(SHEET)
check('E1. figures, and no zones', /bpm/.test((await fig(SHEET, 'avg-heart')) ?? '') && /300 kcal/.test((await fig(SHEET, 'kcal')) ?? '') && (await ev(`document.querySelectorAll('${SHEET} [data-zone]').length`)) === 0, [await fig(SHEET, 'avg-heart'), await fig(SHEET, 'kcal')])

console.log('\n  F. HIS OWN ROUND ON TOOLS, FROM FULL SCREEN; THE PHONE NEVER ASKED BEFORE')
await asked(false)
await round({ rounds: 8, workSeconds: 60, restSeconds: 30, leadInSeconds: 10 }, 8 * 60 + 7 * 30 + 30)
await open('&rounds=1&health=android&healthkcal=0&healthheart=none')
await clickAt(q('[data-round-card-fullscreen]'))
await wait(900)
await clickAt(btn('button', '/^Log session$/'))
await until(() => ev(`!!${q('[data-testid="unplanned-work-sheet"]')}`), v => v === true, 30)
await until(() => ev(`!!${q('[data-run-allow]')}`), v => v === true, 30)
const allow = await ev(`(() => { const b = ${q('[data-run-allow]')}; const r = b?.getBoundingClientRect(); return b ? { t: b.textContent.trim(), h: Math.round(r.height) } : null })()`)
check('F1. the log sheet opens over the field, and offers to ask the phone rather than interrupting', allow?.t === 'Show heart rate and calories for this' && allow.h >= 44 && !/"request"/.test((await ev(`JSON.stringify(window.__healthCalls)`)) ?? ''), allow)
await ev(`window.__healthSynced = true`)
await clickAt(q('[data-run-allow]'))
await until(() => ev(`!!${q(`${SHEET} [data-zone]`)}`), v => v === true, 30)
check('F2. his tap asks the phone and the summary comes', /"request":\["steps","distance","calories","heartRate"\]/.test((await ev(`JSON.stringify(window.__healthCalls)`)) ?? '') && (await ev(`document.querySelectorAll('${SHEET} [data-zone]').length`)) === 5)
await clickAt(`${q(SHEET)}.querySelector('[data-testid^="quick-log-"]')`)
await wait(400)
const block = await ev(`[...${q(SHEET)}.querySelectorAll('[role="radio"]')].find(b => b.getAttribute('aria-checked') === 'true')?.textContent ?? null`)
await clickAt(q(`${SHEET} [data-effort="hard"]`)); await wait(300)
await shoot('round-figures-6-own-round')
await clickAt(q(`${SHEET} [data-testid="cardio-save"]`))
await until(rows, v => v.length > 0, 30)
const rf = await rows()
check('F3. logged under the block he named, with its figures', rf.length === 1 && rf[0].name !== 'Intervals' && rf[0].kcal === 210 && rf[0].avg > 100 && Math.abs(mins(rf[0]) - 11.5) < 0.02, { block, rf })

console.log('\n  G. A SCORED CIRCUIT, AND THE WATCH\'S LOG')
await asked(true)
const AMRAP = { rounds: 1, workSeconds: 600, restSeconds: 0, style: 'amrap', leadInSeconds: 10, planned: { activity: '10-minute AMRAP', date: today }, stations: ['Push-Ups', 'Plank'], targets: ['12 reps', '30 s'], stationKg: [null, null] }
await round(AMRAP, 640, { roundTally: 4 })
await open('&health=android')
await wait(500)
// LOG SESSION TAPPED ON THE WATCH: the message the watch sends, through the phone's own reader.
await ev(`(() => { const r = JSON.parse(localStorage.getItem('${TK}')); window.dispatchEvent(new CustomEvent('fitplan-watch-timer', { detail: { cmd: 'log', target: 'round:p' + r.accumulatedMs } })); return r.startedAtIso ? 'r' : 'p' })()`)
await wait(800)
if (!(await ev(`!!${q('[data-testid="circuit-score-sheet"]')}`))) await ev(`(() => { const r = JSON.parse(localStorage.getItem('${TK}')); window.dispatchEvent(new CustomEvent('fitplan-watch-timer', { detail: { cmd: 'log', target: 'round:r' + Date.parse(r.startedAtIso) } })) })()`)
await until(() => ev(`!!${q('[data-testid="circuit-score-sheet"]')}`), v => v === true, 30)
await ready('[data-testid="circuit-score-sheet"]')
const g = await ev(`(() => { const s = ${q('[data-testid="circuit-score-sheet"]')}, f = s?.querySelector('[data-run-figures]'), b = s?.querySelector('[data-testid="score-save"]'); return f && b ? { under: !!(b.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING), zones: f.querySelectorAll('[data-zone]').length } : null })()`)
check('G1. the watch\'s Log opens the same score sheet, the summary under Save', g?.under === true && g?.zones === 5, g)
await ev(`${q('[data-testid="circuit-score-sheet"] [data-run-figures]')}?.scrollIntoView({ block: 'center' })`); await wait(300)
await shoot('round-figures-7-circuit')
await clickAt(q('[data-testid="score-save"]'))
await until(() => named('10-minute AMRAP'), v => v.length > 0, 30)
const rg = await named('10-minute AMRAP')
check('G2. the circuit\'s log has its figures and its 10 minutes', rg.length === 1 && rg[0].kcal === 300 && rg[0].avg > 100 && Math.abs(mins(rg[0]) - 10) < 0.02, rg)
check('G3. ...and its summary stays on Tools', (await until(() => ev(`document.querySelectorAll('[data-run-logged] [data-zone]').length`), v => v === 5, 20)) === 5)

console.log('\n  H. A PLANNED COUNTDOWN (AN EASY JOG) SHARES THE ROAD, ON FOOT')
await open('&rounds=jog')
today = (await ev('window.__roundsTarget?.date ?? null')) ?? today
await ev(`(() => { const now = Date.now(); localStorage.setItem('${TK}', JSON.stringify({ mode: 'countdown', countdownMs: 1800000, countdownPlanned: { activity: 'Easy jog', date: '${today}' }, accumulatedMs: 0, startedAtIso: new Date(now - 1830000).toISOString(), running: true, laps: [], roundConfig: null, selectedRoundConfig: null, queuedRoundConfig: null, customRoundConfig: null, phaseEndsAtIso: null, currentRound: 1, currentPhase: 'work' })) })()`)
await open('&rounds=jog&health=android', 'exercise')
await until(() => ev(`!!${q('[data-testid="planned-timed-effort"] [data-run-figures]')}`), v => v === true, 50)
const H = '[data-testid="planned-timed-effort"]'
check('H1. the day\'s card: 30 minutes, zones, steps and distance (he was on foot), no wrist note', (await ev(`document.querySelectorAll('${H} [data-zone]').length`)) === 5 && /6,400/.test((await fig(H, 'steps')) ?? '') && /km/.test((await fig(H, 'distance')) ?? '') && !(await ev(`!!${q('[data-run-indicative]')}`)), [await fig(H, 'steps'), await fig(H, 'distance')])
await clickAt(q(`${H} [data-effort="easy"]`))
await until(() => named('Easy jog'), v => v.length > 0, 30)
const rh = (await named('Easy jog'))[0]
check('H2. logged with them, as easy as he said', rh?.steps === 6400 && rh?.kcal === 300 && rh?.min === 30 && Math.abs(mins(rh) - 30) < 0.02 && rh?.rpe <= 4, rh)

console.log('\n  I. THE WEBSITE IS AS IT WAS')
await open('&rounds=1')
today = (await ev('window.__roundsTarget?.date ?? null')) ?? today
await round(PLANNED(), LEN + 30)
await open('&rounds=1')
await logSession()
await wait(1200)
check('I1. the sheet asks its question and nothing else', (await ev(`!!${q(`${SHEET} [data-effort="hard"]`)}`)) && (await ev(`document.querySelectorAll('[data-run-figures], [data-run-reading], [data-run-allow], [data-run-slow]').length`)) === 0)
await clickAt(q(`${SHEET} [data-effort="hard"]`))
await until(() => named('Assault Bike Rounds'), v => v.length > 0, 30)
const ri = (await named('Assault Bike Rounds'))[0]
check('I2. the log has no window and no figures', !!ri && ri.start === null && ri.kcal === null && ri.avg === null, ri)
check('I3. no summary on Tools, and its code never fetched', !(await ev(`!!${q('[data-run-logged]')}`)) && (await ev(`performance.getEntriesByType('resource').filter(r => /RunFigures/.test(r.name)).length`)) === 0)
check('I4. nothing leaked onto the page', !/undefined|NaN|\[object Object\]/.test((await ev(`document.body.innerText`)) ?? ''))

await finish('A round keeps the walk\'s summary: its heart rate, zones and calories.')
