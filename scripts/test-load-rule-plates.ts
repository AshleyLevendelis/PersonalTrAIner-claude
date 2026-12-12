// ---------------------------------------------------------------------------
// A CEILING, NEVER THE PLATES (the lead's #9, 12 Dec 2026; keep-his-lifts.ts loadRuleApplies, loadableAtLeast). Whether
// a load rule reaches his earned weight was asked as "does prescribeLoad hand back less than the raw figure?", and
// prescribeLoad ROUNDS before it clamps, so 81.3 kg (an earned weight converted across reps) read as a ceiling and his
// weight never carried. And the main-lift floor must never come back lighter through rounding.
//   1. an off-plate weight with no ceiling: no load rule (the fixture binds: it rounds DOWN)
//   2. a real ceiling still is one, off-plate or not
//   3. the floor: the plate at or above his earned weight, never below
//   4. floorMainLift writes that floor
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { loadRuleApplies, loadableAtLeast } from '../src/lib/keep-his-lifts'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { roundToPlate, loadingMode } from '../src/lib/load-prescription'
import type { MesocycleWeek, UserProfile } from '../src/lib/types'

let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 300)}` : ''}`) }
}
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const sam = {
  id: 'p-plates', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy',
  equipment_access: 'full_gym', injuries: [], training_style: 'bodybuilding', training_experience: 'intermediate',
  session_duration_preference: '45-60', health_conditions: [],
  training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Friday'].includes(d) })),
} as unknown as UserProfile
const w = { week_number: 3, block_number: 1, week_in_block: 3, days: [] } as unknown as MesocycleWeek
const lift = 'Barbell Bench Press'

const entry = getExerciseEntry(lift)!
const mode = loadingMode(entry)
console.log('\n1. Plates are not a ceiling')
check('the fixture binds: 81.2 kg rounds DOWN for this lift', roundToPlate(81.2, mode) < 81.2, roundToPlate(81.2, mode))
check('an off-plate earned weight with no ceiling: no load rule', !loadRuleApplies(w, sam, lift, 81.2))
check('...nor one that rounds up', !loadRuleApplies(w, sam, lift, 83.9))
check('...nor an on-plate one', !loadRuleApplies(w, sam, lift, 80))

console.log('\n2. A real ceiling still is one')
const db = { ...sam, equipment_access: 'home_gym', max_dumbbell_kg: 20 } as unknown as UserProfile
check('a stated dumbbell limit that clamps an off-plate weight: a load rule', loadRuleApplies(w, db, 'Dumbbell Bench Press', 27.3))
check('...and one just over the limit: a load rule', loadRuleApplies(w, db, 'Dumbbell Bench Press', 22.5))
check('...and one under it, off-plate: none', !loadRuleApplies(w, db, 'Dumbbell Bench Press', 16.7))

console.log('\n3. The floor is never lighter than he earned')
for (const kg of [81.2, 83.9, 80, 77.5, 61.01]) {
  const f = loadableAtLeast(lift, kg)
  check(`${kg} kg -> ${f} kg: loadable and at least ${kg}`, f >= kg - 0.01 && Math.abs(roundToPlate(f, mode) - f) < 0.01 && f - kg < 2.5 + 0.01, f)
}

console.log('\n4. floorMainLift writes it')
const src = strip(readFileSync('src/lib/keep-his-lifts.ts', 'utf8'))
const fm = src.slice(src.indexOf('function floorMainLift'), src.indexOf('export interface LiftNote'))
check('floorMainLift takes its floor through loadableAtLeast and asks the load rule of that same figure', /const floor = earned == null \? null : loadableAtLeast\(slot\.name, earned\)/.test(fm) && /loadRuleApplies\(w, profile, slot\.name, floor\)/.test(fm) && /liftedKg: floor/.test(fm))

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
