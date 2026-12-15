/**
 * Gate: smarter blocks (docs/plans/smart-blocks.md; his 15 Dec 2026 rulings "Smarter blocks first" and "Offer, one tap").
 *
 * WHAT THIS HOLDS:
 *   1. The block-end review's thresholds at every edge (reset under 25%, repeat under 60%, repeat under 2/3 only when
 *      the main lifts went down), and that FLAT main lifts are never a repeat.
 *   2. The easier-week signs: reps falling two sessions running at one weight, never a heavier set with fewer reps;
 *      two signs needed; a signal not read never counts.
 *   3. Missed sessions: one miss nothing, two an offer, a whole week missed a repeat, never a lighter week repeated.
 *   4. One offer at a time, in order; quiet beats everything; a declined scope is not offered again.
 *   5. What each Apply does to the plan: a repeated block keeps every block four weeks long, is never a testing week,
 *      copies no session he placed, and refuses once the new block has started; a repeated week stays in place; a
 *      lighter week keeps weights and floors; dropping extras keeps main lifts and rehab.
 *   6. Fewer sets after a month away, for two weeks from the return.
 *   7. The controller, end to end on fakes: offer, Apply, Undo, decline, quiet, stale, trained since.
 * What a test cannot prove is that the screen and the coach USE the controller: that is verify:smart-blocks.
 */
import {
  readBlockEnd, mainLiftsTrend, repsFallingTwiceRunning, fatigueSigns, readMissed, pickOffer, atBlockStart,
  type LiftSessionPoint, type Quiet,
} from '../src/lib/smart-blocks'
import { repeatBlock, repeatWeek, easierWeek, dropExtras, easedIntensity, easedSets } from '../src/lib/smart-blocks-apply'
import { returnSetsFactor, returnSets } from '../src/lib/layoff'
import { makeSmartBlockController, SMART_BLOCK_WORDS, type SmartBlockFacts, type SmartBlockLive } from '../src/lib/smart-blocks-controller'
import type { Exercise, MesocycleWeek, WorkoutDay } from '../src/lib/types'
import { addDays } from '../src/lib/session-move'
import { planDayDate } from '../src/lib/plan-guard'

let ran = 0
let failed = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failed++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}

const pt = (date: string, topKg: number, topReps: number, e1rm = topKg * (1 + topReps / 30)): LiftSessionPoint => ({ date, topKg, topReps, e1rm })

// ---------------------------------------------------------------------------
console.log('\n1. The block-end review')
const rb = (scheduled: number, done: number, lifts = {}) => readBlockEnd({ scheduled, done, mainLifts: lifts }).decision
check('12 of 12 moves on', rb(12, 12) === 'move_on')
check('8 of 12 (67%) moves on', rb(12, 8) === 'move_on')
check('7 of 12 (58%) repeats', rb(12, 7) === 'repeat')
check('3 of 12 (25%) repeats (the edge is under 25%)', rb(12, 3) === 'repeat')
check('2 of 12 (17%) resets', rb(12, 2) === 'reset')
check('0 of 12 resets', rb(12, 0) === 'reset')
check('5 of 22 (23%) resets (the edge is a quarter)', rb(22, 5) === 'reset')
check('3 scheduled is too few to judge', rb(3, 0) === 'move_on')
check('done above scheduled is capped, not over 100%', rb(12, 20) === 'move_on')
const down = { Squat: [pt('2026-09-08', 100, 5), pt('2026-09-29', 90, 5)], Bench: [pt('2026-09-09', 60, 5), pt('2026-09-30', 58, 5)] }
const flat = { Squat: [pt('2026-09-08', 100, 5), pt('2026-09-29', 100, 5)], Bench: [pt('2026-09-09', 60, 5), pt('2026-09-30', 60, 5)] }
check('10 of 16 (62.5%) with the main lifts down repeats', rb(16, 10, down) === 'repeat')
check('10 of 16 with the main lifts FLAT moves on (flat is not down)', rb(16, 10, flat) === 'move_on')
check('11 of 16 (69%) with the main lifts down moves on (two thirds is the line)', rb(16, 11, down) === 'move_on')
const t = mainLiftsTrend({ ...down, Row: [pt('2026-09-08', 50, 8), pt('2026-09-29', 60, 8)], Dead: [pt('2026-09-08', 120, 5), pt('2026-09-29', 130, 5)] })
check('more rose than fell is not down', t.down === false && t.fell.includes('Squat'), t)
check('a 3% fall is not named as fell', !mainLiftsTrend({ Bench: [pt('a', 60, 5), pt('b', 58.5, 5)] }).fell.includes('Bench'))
check('one session of a lift is not judged', mainLiftsTrend({ Squat: [pt('a', 100, 5)] }).fell.length === 0)

