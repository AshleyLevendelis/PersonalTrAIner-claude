// ---------------------------------------------------------------------------
// THE WATCH AND THE PHONE, JOINED (23 Dec 2026). The whole phone app (app-boot.html, as the phone app) and the watch's own
// classes (wrist/), passing each other the real notes and events, one tap at a time. Each half had its own checks and both
// passed while sets went missing between them: what is held here is the sentence he cares about, EVERY SET LOGGED ON THE
// WATCH ENDS UP SAVED ONCE, ON THE LIFT, THE DAY AND THE WEIGHT HE SAW.
//   A. a note from the phone never undoes what he has just done on the watch;
//   B. a set deleted on the phone: the watch counts one fewer, and its next set goes in the first open row;
//   C. a workout done with the phone app closed is saved to its own day, once, wherever he opens the app, and said;
//   X. a workout of his own is saved by the same rules;
//   D. ten long sessions of random taps on both at once (watch-random.mjs), held to an account of its own all the way.
// NOT PROVED: the watch's screens (test:watch-real), the Bluetooth link, or anything on a real watch.
// PORTS 9840 to 9843: the parts run four at a time, each with a browser and a watch of its own. The page's short waits (under
// five seconds) are run eight times as fast; its clock is not touched.
//   WATCH_STOP=1 stops at the first part that fails (for trying deliberate breaks);
//   WATCH_PARTS=BC      only those parts;  WATCH_SEED=1,2  only the random sessions of those numbers (watch-random.mjs)
// ---------------------------------------------------------------------------
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { SEEDS, randomSession } from './watch-random.mjs'

const JOB = process.env.WATCH_JOB
if (!JOB) {
  const { dir } = await import('./wrist/wrist.mjs')
  const seeds = process.env.WATCH_SEED?.split(','), only = process.env.WATCH_PARTS
  const jobs = [...(seeds ? [] : ['C1', 'C2', 'C3', 'AQ', 'BS', 'OX']).filter(j => !only || [...only].some(p => j.includes(p))), ...(seeds ?? (!only || only.includes('D') ? SEEDS : [])).map(n => `D:${n}`)]
  // The longest first, so none is left running alone at the end.
  jobs.sort((a, b) => Number(b.startsWith('D')) - Number(a.startsWith('D')))
  let ran = 0, failed = 0, broken = 0
  const going = new Set()
  let stopped = false
  // Each part with its browser and its watch, which it leaves behind when it is stopped on its own.
  const stopAll = () => { for (const c of going) try { process.kill(-c.pid, 'SIGTERM') } catch { /* gone */ } }
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { stopAll(); process.exit(1) })
  const slot = async n => {
    for (let job; (job = jobs.shift());) {
      const out = await new Promise(done => {
        const c = spawn(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, WATCH_JOB: job, WATCH_PORT: String(9840 + n), WRIST_OUT: dir }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
        let text = ''
        going.add(c)
        for (const s of [c.stdout, c.stderr]) s.on('data', d => { text += d })
        c.on('close', code => { going.delete(c); done({ text, code }) })
      })
      const n1 = Number(/(\d+) checks ran\./.exec(out.text)?.[1] ?? 0), n2 = Number(/(\d+) check\(s\) failed/.exec(out.text)?.[1] ?? 0)
      ran += n1; failed += n2
      if (stopped) return
      if (out.code !== 0 && !n2) broken++
      console.log(out.text.replace(/\n\d+ checks ran\.[\s\S]*$/, m => (n1 ? '' : m)).trimEnd())
      if (out.code !== 0 && process.env.WATCH_STOP) { stopped = true; jobs.length = 0; stopAll() }
    }
  }
  await Promise.all([0, 1, 2, 3].map(slot))
  console.log(`\n${ran} checks ran.`)
  if (failed || broken || !ran) { console.error(`${failed} check(s) failed${broken ? `, and ${broken} part(s) stopped half-way` : ''}`); process.exit(1) }
  console.log('PASSED\n')
  process.exit(0)
}

import { startDriver } from './driver-kit.mjs'
import { wrist } from './wrist/wrist.mjs'

