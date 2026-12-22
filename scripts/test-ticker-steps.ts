// ---------------------------------------------------------------------------
// THE TICKER AND THE FOUR SMALL DEFECTS (weekly progression steps 3 and 6, docs/plans/weekly-progression.md; W5,
// 19 Dec 2026; CSCS, the builder's, the basis in BACKLOG "WEIGHTS THAT GO UP, W5").
//
// Step 3, REVISED BY HIS PLAYBOOK OF 19 DEC 2026 (W6): a lift that looked CLEARLY too easy (every prescribed set at the
//   top two sessions running with no effort answer, or 3+ reps over the top on the last set) no longer jumps two steps
//   unasked: the card ASKS "That looked easy last time. Go up X kg or Y kg today?" (one normal step or two, both inside
//   one session's cap: 10% a lower-body compound, 5% anything else) and shows one step until he answers (two where his
//   11 Dec "2 steps past the top +2" already earned them). Never for a lifter barred from catching up (a beginner, a
//   novice's spinal lift, a flagged joint, "Other", pregnancy, a health condition, a level, injuries or health list not
//   known): one step, no question.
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

const { stepsEarned, resumeAfterDeloadKg, cardLoadFor, getDoubleProgressionRecommendation, tooEasyMove, easyAskQuestion } = await import('../src/lib/progression-engine')
const { getExerciseId, getExerciseEntry } = await import('../src/lib/exercise-db')
const { getLoadIncrementKg, categorize, smallestStepKg } = await import('../src/lib/load-prescription')
const { EFFORT_RPE } = await import('../src/lib/lift-effort')

const base = { lastWeightKg: 100, stepKg: 2.5, reps: [10, 10, 10], low: 8, high: 10, todayHigh: 10, effort: null, exposures: 5, lowerBodyCompound: false, noCatchUp: false } as const

console.log('\n[1] The rule (stepsEarned): no silent two steps for the ticker any more (the card asks instead)')
check('1a. every set at the top, no answer, past the catch-up window: one step from the rule itself', stepsEarned({ ...base }).steps === 1)
check('1b. ...barred from catching up (noCatchUp): one step', stepsEarned({ ...base, noCatchUp: true }).steps === 1)
check('1c. ...and a small load goes by reps first, not by this rule (2 kg on 20 kg)', (await import('../src/lib/progression-engine')).isSmallLoad(20, 'Dumbbell Bench Press'))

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
check('2a. 97.5 x 10,10,10 then 100 x 10,10,10 on an 8-10, no answers: the card ASKS, one step shown (102.5; W5 jumped to 105 unasked)', silent?.weightKg === 102.5 && silent.didProgress && silent.easyAsk?.smallKg === 102.5 && silent.easyAsk?.largeKg === 105 && silent.easyAsk?.why === 'top_twice', silent)
check('2b. ...the question and the line, in the app\'s words', easyAskQuestion(silent?.easyAsk ?? { smallStepKg: 0, largeStepKg: 0 }) === 'That looked easy last time. Go up 2.5 kg or 5 kg today?' && silent?.note === 'Every set at 10 reps two sessions running: pick your step below.', [silent?.note, silent?.easyAsk && easyAskQuestion(silent.easyAsk)])
history([[97.5, 10], [97.5, 10], [97.5, 9]])
const shortBefore = await ask()
check('2c. the session before one rep short: one step (102.5), no question', shortBefore?.weightKg === 102.5 && shortBefore.easyAsk == null, shortBefore)
history([[97.5, 10], [97.5, 10], [97.5, 10]], 'right')
check('2d. the session before answered "About right": one step, no question (an answer is not silence)', (await ask())?.easyAsk == null && (await ask())?.weightKg === 102.5)
history([[102.5, 10], [102.5, 10], [102.5, 10]])
check('2e. the session before was HEAVIER than the last: one step, no question', (await ask())?.easyAsk == null && (await ask())?.weightKg === 102.5)
history([[97.5, 8], [97.5, 8], [97.5, 8]])
ranges['2026-10-12'] = [6, 8]
check('2f. the session before at the top of ITS OWN range (8 on a 6-8): the question', (await ask())?.easyAsk?.largeKg === 105)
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
  ['a health condition (item 11)', { ...advanced, healthCondition: true }],
]
for (const [who, ctx] of barred) { const r = await ask(ctx); check(`2g. ...one step, no question, for ${who}`, r?.weightKg === 102.5 && r.easyAsk == null, r) }
// A novice's spinal lift: the deadlift, 140 -> 145 one step.
const DL = 'Deadlifts'
rows.length = 0
for (const d of ['2026-09-21', '2026-09-28', '2026-10-01', '2026-10-05']) rows.push(...log(DL, d, [[130, 8], [130, 8], [130, 8]]))
rows.push(...log(DL, '2026-10-12', [[135, 10], [135, 10], [135, 10]]))
rows.push(...log(DL, '2026-10-16', [[140, 10], [140, 10], [140, 10]]))
const dlStep = getLoadIncrementKg(getExerciseEntry(DL)!, categorize(getExerciseEntry(DL)!), 140)
const dlNovice = await ask({ ...advanced, experience: 'novice' }, DL)
const dlInter = await ask({ ...advanced, experience: 'intermediate' }, DL)
check('2h. a novice\'s deadlift (spinal): one step, no question; an intermediate\'s: asked one step or two, the two inside 10%', dlNovice?.weightKg === 140 + dlStep && dlNovice.easyAsk == null && dlInter?.easyAsk?.smallKg === 140 + dlStep && dlInter.easyAsk.largeKg === 140 + 2 * dlStep && 2 * dlStep <= 14, { dlStep, novice: dlNovice, inter: dlInter?.easyAsk })

