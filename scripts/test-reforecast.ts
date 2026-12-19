// ---------------------------------------------------------------------------
// THE WEEKS AHEAD FOLLOW HIS LOG (his ruling 17 Dec 2026, "Update automatically"; src/lib/reforecast.ts). The planner,
// against generated plans and handed-in history (no database):
//   1. a logged session above the plan raises the weeks AFTER the current one, from the log said in each week's reps,
//      one printed weekly step a week, never past the cap over the log; the deload keeps its fraction; the current and
//      earlier weeks and other blocks are untouched;
//   2. it only raises (a lighter log moves nothing);
//   3. a lifter who may not climb freely (a health condition) never goes past the log's own figure;
//   4. never from 28 weeks pregnant or pregnant with no due date; never a lift block-review held;
//   5. a block's first week with nothing logged on it yet carries the last block's (the retired offer's job);
//   6. the line's words.
// ---------------------------------------------------------------------------
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { printedWeeklyStepKg, categorize, DELOAD_LOAD_FRACTION, smallestStepKg } from '../src/lib/load-prescription'
import { carriedForRepRange } from '../src/lib/beat-target-offer'
import { getWeekDateRange } from '../src/lib/block-review'
import { planReforecast, reforecastLine } from '../src/lib/reforecast'
import { ashleyBase } from './measure-ashley-profiles'
import type { MesocycleWeek, UserProfile } from '../src/lib/types'
import type { ExerciseHistorySession } from '../src/lib/exercise-history'

let failures = 0, ran = 0
function check(name: string, ok: boolean, detail?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 400)}`}`) }
}
const realLog = console.log, realWarn = console.warn
function gen(key: string, p: UserProfile): MesocycleWeek[] {
  setRandomSource(seededRngFromKey(key)); console.log = () => {}; console.warn = () => {}
  try { return generateMesocycle(p) } finally { console.log = realLog; console.warn = realWarn; resetRandomSource() }
}
const START = '2026-01-05T00:00:00.000Z'
const dateIn = (week: number, offset = 2) => { const r = getWeekDateRange(START, week); const d = new Date(r.start + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString().slice(0, 10) }
const session = (date: string, e1rm: number): ExerciseHistorySession => ({ sessionId: date, date, sets: [], topSetWeightKg: e1rm / 1.3, topSetE1RM: e1rm, topSetReps: 0, topSetAddedLoadKg: 0 })
const rowOf = (plan: MesocycleWeek[], week: number, name: string) => {
  const rows = plan.find(w => w.week_number === week)!.days.flatMap(d => d.exercises).filter(e => e.name === name && e.suggested_load_kg != null)
  return rows.length ? rows.reduce((a, b) => ((b.suggested_load_kg ?? 0) > (a.suggested_load_kg ?? 0) ? b : a)) : null
}
const BENCH = 'Barbell Bench Press'

// A free intermediate who skipped the testing week (so week 1 is a loading week of block 1).
const p = ashleyBase({ training_experience: 'intermediate', skip_calibration_week: true, concurrent_activities: [] } as Partial<UserProfile>)
const plan = gen('reforecast|base', p)
const bench = getExerciseEntry(BENCH)!
// Block 2, its first week live, a session logged in it; its weeks 2 and 3 ahead and the deload.
const B = plan.find(w => w.block_number === 2 && w.week_in_block === 1)!.week_number
const w2 = rowOf(plan, B + 1, BENCH)!
// A logged session that stands well above the plan (his true bench 20% over the guess).
const e1rm = (w2.suggested_load_kg! * (1 + 8 / 30)) * 1.2
const LIVE = { liveWeek: B, today: dateIn(B) }
const hist = (n: string) => (n === BENCH ? [session(dateIn(B), e1rm)] : [])

console.log('\n1. A logged session raises the weeks ahead, a step a week, under the cap; nothing behind is touched')
{
  const r = planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist })
  const n2 = rowOf(r.next, B + 1, BENCH)!, n3 = rowOf(r.next, B + 2, BENCH)!
  const fromLog2 = carriedForRepRange(e1rm, n2.reps)!
  const step = printedWeeklyStepKg(bench, categorize(bench), n2.suggested_load_kg!)
  check(`week 2 stands at the log said in its reps (${w2.suggested_load_kg} -> ${n2.suggested_load_kg}, log ${fromLog2})`, n2.suggested_load_kg! > w2.suggested_load_kg! && Math.abs(n2.suggested_load_kg! - fromLog2) <= smallestStepKg(bench) + 1e-9, { was: w2.suggested_load_kg, now: n2.suggested_load_kg, fromLog2 })
  check(`week 3 climbs one printed step past week 2, no more (${n2.suggested_load_kg} -> ${n3.suggested_load_kg}, step ${step})`, n3.suggested_load_kg! > n2.suggested_load_kg! && n3.suggested_load_kg! - n2.suggested_load_kg! <= step + 1e-9, [n2.suggested_load_kg, n3.suggested_load_kg])
  const cap3 = carriedForRepRange(e1rm, n3.reps)! * 1.10
  check(`...never past the cap over the log (10% for an intermediate: ${cap3.toFixed(1)})`, n3.suggested_load_kg! <= cap3 + smallestStepKg(bench), n3.suggested_load_kg)
  const d4 = rowOf(r.next, B + 3, BENCH)
  check(`the deload keeps its fraction of the new week 3 (${d4?.suggested_load_kg}, ~${(n3.suggested_load_kg! * DELOAD_LOAD_FRACTION).toFixed(1)})`, d4 != null && Math.abs(d4.suggested_load_kg! - n3.suggested_load_kg! * DELOAD_LOAD_FRACTION) <= smallestStepKg(bench) + 1e-9, d4?.suggested_load_kg)
  const untouched = [1, 2, 3, 4, B, B + 4, B + 5].every(k => JSON.stringify(plan.find(w => w.week_number === k)) === JSON.stringify(r.next.find(w => w.week_number === k)))
  check('the current week, earlier weeks and later blocks are untouched', untouched)
  check(`it says what moved, once per lift (${r.moves.map(m => `${m.name} w${m.weekNumber} ${m.fromKg}->${m.toKg}`).join('; ')})`, r.moves.length === 1 && r.moves[0].name === BENCH && r.moves[0].weekNumber === B + 1 && r.moves[0].toKg === n2.suggested_load_kg && r.changedWeeks.join() === [B + 1, B + 2, B + 3].join(), [r.moves, r.changedWeeks])
}

