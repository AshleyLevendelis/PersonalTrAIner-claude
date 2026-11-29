// ---------------------------------------------------------------------------
// HOW A LIFT FELT, TOLD ABOUT AN EARLIER DAY (handover item 8, 28 Nov 2026, Builder E). PORT 9966. "Last week's bench
// felt easy": the card names that day; Apply puts the answer on that day's own last working set, at that day's time
// (never today's, which would make an old session read as the latest); Undo takes it back. Once the lift is done
// again (today), an answer about last week is kept as history and the card says the next weight goes by the latest.
// The model is stubbed at the fetch boundary.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9966, page: 'chat.html', name: 'chat-lift-effort-past', openOfferDetails: true })
const { send, ev, check, until, wait, go, shoot, finish } = d
await send('Emulation.setFocusEmulationEnabled', { enabled: true })
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      const said = String(JSON.parse((init && init.body) || '{}').message || '')
      const json = b => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } })
      const back = n => { const [y, m, d] = String(window.__todayStr).split('-').map(Number); const x = new Date(Date.UTC(y, m - 1, d - n)); return x.toISOString().slice(0, 10) }
      if (/last week/i.test(said)) return json({ reply: '', proposal: { kind: 'propose_lift_effort', rawArgs: { lift: window.__firstLoadedLift, felt: 'easy', date: back(7) } } })
      const m = /^did (.+?) (\\d+x\\d+ at [\\d.]+ ?kg)$/.exec(said)
      if (m) return json({ reply: '', logWorkout: { date: null, corrects_previous: false, entries: [{ raw_text: said, exercise_phrase: m[1], sets_phrase: m[2] }] } })
      return json({ reply: 'Sure.' })
    }
    return realFetch(url, init)
  }
` })
await go('&earlier=60&started=40')
check('0. the chat is up', (await until(() => ev(`!!document.querySelector('textarea')`), v => v === true, 40)) === true)
const lift = await ev('window.__firstLoadedLift ?? null')
check('0a. a loaded lift with a set a week ago', typeof lift === 'string', lift)
const say = async t => {
  await ev(`(() => { const x = document.querySelector('textarea'); const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(x, ${JSON.stringify(t)}); x.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await wait(300)
  return ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })()`)
}
const lastCard = () => ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); return c ? c.innerText.replace(/\\s+/g, ' ') : null })()`)
const body = () => ev('document.body.innerText')
// The LAST row for that set: the fake inserts an upsert as a new row, where the database updates the one row.
const row = () => ev(`(() => { const all = (window.__fakeDb.exercise_set_logs || []).filter(x => x.set_number === 1 && x.weight_kg === 60); const r = all[all.length - 1]; return r ? { rpe: r.rpe ?? null, at: String(r.completed_at).slice(0, 10), completed: String(r.completed_at), reps: r.reps_completed, kg: r.weight_kg, rows: all.length } : null })()`)
const before0 = await row()
const weekAgo = await ev(`(() => { const [y, m, d] = String(window.__todayStr).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d - 7)).toISOString().slice(0, 10) })()`)

console.log('\n1. Last week’s lift: the card names that day\n')
check('1a. he says how it felt', await say(`last week ${lift} felt easy`))
const c1 = await until(lastCard, v => !!v && /down as too easy/.test(v), 60)
check('1b. a card for THAT day, not today', !!c1 && new RegExp(`put ${lift.replace(/[()]/g, '.')} on \\w+ \\d+ \\w+ down as too easy`).test(c1), c1 ?? (await body()).slice(-300))
check('1c. ...it was his latest, so the next weight hears it', /next weight/i.test(c1 ?? '') && !/goes by that latest session/.test(c1 ?? ''), c1)
await shoot('chat-lift-effort-past-card')
check('1d. Apply', await ev(`(() => { const b = [...document.querySelectorAll('button')].filter(x => /^Apply/.test((x.textContent || '').trim())).pop(); if (!b || b.disabled) return false; b.click(); return true })()`))
const after = await until(row, v => !!v && v.rpe != null, 60)
check('1e. the answer is on that day’s set', !!after && after.rpe != null, after)
check('1f. ...and the set is still on THAT day (never stamped today)', after?.at === weekAgo, { after, weekAgo })
check('1f2. ...ONLY the effort changed: same row, same time, same weight and reps', !!after && !!before0 && after.rows === 1 && after.completed === before0.completed && after.kg === before0.kg && after.reps === before0.reps, { before0, after })

