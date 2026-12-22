// ---------------------------------------------------------------------------
// EVERY SCREEN TELLS THE SAME TRUTH ABOUT A WEIGHT (22 Dec 2026). What the person sees or gets, asked of the app's own
// functions on generated plans and a fake database; the screens themselves are driven by verify:weights-truth.
//   1. a belted set carries its belt to the next box; 2. the block review reads loading weeks and no circuits;
//   3. a typed weight far from today's number is asked about; 4. the weeks ahead come back when the log is corrected,
//   stand where the card holds, and reach into the next block; 5. History, its graph and records say the belt;
//   6. the help on an assisted lift; 7. units; 8. a lift never logged; 9. Home's lift line; 10. what the chat is sent.
// ---------------------------------------------------------------------------
process.env.TZ = 'UTC'
import { setSupabaseClient } from '../src/lib/supabase'
import { FakeDb, installMemoryStorage } from './sim-users/fake-db'
import { personFor, SIM_START, addDays, ALL_DAYS } from './sim-users/people'
import { quiet } from './sim-users/sim'
import type { Exercise, MesocycleWeek, UserProfile } from '../src/lib/types'

const db = new FakeDb(); setSupabaseClient(db.client() as never); installMemoryStorage()
const { generateMesocycle, setRandomSource, resetRandomSource } = await import('../src/lib/exercise-plan')
const { seededRngFromKey } = await import('../src/lib/seeded-random')
const { setDevClockOverride } = await import('../src/lib/dev-clock')
const { getExerciseEntry, getExerciseId } = await import('../src/lib/exercise-db')
const { todaysCardWeights, liveRowExercise, todaysCardRows, blockHoldNoteToday } = await import('../src/lib/todays-card-weights')
const { layoffStatus, NO_LAYOFF } = await import('../src/lib/layoff')
const { getLastWorkingSessionDate } = await import('../src/lib/set-log-store')
const { planReforecast, liftsAhead, reforecastLine } = await import('../src/lib/reforecast')
const { getExerciseHistory, derivePRHistory, deriveStrengthTrend, readingForMoment } = await import('../src/lib/exercise-history')
const { checkForBlockReview } = await import('../src/lib/block-review')
const { dayNameOf } = await import('../src/lib/session-move')
const { EFFORT_RPE } = await import('../src/lib/lift-effort')
const { carriedWeightFor, blankWeightFor } = await import('../src/lib/set-row')
const { typedWeightQuestion } = await import('../src/lib/set-plausibility')
const { stuckLifts } = await import('../src/lib/coach-patterns')
const { formatCompletedSummary } = await import('../src/lib/session-derive')
const { bestFor } = await import('../src/lib/hold-best')
const { recordPhrase } = await import('../src/lib/coach-voice')
const { pickRecentPRs, loadDashboardData } = await import('../src/lib/dashboard-data')
const { nextBarbellLift } = await import('../src/lib/tools-card')
const { cardWeightsForChat, liveLoadFactsFromCard } = await import('../src/lib/coach-load-source')
const { assistanceToday } = await import('../src/lib/assistance-hold')
const { loadSourceLabel } = await import('../src/components/exercise/LoadChip')
const { getLoadIncrementKg, categorize, roundToPlate, DELOAD_LOAD_FRACTION } = await import('../src/lib/load-prescription')

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)?.slice(0, 400)}` : ''}`) }
}

// --- the plan, the log, the card and the sweep, each the app's own -----------------------------------------------------
const PID = 'px', PC = `${SIM_START}T12:00:00`
const rows = db.table('exercise_set_logs')
async function planFor(over: Partial<UserProfile> = {}, days = ['Monday', 'Tuesday', 'Thursday', 'Friday'], key = 'probe') {
  const p = { ...personFor(0).profile, id: PID, age: 32, gender: 'male', weight_kg: 85, height_cm: 180, fitness_goal: 'hypertrophy', equipment_access: 'full_gym', training_style: 'bodybuilding', training_experience: 'intermediate', session_duration_preference: '60-90', recovery_capacity: 'high', conditioning_preference: 'tolerate', injuries: [], health_conditions: [], concurrent_activities: [], kit_statements: undefined, max_dumbbell_kg: null, ...over, training_days: ALL_DAYS.map(day => ({ day, available: days.includes(day) })) } as unknown as UserProfile
  setDevClockOverride(PID, SIM_START)
  const m = await quiet(() => { setRandomSource(seededRngFromKey(key)); try { return generateMesocycle(p) } finally { resetRandomSource() } })
  return { p, m }
}
const dateOf = (w: number, day: string) => { for (let k = 0; k < 7; k++) { const d = addDays(SIM_START, (w - 1) * 7 + k); if (dayNameOf(d) === day) return d } throw new Error('no date') }
const weekOf = (date: string) => Math.floor((Date.parse(date) - Date.parse(SIM_START)) / 6048e5) + 1
type S = [number, number, { bw?: 1; added?: number; circuit?: 1 }?]
let n = 0
const log = (date: string, name: string, sets: S[], o: { felt?: keyof typeof EFFORT_RPE; own?: 1 } = {}) => sets.forEach((s, i) => rows.push({
  session_id: `px|${date}${o.own ? '|own' : ''}`, user_id: PID, exercise_id: getExerciseId(name), exercise_name: name, week_number: weekOf(date), day: dayNameOf(date), set_number: i + 1,
  weight_kg: s[0], reps_completed: s[1], rpe: i === sets.length - 1 && o.felt ? EFFORT_RPE[o.felt] : null, is_bodyweight: !!s[2]?.bw, is_warmup: false, drop_index: 0,
  added_load_kg: s[2]?.added ?? null, circuit: !!s[2]?.circuit, completed_at: `${date}T18:${String(n++ % 60).padStart(2, '0')}:00Z`, unit: 'reps' }))
