// ---------------------------------------------------------------------------
// THE WATCH'S SETS FOUND ON ANOTHER DAY, AND WHERE ANY OF ITS SETS GO (the third round, 23 Dec 2026). The fast half of
// verify:watch-joined: the phone's own saving run for real against a pretend database, no browser and no watch, so every rule
// is asked by name in a few seconds:
//   1. each set on its own day, plan week, time and numbers (a belt's weight too), once;
//   2. the odd one is kept and asked about, the rest saved; his word saves it;
//   3. what the line says is what was saved, and why something was not;
//   4. the day closed, with an End or none, and when the signal goes half-way;
//   5. Undo leaves the day as it was;
//   6. a phone that lost its own record doubles nothing;
//   7. the same rules for a workout of his own (one function: rowForWatchSet);
//   8. what the watch is told, and for how long; what a sign-out or a new plan would lose; when the watch has been heard out;
//  10. what the review of the join found: two workouts under one number, a request that never answers, Dismiss then Undo.
// NOT PROVED: the screens and the link (verify:watch-joined).
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { noteGpHold } from '../src/lib/gp-hold-now'
const store = new Map<string, string>()
const g = globalThis as unknown as Record<string, unknown>
g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, String(v)) }, removeItem: (k: string) => { store.delete(k) }, clear: () => store.clear(), key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size } }
g.window = globalThis
g.addEventListener ??= () => {}; g.removeEventListener ??= () => {}
g.document ??= { visibilityState: 'visible', addEventListener: () => {}, removeEventListener: () => {} }
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true })
g.location ??= { search: '', href: 'http://x/', hash: '', origin: 'http://x', pathname: '/' }

const { setSupabaseClient } = await import('../src/lib/supabase')
const { makeFakeSupabase } = await import('../.tour-harness/fake-supabase')
const late = await import('../src/lib/watch-late')
const session = await import('../src/lib/watch-session')
const placed = await import('../src/lib/watch-placed')
const sync = await import('../src/lib/watch-saved')
const { getExerciseId } = await import('../src/lib/exercise-db')
const { loadOwnWorkouts, saveOwnWorkout } = await import('../src/lib/own-workout')
const { __resetForTests } = await import('../src/lib/set-log-store')
const heard = await import('../src/lib/watch-caught-up')
const { applyWatchEvents, forThisAccount } = await import('../src/lib/watch-bridge')
const { signOutBlockedBy } = await import('../src/lib/auth')
const { watchSetsAtRisk, watchSetsToSave } = await import('../src/components/WatchSetsAtRisk')
type WatchSet = import('../src/lib/watch-session').WatchSet
type Row = Record<string, unknown>

let ran = 0, failures = 0
// Kept: `run` quiets console.error while it works, and one held up for good would take every failure after it with it.
const cry = console.error.bind(console)
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; cry(`  FAIL: ${name}${detail !== '' ? ` — ${JSON.stringify(detail).slice(0, 500)}` : ''}`) }
}

const PID = 'p-late', MON = '2026-09-14', TODAY = '2026-09-17', START = '2026-08-31T09:00:00' // Monday the 14th is week 3
// Nobody here is waiting for a GP (gp-hold-now.ts: nothing noted is held).
for (const id of [PID]) noteGpHold({ id, health_symptoms: null })
const SQUAT = 'Barbell Squats', PULL = 'Pull-Ups', ROW = 'Seated Cable Row'
const ex = (name: string, sets: number, reps: string, kg: number | null, more: Row = {}) => ({ id: getExerciseId(name), name, sets, reps, rest: '90s', suggested_load: kg ? `${kg}kg` : 'BW', suggested_load_kg: kg, ...more })
const monday = { day: 'Monday', focus: 'Full Body', exercises: [ex(SQUAT, 3, '6-8', 60), ex(PULL, 3, '6-8', null, { suggested_added_load_kg: 5 }), ex(ROW, 2, '10-12', 40)] }
const mesocycle = Array.from({ length: 4 }, (_, i) => ({ week_number: i + 1, days: [monday] })) as never
const profile = { id: PID, weight_kg: 80, equipment_access: 'full_gym', training_experience: 'intermediate', gender: 'male', age: 35 } as never
const ctx = { profileId: PID, today: TODAY, profile, mesocycle, planCreatedAt: START }

let db: Record<string, Row[]> = {}
const reset = (d: Record<string, Row[]> = {}) => {
  store.clear(); __resetForTests()
  db = { workout_sessions: [], exercise_set_logs: [], ...d }
  setSupabaseClient(makeFakeSupabase(db) as never)
  g.__netDown = false; g.__failRead = undefined; g.__failWrite = undefined
}
let n = 0
const at = (h: number, m = 0) => new Date(`${MON}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:07`).getTime()
const set = (name: string, setNumber: number, time: number, more: Partial<WatchSet> = {}): WatchSet => ({ id: `w${++n}`, date: MON, exerciseId: getExerciseId(name), name, setNumber, at: time, ...more })
const queue = (...s: WatchSet[]) => s.forEach(session.queueWatchSet)
const run = async () => { const quiet = console.error; console.error = () => {}; try { return await late.saveLateWatchSets(ctx) } finally { console.error = quiet } }
const rows = () => db.exercise_set_logs.map(l => `${l.exercise_name}${l.is_warmup ? ' w' : ' '}${l.set_number}: ${l.weight_kg || 0}${l.added_load_kg ? `+${l.added_load_kg}` : ''} x ${l.reps_completed}`).sort()
const day = () => db.workout_sessions.find(s => s.date === MON) as Row | undefined
const says = (r: Awaited<ReturnType<typeof run>>) => [...r.days.map(d => late.lateSavedLine(d, TODAY)), ...r.left.map(l => l.say)]
const session0 = (more: Row = {}) => ({ id: 's-mon', profile_id: PID, date: MON, day: 'Monday', week_number: 3, is_completed: false, finished_at: null, duration_minutes: 45, started_at: new Date(at(18)).toISOString(), ...more })
const logged = (name: string, set_number: number, kg: number, reps: number, time: number, more: Row = {}) => ({ id: `l-${name}-${set_number}`, session_id: 's-mon', user_id: PID, exercise_id: getExerciseId(name), exercise_name: name, set_number, weight_kg: kg, reps_completed: reps, is_bodyweight: false, is_warmup: false, drop_index: 0, week_number: 3, day: 'Monday', completed_at: new Date(time).toISOString(), ...more })
const end = (h: number) => session.noteWatchFinish({ date: MON, endedAt: at(h) })

