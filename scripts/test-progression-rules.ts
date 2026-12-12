// ---------------------------------------------------------------------------
// THE WEIGHT AFTER LOGGING (Builder B4, 11 Dec 2026; docs/plans/load-session-fixes.md Part 1, the audit's L1-L8).
// Asks the rules rather than reading them: stepsEarned (L3), resumeAfterDeloadKg and cardLoadFor (L1, L8),
// tickedRepsFor (L4), withRepsTarget (the small-load rule on the row), the engine against each session's own range
// (L5) and the block offer reading the last block's LOADING sessions (L6), the last two through the app's real readers
// on the simulator's fake database. The week-2 price (L7) is test:testing-week-both-ways §5.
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

const { stepsEarned, resumeAfterDeloadKg, cardLoadFor, getDoubleProgressionRecommendation } = await import('../src/lib/progression-engine')
const { tickedRepsFor } = await import('../src/lib/set-row')
const { withRepsTarget } = await import('../src/lib/todays-card-weights')
const { checkForBeatTargetOffer } = await import('../src/lib/beat-target-offer')
const { getExerciseId } = await import('../src/lib/exercise-db')
const { EFFORT_RPE } = await import('../src/lib/lift-effort')
import type { MesocycleWeek } from '../src/lib/types'

const base = { lastWeightKg: 100, stepKg: 2.5, reps: [10, 10, 10], low: 8, high: 10, todayHigh: 10, effort: null, exposures: 5, lowerBodyCompound: false, noCatchUp: false } as const

console.log('\n[1] How far a session at the top moves the weight (L3, stepsEarned)')
check('1a. every set at the top, past the first three sessions: one step', stepsEarned({ ...base }).steps === 1)
check('1b. any set two past the top: two steps', stepsEarned({ ...base, reps: [12, 10, 10] }).steps === 2 && stepsEarned({ ...base, reps: [12, 10, 10] }).why === 'past_top')
check('1c. one past the top is still one step', stepsEarned({ ...base, reps: [11, 11, 11] }).steps === 1)
check('1d. catch-up: two steps within a lift\'s first three sessions', stepsEarned({ ...base, exposures: 3 }).steps === 2 && stepsEarned({ ...base, exposures: 3 }).why === 'catch_up')
check('1e. ...and one at the fourth', stepsEarned({ ...base, exposures: 4 }).steps === 1)
const under = stepsEarned({ ...base, reps: [11, 11, 11], effort: 'right', todayHigh: 4 })
check('1f. catch-up when the sets say the weight is more than 15% under today\'s top with 2 in reserve', under.steps === 2 && under.why === 'under', under)
check('1g. ...and not at 15% or less', stepsEarned({ ...base, reps: [10, 10, 10], effort: 'right', todayHigh: 10 }).steps === 1)
check('1h. no catch-up for a beginner, a spinal lift early on, or a flagged joint (noCatchUp): one step, even past the top',
  stepsEarned({ ...base, exposures: 1, noCatchUp: true }).steps === 1 && stepsEarned({ ...base, reps: [13, 13, 13], noCatchUp: true }).steps === 1)
check('1i. the per-session cap: 5% on a 100 kg upper-body lift is two 2.5 kg steps, never three',
  stepsEarned({ ...base, stepKg: 2.5, reps: [13, 13, 13], exposures: 1 }).steps === 2 && stepsEarned({ ...base, stepKg: 2, reps: [13, 13, 13], exposures: 1 }).steps === 2)
check('1j. ...a 4 kg step on 60 kg (6.7%) is one step whatever the reps (5% cap, never below one)', stepsEarned({ ...base, lastWeightKg: 60, stepKg: 4, reps: [14, 14, 14], exposures: 1 }).steps === 1)
check('1k. ...and a lower-body compound may take 10%', stepsEarned({ ...base, lastWeightKg: 100, stepKg: 5, reps: [13, 13, 13], exposures: 1, lowerBodyCompound: true }).steps === 2
  && stepsEarned({ ...base, lastWeightKg: 100, stepKg: 5, reps: [13, 13, 13], exposures: 1, lowerBodyCompound: false }).steps === 1)
const small = stepsEarned({ ...base, lastWeightKg: 20, stepKg: 2, reps: [10, 10, 10] })
check('1l. the small-load rule: a 2 kg step on 20 kg (10%) is reps first, no step', small.steps === 0 && small.why === 'reps_first', small)
check('1m. ...until two past the top on every set, then one step', stepsEarned({ ...base, lastWeightKg: 20, stepKg: 2, reps: [12, 12, 12] }).steps === 1
  && stepsEarned({ ...base, lastWeightKg: 20, stepKg: 2, reps: [12, 12, 11] }).steps === 0)
check('1n. 8% exactly is not a small load', stepsEarned({ ...base, lastWeightKg: 25, stepKg: 2, reps: [10, 10, 10] }).why !== 'reps_first')

console.log('\n[2] Back from a deload: from what he lifted before it (L1)')
const plate = (kg: number) => Math.round(kg / 2.5) * 2.5
// WHO IS LIFTING (the lead's review S1/S2): an upper-body lift for someone who may catch up moves at most 5% a session;
// a lower-body compound 10%; a lifter barred (or not known) one step.
const UPPER = { lowerBodyCompound: false, noCatchUp: false }
const LOWER = { lowerBodyCompound: true, noCatchUp: false }
const BARRED = { lowerBodyCompound: true, noCatchUp: true }
const pre = { sets: [{ kg: 100, reps: 10 }, { kg: 100, reps: 10 }, { kg: 100, reps: 9 }], low: 8, high: 10, effort: null, printedThenKg: 95, prescribedSets: 3 }
check('2a. the same range, the session done: what he lifted plus one step', resumeAfterDeloadKg(pre, [8, 10], 2.5, plate, UPPER) === 102.5)
check('2b. ...a Hard session: what he lifted, no step', resumeAfterDeloadKg({ ...pre, effort: 'hard' }, [8, 10], 2.5, plate, UPPER) === 100)
check('2c. ...a set short of the range: no step', resumeAfterDeloadKg({ ...pre, sets: [...pre.sets, { kg: 100, reps: 6 }], prescribedSets: 4 }, [8, 10], 2.5, plate, UPPER) === 100)
const toFive = resumeAfterDeloadKg(pre, [4, 6], 2.5, plate, UPPER)
check('2d. a new block\'s heavier range: carried by the estimated max to its top with 2 in reserve (heavier than 100, never his max)', toFive === plate(100 * (1 + 10 / 30) / (1 + 8 / 30)) && toFive! > 100, toFive)
// THE REVIEW'S +22% (S2): 3 x 15 at 100 before a 3-5 block carried to about 122.5. One session's ceiling holds it.
const big = { ...pre, sets: [{ kg: 100, reps: 15 }, { kg: 100, reps: 15 }, { kg: 100, reps: 15 }], low: 12, high: 15 }
const bigUpper = resumeAfterDeloadKg(big, [3, 5], 2.5, plate, UPPER)
const bigLower = resumeAfterDeloadKg(big, [3, 5], 2.5, plate, LOWER)
const bigBarred = resumeAfterDeloadKg(big, [3, 5], 2.5, plate, BARRED)
check('2d2. a LARGE range change (15s to 3-5) never jumps +22%: 105 upper body, 110 a lower-body compound, one step barred',
  bigUpper === 105 && bigLower === 110 && bigBarred === 102.5 && plate(100 * 1.5 / (1 + 7 / 30)) > 120, { bigUpper, bigLower, bigBarred })