const clear = () => { rows.length = 0; localStorage.clear() }
const cardInput = async (m: MesocycleWeek[], p: UserProfile, date: string) => {
  const w = weekOf(date), wk = m.find(x => x.week_number === w)!
  setDevClockOverride(PID, date)
  return { profileId: PID, today: date, liveWeek: w, workout: wk.days.find(d => d.day === dayNameOf(date))!, liveWeekPlan: wk.days, mesocycle: m, planCreatedAt: PC, currentWeek: wk, profile: p, layoff: layoffStatus(await getLastWorkingSessionDate(PID, date), date) }
}
const cardOf = async (m: MesocycleWeek[], p: UserProfile, date: string, name: string) => {
  const input = await cardInput(m, p, date)
  const c = await quiet(() => todaysCardWeights(input))
  const ex = input.workout.exercises.find(e => e.name === name)!
  return { row: liveRowExercise(ex, { progressedLoads: c.loads, progressedAddedLoads: c.added, layoff: input.layoff, profile: p, notes: c.notes }).rowEx, note: c.notes[name] }
}
const sweep = async (m: MesocycleWeek[], p: UserProfile, date: string, o: { through?: string; redFlagDates?: string[] } = {}) => {
  setDevClockOverride(PID, date)
  const w = weekOf(date)
  const h = new Map<string, Awaited<ReturnType<typeof getExerciseHistory>>>()
  for (const name of liftsAhead(m, w)) h.set(name, await getExerciseHistory(PID, getExerciseId(name), 60, { progression: true, localDates: true }))
  return planReforecast({ mesocycle: m, profile: p, planCreatedAt: PC, liveWeek: w, today: date, throughDate: o.through, historyFor: x => h.get(x) ?? [], redFlagDates: o.redFlagDates })
}
const rowIn = (m: MesocycleWeek[], week: number, name: string): Exercise | undefined => m.find(w => w.week_number === week)!.days.flatMap(d => d.exercises).find(e => e.name === name)
const kgIn = (m: MesocycleWeek[], week: number, name: string) => rowIn(m, week, name)?.suggested_load_kg ?? null
const BENCH = 'Barbell Bench Press', OHP = 'Overhead Press', PULL = 'Pull-Ups', ASSIST = 'Pull-Ups (Assisted)'
const { p, m } = await planFor()

console.log('\n1. A belted set carries its belt')
{
  const set1 = { set_number: 1, weight_kg: 0, is_bodyweight: true, added_load_kg: 2.5 }
  const box = (above: object[], planKg: number | null) => blankWeightFor({ carry: carriedWeightFor(2, above as never), planKg, lastTimeKg: null, fallback: '0' }).text
  check('set 1 logged at +2.5: set 2\'s box holds 2.5, not 0', box([set1], 2.5) === '2.5', box([set1], 2.5))
  check('...and what he hung beats the plan\'s belt (+5 on set 1, plan +2.5)', box([{ ...set1, added_load_kg: 5 }], 2.5) === '5')
  check('set 1 done at bodyweight: set 2 is bodyweight', box([{ ...set1, added_load_kg: null }], 2.5) === '0')
}

