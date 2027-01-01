// ---------------------------------------------------------------------------
// THE FIRST-SESSION CALIBRATION RAMP (Builder B5g, 12 Dec 2026; docs/plans/b5-batch2.md D; calibration-ramp.ts). The pure
// planner, every exclusion, the generated plan (week 1's main lift built up to at the estimate, accessories still the
// testing week, a short ramp at each later block start), the card's cue and its stand-down, the printed plan priced from
// a calibrated max with a fake log, and the block-start re-calibration. Every check runs every time; one exit.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import {
  FIRST_RAMP, BLOCK_RAMP, calibrationRampScheme, mainLiftSlots, rampExclusion, calibratedMaxKg, priceFromMaxKg,
  reserveFromIntensity, setEstimatedMaxKg, rampCueFor, rampIsShort, type RampContext,
} from '../src/lib/calibration-ramp'
import { lifterContextOf } from '../src/lib/lifter-context'
import { constraintProfile } from '../src/lib/effective-constraints'
import { generateExercisePlan, generateMesocycle, setRandomSource, resetRandomSource, enforceLoadCoherence, shipCalibrationRamp } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { probeNextKg, IMPROVISED_IMPLEMENT_CEILING_KG, prescribeLoad, DELOAD_LOAD_FRACTION, getLoadIncrementKg, categorize, testingWeekFactor, shownLoadSource, isUnverifiedLoadSource, getLoadingCeilingKg } from '../src/lib/load-prescription'
import { coachLoadSourceKey, coachLoadSourceWords } from '../src/lib/coach-load-source'
import { getExerciseEntry, getExerciseId, EXERCISE_DATABASE } from '../src/lib/exercise-db'
import { planCalibrationAnchors, testingWeekEvidence, priceLaterBlocksFromMax, type RampFinishFacts } from '../src/lib/calibration-anchor'
import type { RampToday } from '../src/lib/ramp-today'
import { rampSchemeFor } from '../src/lib/warmup'
import { withRampStoodDown, todaysCardWeights, liveRowExercise, mainSlotLastDate, type CardWeightsReads } from '../src/lib/todays-card-weights'
import { MAIN_LIFT_VARIATIONS } from '../src/lib/main-lift-variation'
import { rampTodayOf, rampHoldsToday, RAMP_NOT_KNOWN_TODAY, keepCardAnswer, keptCardAnswerFor } from '../src/lib/ramp-today'
import { NO_LAYOFF, layoffStatus } from '../src/lib/layoff'
import { knownTrainingLevel } from '../src/lib/training-level'
import { scorePlan } from '../src/lib/quality-score'
import { settleWeek } from '../src/lib/settle-week'
import { makeEaseOffReads, makeLatestWins } from '../src/lib/rebuild-guards'
import { estimateDaySeconds } from '../src/lib/session-duration'
import { formatRampSets, warmupAsDrawn } from '../src/lib/session-derive'
import { sessionRaiseCeilingKg } from '../src/lib/outgrown'
import { progressionShape } from '../src/lib/progression-engine'
import type { Exercise, ExerciseSetLog, MesocycleWeek, UserProfile } from '../src/lib/types'

let ran = 0, failures = 0
function check(label: string, ok: boolean, extra?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — got ${JSON.stringify(extra).slice(0, 500)}` : ''}`) }
}
const days = (names: string[]) => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => ({ day, available: names.includes(day) }))
const base = { id: undefined, age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', preferred_time: 'evening', bmr: 1800, tdee: 2600, workout_split_preference: 'ai_recommendation', weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate', created_at: '2026-09-07T08:00:00.000Z', equipment_access: 'full_gym', injuries: [], session_duration_preference: '45-60', fitness_goal: 'hypertrophy', training_experience: 'intermediate', training_style: 'bodybuilding', training_days: days(['Monday', 'Wednesday', 'Friday']) }
const build = (over: Record<string, unknown>, seed: string): { p: UserProfile; m: MesocycleWeek[] } => {
  const p = { ...base, ...over } as unknown as UserProfile
  setRandomSource(seededRngFromKey(seed))
  try { return { p, m: generateMesocycle(p, generateExercisePlan(p, []).plan) } } finally { resetRandomSource() }
}
const scheme = (ex: Exercise | undefined) => (ex?.ramp_up?.sets ?? []).map(s => `${s.load_percent}x${s.reps}`).join(',')
const FIRST = FIRST_RAMP.map(r => `${r.load_percent}x${r.reps}`).join(',')
const BLOCK = BLOCK_RAMP.map(r => `${r.load_percent}x${r.reps}`).join(',')
const DAY: RampFinishFacts = { liftEased: () => false, adaptationsKnown: true }
/** What the card knows of today (ramp-today.ts RampToday): every lift not eased, or every lift eased (items 1-2). */
const KNOWN = (prof: UserProfile | undefined): RampToday => ({ liftEased: () => false, profile: prof })
const EASED = (prof: UserProfile | undefined): RampToday => ({ liftEased: () => true, profile: prof })
const loaded = (m: MesocycleWeek[]) => m.flatMap(w => w.days.flatMap(d => d.exercises.map(ex => ({ w, d, ex }))))
const set = (name: string, kg: number, reps: number, rpe: number | null, n = 1, warm = false): ExerciseSetLog =>
  ({ exercise_name: name, exercise_id: getExerciseId(name), weight_kg: kg, reps_completed: reps, rpe, set_number: n, is_warmup: warm, date: '2026-09-07' }) as unknown as ExerciseSetLog

// ---------------------------------------------------------------------------
console.log('\n1. The pure planner: the ladders, the main lifts, the max and its price')
check('the first session climbs 40% x 8, 60% x 5, 80% x 3 to set 1 (8 light, the reps falling)', FIRST === '40x8,60x5,80x3', FIRST)
check('a block start is two rungs, 50% x 5 and 75% x 3', BLOCK === '50x5,75x3', BLOCK)
check('a 20-30 minute session adds no rungs (null: its usual build-up stands, set 1 is the test)',
  calibrationRampScheme('first', true) === null && calibrationRampScheme('block', true) === null && calibrationRampScheme('first', false)?.length === 3)
check('the main lifts are the first tier-1 lift of each pattern, in order',
  JSON.stringify(mainLiftSlots([
    { name: 'A', tier: 'tier_2_secondary', movement_pattern: 'squat' }, { name: 'B', tier: 'tier_1_primary', movement_pattern: 'squat' },
    { name: 'C', tier: 'tier_1_primary', movement_pattern: 'squat' }, { name: 'D', tier: 'tier_1_primary', movement_pattern: 'hinge' },
  ])) === '[1,3]')
check('one set\'s max: Epley with the reps he had left ("About right" = RPE 7, 3 left): 100 x 5 @7 = 126.67',
  Math.abs(setEstimatedMaxKg({ weight_kg: 100, reps_completed: 5, rpe: 7 }) - 100 * (1 + 8 / 30)) < 1e-9)
check('no answer is read as taken to the limit: 100 x 5 = 116.67', Math.abs(setEstimatedMaxKg({ weight_kg: 100, reps_completed: 5, rpe: null }) - 100 * (1 + 5 / 30)) < 1e-9)
check('the calibrated max is the best working set; warm-ups and zero rows are left out',
  Math.abs((calibratedMaxKg([set('X', 200, 3, null, 1, true), set('X', 80, 8, 7), set('X', 90, 6, 5), set('X', 0, 10, null)], '6-8')?.maxKg ?? 0) - 90 * (1 + 11 / 30)) < 1e-9
  && calibratedMaxKg([set('X', 60, 8, 7, 1, true)], '6-8') === null)

console.log('\n1b. ONE evidence reader (the lead\'s H1): the later-block max reads the log exactly as the testing week does')
const drop = (name: string, kg: number, reps: number, rpe: number | null, n = 1, d = 1): ExerciseSetLog => ({ ...set(name, kg, reps, rpe, n), drop_index: d }) as ExerciseSetLog
const ev0 = calibratedMaxKg([set('X', 80, 8, 7)], '6-8')!
check('a drop set is left out, however much it would have said', JSON.stringify(calibratedMaxKg([set('X', 80, 8, 7), drop('X', 60, 30, null)], '6-8')) === JSON.stringify(ev0),
  calibratedMaxKg([set('X', 80, 8, 7), drop('X', 60, 30, null)], '6-8'))
check('a drop set is left out of the testing week\'s read too (one reader)', JSON.stringify(testingWeekEvidence([set('X', 80, 8, 7), drop('X', 90, 8, null)], '6-8', '6-8')) === JSON.stringify(testingWeekEvidence([set('X', 80, 8, 7)], '6-8', '6-8')))
check('impossible reps (past 3x the range\'s top: a confirmed outlier too) are left out', JSON.stringify(calibratedMaxKg([set('X', 80, 8, 7), set('X', 80, 40, 5, 2)], '6-8')) === JSON.stringify(ev0))
check('...and out of the testing week\'s read', JSON.stringify(testingWeekEvidence([set('X', 80, 8, 7), set('X', 80, 40, 5, 2)], '6-8', '6-8')) === JSON.stringify(testingWeekEvidence([set('X', 80, 8, 7)], '6-8', '6-8')))
const tickEv = calibratedMaxKg([set('X', 80, 8, null), set('X', 80, 8, null, 2)], '6-8')
check('untyped ticks are "done as prescribed": priced at their own weight for the range at RPE 8, never past it',
  tickEv != null && tickEv.ceilingKg === 80 && Math.abs(tickEv.maxKg - 80 * (1 + 10 / 30)) < 1e-9 && Math.abs((priceFromMaxKg(tickEv.maxKg, '6-8', 2) ?? 0) - 80) < 1e-9, tickEv)
check('...never read as taken to the limit (that would be 80 x 8 at 0 left, a max of 101.3 and a higher price at fewer reps)', (tickEv?.maxKg ?? 999) < 80 * (1 + 8 / 30) + 2 * 80 / 30 + 1e-9 && tickEv!.ceilingKg <= 80)
const capEv = calibratedMaxKg([set('X', 60, 20, 5)], '6-8')!
check('the max is capped: nothing he did not answer Hard prices a later week past 1.2x the heaviest lifted (answered)',
  capEv.ceilingKg === 72 && Math.abs(capEv.maxKg - 72 * (1 + 10 / 30)) < 1e-9, capEv)
const capNone = calibratedMaxKg([set('X', 60, 20, null)], '6-8')!
check('...and 1.1x unanswered', Math.abs(capNone.ceilingKg - 66) < 1e-9, capNone)
const capHard = calibratedMaxKg([set('X', 60, 20, 5), set('X', 60, 6, 10, 2)], '6-8')!
check('...and 1.1x where anything was Hard', Math.abs(capHard.ceilingKg - 66) < 1e-9, capHard)
check('the price from a max is at the range\'s top with the reserve: 120 at 8-10 with 2 left = 120 / (1 + 12/30)',
  Math.abs((priceFromMaxKg(120, '8-10', 2) ?? 0) - 120 / 1.4) < 1e-9 && priceFromMaxKg(120, '30s') === null && priceFromMaxKg(120, '6') != null)
check('the reserve is read off the effort label\'s lower number (RPE 7-8 is 3 left), 2 when there is none',
  reserveFromIntensity('RPE 7-8') === 3 && reserveFromIntensity('RPE 8') === 2 && reserveFromIntensity('') === 2)

// ---------------------------------------------------------------------------
console.log('\n2. Every exclusion (the lead\'s hard list), one at a time against an open case')
const bench = getExerciseEntry('Barbell Bench Press')!
const squat = getExerciseEntry('Barbell Squats')!
const lifter = (over: Record<string, unknown> = {}) => lifterContextOf({ age: 34, training_experience: 'intermediate', injuries: [], health_conditions: [], ...over } as never)
const open: RampContext = { entry: bench, isMain: true, loaded: true, isDeload: false, layoffEases: false, knownLift: false, lifter: lifter() }
check('fixture: an intermediate\'s bench with nothing flagged ramps', rampExclusion(open) === null, rampExclusion(open))
const cases: [string, RampContext, string][] = [
  ['not the main lift', { ...open, isMain: false }, 'not_main'],
  ['no printed weight', { ...open, loaded: false }, 'not_loaded'],
  ['a deload', { ...open, isDeload: true }, 'deload'],
  ['the first session back after a break', { ...open, layoffEases: true }, 'layoff'],
  ['pregnant from 28 weeks, or with no due date (inside pregnancy at any stage)', { ...open, lifter: lifter({ health_conditions: ['pregnancy'], due_date: null }) }, 'barred'],
  ['a lift he gave at setup', { ...open, knownLift: true }, 'known_lift'],
  ['a joint the lift loads is flagged', { ...open, entry: squat, lifter: lifter({ injuries: ['knee'] }) }, 'flagged_joint'],
  ['a beginner: the LIGHT ramp (the lead\'s ruling)', { ...open, lifter: lifter({ training_experience: 'beginner' }) }, 'light'],
  ['a novice\'s spinal lift: the light ramp', { ...open, entry: squat, lifter: lifter({ training_experience: 'novice' }) }, 'light'],
  ['a beginner with "Other": none at all', { ...open, lifter: lifter({ training_experience: 'beginner', injuries: ['my left something'] }) }, 'barred'],
  ['a pregnant beginner: none at all', { ...open, lifter: lifter({ training_experience: 'beginner', health_conditions: ['pregnancy'] }) }, 'barred'],
  ['an injury the app cannot place ("Other")', { ...open, lifter: lifter({ injuries: ['my left something'] }) }, 'barred'],
  ['pregnant at any stage', { ...open, lifter: lifter({ health_conditions: ['pregnancy'] }) }, 'barred'],
  ['a level not known', { ...open, lifter: lifter({ training_experience: null }) }, 'barred'],
  ['an injuries list not read', { ...open, lifter: lifterContextOf({ training_experience: 'intermediate', injuries: null } as never) }, 'barred'],
  ['no profile at all', { ...open, lifter: null }, 'barred'],
  ['age 66 (the from-60 cap, M3): the light ramp', { ...open, lifter: lifter({ age: 66 }) }, 'light'],
  ['age exactly 60: light', { ...open, lifter: lifter({ age: 60 }) }, 'light'],
  ['age not known: light (fails safe)', { ...open, lifter: lifter({ age: null }) }, 'light'],
  ['a level the app does not know ("expert", M6): none', { ...open, lifter: lifter({ training_experience: 'expert' }) }, 'barred'], // impossible on purpose (M6)
  ['a mis-cased beginner ("Beginner", M6): read as a beginner, the light ramp', { ...open, lifter: lifter({ training_experience: 'Beginner' }) }, 'light'], // impossible on purpose (M6)
]
for (const [label, ctx, want] of cases) check(`${label}: ${want}`, rampExclusion(ctx) === want, rampExclusion(ctx))
const unreadEased = constraintProfile({ ...base, injuries: null } as unknown as UserProfile, { temporaryInjuries: ['knees'], temporaryEquipment: null })
check('an injuries list not read stays NOT KNOWN under an ease-off (effective-constraints :89): no ramp, no catch-up',
  lifterContextOf(unreadEased)?.flaggedJoints === null && rampExclusion({ ...open, lifter: lifterContextOf(unreadEased) }) === 'barred', lifterContextOf(unreadEased))
check('...while the ease-off still keeps its joint out of the pool, and the mark never reaches JSON (never saved)',
  Array.isArray(unreadEased.injuries) && unreadEased.injuries.includes('knees') && !/not-read|INJURIES/.test(JSON.stringify(unreadEased)))
const readEased = constraintProfile({ ...base, injuries: [] } as unknown as UserProfile, { temporaryInjuries: ['knees'], temporaryEquipment: null })
check('...and a list that WAS read, with the same ease-off, is known (the knee flagged)', (lifterContextOf(readEased)?.flaggedJoints ?? []).length > 0, lifterContextOf(readEased))
check('a novice\'s bench (not spinal) ramps', rampExclusion({ ...open, lifter: lifter({ training_experience: 'novice' }) }) === null)
check('age 59 still gets the full ramp; a mis-cased "Intermediate" too', rampExclusion({ ...open, lifter: lifter({ age: 59 }) }) === null && rampExclusion({ ...open, lifter: lifter({ training_experience: ' Intermediate ' }) }) === null) // impossible on purpose (M6)
check('M6 reaches catch-up too: an unknown level is not a known non-beginner there either', lifter({ training_experience: 'expert' })?.experience === null) // impossible on purpose (M6)

// ---------------------------------------------------------------------------
console.log('\n3. The generated plan: week 1\'s main lifts ramp at the estimate, accessories keep the testing week, blocks re-calibrate')
const { p, m } = build({}, 'calibration-ramp|1')
const week1 = m.find(w => w.isCalibrationWeek)!
const ramped1 = week1.days.flatMap(d => d.exercises.filter(e => e.calibration_ramp === 'first'))
check('fixture: week 1 is the testing week, and every day whose main lift carries a weight has a ramp lift',
  !!week1 && ramped1.length >= 2 && week1.days.filter(d => d.exercises.some(e => e.tier === 'tier_1_primary' && e.suggested_load_kg != null)).every(d => d.exercises.some(e => e.calibration_ramp === 'first')), ramped1.map(e => e.name))
check('every ramp lift is its day\'s main lift for its pattern (tier 1)', ramped1.every(e => e.tier === 'tier_1_primary'))
check('every ramp lift carries the first ladder', ramped1.every(e => scheme(e) === FIRST), ramped1.map(scheme))
const warmSecs = (d: { warmup?: { general: { duration_seconds: number }[]; mobility: { duration_seconds: number }[]; ramp_ups: { sets: unknown[] }[]; total_seconds: number } }) =>
  d.warmup ? d.warmup.general.reduce((n, g) => n + g.duration_seconds, 0) + d.warmup.mobility.reduce((n, g) => n + g.duration_seconds, 0) + d.warmup.ramp_ups.reduce((n, r) => n + r.sets.length * 75, 0) - d.warmup.total_seconds : 0
const rampDays = m.flatMap(w => w.days.filter(d => d.exercises.some(e => e.calibration_ramp) && d.warmup))
check('the warm-up\'s minutes count the ramp\'s sets (75 s each, as every build-up set is), like any day\'s',
  rampDays.length > 0 && rampDays.every(d => warmSecs(d as never) === warmSecs(m.find(w => w.week_number === 2)!.days.find(x => x.day === d.day) as never)), rampDays.map(d => warmSecs(d as never)))
check('the day\'s warm-up block lists the same ladder for it', week1.days.every(d => d.exercises.filter(e => e.calibration_ramp).every(e => d.warmup == null || d.warmup.ramp_ups.some(r => r.exercise === e.name && r.sets.map(s => `${s.load_percent}x${s.reps}`).join(',') === FIRST))))
const priced = (ex: Exercise, calibration: boolean) => prescribeLoad(getExerciseEntry(ex.name)!, p, { targetRpeLabel: ex.intensity || '', isFirstBlock: true, sets: ex.sets, repRangeLabel: ex.reps, phase: week1.phase_label?.toLowerCase(), isCalibrationWeek: calibration, ...(calibration ? {} : { calibrationRamp: true }) }).starting_weight_kg
const rampPrices = ramped1.map(e => ({ n: e.name, kg: e.suggested_load_kg, est: priced(e, false), disc: priced(e, true) }))
// D1 (21 Dec 2026): it WAS printed at the estimate; an unverified target set is now the testing week's own price.
check('a ramp lift is printed at the testing week\'s discounted price, below the estimate (D1)', rampPrices.length > 0 && rampPrices.every(r => r.kg != null && r.disc != null && r.kg === r.disc && r.kg < (r.est ?? 0)), rampPrices)
const acc1 = week1.days.flatMap(d => d.exercises.filter(e => !e.calibration_ramp && e.suggested_load_kg != null && e.tier !== 'tier_0_primer'))
const accPrices = acc1.map(e => ({ n: e.name, kg: e.suggested_load_kg, disc: priced(e, true), est: priced(e, false) }))
check('fixture: week 1 has loaded accessories whose estimate is over their discount', accPrices.some(a => (a.est ?? 0) > (a.disc ?? 0)), accPrices)
check('no accessory is priced at the ramp lift\'s full estimate where the discount differs', accPrices.every(a => a.est === a.disc || (a.kg ?? 0) < (a.est ?? 0)), accPrices)
check('the testing week\'s note says the main lift builds up, never that every load starts light (only where it ramps)',
  /Main lifts build up in the session/.test(week1.coach_note ?? '') && !/Loads start deliberately light/.test(week1.coach_note ?? ''), week1.coach_note)
