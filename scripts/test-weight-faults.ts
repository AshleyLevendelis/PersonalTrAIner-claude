// test:weight-faults. The six faults found by living the plan for eleven weeks (npm run sim:lived; docs/plans/sim-lived.md), each built from the
// case it was seen in and asked of the app's own functions: the card, the testing week's answer and the weeks-ahead forecast.
import { getDoubleProgressionRecommendation, resumeAfterDeloadFor, type DoubleProgressionRecommendation } from '../src/lib/progression-engine'
import { beforeDeloadOf, todaysCardWeights, type CardWeightsReads } from '../src/lib/todays-card-weights'
import { planCalibrationAnchors } from '../src/lib/calibration-anchor'
import { planReforecast } from '../src/lib/reforecast'
import { groupSetsBySession } from '../src/lib/exercise-history'
import { getExerciseEntry, getExerciseId } from '../src/lib/exercise-db'
import { prescribeLoad } from '../src/lib/load-prescription'
import { addDays } from '../src/lib/session-move'
import { layoffStatus } from '../src/lib/layoff'
import type { Exercise, ExerciseSetLog, MesocycleWeek, UserProfile } from '../src/lib/types'

let ran = 0, failed = 0
const check = (name: string, ok: boolean, got?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failed++; console.log(`  FAIL: ${name} | got ${JSON.stringify(got)}`) } }

const START = '2026-09-07T08:00:00.000Z', DAY0 = '2026-09-07', NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const dateOf = (week: number, day = 'Monday') => addDays(DAY0, (week - 1) * 7 + NAMES.indexOf(day))
const man = (over: Partial<UserProfile> = {}) => ({ id: 'p', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, training_experience: 'intermediate', fitness_goal: 'hypertrophy', equipment_access: 'full_gym', training_style: 'hybrid', injuries: [], health_conditions: [], training_days: [], ...over }) as unknown as UserProfile
type Given = [kg: number, reps: number, rpe?: number | null]
const row = (name: string, kg: number, reps: string, over: Partial<Exercise> = {}): Exercise => ({ id: getExerciseId(name), name, sets: 4, reps, rest: '120s', tier: 'tier_1_primary', intensity: 'RPE 8', prescription_type: 'reps', suggested_load_kg: kg, suggested_load: `${kg}kg`, load_source: 'estimate', ...over }) as unknown as Exercise
/** Twelve weeks, blocks of four with the last a deload; `rows` says what one week holds, by day. */
const plan = (rows: (week: number) => Record<string, Exercise[]>): MesocycleWeek[] => Array.from({ length: 12 }, (_, i) => i + 1).map(w => ({
  week_number: w, block_number: Math.ceil(w / 4), week_in_block: ((w - 1) % 4) + 1, is_deload: w % 4 === 0, isCalibrationWeek: w === 1, phase_label: 'Hypertrophy',
  days: NAMES.map(day => ({ day, focus: 'Session', exercises: rows(w)[day] ?? [] })),
})) as unknown as MesocycleWeek[]
const logOf = (name: string, date: string, sets: Given[]): ExerciseSetLog[] => sets.map(([kg, reps, rpe], i) => ({ user_id: 'p', session_id: `${name}|${date}`, date, exercise_name: name, exercise_id: getExerciseId(name), set_number: i + 1, weight_kg: kg, reps_completed: reps, rpe: rpe ?? null, is_bodyweight: false, is_warmup: false, drop_index: 0, completed_at: `${date}T18:0${i}:00Z` }) as unknown as ExerciseSetLog)
const lastOf = (log: readonly ExerciseSetLog[], id: string, before: string) => { const mine = log.filter(r => r.exercise_id === id && r.date < before), d = mine.reduce((m, r) => (r.date > m ? r.date : m), ''); return mine.filter(r => r.date === d) }
const readsOf = (log: readonly ExerciseSetLog[]): CardWeightsReads => ({
  lastSessionSets: async (_u, id, before) => lastOf(log, id, before), sessionReader: (_u, id) => async b => lastOf(log, id, b), trainingRows: async () => [...log],
  recommendation: (u, name, date, high, ctx = {}) => getDoubleProgressionRecommendation(u, name, date, high, { ...ctx, readSets: async b => lastOf(log, getExerciseId(name), b) }),
})
const card = async (weeks: MesocycleWeek[], week: number, log: ExerciseSetLog[], p = man(), day = 'Monday') => {
  const today = dateOf(week, day), w = weeks[week - 1], past = log.map(r => r.date).filter(d => d < today).sort()
  return todaysCardWeights({ profileId: 'p', today, liveWeek: week, workout: w.days.find(d => d.day === day)!, liveWeekPlan: w.days, mesocycle: weeks, planCreatedAt: START, currentWeek: w, profile: p, layoff: layoffStatus(past[past.length - 1] ?? null, today) }, readsOf(log))
}
const ask = (name: string, sets: Given[], [low, high]: [number, number], more: object = {}) => getDoubleProgressionRecommendation('p', name, '2026-11-09', high, { repRangeLow: low, prescribedSets: sets.length, experience: 'intermediate', flaggedJoints: [], healthKnown: true, readSets: async b => (b > '2026-11-02' ? logOf(name, '2026-11-02', sets) : []), ...more }) as Promise<DoubleProgressionRecommendation>
const forecast = (weeks: MesocycleWeek[], week: number, log: ExerciseSetLog[], over: { p?: UserProfile; day?: string; skip?: (n: string) => boolean } = {}) => planReforecast({
  mesocycle: weeks, profile: over.p ?? man(), planCreatedAt: START, liveWeek: week, today: dateOf(week, over.day), historyFor: n => groupSetsBySession(log.filter(r => r.exercise_name === n) as never), ...(over.skip ? { skip: over.skip } : {}) })