console.log('\n2. A stall and a held weight: loading weeks only, never a circuit')
{
  const F = (w: number) => dateOf(w, 'Friday'), monday9 = new Date(`${dateOf(9, 'Monday')}T09:00:00Z`)
  check('harness: the overhead press is a Friday main lift in weeks 5 to 11', [5, 6, 7, 9, 10, 11].every(w => rowIn(m, w, OHP)?.tier === 'tier_1_primary'))
  const four = (kg: number, r: number): S[] => Array(4).fill([kg, r])
  clear(); for (const w of [5, 6, 7]) log(F(w), OHP, four(40, 7)); log(F(8), OHP, [[27.5, 10], [27.5, 10]])
  let r = await checkForBlockReview(PID, m, p, PC, monday9)
  check('stuck at 40 for three weeks, then a deload at 27.5: held at 40', /Held steady at 40kg/.test(r.messages[0] ?? ''), r.messages)
  const after = r.mesocycle ?? m
  check('...and the block is printed at 40, the deload lighter', [9, 10, 11].every(w => kgIn(after, w, OHP) === 40) && (kgIn(after, 12, OHP) ?? 99) < 40, [9, 10, 11, 12].map(w => kgIn(after, w, OHP)))
  const c = await cardOf(after, p, F(9), OHP)
  check('...the same number as that day\'s card', c.row.suggested_load_kg === 40, c.row.suggested_load_kg)
  const held = rowIn(after, 10, OHP)!
  check('the hold line stands while the card is at that weight, and goes when his log has moved on', blockHoldNoteToday(held, 40) != null && blockHoldNoteToday(held, undefined) != null && blockHoldNoteToday(held, 42.5) == null)
  clear(); log(F(5), OHP, four(40, 7)); log(F(6), OHP, four(40, 8)); log(F(7), OHP, four(40, 8)); log(F(8), OHP, [[27.5, 10], [27.5, 10]])
  r = await checkForBlockReview(PID, m, p, PC, monday9)
  check('a rep gained, then a normal deload, is not a stall', r.messages.length === 0, r.messages)
  clear(); for (const w of [5, 6, 7]) log(F(w), OHP, four(40, 7)); log(dateOf(7, 'Saturday'), OHP, [[20, 20, { circuit: 1 }], [20, 20, { circuit: 1 }]], { own: 1 })
  r = await checkForBlockReview(PID, m, p, PC, monday9)
  check('a 20 kg circuit on the last Saturday: still held at 40, never 20', /Held steady at 40kg/.test(r.messages[0] ?? ''), r.messages)
  const swing = (d: string, circuit: boolean) => ({ user_id: PID, exercise_name: 'Kettlebell Swing', exercise_id: 'kettlebell-swing', set_number: 1, date: d, weight_kg: 16, reps_completed: 20, circuit })
  const dates = ['2027-01-05', '2027-01-12', '2027-01-19']
  check('three weeks of swings inside circuits are not a stuck lift', stuckLifts(dates.map(d => swing(d, true))).length === 0)
  check('control: the same three as ordinary sets are', stuckLifts(dates.map(d => swing(d, false))).length === 1)
}

console.log('\n3. A typed weight far from today\'s number is asked about once')
{
  const q = (typedKg: number, todaysKg: number | null, loggedTodayKg: number[] = [], exerciseName = BENCH, added = false) => typedWeightQuestion({ typedKg, todaysKg, loggedTodayKg, exerciseName, added })
  check('160 on a 62.5 day is asked about, naming both', /160 kg/.test(q(160, 62.5) ?? '') && /62\.5 kg/.test(q(160, 62.5) ?? '') && /Tap ✓ again/.test(q(160, 62.5) ?? ''), q(160, 62.5))
  check('6.25 for 62.5 is asked about too (under half)', q(6.25, 62.5) != null)
  check('70 on a 62.5 day is not', q(70, 62.5) == null)
  check('a weight near a set he already logged today is not asked again', q(100, 62.5, [100]) == null && q(100, 62.5, [62.5]) != null)
  check('one notch on a light dumbbell is not a question (4 for 2), ten times is', q(4, 2, [], 'Dumbbell Lateral Raises') == null && q(20, 2, [], 'Dumbbell Lateral Raises') != null)
  check('no number today: nothing to compare, nothing asked', q(100, null) == null)
  check('the unit is the card\'s, and a belt is said as added', /42 kg per hand/.test(q(42, 16, [], 'Neutral-Grip Dumbbell Press') ?? '') && /25 kg added/.test(q(25, 2.5, [], PULL, true) ?? ''))
}

