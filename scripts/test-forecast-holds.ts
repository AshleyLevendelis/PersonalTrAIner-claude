// ---------------------------------------------------------------------------
// A SESSION THE CARD HOLDS NEVER RAISES THE WEEKS AHEAD (the lead's re-review of W6, N1, 19 Dec 2026). The card holds
// after Too hard, after a prescribed set short of its range, after a session cut short of its sets; and a red flag changes
// nothing in the plan. The weeks-ahead forecast (reforecast.ts) had read none of them and raised the plan after each.
// Now both read ONE definition (progression-engine.ts sessionHoldReason). Asked, never read: the card through its real
// reader on the simulator's fake database, the forecast through planReforecast on a generated plan.
//   1. his example: 100 x 10, then 6 and 4 on a 6-8, marked Hard: the card holds at 100, the forecast moves nothing;
//   2. each reason alone (Hard, short, cut short, a red-flag day), each beside a control the forecast DOES move on;
//   3. the session's own day's row is the range it is judged on (a lift on two days at two ranges), never the week's first.
// ---------------------------------------------------------------------------
process.env.TZ = 'UTC'
import { setSupabaseClient } from '../src/lib/supabase'
import { FakeDb, installMemoryStorage } from './sim-users/fake-db'

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const db = new FakeDb()
setSupabaseClient(db.client() as never)
installMemoryStorage()

const { getDoubleProgressionRecommendation, sessionHoldReason } = await import('../src/lib/progression-engine')
const { planReforecast } = await import('../src/lib/reforecast')
const { generateMesocycle, setRandomSource, resetRandomSource } = await import('../src/lib/exercise-plan')
const { seededRngFromKey } = await import('../src/lib/seeded-random')
const { getExerciseId } = await import('../src/lib/exercise-db')
const { getWeekDateRange } = await import('../src/lib/block-review')
const { groupSetsBySession } = await import('../src/lib/exercise-history')
const { EFFORT_RPE } = await import('../src/lib/lift-effort')
const { ashleyBase } = await import('./measure-ashley-profiles')
import type { MesocycleWeek, UserProfile } from '../src/lib/types'
import type { ExerciseHistorySession } from '../src/lib/exercise-history'

const BENCH = 'Barbell Bench Press'
const START = '2026-01-05T00:00:00.000Z'
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const addDays = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }
const p = ashleyBase({ training_experience: 'intermediate', skip_calibration_week: true, concurrent_activities: [] } as Partial<UserProfile>)
const realLog = console.log, realWarn = console.warn
setRandomSource(seededRngFromKey('forecast-holds')); console.log = () => {}; console.warn = () => {}
let base: MesocycleWeek[]
try { base = generateMesocycle(p) } finally { console.log = realLog; console.warn = realWarn; resetRandomSource() }
const B = base.find(w => w.block_number === 2 && w.week_in_block === 1)!.week_number
// The bench on its day in week B prescribed 3 x 6-8 (the session's own row; the fixture chooses the INPUT only).
const plan = JSON.parse(JSON.stringify(base)) as MesocycleWeek[]
const wB = plan.find(w => w.week_number === B)!
const benchDay = wB.days.find(d => d.exercises.some(e => e.name === BENCH))!
for (const e of benchDay.exercises) if (e.name === BENCH) { e.reps = '6-8'; e.sets = 3 }
const dateOf = (week: number, dayName: string) => {
  const r = getWeekDateRange(START, week)
  for (let i = 0; i < 7; i++) { const d = addDays(r.start, i); if (WD[new Date(d + 'T12:00:00Z').getUTCDay()] === dayName) return d }
  throw new Error('no date')
}
const DAY = dateOf(B, benchDay.day)
const TODAY = addDays(DAY, 1)
const aheadKg = (pl: MesocycleWeek[]) => pl.filter(w => w.week_number > B && w.block_number === 2)
  .flatMap(w => w.days.flatMap(d => d.exercises)).filter(e => e.name === BENCH).map(e => e.suggested_load_kg ?? 0)