const toFifteen = resumeAfterDeloadKg(pre, [12, 15], 2.5, plate, UPPER)
check('2e. ...and a lighter range comes down (a set of ten is not copied into fifteens)', toFifteen! < 100, toFifteen)
const cut = { ...pre, sets: pre.sets.slice(0, 2), prescribedSets: 3 }
check('2e2. a session cut short before the deload holds (L8): 100 on the same range, and a heavier range is not carried up',
  resumeAfterDeloadKg(cut, [8, 10], 2.5, plate, UPPER) === 100 && resumeAfterDeloadKg(cut, [4, 6], 2.5, plate, UPPER) === 100)
const ctx = { printedKg: 90, printedThenKg: 95, todayIsDeload: false, lastWasDeload: true, todayRange: [8, 10] as [number, number], move: UPPER }
const rec = { weightKg: 70, lastWeightKg: 70, didProgress: false, note: '' }
const back = cardLoadFor(rec, { ...ctx, beforeDeload: pre }, 'Barbell Bench Press')
check('2f. the card resumes at 102.5, never the printed 90 (the old cap)', back.weightKg === 102.5 && /100kg before it/.test(back.note), back)
const keptUp = cardLoadFor(rec, { ...ctx, printedKg: 105, beforeDeload: pre }, 'Barbell Bench Press')
check('2g. the printed number wins where it is higher and he kept up with the plan', keptUp.weightKg === 105, keptUp)
const keptUpFar = cardLoadFor(rec, { ...ctx, printedKg: 110, beforeDeload: pre }, 'Barbell Bench Press')
check('2g2. ...but no further than one session moves it (110 printed, 105 the 5% ceiling from his 100)', keptUpFar.weightKg === 105, keptUpFar)
const keptUpCut = cardLoadFor(rec, { ...ctx, printedKg: 105, beforeDeload: cut }, 'Barbell Bench Press')
check('2g3. ...and never off a session cut short before the deload (L8): 100', keptUpCut.weightKg === 100, keptUpCut)
const noMove = cardLoadFor(rec, { ...ctx, move: undefined, printedKg: 105, beforeDeload: pre }, 'Barbell Bench Press')
check('2g4. with no lifter context the card moves one step at most (not known is no catch-up, S1)', noMove.weightKg === 102.5, noMove)
const behind = cardLoadFor(rec, { ...ctx, printedKg: 110, beforeDeload: { ...pre, printedThenKg: 105 } }, 'Barbell Bench Press')
check('2h. ...and not where he was under the plan before the deload', behind.weightKg === 102.5, behind)
const nothing = cardLoadFor(rec, { ...ctx, printedKg: 90 }, 'Barbell Bench Press')
check('2i. nothing before the deload to read: the old estimate from the deload\'s own weight', nothing.weightKg === 90, nothing)

console.log('\n[3] An unfinished session holds (L8)')
const short = cardLoadFor({ weightKg: 80, lastWeightKg: 80, didProgress: false, incomplete: true, note: 'Held at 80kg — last time stopped after 2 of 3 sets.' },
  { printedKg: 90, printedThenKg: 85, todayIsDeload: false, lastWasDeload: false }, 'Barbell Bench Press')
check('3a. under the plan: held at what he lifted, and said', short.weightKg === 80 && /stopped after 2 of 3/.test(short.note) && !short.didProgress, short)
const over = cardLoadFor({ weightKg: 95, lastWeightKg: 95, didProgress: false, incomplete: true, note: '' },
  { printedKg: 90, printedThenKg: 85, todayIsDeload: false, lastWasDeload: false }, 'Barbell Bench Press')
check('3b. over the plan: the plan, never a step off an unfinished session', over.weightKg === 90 && !over.didProgress, over)

console.log('\n[4] A ticked set logs the top of the range (L4), and the row shows a reps-first target')
check('4a. the top of a rep range', tickedRepsFor('9-11') === '11' && tickedRepsFor('6 - 8') === '8')
check('4b. a single count is itself; a time or distance keeps its first number', tickedRepsFor('8') === '8' && tickedRepsFor('30-45s') === '30' && tickedRepsFor('40m') === '40')
check('4c. nothing to take: empty (the save refuses)', tickedRepsFor('') === '' && tickedRepsFor('AMRAP') === '')
const row = { name: 'Dumbbell Lateral Raise', sets: 3, reps: '8-10', rest: '60s' } as never
check('4d. a reps-first target widens the row\'s range (8-10 -> 8-12), so a tick logs 12', (withRepsTarget(row, 12) as { reps: string }).reps === '8-12' && tickedRepsFor((withRepsTarget(row, 12) as { reps: string }).reps) === '12')
check('4e. ...never narrows it, and leaves a row with no target alone', (withRepsTarget(row, 9) as { reps: string }).reps === '8-10' && withRepsTarget(row, undefined) === row)

console.log('\n[5] Each session against the range ITS date prescribed (L5)')
const BENCH = 'Barbell Bench Press'
const id = getExerciseId(BENCH)
const log = (date: string, sets: [number, number][], felt?: 'easy' | 'right' | 'hard') => sets.map(([kg, reps], i) => ({
  user_id: 'p1', date, exercise_id: id, exercise_name: BENCH, set_number: i + 1, weight_kg: kg, reps_completed: reps,
  is_bodyweight: false, is_warmup: false, drop_index: 0, unit: 'reps', added_load_kg: null, session_id: `s-${date}`,
  rpe: felt && i === sets.length - 1 ? EFFORT_RPE[felt] : null, completed_at: `${date}T10:00:00Z`,
}))
const rows = db.table('exercise_set_logs')
const ranges: Record<string, [number, number]> = { '2026-10-05': [6, 8], '2026-10-12': [6, 8] }
const ask = async (today: string, todayRange: [number, number], who: { experience?: string | null; flaggedJoints?: string[] } = { experience: 'advanced', flaggedJoints: [] }) => getDoubleProgressionRecommendation('p1', BENCH, today, todayRange[1],
  { repRangeLow: todayRange[0], prescribedSets: 3, rangeOn: d => ranges[d] ?? null, ...who })
