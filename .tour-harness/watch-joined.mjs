// ---------------------------------------------------------------------------
// THE WATCH AND THE PHONE, JOINED (23 Dec 2026). The whole phone app (app-boot.html, as the phone app) and the watch's own
// classes (wrist/), passing each other the real notes and events, one tap at a time. Each half had its own checks and both
// passed while sets went missing between them: what is held here is the sentence he cares about, EVERY SET LOGGED ON THE
// WATCH ENDS UP SAVED ONCE, ON THE LIFT, THE DAY AND THE WEIGHT HE SAW.
//   A. a note from the phone never undoes what he has just done on the watch;
//   B. a set deleted on the phone: the watch counts one fewer, and its next set goes in the first open row;
//   C. a workout done with the phone app closed is saved to its own day, once, wherever he opens the app, and said;
//   D. a long session of random taps on both, with the phone in and out of reach.
// NOT PROVED: the watch's screens (test:watch-real), the Bluetooth link, or anything on a real watch.
// PORT 9790.  WATCH_SEED=1,2,3 runs only the random session, once for each number; WATCH_PARTS=BC only those parts.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'
import { wrist } from './wrist/wrist.mjs'

const d = await startDriver({ port: 9790, page: 'app-boot.html', name: 'watch-joined', timeoutMs: 1_500_000 })
const { origin, send, ev, check, until, wait, go, clickAt, shoot, finish } = d
// THE PHONE'S HALF OF THE LINK: an inbox that keeps a message until the app says it has it, open or not.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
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

const seeds = process.env.WATCH_SEED?.split(',').map(Number), parts = process.env.WATCH_PARTS
const part = p => (seeds ? p === 'D' : !parts || parts.includes(p))
let watch, inReach = true, now = 0
/** An older watch sends neither what was on its screen nor which set an Undo takes back. */
let oldWatch = false
const w = (cmd, args) => watch.tell(cmd, args)
const see = async () => (await w('screen')).screen
const toWatch = async () => { if (!inReach) return; for (const [kind, json] of (await ev('window.__toWatch.splice(0)')) ?? []) await w(kind, { json }) }
const sent = async () => (await w('sent')).events.map(e => { if (oldWatch) { delete e.saw; delete e.undoes } return e })
const toPhone = async () => { const events = await sent(); if (events.length) await ev(`window.__arrive(${JSON.stringify(events)})`); return events }
/** Both ways until neither has anything left to say: nothing waiting on either, and nothing new for a second. */
const settle = async (tries = 60, each) => {
  for (let i = 0, quiet = 0; i < tries && quiet < 3; i++) {
    const moved = (await toPhone()).length, notes = await ev('window.__toWatch.length')
    await toWatch(); if (each) each(await see()); await wait(350)
    const waiting = await ev(`(JSON.parse(localStorage.getItem('harness_inbox') || '[]').length) + JSON.parse(localStorage.getItem('fitplan_watch_sets') || '[]').length`)
    quiet = moved || notes || waiting ? 0 : quiet + 1
  }
}
/** The working sets the phone has saved on a day, "lift kg x reps", in order. */
const saved = async (date) => ev(`(window.__fakeDb.exercise_set_logs ?? []).filter(l => l.session_id !== 'ws-seen' && !l.is_warmup && (window.__fakeDb.workout_sessions ?? []).find(s => s.id === l.session_id)?.date === ${JSON.stringify(date)}).sort((a, b) => a.exercise_name < b.exercise_name ? -1 : a.exercise_name > b.exercise_name ? 1 : a.set_number - b.set_number).map(l => l.exercise_name + ' ' + l.set_number + ': ' + (l.weight_kg || l.added_load_kg || 0) + ' x ' + l.reps_completed)`)
const lateLine = () => ev(`document.querySelector('[data-testid="watch-late"]')?.innerText ?? ''`)
const tab = async name => { await ev(`location.hash = '#/tab/${name}'`); await wait(1500) }
const setClock = async () => w('clock', { now: await ev('window.__now()') })

const PHONE = '&session-day=1&health=android&seen-loaded=1&clock-runs=1&keep-logs=1'
/** A new phone and a new watch on a training day, the session started on the phone and both in step. */
async function morning() {
  watch?.off(); watch = wrist(); inReach = true; oldWatch = false
  await go(`${PHONE}&clear-storage=1`)
  await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 160)
  await wait(1200)
  if (await ev(`!!(${button('/^Not now$/')})`)) { await clickAt(button('/^Not now$/')); await wait(400) }
  await setClock(); await tab('exercise')
  await clickAt(`document.querySelector('[data-testid="hero-start"]')`); await wait(1200)
  await toWatch(); await w('start'); await settle()
  return see()
}