console.log('\n1. Each on its own day, week and time, at the numbers he saw')
{
  reset()
  const past = new Date(`${MON}T23:59:59`).getTime() + 1_800_000
  const s = [set(SQUAT, 1, at(18, 5), { saw: { reps: 8, kg: 62.5 } }), set(SQUAT, 2, at(18, 9), { reps: 7, saw: { reps: 7, kg: 62.5 } }), set(PULL, 1, at(18, 20), { saw: { reps: 6, added: 10 } }), set(PULL, 2, at(18, 25), { saw: { reps: 6, added: 0 } }), set(PULL, 3, past, { saw: { reps: 6 } })]
  queue(...s); end(19)
  const r = await run()
  check('1a. every set saved at what was on the screen: a belt\'s weight as he saw it, none where it showed none, the plan\'s where the watch did not say', rows().join() === [`${PULL} 1: 0+10 x 6`, `${PULL} 2: 0 x 6`, `${PULL} 3: 0+5 x 6`, `${SQUAT} 1: 62.5 x 8`, `${SQUAT} 2: 62.5 x 7`].sort().join(), rows())
  const of = (name: string, k: number) => db.exercise_set_logs.find(l => l.exercise_name === name && l.set_number === k)
  check('1b. ...done when he did it, one past midnight inside its own day', Date.parse(String(of(SQUAT, 2)?.completed_at)) === s[1].at && Date.parse(String(of(PULL, 3)?.completed_at)) >= new Date(`${MON}T23:59:50`).getTime() && Date.parse(String(of(PULL, 3)?.completed_at)) < new Date(`${MON}T24:00:00`).getTime(), db.exercise_set_logs.map(l => l.completed_at))
  check('1c. ...in that day\'s plan week, on that day\'s session', db.exercise_set_logs.every(l => l.session_id === day()?.id) && Number(day()?.week_number) === 3 && day()?.day === 'Monday', day())
  check('1d. ...and one line says how many', says(r).join() === '5 sets from your watch saved to Monday', says(r))
  check('1e. run again, or sent again: nothing twice, nothing said', (queue(...s), says(await run()).length === 0) && rows().length === 5, rows())
  // FOUND BY THE RANDOM SESSION: three alike after midnight, each its own.
  reset(); const night = [1, 2, 3].map(k => set(SQUAT, k, past + k * 60_000, { saw: { reps: 8, kg: 60 } })); queue(...night); end(23); await run(); queue(...night); await run()
  const times = db.exercise_set_logs.map(l => Date.parse(String(l.completed_at)))
  check('1f. three alike after midnight are three, in order, each once', rows().length === 3 && new Set(times).size === 3 && [...times].sort().join() === times.join(), times)
  reset(); queue(...[1, 2].map(k => set(SQUAT, k, past + k, { saw: { reps: 8, kg: 60 } }))); await run()
  check('1g. ...two in one breath too, though they share a moment there', rows().length === 2, rows())
}

console.log('\n2. Asked once, then saved')
{
  reset()
  const big = set(SQUAT, 2, at(18, 10), { kg: 165, saw: { reps: 8, kg: 165 } }), many = set(ROW, 1, at(18, 30), { reps: 60, saw: { reps: 60, kg: 40 } })
  queue(set(SQUAT, 1, at(18, 5), { saw: { reps: 8, kg: 60 } }), big, set(SQUAT, 3, at(18, 15), { saw: { reps: 8, kg: 60 } }), many); end(19)
  const r = await run()
  check('2a. a weight far off and a count nobody does are kept; the rest are saved', rows().join() === [`${SQUAT} 1: 60 x 8`, `${SQUAT} 3: 60 x 8`].join(), rows())
  check('2b. ...each asked about in plain words, with a tap that saves it', says(r).slice(1).join('|') === `From your watch: ${SQUAT}, 165 kg × 8 on Monday. Is that right?|From your watch: ${ROW}, 40 kg × 60 on Monday. Is that right?` && r.left.every(l => l.ask), says(r))
  check('2c. ...still waiting, never told to the watch as saved', session.waitingWatchSets().length === 2 && !sync.watchSavedIds(TODAY).includes(big.id))
  late.saveAnyway([big.id])
  const again = await run()
  check('2d. his word saves it, on its own row; the other is still asked about', rows().includes(`${SQUAT} 2: 165 x 8`) && !rows().some(x => x.startsWith(ROW)) && again.left.length === 1, rows())
  reset()
  queue(set(SQUAT, 1, at(18), { saw: { reps: 8, kg: 130 } }), set(SQUAT, 2, at(18, 5), { kg: 62.5, saw: { reps: 8, kg: 62.5 } }))
  check('2e. a weight the watch only showed him, and an ordinary change, are not asked about', says(await run()).join() === '2 sets from your watch saved to Monday', rows())
}

console.log('\n3. What the line says')
{
  const three = [1, 2, 3].map(k => logged(SQUAT, k, 60, 8, at(18, k)))
  reset({ workout_sessions: [session0()], exercise_set_logs: three })
  queue(set(SQUAT, 1, at(18, 30), { saw: { reps: 8, kg: 60 } }), set(SQUAT, 2, at(18, 34), { saw: { reps: 8, kg: 60 } }))
  let r = await run()
  check('3a. "already logged" when that is why', says(r).join() === `2 sets from your watch weren't saved (${SQUAT}): every set was already logged on Monday.`, says(r))
  reset({ workout_sessions: [session0()], exercise_set_logs: three.slice(0, 1) })
  queue(...[1, 2, 3].map(k => set(SQUAT, k, at(18, 30 + k), { saw: { reps: 8, kg: 60 } })))
  r = await run()
  check('3b. ...and not when it is that he did one more than the session had', says(r).join('|') === `2 sets from your watch saved to Monday|1 set from your watch wasn't saved (${SQUAT}): more sets than Monday's session had. Tell the coach what you did and it can log it.`, says(r))
  reset({ workout_sessions: [session0()], exercise_set_logs: three })
  queue(set(SQUAT, 4, at(18, 30), { saw: { reps: 8, kg: 60 } }))
  check('3c. a set past the plan, on a row he had added that day, goes in', says(await run()).join() === '1 set from your watch saved to Monday' && rows().includes(`${SQUAT} 4: 60 x 8`), rows())
  // Taken back and done again: the phone counts only the plan's three, so the watch's number for it is 3.
  const fourth = set(SQUAT, 4, at(18, 40)); reset({ workout_sessions: [session0()], exercise_set_logs: [...three, logged(SQUAT, 4, 60, 8, at(18, 40))] }); placed.placeWatchSet(fourth, 4)
  queue(set(SQUAT, 3, at(18, 50), { undo: true, undoes: fourth.id }), set(SQUAT, 3, at(18, 55), { saw: { reps: 7, kg: 60 } }))
  check('3c2. ...and one taken back and done again on it', says(await run()).join() === '1 set from your watch saved to Monday' && rows().join().endsWith(`${SQUAT} 4: 60 x 7`), rows())
  reset()
  const a = set(SQUAT, 1, at(18), { saw: { reps: 8, kg: 60 } }), b = set(SQUAT, 2, at(18, 5), { saw: { reps: 8, kg: 60 } })
  queue(a, b, set(SQUAT, 2, at(18, 6), { undo: true, undoes: b.id }), { ...set(SQUAT, 1, at(17, 50), { warmup: true, saw: { reps: 8, kg: 40 } }) }, { ...set(SQUAT, 0, at(18, 30), { effort: 'hard' }) })
  r = await run()
  check('3d. one taken back is not counted, nor a build-up row, which is saved all the same', says(r).join() === '1 set from your watch saved to Monday' && rows().join() === [`${SQUAT} 1: 60 x 8`, `${SQUAT} w1: 40 x 8`].sort().join() && r.days[0].warm === 1, { says: says(r), rows: rows() })
  check('3e. ...how it felt is on its last set', db.exercise_set_logs.find(l => !l.is_warmup)?.rpe != null)
  reset({ workout_sessions: [session0()], exercise_set_logs: three.slice(0, 1) })
  queue(set(SQUAT, 1, at(18, 30), { saw: { reps: 7, kg: 60 } }), set(SQUAT, 2, at(18, 31), { undo: true }))
  check('3d2. an older watch\'s Undo, by number, of one written a moment before: neither there nor said', says(await run()).length === 0 && rows().join() === `${SQUAT} 1: 60 x 8`, rows())
  reset(); queue(set(SQUAT, 1, at(17, 50), { warmup: true, saw: { reps: 8, kg: 40 } }))
  check('3f. only a build-up row: said as one', says(await run()).join() === '1 warm-up from your watch saved to Monday')
  reset(); queue(set('Zercher Squat', 1, at(18), { saw: { reps: 8, kg: 40 } }))
  check('3g. a lift that day never held is kept and said', says(await run()).join() === `1 set from your watch wasn't saved (Zercher Squat): not in Monday's session any more. Tell the coach what you did and it can log it.` && rows().length === 0)
  check('3h. a day further back is named, never a raw date', late.lateDayWords('2026-09-07', TODAY) === 'Monday 7 Sep' && !/\d{4}-/.test(late.lateDayWords('2026-09-30', TODAY)), [late.lateDayWords('2026-09-07', TODAY), late.lateDayWords('2026-09-30', TODAY)])
}