console.log('\n2. It only raises')
{
  const r = planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, ...LIVE, historyFor: n => (n === BENCH ? [session(dateIn(B), w2.suggested_load_kg! * 0.8)] : []) })
  check('a log lighter than the plan moves nothing', r.moves.length === 0 && r.changedWeeks.length === 0 && r.next === plan)
  // A session dated in the future (after today) is not read.
  const f = planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, ...LIVE, historyFor: n => (n === BENCH ? [session(dateIn(B, 5), e1rm)] : []) })
  check('a session dated after today is not read', f.moves.length === 0)
  // A session today, not yet finished: the sweep reads up to yesterday, so a half-done workout never moves the plan.
  const t = planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, ...LIVE, throughDate: dateIn(B, 1), historyFor: n => (n === BENCH ? [session(dateIn(B, 2), e1rm)] : []) })
  check('today\'s session before Finish is not read (read through yesterday)', t.moves.length === 0)
}

console.log('\n3. A lifter who may not climb freely: never past the log\'s own figure')
{
  const hp = { ...p, health_conditions: ['high_blood_pressure'] } as UserProfile
  const hplan = gen('reforecast|health', hp)
  const HB = hplan.find(w => w.block_number === 2 && w.week_in_block === 1)!.week_number
  const h2 = rowOf(hplan, HB + 1, BENCH), h3 = rowOf(hplan, HB + 2, BENCH)
  if (h2 && h3) {
    const big = h2.suggested_load_kg! * (1 + 8 / 30) * 1.3
    const r = planReforecast({ mesocycle: hplan, profile: hp, planCreatedAt: START, liveWeek: HB, today: dateIn(HB), historyFor: n => (n === BENCH ? [session(dateIn(HB), big)] : []) })
    const n3 = rowOf(r.next, HB + 2, BENCH)!
    const log3 = carriedForRepRange(big, n3.reps)!
    check(`a health condition: week 3 at most the log in its reps (${n3.suggested_load_kg} <= ${log3})`, r.moves.length >= 1 && n3.suggested_load_kg! <= log3 + 1e-9, [n3.suggested_load_kg, log3])
  } else check('a bench in weeks 2-3 of the health-condition plan', false)
}