const LIFT = 'Barbell Squats', ROW = 'Chest-Supported Row', DAY = '2026-09-16'
const open = async lift => { if (!(await ev(`!!${row(lift)}?.querySelector('[data-set-tick]')`))) { await clickAt(`${row(lift)}?.querySelector('[role="button"]')`); await wait(700) } }
const pick = async lift => { let s = (await w('choose', { name: lift })).screen; if (s.warmUp) s = (await w('skipWarmUp')).screen; return s }
const deleteOnPhone = async (lift, n) => { await open(lift); await clickAt(named(lift, `Delete set ${n}`)); await wait(400); const ok = await clickAt(named(lift, `Confirm delete set ${n}`)); await wait(500); return ok }
const logOnPhone = async lift => { await open(lift); const ok = await clickAt(`${row(lift)}?.querySelector('[data-set-tick="open"][data-next-set^="Set "]')`); await wait(1200); return ok }
const of = (s, lift) => s.lifts.find(x => x.name === lift).done
/** Logs the set on the watch's screen; answers with the line the phone should come to hold: that lift, weight and reps. */
const log = async () => { const s = await see(); const r = await w('log'); return { ok: r.logged, lift: s.lift, line: `${s.kg} x ${s.reps}`, screen: r.screen } }
const values = rows => rows.map(r => r.replace(/ \d+: /, ' '))

/** The phone app shut (another page of the same phone): what the watch sends waits in the phone's inbox, unread. */
const shut = async () => { now = await ev('window.__now()'); await send('Page.navigate', { url: `${origin}/closed` }); await wait(1000) }
const later = async hours => { now += hours * 3600e3; await ev(`localStorage.setItem('harness_clock_ahead', String(Number(localStorage.getItem('harness_clock_ahead')) + ${hours * 3600e3}))`); await w('clock', { now }) }
const arrive = events => ev(`(() => { const all = JSON.parse(localStorage.getItem('harness_inbox') || '[]'); all.push(...${JSON.stringify(events)}.map(e => ({ ...e, arrivedAt: ${now} }))); localStorage.setItem('harness_inbox', JSON.stringify(all)) })()`)
const openApp = async name => { await go(PHONE, `#/tab/${name}`); await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"], [data-today-exercises] [data-exercise-name]')`), v => v === true, 120); await setClock(); await wait(2500); await settle(20) }
const press = async word => { const ok = await clickAt(`[...document.querySelectorAll('[data-testid="watch-late"] button')].find(b => b.textContent === ${JSON.stringify(word)})`); await wait(2500); return ok }
const closed = () => ev(`(window.__fakeDb.workout_sessions ?? []).find(s => s.date === '${DAY}')`)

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
  await pick(PRESS); inReach = false; await w('reach', { v: false })
  // ...he logs one of that lift on the phone a rep short, which its next box copies.
  await open(PRESS); const short = await ev(`(() => { const t = ${row(PRESS)}.querySelector('[data-set-tick="open"][data-next-set^="Set "]'), i = document.getElementById(t.dataset.nextRepsBox), v = String(t.dataset.nextReps - 1); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); return v })()`)
  await logOnPhone(PRESS)
  const box = await ev(`${row(PRESS)}.querySelector('[data-set-tick="open"][data-next-set^="Set "]').dataset.nextReps`), seen = await log()
  inReach = true; await w('reach', { v: true }); await settle()
  rows = (await saved(DAY)).filter(x => x.startsWith(PRESS))
  check('A4. a set logged out of reach is saved at the numbers the watch showed, not the ones in the phone\'s box', box === short && rows.length === 2 && rows[0].endsWith(` x ${short}`) && rows[1] === `${PRESS} 2: ${seen.line}` && !seen.line.endsWith(` x ${short}`), { box, short, seen: seen.line, rows })
}

