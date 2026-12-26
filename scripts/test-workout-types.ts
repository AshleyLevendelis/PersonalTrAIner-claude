// ---------------------------------------------------------------------------
// test:workout-types — the training he enjoys: circuits, HIIT, classes and jump training (phase 3; his ruling 15 Dec
// 2026; docs/plans/workout-types.md).
//   [1] the readers: his picks, the class-style day
//   [2] the jump gates: every item on the hard list holds jumps back; a clean case does not
//   [3] the formats: by level and block, progression inside a block, the deload, fitting the minutes, his pool only
//   [4] the hard-day budget eases a format AS a format
//   [5] generated plans: stations from his pool, no jumps for anyone barred, jump days apart and on leg days, the week
//       inside its hard-day budget, the time asked for kept, the pick in the week, deloads lighter, the class day
//   [6] the wiring
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { enjoyedTrainingOf, classDayFrom, jumpsHeldBack, buildFormat, classFormat, hiitKindFor, rpeFor, stationFor, jumpContacts, jumpMoveFor, withJumpBlock, withWorkoutTypes, rungFor, CLASS_DAY_LIFT_FLOOR } from '../src/lib/workout-types'
import { withinHardDayBudget, isHeavyLegDay, dayIndex, easedPlanned } from '../src/lib/hard-days'
import { generateMesocycle, setRandomSource, resetRandomSource, getConstrainedPool } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { estimateDaySeconds, getSessionMaximumSeconds } from '../src/lib/session-duration'
import { liftingDaysFor, classDayOf } from '../src/lib/running'
import { JUMP_INJURY_CODES, personJumpsHeldLine, enjoyedTrainingContextLine } from '../src/lib/jump-gates'
import { INJURED_JOINTS } from '../src/lib/exercise-db'
import type { UserProfile, WorkoutDay, TrainingFormat, MesocycleWeek } from '../src/lib/types'
import { stationBarred, gatedPool, settleFormatsAndJumps, withTypesStoodDown, JUMP_MOVES } from '../src/lib/workout-types'
import { lighterTypesDay, LIGHTER_FORMAT_RPE } from '../src/lib/training-format'
import { settleWeek, settleWeekTypes } from '../src/lib/settle-week'
import { banExerciseFromMesocycle } from '../src/lib/mesocycle-edit'
import { planLighterToday, undoLighterToday, CHANGED_SINCE } from '../src/lib/lighter-today'
import { canonical } from '../src/lib/canonical'
import { readinessLighterDay, planReadinessLighter } from '../src/lib/readiness'
import { easierWeek, dropExtras } from '../src/lib/smart-blocks-apply'
import { shortenDayTo, classSessionPossible } from '../src/lib/exercise-plan'
import { offerStillHolds } from '../src/lib/offer-still-holds'
import { LEVEL_NOT_READ } from '../src/lib/training-level'
import { lifterContextOf } from '../src/lib/lifter-context'
import { WORKOUT_TYPE_WORDS } from '../src/lib/coach-voice'
import { substituteForInjury, untrainedPlanContext } from '../src/lib/plan-adaptations'
import { holdLatePregnancyWeeks } from '../src/lib/late-pregnancy-hold'
import { undoKeepingPregnancyRules } from '../src/lib/keep-his-lifts'
import { setStandingExclusions } from '../src/lib/standing-exclusions'
import { typesPoolFor, daysDroppedForRecovery } from '../src/lib/exercise-plan'
import { barredByBan, typesCtxOf } from '../src/lib/workout-types'
import { revertAdaptationChanges, withFormatsLeft } from '../src/lib/plan-adaptations'
import { registerNearCopies } from '../src/lib/exercise-db'

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const quiet = <T>(f: () => T): T => { const l = console.log, w = console.warn; console.log = () => {}; console.warn = () => {}; try { return f() } finally { console.log = l; console.warn = w } }
const W = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const person = (extra: Partial<UserProfile> = {}): UserProfile => ({
  id: 'p1', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'fat_loss',
  equipment_access: 'full_gym', injuries: [], training_style: 'hybrid', training_experience: 'intermediate', session_duration_preference: '45-60',
  recovery_capacity: 'moderate', workout_split_preference: 'ai_recommendation', training_days: W.map(day => ({ day, available: W.slice(0, 5).includes(day) })),
  dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [], conditioning_preference: 'love', cardio_days_per_week: 0,
  enjoyed_training: ['circuits', 'hiit', 'classes', 'jumps'], ...extra,
}) as unknown as UserProfile
const fullPool = new Set(quiet(() => getConstrainedPool(person(), [], { skipStyle: true })).map(e => e.name))
const ctx = (extra: Partial<{ weekInBlock: number; blockIndex: number; isDeload: boolean; isCalibrationWeek: boolean }> = {}) => ({ weekInBlock: 1, blockIndex: 0, isDeload: false, isCalibrationWeek: false, ...extra })

console.log('\n[1] The readers')
check('1a. picks: known values only, in setup order, once each; a missing or odd value is none',
  enjoyedTrainingOf({ enjoyed_training: ['jumps', 'yoga', 'hiit', 'hiit'] }).join() === 'hiit,jumps' && enjoyedTrainingOf({ enjoyed_training: null }).length === 0 && enjoyedTrainingOf(null).length === 0 && enjoyedTrainingOf({ enjoyed_training: 'hiit' as never }).length === 0)
check(`1b. a class takes a day only where lifting keeps ${CLASS_DAY_LIFT_FLOOR}: four lifting days give one, three give none`,
  classDayFrom(['Monday', 'Tuesday', 'Thursday', 'Friday'], { enjoyed_training: ['classes'] }) !== null && classDayFrom(['Monday', 'Wednesday', 'Friday'], { enjoyed_training: ['classes'] }) === null)
check('1c. ...never without the class pick, never with a running goal', classDayFrom(['Monday', 'Tuesday', 'Thursday', 'Friday'], { enjoyed_training: ['hiit'] }) === null && classDayFrom(['Monday', 'Tuesday', 'Thursday', 'Friday'], { enjoyed_training: ['classes'], running_goal: '5k' }) === null)
{
  const day = classDayFrom(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], { enjoyed_training: ['classes'] })!
  const rest = new Set(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].filter(d => d !== day).map(dayIndex))
  const pairs = [...rest].filter(i => rest.has(i + 1)).length
  check('1d. the class day leaves the fewest lifting days back to back (Mon-Fri: two pairs, not three)', pairs === 2, { day, pairs })
}
{
  const p = person({ training_days: W.map(day => ({ day, available: W.slice(0, 5).includes(day) })) })
  const lift = liftingDaysFor(p, false)
  const cd = classDayOf(p, false)
  check('1e. the split and the week read one class day: liftingDaysFor leaves it out, classDayOf names it', !!cd && !!lift && !lift.has(cd) && lift.size === 4, { cd, lift: lift && [...lift] })
}

console.log('\n[2] The jump gates (the hard list)')
const held = (extra: Partial<UserProfile>, c = ctx()) => jumpsHeldBack(person(extra), c)
check('2a. a 34-year-old intermediate with nothing flagged, block 1, a loading week: allowed', held({}) === null)
check('2b. the testing week holds them back', held({}, ctx({ isCalibrationWeek: true })) === 'testing_week')
check("2c. a beginner or a novice is held back at every block (the catalogue's jumps need intermediate skill); an intermediate is not",
  [0, 1, 3].every(b => held({ training_experience: 'beginner' }, ctx({ blockIndex: b })) === 'level' && held({ training_experience: 'novice' }, ctx({ blockIndex: b })) === 'level') && held({}, ctx({ blockIndex: 0 })) === null)
check('2d. from 65 at any level, and a beginner from 60; a 60-year-old intermediate is allowed',
  held({ age: 66, training_experience: 'advanced' }) === 'age' && held({ age: 61, training_experience: 'beginner' }, ctx({ blockIndex: 2 })) === 'age' && held({ age: 61 }) === null)
check('2e. pregnant, at any stage', held({ health_conditions: ['pregnancy'] }) === 'pregnant')
check('2f. any other health condition', held({ health_conditions: ['high_blood_pressure'] }) === 'health')
check('2g. a knee, an ankle, a hip or a lower back on the injuries list; an injury the app cannot place ("Other")',
  ['knees', 'ankles', 'hips', 'lower_back'].every(j => held({ injuries: [j] }) === 'joint') && held({ injuries: ['Other: tight calf'] }) === 'joint', ['knees', 'ankles', 'hips', 'lower_back', 'Other: tight calf'].map(j => held({ injuries: [j] })))
check('2g2. the barred injury codes are exactly those whose joints take a landing (the catalogue\'s own map)',
  Object.keys(INJURED_JOINTS).filter(c => INJURED_JOINTS[c].some(j => ['knee', 'ankle', 'hip', 'lower_back_axial'].includes(j))).sort().join() === [...JUMP_INJURY_CODES].sort().join(), JUMP_INJURY_CODES)
check('2h. a shoulder or wrist alone does not', held({ injuries: ['shoulders'] }) === null && held({ injuries: ['wrists'] }) === null)
check('2i. not known: injuries not read, level not known, age not known', held({ injuries: null as never }) === 'not_known' && held({ training_experience: null as never }) === 'not_known' && held({ age: null as never }) === 'not_known')
check('2j. a body-mass index of 35 or more; 34 is allowed (on the box only, 3f)', held({ weight_kg: 114 }) === 'body_mass' && held({ weight_kg: 110 }) === null)
check('2k. a 20-30 minute session', held({ session_duration_preference: '20-30' }) === 'short_session')

check("2l. Profile's line says why for the person (70: from 65; a novice: intermediate level), nothing for a clean case, nothing without the pick",
  /from 65/.test(personJumpsHeldLine(person({ age: 70 })) ?? '') && personJumpsHeldLine(person()) === null && /intermediate level/.test(personJumpsHeldLine(person({ training_experience: 'novice' })) ?? '') && personJumpsHeldLine(person({ age: 70, enjoyed_training: ['hiit'] })) === null)
check("2m. the coach is told the picks and the held-back reason; nothing when none is picked",
  /circuits, hiit, classes, jumps/.test(enjoyedTrainingContextLine(person({ age: 70 }))) && /held back: .*from 65/.test(enjoyedTrainingContextLine(person({ age: 70 }))) && enjoyedTrainingContextLine(person({ enjoyed_training: [] })) === '')

console.log('\n[3] The formats')
const P = person()
check('3a. HIIT by level: a beginner, an unknown level and a health condition get EMOM only; Tabata only intermediate and up',
  [0, 1, 2].every(b => hiitKindFor(person({ training_experience: 'beginner' }), b) === 'emom' && hiitKindFor(person({ health_conditions: ['diabetes'] }), b) === 'emom' && hiitKindFor(person({ training_experience: null as never }), b) === 'emom')
  && [0, 1, 2, 3].every(b => hiitKindFor(person({ training_experience: 'novice' }), b) !== 'tabata') && [0, 1, 2].map(b => hiitKindFor(P, b)).join() === 'emom,amrap,tabata')
const f = (type: 'hiit' | 'circuits' | 'classes', c: ReturnType<typeof ctx>, minutes: number | null = null, p = P) => buildFormat(type, p, fullPool, c, minutes)!
check('3b. EMOM grows inside a block: 10, 12, 14 minutes; the deload is 8', [1, 2, 3].map(w => f('hiit', ctx({ weekInBlock: w })).minutes).join() === '10,12,14' && f('hiit', ctx({ isDeload: true })).minutes === 8)
check('3c. a circuit gets denser inside a block: 30:30, 35:25, 40:20; the deload 30:30',
  [1, 2, 3].map(w => { const x = f('circuits', ctx({ weekInBlock: w })); return `${x.workSeconds}:${x.restSeconds}` }).join() === '30:30,35:25,40:20' && f('circuits', ctx({ isDeload: true })).workSeconds === 30)
