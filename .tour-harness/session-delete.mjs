// verify:session-delete — A WHOLE LOGGED SESSION CAN BE DELETED, WITH UNDO (his ruling 29 Nov 2026, "Delete, with
// Undo"). Session history's ⋮ on a session asks first ("Delete Monday 28 Sep's session, 3 sets? Its cardio stays."),
// then the session goes: its sets, build-ups, drops and efforts, its row and finished state, while the day's cardio
// stays. The week's count on Home drops. Undo writes back exactly what went (every row equal to before, ids and all),
// and the week's count comes back. Reads the real screens on the harness page (real.tsx) through session-driver-lib.
//
// PORT 9883.
// ---------------------------------------------------------------------------
import { boot } from './session-driver-lib.mjs'

const b = await boot({ debugPort: 9883, passed: 'A session deletes with a confirm, its cardio stays, and Undo puts back exactly what went.' })
const { ev, check, finish, tapExpr, q, byText, until, wait, load, shoot, beforeLoad, tick, rowSaved, exerciseNames, rowsExpr, ensureOpen } = b

const goto = async tab => { await ev(`window.location.hash = '#/tab/${tab}'`); await wait(1500) }
const weekCount = async () => { await goto('home'); await until(`!!document.querySelector('[data-home-week-count]')`, 8000); await wait(800); return ev(`document.querySelector('[data-home-week-count]')?.textContent ?? null`) }
const openHistory = async () => {
  await goto('exercise')
  await until(`!!${q('button[aria-label="More options"]')}`, 8000)
  await ev('window.scrollTo(0, 0)'); await wait(300)
  await tapExpr(q('button[aria-label="More options"]'))
  await until(`!!${byText('Session history', '[role="menuitem"]')}`, 3000)
  await ev(`${byText('Session history', '[role="menuitem"]')}?.click()`)
  await until(`document.querySelectorAll('[data-testid="history-session"]').length > 0`, 6000)
  await wait(400)
}
const rowsOf = d => ev(`[...document.querySelectorAll('[data-testid="history-session"], [data-testid="history-cardio-day"]')].filter(n => n.dataset.date === ${JSON.stringify(d)}).map(n => n.getAttribute('data-testid'))`)
const rowExpr = d => `[...document.querySelectorAll('[data-testid="history-session"]')].find(n => n.dataset.date === ${JSON.stringify(d)})`
// What the database holds for the session: compared whole before the delete and after the Undo.
const stored = id => ev(`(() => { const canon = r => Object.fromEntries(Object.keys(r).sort().map(k => [k, r[k]])); return JSON.stringify({ s: (window.__fakeDb.workout_sessions ?? []).filter(r => r.id === ${JSON.stringify(id)}).map(canon), x: (window.__fakeDb.exercise_set_logs ?? []).filter(r => r.session_id === ${JSON.stringify(id)}).sort((a, b) => a.id.localeCompare(b.id)).map(canon), e: (window.__fakeDb.workout_exercises ?? []).filter(r => r.workout_session_id === ${JSON.stringify(id)}).map(canon) }) })()`)

