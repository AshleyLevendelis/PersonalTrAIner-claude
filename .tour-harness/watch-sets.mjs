// ---------------------------------------------------------------------------
// THE WATCH APP, THE PHONE'S HALF, ON THE WHOLE APP AT 390px (27 Nov 2026; his vision: "On a weight workout see 'next
// exercise 3x10 bench press @100kg' then start rest from watch, start next set"; docs/plans/watch-app.md).
// app-boot.html boots App.tsx in the pretend phone app; the watch's link is a pretend one (window.__watchBridgeForTest)
// that records what the phone sends and hands over what the "watch" sent.
//   1. today's session is sent to the watch from the rows Exercise draws: the same names, in order, the same weight
//      the row prints;
//   2. sets ticked on the watch are saved by the rows' own ticks: the session counts them, at the row's weight, and
//      the watch is sent the new count;
//   3. a set the list cannot place is said, with Dismiss, never guessed;
//   4. the watch's heart rate shows live beside the gear;
//   5. (his "Adjust reps and weight", 27 Nov 2026) a set done differently on the watch is saved with HIS reps and
//      weight, through the row's own boxes; and "Undo set N" on the watch deletes that set from the list.
// WHAT THIS DOES NOT PROVE: anything on a watch, or the Bluetooth link itself (his phone and watch only).
// PORT 9677.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9677, page: 'app-boot.html', name: 'watch-sets' })
const { send, ev, check, until, wait, go, clickAt, shoot, finish } = d
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__watchPublished = []
  window.__watchInbox = []
  window.__watchAccountNotes = []
  window.__watchAccount = null
  window.__watchBridgeForTest = {
    publishToday: async json => { window.__watchPublished.push(json) },
    publishTimer: async json => { (window.__watchTimers = window.__watchTimers || []).push(json) },
    // LIKE THE REAL WATCH (the lead's review, 29 Nov 2026): it keeps the account the phone told it, and stamps each
    // event with it; an event that already names an account (another person's) keeps its own.
    publishAccount: async json => { window.__watchAccountNotes.push(json); const o = JSON.parse(json); window.__watchAccount = o.signedIn ? o.account : null },
    drain: async () => { const e = window.__watchInbox.map(x => (x && typeof x === 'object' && !('account' in x) ? { ...x, account: window.__watchAccount } : x)); window.__watchInbox = []; return e },
    // AS THE PHONE'S INBOX DOES SINCE 10 Dec 2026: read without taking, then taken off by id once applied.
    peek: async () => { window.__watchPeeks = (window.__watchPeeks || 0) + 1; return window.__watchInbox.map(x => (x && typeof x === 'object' && !('account' in x) ? { ...x, account: window.__watchAccount } : x)) },
    ack: async ids => { (window.__watchAcked = window.__watchAcked || []).push(...ids); window.__watchInbox = window.__watchInbox.filter(x => !(x && ids.includes(x.id))) },
    onWaiting: async cb => { window.__watchWake = cb; return () => {} },
    status: async () => ({ connected: true, name: 'Galaxy Watch7' }),
  }