console.log('\n4. The day is closed')
{
  reset(); queue(set(SQUAT, 1, at(18), { saw: { reps: 8, kg: 60 } })); end(19); await run()
  check('4a. at the watch\'s End', day()?.is_completed === true && Date.parse(String(day()?.finished_at)) === at(19) && session.pendingWatchFinish() == null, day())
  reset(); queue(set(SQUAT, 1, at(18, 3), { saw: { reps: 8, kg: 60 } })); await run()
  check('4b. with no End, at its last set', day()?.is_completed === true && Date.parse(String(day()?.finished_at)) === at(18, 3), day())
  for (const withEnd of [true, false]) {
    reset(); queue(set(SQUAT, 1, at(18, 3), { saw: { reps: 8, kg: 60 } })); if (withEnd) end(19)
    // The day is read (three asks), the set is kept on the phone, and the signal goes.
    let asks = 0; g.__failRead = (t: string) => { if (t === 'workout_sessions' && ++asks === 3) queueMicrotask(() => { g.__netDown = true }); return false }
    const r = await run()
    check(`4c. the signal lost half-way (${withEnd ? 'an End' : 'no End'}): the set is kept and said`, says(r).join() === '1 set from your watch saved to Monday' && session.waitingWatchSets().length === 0 && !day(), { says: says(r), day: day() })
    g.__failRead = undefined; g.__netDown = false
    await run()
    check('4d. ...and the day is closed once it is back', rows().length === 1 && day()?.is_completed === true && Date.parse(String(day()?.finished_at)) === (withEnd ? at(19) : at(18, 3)), { day: day(), rows: rows(), close: store.get('fitplan_watch_close'), pending: [...store.keys()], done: session.pendingWatchFinish() })
  }
  reset({ workout_sessions: [session0({ is_completed: true, finished_at: new Date(at(18, 40)).toISOString(), duration_minutes: 38 })], exercise_set_logs: [logged(SQUAT, 1, 60, 8, at(18, 2))] })
  end(19); await run()
  check('4e. a day already closed, with nothing new for it, is left as it is', day()?.duration_minutes === 38 && Date.parse(String(day()?.finished_at)) === at(18, 40), day())
  reset({ workout_sessions: [session0()] }); g.__failRead = (t: string) => t === 'exercise_set_logs' || t === 'workout_sessions'
  queue(set(SQUAT, 1, at(18), { saw: { reps: 8, kg: 60 } }))
  const r = await run()
  check('4f. a day that cannot be read waits, and nothing is written', r.waiting === 1 && rows().length === 0 && session.waitingWatchSets().length === 1, r)
  reset({ workout_sessions: [session0()], exercise_set_logs: [logged(SQUAT, 1, 60, 8, at(18, 2))] }); g.__failRead = (t: string) => t === 'exercise_set_logs'
  queue(set(SQUAT, 1, at(18, 30), { saw: { reps: 7, kg: 60 } })); const half = await run()
  check('4g. ...nor one whose sets alone cannot be read: it would write over them', half.waiting === 1 && rows().join() === `${SQUAT} 1: 60 x 8`, rows())
  reset(); queue(set(SQUAT, 1, at(18, 3), { saw: { reps: 8, kg: 60 } })); end(19); g.__failWrite = (t: string) => t === 'workout_sessions'
  await run(); const open = !day(); g.__failWrite = undefined
  for (const i of (await import('../src/lib/set-log-store')).getDeadLetterItems()) (await import('../src/lib/set-log-store')).retryDeadLetterItem(i.clientId)
  await run()
  check('4h. ...and one the server would not take yet is closed once it does', open && rows().length === 1 && day()?.is_completed === true, { open, day: day(), rows: rows() })
}