// Harness today is a Wednesday; Monday this week holds the session to delete (a build-up, three working sets with
// their efforts, a drop) and a walk; last Thursday holds another, which must not be touched.
await beforeLoad(`window.__seedDb = (db, ctx) => {
  const day = n => { const d = new Date(ctx.today + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
  const set = (sid, n, s, o) => db.exercise_set_logs.push({ id: sid + '-' + s + (o.is_warmup ? 'w' : '') + (o.drop_index ? 'd' : ''), user_id: ctx.profileId, session_id: sid, exercise_name: 'Goblet Squats', exercise_id: 'goblet-squats', set_number: s, weight_kg: 20, reps_completed: 10, rpe: null, unit: 'reps', is_bodyweight: false, is_warmup: false, drop_index: 0, completed_at: day(n) + 'T12:0' + s + ':00', created_at: day(n) + 'T12:0' + s + ':00', ...o })
  const session = (id, n) => db.workout_sessions.push({ id, profile_id: ctx.profileId, date: day(n), split_type: 'training', day: null, week_number: null, duration_minutes: 42, is_completed: true, started_at: day(n) + 'T12:00:00', finished_at: day(n) + 'T12:42:00', moved_to_date: null, swapped_for_activity: null, session_effort: 7, created_at: day(n) + 'T12:00:00' })
  session('s-mon', -2)
  set('s-mon', -2, 1, { is_warmup: true, weight_kg: 8 })
  set('s-mon', -2, 1, { weight_kg: 24, rpe: 8 })
  set('s-mon', -2, 2, { weight_kg: 24, rpe: 9 })
  set('s-mon', -2, 3, { weight_kg: 24, rpe: 9 })
  set('s-mon', -2, 3, { weight_kg: 16, reps_completed: 8, drop_index: 1 })
  db.cardio_logs.push({ id: 'c-mon', user_id: ctx.profileId, date: day(-2), activity_name: 'Walk', duration_minutes: 25, intensity_rpe: 3, completed_at: day(-2) + 'T18:00:00', created_at: day(-2) + 'T18:00:00' })
  session('s-thu', -6)
  set('s-thu', -6, 1, { weight_kg: 16 })
  set('s-thu', -6, 2, { weight_kg: 16 })
  // For the failure paths (section 6): Sunday, Saturday and Friday, each a session with an exercise row; a day note.
  for (const [id, n] of [['s-sun', -3], ['s-sat', -4], ['s-fri', -5]]) {
    session(id, n)
    set(id, n, 1, { weight_kg: 20 })
    set(id, n, 2, { weight_kg: 20 })
    db.workout_exercises.push({ id: 'we-' + id, workout_session_id: id, exercise_name: 'Goblet Squats', execution_order: 1, sets: 2, created_at: day(n) + 'T12:00:00' })
  }
  db.workout_sessions.push({ id: 's-note', profile_id: ctx.profileId, date: day(-7), split_type: 'training', is_completed: false, swapped_for_activity: 'Walk', created_at: day(-7) + 'T08:00:00' })
  window.__days = { mon: day(-2), thu: day(-6), sun: day(-3), sat: day(-4), fri: day(-5), note: day(-7), profileId: ctx.profileId }
}`)

console.log('\nDELETE A SESSION, WITH UNDO\n')
await load('', { tab: 'home' })
await until(`!!window.__days`, 12000)
const D = await ev('window.__days')
const before = await stored('s-mon')
const thuBefore = await stored('s-thu')
const week0 = await weekCount()
check('0. Home counts Monday\'s session in this week', /^[1-9]\d*\/\d+$/.test(week0 ?? ''), week0)

