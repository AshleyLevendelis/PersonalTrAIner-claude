/**
 * test:day-one — a plan is right for THIS person on day one (docs/plans/plans-to-nine.md, wave 1, 25 Dec 2026).
 *   1. a health tick changes the kind of training, on generation and on every road the app chooses on;
 *   2. a bodyweight move starts where the person is and climbs by block; the empty bar is not a light beginner's; every
 *      week holds a push;
 *   3. hard cardio lives in loading weeks, never in the lighter one; a new runner gets no optional long sessions; seven
 *      chosen days are six.
 * Every section builds real plans for invented people the rule binds on, with the same person WITHOUT the thing beside
 * them, so a check cannot pass because nothing was at stake.
 */
import { generateExercisePlan, generateMesocycle, setRandomSource, resetRandomSource, getConstrainedPool, getExerciseCompatibilityWarnings, barTooHeavyFor, daysDroppedForRecovery, restDayForSeven, phaseSequenceFor, repRangeForIncomingExercise } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { isImpactMove, HEALTH_REP_FLOOR, healthRepFloor } from '../src/lib/health-training'
import { HEALTH_NOT_READ, CARDIO_BASE_WEEKS, easyCardioOnly } from '../src/lib/health-conditions'
import { firstBlockStart, pushRung, tooEasyNow, tooHardYet, FIST_LADDER, LAST_PUSH } from '../src/lib/first-block'
import { baseWeeksFrom } from '../src/lib/training-base'
import { printedWeeklyStepKg, categorize, prescribeLoad } from '../src/lib/load-prescription'
import { getReplacementCandidates, swapExerciseInMesocycle } from '../src/lib/mesocycle-edit'
import { hardStopFor, hisOwnPick } from '../src/lib/keep-his-lifts'
import { swapHardStop } from '../src/lib/swap-advice'
import { designForProfile } from '../src/lib/workout-designer'
import { estimateDaySeconds } from '../src/lib/session-duration'
import { hardSportDays, isHeavyLegDay, HARD_SESSION_RPE, withIntervalsKept, withinHardDayBudget } from '../src/lib/hard-days'
import { recommendCardioDays } from '../src/lib/cardio-days-advice'
import { dayLengthParts } from '../src/lib/session-duration'
import { conditioningWeekFor } from '../src/lib/conditioning-week'
import { stationBarred } from '../src/lib/workout-types'
import { generalWarmupFor } from '../src/lib/warmup'
import type { Exercise, MesocycleWeek, UserProfile, WorkoutDay } from '../src/lib/types'

let ran = 0, failures = 0
function check(label: string, ok: boolean, extra?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — got ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}
const quiet = <T>(fn: () => T): T => { const w = console.warn, l = console.log; console.warn = () => {}; console.log = () => {}; try { return fn() } finally { console.warn = w; console.log = l } }

const ALL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const on = (...names: string[]) => ALL.map(day => ({ day, available: names.includes(day) }))
const THREE = on('Monday', 'Wednesday', 'Friday'), FOUR = on('Monday', 'Tuesday', 'Thursday', 'Friday')
const person = (over: Record<string, unknown>) => ({
  id: 'day-one', age: 34, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'light', preferred_time: 'morning', start_preference: 'train',
  workout_split_preference: 'ai_recommendation', dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC',
  coaching_persona: 'default', recovery_capacity: 'moderate', conditioning_preference: 'tolerate', created_at: '2026-09-07T08:00:00.000Z',
  fitness_goal: 'hypertrophy', training_experience: 'intermediate', equipment_access: 'full_gym', training_style: 'hybrid', injuries: [], health_conditions: [],
  session_duration_preference: '45-60', training_days: FOUR, ...over,
}) as unknown as UserProfile
const build = (p: UserProfile, seed: string): MesocycleWeek[] => quiet(() => {
  setRandomSource(seededRngFromKey(seed))
  // (A plan that cannot be built is an empty one, so its checks FAIL rather than the run stopping.)
  try { return generateMesocycle(p, generateExercisePlan(p, []).plan) } catch { return [] } finally { resetRandomSource() }
})
const rows = (m: MesocycleWeek[]) => m.flatMap(w => w.days.flatMap(d => d.exercises.map(e => ({ w, d, e, x: getExerciseEntry(e.name)! }))))
const work = (r: { x: { mechanics_tier: string } | undefined }) => !!r.x && r.x.mechanics_tier !== 'primer' && r.x.mechanics_tier !== 'cardio'
const cardioOf = (d: WorkoutDay) => [d.recommendedCardio, d.plannedActivity].filter((c): c is NonNullable<typeof c> => !!c)
const hardCardio = (w: MesocycleWeek) => w.days.flatMap(d => cardioOf(d).filter(c => (c.targetRpe ?? 0) >= HARD_SESSION_RPE).map(c => `${d.day}: ${c.activity} ${c.targetRpe}`))
const impacts = (m: MesocycleWeek[]) => rows(m).filter(r => isImpactMove(r.x ?? { name: r.e.name })).map(r => `w${r.w.week_number} ${r.e.name}`)
const lowReps = (m: MesocycleWeek[]) => rows(m).filter(r => work(r) && /^\d+-\d+$/.test(String(r.e.reps)) && parseInt(String(r.e.reps)) < HEALTH_REP_FLOOR).map(r => `w${r.w.week_number} ${r.e.name} ${r.e.reps}`)