const P2 = Math.max(...aheadKg(plan).slice(0, 1))
// His weight: 100 kg as in the lead's example, or more where the plan is already past it, so the log is above the plan.
const KG = Math.max(100, Math.ceil(P2 * 1.1 / 2.5) * 2.5)

let sid = 0
const histOf = (date: string, sets: [number, number, number?][]): ExerciseHistorySession => {
  sid++
  return groupSetsBySession(sets.map(([kg, reps, rpe], i) => ({ session_id: `h${sid}`, date, set_number: i + 1, weight_kg: kg, reps_completed: reps, rpe: rpe ?? null, is_bodyweight: false })))[0]
}
const forecast = (mesocycle: MesocycleWeek[], s: ExerciseHistorySession, redFlagDates?: string[]) =>
  planReforecast({ mesocycle, profile: p, planCreatedAt: START, liveWeek: B, today: TODAY, historyFor: n => (n === BENCH ? [s] : []), redFlagDates })
const moved = (r: Awaited<ReturnType<typeof forecast>>) => r.moves.some(m => m.name === BENCH)

const id = getExerciseId(BENCH)
const rows = db.table('exercise_set_logs')
const card = async (sets: [number, number, number?][]) => {
  rows.length = 0
  rows.push(...sets.map(([kg, reps, rpe], i) => ({
    user_id: 'p1', date: DAY, exercise_id: id, exercise_name: BENCH, set_number: i + 1, weight_kg: kg, reps_completed: reps,
    is_bodyweight: false, is_warmup: false, drop_index: 0, unit: 'reps', added_load_kg: null, session_id: `c-${DAY}`,
    rpe: rpe ?? null, completed_at: `${DAY}T10:00:00Z`,
  })))
  return getDoubleProgressionRecommendation('p1', BENCH, TODAY, 8, { repRangeLow: 6, prescribedSets: 3, experience: 'advanced', flaggedJoints: [] })
}
const HARD = EFFORT_RPE.hard

console.log(`\n1. His example: ${KG} x 10, then 6 and 4 on a 6-8, marked Hard (the plan's week ahead ${P2})`)
{
  const sets: [number, number, number?][] = [[KG, 10], [KG, 6], [KG, 4, HARD]]
  const c = await card(sets)
  check(`the card holds at ${KG} (${c?.weightKg})`, c?.weightKg === KG && c.didProgress === false, c)
  const f = await forecast(plan, histOf(DAY, sets))
  check('the forecast moves nothing', !moved(f) && f.next === plan, f.moves)
  const ctl = await forecast(plan, histOf(DAY, [[KG, 10], [KG, 10], [KG, 9]]))
  check(`control: the same weight done at the top, no answer, DOES move the weeks ahead (${ctl.moves.map(m => `${m.fromKg}->${m.toKg}`)})`, moved(ctl))
  const cc = await card([[KG, 10], [KG, 10], [KG, 9]])
  check(`control: ...and the card raises past ${KG} (${cc?.weightKg})`, (cc?.weightKg ?? 0) > KG, cc)
}