` })
const btn = re => `[...document.querySelectorAll('button')].find(b => ${re}.test((b.textContent || '').trim()))`
const lastSent = () => ev(`(() => { const p = window.__watchPublished; return p.length ? JSON.parse(p[p.length - 1]) : null })()`)
const heroSets = () => ev(`(() => { const m = document.querySelector('[data-testid="hero-sets"]')?.textContent?.match(/(\\d+) of (\\d+) sets/); return m ? +m[1] : null })()`)

// seen-loaded: the loaded lifts were done before, so a set from the watch saves at the row's own weight (F8, 4 Dec 2026: a
// first session's next box is his to fill, and the watch's tick saved nothing).
// strength-week (11 Dec 2026): today in the plan's first Maximal Strength week, whose 4-6 squat builds up in three rows,
// as the warm-up section below needs (an 8-12 squat builds up in two since the build-up follows the work's intensity).
await go('&session-day=1&health=android&seen-loaded=1&strength-week=1')
check('0. the app is up', (await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)) === true)
await wait(1500)
if (await ev(`!!(${btn('/^Not now$/')})`)) { await clickAt(btn('/^Not now$/')); await wait(500) }
await ev(`location.hash = '#/tab/exercise'`); await wait(2500)
await clickAt(`document.querySelector('[data-testid="hero-start"]')`); await wait(1200)

console.log('\n  1. TODAY, SENT TO THE WATCH')
const sent = await until(lastSent, v => !!v, 40)
const rowNames = await ev(`[...document.querySelectorAll('[data-today-exercises] [data-exercise-name]')].map(r => r.dataset.exerciseName)`)
check('1a. the phone sends today\'s session to the watch', !!sent && typeof sent.date === 'string' && Array.isArray(sent.exercises), sent)
check('1b. the same exercises, in the order Exercise draws them', JSON.stringify(sent?.exercises?.map(x => x.name)) === JSON.stringify(rowNames), { sent: sent?.exercises?.map(x => x.name), rows: rowNames })
check('1c. the session\'s name as the card names it', !!sent?.title && (await ev(`document.body.innerText`)).includes(sent.title.split(' ')[0]), sent?.title)
const target = sent?.exercises?.find(x => /^\d+(\.\d+)? kg/.test(x.load) && x.done === 0 && x.sets >= 2) ?? null
check('1d. a loaded lift is sent as "sets × reps @ N kg" figures', !!target, sent?.exercises)
check('1e. with its rest', (target?.restSeconds ?? 0) > 0, target)
// The row's own figure: open it and read what its first tick would save.
const rowSel = `[...document.querySelectorAll('[data-today-exercises] [data-exercise-name]')].find(r => r.dataset.exerciseName === ${JSON.stringify(target?.name ?? '')})`
let rowWeight2 = null
const rowWeight = await (async () => {
  if (!(await ev(`!!${rowSel}?.querySelector('[data-set-tick]')`))) { await clickAt(`${rowSel}?.querySelector('[role="button"]')`); await wait(900) }
  const w = await ev(`${rowSel}?.querySelector('[data-set-tick="open"][data-next-set="Set 1"]')?.dataset.nextWeight ?? null`)
  // Set 2's own weight too: a strength week's sets climb (82.5, 90, 97.5), and each set saves at its own box's number.
  rowWeight2 = await ev(`${rowSel}?.querySelector('[data-set-tick="open"][data-next-set="Set 2"]')?.dataset.nextWeight ?? null`)
  await clickAt(`${rowSel}?.querySelector('[role="button"]')`); await wait(700) // closed again, so the watch has to open it
  return w
})()
check('1f. THE WEIGHT THE WATCH SHOWS IS THE ONE THE ROW WOULD SAVE', !!target && rowWeight != null && parseFloat(target.load) === parseFloat(rowWeight), { watch: target?.load, row: rowWeight })
check('1h. the week ahead rides with today: later dates only, each with its exercises', Array.isArray(sent?.days) && sent.days.length > 0 && sent.days.every(d => d.date > sent.date && d.exercises.length > 0), sent?.days?.map(d => [d.date, d.exercises.length]))
check('1g. ...sent as a number to step, with the implement\'s notch', !!target && target.kg === parseFloat(rowWeight) && target.step > 0, target)
await shoot('watch-sets-sent')

console.log('\n  5f. THE BUILD-UP GOES TO THE WATCH, AND COMES BACK AS WARM-UPS (his gym report, 1 Dec 2026: "the watch doesn\'t show warm up sets")')
const wuLift = sent?.exercises?.find(x => Array.isArray(x.warmups) && x.warmups.length >= 2 && x.done === 0) ?? null
check('5f. a lift with a build-up on the phone is sent with its warm-up rows', !!wuLift, sent?.exercises?.map(x => [x.name, x.warmups?.length ?? 0, x.done]))
const wuRowSel = `[...document.querySelectorAll('[data-today-exercises] [data-exercise-name]')].find(r => r.dataset.exerciseName === ${JSON.stringify(wuLift?.name ?? '')})`
const wuOpenedByUs = !(await ev(`!!${wuRowSel}?.querySelector('[data-set-tick]')`))
if (wuOpenedByUs) { await clickAt(`${wuRowSel}?.querySelector('[role="button"]')`); await wait(900) }
const phoneWu = await ev(`(() => { const r = ${wuRowSel}; return r ? [...r.querySelectorAll('[data-set-tick="open"]')].filter(t => /^Warm-up \\d/.test(t.dataset.nextSet || '')).map(t => ({ set: t.dataset.nextSet, kg: t.dataset.nextWeight, reps: t.dataset.nextReps })) : null })()`)
check('5g. ...the same rows the phone draws: as many, each its weight and reps, in order',
  !!wuLift && Array.isArray(phoneWu) && phoneWu.length === wuLift.warmups.length
  && phoneWu.every((t, i) => t.set === `Warm-up ${i + 1}` && Number(t.reps) === wuLift.warmups[i].reps && (wuLift.warmups[i].kg == null ? t.kg === 'BW' || t.kg === '' : Math.abs(Number(t.kg) - wuLift.warmups[i].kg) < 0.01)),
  { watch: wuLift?.warmups, phone: phoneWu })
check('5g2. ...none of them done yet, and the working sets untouched (none done)', wuLift?.warmupsDone === 0 && wuLift?.done === 0, wuLift)
// THE ROWS THE PHONE WILL SAVE, BY NAME (the lead's review M1, S1): the watch's build-up is read against the phone's own
// open "Warm-up N" ticks, number for number, after Set 1 is typed (the phone re-works the ladder) and after a warm-up is
// ticked out of order on the phone.
const phoneOpenWu = () => ev(`(() => { const r = ${wuRowSel}; return r ? [...r.querySelectorAll('[data-set-tick="open"]')].filter(t => /^Warm-up \\d/.test(t.dataset.nextSet || '')).map(t => ({ n: +t.dataset.nextSet.split(' ')[1], kg: t.dataset.nextWeight, reps: +t.dataset.nextReps })) : null })()`)
const sentWu = async () => (await lastSent())?.exercises?.find(x => x.id === wuLift?.id) ?? null
const sameByName = (watch, phone) => Array.isArray(phone) && Array.isArray(watch) && phone.length > 0
  && phone.length === watch.filter(w => !w.done).length
  && phone.every(t => { const w = watch.find(x => x.n === t.n && !x.done); return !!w && w.reps === t.reps && (w.kg == null ? t.kg === '' || t.kg === 'BW' : Math.abs(Number(t.kg) - w.kg) < 0.01) })
const typeBox = (id, v) => ev(`(() => { const el = document.getElementById(${JSON.stringify(id)}); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; if (!el) return false; set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input', { bubbles: true })); return true })()`)
const set1Box = await ev(`${wuRowSel}?.querySelector('[data-set-tick="open"][data-next-set="Set 1"]')?.dataset.nextWeightBox ?? null`)
const printed1 = Number(await ev(`${wuRowSel}?.querySelector('[data-set-tick="open"][data-next-set="Set 1"]')?.dataset.nextWeight ?? ''`)) || 60
const typed1 = printed1 + 20
check('5g3. setup: Set 1\'s weight box is on the phone', !!set1Box && (await typeBox(set1Box, String(typed1))) === true, set1Box)
const m1 = await until(async () => ({ watch: (await sentWu())?.warmups, set1Kg: (await sentWu())?.set1Kg, phone: await phoneOpenWu() }), v => v.set1Kg === typed1 && sameByName(v.watch, v.phone), 30)
check(`5g4. Set 1 typed at ${typed1} on the phone: the watch is sent the RE-WORKED rows the phone will save, by name (never the printed ladder), and Set 1 at ${typed1}`,
  m1.set1Kg === typed1 && sameByName(m1.watch, m1.phone) && JSON.stringify(m1.watch?.map(w => w.kg)) !== JSON.stringify(wuLift?.warmups?.map(w => w.kg)), { m1, printed: wuLift?.warmups })
await typeBox(set1Box, '')
const m1b = await until(async () => (await sentWu())?.warmups, v => JSON.stringify(v) === JSON.stringify(wuLift?.warmups), 30)
check('5g5. ...cleared again, the watch is back on the printed rows, Set 1 no longer sent', JSON.stringify(m1b) === JSON.stringify(wuLift?.warmups) && (await sentWu())?.set1Kg === undefined, m1b)
// Warm-up 2 ticked ALONE on the phone (S1): the watch is told row 2 is done by its number; 1 and 3 stay open.
await clickAt(`${wuRowSel}?.querySelector('[data-set-tick="open"][data-next-set="Warm-up 2"]')`)
const s1 = await until(async () => ({ watch: (await sentWu())?.warmups, phone: await phoneOpenWu() }), v => v.watch?.find(w => w.n === 2)?.done === true, 30)
check('5g6. Warm-up 2 ticked alone on the phone: the watch has row 2 done BY NUMBER, the others open, the same open rows as the phone\'s ticks',
  s1.watch?.find(w => w.n === 2)?.done === true && !s1.watch?.find(w => w.n === 1)?.done && sameByName(s1.watch, s1.phone) && !s1.phone?.some(t => t.n === 2), s1)
await clickAt(`${wuRowSel}?.querySelector('[role="button"]')`); await wait(700) // closed, so the watch's set has to open it
const before5f = await heroSets()
const nowW = Date.now()
const wuLogs = () => ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.session_id !== 'ws-seen').filter(r => r.exercise_name === ${JSON.stringify(wuLift?.name ?? '')}).map(r => ({ n: r.set_number, warm: !!r.is_warmup, kg: r.weight_kg, reps: r.reps_completed }))`)
await ev(`(() => { window.__watchInbox = ${JSON.stringify([
  { id: 'wu1', type: 'set', warmup: true, date: sent?.date, exerciseId: wuLift?.id, name: wuLift?.name, setNumber: 1, at: nowW },
  // Working set 1 logged and undone on the watch before the phone saw it: it goes, and warm-up 1 (same number) stays.
  { id: 'ws1', type: 'set', date: sent?.date, exerciseId: wuLift?.id, name: wuLift?.name, setNumber: 1, at: nowW + 0.2 },
  { id: 'wsu1', type: 'set-undo', date: sent?.date, exerciseId: wuLift?.id, name: wuLift?.name, setNumber: 1, at: nowW + 0.4 },
  { id: 'wu2', type: 'set', warmup: true, date: sent?.date, exerciseId: wuLift?.id, name: wuLift?.name, setNumber: 2, at: nowW + 1 },
])}; window.__watchWake && window.__watchWake() })()`)
const saved5f = await until(wuLogs, v => Array.isArray(v) && v.filter(r => r.warm).length === 2, 40)
check('5h. two warm-ups from the watch are saved by the row\'s own "Warm-up 1" and "Warm-up 2" ticks, AS WARM-UPS (an undone working set 1 beside them takes no warm-up with it)',
  Array.isArray(saved5f) && saved5f.filter(r => r.warm).map(r => r.n).sort().join(',') === '1,2', saved5f)
check('5h2. ...at the weights the phone\'s rows print (the phone\'s numbers)',
  !!wuLift && Array.isArray(saved5f) && saved5f.filter(r => r.warm).every(r => wuLift.warmups[r.n - 1]?.kg == null || Math.abs(r.kg - wuLift.warmups[r.n - 1].kg) < 0.01), { saved5f, watch: wuLift?.warmups })
check('5i. NEVER A WORKING SET: no working set of that lift is logged, and the session\'s set count does not move',
  Array.isArray(saved5f) && saved5f.every(r => r.warm) && before5f != null && (await heroSets()) === before5f, { saved5f, before5f, now: await heroSets() })
const resent5f = await until(lastSent, v => v?.exercises?.find(x => x.id === wuLift?.id)?.warmupsDone === 2, 30)
check('5j. the watch is sent the new count: 2 warm-ups done, still 0 working sets', resent5f?.exercises?.find(x => x.id === wuLift?.id)?.done === 0 && resent5f?.exercises?.find(x => x.id === wuLift?.id)?.warmupsDone === 2, resent5f?.exercises?.find(x => x.id === wuLift?.id))
const left5k = await until(() => ev(`JSON.stringify({ q: JSON.parse(localStorage.getItem('fitplan_watch_sets') || '[]'), said: document.querySelector('[data-testid="watch-sets-waiting"]')?.innerText ?? null })`).then(x => JSON.parse(x)), v => v.q.length === 0 && v.said === null, 20)
check('5k. nothing is left waiting or said', left5k.q.length === 0 && left5k.said === null, left5k)
await shoot('watch-sets-warmups')
// The rest of the build-up in one go (his "Log all N warm-ups", from the watch): the last one folds the build-up on the
// phone, which then draws no warm-up ticks, so the save is checked through the fold's own toggle.
// A CLOSED ROW WITH A FOLDED BUILD-UP (the lead's review S2): the watch's warm-up has to open the row's header AND the fold
// for one watch set. Folded by its own toggle, then the row closed.
await clickAt(`${wuRowSel}?.querySelector('[data-ramp-toggle="open"]')`); await wait(500)
const folded5l = await ev(`!!${wuRowSel}?.querySelector('[data-ramp-toggle="closed"]')`)
await clickAt(`${wuRowSel}?.querySelector('[role="button"]')`); await wait(700)
check('5k2. setup: the build-up folded by hand and the row closed (no ticks drawn)', folded5l === true && (await ev(`!${wuRowSel}?.querySelector('[data-set-tick]')`)) === true, folded5l)
const restWu = (wuLift?.warmups ?? []).slice(2).map((_, i) => ({ id: `wu${i + 3}`, type: 'set', warmup: true, date: sent?.date, exerciseId: wuLift?.id, name: wuLift?.name, setNumber: i + 3, at: nowW + 2 + i }))
// ONE warm-up ALONE into the closed row and folded build-up (the lead's review S2): a second watch set in the same batch
// would open the fold under its own name and hide a refusal of the first.
await ev(`(() => { window.__watchInbox = ${JSON.stringify(restWu.slice(0, 1))}; window.__watchWake && window.__watchWake() })()`)
const one5l = await until(wuLogs, v => Array.isArray(v) && v.some(r => r.warm && r.n === 3), 40)
check('5k3. one warm-up from the watch, alone, into a CLOSED row with a FOLDED build-up: the row and the fold are both opened for it and it is saved',
  Array.isArray(one5l) && one5l.some(r => r.warm && r.n === 3), one5l)
await ev(`(() => { window.__watchInbox = ${JSON.stringify(restWu.slice(1))}; window.__watchWake && window.__watchWake() })()`)
const all5l = await until(wuLogs, v => Array.isArray(v) && v.filter(r => r.warm).length === (wuLift?.warmups?.length ?? -1), 40)
const left5l = await until(() => ev(`JSON.stringify({ q: JSON.parse(localStorage.getItem('fitplan_watch_sets') || '[]').length, said: document.querySelector('[data-testid="watch-sets-waiting"]')?.innerText ?? null })`).then(x => JSON.parse(x)), v => v.q === 0 && v.said === null, 20)
check('5l. the rest of the build-up from the watch is all saved as warm-ups, the last one through the folded build-up, nothing left waiting',
  restWu.length >= 1 && Array.isArray(all5l) && all5l.filter(r => r.warm).length === wuLift.warmups.length && all5l.every(r => r.warm) && left5l.q === 0 && left5l.said === null, { all5l, left5l })

// A WARM-UP ADDED BY HAND on the phone (S1, S3): sent by its own number with no weight (the watch says "Weight by feel"),
// open, beside the saved ones.
if (!(await ev(`!!${wuRowSel}?.querySelector('[data-set-tick]')`))) { await clickAt(`${wuRowSel}?.querySelector('[role="button"]')`); await wait(700) }
if (await ev(`!!${wuRowSel}?.querySelector('[data-ramp-toggle="closed"]')`)) { await clickAt(`${wuRowSel}?.querySelector('[data-ramp-toggle="closed"]')`); await wait(500) }
await clickAt(`${wuRowSel}?.querySelector('[data-testid="add-warmup-set"]')`)
const extraN = (wuLift?.warmups?.length ?? 0) + 1
const s3 = await until(async () => ({ watch: (await sentWu())?.warmups, phone: await phoneOpenWu() }), v => v.watch?.length === extraN, 30)
check('5m. a warm-up added by hand on the phone goes to the watch by its own number, open and with no weight; the saved rows stay done; the same open rows as the phone',
  s3.watch?.length === extraN && s3.watch[extraN - 1]?.n === extraN && s3.watch[extraN - 1]?.kg === undefined && !s3.watch[extraN - 1]?.done
  && s3.watch.slice(0, -1).every(w => w.done) && sameByName(s3.watch, s3.phone), s3)

console.log('\n  2. SETS TICKED ON THE WATCH')
const before = await heroSets()
const now = Date.now()
await ev(`(() => { window.__watchInbox = ${JSON.stringify([
  { id: 'hr1', type: 'hr', samples: [[now - 2000, 128], [now - 1000, 131], [now, 133]] },
  { id: 'w1', type: 'set', date: sent?.date, exerciseId: target?.id, name: target?.name, setNumber: 1, at: now },
  { id: 'w2', type: 'set', date: sent?.date, exerciseId: target?.id, name: target?.name, setNumber: 2, at: now + 1 },
  { id: 'w3', type: 'set', date: sent?.date, exerciseId: 'nope', name: 'Not On The Plan', setNumber: 1, at: now + 2 },
])}; window.__watchWake && window.__watchWake() })()`)
const heart = await until(() => ev(`document.querySelector('[data-live-heart-corner]')?.getAttribute('data-live-heart') ?? null`), v => v === '133', 20)
check('2a. the watch\'s heart rate shows live beside the gear', heart === '133', heart)
const after = await until(heroSets, v => v === (before ?? 0) + 2, 40)
check('2b. both sets are saved: the session counts two more', before != null && after === before + 2, { before, after })
const ticks = await ev(`(() => { const r = ${rowSel}; return r ? [...r.querySelectorAll('[data-set-tick="saved"]')].map(t => t.getAttribute('aria-label')) : null })()`)
check('2c. by the row\'s own ticks: Set 1 and Set 2 of that lift', Array.isArray(ticks) && ticks.some(l => /^Set 1\b/.test(l)) && ticks.some(l => /^Set 2\b/.test(l)), ticks)
const rows = await ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.session_id !== 'ws-seen').filter(r => r.exercise_name === ${JSON.stringify(target?.name ?? '')} && !r.is_warmup).map(r => ({ n: r.set_number, kg: r.weight_kg }))`)
const local = await ev(`(() => { try { return JSON.stringify(Object.entries(localStorage).filter(([k]) => /set/i.test(k)).map(([, v]) => v)).includes(${JSON.stringify(target?.name ?? '')}) } catch { return false } })()`)
check('2d. saved at the weight each set\'s row prints (the phone\'s number, never the watch\'s)', rows.length === 2 && rows.every(r => Math.abs(r.kg - parseFloat(r.n === 1 ? rowWeight : (rowWeight2 ?? rowWeight))) < 0.01), { rows, rowWeight, rowWeight2, local })
const resent = await until(lastSent, v => v?.exercises?.find(x => x.name === target?.name)?.done === 2, 30)
check('2e. the watch is sent the new count', resent?.exercises?.find(x => x.name === target?.name)?.done === 2)
// THE WATCH IS TOLD WHERE THE PHONE IS (his gym report 27 Nov 2026: "the watch and phone disagree"): the lift and the
// reps of the phone's own Log set button ride with the session, so both name the same set.
const withNow = await until(lastSent, v => !!v?.now?.id, 30)
const dock = await ev(`[...document.querySelectorAll('button')].map(b => b.innerText.replace(/\\s+/g, ' ')).find(t => /^Log set \\d/.test(t)) ?? ''`)
const nowEx = withNow?.exercises?.find(x => x.id === withNow?.now?.id) ?? null
const dockReps = Number((/× (\d+)$/.exec(dock) ?? [])[1])
check('2f. the watch is sent the phone\'s next set: the lift its Log set button names, and its reps', !!nowEx && !!dock
  && dock.toLowerCase().includes(nowEx.name.split(' ').slice(-1)[0].toLowerCase().replace(/s$/, '')) && (withNow.now.reps === undefined ? !dockReps : withNow.now.reps === dockReps), { now: withNow?.now, name: nowEx?.name, dock })
