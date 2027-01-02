// ---------------------------------------------------------------------------
// THE WEIGHT GOES UP WHEN HE EARNED IT, AND NEVER FOR THE WRONG REASON (22 Dec 2026; docs/plans/weights-that-rise.md).
// Every check asks what he sees or gets: the reps in the box, the weight and the range on the next card, the line under it.
// The log is a fake database; the card is the app's own (todaysCardWeights, then liveRowExercise). A fixture chooses the
// plan's weeks and what he logged, never what the card should make of them.
//
//   npm run test:weights-that-rise
// ---------------------------------------------------------------------------
process.env.TZ = 'UTC'
import { setSupabaseClient } from '../src/lib/supabase'
import { FakeDb, installMemoryStorage } from './sim-users/fake-db'
import { getExerciseEntry, getExerciseId } from '../src/lib/exercise-db'
import { effectiveLoadingCeilingKg, categorize } from '../src/lib/load-prescription'
import { todaysCardWeights, liveRowExercise, nextSessionLines, cardGoalReps } from '../src/lib/todays-card-weights'
import { layoffStatus } from '../src/lib/layoff'
import { getLastWorkingSessionDate, getLastSessionSets, lastSessionReader } from '../src/lib/set-log-store'
import { blankWeightFor, blankWorkingRepsFor, carriedWeightFor } from '../src/lib/set-row'
import { setNudgeFor } from '../src/lib/set-nudge'
import { repsFirstTarget } from '../src/lib/reps-first'
import { tooEasyMove } from '../src/lib/progression-engine'
import { stuckLiftReads } from '../src/lib/progression-reads'
import { readFileSync } from 'node:fs'
import { tirednessBuilding } from '../src/lib/coach-patterns'
import { MAIN_LIFT_VARIATIONS, VARIATION_SHARE } from '../src/lib/main-lift-variation'
import { EFFORT_RPE, PROBE_RPE, type LiftEffort } from '../src/lib/lift-effort'
import { setDevClockOverride } from '../src/lib/dev-clock'
import type { Exercise, MesocycleWeek, UserProfile } from '../src/lib/types'