// ---------------------------------------------------------------------------
console.log('\n2. Signs of tiredness')
check('reps 8, 7, 6 at one weight is falling', repsFallingTwiceRunning([pt('a', 60, 8), pt('b', 60, 7), pt('c', 60, 6)]))
check('reps 8, 7, 7 is not twice running', !repsFallingTwiceRunning([pt('a', 60, 8), pt('b', 60, 7), pt('c', 60, 7)]))
check('heavier with fewer reps is progress, never a fall', !repsFallingTwiceRunning([pt('a', 60, 8), pt('b', 62.5, 7), pt('c', 65, 6)]))
check('two sessions are not enough', !repsFallingTwiceRunning([pt('b', 60, 7), pt('c', 60, 6)]))
check('only the last three count', !repsFallingTwiceRunning([pt('a', 60, 8), pt('b', 60, 7), pt('c', 60, 6), pt('d', 60, 7)]))
const falling = { Bench: [pt('a', 60, 8), pt('b', 60, 7), pt('c', 60, 6)] }
check('one sign alone', fatigueSigns({ mainLifts: falling, ratings: [7, 8] }).length === 1)
check('falling reps and two 9s are two signs', fatigueSigns({ mainLifts: falling, ratings: [5, 9, 10] }).length === 2)
check('a 9 then an 8 is not hard sessions', !fatigueSigns({ mainLifts: {}, ratings: [9, 8] }).includes('hard_sessions'))
check('heart rate and sleep not read never count', fatigueSigns({ mainLifts: {}, ratings: [] }).length === 0)
check('heart rate and sleep read and raised count', fatigueSigns({ mainLifts: {}, ratings: [], restingHrRaised: true, shortSleepRun: true }).length === 2)

// ---------------------------------------------------------------------------
console.log('\n3. Missed sessions')
const rm = (dueThisWeek: number, doneThisWeek: number, dueLastWeek = 3, doneLastWeek = 3, lastWeekLight = false) => readMissed({ dueThisWeek, doneThisWeek, dueLastWeek, doneLastWeek, lastWeekLight })
check('one missed changes nothing', rm(2, 1) === 'none')
check('two missed this week', rm(2, 0) === 'several_this_week')
check('a whole week missed', rm(0, 0, 3, 0) === 'missed_last_week')
check('a missed deload or testing week is not repeated', rm(0, 0, 3, 0, true) === 'none')
check('a one-session week missed is not "a week missed"', rm(0, 0, 1, 0) === 'none')

// ---------------------------------------------------------------------------
console.log('\n4. One offer at a time')
const calm: Quiet = { paused: false, pregnant: false, redFlag: false, restartOffered: false, testingWeek: false }
const repeatEnd = readBlockEnd({ scheduled: 12, done: 5, mainLifts: {} })
const two = ['reps_falling', 'hard_sessions'] as const
check('repeat block beats the rest', pickOffer({ blockEnd: repeatEnd, missed: 'several_this_week', signs: [...two], easierAllowed: true }, calm) === 'repeat_block')
check('an easier week needs two signs', pickOffer({ signs: ['reps_falling'], easierAllowed: true }, calm) === null)
check('an easier week is not offered where it may not ease', pickOffer({ signs: [...two], easierAllowed: false }, calm) === null)
check('easier week beats dropping extras', pickOffer({ signs: [...two], easierAllowed: true, missed: 'several_this_week' }, calm) === 'easier_week')
for (const k of ['paused', 'pregnant', 'redFlag', 'restartOffered', 'testingWeek'] as const) {
  check(`nothing while ${k}`, pickOffer({ blockEnd: repeatEnd, missed: 'missed_last_week', signs: [...two], easierAllowed: true }, { ...calm, [k]: true }) === null)
}
check('a declined offer gives way to the next', pickOffer({ blockEnd: repeatEnd, missed: 'several_this_week' }, calm, new Set(['repeat_block'])) === 'drop_extras')