console.log('\n4. The weeks ahead follow the log: back when it is corrected, still when the card holds, into the next block')
{
  const mon = (w: number) => dateOf(w, 'Monday')
  const own = [5, 6, 7, 8].map(w => kgIn(m, w, BENCH)!)
  check(`harness: bench on Mondays, weeks 5-8 printed ${own.join(', ')}, and back in a later block`, own.every(k => k > 0) && [9, 10, 11].some(w => kgIn(m, w, BENCH) != null))
  // his typo
  clear(); log(mon(6), BENCH, [[62.5, 8], [62.5, 8], [82.5, 8], [62.5, 8]])
  const typo = await sweep(m, p, mon(6))
  check(`82.5 typed for 62.5 puts it in week 7 (${kgIn(typo.next, 7, BENCH)})`, kgIn(typo.next, 7, BENCH)! > own[2])
  rows[2].weight_kg = 62.5
  const right = await sweep(typo.next, p, dateOf(6, 'Tuesday'))
  check(`...put right the next day, week 7 is the plan's ${own[2]} again and the deload with it`, kgIn(right.next, 7, BENCH) === own[2] && kgIn(right.next, 8, BENCH) === own[3], [7, 8].map(w => kgIn(right.next, w, BENCH)))
  check('...and the line says it, naming the lift and both weights', /Barbell Bench Press 82\.5 → 65 kg/.test(reforecastLine(right.moves) ?? ''), reforecastLine(right.moves))
  const again = await sweep(right.next, p, dateOf(6, 'Wednesday'))
  check('...and it settles: the next sweep moves nothing', again.changedWeeks.length === 0, again.moves)
  const good = await sweep(m, p, mon(6))
  check('a corrected forecast is the one the right log would have made', [7, 8, 9, 10, 11].every(w => kgIn(good.next, w, BENCH) === kgIn(right.next, w, BENCH)), [7, 8, 9, 10, 11].map(w => [kgIn(good.next, w, BENCH), kgIn(right.next, w, BENCH)]))
  rows.length = 0
  const gone = await sweep(typo.next, p, dateOf(6, 'Tuesday'))
  check('the session deleted: every week ahead is exactly the plan\'s own again', [7, 8, 9, 10, 11, 12].every(w => kgIn(gone.next, w, BENCH) === kgIn(m, w, BENCH) && rowIn(gone.next, w, BENCH)?.load_source === rowIn(m, w, BENCH)?.load_source && rowIn(gone.next, w, BENCH)?.forecast_base == null), [7, 8, 9].map(w => rowIn(gone.next, w, BENCH)?.suggested_load_kg))
  check('...and never under the plan\'s own number', [7, 8].every(w => kgIn(gone.next, w, BENCH)! >= kgIn(m, w, BENCH)!))
  // corrected on the day itself, after Finish, with the app reopened (today no longer counted as finished)
  clear(); log(mon(6), BENCH, [[62.5, 8], [62.5, 8], [82.5, 8], [62.5, 8]]); rows[2].weight_kg = 70
  const sameDay = await sweep(typo.next, p, mon(6), { through: addDays(mon(6), -1) })
  check('corrected on the day itself: worked out again from that same session, not from nothing', kgIn(sameDay.next, 7, BENCH) === kgIn((await sweep(m, p, mon(6))).next, 7, BENCH) && kgIn(sameDay.next, 7, BENCH)! < kgIn(typo.next, 7, BENCH)!, [kgIn(sameDay.next, 7, BENCH), kgIn(typo.next, 7, BENCH)])
  // a week he set himself
  clear(); log(mon(6), BENCH, [[62.5, 8], [62.5, 8], [82.5, 8], [62.5, 8]])
  const his = typo.next.map(w => w.week_number !== 7 ? w : { ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => e.name === BENCH ? { ...e, weight_set_by_user: true, suggested_load_kg: 77.5 } : e) })) }) as MesocycleWeek[]
  rows[2].weight_kg = 62.5
  check('a week he set himself is left as he set it', kgIn((await sweep(his, p, dateOf(6, 'Tuesday'))).next, 7, BENCH) === 77.5)

  // held
  clear(); log(mon(5), BENCH, [[55, 7], [55, 6], [55, 5], [55, 4]], { felt: 'hard' })
  const held = await sweep(m, p, dateOf(5, 'Tuesday'))
  const next5 = await cardOf(held.next, p, mon(6), BENCH)
  check(`Too hard and short at 55: the card says ${next5.row.suggested_load_kg}, and weeks 6 and 7 say it too (${[6, 7].map(w => kgIn(held.next, w, BENCH))})`, next5.row.suggested_load_kg === 55 && [6, 7].every(w => kgIn(held.next, w, BENCH) === 55))
  check('...the deload is its fraction of that, never heavier than the plan\'s', kgIn(held.next, 8, BENCH) === Math.min(own[3], roundToPlate(55 * DELOAD_LOAD_FRACTION, 'barbell')), kgIn(held.next, 8, BENCH))
  check('...and it says so', /Barbell Bench Press 62\.5 → 55 kg/.test(reforecastLine(held.moves) ?? ''), reforecastLine(held.moves))
  const laterBench = [9, 10, 11, 13, 14, 15].filter(w => kgIn(m, w, BENCH) != null).slice(0, 3)
  check(`...the next block it is in opens no higher than the card would (${laterBench.map(w => `w${w} ${kgIn(m, w, BENCH)}->${kgIn(held.next, w, BENCH)}`).join(', ')})`, kgIn(held.next, laterBench[0], BENCH)! < kgIn(m, laterBench[0], BENCH)!)
  log(mon(6), BENCH, [[55, 8], [55, 8], [55, 8], [55, 8]])
  const back = await sweep(held.next, p, dateOf(6, 'Tuesday'))
  const step = getLoadIncrementKg(getExerciseEntry(BENCH)!, categorize(getExerciseEntry(BENCH)!), 55)
  check(`every set done at 55 the week after: week 7 climbs back a step at a time (${kgIn(back.next, 7, BENCH)}), not in one jump to the plan's ${own[2]}`, kgIn(back.next, 7, BENCH)! > 55 && kgIn(back.next, 7, BENCH)! <= 55 + step + 1e-9, kgIn(back.next, 7, BENCH))
  // Coming back from a hold the page takes what that day's card gives (here two steps, inside a lower-body lift's 10%).
  const LEG = m[5].days.flatMap(d => d.exercises.map(e => ({ day: d.day, e }))).find(x => x.e.name === 'Front Squat')!
  const legKg = kgIn(m, 5, LEG.e.name)! - 15, legTop = Math.max(...LEG.e.reps.match(/\d+/g)!.map(Number)), legSets = LEG.e.sets
  clear(); log(dateOf(5, LEG.day), LEG.e.name, Array(legSets).fill([legKg, 4]), { felt: 'hard' })
  const legHeld = await sweep(m, p, addDays(dateOf(5, LEG.day), 1))
  log(dateOf(6, LEG.day), LEG.e.name, Array(legSets).fill([legKg, legTop]))
  const legBack = await sweep(legHeld.next, p, addDays(dateOf(6, LEG.day), 1))
  const legCard = (await cardOf(legHeld.next, p, dateOf(7, LEG.day), LEG.e.name)).row.suggested_load_kg!
  check(`${LEG.e.name} held at ${legKg}, then done in full: week 7 is ${kgIn(legBack.next, 7, LEG.e.name)}, that day's card (${legCard}), within 10%`, kgIn(legHeld.next, 7, LEG.e.name) === legKg && kgIn(legBack.next, 7, LEG.e.name) === legCard && legCard > legKg && legCard <= legKg * 1.1 + 1e-9, [legKg, legCard, kgIn(legHeld.next, 7, LEG.e.name), kgIn(legBack.next, 7, LEG.e.name)])
  clear(); log(mon(5), BENCH, [[55, 7], [55, 6], [55, 5], [55, 4]], { felt: 'hard' })
  check('a session a red flag ended changes nothing, up or down', (await sweep(m, p, dateOf(5, 'Tuesday'), { redFlagDates: [mon(5)] })).changedWeeks.length === 0)
  clear(); log(mon(5), BENCH, [[50, 8], [50, 8], [50, 8], [50, 8]])
  check('a session done in full, only lighter than the plan, lowers nothing', (await sweep(m, p, dateOf(5, 'Tuesday'))).moves.every(x => x.toKg > x.fromKg))

  // the next block
  clear(); for (const [w, kg] of [[5, 65], [6, 67.5], [7, 70]]) log(mon(w), BENCH, Array(4).fill([kg, 8]))
  const ahead = await sweep(m, p, dateOf(7, 'Tuesday'))
  const first = [9, 10, 11, 13, 14, 15].find(w => kgIn(m, w, BENCH) != null)!
  log(mon(8), BENCH, [[kgIn(ahead.next, 8, BENCH)!, 10], [kgIn(ahead.next, 8, BENCH)!, 10]])
  const onTheDay = await cardOf(ahead.next, p, mon(first), BENCH)
  check(`benched 65, 67.5, 70: week ${first} no longer reads the setup's guess (${kgIn(m, first, BENCH)} -> ${kgIn(ahead.next, first, BENCH)})`, kgIn(ahead.next, first, BENCH)! > kgIn(m, first, BENCH)!)
  check(`...and it is what the card says on the day (${onTheDay.row.suggested_load_kg})`, first > 9 || onTheDay.row.suggested_load_kg === kgIn(ahead.next, first, BENCH), [first, onTheDay.row.suggested_load_kg])
  clear(); for (const [w, kg] of [[5, 60], [6, 60], [7, 77.5]]) log(mon(w), BENCH, Array(4).fill([kg, 8]))
  const late = await sweep(m, p, dateOf(7, 'Tuesday'))
  log(mon(8), BENCH, [[50, 10], [50, 10]])
  const lateCard = await cardOf(late.next, p, mon(first), BENCH)
  check(`...a block that only came good in its last week: still the card's own number on the day (${kgIn(late.next, first, BENCH)})`, kgIn(late.next, first, BENCH) === lateCard.row.suggested_load_kg, [kgIn(late.next, first, BENCH), lateCard.row.suggested_load_kg])
  check('...at most one session\'s move from what he lifted', kgIn(ahead.next, first, BENCH)! <= 70 * 1.05 + 2.5 && kgIn(ahead.next, first, BENCH)! >= 65)
  check('...its deload stays lighter than its loading weeks', (() => { const b = m.find(w => w.week_number === first)!.block_number; const d = ahead.next.find(w => w.block_number === b && w.is_deload)!.week_number; const kg = kgIn(ahead.next, d, BENCH); return kg == null || kg < kgIn(ahead.next, first, BENCH)! })())
  check('...weeks already behind him and this one are untouched', m.filter(w => w.week_number <= 7).every(w => ahead.next.find(x => x.week_number === w.week_number) === w))
}

