// ---------------------------------------------------------------------------
// HIS OWN WORKOUT ON THE WATCH, THE PHONE'S HALF, ON THE WHOLE APP AT 390px (builder WA1, 19 Dec 2026; his request
// "build watch support for home and hotel workouts"). app-boot.html boots App.tsx in the pretend phone app with a
// pretend watch link (as verify:watch-sets).
//   A. today's plan session swapped "instead" for his Hotel workout: the watch gets HIS workout, alone: its name, its
//      moves in order, bodyweight with no kg and a band move as "Band"; never the plan's session;
//   B. a set ticked on the watch is saved into his workout (its card on Exercise counts it), never onto the plan's
//      session; sent again, it is not saved twice; the watch is told it is saved;
//   C. a weight changed on the watch over his kit's ceiling is not saved, and the phone says why;
//   D. the watch's End finishes his workout;
//   E. "as well as": his workout put on today beside the plan's session goes after the plan's, each lift named for it;
//   F. a designed circuit goes as a Start (its key, shape and warm-up line), never as lifts;
//   G. waiting for a GP: nothing hard is sent, and a late Start from the watch runs nothing.
// WHAT THIS DOES NOT PROVE: anything on a watch, or the Bluetooth link itself (his phone and watch only).
// PORT 9694.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9694, page: 'app-boot.html', name: 'watch-own' })
const { send, ev, check, until, wait, go, clickAt, shoot, finish } = d
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__watchPublished = []
  window.__watchInbox = []
  window.__watchAccount = null
  window.__watchBridgeForTest = {
    publishToday: async json => { window.__watchPublished.push(json) },
    publishTimer: async json => { (window.__watchTimers = window.__watchTimers || []).push(json) },
    publishAccount: async json => { const o = JSON.parse(json); window.__watchAccount = o.signedIn ? o.account : null },
    drain: async () => { const e = window.__watchInbox.map(x => ({ ...x, account: window.__watchAccount })); window.__watchInbox = []; return e },
    peek: async () => window.__watchInbox.map(x => ({ ...x, account: window.__watchAccount })),
    ack: async ids => { window.__watchInbox = window.__watchInbox.filter(x => !(x && ids.includes(x.id))) },
    onWaiting: async cb => { window.__watchWake = cb; return () => {} },
    status: async () => ({ connected: true, name: 'Galaxy Watch7' }),
  }
