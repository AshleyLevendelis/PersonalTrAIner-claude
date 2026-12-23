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
// PORT 9731.  WATCH_SEED=n runs another random session.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'
import { wrist } from './wrist/wrist.mjs'

const d = await startDriver({ port: 9731, page: 'app-boot.html', name: 'watch-joined', timeoutMs: 1_500_000 })
const { send, ev, check, until, wait, go, clickAt, shoot, finish } = d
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

let watch, inReach = true
/** An older watch sends neither what was on its screen nor which set an Undo takes back. */
let oldWatch = false
const w = (cmd, args) => watch.tell(cmd, args)
const see = async () => (await w('screen')).screen
const toWatch = async () => { if (!inReach) return; for (const [kind, json] of (await ev('window.__toWatch.splice(0)')) ?? []) await w(kind, { json }) }
const sent = async () => (await w('sent')).events.map(e => { if (oldWatch) { delete e.saw; delete e.undoes } return e })
const toPhone = async () => { const events = await sent(); if (events.length) await ev(`window.__arrive(${JSON.stringify(events)})`); return events }
/** Both ways until neither has anything left to say: nothing waiting on either, and nothing new for a second. */
const settle = async (tries = 60) => {
  for (let i = 0, quiet = 0; i < tries && quiet < 3; i++) {
    const moved = (await toPhone()).length, notes = await ev('window.__toWatch.length')
    await toWatch(); await wait(350)
    const waiting = await ev(`(JSON.parse(localStorage.getItem('harness_inbox') || '[]').length) + JSON.parse(localStorage.getItem('fitplan_watch_sets') || '[]').length`)
    quiet = moved || notes || waiting ? 0 : quiet + 1
  }
}
/** The working sets the phone has saved on a day, "lift kg x reps", in order. */
const saved = async (date) => ev(`(window.__fakeDb.exercise_set_logs ?? []).filter(l => l.session_id !== 'ws-seen' && !l.is_warmup && (window.__fakeDb.workout_sessions ?? []).find(s => s.id === l.session_id)?.date === ${JSON.stringify(date)}).sort((a, b) => a.exercise_name < b.exercise_name ? -1 : a.exercise_name > b.exercise_name ? 1 : a.set_number - b.set_number).map(l => l.exercise_name + ' ' + l.set_number + ': ' + (l.weight_kg || l.added_load_kg || 0) + ' x ' + l.reps_completed)`)
const lateLine = () => ev(`document.querySelector('[data-testid="watch-late"]')?.innerText ?? ''`)
const tab = async name => { await ev(`location.hash = '#/tab/${name}'`); await wait(1500) }
const setClock = async () => w('clock', { now: await ev('window.__now()') })
const ahead = async hours => { await ev(`window.__clockAhead(${hours * 3600})`); await setClock(); await wait(1500) }