let ran = 0, failures = 0
const check = (label: string, ok: boolean, detail?: unknown) => { ran++; if (!ok) failures++; console.log(`  ${ok ? 'ok' : 'FAIL'}: ${label}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 420)}`}`) }

installMemoryStorage()
const db = new FakeDb(); setSupabaseClient(db.client() as never)
const START = '2026-10-05' // a Monday
const addDays = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const dateOf = (week: number, day: string) => addDays(START, (week - 1) * 7 + DAYS.indexOf(day))
const person = (o: Partial<UserProfile> = {}): UserProfile => ({ id: 'p', age: 32, gender: 'male', height_cm: 178, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy', equipment_access: 'full_gym',
  injuries: [], health_conditions: [], training_style: 'hybrid', training_experience: 'intermediate', session_duration_preference: '45-60', recovery_capacity: 'moderate', ...o } as unknown as UserProfile)

type Slot = { kg: number; reps: string; sets?: number }
/** A plan of eight weeks (week 1 the testing week, 4 and 8 deloads), one lift a day; `slot` says what each week prints. */
const plan = (lifts: { day: string; name: string; tier?: string; slot: (week: number) => Slot | null }[]): MesocycleWeek[] => Array.from({ length: 16 }, (_, i) => {
  const w = i + 1
  return { week_number: w, block_number: Math.ceil(w / 4), week_in_block: ((w - 1) % 4) + 1, is_deload: w % 4 === 0, isCalibrationWeek: w === 1, phase_label: 'Hypertrophy',
    days: DAYS.map(day => ({ day, title: day, exercises: lifts.filter(l => l.day === day).flatMap(l => { const s = l.slot(w); return s ? [{ id: getExerciseId(l.name), name: l.name, sets: s.sets ?? 3, reps: s.reps, rest: '90s',
      tier: l.tier ?? 'tier_3_accessory', intensity: 'RPE 8', suggested_load_kg: s.kg, suggested_load: `${s.kg}kg`, per_set_load: Array.from({ length: s.sets ?? 3 }, (_, k) => ({ set_number: k + 1, load_kg: s.kg, display: `${s.kg}kg` })) } as unknown as Exercise] : [] }) })) } as unknown as MesocycleWeek
})
let minute = 0
const log = (date: string, name: string, sets: [number, number][], effort?: LiftEffort | null, rpes?: (number | null)[]) => {
  const sid = `s|${date}`
  if (!db.table('workout_sessions').some((r: { id?: unknown }) => r.id === sid)) db.table('workout_sessions').push({ id: sid, profile_id: 'p', date })
  sets.forEach(([kg, reps], i) => db.table('exercise_set_logs').push({ session_id: sid, user_id: 'p', exercise_id: getExerciseId(name), exercise_name: name, set_number: i + 1, weight_kg: kg, reps_completed: reps,
    rpe: rpes ? rpes[i] : i === sets.length - 1 && effort ? EFFORT_RPE[effort] : null, is_bodyweight: false, is_warmup: false, drop_index: 0, unit: 'reps', added_load_kg: null, completed_at: `${date}T18:${String(minute++ % 60).padStart(2, '0')}:00Z` }))
}
const fresh = () => { db.reset(); localStorage.clear() }
const same = (kg: number, reps: number, n = 3): [number, number][] => Array.from({ length: n }, () => [kg, reps])
/** The row he sees for a lift on a date: the weight, the range, the line. */
async function card(m: MesocycleWeek[], week: number, day: string, name: string, profile = person()) {
  const date = dateOf(week, day)
  setDevClockOverride('p', date)
  const wk = m.find(w => w.week_number === week)!, workout = wk.days.find(d => d.day === day)!
  const layoff = layoffStatus(await getLastWorkingSessionDate('p', date), date)
  const input = { profileId: 'p', today: date, liveWeek: week, workout, liveWeekPlan: wk.days, mesocycle: m, planCreatedAt: `${START}T08:00:00`, currentWeek: wk, profile, layoff }
  const w = await todaysCardWeights(input)
  const row = liveRowExercise(workout.exercises.find(e => e.name === name)!, { progressedLoads: w.loads, progressedAddedLoads: w.added, layoff, profile, notes: w.notes }).rowEx
  return { kg: row.suggested_load_kg!, reps: row.reps, note: w.notes[name]?.note ?? '', find: !!w.notes[name]?.findWeight, input }
}
const named = (note: string) => Number(/(\d+) on every set, then up/.exec(note)?.[1] ?? NaN)

console.log('\n[1] What the empty reps box holds')
{
  const box = (o: { set?: number; range: string; last?: number; logged?: [number, number][]; typed?: number; nudged?: boolean; plan?: number }) => {
    const logged = (o.logged ?? []).map(([kg, reps], i) => ({ set_number: i + 1, weight_kg: kg, reps_completed: reps, is_bodyweight: false }))
    const set = o.set ?? 1
    return blankWorkingRepsFor({ setNumber: set, blank: blankWeightFor({ carry: carriedWeightFor(set, logged), planKg: o.plan ?? 14, lastTimeKg: o.last != null ? 14 : null, fallback: '' }), nudged: !!o.nudged, typedKg: o.typed ?? null, loggedWorkingSets: logged, lastTimeReps: o.last ?? null, prescribedReps: o.range })
  }
  check('1a. 15-17 today, last time 14 kg x 15: the first set offers 17, today\'s top (the audit\'s lateral lunge)', box({ range: '15-17', last: 15 }) === '17', box({ range: '15-17', last: 15 }))
  check('1b. 12-14 today, last time x 10: 14, never the 10 under the range', box({ range: '12-14', last: 10 }) === '14')
  check('1c. a later set copies the set just done', box({ set: 2, range: '12-14', logged: [[14, 13]] }) === '13')
  check('1d. ...never under the bottom of today\'s range', box({ set: 2, range: '12-14', logged: [[14, 10]] }) === '12')
  check('1e. ...never past the top', box({ set: 2, range: '12-14', logged: [[14, 18]] }) === '14')
  check('1f. the same weight filled in by the testing week copies too, held to the range', box({ set: 2, range: '8-10', logged: [[14, 9]], typed: 14 }) === '9' && box({ set: 2, range: '8-10', logged: [[14, 5]], typed: 14 }) === '8')
  check('1g. a hold keeps last time\'s seconds (no rep range to aim at)', box({ range: '30-45s', last: 40 }) === '40')
  // AN UNTYPED TICK NEVER CUTS A WEIGHT: whatever he did last time, tick set 1 as offered and set 2 as offered.
  const cut: string[] = []
  let asked = 0
  for (const range of ['6-8', '8-10', '10-15', '13-15', '15-17']) for (let last = 1; last <= 20; last++) for (const kg of [6, 14, 22, 60]) {
    const one = Number(box({ range, last, plan: 14 }))
    const entry = getExerciseEntry(kg > 30 ? 'Barbell Bench Press' : 'Incline Dumbbell Press')
    const logged = [{ set_number: 1, weight_kg: kg, reps_completed: one, is_bodyweight: false }]
    const n = setNudgeFor({ setNumber: 2, loggedWorkingSets: logged, prescribedReps: range, entry, profile: person(), enabled: true })
    asked++
    if (n) cut.push(`${range} last ${last} at ${kg}: ${n.direction} ${n.kg}`)
  }
  check(`1h. a tap on what the box holds never moves the next set (${asked} cases)`, asked === 400 && cut.length === 0, cut.slice(0, 4))
}

const RAISE = 'Cable Lateral Raises'
// The printed plan climbs the reps each week and drops the weight for the deload, as generation does.
const raises = (kg: number, open = [10, 13]) => plan([{ day: 'Tuesday', name: RAISE, slot: w => {
  const block = Math.ceil(w / 4) - 1, wk = (w - 1) % 4, lo = open[block % open.length]
  return w % 4 === 0 ? { kg: Math.max(2.5, kg - 2.5), reps: `${lo}-${lo + 5}`, sets: 2 } : { kg, reps: `${lo + 2 * Math.max(0, wk - (block === 0 ? 1 : 0))}-${lo + 5 + 2 * Math.max(0, wk - (block === 0 ? 1 : 0))}` }
} }])

console.log('\n[2] "N on every set, then up" names a number that stays, and is kept')
{
  const m = raises(10)
  check('2a. the plan under test does climb its reps (the fixture binds)', m[1].days[1].exercises[0].reps === '10-15' && m[2].days[1].exercises[0].reps === '12-17' && m[5].days[1].exercises[0].reps === '15-20')
  const N = repsFirstTarget(10, 2.5, [10, 15])
  fresh(); log(dateOf(2, 'Tuesday'), RAISE, same(10, 13))
  const w3 = await card(m, 3, 'Tuesday', RAISE)
  check(`2b. week 3: the same weight, and one number (${N})`, w3.kg === 10 && named(w3.note) === N, w3)
  check('2c. ...the row starts at the block\'s own bottom, not the plan\'s climbed 12', w3.reps.startsWith('10-'), w3.reps)
  log(dateOf(3, 'Tuesday'), RAISE, same(10, 14)); log(dateOf(4, 'Tuesday'), RAISE, same(7.5, 15, 2))
  const w5 = await card(m, 5, 'Tuesday', RAISE)
  check('2d. over the deload, into a block that asks for more reps: the same weight, the same number, the same bottom to the row', w5.kg === 10 && named(w5.note) === N && w5.reps.startsWith('10-'), w5)
  log(dateOf(5, 'Tuesday'), RAISE, same(10, 11))
  const w6 = await card(m, 6, 'Tuesday', RAISE)
  check('2e. ...and the week after', w6.kg === 10 && named(w6.note) === N && w6.reps.startsWith('10-'), w6)
  check('2f. a set inside the range it opened at is never "short", though the plan\'s week printed 13 and up', !/short/i.test(w6.note), w6.note)
  log(dateOf(6, 'Tuesday'), RAISE, same(10, N))
  const w7 = await card(m, 7, 'Tuesday', RAISE)
  check('2g. reached on every set: one real step, 12.5 kg', w7.kg === 12.5, w7)
  check('2h. ...with the reps back at a bottom he can do, not the plan\'s climbed 17', Number(w7.reps.split('-')[0]) <= 13, w7.reps)
  fresh(); log(dateOf(2, 'Tuesday'), RAISE, same(10, 14)); log(dateOf(3, 'Tuesday'), RAISE, [[10, N], [10, N - 1], [10, N]])
  log(dateOf(4, 'Tuesday'), RAISE, same(7.5, 15, 2))
  check('2i. a set before the last short of the number: the weight waits', (await card(m, 5, 'Tuesday', RAISE)).kg === 10)
  fresh(); log(dateOf(2, 'Tuesday'), RAISE, same(10, 15)); log(dateOf(3, 'Tuesday'), RAISE, same(10, N)); log(dateOf(4, 'Tuesday'), RAISE, same(7.5, 15, 2))
  const after = await card(m, 5, 'Tuesday', RAISE)
  check('2j. reached in the last week before a deload: the step is there after it', after.kg === 12.5 && /deload/i.test(after.note), after)
  fresh(); log(dateOf(5, 'Tuesday'), RAISE, same(10, 20))
  const missed = await card(m, 7, 'Tuesday', RAISE)
  check('2k. ...and after a missed week (14 days since the lift)', missed.kg === 12.5, missed)
  const long = plan([{ day: 'Tuesday', name: RAISE, slot: w => ({ kg: 10, reps: w % 4 === 0 ? '10-15' : '10-15' }) }])
  fresh(); log(dateOf(3, 'Tuesday'), RAISE, same(10, N))
  const back = await card(long, 6, 'Tuesday', RAISE)
  check('2l. three weeks away: not a step (the easing after a break stands)', back.kg <= 10, back)
  fresh(); log(addDays(dateOf(5, 'Tuesday'), -2), RAISE, same(10, N))
  const hold = await card(long, 7, 'Tuesday', RAISE)
  check('2m. 16 days away: the weight repeats, and the line says the step comes next', hold.kg === 10 && /step you earned comes next session/.test(hold.note), hold)
  log(dateOf(7, 'Tuesday'), RAISE, same(10, 12))
  const next = await card(plan([{ day: 'Tuesday', name: RAISE, slot: () => ({ kg: 10, reps: '10-15' }) }]).map(w => ({ ...w, is_deload: false })), 8, 'Tuesday', RAISE)
  check('2n. ...and it does', next.kg === 12.5, next)
  fresh(); log(dateOf(2, 'Tuesday'), RAISE, same(5, 12))
  const light = await card(raises(5), 3, 'Tuesday', RAISE)
  check('2o. a 5 kg raise, where the pin is half the weight: 20, the most ever asked, said from the start', light.kg === 5 && named(light.note) === 20, light)
  // A step earned at low reps, into a block that opens at 13: the first session is held to the range he came from.
  const low = raises(15, [8, 13]), L = repsFirstTarget(15, 2.5, [8, 13])
  fresh(); log(dateOf(3, 'Tuesday'), RAISE, same(15, L)); log(dateOf(4, 'Tuesday'), RAISE, same(10, 10, 2))
  const crossed = await card(low, 5, 'Tuesday', RAISE)
  check(`2q. ${L} reps earn the step over a deload into a 13-18 block: 17.5 kg from the reps he can do there, not 13`, crossed.kg === 17.5 && Number(crossed.reps.split('-')[0]) < 10, crossed)
  log(dateOf(5, 'Tuesday'), RAISE, same(17.5, Number(crossed.reps.split('-')[0])))
  const settled = await card(low, 6, 'Tuesday', RAISE)
  check('2r. ...and doing them is not falling short', settled.kg === 17.5 && !/short/i.test(settled.note), settled)
  const rises = raises(10).map(w => (w.week_number < 7 ? w : { ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => ({ ...e, suggested_load_kg: 12.5 })) })) }))
  fresh(); log(dateOf(5, 'Tuesday'), RAISE, same(10, 14)); log(dateOf(6, 'Tuesday'), RAISE, same(10, 15))
  const early = await card(rises, 7, 'Tuesday', RAISE)
  check('2s. the plan printing 12.5 does not move it before the number is reached', early.kg === 10 && Number.isFinite(named(early.note)), early)
  // AN ORDINARY LOAD, THE SAME WAY: the plan climbs 8-10, 10-12, 12-14 under a 60 kg row; the card keeps 8-10.
  const ROW = 'Neutral-Grip Seated Cable Row'
  const climbs = plan([{ day: 'Tuesday', name: ROW, slot: w => ({ kg: 60, reps: ['8-10', '10-12', '12-14', '8-10'][(w - 1) % 4] }) }])
  fresh(); log(dateOf(5, 'Tuesday'), ROW, same(60, 9)); log(dateOf(6, 'Tuesday'), ROW, same(60, 9))
  const ord = await card(climbs, 7, 'Tuesday', ROW)
  check('2t. an ordinary load: 9s two weeks running are not short of a climbed 12, and the number is still 10', ord.kg === 60 && !/short/i.test(ord.note) && /10 on every set moves the weight up/.test(ord.note) && ord.reps === '8-10', ord)
  log(dateOf(7, 'Tuesday'), ROW, same(60, 10))
  check('2u. ...and 10 on every set moves it', (await card(climbs.map(w => ({ ...w, is_deload: false })), 8, 'Tuesday', ROW)).kg > 60)
  fresh(); log(dateOf(2, 'Tuesday'), RAISE, same(10, N), 'hard')
  check('2p. Too hard holds, whatever the reps', (await card(m, 3, 'Tuesday', RAISE)).kg === 10)
}

console.log('\n[2b] A number once named at a weight never rises there (E9)')
{
  const N = repsFirstTarget(10, 2.5, [10, 15]), HIGH = repsFirstTarget(10, 2.5, [15, 20])
  const m = plan([{ day: 'Tuesday', name: RAISE, slot: w => ({ kg: 10, reps: w <= 8 ? '10-15' : '15-20' }) }]).map(w => ({ ...w, is_deload: false }))
  fresh(); log(dateOf(6, 'Tuesday'), RAISE, same(10, N)); log(dateOf(7, 'Tuesday'), RAISE, same(12.5, 8), 'hard'); log(dateOf(8, 'Tuesday'), RAISE, same(12.5, 6), 'hard'); log(dateOf(9, 'Tuesday'), RAISE, same(10, 14))
  const back = await card(m, 10, 'Tuesday', RAISE)
  check(`2v. ${N} at 10 kg, two tries at 12.5, back at 10 in a block that opens higher: still ${N}, never ${HIGH}`, HIGH > N && back.kg === 10 && named(back.note) === N, back)
  // The same lift on two days, opened at different reps: one weight, one number.
  const two = plan([{ day: 'Tuesday', name: RAISE, slot: () => ({ kg: 10, reps: '8-10' }) }, { day: 'Friday', name: RAISE, slot: () => ({ kg: 10, reps: '12-15' }) }]).map(w => ({ ...w, is_deload: false }))
  fresh(); log(dateOf(5, 'Tuesday'), RAISE, same(10, 9)); log(dateOf(5, 'Friday'), RAISE, same(10, 12)); log(dateOf(6, 'Tuesday'), RAISE, same(10, 10)); log(dateOf(6, 'Friday'), RAISE, same(10, 12))
  const tue = named((await card(two, 7, 'Tuesday', RAISE)).note), fri = named((await card(two, 7, 'Friday', RAISE)).note)
  check(`2w. the same 10 kg on Tuesday and on Friday: one number (${tue})`, tue === fri && tue === repsFirstTarget(10, 2.5, [8, 10]), { tue, fri, said: (await card(two, 7, 'Friday', RAISE)).note, reps: (await card(two, 7, 'Friday', RAISE)).reps })
}

{
  // Three days a week for fourteen weeks: the number named in the first block is still the number.
  const D3 = ['Tuesday', 'Friday', 'Sunday'], N = repsFirstTarget(10, 2.5, [10, 15])
  const long = plan(D3.map(day => ({ day, name: RAISE, slot: (w: number) => ({ kg: 10, reps: w <= 4 ? '10-15' : '13-18' }) }))).map(w => ({ ...w, is_deload: false }))
  fresh(); let sessions = 0
  for (let w = 2; w <= 15; w++) for (const day of D3) { log(dateOf(w, day), RAISE, same(10, 14)); sessions++ }
  const c = await card(long, 16, 'Tuesday', RAISE)
  check(`2w2. ${sessions} sessions at 10 kg, the first block's number ${N}: still ${N}`, sessions > 40 && named(c.note) === N, c)
}