rows.push(...log('2026-10-05', [[100, 6], [100, 6], [100, 6]]))
const held = await ask('2026-10-14', [7, 9])
check('5a. 6, 6, 6 on a 6-8, with today\'s range raised to 7-9: done, not short (no "short of 7")', held?.fellShort === false && held.weightKg === 100 && !/short of/.test(held.note), held)
rows.push(...log('2026-10-12', [[100, 6], [100, 6], [100, 6]]))
const twice = await ask('2026-10-14', [7, 9])
check('5b. ...twice running is never "Hard two sessions running, so down"', twice?.weightKg === 100 && !/down to/.test(twice.note), twice)
rows.length = 0
rows.push(...log('2026-10-12', [[100, 6], [100, 6], [100, 6]], 'easy'))
const easy = await ask('2026-10-14', [7, 9])
check('5c. a raised range never overrides "Too easy": the search runs', easy?.findWeight === true && easy.weightKg > 100, easy)
rows.length = 0
rows.push(...log('2026-10-12', [[100, 8], [100, 8], [100, 8]]))
const top = await ask('2026-10-14', [7, 9])
check('5d. 8, 8, 8 on a 6-8 is the top of ITS range, in his first sessions on it: TWO steps (catch-up) to 105, though today reads 7-9', top?.didProgress === true && top.weightKg === 105, top)
const topBeginner = await ask('2026-10-14', [7, 9], { experience: 'beginner', flaggedJoints: [] })
const topUnknown = await ask('2026-10-14', [7, 9], {})
const topFlagged = await ask('2026-10-14', [7, 9], { experience: 'advanced', flaggedJoints: ['shoulder'] })
check('5d2. ...ONE step (102.5) for a beginner, a flagged shoulder, or a lifter whose level is not known (S1)',
  topBeginner?.weightKg === 102.5 && topUnknown?.weightKg === 102.5 && topFlagged?.weightKg === 102.5, { b: topBeginner?.weightKg, u: topUnknown?.weightKg, f: topFlagged?.weightKg })

console.log('\n[6] The block offer reads the last block\'s LOADING sessions (L6)')
{
  rows.length = 0
  db.table('pending_actions').length = 0
  const planCreatedAt = '2026-09-07T08:00:00Z'
  const slot = (kg: number) => ({ id, name: BENCH, sets: 3, reps: '8-10', rest: '120s', tier: 'tier_1_primary', suggested_load_kg: kg })
  const wk = (n: number, block: number, wib: number, deload: boolean, kg: number) => ({ week_number: n, block_number: block, week_in_block: wib, is_deload: deload, phase_label: 'Hypertrophy', days: [{ day: 'Monday', focus: 'Push', exercises: [slot(kg)] }] })
  const meso = [wk(1, 1, 1, false, 80), wk(2, 1, 2, false, 82.5), wk(3, 1, 3, false, 85), wk(4, 1, 4, true, 60), wk(5, 2, 1, false, 85), wk(6, 2, 2, false, 87.5), wk(7, 2, 3, false, 90), wk(8, 2, 4, true, 62.5)] as never
  rows.push(...log('2026-09-07', [[90, 10], [90, 10], [90, 10]]), ...log('2026-09-14', [[92.5, 10], [92.5, 10], [92.5, 10]]),
    ...log('2026-09-21', [[95, 10], [95, 10], [95, 10]]), ...log('2026-09-28', [[65, 10], [65, 10]]))
  const offer = await checkForBeatTargetOffer({ profileId: 'p1', mesocycle: meso, planCreatedAt, now: new Date('2026-10-05T12:00:00Z'), profile: { health_conditions: [] } as never })
  check('6a. block 2 opens with the offer: the last loading session (95 x 10), never the deload\'s 65', offer != null && offer.payload.liftedKg >= 95 && offer.payload.plannedKg === 85, offer?.payload)
  // H3 (the lead's review): from 28 weeks pregnant the block holds its weights, so nothing offers to raise it; the same
  // offer at 20 weeks still comes. And no profile to read is not known: no offer.
  db.table('pending_actions').length = 0
  const late = await checkForBeatTargetOffer({ profileId: 'p1', mesocycle: meso, planCreatedAt, now: new Date('2026-10-05T12:00:00Z'), profile: { health_conditions: ['pregnancy'], due_date: '2026-11-30' } as never })
  db.table('pending_actions').length = 0
  const early = await checkForBeatTargetOffer({ profileId: 'p1', mesocycle: meso, planCreatedAt, now: new Date('2026-10-05T12:00:00Z'), profile: { health_conditions: ['pregnancy'], due_date: '2027-02-20' } as never })
  db.table('pending_actions').length = 0
  const unknown = await checkForBeatTargetOffer({ profileId: 'p1', mesocycle: meso, planCreatedAt, now: new Date('2026-10-05T12:00:00Z'), profile: null })
  check('6b. from 28 weeks pregnant: no raise offer (32 weeks), at 20 weeks it still comes, and with no profile none', late === null && early != null && unknown === null, { late: !!late, early: !!early, unknown: !!unknown })
}

