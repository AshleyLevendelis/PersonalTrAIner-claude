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
import { makeSmartBlockController, SMART_BLOCK_WORDS, planPrint, scopeOfKey, type SmartBlockFacts, type SmartBlockLive } from '../src/lib/smart-blocks-controller'
import { loadSmartBlockFacts, type SmartBlockFactsDeps } from '../src/lib/smart-blocks-facts'
import { tallySessions, mondayOfDate } from '../src/lib/smart-blocks'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import { getExerciseEntry } from '../src/lib/exercise-db'
import type { WeeklyDashboardDay } from '../src/lib/daily-tracking'
import type { ExerciseHistorySession } from '../src/lib/exercise-history'
import type { Exercise, MesocycleWeek, UserProfile, WorkoutDay } from '../src/lib/types'
import { addDays, type SessionMove } from '../src/lib/session-move'
import { planDayDate } from '../src/lib/plan-guard'
import { readFileSync } from 'node:fs'
import { setSupabaseClient } from '../src/lib/supabase'
import { getExerciseHistory } from '../src/lib/exercise-history'
import { offerStillHolds } from '../src/lib/offer-still-holds'

let ran = 0
let failed = 0
// The engine's own progress lines ("[replacement] ...") are not this gate's: only ours print.
const say = console.log
console.log = (...a: unknown[]) => { if (typeof a[0] === 'string' && a[0].startsWith('[')) return; say(...a) }
console.warn = () => {}
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failed++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}

