// ---------------------------------------------------------------------------
// THE BUILD-UP FOLLOWS THE WEIGHT HE IS ABOUT TO LIFT, AND A WARM-UP ROW NEVER TAKES A WORKING SET'S WEIGHT (30 Nov 2026,
// his bench: printed 52.5, ladder R1-R5 20 -> 47.5, R1's box held 60 after Set 1 was logged at 60). The rule
// (session-derive rampToward) asked directly; the set grid's use of it by source (verify:warmup-rows drives the screen).
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { rampToward, formatRampSets, warmupTickRefused, set1SaidKg, liveRamp } from '../src/lib/session-derive'
import { warmupAtWorkingWeight } from '../src/lib/coach-voice'
import type { Exercise } from '../src/lib/types'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail === '' ? '' : ` — ${JSON.stringify(detail)}`}`) }
}

// His bench, as printed: advanced ladder 0/50/70/85/92% of 52.5.
const bench = {
  name: 'Barbell Bench Press', sets: 3, reps: '6-8', suggested_load_kg: 52.5,
  ramp_up: { exercise: 'Barbell Bench Press', sets: [0, 50, 70, 85, 92].map((p, i) => ({ set_number: i + 1, load_percent: p, reps: [10, 5, 3, 2, 1][i] })) },
} as unknown as Exercise
const printed = formatRampSets(bench)
const rows = printed && printed.kind === 'kg' ? printed.sets : []
check('0. his printed ladder: 20, 27.5, 37.5, 45, 47.5', rows.map(r => r.kg).join() === '20,27.5,37.5,45,47.5', rows)
check('0b. each row carries its percentage', rows.every(r => typeof r.percent === 'number'))

const at60 = rampToward(rows, 60, 'Barbell Bench Press')
check('1a. toward a typed 60: climbing rows, numbered from 1, all under 60', at60 != null && at60.length >= 4 && at60.every((r, i) => r.setNumber === i + 1)
  && at60.every((r, i) => i === 0 || r.kg! > at60[i - 1].kg!) && at60.every(r => r.kg! < 60), at60)
check('1b. the top rows follow: 85% and 92% of 60 (50, 55)', at60?.[3]?.kg === 50 && at60?.[4]?.kg === 55, at60)
check('1c. the empty bar stays the empty bar', at60?.[0].kg === 20, at60)
check('1d. reps are the build-up\'s own', at60?.map(r => r.reps).join() === '10,5,3,2,1')
const at95 = rampToward(rows, 95, 'Barbell Bench Press')
check('2. toward 95 the top row is under 95 by at least a step', (at95?.[4]?.kg ?? 99) <= 92.5 && (at95?.[4]?.kg ?? 0) >= 85, at95)
const at30 = rampToward(rows, 30, 'Barbell Bench Press')
check('3. N2: toward a light 30, rows that are not heavier than the one before are dropped (the 18 Nov rule)', at30 != null
  && at30.every((r, i) => i === 0 || r.kg! > at30[i - 1].kg!) && at30.every(r => r.kg! < 30) && at30.length < rows.length, at30)
const at20 = rampToward(rows, 20, 'Barbell Bench Press')
check('4. S5: toward the empty bar no row sits at or over it, and none is lighter than the bar itself', at20 != null && at20.every(r => r.kg! < 20 && r.kg! >= 20), at20)
const steep = [{ setNumber: 1, kg: 20, reps: 10, percent: 0 }, { setNumber: 2, kg: 40, reps: 3, percent: 50 }, { setNumber: 3, kg: 50, reps: 1, percent: 98 }]
const steep60 = rampToward(steep, 60, 'Barbell Bench Press')
check('4b. a row whose percentage rounds up to the working weight is held a step under it (98% of 60 -> 57.5)', steep60?.[2]?.kg === 57.5, steep60)
check('5. no percentages, no re-derive', rampToward(rows.map(({ percent: _p, ...r }) => r), 60, 'Barbell Bench Press') === null)

// 6. THE REFUSAL (the lead's review, M5): only against a set 1 he typed or logged, never the printed number, never in
// the testing week, never on bodyweight; and it never tells him to log a warm-up as a working set.
const t = { warm: true, isBodyweight: false, kg: 60, set1SaidKg: 60 as number | null, testingWeek: false }
check('6a. a warm-up at the typed set 1 weight is refused', warmupTickRefused(t) && warmupTickRefused({ ...t, kg: 62.5 }))
check('6b. ...a lighter one is not', !warmupTickRefused({ ...t, kg: 57.5 }))
check('6c. nothing typed or logged for set 1: his real 40 -> 50 -> 55 build-up past a printed 52.5 is never refused', !warmupTickRefused({ ...t, kg: 55, set1SaidKg: null }))
check('6d. never in the testing week', !warmupTickRefused({ ...t, testingWeek: true }))
check('6e. a working set is never refused by this', !warmupTickRefused({ ...t, warm: false }) && !warmupTickRefused({ ...t, isBodyweight: true }))
check('6f. the words say go lighter, never "log it as Set 1"', warmupAtWorkingWeight(60, 60) === "60 kg is your Set 1 weight, so it isn't a warm-up. Go lighter here."
  && !/log it as/i.test(warmupAtWorkingWeight(60, 60) + warmupAtWorkingWeight(62.5, 60)))

const printedSets = [{ setNumber: 1, kg: 37.5, reps: 8, percent: 40 }, { setNumber: 2, kg: 57.5, reps: 5, percent: 60 }, { setNumber: 3, kg: 75, reps: 3, percent: 80 }]
const grid = readFileSync(new URL('../src/components/exercise/SetGrid.tsx', import.meta.url), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')
check('7a. the rows, their numbers and the summary all come from the ladder toward set 1 as he said it (one function, shared with the watch)', /const prescribedWarmupNumbers = \(liveRampSets \?\? \[\]\)/.test(grid)
  && /const step = \(liveRampSets \?\? \[\]\)\.find/.test(grid) && /const liveRampSets = liveRamp\(rampSets, set1Said, suggestedLoadKg, exerciseName\)/.test(grid))
check('7b. the tick asks the one refusal rule, with the testing week passed', /warmupTickRefused\(\{ warm, isBodyweight, kg: weight, set1SaidKg: set1Said, testingWeek: !!calibration \}\)/.test(grid))
check('7c. set 1 "as he said it" is logged or typed, never the plan\'s blank', /set1SaidKg\(existingLogs\.find\(l => l\.set_number === 1\), inputs\[rowKey\(\{ kind: 'working', setNumber: 1 \}\)\] \?\? setDraft\(exerciseId, 1\)\)/.test(grid))
check('7c2. the rule itself: a log wins, a bodyweight log or a typed nothing is none, a typed weight counts; the ladder moves only off the printed weight',
  set1SaidKg({ weight_kg: 90 }, { weight: '110' }) === 90 && set1SaidKg({ weight_kg: 90, is_bodyweight: true }, undefined) === null
  && set1SaidKg(undefined, { weight: '110' }) === 110 && set1SaidKg(undefined, { weight: '' }) === null && set1SaidKg(undefined, { weight: '110', isBodyweight: true }) === null
  && liveRamp(printedSets, null, 95, 'Trap Bar Deadlift') === printedSets && liveRamp(printedSets, 95, 95, 'Trap Bar Deadlift') === printedSets
  && liveRamp(printedSets, 110, 95, 'Trap Bar Deadlift') !== printedSets)
check('7d. a stale warm-up box (a working weight, after the work started) shows the ladder again', /staleWarmup\(ref, draft\)/.test(grid) && /staleWarmup\(ref, inputs\[k\]\)/.test(grid))
const row = readFileSync(new URL('../src/components/exercise/ExerciseRow.tsx', import.meta.url), 'utf8')
check('7e. the row hands the grid each step\'s percentage', /percent: 'percent' in r \? r\.percent : undefined/.test(row))

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