console.log('\n[7] Never above the range, and a bodyweight lift outgrown before a deload moves on (his Chin-Ups report, 11 Dec)')
{
  const { cappedAtPrescribedTop } = await import('../src/lib/set-row')
  check('7a. last time\'s 10 on a 6-8 offers 8, never 10', cappedAtPrescribedTop('10', '6-8') === '8')
  check('7b. ...a count inside the range stands; a time or an unranged label is left alone', cappedAtPrescribedTop('7', '6-8') === '7' && cappedAtPrescribedTop('60', '30-45s') === '60' && cappedAtPrescribedTop('10', '8') === '8')
  const { readFileSync } = await import('node:fs')
  const grid = readFileSync('src/components/exercise/SetGrid.tsx', 'utf8')
  const blank = grid.slice(grid.indexOf('const blankRepsFor = '), grid.indexOf('const drivingGhostFor = '))
  check('7c. the box, its tick, the Log set button and the watch read ONE capped rule (blankRepsFor caps last time)', /cappedAtPrescribedTop\(String\(ghost\.reps_completed\), prescribedReps\)/.test(blank) && /data-next-reps=\{[^}]*blankRepsFor\(ref\)/.test(grid))
  // THE CARD, through the real function: Chin-Ups 6-8 every week; 10, 10 in block 1's last loading week; the deload; today
  // block 2's first week. Today must move on (a belt offered or more reps), never "aim for 8" again.
  const { todaysCardWeights } = await import('../src/lib/todays-card-weights')
  rows.length = 0
  const CHIN = 'Chin-Ups'
  const cid = getExerciseId(CHIN)
  const created = '2026-09-07T08:00:00Z'
  const slot = { id: cid, name: CHIN, sets: 2, reps: '6-8', rest: '120s', tier: 'tier_2_secondary' }
  const wk = (n: number, deload: boolean) => ({ week_number: n, block_number: Math.ceil(n / 4), week_in_block: ((n - 1) % 4) + 1, is_deload: deload, phase_label: 'Hypertrophy', days: [{ day: 'Monday', focus: 'Pull', exercises: [{ ...slot }] }] })
  const meso = [1, 2, 3, 4, 5, 6, 7, 8].map(n => wk(n, n % 4 === 0)) as never as MesocycleWeek[]
  const bw = (date: string, reps: number[]) => reps.map((r, i) => ({ user_id: 'p1', date, exercise_id: cid, exercise_name: CHIN, set_number: i + 1, weight_kg: 0, reps_completed: r, is_bodyweight: true, is_warmup: false, drop_index: 0, unit: 'reps', added_load_kg: null, session_id: `s-${date}`, rpe: null, completed_at: `${date}T10:00:00Z` }))
  rows.push(...bw('2026-09-21', [10, 10]), ...bw('2026-09-28', [8, 8]))
  const prof = { id: 'p1', age: 36, gender: 'male', weight_kg: 84, training_experience: 'advanced', equipment_access: 'full_gym', injuries: [] } as never
  const card = await todaysCardWeights({ profileId: 'p1', today: '2026-10-05', liveWeek: 5, workout: meso[4].days[0], liveWeekPlan: meso[4].days, mesocycle: meso, planCreatedAt: created, currentWeek: meso[4], profile: prof, layoff: { band: 'none' } as never })
  const note = card.notes[CHIN]
  check('7d. after the deload, 10, 10 on a 6-8 the block before moves on: added weight offered or more reps, never the same 6-8', !!note && (note.bodyweight?.kind === 'add_load' || note.bodyweight?.kind === 'add_rep'), note)
  const novice = await todaysCardWeights({ profileId: 'p1', today: '2026-10-05', liveWeek: 5, workout: meso[4].days[0], liveWeekPlan: meso[4].days, mesocycle: meso, planCreatedAt: created, currentWeek: meso[4], profile: { ...(prof as object), training_experience: 'novice' } as never, layoff: { band: 'none' } as never })
  check('7e. ...with no added weight open (a novice), more reps, and the row\'s range widens to the target the line names', novice.notes[CHIN]?.bodyweight?.kind === 'add_rep' && (novice.notes[CHIN]?.repsTarget ?? 0) > 8, novice.notes[CHIN])
  rows.length = 0
  rows.push(...bw('2026-09-21', [7, 7]), ...bw('2026-09-28', [8, 8]))
  const under = await todaysCardWeights({ profileId: 'p1', today: '2026-10-05', liveWeek: 5, workout: meso[4].days[0], liveWeekPlan: meso[4].days, mesocycle: meso, planCreatedAt: created, currentWeek: meso[4], profile: prof, layoff: { band: 'none' } as never })
  check('7f. ...while an older block\'s session that did not reach today\'s top is still no history (not chased, no step)', !['add_load', 'add_rep', 'chase'].includes(under.notes[CHIN]?.bodyweight?.kind ?? '') && !/Last time 7/.test(under.notes[CHIN]?.note ?? ''), under.notes[CHIN])
}

