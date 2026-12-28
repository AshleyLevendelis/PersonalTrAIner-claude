// test:own-day — whose work is on a day: the plan's session, or a workout of his own (own-day.ts, 23 Dec 2026).
// Runs the functions every reader asks, and the week the strip draws; the screens are verify:own-day's.
//
// Every check runs every time.
const store = new Map<string, string>()
;(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, String(v)) }, removeItem: (k: string) => { store.delete(k) },
  key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size },
}
let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name} ${JSON.stringify(detail)}`) }
}

async function main() {
  const { withOwnMarks, isPlanSet, swapStanding, ownInsteadOf } = await import('../src/lib/own-day')
  const { saveOwnWorkout, loadOwnWorkouts, releaseOwnSets, removeOwnWorkout, nextOwnSetNumber } = await import('../src/lib/own-workout')
  const { saveOwnPlan } = await import('../src/lib/own-workout-plans')
  const { isOwnNumber } = await import('../src/lib/circuit-sets')
  const { filterLoggableSets, computeSessionSummary } = await import('../src/lib/session-derive')
  const { buildTrainingWeekDays } = await import('../src/hooks/useTrainingWeek')
  type Log = import('../src/lib/types').ExerciseSetLog
  type Own = import('../src/lib/own-workout').OwnWorkout
  type Day = import('../src/lib/types').WorkoutDay

  const P = 'p1', TODAY = '2026-09-16', NOW = '2026-09-16T18:00:00.000Z'
  ;(await import('../src/lib/gp-hold-now')).noteGpHold({ id: P, health_symptoms: null }) // not waiting for a GP
  const row = (n: number, over: Partial<Log> = {}): Log => ({ id: `s${n}-${over.exercise_id ?? 'press'}`, profile_id: P, date: TODAY, day: 'Wednesday', exercise_id: 'press', exercise_name: 'Dumbbell Bench Press', set_number: n, weight_kg: 20, reps_completed: 8, is_warmup: false, completed_at: NOW, ...over }) as unknown as Log
  const hotel = (over: Partial<Own> = {}, done: number[] = [51]): Own => ({
    id: 'w1', date: TODAY, name: 'Hotel workout', mode: 'live', startedAtIso: NOW, finishedAtIso: null,
    items: [{ kind: 'lift', key: 'l1', name: 'Dumbbell Bench Press', exerciseId: 'press', restSeconds: 90, sets: [51, 52].map(n => ({ setNumber: n, weight: '20', reps: '8', done: done.includes(n) })) }], ...over,
  }) as Own
  const standing = (rows: Log[], over: Partial<Parameters<typeof swapStanding>[0]> = {}) =>
    swapStanding({ profileId: P, date: TODAY, today: TODAY, swappedFor: 'Hotel workout', workingLogs: withOwnMarks(P, rows), cardioLogs: [], ...over })

  console.log('\n1. Whose each set is')
  check('the band: 50 is the plan\'s, 51 to 100 his own, 101 a circuit\'s', !isOwnNumber(50) && isOwnNumber(51) && isOwnNumber(100) && !isOwnNumber(101))
  check('his next number stays in it, whatever the plan and a circuit have logged', nextOwnSetNumber([1, 2, 101], { sets: [] }) === 51)
  const onRow = withOwnMarks(null, [row(1), row(51), row(52, { is_warmup: true })])
  check('read off the row, with nothing on this phone: set 1 the plan\'s, 51 his own, a build-up never his', isPlanSet(onRow[0]) && !isPlanSet(onRow[1]) && onRow[1].own === true && !onRow[2].own, onRow.map(r => r.own))
  check('a circuit\'s set is neither', !isPlanSet({ is_warmup: false, circuit: true }))
  saveOwnWorkout(P, { ...hotel(), items: [{ ...(hotel().items[0] as object), sets: [{ setNumber: 4, weight: '20', reps: '8', done: true }] }] } as unknown as Own)
  const old = withOwnMarks(P, [row(3), row(4), row(4, { exercise_id: 'squat' }), row(4, { date: '2026-09-15' })])
  check('one logged before the band (set 4) is known by this phone\'s record: that lift, that number, that day', old.map(r => !!r.own).join() === 'false,true,false,false', old.map(r => r.own))
  removeOwnWorkout(P, 'w1')
  const press = [{ id: 'press', name: 'Dumbbell Bench Press', sets: 3 }]
  const mixed = withOwnMarks(P, [row(1), row(51), row(52)])
  const sum = computeSessionSummary(mixed, press, '', '', [])
  check('the plan\'s count and summary leave his own out: 1 of 3, nothing extra, its weight lifted not his own\'s', filterLoggableSets(mixed, 'press').length === 1 && sum.setsCompleted === 1 && sum.extraSets === 0 && sum.totalVolumeKg === 320, sum)
  const timed = (own: Log[]) => computeSessionSummary(withOwnMarks(P, [row(1), row(2, { completed_at: '2026-09-16T18:20:00.000Z' }), ...own]), press, '2026-09-16T17:55:00.000Z', '2026-09-16T20:05:00.000Z', []).durationMinutes
  const alone = timed([]), late = timed([row(51, { completed_at: '2026-09-16T20:00:00.000Z' })])
  check('...nor does it stretch the session\'s time', alone !== null && alone < 60 && late === alone, [alone, late])

  console.log('\n2. How far the workout he swapped the day for has got')
  saveOwnPlan(P, { id: 'plan-h', name: 'Hotel workout', items: [], onDates: [TODAY], updatedAt: NOW } as never, NOW)
  check('saved for the day and not begun: to do', standing([]) === 'todo' && ownInsteadOf(P, TODAY, 'Hotel workout')?.state === 'todo', ownInsteadOf(P, TODAY, 'Hotel workout'))
  check('...and a walk logged that morning is not it', standing([], { cardioLogs: [{ activity_name: 'Walk' }] }) === 'todo')
  saveOwnWorkout(P, hotel({ planId: 'plan-h' }))
  check('one set in: started', standing([row(51)]) === 'started')
  check('...left open on a day gone by: it was done', standing([row(51)], { today: '2026-09-17' }) === 'done')
  saveOwnWorkout(P, hotel({ planId: 'plan-h', finishedAtIso: NOW }))
  check('finished: done', standing([row(51)]) === 'done')
  check('...found by the saved workout it came from, renamed since', ownInsteadOf(P, TODAY, 'Hotel workout')?.state === 'done' && (saveOwnWorkout(P, hotel({ planId: 'plan-h', finishedAtIso: NOW, name: 'Beach workout' })), standing([row(51)])) === 'done')
  check('...but a finish whose sets were all deleted since is not one', standing([]) === 'todo')
  check('sets the plan had before he swapped are never taken for its', standing([row(1), row(2)]) === 'todo')
  const freed = releaseOwnSets(P, TODAY)
  check('the day deleted from history: his record\'s ticks go, and are handed back for the Undo', freed.length === 1 && standing([]) === 'todo' && !loadOwnWorkouts(P).some(w => w.items.some(i => i.kind === 'lift' && i.sets.some(s => s.done))), freed)
  store.clear()
  check('on a phone that never held it: its sets on the day are enough', standing([row(51)]) === 'done' && standing([row(1)]) === 'todo')
  check('something else he swapped for: a cardio log does it, as before', standing([], { swappedFor: 'Football', cardioLogs: [{ activity_name: 'Football' }] }) === 'done' && standing([], { swappedFor: 'Football' }) === 'todo')

  console.log('\n3. The week the strip, Home and the coach read')
  const legs = { day: 'Wednesday', focus: 'Squat & Legs', exercises: [{ name: 'Barbell Squats', sets: 3, reps: '6-8', exerciseId: 'squat' }] } as unknown as Day
  const cell = (rows: Log[], session: Record<string, unknown> | null) => buildTrainingWeekDays({
    monday: new Date(2026, 8, 14), today: TODAY, plan: [legs], moves: [], loading: false, profileId: P,
    dashboard: [{ date: TODAY, day: 'Wednesday', workingLogs: withOwnMarks(P, rows), cardioLogs: [], session } as never],
  } as never).find(d => d.date === TODAY)
  store.clear(); saveOwnWorkout(P, hotel())
  const begun = cell([row(51)], { swapped_for_activity: 'Hotel workout', is_completed: false })
  check('one set in: the day is the swap\'s, started, never the plan\'s "partly done"', begun?.state === 'swapped' && begun.swapStarted === true && begun.swapLogged === false, begun && [begun.state, begun.swapStarted, begun.swapLogged])
  saveOwnWorkout(P, hotel({ finishedAtIso: NOW }))
  const over = cell([row(51)], { swapped_for_activity: 'Hotel workout', is_completed: false })
  check('finished: it counts as a session done (his ruling 8 Nov 2026)', over?.state === 'swapped' && over.swapLogged === true && !over.swapStarted, over && [over.state, over.swapLogged])
  const both = cell([row(1, { exercise_id: 'squat' }), row(51)], { swapped_for_activity: 'Hotel workout', is_completed: false })
  check('...with a set of the plan\'s from before he swapped: still the swap\'s day, done', both?.state === 'swapped' && both.swapLogged === true, both && [both.state, both.swapLogged])
  const beside = cell([row(51), row(52)], null)
  check('AS WELL AS the plan\'s: the plan\'s session is still due', beside?.state === 'today' || beside?.state === 'due' || beside?.state === 'planned', beside?.state)
  const taken = cell([row(1, { exercise_id: 'squat' }), row(51)], { swapped_for_activity: null, is_completed: false })
  const plain = cell([row(1, { exercise_id: 'squat' })], { swapped_for_activity: null, is_completed: false })
  check('a swap taken back: exactly the day with the plan\'s own set alone', !!taken && taken.state === plain?.state, [taken?.state, plain?.state])

  console.log(`\nown-day: ${ran} checks ran`)
  if (failures > 0) { console.log(`own-day: ${failures} check(s) FAILED`); process.exit(1) }
}
main().catch(e => { console.error(e); process.exit(1) })