/** A check whose subject may be missing under a mutation FAILS, never throws (one exit, every check runs). */
const safe = (fn: () => boolean): boolean => { try { return fn() } catch { return false } }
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
// A PLAN: 16 weeks, four blocks of four, Mon / Wed / Fri, started Monday 7 Sep 2026. REAL CATALOGUE LIFTS (the lead's
// review, MEDIUM 4: the old names were not in the catalogue, so no hard stop, pattern or settle pass could see them), a
// tier-3 superset pair on Monday (A1 / A2, the second resting 'alternate'), tier-4 core, and Monday's conditioning.
const ex = (name: string, tier: Exercise['tier'], sets = 3, extra: Partial<Exercise> = {}): Exercise => ({ name, sets, reps: '6-8', rest: '120s', tier, intensity: 'RPE 7-8', ...extra })
const MAIN: Record<string, string> = { Monday: 'Barbell Squats', Wednesday: 'Barbell Bench Press', Friday: 'Deadlifts' }
function dayFor(day: string, w: number): WorkoutDay {
  return {
    day, focus: 'Full body', duration: 60,
    exercises: [
      ex('Band Pull-Aparts', 'tier_0_primer', 2),
      ex(MAIN[day], 'tier_1_primary', 4, { suggested_load_kg: w === 1 ? 40 : 60, ...(w === 1 ? { calibration_ramp: 'first', find_weight_price: true } : {}) }),
      ex('Dumbbell Rows', 'tier_2_secondary', 3, { suggested_load_kg: 20 }),
      ...(day === 'Monday'
        ? [ex('Leg Extensions', 'tier_3_isolation', 3, { superset_label: 'A1', rest: '0s' }), ex('Lateral Raises', 'tier_3_isolation', 3, { superset_label: 'A2', rest: 'alternate' }), ex('Burpees', 'tier_4_finisher', 4, { prescription_type: 'intervals', reps: '30s on / 30s off' })]
        : [ex('Lateral Raises', 'tier_3_isolation', 3)]),
      ex('Dead Bug', 'tier_4_finisher', 2),
    ],
  } as unknown as WorkoutDay
}
check('(the fixture binds: every lift is a catalogue entry)', ['Band Pull-Aparts', 'Barbell Squats', 'Barbell Bench Press', 'Deadlifts', 'Dumbbell Rows', 'Leg Extensions', 'Lateral Raises', 'Burpees', 'Dead Bug'].every(n => !!getExerciseEntry(n)))
const PLAN: MesocycleWeek[] = Array.from({ length: 16 }, (_, i) => {
  const n = i + 1
  const wib = ((n - 1) % 4) + 1
  return {
    week_number: n, block_number: Math.ceil(n / 4), week_in_block: wib, is_deload: wib === 4, isCalibrationWeek: n === 1,
    label: wib === 4 ? `Week ${n} — Base: Deload` : `Week ${n} — Base (wk ${wib} of block ${Math.ceil(n / 4)})`,
    ...(n === 1 ? { coach_note: 'Main lifts build up in the session to set 1; other loads start light: find the weight.' } : {}),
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
// MEDIUM 7: a copied testing week is a normal block's week: its label names the new block, its testing words go, its
// find-your-weight prices become the block's first ordinary week's, and a LIGHT ramp becomes none.
const w5 = rb1.find(w => w.week_number === 5)!
check("a copied testing week's label names the new block, not block 1", /of block 2\)/.test(w5.label) && !/block 1\)/.test(w5.label), w5.label)
check("a copied testing week drops the testing week's own note", !/find the weight/.test(w5.coach_note ?? '') && (w5.coach_note ?? '').startsWith('This block repeats block 1'), w5.coach_note)
check("a copied testing week takes the ordinary week's prices, never the find-your-weight ones", w5.days.every(d => d.exercises[1].suggested_load_kg === 60 && !d.exercises[1].find_weight_price), w5.days.map(d => d.exercises[1].suggested_load_kg))
check('the weeks after a repeat are relabelled with their new block', /of block 3\)/.test(rb1.find(w => w.week_number === 9)!.label), rb1.find(w => w.week_number === 9)!.label)
const LIGHT = PLAN.map(w => (w.week_number !== 1 ? w : { ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => (e.tier === 'tier_1_primary' ? { ...e, calibration_ramp: 'light' as const } : e)) })) }))
check("a LIGHT testing-week ramp becomes no ramp in the copy (a normal block start gives such a lifter none)", repeatBlock(LIGHT, 1, ALL, NONE)!.find(w => w.week_number === 5)!.days.every(d => d.exercises[1].calibration_ramp === undefined))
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
check('a repeated week keeps its own label', rw.find(w => w.week_number === 3)!.label === PLAN[2].label)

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
const de = dropExtras(PLAN, 2, ALL, rehab, ALL)!
const deMon = de.weeks[1].days[0].exercises.map(e => e.name)
check('dropping extras keeps warm-up, main lift, compounds, the rehab drill and the conditioning', deMon.join() === 'Band Pull-Aparts,Barbell Squats,Dumbbell Rows,Burpees,Dead Bug', deMon)
check('dropping extras drops tier-3 isolation, both halves of a superset included (tiers 3 and 4 reached)', !deMon.includes('Leg Extensions') && !deMon.includes('Lateral Raises') && de.dropped === 4, de.dropped)
const deNoRehab = dropExtras(PLAN, 2, ALL, () => false, ALL)!
check('tier-4 core goes when it is not his rehab drill', !deNoRehab.weeks[1].days[0].exercises.some(e => e.name === 'Dead Bug'))
// THE PATTERN FLOOR (pattern-floor, 18 Sep 2026): a week whose only PULL is a tier-3 Face Pulls keeps it.
const PULL_ONLY = PLAN.map(w => ({ ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.filter(e => e.name !== 'Dumbbell Rows').concat(d.day === 'Wednesday' ? [ex('Face Pulls', 'tier_3_isolation', 3)] : []) })) }))
const dePull = dropExtras(PULL_ONLY, 2, ALL, () => false, ALL)!
check("never the week's last exercise covering a movement pattern (its only pull stays)", dePull.weeks[1].days.find(d => d.day === 'Wednesday')!.exercises.some(e => e.name === 'Face Pulls'), dePull.weeks[1].days[1].exercises.map(e => e.name))
const PULL_KEPT_ELSEWHERE = PULL_ONLY.map(w => (w.week_number !== 2 ? w : { ...w, days: w.days.map(d => (d.day === 'Friday' ? { ...d, exercises: [...d.exercises, ex('Dumbbell Rows', 'tier_2_secondary')] } : d)) }))
check('...but it goes when a kept lift covers the pattern elsewhere in the week', !dropExtras(PULL_KEPT_ELSEWHERE, 2, ALL, () => false, ALL)!.weeks[1].days.find(d => d.day === 'Wednesday')!.exercises.some(e => e.name === 'Face Pulls'))
const PULL_ON_PAST_DAY = PULL_ONLY.map(w => (w.week_number !== 2 ? w : { ...w, days: w.days.map(d => (d.day === 'Monday' ? { ...d, exercises: [...d.exercises, ex('Face Pulls', 'tier_3_isolation')] } : d)) }))
check('...and a day gone by that was TRAINED counts as covering it', !dropExtras(PULL_ON_PAST_DAY, 2, (_w, d) => d !== 'Monday', () => false, ALL)!.weeks[1].days.find(d => d.day === 'Wednesday')!.exercises.some(e => e.name === 'Face Pulls'))
check('...but a day gone by that was MISSED covers nothing: its only pull ahead stays (re-review, 15 Dec 2026)', dropExtras(PULL_ON_PAST_DAY, 2, (_w, d) => d !== 'Monday', () => false, (_w, d) => d !== 'Monday')!.weeks[1].days.find(d => d.day === 'Wednesday')!.exercises.some(e => e.name === 'Face Pulls'))
check('a day nothing would keep lifting in is left alone', dropExtras([{ ...PLAN[1], days: [{ day: 'Monday', exercises: [ex('Band Pull-Aparts', 'tier_0_primer'), ex('Curl', 'tier_3_isolation')] } as unknown as WorkoutDay] }], 2, ALL, () => false, ALL) === null)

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
// HIM: a whole profile, so every written day passes the real hard stops (smart-blocks-stops.ts).
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const HIM = {
  id: 'p1', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy',
  preferred_time: 'evening', bmr: 1800, tdee: 2600, equipment_access: 'full_gym', injuries: [],
  training_style: 'bodybuilding', training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'ai_recommendation', skip_calibration_week: false, health_conditions: [],
  training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Friday'].includes(d) })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC',
  coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile

// THE STORE, AS ROWS: what workout_sessions and the set logs hold for a date (the real facts reader classifies them).
interface Row { date: string; completed?: boolean; effort?: number | null; missed?: boolean; rest?: boolean; swapped?: string; cardio?: boolean; logs?: string[] }
const dashRow = (r: Row): WeeklyDashboardDay => ({
  date: r.date, metric: null, nutrition: null,
  session: { profile_id: 'p1', date: r.date, split_type: 'x', duration_minutes: 50, is_completed: r.completed ?? true, effort: r.effort ?? null, marked_missed: !!r.missed, deliberate_rest: !!r.rest, swapped_for_activity: r.swapped ?? null } as unknown as WeeklyDashboardDay['session'],
  exercises: [],
  workingLogs: (r.logs ?? (r.missed || r.rest || r.swapped ? [] : ['Barbell Squats'])).map((n, i) => ({ exercise_name: n, set_number: i + 1, weight_kg: 60, reps_completed: 8, is_warmup: false, date: r.date } as unknown as WeeklyDashboardDay['workingLogs'][number])),
  warmupLogs: [],
  cardioLogs: r.cardio ? [{ date: r.date, activity_name: r.swapped ?? 'Run', duration_minutes: 30, notes: null } as unknown as WeeklyDashboardDay['cardioLogs'][number]] : [],
})
const historyOf = (pts: LiftSessionPoint[]): ExerciseHistorySession[] => pts.map((p, i) => ({ sessionId: `s${i}`, date: p.date, sets: [{ setNumber: 1, weightKg: p.topKg, repsCompleted: p.topReps, rpe: null, isBodyweight: false }], topSetWeightKg: p.topKg, topSetE1RM: p.e1rm, topSetReps: p.topReps, topSetAddedLoadKg: 0 } as unknown as ExerciseHistorySession))
function depsFor(rows: Row[], o: { lifts?: Record<string, LiftSessionPoint[]>; moves?: SessionMove[]; failLift?: boolean; failDays?: boolean; failMoves?: boolean; lastBefore?: string | null } = {}): SmartBlockFactsDeps {
  return {
    readDays: async (from, to) => { if (o.failDays) throw new Error('read failed'); return rows.filter(r => r.date >= from && r.date <= to).map(dashRow) },
    readMoves: async () => ({ moves: o.moves ?? [], failed: !!o.failMoves }),
    readLift: async name => { if (o.failLift) throw new Error('lift read failed'); return historyOf(o.lifts?.[name] ?? []) },
    readLastSession: async before => (o.lastBefore !== undefined ? o.lastBefore : rows.filter(r => r.date < before && !r.missed && !r.rest).map(r => r.date).sort().pop() ?? null),
    pausedSince: () => null,
  }
}

interface Fake { live: SmartBlockLive; saved: MesocycleWeek[][]; shown: MesocycleWeek[][]; restarts: number; protectedDays: Set<string>; rows: Row[]; lifts: Record<string, LiftSessionPoint[]>; override?: Partial<SmartBlockFacts>; lastBefore?: string | null; stored?: MesocycleWeek[] | null; asked: { from: string; to: string; mainLifts: string[] }[] }
function fake(opts: { today: string; liveWeek: number; sessions: string[]; rows?: Row[]; ratings?: Record<string, number>; lifts?: SmartBlockFacts['lifts']; quiet?: Partial<SmartBlockLive['quiet']>; plan?: MesocycleWeek[]; clock?: { t: number }; profile?: UserProfile; exclusions?: string[]; constraints?: typeof NO_ACTIVE_ADAPTATIONS; constrainedUntil?: string | null; planCreatedAt?: string }): Fake {
  const createdAt = opts.planCreatedAt ?? '2026-09-07T09:00:00'
  const f: Fake = {
    saved: [], shown: [], restarts: 0, protectedDays: new Set(), asked: [],
    rows: opts.rows ?? opts.sessions.map(d => ({ date: d, effort: opts.ratings?.[d] ?? null })), lifts: opts.lifts ?? {},
    live: null as unknown as SmartBlockLive,
  }
  const clock = opts.clock ?? { t: 1_000_000 }
  const memory = { landing: null, dismissed: new Set<string>() }
  const build = (mesocycle: MesocycleWeek[]): SmartBlockLive => ({
    profile: opts.profile ?? HIM, exclusions: opts.exclusions ?? [],
    readStored: async () => (f.stored === undefined ? mesocycle : f.stored),
    mesocycle, planCreatedAt: createdAt, liveWeek: opts.liveWeek, today: opts.today,
    quiet: { paused: false, pregnant: false, redFlag: false, restartOffered: false, ...opts.quiet },
    // LIKE THE REAL STORE: every day gone by is protected, trained or not (plan-edit-context.ts).
    loadContext: async () => ({ isProtected: (w: number, d: string) => f.protectedDays.has(`${w}|${d}`) || (planDayDate(createdAt, w, d) ?? '9999') < opts.today, constraints: opts.constraints ?? NO_ACTIVE_ADAPTATIONS, calendar: { planCreatedAt: createdAt, today: opts.today, moves: [] }, constrainedUntil: opts.constrainedUntil ?? null }),
    // THE REAL FACTS READER, on fake rows (MEDIUM 5): Home's own day classifier decides what counts.
    loadFacts: async req => {
      f.asked.push(req)
      const read = await loadSmartBlockFacts('p1', { ...req, mesocycle: f.live.mesocycle, planCreatedAt: createdAt, livePlan: f.live.mesocycle.find(w => w.week_number === opts.liveWeek)?.days ?? [] },
        depsFor(f.rows, { lifts: f.lifts, lastBefore: f.lastBefore }))
      return { ...read, ...f.override }
    },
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
  check('the facts asked for start at the ended block', a.asked[0]?.from === '2026-09-07' && a.asked[0].mainLifts.includes('Barbell Squats'), a.asked[0])
  check('nothing is saved by the offer', a.saved.length === 0)
  const r = trial.kind === 'offer' ? await ctrl().confirm(trial.key) : null
  check('Apply saves the repeated plan', safe(() => !!r?.ok && a.saved.length === 1 && a.saved[0].length === 20), r)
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
  const late = t2.kind === 'offer' ? await makeSmartBlockController(b.live).confirm(t2.key) : null
  check('...and a card for it still up on the other surface applies nothing', !!late && !late.ok && late.stale === true && b.saved.length === 0, late)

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

  const fall = { 'Barbell Bench Press': [pt('2026-09-14', 60, 8), pt('2026-09-16', 60, 7), pt('2026-09-18', 60, 6)] }
  const h = fake({ today: '2026-09-21', liveWeek: 3, sessions: ['2026-09-14', '2026-09-16', '2026-09-18'], ratings: { '2026-09-16': 9, '2026-09-18': 10 }, lifts: fall })
  const t8 = await makeSmartBlockController(h.live).plan()
  check('two signs offer a lighter week, naming the lift', t8.kind === 'offer' && t8.offer === 'easier_week' && /Barbell Bench Press/.test(t8.saw) && /9 or 10/.test(t8.saw), t8)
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
  j.lastBefore = '2026-09-09'
  j.live.memory.trial = undefined // a new day's read (the trial is kept for the day)
  check('never beside the long-break restart card (one offer at a time)', (await makeSmartBlockController(j.live).plan()).kind === 'none')
  const i = fake({ today: '2026-10-05', liveWeek: 5, sessions: half })
  i.override = { readFailed: true }
  i.live.memory.trial = undefined
  const t10 = await makeSmartBlockController(i.live).plan()
  check('a failed read offers nothing and says so', t10.kind === 'error' && t10.text === SMART_BLOCK_WORDS.couldNotCheck)
  check('the first week of a block is the review moment', atBlockStart(PLAN, 5)?.endedBlock === 1 && atBlockStart(PLAN, 6) === null && atBlockStart(PLAN, 1) === null)
  check('a date helper sanity check', addDays('2026-10-05', -28) === '2026-09-07')

  // A CUT NEVER STACKS ON A CUT (the lead's review of phase 2, item 3): a day the readiness check-in (or "make it easier")
  // already lightened takes no further cut from the easier week or drop-the-extras.
  const markDay = (plan: MesocycleWeek[], wn: number, dn: string): MesocycleWeek[] => plan.map(w => (w.week_number !== wn ? w : {
    ...w, days: w.days.map(d => (d.day !== dn ? d : { ...d, lightened_today: true, lightened_from: { planned: d, left: 'x' } })),
  }))
  const setsOn = (weeks: MesocycleWeek[] | undefined, wn: number, dn: string) => JSON.stringify(weeks?.find(w => w.week_number === wn)?.days.find(d => d.day === dn)?.exercises.map(e => e.sets))
  const hx = fake({ today: '2026-09-21', liveWeek: 3, sessions: ['2026-09-14', '2026-09-16', '2026-09-18'], ratings: { '2026-09-16': 9, '2026-09-18': 10 }, lifts: fall, plan: markDay(PLAN, 3, 'Monday') })
  const tx = await makeSmartBlockController(hx.live).plan()
  const rx = tx.kind === 'offer' && tx.offer === 'easier_week' ? await makeSmartBlockController(hx.live).confirm(tx.key) : null
  check('cross-phase: a lighter week leaves a day the readiness check-in already lightened as it is', !!rx?.ok && setsOn(hx.saved[0], 3, 'Monday') === setsOn(PLAN, 3, 'Monday'), { tx, rx })
  check('...and still eases the rest of the week (the case binds)', !!rx?.ok && setsOn(hx.saved[0], 3, 'Wednesday') !== setsOn(PLAN, 3, 'Wednesday'))
  // A LIGHTENED DAY IS NEVER COPIED FORWARD (the lead's re-review): a repeat carries the planned day, no cut, no mark.
  const litPlan = PLAN.map(w => (w.week_number !== 2 ? w : { ...w, days: w.days.map(d => (d.day !== 'Monday' ? d : { ...d, exercises: d.exercises.map(e => ({ ...e, sets: 1 })), lightened_today: true, lightened_from: { planned: d, left: 'x' } })) }))
  const rwLit = repeatWeek(litPlan, 3, ALL, NONE)
  const copiedMon = rwLit?.find(w => w.week_number === 3)?.days.find(d => d.day === 'Monday')
  check('a repeated week copies the PLANNED day, never a lightened one or its mark', !!copiedMon && !copiedMon.lightened_from && !copiedMon.lightened_today && JSON.stringify(copiedMon.exercises.map(e => e.sets)) === setsOn(PLAN, 2, 'Monday') && setsOn(PLAN, 2, 'Monday') !== JSON.stringify(PLAN[1].days[0].exercises.map(() => 1)), copiedMon?.exercises.map(e => e.sets))
  const fx = fake({ today: '2026-09-25', liveWeek: 3, sessions: ['2026-09-07', '2026-09-09', '2026-09-11', '2026-09-14', '2026-09-16', '2026-09-18'], plan: markDay(PLAN, 3, 'Friday') })
  const tfx = await makeSmartBlockController(fx.live).plan()
  check('cross-phase: drop-the-extras is not offered on a day already lightened (today the only day left)', tfx.kind !== 'offer', tfx)

  // -------------------------------------------------------------------------
  console.log('\n8. The real facts reader, on fake stored rows (HIGH 2-3, MEDIUM 5)')
  const req = (from: string, to: string, plan: MesocycleWeek[] = PLAN, createdAt = '2026-09-07T09:00:00', live = 2) => ({ from, to, mainLifts: ['Barbell Squats'], mesocycle: plan, planCreatedAt: createdAt, livePlan: plan.find(w => w.week_number === live)!.days })
  const dayOf = (f: SmartBlockFacts, date: string) => f.days.find(d => d.date === date)
  // Week of 14 Sep: Monday marked missed, Wednesday a rest he chose, Friday swapped for football with nothing logged.
  const r1 = await loadSmartBlockFacts('p1', req('2026-09-14', '2026-09-21'), depsFor([
    { date: '2026-09-14', missed: true }, { date: '2026-09-16', rest: true }, { date: '2026-09-18', swapped: 'Football' },
  ]))
  check('a day marked missed is never trained', dayOf(r1, '2026-09-14')?.worked === false && dayOf(r1, '2026-09-14')?.done === false && dayOf(r1, '2026-09-14')?.counts === true, dayOf(r1, '2026-09-14'))
  check('a rest he chose is never trained, and not owed', dayOf(r1, '2026-09-16')?.worked === false && dayOf(r1, '2026-09-16')?.counts === false)
  check('a swap with nothing logged is never trained, and not owed', dayOf(r1, '2026-09-18')?.worked === false && dayOf(r1, '2026-09-18')?.counts === false)
  check("...so that week reads 0 of 1, Home's own count", JSON.stringify(tallySessions(r1.days, '2026-09-14', '2026-09-21')) === JSON.stringify({ due: 1, done: 0 }), tallySessions(r1.days, '2026-09-14', '2026-09-21'))
  const r2 = await loadSmartBlockFacts('p1', req('2026-09-14', '2026-09-21'), depsFor([{ date: '2026-09-18', swapped: 'Football', cardio: true }]))
  check('a swap with its activity logged is a session done (his 8 Nov "Count it as a session")', dayOf(r2, '2026-09-18')?.done === true && dayOf(r2, '2026-09-18')?.counts === true)
  // Monday 21 Sep moved to Tuesday and trained there.
  const r3 = await loadSmartBlockFacts('p1', req('2026-09-21', '2026-09-28'), depsFor([{ date: '2026-09-22' }, { date: '2026-09-23' }, { date: '2026-09-25' }], { moves: [{ fromDate: '2026-09-21', toDate: '2026-09-22' } as SessionMove] }))
  check('a moved session counts once, where it ran, and is not an extra', dayOf(r3, '2026-09-21')?.counts === false && dayOf(r3, '2026-09-22')?.done === true && dayOf(r3, '2026-09-22')?.extra === false)
  check('...a week with a moved session done reads 3 of 3', JSON.stringify(tallySessions(r3.days, '2026-09-21', '2026-09-28')) === JSON.stringify({ due: 3, done: 3 }), tallySessions(r3.days, '2026-09-21', '2026-09-28'))
  // Trained on Tuesday, Thursday and Saturday: every planned day "missed", three sessions done on other days.
  const offDays = await loadSmartBlockFacts('p1', req('2026-09-28', '2026-10-05'), depsFor([{ date: '2026-09-29' }, { date: '2026-10-01' }, { date: '2026-10-03' }]))
  check('a session on a day the plan left free is an extra (work done on another day)', dayOf(offDays, '2026-09-29')?.extra === true && dayOf(offDays, '2026-09-29')?.done === true)
  check('a week trained on other days reads 3 of 3, never 3 of 6 or 0 of 3', JSON.stringify(tallySessions(offDays.days, '2026-09-28', '2026-10-05')) === JSON.stringify({ due: 3, done: 3 }), tallySessions(offDays.days, '2026-09-28', '2026-10-05'))
  check('extras never make a week more than done (two off-day sessions, one planned day)', JSON.stringify(tallySessions([{ date: '2026-09-28', counts: true, done: false, worked: false, extra: false, effort: null }, { date: '2026-09-29', counts: true, done: true, worked: true, extra: true, effort: null }, { date: '2026-09-30', counts: true, done: true, worked: true, extra: true, effort: null }], '2026-09-28', '2026-10-05')) === JSON.stringify({ due: 1, done: 1 }))
  check('extras do not carry from one Monday-to-Sunday week into another', JSON.stringify(tallySessions([{ date: '2026-09-27', counts: true, done: true, worked: true, extra: true, effort: null }, { date: '2026-09-28', counts: true, done: false, worked: false, extra: false, effort: null }], '2026-09-21', '2026-10-05')) === JSON.stringify({ due: 1, done: 0 }))
  check('the Monday of a Sunday is the Monday before', mondayOfDate('2026-10-04') === '2026-09-28' && mondayOfDate('2026-09-28') === '2026-09-28')
  // A REHAB/PREP DRILL ALONE, finished, is not a session (the strip's own rule: the movement prep is not the session).
  const prepOnly = await loadSmartBlockFacts('p1', req('2026-09-14', '2026-09-21'), depsFor([{ date: '2026-09-14', logs: ['Band Pull-Aparts'] }]))
  check('only the rehab/prep drill logged is not a session done', dayOf(prepOnly, '2026-09-14')?.done === false && dayOf(prepOnly, '2026-09-14')?.worked === false, dayOf(prepOnly, '2026-09-14'))
  // A plan begun on a THURSDAY: Monday and Wednesday of its first Monday-to-Sunday week were never prescribed.
  const thu = await loadSmartBlockFacts('p1', req('2026-09-07', '2026-09-14', PLAN, '2026-09-10T09:00:00', 1), depsFor([{ date: '2026-09-11' }]))
  check('a plan begun on a Thursday owes nothing before it began', JSON.stringify(tallySessions(thu.days, '2026-09-07', '2026-09-14')) === JSON.stringify({ due: 1, done: 1 }), tallySessions(thu.days, '2026-09-07', '2026-09-14'))
  // MORE THAN ONE SCHEDULE: week 2 trains Tuesday / Thursday / Saturday.
  const TWO = PLAN.map(w => (w.week_number !== 2 ? w : { ...w, days: ['Tuesday', 'Thursday', 'Saturday'].map(d => ({ ...dayFor('Wednesday', 2), day: d })) }))
  const two = await loadSmartBlockFacts('p1', req('2026-09-14', '2026-09-21', TWO, '2026-09-07T09:00:00', 3), depsFor([{ date: '2026-09-15' }]))
  check("each week is read against its own schedule (Tuesday is week 2's session, Monday is its rest)", dayOf(two, '2026-09-15')?.done === true && dayOf(two, '2026-09-15')?.extra === false && dayOf(two, '2026-09-14')?.counts === false, [dayOf(two, '2026-09-14'), dayOf(two, '2026-09-15')])
  check('the 1-10 rating is read off the session', (await loadSmartBlockFacts('p1', req('2026-09-14', '2026-09-21'), depsFor([{ date: '2026-09-14', effort: 9 }]))).days.find(d => d.date === '2026-09-14')?.effort === 9)
  for (const [label, o] of [['a failed lift read', { failLift: true }], ['a failed week read', { failDays: true }], ['a failed moves read', { failMoves: true }]] as const) {
    check(`${label} is readFailed, never "nothing trained"`, (await loadSmartBlockFacts('p1', req('2026-09-14', '2026-09-21'), depsFor([{ date: '2026-09-14' }], o))).readFailed === true)
  }
  // THE CONTROLLER on a block trained every week on other days: never a restart, never a repeat (HIGH 3).
  const elsewhere = fake({ today: '2026-10-05', liveWeek: 5, sessions: ['2026-09-08', '2026-09-10', '2026-09-12', '2026-09-15', '2026-09-17', '2026-09-19', '2026-09-22', '2026-09-24', '2026-09-26', '2026-09-29', '2026-10-01', '2026-10-03'] })
  const tElsewhere = await makeSmartBlockController(elsewhere.live).plan()
  check('a block trained in full on other days is offered nothing (no restart, no repeat)', tElsewhere.kind === 'none', tElsewhere)
  const missedAll = fake({ today: '2026-10-05', liveWeek: 5, sessions: [], rows: ['2026-09-07', '2026-09-09', '2026-09-11', '2026-09-14', '2026-09-16', '2026-09-18', '2026-09-21', '2026-09-23', '2026-09-25', '2026-09-28', '2026-09-30', '2026-10-02'].map(date => ({ date, missed: true })) })
  const tMissed = await makeSmartBlockController(missedAll.live).plan()
  check('(the case binds: a block of rows all marked missed offers a restart)', tMissed.kind === 'offer' && tMissed.offer === 'reset', tMissed)

  // -------------------------------------------------------------------------
  console.log('\n9. Every hard stop holds on the weeks a repeat writes (HIGH 1)')
  const lifts = (weeks: MesocycleWeek[] | undefined, from: number, to: number) => (weeks ?? []).filter(w => w.week_number >= from && w.week_number <= to).flatMap(w => w.days.flatMap(d => d.exercises.map(e => e.name)))
  async function applyRepeat(o: Parameters<typeof fake>[0]): Promise<{ f: Fake; ok: boolean; offer?: string }> {
    const f = fake(o)
    const t = await makeSmartBlockController(f.live).plan()
    if (t.kind !== 'offer') return { f, ok: false }
    const r = await makeSmartBlockController(f.live).confirm(t.key)
    return { f, ok: r.ok, offer: t.offer }
  }
  const blockOpts = { today: '2026-10-05', liveWeek: 5, sessions: half }
  const weekOpts = { today: '2026-09-21', liveWeek: 3, sessions: ['2026-09-07', '2026-09-09', '2026-09-11'] }
  check('(the case binds: without a ban the copies hold Lateral Raises and Barbell Squats)', (await applyRepeat(blockOpts)).f.saved[0] && lifts((await applyRepeat(blockOpts)).f.saved[0], 5, 8).includes('Lateral Raises') && lifts((await applyRepeat(blockOpts)).f.saved[0], 5, 8).includes('Barbell Squats'))
  const banB = await applyRepeat({ ...blockOpts, exclusions: ['Lateral Raises'] })
  check('repeat BLOCK: a lift banned after block 1 does not come back', banB.ok && banB.offer === 'repeat_block' && !lifts(banB.f.saved[0], 5, 8).includes('Lateral Raises'), lifts(banB.f.saved[0] ?? [], 5, 5))
  const banW = await applyRepeat({ ...weekOpts, exclusions: ['Lateral Raises'] })
  check('repeat WEEK: a lift banned since does not come back', banW.ok && banW.offer === 'repeat_week' && !lifts(banW.f.saved[0], 3, 3).includes('Lateral Raises'), lifts(banW.f.saved[0] ?? [], 3, 3))
  const banWed = await applyRepeat({ ...weekOpts, today: '2026-09-23', exclusions: ['Lateral Raises'] })
  check('...and a day of that week gone by (Monday, from Wednesday) is left as it was, never re-stopped', safe(() => banWed.ok && banWed.offer === 'repeat_week' && JSON.stringify(banWed.f.saved[0].find(w => w.week_number === 3)!.days.find(d => d.day === 'Monday')) === JSON.stringify(PLAN[2].days[0]) && !lifts([banWed.f.saved[0].find(w => w.week_number === 3)!].map(w => ({ ...w, days: w.days.filter(d => d.day !== 'Monday') })), 3, 3).includes('Lateral Raises')), banWed)
  const KNEES = { ...HIM, injuries: ['knees'] } as UserProfile
  const kneeB = await applyRepeat({ ...blockOpts, profile: KNEES })
  check('repeat BLOCK: a lasting knee injury added since keeps knee-loading lifts out', kneeB.ok && !lifts(kneeB.f.saved[0], 5, 8).some(n => ['Barbell Squats', 'Leg Extensions'].includes(n)), lifts(kneeB.f.saved[0] ?? [], 5, 5))
  const kneeW = await applyRepeat({ ...weekOpts, profile: KNEES })
  check('repeat WEEK: a lasting knee injury added since keeps knee-loading lifts out', kneeW.ok && !lifts(kneeW.f.saved[0], 3, 3).filter((_, i) => true).some(n => n === 'Leg Extensions'), lifts(kneeW.f.saved[0] ?? [], 3, 3))
  const ease = await applyRepeat({ ...blockOpts, constraints: { temporaryInjuries: ['knees'], temporaryEquipment: null }, constrainedUntil: '2026-12-31' })
  check('a knee ease-off still running keeps knee-loading lifts out of the copies too', ease.ok && !lifts(ease.f.saved[0], 5, 8).some(n => ['Barbell Squats', 'Leg Extensions'].includes(n)), lifts(ease.f.saved[0] ?? [], 5, 5))
  const HOME = { ...HIM, equipment_access: 'minimalist', max_dumbbell_kg: 12 } as unknown as UserProfile
  const kit = await applyRepeat({ ...blockOpts, profile: HOME })
  const kitLifts = kit.ok ? (kit.f.saved[0] ?? []).filter(w => w.week_number >= 5 && w.week_number <= 8).flatMap(w => w.days.flatMap(d => d.exercises)) : []
  check('kit he no longer has: no barbell lift in the copies', kit.ok && !kitLifts.some(e => /Barbell|Deadlifts/.test(e.name)), kitLifts.map(e => e.name).slice(0, 8))
  const CAPPED = { ...HIM, max_dumbbell_kg: 12 } as unknown as UserProfile
  const cap = await applyRepeat({ ...blockOpts, profile: CAPPED })
  const rows = cap.ok ? (cap.f.saved[0] ?? []).filter(w => w.week_number >= 5 && w.week_number <= 8).flatMap(w => w.days.flatMap(d => d.exercises)).filter(e => e.name === 'Dumbbell Rows') : []
  check('a lower dumbbell ceiling stated since re-prices the copied 20 kg rows (the lift itself stays)', cap.ok && rows.length > 0 && rows.every(e => (e.suggested_load_kg ?? 0) <= 12), rows.map(e => e.suggested_load_kg))
  check('his stated dumbbell ceiling holds on every copied weight', kit.ok && kitLifts.filter(e => getExerciseEntry(e.name)?.equipment?.includes('dumbbells')).every(e => e.suggested_load_kg == null || e.suggested_load_kg <= 12), kitLifts.filter(e => getExerciseEntry(e.name)?.equipment?.includes('dumbbells')).map(e => `${e.name}:${e.suggested_load_kg}`))
  const plainB = await applyRepeat(blockOpts)
  check('every written day is settled: its warm-up rebuilt from what it now holds (no stop needed)', safe(() => plainB.ok && plainB.f.saved[0].find(w => w.week_number === 6)!.days.every(d => !!d.warmup)))
  check('...and the weeks after the copies are moved, not written', safe(() => plainB.ok && plainB.f.saved[0].find(w => w.week_number === 9)!.days.every(d => !d.warmup)))

  // -------------------------------------------------------------------------
  console.log('\n10. Drop the extras, through the controller (MEDIUM 4)')
  const SS = PLAN.map(w => ({ ...w, days: w.days.map(d => (d.day !== 'Friday' ? d : { ...d, exercises: [ex('Band Pull-Aparts', 'tier_0_primer', 2), ex('Deadlifts', 'tier_1_primary', 4), ex('Leg Extensions', 'tier_3_isolation', 3, { superset_label: 'A1', rest: '0s' }), ex('Face Pulls', 'tier_3_isolation', 3, { superset_label: 'A2', rest: 'alternate' })] })).map(d => ({ ...d, exercises: d.exercises.filter(e => e.name !== 'Dumbbell Rows') })) }))
  const dx = fake({ today: '2026-09-25', liveWeek: 3, sessions: ['2026-09-07', '2026-09-09', '2026-09-11', '2026-09-14', '2026-09-16', '2026-09-18'], plan: SS })
  const tdx = await makeSmartBlockController(dx.live).plan()
  const rdx = tdx.kind === 'offer' && tdx.offer === 'drop_extras' ? await makeSmartBlockController(dx.live).confirm(tdx.key) : null
  const friX = dx.saved[0]?.find(w => w.week_number === 3)?.days.find(d => d.day === 'Friday')
  const fp = friX?.exercises.find(e => e.name === 'Face Pulls')
  check("the week's only pull (a superset half) survives, its partner goes", !!rdx?.ok && !!fp && !friX!.exercises.some(e => e.name === 'Leg Extensions'), friX?.exercises.map(e => e.name))
  check("the survivor's superset label and 'alternate' rest are repaired", !!fp && !fp.superset_label && fp.rest !== 'alternate', fp)
  check('the changed day keeps a warm-up built from what it now holds', !!friX?.warmup)
  const monKeep = dx.saved[0]?.find(w => w.week_number === 3)?.days.find(d => d.day === 'Monday')
  check('a day gone by is not written', JSON.stringify(monKeep) === JSON.stringify(SS[2].days[0]))

  // -------------------------------------------------------------------------
  console.log('\n11. A tap re-checks the plan as stored and the quiet, with its reason (MEDIUM 6, 10/11)')
  const q = fake({ today: '2026-10-05', liveWeek: 5, sessions: half })
  const tq = await makeSmartBlockController(q.live).plan()
  const keyQ = tq.kind === 'offer' ? tq.key : ''
  check('a card names the plan it was worked out on', keyQ.endsWith(`:${planPrint(PLAN)}`) && scopeOfKey(keyQ) === 'repeat_block:block1', keyQ)
  for (const k of ['paused', 'redFlag', 'pregnant'] as const) {
    const r = await makeSmartBlockController({ ...q.live, quiet: { ...q.live.quiet, [k]: true } }).confirm(keyQ)
    check(`a tap after ${k} since gives that reason, not "an earlier day"`, !r.ok && r.text === SMART_BLOCK_WORDS.quietNow[k] && q.saved.length === 0, r)
  }
  q.stored = PLAN.map(w => (w.week_number === 6 ? { ...w, days: w.days.slice(1) } : w))
  const rChanged = await makeSmartBlockController(q.live).confirm(keyQ)
  check('a plan changed in the store since the card is never applied', !rChanged.ok && rChanged.text === SMART_BLOCK_WORDS.planChanged && q.saved.length === 0, rChanged)
  q.stored = PLAN.map(w => (w.week_number === 2 ? { ...w, days: w.days.slice(1) } : w))
  check('...a week gone by tidied in the store is not a change to the card', (await makeSmartBlockController(q.live).confirm(keyQ)).ok === true && q.saved.length === 1)
  const q2 = fake({ today: '2026-10-05', liveWeek: 5, sessions: half })
  q2.stored = null
  const tq2 = await makeSmartBlockController(q2.live).plan()
  const rNull = tq2.kind === 'offer' ? await makeSmartBlockController(q2.live).confirm(tq2.key) : null
  check('a stored plan that cannot be read applies nothing, and says so', !!rNull && !rNull.ok && rNull.text === SMART_BLOCK_WORDS.couldNotCheck && q2.saved.length === 0)
  const q3 = fake({ today: '2026-10-05', liveWeek: 5, sessions: half })
  const tq3 = await makeSmartBlockController(q3.live).plan()
  const newer = PLAN.map(w => (w.week_number === 7 ? { ...w, coach_note: 'changed' , days: w.days.slice(0, 2) } : w))
  q3.stored = newer
  const rOld = tq3.kind === 'offer' ? await makeSmartBlockController({ ...q3.live, mesocycle: newer }).confirm(tq3.key) : null
  check("a card from an older plan in hand is refused even where the store agrees with today's", !!rOld && !rOld.ok && q3.saved.length === 0, rOld)
  // THE CHAT CARD'S TAP-TIME CHECK reads the key's DATE (offer-still-holds.ts): a key carrying the plan print is today's.
  const ctxOn = (today: string) => ({ profileId: 'p1', today, planForDate: () => [], weekOf: () => 5, mesocycle: PLAN }) as unknown as Parameters<typeof offerStillHolds>[2]
  check("the chat's tap-time check reads a printed key as today's card", await offerStillHolds('propose_block_decision', { key: keyQ }, ctxOn('2026-10-05')), keyQ)
  check("...and as stale on another day", !(await offerStillHolds('propose_block_decision', { key: keyQ }, ctxOn('2026-10-06'))))
  const lazySrc = readFileSync('src/lib/smart-blocks-lazy.ts', 'utf8')
  const lazyRe = /dismissed\.add\(key\.replace\((\/.*?\/), ''\)\)/.exec(lazySrc)?.[1]
  check("the lazy decline strips a key exactly as the controller's scopeOfKey", !!lazyRe && keyQ.replace(eval(lazyRe) as RegExp, '') === scopeOfKey(keyQ), lazyRe)

  // -------------------------------------------------------------------------
  console.log("\n12. The chat card's Undo is drawn only while it can work (MEDIUM 10/11)")
  const chat = readFileSync('src/components/ChatAssistant.tsx', 'utf8').replace(/\/\/.*$/gm, '')
  check("the chat receipt's Undo asks the controller for a block decision", /undoAvailable=\{[^}]*propose_block_decision'\s*\|\|\s*!!smartBlocks\?\.canUndo\(\)/.test(chat))
  const u1 = fake({ today: '2026-10-05', liveWeek: 5, sessions: half })
  const tu = await makeSmartBlockController(u1.live).plan()
  if (tu.kind === 'offer') await makeSmartBlockController(u1.live).confirm(tu.key)
  check('(binds: after Apply the controller can undo)', makeSmartBlockController(u1.live).canUndo())
  check('after a reload (a fresh memory) it cannot, so no Undo is drawn', !makeSmartBlockController({ ...u1.live, memory: { landing: null, dismissed: new Set() } }).canUndo())

  // -------------------------------------------------------------------------
  console.log('\n12b. "Not now" is one answer on both surfaces (22 Dec 2026)')
  check('the chat: "Not now" on a block card goes to the controller, with the card\'s own key', /const handleRejectProposal[\s\S]{0,700}?kind === 'propose_block_decision'\) \{\s*const key = await getPendingAction\(msg\.pendingAction\.id\)[^\n]*\n\s*if \(typeof key === 'string'\) smartBlocks\?\.decline\(key\)/.test(chat))
  {
    const { makeLazySmartBlocks, SMART_BLOCKS_CHANGED } = await import('../src/lib/smart-blocks-lazy')
    const g = globalThis as unknown as { window?: unknown; localStorage?: unknown }
    const had = { window: g.window, localStorage: g.localStorage }
    const heard: string[] = []
    const kept = new Map<string, string>()
    g.window = { dispatchEvent: (e: Event) => { heard.push(e.type); return true } }
    Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } }, configurable: true, writable: true })
    const memory = { landing: null, dismissed: new Set<string>() }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    makeLazySmartBlocks({ profile: { id: 'p1' }, liveWeek: 5, memory } as any).decline(keyQ)
    g.window = had.window
    Object.defineProperty(globalThis, 'localStorage', { value: had.localStorage, configurable: true, writable: true })
    check('declining through the controller App holds is remembered for the block and kept on the phone', memory.dismissed.has('repeat_block:block1') && [...kept.values()].some(v => v.includes('repeat_block:block1')), [...memory.dismissed])
    check('...and announced, so an Exercise card already drawn asks again', heard.join() === SMART_BLOCKS_CHANGED, heard)
  }
  const offerSrc = readFileSync('src/components/exercise/SmartBlockOffer.tsx', 'utf8').replace(/\/\/.*$/gm, '')
  check('the Exercise card listens for it', /addEventListener\(SMART_BLOCKS_CHANGED, on\)/.test(offerSrc))

  console.log('\n13. The store reads behind the facts (LOW 8-9) and the card (MEDIUM 6)')
  const rowAt = new Date(2026, 9, 5, 8, 0, 0).toISOString() // 08:00 on 5 Oct, local
  const fakeClient = (result: { data: unknown; error: unknown }) => {
    const q: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'order', 'limit', 'lt', 'gte', 'lte', 'in']) q[m] = () => q
    ;(q as { then: unknown }).then = (res: (v: unknown) => unknown) => Promise.resolve(result).then(res)
    return { from: () => q } as unknown as Parameters<typeof setSupabaseClient>[0]
  }
  setSupabaseClient(fakeClient({ data: null, error: { message: 'down' } }))
  let threw = false
  try { await getExerciseHistory('p1', 'x', 300, { strict: true }) } catch { threw = true }
  check('a STRICT lift-history read that fails throws (never "no history")', threw)
  check('...and the default read still answers empty, as every other caller expects', (await getExerciseHistory('p1', 'x')).length === 0)
  const tz = process.env.TZ
  process.env.TZ = 'Australia/Sydney'
  const sydneyAt = new Date(2026, 9, 5, 8, 0, 0).toISOString() // 08:00 on 5 Oct in Sydney is 4 Oct in UTC
  setSupabaseClient(fakeClient({ data: [{ session_id: 's1', completed_at: sydneyAt, set_number: 1, weight_kg: 100, reps_completed: 5, rpe: null, is_bodyweight: false, is_warmup: false }], error: null }))
  const local = await getExerciseHistory('p1', 'x', 300, { localDates: true })
  const utc = await getExerciseHistory('p1', 'x')
  process.env.TZ = tz
  check('a lift session is dated on HIS calendar with localDates (08:00 Sydney is his 5 Oct)', local[0]?.date === '2026-10-05' && utc[0]?.date === '2026-10-04', [local[0]?.date, utc[0]?.date, rowAt])
  const factsSrc = readFileSync('src/lib/smart-blocks-facts.ts', 'utf8').replace(/\/\/.*$/gm, '')
  check('the facts reader asks for lift history strict, on local dates and without circuit sets', /getExerciseHistory\([^\n]*?\{\s*strict:\s*true,\s*localDates:\s*true,\s*progression:\s*true\s*\}\)/.test(factsSrc))
  check('the facts reader reads the last session strict', /getLastWorkingSessionDate\([^)]*\{\s*strict:\s*true\s*\}\)/.test(factsSrc))
  const dt = readFileSync('src/lib/daily-tracking.ts', 'utf8').replace(/\/\/.*$/gm, '')
  check("the week read throws on a failed set read (a trained day never reads missed)", /if \(logsResult\.error\) throw logsResult\.error/.test(dt))
  const card = readFileSync('src/components/exercise/SmartBlockOffer.tsx', 'utf8').replace(/\/\/.*$/gm, '')
  check('the card asks again when the quiet conditions change, not only the plan', /\}, \[mesocycle, quietKey, announced\]\)/.test(card) && /smartBlocks\?\.quietKey\(\)/.test(card))
  check('the card asks again when a red flag is announced', /addEventListener\(QUIET_CHANGED/.test(card))
  check('the controller and the lazy wrapper give one quiet key for the same facts', makeSmartBlockController({ ...q.live, quiet: { ...q.live.quiet, redFlag: true } }).quietKey() === '--R' && makeSmartBlockController(q.live).quietKey() === '---')

  console.log(`\n${ran} checks ran, ${failed} failed`)
  if (failed > 0) process.exit(1)
}
void run()