console.log('\n5. History says the belt')
{
  clear()
  log(dateOf(5, 'Tuesday'), PULL, Array(3).fill([0, 9, { bw: 1 }])); log(dateOf(6, 'Tuesday'), PULL, Array(3).fill([0, 8, { bw: 1, added: 5 }])); log(dateOf(7, 'Tuesday'), PULL, Array(3).fill([0, 8, { bw: 1, added: 10 }]))
  const h = await getExerciseHistory(PID, getExerciseId(PULL))
  const line = (i: number) => formatCompletedSummary(h[i].sets.map(s => ({ set_number: s.setNumber, weight_kg: s.weightKg, reps_completed: s.repsCompleted, is_bodyweight: s.isBodyweight, added_load_kg: s.addedLoadKg })), PULL)
  check('a session at +10 reads "Bodyweight +10kg × 8, 8, 8"', line(0) === 'Bodyweight +10kg × 8, 8, 8', line(0))
  check('...and one at bodyweight "Bodyweight × 9, 9, 9"', line(2) === 'Bodyweight × 9, 9, 9', line(2))
  const t = deriveStrengthTrend(h)
  check('the graph is the added weight, climbing 5 to 10', t.metric === 'added_load' && t.points.map(x => x.value).join() === '5,10', t)
  const prs = derivePRHistory(h).map(x => bestFor(PULL, readingForMoment(x)))
  check('+10 over +5 is a record, said as "+10kg"', prs.join() === '+10kg', prs)
  const mixed = formatCompletedSummary([[5, 8], [0, 9]].map(([a, r], i) => ({ set_number: i + 1, weight_kg: 0, reps_completed: r, is_bodyweight: true, added_load_kg: a || null })), PULL)
  check('a belt on one set and not the next is said set by set', mixed === 'Bodyweight +5kg × 8 · Bodyweight × 9', mixed)
}

