// ---------------------------------------------------------------------------
// npm run test:weights-that-fit (2 Jan 2027; docs/plans/session-blueprints/weights-8.md). The rules the blind markers' weight faults came to:
// a gym's light dumbbells go up in ones, fifteen reps is the top, a big step is asked for at the reps he can do there and waits where there are none, and a
// weight he could not do today is not asked for again today. Every rule is asked of the function the card asks, never read out of a file.
// ---------------------------------------------------------------------------
import { onRackOf, setDumbbellRack } from '../src/lib/dumbbell-rack'
import { roundToPlate, roundDownToPlate, plateStepKg, smallestStepKg, getLoadIncrementKg, categorize, probeNextKg, nextSetRungsKg, effectiveLoadingCeilingKg, prescribeLoad } from '../src/lib/load-prescription'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { repsFirstTarget, repsAfterStep } from '../src/lib/reps-first'
import { getDoubleProgressionRecommendation, tooEasyMove, type WorkingSetContext } from '../src/lib/progression-engine'
import { tooMuchTodayKg } from '../src/lib/set-row'
import { setNudgeFor } from '../src/lib/set-nudge'
import { REPS } from '../src/lib/session-blueprints'
import { resolveExerciseName } from '../src/lib/set-parse'
import { resolveExerciseOnDay } from '../src/lib/swap-target'
import type { ExerciseSetLog, UserProfile } from '../src/lib/types'

let ran = 0, failed = 0
const check = (what: string, ok: boolean, saw?: unknown) => { ran++; if (!ok) failed++; console.log(`  ${ok ? 'ok' : 'FAIL'}: ${what}${ok ? '' : ` -- ${JSON.stringify(saw)}`}`) }
const person = (over: Partial<UserProfile> = {}) => ({ id: 'p', age: 30, gender: 'male', weight_kg: 80, height_cm: 180, training_experience: 'intermediate', fitness_goal: 'hypertrophy', equipment_access: 'full_gym', injuries: [], health_conditions: [], concurrent_activities: [], ...over }) as unknown as UserProfile
const gym = person(), home = person({ equipment_access: 'minimalist' }), homeGym = person({ equipment_access: 'home_gym' })
const e = (n: string) => getExerciseEntry(n)!
const raise = e('Lateral Raises')

/** What the card says after these sessions, a week apart, newest last. Each set is [kg, reps, effort]. */
async function card(who: UserProfile, lift: string, sessions: [number, number, number?][][], range: [number, number], over: WorkingSetContext = {}) {
  const days = sessions.map((s, i) => s.map(([kg, reps, rpe], n) => ({ date: `2027-01-${String(4 + 7 * i).padStart(2, '0')}`, set_number: n + 1, weight_kg: kg, reps_completed: reps, rpe: rpe ?? null, exercise_name: lift, is_warmup: false, drop_index: 0 }) as unknown as ExerciseSetLog))
  setDumbbellRack(who)
  return (await getDoubleProgressionRecommendation('p', lift, `2027-01-${String(4 + 7 * sessions.length).padStart(2, '0')}`, range[1], { repRangeLow: range[0], prescribedSets: sessions.at(-1)!.length, experience: 'intermediate', flaggedJoints: [], healthKnown: true, readSets: async before => [...days].reverse().find(d => d[0].date! < before) ?? [], ...over }))!
}
const three = (kg: number, reps: number, rpe?: number): [number, number, number?][] => [[kg, reps], [kg, reps], [kg, reps, rpe]]