// M4: an edit (every edit path ends in settleWeek's warm-up rebuild) never leaves the mark with the usual build-up's sets.
const editDay = week1.days.find(d => d.exercises.some(e => e.calibration_ramp === 'first')) ?? week1.days[0]
const settled = settleWeek(week1, editDay.day, p).week.days.find(d => d.day === editDay.day)!
const settledRamps = settled.exercises.filter(e => e.calibration_ramp === 'first')
check('after an edit\'s settle, every ramp slot still carries its ladder, not the usual build-up (M4)', settledRamps.length > 0 && settledRamps.every(e => scheme(e) === FIRST), settledRamps.map(scheme))
check('...the warm-up block lists the same ladder, and its minutes count it (75 s a rung)', settledRamps.every(e => settled.warmup?.ramp_ups.some(r => r.exercise === e.name && r.sets.map(x => `${x.load_percent}x${x.reps}`).join(',') === FIRST)) && warmSecs(settled as never) === warmSecs(editDay as never), [warmSecs(settled as never), warmSecs(editDay as never)])
const removed = { ...week1, days: week1.days.map(d => d.day !== editDay.day ? d : { ...d, exercises: d.exercises.filter((e, i) => e.calibration_ramp || i !== d.exercises.length - 1) }) }
const afterRemove = settleWeek(removed, editDay.day, p).week.days.find(d => d.day === editDay.day)!
check('...and after removing another exercise from that day too', afterRemove.exercises.filter(e => e.calibration_ramp === 'first').every(e => scheme(e) === FIRST))
// L1: the mark and the estimate price travel together (the guard restored, both ways).
// The day as generation hands it to the stamp: no mark, the usual build-up (the warm-up rebuilt from its lifts).
const unmarked = { ...week1, days: week1.days.map(d => ({ ...d, exercises: d.exercises.map(e => ({ ...e, calibration_ramp: undefined })) })) }
const bare: typeof editDay = settleWeek(unmarked, editDay.day, p).week.days.find(d => d.day === editDay.day) ?? editDay
const mainName = (editDay.exercises.find(e => e.calibration_ramp === 'first') ?? editDay.exercises.find(e => e.tier === 'tier_1_primary') ?? editDay.exercises[0]).name
const accName = (editDay.exercises.find(e => e.name !== mainName && e.suggested_load_kg != null && e.tier !== 'tier_0_primer' && e.tier !== 'tier_1_primary') ?? editDay.exercises[1]).name
const levelFull = () => 'full' as const
const shipped = shipCalibrationRamp(bare, 'first', false, levelFull, new Set([mainName]), Infinity, p)
check('shipped: the lift priced at the estimate gets its mark, at its price', shipped.exercises.find(e => e.name === mainName)?.calibration_ramp === 'first' && shipped.exercises.find(e => e.name === mainName)?.suggested_load_kg === editDay.exercises.find(e => e.name === mainName)?.suggested_load_kg)
const unpriced = shipCalibrationRamp(bare, 'first', false, levelFull, new Set(), Infinity, p)
check('a main lift NOT priced at the estimate is never stamped (L1, one way)', unpriced.exercises.every(e => !e.calibration_ramp))
const orphaned = shipCalibrationRamp(bare, 'first', false, levelFull, new Set([mainName, accName]), Infinity, p)
const accBefore = editDay.exercises.find(e => e.name === accName)!
const accAfter = orphaned.exercises.find(e => e.name === accName)!
const accWant = prescribeLoad(getExerciseEntry(accName)!, p, { forceStartingWeightKg: (accBefore.suggested_load_kg ?? 0) * testingWeekFactor(p) }).starting_weight_kg
check('a lift priced at the estimate that ships WITHOUT its mark goes back to the testing week\'s discount (L1, the other way)',
  !accAfter.calibration_ramp && accAfter.suggested_load_kg === accWant && (accAfter.suggested_load_kg ?? 0) < (accBefore.suggested_load_kg ?? 0), [accBefore.suggested_load_kg, accAfter.suggested_load_kg, accWant])
check('...and a block start\'s ramp needs neither half (priced as the block is)', shipCalibrationRamp(bare, 'block', false, levelFull, new Set(), Infinity, p).exercises.some(e => e.calibration_ramp === 'block'))
// L2: the time fallback applies to a day already over his time as well as to one the rungs would push over.
const overBy = (secs: number) => shipCalibrationRamp(bare, 'first', false, levelFull, new Set([mainName]), secs, p).exercises.find(e => e.name === mainName)!
check('a day the ladder would push past his time keeps its usual build-up (the short form)', rampIsShort(overBy(estimateDaySeconds(shipCalibrationRamp(bare, 'first', false, levelFull, new Set([mainName]), Infinity, p)) - 1)))
check('a day ALREADY over his time takes the short form too: the rungs never add to an overrun (L2)', (() => { const e = overBy(estimateDaySeconds(bare) - 60); return e.calibration_ramp === 'first' && rampIsShort(e) })())
check('...and a day with room keeps the full ladder', !rampIsShort(overBy(Infinity)) && scheme(overBy(Infinity)) === FIRST)
const starts = m.filter(w => (w.block_number ?? 1) > 1 && w.week_in_block === 1)
check('fixture: three later block starts', starts.length === 3, starts.map(w => w.week_number))
check('every later block start\'s main lifts carry the block ramp (two rungs)', starts.every(w => w.days.filter(d => d.exercises.some(e => e.suggested_load_kg != null && e.tier === 'tier_1_primary')).every(d => d.exercises.some(e => e.calibration_ramp === 'block' && scheme(e) === BLOCK))), starts.map(w => w.days.map(d => d.exercises.filter(e => e.calibration_ramp).map(e => e.name))))
const strays = loaded(m).filter(({ w, ex }) => ex.calibration_ramp && !(w.isCalibrationWeek || ((w.block_number ?? 1) > 1 && w.week_in_block === 1)))
check('no other week carries a ramp (weeks 2-4 of each block, the deloads)', strays.length === 0, strays.map(s => `${s.w.week_number} ${s.ex.name}`))
const w2 = m.find(w => w.week_number === 2)!
const holds = ramped1.map(e => ({ n: e.name, w1: e.suggested_load_kg, w2: w2.days.flatMap(d => d.exercises).find(x => x.name === e.name)?.suggested_load_kg }))
check('unlogged, week 2 never prints a ramp lift below week 1 (it holds at the estimate: his 3 Dec rule for unlogged lifts)', holds.every(h => h.w2 == null || (h.w1 != null && h.w2 >= h.w1)), holds)

const short = build({ session_duration_preference: '20-30' }, 'calibration-ramp|short')
const shortRamps = short.m.find(w => w.isCalibrationWeek)!.days.flatMap(d => d.exercises.filter(e => e.calibration_ramp))
check('a 20-30 minute plan still tests the main lift, with no extra rungs (its build-up is not the ladder)', shortRamps.length > 0 && shortRamps.every(e => scheme(e) !== FIRST && rampIsShort(e)), shortRamps.map(e => `${e.name} ${scheme(e)}`))
const shortW1 = short.m.find(w => w.isCalibrationWeek)!
const shortDay = shortW1.days.find(d => d.exercises.some(e => e.calibration_ramp)) ?? shortW1.days[0]
const shortSettled = settleWeek(shortW1, shortDay.day, short.p).week.days.find(d => d.day === shortDay.day)!.exercises.filter(e => e.calibration_ramp)
check('a short ramp stays short through an edit (its usual build-up IS its form; M4 never adds the ladder there)', shortSettled.length > 0 && shortSettled.every(e => rampIsShort(e)), shortSettled.map(scheme))
const none = (label: string, over: Record<string, unknown>, extra?: (e: Exercise) => boolean) => {
  const g = build(over, `calibration-ramp|${label}`)
  const hits = loaded(g.m).filter(({ ex }) => ex.calibration_ramp && (!extra || extra(ex)))
  check(`generation: ${label} gets no ramp`, hits.length === 0, hits.slice(0, 4).map(h => `${h.w.week_number} ${h.ex.name}`))
  return g
}
// THE LIGHT RAMP (the lead's ruling, 12 Dec 2026): a beginner's testing-week main lifts build up lightly, at the testing
// week's discounted price; nothing else of theirs ramps.
const beg = build({ training_experience: 'beginner' }, 'calibration-ramp|a beginner')
const begW1 = beg.m.find(w => w.isCalibrationWeek)
check('fixture: the beginner still has a testing week', !!begW1)
check('...and its note is the testing week\'s own ("Loads start deliberately light")', /Loads start deliberately light/.test(begW1?.coach_note ?? ''), begW1?.coach_note)
const begLight = (begW1?.days ?? []).flatMap(d => d.exercises.filter(e => e.calibration_ramp === 'light'))
check('a beginner\'s testing-week main lifts carry the light ramp, and nothing of theirs carries another',
  begLight.length > 0 && loaded(beg.m).every(({ w, ex }) => !ex.calibration_ramp || (ex.calibration_ramp === 'light' && w.isCalibrationWeek)), begLight.map(e => e.name))
const LIGHT_BAR = '0x8,60x5', LIGHT = '40x8,60x5'
const begBar = begLight.filter(e => /Barbell|Squats|Deadlift|Bench Press/.test(e.name) && scheme(e).startsWith('0x'))
check('two light rungs: the empty bar then one step for a barbell lift, a light set then one step otherwise',
  begLight.every(e => [LIGHT_BAR, LIGHT].includes(scheme(e))) && begLight.some(e => scheme(e) === LIGHT_BAR), begLight.map(e => `${e.name} ${scheme(e)}`))
const begPriced = (ex: Exercise) => prescribeLoad(getExerciseEntry(ex.name)!, beg.p, { targetRpeLabel: ex.intensity || '', isFirstBlock: true, sets: ex.sets, repRangeLabel: ex.reps, phase: begW1!.phase_label?.toLowerCase(), isCalibrationWeek: true }).starting_weight_kg
check('their aim stays the testing week\'s discounted price', begLight.every(e => e.suggested_load_kg === begPriced(e)), begLight.map(e => [e.name, e.suggested_load_kg, begPriced(e)]))
const begCue = rampCueFor(begBar[0] ?? begLight[0])
const begRows = (() => { const r = formatRampSets(begBar[0] ?? begLight[0]); return r && r.kind === 'kg' ? r.sets.length : 0 })()
check('the light cue: "stop" early if it feels heavy, and no reps-left claim',
  /stop (the build-up )?early if it feels heavy/i.test(begCue ?? '') && !/left in the tank|\bmax|failure/i.test(begCue ?? ''), begCue)
check('...and it names only the rows the card draws (a middle rung under the bar drops out, and so does "one step")',
  /one step between/.test(begCue ?? '') === (begRows >= 2) && /^Set 1 finds your weight/.test(begCue ?? '') === (begRows === 0), { begCue, begRows })
const begAll = begLight.map(e => { const r = formatRampSets(e); const n = r && r.kind === 'kg' ? r.sets.length : 0; return { n, cue: rampCueFor(e) ?? '' } })
check('...on every light lift of the plan: two rows "one step between", one "first", none the plain set-1 line',
  begAll.every(({ n, cue }) => n >= 2 ? /one step between/.test(cue) : n === 1 ? / first\. Stop/.test(cue) : /^Set 1 finds your weight/.test(cue)), begAll)
const barCue = begAll.find(x => / first\. Stop|one step between/.test(x.cue) && /the empty bar/.test(x.cue))
check('fixture: a beginner barbell lift heavy enough to build up from the empty bar says so', !!barCue, begAll)
const offBar = { ...begLight[0], suggested_load_kg: 60, suggested_load: '~60kg', calibration_ramp: 'light' as const, ramp_up: { exercise: begLight[0].name, abbreviated: false, sets: [{ set_number: 1, load_percent: 40, reps: 8, note: '' }, { set_number: 2, load_percent: 60, reps: 5, note: '' }] } }
check('a light ramp off the bar says a light set instead, and both its rows (at 60kg both are drawn)', /: a light set, then one step between/.test(rampCueFor(offBar) ?? ''), rampCueFor(offBar))
const begDay = begW1!.days.find(d => d.exercises.some(e => e.calibration_ramp === 'light'))!
const begLift = begDay.exercises.find(e => e.calibration_ramp === 'light')!
const begLog = [set(begLift.name, (begLift.suggested_load_kg ?? 20) + 20, 10, 5, 1), set(begLift.name, (begLift.suggested_load_kg ?? 20) + 20, 10, 5, 2)]
const begAfter = planCalibrationAnchors(beg.m, beg.p, begW1!.week_number, begDay.day, begLog, DAY).next
const begLater = (plan: MesocycleWeek[]) => JSON.stringify(plan.filter(w => (w.block_number ?? 1) > 1).map(w => w.days.map(d => d.exercises.filter(e => e.name === begLift.name).map(e => e.suggested_load_kg))))
check('their later blocks are never priced from the ramp (item 4 does not apply; the 3 Dec clamp stays)', begLater(begAfter) === begLater(beg.m))
const upAfter = planCalibrationAnchors(beg.m, { ...beg.p, training_experience: 'intermediate' } as UserProfile, begW1!.week_number, begDay.day, begLog, DAY).next
check('...even once his level reads higher: a light ramp\'s sets never price the later blocks', begLater(upAfter) === begLater(beg.m))
check('...while their answer still moves next week, as the probe does', JSON.stringify(begAfter.find(w => w.week_number === begW1!.week_number + 1)) !== JSON.stringify(beg.m.find(w => w.week_number === begW1!.week_number + 1)))
check('the card keeps a light ramp for a lifter still light; a FULL ramp for a lifter now a beginner stands down to the testing week',
  withRampStoodDown(begLift, KNOWN(beg.p), beg.p) === begLift && withRampStoodDown((ramped1[0] ?? week1.days[0].exercises[0]), KNOWN({ ...p, training_experience: 'beginner' } as UserProfile), { ...p, training_experience: 'beginner' } as UserProfile).calibration_ramp == null)
for (const [label, over] of [['aged 66', { age: 66 }], ['an age not known', { age: null }]] as [string, Record<string, unknown>][]) {
  const g = build(over, `calibration-ramp|${label}`)
  const gw1 = g.m.find(w => w.isCalibrationWeek)
  const lights = (gw1?.days ?? []).flatMap(d => d.exercises.filter(e => e.calibration_ramp))
  const discounted = lights.map(e => [e.name, e.suggested_load_kg, prescribeLoad(getExerciseEntry(e.name)!, g.p, { targetRpeLabel: e.intensity || '', isFirstBlock: true, sets: e.sets, repRangeLabel: e.reps, phase: gw1!.phase_label?.toLowerCase(), isCalibrationWeek: true }).starting_weight_kg])
  check(`generation: ${label} gets only the LIGHT ramp, on the testing week, at the discounted testing price (M3)`,
    lights.length > 0 && lights.every(e => e.calibration_ramp === 'light') && discounted.every(d => d[1] === d[2]) && loaded(g.m).every(({ w, ex }) => !ex.calibration_ramp || w.isCalibrationWeek), discounted)
}
// L3: the cue names the rows the grid DRAWS after a typed set 1 re-works them (liveRamp), not the printed ones.
const lightLift = begBar[0] ?? begLight[0]
check('the cue follows the rows on screen: two drawn say "one step between", one drawn says "first", none drawn is the plain set-1 line (L3)',
  /one step between/.test(rampCueFor(lightLift, { rows: 2, fromBar: true }) ?? '') && / first\. Stop/.test(rampCueFor(lightLift, { rows: 1, fromBar: true }) ?? '')
  && /^Set 1 finds your weight/.test(rampCueFor(lightLift, { rows: 0, fromBar: true }) ?? '') && /a light set/.test(rampCueFor(lightLift, { rows: 2, fromBar: false }) ?? ''))