// ---------------------------------------------------------------------------
// A PLAN: 16 weeks, four blocks of four, Mon / Wed / Fri, started Monday 7 Sep 2026.
const ex = (name: string, tier: Exercise['tier'], sets = 3, extra: Partial<Exercise> = {}): Exercise => ({ name, sets, reps: '6-8', rest: '120s', tier, intensity: 'RPE 7-8', ...extra })
function dayFor(day: string, w: number): WorkoutDay {
  return {
    day, focus: 'Full body', duration: 60,
    exercises: [
      ex('Band Pull-Aparts', 'tier_0_primer', 2),
      ex(day === 'Monday' ? 'Back Squat' : day === 'Wednesday' ? 'Bench Press' : 'Deadlift', 'tier_1_primary', 4, w === 1 ? { calibration_ramp: 'first' } : {}),
      ex('Dumbbell Row', 'tier_2_secondary', 3),
      ex('Biceps Curl', 'tier_3_isolation', 3),
      ex('Dead Bug', 'tier_4_finisher', 2),
    ],
  } as unknown as WorkoutDay
}
const PLAN: MesocycleWeek[] = Array.from({ length: 16 }, (_, i) => {
  const n = i + 1
  const wib = ((n - 1) % 4) + 1
  return {
    week_number: n, block_number: Math.ceil(n / 4), week_in_block: wib, is_deload: wib === 4, isCalibrationWeek: n === 1,
    label: wib === 4 ? `Week ${n} — Base: Deload` : `Week ${n} — Base (wk ${wib} of block ${Math.ceil(n / 4)})`,
    days: ['Monday', 'Wednesday', 'Friday'].map(d => dayFor(d, n)),
  }
})
const ALL: (w: number, d: string) => boolean = () => true
const NONE: (w: number, d: string) => boolean = () => false

console.log('\n5. What each Apply does')
const rb1 = repeatBlock(PLAN, 1, ALL, NONE)!
check('a repeated block makes the plan four weeks longer', rb1.length === 20)
check('every block is still four weeks long, weeks 4n-3 to 4n', [1, 2, 3, 4, 5].every(b => rb1.filter(w => w.block_number === b).map(w => w.week_number).join() === [4 * b - 3, 4 * b - 2, 4 * b - 1, 4 * b].join()), rb1.map(w => `${w.week_number}:${w.block_number}`))
check('the copy is never a testing week', rb1.filter(w => w.block_number === 2).every(w => !w.isCalibrationWeek))
check("the copy's testing-week build-up becomes a block start's", rb1.find(w => w.week_number === 5)!.days.every(d => d.exercises.find(e => e.tier === 'tier_1_primary')!.calibration_ramp === 'block'))
check('the copy keeps its deload week', !!rb1.find(w => w.week_number === 8)?.is_deload)
check('the old block 2 follows, unchanged, at weeks 9-12', JSON.stringify(rb1.find(w => w.week_number === 9)!.days) === JSON.stringify(PLAN.find(w => w.week_number === 5)!.days) && rb1.find(w => w.week_number === 9)!.label.startsWith('Week 9'))
check('weeks before are untouched', rb1.slice(0, 4).every((w, i) => w === PLAN[i]))
check('the source weeks themselves are untouched', PLAN[0].isCalibrationWeek === true && PLAN[0].days[0].exercises[1].calibration_ramp === 'first')
check('refused once a day of the new block is trained', repeatBlock(PLAN, 1, ALL, (w, d) => w === 5 && d === 'Monday') === null)
const rbPast = repeatBlock(PLAN, 1, (w, d) => !(w === 5 && d === 'Monday'), NONE)!
check('a day already gone by keeps what it showed; the repeat starts from today', JSON.stringify(rbPast.find(w => w.week_number === 5)!.days.find(d => d.day === 'Monday')) === JSON.stringify(PLAN[4].days[0]) && rbPast.find(w => w.week_number === 5)!.days.find(d => d.day === 'Wednesday')!.exercises[1].calibration_ramp === 'block')
const withPlaced = PLAN.map(w => (w.week_number === 2 ? { ...w, days: [...w.days, { day: 'Saturday', focus: 'Mine', exercises: [ex('Curl', 'tier_3_isolation')], added_session: { prior: null } } as unknown as WorkoutDay] } : w))
check('a session he added is not copied into the repeat', !repeatBlock(withPlaced, 1, ALL, NONE)!.find(w => w.week_number === 6)!.days.some(d => d.day === 'Saturday'))
check('a repeat of the last block is refused (nothing follows it)', repeatBlock(PLAN, 4, ALL, NONE) === null)