await shoot('watch-sets-saved')

console.log('\n  3. A SET THE LIST CANNOT PLACE')
const said = await until(() => ev(`document.querySelector('[data-testid="watch-sets-waiting"]')?.innerText ?? null`), v => !!v, 20)
check('3a. said, never guessed', /From your watch: set 1 of Not On The Plan isn.t on today.s list\./.test(said ?? ''), said)
check('3b. only that one: the two saved sets are not listed', !!said && !!target && !said.includes(target.name))
// ONE TAP, ONCE THE PAGE HOLDS STILL (25 Dec 2026): right after a save the card above can still be growing, and on a busy
// machine the tap landed where Dismiss had been. Still one tap: a Dismiss that needs two must fail here.
const dismissAt = () => ev(`(() => { const b = [...document.querySelectorAll('[data-testid="watch-sets-waiting"] button')].find(b => /Dismiss/.test(b.textContent)); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return Math.round(r.left) + ',' + Math.round(r.top) })()`)
for (let i = 0, still = 0, was = null; i < 40 && still < 4; i++) { const at = await dismissAt(); still = at && at === was ? still + 1 : 0; was = at; await wait(150) }
await clickAt(`[...document.querySelectorAll('[data-testid="watch-sets-waiting"] button')].find(b => /Dismiss/.test(b.textContent))`)
await until(() => ev(`!document.querySelector('[data-testid="watch-sets-waiting"]')`), v => v === true, 20)
check('3c. Dismiss takes it away', !!said && (await ev(`!document.querySelector('[data-testid="watch-sets-waiting"]')`)) === true)
check('3d. and no more sets were saved by it', after != null && (await heroSets()) === after)

console.log('\n  3e. WHO IS SIGNED IN (the lead\'s review, 29 Nov 2026): the watch is told, and another account\'s set is dropped')
const note = await ev(`(() => { const n = window.__watchAccountNotes; return n.length ? JSON.parse(n[n.length - 1]) : null })()`)
check('3e1. the phone told the watch who is signed in: a tag, never the account id', !!note && note.signedIn === true && /^[0-9a-f]{16}$/.test(note.account ?? ''), note)
const beforeOther = await heroSets()
await ev(`(() => { window.__watchInbox = ${JSON.stringify([
  { id: 'wx', type: 'set', date: sent?.date, exerciseId: target?.id, name: target?.name, setNumber: 3, reps: 9, at: now + 5, account: 'ffffffffffffffff' },
])}; window.__watchWake && window.__watchWake() })()`)
await wait(3500)
check('3e2. a set stamped for another account is never saved here', beforeOther != null && (await heroSets()) === beforeOther && (await ev(`JSON.parse(localStorage.getItem('fitplan_watch_sets') || '[]').length`)) === 0, { beforeOther, now: await heroSets() })
// HIS REPORT 21 DEC 2026 (W9): another profile's set is KEPT for that profile (never confirmed away), and said here.
check('3e3. ...it stays waiting on the phone for its own profile, never taken off the inbox', (await ev(`window.__watchInbox.some(x => x && x.id === 'wx') && !(window.__watchAcked || []).includes('wx')`)) === true,
  await ev(`JSON.stringify({ inbox: window.__watchInbox.map(x => x && x.id), acked: window.__watchAcked || [] })`))
const heldSaid = await until(() => ev(`document.querySelector('[data-testid="watch-held-elsewhere"]')?.innerText ?? ''`), v => !!v, 20)
check('3e4. ...and Exercise says so: how many, whose, what to do', /Your watch has 1 set from another profile.s session on this phone, so it wasn.t saved to this one\. Open that profile today to save it\./.test(heldSaid ?? ''), heldSaid)
check('3e5. today\'s session sent to the watch names this profile (the watch stamps its sets with it)', (await lastSent())?.account === note?.account, { sent: (await lastSent())?.account, told: note?.account })
await shoot('watch-sets-held-elsewhere')
await ev(`(() => { window.__watchInbox = []; window.__watchWake && window.__watchWake() })()`)
check('3e6. once nothing waits for another profile, the line goes', (await until(() => ev(`!document.querySelector('[data-testid="watch-held-elsewhere"]')`), v => v === true, 20)) === true)
// ONE PERSON PER PHONE (his ruling 21 Dec 2026): the note names the login too; a set from ANOTHER LOGIN is taken off
// the inbox and saved nowhere, never waits, never said; the SAME login's other profile still waits, as 3e3-3e4.
check('3e7. the note to the watch names the login too: its own tag, never the profile\'s, never the login itself', /^[0-9a-f]{16}$/.test(note?.owner ?? '') && note.owner !== note.account, note)
const beforeLogin = await heroSets()
await ev(`(() => { window.__watchAcked = []; window.__watchInbox = ${JSON.stringify([
  { id: 'wl2', type: 'set', date: sent?.date, exerciseId: target?.id, name: target?.name, setNumber: 3, reps: 9, at: now + 6, account: 'ffffffffffffffff', owner: 'eeeeeeeeeeeeeeee' },
])}; window.__watchWake && window.__watchWake() })()`)
const goneL2 = await until(() => ev(`(window.__watchAcked || []).includes('wl2')`), v => v === true, 20)
check('3e8. HIS RULING: another login\'s set is taken off the inbox, never saved, never said as waiting',
  goneL2 === true && (await heroSets()) === beforeLogin && (await ev(`JSON.parse(localStorage.getItem('fitplan_watch_sets') || '[]').length`)) === 0
  && (await ev(`!document.querySelector('[data-testid="watch-held-elsewhere"]')`)) === true,
  await ev(`JSON.stringify({ inbox: window.__watchInbox.map(x => x && x.id), acked: window.__watchAcked || [] })`))
await ev(`(() => { window.__watchInbox = [${JSON.stringify({ id: 'wl1', type: 'set', date: sent?.date, exerciseId: target?.id, name: target?.name, setNumber: 3, reps: 9, at: now + 7, account: 'ffffffffffffffff' })}].map(x => ({ ...x, owner: ${JSON.stringify(note?.owner ?? '')} })); window.__watchWake && window.__watchWake() })()`)
const sameLogin = await until(() => ev(`document.querySelector('[data-testid="watch-held-elsewhere"]')?.innerText ?? ''`), v => !!v, 20)
check('3e9. ...the same login\'s other profile still waits and is said (W9 kept for the same login)',
  /Your watch has 1 set from another profile/.test(sameLogin ?? '') && (await ev(`!(window.__watchAcked || []).includes('wl1')`)) === true, sameLogin)
await ev(`(() => { window.__watchInbox = []; window.__watchWake && window.__watchWake() })()`)
await until(() => ev(`!document.querySelector('[data-testid="watch-held-elsewhere"]')`), v => v === true, 20)
// A SET THAT REACHED THE PHONE AFTER ITS DAY (W9): saved to that day since 23 Dec 2026 (verify:watch-joined); one
// that day's session does not hold is said, never dropped unsaid.
const yday = (() => { const t = new Date(`${sent?.date}T12:00:00`); t.setDate(t.getDate() - 1); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}` })()
await ev(`(() => { window.__watchInbox = ${JSON.stringify([{ id: 'wlate', type: 'set', date: '__Y__', exerciseId: 'x', name: 'Late Lift', setNumber: 2, at: 1 }]).replace('__Y__', yday)}; window.__watchWake && window.__watchWake() })()`)
const lateSaid = await until(() => ev(`document.querySelector('[data-testid="watch-late"]')?.innerText ?? ''`), v => /Late Lift/.test(v ?? ''), 20)
check('3f1. a set from an earlier day whose session does not hold it is said, with why and what to do, never dropped unsaid', /1 set from your watch wasn't saved \(Late Lift\): not in \w+day's session any more\. Tell the coach/.test(lateSaid ?? ''), lateSaid)
await shoot('watch-sets-late')
await clickAt(`[...document.querySelectorAll('[data-testid="watch-late"] button')].find(b => /Dismiss/.test(b.textContent))`)
check('3f2. ...and Dismiss takes it away', (await until(() => ev(`!document.querySelector('[data-testid="watch-late"]')`), v => v === true, 20)) === true)

console.log('\n  4. A SET DONE DIFFERENTLY ON THE WATCH (his "Adjust reps and weight")')
// A quarter-kilo figure (his report 3 Dec 2026: 91.25 could not be logged): the phone must save it exactly, unrounded.
const lighter = Math.max(0, parseFloat(rowWeight) - (target?.step ?? 2.5) - 0.25)
const before4 = await heroSets()
await ev(`(() => { window.__watchInbox = ${JSON.stringify([
  { id: 'w4', type: 'set', date: sent?.date, exerciseId: target?.id, name: target?.name, setNumber: 3, reps: 7, kg: 'LIGHTER', at: now + 10 },
]).replace('"LIGHTER"', String(lighter))}; window.__watchWake && window.__watchWake() })()`)
const after4 = await until(heroSets, v => v === (before4 ?? 0) + 1, 40)
const set3 = await until(() => ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.session_id !== 'ws-seen').filter(r => r.exercise_name === ${JSON.stringify(target?.name ?? '')} && !r.is_warmup && r.set_number === 3).map(r => ({ reps: r.reps_completed, kg: r.weight_kg }))[0] ?? null`), v => !!v, 30)
check('4a. the set is saved', before4 != null && after4 === before4 + 1, { before4, after4 })
check('4b. WITH HIS NUMBERS: 7 reps at the lighter weight, not the plan\'s, a quarter-kilo figure saved exactly as sent', set3?.reps === 7 && set3?.kg === lighter && lighter % 0.5 !== 0, { set3, lighter })
await shoot('watch-sets-his-numbers')

