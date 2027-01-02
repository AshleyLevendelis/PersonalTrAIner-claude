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
  check(`Too hard and short at 55: the card says ${next5.row.suggested_load_kg}, and weeks 6 and 7 say it too (${[6, 7].map(w => kgIn(held.next, w, BENCH))})`, next5.row.suggested_load_kg === 52.5 && [6, 7].every(w => kgIn(held.next, w, BENCH) === 52.5)) // (his first session at the plan's own weight, 3 Jan 2027: one step down at once)
  check('...the deload is its fraction of that, never heavier than the plan\'s', kgIn(held.next, 8, BENCH) === Math.min(own[3], roundToPlate(55 * DELOAD_LOAD_FRACTION, 'barbell')), kgIn(held.next, 8, BENCH))
  check('...and it says so', /Barbell Bench Press 62\.5 → 52\.5 kg/.test(reforecastLine(held.moves) ?? ''), reforecastLine(held.moves))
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
  check(`${LEG.e.name} held at ${legKg}, then done in full: week 7 is ${kgIn(legBack.next, 7, LEG.e.name)}, that day's card (${legCard}), within 10%`, kgIn(legHeld.next, 7, LEG.e.name)! <= legKg && kgIn(legBack.next, 7, LEG.e.name) === legCard && legCard > legKg && legCard <= legKg * 1.1 + 1e-9, [legKg, legCard, kgIn(legHeld.next, 7, LEG.e.name), kgIn(legBack.next, 7, LEG.e.name)])
  clear(); log(mon(5), BENCH, [[55, 7], [55, 6], [55, 5], [55, 4]], { felt: 'hard' })
  check('a session a red flag ended changes nothing, up or down', (await sweep(m, p, dateOf(5, 'Tuesday'), { redFlagDates: [mon(5)] })).changedWeeks.length === 0)
  clear(); for (const w of [2, 3]) log(mon(w), BENCH, Array(4).fill([kgIn(m, w, BENCH)!, 8])); log(mon(5), BENCH, [[50, 8], [50, 8], [50, 8], [50, 8]])
  check('a lift he knows (a third session), done in full and only lighter than the plan, lowers nothing', (await sweep(m, p, dateOf(5, 'Tuesday'))).moves.every(x => x.toKg > x.fromKg))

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

