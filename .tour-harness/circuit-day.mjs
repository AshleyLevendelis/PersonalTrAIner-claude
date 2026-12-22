// ---------------------------------------------------------------------------
// A CIRCUIT IS SHOWN, RUN, LOGGED AND REMEMBERED (the audit of 22 Dec 2026). The WHOLE app (app-boot.html), a fake coach,
// at 390x844 and 360x740. Every check asks what HE sees or gets:
//   A. Swapped for a circuit, nothing done yet: no tick, "still to do", Start on Home and at the top of Exercise.
//   B. The score sheet is the topmost thing on screen, opened from the workout screen, at both sizes.
//   C. The timer names the move to do, the next one in a rest, and whole rounds; the card says the same.
//   D. One tap at the end: the workout reads done on Exercise, Home and Session history with its score and no effort he
//      never gave, and no gym session is open.
//   E. Opened again from history it can be changed; told to the coach it changes, never logs twice; deleted, the log goes
//      with it and the circuit is his to do again.
//   F. An AMRAP counts his taps, big; a For Time by hand asks for the time or the cap, and nothing saves at 0.
//   G. A past day: only the score is written, and a weighted station never lands on that day's real sets.
//   H. A weight written down opens no gym session.
//   I. The plan's own EMOM and circuit run as themselves and end on the same sheet.
// The timer is moved on by adding to the page's own stopwatch; no clock is read here.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9996, page: 'app-boot.html', name: 'circuit-day', timeoutMs: 900_000 })
const { send, ev, shoot, check, until, wait, go, finish } = d
const J = JSON.stringify
const TODAY = '2026-09-16', UID = '00000000-0000-4000-8000-00000000b007'

await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  { const real = Date.now.bind(Date); window.__skew = 0; Date.now = () => real() + window.__skew }
  window.__sent = []
  // A fresh start where a section asks for one: his own workouts, scores, logs and any running timer, before the app reads them.
  if (/[&?]clean\\b/.test(location.search)) for (const k of Object.keys(localStorage)) if (/fitplan_(own_|circuit_scores|cardio|timers|set|active)/.test(k)) localStorage.removeItem(k)
  window.fetch = (realFetch => async (url, init) => {
    if (!String(url && url.url ? url.url : url).includes('chat-gemini')) return realFetch(url, init)
    const body = JSON.parse((init && init.body) || '{}'); window.__sent.push(body)
    const said = String(body.message || '')
    const did = /^did (.+?) (\\d+x\\d+ at [\\d.]+ ?kg) on (\\S+)$/.exec(said)
    const own = format => ({ reply: '', proposal: { kind: 'propose_own_workout', rawArgs: { mode: 'start', design: 'no_kit', format, items: [], minutes: 20 } } })
    const out = /for time/i.test(said) ? own('fortime') : /amrap/i.test(said) ? own('amrap') : /circuit/i.test(said) && /give me/i.test(said) ? own('circuit')
      : did ? { reply: '', logWorkout: { date: did[3], corrects_previous: false, entries: [{ raw_text: said, exercise_phrase: did[1], sets_phrase: did[2] }] } }
      : /^delete my last/i.test(said) ? { reply: '', proposal: { kind: 'propose_set_delete', rawArgs: { exercise: said.replace(/^delete my last | set$/g, ''), origin_verbatim_quote: said } } }
      : /round/i.test(said) ? { reply: '', proposal: { kind: 'propose_circuit_score', rawArgs: {} } } : { reply: 'ok' }
    return new Response(JSON.stringify(out), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })(window.fetch)
` })
const size = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true })
const q = sel => `document.querySelector(${J(sel)})`
const tid = id => `[data-testid="${id}"]`
const textOf = sel => ev(`${q(sel)}?.innerText?.replace(/\\s+/g, ' ').trim() ?? null`)
const has = sel => ev(`!!${q(sel)}`)
const body = () => ev(`document.body.innerText.replace(/\\s+/g, ' ')`)
const some = (fn, tries = 32) => until(fn, v => !!v, tries)
const tapAt = async expr => {
  const p = await ev(`(() => { const e = ${expr}; if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null })()`)
  if (!p) return false
  await wait(120)
  const at = (await ev(`(() => { const e = ${expr}; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)) ?? p
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 })
  await wait(450)
  return true
}
const tap = async sel => { await some(() => has(sel), 24); return tapAt(q(sel)) }
const tapText = (re, scope = 'button') => tapAt(`[...document.querySelectorAll(${J(scope)})].reverse().find(b => ${re}.test((b.textContent || '').replace(/\\s+/g, ' ').trim()) && b.getBoundingClientRect().width > 0)`)
const type = async (sel, v) => { await ev(`(() => { const e = ${q(sel)}; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ${J(String(v))}); e.dispatchEvent(new Event('input', { bubbles: true })) })()`); await wait(200) }
const tab = async t => { await ev(`location.hash = '#/tab/${t}'`); await wait(900) }
const skip = async s => { await ev(`window.__skew += ${s} * 1000`); await wait(1300) }
const db = t => ev(`(window.__fakeDb?.[${J(t)}] ?? [])`)
const logs = async (date = TODAY) => (await db('cardio_logs')).filter(r => r.date === date)
const scores = async () => (await ev(`JSON.parse(localStorage.getItem('fitplan_circuit_scores_v1:${UID}') || '[]')`)).filter(r => !r.deleted)
const boot = async (extra = '', hash = '') => {
  await go(`&session-day&seen-loaded${extra}`, hash)
  await ev(`window.__skew = 0`)
  return some(() => has('[data-home-hero], [data-exercise-strip], textarea'), 80)
}
/** The topmost thing at the middle of the sheet, and at its Save button, belongs to the sheet. */
const onTop = sel => ev(`(() => { const s = ${q(sel)}; if (!s) return 'no sheet'; const r = s.getBoundingClientRect(); const save = s.querySelector('[data-testid="score-save"]')?.getBoundingClientRect();
  const pts = [[r.x + r.width / 2, r.y + r.height / 2], ...(save && save.bottom < innerHeight ? [[save.x + save.width / 2, save.y + save.height / 2]] : [])];
  const bad = pts.map(([x, y]) => document.elementFromPoint(x, y)).filter(e => !e || !s.contains(e)); return bad.length === 0 && r.top >= 0 && r.bottom <= innerHeight ? 'top' : 'covered by ' + (bad[0]?.outerHTML.slice(0, 80) ?? 'the edge') })()`)