console.log('\n  4c. HOW DID THAT FEEL, ANSWERED ON THE WATCH (W-C 6)')
check('4c. the watch is told the phone will ask about this lift (a loaded lift with a number, an ordinary week)', target?.askEffort === true && target?.sets === 3, { askEffort: target?.askEffort, sets: target?.sets })
await ev(`(() => { window.__watchInbox = ${JSON.stringify([
  { id: 'fx1', type: 'lift-effort', date: sent?.date, exerciseId: target?.id, name: target?.name, effort: 'easy', at: now + 12 },
])}; window.__watchWake && window.__watchWake() })()`)
const felt = await until(() => ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.session_id !== 'ws-seen').filter(r => r.exercise_name === ${JSON.stringify(target?.name ?? '')} && !r.is_warmup && r.set_number === 3).map(r => r.rpe)[0] ?? null`), v => v === 5, 30)
check('4d. "Too easy" on the watch is saved where the phone\'s tap saves it: the last working set\'s effort (5), its button pressed on the phone',
  felt === 5 && (await ev(`!!document.querySelector('[data-exercise-name=${JSON.stringify(target?.name ?? '')}] [data-testid="lift-effort"] [data-effort="easy"][aria-pressed="true"]')`)) === true,
  { felt, q: await ev(`localStorage.getItem('fitplan_watch_sets')`), any: await ev(`document.querySelectorAll('[data-testid="lift-effort"]').length`), rows: await ev(`[...document.querySelectorAll('[data-exercise-name]')].map(r => r.dataset.exerciseName + ':' + !!r.querySelector('[data-set-tick]'))`), logs: await ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.session_id !== 'ws-seen').filter(r => r.exercise_name === ${JSON.stringify(target?.name ?? '')}).map(r => r.set_number + (r.is_warmup ? 'w' : '') + ':' + r.rpe)`) })
const feltSent = await until(async () => (await lastSent())?.exercises?.find(x => x.name === target?.name)?.felt ?? null, v => v === 'easy', 30)
check('4d2. the watch is sent the answer the phone now holds ("easy"), so it can say when its own has not landed', feltSent === 'easy', feltSent)
await ev(`(() => { window.__watchInbox = ${JSON.stringify([
  { id: 'fx2', type: 'lift-effort', date: sent?.date, exerciseId: target?.id, name: target?.name, effort: 'easy', at: now + 13 },
])}; window.__watchWake && window.__watchWake() })()`)
await wait(2500)
check('4e. the same answer sent again (a repeat from the watch) is not a second tap: it stays "Too easy", never taken back',
  (await ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.session_id !== 'ws-seen').filter(r => r.exercise_name === ${JSON.stringify(target?.name ?? '')} && !r.is_warmup && r.set_number === 3).map(r => r.rpe)[0] ?? null`)) === 5
  && (await ev(`JSON.parse(localStorage.getItem('fitplan_watch_sets') || '[]').filter(x => x.effort).length`)) === 0)
await ev(`(() => { window.__watchInbox = ${JSON.stringify([
  { id: 'fx3', type: 'lift-effort', date: sent?.date, exerciseId: target?.id, name: target?.name, effort: 'hard', at: now + 14 },
])}; window.__watchWake && window.__watchWake() })()`)
const changedFeel = await until(() => ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.session_id !== 'ws-seen').filter(r => r.exercise_name === ${JSON.stringify(target?.name ?? '')} && !r.is_warmup && r.set_number === 3).map(r => r.rpe)[0] ?? null`), v => v === 10, 30)
check('4f. a CHANGED answer from the watch ("Too hard" after "Too easy") replaces it, as a second tap on the phone would', changedFeel === 10, changedFeel)
await ev(`(() => { window.__watchInbox = ${JSON.stringify([
  { id: 'fx4', type: 'lift-effort', date: sent?.date, exerciseId: target?.id, name: target?.name, effort: 'right', at: now + 15 },
  { id: 'fx5', type: 'lift-effort', date: sent?.date, exerciseId: target?.id, name: target?.name, effort: 'easy', at: now + 16 },
])}; window.__watchWake && window.__watchWake() })()`)
const lastFeel = await until(() => ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.session_id !== 'ws-seen').filter(r => r.exercise_name === ${JSON.stringify(target?.name ?? '')} && !r.is_warmup && r.set_number === 3).map(r => r.rpe)[0] ?? null`), v => v === 5, 30)
const leftQueued = await until(() => ev(`JSON.parse(localStorage.getItem('fitplan_watch_sets') || '[]').filter(x => x.effort).length`), v => v === 0, 20)
check('4g. two answers arriving together: the LATER one stands ("Too easy"), the earlier one is never pressed over it, and neither is left waiting', lastFeel === 5 && leftQueued === 0, { lastFeel, leftQueued })

console.log('\n  5. UNDO ON THE WATCH')
await ev(`(() => { window.__watchInbox = ${JSON.stringify([
  { id: 'u3', type: 'set-undo', date: sent?.date, exerciseId: target?.id, name: target?.name, setNumber: 3, at: now + 20 },
])}; window.__watchWake && window.__watchWake() })()`)
const after5 = await until(heroSets, v => v === (after4 ?? 0) - 1, 40)
check('5a. the undone set comes off the list: the session counts one fewer', after4 != null && after5 === after4 - 1, { after4, after5 })
const gone = await until(() => ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.session_id !== 'ws-seen').some(r => r.exercise_name === ${JSON.stringify(target?.name ?? '')} && !r.is_warmup && r.set_number === 3)`), v => v === false, 20)
check('5b. ...and from the log itself', gone === false, gone)
check('5c. sets 1 and 2 are untouched', (await ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.session_id !== 'ws-seen').filter(r => r.exercise_name === ${JSON.stringify(target?.name ?? '')} && !r.is_warmup).length`)) === 2)
check('5d. nothing is left waiting or said', (await ev(`!document.querySelector('[data-testid="watch-sets-waiting"]')`)) === true)
// Logged and undone on the watch before the phone ever saw it: the two arrive together and nothing is saved.
const before6 = await heroSets()
await ev(`(() => { window.__watchInbox = ${JSON.stringify([
  { id: 'w5', type: 'set', date: sent?.date, exerciseId: target?.id, name: target?.name, setNumber: 3, reps: 5, at: now + 30 },
  { id: 'u5', type: 'set-undo', date: sent?.date, exerciseId: target?.id, name: target?.name, setNumber: 3, at: now + 31 },
])}; window.__watchWake && window.__watchWake() })()`)
await wait(3500)
check('5e. a set undone before the phone saw it is never saved, and nothing is left waiting', before6 != null && (await heroSets()) === before6 && (await ev(`JSON.parse(localStorage.getItem('fitplan_watch_sets') || '[]').length`)) === 0, { before6, now: await heroSets() })
await shoot('watch-sets-undone')

console.log('\n  5e2. AN ANSWER HELD BY A SET THAT NEEDS HIM IS SAID ON THE SCREEN (the lead\'s M5 follow-up)')
await ev(`(() => { window.__watchInbox = ${JSON.stringify([
  { id: 'nx1', type: 'set', date: sent?.date, exerciseId: 'nope', name: 'Not On The Plan', setNumber: 2, at: now + 35 },
  { id: 'nx2', type: 'lift-effort', date: sent?.date, exerciseId: 'nope', name: 'Not On The Plan', effort: 'easy', at: now + 36 },
])}; window.__watchWake && window.__watchWake() })()`)
const held = await until(() => ev(`document.querySelector('[data-testid="watch-sets-waiting"]')?.textContent ?? ''`), v => /Too easy.{0,4} for Not On The Plan didn.t save/.test(v), 30)
check('5e2. an answer stuck behind a set that cannot save is said on the phone ("Your watch\'s \'Too easy\' for ... didn\'t save"), never lost', /Too easy.{0,4} for Not On The Plan didn.t save/.test(held ?? ''), held)
await ev(`(() => { const raw = JSON.parse(localStorage.getItem('fitplan_watch_sets') || '[]').filter(x => x.name !== 'Not On The Plan'); localStorage.setItem('fitplan_watch_sets', JSON.stringify(raw)); window.dispatchEvent(new StorageEvent('storage')) })()`)
await until(() => ev(`[...document.querySelectorAll('[data-watch-set]')].filter(e => /Not On The Plan/.test(e.getAttribute('data-watch-set'))).length`), v => v === 0, 10)

console.log('\n  5f. AN ANSWER THAT ARRIVES BEFORE ITS LAST SET (the lead\'s M5, S1)')
// Set 3 is off the list (undone above), so the question is not drawn: the answer waits, queued, never lost.
await ev(`(() => { window.__watchInbox = ${JSON.stringify([
  { id: 'fx6', type: 'lift-effort', date: sent?.date, exerciseId: target?.id, name: target?.name, effort: 'right', at: now + 40 },
])}; window.__watchWake && window.__watchWake() })()`)
await wait(2500)
check('5f. with the lift\'s last set not saved, the question is not drawn and the answer waits in the queue (not dropped)',
  (await ev(`!!document.querySelector('[data-exercise-name=${JSON.stringify(target?.name ?? '')}] [data-testid="lift-effort"]')`)) === false
  && (await ev(`JSON.parse(localStorage.getItem('fitplan_watch_sets') || '[]').filter(x => x.effort === 'right').length`)) === 1)
// Then the set comes, in the same batch as a second look: the answer is pressed only after it is saved (S1).
await ev(`(() => { window.__watchInbox = ${JSON.stringify([
  { id: 'w7', type: 'set', date: sent?.date, exerciseId: target?.id, name: target?.name, setNumber: 3, reps: 6, at: now + 41 },
])}; window.__watchWake && window.__watchWake() })()`)
const lateFeel = await until(() => ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.session_id !== 'ws-seen').filter(r => r.exercise_name === ${JSON.stringify(target?.name ?? '')} && !r.is_warmup && r.set_number === 3).map(r => r.rpe)[0] ?? null`), v => v === 8, 40)
check('5g. ...and once the set is saved the answer lands on it ("About right", 8), pressed on the phone\'s own button, nothing left waiting',
  lateFeel === 8 && (await until(() => ev(`JSON.parse(localStorage.getItem('fitplan_watch_sets') || '[]').length`), v => v === 0, 20)) === 0, lateFeel)