console.log('\n2. Each reason alone: the card holds and the forecast moves nothing')
{
  const cases: [string, [number, number, number?][], string | null][] = [
    ['Too hard, every set in range', [[KG, 10], [KG, 9], [KG, 8, HARD]], 'hard'],
    ['a prescribed set short of the range (5 on a 6-8), no answer', [[KG, 10], [KG, 9], [KG, 5]], 'short'],
    ['cut short: 2 of 3 sets', [[KG, 10], [KG, 10]], 'cut_short'],
  ]
  for (const [label, sets, why] of cases) {
    const c = await card(sets)
    check(`${label}: the card holds at ${KG} (${c?.weightKg})`, c?.weightKg === KG && c.didProgress === false, c)
    check(`${label}: the forecast moves nothing`, !moved(await forecast(plan, histOf(DAY, sets))))
    const reason = sessionHoldReason(histOf(DAY, sets).sets.map(r => ({ set_number: r.setNumber, reps_completed: r.repsCompleted, rpe: r.rpe, weight_kg: r.weightKg } as never)), { range: [6, 8], prescribedSets: 3 })
    check(`${label}: one reason, named '${why}' (${reason})`, reason === why)
  }
  const good: [number, number, number?][] = [[KG, 10], [KG, 10], [KG, 9]]
  check('a red-flag day: the session it ended raises nothing', !moved(await forecast(plan, histOf(DAY, good), [DAY])))
  check('...a red flag on another day does not hold this session', moved(await forecast(plan, histOf(DAY, good), [addDays(DAY, -3)])))
}

console.log('\n3. The session is judged on ITS OWN DAY\'s row, never the first row in its week')
{
  // The bench on a second, EARLIER day of week B at 3-5: on that range 6, 6, 5 is not short; on the session's own 6-8 it is.
  const two = JSON.parse(JSON.stringify(plan)) as MesocycleWeek[]
  const w = two.find(x => x.week_number === B)!
  const own = w.days.findIndex(d => d.exercises.some(e => e.name === BENCH))
  const other = w.days.findIndex((d, i) => i !== own)
  const clone = { ...w.days[own].exercises.find(e => e.name === BENCH)!, reps: '3-5' }
  // The other day first in the list, so "the first row in the week" is the 3-5 one.
  w.days[other].exercises.unshift(clone)
  if (other > own) { const [d] = w.days.splice(other, 1); w.days.unshift(d) }
  const firstRow = w.days.flatMap(d => d.exercises).find(e => e.name === BENCH)!
  check('harness: the week\'s first bench row is the 3-5 one, on another day', firstRow.reps === '3-5' && w.days[0].day !== benchDay.day)
  const sets: [number, number, number?][] = [[KG, 6], [KG, 6], [KG, 5]]
  check('6, 6, 5 on the session\'s own 6-8 is short: the forecast moves nothing', !moved(await forecast(two, histOf(DAY, sets))))
  const ownIs35 = JSON.parse(JSON.stringify(two)) as MesocycleWeek[]
  for (const e of ownIs35.find(x => x.week_number === B)!.days.find(d => d.day === benchDay.day)!.exercises) if (e.name === BENCH) e.reps = '3-5'
  check('harness: with its own day at 3-5 the same session does move the weeks ahead', moved(await forecast(ownIs35, histOf(DAY, sets))))
}

console.log('\n4. The sweep itself (applyReforecast, the fake database): no forecast while a red flag\'s quiet holds, none from its day')
{
  const { applyReforecast, isFailedReforecast } = await import('../src/lib/reforecast')
  const { writeRedFlag } = await import('../src/lib/red-flag')
  const good: [number, number, number?][] = [[KG, 10], [KG, 10], [KG, 9]]
  await card(good) // the log rows the sweep reads
  const sweep = () => applyReforecast({ profileId: 'p1', profile: p, current: () => plan, planCreatedAt: START, today: TODAY, todayFinished: false, now: new Date(`${TODAY}T12:00:00Z`) })
  localStorage.removeItem('red_flag_p1')
  const free = await sweep()
  check('control: with no red flag the sweep moves the weeks ahead and says so', !!free && !isFailedReforecast(free) && /follow what you lifted/.test(free.line), free && ('line' in free ? free.line : free))
  writeRedFlag('p1', { at: Date.now() - 3600_000, until: Date.now() + 47 * 3600_000, checkedIn: false })
  check('while a red flag\'s quiet holds: nothing is forecast', (await sweep()) === null)
  const at = Date.parse(`${DAY}T10:00:00Z`)
  writeRedFlag('p1', { at, until: at + 48 * 3600_000, checkedIn: true })
  check('after the quiet: the session the red flag ended still raises nothing', (await sweep()) === null)
  localStorage.removeItem('red_flag_p1')
}