console.log('\n[8] A never-logged lift priced from his other lifts (L2): above the plan only for someone who may catch up (H2)')
{
  const { todaysCardWeights } = await import('../src/lib/todays-card-weights')
  const { NO_LAYOFF } = await import('../src/lib/layoff')
  const TODAY = '2026-11-16', CREATED = '2026-11-02T08:00:00Z'
  const row = (name: string, kg: number, reps = '8-10') => ({ name, sets: 3, reps, rest: '90s', tier: 'tier_2_secondary', suggested_load_kg: kg, load_source: 'estimate' })
  // His two logged lifts sit 20% over what the plan printed for them; the third has never been logged.
  const dayOf = () => ({ day: 'Monday', focus: 'Legs', exercises: [row('Barbell Bench Press', 60, '6-8'), row('Dumbbell Shoulder Press', 20), row('Leg Extensions', 40, '10-12')] })
  const meso = [1, 2, 3].map(n => ({ week_number: n, block_number: 1, week_in_block: n, is_deload: false, phase_label: 'Hypertrophy', days: [dayOf()] }))
  const logged = (kg: number) => [1, 2, 3].map(i => ({ set_number: i, weight_kg: kg, reps_completed: 8, is_bodyweight: false, date: '2026-11-09' }))
  const lrows: Record<string, unknown[]> = { [getExerciseId('Barbell Bench Press')]: logged(72), [getExerciseId('Dumbbell Shoulder Press')]: logged(24) }
  const reads = { recommendation: async () => null, lastSessionSets: async (_p: string, lid: string) => lrows[lid] ?? [] }
  const price = async (who: Record<string, unknown>) => (await todaysCardWeights({ profileId: 'p1', today: TODAY, liveWeek: 3, workout: dayOf(), liveWeekPlan: [dayOf()], mesocycle: meso, planCreatedAt: CREATED, currentWeek: meso[2],
    profile: { id: 'p1', weight_kg: 80, gender: 'male', age: 35, equipment_access: 'full_gym', training_experience: 'intermediate', injuries: [], health_conditions: [], ...who }, layoff: NO_LAYOFF } as never, reads as never))
  const inter = await price({})
  const ext = inter.loads['Leg Extensions'] ?? 0
  check('8a. an intermediate with nothing flagged: above the printed 40, by no more than one session (5%)', ext > 40 && ext <= 42.5 && /other lifts compare/.test(inter.notes['Leg Extensions']?.note ?? ''), inter.loads)
  const atOrUnder = async (who: Record<string, unknown>) => { const r = await price(who); return { kg: r.loads['Leg Extensions'] ?? null, note: r.notes['Leg Extensions']?.note ?? '' } }
  const beginner = await atOrUnder({ training_experience: 'beginner' })
  const knee = await atOrUnder({ injuries: ['knees'] })
  const other = await atOrUnder({ injuries: ['my left hip clicks on stairs'] })
  const pregnant = await atOrUnder({ gender: 'female', health_conditions: ['pregnancy'], due_date: '2027-05-20' })
  const unknown = await atOrUnder({ training_experience: null })
  const all = { beginner, knee, other, pregnant, unknown }
  check('8b. never above the printed number for a beginner, a flagged knee, "Other", pregnancy or an unknown level',
    Object.values(all).every(x => x.kg != null && x.kg <= 40 && x.kg < ext), all)
  // F8 KEPT FOR THEM: no more than the testing week's price, which for a leg extension at this level is under the
  // printed 40, so his peers (who would read 40) do not set it. (When no testing price exists, the "barred: at most the
  // printed number" rule above is the only cap: that guard binds only then.)
  check('8b2. ...and for them F8 holds: the testing week\'s price (under the printed 40), not the peers\' 40',
    Object.values(all).every(x => x.kg != null && x.kg < 40), all)
  check('8c. ...and their note does not say "from how your other lifts compare" when the testing week\'s price set it',
    Object.values(all).filter(x => x.kg != null && x.kg < 40).every(x => !/other lifts compare/.test(x.note)), all)
  const late = await atOrUnder({ gender: 'female', health_conditions: ['pregnancy'], due_date: '2027-01-10' })
  check('8d. from 28 weeks pregnant a first exposure never goes over the printed plan (through the card)', late.kg == null || late.kg <= 40, late)
  // F2 (the lead's review of 8893e70): through the card a pregnant lifter is already barred, so the hold never sees a raised
  // number there. The hold itself, asked directly with numbers above the printed plan, as an eligible lifter's would be.
  const { holdForLatePregnancy } = await import('../src/lib/todays-card-weights')
  const hl: Record<string, number> = { 'Leg Extensions': 42.5, 'Barbell Bench Press': 66, 'Dumbbell Shoulder Press': 26 }
  const hn: Record<string, { note: string; didProgress: boolean }> = {}
  holdForLatePregnancy([['Leg Extensions', { kg: 42.5 }, 'first'], ['Barbell Bench Press', { kg: 66 }, 'related'], ['Dumbbell Shoulder Press', { lastWeightKg: 24 }, 'load']], dayOf().exercises, hl, hn)
  check('8d2. the 28-week hold itself brings a first exposure, a related price and a raised logged lift back to the printed or last number',
    hl['Leg Extensions'] === 40 && hl['Barbell Bench Press'] === 60 && hl['Dumbbell Shoulder Press'] === 24 && Object.keys(hn).length === 3, { hl, hn })
  // F3 / ITEM 1 (the lead's review of 8893e70): the RELATED-LIFT road is held the same way. Barbell bench never logged, his
  // dumbbell press logged heavy with an answer (typed evidence): above the printed 60 only for someone who may catch up.
  const relDay = () => ({ day: 'Monday', focus: 'Push', exercises: [row('Barbell Bench Press', 60, '6-8')] })
  const relMeso = [1, 2, 3].map(n => ({ week_number: n, block_number: 1, week_in_block: n, is_deload: false, phase_label: 'Hypertrophy', days: [relDay()] }))
  const relRows: Record<string, unknown[]> = { [getExerciseId('Neutral-Grip Dumbbell Press')]: [1, 2, 3].map(i => ({ set_number: i, weight_kg: 32, reps_completed: 8, rpe: 8, is_bodyweight: false, date: '2026-11-09' })) }
  const relReads = { recommendation: async () => null, lastSessionSets: async (_p: string, lid: string) => relRows[lid] ?? [] }
  const rel = async (who: Record<string, unknown>) => (await todaysCardWeights({ profileId: 'p1', today: TODAY, liveWeek: 3, workout: relDay(), liveWeekPlan: [relDay()], mesocycle: relMeso, planCreatedAt: CREATED, currentWeek: relMeso[2],
    profile: { id: 'p1', weight_kg: 80, gender: 'male', age: 35, equipment_access: 'full_gym', training_experience: 'intermediate', injuries: [], health_conditions: [], ...who }, layoff: NO_LAYOFF } as never, relReads as never)).loads['Barbell Bench Press'] ?? null
  const relInter = await rel({})
  const relBarred = { beginner: await rel({ training_experience: 'beginner' }), shoulder: await rel({ injuries: ['shoulder'] }), other: await rel({ injuries: ['my left hip clicks on stairs'] }),
    pregnant: await rel({ gender: 'female', health_conditions: ['pregnancy'], due_date: '2027-05-20' }), unknownLevel: await rel({ training_experience: null }), injuriesNotRead: await rel({ injuries: undefined }) }
  check('8f. the related-lift road: an intermediate with nothing flagged opens above the printed 60 (the case binds)', relInter != null && relInter > 60, relInter)
  check('8g. ...a beginner, a flagged joint, "Other", pregnancy, an unknown level or an injuries list not read never opens above it',
    Object.values(relBarred).every(kg => kg == null || kg <= 60), relBarred)
  // THE DELOAD (sim:users P4, 11 Dec 2026): a never-logged lift's deload card is the week before's first-session price
  // times the deload fraction, never the printed deload (which sat above the card before it).
  const delMeso = [...meso.slice(0, 2), { ...meso[2], is_deload: true, days: [{ ...dayOf(), exercises: dayOf().exercises.map(e => ({ ...e, sets: 2, suggested_load_kg: e.name === 'Leg Extensions' ? 38 : e.suggested_load_kg })) }] }]
  const loadingCard = await todaysCardWeights({ profileId: 'p1', today: '2026-11-09', liveWeek: 2, workout: dayOf(), liveWeekPlan: [dayOf()], mesocycle: delMeso, planCreatedAt: CREATED, currentWeek: delMeso[1],
    profile: { id: 'p1', weight_kg: 80, gender: 'male', age: 35, equipment_access: 'full_gym', training_experience: 'beginner', injuries: [], health_conditions: [] }, layoff: NO_LAYOFF } as never, reads as never)
  const deloadCard = await todaysCardWeights({ profileId: 'p1', today: TODAY, liveWeek: 3, workout: delMeso[2].days[0], liveWeekPlan: delMeso[2].days, mesocycle: delMeso, planCreatedAt: CREATED, currentWeek: delMeso[2],
    profile: { id: 'p1', weight_kg: 80, gender: 'male', age: 35, equipment_access: 'full_gym', training_experience: 'beginner', injuries: [], health_conditions: [] }, layoff: NO_LAYOFF } as never, reads as never)
  const before = loadingCard.loads['Leg Extensions'], during = deloadCard.loads['Leg Extensions']
  check('8e. a never-logged lift\'s deload card is lighter than the first-session price of the week before (never the printed 38)',
    before != null && during != null && during < before && during < 38 && /Deload week/.test(deloadCard.notes['Leg Extensions']?.note ?? ''), { before, during, note: deloadCard.notes['Leg Extensions']?.note })
}