console.log('\n4b. The page reads his log with the card\'s own function, and says it once')
{
  const { applyReforecast, undoReforecast } = await import('../src/lib/reforecast')
  const mon = (w: number) => dateOf(w, 'Monday')
  const kgs = (x: MesocycleWeek[]) => [6, 7, 8, 9, 10, 11].map(w => kgIn(x, w, BENCH)).join()
  const four = (kg: number, r: number): S[] => Array(4).fill([kg, r])
  let cur = m
  const sessions = db.table('workout_sessions')
  const open = async (date: string, finished: boolean) => {
    setDevClockOverride(PID, date)
    const r = await quiet(() => applyReforecast({ profileId: PID, profile: p, current: () => cur, planCreatedAt: PC, today: date, todayFinished: finished, now: new Date(`${date}T20:00:00Z`) }))
    if (r && 'next' in r) { cur = r.next; return r.line }
    return null
  }
  // REOPENED THE SAME EVENING, AND NEXT MORNING: what the finish decided stands, with no second line.
  for (const [label, five, six] of [['short on every set', four(60, 8), four(60, 5)], ['Too hard at 62.5', four(60, 8), four(62.5, 5)], ['done in full', four(60, 5), four(62.5, 8)], ['at 65 x 8 after a held week', four(60, 5), four(65, 8)]] as [string, S[], S[]][]) {
    clear(); sessions.length = 0; cur = m
    log(mon(5), BENCH, five); await open(dateOf(5, 'Tuesday'), false)
    log(mon(6), BENCH, six, label.startsWith('Too') ? { felt: 'hard' } : {})
    sessions.push({ id: `px|${mon(6)}`, profile_id: PID, date: mon(6), is_completed: true, finished_at: `${mon(6)}T19:00:00Z` })
    await open(mon(6), true); const decided = kgs(cur)
    const lines = [await open(mon(6), false), await open(mon(6), false), await open(dateOf(6, 'Tuesday'), false)]
    check(`week 6 ${label}: opened again that evening and the next day, the weeks ahead are as Finish left them (${decided})`, kgs(cur) === decided && lines.every(l => l == null), { decided, now: kgs(cur), lines })
  }
  const strongDay = await cardOf(cur, p, mon(7), BENCH)
  check(`...and week 7 is what that day's card says (${strongDay.row.suggested_load_kg}), a held week or not`, kgIn(cur, 7, BENCH) === strongDay.row.suggested_load_kg && strongDay.row.suggested_load_kg === 67.5, [kgs(cur), strongDay.row.suggested_load_kg])
  // A session still running moves nothing, however it is going.
  clear(); sessions.length = 0; cur = m; log(mon(6), BENCH, four(62.5, 4), { felt: 'hard' })
  sessions.push({ id: `px|${mon(6)}`, profile_id: PID, date: mon(6), is_completed: false })
  await open(mon(6), false)
  check('a session not finished yet moves nothing', kgs(cur) === kgs(m), kgs(cur))
  await open(mon(6), true)
  check('control: finished, the same sets bring week 7 down', kgIn(cur, 7, BENCH)! < kgIn(m, 7, BENCH)!, kgs(cur))
  // Finished, and the app closed before it could say so (or finished on another phone): the saved session is asked.
  const byFinish = kgs(cur); cur = m; sessions[0].is_completed = true
  await open(mon(6), false)
  check('finished with the app closed on it: opened again that evening, the weeks ahead follow the session, not a day later', kgs(cur) === byFinish, { now: kgs(cur), byFinish })
  sessions.length = 0

  // DONE AS THE CARD ASKED, NO WEEK COMES DOWN: every loaded lift of the plan, two blocks, each set at the weight and the top
  // of the range on that day's card. (Machine Shrug, 12s on a card that said 10-12: "22.5 -> 20".)
  clear(); cur = m
  // (1 Jan 2027: except a lift's first two sessions in the plan, whose weeks come to what he showed, and never under it.)
  const down: string[] = [], times = new Map<string, number>(), didKg = new Map<string, number>()
  let done = 0, found = 0
  for (let w = 5; w <= 11; w++) for (const day of ['Monday', 'Tuesday', 'Thursday', 'Friday']) {
    const date = dateOf(w, day), wk = cur.find(x => x.week_number === w)!, d = wk.days.find(x => x.day === day)
    if (!d) continue
    const input = await cardInput(cur, p, date), c = await quiet(() => todaysCardWeights(input))
    for (const ex of d.exercises) {
      const entry = getExerciseEntry(ex.name)
      if (!entry || ex.suggested_load_kg == null || ex.tier === 'tier_0_primer' || !/^\d+(-\d+)?$/.test(ex.reps)) continue
      const row = liveRowExercise(ex, { progressedLoads: c.loads, progressedAddedLoads: c.added, layoff: input.layoff, profile: p, notes: c.notes }).rowEx
      log(date, ex.name, Array.from({ length: row.sets }, (_, i) => [row.per_set_load?.[i]?.load_kg ?? row.suggested_load_kg!, Number(row.reps.split('-').at(-1))] as S)); done++
      if (!wk.is_deload) { times.set(ex.name, (times.get(ex.name) ?? 0) + 1); didKg.set(ex.name, row.suggested_load_kg!) }
    }
    const r = await sweep(cur, p, date)
    for (const x of r.moves) if (x.toKg < x.fromKg) (times.get(x.name) ?? 0) <= 2 && (x.toKg >= didKg.get(x.name)! || r.next.find(y => y.week_number === x.weekNumber)!.is_deload) ? found++ : down.push(`w${w} ${day} ${x.name} ${x.fromKg} -> ${x.toKg} in week ${x.weekNumber}`)
    cur = r.next
  }
  check(`every set done as the card asked, ${done} lifts over seven weeks: no line says a week comes down past a lift's second session, or under what he did (${found} did on the first two)`, done >= 80 && found > 0 && down.length === 0, down.slice(0, 4))

  // WHICH SETS SPEAK, the card's answer: the page's next week is never past the card's, and a single, or his own easy or
  // heavy extra workout, changes nothing.
  clear(); log(mon(5), BENCH, four(60, 8)); const plain = kgs((await sweep(m, p, dateOf(5, 'Tuesday'))).next)
  for (const [label, extra, o, day] of [
    ['a single at 90 added at the end', [[90, 1]], {}, null], ['his own Saturday 60 x 8, 8, Too hard', [[60, 8], [60, 8]], { own: 1, felt: 'hard' }, 'Saturday'],
    ['his own Saturday triples at 70', [[70, 3], [70, 3], [70, 3]], { own: 1 }, 'Saturday'],
    ['his own Saturday, one set of 6 at 65', [[65, 6]], { own: 1 }, 'Saturday'], ['his own Saturday 62.5 x 8, 8', [[62.5, 8], [62.5, 8]], { own: 1 }, 'Saturday'], ['the same, Too hard', [[62.5, 8], [62.5, 8]], { own: 1, felt: 'hard' }, 'Saturday'],
    ['his own Saturday 60 x 5, 5', [[60, 5], [60, 5]], { own: 1 }, 'Saturday'], ['his own Saturday 70 x 6 four times, Too hard', four(70, 6), { own: 1, felt: 'hard' }, 'Saturday'], ['his own Saturday, easy, at 50', [[50, 8], [50, 8], [50, 8]], { own: 1 }, 'Saturday'],
  ] as [string, S[], { own?: 1; felt?: 'hard' }, string | null][]) {
    clear()
    if (day) { log(mon(5), BENCH, four(60, 8)); log(dateOf(5, day), BENCH, extra, o) } else log(mon(5), BENCH, [...four(60, 8), ...extra])
    const r = await sweep(m, p, dateOf(5, 'Sunday'))
    check(`60 x 8 done in full, and ${label}: the weeks ahead are the same as without it`, kgs(r.next) === plain, { with: kgs(r.next), without: plain })
    if (o.own && extra.length < 4) { const c = await cardOf(r.next, p, mon(6), BENCH); check(`...and Monday's card is still ${kgIn(r.next, 6, BENCH)}, never "stopped after"`, c.row.suggested_load_kg === kgIn(r.next, 6, BENCH) && !/stopped|short of/.test(c.note?.note ?? ''), [c.row.suggested_load_kg, c.note?.note]) }
  }
  // (A plan that stands still for two weeks is where a single could lift one.)
  const still = m.map(w => ![6, 7].includes(w.week_number) ? w : { ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => (e.name === BENCH ? { ...e, suggested_load_kg: 60 } : e)) })) }) as MesocycleWeek[]
  const flat = async (extra: S[]) => { clear(); log(mon(5), BENCH, [...four(60, 6), ...extra]); return kgs((await sweep(still, p, dateOf(5, 'Tuesday'))).next) }
  const without = await flat([]), withOne = await flat([[80, 1]])
  check('60 x 6 under a plan that prints 60, 60, 60, and a single at 80 at the end: the same weeks as without it', withOne === without, { withOne, without })
  // HIS OWN HEAVY WEDNESDAY is not in the block the next one is worked out from.
  const next3 = async (own: boolean) => { clear(); for (const w of [9, 10]) log(mon(w), BENCH, four(kgIn(m, w, BENCH)!, 6)); if (own) log(dateOf(9, 'Wednesday'), BENCH, [[85, 8], [85, 8], [85, 8]], { own: 1 }); return (await sweep(m, p, dateOf(10, 'Tuesday'))).next }
  const alone = await next3(false), wed = await next3(true), last = (x: MesocycleWeek[]) => [13, 14, 15].map(w => kgIn(x, w, BENCH)).join()
  check('his own Wednesday at 85 x 8 in week 9: weeks 13 to 15 are the same as without it', last(wed) === last(alone), [last(wed), last(alone)])
  clear(); log(mon(5), BENCH, [[70, 3], [50, 8], [50, 8], [50, 8]])
  const tried = await sweep(m, p, dateOf(5, 'Tuesday')), said = await cardOf(tried.next, p, mon(6), BENCH)
  check(`70 stopped at 3 and he did the rest at 50: weeks 6 and 7 stand at the card's ${said.row.suggested_load_kg}, never 62.5 over it`, said.row.suggested_load_kg === 50 && [6, 7].every(w => kgIn(tried.next, w, BENCH) === 50), kgs(tried.next))
  clear(); log(mon(5), BENCH, [[62.5, 2], [60, 8], [60, 8], [60, 8]])
  const failed = await sweep(m, p, dateOf(5, 'Tuesday')), failedCard = await cardOf(failed.next, p, mon(6), BENCH)
  check('62.5 stopped at 2 and 60 x 8 after it, and week 6 was printed at 62.5: the card and the weeks ahead both stand at 60', kgIn(m, 6, BENCH) === 62.5 && failedCard.row.suggested_load_kg === 60 && [6, 7].every(w => kgIn(failed.next, w, BENCH) === 60), [failedCard.row.suggested_load_kg, kgs(failed.next)])
  clear(); log(mon(5), BENCH, four(60, 3), { felt: 'hard' })
  const far = await sweep(m, p, dateOf(5, 'Tuesday')), farCard = await cardOf(far.next, p, mon(6), BENCH)
  check(`three reps of 6-8: the card steps down to ${farCard.row.suggested_load_kg}, and so do the weeks ahead`, farCard.row.suggested_load_kg! < 60 && [6, 7].every(w => kgIn(far.next, w, BENCH) === farCard.row.suggested_load_kg), kgs(far.next))

  // HARD, A DELOAD, HARD AGAIN is not two running, on the card or on the page.
  clear(); log(mon(7), BENCH, four(65, 8), { felt: 'hard' }); log(mon(8), BENCH, [[45, 8], [45, 8]]); log(mon(9), BENCH, four(65, 5), { felt: 'hard' })
  const over = await sweep(m, p, dateOf(9, 'Tuesday')), overCard = await cardOf(over.next, p, mon(10), BENCH)
  check(`Too hard, a deload, Too hard: the card holds 65 and so do weeks 10 and 11`, overCard.row.suggested_load_kg === 65 && [10, 11].every(w => kgIn(over.next, w, BENCH) === 65), [kgs(over.next), overCard.row.suggested_load_kg])

  // ON TWO DAYS AT TWO WEIGHTS, a hold touches the rows of the day it came from.
  const two = m.map(w => rowIn(m, w.week_number, BENCH) == null || w.week_number < 5 || w.is_deload ? w : { ...w, days: w.days.map(d => d.day !== 'Friday' ? d : { ...d, exercises: [...d.exercises, { ...rowIn(m, w.week_number, BENCH)!, reps: '10-12', sets: 3, suggested_load_kg: 47.5, per_set_load: undefined }] }) }) as MesocycleWeek[]
  const on = (x: MesocycleWeek[], w: number, day: string) => x.find(q => q.week_number === w)!.days.find(d => d.day === day)!.exercises.find(e => e.name === BENCH)?.suggested_load_kg
  const friday = dateOf(5, 'Friday')
  clear(); log(mon(5), BENCH, four(60, 8)); log(friday, BENCH, [[45, 9], [45, 9], [45, 8]])
  const both = await sweep(two, p, addDays(friday, 1))
  check(`Monday 60 x 8 done, Friday's 10-12 short at 45: Friday's rows come to 45, Monday's stay (${[6, 7].map(w => `${on(both.next, w, 'Monday')}/${on(both.next, w, 'Friday')}`).join(', ')})`, [6, 7].every(w => on(both.next, w, 'Friday') === 45 && on(both.next, w, 'Monday') === on(two, w, 'Monday')))
  clear(); log(mon(5), BENCH, four(57.5, 5), { felt: 'hard' }); log(friday, BENCH, [[47.5, 12], [47.5, 12], [47.5, 12]])
  const other = await sweep(two, p, addDays(friday, 1))
  check('...and the other way round: Monday short, Friday done', [6, 7].every(w => on(other.next, w, 'Monday') === 55 && on(other.next, w, 'Friday')! >= 47.5), [6, 7].map(w => [on(other.next, w, 'Monday'), on(other.next, w, 'Friday')]))

  // AN UNDO AFTER A DELETED SESSION HOLDS: the line took the typo back and read the week before, so both are remembered.
  clear(); log(mon(5), BENCH, four(67.5, 8)); const w5 = await sweep(m, p, dateOf(5, 'Tuesday'))
  log(mon(6), BENCH, [[67.5, 8], [67.5, 8], [87.5, 8], [67.5, 8]]); const w6 = await sweep(w5.next, p, dateOf(6, 'Tuesday'))
  rows.splice(4)
  const gone = await sweep(w6.next, p, dateOf(6, 'Tuesday'))
  const pick = (from: MesocycleWeek[]) => from.filter(w => gone.changedWeeks.includes(w.week_number))
  const undone = await quiet(() => undoReforecast(PID, { line: 'x', next: gone.next, before: pick(w6.next), after: pick(gone.next), liveWeek: 6, sources: gone.sources, signature: '' }, gone.next))
  check('harness: the deleted session brought the weeks down, and Undo put them back', gone.changedWeeks.length > 0 && undone.ok && kgs((undone as { next: MesocycleWeek[] }).next) === kgs(w6.next), kgs(gone.next))
  const later = undone.ok ? await sweep(undone.next, p, dateOf(6, 'Wednesday')) : gone
  check('...and the next open, with nothing logged, moves nothing', later.changedWeeks.length === 0, reforecastLine(later.moves))

  // ...and the same where the deleted session was the one that brought the weeks down.
  clear(); log(mon(5), BENCH, four(67.5, 8)); const h5 = await sweep(m, p, dateOf(5, 'Tuesday'))
  log(mon(6), BENCH, four(60, 4), { felt: 'hard' }); const h6 = await sweep(h5.next, p, dateOf(6, 'Tuesday'))
  rows.splice(4)
  const up = await sweep(h6.next, p, dateOf(6, 'Tuesday')), again = await sweep(up.next, p, dateOf(6, 'Tuesday'))
  check(`a hard session deleted: week 7 comes back up (${kgIn(h6.next, 7, BENCH)} -> ${kgIn(up.next, 7, BENCH)}), once`, kgIn(up.next, 7, BENCH)! > kgIn(h6.next, 7, BENCH)! && again.changedWeeks.length === 0, [kgs(up.next), kgs(again.next)])
  const was = (from: MesocycleWeek[]) => from.filter(w => up.changedWeeks.includes(w.week_number))
  const taken = await quiet(() => undoReforecast(PID, { line: 'x', next: up.next, before: was(h6.next), after: was(up.next), liveWeek: 6, sources: up.sources, signature: '' }, up.next))
  const then = taken.ok ? await sweep(taken.next, p, dateOf(6, 'Wednesday')) : up
  check('...and undone, the next open leaves it undone', taken.ok && then.changedWeeks.length === 0, reforecastLine(then.moves))

  // A REBUILD CARRIES THE FORECAST AS ONE, with the fresh plan's number under it, so a typo put right later still goes.
  const { rebuildAgainstProfile, untrainedPlanContext } = await import('../src/lib/plan-adaptations')
  clear(); log(mon(6), BENCH, [[62.5, 8], [62.5, 8], [82.5, 8], [62.5, 8]])
  const typo = (await sweep(m, p, mon(6))).next, tuesday = dateOf(6, 'Tuesday')
  setDevClockOverride(PID, tuesday)
  const p60 = { ...p, session_duration_preference: '45-60' } as UserProfile
  const ctx = { ...untrainedPlanContext({ planCreatedAt: PC, today: tuesday, moves: [] } as never), loadCarries: true, fromDate: tuesday }
  const built = await quiet(() => rebuildAgainstProfile(p60, [], typo, typo.map(w => w.week_number).filter(w => w >= 6), ctx as never, 'truth'))
  const plainBuilt = await quiet(() => rebuildAgainstProfile(p60, [], m, m.map(w => w.week_number).filter(w => w >= 6), ctx as never, 'truth'))
  check(`harness: 82.5 typed for 62.5 came through the rebuild (${kgIn(built, 7, BENCH)})`, kgIn(built, 7, BENCH) === 82.5 && kgIn(plainBuilt, 7, BENCH)! < 82.5)
  check('...as the plan\'s forecast, never as a weight he lifted', rowIn(built, 7, BENCH)?.load_source === 'log_forecast' && !rowIn(built, 7, BENCH)?.load_from_log)
  rows[2].weight_kg = 62.5
  const fixed = (await sweep(built, p60, dateOf(6, 'Wednesday'))).next
  check(`...and once it is put right, weeks 7 to 11 are the rebuilt plan's own (${[7, 9, 10, 11].map(w => kgIn(fixed, w, BENCH))})`, [7, 9, 10, 11].every(w => kgIn(fixed, w, BENCH) === kgIn(plainBuilt, w, BENCH)), [7, 9, 10, 11].map(w => [kgIn(fixed, w, BENCH), kgIn(plainBuilt, w, BENCH)]))
}