async function main() {
  console.log('1. The rack')
  const on = <T,>(who: UserProfile, f: () => T) => onRackOf(who, f)
  check('a gym rounds to the kilo up to 10, and to twos after', on(gym, () => [5.4, 6.6, 9.6, 10.9, 11.2, 13.1].map(k => roundToPlate(k, 'dumbbell'))).join() === '5,7,10,10,12,14', on(gym, () => [5.4, 6.6, 9.6, 10.9, 11.2, 13.1].map(k => roundToPlate(k, 'dumbbell'))))
  check('...down as well', on(gym, () => [6.9, 9.9, 11.9].map(k => roundDownToPlate(k, 'dumbbell'))).join() === '6,9,10', on(gym, () => [6.9, 9.9, 11.9].map(k => roundDownToPlate(k, 'dumbbell'))))
  check('a home gym\'s adjustable pair goes up in ones to 10 as well', on(homeGym, () => [5.4, 6.6, 9.1].map(k => roundToPlate(k, 'dumbbell'))).join() === '5,7,9' && on(homeGym, () => smallestStepKg(raise, 12)) === 2)
  check('a pair or two with no bench is twos, as it was', on(home, () => [5.4, 6.6, 9.1].map(k => roundToPlate(k, 'dumbbell'))).join() === '6,6,10' && on(home, () => smallestStepKg(raise, 6)) === 2, on(home, () => [5.4, 6.6, 9.1].map(k => roundToPlate(k, 'dumbbell'))))
  check('the step from 9 is one, from 10 two; down from 10 one, from 12 two', on(gym, () => [plateStepKg('dumbbell', 9), plateStepKg('dumbbell', 10), plateStepKg('dumbbell', 10, true), plateStepKg('dumbbell', 12, true)]).join() === '1,2,1,2')
  check('the earned step is the same one', on(gym, () => [6, 10, 20].map(k => getLoadIncrementKg(raise, categorize(raise), k))).join() === '1,2,2', on(gym, () => [6, 10, 20].map(k => getLoadIncrementKg(raise, categorize(raise), k))))
  check('the next set and the chips never name a dumbbell that is not there', on(gym, () => [probeNextKg(6, 'easy', raise, gym), probeNextKg(10, 'easy', raise, gym), probeNextKg(10, 'hard', raise, gym), ...nextSetRungsKg(9, raise, gym)]).join() === '7,12,9,10,12', on(gym, () => [probeNextKg(6, 'easy', raise, gym), probeNextKg(10, 'easy', raise, gym), probeNextKg(10, 'hard', raise, gym), ...nextSetRungsKg(9, raise, gym)]))
  check('a kettlebell stays in twos in a gym', on(gym, () => plateStepKg('single_implement', 6)) === 2 && on(gym, () => roundToPlate(7.1, 'single_implement')) === 8)
  setDumbbellRack(home); on(gym, () => 0)
  check("a price worked out for another kit leaves the phone's own rack as it was", plateStepKg('dumbbell', 6) === 2)
  setDumbbellRack(null)
  check('a profile not read changes nothing', plateStepKg('dumbbell', 6) === 2)
  const odd = [...new Set(['beginner', 'novice', 'intermediate'].flatMap(l => (['male', 'female'] as const).flatMap(g => prescribeLoad(raise, person({ training_experience: l as never, gender: g, weight_kg: g === 'male' ? 92 : 71 }), { repRangeLabel: '12-15', targetRpeLabel: 'RPE 8' }).starting_weight_kg ?? 0)))]
  check('a first price in a gym can be an odd kilo, with the rack not set by anybody', odd.some(k => k % 2 === 1), odd)

  console.log('2. Twenty is the top')
  const ranges: [number, number][] = [[6, 8], [8, 10], [10, 12], [12, 15], [8, 15]]
  check('the top of his range, or the reps a big step needs, and never past twenty', ranges.every(r => [[2, 2], [5, 2.5], [6, 1], [20, 2]].every(([kg, st]) => repsFirstTarget(kg, st, r) <= 20 && repsFirstTarget(kg, st, r) >= r[1])), ranges.map(r => repsFirstTarget(2, 2, r)))
  check('a sheet that printed twenty keeps it', repsFirstTarget(5, 2.5, [15, 20]) === 20)
  const row = await card(gym, 'Lateral Raises', [three(6, 12)], [10, 12])
  check('the row is his own range until its top is done on every set, then the next ordinary one', row.repsRow!.join() === '12,15' && (await card(gym, 'Lateral Raises', [three(6, 11)], [10, 12])).repsRow!.join() === '10,12', row.repsRow)
  check("...whatever he got in it", (await card(gym, 'Lateral Raises', [three(6, 10)], [10, 15])).repsRow![1] === 15, (await card(gym, 'Lateral Raises', [three(6, 10)], [10, 15])).repsRow)

  console.log('3. A big step is asked for at what he can do there')
  const up = await card(gym, 'Lateral Raises', [three(6, 15, 8)], [12, 15])
  check('15s at 6 kg: 7 kg today, for 8 to 10 and not 12 to 15', up.weightKg === 7 && up.repsRow![0] === repsAfterStep(6, 15, 2, 7) && up.repsRow![0] === 8 && up.repsRow![1] <= 13, { kg: up.weightKg, row: up.repsRow })
  check('...and the line says so', /big jump/.test(up.note) && /8 reps is enough today/.test(up.note), up.note)
  const wait = await card(home, 'Lateral Raises', [three(4, 15, 8)], [12, 15])
  check('15s at 4 kg at home: 6 is half as much again, so 4 stays, and the line says why', wait.weightKg === 4 && /is a big jump at this weight, so reps first/.test(wait.note) && !wait.didProgress, { kg: wait.weightKg, note: wait.note })
  check('...and it asks for no more than twenty', wait.repsRow!.join() === '15,20', wait.repsRow)
  const later = await card(home, 'Lateral Raises', [three(6, 15, 5), three(6, 15, 5), three(6, 15, 5)], [12, 15])
  check('6 kg for 15 called too easy three times over takes the 8', later.weightKg === 8 && later.repsRow![0] >= 6 && later.repsRow![0] < 12, { kg: later.weightKg, row: later.repsRow, note: later.note })
  const after = await card(gym, 'Lateral Raises', [three(6, 15, 8), three(7, 8, 8)], [12, 15])
  check('the session after the step is held to what it asked for, not to the 12 it never did', after.weightKg === 7 && !after.fellShort && after.repsRow![0] === 8, { kg: after.weightKg, short: after.fellShort, row: after.repsRow })
  const compound = await card(home, 'Dumbbell Shoulder Press', [three(8, 14, 8)], [9, 11]), small = await card(home, 'Lateral Raises', [three(8, 14, 8)], [9, 11])
  check('a step of a quarter waits for the reps that leave six on a big lift, seven on a small one', compound.weightKg === 8 && small.weightKg === 8 && (await card(home, 'Dumbbell Shoulder Press', [three(8, 15, 8)], [8, 12])).weightKg === 10, { c: [compound.weightKg, compound.repsRow], s: small.weightKg })
  check('...and eight while pregnant', (await card(home, 'Dumbbell Shoulder Press', [three(8, 14, 8)], [9, 11], { pregnant: true })).weightKg === 8, (await card(home, 'Dumbbell Shoulder Press', [three(8, 14, 8)], [9, 11], { pregnant: true })).weightKg)

  console.log('4. Too easy, on a light weight')
  const easy = await card(home, 'Lateral Raises', [three(4, 12, 5)], [10, 12])
  check('12s at 4 kg called too easy: not 6 next time', easy.weightKg === 4 && /reps first/.test(easy.note), { kg: easy.weightKg, note: easy.note })
  const twice = await card(home, 'Lateral Raises', [three(8, 14, 5), three(8, 14, 5)], [12, 15]), once = await card(home, 'Lateral Raises', [three(8, 14, 8), three(8, 14, 5)], [12, 15], { experience: 'beginner' }), again = await card(home, 'Lateral Raises', [three(8, 14, 5), three(8, 14, 5)], [12, 15], { experience: 'beginner' })
  check('said twice running it is the one step, for a beginner too, short of the number or not', twice.weightKg === 10 && once.weightKg === 8 && again.weightKg === 10, [twice.weightKg, once.weightKg, again.weightKg])
  const few = await card(home, 'Lateral Raises', [three(8, 10, 5), three(8, 11, 5)], [10, 12])
  check('...and never where it would leave him under seven', few.weightKg === 8, few.weightKg)
  const can = await card(gym, 'Lateral Raises', [three(8, 12, 5)], [10, 12])
  check('...and 8 called too easy in a gym is 9', can.weightKg === 9 && !!can.findWeight, { kg: can.weightKg, find: can.findWeight })
  check("the tap's own line is told the same", on(home, () => tooEasyMove(4, 'Lateral Raises', { experience: 'intermediate', flaggedJoints: [] }, { reps: [12, 12, 12], target: null })) === 'reps_first' && on(gym, () => tooEasyMove(8, 'Lateral Raises', { experience: 'intermediate', flaggedJoints: [] }, { reps: [12, 12, 12], target: null })) === 'search')
  const learner = (low: number, reps: number) => on(gym, () => tooEasyMove(9, 'Lateral Raises', { experience: 'beginner', flaggedJoints: [] }, { reps: [reps], target: 15, low }))
  check('a beginner gets the one step where it leaves him eight reps, whatever his range', learner(8, 12) === 'step' && learner(12, 12) === 'step', [learner(8, 12), learner(12, 12)])

  console.log('5. A weight he could not do today')
  const sets = [{ set_number: 1, weight_kg: 6, reps_completed: 3, rpe: null }, { set_number: 2, weight_kg: 4, reps_completed: 12, rpe: 5 }]
  check('the one he fell short at is known, and the lighter one he did is not it', tooMuchTodayKg(sets, 4, 10) === 6 && tooMuchTodayKg(sets, 6, 10) === null)
  check('a rep short is not too much; Hard is', tooMuchTodayKg([{ weight_kg: 6, reps_completed: 9 }], 4, 10) === null && tooMuchTodayKg([{ weight_kg: 6, reps_completed: 10, rpe: 9.5 }], 4, 10) === 6)
  check('Easy at the lighter weight does not go back to it', on(home, () => probeNextKg(4, 'easy', raise, home, { reps: 12, range: [10, 12] }, false, 6)) === 4 && on(home, () => probeNextKg(4, 'easy', raise, home, { reps: 12, range: [10, 12] })) === 6)
  check('...though a weight between the two is open', on(gym, () => probeNextKg(40, 'easy', e('Barbell Bench Press'), gym, { reps: 12, range: [8, 10] }, false, 45)) === 42.5, on(gym, () => probeNextKg(40, 'easy', e('Barbell Bench Press'), gym, { reps: 12, range: [8, 10] }, false, 45)))
  const nudge = (logged: { set_number: number; weight_kg: number; reps_completed: number }[]) => on(gym, () => setNudgeFor({ setNumber: logged.length + 1, loggedWorkingSets: logged, prescribedReps: '6-8', entry: e('Barbell Bench Press'), profile: gym, enabled: true, sessionStartKg: 60 }))
  const near = nudge([{ set_number: 1, weight_kg: 62.5, reps_completed: 4 }, { set_number: 2, weight_kg: 60, reps_completed: 12 }]), free = nudge([{ set_number: 1, weight_kg: 60, reps_completed: 12 }])
  check('nor does the next set by itself', near === null && free?.kg === 62.5, { near, free })
  const next = await card(home, 'Lateral Raises', [[[6, 3], [4, 12], [4, 12, 8]]], [10, 12])
  check('and the next session opens at the one he did', next.weightKg === 4, next.weightKg)

  console.log('6. Prices')
  const fast = (kg: number) => effectiveLoadingCeilingKg(e('Landmine Rotation'), null, person({ weight_kg: kg }))
  check('a landmine turn is never past a third of his weight, nor under the bar', fast(80) === 25 && fast(50) === 20 && fast(120) === 40, [fast(80), fast(50), fast(120)])
  check('...on any other lift the ceiling is as it was', effectiveLoadingCeilingKg(e('Barbell Squats'), 'squat', gym) > 200)
  const fly = prescribeLoad(e('Cable Rear Delt Fly'), person({ gender: 'female', weight_kg: 55, training_experience: 'beginner' }), { repRangeLabel: '12-15', targetRpeLabel: 'RPE 8' }).starting_weight_kg
  check('one arm of a cable can start at its lightest pin', fly === 2.5, fly)

  console.log('7. A block asks for something new')
  check('the sheet keeps one range a kind of lift, all plan', [REPS.big, REPS.small, REPS.light].every(r => new Set(r).size === 1), REPS)

  console.log('8. The bar\'s Romanian deadlift is the bar\'s')
  const BAR = 'Barbell Romanian Deadlift (RDL)', PAIR = 'Romanian Deadlifts'
  const said = (words: string, plan: string[]) => { const r = resolveExerciseName(words, plan); return 'exerciseName' in r ? r.exerciseName : 'asks' }
  check('"barbell RDL" on a day that holds it', ['barbell rdl', 'BB RDLs', 'barbell romanian deadlift', 'rdl', 'romanian deadlifts'].every(w => said(w, [BAR]) === BAR), ['barbell rdl', 'BB RDLs', 'barbell romanian deadlift', 'rdl', 'romanian deadlifts'].map(w => said(w, [BAR])))
  check('...and on a day with neither', said('barbell rdl', []) === BAR && said('rdl', []) === PAIR, [said('barbell rdl', []), said('rdl', [])])
  check('the dumbbells keep theirs', said('dumbbell rdl', [BAR]) === PAIR && said('barbell rdl', [PAIR]) === PAIR && said('dumbbell rdl', [PAIR, BAR]) === PAIR)
  check('both on the card: bare, he is asked', said('rdl', [PAIR, BAR]) === 'asks' && said('barbell rdl', [PAIR, BAR]) === BAR)
  const at = resolveExerciseOnDay('barbell rdl', [{ name: 'Leg Press' }, { name: BAR }])
  check('a swap or a removal finds the same row', !!at && 'index' in at && at.index === 1, at)

  console.log(`\nweights-that-fit: ${ran} checks ran, ${failed} failed`)
  if (failed) process.exit(1)
}
void main()