console.log('\n[9] Every caller hands the engine who is lifting (S1): the summary and a swapped-in lift read as the card does')
{
  const { readFileSync } = await import('node:fs')
  const strip = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/.*$/gm, '$1')
  const panel = strip('src/components/exercise/TodayPanel.tsx')
  const finish = panel.slice(panel.indexOf('const doneToday = new Set('), panel.indexOf('const doneToday = new Set(') + 1500)
  check('9a. the finish card\'s "next session" is the card\'s own reader (nextSessionLines), on the plan the testing week just rewrote, for lifts done today',
    /const progressions = await nextSessionLines\(\{[^}]*mesocycle: planNow[^}]*doneToday \}\)/.test(finish) && /planCalibrationAnchors\(mesocycle, profile, liveWeek, workout\.day,/.test(finish)
    && !/getDoubleProgressionRecommendation\(|getAddedLoadProgression\(/.test(panel))
  const edit = strip('src/lib/mesocycle-edit.ts')
  check('9b. a swapped-in lift\'s price reads its log with who is lifting and the sets it prescribes (L8)',
    /getDoubleProgressionRecommendation\(profile\.id, entry\.name, [^\n]+\n\s*\{ prescribedSets: sets, [^\n]*\.\.\.\(lifterContextOf\(profile\) \?\? \{\}\) \}\)/.test(edit))
  const card = strip('src/lib/todays-card-weights.ts')
  check('9c. the card\'s own context comes from the same builder, with who is lifting spread in',
    /const ctxFor = cardCtxReader\(/.test(card) && /\.\.\.\(lifter \?\? \{\}\) \}\)/.test(card))
  const offer = strip('src/lib/beat-target-offer.ts')
  check('9d. a block-start offer raised before 28 weeks and tapped after it writes nothing (H3)',
    /lateInPregnancy\(profile, getLocalDateString\(getAppNow\(profileId\)\)\)/.test(offer.slice(offer.indexOf('export async function confirmBeatTargetOffer'), offer.indexOf('patchBlockFromLiftedKg(mesocycle, profile'))))
}

console.log('\n[10] The finish card says what the next session\'s card will say (the lead\'s QA walker, 11 Dec 2026)')
{
  const { nextSessionLines, fromFinishCard } = await import('../src/lib/todays-card-weights')
  const { planCalibrationAnchors } = await import('../src/lib/calibration-anchor')
  const { NO_LAYOFF } = await import('../src/lib/layoff')
  const { EFFORT_RPE: RPE } = await import('../src/lib/lift-effort')
  const CREATED = '2026-11-02T08:00:00Z', TODAY = '2026-11-02'
  const row = (name: string, kg: number, reps = '6-8') => ({ name, sets: 3, reps, rest: '120s', tier: 'tier_1_primary', suggested_load_kg: kg, load_source: 'estimate' })
  const dayOf = (bench: number, pull: number) => ({ day: 'Monday', focus: 'Push', exercises: [row('Barbell Bench Press', bench), row('Cable Pull-Through', pull, '10-12')] })
  const meso = [
    { week_number: 1, block_number: 1, week_in_block: 1, is_deload: false, isCalibrationWeek: true, phase_label: 'Hypertrophy', days: [dayOf(47.5, 30)] },
    { week_number: 2, block_number: 1, week_in_block: 2, is_deload: false, phase_label: 'Hypertrophy', days: [dayOf(50, 32.5)] },
    { week_number: 3, block_number: 1, week_in_block: 3, is_deload: false, phase_label: 'Hypertrophy', days: [dayOf(52.5, 35)] },
  ] as unknown as MesocycleWeek[]
  const him = { id: 'p1', age: 34, gender: 'male', weight_kg: 82, height_cm: 180, training_experience: 'intermediate', equipment_access: 'full_gym', injuries: [], health_conditions: [], fitness_goal: 'hypertrophy' } as never
  rows.length = 0
  const benchId = getExerciseId('Barbell Bench Press')
  const todays = [1, 2, 3].map(i => ({ user_id: 'p1', date: TODAY, exercise_id: benchId, exercise_name: 'Barbell Bench Press', set_number: i, weight_kg: 47.5, reps_completed: 6, is_bodyweight: false, is_warmup: false, drop_index: 0, unit: 'reps', added_load_kg: null, session_id: 's-t', rpe: RPE.hard, completed_at: `${TODAY}T10:00:00Z` }))
  rows.push(...todays)
  const rewritten = planCalibrationAnchors(meso, him, 1, 'Monday', todays as never).next
  const week2Bench = rewritten[1].days[0].exercises[0].suggested_load_kg
  const lines = await nextSessionLines({ profileId: 'p1', today: TODAY, liveWeek: 1, workout: meso[0].days[0] as never, liveWeekPlan: meso[0].days as never, mesocycle: rewritten,
    planCreatedAt: CREATED, currentWeek: meso[0], profile: him, layoff: NO_LAYOFF, doneToday: new Set(['Barbell Bench Press']) })
  const bench = lines.find(([n]) => n === 'Barbell Bench Press')?.[1]
  check('10a. the testing week called every set Hard: week 2 came down, and the finish card names week 2\'s own number, not "holding at 47.5"',
    week2Bench != null && week2Bench < 50 && !!bench && bench.note.includes(`${week2Bench}kg`) && !/47\.5kg/.test(bench.note.replace(/from 47\.5/, '')), { week2Bench, bench })
  check('10b. only lifts done today: the Cable Pull-Through (not logged today) gets no line', !lines.some(([n]) => n === 'Cable Pull-Through'), lines)
  check('10c. never "today" about the next session: the card\'s "today" becomes "next session", its "last time" today',
    fromFinishCard('Too easy last time, so today starts at 77.5kg.') === 'Too easy today, so next session starts at 77.5kg.' && !lines.some(([, r]) => /today starts|starts at [\d.]+kg today/.test(r.note)))
  // A READ THAT FAILS NEVER STOPS THE FINISH (verify:gym-offline, 11 Dec 2026): with no signal a lazily fetched rule
  // could not load, the throw reached the Finish and no summary was drawn. The lines it could not read are left out.
  const broken = { lastSessionSets: async () => { throw new Error('offline') }, recommendation: async () => { throw new Error('offline') } }
  let failed: unknown = null
  const brokenLines = await nextSessionLines({ profileId: 'p1', today: TODAY, liveWeek: 1, workout: meso[0].days[0] as never, liveWeekPlan: meso[0].days as never, mesocycle: rewritten,
    planCreatedAt: CREATED, currentWeek: meso[0], profile: him, layoff: NO_LAYOFF, doneToday: new Set(['Barbell Bench Press']) }, broken as never).catch(e => { failed = e; return null })
  check('10d. a read that fails leaves its lines out and never rejects (no guessed figure in their place)', failed === null && Array.isArray(brokenLines) && brokenLines.length === 0, { failed: String(failed), brokenLines })
  const { readFileSync: readSrc } = await import('node:fs')
  check('10e. the Finish draws its summary whatever the next-session read does', /doneToday \}\)\.catch\(\(\) => \[\]\)/.test(readSrc('src/components/exercise/TodayPanel.tsx', 'utf8')))
}