check('3d. Tabata: 2, 3, 3 blocks; the deload one', [1, 2, 3].map(w => f('hiit', ctx({ weekInBlock: w, blockIndex: 2 })).blocks).join() === '2,3,3' && f('hiit', ctx({ isDeload: true, blockIndex: 2 })).blocks === 1)
check('3e. effort: HIIT 8, circuits and classes 7, a cautious lifter and the testing week 7, the deload 6',
  rpeFor('hiit', P, ctx()) === 8 && rpeFor('circuits', P, ctx()) === 7 && rpeFor('hiit', person({ training_experience: 'beginner' }), ctx()) === 7 && rpeFor('hiit', P, ctx({ isCalibrationWeek: true })) === 7 && rpeFor('hiit', P, ctx({ isDeload: true })) === 6)
{
  const all: TrainingFormat[] = []
  for (const type of ['hiit', 'circuits', 'classes'] as const) for (const m of [6, 8, 10, 12, 17, 25]) for (const w of [1, 2, 3]) for (const b of [0, 1, 2]) { const x = buildFormat(type, P, fullPool, ctx({ weekInBlock: w, blockIndex: b }), m); if (x) all.push(x) }
  check('3f. a format fitted to a block never runs past its minutes (every type, 6-25 minutes, every week and block)', all.length > 100 && all.every(x => x.minutes <= 25) && (() => { for (const type of ['hiit', 'circuits'] as const) for (const m of [6, 8, 10, 12, 17]) { const x = buildFormat(type, P, fullPool, ctx({ weekInBlock: 3 }), m); if (x && x.minutes > m) return false } return true })())
  check('3g. a circuit keeps two rounds before it keeps more stations (8 minutes: two rounds of three)', (() => { const x = f('circuits', ctx(), 8); return x.rounds / x.stations.length === 2 && x.stations.length === 3 })(), f('circuits', ctx(), 8))
}
check('3h. stations only from his pool: a home lifter with no kit gets no machine, bike or kettlebell', (() => {
  const home = person({ equipment_access: 'bodyweight' as never })
  const pool = new Set(quiet(() => getConstrainedPool(home, [], { skipStyle: true })).map(e => e.name))
  const xs = (['hiit', 'circuits'] as const).flatMap(t => [0, 1, 2].map(b => buildFormat(t, home, pool, ctx({ blockIndex: b }), null))).filter(Boolean) as TrainingFormat[]
  return xs.length > 0 && xs.every(x => x.stations.every(s => pool.has(s))) && xs.every(x => !x.stations.some(s => /Rowing|Cycling|Cable|Kettlebell|Elliptical/.test(s)))
})())
check('3i. no station is a jump (box jumps, broad jumps, bounds), even with every move in the pool', ['lower', 'push', 'pull', 'hinge', 'trunk', 'engine'].every(s => [0, 1, 2, 3, 9].every(r => !/Box Jumps|Broad Jumps|Skater Bounds/.test(stationFor(s as never, new Set([...fullPool, 'Box Jumps', 'Broad Jumps', 'Skater Bounds']), r) ?? ''))))
check('3j. a harder variation each block: the lower and push stations move up a rung from block 1 to block 2 (intermediate)',
  rungFor(P, 1) === rungFor(P, 0) + 1 && (() => { const a = f('circuits', ctx({ blockIndex: 0 })), b = f('circuits', ctx({ blockIndex: 1 })); return a.stations[0] !== b.stations[0] && a.stations[1] !== b.stations[1] })(), [f('circuits', ctx({ blockIndex: 0 })).stations, f('circuits', ctx({ blockIndex: 1 })).stations])
check("3k. a beginner's first two blocks stay on the first rung", rungFor(person({ training_experience: 'beginner' }), 0) === 0 && rungFor(person({ training_experience: 'beginner' }), 1) === 0 && rungFor(person({ training_experience: 'beginner' }), 2) === 1)
check('3l. a class-style session: 40 minutes (30 on a 30-45 session, 20 on 20-30), blocks of four stations, the deload two rounds',
  classFormat(P, fullPool, ctx())!.minutes === 40 && classFormat(person({ session_duration_preference: '30-45' }), fullPool, ctx())!.minutes === 30 && classFormat(person({ session_duration_preference: '20-30' }), fullPool, ctx())!.minutes === 20
  && (() => { const x = classFormat(P, fullPool, ctx({ isDeload: true }))!; return x.rounds / ((x.blocks ?? 1) * 4) === 2 })())
check('3m. contacts by level and week: intermediate 20, 25, 30, the deload 12; an advanced lifter 24, 30, 36, the deload 15',
  [1, 2, 3].map(w => jumpContacts(P, ctx({ weekInBlock: w }))).join() === '20,25,30' && jumpContacts(P, ctx({ isDeload: true })) === 12 && [1, 2, 3].map(w => jumpContacts(person({ training_experience: 'advanced' }), ctx({ weekInBlock: w }))).join() === '24,30,36' && jumpContacts(person({ training_experience: 'advanced' }), ctx({ isDeload: true })) === 15)
{
  // A novice's and a beginner's OWN pool (the catalogue's skill demand) holds neither jump: the level gate says why.
  const ownPool = (lvl: string) => new Set(quiet(() => getConstrainedPool(person({ training_experience: lvl as never }), [], { skipStyle: true })).map(e => e.name))
  check('3n. the jump: box jumps first, broad jumps next block; a body-mass index of 30-35 stays on the box; a novice\'s and a beginner\'s own pool hold no jump (nothing to build)',
    jumpMoveFor(P, fullPool, 0) === 'Box Jumps' && jumpMoveFor(P, fullPool, 1) === 'Broad Jumps' && jumpMoveFor(person({ weight_kg: 102 }), fullPool, 3) === 'Box Jumps'
    && ['novice', 'beginner'].every(l => jumpMoveFor(person({ training_experience: l as never }), ownPool(l), 1) === null) && jumpMoveFor(P, ownPool('intermediate'), 1) === 'Broad Jumps')
  check('3o. the jump ladder holds only jumps with a landing: never Skater Bounds (catalogued as timed cardio)', jumpMoveFor(P, new Set(['Skater Bounds']), 0) === null && [0, 1, 2, 3].every(b => jumpMoveFor(P, new Set([...fullPool, 'Skater Bounds']), b) !== 'Skater Bounds'))
}

console.log('\n[4] The hard-day budget eases a format as a format')
{
  const legs = (day: string, main: string): WorkoutDay => ({ day, focus: 'Legs', exercises: [{ name: main, sets: 4, reps: '5-8', rest: '120s', tier: 'tier_1_primary' }] } as never)
  const fmt = f('hiit', ctx())
  const withFmt: WorkoutDay = { day: 'Tuesday', focus: 'Press', exercises: [{ name: 'Barbell Bench Press', sets: 4, reps: '5-8', rest: '120s', tier: 'tier_1_primary' }], recommendedCardio: { activity: 'x', duration: fmt.minutes, targetRpe: 8, timing: 'post_session', reason: '', format: fmt } } as never
  const out = withinHardDayBudget([legs('Monday', 'Barbell Squats'), withFmt], [])
  const rc = out[1].recommendedCardio!
  check('4a. next to heavy legs, the HIIT block is eased to the same stations at an easy pace, RPE 5, never "Steady cardio"',
    !!rc.format?.eased && rc.targetRpe === 5 && rc.format.stations.join() === fmt.stations.join() && !/Easy Cycling|Steady cardio/.test(rc.activity) && rc.activity.includes(fmt.stations[0]) && rc.duration <= fmt.minutes, rc)
  const kept = withinHardDayBudget([legs('Monday', 'Barbell Squats'), { ...withFmt, day: 'Wednesday' }], [])
  check('4b. ...a day clear of it keeps the format hard (the case binds)', kept[1].recommendedCardio?.targetRpe === 8 && !kept[1].recommendedCardio?.format?.eased)
  const cls = classFormat(P, fullPool, ctx())!
  const classDay: WorkoutDay = { day: 'Tuesday', focus: 'Class-style session', exercises: [], plannedActivity: { activity: 'Class-style session', duration: cls.minutes, targetRpe: 7, format: cls } } as never
  const cOut = withinHardDayBudget([legs('Monday', 'Barbell Squats'), classDay], [])[1].plannedActivity!
  check('4c. a class day next to heavy legs keeps its stations at an easy pace, with timer rounds, inside its minutes', !!cOut.format?.eased && cOut.targetRpe === 5 && !!cOut.rounds && cOut.duration <= cls.minutes && cOut.activity === 'Class-style session', cOut)
  const plain = withinHardDayBudget([legs('Monday', 'Barbell Squats'), { ...withFmt, recommendedCardio: { ...withFmt.recommendedCardio!, format: undefined } }], [])
  check('4d. conditioning with no format is eased as before', /Easy Cycling/.test(plain[1].recommendedCardio!.activity))
}