const rw = repeatWeek(PLAN, 3, ALL, NONE)!
check("a repeated week takes last week's sessions in place", JSON.stringify(rw.find(w => w.week_number === 3)!.days) === JSON.stringify(PLAN[1].days))
check('the plan keeps its length and flags', rw.length === 16 && rw.find(w => w.week_number === 3)!.week_in_block === 3)
check('never across a block start', repeatWeek(PLAN, 5, ALL, NONE) === null)
const NO_DELOAD = PLAN.map(w => ({ ...w, is_deload: false }))
check('never across a block start, even from a loading week', repeatWeek(NO_DELOAD, 5, ALL, NONE) === null && repeatWeek(NO_DELOAD, 4, ALL, NONE) !== null)
check('never onto a deload week', repeatWeek(PLAN, 4, ALL, NONE) === null)
check('never from the testing week', repeatWeek(PLAN, 2, ALL, NONE) === null)
check('refused when a day this week was trained', repeatWeek(PLAN, 3, ALL, (w, d) => w === 3 && d === 'Monday') === null)
const rwPast = repeatWeek(PLAN, 3, (w, d) => !(w === 3 && d === 'Monday'), NONE)!
check('a repeated week keeps the days gone by', JSON.stringify(rwPast[2].days.find(d => d.day === 'Monday')) === JSON.stringify(PLAN[2].days[0]) && JSON.stringify(rwPast[2].days.find(d => d.day === 'Friday')) === JSON.stringify(PLAN[1].days[2]))

check('sets ease by about 40%: 4 to 2, 3 to 2, 5 to 3', easedSets({ sets: 4, tier: 'tier_2_secondary' }) === 2 && easedSets({ sets: 3, tier: 'tier_3_isolation' }) === 2 && easedSets({ sets: 5, tier: 'tier_2_secondary' }) === 3)
check('a main lift never under 2', easedSets({ sets: 3, tier: 'tier_1_primary' }) === 2 && easedSets({ sets: 2, tier: 'tier_1_primary' }) === 2)
check('nothing goes under 1', easedSets({ sets: 1, tier: 'tier_3_isolation' }) === 1)
check('a warm-up keeps its sets', easedSets({ sets: 2, tier: 'tier_0_primer' }) === 2)
check('RPE 7-8 becomes RPE 6-7', easedIntensity('RPE 7-8') === 'RPE 6-7')
check('RPE 9 becomes RPE 6-7', easedIntensity('RPE 9') === 'RPE 6-7')
check('RPE 6-7 stays', easedIntensity('RPE 6-7') === 'RPE 6-7')
const ew = easierWeek(PLAN, 2, (w, d) => d !== 'Monday')!
const ewWed = ew.weeks.find(w => w.week_number === 2)!.days.find(d => d.day === 'Wednesday')!
check('a lighter week eases only the days it may change', ew.days.join() === 'Wednesday,Friday' && JSON.stringify(ew.weeks[1].days[0]) === JSON.stringify(PLAN[1].days[0]))
check('a lighter week keeps every weight', ewWed.exercises.every((e, i) => e.suggested_load_kg === PLAN[1].days[1].exercises[i].suggested_load_kg) && ewWed.exercises[1].sets === 2)
check('never in a deload week', easierWeek(PLAN, 4, ALL) === null)
check('never in the testing week', easierWeek(PLAN, 1, ALL) === null)
const rehab = (e: Exercise) => e.name === 'Dead Bug'
const de = dropExtras(PLAN, 2, ALL, rehab)!
const deMon = de.weeks[1].days[0].exercises.map(e => e.name)
check('dropping extras keeps warm-up, main lift and compounds', deMon.join() === 'Band Pull-Aparts,Back Squat,Dumbbell Row,Dead Bug', deMon)
check('dropping extras keeps a rehab drill, drops isolation', !deMon.includes('Biceps Curl') && de.dropped === 3)
check('a day nothing would keep lifting in is left alone', dropExtras([{ ...PLAN[1], days: [{ day: 'Monday', exercises: [ex('Band Pull-Aparts', 'tier_0_primer'), ex('Curl', 'tier_3_isolation')] } as unknown as WorkoutDay] }], 2, ALL, () => false) === null)

