// test:weight-faults. The six faults found by living the plan for eleven weeks (npm run sim:lived; docs/plans/sim-lived.md), each built from the
// case it was seen in and asked of the app's own functions: the card, the testing week's answer and the weeks-ahead forecast.
import { getDoubleProgressionRecommendation, resumeAfterDeloadFor, type DoubleProgressionRecommendation } from '../src/lib/progression-engine'
import { beforeDeloadOf, todaysCardWeights, type CardWeightsReads } from '../src/lib/todays-card-weights'
import { keepBegun } from '../src/lib/card-hold'
import { planCalibrationAnchors } from '../src/lib/calibration-anchor'
import { planReforecast } from '../src/lib/reforecast'
import { groupSetsBySession } from '../src/lib/exercise-history'
import { getExerciseEntry, getExerciseId } from '../src/lib/exercise-db'
import { prescribeLoad } from '../src/lib/load-prescription'
import { addDays } from '../src/lib/session-move'
import { layoffStatus } from '../src/lib/layoff'
import { SMART_NOTES } from '../src/lib/smart-blocks-apply'
import type { Exercise, ExerciseSetLog, MesocycleWeek, UserProfile } from '../src/lib/types'

let ran = 0, failed = 0
const check = (name: string, ok: boolean, got?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failed++; console.log(`  FAIL: ${name} | got ${JSON.stringify(got)}`) } }

