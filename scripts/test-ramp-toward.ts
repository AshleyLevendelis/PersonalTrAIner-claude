// ---------------------------------------------------------------------------
// THE BUILD-UP FOLLOWS THE WEIGHT HE IS ABOUT TO LIFT, AND A WARM-UP ROW NEVER TAKES A WORKING SET'S WEIGHT (30 Nov 2026,
// his bench: printed 52.5, ladder R1-R5 20 -> 47.5, R1's box held 60 after Set 1 was logged at 60). The rule
// (session-derive rampToward) asked directly; the set grid's use of it by source (verify:warmup-rows drives the screen).
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { rampToward, formatRampSets } from '../src/lib/session-derive'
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
check('1a. toward 60: the same five rows, climbing to under 60', at60 != null && at60.length === 5 && at60.map(r => r.setNumber).join() === '1,2,3,4,5'
  && at60.every((r, i) => i === 0 || r.kg! >= at60[i - 1].kg!) && at60.every(r => r.kg! < 60), at60)
check('1b. the top rows follow: 85% and 92% of 60 (50, 55)', at60?.[3].kg === 50 && at60?.[4].kg === 55, at60)
check('1c. the empty bar stays the empty bar', at60?.[0].kg === 20, at60)
check('1d. reps are the build-up\'s own', at60?.map(r => r.reps).join() === '10,5,3,2,1')
const at95 = rampToward(rows, 95, 'Barbell Bench Press')
check('2. toward 95 the top row is under 95 by at least a step', (at95?.[4].kg ?? 99) <= 92.5 && (at95?.[4].kg ?? 0) >= 85, at95)
const at45 = rampToward(rows, 45, 'Barbell Bench Press')
check('3. toward a LIGHTER 45: no row reaches 45, none climbs down', at45 != null && at45.every(r => r.kg! < 45) && at45.every((r, i) => i === 0 || r.kg! >= at45[i - 1].kg!), at45)
check('4. toward the empty bar there is nothing to climb (null, never a row under the bar)', rampToward(rows, 20, 'Barbell Bench Press') === null)
const steep = [{ setNumber: 1, kg: 20, reps: 10, percent: 0 }, { setNumber: 2, kg: 40, reps: 3, percent: 50 }, { setNumber: 3, kg: 50, reps: 1, percent: 98 }]
const steep60 = rampToward(steep, 60, 'Barbell Bench Press')
check('4b. a row whose percentage rounds up to the working weight is held a step under it (98% of 60 -> 57.5)', steep60?.[2].kg === 57.5, steep60)
check('5. no percentages, no re-derive', rampToward(rows.map(({ percent: _p, ...r }) => r), 60, 'Barbell Bench Press') === null)
check('6. the refusal names where the set belongs', warmupAtWorkingWeight(60, 60) === '60 kg is your working weight, so log it as Set 1, not a warm-up'
  && /over your working weight \(60 kg\)/.test(warmupAtWorkingWeight(62.5, 60)))

const grid = readFileSync(new URL('../src/components/exercise/SetGrid.tsx', import.meta.url), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')
check('7a. a warm-up row\'s number comes from the ladder toward set 1 as it stands', /const step = \(liveRampSetsNow\(\) \?\? \[\]\)\.find/.test(grid) && /rampToward\(rampSets, w, exerciseName\)/.test(grid))
check('7b. a warm-up tick at or over the working weight is refused', /if \(warm && !isBodyweight && workingNow != null && weight >= workingNow\)/.test(grid) && /warmupAtWorkingWeight\(weight, workingNow\)/.test(grid))
check('7c. a stale warm-up box (a working weight, after the work started) shows the ladder again', /staleWarmup\(ref, draft\)/.test(grid) && /staleWarmup\(ref, inputs\[k\]\)/.test(grid))
const row = readFileSync(new URL('../src/components/exercise/ExerciseRow.tsx', import.meta.url), 'utf8')
check('7d. the row hands the grid each step\'s percentage', /percent: 'percent' in r \? r\.percent : undefined/.test(row))

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