console.log('\n[2b] The question, playbook (W6): 3+ over the top on the last set; across 3+ sessions; a lower-body lift against its cap')
// 3+ over the top on the LAST set (the lead's definition): 100 x 10, 10, 13 on 8-10.
rows.length = 0
for (const d of ['2026-09-21', '2026-09-28', '2026-10-01', '2026-10-05']) rows.push(...log(BENCH, d, [[90, 9], [90, 9], [90, 8]]))
rows.push(...log(BENCH, '2026-10-16', [[100, 10], [100, 10], [100, 13]]))
const plus3 = await ask()
check('2i. 3 over the top on the last set: asked, shown at the two steps his 11 Dec "2 past the top" already earns (105)', plus3?.easyAsk?.why === 'past_top' && plus3.weightKg === 105 && plus3.easyAsk.smallKg === 102.5 && plus3.easyAsk.largeKg === 105, plus3)
rows.length = 0
for (const d of ['2026-09-21', '2026-09-28', '2026-10-01', '2026-10-05']) rows.push(...log(BENCH, d, [[90, 9], [90, 9], [90, 8]]))
rows.push(...log(BENCH, '2026-10-16', [[100, 12], [100, 10], [100, 10]]))
const firstSet = await ask()
check('2j. 2 over on the first set only (not the last, not 3+): no question (two steps automatic, his 11 Dec ruling)', firstSet?.easyAsk == null && firstSet?.weightKg === 105, firstSet)
// Exactly 2 over on the LAST set (not 3): his 11 Dec two steps, automatic, no question.
rows.length = 0
for (const d of ['2026-09-21', '2026-09-28', '2026-10-01', '2026-10-05']) rows.push(...log(BENCH, d, [[90, 9], [90, 9], [90, 8]]))
rows.push(...log(BENCH, '2026-10-16', [[100, 10], [100, 10], [100, 12]]))
const plus2 = await ask()
check('2j2. exactly 2 over on the last set: two steps automatic (105), no question', plus2?.easyAsk == null && plus2?.weightKg === 105, plus2)
// 3 over on the FIRST set, the last at the top: the lead's definition reads the LAST set, so no question.
rows.length = 0
for (const d of ['2026-09-21', '2026-09-28', '2026-10-01', '2026-10-05']) rows.push(...log(BENCH, d, [[90, 9], [90, 9], [90, 8]]))
rows.push(...log(BENCH, '2026-10-16', [[100, 13], [100, 10], [100, 10]]))
const first3 = await ask()
check('2j3. 3 over on the first set only, the last at the top: no question (the last set decides)', first3?.easyAsk == null, first3)
// Far past the top on every set (outgrown) is clearly too easy too: the question replaces the silent bigger jump.
rows.length = 0
for (const d of ['2026-09-21', '2026-09-28', '2026-10-01', '2026-10-05']) rows.push(...log(BENCH, d, [[90, 9], [90, 9], [90, 8]]))
rows.push(...log(BENCH, '2026-10-16', [[100, 16], [100, 16], [100, 16]]))
const outgrown = await ask()
check('2k. 16, 16, 16 on an 8-10: asked, never more than two steps unasked (the outgrown jump is now his to choose)', outgrown?.easyAsk != null && outgrown.weightKg <= 105 && outgrown.easyAsk.largeKg <= 105, outgrown)
// Across three sessions: each silent top-twice session asks again from where he is (a coach asks every time it looks easy).
rows.length = 0
for (const d of ['2026-09-21', '2026-09-28', '2026-10-01']) rows.push(...log(BENCH, d, [[90, 9], [90, 9], [90, 8]]))
rows.push(...log(BENCH, '2026-10-05', [[95, 10], [95, 10], [95, 10]]))
rows.push(...log(BENCH, '2026-10-12', [[97.5, 10], [97.5, 10], [97.5, 10]]))
rows.push(...log(BENCH, '2026-10-16', [[100, 10], [100, 10], [100, 10]]))
const third = await ask()
check('2l. three silent tops running (95, 97.5, 100): still asked from the last weight, one step shown', third?.easyAsk?.smallKg === 102.5 && third.easyAsk.largeKg === 105 && third.weightKg === 102.5, third)
// A lower-body lift: the squat's step against its 10% cap (two steps of a 5 kg increment on 60 kg is 16%: capped).
const SQ = 'Barbell Squats'
const sqEntry = getExerciseEntry(SQ)!
rows.length = 0
for (const d of ['2026-09-21', '2026-09-28', '2026-10-01', '2026-10-05']) rows.push(...log(SQ, d, [[55, 9], [55, 9], [55, 8]]))
rows.push(...log(SQ, '2026-10-12', [[57.5, 10], [57.5, 10], [57.5, 10]]))
rows.push(...log(SQ, '2026-10-16', [[60, 10], [60, 10], [60, 10]]))
const sqInc = getLoadIncrementKg(sqEntry, categorize(sqEntry), 60)
const sq = await ask(advanced, SQ)
check(`2m. a squat at 60 (increment ${sqInc}): asked 62.5 or 65, both inside its 10% (66)`, sqInc === 2.5 && sq?.easyAsk?.smallKg === 62.5 && sq.easyAsk.largeKg === 65 && sq.weightKg === 62.5, { sqInc, sq })
// Where two steps would pass the 10% cap (a leg press at 100 moves in 10s: 120 is 20%), there is no second option: one step.
const LP = 'Leg Press'
rows.length = 0
for (const d of ['2026-09-21', '2026-09-28', '2026-10-01', '2026-10-05']) rows.push(...log(LP, d, [[90, 9], [90, 9], [90, 8]]))
rows.push(...log(LP, '2026-10-12', [[95, 10], [95, 10], [95, 10]]))
rows.push(...log(LP, '2026-10-16', [[100, 10], [100, 10], [100, 10]]))
const lp = await ask(advanced, LP)
check('2m2. a leg press at 100 (10 kg steps, 10% is 10): one step (110), no question, never 120', lp?.weightKg === 110 && lp.easyAsk == null, lp)
rows.length = 0
for (const d of ['2026-09-21', '2026-09-28', '2026-10-01', '2026-10-05']) rows.push(...log(SQ, d, [[110, 9], [110, 9], [110, 8]]))
rows.push(...log(SQ, '2026-10-12', [[117.5, 10], [117.5, 10], [117.5, 10]]))
rows.push(...log(SQ, '2026-10-16', [[120, 10], [120, 10], [120, 10]]))
const sqInc120 = getLoadIncrementKg(sqEntry, categorize(sqEntry), 120)
const sq120 = await ask(advanced, SQ)
check(`2n. a squat at 120 (increment ${sqInc120}): asked one step or two, the larger inside 10% (132)`, sq120?.easyAsk?.smallKg === 120 + sqInc120 && sq120.easyAsk.largeKg === 120 + 2 * sqInc120 && sq120.easyAsk.largeKg <= 132, sq120)
// His answer on the card: one of the two, only while the card still asks.
const { withEasySteps } = await import('../src/lib/todays-card-weights')
const notes = { [BENCH]: { note: '', didProgress: true, easyAsk: silent?.easyAsk ?? { smallKg: 102.5, largeKg: 105, smallStepKg: 2.5, largeStepKg: 5, why: 'top_twice' as const } } }
check('2o. his pick becomes today\'s weight (105 picked)', withEasySteps({ [BENCH]: 102.5 }, notes, { [BENCH]: 105 })[BENCH] === 105)
check('2p. ...a pick that is neither answer, or for a lift the card no longer asks about, is ignored', withEasySteps({ [BENCH]: 102.5 }, notes, { [BENCH]: 110 })[BENCH] === 102.5 && withEasySteps({ [BENCH]: 102.5 }, {}, { [BENCH]: 105 })[BENCH] === 102.5)
// The card keeps the question through the plan's number unless that number already reaches the larger step.
const keep = cardLoadFor({ weightKg: 102.5, lastWeightKg: 100, didProgress: true, effort: null, fellShort: false, note: '', easyAsk: { smallKg: 102.5, largeKg: 105, smallStepKg: 2.5, largeStepKg: 5, why: 'top_twice' } }, { printedKg: 104, printedThenKg: 100, todayIsDeload: false, lastWasDeload: false, move: { lowerBodyCompound: false, noCatchUp: false } }, BENCH)
check('2q. the card carries the question when the plan\'s own number (104) is under the larger step', keep.easyAsk?.largeKg === 105 && keep.weightKg === 104, keep)
const reach = cardLoadFor({ weightKg: 102.5, lastWeightKg: 100, didProgress: true, effort: null, fellShort: false, note: '', easyAsk: { smallKg: 102.5, largeKg: 105, smallStepKg: 2.5, largeStepKg: 5, why: 'top_twice' } }, { printedKg: 105, printedThenKg: 100, todayIsDeload: false, lastWasDeload: false, move: { lowerBodyCompound: false, noCatchUp: false } }, BENCH)
check('2r. ...and drops it where the plan\'s number already reaches the larger step (105: nothing left to ask)', reach.easyAsk == null && reach.weightKg === 105, reach)