const gridSrc = readFileSync('src/components/exercise/SetGrid.tsx', 'utf8').replace(/\/\/.*$/gm, '')
const rowSrc = readFileSync('src/components/exercise/ExerciseRow.tsx', 'utf8').replace(/\/\/.*$/gm, '')
check('source: the grid reports the LIVE build-up rows (after a typed set 1) and the row hands them to the cue (L3)',
  /const drawnRows = rampKind === 'kg' \? \(liveRampSets\?\.length \?\? 0\) : null/.test(gridSrc) && /onBuildUpDrawn\?\.\(\{ rows: drawnRows, fromBar: drawnFromBar \}\)/.test(gridSrc)
  && /onBuildUpDrawn=\{onDrawn\}/.test(rowSrc) && /setDrawnRamp\(prev =>/.test(rowSrc) && /const rampCue = rampCueFor\(ex, drawnRamp\)/.test(rowSrc))
// L3: the warm-up chip counts what is drawn; the week view and the peek draw the stood-down form for what is known.
const wu = editDay.warmup!
const rampName = mainName
const printedRungs = wu.ramp_ups.find(r => r.exercise === rampName)?.sets.length ?? 0
const asDrawn = warmupAsDrawn(wu, new Map([[rampName, 1]]))!
check('the warm-up as drawn: a ladder drawn as one row costs one row\'s 75 s, not the printed rungs (L3)', printedRungs === 3 && asDrawn.total_seconds === wu.total_seconds - 2 * 75 && asDrawn.ramp_ups.find(r => r.exercise === rampName)?.sets.length === 1, [printedRungs, wu.total_seconds, asDrawn.total_seconds])
const noneDrawn = warmupAsDrawn(wu, new Map([[rampName, 0]]))!
check('...a lift drawing no build-up leaves the list (one move fewer) and its minutes', noneDrawn.ramp_ups.length === wu.ramp_ups.length - 1 && noneDrawn.total_seconds === wu.total_seconds - 3 * 75)
check('...and nothing differing is the same object', warmupAsDrawn(wu, new Map([[rampName, 3]])) === wu)
const panelSrc2 = readFileSync('src/components/exercise/TodayPanel.tsx', 'utf8').replace(/\/\/.*$/gm, '')
check('source: the chip is drawn from the warm-up as drawn, each row\'s build-up from the row as the card shows it (or as its grid reports)',
  /warmup=\{warmupAsDrawn\(workout!\.warmup, buildUpDrawn\)/.test(panelSrc2) && /formatRampSets\(liveRowExercise\(ex,/.test(panelSrc2) && /reportedBuildUp\[ex\.name\] \?\?/.test(panelSrc2) && /onBuildUpDrawn=\{reportBuildUp\}/.test(panelSrc2))
check('source: the week view and the peek draw TODAY as the card does and any other day stood down (item 7)',
  /rampFacts=\{\{ ramp: cell\.date === today \? rampToday : RAMP_NOT_KNOWN_TODAY, profile \}\}/.test(panelSrc2) && /rampFacts=\{\{ ramp: peekDate === today \? rampToday : RAMP_NOT_KNOWN_TODAY, profile \}\}/.test(panelSrc2)
  && /rampFacts=\{workout === todayAsCard \? undefined : \{ ramp: RAMP_NOT_KNOWN_TODAY, profile: poolProfile \}\}/.test(readFileSync('src/components/exercise/ProgramBrowse.tsx', 'utf8').replace(/\/\/.*$/gm, ''))
  && /withRampStoodDown\(ex, rampFacts\.ramp, rampFacts\.profile \?\? undefined\)/.test(readFileSync('src/components/exercise/ReadOnlyDayList.tsx', 'utf8')) && /rampFacts=\{rampFacts\}/.test(readFileSync('src/components/exercise/PeekPanel.tsx', 'utf8')))
// THE PROGRAM FOLLOWS IT (the lead's ruling): a plan with the age not known prints its testing week at no more than 0.70
// of each lift's own undamped estimate (one plate step for rounding), on lifts where 0.70 and 0.85 differ by more.
const unknownAge = build({ age: null }, 'calibration-ramp|age-cap')
const uW1 = unknownAge.m.find(w => w.isCalibrationWeek)!
const capRows = uW1.days.flatMap(d => d.exercises.filter(e => e.suggested_load_kg != null && e.tier !== 'tier_0_primer' && !e.calibration_ramp)).flatMap(e => {
  const en = getExerciseEntry(e.name); if (!en) return []
  const est = prescribeLoad(en, unknownAge.p, { targetRpeLabel: e.intensity || '', sets: e.sets, repRangeLabel: e.reps }).starting_weight_kg
  const step = getLoadIncrementKg(en, categorize(en), est ?? 0)
  return est ? [{ n: e.name, kg: e.suggested_load_kg!, est, step }] : []
})
const binding = capRows.filter(r => r.est * 0.15 > 2 * r.step)
check('the program prints an age-unknown testing week at 0.70 of the estimate, not 0.85, where the two differ (the lead\'s ruling)',
  binding.length > 0 && binding.every(r => r.kg <= r.est * 0.70 + r.step), binding.slice(0, 5))
none('a flagged knee, on a lift that loads the knee', { injuries: ['knee'] }, e => (getExerciseEntry(e.name)?.loads_joints ?? []).includes('knee'))
none('pregnancy (any stage)', { health_conditions: ['pregnancy'], gender: 'female' })
none('a level not known', { training_experience: null })
const known = build({ skip_calibration_week: true, known_squat_kg: 100, known_bench_kg: 80, known_deadlift_kg: 120 } as Record<string, unknown>, 'calibration-ramp|known')
check('known lifts: no testing week, so no first ramp', !known.m.some(w => w.isCalibrationWeek) && !loaded(known.m).some(({ ex }) => ex.calibration_ramp === 'first'))
const knownCats = loaded(known.m).filter(({ w, ex }) => (w.block_number ?? 1) > 1 && w.week_in_block === 1 && ex.tier === 'tier_1_primary' && /Squat|Bench|Deadlift/.test(ex.name) && !/Front|Sumo|Trap/.test(ex.name))
check('fixture: the known-lifts plan has a squat, bench or deadlift as a block start\'s main lift', knownCats.length > 0, knownCats.length)
check('a lift he gave at setup never ramps, at a block start either (the lead\'s hard list)', knownCats.every(({ ex }) => !ex.calibration_ramp), knownCats.filter(({ ex }) => ex.calibration_ramp).map(({ ex }) => ex.name))

const rules = (plan: MesocycleWeek[]) => new Set(Object.values(scorePlan(p, plan, 'calibration-ramp', { skipComparisons: true }).dimensions).flatMap(d => d.deductions.map(x => x.rule)))
const unramped = m.map(w => ({ ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => (e.calibration_ramp === 'first' ? { ...e, calibration_ramp: undefined } : e)) })) }))
const withRamp = rules(m), without = rules(unramped)
check('the scorer reads a ramp lift as tested, not as a calibration week that is not conservative or a stalled load',
  !withRamp.has('calibration_not_conservative') && !withRamp.has('load_not_progressing'), [...withRamp])
// 17 Dec 2026 (weekly progression): a ramp lift no longer holds at the estimate unlogged; it climbs a step every loading
// week like every other lift (two steps by week 3, more than the scorer's 3%), so with or without its mark neither rule
// fires. The scorer's exemption stays for a ramp lift whose weeks cannot climb; this plan no longer holds one, and the
// check that stood here (that taking the marks off trips both) is replaced by the property that replaced its cause.
check('...and a ramp lift climbs on its own now: with the marks taken off, still neither rule', !without.has('load_not_progressing') && !without.has('calibration_not_conservative'), [...without])

// ---------------------------------------------------------------------------
console.log('\n4. The card: the ramp\'s words on its main lift, and the stand-down when an exclusion holds today')
const benchW1 = ramped1.find(e => e.name === 'Barbell Bench Press') ?? (ramped1[0] ?? week1.days[0].exercises[0])
const cue = rampCueFor(benchW1)
check('the cue names the aim and the reps: "Build up to about X for N reps, 2 or 3 left in the tank"',
  cue != null && cue.startsWith(`Build up to about ${String(benchW1.suggested_load).replace(/^~/, '')} for ${benchW1.reps} reps, 2 or 3 left in the tank`), cue)
check('its words make no new claim: never "max" and never "failure"', !!cue && !/\bmax|failure/i.test(cue))
const blockEx = starts[0]?.days.flatMap(d => d.exercises).find(e => e.calibration_ramp === 'block') ?? benchW1
check('a block start\'s cue says the block', /^New block: build up to about /.test(rampCueFor(blockEx) ?? ''), rampCueFor(blockEx))
check('a short session\'s cue makes set 1 the test', /^Set 1 finds your weight: aim for about /.test(rampCueFor(shortRamps[0] ?? benchW1) ?? ''), rampCueFor(shortRamps[0] ?? benchW1))
check('no ramp, no cue; a weight held at his stated limit keeps the testing week\'s own cue',
  rampCueFor({ ...benchW1, calibration_ramp: undefined }) === null && rampCueFor({ ...benchW1, load_hold: 'stated_limit' }) === null)
const down = withRampStoodDown(benchW1, EASED(p), p)
// D1: the printed weight IS the testing week's price now, so standing down keeps it for a lifter whose factor reads the same.
const wantKg = benchW1.suggested_load_kg
check('first session back after a break: the ramp stands down (no ramp, the usual build-up, the printed testing-week weight kept: D1)',
  down.calibration_ramp == null && scheme(down) !== FIRST && down.suggested_load_kg === wantKg && wantKg != null, { kg: down.suggested_load_kg, wantKg, s: scheme(down) })
const knee = withRampStoodDown(ramped1.find(e => (getExerciseEntry(e.name)?.loads_joints ?? []).includes('knee')) ?? benchW1, KNOWN({ ...p, injuries: ['knee', 'shoulder', 'lower_back'] } as UserProfile), { ...p, injuries: ['knee', 'shoulder', 'lower_back'] } as UserProfile)
check('a joint flagged since (a temporary ease-off on the profile the card is given): stood down', knee.calibration_ramp == null)
// D1: the printed weight is at the most generous testing-week factor (0.85), so a stand-down to factor f is printed x f / 0.85.
const kgAt = (f: number) => prescribeLoad(bench, p, { forceStartingWeightKg: (benchW1.suggested_load_kg ?? 0) * Math.min(1, f / 0.85) }).starting_weight_kg
const noProf = withRampStoodDown(benchW1, KNOWN(undefined), undefined)
check('no profile read: stood down (not known)', noProf.calibration_ramp == null)
check('...and the WEIGHT is the smallest testing-week discount (0.55), never the estimate (H3)', noProf.suggested_load_kg === kgAt(0.55) && (noProf.suggested_load_kg ?? 0) < (benchW1.suggested_load_kg ?? 0), [noProf.suggested_load_kg, kgAt(0.55)])
const oddProf = { ...p, training_experience: 'expert' } as unknown as UserProfile // impossible on purpose (M6)
const oddLevel = withRampStoodDown(benchW1, KNOWN(oddProf), oddProf)
check('a level the app does not know: stood down at the smallest discount (M6 + H3)', oddLevel.calibration_ramp == null && oddLevel.suggested_load_kg === kgAt(0.55), oddLevel.suggested_load_kg)
const noAge = withRampStoodDown(benchW1, KNOWN({ ...p, age: null } as unknown as UserProfile), { ...p, age: null } as unknown as UserProfile)
check('an age not known since: stood down (M3), at the testing week\'s own factor (the program prints the same)', noAge.calibration_ramp == null && noAge.suggested_load_kg === kgAt(testingWeekFactor({ ...p, age: null } as never)), [noAge.suggested_load_kg])
check('the testing week caps at 0.70 with the age NOT KNOWN, as from 60 (the lead\'s ruling); a known 34 keeps 0.85',
  testingWeekFactor({ training_experience: 'intermediate', age: null } as never) === 0.70 && testingWeekFactor({ training_experience: 'intermediate', age: undefined } as never) === 0.70
  && testingWeekFactor({ training_experience: 'intermediate', age: 34 }) === 0.85 && testingWeekFactor({ training_experience: 'beginner', age: null } as never) === 0.55)
check('...so the card stands an age-unknown ramp down at 0.70 (the card and the program read one factor)', noAge.suggested_load_kg === kgAt(0.70), [noAge.suggested_load_kg, kgAt(0.70)])
const old66 = withRampStoodDown(benchW1, KNOWN({ ...p, age: 66 } as unknown as UserProfile), { ...p, age: 66 } as unknown as UserProfile)
check('aged 66 since: stood down at the from-60 cap (0.70)', old66.calibration_ramp == null && old66.suggested_load_kg === kgAt(0.70), old66.suggested_load_kg)
check('nothing excluded: the row is the plan\'s, untouched', withRampStoodDown(benchW1, KNOWN(p), p) === benchW1)
check('a block ramp stands down too, without the testing week\'s discount', (() => { const d = withRampStoodDown(blockEx, EASED(p), p); return d.calibration_ramp == null && d.suggested_load_kg === blockEx.suggested_load_kg })())

// ---------------------------------------------------------------------------
console.log('\n5. The printed plan follows the ramp: later blocks priced from the calibrated max (a fake log)')
const day1 = week1.days.find(d => d.exercises.some(e => e.calibration_ramp === 'first')) ?? editDay
const lift = day1.exercises.find(e => e.calibration_ramp === 'first') ?? day1.exercises.find(e => e.name === mainName)!
const acc = day1.exercises.find(e => !e.calibration_ramp && e.name !== lift.name && e.suggested_load_kg != null && e.tier !== 'tier_0_primer')!
const liftKg = (lift.suggested_load_kg ?? 0) + 10
const log: ExerciseSetLog[] = [
  set(lift.name, liftKg * 0.4, 8, null, 1, true), set(lift.name, liftKg * 0.6, 5, null, 2, true),
  set(lift.name, liftKg, 10, 7, 1), set(lift.name, liftKg, 10, 7, 2), set(lift.name, liftKg, 9, 7, 3),
  set(acc.name, acc.suggested_load_kg ?? 10, 12, 7, 1),
  // another lift's set, far heavier: the max is read per lift, never off the session's best set.
  set('Leg Press', 400, 12, 7, 1),
]
const liftEv = calibratedMaxKg(log.filter(s => s.exercise_name === lift.name), lift.reps)!
const maxKg = liftEv.maxKg
check('fixture: the max is read off the working sets (the best: 10 reps with 3 left)', Math.abs(maxKg - liftKg * (1 + 13 / 30)) < 1e-9, liftEv)
const after = planCalibrationAnchors(m, p, week1.week_number, day1.day, log, DAY).next
const entry = getExerciseEntry(lift.name)!
const shape = progressionShape(lift.name, lifterContextOf(p) ?? {})
const later = (plan: MesocycleWeek[], name: string) => plan.filter(w => (w.block_number ?? 1) > 1).sort((a, b) => a.week_number - b.week_number)
  .map(w => ({ w, ex: w.days.flatMap(d => d.exercises).filter(e => e.name === name && e.suggested_load_kg != null) }))
  .filter(x => x.ex.length > 0)
let prev: number | null = null
for (const w of after.filter(x => (x.block_number ?? 1) === 1 && !x.is_deload)) for (const e of w.days.flatMap(d => d.exercises)) if (e.name === lift.name && e.suggested_load_kg != null) prev = e.suggested_load_kg
const priceErrs: string[] = []
let movedPastGenerated = 0
for (const { w, ex } of later(after, lift.name)) {
  let weekKg: number | null = null
  for (const e of ex) {
    let target: number
    if (w.is_deload) target = (prev ?? 0) * DELOAD_LOAD_FRACTION
    else {
      target = Math.min(priceFromMaxKg(maxKg, e.reps, reserveFromIntensity(e.intensity))!, liftEv.ceilingKg)
      if (prev != null) target = Math.min(target, sessionRaiseCeilingKg(prev, getLoadIncrementKg(entry, categorize(entry), prev), shape))
    }
    const want = prescribeLoad(entry, p, { targetRpeLabel: e.intensity || '', isFirstBlock: false, sets: e.sets, repRangeLabel: e.reps, forceStartingWeightKg: target }).starting_weight_kg
    if (e.suggested_load_kg !== want) priceErrs.push(`wk${w.week_number} ${e.suggested_load_kg} want ${want}`)
    if (!w.is_deload) weekKg = weekKg == null ? e.suggested_load_kg! : Math.min(weekKg, e.suggested_load_kg!)
    const gen = m.find(x => x.week_number === w.week_number)!.days.flatMap(d => d.exercises).find(x => x.name === lift.name)
    if (gen?.suggested_load_kg != null && e.suggested_load_kg! > gen.suggested_load_kg) movedPastGenerated++
  }
  if (weekKg != null) prev = weekKg
}
const own = (plan: MesocycleWeek[]) => plan.find(w => w.week_number === week1.week_number)!.days.find(d => d.day === day1.day)!.exercises.find(e => e.name === lift.name)?.suggested_load_kg
check('the testing week\'s own printed number is left as the record (only later weeks move)', own(after) === own(m), [own(m), own(after)])
check('fixture: the lift appears in later blocks', later(after, lift.name).length >= 9, later(after, lift.name).length)
check('every later week prices the lift from the max at its own reps and effort, one session\'s move a week, the deload its fraction', priceErrs.length === 0, priceErrs.slice(0, 5))
check('and that took the printed plan past the standards estimate he proved more than (the point of Decision 1)', movedPastGenerated > 0, movedPastGenerated)
const accLater = (plan: MesocycleWeek[]) => later(plan, acc.name).map(x => x.ex.map(e => e.suggested_load_kg).join('/')).join(',')
const capKg = (lift.suggested_load_kg ?? 40) + 2.5
const capped = priceLaterBlocksFromMax(m, p, lift.name, { maxKg: liftKg * 3, ceilingKg: capKg }, 1, lifterContextOf(p))
const overCap = later(capped, lift.name).flatMap(({ w, ex }) => ex.filter(e => (e.suggested_load_kg ?? 0) > capKg + 2.5).map(e => `wk${w.week_number} ${e.suggested_load_kg}`))
check('no later week is priced past the evidence\'s ceiling, whatever the max (H1: the cap over what he lifted)', overCap.length === 0 && later(capped, lift.name).length > 0, overCap.slice(0, 5))
// M2: an ESTIMATE, never history. Its own source, the coach calls it an estimate, and it stays inside the clamps.
const laterRows = later(after, lift.name).flatMap(({ w, ex }) => ex.filter(e => e.suggested_load_kg !== m.find(x => x.week_number === w.week_number)!.days.flatMap(d => d.exercises).find(x => x.name === lift.name)?.suggested_load_kg))
check('every later row the ramp priced carries its own source (ramp_estimate), never load_from_log (M2)', laterRows.length > 0 && laterRows.every(e => e.load_source === 'ramp_estimate' && !e.load_from_log), laterRows.map(e => [e.load_source, e.load_from_log]))
check('...the coach calls it an estimate from the testing week, never his history', laterRows.every(e => coachLoadSourceKey(e, false) === 'ramp_estimate') && /estimated from your testing week/.test(coachLoadSourceWords('ramp_estimate', laterRows[0] ?? lift)))
check('...and every screen draws it as an estimate (the chip\'s own words, nothing new on screen)', shownLoadSource('ramp_estimate') === 'estimate' && isUnverifiedLoadSource('ramp_estimate') && shownLoadSource('known_weight') === 'known_weight')
// The clamps: an incline press priced above the day's flat press comes back under it (incline never over flat, 0.9).
const clampFixture = m.map(w => (w.block_number ?? 1) < 2 ? w : { ...w, days: w.days.map((d, i) => i !== 0 ? d : { ...d, exercises: [
  { ...lift, name: 'Incline Barbell Bench Press', suggested_load_kg: 40, suggested_load: '~40kg', load_hold: undefined, load_from_log: undefined, weight_set_by_user: undefined, block_hold_note: undefined },
  { ...lift, name: 'Barbell Bench Press', suggested_load_kg: 50, suggested_load: '~50kg', load_hold: undefined, calibration_ramp: undefined },
  // a curl over the day's press ceiling: the coherence pass WOULD lower it, and the ramp must not be the road that does
  { ...lift, name: 'Barbell Curls', suggested_load_kg: 45, suggested_load: '~45kg', load_hold: undefined, calibration_ramp: undefined },
] }) })
const inclinePriced = priceLaterBlocksFromMax(clampFixture, p, 'Incline Barbell Bench Press', { maxKg: 200, ceilingKg: 200 }, 1, lifterContextOf(p))
const inclineRows = inclinePriced.filter(w => (w.block_number ?? 1) > 1 && !w.is_deload).map(w => ({ inc: w.days[0].exercises[0], flat: w.days[0].exercises[1], curl: w.days[0].exercises[2] }))
check('a repriced lift stays inside the coherence clamps: an incline never over the day\'s flat press, marked as a coherence hold (M2)',
  inclineRows.length > 0 && inclineRows.every(r => (r.inc.suggested_load_kg ?? 0) <= (r.flat.suggested_load_kg ?? 0)) && inclineRows[0].inc.load_hold === 'coherence', inclineRows.slice(0, 3).map(r => [r.inc.suggested_load_kg, r.flat.suggested_load_kg, r.inc.load_hold]))