process.on('SIGTERM', () => process.exit(1)) // its browser and its watch go with it
const d = await startDriver({ port: Number(process.env.WATCH_PORT ?? 9840), page: 'app-boot.html', name: `watch-joined-${JOB.replace(/\W/g, '')}`, timeoutMs: 600_000 })
const { origin, send, ev, check, until, go, clickAt, shoot, finish } = d
/** A wait on the page's own short waits, which run this much faster here. */
const SPEED = 8
const wait = ms => d.wait(Math.max(25, ms / SPEED))
// THE PHONE'S HALF OF THE LINK: an inbox that keeps a message until the app says it has it, open or not.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  for (const k of ['setTimeout', 'setInterval']) { const real = window[k].bind(window); window[k] = (f, ms, ...a) => real(f, ms > 40 && ms < 5000 ? ms / ${SPEED} : ms, ...a) }
  const box = () => JSON.parse(localStorage.getItem('harness_inbox') || '[]'), keep = v => localStorage.setItem('harness_inbox', JSON.stringify(v))
  window.__toWatch = []
  window.__watchBridgeForTest = {
    publishToday: async json => { window.__toWatch.push(['today', json]) }, publishAccount: async json => { window.__toWatch.push(['account', json]) }, publishTimer: async () => {},
    peek: async () => box(), ack: async ids => { keep(box().filter(x => !ids.includes(x.id))) }, drain: async () => { const e = box(); keep([]); return e },
    onWaiting: async cb => { window.__wake = cb; return () => {} }, status: async () => ({ connected: true, name: 'Galaxy Watch7' }),
  }
  window.__arrive = events => { keep([...box(), ...events.map(e => ({ ...e, arrivedAt: window.__now() }))]); if (window.__wake) window.__wake() }
` })

const button = re => `[...document.querySelectorAll('button')].find(b => ${re}.test((b.textContent || '').trim()))`
const row = lift => `[...document.querySelectorAll('[data-today-exercises] [data-exercise-name]')].find(r => r.dataset.exerciseName === ${JSON.stringify(lift)})`
const named = (lift, label) => `[...(${row(lift)}?.querySelectorAll('button[aria-label]') ?? [])].find(b => b.getAttribute('aria-label') === ${JSON.stringify(label)})`

const part = p => JOB === p || (p.length === 1 && !/[CD]/.test(JOB) && JOB.includes(p))
let watch, inReach = true, now = 0, today = ''
/** An older watch sends neither what was on its screen nor which set an Undo takes back. */
let oldWatch = false
const w = (cmd, args) => watch.tell(cmd, args)
const see = async () => (await w('screen')).screen
/** The phone's notes to the watch, as it has heard them. The link keeps only the newest of each kind (`newest`), as the real one may. */
let heard = []
const toWatch = async newest => {
  if (!inReach) return
  const notes = (await ev('window.__toWatch.splice(0)')) ?? []
  for (const [i, [kind, json]] of notes.entries()) {
    if (newest && notes.slice(i + 1).some(n => n[0] === kind)) continue
    if (kind === 'today') heard.push(JSON.parse(json))
    await w(kind, { json })
  }
}
const sent = async () => (await w('sent')).events.map(e => { if (oldWatch) { delete e.saw; delete e.undoes } return e })
const toPhone = async () => { const events = await sent(); if (events.length) await ev(`window.__arrive(${JSON.stringify(events)})`); return events }
/** What still moves on the phone: messages in its inbox, sets it has not dealt with (one it asks him about is dealt with), notes for the watch. */
const phoneState = () => ev(`(() => { const q = JSON.parse(localStorage.getItem('fitplan_watch_sets') || '[]'), asked = document.querySelectorAll('[data-watch-set]').length
  return { busy: JSON.parse(localStorage.getItem('harness_inbox') || '[]').length + window.__toWatch.length + (q.filter(s => !s.undo).length > asked || q.some(s => s.undo) ? 1 : 0), is: [q.length, asked, (window.__fakeDb.exercise_set_logs ?? []).map(l => l.exercise_name + l.set_number + l.weight_kg + l.reps_completed).join()].join('|') } })()`)
/** Both ways until neither has anything left to say. */
const settle = async (tries = 90, each) => {
  for (let i = 0, quiet = 0, was = ''; i < tries && quiet < 4; i++) {
    const moved = (await toPhone()).length
    await toWatch(); if (each) each(await see())
    const now = await phoneState()
    quiet = moved || now.busy || now.is !== was ? 0 : quiet + 1
    was = now.is
    await d.wait(60)
  }
}
/** The working sets the phone has saved on a day, "lift kg x reps", in order. */
const saved = async (date) => ev(`(window.__fakeDb.exercise_set_logs ?? []).filter(l => l.session_id !== 'ws-seen' && !l.is_warmup && (window.__fakeDb.workout_sessions ?? []).find(s => s.id === l.session_id)?.date === ${JSON.stringify(date)}).sort((a, b) => a.exercise_name < b.exercise_name ? -1 : a.exercise_name > b.exercise_name ? 1 : a.set_number - b.set_number).map(l => l.exercise_name + ' ' + l.set_number + ': ' + (l.weight_kg || l.added_load_kg || 0) + ' x ' + l.reps_completed)`)
const lateLine = () => ev(`document.querySelector('[data-testid="watch-late"]')?.innerText ?? ''`)
const tab = async name => { await ev(`location.hash = '#/tab/${name}'`); await wait(1500) }
/** The page's clock, once there is a page to ask (one still opening has none). */
const setClock = async () => { let t; for (let i = 0; i < 100 && !(t > 0); i++) { t = await ev('window.__now?.()'); if (!(t > 0)) await d.wait(50) } return w('clock', { now: t }) }

const PHONE = '&session-day=1&plan-days-ago=16&health=android&seen-loaded=1&clock-runs=1&keep-logs=1'
/** A new phone and a new watch on a training day, the session started on the phone and both in step. */
async function morning(more = '') {
  watch?.off(); watch = wrist(); inReach = true; oldWatch = false; today = more; heard = []
  await go(`${PHONE}${more}&clear-storage=1`)
  await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 160)
  await wait(1200)
  if (await ev(`!!(${button('/^Not now$/')})`)) { await clickAt(button('/^Not now$/')); await wait(400) }
  await setClock(); await tab('exercise')
  if (!more) await clickAt(`document.querySelector('[data-testid="hero-start"]')`)
  await until(async () => { await toWatch(); return (await see()).lifts?.length }, n => n > 0, 60)
  await w('start'); await settle()
  return see()
}

const LIFT = 'Barbell Squats', ROW = 'Chest-Supported Row', DAY = '2026-09-16'
const open = async lift => { if (!(await ev(`!!${row(lift)}?.querySelector('[data-set-tick]')`))) { await clickAt(`${row(lift)}?.querySelector('[role="button"]')`); await wait(700) } }
const pick = async lift => { let s = (await w('choose', { name: lift })).screen; if (s.warmUp) s = (await w('skipWarmUp')).screen; return s }
const deleteOnPhone = async (lift, n) => { await open(lift); await clickAt(named(lift, `Delete set ${n}`)); await wait(400); const ok = await clickAt(named(lift, `Confirm delete set ${n}`)); await wait(500); return ok }
const logOnPhone = async lift => { await open(lift); const ok = await clickAt(`${row(lift)}?.querySelector('[data-set-tick="open"][data-next-set^="Set "]')`); await wait(1200); return ok }
const of = (s, lift) => s.lifts.find(x => x.name === lift).done
/** Logs the set on the watch's screen; answers with the line the phone should come to hold: that lift, weight and reps. */
const log = async () => { const s = await see(); const r = await w('log'), { at } = await w('at', { id: r.id }); return { at, ok: r.logged, lift: s.lift, line: `${s.kg} x ${s.reps}`, screen: r.screen } }
const values = rows => rows.map(r => r.replace(/ \d+: /, ' '))

/** The phone app shut (another page of the same phone): what the watch sends waits in the phone's inbox, unread. */
const shut = async () => { now = await ev('window.__now()'); await send('Page.navigate', { url: `${origin}/closed` }); await wait(1000) }
const later = async hours => { now += hours * 3600e3; await ev(`localStorage.setItem('harness_clock_ahead', String(Number(localStorage.getItem('harness_clock_ahead')) + ${hours * 3600e3}))`); await w('clock', { now }) }
const arrive = events => ev(`(() => { const all = JSON.parse(localStorage.getItem('harness_inbox') || '[]'); all.push(...${JSON.stringify(events)}.map(e => ({ ...e, arrivedAt: ${now} }))); localStorage.setItem('harness_inbox', JSON.stringify(all)) })()`)
const openApp = async (name, quiet = true) => { await go(PHONE + today, `#/tab/${name}`); await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"], [data-today-exercises] [data-exercise-name]')`), v => v === true, 160); await setClock(); await until(() => ev(`!!window.__wake`), v => v === true, 40); await wait(2500); if (quiet) await settle(40) }
const press = async word => { const ok = await clickAt(`[...document.querySelectorAll('[data-testid="watch-late"] button')].find(b => b.textContent === ${JSON.stringify(word)})`); await wait(2500); return ok }
const closed = () => ev(`(window.__fakeDb.workout_sessions ?? []).find(s => s.date === '${DAY}')`)