console.log('\n[2s] The two answers as the row will show them (the lead\'s re-review of W6, item 2): the kit ceiling, "a hand"')
{
  const { todaysCardWeights } = await import('../src/lib/todays-card-weights')
  const { easyAskButton } = await import('../src/lib/easy-ask')
  const DB = 'Dumbbell Bench Press'
  // A minimalist home trainee whose heaviest dumbbell is 24 kg (his kit, stated).
  const home = { id: 'p1', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy',
    bmr: 1800, tdee: 2500, equipment_access: 'minimalist', injuries: [], health_conditions: [], training_style: 'bodybuilding', training_experience: 'intermediate',
    session_duration_preference: '45-60', workout_split_preference: 'ai_recommendation', max_dumbbell_kg: 24, training_days: ['Monday', 'Wednesday', 'Friday'] } as never
  const dayOf = (name: string, kg: number) => ({ day: 'Monday', focus: 'Push', exercises: [{ id: getExerciseId(name), name, sets: 3, reps: '8-10', rest: '90s', substitution: '', suggested_load_kg: kg, suggested_load: `~${kg}kg` }] }) as never
  const askFrom = (name: string, last: number, small: number, large: number) => ({
    lastSessionSets: async () => [],
    recommendation: async (_u: string, n: string) => (n === name ? { weightKg: small, lastWeightKg: last, didProgress: true, effort: null, fellShort: false, note: 'Every set at 10 reps two sessions running: pick your step below.', lastDate: '2026-10-12', easyAsk: { smallKg: small, largeKg: large, smallStepKg: Math.round((small - last) * 100) / 100, largeStepKg: Math.round((large - last) * 100) / 100, why: 'top_twice' } } : null),
  }) as never
  const cardOf = (name: string, kg: number, last: number, small: number, large: number, profile = home) => todaysCardWeights({ profileId: 'p1', today: '2026-10-19', liveWeek: 3, workout: dayOf(name, kg), liveWeekPlan: [dayOf(name, kg)], mesocycle: null, planCreatedAt: null, currentWeek: { week_number: 3, days: [] } as never, profile, layoff: { band: 'none' } as never }, askFrom(name, last, small, large))
  // 20 a hand last time; 22 or 24: both inside his 24, asked as they are, "a hand".
  const a = await cardOf(DB, 20, 20, 22, 24)
  const askA = a.notes[DB]?.easyAsk
  check('2s. both answers under his 24 kg dumbbells: asked as worked out, 22 or 24', askA?.smallKg === 22 && askA.largeKg === 24, askA)
  check('2t. ...a dumbbell lift\'s question and buttons say "a hand"', !!askA && easyAskQuestion(askA) === 'That looked easy last time. Go up 2 kg or 4 kg a hand today?' && easyAskButton(askA.largeStepKg, askA.largeKg, askA.perHand) === '+4 kg (24 kg a hand)', askA && [easyAskQuestion(askA), easyAskButton(askA.largeStepKg, askA.largeKg, askA.perHand)])
  // 22 last time; 24 or 26: 26 is past his 24, so the larger button would name a weight the row clamps.
  const b = await cardOf(DB, 22, 20, 22, 26)
  const askB = b.notes[DB]?.easyAsk
  check('2u. 22 or 26 with a 24 kg limit: the larger answer names the 24 the row will show (+4 kg)', askB?.smallKg === 22 && askB.largeKg === 24 && askB.largeStepKg === 4, askB)
  // 22 last time; 24 or 26 with the 24 limit: 24 and 24, no choice, so no question; the line says the weight.
  const c = await cardOf(DB, 22, 22, 24, 26)
  check('2v. 24 or 26 with a 24 kg limit: both land on 24, so no question', c.notes[DB]?.easyAsk == null && c.loads[DB] === 24, { note: c.notes[DB], load: c.loads[DB] })
  check('2w. ...and the line names the weight, never "pick your step"', c.notes[DB]?.note === 'Every set at 10 reps two sessions running: up to 24 kg a hand today, the heaviest you have.', c.notes[DB]?.note)
  // A barbell lift has no "a hand".
  const bar = await cardOf(BENCH, 100, 100, 102.5, 105, { ...(home as object), equipment_access: 'full_gym', max_dumbbell_kg: null } as never)
  const askBar = bar.notes[BENCH]?.easyAsk
  const rowSrc = (await import('node:fs')).readFileSync('src/components/exercise/ExerciseRow.tsx', 'utf8')
  check('2y. the card\'s buttons are drawn by the same label (easyAskButton, with "a hand"), never their own text', /\{easyAskButton\(o\.step, o\.kg, easyAsk\.perHand\)\}/.test(rowSrc) && !/\+\{o\.step\} kg/.test(rowSrc))
  check('2x. a barbell lift is asked without "a hand"', !!askBar && !askBar.perHand && easyAskQuestion(askBar) === 'That looked easy last time. Go up 2.5 kg or 5 kg today?', askBar)
}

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
// RE-ANCHORED 22 Dec 2026 (docs/plans/weights-that-rise.md): on a small load the named number is the whole rule, for every
// answer, so the plan's printed step no longer overrides it. The property ("a session at the top never gets less than one
// a rep short") is asked of the engine, both sessions through it.
check('4b. a small load with its number named stays at it, whatever the plan printed next', topAll.weightKg === 20 && topAll.repsTarget === 12, topAll)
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