console.log('\n  6. PLANNED CARDIO GOES TO THE WATCH (27 Nov 2026)')
// The week the GENERATOR builds with two cardio days (?cardio-day); its sessions are read off the payload, never written here.
await go('&cardio-day&health=android')
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
await wait(1500)
if (await ev(`!!(${btn('/^Not now$/')})`)) { await clickAt(btn('/^Not now$/')); await wait(500) }
await ev(`location.hash = '#/tab/exercise'`); await wait(3000)
const sentC = await until(lastSent, v => !!v && (!!v.cardio || (v.days ?? []).some(d => d.cardio)), 40)
const cardios = [...(sentC?.cardio ? [sentC.cardio] : []), ...((sentC?.days ?? []).filter(d => d.cardio).map(d => d.cardio))]
check('6a. the planned cardio sessions of the coming days are sent to the watch', cardios.length > 0, sentC)
check('6b. ...each with its rounds (work and rest) or its minutes, and the card\'s line', cardios.length > 0 && cardios.every(c => c.minutes > 0 && (c.rounds === 0 || (c.workSeconds > 0 && c.rounds >= 2)) && typeof c.line === 'string' && c.line.length > 0), cardios)
// The phone's own card for that date names the same session: open the day on the strip and read it.
const aheadDay = (sentC?.days ?? []).find(d => d.cardio)
if (aheadDay) { await clickAt(`document.querySelector('[data-strip-date="${aheadDay.date}"]')`); await wait(1200) }
const dayText = aheadDay ? await ev(`document.body.innerText`) : ''
check('6c. ...the same session the phone shows for that date, by name', !!aheadDay && dayText.includes(aheadDay.cardio.name), { day: aheadDay?.date, name: aheadDay?.cardio?.name })
check('6d. ...and the activity it is logged under is the plan\'s, which names it', !!aheadDay && aheadDay.cardio.activity.startsWith(aheadDay.cardio.name), aheadDay?.cardio)
await shoot('watch-sets-cardio')