console.log('\n[5] Generated plans')
{
  const LEVELS = ['intermediate', 'beginner', 'advanced', 'novice'] as const
  const KIT = ['full_gym', 'home_gym', 'bodyweight'] as const
  const PICKS = [['circuits'], ['hiit'], ['classes'], ['jumps'], ['circuits', 'hiit', 'classes', 'jumps']]
  const DAYS = [3, 4, 5, 6]
  const SPORT = [[], [{ name: 'Rugby', days: ['Sunday'], intensity: 0.85, movement_demands: [] }], [{ name: 'Rugby', days: ['Wednesday', 'Sunday'], intensity: 0.85, movement_demands: [] }]]
  let heavyFormats = 0, heavyHard = 0, cardioDayPlans = 0
  const LEN = ['45-60', '30-45', '20-30', '60-90']
  let i = 0
  const bad: Record<string, string[]> = {}
  const note = (k: string, v: string) => { (bad[k] ??= []).length < 4 && bad[k].push(v) }
  const seen = new Set<string>()
  let jumpBlocks = 0, formats = 0, classDays = 0, easedFormats = 0, hardFormats = 0
  for (const goal of ['fat_loss', 'hypertrophy', 'conditioning', 'functional']) for (const picks of PICKS) for (const n of DAYS) {
    const k = i++
    // P3d item J: sport (none, one hard day, two) and cardio days vary too, so the two-hard-sport-days branch is reached.
    const p = person({ fitness_goal: goal as never, enjoyed_training: picks, training_experience: LEVELS[k % 4], equipment_access: KIT[Math.floor(k / 4) % 3] as never, session_duration_preference: LEN[Math.floor(k / 3) % 4] as never, training_days: W.map(day => ({ day, available: W.slice(0, n).includes(day) })),
      concurrent_activities: SPORT[Math.floor(k / 2) % 3] as never, cardio_days_per_week: (Math.floor(k / 5) % 3) as never })
    const sportHeavy = (p.concurrent_activities as unknown as { days: string[] }[]).reduce((t, a) => t + a.days.length, 0) >= 2
    seen.add(`${p.training_experience}|${p.equipment_access}|${p.session_duration_preference}`)
    const meso = quiet(() => { setRandomSource(seededRngFromKey(`wt|${k}`)); try { return generateMesocycle(p) } finally { resetRandomSource() } })
    const plain = quiet(() => { setRandomSource(seededRngFromKey(`wt|${k}`)); try { return generateMesocycle({ ...p, enjoyed_training: [] }) } finally { resetRandomSource() } })
    // His pool as it stands in each block: a beginner reaches the harder version in a later one (first-block.ts).
    const pools = [0, 1, 2, 3].map(block => new Set(quiet(() => getConstrainedPool(p, [], { skipStyle: true, block })).map(e => e.name)))
    const cap = getSessionMaximumSeconds(p.session_duration_preference as never)
    const tag = `${goal}|${picks.join('+')}|${n}d|${p.training_experience}|${p.equipment_access}|${p.session_duration_preference}`
    const blockTypes = new Map<number, Set<string>>()
    if ((p.cardio_days_per_week ?? 0) > 0) cardioDayPlans++
    for (const wk of meso) {
      const fmts = wk.days.flatMap(d => [d.recommendedCardio?.format, d.plannedActivity?.format]).filter(Boolean) as TrainingFormat[]
      formats += fmts.length
      if (sportHeavy) { heavyFormats += fmts.length; heavyHard += fmts.filter(x => !x.eased).length; for (const x of fmts.filter(x => !x.eased)) note("hard format with two hard sport days", `${tag} w${wk.week_number} ${x.kind} deload=${!!wk.is_deload} cal=${!!wk.isCalibrationWeek}`) }
      const pool = pools[Math.min(3, (wk.block_number ?? 1) - 1)]
      for (const x of fmts) {
        if (x.eased) easedFormats++; else hardFormats++
        if (!x.stations.every(s => pool.has(s))) note('station outside his pool', `${tag} w${wk.week_number}: ${x.stations}`)
        if (wk.is_deload && !x.eased && (wk.days.find(d => d.recommendedCardio?.format === x || d.plannedActivity?.format === x)!.recommendedCardio?.targetRpe ?? 6) > 6) note('deload format above RPE 6', tag)
        if (x.kind === 'tabata' && (p.training_experience === 'beginner' || p.training_experience === 'novice')) note('tabata for a beginner or novice', tag)
      }
      // The week is inside its hard-day budget: running the budget again changes nothing.
      const again = withinHardDayBudget(wk.days, p.concurrent_activities, !!wk.is_deload)
      if (again.some((d, j) => d !== wk.days[j])) note('week not inside the hard-day budget', `${tag} w${wk.week_number}`)
      const jumpDays = wk.days.filter(d => d.exercises.some(e => e.jump_block))
      jumpBlocks += jumpDays.length
      if (jumpDays.length > 2) note('more than two jump days', `${tag} w${wk.week_number}`)
      if (jumpDays.some(d => !isHeavyLegDay(d, false))) note('jumps on a day that is not heavy legs', `${tag} w${wk.week_number}`)
      if (jumpDays.some(a => jumpDays.some(b => a !== b && [1, 6].includes(Math.abs(dayIndex(a.day) - dayIndex(b.day)))))) note('jump days back to back', `${tag} w${wk.week_number}`)
      if (jumpDays.length && jumpsHeldBack(p, { blockIndex: (wk.block_number ?? 1) - 1, isCalibrationWeek: wk.isCalibrationWeek })) note('jumps for someone held back', `${tag} w${wk.week_number}`)
      if (jumpDays.some(d => d.exercises.some(e => e.jump_block && !/^(Box Jumps|Broad Jumps)$/.test(e.name)))) note('a jump block that is not a jump', tag)
      if (jumpDays.some(d => { const at = d.exercises.findIndex(e => e.jump_block); return d.exercises.slice(0, at).some(e => e.tier !== 'tier_0_primer') })) note('a jump block after a lift', tag)
      // The time he asked for: no lifting day longer than his cap unless it already was without his picks.
      const before = plain.find(x => x.week_number === wk.week_number)
      for (const d of wk.days) {
        if (!d.exercises.length) continue
        const t = estimateDaySeconds(d)
        const was = before?.days.find(x => x.day === d.day && x.exercises.length > 0)
        if (t > cap && (!was || t > estimateDaySeconds(was) + 60)) note('a day past the time asked for', `${tag} w${wk.week_number} ${d.day} ${Math.round(t / 60)}m cap ${cap / 60}`)
      }
      const cls = wk.days.find(d => d.plannedActivity?.format?.kind === 'class')
      if (cls) { classDays++; if (wk.days.filter(d => d.exercises.length > 0).length < CLASS_DAY_LIFT_FLOOR) note('a class day with fewer than three lifting days', tag) }
      if (!wk.is_deload) for (const x of fmts) blockTypes.set(wk.block_number ?? 0, new Set([...(blockTypes.get(wk.block_number ?? 0) ?? []), x.type]))
    }
    // The pick is in every block (a format rotates week by week when the week has fewer conditioning slots than picks).
    for (const [b, types] of blockTypes) {
      for (const t of picks.filter(x => x === 'circuits' || x === 'hiit')) if (!types.has(t as never)) note(`${t} picked, none in the block`, `${tag} block ${b}`)
      if (picks.includes('classes') && !types.has('classes')) note('classes picked, none in the block', `${tag} block ${b}`)
    }
    if (picks.some(x => x !== 'jumps') && blockTypes.size < 3) note('circuits picked, none in the block', `${tag}: only ${blockTypes.size} blocks with a format`)
  }
  console.log(`    (grid: ${i} plans; ${formats} format sessions, ${hardFormats} hard and ${easedFormats} eased; ${jumpBlocks} jump blocks; ${classDays} class weeks)`)
  check('5a. every station in every generated format is in his own pool', !bad['station outside his pool'], bad['station outside his pool'])
  check('5b. no jump block for anyone the hard list holds back (testing week, first block, 20-30 minutes...)', !bad['jumps for someone held back'], bad['jumps for someone held back'])
  check('5c. jump blocks: two days a week at most, only on heavy-leg days, never back to back, before the first lift, only jumps',
    !bad['more than two jump days'] && !bad['jumps on a day that is not heavy legs'] && !bad['jump days back to back'] && !bad['a jump block after a lift'] && !bad['a jump block that is not a jump'], bad)
  check('5d. every week stays inside its hard-day budget with his formats in it', !bad['week not inside the hard-day budget'], bad['week not inside the hard-day budget'])
  check('5e. the time he asked for: no lifting day runs past his cap because of his picks', !bad['a day past the time asked for'], bad['a day past the time asked for'])
  check('5f. circuits and HIIT, when picked, are in every block (rotated week by week when slots are fewer than picks)', !bad['circuits picked, none in the block'] && !bad['hiit picked, none in the block'], [bad['circuits picked, none in the block'], bad['hiit picked, none in the block']])
  check('5g. classes, when picked, are in every block (a day of its own or a class-style circuit)', !bad['classes picked, none in the block'], bad['classes picked, none in the block'])
  check('5h. the deload keeps formats at RPE 6 or less; no Tabata below intermediate', !bad['deload format above RPE 6'] && !bad['tabata for a beginner or novice'], bad)
  check('5i. a class day leaves at least three lifting days', !bad['a class day with fewer than three lifting days'], bad['a class day with fewer than three lifting days'])
  check('5r. two hard sport days a week: every format he enjoys comes at an easy pace, on generated plans (the grid reaches it, and cardio days vary)',
    heavyFormats > 10 && heavyHard === 0 && cardioDayPlans > 20, { heavyFormats, heavyHard, cardioDayPlans, where: bad['hard format with two hard sport days'] })
  check('5j. the grid reaches what it holds: jump blocks, class days, hard and eased formats, every level, kit and length', jumpBlocks > 20 && classDays > 10 && hardFormats > 50 && easedFormats > 10 && seen.size >= 12, { jumpBlocks, classDays, hardFormats, easedFormats, seen: seen.size })
}
{
  // No picks: the plan is the plan it was (byte for byte on a seed).
  const p = person({ enjoyed_training: [] })
  const a = quiet(() => { setRandomSource(seededRngFromKey('same')); try { return generateMesocycle(p) } finally { resetRandomSource() } })
  const b = quiet(() => { setRandomSource(seededRngFromKey('same')); try { return generateMesocycle({ ...p, enjoyed_training: undefined }) } finally { resetRandomSource() } })
  check('5k. no picks changes nothing: the same plan with an empty list and with none', JSON.stringify(a) === JSON.stringify(b) && !JSON.stringify(a).includes('"format"') && !JSON.stringify(a).includes('jump_block'))
}
{
  // A day too full for a block keeps its shape (no filler, already at its cap).
  const tight: WorkoutDay = { day: 'Monday', focus: 'Legs', exercises: [{ name: 'Barbell Squats', sets: 12, reps: '5', rest: '180s', tier: 'tier_1_primary' }, { name: 'Romanian Deadlift', sets: 8, reps: '8', rest: '120s', tier: 'tier_2_secondary' }] } as never
  check('5l. a jump block never makes a full day longer: no room, no block', withJumpBlock(tight, 'Box Jumps', 30, estimateDaySeconds(tight) - 60) === tight)
  const roomy: WorkoutDay = { ...tight, exercises: tight.exercises.slice(0, 1), mobilityFiller: { activity: 'Mobility', duration: 12, targetRpe: 2, timing: 'post_session', reason: '' } } as never
  const r = withJumpBlock(roomy, 'Box Jumps', 30, 0)
  check('5m. ...the optional filler pays for it first, and the block goes in after the warm-up drills', r !== roomy && (r.mobilityFiller?.duration ?? 0) < 12 && r.exercises[0].jump_block === true && estimateDaySeconds(r) <= estimateDaySeconds(roomy) + 60, { filler: r.mobilityFiller?.duration })
}
{
  const p = person({ enjoyed_training: ['hiit'], health_conditions: ['pregnancy'], training_base_weeks: 4 })
  const out = withWorkoutTypes([{ day: 'Monday', focus: 'Lift', exercises: [{ name: 'Goblet Squats', sets: 3, reps: '10', rest: '60s', tier: 'tier_1_primary' }], recommendedCardio: { activity: 'Bike', duration: 12, targetRpe: 7, timing: 'post_session', reason: '' } } as never], p, { ...ctx(), pool: new Set(quiet(() => getConstrainedPool(p, [], { skipStyle: true })).map(e => e.name)) })
  const x = out[0].recommendedCardio!
  check('5n. pregnant: HIIT is an EMOM at RPE 7 with no jumping or impact station', x.format?.kind === 'emom' && x.targetRpe === 7 && !x.format.stations.some(s => /Burpee|Jump|Jacks|High Knees|Slam/.test(s)), x)
}

{
  // The first block keeps its jumps (the testing week holds none, and the block's same-exercises pass must not strip them).
  const p = person({ enjoyed_training: ['jumps'] })
  const meso = quiet(() => { setRandomSource(seededRngFromKey('wt-first-block')); try { return generateMesocycle(p) } finally { resetRandomSource() } })
  const first = meso.filter(w => w.block_number === 1 && !w.isCalibrationWeek && !w.is_deload)
  check('5o. an allowed intermediate gets jump blocks in the first block after the testing week', first.length >= 2 && first.every(w => w.days.some(d => d.exercises.some(e => e.jump_block))), first.map(w => w.days.filter(d => d.exercises.some(e => e.jump_block)).length))
  // Low recovery: one jump day a week even with two leg days apart.
  const leg = (day: string, main: string): WorkoutDay => ({ day, focus: 'Legs', exercises: [{ name: main, sets: 3, reps: '5', rest: '120s', tier: 'tier_1_primary' }], mobilityFiller: { activity: 'Mobility', duration: 15, targetRpe: 2, timing: 'post_session', reason: '' } } as never)
  const week = [leg('Monday', 'Barbell Squats'), leg('Thursday', 'Deadlifts')]
  const jumpsOn = (rec: 'low' | 'moderate') => withWorkoutTypes(week, person({ enjoyed_training: ['jumps'], recovery_capacity: rec }), { ...ctx(), pool: fullPool }).filter(d => d.exercises.some(e => e.jump_block)).length
  check('5p. low recovery takes one jump day a week; moderate takes two (two leg days apart)', jumpsOn('low') === 1 && jumpsOn('moderate') === 2, { low: jumpsOn('low'), moderate: jumpsOn('moderate') })
}


{
  // 5q. THE HARD LIST ON GENERATED PLANS, from literal cases (never the gate as its own oracle). Each person picks all
  // four types; the plan must hold no jump block, and no format may hold a station a coach would bar for that person.
  const dueIn = (weeksPregnant: number) => { const d = new Date(Date.UTC(2026, 11, 16)); d.setUTCDate(d.getUTCDate() + (40 - weeksPregnant) * 7); return d.toISOString().slice(0, 10) }
  const IMPACT = ['Jump Rope', 'Jumping Jacks', 'Burpees', 'High Knees', 'Box Jumps', 'Broad Jumps', 'Skater Bounds', 'Medicine Ball Slams']
  const SWINGS = ['Kettlebell Swings', 'Kettlebell Swing (Heavy)']
  const PREGNANT_NO = [...IMPACT, ...SWINGS, 'Plank', 'Side Plank', 'Plank Shoulder Taps', 'Mountain Climbers', 'Push-Ups', 'Decline Push-Ups', 'Walking Lunges', 'Reverse Lunge (Bodyweight)', 'Dumbbell Reverse Lunge', 'Dead Bug']
  const tick: { name: string; x: Partial<UserProfile>; never: string[]; maxRpe?: number; noTabata?: boolean }[] = [
    { name: 'pregnant at 20 weeks', x: { gender: 'female' as never, health_conditions: ['pregnancy'], due_date: dueIn(20) } as never, never: PREGNANT_NO, maxRpe: 7, noTabata: true },
    { name: 'pregnant, no due date', x: { gender: 'female' as never, health_conditions: ['pregnancy'] }, never: PREGNANT_NO, maxRpe: 7, noTabata: true },
    { name: 'a health condition (high blood pressure)', x: { health_conditions: ['high_blood_pressure'] }, never: IMPACT, maxRpe: 7, noTabata: true },
  ]
  // EACH HEALTH CASE TWICE: before a base every format is eased (RPE 5), so the effort cap and the Tabata line bind on nothing;
  // with four logged weeks the real formats are back and the caps are what holds them (`real` counts those).
  const cases: (typeof tick[number] & { based?: boolean })[] = [...tick, ...tick.map(c => ({ ...c, name: `${c.name}, four weeks logged`, x: { ...c.x, training_base_weeks: 4 } as never, based: true })),
    { name: 'age 66', x: { age: 66 }, never: IMPACT },
    { name: 'hips on the injuries list', x: { injuries: ['hips'] }, never: IMPACT },
    { name: 'a beginner in block 1', x: { training_experience: 'beginner' }, never: [...IMPACT, ...SWINGS], maxRpe: 7, noTabata: true },
    { name: '"Other" on the injuries list', x: { injuries: ['Other: sore calf'] }, never: [...IMPACT, ...SWINGS] },
  ]
  const problems: string[] = []
  let formatsSeen = 0
  const real = new Map<string, number>()
  const rawHadBarred: string[] = []
  for (const c of cases) {
    const p = person({ fitness_goal: 'conditioning' as never, ...c.x })
    const meso = quiet(() => { setRandomSource(seededRngFromKey(`lit|${c.name}`)); try { return generateMesocycle(p) } finally { resetRandomSource() } })
    const raw = new Set(quiet(() => getConstrainedPool(p, [], { skipStyle: true })).map(e => e.name))
    // (A health condition loses its jumps in the pool itself, health-training.ts, so only the other six bind here.)
    if (c.never.some(n => raw.has(n))) rawHadBarred.push(c.name)
    for (const wk of meso) for (const d of wk.days) {
      if (d.exercises.some(e => e.jump_block)) problems.push(`${c.name}: jump block w${wk.week_number} ${d.day}`)
      for (const a of [d.recommendedCardio, d.plannedActivity]) {
        if (!a?.format) continue
        formatsSeen++
        if (c.based && !a.format.eased) real.set(c.name, (real.get(c.name) ?? 0) + 1)
        const bad = a.format.stations.filter(s => c.never.includes(s))
        if (bad.length) problems.push(`${c.name}: ${bad} w${wk.week_number}`)
        if (c.maxRpe != null && (a.targetRpe ?? 0) > c.maxRpe) problems.push(`${c.name}: RPE ${a.targetRpe} w${wk.week_number}`)
        if (c.noTabata && a.format.kind === 'tabata') problems.push(`${c.name}: tabata w${wk.week_number}`)
      }
    }
  }
  check('5q. literal cases (pregnant at 20 weeks and with no due date, 66, hips, a beginner in block 1, "Other", a health condition): no jump block, no barred station, effort capped, no Tabata',
    problems.length === 0 && formatsSeen > 60 && rawHadBarred.length === cases.length - 2 && !rawHadBarred.some(n => n.startsWith('a health condition')), { problems: problems.slice(0, 6), formatsSeen, rawHadBarred })
  check('5q2. ...and the three health cases with four logged weeks do hold real, un-eased formats, so the caps above bind', tick.every(c => (real.get(`${c.name}, four weeks logged`) ?? 0) > 10), [...real])
}