const kgOn = (weeks: MesocycleWeek[], week: number, name: string, day = 'Monday') => weeks[week - 1].days.find(d => d.day === day)!.exercises.find(e => e.name === name)?.suggested_load_kg
const finish = (weeks: MesocycleWeek[], week: number, sets: ExerciseSetLog[], p = man()) => planCalibrationAnchors(weeks, p, week, 'Monday', sets, { liftEased: () => false, adaptationsKnown: true }).next

async function main() {
  const TRAP = 'Trap Bar Deadlift', HARD_DAY: Given[] = [[137.5, 7, 9.5], [130, 8, 9.5], [122.5, 8, 7], [122.5, 8, 8]]
  console.log('\n1. A weight called Too hard, and come down from, does not come back')
  {
    const said = await ask(TRAP, HARD_DAY, [6, 8])
    check('137.5 x 7 Hard, 130 Hard, then 122.5 twice: today is 122.5', said.weightKg === 122.5, said)
    check('...and no road gives back a weight he called Hard', said.failedKg === 130, said)
    const only = await ask(TRAP, [[137.5, 7, 9.5], [130, 5], [130, 5], [130, 4, 9.5]], [6, 8])
    check('with nothing lighter that reached the range, the old reading stands', only.weightKg === 137.5, only)
    const curl = await ask('Hammer Curls', [[10, 10, 9.5], [8, 14, 7], [8, 14, 8]], [10, 14])
    check('10 kg a hand to 8 is a fifth: a Hard set that reached the range keeps its weight, reps first', curl.weightKg === 10, curl)
    const PRESS = 'Chest Press Machine', down: Given[] = [[67.5, 7, 9.5], [65, 8, 9.5], [62.5, 8, 8]], flat: Given[] = [[62.5, 9], [62.5, 9], [62.5, 9, 8]]
    const twice = (first: Given[]) => ask(PRESS, flat, [8, 10], { readSets: async (b: string) => (b > '2026-11-02' ? logOf(PRESS, '2026-11-02', flat) : b > '2026-10-26' ? logOf(PRESS, '2026-10-26', first) : []) })
    check('the session he came down in is not the first of two About rights: 62.5 stays, not 67.5 again', (await twice(down)).weightKg === 62.5, await twice(down))
    check('...where two sessions at 62.5 are', (await twice(flat)).weightKg > 62.5, await twice(flat))
    const slot = row(TRAP, 137.5, '6-8'), before = beforeDeloadOf(logOf(TRAP, '2026-10-19', HARD_DAY), slot, [6, 8], [6, 8])
    const back = resumeAfterDeloadFor(TRAP, before, [6, 8], { lowerBodyCompound: true, noCatchUp: false })
    check('after a deload the same: a step from 122.5, never back at the 130 he called Hard', back! >= 122.5 && back! < 130, back)
    const soft = resumeAfterDeloadFor(TRAP, beforeDeloadOf(logOf(TRAP, '2026-10-19', [[122.5, 8, 7], [122.5, 8, 7], [122.5, 8, 7], [122.5, 8, 8]]), slot, [6, 8], [6, 8]), [6, 8], { lowerBodyCompound: true, noCatchUp: false })
    check('...where the same sets with no Hard above them still earn the step', soft! > 122.5, soft)
    const near = resumeAfterDeloadFor(TRAP, beforeDeloadOf(logOf(TRAP, '2026-10-19', [[127.5, 7, 9.5], [122.5, 8, 7], [122.5, 8, 7], [122.5, 8, 8]]), slot, [6, 8], [6, 8]), [6, 8], { lowerBodyCompound: true, noCatchUp: false })
    check('...and where the very next step is the one he called Hard, the weight waits', near === 122.5, near)
    // The whole road: week 5 is the block's build-up, Finish writes its answer, week 6's card says it.
    const weeks = plan(w => ({ Monday: [row(TRAP, w < 5 ? 130 : 137.5 + (w - 5) * 5, '6-8', w === 5 ? { calibration_ramp: 'block' } : {})] }))
    const log = [...logOf(TRAP, dateOf(3), [[130, 8], [130, 8], [130, 7], [130, 7, 8]]), ...logOf(TRAP, dateOf(5), HARD_DAY)]
    const after = finish(weeks, 5, log.filter(r => r.date === dateOf(5))), six = await card(after, 6, log), printed = kgOn(after, 6, TRAP)
    check('the build-up brought week 6 down, and the card is that number', printed != null && printed < 137.5 && six.loads[TRAP] === printed, { printed, card: six.loads[TRAP] })
    check('...and says where it is from', six.notes[TRAP]?.note === `Set from your build-up last time — ${printed}kg.`, six.notes[TRAP])
    const missed = await card(after, 7, log.map(r => r)), seven = kgOn(after, 7, TRAP)
    check('a missed week 6 does not take week 7 past it', missed.loads[TRAP]! <= printed! && seven! > printed!, { card: missed.loads[TRAP], printed, seven })
  }

  console.log('\n2. The weeks ahead never drop behind what he has just lifted')
  {
    const DL = 'Deadlifts', CLIMB: Given[] = [[117.5, 8, 5], [130, 8, 5], [142.5, 8, 5], [157.5, 8, 8]], luke = man({ training_experience: 'advanced', age: 38 } as never)
    const weeks = plan(w => ({ Monday: w >= 5 && w <= 8 ? [row(DL, [145, 150, 155, 105][w - 5], '6-8', { climb_from: { kg: [130, 135, 137.5, 95][w - 5], reps: '6-8' }, ...(w === 5 ? { calibration_ramp: 'block' as const } : {}) })] : [row('Barbell Squats', 100, '6-8')] }))
    const five = logOf(DL, dateOf(5), CLIMB), anchored = finish(weeks, 5, five, luke)
    check('harness: the build-up wrote 157.5 into week 6', kgOn(anchored, 6, DL) === 157.5, kgOn(anchored, 6, DL))
    const swept = (await forecast(anchored, 5, five, { p: luke, skip: n => n === DL })).next
    check('the forecast that follows leaves it there, not at the 135 a stranger would be asked', kgOn(swept, 6, DL) === 157.5 && kgOn(swept, 7, DL)! >= 157.5, [6, 7].map(w => kgOn(swept, w, DL)))
    check('...with the climb of a man who has not lifted it gone', !swept[5].days[0].exercises[0].climb_from)
    // The build-up found week 6 already at his number: only its own row carries the stamp.
    const flat = structuredClone(weeks); flat[4].days[0].exercises[0].calibration_anchored_kg = 150
    const stamped = (await forecast(flat, 5, five, { p: luke, skip: n => n === DL })).next
    check('a week the build-up found already at his number keeps it', kgOn(stamped, 6, DL) === 150, kgOn(stamped, 6, DL))
    const un = (await forecast(weeks, 5, logOf(DL, dateOf(5), [[117.5, 8], [117.5, 8], [117.5, 8], [117.5, 8]]), { p: luke, skip: n => n === DL })).next
    check('...where no build-up decided it, his log still takes the climb back', kgOn(un, 6, DL) === 135, kgOn(un, 6, DL))
    // Brought down by the build-up, the block keeps its own climb: week 7 was scaled with week 6, and is not flattened to it.
    const hard = finish(weeks, 5, logOf(DL, dateOf(5), [[145, 7, 9.5], [137.5, 8, 9.5], [130, 8, 7], [130, 8, 8]]), luke), kept = (await forecast(hard, 5, logOf(DL, dateOf(5), [[145, 7, 9.5], [137.5, 8, 9.5], [130, 8, 7], [130, 8, 8]]), { p: luke, skip: n => n === DL })).next
    check('a build-up that brought the block down is left as it wrote it', [6, 7].every(w => kgOn(kept, w, DL) === kgOn(hard, w, DL)) && kgOn(hard, 7, DL)! > kgOn(hard, 6, DL)!, [6, 7].map(w => [kgOn(hard, w, DL), kgOn(kept, w, DL)]))
    // A later session of the same block moves the weeks after it, build-up or not.
    const six = [...five, ...logOf(DL, dateOf(6), [[167.5, 8], [167.5, 7], [167.5, 7], [167.5, 6, 8]])]
    const later = (await forecast(swept, 6, six, { p: luke, skip: n => n === DL })).next
    check('167.5 in week 6: week 7 is not printed under it', kgOn(later, 7, DL)! >= 167.5, kgOn(later, 7, DL))
    const SQ = 'Barbell Squats', squats = plan(w => ({ Monday: [row(SQ, 90, w === 6 ? '8-10' : '6-8')] }))
    const hundred = (await forecast(squats, 5, logOf(SQ, dateOf(5), [[100, 6], [100, 6], [100, 6], [100, 6, 8]]))).next
    check('100 kg for sixes, then a week of eights to tens: printed 100, as the card will say, not the 95 those reps work out at', kgOn(hundred, 6, SQ) === 100, kgOn(hundred, 6, SQ))
    // A small load: 16 kg x 12 said in next week's longer range had come out at 14.
    const ROW = 'Bent-Over Dumbbell Row', rows = plan(w => ({ Monday: [row(ROW, 12, w === 6 ? '10-15' : w === 7 ? '10-15' : '10-12', { sets: 3 })], Saturday: [row(ROW, 12, w === 6 ? '10-15' : w === 7 ? '10-15' : '10-12', { sets: 3 })] }))
    const sixteen = logOf(ROW, dateOf(5), [[16, 11], [16, 10], [16, 10, 8]]), ahead = (await forecast(rows, 5, sixteen)).next
    check('16 kg done, "Same 16kg" next: next week is printed 16', kgOn(ahead, 6, ROW) === 16, kgOn(ahead, 6, ROW))
    check('...on his other day of the same reps too', kgOn(ahead, 6, ROW, 'Saturday') === 16, kgOn(ahead, 6, ROW, 'Saturday'))
    const his = structuredClone(rows); his[5].days.find(d => d.day === 'Saturday')!.exercises[0].weight_set_by_user = true
    check('...and never over a weight he set himself', kgOn((await forecast(his, 5, sixteen)).next, 6, ROW, 'Saturday') === 12)
  }

  console.log('\n3. A lift he has never done opens from the ones he has, not from a number the date has climbed to')
  {
    const PULL = 'Lat Pulldown', CLOSE = 'Close-Grip Lat Pulldown', own = prescribeLoad(getExerciseEntry(CLOSE)!, man(), { targetRpeLabel: 'RPE 8', repRangeLabel: '8-10' }).starting_weight_kg!
    const weeks = plan(w => ({ Monday: w < 9 ? [row(PULL, 47.5, '8-10', { sets: 3 })] : [row(CLOSE, 72.5, '8-10', { sets: 3 }), row('Barbell Bench Press', 85, '6-8')] }))
    const log = [6, 7].flatMap(w => logOf(PULL, dateOf(w), [[47.5, 10], [47.5, 10], [47.5, 10, 8]])).concat(logOf(PULL, dateOf(8), [[32.5, 10], [32.5, 10]]))
    const c = await card(weeks, 9, log)
    check('he pulls 47.5 x 10: the close-grip pulldown printed at 72.5 opens within a step or two of it', c.loads[CLOSE]! >= 42.5 && c.loads[CLOSE]! <= 52.5, c.loads)
    check('...as a find-your-weight session, and says what it is from', c.notes[CLOSE]?.findWeight === true && /how your other lifts compare/.test(c.notes[CLOSE]!.note), c.notes[CLOSE])
    const trained = logOf('Barbell Squats', dateOf(8), [[60, 8]]) // he has been in every week: no break is in play
    const strong = [...trained, ...[6, 7].flatMap(w => logOf(PULL, dateOf(w), [[95, 10], [95, 10], [95, 10, 8]]))], s = (await card(weeks, 9, strong)).loads[CLOSE]!
    check('one strong pulldown takes it to its own estimate and no further', s <= own && s > c.loads[CLOSE]!, { s, own })
    const both = plan(w => ({ Monday: w < 9 ? [row(PULL, 47.5, '8-10', { sets: 3 }), row('Iso-Lateral Pulldown', 47.5, '8-10', { sets: 3 })] : [row(CLOSE, 30, '8-10', { sets: 3 })] }))
    const two = [...strong, ...[6, 7].flatMap(w => logOf('Iso-Lateral Pulldown', dateOf(w), [[95, 10], [95, 10], [95, 10, 8]]))]
    const over = (await card(both, 9, two)).loads[CLOSE]!
    check('two that agree speak over a printed number held low, by one session\'s move over its own estimate at most', over > 30 && over <= own * 1.05 + 2.5, { over, own })
    for (const [who, p] of [['a beginner', man({ training_experience: 'beginner' } as never)], ['from 60', man({ age: 61 } as never)], ['an injury nobody can place', man({ injuries: ['other'] } as never)], ['injuries not read', man({ injuries: undefined } as never)], ['pregnant', man({ gender: 'female', health_conditions: ['pregnancy'] } as never)]] as const) {
      const kg = (await card(both, 9, two, p)).loads[CLOSE] ?? 30
      check(`${who}: never over the printed number`, kg <= 30, kg)
    }
    const late = (from: number) => card(weeks, 11, [...logOf(PULL, dateOf(from), [[20, 10], [20, 10], [20, 10, 8]]), ...logOf('Barbell Squats', dateOf(10), [[60, 8]])])
    const nine = (await late(2)).loads[CLOSE]!, four = (await late(7)).loads[CLOSE]!
    check('a pulldown from nine weeks ago is not evidence, one from four weeks ago is', nine > 40 && four < 30, { nine, four })
  }

  console.log('\n4. A related lift is read past its deload')
  {
    const DB = 'Incline Dumbbell Press', BAR = 'Incline Barbell Bench Press'
    const weeks = plan(w => ({ Monday: w < 9 ? [row(DB, 24, '8-10', { sets: 3 })] : [row(BAR, 30, '8-10', { sets: 3 })] }))
    const load: Given[] = [[24, 10, null], [24, 9, null], [24, 9, 8]], light: Given[] = [[16, 10], [16, 10]]
    const withDeload = await card(weeks, 9, [...logOf(DB, dateOf(7), load), ...logOf(DB, dateOf(8), light)]), deloadOnly = await card(weeks, 9, logOf(DB, dateOf(8), light))
    check('24 kg a hand, then a deload at 16: the bar is priced off the 24', /24 kg per hand/.test(withDeload.notes[BAR]?.note ?? '') && withDeload.loads[BAR]! > deloadOnly.loads[BAR]!, { withDeload: withDeload.notes[BAR], deloadOnly: deloadOnly.notes[BAR] })
    const high: Given[] = [[20, 17], [20, 17], [20, 17, 8]]
    const fromMany = await card(plan(w => ({ Monday: w < 9 ? [row(DB, 20, '15-17', { sets: 3 }), row('Dumbbell Bench Press', 20, '15-17', { sets: 3 })] : [row(BAR, 22.5, '8-10', { sets: 3 })] })), 9,
      [DB, 'Dumbbell Bench Press'].flatMap(n => [...logOf(n, dateOf(7), high), ...logOf(n, dateOf(8), [[14, 15], [14, 15]])]))
    check('20 kg a hand for 17, twice over, never prices the incline bar at the empty 20 again', fromMany.loads[BAR]! >= 35, fromMany.loads)
  }

  console.log('\n5. A testing week that ran out of sets before it found the weight')
  {
    const FLOOR = 'Dumbbell Floor Press', beginner = man({ training_experience: 'beginner', age: 45, weight_kg: 92 } as never)
    const weeks = (two = '11-12') => plan(w => ({ Monday: [row(FLOOR, w === 1 ? 8 : 10, w === 1 ? '10-12' : two, { sets: 3 })] }))
    const week2 = (sets: Given[], two?: string, p = beginner) => kgOn(finish(weeks(two), 1, logOf(FLOOR, dateOf(1), sets), p), 2, FLOOR)
    check('Easy at 8, Easy at 10, every rep at 12 and nothing asked: week 2 opens at 14', week2([[8, 12, 5], [10, 12, 5], [12, 12]]) === 14, week2([[8, 12, 5], [10, 12, 5], [12, 12]]))
    check('...one step for a beginner, never two', week2([[8, 12, 5], [10, 12, 5], [12, 15]])! <= 14)
    check('an About right on the way is a weight found: 12', week2([[8, 12, 5], [10, 12, 7], [12, 12]]) === 12, week2([[8, 12, 5], [10, 12, 7], [12, 12]]))
    check('short of the top on the last set: 12', week2([[8, 12, 5], [10, 12, 5], [12, 11]]) === 12, week2([[8, 12, 5], [10, 12, 5], [12, 11]]))
    check('...even where week 2 asks fewer reps than it', week2([[8, 12, 5], [10, 12, 5], [12, 11]], '8-10') === 12, week2([[8, 12, 5], [10, 12, 5], [12, 11]], '8-10'))
    check('a week 2 that asks more reps keeps the weight: never both at once', week2([[8, 12, 5], [10, 12, 5], [12, 12]], '12-15') === 12, week2([[8, 12, 5], [10, 12, 5], [12, 12]], '12-15'))
    check('ticks with no answer at all prove their own weight and no more', week2([[10, 12], [10, 12], [10, 12]])! <= 10, week2([[10, 12], [10, 12], [10, 12]]))
  }

  console.log('\n6. A session that climbed to its weight has had its rise')
  {
    const DL = 'Deadlifts', climb: Given[] = [[117.5, 8, 5], [130, 8, 5], [142.5, 8, 5], [157.5, 8, 8]]
    const said = await ask(DL, climb, [6, 8])
    check('117.5 up to 157.5 in one session: one step next, not two', said.weightKg === 162.5, said)
    const flat = await ask(DL, [[157.5, 8], [157.5, 8], [157.5, 8], [157.5, 8, 8]], [6, 8])
    check('...where four sets at 157.5 still earn the first sessions\' two', flat.weightKg === 167.5, flat)
    const nudged = await ask(DL, [[150, 8], [157.5, 8], [157.5, 8], [157.5, 8, 8]], [6, 8])
    check('...and so does one nudge inside a session\'s move', nudged.weightKg === 167.5, nudged)
    const past = await ask(DL, [[117.5, 14, 5], [130, 12, 5], [142.5, 10, 5], [157.5, 8, 8]], [6, 8])
    check('reps past the top at the lighter weights on the way say nothing about the last one', past.weightKg === 162.5, past)
    const weeks = plan(w => ({ Monday: [row(DL, w < 5 ? 130 : 145 + (w - 5) * 5, '6-8', w === 5 ? { calibration_ramp: 'block' } : {})] })), five = logOf(DL, dateOf(5), climb)
    const six = await card(finish(weeks, 5, five), 6, five)
    check('off a block\'s build-up the next card is the number it wrote, 157.5', six.loads[DL] === 157.5, six.loads)
    const INC = 'Incline Dumbbell Press', resume = (sets: Given[]) => resumeAfterDeloadFor(INC, beforeDeloadOf(logOf(INC, '2026-09-21', sets), row(INC, 30, '8-10'), [8, 10], [8, 10]), [8, 10], { lowerBodyCompound: false, noCatchUp: false })
    check('the same over a deload: 30 up to 42 x 8, then back at 42', resume([[30, 10], [34, 10], [38, 10], [42, 8]]) === 42, resume([[30, 10], [34, 10], [38, 10], [42, 8]]))
    const ramp = { ...row(INC, 42, '8-10'), per_set_load: [30, 34, 38, 42].map((load_kg, i) => ({ set_number: i + 1, load_kg })) } as unknown as Exercise
    check('...but a build the plan itself asked for is not a climb', resumeAfterDeloadFor(INC, beforeDeloadOf(logOf(INC, '2026-09-21', [[30, 10], [34, 10], [38, 10], [42, 8]]), ramp, [8, 10], [8, 10]), [8, 10], { lowerBodyCompound: false, noCatchUp: false })! > 42)
    check('...and a session at one weight still takes its step', resume([[42, 9], [42, 9], [42, 8], [42, 8]])! > 42)
  }

  console.log(`\n${ran} checks ran, ${failed} failed`)
  process.exit(failed ? 1 : 0)
}
void main()