console.log('\n  7. SETS WAITING, SAID ON HOME (27 Nov 2026)')
await go('&session-day=1&health=android&seen-loaded=1')
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
await wait(1500)
if (await ev(`!!(${btn('/^Not now$/')})`)) { await clickAt(btn('/^Not now$/')); await wait(500) }
// Section 1's lift, its set 3 (undone in section 5, so free): sent while he is on Home, where nothing saves it.
const last7 = sent
const lift7 = target ? { ...target, done: 2 } : null
const homeBefore = await ev(`!!document.querySelector('[data-testid="watch-sets-home"]')`)
const ev7 = { id: 'h7', type: 'set', date: last7?.date, exerciseId: lift7?.id, name: lift7?.name, setNumber: (lift7?.done ?? 0) + 1, at: now + 7 }
await ev(`(() => { window.__watchInbox = [${JSON.stringify(ev7)}]; window.__watchWake && window.__watchWake() })()`)
const homeLine = await until(() => ev(`document.querySelector('[data-testid="watch-sets-home"]')?.innerText ?? null`), v => !!v, 20)
check('7a. on Home, a set from the watch is said to be waiting (and nothing was said before)', homeBefore === false && /1 set from your watch is waiting/.test(homeLine ?? ''), { homeBefore, homeLine, lift7: lift7?.name })
await shoot('watch-sets-home-waiting')
await clickAt(`[...document.querySelectorAll('[data-testid="watch-sets-home"] button')].find(b => /Save them/.test(b.textContent))`)
const saved7 = await until(() => ev(`JSON.parse(localStorage.getItem('fitplan_watch_sets') || '[]').length`), v => v === 0, 40)
check('7b. "Save them" opens Exercise, which saves it: nothing is left waiting', saved7 === 0 && /#\/tab\/exercise/.test(await ev('location.hash')), { saved7, hash: await ev('location.hash') })

console.log('\n  7c. ENDED ON THE WATCH, FINISHED BY THE PHONE\'S OWN FINISH (his live session 4 Dec 2026; the lead\'s review S4-S6)')
// THE PHONE IN THE LOCKER: a set and the End arrive together while he is on Home; the app is then opened afresh
// (a cold open, the End kept on the phone); "Finish it" opens Exercise, which saves the set and runs ITS Finish.
const finishBtn = btn('/^Finish session$/')
await ev(`location.hash = '#/tab/exercise'`); await wait(2000)
if (!(await ev(`!!(${finishBtn})`))) { await clickAt(`document.querySelector('[data-testid="hero-start"]')`); await wait(1200) }
const runningBefore = await ev(`!!(${finishBtn})`)
const sentL = await lastSent()
const liftL = sentL?.exercises?.find(x => x.done < x.sets && x.id !== lift7?.id) ?? null
await ev(`location.hash = '#/tab/dashboard'`); await wait(1500)
const startedAt = now - 3_600_000
const endedAt = now + 1_000 // a past moment: section 2 read the clock minutes ago
await ev(`(() => { window.__watchInbox = [${JSON.stringify({ id: 'lk1', type: 'set', date: last7?.date, exerciseId: liftL?.id, name: liftL?.name, setNumber: (liftL?.done ?? 0) + 1, at: now + 50 })}, ${JSON.stringify({ id: 'le1', type: 'lift-end', date: last7?.date, startedAt, endedAt })}]; window.__watchWake && window.__watchWake() })()`)
const homeLine1 = await until(() => ev(`document.querySelector('[data-testid="watch-sets-home"]')?.innerText ?? null`), v => /Your watch ended your workout/.test(v ?? ''), 30)
check('7c. on Home: "Your watch ended your workout · 1 set to save", with "Finish it" (S6)', /Your watch ended your workout · 1 set to save/.test(homeLine1 ?? '') && /Finish it/.test(homeLine1 ?? ''), homeLine1)
const stillRunning = await ev(`Object.keys(localStorage).filter(k => k.startsWith('fitplan_active_session_v1:')).flatMap(k => Object.values(JSON.parse(localStorage.getItem(k) || '{}'))).filter(r => r && r.date === ${JSON.stringify(last7?.date ?? '')}).map(r => r.status)`)
check('7d. ...and nothing is finished while the watch\'s set is still to be saved', runningBefore === true && Array.isArray(stillRunning) && stillRunning.includes('running'), { runningBefore, stillRunning })
// A COLD OPEN: the app starts afresh, the End kept on the phone. THE PRETEND SERVER IS REBUILT BY A FRESH LOAD, where a
// real one keeps the day's session row: the phone's remembered id for that row is forgotten with it, so the set saved
// after the open lands on a row the server holds and Finish reads the sets as a phone does (the round-18 trial merge,
// 5 Dec 2026: Finish with "nothing logged" now leaves the day open, so a set on a vanished row read as no workout).
await ev(`localStorage.removeItem('fitplan_setlog_sessions_v1')`)
await go('&session-day=1&health=android&seen-loaded=1')
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
await wait(1500)
if (await ev(`!!(${btn('/^Not now$/')})`)) { await clickAt(btn('/^Not now$/')); await wait(500) }
const homeLine2 = await until(() => ev(`document.querySelector('[data-testid="watch-sets-home"]')?.innerText ?? null`), v => /Your watch ended/.test(v ?? ''), 30)
check('7e. after a cold open the End is still kept, and said', /Your watch ended your workout/.test(homeLine2 ?? ''), homeLine2)
await clickAt(`[...document.querySelectorAll('[data-testid="watch-sets-home"] button')].find(b => /Finish it/.test(b.textContent))`)
const finishAsked = await until(() => ev(`!!document.querySelector('[data-testid="finish-check"]')`), v => v === true, 60)
const setSaved = await ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.session_id !== 'ws-seen').some(r => r.exercise_name === ${JSON.stringify(liftL?.name ?? '')} && r.set_number === ${(liftL?.done ?? 0) + 1} && !r.is_warmup)`)
check('7f. "Finish it" opens Exercise, which saves the watch\'s set FIRST, then asks its own "sets left?" question (S5), never silent', finishAsked === true && setSaved === true, { finishAsked, setSaved, lift: liftL?.name })
await shoot('watch-sets-finish-asks')
await clickAt(`document.querySelector('[data-testid="finish-anyway"]')`)
const doneHero = await until(() => ev(`document.querySelector('[data-testid="hero-status"]')?.textContent ?? null`), v => v === 'Done', 40)
const closedFin = await ev(`Object.keys(localStorage).filter(k => k.startsWith('fitplan_active_session_v1:')).flatMap(k => Object.values(JSON.parse(localStorage.getItem(k) || '{}'))).filter(r => r && r.date === ${JSON.stringify(last7?.date ?? '')}).map(r => [r.status, r.finishedAtIso])`)
check('7g. its own Finish: the day reads Done, Finish session gone, finished at the WATCH\'s end time, not when the message came',
  doneHero === 'Done' && !(await ev(`!!(${finishBtn})`)) && Array.isArray(closedFin) && closedFin.some(([st, at]) => st === 'finished' && Math.abs(Date.parse(at) - endedAt) < 2000), { doneHero, closedFin, endedAt: new Date(endedAt).toISOString() })
// THE FINISH'S OWN SHEET: the session's summary, as after a tap on Finish (the set saved after the cold open is read
// back, see above), never "Nothing logged".
const sheet = await until(() => ev(`[...document.querySelectorAll('[role="dialog"]')].map(d => d.innerText).find(t => /Session complete|Session saved|Nothing logged/.test(t)) ?? null`), v => !!v, 20)
check('7h. ...and the Finish\'s own result sheet opens, as after a tap on Finish: the session\'s summary (not "Nothing logged", not the "sets left?" question)', !!sheet && !/Nothing logged/.test(sheet) && !(await ev(`!!document.querySelector('[data-testid="finish-check"]')`)), (sheet ?? '').slice(0, 80))
const finishedNote = await until(lastSent, v => v?.finished === true, 30)
check('7i. the phone tells the watch the session is finished; nothing is left waiting to finish', finishedNote?.finished === true && (await ev(`localStorage.getItem('fitplan_watch_finish')`)) === null, finishedNote?.finished)
await shoot('watch-sets-finished-from-watch')

console.log('\n  8. A WALK\'S ROUTE (his request 28 Nov 2026, "map out your journey"; his ruling "Save the route")')
await go('&session-day=1&health=android&seen-loaded=1')
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
await wait(1500)
if (await ev(`!!(${btn('/^Not now$/')})`)) { await clickAt(btn('/^Not now$/')); await wait(500) }
// The walk starts at 07:00 on the harness's own day (the date the phone sent the watch in section 1).
const day8 = last7?.date ?? sent?.date
const start8 = Date.parse(`${day8}T07:00:00`)
// A loop of about 1.2 km: north, east, south, back west, a point every 25 m or so.
const loop = []
for (let i = 0; i <= 12; i++) loop.push([51.5 + i * 0.00025, -0.12])
for (let i = 1; i <= 12; i++) loop.push([51.503, -0.12 + i * 0.0004])
for (let i = 1; i <= 12; i++) loop.push([51.503 - i * 0.00025, -0.1152])
for (let i = 1; i <= 11; i++) loop.push([51.5, -0.1152 - i * 0.0004])
const pts8 = loop.map((p, i) => [start8 + i * 15_000, +p[0].toFixed(5), +p[1].toFixed(5)])
const events8 = [
  { id: 'r8a', type: 'route', activity: 'Walk', startedAt: start8, date: day8, points: pts8.slice(0, 25) },
  { id: 'r8b', type: 'route', activity: 'Walk', startedAt: start8, date: day8, points: pts8.slice(25) },
  { id: 'c8', type: 'cardio-end', activity: 'Walk', startedAt: start8, endedAt: start8 + 12 * 60_000, effort: 'easy', steps: 1600, distanceM: 1200, kcal: 60, avgBpm: 104, maxBpm: 118 },
]
await ev(`(() => { window.__watchInbox = ${JSON.stringify(events8)}; window.__watchWake && window.__watchWake() })()`)
await wait(2000)
await ev(`location.hash = '#/tab/exercise'`); await wait(2500)
const map8 = await until(() => ev(`(() => { const m = document.querySelector('[data-testid="route-map"]'); if (!m) return null; m.scrollIntoView({ block: 'center' }); const line = m.querySelector('[data-testid="route-line"]'); return { pts: (line?.getAttribute('points') || '').trim().split(/\\s+/).length, km: m.querySelector('[data-testid="route-km"]')?.textContent, start: !!m.querySelector('[data-testid="route-start"]'), end: !!m.querySelector('[data-testid="route-end"]'), w: m.getBoundingClientRect().width } })()`), v => !!v, 40)
check('8a. the walk logged from the watch shows its route under it, the whole line, start and finish marked', !!map8 && map8.pts === pts8.length && map8.start && map8.end && map8.w > 200, map8)
// The loop: 333 m north, 332 m east, 333 m south, 305 m west (longitude shrinks by cos 51.5°): 1.30 km.
const streets8 = await ev(`(() => { const m = document.querySelector('[data-testid="route-map"]'); if (!m) return null; const imgs = [...m.querySelectorAll('[data-testid="route-streets"] image')].map(i => i.getAttribute('href')); const kids = [...m.querySelector('svg').children].map(k => k.getAttribute('data-testid') || k.tagName); const credit = m.querySelector('[data-testid="route-credit"]'); const r = credit?.getBoundingClientRect(); return { imgs, under: kids.indexOf('route-streets') < kids.indexOf('route-line'), credit: credit?.textContent, creditH: r?.height ?? 0 } })()`)
// THE STREETS (his ruling 28 Nov 2026, "Streets, OpenStreetMap"). This machine cannot reach OpenStreetMap, so the squares
// are checked by what they ask for; the picture shows them blank.
check('8a2. under the line, OpenStreetMap squares asked for by grid place only, with the map\'s credit to tap',
  !!streets8 && streets8.imgs.length > 0 && streets8.imgs.every(u => /^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/.test(u))
  && streets8.under && streets8.credit === '© OpenStreetMap contributors' && streets8.creditH >= 44, streets8)
check('8b. ...with its length along the route (1.30 km)', /Route · 1\.30 km/.test(map8?.km ?? ''), map8?.km)
await wait(400)
await shoot('watch-sets-route')
const saved8 = await ev(`(() => { try { return JSON.parse(localStorage.getItem('fitplan_routes_v1') || '[]').length } catch { return -1 } })()`)
await clickAt(`document.querySelector('[data-testid="route-delete"]')`)
const gone8 = await until(() => ev(`!document.querySelector('[data-testid="route-map"]')`), v => v === true, 30)
const walkStill = await ev(`[...document.querySelectorAll('[data-testid="cardio-readback"]')].some(r => /Walk/.test(r.textContent || ''))`)
check('8c. "Delete route" takes the route away and leaves the walk logged', saved8 === 1 && gone8 === true && walkStill === true, { saved8, gone8, walkStill })

console.log('\n  9. A WALK PAUSED ON THE WATCH (B11, the lead\'s review S4): the time moving is logged, the pause left out')
const logRow = name => ev(`JSON.stringify((window.__fakeDb?.cardio_logs ?? []).filter(r => r.activity_name === ${JSON.stringify(name)}).map(r => ({ min: r.duration_minutes, avg: r.avg_heart_rate ?? null, max: r.max_heart_rate ?? null, started: r.started_at, done: r.completed_at ?? null })))`).then(x => JSON.parse(x ?? '[]'))
check('9a. an older watch\'s End (no time moving, no pauses) is read as before: the 12-minute walk is 12 minutes', (await logRow('Walk')).some(r => r.min === 12), await logRow('Walk'))
const start9 = Date.parse(`${day8}T09:00:00`)
const events9 = [
  { id: 'c9', type: 'cardio-end', activity: 'Jog', startedAt: start9, endedAt: start9 + 20 * 60_000, movingMs: 15 * 60_000, pauses: [[start9 + 5 * 60_000, start9 + 10 * 60_000]], effort: 'steady', avgBpm: 131, maxBpm: 149 },
]
await ev(`(() => { window.__watchInbox = ${JSON.stringify(events9)}; window.__watchWake && window.__watchWake() })()`)
const jog9 = await until(() => logRow('Jog'), v => Array.isArray(v) && v.length > 0, 40)
check('9b. a 20-minute jog with 5 minutes paused is logged as 15 minutes', jog9?.[0]?.min === 15, jog9)
check('9c. ...with the watch\'s own heart rate (which leaves the pause out), never the phone\'s readings across it', jog9?.[0]?.avg === 131 && jog9?.[0]?.max === 149, jog9)
check('9d. ...and it ended at the real End, not 5 minutes early', !!jog9?.[0]?.done && Math.abs(Date.parse(jog9[0].done) - (start9 + 20 * 60_000)) < 60_000, jog9)

console.log('\n  10. THE PHONE\'S TIMER GOES TO THE WATCH (his report, 1 Dec 2026: "you can\'t see that timer on the watch")')
await go('&session-day=1&health=android&seen-loaded=1')
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
await wait(1500)
if (await ev(`!!(${btn('/^Not now$/')})`)) { await clickAt(btn('/^Not now$/')); await wait(500) }
await ev(`location.hash = '#/tab/tools'`); await wait(2500)
const lastTimer = () => ev(`(() => { const p = window.__watchTimers || []; return p.length ? JSON.parse(p[p.length - 1]) : null })()`)
const phoneRecord = () => ev(`(() => { const k = Object.keys(localStorage).find(x => x.startsWith('fitplan_timers_v1:')); return k ? JSON.parse(localStorage.getItem(k)) : null })()`)
// The Round tile opens the setup sheet; its Start runs the protocol shown.
await ev(`(() => { const b = document.querySelector('[data-timer-choice="round"]'); if (b) b.click(); return !!b })()`)
await wait(900)
await ev(`(() => { const b = document.querySelector('[data-round-sheet-start]') || document.querySelector('[data-round-card-start]'); if (b) b.click(); return !!b })()`)
await wait(900)
const t1 = await until(lastTimer, v => v?.kind === 'round' && v.running === true, 30)
const rec1 = await phoneRecord()
check('10a. starting the round timer on Tools sends the watch the running round', t1?.kind === 'round' && t1.running === true, t1)
check('10b. ONE CLOCK: the anchor is the phone record\'s own start, and the plan its own rounds, work, rest and get-ready',
  !!t1 && !!rec1?.startedAtIso && t1.startedAt === Date.parse(rec1.startedAtIso) && t1.round?.rounds === rec1.roundConfig?.rounds && t1.round?.workSeconds === rec1.roundConfig?.workSeconds
  && t1.round?.restSeconds === rec1.roundConfig?.restSeconds && t1.round?.leadInSeconds === (rec1.roundConfig?.leadInSeconds ?? 0), { t1, rec: rec1?.roundConfig, anchor: rec1?.startedAtIso })
await wait(2500)
const sentWhileRunning = await ev(`(window.__watchTimers || []).length`)
await wait(2500)
check('10c. nothing is sent tick by tick while it runs (the watch works the clock out itself)', (await ev(`(window.__watchTimers || []).length`)) === sentWhileRunning, sentWhileRunning)
await clickAt(`document.querySelector('[data-round-card-primary]')`)
const t2 = await until(lastTimer, v => v?.running === false, 30)
const rec2 = await phoneRecord()
check('10d. Pause on the phone: the watch is sent the round held where it stopped', t2?.kind === 'round' && t2.running === false && t2.startedAt === null && t2.elapsedMs === rec2?.accumulatedMs && t2.elapsedMs > 0, { t2, acc: rec2?.accumulatedMs })
await clickAt(`document.querySelector('[data-round-card-primary]')`)
const t3 = await until(lastTimer, v => v?.running === true && v.startedAt !== t1?.startedAt, 30)
const rec3 = await phoneRecord()
check('10e. Resume: running again from the re-anchored start, the same moment the phone uses', t3?.running === true && !!rec3?.startedAtIso && t3.startedAt === Date.parse(rec3.startedAtIso), { t3, anchor: rec3?.startedAtIso })
await shoot('watch-sets-phone-timer')
await clickAt(`[...document.querySelectorAll('[data-round-card] button, [data-tour="toolstimer"] button')].find(b => /^Reset$/.test((b.textContent || '').trim()))`)
const t4 = await until(lastTimer, v => v?.kind === 'off', 30)
check('10f. Reset on the phone takes it off the watch ("off")', t4?.kind === 'off', t4)

console.log('\n  10g. TIMERS STARTED FROM THE WATCH (his words, 3 Dec 2026: "I want to be able to start timers from the watch")')
check('10g. the phone sends the watch its own presets with the timer note (his round setups and the countdown chips)',
  Array.isArray(t4?.presets?.rounds) && t4.presets.rounds.some(r => r.key === 'tabata') && t4.presets.countdownMinutes?.includes(5), t4?.presets)
// WHEN A WATCH EVENT IS STAMPED. The app judges a command's age against its own clock (a real one), so the stamp has
// to be "now", not the harness's fixed day: one reading at the start of section 10 and the time elapsed since it, the
// stopwatch shape test:harness-clock allows. No check here depends on which day it is.
const t10 = Date.now()
const stamp = (offsetMs = 0) => t10 + (Date.now() - t10) + offsetMs
// A control names the timer it was tapped on (the lead's review W1), worked out from the note as the watch does.
const aim = n => `${n?.kind}:${n?.running ? 'r' + n.startedAt : 'p' + (n?.elapsedMs ?? 0)}`
// The phone's WatchInbox stamps each timer command with when it reached the phone (arrivedAt); this page has no native
// inbox, so a command not given one is stamped as it is handed over.
const fromWatch = async evsIn => { const evs = evsIn.map(e => e.type === 'timer-cmd' && e.arrivedAt == null ? { ...e, arrivedAt: stamp() } : e); await ev(`(() => { window.__watchInbox = ${JSON.stringify(evs)}; window.__watchWake && window.__watchWake() })()`) }
await fromWatch([{ id: 'tc1', type: 'timer-cmd', cmd: 'start', kind: 'round', key: 'tabata', at: stamp() }])
const w1 = await until(lastTimer, v => v?.kind === 'round' && v.running === true, 30)
const wr1 = await phoneRecord()
check('10h. Tabata started on the watch runs on the PHONE\'s timer (its record, its anchor), and the watch is sent it back: one clock',
  w1?.kind === 'round' && w1.round?.rounds === 8 && w1.round?.workSeconds === 20 && wr1?.running === true && w1.startedAt === Date.parse(wr1?.startedAtIso ?? ''), { w1, wr1: wr1?.roundConfig })
check('10i. ...and the phone\'s Tools screen shows it running', (await until(() => ev(`!!document.querySelector('[data-round-card-primary]') && /pause/i.test(document.querySelector('[data-round-card-primary]')?.textContent || '')`), v => v === true, 20)) === true)
await fromWatch([{ id: 'tc2', type: 'timer-cmd', cmd: 'pause', target: aim(w1), at: stamp() }])
const w2 = await until(lastTimer, v => v?.kind === 'round' && v.running === false, 30)
check('10j. Pause from the watch holds the phone\'s round where it stopped', w2?.running === false && (await phoneRecord())?.accumulatedMs > 0, w2)
await fromWatch([{ id: 'tc3', type: 'timer-cmd', cmd: 'reset', target: aim(w2), at: stamp() }])
check('10k. Reset from the watch takes it off both', (await until(lastTimer, v => v?.kind === 'off', 30))?.kind === 'off')
await fromWatch([{ id: 'tc4', type: 'timer-cmd', cmd: 'start', kind: 'countdown', seconds: 300, at: stamp(-(5 * 60_000)), arrivedAt: stamp(-(5 * 60_000)) }])
await wait(2500)
check('10l. a Start queued on the watch five minutes ago (phone out of reach) starts nothing', (await lastTimer())?.kind === 'off', await lastTimer())
await fromWatch([{ id: 'tc5', type: 'timer-cmd', cmd: 'start', kind: 'countdown', seconds: 300, at: stamp() }])
const w5 = await until(lastTimer, v => v?.kind === 'countdown', 30)
check('10m. a 5-minute countdown from the watch runs on the phone', w5?.kind === 'countdown' && w5.countdownMs === 300_000 && w5.running === true, w5)
await fromWatch([{ id: 'tc6', type: 'timer-cmd', cmd: 'reset', target: aim(w5), at: stamp() }])
await until(lastTimer, v => v?.kind === 'off', 30)

// THE ROUND TIMER SETUP SCREEN (his chosen design, 4 Dec 2026): it opens on the phone's last round, shows the phone's
// countdown and sound, and START sends its own numbers down the same two-way path.
const off6 = await lastTimer()
check('10v. the note tells the setup screen the phone\'s last round (Tabata, just run: 8 x 20 / 10) and the phone\'s own countdown and sound',
  off6?.presets?.setup?.rounds === 8 && off6.presets.setup.workSeconds === 20 && off6.presets.setup.restSeconds === 10
  && [0, 5, 10, 15].includes(off6.presets.countdownSeconds) && typeof off6.presets.sound === 'boolean', off6?.presets)
await fromWatch([{ id: 'su1', type: 'timer-cmd', cmd: 'start', kind: 'round', key: 'setup', rounds: 4, workSeconds: 45, restSeconds: 15, at: stamp() }])
const su1 = await until(lastTimer, v => v?.kind === 'round' && v.running === true, 30)
const sr1 = await phoneRecord()
check('10w. START on the setup screen runs ITS numbers on the phone\'s round timer (4 x 0:45 / 0:15), the phone\'s countdown before it, one anchor',
  su1?.round?.rounds === 4 && su1.round.workSeconds === 45 && su1.round.restSeconds === 15 && su1.round.leadInSeconds === off6?.presets?.countdownSeconds
  && sr1?.running === true && su1.startedAt === Date.parse(sr1?.startedAtIso ?? ''), { round: su1?.round, rec: sr1?.roundConfig })
check('10x. ...and the setup screen opens on those numbers next time', su1?.presets?.setup?.rounds === 4 && su1.presets.setup.workSeconds === 45 && su1.presets.setup.restSeconds === 15, su1?.presets?.setup)
await fromWatch([{ id: 'su2', type: 'timer-cmd', cmd: 'reset', target: aim(su1), at: stamp() }])
await until(lastTimer, v => v?.kind === 'off', 30)
// A REFUSAL IS SAID (the lead's review 3, 7): outside the sheet's ranges, a field missing, a fraction. Each alone.
const refusals = [['su3', { rounds: 51, workSeconds: 45, restSeconds: 15 }], ['su4', { rounds: 3, workSeconds: 5, restSeconds: 15 }],
  ['su5', { rounds: 3, workSeconds: 45, restSeconds: 135 }], ['su6', { rounds: 3, workSeconds: 45 }], ['su7', { rounds: 3, workSeconds: 45.5, restSeconds: 15 }]]
const refusedSaid = []
const noteCount = () => ev(`(window.__watchTimers || []).length`)
for (const [id, nums] of refusals) {
  const n0 = await noteCount()
  await fromWatch([{ id, type: 'timer-cmd', cmd: 'start', kind: 'round', key: 'setup', ...nums, at: stamp() }])
  // THIS refusal's own note: the last one still says the same words, so reading them alone answered for the one before.
  await until(noteCount, n => n > n0, 30)
  const said = await until(lastTimer, v => /couldn't use those numbers/.test(v?.said?.text ?? '') && v?.said?.at > 0, 30)
  refusedSaid.push(`${id}:${said?.kind}:${/couldn't use those numbers/.test(said?.said?.text ?? '')}:${(await noteCount()) > n0}`)
  await wait(300)
}
check('10y. numbers outside the sheet\'s ranges (51 rounds, 5 s of work, 2:15 of rest), a missing rest, or a fraction start nothing, and the watch is told why',
  refusedSaid.every(r => /:off:true:true$/.test(r)) && refusedSaid.length === 5, refusedSaid)