console.log('\n[2c] A belt, and a lift at bodyweight, keep their promise too (E8)')
{
  const DIPS = 'Chest Dips', UPS = 'Pull-Ups'
  const strong = person({ training_experience: 'advanced', weight_kg: 90 })
  const bw = (name: string, added: number | null) => plan([{ day: 'Tuesday', name, slot: w => ({ kg: 0, reps: ['6-8', '6-8', '7-9', '8-10'][(w - 1) % 4], sets: 3 }) }]).map(w => ({ ...w, is_deload: false, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => ({ ...e, suggested_load_kg: undefined, suggested_load: undefined, per_set_load: undefined, ...(added ? { suggested_added_load_kg: added } : {}) })) })) })) as unknown as MesocycleWeek[]
  const logBw = (date: string, name: string, reps: number, added: number | null) => { log(date, name, same(0, reps)); for (const r of db.table('exercise_set_logs') as { completed_at: string; is_bodyweight: boolean; added_load_kg: number | null }[]) if (r.completed_at.startsWith(date)) { r.is_bodyweight = true; r.added_load_kg = added } }
  const said = (note: string) => Number(/every set at (\d+)(?: with it)? moves you on/i.exec(note)?.[1] ?? NaN)
  const belts = bw(DIPS, 12.5)
  fresh(); logBw(dateOf(5, 'Tuesday'), DIPS, 7, 12.5)
  const w6 = await card(belts, 6, 'Tuesday', DIPS, strong), n = said(w6.note)
  check('2x. +12.5 kg dips: the line names a number, and it is on the row', n === 8 && w6.reps === '6-8', w6)
  logBw(dateOf(6, 'Tuesday'), DIPS, 7, 12.5)
  const w7 = await card(belts, 7, 'Tuesday', DIPS, strong)
  check('2y. ...a week later, under a plan that climbed to 7-9: the same number, the same row', said(w7.note) === n && w7.reps === '6-8', w7)
  logBw(dateOf(7, 'Tuesday'), DIPS, n, 12.5)
  const w8 = await card(belts, 8, 'Tuesday', DIPS, strong)
  check(`2z. ...${n} on every set moves him on: +15 kg offered`, /try \+15 kg/.test(w8.note), w8)
  const ups = bw(UPS, null)
  fresh(); logBw(dateOf(6, 'Tuesday'), UPS, 7, null)
  const u7 = await card(ups, 7, 'Tuesday', UPS, strong), k = said(u7.note)
  logBw(dateOf(7, 'Tuesday'), UPS, k, null)
  const u8 = await card(ups, 8, 'Tuesday', UPS, strong)
  check(`2za. pull-ups with no belt: "Every set at ${k} moves you on", and it does`, k === 8 && /last time: try \+2\.5 kg/.test(u8.note), { u7, u8 })
  fresh(); logBw(dateOf(6, 'Tuesday'), UPS, 6, null); for (const r of db.table('exercise_set_logs') as { rpe: number | null; set_number: number }[]) if (r.set_number === 3) r.rpe = EFFORT_RPE.hard
  const hard = await card(ups, 7, 'Tuesday', UPS, strong)
  check('2zb. Too hard at six: the same again, and no step', hard.reps === '6-8' && /no step up/.test(hard.note), hard)
}

console.log('\n[3] "Too easy" never gives less than any other answer')
{
  const worse: string[] = []
  let asked = 0
  const LIFTS: [string, number[], [number, number]][] = [['Deadlifts', [27.5, 40, 60], [8, 10]], ['Barbell Bench Press', [20, 30, 60], [8, 10]], ['Lateral Raises', [4, 8, 12], [10, 15]], ['Incline Dumbbell Press', [6, 14, 26], [8, 12]], [RAISE, [5, 10, 20], [10, 15]]]
  const WHO: Partial<UserProfile>[] = [{ training_experience: 'beginner' }, { training_experience: 'novice' }, {}, { injuries: ['shoulder_impingement'] as never }, { training_experience: undefined as never }]
  for (const who of WHO) for (const [name, kgs, [lo, hi]] of LIFTS) for (const kg of kgs) for (const reps of [lo, hi, hi + 2, hi + 4, 25]) {
    const m = plan([{ day: 'Tuesday', name, slot: w => ({ kg, reps: `${lo + ((w - 1) % 4)}-${hi + ((w - 1) % 4)}` }) }])
    const got: Record<string, number> = {}
    for (const effort of ['easy', 'right', null] as const) {
      fresh(); log(dateOf(2, 'Tuesday'), name, same(kg, reps), effort); log(dateOf(3, 'Tuesday'), name, same(kg, reps), effort)
      got[String(effort)] = (await card(m.map(w => ({ ...w, is_deload: false })), 4, 'Tuesday', name, person(who))).kg
    }
    asked++
    if (got.easy < got.right || got.easy < got.null) worse.push(`${JSON.stringify(who)} ${name} ${kg}x${reps}: ${JSON.stringify(got)}`)
  }
  check(`3a. ${asked} cases over five lifters, five lifts, three weights and five rep counts`, asked === 375 && worse.length === 0, worse.slice(0, 3))
  const dl = plan([{ day: 'Monday', name: 'Deadlifts', tier: 'tier_1_primary', slot: () => ({ kg: 27.5, reps: '8-10' }) }])
  fresh(); log(dateOf(2, 'Monday'), 'Deadlifts', same(27.5, 14), 'easy')
  const beg = await card(dl, 3, 'Monday', 'Deadlifts', person({ training_experience: 'beginner' }))
  fresh(); log(dateOf(2, 'Monday'), 'Deadlifts', same(27.5, 10))
  check('3b0. 27.5 kg at the top of its range is an ordinary step for a main lift, as the plan prints it: 30', (await card(dl, 3, 'Monday', 'Deadlifts', person({ training_experience: 'beginner' }))).kg === 30)
  check('3b. a beginner\'s 27.5 kg deadlift, 14s and Too easy: 30 kg (it had stayed at 27.5 for good)', beg.kg === 30, beg)
}

{
  // THE LINE UNDER THE ANSWER AND THE COACH SAY THE SAME THING AS THE CARD.
  const BEGINNER = { experience: 'beginner', flaggedJoints: [] } as const
  check('3c. where a step would not leave eight reps, Too easy says reps first; where it would, one step', tooEasyMove(10, RAISE, BEGINNER, { reps: [10, 10, 10], target: 18 }) === 'reps_first' && tooEasyMove(10, RAISE, BEGINNER, { reps: [18, 18, 18], target: 18 }) === 'step')
  const row = readFileSync('src/components/exercise/ExerciseRow.tsx', 'utf8'), grid = readFileSync('src/components/exercise/SetGrid.tsx', 'utf8')
  check('3d. the card hands its number to the row that asks (source)', /repsPromise=\{progressionNote\?\.promise\}/.test(row) && /target: repsPromise, low: /.test(grid))
  const m = raises(10)
  fresh(); for (const w of [5, 6]) log(dateOf(w, 'Tuesday'), RAISE, same(10, 14)); log(dateOf(7, 'Tuesday'), RAISE, same(10, 14))
  const onCard = named((await card(m.map(w => ({ ...w, is_deload: false })), 8, 'Tuesday', RAISE)).note)
  const sets = [5, 6, 7].flatMap(w => [1, 2, 3].map(n => ({ date: dateOf(w, 'Tuesday'), exercise_name: RAISE, set_number: n, weight_kg: 10, reps_completed: 14, unit: 'reps' })))
  const lift = m[4].days[1].exercises[0]
  const reads = stuckLiftReads({ sets, prescribed: (_n, date) => { const w = [5, 6, 7].find(x => dateOf(x, 'Tuesday') === date); const e = w ? m[w - 1].days[1].exercises[0] : lift; const [lo, hi] = e.reps.split('-').map(Number); return { weightKg: 10, repsMin: lo, repsMax: hi } }, weekKind: 'loading', mainLift: () => false, today: dateOf(8, 'Tuesday'), lifter: null })
  check('3e. a stuck raise: the number the coach names is the number on the card', reads.length === 1 && Number.isFinite(onCard) && reads[0].repsTop === onCard, { coach: reads[0]?.repsTop, onCard })
}