/** Whether the late line is in sight and takes its own room: what is above it ends where it begins, what is below begins after it. */
const clear = () => ev(`(() => {
  const e = document.querySelector('[data-testid="watch-late"]'); if (!e) return { ok: false, why: 'not there' }
  const r = e.getBoundingClientRect(), at = getComputedStyle(e).position
  const under = [...document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2)].filter(x => !e.contains(x) && !x.contains(e) && x !== document.documentElement)
  const text = under.filter(x => [...x.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
  return { ok: at === 'static' && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && text.length === 0, at, top: Math.round(r.top), bottom: Math.round(r.bottom), over: text.map(x => x.textContent.slice(0, 40)) }
})()`)

/** He opens Exercise and taps the tick of each set the phone will not save without asking. */
const answer = async () => {
  for (let n = 0; n < 8; n++) {
    const asks = await ev(`[...document.querySelectorAll('[data-watch-set]')].find(e => /Tap its tick to save it/.test(e.textContent))?.dataset.watchSet ?? null`)
    if (!asks) return
    await logOnPhone(asks.replace(/:\d+$/, '')); await settle(10)
  }
}
const said = () => ev(`document.querySelector('[data-testid="watch-sets-waiting"]')?.innerText ?? ''`)

if (part('A')) console.log('\n  A. A NOTE FROM THE PHONE NEVER UNDOES WHAT HE HAS JUST DONE ON THE WATCH')
if (part('A')) {
  await morning()
  await pick(LIFT); await w('kg', { v: 42.5 }); await w('reps', { v: 9 })
  await logOnPhone(ROW); await settle()
  let s = await see(), rows = []
  check('A1. a set logged on the phone on another lift: he is still on the lift he picked, at the weight and reps he set', s.lift === LIFT && s.kg === 42.5 && s.reps === 9 && of(s, ROW) === 1, s)
  await log(); await settle()
  check('A2. ...and that is what the phone saves', (await saved(DAY)).includes(`${LIFT} 1: 42.5 x 9`), await saved(DAY))
  await w('nextExercise'); const next = (await see()).lift
  await logOnPhone(ROW); await settle()
  s = await see()
  check('A3. "Next exercise" stands through the phone\'s next note: the lift he moved on from does not come back', next !== LIFT && s.lift !== LIFT && of(s, LIFT) === 1, { next, s })
  // WITH THE PHONE AWAY, its boxes move on under him: what he saw is what is saved.
  const PRESS = 'Incline Dumbbell Press'
  await pick(PRESS); const told = (await see()).kg; inReach = false; await w('reach', { v: false })
  // ...he logs one of that lift on the phone at 14 kg, which its next box copies.
  await open(PRESS); await ev(`(() => { const t = ${row(PRESS)}.querySelector('[data-set-tick="open"][data-next-set^="Set "]'), i = document.getElementById(t.dataset.nextWeightBox); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '14'); i.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await logOnPhone(PRESS)
  const box = await until(() => ev(`${row(PRESS)}.querySelector('[data-set-tick="open"][data-next-set^="Set "]').dataset.nextWeight`), v => v === '14', 12), seen = await log()
  inReach = true; await w('reach', { v: true }); await settle()
  rows = (await saved(DAY)).filter(x => x.startsWith(PRESS))
  check('A4. a set logged out of reach is saved at the numbers the watch showed, not the ones in the phone\'s box', box === '14' && told !== 14 && rows.length === 2 && rows[0].startsWith(`${PRESS} 1: 14 x `) && rows[1] === `${PRESS} 2: ${seen.line}` && seen.line.startsWith(`${told} x `), { box, seen: seen.line, rows })
  // A SET TAKEN BACK AND DONE AGAIN, both on their way at once: the row that opens is the one it goes on.
  inReach = false; await w('reach', { v: false }); await pick(PRESS); await w('undo', { name: PRESS }); await pick(PRESS); const again = await log()
  inReach = true; await w('reach', { v: true }); await settle()
  rows = (await saved(DAY)).filter(x => x.startsWith(PRESS))
  check('A5. taken back and done again, it is on the same row, not the one after', rows.length === 2 && rows[1] === `${PRESS} 2: ${again.line}`, { rows, again: again.line })
  // THE LAST SET WAS LOGGED ON THE PHONE: an Undo on the watch is of that one, not of the watch's own before it.
  await logOnPhone(PRESS); await settle(); const three = await saved(DAY); await w('undo', { name: PRESS }); await settle()
  check('A6. an Undo is of the last set of the lift, on whichever it was logged', three.filter(x => x.startsWith(PRESS)).length === 3 && (await saved(DAY)).filter(x => x.startsWith(PRESS)).join() === rows.join() && of(await see(), PRESS) === 2, { three, now: await saved(DAY) })
  // ALL OF ITS SETS IN, the last taken back and done again while out of reach: nothing is asked of him while the two land.
  await logOnPhone(PRESS); await settle(); inReach = false; await w('reach', { v: false }); await w('undo', { name: PRESS }); await pick(PRESS); await log()
  inReach = true; await w('reach', { v: true }); const asked = []; await settle(90, () => { asked.push(said()) })
  check('A7. a set done again waits for its Undo: he is never told there is no room for it', (await Promise.all(asked)).every(x => !x) && (await saved(DAY)).filter(x => x.startsWith(PRESS)).length === 3, { asked: (await Promise.all(asked)).filter(Boolean).slice(0, 2), rows: await saved(DAY) })
}

if (part('Q')) console.log('\n  A SET THE PHONE ASKS ABOUT (a weight far above his last)')
if (part('Q')) {
  await morning()
  await pick(LIFT); await log(); await settle()
  const kg = (await see()).kg
  await pick(LIFT); await w('kg', { v: kg * 2 }); const big = await log(); await settle(12)
  check('Q1. it is kept, and he is asked: not saved, not lost, and the watch still says it waits', (await saved(DAY)).length === 1 && /1 set\b/.test((await see()).pending) && /set 2 of Barbell Squats didn.t save\. Tap its tick to save it/.test(await said()), { rows: await saved(DAY), said: await said(), watch: (await see()).pending })
  // The next set, at an ordinary weight, takes the row the question stood on.
  await deleteOnPhone(LIFT, 1); await settle(12)
  await pick(LIFT); await w('kg', { v: kg }); const next = await log(); await settle(20)
  check('Q2. the next set is saved, and the one asked about still waits: never taken as saved by the other\'s row', (await saved(DAY)).length === 1 && values(await saved(DAY)).includes(`${LIFT} ${next.line}`)
    && /Tap its tick to save it/.test(await said()), { rows: await saved(DAY), said: await said() })
  await answer()
  check('Q3. his tap saves it, at the weight he lifted', values(await saved(DAY)).includes(`${LIFT} ${big.line}`) && (await saved(DAY)).length === 2 && (await see()).pending === '', { rows: await saved(DAY), big: big.line })
  // REPS HE TYPES IN THE PHONE'S NEXT BOX are what the watch shows, and what a set logged there with nothing touched is saved at.
  await open(LIFT); const typed = await ev(`(() => { const t = ${row(LIFT)}.querySelector('[data-set-tick="open"][data-next-set^="Set "]'), i = document.getElementById(t.dataset.nextRepsBox), v = String(t.dataset.nextReps - 2); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); return v })()`)
  await settle(); await pick(LIFT); const shown = await see(); inReach = false; await w('reach', { v: false }); const third = await log()
  await ev(`(() => { const t = ${row(LIFT)}.querySelector('[data-set-tick="open"][data-next-set^="Set "]'), i = document.getElementById(t.dataset.nextRepsBox); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '3'); i.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  inReach = true; await w('reach', { v: true }); await settle()
  check('Q4. reps typed in the phone\'s box are what the watch shows, and what its set is saved at though the box has moved on', String(shown.reps) === typed && values(await saved(DAY)).includes(`${LIFT} ${third.line}`) && third.line.endsWith(` x ${typed}`), { typed, shown: shown.reps, rows: await saved(DAY) })
}

if (part('B')) console.log('\n  B. A SET DELETED ON THE PHONE')
if (part('B')) {
  await morning()
  let most = 0
  await pick(LIFT); await log(); await log(); await settle(60, s => { most = Math.max(most, of(s, LIFT)) })
  check('B0. two sets from the watch, saved, and never counted as more while they land', (await saved(DAY)).length === 2 && most === 2, { rows: await saved(DAY), most })
  const deleted = await deleteOnPhone(LIFT, 1); await settle()
  let s = await see()
  check('B1. the watch counts one fewer', deleted && of(s, LIFT) === 1, s.lifts)
  await pick(LIFT); await w('kg', { v: 47.5 }); await log(); await settle()
  let rows = await saved(DAY)
  check('B2. its next set goes in the first open row, none thrown away', rows.length === 2 && rows[0].startsWith(`${LIFT} 1: 47.5`), rows)
  check('B3. ...and nothing waits or is asked about', of(await see(), LIFT) === 2 && (await see()).pending === '' && !(await ev(`!!document.querySelector('[data-testid="watch-sets-waiting"]')`)), await see())
  await w('undo', { name: LIFT }); await settle()
  rows = await saved(DAY)
  check('B4. Undo takes back the set he logged last, not the row of that number', rows.length === 1 && rows[0].startsWith(`${LIFT} 2: `) && of(await see(), LIFT) === 1, rows)
  // DELETED ON THE PHONE AND TICKED AGAIN THERE, the watch out of reach: its Undo of the old set leaves the new one.
  await pick(LIFT); await log(); await settle(); inReach = false; await w('reach', { v: false })
  await deleteOnPhone(LIFT, 1); await logOnPhone(LIFT); await w('undo', { name: LIFT })
  inReach = true; await w('reach', { v: true }); await settle()
  check('B4b. an Undo on the watch of a set he had deleted on the phone leaves the one he ticked there since', (await saved(DAY)).length === 2 && of(await see(), LIFT) === 2, { rows: await saved(DAY), watch: of(await see(), LIFT) })
  await deleteOnPhone(LIFT, 1); await settle()
  // ONE MORE THAN THE LIFT HAS: done on both while they were apart.
  inReach = false; await w('reach', { v: false }); await pick(LIFT); await log(); await log()
  await logOnPhone(LIFT); await logOnPhone(LIFT)
  inReach = true; await w('reach', { v: true }); await settle(12)
  check('B5. more sets than the lift has are kept and said, never written over one', (await saved(DAY)).length === 3 && ((await said()).match(/Add a set to save it/g) ?? []).length === 2, { said: await said(), rows: await saved(DAY) })
  await shoot('watch-joined-full')
  for (let i = 0; i < 2; i++) { await clickAt(`${row(LIFT)}?.querySelector('[data-testid="add-set"]')`); await wait(600); await settle(8) }
  check('B6. "Add set" gives each its row', (await saved(DAY)).length === 5 && !(await ev(`!!document.querySelector('[data-testid="watch-sets-waiting"]')`)), await saved(DAY))
}

if (part('O')) console.log('\n  AN OLDER WATCH APP, THE NEW PHONE APP')
if (part('O')) {
  await morning(); oldWatch = true
  await pick(LIFT); await log(); await w('kg', { v: 50 }); await log(); await settle()
  const rows = await saved(DAY)
  check('O1. its sets are saved, a changed weight as changed', rows.length === 2 && rows[1].startsWith(`${LIFT} 2: 50 x`), rows)
  await w('undo', { name: LIFT }); await settle()
  check('O2. ...and its Undo takes its last set back', (await saved(DAY)).length === 1 && of(await see(), LIFT) === 1, await saved(DAY))
}

if (part('C1')) console.log('\n  C. DONE WITH THE PHONE APP CLOSED, OPENED ANOTHER DAY')
if (part('C1')) {
  await morning(); await logOnPhone(LIFT); await settle(); const before = await saved(DAY); await shut()
  await pick(LIFT); await w('kg', { v: 45 }); const a = await log(), b = await log()
  await pick(ROW); await log(); await w('undo', { name: ROW }); const c = await log(); await w('effort', { name: ROW, v: 'easy' })
  await later(1); const end = now; await w('end'); const events = await sent(); await arrive(events)
  check('C0. the watch does not say these are on the phone', /waiting|Saving/.test((await see()).pending), (await see()).pending)
  await later(20); await openApp('home')
  const rows = await saved(DAY)
  check('C1. opened on Home the next day: every set is on the day it was done, once, at the numbers he saw, after the one already there, the undone one left out', before.length === 1 && rows.length === 4
    && rows[1] === `${LIFT} 2: ${a.line}` && rows[2] === `${LIFT} 3: ${b.line}` && rows[3] === `${ROW} 1: ${c.line}`, { before, rows })
  check('C2. ...none on today', (await saved('2026-09-17')).length === 0, await saved('2026-09-17'))
  const line = await lateLine()
  check('C3. one plain line says so, with Undo', line.startsWith('3 sets from your watch saved to Wednesday') && /Undo/.test(line), line)
  check('C3b. ...in the page\'s own flow, in sight, and over nothing', (await clear()).ok, await clear())
  await shoot('watch-joined-late')
  check('C4. the watch has stopped waiting', (await see()).pending === '', (await see()).pending)
  const s = await closed()
  check('C5. that day\'s session is finished, at the watch\'s end; how the lift felt is on its last set', s?.is_completed === true && Math.abs(Date.parse(s.finished_at) - end) < 60e3 && s.duration_minutes >= 1
    && Number(s.week_number) === 3 && await ev(`window.__fakeDb.exercise_set_logs.some(l => l.exercise_name === ${JSON.stringify(ROW)} && l.session_id === '${s?.id}' && l.rpe != null)`), s)
  const when = await ev(`window.__fakeDb.exercise_set_logs.filter(l => l.session_id === '${s?.id}').map(l => Date.parse(l.completed_at))`)
  check('C5b. ...each set done when he did it', [a, b, c].every(x => when.includes(x.at)), { when, at: [a.at, b.at, c.at] })
  // TEN MINUTES, as the app's other Undos, then it leaves by itself.
  await ev(`window.__clockAhead(570); document.dispatchEvent(new Event('visibilitychange'))`); await wait(600)
  const still = await lateLine()
  await ev(`window.__clockAhead(60); document.dispatchEvent(new Event('visibilitychange'))`); await wait(600)
  check('C5c. the line stays with its Undo for ten minutes, then leaves by itself', /saved to Wednesday/.test(still) && (await lateLine()) === '', { still, then: await lateLine() })
  // CLOSED HALF-WAY THROUGH: the sets were written, the phone not yet done with them; and the watch sends them again.
  await shut(); await arrive(events); await ev(`localStorage.setItem('fitplan_watch_sets', ${JSON.stringify(JSON.stringify(events.filter(e => e.type === 'set' && !events.some(u => u.undoes === e.id))))})`); await openApp('home')
  check('C6. closed half-way through, sent again and opened again: never twice, and not said twice', (await saved(DAY)).length === 4 && (await lateLine()) === '', { rows: await saved(DAY), line: await lateLine() })
}
if (part('C2')) {
  await morning(); await logOnPhone(LIFT); await settle(); const before = await saved(DAY); await shut()
  await pick(ROW); await log(); await log(); await w('end')
  const events = await sent()
  // A LIFT THAT DAY NO LONGER HOLDS (swapped or rebuilt since): the same set, named for one the plan has not got.
  const gone = { ...events.find(e => e.type === 'set'), id: 'gone-1', exerciseId: 'zercher_squat', name: 'Zercher Squat' }
  await arrive([...events, gone])
  await later(44); await openApp('home') // Friday: a day with no session of its own
  const line = await lateLine(), rows = await saved(DAY)
  check('C7. two days later: saved to their own day, and the one that day no longer holds is kept and said, with why', rows.length === 3 && /2 sets from your watch saved to Wednesday/.test(line)
    && /1 set from your watch wasn't saved \(Zercher Squat\): not in Wednesday's session any more\. Tell the coach what you did/.test(line), { rows, line })
  await shoot('watch-joined-left')
  await press('Undo')
  const back = await saved(DAY), after = await lateLine()
  check('C8. Undo takes back exactly those two; the other is still said', back.join() === before.join() && !/saved to/.test(after) && /Zercher/.test(after), { back, after })
  const on = []
  for (const name of ['nutrition', 'exercise', 'tools', 'chat', 'dashboard']) { await tab(name); on.push({ name, ...(await clear()), says: /Zercher/.test(await lateLine()) }) }
  await ev(`location.hash = '#/nutrition/grocery'`); await wait(2500); on.push({ name: 'grocery', ...(await clear()), says: /Zercher/.test(await lateLine()) }); await shoot('watch-joined-late-grocery')
  await tab('chat'); await shoot('watch-joined-late-chat'); await tab('nutrition')
  check('C9. ...on every tab, the chat and the shopping list too, over nothing on any of them', on.every(x => x.says && x.ok), on.filter(x => !x.says || !x.ok))
  // ONE FAR OFF HIS WEIGHT, from the same day: asked about, and saved on his word.
  await arrive([{ ...events.find(e => e.type === 'set'), id: 'odd-1', setNumber: 3, reps: 90, saw: { reps: 90, kg: 20 }, at: events.find(e => e.type === 'set').at + 9000 }]); await ev('window.__wake()'); await wait(3000)
  const asks = await lateLine(), held = (await saved(DAY)).length; await shoot('watch-joined-ask')
  const yes = await press('Save it')
  check('C9b. an odd set is asked about, and saved once he says so', new RegExp(`From your watch: ${ROW}, .* × 90 on Wednesday\\. Is that right\\?`).test(asks) && held === 1 && yes && (await saved(DAY)).some(x => x.startsWith(ROW) && x.endsWith(' x 90')) && !/Is that right/.test(await lateLine()), { asks, rows: await saved(DAY) })
  await press('Undo')
  await shut(); await openApp('home')
  check('C10. ...and after the app is closed and opened, the undone sets not saved again', /Zercher/.test(await lateLine()) && (await saved(DAY)).length === 1, { line: await lateLine(), rows: await saved(DAY) })
  await press('Dismiss')
  check('C11. Dismiss lets it go, there and on the watch', (await lateLine()) === '' && !(await ev(`localStorage.getItem('fitplan_watch_sets') || '[]'`)).includes('gone-1'))
}
if (part('C3')) {
  // DONE ON BOTH: the lift finished on the phone too, while the watch was away.
  await morning(); await pick(LIFT); inReach = false; await w('reach', { v: false }); await log(); await log()
  for (let i = 0; i < 3; i++) await logOnPhone(LIFT)
  const before = await saved(DAY); await shut(); inReach = true; await w('reach', { v: true }); await w('end'); await arrive(await sent())
  await later(20); await openApp('home')
  check('C12. a lift already finished that day takes no more by itself: nothing written over, and said', before.length === 3 && (await saved(DAY)).join() === before.join() && /2 sets from your watch weren't saved \(Barbell Squats\): every set was already logged on Wednesday/.test(await lateLine()), { before, rows: await saved(DAY), line: await lateLine() })
}
if (part('C3')) {
  await morning(); await shut()
  await pick(LIFT); const one = await log()
  await later(12.5) // half past midnight, still in the same session
  const s = await see(), two = await log(); await w('end'); await arrive(await sent())
  await later(8); await openApp('home')
  const rows = await saved(DAY)
  check('C13. sets logged after midnight go to the session\'s own day', s.date === DAY && values(rows).join() === [one, two].map(x => `${LIFT} ${x.line}`).join() && (await saved('2026-09-17')).length === 0, { s: s.date, rows })
}

if (part('X')) console.log('\n  X. A WORKOUT OF HIS OWN, BY THE SAME RULES')
if (part('X')) {
  await morning('&today-swapped&own-hotel')
  const PRESS = 'Dumbbell Bench Press'
  const card = () => ev(`(() => { const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_own_workouts_v1:')); return JSON.parse(localStorage.getItem(k) || '[]').flatMap(w => w.items.filter(i => i.name === '${PRESS}').flatMap(i => i.sets.map(s => s.done ? s.weight + 'x' + s.reps : '-'))).join(' ') })()`)
  const tick = label => clickAt(`document.querySelector('[data-testid="own-workout"] [aria-label="${label}"]')`)
  await pick(PRESS); await log(); await settle(); await log(); await settle()
  await clickAt(`document.querySelector('button[data-testid="own-day-workout"]')`); await wait(1200)
  const un = await tick(`Undo ${PRESS} set 1`); await wait(900); await settle()
  check('X1. a set unticked on the phone: the watch counts one fewer', un && (await card()) === '- 20x8 -' && of(await see(), PRESS) === 1, { card: await card(), lifts: (await see()).lifts })
  await pick(PRESS); await w('kg', { v: 22 }); await log(); await settle()
  check('X2. his next set goes in the open row, at the weight he set, and both count it', (await card()) === '22x8 20x8 -' && (await saved(DAY)).join() === `${PRESS} 51: 22 x 8,${PRESS} 52: 20 x 8` && of(await see(), PRESS) === 2 && (await see()).pending === '', { card: await card(), rows: await saved(DAY), watch: await see() })
  // THE WORKOUT IS OPEN ON THE PHONE all this while: his tick there never writes over what the watch has just put in.
  await tick(`Save ${PRESS} set 3`); await wait(900); await settle()
  check('X3. ...and a tick on the open sheet keeps the watch\'s set', (await card()) === '22x8 20x8 20x8' && (await saved(DAY)).length === 3, { card: await card(), rows: await saved(DAY) })
  await shoot('watch-joined-own')
  await tick(`Undo ${PRESS} set 2`); await wait(900); await settle()
  await w('undo', { name: PRESS }); await settle()
  const c = await card()
  check('X4. Undo on the watch takes back the set it names', c === '- - 20x8' && (await saved(DAY)).length === 1, { card: c, rows: await saved(DAY) })
  // Its rows filled on the phone while the watch is away: a set done and taken back there leaves them alone.
  inReach = false; await w('reach', { v: false }); await pick(PRESS); await log(); await w('undo', { name: PRESS })
  for (const n of [1, 2]) { await tick(`Save ${PRESS} set ${n}`); await wait(900) }
  const filled = await card(); inReach = true; await w('reach', { v: true }); await settle()
  check('X5. a set taken back on the watch before it had a row takes no other off', !filled.includes('-') && (await card()) === filled && (await saved(DAY)).length === 3 && (await see()).pending === '', { filled, card: await card(), rows: await saved(DAY) })
  // Taken off on the phone and ticked again there, the watch out of reach: its Undo of the old set leaves the new one.
  await tick(`Undo ${PRESS} set 3`); await wait(900); await settle(); await pick(PRESS); await log(); await settle()
  inReach = false; await w('reach', { v: false }); await tick(`Undo ${PRESS} set 3`); await wait(900); await tick(`Save ${PRESS} set 3`); await wait(900); await w('undo', { name: PRESS })
  inReach = true; await w('reach', { v: true }); await settle()
  check('X5b. an Undo on the watch of a set he had taken off on the phone leaves the one he ticked there since', !(await card()).includes('-') && (await saved(DAY)).length === 3, { card: await card(), rows: await saved(DAY) })
  // The watch's Undo lands in the very moment he taps another lift here, before the sheet has drawn it.
  await ev(`(() => { const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_own_workouts_v1:')), all = JSON.parse(localStorage.getItem(k)); all.flatMap(w => w.items).find(i => i.name === '${PRESS}').sets[0].done = false
    localStorage.setItem(k, JSON.stringify(all)); document.querySelector('[data-testid="own-workout"] [aria-label="Save Push-Ups set 1"]').click() })()`)
  await wait(900)
  check('X6. ...a tap on the open sheet in the same moment does not bring its set back', (await card()).startsWith('- ') && values(await saved(DAY)).some(x => x.startsWith('Push-Ups')), { card: await card(), rows: await saved(DAY) })
}

if (part('S')) console.log('\n  S. A NEW PLAN WITH THE WATCH\'S SETS STILL WAITING')
if (part('S')) {
  await morning(); await pick(LIFT); await w('kg', { v: (await see()).kg * 2 }); await log(); await settle()
  await clickAt(`document.querySelector('[data-tour="settings"] button:last-of-type')`); await wait(900)
  await clickAt(`[...document.querySelectorAll('[role="menuitem"]')].find(b => /Profile/.test(b.textContent))`); await wait(2500)
  await clickAt(button('/^Start a new plan/')); await wait(1500)
  const line = await ev(`document.querySelector('[data-testid="new-plan-watch-sets"]')?.textContent ?? ''`); await shoot('watch-joined-new-plan')
  check('S1. it says what would be lost, and where to save it', line === "1 set from your watch isn't saved yet, and a new plan would lose it. Open Exercise and save or dismiss it first, then start again.", line)
}

if (JOB.startsWith('D:')) await randomSession(Number(JOB.slice(2)), { ...d, w, see, toWatch, toPhone, sent, settle, morning, shut, later, arrive, openApp, press, closed, lateLine, said, tab, open, row, clickAt, wait,
  reach: async v => { inReach = v; await w('reach', { v }) }, inReach: () => inReach, now: () => now, day: DAY, notes: () => heard,
  /** When the watch says a set was done: what its row on the phone must say. */ setAt: async id => (await w('at', { id })).at,
  /** A minute passes for both. */ minute: async () => { await ev('window.__clockAhead(61)'); await setClock() } })

watch?.off()
await finish('PASSED')