// NO REST IS AN EMOM (the lead's review 1): rest 0 from the watch runs as the phone's own EMOM, and opens as one next time.
await fromWatch([{ id: 'su8', type: 'timer-cmd', cmd: 'start', kind: 'round', key: 'setup', rounds: 10, workSeconds: 60, restSeconds: 0, at: stamp() }])
const su8 = await until(lastTimer, v => v?.kind === 'round' && v.running === true, 30)
check('10z. rest 0 on the watch starts the phone\'s EMOM (its record\'s style), and the setup screen opens on it as one',
  su8?.round?.emom === true && (await phoneRecord())?.roundConfig?.style === 'emom' && su8?.presets?.setup?.style === 'emom' && su8.presets.setup.restSeconds === 0, { round: su8?.round, setup: su8?.presets?.setup })
await fromWatch([{ id: 'su9', type: 'timer-cmd', cmd: 'reset', target: aim(su8), at: stamp() }])
await until(lastTimer, v => v?.kind === 'off', 30)

// RESUMED (the lead's review N1): the note carries what was banked AND the new start, and banked + (now - start) is the
// time the phone shows, for a stopwatch, a lap timer and a countdown (a round re-anchors; section 10e covers it).
for (const kind of ['stopwatch', 'lap', 'countdown']) {
  await fromWatch([{ id: `r1${kind}`, type: 'timer-cmd', cmd: 'start', kind, ...(kind === 'countdown' ? { seconds: 300 } : {}), at: stamp() }])
  const s0 = await until(lastTimer, v => v?.kind === kind && v.running === true, 30)
  await wait(1600)
  await fromWatch([{ id: `r2${kind}`, type: 'timer-cmd', cmd: 'pause', target: aim(s0), at: stamp() }])
  const p = await until(lastTimer, v => v?.kind === kind && v.running === false, 30)
  await wait(800)
  await fromWatch([{ id: `r3${kind}`, type: 'timer-cmd', cmd: 'resume', target: aim(p), at: stamp() }])
  const r = await until(lastTimer, v => v?.kind === kind && v.running === true && v.startedAt != null, 30)
  const rec = await phoneRecord()
  const watchSays = r ? r.elapsedMs + (stamp() - r.startedAt) : -1
  const phoneSays = rec?.startedAtIso ? rec.accumulatedMs + (stamp() - Date.parse(rec.startedAtIso)) : -2
  check(`10n. a ${kind} resumed: the note carries the banked ${Math.round((p?.elapsedMs ?? 0) / 100) / 10} s and the new start, so the watch's banked + run equals the phone's time (never 0:00 again)`,
    !!p && p.elapsedMs >= 1500 && r?.elapsedMs === p.elapsedMs && Math.abs(watchSays - phoneSays) < 300 && watchSays >= p.elapsedMs, { p, r, watchSays, phoneSays })
  await fromWatch([{ id: `r4${kind}`, type: 'timer-cmd', cmd: 'reset', target: aim(r), at: stamp() }])
  await until(lastTimer, v => v?.kind === 'off', 30)
}
check('10o. the timer note names the account it was sent for (N5)', typeof (await lastTimer())?.account === 'string' && (await lastTimer()).account.length > 0, await lastTimer())

console.log('\n  10p. THE LEAD\'S REVIEW OF THE WATCH\'S CONTROLS (W1-W4, N5)')
const notes = () => ev(`(window.__watchTimers || []).length`)
// CHANGED 10 Dec 2026 (his sync report: "starting a timer on one doesn't always start it on the other"). A Start that
// reached the phone 15 s ago and waited there (the app asleep in a pocket) RUNS, as of when it reached the phone, so the
// phone and the watch read the same time; it was dropped before. One whose whole run would be over starts nothing, and
// the watch is TOLD.
const sentAt = stamp(-(15_000))
await fromWatch([{ id: 'p1', type: 'timer-cmd', cmd: 'start', kind: 'countdown', seconds: 120, at: sentAt, arrivedAt: sentAt }])
const asOfTap = await until(lastTimer, v => v?.kind === 'countdown' && v.running === true, 30)
check('10p. SYNC: a start that waited 15 s at the phone runs AS OF ITS ARRIVAL: the phone\'s countdown and the note the watch reads are anchored 15 s back, not now',
  asOfTap?.running === true && Math.abs((asOfTap?.startedAt ?? 0) - sentAt) <= 1_500 && Math.abs(Date.parse((await phoneRecord())?.startedAtIso ?? '') - sentAt) <= 1_500, { asOfTap: asOfTap?.startedAt, sentAt })