console.log('\n4. Never late in pregnancy, pregnant with no date, or a lift block-review held')
{
  const due = (weeks: number) => { const d = new Date(dateIn(B) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + (40 - weeks) * 7); return d.toISOString().slice(0, 10) }
  const late = { ...p, health_conditions: ['pregnancy'], due_date: due(30) } as UserProfile
  const nodate = { ...p, health_conditions: ['pregnancy'], due_date: null } as UserProfile
  const early = { ...p, health_conditions: ['pregnancy'], due_date: due(16) } as UserProfile
  check('from 28 weeks pregnant nothing is raised', planReforecast({ mesocycle: plan, profile: late, planCreatedAt: START, ...LIVE, historyFor: hist }).moves.length === 0)
  check('pregnant with no due date: nothing is raised (read as late)', planReforecast({ mesocycle: plan, profile: nodate, planCreatedAt: START, ...LIVE, historyFor: hist }).moves.length === 0)
  check('...while early in pregnancy it follows the log (held at the log, not past it)', planReforecast({ mesocycle: plan, profile: early, planCreatedAt: START, ...LIVE, historyFor: hist }).moves.length >= 1)
  const held = JSON.parse(JSON.stringify(plan)) as MesocycleWeek[]
  for (const w of held) for (const d of w.days) for (const e of d.exercises) if (e.name === BENCH) e.block_hold_note = 'held'
  check('a lift block-review held is left alone', planReforecast({ mesocycle: held, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist }).moves.length === 0)
}

console.log('\n5. A new block with nothing logged on it yet carries the last block\'s')
{
  const b2w1 = plan.find(w => w.block_number === 2 && w.week_in_block === 1)!.week_number
  const big = (rowOf(plan, b2w1 + 1, BENCH)?.suggested_load_kg ?? 60) * (1 + 10 / 30) * 1.25
  const r = planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, liveWeek: b2w1, today: dateIn(b2w1, 0), historyFor: n => (n === BENCH ? [session(dateIn(b2w1 - 2), big)] : []) })
  check(`block 2: the weeks after its first week rise from the last block's session (${r.moves.map(m => `w${m.weekNumber} ${m.fromKg}->${m.toKg}`).join('; ')})`, r.moves.some(m => m.name === BENCH && m.weekNumber === b2w1 + 1) && JSON.stringify(plan.find(w => w.week_number === b2w1)) === JSON.stringify(r.next.find(w => w.week_number === b2w1)), r.moves)
  // The last block's DELOAD session is read past (L6): a lighter week is never the evidence, nor a heavier deload log.
  const dl = planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, liveWeek: b2w1, today: dateIn(b2w1, 0), historyFor: n => (n === BENCH ? [session(dateIn(b2w1 - 1), big)] : []) })
  check('a session in the last block\'s deload week is read past (only loading sessions carry)', dl.moves.length === 0)
  // ...but not past its first week: in week 2 of a block, only this block's sessions count.
  const r2 = planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, liveWeek: b2w1 + 1, today: dateIn(b2w1 + 1), historyFor: n => (n === BENCH ? [session(dateIn(b2w1 - 2), big)] : []) })
  check('in a block\'s second week, the last block\'s session no longer counts', r2.moves.length === 0)
}

console.log('\n6. The line')
check('one lift', reforecastLine([{ name: 'Barbell Bench Press', weekNumber: 2, fromKg: 85, toKg: 90 }]) === 'Your next weeks now follow what you lifted: Barbell Bench Press 85 → 90 kg.')
check('three lifts', reforecastLine([{ name: 'A', weekNumber: 2, fromKg: 1, toKg: 2 }, { name: 'B', weekNumber: 2, fromKg: 3, toKg: 4 }, { name: 'C', weekNumber: 2, fromKg: 5, toKg: 6 }]) === 'Your next weeks now follow what you lifted: 3 lifts go up (A 1 → 2 kg, B 3 → 4 kg, …).')
check('nothing moved: no line', reforecastLine([]) === null)

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} reforecast check(s) FAILED`); process.exit(1) }
console.log('All reforecast checks passed.')
