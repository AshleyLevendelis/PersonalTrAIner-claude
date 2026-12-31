// ---------------------------------------------------------------------------
// HIS OWN WORKOUT ON THE WATCH (builder WA1, 19 Dec 2026; his request "build watch support for home and hotel
// workouts"). The rules under it (src/lib/watch-own.ts, watch-own-sets.ts, own-workout-tick.ts):
//   1. which workout the watch gets today: a running one of his alone; one put on today alone when the plan's session
//      is not today's ("instead"), after the plan's when it is ("as well as"); nothing new in any row;
//   2. a designed circuit goes as a Start that runs the PHONE's round timer at the design's numbers, named for it;
//   3. a set from the watch is saved by the own workout's own tick, into that workout, once; Undo takes it off;
//   4. numbers changed on the watch meet the plan's hard stops (kit ceiling, the pregnancy rep floor);
//   5. the Exercise tab sends it, never the plan's session on a day swapped away.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'

const store = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: k => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v) }, removeItem: k => { store.delete(k) },
  clear: () => store.clear(), key: () => null, length: 0,
} as Storage

const { watchOwnToday, watchOwnDay, circuitRoundFor, readOwnRowId, ownRowId } = await import('../src/lib/watch-own')
const { ownWatchSetStep, ownWorkoutStartedOnWatch, isOwnWatchSet } = await import('../src/lib/watch-own-sets')
const { watchTodayPayload, watchKg, watchLoadText } = await import('../src/lib/watch-session')
const { workoutFromPlan } = await import('../src/lib/own-workout-plans')
const { tickOwnSet } = await import('../src/lib/own-workout-tick')
const ctl = await import('../src/lib/watch-timer-control')
type OwnPlan = import('../src/lib/own-workout-plans').OwnPlan
type OwnWorkout = import('../src/lib/own-workout').OwnWorkout
type WatchSet = import('../src/lib/watch-session').WatchSet

let ran = 0
let failures = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== '' ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
const read = (p: string) => readFileSync(p, 'utf8')

const TODAY = '2026-12-19'
const NOW = `${TODAY}T08:00:00.000Z`
const hotel: OwnPlan = {
  id: 'plan-hotel', name: 'Hotel workout', onDates: [TODAY, '2026-12-21'], updatedAt: NOW,
  items: [
    { kind: 'cardio', key: 'c0', activity: 'Warm-up: march, arm circles, leg swings', minutes: '4' },
    { kind: 'lift', key: 'l1', name: 'Push-Ups', exerciseId: 'push-ups', sets: 3, reps: '10-12', weight: '', restSeconds: 60 },
    { kind: 'lift', key: 'l2', name: 'Dumbbell Bench Press', exerciseId: 'db-bench', sets: 3, reps: '8', weight: '20', restSeconds: 90 },
    { kind: 'lift', key: 'l3', name: 'Band Pull-Aparts', exerciseId: 'band-pa', sets: 2, reps: '15', weight: '', restSeconds: 45 },
  ],
}
const circuitPlan: OwnPlan = {
  id: 'plan-circ', name: '20-minute circuit', onDates: [TODAY], updatedAt: NOW,
  items: [
    { kind: 'cardio', key: 'c0', activity: 'Warm-up: march, arm circles, leg swings', minutes: '5' },
    { kind: 'lift', key: 'l1', name: 'Push-Ups', exerciseId: 'push-ups', sets: 3, reps: '40s', weight: '', restSeconds: 60 },
    // All four of its moves, as the designer writes them (22 Dec 2026: the fixture held one move of four, which no plan does).
    { kind: 'cardio', key: 'c2', activity: 'Shadow Boxing', minutes: '' },
    { kind: 'lift', key: 'l3', name: 'Split Squat (Bodyweight)', exerciseId: 'split-squat-bodyweight', sets: 3, reps: '40s', weight: '', restSeconds: 60 },
    { kind: 'lift', key: 'l4', name: 'Plank', exerciseId: 'plank', sets: 3, reps: '40s', weight: '', restSeconds: 60 },
  ],
  circuit: { stations: 4, rounds: 3, workSeconds: 40, restSeconds: 20 },
}