const say = async (text, card = true) => {
  await tab('chat')
  await some(() => has('textarea'))
  await ev(`(() => { const t = document.querySelector('textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${J(text)}); t.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await wait(300)
  const n = await ev(`document.querySelectorAll('[data-testid="proposal-card"]').length`)
  await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '') && !x.disabled); b?.click() })()`)
  if (card) await some(() => ev(`document.querySelectorAll('[data-testid="proposal-card"]').length > ${n} && !!document.querySelector('[data-testid="offer-buttons"] button')`), 60)
  await wait(500)
}
const card = () => ev(`[...document.querySelectorAll('[data-testid="proposal-card"]')].pop()?.innerText?.replace(/\\s+/g, ' ') ?? null`)
const todayDot = () => ev(`document.querySelector('[data-exercise-strip] [data-strip-date="${TODAY}"]')?.getAttribute('data-dot')`)
const todayLook = () => ev(`document.querySelector('[data-home-day="${TODAY}"]')?.getAttribute('data-look')`)
const sessionBar = async () => /Session running/i.test(await body())

// ONLY=AE, F, GH, I, J or K runs one part (the mutation runs use it); each starts from a fresh app.
const on = part => !process.env.ONLY || process.env.ONLY === part
if (on('AE')) {
console.log('\nA. TODAY SWAPPED FOR A CIRCUIT, NOTHING DONE YET\n')
check('A0. the app is up', await boot())
await say("I'm in a hotel today, give me a 20 minute circuit")
check('A1. "Instead" taps', await tapText('/^Instead/', '[data-testid="offer-buttons"] button'))
await some(async () => (await db('workout_sessions')).some(r => r.swapped_for_activity))
const NAME = (await db('workout_sessions')).find(r => r.swapped_for_activity)?.swapped_for_activity ?? '?'
await tab('exercise'); await some(() => has(tid('own-today')))
check('A2. Exercise does not tick today off', (await todayDot()) === 'due', await todayDot())
const top = await ev(`(() => { const s = ${q(tid('own-today-start'))}?.getBoundingClientRect(), h = ${q(tid('hero-start'))}?.getBoundingClientRect(); return s ? { y: Math.round(s.bottom + scrollY), vh: innerHeight, hero: h ? Math.round(h.top + scrollY) : null } : null })()`)
check('A3. the circuit is over the session it replaced, its Start on the first screen', !!top && top.y < top.vh - 90 && top.y < top.hero, top)
check('A4. it says still to do, with its shape', /still to do/i.test((await textOf(tid('own-today'))) ?? '') && /3 rounds · 5 moves · 40s on, 20s off/.test((await textOf(tid('own-today'))) ?? ''), await textOf(tid('own-today')))
await shoot('circuit-day-a-exercise')
await tab('dashboard'); await some(() => has('[data-home-hero]'))
check('A5. Home does not mark today done either', (await todayLook()) === 'today', await todayLook())
check('A6. Home says still to do, and its button starts the circuit', /Still to do/.test((await textOf('[data-home-hero]')) ?? '') && (await textOf(tid('home-start-own'))) === `Start ${NAME}`, await textOf(tid('home-start-own')))
await shoot('circuit-day-a-home')
check('A7. Home\'s Start opens it, with its Start and its moves', await tap(tid('home-start-own')) && !!(await some(() => has(tid('own-circuit-start')))) && (await ev(`document.querySelectorAll('[data-testid="own-circuit-station"]').length`)) === 5)

console.log('\nB. THE SCORE SHEET IS ON TOP\n')
await tap(tid('own-circuit-log')); await some(() => has(tid('circuit-score-sheet'))); await wait(500)
check('B1. "Log it without the timer": the sheet is the topmost thing on screen', (await onTop(tid('circuit-score-sheet'))) === 'top', await onTop(tid('circuit-score-sheet')))
await shoot('circuit-day-b-sheet')
await size(360, 740); await wait(500)
check('B2. and at 360x740', (await onTop(tid('circuit-score-sheet'))) === 'top', await onTop(tid('circuit-score-sheet')))
await shoot('circuit-day-b-sheet-360')
await size(390, 844); await wait(300)
await tapAt(`${q(tid('circuit-score-sheet'))}.querySelector('[data-slot="dialog-close"]')`)
check('B3. closing it leaves the workout open', !(await has(tid('circuit-score-sheet'))) && await has(tid('own-circuit-start')))

console.log('\nC. THE TIMER SAYS WHAT TO DO\n')
const MOVES = await ev(`[...document.querySelectorAll('[data-testid="own-circuit-station"]')].map(n => n.getAttribute('data-name'))`)
await tap(tid('own-circuit-start')); await some(() => has('[data-round-big]'))
check('C1. the get-ready count names the first move', (await textOf('[data-round-next]')) === `Next: ${MOVES[0]}`, await textOf('[data-round-next]'))
await skip(12)
check('C2. in work, the move is the big thing on screen', (await textOf('[data-round-move]')) === MOVES[0] && (await ev(`parseFloat(getComputedStyle(${q('[data-round-move]')}).fontSize)`)) >= 40, await textOf('[data-round-move]'))
check('C3. in whole rounds and moves, never "1 of 15"', /^Round 1 of 3 · move 1 of 5$/i.test((await textOf('[data-round-place]')) ?? '') && !/of 15/.test(await body()), await textOf('[data-round-place]'))
await shoot('circuit-day-c-work')
await skip(40)
check('C4. in the rest, the next move', (await textOf('[data-round-next]')) === `Next: ${MOVES[1]}` && !(await has('[data-round-move]')), await textOf('[data-round-next]'))
await size(360, 740); await wait(300); await shoot('circuit-day-c-rest-360'); await size(390, 844)
await skip(60 * 5)
check('C5. five moves on, round 2', /^Round 2 of 3 · move 2 of 5$/i.test((await textOf('[data-round-place]')) ?? ''), await textOf('[data-round-place]'))
await tapAt(`document.querySelector('button[aria-label^="Leave full screen"]')`); await some(() => has('[data-round-card]'))
check('C6. the card names the same move, and is not "Custom"', (await textOf('[data-round-card-move]'))?.includes(MOVES[1]) && !/Custom/.test((await textOf('[data-round-card]')) ?? ''), await textOf('[data-round-card]'))
await shoot('circuit-day-c-card')

console.log('\nD. ONE TAP AT THE END, AND IT IS DONE EVERYWHERE\n')
await skip(60 * 15)
await tapText('/^Log session$/'); await some(() => has(tid('circuit-score-sheet')))
check('D1. pre-filled: 3 rounds done', (await textOf(tid('score-rounds-value'))) === '3')
await tap(tid('score-save')); await some(async () => (await logs()).length > 0); await wait(800)
const one = await logs()
check('D2. one log, under its name', one.length === 1 && one[0].activity_name === NAME, one)
check('D3. no gym session is open', !(await sessionBar()))
await tab('exercise'); await some(() => has(tid('own-today-done')))
const doneRow = await textOf(tid('own-today-done'))
check('D4. Exercise: done, with the score, and no Start left for it', /done/i.test(doneRow ?? '') && /3 of 3 rounds/.test(doneRow ?? '') && !(await has(tid('own-today-start'))) && !(await has(tid('own-day-planned-start'))) && !/in progress/i.test(await body()), doneRow)
check('D5. now it is ticked', (await todayDot()) === 'done', await todayDot())
await tab('dashboard'); await some(async () => /3 of 3 rounds/.test((await textOf('[data-home-hero]')) ?? ''))
const homeD = await textOf('[data-home-hero]')
check('D6. Home: the score, and no "Hard" he never said', new RegExp(`${NAME} · 3 of 3 rounds · \\d+ min`).test(homeD ?? '') && !/Hard/.test(homeD ?? '') && (await todayLook()) === 'done' && !(await has(tid('home-start-own'))), homeD)
await shoot('circuit-day-d-home')

console.log('\nE. OPENED AGAIN: CHANGED, TOLD TO THE COACH, DELETED\n')
await tab('tools'); await tapText('/Session history/'); await some(() => has(tid('history-circuit-line')))
check('E1. history says the score', /3 of 3 rounds/.test((await textOf(tid('history-circuit-line'))) ?? '') && !/Hard|not finished/.test((await textOf(tid('history-cardio-day'))) ?? ''), await textOf(tid('history-cardio-day')))
// By its NAME, the big words he reads first: it was only the small line under it that opened (22 Dec 2026).
await tap(`${tid("history-cardio-day")} ${tid("history-heading")}`); await some(() => has(tid("circuit-history")))
const opened = await textOf(tid('circuit-history'))
check('E2. a tap on its name opens it, on its moves', MOVES.every(m => (opened ?? '').includes(m)), opened)
await shoot('circuit-day-e-history')
await tap(tid('circuit-score-change')); await some(() => has(tid('circuit-score-sheet'))); await wait(400)
check('E3. Change opens the saved score, on top', (await textOf(tid('score-rounds-value'))) === '3' && (await onTop(tid('circuit-score-sheet'))) === 'top')
await tapAt(`${q(tid('score-rounds'))}.querySelector('button[aria-label$="one less"]')`)
await tap(tid('score-save')); await wait(1500)
const changed = await logs()
check('E4. still one log and one score, both changed', changed.length === 1 && /^2 of 3 rounds/.test(changed[0].notes ?? '') && (await scores()).length === 1 && (await scores())[0].score.rounds === 2, { changed, s: await scores() })
await some(() => has(tid('circuit-history-said')))
check('E5. history says the new one', /2 of 3 rounds/.test((await textOf(tid('history-circuit-line'))) ?? ''), await textOf(tid('history-circuit-line')))
await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`); await wait(500)
await say('actually I only did 1 round')
const c1 = await card()
check('E6. told to the coach, it offers to CHANGE the score', /change your score/i.test(c1 ?? '') && /2 of 3 rounds to 1 of 3 rounds/.test(c1 ?? ''), c1)
const facts = await ev(`JSON.stringify(window.__sent[window.__sent.length - 1])`)
check('E7. and the coach was handed the score and the moves', /2 of 3 rounds/.test(facts ?? '') && /Circuit score, Today/.test(facts ?? '') && MOVES.every(m => (facts ?? '').includes(m)), String(facts).match(/Circuit score.{0,200}/)?.[0])
check('E8. and that today holds the circuit, not the session it replaced', /Today \(Wednesday\): [^\n]{0,120}in place of/.test(JSON.parse(facts).context?.days_around ?? JSON.stringify(JSON.parse(facts))), String(facts).match(/THE APP'S NEXT DAYS.{0,200}/)?.[0])
await tapText('/^Apply$/'); await wait(2500)
const after = await logs()
check('E9. applied: one log still, one score, 1 round', after.length === 1 && /^1 of 3 rounds/.test(after[0].notes ?? '') && (await scores()).length === 1, { after, n: (await scores()).length })
check('E9b. the receipt says it changed, and to what', /Score changed/.test(await body()) && /20-minute circuit ?1 of 3 rounds/.test((await body()).split('Score changed')[1] ?? ''), (await body()).split('Score changed')[1]?.slice(0, 80))
await shoot('circuit-day-e-coach')
await tab('exercise'); await tap(tid('own-today-done')); await some(() => has(tid('own-circuit-change')))
await tap(tid('own-circuit-change')); await some(() => has(tid('score-remove')))
await tap(tid('score-remove'))
check('E10. deleting asks first', /come(s)? off that day too/.test((await textOf(tid('score-remove-ask'))) ?? ''))
await shoot('circuit-day-e-delete')
await tap(tid('score-remove-yes')); await wait(1500)
check('E11. the log goes with the score', (await logs()).length === 0 && (await scores()).length === 0, { l: await logs(), s: await scores() })
await ev(`(() => { const b = ${q(tid('own-circuit-close'))} ?? ${q(tid('own-close'))}; b?.click() })()`); await wait(900)
check('E12. and the circuit is his to do again, today not ticked', !!(await some(() => has(tid('own-today-start')))) && (await some(async () => (await todayDot()) === 'due')), await todayDot())
}

if (on('F')) {
console.log('\nF. AN AMRAP AND A FOR TIME\n')
await boot('&clean')
await say("I'm in a hotel today, give me a 20 minute amrap")
await tapText('/^As well as it$/', '[data-testid="offer-buttons"] button'); await wait(1500)
await some(() => has(tid('start-circuit'))); await tapAt(`[...document.querySelectorAll('${tid('start-circuit')}')].pop()`); await some(() => has('[data-round-big]')); await skip(12)
check('F1. an AMRAP lists its moves with their targets', (await ev(`document.querySelectorAll('[data-round-moves] li').length`)) >= 3 && /\d+ reps/.test((await textOf('[data-round-moves]')) ?? ''), await textOf('[data-round-moves]'))
const before = await textOf('[data-round-count]')
await tap('[data-round-tally]'); await tap('[data-round-tally]')
check('F2. +1 round counts, where he can see it', before === '0 rounds' && (await textOf('[data-round-count]')) === '2 rounds', { before, after: await textOf('[data-round-count]') })
await shoot('circuit-day-f-amrap')
await size(360, 740); await wait(400)
const fits = await ev(`(() => { const l = ${q('[data-round-moves]')}.getBoundingClientRect(), t = ${q('[data-round-tally]')}.getBoundingClientRect(); const items = [...document.querySelectorAll('[data-round-moves] li')].pop().getBoundingClientRect(); const box = ${q('[data-round-big]')}.parentElement; return { last: Math.round(items.bottom), box: Math.round(box.getBoundingClientRect().bottom), scrolls: box.scrollHeight > box.clientHeight + 2, tally: Math.round(t.bottom), vh: innerHeight } })()`)
check('F3. all of it on a 360x740 screen, no scrolling', !fits.scrolls && fits.last <= fits.box, fits)
await shoot('circuit-day-f-amrap-360'); await size(390, 844)

await boot('&clean')
await say("I'm in a hotel today, give me 4 rounds for time")
check('F4. the offer carries no stopwatch button', !(await has(tid('start-timer'))) && /for time/i.test((await card()) ?? ''), await card())
await shoot('circuit-day-f-offer')
await tapText('/^As well as it$/', '[data-testid="offer-buttons"] button'); await wait(1500)
check('F5. nor once it is set up', !(await has(tid('start-timer'))))
await some(() => has(tid('start-circuit'))); await tapAt(`[...document.querySelectorAll('${tid('start-circuit')}')].pop()`); await some(() => has('[data-round-big]')); await skip(12)
check('F6. on the timer: rounds of 4, its moves, never "1 of 1"', (await textOf('[data-round-count]')) === '0 of 4 rounds' && (await has('[data-round-moves]')) && !/1 of 1\b/.test(await body()), await textOf('[data-round-big]'))
await shoot('circuit-day-f-fortime')
await tapText('/^Reset$/')
await tab('exercise')
await tap(tid('own-day-planned-start')); await tap(tid('own-circuit-log')); await some(() => has(tid('circuit-score-sheet')))
const dis = () => ev(`${q(tid('score-save'))}?.disabled`)
check('F7. by hand it claims nothing: no cap, and nothing to save yet', (await dis()) === true && !/You hit/.test((await textOf(tid('circuit-score-sheet'))) ?? ''), await textOf(tid('circuit-score-sheet')))
await tap(tid('score-hit-cap'))
check('F8. "Hit the cap" asks the rounds, and 0 does not save', (await dis()) === true && (await textOf(tid('score-rounds-value'))) === '0')
await tap(tid('score-finished-in'))
await type(`${tid('score-time')} input[aria-label="Minutes"]`, 11); await type(`${tid('score-time')} input[aria-label="Seconds"]`, 20)
await shoot('circuit-day-f-time')
await tap(tid('score-save')); await wait(1200)
check('F9. his time saves, and the minutes are his', (await logs()).length === 1 && /^11:20 ·/.test((await logs())[0].notes ?? '') && (await logs())[0].duration_minutes === 11, await logs())
}

if (on('GH')) {
console.log('\nG. A PAST DAY\n')
const PLAN = [{ id: 'plan-db', name: 'Dumbbell circuit', onDates: ['2026-09-09', TODAY], updatedAt: '2026-09-08T10:00:00.000Z', items: [
  { kind: 'cardio', key: 'c0', activity: 'Warm-up: march, arm circles', minutes: '5' },
  { kind: 'lift', key: 'l1', name: 'Dumbbell Curls', exerciseId: 'dumbbell-curls', sets: 3, reps: '40s', weight: '6', restSeconds: 90 },
  { kind: 'lift', key: 'l2', name: 'Push-Ups', exerciseId: 'push-ups', sets: 3, reps: '40s', weight: '', restSeconds: 90 }],
  circuit: { stations: 2, rounds: 3, workSeconds: 40, restSeconds: 20, names: ['Dumbbell Curls', 'Push-Ups'], kg: [6, null] } }]
await boot('&clean')
await ev(`localStorage.setItem('fitplan_own_plans_v1:${UID}', ${J(J(PLAN))})`)
await boot('', '#/tab/exercise'); await wait(1500)
await ev(`(() => { if (!window.__fakeDb.workout_sessions.some(r => r.id === 'ws-seen')) window.__fakeDb.workout_sessions.push({ id: 'ws-seen', profile_id: '${UID}', date: '2026-09-09', is_completed: true, split_type: 'training', felt: null }) })()`)
const curls = async () => (await db('exercise_set_logs')).filter(r => /Dumbbell Curls/.test(r.exercise_name) && r.session_id === 'ws-seen').map(r => [r.set_number, Number(r.weight_kg), !!r.circuit]).sort((a, b) => a[0] - b[0])
const was = await curls()
await tapAt(`document.querySelector('button[aria-label="Show the 7 days before"]')`); await wait(600)
await tapAt(`document.querySelector('[data-strip-date="2026-09-09"]')`); await wait(900)
await tap(tid('own-day-planned-start')); await some(() => has(tid('own-circuit')))
check('G1. a past day offers one way to log it, its score', (await has(tid('own-circuit-log'))) && !(await has(tid('own-save'))) && !(await has(tid('own-finish'))))
await tap(tid('own-circuit-log')); await some(() => has(tid('circuit-score-sheet'))); await wait(700)
check('G2. the sheet is on top there too', (await onTop(tid('circuit-score-sheet'))) === 'top', await onTop(tid('circuit-score-sheet')))
await tap(tid('score-stations-toggle')); await type(tid('score-station-value'), 12)
check('G2b. each station\'s whole name shows', await ev(`[...document.querySelectorAll('[data-testid="score-station"] > span:first-child')].every(e => e.scrollWidth <= e.clientWidth)`))
await shoot('circuit-day-g-past')
await tap(tid('score-save')); await some(() => has(tid('own-done-line'))); await wait(2000)
const now = await curls()
check('G3. his three real sets are untouched, the circuit\'s have numbers of their own', was.length === 3 && was.every(([n, kg]) => now.some(x => x[0] === n && x[1] === kg && !x[2])) && now.filter(x => x[2]).map(x => x[0]).join() === '101,102,103', { was, now })
const invented = (await db('exercise_set_logs')).filter(r => r.reps_completed === 40)
check('G4. no seconds written as reps, no sets he did not write down', invented.length === 0 && !(await db('exercise_set_logs')).some(r => /Push-Ups/.test(r.exercise_name) && r.session_id === 'ws-seen' && r.circuit), invented)
check('G5. they are that day\'s sets, not today\'s', (await db('exercise_set_logs')).filter(r => r.circuit).every(r => String(r.completed_at).startsWith('2026-09-09')), (await db('exercise_set_logs')).filter(r => r.circuit).map(r => r.completed_at))
check('G6. one log on that day', (await logs('2026-09-09')).length === 1 && (await logs()).length === 0)
await tap(tid('own-done-close'))
// TOLD TO THE COACH ABOUT THAT DAY: his sets follow his own three, never the circuit's 101 to 103.
await say('did Dumbbell Curls 2x10 at 8 kg on 2026-09-09', false)
await some(async () => (await curls()).length > now.length)
const told = await curls()
check('G7. two more told to the coach for that day are sets 4 and 5, never "104"', JSON.stringify(told.filter(x => !now.some(n => n[0] === x[0]))) === JSON.stringify([[4, 8, false], [5, 8, false]]), told)
await tab('exercise'); await wait(600)

console.log('\nH. A WEIGHT WRITTEN DOWN OPENS NO GYM SESSION\n')
await tapAt(`document.querySelector('button[aria-label="Show the next 7 days"], button[aria-label*="Today"]')`); await wait(500)
await tab('dashboard'); await tab('exercise'); await wait(600)
await tapAt(`document.querySelector('[data-strip-date="${TODAY}"]')`); await wait(700)
await tap(tid('own-day-planned-start')); await tap(tid('own-circuit-log')); await some(() => has(tid('circuit-score-sheet')))
await tap(tid('score-stations-toggle')); await type(tid('score-station-value'), 12)
await tap(tid('score-save')); await wait(2500)
await tap(tid('own-done-close')); await wait(600)
check('H1. the sets are in his history, marked as a circuit\'s', (await db('exercise_set_logs')).filter(r => r.circuit && String(r.completed_at).startsWith(TODAY)).length === 3, (await db('exercise_set_logs')).filter(r => r.circuit).map(r => [r.completed_at, r.set_number]))
check('H2. no "Session running" bar', !(await sessionBar()))
check('H3. the plan\'s session has not begun: Start is there, 0 sets', /^Start session$/.test((await textOf(tid('hero-start'))) ?? '') && !/in progress/i.test((await textOf('[data-exercise-hero]')) ?? ''), await textOf('[data-exercise-hero]'))
await tab('dashboard'); await wait(1500)
check('H4. nor on Home', !/of \d+ sets|Continue session/.test((await textOf('[data-home-hero]')) ?? ''), await textOf('[data-home-hero]'))
await tab('tools'); await tapText('/Session history/'); await some(() => has(tid('history-session')))
check('H5. history does not call the day "not finished"', !/not finished/.test((await ev(`document.querySelector('[data-testid="history-session"][data-date="${TODAY}"]')?.innerText`)) ?? 'not finished'), await ev(`document.querySelector('[data-testid="history-session"][data-date="${TODAY}"]')?.innerText`))
}

if (on('I')) {
console.log('\nI. THE PLAN\'S OWN EMOM AND CIRCUIT\n')
for (const [who, name, place] of [['enjoys-hiit', 'EMOM', /^Minute 1 of \d+$/i], ['enjoys-circuits', 'Circuit', /^Round 1 of \d+ · move 1 of \d+$/i]]) {
  await boot(`&clean&persona=${who}&plan-days-ago=9`)
  // The first day of week 2 that holds the format, whichever weekday the generator put it on.
  const on = await ev(`(() => { const w = window.__fakeDb.mesocycle_weeks.find(r => r.week_number === 2); let day = null; const walk = o => { if (!o || typeof o !== 'object' || day) return; if (o.day && o.recommendedCardio?.format?.kind) { day = [o.day, o.recommendedCardio.format]; return } for (const v of Object.values(o)) walk(v) }; walk(w); return day })()`)
  const DATE = { Monday: '2026-09-21', Tuesday: '2026-09-22', Wednesday: TODAY, Thursday: '2026-09-17', Friday: '2026-09-18', Saturday: '2026-09-19', Sunday: '2026-09-20' }[on?.[0]]
  if (DATE !== TODAY) { await ev(`(() => { window.__setToday(${J(DATE)}); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')) })()`); await skip(65); }
  await tab('exercise'); await some(() => has(tid('finisher-row')))
  const row = await textOf(tid('finisher-row'))
  check(`${name}1. the finisher says how to do it, and its Start is the round timer's`, (await has(tid('planned-rounds-start'))) && !(await has(tid('planned-timed-start'))) && !!(await textOf(tid('cardio-how'))), row)
  check(`${name}1b. the button's words fit inside it`, await ev(`(() => { const b = ${q(tid('planned-rounds-start'))}; return !!b && b.scrollWidth <= b.clientWidth && b.innerText.trim().startsWith('Start') })()`), await textOf(tid('planned-rounds-start')))
  await ev(`${q(tid('finisher-row'))}?.scrollIntoView({ block: 'center' })`); await shoot(`circuit-day-i-${who}-card`)
  await tap(tid('planned-rounds-start')); await some(() => has('[data-round-big]')); await skip(12)
  check(`${name}2. the timer names the plan's first station`, (await textOf('[data-round-move]'))?.startsWith(on?.[1]?.stations?.[0] ?? '?') && place.test((await textOf('[data-round-place]')) ?? ''), { move: await textOf('[data-round-move]'), place: await textOf('[data-round-place]') })
  if (name === 'EMOM') check('EMOM2b. with its reps, and what comes next', new RegExp(`${on[1].reps} reps`).test((await textOf('[data-round-move]')) ?? '') && (await textOf('[data-round-next]')) === `Next: ${on[1].stations[1]}`, await textOf('[data-round-big]'))
  await shoot(`circuit-day-i-${who}-timer`)
  await skip(60 * 60); await tapText('/^Log session$/'); await some(() => has(tid('circuit-score-sheet')))
  check(`${name}3. it ends on the score sheet, named "${name}"`, new RegExp(`^${name} · your score`).test((await textOf(tid('circuit-score-sheet'))) ?? ''), await textOf(tid('circuit-score-sheet')))
  await shoot(`circuit-day-i-${who}-sheet`)
  await tap(tid('score-save')); await wait(1500)
  await tab('exercise'); await some(async () => /✓|of \d+ (rounds|minutes)/.test((await textOf(tid('finisher-row'))) ?? ''))
  const said = await textOf(tid('finisher-row'))
  check(`${name}4. and the finisher reads done, with the score and no effort he never gave`, (name === 'EMOM' ? /\d+ of \d+ minutes · \d+ min/ : /\d+ of \d+ rounds · \d+ min/).test(said ?? '') && !/Hard/.test(((said ?? '').split(/\d+ of \d+ (?:rounds|minutes)/)[1]) ?? 'Hard') && !(await has(tid('planned-rounds-start'))), said)
}
}

if (on('J')) {
console.log('\nJ. A CIRCUIT HOLDING A LIFT THE PLAN HOLDS TOO\n')
const PRESS = 'Incline Dumbbell Press'
const BOTH = [{ id: 'plan-j', name: 'Dumbbell circuit', onDates: [TODAY], updatedAt: '2026-09-08T10:00:00.000Z', items: [
  { kind: 'lift', key: 'l1', name: PRESS, exerciseId: 'incline-dumbbell-press', sets: 3, reps: '40s', weight: '10', restSeconds: 90 },
  { kind: 'lift', key: 'l2', name: 'Push-Ups', exerciseId: 'push-ups', sets: 3, reps: '40s', weight: '', restSeconds: 90 }],
  circuit: { stations: 2, rounds: 3, workSeconds: 40, restSeconds: 20, names: [PRESS, 'Push-Ups'], kg: [10, null] } }]
await boot('&clean')
await ev(`localStorage.setItem('fitplan_own_plans_v1:${UID}', ${J(J(BOTH))})`)
await boot('', '#/tab/exercise'); await wait(1500)
await tap(tid('own-day-planned-start')); await tap(tid('own-circuit-log')); await some(() => has(tid('circuit-score-sheet')))
await tap(tid('score-stations-toggle')); await type(tid('score-station-value'), 20)
await tap(tid('score-save')); await wait(2000); await tap(tid('own-done-close')); await wait(800)
const press = async () => (await db('exercise_set_logs')).filter(r => r.exercise_name === PRESS && String(r.completed_at).startsWith(TODAY)).map(r => `${r.set_number}:${Number(r.weight_kg)}${r.circuit ? 'c' : ''}`).sort().join()
check('J1. the circuit logged its three light sets, in numbers no plan row has', (await press()) === '101:10c,102:10c,103:10c', await press())
await tap(tid('hero-start')); await wait(1500)
const count = async () => /(\d+) of (\d+) sets/.exec((await textOf('[data-exercise-hero]')) ?? '')?.[0] ?? null
check('J2. EXERCISE COUNTS NONE OF THEM', /^0 of \d+ sets$/.test((await count()) ?? ''), await count())
await tab('dashboard'); await wait(1200)
const homeCount = async () => /(\d+) of (\d+) sets/.exec((await textOf('[data-home-hero]')) ?? '')?.[0] ?? null
check('J3. and Home says the same', (await homeCount()) === (await (async () => { await tab('exercise'); await wait(600); return count() })()) , { home: await homeCount(), ex: await count() })
// ONE OF ITS SETS TAKEN OFF IN THE CHAT, THEN PUT BACK (the re-check, 22 Dec 2026): it came back as a set of the plan's press.
const marks = async () => (await scores())[0]?.circuitSets.map(m => m.setNumber).sort().join()
await say(`delete my last ${PRESS} set`); await tapText('/^Apply$/'); await some(async () => (await press()) === '101:10c,102:10c')
check('J3b. one circuit set comes off from the chat, off its score too', (await press()) === '101:10c,102:10c' && (await marks()) === '101,102', { p: await press(), m: await marks() })
await tapText('/^Undo$/'); await some(async () => (await press()).split(',').length === 3)
check('J3c. UNDO BRINGS IT BACK AS THE CIRCUIT\'S, on its score', (await press()) === '101:10c,102:10c,103:10c' && (await marks()) === '101,102,103', { p: await press(), m: await marks() })
await tab('dashboard'); await wait(1200)
const homeBack = await homeCount(); await tab('exercise'); await wait(900)
check('J3d. ...and still counts nowhere in the plan\'s session', /^0 of/.test((await count()) ?? '') && homeBack === (await count()), { ex: await count(), home: homeBack })
// His own press set, logged on its own row.
await tapAt(`[...document.querySelectorAll('*')].filter(e => e.children.length === 0 && e.textContent.trim() === ${J(PRESS)} && e.getBoundingClientRect().width > 0).pop()`); await wait(1000)
await type('#setgrid-weight-incline-dumbbell-press-s1', 20); await type('#setgrid-reps-incline-dumbbell-press-s1', 15)
await tapAt(`[...document.querySelectorAll('button')].filter(b => b.getAttribute('aria-label') === 'Save set 1' && b.getBoundingClientRect().width > 0).pop()`); await wait(1200)
check('J4. his own set lands beside them, and counts as one', (await press()) === '101:10c,102:10c,103:10c,1:20' && /^1 of \d+ sets$/.test((await count()) ?? ''), { p: await press(), c: await count() })
await shoot('circuit-day-j-exercise')
await tab('dashboard'); await wait(1200)
const homeNow = await homeCount(); await tab('exercise'); await wait(600)
check('J5. on Home too', homeNow === (await count()) && /^1 of/.test(homeNow ?? ''), { homeNow, ex: await count() })
await tap(tid('own-day-workout')); await wait(700); await tap(tid('own-circuit-change')); await some(() => has(tid('score-remove')))
await tap(tid('score-remove')); await tap(tid('score-remove-yes')); await wait(3000)
check('J6. DELETING THE SCORE TAKES ITS OWN SETS AND LEAVES HIS', (await press()) === '1:20' && (await scores()).length === 0, { p: await press(), n: (await scores()).length })
}

if (on('K')) {
console.log('\nK. ENDED BEFORE ONE WHOLE ROUND\n')
const FIVE = ['Push-Ups', 'Mountain Climbers', 'Glute Bridge', 'Plank', 'Shadow Boxing']
const PLAN5 = [{ id: 'plan-k', name: '15-minute circuit', onDates: [TODAY], updatedAt: '2026-09-08T10:00:00.000Z', items: FIVE.map((n, i) => ({ kind: 'lift', key: `k${i}`, name: n, exerciseId: n.toLowerCase().replace(/ /g, '-'), sets: 3, reps: '40s', weight: '', restSeconds: 20 })),
  circuit: { stations: 5, rounds: 3, workSeconds: 40, restSeconds: 20, names: FIVE } }]
await boot('&clean')
await ev(`localStorage.setItem('fitplan_own_plans_v1:${UID}', ${J(J(PLAN5))})`)
await boot('', '#/tab/exercise'); await wait(1500)
await tap(tid('own-day-planned-start')); await tap(tid('own-circuit-start')); await some(() => has('[data-round-big]'))
await skip(12); await skip(60); await skip(60); await skip(45)
await tapText('/^End and log$/'); await some(() => has(tid('circuit-score-sheet'))); await wait(400)
const open = await textOf(tid('circuit-score-sheet'))
check('K1. three moves of five: the sheet says what he did', (await textOf(tid('score-rounds-value'))) === '0' && (await textOf(tid('score-moves-value'))) === '3' && /3 of 5 moves/.test(open ?? ''), open)
check('K2. AND IT SAVES', (await ev(`!${q(tid('score-save'))}.disabled`)) === true)
await shoot('circuit-day-k-sheet')
await tap(tid('score-save')); await wait(1500)
check('K3. logged as what was done', (await logs()).length === 1 && /^3 of 5 moves ·/.test((await logs())[0].notes ?? ''), await logs())
const notes = await textOf(tid('cardio-extra-note'))
check('K4. Tools says it once, in plain words: no shorthand', /15-minute circuit · 3 of 5 moves · \d+ min/.test(notes ?? '') && !/40s on|effort not given/.test(await body()), notes)
await shoot('circuit-day-k-tools')
check('K5. the last round is said in rounds and moves', /3 rounds of 5 moves/.test((await textOf('[data-last-round-numbers]')) ?? ''), await textOf('[data-last-round-numbers]'))
// THE PHONE'S TEXT MADE LARGE: the words had been a column of single words, "rounds" under the Start button.
for (const [w, h, f] of [[360, 740, 20], [390, 844, 20], [360, 740, 16], [390, 844, 16]]) {
  await size(w, h); await ev(`document.documentElement.style.fontSize = '${f}px'`); await wait(300)
  await ev(`${q('[data-last-round]')}?.scrollIntoView({ block: 'center' })`); await wait(200)
  const t = await ev(`(() => { const box = ${q('[data-last-round]')}, b = box?.querySelector('[data-last-round-start]')?.getBoundingClientRect(); if (!b) return null; const edge = box.getBoundingClientRect()
    return [...box.querySelectorAll('[data-last-round-name], [data-last-round-numbers]')].map(e => { const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(); return { lines: new Set([...g.getClientRects()].map(x => Math.round(x.top))).size, under: r.left < b.right - 1 && r.right > b.left + 1 && r.top < b.bottom - 1 && r.bottom > b.top + 1, out: r.right > edge.right + 1 || b.right > edge.right + 1, below: b.top >= r.bottom } }) })()`)
  check(`K5b. "Last round" reads on two lines at most, clear of its Start (${f}px at ${w})`, t?.length === 2 && t.every(x => x.lines <= 2 && !x.under && !x.out), t)
  if (f === 16 && w === 390) check('K5c. ...and at the usual size Start stays beside it', t?.every(x => !x.below) === true, t)
  if (f === 20) await shoot(`circuit-day-k-last-round-${w}`)
}
await size(390, 844); await ev(`document.documentElement.style.fontSize = ''`)
await tab('exercise'); await wait(900)
const page = await body()
check('K6. Exercise says the score once and keeps the session on', (page.match(/3 of 5 moves/g) ?? []).length === 1 && /is still on for today/.test(page) && !/40s on|effort not given/.test(page), { n: (page.match(/3 of 5 moves/g) ?? []).length, note: await textOf(tid('cardio-extra-note')) })
await shoot('circuit-day-k-exercise')
}
await finish('verify:circuit-day PASSED')