{
  // THE COACH IS GIVEN THE CARD'S NUMBER (E9), today's lift and one that comes up later in the week.
  const PULL = 'Neutral-Grip Seated Cable Row'
  const m = plan([{ day: 'Tuesday', name: RAISE, slot: w => ({ kg: 10, reps: w <= 4 ? '10-15' : `${12 + ((w - 1) % 4)}-${17 + ((w - 1) % 4)}` }) }, { day: 'Friday', name: PULL, slot: w => ({ kg: 60, reps: `${8 + ((w - 1) % 4)}-${10 + ((w - 1) % 4)}` }) }]).map(w => ({ ...w, is_deload: false }))
  fresh(); for (const w of [4, 5, 6]) { log(dateOf(w, 'Tuesday'), RAISE, same(10, 14)); log(dateOf(w, 'Friday'), PULL, same(60, 9)) }
  const fri = await card(m, 7, 'Friday', PULL), tue = await card(m, 7, 'Tuesday', RAISE)
  const goals = await cardGoalReps(tue.input, [RAISE, PULL, 'Barbell Squats'])
  const onFriday = Number(/(\d+) on every set moves the weight up/.exec(fri.note)?.[1])
  check('3f. the numbers read for the coach are the ones on the two cards', goals.get(RAISE) === named(tue.note) && goals.get(PULL) === onFriday && onFriday > 0 && !goals.has('Barbell Squats'), { goals: [...goals], tue: tue.note, fri: fri.note })
  const sets = [4, 5, 6].flatMap(w => [1, 2, 3].map(n => ({ date: dateOf(w, 'Tuesday'), exercise_name: RAISE, set_number: n, weight_kg: 10, reps_completed: 14, unit: 'reps' })))
  const reads = stuckLiftReads({ sets, prescribed: () => ({ weightKg: 10, repsMin: 14, repsMax: 19 }), weekKind: 'loading', mainLift: () => false, today: dateOf(7, 'Tuesday'), lifter: null, cardGoal: n => goals.get(n) })
  check('3g. ...and the coach says that one', reads.length === 1 && reads[0].repsTop === goals.get(RAISE), reads[0]?.repsTop)
  const panel = readFileSync('src/components/exercise/TodayPanel.tsx', 'utf8')
  check('3h. a lift held at a narrower row is not nudged up mid-session (source)', /noHeavierToday: [^\n]*progressionNotes\[ex\.name\]\?\.holding/.test(panel))
}

console.log('\n[4] The weight he proved, never a heavy try')
{
  const BENCH = 'Barbell Bench Press'
  const m = plan([{ day: 'Monday', name: BENCH, tier: 'tier_1_primary', slot: () => ({ kg: 60, reps: '6-8', sets: 4 }) }])
  fresh(); log(dateOf(5, 'Monday'), BENCH, [...same(60, 7, 4), [80, 1]])
  const single = await card(m, 6, 'Monday', BENCH)
  check('4a. 60 x 7 four times, then a single at 80: next week 60, not 80', single.kg === 60, single)
  fresh(); log(dateOf(5, 'Monday'), BENCH, [[60, 8], [60, 8], [60, 8], [70, 3]])
  const last = await card(m, 6, 'Monday', BENCH)
  check('4b. the last planned set taken up to 70 x 3: 60, and he is not told he fell short', last.kg === 60 && !/short/i.test(last.note) && /70kg stopped at 3/.test(last.note), last)
  fresh(); log(dateOf(5, 'Monday'), BENCH, [...same(60, 8, 4), [40, 15]])
  check('4c. a lighter set added at the end takes nothing back: 62.5', (await card(m, 6, 'Monday', BENCH)).kg === 62.5)
  fresh(); log(dateOf(5, 'Monday'), BENCH, [[65, 4], [60, 8], [60, 8], [60, 7]])
  check('4d. 65 was too much and 60 was right: 60', (await card(m, 6, 'Monday', BENCH)).kg === 60)
  fresh(); log(dateOf(5, 'Monday'), BENCH, same(60, 5, 4))
  check('4e. the first session at the plan\'s own weight, short on every set: one step down at once (3 Jan 2027)', (await card(m, 6, 'Monday', BENCH)).kg === 57.5)
  log(dateOf(4, 'Monday'), BENCH, same(60, 8, 4))
  check('4e2. ...and a weight he has done before is held for one more go', (await card(m, 6, 'Monday', BENCH)).kg === 60)
  fresh(); log(dateOf(5, 'Monday'), BENCH, [[60, 8], [60, 7], [60, 7], [60, 6]])
  const said = await card(m, 6, 'Monday', BENCH)
  check('4f. the line says what he did and today\'s target, never a rep count he did not reach', /Last time: 8, 7, 7, 6 reps\. 8 on every set moves the weight up/.test(said.note) && !/every set got|next time/.test(said.note), said.note)
}

console.log('\n[5] A few easy sets of his own never take back a step')
{
  const PULL = 'Close-Grip Lat Pulldown'
  const m = plan([{ day: 'Tuesday', name: PULL, slot: () => ({ kg: 60, reps: '8-10' }) }])
  const top = () => { fresh(); log(dateOf(5, 'Tuesday'), PULL, same(60, 8)); log(dateOf(6, 'Tuesday'), PULL, same(60, 10)) }
  top(); const earned = (await card(m, 7, 'Tuesday', PULL)).kg
  check('5a. the step is earned on the plan\'s day (the fixture binds)', earned > 60, earned)
  top(); log(dateOf(6, 'Saturday'), PULL, same(60, 10, 2))
  const two = await card(m, 7, 'Tuesday', PULL)
  check('5b. two easy sets on Saturday: the step stands, and nothing says he stopped early', two.kg === earned && !/stopped after/.test(two.note), two)
  top(); log(dateOf(6, 'Saturday'), PULL, same(60, 8))
  check('5c. three easy sets on Saturday: the step stands', (await card(m, 7, 'Tuesday', PULL)).kg === earned)
  top(); log(dateOf(6, 'Saturday'), PULL, same(60, 6))
  check('5d. a failed session at the plan\'s weight still counts: no step', (await card(m, 7, 'Tuesday', PULL)).kg === 60)
  top(); log(dateOf(6, 'Saturday'), PULL, same(70, 8))
  check('5e. heavier for reps in the range is evidence: at least that weight', (await card(m, 7, 'Tuesday', PULL)).kg >= 70)
  // LESS THAN A WHOLE SESSION NEVER SPEAKS (the re-check, 22 Dec 2026): one heavy set read as Tuesday's three "stopped after 1".
  for (const [label, sets, effort] of [['one set of 8 at 65', same(65, 8, 1), null], ['two sets of 10 at 62.5', same(62.5, 10, 2), null], ['...Too hard', same(62.5, 10, 2), 'hard'], ['two sets of 6 at 60', same(60, 6, 2), null], ['one rep at 60', same(60, 1, 1), 'hard']] as [string, [number, number][], LiftEffort | null][]) {
    top(); log(dateOf(6, 'Saturday'), PULL, sets, effort)
    const c = await card(m, 7, 'Tuesday', PULL)
    check(`5g. his own Saturday, ${label}: Tuesday's card is as if he had not`, c.kg === earned && !/stopped after|short of|Hard/.test(c.note), c)
  }
  top(); log(dateOf(6, 'Saturday'), PULL, same(100, 2))
  check('5f. three heavy doubles are not next week\'s weight', (await card(m, 7, 'Tuesday', PULL)).kg === earned)
}

console.log('\n[6] The same lift on two days at two rep ranges')
{
  const PULL = 'Close-Grip Lat Pulldown'
  const m = plan([{ day: 'Tuesday', name: PULL, slot: () => ({ kg: 60, reps: '8-10' }) }, { day: 'Friday', name: PULL, slot: w => (w >= 6 ? { kg: 50, reps: '11-13' } : null) }])
  fresh(); log(dateOf(5, 'Tuesday'), PULL, same(60, 9)); log(dateOf(6, 'Tuesday'), PULL, same(60, 9))
  const fri = await card(m, 6, 'Friday', PULL)
  check('6a. the first Friday at 11-13 is priced from Tuesday\'s set in today\'s reps, not a step past it', fri.kg < 60 && fri.kg >= 50, fri)
  log(dateOf(6, 'Friday'), PULL, same(50, 12))
  const tue = await card(m, 7, 'Tuesday', PULL)
  check('6b. next Tuesday reads last Tuesday: 60, not Friday\'s 50', tue.kg === 60, tue)
  log(dateOf(7, 'Tuesday'), PULL, same(60, 9))
  const fri2 = await card(m, 7, 'Friday', PULL)
  check('6c. ...and Friday reads last Friday: 50', fri2.kg === 50, fri2)
}

