// ---------------------------------------------------------------------------
// THE TICKER AND THE FOUR SMALL DEFECTS (weekly progression steps 3 and 6, docs/plans/weekly-progression.md; W5,
// 19 Dec 2026; CSCS, the builder's, the basis in BACKLOG "WEIGHTS THAT GO UP, W5").
//
// Step 3: two sessions running with every prescribed set at the top of its own range and NO effort answer earn two
//   steps, not one ("ticked at the top every set, every session is a signal to push faster"), inside one session's cap
//   (10% a lower-body compound, 5% anything else, never below one step) and never for a lifter barred from catching up
//   (a beginner, a novice's spinal lift, a flagged joint, "Other", pregnancy, a level or injuries list not known).
// Step 6, each re-measured here first (the "before" each check names is what the old code gave):
//   1. the card's small-load test reads the implement's SMALLEST real step (as the printed plan does), not the
//      percentage step snapped up: a 50-62 kg stack whose 7.5% step rounds to 5 kg no longer sits on reps first;
//   2. every set at the top never gives a LOWER weight than one rep short: where the plan's own next number is higher,
//      a reps-first session takes it, as the one-short session does ("Too easy" barred keeps its reps first: R5b);
//   3. a session ticked at the range's bottom before 11 Dec follows the plan's next number (no change: pinned);
//   4. no effort answer is "done as prescribed" (2 in reserve), never "nothing left in the tank", in the under-loading
//      reading and in the resume after a deload; "Too hard" still reads 0.
// Asks the rules and the engine through the simulator's fake database; reads no source.
// ---------------------------------------------------------------------------
process.env.TZ = 'UTC'
import { setSupabaseClient } from '../src/lib/supabase'
import { FakeDb, installMemoryStorage } from './sim-users/fake-db'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) }
}

const db = new FakeDb()
setSupabaseClient(db.client() as never)
installMemoryStorage()

const { stepsEarned, resumeAfterDeloadKg, cardLoadFor, getDoubleProgressionRecommendation, tooEasyMove } = await import('../src/lib/progression-engine')
const { getExerciseId, getExerciseEntry } = await import('../src/lib/exercise-db')
const { getLoadIncrementKg, categorize, smallestStepKg } = await import('../src/lib/load-prescription')
const { EFFORT_RPE } = await import('../src/lib/lift-effort')

const base = { lastWeightKg: 100, stepKg: 2.5, reps: [10, 10, 10], low: 8, high: 10, todayHigh: 10, effort: null, exposures: 5, lowerBodyCompound: false, noCatchUp: false, toppedTwiceSilent: false } as const

console.log('\n[1] Step 3, the rule (stepsEarned)')
const twice = stepsEarned({ ...base, toppedTwiceSilent: true })
check('1a. every set at the top two sessions running, no effort answer, past the catch-up window: TWO steps', twice.steps === 2 && twice.why === 'top_twice', twice)
check('1b. ...once is still one step', stepsEarned({ ...base }).steps === 1)
check('1c. ...an effort answer given ("About right") is not silence: one step', stepsEarned({ ...base, effort: 'right', toppedTwiceSilent: true }).steps === 1)
check('1d. ...barred from catching up (noCatchUp): one step', stepsEarned({ ...base, toppedTwiceSilent: true, noCatchUp: true }).steps === 1)
check('1e. ...inside one session\'s cap: a 4 kg step on 60 kg (6.7%, over 5%) stays one step', stepsEarned({ ...base, lastWeightKg: 60, stepKg: 4, toppedTwiceSilent: true }).steps === 1)
check('1f. ...and a small load still goes reps first (2 kg on 20 kg)', stepsEarned({ ...base, lastWeightKg: 20, stepKg: 2, smallestStepKg: 2, toppedTwiceSilent: true }).why === 'reps_first')

console.log('\n[2] Step 3, through the engine (two silent sessions at the top, the session\'s own range)')
const BENCH = 'Barbell Bench Press'
const id = getExerciseId(BENCH)
const rows = db.table('exercise_set_logs')
const log = (name: string, date: string, sets: [number, number][], felt?: 'easy' | 'right' | 'hard') => sets.map(([kg, reps], i) => ({
  user_id: 'p1', date, exercise_id: getExerciseId(name), exercise_name: name, set_number: i + 1, weight_kg: kg, reps_completed: reps,
  is_bodyweight: false, is_warmup: false, drop_index: 0, unit: 'reps', added_load_kg: null, session_id: `s-${name}-${date}`,
  rpe: felt && i === sets.length - 1 ? EFFORT_RPE[felt] : null, completed_at: `${date}T10:00:00Z`,
}))
const ranges: Record<string, [number, number]> = {}
const advanced = { experience: 'advanced', flaggedJoints: [] as string[], otherInjury: false, pregnant: false, healthKnown: true }
const ask = (who: Record<string, unknown> = advanced, name = BENCH, high = 10, low = 8) => getDoubleProgressionRecommendation('p1', name, '2026-10-20', high,
  { repRangeLow: low, prescribedSets: 3, rangeOn: d => ranges[d] ?? null, ...who })
