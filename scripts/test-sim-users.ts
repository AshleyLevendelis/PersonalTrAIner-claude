// ---------------------------------------------------------------------------
// test:sim-users — THE SIMULATOR'S OWN GATE (4 Dec 2026). Seconds, for the sweep.
//
//   1. Every coaching detector fires on a planted fault and stays quiet on the same record without it. A detector
//      nobody has seen fire is not a detector (CLAUDE.md). A new invariant with no planted case fails this gate.
//   2. The in-memory database filters as it is asked (a fake that ignores filters cannot see a missing one).
//   3. A small slice of the real population trains end to end: nobody crashes, everybody trains, and one person run
//      twice gives the same record (a finding is reproducible by its number).
//
// It does NOT fail on what the simulation finds: those are findings for the lead, in reports/sim-users-<date>.txt.
// A gate has exactly one exit, at the bottom.
// ---------------------------------------------------------------------------
process.env.TZ = 'UTC'
import { setSupabaseClient } from '../src/lib/supabase'
import { FakeDb } from './sim-users/fake-db'
import { personFor } from './sim-users/people'
import { INVARIANTS, pairCheck, type Breach } from './sim-users/invariants'
import type { SimRecord, SessionRec, LiftRec } from './sim-users/sim'
import type { MesocycleWeek, Exercise } from '../src/lib/types'
import { runOne } from './sim-users'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name} — ${JSON.stringify(detail)?.slice(0, 400)}`) }
}

// ---- building blocks for a planted record ----------------------------------------------------------------------
const lift = (name: string, o: Partial<LiftRec> = {}): LiftRec => ({
  name, slot: 0, kind: 'loaded', cardKg: 60, cardAdded: null, note: 'a note', didProgress: false, findWeight: false, readFromLog: true,
  repsLabel: '8-10', lo: 8, hi: 10, sets: 3, display: '~60kg', perSet: [60, 60, 60], rest: '120s', loggedKg: [60, 60, 60], loggedReps: [9, 9, 9],
  loggedAdded: [null, null, null], effort: 'right', trueCapAtCard: 12, trueKgForLo: 70, typCapAtCard: 12, tested: false, swappedIn: false,
  true10Kg: 70, dropKg: null, afterFinish: false, bwKind: null, bwOffer: null, tookOffer: false, unit: 'reps', ...o,
})
const session = (week: number, lifts: LiftRec[], o: Partial<SessionRec> = {}): SessionRec => ({
  date: `2027-01-${String(3 + week).padStart(2, '0')}`, week, block: 1, day: 'Monday', focus: 'Legs', isDeload: false, isCalib: false, layoff: 'none', lifts, ...o,
})
const ex = (name: string, o: Partial<Exercise> = {}): Exercise => ({ name, sets: 3, reps: '8-10', rest: '120s', ...o } as Exercise)
const week = (n: number, days: { day: string; exercises: Exercise[] }[], o: Partial<MesocycleWeek> = {}): MesocycleWeek =>
  ({ week_number: n, block_number: 1, week_in_block: n, phase_label: 'Hypertrophy', is_deload: false, isCalibrationWeek: false, days: days.map(d => ({ focus: 'Day', ...d })), ...o } as MesocycleWeek)
const base = personFor(0)
const record = (o: { sessions?: SessionRec[]; plan?: MesocycleWeek[]; generated?: MesocycleWeek[]; profile?: object; own?: SimRecord['own']; offers?: SimRecord['offers'] } = {}): SimRecord => {
  const plan = o.plan ?? [week(1, [{ day: 'Monday', exercises: [ex('Barbell Squats')] }])]
  return {
    person: { ...base, profile: { ...base.profile, equipment_access: 'full_gym', injuries: [], health_conditions: [], training_experience: 'intermediate', session_duration_preference: '45-60', fitness_goal: 'hypertrophy', ...(o.profile ?? {}) } as never },
    plan, generated: o.generated ?? plan, sessions: o.sessions ?? [], missed: [], swaps: [], moves: [], own: o.own ?? [], offers: o.offers ?? [], weeks: 16,
  }
}
const run = (id: string, r: SimRecord): Breach[] => INVARIANTS.find(i => i.id === id)!.check(r)

// ---- 1. planted faults ------------------------------------------------------------------------------------------
console.log('1. Every detector fires on a planted fault, and only then')
const planted: Record<string, { clean: SimRecord; bad: SimRecord }> = {}
const beat = (w: number, kg: number, o: Partial<LiftRec> = {}) => session(w, [lift('Barbell Squats', { cardKg: kg, loggedKg: [kg, kg, kg], loggedReps: [10, 11, 10], ...o })])
planted.P1 = {
  clean: record({ sessions: [beat(2, 60), beat(3, 60), session(4, [lift('Barbell Squats', { cardKg: 62.5, loggedKg: [62.5, 62.5, 62.5] })]), beat(5, 62.5)] }),
  bad: record({ sessions: [beat(2, 60), beat(3, 60), beat(5, 60)] }),
}
const bw = (w: number, o: Partial<LiftRec> = {}) => session(w, [lift('Push-Ups', { kind: 'bodyweight', cardKg: null, display: 'Bodyweight', perSet: [], loggedKg: [0, 0, 0], loggedReps: [12, 12, 11], repsLabel: '8-10', readFromLog: false, note: null, ...o })])
// A run broken by a new weight: 60, 60, then 62.5 beaten is not "three at one weight".
check('P1 counts a run at ONE weight only', run('P1', record({ sessions: [beat(2, 60), beat(3, 60), beat(4, 62.5)] })).length === 0)
planted.P2 = {
  clean: record({ sessions: [bw(2), bw(3, { readFromLog: true, note: 'Slow the lowering' }), bw(5)] }),
  bad: record({ sessions: [bw(2), bw(3), bw(5)] }),
}
planted.P3 = {
  clean: record({ sessions: [session(2, [lift('Barbell Squats', { cardKg: 60 })]), session(3, [lift('Barbell Squats', { cardKg: 62.5, loggedKg: [62.5, 62.5, 62.5] })])] }),
  bad: record({ sessions: [session(2, [lift('Barbell Squats', { cardKg: 60 })]), session(3, [lift('Barbell Squats', { cardKg: 75, note: 'no reason' })])] }),
}
planted.P4 = {
  clean: record({ sessions: [session(3, [lift('Barbell Squats', { cardKg: 80 })]), session(4, [lift('Barbell Squats', { cardKg: 57.5 })], { isDeload: true })] }),
  bad: record({ sessions: [session(3, [lift('Barbell Squats', { cardKg: 80 })]), session(4, [lift('Barbell Squats', { cardKg: 80 })], { isDeload: true })] }),
}
planted.P5 = {
  clean: record({ sessions: [session(2, [lift('Barbell Squats', { cardKg: 80, loggedKg: [80, 80, 80] })]), session(5, [lift('Barbell Squats', { cardKg: 72.5 })], { layoff: 'ease90' })] }),
  bad: record({ sessions: [session(2, [lift('Barbell Squats', { cardKg: 80, loggedKg: [80, 80, 80] })]), session(5, [lift('Barbell Squats', { cardKg: 85 })], { layoff: 'ease90' })] }),
}
// A drop at 60 after 80, then the next card: 80 is right, 60 is the drop read as the weight.
const dropped = session(2, [lift('Barbell Squats', { cardKg: 80, loggedKg: [80, 80, 80], dropKg: 60 })])
planted.P6 = {
  clean: record({ sessions: [dropped, session(3, [lift('Barbell Squats', { cardKg: 80 })])] }),
  bad: record({ sessions: [dropped, session(3, [lift('Barbell Squats', { cardKg: 60, note: 'Same 60kg next time' })])] }),
}
check('P6 quiet when a workout of his own came between (that one is P7)', run('P6', record({ sessions: [dropped, session(4, [lift('Barbell Squats', { cardKg: 60 })])], own: [{ date: '2027-01-06', week: 2, lift: 'Barbell Squats', kg: 60, reps: [12] }] })).length === 0)
const own = [{ date: '2027-01-06', week: 2, lift: 'Barbell Squats', kg: 60, reps: [15, 15, 15] }]
planted.P7 = {
  clean: record({ sessions: [session(1, [lift('Barbell Squats', { cardKg: 80 })]), session(4, [lift('Barbell Squats', { cardKg: 82.5 })])], own }),
  bad: record({ sessions: [session(1, [lift('Barbell Squats', { cardKg: 80 })]), session(4, [lift('Barbell Squats', { cardKg: 62.5 })])], own }),
}
check('P7 quiet when the plan session before it was hard', run('P7', record({ sessions: [session(1, [lift('Barbell Squats', { cardKg: 80, effort: 'hard' })]), session(4, [lift('Barbell Squats', { cardKg: 62.5 })])], own })).length === 0)
const offers = [{ week: 5, lift: 'Barbell Squats', plannedKg: 80, liftedKg: 95, applied: true }]
planted.P8 = {
  clean: record({ sessions: [session(5, [lift('Barbell Squats', { cardKg: 95, trueCapAtCard: 9 })])], offers }),
  bad: record({ sessions: [session(5, [lift('Barbell Squats', { cardKg: 95, trueCapAtCard: 3 })])], offers }),
}
const easyAfter = session(2, [lift('Barbell Squats', { cardKg: 80, loggedKg: [80, 80, 80, 80], effort: 'easy', afterFinish: true })])
planted.P9 = {
  clean: record({ sessions: [easyAfter, session(3, [lift('Barbell Squats', { cardKg: 87.5, findWeight: true })])] }),
  bad: record({ sessions: [easyAfter, session(3, [lift('Barbell Squats', { cardKg: 80, note: 'Same 80kg next time' })])] }),
}
// ---- B3's bodyweight rules and the timed hold
const bwl = (o: Partial<LiftRec> = {}) => lift('Chin-Ups', { kind: 'bodyweight', cardKg: null, display: 'Bodyweight', perSet: [], loggedKg: [0, 0, 0], ...o })
planted.B1 = {
  clean: record({ sessions: [session(9, [bwl({ bwKind: 'add_load', bwOffer: 2.5 })])], profile: { training_experience: 'intermediate' } }),
  bad: record({ sessions: [session(9, [bwl({ bwKind: 'add_load', bwOffer: 2.5 })])], profile: { training_experience: 'beginner' } }),
}
planted.B2 = {
  clean: record({ sessions: [session(3, [bwl({ bwKind: 'add_rep', note: 'beat your lowest set by one, 18 on every set today.' })])] }),
  bad: record({ sessions: [session(3, [bwl({ bwKind: 'add_rep', note: 'beat your lowest set by one, 24 on every set today.' })])] }),
}
const belt = (w: number, kg: number, o: Partial<LiftRec> = {}) => session(w, [bwl({ cardAdded: kg, loggedReps: [10, 10, 10], ...o })])
planted.B3 = {
  clean: record({ sessions: [belt(9, 2.5), belt(10, 2.5), belt(11, 5), belt(12, 5)] }),
  bad: record({ sessions: [belt(9, 2.5), belt(10, 2.5), belt(11, 2.5)] }),
}
const struggled = session(3, [bwl({ loggedReps: [9, 6, 5], effort: 'right' })]) // exactly two sets under the bottom: the boundary
planted.B4 = {
  clean: record({ sessions: [struggled, session(4, [bwl({ bwKind: 'hold' })])] }),
  bad: record({ sessions: [struggled, session(4, [bwl({ bwKind: 'add_rep' })])] }),
}
const hold = (w: number, label: string, secs: number[]) => session(w, [lift('Plank', { kind: 'timed', unit: 'seconds', cardKg: null, repsLabel: label, lo: 30, hi: 45, loggedReps: secs, loggedKg: secs.map(() => 0) })])
planted.T1 = {
  clean: record({ sessions: [hold(2, '30-45s', [60, 60]), hold(2, '30-45s', [60, 60]), hold(3, '35-50s', [60, 60])] }),
  bad: record({ sessions: [hold(2, '30-45s', [60, 60]), hold(3, '30-45s', [60, 60]), hold(3, '30-45s', [60, 60])] }),
}
check('T1 quiet when the three are all in one week (the plan moves a hold by the week)', run('T1', record({ sessions: [hold(2, '30-45s', [60, 60]), hold(2, '30-45s', [60, 60]), hold(2, '30-45s', [60, 60])] })).length === 0)
planted.L1 = { clean: record({ sessions: [session(1, [lift('Barbell Squats', { typCapAtCard: 12 })])] }), bad: record({ sessions: [session(1, [lift('Barbell Squats', { typCapAtCard: 3 })])] }) }
planted.L1f = { clean: record({ sessions: [session(1, [lift('Barbell Squats', { cardKg: 20, trueCapAtCard: 12 })])] }), bad: record({ sessions: [session(1, [lift('Barbell Squats', { cardKg: 20, trueCapAtCard: 2 })])] }) }
planted.L1t = {
  clean: record({ sessions: [session(1, [lift('Barbell Squats')], { isCalib: true }), session(2, [lift('Barbell Squats', { tested: true, trueCapAtCard: 11 })])] }),
  bad: record({ sessions: [session(1, [lift('Barbell Squats')], { isCalib: true }), session(2, [lift('Barbell Squats', { tested: true, trueCapAtCard: 3 })])] }),
}
planted.L2 = { clean: record({ sessions: [session(1, [lift('Push-Ups', { kind: 'bodyweight', trueCapAtCard: 15 })])] }), bad: record({ sessions: [session(1, [lift('Push-Ups', { kind: 'bodyweight', trueCapAtCard: 2 })])] }) }
planted.L4 = { clean: record({ sessions: [session(2, [lift('Leg Extensions', { cardKg: 60, loggedKg: [60] })])] }), bad: record({ sessions: [session(2, [lift('Leg Extensions', { cardKg: 60, loggedKg: [60, 150] })])] }) }
const ankleDay = (drill: string) => session(2, [lift(drill, { kind: 'primer', cardKg: null, loggedReps: [] }), lift('Lat Pulldown'), lift('Seated Cable Row')], { focus: 'Upper Pull' })
planted.W1 = { clean: record({ sessions: [ankleDay('Band Face Pulls')] }), bad: record({ sessions: [ankleDay('Ankle Alphabet')] }) }
const fullWeek = [ex('Barbell Squats'), ex('Romanian Deadlifts'), ex('Barbell Bench Press'), ex('Barbell Rows')]
planted.W2 = { clean: record({ plan: [week(2, [{ day: 'Monday', exercises: fullWeek }])] }), bad: record({ plan: [week(2, [{ day: 'Monday', exercises: [ex('Barbell Bench Press'), ex('Barbell Rows')] }])] }) }
const many = Array.from({ length: 14 }, (_, i) => ex(['Barbell Squats', 'Barbell Bench Press', 'Barbell Rows', 'Romanian Deadlifts', 'Overhead Press', 'Lat Pulldown', 'Leg Extensions'][i % 7], { sets: 5, rest: '180s' }))
planted.W3 = { clean: record({ plan: [week(2, [{ day: 'Monday', exercises: fullWeek }])], profile: { session_duration_preference: '60-90' } }), bad: record({ plan: [week(2, [{ day: 'Monday', exercises: many }])], profile: { session_duration_preference: '20-30' } }) }
// Just over the cap (the boundary the rule is about), not three times over.
{
  const { estimateDaySeconds, getSessionMaximumSeconds } = await import('../src/lib/session-duration')
  const day = { day: 'Monday', exercises: fullWeek }
  const sec = estimateDaySeconds({ focus: 'Day', ...day } as never), cap = getSessionMaximumSeconds('20-30' as never)
  check('W3 fixture binds: the day runs between a minute and double past a 20-30 cap', sec > cap + 60 && sec < cap * 2, { sec, cap })
  check('W3 fires a few minutes over', run('W3', record({ plan: [week(2, [day])], profile: { session_duration_preference: '20-30' } })).length === 1)
}
planted.W4 = { clean: record({ sessions: [session(2, [lift('Barbell Bench Press')])], profile: { injuries: ['knees'] } }), bad: record({ sessions: [session(2, [lift('Nordic Hamstring Curl')])], profile: { injuries: ['knees'] } }) }
planted.W5 = { clean: record({ plan: [week(2, [{ day: 'Monday', exercises: [ex('Barbell Squats', { rest: '150s' })] }])] }), bad: record({ plan: [week(2, [{ day: 'Monday', exercises: [ex('Barbell Squats', { rest: '45s' })] }])] }) }
const w6 = (second: string) => [week(2, [{ day: 'Monday', exercises: [ex('Barbell Squats'), ex('Leg Extensions')] }]), week(3, [{ day: 'Monday', exercises: [ex('Barbell Squats'), ex(second)] }])]
planted.W6 = { clean: record({ generated: w6('Leg Extensions') }), bad: record({ generated: w6('Leg Curls') }) }
planted.D1 = { clean: record({ sessions: [session(2, [lift('Barbell Squats')])] }), bad: record({ sessions: [session(2, [lift('Barbell Squats', { display: '~65kg' })])] }) }
planted.D2 = { clean: record({ sessions: [session(2, [lift('Wall Sit', { kind: 'timed', repsLabel: '30-45s' })])] }), bad: record({ sessions: [session(2, [lift('Wall Sit', { kind: 'timed', repsLabel: '40m' })])] }) }
// L3 / L3c read the app's prices; the planted case hands them a price (pairCheck takes the price function).
const pairPlan = (n: string) => [week(2, [{ day: 'Monday', exercises: [ex(n)] }])]
const fakePrice = (pairKg: number, barKg: number) => (x: { name: string }) => (/^Dumbbell/.test(x.name) ? pairKg : barKg)
for (const [id, name, compound] of [['L3', 'Dumbbell Curls', false], ['L3c', 'Dumbbell Bench Press', true]] as const) {
  const r = record({ plan: pairPlan(name) })
  check(`${id} applies to a plan holding ${name}`, INVARIANTS.find(i => i.id === id)!.applies(r))
  check(`${id} quiet at a pair of 0.8 of the bar`, pairCheck(r, compound, fakePrice(16, 40) as never).length === 0)
  check(`${id} fires at a pair carrying the whole bar`, pairCheck(r, compound, fakePrice(20, 40) as never).length === 1)
  planted[id] = { clean: r, bad: r }
}
for (const inv of INVARIANTS) {
  const c = planted[inv.id]
  check(`${inv.id} has a planted case`, !!c, inv.id)
  if (!c || inv.id.startsWith('L3')) continue
  const clean = run(inv.id, c.clean), bad = run(inv.id, c.bad)
  check(`${inv.id} quiet on the clean record`, clean.length === 0, clean)
  check(`${inv.id} fires on the planted fault`, bad.length > 0)
  check(`${inv.id} applies to its planted record`, inv.applies(c.bad))
}

// ---- 1b. every simulated person is somebody the app could hold ----------------------------------------------------
console.log('\n1b. Every simulated profile uses only values the app accepts, and has finite calorie targets')
const { profileProblems } = await import('./sim-users/profile-check')
const bad: string[] = []
for (let i = 0; i < 3000; i++) { const pr = profileProblems(personFor(i).profile as never); if (pr.length) bad.push(`#${i}: ${pr.join('; ')}`) }
check('1b-1. 3,000 simulated profiles, none the app would not hold', bad.length === 0, bad.slice(0, 3))
const base0 = personFor(0).profile as unknown as Record<string, unknown>
for (const [field, v] of [['activity_level', 'moderately_active'], ['conditioning_preference', 'enjoy'], ['session_duration_preference', '45-75'], ['gender', 'm'], ['injuries', ['knee']], ['health_conditions', ['asthma']]] as const) {
  const pr = profileProblems({ ...base0, [field]: v } as never)
  check(`1b-2. a planted ${field} '${v}' is caught`, pr.some(x => x.startsWith(field)), pr)
}
const { assertProfileHoldable } = await import('./sim-users/profile-check')
let threw = ''
try { assertProfileHoldable({ ...base0, activity_level: 'lightly_active' }, 'planted') } catch (e) { threw = String((e as Error).message) } // impossible on purpose: the planted value the check must catch
check('1b-4. assertProfileHoldable throws on a bad field, naming it', /planted: .*activity_level/.test(threw), threw)
check('1b-5. ...and hands a good profile straight back', assertProfileHoldable(base0, 'good') === base0)
check('1b-6. targets: false lets a deliberately bodiless fixture through', profileProblems({ ...base0, weight_kg: undefined } as never, { targets: false }).length === 0)
check('1b-3. targets that are not finite are caught (no weight)', profileProblems({ ...base0, weight_kg: undefined } as never).some(x => x.startsWith('targets')))