// ---------------------------------------------------------------------------
console.log('\n6. Fewer sets after a month away')
check('no sessions: no change', returnSetsFactor([], '2026-10-01') === 1)
check('27 days off: sets unchanged', returnSetsFactor(['2026-09-04'], '2026-10-01') === 1)
check('28 days off, today is week 1 back', returnSetsFactor(['2026-09-03'], '2026-10-01') === 0.65)
check('back 6 days ago after 5 weeks off: week 1', returnSetsFactor(['2026-08-01', '2026-09-25'], '2026-10-01') === 0.65)
check('back 7 days ago: week 2', returnSetsFactor(['2026-08-01', '2026-09-24', '2026-09-28'], '2026-10-01') === 0.85)
check('back 14 days ago: the plan\'s own sets', returnSetsFactor(['2026-08-01', '2026-09-17', '2026-09-28'], '2026-10-01') === 1)
check("today's own session does not count as before", returnSetsFactor(['2026-08-01', '2026-10-01'], '2026-10-01') === 0.65)
check('4 sets at 65% is 3; a main lift never under 2', returnSets(4, 0.65, false) === 3 && returnSets(2, 0.65, true) === 2 && returnSets(1, 0.65, false) === 1)

// ---------------------------------------------------------------------------
console.log('\n7. The controller, end to end')
interface Fake { live: SmartBlockLive; saved: MesocycleWeek[][]; shown: MesocycleWeek[][]; restarts: number; protectedDays: Set<string>; facts: SmartBlockFacts; asked: { from: string; to: string; mainLifts: string[] }[] }
function fake(opts: { today: string; liveWeek: number; sessions: string[]; ratings?: Record<string, number>; lifts?: SmartBlockFacts['lifts']; quiet?: Partial<SmartBlockLive['quiet']>; plan?: MesocycleWeek[]; clock?: { t: number } }): Fake {
  const f: Fake = {
    saved: [], shown: [], restarts: 0, protectedDays: new Set(), asked: [],
    facts: { sessions: opts.sessions.map(d => ({ date: d, effort: opts.ratings?.[d] ?? null })), lifts: opts.lifts ?? {} },
    live: null as unknown as SmartBlockLive,
  }
  const clock = opts.clock ?? { t: 1_000_000 }
  const memory = { landing: null, dismissed: new Set<string>() }
  const build = (mesocycle: MesocycleWeek[]): SmartBlockLive => ({
    profile: { id: 'p1' }, mesocycle, planCreatedAt: '2026-09-07T09:00:00', liveWeek: opts.liveWeek, today: opts.today,
    quiet: { paused: false, pregnant: false, redFlag: false, restartOffered: false, ...opts.quiet },
    // LIKE THE REAL STORE: every day gone by is protected, trained or not (plan-edit-context.ts).
    loadContext: async () => ({ isProtected: (w: number, d: string) => f.protectedDays.has(`${w}|${d}`) || (planDayDate('2026-09-07T09:00:00', w, d) ?? '9999') < opts.today, constraints: {} as never, calendar: { planCreatedAt: '2026-09-07T09:00:00', today: opts.today, moves: [] }, constrainedUntil: null }),
    loadFacts: async req => { f.asked.push(req); return f.facts },
    isRehab: () => false,
    save: async w => { f.saved.push(w) },
    show: w => { f.shown.push(w); f.live = build(w) },
    restart: async () => { f.restarts++; return null },
    memory, now: () => clock.t,
  })
  f.live = build(opts.plan ?? PLAN)
  return f
}
// Block 1 is 7 Sep - 4 Oct. Live week 5 starts Mon 5 Oct. 12 sessions scheduled; 5 trained.
const half = ['2026-09-07', '2026-09-09', '2026-09-14', '2026-09-16', '2026-09-21']
async function run() {
  const a = fake({ today: '2026-10-05', liveWeek: 5, sessions: half })
  const ctrl = () => makeSmartBlockController(a.live)
  const trial = await ctrl().plan()
  check('a half-done block is offered a repeat', trial.kind === 'offer' && trial.offer === 'repeat_block', trial)
  check('the card says what it saw, in his numbers', trial.kind === 'offer' && trial.saw === 'Last block you trained 5 of 12 planned sessions.', trial)
  check('the card names the longer plan', trial.kind === 'offer' && /becomes 20 weeks/.test(trial.change) && trial.yes === 'Repeat' && trial.no === 'Move on')
  check('the facts asked for start at the ended block', a.asked[0]?.from === '2026-09-07' && a.asked[0].mainLifts.includes('Back Squat'), a.asked[0])
  check('nothing is saved by the offer', a.saved.length === 0)
  const r = trial.kind === 'offer' ? await ctrl().confirm(trial.key) : null
  check('Apply saves the repeated plan', !!r?.ok && a.saved.length === 1 && a.saved[0].length === 20, r)
  check('Apply says so', r?.ok === true && r.text === SMART_BLOCK_WORDS.repeat_block.applied(1))
  check('after Apply the offer is gone (the new block is the repeat)', (await ctrl().plan()).kind !== 'offer' || (await ctrl().plan() as { offer?: string }).offer !== 'repeat_block')
  check('Undo is offered', ctrl().canUndo() && ctrl().lastApplied() === SMART_BLOCK_WORDS.repeat_block.applied(1))
  a.protectedDays.add('5|Monday')
  const blocked = await ctrl().undo()
  check('Undo refuses once a changed day is trained', !blocked.ok && blocked.text === SMART_BLOCK_WORDS.trainedSince && a.saved.length === 1, blocked)
  a.protectedDays.clear()
  const u = await ctrl().undo()
  check('Undo puts the plan back', u.ok && a.saved[1].length === 16 && a.shown[a.shown.length - 1] === PLAN, u)

  const mid = fake({ today: '2026-10-07', liveWeek: 5, sessions: half })
  const tMid = await makeSmartBlockController(mid.live).plan()
  check('the review still runs on the Wednesday of the new block (Monday and Tuesday untrained)', tMid.kind === 'offer' && tMid.offer === 'repeat_block', tMid)
  const rMid = tMid.kind === 'offer' ? await makeSmartBlockController(mid.live).confirm(tMid.key) : null
  check("...and Apply writes over the untrained Monday too", !!rMid?.ok && mid.saved[0]?.length === 20)
  const tAfter = await makeSmartBlockController(mid.live).plan()
  check('after a repeat on a Wednesday, the days he missed this week are not offered next (one answer a week)', tAfter.kind === 'none', tAfter)
  const uMid = await makeSmartBlockController(mid.live).undo()
  check('Undo works on a Wednesday (the days gone by, which the store protects, were never written)', uMid.ok && mid.saved[1]?.length === 16, uMid)
  const mid2 = fake({ today: '2026-10-07', liveWeek: 5, sessions: half })
  const tMid2 = await makeSmartBlockController(mid2.live).plan()
  if (tMid2.kind === 'offer') makeSmartBlockController(mid2.live).decline(tMid2.key)
  check('"Move on" stands down every offer for the rest of that week', (await makeSmartBlockController(mid2.live).plan()).kind === 'none')
  const nextWeek = makeSmartBlockController({ ...mid2.live, liveWeek: 6, today: '2026-10-16' })
  const tNext = await nextWeek.plan()
  check('...and next week can be offered again (week 5 was missed whole)', tNext.kind === 'offer' && tNext.offer === 'repeat_week', tNext)
  const b = fake({ today: '2026-10-05', liveWeek: 5, sessions: half })
  const t2 = await makeSmartBlockController(b.live).plan()
  if (t2.kind === 'offer') makeSmartBlockController(b.live).decline(t2.key)
  check('"Move on" is remembered for that block', (await makeSmartBlockController(b.live).plan()).kind === 'none')
  check('"Move on" saves nothing', b.saved.length === 0)

  const cached = fake({ today: '2026-10-05', liveWeek: 5, sessions: half })
  await makeSmartBlockController(cached.live).plan()
  const redNow = await makeSmartBlockController({ ...cached.live, quiet: { ...cached.live.quiet, redFlag: true } }).plan()
  check("the day's kept trial never hides a red flag raised since", redNow.kind === 'quiet', redNow)
  check("the day's trial is kept (the store is read once)", (await makeSmartBlockController(cached.live).plan()).kind === 'offer' && cached.asked.length === 1)
  const c = fake({ today: '2026-10-05', liveWeek: 5, sessions: half, quiet: { pregnant: true } })
  const t3 = await makeSmartBlockController(c.live).plan()
  check('pregnant: nothing offered, said plainly', t3.kind === 'quiet' && t3.text === SMART_BLOCK_WORDS.quiet)

  const d = fake({ today: '2026-10-05', liveWeek: 5, sessions: half })
  const t4 = await makeSmartBlockController(d.live).plan()
  check('a card from another day is not applied', t4.kind === 'offer' && (await makeSmartBlockController(d.live).confirm(t4.key.replace('2026-10-05', '2026-10-04'))).ok === false && d.saved.length === 0)
  check('a key for a different offer is not applied', t4.kind === 'offer' && (await makeSmartBlockController(d.live).confirm(t4.key.replace('repeat_block', 'reset'))).ok === false && d.restarts === 0 && d.saved.length === 0)
  d.protectedDays.add('5|Monday')
  d.live.memory.trial = undefined
  check('once the new block is trained the repeat is not applied', t4.kind === 'offer' && (await makeSmartBlockController(d.live).confirm(t4.key)).ok === false && d.saved.length === 0)

  const e = fake({ today: '2026-10-05', liveWeek: 5, sessions: half.slice(0, 1) })
  const t5 = await makeSmartBlockController(e.live).plan()
  check('a barely-trained block offers to start again', t5.kind === 'offer' && t5.offer === 'reset' && t5.yes === 'Start again')
  const r5 = t5.kind === 'offer' ? await makeSmartBlockController(e.live).confirm(t5.key) : null
  check('reset goes down the restart road, and saves nothing itself', r5?.ok === true && e.restarts === 1 && e.saved.length === 0)

  // Week 3 (21-27 Sep): Monday and Wednesday missed; today Friday 25 Sep.
  const f = fake({ today: '2026-09-25', liveWeek: 3, sessions: ['2026-09-07', '2026-09-09', '2026-09-11', '2026-09-14', '2026-09-16', '2026-09-18'] })
  const t6 = await makeSmartBlockController(f.live).plan()
  check('two missed this week: keep the main lifts, drop the extras', t6.kind === 'offer' && t6.offer === 'drop_extras' && t6.saw === "You've missed 2 sessions this week.", t6)
  const r6 = t6.kind === 'offer' ? await makeSmartBlockController(f.live).confirm(t6.key) : null
  const fri = f.saved[0]?.find(w => w.week_number === 3)?.days.find(x => x.day === 'Friday')
  const mon = f.saved[0]?.find(w => w.week_number === 3)?.days.find(x => x.day === 'Monday')
  check('only today onward changes', !!r6?.ok && !fri?.exercises.some(x => x.tier === 'tier_3_isolation') && !!mon?.exercises.some(x => x.tier === 'tier_3_isolation'))

  // Week 3 missed entirely; today Monday 28 Sep, week 4 is a deload: no repeat onto a deload. Week 2 missed: today 21 Sep.
  const g = fake({ today: '2026-09-21', liveWeek: 3, sessions: ['2026-09-07', '2026-09-09', '2026-09-11'] })
  const t7 = await makeSmartBlockController(g.live).plan()
  check('a missed testing-free week offers a repeat', t7.kind === 'offer' && t7.offer === 'repeat_week' && /week 2's sessions/.test(t7.saw), t7)

  const fall = { 'Bench Press': [pt('2026-09-14', 60, 8), pt('2026-09-16', 60, 7), pt('2026-09-18', 60, 6)] }
  const h = fake({ today: '2026-09-21', liveWeek: 3, sessions: ['2026-09-14', '2026-09-16', '2026-09-18'], ratings: { '2026-09-16': 9, '2026-09-18': 10 }, lifts: fall })
  const t8 = await makeSmartBlockController(h.live).plan()
  check('two signs offer a lighter week, naming the lift', t8.kind === 'offer' && t8.offer === 'easier_week' && /Bench Press/.test(t8.saw) && /9 or 10/.test(t8.saw), t8)
  const h1 = fake({ today: '2026-09-21', liveWeek: 3, sessions: ['2026-09-14', '2026-09-16', '2026-09-18'], ratings: { '2026-09-16': 9, '2026-09-18': 8 }, lifts: fall })
  check('one sign offers nothing', (await makeSmartBlockController(h1.live).plan()).kind === 'none')
  const clock = { t: 0 }
  const h2 = fake({ today: '2026-09-21', liveWeek: 3, sessions: ['2026-09-14', '2026-09-16', '2026-09-18'], ratings: { '2026-09-16': 9, '2026-09-18': 10 }, lifts: fall, clock })
  const t9 = await makeSmartBlockController(h2.live).plan()
  if (t9.kind === 'offer') await makeSmartBlockController(h2.live).confirm(t9.key)
  check('a lighter week is not offered twice in a block', (await makeSmartBlockController(h2.live).plan()).kind === 'none')
  clock.t = 11 * 60 * 1000
  check('Undo lasts ten minutes', !makeSmartBlockController(h2.live).canUndo() && (await makeSmartBlockController(h2.live).undo()).ok === false)

  const j = fake({ today: '2026-12-07', liveWeek: 14, sessions: half })
  check('(the case binds: without the restart, a missed week is offered)', (await makeSmartBlockController(j.live).plan()).kind === 'offer')
  j.facts = { ...j.facts, lastSessionBefore: '2026-09-09' }
  j.live.memory.trial = undefined // a new day's read (the trial is kept for the day)
  check('never beside the long-break restart card (one offer at a time)', (await makeSmartBlockController(j.live).plan()).kind === 'none')
  const i = fake({ today: '2026-10-05', liveWeek: 5, sessions: half })
  i.facts = { ...i.facts, readFailed: true }
  i.live.memory.trial = undefined
  const t10 = await makeSmartBlockController(i.live).plan()
  check('a failed read offers nothing and says so', t10.kind === 'error' && t10.text === SMART_BLOCK_WORDS.couldNotCheck)
  check('the first week of a block is the review moment', atBlockStart(PLAN, 5)?.endedBlock === 1 && atBlockStart(PLAN, 6) === null && atBlockStart(PLAN, 1) === null)
  check('a date helper sanity check', addDays('2026-10-05', -28) === '2026-09-07')

  console.log(`\n${ran} checks ran, ${failed} failed`)
  if (failed > 0) process.exit(1)
}
void run()