console.log('\n6. The help on an assisted lift')
{
  const on = m.filter(w => rowIn(m, w.week_number, ASSIST)).map(w => ({ w: w.week_number, b: w.block_number, kg: rowIn(m, w.week_number, ASSIST)!.suggested_assistance_kg! }))
  const blocks = [...new Set(on.map(x => x.b))]
  check('harness: the assisted pull-up is in two blocks', blocks.length >= 2, on)
  const ends = on.filter(x => x.b === blocks[0]).at(-1)!.kg, starts = on.find(x => x.b === blocks[1])!.kg
  check(`a new block starts where the last one ended (${ends} -> ${starts}), never back at the first number`, starts === ends && starts < on[0].kg, on)
  check('...and help only ever comes off across the plan', on.every((x, i) => i === 0 || x.kg <= on[i - 1].kg), on.map(x => x.kg))
  const tue = (w: number) => dateOf(w, 'Tuesday')
  const w2 = rowIn(m, 2, ASSIST)!.suggested_assistance_kg!, w3 = rowIn(m, 3, ASSIST)!.suggested_assistance_kg!
  clear(); log(tue(2), ASSIST, [[0, 3, { bw: 1 }], [0, 2, { bw: 1 }], [0, 1, { bw: 1 }]], { felt: 'hard' })
  let c = await cardOf(m, p, tue(3), ASSIST)
  check(`3, 2 and 1 reps, Too hard: the same ${w2} kg of help next time, not the plan's ${w3}, with a line saying so`, c.row.suggested_assistance_kg === w2 && w2 > w3 && /Same 15 kg of help/.test(c.note?.note ?? ''), [c.row.suggested_assistance_kg, c.note?.note])
  clear(); log(tue(2), ASSIST, Array(3).fill([0, 14, { bw: 1 }]))
  c = await cardOf(m, p, tue(3), ASSIST)
  check(`every set at the top: the plan's ${w3} stands, no line`, c.row.suggested_assistance_kg === w3 && c.note == null, c)
  const S2 = (reps: number, printedKg: number, week: number) => ({ date: addDays('2026-10-06', 7 * week), sets: [1, 2, 3].map(i => ({ set_number: i, reps_completed: reps, weight_kg: 0, is_bodyweight: true })) as never, printedKg, range: [8, 10] as [number, number], prescribedSets: 3 })
  check('held for two sessions, then done: it comes off one step at a time (20, 20, 20 -> 15, though the plan says 5)', assistanceToday(5, { date: addDays('2026-10-06', 21), low: 8 }, [S2(3, 20, 0), S2(3, 15, 1), S2(9, 10, 2)])?.kg === 15)
  // SHORT EVERY WEEK KEEPS THE SAME HELP FOR EVER (22 Dec 2026): read five sessions back, it came quietly off from week 7
  // under "Same 30 kg of help as last time" (it had been 35). The whole plan, deloads included, through the real card.
  for (const [felt, reps] of [['hard', 4], [undefined, 4]] as const) {
    clear()
    const seen: { w: number; kg: number; note: string; reps: string }[] = []
    for (const w of m.filter(x => rowIn(m, x.week_number, ASSIST))) {
      const day = w.days.find(d => d.exercises.some(e => e.name === ASSIST))!.day, date = dateOf(w.week_number, day)
      const got = await cardOf(m, p, date, ASSIST)
      seen.push({ w: w.week_number, kg: got.row.suggested_assistance_kg!, note: got.note?.note ?? '', reps: got.row.reps })
      // The deload he manages: it is light on purpose, and it takes nothing off either.
      log(date, ASSIST, Array(3).fill([0, w.is_deload ? 14 : reps, { bw: 1 }]), w.is_deload ? {} : { felt })
    }
    const first = seen[0].kg, rest = seen.slice(1)
    check(`four reps every week${felt ? ', Too hard' : ''}, ${seen.length} weeks: ${first} kg of help in every one, though the plan ends at ${on.at(-1)!.kg}`, seen.length >= 7 && rest.every(x => x.kg === first) && on.at(-1)!.kg < first, seen.map(x => x.kg))
    check('...and every line that says "same" is true, with the row at the bottom of its range, never past what he could do', rest.every(x => x.note === '' || new RegExp(`Same ${first} kg of help as last time`).test(x.note)) && rest.filter(x => !m.find(w => w.week_number === x.w)!.is_deload).every(x => !x.reps.includes('-')), rest)
  }
  // The first session back after ten days or more takes nothing off.
  const wk = on.filter(x => x.b === blocks[1]).map(x => x.w), dayOfA = m.find(w => w.week_number === wk[0])!.days.find(d => d.exercises.some(e => e.name === ASSIST))!.day
  clear(); log(dateOf(wk[0], dayOfA), ASSIST, Array(3).fill([0, 14, { bw: 1 }]))
  const usedThen = rowIn(m, wk[0], ASSIST)!.suggested_assistance_kg!
  const soon = (await cardOf(m, p, dateOf(wk[1], dayOfA), ASSIST)).row.suggested_assistance_kg, late = await cardOf(m, p, dateOf(wk[2], dayOfA), ASSIST)
  check(`every rep at ${usedThen} kg of help: a week later ${soon}, but two weeks later the first session back keeps ${usedThen}`, soon! < usedThen && late.row.suggested_assistance_kg === usedThen && /Same \d+ kg of help as last time/.test(late.note?.note ?? ''), [soon, late.row.suggested_assistance_kg, late.note?.note])
}

