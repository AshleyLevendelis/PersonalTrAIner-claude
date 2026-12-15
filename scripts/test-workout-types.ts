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
import { withinHardDayBudget, isHeavyLegDay, dayIndex } from '../src/lib/hard-days'
import { generateMesocycle, setRandomSource, resetRandomSource, getConstrainedPool } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { estimateDaySeconds, getSessionMaximumSeconds } from '../src/lib/session-duration'
import { liftingDaysFor, classDayOf } from '../src/lib/running'
import { JUMP_INJURY_CODES, personJumpsHeldLine, enjoyedTrainingContextLine } from '../src/lib/jump-gates'
import { INJURED_JOINTS } from '../src/lib/exercise-db'
import type { UserProfile, WorkoutDay, TrainingFormat } from '../src/lib/types'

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
check("2c. a beginner's first block holds them back; the second block does not", held({ training_experience: 'beginner' }) === 'first_block' && held({ training_experience: 'beginner' }, ctx({ blockIndex: 1 })) === null)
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

check("2l. Profile's line says why for the person (70: from 65), nothing for a clean case or a beginner's first block, nothing without the pick",
  /from 65/.test(personJumpsHeldLine(person({ age: 70 })) ?? '') && personJumpsHeldLine(person()) === null && personJumpsHeldLine(person({ training_experience: 'beginner' })) === null && personJumpsHeldLine(person({ age: 70, enjoyed_training: ['hiit'] })) === null)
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
check('3m. contacts by level and week: intermediate 20, 25, 30, the deload 12; a beginner 15; an advanced lifter 24',
  [1, 2, 3].map(w => jumpContacts(P, ctx({ weekInBlock: w }))).join() === '20,25,30' && jumpContacts(P, ctx({ isDeload: true })) === 12 && jumpContacts(person({ training_experience: 'beginner' }), ctx()) === 15 && jumpContacts(person({ training_experience: 'advanced' }), ctx()) === 24)
check('3n. the jump: box jumps first, broad jumps next block; a body-mass index of 30-35 stays on the box; a beginner stays on the box',
  jumpMoveFor(P, fullPool, 0) === 'Box Jumps' && jumpMoveFor(P, fullPool, 1) === 'Broad Jumps' && jumpMoveFor(person({ weight_kg: 102 }), fullPool, 3) === 'Box Jumps' && jumpMoveFor(person({ training_experience: 'beginner' }), fullPool, 3) === 'Box Jumps')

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
  const LEN = ['45-60', '30-45', '20-30', '60-90']
  let i = 0
  const bad: Record<string, string[]> = {}
  const note = (k: string, v: string) => { (bad[k] ??= []).length < 4 && bad[k].push(v) }
  const seen = new Set<string>()
  let jumpBlocks = 0, formats = 0, classDays = 0, easedFormats = 0, hardFormats = 0
  for (const goal of ['fat_loss', 'hypertrophy', 'conditioning', 'functional']) for (const picks of PICKS) for (const n of DAYS) {
    const k = i++
    const p = person({ fitness_goal: goal as never, enjoyed_training: picks, training_experience: LEVELS[k % 4], equipment_access: KIT[Math.floor(k / 4) % 3] as never, session_duration_preference: LEN[Math.floor(k / 3) % 4] as never, training_days: W.map(day => ({ day, available: W.slice(0, n).includes(day) })) })
    seen.add(`${p.training_experience}|${p.equipment_access}|${p.session_duration_preference}`)
    const meso = quiet(() => { setRandomSource(seededRngFromKey(`wt|${k}`)); try { return generateMesocycle(p) } finally { resetRandomSource() } })
    const plain = quiet(() => { setRandomSource(seededRngFromKey(`wt|${k}`)); try { return generateMesocycle({ ...p, enjoyed_training: [] }) } finally { resetRandomSource() } })
    const pool = new Set(quiet(() => getConstrainedPool(p, [], { skipStyle: true })).map(e => e.name))
    const cap = getSessionMaximumSeconds(p.session_duration_preference as never)
    const tag = `${goal}|${picks.join('+')}|${n}d|${p.training_experience}|${p.equipment_access}|${p.session_duration_preference}`
    const blockTypes = new Map<number, Set<string>>()
    for (const wk of meso) {
      const fmts = wk.days.flatMap(d => [d.recommendedCardio?.format, d.plannedActivity?.format]).filter(Boolean) as TrainingFormat[]
      formats += fmts.length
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
      if (jumpDays.some(d => d.exercises.some(e => e.jump_block && !/^(Box Jumps|Broad Jumps|Skater Bounds)$/.test(e.name)))) note('a jump block that is not a jump', tag)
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
  const p = person({ enjoyed_training: ['hiit'], health_conditions: ['pregnancy'] })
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

console.log('\n[6] The wiring')
{
  const src = readFileSync('src/lib/exercise-plan.ts', 'utf8')
  const a = src.indexOf('withWorkoutTypes(days, profile'), c = src.indexOf('withCardioDays(days, profile'), b = src.indexOf('...withinHardDayBudget(days, profile.concurrent_activities, isDeload)')
  check('6a. generation runs the pass after the cardio days and before the hard-day budget', a > 0 && c > 0 && b > 0 && c < a && a < b)
  check('6b. the same-exercises-all-block pass leaves jump blocks alone', /e\.jump_block \|\| everywhere\(e\.name\)/.test(src))
}

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