console.log('\n5. History says the belt')
{
  clear()
  log(dateOf(5, 'Tuesday'), PULL, Array(3).fill([0, 9, { bw: 1 }])); log(dateOf(6, 'Tuesday'), PULL, Array(3).fill([0, 8, { bw: 1, added: 5 }])); log(dateOf(7, 'Tuesday'), PULL, Array(3).fill([0, 8, { bw: 1, added: 10 }]))
  const h = await getExerciseHistory(PID, getExerciseId(PULL))
  const line = (i: number) => formatCompletedSummary(h[i].sets.map(s => ({ set_number: s.setNumber, weight_kg: s.weightKg, reps_completed: s.repsCompleted, is_bodyweight: s.isBodyweight, added_load_kg: s.addedLoadKg })), PULL)
  check('a session at +10 reads "Bodyweight +10kg × 8, 8, 8"', line(0) === 'Bodyweight +10kg × 8, 8, 8', line(0))
  check('...and one at bodyweight "Bodyweight × 9, 9, 9"', line(2) === 'Bodyweight × 9, 9, 9', line(2))
  const { getSessionHistory, sessionLoadWords } = await import('../src/lib/exercise-history')
  const ses = db.table('workout_sessions'); ses.length = 0
  for (const w of [6, 5]) ses.push({ id: `px|${dateOf(w, 'Tuesday')}`, profile_id: PID, date: dateOf(w, 'Tuesday'), split_type: 'Pull', is_completed: true, duration_minutes: 40 })
  const listed = (await getSessionHistory(PID)).map(sessionLoadWords)
  check('Session history\'s own line: pull-ups at +5 are "bodyweight +5kg", at bodyweight "bodyweight", never "0kg"', listed.join() === 'bodyweight +5kg,bodyweight', listed)
  check('...and a session with a bar in it keeps its volume', sessionLoadWords({ totalVolumeKg: 1840, bodyweightOnly: false, topAddedKg: 5 }) === '1,840kg')
  ses.length = 0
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
    check('...and every line that says "same" is true, with the row never over the plan\'s own range', rest.every(x => x.note === '' || new RegExp(`Same ${first} kg of help as last time`).test(x.note)) && rest.filter(x => !m.find(w => w.week_number === x.w)!.is_deload).every(x => parseInt(x.reps) <= parseInt(rowIn(m, x.w, ASSIST)!.reps)), rest)
  }
  // The first session back after ten days or more takes nothing off.
  const wk = on.filter(x => x.b === blocks[1]).map(x => x.w), dayOfA = m.find(w => w.week_number === wk[0])!.days.find(d => d.exercises.some(e => e.name === ASSIST))!.day
  clear(); log(dateOf(wk[0], dayOfA), ASSIST, Array(3).fill([0, 14, { bw: 1 }]))
  const usedThen = rowIn(m, wk[0], ASSIST)!.suggested_assistance_kg!
  const soon = (await cardOf(m, p, dateOf(wk[1], dayOfA), ASSIST)).row.suggested_assistance_kg, late = await cardOf(m, p, dateOf(wk[2], dayOfA), ASSIST)
  check(`every rep at ${usedThen} kg of help: a week later ${soon}, but two weeks later the first session back keeps ${usedThen}`, soon! < usedThen && late.row.suggested_assistance_kg === usedThen && /Same \d+ kg of help as last time/.test(late.note?.note ?? ''), [soon, late.row.suggested_assistance_kg, late.note?.note])
}