const curlWould = (() => { const c: typeof clampFixture[number]['days'] = JSON.parse(JSON.stringify(clampFixture.find(w => (w.block_number ?? 1) > 1)!.days)); enforceLoadCoherence(c); return c[0].exercises[2].suggested_load_kg })()
check('fixture: the coherence pass would lower that curl on its own', (curlWould ?? 45) < 45, curlWould)
check('...and another lift the clamps LOWER on a repriced day comes down too, with its hold (item 3); the flat press is not moved', inclineRows.every(r => r.flat.suggested_load_kg === 50 && r.curl.suggested_load_kg === curlWould && r.curl.load_hold === 'coherence'), inclineRows.slice(0, 2).map(r => [r.flat.suggested_load_kg, r.curl.suggested_load_kg, r.curl.load_hold]))
// THE RULING'S OWN CASE (item 3): the ramp proved the main lift LIGHTER, and a one-sided press held at 0.65 of it comes down
// with it, with a hold. A raised main lift never drags another lift UP.
const pairFixture = (mainKg: number, oneArmKg: number) => m.map(w => (w.block_number ?? 1) < 2 ? w : { ...w, days: w.days.map((d, i) => i !== 0 ? d : { ...d, exercises: [
  { ...lift, name: 'Barbell Bench Press', suggested_load_kg: mainKg, suggested_load: `~${mainKg}kg`, load_hold: undefined, load_from_log: undefined, weight_set_by_user: undefined, block_hold_note: undefined, calibration_ramp: undefined },
  { ...lift, name: 'Single-Arm Dumbbell Bench Press', suggested_load_kg: oneArmKg, suggested_load: `~${oneArmKg}kg`, load_hold: undefined, load_from_log: undefined, weight_set_by_user: undefined, calibration_ramp: undefined },
] }) })
const lowered = priceLaterBlocksFromMax(pairFixture(80, 40), p, 'Barbell Bench Press', { maxKg: 60, ceilingKg: 60 }, 1, lifterContextOf(p))
const lowRows = lowered.filter(w => (w.block_number ?? 1) > 1 && !w.is_deload).map(w => ({ main: w.days[0].exercises[0], arm: w.days[0].exercises[1] }))
check('a ramp that LOWERS the main lift brings the one-sided press held against it down too (never above 0.65 of it), with a hold (item 3)',
  lowRows.length > 0 && lowRows.every(r => (r.main.suggested_load_kg ?? 0) < 80 && (r.arm.suggested_load_kg ?? 99) <= Math.ceil((r.main.suggested_load_kg ?? 0) * 0.65 + 2.5) && (r.arm.suggested_load_kg ?? 99) < 40 && !!r.arm.load_hold),
  lowRows.slice(0, 3).map(r => [r.main.suggested_load_kg, r.arm.suggested_load_kg, r.arm.load_hold]))
const raised = priceLaterBlocksFromMax(pairFixture(40, 20), p, 'Barbell Bench Press', { maxKg: 200, ceilingKg: 200 }, 1, lifterContextOf(p))
const raisedRows = raised.filter(w => (w.block_number ?? 1) > 1 && !w.is_deload).map(w => w.days[0].exercises)
check('...and a ramp that RAISES the main lift never drags another lift up: every other row at or under its own number',
  raisedRows.length > 0 && raisedRows.some(r => (r[0].suggested_load_kg ?? 0) > 40) && raisedRows.every(r => r[1].suggested_load_kg === 20 && r[1].load_hold === undefined), raisedRows.slice(0, 2).map(r => [r[0].suggested_load_kg, r[1].suggested_load_kg]))
// M5: never over his own weight, a weight written from what he lifted, or a block-review hold.
const marked = (mark: Partial<Exercise>) => m.map(w => (w.block_number ?? 1) < 2 ? w : { ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => e.name === lift.name ? { ...e, ...mark } : e) })) })
for (const [label, mark] of [['his own weight for the week', { weight_set_by_user: true }], ['a weight written from what he lifted (or a lowering)', { load_from_log: true }], ['a block-review hold', { block_hold_note: 'held' }]] as [string, Partial<Exercise>][]) {
  const src = marked(mark)
  const r = priceLaterBlocksFromMax(src, p, lift.name, liftEv, 1, lifterContextOf(p))
  check(`the ramp never reprices a row another road set: ${label} (M5)`, r === src || JSON.stringify(r) === JSON.stringify(src))
}
const stampSlot = (plan: MesocycleWeek[]) => plan.find(w => w.week_number === week1.week_number)!.days.find(d => d.day === day1.day)!.exercises.find(e => e.name === lift.name)
check('the ramp slot records the max its later blocks were priced from (evidence once, M5)', stampSlot(after)?.ramp_priced_max_kg === Math.round(maxKg * 100) / 100, stampSlot(after)?.ramp_priced_max_kg)
const edited = after.map(w => (w.block_number ?? 1) < 2 ? w : { ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => e.name === lift.name ? { ...e, suggested_load_kg: 20, suggested_load: '~20kg' } : e) })) })
check('...so the SAME sets read again (another Finish, a re-open) never overwrite what was changed since (M5)', JSON.stringify(planCalibrationAnchors(edited, p, week1.week_number, day1.day, log, DAY).next.filter(w => (w.block_number ?? 1) > 1)) === JSON.stringify(edited.filter(w => (w.block_number ?? 1) > 1)))
const moreLog = [...log, set(lift.name, liftKg + 10, 10, 7, 4)]
check('...while different evidence (a heavier set added) prices them again', JSON.stringify(planCalibrationAnchors(edited, p, week1.week_number, day1.day, moreLog, DAY).next.filter(w => (w.block_number ?? 1) > 1)) !== JSON.stringify(edited.filter(w => (w.block_number ?? 1) > 1)))
check('a lift without the ramp keeps its later blocks (his 3 Dec rule for it stands)', accLater(after) === accLater(m))
check('the same sets read twice move nothing more (the max is read from the log, the plan does not drift)',
  JSON.stringify(planCalibrationAnchors(after, p, week1.week_number, day1.day, log, DAY).next.map(w => w.days)) === JSON.stringify(after.map(w => w.days)))
const hardLog = [set(lift.name, lift.suggested_load_kg ?? 50, 6, 9.5, 1)]
const hardAfter = planCalibrationAnchors(m, p, week1.week_number, day1.day, hardLog, DAY).next
const hardMax = calibratedMaxKg(hardLog, lift.reps)!.maxKg
const firstLater = later(hardAfter, lift.name).find(x => !x.w.is_deload)!
check('a Hard, short set prices the later blocks DOWN from it too (both ways)',
  firstLater.ex.every(e => (e.suggested_load_kg ?? 0) <= Math.ceil((priceFromMaxKg(hardMax, e.reps, reserveFromIntensity(e.intensity)) ?? 0) + 2.5)), firstLater.ex.map(e => e.suggested_load_kg))
// THE WIDER FIXTURES (the lead's review of 3d32785): §5 on more than one intermediate aged 34 with typed answers.
const laterOf = (plan: MesocycleWeek[]) => JSON.stringify(later(plan, lift.name).map(({ w, ex }) => [w.week_number, ex.map(e => e.suggested_load_kg)]))
const laterBefore = laterOf(m)
for (const [label, prof, facts] of [
  ['pregnant', { ...p, health_conditions: ['pregnancy'], gender: 'female' }, DAY],
  ['a joint the lift loads flagged (a temporary ease-off laid over)', constraintProfile(p, { temporaryInjuries: ['knees', 'shoulders', 'lower_back', 'elbows', 'wrists', 'hips'], temporaryEquipment: null }), DAY],
  ['a break (layoff-eased)', p, { liftEased: () => true, adaptationsKnown: true }],
  ['the profile\'s injuries not read', { ...p, injuries: null }, DAY],
  ['aged 66', { ...p, age: 66 }, DAY],
  ['age not known', { ...p, age: null }, DAY],
] as [string, Record<string, unknown>, RampFinishFacts][]) {
  check(`§5 the later blocks are not priced from the ramp: ${label}`, laterOf(planCalibrationAnchors(m, prof as unknown as UserProfile, week1.week_number, day1.day, log, facts).next) === laterBefore)
}
const tickLog = [set(lift.name, liftKg, Number((lift.reps ?? '8').match(/\d+$/)?.[0] ?? 8), null, 1), set(lift.name, liftKg, Number((lift.reps ?? '8').match(/\d+$/)?.[0] ?? 8), null, 2)]
const tickPlan = planCalibrationAnchors(m, p, week1.week_number, day1.day, tickLog, DAY).next
const overTick = later(tickPlan, lift.name).flatMap(({ ex }) => ex.filter(e => (e.suggested_load_kg ?? 0) > liftKg + 2.5)).map(e => e.suggested_load_kg)
check('§5 untyped ticks: no later week past the ticked weight (done as prescribed, never extrapolated)', later(tickPlan, lift.name).length > 0 && overTick.length === 0, overTick.slice(0, 4))
const noisy = [...log, { ...set(lift.name, liftKg * 0.7, 25, null, 3), drop_index: 1 } as ExerciseSetLog, set(lift.name, liftKg, 60, 5, 6)]
check('§5 a drop set and an impossible set in the log price the later blocks exactly as without them', laterOf(planCalibrationAnchors(m, p, week1.week_number, day1.day, noisy, DAY).next) === laterOf(after))
const barredAfter = planCalibrationAnchors(m, { ...p, training_experience: 'beginner' } as UserProfile, week1.week_number, day1.day, log, DAY).next
check('a lifter barred since (now a beginner) is not repriced past the plan', accLater(barredAfter) === accLater(m) && later(barredAfter, lift.name).every(({ w, ex }) => ex.every(e => e.suggested_load_kg === m.find(x => x.week_number === w.week_number)!.days.flatMap(d => d.exercises).find(x => x.name === lift.name)?.suggested_load_kg)))

// ---------------------------------------------------------------------------
console.log('\n6. The block start re-calibrates: its answer re-anchors the block, in place of the offer')
const start2 = starts[0] ?? week1
const day2 = start2.days.find(d => d.exercises.some(e => e.calibration_ramp === 'block')) ?? day1
const bl = day2.exercises.find(e => e.calibration_ramp === 'block') ?? lift
const nonRamp = day2.exercises.find(e => !e.calibration_ramp && e.suggested_load_kg != null && e.tier !== 'tier_0_primer')
const heavy = (bl.suggested_load_kg ?? 40) * 1.15
const blockLog = [set(bl.name, heavy, Number((bl.reps ?? '8').match(/\d+$/)?.[0] ?? 8), 5, 1), ...(nonRamp ? [set(nonRamp.name, (nonRamp.suggested_load_kg ?? 10) * 1.3, 15, 5, 1)] : [])]
const reanchored = planCalibrationAnchors(m, p, start2.week_number, day2.day, blockLog, DAY)
const wk = (plan: MesocycleWeek[], n: number, name: string) => plan.find(w => w.week_number === n)!.days.find(d => d.day === day2.day)!.exercises.find(e => e.name === name)
check('easy sets heavier than printed raise the rest of the block (week 2 of it)', (wk(reanchored.next, start2.week_number + 1, bl.name)?.suggested_load_kg ?? 0) > (wk(m, start2.week_number + 1, bl.name)?.suggested_load_kg ?? 0),
  [wk(m, start2.week_number + 1, bl.name)?.suggested_load_kg, wk(reanchored.next, start2.week_number + 1, bl.name)?.suggested_load_kg])
check('the anchor is announced for the block start\'s lift', reanchored.applied.some(a => a.exerciseName === bl.name))
check('a lift without the block ramp in that session is not re-anchored (only the ramp tests)', !nonRamp || (!reanchored.applied.some(a => a.exerciseName === nonRamp.name) && wk(reanchored.next, start2.week_number + 1, nonRamp.name)?.suggested_load_kg === wk(m, start2.week_number + 1, nonRamp.name)?.suggested_load_kg))
check('fixture: that day had another loaded lift logged', !!nonRamp)
const nextBlocks = later(reanchored.next, bl.name).filter(x => (x.w.block_number ?? 1) > (start2.block_number ?? 2))
check('and the blocks after it follow the new max', nextBlocks.some(({ w, ex }) => ex.some(e => e.suggested_load_kg !== m.find(x => x.week_number === w.week_number)!.days.flatMap(d => d.exercises).find(x => x.name === bl.name)?.suggested_load_kg)))
// H2 + M1: the block re-anchor asks the card's own question of the day's facts. Excluded today: no re-anchor, and never a
// lower one, so the block-start offer keeps the lift.
const blockLower = [set(bl.name, (bl.suggested_load_kg ?? 40) * 0.6, 4, 10, 1)]
const same = (r: { next: MesocycleWeek[]; applied: unknown[] }) => r.applied.length === 0 && JSON.stringify(r.next.map(w => w.days.map(d => d.exercises.map(e => e.suggested_load_kg)))) === JSON.stringify(m.map(w => w.days.map(d => d.exercises.map(e => e.suggested_load_kg))))
check('fixture: a Hard, short set at the block start LOWERS the block when the ramp held', planCalibrationAnchors(m, p, start2.week_number, day2.day, blockLower, DAY).applied.some(a => a.lowered))
const excluded: [string, UserProfile, RampFinishFacts][] = [
  ['a layoff-eased session (first back after a break)', p, { liftEased: () => true, adaptationsKnown: true }],
  ['the break not known (the read failed)', p, { liftEased: () => null, adaptationsKnown: true }],
  ['pregnant since', { ...p, health_conditions: ['pregnancy'], gender: 'female' } as unknown as UserProfile, DAY],
  ['a joint flagged since (the card\'s profile, an ease-off laid over)', constraintProfile(p, { temporaryInjuries: ['knees', 'shoulders', 'lower_back', 'elbows', 'wrists', 'hips'], temporaryEquipment: null }) as UserProfile, DAY],
  ['an injuries list not read', { ...p, injuries: null } as unknown as UserProfile, DAY],
  ['aged 66 since (a full ramp now reads light)', { ...p, age: 66 } as UserProfile, DAY],
]
for (const [label, prof, facts] of excluded) {
  check(`no block re-anchor, up or down, when the ramp did not hold: ${label}`, same(planCalibrationAnchors(m, prof, start2.week_number, day2.day, blockLog, facts)) && same(planCalibrationAnchors(m, prof, start2.week_number, day2.day, blockLower, facts)))
}
check('...and with no facts given at all (another logging road), not known: nothing', same(planCalibrationAnchors(m, p, start2.week_number, day2.day, blockLog)))
const testLayoff = planCalibrationAnchors(m, p, week1.week_number, day1.day, log, { liftEased: () => true, adaptationsKnown: true }).next
check('a testing-week ramp that did not hold (a break) prices no later block from its sets (M1)', later(testLayoff, lift.name).every(({ w, ex }) => ex.every(e => e.suggested_load_kg === m.find(x => x.week_number === w.week_number)!.days.flatMap(d => d.exercises).find(x => x.name === lift.name)?.suggested_load_kg)))
check('...while the testing week\'s own week-2 anchor still reads its sets (that rule is the testing week\'s, not the ramp\'s)', planCalibrationAnchors(m, p, week1.week_number, day1.day, log, { liftEased: () => true, adaptationsKnown: true }).applied.length > 0)
const appSrc = readFileSync('src/App.tsx', 'utf8')
const finish = appSrc.slice(appSrc.indexOf('const handleCalibrationSessionFinished'), appSrc.indexOf('const handleCalibrationSessionFinished') + 1200)
check('source: Finish anchors with the card\'s profile (poolProfile) and the card\'s own per-lift reading (M1, items 1-2)', /profile: poolProfile \?\? profile,/.test(finish) && /\n\s*day,\n/.test(finish))
const panelSrc = readFileSync('src/components/exercise/TodayPanel.tsx', 'utf8').replace(/\/\/.*$/gm, '')
check('source: the card hands Finish and the summary preview the SAME facts it drew the rows with (rampToday)', /onCalibrationSessionFinished\?\.\(\{ date: today, dayName: workout\.day, day: \{ liftEased: rampToday\.liftEased, adaptationsKnown \} \}\)/.test(panelSrc) && /planCalibrationAnchors\((?:shownPlan \?\? )?mesocycle, profile, liveWeek, workout\.day, [^\n]*\{ liftEased: rampToday\.liftEased, adaptationsKnown \}\)/.test(panelSrc))
// (The block-start offer is retired, 17 Dec 2026: the re-forecast that replaced it leaves the same slots to the ramp.)
const offerSrc = readFileSync('src/lib/reforecast.ts', 'utf8').replace(/\/\/.*$/gm, '')
const loop = offerSrc.slice(offerSrc.indexOf("if (blockStart && blockStart.days.some"), offerSrc.indexOf('const plan = await planReforecast('))
const doneSrc = readFileSync('src/lib/ramp-done.ts', 'utf8').replace(/\/\/.*$/gm, '')
check('source: the re-forecast leaves a block-ramp slot to the ramp only where the ramp takes its place (his 12 Dec ruling; H2; item 8: ramp-done.ts, run below)', /if \(ex\.calibration_ramp === 'block' && await blockRampTakesOffersPlace\(reads, profile, ex, day\.day, rampDays, today\)\) owned\.add\(ex\.name\)/.test(loop) && /return rampHoldsToday\(ex, \{ isDeload: false, \.\.\.facts \}\)/.test(doneSrc) && /if \(adaptations == null \|\| last == null\) return NOT_KNOWN/.test(doneSrc))

// ---------------------------------------------------------------------------
console.log('\n7. The lead\'s re-review of f88f3f0: one per-lift fact, not known is not "none", the clamps, the holds, the level')
// ITEM 1: a lift away on its own. The card's own weights say, per ramp slot, whether it eases THIS lift today.
const rampDay = start2.days.find(d => d.exercises.some(e => e.calibration_ramp === 'block'))!
const rampLift = rampDay.exercises.find(e => e.calibration_ramp === 'block')!
const blockStartDate = (() => { const d = new Date('2026-09-07T12:00:00Z'); d.setUTCDate(d.getUTCDate() + (start2.week_number - 1) * 7); return d.toISOString().slice(0, 10) })()
const daysBefore = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10) }
const cardFor = async (liftGapDays: number, wholeLast: number | null) => {
  const lastDate = daysBefore(blockStartDate, liftGapDays)
  const reads: CardWeightsReads = {
    lastSessionSets: (async (_pid: string, id: string, before: string) => id === (rampLift.id ?? getExerciseId(rampLift.name)) && before > lastDate
      ? [{ ...set(rampLift.name, rampLift.suggested_load_kg ?? 60, 8, 7, 1), date: lastDate } as ExerciseSetLog] : []) as unknown as CardWeightsReads['lastSessionSets'],
    recommendation: (async (_pid: string, name: string) => name === rampLift.name
      ? { weightKg: rampLift.suggested_load_kg ?? 60, lastWeightKg: rampLift.suggested_load_kg ?? 60, didProgress: false, note: 'held', lastDate } : null) as unknown as CardWeightsReads['recommendation'],
  }
  const whole = wholeLast == null ? NO_LAYOFF : layoffStatus(daysBefore(blockStartDate, wholeLast), blockStartDate)
  return todaysCardWeights({ profileId: 'p1', today: blockStartDate, liveWeek: start2.week_number, workout: { ...rampDay, exercises: [rampLift] }, liveWeekPlan: start2.days, mesocycle: m, planCreatedAt: '2026-09-07T08:00:00.000Z', currentWeek: start2, profile: p, layoff: whole }, reads)
}
const away35 = await cardFor(35, 2)
const away12 = await cardFor(12, 2)
const wholeBreak = await cardFor(35, 35)
check('item 1: the card says a ramp lift away 35 days (other training went on) is EASED today, from its own gap', away35.rampEased[rampLift.name] === true, away35.rampEased)
check('...and the 10-20 day hold band (factor 1) is not easing: the ramp still holds', away12.rampEased[rampLift.name] === false, away12.rampEased)
check('...and the whole break eases it too', wholeBreak.rampEased[rampLift.name] === true)
const testingCard = async (whole: typeof NO_LAYOFF) => todaysCardWeights({ profileId: 'p1', today: '2026-09-07', liveWeek: week1.week_number, workout: { ...day1, exercises: [lift] }, liveWeekPlan: week1.days, mesocycle: m, planCreatedAt: '2026-09-07T08:00:00.000Z', currentWeek: week1, profile: p, layoff: whole },
  { lastSessionSets: (async () => []) as unknown as CardWeightsReads['lastSessionSets'], recommendation: (async () => null) as unknown as CardWeightsReads['recommendation'] })
check('...and in the testing week (no history read) the whole break alone answers: eased after a break, not otherwise',
  (await testingCard({ band: 'ease80', daysAway: 50, factor: 0.8 })).rampEased[lift.name] === true && (await testingCard(NO_LAYOFF)).rampEased[lift.name] === false)