console.log('\n[11] The 28-week hold after a deload stands on the last LOADING weight, never the deload\'s (B5, item 6)')
{
  const { todaysCardWeights, holdForLatePregnancy, deloadHoldAnchorKg } = await import('../src/lib/todays-card-weights')
  const { getExerciseEntry } = await import('../src/lib/exercise-db')
  const created = '2026-09-07T08:00:00Z'
  const slot = (kg: number) => ({ id, name: BENCH, sets: 3, reps: '8-10', rest: '120s', tier: 'tier_1_primary', suggested_load_kg: kg, load_source: 'estimate' })
  const wk = (n: number, deload: boolean, kg: number) => ({ week_number: n, block_number: Math.ceil(n / 4), week_in_block: ((n - 1) % 4) + 1, is_deload: deload, phase_label: 'Hypertrophy', days: [{ day: 'Monday', focus: 'Push', exercises: [slot(kg)] }] })
  const meso = [wk(1, false, 80), wk(2, false, 82.5), wk(3, false, 85), wk(4, true, 60), wk(5, false, 85), wk(6, false, 87.5), wk(7, false, 90), wk(8, true, 62.5)] as never as MesocycleWeek[]
  rows.length = 0
  rows.push(...log('2026-09-21', [[95, 10], [95, 10], [95, 10]]), ...log('2026-09-28', [[65, 10], [65, 10]]))
  const card = async (who: Record<string, unknown>) => (await todaysCardWeights({ profileId: 'p1', today: '2026-10-05', liveWeek: 5, workout: meso[4].days[0], liveWeekPlan: meso[4].days, mesocycle: meso, planCreatedAt: created, currentWeek: meso[4],
    profile: { id: 'p1', age: 32, gender: 'female', weight_kg: 68, training_experience: 'advanced', equipment_access: 'full_gym', injuries: [], health_conditions: [], ...who } as never, layoff: { band: 'none' } as never }))
  const free = await card({})
  const late = await card({ health_conditions: ['pregnancy'], due_date: '2026-11-30' })
  check('11a. the case binds: not pregnant, the card resumes above the deload\'s 65 (from the 95 before it)', (free.loads[BENCH] ?? 0) >= 95, free.loads[BENCH])
  check('11b. from 28 weeks pregnant, after a deload: held at the 95 she lifted before it, never the deload\'s 65', late.loads[BENCH] === 95 && /before your deload/.test(late.notes[BENCH]?.note ?? '') && !/Same weight as last time/.test(late.notes[BENCH]?.note ?? ''), { kg: late.loads[BENCH], note: late.notes[BENCH]?.note })
  const entry = getExerciseEntry(BENCH)
  check('11c. the anchor: the heaviest working set before the deload', deloadHoldAnchorKg(65, { sets: [{ kg: 92.5 }, { kg: 95 }, { kg: 0 }] }, 85, entry) === 95)
  check('11d. ...nothing readable: the lower of the plan\'s held number and the deload read back up, never below the deload',
    deloadHoldAnchorKg(65, undefined, 85, entry) === 85 && deloadHoldAnchorKg(50, undefined, 85, entry) < 85 && deloadHoldAnchorKg(50, undefined, 85, entry) > 50 && deloadHoldAnchorKg(65, undefined, 40, entry) === 65)
  const hl: Record<string, number> = { [BENCH]: 97.5 }
  const hn: Record<string, { note: string; didProgress: boolean }> = {}
  holdForLatePregnancy([[BENCH, { lastWeightKg: 65 }, 'load']], meso[4].days[0].exercises, hl, hn, { [BENCH]: 95 })
  check('11e. the hold itself prefers the anchor it is handed over the log\'s last (deload) weight', hl[BENCH] === 95 && !!hn[BENCH], hl)
  // 1a (the lead's review of batch 1): a deload, then ten days or more away. The break's road must stand on the anchor too.
  const away = async (who: Record<string, unknown>, layoff: Record<string, unknown>) => (await todaysCardWeights({ profileId: 'p1', today: '2026-10-12', liveWeek: 6, workout: meso[5].days[0], liveWeekPlan: meso[5].days, mesocycle: meso, planCreatedAt: created, currentWeek: meso[5],
    profile: { id: 'p1', age: 32, gender: 'female', weight_kg: 68, training_experience: 'advanced', equipment_access: 'full_gym', injuries: [], health_conditions: [], ...who } as never, layoff: layoff as never }))
  const gapLate = await away({ health_conditions: ['pregnancy'], due_date: '2026-11-30' }, { band: 'none' })
  check('11f. the case binds: the lift\'s own gap is 14 days (the break\'s road, not the log\'s)', /14 days|two weeks|2 weeks/.test(gapLate.notes[BENCH]?.note ?? ''), gapLate.notes[BENCH]?.note)
  check('11g. from 28 weeks, a deload then 14 days away: eased from the 95 she lifted, never held at the deload\'s 65', gapLate.loads[BENCH] === 95, { kg: gapLate.loads[BENCH], note: gapLate.notes[BENCH]?.note })
  const gapWhole = await away({ health_conditions: ['pregnancy'], due_date: '2026-11-30' }, { band: 'ease90', daysAway: 28, factor: 0.9 })
  check('11h. ...a whole-training break of 4 weeks after the deload: about 90% of the 95, not of the 65', (gapWhole.loads[BENCH] ?? 0) >= 80 && (gapWhole.loads[BENCH] ?? 0) <= 90, { kg: gapWhole.loads[BENCH], note: gapWhole.notes[BENCH]?.note })
  const gapFree = await away({}, { band: 'none' })
  check('11i. not pregnant, the same break also eases from the 95 (the deload\'s weight is light on purpose)', gapFree.loads[BENCH] === 95, { kg: gapFree.loads[BENCH], note: gapFree.notes[BENCH]?.note })
  // ONE INPUT (B5e, the lead's review, minor): with nothing readable before the deload, the card reads the plan's printed
  // number for the lift and a swap must read the same, never the engine's answer. Only the deload is logged; the lift is
  // swapped into week 5 from 28 weeks. Not in the week: the deload's own 65 (the card's no-printed-number rule).
  rows.length = 0
  rows.push(...log('2026-09-28', [[65, 10], [65, 10]]))
  const { buildReplacementSlot } = await import('../src/lib/mesocycle-edit')
  const preg = { id: 'p1', age: 32, gender: 'female', weight_kg: 68, training_experience: 'advanced', equipment_access: 'full_gym', injuries: [], health_conditions: ['pregnancy'], due_date: '2026-11-30' } as never
  const hold = (plan: MesocycleWeek['days']) => ({ planCreatedAt: created, today: '2026-10-05', liveWeek: 5, mesocycle: meso, liveWeekPlan: plan })
  const incoming = { name: 'Machine Chest Press', sets: 3, reps: '8-10', rest: '120s', intensity: 'RPE 7', suggested_load_kg: 60 } as never
  const swapIn = async (plan: MesocycleWeek['days']) => (await buildReplacementSlot(incoming, getExerciseEntry(BENCH)!, preg, meso[4], false, false, undefined, hold(plan) as never)).suggested_load_kg
  const notInWeek = await swapIn([{ day: 'Monday', focus: 'Push', exercises: [] }] as never)
  const inWeek = await swapIn(meso[4].days)
  check('11j. a swap after a deload with nothing readable before it: the deload\'s own 65 where the week holds no printed number, the plan\'s held 85 where it does (the card\'s input)',
    notInWeek === 65 && inWeek === 85, { notInWeek, inWeek })
  rows.length = 0
}