console.log('\n5. A rebuild carries a forecast AS a forecast (item 5); a forecast over a lifted row keeps the lifted mark (N3)')
{
  const { keepHisLifts } = await import('../src/lib/keep-his-lifts')
  const { isMainLiftSlot } = await import('../src/lib/mesocycle-edit')
  const { coachLoadSourceKey } = await import('../src/lib/coach-load-source')
  const { loadSetByAnotherRoad } = await import('../src/lib/exercise-plan')
  const W = B + 1
  const week = plan.find(w => w.week_number === W)!
  const day = week.days.find(d => d.exercises.some(e => isMainLiftSlot(e) && (e.suggested_load_kg ?? 0) > 0))!
  const i = day.exercises.findIndex(e => isMainLiftSlot(e) && (e.suggested_load_kg ?? 0) > 0)
  const main = day.exercises[i]
  const raised = (main.suggested_load_kg ?? 0) + 10
  const hisWeek = (mark: Partial<typeof main>) => ({ ...week, days: week.days.map(d => (d.day === day.day ? { ...d, exercises: d.exercises.map((e, j) => (j === i ? { ...e, suggested_load_kg: raised, ...mark } : e)) } : d)) })
  // The fresh day is a DIFFERENT session (its last exercise gone), so the keep pass rebuilds it rather than handing his
  // old day back whole (a day whose shape did not change keeps his rows, marks and all, and would prove nothing).
  const freshWeek = { ...week, days: week.days.map(d => (d.day === day.day ? { ...d, exercises: d.exercises.slice(0, -1) } : d)) }
  const rebuild = async (mark: Partial<typeof main>) => {
    const out = await keepHisLifts([hisWeek(mark)], [freshWeek], (_w, n) => n === day.day, { liveWeek: B, exclusions: [], profileFor: () => p, loadCarries: true })
    return out.weeks[0].days.find(d => d.day === day.day)!.exercises[i]
  }
  const realLog2 = console.log; console.log = () => {}
  const fc = await rebuild({ load_source: 'log_forecast', load_from_log: undefined })
  const lifted = await rebuild({ load_from_log: true, load_source: undefined })
  const both = await rebuild({ load_source: 'log_forecast', load_from_log: true })
  console.log = realLog2
  check(`harness: the rebuild carries the earned ${main.name} weight (${main.suggested_load_kg} -> ${fc.suggested_load_kg}) into a rebuilt day (${day.exercises.length} -> ${freshWeek.days.find(d => d.day === day.day)!.exercises.length} exercises)`, (fc.suggested_load_kg ?? 0) > (main.suggested_load_kg ?? 0) && i < day.exercises.length - 1, fc.suggested_load_kg)
  check('a carried FORECAST stays the plan\'s forecast: log_forecast, never stamped as lifted', fc.load_source === 'log_forecast' && !fc.load_from_log, { src: fc.load_source, log: fc.load_from_log })
  check('...so the coach never calls it "your own logged sets"', coachLoadSourceKey(fc, false) === 'log_forecast')
  check('a carried LIFTED weight is still his lifted weight', !!lifted.load_from_log && lifted.load_source !== 'log_forecast' && coachLoadSourceKey(lifted, false) === 'history', { src: lifted.load_source, log: lifted.load_from_log })
  check('a row holding both marks keeps both', both.load_source === 'log_forecast' && !!both.load_from_log, { src: both.load_source, log: both.load_from_log })

  // THE OTHER ROAD: his accessory brought back in place of a DIFFERENT fresh lift of the same movement (its weight
  // converted to the fresh reps and carried, keep-his-lifts' replacement branch).
  const { getConstrainedPool } = await import('../src/lib/exercise-plan')
  const { isExternallyLoaded } = await import('../src/lib/load-prescription')
  const { getExerciseEntry } = await import('../src/lib/exercise-db')
  const pool = getConstrainedPool(p, [], { skipStyle: true })
  const sameMove = (a: string, x: { name: string; movement_pattern?: string }) => x.name !== a && x.movement_pattern === getExerciseEntry(a)?.movement_pattern && isExternallyLoaded(x as never)
  const k = day.exercises.findIndex((e, j) => j !== i && !isMainLiftSlot(e) && (e.suggested_load_kg ?? 0) > 0 && pool.some(x => sameMove(e.name, x)))
  const acc = day.exercises[k]
  const other = acc ? pool.find(x => sameMove(acc.name, x)) : undefined
  check('harness: an accessory with another loaded lift of its movement', !!acc && !!other && !!getExerciseEntry(acc.name), acc?.name)
  if (acc && other) {
    // A different session again (its last exercise gone), with the fresh plan's own lift where his accessory was.
    const freshDay = { ...week, days: week.days.map(d => (d.day === day.day ? { ...d, exercises: d.exercises.map((e, j) => (j === k ? { ...e, name: other.name } : e)).filter((_, j) => j !== d.exercises.length - 1 || j === k || j === i) } : d)) }
    const accHis = { ...week, days: week.days.map(d => (d.day === day.day ? { ...d, exercises: d.exercises.map((e, j) => (j === k ? { ...e, suggested_load_kg: (e.suggested_load_kg ?? 0) * 1.5, load_source: 'log_forecast' as const, load_from_log: undefined } : e)) } : d)) }
    console.log = () => {}
    const out = await keepHisLifts([accHis], [freshDay], (_w, n) => n === day.day, { liveWeek: B, exclusions: [], profileFor: () => p, loadCarries: true })
    console.log = realLog2
    const back = out.weeks[0].days.find(d => d.day === day.day)!.exercises.find(e => e.name === acc.name)
    check(`his ${acc.name} comes back in place of ${other.name}, its forecast weight carried and re-priced (${back?.suggested_load_kg}, never his row as it was: ${(acc.suggested_load_kg ?? 0) * 1.5})`, !!back && (back.suggested_load_kg ?? 0) > (acc.suggested_load_kg ?? 0) && back.suggested_load_kg !== (acc.suggested_load_kg ?? 0) * 1.5, back?.suggested_load_kg)
    check('...still the plan\'s forecast, never stamped as lifted', back?.load_source === 'log_forecast' && !back?.load_from_log, { src: back?.load_source, log: back?.load_from_log })
  } else { check('his accessory comes back', false); check('...as a forecast', false) }

  // N3: the forecast written over a week whose row is already a weight he LIFTED keeps the lifted mark (the floor the
  // settle passes never pull under), and the coach still calls the number the plan's forecast.
  const liftedPlan = JSON.parse(JSON.stringify(plan)) as MesocycleWeek[]
  for (const w of liftedPlan) if (w.week_number === B + 1) for (const d of w.days) for (const e of d.exercises) if (e.name === BENCH) e.load_from_log = true
  const r = await forecast(liftedPlan, histOf(DAY, [[KG, 10], [KG, 10], [KG, 9]]))
  const row = r.next.find(w => w.week_number === B + 1)!.days.flatMap(d => d.exercises).find(e => e.name === BENCH)!
  check(`harness: the forecast raised that lifted row (${P2} -> ${row.suggested_load_kg})`, (row.suggested_load_kg ?? 0) > P2)
  check('N3: ...and kept the lifted mark (no settle pass may lower it), marked as the plan\'s forecast', !!row.load_from_log && loadSetByAnotherRoad(row) && row.load_source === 'log_forecast', { log: row.load_from_log, src: row.load_source })
  check('N3: ...the coach calls it the plan\'s forecast', coachLoadSourceKey(row, false) === 'log_forecast')
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} forecast-hold check(s) FAILED`); process.exit(1) }
console.log('All forecast-hold checks passed.')