if (part('Q')) console.log('\n  A SET THE PHONE ASKS ABOUT (a weight far above his last)')
if (part('Q')) {
  await morning()
  await pick(LIFT); await log(); await settle()
  const kg = (await see()).kg
  await pick(LIFT); await w('kg', { v: kg * 2 }); const big = await log(); await settle(12)
  check('Q1. it is kept, and he is asked: not saved, not lost', (await saved(DAY)).length === 1 && /set 2 of Barbell Squats didn.t save\. Tap its tick to save it/.test(await said()), { rows: await saved(DAY), said: await said() })
  // The next set, at an ordinary weight, takes the row the question stood on.
  await deleteOnPhone(LIFT, 1); await settle(12)
  await pick(LIFT); await w('kg', { v: kg }); const next = await log(); await settle(20)
  check('Q2. the next set is saved, and the one asked about still waits: never taken as saved by the other\'s row', (await saved(DAY)).length === 1 && values(await saved(DAY)).includes(`${LIFT} ${next.line}`)
    && /Tap its tick to save it/.test(await said()), { rows: await saved(DAY), said: await said() })
  await answer()
  check('Q3. his tap saves it, at the weight he lifted', values(await saved(DAY)).includes(`${LIFT} ${big.line}`) && (await saved(DAY)).length === 2 && (await see()).pending === '', { rows: await saved(DAY), big: big.line })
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

if (part('C')) console.log('\n  C. DONE WITH THE PHONE APP CLOSED, OPENED ANOTHER DAY')
if (part('C')) {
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
  check('C3b. ...in sight, and solid: nothing under it shows through', await ev(`(() => { const e = document.querySelector('[data-testid="watch-late"]'), r = e?.getBoundingClientRect(), bg = e ? getComputedStyle(e).backgroundColor : ''; return !!r && r.top >= 0 && r.bottom < innerHeight / 2 && /^rgb\\(/.test(bg) })()`))
  await shoot('watch-joined-late')
  check('C4. the watch has stopped waiting', (await see()).pending === '', (await see()).pending)
  const s = await closed()
  check('C5. that day\'s session is finished, at the watch\'s end; how the lift felt is on its last set', s?.is_completed === true && Math.abs(Date.parse(s.finished_at) - end) < 60e3 && s.duration_minutes >= 1
    && await ev(`window.__fakeDb.exercise_set_logs.some(l => l.exercise_name === ${JSON.stringify(ROW)} && l.session_id === '${s?.id}' && l.rpe != null)`), s)
  // CLOSED HALF-WAY THROUGH: the sets were written, the phone not yet done with them; and the watch sends them again.
  await shut(); await arrive(events); await ev(`localStorage.setItem('fitplan_watch_sets', ${JSON.stringify(JSON.stringify(events.filter(e => e.type === 'set' && !events.some(u => u.undoes === e.id))))})`); await openApp('home')
  check('C6. closed half-way through, sent again and opened again: never twice, and not said twice', (await saved(DAY)).length === 4 && (await lateLine()) === '', { rows: await saved(DAY), line: await lateLine() })
}
if (part('C')) {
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
  await tab('nutrition')
  check('C9. ...on every tab', /Zercher/.test(await lateLine()), await lateLine())
  await shut(); await openApp('home')
  check('C10. ...and after the app is closed and opened, the undone sets not saved again', /Zercher/.test(await lateLine()) && (await saved(DAY)).length === 1, { line: await lateLine(), rows: await saved(DAY) })
  await press('Dismiss')
  check('C11. Dismiss lets it go, there and on the watch', (await lateLine()) === '' && !(await ev(`localStorage.getItem('fitplan_watch_sets') || '[]'`)).includes('gone-1'))
}
if (part('C')) {
  // DONE ON BOTH: the lift finished on the phone too, while the watch was away.
  await morning(); await pick(LIFT); inReach = false; await w('reach', { v: false }); await log(); await log()
  for (let i = 0; i < 3; i++) await logOnPhone(LIFT)
  const before = await saved(DAY); await shut(); inReach = true; await w('reach', { v: true }); await w('end'); await arrive(await sent())
  await later(20); await openApp('home')
  check('C12. a lift already finished that day takes no more by itself: nothing written over, and said', before.length === 3 && (await saved(DAY)).join() === before.join() && /2 sets from your watch weren't saved \(Barbell Squats\): every set was already logged on Wednesday/.test(await lateLine()), { before, rows: await saved(DAY), line: await lateLine() })
}
if (part('C')) {
  await morning(); await shut()
  await pick(LIFT); const one = await log()
  await later(12.5) // half past midnight, still in the same session
  const s = await see(), two = await log(); await w('end'); await arrive(await sent())
  await later(8); await openApp('home')
  const rows = await saved(DAY)
  check('C13. sets logged after midnight go to the session\'s own day', s.date === DAY && values(rows).join() === [one, two].map(x => `${LIFT} ${x.line}`).join() && (await saved('2026-09-17')).length === 0, { s: s.date, rows })
}

if (part('D')) console.log('\n  D. A LONG SESSION, TAPPED AT RANDOM ON BOTH')
if (part('D')) for (const seed of seeds ?? [20261223]) {
  let r = seed; const rnd = n => { r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; return (r >>> 8) % n }
  await morning()
  const should = [], taps = []
  let undos = 0, onPhone = 0, deletes = 0, away = 0, shuts = 0
  const mine = []
  for (let i = 0; i < 90; i++) {
    const s = await see(), roll = rnd(100)
    if (!s.lift) break
    if (s.warmUp) { await w(rnd(2) ? 'warmUp' : 'skipWarmUp'); taps.push('warm-up'); continue }
    if (roll < 34) { const l = await log(); should.push(`${l.lift} ${l.line}`); mine.push(l.lift); taps.push(`log ${l.lift} ${l.line}`) }
    else if (roll < 48 && s.weighed) { const v = s.kg + s.step * (1 + rnd(3)); await w('kg', { v }); taps.push(`kg ${v}`) }
    else if (roll < 56) { const v = Math.max(1, s.reps - 1 + rnd(3)); await w('reps', { v }); taps.push(`reps ${v}`) }
    else if (roll < 66) { const l = s.lifts[rnd(s.lifts.length)]; if (l.done < l.sets) { await w('choose', { name: l.name }); taps.push(`choose ${l.name}`) } }
    else if (roll < 72 && mine.length) { const lift = mine.pop(); await w('undo', { name: lift }); should.splice(should.map(x => x.startsWith(`${lift} `)).lastIndexOf(true), 1); undos++; taps.push(`undo ${lift}`) }
    else if (roll < 78) { inReach = !inReach; away += inReach ? 0 : 1; await w('reach', { v: inReach }); taps.push(inReach ? 'back in reach' : 'out of reach') }
    else if (roll < 86 && inReach) {
      await settle(); await answer(); const l = s.lifts[rnd(s.lifts.length)], was = await saved(DAY)
      if (of(await see(), l.name) < l.sets && await logOnPhone(l.name)) { const now = await saved(DAY); const one = values(now); for (const v of values(was)) one.splice(one.indexOf(v), 1); should.push(...one); onPhone += one.length; mine.length = 0; taps.push(`phone logs ${one}`) }
      await settle()
    } else if (roll < 92 && inReach) {
      await settle(); await answer(); const rows = await saved(DAY)
      if (rows.length) { const v = rows[rnd(rows.length)], [, lift, n] = /^(.*) (\d+): /.exec(v); if (await deleteOnPhone(lift, n)) { should.splice(should.indexOf(values([v])[0]), 1); deletes++; mine.length = 0; taps.push(`phone deletes ${v}`) } }
      await settle()
    } else if (roll > 95) { await shut(); await openApp('exercise'); if (inReach) await settle(); shuts++; taps.push('phone app closed and opened') }
    else if (inReach && rnd(2)) await settle(3)
    else await toPhone().then(toWatch)
  }
  inReach = true; await w('reach', { v: true }); await settle(40); await answer(); await settle()
  const rows = await saved(DAY), end = await see()
  console.log(`    seed ${seed}: ${taps.length} taps, ${rows.length} sets saved, ${undos} undone, ${onPhone} logged and ${deletes} deleted on the phone, out of reach ${away} times, the phone app closed ${shuts} times`)
  if (rows.length !== should.length) await shoot('watch-joined-random')
  if (!seeds) check('D0. it was a long one: twelve sets or more, with undos, phone sets, phone deletes, time out of reach and the phone app closed', rows.length >= 12 && undos > 0 && onPhone > 0 && deletes > 0 && away > 0 && shuts > 0, { rows: rows.length, undos, onPhone, deletes, away, shuts })
  check('D1. every set is saved once, on its lift, at the weight and reps he saw, and no other', values(rows).sort().join('|') === [...should].sort().join('|'), { said: await said(), missing: should.filter(x => !values(rows).includes(x)), extra: values(rows).filter(x => !should.includes(x)), taps: seeds ? taps.slice(-40) : taps.slice(-12) })
  check('D2. the watch counts what the phone holds, lift by lift, and waits on nothing', end.lifts.every(l => l.done === rows.filter(x => x.startsWith(`${l.name} `)).length) && end.pending === '', { end, rows })
}

watch.off()
await finish('PASSED')
