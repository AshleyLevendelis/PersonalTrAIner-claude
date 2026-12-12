// ---------------------------------------------------------------------------
// test:qa-walk-q4 — WHAT QA WALKER Q4 FOUND BY WALKING THE WHOLE APP AS A NEW USER AND A RETURNING LIFTER (12 Dec 2026).
//
//   [1] "Know a recent hard set?" said an implausible set back in the PLAN'S number, not his: a 2,000 kg single read
//       "A squat of 1463.5 kg is above ...", a weight he never typed.
//   [2] the weight and reps boxes of a set row had no spoken name: a screen reader said "enter" (their placeholder).
//
// The screens are verify:qa-walk-q4's. A gate has exactly one exit, at the bottom.
// ---------------------------------------------------------------------------
import { firstLiftsPatch } from '../src/lib/first-session-lifts'
import { buildProfile, generateAllCombinations } from './quality-grid'
import type { UserProfile } from '../src/lib/types'
import { readFileSync } from 'fs'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name} — ${JSON.stringify(detail)?.slice(0, 500)}`) }
}

console.log('\n[1] AN IMPLAUSIBLE FIRST-SESSION SET IS SAID BACK IN HIS OWN FIGURES')
const combo = generateAllCombinations().find(c => c.equipment === 'full_gym' && c.experience === 'intermediate' && c.injuries.length === 0 && c.goal === 'hypertrophy')!
const lifter = { ...(buildProfile(combo) as UserProfile), weight_kg: 84, gender: 'male' } as UserProfile
const silly = firstLiftsPatch(lifter, { known_squat_kg: { weightKg: '2000', reps: '1' } })
check('the case binds: the set is refused', !silly.ok, silly)
const msg = silly.ok ? '' : silly.message
check('the line names the 2000 kg for 1 rep he typed', /\b2000 kg for 1 rep\b/.test(msg), msg)
check('...and never the plan number worked out from it (1463.5)', !/1463/.test(msg), msg)
const many = firstLiftsPatch(lifter, { known_bench_kg: { weightKg: '500', reps: '8' } })
check('a set of several reps says "reps"', !many.ok && /\b500 kg for 8 reps\b/.test(many.message), many)
const pair = firstLiftsPatch(lifter, { known_bench_kg: { weightKg: '120', reps: '5' }, known_deadlift_kg: { weightKg: '100', reps: '5' } })
check('an impossible pair names the two sets he typed', !pair.ok && /deadlift set of 100 kg for 5 reps alongside a bench set of 120 kg for 5 reps/.test(pair.message), pair)

console.log('\n[2] THE SET ROW\'S BOXES ARE NAMED')
const grid = readFileSync('src/components/exercise/SetGrid.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
check('the weight box carries an aria-label naming the lift, the set and kg', /id=\{`setgrid-weight-[^\n]*\n(?:[^\n]*\n){0,8}?\s*aria-label=\{`\$\{exerciseName\} \$\{setLabelLong\(ref\)\.toLowerCase\(\)\} weight in kg`\}/.test(grid))
check('the reps box carries one naming the lift, the set and its unit (reps, seconds or metres)', /id=\{`setgrid-reps-[^\n]*\n(?:[^\n]*\n){0,8}?\s*aria-label=\{`\$\{exerciseName\} \$\{setLabelLong\(ref\)\.toLowerCase\(\)\} \$\{logColumnLabel\.toLowerCase\(\)\}`\}/.test(grid))

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.log(`qa-walk-q4: ${failures} FAILED`); process.exit(1) }
console.log('qa-walk-q4: all checks passed')