console.log('\n7. A number carries its unit')
{
  const pair = 'Neutral-Grip Dumbbell Press', side = 'Cable Lateral Raises', leg = 'Single-Leg Leg Extension'
  const words: [string, string][] = [[pair, ' per hand'], [side, ' (single side)'], [leg, ' per leg'], [BENCH, '']]
  for (const [name, unit] of words) {
    const set = [{ set_number: 1, weight_kg: 24, reps_completed: 10, is_bodyweight: false }]
    check(`${name}: record, history and weeks-ahead line all say "24${unit || ' kg'}"`, bestFor(name, { kind: 'load', weightKg: 24 }) === `24kg${unit}` && bestFor(name, { kind: 'best_set', weightKg: 24, reps: 10 }) === `24kg${unit} × 10`
      && formatCompletedSummary(set, name) === `24kg${unit} × 10` && (reforecastLine([{ name, weekNumber: 7, fromKg: 22, toKg: 24 }]) ?? '').endsWith(`22 → 24 kg${unit}.`), [bestFor(name, { kind: 'load', weightKg: 24 }), formatCompletedSummary(set, name), reforecastLine([{ name, weekNumber: 7, fromKg: 22, toKg: 24 }])])
  }
  const recent = pickRecentPRs([{ exerciseName: pair, metric: 'load', value: 24, previous: 22, date: SIM_START } as never], SIM_START)
  check('Home\'s tip and the coach\'s nudge: "at 24kg per hand"', recordPhrase(recent[0]) === `${pair} at 24kg per hand`, recordPhrase(recent[0]))
}