console.log('\n5. Undo leaves the day as it was')
{
  const was = [logged(SQUAT, 1, 60, 8, at(18, 2), { rpe: 8 }), logged(ROW, 1, 40, 12, at(18, 20)), logged(ROW, 2, 40, 12, at(18, 22), { rpe: 7 })]
  for (const [name, row] of [['an unfinished day is unfinished again', session0()], ['a finished one is finished when it was', session0({ is_completed: true, finished_at: new Date(at(18, 40)).toISOString(), duration_minutes: 38 })]] as const) {
    reset({ workout_sessions: [{ ...row }], exercise_set_logs: was.map(x => ({ ...x })) })
    queue(set(SQUAT, 2, at(18, 50), { saw: { reps: 8, kg: 60 } }), set(ROW, 0, at(18, 55), { effort: 'easy' })); end(19)
    const r = await run(), mid = day()?.is_completed === true && rows().length === 4 && Number(db.exercise_set_logs.find(l => l.id === `l-${ROW}-2`)?.rpe) !== 7
    const ok = await late.undoLateDay(ctx, r.days[0]), d = day()
    check(`5a. ${name}, its sets, minutes and answers with it`, mid && ok && rows().length === 3 && !!d?.is_completed === !!row.is_completed && (d?.finished_at ?? null) === (row.finished_at ?? null) && d?.duration_minutes === row.duration_minutes && Number(db.exercise_set_logs.find(l => l.id === `l-${ROW}-2`)?.rpe) === 7, { mid, ok, d, rows: rows() })
  }
  reset(); queue(set(SQUAT, 1, at(18), { saw: { reps: 8, kg: 60 } })); end(19)
  const r = await run(), ok = await late.undoLateDay(ctx, r.days[0])
  check('5b. a day that had nothing has nothing', ok && rows().length === 0 && !day())
  queue(set(SQUAT, 1, at(18, 9), { saw: { reps: 7, kg: 60 } })); await run()
  check('5c. ...and takes a set again after it', rows().join() === `${SQUAT} 1: 60 x 7` && db.exercise_set_logs[0].session_id === day()?.id, { rows: rows(), day: day() })
  // AN UNDO AMONG THEM, of a set that was there (saved on the day): the line's Undo brings that one back too.
  const there = () => ({ workout_sessions: [session0()], exercise_set_logs: [logged(SQUAT, 1, 60, 8, at(18, 2), { rpe: 8 }), logged(ROW, 1, 40, 12, at(18, 20), { rpe: 7 })] })
  reset(there()); const before = rows().join()
  const old = set(ROW, 1, at(18, 20)); placed.placeWatchSet(old, 1)
  queue(set(ROW, 1, at(18, 30), { undo: true, undoes: old.id }), set(ROW, 1, at(18, 40), { saw: { reps: 9, kg: 45 } }), set(SQUAT, 2, at(18, 45), { saw: { reps: 8, kg: 60 } }))
  const u = await run(), then = rows().join()
  await late.undoLateDay(ctx, u.days[0])
  const back = db.exercise_set_logs.find(l => l.exercise_name === ROW)
  check('5d. a set the watch took off that was there before is there again, as it was', then === [`${ROW} 1: 45 x 9`, `${SQUAT} 1: 60 x 8`, `${SQUAT} 2: 60 x 8`].sort().join() && rows().join() === before && Number(back?.rpe) === 7 && Date.parse(String(back?.completed_at)) === at(18, 20), { then, now: rows(), back })
  // SAVED IN ONE GO AND TAKEN BACK IN THE NEXT (he is still lifting): one line, and its Undo.
  reset(there()); const one = set(SQUAT, 2, at(18, 45), { saw: { reps: 8, kg: 60 } }), two = set(SQUAT, 3, at(18, 50), { saw: { reps: 8, kg: 60 } })
  queue(one, two); const r1 = await run()
  queue(set(SQUAT, 3, at(18, 55), { undo: true, undoes: two.id }), set(ROW, 1, at(18, 56), { undo: true, undoes: old.id })); placed.placeWatchSet(old, 1)
  const both = late.withMore(r1.days[0], (await run()).days[0])
  const line = late.lateSavedLine(both, TODAY); await late.undoLateDay(ctx, both)
  check('5e. ...a set saved and then taken back is not counted, nor brought back', line === '1 set from your watch saved to Monday' && rows().join() === before, { line, rows: rows() })
}

console.log('\n6. A phone that lost its own record')
{
  reset(); const s = [set(SQUAT, 1, at(18), { saw: { reps: 8, kg: 60 } }), set(SQUAT, 2, at(18, 5), { saw: { reps: 8, kg: 60 } }), set(PULL, 1, at(18, 9), { saw: { reps: 6, added: 10 } })]
  queue(...s); end(19); await run()
  const wipe = () => { const d = db; store.clear(); __resetForTests(); db = d }
  wipe(); queue(...s)
  let r = await run()
  check('6a. the same sets sent again are the same sets', rows().length === 3 && says(r).length === 0 && session.waitingWatchSets().length === 0, rows())
  check('6b. ...and the watch is told so', s.every(x => sync.watchSavedIds(TODAY).includes(x.id)))
  db.exercise_set_logs[0].reps_completed = 5; queue(s[0]); await run()
  check('6b2. ...one he has corrected on the phone since is still that set', rows().length === 3, rows())
  db.exercise_set_logs[0].reps_completed = 8
  wipe(); queue(set(SQUAT, 3, at(18, 5), { saw: { reps: 7, kg: 60 } }))
  r = await run()
  check('6c. another set done the same second at other numbers is another set', rows().length === 4, rows())
}