console.log('\n[6] The wiring')
{
  const src = readFileSync('src/lib/exercise-plan.ts', 'utf8')
  const a = src.indexOf('withWorkoutTypes(days, profile'), c = src.indexOf('withCardioDays(days, profile'), b = src.indexOf('withinHardDayBudget(days, profile.concurrent_activities, isDeload)')
  check('6a. generation runs the pass after the cardio days and before the hard-day budget', a > 0 && c > 0 && b > 0 && c < a && a < b)
  check('6b. the same-exercises-all-block pass leaves jump blocks alone', /e\.jump_block \|\| everywhere\(e\.name\)/.test(src))
}


console.log('\n[7] The lead\'s review fixes')
// (With a base logged, so interval moves are in the raw pool and only the station gate can take them out.)
const PREG = person({ gender: 'female' as never, health_conditions: ['pregnancy'], training_base_weeks: 4 })
{
  // 1. The station gate, literal names (pregnant, no due date: the late list from the start).
  const raw = new Set(quiet(() => getConstrainedPool(PREG, [], { skipStyle: true })).map(e => e.name))
  // (Kettlebell Swings left the raw pool itself on 26 Dec 2026, pregnancy-rules.ts PREGNANCY_UNSUPPORTED.)
  const NAMES = ['Plank', 'Mountain Climbers', 'Walking Lunges', 'Push-Ups']
  check('7a. pregnant, no due date: Plank, Mountain Climbers, Walking Lunges and Push-Ups are in her raw pool and out of the station pool',
    NAMES.every(n => raw.has(n)) && NAMES.every(n => !gatedPool(raw, PREG).has(n)) && NAMES.every(n => stationBarred(n, PREG) === 'pregnant') && gatedPool(raw, PREG).has('Goblet Squats'),
    NAMES.map(n => [n, raw.has(n), stationBarred(n, PREG)]))
  check('7b. 66 at any level, and a beginner at 61: skipping, jumping jacks and burpees are out (age); a 34-year-old and a 61-year-old intermediate keep them; swings stay at 66', ['Jump Rope', 'Jumping Jacks', 'Burpees'].every(n => stationBarred(n, person({ age: 66, training_experience: 'advanced' })) === 'age' && stationBarred(n, person({ age: 61, training_experience: 'beginner' })) === 'age' && stationBarred(n, person()) === null && stationBarred(n, person({ age: 61 })) === null) && stationBarred('Kettlebell Swings', person({ age: 66 })) === null)
  check('7c. "Other" on the injuries list or an injuries list not read: nothing ballistic or impact (swings, jump rope); a goblet squat stays',
    ['Kettlebell Swings', 'Jump Rope'].every(n => stationBarred(n, person({ injuries: ['Other: sore calf'] })) === 'joint' && stationBarred(n, person({ injuries: null as never })) === 'not_known')
    && stationBarred('Goblet Squats', person({ injuries: ['Other: sore calf'] })) === null && stationBarred('Kettlebell Swings', person()) === null)
}
const circuit = (stations: string[], was: TrainingFormat['was'] = { activity: 'Rowing Machine', duration: 12, targetRpe: 7, reason: 'Goal conditioning.' }): TrainingFormat =>
  ({ type: 'circuits', kind: 'circuit', stations, rounds: stations.length * 2, workSeconds: 30, restSeconds: 30, minutes: stations.length * 2 + 1, was } as never)