/** A new phone and a new watch on a training day, the session started on the phone and both in step. */
async function morning() {
  watch?.off(); watch = wrist(); inReach = true; oldWatch = false
  await go('&session-day=1&health=android&seen-loaded=1&clock-runs=1&clear-storage=1')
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

console.log('\n  A. A NOTE FROM THE PHONE NEVER UNDOES WHAT HE HAS JUST DONE ON THE WATCH')
{
  await morning()
  await pick(LIFT); await w('kg', { v: 42.5 }); await w('reps', { v: 9 })
  await logOnPhone(ROW); await settle()
  let s = await see()
  check('A1. a set logged on the phone on another lift: he is still on the lift he picked, at the weight and reps he set', s.lift === LIFT && s.kg === 42.5 && s.reps === 9 && of(s, ROW) === 1, s)
  await log(); await settle()
  check('A2. ...and that is what the phone saves', (await saved(DAY)).includes(`${LIFT} 1: 42.5 x 9`), await saved(DAY))
  await w('nextExercise'); const next = (await see()).lift
  await logOnPhone(ROW); await settle()
  s = await see()
  check('A3. "Next exercise" stands through the phone\'s next note', next !== LIFT && s.lift === next, { next, s })
  // WITH THE PHONE AWAY, its boxes move on under him: what he saw is what is saved.
  await pick(LIFT); inReach = false; await w('reach', { v: false })
  const seen = await log()
  inReach = true; await w('reach', { v: true }); await settle()
  check('A4. a set logged out of reach is saved at the numbers the watch showed', (await saved(DAY)).includes(`${LIFT} 2: ${seen.line}`), { seen: seen.line, saved: await saved(DAY) })
}

console.log('\n  B. A SET DELETED ON THE PHONE')
{
  await morning()
  await pick(LIFT); await log(); await log(); await settle()
  check('B0. two sets from the watch, saved', (await saved(DAY)).length === 2, await saved(DAY))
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
  const said = await ev(`document.querySelector('[data-testid="watch-sets-waiting"]')?.innerText ?? ''`)
  check('B5. more sets than the lift has are kept and said, never written over one', (await saved(DAY)).length === 3 && (said.match(/Add a set to save it/g) ?? []).length === 2, { said, rows: await saved(DAY) })
  await shoot('watch-joined-full')
  for (let i = 0; i < 2; i++) { await clickAt(`${row(LIFT)}?.querySelector('[data-testid="add-set"]')`); await wait(600); await settle(8) }
  check('B6. "Add set" gives each its row', (await saved(DAY)).length === 5 && !(await ev(`!!document.querySelector('[data-testid="watch-sets-waiting"]')`)), await saved(DAY))
}

console.log('\n  AN OLDER WATCH APP, THE NEW PHONE APP')
{
  await morning(); oldWatch = true
  await pick(LIFT); await log(); await w('kg', { v: 50 }); await log(); await settle()
  const rows = await saved(DAY)
  check('O1. its sets are saved, a changed weight as changed', rows.length === 2 && rows[1].startsWith(`${LIFT} 2: 50 x`), rows)
  await w('undo', { name: LIFT }); await settle()
  check('O2. ...and its Undo takes its last set back', (await saved(DAY)).length === 1 && of(await see(), LIFT) === 1, await saved(DAY))
}

console.log('\n  C. DONE WITH THE PHONE APP CLOSED, OPENED ANOTHER DAY')
/** The morning's phone, its app shut: what the watch sends reaches the phone's inbox and nothing reads it. */
const shut = async () => { await ev(`window.__wakeKept = window.__wake; window.__wake = null`); await tab('home') }
const reopen = async hours => { await ahead(hours); await ev(`window.__wake = window.__wakeKept; document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); window.__wake()`); await wait(4000); await settle(20) }
{
  await morning(); await logOnPhone(LIFT); await settle(); await shut()
  await pick(LIFT); await w('kg', { v: 45 }); const a = await log(), b = await log()
  await pick(ROW); const c = await log()
  await ahead(1); await w('end'); await toPhone()
  check('C0. the watch does not say these are on the phone', /waiting|Saving/.test((await see()).pending), (await see()).pending)
  const before = await saved(DAY)
  await reopen(20)
  const rows = await saved(DAY)
  check('C1. opened on Home the next day: every set is on the day it was done, once, at the numbers he saw, after the one already there', before.length === 1 && rows.length === 4
    && rows[1] === `${LIFT} 2: ${a.line}` && rows[2] === `${LIFT} 3: ${b.line}` && rows[3] === `${ROW} 1: ${c.line}`, { before, rows })
  check('C2. ...none on today', (await saved('2026-09-17')).length === 0, await saved('2026-09-17'))
  const line = await lateLine()
  check('C3. one plain line says so, with Undo', line.startsWith('3 sets from your watch saved to Wednesday') && /Undo/.test(line), line)
  await shoot('watch-joined-late')
  check('C4. the watch has stopped waiting', (await see()).pending === '', (await see()).pending)
  check('C5. that day\'s session is finished, at the watch\'s end', await ev(`(window.__fakeDb.workout_sessions ?? []).some(s => s.date === '${DAY}' && s.is_completed)`))
  await ev(`window.__wake()`); await wait(2500)
  check('C6. never twice', (await saved(DAY)).length === 4, await saved(DAY))
  await clickAt(`[...document.querySelectorAll('[data-testid="watch-late"] button')].find(b => b.textContent === 'Undo')`); await wait(3000)
  const back = await saved(DAY)
  check('C7. Undo takes back exactly those three, and the line goes', back.length === 1 && back[0] === before[0] && (await lateLine()) === '', { back, line: await lateLine() })
}
{
  await morning(); await shut()
  await pick(LIFT); await log(); await log(); await w('end'); await toPhone()
  // THE PLAN CHANGED MEANWHILE: that day holds no such lift any more.
  await ev(`window.__noLift?.()`)
  await reopen(68)
  const line = await lateLine()
  check('C8. opened on a rest day, days later, they are saved to their own day and said', (await saved(DAY)).length === 2 && line.startsWith('2 sets from your watch saved to Wednesday'), { line, rows: await saved(DAY) })
}
{
  await morning(); await shut()
  await pick(LIFT); const one = await log()
  await ahead(12.5) // half past midnight, still in the same session
  const s = await see(); const two = await log(); await w('end'); await toPhone()
  await reopen(0)
  const rows = await saved(DAY)
  check('C9. sets logged after midnight go to the session\'s own day', s.date === DAY && rows.length === 2 && values(rows).join() === [one, two].map(x => `${LIFT} ${x.line}`).join() && (await saved('2026-09-17')).length === 0, { s, rows })
}

console.log('\n  D. A LONG SESSION, TAPPED AT RANDOM ON BOTH')
{
  const seed = Number(process.env.WATCH_SEED) || 20261223
  let r = seed; const rnd = n => { r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; return (r >>> 8) % n }
  await morning()
  const should = [], taps = []
  let undos = 0, onPhone = 0, deletes = 0, away = 0, wrong = null
  const mine = []
  for (let i = 0; i < 90 && !wrong; i++) {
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
      await settle(); const l = s.lifts[rnd(s.lifts.length)], was = await saved(DAY)
      if (of(await see(), l.name) < l.sets && await logOnPhone(l.name)) { const now = await saved(DAY); const one = values(now); for (const v of values(was)) one.splice(one.indexOf(v), 1); should.push(...one); onPhone += one.length; mine.length = 0; taps.push(`phone logs ${one}`) }
      await settle()
    } else if (roll < 92 && inReach) {
      await settle(); const rows = await saved(DAY)
      if (rows.length) { const v = rows[rnd(rows.length)], [, lift, n] = /^(.*) (\d+): /.exec(v); if (await deleteOnPhone(lift, n)) { should.splice(should.indexOf(values([v])[0]), 1); deletes++; mine.length = 0; taps.push(`phone deletes ${v}`) } }
      await settle()
    } else if (inReach && rnd(2)) await settle(3)
    else await toPhone().then(toWatch)
  }
  inReach = true; await w('reach', { v: true }); await settle(80)
  const rows = await saved(DAY), end = await see()
  console.log(`    seed ${seed}: ${taps.length} taps, ${rows.length} sets saved, ${undos} undone, ${onPhone} logged and ${deletes} deleted on the phone, out of reach ${away} times`)
  check('D0. it was a long one: twelve sets or more, with undos, phone sets, phone deletes and time out of reach', rows.length >= 12 && undos > 0 && onPhone > 0 && deletes > 0 && away > 1, { rows: rows.length, undos, onPhone, deletes, away })
  check('D1. every set is saved once, on its lift, at the weight and reps he saw, and no other', values(rows).sort().join('|') === [...should].sort().join('|'), { missing: should.filter(x => !values(rows).includes(x)), extra: values(rows).filter(x => !should.includes(x)), taps: taps.slice(-12) })
  check('D2. the watch counts what the phone holds, lift by lift, and waits on nothing', end.lifts.every(l => l.done === rows.filter(x => x.startsWith(`${l.name} `)).length) && end.pending === '', { end, rows })
}

watch.off()
await finish('PASSED')