console.log('\n[7] A main lift handed to its close variation')
{
  const m = plan([{ day: 'Monday', name: 'Trap Bar Deadlift', tier: 'tier_1_primary', slot: w => (w <= 8 ? { kg: 90, reps: '8-10' } : null) }, { day: 'Monday', name: 'Deadlifts', tier: 'tier_1_primary', slot: w => (w > 8 ? { kg: 90, reps: '8-10' } : null) }])
  const done = (kg: number, reps: number, effort: LiftEffort | null) => { fresh(); for (const w of [6, 7]) log(dateOf(w, 'Monday'), 'Trap Bar Deadlift', same(kg, reps), effort); log(dateOf(8, 'Monday'), 'Trap Bar Deadlift', same(65, 10, 2)) }
  done(110, 10, 'right')
  const open = await card(m, 9, 'Monday', 'Deadlifts')
  check('7a. 110 kg x 10 on the trap bar opens the deadlift near 100, not from nothing', open.kg >= 95 && open.kg < 110, open)
  check('7b. ...as a find-your-weight session that names where it came from', open.find && /trap bar deadlift/.test(open.note), open.note)
  const barred = await card(m, 9, 'Monday', 'Deadlifts', person({ training_experience: 'beginner' }))
  check('7c. a lifter barred from catching up never opens above the printed 90', barred.kg === 90, barred)
  done(60, 8, 'hard')
  const weak = await card(m, 9, 'Monday', 'Deadlifts')
  check('7d. his own set says less than the plan: less it is', weak.kg < 60, weak)
  const gap = plan([{ day: 'Monday', name: 'Trap Bar Deadlift', tier: 'tier_1_primary', slot: w => (w <= 4 ? { kg: 90, reps: '8-10' } : null) }, { day: 'Monday', name: 'Deadlifts', tier: 'tier_1_primary', slot: w => (w > 12 ? { kg: 90, reps: '8-10' } : null) }])
  fresh(); log(dateOf(3, 'Monday'), 'Trap Bar Deadlift', same(110, 10))
  const old = await card(gap, 13, 'Monday', 'Deadlifts')
  check('7e. a set from ten weeks ago prices nothing', !/trap bar/.test(old.note) && old.kg <= 90, old)
  const loaded = Object.keys(MAIN_LIFT_VARIATIONS).filter(n => !/-Ups/.test(n))
  check('7f. every scheduled variation of a loaded lift has a share, and none is generous', loaded.length === 5 && loaded.every(n => MAIN_LIFT_VARIATIONS[n].every(v => { const s = VARIATION_SHARE[n]?.[v]; return s > 0.7 && s <= 1.1 })))
}

console.log('\n[8] At the heaviest his kit has')
{
  const THRUST = 'Dumbbell Hip Thrust'
  const kit = person({ equipment_access: 'home_gym', max_dumbbell_kg: 24 } as never)
  const entry = getExerciseEntry(THRUST)!
  const cap = effectiveLoadingCeilingKg(entry, categorize(entry), kit)
  const m = plan([{ day: 'Monday', name: THRUST, slot: w => ({ kg: cap, reps: ['12-15', '10-12', '8-10', '6-8'][Math.ceil(w / 4) - 1] }) }])
  fresh(); for (const w of [2, 3]) log(dateOf(w, 'Monday'), THRUST, same(cap, 15)); log(dateOf(4, 'Monday'), THRUST, same(16, 12, 2))
  const b2 = await card(m, 5, 'Monday', THRUST, kit)
  check(`8a. ${cap} kg x 15, then a block printing 10-12: the same weight with a pause, fifteen at most`, b2.kg === cap && b2.reps === '12-15' && /still for 2 seconds/.test(b2.note) && !/then up/.test(b2.note), b2)
  log(dateOf(5, 'Monday'), THRUST, same(cap, 20)); log(dateOf(6, 'Monday'), THRUST, same(cap, 20))
  const top = await card(m, 7, 'Monday', THRUST, kit)
  check('8b. ...and never past 15', top.reps.endsWith('-15'), top)
  // BY ONE FROM WHAT HE REACHED, never by the plan's own weekly climb (E6): 12s had been answered with 17, 13s with 19.
  const climbing = plan([{ day: 'Monday', name: THRUST, slot: w => ({ kg: cap, reps: ['8-12', '10-14', '12-16', '8-12'][(w - 1) % 4] }) }])
  const after = async (did: number[], effort: LiftEffort | null, who = kit) => { fresh(); log(dateOf(6, 'Monday'), THRUST, did.map(r => [cap, r] as [number, number]), effort); return card(climbing, 7, 'Monday', THRUST, who) }
  for (const did of [[8, 8, 8], [12, 12, 12], [13, 12, 12], [15, 14, 14]]) {
    const low = Math.min(...did), good = await after(did, 'right'), hard = await after(did, 'hard')
const row = low >= 12 ? '12-15' : '8-12'
    check(`8c. ${did.join('/')} at ${cap} kg: ${row} next, the same weight, and no climb after Too hard`, good.kg === cap && good.reps === (low >= 12 ? '8-12' : row) && (low >= 12 ? /done a harder way: hold each rep still/ : /so the reps climb: up to/).test(good.note) && hard.kg === cap && hard.reps === row && !/climb/.test(hard.note), { good, hard })
  }
  // ...and the same after five weeks off the lift with a deload in between, with no step promised that his kit does not have.
  for (const top of [24, 40]) {
    const has = person({ equipment_access: 'home_gym', max_dumbbell_kg: top } as never), heavy = effectiveLoadingCeilingKg(entry, categorize(entry), has), light = heavy === 24 ? 16 : 28
    const gap = plan([{ day: 'Monday', name: THRUST, slot: w => (w <= 7 ? { kg: heavy, reps: '14-16' } : w === 8 ? { kg: light, reps: '14-16', sets: 2 } : w >= 13 ? { kg: heavy, reps: '12-14' } : null) }, { day: 'Monday', name: 'Lateral Raises', slot: () => ({ kg: 8, reps: '10-15' }) }])
    fresh(); for (let w = 2; w <= 12; w++) log(dateOf(w, 'Monday'), 'Lateral Raises', same(8, 12))
    log(dateOf(6, 'Monday'), THRUST, same(heavy, 18)); log(dateOf(7, 'Monday'), THRUST, same(heavy, 18), 'easy'); log(dateOf(8, 'Monday'), THRUST, same(light, 14, 2))
    const away = await card(gap, 13, 'Monday', THRUST, has)
    check(`8d. ${heavy} kg x 18, five weeks off it: the row asks for no more than 15, and no line says a step comes next`, away.kg === heavy && away.reps === '12-15' && !/step you earned/.test(away.note), away)
  }
}

console.log('\n[9] Coming down')
{
  const PRESS = 'Incline Dumbbell Press'
  const m = plan([{ day: 'Monday', name: PRESS, slot: () => ({ kg: 10, reps: '10-12' }) }])
  fresh(); log(dateOf(5, 'Monday'), PRESS, same(10, 9), 'hard'); log(dateOf(6, 'Monday'), PRESS, same(10, 9), 'hard')
  const held = await card(m, 7, 'Monday', PRESS)
  check('9a. a rep short twice at 10 kg, where a step down is a fifth of the weight: it stays', held.kg === 10, held)
  fresh(); log(dateOf(5, 'Monday'), PRESS, same(10, 5), 'hard'); log(dateOf(6, 'Monday'), PRESS, same(10, 5), 'hard')
  check('9b. half the reps twice: down to 8', (await card(m, 7, 'Monday', PRESS)).kg === 8)
  const b = plan([{ day: 'Monday', name: 'Barbell Bench Press', tier: 'tier_1_primary', slot: () => ({ kg: 60, reps: '6-8' }) }])
  fresh(); log(dateOf(5, 'Monday'), 'Barbell Bench Press', same(60, 10), 'hard'); log(dateOf(6, 'Monday'), 'Barbell Bench Press', same(60, 10), 'hard')
  const down = await card(b, 7, 'Monday', 'Barbell Bench Press')
  check('9c. Too hard twice with every rep done still comes down a step (his 11 Nov ruling), and does not say he lost reps', down.kg === 57.5 && !/get the reps back/.test(down.note), down)
  fresh(); log(dateOf(1, 'Monday'), 'Barbell Bench Press', same(60, 8), null, [PROBE_RPE.hard, PROBE_RPE.hard, PROBE_RPE.hard]); log(dateOf(2, 'Monday'), 'Barbell Bench Press', same(60, 7), 'hard')
  check('9d. Hard in the testing week and Hard in week 2 is one hard session: held, not cut', (await card(b, 3, 'Monday', 'Barbell Bench Press')).kg === 60)
  const probes = ['Deadlifts', 'Barbell Squats', 'Barbell Bench Press', RAISE].map(n => ({ date: '2026-10-05', exercise_name: n, weight_kg: 50, reps_completed: 8, rpe: PROBE_RPE.hard }))
  check('9e. four "Hard" answers to the testing week\'s "How was set 1?" are not four lifts marked Too hard', tirednessBuilding(probes as never, '2026-10-07') === null && tirednessBuilding(probes.map(p => ({ ...p, rpe: EFFORT_RPE.hard })) as never, '2026-10-07') === 4)
  const cable = getExerciseEntry(RAISE)!, sets = (kg: number, reps: number) => [{ set_number: 1, weight_kg: kg, reps_completed: reps, is_bodyweight: false }]
  const nudge = (kg: number, reps: number, range = '10-15') => setNudgeFor({ setNumber: 2, loggedWorkingSets: sets(kg, reps), prescribedReps: range, entry: cable, profile: person(), enabled: true })
  check('9f. 12 reps on a 14-17 at 5 kg does not halve the next set', nudge(5, 12, '14-17') === null, nudge(5, 12, '14-17'))
  check('9g. ...three reps does', nudge(5, 3, '14-17')?.kg === 2.5)
  check('9h. 20 on a 10-15 at 5 kg does not add half again (nobody who does 5 for 20 does 7.5 for ten); at 12.5 kg it adds the one pin', nudge(5, 20) === null && nudge(12.5, 20)?.kg === 15, [nudge(5, 20), nudge(12.5, 20)])
}