check('...only ramp slots are answered for (a slot not answered is not known)', Object.keys(away35.rampEased).every(n => n === rampLift.name))
const rowOf = (w: typeof away35, known = true) => liveRowExercise(rampLift, { progressedLoads: w.loads, progressedAddedLoads: {}, layoff: NO_LAYOFF, profile: p, notes: w.notes, ramp: rampTodayOf(w.rampEased, known, p, true) }).rowEx
check('item 1: on the card, a ramp lift eased by its OWN gap stands down; one in the hold band keeps its ramp', rowOf(away35).calibration_ramp == null && rowOf(away12).calibration_ramp === 'block', [rowOf(away35).calibration_ramp, rowOf(away12).calibration_ramp])
const ownGap: RampFinishFacts = { liftEased: name => name === bl.name ? true : false, adaptationsKnown: true }
const otherGap: RampFinishFacts = { liftEased: name => name === bl.name ? false : true, adaptationsKnown: true }
check('item 1: at Finish, the ramp lift eased by its own gap re-anchors nothing, up or down (the scenario: back at block 2 eased to 0.9)', same(planCalibrationAnchors(m, p, start2.week_number, day2.day, blockLog, ownGap)) && same(planCalibrationAnchors(m, p, start2.week_number, day2.day, blockLower, ownGap)))
check('...and the fact is PER LIFT: another lift\'s gap does not stand this ramp down', planCalibrationAnchors(m, p, start2.week_number, day2.day, blockLog, otherGap).applied.some(a => a.exerciseName === bl.name))
check('...and a testing-week ramp eased by its own gap prices no later block', laterOf(planCalibrationAnchors(m, p, week1.week_number, day1.day, log, { liftEased: n => n === lift.name ? true : false, adaptationsKnown: true }).next) === laterBefore)
// ITEM 2: not known is not "none", on the card, at Finish and in the preview.
const t = rampTodayOf({ [bl.name]: false }, true, p, true)
check('item 2: the per-lift answer is the card\'s once both reads landed', t.liftEased(bl.name) === false && t.profile === p)
check('...the break read not landed: not known', rampTodayOf({ [bl.name]: false }, false, p, true).liftEased(bl.name) === null)
check('...the card\'s weights not landed, or a slot it did not answer for: not known', rampTodayOf(null, true, p, true).liftEased(bl.name) === null && t.liftEased('Some Other Lift') === null)
check('...the ease-off read not landed: the profile is not known (null)', rampTodayOf({ [bl.name]: false }, true, p, false).profile === null)
const ramped = { ...benchW1 }
check('item 2: on the card, not known stands the ramp down at the testing week\'s discount (every road to not known)',
  [rampTodayOf(null, true, p, true), rampTodayOf({ [ramped.name]: false }, false, p, true), rampTodayOf({ [ramped.name]: false }, true, p, false), RAMP_NOT_KNOWN_TODAY].every(r => { const d = withRampStoodDown(ramped, r, p); return d.calibration_ramp == null && d.suggested_load_kg === kgAt(testingWeekFactor(p)) })
  && withRampStoodDown(ramped, undefined, p).calibration_ramp == null && withRampStoodDown(ramped, rampTodayOf({ [ramped.name]: false }, true, p, true), p) === ramped)
check('item 2: at Finish and in the preview, the ease-off read not landed re-anchors no block and prices no later block',
  same(planCalibrationAnchors(m, p, start2.week_number, day2.day, blockLog, { liftEased: () => false, adaptationsKnown: false }))
  && laterOf(planCalibrationAnchors(m, p, week1.week_number, day1.day, log, { liftEased: () => false, adaptationsKnown: false }).next) === laterBefore)
check('...and the ramp holds only with both known (the fixture is not vacuous)', rampHoldsToday(bl, { isDeload: false, liftEased: () => false, profile: p }) && !rampHoldsToday(bl, { isDeload: false, liftEased: () => false, profile: null }))
const panelRaw = readFileSync('src/components/exercise/TodayPanel.tsx', 'utf8').replace(/\/\/.*$/gm, '')
check('source: the card\'s break read is KNOWN only when it lands (a failure leaves it not known), and the card\'s weights carry rampEased',
  /\.then\(last => \{ if \(!cancelled\) \{ setLayoff\(layoffStatus\(last, today\)\); setLayoffKnown\(true\) \} \}\)\s*\n\s*\.catch\(\(\) => \{ if \(!cancelled\) setLayoff\(NO_LAYOFF\) \}\)/.test(panelRaw)
  && /setCardRamp\(keepCardAnswer\(workout, today, layoff, w\.rampEased\)\)/.test(panelRaw) && /rampTodayOf\(\s*keptCardAnswerFor\(cardRamp, workout, today, layoff\),\s*layoffKnown, profile, adaptationsKnown\)/.test(panelRaw)
  && (panelRaw.match(/notes: progressionNotes, ramp: rampToday \}/g) ?? []).length >= 5)
const appRaw = readFileSync('src/App.tsx', 'utf8').replace(/\/\/.*$/gm, '')
check('source: App\'s ease-off list is KNOWN only after a read that did not fail (the edit context\'s own flag, or the checked read)',
  /setAdaptationsKnown\(context\.adaptationsRead\)/.test(appRaw) && /if \(r\.failed\) \{ setAdaptationsKnown\(false\); return \}/.test(appRaw) && /adaptationsKnown=\{adaptationsKnown\}/.test(appRaw)
  && /adaptationsRead = !active\.failed/.test(readFileSync('src/lib/plan-edit-context.ts', 'utf8')))
const offerRaw = readFileSync('src/lib/ramp-done.ts', 'utf8').replace(/\/\/.*$/gm, '')
check('source (item 1, the offer, now ramp-done.ts; DB-bound): each block ramp\'s easing is ITS OWN gap from history, and a read that fails is not known',
  /eased\.set\(ex\.name, easesWeights\(liftLayoff\(whole, slotLastDate\(own, variations\), date\)\)\)/.test(offerRaw) && /if \(lasts == null\) \{ eased\.set\(ex\.name, null\); return \}/.test(offerRaw)
  && /liftLastDate: \(id, before\) => getLastWorkingSessionDate\(profileId, before, id, \{ strict: true \}\)/.test(offerRaw) && /MAIN_LIFT_VARIATIONS\[ex\.name\]/.test(offerRaw))
// ITEM 6: the sweep on open sees what Finish sees.
const sweepSrc = appRaw.slice(appRaw.indexOf('sweepCalibrationWeek({') - 400, appRaw.indexOf('sweepCalibrationWeek({') + 300)
check('item 6: the sweep on open waits for the ease-off read and runs on the card\'s profile (poolProfile)', /!adaptationsKnown\) return/.test(sweepSrc) && /profile: poolProfile \?\? profile,/.test(sweepSrc))
// B7 REVIEW M3: the block ramp's facts start from the STORED profile on both roads (the sweep and the offer), never one
// with today's ease-offs already laid over: rampFactsOn lays the ramp day's own.
const appNoComments = appRaw.replace(/\/\/.*$/gm, '')
// (The block-start offer is retired, 17 Dec 2026: only the sweep's half remains.)
check('B7 review M3: the sweep hands the block ramp the stored profile (rampBaseProfile: profile)',
  /rampBaseProfile: profile,/.test(appNoComments) && !/rampBaseProfile: poolProfile/.test(appNoComments)
  && /\{ profile: params\.rampBaseProfile, pool: profile \}, async \(plan, who\)[\s\S]{0,300}rampFactsOn\(reads, who\.profile, d\.date, d\.ramps\)/.test(readFileSync('src/lib/calibration-anchor.ts', 'utf8')))
// ITEM 4: a table-ceiling clamp on the forced path records its hold.
const db = getExerciseEntry('Dumbbell Bench Press')!
const dbCeiling = getLoadingCeilingKg(db, categorize(db))
const forcedOver = prescribeLoad(db, p, { forceStartingWeightKg: dbCeiling * 3, repRangeLabel: '8-10', sets: 3 })
check('item 4: a forced price over the implement\'s realistic ceiling is clamped AND records why ("implement")', forcedOver.starting_weight_kg === dbCeiling && forcedOver.hold === 'implement', [forcedOver.starting_weight_kg, dbCeiling, forcedOver.hold])
check('...under it, no hold; his own stated limit keeps its own reason', prescribeLoad(db, p, { forceStartingWeightKg: dbCeiling * 0.5, repRangeLabel: '8-10', sets: 3 }).hold === null
  && prescribeLoad(db, { ...p, max_dumbbell_kg: 12 } as UserProfile, { forceStartingWeightKg: dbCeiling * 3, repRangeLabel: '8-10', sets: 3 }).hold === 'stated_limit')
const strong = { ...p, weight_kg: 150, height_cm: 190, age: 30, training_experience: 'advanced' } as UserProfile
const estOver = prescribeLoad(db, strong, { repRangeLabel: '3-5', targetRpeLabel: 'RPE 9', sets: 3 })
check('...and the ESTIMATE path is unchanged (the ruling is the forced path): clamped at the ceiling with no new hold', estOver.starting_weight_kg === dbCeiling && estOver.hold === null, [estOver.starting_weight_kg, estOver.hold])
// ITEM 5: the testing week's factor reads the level as known or not.
check('item 5: the testing week\'s factor normalises the case ("Intermediate", " novice ")', testingWeekFactor({ training_experience: 'Intermediate' as never, age: 34 }) === 0.85 && testingWeekFactor({ training_experience: ' novice ' as never, age: 34 }) === 0.70) // impossible on purpose (item 5)
check('...and a level not known ("", "expert", absent) takes the smallest factor, never NaN', [''] .concat(['expert', 'INTERMEDIATEish']).every(l => testingWeekFactor({ training_experience: l as never, age: 34 }) === 0.55) && testingWeekFactor({ age: 34 } as never) === 0.55)
const misCased = prescribeLoad(bench, { ...p, training_experience: 'Intermediate' } as unknown as UserProfile, { isCalibrationWeek: true, repRangeLabel: '8-10', sets: 3, targetRpeLabel: 'RPE 7' }).starting_weight_kg // impossible on purpose (item 5)
const knownCase = prescribeLoad(bench, p, { isCalibrationWeek: true, repRangeLabel: '8-10', sets: 3, targetRpeLabel: 'RPE 7' }).starting_weight_kg
check('...so a mis-cased level prices a FINITE, discounted testing-week weight', typeof misCased === 'number' && Number.isFinite(misCased) && misCased > 0 && misCased <= (prescribeLoad(bench, p, { repRangeLabel: '8-10', sets: 3, targetRpeLabel: 'RPE 7' }).starting_weight_kg ?? 0), [misCased, knownCase])
const noLevel = prescribeLoad(bench, { ...p, training_experience: 'expert' } as unknown as UserProfile, { isCalibrationWeek: true, repRangeLabel: '8-10', sets: 3, targetRpeLabel: 'RPE 7' }).starting_weight_kg // impossible on purpose (item 5)
const asBeginner = prescribeLoad(bench, { ...p, training_experience: 'beginner' } as UserProfile, { isCalibrationWeek: true, repRangeLabel: '8-10', sets: 3, targetRpeLabel: 'RPE 7' }).starting_weight_kg
check('...and a string that is no level at all prices a finite weight, as a beginner (the lightest row of every table)', typeof noLevel === 'number' && Number.isFinite(noLevel) && noLevel === asBeginner, [noLevel, asBeginner])
check('...one reader for the level (lifter-context re-exports the leaf)', knownTrainingLevel(' Advanced ') === 'advanced' && knownTrainingLevel('pro') === null)
// ITEM 7: any other day draws stood down.
check('item 7: another day\'s facts are NOT KNOWN on both halves (no easing answer, no profile)', RAMP_NOT_KNOWN_TODAY.liftEased(lift.name) === null && RAMP_NOT_KNOWN_TODAY.profile === null)
check('item 7: another day (RAMP_NOT_KNOWN_TODAY) draws a ramp stood down', withRampStoodDown(benchW1, RAMP_NOT_KNOWN_TODAY, p).calibration_ramp == null)
const hookSrc = readFileSync('src/hooks/useTodaysCardRows.ts', 'utf8').replace(/\/\/.*$/gm, '')
check('source: the program\'s today row is the card\'s on the card\'s facts, and is always handed over once read (never stood down twice)',
  /rampTodayOf\(weights\.rampEased, layoffKnown, profile, adaptationsKnown\)/.test(hookSrc) && /return \{ \.\.\.workout, exercises \}/.test(hookSrc) && !/every\(\(ex, i\) => ex === workout\.exercises\[i\]\)/.test(hookSrc))

// ---------------------------------------------------------------------------
console.log('\n8. The lead\'s third review of bc08e61: onboarding known, a failed per-lift read, the whole-week settle, the offer\'s read, stale facts')
// A: a brand-new profile has a KNOWN empty ease-off list; a reset carries nothing over.
const appA = readFileSync('src/App.tsx', 'utf8').replace(/\/\/.*$/gm, '')
const commit = appA.slice(appA.indexOf('const commitPlan = () => {'), appA.indexOf('const commitPlan = () => {') + 900)
const reset = appA.slice(appA.indexOf('const handleReset = async () => {'), appA.indexOf('const handleReset = async () => {') + 6000)
check('A: onboarding sets the ease-off list KNOWN and empty with the new profile', /setProfile\(enrichedProfile\)[\s\S]{0,120}setActiveAdaptations\(\[\]\)\s*\n\s*setAdaptationsKnown\(true\)/.test(commit))
check('A: a reset clears the last person\'s ease-offs and their read flag', /setActiveAdaptations\(\[\]\)\s*\n\s*setAdaptationsKnown\(false\)/.test(reset))
// B: a per-lift read that fails or times out is NOT KNOWN on the card: the slot leaves rampEased.
const failingReads: CardWeightsReads = {
  lastSessionSets: (async (_p: string, _id: string, _b: string, o?: { throwOnFail?: boolean }) => { if (o?.throwOnFail) throw new Error('timed out'); return [] }) as unknown as CardWeightsReads['lastSessionSets'],
  recommendation: (async () => null) as unknown as CardWeightsReads['recommendation'],
}
const quietReads: CardWeightsReads = { lastSessionSets: (async () => []) as unknown as CardWeightsReads['lastSessionSets'], recommendation: (async () => null) as unknown as CardWeightsReads['recommendation'] }
const blockCard = (reads: CardWeightsReads) => todaysCardWeights({ profileId: 'p1', today: blockStartDate, liveWeek: start2.week_number, workout: { ...rampDay, exercises: [rampLift] }, liveWeekPlan: start2.days, mesocycle: m, planCreatedAt: '2026-09-07T08:00:00.000Z', currentWeek: start2, profile: p, layoff: NO_LAYOFF }, reads)
const failed = await blockCard(failingReads), answered = await blockCard(quietReads)
check('B: the per-lift history read FAILED: the slot is not known (absent), so the ramp stands down', !(rampLift.name in failed.rampEased) && rampTodayOf(failed.rampEased, true, p, true).liftEased(rampLift.name) === null, failed.rampEased)
check('...while a read that answered "never logged" is known (not eased)', answered.rampEased[rampLift.name] === false, answered.rampEased)
// C: the whole-week settle, lower-only; a lowering keeps no stale hold.
const crossDay = m.map(w => (w.block_number ?? 1) < 2 ? w : { ...w, days: w.days.map((d, i) => i === 0 ? { ...d, exercises: [
  { ...lift, name: 'Barbell Bench Press', suggested_load_kg: 80, suggested_load: '~80kg', load_hold: undefined, load_from_log: undefined, weight_set_by_user: undefined, block_hold_note: undefined, calibration_ramp: undefined },
  { ...lift, name: 'Single-Arm Dumbbell Bench Press', sets: 3, reps: '8-10', intensity: 'RPE 7', suggested_load_kg: 40, suggested_load: '~40kg', load_hold: 'ceiling' as const, load_from_log: undefined, weight_set_by_user: undefined, calibration_ramp: undefined },
] } : i === 1 ? { ...d, exercises: [
  { ...lift, name: 'Single-Arm Dumbbell Bench Press', sets: 3, reps: '8-10', intensity: 'RPE 7', suggested_load_kg: 40, suggested_load: '~40kg', load_hold: undefined, load_from_log: undefined, weight_set_by_user: undefined, calibration_ramp: undefined },
] } : d) })
const crossed = priceLaterBlocksFromMax(crossDay, p, 'Barbell Bench Press', { maxKg: 60, ceilingKg: 60 }, 1, lifterContextOf(p))
const crossRows = crossed.filter(w => (w.block_number ?? 1) > 1 && !w.is_deload).map(w => ({ arm0: w.days[0].exercises[1], arm1: w.days[1].exercises[0] }))
check('C: a lowering CROSSES days: the same press on a day without the main lift comes down to match (one weight per prescription)',
  crossRows.length > 0 && crossRows.every(r => (r.arm0.suggested_load_kg ?? 99) < 40 && r.arm1.suggested_load_kg === r.arm0.suggested_load_kg && !!r.arm1.load_hold), crossRows.slice(0, 2).map(r => [r.arm0.suggested_load_kg, r.arm1.suggested_load_kg, r.arm1.load_hold]))
check('C: a lowered lift that carried a hold records "coherence", never the old words ("ceiling")', crossRows.length > 0 && crossRows.every(r => r.arm0.load_hold === 'coherence'), crossRows.slice(0, 2).map(r => r.arm0.load_hold))
const calSrcC = readFileSync('src/lib/calibration-anchor.ts', 'utf8').replace(/\/\/.*$/gm, '')
check('source: the repricing settles the whole week with generation\'s own settle (a week from the session sheet aside)', /if \(touched && !days\.some\(onSheet\)\) settleWeekLoads\(clamped\)/.test(calSrcC) && !/enforceLoadCoherence\(clamped\)/.test(calSrcC))
// D: the offer's ease-off read reports failure.
const offerD = readFileSync('src/lib/ramp-done.ts', 'utf8').replace(/\/\/.*$/gm, '')
check('D: the offer reads ease-offs through a CHECKED read, so a failed read is not known', /reads\.adaptations\(\)\.then\(r => \(r\.failed \? null : r\.rows\), \(\) => null\)/.test(offerD) && /getAllAdaptationsChecked\(profileId\)/.test(offerD) && !/getActiveAdaptations\(profileId\)/.test(offerD))
// E: stale facts and flips.
const panelE = readFileSync('src/components/exercise/TodayPanel.tsx', 'utf8').replace(/\/\/.*$/gm, '')
const weightsEffect = panelE.slice(panelE.indexOf('void todaysCardWeights(') - 200, panelE.indexOf('void todaysCardWeights('))
check('E: an answer counts only for the break it was worked out on (never the render after the read lands)', /setCardRamp\(keepCardAnswer\(workout, today, layoff, w\.rampEased\)\)/.test(panelE) && /keptCardAnswerFor\(cardRamp, workout, today, layoff\)/.test(panelE))
check('E: a recompute keeps the last landed answer (nothing clears it before the weights are asked again)', !/setCardRamp\(null\)/.test(weightsEffect) && (panelE.match(/setCardRamp\(null\)/g) ?? []).length === 1)
check('E: the warm-up chip\'s drawn rows follow the ramp facts (rampToday in its deps)', /reportedBuildUp, rampToday\]\)/.test(panelE))
const hookE = readFileSync('src/hooks/useTodaysCardRows.ts', 'utf8').replace(/\/\/.*$/gm, '')
check('E: the program\'s today row keeps its weights through a recompute of the same day and clears them when the break read lands',
  /keptCardAnswerFor\(held, workout, today, layoff\)/.test(hookE) && /setHeld\(keepCardAnswer\(workout, today, layoff, w\)\)/.test(hookE) && !/setWeights\(null\)/.test(hookE))