console.log('\n1. Which workout the watch gets today')
{
  const inst = watchOwnToday({ today: TODAY, planShown: false, workouts: [], plans: [hotel] })
  check('a workout of his put on today, the plan\'s session not today\'s: his alone ("instead")', inst.mode === 'instead' && inst.name === 'Hotel workout' && inst.rows.length === 3, inst)
  check('...each row names its item by index, the warm-up cardio left out but counted (own:<plan>:<item>)',
    inst.rows.map(r => r.id).join(',') === 'own:plan-hotel:1,own:plan-hotel:2,own:plan-hotel:3', inst.rows.map(r => r.id))
  check('...the workout\'s own numbers, nothing new: sets, reps, rest and weight as saved',
    inst.rows[1].sets === 3 && inst.rows[1].reps === '8' && inst.rows[1].restSeconds === 90 && watchKg(inst.rows[1]) === 20 && inst.rows[0].reps === '10', inst.rows)
  check('...a bodyweight move shows no kg ("BW", no number to step), a band move reads "Band"',
    watchLoadText(inst.rows[0]) === 'BW' && watchKg(inst.rows[0]) == null && watchLoadText(inst.rows[2]) === 'Band' && watchKg(inst.rows[2]) == null, inst.rows.map(r => r.suggestedLoad))
  check('...every row says whose it is', inst.rows.every(r => r.part === 'Hotel workout'))
  const along = watchOwnToday({ today: TODAY, planShown: true, workouts: [], plans: [hotel] })
  check('the plan\'s session on today too: his goes as well ("alongside"), never in place of it', along.mode === 'alongside' && along.rows.length === 3, along.mode)
  check('nothing of his on today: none', watchOwnToday({ today: TODAY, planShown: true, workouts: [], plans: [{ ...hotel, onDates: ['2026-12-21'] }] }).mode === 'none')
  check('...a deleted one is never sent', watchOwnToday({ today: TODAY, planShown: false, workouts: [], plans: [{ ...hotel, deleted: true }] }).mode === 'none')
  const started = workoutFromPlan(hotel, TODAY, 'live', NOW, () => [1, 2])
  const run = watchOwnToday({ today: TODAY, planShown: true, workouts: [started], plans: [hotel] })
  check('a workout of his RUNNING on the phone is what the watch follows, alone, even beside the plan\'s session', run.mode === 'instead' && run.started === new Date(NOW).getTime() && !run.finished, run)
  check('...its rows keep the same ids as before it started (the watch\'s count is kept)', run.rows.map(r => r.id).join() === inst.rows.map(r => r.id).join(), run.rows.map(r => r.id))
  const oneDone = { ...started, items: started.items.map((it, k) => (k === 2 && it.kind === 'lift' ? { ...it, sets: it.sets.map((s, j) => (j === 0 ? { ...s, done: true } : s)) } : it)) }
  check('...and its sets done are the phone\'s', watchOwnToday({ today: TODAY, planShown: false, workouts: [oneDone], plans: [hotel] }).rows[1]?.done === 1)
  const fin = { ...started, finishedAtIso: `${TODAY}T09:00:00.000Z` }
  check('finished, the plan\'s session not today\'s: shown done; beside the plan\'s session, left alone',
    watchOwnToday({ today: TODAY, planShown: false, workouts: [fin], plans: [hotel] }).finished === true && watchOwnToday({ today: TODAY, planShown: true, workouts: [fin], plans: [hotel] }).mode === 'none')
  check('another day\'s running workout is not today\'s', watchOwnToday({ today: TODAY, planShown: false, workouts: [{ ...started, date: '2026-12-18' }], plans: [] }).mode === 'none')
  check('row ids read back', JSON.stringify(readOwnRowId(ownRowId('plan-hotel', 2))) === '{"ref":"plan-hotel","itemIndex":2}' && readOwnRowId('bench-press') === null)
}