console.log('\n[9b] A weight he cannot lift comes down, in the session and at the next one (E1)')
{
  // Three or more reps short of the range, or half of it or fewer: always a real step down, however big a step it is.
  const stay: string[] = [], kept: string[] = []
  let asked = 0
  const CASES: [string, number[], [number, number][]][] = [['Incline Dumbbell Curls', [4, 6, 10, 14], [[8, 10], [10, 15], [5, 7]]], [RAISE, [5, 7.5, 15], [[8, 10], [10, 15], [12, 15]]], ['Barbell Bench Press', [30, 60], [[6, 8], [8, 10], [3, 5]]], ['Leg Extensions', [10, 40], [[10, 12]]]]
  for (const [name, kgs, ranges] of CASES) for (const kg of kgs) for (const [lo, hi] of ranges) for (let reps = 1; reps < lo; reps++) {
    const far = reps <= lo - 3 || reps <= lo / 2
    const m = plan([{ day: 'Tuesday', name, slot: () => ({ kg, reps: `${lo}-${hi}` }) }]).map(w => ({ ...w, is_deload: false }))
    fresh(); log(dateOf(5, 'Tuesday'), name, same(kg, hi - 1), 'right'); log(dateOf(6, 'Tuesday'), name, same(kg, reps), 'hard')
    const next = await card(m, 7, 'Tuesday', name)
    const n = setNudgeFor({ setNumber: 2, loggedWorkingSets: [{ set_number: 1, weight_kg: kg, reps_completed: reps, is_bodyweight: false }], prescribedReps: `${lo}-${hi}`, entry: getExerciseEntry(name), profile: person(), enabled: true })
    asked++
    if (far && !(next.kg < kg)) stay.push(`${name} ${kg} x ${reps} of ${lo}-${hi}: next session ${next.kg}`)
    if (far && !(n && n.kg < kg)) stay.push(`${name} ${kg} x ${reps} of ${lo}-${hi}: next set ${n?.kg}`)
    if (!far && next.kg !== kg) kept.push(`${name} ${kg} x ${reps} of ${lo}-${hi}: ${next.kg}`)
  }
  check(`9i. far short of the range: lighter on the next set and at the next session (${asked} cases)`, asked > 90 && stay.length === 0, stay.slice(0, 4))
  check('9j. one or two reps short, once: the same weight again', kept.length === 0, kept.slice(0, 4))
  const m = plan([{ day: 'Tuesday', name: 'Incline Dumbbell Curls', slot: () => ({ kg: 4, reps: '8-10' }) }])
  fresh(); log(dateOf(6, 'Tuesday'), 'Incline Dumbbell Curls', same(4, 1), 'hard')
  const down = await card(m, 7, 'Tuesday', 'Incline Dumbbell Curls')
  check('9k. 4 kg curls for 8-10, done for one: the next dumbbell down in his gym, 3 kg, and the line says why', down.kg === 3 && /Well short of 8 reps last time, so down to 3kg/.test(down.note), down)
  fresh(); log(dateOf(6, 'Tuesday'), 'Incline Dumbbell Curls', [[4, 9], [4, 8], [4, 4]])
  check('9l. one last set that fell away is a hard day, not the wrong weight: 4 kg again', (await card(m, 7, 'Tuesday', 'Incline Dumbbell Curls')).kg === 4)
  const bar = setNudgeFor({ setNumber: 2, loggedWorkingSets: [{ set_number: 1, weight_kg: 20, reps_completed: 2, is_bodyweight: false }], prescribedReps: '8-10', entry: getExerciseEntry('Barbell Bench Press'), profile: person(), enabled: true })
  check('9m. an empty bar goes no lighter', bar === null, bar)
}

console.log('\n[9b2] A weight he has just failed is not back on the next card')
{
  // 20 on every set at 4 kg earned 6 kg; one rep there and he went back to 4. "20 on every set at 4kg, so up a step to 6kg" came
  // back at every session after it (57 times in the re-check's simulation).
  const back: string[] = [], lost: string[] = []
  let asked = 0
  for (const [name, kg, lo, hi] of [['Incline Dumbbell Curls', 4, 8, 12], ['Incline Dumbbell Curls', 8, 8, 12], [RAISE, 12.5, 10, 15], [RAISE, 10, 10, 15], ['Front Raises', 6, 10, 15]] as [string, number, number, number][]) for (const tries of [1, 2]) for (const got of [1, 3, lo - 1]) {
    const m = plan([{ day: 'Tuesday', name, slot: () => ({ kg, reps: `${lo}-${hi}` }) }]).map(w => ({ ...w, is_deload: false }))
    fresh(); log(dateOf(2, 'Tuesday'), name, same(kg, 20))
    const up = (await card(m, 3, 'Tuesday', name)).kg
    if (!(up > kg)) lost.push(`${name} ${kg}: never earned`)
    for (let w = 3; w <= 5; w++) {
      log(dateOf(w, 'Tuesday'), name, [...same(up, got, tries), ...same(kg, hi, 3 - tries)])
      const c = await card(m, w + 1, 'Tuesday', name)
      asked++
      if (c.kg !== kg || /so up a step/.test(c.note) || !new RegExp(`${up}kg stopped at ${got}`).test(c.note)) back.push(`${name} ${up} x ${got}, then ${kg} x ${hi}, week ${w}: ${c.kg} "${c.note}"`)
    }
    log(dateOf(6, 'Tuesday'), name, same(kg, 20))
    if ((await card(m, 7, 'Tuesday', name)).kg !== up) lost.push(`${name} ${kg}: 20 on every set again did not earn it again`)
  }
  check(`9s. earned, tried and failed, back at the lighter weight: the card stays there and names the try (${asked} sessions)`, asked === 90 && back.length === 0, back.slice(0, 3))
  check('9t. ...and the number on every set earns the step again', lost.length === 0, lost.slice(0, 3))
  const m = plan([{ day: 'Tuesday', name: 'Incline Dumbbell Curls', slot: () => ({ kg: 4, reps: '8-12' }) }])
  fresh(); log(dateOf(2, 'Tuesday'), 'Incline Dumbbell Curls', same(4, 20, 1)); log(dateOf(3, 'Tuesday'), 'Incline Dumbbell Curls', same(4, 13))
  const one = await card(m, 5, 'Tuesday', 'Incline Dumbbell Curls')
  check('9u. one set of 20 and he stopped, then 13s: not "15 on every set"', one.kg === 4 && !/so up a step/.test(one.note), one)
}

{
  // THE SAME ON A BAR, WHERE THE PLAN'S OWN NEXT NUMBER IS THE WEIGHT HE FAILED, and over the deload.
  const B = 'Barbell Bench Press'
  const m = plan([{ day: 'Monday', name: B, tier: 'tier_1_primary', slot: w => (w === 8 ? { kg: 45, reps: '8-10', sets: 2 } : { kg: w <= 5 ? 60 : w < 8 ? 62.5 : 65, reps: w < 8 ? '6-8' : w < 12 ? '4-6' : '6-8', sets: 4 }) }])
  const next = async (week: number, sets: [number, number][], name = m) => { fresh(); log(dateOf(week, 'Monday'), B, sets); if (week === 7) log(dateOf(8, 'Monday'), B, same(45, 10, 2)); return card(name, week === 7 ? 9 : week + 1, 'Monday', B) }
  const bar = await next(5, [[62.5, 2], [60, 8], [60, 8], [60, 8]])
  check('9u2. 62.5 x 2, then 60 x 8, and the plan prints 62.5 next: 60, naming the try', bar.kg === 60 && /62.5kg stopped at 2/.test(bar.note), bar)
  const far = await next(5, [[60, 8], [60, 8], [60, 8], [70, 3]])
  check('9u3. ...a try at 70 leaves him at the 60 he did: only every set at the top moves it', far.kg === 60, far)
  const over = await next(7, [[65, 3], [62.5, 8], [62.5, 8], [62.5, 8]]), near = await next(7, [[65, 5], [62.5, 8], [62.5, 8], [62.5, 8]])
  check('9u4. 65 x 3 in the last week, then a deload and a block of 4-6: 62.5, not the 65 he failed', over.kg === 62.5, over)
  check('9u5. ...65 x 5 is no failure of 4-6: 65', near.kg === 65, near)
}