const history = (prior: [number, number][], priorFelt?: 'right') => {
  rows.length = 0
  // Four earlier sessions (past the catch-up window), then the session before last and the last.
  for (const d of ['2026-09-21', '2026-09-28', '2026-10-01', '2026-10-05']) rows.push(...log(BENCH, d, [[90, 9], [90, 9], [90, 8]]))
  rows.push(...log(BENCH, '2026-10-12', prior, priorFelt))
  rows.push(...log(BENCH, '2026-10-16', [[100, 10], [100, 10], [100, 10]]))
}
history([[97.5, 10], [97.5, 10], [97.5, 10]])
const silent = await ask()
check('2a. 97.5 x 10,10,10 then 100 x 10,10,10 on an 8-10, no answers: two steps, 105 (was one: 102.5)', silent?.weightKg === 105 && silent.didProgress, silent)
check('2b. ...and the card says why, in the app\'s words', silent?.note === 'Hit 10 reps on every set two sessions running, so two steps: up to 105kg. Reps reset toward the bottom of the range.', silent?.note)
history([[97.5, 10], [97.5, 10], [97.5, 9]])
check('2c. the session before one rep short: one step (102.5)', (await ask())?.weightKg === 102.5)
history([[97.5, 10], [97.5, 10], [97.5, 10]], 'right')
check('2d. the session before answered "About right": one step (an answer is not silence)', (await ask())?.weightKg === 102.5)
history([[102.5, 10], [102.5, 10], [102.5, 10]])
check('2e. the session before was HEAVIER than the last: one step (not two running at the top of the climb)', (await ask())?.weightKg === 102.5)
history([[97.5, 8], [97.5, 8], [97.5, 8]])
ranges['2026-10-12'] = [6, 8]
check('2f. the session before at the top of ITS OWN range (8 on a 6-8): two steps', (await ask())?.weightKg === 105)
delete ranges['2026-10-12']
history([[97.5, 10], [97.5, 10], [97.5, 10]])
const barred: [string, Record<string, unknown>][] = [
  ['a beginner', { ...advanced, experience: 'beginner' }],
  ['a flagged shoulder', { ...advanced, flaggedJoints: ['shoulder'] }],
  ['"Other" on the injuries list', { ...advanced, otherInjury: true }],
  ['pregnant', { ...advanced, pregnant: true }],
  ['a level not known', { ...advanced, experience: null }],
  ['an injuries list not known', { ...advanced, flaggedJoints: undefined }],
  ['a health list not read', { ...advanced, healthKnown: false }],
]
for (const [who, ctx] of barred) check(`2g. ...one step for ${who}`, (await ask(ctx))?.weightKg === 102.5, (await ask(ctx))?.weightKg)
// A novice's spinal lift: the deadlift, 140 -> 145 one step.
const DL = 'Deadlifts'
rows.length = 0
for (const d of ['2026-09-21', '2026-09-28', '2026-10-01', '2026-10-05']) rows.push(...log(DL, d, [[130, 8], [130, 8], [130, 8]]))
rows.push(...log(DL, '2026-10-12', [[135, 10], [135, 10], [135, 10]]))
rows.push(...log(DL, '2026-10-16', [[140, 10], [140, 10], [140, 10]]))
const dlStep = getLoadIncrementKg(getExerciseEntry(DL)!, categorize(getExerciseEntry(DL)!), 140)
const dlNovice = await ask({ ...advanced, experience: 'novice' }, DL)
const dlInter = await ask({ ...advanced, experience: 'intermediate' }, DL)
check('2h. a novice\'s deadlift (spinal): one step; an intermediate\'s: two, inside 10%', dlNovice?.weightKg === 140 + dlStep && dlInter?.weightKg === 140 + 2 * dlStep && 2 * dlStep <= 14, { dlStep, novice: dlNovice?.weightKg, inter: dlInter?.weightKg })

