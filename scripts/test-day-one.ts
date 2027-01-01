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
import { generateExercisePlan, generateMesocycle, setRandomSource, resetRandomSource, getConstrainedPool, getExerciseCompatibilityWarnings, barTooHeavyFor, daysDroppedForRecovery, pullHeavyIsPrescribed, restDayForSeven, phaseSequenceFor, repRangeForIncomingExercise } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { isImpactMove, HEALTH_REP_FLOOR, healthRepFloor } from '../src/lib/health-training'
import { HEALTH_NOT_READ, CARDIO_BASE_WEEKS, easyCardioOnly } from '../src/lib/health-conditions'
import { firstBlockStart, ladderReps, pushRung, tooEasyNow, tooHardYet, FIST_LADDER, LAST_PUSH } from '../src/lib/first-block'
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
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import { rebuildFromCurrentWeek } from '../src/lib/plan-invalidation'
import { holdHardStops } from '../src/lib/smart-blocks-stops'
import { planSessionKindToday } from '../src/lib/session-kind'
import { resolveExerciseName } from '../src/lib/set-parse'
import { entryByPlainName } from '../src/lib/exercise-db'
import { resolveAdditionAnywhere } from '../src/lib/exercise-add-candidates'
import { noteTrainingHistory, provenMovesOf } from '../src/lib/training-base'
import { cardioDaysAnswerLines } from '../src/lib/cardio-days-advice'
import type { PlanEditContext } from '../src/lib/plan-adaptations'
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
  coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate', created_at: '2026-09-07T08:00:00.000Z',
  fitness_goal: 'hypertrophy', training_experience: 'intermediate', equipment_access: 'full_gym', training_style: 'hybrid', injuries: [], health_conditions: [],
  session_duration_preference: '45-60', training_days: FOUR, ...over,
}) as unknown as UserProfile
const unbuilt: string[] = []
const build = (p: UserProfile, seed: string): MesocycleWeek[] => quiet(() => {
  setRandomSource(seededRngFromKey(seed))
  // (A plan that cannot be built is COUNTED, not hidden: most checks below are true of an empty list, so the last check of
  // the run fails on any person whose plan crashed or came back short.)
  try { const m = generateMesocycle(p, generateExercisePlan(p, []).plan); if (m.length !== 16) unbuilt.push(`${seed}: ${m.length} weeks`); return m } catch (e) { unbuilt.push(`${seed}: ${String(e).slice(0, 80)}`); return [] } finally { resetRandomSource() }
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
  // (On the no-kit version of him: a full-gym plan opens on a bike or rower whoever he is, so it can prove nothing.)
  const home = build({ ...p, equipment_access: 'bodyweight' } as UserProfile, 'home-warm')
  check(`${label}: the no-kit warm-up opens on the low-impact twin`, home.length === 16 && home.every(w => w.days.every(d => !(d.warmup?.general ?? []).some(g => /jump|high knees/i.test(g.name)))))
}
check('fixture: the same no-kit man without a tick opens on a jump', build(person({ ...FRANK, equipment_access: 'bodyweight' }), 'home-warm').some(w => w.days.some(d => (d.warmup?.general ?? []).some(g => /jump/i.test(g.name)))) && /jump/i.test(generalWarmupFor('bodyweight', [], false).name))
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
  // THE STEADY BLOCK NEVER COSTS HER THE LIFTING: the same woman with and without the tick (it had been 28 sets against 40).
  const two = { gender: 'female', weight_kg: 55, height_cm: 162, age: 26, equipment_access: 'minimalist', fitness_goal: 'fat_loss', training_experience: 'beginner', training_style: 'combat', injuries: ['lower_back'], recovery_capacity: 'high', conditioning_preference: 'love', enjoyed_training: ['hiit'], training_days: on('Monday', 'Thursday') }
  const sets = (over: object) => SEEDS.map(s => { const ms = build(person({ ...two, ...over }), `lifts|${s}`).filter(w => !w.is_deload); return ms.flatMap(w => w.days.flatMap(d => d.exercises)).filter(e => e.tier !== 'tier_0_primer').reduce((n, e) => n + e.sets, 0) / ms.length })
  const without = sets({}), withTick = sets({ health_conditions: ['high_blood_pressure'] })
  check('a tick costs a two-day beginner no more than five sets of lifting a week', withTick.every((n, i) => n >= without[i] - 5), { without, withTick })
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
  check('a jump he swapped in or added himself stays through a rebuild, tick or not; one the plan chose does not, and an injury or a pregnancy takes his off', hisOwnPick({ swapped_for: 'Leg Swings' }, 'health') && hisOwnPick({ added_by_person: true }, 'health') && !hisOwnPick({}, 'health') && (['injury', 'pregnancy', 'kit', 'ban'] as const).every(why => !hisOwnPick({ swapped_for: 'Leg Swings', added_by_person: true }, why)))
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
check('who starts where: heavy beginner supported; beginner and heavy novice learning; a trained lifter as before, whatever he weighs',
  firstBlockStart(DAN) === 'supported' && firstBlockStart(person({ training_experience: 'beginner', age: 62 })) === 'learning' && firstBlockStart(BEN) === 'learning'
  && firstBlockStart(person({ training_experience: 'novice', weight_kg: 98 })) === 'learning' && firstBlockStart(FIT) === null && firstBlockStart(person({ weight_kg: 130 })) === null && firstBlockStart(person({ weight_kg: 130, training_experience: 'advanced' })) === null)
const pushUps = (m: MesocycleWeek[], block: number) => [...new Set(rows(m).filter(r => r.w.block_number === block && /Push-Ups/.test(r.e.name) && !/Pike/.test(r.e.name) && work(r)).map(r => r.e.name))]
const dan = build(DAN, 'dan'), nia = build(NIA, 'nia'), ben = build(BEN, 'ben'), fit = build(FIT, 'fit')
const RUNG = ['Wall Push-Ups', 'Incline Push-Ups', 'Knee Push-Ups', 'Push-Ups']
// The hardest version each block holds, as its rung.
const hardest = (m: MesocycleWeek[]) => [1, 2, 3, 4].map(b => Math.max(...pushUps(m, b).map(n => RUNG.indexOf(n)))).join(' > ')
check('130 kg beginner: the wall, then incline, then knees, and no further by the plan alone', hardest(dan) === '0 > 1 > 2 > 2' && pushUps(dan, 1).join() === 'Wall Push-Ups', [1, 2, 3, 4].map(b => pushUps(dan, b)))
check('a beginner man: incline, then knees, the floor from his third block', hardest(ben) === '1 > 2 > 3 > 3' && !rows(ben).some(r => r.e.name === 'Wall Push-Ups'), [1, 2, 3, 4].map(b => pushUps(ben, b)))
check('a beginner woman stays off the floor push-up until her log says more', hardest(nia) === '1 > 2 > 2 > 2', [1, 2, 3, 4].map(b => pushUps(nia, b)))
check('a trained man is never sent to the wall, and presses the floor from week 1', !rows(fit).some(r => /Wall Push/.test(r.e.name)) && rows(fit).some(r => r.w.week_number === 1 && /Push-Ups/.test(r.e.name) && !/Incline|Knee/.test(r.e.name)))
const HARD = /Pike Push-Ups$|Decline|Archer|Step-Down|Single-Leg RDL|Bulgarian|Pull-Ups|Table Row|Shoulder Taps/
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

const MIA_LIKE = person({ gender: 'female', age: 26, height_cm: 162, weight_kg: 52, training_experience: 'beginner', equipment_access: 'home_gym', training_days: THREE })
console.log('\n2d. Nobody starts worse off than before wave 1 (the independent review, 25 Dec 2026)')
{
  const loads = (m: MesocycleWeek[], week: number, re: RegExp) => rows(m).filter(r => r.w.week_number === week && re.test(r.e.name)).map(r => ({ n: r.e.name, kg: r.e.suggested_load_kg ?? 0 }))
  // THE BAR COMES BACK. A 52 kg woman with a home gym squatted 2 to 4 kg for sixteen weeks once the bar was taken away.
  for (const kg of [48, 52, 56]) {
    const small = person({ gender: 'female', age: 26, height_cm: 162, weight_kg: kg, training_experience: 'beginner', equipment_access: 'home_gym', training_days: THREE })
    const ms = SEEDS.map(s => build(small, `small${kg}|${s}`))
    const held = ms.flatMap(m => rows(m).filter(r => r.w.block_number === 1 && !r.w.is_deload && /Goblet|Dumbbell Front Squat/.test(r.e.name)).map(r => (r.e.suggested_load_kg ?? 0) * (/Front/.test(r.e.name) ? 2 : 1)))
    check(`${kg} kg beginner: her first block's held squats are 6 kg or more in all, never a 2 to 4 kg toy`, held.length > 0 && held.every(k => k >= 6), held)
    check(`...and she squats the bar, 20 kg or more, from her second block on`, ms.every(m => [6, 10, 14].every(w => loads(m, w, /^Barbell Squats$/).some(x => x.kg >= 20))) && ms.every(m => loads(m, 2, /^Barbell Squats$/).length === 0), ms.map(m => [2, 6, 10, 14].map(w => loads(m, w, /Squat/).map(x => `${x.n} ${x.kg}`))))
  }
  // A ROW OR A HINGE THAT STANDS IN FOR THE BAR IS A WORKING LOAD TOO: 4 kg a hand rowed, 6 kg hinged, never 2, and never over her estimate.
  {
    const mini = { ...MIA_LIKE, equipment_access: 'minimalist' } as UserProfile
    const first = (p: UserProfile, re: RegExp) => SEEDS.flatMap(s => rows(build(p, `hand|${p.equipment_access}|${s}`)).filter(r => r.w.week_number <= 3 && re.test(r.e.name)).map(r => ({ n: r.e.name, kg: r.e.suggested_load_kg ?? 0 })))
    const rowed = [...first(MIA_LIKE, /Dumbbell Rows?$|Chest-Supported Row|Kettlebell Row/), ...first(mini, /Dumbbell Rows?$|Kettlebell Row/)]
    check('52 kg beginner: a hand-weight row opens at 4 kg a hand or more', rowed.length > 0 && rowed.every(x => x.kg >= 4), rowed)
    const hinged = first(mini, /^Kettlebell Deadlift$/)
    check('...and a kettlebell deadlift at 6 kg or more', hinged.length > 0 && hinged.every(x => x.kg >= 6), hinged)
    // THE FIRST BLOCK'S 2 KG IS NOT CARRIED FOR THE WHOLE PLAN: the smallest step doubles it, so nothing else would ever move it.
    const later = SEEDS.flatMap(s => rows(build({ ...mini, weight_kg: 55 } as UserProfile, `later|${s}`)).filter(r => !r.w.is_deload && r.w.week_number >= 5 && /^Dumbbell (Floor|Bench|Shoulder) Press$/.test(r.e.name)).map(r => ({ w: r.w.week_number, n: r.e.name, kg: r.e.suggested_load_kg ?? 0 })))
    check('...and she presses 4 kg a hand or more from her second block on', later.length > 0 && later.every(x => x.kg >= 4), later.filter(x => x.kg < 4).slice(0, 5))
    const goblet = SEEDS.flatMap(s => rows(build(mini, `gob|${s}`)).filter(r => !r.w.is_deload && r.w.block_number === 2 && r.e.name === 'Goblet Squats').map(r => r.e.suggested_load_kg ?? 0))
    check('...and with dumbbells only, a goblet squat of 8 kg or more from her second block', goblet.length > 0 && goblet.every(k => k >= 8), goblet)
    const test = (p: UserProfile, n: string, week: boolean) => prescribeLoad(getExerciseEntry(n)!, p, { targetRpeLabel: 'RPE 6-7', repRangeLabel: '15-17', isCalibrationWeek: week }).starting_weight_kg ?? 0
    check('...never over her estimate, and not for a lifter of 62', ['Dumbbell Rows', 'Kettlebell Deadlift', 'Romanian Deadlifts'].every(n => test(mini, n, true) <= test(mini, n, false))
      && test({ ...mini, age: 62 } as UserProfile, 'Dumbbell Rows', true) < 4, { row62: test({ ...mini, age: 62 } as UserProfile, 'Dumbbell Rows', true) })
  }
  const squat = getExerciseEntry('Barbell Squats')!, bench = getExerciseEntry('Barbell Bench Press')!
  const S52 = { ...MIA_LIKE } as UserProfile
  check('the bar is asked at the block\'s own reps with the climb by then: too heavy in block 1, hers in block 2; the bench never by the plan alone', barTooHeavyFor(squat, S52) && !barTooHeavyFor(squat, S52, 1) && barTooHeavyFor(bench, S52, 3))
  check('...and never once she has logged it', !barTooHeavyFor(squat, { ...S52, proven_moves: ['Barbell Squats'] }))
  // THE SPLIT AND THE PRESSING DAY.
  const pushDay = (m: MesocycleWeek[]) => m.every(w => w.days.some(d => /Push|Chest/.test(d.focus)))
  const legDays = (m: MesocycleWeek[]) => Math.max(...m.map(w => w.days.filter(d => /Squat|Legs/.test(d.focus)).length))
  const sets = (w: MesocycleWeek, re: RegExp) => rows([w]).filter(r => work(r) && re.test(r.x.movement_pattern)).reduce((n, r) => n + r.e.sets, 0)
  for (const [label, over] of [['80 kg beginner', { training_experience: 'beginner' }], ['130 kg beginner', { training_experience: 'beginner', weight_kg: 130 }], ['97 kg novice', { training_experience: 'novice', weight_kg: 97 }]] as [string, Record<string, unknown>][]) for (const training_style of ['hybrid', 'functional', 'bodybuilding']) {
    const m = build(person({ equipment_access: 'bodyweight', training_style, ...over }), `split|${label}|${training_style}`)
    const low = m.filter(w => !w.is_deload).filter(w => { const ps = sets(w, /push/), pl = sets(w, /pull/); return ps === 0 || ps / pl < 0.55 })
    check(`no kit, 4 days, ${training_style}, ${label}: a pressing day every week, one leg day, an overhead push, and pushing never under half of pulling`, pushDay(m) && legDays(m) <= 1 && m.every(w => sets(w, /vertical_push/) > 0) && low.length === 0, [m[1].days.map(d => d.focus), legDays(m), low.map(w => [w.week_number, sets(w, /push/), sets(w, /pull/)])])
  }
  {
    // A combat-style pool tags no knee push-up: one press by STYLE is not one press by injury, for the generator or the scorer.
    const fighter = person({ equipment_access: 'bodyweight', training_style: 'combat', training_experience: 'beginner' })
    check('a no-kit fighter new to training is not read as a man an injury left one press', !pullHeavyIsPrescribed(fighter))
    const wristy = person({ equipment_access: 'bodyweight', injuries: ['wrists'], training_experience: 'novice', training_days: THREE })
    check('two push-ups on the fists are one press, so the week\'s rows are not cut to match it', [0, 1].every(() => pullHeavyIsPrescribed(wristy)) && pullHeavyIsPrescribed({ ...wristy, training_experience: 'advanced' } as UserProfile))
    const m = build(wristy, 'wristy')
    check('...because no pool ever holds two of them, logged ones included', (['beginner', 'novice', 'advanced'] as const).every(l => [[], [...FIST_LADDER]].every(proven_moves => getConstrainedPool({ ...wristy, training_experience: l, proven_moves } as UserProfile).filter(e => (FIST_LADDER as readonly string[]).includes(e.name)).length === 1)))
    const pushesOf = (training_style: string) => [...new Set(rows(build(person({ equipment_access: 'bodyweight', training_style, training_experience: 'beginner', training_days: THREE }), 'same-pushes')).filter(r => r.w.block_number === 1 && work(r) && /Push-Ups$/.test(r.e.name)).map(r => r.e.name))].sort().join()
    check('...and a fighter presses the same push-up versions as anyone else with no kit', pushesOf('combat') === pushesOf('hybrid') && pushesOf('combat') === 'Incline Push-Ups', [pushesOf('combat'), pushesOf('hybrid')])
    check('...and each of the three days keeps a full row', m.filter(w => !w.is_deload).every(w => rows([w]).filter(r => work(r) && /pull/.test(r.x.movement_pattern)).every(r => r.e.sets >= 3)))
  }
  // PULL-UPS.
  const pulls = (m: MesocycleWeek[]) => m.filter(w => rows([w]).some(r => /^(Pull-Ups|Chin-Ups)$/.test(r.e.name))).length
  check('body size never takes the pull-up from an intermediate or advanced lifter (120 kg)', pulls(build(person({ weight_kg: 120, height_cm: 180, training_experience: 'advanced' }), 'adv120')) === 16 && !tooHardYet(person({ weight_kg: 130 }), { name: 'Pull-Ups' }))
  const heavyNovice = person({ training_experience: 'novice', weight_kg: 98 })
  check('a heavy novice meets the lowering half of one in his third block; a logged one is his at once', tooHardYet(heavyNovice, { name: 'Pull-Up Negatives' }, 1) && !tooHardYet(heavyNovice, { name: 'Pull-Up Negatives' }, 2) && !tooHardYet({ ...heavyNovice, proven_moves: ['Pull-Up Negatives'] }, { name: 'Pull-Up Negatives' }) && !tooHardYet({ ...DAN, proven_moves: ['Pull-Ups'] }, { name: 'Pull-Ups' }))
  // THE EXPLOSIVE PUSH-UP is past every rung.
  check('no plyo push-up for anyone on the ladder, or from a BMI of 35; a lean trained man may', tooHardYet(heavyNovice, { name: 'Plyo Push-Ups' }, 3) && tooHardYet(person({ weight_kg: 115 }), { name: 'Plyo Push-Ups' }) && !tooHardYet(FIT, { name: 'Plyo Push-Ups' }))
}

console.log('\n2e. One thing gets harder at a time')
{
  const LADDER = ['Wall Push-Ups', 'Incline Push-Ups', 'Knee Push-Ups', 'Push-Ups'], FISTS = ['Wall Push-Ups (Fists)', 'Incline Push-Ups (Fists)', 'Push-Ups (Fists)']
  const people: [string, UserProfile, string[]][] = [
    ['beginner man', BEN, LADDER], ['beginner woman', NIA, LADDER], ['beginner of 62', { ...BEN, age: 62 } as UserProfile, LADDER], ['130 kg beginner', DAN, LADDER], ['98 kg novice', person({ training_experience: 'novice', weight_kg: 98, equipment_access: 'bodyweight', training_days: THREE }), LADDER],
    ...(['beginner', 'novice', 'intermediate', 'advanced'] as const).map(l => [`${l} with sore wrists`, person({ training_experience: l, equipment_access: 'bodyweight', injuries: ['wrists'], training_days: THREE }), FISTS] as [string, UserProfile, string[]]),
  ]
  for (const [label, p, ladder] of people) {
    // The hardest rung each loading week, and its reps.
    const steps = build(p, `ladder|${label}`).filter(w => !w.is_deload).map(w => {
      const mine = rows([w]).filter(r => ladder.includes(r.e.name)).map(r => ({ i: ladder.indexOf(r.e.name), low: parseInt(r.e.reps) }))
      const top = Math.max(...mine.map(x => x.i))
      return { w: w.week_number, i: top, low: Math.max(...mine.filter(x => x.i === top).map(x => x.low)) }
    })
    const down = steps.filter((x, k) => k > 0 && x.i < steps[k - 1].i)
    const both = steps.filter((x, k) => k > 0 && x.i > steps[k - 1].i && x.low >= steps[k - 1].low)
    const stuck = steps.filter((x, k) => k >= 5 && steps.slice(k - 5, k).every(y => y.i === x.i) && x.low <= steps[k - 5].low)
    check(`${label}: never down a rung, reps start low on a new one, never six loading weeks with neither moving`, steps.length === 12 && down.length + both.length + stuck.length === 0, steps.map(x => `${x.w}:${x.i}x${x.low}`))
  }
  // (Both ladders: the woman's stops at the knees, so only the other one reaches the floor push-up as his own rung.)
  const expecting = (n: string, b: number) => Math.min(...(['female', 'male'] as const).map(gender => parseInt(ladderReps({ ...BEN, gender, health_conditions: ['pregnancy'] } as UserProfile, n, b, 1) ?? '8')))
  check('...and no version ever goes under the eight reps pregnancy sets', ladderReps(BEN, 'Push-Ups', 0, 1) === '6-8' && ladderReps(BEN, 'Push-Ups', 2, 1) === '6-8' && ['Push-Ups', 'Knee Push-Ups', 'Pull-Up Negatives'].every(n => [0, 1, 2, 3].every(b => expecting(n, b) >= 8)), ['Push-Ups', 'Knee Push-Ups'].map(n => [0, 1, 2, 3].map(b => expecting(n, b))))
  check('lowering from the bar is three to five slow reps, one more a week, six where a health tick sets the floor', ladderReps(FIT, 'Pull-Up Negatives', 2, 1) === '3-5' && ladderReps(FIT, 'Pull-Up Negatives', 2, 3) === '5-7' && ladderReps({ ...FIT, health_conditions: ['diabetes'] } as UserProfile, 'Pull-Up Negatives', 2, 1) === '6-8')
  check('the floor push-up starts at six, a rung kept starts two higher, and nothing passes twenty', ladderReps(BEN, 'Push-Ups', 2, 1) === '6-8' && ladderReps(BEN, 'Push-Ups', 3, 1) === '8-10' && ladderReps(NIA, 'Knee Push-Ups', 1, 3) === '12-14' && ladderReps(NIA, 'Knee Push-Ups', 3, 3) === '16-18' && ladderReps(FIT, 'Push-Ups', 2, 1) === null)
}

{
  // FILLING ONE HOLE IN THE WEEK NEVER OPENS ANOTHER: two days, no kit, half an hour, where one leg lift is all the week can hold.
  const legless = (['hypertrophy', 'functional'] as const).flatMap(goal => ['', 'lower_back'].flatMap(inj => {
    const m = build(person({ gender: 'female', weight_kg: 70, training_experience: 'novice', equipment_access: 'bodyweight', fitness_goal: goal, training_style: 'combat', recovery_capacity: 'low', session_duration_preference: '30-45', injuries: inj ? [inj] : [], training_days: on('Monday', 'Thursday') }), `legs|${goal}|${inj}`)
    return m.filter(w => !w.days.some(d => d.exercises.some(e => e.tier !== 'tier_0_primer' && ['knee_dominant', 'single_leg'].includes(getExerciseEntry(e.name)?.movement_pattern ?? '')))).map(w => `${goal} ${inj} w${w.week_number}`)
  }))
  check('a two-day week with no kit keeps its one leg lift when an overhead push comes in', legless.length === 0, legless.slice(0, 6))
}

console.log('\n2f. A circuit starts where the lifting does')
{
  const big = person({ weight_kg: 130, training_experience: 'beginner', equipment_access: 'bodyweight', enjoyed_training: ['circuits', 'hiit'] })
  const m = build(big, 'big-circuits')
  const st = m.flatMap(w => w.days.flatMap(d => [d.recommendedCardio, d.plannedActivity].flatMap(c => (c?.format?.stations ?? []).map(n => ({ n, b: (w.block_number ?? 1) - 1, w: w.week_number })))))
  check('130 kg beginner: no station is a version his lifting has not reached', st.length > 40 && st.some(x => x.n === 'Wall Push-Ups')
    // Said in names, not by the function that chooses them: off the wall in his first block, the incline no sooner than his second,
    // the knees no sooner than his third, and never a floor push-up, a burpee or a mountain climber on his plan's own word.
    && !st.some(x => x.b < (({ 'Incline Push-Ups': 1, 'Knee Push-Ups': 2, 'Push-Ups': 9, 'Burpees': 9, 'Mountain Climbers': 9 } as Record<string, number>)[x.n] ?? 0)), [...new Set(st.map(x => `${x.b} ${x.n}`))])
  const nov = build(person({ weight_kg: 130, training_experience: 'novice', equipment_access: 'bodyweight', enjoyed_training: ['circuits'] }), 'novice-circuits').filter(w => w.block_number === 1)
    .flatMap(w => w.days.flatMap(d => [d.recommendedCardio, d.plannedActivity].flatMap(c => c?.format?.stations ?? [])))
  check('...nor a 130 kg novice lunging against the clock while his first block still steps up', nov.length > 10 && !nov.some(n => /Lunge/.test(n)), [...new Set(nov)])
  check('...and every format still has three stations or more', m.every(w => w.days.every(d => [d.recommendedCardio, d.plannedActivity].every(c => !c?.format || c.format.stations.length >= 3))))
}

// ---------------------------------------------------------------------------
console.log('\n3. Hard cardio in loading weeks, never only in the lighter one')
{
  const leo = build(person(LEO), 'leo')
  check('two cardio days: every loading week holds a hard interval session, no lighter week holds one', leo.every(w => (hardCardio(w).length > 0) === !w.is_deload), leo.map(w => hardCardio(w).length))
  const hardDays = (w: MesocycleWeek) => w.days.filter(d => isHeavyLegDay(d, !!w.is_deload) || cardioOf(d).some(c => (c.targetRpe ?? 0) >= HARD_SESSION_RPE)).map(d => d.day)
  check('...and no week passes three hard days, or puts two in a row that his leg days did not', leo.every(w => hardDays(w).length <= 3 && hardDays(w).length === w.days.filter(d => isHeavyLegDay(d, !!w.is_deload)).length))
  const wk2 = leo[1], host = wk2.days.find(d => d.recommendedCardio && (d.recommendedCardio.targetRpe ?? 0) >= 7)
  check('the rounds sit on a leg day as its finisher, and the cardio day is named for what it is', !!host && isHeavyLegDay(host) && host.recommendedCardio!.timing === 'post_session' && !host.recommendedCardio!.is_filler && /rounds of \d+s hard/.test(host.recommendedCardio!.activity) && wk2.days.every(d => d.plannedActivity == null || d.focus === d.plannedActivity.activity))
  const lossy: string[] = []
  for (const goal of ['fat_loss', 'conditioning', 'hypertrophy']) for (const n of [1, 2, 3]) for (const lvl of ['beginner', 'advanced']) {
    const m = build(person({ fitness_goal: goal, cardio_days_per_week: n, conditioning_preference: 'love', training_experience: lvl, training_days: on('Monday', 'Tuesday', 'Wednesday', 'Friday', 'Saturday') }), `c|${goal}${n}${lvl}`)
    if (m.length !== 16 || !m.every(w => (hardCardio(w).length > 0) === !w.is_deload)) lossy.push(`${goal} ${n} ${lvl}`)
  }
  check('eighteen more people with one to three cardio days: the same, in every one of their weeks', lossy.length === 0, lossy)
  // Two hard classes a week: the sport is the hard work, nothing is stacked on the legs.
  const legs = (day: string): WorkoutDay => ({ day, focus: 'Legs', exercises: [{ name: 'Barbell Squats', sets: 4, reps: '8-10', rest: '90s', tier: 'tier_1_primary' } as unknown as Exercise], is_scheduled: true }) as WorkoutDay
  const ints = { day: 'Tuesday', focus: 'Cardio intervals', exercises: [], is_scheduled: true, plannedActivity: { activity: 'Cardio intervals', duration: 20, targetRpe: 8, rounds: { rounds: 8, workSeconds: 30, restSeconds: 60 }, reason: '' } } as unknown as WorkoutDay
  const week = [legs('Monday'), ints, legs('Thursday')]
  const kept = (acts: UserProfile['concurrent_activities'], deload = false) => withIntervalsKept(week, withinHardDayBudget(week, acts, deload), acts, deload, 60 * 60).filter(d => (d.recommendedCardio?.targetRpe ?? 0) >= 7).length
  const cls = (...days: string[]) => [{ name: 'Boxing', intensity: 0.8, days, timeOfDay: 'evening' }] as unknown as UserProfile['concurrent_activities']
  check('stacked on the legs with no sport; never with two hard classes, never in a deload, never on a class day', kept([]) === 1 && kept(cls('Wednesday', 'Saturday')) === 0 && kept([], true) === 0 && hardSportDays(cls('Monday')).size === 1
    && withIntervalsKept(week, withinHardDayBudget(week, cls('Monday')), cls('Monday'), false, 60 * 60).find(d => d.day === 'Monday')!.recommendedCardio === undefined)
}

{
  // THE LEG DAY KEEPS ITS OPTIONAL CLOSE-OUT when the rounds move onto it, and the week gains no session (measured on the
  // 9,216-plan score run: a 90-120 minute leg day had come down to 40 minutes, and four conditioning days became five).
  const p = person({ fitness_goal: 'fat_loss', conditioning_preference: 'love', training_experience: 'advanced', equipment_access: 'bodyweight', session_duration_preference: '90+', training_days: on('Monday', 'Tuesday', 'Thursday', 'Friday') })
  const w = build(p, 'long-leg-day')[1]
  const host = w.days.find(d => d.exercises.length > 0 && isHeavyLegDay(d) && (d.recommendedCardio?.targetRpe ?? 0) >= 7)
  check('fixture: the rounds moved onto a leg day', !!host && isHeavyLegDay(host), w.days.map(d => [d.day, d.recommendedCardio?.activity]))
  check('...which keeps its optional mobility and reaches the ninety minutes asked for', !!host?.mobilityFiller?.is_filler && estimateDaySeconds(host!) >= 90 * 60 * 0.95, host && [host.mobilityFiller, Math.round(estimateDaySeconds(host) / 60)])
  const required = w.days.filter(d => d.exercises.length > 0 && d.recommendedCardio && !d.recommendedCardio.is_filler)
  check('...and the training days still ask for two conditioning sessions, not three', required.length <= 2, required.map(d => [d.day, d.recommendedCardio!.activity]))
}

console.log('\n3a. The day\'s required work stays inside the time asked for')
{
  // Everything the day REQUIRES: the lifting, its finisher, and any session set apart that is not optional.
  const CAP: Record<string, number> = { '20-30': 30, '30-45': 45, '45-60': 60, '60-90': 90 }
  const required = (d: WorkoutDay) => dayLengthParts(d).workMinutes + (d.recommendedCardio?.is_filler ? 0 : dayLengthParts(d).separateMinutes)
  const seen = { finisher: 0, optional: 0 }, over: string[] = []
  for (const len of Object.keys(CAP)) for (const lvl of ['beginner', 'intermediate']) for (const n of [4, 5]) for (const injuries of [[], ['lower_back']]) {
    const m = build(person({ fitness_goal: 'fat_loss', cardio_days_per_week: 2, session_duration_preference: len, training_experience: lvl, injuries, training_days: n === 5 ? on('Monday', 'Tuesday', 'Wednesday', 'Friday', 'Saturday') : FOUR }), `cap|${len}|${lvl}|${n}|${injuries}`)
    for (const w of m) for (const d of w.days) {
      const c = d.recommendedCardio
      if (d.exercises.length === 0 || !c || (c.targetRpe ?? 0) < 7) continue
      seen[c.is_filler ? 'optional' : 'finisher']++
      if (required(d) > CAP[len] + 1) over.push(`${len} ${lvl} w${w.week_number} ${d.day} ${required(d)}`)
      if (c.is_filler && !/^Optional/.test(c.reason)) over.push(`unlabelled ${c.reason}`)
    }
  }
  check(`hard rounds on a lifting day fit the time asked for, at every length, or are optional and say so (${seen.finisher} finishers, ${seen.optional} optional)`, seen.finisher > 50 && seen.optional > 50 && over.length === 0, over.slice(0, 5))
  // 20 to 30 minutes is the whole day, whatever the cardio: his HIIT, the goal's own conditioning, a steady block.
  // (28 Dec 2026, the lead's CSCS rule, from the paired mark: losing fat on little everyday movement, the easy walk is due again, a session of
  // its own. This person is lightly active, so only that walk is let past here; the lifting itself, every hard or picked session and every other goal are held as before.)
  const easyWalkDue = (goal: string, d: WorkoutDay) => goal === 'fat_loss' && dayLengthParts(d).workMinutes <= 31 && (d.recommendedCardio?.targetRpe ?? 10) < 7 && !d.recommendedCardio?.format
    // (And the walk is a walk: 26 to 35 minutes as measured, never an hour hung on a twenty-minute day.)
    && dayLengthParts(d).separateMinutes <= 35
  const short: string[] = []; let apart = 0
  for (const goal of ['fat_loss', 'conditioning', 'functional']) for (const enjoyed_training of [[], ['hiit']]) for (const health_conditions of [[], ['high_blood_pressure']]) for (const nd of [on('Monday', 'Thursday'), FOUR]) {
    const m = build(person({ fitness_goal: goal, enjoyed_training, health_conditions, session_duration_preference: '20-30', conditioning_preference: 'love', training_days: nd }), `short|${goal}|${enjoyed_training}|${health_conditions}|${nd.filter(d => d.available).length}`)
    for (const w of m) for (const d of w.days) { if (d.exercises.length === 0) continue; if (d.recommendedCardio && dayLengthParts(d).separateMinutes > 0) apart++; if (required(d) > 31 && !easyWalkDue(goal, d)) short.push(`${goal} w${w.week_number} ${d.day} ${required(d)}`) }
  }
  check(`a 20-30 minute day never asks for more than thirty, a due easy walk aside (${apart} days carry something set apart)`, apart > 20 && short.length === 0, short.slice(0, 5))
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
  for (const [label, p, rest] of [['no sport', seven, 'Sunday'], ['a Sunday match', { ...seven, recovery_capacity: 'high', concurrent_activities: [{ name: 'Football', intensity: 0.8, days: ['Sunday'], timeOfDay: 'morning' }] } as unknown as UserProfile, 'Wednesday'], ['two cardio days', person({ training_days: on(...ALL), cardio_days_per_week: 2 }), 'Sunday'], ['low goal: full-body beginner', person({ training_days: on(...ALL), training_experience: 'beginner' }), 'Sunday'], ['low recovery with three cardio days', person({ training_days: on(...ALL), recovery_capacity: 'low', cardio_days_per_week: 3 }), 'Sunday']] as [string, UserProfile, string][]) {
    const m = build(p, `seven|${label}`)
    const trained = (w: MesocycleWeek) => w.days.filter(d => d.exercises.length > 0 || d.plannedActivity).map(d => d.day)
    check(`${label}: six sessions in every week and ${rest} rests, the day the screen names`, restDayForSeven(p) === rest && m.length === 16 && m.every(w => trained(w).length === 6 && !trained(w).includes(rest)), m.map(w => trained(w).length))
  }
  check('six chosen days are left alone, a runner\'s own rest day stands, and low recovery keeps its four', restDayForSeven(person({ training_days: on(...ALL.slice(0, 6)) })) === null && restDayForSeven(person({ training_days: on(...ALL), running_goal: '5k' })) === null && daysDroppedForRecovery(person({ training_days: on(...ALL), recovery_capacity: 'low' })).length === 3)
}

// THE ROADS A PLAN GOES THROUGH AFTER IT IS MADE (the independent review, 25 Dec 2026).
async function otherRoads() {
  console.log('\n5. The training base reaches every road')
  const AT = '2026-09-07T08:00:00.000Z', TODAY = '2026-11-02'
  const context = (trainingBaseWeeks?: number) => ({ isProtected: () => false, constraints: NO_ACTIVE_ADAPTATIONS, constrainedUntil: null, calendar: { planCreatedAt: AT, today: TODAY, moves: [] }, trainingBaseWeeks }) as unknown as PlanEditContext
  const intervals = (m: MesocycleWeek[], from: number) => rows(m).filter(r => r.w.week_number >= from && r.x?.prescription_type === 'intervals').length
  const mute = async <T>(fn: () => Promise<T>): Promise<T> => { const w = console.warn, l = console.log; console.warn = () => {}; console.log = () => {}; try { return await fn() } finally { console.warn = w; console.log = l } }
  const IVY = person({ id: 'ivy', fitness_goal: 'conditioning', conditioning_preference: 'love', health_conditions: ['high_blood_pressure'], training_days: on('Monday', 'Tuesday', 'Wednesday', 'Friday', 'Saturday') })
  const easy = build(IVY, 'ivy'), based = build({ ...IVY, training_base_weeks: 6 }, 'ivy')
  check('fixture: the same person holds timed intervals with a base and none without', intervals(easy, 1) === 0 && intervals(based, 9) > 5, [intervals(easy, 1), intervals(based, 9)])
  const rebuilt = async (from: MesocycleWeek[], weeks?: number) => (await mute(() => rebuildFromCurrentWeek({ ...IVY, session_duration_preference: '60-90' }, [], from, 9, context(weeks), { seedKey: 'z' }))).mesocycle!
  const earned = await rebuilt(easy, 6), kept = await rebuilt(based, 6), early = await rebuilt(based, 1)
  check('a rebuild after four logged weeks brings the intervals in and keeps them, with no stand-in for "health"', intervals(earned, 9) > 5 && intervals(kept, 9) > 5 && !rows(kept).some(r => r.e.stands_in_for?.reason === 'health'), [intervals(earned, 9), intervals(kept, 9)])
  check('...and one before them still takes the intervals out', intervals(early, 9) === 0, intervals(early, 9))
  const repeat = (w: MesocycleWeek[], p: UserProfile, weeks?: number) => mute(() => holdHardStops(w, wn => wn >= 7, { profile: p, exclusions: [], context: context(weeks), planCreatedAt: AT, today: TODAY, liveWeek: 7 }))
  check('repeating a block reads the base too', intervals(await repeat(based, IVY, 6), 9) === intervals(based, 9) && intervals(await repeat(based, IVY, 0), 9) === 0)
  const heavy = build(person({ id: 'heavy' }), 'heavy')
  const under = (m: MesocycleWeek[]) => rows(m).filter(r => r.w.week_number >= 7 && work(r) && (/^[1-5]-/.test(r.e.reps) || /RPE (8-)?(9|10)/.test(r.e.intensity ?? ''))).length
  const mild = await repeat(heavy, person({ id: 'heavy', health_conditions: ['heart_condition'] }))
  check('a block repeated from before the tick holds no set under six and none above RPE 8', under(heavy) > 0 && under(mild) === 0 && rows(mild).filter(r => r.w.week_number >= 7).length > 50, [under(heavy), under(mild)])
  {
    const heavyWeek = heavy.find(w => rows([w]).some(r => /Barbell Bench Press/.test(r.e.name) && /^[1-5]-/.test(r.e.reps)))
    const slot = heavyWeek && rows([heavyWeek]).find(r => /Barbell Bench Press/.test(r.e.name))
    const ill = person({ id: 'heavy', health_conditions: ['heart_condition'] })
    const to = getExerciseEntry('Incline Barbell Bench Press')!
    const swapped = slot && await mute(() => swapExerciseInMesocycle({ mesocycle: heavy, profile: ill, currentWeekNumber: slot.w.week_number, dayName: slot.d.day, exIndex: slot.d.exercises.indexOf(slot.e), newExercise: to, scope: 'today' }))
    const now = swapped?.[slot!.w.week_number - 1].days.find(d => d.day === slot!.d.day)?.exercises.find(e => e.name === to.name)
    check('a swap into a heavy slot with a tick starts at six reps or more', !!now && parseInt(now.reps) >= 6, now?.reps ?? 'no heavy slot found')
  }
  {
    // A jump he swapped in BEFORE the tick, on a session he placed himself.
    const placed = build(person({ id: 'pl' }), 'placed').map(w => (w.week_number === 10 ? { ...w, days: w.days.map((d, i) => (i === 0 ? { ...d, added_session: true, exercises: d.exercises.map((e, k) => (k === 0 ? { ...e, name: 'Box Jumps', swapped_for: e.name } : e)) } : d)) } : w)) as MesocycleWeek[]
    const now = person({ id: 'pl', health_conditions: ['heart_condition'] })
    const go = (before?: UserProfile) => mute(() => rebuildFromCurrentWeek(now, [], placed, 9, context(), { seedKey: 'pl', before }))
    const has = (r: { mesocycle?: MesocycleWeek[] }) => rows(r.mesocycle!.filter(w => w.week_number === 10)).some(x => x.e.name === 'Box Jumps')
    check('a jump he chose stays on a session he placed, whether he chose it before the tick or after', has(await go(person({ id: 'pl' }))) && has(await go(now)))
  }
  {
    const HAL = person({ running_goal: 'half', running_base_minutes: 45, age: 35 })
    const hardRuns = (over: object) => build({ ...HAL, ...over } as UserProfile, 'hal').flatMap(w => w.days.filter(d => (d.plannedActivity?.targetRpe ?? 0) >= 6))
    const minutes = (over: object) => build({ ...HAL, ...over } as UserProfile, 'hal').flatMap(w => w.days.filter(d => d.plannedActivity)).reduce((n, d) => n + d.plannedActivity!.duration, 0)
    check('a half-marathon runner with a heart condition runs Easy until there is a base, the same minutes', hardRuns({}).length > 8 && hardRuns({ health_conditions: ['heart_condition'] }).length === 0 && hardRuns({ health_conditions: ['heart_condition'], training_base_weeks: 4 }).length > 8 && Math.abs(minutes({}) - minutes({ health_conditions: ['heart_condition'] })) <= 5)
  }
  {
    // THE COACH READS THE SAME ANSWER: what one read found is there for every reader of that person, profile untouched.
    const who = person({ id: 'known-1', training_experience: 'advanced', recovery_capacity: 'high', health_conditions: ['high_blood_pressure'], cardio_days_per_week: 2, concurrent_activities: [{ name: 'Muay Thai', intensity: 0.8, days: ['Tuesday'], timeOfDay: 'evening' }] })
    const shape = ALL.map(day => ({ day, kind: day === 'Monday' ? 'upper' : 'rest', hard: false })) as Parameters<typeof conditioningWeekFor>[1]
    const before = conditioningWeekFor(who, shape)
    check('before a base the coach gives the true reason, not that he is new or slow to recover', easyCardioOnly(who) && /few steady weeks/.test(before.noHardBecause ?? '') && !/new to this/.test(before.noHardBecause ?? ''), before.noHardBecause)
    check('...and the cardio-days answer says easy to START with', /all easy to start with/.test(cardioDaysAnswerLines(who, 'how many cardio days should I do?').join(' ')))
    noteTrainingHistory('known-1', { baseWeeks: 5, provenMoves: ['Pull-Ups'] })
    check('once his logged weeks are read, the coach and the plan both offer the harder session again', !easyCardioOnly(who) && conditioningWeekFor(who, shape).sessions.some(x => x.kind === 'hard') && recommendCardioDays(who).intervalsAllowed && provenMovesOf(who).includes('Pull-Ups') && !easyCardioOnly({ ...who, id: 'known-2', health_conditions: [] }) && easyCardioOnly({ ...who, id: 'known-2' }))
  }

  console.log('\n6. What he names goes in (his 28 Nov 2026 hard stops)')
  {
    const kind = async (p: UserProfile, moves: string[], k = 'functional', week = 14) => {
      const m = build({ ...p, training_days: FOUR }, `kind|${p.id}`)
      const day = m[week - 1].days.find(d => d.exercises.length > 0)!.day
      const r = await mute(() => planSessionKindToday({ mesocycle: m, profile: p, weekNumber: week, dayName: day, kind: k as never, moves, exclusions: [], planCreatedAt: AT, loggedSets: 0 }))
      return r.ok ? { asked: r.offer.asked, advice: r.offer.advice } : { asked: [], advice: [r.refusal] }
    }
    const big = await kind(person({ id: 'k1', training_experience: 'advanced', weight_kg: 115 }), ['pull-ups', 'bulgarian split squats', 'push-ups', 'walking lunges'])
    check('an advanced man of 115 kg gets the pull-ups, split squats, push-ups and lunges he names, with nothing said', big.asked.length === 4 && big.asked.every(a => 'included' in a && !!a.included) && big.advice.length === 0, big)
    const ill = await kind(person({ id: 'k2', training_experience: 'advanced', health_conditions: ['high_blood_pressure'] }), ['box jumps'])
    check('box jumps with a health tick go in, with the true reason and never "above your level"', ill.asked.every(a => !!a.included) && ill.advice.some(a => /health condition on your profile/.test(a)) && !JSON.stringify(ill).includes('above the level'), ill)
    const bar = await kind(person({ id: 'k3', gender: 'female', weight_kg: 52, height_cm: 162, training_experience: 'beginner' }), ['barbell bench press'], 'functional', 2)
    check('a 52 kg beginner\'s bench press goes in and is told what the empty bar weighs', bar.asked.every(a => !!a.included) && bar.advice.some(a => /empty bar, 20 kg/.test(a)), bar)
    const cardio = await kind(person({ id: 'k4', health_conditions: ['diabetes'] }), ['treadmill intervals'], 'cardio')
    check('intervals before a base go in and are told to stay at talking pace', cardio.asked.every(a => !!a.included) && cardio.advice.some(a => /still talk/.test(a)), cardio)
    const knee = await kind(person({ id: 'k5', injuries: ['knees'] }), ['walking lunges'])
    check('a move his injuries rule out is still refused, for that reason', knee.asked.every(a => !a.included && /injury/.test(a.reason ?? '')), knee)
  }
  {
    // His swap to a floor push-up, through a change of goal.
    const start = build({ ...BEN, id: 'swap-1' } as UserProfile, 'swap-1')
    const mine = start.map(w => ({ ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => (w.week_number >= 2 && w.week_number <= 4 && /^(Incline|Knee) Push-Ups$/.test(e.name) ? { ...e, name: 'Push-Ups', swapped_for: e.name } : e)) })) })) as MesocycleWeek[]
    const count = (m: MesocycleWeek[]) => rows(m).filter(r => r.w.week_number >= 2 && r.w.week_number <= 4 && r.e.name === 'Push-Ups').length
    const after = (await mute(() => rebuildFromCurrentWeek({ ...BEN, id: 'swap-1', fitness_goal: 'fat_loss' } as UserProfile, [], mine, 2, context(), { seedKey: 'g', keep: false }))).mesocycle!
    check('a beginner\'s own swap to the floor push-up survives a change of goal', count(mine) >= 3 && count(after) >= 3, [count(mine), count(after)])
    const banned = (await mute(() => rebuildFromCurrentWeek({ ...BEN, id: 'swap-1', fitness_goal: 'fat_loss' } as UserProfile, ['Push-Ups'], mine, 2, context(), { seedKey: 'g', keep: false }))).mesocycle!
    check('...and never past a ban', count(banned) === 0)
  }
  {
    const named = (q: string) => { const r = resolveExerciseName(q, []); return r.resolution === 'resolved' ? r.exerciseName : r.resolution }
    const say = ['incline push-up', 'incline push up', 'incline pushup', 'wall push-up', 'knee push ups', 'raised hands pike']
    check('a move said in the singular or run together is that move, never "which one?"', named(say[0]) === 'Incline Push-Ups' && named(say[1]) === 'Incline Push-Ups' && named(say[2]) === 'Incline Push-Ups' && named(say[3]) === 'Wall Push-Ups' && named(say[4]) === 'Knee Push-Ups', say.map(named))
    const add = resolveAdditionAnywhere('incline push-up', FIT, [], TODAY)
    check('...when adding one too', !!add && 'entry' in add && add.entry.name === 'Incline Push-Ups')
    // One his pool does not hold, where nothing but the plain name can settle it ("pull-up" sits inside four names).
    const outside = resolveAdditionAnywhere('pull-up', BEN, [], TODAY)
    check('...and a move the plan would not pick yet, by its singular', !getConstrainedPool(BEN).some(e => e.name === 'Pull-Ups') && !!outside && 'entry' in outside && outside.entry.name === 'Pull-Ups', outside)
    const plural = getConstrainedPool(FIT).length > 0 && ['Romanian Deadlifts', 'Air Squat', 'Goblet Squats'].every(n => entryByPlainName(n.toUpperCase())?.name === n)
    check('...and a full name still finds itself', plural)
  }
  {
    const sore = build(person({ training_experience: 'beginner', equipment_access: 'bodyweight', injuries: ['shoulders'], training_days: THREE }), 'squeeze')
    const words = rows(sore).filter(r => r.e.name === LAST_PUSH).map(r => r.e.load_guidance ?? '')
    check('a still hold with no weight is never told to pick a weight, count reps or slow a tempo', words.length > 0 && words.every(t => /Hold still/.test(t) && !/weight|reps?\b|tempo/i.test(t)), words[0])
  }
  check('every person in this file got a whole sixteen-week plan', unbuilt.length === 0, unbuilt)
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
swapRoad().then(otherRoads).then(() => {
  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
})