console.log('\n[12] A main lift back from its planned close variation is not "away" (B5e, the lead\'s review F1), on the card')
{
  const { todaysCardWeights } = await import('../src/lib/todays-card-weights')
  const { slotLastDate } = await import('../src/lib/layoff')
  const SQ = 'Barbell Squats', FS = 'Front Squat', LP = 'Leg Press'
  const created = '2026-09-07T08:00:00Z'
  const lg = (name: string, date: string, kg: number) => [1, 2, 3].map(i => ({
    user_id: 'p1', date, exercise_id: getExerciseId(name), exercise_name: name, set_number: i, weight_kg: kg, reps_completed: 8,
    is_bodyweight: false, is_warmup: false, drop_index: 0, unit: 'reps', added_load_kg: null, session_id: `s-${name}-${date}`, rpe: null, completed_at: `${date}T10:00:00Z` }))
  // Blocks of four loading weeks: back squat in block 1, its close variation (front squat) in block 2, back squat again in block 3.
  const slot = (name: string, kg: number) => ({ id: getExerciseId(name), name, sets: 3, reps: '6-8', rest: '180s', tier: 'tier_1_primary', suggested_load_kg: kg, load_source: 'estimate' })
  const wk = (n: number) => ({ week_number: n, block_number: Math.ceil(n / 4), week_in_block: ((n - 1) % 4) + 1, is_deload: false, phase_label: 'Strength',
    days: [{ day: 'Monday', focus: 'Legs', exercises: [slot(n >= 5 && n <= 8 ? FS : SQ, n >= 5 && n <= 8 ? 80 : 100)] }] })
  const meso = Array.from({ length: 12 }, (_, i) => wk(i + 1)) as never as MesocycleWeek[]
  const card = async () => (await todaysCardWeights({ profileId: 'p1', today: '2026-11-02', liveWeek: 9, workout: meso[8].days[0], liveWeekPlan: meso[8].days, mesocycle: meso, planCreatedAt: created, currentWeek: meso[8],
    profile: { id: 'p1', age: 34, gender: 'male', weight_kg: 85, training_experience: 'intermediate', equipment_access: 'full_gym', injuries: [], health_conditions: [] } as never, layoff: { band: 'none', daysAway: 0, factor: 1 } as never }))
  const squatBlock = ['2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28'].flatMap(d => lg(SQ, d, 100))
  rows.length = 0
  rows.push(...squatBlock)
  const alone = await card()
  check('12a. the case binds: back squat last done 35 days ago with nothing in its slot since is eased ("been away")', (alone.loads[SQ] ?? 100) < 100 && !!alone.notes[SQ]?.staleEased, { kg: alone.loads[SQ], note: alone.notes[SQ]?.note })
  rows.push(...['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26'].flatMap(d => lg(FS, d, 80)))
  const rotated = await card()
  check('12b. back squat after a block of front squat (its planned close variation, last done 7 days ago): not eased, no "been away" line',
    (rotated.loads[SQ] ?? 0) >= 100 && !rotated.notes[SQ]?.staleEased && !/away|weeks since|days since/i.test(rotated.notes[SQ]?.note ?? ''), { kg: rotated.loads[SQ], note: rotated.notes[SQ]?.note })
  rows.length = 0
  rows.push(...squatBlock, ...['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26'].flatMap(d => lg(LP, d, 160)))
  const unrelated = await card()
  check('12c. ...an unrelated lift in the meantime (leg press) is still a gap: eased as before', (unrelated.loads[SQ] ?? 100) < 100 && !!unrelated.notes[SQ]?.staleEased, { kg: unrelated.loads[SQ], note: unrelated.notes[SQ]?.note })
  check('12d. the slot\'s date is the later of the lift\'s own and its variations\' (none logged: the lift\'s own)',
    slotLastDate('2026-09-28', ['2026-10-26', null]) === '2026-10-26' && slotLastDate('2026-10-30', ['2026-10-26']) === '2026-10-30' && slotLastDate(null, [null]) === null && slotLastDate(undefined, ['2026-10-01']) === '2026-10-01')
  // B5f (the lead's review): the comment says what the code does. The slot reads the variation's LOG, whatever put it in
  // the slot (12b's front squat could as well be an injury stand-in), so an ease-off with a lift from the map skips the
  // easing too; the old comment claimed an injury ease-off was always eased.
  const layoffDoc = (await import('node:fs')).readFileSync('src/lib/layoff.ts', 'utf8')
  check('12d2. layoff.ts says an ease-off stand-in from the variation map counts as the slot trained, never that every ease-off is eased',
    !/an injury ease-off\) is still a real gap/.test(layoffDoc) && /injury ease-off that put a lift FROM the map in the slot/.test(layoffDoc))
  // Pull-ups <-> chin-ups go through the bodyweight card's own layoff gate: the same slot rule must reach it.
  const { readFileSync } = await import('node:fs')
  const src = readFileSync('src/lib/todays-card-weights.ts', 'utf8').replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/.*$/gm, '$1')
  check('12e. both layoff gates on the card (loaded and bodyweight) ask the slot\'s date, never the lift\'s own alone',
    (src.match(/liftLayoff\(layoff, await mainSlotLastDate\(/g) ?? []).length === 2 && !/liftLayoff\(layoff, (load\.lastDate|lastDate)\b/.test(src))
  rows.length = 0
}

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