console.log('\n[9b3] Stopping early does not keep a weight he cannot lift')
{
  const B = 'Barbell Bench Press', m = plan([{ day: 'Monday', name: B, tier: 'tier_1_primary', slot: () => ({ kg: 60, reps: '6-8', sets: 4 }) }])
  const after = async (...sessions: [number, number][][]) => { fresh(); sessions.forEach((s, i) => log(dateOf(5 + i, 'Monday'), B, s)); return card(m, 5 + sessions.length, 'Monday', B) }
  for (const [label, s] of [['one rep and he stops', same(60, 1, 1)], ['two threes and he stops', same(60, 3, 2)], ['8 and then three 3s', [[60, 8], [60, 3], [60, 3], [60, 3]]]] as [string, [number, number][]][]) {
    const c = await after(s)
    check(`9v. ${label}: 57.5 next time, and the line says why`, c.kg === 57.5 && /Well short of 6 reps/.test(c.note), c)
  }
  const five = await after(same(60, 5, 1)), twice = await after(same(60, 5, 1), same(60, 5, 1))
  check('9w. one five and he stops: held once, down the second time', five.kg === 60 && /stopped after 1 of 4/.test(five.note) && twice.kg === 57.5, { five, twice })
  // OVER A DELOAD TOO: far short in the last week before it, and the block after it opened at the weight he could not lift.
  const d = plan([{ day: 'Monday', name: B, tier: 'tier_1_primary', slot: w => (w === 8 ? { kg: 45, reps: '6-8', sets: 2 } : { kg: 60, reps: '6-8', sets: 4 }) }])
  const across = async (sets: [number, number][]) => { fresh(); log(dateOf(7, 'Monday'), B, sets); log(dateOf(8, 'Monday'), B, same(45, 8, 2)); return card(d, 9, 'Monday', B) }
  const heavy = await across(same(60, 2, 4)), nearly = await across(same(60, 5, 4))
  check('9w2. 60 x 2 four times, then a deload: 57.5', heavy.kg === 57.5, heavy)
  check('9w3. ...60 x 5: the same 60', nearly.kg === 60, nearly)
  const good = await after(same(60, 8, 2), same(60, 8, 2))
  check('9x. two good sets and he stops, twice: held, nothing to come down for', good.kg === 60 && /stopped after 2 of 4/.test(good.note), good)
  const fade = await after(same(60, 8, 4), [[60, 6], [60, 6], [60, 5], [60, 2]])
  check('9y. 6, 6, 5 and a last set of 2: a hard day, held', fade.kg === 60, fade)
}

console.log('\n[9c] After Too hard or a short session, the row asks for what he got (E5)')
{
  const more: string[] = []
  let asked = 0
  for (const [name, kg, lo, hi] of [['Shoulder Press Machine', 5, 8, 10], [RAISE, 10, 10, 15], ['Barbell Bench Press', 60, 6, 8], ['Incline Dumbbell Press', 14, 8, 12], ['Neutral-Grip Seated Cable Row', 60, 8, 10]] as [string, number, number, number][])
    for (const did of [[hi, hi, hi], [hi, hi - 1, lo], [lo, lo, lo], [lo, lo, lo - 1], [hi, lo]]) for (const effort of ['hard', null] as const) {
      const short = did.length < 3 || did.some(r => r < lo)
      if (effort == null && !short) continue
      const m = plan([{ day: 'Tuesday', name, slot: w => ({ kg, reps: `${lo + ((w - 1) % 4)}-${hi + ((w - 1) % 4)}` }) }])
      fresh(); log(dateOf(5, 'Tuesday'), name, same(kg, lo), 'right'); log(dateOf(6, 'Tuesday'), name, did.map(r => [kg, r] as [number, number]), effort)
      const next = await card(m, 7, 'Tuesday', name)
      // (The row is a range again since 2 Jan 2027; what it ASKS is the box, which aims at what he got when the weight holds.)
      const bottom = Number(next.reps.split('-')[0]), top = Number(blankWorkingRepsFor({ setNumber: 1, blank: { text: String(kg), source: 'plan' } as never, nudged: false, loggedWorkingSets: [], lastTimeReps: Math.min(...did), lastTimeKg: kg, prescribedReps: next.reps, hold: true }))
      asked++
      if (next.kg !== kg || top > Math.max(bottom, Math.min(...did))) more.push(`${name} ${kg} did ${did} ${effort ?? 'no answer'}: ${next.kg} x ${next.reps}`)
    }
  check(`9n. never a rep more than his lowest set (${asked} cases)`, asked >= 30 && more.length === 0, more.slice(0, 4))
  // The 63-year-old on the shoulder press who said Too hard every week: 8-10, 8-12, 8-14 ... 8-20.
  const m = plan([{ day: 'Tuesday', name: 'Shoulder Press Machine', slot: () => ({ kg: 5, reps: '8-10' }) }]).map(w => ({ ...w, is_deload: false }))
  fresh(); const rows: string[] = []
  for (let w = 2; w <= 8; w++) {
    const c = await card(m, w, 'Tuesday', 'Shoulder Press Machine', person({ training_experience: 'beginner', age: 63 }))
    rows.push(c.reps); log(dateOf(w, 'Tuesday'), 'Shoulder Press Machine', same(c.kg, Number(c.reps.split('-').at(-1))), 'hard')
  }
  check('9o. Too hard every week: the row never grows', rows.every(r => r === rows[0]) && rows[0] === '8-10', rows)
  // SHORT OF THE ROW HE WAS SHOWN IS NEVER A RAISE, "Too easy" or not: 13, 12, 12 of a 13-18 had gone up to the next weight.
  const RT = 'Russian Twist', twist = plan([{ day: 'Tuesday', name: RT, slot: w => ({ kg: 11, reps: w <= 4 ? '12-17' : '13-18' }) }])
  const said12 = async (did: number[]) => { fresh(); log(dateOf(3, 'Tuesday'), RT, same(11, 13), 'right'); log(dateOf(5, 'Tuesday'), RT, did.map(r => [11, r] as [number, number]), 'easy'); return card(twist, 6, 'Tuesday', RT) }
  const shortEasy = await said12([13, 12, 12]), whole = await said12([13, 13, 13])
  check('9o2. 13, 12, 12 of 13-18, Too easy: the same 11 kg', shortEasy.kg === 11 && !shortEasy.find, shortEasy)
  check('9o3. control: 13 on every set, Too easy, goes up', whole.kg > 11, whole)
}

{
  // THE TESTING WEEK LEFT IT AT THE LIGHTEST DUMBBELL: Too hard at 11, 11, 10, and week 2 asked for 17.
  const CURL = 'Dumbbell Curls', w2 = plan([{ day: 'Friday', name: CURL, slot: w => ({ kg: 2, reps: w === 1 ? '10-15' : '12-17' }) }])
  const row = w2[1].days[4].exercises[0] as { calibration_anchored_kg?: number }; row.calibration_anchored_kg = 2
  ;(w2[0].days[4].exercises[0] as { calibration_anchored_kg?: number }).calibration_anchored_kg = 2
  fresh(); log(dateOf(1, 'Friday'), CURL, [[2, 11], [2, 11], [2, 10]], 'hard')
  const c = await card(w2, 2, 'Friday', CURL)
  check('9o4. a Hard testing week at the lightest weight: the same weight in week 2', c.kg === 2 && c.reps === '12-17', c)
}

console.log('\n[9d] The line\'s number is kept over a deload, on an ordinary load too')
{
  const ROW = 'Neutral-Grip Seated Cable Row'
  const m = plan([{ day: 'Tuesday', name: ROW, slot: w => (w % 4 === 0 ? { kg: 40, reps: '8-10', sets: 2 } : { kg: 60, reps: ['8-10', '10-12', '12-14'][(w - 1) % 4] }) }])
  const back = async (did: [number, number][], effort: LiftEffort | null) => { fresh(); log(dateOf(6, 'Tuesday'), ROW, same(60, 9)); log(dateOf(7, 'Tuesday'), ROW, did, effort); log(dateOf(8, 'Tuesday'), ROW, same(40, 10, 2)); return card(m, 9, 'Tuesday', ROW) }
  const up = await back(same(60, 10), null), stay = await back(same(60, 9), null), hard = await back([[60, 10], [60, 9], [60, 8]], 'hard')
  check('9p. "10 on every set moves the weight up", tens in the last week, then a deload: up a step', up.kg > 60 && up.kg <= 65, up)
  check('9q. ...nines: the 60 he had, no more and no less', stay.kg === 60, stay)
  check('9r. ...10, 9 and 8, Too hard: 60, and no step', hard.kg === 60 && hard.reps === '8-10', hard)
}