` })
const PID = '00000000-0000-4000-8000-00000000b007'
const btn = re => `[...document.querySelectorAll('button')].find(b => ${re}.test((b.textContent || '').trim()))`
const lastSent = () => ev(`(() => { const p = window.__watchPublished; return p.length ? JSON.parse(p[p.length - 1]) : null })()`)
const ownStored = () => ev(`(() => { try { return JSON.parse(localStorage.getItem('fitplan_own_workouts_v1:${PID}') || '[]') } catch { return [] } })()`)
const fromWatch = events => ev(`(() => { window.__watchInbox = ${JSON.stringify(events)}; window.__watchWake && window.__watchWake() })()`)
const openExercise = async () => {
  check('the app is up', (await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)) === true)
  await wait(1500)
  if (await ev(`!!(${btn('/^Not now$/')})`)) { await clickAt(btn('/^Not now$/')); await wait(500) }
  await ev(`location.hash = '#/tab/exercise'`); await wait(2500)
}
const heroSets = () => ev(`(() => { const m = document.querySelector('[data-testid="hero-sets"]')?.textContent?.match(/(\\d+) of (\\d+) sets/); return m ? +m[1] : null })()`)

console.log('\n  A. A DAY SWAPPED "INSTEAD" FOR HIS HOTEL WORKOUT: THE WATCH GETS HIS WORKOUT, ALONE')
await go('&session-day=1&health=android&today-swapped&own-hotel')
await openExercise()
const a = await until(lastSent, v => !!v && v.title === 'Hotel workout', 40)
check('A1. the watch is sent his workout\'s name as today\'s', a?.title === 'Hotel workout', a?.title)
check('A2. ...his moves, in his order, and nothing of the plan\'s session', JSON.stringify(a?.exercises?.map(x => x.name)) === JSON.stringify(['Push-Ups', 'Dumbbell Bench Press', 'Band Pull-Aparts']) && a.exercises.every(x => /^own:plan-hotel:\d+$/.test(x.id)), a?.exercises?.map(x => [x.id, x.name]))
check('A3. ...each with his workout\'s own numbers: bodyweight shows no kg, the band move reads "Band", the dumbbells 20 kg to step',
  a?.exercises?.[0]?.load === 'BW' && a.exercises[0].kg == null && a.exercises[2].load === 'Band' && a.exercises[2].kg == null && a.exercises[1].kg === 20 && a.exercises[1].sets === 3 && a.exercises[1].reps === '8' && a.exercises[1].restSeconds === 90, a?.exercises)
check('A4. ...no plan cardio and nothing running yet', !a?.cardio && !a?.started, { cardio: a?.cardio, started: a?.started })
const heroBefore = await heroSets()
await shoot('watch-own-sent')

console.log('\n  B. A SET FROM THE WATCH IS SAVED INTO HIS WORKOUT')
const now = Date.now()
await fromWatch([{ id: 'own1', type: 'set', date: a?.date, exerciseId: 'own:plan-hotel:2', name: 'Dumbbell Bench Press', setNumber: 1, at: now }])
const st1 = await until(ownStored, v => Array.isArray(v) && v.some(w => w.planId === 'plan-hotel' && w.items?.[2]?.sets?.[0]?.done), 40)
const w1 = st1?.find(w => w.planId === 'plan-hotel')
check('B1. the set starts his workout on the phone (as its Start does) and saves on its own row, at its own weight', !!w1 && w1.mode === 'live' && w1.items[2].sets[0].done === true && w1.items[2].sets[0].weight === '20', w1?.items?.[2])
check('B2. ...his workout\'s card on Exercise says so', (await until(() => ev(`[...document.querySelectorAll('[data-testid="own-day-workout"]')].map(e => e.textContent).join('|')`), v => /Hotel workout/.test(v ?? '') && /in progress/i.test(v ?? ''), 30) ?? '').length > 0)
check('B3. ...never onto the plan\'s session (its count does not move)', (await heroSets()) === heroBefore, { before: heroBefore, after: await heroSets() })
const b = await until(lastSent, v => (v?.acked ?? []).includes('own1') && v.exercises?.[1]?.done === 1, 40)
check('B4. the watch is told it is saved, and its count for the row is 1; his workout is now running', (b?.acked ?? []).includes('own1') && b?.exercises?.[1]?.done === 1 && typeof b?.started === 'number', { acked: b?.acked, done: b?.exercises?.[1]?.done, started: b?.started })
await fromWatch([{ id: 'own1', type: 'set', date: a?.date, exerciseId: 'own:plan-hotel:2', name: 'Dumbbell Bench Press', setNumber: 1, at: now }])
await wait(2500)
const st2 = await ownStored()
check('B5. the same set sent again is not saved twice', (st2.find(w => w.planId === 'plan-hotel')?.items?.[2]?.sets ?? []).filter(s => s.done).length === 1)
// ANOTHER SET under a number that is taken is another set (it was thrown away as "already saved" until 23 Dec 2026).
await fromWatch([{ id: 'own1b', type: 'set', date: a?.date, exerciseId: 'own:plan-hotel:2', name: 'Dumbbell Bench Press', setNumber: 1, at: now + 1, saw: { reps: 7, kg: 20 } }])
const st2b = (await until(ownStored, v => v.find(w => w.planId === 'plan-hotel')?.items?.[2]?.sets?.[1]?.done, 40)).find(w => w.planId === 'plan-hotel')?.items?.[2]?.sets
check('B5b. ...and another set of the same number goes in the first open row, at the numbers he saw', st2b?.[1]?.done === true && st2b[1].reps === '7' && st2b[0].reps === '8' && !st2b[2].done, st2b)
await fromWatch([{ id: 'own2', type: 'set', date: a?.date, exerciseId: 'own:plan-hotel:1', name: 'Push-Ups', setNumber: 1, reps: 14, at: now + 2 }])
const st3 = await until(ownStored, v => v.find(w => w.planId === 'plan-hotel')?.items?.[1]?.sets?.[0]?.done, 40)
check('B6. a bodyweight set with his reps from the watch saves as he did it', st3?.find(w => w.planId === 'plan-hotel')?.items?.[1]?.sets?.[0]?.reps === '14', st3?.find(w => w.planId === 'plan-hotel')?.items?.[1])

console.log('\n  C. A WEIGHT OVER HIS KIT\'S CEILING FROM THE WATCH IS NOT SAVED, AND SAID')
await fromWatch([{ id: 'own3', type: 'set', date: a?.date, exerciseId: 'own:plan-hotel:2', name: 'Dumbbell Bench Press', setNumber: 2, kg: 400, at: now + 3 }])
const said = await until(() => ev(`document.querySelector('[data-testid="watch-sets-waiting"]')?.textContent ?? ''`), v => /400 kg is over/.test(v ?? ''), 40)
check('C1. the phone says the reason, in the plan\'s words', /From your watch: Dumbbell Bench Press: 400 kg is over [\d.]+ kg, the most your plan would ever give it with your kit/.test(said ?? ''), said)
check('C2. ...and nothing was saved for that set', !(await ownStored()).find(w => w.planId === 'plan-hotel')?.items?.[2]?.sets?.[2]?.done)
const inView = await ev(`(() => { const r = document.querySelector('[data-testid="watch-sets-waiting"]')?.getBoundingClientRect(); return !!r && r.height > 0 })()`)
check('C3. ...on screen, with Dismiss', inView && !!(await ev(`!!(${btn('/^Dismiss$/')})`)))
await shoot('watch-own-refused')
await clickAt(btn('/^Dismiss$/')); await wait(800)

const c4 = await lastSent()
check('C4. once his workout holds sets, the day still sends HIS workout (the swap stands, whatever the day now reads)', c4?.title === 'Hotel workout' && (c4.exercises ?? []).every(x => /^own:/.test(x.id)), c4?.title)
console.log('\n  D. THE WATCH\'S END FINISHES HIS WORKOUT')
await fromWatch([{ id: 'end1', type: 'lift-end', date: a?.date, startedAt: now - 60_000, endedAt: now + 4 }])
const st4 = await until(ownStored, v => !!v.find(w => w.planId === 'plan-hotel')?.finishedAtIso, 40)
check('D1. his workout is finished at the watch\'s end', !!st4?.find(w => w.planId === 'plan-hotel')?.finishedAtIso)
const dd = await until(lastSent, v => v?.finished === true && v.title === 'Hotel workout', 40)
await wait(3000)
const dd2 = await lastSent()
check('D2b. ...and it stays his finished workout: the plan\'s session never comes back to the watch that day', dd2?.title === 'Hotel workout' && dd2.finished === true && (dd2.exercises ?? []).every(x => /^own:/.test(x.id)), { title: dd2?.title, finished: dd2?.finished })
check('D2. ...the watch is told it is done, and it no longer reads as running', dd?.finished === true && !dd?.started, await lastSent())
check('D3. ...the plan\'s session was never started or finished by it', (await ev(`document.querySelector('[data-testid="hero-start"]') ? 'idle' : 'other'`)) !== null)

console.log('\n  E. "AS WELL AS": HIS WORKOUT GOES AFTER THE PLAN\'S SESSION')
// A fresh day for his workouts: what A to D wrote is that day's record, not this section's.
await ev(`localStorage.removeItem('fitplan_own_workouts_v1:${PID}')`)
await go('&session-day=1&health=android&own-hotel')
await openExercise()
const e = await until(lastSent, v => !!v && (v.exercises ?? []).some(x => x.part === 'Hotel workout'), 40)
const planNames = await ev(`[...document.querySelectorAll('[data-today-exercises] [data-exercise-name]')].map(r => r.dataset.exerciseName)`)
const names = e?.exercises?.map(x => x.name) ?? []
check('E1. the plan\'s session first, exactly as Exercise draws it, then his three moves', JSON.stringify(names.slice(0, planNames.length)) === JSON.stringify(planNames) && JSON.stringify(names.slice(planNames.length)) === JSON.stringify(['Push-Ups', 'Dumbbell Bench Press', 'Band Pull-Aparts']), { names, planNames })
check('E2. ...only his are named for his workout; the session keeps the plan\'s name', e.exercises.filter(x => x.part === 'Hotel workout').length === 3 && e.exercises.slice(0, planNames.length).every(x => !x.part) && e.title !== 'Hotel workout', e?.title)

console.log('\n  F. A DESIGNED CIRCUIT GOES AS A START')
await ev(`localStorage.removeItem('fitplan_own_workouts_v1:${PID}')`)
await go('&session-day=1&health=android&today-swapped&own-circuit')
await openExercise()
const f = await until(lastSent, v => !!v?.circuit, 40)
check('F1. his circuit is sent with the key the phone starts it by, its shape and the warm-up before Start', f?.circuit?.key === 'circuit:plan-circ' && f.circuit.line === '4 moves × 3 · 40s on, 20s off' && f.circuit.warmUp === 'Warm up first, 5 min', f?.circuit)
check('F2. ...never as lifts', (f?.exercises ?? []).length === 0, f?.exercises)
// The command's tap and arrival, on the real clock the phone's timer reads (as verify:watch-sets stamps them).
const tapped = Date.now()
await fromWatch([{ id: 'tc1', type: 'timer-cmd', cmd: 'start', kind: 'round', key: 'circuit:plan-circ', at: tapped, arrivedAt: tapped }])
const t = await until(() => ev(`(() => { const p = window.__watchTimers || []; return p.length ? JSON.parse(p[p.length - 1]) : null })()`), v => v?.kind === 'round' && v.running, 40)
check('F3. Start on the watch runs the PHONE\'s round timer at the design\'s numbers, named for the workout', t?.kind === 'round' && t.round?.rounds === 12 && t.round.workSeconds === 40 && t.round.restSeconds === 20 && t.name === '20-minute circuit', t)

console.log('\n  G. WAITING FOR A GP (gp-hold.ts): THE WATCH GETS NONE OF IT, AND A START FROM A WATCH STILL SHOWING IT RUNS NOTHING')
await ev(`localStorage.clear()`)
await go('&session-day=1&health=android&today-swapped&own-circuit&gp-held')
await openExercise()
const g = await until(lastSent, v => !!v, 40)
check('G1. no lift, no circuit and no cardio but a walk is sent', !!g && (g.exercises ?? []).length === 0 && !g.circuit && (!g.cardio || g.cardio.name === 'Walk'), g)
const late = Date.now()
await fromWatch([{ id: 'tc2', type: 'timer-cmd', cmd: 'start', kind: 'round', key: 'circuit:plan-circ', at: late, arrivedAt: late }, { id: 'tc3', type: 'lift-start', date: '2026-09-16', startedAt: late, arrivedAt: late }])
await wait(4000)
const run = await ev(`({ taken: window.__watchInbox.length, timer: JSON.parse(localStorage.getItem('fitplan_timers_v1:${PID}') || 'null')?.running ?? false, session: Object.entries(localStorage).some(([k, v]) => /active_session/.test(k) && /"status":"running"/.test(v)) })`)
check('G2. ...and its Start, sent late, runs no round and starts no session', run?.taken === 0 && !run.timer && !run.session, run)

await finish()