console.log('\n8. A lift never logged')
{
  // The bench is on Mondays with nothing logged: a strength week whose printed sets climb (the fixture is the plan's own row).
  clear(); log(dateOf(9, 'Tuesday'), 'Close-Grip Lat Pulldown', [[50, 8]])
  const climbing = m.flatMap(w => w.is_deload || w.isCalibrationWeek ? [] : w.days.flatMap(d => d.exercises.filter(e => new Set(e.per_set_load?.map(s => s.load_kg)).size > 1 && e.suggested_load_kg != null).map(e => ({ w: w.week_number, day: d.day, name: e.name }))))[0]
  const strong = climbing ? { mm: m, ...climbing } : await (async () => { const o = await planFor({ fitness_goal: 'functional', training_experience: 'advanced', equipment_access: 'full_gym' }, undefined, 'climb'); const f = o.m.flatMap(w => w.is_deload || w.isCalibrationWeek ? [] : w.days.flatMap(d => d.exercises.filter(e => new Set(e.per_set_load?.map(s => s.load_kg)).size > 1).map(e => ({ w: w.week_number, day: d.day, name: e.name }))))[0]; return { mm: o.m, ...f } })()
  check('harness: a loading week whose printed sets climb', !!strong.name, strong.name)
  clear()
  const c = await cardOf(strong.mm, p, dateOf(strong.w, strong.day), strong.name)
  check(`${strong.name}, week ${strong.w}: the card says it is a first time, and never "from your last session"`, c.note?.firstTime === true && /First time on this lift/.test(c.note.note) && loadSourceLabel('first_time', true) === 'start here' && loadSourceLabel('first_time') === 'start here', c.note)
  check(`...and set 1's box is the weight it names (${c.row.per_set_load?.map(s => s.load_kg)})`, (c.row.per_set_load ?? []).length > 0 && c.row.per_set_load!.every(s => s.load_kg === c.row.suggested_load_kg), c.row.suggested_load_kg)
}

console.log('\n9. Home and the plates say what the card says')
{
  // A day the card moves the printed weight: he benched 70 the week before, over a plan of 60.
  clear(); log(dateOf(5, 'Monday'), BENCH, Array(4).fill([70, 8]))
  const date = dateOf(6, 'Monday')
  const input = await cardInput(m, p, date)
  const card = (await cardOf(m, p, date, BENCH)).row.suggested_load_kg!
  check(`harness: the card (${card}) is not the printed weight (${kgIn(m, 6, BENCH)})`, card !== kgIn(m, 6, BENCH))
  const home = await quiet(() => loadDashboardData({ profile: p, macros: null, exercisePlan: m[0].days, mesocycle: m, planCreatedAt: PC, todayLogs: [], liveWeek: 6, dayName: 'Monday', todayStr: date, now: new Date(`${date}T09:00:00`) }))
  check(`Home's lift line reads the card's ${card}`, home.session.leadLift?.name === BENCH && home.session.leadLift.kg === card, home.session.leadLift)
  check('...and so does the reminder sent ahead', home.ahead?.days[date]?.weight === `${card}kg`, home.ahead?.days[date])
  const asCard = { ...input.workout, exercises: (await todaysCardRows(input))! }
  check('the plate card, handed today as the card draws it, starts there', nextBarbellLift([{ date, state: 'due', session: asCard }], date)?.kg === card)
}

console.log('\n10. What the chat is sent for a set told without a weight')
{
  const row = (name: string, o: Partial<Exercise>) => ({ name, sets: 3, reps: '6-8', rest: '90s', ...o }) as Exercise
  const sent = (logged: object[]) => cardWeightsForChat([row(BENCH, { suggested_load_kg: 62.5 }), row(PULL, { suggested_added_load_kg: 5 })], (_id, name) => (name === BENCH ? logged : []) as never)
  check('the card\'s weight, and the belt as a belt', JSON.stringify(sent([])) === JSON.stringify([{ name: BENCH, kg: 62.5 }, { name: PULL, kg: null, added_kg: 5, belt: true }]), sent([]))
  check('with a set already logged today, what the next box holds', sent([{ set_number: 1, weight_kg: 65 }])[0].kg === 65)
  const facts = liveLoadFactsFromCard({ loads: { [BENCH]: 60, [OHP]: 40 }, notes: { [BENCH]: { firstTime: true } } }, false)
  check('a lift never logged is not told to the coach as "from your own logged sets"', !facts.fromLog!.has(BENCH) && facts.fromLog!.has(OHP))
  check('card not read in time: nothing sent, so the server falls back as before', cardWeightsForChat(null, () => []).length === 0)
}
void NO_LAYOFF
console.log(`\n${ran} checks ran, ${failures} failed`)
process.exit(failures > 0 ? 1 : 0)