console.log('\n7. A workout of his own, by the same rules')
{
  const DB = 'Dumbbell Bench Press', own = (finishedAtIso: string | null = null) => ({ id: 'own-1', planId: 'hotel', date: MON, name: 'Hotel', mode: 'live' as const, startedAtIso: new Date(at(17)).toISOString(), finishedAtIso,
    items: [{ kind: 'lift' as const, key: 'a', name: DB, exerciseId: getExerciseId(DB), restSeconds: 90, sets: [1, 2, 3].map(k => ({ setNumber: k, weight: '20', reps: '8', done: k === 2 })) }] })
  const mine = (k: number, time: number, more: Partial<WatchSet> = {}): WatchSet => ({ ...set(DB, k, time, more), exerciseId: 'own:hotel:0' })
  const card = () => loadOwnWorkouts(PID)[0]?.items[0].kind === 'lift' ? (loadOwnWorkouts(PID)[0].items[0] as { sets: { weight: string; reps: string; done: boolean }[] }).sets.map(x => (x.done ? `${x.weight}x${x.reps}` : '-')).join(' ') : ''
  const before = () => ({ workout_sessions: [session0()], exercise_set_logs: [logged(DB, 2, 20, 8, at(17, 10))] })
  reset(before()); saveOwnWorkout(PID, own())
  const a = mine(2, at(17, 20), { kg: 22, saw: { reps: 8, kg: 22 } }), b = mine(3, at(17, 25), { saw: { reps: 7, kg: 20 } })
  queue(a, b); end(18)
  const r = await run()
  check('7a. its number taken, a set goes on the first open row, at what he saw, done when he did it', card() === '22x8 20x8 20x7' && rows().length === 3 && Date.parse(String(db.exercise_set_logs.find(l => l.set_number === 1)?.completed_at)) === a.at, { card: card(), rows: rows() })
  check('7b. ...it is finished with the watch\'s End', Date.parse(loadOwnWorkouts(PID)[0].finishedAtIso ?? '') === at(18))
  await late.undoLateDay(ctx, r.days[0])
  check('7c. Undo: its rows open, and it is not finished', card() === '- 20x8 -' && loadOwnWorkouts(PID)[0].finishedAtIso == null && rows().length === 1, { card: card(), rows: rows() })
  // His set 2 was the watch's, saved on the day; the late sets take it back and fill its row.
  reset(before()); saveOwnWorkout(PID, own()); const mid = mine(2, at(17, 10)); placed.placeWatchSet(mid, 2)
  queue(mine(2, at(17, 40), { undo: true, undoes: mid.id }), mine(2, at(17, 45), { kg: 24, saw: { reps: 6, kg: 24 } })); const ru = await run(), was = card()
  await late.undoLateDay(ctx, ru.days[0])
  check('7c2. ...and a row the watch took back and filled again is as it was', was === '- 24x6 -' && card() === '- 20x8 -' && rows().join() === `${DB} 2: 20 x 8`, { was, card: card(), rows: rows() })
  reset(before()); saveOwnWorkout(PID, own()); queue(mine(2, at(17, 20), { kg: 24, saw: { reps: 6, kg: 24 } })); end(18); const rh = await run()
  const his = loadOwnWorkouts(PID)[0]; saveOwnWorkout(PID, { ...his, items: his.items.map(it => (it.kind === 'lift' ? { ...it, sets: it.sets.map((x, j) => (j === 2 ? { ...x, reps: '5', done: true } : x)) } : it)) })
  if (rh.days[0]) await late.undoLateDay(ctx, rh.days[0])
  check('7c3. ...one he has changed since keeps his change, and loses only the watch\'s row', card() === '- 20x8 20x5' && loadOwnWorkouts(PID)[0].finishedAtIso == null, { card: card(), done: loadOwnWorkouts(PID)[0].finishedAtIso })
  reset(before()); saveOwnWorkout(PID, own()); queue(...[1, 3].map(k => mine(k, new Date(`${MON}T23:59:59`).getTime() + 1_800_000 + k, { saw: { reps: 6, kg: 24 } }))); await run()
  check('7c4. two alike in one breath after midnight are two', card() === '24x6 20x8 24x6' && rows().length === 3, { card: card(), rows: rows() })
  reset(before()); saveOwnWorkout(PID, own())
  queue(a, mine(3, at(17, 30), { undo: true, undoes: a.id })); await run()
  check('7d. an Undo takes back the set it names, not the row of its number', card() === '- 20x8 -' && rows().length === 1, { card: card(), rows: rows() })
  reset(before()); saveOwnWorkout(PID, own())
  queue(...[1, 2, 3].map(k => mine(k, at(17, 20 + k), { saw: { reps: 8, kg: 20 } })))
  check('7e. more than it has rows for: kept and said', says(await run()).join('|').endsWith(`1 set from your watch wasn't saved (${DB}): more sets than Monday's session had. Tell the coach what you did and it can log it.`) && card() === '20x8 20x8 20x8')
  reset(before()); saveOwnWorkout(PID, own())
  queue(mine(1, at(17, 20), { kg: 400, saw: { reps: 8, kg: 400 } }))
  check('7f. the plan\'s hard stop holds, and says why', /^1 set from your watch wasn't saved\. Dumbbell Bench Press: 400 kg is over/.test(says(await run()).join()), says(await run()))
  reset(before()); saveOwnWorkout(PID, own()); end(18); await run()
  check('7g. an End for a day with none of the watch\'s sets in it does not finish it', loadOwnWorkouts(PID)[0].finishedAtIso == null)
  // The phone wiped: the saved workout comes back with his account, the one he did does not; his set is in the day's log.
  const { saveOwnPlan } = await import('../src/lib/own-workout-plans')
  const plan = { id: 'hotel', name: 'Hotel', onDates: [MON], updatedAt: START, items: [{ kind: 'lift' as const, key: 'a', name: DB, exerciseId: getExerciseId(DB), sets: 3, reps: '8', weight: '20', restSeconds: 90 }] }
  reset({ workout_sessions: [session0()] }); saveOwnPlan(PID, plan, START); const a1 = mine(1, at(17, 20), { kg: 22, saw: { reps: 8, kg: 22 } }); queue(a1); await run()
  store.clear(); __resetForTests(); saveOwnPlan(PID, plan, START); queue(a1); await run()
  check('7h. its record gone and the set sent again: ticked as it was, never logged twice', card() === '22x8 - -' && rows().join() === `${DB} 51: 22 x 8`, { card: card(), rows: rows() })
  reset(before()); placed.placeWatchSet(a1, 2)
  check('7i. the plan\'s own set of the same lift is never taken for his workout\'s', placed.heldWatchIds(MON, [{ exercise_id: getExerciseId(DB), exercise_name: DB, set_number: 2 } as never]).length === 0 && placed.heldWatchIds(MON, [{ exercise_id: 'own:hotel:0', exercise_name: '', set_number: 2 } as never]).join() === a1.id)
}

console.log('\n7b. The plan\'s sets and his own workout\'s of the same lift, one day')
{
  const plan3 = [1, 2, 3].map(k => logged(SQUAT, k, 60, 8, at(18, k))), own3 = [51, 52, 53].map(k => logged(SQUAT, k, 30, 12, at(12, k - 50)))
  reset({ workout_sessions: [session0()], exercise_set_logs: [...own3, ...plan3] })
  queue(set(SQUAT, 3, at(18, 30), { saw: { reps: 8, kg: 60 } }))
  let r = await run()
  check('7i. the plan\'s three are in: one more is asked about, never put on a "set 4" the card never had', rows().length === 6 && /more sets than|every set was already logged/.test(says(r).join()), { says: says(r), rows: rows() })
  reset({ workout_sessions: [session0()], exercise_set_logs: [...own3, ...plan3.slice(0, 2)] })
  queue(set(SQUAT, 3, at(18, 30), { saw: { reps: 7, kg: 60 } }), { ...set(SQUAT, 0, at(18, 31), { effort: 'hard' }) })
  r = await run()
  const rpe = (k: number) => db.exercise_set_logs.find(l => l.set_number === k)?.rpe ?? null
  check('7j. the plan\'s open set is filled, and how it felt is on the plan\'s last set, not his own workout\'s', rows().includes(`${SQUAT} 3: 60 x 7`) && rpe(3) != null && rpe(53) == null, { rows: rows(), plan: rpe(3), own: rpe(53) })
}

console.log('\n8. What the watch is told, and what would be lost')
{
  reset(); sync.noteWatchSaved('2026-09-04', ['old']); sync.noteWatchSaved('2026-09-02', ['older']); sync.noteWatchSaved(MON, Array.from({ length: 300 }, (_, i) => `x${i}`))
  const ids = sync.watchSavedIds(TODAY)
  check('8a. a late save is confirmed for as long as the watch keeps the set: fourteen days', ids.includes('old') && !ids.includes('older') && ids.filter(x => x.startsWith('x')).length === 300, ids.length)
  const java = (await import('fs')).readFileSync('android/wear/src/main/java/uk/co/personaltrainerapp/wear/WatchSync.java', 'utf8')
  check('8b. ...the watch\'s own fourteen', /FORGET_AFTER_MS = 14 \* 24 \* 3600_000L/.test(java))
  const x = set(SQUAT, 1, at(18)), y = set(SQUAT, 2, at(18, 1))
  queue(x, y, set(SQUAT, 2, at(18, 2), { undo: true, undoes: y.id }), set(SQUAT, 0, at(18, 3), { effort: 'easy' }), set(SQUAT, 1, at(17), { warmup: true }))
  check('8c. the sets waiting here are counted, one taken back left out', watchSetsToSave() === 1, watchSetsToSave())
  check('8d. a sign-out says so, before anything of the phone\'s own', signOutBlockedBy({ sets: 1, planChange: false, watch: watchSetsAtRisk('signing out', 'then sign out', 2) }) === "2 sets from your watch aren't saved yet, and signing out would lose them. Open Exercise and save or dismiss them first, then sign out." && signOutBlockedBy({ sets: 0, planChange: false, watch: watchSetsAtRisk('signing out', 'then sign out', 0) }) == null)
  check('8e. ...and a new plan', watchSetsAtRisk('a new plan', 'then start again') === "1 set from your watch isn't saved yet, and a new plan would lose it. Open Exercise and save or dismiss it first, then start again.")
  // The belt, over the link; and what is sent to the watch.
  store.delete('fitplan_watch_sets')
  await applyWatchEvents(forThisAccount([], PID).concat([{ type: 'set', id: 'belt', date: TODAY, exerciseId: 'pull_ups', name: PULL, setNumber: 1, at: 1, saw: { reps: 6, added: 10 } }]), { profileId: PID, body: { weightKg: 80, age: 35, gender: null } })
  check('8f. the belt\'s weight he saw is read, and is what his set is saved at', session.doneNumbers(session.waitingWatchSets()[0]).kg === 10, session.waitingWatchSets())
  const sent = JSON.parse(session.watchTodayPayload({ date: TODAY, title: 'x', estimatedMax: null, rows: [{ id: 'a', name: PULL, sets: 3, reps: '6', suggestedLoad: 'BW', addedLoadKg: 10, restSeconds: 60, done: 0 }, { id: 'b', name: PULL, sets: 3, reps: '6', suggestedLoad: 'BW', addedLoadKg: null, restSeconds: 60, done: 0 }, { id: 'c', name: SQUAT, sets: 3, reps: '6', suggestedLoad: '60kg', restSeconds: 60, done: 0 }] })!)
  check('8g. the watch is sent what hangs from the belt, 0 for none, and nothing for a bar', sent.exercises[0].added === 10 && sent.exercises[1].added === 0 && !('added' in sent.exercises[2]), sent.exercises)
  // He deletes it on the phone and ticks the row again: the row is his, and the watch's Undo of the old set leaves it.
  const gone = set(ROW, 3, at(18)), mine = [{ exercise_id: gone.exerciseId, exercise_name: ROW, set_number: 3 } as never]; placed.placeWatchSet(gone, 3)
  const held = placed.heldWatchIds(MON, mine).includes(gone.id); placed.letGoOfRow(MON, gone.exerciseId, 3, true); const still = placed.heldWatchIds(MON, mine).includes(gone.id); placed.letGoOfRow(MON, gone.exerciseId, 3)
  check('8h0. a row he took off on the phone is not the watch\'s any more: its Undo leaves what he ticks there next', held && still && !placed.heldWatchIds(MON, mine).includes(gone.id) && placed.rowToUndo(set(ROW, 3, at(18, 5), { undo: true, undoes: gone.id }), mine) === null)
  // One rule for the row: its own if open, else the first, a build-up row only its own.
  check('8h. the row a set goes on', placed.rowForWatchSet({ setNumber: 2 }, [1, 2, 3]) === 2 && placed.rowForWatchSet({ setNumber: 2 }, [3, 1]) === 1 && placed.rowForWatchSet({ setNumber: 2, warmup: true }, [1, 3]) === null && placed.rowForWatchSet({ setNumber: 1 }, []) === null)
}

console.log('\n9. When the watch has been heard out')
{
  const asked = async (ms: number) => { const t = Date.now(); const v = await heard.watchCaughtUp(PID, ms); return { v, ms: Date.now() - t } }
  g.Capacitor = undefined; reset()
  const web = await asked(3000)
  check('9a. the website: at once', web.v === true && web.ms < 60, web)
  const setPhone = (await import('../src/lib/steps-store')).isPhoneApp
  g.__healthAdapterForTest = { platform: 'android' }; g.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android' }
  check('9b. (this is the phone app now)', setPhone() === true)
  let r = await asked(300)
  check('9c. the inbox not read yet: it waits, no longer than it was given, and says it does not know', r.v === false && r.ms >= 290 && r.ms < 900, r)
  heard.noteWatchInboxRead('somebody-else'); r = await asked(200)
  check('9d. ...another profile\'s read is not this one\'s', r.v === false)
  heard.noteWatchInboxRead(PID); r = await asked(3000)
  check('9e. read, with nothing waiting: at once', r.v === true && r.ms < 60, r)
  const { getSessionDateContext, setDevClockOverride } = await import('../src/lib/dev-clock'); setDevClockOverride(PID, TODAY)
  check('9f. (today is the day after the day after)', getSessionDateContext(PID).date === TODAY)
  queue(set(SQUAT, 1, at(18), { saw: { reps: 8, kg: 60 } }), set('Zercher Squat', 1, at(18, 5), { saw: { reps: 8, kg: 40 } })); r = await asked(200)
  check('9g. a set from an earlier day still to be saved: not yet', r.v === false)
  const revision = heard.watchHeardRevision()
  const waits = asked(3000); setTimeout(() => void run(), 250); r = await waits
  check('9h. ...true the moment it is in, one kept and said to him not holding it up', r.v === true && r.ms >= 240 && r.ms < 2000 && rows().length === 1 && session.waitingWatchSets().length === 1, { r, rows: rows() })
  check('9i. ...and what the coach had read of those days is out of date, so it reads them again', heard.watchHeardRevision() > revision, [revision, heard.watchHeardRevision()])
  // THE COACH ASKS IT, before it works anything out; a quiet turn never waits (its quiet still has to reach the server).
  const chat = readFileSync('src/components/ChatAssistant.tsx', 'utf8').replace(/^\s*\/\/.*$/gm, ''), turnAt = chat.indexOf('coachTurnRef.current = async'), turn = chat.slice(turnAt, chat.indexOf('const coachReadKey = [', turnAt))
  const asks = turn.search(/if \(!\(await watchCaughtUp\(profileId\)\) && !\(paused \|\| flagMode === 'quiet'\)\) return/), works = turn.indexOf('await coachTurn({')
  check('9j. the coach\'s turn asks it before it reads the log, and a quiet turn does not wait', turnAt > 0 && asks > 0 && works > asks, [turnAt, asks, works])
  check('9k. ...and its reading is keyed on it', /readKey: `\$\{coachReadKey\}\|\$\{watchHeardRevision\(\)\}\|\$\{waitsForGp\(profile\) \? 'gp' : ''\}`/.test(turn))
}

console.log('\n10. What the review of the join found (25 Dec 2026)')
{
  const DB = 'Dumbbell Bench Press', DBID = getExerciseId(DB)
  const lift = (name: string, setNumbers: number[], done: number[] = []) => ({ kind: 'lift' as const, key: name, name, exerciseId: getExerciseId(name), restSeconds: 90, sets: setNumbers.map(k => ({ setNumber: k, weight: '20', reps: '8', done: done.includes(k) })) })
  const workout = (id: string, ...items: ReturnType<typeof lift>[]) => ({ id, planId: id, date: MON, name: id, mode: 'live' as const, startedAtIso: new Date(at(17)).toISOString(), finishedAtIso: null, items })
  const mine = (ref: string, i: number, name: string, k: number, time: number, more: Partial<WatchSet> = {}): WatchSet => ({ ...set(name, k, time, more), exerciseId: `own:${ref}:${i}` })
  const ticked = (id: string) => loadOwnWorkouts(PID).find(w => w.id === id)?.items.flatMap(it => (it.kind === 'lift' ? it.sets.filter(x => x.done).map(x => `${it.name} ${x.setNumber}`) : [])).join() ?? ''

  // Two workouts begun before either had a set logged: both number that lift from 51.
  reset({ workout_sessions: [session0()] }); saveOwnWorkout(PID, workout('hotel', lift(DB, [51, 52]))); saveOwnWorkout(PID, workout('home', lift(DB, [51, 52])))
  queue(mine('hotel', 0, DB, 1, at(17, 10), { saw: { reps: 8, kg: 20 } }), mine('home', 0, DB, 1, at(20), { saw: { reps: 10, kg: 22 } }))
  let r = await run()
  check('10a. two workouts of his with the same lift: both sets are there, each under a number of its own', rows().length === 2 && rows().join() === [`${DB} 51: 20 x 8`, `${DB} 53: 22 x 10`].join() && ticked('hotel') === `${DB} 51` && ticked('home') === `${DB} 53`, { rows: rows(), hotel: ticked('hotel'), home: ticked('home') })
  await late.undoLateDay(ctx, r.days[0])
  check('10b. ...and Undo takes both off', rows().length === 0 && !ticked('hotel') && !ticked('home'), rows())
  reset({ workout_sessions: [session0()], exercise_set_logs: [logged(DB, 1, 30, 6, at(18))] }); saveOwnWorkout(PID, workout('hotel', lift(DB, [1, 2, 3])))
  queue(mine('hotel', 0, DB, 1, at(19), { saw: { reps: 8, kg: 20 } })); await run()
  check('10c. one begun under the old numbers never writes over the set logged there', rows().join() === [`${DB} 1: 30 x 6`, `${DB} 51: 20 x 8`].join() && ticked('hotel') === `${DB} 51`, { rows: rows(), t: ticked('hotel') })

  // A REQUEST THAT NEVER ANSWERS. The limit's own seconds are run a hundred times faster.
  const real = globalThis.setTimeout
  // Held up for good (the fault itself), nothing after it can answer: said as a failure, never a run that hangs.
  real(() => { cry(`  FAIL: 10. a late save is held up for good (after ${ran} checks)`); process.exit(1) }, 40_000)
  g.setTimeout = ((fn: () => void, ms?: number, ...a: unknown[]) => real(fn, ms && ms > 4000 && ms <= 8000 ? ms / 40 : ms, ...a)) as never
  const never = (...tables: string[]) => { g.__slowTables = Object.fromEntries(tables.map(t => [t, 100_000_000])) }
  const inTime = async <T,>(p: Promise<T>): Promise<T | 'stuck'> => Promise.race([p, new Promise<'stuck'>(res => real(() => res('stuck'), 3000))])
  const { setDevClockOverride } = await import('../src/lib/dev-clock')
  const s1 = () => set(SQUAT, 1, at(18, 3), { saw: { reps: 8, kg: 60 } })
  for (const table of ['workout_sessions', 'exercise_set_logs']) {
    reset({ workout_sessions: [session0()] }); setDevClockOverride(PID, TODAY); heard.noteWatchInboxRead(PID); never(table)
    queue(s1()); const q = await inTime(run()), kept = session.waitingWatchSets().length
    never(); const again = await inTime(run()), told = await heard.watchCaughtUp(PID, 300)
    check(`10d. ${table} never answers: the set waits, and is saved once by the next run`, q !== 'stuck' && q.waiting === 1 && q.days.length === 0 && kept === 1 && again !== 'stuck' && rows().join() === `${SQUAT} 1: 60 x 8` && day()?.is_completed === true, { q, again, rows: rows() })
    check('10e. ...and the coach is not kept waiting', told === true)
  }
  // ...nor on the day's own row, or its moves, asked for next.
  for (const nth of [1, 2]) {
    reset({ workout_sessions: [session0()] }); let k = 0; g.__failRead = (t: string) => { if (t === 'workout_sessions' && ++k === nth) never('workout_sessions'); return false }
    queue(s1()); const q = await inTime(run()); g.__failRead = undefined; never(); const kept = rows().length; await inTime(run())
    check(`10d2. read ${nth + 1} of the day never answers: the same`, q !== 'stuck' && q.waiting === 1 && kept === 0 && rows().length === 1, { q, kept, rows: rows() })
  }
  // The set is in; only the day's own closing is not answered.
  reset({ workout_sessions: [session0()] }); setDevClockOverride(PID, TODAY); heard.noteWatchInboxRead(PID)
  let asks = 0; g.__failRead = (t: string) => { if (t === 'workout_sessions' && ++asks === 5) never('workout_sessions'); return false }
  queue(s1()); const q = await inTime(run()); g.__failRead = undefined
  check('10f. the closing never answered: the set is saved and said, and the coach goes on', q !== 'stuck' && says(q).join() === '1 set from your watch saved to Monday' && rows().length === 1 && !day()?.is_completed && await heard.watchCaughtUp(PID, 300) === true, { q, day: day() })
  never(); const twice = await inTime(run())
  check('10g. ...the next run closes the day, and writes the set no second time', twice !== 'stuck' && says(twice).length === 0 && rows().length === 1 && day()?.is_completed === true && Date.parse(String(day()?.finished_at)) === at(18, 3), { twice, day: day() })
  // The sending itself never answered: it is on the phone, said, and the next one is not held up by it.
  reset({ workout_sessions: [session0()] }); let sends = 0; g.__failRead = (t: string) => { if (t === 'exercise_set_logs' && ++sends === 1) never('exercise_set_logs'); return false }
  const { getLocalSetsForDate } = await import('../src/lib/set-log-store')
  const sent1 = await (queue(s1()), inTime(run())); g.__failRead = undefined; never(); queue(set(SQUAT, 2, at(18, 9), { saw: { reps: 7, kg: 60 } })); const sent2 = await inTime(run())
  check('10g2. the sending never answered: both are on the phone, each once, and said', sent1 !== 'stuck' && sent2 !== 'stuck' && says(sent1).length === 1 && says(sent2).length === 1 && getLocalSetsForDate(PID, MON).rows.map(l => `${l.set_number}x${l.reps_completed}`).sort().join() === '1x8,2x7' && session.waitingWatchSets().length === 0, { sent1, sent2, rows: getLocalSetsForDate(PID, MON).rows.length })
  // Reads that come back after the limit write nothing: the closing they were for has been given up.
  reset({ workout_sessions: [session0()] }); let late4 = 0
  g.__failRead = (t: string) => { if (t === 'workout_sessions' && ++late4 === 6) g.__slowTables = { exercise_set_logs: 900 }; return false }
  queue(s1()); await inTime(run()); g.__failRead = undefined; g.__slowTables = {}
  const openThen = !day()?.is_completed; await new Promise(res => real(res, 1200))
  check('10h. ...a closing given up is not made later by an answer that came late', openThen && !day()?.is_completed, day())
  g.setTimeout = real; never()

  // HIS OWN WORKOUT AS WELL AS THE PLAN'S SESSION, never begun.
  for (const [name, wanted] of [[SQUAT, 'a lift the plan has too'], [DB, 'one it does not']] as const) {
    reset({ workout_sessions: [session0()] }); saveOwnWorkout(PID, workout('hotel', lift(name, [51, 52])))
    queue(mine('hotel', 0, name, 1, at(18), { saw: { reps: 8, kg: 20 } })); end(19); await run()
    check(`10i. late sets of his own workout (${wanted}) do not close the plan's session, and do finish his`, rows().length === 1 && !day()?.is_completed && loadOwnWorkouts(PID)[0].finishedAtIso != null, day())
  }
  reset({ workout_sessions: [session0()] }); saveOwnWorkout(PID, workout('hotel', lift(SQUAT, [1, 2])))
  queue(mine('hotel', 0, SQUAT, 1, at(18), { saw: { reps: 8, kg: 20 } })); end(19); await run()
  check('10j. ...nor those of one begun under the old numbers', rows().length === 1 && !day()?.is_completed, day())
  reset(); saveOwnWorkout(PID, workout('hotel', lift(SQUAT, [51, 52]))); queue(mine('hotel', 0, SQUAT, 1, at(18), { saw: { reps: 8, kg: 20 } }))
  await late.saveLateWatchSets({ ...ctx, mesocycle: Array.from({ length: 4 }, (_, i) => ({ week_number: i + 1, days: [] })) as never })
  check('10k. ...and on a day with no session of the plan\'s, they do close it', rows().length === 1 && day()?.is_completed === true, day())

  // "EVERY SET WAS ALREADY LOGGED", dismissed; then undone on the watch.
  const three = () => ({ workout_sessions: [session0()], exercise_set_logs: [1, 2, 3].map(k => logged(SQUAT, k, 60, 8, at(18, k))) })
  reset(three()); const extra = set(SQUAT, 3, at(18, 30), { saw: { reps: 8, kg: 60 } }); queue(extra)
  r = await run(); placed.dismissWatchSets(MON, r.left[0].ids)
  check('10l. dismissed: it waits no more, and the watch is told', session.waitingWatchSets().length === 0 && sync.watchSavedIds(TODAY).includes(extra.id))
  queue(set(SQUAT, 3, at(18, 31), { undo: true, undoes: extra.id })); await run()
  check('10m. ...and the watch\'s Undo of it leaves the phone\'s own three', rows().length === 3 && session.waitingWatchSets().length === 0, rows())
  const undoing = set(SQUAT, 3, at(18, 40), { undo: true, undoes: 'x' }); queue(undoing); placed.dismissWatchSets(MON, [undoing.id])
  check('10n. ...an Undo he dismisses is not put on a row', placed.placedWatchSet(undoing.id) === null && session.waitingWatchSets().length === 0)
  const src = ['src/components/WatchLate.tsx', 'src/components/exercise/WatchLink.tsx'].map(f => readFileSync(f, 'utf8'))
  check('10o. both Dismiss buttons are that one', /const dismiss = [^\n]*dismissWatchSets\(l\.date, l\.ids\)/.test(src[0]) && /onClick=\{\(\) => \{ dismissWatchSets\(today, \[set\.id\]\)[^\n]*Dismiss</.test(src[1]))

  // THE LINE'S UNDO, after he took the watch's set off and ticked the row himself.
  const { saveSet, deleteSet, flushPending } = await import('../src/lib/set-log-store')
  const his = (name: string, setNumber: number, reps: number) => ({ userId: PID, date: MON, weekNumber: 3, day: 'Monday', exerciseId: getExerciseId(name), exerciseName: name, setNumber, weightKg: 60, repsCompleted: reps, unit: 'reps' as const, isBodyweight: false, completedAtIso: new Date(at(21)).toISOString() })
  reset({ workout_sessions: [session0()] }); queue(set(SQUAT, 1, at(18), { saw: { reps: 8, kg: 60 } }), set(SQUAT, 2, at(18, 5), { saw: { reps: 8, kg: 60 } })); r = await run()
  deleteSet({ userId: PID, date: MON, exerciseId: getExerciseId(SQUAT), setNumber: 1, isWarmup: false, dropIndex: 0 }); saveSet(his(SQUAT, 1, 5)); await flushPending()
  await late.undoLateDay(ctx, r.days[0])
  check('10p. the line\'s Undo leaves a set he logged on that row since, and takes the watch\'s other', rows().join() === `${SQUAT} 1: 60 x 5`, rows())
  reset({ workout_sessions: [session0()], exercise_set_logs: [logged(SQUAT, 1, 60, 8, at(18, 2))] }); const there = set(SQUAT, 1, at(18, 2)); placed.placeWatchSet(there, 1)
  queue(set(SQUAT, 1, at(18, 30), { undo: true, undoes: there.id }), set(SQUAT, 2, at(18, 35), { saw: { reps: 8, kg: 60 } })); r = await run()
  saveSet(his(SQUAT, 1, 5)); await flushPending(); await late.undoLateDay(ctx, r.days[0])
  check('10q. ...nor is one the watch had taken off written back over his', rows().filter(x => x.startsWith(`${SQUAT} 1:`)).join() === `${SQUAT} 1: 60 x 5`, rows())
  reset({ workout_sessions: [session0()] }); saveOwnWorkout(PID, workout('hotel', lift(DB, [51, 52]))); queue(mine('hotel', 0, DB, 1, at(18), { saw: { reps: 8, kg: 20 } })); r = await run()
  deleteSet({ userId: PID, date: MON, exerciseId: DBID, setNumber: 51, isWarmup: false, dropIndex: 0 }); saveSet({ ...his(DB, 51, 8), weightKg: 20 }); await flushPending(); await late.undoLateDay(ctx, r.days[0])
  check('10r. ...and one of his own workout he ticked again stays ticked there too', rows().join() === `${DB} 51: 20 x 8` && ticked('hotel') === `${DB} 51`, { rows: rows(), t: ticked('hotel') })
}

console.log(`\n${ran} checks ran.`)
if (failures) { console.error(`${failures} check(s) failed.`); process.exit(1) }
console.log('All watch-late checks passed.')
process.exit(0)