const legDay = (day: string, extra: Partial<WorkoutDay> = {}): WorkoutDay => ({ day, focus: 'Legs', exercises: [
  { name: 'Box Jumps', sets: 4, reps: '5', rest: '45s', tier: 'tier_0_primer', jump_block: true },
  { name: 'Barbell Squats', sets: 4, reps: '5-8', rest: '120s', tier: 'tier_1_primary' },
  { name: 'Romanian Deadlift', sets: 3, reps: '8-10', rest: '90s', tier: 'tier_2_secondary' },
], ...extra } as never)
{
  // 2. The settle every edit road ends with.
  const f = circuit(['Goblet Squats', 'Push-Ups', 'Seated Cable Row', 'Plank'])
  const day = legDay('Monday', { recommendedCardio: { activity: 'Circuit', duration: f.minutes, targetRpe: 7, timing: 'post_session', reason: '', format: f } } as never)
  const [out] = settleFormatsAndJumps([day], PREG, { blockIndex: 1 })
  check('7d. pregnant: the jump block goes; Push-Ups becomes Incline Push-Ups and Plank becomes Bird Dog (easier rung first, Dead Bug lies flat); the lifts stay',
    !out.exercises.some(e => e.jump_block) && out.exercises.map(e => e.name).join() === 'Barbell Squats,Romanian Deadlift' && out.recommendedCardio?.format?.stations.join() === 'Goblet Squats,Incline Push-Ups,Seated Cable Row,Bird Dog', out.recommendedCardio?.format?.stations)
  // Both swings are the whole hinge ladder, and Burpees is on none: one station is left.
  const thin = legDay('Monday', { exercises: [legDay('x').exercises[1]], recommendedCardio: { activity: 'Circuit', duration: 9, targetRpe: 7, timing: 'post_session', reason: '', format: circuit(['Kettlebell Swings', 'Kettlebell Swing (Heavy)', 'Burpees', 'Goblet Squats']) } } as never)
  const [rev] = settleFormatsAndJumps([thin], PREG, { blockIndex: 1 })
  const [gone] = settleFormatsAndJumps([{ ...thin, recommendedCardio: { ...thin.recommendedCardio!, format: { ...thin.recommendedCardio!.format!, was: null } } }], PREG, { blockIndex: 1 })
  check('7e. a format left with fewer than two stations goes back to the conditioning it replaced; a session of its own goes',
    rev.recommendedCardio?.activity === 'Rowing Machine' && !rev.recommendedCardio?.format && rev.recommendedCardio?.duration === 12 && !gone.recommendedCardio, [rev.recommendedCardio, gone.recommendedCardio])
  const cls = classFormat(P, fullPool, ctx())!
  const classDay = { day: 'Wednesday', focus: 'Class-style session', exercises: [], plannedActivity: { activity: 'Class-style session', duration: cls.minutes, targetRpe: 7, format: { ...cls, stations: ['Kettlebell Swings', 'Kettlebell Swing (Heavy)', 'Burpees', 'Goblet Squats'] } } } as never as WorkoutDay
  const [cr] = settleFormatsAndJumps([classDay], PREG, { blockIndex: 1 })
  check('7f. a class day its rules now rule out becomes easy cardio, said', !cr.plannedActivity?.format && (cr.plannedActivity?.targetRpe ?? 9) <= 4 && cr.plannedActivity?.reason === WORKOUT_TYPE_WORDS.classReverted(cls.minutes), cr.plannedActivity)
  const days = [day, legDay('Thursday')]
  const kept = settleFormatsAndJumps(days, PREG, { blockIndex: 1 }, n => n !== 'Monday')
  check('7g. a day the road may not change (trained, in progress) is left exactly as it is; nothing to settle returns the same array',
    kept[0] === day && !kept[1].exercises.some(e => e.jump_block) && settleFormatsAndJumps(days, person(), { blockIndex: 1, pool: fullPool }) === days)
  // Push-Ups sits between Knee (easier) and Decline (harder), both in his pool: the easier one must win.
  const banned = settleFormatsAndJumps([day], person(), { blockIndex: 1, pool: new Set([...fullPool].filter(n => n !== 'Seated Cable Row' && n !== 'Push-Ups')) })[0]
  check('7h. a station his pool no longer holds (a never-again ban, a kit change) is replaced from its own ladder, the easier rung when both neighbours are open',
    fullPool.has('Knee Push-Ups') && fullPool.has('Decline Push-Ups') && banned.recommendedCardio!.format!.stations.join() === 'Goblet Squats,Knee Push-Ups,Dumbbell Rows,Plank' && banned.exercises.some(e => e.jump_block), banned.recommendedCardio!.format!.stations)
  // Reasons that are not a station ban: a level, the testing week, a 20-30 minute session (box jumps pass the station gate).
  const jumpsLeft = (pp: UserProfile, c: { blockIndex: number; isCalibrationWeek?: boolean }) => settleFormatsAndJumps([legDay('Monday')], pp, c)[0].exercises.some(e => e.jump_block)
  check('7g2. the settle also takes a jump block off for a novice, in the testing week and on a 20-30 minute session; an allowed intermediate keeps it',
    stationBarred('Box Jumps', person({ training_experience: 'novice' })) === null && !jumpsLeft(person({ training_experience: 'novice' }), { blockIndex: 1 }) && !jumpsLeft(person(), { blockIndex: 0, isCalibrationWeek: true })
    && !jumpsLeft(person({ session_duration_preference: '20-30' }), { blockIndex: 1 }) && jumpsLeft(person(), { blockIndex: 1 }))
  // The roads themselves.
  const week: MesocycleWeek = { week_number: 5, block_number: 2, days } as never
  const sw = quiet(() => settleWeek(week, 'Thursday', PREG)).week
  check('7i. the shared tail (settleWeek): the edited day loses its jump block under her rules; a day it was not asked to change keeps its own',
    !sw.days.find(d => d.day === 'Thursday')!.exercises.some(e => e.jump_block) && sw.days.find(d => d.day === 'Monday')!.exercises.some(e => e.jump_block))
  const wt = quiet(() => settleWeekTypes(week, person(), ['Seated Cable Row']))
  check('7j. settleWeekTypes reads the never-again bans into the pool', !wt.days[0].recommendedCardio!.format!.stations.includes('Seated Cable Row'))
}
await (async () => {
  const p = person()
  const f = circuit(['Goblet Squats', 'Push-Ups', 'Kettlebell Swings', 'Plank'])
  const weeks: MesocycleWeek[] = [1, 2].map(n => ({ week_number: n, block_number: 1, days: [legDay('Monday', { recommendedCardio: { activity: 'Circuit', duration: f.minutes, targetRpe: 7, timing: 'post_session', reason: '', format: f } } as never)] })) as never
  const out = await quiet(() => banExerciseFromMesocycle({ mesocycle: weeks, profile: p, bannedName: 'Kettlebell Swings', exclusions: ['Kettlebell Swings'], isProtected: (w: number) => w === 1, planCreatedAt: null }))
  const st = (w: number) => out.find(x => x.week_number === w)!.days[0].recommendedCardio?.format?.stations ?? []
  // P3d item C: the swing's own heavier version is the same movement, so it is NOT a replacement (the hinge ladder holds
  // nothing else): the station goes and the circuit keeps its other three.
  check('7k. a never-again ban reaches his stations in every untrained week, its heavier version too (a trained week is left as it was)', !st(2).some(n => /Kettlebell Swing/.test(n)) && st(2).length === 3 && st(1).includes('Kettlebell Swings'), [st(1), st(2)])
})()
{
  // 3. Today's card.
  const stored = legDay('Monday')
  const at66 = withTypesStoodDown(stored, person({ age: 66 }), { blockIndex: 1 })!
  check("7l. today's card: a jump block his rules now hold back stands down (66 since the plan was made); no profile in hand stands it down; a clean profile draws the day as stored",
    !at66.exercises.some(e => e.jump_block) && !withTypesStoodDown(stored, null, { blockIndex: 1 })!.exercises.some(e => e.jump_block) && withTypesStoodDown(stored, person(), { blockIndex: 1 }) === stored)
  const src = readFileSync('src/components/exercise/TodayPanel.tsx', 'utf8') + readFileSync('src/components/ChatAssistant.tsx', 'utf8')
  check('7m. ...Exercise and the coach read today through it (source only: a driver proves it is reached)', (src.match(/withTypesStoodDown\(/g) ?? []).length >= 2)
}
{
  // 4. Lighter and shorter days.
  const emom: TrainingFormat = { type: 'hiit', kind: 'emom', stations: ['Goblet Squats', 'Push-Ups'], rounds: 14, workSeconds: 60, restSeconds: 0, minutes: 14, reps: 10 } as never
  const day = legDay('Monday', { recommendedCardio: { activity: 'EMOM', duration: 14, targetRpe: 8, timing: 'post_session', reason: 'x', format: emom } } as never)
  const l = lighterTypesDay(day)
  check('7n. a lighter day: no jump block; his EMOM kept at about 60% (14 to 8 or 9 minutes) and RPE 7 at most, marked lightened',
    !l.exercises.some(e => e.jump_block) && l.recommendedCardio!.format!.lightened === true && l.recommendedCardio!.duration >= 8 && l.recommendedCardio!.duration <= 9 && l.recommendedCardio!.targetRpe <= LIGHTER_FORMAT_RPE && l.recommendedCardio!.format!.stations.join() === 'Goblet Squats,Push-Ups', l.recommendedCardio)
  const week: MesocycleWeek = { week_number: 3, block_number: 1, days: [day, legDay('Thursday')] } as never
  const lt = quiet(() => planLighterToday({ mesocycle: [week], profile: person(), weekNumber: 3, dayName: 'Monday', sayDay: 'today' }))
  const ltDay = lt.ok ? lt.mesocycle[0].days.find(d => d.day === 'Monday') : null
  const rd = readinessLighterDay(day)
  const ew = easierWeek([week], 3, () => true)
  const de = dropExtras([week], 3, () => true, () => false, () => false)
  const sh = quiet(() => shortenDayTo(week, 'Monday', person(), 30))
  const noJump = (d: WorkoutDay | null | undefined) => !!d && !d.exercises.some(e => e.jump_block)
  check('7o. every lighter or shorter road drops the jump block: lighter today, the readiness check-in, an easier week, keep-the-main-lifts, shorten',
    noJump(ltDay) && noJump(rd) && !!ew && ew.weeks[0].days.every(noJump) && !!de && de.weeks[0].days.every(noJump) && noJump(sh.week.days.find(d => d.day === 'Monday')),
    { lt: lt.ok, ltDay: ltDay?.exercises.map(e => e.name), ew: !!ew, de: !!de, sh: sh.changed })
}
{
  // 5. Two or more hard sport days: his sport is the hard conditioning.
  const legs = (day: string): WorkoutDay => ({ day, focus: 'Legs', exercises: [{ name: 'Barbell Squats', sets: 4, reps: '5', rest: '120s', tier: 'tier_1_primary' }], recommendedCardio: { activity: 'Rowing Machine', duration: 12, targetRpe: 7, timing: 'post_session', reason: '' } } as never)
  const upper = (day: string): WorkoutDay => ({ day, focus: 'Push', exercises: [{ name: 'Barbell Bench Press', sets: 4, reps: '5', rest: '120s', tier: 'tier_1_primary' }], recommendedCardio: { activity: 'Rowing Machine', duration: 12, targetRpe: 7, timing: 'post_session', reason: '' } } as never)
  const days = [legs('Monday'), upper('Tuesday'), legs('Thursday'), upper('Friday')]
  const sport = (dd: string[]) => [{ name: 'Rugby', days: dd, intensity: 0.85, movement_demands: [] }] as never
  const run = (acts: never) => withWorkoutTypes(days, person({ enjoyed_training: ['hiit'], concurrent_activities: acts }), { ...ctx(), pool: fullPool, activities: acts })
  const fmts = (out: WorkoutDay[]) => out.flatMap(d => d.recommendedCardio?.format ? [d.recommendedCardio] : [])
  const heavy = fmts(run(sport(['Wednesday', 'Saturday'])))
  const one = withinHardDayBudget(run(sport(['Saturday'])), sport(['Saturday']))
  check('7p. two hard sport days: every HIIT block he enjoys comes at an easy pace (RPE 5), none hard; one hard sport day keeps at least one hard HIIT',
    heavy.length > 0 && heavy.every(c => c.format!.eased && c.targetRpe <= 5) && one.some(d => d.recommendedCardio?.format?.type === 'hiit' && !d.recommendedCardio.format.eased), { heavy: heavy.map(c => c.targetRpe), one: one.map(d => d.recommendedCardio?.targetRpe) })
}
{
  // 6. The jump-day cap reads recovery as the plan does (a hard sport takes a notch).
  const leg = (day: string, main: string): WorkoutDay => ({ day, focus: 'Legs', exercises: [{ name: main, sets: 3, reps: '5', rest: '120s', tier: 'tier_1_primary' }], mobilityFiller: { activity: 'Mobility', duration: 15, targetRpe: 2, timing: 'post_session', reason: '' } } as never)
  const acts = [{ name: 'Rugby', days: ['Saturday', 'Sunday'], intensity: 0.85, movement_demands: [] }] as never
  const n = withWorkoutTypes([leg('Monday', 'Barbell Squats'), leg('Thursday', 'Deadlifts')], person({ enjoyed_training: ['jumps'], recovery_capacity: 'moderate', concurrent_activities: acts }), { ...ctx(), pool: fullPool }).filter(d => d.exercises.some(e => e.jump_block)).length
  check('7q. moderate recovery with a hard sport reads as low: one jump day a week, not two', n === 1, n)
}
await (async () => {
  // 7. The coach's card checked against his picks at the tap.
  const c = (live: unknown) => offerStillHolds('propose_enjoyed_training', { picks: ['hiit', 'jumps'], before: ['circuits'] }, { profileId: 'p1', today: '2026-12-16', planForDate: () => [], weekOf: () => 1, mesocycle: [], liveProfile: { enjoyed_training: live } })
  check('7r. the coach\'s card holds while his picks are as it read them (any order) and turns stale once Profile changed them', (await c(['circuits'])) === true && (await c(['circuits', 'classes'])) === false && (await c([])) === false)
})()
{
  // 9. A class day only when a class can be built from his pool.
  const fiveDays = W.map(day => ({ day, available: W.slice(0, 5).includes(day) }))
  const thinP = person({ enjoyed_training: ['classes'], equipment_access: 'bodyweight' as never, training_days: fiveDays, gender: 'female' as never, health_conditions: ['pregnancy'], injuries: ['knees', 'shoulders', 'wrists', 'lower_back'] })
  const fullP = person({ enjoyed_training: ['classes'], training_days: fiveDays })
  const thin = quiet(() => classSessionPossible(thinP)), full = quiet(() => classSessionPossible(fullP))
  check('7s. a pool too thin for a class-style session keeps all its lifting days; a full gym gives one up', !thin && full && liftingDaysFor(thinP, false, thin) === null && classDayOf(thinP, false, thin) === null && classDayOf(thinP, false, true) !== null && liftingDaysFor(fullP, false, full)!.size === 4, { thin, full })
}
{
  // 10. A level App filled in is not a known level.
  const filled = { ...person(), [LEVEL_NOT_READ]: true } as UserProfile
  const spread = { ...filled }
  check('7t. a level App filled in reads as not known: jumps held back, the lifter context has no level (a spread keeps the mark); the same profile unmarked is intermediate',
    jumpsHeldBack(filled, ctx()) === 'not_known' && lifterContextOf(spread as never).experience === null && lifterContextOf(person() as never).experience === 'intermediate' && jumpsHeldBack(person(), ctx()) === null)
  const app = readFileSync('src/App.tsx', 'utf8')
  check('7u. App marks a level or injuries list it did not read, and says when his picks did not save (source only)',
    /if \(!profileRow\.training_experience\)[^\n]*LEVEL_NOT_READ\] = true/.test(app) && /droppedColumns\.includes\('enjoyed_training'\)[\s\S]{0,160}setUnsavedProfileWarning\(WORKOUT_TYPE_WORDS\.picksNotSaved\)/.test(app))
}