console.log('\n2. A designed circuit: Start runs the phone\'s round timer')
{
  const c = watchOwnToday({ today: TODAY, planShown: false, workouts: [], plans: [circuitPlan] })
  check('a circuit goes as a Start, never as lifts', c.rows.length === 0 && c.circuit?.key === 'circuit:plan-circ', c)
  check('...with its shape and the warm-up before Start', c.circuit?.line === '4 moves × 3 · 40s on, 20s off' && c.circuit?.warmUp === 'Warm up first, 5 min', c.circuit)
  const cfg = circuitRoundFor('circuit:plan-circ', TODAY, [], [circuitPlan])
  check('the phone\'s round for it: every station a work-and-rest interval (the chat\'s Start), named for the workout and day',
    cfg?.rounds === 12 && cfg.workSeconds === 40 && cfg.restSeconds === 20 && cfg.planned?.activity === '20-minute circuit' && cfg.planned.date === TODAY, cfg)
  check('...naming each move for the timer', cfg?.stations?.join() === 'Push-Ups,Shadow Boxing,Split Squat (Bodyweight),Plank', cfg?.stations)
  check('...nothing for another day, or a key that names nothing', circuitRoundFor('circuit:plan-circ', '2026-12-20', [], [circuitPlan]) === null && circuitRoundFor('circuit:nope', TODAY, [], [circuitPlan]) === null && circuitRoundFor('tabata', TODAY, [], [circuitPlan]) === null)
  const startedC = workoutFromPlan(circuitPlan, TODAY, 'live', NOW, () => [])
  check('a circuit started on the phone keeps its shape (the watch still offers Start)', startedC.circuit?.stations === 4 && watchOwnToday({ today: TODAY, planShown: false, workouts: [startedC], plans: [circuitPlan] }).circuit?.key === 'circuit:plan-circ')
  let startedWith: unknown = null
  const api = {
    record: { mode: 'round', running: false, accumulatedMs: 0, startedAtIso: null, roundConfig: null, customRoundConfig: null, countdownMs: null, endedAtIso: null },
    leadInSeconds: 10, startRound: (x: unknown) => { startedWith = x }, startCountdown: () => {}, startClock: () => {}, pauseRound: () => {}, resumeRound: () => {},
    stop: () => {}, start: () => {}, reset: () => {}, lap: () => {}, openLog: () => {},
    circuitFor: (k: string) => circuitRoundFor(k, TODAY, [], [circuitPlan]),
  } as unknown as import('../src/lib/watch-timer-control').WatchTimerApi
  const out = ctl.applyWatchTimerCommand({ cmd: 'start', kind: 'round', key: 'circuit:plan-circ' }, api)
  const sw = startedWith as { rounds?: number; planned?: { activity: string }; leadInSeconds?: number } | null
  check('the watch\'s Start reaches the phone\'s own startRound with the phone\'s numbers, named, his countdown first',
    out.did === 'round circuit:plan-circ' && sw?.rounds === 12 && sw?.planned?.activity === '20-minute circuit' && sw?.leadInSeconds === 10, [out, startedWith])
  startedWith = null
  const none = ctl.applyWatchTimerCommand({ cmd: 'start', kind: 'round', key: 'circuit:plan-circ' }, { ...api, circuitFor: () => null })
  check('...a key the phone cannot find starts nothing, and says so', none.did === 'no such round' && startedWith === null, none)
  check('the watch reads the circuit and starts it by its key (the phone reads the numbers)',
    /JSONObject cc = o\.optJSONObject\("circuit"\);/.test(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/TodayStore.java'))
    && /edge\("Start circuit", true, [^;]*sendTimer\("start", "round", key, 0\)\);/.test(strip(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/MainActivity.java'))))
  check('...and the phone reads it at the moment the start lands, for a circuit: key only',
    /cmd\.key\.startsWith\('circuit:'\)[\s\S]{0,200}circuitRoundOnPhone\(profileRef\.current!, cmd\.key\)/.test(strip(read('src/hooks/useTimers.tsx'))))
}

console.log('\n3. The payload the watch reads')
{
  const own = watchOwnToday({ today: TODAY, planShown: false, workouts: [], plans: [hotel] })
  const j = JSON.parse(watchTodayPayload({ date: TODAY, title: own.name, estimatedMax: null, rows: own.rows, days: [{ date: '2026-12-21', title: 'x', rows: [], circuit: watchOwnDay('2026-12-21', [{ ...circuitPlan, onDates: ['2026-12-21'] }])[0].circuit }] }) ?? '{}')
  check('today\'s rows carry "part" (whose workout), and a day ahead holding only a circuit is still sent', j.exercises?.[0]?.part === 'Hotel workout' && j.days?.[0]?.circuit?.key === 'circuit:plan-circ', j)
  const c = watchOwnToday({ today: TODAY, planShown: false, workouts: [], plans: [circuitPlan] })
  check('a day with only a circuit sends it (never "nothing to send")', JSON.parse(watchTodayPayload({ date: TODAY, title: c.name, estimatedMax: null, rows: [], circuit: c.circuit }) ?? '{}').circuit?.name === '20-minute circuit')
  const ahead = watchOwnDay('2026-12-21', [hotel])
  check('the week ahead: a weekly workout\'s day carries its rows', ahead.length === 1 && ahead[0].rows.length === 3 && watchOwnDay('2026-12-22', [hotel]).length === 0, ahead)
  check('the watch reads "part" and names his lifts by it when they sit beside the plan\'s',
    /x\.part = e\.optString\("part", ""\);/.test(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/TodayStore.java')))
}

console.log('\n4. A set from the watch is saved by his workout\'s own tick, once')
{
  const logged: Array<Record<string, unknown>> = []
  const deleted: Array<Record<string, unknown>> = []
  const me = { equipment_access: 'home_gym', injuries: [], health_conditions: [] } as never
  const base = (workouts: OwnWorkout[], extra: Partial<Parameters<typeof ownWatchSetStep>[1]> = {}) => ({
    profileId: 'p1', today: TODAY, nowIso: NOW, workouts, plans: [hotel], profile: me, weekNumber: 3, day: 'Saturday',
    logOwnSet: (i: Record<string, unknown>) => { logged.push(i); return { id: 'x' } as never },
    deleteSet: (i: Record<string, unknown>) => { deleted.push(i) }, taken: (id: string) => (id === 'db-bench' ? [1, 2] : []), ...extra,
  }) as Parameters<typeof ownWatchSetStep>[1]
  const ws = (over: Partial<WatchSet>): WatchSet => ({ id: 'w1', date: TODAY, exerciseId: ownRowId('plan-hotel', 2), name: 'Dumbbell Bench Press', setNumber: 1, at: 1, ...over })
  const first = ownWatchSetStep(ws({}), base([]))
  const firstW = first.done ? first.workout : undefined
  check('a set for a workout not yet started starts it, as its Start does (live, from the saved workout)', !!firstW && firstW.planId === 'plan-hotel' && firstW.mode === 'live', first)
  check('...saved through logOwnSet with the workout\'s own set number (51, whatever the plan has logged), its weight and reps, never the plan\'s session',
    logged.length === 1 && logged[0].setNumber === 51 && logged[0].weightKg === 20 && logged[0].repsCompleted === 8 && logged[0].exerciseName === 'Dumbbell Bench Press' && logged[0].date === TODAY, logged)
  const lift = firstW?.items[2]
  check('...and the workout\'s own row reads done', lift?.kind === 'lift' && lift.sets[0].done === true && lift.sets[1].done === false)
  logged.length = 0
  const again = ownWatchSetStep(ws({}), base([firstW!]))
  check('the same set again (the watch resends): done, never saved twice', again.done && !again.workout && logged.length === 0, again)
  // ANOTHER SET under a taken number is another set (23 Dec 2026: it was thrown away as "already saved").
  const other = ownWatchSetStep(ws({ id: 'w1b', saw: { reps: 7, kg: 21 } }), base([firstW!]))
  check('another set of the same number goes in the first open row, at the numbers on the watch', other.done && logged.length === 1 && logged[0].setNumber === 52 && logged[0].weightKg === 21 && logged[0].repsCompleted === 7 && (other.workout?.items[2] as { sets: { done: boolean }[] }).sets.map(x => x.done).join() === 'true,true,false', [logged, other])
  logged.length = 0
  const changed = ownWatchSetStep(ws({ id: 'w2', setNumber: 2, reps: 10, kg: 22 }), base([firstW!]))
  check('numbers changed on the watch are the ones saved, and the row shows them', changed.done && logged[0]?.repsCompleted === 10 && logged[0]?.weightKg === 22
    && changed.workout?.items[2].kind === 'lift' && (changed.workout.items[2] as { sets: { weight: string }[] }).sets[1].weight === '22', [logged, changed])
  logged.length = 0
  const undone = ownWatchSetStep(ws({ id: 'w3', undo: true }), base([firstW!]))
  check('"Undo set 1" on the watch deletes that set with the session\'s delete, and the row is open again',
    undone.done && deleted.length === 1 && deleted[0].setNumber === 51 && (undone.workout?.items[2] as { sets: { done: boolean }[] }).sets[0].done === false, [undone, deleted])
  check('...an undo for a set never saved changes nothing', (() => { const n = deleted.length; const r = ownWatchSetStep(ws({ id: 'w4', setNumber: 3, undo: true }), base([firstW!])); return r.done && deleted.length === n && !r.workout })())
  const over = ownWatchSetStep(ws({ id: 'w5', setNumber: 2, kg: 400 }), base([firstW!]))
  check('a weight changed on the watch over his kit\'s ceiling is not saved, and the reason is said', !over.done && over.why === 'refused' && /is over [\d.]+ kg, the most your plan would ever give it with your kit/.test(over.say) && logged.length === 0, over)
  const pregnant = { ...(me as object), health_conditions: ['pregnancy'] } as never
  const low = ownWatchSetStep(ws({ id: 'w6', setNumber: 2, reps: 5 }), base([firstW!], { profile: pregnant }))
  check('while pregnant, reps under 8 changed on the watch are not saved, with the reason', !low.done && /keeps every set at 8 reps or more/.test(low.say) && logged.length === 0, low)
  check('a warm-up or an effort answer for his workout: nothing to save, nothing waits', ownWatchSetStep(ws({ id: 'w7', warmup: true }), base([firstW!])).done && ownWatchSetStep(ws({ id: 'w8', effort: 'easy', setNumber: 0 }), base([firstW!])).done && logged.length === 0)
  const wrong = ownWatchSetStep(ws({ id: 'w9', name: 'Squat' }), base([firstW!]))
  check('a row that no longer holds that lift is not guessed at: it waits, said', !wrong.done && wrong.why === 'missing', wrong)
  const allDone = { ...firstW!, items: firstW!.items.map((it, i) => (i === 2 && it.kind === 'lift' ? { ...it, sets: it.sets.map(x => ({ ...x, done: true })) } : it)) }
  const extra = ownWatchSetStep(ws({ id: 'w10', setNumber: 3 }), base([allDone]))
  check('with every row done it is kept and said, as the plan\'s list does ("Add a set to save it"), never written over one', !extra.done && extra.why === 'full' && logged.length === 0, extra)
  check('only his rows are his: a plan row is never routed here', isOwnWatchSet({ exerciseId: 'own:plan-hotel:2' }) && !isOwnWatchSet({ exerciseId: 'dumbbell-bench-press' }))
  const st = ownWorkoutStartedOnWatch('plan-hotel', Date.parse(`${TODAY}T07:30:00Z`), { today: TODAY, workouts: [], plans: [hotel], taken: () => [] })
  check('started on the watch: begun as of the watch\'s moment; never a second start', st?.startedAtIso === `${TODAY}T07:30:00.000Z` && ownWorkoutStartedOnWatch('plan-hotel', 0, { today: TODAY, workouts: [st!], plans: [hotel], taken: () => [] }) === null, st)
  // AN EARLIER EXERCISE TAKEN OUT ON THE PHONE (25 Dec 2026): the watch's row still names the old place.
  const { ownItemRemoved } = await import('../src/lib/watch-own')
  const { placedWatchSet, heldWatchIds } = await import('../src/lib/watch-placed')
  const { ownRowsDone } = await import('../src/lib/watch-own')
  store.clear(); logged.length = 0; deleted.length = 0
  const old1 = ws({ id: 'm1' }), began = ownWatchSetStep(old1, base([])), begun = began.done ? began.workout! : firstW!
  logged.length = 0
  const cut = { ...begun, items: begun.items.filter((_, i) => i !== 1) }
  ownItemRemoved(begun, 1)
  check('an earlier exercise removed: the set already saved is still known, on its lift\'s new row', placedWatchSet('m1')?.exerciseId === ownRowId('plan-hotel', 1) && heldWatchIds(TODAY, ownRowsDone([cut], TODAY)).join() === 'm1', placedWatchSet('m1'))
  const resent = ownWatchSetStep(old1, base([cut]))
  check('...sent again it is not saved twice', resent.done && logged.length === 0, logged)
  const onto = ownWatchSetStep(ws({ id: 'm2', setNumber: 2 }), base([cut])), ontoW = onto.done ? onto.workout! : cut
  check('...and the next one, still naming the old place, goes to the only exercise of that name', onto.done && logged.length === 1 && logged[0].exerciseName === 'Dumbbell Bench Press' && (ontoW.items[1] as { sets: { done: boolean }[] }).sets.map(x => x.done).join() === 'true,true,false', [onto, logged])
  const off = ownWatchSetStep(ws({ id: 'm3', setNumber: 2, undo: true, undoes: 'm2' }), base([ontoW]))
  check('...an Undo naming the old place takes off that very set', off.done && deleted.length === 1 && deleted[0].setNumber === logged[0]?.setNumber && deleted[0].exerciseId === 'db-bench', deleted)
  const two = { ...cut, items: [...cut.items, { ...cut.items[1], key: 'again' }] }, n0 = logged.length
  check('...two of that name are never guessed between', !ownWatchSetStep(ws({ id: 'm4', exerciseId: ownRowId('plan-hotel', 9) }), base([two])).done && logged.length === n0)
  ownItemRemoved(cut, 1)
  check('...and the removed exercise\'s own sets are on no row', placedWatchSet('m1')?.setNumber === 0, placedWatchSet('m1'))
  // TWO WORKOUTS, ONE LIFT, IN ONE GO: the numbers taken are asked again for each set, on the phone's own sheet too.
  const taken51 = tickOwnSet(cut, 1, 1, { logOwnSet: i => { logged.push(i as never); return { id: 'x' } as never }, taken: () => [51, 52, 53] }, { userId: 'p1', weekNumber: 3, day: 'Saturday' })
  check('a number another workout has taken since is given up: the set is saved, and kept, under the next', taken51.ok && taken51.setNumber === 54 && logged.at(-1)?.setNumber === 54 && (taken51.workout.items[1] as { sets: { setNumber: number }[] }).sets[1].setNumber === 54, taken51)
  // THE SHEET'S TICK IS THE SAME ROAD.
  const r = tickOwnSet(firstW!, 1, 0, { logOwnSet: () => null, taken: () => [] }, { userId: 'p1', weekNumber: 3, day: 'Saturday' })
  check('the own tick refuses a weight nobody lifts with the sheet\'s words', !r.ok && r.say === "That weight is more than anyone lifts, so it wasn't saved.", r)
  const sheet = strip(read('src/components/exercise/OwnWorkoutSheet.tsx'))
  check('the sheet says where the rows went when an exercise is taken out of it', /const removeItem = [\s\S]{0,260}?ownItemRemoved\(at, /.test(sheet))
  const wl = strip(read('src/components/exercise/WatchLink.tsx'))
  check('several sets arriving together each see the ones just saved', /logOwnSet: input => \{ const l = session\.logOwnSet\(input\); if \(l\) fresh\.push\(l\)/.test(wl) && /taken: id => numbersOf\(fresh, id\)/.test(wl) && /logs: fresh/.test(wl))
  check('the sheet\'s tick saves through it, and saves no set any other way', /tickOwnSet\(at, itemIndex, i,/.test(sheet) && !/session\.logOwnSet\(\{/.test(sheet))
  check('...and every change it makes is to the workout as it is kept, never to the copy it drew', !/update\(\{ \.\.\.w\b/.test(sheet) && /const latest = \(\) => \(kept\.current && loadOwnWorkouts\(profileId\)/.test(sheet))
}

console.log('\n5. The Exercise tab sends it')
{
  const panel = strip(read('src/components/exercise/TodayPanel.tsx'))
  const link = strip(read('src/components/exercise/WatchLink.tsx'))
  check('a day swapped away sends the plan\'s session only once he trains it anyway', /const planOnWatchToday = showsTodaysSession && !!workout && \(!\(swappedToday \|\| todayCell\?\.swappedForActivity\) \|\| status !== 'idle'\)/.test(panel))
  check('his workout today and the days ahead are worked out from the phone\'s record of them', /ownMod\.watchOwnToday\(\{ today, planShown:/.test(panel) && /ownMod\.watchOwnDay\(d\.date, watchOwnPlans\)/.test(panel) && /import\('@\/lib\/watch-own'\)/.test(panel))
  check('...and handed to the watch even on a day with nothing of the plan\'s', /\(watchOwn\?\.mode \?\? 'none'\) !== 'none'/.test(panel) && (panel.match(/own=\{watchOwn\}/g) ?? []).length === 2)
  check('the list\'s ticks never take one of his sets; his own tick does', /sets\.filter\(x => x\.date === today && !isOwnWatchSet\(x\)\)/.test(link) && /ownWatchSetStep\(w, \{/.test(link))
  check('instead: his rows alone, his name, his start; alongside: the plan\'s first',
    /rows: instead \? own!\.rows : ownMode === 'alongside' \? \[\.\.\.planRows, \.\.\.own!\.rows\] : planRows/.test(link) && /title: instead \? own!\.name : title/.test(link) && /started: instead \? \(endedOnWatch \? null : own!\.started\)/.test(link))
  check('the watch\'s End finishes his workout, never the plan\'s session', /if \(watchOwnInsteadRef\.current && f\?\.date === today\) return/.test(panel) && /saveOwnWorkout\(profileId, \{ \.\.\.w, finishedAtIso: endedIso \}\)/.test(link))
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.error(`${failures} failure(s)`); process.exit(1) }
console.log('His own workouts reach the watch, and its sets reach his workout.')