{
  // PREGNANT IS TICKED IN WEEK 3 WITH NO DUE DATE: the help is read back up to the plan's first number, which is not last time's.
  const on = m.filter(w => rowIn(m, w.week_number, ASSIST)).map(w => w.week_number), at = (w: number) => dateOf(w, m.find(x => x.week_number === w)!.days.find(d => d.exercises.some(e => e.name === ASSIST))!.day)
  clear(); for (const w of on.slice(0, 2)) log(at(w), ASSIST, Array(3).fill([0, 14, { bw: 1 }]))
  const before = await cardOf(m, p, at(on[2]), ASSIST), c = await cardOf(m, { ...p, gender: 'female', health_conditions: ['pregnancy'], due_date: null } as unknown as UserProfile, at(on[2]), ASSIST)
  check('Pregnant ticked part way, no due date: no less help than last time, and no line says it is the same', c.row.suggested_assistance_kg! >= rowIn(m, on[1], ASSIST)!.suggested_assistance_kg! && c.row.suggested_assistance_kg! > before.row.suggested_assistance_kg! && c.note?.note === `${c.row.suggested_assistance_kg} kg of help today.`, [c.row.suggested_assistance_kg, c.note?.note])
}

console.log('\n6b. From 28 weeks pregnant, or with no due date, no help comes off (a hard stop)')
{
  const { holdLatePregnancyWeeks, latePregnancyHold } = await import('../src/lib/late-pregnancy-hold')
  const dueAt = (weeksNow: number) => addDays(SIM_START, (40 - weeksNow) * 7)
  const mum = (due_date: string | null) => ({ gender: 'female', height_cm: 166, weight_kg: 68, age: 31, training_experience: 'novice', health_conditions: ['pregnancy'], due_date } as unknown as Partial<UserProfile>)
  for (const [label, due, from] of [['20 weeks at the start', dueAt(20), 9], ['27 weeks at the start', dueAt(27), 2], ['no due date', null, 1]] as [string, string | null, number][]) {
    const { p: q, m: x } = await planFor(mum(due), ['Monday', 'Tuesday', 'Thursday', 'Friday'], 'a1')
    const help = x.flatMap(w => { const e = rowIn(x, w.week_number, ASSIST); return e?.suggested_assistance_kg != null ? [{ w: w.week_number, kg: e.suggested_assistance_kg, day: w.days.find(d => d.exercises.some(y => y.name === ASSIST))!.day, sets: e.sets }] : [] })
    const drops = help.filter((h, i) => i > 0 && h.w >= from && h.kg < help[i - 1].kg)
    check(`${label}: the plan prints ${help.map(h => h.kg).join(', ')}, none less from week ${from}`, help.length >= 10 && drops.length === 0, drops)
    // Every rep of it done, every week: the card takes nothing off either.
    clear(); const seen: number[] = []
    for (const h of help) { const date = dateOf(h.w, h.day), c = await cardOf(x, q, date, ASSIST); seen.push(c.row.suggested_assistance_kg!); log(date, ASSIST, Array(h.sets).fill([0, 16, { bw: 1 }]), { felt: 'right' }) }
    check(`...and she does every rep: the card says ${seen.join(', ')}`, seen.every((kg, i) => i === 0 || help[i].w < from || kg >= seen[i - 1]), seen)
    // A plan saved before this one, whose help comes off every week: the card holds it, and every edit's last pass does.
    const old = x.map(w => ({ ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => (e.name === ASSIST ? { ...e, suggested_assistance_kg: Math.max(0, 80 - 5 * (w.week_number - 1)), assistance_ready_to_graduate: false } : e)) })) })) as MesocycleWeek[]
    const late = help.filter(h => h.w >= Math.max(from, 2) && h.w <= 12)
    clear(); const first = late[0]; log(dateOf(first.w, first.day), ASSIST, Array(first.sets).fill([0, 16, { bw: 1 }]), { felt: 'easy' })
    const c = await cardOf(old, q, dateOf(late[1].w, late[1].day), ASSIST), was = rowIn(old, first.w, ASSIST)!.suggested_assistance_kg!
    check(`...an older plan that takes 5 kg off: ${was} kg stays ${c.row.suggested_assistance_kg}`, c.row.suggested_assistance_kg === was, [was, c.row.suggested_assistance_kg])
    setDevClockOverride(PID, SIM_START)
    const passed = holdLatePregnancyWeeks(old, q, latePregnancyHold(q, old, PC)), after = help.map(h => rowIn(passed, h.w, ASSIST)!.suggested_assistance_kg!)
    check('...and the pass every edit ends with keeps it in the printed weeks', after.every((kg, i) => i === 0 || help[i].w < from || kg >= after[i - 1]) && after[1] > 0, after)
  }
  const { m: man } = await planFor({ training_experience: 'novice' }, ['Monday', 'Tuesday', 'Thursday', 'Friday'], 'a1')
  const his = man.flatMap(w => rowIn(man, w.week_number, ASSIST)?.suggested_assistance_kg ?? [])
  check(`control: not pregnant, the help does come off (${his.join(', ')})`, his.at(-1)! < his[0], his)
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
  check(`${strong.name}, week ${strong.w}: the card says it is a first time, and never "from your last session"`, c.note?.firstTime === true && /First time on this lift|No sets logged for this exercise yet/.test(c.note.note) && loadSourceLabel('first_time', true) === 'start here' && loadSourceLabel('first_time') === 'start here', c.note)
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
