// test:steady-ranges: one range a kind of lift, one rule for a weight, and added weight that is earned (2 Jan 2027, docs/plans/session-blueprints/blueprints.md (k)).
import { REPS, SPLITS } from '../src/lib/session-blueprints'
import { blueprintBlocks, type BlueprintWeek } from '../src/lib/blueprint-week'
import { repsFirstRow, repsFirstTarget, kitCeilingRow, reachOf, openAt, BIG_SHAPE, BIG_SHAPE_HELD, SMALL_SHAPE } from '../src/lib/reps-first'
import { resumeAfterDeloadKg, cardLoadFor, repShapeFor, getDoubleProgressionRecommendation } from '../src/lib/progression-engine'
import { bodyweightNextStep } from '../src/lib/bodyweight-next-step'
import { blankWorkingRepsFor } from '../src/lib/set-row'
import { runningWeek } from '../src/lib/running'
import { probeNextKg } from '../src/lib/load-prescription'
import { testingWeekEvidence } from '../src/lib/calibration-anchor'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { crowd } from './blueprint-crowd'

let ran = 0, failures = 0
const check = (name: string, good: boolean, got: unknown = '') => { ran++; if (good) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name} | ${JSON.stringify(got)?.slice(0, 260)}`) } }

console.log('1. The ranges')
const width = (r: string) => { const [a, b] = r.split('-').map(Number); return b - a }
check('no range is wider than five reps, and only a beginner\'s first block differs from the rest of the plan', Object.entries(REPS).every(([k, r]) => r.every(x => width(x) <= 5) && new Set(r.slice(k === 'learner' ? 1 : 0)).size === 1), REPS)
const people = crowd(160).map(p => ({ p, ws: blueprintBlocks(p) })).filter((x): x is { p: typeof x.p; ws: BlueprintWeek[] } => Array.isArray(x.ws))
const rows = people.flatMap(({ p, ws }) => ws.flatMap(w => w.days.flatMap(d => d.rows.map(r => ({ p, d, r })))))
const heavy = rows.filter(({ r }) => /^[1-7]-\d+$/.test(r.reps) && /Squats$|Deadlift|Bench|Leg Press|Row|Curl|Raise/.test(r.name) && !/Bodyweight|Table|Towel|Pike/.test(r.name))
// (3 Jan 2027: and the first lift of a functional or a hybrid day, past a beginner: a style changes how heavy the day opens.)
const opens = (p: typeof people[0]['p'], reps: string) => p.fitness_goal === 'conditioning' ? p.training_experience === 'advanced' : p.training_style !== 'bodybuilding' && p.training_experience !== 'beginner' && ['5-8', '6-8', '6-10'].includes(reps)
check('nothing but a day\'s first lift goes under eight: an advanced conditioning goal, a functional style or a hybrid one', heavy.every(({ p, r }) => r.tier === 1 && opens(p, r.reps)), heavy.slice(0, 2).map(x => `${x.r.name} ${x.r.reps}`))
check('...and that is there to see', heavy.length > 0)
check('a row never shows more than six numbers', [[2, 2], [5, 2.5], [20, 2]].every(([kg, st]) => ([[8, 12], [10, 15], [6, 10]] as [number, number][]).every(r => { const t = repsFirstTarget(kg, st, r); return [repsFirstRow(r, t, 0), repsFirstRow(r, t, 14), kitCeilingRow(r, 19), kitCeilingRow(r, 30)].every(([a, b]) => b - a <= 5) })))

console.log('2. One rule for a weight')
const pre = (reps: number[]) => ({ sets: reps.map(n => ({ kg: 60, reps: n })), low: 8, high: 12, effort: null, prescribedSets: 3 })
const resume = (reps: number[]) => resumeAfterDeloadKg(pre(reps), [8, 12], 2.5, kg => Math.round(kg / 2.5) * 2.5, { lowerBodyCompound: false, noCatchUp: false })
check('over a deload: every set at the top goes up, short of it holds', resume([12, 12, 12]) === 62.5 && resume([12, 11, 10]) === 60, [resume([12, 12, 12]), resume([12, 11, 10])])
check('the plan\'s own next number never raises the card', cardLoadFor({ weightKg: 60, lastWeightKg: 60, didProgress: false, note: '' }, { printedKg: 65, printedThenKg: 60, todayIsDeload: false, lastWasDeload: false }, 'Barbell Bench Press').weightKg === 60)
// The last set is the tired one: a rep short of the top on it alone is the step, and two short, or anybody held to one step at a time, is not.
check('over a deload the last set a rep short still goes up, two short does not', resume([12, 12, 11]) === 62.5 && resume([12, 12, 10]) === 60 && resume([12, 11, 12]) === 60, [resume([12, 12, 11]), resume([12, 12, 10]), resume([12, 11, 12])])
check('...and not for somebody held to one step at a time', resumeAfterDeloadKg(pre([12, 12, 11]), [8, 12], 2.5, kg => kg, { lowerBodyCompound: false, noCatchUp: true }) === 60)
check('what he reached: the lowest set, or the others where the last is one short', reachOf([12, 12, 11], false) === 12 && reachOf([12, 12, 11], true) === 11 && reachOf([12, 12, 9], false) === 10 && reachOf([12], false) === 12, [reachOf([12, 12, 11], false), reachOf([12, 12, 9], false)])
const AT = (best: number) => ({ kg: 12, opening: [8, 12] as [number, number], target: 15, best })
check('a step that lands under his range is 8-12 until twelve is on every set, and then his own again', openAt({ kg: 10, opening: [12, 15], target: 15, best: 15, showed: { reps: 15, reserve: 2 } }, 12, [12, 15], 2).opening.join() === '8,12' && openAt(AT(11), 12, [12, 15], 2).opening.join() === '8,12' && openAt(AT(12), 12, [12, 15], 2).opening.join() === '12,15')
check('past his range it is the next ordinary one, never a number of its own, and a fast lift\'s one number never grows', repsFirstRow([8, 12], 16, 12).join() === '12,15' && repsFirstRow([8, 12], 20, 15).join() === '15,20' && repsFirstRow([8, 12], 16, 11).join() === '8,12' && repsFirstRow([12, 15], 20, 11).join() === '12,15' && kitCeilingRow([5, 5], 9).join() === '5,5')

console.log('2b. A big lift stops at fifteen and steps for six (3 Jan 2027)')
check('10 kg to 12: thirteen on every set is the step for a big lift, and it lands at 6-10', repsFirstTarget(10, 2, [8, 12], BIG_SHAPE) === 13 && openAt({ kg: 10, opening: [8, 12], target: 13, best: 13, showed: { reps: 13, reserve: 2 } }, 12, [8, 12], 2, undefined, BIG_SHAPE).opening.join() === '6,10', [repsFirstTarget(10, 2, [8, 12], BIG_SHAPE)])
check('...never asked for more than fifteen, and never shown a row past 12-15, where a small lift goes to twenty', repsFirstTarget(4, 2, [8, 12], BIG_SHAPE) === 15 && repsFirstRow([8, 12], 15, 15, BIG_SHAPE).join() === '12,15' && kitCeilingRow([8, 12], 19, BIG_SHAPE).join() === '12,15' && repsFirstTarget(4, 2, [8, 12]) === 20)
check('a beginner, a pregnancy, a health tick, a sore joint or anything not read keeps eight', [{ experience: 'beginner', flaggedJoints: [] }, { experience: 'novice', flaggedJoints: [], pregnant: true }, { experience: 'novice', flaggedJoints: [], healthCondition: true }, { experience: 'novice', flaggedJoints: ['shoulder'] }, { experience: 'novice', flaggedJoints: null }, { experience: null, flaggedJoints: [] }].every(c => repShapeFor('Dumbbell Shoulder Press', c) === BIG_SHAPE_HELD) && repShapeFor('Dumbbell Shoulder Press', { experience: 'novice', flaggedJoints: [] }) === BIG_SHAPE && repShapeFor('Lateral Raises', { experience: 'novice', flaggedJoints: [] }) === SMALL_SHAPE)
const day = (n: number) => new Date(Date.parse('2026-10-05T12:00:00Z') + n * 7 * 864e5).toISOString().slice(0, 10)
const cardAfter = async (lift: string, weeks: { kg: number; reps: number[]; rpe?: number }[], range: [number, number], ctx: object = {}) => {
  const all = weeks.flatMap((w, i) => w.reps.map((r, k) => ({ exercise_name: lift, date: day(i), set_number: k + 1, weight_kg: w.kg, reps_completed: r, rpe: w.rpe ?? 8, is_warmup: false, is_bodyweight: false, drop_index: 0 })))
  const readSets = async (before: string) => { const d = all.map(x => x.date).filter(x => x < before).sort().at(-1); return all.filter(x => x.date === d) as never }
  return (await getDoubleProgressionRecommendation('p', lift, day(weeks.length), range[1], { prescribedSets: 3, repRangeLow: range[0], readSets, experience: 'intermediate', flaggedJoints: [], healthKnown: true, planOn: () => ({ range, sets: 3, kind: 'loading' }) as never, ...ctx }))!
}
const nine = async () => {
  const stuck = await cardAfter('Dumbbell Shoulder Press', [{ kg: 6, reps: [15, 15, 15] }], [8, 12]), held = await cardAfter('Dumbbell Shoulder Press', [{ kg: 6, reps: [15, 15, 15] }], [8, 12], { pregnant: true })
  check('fifteens at 6 kg with only 8 above it: the same 6 with a pause, at 8-12 again', stuck.weightKg === 6 && !!stuck.paused && stuck.repsRow!.join() === '8,12' && /hold each rep still for 2 seconds at the bottom/.test(stuck.note), [stuck.weightKg, stuck.repsRow, stuck.note])
  check('...and never a held breath for somebody pregnant', !held.paused && !/still/.test(held.note), held.note)
  const on = await cardAfter('Dumbbell Shoulder Press', [{ kg: 6, reps: [15, 15, 15] }, { kg: 6, reps: [10, 10, 9] }], [8, 12])
  check('...it stays that way while the weight does', !!on.paused && on.weightKg === 6, on.note)
  const top = await cardAfter('Goblet Squats', [{ kg: 24, reps: [12, 12, 12], rpe: 6 }], [8, 12], { atCeiling: (kg: number) => kg >= 24 })
  check('the heaviest he has, called too easy: no weight he does not own, the harder way instead', top.weightKg === 24 && !!top.paused, [top.weightKg, top.note])
  const later = await cardAfter('Goblet Squats', [{ kg: 24, reps: [12, 12, 12], rpe: 6 }, { kg: 24, reps: [12, 12, 12] }], [8, 12], { atCeiling: (kg: number) => kg >= 24 })
  check('...and its own number stands while the weight does: fifteen, not the twelve of the range', !!later.paused && later.repsTarget === 15 && later.repsRow!.join() === '12,15', [later.repsTarget, later.repsRow, later.note])
  const guess = await cardAfter('Dumbbell Bench Press', [{ kg: 12, reps: [8, 8, 7] }], [8, 12]), proved = await cardAfter('Dumbbell Bench Press', [{ kg: 12, reps: [9, 9, 9] }, { kg: 12, reps: [8, 8, 7] }], [8, 12])
  check('the first session at the plan\'s guess falls short: down at once; a weight he has done before waits', guess.weightKg === 10 && proved.weightKg === 12, [guess.weightKg, proved.weightKg])
  const squat = (reps: number[][], ctx = {}) => cardAfter('Barbell Squats', reps.map((r, i) => ({ kg: 100 + 5 * i, reps: r })), [8, 12], ctx)
  const many = [[10, 10, 10], [10, 10, 10], [10, 10, 10]], twice = await squat([...many, [12, 12, 12], [12, 12, 12]]), once = await squat([...many, [10, 10, 10], [12, 12, 12]])
  check('every set at the top two sessions running is the larger step, inside a session\'s most; once is one step', twice.weightKg > once.weightKg && twice.weightKg <= twice.lastWeightKg * 1.1, [once.weightKg, twice.weightKg])
  const nov = await squat([...many, [12, 12, 11]], { experience: 'novice' }), sore = await squat([...many, [12, 12, 11]], { experience: 'novice', flaggedJoints: ['knee', 'lower_back_axial'] })
  check('a novice\'s squat goes up with the last set a rep short; a sore back\'s does not', nov.weightKg > nov.lastWeightKg && sore.weightKg === sore.lastWeightKg, [nov.weightKg, sore.weightKg])
}

console.log('3. Added weight is earned')
const belt = (reps: number[], added: number | null, before: number[] | null = null) => bodyweightNextStep({ last: { sets: reps.map(n => ({ reps: n, addedKg: added })), effort: null }, before: before && { sets: before.map(n => ({ reps: n, addedKg: added })), effort: null }, prescribedSets: 4, repLow: 6, repHigh: 10, allowance: { maxKg: 30, phrase: 'a dip belt' }, planAddedKg: 10 } as never)
check('the plan prints +10 and he did 7, 7, 6, 6 at bodyweight: bodyweight', belt([7, 7, 6, 6], null)?.rowAddedKg === 0, belt([7, 7, 6, 6], null))
check('...10 on every set: +2.5, not +10', belt([10, 10, 10, 10], null)?.rowAddedKg === 2.5)
check('short of the range once holds, twice running comes down', belt([6, 5, 5, 4], 5)?.rowAddedKg === 5 && belt([6, 5, 5, 4], 5, [6, 5, 5, 4])?.rowAddedKg === 2.5, [belt([6, 5, 5, 4], 5), belt([6, 5, 5, 4], 5, [6, 5, 5, 4])])

console.log('4. The box aims where he is')
const box = (kg: number, lastKg: number, lastReps: number, range = '8-12') => blankWorkingRepsFor({ setNumber: 1, blank: { text: String(kg), source: 'plan' } as never, nudged: false, loggedWorkingSets: [], lastTimeReps: lastReps, lastTimeKg: lastKg, prescribedReps: range })
check('a new weight: two over the bottom; the same one: one over last time, never past the top', box(62.5, 60, 12) === '10' && box(60, 60, 8) === '9' && box(60, 60, 11) === '12', [box(62.5, 60, 12), box(60, 60, 8), box(60, 60, 11)])
check('a narrow range offers its top, as before', box(62.5, 60, 8, '6-8') === '8')

console.log('4b. The testing week, and a body-weight range')
const gymer = { id: 'p', age: 30, gender: 'male', weight_kg: 80, height_cm: 180, training_experience: 'beginner', fitness_goal: 'hypertrophy', equipment_access: 'full_gym', injuries: [], health_conditions: [], concurrent_activities: [] } as unknown as typeof people[0]['p']
const probe = (feel: 'easy' | 'hard', kg: number, lift: string, reps: number, who = gymer) => probeNextKg(kg, feel, getExerciseEntry(lift)!, who, { reps, range: [8, 12] })
check('Easy at the top is a fifth more, and 5 kg at least on a heavy leg lift', probe('easy', 50, 'Leg Press', 12) === 60 && probe('easy', 20, 'Leg Press', 12) === 25, [probe('easy', 50, 'Leg Press', 12), probe('easy', 20, 'Leg Press', 12)])
check('...and a tenth for somebody held back: a sore knee, a health tick, pregnancy', [{ injuries: ['knees'] }, { health_conditions: ['high_blood_pressure'] }, { gender: 'female', health_conditions: ['pregnancy'] }].every(o => probe('easy', 50, 'Leg Press', 12, { ...gymer, ...o } as never) === 55), probe('easy', 50, 'Leg Press', 12, { ...gymer, injuries: ['knees'] } as never))
check('Hard at the top keeps the weight, Hard at the bottom takes some off', probe('hard', 50, 'Leg Press', 12) === 50 && probe('hard', 50, 'Leg Press', 8) < 50, [probe('hard', 50, 'Leg Press', 12), probe('hard', 50, 'Leg Press', 8)])
const ev = (reps: number, rpe: number | null) => testingWeekEvidence([{ weight_kg: 60, reps_completed: reps, rpe, set_number: 1, exercise_name: 'Leg Press' }] as never, '8-12', '8-12')?.provenKg
check('a Hard twelve proves the weight for the week after; a Hard nine, or nine nobody rated, does not', ev(12, 9.5) === 60 && ev(9, 9.5) === 0 && ev(9, null) === 0 && ev(9, 8) === 60, [ev(12, 9.5), ev(9, 9.5), ev(9, null), ev(9, 8)])

console.log('5. The week')
check('everybody\'s four days are upper and lower past the older sheet', SPLITS.everyone[4].join() === 'UA,LA,UB,LB' && !('learner' in SPLITS))
const short = people.filter(({ p }) => /^(20-30|30-45)$/.test(p.session_duration_preference)).flatMap(({ p, ws }) => ws.flatMap(w => w.days.filter(d => d.minutes.total > d.minutes.max + 4 && !/older/.test(d.type)).map(d => `${p.session_duration_preference} ${d.type} ${d.minutes.total}`)))
check('a session under 45 minutes does not run over (an older learner\'s few essentials apart)', short.length === 0, short)
const tight = people.filter(({ p }) => /^(20-30|30-45)$/.test(p.session_duration_preference)).flatMap(({ ws }) => ws.flatMap(w => w.days.filter(d => d.minutes.total > d.minutes.max + 2)))
check(`...and few are more than two minutes over (${tight.length})`, tight.length <= 14, tight.length)
const fit = people.filter(({ p }) => p.fitness_goal === 'conditioning' && !p.health_conditions?.length && p.recovery_capacity !== 'low' && ['novice', 'intermediate', 'advanced'].includes(p.training_experience!) && (p.age ?? 0) < 60 && p.conditioning_preference !== 'avoid' && !p.running_goal && !p.concurrent_activities?.length)
check(`a conditioning goal is trained, not offered, where no sport already trains it (${fit.length} people)`, fit.length > 4 && fit.every(({ ws }) => ws.every(w => w.days.some(d => (d.cardio?.effort ?? 0) >= 6) || w.cardio.some(c => c.on !== 'rest day' && (c.effort ?? 0) >= 6))))
const she = { ...people[0].p, id: 'short', display_name: 'short', age: 29, gender: 'female', weight_kg: 55, fitness_goal: 'conditioning', training_experience: 'novice', equipment_access: 'bodyweight', session_duration_preference: '20-30', recovery_capacity: 'moderate', conditioning_preference: 'tolerate', injuries: [], health_conditions: [], concurrent_activities: [], running_goal: undefined, due_date: undefined, training_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day, i) => ({ day, available: [1, 3, 5].includes(i) })) } as never
const hers = blueprintBlocks(she) as BlueprintWeek[]
check('half an hour with no kit: two pairs on short rests and a hard finisher, every session', hers.every(w => w.days.length === 3 && w.days.every(d => d.rows.length === 4 && d.rows.every(r => r.pair && r.rest === 30) && (d.cardio?.effort ?? 0) === 7)), hers[0].days.map(d => [d.rows.length, d.cardio?.effort]))
const long = [1, 2, 3, 5, 6, 7, 9, 10, 11, 13].map(n => runningWeek('5k', n, { longFirst: true }).sessions[2])
const unbroken = long.map(s => Math.max(0, ...[...s.detail.matchAll(/run (\d+) minutes?/g)].map(m => Number(m[1]))) || (s.kind === 'walk_run' ? 2 : s.minutes - 5))
check('a new runner\'s longest stretch without a walk never more than doubles, or adds over three times from eleven', unbroken.every((m, i) => i === 0 || m <= Math.max(unbroken[i - 1] * 2, unbroken[i - 1] >= 11 ? unbroken[i - 1] * 3.3 : 4)), unbroken)

const names = (w: BlueprintWeek) => w.days.flatMap(d => d.rows.filter(r => r.tier === 1).map(r => `${d.day} ${r.slot} ${r.name}`)).join()
const strong = people.filter(({ p }) => p.training_experience === 'advanced' && !p.injuries?.length && !p.due_date && !/pregnancy/.test(String(p.health_conditions)))
check(`the big lifts are the same names all plan, for an advanced lifter too (${strong.length} people)`, strong.length > 8 && strong.every(({ ws }) => names(ws[1]) === names(ws[2]) && names(ws[2]) === names(ws[3])), strong.filter(({ ws }) => names(ws[1]) !== names(ws[2])).slice(0, 1).map(({ ws }) => [names(ws[1]), names(ws[2])]))
const player = (o: object = {}) => blueprintBlocks({ ...gymer, id: 'f', training_experience: 'intermediate', fitness_goal: 'conditioning', session_duration_preference: '45-60', recovery_capacity: 'high', training_style: 'hybrid', conditioning_preference: 'tolerate', training_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => ({ day, available: ['Monday', 'Tuesday', 'Thursday', 'Friday'].includes(day) })), concurrent_activities: [{ name: 'Football', intensity: 0.85, days: ['Saturday'] }], ...o } as never) as BlueprintWeek[]
const rounds = (w: BlueprintWeek) => [...w.days.flatMap(d => d.cardio ? [d.cardio] : []), ...w.cardio].filter(c => (c.effort ?? 0) >= 8).map(c => c.activity ?? '')
const hardDay = player()[0].days.find(d => d.type === 'Hard Gym')
check('a footballer\'s hard rounds are run, and the hard gym day trains the hamstrings and the groin, with no carry', rounds(player()[1]).length > 0 && rounds(player()[1]).every(a => /^Running/.test(a)) && !!hardDay && hardDay.rows.some(r => r.slot === 'CURL') && hardDay.rows.some(r => r.slot === 'ADDUCTOR') && !hardDay.rows.some(r => r.slot === 'CARRY'), [rounds(player()[1]), hardDay?.rows.map(r => r.name)])
check('...on a machine with a knee or an ankle on the list, or for a fighter', [{ injuries: ['knees'] }, { injuries: ['ankles'] }, { concurrent_activities: [{ name: 'Muay Thai', intensity: 0.8, days: ['Tuesday', 'Thursday', 'Saturday'] }] }].every(o => !rounds(player(o)[1]).some(a => /^Running/.test(a))), [{ injuries: ['knees'] }, { concurrent_activities: [{ name: 'Muay Thai', intensity: 0.8, days: ['Tuesday', 'Thursday', 'Saturday'] }] }].map(o => rounds(player(o)[1])))
const before = player()[1].days.find(d => d.day === 'Friday')
check('the day before the match is the easy one', /Easy/.test(before?.type ?? ''), player()[1].days.map(d => [d.day, d.type]))
const shoulder = people.filter(({ p }) => p.injuries?.includes('shoulders'))
check(`a sore shoulder never gets an incline curl or a front squat (${shoulder.length} people)`, shoulder.length > 5 && shoulder.every(({ ws }) => ws.every(w => w.days.every(d => d.rows.every(r => !/Incline Dumbbell Curls|Front Squat/.test(r.name))))))
const half = people.filter(({ p }) => p.session_duration_preference === '20-30' && p.fitness_goal === 'hypertrophy' && p.equipment_access !== 'bodyweight' && p.training_days.filter(t => t.available).length === 4)
check(`four half-hour days for muscle train the biceps and the triceps in the week (${half.length} people)`, half.length > 2 && half.every(({ ws }) => ws.every(w => ['BICEPS', 'TRICEPS'].every(slot => w.days.some(d => d.rows.some(r => r.slot === slot))))), half.map(({ ws }) => ws[0].days.map(d => d.rows.map(r => r.slot))).slice(0, 1))

nine().then(() => {
  console.log(`\n${ran} checks ran, ${failures} failed`)
  process.exit(failures ? 1 : 0)
})