console.log('\n[10] A lift that comes back after weeks away')
{
  const ROW = 'Neutral-Grip Seated Cable Row'
  const m = plan([{ day: 'Monday', name: ROW, slot: w => (w <= 4 ? { kg: 50, reps: '13-15' } : w >= 13 ? { kg: 60, reps: '8-10' } : null) }, { day: 'Monday', name: 'Lateral Raises', slot: () => ({ kg: 8, reps: '10-15' }) }])
  fresh(); for (let w = 2; w <= 12; w++) log(dateOf(w, 'Monday'), 'Lateral Raises', same(8, 12)); for (const w of [2, 3]) log(dateOf(w, 'Monday'), ROW, same(50, 15))
  const back = await card(m, 13, 'Monday', ROW)
  // BACK AFTER A DELOAD AND A BREAK, FROM THE WEIGHT HE PROVED: three eights at 60 and a 70 he did twice said "Held at 70kg" over 62.5.
  const B = 'Barbell Bench Press', b = plan([{ day: 'Monday', name: B, tier: 'tier_1_primary', slot: w => (w === 8 ? { kg: 45, reps: '8-10', sets: 2 } : { kg: 60, reps: w < 8 ? '6-8' : '4-6', sets: 4 }) }])
  fresh(); log(dateOf(7, 'Monday'), B, [[60, 8], [60, 8], [60, 8], [70, 2]]); log(dateOf(8, 'Monday'), B, same(45, 10, 2))
  const from = await card(b, 10, 'Monday', B)
  check('10b. 60 x 8 three times and a failed 70, a deload, two weeks: held at 60, and the line says 60', from.kg === 60 && /Held at 60kg/.test(from.note) && !/70/.test(from.note), from)
  check('10a. 50 kg x 15, ten weeks on, for 8-10: eased from what that set makes for 8-10, so over 80% of 50', back.kg > 40 && back.kg <= 50 && /Eased|Held/.test(back.note), back)
}

console.log('\n[11] The hard stops stand')
{
  const m = raises(10)
  const mum = person({ gender: 'female', health_conditions: ['pregnancy'] as never, due_date: addDays(dateOf(7, 'Tuesday'), 60) } as never)
  fresh(); log(dateOf(5, 'Tuesday'), RAISE, same(10, 20)); log(dateOf(6, 'Tuesday'), RAISE, same(10, 20), 'easy')
  const held = await card(m, 7, 'Tuesday', RAISE, mum)
  check('11a. from 28 weeks pregnant an earned step is not taken, "Too easy" or not: 10 kg', held.kg === 10, held)
  fresh(); log(dateOf(5, 'Tuesday'), RAISE, same(10, 20)); log(dateOf(6, 'Tuesday'), RAISE, same(10, 20))
  check('11a2. ...nor with no answer', (await card(m, 7, 'Tuesday', RAISE, mum)).kg === 10)
  // HER ROW AND HER LINE FROM 28 WEEKS (E7): last session's range, and no promise of a weight that will not move.
  const wrong: string[] = []
  let asked = 0
  for (const [name, kg, open] of [[RAISE, 10, [10, 15]], ['Barbell Bench Press', 40, [8, 10]], ['Leg Extensions', 40, [10, 12]]] as [string, number, [number, number]][]) for (const did of [open[0], open[1], open[1] + 6]) for (const effort of ['right', 'hard', null] as const) {
    const p2 = plan([{ day: 'Tuesday', name, slot: w => { const up = 2 * ((w - 1) % 4); return { kg, reps: `${open[0] + up}-${open[1] + up}` } } }])
    fresh(); log(dateOf(5, 'Tuesday'), name, same(kg, did), effort); log(dateOf(6, 'Tuesday'), name, same(kg, did), effort)
    const c = await card(p2, 7, 'Tuesday', name, mum)
    asked++
    if (c.kg > kg || (c.kg < kg && effort !== 'hard') || Number(c.reps.split('-').at(-1)) > open[1] || /then up|moves the weight up|before adding load|two steps|climbs again/.test(c.note)) wrong.push(`${name} did ${did} ${effort}: ${c.kg} x ${c.reps} "${c.note}"`)
  }
  check(`11a3. never a heavier weight, the range she did last time, and no line that says the weight will move (${asked} cases)`, asked === 27 && wrong.length === 0, wrong.slice(0, 3))
  // ...ACROSS BLOCKS TOO: the row a new block opens higher never takes hers up, nor does a lift that was rotated out for one.
  const BENCH = 'Barbell Bench Press', from9 = person({ gender: 'female', health_conditions: ['pregnancy'] as never, due_date: addDays(dateOf(9, 'Monday'), 83) } as never)
  const hers3 = async (reps: (w: number) => string | null, logged: [number, number][], weeks: number[]) => {
    const p3 = plan([{ day: 'Tuesday', name: BENCH, slot: w => { const r = reps(w); return r ? { kg: 40, reps: r } : null } }, { day: 'Tuesday', name: 'Lateral Raises', slot: () => ({ kg: 8, reps: '10-15' }) }])
    fresh(); for (let w = 2; w < weeks[0]; w++) log(dateOf(w, 'Tuesday'), 'Lateral Raises', same(8, 12)); for (const [w, r] of logged) log(dateOf(w, 'Tuesday'), BENCH, same(40, r))
    const tops: number[] = []
    for (const w of weeks) { const c = await card(p3, w, 'Tuesday', BENCH, from9); const top = Number(c.reps.split('-').at(-1)); tops.push(top); log(dateOf(w, 'Tuesday'), BENCH, same(c.kg, top)); log(dateOf(w, 'Tuesday'), 'Lateral Raises', same(8, 12)) }
    return tops
  }
  const next2 = await hers3(w => (w <= 8 ? '8-10' : '10-12'), [[6, 10], [7, 10]], [9, 10, 11])
  check('11a5. 8-10 before week 28, a block that opens 10-12: ten reps every week', next2.join() === '10,10,10', next2)
  const rotated = await hers3(w => (w <= 4 ? '9-11' : w <= 8 ? null : '10-12'), [[2, 11], [3, 11]], [9, 10, 11])
  check('11a6. ...and where the lift sat out the block between: eleven every week', rotated.join() === '11,11,11', rotated)
  const all28 = person({ gender: 'female', health_conditions: ['pregnancy'] as never, due_date: addDays(START, 70) } as never)
  const p4 = plan([{ day: 'Tuesday', name: BENCH, slot: w => ({ kg: 40, reps: w === 1 ? '8-10' : w === 2 ? '10-12' : '12-14' }) }])
  fresh(); log(dateOf(1, 'Tuesday'), BENCH, same(40, 10)); const wk2 = await card(p4, 2, 'Tuesday', BENCH, all28); log(dateOf(2, 'Tuesday'), BENCH, same(40, 10)); const wk3 = await card(p4, 3, 'Tuesday', BENCH, all28)
  check('11a7. past 28 weeks from the first day: the testing week\'s 8-10 is still her row in weeks 2 and 3', wk2.reps === '8-10' && wk3.reps === '8-10' && wk3.kg === 40, { wk2, wk3 })
  // A lift at bodyweight: no line that says it moves her on.
  const UP = 'Pull-Ups', ups = plan([{ day: 'Tuesday', name: UP, slot: () => ({ kg: 0, reps: '8-10' }) }]).map(w => ({ ...w, is_deload: false, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => ({ ...e, suggested_load_kg: undefined, per_set_load: undefined })) })) })) as unknown as MesocycleWeek[]
  const did = () => { fresh(); log(dateOf(6, 'Tuesday'), UP, same(0, 9)); for (const r of db.table('exercise_set_logs') as { is_bodyweight: boolean }[]) r.is_bodyweight = true }
  did(); const hers = await card(ups, 7, 'Tuesday', UP, mum); did(); const other = await card(ups, 7, 'Tuesday', UP)
  check('11a4. a pull-up at bodyweight says nothing moves her on, and does for everyone else', hers.note !== '' && !/moves you on/.test(hers.note) && /moves you on/.test(other.note), { hers: hers.note, other: other.note })
  fresh(); log(dateOf(5, 'Tuesday'), RAISE, same(10, 20)); log(dateOf(6, 'Tuesday'), RAISE, same(10, 20))
  const more: number[] = []
  for (const who of [{ training_experience: 'beginner' }, { injuries: ['shoulder_impingement'] as never }, {}]) more.push((await card(m, 7, 'Tuesday', RAISE, person(who as never))).kg)
  check('11b. an earned step is one step for anyone', more.every(kg => kg === 12.5), more)
}

console.log('\n[12] One answer everywhere, off one read')
{
  const m = raises(10)
  for (const [reps, kg] of [[repsFirstTarget(10, 2.5, [13, 18]), 12.5], [15, 10]]) {
    fresh(); log(dateOf(5, 'Tuesday'), RAISE, same(10, 15)); log(dateOf(6, 'Tuesday'), RAISE, same(10, reps))
    const today = await card(m, 6, 'Tuesday', RAISE)
    const lines = await nextSessionLines({ ...today.input, doneToday: new Set([RAISE]) })
    const next = await card(m, 7, 'Tuesday', RAISE)
    check(`12a. after ${reps} reps the finish card and the next card both say ${kg} kg`, next.kg === kg && lines.length === 1 && lines[0][1].note.includes(`${kg}kg`) && !/last time/i.test(lines[0][1].note), { note: lines[0]?.[1].note, next: next.kg })
  }
  // The reader the next weight looks back with gives what a fresh read for each date gives.
  fresh(); for (let i = 0; i < 25; i++) log(addDays(START, i * 3), RAISE, same(10, 10 + (i % 5), 3))
  const read = lastSessionReader('p', getExerciseId(RAISE)); const off: string[] = []
  let before = addDays(START, 100), n = 0
  for (;;) { const a = await read(before), b = await getLastSessionSets('p', getExerciseId(RAISE), before); if (JSON.stringify(a) !== JSON.stringify(b)) off.push(before); if (b.length === 0) break; n++; before = b[0].date }
  check('12b. twenty-five sessions read back one by one, past the page\'s end: the same sessions', n === 25 && off.length === 0, { n, off })
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} FAILED`); process.exit(1) }
console.log('All weights-that-rise checks passed.')