// The two raw-level readers.
const bag = EXERCISE_DATABASE.find(e => e.equipment.includes('weighted backpack') && e.mechanics_tier !== 'primer')!
const probed = probeNextKg(30, 'easy', bag, { ...p, training_experience: 'expert' } as unknown as UserProfile) // impossible on purpose (the level read safely)
check('level: the testing week\'s next set for a level not known is finite and capped at the LOWEST improvised cap', Number.isFinite(probed) && probed <= Math.max(30, IMPROVISED_IMPLEMENT_CEILING_KG.beginner), [bag?.name, probed])
check('...and a mis-cased level reads as itself', probeNextKg(10, 'easy', bag, { ...p, training_experience: 'Advanced' } as unknown as UserProfile) <= IMPROVISED_IMPLEMENT_CEILING_KG.advanced // impossible on purpose (the level read safely)
  && probeNextKg(10, 'easy', bag, { ...p, training_experience: 'Advanced' } as unknown as UserProfile) > IMPROVISED_IMPLEMENT_CEILING_KG.beginner) // impossible on purpose (the level read safely)
// At 3-5 reps the level decides the ladder (a beginner's is short), so the case is one where the level binds.
const heavyBench = { ...benchW1, reps: '3-5' }
const ladderOf = (prof: UserProfile) => (withRampStoodDown(heavyBench, RAMP_NOT_KNOWN_TODAY, prof).ramp_up?.sets ?? []).map(x => `${x.load_percent}x${x.reps}`).join(',')
check('fixture: at 3-5 reps a beginner\'s ladder differs from an intermediate\'s', rampSchemeFor('3-5', 'beginner', false).length !== rampSchemeFor('3-5', 'intermediate', false).length)
check('level: a stood-down ramp for a level not known builds up as a beginner (never an unknown key)', ladderOf({ ...p, training_experience: 'expert' } as unknown as UserProfile) === rampSchemeFor('3-5', 'beginner', false).map(x => `${x.load_percent}x${x.reps}`).join(',') // impossible on purpose (the level read safely)
  && ladderOf({ ...p, training_experience: 'Intermediate' } as unknown as UserProfile) === rampSchemeFor('3-5', 'intermediate', false).map(x => `${x.load_percent}x${x.reps}`).join(',')) // impossible on purpose (the level read safely)