console.log('\n2. Undo takes it back\n')
await ev(`(() => { const b = [...document.querySelectorAll('button')].filter(x => (x.textContent || '').trim() === 'Undo').pop(); if (b) b.click() })()`)
const undone = await until(row, v => !!v && v.rpe == null, 60)
check('2a. the answer is gone again, and nothing else on the row moved', !!undone && undone.rpe == null && undone.rows === 1 && undone.completed === before0?.completed, { undone, before0 })

console.log('\n3. Done again since: kept as history, said so\n')
check('3a. he logs the lift today', await say(`did ${lift} 3x8 at 62 kg`))
await until(body, t => /logged|Logged/.test(t.slice(-400)), 60)
check('3b. ...and says how last week’s felt', await say(`last week ${lift} felt easy`))
const c3 = await until(lastCard, v => !!v && /goes by that latest session/.test(v), 60)
check('3c. the card says the next weight goes by the latest session', /you've done .+ since, so the next weight goes by that latest session/.test(c3 ?? ''), c3)

// 4-5 (28 Nov 2026, the lead's sweep): the newer session read from the STORE, not today's card. A fresh load each, a set
// added to the fake store as input only; which session is the lift's latest is the app's read.
const addSetDaysAgo = (n, otherLift) => ev(`(() => {
  const t = window.__fakeDb.exercise_set_logs.find(x => x.id === 'es-earlier-1'); if (!t) return false
  const at = new Date(Date.parse(t.completed_at) + ${7 - n} * 86400000).toISOString()
  window.__fakeDb.exercise_set_logs.push({ ...t, id: 'es-newer-${'${n}'}', session_id: 'ws-newer', completed_at: at, date: at.slice(0, 10),
    ...(${otherLift ? 'true' : 'false'} ? { exercise_id: 'some-other-lift', exercise_name: 'Some Other Lift' } : {}) })
  return true })()`)

console.log('\n4. A newer session of ANOTHER lift only: last week is still this lift\'s latest\n')
await go('&earlier=60&started=40')
await until(() => ev(`!!document.querySelector('textarea')`), v => v === true, 40)
check('4a. another lift was done three days ago', await addSetDaysAgo(3, true))
check('4b. he says how last week’s felt', await say(`last week ${lift} felt easy`))
const c4 = await until(lastCard, v => !!v && /down as too easy/.test(v), 60)
check('4c. ...the next weight hears it (another lift is not this one)', !!c4 && /next weight/i.test(c4) && !/goes by that latest session/.test(c4), c4)

console.log('\n5. A newer session of THIS lift in the store: kept as history, said so\n')
await go('&earlier=60&started=40')
await until(() => ev(`!!document.querySelector('textarea')`), v => v === true, 40)
check('5a. the lift was done again three days ago', await addSetDaysAgo(3, false))
check('5b. he says how last week’s felt', await say(`last week ${lift} felt easy`))
const c5 = await until(lastCard, v => !!v && /down as too easy/.test(v), 60)
check('5c. the card says the next weight goes by the latest session', /you've done .+ since, so the next weight goes by that latest session/.test(c5 ?? ''), c5)

console.log('\n6. The day\'s log cannot be read: said, never an answer put on the phone\'s copy\n')
await go('&earlier=60&started=40')
await until(() => ev(`!!document.querySelector('textarea')`), v => v === true, 40)
const rowsBefore6 = await ev(`(window.__fakeDb.exercise_set_logs || []).length`)
await ev(`window.__failRead = t => t === 'workout_sessions'`)
check('6a. he says how last week’s felt, while the day cannot be read', await say(`last week ${lift} felt easy`))
const t6 = await until(body, t => /couldn't read what you logged/i.test(t), 60)
await ev('window.__failRead = undefined')
check('6b. the reply says it couldn\'t read that day, and no card', /couldn't read what you logged/i.test(t6) && !/down as too easy/.test((await lastCard()) ?? ''), t6.slice(-300))
check('6c. ...and nothing was written', (await ev(`(window.__fakeDb.exercise_set_logs || []).length`)) === rowsBefore6)
await finish()