console.log('\n1. The ⋮ asks first')
await openHistory()
const menu = await ev(`(() => { const b = ${rowExpr(D.mon)}?.querySelector('[data-testid="session-menu"]'); if (!b) return null; const r = b.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2; return [[0, -21], [0, 21], [-21, 0], [21, 0]].map(([dx, dy]) => { const h = document.elementFromPoint(cx + dx, cy + dy); return !!h && (h === b || b.contains(h)) }) })()`)
check('1a. Monday\'s session has a ⋮ whose tap reaches 44px', Array.isArray(menu) && menu.every(Boolean), menu)
await tapExpr(`${rowExpr(D.mon)}?.querySelector('[data-testid="session-menu"]')`)
await until(`!!document.querySelector('[data-testid="session-delete"]')`, 3000)
check('1b. ...with "Delete session" in it', (await ev(`document.querySelector('[data-testid="session-delete"]')?.textContent.trim() ?? null`)) === 'Delete session')
await ev(`document.querySelector('[data-testid="session-delete"]').click()`)
await until(`!!document.querySelector('[data-testid="session-delete-confirm"]')`, 3000)
const ask = await ev(`document.querySelector('[data-testid="session-delete-confirm"] p')?.textContent ?? null`)
check('1c. the question names the day and its working sets (the drop is part of set 3), and says the cardio stays', /^Delete Monday \d+ \w{3}'s session, 3 sets\? Its cardio stays\.$/.test(ask ?? ''), ask)
const listed = await ev(`${rowExpr(D.mon)}?.innerText ?? ''`)
check('1c2. ...the same count the history row shows', /\b3 sets\b/.test(listed) && !/\b4 sets\b/.test(listed), listed)
check('1d. ...and nothing is deleted yet', (await stored('s-mon')) === before)
await shoot('session-delete-ask')
await ev(`document.querySelector('[data-testid="session-delete-no"]').click()`)
await wait(300)
check('1e. "Keep it" closes the question and deletes nothing', !(await ev(`!!document.querySelector('[data-testid="session-delete-confirm"]')`)) && (await stored('s-mon')) === before)

console.log('\n2. Delete')
await tapExpr(`${rowExpr(D.mon)}?.querySelector('[data-testid="session-menu"]')`)
await until(`!!document.querySelector('[data-testid="session-delete"]')`, 3000)
await ev(`document.querySelector('[data-testid="session-delete"]').click()`)
await until(`!!document.querySelector('[data-testid="session-delete-yes"]')`, 3000)
await ev(`document.querySelector('[data-testid="session-delete-yes"]').click()`)
await until(`!!document.querySelector('[data-testid="session-delete-line"]')`, 8000)
await wait(800)
const line = await ev(`document.querySelector('[data-testid="session-delete-line"]')?.innerText.replace(/\\s+/g, ' ').trim() ?? null`)
check('2a. a line says it is gone, with an Undo', /^Monday \d+ \w{3}'s session deleted · Undo$/.test(line ?? ''), line)
const after = JSON.parse(await stored('s-mon'))
check('2b. the session row and every set, build-up and drop are gone', after.s.length === 0 && after.x.length === 0, after)
check('2c. ...the day\'s walk stays, now listed as that day\'s cardio', (await ev(`(window.__fakeDb.cardio_logs ?? []).some(r => r.id === 'c-mon')`)) && JSON.stringify(await rowsOf(D.mon)) === '["history-cardio-day"]', await rowsOf(D.mon))
check('2d. ...and last Thursday\'s session is untouched', (await stored('s-thu')) === thuBefore)
await shoot('session-delete-done')

console.log('\n3. Undo puts back exactly what went')
await ev(`document.querySelector('[data-testid="session-delete-undo"]').click()`)
await until(`!!${rowExpr(D.mon)}`, 8000)
await wait(800)
const back = await stored('s-mon')
const diff = (b1, a1) => { const B = JSON.parse(b1), A = JSON.parse(a1); const out = [`${B.x.length}/${A.x.length} sets, ${B.s.length}/${A.s.length} rows`]; for (const k of ['s', 'x']) B[k].forEach((r, i) => { const o = A[k][i] ?? {}; for (const f of new Set([...Object.keys(r), ...Object.keys(o)])) if (JSON.stringify(r[f]) !== JSON.stringify(o[f])) out.push(`${r.id}.${f}: ${JSON.stringify(r[f])} -> ${JSON.stringify(o[f])}`) }); return out }
check('3a. every row is back as it was: ids, weights, efforts, the build-up, the drop and the finished state', back === before, diff(before, back))
check('3b. ...Monday is a session again and the line has gone', JSON.stringify(await rowsOf(D.mon)) === '["history-session"]' && !(await ev(`!!document.querySelector('[data-testid="session-delete-line"]')`)), await rowsOf(D.mon))

console.log('\n4. The week follows')
await ev(`document.querySelector('[role="dialog"] button[aria-label="Close"], [role="dialog"] [data-dialog-close]')?.click()`)
await wait(500)
const week1 = await weekCount()
check('4a. after the Undo Home counts the week as before', week1 === week0, { week0, week1 })
await openHistory()
await tapExpr(`${rowExpr(D.mon)}?.querySelector('[data-testid="session-menu"]')`)
await until(`!!document.querySelector('[data-testid="session-delete"]')`, 3000)
await ev(`document.querySelector('[data-testid="session-delete"]').click()`)
await until(`!!document.querySelector('[data-testid="session-delete-yes"]')`, 3000)
await ev(`document.querySelector('[data-testid="session-delete-yes"]').click()`)
await until(`!!document.querySelector('[data-testid="session-delete-line"]')`, 8000)
await ev(`document.querySelector('[role="dialog"] button[aria-label="Close"], [role="dialog"] [data-dialog-close]')?.click()`)
await wait(500)
const week2 = await weekCount()
const n = s => Number(String(s ?? '').split('/')[0])
check('4b. with Monday deleted, Home counts one session fewer this week', n(week2) === n(week0) - 1, { week0, week2 })

console.log('\n5. Today\'s session, deleted while its card is open, leaves the card at once; Undo brings it back')
await goto('exercise')
await until(`document.querySelectorAll('[data-exercise-name]').length > 0`, 8000)
const lift = (await exerciseNames()).find(Boolean)
await tick(lift, 0)
await until(`!!${rowsExpr(lift)}[0]?.getAttribute('data-sync')`, 8000)
await wait(2500)
const today = await ev(`(window.__fakeDb.workout_sessions ?? []).find(r => (window.__fakeDb.exercise_set_logs ?? []).some(x => x.session_id === r.id && !String(x.session_id).startsWith('s-')))?.date ?? null`)
const saved = () => rowSaved(lift, 0)
check('5a. a set is ticked on today\'s card and saved', !!today && (await saved()), { today, lift })
await openHistory()
await tapExpr(`${rowExpr(today ?? '')}?.querySelector('[data-testid="session-menu"]')`)
await until(`!!document.querySelector('[data-testid="session-delete"]')`, 3000)
await ev(`document.querySelector('[data-testid="session-delete"]').click()`)
await until(`!!document.querySelector('[data-testid="session-delete-yes"]')`, 3000)
await ev(`document.querySelector('[data-testid="session-delete-yes"]').click()`)
await until(`!!document.querySelector('[data-testid="session-delete-line"]')`, 8000)
await wait(1200)
check('5b. with the history still open, today\'s card no longer shows the set as done', !(await saved()), { saved: await saved() })
await ev(`document.querySelector('[data-testid="session-delete-undo"]').click()`)
await until(`!!${rowExpr(today ?? '')}`, 8000)
await wait(1500)
check('5c. ...and after Undo it is done again, without leaving the screen', await saved(), { saved: await saved() })

console.log('\n6. Failure part-way: only what went is put back, a half-done delete says so, and Undo can always finish')
await goto('home')
const lineOf = () => ev(`document.querySelector('[data-testid="session-delete-line"]')?.innerText.replace(/\\s+/g, ' ').trim() ?? null`)
const deleteVia = async date => {
  await openHistory()
  await tapExpr(`${rowExpr(date)}?.querySelector('[data-testid="session-menu"]')`)
  await until(`!!document.querySelector('[data-testid="session-delete"]')`, 3000)
  await ev(`document.querySelector('[data-testid="session-delete"]').click()`)
  await until(`!!document.querySelector('[data-testid="session-delete-yes"]')`, 3000)
  await ev(`document.querySelector('[data-testid="session-delete-yes"]').click()`)
  await until(`!!document.querySelector('[data-testid="session-delete-line"]')`, 8000)
  await wait(800)
  return lineOf()
}
const closeHistory = async () => { await ev(`document.querySelector('[role="dialog"] button[aria-label="Close"], [role="dialog"] [data-dialog-close]')?.click()`); await wait(500); await goto('home') }
const failOn = rules => ev(`window.__failWrite = (t, o) => ${JSON.stringify(rules)}.some(([tt, oo]) => tt === t && oo === o); true`)
const failOff = () => ev('window.__failWrite = undefined; true')

const sunBefore = await stored('s-sun')
await failOn([['workout_exercises', 'delete']])
const l6a = await deleteVia(D.sun)
await failOff()
check('6a. the exercise rows refuse to go: the sets alone are put back, and it says nothing was deleted', l6a === "Couldn't finish deleting it, so nothing was deleted." && (await stored('s-sun')) === sunBefore, { l6a, diff: diff(sunBefore, await stored('s-sun')) })
await closeHistory()

const satBefore = await stored('s-sat')
await failOn([['workout_sessions', 'delete'], ['exercise_set_logs', 'insert']])
const l6b = await deleteVia(D.sat)
await failOff()
const satMid = JSON.parse(await stored('s-sat'))
check('6b. the row refuses to go and the sets cannot go back: it says it is half done, with an Undo', /^Only part of it was deleted, and it couldn't all be put back\. Tap Undo to put the rest back\. · Undo$/.test(l6b ?? '') && satMid.s.length === 1 && satMid.x.length < 2, { l6b, satMid })
await ev(`document.querySelector('[data-testid="session-delete-undo"]').click()`)
await until(`!document.querySelector('[data-testid="session-delete-line"]')`, 8000)
await wait(800)
check('6c. ...and that Undo finishes the put-back: every row as it was', (await stored('s-sat')) === satBefore, diff(satBefore, await stored('s-sat')))
await closeHistory()

const friBefore = await stored('s-fri')
const l6d = await deleteVia(D.fri)
check('6d. Friday deletes', /session deleted · Undo$/.test(l6d ?? '') && JSON.parse(await stored('s-fri')).s.length === 0, l6d)
await failOn([['exercise_set_logs', 'insert']])
await ev(`document.querySelector('[data-testid="session-delete-undo"]').click()`)
await until(`/part of it went back/.test(document.querySelector('[data-testid="session-delete-line"]')?.innerText ?? '')`, 8000)
await failOff()
const l6e = await lineOf()
check('6e. an Undo whose sets fail after the row went back says so and keeps its Undo', /^Only part of it went back\. Tap Undo again to finish\. · Undo$/.test(l6e ?? '') && JSON.parse(await stored('s-fri')).s.length === 1, l6e)
await ev(`document.querySelector('[data-testid="session-delete-undo"]').click()`)
await until(`!document.querySelector('[data-testid="session-delete-line"]')`, 8000)
await wait(800)
check('6f. ...and a second Undo finishes it: the row it wrote is its own, not "a session again"', (await stored('s-fri')) === friBefore, diff(friBefore, await stored('s-fri')))
await closeHistory()

console.log('\n7. Refused before anything is touched')
await ev(`localStorage.setItem('fitplan_watch_sets', JSON.stringify([{ id: 'w1', date: ${JSON.stringify(D.sun)}, exerciseId: 'goblet-squats', name: 'Goblet Squats', setNumber: 3, at: 1 }])); true`)
const l7a = await deleteVia(D.sun)
await ev(`localStorage.removeItem('fitplan_watch_sets'); true`)
check('7a. a set from the watch still waiting for that day: refused, nothing deleted', l7a === 'Some sets from your watch are still being saved. Try again in a moment.' && (await stored('s-sun')) === sunBefore, l7a)
await closeHistory()
const noteBefore = await stored('s-note')
const r7b = await ev(`window.__sessionDelete().then(m => m.deleteLoggedSession(${JSON.stringify(D.profileId)}, 's-note'))`)
check('7b. a day note (a swapped day, no sets) is refused by the planner itself, whoever asks', r7b && r7b.ok === false && /no logged sets/.test(r7b.reason) && (await stored('s-note')) === noteBefore, r7b)

await finish()