// ---------------------------------------------------------------------------
console.log('\n9. The lead\'s review of 158d55b: the gap from reads that report failure, other roads, the kept answer, whose profile, matched')
// ITEM 1: every read behind a ramp slot's gap reports a failure.
const rampId = rampLift.id ?? getExerciseId(rampLift.name)
const loggedOn = daysBefore(blockStartDate, 35)
const loggedSet = { ...set(rampLift.name, rampLift.suggested_load_kg ?? 60, 8, 7, 1), date: loggedOn } as ExerciseSetLog
const historyReads = (opts: { recFails?: boolean; quietFails?: boolean; rec?: boolean }): CardWeightsReads => ({
  lastSessionSets: (async (_p: string, id: string, before: string, o?: { throwOnFail?: boolean; onFail?: () => void }) => {
    if (opts.quietFails && !o?.throwOnFail) { o?.onFail?.(); return [] }
    return id === rampId && before > loggedOn ? [loggedSet] : []
  }) as unknown as CardWeightsReads['lastSessionSets'],
  recommendation: (async (_p: string, name: string, _d: string, _h: number, ctx?: { onReadFail?: () => void }) => {
    if (name !== rampLift.name) return null
    if (opts.recFails) ctx?.onReadFail?.()
    return opts.rec ? { weightKg: rampLift.suggested_load_kg ?? 60, lastWeightKg: rampLift.suggested_load_kg ?? 60, didProgress: false, note: 'held', lastDate: opts.recFails ? daysBefore(blockStartDate, 3) : loggedOn } : null
  }) as unknown as CardWeightsReads['recommendation'],
})
const recFailed = await blockCard(historyReads({ recFails: true, rec: true }))
check('item 1: the recommendation\'s own read FAILED (answered from the queue): the slot is not known, though the re-read answers', !(rampLift.name in recFailed.rampEased), recFailed.rampEased)
const quietFailed = await blockCard(historyReads({ quietFails: true, rec: true }))
check('item 1: any other unchecked read of the lift that failed: not known', !(rampLift.name in quietFailed.rampEased), quietFailed.rampEased)
const noRec = await blockCard(historyReads({ rec: false }))
check('item 1: a LOGGED lift whose last session gives no recommendation has its gap read from history (35 days away: eased)', noRec.rampEased[rampLift.name] === true, noRec.rampEased)
const recOk = await blockCard(historyReads({ rec: true }))
check('...and with every read answering, the card\'s own answer stands (the same 35 days: eased)', recOk.rampEased[rampLift.name] === true, recOk.rampEased)
const withVariation = Object.keys(MAIN_LIFT_VARIATIONS).find(k => (MAIN_LIFT_VARIATIONS[k] ?? []).length > 0)!
const varFails = (_id: string) => Promise.reject(new Error('timed out'))
const checkedSlot = await mainSlotLastDate(varFails, withVariation, '2026-09-01', '2026-10-01', { checked: true }).then(() => 'answered', () => 'rejected')
const uncheckedSlot = await mainSlotLastDate(varFails, withVariation, '2026-09-01', '2026-10-01')
check('item 1: a close variation\'s failed read REJECTS on the checked road (not known), and counts as nothing on the old one', checkedSlot === 'rejected' && uncheckedSlot === '2026-09-01', [withVariation, checkedSlot, uncheckedSlot])
const storeSrc = readFileSync('src/lib/set-log-store.ts', 'utf8').replace(/\/\/.*$/gm, '')
const lastFn = storeSrc.slice(storeSrc.indexOf('async function readLiftRows('), storeSrc.indexOf('function latestSessionOf(', storeSrc.indexOf('async function readLiftRows(')))
check('source: the history read tells its caller when it answered from the queue alone (an error answer and a throw)', /if \(answered\.error\) opts\.onFail\?\.\(\)/.test(lastFn) && /if \(opts\.throwOnFail\) throw e\s*\n\s*opts\.onFail\?\.\(\)/.test(lastFn))
const engSrc = readFileSync('src/lib/progression-engine.ts', 'utf8')
check('source: the recommendation passes the failure on', /lastSessionReader\(profileId, exerciseId, \{ onFail: ctx\.onReadFail \}\)/.test(engSrc))
check('source: the offer reads the close variations through the same local-date read, and any failure is not known', /const ids = \[ex\.id \?\? getExerciseId\(ex\.name\), \.\.\.\(MAIN_LIFT_VARIATIONS\[ex\.name\] \?\? \[\]\)/.test(offerD) && /Promise\.all\(ids\.map\(id => reads\.liftLastDate\(id, date\)\)\)\.then\(r => r, \(\) => null\)/.test(offerD))
// ITEMS 2 AND 5: the settle never lowers a row another road set, and a matched row lowered again keeps 'matched'.
const roads = (arm1: Partial<Exercise>) => m.map(w => (w.block_number ?? 1) < 2 ? w : { ...w, days: w.days.map((d, i) => i === 0 ? { ...d, exercises: [
  { ...lift, name: 'Barbell Bench Press', suggested_load_kg: 80, suggested_load: '~80kg', load_hold: undefined, load_from_log: undefined, weight_set_by_user: undefined, block_hold_note: undefined, calibration_ramp: undefined },
  { ...lift, name: 'Single-Arm Dumbbell Bench Press', sets: 3, reps: '8-10', intensity: 'RPE 7', suggested_load_kg: 40, suggested_load: '~40kg', load_hold: undefined, load_from_log: undefined, weight_set_by_user: undefined, block_hold_note: undefined, calibration_ramp: undefined },
] } : i === 1 ? { ...d, exercises: [
  { ...lift, name: 'Single-Arm Dumbbell Bench Press', sets: 3, reps: '8-10', intensity: 'RPE 7', suggested_load_kg: 40, suggested_load: '~40kg', load_hold: undefined, load_from_log: undefined, weight_set_by_user: undefined, block_hold_note: undefined, calibration_ramp: undefined, ...arm1 },
] } : d) })
const day1Of = (meso: MesocycleWeek[]) => meso.filter(w => (w.block_number ?? 1) > 1 && !w.is_deload).map(w => w.days[1].exercises[0])
for (const [label, mark] of [['what he lifted (load_from_log)', { load_from_log: true }], ['a block-review hold (writeBlockWeight\'s note)', { block_hold_note: 'Held steady', load_hold: 'stated_limit' as const }]] as const) {
  const rows = day1Of(priceLaterBlocksFromMax(roads(mark), p, 'Barbell Bench Press', { maxKg: 60, ceilingKg: 60 }, 1, lifterContextOf(p)))
  check(`item 2: the settle leaves ${label} at its number and its hold`, rows.length > 0 && rows.every(r => r.suggested_load_kg === 40 && r.load_hold === (mark as Partial<Exercise>).load_hold), rows.slice(0, 2).map(r => [r.suggested_load_kg, r.load_hold]))
}
const freeRows = day1Of(priceLaterBlocksFromMax(roads({}), p, 'Barbell Bench Press', { maxKg: 60, ceilingKg: 60 }, 1, lifterContextOf(p)))
check('fixture: the same row with no other road on it IS lowered (so the two above bind)', freeRows.length > 0 && freeRows.every(r => (r.suggested_load_kg ?? 99) < 40), freeRows.slice(0, 2).map(r => r.suggested_load_kg))
const matchedRows = day1Of(priceLaterBlocksFromMax(roads({ load_hold: 'matched' }), p, 'Barbell Bench Press', { maxKg: 60, ceilingKg: 60 }, 1, lifterContextOf(p)))
check('item 5: a "matched" row the settle lowers again keeps "matched"', matchedRows.length > 0 && matchedRows.every(r => (r.suggested_load_kg ?? 99) < 40 && r.load_hold === 'matched'), matchedRows.slice(0, 2).map(r => [r.suggested_load_kg, r.load_hold]))
// ITEM 3: TodayPanel's kept answer is matched on session, date and break, and a failed recompute clears it.
// 13 Dec 2026 (the review of 068ba02..5036896, item 2): matched on the session's KEY, so a rebuilt copy of the same
// session (a week re-read, an in-place edit) keeps the answer; another session, date or break read does not.
{
  const sess = m[0].days[0]
  const brk = layoffStatus('2026-09-01', '2026-09-10')
  const kept = keepCardAnswer(sess, '2026-09-10', brk, { 'Barbell Bench Press': true })
  const copy: typeof sess = JSON.parse(JSON.stringify(sess))
  check('item 2 (13 Dec): a REBUILT copy of the same session keeps the answer (no stand-down mid-session)', copy !== sess && keptCardAnswerFor(kept, copy, '2026-09-10', brk)?.['Barbell Bench Press'] === true)
  check('item 2 (13 Dec): ...an edit inside it (a swapped row) keeps it too', keptCardAnswerFor(kept, { ...copy, exercises: copy.exercises.slice(1) }, '2026-09-10', brk) != null)
  check('item 2 (13 Dec): another session on the date (another focus) is not known', keptCardAnswerFor(kept, { ...copy, focus: copy.focus + ' (moved)' }, '2026-09-10', brk) === null)
  check('item 2 (13 Dec): another weekday is not known', keptCardAnswerFor(kept, { ...copy, day: copy.day === 'Monday' ? 'Tuesday' : 'Monday' }, '2026-09-10', brk) === null)
  check('item 2 (13 Dec): another date is not known', keptCardAnswerFor(kept, copy, '2026-09-11', brk) === null)
  check('item 2 (13 Dec): another break read (even an equal one) is not known (E)', keptCardAnswerFor(kept, copy, '2026-09-10', { ...brk }) === null)
  check('item 2 (13 Dec): no session is not known', keptCardAnswerFor(kept, null, '2026-09-10', brk) === null && keptCardAnswerFor(null, copy, '2026-09-10', brk) === null)
}
check('source: today\'s card and the program\'s row both keep and read the answer through the key (never ===workout)',
  /keptCardAnswerFor\(cardRamp, workout, today, layoff\)/.test(panelE) && /setCardRamp\(keepCardAnswer\(workout, today, layoff, w\.rampEased\)\)/.test(panelE)
  && /keptCardAnswerFor\(held, workout, today, layoff\)/.test(hookSrc) && /setHeld\(keepCardAnswer\(workout, today, layoff, w\)\)/.test(hookSrc)
  && !/\.workout === workout/.test(panelE) && !/\.workout === workout/.test(hookSrc))
check('item 3: a recompute that fails clears it (never stale indefinitely)', /\.catch\(\(\) => \{ if \(!cancelled\) setCardRamp\(null\) \}\)/.test(panelE))
check('item 3 (13 Dec): ...and the program\'s row clears its kept answer the same way (the two agree)', /\.catch\(\(\) => \{ if \(!cancelled\) setHeld\(null\) \}\)/.test(hookSrc) && !/\.catch\(\(\) => \{\}\)/.test(hookSrc))
// ITEM 4: an ease-off read is applied only to the profile it was read for.
const refresh = appA.slice(appA.indexOf('const refreshAdaptations = () => {'), appA.indexOf('const refreshAdaptations = () => {') + 600)
check('item 4: refreshAdaptations applies its answer only while the same profile is on screen', /shownProfileId\.current !== forId \|\| !stillNewest\(\)\) return/.test(refresh) && /shownProfileId\.current = storedProfile\?\.id \?\? null/.test(appA))
check('item 4: the restore applies its ease-offs only to the profile it restored, and only while it is the NEWEST read (13 Dec)', /if \(shownProfileId\.current === restoredProfile\.id && restoreNewest\(\)\) \{\s*setActiveAdaptations\(adaptationsOrder\.landed\(context\.adaptations, restoreNewest\)\)\s*setAdaptationsKnown\(context\.adaptationsRead\)/.test(appA))
// 13 Dec 2026 (item 4): RECENCY, the rebuilds' own latest-wins order. Behaviour: a restore that began first and lands
// last is not applied over a refresh that began after it; a local write makes every read in flight stale.
{
  const order = makeLatestWins()
  const restore = order.begin()
  const refreshNow = order.begin()
  check('item 4 (13 Dec): a restore begun BEFORE a refresh is stale when it lands; the refresh is newest', !restore() && refreshNow())
  const read = order.begin(); order.begin() /* ending an ease-off early */
  check('item 4 (13 Dec): a complete local answer makes a read in flight stale', !read())
  const sweep = appA.slice(appA.indexOf('const adaptationSweep = editContextReady'), appA.indexOf('const adaptationSweep = editContextReady') + 2600)
  check('source: every ease-off read begins a request (refresh, the restore only when it reads); the two WHOLE local lists reset',
    /const stillNewest = adaptationsOrder\.begin\(\)/.test(refresh) && /const restoreNewest = editContextReady \? adaptationsOrder\.begin\(\) : \(\) => false/.test(appA)
    && (appA.match(/adaptationsOrder\.reset\(\)\s*\n\s*setActiveAdaptations\(\[\]\)/g) ?? []).length === 2)
  check('source: the restore\'s sweep says nothing over another profile\'s plan, and draws nothing itself: App draws the plan in hand of the profile shown (13 and 28 Dec)',
    /const stillShown = shownProfileId\.current === restoredProfile\.id/.test(sweep) && !/setMesocycle\(/.test(sweep.slice(0, sweep.indexOf('return context'))) && /return onPlanInHand\(id, setMesocycle\)/.test(appA) && /if \(stillShown && result\.messages\.length > 0\) setAdaptationMessages\(/.test(sweep)
    && !/\n\s*setMesocycle\(/.test(sweep) && !/\n\s*if \(result\.messages\.length > 0\) setAdaptationMessages/.test(sweep))
}

// 13 DEC 2026, THE REVIEW OF 068ba02..5036896, ITEM 1: ONE answer to "may this row be lowered", for the repricing AND
// every in-place edit's settle (settleWeek -> settleWeekLoads). A logged or block-held weight the repricing kept is not
// lowered or relabelled by the next swap, removal, move or ban; an estimate above it still comes down to it; and a
// prescription at two weights in one week always has a protected row as the reason.
{
  const twoWeights = (wk: MesocycleWeek) => {
    const by = new Map<string, Exercise[]>()
    for (const d of wk.days) for (const e of d.exercises) if (e.suggested_load_kg != null) {
      const k = `${e.name}|${e.sets}|${e.reps}|${e.intensity}`; by.set(k, [...(by.get(k) ?? []), e])
    }
    return [...by.values()].filter(rows => new Set(rows.map(r => r.suggested_load_kg)).size > 1)
  }
  for (const [label, mark] of [['what he lifted (load_from_log)', { load_from_log: true }], ['a block-review hold', { block_hold_note: 'Held steady', load_hold: 'stated_limit' as const }]] as const) {
    const repriced = priceLaterBlocksFromMax(roads(mark), p, 'Barbell Bench Press', { maxKg: 60, ceilingKg: 60 }, 1, lifterContextOf(p))
    const later = repriced.find(w => (w.block_number ?? 1) > 1 && !w.is_deload)!
    const before = later.days[1].exercises[0]
    const settled = settleWeek(later, later.days[0].day, p).week
    const after = settled.days[1].exercises[0]
    check(`item 1 (13 Dec): after the repricing, an edit's settle leaves ${label} at its number and its hold`,
      before.suggested_load_kg === 40 && after.suggested_load_kg === 40 && after.load_hold === before.load_hold, [before.suggested_load_kg, after.suggested_load_kg, before.load_hold, after.load_hold])
    const split = twoWeights(settled)
    check(`item 1 (13 Dec): ...and any prescription at two weights in that week has a protected row as its reason (${label})`,
      split.every(rows => rows.some(r => !!r.weight_set_by_user || !!r.load_from_log || !!r.block_hold_note)), split.map(rs => rs.map(r => [r.name, r.suggested_load_kg])))
  }
  // An estimate ABOVE a protected row of the same prescription comes down to it ('matched'); never the protected one.
  const arm = (kg: number, extra: Partial<Exercise> = {}): Exercise => ({ ...lift, name: 'Single-Arm Dumbbell Bench Press', sets: 3, reps: '8-10', intensity: 'RPE 7', suggested_load_kg: kg, suggested_load: `~${kg}kg`, per_set_load: undefined, load_hold: undefined, load_from_log: undefined, weight_set_by_user: undefined, block_hold_note: undefined, calibration_ramp: undefined, ...extra })
  const pairWeek = (a: Exercise, b: Exercise): MesocycleWeek => ({ ...m[0], days: [{ ...m[0].days[0], day: 'Monday', exercises: [a] }, { ...m[0].days[0], day: 'Thursday', exercises: [b] }] })
  const up = settleWeek(pairWeek(arm(30, { load_from_log: true }), arm(36)), 'Monday', p).week
  check('item 1 (13 Dec): an estimate above a logged row of the same prescription comes down to it ("matched"); the logged row stands',
    up.days[0].exercises[0].suggested_load_kg === 30 && !up.days[0].exercises[0].load_hold && up.days[1].exercises[0].suggested_load_kg === 30 && up.days[1].exercises[0].load_hold === 'matched',
    up.days.map(d => [d.exercises[0].suggested_load_kg, d.exercises[0].load_hold]))
  const free = settleWeek(pairWeek(arm(30), arm(36)), 'Monday', p).week
  check('fixture: with no protection the two rows agree at the lower (the one-weight pass binds here)', free.days.every(d => d.exercises[0].suggested_load_kg === 30), free.days.map(d => d.exercises[0].suggested_load_kg))
  // The coherence clamp leaves a block-review hold as it leaves a logged weight.
  const mainKg = 40
  const clampWeek = (extra: Partial<Exercise>): MesocycleWeek => ({ ...m[0], days: [{ ...m[0].days[0], day: 'Monday', exercises: [
    { ...lift, name: 'Barbell Bench Press', suggested_load_kg: mainKg, suggested_load: `~${mainKg}kg`, per_set_load: undefined, load_hold: undefined, load_from_log: undefined, weight_set_by_user: undefined, block_hold_note: undefined, calibration_ramp: undefined },
    arm(40, extra),
  ] }] })
  const heldClamp = settleWeek(clampWeek({ block_hold_note: 'Held steady' }), 'Monday', p).week.days[0].exercises[1]
  const freeClamp = settleWeek(clampWeek({}), 'Monday', p).week.days[0].exercises[1]
  check('item 1 (13 Dec): the coherence clamp leaves a block-review hold at its number', heldClamp.suggested_load_kg === 40 && heldClamp.load_hold == null, [heldClamp.suggested_load_kg, heldClamp.load_hold])
  check('fixture: the same row with no hold IS clamped (so the check above binds)', (freeClamp.suggested_load_kg ?? 99) < 40, freeClamp.suggested_load_kg)
  // 13 DEC 2026 (B5i (5), item 2): HIS OWN TYPED WEIGHT STANDS AND IS NEVER A REFERENCE (his 28 Nov ruling, item 12).
  // Unlike a logged row, an estimate above it is NOT matched down to it, and it never anchors a clamp.
  const typed = settleWeek(pairWeek(arm(30, { weight_set_by_user: true }), arm(36)), 'Monday', p).week
  check('item 2 (13 Dec): his typed weight stands AND an estimate above it is NOT matched down to it (never a reference)',
    typed.days[0].exercises[0].suggested_load_kg === 30 && typed.days[1].exercises[0].suggested_load_kg === 36 && typed.days[1].exercises[0].load_hold !== 'matched',
    typed.days.map(d => [d.exercises[0].suggested_load_kg, d.exercises[0].load_hold]))
  const benchDay = (extra: Partial<Exercise>): MesocycleWeek => ({ ...m[0], days: [{ ...m[0].days[0], day: 'Monday', exercises: [
    { ...lift, name: 'Barbell Bench Press', suggested_load_kg: mainKg, suggested_load: `~${mainKg}kg`, per_set_load: undefined, load_hold: undefined, load_from_log: undefined, weight_set_by_user: undefined, block_hold_note: undefined, calibration_ramp: undefined, ...extra },
    arm(40),
  ] }] })
  const typedAnchor = settleWeek(benchDay({ weight_set_by_user: true }), 'Monday', p).week.days[0].exercises[1]
  check('item 2 (13 Dec): a typed main lift is never a clamp\'s anchor (a rough-day bench leaves the one-arm press at its number)',
    typedAnchor.suggested_load_kg === 40 && typedAnchor.load_hold == null, [typedAnchor.suggested_load_kg, typedAnchor.load_hold])
  const loggedAnchor = settleWeek(benchDay({ load_from_log: true }), 'Monday', p).week.days[0].exercises[1]
  check('fixture: a LOGGED bench at the same number does anchor the clamp (the one-arm press comes down), so the check above binds',
    (loggedAnchor.suggested_load_kg ?? 99) < 40, loggedAnchor.suggested_load_kg)
  const planSrc = readFileSync('src/lib/exercise-plan.ts', 'utf8').replace(/\/\/.*$/gm, '')
  const anchorSrc = readFileSync('src/lib/calibration-anchor.ts', 'utf8').replace(/\/\/.*$/gm, '')
  check('source: the one-weight pass, the coherence clamp and the repricing ask ONE predicate',
    /if \(loadSetByAnotherRoad\(ex\)\) continue/.test(planSrc) && /if \(loadSetByAnotherRoad\(ex\)\) return/.test(planSrc) && /const otherRoad = loadSetByAnotherRoad/.test(anchorSrc))
}

// 13 DEC 2026 (B5i (5), item 1): ONLY A COMPLETE ANSWER MAKES A READ STALE. Ending one ease-off early is partial: it
// never drops a read in flight, and every answer that lands leaves the ended one out. Driven at the guard App uses.
{
  type Row = { id: string; joint: string }
  const knee: Row = { id: 'knee', joint: 'knee' }, back: Row = { id: 'back', joint: 'back' }, wrist: Row = { id: 'wrist', joint: 'wrist' }
  // A tiny App: a list, a known flag, and the same three roads (read lands, end, whole local list).
  const app = () => {
    const order = makeEaseOffReads()
    let list: Row[] = [], known = false
    return {
      get list() { return list.map(r => r.id).sort().join(',') }, get known() { return known },
      read() { const newest = order.begin(); return (rows: Row[]) => { if (!newest()) return; list = order.landed(rows); known = true } },
      end(id: string) { order.ended(id); list = order.landed(list) },
      reset() { order.reset(); list = []; known = false },
    }
  }
  // Scenario A: End tapped while the boot restore is in flight (list still []). The restore must still land, less the ended one.
  const a = app()
  const restoreLands = a.read()
  a.end('back')
  restoreLands([knee, back])
  check('item 1 (13 Dec): ending an ease-off while the boot restore is in flight never drops the restore; the knee stays, the ended one goes',
    a.list === 'knee' && a.known, [a.list, a.known])
  // Scenario B: a new ease-off's refresh is in flight when another is ended; the refresh lands with the new one in it.
  const b = app()
  b.read()([knee, back]); const refreshLands = b.read()
  b.end('back')
  refreshLands([knee, back, wrist])
  check('item 1 (13 Dec): a new ease-off\'s refresh still lands after another is ended; the new one is in the list, the ended one is not',
    b.list === 'knee,wrist' && b.known, [b.list, b.known])
  // A read that lands BEFORE the end is put right by the end itself.
  const c = app(); c.read()([knee, back]); c.end('back')
  check('item 1 (13 Dec): the end takes its row off a list already read', c.list === 'knee', c.list)
  // Complete answers still win: a reset makes a read in flight stale, and nothing ended carries over to the next person.
  const d = app(); const old = d.read(); d.end('knee'); d.reset(); old([back]); d.read()([knee])
  check('item 1 (13 Dec): a reset still drops a read in flight, and an ended id does not carry to the next list', d.list === 'knee' && d.known, [d.list, d.known])
  const e = app(); const older = e.read(); const newer = e.read(); newer([knee]); older([knee, back])
  check('fixture: two full reads still resolve latest-wins (the older read lands last and is dropped)', e.list === 'knee', e.list)
}
{
  const endFn = appA.slice(appA.indexOf('const handleEndAdaptation = async'), appA.indexOf('const handleEndAdaptation = async') + 2200)
  check('source: ending an ease-off early never begins or resets the read order; it marks the row ended and filters through landed()',
    endFn.length > 1000 && !/adaptationsOrder\.(begin|reset)\(/.test(endFn) && /adaptationsOrder\.ended\(adaptationId\)/.test(endFn)
    && /setActiveAdaptations\(prev => adaptationsOrder\.landed\(prev\)\)/.test(endFn))
  check('source: both full reads apply their rows through landed() (refresh and the boot restore)',
    /setActiveAdaptations\(adaptationsOrder\.landed\(r\.rows, stillNewest\)\)/.test(appA) && /setActiveAdaptations\(adaptationsOrder\.landed\(context\.adaptations, restoreNewest\)\)/.test(appA)
    && !/setActiveAdaptations\(r\.rows\)/.test(appA) && !/setActiveAdaptations\(context\.adaptations\)/.test(appA))
  check('source: App\'s ease-off order is makeEaseOffReads, and begin() is called only where a full read starts',
    /const adaptationsOrder = useRef\(makeEaseOffReads\([^\n]*\)\)\.current/.test(appA) && (appA.match(/adaptationsOrder\.begin\(\)/g) ?? []).length === 2)
}

// ---------------------------------------------------------------------------
console.log('\n10. Builder B7 (the lead\'s items 8-10): a ramp logged by any road, a rebuild keeps the ramp\'s price, the coach quotes the card')
{
  const { adaptationsCovering, rampFactsOn, rampSessionDate, blockRampDays, blockRampTakesOffersPlace, realRampDayReads } = await import('../src/lib/ramp-done')
  const { getLocalDateString } = await import('../src/lib/dev-clock')
  const { addDays } = await import('../src/lib/session-move')
  const { blockRampSweepDates, planBlockRampSweep } = await import('../src/lib/calibration-anchor')
  const { carryRampPrices, keepAfterRebuild } = await import('../src/lib/keep-his-lifts')
  const { buildCoachLiftDoses } = await import('../src/lib/coach-load-source')
  type Reads = import('../src/lib/ramp-done').RampDayReads
  type Row = import('../src/lib/plan-adaptations-store').PlanAdaptationRow
  const ease = (code: string, start: string, end: string | null, expires: string): Row => ({ id: code, profile_id: 'p', kind: 'injury', status: end ? 'ended_early' : 'active', injury_code: code, equipment_override: null, severity: null, reason: null, affected_week_numbers: [], pre_image: [], pending_action_id: null, starts_at: `${start}T09:00:00.000Z`, expires_at: `${expires}T09:00:00.000Z`, ended_at: end ? `${end}T09:00:00.000Z` : null, created_at: `${start}T09:00:00.000Z` })
  // ITEM 8: which ease-offs covered a day, running or ended since.
  const cov = adaptationsCovering([ease('knees', '2026-10-01', '2026-10-09', '2026-10-20'), ease('wrists', '2026-10-10', null, '2026-10-20'), ease('hips', '2026-09-20', '2026-10-02', '2026-10-20')], '2026-10-06')
  check('item 8: an ease-off that covered the day counts though it ENDED since; one started after or ended before does not', cov.map(a => a.injury_code).join(',') === 'knees' && cov.every(a => a.status === 'active'), cov)
  const dateIn = (weekNo: number, plus = 2) => { const d = new Date(`${p.created_at!.slice(0, 10)}T12:00:00`); d.setDate(d.getDate() + (weekNo - 1) * 7 + plus); return d.toISOString().slice(0, 10) }
  const laterScope = blockRampSweepDates(m, p.created_at as string, dateIn(start2.week_number + 5))
  const rampWeekNo = start2.week_number
  const sweepScope = blockRampSweepDates(m, p.created_at as string, dateIn(rampWeekNo + 1))
  check('fixture: the block ramp is in the first week of block 2', (start2.block_number ?? 1) === 2 && day2.exercises.some(e => e.calibration_ramp === 'block'), [start2.block_number, start2.week_number])
  check('item 8: the ramp sweep reads the ramp week\'s dates before today while he is in that block', !!sweepScope && sweepScope.weekNumber === rampWeekNo && sweepScope.dates.length === 7, sweepScope)
  check('...never a block behind him (in the next block it reads THAT block\'s ramp week), nothing in block 1 or on the ramp week\'s first day', laterScope?.weekNumber !== rampWeekNo && (laterScope == null || laterScope.weekNumber > rampWeekNo) && blockRampSweepDates(m, p.created_at as string, '2026-09-10') == null && blockRampSweepDates(m, p.created_at as string, sweepScope?.dates[0] ?? '') == null)
  const rampDate = sweepScope?.dates[2] ?? '2026-10-07'
  const prevDate = (() => { const d = new Date(`${rampDate}T12:00:00`); d.setDate(d.getDate() - 2); return d.toISOString().slice(0, 10) })()
  const blId = bl.id ?? getExerciseId(bl.name)
  // THE FAKE HOLDS LOGGED INSTANTS, as the server does (B7 review, item 1): a set at 10:00 local, written as UTC, and read
  // back as his LOCAL date. The east-of-UTC cases below run in Sydney, where 10:00 is the evening before in UTC.
  const at10 = (date: string) => new Date(`${date}T10:00:00`).toISOString()
  const fakeReads = (o: { working?: string[]; adaptFails?: boolean; liftFails?: boolean; rows?: Row[]; loggedOn?: string | null; liftLast?: string | null } = {}): Reads => ({
    adaptations: async () => (o.adaptFails ? { rows: [], failed: true } : { rows: o.rows ?? [], failed: false }),
    lastWorkingDate: async (before: string) => (o.working ?? [prevDate, rampDate]).filter(d => d < before).sort().pop() ?? null,
    liftLastDate: async (id: string, before: string) => {
      if (o.liftFails) throw new Error('read failed')
      if (id !== blId) return null
      const last = o.liftLast === undefined ? prevDate : o.liftLast
      const logged = [o.loggedOn, last].filter((d): d is string => !!d).map(at10)
      return logged.map(i => getLocalDateString(new Date(i))).filter(d => d < before).sort().pop() ?? null
    },
  })
  const heldOn = async (r: Reads, prof: UserProfile = p) => rampHoldsToday(bl, { isDeload: false, ...(await rampFactsOn(r, prof, rampDate, [bl])) })
  check('item 8: the day\'s facts, all read and no break: the ramp held that day', await heldOn(fakeReads()))
  check('...a break before that day (last trained 6 weeks before): it did not hold', !(await heldOn(fakeReads({ working: ['2026-08-20', rampDate], liftLast: '2026-08-20' }))))
  check('...the whole break read AS OF that day (the lift itself new to him, every lift last trained 6 weeks before it): it did not hold', !(await heldOn(fakeReads({ working: ['2026-08-20', rampDate], liftLast: null }))) && (await heldOn(fakeReads({ working: [prevDate, rampDate], liftLast: null }))))
  check('...an ease-off that covered that day, ended since: it did not hold (a joint flagged then)', !(await heldOn(fakeReads({ rows: ['knees', 'shoulders', 'lower_back', 'elbows', 'wrists', 'hips'].map(c => ease(c, prevDate, '2026-12-01', '2026-12-30')) }))))
  check('...the ease-off read failed: not known, it did not count', !(await heldOn(fakeReads({ adaptFails: true }))))
  check('...the lift\'s own read failed: not known, it did not count', !(await heldOn(fakeReads({ liftFails: true }))))
  // ITEM 1, EAST OF UTC: the ramp session itself is never its own "last time".
  const tz0 = process.env.TZ
  process.env.TZ = 'Australia/Sydney'
  const fourWeeksBack = addDays(rampDate, -28)
  const returning = fakeReads({ working: [fourWeeksBack, rampDate], loggedOn: rampDate, liftLast: fourWeeksBack })
  const sydneyEased = (await rampFactsOn(returning, p, rampDate, [bl])).liftEased(bl.name)
  check('item 1 (Sydney): a ramp logged at 10:00 local (the evening before in UTC), back after 4 weeks off the lift: the lift\'s own gap is 4 weeks, so it is eased and did not hold',
    sydneyEased === true && !(await heldOn(returning)), { sydneyEased, at: at10(rampDate) })
  // THE REAL READ, through the store, on a fake database that honours its filters: local dates both sides.
  type DbRow = Record<string, unknown>
  let dbRows: DbRow[] = []
  let dbFails = false
  const fakeFrom = (table: string) => {
    const filters: ((r: DbRow) => boolean)[] = []
    const chain: Record<string, unknown> = {}
    chain.select = () => chain
    chain.eq = (c: string, v: unknown) => { filters.push(r => r[c] === v); return chain }
    chain.lt = (c: string, v: unknown) => { filters.push(r => String(r[c]) < String(v)); return chain }
    let lim = Infinity
    chain.order = () => chain
    chain.limit = (n: number) => { lim = n; return chain }
    chain.then = (resolve: (v: unknown) => void) => resolve(dbFails ? { data: null, error: { message: 'TypeError: Failed to fetch' } } : { data: dbRows.filter(r => r.__table === table && filters.every(f => f(r))).sort((x, y) => String(y.completed_at).localeCompare(String(x.completed_at))).slice(0, lim), error: null })
    return chain
  }
  const { setSupabaseClient } = await import('../src/lib/supabase')
  setSupabaseClient({ from: fakeFrom } as never)
  const dbRow = (instant: string, exId = blId): DbRow => ({ __table: 'exercise_set_logs', user_id: 'p1', exercise_id: exId, is_warmup: false, drop_index: 0, weight_kg: 60, is_bodyweight: false, reps_completed: 8, session_id: instant, set_number: 1, completed_at: instant })
  dbRows = [dbRow(at10(fourWeeksBack)), dbRow(at10(rampDate))]
  const realLast = await realRampDayReads('p1').liftLastDate(blId, rampDate).then(v => v, e => `threw ${e}`)
  check('item 1 (Sydney, the real read): the lift\'s last date before its ramp day is 4 weeks back, never the ramp session itself', realLast === fourWeeksBack, { realLast, fourWeeksBack, rows: dbRows.map(r => r.completed_at) })
  // B7 REVIEW NOTE: the date bound is IN the read. 45 sets on the ramp day itself (a busy session) must not fill the
  // 40-row window and hide the session four weeks back.
  dbRows = [dbRow(at10(fourWeeksBack)), ...Array.from({ length: 45 }, (_, i) => dbRow(new Date(`${rampDate}T10:${String(i).padStart(2, '0')}:00`).toISOString()))]
  const busyLast = await realRampDayReads('p1').liftLastDate(blId, rampDate).then(v => v, e => `threw ${e}`)
  const busyWhole = await realRampDayReads('p1').lastWorkingDate(rampDate).then(v => v, e => `threw ${e}`)
  check('B7 review note (Sydney): 45 sets on the ramp day do not hide the session 4 weeks before it (the bound is in the read, not after the 40)', busyLast === fourWeeksBack && busyWhole === fourWeeksBack, { busyLast, busyWhole })
  // B7 REVIEW M1: a failed read with no signal is NOT KNOWN on the ramp's road, never "never trained" from an empty queue.
  dbFails = true
  const { getLastWorkingSessionDate: lastDateOf } = await import('../src/lib/set-log-store')
  const looseOffline = await lastDateOf('p1', rampDate, blId).then(v => v, e => `threw ${e}`)
  const strictLift = await realRampDayReads('p1').liftLastDate(blId, rampDate).then(v => v, () => 'rejected')
  const strictWhole = await realRampDayReads('p1').lastWorkingDate(rampDate).then(v => v, () => 'rejected')
  const factsOffline = await rampFactsOn({ ...realRampDayReads('p1'), adaptations: async () => ({ rows: [], failed: false }) }, p, rampDate, [bl])
  dbFails = false
  check('fixture: the read looks offline, and the loose (other callers\') read answers from the empty queue: null, "never trained"', looseOffline === null, looseOffline)
  check('B7 review M1: the ramp\'s reads reject on that failure (lift and whole history), so the lift\'s easing is NOT KNOWN and the ramp does not count',
    strictLift === 'rejected' && strictWhole === 'rejected' && factsOffline.liftEased(bl.name) === null && !rampHoldsToday(bl, { isDeload: false, ...factsOffline }), { strictLift, strictWhole })
  // ITEM 3: an ease-off begun at 08:00 local on the ramp day is the ramp day's (22:00 UTC the day before is not).
  const morning = new Date(`${rampDate}T08:00:00`).toISOString()
  const covSyd = adaptationsCovering([{ ...ease('knees', rampDate, null, '2026-12-30'), starts_at: morning }], addDays(rampDate, -1))
  const covSyd2 = adaptationsCovering([{ ...ease('knees', '2026-09-01', null, '2026-12-30'), ended_at: new Date(`${rampDate}T08:00:00`).toISOString(), status: 'ended_early' }], rampDate)
  check('item 3 (Sydney): an ease-off started at 08:00 local did not cover the day before; one ended at 08:00 local covered that day', covSyd.length === 0 && covSyd2.length === 1, { morning, covSyd, covSyd2 })
  process.env.TZ = tz0
  // ITEM 2: THE RAMP SESSION IS THE SWEEP'S, never the latest log of the lift that week.
  const weekDates = sweepScope?.dates ?? []
  const rampDay = weekDates.find(d => blockRampDays(start2, [d], [], new Map([[d, blockLog]])).some(x => x.dayName === day2.day)) ?? rampDate
  const laterDate = weekDates.find(d => d > rampDay && d !== rampDay) ?? weekDates[weekDates.length - 1]
  const twice = new Map<string, ExerciseSetLog[]>([[rampDay, blockLog], [laterDate, [set(bl.name, 50, 8, 7, 1)]]])
  const days = blockRampDays(start2, weekDates, [], twice)
  const { sessionForDate: sessionOn } = await import('../src/lib/session-move')
  const sessions = weekDates.flatMap(date => { const d = sessionOn({ date, plan: start2.days, moves: [] }).day; return d ? [{ date, dayName: d.day }] : [] })
  const readOf = (dd: typeof days) => ({ days: dd, sessions })
  check('fixture: the lift is logged twice in the ramp week, on its ramp day and a later day', !!laterDate && laterDate > rampDay && days.length >= 1, { rampDay, laterDate, days: days.map(d => d.date) })
  check('item 2: the ramp session is the slot\'s own day, never the later log of the same lift', rampSessionDate(days, day2.day, bl) === rampDay && rampSessionDate(days, day2.day + 'x', bl) === null)
  const otherOnly = blockRampDays(start2, weekDates, [], new Map([[rampDay, [set('Some Other Lift', 20, 10, 7, 1)]]]))
  check('...the ramp day logged with only OTHER lifts (the ramp lift skipped): not its ramp session', otherOnly.length >= 1 && rampSessionDate(otherOnly, day2.day, bl) === null, otherOnly.map(d => d.date))
  check('...not logged yet: null (still to come)', rampSessionDate(blockRampDays(start2, weekDates, [], new Map()), day2.day, bl) === null)
  // The offer judges the ramp day: ramp under a break, a clean later log of the lift keeps the offer...
  const breakThenClean = (o: { rampHeld: boolean }): Reads => ({
    adaptations: async () => ({ rows: [], failed: false }),
    lastWorkingDate: async before => (o.rampHeld ? [addDays(rampDay, -2), rampDay, laterDate] : ['2026-06-01', rampDay, laterDate]).filter(d => d < before).sort().pop() ?? null,
    liftLastDate: async (id, before) => id !== blId ? null : (o.rampHeld ? [addDays(rampDay, -2), rampDay, laterDate] : ['2026-06-01', rampDay, laterDate]).filter(d => d < before).sort().pop() ?? null,
  })
  check('item 2: ramp done during a break, the lift logged again cleanly later that week: the offer stays (judged on the RAMP day)',
    !(await blockRampTakesOffersPlace(breakThenClean({ rampHeld: false }), p, bl, day2.day, readOf(days), laterDate)))
  check('...ramp held on its day, a later log under an ease-off: the ramp takes the offer\'s place (anchored, never also offered)',
    await blockRampTakesOffersPlace({ ...breakThenClean({ rampHeld: true }), adaptations: async () => ({ rows: ['knees', 'shoulders', 'lower_back', 'elbows', 'wrists', 'hips'].map(c => ease(c, laterDate, null, '2026-12-30')), failed: false }) }, p, bl, day2.day, readOf(days), addDays(laterDate, 1)))
  check('...a ramp still to come takes it while it holds today; not when today\'s facts are not known',
    await blockRampTakesOffersPlace(fakeReads({ liftLast: '2026-09-28' }), p, bl, day2.day, readOf([]), weekDates[0] ?? rampDate)
    && !(await blockRampTakesOffersPlace(fakeReads({ liftLast: '2026-09-28', adaptFails: true }), p, bl, day2.day, readOf([]), weekDates[0] ?? rampDate)))
  check('...whether it was done not known (the read failed): the offer keeps the lift; a lift with no block ramp never takes it',
    !(await blockRampTakesOffersPlace(fakeReads(), p, bl, day2.day, null, laterDate)) && !(await blockRampTakesOffersPlace(fakeReads(), p, { ...bl, calibration_ramp: undefined }, day2.day, readOf(days), laterDate)))
  // B7 REVIEW M2: the slot's ramp day PASSED with no ramp session (not trained, or the lift logged on another day by his own
  // workout, the coach or "I did it"): the ramp did not happen and the sweep anchors nothing, so the offer keeps the lift,
  // whatever today's facts say. Only a ramp day today or ahead is judged on today's facts.
  const onlyLater = blockRampDays(start2, weekDates, [], new Map([[laterDate, [set(bl.name, 50, 8, 7, 1)]]]))
  const holdsNow = fakeReads({ liftLast: '2026-09-28' })
  check('fixture: today\'s facts hold (a ramp still ahead takes the offer\'s place) and the ramp day is in the read\'s sessions', await blockRampTakesOffersPlace(holdsNow, p, bl, day2.day, readOf([]), rampDay) && sessions.some(x => x.dayName === day2.day && x.date === rampDay))
  check('B7 review M2: the ramp day passed untrained: the offer keeps the lift (never suppressed on today\'s facts)', !(await blockRampTakesOffersPlace(holdsNow, p, bl, day2.day, readOf([]), laterDate)))
  check('...the ramp day passed and the lift was logged only on ANOTHER day that week: the offer keeps it', rampSessionDate(onlyLater, day2.day, bl) === null && !(await blockRampTakesOffersPlace(holdsNow, p, bl, day2.day, readOf(onlyLater), addDays(laterDate, 1))))
  // THE READ (readBlockRampDays): today counts for the offer, and a failed read is NOT KNOWN (null), never "not done".
  const { readBlockRampDays, blockRampSweepDates: sweepDatesOf } = await import('../src/lib/ramp-done')
  const lastRampDate = weekDates[weekDates.length - 1]
  const toLast = sweepDatesOf(m, p.created_at as string, lastRampDate)
  const toLastIncl = sweepDatesOf(m, p.created_at as string, lastRampDate, { throughToday: true })
  check('the offer reads its ramp week THROUGH today (a ramp logged today is done); the sweep, before it',
    !!toLast && !toLast.dates.includes(lastRampDate) && !!toLastIncl && toLastIncl.dates.includes(lastRampDate), { toLast, toLastIncl })
  let failOn: 'none' | 'moves' | 'sets' = 'none'
  const sessionFrom = (table: string) => {
    const q: { not?: boolean; inCol?: string; inVals?: unknown[] } = {}
    const chain: Record<string, unknown> = {}
    for (const k of ['select', 'eq', 'gte', 'lte', 'order', 'limit']) chain[k] = () => chain
    chain.not = () => { q.not = true; return chain }
    chain.in = (c: string, v: unknown[]) => { q.inCol = c; q.inVals = v; return chain }
    chain.then = (resolve: (v: unknown) => void) => {
      const err = { message: 'boom' }
      if (table === 'workout_sessions' && q.not) return resolve(failOn === 'moves' ? { data: null, error: err } : { data: [], error: null })
      if (table === 'workout_sessions') return resolve(failOn === 'sets' ? { data: null, error: err } : { data: [{ id: 'ramp-s', date: rampDay }], error: null })
      return resolve({ data: [{ user_id: 'p1', session_id: 'ramp-s', exercise_id: blId, exercise_name: bl.name, set_number: 1, is_warmup: false, drop_index: 0, weight_kg: 60, reps_completed: 8, is_bodyweight: false, completed_at: at10(rampDay) }], error: null })
    }
    return chain
  }
  setSupabaseClient({ from: sessionFrom } as never)
  const readOk = await readBlockRampDays('p1', m, p.created_at as string, lastRampDate, { throughToday: true }).catch(e => `threw ${e}`)
  failOn = 'moves'
  const readMovesFail = await readBlockRampDays('p1', m, p.created_at as string, lastRampDate, { throughToday: true }).catch(e => `threw ${e}`)
  failOn = 'sets'
  const readSetsFail = await readBlockRampDays('p1', m, p.created_at as string, lastRampDate, { throughToday: true }).catch(e => `threw ${e}`)
  failOn = 'none'
  check('the read finds the ramp session from the log', typeof readOk === 'object' && readOk != null && rampSessionDate(readOk.days, day2.day, bl) === rampDay, readOk)
  check('...and names the session on every date read, logged or not (the ramp day included)', typeof readOk === 'object' && readOk != null && readOk.sessions.some(x => x.dayName === day2.day && x.date === rampDay) && readOk.sessions.length > readOk.days.length, typeof readOk === 'object' ? readOk?.sessions : readOk)
  check('...the moves read failed: not known (null), never "not done"', readMovesFail === null, readMovesFail)
  check('...the sets read failed: not known (null), never "not done"', readSetsFail === null, readSetsFail)
  const doneSrc8 = readFileSync('src/lib/ramp-done.ts', 'utf8').replace(/\/\/.*$/gm, '')
  const offerSrc8 = readFileSync('src/lib/reforecast.ts', 'utf8').replace(/\/\/.*$/gm, '')
  check('source: the sweep and the re-forecast (which replaced the offer) read the ramp sessions through ONE reader (readBlockRampDays -> blockRampDays)',
    /readBlockRampDays\(profileId, current\(\), planCreatedAt, today\)/.test(readFileSync('src/lib/calibration-anchor.ts', 'utf8')) && /readBlockRampDays\(profileId, mesocycle, planCreatedAt, today, \{ throughToday: true \}\)/.test(offerSrc8)
    && /days: blockRampDays\(week, dates, moves\.moves, setsByDate\)/.test(doneSrc8) && !/\.slice\(0, 10\)/.test(doneSrc8))
  // THE SWEEP: the same decision as Finish, on the day's own facts.
  const finishSame = planCalibrationAnchors(m, p, start2.week_number, day2.day, blockLog, DAY)
  const swept = planBlockRampSweep(m, p, start2.week_number, [{ date: rampDate, dayName: day2.day, sets: blockLog, facts: { liftEased: () => false, profile: p } }])
  check('item 8: a block ramp logged by another road, its day held, re-anchors the block exactly as Finish would', swept.applied.length > 0 && JSON.stringify(swept.next) === JSON.stringify(finishSame.next) && swept.nextWeekNumber === start2.week_number + 1, swept.applied)
  const sweptNot = planBlockRampSweep(m, p, start2.week_number, [{ date: rampDate, dayName: day2.day, sets: blockLower, facts: { liftEased: () => null, profile: p } }])
  const sweptEased = planBlockRampSweep(m, p, start2.week_number, [{ date: rampDate, dayName: day2.day, sets: blockLower, facts: { liftEased: () => true, profile: p } }])
  const sweptNoProfile = planBlockRampSweep(m, p, start2.week_number, [{ date: rampDate, dayName: day2.day, sets: blockLog, facts: { liftEased: () => false, profile: null } }])
  check('...and with its day not known, eased, or its profile not read: nothing, up or down', same(sweptNot) && same(sweptEased) && same(sweptNoProfile))
  const calSrc8 = readFileSync('src/lib/calibration-anchor.ts', 'utf8').replace(/\/\/.*$/gm, '')
  check('source: the open-time sweep reaches the block ramp when there is no testing week to sweep, on each date\'s own facts',
    /if \(!scope\) return sweepBlockRamp\(params\)/.test(calSrc8) && /facts: await rampFactsOn\(reads, who\.profile, d\.date, d\.ramps\)/.test(calSrc8))

  // ITEM 9: a rebuild carries the ramp's price, never above it.
  const rebuildFixture = async (factor: number, loadCarries: boolean, seedKey: string) => {
    setRandomSource(seededRngFromKey(seedKey))
    let fresh: MesocycleWeek[]
    try { fresh = generateMesocycle(p, generateExercisePlan(p, []).plan) } finally { resetRandomSource() }
    const kg = (lift.suggested_load_kg ?? 40) * factor
    const ramped = planCalibrationAnchors(m, p, week1.week_number, day1.day, [1, 2, 3].map(n => set(lift.name, kg, 8, 8, n)), DAY).next
    // A rebuild from week 5 keeps the weeks behind him as they are (the one rebuild road regenerates from the live week).
    fresh = fresh.map(w => (w.week_number < 5 ? ramped.find(x => x.week_number === w.week_number)! : w))
    const regenerated = (wn: number, dn: string) => fresh.find(w => w.week_number === wn)?.days.find(d => d.day === dn) !== ramped.find(w => w.week_number === wn)?.days.find(d => d.day === dn)
    const plain = await keepAfterRebuild(ramped, fresh, { liveWeek: 5, exclusions: [], profileFor: () => p, planCreatedAt: p.created_at, loadCarries })
    return { ramped, fresh, plain, regenerated }
  }
  const rows = (plan: MesocycleWeek[], wn: number) => plan.find(w => w.week_number === wn)!.days.flatMap(d => d.exercises).filter(e => e.name === lift.name && e.suggested_load_kg != null).map(e => e.suggested_load_kg!)
  const rampRowsOf = (plan: MesocycleWeek[]) => plan.flatMap(w => w.days.flatMap(d => d.exercises.filter(e => e.name === lift.name && e.load_source === 'ramp_estimate').map(() => w.week_number)))
  const light = await rebuildFixture(0.75, true, 'b7-light')
  const lightWeeks = [...new Set(rampRowsOf(light.ramped))].filter(n => n >= 5)
  const freshAbove = lightWeeks.filter(n => Math.max(...rows(light.fresh, n)) > Math.max(...rows(light.ramped, n)) + 0.01)
  check('fixture: the ramp came in light, and the fresh rebuild\'s table prices sit ABOVE it in later weeks (the measured defect)', lightWeeks.length >= 4 && freshAbove.length > 0, [lightWeeks, freshAbove])
  const above = lightWeeks.flatMap(n => rows(light.plain, n).filter(kg => kg > Math.max(...rows(light.ramped, n)) + 0.01).map(kg => `wk${n} ${kg}`))
  check('item 9: after a rebuild (Update my plan, a change of days or length), no later week is priced above what the ramp proved', above.length === 0, above.slice(0, 5))
  check('...and the rows it re-prices say they are the ramp\'s estimate, never history', lightWeeks.every(n => light.plain.find(w => w.week_number === n)!.days.flatMap(d => d.exercises).filter(e => e.name === lift.name && e.suggested_load_kg != null).every(e => e.load_source === 'ramp_estimate' || e.load_from_log || e.weight_set_by_user)))
  const lightNoCarry = await rebuildFixture(0.75, false, 'b7-light')
  check('...on a road about load too (an injury, the kit, a ceiling): a LOWER ramp price is always kept', lightWeeks.every(n => Math.max(...rows(lightNoCarry.plain, n)) <= Math.max(...rows(light.ramped, n)) + 0.01))
  const heavy = await rebuildFixture(1.3, true, 'b7-heavy')
  const heavyWeeks = [...new Set(rampRowsOf(heavy.ramped))].filter(n => n >= 5 && !heavy.ramped.find(w => w.week_number === n)!.is_deload)
  const heavyBack = heavyWeeks.filter(n => Math.max(...rows(heavy.plain, n)) >= Math.max(...rows(heavy.ramped, n)) - 0.01)
  check('fixture: the ramp came in heavy, above the table', heavyWeeks.some(n => Math.max(...rows(heavy.fresh, n)) < Math.max(...rows(heavy.ramped, n)) - 0.01), heavyWeeks)
  check('item 9: on a road not about load (days, length, the plan update) the HIGHER ramp price comes with his lift, as an earned weight does', heavyBack.length === heavyWeeks.length && heavyWeeks.length > 0, [heavyWeeks, heavyBack])
  const heavyNoCarry = await rebuildFixture(1.3, false, 'b7-heavy')
  const raisedNoCarry = heavyWeeks.filter(n => Math.max(...rows(heavyNoCarry.plain, n)) > Math.max(...rows(heavyNoCarry.fresh, n)) + 0.01)
  check('...and on a road about load the rebuild\'s own lower price stands (K1: never raised)', raisedNoCarry.length === 0, raisedNoCarry)
  const direct = carryRampPrices(light.ramped, light.fresh, { liveWeek: 9, regenerated: light.regenerated, profileFor: () => p, loadCarries: true })
  check('...weeks before the live week are never touched', direct.filter(w => w.week_number < 9).every(w => w === light.fresh.find(x => x.week_number === w.week_number)))
  const none = carryRampPrices(light.ramped, light.fresh, { liveWeek: 5, regenerated: () => false, profileFor: () => p, loadCarries: true })
  check('...nor a day the rebuild left as it was', none === light.fresh || none.every((w, i) => w === light.fresh[i]))
  const unstamped = light.ramped.map(w => ({ ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => ({ ...e, ramp_priced_max_kg: undefined })) })) }))
  check('...and a plan with no ramp stamp (no ramp ever priced it) is left as the rebuild made it', carryRampPrices(unstamped, light.fresh, { liveWeek: 5, regenerated: light.regenerated, profileFor: () => p, loadCarries: true }) === light.fresh)

  // ITEM 10: the coach quotes the card's own weight for today's ramp.
  const firstRow = day1.exercises.find(e => e.calibration_ramp === 'first')!
  // D1: with the profile read, a stand-down keeps the printed (testing-week) weight; with it NOT read it comes down (H3).
  const stoodDown = withRampStoodDown(firstRow, RAMP_NOT_KNOWN_TODAY, undefined)
  check('fixture: the card stands today\'s first ramp down to a lighter weight', stoodDown.suggested_load_kg != null && stoodDown.suggested_load_kg < (firstRow.suggested_load_kg ?? 0), [firstRow.suggested_load_kg, stoodDown.suggested_load_kg])
  const doses = (todayRows: Exercise[] | null | undefined) => buildCoachLiftDoses({ days: [day1], todayDayName: day1.day, calibrationWeek: true, todayRows })
  const dose = (todayRows: Exercise[] | null | undefined, name: string) => doses(todayRows).find(d => d.name === name)
  check('item 10: lift_doses quotes the weight the card SHOWS for a stood-down first ramp, never the stored estimate', dose(day1.exercises.map(e => (e === firstRow ? stoodDown : e)), firstRow.name)?.kg === stoodDown.suggested_load_kg, dose(day1.exercises.map(e => (e === firstRow ? stoodDown : e)), firstRow.name))
  check('...and with the card\'s rows not read, today\'s ramp has no kg (not known), never the stored one', dose(null, firstRow.name)?.kg === null)
  const plainRow = day1.exercises.find(e => !e.calibration_ramp && e.suggested_load_kg != null)!
  check('...a lift without a ramp keeps the plan\'s kg when the rows are not read, and another day\'s rows keep the plan\'s', dose(null, plainRow.name)?.kg === plainRow.suggested_load_kg
    && buildCoachLiftDoses({ days: [day1], todayDayName: 'Nonday', calibrationWeek: true, todayRows: [stoodDown] }).find(d => d.name === firstRow.name)?.kg === firstRow.suggested_load_kg)
  const chatSrc = readFileSync('src/components/ChatAssistant.tsx', 'utf8').replace(/\/\/.*$/gm, '')
  const dosesCall = chatSrc.slice(chatSrc.indexOf('const liftDoses = buildCoachLiftDoses({'), chatSrc.indexOf('const liftDoses = buildCoachLiftDoses({') + 500)
  check('source: the chat hands lift_doses the card\'s own rows for today', /todayRows: cardRows,/.test(dosesCall))
}
console.log(`\n${ran - failures}/${ran} checks passed`)
if (failures > 0) process.exit(1)
