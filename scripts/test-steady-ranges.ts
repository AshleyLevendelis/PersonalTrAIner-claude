// test:steady-ranges: one range a kind of lift, one rule for a weight, and added weight that is earned (2 Jan 2027, docs/plans/session-blueprints/blueprints.md (k)).
import { REPS, SPLITS } from '../src/lib/session-blueprints'
import { blueprintBlocks, type BlueprintWeek } from '../src/lib/blueprint-week'
import { repsFirstRow, repsFirstTarget, kitCeilingRow, heldRow } from '../src/lib/reps-first'
import { resumeAfterDeloadKg, cardLoadFor } from '../src/lib/progression-engine'
import { bodyweightNextStep } from '../src/lib/bodyweight-next-step'
import { blankWorkingRepsFor } from '../src/lib/set-row'
import { runningWeek } from '../src/lib/running'
import { crowd } from './blueprint-crowd'

let ran = 0, failures = 0
const check = (name: string, good: boolean, got: unknown = '') => { ran++; if (good) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name} | ${JSON.stringify(got)?.slice(0, 260)}`) } }

console.log('1. The ranges')
const width = (r: string) => { const [a, b] = r.split('-').map(Number); return b - a }
check('no range is wider than five reps, and only a beginner\'s first block differs from the rest of the plan', Object.entries(REPS).every(([k, r]) => r.every(x => width(x) <= 5) && new Set(r.slice(k === 'learner' ? 1 : 0)).size === 1), REPS)
const people = crowd(160).map(p => ({ p, ws: blueprintBlocks(p) })).filter((x): x is { p: typeof x.p; ws: BlueprintWeek[] } => Array.isArray(x.ws))
const rows = people.flatMap(({ p, ws }) => ws.flatMap(w => w.days.flatMap(d => d.rows.map(r => ({ p, d, r })))))
const heavy = rows.filter(({ r }) => /^[1-7]-\d+$/.test(r.reps) && /Squats$|Deadlift|Bench|Leg Press|Row|Curl|Raise/.test(r.name) && !/Bodyweight|Table|Towel|Pike/.test(r.name))
check('nothing but an advanced conditioning lead goes under eight', heavy.every(({ p, r }) => r.tier === 1 && p.fitness_goal === 'conditioning' && p.training_experience === 'advanced'), heavy.slice(0, 2).map(x => `${x.r.name} ${x.r.reps}`))
check('...and that is there to see', heavy.length > 0)
check('a row never shows more than six numbers', [[2, 2], [5, 2.5], [20, 2]].every(([kg, st]) => ([[8, 12], [10, 15], [6, 12]] as [number, number][]).every(r => { const t = repsFirstTarget(kg, st, r); return [repsFirstRow(r, t, 0), repsFirstRow(r, t, 14), kitCeilingRow(r, 19), heldRow([6, 15], 13)].every(([a, b]) => b - a <= 5) })))

console.log('2. One rule for a weight')
const pre = (reps: number[]) => ({ sets: reps.map(n => ({ kg: 60, reps: n })), low: 8, high: 12, effort: null, prescribedSets: 3 })
const resume = (reps: number[]) => resumeAfterDeloadKg(pre(reps), [8, 12], 2.5, kg => Math.round(kg / 2.5) * 2.5, { lowerBodyCompound: false, noCatchUp: false })
check('over a deload: every set at the top goes up, short of it holds', resume([12, 12, 12]) === 62.5 && resume([12, 11, 10]) === 60, [resume([12, 12, 12]), resume([12, 11, 10])])
check('the plan\'s own next number never raises the card', cardLoadFor({ weightKg: 60, lastWeightKg: 60, didProgress: false, note: '' }, { printedKg: 65, printedThenKg: 60, todayIsDeload: false, lastWasDeload: false }, 'Barbell Bench Press').weightKg === 60)

console.log('3. Added weight is earned')
const belt = (reps: number[], added: number | null, before: number[] | null = null) => bodyweightNextStep({ last: { sets: reps.map(n => ({ reps: n, addedKg: added })), effort: null }, before: before && { sets: before.map(n => ({ reps: n, addedKg: added })), effort: null }, prescribedSets: 4, repLow: 6, repHigh: 10, allowance: { maxKg: 30, phrase: 'a dip belt' }, planAddedKg: 10 } as never)
check('the plan prints +10 and he did 7, 7, 6, 6 at bodyweight: bodyweight', belt([7, 7, 6, 6], null)?.rowAddedKg === 0, belt([7, 7, 6, 6], null))
check('...10 on every set: +2.5, not +10', belt([10, 10, 10, 10], null)?.rowAddedKg === 2.5)
check('short of the range once holds, twice running comes down', belt([6, 5, 5, 4], 5)?.rowAddedKg === 5 && belt([6, 5, 5, 4], 5, [6, 5, 5, 4])?.rowAddedKg === 2.5, [belt([6, 5, 5, 4], 5), belt([6, 5, 5, 4], 5, [6, 5, 5, 4])])

console.log('4. The box aims where he is')
const box = (kg: number, lastKg: number, lastReps: number, range = '8-12') => blankWorkingRepsFor({ setNumber: 1, blank: { text: String(kg), source: 'plan' } as never, nudged: false, loggedWorkingSets: [], lastTimeReps: lastReps, lastTimeKg: lastKg, prescribedReps: range })
check('a new weight: two over the bottom; the same one: two over last time, never past the top', box(62.5, 60, 12) === '10' && box(60, 60, 8) === '10' && box(60, 60, 11) === '12', [box(62.5, 60, 12), box(60, 60, 8), box(60, 60, 11)])
check('a narrow range offers its top, as before', box(62.5, 60, 8, '6-8') === '8')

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

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures) process.exit(1)
