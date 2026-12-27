// WAITING FOR A GP: what a guard DOES, not that it is there (the second review, 27 Dec 2026: startSession asking the reader and
// ignoring the answer passed every check). Each part runs the function and looks at what is on the phone, or on a date, afterwards.
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
const store = new Map<string, string>()
;(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) }, removeItem: (k: string) => { store.delete(k) }, key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size } }
const say = console.log; console.log = (...a: unknown[]) => { if (!String(a[0]).startsWith('[')) say(...a) }; console.warn = () => {}; console.error = () => {}
let ran = 0, failures = 0
const check = (name: string, ok: boolean, saw?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${saw === undefined ? '' : ` (saw ${JSON.stringify(saw).slice(0, 400)})`}`) } }
const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

async function main() {
  const G = await import('../src/lib/gp-hold'), N = await import('../src/lib/gp-hold-now'), W = await import('../src/lib/gp-walks')
  const { sessionForDate, resolveMoveTarget } = await import('../src/lib/session-move')
  const { resolveTodaysWorkout } = await import('../src/lib/session-review')
  const { trainAnywayChoices, planTrainToday } = await import('../src/lib/train-today')
  const { buildTrainingWeekDays } = await import('../src/hooks/useTrainingWeek')
  const { missedDayView } = await import('../src/lib/missed-day')
  const { dayVerbs } = await import('../src/lib/day-verbs')
  const line = G.GP_FIRST_MESSAGE[1]

  // A plan that began Monday 7 Sep 2026; today is Wednesday 16 Sep, in week 2. Lifting Monday, Tuesday, Thursday, Saturday.
  const lift = (day: string): any => ({ day, focus: 'Push', is_scheduled: true, exercises: [{ id: 'barbell-bench-press', name: 'Barbell Bench Press', sets: 4, reps: '5', rest: '120s', substitution: '' }] })
  const born = '2026-09-07T06:00:00.000Z', today = '2026-09-16', week2 = NAMES.map((n, i) => ({ n, date: `2026-09-${14 + i}` }))
  const weeks: any[] = [1, 2, 3].map(w => ({ week_number: w, block_number: 1, week_in_block: w, label: `Week ${w}`, phase_label: 'Hypertrophy', phase_focus: '', is_deload: false, isCalibrationWeek: w === 1, days: ['Monday', 'Tuesday', 'Thursday', 'Saturday'].map(lift) }))
  const held: any = { id: 'h', health_symptoms: ['chest_pain'], health_symptoms_on: '2026-09-15', gp_cleared_on: null }
  const now = { planCreatedAt: born, today }
  const seen = W.planUnderGpHold(weeks, held, now), days = seen[1].days, free = weeks[1].days
  const lifting = (d: any) => (d?.exercises?.length ?? 0) > 0

  console.log('1. What is on a date: every way a session can arrive on today or later')
  check('the detector: unheld, Monday moved to today is Monday\'s lifting', lifting(sessionForDate({ date: today, plan: free, moves: [{ fromDate: '2026-09-14', toDate: today }] }).day))
  const bad: string[] = []; let tried = 0, cellsSeen = 0
  for (const from of week2) for (const to of week2) {
    const moves = from.date === to.date ? [] : [{ fromDate: from.date, toDate: to.date }]
    for (const d of week2.filter(x => x.date >= today)) { tried++; if (lifting(sessionForDate({ date: d.date, plan: days, moves }).day)) bad.push(`${from.n}->${to.n} on ${d.n}`) }
    const cells = buildTrainingWeekDays({ monday: new Date(2026, 8, 14), today, plan: days, mesocycle: seen, planCreatedAt: born, dashboard: [], moves, loading: false, profileId: 'h' })
    cellsSeen += cells.length
    for (const c of cells) if (c.date >= today && lifting(c.session)) bad.push(`strip ${from.n}->${to.n} on ${c.dayName}`)
  }
  check('no move, before the tick or after it, brings lifting onto today or a later day', tried === 49 * 5 && cellsSeen === 49 * 7 && bad.length === 0, bad)
  check('...it is an easy walk there, and is not called Monday\'s session', (r => r.day?.plannedActivity?.activity === 'Walk' && r.day.day === 'Wednesday' && r.movedFrom === null)(sessionForDate({ date: today, plan: days, moves: [{ fromDate: '2026-09-14', toDate: today }] })))
  check('Monday itself is still the record it was', lifting(sessionForDate({ date: '2026-09-14', plan: days, moves: [] }).day))
  check('another day borrowed onto today is a walk', NAMES.every(n => !lifting(resolveTodaysWorkout(undefined, n, null, days, n))) && lifting(resolveTodaysWorkout(undefined, 'Monday', null, free, 'Monday')))
  const strip = week2.map(x => ({ date: x.date, dayName: x.n, state: x.date < today ? 'missed' : 'due', session: null }))
  check('"Train anyway" offers no day gone by', trainAnywayChoices({ plan: days, todayName: 'Wednesday', todayDate: today, week: strip, todayHasSession: false } as any).options.length === 0 && trainAnywayChoices({ plan: free, todayName: 'Wednesday', todayDate: today, week: strip, todayHasSession: false } as any).options.length > 0)
  check('nor does the coach\'s "train today"', !planTrainToday({ plan: days, todayName: 'Wednesday', todayDate: today, week: strip, todayHasSession: false }).ok && planTrainToday({ plan: free, todayName: 'Wednesday', todayDate: today, week: strip, todayHasSession: false }).ok)
  const target = (plan: any) => resolveMoveTarget({ fromDate: '2026-09-14', requestedDate: today, todayDate: today, plan, weekOf: () => 2, existing: [] })
  check('a missed session moves nowhere, in the approved words', (r => !r.ok && r.message === line)(target(days)) && target(free).ok)
  const cell: any = { date: '2026-09-14', dayName: 'Monday', state: 'missed', session: days[0], markedMissed: false }
  check('...so the missed day has no "Do it today"', missedDayView({ cell, today, plan: days, weekOf: () => 2, moves: [] })?.runIt.kind === 'none' && missedDayView({ cell, today, plan: free, weekOf: () => 2, moves: [] })?.runIt.kind === 'move')
  const verbs = { isDone: false, hasSession: true, movedAway: false, beforePlan: false, isPast: false, isToday: true, declared: { missed: false, rest: false, swapped: false }, canShorten: true, canLighter: true, canRebuild: true, canKind: true, activityOnly: true }
  check('a walk day offers nothing to shorten, ease, rebuild or change', ['shorten', 'lighter', 'rebuild', 'kind'].every(v => !dayVerbs({ ...verbs, walkDay: true }).includes(v as any)) && dayVerbs(verbs).includes('kind'))
  check('...and training gone by has no Move', !dayVerbs({ ...verbs, isPast: true, isToday: false, canMove: false }).includes('move') && dayVerbs({ ...verbs, isPast: true, isToday: false }).includes('move'))
  const midway = W.planUnderGpHold(weeks, held, { ...now, loggedToday: new Map([['Barbell Bench Press', 2]]) })
  check('one moved here and part done before the tick keeps the sets he did, no more', (d => d?.exercises.length === 1 && d.exercises[0].sets === 2)(sessionForDate({ date: today, plan: midway[1].days, moves: [{ fromDate: '2026-09-14', toDate: today }] }).day))
  const again = W.planUnderGpHold(seen, { ...held, gp_cleared_on: '2026-09-16', gp_walks_since: null }, now)
  check('once the walks end, Monday can be done today again', lifting(sessionForDate({ date: today, plan: again[1].days, moves: [{ fromDate: '2026-09-14', toDate: today }] }).day))
  check('nothing of this reaches the database', JSON.stringify(seen[1].days[0]) === JSON.stringify(weeks[1].days[0]))
  const tomorrow = W.planUnderGpHold(weeks, held, { ...now, today: '2026-09-17' })
  check('left open past midnight: the new day is a walk, and yesterday\'s rest stays', !lifting(sessionForDate({ date: '2026-09-17', plan: tomorrow[1].days, moves: [] }).day) && !lifting(sessionForDate({ date: '2026-09-17', plan: days, moves: [] }).day))

  console.log('2. Walks until he says yes, whatever is stored')
  const cleared = { ...held, gp_cleared_on: '2026-09-16', gp_walks_since: '2026-09-15' }
  check('cleared, with lifting still in the stored weeks, he is shown walks', !G.waitsForGp(cleared) && W.planUnderGpHold(weeks, cleared, now)[2].days.every((d: any) => !lifting(d)))
  check('a hold with no note of when the walks began gets one when his GP clears him, on this phone and on the server', G.onEasyWalks({ ...held, ...G.clearancePatch('2026-09-16', held) }) && !G.waitsForGp({ ...held, ...G.clearancePatch('2026-09-16', held) }))
  check('his yes ends it', W.planUnderGpHold(weeks, { ...cleared, ...G.planTakenPatch() }, now) === weeks)
  check('a tick begins the walks, taking it off does not end them, and a second tick keeps the first day', G.symptomPatch(['dizzy'], '2026-09-15', '2026-09-15T09:00:00Z', {}).gp_walks_since === '2026-09-15'
    && G.symptomPatch([], '2026-09-20', '2026-09-20T09:00:00Z', { ...held, gp_walks_since: '2026-09-15' }).gp_walks_since === '2026-09-15' && G.symptomPatch(['dizzy'], '2026-09-20', '2026-09-20T09:00:00Z', { ...cleared }).gp_walks_since === '2026-09-15')
  check('"None" from somebody never held begins nothing', G.symptomPatch([], '2026-09-20', '2026-09-20T09:00:00Z', {}).gp_walks_since === null)
  check('changing the plan meanwhile is answered with the way to get it, not a GP line', G.gpPlanSay(cleared) === G.GP_WORDS_AWAITING_SIGN_OFF.planFirst && G.gpPlanSay(held) === line && G.gpPlanSay({ ...cleared, gp_walks_since: null }) === null && G.gpHoldSay(cleared) === null)
  check('a long wait is read off the day the walks began', G.heldLong({ ...cleared, health_symptoms_on: '2026-10-05', gp_walks_since: '2026-09-10' }, '2026-10-06', '2026-01-01') && G.heldLong({ ...cleared, health_symptoms_on: '2026-09-10', gp_walks_since: '2026-10-05' }, '2026-10-06', '2026-01-01'))

  const { firstSessionLiftsDue } = await import('../src/lib/first-session-lifts')
  const lifter: any = { age: 35, gender: 'male', height_cm: 180, training_experience: 'intermediate', equipment_access: 'full_gym', weight_kg: 80, fitness_goal: 'hypertrophy', training_style: 'bodybuilding', activity_level: 'moderately_active' }
  const due = (profile: any, week: any) => firstSessionLiftsDue({ profile, week, dismissed: false, trainedBefore: false } as any)
  const first = { planCreatedAt: '2026-09-16T06:00:00.000Z', today }
  check('the first session never asks a hard set of him, waiting or still on walks', due(lifter, weeks[0]) && !due({ ...lifter, ...held }, weeks[0]) && !due({ ...lifter, ...cleared }, W.planUnderGpHold(weeks, { ...lifter, ...cleared }, first)[0]), [due(lifter, weeks[0]), due({ ...lifter, ...held }, weeks[0]), due({ ...lifter, ...cleared }, W.planUnderGpHold(weeks, { ...lifter, ...cleared }, first)[0])])

  console.log('3. The doors, run: what is on the phone afterwards')
  const S = await import('../src/lib/gp-hold-store'), { setSupabaseClient } = await import('../src/lib/supabase')
  const quiet: any = new Proxy(() => quiet, { get: (_t, k) => (k === 'then' ? (ok: any) => Promise.resolve({ data: null, error: null }).then(ok) : quiet), apply: () => quiet })
  setSupabaseClient(quiet)
  const { ActiveSessionProvider, useActiveSession } = await import('../src/hooks/useActiveSession')
  const { getActiveSessionRecord } = await import('../src/lib/active-session-store')
  const { getAppNow, getLocalDateString } = await import('../src/lib/dev-clock')
  const inside = <T,>(Provider: any, props: any, use: () => T): T => { let v: T | undefined; const Take = () => { v = use(); return null }; renderToString(createElement(Provider, props, createElement(Take))); return v as T }
  N.noteGpHold({ ...held, id: 'h' }); N.noteGpHold({ id: 'f', health_symptoms: null } as any)
  const session = (id: string) => inside(ActiveSessionProvider, { profileId: id, planCreatedAt: born, totalWeeks: 3, devOverrideWeek: null, devOverrideDay: null }, useActiveSession)
  const day = getLocalDateString(getAppNow('h')), started = (id: string) => !!getActiveSessionRecord(id, day)?.startedAtIso
  const why = session('h').startSession(); const none = session('f').startSession()
  check('Start: nothing starts while he waits, and it says why; anybody else\'s does', !started('h') && why === line && started('f') && none === null, [started('h'), why, started('f'), none])
  session('h').startSessionAt(new Date().toISOString())
  check('...nor a start sent from the watch', !started('h'))
  session('n').startSession()
  check('...nor for somebody whose answers have not been read yet', !started('n'))
  const { TimersProvider, useTimers } = await import('../src/hooks/useTimers')
  const { getTimerRecord } = await import('../src/lib/timer-store') as any
  const timers = (id: string) => inside(TimersProvider, { profileId: id }, useTimers)
  const cfg: any = { rounds: 4, workSeconds: 180, restSeconds: 60 }, running = (id: string) => !!getTimerRecord(id)?.running
  timers('h').startRound(cfg, 'plan'); timers('f').startRound(cfg, 'plan')
  check('a round given to him does not run; anybody else\'s does', !running('h') && running('f'), [getTimerRecord('h'), getTimerRecord('f')])
  timers('h').startCountdown(60_000, { activity: 'Easy jog', date: day })
  check('nor a countdown for a jog', !running('h'))
  timers('h').startCountdown(60_000, { activity: 'Walk', date: day })
  check('...while a walk\'s countdown does', running('h'), getTimerRecord('h'))
  const store2 = () => { for (const k of [...store.keys()]) if (/timer/.test(k)) store.delete(k) }; store2()
  timers('h').startRound(cfg, 'his')
  check('...and a round he set up himself does', running('h'), getTimerRecord('h'))

  store2()
  timers('h').startRound({ ...cfg, prescribed: true }, 'his')
  check('...and one given to him does not run again as "your last round" on Tools (its Resume is verify:gp-hold\'s)', !running('h'))

  // Given to him and stopped before the tick, then sent on after it (a button, or the watch's Resume).
  const onward = (id: string, tick: boolean, begin: (t: any) => void, stop: 'pauseRound' | 'stop', on: 'resumeRound' | 'start') => {
    N.noteGpHold({ id, health_symptoms: null } as any); const t: any = timers(id); begin(t); const began = running(id); t[stop](); const halted = !running(id)
    if (tick) N.noteGpHold({ ...held, id }); t[on](); return began && halted ? running(id) : 'fixture'
  }
  const round = (t: any) => t.startRound(cfg, 'plan'), count = (activity: string) => (t: any) => t.startCountdown(60_000, { activity, date: day })
  check('a stopped round he was given does not go on once he ticks; anybody else\'s does', onward('r1', true, round, 'pauseRound', 'resumeRound') === false && onward('r2', false, round, 'pauseRound', 'resumeRound') === true)
  check('...nor a jog\'s countdown; a walk\'s does', onward('r3', true, count('Easy jog'), 'stop', 'start') === false && onward('r4', false, count('Easy jog'), 'stop', 'start') === true && onward('r5', true, count('Walk'), 'stop', 'start') === true)

  console.log('4. An answer being given now')
  let table: any = {}, down = false
  const plain = ({ from: () => { const q: any = { f: [], p: null }; const a: any = { select: () => a, update: (p: any) => { q.p = p; return a }, eq: (c: string, v: any) => { q.f.push([c, v]); return a }, is: (c: string, v: any) => { q.f.push([c, v]); return a }, maybeSingle: async () => run(), then: (ok: any, no: any) => Promise.resolve(run()).then(ok, no) }
    const run = () => { if (down) return { data: null, error: { message: 'TypeError: Failed to fetch' } }; const hit = q.f.every(([c, v]: any) => (table[c] ?? null) === v); if (q.p) { if (hit) table = { ...table, ...q.p }; return { error: null } } return { data: { ...table }, error: null } }
    return a } } as any)
  setSupabaseClient(plain)
  const row6: Record<string, unknown> = Object.fromEntries([...S.HEALTH_SCREEN_COLUMNS, 'due_date'].map(c => [c, 1]))
  check('sign-up before the migration: the first column refused takes all seven, another takes itself', S.goneWith('health_symptoms_on', row6).length === 7 && JSON.stringify(S.goneWith('due_date', row6)) === '["due_date"]'
    && /const gone = goneWith\(column, pending\)\s*pending = Object\.fromEntries\(Object\.entries\(pending\)\.filter\(\(\[c\]\) => !gone\.includes\(c\)\)\)\s*droppedColumns\.push\(\.\.\.gone\)/.test((await import('node:fs')).readFileSync('src/App.tsx', 'utf8')))
  const AT = (m: number) => new Date(Date.parse('2026-12-27T10:00:00Z') + m * 60000).toISOString()
  table = { id: 'p', ...G.symptomPatch([], '2026-12-27', AT(10)) }
  let r = await S.saveHealthScreen('p', G.symptomPatch(['chest_pain'], '2026-12-27', AT(5)), { health_symptoms: null })
  check('a tick made now holds, though another phone\'s fast clock dated its "None" later', r.how === 'saved' && G.waitsForGp(r.now) && G.waitsForGp(table) && Date.parse(table.health_symptoms_at) > Date.parse(AT(10)), [r, table])
  table = { id: 'p', ...G.symptomPatch(['dizzy'], '2026-12-27', AT(10)) }
  r = await S.saveHealthScreen('p', G.symptomPatch([], '2026-12-27', AT(20)), { health_symptoms: null })
  check('"None" made now over a tick this phone had not read keeps the hold, and shows the tick', G.waitsForGp(table) && r.now?.health_symptoms?.join() === 'dizzy', [r, table])
  r = await S.saveHealthScreen('p', G.symptomPatch([], '2026-12-27', AT(5), table), { ...table })
  check('...and over the tick on his screen it takes it off, whatever the clock', !G.waitsForGp(table) && !!table.gp_walks_since, table)
  table = { id: 'p', ...G.symptomPatch(['dizzy'], '2026-12-27', AT(10)), gp_cleared_on: '2026-12-28' }; down = true
  await S.saveHealthScreen('p', G.planTakenPatch(), { ...table }); down = false
  check('his yes with no signal is kept, and shown', G.onEasyWalks(S.healthScreenFrom(table, 'p')) === false && G.onEasyWalks(table))
  await S.sendPendingHealthScreen('p'); check('...and sent later', table.gp_walks_since === null, table)
  down = true; table = { id: 'p', ...G.symptomPatch(['dizzy'], '2026-12-27', AT(10)), gp_cleared_on: '2026-12-28' }; await S.saveHealthScreen('p', G.planTakenPatch(), { ...table }); down = false
  table = { id: 'p', ...G.symptomPatch(['chest_pain'], '2026-12-29', AT(3000)) }
  await S.sendPendingHealthScreen('p'); check('...and never ends the walks of a later tick', table.gp_walks_since === '2026-12-29' && G.waitsForGp(table), table)
  // A slow save, and the app closed before it came back.
  store.clear(); const asIs = table; let answer: (() => void) | null = null
  setSupabaseClient({ from: () => { const a: any = { select: () => a, update: () => a, eq: () => a, is: () => a, maybeSingle: () => new Promise(ok => { answer = () => ok({ data: null, error: { message: 'permission denied', code: '42501' } }) }) }; return a } } as any)
  const slow = S.saveHealthScreen('p', G.symptomPatch(['chest_pain'], '2026-12-30', AT(5000), {}), {}).then(() => 'saved', () => 'refused')
  check('a tick is written on the phone before it is sent', G.waitsForGp(S.healthScreenFrom({ id: 'p' }, 'p')))
  answer!(); check('...and a real refusal takes it off again', await slow === 'refused' && !G.waitsForGp(S.healthScreenFrom({ id: 'p' }, 'p')))
  table = asIs
  // TWO ANSWERS ON THEIR WAY AT ONCE: an old one sent as the app opens, and a tick made before that send comes back.
  store.clear(); table = { id: 'w', health_symptoms: null }
  S.keepHealthScreen('w', G.symptomPatch([], '2026-12-27', AT(0), {}), {})
  let gate: (() => void) | null = null, holdNext = true
  setSupabaseClient({ from: () => { const q: any = { f: [], p: null }; const a: any = { select: () => a, update: (p: any) => { q.p = p; return a }, eq: () => a, is: () => a, maybeSingle: async () => { if (holdNext) { holdNext = false; await new Promise<void>(ok => { gate = ok }) } else if (down) return { data: null, error: { message: 'TypeError: Failed to fetch' } }; return { data: { ...table }, error: null } }, then: (ok: any, no: any) => { table = { ...table, ...q.p }; return Promise.resolve({ error: null }).then(ok, no) } }; return a } } as any)
  const early = S.sendPendingHealthScreen('w'); await Promise.resolve()
  down = true; const ticked = await S.saveHealthScreen('w', G.symptomPatch(['dizzy'], '2026-12-27', AT(1), {}), G.symptomPatch([], '2026-12-27', AT(0), {})); down = false
  gate!(); const landed = await early
  check('a tick made while an older answer is being sent is kept, and is what stands when that send comes back', ticked.how === 'kept' && G.waitsForGp(landed) && G.waitsForGp(S.healthScreenFrom(table, 'w')), [ticked, landed, table])
  store.clear(); table = asIs
  // "None" on a phone that had not heard the walks were over.
  setSupabaseClient(plain); store.clear(); table = { id: 'p', ...G.symptomPatch(['dizzy'], '2026-12-20', AT(0)), gp_cleared_on: '2026-12-22', gp_walks_since: null }
  const behind: any = { ...table, gp_cleared_on: null, gp_walks_since: '2026-12-20' }; await S.saveHealthScreen('p', G.symptomPatch([], '2026-12-28', AT(9000), behind), behind)
  check('"None" given over walks another phone has ended does not begin them again', !G.onEasyWalks(table) && G.gpHoldState(table) === 'clear', table)
  await S.saveHealthScreen('p', G.symptomPatch(['dizzy'], '2026-12-29', AT(9500), table), { ...table }); check('...and a sign ticked again after that does', G.waitsForGp(table) && table.gp_walks_since === '2026-12-29', table)
  store.clear(); table = asIs
  // The app's own copy, opened with no signal.
  store.clear(); S.keepHealthScreen('q', G.symptomPatch(['dizzy'], '2026-12-27', AT(0), {}), {})
  check('opened from its own copy, made before the tick, it holds by the answer kept on the phone', G.waitsForGp(S.healthOnOpening({ id: 'q', health_symptoms: null })) && !G.waitsForGp(S.healthOnOpening({ id: 'z', health_symptoms: null })))
  const unread = G.gpFieldsFromRow({ health_symptoms: { a: 1 } })
  check('an answer that could not be read is still not known out of the copy, never "never asked"', G.gpHoldState(S.healthOnOpening({ id: 'z', ...JSON.parse(JSON.stringify(S.healthForCopy({ ...unread }))) })) === 'not_known')
  setSupabaseClient(plain)
  store.clear(); table = { id: 'p', health_symptoms: ['dizzy'], health_symptoms_on: '2026-12-20', health_symptoms_at: AT(0) }
  await S.saveHealthScreen('p', G.clearancePatch('2026-12-28', table), { ...table }); check('...and it is written with the clearance', table.gp_cleared_on === '2026-12-28' && table.gp_walks_since === '2026-12-20', table)
  table = asIs
  down = true; check('a read that fails changes nothing', await S.readHealthScreen('p') === null); down = false
  check('...and one that works brings another phone\'s tick', G.waitsForGp(await S.readHealthScreen('p')))
}
main().catch(e => { failures++; console.log('  FAIL: the gate threw', e) }).finally(() => { console.log(`\n${ran} checks ran, ${failures} failed`); process.exit(failures > 0 ? 1 : 0) })