const START = '2026-09-07T08:00:00.000Z', DAY0 = '2026-09-07', NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const dateOf = (week: number, day = 'Monday') => addDays(DAY0, (week - 1) * 7 + NAMES.indexOf(day))
const man = (over: Partial<UserProfile> = {}) => ({ id: 'p', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, training_experience: 'intermediate', fitness_goal: 'hypertrophy', equipment_access: 'full_gym', training_style: 'hybrid', injuries: [], health_conditions: [], training_days: [], ...over }) as unknown as UserProfile
type Given = [kg: number, reps: number, rpe?: number | null]
const row = (name: string, kg: number, reps: string, over: Partial<Exercise> = {}): Exercise => ({ id: getExerciseId(name), name, sets: 4, reps, rest: '120s', tier: 'tier_1_primary', intensity: 'RPE 8', prescription_type: 'reps', suggested_load_kg: kg, suggested_load: `${kg}kg`, load_source: 'estimate', ...over }) as unknown as Exercise
/** Twelve weeks, blocks of four with the last a deload; `rows` says what one week holds, by day. */
const plan = (rows: (week: number) => Record<string, Exercise[]>, length = 12): MesocycleWeek[] => Array.from({ length }, (_, i) => i + 1).map(w => ({
  week_number: w, block_number: Math.ceil(w / 4), week_in_block: ((w - 1) % 4) + 1, is_deload: w % 4 === 0, isCalibrationWeek: w === 1, phase_label: 'Hypertrophy',
  days: NAMES.map(day => ({ day, focus: 'Session', exercises: rows(w)[day] ?? [] })),
})) as unknown as MesocycleWeek[]
const logOf = (name: string, date: string, sets: Given[]): ExerciseSetLog[] => sets.map(([kg, reps, rpe], i) => ({ user_id: 'p', session_id: `${getExerciseId(name)}|${date}`, date, exercise_name: name, exercise_id: getExerciseId(name), set_number: i + 1, weight_kg: kg, reps_completed: reps, rpe: rpe ?? null, is_bodyweight: false, is_warmup: false, drop_index: 0, completed_at: `${date}T18:0${i}:00Z` }) as unknown as ExerciseSetLog)
const lastOf = (log: readonly ExerciseSetLog[], id: string, before: string) => { const mine = log.filter(r => r.exercise_id === id && r.date < before), d = mine.reduce((m, r) => (r.date > m ? r.date : m), ''); return mine.filter(r => r.date === d) }
const readsOf = (log: readonly ExerciseSetLog[]): CardWeightsReads => ({
  lastSessionSets: async (_u, id, before) => lastOf(log, id, before), sessionReader: (_u, id) => async b => lastOf(log, id, b), trainingRows: async () => [...log],
  recommendation: (u, name, date, high, ctx = {}) => getDoubleProgressionRecommendation(u, name, date, high, { ...ctx, readSets: async b => lastOf(log, getExerciseId(name), b) }),
})
const card = async (weeks: MesocycleWeek[], week: number, log: ExerciseSetLog[], p = man(), day = 'Monday', reads = readsOf(log)) => {
  const today = dateOf(week, day), w = weeks[week - 1], past = log.map(r => r.date).filter(d => d < today).sort()
  return todaysCardWeights({ profileId: 'p', today, liveWeek: week, workout: w.days.find(d => d.day === day)!, liveWeekPlan: w.days, mesocycle: weeks, planCreatedAt: START, currentWeek: w, profile: p, layoff: layoffStatus(past[past.length - 1] ?? null, today) }, reads)
}
const ask = (name: string, sets: Given[], [low, high]: [number, number], more: object = {}) => getDoubleProgressionRecommendation('p', name, '2026-11-09', high, { repRangeLow: low, prescribedSets: sets.length, experience: 'intermediate', flaggedJoints: [], healthKnown: true, readSets: async b => (b > '2026-11-02' ? logOf(name, '2026-11-02', sets) : []), ...more }) as Promise<DoubleProgressionRecommendation>
const forecast = (weeks: MesocycleWeek[], week: number, log: ExerciseSetLog[], over: { p?: UserProfile; day?: string; skip?: (n: string) => boolean; redFlagDates?: string[]; trainingRows?: ExerciseSetLog[] } = {}) => planReforecast({ redFlagDates: over.redFlagDates, trainingRows: over.trainingRows,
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
    check('...nor do two sessions at 62.5, short of the top: only every set there moves it', (await twice(flat)).weightKg === 62.5, await twice(flat))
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
    check('Easy at 8, Easy at 10, every rep at 12 and nothing asked: week 2 opens at 14', week2([[8, 12, 5], [10, 12, 5], [12, 12]], '10-12') === 14, week2([[8, 12, 5], [10, 12, 5], [12, 12]], '10-12'))
    check('...and stays at 12 where week 2 asks for more at the bottom than those sets promise at 14 (2 Jan 2027)', week2([[8, 12, 5], [10, 12, 5], [12, 12]], '11-12') === 12, week2([[8, 12, 5], [10, 12, 5], [12, 12]], '11-12'))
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
    check('...but a build the plan itself asked for is not a climb', resumeAfterDeloadFor(INC, beforeDeloadOf(logOf(INC, '2026-09-21', [[30, 10], [34, 10], [38, 10], [42, 10]]), ramp, [8, 10], [8, 10]), [8, 10], { lowerBodyCompound: false, noCatchUp: false })! > 42)
    check('...and a session at one weight takes its step at the top of the range, and not short of it', resume([[42, 10], [42, 10], [42, 10], [42, 10]])! > 42 && resume([[42, 9], [42, 9], [42, 8], [42, 8]]) === 42)
  }

  console.log('\n7. The weeks ahead come down to a lift he is still finding, and only then')
  {
    const PULL = 'Close-Grip Lat Pulldown', FROM = 5, loading = [6, 7, 9, 10, 11, 13, 14, 15]
    const guess = (w: number) => (w % 4 === 0 ? 52.5 : 72.5 + (Math.floor(w / 4) - 1) * 5 + ((w - 1) % 4) * 2.5)
    const weeksOf = (over: (w: number) => Partial<Exercise> = () => ({}), kg = guess, from = FROM) => plan(w => ({ Monday: [row('Barbell Squats', 60, '8-10'), ...(w >= from ? [row(PULL, kg(w), '8-10', { sets: 3, ...over(w) })] : [])] }), 16)
    const did = (w: number, kg: number, reps = 10, rpe: number | null = null, day = 'Monday') => logOf(PULL, dateOf(w, day), [[kg, reps], [kg, reps], [kg, reps, rpe]])
    const all = (m: MesocycleWeek[]) => loading.map(w => kgOn(m, w, PULL)), same = (m: MesocycleWeek[], was: MesocycleWeek[]) => JSON.stringify(all(m)) === JSON.stringify(all(was))
    const weeks = weeksOf(), first = did(5, 47.5, 10, 8), r = await forecast(weeks, 5, first), at = (w: number) => kgOn(r.next, w, PULL)!
    check('harness: printed 72.5 and up from week 5', kgOn(weeks, 5, PULL) === 72.5 && kgOn(weeks, 15, PULL)! > 80, all(weeks))
    check('47.5 x 10 on his first pulldown: next week comes down from 75 to within a step of it', at(6) >= 47.5 && at(6) <= 52.5, all(r.next))
    const c = await card(r.next, 6, first)
    check('...and that is what the card says on the day', c.loads[PULL] === at(6), { card: c.loads[PULL], week: at(6) })
    check('...every block after follows, none past where a month of steps would take him, and each still climbs', at(9) <= 55 && at(13) <= 65 && at(11) >= at(9) + 5 && at(15) > at(13) && at(13) >= at(9), all(r.next))
    check('...the lighter weeks are a share of it', [8, 12, 16].every(w => at(w) < at(w - 1) * 0.8), [8, 12, 16].map(at))
    check('...said on one line, and Undo knows the session', r.moves.length === 1 && r.moves[0].toKg < r.moves[0].fromKg && r.sources.length === 1, [r.moves, r.sources])
    check('opened again, nothing more moves', (await forecast(r.next, 5, first)).moves.length === 0, (await forecast(r.next, 5, first)).moves)
    check('...nor the morning week 6 begins, nor the day block 3 does', (await forecast(r.next, 6, first)).moves.every(m => m.toKg >= m.fromKg))
    check('the log deleted: the plan has its own numbers back', same((await forecast(r.next, 5, logOf('Barbell Squats', dateOf(4), [[60, 8]]))).next, weeks), all((await forecast(r.next, 5, logOf('Barbell Squats', dateOf(4), [[60, 8]]))).next))
    const undone = structuredClone(weeks); for (const w of undone) for (const e of w.days[0].exercises) if (e.name === PULL) e.forecast_undone = groupSetsBySession(first as never)[0].sessionId
    check('undone once, the same session never does it again', same((await forecast(undone, 5, first)).next, weeks))
    const hard = await forecast(weeks, 5, did(5, 47.5, 8, 9.5))
    check('Too hard at 47.5: held there, and the last block comes down too', kgOn(hard.next, 6, PULL)! <= 47.5 && kgOn(hard.next, 13, PULL)! <= 62.5, all(hard.next))
    const joint = (await forecast(weeks, 5, first, { p: man({ injuries: ['shoulder'] } as never) })).next
    check('a lifter held at the estimate: a block he has not reached stands level', kgOn(joint, 15, PULL) === kgOn(joint, 13, PULL) && kgOn(joint, 13, PULL)! < 60, all(joint))

    console.log('   ...and when it does not')
    const known = weeksOf(() => ({}), guess, 2), rest = did(4, 32.5, 10), three = [...rest, ...[2, 3, 5].flatMap(w => did(w, 47.5, 10, 8))]
    const trained = { trainingRows: [2, 3, 4, 5].flatMap(w => logOf('Barbell Squats', dateOf(w), [[60, 8]])) } // no break is in play
    check('a third session: a lighter log lowers nothing', same((await forecast(known, 5, three, trained)).next, known), all((await forecast(known, 5, three, trained)).next))
    check('control: his second does (a deload is not one of them)', !same((await forecast(known, 5, [...rest, ...[3, 5].flatMap(w => did(w, 47.5, 10, 8))], trained)).next, known))
    check('a first session at 75 and a second at 47.5: what he showed first still stands', same((await forecast(known, 5, [...rest, ...did(3, 75, 10, 8), ...did(5, 47.5, 10, 8)], trained)).next, known))
    const near = weeksOf(() => ({}), w => (w % 4 === 0 ? 35 : 50 + ((w - 1) % 4) * 2.5 + (Math.floor(w / 4) - 1) * 2.5)), close = (await forecast(near, 5, first)).next
    check('weeks a step or so above him are a plan, not a mistake', loading.every(w => kgOn(close, w, PULL)! >= kgOn(near, w, PULL)!), all(close))
    for (const [why, mark] of [['made lighter', { lightened_today: true }], ['made shorter', { shortened_to_minutes: 25 }], ['made another kind', { kind_today: { kind: 'functional' } }], ['in the two weeks of fewer sets after a break', { easing_back_until: dateOf(6) }]] as const) {
      const eased = structuredClone(weeks); Object.assign(eased[4].days[0], mark)
      check(`a day ${why} says nothing about the weight`, same((await forecast(eased, 5, first)).next, weeks))
    }
    const easy = structuredClone(weeks); easy[4].coach_note = SMART_NOTES.easierWeek
    check('nor an easier week', same((await forecast(easy, 5, first)).next, weeks))
    const mine = structuredClone(weeks); mine[4].days[0].exercises.find(e => e.name === PULL)!.weight_set_by_user = true
    check('nor a day he set the weight himself', same((await forecast(mine, 5, first)).next, weeks))
    const told = weeksOf(() => ({ load_source: 'known_weight' }))
    check('nor a lift he gave us a number for', same((await forecast(told, 5, first)).next, told))
    check('nor his own workout on a day the plan does not hold it', same((await forecast(weeks, 5, did(5, 47.5, 10, 8, 'Wednesday'), { day: 'Wednesday' })).next, weeks))
    check('nor his first day back after twelve away', same((await forecast(weeks, 5, first, { trainingRows: [...logOf('Barbell Squats', addDays(dateOf(5), -12), [[60, 8]]), ...first] })).next, weeks))
    check('control: three days away is not away', !same((await forecast(weeks, 5, first, { trainingRows: [...logOf('Barbell Squats', addDays(dateOf(5), -3), [[60, 8]]), ...first] })).next, weeks))
    check('nor a session a red flag ended', same((await forecast(weeks, 5, first, { redFlagDates: [dateOf(5)] })).next, weeks))
    check('nor anything from a pregnancy with no date', same((await forecast(weeks, 5, first, { p: man({ gender: 'female', health_conditions: ['pregnancy'] } as never) })).next, weeks))
    const some = structuredClone(weeks); for (const w of [6, 14]) some[w - 1].days[0].exercises.find(e => e.name === PULL)!.weight_set_by_user = true
    const build = some[8].days[0].exercises.find(e => e.name === PULL)!; build.load_source = 'ramp_estimate'
    const left = (await forecast(some, 5, first)).next
    check('a week he set himself, and one his build-up priced, stay as they are; the rest come down', kgOn(left, 6, PULL) === 75 && kgOn(left, 14, PULL) === guess(14) && kgOn(left, 9, PULL) === guess(9) && kgOn(left, 7, PULL)! < 60 && kgOn(left, 15, PULL)! < 72.5, all(left))
    some[13].days[0].exercises.find(e => e.name === PULL)!.weight_set_by_user = false; some[13].days[0].exercises.find(e => e.name === PULL)!.load_from_log = true
    check('...nor one written from what he lifted', kgOn((await forecast(some, 5, first)).next, 14, PULL) === guess(14))
    const start = weeksOf(() => ({}), w => (w < 5 ? 20 : guess(w)), 2), before = [...rest, ...[2, 3].flatMap(w => did(w, 20, 10))]
    check('a new block opens as the last one left it: nothing is read twice', [6, 7].every(w => kgOn(start, w, PULL) === guess(w)) && (await forecast(start, 5, before)).moves.every(m => m.toKg > m.fromKg), (await forecast(start, 5, before)).moves)
    const PRESS = 'Leg Press', heavy = plan(w => ({ Monday: [row(PRESS, w < 6 ? 150 : 172.5, '8-10', { sets: 3 })] })), pressed = logOf(PRESS, dateOf(5), [[150, 10], [150, 10], [150, 10, 8]])
    check('150 kg for ten with two left says 157.5, and 172.5 printed is under a tenth over that: it stays', kgOn((await forecast(heavy, 5, pressed)).next, 6, PRESS) === 172.5)
    const RAISE = 'Lateral Raises', small = (kg: number) => plan(w => ({ Monday: w < 5 ? [] : [row(RAISE, kg, '12-15', { sets: 3 })] })), eight = logOf(RAISE, dateOf(5), [[8, 15], [8, 14], [8, 13, 8]])
    check('9 kg a hand over his 8 is the one next dumbbell in a gym: it stays', kgOn((await forecast(small(9), 5, eight)).next, 6, RAISE) === 9)
    const raises = (await forecast(small(16), 5, eight)).next
    check('16 comes down to 8, and a block ahead waits for the reps, never 8, 10, 12', [6, 9, 10, 11].every(w => kgOn(raises, w, RAISE) === 8), [6, 9, 10, 11].map(w => kgOn(raises, w, RAISE)))
    const twice = plan(w => ({ Monday: w < 5 ? [] : [row(PULL, 72.5, '6-8', { sets: 3 })], Friday: w < 5 ? [] : [row(PULL, 60, '12-15', { sets: 3 })] })), monday = (await forecast(twice, 5, did(5, 47.5, 8, 8))).next
    check('Monday\'s sets speak for Monday: Friday, at other reps, waits for its own', kgOn(monday, 6, PULL)! < 60 && kgOn(monday, 6, PULL, 'Friday') === 60, [kgOn(monday, 6, PULL), kgOn(monday, 6, PULL, 'Friday')])
    const sixth = weeksOf(() => ({}), guess, 6), soon = (await forecast(sixth, 7, did(6, 47.5, 10, 8))).next
    check('week 7 still to come: its lighter week waits for it', kgOn(soon, 8, PULL) === guess(8) && kgOn(soon, 9, PULL)! < 65, all(soon))
    const end = await forecast(weeksOf(() => ({}), guess, 7), 7, did(7, 47.5, 10, 8)), light = kgOn(end.next, 8, PULL)!
    check('his first session in the last loading week: the lighter week after it is a share of 47.5', light <= 35 && light >= 30, light)
  }

  console.log('\n8. A first price that does not come opens light, and no number goes up under his finger')
  {
    const kept = new Map<string, string>()
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } })
    const PULL = 'Lat Pulldown', CLOSE = 'Close-Grip Lat Pulldown', SQUAT = 'Barbell Squats'
    const weeks = plan(w => ({ Monday: w < 9 ? [row(PULL, 47.5, '8-10', { sets: 3 }), row(SQUAT, 60, '8-10')] : [row(CLOSE, w === 12 ? 52.5 : 72.5, '8-10', { sets: 3 }), row(SQUAT, 60, '8-10')] }))
    const log = [6, 7, 8].flatMap(w => [...logOf(PULL, dateOf(w), [[65, 10], [65, 10], [65, 10, 8]]), ...logOf(SQUAT, dateOf(w), [[60, 10], [60, 10], [60, 10], [60, 10, 8]])])
    const stranger = prescribeLoad(getExerciseEntry(CLOSE)!, man(), { targetRpeLabel: 'RPE 8', isFirstBlock: true, isCalibrationWeek: true, sets: 3, repRangeLabel: '8-10' }).starting_weight_kg!
    const readsWith = (id: string, answer: () => Promise<ExerciseSetLog[]>): CardWeightsReads => { const r = readsOf(log); return { ...r, lastSessionSets: (u, i, b, o) => (i === getExerciseId(id) ? answer() : r.lastSessionSets(u, i, b, o)) } }
    const stuck = readsWith(PULL, () => new Promise(() => {})), lost = readsWith(CLOSE, () => Promise.reject(new Error('no signal')))
    const alive = setInterval(() => {}, 500)
    const good = await card(weeks, 9, log), slow = await card(weeks, 9, log, man(), 'Monday', stuck)
    check('harness: priced in time it opens above a stranger\'s start and under the printed 72.5', good.loads[CLOSE]! > stranger && good.loads[CLOSE]! < 72.5, { good: good.loads[CLOSE], stranger })
    check('a price that never comes: a stranger\'s start, not the printed 72.5', slow.loads[CLOSE] === stranger, { slow: slow.loads[CLOSE], stranger })
    check('...as a first session he finds his weight in', slow.notes[CLOSE]?.findWeight === true && slow.notes[CLOSE]?.firstTime === true && /^First time on this lift/.test(slow.notes[CLOSE]!.note), slow.notes[CLOSE])
    check('...and the lifts he knows are as they were', slow.loads[SQUAT] === good.loads[SQUAT], [slow.loads, good.loads])
    const unread = await card(weeks, 9, log, man(), 'Monday', lost)
    check('its own log not read, in the first week that asks for it: light too, and never called his first time', unread.loads[CLOSE] === stranger && !unread.notes[CLOSE]?.firstTime && /couldn't be read/.test(unread.notes[CLOSE]?.note ?? ''), unread.notes[CLOSE])
    check('...a week later he may have done it: the plan\'s number stands', (await card(weeks, 10, [...log, ...logOf(SQUAT, dateOf(9), [[60, 10]])], man(), 'Monday', lost)).loads[CLOSE] === undefined)
    const told = structuredClone(weeks); told[8].days[0].exercises[0].load_source = 'known_weight'
    check('a weight he gave us at setup stands, slow or not', (await card(told, 9, log, man(), 'Monday', lost)).loads[CLOSE] === undefined)
    const late = plan(w => ({ Monday: w < 8 ? [row(SQUAT, 60, '8-10')] : [row(CLOSE, w === 8 ? 52.5 : 72.5, '8-10', { sets: 2 }), row(SQUAT, 60, '8-10')] }))
    const light = (await card(late, 8, log.filter(r => r.date < dateOf(8)), man(), 'Monday', lost)).loads[CLOSE]!
    check('in a deload, a deload\'s share of it', light < stranger * 0.8 && light > 0, { light, stranger })
    const from30 = plan(w => ({ Monday: [w < 9 ? row(PULL, 47.5, '8-10', { sets: 3 }) : row(CLOSE, w === 9 ? 30 : 72.5, '8-10', { sets: 3 }), row(SQUAT, 60, '8-10')] })), ten = [...log, ...logOf(SQUAT, dateOf(9), [[60, 10]])]
    check('never over what its first week asked, nor over the printed number', (await card(from30, 10, ten, man(), 'Monday', stuck)).loads[CLOSE] === 30 && (await card(from30, 9, log, man(), 'Monday', stuck)).loads[CLOSE]! <= 30, (await card(from30, 10, ten, man(), 'Monday', stuck)).loads)
    const away = await card(from30, 9, log.filter(x => x.date < dateOf(5)).concat(logOf(SQUAT, dateOf(5), [[60, 10]])), man(), 'Monday', lost)
    check('...and back from four weeks away, under the printed number eased for it', away.loads[CLOSE]! < 30, away.loads)
    const short = [...log, ...logOf(CLOSE, dateOf(9), [[60, 10]])], r0 = readsOf(short)
    const half = await card(weeks, 10, short, man(), 'Monday', { ...r0, lastSessionSets: (u, i, b, o) => (i === getExerciseId(CLOSE) ? new Promise<void>(ok => setTimeout(ok, 1600)).then(() => r0.lastSessionSets(u, i, b, o)) : r0.lastSessionSets(u, i, b, o)), recommendation: async () => null })
    check('a lift he has done is never opened as a stranger, however slow', half.loads[CLOSE] !== stranger && !half.notes[CLOSE]?.findWeight, half.notes[CLOSE])
    clearInterval(alive)
    const day = dateOf(9)
    keepBegun('p', day, { [CLOSE]: stranger })
    const begun = await card(weeks, 9, log)
    check('he has begun it light and the better price lands: the number stays, and says why', begun.loads[CLOSE] === stranger && begun.notes[CLOSE]?.note === `You started this at ${stranger}kg today, so it stays there.` && begun.notes[CLOSE]?.findWeight === true, begun.notes[CLOSE])
    check('...the lifts he has not begun are free', begun.loads[SQUAT] === good.loads[SQUAT])
    keepBegun('p', day, { [CLOSE]: 72.5 })
    check('...and it is the number he began at, whatever the screen says later', (await card(weeks, 9, log)).loads[CLOSE] === stranger)
    check('another day is another day', (await card(weeks, 10, [...log, ...logOf(SQUAT, day, [[60, 10]])])).notes[CLOSE]?.note !== begun.notes[CLOSE]?.note)
    keepBegun('p', day, { [SQUAT]: 100 }); keepBegun('p', day, { [CLOSE]: 90, [SQUAT]: 100 })
    const down = await card(weeks, 9, log)
    check('his sets taken off again, it is let go; and a lower number always lands', down.loads[CLOSE] === good.loads[CLOSE] && down.loads[SQUAT] === good.loads[SQUAT], down.loads)
  }

  console.log(`\n${ran} checks ran, ${failed} failed`)
  process.exit(failed ? 1 : 0)
}
void main()