// ---------------------------------------------------------------------------
console.log('1. A health tick changes the kind of training')
const SEEDS = ['a', 'b', 'c']
const FRANK = { age: 58, training_experience: 'advanced', fitness_goal: 'functional' }
const plain = SEEDS.map(s => build(person(FRANK), `frank|${s}`))
const notRead = person(FRANK) as UserProfile & { [HEALTH_NOT_READ]?: boolean }; notRead[HEALTH_NOT_READ] = true
const cases: [string, UserProfile][] = [
  ['a heart condition', person({ ...FRANK, health_conditions: ['heart_condition'] })],
  ['diabetes', person({ ...FRANK, health_conditions: ['diabetes'] })],
  ['a health list not read', notRead],
]
check('fixture: without a tick the same man gets jumps, sets under six and a heavy block', plain.some(m => impacts(m).length > 0) && plain.some(m => lowReps(m).length > 0) && phaseSequenceFor(person(FRANK)).some(x => x === 'strength' || x === 'power'))
for (const [label, p] of cases) {
  const ms = SEEDS.map(s => build(p, `frank|${s}`))
  check(`${label}: no jump, slam or landing move in three plans`, ms.every(m => impacts(m).length === 0), ms.flatMap(impacts).slice(0, 4))
  check(`${label}: no set under ${HEALTH_REP_FLOOR} reps`, ms.every(m => lowReps(m).length === 0), ms.flatMap(lowReps).slice(0, 4))
  check(`${label}: no maximal-strength or power block`, !phaseSequenceFor(p).some(x => x === 'strength' || x === 'power') && ms.every(m => m.every(w => !/Maximal Strength|Power/.test(w.phase_label))))
  check(`${label}: the warm-up opens without a jump`, ms.every(m => m.every(w => w.days.every(d => !(d.warmup?.general ?? []).some(g => /jump|high knees/i.test(g.name))))))
}
check('fixture: the kit-free warm-up jumps for someone it may', /jump/i.test(generalWarmupFor('bodyweight', [], false).name))
const homeTick = build(person({ equipment_access: 'bodyweight', health_conditions: ['high_blood_pressure'] }), 'home-tick')
check('a no-kit plan with a tick opens on the low-impact twin', homeTick.every(w => w.days.every(d => !(d.warmup?.general ?? []).some(g => /jump|high knees/i.test(g.name)))))
const baseWarm = (p: UserProfile) => quiet(() => { setRandomSource(seededRngFromKey('home-tick')); try { return generateExercisePlan(p, []).plan } finally { resetRandomSource() } }).flatMap(d => d.warmup?.general ?? []).map(g => g.name)
check('...on the first week as it is built, too (the same man without the tick opens on jumping jacks)', baseWarm(person({ equipment_access: 'bodyweight', health_conditions: ['diabetes'] })).every(n => !/jump/i.test(n)) && baseWarm(person({ equipment_access: 'bodyweight' })).some(n => /jump/i.test(n)))
check('the rep floor: 8 pregnant, 6 with another tick, 6 not read, none without', healthRepFloor(person({ health_conditions: ['pregnancy'] })) === 8 && healthRepFloor(cases[0][1]) === 6 && healthRepFloor(notRead) === 6 && healthRepFloor(person({})) === 0)
{
  const squat = getExerciseEntry('Barbell Squats')!
  const wk = { phase_label: 'Maximal Strength', week_in_block: 1, is_deload: false } as MesocycleWeek
  const low = (p: UserProfile) => parseInt(quiet(() => repRangeForIncomingExercise(squat, p, wk, 'RPE 8')) ?? '0')
  check('a lift swapped into a saved heavy week takes six or more (three or four without the tick)', low(cases[0][1]) >= 6 && low(person(FRANK)) < 6, [low(cases[0][1]), low(person(FRANK))])
}