console.log('\n[3] Defect 1: a 50-62 kg stack reads the smallest real step, not the 5 kg its percentage rounds to')
const ROW = 'Seated Cable Row'
const rowEntry = getExerciseEntry(ROW)!
const inc55 = getLoadIncrementKg(rowEntry, categorize(rowEntry), 55)
const inc45 = getLoadIncrementKg(rowEntry, categorize(rowEntry), 45)
check('3a. harness: the stack\'s percentage step is 5 kg at 55 and 2.5 kg at 45 (the defect\'s shape), its smallest 2.5', inc55 === 5 && inc45 === 2.5 && smallestStepKg(rowEntry) === 2.5, { inc55, inc45, smallest: smallestStepKg(rowEntry) })
const beginner = { experience: 'beginner', flaggedJoints: [] as string[], otherInjury: false, pregnant: false }
check('3b. "Too easy" (barred) on a 55 kg stack steps, as on a 45 kg one (was reps first at 55)', tooEasyMove(55, ROW, beginner) === 'step' && tooEasyMove(45, ROW, beginner) === 'step', { at55: tooEasyMove(55, ROW, beginner), at45: tooEasyMove(45, ROW, beginner) })
rows.length = 0
for (const d of ['2026-09-21', '2026-09-28', '2026-10-01', '2026-10-05']) rows.push(...log(ROW, d, [[50, 10], [50, 10], [50, 10]]))
rows.push(...log(ROW, '2026-10-16', [[55, 12], [55, 12], [55, 12]]))
const row55 = await ask(advanced, ROW, 12, 10)
check('3c. every set at the top on a 55 kg stack: the weight goes up (was "same 55kg, reps first")', (row55?.weightKg ?? 0) > 55 && row55?.repsTarget == null, row55)
check('3d. ...a 20 kg dumbbell (2 kg a hand, 10%) is still a small load: reps first', tooEasyMove(20, 'Dumbbell Bench Press', beginner) === 'reps_first')

console.log('\n[4] Defect 2: the top on every set never gives less than one rep short')
const plan = { printedKg: 22, printedThenKg: 20, todayIsDeload: false, lastWasDeload: false }
const DBP = 'Dumbbell Bench Press'
const topAll = cardLoadFor({ weightKg: 20, lastWeightKg: 20, didProgress: false, effort: null, fellShort: false, repsTarget: 12, note: 'Same 20kg: reps first.' } as never, plan, DBP)
const oneShort = cardLoadFor({ weightKg: 20, lastWeightKg: 20, didProgress: false, effort: null, fellShort: false, note: 'Held.' } as never, plan, DBP)
check('4a. one rep short, plan\'s next number 22: 22 (as before)', oneShort.weightKg === 22, oneShort)
check('4b. every set at the top (reps first), plan\'s next number 22: 22, never less than one short (was 20)', topAll.weightKg === 22 && topAll.repsTarget == null && topAll.weightKg >= oneShort.weightKg, topAll)
const barredEasy = cardLoadFor({ weightKg: 20, lastWeightKg: 20, didProgress: false, effort: 'easy', fellShort: false, repsTarget: 12, note: 'Too easy last time, but… reps first.' } as never, plan, DBP)
check('4c. "Too easy" for a lifter barred from catching up keeps its reps first (the lead\'s R5b, unchanged)', barredEasy.weightKg === 20 && barredEasy.repsTarget === 12, barredEasy)

console.log('\n[5] Defect 3: a pre-11 Dec tick at the range\'s bottom follows the plan (pinned, no change)')
const ticked = cardLoadFor({ weightKg: 60, lastWeightKg: 60, didProgress: false, effort: null, fellShort: false, note: 'Same 60kg next time.' } as never, { printedKg: 62.5, printedThenKg: 60, todayIsDeload: false, lastWasDeload: false }, BENCH)
check('5a. 60 x 8,8,8 on an 8-10 (a tick before 11 Dec), plan 62.5 this week: 62.5, done as planned', ticked.weightKg === 62.5 && /done as planned/.test(ticked.note), ticked)

console.log('\n[6] Defect 4: no effort answer is done as prescribed, never nothing left in the tank')
const under = { ...base, reps: [10, 10, 10], todayHigh: 4 }
const nullUnder = stepsEarned({ ...under, effort: null })
const rightUnder = stepsEarned({ ...under, effort: 'right' })
check('6a. the under-loading reading: no answer reads as "About right" (2 in reserve): two steps (was one)', nullUnder.steps === 2 && nullUnder.why === 'under' && rightUnder.steps === 2, { nullUnder, rightUnder })
const deload = (effort: 'hard' | 'right' | null) => resumeAfterDeloadKg({ sets: [{ kg: 100, reps: 10 }, { kg: 100, reps: 10 }, { kg: 100, reps: 10 }], low: 8, high: 10, effort, prescribedSets: 3 }, [10, 12], 2.5, kg => Math.round(kg / 2.5) * 2.5, { lowerBodyCompound: false, noCatchUp: false })
check('6b. after a deload into a new range (10-12): no answer carries as "About right", 95 (was 90, read as 0 in reserve)', deload(null) === 95 && deload('right') === 95, { none: deload(null), right: deload('right') })
check('6c. ..."Too hard" still reads nothing left: 90', deload('hard') === 90, deload('hard'))

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.log(`${failures} check(s) FAILED`); process.exit(1) }
console.log('test:ticker-steps PASSED')