await (async () => {
  // The ease-off road and the late-pregnancy pass (the lead's review item 2).
  const p = person()
  const lunges = circuit(['Goblet Squats', 'Push-Ups', 'Seated Cable Row', 'Walking Lunges'])
  const upper: WorkoutDay = { day: 'Tuesday', focus: 'Push', exercises: [{ name: 'Barbell Bench Press', sets: 4, reps: '5-8', rest: '120s', tier: 'tier_1_primary' }], recommendedCardio: { activity: 'Circuit', duration: lunges.minutes, targetRpe: 7, timing: 'post_session', reason: '', format: lunges } } as never
  const weeks: MesocycleWeek[] = [{ week_number: 1, block_number: 2, days: [legDay('Monday'), upper] }] as never
  const cal = { planCreatedAt: new Date(2026, 11, 14).toISOString(), today: '2026-12-16', moves: [] }
  const sub = await quiet(() => substituteForInjury({ mesocycle: weeks, profile: p, injuryCode: 'knees', targetDays: [{ weekNumber: 1, dayName: 'Monday' }, { weekNumber: 1, dayName: 'Tuesday' }], exclusions: [], context: untrainedPlanContext(cal as never) }))
  const mon = sub.mesocycle[0].days.find(d => d.day === 'Monday')!, tue = sub.mesocycle[0].days.find(d => d.day === 'Tuesday')!
  check('7v. a knee ease-off: the leg day\'s jump block goes (never swapped for another move); a day with no knee lift still loses its lunge station (its knee-free stations kept), and the day counts as changed',
    !mon.exercises.some(e => e.jump_block || JUMP_MOVES.includes(e.name)) && !mon.exercises.some(e => e.tier === 'tier_0_primer') && sub.touchedSlots.some(t => t.before === 'Box Jumps' && t.after === null) && !tue.recommendedCardio!.format!.stations.includes('Walking Lunges') && tue.recommendedCardio!.format!.stations.includes('Push-Ups') && tue.recommendedCardio!.format!.stations.length >= 2 && sub.changes.some(c => c.dayName === 'Tuesday'),
    { mon: mon.exercises.map(e => e.name), tue: tue.recommendedCardio?.format?.stations })
  const preg = person({ gender: 'female' as never, health_conditions: ['pregnancy'] })
  const pw: MesocycleWeek[] = [1, 2].map(n => ({ week_number: n, block_number: 1, days: [legDay('Monday')] })) as never
  const held = quiet(() => holdLatePregnancyWeeks(pw, preg, { planCreatedAt: cal.planCreatedAt, today: cal.today, liveWeek: 2, mesocycle: pw, liveWeekPlan: pw[1].days }))
  check('7w. the late-pregnancy pass takes the jump block off every week it may write, and leaves a week before today\'s as it was',
    held[0].days[0].exercises.some(e => e.jump_block) && !held[1].days[0].exercises.some(e => e.jump_block))
  const src = readFileSync('src/lib/plan-invalidation.ts', 'utf8')
  check('7x. every rebuild settles his formats and jump blocks over the rebuilt weeks (source only: the rebuild road needs the whole app context)', /settlePlanTypes\(rebuilt, constraintProfile\(profile, context\.constraints\), exclusions, context\.isProtected/.test(src))
})()

console.log('\n[8] The re-review (P3d): Undo, bans on every road, every screen, the age gate, class days on every lighter road')
{
  // A. The Undo after the due-date rebuild puts back no station or jump block her pregnancy bars.
  const preg = person({ gender: 'female' as never, health_conditions: ['pregnancy'] })
  const f = circuit(['Goblet Squats', 'Kettlebell Swings', 'Seated Cable Row', 'Plank'])
  const day: WorkoutDay = { day: 'Monday', focus: 'Legs', exercises: [{ name: 'Goblet Squats', sets: 3, reps: '8-10', rest: '90s', tier: 'tier_1_primary' }], recommendedCardio: { activity: 'Circuit', duration: f.minutes, targetRpe: 7, timing: 'post_session', reason: '', format: f } } as never
  const previous: MesocycleWeek[] = [1, 2].map(n => ({ week_number: n, block_number: 1, days: [day] })) as never
  const undone = quiet(() => undoKeepingPregnancyRules(previous, previous, preg, undefined, 2, (w, d) => w === 2 && d === 'Tuesday'))
  const st = (w: number) => undone.weeks.find(x => x.week_number === w)!.days[0].recommendedCardio?.format?.stations ?? []
  check('8a. Undo after the due-date rebuild: a restored circuit holds no station her pregnancy bars (swings, plank), from the week asked; a week before it is as it was',
    !st(2).some(n => n === 'Kettlebell Swings' || n === 'Plank') && st(2).length >= 2 && st(1).includes('Kettlebell Swings'), [st(1), st(2)])
}
{
  // B. His never-again bans on every road, read from one source, with no pool and no list passed.
  const f = circuit(['Goblet Squats', 'Push-Ups', 'Seated Cable Row', 'Plank'])
  const day: WorkoutDay = { day: 'Monday', focus: 'Legs', exercises: [{ name: 'Goblet Squats', sets: 3, reps: '8-10', rest: '90s', tier: 'tier_1_primary' }], recommendedCardio: { activity: 'Circuit', duration: f.minutes, targetRpe: 7, timing: 'post_session', reason: '', format: f } } as never
  const before = settleFormatsAndJumps([day], person(), { blockIndex: 1 })
  setStandingExclusions(['Seated Cable Row'])
  const settleNoList = settleFormatsAndJumps([day], person(), { blockIndex: 1 })[0].recommendedCardio?.format?.stations ?? []
  const tail = quiet(() => settleWeek({ week_number: 3, block_number: 1, days: [day] } as never, 'Monday', person())).week.days[0].recommendedCardio?.format?.stations ?? []
  const pool = quiet(() => typesPoolFor(person()))
  setStandingExclusions([])
  check('8b. a road that passes no list (the shared tail, today\'s card) still keeps a never-again ban out of his stations; with nothing banned the day is as it was',
    before[0] === day && !settleNoList.includes('Seated Cable Row') && settleNoList.length === 4 && !tail.includes('Seated Cable Row'), { settleNoList, tail })
  check('8c. the pool his formats draw from (generation, the class day, the low-recovery days) joins the standing bans', !pool.has('Seated Cable Row') && quiet(() => typesPoolFor(person())).has('Seated Cable Row'))
}
{
  // C. A ban reaches the same movement and its near-copies, never the broad group.
  registerNearCopies([['Kettlebell Swing (Russian Style)', 'Kettlebell Swings']])
  check('8d. banning Kettlebell Swings bars its heavy version and a near-copy of it; banning Push-Ups leaves Incline Push-Ups and banning nothing bars nothing',
    barredByBan('Kettlebell Swing (Heavy)', ['Kettlebell Swings']) && barredByBan('Kettlebell Swing (Russian Style)', ['Kettlebell Swings']) && barredByBan('Kettlebell Swings', ['Kettlebell Swings'])
    && !barredByBan('Incline Push-Ups', ['Push-Ups']) && !barredByBan('Goblet Squats', ['Kettlebell Swings']) && !barredByBan('Kettlebell Swing (Heavy)', []))
  registerNearCopies([])
}
{
  // D. Every screen that draws a day stands down what today's card stands down (the drivers prove the pixels).
  const src = ['src/components/exercise/ReadOnlyDayList.tsx', 'src/components/exercise/ProgramBrowse.tsx', 'src/components/exercise/PeekPanel.tsx', 'src/components/exercise/TodayPanel.tsx'].map(f => [f, readFileSync(f, 'utf8')] as const)
  const at = (f: string) => src.find(x => x[0].endsWith(f))![1]
  check('8e. the read-only day list, the peek, the week list and Program draw through the stand-down, and the list maps each row back to the stored day (source only)',
    /withTypesStoodDown\(storedDay/.test(at('ReadOnlyDayList.tsx')) && /storedDay\.exercises\.indexOf\(typed\.exercises\[i\]\)/.test(at('ReadOnlyDayList.tsx'))
    && /typesFacts=\{typesFacts\}/.test(at('ProgramBrowse.tsx')) && /const drawn = withTypesStoodDown\(workout/.test(at('ProgramBrowse.tsx'))
    && /typesFacts=\{peekTypesFacts\}/.test(at('TodayPanel.tsx')) && /planned=\{peekDrawn\.plannedActivity\}/.test(at('TodayPanel.tsx')) && /typesFacts=\{typesFactsFor\(cell\.planWeek\)\}/.test(at('TodayPanel.tsx')))
  const ctxW = typesCtxOf({ block_number: 3, isCalibrationWeek: false, is_deload: true })
  check('8f. ...in the day\'s own plan week (block, deload)', ctxW.blockIndex === 2 && ctxW.isDeload === true && typesCtxOf(undefined).blockIndex === 0)
}
{
  // E. An unread level at 60-64 is barred from impact stations, as the jump gates read it.
  const unread = (age: number) => ({ ...person({ age }), [LEVEL_NOT_READ]: true }) as UserProfile
  check('8g. 62 with a level not read: jump rope and jumping jacks are out (age); 62 and intermediate keeps them; 58 not read keeps them',
    ['Jump Rope', 'Jumping Jacks'].every(n => stationBarred(n, unread(62)) === 'age' && stationBarred(n, person({ age: 62 })) === null && stationBarred(n, unread(58)) !== 'age'),
    ['Jump Rope', 'Jumping Jacks'].map(n => [stationBarred(n, unread(62)), stationBarred(n, person({ age: 62 })), stationBarred(n, unread(58))]))
}
{
  // F. A class day eases and shortens on every road; a day at its set floor still eases its format.
  const cls = classFormat(P, fullPool, ctx())!
  const classDay: WorkoutDay = { day: 'Wednesday', focus: 'Class-style session', exercises: [], is_scheduled: true, plannedActivity: { activity: 'Class-style session', duration: cls.minutes, targetRpe: 7, rounds: 1, reason: 'x', format: { ...cls, was: null } } } as never
  const week: MesocycleWeek = { week_number: 3, block_number: 1, days: [legDay('Monday'), classDay] } as never
  const lt = quiet(() => planLighterToday({ mesocycle: [week], profile: person(), weekNumber: 3, dayName: 'Wednesday', sayDay: 'today' }))
  const ltDay = lt.ok ? lt.mesocycle[0].days.find(d => d.day === 'Wednesday') : null
  const rp = quiet(() => planReadinessLighter({ mesocycle: [week], profile: person(), weekNumber: 3, dayName: 'Wednesday' }))
  const rpDay = rp.ok ? rp.mesocycle[0].days.find(d => d.day === 'Wednesday') : null
  const ew = easierWeek([week], 3, () => true)
  // A week whose only open day is the class day: keep-the-main-lifts has nothing to drop, and still eases it.
  const de = dropExtras([{ ...week, days: [classDay] }], 3, () => true, () => false, () => false)
  const sh = quiet(() => shortenDayTo(week, 'Wednesday', person(), 20))
  const shDay = sh.week.days.find(d => d.day === 'Wednesday')
  const lighter = (d: WorkoutDay | null | undefined) => !!d && d.plannedActivity?.format?.lightened === true && (d.plannedActivity.targetRpe ?? 9) <= LIGHTER_FORMAT_RPE && d.plannedActivity.duration < cls.minutes
  check('8h. a class day is made lighter by "make it easier", the readiness check-in, an easier week and keep-the-main-lifts, and shortened to the minutes asked for',
    lighter(ltDay) && lighter(rpDay) && !!ew && ew.days.includes('Wednesday') && lighter(ew.weeks[0].days.find(d => d.day === 'Wednesday')) && !!de && de.days.includes('Wednesday') && lighter(de.weeks[0].days.find(d => d.day === 'Wednesday'))
    && sh.changed && (shDay?.plannedActivity?.duration ?? 99) <= 20 && shDay?.plannedActivity?.format?.lightened === true,
    { lt: lt.ok ? 'ok' : lt.refusal, rp: rp.ok ? 'ok' : rp.refusal, ew: ew?.days, de: de?.days, sh: [sh.changed, shDay?.plannedActivity?.duration, sh.refusal] })
  // Every lift at one set: nothing left to take, but the jump block and the EMOM still ease.
  const emom: TrainingFormat = { type: 'hiit', kind: 'emom', stations: ['Goblet Squats', 'Push-Ups'], rounds: 14, workSeconds: 60, restSeconds: 0, minutes: 14, reps: 10 } as never
  const floor = legDay('Monday', { exercises: legDay('x').exercises.map(e => ({ ...e, sets: 1 })), recommendedCardio: { activity: 'EMOM', duration: 14, targetRpe: 8, timing: 'post_session', reason: 'x', format: emom } } as never)
  const fl = quiet(() => planLighterToday({ mesocycle: [{ week_number: 3, block_number: 1, days: [floor] } as never], profile: person(), weekNumber: 3, dayName: 'Monday', sayDay: 'today' }))
  const flDay = fl.ok ? fl.mesocycle[0].days[0] : null
  check('8i. "make it easier" on a day with no set left to take still eases his format and drops the jump block',
    !!flDay && !flDay.exercises.some(e => e.jump_block) && flDay.recommendedCardio?.format?.lightened === true, fl.ok ? flDay?.recommendedCardio : fl.refusal)
}
await (async () => {
  // G. An ease-off ending puts a class day's station back.
  const cls = circuit(['Goblet Squats', 'Push-Ups', 'Seated Cable Row', 'Walking Lunges'])
  const classDay: WorkoutDay = { day: 'Wednesday', focus: 'Class-style session', exercises: [], plannedActivity: { activity: 'Class-style session', duration: 30, targetRpe: 7, rounds: 1, reason: '', format: { ...cls, type: 'classes', kind: 'class', blocks: 1, rounds: 12 } } } as never
  const weeks: MesocycleWeek[] = [{ week_number: 1, block_number: 2, days: [legDay('Monday'), classDay] }] as never
  const cal = { planCreatedAt: new Date(2026, 11, 14).toISOString(), today: '2026-12-16', moves: [] }
  const sub = await quiet(() => substituteForInjury({ mesocycle: weeks, profile: person(), injuryCode: 'knees', targetDays: [{ weekNumber: 1, dayName: 'Wednesday' }], exclusions: [], context: untrainedPlanContext(cal as never) }))
  const eased = sub.mesocycle[0].days.find(d => d.day === 'Wednesday')!.plannedActivity?.format?.stations ?? []
  const back = quiet(() => revertAdaptationChanges(sub.mesocycle, { version: 2, days: [], changes: sub.changes } as never, [1], () => false, person(), () => false))
  const after = back.mesocycle[0].days.find(d => d.day === 'Wednesday')!.plannedActivity?.format?.stations ?? []
  check('8j. a knee ease-off takes the lunge off a class day, and ending it puts the lunge back',
    !eased.includes('Walking Lunges') && after.includes('Walking Lunges') && back.changedWeeks.includes(1), { eased, after })
})()
await (async () => {
  // P3e item 2. An ease-off ending never restores a format over a change made since: a lighter session after the
  // ease-off keeps its format, and its "Put the full session back" still works. A day nobody changed still gets it back.
  const cls = circuit(['Goblet Squats', 'Push-Ups', 'Seated Cable Row', 'Walking Lunges'])
  const classDay: WorkoutDay = { day: 'Wednesday', focus: 'Class-style session', exercises: [], plannedActivity: { activity: 'Class-style session', duration: 30, targetRpe: 7, rounds: 1, reason: '', format: { ...cls, type: 'classes', kind: 'class', blocks: 1, rounds: 12 } } } as never
  const weeks: MesocycleWeek[] = [{ week_number: 1, block_number: 2, days: [legDay('Monday'), classDay] }] as never
  const cal = { planCreatedAt: new Date(2026, 11, 14).toISOString(), today: '2026-12-16', moves: [] }
  const sub = await quiet(() => substituteForInjury({ mesocycle: weeks, profile: person(), injuryCode: 'knees', targetDays: [{ weekNumber: 1, dayName: 'Wednesday' }], exclusions: [], context: untrainedPlanContext(cal as never) }))
  const stamped = withFormatsLeft(sub.changes, sub.mesocycle)
  const record = (changes: unknown) => ({ version: 2, days: [], changes } as never)
  const lt = quiet(() => planLighterToday({ mesocycle: sub.mesocycle, profile: person(), weekNumber: 1, dayName: 'Wednesday', sayDay: 'today' }))
  const lightened = lt.ok ? lt.mesocycle : sub.mesocycle
  const lightDay = lightened[0].days.find(d => d.day === 'Wednesday')!
  const fmt = (m: MesocycleWeek[]) => JSON.stringify(m[0].days.find(d => d.day === 'Wednesday')!.plannedActivity)
  const backStamped = quiet(() => revertAdaptationChanges(lightened, record(stamped), [1], () => false, person(), () => false))
  const backOld = quiet(() => revertAdaptationChanges(lightened, record(sub.changes), [1], () => false, person(), () => false))
  const undo = undoLighterToday(backStamped.mesocycle, 1, 'Wednesday', 0)
  check('9a. a lighter session made after a knee ease-off keeps its format when the ease-off ends, with its record or an older one, and its Undo still works',
    lt.ok && !!lightDay.lightened_from && fmt(backStamped.mesocycle) === fmt(lightened) && fmt(backOld.mesocycle) === fmt(lightened) && undo.ok,
    { lt: lt.ok, stamped: fmt(backStamped.mesocycle) === fmt(lightened), old: fmt(backOld.mesocycle) === fmt(lightened), undo: undo.ok ? 'ok' : undo.refusal })
  const plain = quiet(() => revertAdaptationChanges(sub.mesocycle, record(stamped), [1], () => false, person(), () => false))
  const plainStations = plain.mesocycle[0].days.find(d => d.day === 'Wednesday')!.plannedActivity?.format?.stations ?? []
  check('9b. the record stamps what the ease-off left, and a day nobody changed since gets its lunge back',
    stamped.some(c => c.dayName === 'Wednesday' && c.formatLeft?.plannedActivity === canonical(sub.mesocycle[0].days.find(d => d.day === 'Wednesday')!.plannedActivity)) && plainStations.includes('Walking Lunges'), { plainStations })

  // P3f. The fingerprint survives the database. A plan week and the ease-off's record are both stored as jsonb, which
  // reorders keys (shorter first, then bytewise); the fingerprint must read the same afterwards, or every ending keeps the
  // stand-in for good.
  const jsonbOrder = (v: unknown): unknown => Array.isArray(v) ? v.map(jsonbOrder)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined)
      .sort(([a], [b]) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)).map(([k, x]) => [k, jsonbOrder(x)])) : v
  const viaDb = <T,>(v: T): T => JSON.parse(JSON.stringify(jsonbOrder(JSON.parse(JSON.stringify(v))))) as T
  const wedOf = (m: MesocycleWeek[]) => m[0].days.find(d => d.day === 'Wednesday')!
  const rtBack = quiet(() => revertAdaptationChanges(viaDb(sub.mesocycle), viaDb(record(stamped)), [1], () => false, person(), () => false))
  check('9d. read back from the database (keys reordered), a circuit day nobody changed still gets its lunge back',
    (wedOf(rtBack.mesocycle).plannedActivity?.format?.stations ?? []).includes('Walking Lunges'), wedOf(rtBack.mesocycle).plannedActivity?.format?.stations)

  // A class day the ease-off took every station from: the real knee ease-off leaves {activity, duration, targetRpe, reason}.
  const allKnee = { type: 'classes', kind: 'class', stations: ['Goblet Squats', 'Walking Lunges', 'Jump Squats', 'Burpees'], rounds: 12, workSeconds: 30, restSeconds: 30, minutes: 30, blocks: 1, was: null } as never as TrainingFormat
  const kneeClass: WorkoutDay = { day: 'Wednesday', focus: 'Class-style session', exercises: [], plannedActivity: { activity: 'Class-style session', duration: 30, targetRpe: 7, rounds: 1, reason: '', format: allKnee } } as never
  const kc = await quiet(() => substituteForInjury({ mesocycle: [{ week_number: 1, block_number: 2, days: [legDay('Monday'), kneeClass] }] as never, profile: person(), injuryCode: 'knees', targetDays: [{ weekNumber: 1, dayName: 'Wednesday' }], exclusions: [], context: untrainedPlanContext(cal as never) }))
  const kcStamped = withFormatsLeft(kc.changes, kc.mesocycle)
  const lost = wedOf(kc.mesocycle).plannedActivity
  const storedLost = wedOf(viaDb(kc.mesocycle)).plannedActivity
  const kcBack = quiet(() => revertAdaptationChanges(viaDb(kc.mesocycle), viaDb(record(kcStamped)), [1], () => false, person(), () => false))
  const kcAfter = wedOf(kcBack.mesocycle).plannedActivity
  check('9e. a class day that lost its stations ({activity, duration, targetRpe, reason}), read back from the database, gets its class back',
    !lost?.format && Object.keys(storedLost ?? {})[0] === 'reason' && Object.keys(lost ?? {})[0] !== 'reason'
    && kcAfter?.format?.type === 'classes' && (kcAfter.format.stations ?? []).includes('Walking Lunges'),
    { lost: Object.keys(lost ?? {}), stored: Object.keys(storedLost ?? {}), after: kcAfter })

  // An automatic pass since (the hard-day budget eases it: a new kind, `eased`) is not his change: unsure, so it comes back.
  const easedPlan = sub.mesocycle.map(w => ({ ...w, days: w.days.map(d => (d.day === 'Wednesday' ? { ...d, plannedActivity: easedPlanned(d.plannedActivity!) } : d)) }))
  const easedBack = quiet(() => revertAdaptationChanges(viaDb(easedPlan), viaDb(record(stamped)), [1], () => false, person(), () => false))
  const ef = wedOf(easedBack.mesocycle).plannedActivity?.format
  check('9f. eased by an automatic pass after the ease-off (kind and `eased` changed), the ending still puts his class and its lunge back',
    wedOf(easedPlan).plannedActivity?.format?.eased === true && ef?.kind === 'class' && (ef.stations ?? []).includes('Walking Lunges'), ef)

  // Made lighter on the ease-off's stand-in: the lighter day stays, and its Undo brings back HIS stations, never the
  // ended ease-off's stand-in.
  const ltBack = quiet(() => revertAdaptationChanges(viaDb(lightened), viaDb(record(stamped)), [1], () => false, person(), () => false))
  const ltUndo = undoLighterToday(ltBack.mesocycle, 1, 'Wednesday', 0)
  const undoneStations = ltUndo.ok ? (wedOf(ltUndo.mesocycle).plannedActivity?.format?.stations ?? []) : []
  check('9g. a lighter day on the stand-in keeps its format at the ending, and its Undo puts back his stations (the lunge), not the stand-in',
    lt.ok && canonical(wedOf(ltBack.mesocycle).plannedActivity) === canonical(wedOf(lightened).plannedActivity) && ltUndo.ok && undoneStations.includes('Walking Lunges') && !eased0(sub).includes('Walking Lunges'),
    { undo: ltUndo.ok ? undoneStations : ltUndo.refusal, standIn: eased0(sub) })
})()
function eased0(sub: { mesocycle: MesocycleWeek[] }): string[] { return sub.mesocycle[0].days.find(d => d.day === 'Wednesday')!.plannedActivity?.format?.stations ?? [] }
await (async () => {
  // P3f. "Put the full session back" fingerprints the formats too: on a class day (no exercises) a station changed since
  // the lighter session is a change since, and the Undo refuses rather than putting back what it had captured.
  const cls = circuit(['Goblet Squats', 'Push-Ups', 'Seated Cable Row', 'Walking Lunges'])
  const classDay: WorkoutDay = { day: 'Wednesday', focus: 'Class-style session', exercises: [], plannedActivity: { activity: 'Class-style session', duration: 30, targetRpe: 7, rounds: 1, reason: '', format: { ...cls, type: 'classes', kind: 'class', blocks: 1, rounds: 12 } } } as never
  const weeks: MesocycleWeek[] = [{ week_number: 1, block_number: 2, days: [legDay('Monday'), classDay] }] as never
  const lt = quiet(() => planLighterToday({ mesocycle: weeks, profile: person(), weekNumber: 1, dayName: 'Wednesday', sayDay: 'today' }))
  const lightened = lt.ok ? lt.mesocycle : weeks
  const changed = lightened.map(w => ({ ...w, days: w.days.map(d => (d.day !== 'Wednesday' || !d.plannedActivity?.format ? d : { ...d, plannedActivity: { ...d.plannedActivity, format: { ...d.plannedActivity.format, stations: d.plannedActivity.format.stations.map(st => (st === 'Walking Lunges' ? 'Step-Ups (Bodyweight)' : st)) } } })) }))
  const refused = undoLighterToday(changed, 1, 'Wednesday', 0)
  const jsonbOrder = (v: unknown): unknown => Array.isArray(v) ? v.map(jsonbOrder)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined)
      .sort(([a], [b]) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)).map(([k, x]) => [k, jsonbOrder(x)])) : v
  const stored = undoLighterToday(JSON.parse(JSON.stringify(jsonbOrder(lightened))), 1, 'Wednesday', 0)
  check('9h. on a class day, a station changed since the lighter session makes its Undo refuse; untouched and read back from the database, it still undoes',
    lt.ok && !refused.ok && refused.refusal === CHANGED_SINCE && stored.ok, { lt: lt.ok, refused: refused.ok ? 'undid' : refused.refusal, stored: stored.ok ? 'ok' : stored.refusal })
})()
await (async () => {
  // P3g. A format he placed himself after the ease-off is his: the ending keeps it, read back from the database too.
  const cls = circuit(['Goblet Squats', 'Push-Ups', 'Seated Cable Row', 'Walking Lunges'])
  const classDay: WorkoutDay = { day: 'Wednesday', focus: 'Class-style session', exercises: [], plannedActivity: { activity: 'Class-style session', duration: 30, targetRpe: 7, rounds: 1, reason: '', format: { ...cls, type: 'classes', kind: 'class', blocks: 1, rounds: 12 } } } as never
  const weeks: MesocycleWeek[] = [{ week_number: 1, block_number: 2, days: [legDay('Monday'), classDay] }] as never
  const cal = { planCreatedAt: new Date(2026, 11, 14).toISOString(), today: '2026-12-16', moves: [] }
  const sub = await quiet(() => substituteForInjury({ mesocycle: weeks, profile: person(), injuryCode: 'knees', targetDays: [{ weekNumber: 1, dayName: 'Wednesday' }], exclusions: [], context: untrainedPlanContext(cal as never) }))
  const stamped = withFormatsLeft(sub.changes, sub.mesocycle)
  const record = { version: 2, days: [], changes: stamped } as never
  const jsonbOrder = (v: unknown): unknown => Array.isArray(v) ? v.map(jsonbOrder)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined)
      .sort(([a], [b]) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)).map(([k, x]) => [k, jsonbOrder(x)])) : v
  const viaDb = <T,>(v: T): T => JSON.parse(JSON.stringify(jsonbOrder(JSON.parse(JSON.stringify(v))))) as T
  const his = { activity: 'Rower', duration: 20, targetRpe: 5, reason: '', placed_by_person: true, format: { ...circuit(['Rower', 'Push-Ups']), type: 'circuit' } }
  const placed = sub.mesocycle.map(w => ({ ...w, days: w.days.map(d => (d.day === 'Wednesday' ? { ...d, plannedActivity: his } : d)) })) as never as MesocycleWeek[]
  const back = quiet(() => revertAdaptationChanges(viaDb(placed), viaDb(record), [1], () => false, person(), () => false))
  const wed = back.mesocycle[0].days.find(d => d.day === 'Wednesday')!.plannedActivity
  check('9l. a session he placed himself on the day after the ease-off stays when it ends (read back from the database)',
    canonical(wed) === canonical(his) && !(wed?.format?.stations ?? []).includes('Walking Lunges'), wed)
  const stampedSome = stamped.some(c => c.dayName === 'Wednesday' && typeof c.formatLeft?.plannedActivity === 'string')
  check('9m. the record notes what the ease-off left in each format field', stampedSome, stamped.map(c => c.formatLeft))
})()
{
  // P3g. Every ease-off record builder notes the formats it left (injury, lasting-injury-style rebuild, kit), on the plan it saves.
  const ex = readFileSync('src/lib/pending-action-executor.ts', 'utf8').replace(/\/\/.*$/gm, '')
  const builders = ex.split('const record: AdaptationRecord =').slice(1).map(rest => rest.slice(0, rest.indexOf('if (')))
  const wrapped = builders.filter(b => /withFormatsLeft\(/.test(b))
  check('9n. all three ease-off record builders stamp formatLeft through withFormatsLeft', builders.length === 3 && wrapped.length === 3, { builders: builders.length, wrapped: wrapped.length })
  // P3g. Today's card and the rested days take the never-again list generation uses, and re-read when it changes.
  const tp = readFileSync('src/components/exercise/TodayPanel.tsx', 'utf8').replace(/\/\/.*$/gm, '')
  check('9o. today\'s card stands formats down against the same list, and re-reads when it changes',
    /withTypesStoodDown\(storedWorkout, profile, \{[\s\S]{0,300}exclusions,\s*\}\), \[storedWorkout, profile, currentMesoWeekObj, exclusionsKey\]\)/.test(tp))
  check('9p. the rested low-recovery days read the same list, and re-read when it changes',
    /daysDroppedForRecovery\(profile, exclusions\) : \[\]\), \[profile, exclusionsKey\]\)/.test(tp) && /const exclusionsKey = exclusions\.join\(/.test(tp))
}
{
  // P3g. A field left undefined in memory is simply absent once stored: the fingerprint reads the two the same.
  const inMemory = { activity: 'Circuit', duration: 9, timing: undefined, format: { stations: ['Push-Ups'], was: undefined } }
  const stored = JSON.parse(JSON.stringify(inMemory))
  check('9q. the fingerprint reads an undefined field and a stored one (dropped) the same', canonical(inMemory) === canonical(stored), { a: canonical(inMemory), b: canonical(stored) })
}
await (async () => {
  // P3g, the lead's review. (1a) the recommendedCardio key, and a field he emptied since; (3b) Undo after a ban; (3a) two
  // ease-offs overlapping: the restored stations are held to the week's profile, the one still running included.
  const cal = { planCreatedAt: new Date(2026, 11, 14).toISOString(), today: '2026-12-16', moves: [] }
  const jsonbOrder = (v: unknown): unknown => Array.isArray(v) ? v.map(jsonbOrder)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined)
      .sort(([a], [b]) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)).map(([k, x]) => [k, jsonbOrder(x)])) : v
  const viaDb = <T,>(v: T): T => JSON.parse(JSON.stringify(jsonbOrder(JSON.parse(JSON.stringify(v))))) as T
  const record = (changes: unknown) => ({ version: 2, days: [], changes } as never)
  const ease = async (weeks: MesocycleWeek[], day: string) => {
    const sub = await quiet(() => substituteForInjury({ mesocycle: weeks, profile: person(), injuryCode: 'knees', targetDays: [{ weekNumber: 1, dayName: day }], exclusions: [], context: untrainedPlanContext(cal as never) }))
    return { sub, stamped: withFormatsLeft(sub.changes, sub.mesocycle) }
  }
  // (1a) A circuit after the lifting (recommendedCardio) with a knee station.
  const fri: WorkoutDay = { day: 'Friday', focus: 'Upper', exercises: [{ name: 'Push-Ups', sets: 3, reps: '10', rest: '60s', tier: 'tier_2_secondary' }], recommendedCardio: { activity: 'Circuit', duration: 9, targetRpe: 7, timing: 'post_session', reason: '', format: circuit(['Walking Lunges', 'Push-Ups', 'Seated Cable Row']) } } as never
  const rc = await ease([{ week_number: 1, block_number: 2, days: [legDay('Monday'), fri] }] as never, 'Friday')
  const rcOf = (m: MesocycleWeek[]) => m[0].days.find(d => d.day === 'Friday')!
  const rcBack = quiet(() => revertAdaptationChanges(viaDb(rc.sub.mesocycle), viaDb(record(rc.stamped)), [1], () => false, person(), () => false))
  check('9r. a circuit after the lifting: the ease-off took its knee station, the record stamps it, and ending puts the lunge back',
    !(rcOf(rc.sub.mesocycle).recommendedCardio?.format?.stations ?? []).includes('Walking Lunges')
    && rc.stamped.some(c => c.dayName === 'Friday' && typeof c.formatLeft?.recommendedCardio === 'string')
    && (rcOf(rcBack.mesocycle).recommendedCardio?.format?.stations ?? []).includes('Walking Lunges'), rcOf(rcBack.mesocycle).recommendedCardio)
  const placedSession = { activity: 'Easy bike', duration: 30, targetRpe: 4, reason: '', placed_by_person: true }
  const emptied = rc.sub.mesocycle.map(w => ({ ...w, days: w.days.map(d => { if (d.day !== 'Friday') return d; const n = { ...d, plannedActivity: placedSession } as WorkoutDay; delete n.recommendedCardio; return n }) })) as never as MesocycleWeek[]
  const emBack = quiet(() => revertAdaptationChanges(viaDb(emptied), viaDb(record(rc.stamped)), [1], () => false, person(), () => false))
  check('9s. a field he emptied since (his own session placed on the day, the circuit cleared) stays empty at the ending: never two prescriptions on one day',
    !rcOf(emBack.mesocycle).recommendedCardio && canonical(rcOf(emBack.mesocycle).plannedActivity) === canonical(placedSession), rcOf(emBack.mesocycle))

  // (3b) A lighter day on the ease-off's stand-in, the ease-off ends (the Undo target now his circuit with the lunge), then
  // he bans the lunge: Undo stands it down; without the hold it would write it back (the detector).
  const cls = circuit(['Goblet Squats', 'Push-Ups', 'Seated Cable Row', 'Walking Lunges'])
  const classDay: WorkoutDay = { day: 'Wednesday', focus: 'Class-style session', exercises: [], plannedActivity: { activity: 'Class-style session', duration: 30, targetRpe: 7, rounds: 1, reason: '', format: { ...cls, type: 'classes', kind: 'class', blocks: 1, rounds: 12 } } } as never
  const cd = await ease([{ week_number: 1, block_number: 2, days: [legDay('Monday'), classDay] }] as never, 'Wednesday')
  const lt = quiet(() => planLighterToday({ mesocycle: cd.sub.mesocycle, profile: person(), weekNumber: 1, dayName: 'Wednesday', sayDay: 'today' }))
  const ended = quiet(() => revertAdaptationChanges(viaDb(lt.ok ? lt.mesocycle : cd.sub.mesocycle), viaDb(record(cd.stamped)), [1], () => false, person(), () => false))
  setStandingExclusions(['Walking Lunges'])
  const held = undoLighterToday(ended.mesocycle, 1, 'Wednesday', 0, { profile: person() })
  const bare = undoLighterToday(ended.mesocycle, 1, 'Wednesday', 0)
  setStandingExclusions([])
  const st = (r: typeof held) => (r.ok ? r.mesocycle[0].days.find(d => d.day === 'Wednesday')!.plannedActivity?.format?.stations ?? [] : ['(refused)'])
  check('9t. Undo after a ban: the lighter day\'s put-back stands the banned station down (without the hold it would come back)',
    lt.ok && held.ok && !st(held).includes('Walking Lunges') && st(held).length === 4 && st(bare).includes('Walking Lunges'), { held: st(held), bare: st(bare) })

  // (3a) Two ease-offs: ending the knee one while another still running bars a station (here the week's profile carries a
  // pregnancy, the hardest stop to miss): the restored class day is settled against that profile, not the plain one.
  const jumpCls = circuit(['Goblet Squats', 'Push-Ups', 'Seated Cable Row', 'Burpees'])
  const jumpDay: WorkoutDay = { ...classDay, plannedActivity: { ...classDay.plannedActivity!, format: { ...jumpCls, type: 'classes', kind: 'class', blocks: 1, rounds: 12 } } } as never
  const jd = await ease([{ week_number: 1, block_number: 2, days: [legDay('Monday'), jumpDay] }] as never, 'Wednesday')
  const weekP = person({ health_conditions: ['pregnancy'] } as never)
  const twoBack = quiet(() => revertAdaptationChanges(viaDb(jd.sub.mesocycle), viaDb(record(jd.stamped)), [1], () => false, person(), () => false, [], () => true, () => weekP))
  const oneBack = quiet(() => revertAdaptationChanges(viaDb(jd.sub.mesocycle), viaDb(record(jd.stamped)), [1], () => false, person(), () => false))
  const jst = (m: MesocycleWeek[]) => m[0].days.find(d => d.day === 'Wednesday')!.plannedActivity?.format?.stations ?? []
  check('9u. two ease-offs: the ending settles the restored class day against the week\'s profile (the burpee stays out); with the plain profile it comes back',
    !jst(twoBack.mesocycle).includes('Burpees') && jst(twoBack.mesocycle).length >= 3 && jst(oneBack.mesocycle).includes('Burpees'), { two: jst(twoBack.mesocycle), one: jst(oneBack.mesocycle) })
})()
await (async () => {
  // P3g, the lead's review, the rest. (3b at the ending) a lighter day's Undo target pointed at his format is held to the
  // week's profile then; (low) a repoint alone is not a restore; (low) stored prints compare keys by code unit.
  const cal = { planCreatedAt: new Date(2026, 11, 14).toISOString(), today: '2026-12-16', moves: [] }
  const cls = circuit(['Goblet Squats', 'Push-Ups', 'Seated Cable Row', 'Burpees'])
  const classDay: WorkoutDay = { day: 'Wednesday', focus: 'Class-style session', exercises: [], plannedActivity: { activity: 'Class-style session', duration: 30, targetRpe: 7, rounds: 1, reason: '', format: { ...cls, type: 'classes', kind: 'class', blocks: 1, rounds: 12 } } } as never
  const sub = await quiet(() => substituteForInjury({ mesocycle: [{ week_number: 1, block_number: 2, days: [legDay('Monday'), classDay] }] as never, profile: person(), injuryCode: 'knees', targetDays: [{ weekNumber: 1, dayName: 'Wednesday' }], exclusions: [], context: untrainedPlanContext(cal as never) }))
  const rec = { version: 2, days: [], changes: withFormatsLeft(sub.changes, sub.mesocycle) } as never
  const lt = quiet(() => planLighterToday({ mesocycle: sub.mesocycle, profile: person(), weekNumber: 1, dayName: 'Wednesday', sayDay: 'today' }))
  const weekP = person({ health_conditions: ['pregnancy'] } as never)
  const out = quiet(() => revertAdaptationChanges(lt.ok ? lt.mesocycle : sub.mesocycle, rec, [1], () => false, person(), () => false, [], () => true, () => weekP))
  const plannedSt = out.mesocycle[0].days.find(d => d.day === 'Wednesday')!.lightened_from?.planned.plannedActivity?.format?.stations ?? []
  check('9v. the ending points the lighter day\'s Undo at his class held to the week\'s hard stops (the burpee another ease-off bars stays out)',
    lt.ok && plannedSt.length >= 3 && !plannedSt.includes('Burpees') && plannedSt.includes('Goblet Squats'), plannedSt)
  check('9w. a lighter class day whose Undo target was only repointed is not counted as a restored day', out.restoredDays === 0, out.restoredDays)
  check('9x. stored prints order keys by code unit, never by locale', canonical({ b: 1, B: 2, a: 3 }) === '{"B":2,"a":3,"b":1}', canonical({ b: 1, B: 2, a: 3 }))
  const src = (f: string) => readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '')
  check('9y. both Undo roads of a lighter day hold the put-back to his hard stops, and the ending passes the week\'s profile (source only)',
    /undoLighterToday\(mesocycle, liveWeek, target\.planDayName, loggedWorkingToday, profile \? \{ profile, exclusions \}/.test(src('src/components/exercise/TodayPanel.tsx'))
    && /undoLighterToday\([^)]*\{ profile: live\.profile \}\)/.test(src('src/lib/readiness-controller.ts'))
    && /revertAdaptationChanges\([\s\S]{0,500}stops\(weekProfile\(weekNumber\), weekNumber, name\),\s*weekProfile,\s*\)/.test(src('src/lib/plan-adaptations-store.ts')))
})()
{
  // H. The low-recovery days read the class day from the same pool generation does (his bans in).
  const low = person({ enjoyed_training: ['classes'], recovery_capacity: 'low', training_days: W.map(day => ({ day, available: W.slice(0, 6).includes(day) })) })
  // Bans that leave his pool no lower or push station: no class can be built, so no day goes to one.
  const noClass = ['Air Squat', 'Reverse Lunge (Bodyweight)', 'Goblet Squats', 'Step-Ups (Bodyweight)', 'Dumbbell Reverse Lunge', 'Walking Lunges', 'Knee Push-Ups', 'Incline Push-Ups', 'Push-Ups', 'Decline Push-Ups']
  const withBans = quiet(() => daysDroppedForRecovery(low, noClass)), without = quiet(() => daysDroppedForRecovery(low))
  check('8k. low recovery: with bans that leave no class to build, the class day is not taken and one more day rests (the generator\'s own reading); without them one rests',
    !quiet(() => classSessionPossible(low, noClass)) && quiet(() => classSessionPossible(low)) && withBans.length === 2 && without.length === 1, { withBans, without })
}
{
  // I. A plan stored before `was` existed keeps its conditioning block.
  const old = circuit(['Kettlebell Swings', 'Kettlebell Swing (Heavy)', 'Burpees', 'Goblet Squats'], undefined)
  delete (old as { was?: unknown }).was
  const day: WorkoutDay = { day: 'Monday', focus: 'Legs', exercises: [{ name: 'Goblet Squats', sets: 3, reps: '8', rest: '90s', tier: 'tier_1_primary' }], recommendedCardio: { activity: 'Circuit', duration: 9, targetRpe: 7, timing: 'post_session', reason: '', format: old } } as never
  const [out] = settleFormatsAndJumps([day], PREG, { blockIndex: 1 })
  check('8l. a format stored with no record of what it replaced, ruled out: the block stays as easy cardio at its minutes, never deleted', !!out.recommendedCardio && !out.recommendedCardio.format && out.recommendedCardio.duration === 9 && out.recommendedCardio.targetRpe <= 4, out.recommendedCardio)
}
{
  // The words: no promise of an easier jump to come.
  check('8m. the held-back line for a level promises nothing ("yet" is a promise)', !/\byet\b/i.test(WORKOUT_TYPE_WORDS.jumpsHeld.level) && /no easier jump to give you\.$/.test(WORKOUT_TYPE_WORDS.jumpsHeld.level), WORKOUT_TYPE_WORDS.jumpsHeld.level)
}

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