console.log('\n1b. Easy, steady cardio until there is a base')
const ROSA = { gender: 'female', age: 58, weight_kg: 92, height_cm: 160, training_experience: 'beginner', activity_level: 'sedentary', fitness_goal: 'fat_loss', training_days: THREE }
const rosaPlain = build(person(ROSA), 'rosa'), rosa = build(person({ ...ROSA, health_conditions: ['heart_condition', 'high_blood_pressure'] }), 'rosa')
check('fixture: without the tick she has hard intervals in her first week', hardCardio(rosaPlain[0]).length > 0)
check('with it no week holds hard cardio, and she still has cardio every week', rosa.every(w => hardCardio(w).length === 0) && rosa.every(w => w.days.some(d => cardioOf(d).length > 0)), rosa.flatMap(hardCardio).slice(0, 3))
const LEO = { fitness_goal: 'conditioning', conditioning_preference: 'love', cardio_days_per_week: 2 }
const leoTick = build(person({ ...LEO, health_conditions: ['diabetes'] }), 'leo')
check('cardio days with a tick: every one steady, no timed intervals in the sessions', leoTick.every(w => hardCardio(w).length === 0 && w.days.every(d => !d.plannedActivity?.rounds)) && rows(leoTick).every(r => r.x?.prescription_type !== 'intervals'))
const leoBase = build(person({ ...LEO, health_conditions: ['diabetes'], training_base_weeks: CARDIO_BASE_WEEKS }), 'leo')
check('...and with four logged weeks the intervals are back, never above 7', leoBase.some(w => hardCardio(w).length > 0) && leoBase.every(w => w.days.every(d => cardioOf(d).every(c => (c.targetRpe ?? 0) <= 7))))
check('asked how many cardio days, the app offers a tick no intervals until the base is there', !recommendCardioDays(person({ ...LEO, health_conditions: ['diabetes'] })).intervalsAllowed && recommendCardioDays(person(LEO)).intervalsAllowed && recommendCardioDays(person({ ...LEO, health_conditions: ['diabetes'], training_base_weeks: 4 })).intervalsAllowed)
{
  // The steady block that takes the intervals' place is never added on top of a 20-30 minute session.
  const quick = person({ gender: 'female', weight_kg: 50, height_cm: 160, age: 28, equipment_access: 'minimalist', fitness_goal: 'functional', training_style: 'combat', session_duration_preference: '20-30', training_days: on('Monday', 'Thursday'), health_conditions: ['high_blood_pressure'] })
  const long = SEEDS.flatMap(s => build(quick, `quick|${s}`).flatMap(w => w.days.filter(d => d.exercises.length > 0 && dayLengthParts(d).workMinutes > 30.5).map(d => `w${w.week_number} ${d.focus} ${Math.round(dayLengthParts(d).workMinutes)}`)))
  check('a 20-30 minute session stays inside 30 with a tick', long.length === 0, long.slice(0, 4))
}
check('one week short is still easy; no tick never is', easyCardioOnly({ health_conditions: ['diabetes'], training_base_weeks: CARDIO_BASE_WEEKS - 1 }) && !easyCardioOnly({ health_conditions: [] }))
{
  const t = '2026-09-28', back = (n: number) => new Date(Date.parse(`${t}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
  const twoAWeek = [1, 3, 8, 10, 15, 17, 22, 24].map(back)
  check('a base week holds two logged days: eight days over four weeks is four', baseWeeksFrom(twoAWeek, t) === 4)
  check('one walk a week is none, the same day twice is one day, and older than six weeks is nothing', baseWeeksFrom([1, 8, 15, 22].map(back), t) === 0 && baseWeeksFrom([back(1), back(1)], t) === 0 && baseWeeksFrom([50, 52].map(back), t) === 0)
}
{
  const picks = (over: object) => person({ ...LEO, cardio_days_per_week: 0, enjoyed_training: ['hiit'], training_days: THREE, ...over })
  const formats = (m: MesocycleWeek[]) => m.flatMap(w => w.days.flatMap(d => cardioOf(d).filter(c => c.format)))
  const hiit = formats(build(picks({}), 'hiit')), easy = formats(build(picks({ health_conditions: ['diabetes'] }), 'hiit'))
  check('fixture: HIIT he picked is hard without the tick', hiit.some(c => (c.targetRpe ?? 0) >= 7))
  check('with it his format stays, easy, and says why without a word about the condition', easy.length > 0 && easy.every(c => (c.targetRpe ?? 0) < 7) && easy.some(c => /steady weeks come first/.test(c.reason)) && !easy.some(c => /condition|doctor|diabet/i.test(c.reason)))
}
{
  const shape = ALL.map(day => ({ day, kind: day === 'Monday' ? 'upper' : 'rest', hard: false })) as Parameters<typeof conditioningWeekFor>[1]
  const mt = { concurrent_activities: [{ name: 'Boxing', intensity: 0.8, days: ['Tuesday'], timeOfDay: 'evening' }] }
  const kinds = (over: object) => conditioningWeekFor(person({ ...mt, ...over }), shape).sessions.map(s => s.kind)
  check('the coach\'s conditioning week adds no hard session with a tick and no base (one without the tick)', kinds({}).includes('hard') && !kinds({ health_conditions: ['diabetes'] }).includes('hard') && kinds({ health_conditions: ['diabetes'], training_base_weeks: 4 }).includes('hard'))
}

console.log('\n1c. Printed weights climb no faster than anyone else\'s')
const TOM = { age: 46, weight_kg: 88 }
{
  const over: string[] = []; let steps = 0
  for (const s of SEEDS) {
    const m = build(person({ ...TOM, health_conditions: ['high_blood_pressure'] }), `tom|${s}`)
    const kgs = m.map(w => new Map(w.days.flatMap(d => d.exercises).filter(e => typeof e.suggested_load_kg === 'number' && getExerciseEntry(e.name)?.mechanics_tier !== 'primer').map(e => [e.name, e.suggested_load_kg as number])))
    for (let i = 1; i < m.length; i++) {
      if (m[i].is_deload || m[i - 1].is_deload || m[i].block_number !== m[i - 1].block_number) continue
      for (const [name, kg] of kgs[i]) {
        const was = kgs[i - 1].get(name), x = getExerciseEntry(name)!
        if (was == null || x.movement_pattern === 'carry') continue
        steps++
        if (kg - was > printedWeeklyStepKg(x, categorize(x), was) + 0.01) over.push(`${name} ${was}>${kg}`)
      }
    }
  }
  check(`with a tick no lift steps more than the step everyone takes (${steps} week-to-week steps)`, steps > 100 && over.length === 0, over.slice(0, 5))
}

console.log('\n1d. The other roads')
const tick = person({ ...FRANK, health_conditions: ['heart_condition'] })
{
  const names = (p: UserProfile) => getReplacementCandidates('Bodyweight Squat Marches', p, []).map(c => c.exercise.name)
  check('a warm-up swap list offers no jump with a tick, and the pool holds none', !names(tick).some(n => isImpactMove({ name: n })) && getConstrainedPool(tick, [], { skipStyle: true }).every(e => !isImpactMove(e)) && getConstrainedPool(person(FRANK), [], { skipStyle: true }).some(e => isImpactMove(e)))
  const stop = hardStopFor(plain[0], { exclusions: [], planCreatedAt: '2026-09-07T08:00:00.000Z' })
  check('a rebuild after the tick never puts his box jumps back; an ordinary lift returns', stop(tick, 3, 'Box Jumps') === 'health' && stop(person(FRANK), 3, 'Box Jumps') === null && stop(tick, 3, 'Barbell Bench Press') === null)
  check('a jump he swapped in himself after the tick stays through a rebuild; one from before the tick is asked again', hisOwnPick({ swapped_for: 'Leg Swings' }, 'health') && hisOwnPick({ swapped_for: 'Leg Swings' }, 'health', tick) && !hisOwnPick({ swapped_for: 'Leg Swings' }, 'health', person(FRANK)) && !hisOwnPick({}, 'health') && !hisOwnPick({ swapped_for: 'Leg Swings' }, 'injury'))
  check('...nor timed intervals before a base', stop(tick, 3, 'Treadmill Intervals') === 'health' && stop({ ...tick, training_base_weeks: 4 }, 3, 'Treadmill Intervals') === null)
  check('no circuit or class station is a jump with a tick', stationBarred('Jump Rope', tick) === 'health' && stationBarred('Jump Rope', person(FRANK)) === null)
  // HIS 28 NOV RULING: the hard stops are pain, injuries, load ceilings and pregnancy. A tick advises.
  const jump = getExerciseEntry('Box Jumps')!
  check('HIS OWN PICK of a jump is allowed, with the plan\'s existing sentence said', swapHardStop(jump, tick, [], '2026-09-28') === null && getExerciseCompatibilityWarnings(jump, tick).includes('No jump training with a health condition on your profile.') && getExerciseCompatibilityWarnings(jump, person(FRANK)).length === 0)
  const design = (p: UserProfile, jumpsAsked: boolean) => quiet(() => designForProfile({ profile: p, exclusions: [], date: '2026-09-28', planned: null, minutes: 20, kit: null, noGym: true, profileAllows: () => false, format: 'circuit', stations: 6, jumpsAsked })).items.map(i => i.exercise ?? i.cardio ?? '')
  check('a home circuit he asks to jump in holds a landing move without a tick and none with it', design(person(FRANK), true).some(n => isImpactMove({ name: n })) && !design(tick, true).some(n => isImpactMove({ name: n })), [design(person(FRANK), true), design(tick, true)])
}

// ---------------------------------------------------------------------------
console.log('\n2. Bodyweight moves start where the person is')
const DAN = person({ weight_kg: 130, height_cm: 180, age: 40, training_experience: 'beginner', equipment_access: 'bodyweight', fitness_goal: 'fat_loss', training_days: THREE })
const NIA = person({ gender: 'female', weight_kg: 66, height_cm: 168, training_experience: 'beginner', equipment_access: 'bodyweight', training_days: THREE })
const BEN = person({ training_experience: 'beginner', equipment_access: 'bodyweight', training_days: THREE })
const FIT = person({ equipment_access: 'bodyweight', training_days: THREE })
check('who starts where: heavy beginner supported; beginner, heavy novice and heavy trained learning; a trained lifter as before',
  firstBlockStart(DAN) === 'supported' && firstBlockStart(person({ training_experience: 'beginner', age: 62 })) === 'learning' && firstBlockStart(BEN) === 'learning'
  && firstBlockStart(person({ training_experience: 'novice', weight_kg: 98 })) === 'learning' && firstBlockStart(FIT) === null && firstBlockStart(person({ weight_kg: 115 })) === 'learning')
const pushUps = (m: MesocycleWeek[], block: number) => [...new Set(rows(m).filter(r => r.w.block_number === block && /Push-Ups/.test(r.e.name) && work(r)).map(r => r.e.name))]
const dan = build(DAN, 'dan'), nia = build(NIA, 'nia'), ben = build(BEN, 'ben'), fit = build(FIT, 'fit')
const RUNG = ['Wall Push-Ups', 'Incline Push-Ups', 'Knee Push-Ups', 'Push-Ups']
// The hardest version each block holds, as its rung.
const hardest = (m: MesocycleWeek[]) => [1, 2, 3, 4].map(b => Math.max(...pushUps(m, b).map(n => RUNG.indexOf(n)))).join(' > ')
check('130 kg beginner: the wall, then incline, then knees, and no further by the plan alone', hardest(dan) === '0 > 1 > 2 > 2' && pushUps(dan, 1).join() === 'Wall Push-Ups', [1, 2, 3, 4].map(b => pushUps(dan, b)))
check('a beginner man: incline and knee first, the floor from his third block', hardest(ben) === '2 > 2 > 3 > 3' && !rows(ben).some(r => r.e.name === 'Wall Push-Ups'), [1, 2, 3, 4].map(b => pushUps(ben, b)))
check('a beginner woman stays off the floor push-up until her log says more', hardest(nia) === '2 > 2 > 2 > 2', [1, 2, 3, 4].map(b => pushUps(nia, b)))
check('a trained man is never sent to the wall, and presses the floor from week 1', !rows(fit).some(r => /Wall Push/.test(r.e.name)) && rows(fit).some(r => r.w.week_number === 1 && /Push-Ups/.test(r.e.name) && !/Incline|Knee/.test(r.e.name)))
const HARD = /Pike|Decline|Archer|Step-Down|Single-Leg RDL|Bulgarian|Pull-Ups|Table Row|Shoulder Taps/
check('none of the moves he could not do, in any week (all in a trained man\'s)', !rows(dan).some(r => HARD.test(r.e.name)) && rows(fit).some(r => HARD.test(r.e.name)), rows(dan).filter(r => HARD.test(r.e.name)).map(r => r.e.name).slice(0, 4))
const LUNGES = /Lunge|Single-Leg RDL|Single-Leg Dumbbell RDL|Bulgarian|Step-Down/
const gymBeginner = SEEDS.map(s => build(person({ training_experience: 'beginner', training_days: THREE }), `gym|${s}`))
check('a beginner\'s first block holds no lunge or one-leg work, and later blocks do', gymBeginner.every(m => !rows(m).some(r => r.w.block_number === 1 && LUNGES.test(r.e.name))) && gymBeginner.some(m => rows(m).some(r => (r.w.block_number ?? 1) > 1 && LUNGES.test(r.e.name))))
{
  // (Pregnant: the lying bridge is out, so her style's only no-kit hinge was a single-leg one.)
  const kim = build(person({ gender: 'female', weight_kg: 66, health_conditions: ['pregnancy'], training_experience: 'beginner', equipment_access: 'bodyweight', training_style: 'combat', training_days: THREE }), 'kim')
  check('a no-kit fighter new to training still hinges every week, on two feet first', kim.length === 16 && kim.every(w => rows([w]).some(r => work(r) && r.x.movement_pattern === 'hip_hinge')) && !rows(kim).some(r => r.w.block_number === 1 && /Single-Leg/.test(r.e.name)))
}
check('lunges open in the second block for a beginner and the third for a heavy one; one-leg work never does for him', tooHardYet(BEN, { name: 'Walking Lunges' }) && !tooHardYet(BEN, { name: 'Walking Lunges' }, 1) && tooHardYet(DAN, { name: 'Walking Lunges' }, 1) && !tooHardYet(DAN, { name: 'Walking Lunges' }, 2) && tooHardYet(DAN, { name: 'Bulgarian Split Squats' }, 3) && !tooHardYet(BEN, { name: 'Bulgarian Split Squats' }, 1))
check('the version before stays for a second push that day, the one before that goes', !tooEasyNow(BEN, 'Incline Push-Ups', 1) && tooEasyNow(BEN, 'Incline Push-Ups', 2) && !tooEasyNow(FIT, 'Incline Push-Ups', 3))
check('the rungs are capped by the plan (2) and the swap list is the first block\'s', pushRung(DAN, 9) === 2 && pushRung(NIA, 9) === 2 && pushRung(BEN, 9) === 3 && pushRung({ ...BEN, age: 62 }, 9) === 2 && tooHardYet(BEN, { name: 'Push-Ups' }) && !tooHardYet(BEN, { name: 'Push-Ups' }, 2) && tooHardYet(DAN, { name: 'Incline Push-Ups' }))
{
  const jump = quiet(() => designForProfile({ profile: DAN, exclusions: [], date: '2026-09-28', planned: { focus: 'Push', exercises: ['Barbell Bench Press'] }, minutes: 30, kit: null, noGym: true, profileAllows: () => false, format: 'strength' })).items.map(i => i.exercise)
  check('a home workout designed for him starts on the wall too', jump.includes('Wall Push-Ups') && !jump.some(n => n && tooHardYet(DAN, { name: n })), jump)
}

console.log('\n2b. The empty bar is not a light beginner\'s')
const MIA = person({ gender: 'female', age: 25, weight_kg: 50, height_cm: 160, training_experience: 'beginner', training_days: THREE })
{
  const bench = getExerciseEntry('Barbell Bench Press')!
  check('the bar is over her estimate, not over an 80 kg man\'s, and never asked of a novice', barTooHeavyFor(bench, MIA) && !barTooHeavyFor(bench, person({ training_experience: 'beginner' })) && !barTooHeavyFor(bench, { ...MIA, training_experience: 'novice' }))
  const bad = SEEDS.flatMap(s => rows(build(MIA, `mia|${s}`)).filter(r => work(r) && r.w.block_number === 1 && !r.w.is_deload && r.x.equipment.includes('barbell') && quiet(() => prescribeLoad(r.x, MIA, { targetRpeLabel: 'RPE 6-7', repRangeLabel: '12-15' })).hold === 'floor').map(r => r.e.name))
  check('no lift in her first block sits on an empty bar above her own estimate', bad.length === 0, [...new Set(bad)])
  const patterns = new Set(rows(build(MIA, 'mia|a')).filter(work).map(r => r.x.movement_pattern))
  check('and she still squats, hinges, presses and rows', ['knee_dominant', 'hip_hinge', 'horizontal_push', 'horizontal_pull'].every(x => patterns.has(x as never)), [...patterns])
}

console.log('\n2c. Every week holds a push')
{
  const isPush = (r: ReturnType<typeof rows>[number]) => work(r) && /push/.test(r.x.movement_pattern)
  const lost: string[] = []; let plans = 0
  for (const equipment_access of ['bodyweight', 'minimalist', 'full_gym']) for (const injuries of [['wrists'], ['shoulders'], ['elbows', 'wrists'], ['shoulders', 'elbows', 'wrists'], ['lower_back', 'wrists']]) for (const training_experience of ['beginner', 'advanced']) {
    const m = build(person({ equipment_access, injuries, training_experience, training_days: on('Monday', 'Thursday'), session_duration_preference: '20-30' }), `push|${equipment_access}|${injuries}|${training_experience}`)
    plans++
    for (const w of m) if (!rows([w]).some(isPush)) lost.push(`${equipment_access} ${injuries} ${training_experience} w${w.week_number}`)
  }
  check(`no week without one, ${plans} plans over sore wrists, elbows and shoulders and three kits`, lost.length === 0, lost.slice(0, 5))
  const priya = person({ gender: 'female', weight_kg: 70, training_experience: 'beginner', equipment_access: 'bodyweight', injuries: ['wrists'], training_days: on('Monday', 'Thursday'), session_duration_preference: '20-30' })
  const pool = (p: UserProfile) => getConstrainedPool(p).map(e => e.name)
  check('sore wrists and no kit press on straight wrists', pool(priya).includes('Incline Push-Ups (Fists)') && rows(build(priya, 'priya')).some(r => /Fists/.test(r.e.name)))
  check('...and nobody else is offered them: no wrist flag, or a press the kit already gives', !pool({ ...priya, injuries: [] } as UserProfile).some(n => (FIST_LADDER as readonly string[]).includes(n)) && !pool({ ...priya, equipment_access: 'full_gym', injuries: ['wrists'] } as UserProfile).some(n => (FIST_LADDER as readonly string[]).includes(n) || n === LAST_PUSH))
  check('the still squeeze is the last resort alone (a sore shoulder, no kit)', pool({ ...priya, injuries: ['shoulders'] } as UserProfile).includes(LAST_PUSH) && !pool(priya).includes(LAST_PUSH))
}

// ---------------------------------------------------------------------------
console.log('\n3. Hard cardio in loading weeks, never only in the lighter one')
{
  const leo = build(person(LEO), 'leo')
  check('two cardio days: every loading week holds a hard interval session, no lighter week holds one', leo.every(w => (hardCardio(w).length > 0) === !w.is_deload), leo.map(w => hardCardio(w).length))
  const hardDays = (w: MesocycleWeek) => w.days.filter(d => isHeavyLegDay(d, !!w.is_deload) || cardioOf(d).some(c => (c.targetRpe ?? 0) >= HARD_SESSION_RPE)).map(d => d.day)
  check('...and no week passes three hard days, or puts two in a row that his leg days did not', leo.every(w => hardDays(w).length <= 3 && hardDays(w).length === w.days.filter(d => isHeavyLegDay(d, !!w.is_deload)).length))
  const wk2 = leo[1], host = wk2.days.find(d => d.recommendedCardio && (d.recommendedCardio.targetRpe ?? 0) >= 7)
  check('the rounds sit on a leg day as a session of their own, and the cardio day is named for what it is', !!host && isHeavyLegDay(host) && host.recommendedCardio!.timing === 'independent_session' && /rounds of \d+s hard/.test(host.recommendedCardio!.activity) && wk2.days.every(d => d.plannedActivity == null || d.focus === d.plannedActivity.activity))
  const lossy: string[] = []
  for (const goal of ['fat_loss', 'conditioning', 'hypertrophy']) for (const n of [1, 2, 3]) for (const lvl of ['beginner', 'advanced']) {
    const m = build(person({ fitness_goal: goal, cardio_days_per_week: n, conditioning_preference: 'love', training_experience: lvl, training_days: on('Monday', 'Tuesday', 'Wednesday', 'Friday', 'Saturday') }), `c|${goal}${n}${lvl}`)
    if (m.some(w => w.is_deload && hardCardio(w).length > 0) || !m.some(w => !w.is_deload && hardCardio(w).length > 0)) lossy.push(`${goal} ${n} ${lvl}`)
  }
  check('eighteen more people with one to three cardio days: the same', lossy.length === 0, lossy)
  // Two hard classes a week: the sport is the hard work, nothing is stacked on the legs.
  const legs = (day: string): WorkoutDay => ({ day, focus: 'Legs', exercises: [{ name: 'Barbell Squats', sets: 4, reps: '8-10', tier: 'tier_1_primary' } as unknown as Exercise], is_scheduled: true }) as WorkoutDay
  const ints = { day: 'Tuesday', focus: 'Cardio intervals', exercises: [], is_scheduled: true, plannedActivity: { activity: 'Cardio intervals', duration: 20, targetRpe: 8, rounds: { rounds: 8, workSeconds: 30, restSeconds: 60 }, reason: '' } } as unknown as WorkoutDay
  const week = [legs('Monday'), ints, legs('Thursday')]
  const kept = (acts: UserProfile['concurrent_activities'], deload = false) => withIntervalsKept(week, withinHardDayBudget(week, acts, deload), acts, deload).filter(d => (d.recommendedCardio?.targetRpe ?? 0) >= 7).length
  const cls = (...days: string[]) => [{ name: 'Boxing', intensity: 0.8, days, timeOfDay: 'evening' }] as unknown as UserProfile['concurrent_activities']
  check('stacked on the legs with no sport; never with two hard classes, never in a deload, never on a class day', kept([]) === 1 && kept(cls('Wednesday', 'Saturday')) === 0 && kept([], true) === 0 && hardSportDays(cls('Monday')).size === 1
    && withIntervalsKept(week, withinHardDayBudget(week, cls('Monday')), cls('Monday')).find(d => d.day === 'Monday')!.recommendedCardio === undefined)
}

{
  // THE LEG DAY KEEPS ITS OPTIONAL CLOSE-OUT when the rounds move onto it, and the week gains no session (measured on the
  // 9,216-plan score run: a 90-120 minute leg day had come down to 40 minutes, and four conditioning days became five).
  const p = person({ fitness_goal: 'fat_loss', conditioning_preference: 'love', training_experience: 'advanced', equipment_access: 'bodyweight', session_duration_preference: '90+', training_days: on('Monday', 'Tuesday', 'Thursday', 'Friday') })
  const w = build(p, 'long-leg-day')[1]
  const host = w.days.find(d => d.recommendedCardio?.timing === 'independent_session' && (d.recommendedCardio.targetRpe ?? 0) >= 7)
  check('fixture: the rounds moved onto a leg day', !!host && isHeavyLegDay(host), w.days.map(d => [d.day, d.recommendedCardio?.activity]))
  check('...which keeps its optional mobility and reaches the ninety minutes asked for', !!host?.mobilityFiller?.is_filler && estimateDaySeconds(host!) >= 90 * 60 * 0.95, host && [host.mobilityFiller, Math.round(estimateDaySeconds(host) / 60)])
  const required = w.days.filter(d => d.exercises.length > 0 && d.recommendedCardio && !d.recommendedCardio.is_filler)
  check('...and the training days still ask for two conditioning sessions, not three', required.length <= 2, required.map(d => [d.day, d.recommendedCardio!.activity]))
}

console.log('\n3b. A new runner\'s ladder stands alone')
{
  const longOnes = (m: MesocycleWeek[]) => m.flatMap(w => w.days.filter(d => /optional cardio/i.test(d.focus) && d.recommendedCardio).map(d => `w${w.week_number} ${d.recommendedCardio!.duration}`))
  const NED = { fitness_goal: 'conditioning', conditioning_preference: 'love' }
  const ned = build(person({ ...NED, running_goal: '10k' }), 'ned'), same = build(person(NED), 'ned')
  check('fixture: without the running goal his rest days hold long optional sessions', longOnes(same).length > 0)
  check('on the walk-run ladder there are none, and he still runs', longOnes(ned).length === 0 && ned.every(w => w.days.some(d => d.plannedActivity?.activity === 'Walk-run' || d.plannedActivity?.activity === 'Run')), longOnes(ned).slice(0, 3))
}

console.log('\n3c. Seven chosen days are six and a rest day')
{
  const seven = person({ training_days: on(...ALL) })
  for (const [label, p, rest] of [['no sport', seven, 'Sunday'], ['a Sunday match', { ...seven, recovery_capacity: 'high', concurrent_activities: [{ name: 'Football', intensity: 0.8, days: ['Sunday'], timeOfDay: 'morning' }] } as unknown as UserProfile, 'Wednesday'], ['two cardio days', person({ training_days: on(...ALL), cardio_days_per_week: 2 }), 'Sunday'], ['low goal: full-body beginner', person({ training_days: on(...ALL), training_experience: 'beginner' }), 'Sunday']] as [string, UserProfile, string][]) {
    const m = build(p, `seven|${label}`)
    const trained = (w: MesocycleWeek) => w.days.filter(d => d.exercises.length > 0 || d.plannedActivity).map(d => d.day)
    check(`${label}: six sessions in every week and ${rest} rests, the day the screen names`, restDayForSeven(p) === rest && m.length === 16 && m.every(w => trained(w).length === 6 && !trained(w).includes(rest)), m.map(w => trained(w).length))
  }
  check('six chosen days are left alone, a runner\'s own rest day stands, and low recovery keeps its four', restDayForSeven(person({ training_days: on(...ALL.slice(0, 6)) })) === null && restDayForSeven(person({ training_days: on(...ALL), running_goal: '5k' })) === null && daysDroppedForRecovery(person({ training_days: on(...ALL), recovery_capacity: 'low' })).length === 3)
}

// The swap road prices its later weeks by the same step (mesocycle-edit.ts ownHistory).
async function swapRoad() {
  console.log('\n4. A swap made with a tick climbs by the same step')
  const p = person({ ...TOM, health_conditions: ['high_blood_pressure'] })
  const m = build(p, 'tom|a')
  let steps = 0; const over: string[] = []
  for (const day of m[0].days) for (const [i, e] of day.exercises.entries()) {
    const x = getExerciseEntry(e.name)
    if (!x || x.mechanics_tier !== 'tier2_compound' || typeof e.suggested_load_kg !== 'number') continue
    const to = getReplacementCandidates(e.name, p, []).map(c => c.exercise).find(c => c.equipment.includes('barbell') && c.mechanics_tier !== 'primer')
    if (!to) continue
    const log = console.log, warn = console.warn; console.log = () => {}; console.warn = () => {}
    const next = await swapExerciseInMesocycle({ mesocycle: m, profile: p, currentWeekNumber: 1, dayName: day.day, exIndex: i, newExercise: to, scope: 'permanent' }).finally(() => { console.log = log; console.warn = warn })
    const kg = [1, 2, 3].map(w => next[w - 1].days.find(d => d.day === day.day)?.exercises.find(q => q.name === to.name)?.suggested_load_kg)
    for (const k of [1, 2]) if (typeof kg[k] === 'number' && typeof kg[k - 1] === 'number') { steps++; if (kg[k]! - kg[k - 1]! > printedWeeklyStepKg(to, categorize(to), kg[k - 1]!) + 0.01) over.push(`${to.name} ${kg}`) }
  }
  check(`no swapped-in bar lift jumps a week (${steps} steps)`, steps >= 4 && over.length === 0, over)
}
swapRoad().then(() => {
  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
})