// ---- 2. the database ------------------------------------------------------------------------------------------
console.log('\n2. The in-memory database filters as it is asked')
const db = new FakeDb()
setSupabaseClient(db.client() as never)
db.table('t').push({ a: 1, d: '2027-01-02T10:00:00Z' }, { a: 2, d: '2027-01-05T10:00:00Z' }, { a: 1, d: '2027-01-09T10:00:00Z' })
const c = db.client() as { from: (t: string) => { select: () => { eq: (c: string, v: unknown) => { lt: (c: string, v: unknown) => { order: (c: string, o: object) => { limit: (n: number) => PromiseLike<{ data: { a: number; d: string }[] }> } } } } } }
const got = await c.from('t').select().eq('a', 1).lt('d', '2027-01-06').order('d', { ascending: false }).limit(1)
check('2a. eq, lt, order and limit applied together (the later row is cut by lt)', got.data.length === 1 && got.data[0].d.startsWith('2027-01-02'), got.data)
const none = await c.from('t').select().eq('a', 3).lt('d', '2027-02-01').order('d', {}).limit(5)
check('2b. a filter that matches nothing answers nothing', none.data.length === 0, none.data)

// ---- 3. a slice of the real population ----------------------------------------------------------------------------
console.log('\n3. A slice of the population trains end to end')
const SLICE = Number(process.env.SIM_SLICE ?? 48)
let crashed = 0, trained = 0, sessions = 0
const hitIds = new Set<string>()
const lived = { moves: 0, own: 0, drops: 0, afterFinish: 0, swaps: 0, deloads: 0, testing: 0, timedHolds: 0, bodyweightSteps: 0 }
for (let i = 0; i < SLICE; i++) {
  const { row, rec } = await runOne(i, db)
  if (rec) {
    lived.moves += rec.moves.length; lived.own += rec.own.length; lived.swaps += rec.swaps.length
    for (const s of rec.sessions) { if (s.isDeload) lived.deloads++; if (s.isCalib) lived.testing++; for (const l of s.lifts) { if (l.dropKg != null) lived.drops++; if (l.afterFinish) lived.afterFinish++; if (l.unit === 'seconds' && l.loggedReps.length) lived.timedHolds++; if (l.bwKind) lived.bodyweightSteps++ } }
  }
  if (row.crash) { crashed++; console.log(`    #${i} crashed: ${row.crash.slice(0, 200)}`) }
  if (row.sessions > 0) trained++
  sessions += row.sessions
  for (const id of Object.keys(row.breaches)) hitIds.add(id)
}
for (const [k, n] of Object.entries(lived)) check(`3f. the slice lived through ${k} (${n})`, n > 0, lived)
check(`3a. ${SLICE} people, none crashed`, crashed === 0, crashed)
check(`3b. every one of them trained (${sessions} sessions)`, trained === SLICE, trained)
const a = await runOne(7, db), b = await runOne(7, db)
check('3c. person 7 run twice gives the same record', JSON.stringify(a.row) === JSON.stringify(b.row))
check('3d. the slice exercised the detectors (some finding came back)', hitIds.size > 0, [...hitIds])
check('3e. the first-weight view has a row for each loaded lift he did', (a.row.first?.length ?? 0) > 0 && (a.row.first ?? []).every(f => f.ratio > 0 && !!f.cat && !!f.level), a.row.first)

// ---- 4. the delta line ------------------------------------------------------------------------------------------
console.log('\n4. The delta line reads the committed report')
const { deltaLine } = await import('./sim-users')
const fake = (p2: number) => `x\n\n3000 simulated people, 1 sessions trained, 0 crashed\n\nP2    ${p2} of  2886 people ( 1.0%), 1 breaches  text\n`
const d1 = deltaLine([], fake(1965)), d2 = deltaLine([], fake(10))
check('4a. a committed report is found and read', d1.startsWith('delta vs reports/sim-users-'), d1)
check('4b. a rule that moved is named with its numbers', /P2 \d+\/\d+->10\/2886/.test(d2), d2)

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