await fromWatch([{ id: 'p1r', type: 'timer-cmd', cmd: 'reset', target: aim(asOfTap), at: stamp() }])
await until(lastTimer, v => v?.kind === 'off', 30)
await fromWatch([{ id: 'p1b', type: 'timer-cmd', cmd: 'start', kind: 'countdown', seconds: 10, at: stamp(-(15_000)), arrivedAt: stamp(-(15_000)) }])
const late2 = await until(lastTimer, v => !!v?.said && /already have finished/.test(v.said.text ?? ''), 30)
check('10p2. SYNC: a 10 s countdown that reached the phone 15 s ago would be over, so it starts nothing and the watch is told so (said, once, on the note)', late2?.kind === 'off' && (await phoneRecord())?.running !== true, late2)
await fromWatch([{ id: 'p1c', type: 'timer-cmd', cmd: 'start', kind: 'stopwatch', at: stamp(-(120_000)), arrivedAt: stamp() }])
const skewed = await until(lastTimer, v => v?.kind === 'stopwatch' && v.running === true, 30)
check('10p3. S3: a start from a watch whose clock is 2 minutes behind runs, because it reached the phone just now', skewed?.kind === 'stopwatch' && skewed.running === true, skewed)
await fromWatch([{ id: 'p1d', type: 'timer-cmd', cmd: 'reset', target: aim(skewed), at: stamp() }])
await until(lastTimer, v => v?.kind === 'off', 30)
// W3: two laps in ONE batch on a running lap timer: both land (the second reads what the first wrote).
await fromWatch([{ id: 'p2', type: 'timer-cmd', cmd: 'start', kind: 'lap', at: stamp() }])
const lp = await until(lastTimer, v => v?.kind === 'lap' && v.running === true, 30)
await wait(400)
await fromWatch([{ id: 'p3', type: 'timer-cmd', cmd: 'lap', target: aim(lp), at: stamp() }, { id: 'p4', type: 'timer-cmd', cmd: 'lap', target: aim(lp), at: stamp() }])
const twoLaps = await until(phoneRecord, v => (v?.laps?.length ?? 0) >= 2, 30)
check('10q. W3: two commands in one batch run in order, each on what the one before wrote (two laps, not one)', twoLaps?.laps?.length === 2, twoLaps?.laps)
// W1: a Pause aimed at the lap timer, delivered after the phone started a countdown, pauses nothing and says so.
await fromWatch([{ id: 'p5', type: 'timer-cmd', cmd: 'start', kind: 'countdown', seconds: 300, at: stamp() }])
const cd2 = await until(lastTimer, v => v?.kind === 'countdown' && v.running === true, 30)
await fromWatch([{ id: 'p6', type: 'timer-cmd', cmd: 'pause', target: aim(lp), at: stamp() }])
const changed = await until(lastTimer, v => /had changed/.test(v?.said?.text ?? ''), 30)
check('10r. W1: a Pause tapped on an older timer, arriving after a newer one started, leaves the newer one running and tells the watch',
  changed?.kind === 'countdown' && changed.running === true && changed.startedAt === cd2?.startedAt && (await phoneRecord())?.running === true, changed)
// W4: a second tap on the same countdown does not restart it.
await fromWatch([{ id: 'p7', type: 'timer-cmd', cmd: 'start', kind: 'countdown', seconds: 300, at: stamp() }])
const again = await until(lastTimer, v => /already running/.test(v?.said?.text ?? ''), 30)
check('10s. W4: the same start tapped again while it runs leaves it running from its first start, and says so', again?.startedAt === cd2?.startedAt && again?.running === true, again)
// N5: the watch asks (wiped, reinstalled): the phone answers even though nothing changed since its last note.
// First a plain note (no remark on it), so "the same as last time" really is the same: only the ask can send again.
const plainBefore = await notes()
await ev(`window.dispatchEvent(new Event('fitplan-timer'))`)
await until(lastTimer, v => !v?.said && v?.kind === 'countdown', 30)
await wait(800)
const notesBefore = await notes()
await ev(`window.dispatchEvent(new Event('fitplan-timer'))`)
await wait(1200)
check('10t0. ...and without an ask the phone sends nothing new (the fixture binds)', (await notes()) === notesBefore && notesBefore > plainBefore, { plainBefore, notesBefore })
await fromWatch([{ id: 'p8', type: 'timer-ask', at: stamp() }])
const asked = await until(notes, n => n > notesBefore, 30)
const answer = await lastTimer()
check('10t. N5: a watch that asks is sent the timer as it stands, though the phone sent the same a moment ago', asked > notesBefore && answer?.kind === 'countdown' && answer.startedAt === cd2?.startedAt, { notesBefore, asked, answer })
check('10u. N2: the note carries when the timer last changed (the watch judges "today" from that, not the send time)', typeof answer?.changedAt === 'number' && answer.changedAt <= stamp(), answer)
await fromWatch([{ id: 'p9', type: 'timer-cmd', cmd: 'reset', target: aim(answer), at: stamp() }])
await until(lastTimer, v => v?.kind === 'off', 30)

console.log('\n  11. THE PHONE IS THE SESSION (his report 10 Dec 2026: starts, sets, rests and the list, on any tab)')
// A FRESH PHONE, the watch heard from just now, the app on HOME: nothing here ever opens Exercise.
await ev(`localStorage.clear(); localStorage.setItem('watch_last_seen_v1', String(${stamp()}))`)
await go('&session-day=1&health=android&seen-loaded=1')
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
await wait(1500)
if (await ev(`!!(${btn('/^Not now$/')})`)) { await clickAt(btn('/^Not now$/')); await wait(500) }
await ev(`location.hash = '#/tab/dashboard'`); await wait(1500)
const liveList = await until(() => ev(`/dashboard/.test(location.hash) && !!document.querySelector('[data-today-exercises]')`), v => v === true, 60)
check('11a. while a watch is in use the phone app keeps today\'s list drawn (hidden) on Home, so it can send and save', liveList === true)
const sent11 = await until(lastSent, v => !!v?.exercises?.length, 40)
const day11 = sent11?.date
const sessionRec = () => ev(`(() => { const k = Object.keys(localStorage).find(x => x.startsWith('fitplan_active_session_v1:')); const all = k ? JSON.parse(localStorage.getItem(k) || '{}') : {}; return Object.values(all).find(r => r && r.date === ${JSON.stringify(day11 ?? '')}) ?? null })()`)
// The app's own clock on this page is the harness's fixed today (anchor.mjs); on a phone it is the phone's clock.
const { anchorNowMs } = await import('./anchor.mjs')
const watchStart = anchorNowMs() - 90_000
check('11b0. ...the session is not running yet (the fixture binds)', (await sessionRec())?.status !== 'running', await sessionRec())
await ev(`(() => { window.__watchInbox = [${JSON.stringify({ id: 'ls1', type: 'lift-start', date: day11, startedAt: watchStart - 400, skew: 400 })}]; window.__watchWake && window.__watchWake() })()`)
const started11 = await until(sessionRec, v => v?.status === 'running', 40)
check('11b. HIS REPORT (1): a weights workout started on the watch starts today\'s session on the phone, with the phone on Home, AS OF the watch\'s moment on the phone\'s clock (its measured difference applied)',
  started11?.status === 'running' && Math.abs(Date.parse(started11?.startedAtIso ?? '') - watchStart) <= 1_000 && /dashboard/.test(await ev('location.hash')), { started11, watchStart })
// A plain lift (reps, a weight, a rest, no build-up): its tick saves at once and starts the rest.
const lift11 = sent11?.exercises?.find(x => x.done < x.sets && !x.warmups?.length && x.kg != null && /^\d+(-\d+)?$/.test(x.reps) && x.restSeconds > 0) ?? null
const restEnds = stamp() + 75_000
const set11 = { id: 'ws11', type: 'set', date: day11, exerciseId: lift11?.id, name: lift11?.name, setNumber: (lift11?.done ?? 0) + 1, at: stamp(), restEndsAt: restEnds, restMs: (lift11?.restSeconds ?? 90) * 1000 }
await ev(`(() => { window.__watchInbox = [${JSON.stringify(set11)}]; window.__watchWake && window.__watchWake() })()`)
const savedRows = () => ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.session_id !== 'ws-seen').filter(r => r.exercise_name === ${JSON.stringify(lift11?.name ?? '')} && r.set_number === ${set11.setNumber} && !r.is_warmup).length`)
const saved11 = await until(savedRows, v => v === 1, 60)
await until(() => ev(`JSON.parse(localStorage.getItem('fitplan_watch_sets') || '[]').length`), v => v === 0, 30)
check('11c. HIS REPORT (4): a set logged on the watch is saved on the phone with the phone on Home (never waiting for Exercise to be opened)',
  saved11 === 1 && /dashboard/.test(await ev('location.hash')) && (await ev(`JSON.parse(localStorage.getItem('fitplan_watch_sets') || '[]').length`)) === 0, { saved11, lift: lift11?.name })
const rest11 = await until(sessionRec, v => !!v?.restEndsAt, 30)
check('11d. HIS REPORT (2): the phone\'s rest for that set ends exactly where the watch\'s does (one end on one clock), however late the phone saved it',
  Math.abs(Date.parse(rest11?.restEndsAt ?? '') - restEnds) <= 5, { phone: rest11?.restEndsAt, watch: new Date(restEnds).toISOString() })
const acked11 = await until(lastSent, v => (v?.acked ?? []).includes('ws11') && !!v?.rest, 40)
check('11e. ...and the watch is told: the set\'s id as saved (it stops saying it waits) and the phone\'s rest, the same end', (acked11?.acked ?? []).includes('ws11') && Math.abs((acked11?.rest?.endsAt ?? 0) - restEnds) <= 5, acked11 && { acked: acked11.acked, rest: acked11.rest })
check('11f. the inbox was read without taking and each event acked by id once applied', (await ev('window.__watchPeeks || 0')) > 0 && (await ev(`(window.__watchAcked || []).includes('ws11') && (window.__watchAcked || []).includes('ls1')`)) === true)
// THE SAME SET AGAIN (the watch sending it again, never having heard it was saved): applied once.
await ev(`(() => { window.__watchInbox = [${JSON.stringify(set11)}]; window.__watchWake && window.__watchWake() })()`)
await wait(3000)
check('11g. the same set sent again (same id) is applied once: one row', (await savedRows()) === 1, await savedRows())
// A SKIP ON THE WATCH: the phone's rest for that lift ends too.
const skipAt = stamp()
await ev(`(() => { window.__watchInbox = [${JSON.stringify({ id: 'rs11', type: 'rest', name: lift11?.name, endsAt: 0, totalMs: 0, at: 0 })}].map(e => ({ ...e, endsAt: ${skipAt}, at: ${skipAt} })); window.__watchWake && window.__watchWake() })()`)
const restGone = await until(sessionRec, v => !v?.restEndsAt, 30)
check('11h. HIS REPORT (3): Skip rest on the watch ends the phone\'s rest for that lift', !restGone?.restEndsAt, restGone)
await shoot('watch-sets-sync-home')

await finish('verify:watch-sets PASSED')
